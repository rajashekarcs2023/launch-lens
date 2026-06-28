/**
 * pnpm test:computer-use  /  pnpm test:staging
 *
 * Orchestrates the live staging QA run, resiliently:
 *
 *   seed → spec → reference → golden flow
 *     → (flags / key / auth gates)
 *     → open shared-chat reference (evidence)
 *     → Gemini Computer Use on @ai-photo-hunt
 *     → scripted fallback only if Computer Use is unavailable
 *
 * This is a Phase-1 skeleton: it ALWAYS exits 0. With no GEMINI_API_KEY, no auth,
 * or no installed browser it prints a clear status and runs the clearly-marked
 * scripted fallback instead of crashing the demo.
 */

import { loadConfig } from '../config.js';
import { runPhase1Pipeline } from '../services/pipeline.js';
import {
  launchAuthenticatedBrowser,
  type BrowserSession,
} from '../services/browser/browserManager.js';
import { isAuthenticated } from '../services/browser/authSession.js';
import { loadReferenceFlow } from '../services/browser/sharedChatReader.js';
import { runComputerUseGoldenFlow } from '../services/browser/computerUseRunner.js';
import { runScriptedFallback } from '../services/browser/scriptedFallbackRunner.js';
import type { ComputerUseRunResult } from '@launchlens/shared';

function printSummary(result: ComputerUseRunResult): void {
  console.log('\n── Run summary ──────────────────────────────────────────');
  console.log(`  Mode:         ${result.mode}`);
  console.log(`  Status:       ${result.status}`);
  if (result.fallbackReason) console.log(`  Reason:       ${result.fallbackReason}`);
  console.log(`  Trace events: ${result.trace.length}`);
  console.log(`  Screenshots:  ${result.screenshots.length}`);
  console.log(`  Transcript:   ${result.transcript.length} entries`);
  console.log('─────────────────────────────────────────────────────────');
}

async function main(): Promise<void> {
  const config = loadConfig();
  const { spec, referenceFlow, goldenFlow } = runPhase1Pipeline();

  const intendedMode =
    config.useScriptedFallback || !config.useGeminiComputerUse
      ? 'scripted_fallback (flag)'
      : 'gemini_computer_use';

  console.log('\n========================================================');
  console.log('LaunchLens — Live Staging QA (Gemini Computer Use)');
  console.log('========================================================');
  console.log(`  Target URL:    ${spec.target_url}`);
  console.log(`  Agent handle:  ${spec.agent_handle}`);
  console.log(`  Golden flow:   ${goldenFlow.id} (${goldenFlow.steps.length} steps)`);
  console.log(`  Reference src: ${referenceFlow.source}`);
  console.log(`  Intended mode: ${intendedMode}`);

  // (b) Explicit fallback flag — run the clearly-marked scripted fallback.
  if (config.useScriptedFallback || !config.useGeminiComputerUse) {
    const result = await runScriptedFallback({
      config,
      goldenFlow,
      reason: 'USE_SCRIPTED_FALLBACK flag set',
    });
    printSummary(result);
    process.exitCode = 0;
    return;
  }

  // (c) No API key — Computer Use is unavailable; fall back clearly.
  if (!config.geminiApiKey) {
    console.log('\nCOMPUTER_USE_UNAVAILABLE — GEMINI_API_KEY not set');
    const result = await runScriptedFallback({
      config,
      goldenFlow,
      reason: 'COMPUTER_USE_UNAVAILABLE: no GEMINI_API_KEY',
    });
    printSummary(result);
    process.exitCode = 0;
    return;
  }

  // (d) Live run.
  let session: BrowserSession | null = null;
  try {
    session = await launchAuthenticatedBrowser(config, { headless: config.browserHeadless });

    const authed = await isAuthenticated(session.page, config);
    if (!authed) {
      console.log('\nAUTH_REQUIRED — run pnpm auth:setup');
      await session.close().catch(() => {});
      process.exitCode = 0;
      return;
    }

    // Open the shared-chat reference first (best-effort, for evidence/learning).
    try {
      const live = await loadReferenceFlow(config, { page: session.page, live: true });
      console.log(
        `\n  Shared-chat reference read: ${live.source} (${live.transcript.length} steps)`,
      );
    } catch (err) {
      console.log(`\n  Shared-chat reference read skipped: ${(err as Error).message}`);
    }

    // Navigate to staging, then drive Gemini Computer Use over the golden flow.
    await session.page.goto(config.stagingUrl, { waitUntil: 'domcontentloaded' }).catch(() => {});

    let result = await runComputerUseGoldenFlow({ config, goldenFlow, page: session.page });

    if (result.status === 'computer_use_unavailable') {
      console.log(
        `\nCOMPUTER_USE_UNAVAILABLE — ${result.fallbackReason ?? 'Gemini Computer Use unavailable'}`,
      );
      result = await runScriptedFallback({
        config,
        goldenFlow,
        page: session.page,
        reason: `COMPUTER_USE_UNAVAILABLE backup: ${result.fallbackReason ?? 'unknown'}`,
      });
    }

    printSummary(result);
    await session.close().catch(() => {});
  } catch (err) {
    console.error(`\nLive staging QA error: ${(err as Error).message}`);
    if (session) await session.close().catch(() => {});
  }

  process.exitCode = 0;
}

main().catch((err) => {
  console.error(`runComputerUseQa fatal: ${(err as Error).message}`);
  process.exitCode = 0;
});
