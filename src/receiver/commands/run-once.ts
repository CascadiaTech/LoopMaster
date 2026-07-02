import { loadConfig } from "../config.js";
import { createOctokit } from "../github/client.js";
import {
  fetchIssueComments,
  findActionableFeedback,
  findLatestHumanComments,
} from "../github/issue-comments.js";
import { fetchIssueByNumber } from "../github/issues.js";
import { processIssue } from "../pipeline/process-issue.js";
import { getProcessedIssue, loadState } from "../state.js";
import { resolveProjectRoot } from "../utils.js";

export async function runRunOnce(options: {
  issue: number;
  force?: boolean;
  projectRoot?: string;
}): Promise<void> {
  const projectRoot = resolveProjectRoot(options.projectRoot);
  const config = loadConfig(projectRoot);
  const octokit = createOctokit(config);
  const issue = await fetchIssueByNumber(octokit, config, options.issue);

  const state = loadState(projectRoot);
  const previous = getProcessedIssue(state, issue.number);

  if (previous && config.comments.scan_feedback) {
    const comments = await fetchIssueComments(octokit, config, issue.number);

    let feedback = findActionableFeedback(comments, previous.lastSeenCommentId, {
      feedbackTrigger: config.comments.feedback_trigger || undefined,
      processedAt: previous.processedAt,
    });

    if (feedback.length === 0 && options.force) {
      feedback = findLatestHumanComments(comments, {
        feedbackTrigger: config.comments.feedback_trigger || undefined,
        maxCount: 3,
      });
    }

    if (feedback.length > 0) {
      console.log(`  Found ${feedback.length} feedback comment(s)`);
      const { result } = await processIssue(projectRoot, config, issue, state, {
        force: options.force,
        trigger: "feedback",
        feedbackComments: feedback,
      });

      if (result.status === "error") {
        console.error(`Failed: ${result.error}`);
        process.exitCode = 2;
        return;
      }

      console.log(
        `Done: #${result.issueNumber} → ${result.status} (feedback)${result.branch ? ` (${result.branch})` : ""}`
      );
      return;
    }

    if (!options.force) {
      console.log(
        `Issue #${issue.number} already processed, no new feedback. Comment on the issue or use --force to rerun from scratch.`
      );
      return;
    }
  }

  const { result } = await processIssue(projectRoot, config, issue, state, {
    force: options.force,
    trigger: previous ? (options.force ? "force" : undefined) : "new",
  });

  if (result.status === "skipped") {
    console.log(
      `Issue #${result.issueNumber} already processed. Comment on the issue with test feedback, or use --force to rerun.`
    );
    return;
  }

  if (result.status === "error") {
    console.error(`Failed: ${result.error}`);
    process.exitCode = 2;
    return;
  }

  console.log(`Done: #${result.issueNumber} → ${result.status}${result.branch ? ` (${result.branch})` : ""}`);
}
