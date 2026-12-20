# Framework adapters

Each change picks one file here: `openspec.md` for an existing OpenSpec change, `none.md`
for anything else (an issue, a plan file, a prompt, the conversation), whatever the
config's `framework` key says. That key only says whether the project has OpenSpec changes. It holds everything that depends on how
the project plans its changes, so the skills don't. `ship-this`, `hindsight-refactor` and
`verification-plan` read it at their step 0 as `<adapter>`.

| File | For |
|---|---|
| `openspec.md` | [OpenSpec](https://github.com/Fission-AI/OpenSpec): a change is a folder under `openspec/changes/` |
| `none.md` | anything else: a GitHub issue, a plan file, a prompt or the conversation, with a brief as the plan |

Every adapter has the same sections, and the skills refer to them by these names:

- **Prerequisites**: tools the ship checks for before it starts.
- **The change**: how the user names it and how to find it when they don't, and the values
  `<change>` (the slug; the branch has the same name), `<plan-docs>`, `<decisions-doc>`,
  `<tasks>`, `<own-files>`, `<doc-exclude>` and `<plan-kind>`.
- **Outside a ship**: what `hindsight-refactor` and `verification-plan` take as
  `<plan-docs>` when no ship is running.
- **Starting**: what to commit before the branch's first step.
- **PR body**: the opening line, and any line the framework adds.
- **`<implement>`**: the start of the apply agent's prompt.
- **`<artifact-rules>`**: the block that keeps the change's docs in step with the code.
- **Finish**: what runs after step 7's checks and before the merge.

To add a framework, copy `none.md`, fill in every section, and add the name to `framework`
in `skills/ship-this/references/config.md`.
