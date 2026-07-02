import { Agent, CursorAgentError } from "@cursor/sdk";
import type { ReceiverConfig } from "../config.js";
import type { GitHubIssue } from "../github/issues.js";
import {
  buildAgentPrompt,
  extractTestingInstructions,
  type FixIssueContext,
  type FixRunMode,
} from "./build-prompt.js";

export interface FixResult {
  status: "success" | "no_changes" | "error";
  runId?: string;
  agentId?: string;
  summary?: string;
  testingInstructions: string;
  error?: string;
}

export type { FixIssueContext, FixRunMode };

export async function runFixAgent(
  config: ReceiverConfig,
  projectRoot: string,
  issue: GitHubIssue,
  context: FixIssueContext = {}
): Promise<FixResult> {
  const prompt = buildAgentPrompt(config, projectRoot, issue, context);

  try {
    const result = await Agent.prompt(prompt, {
      apiKey: config.cursor.api_key,
      model: { id: config.cursor.model },
      local: {
        cwd: projectRoot,
        settingSources: [],
      },
    });

    const testingInstructions = extractTestingInstructions(result.result);

    if (result.status === "error") {
      return {
        status: "error",
        runId: result.id,
        testingInstructions,
        summary: result.result,
        error: result.result ?? "Agent run failed",
      };
    }

    return {
      status: "success",
      runId: result.id,
      summary: result.result,
      testingInstructions,
    };
  } catch (err) {
    if (err instanceof CursorAgentError) {
      return {
        status: "error",
        testingInstructions: "Agent failed before producing changes.",
        error: err.message,
      };
    }
    throw err;
  }
}
