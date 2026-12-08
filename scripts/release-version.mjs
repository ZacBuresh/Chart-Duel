import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

export function parseSemver(raw) {
  const match = SEMVER_RE.exec(String(raw ?? '').trim());
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ?? null,
    raw: match[0],
  };
}

export function compareMajorMinor(a, b) {
  if (a.major !== b.major) return a.major - b.major;
  return a.minor - b.minor;
}

export function compareSemver(a, b) {
  const mm = compareMajorMinor(a, b);
  if (mm !== 0) return mm;
  if (a.patch !== b.patch) return a.patch - b.patch;
  if (a.prerelease === b.prerelease) return 0;
  if (a.prerelease === null) return 1;
  if (b.prerelease === null) return -1;
  return a.prerelease.localeCompare(b.prerelease);
}

/**
 * Resolve the next version according to the branching workflow:
 * - mode="release" (main):
 *   - If app.json's (major, minor) is already ahead of the latest v* tag, release major.minor.0 (e.g. 1.3.0).
 *   - Otherwise, increment minor from the latest v* tag and reset patch to 0 (e.g. 1.3.235 -> 1.4.0).
 * - mode="develop" (develop):
 *   - If app.json's (major, minor) is ahead of the latest v* tag, keep it untouched (staged for next release).
 *   - If app.json's (major, minor) matches the latest v* tag, increment patch (e.g. 1.3.0 -> 1.3.1 -> 1.3.2).
 *   - If app.json's (major, minor) is behind the latest v* tag, jump to latestTag's major.minor.1 (e.g. 1.4.1).
 */
export function resolveNextVersion({ mode, appVersion, latestTag }) {
  if (mode === 'release') {
    if (!latestTag) {
      const target = `${appVersion.major}.${appVersion.minor}.0`;
      return {
        targetVersion: target,
        reason: 'no existing release tags found',
      };
    }

    if (compareMajorMinor(appVersion, latestTag) > 0) {
      const target = `${appVersion.major}.${appVersion.minor}.0`;
      return {
        targetVersion: target,
        reason: `app.json (${appVersion.raw}) is already ahead of latest release tag v${latestTag.raw}`,
      };
    }

    const target = `${latestTag.major}.${latestTag.minor + 1}.0`;
    return {
      targetVersion: target,
      reason: `incremented minor version from latest release tag v${latestTag.raw}`,
    };
  }

  if (mode === 'develop') {
    if (!latestTag) {
      const target = `${appVersion.major}.${appVersion.minor}.${appVersion.patch + 1}`;
      return {
        targetVersion: target,
        reason: 'no existing release tags found; incremented patch version',
      };
    }

    const mmDiff = compareMajorMinor(appVersion, latestTag);
    if (mmDiff > 0) {
      return {
        targetVersion: appVersion.raw,
        reason: `app.json (${appVersion.raw}) is staged ahead of latest release tag v${latestTag.raw}; keeping as-is until merged to main`,
      };
    }

    if (mmDiff < 0) {
      const target = `${latestTag.major}.${latestTag.minor}.1`;
      return {
        targetVersion: target,
        reason: `advanced develop behind latest release tag v${latestTag.raw}`,
      };
    }

    const basePatch = Math.max(appVersion.patch, latestTag.patch);
    const target = `${latestTag.major}.${latestTag.minor}.${basePatch + 1}`;
    return {
      targetVersion: target,
      reason: `incremented develop patch version behind v${latestTag.raw}`,
    };
  }

  throw new Error(`Unsupported mode "${mode}". Expected "release" or "develop".`);
}

function getLatestReleaseTagVersion() {
  let output = '';
  try {
    output = execFileSync('git', ['tag', '--list', 'v*'], { encoding: 'utf8' });
  } catch {
    return null;
  }

  let highest = null;
  for (const line of output.split(/\r?\n/)) {
    const tag = line.trim();
    if (!tag.startsWith('v')) continue;
    const parsed = parseSemver(tag.slice(1));
    if (!parsed) continue;
    if (!highest || compareSemver(parsed, highest) > 0) {
      highest = parsed;
    }
  }
  return highest;
}

function writeJsonIfChanged(filePath, updater, { dryRun = false } = {}) {
  if (!fs.existsSync(filePath)) return false;
  const original = fs.readFileSync(filePath, 'utf8');
  const data = JSON.parse(original);
  const modified = updater(data);
  if (!modified) return false;
  const next = `${JSON.stringify(data, null, 2)}\n`;
  if (next === original) return false;
  if (!dryRun) {
    fs.writeFileSync(filePath, next, 'utf8');
  }
  return true;
}

function parseModeArg(argv) {
  const explicit = argv.find((arg) => arg.startsWith('--mode='));
  if (explicit) return explicit.slice('--mode='.length).trim();
  const idx = argv.indexOf('--mode');
  if (idx !== -1 && argv[idx + 1]) return argv[idx + 1].trim();
  return 'release';
}

function main() {
  const dryRun = process.argv.includes('--dry-run');
  const mode = parseModeArg(process.argv);
  const root = process.cwd();
  const appJsonPath = path.join(root, 'app.json');
  const pkgJsonPath = path.join(root, 'package.json');
  const lockJsonPath = path.join(root, 'package-lock.json');

  const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
  const appVersionRaw = appJson.expo?.version ?? '';
  const appVersion = parseSemver(appVersionRaw);

  if (!appVersion) {
    console.error(`Invalid or missing expo.version in app.json: "${appVersionRaw}"`);
    process.exit(1);
  }

  const latestTag = getLatestReleaseTagVersion();
  const { targetVersion, reason } = resolveNextVersion({ mode, appVersion, latestTag });

  const updatedFiles = [];

  if (
    writeJsonIfChanged(
      appJsonPath,
      (data) => {
        if (!data.expo || data.expo.version === targetVersion) return false;
        data.expo.version = targetVersion;
        return true;
      },
      { dryRun }
    )
  ) {
    updatedFiles.push('app.json');
  }

  if (
    writeJsonIfChanged(
      pkgJsonPath,
      (data) => {
        if (data.version === targetVersion) return false;
        data.version = targetVersion;
        return true;
      },
      { dryRun }
    )
  ) {
    updatedFiles.push('package.json');
  }

  if (
    writeJsonIfChanged(
      lockJsonPath,
      (data) => {
        let dirty = false;
        if (data.version !== targetVersion) {
          data.version = targetVersion;
          dirty = true;
        }
        if (data.packages?.[''] && data.packages[''].version !== targetVersion) {
          data.packages[''].version = targetVersion;
          dirty = true;
        }
        return dirty;
      },
      { dryRun }
    )
  ) {
    updatedFiles.push('package-lock.json');
  }

  const tag = `v${targetVersion}`;
  const changed = updatedFiles.length > 0;
  const isPrerelease = targetVersion.includes('-');

  console.log(
    `[Version:${mode}] Target version: ${targetVersion} (${tag}) — ${reason}${
      changed
        ? `; ${dryRun ? 'would update' : 'updated'}: ${updatedFiles.join(', ')}`
        : '; files already up to date'
    }`
  );

  const githubOutput = process.env.GITHUB_OUTPUT;
  if (githubOutput && !dryRun) {
    fs.appendFileSync(
      githubOutput,
      [
        `version=${targetVersion}`,
        `tag=${tag}`,
        `changed=${changed ? 'true' : 'false'}`,
        `is_prerelease=${isPrerelease ? 'true' : 'false'}`,
      ].join('\n') + '\n',
      'utf8'
    );
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  main();
}
