/**
 * pnpm test:fallback
 *
 * Runs the scripted Playwright fallback explicitly (no Gemini, no browser
 * required). This is a debugging / baseline path, NOT the product — Gemini
 * Computer Use is the core of LaunchLens. The result is always tagged
 * `mode: "scripted_fallback"`.
 */

import { loadConfig } from '../config.js';
import { runPhase1Pipeline } from '../services/pipeline.js';
import { runScriptedFallback } from '../services/browser/scriptedFallbackRunner.js';

async function main(): Promise<void> {
  const config = loadConfig();
  const { goldenFlow } = runPhase1Pipeline();

  console.log('\n========================================================');
  console.log('LaunchLens — Scripted Playwright Fallback (NOT the product)');
  console.log('========================================================');
  console.log('  Mode: Scripted Playwright Fallback');
  console.log('  Note: debugging / baseline path — NOT Gemini Computer Use.');
  console.log(`  Golden flow: ${goldenFlow.id} (${goldenFlow.steps.length} steps)`);

  const reason = 'USER_REQUESTED_FALLBACK';
  const result = await runScriptedFallback({ config, goldenFlow, reason });

  console.log('\n── Fallback summary ─────────────────────────────────────');
  console.log(`  Mode:        ${result.mode}`);
  console.log(`  Status:      ${result.status}`);
  console.log(`  Reason:      ${result.fallbackReason}`);
  console.log(`  Transcript:  ${result.transcript.length} entries`);
  console.log(`  Screenshots: ${result.screenshots.length}`);
  console.log('─────────────────────────────────────────────────────────');

  for (const entry of result.transcript) {
    const tag = entry.role === 'user' ? 'USER ' : 'AGENT';
    console.log(`  [${tag}] ${entry.text}`);
  }

  process.exitCode = 0;
}

main().catch((err) => {
  console.error(`runFallbackQa error: ${(err as Error).message}`);
  process.exitCode = 0;
});
