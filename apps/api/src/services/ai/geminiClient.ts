/**
 * Gemini Computer Use client.
 *
 * Wraps the official Google GenAI SDK and issues requests with the Computer Use
 * tool exactly as the contract specifies:
 *
 *   model: gemini-3.5-flash
 *   tools: [{ type: "computer_use", environment: "browser" }]
 *
 * It sends the current goal + the latest browser screenshot and parses the
 * returned function_call steps (action name, args, and `intent`) plus any
 * safety decision. LaunchLens owns execution — this client only talks to Gemini.
 *
 * NOTE: This is the Phase-1 skeleton. The request/response shape for Computer
 * Use is wired here against the official tool config; the exact field names are
 * finalized when running against the live Interactions API. If the API key is
 * missing or the call fails, the client surfaces COMPUTER_USE_UNAVAILABLE so the
 * runner can fall back cleanly (never silently faking Computer Use).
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
} as const;

export class ComputerUseUnavailableError extends Error {
  readonly code = 'COMPUTER_USE_UNAVAILABLE';
  constructor(message: string) {
    super(message);
    this.name = 'ComputerUseUnavailableError';
  }
}

export interface ComputerUseRequest {
  goal: string;
  screenshotPng: Buffer;
  viewport: { width: number; height: number };
  /** Short summaries of prior actions, to give the model continuity. */
  history?: string[];
}

export interface ComputerUseTurn {
  functionCalls: GeminiFunctionCall[];
  safety?: SafetyDecision;
  text?: string;
  /** The raw provider response, kept for the trace/debugging. */
  raw: unknown;
}

export interface GeminiComputerUseClient {
  readonly model: string;
  readonly available: boolean;
  requestActions(req: ComputerUseRequest): Promise<ComputerUseTurn>;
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

/** Defensive extraction of function_call steps from a GenAI response. */
function parseFunctionCalls(response: any): GeminiFunctionCall[] {
  const calls: GeminiFunctionCall[] = [];

  // Newer SDKs expose a convenience accessor.
  const convenience = response?.functionCalls;
  const list = typeof convenience === 'function' ? convenience.call(response) : convenience;
  if (Array.isArray(list)) {
    for (const fc of list) {
      if (fc?.name) {
        const args = cleanKeys((fc.args ?? {}) as Record<string, unknown>);
        calls.push({ name: fc.name, args, intent: extractIntent(args, fc) });
      }
    }
  }

  // Fall back to walking candidate content parts.
  if (calls.length === 0) {
    const parts = response?.candidates?.[0]?.content?.parts ?? [];
    for (const part of parts) {
      const fc = part?.functionCall;
      if (fc?.name) {
        const args = cleanKeys((fc.args ?? {}) as Record<string, unknown>);
        calls.push({ name: fc.name, args, intent: extractIntent(args, part) });
      }
    }
  }

  return calls;
}

/** Gemini may expose an action's intent in args or as adjacent thought text. */
function extractIntent(args: Record<string, unknown>, node: any): string | undefined {
  if (typeof args.intent === 'string') return args.intent;
  if (typeof node?.intent === 'string') return node.intent;
  if (typeof node?.thought === 'string') return node.thought;
  return undefined;
}

function parseSafety(response: any): SafetyDecision | undefined {
  const finish = response?.candidates?.[0]?.finishReason;
  if (typeof finish === 'string' && /safety|blocked|prohibited/i.test(finish)) {
    return { decision: 'block', reason: finish };
  }
  const ratings = response?.candidates?.[0]?.safetyRatings;
  if (Array.isArray(ratings) && ratings.some((r: any) => r?.blocked)) {
    return { decision: 'block', reason: 'safetyRatings blocked' };
  }
  return undefined;
}

function buildPrompt(req: ComputerUseRequest): string {
  const history = req.history?.length
    ? `\n\nActions so far:\n${req.history.map((h, i) => `${i + 1}. ${h}`).join('\n')}`
    : '';
  return (
    `You are a human QA tester operating a web browser to test the ASI:One ` +
    `Goodwood Giveaway agent. Current goal:\n${req.goal}\n\n` +
    `Use the computer to accomplish the goal. Return the next browser action ` +
    `as a function call with your intent.${history}`
  );
}

export function createGeminiComputerUseClient(
  config: LaunchLensConfig,
): GeminiComputerUseClient {
  const model = config.geminiComputerUseModel;
  const available = Boolean(config.geminiApiKey);
  const ai = available ? new GoogleGenAI({ apiKey: config.geminiApiKey }) : null;

  return {
    model,
    available,
    async requestActions(req) {
      if (!ai) {
        throw new ComputerUseUnavailableError(
          'GEMINI_API_KEY is not set — cannot run Gemini Computer Use.',
        );
      }
      try {
        const request = {
          model,
          contents: [
            {
              role: 'user',
              parts: [
                { text: buildPrompt(req) },
                {
                  inlineData: {
                    mimeType: 'image/png',
                    data: req.screenshotPng.toString('base64'),
                  },
                },
              ],
            },
          ],
          // The Computer Use tool config, per the contract.
          config: { tools: [COMPUTER_USE_TOOL] },
        };

        // Cast: the custom computer_use tool shape is not in the SDK's static
        // function-declaration types yet.
        const response: any = await (ai.models.generateContent as any)(request);

        const functionCalls = parseFunctionCalls(response);
        // Only read `.text` when there are no actions — accessing it while the
        // response carries function calls makes the SDK log a noisy warning.
        let text: string | undefined;
        if (functionCalls.length === 0) {
          try {
            const t = response?.text;
            text = typeof t === 'string' ? t : undefined;
          } catch {
            text = undefined;
          }
        }

        return {
          functionCalls,
          safety: parseSafety(response),
          text,
          raw: response,
        };
      } catch (err) {
        throw new ComputerUseUnavailableError(
          `Gemini Computer Use request failed: ${(err as Error).message}`,
        );
      }
    },
  };
}
