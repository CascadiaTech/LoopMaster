import type { Octokit } from "@octokit/rest";
import type { ReceiverConfig } from "../config.js";
import { withBotMarker } from "./issue-comments.js";

export async function commentOnIssue(
  octokit: Octokit,
  config: ReceiverConfig,
  issueNumber: number,
  body: string
): Promise<number> {
  const { data } = await octokit.rest.issues.createComment({
    owner: config.github.owner,
    repo: config.github.repo,
    issue_number: issueNumber,
    body: withBotMarker(body),
  });

  return data.id;
}

function truncate(text: string, maxLength = 1200): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLength) {
    return trimmed;
  }
  return `${trimmed.slice(0, maxLength)}\n\n…`;
}

export function buildSuccessComment(params: {
  branch: string;
  issueNumber: number;
  testingInstructions: string;
  summary?: string;
  runCount?: number;
}): string {
  const attempt =
    params.runCount && params.runCount > 1 ? ` (attempt ${params.runCount})` : "";

  const sections = [
    `## Auto-fix branch pushed${attempt}`,
    "",
    `Branch \`${params.branch}\` has been pushed for issue #${params.issueNumber}.`,
  ];

  if (params.summary) {
    sections.push("", "### What the agent did", truncate(params.summary));
  }

  sections.push(
    "",
    "### Testing instructions",
    params.testingInstructions,
    "",
    "Reply on this issue with test results or what still fails — LoopMaster will pick up your comment and continue on the same branch.",
    "",
    "```bash",
    "git fetch origin",
    `git checkout ${params.branch}`,
    "# run your usual test commands",
    "```"
  );

  return sections.join("\n");
}

export function buildNoChangesComment(params: {
  issueNumber: number;
  summary?: string;
  runCount?: number;
  reason?: string;
}): string {
  const attempt =
    params.runCount && params.runCount > 1 ? ` (attempt ${params.runCount})` : "";

  const sections = [
    `## Auto-fix attempt — no changes${attempt}`,
    "",
    params.reason ??
      `Cursor agent ran for issue #${params.issueNumber} but did not produce file changes.`,
  ];

  if (params.summary) {
    sections.push("", "### Agent notes", truncate(params.summary));
  }

  sections.push(
    "",
    "Comment on this issue with what failed or what to try next — LoopMaster will resume on the fix branch."
  );

  return sections.join("\n");
}

export function buildFeedbackRejectedComment(params: {
  issueNumber: number;
  reason: string;
  summary?: string;
  runCount?: number;
}): string {
  const attempt =
    params.runCount && params.runCount > 1 ? ` (attempt ${params.runCount})` : "";

  const sections = [
    `## Feedback not addressed${attempt}`,
    "",
    `The agent did not properly respond to tester feedback on issue #${params.issueNumber}.`,
    "",
    params.reason,
    "",
    "No branch update was pushed. Comment again with specifics (what you saw, which screen, screenshots, errors) and LoopMaster will retry.",
  ];

  if (params.summary) {
    sections.push("", "### What the agent said (rejected)", truncate(params.summary));
  }

  return sections.join("\n");
}

export function buildErrorComment(params: {
  issueNumber: number;
  error: string;
  summary?: string;
  runCount?: number;
}): string {
  const attempt =
    params.runCount && params.runCount > 1 ? ` (attempt ${params.runCount})` : "";

  const sections = [
    `## Auto-fix attempt failed${attempt}`,
    "",
    `Cursor agent failed for issue #${params.issueNumber}.`,
    "",
    "```",
    params.error,
    "```",
  ];

  if (params.summary) {
    sections.push("", "### Agent output before failure", truncate(params.summary));
  }

  sections.push(
    "",
    "Comment on this issue with what you observed — LoopMaster will resume on the fix branch and try again."
  );

  return sections.join("\n");
}
