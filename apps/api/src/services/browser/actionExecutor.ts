/**
 * Action executor: turns a Gemini Computer Use function_call into a real
 * Playwright browser action.
 *
 * Responsibilities (per the Computer Use contract):
 *  - tolerate real-world action-name and argument variations instead of crashing
 *    (e.g. `click` vs `click_at`, args under `x`/`y` vs `point: [x, y]`, and even
 *    stray-quoted keys like `"x"` that some models emit)
 *  - convert the model's 0–1000 normalized coordinates to viewport pixels
 *  - enforce safety (no passwords, no Google login, no purchases/settings)
 *  - report a status + observation back to the runner for the trace
 */

import type { Page } from 'playwright';
import type {
  ActionExecutionStatus,
  GeminiFunctionCall,
  NormalizedCoord,
  SafetyDecision,
  ViewportCoord,
} from '@launchlens/shared';

export interface ActionContext {
  page: Page;
  viewport: { width: number; height: number };
  /** Local image to use when the model asks to upload a photo. */
  uploadImagePath?: string;
}

export interface ActionExecutionResult {
  status: ActionExecutionStatus;
  observation?: string;
  normalizedCoords?: NormalizedCoord;
  viewportCoords?: ViewportCoord;
  safety?: SafetyDecision;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Canonicalize an action name: lowercase, strip non-alphanumerics. */
function canon(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Some models emit argument keys with stray quote/whitespace characters
 * (observed: `{ '"x"': 511, '"y"': 863 }`). Normalize keys so downstream lookups
 * by clean name (`x`, `y`, `text`, …) always work; keep originals too.
 */
export function normalizeArgKeys(args: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(args ?? {})) {
    out[k] = v;
    const clean = k.replace(/^["'\s]+|["'\s]+$/g, '');
    if (clean && clean !== k) out[clean] = v;
  }
  return out;
}

function num(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** Extract an {x, y} pair from the many shapes models use. */
function rawCoords(args: Record<string, unknown>): { x: number; y: number } | null {
  const x = num(args.x);
  const y = num(args.y);
  if (x !== null && y !== null) return { x, y };

  for (const key of ['point', 'coordinate', 'coordinates', 'position', 'location', 'at']) {
    const val = args[key];
    if (Array.isArray(val) && val.length >= 2) {
      const px = num(val[0]);
      const py = num(val[1]);
      if (px !== null && py !== null) return { x: px, y: py };
    }
    if (val && typeof val === 'object') {
      const o = val as Record<string, unknown>;
      const px = num(o.x);
      const py = num(o.y);
      if (px !== null && py !== null) return { x: px, y: py };
    }
  }
  return null;
}

/**
 * Normalize raw coordinates to a 0..1 fraction. Gemini Computer Use returns a
 * 0–1000 grid; values already <= 1 are treated as fractions.
 */
export function toNormalized(raw: { x: number; y: number }): NormalizedCoord {
  const norm = (v: number) => {
    if (v <= 1) return Math.max(0, Math.min(1, v));
    return Math.max(0, Math.min(1, v / 1000));
  };
  return { x: norm(raw.x), y: norm(raw.y) };
}

/** Convert a 0..1 fraction to viewport pixels. */
export function toViewport(
  norm: NormalizedCoord,
  viewport: { width: number; height: number },
): ViewportCoord {
  return {
    x: Math.round(norm.x * viewport.width),
    y: Math.round(norm.y * viewport.height),
  };
}

function mapKey(key: string): string {
  const k = key.trim().toLowerCase();
  const table: Record<string, string> = {
    enter: 'Enter',
    return: 'Enter',
    tab: 'Tab',
    escape: 'Escape',
    esc: 'Escape',
    backspace: 'Backspace',
    delete: 'Delete',
    space: 'Space',
    up: 'ArrowUp',
    down: 'ArrowDown',
    left: 'ArrowLeft',
    right: 'ArrowRight',
    ctrl: 'Control',
    control: 'Control',
    cmd: 'Meta',
    command: 'Meta',
    meta: 'Meta',
    alt: 'Alt',
    option: 'Alt',
    shift: 'Shift',
  };
  return table[k] ?? (k.length === 1 ? k : key);
}

/** Build a Playwright key chord from a string ("ctrl+c") or array (["ctrl","c"]). */
function keyCombo(raw: unknown): string {
  if (Array.isArray(raw)) return raw.map((k) => mapKey(String(k))).join('+');
  return String(raw)
    .split(/[+\s]+/)
    .filter(Boolean)
    .map(mapKey)
    .join('+');
}

/**
 * Safety pre-check. Blocks actions that would enter credentials, automate
 * Google login, make purchases, or change account settings.
 */
export function safetyCheck(call: GeminiFunctionCall): SafetyDecision {
  const blob = JSON.stringify(call.args ?? {}).toLowerCase();
  const intent = (call.intent ?? '').toLowerCase();
  const text = `${blob} ${intent}`;

  if (/password|passcode|credential|otp|2fa/.test(text)) {
    return { decision: 'block', reason: 'Refusing to enter credentials.' };
  }
  if (/accounts\.google\.com|google login|sign[\s-]?in with google|gaia/.test(text)) {
    return { decision: 'block', reason: 'Refusing to automate Google login.' };
  }
  if (/purchase|checkout|buy now|add to cart|payment|card number/.test(text)) {
    return { decision: 'block', reason: 'Refusing to make a purchase.' };
  }
  if (/delete account|close account|account settings|billing settings/.test(text)) {
    return { decision: 'block', reason: 'Refusing to change account settings.' };
  }
  return { decision: 'allow' };
}

function truthy(v: unknown): boolean {
  return v === true || v === 'true' || v === 1 || v === '1';
}

/**
 * Execute a single Gemini action with Playwright. Returns a result the runner
 * records in the trace. Never throws for an unsupported action — reports it.
 */
export async function executeAction(
  call: GeminiFunctionCall,
  ctx: ActionContext,
): Promise<ActionExecutionResult> {
  const safety = safetyCheck(call);
  if (safety.decision === 'block') {
    return { status: 'blocked', safety, observation: safety.reason };
  }

  const name = canon(call.name);
  const args = normalizeArgKeys((call.args ?? {}) as Record<string, unknown>);
  const { page, viewport } = ctx;

  const raw = rawCoords(args);
  const normalizedCoords = raw ? toNormalized(raw) : undefined;
  const viewportCoords = normalizedCoords ? toViewport(normalizedCoords, viewport) : undefined;

  try {
    // ----- no-ops / navigation -----
    if (name === 'openwebbrowser' || name === 'openbrowser') {
      return { status: 'noop', observation: 'Browser already open.' };
    }
    if (name.includes('goback')) {
      await page.goBack({ waitUntil: 'domcontentloaded' }).catch(() => {});
      return { status: 'executed', observation: 'went back' };
    }
    if (name.includes('goforward')) {
      await page.goForward({ waitUntil: 'domcontentloaded' }).catch(() => {});
      return { status: 'executed', observation: 'went forward' };
    }
    if (name.includes('navigate') || name === 'goto' || name === 'openurl') {
      const url = String(args.url ?? args.href ?? '');
      if (!url) return { status: 'skipped', observation: 'navigate without url' };
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      return { status: 'executed', observation: `navigated to ${url}` };
    }

    // ----- typing (check before generic click so type_text_at wins) -----
    if (name.includes('type') || name === 'inserttext' || name === 'settext') {
      const value = String(args.text ?? args.value ?? args.content ?? '');
      if (viewportCoords) await page.mouse.click(viewportCoords.x, viewportCoords.y);
      if (truthy(args.clear_before_typing) || truthy(args.clearBeforeTyping)) {
        await page.keyboard.press('ControlOrMeta+A').catch(() => {});
        await page.keyboard.press('Delete').catch(() => {});
      }
      if (!value) return { status: 'skipped', observation: 'type without text' };
      await page.keyboard.type(value);
      const submit = truthy(args.press_enter) || truthy(args.pressEnter) || truthy(args.submit);
      if (submit) await page.keyboard.press('Enter');
      return {
        status: 'executed',
        normalizedCoords,
        viewportCoords,
        observation: `typed: ${value.slice(0, 60)}${submit ? ' ⏎' : ''}`,
      };
    }

    // ----- pointer -----
    if (name.includes('hover') || name.includes('mousemove')) {
      if (!viewportCoords) return { status: 'skipped', observation: 'hover without coordinates' };
      await page.mouse.move(viewportCoords.x, viewportCoords.y);
      return { status: 'executed', normalizedCoords, viewportCoords, observation: 'hovered' };
    }
    if (name.includes('doubleclick') || name === 'dblclick') {
      if (!viewportCoords) return { status: 'skipped', observation: 'double-click without coordinates' };
      await page.mouse.dblclick(viewportCoords.x, viewportCoords.y);
      return { status: 'executed', normalizedCoords, viewportCoords, observation: 'double-clicked' };
    }
    if (name.includes('click') || name === 'tap') {
      if (!viewportCoords) return { status: 'skipped', observation: 'click without coordinates' };
      await page.mouse.click(viewportCoords.x, viewportCoords.y);
      return { status: 'executed', normalizedCoords, viewportCoords, observation: 'clicked' };
    }

    // ----- keyboard -----
    if (name.includes('key')) {
      const combo = keyCombo(args.keys ?? args.key ?? args.text ?? args.combination);
      if (!combo) return { status: 'skipped', observation: 'key without value' };
      await page.keyboard.press(combo);
      return { status: 'executed', observation: `pressed ${combo}` };
    }

    // ----- scroll -----
    if (name.includes('scroll')) {
      const dir = String(args.direction ?? '').toLowerCase();
      const magnitude = num(args.magnitude ?? args.amount) ?? 600;
      let dx = 0;
      let dy = magnitude;
      if (dir === 'up') dy = -magnitude;
      else if (dir === 'down') dy = magnitude;
      else if (dir === 'left') { dx = -magnitude; dy = 0; }
      else if (dir === 'right') { dx = magnitude; dy = 0; }
      if (viewportCoords) await page.mouse.move(viewportCoords.x, viewportCoords.y);
      await page.mouse.wheel(dx, dy);
      return { status: 'executed', normalizedCoords, viewportCoords, observation: `scrolled ${dir || 'down'}` };
    }

    // ----- wait -----
    if (name.includes('wait') || name === 'sleep') {
      const ms =
        args.ms !== undefined
          ? Number(args.ms)
          : args.seconds !== undefined
            ? Number(args.seconds) * 1000
            : /5/.test(name)
              ? 5000
              : 2500;
      const clamped = Math.min(Number.isFinite(ms) ? ms : 2500, 15_000);
      await sleep(clamped);
      return { status: 'executed', observation: `waited ${clamped}ms` };
    }

    // ----- upload -----
    if (name.includes('upload') || name === 'setinputfiles' || name.includes('attach')) {
      if (!ctx.uploadImagePath) {
        return { status: 'skipped', observation: 'no upload image configured' };
      }
      const input = page.locator('input[type="file"]').first();
      if ((await input.count()) === 0) {
        return { status: 'skipped', observation: 'no file input found on page' };
      }
      await input.setInputFiles(ctx.uploadImagePath);
      return { status: 'executed', observation: `uploaded ${ctx.uploadImagePath}` };
    }

    return { status: 'skipped', observation: `unsupported action: ${call.name}` };
  } catch (err) {
    return { status: 'error', observation: `error: ${(err as Error).message}` };
  }
}
