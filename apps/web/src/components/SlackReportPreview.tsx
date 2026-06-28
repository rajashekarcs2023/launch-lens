/**
 * SlackReportPreview — a Slack-ready preview of the launch-readiness QA report.
 *
 * Phase 1: a real report only exists after a Gemini Computer Use staging run
 * (`pnpm test:computer-use`). Until then this shows a clear placeholder.
 */

import type { ApiReport, OverallStatus } from "../lib/types";

const STATUS_LABEL: Record<OverallStatus, string> = {
  green: "GREEN — ready to launch",
  yellow: "YELLOW — launch with caveats",
  red: "RED — not ready",
};

function fmtMs(ms: number | null): string {
  return ms === null ? "—" : `${ms} ms`;
}

export default function SlackReportPreview({
  report,
}: {
  report: ApiReport | null;
}) {
  if (!report) {
    return (
      <section className="card">
        <h2 className="card-title">Slack Report Preview</h2>
        <div className="empty">
          No QA report yet. A launch-readiness report is generated after a live
          run with <code className="mono">pnpm test:computer-use</code> (or the
          scripted fallback <code className="mono">pnpm test:fallback</code>).
        </div>
      </section>
    );
  }

  const ref = report.sourcesUsed.sharedChatReference;

  // Phase-1 preview vs. post-run report: post-run fields may be absent.
  const passed = report.passedChecks ?? [];
  const failed = report.failedChecks ?? [];
  const warnings = report.warnings ?? [];
  const drift = report.referenceVsLiveDrift ?? [];
  const fixes = report.recommendedFixes ?? [];
  const latency = report.latencyMetrics;
  const hasRun = Boolean(report.generatedAt) || latency != null;

  return (
    <section className="card">
      <h2 className="card-title">
        Slack Report Preview
        <span className="hint">
          {report.mode === "gemini_computer_use"
            ? "Gemini Computer Use"
            : "scripted fallback"}
        </span>
      </h2>

      <div className="slack">
        <p className="slack-line">
          <span className={`dot ${report.overallStatus}`} />
          <strong className={`status-${report.overallStatus}`}>
            LaunchLens · {STATUS_LABEL[report.overallStatus]}
          </strong>
        </p>
        <p className="slack-line">
          <span className="mono">{report.agentHandle}</span> on{" "}
          <span className="mono">{report.targetUrl}</span>
        </p>

        {report.mode === "scripted_fallback" && report.fallbackReason && (
          <p className="slack-line muted small">
            ⚠ scripted fallback — {report.fallbackReason}
          </p>
        )}

        <hr className="div" />

        {hasRun ? (
          <p className="slack-line">
            ✅ {passed.length} passed &nbsp; ❌ {failed.length} failed &nbsp; ⚠{" "}
            {warnings.length} warnings
          </p>
        ) : (
          <p className="slack-line small muted">
            {report.note ??
              "Pre-run preview — pass/fail checks appear after a Gemini Computer Use staging run (pnpm test:computer-use)."}
          </p>
        )}
        <p className="slack-line small muted">
          Sources: Slack thread {report.sourcesUsed.seedSlackThread ? "✓" : "—"} ·
          shared-chat {ref ? `✓ (${ref})` : "—"} · live staging{" "}
          {report.sourcesUsed.liveStagingRun ? "✓" : "—"} · google-doc{" "}
          {report.sourcesUsed.googleDocStatus}
        </p>
        {latency && (
          <p className="slack-line small muted">
            Latency — first: {fmtMs(latency.timeToFirstResponseMs)} · final:{" "}
            {fmtMs(latency.timeToFinalResponseMs)} · max:{" "}
            {fmtMs(latency.maxResponseMs)}
          </p>
        )}

        {drift.length > 0 && (
          <>
            <hr className="div" />
            <p className="slack-line small">
              <strong>Reference vs live drift</strong>
            </p>
            <ul className="list small">
              {drift.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          </>
        )}

        {fixes.length > 0 && (
          <>
            <p className="slack-line small" style={{ marginTop: 8 }}>
              <strong>Recommended fixes</strong>
            </p>
            <ul className="list small">
              {fixes.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          </>
        )}

        <hr className="div" />
        <p className="slack-line small muted">
          {report.regressionRules.length} regression rules
          {report.generatedAt ? ` · generated ${report.generatedAt}` : " · preview (no run yet)"}
        </p>
      </div>
    </section>
  );
}
