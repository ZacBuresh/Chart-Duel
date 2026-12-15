# ⚡ Chart Duel — The Daily Music Popularity Battle

Play Now At: https://chartduelgame.com

**Think you know what the world is actually listening to? Prove it—ten seconds at a time.**

Chart Duel is a fast-paced, fiercely addictive music popularity battle that puts your ear for hits on the clock. Two tracks step into the arena: an **Anchor Track** with its live streaming popularity score (0–100) revealed, and a **Challenger Track** with its score hidden. Listen to the 30-second preview, trust your instincts, and call **MORE 📈** or **LESS 📉** before time runs out.

Whether you're chasing an S-Rank on today's 4 daily arenas, riding a heart-pounding endless survival streak in **Chart Run**, or throwing down against 2–8 friends in a live **Friend Duel** QR party lobby, Chart Duel turns music debates into instant head-to-head showdowns.

---

## Game Modes

### 📅 Daily Duel — 4 Fresh Arenas Every Day
- Take on a brand-new 10-matchup deck every day across **General** (*all-genre chart hits*), **Pop** (*chart-topping pop anthems*), **Rap** (*hip-hop & rap heavyweights*), and **Rock** (*iconic rock classics & anthems*). Everyone gets the exact same daily decks, so every score is a true apples-to-apples showdown.
- **High-Stakes 10s Speed & Combo Scoring:** Lock in your call quickly for a bigger speed bonus and stack consecutive correct answers to ramp your combo multiplier from **1.0x up to 1.2x**—miss or time out and your multiplier resets to **1.0x**. Card points scale to a true **10,000-point** ceiling, and only a flawless 10/10 run can claim **S-Rank (Chart Oracle)** status.
- **One Official Run & Full Card Review:** You get one official shot per category each day. Once finished, copy your spoiler-free emoji scorecard and rank grade (**S-Rank Chart Oracle** down to **F-Rank Off the Charts**) in one tap, then inspect every matchup card, pick, answer, and reaction time anytime.

### ♾️ Chart Run — Infinite All-Genre Survival
- Ride an endless, untimed **MORE or LESS** streak across global multi-era charts with no daily limit.
- **Hearts & Bonus Gold Hearts:** Start with **3 hearts** and expand up to **5 hearts**—every **5 correct calls** heals a lost heart or awards a surprise **Gold Heart**, complete with synthesized audio feedback.
- **6 Escalating Difficulty Tiers:** Progress through *Warm-Up*, *Rising Heat*, *Chart Veteran*, *Tight Race*, *Razor Thin*, and *Sudden Margin* as popularity gaps grow tighter and tougher.
- **Persistent Runs & Fresh Decks:** Active runs auto-save so you can resume right where you left off, track your personal High Score and Best Streak, avoid recent repeats with a 180-track LRU history, and share your run results in one tap.

### ⚔️ Friend Duel — Live QR Party Mode (2–8 Players)
- **Host or Join in Seconds:** Spin up a private party lobby and share a scannable **QR code**, **6-character room code**, or direct invite link—no accounts required.
- **25-Matchup Live Showdown:** Everyone in the room (2–8 players) battles through the exact same **25-matchup** (26-song) deck with the 10-second timer, combo multipliers, and server-validated scoring.
- **Play With Friends or AI Bots:** Add up to 7 AI bots across **Easy**, **Medium**, and **Hard** difficulty profiles to fill out any lobby or practice head-to-head.
- **Real-Time Sync & Podium Leaderboards:** Powered by Supabase Realtime Broadcast with automatic fallback polling, live completion counters, host disconnect takeover, kick/leave controls, refresh-safe mid-match progress recovery, tie-aware podium rankings (score → accuracy → average speed), and instant **New Game** rematches.

---

## Why You'll Be Hooked

