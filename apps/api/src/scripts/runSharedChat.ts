/**
 * pnpm test:shared-chat
 *
 * Acceptance Test 3: shared-chat reference learning. Phase 1 loads the seed
 * fallback transcript and produces a ReferenceFlow with ≥4 interaction steps,
 * expected prompts, expected agent behaviors, photo-upload + completion
 * detection, and marks whether live or seed fallback was used.
 */

import { buildReferenceFlow } from '../services/pipeline.js';
import { Checker } from './_check.js';

function main(): void {
  const flow = buildReferenceFlow();

  const c = new Checker('test:shared-chat — reference learning (Test 3)');
  c.note(`Reference source: ${flow.source}  (live page not opened in Phase 1)`);
  c.note(`URL: ${flow.url ?? '(none)'}`);

  c.ok('marks live vs seed fallback', flow.source === 'seed_fallback' || flow.source === 'live', flow.source);
  c.ok('produces ≥4 reference interaction steps', flow.transcript.length >= 4, `${flow.transcript.length} steps`);
  c.ok('identifies expected user prompts', flow.expectedUserPrompts.length >= 1, `${flow.expectedUserPrompts.length} prompts`);
  c.ok('identifies expected agent behaviors', flow.expectedAgentBehaviors.length >= 1, `${flow.expectedAgentBehaviors.length} behaviors`);
  c.ok('identifies photo-upload behavior', flow.photoUploadObserved === true);
  c.ok('identifies completion behavior', flow.completionObserved === true);

  console.log('\n  Expected user prompts:');
  for (const p of flow.expectedUserPrompts) console.log(`    - ${p}`);
  console.log('\n  Expected agent behaviors:');
  for (const b of flow.expectedAgentBehaviors) console.log(`    - ${b}`);
  if (flow.notes.length) {
    console.log('\n  Drift notes:');
    for (const n of flow.notes) console.log(`    - ${n}`);
  }

  c.finish();
}

main();
