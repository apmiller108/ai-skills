# Framework adapters

The config's `framework` key picks one file here. It holds everything that depends on how
the project plans its changes, so the skills don't. `ship-this`, `hindsight-refactor` and
`verification-plan` read it at their step 0 as `<adapter>`.

| File | For |
|---|---|
| `openspec.md` | [OpenSpec](https://github.com/Fission-AI/OpenSpec): a change is a folder under `openspec/changes/` |
| `none.md` | no framework: the change comes from a GitHub issue, a plan file or a description |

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
