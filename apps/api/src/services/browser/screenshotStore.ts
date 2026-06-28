/**
 * Screenshot store for Computer Use runs.
 *
 * LaunchLens owns screenshots (the Computer Use contract requires every run to
 * produce them). Each run gets its own folder under artifacts/screenshots/<runId>;
 * captures are numbered so the action timeline can reference them by path.
 */

import path from 'node:path';
import type { Page } from 'playwright';
import { PATHS, ensureDir } from '../../config.js';

export interface CapturedScreenshot {
  /** Absolute path to the saved PNG. */
  path: string;
  /** Path relative to the repo root (handy for the report/web UI). */
  relativePath: string;
  index: number;
  label: string;
}

export interface ScreenshotStore {
  readonly runId: string;
  readonly dir: string;
  /** Screenshot the page, save it, and return its metadata. */
  capture(page: Page, label: string): Promise<CapturedScreenshot>;
  /** Screenshot into a PNG buffer without saving (used to feed Gemini). */
  buffer(page: Page): Promise<Buffer>;
  /** All saved screenshot paths so far. */
  list(): string[];
}

function slug(label: string): string {
  return label.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'shot';
}

export function createScreenshotStore(runId: string): ScreenshotStore {
  const dir = ensureDir(path.join(PATHS.screenshots, runId));
  const saved: string[] = [];
  let counter = 0;

  return {
    runId,
    dir,
    async capture(page, label) {
      const index = counter++;
      const filename = `${String(index).padStart(3, '0')}-${slug(label)}.png`;
      const abs = path.join(dir, filename);
      await page.screenshot({ path: abs });
      saved.push(abs);
      return {
        path: abs,
        relativePath: path.relative(PATHS.screenshots, abs),
        index,
        label,
      };
    },
    async buffer(page) {
      return page.screenshot();
    },
    list() {
      return [...saved];
    },
  };
}

/** Ensure the base screenshots directory exists (called at startup). */
export function ensureScreenshotRoot(): string {
  return ensureDir(PATHS.screenshots);
}
