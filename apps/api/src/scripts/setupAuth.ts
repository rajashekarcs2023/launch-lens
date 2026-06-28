/**
 * pnpm auth:setup
 *
 * Opens a non-headless Chromium persistent context at staging.asi1.ai and waits
 * for the developer to MANUALLY complete the Google login. LaunchLens never
 * automates Google login and never stores credentials — once the human is logged
 * in and presses ENTER, the persistent profile (cookies/session) is saved for
 * later headless runs.
 */

import path from 'node:path';
import { chromium } from 'playwright';
import { loadConfig, ensureDir } from '../config.js';

/** Resolve when the developer presses ENTER on stdin. */
function waitForEnter(): Promise<void> {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    stdin.resume();
    stdin.once('data', () => {
      stdin.pause();
      resolve();
    });
  });
}

async function main(): Promise<void> {
  const config = loadConfig();

  console.log('\n========================================================');
  console.log('LaunchLens — pnpm auth:setup');
  console.log('========================================================');
  console.log(`  Profile dir: ${config.authProfileDir}`);
  console.log(`  Staging URL: ${config.stagingUrl}`);

  ensureDir(path.dirname(config.authProfileDir));

  let context;
  try {
    context = await chromium.launchPersistentContext(config.authProfileDir, {
      headless: false,
      viewport: { width: 1280, height: 800 },
      acceptDownloads: true,
    });
  } catch (err) {
    console.error('\nCould not launch Chromium. Is the browser installed?');
    console.error(`  ${(err as Error).message}`);
    console.error('\nInstall it with:\n  npx playwright install chromium\n');
    process.exitCode = 0;
    return;
  }

  try {
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(config.stagingUrl, { waitUntil: 'domcontentloaded' }).catch(() => {});

    console.log('\n────────────────────────────────────────────────────────');
    console.log('MANUAL LOGIN REQUIRED');
    console.log('  1. A Chromium window is open at staging.asi1.ai.');
    console.log('  2. Complete the Google login YOURSELF in that window.');
    console.log('     (LaunchLens never automates Google login or stores credentials.)');
    console.log('  3. When the app is fully loaded and authenticated, return here');
    console.log('     and press ENTER to save the profile.');
    console.log('────────────────────────────────────────────────────────\n');

    await waitForEnter();
  } finally {
    await context.close().catch(() => {});
  }

  console.log(`Auth profile saved to ${config.authProfileDir}`);
  process.exitCode = 0;
}

main().catch((err) => {
  console.error(`auth:setup error: ${(err as Error).message}`);
  process.exitCode = 0;
});
