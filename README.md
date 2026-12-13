# Travel Photography Map — Alex Fuentes

Interactive travel photography map for **Alex Fuentes** (`/`), featuring a hidden EXIF inspection/upload tool (`/upload`) and a static `/cv` route.

## Tech Stack

- **UI & Routing:** React 19, TypeScript 7, React Router DOM
- **Build & Test:** Vite 8, Vitest, Testing Library, MSW, Oxlint, Oxfmt
- **Map:** Leaflet + MapLibre GL (`@maplibre/maplibre-gl-leaflet`) with keyless OpenFreeMap Dark vector tiles
- **Image Pipeline:** Sharp, ExifReader

## Getting Started

- **Node.js:** Node 26 LTS (see `.nvmrc`)

```bash
nvm use
npm ci
```

## Scripts

| Command                | Description                                                         |
| ---------------------- | ------------------------------------------------------------------- |
| `npm run dev`          | Runs `scripts/process-images.js` and starts the Vite dev server     |
| `npm run build`        | Processes images, type-checks (`tsc -b`), and builds for production |
| `npm test`             | Runs the Vitest test suite (`npm test -- --run` for a single pass)  |
| `npm run lint`         | Runs Oxlint across the repository                                   |
| `npm run format`       | Formats files and sorts imports with Oxfmt                          |
| `npm run format:check` | Checks formatting with Oxfmt without modifying files                |
| `npm run preview`      | Previews the production build locally                               |

## Photo Pipeline

1. Place original JPEG images containing EXIF GPS metadata into `src/originals/`.
2. Run the processing script (also executed automatically by `dev` and `build`):

   ```bash
   node scripts/process-images.js
   ```

3. The script extracts GPS coordinates and capture dates into `src/photos-metadata.json` and generates resized `thumbnails/` (120×120) and `display/` (max 1200px) assets under `public/images/` (gitignored).

## Feature Flags (ConfigCat)

Feature flags are managed with **ConfigCat** (`@configcat/sdk/browser`) using the **Forever Free** plan (2 environments, up to 10 flags):

- **`Test`**: used for local development and Vercel Preview deployments.
- **`Production`**: used for Vercel Production deployments.

### Local Setup

1. Copy `.env.example` to `.env.local` (gitignored):

   ```bash
   cp .env.example .env.local
   ```

2. Set `VITE_CONFIGCAT_SDK_KEY` in `.env.local` to your ConfigCat **Test** environment SDK key.
   - If `VITE_CONFIGCAT_SDK_KEY` is omitted or empty, the app falls back to `DEFAULT_FEATURE_FLAGS` (`src/featureFlags/flags.ts`) without making any network requests.

### Active Flags

None currently active (`FEATURE_FLAGS` / `DEFAULT_FEATURE_FLAGS` in `src/featureFlags/flags.ts` are empty).

### Local Dev Overrides

In development (`import.meta.env.DEV`), you can override any registered flag locally without touching the ConfigCat dashboard (`LocalOverRemote`):

- **Query string:** append `?ff_<flagKey>=false` (or `true`) to the URL.
- **`localStorage`:** run in DevTools console:

  ```js
  localStorage.setItem('configcat_flag_overrides', '{"myFlagKey":false}')
  ```

### Adding and Retiring a Flag

1. Create the flag in ConfigCat (via the `configcat` MCP or dashboard, keeping within the 10-flag Forever Free plan limit).
2. Declare its constant in `FEATURE_FLAGS` and safe default value in `DEFAULT_FEATURE_FLAGS` (`src/featureFlags/flags.ts`).
3. Consume it anywhere under `<FeatureFlagsProvider>` by constant reference: `useFeatureFlag(FEATURE_FLAGS.MY_FLAG)` (never hardcode the raw flag string).
4. Test the feature outside-in in its own browser flow (`src/tests/flows/<feature>.browser.test.tsx`): keep positive (flag ON) tests permanent, and wrap negative (flag OFF) tests in an ephemeral block marked `// @ephemeral-ff: <FLAG_NAME>`.
5. Always schedule a dedicated flag-removal slice: remove conditional branches, remove the flag from `src/featureFlags/flags.ts`, delete `@ephemeral-ff` test blocks, and tag the flag as `pending-delete` in ConfigCat with `retired-at: YYYY-MM-DD` in `hint` (do **not** delete it in ConfigCat before merge). Final deletion is handled automatically by the monthly Vercel Schedule (`api/schedules/cleanup-retired-flags.ts`, `0 4 1 * *` UTC), which runs in **dry-run** mode until both `CONFIGCAT_API_BASIC_AUTH` (Production Secret) and `FF_CLEANUP_ENABLED=true` are set in Vercel Production (after ≥72h of live client telemetry) and only deletes a flag once per-flag telemetry (`flagEvaluated` → Redis `ff:last_seen:production`) confirms **0 evaluations in the last 72 hours** (`FF_RETIRE_COOLDOWN_HOURS`), ≥72h have elapsed since `retired-at`, and the key is absent from `src/featureFlags/flags.ts` (never use config JSON download counts as a proxy).

## Deployment

Configured for **Vercel** via `vercel.json`, which rewrites all routes (`/(.*)`) to `/index.html` for client-side SPA routing.
