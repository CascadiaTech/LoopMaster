import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { statePath } from "./paths.js";

export interface ProcessedIssue {
  number: number;
  branch: string;
  processedAt: string;
  agentRunId?: string;
  status: "success" | "no_changes" | "error";
  error?: string;
  lastSeenCommentId?: number;
  runCount?: number;
}

export interface ReceiverState {
  lastPollAt: string | null;
  processedIssues: Record<string, ProcessedIssue>;
}

function emptyState(): ReceiverState {
  return {
    lastPollAt: null,
    processedIssues: {},
  };
}

export function loadState(projectRoot: string): ReceiverState {
  const path = statePath(projectRoot);
  if (!existsSync(path)) {
    return emptyState();
  }

  try {
    return JSON.parse(readFileSync(path, "utf8")) as ReceiverState;
  } catch {
    return emptyState();
  }
}

export function saveState(projectRoot: string, state: ReceiverState): void {
  const path = statePath(projectRoot);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(state, null, 2), "utf8");
}

export function getProcessedIssue(
  state: ReceiverState,
  issueNumber: number
): ProcessedIssue | undefined {
  return state.processedIssues[String(issueNumber)];
}

export function isIssueProcessed(state: ReceiverState, issueNumber: number): boolean {
  return String(issueNumber) in state.processedIssues;
}

export function markIssueProcessed(
  projectRoot: string,
  state: ReceiverState,
  entry: ProcessedIssue
): ReceiverState {
  const key = String(entry.number);
  const previous = state.processedIssues[key];
  const next: ReceiverState = {
    ...state,
    processedIssues: {
      ...state.processedIssues,
      [key]: {
        ...previous,
        ...entry,
      },
    },
  };
  saveState(projectRoot, next);
  return next;
}
