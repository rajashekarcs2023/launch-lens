/**
 * LaunchLens shared type contract.
 *
 * This file is the single source of truth for the data shapes that flow through
 * the LaunchLens MVP loop:
 *
 *   seed Slack thread → LaunchSpec → ReferenceFlow → GoldenFlow
 *     → Gemini Computer Use run (ActionTraceEvent[]) → RunMetrics → QAReport
 *
 * Everything (API, scripts, web) imports from here. Keep it dependency-free.
 */

/* ------------------------------------------------------------------ */
/* 1. Seed Slack thread (Phase 1 input)                                */
/* ------------------------------------------------------------------ */

export interface SlackMessage {
  user: string;
  timestamp: string;
  text: string;
}

/**
 * The seed Slack thread file shape (`sample-data/slack-goodwood-thread.json`).
 * `expected_extraction` is an optional answer key embedded in the seed and is
 * used only for self-checking in Phase 1 tests — the extractor never reads it
 * to produce its result.
 */
export interface SlackThread {
  source: string;
  channel_name: string;
  thread_title: string;
  messages: SlackMessage[];
  expected_extraction?: Record<string, unknown>;
}

/* ------------------------------------------------------------------ */
/* 2. LaunchSpec — extracted launch requirements                       */
/* ------------------------------------------------------------------ */

/** A requirement that was decided and then later changed in the thread. */
export interface SupersededRequirement {
  field: string;
  from: string | number;
  to: string | number;
  reason?: string;
}

export type SourceKind =
  | 'seed_slack_thread'
  | 'shared_chat_reference'
  | 'live_staging_run'
  | 'google_doc';

/**
 * The extracted, normalized launch spec. Field names mirror
 * docs/ACCEPTANCE_TESTS.md Test 2 exactly so the extractor output can be
 * checked field-by-field.
 */
export interface LaunchSpec {
  project_name: string;
  event: string;

  /** Normalized canonical URL, e.g. https://staging.asi1.ai */
  target_url: string;
  /** Raw (possibly typo'd) URL as written in Slack, e.g. staging.as1.ai */
  raw_staging_url_mentioned: string;

  agent_handle: string;

  shared_chat_reference_url: string;
  older_shared_chat_reference_url: string;
  google_doc_reference_url: string;

  challenge_count: number;
  superseded_challenge_count: number;
  selected_challenges: string[];

  prize_framing: string;
  photo_upload_required: boolean;
  photo_verification_required: boolean;
  hints_supported: boolean;

  /** e.g. "return to the Fetch.ai booth" */
  completion_instruction: string;

  /** Leaderboard was floated but never confirmed — stays optional. */
  leaderboard_status: 'optional' | 'required' | 'excluded';

  known_issues: string[];
  open_questions: string[];

  superseded_requirements: SupersededRequirement[];

  sources_used: SourceKind[];
  /** True when the latest Slack staging URL was a typo we normalized. */
  staging_url_normalized: boolean;
}

/* ------------------------------------------------------------------ */
/* 3. ReferenceFlow — what shared-chat learning produces               */
/* ------------------------------------------------------------------ */

export type ReferenceRole = 'user' | 'agent';

export type ReferenceStepKind =
  | 'prompt'
  | 'response'
  | 'photo_upload'
  | 'completion';

export interface ReferenceInteractionStep {
  index: number;
  role: ReferenceRole;
  text: string;
  kind: ReferenceStepKind;
}

/** Whether shared-chat learning read the live page or fell back to seed JSON. */
export type ReferenceSource = 'live' | 'seed_fallback';

export interface ReferenceFlow {
  source: ReferenceSource;
  url?: string;
  screenshotPaths: string[];
  transcript: ReferenceInteractionStep[];
  expectedUserPrompts: string[];
  expectedAgentBehaviors: string[];
  photoUploadObserved: boolean;
  completionObserved: boolean;
  completionBehavior?: string;
  /** Free-text learnings the analyzer surfaced (e.g. "reference shows 5 challenges"). */
  notes: string[];
}

