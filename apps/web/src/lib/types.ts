/**
 * Local dashboard types.
 *
 * These intentionally MIRROR the API JSON (the shapes produced by
 * @launchlens/shared on the server) but are kept self-contained: the web app
 * does NOT import the shared package. Only the fields the dashboard actually
 * renders are declared here — see packages/shared/src/types.ts for the full
 * server-side contract.
 */

/* ---- Seed Slack thread ------------------------------------------------ */

export interface SlackMessage {
  user: string;
  timestamp: string;
  text: string;
}

export interface SlackThread {
  source: string;
  channel_name: string;
  thread_title: string;
  messages: SlackMessage[];
}

/* ---- LaunchSpec ------------------------------------------------------- */

export interface SupersededRequirement {
  field: string;
  from: string | number;
  to: string | number;
  reason?: string;
}

export type SourceKind =
  | "seed_slack_thread"
  | "shared_chat_reference"
  | "live_staging_run"
  | "google_doc";

export interface LaunchSpec {
  project_name: string;
  event: string;
  target_url: string;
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
  completion_instruction: string;
  leaderboard_status: "optional" | "required" | "excluded";
  known_issues: string[];
  open_questions: string[];
  superseded_requirements: SupersededRequirement[];
  sources_used: SourceKind[];
  staging_url_normalized: boolean;
}

/* ---- ReferenceFlow ---------------------------------------------------- */

export type ReferenceRole = "user" | "agent";

export type ReferenceStepKind =
  | "prompt"
  | "response"
  | "photo_upload"
  | "completion";

export interface ReferenceInteractionStep {
  index: number;
  role: ReferenceRole;
  text: string;
  kind: ReferenceStepKind;
}

export type ReferenceSource = "live" | "seed_fallback";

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
  notes: string[];
}

/* ---- Eval rules / results -------------------------------------------- */

export type EvalRuleType =
  | "text_contains"
  | "text_excludes"
  | "text_contains_excludes"
  | "semantic_match"
  | "ui_trace"
  | "latency";

export type EvalSeverity = "error" | "warn";

export type EvalRuleSource = "slack" | "shared_chat" | "human_feedback" | "default";

export interface EvalRule {
  id: string;
  type: EvalRuleType;
  description: string;
  contains?: string[];
  excludes?: string[];
  semantic?: string;
  uiTrace?: string;
  latencyThresholdMs?: number;
  severity: EvalSeverity;
  source: EvalRuleSource;
}

export type EvalStatus = "pass" | "fail" | "warn";

export interface EvalResult {
  ruleId: string;
  status: EvalStatus;
  observed?: string;
  evidence?: string;
}

/* ---- GoldenFlow ------------------------------------------------------- */

export type GoldenStepAction =
  | "launch_agent"
  | "send_prompt"
  | "upload_image"
  | "observe";

export interface SpecOverride {
  field: string;
  sharedChatValue: string | number;
  slackValue: string | number;
  winner: "slack" | "shared_chat";
  note: string;
}

export interface GoldenFlowStep {
  id: string;
  order: number;
  action: GoldenStepAction;
  description: string;
  prompt?: string;
  imagePath?: string;
  expects: string[];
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
  evalRules: EvalRule[];
}

/* ---- Computer Use run (run detail page) ------------------------------ */

export type RunMode = "gemini_computer_use" | "scripted_fallback";

export type RunStatus =
  | "complete"
  | "failed"
  | "timeout"
  | "auth_required"
  | "computer_use_unavailable"
  | "blocked";

export type ActionExecutionStatus =
  | "executed"
  | "skipped"
  | "blocked"
  | "noop"
  | "error";

export interface ActionTraceEvent {
  runId: string;
  stepId: string;
  actionIndex: number;
  actionName: string;
  intent?: string;
  status: ActionExecutionStatus;
  observation?: string;
  latencyMs: number;
  screenshotPath?: string;
  timestamp: string;
}

export interface TranscriptEntry {
  role: ReferenceRole;
  text: string;
  atMs: number;
  latencyMs?: number;
}

export interface ComputerUseRunResult {
  runId: string;
  mode: RunMode;
  status: RunStatus;
  fallbackReason?: string;
  goldenFlowId: string;
  trace: ActionTraceEvent[];
  transcript: TranscriptEntry[];
  screenshots: string[];
  startedAt: string;
  finishedAt?: string;
}

/* ---- Metrics + QA report --------------------------------------------- */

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

export type OverallStatus = "green" | "yellow" | "red";

/**
 * The QA report as served by GET /api/report.
 *
 * In Phase 1 this is a PRE-RUN PREVIEW: only the always-available fields are
 * populated; the post-run fields (checks, latency, drift, fixes, evidence,
 * generatedAt) are filled in after a Gemini Computer Use staging run, so they
 * are optional here.
 */
export interface ApiReport {
  overallStatus: OverallStatus;
  /** Present on the Phase-1 preview to explain why post-run fields are absent. */
  note?: string;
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
  regressionRules: EvalRule[];
  mode: RunMode;
  fallbackReason?: string;

  // ---- populated only after a run ----
  passedChecks?: EvalResult[];
  failedChecks?: EvalResult[];
  warnings?: EvalResult[];
  latencyMetrics?: LatencyMetrics;
  evidence?: {
    screenshots: string[];
  };
  referenceVsLiveDrift?: string[];
  recommendedFixes?: string[];
  generatedAt?: string;
}
