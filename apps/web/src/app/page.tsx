/**
 * LaunchLens dashboard home (Server Component).
 *
 * Renders the launch-readiness view from the three LaunchLens sources of truth:
 *   1. Seeded Slack thread  → latest requirements (SpecViewer)
 *   2. Shared-chat reference → expected flow, folded into the GoldenFlowViewer
 *   3. Live staging run via Gemini Computer Use → the QA report + run timeline
 *
 * All data is fetched from the API; if the API is unreachable we show a hint to
 * start it with `pnpm dev:api` instead of crashing.
 */

import { getGoldenFlow, getReport, getSpec, getThread } from "../lib/api";
import SpecViewer from "../components/SpecViewer";
import GoldenFlowViewer from "../components/GoldenFlowViewer";
import SlackReportPreview from "../components/SlackReportPreview";
import RunTimeline from "../components/RunTimeline";
import DemoControls from "../components/DemoControls";

// Always fetch fresh: this dashboard reflects local pipeline + run artifacts.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [thread, spec, goldenFlow, report] = await Promise.all([
    getThread(),
    getSpec(),
    getGoldenFlow(),
    getReport(),
  ]);

  const apiReachable = Boolean(thread || spec || goldenFlow || report);

  if (!apiReachable) {
    return (
      <section className="card">
        <h2 className="card-title">API not reachable</h2>
        <div className="empty">
          The LaunchLens API isn’t responding. Start it from the repo root with{" "}
          <code className="mono">pnpm dev:api</code> (or{" "}
          <code className="mono">pnpm dev</code> for API + web), then reload this
          page. The dashboard reads the seeded pipeline and run artifacts from
          the API.
        </div>
        <hr className="div" />
        <DemoControls />
      </section>
    );
  }

  return (
    <>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "0 0 18px" }}>
        <span className="badge badge-source">Source: Seeded Slack Thread</span>
        {thread && (
          <span className="badge">
            #{thread.channel_name} · {thread.thread_title}
          </span>
        )}
      </div>

      <SpecViewer spec={spec} />

      <GoldenFlowViewer goldenFlow={goldenFlow} />

      <SlackReportPreview report={report} />

      {/* Phase 1: the live Computer Use run is launched from the CLI. */}
      <RunTimeline />

      <DemoControls />
    </>
  );
}
