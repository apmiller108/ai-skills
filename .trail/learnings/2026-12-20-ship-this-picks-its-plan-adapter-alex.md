---
title: "ship-this picks its plan adapter per change, not per project, and never makes a proposal to have something to ship"
author: Alex
date: 2026-12-20
branch: main
cost: { minutes: 1, tokens: 725 }
id: l-849d2674
scope: repo
status: active
src: agent
touches:
  - plugins/ship-this/skills/ship-this/SKILL.md
---

## Decided
- The adapter (openspec vs none) is picked from what the user gives at invocation: an existing OpenSpec change uses openspec; an issue, plan file, prompt or the conversation uses none and its brief, even in an OpenSpec repo. The config's `framework` key now only says whether OpenSpec changes exist there.
- With nothing named, a change settled in the conversation wins over `openspec list`; only with nothing to go on does it fall back to the single active OpenSpec change, then ask.
- The ship never creates an OpenSpec change, issue or plan file to fill the gap; the brief is the plan. Alex wants it to work without a formal proposal.

## Watch out
- Before this, a repo with `framework: openspec` had no path for a conversation or prompt, so the orchestrator invented an OpenSpec change to satisfy the adapter.

In the code: plugins/ship-this/skills/ship-this/SKILL.md (section 0 "Framework", "Inputs", state file `framework:`), shared/frameworks/openspec.md and none.md ("The change").
