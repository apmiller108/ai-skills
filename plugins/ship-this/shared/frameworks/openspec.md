# Framework: openspec

[OpenSpec](https://github.com/Fission-AI/OpenSpec). A change is a folder with a proposal,
a design, a task list and delta specs. Archiving it syncs the specs into `openspec/specs/`.

## Prerequisites

The `openspec` CLI on the PATH, and the `openspec-apply-change` and
`openspec-archive-change` skills (created by `openspec init`). Without them, stop and tell
the user to run `openspec init` (or `openspec update`).

## The change

`<change>` is a directory under `openspec/changes/` (not `archive/`) that already exists.
This adapter is only for that: an issue, a plan file, a prompt or the conversation goes
through `none.md` and its brief, in an OpenSpec project too. Never create a change to have
one to ship. If the user named nothing and the conversation doesn't settle what to build,
run `openspec list --json`: use the only active change if there is one, otherwise ask.

| Name | Value |
|---|---|
| `<change-dir>` | `openspec/changes/<change>/`; after the archive, `openspec/changes/archive/<dated name>/` |
| `<plan-docs>` | `<change-dir>`: proposal.md, design.md, tasks.md and specs/ |
| `<decisions-doc>` | `<change-dir>design.md` (proposal.md if there is none) |
| `<tasks>` | `<change-dir>tasks.md` |
| `<own-files>` | `<change-dir>` |
| `<doc-exclude>` | `':!/openspec'` |
| `<plan-kind>` | `openspec` |

## Outside a ship

The user names a change under `openspec/changes/` or `archive/`. `<plan-docs>` and
`<change-dir>` are as above.

## Starting

If the proposal exists only as uncommitted files, they come along on the switch to the new
branch. Commit them first as `Proposes <change>`. If the proposal is committed on a
different branch and missing from the base, ask the user how to bring it over.

## PR body

```
Implements the OpenSpec change `<change>` (`<change-dir>`).
```

## `<implement>`

```
Implement the OpenSpec change `<change>` in <repo>, on the branch `<change>` (already
checked out; don't switch branches or commit).

Invoke the Skill tool with `openspec-apply-change` and the change name, then follow it
through every task in <tasks>, except for how it ticks them:
```

## `<artifact-rules>`

```
Change artifacts: <change-dir> has to describe the code you leave behind. If you depart
from a decision recorded in design.md, or an item you were given changes one, update
design.md (proposal.md if there is none), and the specs (<if archived: openspec/specs/
too>) and tasks.md where affected, and say there what changed and why. That's always in
scope, whatever files or items this prompt limits you to. What the change must do isn't
yours to loosen: a spec requirement or a task's stated check changes only if the user or an
accepted item says so; otherwise report it. Report each departure, one line each, outside
the word cap:
DEVIATIONS: <what the artifact said; what's built instead, and why; file and section>
```

## Finish

1. Run the `openspec-archive-change` skill for the change here in the main session. It asks
   questions, and it's small. It syncs the delta specs into `openspec/specs/`. It warns
   about unchecked tasks: go ahead only if every one is waived, which the user has already
   settled.
2. Commit as `Archives <change>` and push.

From here on, `<change-dir>` is the archived folder.
