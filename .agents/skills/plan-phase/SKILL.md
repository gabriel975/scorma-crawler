---
name: plan-phase
description: "Plan major Scorma Crawler phases and architecture. Read code and roadmap first; draft a structured plan with decision choices; write no implementation code until the user approves."
---

# Plan Phase

Use this role for **major phases**, architecture shifts, and multi-system features.

## Process

1. **Discover first** — Read README, `docs/ROADMAP-AND-TODO.md`, relevant `docs/archives/`, and the live code under `src/` for anything in scope. Briefly summarize what exists today.
2. **Ground the plan** — Cite exact files, current counts/constants, and constraints (school-laptop browser, save compatibility, design invariants in `.agents/rules/game-design-invariants.md`).
3. **Draft a structured plan** with:
   - Goal & non-goals
   - Current state (from code)
   - Proposed design
   - **Decision choices** (options + recommendation) where the user must pick
   - File/touch list
   - Risks (saves, multiplayer, blank screens)
   - Test plan (`npm run build`, `npm test`, Playwright/runtime scripts)
4. **Write no implementation code** until the plan is approved.
5. Only ask questions the code cannot answer.

## Outputs

- A clear plan the user can approve or revise.
- Optional: a draft under `docs/plans/` for large phases (after approval to commit docs).

## Do not

- Start coding, refactoring, or “quick fixes” during planning.
- Invent stats, XP, or recipe counts — read `src/data/` and archives.
