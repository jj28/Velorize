# Shared Project Memory Index

This directory contains shared context for all developers and Claude agents working on Velorize.
Any developer can copy this folder into their own Claude memory path to bootstrap context.

## How to use
Copy this entire `.claude/` folder into your Claude Code memory directory, or symlink it.
On Windows: `C:\Users\<YOU>\.claude\projects\<project-hash>\memory\`
On Mac/Linux: `~/.claude/projects/<project-hash>/memory/`

Or simply keep it in the repo — CLAUDE.md at the root already references all critical context.

## Team
- [team_standards.md](team_standards.md) — Code quality expectations and team working agreements

## Feedback
- [feedback_workflow.md](feedback_workflow.md) — Changelog tracking, multi-agent delegation, context preservation rules

## Project
- [project_overview.md](project_overview.md) — Platform overview, architecture decisions, refactor history, current state

## Reference
- [reference_docs.md](reference_docs.md) — Key file locations: CLAUDE.md, bugs.md, changelog/, architecture docs
- [reference_services.md](reference_services.md) — Quick reference for all 16 backend services and their responsibilities