- **Interactive First-Time Tutorial:** Brand-new players are guided right on the live Daily Duel screen with a spotlight tour (with a **Skip** button and paused 10s timer) explaining every HUD control plus the **Anchor** and **Challenger** tracks until their first **MORE** or **LESS** pick launches the game.
- **Instant 30-Second Audio Snippets:** Don't just read a song title—*hear it*. Challenger track previews play automatically as you duel (with optional manual playback on either card), backed by crisp album artwork, release years, explicit badges, smooth volume controls, and direct links to listen to any full track.
- **Play Effortlessly Anywhere:** Built with a dark-mode arena that feels native on mobile browsers (preserving standard pull-to-refresh) and dynamically scales to fill desktop widescreen monitors with a side-by-side layout, inline volume controls, and instant keyboard shortcuts (`↑` / `W` / `Z` for MORE, `↓` / `S` for LESS, `←` / `→` / `A` / `Q` / `D` to review completed daily cards).
- **Multilingual & Player-Driven:** Switch seamlessly between **English**, **Español**, and **Français**, and send feedback, ideas, or song reports straight to the creator from inside the app.

## Coming Soon to the Arena

- **iOS & Android Native Release:** Unlock Daily Re-Run Tokens, Multiplier Shields 🛡️, and 1-Tap Save to Playlist.

---

## Tech Stack

