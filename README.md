# ai-skills

A Claude Code plugin marketplace.

| Plugin | Skills | What it does |
|---|---|---|
| [`ship-this`](plugins/ship-this) | `ship-this`, `hindsight-refactor`, `verification-plan` | Takes a planned change (an [OpenSpec](https://github.com/Fission-AI/OpenSpec) change, a GitHub issue, a plan file, a prompt or the conversation, no formal proposal needed) to a merged PR, reviews finished work with hindsight, and writes risk-based manual test plans as an interactive runner. |

## Install

```
/plugin marketplace add apmiller108/ai-skills
/plugin install ship-this@ai-skills
```

From a local checkout (edits apply on `/reload-plugins`, no reinstall):

```
claude plugin marketplace add ~/dev/ai-skills
claude plugin install ship-this@ai-skills
```

## Module structure

```
.claude-plugin/marketplace.json          marketplace manifest (lists the plugins)
plugins/ship-this/
├── .claude-plugin/plugin.json           plugin manifest
├── hooks/hooks.json                     names the hooks module
├── hooks/register.tsx                   the pipeline pane: steps, agents, follow-ups
├── types/index.d.ts                     the pane's state contract
├── tests/ship-status.test.tsx           its tests (`claude plugin test plugins/ship-this`)
├── shared/agent-blocks.md               standing rules and report lines for agent prompts
├── shared/follow-ups.md                 what a follow-up records, and how they get filed
├── shared/frameworks/                   one adapter per planning framework, picked per change
│   ├── openspec.md                      OpenSpec: openspec/changes/, apply and archive skills
│   └── none.md                          an issue, a plan file, a prompt or the conversation, via a local brief
└── skills/
    ├── ship-this/
    │   ├── SKILL.md                     the orchestrator: menu, steps 0–7, commits, state file
    │   ├── references/
    │   │   ├── agent-prompts.md         prompt template per subagent, triage rubrics
    │   │   ├── baseline-check.md        was a failing spec already failing on the base?
    │   │   └── config.md                every key of .claude/ship-this.yaml
    │   ├── scripts/usage.mjs            token usage per agent, from the session transcripts
    │   └── scripts/usage.test.mjs       its tests (node --test)
    ├── hindsight-refactor/
    │   ├── SKILL.md                     target → learnings → review agent → triage → checkpoint → apply
    │   ├── references/review-agent.md   the review agent's prompt
    │   └── references/triage.md         accept / follow-up / drop, and what you decide
    └── verification-plan/
        ├── SKILL.md                     analyze → checkpoint → plan JSON → build → publish → read back
        ├── references/plan-schema.md    the plan JSON schema
        ├── examples/settings-export.plan.json   a complete small plan
        ├── scripts/build.mjs            validate the plan; render Markdown + runner HTML; fold results back
        ├── scripts/smoke.cjs            headless check of a built runner (jsdom)
        └── assets/runner.html           the runner template the plan is injected into
```

`hindsight-refactor` and `verification-plan` work on their own for any branch or feature.
`ship-this` reuses the first's prompt and rubric for its Refactor step, and the second's
scripts and runner for the Full manual test. All three read the framework adapter, so
nothing else in them depends on how the project plans its changes.

```mermaid
flowchart LR
  subgraph ship_s["skills/ship-this"]
    ship["SKILL.md<br/>orchestrator"]
    prompts["references/agent-prompts.md<br/>agent templates + rubrics"]
    config["references/config.md<br/>project config keys"]
    usage["scripts/usage.mjs<br/>usage per step"]
  end
  subgraph hr_s["skills/hindsight-refactor"]
    hr["SKILL.md"]
    hrprompt["references/review-agent.md"]
    triage["references/triage.md"]
  end
  blocks["shared/agent-blocks.md"]
  fups["shared/follow-ups.md"]
  fw["shared/frameworks/<br/>openspec.md · none.md"]
  subgraph vp_s["skills/verification-plan"]
    vp["SKILL.md"]
    build["scripts/build.mjs"]
    runner["assets/runner.html"]
    smoke["scripts/smoke.cjs"]
  end
  subgraph ext["External"]
    os["OpenSpec apply / archive skills<br/>(framework: openspec)"]
    imp["impeccable (optional)"]
    cr["built-in /code-review"]
    gh["gh CLI"]
    art["claude.ai artifacts (optional)"]
  end
  ship --> prompts
  ship --> config
  ship -- "final report" --> usage
  ship -- "Full manual test" --> build
  ship -- "Refactor step" --> hrprompt & triage
  hr --> hrprompt & triage
  ship & hr --> blocks & fups
  ship & hr & vp --> fw
  vp --> build --> runner
  smoke -. checks .-> runner
  fw --> os
  ship --> imp & cr & gh
  runner -- "published as" --> art
```

## ship-this

### What it ships

Each ship picks its adapter from what you give it, whatever the config's `framework` key
says (that key only says whether the project has OpenSpec changes). It never creates a
proposal, issue or plan file just to have something to ship:

- **`openspec`**: an existing folder under `openspec/changes/`. Agent A implements it
  with `openspec-apply-change`, and step 7 archives it with `openspec-archive-change`
  before the merge.
- **`none`**: anything else: a GitHub issue (`#142`), a plan file in the repo, a prompt,
  or, if you name nothing, the change the conversation has been discussing. This works in
  an OpenSpec repo too. The ship writes a short **brief** (goal, decisions, a task list) to
  `.git/ship-this/<change>.brief.md` and shows it to you before it starts. Agents work from
  the brief and tick its tasks, the PR closes the issue, and there's nothing to archive.

Everything else in the pipeline is the same for both. Each framework is one file in
`shared/frameworks/`, so adding another one (spec-kit, say) means writing one adapter.

### The agentic pipeline

The main session is an **orchestrator**. It owns the branch, the commits, the PR, every
accept/reject decision and every conversation with you. Subagents do the reading and
editing, and send back short, capped reports. A skill can't `/compact`, so this split is
what keeps the main context small enough to take a change all the way to merge.

Every agent works under the same standing rules: follow the project's `safety` block, stop
at a denied command and report it (the orchestrator asks you), and write temp files only
to its own scratch folder.

The run opens with one menu where you toggle the optional steps and pick the manual
test plan. Branch, PR and merge always run; specs (lint + unit) run after every step
that changes code, and red is never committed. Every gate keeps its own exit code, in the
background too; its output goes to a log and only the tail is read. A full-suite failure is
first reproduced on the base, in a throwaway worktree: one that was already there is named
in the PR and left to CI, which still has to be green.

```mermaid
flowchart TD
  start(["/ship-this #lt;change#gt;"]) --> cfg["0 · Config + prerequisites<br/>.claude/ship-this.yaml"]
  cfg --> menu{{"Choose pipeline<br/>(steps + manual test)"}}
  menu --> branch["1 · Branch off base"]
  branch --> apply["2 · Implement<br/>agent A"]:::opt
  apply --> overdrive["2a · Overdrive<br/>agent A, continued"]:::ui
  overdrive --> critique["2b · UX critique<br/>agents G1 ∥ G2, G1 fixes"]:::ui
  critique --> refactor["3 · Hindsight refactor<br/>agent B, then fixes"]:::opt
  refactor --> polish["3a · Polish<br/>agent A, continued"]:::ui
  polish --> audit["3b · Design audit<br/>agent F, then fixes"]:::ui
  audit --> full["4 · Full suite + open PR"]
  full --> review["5 · Code review<br/>agent D, then fixes"]:::opt
  review --> manual{"6 · Manual test"}
  manual -- Full --> runner["agent E builds plan<br/>→ E-publish → interactive runner"]
  manual -- Light --> light["agent E-light<br/>→ PR checklist"]
  manual -- None --> merge
  runner --> results["Read results back<br/>(failures → fix agent C)"]
  light --> results
  results --> merge["7 · CI green, finish (archive if OpenSpec), merge"]
  merge --> file{{"Offer to file follow-ups<br/>(only if there are any)"}}
  file --> done([merged])

  classDef opt fill:#dbe6fd,stroke:#4a6fd1,color:#10213f
  classDef ui fill:#ecdcfb,stroke:#8a4fd1,color:#2b1240
```

<sub>Blue: optional steps. Purple: optional UI steps, offered only when the change touches
`ui.paths` and [impeccable](https://github.com/pbakaus/impeccable) is installed. Skipped
steps drop out of the chain.</sub>

| Step | Agent(s) | Edits? | What happens |
|---|---|---|---|
| Implement | **A** apply | yes | Works through the change's tasks (with `openspec-apply-change` under OpenSpec), ticking a task only when its own check passed on the final code, and reports LEARNINGS for the refactor step. A stays on as the builder for Overdrive and Polish. |
| Overdrive | **A**, continued (**H** if there's no A) | yes, after you pick | Proposes 2–3 ambitious UI directions; you pick one (or none) and the same agent builds it. |
| UX critique | **G1** design review ∥ **G2** detector | after triage | Two isolated assessments run in parallel; the orchestrator cross-checks and keeps only fixes a real user would notice, which G1 then makes. |
| Refactor | **B** refactor | after triage | "Knowing what we know now": numbered STRUCTURAL / CODE findings, each with the risk of changing it and how to check that. Structural ones, and any that reverse a recorded decision, are shown to you before they're applied. |
| Polish | **A**, continued (**I** if there's no A) | yes | Refinement within the existing design: spacing, states, token drift, copy fit. |
| Design audit | **F** design audit | after triage | `impeccable audit` against the design doc, WCAG AA and the copy guide. |
| Code review | **D** review | after triage | Built-in `/code-review` at effort `high` on the PR; only critical bugs the change caused are fixed, each with a regression test; other real ones become follow-ups. |
| Manual test | **E** / **E-light** | plan only | Full: a verification plan of at most 8 cases, published as a runner. Light: 3–6 checkboxes in the PR body. |
| *other fixes* | **C** fix | yes | Fixes what no finder reported (full-suite, CI and manual-test failures, doc updates), and accepted findings when their finder can't be continued. Every fix gets a regression test for each behaviour fix, and each finding's risk check, measured. |

The review steps all follow the same loop. An agent reports findings without editing. The
main session triages them against a rubric (the refactor one is `hindsight-refactor`'s),
reading the few lines behind a finding when the call depends on them. Then the same agent
fixes what was accepted, since it has already read that code, and the gate runs:

```mermaid
sequenceDiagram
  participant O as Orchestrator (main session)
  participant R as Review agent (B / D / F / G1)
  participant U as You
  O->>R: prompt + standing and project rules + prior tallies
  R-->>O: numbered findings (no edits)
  O->>O: git status — revert stray edits
  O->>O: triage: accept / follow-up / drop (reads the hunk behind a doubtful finding)
  opt structural refactor findings, design reversals
    O->>U: proposed dispositions
    U-->>O: which to apply
  end
  O->>R: accepted findings, verbatim, with the fix rules (SendMessage)
  R-->>O: fixed
  O->>O: lint + unit gate (red goes back to R)
  O->>O: commit, record tally for the PR body
```

Verification tasks (in `tasks.md`, or the brief) are tied to the code they ran on. Slow
ones (full suite, performance, packaged build) run in step 4, any that a later fix could
affect run again, and nothing is merged with one that's neither passed nor waived by you.

An agent that departs from a recorded decision updates the doc that records it (`design.md`,
the plan file or the brief) in the same pass and reports it; step 7 checks each reported
deviation before the merge.

Work that's worth doing but doesn't belong in the change (a finding in untouched code, a
spec that already failed, a manual failure the change didn't cause) is recorded as a
follow-up when it's triaged, and listed in the PR. After the merge, what's still open is
checked against the merged code and your existing issues, and one question asks which to
file. Nothing is filed without your pick, and on a public repo the issues say nothing the
code and PR don't already show.

Progress is kept in a state file at `.git/ship-this/<change>.md` (local, never
committed), so a run that stops for days — waiting on a question or a manual test pass —
resumes at the right step with the same pipeline.

Each menu option carries a rough cost, and the final report has a token usage table: a row
per agent, by step, including nested agents and the orchestrator. The state file records
which agent ran which step, and `usage.mjs` adds up their transcripts in `~/.claude/projects`.
To measure any session:

```
node plugins/ship-this/skills/ship-this/scripts/usage.mjs --session <session-id> [--json]
```

### Pipeline pane

While a ship runs, a pane beside the chat shows where it stands: each step done, current,
upcoming or skipped, with its result (`9 findings, 3 fixed…`), the agents running now and
for how long, the follow-ups and where each went, and what the run is waiting on. It reads
the state file for the current branch every few seconds, so it needs nothing from the
orchestrator and costs no tokens. It opens by itself on a terminal 144 columns or wider;
otherwise run `/ship-status`. Outside a ship it stays closed.

### Requirements

| | |
|---|---|
| Claude Code ≥ 2.1.323 | the built-in `code-review` skill, and `${CLAUDE_SKILL_DIR}` in skills |
| [OpenSpec](https://github.com/Fission-AI/OpenSpec) CLI, with `openspec init` run in the repo *(only with `framework: openspec`)* | provides `openspec-apply-change` and `openspec-archive-change` |
| `gh`, authenticated | branch, PR, checks, merge |
| [impeccable](https://github.com/pbakaus/impeccable) *(optional)* | enables the UI review steps: overdrive, critique, polish, design audit. `/plugin marketplace add pbakaus/impeccable` |
| claude.ai artifacts *(optional)* | publishing the Full manual test runner with synced results. Without them (or with `manual_test.runner: local`), the runner is a local HTML file and results come back as a downloaded file |

impeccable isn't a hard dependency on purpose: its steps only apply to UI changes, it
installs a hook, and many repos already vendor it as a project skill.

### Project config

Each repo gets a committed `.claude/ship-this.yaml` with its framework, its lint and test
commands, where UI code lives, how to run and screenshot the app, which platforms to test
on, and project rules every agent should follow. It also needs a `safety` block: how to run
the app and the suites without touching your real data (`none` is fine, but you have to say
so; a run stops without it). You don't write it by hand: on the first run the skill drafts
it from `package.json`, CI config and `CLAUDE.md`, shows it to you, and commits it with the
change. See
[`references/config.md`](plugins/ship-this/skills/ship-this/references/config.md) for every
key.

### Use

```
/ship-this:ship-this add-settings-export
/ship-this:ship-this #142
/ship-this:ship-this docs/plans/export-settings.md
```

or just ask: "ship the add-settings-export change", or "ship issue 142".

## hindsight-refactor

Reviews work that's already built and asks: knowing what we know now, what would we do
differently? It runs on its own for a planned change (an OpenSpec change, an issue or a
plan file), a branch, a PR or a described feature, and is what `ship-this` uses for its
Refactor step.

It starts from what the build taught: your notes, the session that built it, or the
learnings a `ship-this` run saved. A fresh agent that only reports reviews the diff and
the code around it, and every finding names a concrete cost, the risk of changing it and
how to check that. The findings are triaged, you pick which to apply, and nothing is
committed unless you ask. At the end it offers to file the follow-ups as issues.

### Use

```
/ship-this:hindsight-refactor add-settings-export
```

or ask: "knowing what we know now, what would you change on this branch?"

## verification-plan

Writes a risk-based manual test plan: only the cases automation can't cover (real OS
dialogs, packaged-build paths, cross-platform file behaviour, destructive one-shot flows),
ordered so nothing destructive runs before the cases that need its data. It runs on its
own for any planned change, branch or described feature, and is what `ship-this` uses
for the Full manual test.

One plan JSON produces both outputs, so they never drift:

```mermaid
flowchart TD
  feat["Change / branch / feature"] --> analyze["Analyze risks +<br/>existing coverage"]
  analyze --> check{{"Checkpoint<br/>with you"}}
  check --> json[("#lt;id#gt;-verification.plan.json")]
  json --> build["build.mjs<br/>(validates ids, order,<br/>risks, exit criteria)"]
  build --> md["#lt;id#gt;-verification.md<br/>reviewable plan"]
  build --> html["runner HTML"] --> smoke["smoke.cjs"] --> pub["Publish as private<br/>claude.ai artifact<br/>(or write a local file)"]
  pub --> tester(["Tester runs cases<br/>on each platform"])
  tester --> store[("Artifact store, or a<br/>downloaded results file")]
  store -- "ArtifactData list / file path" --> fold["build.mjs --results<br/>--summary"]
  fold --> md
```

The runner gives each platform its own tab and run order. The tester ticks steps, copies
commands, records Pass / Fail / Blocked / Skip with notes, and logs findings. A value
recorded in one case (a test record's ID, say) is filled into the later steps and commands
that use it. Results
sync through the artifact's store (so a laptop and a test VM share one run), survive
republishing, and Claude reads them back to gate the merge.

Where claude.ai artifacts aren't allowed, set `manual_test.runner: local` in
`.claude/ship-this.yaml`. The runner is then written to
`<plan_dir>/<id>/<id>-verification.html` and opened in any browser. Results stay in that
browser, and **Summary → Download results** hands them back to Claude. Without the key,
the skill asks once and saves your answer.

![The verification runner mid-run on the example settings-export plan: Linux tab, setup and first export case passed, the optional overwrite case in progress](docs/images/verification-runner.png)

<sub>The runner built from
[`examples/settings-export.plan.json`](plugins/ship-this/skills/verification-plan/examples/settings-export.plan.json),
a mock plan.</sub>

### Use

```
/ship-this:verification-plan add-settings-export
```

or ask: "what do I need to test before shipping this branch?"
