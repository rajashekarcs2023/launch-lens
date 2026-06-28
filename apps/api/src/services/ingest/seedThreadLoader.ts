/**
 * Seed Slack thread loader (Phase 1 input strategy).
 *
 * Phase 1 must run with NO Slack API, NO OAuth, NO Socket Mode. The launch
 * conversation comes entirely from `sample-data/slack-goodwood-thread.json`.
 * Live Slack ingestion is Phase 2 and intentionally not implemented here.
 */

import fs from 'node:fs';
import { parseSlackThread, type SlackThread } from '@launchlens/shared';
import { PATHS } from '../../config.js';

/** Load + validate the seed Slack thread from a path (defaults to the seed file). */
export function loadSeedThread(filePath: string = PATHS.seedSlackThread): SlackThread {
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `Seed Slack thread not found at ${filePath}. ` +
        `Phase 1 requires sample-data/slack-goodwood-thread.json.`,
    );
  }
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  return parseSlackThread(raw);
}

/** Flatten all message text into a single searchable corpus. */
export function threadCorpus(thread: SlackThread): string {
  return thread.messages.map((m) => m.text).join('\n');
}
