# ⚡ Chart Duel — The Daily Music Popularity Battle
Play Now At: https://chartduelgame.com/sitemap.xml

**Think you know what the world is actually listening to? Prove it—ten seconds at a time.**

Chart Duel is a fast-paced, fiercely addictive daily music game that puts your ear for hits on the clock. Every single day, two tracks step into the arena: an **Anchor Track** with its live streaming popularity score (0–100) revealed, and a **Challenger Track** with its score hidden. Listen to the beat drop, trust your instincts, and call **HIGHER 📈** or **LOWER 📉** before the 10-second timer flashes red.

Whether you're a lifelong crate digger, a Top-40 obsessive, or the friend who always controls the aux, Chart Duel turns your daily music debates into a razor-sharp 10-round showdown you can play in under two minutes—and brag about all day.

---

## Why You'll Be Hooked

- **Four Fresh Daily Arenas:** Take on a brand-new 10-matchup deck every day across **General** (*all-genre chart hits*), **Pop** (*chart-topping pop anthems*), **Rap** (*hip-hop & rap heavyweights*), and **Rock** (*iconic rock classics & anthems*). Everyone gets the exact same daily decks, so every score is a true apples-to-apples showdown.
- **Instant 30-Second Audio Snippets:** Don't just read a song title—*hear it*. Challenger track previews play automatically as you duel, backed by crisp album artwork, release years, explicit badges, smooth volume controls, and direct links to listen to any full track.
- **High-Stakes Speed & Combo Scoring:** Every millisecond counts. Lock in your call quickly for a bigger speed bonus and stack consecutive correct answers to ramp your combo multiplier from **1.0x up to 1.2x**—miss or time out and your multiplier resets to **1.0x**. Card points are scaled to a true **10,000-point** ceiling, and only a flawless 10/10 run can claim **S-Rank (Chart Oracle)** status.
- **One Official Run. Endless Bragging Rights:** You get one official shot per category each day. Once you finish, copy your spoiler-free emoji scorecard and rank grade (**S-Rank Chart Oracle** down to **F-Rank Off the Charts**) in one tap, then inspect every matchup card, pick, answer, and reaction time whenever you want.
- **Play Effortlessly Anywhere:** Designed with a sleek dark-mode arena that feels native on mobile browsers (with standard document pull-to-refresh) and dynamically scales to fill desktop widescreen monitors with a side-by-side showdown layout, inline volume controls, and instant keyboard shortcuts (`↑` / `W` / `Z` for Higher, `↓` / `S` for Lower, `←` / `→` / `A` / `Q` / `D` to review cards). Switch seamlessly between **English**, **Español**, and **Français**, and send ideas or song reports straight to the creator from inside the app.

## Coming Soon to the Arena

- **QR Lobby Live Duel:** Scan a friend's room code and go head-to-head on the exact same live track deck.
- **Chart Run (Infinite Survival):** Ride an endless higher-or-lower streak across global charts until your first miss.
- **iOS & Android Release:** Unlock Daily Re-Run Tokens, Multiplier Shields 🛡️, and 1-Tap Save to Playlist.

---

## Tech Stack

