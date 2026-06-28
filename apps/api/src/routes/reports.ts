/**
 * Report-preview route.
 *
 * Phase 1 is read-only: there is no live staging run yet, so we never fabricate
 * eval pass/fail. This endpoint returns a deterministic PRE-RUN preview built
 * from the seed Slack thread + shared-chat reference + generated golden flow.
 * The full QAReport (with passed/failed checks and latency) is produced only
 * after a Gemini Computer Use staging run (pnpm test:computer-use).
 */

import type { FastifyInstance } from 'fastify';
import { runPhase1Pipeline } from '../services/pipeline.js';

export default async function routes(app: FastifyInstance): Promise<void> {
  app.get('/api/report', async () => {
    const { spec, referenceFlow, goldenFlow } = runPhase1Pipeline();

    const referenceFlowSummary =
      `Reference flow (${referenceFlow.source}): ${referenceFlow.transcript.length} steps, ` +
      `${referenceFlow.expectedUserPrompts.length} expected user prompt(s); ` +
      `photo upload ${referenceFlow.photoUploadObserved ? 'observed' : 'not observed'}, ` +
      `completion ${referenceFlow.completionObserved ? 'observed' : 'not observed'}.`;

    return {
      overallStatus: 'yellow',
      note:
        'Pre-run preview. Full QA report is produced after a Gemini Computer Use ' +
        'staging run (Phase 1: run pnpm test:computer-use).',
      targetUrl: spec.target_url,
      agentHandle: spec.agent_handle,
      sourcesUsed: {
        seedSlackThread: true,
        sharedChatReference: referenceFlow.source,
        liveStagingRun: false,
        googleDocStatus: 'Google Doc reference unavailable or requires access.',
      },
      latestRequirements: spec,
      referenceFlowSummary,
      regressionRules: goldenFlow.evalRules,
      mode: 'gemini_computer_use',
    };
  });
}
