/**
 * MetricsPanel — latency + correctness metrics collected during a QA run.
 * Resilient to missing metrics (Phase 1 placeholder).
 */

import type { LatencyMetrics, RunMetrics } from "../lib/types";

function fmtMs(ms: number | null | undefined): string {
  return ms === null || ms === undefined ? "—" : `${ms} ms`;
}

function Tri({ value }: { value: boolean | null | undefined }) {
  if (value === true) return <span className="status-green">pass</span>;
  if (value === false) return <span className="status-red">fail</span>;
  return <span className="muted">n/a</span>;
}

export default function MetricsPanel({
  metrics,
  latency,
}: {
  metrics?: RunMetrics | null;
  latency?: LatencyMetrics | null;
}) {
  const lat = metrics?.latency ?? latency ?? null;

  if (!metrics && !lat) {
    return (
      <section className="card">
        <h2 className="card-title">Metrics</h2>
        <div className="empty">
          No metrics yet. Latency (time-to-first / final response), image-upload
          success and timeout counts are collected while the Computer Use runner
          drives the golden flow against staging.
        </div>
      </section>
    );
  }

  return (
    <section className="card">
      <h2 className="card-title">Metrics</h2>

      {lat && (
        <dl className="kv">
          <dt>Time to first response</dt>
          <dd>{fmtMs(lat.timeToFirstResponseMs)}</dd>
          <dt>Time to final response</dt>
          <dd>{fmtMs(lat.timeToFinalResponseMs)}</dd>
          <dt>Average response</dt>
          <dd>{fmtMs(lat.averageResponseMs)}</dd>
          <dt>Max response</dt>
          <dd>{fmtMs(lat.maxResponseMs)}</dd>
        </dl>
      )}

      {metrics && (
        <>
          <hr className="div" />
          <dl className="kv">
            <dt>Image upload</dt>
            <dd>
              <Tri value={metrics.imageUploadSuccess} />
            </dd>
            <dt>Timeouts</dt>
            <dd>{metrics.timeoutCount}</dd>
            <dt>Challenge count correct</dt>
            <dd>
              <Tri value={metrics.challengeCountCorrect} />
            </dd>
            <dt>Mission selection correct</dt>
            <dd>
              <Tri value={metrics.missionSelectionCorrect} />
            </dd>
            <dt>Completion copy correct</dt>
            <dd>
              <Tri value={metrics.completionCopyCorrect} />
            </dd>
            {typeof metrics.referenceMatchScore === "number" && (
              <>
                <dt>Reference match</dt>
                <dd>{Math.round(metrics.referenceMatchScore * 100)}%</dd>
              </>
            )}
          </dl>
          {metrics.referenceDriftSummary && (
            <p className="muted small" style={{ marginTop: 8 }}>
              {metrics.referenceDriftSummary}
            </p>
          )}
        </>
      )}
    </section>
  );
}
