/**
 * Trace logger for Computer Use runs.
 *
 * Records one ActionTraceEvent per executed (or blocked/skipped) action with
 * the fields the gemini-computer-use-runner skill requires: action name, raw
 * args, Gemini intent, normalized + viewport coordinates, safety decision,
 * execution status, observation, latency, and screenshot path.
 *
 * Events are kept in memory and flushed to data/runs/<runId>/trace.jsonl.
 */

import fs from 'node:fs';
import path from 'node:path';
import type { ActionTraceEvent } from '@launchlens/shared';
import { PATHS, ensureDir } from '../../config.js';

export interface TraceLogger {
  readonly runId: string;
  readonly dir: string;
  readonly file: string;
  /** Append an event (also echoes a one-line summary to the console). */
  log(event: ActionTraceEvent): void;
  /** All events recorded so far. */
  events(): ActionTraceEvent[];
  /** Persist all events to disk as JSONL. */
  flush(): void;
}

export function createTraceLogger(runId: string, opts: { echo?: boolean } = {}): TraceLogger {
  const dir = ensureDir(path.join(PATHS.data, 'runs', runId));
  const file = path.join(dir, 'trace.jsonl');
  const events: ActionTraceEvent[] = [];
  const echo = opts.echo ?? true;

  return {
    runId,
    dir,
    file,
    log(event) {
      events.push(event);
      // Append immediately so a crash mid-run still leaves a partial trace.
      fs.appendFileSync(file, `${JSON.stringify(event)}\n`);
      if (echo) {
        const intent = event.intent ? ` — "${event.intent}"` : '';
        const coords = event.viewportCoords
          ? ` @(${event.viewportCoords.x},${event.viewportCoords.y})`
          : '';
        console.log(
          `    [${event.actionIndex}] ${event.actionName}${coords} → ${event.status} (${event.latencyMs}ms)${intent}`,
        );
      }
    },
    events() {
      return [...events];
    },
    flush() {
      fs.writeFileSync(file, events.map((e) => JSON.stringify(e)).join('\n') + (events.length ? '\n' : ''));
    },
  };
}
