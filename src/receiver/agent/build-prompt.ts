import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import type { ReceiverConfig } from "../config.js";
import { formatFeedbackForPrompt, type IssueComment } from "../github/issue-comments.js";
import type { GitHubIssue } from "../github/issues.js";
import { FEEDBACK_ADDRESSED_MARKER } from "./response-check.js";
import {
  DEFAULT_FEEDBACK_PROMPT,
  DEFAULT_FEEDBACK_REQUIREMENTS,
  DEFAULT_INITIAL_PROMPT,
  DEFAULT_PREAMBLE,
  DEFAULT_REQUIREMENTS,
  TESTING_MARKER,
} from "./prompts.js";

export type FixRunMode = "initial" | "feedback";

export interface FixIssueContext {
  mode?: FixRunMode;
  feedbackComments?: IssueComment[];
  previousSummary?: string;
}

function readOptionalPromptFile(projectRoot: string, filePath: string | undefined): string {
  if (!filePath?.trim()) {
    return "";
  }

  const resolved = isAbsolute(filePath) ? filePath : join(projectRoot, filePath);
  if (!existsSync(resolved)) {
    return "";
  }

  return readFileSync(resolved, "utf8").trim();
}

function modeInstructions(config: ReceiverConfig, mode: FixRunMode): string {
  if (mode === "feedback") {
    return config.prompt.feedback.trim() || DEFAULT_FEEDBACK_PROMPT;
  }
  return config.prompt.initial.trim() || DEFAULT_INITIAL_PROMPT;
}

function modeRequirements(mode: FixRunMode): string {
  if (mode === "feedback") {
    return DEFAULT_FEEDBACK_REQUIREMENTS;
  }
  return DEFAULT_REQUIREMENTS;
}

function buildPreamble(config: ReceiverConfig, projectRoot: string): string {
  const preambleParts = [
    config.prompt.preamble.trim() || DEFAULT_PREAMBLE,
    readOptionalPromptFile(projectRoot, config.prompt.preamble_file || undefined),
  ].filter(Boolean);

  return preambleParts.join("\n\n");
}

function buildInitialPromptBody(
  config: ReceiverConfig,
  projectRoot: string,
  issue: GitHubIssue,
  context: FixIssueContext
): string {
  const labels = issue.labels.length ? `\nLabels: ${issue.labels.join(", ")}` : "";

  const sections = [
    buildPreamble(config, projectRoot),
    "",
    "---",
    "",
    modeInstructions(config, "initial"),
    "",
    `Fix GitHub issue #${issue.number} in this repository.`,
    "",
    `Title: ${issue.title}`,
    `URL: ${issue.html_url}${labels}`,
    "",
    "Issue body:",
    issue.body?.trim() || "(no description provided)",
  ];

  if (context.previousSummary) {
    sections.push("", "Previous agent attempt summary (may be wrong):", context.previousSummary.trim());
  }

  sections.push(
    "",
    "Requirements:",
    modeRequirements("initial"),
    "",
    "When you are done, end your final message with a block like:",
    "",
    TESTING_MARKER,
    "1. Step one to verify the fix",
    "2. Step two"
  );

  return sections.join("\n");
}

function buildFeedbackPromptBody(
  config: ReceiverConfig,
  projectRoot: string,
  issue: GitHubIssue,
  context: FixIssueContext
): string {
  const feedback = formatFeedbackForPrompt(context.feedbackComments ?? []);

  const sections = [
    buildPreamble(config, projectRoot),
    "",
    "---",
    "",
    modeInstructions(config, "feedback"),
    "",
    "========================================",
    "TESTER COMMENT (this is your ONLY task):",
    "========================================",
    "",
    feedback || "(no feedback text found — investigate the issue again from scratch)",
    "",
    "========================================",
    "END OF TESTER COMMENT",
    "========================================",
    "",
    `Issue reference: #${issue.number} — ${issue.title}`,
    "",
    "Requirements:",
    modeRequirements("feedback"),
    "",
    "Your final message MUST begin with:",
    "",
    FEEDBACK_ADDRESSED_MARKER,
    "- [feedback point]: [what you changed in code]",
    "",
    "Then include:",
    "",
    TESTING_MARKER,
    "1. Step one to verify the fix",
    "2. Step two",
  ];

  return sections.join("\n");
}

export function buildAgentPrompt(
  config: ReceiverConfig,
  projectRoot: string,
  issue: GitHubIssue,
  context: FixIssueContext = {}
): string {
  const mode: FixRunMode = context.mode ?? (context.feedbackComments?.length ? "feedback" : "initial");

  if (mode === "feedback") {
    return buildFeedbackPromptBody(config, projectRoot, issue, context);
  }

  return buildInitialPromptBody(config, projectRoot, issue, context);
}

export function extractTestingInstructions(text: string | undefined): string {
  if (!text) {
    return "1. Check out the fix branch\n2. Run the project's test suite\n3. Manually verify the issue is resolved";
  }

  const markerIndex = text.lastIndexOf(TESTING_MARKER);
  if (markerIndex === -1) {
    return (
      text.trim() ||
      "1. Check out the fix branch\n2. Run the project's test suite\n3. Manually verify the issue is resolved"
    );
  }

  const extracted = text.slice(markerIndex + TESTING_MARKER.length).trim();
  return (
    extracted ||
    "1. Check out the fix branch\n2. Run the project's test suite\n3. Manually verify the issue is resolved"
  );
}
