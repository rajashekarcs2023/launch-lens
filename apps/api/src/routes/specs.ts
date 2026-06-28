/**
 * Spec + raw-thread routes.
 *
 * Exposes the deterministic LaunchSpec extracted from the seed Slack thread,
 * plus the raw seed SlackThread itself for the "Seed Slack thread" demo screen.
 * Both run fully offline via the Phase 1 pipeline (no Slack, Gemini, or browser).
 */

import type { FastifyInstance } from 'fastify';
import { buildLaunchSpec } from '../services/pipeline.js';

export default async function routes(app: FastifyInstance): Promise<void> {
  // Extracted, normalized launch requirements (LaunchSpec).
  app.get('/api/spec', async () => buildLaunchSpec().spec);

  // Raw seed Slack thread used as the Phase 1 source of truth.
  app.get('/api/thread', async () => buildLaunchSpec().thread);
}