/** The seed shared-chat file shape (`sample-data/shared-chat-seed.json`). */
export interface SharedChatSeed {
  source: string;
  url: string;
  title?: string;
  transcript: Array<{
    role: ReferenceRole;
    text: string;
    kind?: ReferenceStepKind;
  }>;
  photo_upload_observed?: boolean;
  completion_observed?: boolean;
  completion_behavior?: string;
}

/* ------------------------------------------------------------------ */
/* 4. Eval rules (referenced by golden flow + later by the eval checker) */
/* ------------------------------------------------------------------ */

export type EvalRuleType =
  | 'text_contains'
  | 'text_excludes'
  | 'text_contains_excludes'
  | 'semantic_match'
  | 'ui_trace'
  | 'latency';

export type EvalSeverity = 'error' | 'warn';

export type EvalRuleSource =
  | 'slack'
  | 'shared_chat'
  | 'human_feedback'
  | 'default';

export interface EvalRule {
  id: string;
  type: EvalRuleType;
  description: string;
  /** For text_contains / text_contains_excludes. */
  contains?: string[];
  /** For text_excludes / text_contains_excludes. */
  excludes?: string[];
  /** For semantic_match. */
  semantic?: string;
  /** For ui_trace — an action name or marker expected in the trace. */
  uiTrace?: string;
  /** For latency (milliseconds). */
  latencyThresholdMs?: number;
  severity: EvalSeverity;
  source: EvalRuleSource;
}

export type EvalStatus = 'pass' | 'fail' | 'warn';

export interface EvalResult {
  ruleId: string;
  status: EvalStatus;
  observed?: string;
  evidence?: string;
}

/* ------------------------------------------------------------------ */
/* 5. GoldenFlow — generated test plan that drives staging QA          */
/* ------------------------------------------------------------------ */

export type GoldenStepAction =
  | 'launch_agent'
  | 'send_prompt'
  | 'upload_image'
  | 'observe';

/** Records a shared-chat behavior that the latest Slack requirement overrides. */
export interface SpecOverride {
  field: string;
  sharedChatValue: string | number;
  slackValue: string | number;
  winner: 'slack' | 'shared_chat';
  note: string;
}

export interface GoldenFlowStep {
  id: string;
  order: number;
  action: GoldenStepAction;
  description: string;
  /** Prompt text to send (for send_prompt / launch_agent). */
  prompt?: string;
  /** Local image path to upload (for upload_image). */
  imagePath?: string;
  /** Eval rule ids whose checks apply to this step's response. */
  expects: string[];
  /** True if the agent response latency for this step should be measured. */
  measuresLatency: boolean;
}

export interface GoldenFlow {
  id: string;
  targetUrl: string;
  agentHandle: string;
  generatedFrom: {
    slackSpec: boolean;
    sharedChatReference: boolean;
  };
  referenceSource: ReferenceSource;
  overrides: SpecOverride[];
  steps: GoldenFlowStep[];
  /** Eval rules associated with this golden flow (the regression suite seed). */
  evalRules: EvalRule[];
}

/* ------------------------------------------------------------------ */
/* 6. Gemini Computer Use trace + run result                           */
/* ------------------------------------------------------------------ */

/** Normalized 0..1 coordinates as returned by Gemini Computer Use. */
export interface NormalizedCoord {
  x: number;
  y: number;
}

/** Actual viewport pixel coordinates after conversion. */
export interface ViewportCoord {
  x: number;
  y: number;
}

/** A function_call as parsed out of a Gemini Computer Use response. */
export interface GeminiFunctionCall {
  name: string;
  args: Record<string, unknown>;
  intent?: string;
}

export type SafetyDecisionKind = 'allow' | 'block' | 'ask';

export interface SafetyDecision {
  decision: SafetyDecisionKind;
  reason?: string;
}

