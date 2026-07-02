import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { GITIGNORE_ENTRIES } from "./paths.js";

const MARKER = "# loopmaster";

export function ensureGitignoreEntries(projectRoot: string): string[] {
  const gitignorePath = join(projectRoot, ".gitignore");
  const added: string[] = [];

  let existing = "";
  if (existsSync(gitignorePath)) {
    existing = readFileSync(gitignorePath, "utf8");
  }

  const missing = GITIGNORE_ENTRIES.filter((entry) => !existing.includes(entry));
  if (missing.length === 0) {
    return added;
  }

  const block = [
    "",
    MARKER,
    ...missing,
    "",
  ].join("\n");

  appendFileSync(gitignorePath, block, "utf8");
  return missing;
}
