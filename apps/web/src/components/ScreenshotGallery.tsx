/**
 * ScreenshotGallery — evidence captured during a Computer Use run.
 *
 * Screenshots live on the local filesystem under artifacts/screenshots and are
 * not web-served in Phase 1, so we list their paths/filenames as evidence
 * references rather than rendering <img> tags.
 */

import type { ActionTraceEvent } from "../lib/types";

function fileName(p: string): string {
  const parts = p.split(/[\\/]/);
  return parts[parts.length - 1] || p;
}

export default function ScreenshotGallery({
  screenshots,
  trace,
}: {
  screenshots?: string[];
  trace?: ActionTraceEvent[];
}) {
  const fromTrace = (trace ?? [])
    .map((t) => t.screenshotPath)
    .filter((p): p is string => typeof p === "string" && p.length > 0);

  const all = Array.from(new Set([...(screenshots ?? []), ...fromTrace]));

  return (
    <section className="card">
      <h2 className="card-title">
        Screenshots
        {all.length > 0 && <span className="hint">{all.length} captured</span>}
      </h2>

      {all.length === 0 ? (
        <div className="empty">
          No screenshots yet. The Computer Use runner captures a screenshot
          before each Gemini step and after each executed action; they are saved
          under <code className="mono">artifacts/screenshots/&lt;runId&gt;/</code>.
        </div>
      ) : (
        <div>
          {all.map((p) => (
            <div key={p} className="cmd">
              <code>{fileName(p)}</code>
              <span className="desc mono">{p}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
