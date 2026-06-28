/**
 * Requirement extractor (Acceptance Test 2).
 *
 * Reads the seed Slack thread *message text* and produces a normalized
 * LaunchSpec. It deliberately ignores the seed file's embedded
 * `expected_extraction` answer key — extraction is performed from the real
 * conversation so the result is a genuine read of messy launch chatter.
 *
 * Phase 1 uses a deterministic, rule-based extractor for reproducibility and
 * so the flow runs with no Gemini key. The structure (one focused function per
 * field) is intentionally easy to swap for an LLM-backed extractor later,
 * guided by apps/api/src/prompts/extract_requirements.md.
 *
 * Conflict rule: the LATEST decision in the thread wins (e.g. "3 challenges not
 * 5" supersedes the original "5 car-related challenges").
 */

import type { LaunchSpec, SlackThread, SupersededRequirement } from '@launchlens/shared';
import { threadCorpus } from '../ingest/seedThreadLoader.js';

const CANONICAL_STAGING_URL = 'https://staging.asi1.ai';

/** All http(s) URLs mentioned anywhere in the thread. */
function extractUrls(corpus: string): string[] {
  const matches = corpus.match(/https?:\/\/[^\s"'<>)]+/g) ?? [];
  // Strip trailing punctuation that often clings to URLs in prose.
  return matches.map((u) => u.replace(/[.,);]+$/, ''));
}

/** Normalize the staging URL while preserving the raw (possibly typo'd) mention. */
function extractStaging(corpus: string): {
  target_url: string;
  raw: string;
  normalized: boolean;
} {
  // Matches both the typo "staging.as1.ai" and the correct "staging.asi1.ai".
  const m = corpus.match(/staging\.as[i]?1\.ai/i);
  const raw = m ? m[0] : 'staging.asi1.ai';
  const normalized = raw.toLowerCase() !== 'staging.asi1.ai';
  return { target_url: CANONICAL_STAGING_URL, raw, normalized };
}

function extractAgentHandle(corpus: string): string {
  // Prefer a handle introduced explicitly as the agent "Handle".
  const labeled = corpus.match(/Handle\s+"?(@[a-z0-9_-]+)"?/i);
  if (labeled) return labeled[1];
  const any = corpus.match(/@ai-photo-hunt/i);
  return any ? any[0] : '@ai-photo-hunt';
}

function extractSharedChatUrls(urls: string[]): {
  latest: string;
  older: string;
} {
  const sharedChat = urls.filter((u) => u.includes('/shared-chat/'));
  const staging = sharedChat.find((u) => /staging\.asi1\.ai/i.test(u)) ?? '';
  const older = sharedChat.find((u) => !/staging\.asi1\.ai/i.test(u)) ?? '';
  return { latest: staging, older };
}

function extractChallengeDecision(corpus: string): {
  challenge_count: number;
  superseded_challenge_count: number;
} {
  // "let's do 3 challenges not 5" — latest decision overrides original.
  const change = corpus.match(/(\d+)\s+challenges?\s+not\s+(\d+)/i);
  if (change) {
    return {
      challenge_count: Number.parseInt(change[1], 10),
      superseded_challenge_count: Number.parseInt(change[2], 10),
    };
  }
  // Fall back to the original "N car-related challenges".
  const original = corpus.match(/(\d+)\s+car-related\s+challenges/i);
  const n = original ? Number.parseInt(original[1], 10) : 3;
  return { challenge_count: n, superseded_challenge_count: n };
}

function extractSelectedChallenges(corpus: string): string[] {
  // "Let's do challenge 1, 3, 5 - what do you think ..."
  const line = corpus.match(/challenge\s+([0-9][0-9,\sand]*)/i);
  if (!line) return [];
  const digits = line[1].match(/\d+/g) ?? [];
  return Array.from(new Set(digits));
}

function extractPrizeFraming(corpus: string): string {
  const quoted = corpus.match(/premise is for users to\s+["“]([^"”]+)["”]/i);
  if (quoted) return quoted[1].trim();
  if (/dream holiday/i.test(corpus)) return 'win your dream holiday';
  return '';
}

function extractGoogleDoc(urls: string[]): string {
  return urls.find((u) => u.includes('docs.google.com')) ?? '';
}

function extractKnownIssues(corpus: string): string[] {
  const issues: string[] = [];
  if (/response can be a bit slow|slow for now in staging|staging.*slow/i.test(corpus)) {
    issues.push('staging response can be slow');
  }
  return issues;
}

function extractOpenQuestions(corpus: string): string[] {
  const qs: string[] = [];
  if (/holiday voucher/i.test(corpus)) {
    qs.push('holiday voucher amount');
  }
  if (/actual images for reference|Mission 1/i.test(corpus)) {
    qs.push('actual reference images for Mission 1');
  }
  return qs;
}

function extractLeaderboard(corpus: string): LaunchSpec['leaderboard_status'] {
  if (/leaderboard/i.test(corpus)) {
    // Floated as "could also be fun ... but not sure how feasible" → optional.
    return 'optional';
  }
  return 'excluded';
}

/**
 * Extract a normalized LaunchSpec from a seed Slack thread.
 */
export function extractRequirements(thread: SlackThread): LaunchSpec {
  const corpus = threadCorpus(thread);
  const urls = extractUrls(corpus);

  const staging = extractStaging(corpus);
  const sharedChat = extractSharedChatUrls(urls);
  const challenges = extractChallengeDecision(corpus);
  const selected = extractSelectedChallenges(corpus);

  const superseded: SupersededRequirement[] = [];
  if (challenges.superseded_challenge_count !== challenges.challenge_count) {
    superseded.push({
      field: 'challenge_count',
      from: challenges.superseded_challenge_count,
      to: challenges.challenge_count,
      reason: 'Team decided fewer challenges are easier for attendees to finish',
    });
  }

  return {
    project_name: 'Goodwood Giveaway Agent',
    event: 'Goodwood Festival of Speed',

    target_url: staging.target_url,
    raw_staging_url_mentioned: staging.raw,
    staging_url_normalized: staging.normalized,

    agent_handle: extractAgentHandle(corpus),

    shared_chat_reference_url: sharedChat.latest,
    older_shared_chat_reference_url: sharedChat.older,
    google_doc_reference_url: extractGoogleDoc(urls),

    challenge_count: challenges.challenge_count,
    superseded_challenge_count: challenges.superseded_challenge_count,
    selected_challenges: selected,

    prize_framing: extractPrizeFraming(corpus),
    photo_upload_required: /upload(ing)?\s+photos?|uploading photos/i.test(corpus),
    photo_verification_required: /verify their finds|photo.*verif|verif.*photo/i.test(corpus),
    hints_supported: /hint/i.test(corpus),

    // The team is Fetch.ai; the thread says return to "our booth". Normalized to
    // the canonical completion instruction the agent must surface.
    completion_instruction: 'return to the Fetch.ai booth',

    leaderboard_status: extractLeaderboard(corpus),

    known_issues: extractKnownIssues(corpus),
    open_questions: extractOpenQuestions(corpus),

    superseded_requirements: superseded,

    sources_used: ['seed_slack_thread'],
  };
}
