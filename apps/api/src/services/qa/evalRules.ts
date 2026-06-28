/**
 * Default Goodwood regression rules (Acceptance Test 8).
 *
 * These are the seed of the regression suite. The golden flow references rule
 * ids on individual steps; run-level rules (latency, drift) are evaluated over
 * the whole run. The eval checker (later phase) consumes these; Phase 1 only
 * needs the rule definitions to exist and be wired into the golden flow.
 *
 * `completion_message_must_include_fetch_ai_booth` is the rule that the human
 * feedback in Acceptance Test 11 strengthens ("our booth" → "Fetch.ai booth").
 */

import type { EvalRule, LaunchSpec } from '@launchlens/shared';

export const DEFAULT_EVAL_RULE_IDS = [
  'agent_launches',
  'challenge_count_must_be_3',
  'selected_missions_must_be_1_3_5',
  'photo_upload_supported',
  'dream_holiday_copy_present',
  'completion_message_must_include_fetch_ai_booth',
  'average_latency_under_15s',
  'reference_drift_detected',
] as const;

export type DefaultEvalRuleId = (typeof DEFAULT_EVAL_RULE_IDS)[number];

/**
 * Build the default rule set. Some rule details (selected missions) are derived
 * from the extracted spec so the suite tracks the latest requirements.
 */
export function buildDefaultEvalRules(spec: LaunchSpec): EvalRule[] {
  const missions = spec.selected_challenges.join(', ');

  return [
    {
      id: 'agent_launches',
      type: 'ui_trace',
      description: 'The @ai-photo-hunt agent launches and produces a first response.',
      uiTrace: 'launch_agent',
      severity: 'error',
      source: 'default',
    },
    {
      id: 'challenge_count_must_be_3',
      type: 'text_contains_excludes',
      description: `Agent presents ${spec.challenge_count} challenges, not ${spec.superseded_challenge_count}.`,
      contains: [String(spec.challenge_count)],
      excludes: ['5 challenges', '5 missions', 'five challenges'],
      severity: 'error',
      source: 'slack',
    },
    {
      id: 'selected_missions_must_be_1_3_5',
      type: 'semantic_match',
      description: `Agent offers exactly missions ${missions || '1, 3, 5'}.`,
      semantic: `The agent presents missions ${missions || '1, 3, 5'} and no others.`,
      severity: 'error',
      source: 'slack',
    },
    {
      id: 'photo_upload_supported',
      type: 'ui_trace',
      description: 'Agent supports uploading a car photo for verification.',
      uiTrace: 'upload_image',
      severity: 'error',
      source: 'shared_chat',
    },
    {
      id: 'dream_holiday_copy_present',
      type: 'text_contains',
      description: 'Agent frames the prize as winning your dream holiday.',
      contains: ['dream holiday'],
      severity: 'error',
      source: 'slack',
    },
    {
      id: 'completion_message_must_include_fetch_ai_booth',
      type: 'text_contains',
      description: 'Completion message tells users to return to the Fetch.ai booth.',
      contains: ['Fetch.ai booth'],
      severity: 'error',
      source: 'default',
    },
    {
      id: 'average_latency_under_15s',
      type: 'latency',
      description: 'Average agent response latency is under 15 seconds.',
      latencyThresholdMs: 15_000,
      severity: 'warn',
      source: 'default',
    },
    {
      id: 'reference_drift_detected',
      type: 'semantic_match',
      description:
        'Live agent behavior is compared against the shared-chat reference; unexpected drift is flagged.',
      semantic: 'The live agent matches the shared-chat reference interaction pattern.',
      severity: 'warn',
      source: 'shared_chat',
    },
  ];
}
