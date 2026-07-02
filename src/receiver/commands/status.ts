import { loadConfig } from "../config.js";
import { loadState } from "../state.js";
import { resolveProjectRoot } from "../utils.js";

export async function runStatus(projectRootArg?: string): Promise<void> {
  const projectRoot = resolveProjectRoot(projectRootArg);
  const config = loadConfig(projectRoot);
  const state = loadState(projectRoot);

  console.log("\nLoopMaster status\n");
  console.log(`Project root: ${projectRoot}`);
  console.log(`Repository:   ${config.github.owner}/${config.github.repo}`);
  console.log(`Poll every:   ${config.poll.interval_seconds}s`);
  console.log(`Issue mode:   ${config.issues.mode}`);
  if (config.issues.mode === "labels") {
    console.log(`Labels:       ${config.issues.labels.join(", ") || "(none)"}`);
  }
  if (config.issues.mode === "numbers") {
    console.log(`Numbers:      ${config.issues.numbers.join(", ") || "(none)"}`);
  }
  console.log(`Last poll:    ${state.lastPollAt ?? "never"}`);
  console.log(`Feedback:     ${config.comments.scan_feedback ? "enabled" : "disabled"}`);
  if (config.comments.feedback_trigger) {
    console.log(`Trigger:      ${config.comments.feedback_trigger}`);
  }

  const processed = Object.values(state.processedIssues);
  console.log(`Processed:    ${processed.length} issue(s)\n`);

  if (processed.length === 0) {
    console.log("No issues processed yet.");
    return;
  }

  for (const entry of processed.sort((a, b) => a.number - b.number)) {
    const runs = entry.runCount ? ` runs=${entry.runCount}` : "";
    const comments = entry.lastSeenCommentId ? ` lastComment=${entry.lastSeenCommentId}` : "";
    console.log(
      `  #${entry.number}  ${entry.status.padEnd(11)}  ${entry.branch}  (${entry.processedAt})${runs}${comments}`
    );
    if (entry.error) {
      console.log(`           error: ${entry.error}`);
    }
  }
}
