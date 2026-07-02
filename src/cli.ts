#!/usr/bin/env node

import "./receiver/sdk/bootstrap.js";
import { Command } from "commander";
import { runInit } from "./receiver/commands/init.js";
import { runPrintPrompt } from "./receiver/commands/print-prompt.js";
import { runRunOnce } from "./receiver/commands/run-once.js";
import { runStatus } from "./receiver/commands/status.js";
import { runWatch } from "./receiver/commands/watch.js";
import { runTemporalClient } from "./temporal-client.js";

const program = new Command();

program
  .name("loopmaster")
  .description("Durable agent loops for GitHub issues — local receiver + Temporal orchestration")
  .version("0.1.0");

program
  .command("init")
  .description("Create .cursor/event-receiver.yaml for the current project")
  .option("--project-root <path>", "Project root directory", process.cwd())
  .action(async (options: { projectRoot: string }) => {
    await runInit(options.projectRoot);
  });

program
  .command("watch")
  .description("Poll GitHub for new issues and auto-fix them (local mode)")
  .option("--project-root <path>", "Project root directory", process.cwd())
  .action(async (options: { projectRoot: string }) => {
    await runWatch(options.projectRoot);
  });

program
  .command("run-once")
  .description("Process a single issue immediately (local mode)")
  .requiredOption("--issue <number>", "Issue number", (value) => Number(value))
  .option("--force", "Reprocess even if already handled", false)
  .option("--project-root <path>", "Project root directory", process.cwd())
  .action(async (options: { issue: number; force: boolean; projectRoot: string }) => {
    await runRunOnce(options);
  });

program
  .command("print-prompt")
  .description("Print the agent prompt that would be sent (for debugging)")
  .requiredOption("--issue <number>", "Issue number", (value) => Number(value))
  .option("--feedback", "Simulate a feedback rerun prompt", false)
  .option("--project-root <path>", "Project root directory", process.cwd())
  .action(async (options: { issue: number; feedback: boolean; projectRoot: string }) => {
    await runPrintPrompt(options);
  });

program
  .command("status")
  .description("Show config and processed issue state")
  .option("--project-root <path>", "Project root directory", process.cwd())
  .action(async (options: { projectRoot: string }) => {
    await runStatus(options.projectRoot);
  });

const temporal = program
  .command("temporal")
  .description("Temporal durable orchestration commands");

temporal
  .command("issue")
  .description("Start a durable issue-fix workflow")
  .argument("<projectRoot>", "Path to the target project")
  .argument("<issueNumber>", "GitHub issue number", (value) => Number(value))
  .option("--force", "Force reprocess", false)
  .action(async (projectRoot: string, issueNumber: number, options: { force: boolean }) => {
    await runTemporalClient("issue", [projectRoot, String(issueNumber), ...(options.force ? ["--force"] : [])]);
  });

temporal
  .command("goal")
  .description("Start a durable goal implementation loop")
  .argument("<projectRoot>", "Path to the target project")
  .argument("<goal...>", "Implementation goal text")
  .action(async (projectRoot: string, goalParts: string[]) => {
    await runTemporalClient("goal", [projectRoot, goalParts.join(" ")]);
  });

temporal
  .command("watch")
  .description("Start a durable issue watcher workflow")
  .argument("<projectRoot>", "Path to the target project")
  .action(async (projectRoot: string) => {
    await runTemporalClient("watch", [projectRoot]);
  });

program.parseAsync(process.argv).catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(message);
  process.exit(1);
});
