import { sentryVitePlugin } from '@sentry/vite-plugin'
import react from '@vitejs/plugin-react'
import { playwright } from '@vitest/browser-playwright'
import { defineConfig } from 'vitest/config'

const NODE_TEST_FILES = [
  'src/pages/__tests__/**/*.{test,spec}.{js,ts}',
  'api/__tests__/**/*.{test,spec}.{js,ts}',
]

// https://vite.dev/config/
export default defineConfig({
  envDir: './config/env',
  plugins: [
    react(),
    ...(process.env.SENTRY_AUTH_TOKEN
      ? [
          sentryVitePlugin({
            org: 'yabbadabbadev',
            project: 'yabbadabbadev',
            authToken: process.env.SENTRY_AUTH_TOKEN,
          }),
        ]
      : []),
  ],
  resolve: {
    tsconfigPaths: true,
    alias: {
      mocks: './src/mocks',
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-maplibre',
              test: /node_modules\/maplibre-gl/,
            },
            {
              name: 'vendor-leaflet',
              test: /node_modules\/(leaflet|@maplibre\/maplibre-gl-leaflet)/,
            },
            {
              name: 'vendor-react',
              test: /node_modules\/(react|react-dom|react-router|react-router-dom)/,
            },
            {
              name: 'vendor-configcat',
              test: /node_modules\/@configcat/,
            },
          ],
        },
      },
    },
  },
  test: {
    projects: [
      {
        extends: true,
        optimizeDeps: {
          include: ['react-dom/client'],
        },
        test: {
          name: 'browser',
          setupFiles: ['./setupBrowserTests.ts'],
          include: ['src/tests/flows/**/*.browser.test.{ts,tsx}'],
          globals: true,
          css: true,
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: NODE_TEST_FILES,
          globals: true,
        },
      },
    ],
  },
})
