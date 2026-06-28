/**
 * Gemini Computer Use client — Interactions API.
 *
 * The Computer Use model is driven through the stateful Interactions API
 * (`ai.interactions.create`), NOT `generateContent`. The official loop:
 *
 *   1. start an interaction with the goal + an initial screenshot and the
 *      computer_use tool;
 *   2. read the returned `steps` for function_calls (name, arguments incl.
 *      0–1000 coordinates + intent, and a call id);
 *   3. execute each action with Playwright;
 *   4. continue the SAME interaction via `previous_interaction_id`, feeding back
 *      a `function_result` per call that carries the new screenshot;
 *   5. repeat until the model stops emitting actions.
 *
 * LaunchLens owns execution — this client only talks to Gemini. If the key is
 * missing or a call fails, it surfaces COMPUTER_USE_UNAVAILABLE so the runner
 * can fall back cleanly (never silently faking Computer Use).
 */

import { GoogleGenAI } from '@google/genai';
import type {
  GeminiFunctionCall,
  LaunchLensConfig,
  SafetyDecision,
} from '@launchlens/shared';

/** The Computer Use tool config required by docs/COMPUTER_USE_CONTRACT.md. */
export const COMPUTER_USE_TOOL = {
  type: 'computer_use',
  environment: 'browser',
  enable_prompt_injection_detection: true,
} as const;

export class ComputerUseUnavailableError extends Error {
  readonly code = 'COMPUTER_USE_UNAVAILABLE';
  constructor(message: string) {
    super(message);
    this.name = 'ComputerUseUnavailableError';
  }
}

export interface ParsedFunctionCall extends GeminiFunctionCall {
  /** Interactions API call id, echoed back in the function_result. */
  callId?: string;
}

export interface InteractionTurn {
  interactionId: string;
  functionCalls: ParsedFunctionCall[];
  text?: string;
  safety?: SafetyDecision;
  raw: unknown;
}

/** The result of executing one action, fed back to continue the interaction. */
export interface FunctionResult {
  name: string;
  callId?: string;
  /** JSON string with the current url + a short observation. */
  resultText: string;
  screenshotPng: Buffer;
}

export interface GeminiComputerUseClient {
  readonly model: string;
  readonly available: boolean;
  /** Open an interaction with the goal + initial screenshot. */
  start(input: { goal: string; screenshotPng: Buffer }): Promise<InteractionTurn>;
  /** Continue the interaction by feeding back executed-action results + screenshot. */
  continueWith(input: {
    previousInteractionId: string;
    results: FunctionResult[];
  }): Promise<InteractionTurn>;
}

/** Strip stray quote/whitespace characters some models include in arg keys. */
function cleanKeys(args: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(args ?? {})) {
    const clean = k.replace(/^["'\s]+|["'\s]+$/g, '');
    out[clean || k] = v;
  }
  return out;
}

function asString(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined;
}

/** Pull function_calls + any narration text out of an interaction's steps. */
function parseSteps(interaction: any): { fns: ParsedFunctionCall[]; text?: string } {
  const steps: any[] = interaction?.steps ?? interaction?.output ?? [];
  const fns: ParsedFunctionCall[] = [];
  const texts: string[] = [];

  for (const s of steps) {
    const fc = s?.function_call ?? s?.functionCall ?? (s?.type === 'function_call' ? s : null);
    if (fc?.name) {
      const args = cleanKeys((fc.arguments ?? fc.args ?? {}) as Record<string, unknown>);
      fns.push({
        name: fc.name,
        args,
        intent: asString(args.intent) ?? asString(fc.intent),
        callId: fc.id ?? fc.call_id,
      });
      continue;
    }
    // Plain narration / final text.
    const t = asString(s?.text) ?? asString(s?.content);
    if (t && (s?.type === 'text' || s?.type === 'message' || s?.type === undefined)) {
      texts.push(t);
    }
  }

  return { fns, text: texts.length ? texts.join('\n') : undefined };
}

function parseSafety(interaction: any): SafetyDecision | undefined {
  const steps: any[] = interaction?.steps ?? [];
  for (const s of steps) {
    const decision = s?.safety_decision ?? s?.safetyDecision;
    if (decision) {
      const d = String(decision.decision ?? decision).toLowerCase();
      if (/block|deny|prohibit/.test(d)) {
        return { decision: 'block', reason: asString(decision.reason) ?? 'safety block' };
      }
      if (/ask|confirm/.test(d)) {
        return { decision: 'ask', reason: asString(decision.reason) };
      }
    }
  }
  return undefined;
}

export function createGeminiComputerUseClient(
  config: LaunchLensConfig,
): GeminiComputerUseClient {
  const model = config.geminiComputerUseModel;
  const available = Boolean(config.geminiApiKey);
  const ai = available ? new GoogleGenAI({ apiKey: config.geminiApiKey }) : null;

  async function call(payload: Record<string, unknown>): Promise<InteractionTurn> {
    if (!ai) {
      throw new ComputerUseUnavailableError(
        'GEMINI_API_KEY is not set — cannot run Gemini Computer Use.',
      );
    }
    try {
      // The Interactions API is experimental in the SDK and loosely typed.
      const interaction: any = await (ai as any).interactions.create(payload);
      const { fns, text } = parseSteps(interaction);
      return {
        interactionId: interaction?.id,
        functionCalls: fns,
        text,
        safety: parseSafety(interaction),
        raw: interaction,
      };
    } catch (err) {
      throw new ComputerUseUnavailableError(
        `Gemini Computer Use request failed: ${(err as Error).message}`,
      );
    }
  }

  return {
    model,
    available,
    start: ({ goal, screenshotPng }) =>
      call({
        model,
        input: [
          { type: 'text', text: goal },
          { type: 'image', data: screenshotPng.toString('base64'), mime_type: 'image/png' },
        ],
        tools: [COMPUTER_USE_TOOL],
      }),
    continueWith: ({ previousInteractionId, results }) =>
      call({
        model,
        previous_interaction_id: previousInteractionId,
        input: results.map((r) => ({
          type: 'function_result',
          name: r.name,
          call_id: r.callId,
          result: [
            { type: 'text', text: r.resultText },
            { type: 'image', data: r.screenshotPng.toString('base64'), mime_type: 'image/png' },
          ],
        })),
        tools: [COMPUTER_USE_TOOL],
      }),
  };
}