export type ActionExecutionStatus =
  | 'executed'
  | 'skipped'
  | 'blocked'
  | 'noop'
  | 'error';

/**
 * One row in the Computer Use action trace. These fields mirror the
 * "Required Trace Fields" in the gemini-computer-use-runner skill.
 */
export interface ActionTraceEvent {
  runId: string;
  stepId: string;
  actionIndex: number;
  actionName: string;
  rawArgs: Record<string, unknown>;
  intent?: string;
  normalizedCoords?: NormalizedCoord;
  viewportCoords?: ViewportCoord;
  safety?: SafetyDecision;
  status: ActionExecutionStatus;
  observation?: string;
  latencyMs: number;
  screenshotPath?: string;
  timestamp: string;
}

export type RunMode = 'gemini_computer_use' | 'scripted_fallback';

export type RunStatus =
  | 'complete'
  | 'failed'
  | 'timeout'
  | 'auth_required'
  | 'computer_use_unavailable'
  | 'blocked';

export interface TranscriptEntry {
  role: ReferenceRole;
  text: string;
  /** Milliseconds from run start when this entry was observed. */
  atMs: number;
  /** For agent responses: time waited for this response. */
  latencyMs?: number;
}

export interface ComputerUseRunResult {
  runId: string;
  mode: RunMode;
  status: RunStatus;
  /** Present when mode is scripted_fallback or status is *_unavailable. */
  fallbackReason?: string;
  goldenFlowId: string;
  trace: ActionTraceEvent[];
  transcript: TranscriptEntry[];
  screenshots: string[];
  startedAt: string;
  finishedAt?: string;
}

/* ------------------------------------------------------------------ */
/* 7. Metrics + QA report (types only in Phase 1; consumers come later) */
/* ------------------------------------------------------------------ */

export interface LatencyMetrics {
  timeToFirstResponseMs: number | null;
  timeToFinalResponseMs: number | null;
  averageResponseMs: number | null;
  maxResponseMs: number | null;
}

export interface RunMetrics {
  latency: LatencyMetrics;
  imageUploadSuccess: boolean | null;
  timeoutCount: number;
  challengeCountCorrect: boolean | null;
  missionSelectionCorrect: boolean | null;
  completionCopyCorrect: boolean | null;
  referenceMatchScore?: number;
  referenceDriftSummary?: string;
}

export type OverallStatus = 'green' | 'yellow' | 'red';

export interface QAReport {
  overallStatus: OverallStatus;
  targetUrl: string;
  agentHandle: string;
  sourcesUsed: {
    seedSlackThread: boolean;
    sharedChatReference: ReferenceSource | false;
    liveStagingRun: boolean;
    googleDocStatus: string;
  };
  latestRequirements: LaunchSpec;
  referenceFlowSummary: string;
  passedChecks: EvalResult[];
  failedChecks: EvalResult[];
  warnings: EvalResult[];
  latencyMetrics: LatencyMetrics;
  evidence: {
    screenshots: string[];
  };
  referenceVsLiveDrift: string[];
  recommendedFixes: string[];
  regressionRules: EvalRule[];
  mode: RunMode;
  fallbackReason?: string;
  generatedAt: string;
}

/* ------------------------------------------------------------------ */
/* 8. Runtime config                                                   */
/* ------------------------------------------------------------------ */

export interface LaunchLensConfig {
  nodeEnv: string;
  apiPort: number;
  webUrl: string;
  apiUrl: string;

  geminiApiKey: string;
  geminiModel: string;
  geminiComputerUseModel: string;

  stagingUrl: string;
  sharedChatUrl: string;
  targetAgentHandle: string;

  browserHeadless: boolean;
  authProfileDir: string;
  authStorageState: string;

  useGeminiComputerUse: boolean;
  useScriptedFallback: boolean;
  useSeededSlackThread: boolean;

  /** Absolute path to the repo root (resolved at runtime). */
  repoRoot: string;
}
