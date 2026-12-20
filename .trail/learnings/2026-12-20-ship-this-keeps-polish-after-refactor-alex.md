---
title: ship-this keeps polish after refactor and continues agents only under ~150k context
author: Alex
date: 2026-12-20
branch: fold-subagents
cost: { minutes: 1, tokens: 1001 }
id: l-0655520c
scope: repo
status: active
src: agent
touches:
  - plugins/ship-this/skills/ship-this/SKILL.md
---

## Decided
- Polish stays after critique and refactor (not moved up next to overdrive) even though the builder sits those steps out: polish should refine the code those steps reshaped, and the audit still checks the final result. The polish message carries the commits since the builder's last commit so it re-reads only those.
- A finder or builder is continued with SendMessage only while its last task notification's `subagent_tokens` is under about 150k; past that, or when it's gone (resume in another session), a fresh agent gets the standalone prompt (C for fixes, H/I for building). 150k is a guess, not measured.
- For UX critique, G1 fixes (it saw the app and read the code); G2 only gives detector evidence, and an accepted G2-only hit is copied into G1's fix message.

## Watch out
- Issues #19–#21 asked for with/without comparisons on real ships (outcome, wall time, tokens, context size, triage flips). None were run when this landed; tune the 150k threshold and the ~40-lines-per-finding triage cap from those.

In the code: plugins/ship-this/skills/ship-this/SKILL.md (opening section, "Triage and fixes", step 2), references/agent-prompts.md ("Fix message", "Standalone preamble (H and I)").
