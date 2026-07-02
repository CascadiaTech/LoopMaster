import { loadConfig } from "../config.js";
import { watch } from "../watcher.js";
import { resolveProjectRoot } from "../utils.js";

export async function runWatch(projectRootArg?: string): Promise<void> {
  const projectRoot = resolveProjectRoot(projectRootArg);
  const config = loadConfig(projectRoot);
  await watch(projectRoot, config);
}
