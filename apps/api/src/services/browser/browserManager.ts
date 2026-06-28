/**
 * Browser manager.
 *
 * Opens a Chromium persistent context backed by the manually authenticated
 * staging profile (see `pnpm auth:setup`). LaunchLens NEVER automates Google
 * login and never stores credentials — it only reuses the profile a human
 * authenticated by hand.
 *
 * The same authenticated page is handed to the Gemini Computer Use runner, the
 * shared-chat reader, the auth check, and the scripted fallback.
 */

import path from 'node:path';
import { chromium, type BrowserContext, type Page } from 'playwright';
import type { LaunchLensConfig } from '@launchlens/shared';
import { ensureDir } from '../../config.js';

export interface BrowserSession {
  context: BrowserContext;
  page: Page;
  close(): Promise<void>;
}

/**
 * Launch a persistent, authenticated Chromium context for staging.asi1.ai.
 *
 * Reuses the first existing page in the profile if present, otherwise opens a
 * new one. Throws only if Chromium itself cannot launch (e.g. the browser is
 * not installed) — callers wrap this so Phase-1 commands still exit 0.
 */
export async function launchAuthenticatedBrowser(
  config: LaunchLensConfig,
  opts?: { headless?: boolean },
): Promise<BrowserSession> {
  // Ensure the profile dir's parent (e.g. auth/) exists before Playwright writes
  // the persistent profile into it.
  ensureDir(path.dirname(config.authProfileDir));

  const context = await chromium.launchPersistentContext(config.authProfileDir, {
    headless: opts?.headless ?? config.browserHeadless,
    viewport: { width: 1280, height: 800 },
    acceptDownloads: true,
    // Grant no permissions by default — staging should not be able to prompt
    // for location/camera/etc. during an automated QA run.
    permissions: [],
  });

  // Stop sites from triggering the native geolocation prompt during the run by
  // short-circuiting the API to a denied result. (Runs in the page, so use
  // globalThis to avoid needing DOM types in the API tsconfig.)
  await context.addInitScript(() => {
    const nav = (globalThis as unknown as { navigator?: { geolocation?: Record<string, unknown> } }).navigator;
    if (nav?.geolocation) {
      nav.geolocation.getCurrentPosition = (_success: unknown, error?: (e: unknown) => void) => {
        if (typeof error === 'function') {
          error({ code: 1, message: 'Geolocation denied for automated QA' });
        }
      };
      nav.geolocation.watchPosition = () => 0;
    }
  });

  const page = context.pages()[0] ?? (await context.newPage());

  return {
    context,
    page,
    async close() {
      await context.close();
    },
  };
}
