import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

export function resolveProjectRoot(cwd: string = process.cwd()): string {
  return cwd;
}

export function detectGitHubRepo(projectRoot: string): { owner: string; repo: string } | null {
  if (!existsSync(`${projectRoot}/.git`)) {
    return null;
  }

  try {
    const remote = execFileSync("git", ["remote", "get-url", "origin"], {
      cwd: projectRoot,
      encoding: "utf8",
    }).trim();

    const sshMatch = remote.match(/git@github\.com:(.+?)\/(.+?)(?:\.git)?$/);
    if (sshMatch) {
      return { owner: sshMatch[1], repo: sshMatch[2] };
    }

    const httpsMatch = remote.match(/github\.com\/(.+?)\/(.+?)(?:\.git)?$/);
    if (httpsMatch) {
      return { owner: httpsMatch[1], repo: httpsMatch[2] };
    }
  } catch {
    return null;
  }

  return null;
}

export function prompt(question: string): Promise<string> {
  return new Promise((resolve) => {
    process.stdout.write(question);
    process.stdin.setEncoding("utf8");
    process.stdin.once("data", (data) => {
      resolve(String(data).trim());
    });
  });
}
