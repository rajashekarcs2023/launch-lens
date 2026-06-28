/**
 * Shared-chat reader (live, with seed fallback).
 *
 * Before testing staging blindly, LaunchLens learns the expected interaction
 * flow from the shared-chat reference URL. This module attempts a best-effort
 * live scrape of that page and, on ANY failure (or too few steps), falls back to
 * the seed transcript (`sample-data/shared-chat-seed.json`).
 *
 * Both paths produce the same `ReferenceFlow` contract via `analyzeSharedChat`,
 * so the golden-flow generator and report don't care which source was used.
 */

import type { Page } from 'playwright';
import type {
  LaunchLensConfig,
  ReferenceFlow,
  ReferenceRole,
  SharedChatSeed,
} from '@launchlens/shared';
import { loadSharedChatSeed } from '../ingest/sharedChatSeedLoader.js';
import { analyzeSharedChat } from '../ai/sharedChatAnalyzer.js';
import type { ScreenshotStore } from './screenshotStore.js';

/** A minimal scraped message before it is classified by the analyzer. */
type ScrapedStep = { role: ReferenceRole; text: string };

/**
 * Best-effort scrape of visible message bubbles. The live ASI:One shared-chat
 * DOM is not finalized in Phase 1, so this probes a few common container
 * patterns; if none match it returns [] and the caller falls back to the seed
 * (honest skeleton behavior — it never invents a transcript).
 */
async function scrapeTranscript(page: Page): Promise<ScrapedStep[]> {
  try {
    const candidates = await page
      .locator('[data-message-role], [data-role], [class*="message"]')
      .all()
      .catch(() => []);

    const steps: ScrapedStep[] = [];
    for (const el of candidates) {
      const text = (await el.innerText().catch(() => '')).trim();
      if (!text) continue;
      const roleAttr =
        (await el.getAttribute('data-message-role').catch(() => null)) ??
        (await el.getAttribute('data-role').catch(() => null)) ??
        '';
      const role: ReferenceRole = /user|you|human/i.test(roleAttr) ? 'user' : 'agent';
      steps.push({ role, text });
    }
    return steps;
  } catch {
    return [];
  }
}

/**
 * Read the live shared-chat reference page.
 *
 * Screenshots the page (if a store is provided) and scrapes its transcript.
 * THROWS when fewer than 2 steps are recovered so the caller falls back to the
 * seed transcript.
 */
export async function readSharedChatLive(
  page: Page,
  config: LaunchLensConfig,
  screenshotStore?: ScreenshotStore,
): Promise<ReferenceFlow> {
  await page.goto(config.sharedChatUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500).catch(() => {});

  const screenshotPaths: string[] = [];
  if (screenshotStore) {
    const shot = await screenshotStore.capture(page, 'shared-chat-reference').catch(() => null);
    if (shot) screenshotPaths.push(shot.path);
  }

  const scraped = await scrapeTranscript(page);
  if (scraped.length < 2) {
    throw new Error(
      `Live shared-chat scrape yielded ${scraped.length} step(s) (<2) — falling back to seed.`,
    );
  }

  const seed: SharedChatSeed = {
    source: 'live_shared_chat',
    url: config.sharedChatUrl,
    transcript: scraped,
  };
  return analyzeSharedChat(seed, 'live', screenshotPaths);
}

/**
 * Unified entry point used by the Computer Use run script.
 *
 * If `opts.live` and a `page` are provided, attempt the live read; on ANY error
 * fall back to the seed transcript. With no page (the default), return the seed
 * fallback directly.
 */
export async function loadReferenceFlow(
  config: LaunchLensConfig,
  opts?: { page?: Page; live?: boolean; screenshotStore?: ScreenshotStore },
): Promise<ReferenceFlow> {
  if (opts?.live && opts.page) {
    try {
      return await readSharedChatLive(opts.page, config, opts.screenshotStore);
    } catch {
      // Fall through to the deterministic seed fallback.
    }
  }
  return analyzeSharedChat(loadSharedChatSeed(), 'seed_fallback');
}
