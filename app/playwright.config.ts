import { defineConfig, devices } from '@playwright/test';
// Roda contra o Supabase local (npx supabase start). Nunca contra o projeto real.
export default defineConfig({
  testDir: 'e2e', workers: 1, timeout: 60_000, expect: { timeout: 8_000 }, reporter: 'list',
  use: {
    ...devices['iPhone 13'], defaultBrowserType: 'chromium', baseURL: 'http://127.0.0.1:4173/', permissions: ['camera', 'clipboard-read', 'clipboard-write'],
    launchOptions: { executablePath: process.env.CHROME ?? undefined, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--no-proxy-server'] },
  },
  webServer: { command: 'npx vite build --mode local-teste && npx vite preview --mode local-teste --host 127.0.0.1 --port 4173', url: 'http://127.0.0.1:4173/', reuseExistingServer: false },
});
