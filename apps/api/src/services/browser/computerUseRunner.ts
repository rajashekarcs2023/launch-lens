/**
 * Gemini Computer Use runner — the core of LaunchLens (Interactions API).
 *
 * Drives a single stateful interaction over the golden flow:
 *   1. capture the initial screenshot and start an interaction with the QA goal;
 *   2. parse the returned function_calls (action, args incl. 0–1000 coords, intent);
 *   3. check safety, execute each action with Playwright (normalized → viewport);
 *   4. capture screenshots + log the action trace (action, intent, latency, path);
 *   5. feed the executed-action results + new screenshot back via the interaction;
 *   6. repeat until the model stops emitting actions, is blocked, times out, or
 *      max actions is reached.
 *
 * It NEVER fakes Computer Use with deterministic Playwright. If Gemini is
 * unavailable it returns `computer_use_unavailable` so the caller switches to
 * the clearly-marked scripted fallback.
 */

import { randomUUID } from 'node:crypto';
import type { Page } from 'playwright';
import type {
  ActionTraceEvent,
  ComputerUseRunResult,
  GoldenFlow,
  LaunchLensConfig,
  RunStatus,
  TranscriptEntry,
} from '@launchlens/shared';
import {
  ComputerUseUnavailableError,
  createGeminiComputerUseClient,
  type FunctionResult,
  type GeminiComputerUseClient,
  type InteractionTurn,
} from '../ai/geminiClient.js';
import { executeAction } from './actionExecutor.js';
import { createScreenshotStore } from './screenshotStore.js';
import { createTraceLogger } from '../qa/traceLogger.js';

export interface ComputerUseRunOptions {
  config: LaunchLensConfig;
  goldenFlow: GoldenFlow;
  /** Authenticated Playwright page (from browserManager). */
  page: Page;
  runId?: string;
  /** Inject a client (e.g. for tests); defaults to a real Gemini client. */
  client?: GeminiComputerUseClient;
  maxTotalActions?: number;
}

const DEFAULT_VIEWPORT = { width: 1280, height: 800 };

/** Turn the golden flow into a single, ordered QA goal for the agent loop. */
function buildGoal(goldenFlow: GoldenFlow, config: LaunchLensConfig): string {
  const handle = config.targetAgentHandle;

  const lines: string[] = [];
  let n = 1;
  for (const s of goldenFlow.steps) {
    if (s.action === 'launch_agent') continue; // tagging is enforced per-message below
    if (s.action === 'send_prompt') {
      lines.push(
        `${n++}. Click the message box and type EXACTLY: "${handle} ${s.prompt}", then press Enter to send. STOP and WAIT until ${handle} has finished its full reply before the next step. Do not type anything else until the reply is complete.`,
      );
    } else if (s.action === 'upload_image') {
      const caption = s.prompt ?? '1st';
      lines.push(
        `${n++}. Upload this mission's photo. Do it in THIS exact order: (a) type EXACTLY "${handle} ${caption}" into the message box, (b) click the attach/upload control (paperclip or +) near the box — the photo attaches automatically, (c) press Enter to send the photo together with the text "${handle} ${caption}". STOP and WAIT for ${handle}'s verification reply before the next mission.`,
      );
    } else {
      lines.push(`${n++}. ${s.description}`);
    }
  }

  return [
    `You are a careful human QA tester testing the ASI:One giveaway agent ${handle} on ${config.stagingUrl} by chatting with it.`,
    ``,
    `CRITICAL — HOW TO REACH THE AGENT: this app only routes a message to an agent when the message TEXT STARTS WITH that agent's handle. So EVERY message you send MUST begin with "${handle} " followed by your text, and only then press Enter. A message that does not start with "${handle}" will NOT reach ${handle}. If typing "${handle}" pops up an autocomplete suggestion, select ${handle} from it, then continue typing the rest of the message.`,
    ``,
    `Do these steps strictly IN ORDER. Send ONE message at a time and WAIT for ${handle}'s full reply before sending the next — never send two messages without a reply in between:`,
    ``,
    ...lines,
    ``,
    `Reminder: EVERY message (including photo uploads) must start with "${handle} " and must contain text. Never log in or open Google sign-in. When all steps are done, stop and issue no further actions.`,
  ].join('\n');
}

