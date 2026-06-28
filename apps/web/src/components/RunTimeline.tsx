/**
 * RunTimeline — the Gemini Computer Use action trace for a staging QA run.
 *
 * Each row is one Gemini action: its name, parsed `intent`, execution status,
 * observation and per-action latency. When there is no trace (Phase 1, or the
 * run hasn't happened yet) it explains how to launch the live run.
 */

import type {
  ActionExecutionStatus,
  ActionTraceEvent,
  RunMode,
  RunStatus,
} from "../lib/types";

const STATUS_HINT: Partial<Record<RunStatus, string>> = {
  computer_use_unavailable:
    "Gemini Computer Use is unavailable (no GEMINI_API_KEY or no browser installed).",
  auth_required:
    "Staging is not authenticated. Run pnpm auth:setup, then pnpm auth:check.",
  blocked: "A Gemini safety decision blocked an action.",
  timeout: "The run exceeded its time/step budget.",
  failed: "The run failed before completing the golden flow.",
};

function statusClass(s: ActionExecutionStatus): string {
  if (s === "executed") return "status-green";
  if (s === "error" || s === "blocked") return "status-red";
  return "muted";
}

export default function RunTimeline({
  trace,
  status,
  mode,
  fallbackReason,
  runId,
}: {
  trace?: ActionTraceEvent[];
  status?: RunStatus;
  mode?: RunMode;
  fallbackReason?: string;
  runId?: string;
}) {
  const hasTrace = Array.isArray(trace) && trace.length > 0;

  return (
    <section className="card">
      <h2 className="card-title">
        Computer Use Run Timeline
        {mode && (
          <span className="hint">
            {mode === "gemini_computer_use"
              ? "Gemini Computer Use"
              : "scripted fallback"}
          </span>
        )}
      </h2>

      {status && (
        <p className="section-intro">
          status: <span className="mono">{status}</span>
          {STATUS_HINT[status] ? ` — ${STATUS_HINT[status]}` : ""}
          {mode === "scripted_fallback" && fallbackReason
            ? ` (${fallbackReason})`
            : ""}
        </p>
      )}

      {!hasTrace ? (
        <div className="empty">
          No live action trace{runId ? ` for run ${runId}` : ""} yet. The real
          run is driven by the Gemini Computer Use loop — launch it with{" "}
          <code className="mono">pnpm test:computer-use</code>. Each captured
          action (name, intent, coordinates, safety decision, observation,
          latency, screenshot) will stream into this timeline.
        </div>
      ) : (
        trace!.map((ev) => (
          <div className="step" key={`${ev.stepId}-${ev.actionIndex}`}>
            <div className="step-head">
              <span className="step-order">{ev.actionIndex}</span>
              <span className="step-action">{ev.actionName}</span>
              <span className={`small ${statusClass(ev.status)}`}>
                {ev.status}
              </span>
              <span className="muted small" style={{ marginLeft: "auto" }}>
                {ev.latencyMs} ms
              </span>
            </div>
            {ev.intent && (
              <div className="small">
                <span className="muted">intent:</span> {ev.intent}
              </div>
            )}
            {ev.observation && (
              <div className="small muted">obs: {ev.observation}</div>
            )}
            {ev.screenshotPath && (
              <div className="small mono muted">{ev.screenshotPath}</div>
            )}
          </div>
        ))
      )}
    </section>
  );
}
