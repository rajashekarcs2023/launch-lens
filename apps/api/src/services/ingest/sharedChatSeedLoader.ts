/**
 * Shared-chat seed loader.
 *
 * Loads the seed fallback transcript (`sample-data/shared-chat-seed.json`) used
 * when the live shared-chat page cannot be opened. The live Playwright reader
 * lives in services/browser/sharedChatReader.ts and falls back to this loader.
 */

import fs from 'node:fs';
import { parseSharedChatSeed, type SharedChatSeed } from '@launchlens/shared';
import { PATHS } from '../../config.js';

export function loadSharedChatSeed(
  filePath: string = PATHS.sharedChatSeed,
): SharedChatSeed {
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `Shared-chat seed not found at ${filePath}. ` +
        `Phase 1 requires sample-data/shared-chat-seed.json as the fallback.`,
    );
  }
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  return parseSharedChatSeed(raw);
}
