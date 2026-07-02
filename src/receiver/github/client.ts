import { Octokit } from "@octokit/rest";
import type { ReceiverConfig } from "../config.js";

export function createOctokit(config: ReceiverConfig): Octokit {
  return new Octokit({ auth: config.github.pat });
}

export function repoSlug(config: ReceiverConfig): string {
  return `${config.github.owner}/${config.github.repo}`;
}
