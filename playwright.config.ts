import { defineConfig } from '@playwright/test';
export default defineConfig(
    {
        testDir: './tests/browser',
        fullyParallel: false,
        workers: 1,
        timeout: 60000,
        use:
        {
            baseURL: 'http://localhost:5187',
            channel: 'chrome',
            headless: true,
            actionTimeout: 10000,
            reducedMotion: 'reduce',
            viewport: { width: 1440, height: 1050 },
            screenshot: 'only-on-failure',
            trace: 'retain-on-failure',
        },
        webServer:
        {
            command: 'node scripts/browser-server.mjs',
            url: 'http://localhost:5187',
            reuseExistingServer: false,
            timeout: 180000,
        },
        reporter: 'list',
    },
);
