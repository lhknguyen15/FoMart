import { defineConfig } from '@playwright/test'

const real = !!process.env.FOMART_E2E_STORE
const timing = real && process.env.FOMART_TILL_TIMING === '1'
const settings = real && process.env.FOMART_SETTINGS_ONLY === '1'
const folder = settings ? 'settings-results' : 'test-results'
const purchasing = process.env.FOMART_PO_REVIEW === '1'
const api = process.env.FOMART_TEST_API_URL
if ((real || purchasing) && !/^http:\/\/127\.0\.0\.1:\d+$/.test(api ?? '')) {
  throw new Error('Expected a disposable loopback API')
}
if (!real && !purchasing && api) throw new Error('Use npm run test:e2e for a real API')
const baseURL = 'http://127.0.0.1:5187'

export default defineConfig({
  testDir: './tests', fullyParallel: false, workers: 1, timeout: 30_000,
  outputDir: folder,
  testMatch: timing ? '**/till-timing.spec.ts' : settings ? '**/store-settings.spec.ts' : purchasing ? ['**/purchase-orders.spec.ts', '**/order-receiving.spec.ts']
    : real ? ['**/*.e2e.spec.ts', '**/gross-profit.spec.ts'] : '**/gross-profit.spec.ts',
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never', outputFolder: settings ? 'settings-report' : 'playwright-report' }], ['junit', { outputFile: folder + '/browser.xml' }]],
  use: {
    channel: process.env.FOMART_BROWSER_CHANNEL, baseURL,
    trace: real || purchasing ? 'off' : 'retain-on-failure',
    screenshot: 'only-on-failure', video: real || purchasing ? 'off' : 'retain-on-failure',
  },
  webServer: {
    command: timing ? 'npm run preview -- --host 127.0.0.1 --port 5187 --strictPort' : 'npm run dev -- --host 127.0.0.1 --port 5187',
    url: baseURL, reuseExistingServer: false,
    env: { FOMART_TEST_HTTP: '1', FOMART_TEST_API_URL: api ?? 'http://127.0.0.1:1' },
  },
})
