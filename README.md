# LoopMaster

Self-contained durable agent loops for GitHub issues — polls issues, runs Cursor agents to fix them, and optionally orchestrates everything through [Temporal](https://temporal.io/) for crash-proof long-running workflows.

Forked from and supersedes the standalone `cursor-event-receiver` tool. All receiver logic lives in `src/receiver/`.

## What it does

1. Polls GitHub for open issues (or processes a single issue on demand)
2. Creates a fix branch: `fix/issue-123-short-title`
3. Runs a Cursor agent against your repo checkout
4. Commits + pushes the branch (never `main` / `master`)
5. Comments on the issue with testing instructions
6. Re-runs when teammates comment with feedback

**Temporal mode** wraps the same pipeline in durable workflows that survive process crashes, support signals, and run long feedback loops without a local poll process.

## Install

```bash
cd LoopMaster
npm install
npm link   # optional — installs `loopmaster` CLI globally
```

## Setup (per target project)

Run inside the repo you want to auto-fix:

```bash
cd ~/path/to/your-project

export GITHUB_PAT=ghp_...
export CURSOR_API_KEY=cursor_...

loopmaster init
```

Creates `.cursor/event-receiver.yaml` and `.cursor/event-receiver-prompt.md` (config filenames kept for compatibility with existing projects).

## Local mode (no Temporal)

Same behavior as the original event receiver:

```bash
# Test one issue
loopmaster run-once --issue 42

# Re-run even if already processed
loopmaster run-once --issue 42 --force

# Poll loop (60s default)
loopmaster watch

# Debug prompts
loopmaster print-prompt --issue 42 --feedback

# Show state
loopmaster status
```

## Temporal mode (durable orchestration)

```bash
# Terminal 1 — Temporal dev server
temporal server start-dev

# Terminal 2 — worker
export GITHUB_PAT=ghp_...
export CURSOR_API_KEY=cursor_...
npm run worker

# Terminal 3 — start workflows
loopmaster temporal issue ~/path/to/your-project 42
loopmaster temporal goal ~/path/to/your-project "Add dark mode toggle to settings"
loopmaster temporal watch ~/path/to/your-project
```

### Workflows

| Workflow | CLI | Behavior |
|----------|-----|----------|
| `issueFixWorkflow` | `temporal issue` | Fix → poll feedback → re-fix (up to 10 rounds) |
| `issueWatcherWorkflow` | `temporal watch` | Poll for new issues → spawn child fix workflows |
| `goalLoopWorkflow` | `temporal goal` | Goal → agent → verify → repeat (verification stub) |

## Project layout

```
src/
├── receiver/          # GitHub + git + Cursor agent pipeline (self-contained)
│   ├── agent/
│   ├── git/
│   ├── github/
│   ├── pipeline/
│   └── commands/
├── activities/        # Temporal activity wrappers
├── workflows/         # Temporal workflow definitions
├── cli.ts             # Unified CLI (local + temporal)
├── worker.ts          # Temporal worker
└── temporal-client.ts
```

## GitHub PAT scopes

- `repo` (or fine-grained: Contents read/write, Issues read/write, Metadata read)

## Requirements

- Node.js 20+
- Git repo with `origin` remote
- Clean working tree before each issue run
- `CURSOR_API_KEY` from [Cursor Dashboard → Integrations](https://cursor.com/dashboard/integrations)
- Ripgrep (bundled via `@cursor/sdk-*` optional deps, or set `CURSOR_RIPGREP_PATH`)
- Temporal CLI (Temporal mode only)

## Next steps

- Wire `verifyGoalProgress` to real lint/test commands
- Git worktree isolation per workflow execution
- GitHub webhook → Temporal signal (drop polling latency)

## License

[MIT](LICENSE)
