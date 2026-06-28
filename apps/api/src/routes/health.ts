/**
 * Health route.
 *
 * Liveness probe for the LaunchLens Phase 1 API. Confirms the server is up and
 * advertises that Phase 1 is driven by the seeded Slack thread (no live Slack,
 * no Gemini, no browser required to answer this).
 */

import type { FastifyInstance } from 'fastify';

export default async function routes(app: FastifyInstance): Promise<void> {
  app.get('/api/health', async () => ({
    ok: true,
    product: 'LaunchLens',
    phase: 1,
    source: 'Seeded Slack Thread',
  }));
}
