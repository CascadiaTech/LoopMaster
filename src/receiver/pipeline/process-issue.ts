import type { ReceiverConfig } from "../config.js";
import { runFixAgent } from "../agent/fix-issue.js";
import { feedbackResponseRejected } from "../agent/response-check.js";
import { createOctokit } from "../github/client.js";
import {
  buildErrorComment,
  buildFeedbackRejectedComment,
  buildNoChangesComment,
  buildSuccessComment,
  commentOnIssue,
} from "../github/comments.js";
import type { IssueComment } from "../github/issue-comments.js";
import type { GitHubIssue } from "../github/issues.js";
import {
  branchName,
  commitAndPush,
  discardWorkingTreeChanges,
  hasChanges,
  openGit,
  prepareBranch,
  returnToDefaultBranch,
} from "../git/branch.js";
import {
  getProcessedIssue,
  markIssueProcessed,
  type ProcessedIssue,
  type ReceiverState,
} from "../state.js";

export interface ProcessIssueResult {
  issueNumber: number;
  status: "success" | "no_changes" | "error" | "skipped";
  branch?: string;
  error?: string;
  trigger?: "new" | "feedback" | "force";
}

export interface ProcessIssueOptions {
  force?: boolean;
  trigger?: "new" | "feedback" | "force";
  feedbackComments?: IssueComment[];
}

function nextRunCount(previous: ProcessedIssue | undefined, trigger: ProcessIssueOptions["trigger"]): number {
  if (!previous || trigger === "new") {
    return 1;
  }
  return (previous.runCount ?? 1) + 1;
}

function nextLastSeenCommentId(
  previous: ProcessedIssue | undefined,
  feedbackComments: IssueComment[],
  botCommentId?: number
): number | undefined {
  const ids = [
    previous?.lastSeenCommentId ?? 0,
    ...feedbackComments.map((comment) => comment.id),
    botCommentId ?? 0,
  ];
  const maxId = Math.max(...ids);
  return maxId > 0 ? maxId : previous?.lastSeenCommentId;
}

async function handleRejectedFeedbackRun(params: {
  projectRoot: string;
  config: ReceiverConfig;
  octokit: ReturnType<typeof createOctokit>;
  gitCtx: Awaited<ReturnType<typeof openGit>>;
  issue: GitHubIssue;
  state: ReceiverState;
  previous: ProcessedIssue | undefined;
  activeBranch: string;
  branchMode: "resumed" | "checked_out";
  agentResult: Awaited<ReturnType<typeof runFixAgent>>;
  feedbackComments: IssueComment[];
  runCount: number;
  reason: string;
  trigger: ProcessIssueOptions["trigger"];
}): Promise<{ result: ProcessIssueResult; state: ReceiverState }> {
  await discardWorkingTreeChanges(params.gitCtx);

  let botCommentId: number | undefined;
  if (params.config.output.comment_on_issue) {
    botCommentId = await commentOnIssue(
      params.octokit,
      params.config,
      params.issue.number,
      buildFeedbackRejectedComment({
        issueNumber: params.issue.number,
        reason: params.reason,
        summary: params.agentResult.summary,
        runCount: params.runCount,
      })
    );
  }

  if (params.branchMode !== "resumed") {
    await returnToDefaultBranch(params.gitCtx);
  }

  console.log(`  ✗ Feedback rejected: ${params.reason}`);

  const nextState = markIssueProcessed(params.projectRoot, params.state, {
    number: params.issue.number,
    branch: params.activeBranch,
    processedAt: new Date().toISOString(),
    agentRunId: params.agentResult.runId,
    status: "no_changes",
    error: params.reason,
    runCount: params.runCount,
    lastSeenCommentId: nextLastSeenCommentId(
      params.previous,
      params.feedbackComments,
      botCommentId
    ),
  });

  return {
    result: {
      issueNumber: params.issue.number,
      status: "no_changes",
      branch: params.activeBranch,
      error: params.reason,
      trigger: params.trigger,
    },
    state: nextState,
  };
}

