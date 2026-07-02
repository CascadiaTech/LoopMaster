import { simpleGit, type SimpleGit, type StatusResult } from "simple-git";
import type { ReceiverConfig } from "../config.js";
import { isReceiverArtifact, receiverGitExcludePathspecs } from "../paths.js";

export interface GitContext {
  git: SimpleGit;
  defaultBranch: string;
}

export type PrepareBranchMode = "resumed" | "checked_out";

export interface PrepareBranchResult {
  mode: PrepareBranchMode;
  branch: string;
}

export async function openGit(projectRoot: string): Promise<GitContext> {
  const git = simpleGit(projectRoot);
  const isRepo = await git.checkIsRepo();
  if (!isRepo) {
    throw new Error(`${projectRoot} is not a git repository`);
  }

  const defaultBranch = await resolveDefaultBranch(git);
  return { git, defaultBranch };
}

async function resolveDefaultBranch(git: SimpleGit): Promise<string> {
  try {
    const remoteInfo = await git.remote(["show", "origin"]);
    const match = remoteInfo?.match(/HEAD branch:\s*(.+)/);
    if (match?.[1]) {
      return match[1].trim();
    }
  } catch {
    // fall through
  }

  const branches = await git.branch(["-a"]);
  if (branches.current) {
    return branches.current;
  }

  if (branches.all.includes("main")) return "main";
  if (branches.all.includes("master")) return "master";
  throw new Error("Could not determine default branch");
}

export function slugifyTitle(title: string, maxLength = 40): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "");
}

export function branchName(config: ReceiverConfig, issueNumber: number, title: string): string {
  const slug = slugifyTitle(title);
  const suffix = slug ? `-${slug}` : "";
  return `${config.git.branch_prefix}${issueNumber}${suffix}`;
}

export function isIssueFixBranch(
  name: string,
  config: ReceiverConfig,
  issueNumber: number
): boolean {
  const base = `${config.git.branch_prefix}${issueNumber}`;
  return name === base || name.startsWith(`${base}-`);
}

export function assertSafeBranch(config: ReceiverConfig, branch: string): void {
  const blocked = new Set(config.git.never_push.map((name) => name.toLowerCase()));
  if (blocked.has(branch.toLowerCase())) {
    throw new Error(`Refusing to use protected branch name: ${branch}`);
  }
}

function blockingStatusFiles(status: StatusResult) {
  return status.files.filter((file) => !isReceiverArtifact(file.path));
}

async function assertCleanForBranchSwitch(ctx: GitContext): Promise<void> {
  const status = await ctx.git.status();
  const blocking = blockingStatusFiles(status);
  if (blocking.length > 0) {
    const paths = blocking.map((file) => file.path).join(", ");
    throw new Error(
      `Working tree has uncommitted changes (${paths}). Commit or stash before running the receiver.`
    );
  }
}

function findExistingFixBranch(
  branches: string[],
  config: ReceiverConfig,
  issueNumber: number
): string | undefined {
  return branches.find((name) => isIssueFixBranch(name, config, issueNumber));
}

async function checkoutFixBranch(ctx: GitContext, branch: string): Promise<void> {
  const localBranches = await ctx.git.branchLocal();
  if (localBranches.all.includes(branch)) {
    await ctx.git.checkout(branch);
    return;
  }

  const remoteRef = `origin/${branch}`;
  const remoteBranches = await ctx.git.branch(["-r"]);
  if (remoteBranches.all.includes(remoteRef)) {
    await ctx.git.checkoutBranch(branch, remoteRef);
    return;
  }

  await ctx.git.checkoutLocalBranch(branch);
}

export async function prepareBranch(
  ctx: GitContext,
  config: ReceiverConfig,
  branch: string,
  issueNumber: number
): Promise<PrepareBranchResult> {
  assertSafeBranch(config, branch);

  const { current } = await ctx.git.branch();
  if (current && isIssueFixBranch(current, config, issueNumber)) {
    assertSafeBranch(config, current);
    console.log(`  Already on ${current}, continuing fix`);
    return { mode: "resumed", branch: current };
  }

  await assertCleanForBranchSwitch(ctx);

  const localBranches = await ctx.git.branchLocal();
  const existingFixBranch = findExistingFixBranch(localBranches.all, config, issueNumber);
  if (existingFixBranch) {
    await ctx.git.fetch("origin");
    await ctx.git.checkout(existingFixBranch);
    console.log(`  Resuming existing branch ${existingFixBranch}`);
    return { mode: "resumed", branch: existingFixBranch };
  }

  await ctx.git.fetch("origin");
  await ctx.git.checkout(ctx.defaultBranch);
  await ctx.git.pull("origin", ctx.defaultBranch);
  await checkoutFixBranch(ctx, branch);

  return { mode: "checked_out", branch };
}

export async function hasChanges(ctx: GitContext): Promise<boolean> {
  const status = await ctx.git.status();
  return blockingStatusFiles(status).length > 0;
}

export async function discardWorkingTreeChanges(ctx: GitContext): Promise<void> {
  const status = await ctx.git.status();
  const blocking = blockingStatusFiles(status);
  if (blocking.length === 0) {
    return;
  }

  for (const file of blocking) {
    await ctx.git.checkout(["--", file.path]);
  }
}

export async function commitAndPush(
  ctx: GitContext,
  config: ReceiverConfig,
  branch: string,
  issueNumber: number,
  title: string
): Promise<void> {
  assertSafeBranch(config, branch);

  await ctx.git.add([".", ...receiverGitExcludePathspecs()]);
  await ctx.git.commit(`fix: address issue #${issueNumber} — ${title}`, ["--no-verify"]);
  await ctx.git.push("origin", branch, ["--set-upstream"]);
}

export async function returnToDefaultBranch(ctx: GitContext): Promise<void> {
  try {
    await ctx.git.checkout(ctx.defaultBranch);
  } catch {
    // best effort cleanup
  }
}
