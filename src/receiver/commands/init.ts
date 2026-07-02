import { existsSync } from "node:fs";
import { join } from "node:path";
import { configExists, saveConfig, type ReceiverConfig } from "../config.js";
import { ensureGitignoreEntries } from "../gitignore.js";
import { ensurePromptTemplate, PROMPT_TEMPLATE_FILENAME } from "../prompt-template.js";
import { CURSOR_DIR } from "../paths.js";
import { detectGitHubRepo, prompt, resolveProjectRoot } from "../utils.js";

async function askWithDefault(question: string, defaultValue: string): Promise<string> {
  const answer = await prompt(`${question} [${defaultValue}]: `);
  return answer || defaultValue;
}

export async function runInit(projectRootArg?: string): Promise<void> {
  const projectRoot = resolveProjectRoot(projectRootArg);

  if (configExists(projectRoot)) {
    const overwrite = await prompt(
      `.cursor/event-receiver.yaml already exists. Overwrite? (y/N): `
    );
    if (overwrite.toLowerCase() !== "y") {
      console.log("Init cancelled.");
      return;
    }
  }

  const detected = detectGitHubRepo(projectRoot);
  const defaultOwner = detected?.owner ?? "";
  const defaultRepo = detected?.repo ?? "cryptic-desktop";

  console.log(`\nSetting up LoopMaster for: ${projectRoot}\n`);

  const owner = await askWithDefault("GitHub owner", defaultOwner);
  const repo = await askWithDefault("GitHub repo", defaultRepo);

  console.log("\nWhich issues should this project watch?");
  console.log("  1) All open issues");
  console.log("  2) Issues with specific label(s)");
  console.log("  3) Specific issue numbers");
  const modeChoice = await prompt("Choose [1]: ");

  let mode: ReceiverConfig["issues"]["mode"] = "all";
  let labels: string[] = [];
  let numbers: number[] = [];

  if (modeChoice === "2") {
    mode = "labels";
    const labelInput = await prompt("Label(s), comma-separated: ");
    labels = labelInput
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
  } else if (modeChoice === "3") {
    mode = "numbers";
    const numberInput = await prompt("Issue numbers, comma-separated (e.g. 12,45): ");
    numbers = numberInput
      .split(",")
      .map((value) => Number(value.trim()))
      .filter((value) => Number.isInteger(value) && value > 0);
  }

  const githubPatEnv = await askWithDefault("GitHub PAT env var name", "GITHUB_PAT");
  const cursorKeyEnv = await askWithDefault("Cursor API key env var name", "CURSOR_API_KEY");
  const interval = await askWithDefault("Poll interval (seconds)", "60");

  const config: ReceiverConfig = {
    github: {
      owner,
      repo,
      pat: `\${${githubPatEnv}}`,
    },
    poll: {
      interval_seconds: Number(interval) || 60,
    },
    issues: {
      mode,
      labels,
      numbers,
    },
    cursor: {
      api_key: `\${${cursorKeyEnv}}`,
      model: "composer-2.5",
    },
    output: {
      comment_on_issue: true,
    },
    comments: {
      scan_feedback: true,
      feedback_trigger: "",
    },
    prompt: {
      preamble: "",
      preamble_file: ".cursor/event-receiver-prompt.md",
      initial: "",
      feedback: "",
    },
    git: {
      branch_prefix: "fix/issue-",
      never_push: ["main", "master"],
    },
  };

  saveConfig(projectRoot, config);

  const addedGitignore = ensureGitignoreEntries(projectRoot);
  const promptTemplate = ensurePromptTemplate(projectRoot);

  const cursorDir = join(projectRoot, CURSOR_DIR);
  if (!existsSync(cursorDir)) {
    console.log(`Created ${CURSOR_DIR}/`);
  }

  console.log("\n✓ Wrote .cursor/event-receiver.yaml");
  if (promptTemplate.created) {
    console.log(`✓ Wrote .cursor/${PROMPT_TEMPLATE_FILENAME} (edit for project-specific agent instructions)`);
  }
  if (addedGitignore.length > 0) {
    console.log(`✓ Added to .gitignore: ${addedGitignore.join(", ")}`);
  }
  console.log("\nNext steps:");
  console.log(`  1. export ${githubPatEnv}=ghp_...`);
  console.log(`  2. export ${cursorKeyEnv}=cursor_...`);
  console.log(`  3. cd ${projectRoot}`);
  console.log("  4. loopmaster run-once --issue <number>   # test one issue");
  console.log("  5. loopmaster watch                       # start polling (local)");
  console.log("  6. loopmaster temporal issue <path> <n>   # durable Temporal workflow");
}
