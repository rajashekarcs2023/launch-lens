/**
 * Golden flow generator (Acceptance Test 4) — real ASI:One participant flow.
 *
 * Combines the latest Slack-extracted LaunchSpec with the shared-chat
 * ReferenceFlow to produce the executable test plan that drives staging QA. When
 * the reference and the latest Slack requirement disagree (e.g. the reference
 * shows 5 challenges but Slack says 3), the LATEST SLACK REQUIREMENT WINS and
 * the disagreement is recorded as a SpecOverride.
 *
 * The flow mirrors how a real participant uses the agent:
 *   tag @ai-photo-hunt → "hi" → give a name → upload the photo for each selected
 *   mission (1, 3, 5) with a short text caption.
 *
 * IMPORTANT (ASI:One behavior): a message carrying an image must ALSO contain
 * at least one character of text, otherwise it will not send. Each upload step
 * therefore carries a `prompt` (the caption text) alongside its `imagePath`.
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

/** Test participant name supplied when the agent asks who is playing. */
export const PARTICIPANT_NAME = 'Rajashekar';

/** Short text caption sent with each mission photo (>= 1 char is required). */
export const UPLOAD_CAPTIONS = ['1st', '2nd', '3rd', '4th', '5th'];

/** Which sample photo verifies each selected mission. */
export const MISSION_IMAGE_BY_CHALLENGE: Record<string, string> = {
  '1': 'pre-1980-car.jpg',
  '3': 'japanese-sports-car.jpg',
  '5': 'convertible.jpg',
};

function imageForChallenge(challenge: string): string {
  const file = MISSION_IMAGE_BY_CHALLENGE[challenge] ?? 'pre-1980-car.jpg';
  return path.join(PATHS.sampleImages, file);
}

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
  opts: { agentHandle?: string; targetUrl?: string } = {},
): GoldenFlow {
  const agentHandle = opts.agentHandle ?? spec.agent_handle;
  const targetUrl = opts.targetUrl ?? spec.target_url;

  const steps: GoldenFlowStep[] = [
    {
      id: 'launch',
      order: 1,
      action: 'launch_agent',
      description: `Address the chat to ${agentHandle} on ${targetUrl}.`,
      prompt: agentHandle,
      expects: ['agent_launches'],
      measuresLatency: true,
    },
    {
      id: 'greet',
      order: 2,
      action: 'send_prompt',
      description: 'Greet the agent to start the giveaway flow.',
      prompt: 'hi',
      expects: ['dream_holiday_copy_present'],
      measuresLatency: true,
    },
    {
      id: 'name',
      order: 3,
      action: 'send_prompt',
      description: 'Provide a participant name when the agent asks.',
      prompt: PARTICIPANT_NAME,
      expects: [],
      measuresLatency: true,
    },
  ];

  // One upload step per selected mission, each with a text caption + its photo.
  spec.selected_challenges.forEach((challenge, i) => {
    const caption = UPLOAD_CAPTIONS[i] ?? `${i + 1}`;
    steps.push({
      id: `mission-${challenge}`,
      order: steps.length + 1,
      action: 'upload_image',
      description: `Upload the photo for mission ${challenge} with caption "${caption}".`,
      imagePath: imageForChallenge(challenge),
      prompt: caption, // caption text sent WITH the image (ASI:One needs text)
      expects: ['photo_upload_supported'],
      measuresLatency: true,
    });
  });

  return {
    id: 'goodwood-golden-flow-v1',
    targetUrl,
    agentHandle,
    generatedFrom: { slackSpec: true, sharedChatReference: true },
    referenceSource: reference.source,
    overrides: computeOverrides(spec, reference),
    steps,
    evalRules: buildDefaultEvalRules(spec),
  };
}
