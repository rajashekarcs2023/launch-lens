/**
 * Reference-flow route.
 *
 * Exposes the ReferenceFlow learned from the shared-chat reference. Phase 1 uses
 * the seed-fallback analyzer (source: "seed_fallback"); the live Playwright
 * reader produces a "live" ReferenceFlow during the Computer Use staging run.
 */

import type { FastifyInstance } from 'fastify';
import { buildReferenceFlow } from '../services/pipeline.js';

export default async function routes(app: FastifyInstance): Promise<void> {
  app.get('/api/reference', async () => buildReferenceFlow());
}
