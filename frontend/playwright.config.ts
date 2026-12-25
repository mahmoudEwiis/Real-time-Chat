import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';
import { databaseConnection } from './e2e/support/database';

const port = 5082;
const isCI = !!process.env['CI'];

/** Tests the built application in a browser, served by the API as in a deployment. */
export default defineConfig({
  testDir: 'e2e/tests',
  fullyParallel: true,
  forbidOnly: isCI,
  // A failure that does not repeat is still reported, as flaky.
  retries: isCI ? 1 : 0,
  workers: 2,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    // Installed on most computers and on the runners of GitHub, so nothing has to be downloaded.
    channel: 'chrome',
    locale: 'en-US',
    trace: 'retain-on-failure',
  },
  webServer: {
    // Another configuration than during development, whose files are in use while the API runs.
    command: 'dotnet run --configuration Release --no-launch-profile',
    cwd: resolve(__dirname, '../backend/src/RealTimeChat.Api'),
    url: `http://localhost:${port}/health/ready`,
    timeout: 120_000,
    env: {
      ASPNETCORE_ENVIRONMENT: 'Production',
      ASPNETCORE_URLS: `http://localhost:${port}`,
      ASPNETCORE_WEBROOT: resolve(__dirname, 'dist/realtime-chat/browser'),
      ConnectionStrings__Database: databaseConnection(),
      Database__MigrateOnStart: 'true',
      Jwt__SigningKey: 'end-to-end-tests-only-signing-key-0123456789',
      // All people in the tests share an address.
      RateLimiting__CredentialsPerMinute: '1000',
      RateLimiting__SessionPerMinute: '1000',
    },
  },
});
