/**
 * pnpm test:golden-flow
 *
 * Acceptance Test 4: golden flow generation. Runs the full deterministic
 * pipeline (seed → spec → reference → golden flow) and verifies the generated
 * flow has the required executable steps, image upload, latency measurement,
 * the challenge/mission/completion checks, and records reference→Slack overrides.
 */

import { runPhase1Pipeline } from '../services/pipeline.js';
import { REQUIRED_PROMPTS } from '../services/ai/goldenFlowGenerator.js';
import { Checker } from './_check.js';

function main(): void {
  const { spec, referenceFlow, goldenFlow } = runPhase1Pipeline();

  const c = new Checker('test:golden-flow — golden flow generation (Test 4)');
  c.note(`Generated from Slack spec + shared-chat reference (${referenceFlow.source})`);

  const stepExpects = goldenFlow.steps.flatMap((s) => s.expects);

  c.ok('generated from BOTH Slack spec and shared-chat reference',
    goldenFlow.generatedFrom.slackSpec && goldenFlow.generatedFrom.sharedChatReference);
  c.ok('has ≥6 executable steps', goldenFlow.steps.length >= 6, `${goldenFlow.steps.length} steps`);
  c.ok('includes an image-upload step',
    goldenFlow.steps.some((s) => s.action === 'upload_image'));
  c.ok('measures latency on every agent response',
    goldenFlow.steps.every((s) => s.measuresLatency));
  c.ok('includes challenge-count check',
    stepExpects.includes('challenge_count_must_be_3'));
  c.ok('includes selected-mission check',
    stepExpects.includes('selected_missions_must_be_1_3_5'));
  c.ok('includes completion-instruction check',
    stepExpects.includes('completion_message_must_include_fetch_ai_booth'));
  c.ok('does NOT accept 5 challenges as current',
    spec.challenge_count === 3 && !stepExpects.includes('challenge_count_must_be_5'));

  // The four required staging prompts (Test 6) must appear in the flow.
  const prompts = goldenFlow.steps.map((s) => s.prompt);
  for (const [key, value] of Object.entries(REQUIRED_PROMPTS)) {
    c.ok(`required prompt present: ${key}`, prompts.includes(value), value);
  }

  // Records shared-chat behavior overridden by Slack (Test 4 requirement).
  c.ok('records reference→Slack override(s)', goldenFlow.overrides.length >= 1,
    `${goldenFlow.overrides.length} override(s)`);
  c.ok('challenge_count override (5 → 3) recorded',
    goldenFlow.overrides.some(
      (o) => o.field === 'challenge_count' && Number(o.slackValue) === 3 && o.winner === 'slack',
    ));

  console.log('\n  Golden flow steps:');
  for (const s of goldenFlow.steps) {
    console.log(`    ${s.order}. [${s.action}] ${s.description}`);
    if (s.prompt) console.log(`         prompt: "${s.prompt}"`);
    if (s.imagePath) console.log(`         image: ${s.imagePath}`);
    if (s.expects.length) console.log(`         checks: ${s.expects.join(', ')}`);
  }
  console.log('\n  Reference → Slack overrides (latest Slack wins):');
  for (const o of goldenFlow.overrides) {
    console.log(`    - ${o.field}: reference=${o.sharedChatValue} → slack=${o.slackValue}`);
  }
  console.log(`\n  Regression rules seeded: ${goldenFlow.evalRules.map((r) => r.id).join(', ')}`);

  c.finish();
}

main();
