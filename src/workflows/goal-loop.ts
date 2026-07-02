import { proxyActivities } from "@temporalio/workflow";
import type * as activities from "../activities/index.js";
import { AGENT_ACTIVITY_TIMEOUT, SHORT_ACTIVITY_TIMEOUT } from "../shared/constants.js";
import type { GoalLoopInput, GoalLoopResult } from "../shared/types.js";

const { runGoalAgent } = proxyActivities<typeof activities>({
  startToCloseTimeout: AGENT_ACTIVITY_TIMEOUT,
  heartbeatTimeout: "2 minutes",
});

const { verifyGoalProgress } = proxyActivities<typeof activities>({
  startToCloseTimeout: SHORT_ACTIVITY_TIMEOUT,
});

/**
 * Agentic implementation loop:
 * goal → Cursor agent → verify → repeat until verification passes or max iterations.
 */
export async function goalLoopWorkflow(input: GoalLoopInput): Promise<GoalLoopResult> {
  const maxIterations = input.maxIterations ?? 5;
  let previousFailures: string | undefined;
  let lastSummary = "";

  for (let iteration = 1; iteration <= maxIterations; iteration++) {
    const agent = await runGoalAgent({
      projectRoot: input.projectRoot,
      goal: input.goal,
      iteration,
      previousFailures,
    });

    lastSummary = agent.summary;

    const verification = await verifyGoalProgress({
      projectRoot: input.projectRoot,
      goal: input.goal,
    });

    if (verification.passed) {
      return {
        goal: input.goal,
        iterations: iteration,
        completed: true,
        lastSummary,
      };
    }

    previousFailures = verification.verificationOutput;
  }

  return {
    goal: input.goal,
    iterations: maxIterations,
    completed: false,
    lastSummary,
  };
}
