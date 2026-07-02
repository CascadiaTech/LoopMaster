import type { ReceiverConfig } from "./config.js";
import { createOctokit } from "./github/client.js";
import {
  fetchIssueComments,
  findActionableFeedback,
} from "./github/issue-comments.js";
import { fetchOpenIssues } from "./github/issues.js";
import { processIssue } from "./pipeline/process-issue.js";
import { getProcessedIssue, loadState, saveState } from "./state.js";

async function processFeedbackIssues(
  projectRoot: string,
  config: ReceiverConfig,
  issues: Awaited<ReturnType<typeof fetchOpenIssues>>
): Promise<{ state: ReturnType<typeof loadState>; feedbackCount: number }> {
  if (!config.comments.scan_feedback) {
    return { state: loadState(projectRoot), feedbackCount: 0 };
  }

  const octokit = createOctokit(config);
  let state = loadState(projectRoot);
  let feedbackCount = 0;

  for (const issue of issues) {
    const previous = getProcessedIssue(state, issue.number);
    if (!previous) {
      continue;
    }

    const comments = await fetchIssueComments(octokit, config, issue.number);
    const feedback = findActionableFeedback(comments, previous.lastSeenCommentId, {
      feedbackTrigger: config.comments.feedback_trigger || undefined,
      processedAt: previous.processedAt,
    });

    if (feedback.length === 0) {
      continue;
    }

    feedbackCount++;
    const { result, state: nextState } = await processIssue(projectRoot, config, issue, state, {
      trigger: "feedback",
      feedbackComments: feedback,
    });
    state = nextState;

    console.log(
      `  → #${result.issueNumber}: ${result.status} (feedback)${result.branch ? ` (${result.branch})` : ""}`
    );
  }

  return { state, feedbackCount };
}

export async function pollOnce(projectRoot: string, config: ReceiverConfig): Promise<void> {
  const octokit = createOctokit(config);
  let state = loadState(projectRoot);

  const issues = await fetchOpenIssues(octokit, config);
  const pending = issues.filter((issue) => !getProcessedIssue(state, issue.number));

  console.log(
    `[${new Date().toISOString()}] Polled ${config.github.owner}/${config.github.repo}: ` +
      `${issues.length} open issue(s), ${pending.length} new`
  );

  state = {
    ...state,
    lastPollAt: new Date().toISOString(),
  };
  saveState(projectRoot, state);

  for (const issue of pending) {
    const { result, state: nextState } = await processIssue(projectRoot, config, issue, state, {
      trigger: "new",
    });
    state = nextState;

    if (result.status === "skipped") {
      continue;
    }

    console.log(`  → #${result.issueNumber}: ${result.status}${result.branch ? ` (${result.branch})` : ""}`);
  }

  const feedbackResult = await processFeedbackIssues(projectRoot, config, issues);
  state = feedbackResult.state;

  if (feedbackResult.feedbackCount > 0) {
    console.log(`  Feedback rerun(s): ${feedbackResult.feedbackCount}`);
  }
}

export async function watch(projectRoot: string, config: ReceiverConfig): Promise<void> {
  const intervalMs = config.poll.interval_seconds * 1000;

  console.log(
    `Watching ${config.github.owner}/${config.github.repo} every ${config.poll.interval_seconds}s`
  );
  console.log(`Project root: ${projectRoot}`);
  if (config.comments.scan_feedback) {
    const triggerHint = config.comments.feedback_trigger
      ? ` (trigger: "${config.comments.feedback_trigger}")`
      : "";
    console.log(`Comment feedback scanning: enabled${triggerHint}`);
  }
  console.log("Press Ctrl+C to stop.\n");

  const tick = async () => {
    try {
      await pollOnce(projectRoot, config);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`Poll error: ${message}`);
    }
  };

  await tick();

  await new Promise<void>(() => {
    setInterval(() => {
      void tick();
    }, intervalMs);
  });
}
