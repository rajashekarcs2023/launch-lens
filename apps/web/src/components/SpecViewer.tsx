/**
 * SpecViewer — renders the latest extracted launch requirements (LaunchSpec).
 *
 * Highlights the load-bearing demo facts: the "3 challenges, not 5" change and
 * the selected missions (1, 3, 5). Resilient to a missing spec.
 */

import type { LaunchSpec } from "../lib/types";

function YesNo({ value }: { value: boolean }) {
  return (
    <span className={value ? "status-green" : "muted"}>
      {value ? "required" : "not required"}
    </span>
  );
}

export default function SpecViewer({ spec }: { spec: LaunchSpec | null }) {
  if (!spec) {
    return (
      <section className="card">
        <h2 className="card-title">Latest Requirements</h2>
        <div className="empty">
          No spec available yet. Run <code className="mono">pnpm test:seed-thread</code> and
          start the API to extract requirements from the seeded Slack thread.
        </div>
      </section>
    );
  }

  const challengeChanged =
    typeof spec.superseded_challenge_count === "number" &&
    spec.superseded_challenge_count !== spec.challenge_count;

  return (
    <section className="card">
      <h2 className="card-title">
        Latest Requirements
        <span className="hint">extracted from the seeded Slack thread</span>
      </h2>

      {challengeChanged && (
        <div className="callout">
          <strong>Latest decision:</strong>{" "}
          <span className="strike">{spec.superseded_challenge_count} challenges</span> →{" "}
          <strong>{spec.challenge_count} challenges</strong>. Selected missions:{" "}
          {spec.selected_challenges.length > 0 ? (
            spec.selected_challenges.map((c) => (
              <span key={c} className="pill pill-accent">
                {c}
              </span>
            ))
          ) : (
            <span className="muted">none recorded</span>
          )}
        </div>
      )}

      <dl className="kv">
        <dt>Project</dt>
        <dd>{spec.project_name}</dd>

        <dt>Event</dt>
        <dd>{spec.event}</dd>

        <dt>Target agent</dt>
        <dd className="mono">{spec.agent_handle}</dd>

        <dt>Staging URL</dt>
        <dd>
          <span className="mono">{spec.target_url}</span>{" "}
          {spec.staging_url_normalized && (
            <span className="muted small">
              (normalized from “{spec.raw_staging_url_mentioned}”)
            </span>
          )}
        </dd>

        <dt>Prize framing</dt>
        <dd>{spec.prize_framing}</dd>

        <dt>Photo upload</dt>
        <dd>
          <YesNo value={spec.photo_upload_required} />
        </dd>

        <dt>Photo verification</dt>
        <dd>
          <YesNo value={spec.photo_verification_required} />
        </dd>

        <dt>Hints</dt>
        <dd>
          <YesNo value={spec.hints_supported} />
        </dd>

        <dt>Completion</dt>
        <dd>{spec.completion_instruction}</dd>

        <dt>Leaderboard</dt>
        <dd className="muted">{spec.leaderboard_status}</dd>
      </dl>

      {spec.superseded_requirements.length > 0 && (
        <>
          <hr className="div" />
          <p className="muted small" style={{ margin: "0 0 8px" }}>
            Superseded decisions (older context that must NOT be tested):
          </p>
          {spec.superseded_requirements.map((s, i) => (
            <div key={`${s.field}-${i}`} className="override">
              <div className="row">
                <span className="mono">{s.field}</span>
                <span className="strike">{String(s.from)}</span>
                <span className="muted">→</span>
                <span className="pill pill-accent">{String(s.to)}</span>
              </div>
              {s.reason && <div className="muted small">{s.reason}</div>}
            </div>
          ))}
        </>
      )}

      {(spec.known_issues.length > 0 || spec.open_questions.length > 0) && (
        <>
          <hr className="div" />
          {spec.known_issues.length > 0 && (
            <>
              <p className="muted small" style={{ margin: "0 0 4px" }}>
                Known issues
              </p>
              <ul className="list">
                {spec.known_issues.map((k, i) => (
                  <li key={i}>{k}</li>
                ))}
              </ul>
            </>
          )}
          {spec.open_questions.length > 0 && (
            <>
              <p className="muted small" style={{ margin: "10px 0 4px" }}>
                Open questions
              </p>
              <ul className="list">
                {spec.open_questions.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
