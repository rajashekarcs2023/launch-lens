/**
 * Phase 1 deterministic pipeline.
 *
 *   seed Slack thread → LaunchSpec → ReferenceFlow (seed fallback) → GoldenFlow
 *
 * This runs fully offline (no Slack, no Gemini, no browser) and is the
 * "first working slice" required before the live Gemini Computer Use staging
 * run. The live staging run consumes the GoldenFlow this produces.
 */

import type {
  GoldenFlow,
  LaunchSpec,
  ReferenceFlow,
  SlackThread,
} from '@launchlens/shared';
import { loadSeedThread } from './ingest/seedThreadLoader.js';
import { extractRequirements } from './ai/requirementExtractor.js';
import { loadSharedChatSeed } from './ingest/sharedChatSeedLoader.js';
import { analyzeSharedChat } from './ai/sharedChatAnalyzer.js';
import { generateGoldenFlow } from './ai/goldenFlowGenerator.js';

export interface Phase1PipelineResult {
  thread: SlackThread;
  spec: LaunchSpec;
  referenceFlow: ReferenceFlow;
  goldenFlow: GoldenFlow;
}

/** Stage 1: load the seed thread and extract the launch spec. */
export function buildLaunchSpec(seedPath?: string): {
  thread: SlackThread;
  spec: LaunchSpec;
} {
  const thread = loadSeedThread(seedPath);
  const spec = extractRequirements(thread);
  return { thread, spec };
}

/**
 * Stage 2: learn the reference interaction flow.
 *
 * Phase 1 uses the seed fallback. The live Playwright reader
 * (services/browser/sharedChatReader.ts) produces a 'live' ReferenceFlow during
 * the Computer Use run; both implement the same ReferenceFlow contract.
 */
export function buildReferenceFlow(seedPath?: string): ReferenceFlow {
  const seed = loadSharedChatSeed(seedPath);
  return analyzeSharedChat(seed, 'seed_fallback');
}

/** Run the whole deterministic pipeline. */
export function runPhase1Pipeline(): Phase1PipelineResult {
  const { thread, spec } = buildLaunchSpec();
  const referenceFlow = buildReferenceFlow();
  const goldenFlow = generateGoldenFlow(spec, referenceFlow);
  return { thread, spec, referenceFlow, goldenFlow };
}
