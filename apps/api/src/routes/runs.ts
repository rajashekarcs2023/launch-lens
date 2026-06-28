/**
 * Golden-flow + run routes.
 *
 * Exposes the generated GoldenFlow and the full deterministic pipeline result
 * for the web UI. In Phase 1 there is NO server-driven staging run: the live
 * Gemini Computer Use QA run is launched from the CLI (pnpm test:computer-use),
 * so POST /api/runs only returns the golden flow that run would consume.
 */

import type { FastifyInstance } from 'fastify';
import { runPhase1Pipeline } from '../services/pipeline.js';

export default async function routes(app: FastifyInstance): Promise<void> {
  // The generated test plan (GoldenFlow) that drives staging QA.
  app.get('/api/golden-flow', async () => runPhase1Pipeline().goldenFlow);

  // The whole deterministic pipeline: { thread, spec, referenceFlow, goldenFlow }.
  app.get('/api/pipeline', async () => runPhase1Pipeline());

  // Phase 1: no live run is triggered from the API. Point the caller at the CLI.
  app.post('/api/runs', async () => ({
    phase: 1,
    status: 'deterministic_pipeline_only',
    message:
      'Live Gemini Computer Use staging QA runs via CLI: pnpm test:computer-use',
    goldenFlow: runPhase1Pipeline().goldenFlow,
  }));
}
