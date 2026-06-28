/**
 * LaunchLens Phase 1 API server.
 *
 * A small Fastify app that exposes the deterministic Phase 1 pipeline
 * (seed Slack thread → LaunchSpec → ReferenceFlow → GoldenFlow) as JSON for the
 * web UI. It runs fully offline: no Slack, no Gemini key, and no browser are
 * required to serve any of these endpoints. The live Gemini Computer Use
 * staging QA run is launched separately from the CLI (pnpm test:computer-use).
 */

import fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { loadConfig } from './config.js';
import healthRoutes from './routes/health.js';
import specRoutes from './routes/specs.js';
import referenceRoutes from './routes/reference.js';
import runRoutes from './routes/runs.js';
import reportRoutes from './routes/reports.js';

/** Build the Fastify instance with CORS + all Phase 1 route plugins registered. */
export async function buildServer(): Promise<FastifyInstance> {
  const app = fastify({ logger: true });

  await app.register(cors, { origin: true });

  await app.register(healthRoutes);
  await app.register(specRoutes);
  await app.register(referenceRoutes);
  await app.register(runRoutes);
  await app.register(reportRoutes);

  return app;
}

// Start the server. Top-level await is fine under ESM + tsx.
await buildServer().then(async (app) => {
  const config = loadConfig();
  try {
    const address = await app.listen({ port: config.apiPort, host: '0.0.0.0' });
    app.log.info(`LaunchLens API listening at ${address}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
});