function truthy(v: unknown): boolean {
  return v === true || v === 'true' || v === 1 || v === '1';
}

/** True if the action submitted a message (typed + Enter, or pressed Enter). */
function isSubmitAction(fc: { name: string; args: Record<string, unknown> }): boolean {
  const name = fc.name.toLowerCase();
  const a = fc.args ?? {};
  if (/type|text|insert/.test(name) && truthy(a.press_enter ?? a.pressEnter ?? a.submit)) {
    return true;
  }
  if (/key|press/.test(name)) {
    const k = String(a.keys ?? a.key ?? a.text ?? '').toLowerCase();
    return /enter|return/.test(k);
  }
  if (/upload|attach|setinputfiles/.test(name)) return true;
  return false;
}

/**
 * Wait for the agent to finish replying after a prompt is submitted.
 *
 * Staging has no documented "done" signal, so we poll the visible page text and
 * consider the reply complete once it stops changing for `stableMs` (streaming
 * finished), or give up after `maxMs` (staging can be slow). This is what
 * enforces "one message, wait, next" regardless of how impatient the model is.
 */
async function waitForAgentResponse(
  page: Page,
  opts: { maxMs?: number; stableMs?: number } = {},
): Promise<void> {
  const maxMs = opts.maxMs ?? 40_000;
  const stableMs = opts.stableMs ?? 2500;
  const pollMs = 1000;
  const start = Date.now();
  let lastText = '';
  let lastChange = Date.now();

  await page.waitForTimeout(1200).catch(() => {}); // let the request fire
  while (Date.now() - start < maxMs) {
    const text = await page.locator('body').innerText().catch(() => '');
    if (text !== lastText) {
      lastText = text;
      lastChange = Date.now();
    } else if (Date.now() - lastChange >= stableMs) {
      return; // text stable → reply finished
    }
    await page.waitForTimeout(pollMs).catch(() => {});
  }
}

function label(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) || 'action';
}

