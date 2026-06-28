/**
 * DemoControls — the LaunchLens CLI surface.
 *
 * Presentational only: the live Gemini Computer Use run and the deterministic
 * pipeline are driven from the terminal in Phase 1. This panel documents the
 * commands in the demo order so the operator can copy/paste them.
 */

interface Command {
  cmd: string;
  desc: string;
}

const COMMANDS: Command[] = [
  { cmd: "pnpm auth:setup", desc: "Open a Playwright browser and log into staging.asi1.ai by hand." },
  { cmd: "pnpm auth:check", desc: "Verify the saved staging session is still authenticated." },
  { cmd: "pnpm test:seed-thread", desc: "Load the seeded Slack thread and extract the launch spec." },
  { cmd: "pnpm test:shared-chat", desc: "Read the shared-chat reference and learn the expected flow." },
  { cmd: "pnpm test:golden-flow", desc: "Generate the executable golden flow (Slack spec + reference)." },
  { cmd: "pnpm test:computer-use", desc: "Drive the live staging agent with Gemini Computer Use (the product)." },
  { cmd: "pnpm test:fallback", desc: "Scripted Playwright fallback — debugging path only, not the demo." },
];

export default function DemoControls() {
  return (
    <section className="card">
      <h2 className="card-title">
        Demo Controls
        <span className="hint">run these from the repo root</span>
      </h2>
      {COMMANDS.map((c) => (
        <div className="cmd" key={c.cmd}>
          <code>{c.cmd}</code>
          <span className="desc">{c.desc}</span>
        </div>
      ))}
    </section>
  );
}