export async function processIssue(
  projectRoot: string,
  config: ReceiverConfig,
  issue: GitHubIssue,
  state: ReceiverState,
  options: ProcessIssueOptions = {}
): Promise<{ result: ProcessIssueResult; state: ReceiverState }> {
  const previous = getProcessedIssue(state, issue.number);
  const trigger: ProcessIssueOptions["trigger"] =
    options.trigger === "feedback"
      ? "feedback"
      : options.force
        ? "force"
        : (options.trigger ?? (previous ? undefined : "new"));

  if (previous && trigger !== "feedback" && trigger !== "force") {
    return {
      result: { issueNumber: issue.number, status: "skipped", trigger },
      state,
    };
  }

  const targetBranch = previous?.branch ?? branchName(config, issue.number, issue.title);
  const octokit = createOctokit(config);
  const gitCtx = await openGit(projectRoot);
  const runCount = nextRunCount(previous, trigger);
  const feedbackComments = options.feedbackComments ?? [];

  console.log(`\n→ Issue #${issue.number}: ${issue.title}`);
  if (trigger === "feedback") {
    console.log(`  Feedback: ${feedbackComments.length} new comment(s)`);
  }
  console.log(`  Branch: ${targetBranch}`);

  let activeBranch = targetBranch;
  let branchMode: "resumed" | "checked_out" = "checked_out";

  try {
    const prepared = await prepareBranch(gitCtx, config, targetBranch, issue.number);
    activeBranch = prepared.branch;
    branchMode = prepared.mode;

    const agentResult = await runFixAgent(config, projectRoot, issue, {
      mode: trigger === "feedback" ? "feedback" : "initial",
      feedbackComments,
      previousSummary: previous?.status === "error" ? previous.error : undefined,
    });

    if (agentResult.status === "error") {
      let botCommentId: number | undefined;
      if (config.output.comment_on_issue) {
        botCommentId = await commentOnIssue(
          octokit,
          config,
          issue.number,
          buildErrorComment({
            issueNumber: issue.number,
            error: agentResult.error ?? "Unknown error",
            summary: agentResult.summary,
            runCount,
          })
        );
      }

      const nextState = markIssueProcessed(projectRoot, state, {
        number: issue.number,
        branch: activeBranch,
        processedAt: new Date().toISOString(),
        agentRunId: agentResult.runId,
        status: "error",
        error: agentResult.error,
        runCount,
        lastSeenCommentId: nextLastSeenCommentId(previous, feedbackComments, botCommentId),
      });

      return {
        result: {
          issueNumber: issue.number,
          status: "error",
          branch: activeBranch,
          error: agentResult.error,
          trigger,
        },
        state: nextState,
      };
    }

    const runMode = trigger === "feedback" ? "feedback" : "initial";
    const feedbackRejection = feedbackResponseRejected(runMode, agentResult.summary);
    if (feedbackRejection) {
      return handleRejectedFeedbackRun({
        projectRoot,
        config,
        octokit,
        gitCtx,
        issue,
        state,
        previous,
        activeBranch,
        branchMode,
        agentResult,
        feedbackComments,
        runCount,
        reason: feedbackRejection,
        trigger,
      });
    }

    const changed = await hasChanges(gitCtx);
    if (!changed) {
      if (trigger === "feedback") {
        return handleRejectedFeedbackRun({
          projectRoot,
          config,
          octokit,
          gitCtx,
          issue,
          state,
          previous,
          activeBranch,
          branchMode,
          agentResult,
          feedbackComments,
          runCount,
          reason: "Agent made no file changes in response to tester feedback.",
          trigger,
        });
      }

      let botCommentId: number | undefined;
      if (config.output.comment_on_issue) {
        botCommentId = await commentOnIssue(
          octokit,
          config,
          issue.number,
          buildNoChangesComment({
            issueNumber: issue.number,
            summary: agentResult.summary,
            runCount,
          })
        );
      }

      if (branchMode !== "resumed") {
        await returnToDefaultBranch(gitCtx);
      }

      const nextState = markIssueProcessed(projectRoot, state, {
        number: issue.number,
        branch: activeBranch,
        processedAt: new Date().toISOString(),
        agentRunId: agentResult.runId,
        status: "no_changes",
        runCount,
        lastSeenCommentId: nextLastSeenCommentId(previous, feedbackComments, botCommentId),
      });

      return {
        result: {
          issueNumber: issue.number,
          status: "no_changes",
          branch: activeBranch,
          trigger,
        },
        state: nextState,
      };
    }

    await commitAndPush(gitCtx, config, activeBranch, issue.number, issue.title);

    let botCommentId: number | undefined;
    if (config.output.comment_on_issue) {
      botCommentId = await commentOnIssue(
        octokit,
        config,
        issue.number,
        buildSuccessComment({
          branch: activeBranch,
          issueNumber: issue.number,
          testingInstructions: agentResult.testingInstructions,
          summary: agentResult.summary,
          runCount,
        })
      );
    }

    if (branchMode !== "resumed") {
      await returnToDefaultBranch(gitCtx);
    }

    const nextState = markIssueProcessed(projectRoot, state, {
      number: issue.number,
      branch: activeBranch,
      processedAt: new Date().toISOString(),
      agentRunId: agentResult.runId,
      status: "success",
      runCount,
      lastSeenCommentId: nextLastSeenCommentId(previous, feedbackComments, botCommentId),
    });

    console.log(`  ✓ Pushed ${activeBranch}`);

    return {
      result: {
        issueNumber: issue.number,
        status: "success",
        branch: activeBranch,
        trigger,
      },
      state: nextState,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);

    let botCommentId: number | undefined;
    if (config.output.comment_on_issue) {
      botCommentId = await commentOnIssue(
        octokit,
        config,
        issue.number,
        buildErrorComment({
          issueNumber: issue.number,
          error: message,
          runCount,
        })
      );
    }

    if (branchMode !== "resumed") {
      await returnToDefaultBranch(gitCtx);
    }

    const nextState = markIssueProcessed(projectRoot, state, {
      number: issue.number,
      branch: activeBranch,
      processedAt: new Date().toISOString(),
      status: "error",
      error: message,
      runCount,
      lastSeenCommentId: nextLastSeenCommentId(previous, feedbackComments, botCommentId),
    });

    return {
      result: {
        issueNumber: issue.number,
        status: "error",
        branch: activeBranch,
        error: message,
        trigger,
      },
      state: nextState,
    };
  }
}
