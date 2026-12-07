import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const hasAuthToken = Boolean(process.env.SENTRY_AUTH_TOKEN?.trim());

function runNodeScript(scriptPath, args, env, { allowFailure = false } = {}) {
  const result = spawnSync(process.execPath, [scriptPath, ...args], {
    stdio: 'inherit',
    env,
  });

  if (result.error) {
    if (allowFailure) {
      console.warn(`[Sentry] Optional step failed: ${result.error.message}`);
      return false;
    }
    console.error(result.error);
    process.exit(1);
  }

  if (result.status !== 0) {
    if (allowFailure) {
      console.warn(`[Sentry] Optional step exited with code ${result.status}; continuing.`);
      return false;
    }
    process.exit(result.status ?? 1);
  }

  return true;
}

function resolveExpoCli() {
  const expoPkgPath = require.resolve('expo/package.json');
  const expoPkg = JSON.parse(fs.readFileSync(expoPkgPath, 'utf8'));
  return path.resolve(path.dirname(expoPkgPath), expoPkg.bin.expo);
}

function resolveSentryCli() {
  try {
    return require.resolve('@sentry/cli/bin/sentry-cli', {
      paths: [require.resolve('@sentry/expo-upload-sourcemaps/package.json')],
    });
  } catch {
    return require.resolve('@sentry/cli/bin/sentry-cli');
  }
}

function readExpoAppMeta() {
  const appJsonPath = path.resolve(process.cwd(), 'app.json');
  const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
  const expo = appJson.expo ?? {};
  const plugins = Array.isArray(expo.plugins) ? expo.plugins : [];
  const sentryPluginEntry = plugins.find(
    (plugin) =>
      Array.isArray(plugin) &&
      (plugin[0] === '@sentry/react-native/expo' || plugin[0] === '@sentry/react-native')
  );
  const sentryPluginConfig = sentryPluginEntry?.[1] ?? {};

  return {
    version: expo.version ?? '1.0.0',
    sentryOrg: process.env.SENTRY_ORG || sentryPluginConfig.organization || 'chart-duel-games',
    sentryProject: process.env.SENTRY_PROJECT || sentryPluginConfig.project || 'chart-duel',
    sentryUrl: process.env.SENTRY_URL || sentryPluginConfig.url || 'https://sentry.io/',
  };
}

function resolveCommitSha() {
  const envSha = (
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.GITHUB_SHA ||
    ''
  ).trim();
  if (envSha) return envSha;

  const gitResult = spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' });
  if (gitResult.status === 0 && gitResult.stdout) {
    return gitResult.stdout.trim();
  }
  return '';
}

function resolveGitBranch() {
  const envBranch = (
    process.env.VERCEL_GIT_COMMIT_REF ||
    process.env.GITHUB_REF_NAME ||
    ''
  ).trim();
  if (envBranch) return envBranch;

  const gitResult = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' });
  if (gitResult.status === 0 && gitResult.stdout) {
    return gitResult.stdout.trim();
  }
  return '';
}

function resolveEnvironment(branch) {
  const explicit = process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT?.trim();
  if (explicit) return explicit;

  if (branch === 'main') return 'production';
  if (branch === 'develop') return 'development';

  const vercelEnv = process.env.VERCEL_ENV?.trim();
  if (vercelEnv === 'production') return 'production';
  if (vercelEnv === 'preview') return 'preview';
  return 'development';
}

function resolveRelease(version, environment, shortSha) {
  const explicit = process.env.EXPO_PUBLIC_SENTRY_RELEASE?.trim();
  if (explicit) return explicit;

  if (!shortSha) {
    return environment === 'production' ? `chart-duel@${version}` : `chart-duel@${version}-dev`;
  }

  if (environment === 'production') {
    return `chart-duel@${version}+${shortSha}`;
  }
  const tag = environment === 'preview' ? 'preview' : 'dev';
  return `chart-duel@${version}-${tag}.${shortSha}`;
}

function removeSourceMaps(dir) {
  if (!fs.existsSync(dir)) return 0;
  let removed = 0;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      removed += removeSourceMaps(fullPath);
    } else if (entry.isFile() && entry.name.endsWith('.map')) {
      fs.unlinkSync(fullPath);
      removed += 1;
    }
  }

  return removed;
}

const appMeta = readExpoAppMeta();
const commitSha = resolveCommitSha();
const shortSha = commitSha ? commitSha.slice(0, 7) : '';
const gitBranch = resolveGitBranch();
const environment = resolveEnvironment(gitBranch);
const release = resolveRelease(appMeta.version, environment, shortSha);

const buildEnv = {
  ...process.env,
  EXPO_PUBLIC_SENTRY_RELEASE: release,
  EXPO_PUBLIC_SENTRY_ENVIRONMENT: environment,
  SENTRY_ORG: appMeta.sentryOrg,
  SENTRY_PROJECT: appMeta.sentryProject,
  SENTRY_URL: appMeta.sentryUrl,
};

console.log(
  `[Build] Exporting Chart Duel web (${release} • ${environment}${gitBranch ? ` • branch:${gitBranch}` : ''})...`
);

const exportArgs = ['export', '--platform', 'web'];
if (hasAuthToken) {
  exportArgs.push('--source-maps', 'external');
}

runNodeScript(resolveExpoCli(), exportArgs, buildEnv);

if (hasAuthToken) {
  const sentryCli = resolveSentryCli();

  console.log(`[Sentry] Creating release ${release}...`);
  runNodeScript(sentryCli, ['releases', 'new', release, '-p', appMeta.sentryProject], buildEnv);

  console.log('[Sentry] Linking git commits to release...');
  runNodeScript(
    sentryCli,
    ['releases', 'set-commits', release, '--auto', '--ignore-missing'],
    buildEnv,
    { allowFailure: true }
  );

  console.log('[Sentry] Uploading web source maps from dist/...');
  const uploadCli = require.resolve('@sentry/expo-upload-sourcemaps/cli.js');
  runNodeScript(uploadCli, ['dist'], buildEnv);

  runNodeScript(
    sentryCli,
    ['releases', 'deploys', release, 'new', '-e', environment],
    buildEnv,
    { allowFailure: true }
  );
  runNodeScript(sentryCli, ['releases', 'finalize', release], buildEnv, { allowFailure: true });

  const removedCount = removeSourceMaps(path.resolve(process.cwd(), 'dist'));
  console.log(
    `[Sentry] Finalized release ${release}, uploaded source maps, and cleaned ${removedCount} .map file(s) from dist/.`
  );
} else {
  const msg =
    '[Sentry] Skipping release creation & source map upload (set SENTRY_AUTH_TOKEN in Vercel to enable).';
  if (environment === 'production') {
    console.warn(`⚠️  ${msg} Production stack traces will be minified until SENTRY_AUTH_TOKEN is configured.`);
  } else {
    console.log(msg);
  }
}