This is an [Expo](https://expo.dev) universal web/mobile project built with React Native, TypeScript, Supabase, and Sentry.

### Core Framework & Navigation
- **[Expo](https://expo.dev) (`~58.1`)** with React Compiler enabled, Metro web bundling (`static` output), and **`@expo/server`** for serverless API execution
- **[React](https://react.dev) (`19.3`)**, **[React Native](https://reactnative.dev) (`0.88.1`)**, and **[React Native Web](https://necolas.github.io/react-native-web/) (`~0.21.4`)**
- **[Expo Router](https://docs.expo.dev/router/introduction) (`~58.0`)** for file-based routing in `src/app/` (`index.tsx`, `daily.tsx`, `chart-run.tsx`, `friend-duel.tsx`, `privacy.tsx`), typed routes, and server API routes:
  - `daily-duel+api.ts`, `chart-run+api.ts`, `preview-refresh+api.ts`, `monitoring+api.ts`
  - `friend-duel/` (`create+api.ts`, `join+api.ts`, `room+api.ts`, `start+api.ts`, `finish+api.ts`, `action+api.ts`)
- **[TypeScript](https://www.typescriptlang.org/) (`~6.0`)** in `strict` mode

### Styling, UI & Media
- **[NativeWind](https://www.nativewind.dev/) (`^4.2`)** & **[Tailwind CSS](https://tailwindcss.com/) (`^3.4`)** for utility-first cross-platform styling
- **[`expo-image`](https://docs.expo.dev/versions/latest/sdk/image/)**, **[Lucide React Native](https://lucide.dev/)**, **`react-native-svg`**, **`qrcode`** (party lobby SVG QR codes), **`@expo/ui`**, and **`expo-glass-effect`**
- **[React Native Reanimated](https://docs.swmansion.com/react-native-reanimated/) (`4.7`)**, **`react-native-gesture-handler`**, **`react-native-safe-area-context`**, and **`react-native-screens`**
- **Dynamic Desktop & Mobile Viewport Engine** (`hooks/useViewport.ts`) for proportional desktop aspect-ratio scaling while preserving the mobile web shell and browser pull-to-refresh
- **Unified Scoring & Survival Engine** (`services/scoring.ts`) governing Daily Duel & Friend Duel speed/combo scoring (1.0x–1.2x, 10,000-point ceiling, S–F ranks) and Chart Run's 3-to-5 heart & Gold Heart recovery mechanics
- **Custom HTML5 Web Audio Player & Synth SFX** (`hooks/useAudioSnippet.ts`, `services/soundEffects.ts`) with a 36 dB perceptual logarithmic volume curve and Web Audio heart sound effects
- **Built-in Internationalization (`src/i18n/`)** supporting English (`en`), Spanish (`es`), and French (`fr`), plus browser `localStorage` persistence for daily progress, Chart Run saves/stats, Friend Duel sessions/progress, streaks, audio settings, and onboarding state

### Backend, Database & Hybrid Music Pipeline
- **[Supabase](https://supabase.com/) (`@supabase/supabase-js`)** backed by PostgreSQL (`tracks`, `daily_clashes`, `friend_duel_rooms`, and `friend_duel_players` tables with Row Level Security in `supabase/migrations/`) plus **Supabase Realtime Broadcast** for live Friend Duel party rooms
- **Supabase Edge Functions (Deno)** with `pg_cron` scheduling:
  - `supabase/functions/sync-track-catalog/index.ts` (daily English-filtered track harvesting & rolling popularity refresh)
  - `supabase/functions/generate-daily-duels/index.ts` (daily 4-category deck generation)
- **Hybrid Music Data Pipeline** (`services/musicPipeline.ts`, `services/englishFilter.ts`) using deterministic seeded shuffling (FNV-1a + Mulberry32 PRNG) across:
  - **Deezer Public Charts & Curated Playlists** for live genre track pools, global streaming ranks, and 30-second MP3 previews (with automatic signed preview URL refresh via `/api/preview-refresh`)
  - **Spotify Web API** (Client Credentials flow) for official 640px cover art, track metadata, popularity scores, and Spotify links
  - **Apple iTunes Search API** as a fallback for non-expiring 30-second audio previews, cover art, and release years

### Observability, Tooling & Deployment
- **[Sentry](https://sentry.io/) (`@sentry/react-native`)** for crash reporting & fallback UI, distributed tracing, structured logs, gameplay/retention metrics, Session Replay, in-app user feedback, and automated web source-map uploads (`scripts/build-web.mjs`)
- **[Vercel](https://vercel.com/)** for static client hosting (`dist/client`), Expo Router API serverless functions (`api/index.js` via `@expo/server`), and strict security headers (`vercel.json`)
- **GitHub Actions Automated Versioning & Releases** (`.github/workflows/develop-version.yml`, `.github/workflows/release.yml`, and `scripts/release-version.mjs`) for automatic patch bumps on `develop` and minor version bumps + GitHub Releases on `main`
- **[ESLint](https://eslint.org/) (`^9.0`)** with `eslint-config-expo` and **Babel** (`babel-preset-expo` + NativeWind)

---

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Configure environment variables

   Copy `.env.example` to `.env` in the project root and populate the integrations you want to enable:

   - `EXPO_PUBLIC_SUPABASE_URL` & `EXPO_PUBLIC_SUPABASE_ANON_KEY` (client access to daily decks & Supabase Realtime Broadcast for Friend Duel)
   - `SUPABASE_SERVICE_ROLE_KEY` (server-side access for `/api/daily-duel`, `/api/chart-run`, and `/api/friend-duel/*`)
   - `SPOTIFY_CLIENT_ID` & `SPOTIFY_CLIENT_SECRET` (Spotify Web API track metadata enrichment)
   - `DAILY_DUEL_REFRESH_SECRET` (optional admin header secret for `/api/daily-duel?refresh=1`)
   - `EXPO_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, & `EXPO_PUBLIC_FEEDBACK_EMAIL` (Sentry monitoring, release source maps, and player feedback)

3. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a:

- Web browser (`npm run web`)
- [Development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go)

You can edit screens and API routes inside the **src/app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

### Other setup steps & scripts

- Run the web dev server directly: `npm run web`
- Export a production web + API build (with optional Sentry release & source-map upload): `npm run build:web`
- Lint the project with ESLint: `npx expo lint`
- Type-check with TypeScript: `npx tsc --noEmit`

## Learn more

To learn more about the technologies powering Chart Duel, explore the official documentation:

- [Expo documentation](https://docs.expo.dev/): Fundamentals, SDK references, and web/native guides.
- [Expo Router documentation](https://docs.expo.dev/router/introduction): File-based routing, typed routes, and API routes.
- [NativeWind documentation](https://www.nativewind.dev/): Styling React Native and Web apps with Tailwind CSS.
- [Supabase documentation](https://supabase.com/docs): PostgreSQL, Row Level Security, Realtime Broadcast, and Deno Edge Functions.
- [Sentry for React Native & Expo](https://docs.sentry.io/platforms/react-native/): Error monitoring, tracing, replays, and user feedback.

## License

Licensed under the [Apache License 2.0](./LICENSE).
