---
name: build-and-test
description: "Implement an approved Scorma Crawler plan: code the change, run npm run build + npm test + Playwright E2E, auto-fix crashes/blank screens/regressions, and open a clean PR."
---

# Build & Test

Use this role **only after** a plan is approved (or for clearly scoped bugfixes that already match standing rules).

## Process

1. Re-read the approved plan and the files it names.
2. Implement the smallest change that satisfies the plan.
3. Respect `.agents/rules/workflow-and-testing.md` and `game-design-invariants.md`.
4. Preserve `localStorage` save migrations (`src/systems/save.js`).
5. **Verify before claiming done:**
   - `npm run build`
   - `npm test`
   - Relevant Playwright / runtime scripts from `package.json`
6. **Auto-fix** crashes, blank screens, and regressions; re-run tests until clean.
7. Open a focused PR to `main` with summary + test plan. Rely on `scripts/computeVersion.js` for versioning on deploy — do not hand-bump casually.

## School laptops

Keep everything browser-only (GitHub Pages). No native executables.

## Do not

- Expand scope beyond the approved plan without a new plan/approval.
- Claim done without running verification.
