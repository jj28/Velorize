---
name: Key Documentation Locations
description: Where to find critical project information — bugs, changelog, architecture, getting started
type: reference
---

- **`CLAUDE.md`** (repo root) — PRIMARY context file. Architecture, critical rules, build commands, migration chain. Read this FIRST in every session.
- **`docs/testing/bugs.md`** — Bug tracker. READ BEFORE investigating any bug. Add new entries at the top after fixing runtime errors.
- **`docs/changelog/`** — Changelog folder. One file per session with `YYYY-MM-DD_HHMMSS.md` naming. Check for recent changes before starting work.
- **`docs/architecture/system-architecture.md`** — Full system architecture with Mermaid diagrams, service dependency graph, planning data flow.
- **`docs/getting-started/getting-started.md`** — Setup guide for new developers (Docker + local dev).
- **`docs/reports/current-status.md`** — Status report (partially outdated, from Nov 2025 — use changelog for recent state).
- **`velorize-backend/.env.example`** — Backend environment template.
- **`velorize-ui/.env.example`** — Frontend environment template.
- **`.claude/memory/`** — Shared project memory (this directory). Copy to your Claude memory path to bootstrap context.
