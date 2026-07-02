export type FixTrigger = "new" | "feedback" | "force";

export type FixStatus = "success" | "no_changes" | "error" | "skipped";

export interface IssueFixInput {
  projectRoot: string;
  issueNumber: number;
  force?: boolean;
}

export interface FixAttemptResult {
  issueNumber: number;
  status: FixStatus;
  branch?: string;
  error?: string;
  trigger?: FixTrigger;
  agentRunId?: string;
}

export interface FeedbackPollResult {
  hasFeedback: boolean;
  commentCount: number;
}

export interface GoalLoopInput {
  projectRoot: string;
  goal: string;
  maxIterations?: number;
}

export interface GoalIterationResult {
  iteration: number;
  agentSummary: string;
  verificationPassed: boolean;
  verificationOutput: string;
}

export interface GoalLoopResult {
  goal: string;
  iterations: number;
  completed: boolean;
  lastSummary: string;
}

export interface IssueWatcherInput {
  projectRoot: string;
  /** Temporal duration string, e.g. "60s" */
  pollInterval?: `${number}${"ms" | "s" | "m" | "h"}`;
}
