/**
 * Lightweight, dependency-free runtime validators for the LaunchLens shared
 * types. We avoid pulling in a schema library so `@launchlens/shared` stays
 * zero-dependency; these guards exist to fail loudly on malformed seed files.
 */

import type { SlackThread, SlackMessage, SharedChatSeed } from './types.js';

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function requireString(obj: Record<string, unknown>, key: string, ctx: string): string {
  const v = obj[key];
  if (typeof v !== 'string') {
    throw new Error(`[${ctx}] expected string field "${key}", got ${typeof v}`);
  }
  return v;
}

/** Validate + narrow an unknown value (parsed JSON) into a SlackThread. */
export function parseSlackThread(raw: unknown): SlackThread {
  if (!isObject(raw)) {
    throw new Error('[SlackThread] root must be an object');
  }
  if (!Array.isArray(raw.messages)) {
    throw new Error('[SlackThread] "messages" must be an array');
  }
  const messages: SlackMessage[] = raw.messages.map((m, i) => {
    if (!isObject(m)) {
      throw new Error(`[SlackThread] message[${i}] must be an object`);
    }
    return {
      user: requireString(m, 'user', `SlackThread.messages[${i}]`),
      timestamp: requireString(m, 'timestamp', `SlackThread.messages[${i}]`),
      text: requireString(m, 'text', `SlackThread.messages[${i}]`),
    };
  });

  return {
    source: typeof raw.source === 'string' ? raw.source : 'seeded_slack_thread',
    channel_name: typeof raw.channel_name === 'string' ? raw.channel_name : '',
    thread_title: typeof raw.thread_title === 'string' ? raw.thread_title : '',
    messages,
    expected_extraction: isObject(raw.expected_extraction)
      ? raw.expected_extraction
      : undefined,
  };
}

/** Validate + narrow an unknown value (parsed JSON) into a SharedChatSeed. */
export function parseSharedChatSeed(raw: unknown): SharedChatSeed {
  if (!isObject(raw)) {
    throw new Error('[SharedChatSeed] root must be an object');
  }
  if (!Array.isArray(raw.transcript)) {
    throw new Error('[SharedChatSeed] "transcript" must be an array');
  }
  const transcript = raw.transcript.map((t, i) => {
    if (!isObject(t)) {
      throw new Error(`[SharedChatSeed] transcript[${i}] must be an object`);
    }
    const role: 'user' | 'agent' =
      t.role === 'agent' ? 'agent' : t.role === 'user' ? 'user' : (() => {
        throw new Error(
          `[SharedChatSeed] transcript[${i}].role must be "user" or "agent"`,
        );
      })();
    return {
      role,
      text: requireString(t, 'text', `SharedChatSeed.transcript[${i}]`),
      kind: typeof t.kind === 'string' ? (t.kind as SharedChatSeed['transcript'][number]['kind']) : undefined,
    };
  });

  return {
    source: typeof raw.source === 'string' ? raw.source : 'seed_shared_chat',
    url: typeof raw.url === 'string' ? raw.url : '',
    title: typeof raw.title === 'string' ? raw.title : undefined,
    transcript,
    photo_upload_observed:
      typeof raw.photo_upload_observed === 'boolean' ? raw.photo_upload_observed : undefined,
    completion_observed:
      typeof raw.completion_observed === 'boolean' ? raw.completion_observed : undefined,
    completion_behavior:
      typeof raw.completion_behavior === 'string' ? raw.completion_behavior : undefined,
  };
}