This is an [Expo](https://expo.dev) universal web/mobile project built with React Native, TypeScript, Supabase, and Sentry.

### Core Framework & Navigation
- **[Expo](https://expo.dev) (`~58.1`)** with React Compiler enabled and Metro web bundling (`static` output)
- **[React](https://react.dev) (`19.3`)**, **[React Native](https://reactnative.dev) (`0.88.1`)**, and **[React Native Web](https://necolas.github.io/react-native-web/) (`0.21.4`)**
- **[Expo Router](https://docs.expo.dev/router/introduction) (`~58.0`)** for file-based routing in `src/app/`, typed routes, and server API routes (`daily-duel+api.ts`, `preview-refresh+api.ts`, and `monitoring+api.ts`)
- **[TypeScript](https://www.typescriptlang.org/) (`~6.0`)** in `strict` mode

### Styling, UI & Media
- **[NativeWind](https://www.nativewind.dev/) (`^4.2`)** & **[Tailwind CSS](https://tailwindcss.com/) (`^3.4`)** for utility-first cross-platform styling
- **[`expo-image`](https://docs.expo.dev/versions/latest/sdk/image/)**, **[Lucide React Native](https://lucide.dev/)**, **`react-native-svg`**, **`@expo/ui`**, and **`expo-glass-effect`**
- **[React Native Reanimated](https://docs.swmansion.com/react-native-reanimated/) (`4.7`)**, **`react-native-gesture-handler`**, **`react-native-safe-area-context`**, and **`react-native-screens`**
- **Dynamic Desktop & Mobile Viewport Engine** (`hooks/useViewport.ts`) for proportional desktop aspect-ratio scaling while preserving the native mobile layout and browser pull-to-refresh
- **Unified Scoring & Rank Engine** (`services/scoring.ts`) governing the 10-second speed curve, 1.0x–1.2x combo multiplier, 10,000-point ceiling, and S–F rank grades
- **Custom HTML5 Web Audio Player** (`hooks/useAudioSnippet.ts`) with a 36 dB perceptual logarithmic volume curve
- **Built-in Internationalization (`src/i18n/`)** supporting English (`en`), Spanish (`es`), and French (`fr`), plus browser `localStorage` persistence for daily progress, streaks, audio settings, and language preferences

### Backend, Database & Hybrid Music Pipeline
- **[Supabase](https://supabase.com/) (`@supabase/supabase-js`)** backed by PostgreSQL (`tracks` and `daily_clashes` tables with Row Level Security in `supabase/migrations/`)
- **Supabase Edge Functions (Deno)** (`supabase/functions/generate-daily-duels/index.ts`) with optional `pg_cron` daily scheduling
- **Hybrid Music Data Pipeline** (`services/musicPipeline.ts`) using deterministic seeded shuffling (FNV-1a + Mulberry32 PRNG) across:
  - **Deezer Public Charts & Curated Playlists** for live genre track pools, global streaming ranks, and 30-second MP3 previews
  - **Spotify Web API** (Client Credentials flow) for official 640px cover art, track metadata, popularity scores, and Spotify links
  - **Apple iTunes Search API** as a fallback for 30-second audio previews, cover art, and release years

### Observability, Tooling & Deployment
- **[Sentry](https://sentry.io/) (`@sentry/react-native`)** for crash reporting & fallback UI, distributed tracing, structured logs, gameplay/retention metrics, Session Replay, in-app user feedback, and automated web source-map uploads (`scripts/build-web.mjs`)
- **[Vercel](https://vercel.com/)** for static web builds and SPA routing (`vercel.json`)
- **GitHub Actions Automated Versioning & Releases** (`.github/workflows/develop-version.yml`, `.github/workflows/release.yml`, and `scripts/release-version.mjs`) for automatic patch bumps on `develop` and minor version bumps + GitHub Releases on `main`
- **[ESLint](https://eslint.org/) (`^9.0`)** with `eslint-config-expo` and **Babel** (`babel-preset-expo` + NativeWind)

---

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Configure environment variables

   Create a `.env` file in the project root with the optional integrations you want to enable:

   - `EXPO_PUBLIC_SUPABASE_URL` & `EXPO_PUBLIC_SUPABASE_ANON_KEY` (client access to persisted daily decks)
   - `SUPABASE_SERVICE_ROLE_KEY` (server-side daily deck upserts in `/api/daily-duel`)
   - `SPOTIFY_CLIENT_ID` & `SPOTIFY_CLIENT_SECRET` (Spotify Web API track metadata enrichment)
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
- Export a production static web build (with optional Sentry release & source-map upload): `npm run build:web`
- Lint the project with ESLint: `npx expo lint`
- Type-check with TypeScript: `npx tsc --noEmit`

## Learn more

To learn more about the technologies powering Chart Duel, explore the official documentation:

- [Expo documentation](https://docs.expo.dev/): Fundamentals, SDK references, and web/native guides.
- [Expo Router documentation](https://docs.expo.dev/router/introduction): File-based routing, typed routes, and API routes.
- [NativeWind documentation](https://www.nativewind.dev/): Styling React Native and Web apps with Tailwind CSS.
- [Supabase documentation](https://supabase.com/docs): PostgreSQL, Row Level Security, and Deno Edge Functions.
- [Sentry for React Native & Expo](https://docs.sentry.io/platforms/react-native/): Error monitoring, tracing, replays, and user feedback.

## License

Licensed under the [Apache License 2.0](./LICENSE).
