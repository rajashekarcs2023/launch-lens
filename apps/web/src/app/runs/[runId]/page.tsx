/**
 * Run detail page (scaffold).
 *
 * A real run is produced by the Gemini Computer Use runner
 * (`pnpm test:computer-use`), which writes the action trace, transcript,
 * screenshots, metrics and eval results. Phase 1 renders the run components
 * with no data so they show their placeholder states; the components already
 * accept the data props they'll receive once a run is wired through the API.
 */

import RunTimeline from "../../../components/RunTimeline";
import ScreenshotGallery from "../../../components/ScreenshotGallery";
import MetricsPanel from "../../../components/MetricsPanel";
import EvalResults from "../../../components/EvalResults";

export const dynamic = "force-dynamic";

export default function RunDetailPage({
  params,
}: {
  params: { runId: string };
}) {
  const { runId } = params;

  return (
    <>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "0 0 18px" }}>
        <span className="badge badge-source">Live staging run</span>
        <span className="badge mono">run: {runId}</span>
      </div>

      <section className="card">
        <h2 className="card-title">Run Detail</h2>
        <div className="empty">
          This is the launch-readiness detail view for run{" "}
          <span className="mono">{runId}</span>. A real run is produced by the
          Gemini Computer Use runner — start one with{" "}
          <code className="mono">pnpm test:computer-use</code>. Once the run
          completes, its action trace, screenshots, latency metrics and eval
          results populate the panels below.
        </div>
      </section>

      {/* Wired to accept run data props; empty in Phase 1. */}
      <RunTimeline runId={runId} />
      <ScreenshotGallery />
      <MetricsPanel />
      <EvalResults />
    </>
  );
}
