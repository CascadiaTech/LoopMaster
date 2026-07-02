import { continueAsNew, ParentClosePolicy, proxyActivities, sleep, startChild } from "@temporalio/workflow";
import type * as activities from "../activities/index.js";
import { SHORT_ACTIVITY_TIMEOUT } from "../shared/constants.js";
import type { IssueWatcherInput } from "../shared/types.js";
import { issueFixWorkflow } from "./issue-fix.js";

const { listPendingIssues } = proxyActivities<typeof activities>({
  startToCloseTimeout: SHORT_ACTIVITY_TIMEOUT,
});

/**
 * Long-running watcher that replaces `cursor-event-receiver watch`.
 * Polls for new issues and starts a child workflow per issue.
 *
 * Uses continueAsNew every 100 polls to keep history bounded.
 */
export async function issueWatcherWorkflow(
  input: IssueWatcherInput & { pollCount?: number }
): Promise<void> {
  const pollInterval = input.pollInterval ?? ("60s" as const);
  const pollCount = input.pollCount ?? 0;

  const pending = await listPendingIssues({ projectRoot: input.projectRoot });

  for (const issueNumber of pending) {
    await startChild(issueFixWorkflow, {
      workflowId: `issue-fix-${issueNumber}`,
      args: [{ projectRoot: input.projectRoot, issueNumber }],
      parentClosePolicy: ParentClosePolicy.PARENT_CLOSE_POLICY_ABANDON,
    });
  }

  await sleep(pollInterval);

  if (pollCount >= 100) {
    await continueAsNew<typeof issueWatcherWorkflow>({
      ...input,
      pollCount: 0,
    });
    return;
  }

  await continueAsNew<typeof issueWatcherWorkflow>({
    ...input,
    pollCount: pollCount + 1,
  });
}
