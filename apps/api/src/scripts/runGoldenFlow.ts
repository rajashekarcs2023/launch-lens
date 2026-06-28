/**
 * pnpm test:golden-flow
 *
 * Acceptance Test 4: golden flow generation. Runs the full deterministic
 * pipeline (seed → spec → reference → golden flow) and verifies the generated
 * flow follows the real ASI:One participant journey — tag the agent, greet, give
 * a name, then upload one captioned photo per selected mission (1, 3, 5) — with
 * latency measurement and the reference→Slack overrides recorded.
 */

import { runPhase1Pipeline } from '../services/pipeline.js';
import {
  MISSION_IMAGE_BY_CHALLENGE,
  PARTICIPANT_NAME,
} from '../services/ai/goldenFlowGenerator.js';
import { Checker } from './_check.js';

function main(): void {
  const { spec, referenceFlow, goldenFlow } = runPhase1Pipeline();

  const c = new Checker('test:golden-flow — golden flow generation (Test 4)');
  c.note(`Generated from Slack spec + shared-chat reference (${referenceFlow.source})`);

  const uploads = goldenFlow.steps.filter((s) => s.action === 'upload_image');
  const prompts = goldenFlow.steps.filter((s) => s.action === 'send_prompt').map((s) => s.prompt);

  c.ok('generated from BOTH Slack spec and shared-chat reference',
    goldenFlow.generatedFrom.slackSpec && goldenFlow.generatedFrom.sharedChatReference);
  c.ok('has ≥6 executable steps', goldenFlow.steps.length >= 6, `${goldenFlow.steps.length} steps`);
  c.ok('first step addresses the agent handle',
    goldenFlow.steps[0]?.action === 'launch_agent' && goldenFlow.steps[0]?.prompt === spec.agent_handle,
    goldenFlow.steps[0]?.prompt);
  c.ok('greets with "hi"', prompts.includes('hi'));
  c.ok('provides a participant name', prompts.includes(PARTICIPANT_NAME), PARTICIPANT_NAME);
  c.ok('measures latency on every step', goldenFlow.steps.every((s) => s.measuresLatency));

  c.ok('one upload per selected mission',
    uploads.length === spec.selected_challenges.length,
    `${uploads.length} uploads for missions ${spec.selected_challenges.join(', ')}`);
  c.ok('every upload has an image AND a text caption (ASI:One needs text)',
    uploads.every((s) => Boolean(s.imagePath) && Boolean(s.prompt)));
  c.ok('uploads map missions 1/3/5 to their photos',
    spec.selected_challenges.every((ch) => {
      const file = MISSION_IMAGE_BY_CHALLENGE[ch];
      return file ? uploads.some((u) => u.imagePath?.endsWith(file)) : true;
    }));
  c.ok('does NOT accept 5 challenges as current', spec.challenge_count === 3);

  c.ok('records reference→Slack override(s)', goldenFlow.overrides.length >= 1,
    `${goldenFlow.overrides.length} override(s)`);
  c.ok('challenge_count override (5 → 3) recorded',
    goldenFlow.overrides.some(
      (o) => o.field === 'challenge_count' && Number(o.slackValue) === 3 && o.winner === 'slack',
    ));

  console.log('\n  Golden flow steps:');
  for (const s of goldenFlow.steps) {
    console.log(`    ${s.order}. [${s.action}] ${s.description}`);
    if (s.prompt) console.log(`         text: "${s.prompt}"`);
    if (s.imagePath) console.log(`         image: ${s.imagePath.split('/').slice(-1)[0]}`);
  }
  console.log('\n  Reference → Slack overrides (latest Slack wins):');
  for (const o of goldenFlow.overrides) {
    console.log(`    - ${o.field}: reference=${o.sharedChatValue} → slack=${o.slackValue}`);
  }

  c.finish();
}

main();
