import { defineConfig, devices } from '@playwright/test'

// E2E against the real stack. The backend and the frontend dev server must be running:
//   backend:  dotnet run --project src/Web --launch-profile http   (http://localhost:5084)
//   frontend: npm run dev                                         (http://localhost:5173)
// Override the frontend URL with E2E_BASE_URL when it runs on another port.
export default defineConfig({
  testDir: './e2e',
  // Vitest owns *.test.ts / *.spec.ts, so the E2E files use their own suffix.
  testMatch: '**/*.e2e.ts',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  // The login endpoint is rate limited: one worker keeps the number of logins low.
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'e2e-report' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    // Cross-browser check for the read-only suites: the business flows mutate the
    // database and already run once in Chromium.
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testIgnore: /(business|captures)/ },
  ],
})
