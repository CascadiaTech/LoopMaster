import { join } from "node:path";

export const CURSOR_DIR = ".cursor";
export const CONFIG_FILENAME = "event-receiver.yaml";
export const STATE_FILENAME = "event-receiver-state.json";
export const RECEIVER_FILE_PREFIX = "event-receiver";

export function isReceiverArtifact(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, "/");
  if (!normalized.includes(`/${CURSOR_DIR}/`) && !normalized.startsWith(`${CURSOR_DIR}/`)) {
    return false;
  }

  const fileName = normalized.split("/").pop() ?? "";
  return fileName.startsWith(RECEIVER_FILE_PREFIX);
}

export function receiverGitExcludePathspecs(): string[] {
  return [`:!.cursor/${RECEIVER_FILE_PREFIX}*`];
}

export function configPath(projectRoot: string): string {
  return join(projectRoot, CURSOR_DIR, CONFIG_FILENAME);
}

export function statePath(projectRoot: string): string {
  return join(projectRoot, CURSOR_DIR, STATE_FILENAME);
}

export const GITIGNORE_ENTRIES = [
  ".cursor/event-receiver-state.json",
  ".cursor/event-receiver.yaml",
] as const;
