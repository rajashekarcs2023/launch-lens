/**
 * EvalResults — pass/fail/warn outcomes for the regression rules a run was
 * checked against. Resilient to missing data (Phase 1 placeholder).
 */

import type { EvalResult, EvalRule } from "../lib/types";

function ResultRow({ r, rules }: { r: EvalResult; rules: EvalRule[] }) {
  const rule = rules.find((x) => x.id === r.ruleId);
  const cls =
    r.status === "pass"
      ? "status-green"
      : r.status === "fail"
      ? "status-red"
      : "status-yellow";
  return (
    <div className="step">
      <div className="step-head">
        <span className={`small ${cls}`}>{r.status.toUpperCase()}</span>
        <span className="mono small">{r.ruleId}</span>
        {rule && <span className="badge small">{rule.source}</span>}
      </div>
      {rule?.description && <div className="small">{rule.description}</div>}
      {r.observed && (
        <div className="small muted">observed: {r.observed}</div>
      )}
      {r.evidence && <div className="small muted">{r.evidence}</div>}
    </div>
  );
}

export default function EvalResults({
  passed,
  failed,
  warnings,
  rules,
}: {
  passed?: EvalResult[];
  failed?: EvalResult[];
  warnings?: EvalResult[];
  rules?: EvalRule[];
}) {
  const p = passed ?? [];
  const f = failed ?? [];
  const w = warnings ?? [];
  const allRules = rules ?? [];
  const total = p.length + f.length + w.length;

  if (total === 0) {
    return (
      <section className="card">
        <h2 className="card-title">Eval Results</h2>
        <div className="empty">
          No eval results yet. The eval checker scores the run transcript and UI
          trace against the regression rules carried by the golden flow; results
          appear here once <code className="mono">pnpm test:computer-use</code>{" "}
          has run.
        </div>
      </section>
    );
  }

  return (
    <section className="card">
      <h2 className="card-title">
        Eval Results
        <span className="hint">
          <span className="status-green">{p.length} pass</span> ·{" "}
          <span className="status-red">{f.length} fail</span> ·{" "}
          <span className="status-yellow">{w.length} warn</span>
        </span>
      </h2>

      {f.map((r) => (
        <ResultRow key={r.ruleId} r={r} rules={allRules} />
      ))}
      {w.map((r) => (
        <ResultRow key={r.ruleId} r={r} rules={allRules} />
      ))}
      {p.map((r) => (
        <ResultRow key={r.ruleId} r={r} rules={allRules} />
      ))}
    </section>
  );
}
