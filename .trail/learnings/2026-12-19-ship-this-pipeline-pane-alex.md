---
title: ship-this pipeline pane
author: Alex
date: 2026-12-19
branch: ship-status-pane
cost: { minutes: 1, tokens: 1278 }
id: l-52356d03
scope: repo
status: active
src: agent
touches:
  - plugins/ship-this/hooks/register.tsx
  - plugins/ship-this/skills/ship-this/SKILL.md
  - plugins/ship-this/shared/follow-ups.md
---

The pipeline pane (plugins/ship-this/hooks/register.tsx) parses the ship-this state file itself: PIPELINE maps each step to the exact `step:` value SKILL.md writes (1-branch … 6-manual, 7-merged) and the word it has in `pipeline:`, and parseFollowUps reads the entry format in shared/follow-ups.md, taking fields only at the entry's own indent so lines inside a block value like `evidence: |` aren't read as fields. Renaming a step value, a pipeline word or a follow-up field in SKILL.md or follow-ups.md breaks the pane silently, so change PIPELINE or the parser with it and rerun `claude plugin test plugins/ship-this`. A status line (`$.ui.status`, which a plugin can pin without touching the user's own statusLine) was prototyped and dropped: Alex preferred the pane alone.
