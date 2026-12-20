---
trigger: always_on
description: "Standing workflow, testing, PR/versioning, and school-laptop browser constraints for every Scorma Crawler change."
---

# Workflow & Testing

## Addressing the user

- **Never call the user "Anthony".**

## Big updates — plan first

For any non-trivial or multi-system change:

1. Read existing code (README, structure, touched files, conventions) and briefly summarize findings.
2. Draft a clear plan (scope, files, decisions, risks, test plan).
3. **Get approval before writing implementation code.**
4. Implement only what was approved.
5. Test every aspect touched until clean.

Ask only what the code cannot answer.

## Thorough testing & auto-fix

Before claiming done:

- `npm run build` — must succeed.
- `npm test` — must succeed.
- Run the relevant Playwright / runtime script from `package.json` for UI or systems you changed (e.g. `test:blueprints-e2e`, `test:skill-tree-e2e`, texture/trader/raid/inventory/xp runtime scripts).

**Auto-fix** any bugs found during verification — especially **crashes** or **blank screens**. Keep iterating until build, tests, and E2E pass cleanly. Do not stop at “almost works.”

Never claim done until verification has actually been run and passed.

## PRs & versioning

- Target `main` with a focused PR and a clear summary + test plan.
- Do not hand-edit version strings for routine merges: deploy on `main` uses `.github/workflows/deploy.yml` and **`scripts/computeVersion.js`** for automatic semantic version bumping / badge.
- Preserve backward compatibility for existing `localStorage` saves (`src/systems/save.js`).

## School-laptop browser compatibility

Players use locked-down Windows school laptops in the **browser** via GitHub Pages (`https://gabriel975.github.io/scorma-crawler/`).

- No native desktop executables.
- Prefer standard browser APIs; avoid installers, admin-only features, and non-browser runtimes.
- Multiplayer is PeerJS WebRTC in-browser; progress is `localStorage`.
