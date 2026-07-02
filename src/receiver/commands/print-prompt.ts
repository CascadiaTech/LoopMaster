import { loadConfig } from "../config.js";
import { buildAgentPrompt } from "../agent/build-prompt.js";
import { createOctokit } from "../github/client.js";
import { fetchIssueByNumber } from "../github/issues.js";
import { resolveProjectRoot } from "../utils.js";

export async function runPrintPrompt(options: {
  issue: number;
  feedback?: boolean;
  projectRoot?: string;
}): Promise<void> {
  const projectRoot = resolveProjectRoot(options.projectRoot);
  const config = loadConfig(projectRoot);
  const octokit = createOctokit(config);
  const issue = await fetchIssueByNumber(octokit, config, options.issue);

  const prompt = buildAgentPrompt(config, projectRoot, issue, {
    mode: options.feedback ? "feedback" : "initial",
    feedbackComments: options.feedback
      ? [
          {
            id: 0,
            body: "Example teammate feedback: the fix did not work when I tested it.",
            user: "teammate",
            createdAt: new Date().toISOString(),
            htmlUrl: issue.html_url,
          },
        ]
      : [],
  });

  console.log(prompt);
}
