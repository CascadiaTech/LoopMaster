import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { parse, stringify } from "yaml";
import { z } from "zod";
import { configPath } from "./paths.js";

const IssueModeSchema = z.enum(["all", "labels", "numbers"]);

const ConfigSchema = z.object({
  github: z.object({
    owner: z.string().min(1),
    repo: z.string().min(1),
    pat: z.string().min(1),
  }),
  poll: z.object({
    interval_seconds: z.number().int().positive().default(60),
  }),
  issues: z.object({
    mode: IssueModeSchema.default("all"),
    labels: z.array(z.string()).default([]),
    numbers: z.array(z.number().int().positive()).default([]),
  }),
  cursor: z.object({
    api_key: z.string().min(1),
    model: z.string().min(1).default("composer-2.5"),
  }),
  output: z.object({
    comment_on_issue: z.boolean().default(true),
  }),
  comments: z
    .object({
      scan_feedback: z.boolean().default(true),
      feedback_trigger: z.string().default(""),
    })
    .default({ scan_feedback: true, feedback_trigger: "" }),
  prompt: z
    .object({
      preamble: z.string().default(""),
      preamble_file: z.string().default(""),
      initial: z.string().default(""),
      feedback: z.string().default(""),
    })
    .default({ preamble: "", preamble_file: "", initial: "", feedback: "" }),
  git: z.object({
    branch_prefix: z.string().default("fix/issue-"),
    never_push: z.array(z.string()).default(["main", "master"]),
  }),
});

export type ReceiverConfig = z.infer<typeof ConfigSchema>;

function expandEnv(value: string): string {
  return value.replace(/\$\{([^}]+)\}/g, (_, name: string) => {
    const envValue = process.env[name.trim()];
    if (!envValue) {
      throw new Error(`Environment variable ${name.trim()} is not set (referenced in config)`);
    }
    return envValue;
  });
}

function expandEnvDeep<T>(input: T): T {
  if (typeof input === "string") {
    return expandEnv(input) as T;
  }
  if (Array.isArray(input)) {
    return input.map((item) => expandEnvDeep(item)) as T;
  }
  if (input !== null && typeof input === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      result[key] = expandEnvDeep(value);
    }
    return result as T;
  }
  return input;
}

export function loadConfig(projectRoot: string): ReceiverConfig {
  const path = configPath(projectRoot);
  if (!existsSync(path)) {
    throw new Error(
      `Config not found at ${path}. Run "loopmaster init" in this project first.`
    );
  }

  const raw = parse(readFileSync(path, "utf8")) as unknown;
  const expanded = expandEnvDeep(raw);
  return ConfigSchema.parse(expanded);
}

export function saveConfig(projectRoot: string, config: ReceiverConfig): void {
  const path = configPath(projectRoot);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, stringify(config, { lineWidth: 0 }), "utf8");
}

export function configExists(projectRoot: string): boolean {
  return existsSync(configPath(projectRoot));
}

export { ConfigSchema, IssueModeSchema };
