import { existsSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { CURSOR_DIR } from "./paths.js";

export const PROMPT_TEMPLATE_FILENAME = "event-receiver-prompt.md";

export function promptTemplatePath(projectRoot: string): string {
  return join(projectRoot, CURSOR_DIR, PROMPT_TEMPLATE_FILENAME);
}

export function defaultPromptTemplate(): string {
  return [
    "# loopmaster project prompt",
    "",
    "Edit this file — it is prepended to every agent run for this repo.",
    "",
    "## Project context",
    "- Stack: (e.g. Electron + React + TypeScript)",
    "- Test command: (e.g. npm test / npm run dev)",
    "- Key directories: (e.g. src/renderer, src/main)",
    "",
    "## Fix style",
    "- Prefer minimal, focused diffs",
    "- Match existing code conventions",
    "- Do not refactor unrelated code",
    "",
    "## Feedback reruns",
    "When a teammate comments that a fix failed, treat their report as ground truth.",
    "Investigate, change code, and push an improved fix — do not defend the previous attempt.",
    "",
  ].join("\n");
}

export function ensurePromptTemplate(projectRoot: string): { path: string; created: boolean } {
  const path = promptTemplatePath(projectRoot);
  if (existsSync(path)) {
    return { path, created: false };
  }

  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, defaultPromptTemplate(), "utf8");
  return { path, created: true };
}
