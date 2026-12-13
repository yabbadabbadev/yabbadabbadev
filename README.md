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

## Deployment

Configured for **Vercel** via `vercel.json`, which rewrites all routes (`/(.*)`) to `/index.html` for client-side SPA routing.
