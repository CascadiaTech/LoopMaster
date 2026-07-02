import {
  condition,
  defineSignal,
  proxyActivities,
  setHandler,
  sleep,
} from "@temporalio/workflow";
import type * as activities from "../activities/index.js";
import {
  AGENT_ACTIVITY_TIMEOUT,
  FEEDBACK_POLL_INTERVAL,
  MAX_FEEDBACK_ITERATIONS,
  SHORT_ACTIVITY_TIMEOUT,
} from "../shared/constants.js";
import type { FixAttemptResult, IssueFixInput } from "../shared/types.js";

const { runFixAttempt, pollIssueFeedback, runFeedbackFixAttempt } = proxyActivities<
  typeof activities
>({
  startToCloseTimeout: AGENT_ACTIVITY_TIMEOUT,
  heartbeatTimeout: "2 minutes",
  retry: {
    maximumAttempts: 2,
  },
});

const shortActivities = proxyActivities<typeof activities>({
  startToCloseTimeout: SHORT_ACTIVITY_TIMEOUT,
});

export const stopIssueFixSignal = defineSignal("stopIssueFix");
export const forceRerunSignal = defineSignal("forceRerun");

/**
 * Durable issue fix loop:
 * 1. Run initial Cursor agent fix
 * 2. Poll GitHub for human feedback (or accept signals)
 * 3. Re-run agent on feedback until stopped or max iterations
 */
export async function issueFixWorkflow(input: IssueFixInput): Promise<FixAttemptResult[]> {
  let shouldStop = false;
  let forceRerun = input.force ?? false;

  setHandler(stopIssueFixSignal, () => {
    shouldStop = true;
  });

  setHandler(forceRerunSignal, () => {
    forceRerun = true;
  });

  const results: FixAttemptResult[] = [];

  const initial = await runFixAttempt({
    ...input,
    trigger: forceRerun ? "force" : "new",
  });
  results.push(initial);
  forceRerun = false;

  if (initial.status === "error" || initial.status === "skipped") {
    return results;
  }

  for (let iteration = 0; iteration < MAX_FEEDBACK_ITERATIONS; iteration++) {
    if (shouldStop) {
      break;
    }

    await sleep(FEEDBACK_POLL_INTERVAL);

    if (shouldStop) {
      break;
    }

    const poll = await shortActivities.pollIssueFeedback({
      projectRoot: input.projectRoot,
      issueNumber: input.issueNumber,
    });

    if (!poll.hasFeedback && !forceRerun) {
      continue;
    }

    if (!poll.hasFeedback && forceRerun) {
      const rerun = await runFixAttempt({ ...input, force: true, trigger: "force" });
      results.push(rerun);
      forceRerun = false;
      if (rerun.status === "error") {
        break;
      }
      continue;
    }

    const feedbackResult = await runFeedbackFixAttempt(input);
    results.push(feedbackResult);
    forceRerun = false;

    if (feedbackResult.status === "error") {
      break;
    }
  }

  return results;
}

/**
 * Wait until feedback arrives, then process once.
 * Useful for webhook-driven triggers: start workflow, signal when comment posted.
 */
export async function issueFixOnSignalWorkflow(input: IssueFixInput): Promise<FixAttemptResult[]> {
  let shouldStop = false;
  let feedbackReady = false;

  setHandler(stopIssueFixSignal, () => {
    shouldStop = true;
  });

  setHandler(forceRerunSignal, () => {
    feedbackReady = true;
  });

  const results: FixAttemptResult[] = [];

  const initial = await runFixAttempt({ ...input, trigger: "new" });
  results.push(initial);

  if (initial.status === "error") {
    return results;
  }

  await condition(() => feedbackReady || shouldStop);

  if (shouldStop) {
    return results;
  }

  const feedbackResult = await runFeedbackFixAttempt(input);
  results.push(feedbackResult);

  return results;
}