export async function runComputerUseGoldenFlow(
  opts: ComputerUseRunOptions,
): Promise<ComputerUseRunResult> {
  const { config, goldenFlow, page } = opts;
  const runId = opts.runId ?? `cu-${randomUUID().slice(0, 8)}`;
  const client = opts.client ?? createGeminiComputerUseClient(config);
  const screenshots = createScreenshotStore(runId);
  const trace = createTraceLogger(runId);
  const transcript: TranscriptEntry[] = [];

  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  const maxTotalActions = opts.maxTotalActions ?? 40;
  let actionIndex = 0;

  const finish = (status: RunStatus, fallbackReason?: string): ComputerUseRunResult => {
    trace.flush();
    return {
      runId,
      mode: 'gemini_computer_use',
      status,
      fallbackReason,
      goldenFlowId: goldenFlow.id,
      trace: trace.events(),
      transcript,
      screenshots: screenshots.list(),
      startedAt,
      finishedAt: new Date().toISOString(),
    };
  };

  if (!client.available) {
    return finish('computer_use_unavailable', 'GEMINI_API_KEY not set');
  }

  const viewport = page.viewportSize() ?? DEFAULT_VIEWPORT;
  const uploadImages = goldenFlow.steps
    .filter((s) => s.action === 'upload_image')
    .map((s) => s.imagePath)
    .filter((p): p is string => Boolean(p));
  let uploadIdx = 0;
  const currentUploadImage = () =>
    uploadImages.length ? uploadImages[Math.min(uploadIdx, uploadImages.length - 1)] : undefined;

  // Auto-satisfy native file dialogs, providing each mission's photo in order.
  if (uploadImages.length > 0) {
    page.on('filechooser', (fc) => {
      const img = currentUploadImage();
      uploadIdx += 1;
      if (img) fc.setFiles(img).catch(() => {});
    });
  }

  const goal = buildGoal(goldenFlow, config);
  let status: RunStatus = 'complete';

  // 1. Open the interaction with the initial screenshot.
  let turn: InteractionTurn;
  try {
    const initial = await screenshots.buffer(page);
    turn = await client.start({ goal, screenshotPng: initial });
  } catch (err) {
    if (err instanceof ComputerUseUnavailableError) {
      return finish('computer_use_unavailable', err.message);
    }
    return finish('failed', (err as Error).message);
  }
  if (turn.text) transcript.push({ role: 'agent', text: turn.text, atMs: Date.now() - t0 });

  // 2. Action loop.
  while (actionIndex < maxTotalActions) {
    if (turn.functionCalls.length === 0) {
      status = 'complete';
      break;
    }

    const executed: Array<{ name: string; callId?: string; resultText: string }> = [];
    let blocked = false;

    for (const fc of turn.functionCalls) {
      if (actionIndex >= maxTotalActions) {
        status = 'timeout';
        break;
      }
      const execStart = Date.now();
      const result = await executeAction(fc, { page, viewport, uploadImagePath: currentUploadImage() });
      // Enforce pacing: after a submitted message/upload, wait for the agent's
      // full reply before screenshotting + continuing, so the model can't fire
      // the next prompt until the response is actually on screen.
      if (result.status === 'executed' && isSubmitAction(fc)) {
        await waitForAgentResponse(page);
      }
      const captured = await screenshots.capture(page, `act-${actionIndex}-${label(fc.name)}`);

      // Treat a typed message as a user transcript entry.
      const typed = fc.args?.text;
      if (typeof typed === 'string' && typed && /type|text|insert/i.test(fc.name) && result.status === 'executed') {
        transcript.push({ role: 'user', text: typed, atMs: Date.now() - t0, latencyMs: Date.now() - execStart });
      }

      const event: ActionTraceEvent = {
        runId,
        stepId: 'qa',
        actionIndex,
        actionName: fc.name,
        rawArgs: fc.args,
        intent: fc.intent,
        normalizedCoords: result.normalizedCoords,
        viewportCoords: result.viewportCoords,
        safety: result.safety,
        status: result.status,
        observation: result.observation,
        latencyMs: Date.now() - execStart,
        screenshotPath: captured.path,
        timestamp: new Date().toISOString(),
      };
      trace.log(event);

      executed.push({
        name: fc.name,
        callId: fc.callId,
        resultText: JSON.stringify({ url: page.url(), status: result.status, observation: result.observation }),
      });
      actionIndex += 1;

      if (result.status === 'blocked') {
        blocked = true;
        break;
      }
    }

    if (blocked) {
      status = 'blocked';
      break;
    }
    if (actionIndex >= maxTotalActions) {
      status = 'timeout';
      break;
    }
    if (executed.length === 0) {
      status = 'complete';
      break;
    }

    // 3. Feed executed-action results + a fresh screenshot back to continue.
    const shot = await screenshots.buffer(page);
    const results: FunctionResult[] = executed.map((e) => ({
      name: e.name,
      callId: e.callId,
      resultText: e.resultText,
      screenshotPng: shot,
    }));

    try {
      turn = await client.continueWith({ previousInteractionId: turn.interactionId, results });
    } catch (err) {
      if (err instanceof ComputerUseUnavailableError) {
        return finish('computer_use_unavailable', err.message);
      }
      return finish('failed', (err as Error).message);
    }
    if (turn.text) transcript.push({ role: 'agent', text: turn.text, atMs: Date.now() - t0 });
  }

  return finish(status);
}
