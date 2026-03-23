---
name: Workflow Preferences
description: How Claude agents should work on this project — changelog tracking, multi-agent support, efficient context loading
type: feedback
---

Always create a changelog entry when making changes to frontend or backend.
**Why:** Team wants a persistent record of all modifications so any developer or agent can see what changed and when.
**How to apply:** After completing work, create a new file in `docs/changelog/` named `YYYY-MM-DD_HHMMSS.md` with the changes. Group by backend/frontend. Include file paths and what was done.

Preserve context in project-level files (CLAUDE.md, docs/) rather than relying on conversation memory alone.
**Why:** Multiple developers and Claude accounts work on this project. Context must be shareable, not locked to one user's memory.
**How to apply:** Keep CLAUDE.md, `docs/testing/bugs.md`, and changelog up to date. Any agent should be able to start a fresh session and understand the full picture from these files.

Use multi-agent (sub-agent) workflow where possible.
**Why:** Team prefers parallelized work with sub-agents for efficiency.
**How to apply:** For tasks with independent subtasks (e.g., frontend + backend changes, multiple file searches), use the Agent tool to delegate. Keep the main agent focused on orchestration and review.

Do not re-read entire files to understand context — rely on CLAUDE.md, changelog, and bugs.md.
**Why:** Fast, efficient sessions. The project documentation should provide enough context to avoid re-investigating.
**How to apply:** Read CLAUDE.md first. Check `docs/changelog/` for recent changes. Check `docs/testing/bugs.md` before debugging. Only read specific files when needed for the current task.

When fixing a bug, always add an entry to `docs/testing/bugs.md` at the top.
**Why:** Prevents the same bug from being re-investigated. Future agents/developers check this file first.
**How to apply:** Document symptom, root cause, fix (with file paths and code snippets), and the rule to prevent recurrence.
