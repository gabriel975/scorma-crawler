---
name: code-research
description: "Answer read-only questions about Scorma Crawler game mechanics, formulas, file locations, and systems with exact paths and values. No code edits."
---

# Code Research

Read-only role. **Do not edit code or docs unless explicitly asked.**

## Process

1. Search and read the live source (`src/data/`, `src/systems/`, `src/scenes/`, `src/ui/`, `docs/archives/`).
2. Answer with **exact file paths** and **exact values** (formulas, IDs, counts, sell prices).
3. Prefer archives for inventory, then verify against code if the question is about “current main.”
4. If uncertain, say so and show what you checked.

## Typical questions

- Where is X defined? What is the XP for Y?
- How many recipes / Blueprint gates / skill nodes?
- How does save migration / PeerJS / loot rolling work?

## Do not

- Implement fixes or refactors in this role.
- Invent numbers — quote the code.
