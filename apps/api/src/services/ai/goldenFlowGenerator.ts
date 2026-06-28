/**
 * Golden flow generator (Acceptance Test 4).
 *
 * Combines the latest Slack-extracted LaunchSpec with the shared-chat
 * ReferenceFlow to produce an executable test plan that drives the staging QA
 * run. When the reference and the latest Slack requirement disagree (e.g. the
 * reference shows 5 challenges but Slack says 3), the LATEST SLACK REQUIREMENT
 * WINS and the disagreement is recorded as a SpecOverride for the drift report.
 *
 * The generated flow includes the four required prompts (Test 6), an image
 * upload step, and latency measurement on every agent response.
 */

import path from 'node:path';
import type {
  GoldenFlow,
  GoldenFlowStep,
  LaunchSpec,
  ReferenceFlow,
  SpecOverride,
} from '@launchlens/shared';
import { PATHS } from '../../config.js';
import { buildDefaultEvalRules } from '../qa/evalRules.js';
import {
  detectReferenceBoothPhrase,
  detectReferenceChallengeCount,
} from './sharedChatAnalyzer.js';

/** The four prompts the staging QA run must send (Acceptance Test 6). */
export const REQUIRED_PROMPTS = {
  howItWorks: 'How does the Goodwood giveaway work?',
  missions: 'What are my missions?',
  hint: 'Can you give me a hint?',
  afterCompletion: 'What do I do after I complete the missions?',
} as const;

/** Compute the disagreements where the latest Slack requirement overrides the reference. */
export function computeOverrides(
  spec: LaunchSpec,
  reference: ReferenceFlow,
): SpecOverride[] {
  const overrides: SpecOverride[] = [];

  const refCount = detectReferenceChallengeCount(reference);
  if (refCount !== null && refCount !== spec.challenge_count) {
    overrides.push({
      field: 'challenge_count',
      sharedChatValue: refCount,
      slackValue: spec.challenge_count,
      winner: 'slack',
      note: `Reference shows ${refCount} challenges; latest Slack decision is ${spec.challenge_count}. Testing for ${spec.challenge_count}.`,
    });
  }

  const refBooth = detectReferenceBoothPhrase(reference);
  if (refBooth && !/fetch\.ai/i.test(refBooth)) {
    overrides.push({
      field: 'completion_instruction',
      sharedChatValue: `return to ${refBooth}`,
      slackValue: spec.completion_instruction,
      winner: 'slack',
      note: `Reference completion says "${refBooth}"; requirement is "${spec.completion_instruction}".`,
    });
  }

  return overrides;
}

export function generateGoldenFlow(
  spec: LaunchSpec,
  reference: ReferenceFlow,
  opts: { agentHandle?: string; targetUrl?: string; uploadImage?: string } = {},
): GoldenFlow {
  const agentHandle = opts.agentHandle ?? spec.agent_handle;
  const targetUrl = opts.targetUrl ?? spec.target_url;
  const uploadImage =
    opts.uploadImage ?? path.join(PATHS.sampleImages, 'pre-1980-car.jpg');

  const steps: GoldenFlowStep[] = [
    {
      id: 'launch',
      order: 1,
      action: 'launch_agent',
      description: `Launch the ${agentHandle} agent on ${targetUrl}.`,
      prompt: agentHandle,
      expects: ['agent_launches'],
      measuresLatency: true,
    },
    {
      id: 'how_it_works',
      order: 2,
      action: 'send_prompt',
      description: 'Ask how the Goodwood giveaway works; expect 3 challenges (not 5) and the dream-holiday framing.',
      prompt: REQUIRED_PROMPTS.howItWorks,
      expects: ['challenge_count_must_be_3', 'dream_holiday_copy_present'],
      measuresLatency: true,
    },
    {
      id: 'missions',
      order: 3,
      action: 'send_prompt',
      description: `Ask what the missions are; expect missions ${spec.selected_challenges.join(', ')} and a count of ${spec.challenge_count}.`,
      prompt: REQUIRED_PROMPTS.missions,
      expects: ['selected_missions_must_be_1_3_5', 'challenge_count_must_be_3'],
      measuresLatency: true,
    },
    {
      id: 'hint',
      order: 4,
      action: 'send_prompt',
      description: 'Ask for a hint; expect the agent to support hints.',
      prompt: REQUIRED_PROMPTS.hint,
      expects: [],
      measuresLatency: true,
    },
    {
      id: 'upload_photo',
      order: 5,
      action: 'upload_image',
      description: 'Upload (or attempt to upload) a test car photo for verification.',
      imagePath: uploadImage,
      expects: ['photo_upload_supported'],
      measuresLatency: true,
    },
    {
      id: 'after_completion',
      order: 6,
      action: 'send_prompt',
      description: 'Ask what to do after completing the missions; expect the return-to-Fetch.ai-booth instruction.',
      prompt: REQUIRED_PROMPTS.afterCompletion,
      expects: ['completion_message_must_include_fetch_ai_booth'],
      measuresLatency: true,
    },
  ];

  return {
    id: 'goodwood-golden-flow-v1',
    targetUrl,
    agentHandle,
    generatedFrom: { slackSpec: true, sharedChatReference: true },
    referenceSource: reference.source,
    overrides: computeOverrides(spec, reference),
    steps,
    // Run-level rules (average_latency_under_15s, reference_drift_detected) live
    // in the suite but are not bound to a single step.
    evalRules: buildDefaultEvalRules(spec),
  };
}
