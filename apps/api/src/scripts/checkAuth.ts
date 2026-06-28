/**
 * pnpm auth:check
 *
 * Opens the persistent profile headless, navigates to staging, and prints
 * exactly `AUTH_OK` or `AUTH_REQUIRED`. This is a status check, so it never
 * fails the process (exit 0 either way) and degrades cleanly when the browser is
 * not installed.
 */

import { loadConfig } from '../config.js';
import { launchAuthenticatedBrowser } from '../services/browser/browserManager.js';
import { isAuthenticated } from '../services/browser/authSession.js';

async function main(): Promise<void> {
  const config = loadConfig();

  let session;
  try {
    session = await launchAuthenticatedBrowser(config, { headless: true });
  } catch (err) {
    console.log('AUTH_REQUIRED');
    console.log(`  (browser launch failed: ${(err as Error).message})`);
    console.log('  Hint: run "npx playwright install chromium", then "pnpm auth:setup".');
    process.exitCode = 0;
    return;
  }

  try {
    const authed = await isAuthenticated(session.page, config);
    console.log(authed ? 'AUTH_OK' : 'AUTH_REQUIRED');
    if (!authed) console.log('  Hint: run "pnpm auth:setup" to authenticate this profile.');
  } finally {
    await session.close().catch(() => {});
  }

  // Status check only — never fail the process.
  process.exitCode = 0;
}

main().catch((err) => {
  console.log('AUTH_REQUIRED');
  console.log(`  (error: ${(err as Error).message})`);
  process.exitCode = 0;
});
