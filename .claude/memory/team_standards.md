---
name: Team Standards
description: Code quality expectations, review criteria, and working agreements for all Velorize developers
type: user
---

## Quality Bar
- FAANG-level code quality: clean architecture, no dead code, no duplicate logic
- Performance matters: avoid N+1 queries, batch-fetch where possible, preload parameters
- No unused dependencies — audit requirements.txt / package.json periodically
- Frontend must build with 0 errors (`npm run build`)
- Backend must start cleanly and pass `pytest`

## Working Agreements
- Multi-agent workflow preferred — use sub-agents for parallel independent tasks
- Always create a changelog entry after modifying code (see `docs/changelog/`)
- Always check `docs/testing/bugs.md` before investigating any bug
- Read CLAUDE.md at project root before starting any work — it has all critical rules
- Don't re-read entire files to understand project context; use CLAUDE.md + changelog + bugs.md
- Commit style: `<type>(<scope>): <subject>` — types: feat, fix, docs, style, refactor, test, chore

## Code Conventions
- Python: Pydantic v2 schemas (Base/Create/Update/Response pattern), SQLAlchemy 2.0 sync sessions
- TypeScript: All pages are `'use client'`, MUI v5 components, AG Grid v35 with `ModuleRegistry.registerModules`
- Always wrap Python Decimal values with `Number()` on the frontend before `.toFixed()` or `.toLocaleString()`
- Use `Promise.allSettled` (not `Promise.all`) for independent API lookups
- Use `sum(iterable, Decimal("0"))` in Python — never bare `sum([])` for Decimal fields
