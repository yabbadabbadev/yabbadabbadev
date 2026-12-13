import react from '@vitejs/plugin-react'
import { playwright } from '@vitest/browser-playwright'
import { defineConfig } from 'vitest/config'

const NODE_TEST_FILES = [
  'src/pages/__tests__/process-images.test.ts',
  'src/pages/__tests__/upload-photos-skill.test.js',
  'src/pages/__tests__/visual-tests-link.test.js',
  'src/pages/__tests__/routeGeometry.test.ts',
  'src/pages/__tests__/mapViewport.test.ts',
]

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
    alias: {
      mocks: './src/mocks',
    },
  },
  test: {
    projects: [
      {
        extends: true,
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
      {
        extends: true,
        test: {
          name: 'legacy-jsdom',
          environment: 'jsdom',
          setupFiles: ['./setupTests.ts'],
          include: ['src/pages/__tests__/*.{test,spec}.{js,ts,jsx,tsx}'],
          exclude: NODE_TEST_FILES,
          globals: true,
          css: true,
        },
      },
    ],
  },
})
