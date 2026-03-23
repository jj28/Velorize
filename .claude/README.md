# Shared Claude Code Context

This directory contains shared memory and context for all developers using Claude Code on Velorize.

## Quick Start for New Developers

### Option 1: Automatic (recommended)
Just clone the repo and start Claude Code from the project root. CLAUDE.md at the repo root will be loaded automatically. The `.claude/memory/` files here provide additional context if your Claude instance picks them up.

### Option 2: Copy to your Claude memory path
Copy the `memory/` folder to your Claude Code project memory directory:

**Windows:**
```
xcopy /E /I .claude\memory C:\Users\<YOU>\.claude\projects\<project-hash>\memory
```

**Mac/Linux:**
```
cp -r .claude/memory ~/.claude/projects/<project-hash>/memory/
```

To find your `<project-hash>`, look in `~/.claude/projects/` for a directory matching this repo's path.

### Option 3: Symlink (stays in sync with repo)
```bash
# Mac/Linux
ln -sf $(pwd)/.claude/memory ~/.claude/projects/<project-hash>/memory

# Windows (PowerShell as admin)
New-Item -ItemType SymbolicLink -Path "C:\Users\<YOU>\.claude\projects\<project-hash>\memory" -Target ".claude\memory"
```

## What's in memory/

| File | Purpose |
|------|---------|
| `MEMORY.md` | Index of all memory files |
| `team_standards.md` | Code quality bar, working agreements, code conventions |
| `feedback_workflow.md` | Changelog rules, multi-agent delegation, efficient context loading |
| `project_overview.md` | Platform overview, architecture decisions, refactor history, dev setup |
| `reference_docs.md` | Where to find key documentation files |
| `reference_services.md` | All 16 backend services with methods and responsibilities |

## Key Files to Read First
1. **`CLAUDE.md`** (repo root) — Critical rules, build commands, architecture
2. **`docs/testing/bugs.md`** — Check before debugging anything
3. **`docs/changelog/`** — Recent changes by date
