/**
 * GoldenFlowViewer — renders the generated golden flow: the executable test
 * steps that drive the staging QA run, plus the reference→Slack overrides that
 * record where the latest Slack requirement beats the shared-chat reference.
 */

import type { GoldenFlow, GoldenFlowStep } from "../lib/types";

function StepRow({ step }: { step: GoldenFlowStep }) {
  return (
    <div className="step">
      <div className="step-head">
        <span className="step-order">{step.order}</span>
        <span className="step-action">{step.action}</span>
        {step.measuresLatency && (
          <span className="badge small">measures latency</span>
        )}
      </div>
      <div>{step.description}</div>
      {step.prompt && (
        <div className="muted small" style={{ marginTop: 4 }}>
          prompt: <span className="mono">“{step.prompt}”</span>
        </div>
      )}
      {step.imagePath && (
        <div className="muted small">
          upload: <span className="mono">{step.imagePath}</span>
        </div>
      )}
      {step.expects.length > 0 && (
        <div className="small" style={{ marginTop: 4 }}>
          {step.expects.map((e) => (
            <span key={e} className="pill">
              {e}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function GoldenFlowViewer({
  goldenFlow,
}: {
  goldenFlow: GoldenFlow | null;
}) {
  if (!goldenFlow) {
    return (
      <section className="card">
        <h2 className="card-title">Golden Flow</h2>
        <div className="empty">
          No golden flow yet. Run <code className="mono">pnpm test:golden-flow</code> to
          generate the executable test plan from the Slack spec + shared-chat reference.
        </div>
      </section>
    );
  }

  const fromSlack = goldenFlow.generatedFrom.slackSpec;
  const fromReference = goldenFlow.generatedFrom.sharedChatReference;

  return (
    <section className="card">
      <h2 className="card-title">
        Golden Flow
        <span className="hint">
          {goldenFlow.steps.length} steps · {goldenFlow.evalRules.length} eval rules
        </span>
      </h2>

      <p className="section-intro">
        Target <span className="mono">{goldenFlow.agentHandle}</span> on{" "}
        <span className="mono">{goldenFlow.targetUrl}</span> · generated from{" "}
        {fromSlack && <span className="pill pill-accent">Slack spec</span>}
        {fromReference && (
          <span className="pill pill-accent">
            shared-chat reference ({goldenFlow.referenceSource})
          </span>
        )}
      </p>

      {goldenFlow.overrides.length > 0 && (
        <>
          <p className="muted small" style={{ margin: "0 0 8px" }}>
            Reference → Slack overrides (latest Slack requirement wins):
          </p>
          {goldenFlow.overrides.map((o, i) => (
            <div key={`${o.field}-${i}`} className="override">
              <div className="row">
                <span className="mono">{o.field}</span>
                <span className="strike">{String(o.sharedChatValue)}</span>
                <span className="muted">→</span>
                <span className="pill pill-accent">{String(o.slackValue)}</span>
                <span className="badge small">winner: {o.winner}</span>
              </div>
              {o.note && <div className="muted small">{o.note}</div>}
            </div>
          ))}
          <hr className="div" />
        </>
      )}

      <p className="muted small" style={{ margin: "0 0 10px" }}>
        Executable steps:
      </p>
      {goldenFlow.steps.length === 0 ? (
        <div className="empty">This golden flow has no steps.</div>
      ) : (
        goldenFlow.steps.map((s) => <StepRow key={s.id} step={s} />)
      )}
    </section>
  );
}
