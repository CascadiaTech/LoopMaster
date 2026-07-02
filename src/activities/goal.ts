import { heartbeat } from "@temporalio/activity";
import { runFixAgent } from "../receiver/agent/fix-issue.js";
import { loadConfig } from "../receiver/config.js";
import type { GitHubIssue } from "../receiver/github/issues.js";

export async function runGoalAgent(input: {
  projectRoot: string;
  goal: string;
  iteration: number;
  previousFailures?: string;
}): Promise<{ summary: string; runId?: string }> {
  heartbeat({ step: "goal-agent-start", iteration: input.iteration });

  const config = loadConfig(input.projectRoot);

  const promptContext = input.previousFailures
    ? `\n\nPrevious attempt failed verification:\n${input.previousFailures}\n\nFix the issues and try again.`
    : "";

  const issue: GitHubIssue = {
    number: 0,
    title: `Goal (iteration ${input.iteration})`,
    body: `${input.goal}${promptContext}`,
    html_url: "",
    labels: [],
  };

  const result = await runFixAgent(config, input.projectRoot, issue, {
    mode: input.iteration === 1 ? "initial" : "feedback",
  });

  heartbeat({ step: "goal-agent-complete", status: result.status });

  return {
    summary: result.summary ?? result.error ?? "No summary",
    runId: result.runId,
  };
}

export async function verifyGoalProgress(input: {
  projectRoot: string;
  goal: string;
}): Promise<{ passed: boolean; verificationOutput: string }> {
  heartbeat({ step: "verify-start" });

  const output =
    `[scaffold] Verification stub for goal: "${input.goal}"\n` +
    `Project: ${input.projectRoot}\n` +
    `Replace verifyGoalProgress with real checks (lint, tests, etc.).`;

  heartbeat({ step: "verify-complete", passed: true });

  return { passed: true, verificationOutput: output };
}
