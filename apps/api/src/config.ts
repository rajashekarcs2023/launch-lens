/**
 * Runtime configuration for LaunchLens.
 *
 * Loads `.env` from the repo root (Phase 1 needs NO Slack credentials and NO
 * Gemini key to run the deterministic seed → spec → reference → golden-flow
 * pipeline — those are only required for the live Computer Use staging run).
 */

import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import dotenv from 'dotenv';
import type { LaunchLensConfig } from '@launchlens/shared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** Repo root: apps/api/src/config.ts → ../../../ */
export const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

// Load .env from repo root if present. Missing .env is fine in Phase 1.
dotenv.config({ path: path.join(REPO_ROOT, '.env') });

function bool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return value.toLowerCase() === 'true' || value === '1';
}

function int(value: string | undefined, fallback: number): number {
  const n = Number.parseInt(value ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
}

/** Resolve a possibly-relative path against the repo root. */
export function resolveFromRoot(p: string): string {
  return path.isAbsolute(p) ? p : path.join(REPO_ROOT, p);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): LaunchLensConfig {
  return {
    nodeEnv: env.NODE_ENV ?? 'development',
    apiPort: int(env.API_PORT, 4000),
    webUrl: env.WEB_URL ?? 'http://localhost:3000',
    apiUrl: env.API_URL ?? 'http://localhost:4000',

    geminiApiKey: env.GEMINI_API_KEY ?? '',
    geminiModel: env.GEMINI_MODEL ?? 'gemini-2.5-flash',
    // The official Gemini Computer Use model. Override via env if your key has
    // access to a different/GA build.
    geminiComputerUseModel:
      env.GEMINI_COMPUTER_USE_MODEL ?? 'gemini-2.5-computer-use-preview-10-2025',

    stagingUrl: env.STAGING_URL ?? 'https://staging.asi1.ai',
    sharedChatUrl:
      env.SHARED_CHAT_URL ??
      'https://staging.asi1.ai/shared-chat/b4dff857-87ea-4dd6-a82e-03fba8ee8a05',
    targetAgentHandle: env.TARGET_AGENT_HANDLE ?? '@ai-photo-hunt',

    browserHeadless: bool(env.BROWSER_HEADLESS, false),
    authProfileDir: resolveFromRoot(env.AUTH_PROFILE_DIR ?? 'auth/asi1-profile'),
    authStorageState: resolveFromRoot(env.AUTH_STORAGE_STATE ?? 'auth/staging-auth.json'),

    useGeminiComputerUse: bool(env.USE_GEMINI_COMPUTER_USE, true),
    useScriptedFallback: bool(env.USE_SCRIPTED_FALLBACK, false),
    useSeededSlackThread: bool(env.USE_SEEDED_SLACK_THREAD, true),

    repoRoot: REPO_ROOT,
  };
}

/** Convenience paths used across scripts/services. */
export const PATHS = {
  seedSlackThread: path.join(REPO_ROOT, 'sample-data', 'slack-goodwood-thread.json'),
  sharedChatSeed: path.join(REPO_ROOT, 'sample-data', 'shared-chat-seed.json'),
  sampleImages: path.join(REPO_ROOT, 'sample-data', 'images'),
  screenshots: path.join(REPO_ROOT, 'artifacts', 'screenshots'),
  data: path.join(REPO_ROOT, 'data'),
};

/** Ensure a directory exists (used by screenshot/trace stores). */
export function ensureDir(dir: string): string {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
