import { accessSync, constants, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { execFileSync } from "node:child_process";

const require = createRequire(import.meta.url);

function isExecutable(path: string): boolean {
  if (!existsSync(path)) {
    return false;
  }

  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function platformPackageName(): string {
  return `@cursor/sdk-${process.platform}-${process.arch}`;
}

function resolveBundledRipgrep(): string | undefined {
  const binary = process.platform === "win32" ? "rg.exe" : "rg";

  try {
    const packageJson = require.resolve(`${platformPackageName()}/package.json`);
    const candidate = join(dirname(packageJson), "bin", binary);
    if (isExecutable(candidate)) {
      return candidate;
    }
  } catch {
    // optional platform package not installed
  }

  return undefined;
}

function resolveRipgrepFromPath(): string | undefined {
  try {
    const binary = process.platform === "win32" ? "rg.exe" : "rg";
    const result = execFileSync("which", [binary], { encoding: "utf8" }).trim();
    if (result && isExecutable(result)) {
      return result;
    }
  } catch {
    // not on PATH
  }

  return undefined;
}

function resolveCursorAppRipgrep(): string | undefined {
  if (process.platform !== "darwin") {
    return undefined;
  }

  const candidates = [
    "/Applications/Cursor.app/Contents/Resources/app/node_modules/@vscode/ripgrep/bin/rg",
    "/Applications/Cursor.app/Contents/Resources/app/node_modules.asar.unpacked/@vscode/ripgrep/bin/rg",
  ];

  for (const candidate of candidates) {
    if (isExecutable(candidate)) {
      return candidate;
    }
  }

  return undefined;
}

export function bootstrapCursorSdk(): void {
  if (process.env.CURSOR_RIPGREP_PATH) {
    return;
  }

  const ripgrepPath =
    resolveBundledRipgrep() ?? resolveRipgrepFromPath() ?? resolveCursorAppRipgrep();

  if (!ripgrepPath) {
    throw new Error(
      "Ripgrep (rg) not found. Install ripgrep, set CURSOR_RIPGREP_PATH, or reinstall LoopMaster " +
        `(missing ${platformPackageName()} optional dependency).`
    );
  }

  process.env.CURSOR_RIPGREP_PATH = ripgrepPath;
}

bootstrapCursorSdk();
