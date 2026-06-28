/**
 * Gemini Computer Use runner — the core of LaunchLens.
 *
 * For each golden-flow step this loop:
 *   1. captures the current browser screenshot,
 *   2. sends the goal + screenshot to Gemini with the computer_use tool,
 *   3. parses the returned function_call(s), action name, args, and intent,
 *   4. checks the safety decision,
 *   5. executes the allowed action with Playwright (converting normalized
 *      coordinates to viewport pixels),
 *   6. captures the next screenshot,
 *   7. logs action + intent + result + latency + screenshot to the trace,
 *   8. repeats until the step is satisfied, blocked, timed out, or max steps.
 *
 * It NEVER fakes Computer Use with deterministic Playwright. If Gemini is
 * unavailable it returns status `computer_use_unavailable` so the caller can
 * switch to the clearly-marked scripted fallback.
 *
 * This is the Phase-1 skeleton: the loop, logging interfaces, coordinate
 * conversion, and safety handling are real; a live API key + authenticated
 * staging page are required for an end-to-end run.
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
  type GeminiComputerUseClient,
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
  maxStepsPerGoal?: number;
  maxTotalActions?: number;
}

const DEFAULT_VIEWPORT = { width: 1280, height: 800 };

export async function runComputerUseGoldenFlow(
  opts: ComputerUseRunOptions,
): Promise<ComputerUseRunResult> {
  const { config, goldenFlow, page } = opts;
  const runId = opts.runId ?? `cu-${randomUUID().slice(0, 8)}`;
  const client = opts.client ?? createGeminiComputerUseClient(config);
  const screenshots = createScreenshotStore(runId);
  const trace = createTraceLogger(runId);
  const transcript: TranscriptEntry[] = [];
  const history: string[] = [];

  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  const maxStepsPerGoal = opts.maxStepsPerGoal ?? 6;
  const maxTotalActions = opts.maxTotalActions ?? 40;
  let actionIndex = 0;

  const finish = (
    status: RunStatus,
    fallbackReason?: string,
  ): ComputerUseRunResult => {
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

  // Up-front availability gate — never silently fall back.
  if (!client.available) {
    return finish('computer_use_unavailable', 'GEMINI_API_KEY not set');
  }

  const viewport = page.viewportSize() ?? DEFAULT_VIEWPORT;
  let status: RunStatus = 'complete';

  try {
    for (const step of goldenFlow.steps) {
      const goal = step.prompt
        ? `${step.description}\nSend this message to the agent: "${step.prompt}"`
        : step.description;

      if (step.prompt) {
        transcript.push({ role: 'user', text: step.prompt, atMs: Date.now() - t0 });
      }
      const stepStart = Date.now();
      let stepDone = false;

      for (let turnIdx = 0; turnIdx < maxStepsPerGoal && !stepDone; turnIdx++) {
        if (actionIndex >= maxTotalActions) {
          status = 'timeout';
          break;
        }

        const shot = await screenshots.buffer(page);
        const turn = await client.requestActions({ goal, screenshotPng: shot, viewport, history });

        if (turn.text) {
          transcript.push({
            role: 'agent',
            text: turn.text,
            atMs: Date.now() - t0,
            latencyMs: Date.now() - stepStart,
          });
        }

        if (turn.safety?.decision === 'block') {
          trace.log(blockedEvent(runId, step.id, actionIndex++, turn.safety.reason));
          status = 'blocked';
          break;
        }

        // No actions returned → the model considers the goal handled.
        if (turn.functionCalls.length === 0) {
          stepDone = true;
          break;
        }

        for (const call of turn.functionCalls) {
          if (actionIndex >= maxTotalActions) {
            status = 'timeout';
            break;
          }
          const execStart = Date.now();
          const result = await executeAction(call, {
            page,
            viewport,
            uploadImagePath: step.imagePath,
          });
          const captured = await screenshots.capture(page, `${step.id}-${actionIndex}`);

          const event: ActionTraceEvent = {
            runId,
            stepId: step.id,
            actionIndex,
            actionName: call.name,
            rawArgs: call.args,
            intent: call.intent,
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
          history.push(
            `${call.name} → ${result.status}${call.intent ? ` (${call.intent})` : ''}`,
          );
          actionIndex += 1;

          if (result.status === 'blocked') {
            status = 'blocked';
            stepDone = true;
            break;
          }
        }
      }

      if (status === 'blocked' || status === 'timeout') break;
    }
  } catch (err) {
    if (err instanceof ComputerUseUnavailableError) {
      return finish('computer_use_unavailable', err.message);
    }
    return finish('failed', (err as Error).message);
  }

  return finish(status);
}

function blockedEvent(
  runId: string,
  stepId: string,
  actionIndex: number,
  reason?: string,
): ActionTraceEvent {
  return {
    runId,
    stepId,
    actionIndex,
    actionName: 'safety_block',
    rawArgs: {},
    safety: { decision: 'block', reason },
    status: 'blocked',
    observation: reason ?? 'Blocked by safety decision.',
    latencyMs: 0,
    timestamp: new Date().toISOString(),
  };
}
