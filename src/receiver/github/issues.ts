import type { Octokit } from "@octokit/rest";
import type { ReceiverConfig } from "../config.js";

export interface GitHubIssue {
  number: number;
  title: string;
  body: string | null;
  html_url: string;
  labels: string[];
}

function mapIssue(issue: {
  number: number;
  title: string;
  body?: string | null;
  html_url: string;
  labels?: Array<string | { name?: string }>;
}): GitHubIssue {
  return {
    number: issue.number,
    title: issue.title,
    body: issue.body ?? null,
    html_url: issue.html_url,
    labels: (issue.labels ?? [])
      .map((label) => (typeof label === "string" ? label : label.name ?? ""))
      .filter(Boolean),
  };
}

export async function fetchOpenIssues(
  octokit: Octokit,
  config: ReceiverConfig
): Promise<GitHubIssue[]> {
  const issues = await octokit.paginate(octokit.rest.issues.listForRepo, {
    owner: config.github.owner,
    repo: config.github.repo,
    state: "open",
    per_page: 100,
  });

  const filtered = issues
    .filter((issue) => !issue.pull_request)
    .map(mapIssue);

  switch (config.issues.mode) {
    case "all":
      return filtered;
    case "labels": {
      const wanted = new Set(config.issues.labels);
      return filtered.filter((issue) => issue.labels.some((label) => wanted.has(label)));
    }
    case "numbers": {
      const wanted = new Set(config.issues.numbers);
      return filtered.filter((issue) => wanted.has(issue.number));
    }
    default:
      return filtered;
  }
}

export async function fetchIssueByNumber(
  octokit: Octokit,
  config: ReceiverConfig,
  issueNumber: number
): Promise<GitHubIssue> {
  const { data } = await octokit.rest.issues.get({
    owner: config.github.owner,
    repo: config.github.repo,
    issue_number: issueNumber,
  });

  if (data.pull_request) {
    throw new Error(`#${issueNumber} is a pull request, not an issue`);
  }

  return mapIssue(data);
}
