/**
 * Scripted Playwright fallback runner — NOT the product.
 *
 * Gemini Computer Use is the core of LaunchLens. This deterministic runner only
 * exists for demo safety, debugging, and baseline comparison. It NEVER claims to
 * be Computer Use: every result carries `mode: "scripted_fallback"` plus a
 * concrete `fallbackReason`, and its transcript text is explicitly tagged.
 *
 * With an authenticated page it best-effort types each golden-flow prompt into a
 * visible composer and submits it; with no page it produces a deterministic
 * echo transcript (latency 0, no screenshots). It always returns
 * `status: "complete"` and never throws.
 */

import { randomUUID } from 'node:crypto';
import type { Page } from 'playwright';
import type {
  ComputerUseRunResult,
  GoldenFlow,
  LaunchLensConfig,
  TranscriptEntry,
} from '@launchlens/shared';
import { createScreenshotStore } from './screenshotStore.js';

export interface ScriptedFallbackOptions {
  config: LaunchLensConfig;
  goldenFlow: GoldenFlow;
  /** When provided, prompts are typed into the real page (best-effort). */
  page?: Page;
  /** Concrete reason this fallback ran (shown in the report). */
  reason: string;
}

/** Best-effort: type into a visible composer and submit with Enter. */
async function typeAndSubmit(page: Page, prompt: string): Promise<void> {
  const composer = page
    .locator('textarea, [contenteditable="true"], input[type="text"]')
    .first();
  await composer.waitFor({ state: 'visible', timeout: 5000 });
  await composer.click();
  // `fill('')` only works on inputs/textareas; ignore for contenteditable.
  await composer.fill('').catch(() => {});
  await page.keyboard.type(prompt);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1000).catch(() => {});
}

export async function runScriptedFallback(
  opts: ScriptedFallbackOptions,
): Promise<ComputerUseRunResult> {
  const { goldenFlow, page, reason } = opts;
  const runId = `fallback-${randomUUID().slice(0, 8)}`;
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  const transcript: TranscriptEntry[] = [];
  const screenshots = page ? createScreenshotStore(runId) : null;

  try {
    const promptSteps = goldenFlow.steps.filter(
      (s) => s.action === 'send_prompt' && Boolean(s.prompt),
    );

    for (const step of promptSteps) {
      const prompt = step.prompt as string; // guaranteed by the filter above
      transcript.push({ role: 'user', text: prompt, atMs: Date.now() - t0 });

      let latencyMs = 0;
      let responseText = `[scripted_fallback] echo (no agent call): ${prompt}`;

      if (page && screenshots) {
        const sendStart = Date.now();
        try {
          await typeAndSubmit(page, prompt);
          await screenshots.capture(page, `${step.id}-fallback`).catch(() => null);
          responseText =
            '[scripted_fallback] prompt submitted to staging UI (no Gemini reasoning).';
        } catch (err) {
          responseText = `[scripted_fallback] could not submit prompt: ${(err as Error).message}`;
        }
        latencyMs = Date.now() - sendStart;
      }

      transcript.push({
        role: 'agent',
        text: responseText,
        atMs: Date.now() - t0,
        latencyMs,
      });
    }
  } catch (err) {
    // Even on an unexpected failure, return a coherent (complete) fallback result.
    transcript.push({
      role: 'agent',
      text: `[scripted_fallback] runner error: ${(err as Error).message}`,
      atMs: Date.now() - t0,
      latencyMs: 0,
    });
  }

  return {
    runId,
    mode: 'scripted_fallback',
    status: 'complete',
    fallbackReason: reason,
    goldenFlowId: goldenFlow.id,
    trace: [],
    transcript,
    screenshots: screenshots ? screenshots.list() : [],
    startedAt,
    finishedAt: new Date().toISOString(),
  };
}
