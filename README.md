# LaunchLens

**A QA agent for AI agent launches, powered by Gemini Computer Use.**

LaunchLens reads a messy Slack-like launch thread, opens the team's shared
ASI:One chat to learn the expected interaction flow, generates a golden QA flow,
then uses **Gemini Computer Use** to test the real authenticated staging ASI:One
agent (`@ai-photo-hunt`) like a human QA tester. It collects screenshots, a
transcript, Gemini action intents, latency metrics, and pass/fail evals, and
produces a Slack-ready launch-readiness report. It also learns from human
corrections by updating its regression suite.

> Target scenario: the **Goodwood Festival of Speed Giveaway Agent** on
> `https://staging.asi1.ai`. See `CLAUDE.md` and `docs/` for the full contracts.

## The MVP loop

```
seed Slack thread
  → extract latest launch requirements (detect superseded ones)
  → extract shared-chat reference URL (+ optional Google Doc URL)
  → open shared-chat reference (or seed fallback) and learn the expected flow
  → generate a golden flow
  → open authenticated staging.asi1.ai in a browser
  → use Gemini Computer Use to test @ai-photo-hunt
  → collect screenshots, action intents, transcript, latency, pass/fail evals
  → generate a QA report
  → accept a human correction → update the regression suite
```

Gemini Computer Use is the **core** of the product. The scripted Playwright
runner is only a clearly-marked fallback/debugging path — never the product.

## Three sources of truth

1. **Seed Slack thread** — what the team decided and changed (latest wins).
2. **Shared-chat reference** — how users are expected to interact with the agent.
3. **Live staging run** — what the agent currently does (via Gemini Computer Use).

The report compares all three and flags drift. Example drift this repo
demonstrates: the reference shows **5 challenges / "our booth"**, but the latest
Slack decision is **3 challenges (missions 1, 3, 5) / "Fetch.ai booth"** — the
golden flow tests for the latest Slack requirement and records the override.

## Phase 1 status

Phase 1 is the deterministic "first working slice" plus the Gemini Computer Use
runner skeleton. It runs with **no Slack credentials**, and the seed → spec →
reference → golden-flow pipeline runs with **no Gemini key and no browser**.

| Capability | Status |
| --- | --- |
| Seed Slack thread loader (no Slack API) | ✅ done |
| Requirement extractor (Test 2) | ✅ done, verified |
| Shared-chat reference learning — seed fallback (Test 3) | ✅ done, verified |
| Golden flow generation + overrides (Test 4) | ✅ done, verified |
| Default regression rules (Test 8 shapes) | ✅ defined |
| Gemini Computer Use runner skeleton (loop, intents, coords, safety, trace) | ✅ skeleton |
| Playwright auth setup/check + browser manager | ✅ scripts |
| API server (pipeline as JSON) + web dashboard | ✅ skeleton |
| Live shared-chat scraping, eval checker, metrics, report, regression learning | ⏳ next phases |
| Live Slack, managed agents, DigitalOcean, LiveKit, Docker | ⏳ out of scope for now |

## Quick start

```bash
pnpm install                 # install workspace deps (already done if you cloned with node_modules)

# Deterministic Phase-1 pipeline — no credentials, no browser:
pnpm test:seed-thread        # load seed thread → extract + verify LaunchSpec (Test 0 + 2)
pnpm test:shared-chat        # learn the reference flow from the seed fallback (Test 3)
pnpm test:golden-flow        # generate the golden flow + reference→Slack overrides (Test 4)

# App (two terminals):
pnpm dev:api                 # Fastify API on :4000 (serves the pipeline as JSON)
pnpm dev:web                 # Next.js dashboard on :3000
```

### Live Gemini Computer Use staging run

The live run needs an authenticated browser profile, an installed Chromium, and
a Gemini API key. Without them, the commands degrade gracefully and print a clear
status (`AUTH_REQUIRED` / `COMPUTER_USE_UNAVAILABLE`) — they do not crash.

```bash
cp .env.example .env         # set GEMINI_API_KEY=...
npx playwright install chromium

pnpm auth:setup              # opens a browser; YOU manually complete Google login (never automated)
pnpm auth:check              # prints AUTH_OK or AUTH_REQUIRED
pnpm test:computer-use       # the wow moment: Gemini Computer Use tests @ai-photo-hunt on staging
pnpm test:fallback           # clearly-marked scripted Playwright fallback (debugging only)
```

## Repo structure

```
apps/
  api/   Fastify API + all services (ingest, ai, browser, qa) + CLI scripts
  web/   Next.js dashboard (three sources of truth + run timeline)
packages/
  shared/  the TypeScript type contract shared across everything
sample-data/
  slack-goodwood-thread.json   Phase-1 Slack source of truth
  shared-chat-seed.json        shared-chat reference fallback transcript
  images/                      test car photos for the upload step
docs/      the build/computer-use/demo/acceptance/anti-drift contracts
auth/      persisted Playwright profile (gitignored)
artifacts/screenshots/  run screenshots (gitignored)
data/      run traces + local storage (gitignored)
```

## Key design points

- **Type contract first.** `packages/shared/src/types.ts` is the single source of
  truth for every data shape (`LaunchSpec`, `ReferenceFlow`, `GoldenFlow`,
  `ActionTraceEvent`, `ComputerUseRunResult`, `QAReport`, …).
- **Honest Computer Use.** `services/browser/computerUseRunner.ts` calls Gemini
  with `tools: [{ type: "computer_use", environment: "browser" }]` (model
  `gemini-3.5-flash`), parses `function_call` steps + `intent`, checks safety,
  converts normalized → viewport coordinates, executes with Playwright, and logs
  a full action trace. If Gemini is unavailable it returns
  `computer_use_unavailable` and the caller switches to the marked fallback — it
  never fakes Computer Use with deterministic Playwright.
- **Auth safety.** Google login is never automated, credentials are never stored
  or passed to Gemini, and auth files are gitignored.

See `docs/TECH_SOURCE_OF_TRUTH.md` for the authoritative technical contract.
