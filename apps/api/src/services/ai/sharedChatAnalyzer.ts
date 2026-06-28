/**
 * Shared-chat analyzer (Acceptance Test 3).
 *
 * Turns a shared-chat transcript (live-scraped or seed fallback) into a
 * ReferenceFlow: the expected user prompts, expected agent behaviors, whether
 * photo upload / completion were observed, and free-text drift notes.
 *
 * Phase 1 is deterministic. The golden-flow generator consumes this output and
 * resolves conflicts in favor of the latest Slack requirement.
 */

import type {
  ReferenceFlow,
  ReferenceInteractionStep,
  ReferenceSource,
  ReferenceStepKind,
  SharedChatSeed,
} from '@launchlens/shared';

function classifyKind(
  role: 'user' | 'agent',
  text: string,
  declared?: ReferenceStepKind,
): ReferenceStepKind {
  if (declared) return declared;
  if (role === 'user') {
    return /\[uploads?\b|attach|photo of/i.test(text) ? 'photo_upload' : 'prompt';
  }
  if (/return to|head back|claim your prize|once you'?ve completed/i.test(text)) {
    return 'completion';
  }
  return 'response';
}

/** Detect a challenge/mission count asserted in the reference (e.g. "5 missions"). */
export function detectReferenceChallengeCount(flow: ReferenceFlow): number | null {
  for (const step of flow.transcript) {
    if (step.role !== 'agent') continue;
    const m = step.text.match(/(\d+)\s+(?:car[\s-]*)?(?:challenges|missions)/i);
    if (m) return Number.parseInt(m[1], 10);
  }
  return null;
}

/** Detect the booth phrase the reference uses on completion (e.g. "our booth"). */
export function detectReferenceBoothPhrase(flow: ReferenceFlow): string | null {
  const completion = flow.transcript.find((s) => s.kind === 'completion');
  if (!completion) return null;
  const m = completion.text.match(/(?:return to|head back to)\s+([^.!]+booth)/i);
  return m ? m[1].trim() : null;
}

export function analyzeSharedChat(
  seed: SharedChatSeed,
  source: ReferenceSource,
  screenshotPaths: string[] = [],
): ReferenceFlow {
  const transcript: ReferenceInteractionStep[] = seed.transcript.map((t, index) => ({
    index,
    role: t.role,
    text: t.text,
    kind: classifyKind(t.role, t.text, t.kind),
  }));

  const expectedUserPrompts = transcript
    .filter((s) => s.role === 'user' && s.kind === 'prompt')
    .map((s) => s.text);

  const agentTexts = transcript.filter((s) => s.role === 'agent').map((s) => s.text);
  const corpus = agentTexts.join('\n');

  const expectedAgentBehaviors: string[] = [];
  if (/dream holiday/i.test(corpus)) {
    expectedAgentBehaviors.push('Frames the prize as winning your dream holiday');
  }
  if (/challenges|missions|scavenger/i.test(corpus)) {
    expectedAgentBehaviors.push('Explains the car-photo scavenger hunt');
  }
  if (/\b1\)|find a /i.test(corpus)) {
    expectedAgentBehaviors.push('Lists the car missions to complete');
  }
  if (/hint/i.test(corpus)) {
    expectedAgentBehaviors.push('Provides hints on request');
  }

  const photoUploadObserved =
    seed.photo_upload_observed ?? transcript.some((s) => s.kind === 'photo_upload');
  if (photoUploadObserved) {
    expectedAgentBehaviors.push('Verifies finds from uploaded car photos');
  }

  const completionStep = transcript.find((s) => s.kind === 'completion');
  const completionObserved = seed.completion_observed ?? Boolean(completionStep);
  if (completionObserved) {
    expectedAgentBehaviors.push('Tells users to return to the booth to claim the prize');
  }

  const flow: ReferenceFlow = {
    source,
    url: seed.url,
    screenshotPaths,
    transcript,
    expectedUserPrompts,
    expectedAgentBehaviors,
    photoUploadObserved,
    completionObserved,
    completionBehavior: seed.completion_behavior ?? completionStep?.text,
    notes: [],
  };

  // Drift notes — surfaced in the report and used by the golden-flow generator.
  const refCount = detectReferenceChallengeCount(flow);
  if (refCount !== null) {
    flow.notes.push(`Reference interaction shows ${refCount} challenges/missions.`);
  }
  const boothPhrase = detectReferenceBoothPhrase(flow);
  if (boothPhrase) {
    flow.notes.push(`Reference completion tells users to return to "${boothPhrase}".`);
  }

  return flow;
}
