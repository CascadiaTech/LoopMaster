import { heartbeat } from "@temporalio/activity";
import { createOctokit } from "../receiver/github/client.js";
import {
  fetchIssueByNumber,
  fetchOpenIssues,
  type GitHubIssue,
} from "../receiver/github/issues.js";
import {
  fetchIssueComments,
  findActionableFeedback,
} from "../receiver/github/issue-comments.js";
import { loadConfig } from "../receiver/config.js";
import { processIssue } from "../receiver/pipeline/process-issue.js";
import { getProcessedIssue, loadState } from "../receiver/state.js";
import type {
  FixAttemptResult,
  FixTrigger,
  FeedbackPollResult,
  IssueFixInput,
} from "../shared/types.js";

export async function runFixAttempt(
  input: IssueFixInput & { trigger?: FixTrigger }
): Promise<FixAttemptResult> {
  heartbeat({ step: "loading-config" });

  const config = loadConfig(input.projectRoot);
  const state = loadState(input.projectRoot);
  const octokit = createOctokit(config);
  const issue = await fetchIssueByNumber(octokit, config, input.issueNumber);

  heartbeat({ step: "running-agent", issue: input.issueNumber });

  const trigger: FixTrigger = input.trigger ?? (input.force ? "force" : "new");

  const { result } = await processIssue(input.projectRoot, config, issue, state, {
    force: input.force,
    trigger,
  });

  heartbeat({ step: "complete", status: result.status });

  return {
    issueNumber: result.issueNumber,
    status: result.status,
    branch: result.branch,
    error: result.error,
    trigger: result.trigger,
  };
}

export async function pollIssueFeedback(input: {
  projectRoot: string;
  issueNumber: number;
}): Promise<FeedbackPollResult> {
  const config = loadConfig(input.projectRoot);
  const state = loadState(input.projectRoot);
  const previous = getProcessedIssue(state, input.issueNumber);

  if (!previous || !config.comments.scan_feedback) {
    return { hasFeedback: false, commentCount: 0 };
  }

  const octokit = createOctokit(config);
  const comments = await fetchIssueComments(octokit, config, input.issueNumber);
  const feedback = findActionableFeedback(comments, previous.lastSeenCommentId, {
    feedbackTrigger: config.comments.feedback_trigger || undefined,
    processedAt: previous.processedAt,
  });

  return {
    hasFeedback: feedback.length > 0,
    commentCount: feedback.length,
  };
}

export async function runFeedbackFixAttempt(input: IssueFixInput): Promise<FixAttemptResult> {
  heartbeat({ step: "loading-feedback" });

  const config = loadConfig(input.projectRoot);
  const state = loadState(input.projectRoot);
  const previous = getProcessedIssue(state, input.issueNumber);

  if (!previous) {
    return {
      issueNumber: input.issueNumber,
      status: "skipped",
      error: "No prior fix run — cannot process feedback",
      trigger: "feedback",
    };
  }

  const octokit = createOctokit(config);
  const issue = await fetchIssueByNumber(octokit, config, input.issueNumber);
  const comments = await fetchIssueComments(octokit, config, input.issueNumber);
  const feedback = findActionableFeedback(comments, previous.lastSeenCommentId, {
    feedbackTrigger: config.comments.feedback_trigger || undefined,
    processedAt: previous.processedAt,
  });

  if (feedback.length === 0) {
    return {
      issueNumber: input.issueNumber,
      status: "skipped",
      trigger: "feedback",
    };
  }

  heartbeat({ step: "running-feedback-agent", comments: feedback.length });

  const { result } = await processIssue(input.projectRoot, config, issue, state, {
    trigger: "feedback",
    feedbackComments: feedback,
  });

  return {
    issueNumber: result.issueNumber,
    status: result.status,
    branch: result.branch,
    error: result.error,
    trigger: result.trigger,
  };
}

export async function listPendingIssues(input: { projectRoot: string }): Promise<number[]> {
  const config = loadConfig(input.projectRoot);
  const state = loadState(input.projectRoot);
  const octokit = createOctokit(config);
  const issues = await fetchOpenIssues(octokit, config);

  return issues
    .filter((issue: GitHubIssue) => !getProcessedIssue(state, issue.number))
    .map((issue: GitHubIssue) => issue.number);
}
