# Travel Photography Map — Alex Fuentes

Interactive travel photography map for **Alex Fuentes** (`/`), featuring a hidden EXIF inspection/upload tool (`/upload`) and a static `/cv` route.

## Tech Stack

- **UI & Routing:** React 19, TypeScript 7, React Router DOM
- **Build & Test:** Vite 8, Vitest, Testing Library, MSW, Oxlint, Oxfmt
- **Map:** Leaflet + MapLibre GL (`@maplibre/maplibre-gl-leaflet`) with keyless OpenFreeMap Positron vector tiles recolored client-side to a vintage parchment style (see `DEC-005`)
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

1. Copy `config/env/.env.example` to `config/env/.env.local` (gitignored):

   ```bash
   cp config/env/.env.example config/env/.env.local
   ```

2. Set `VITE_CONFIGCAT_SDK_KEY` in `config/env/.env.local` to your ConfigCat **Test** environment SDK key.
   - If `VITE_CONFIGCAT_SDK_KEY` is omitted or empty, the app falls back to `DEFAULT_FEATURE_FLAGS` (`src/services/featureFlags/flags.ts`) without making any network requests.

### Active Flags

None currently active (`FEATURE_FLAGS` / `DEFAULT_FEATURE_FLAGS` in `src/services/featureFlags/flags.ts` are empty).

### Local Dev Overrides

In development (`import.meta.env.DEV`), you can override any registered flag locally without touching the ConfigCat dashboard (`LocalOverRemote`):

- **Query string:** append `?ff_<flagKey>=false` (or `true`) to the URL.
- **`localStorage`:** run in DevTools console:

  ```js
  localStorage.setItem('configcat_flag_overrides', '{"myFlagKey":false}')
  ```

### Adding and Retiring a Flag

1. Create the flag in ConfigCat (`Test` and `Production` environments) and declare its key + safe default in `src/services/featureFlags/flags.ts`.
2. Consume it under `<FeatureFlagsProvider>` via `useFeatureFlag(FEATURE_FLAGS.MY_FLAG)`.
3. For the full agent lifecycle (outside-in testing, `pending-delete` tagging, and the 72h-cooldown automated cleanup in `api/schedules/cleanup-retired-flags.ts`), see [docs/agent-playbooks/feature-flags-lifecycle.md](docs/agent-playbooks/feature-flags-lifecycle.md).

## Deployment

Configured for **Vercel** via `vercel.json`, which rewrites all routes (`/(.*)`) to `/index.html` for client-side SPA routing.
