import { atom, read, update } from 'claude-code'
import type { AgentInfo, Register } from 'claude-code'

import type { FollowUp, RunningAgent, Ship, Step } from '../types'

const PANE = 'ship-status'
const POLL_MS = 3000

// Change the tag when Ship's fields change: it declines what an earlier
// version stored, which outlives a reload.
const ship = atom({ plugin: 'ship-this', key: 'ship' } as const, null, {
  shape: 'ship-2',
})

// The pipeline in order. `done` is the `step:` value ship-this writes once the
// step is complete; `pick` is the word for it in `pipeline:` (absent: always on).
const PIPELINE = [
  { id: 'branch', label: 'branch', done: '1-branch' },
  { id: 'implement', label: 'implement', done: '2-apply', pick: 'implement', result: 'learnings' },
  { id: 'overdrive', label: 'overdrive', done: '2a-overdrive', pick: 'overdrive', result: 'overdrive' },
  { id: 'critique', label: 'UX critique', done: '2b-critique', pick: 'critique', result: 'critique' },
  { id: 'refactor', label: 'refactor', done: '3-refactor', pick: 'refactor', result: 'refactor' },
  { id: 'polish', label: 'polish', done: '3a-polish', pick: 'polish', result: 'polish' },
  { id: 'audit', label: 'design audit', done: '3b-design', pick: 'audit', result: 'design' },
  { id: 'pr', label: 'PR', done: '4-pr' },
  { id: 'review', label: 'code review', done: '5-review', pick: 'review', result: 'review' },
  { id: 'manual', label: 'manual tests', done: '6-manual', result: 'manual' },
  { id: 'merge', label: 'merge', done: '7-merged' },
] as const

/** Top-level `key: value` lines of a state file; block values are skipped. */
function fields(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of text.split('\n')) {
    const m = /^([a-z][a-z-]*):[ \t]*(.*)$/.exec(line)
    if (m === null) continue
    out[m[1] ?? ""] = (m[2] ?? "").replace(/\s+#\s.*$/, '').trim()
  }
  return out
}

/** The `follow-ups:` entries: one `- id: Fn` per entry, its fields indented beneath. */
export function parseFollowUps(text: string): FollowUp[] {
  const block = /^follow-ups:[^\n]*\n((?:[ \t]+[^\n]*\n?|\n)*)/m.exec(text)?.[1] ?? ''
  const list: FollowUp[] = []
  // A field sits where `id` sits after its dash; deeper lines belong to a block value.
  let indent = -1
  for (const line of block.split('\n')) {
    const m = /^(\s*)(-\s+)?([a-z]+):[ \t]*(.*)$/.exec(line)
    if (m === null) continue
    const at = (m[1] ?? '').length + (m[2] ?? '').length
    const key = m[3] ?? ''
    const value = (m[4] ?? '').replace(/\s+#\s.*$/, '').trim()
    if (m[2] !== undefined && key === 'id') {
      indent = at
      list.push({ id: value, what: '' })
      continue
    }
    const entry = list.at(-1)
    if (entry === undefined || at !== indent || value === '') continue
    if (key === 'from') entry.from = value
    if (key === 'what') entry.what = value
    if (key === 'size') entry.size = value
    if (key === 'suggest') entry.suggest = value
    if (key === 'issue') entry.issue = value
  }
  return list
}

/** Turns a ship-this state file into the steps to draw. */
export function parseShip(change: string, text: string): Omit<Ship, 'agents'> {
  const f = fields(text)
  const reached = PIPELINE.findIndex(s => s.done === f.step)
  // No `pipeline:` predates the menu: every step on.
  const picked = f.pipeline ? f.pipeline.split(',').map(w => w.trim()) : undefined
  let hasCurrent = false

  const steps: Step[] = PIPELINE.map((s, i) => {
    const isOn =
      s.id === 'manual'
        ? f['manual-plan'] !== 'none'
        : !('pick' in s) || picked === undefined || picked.includes(s.pick)
    const value = 'result' in s ? f[s.result] : undefined
    // `learnings: |` is a block: say it exists rather than show the pipe.
    const result = value === '|' ? 'learnings noted' : value || undefined
    if (!isOn) return { id: s.id, label: s.label, state: 'skipped' }
    if (i <= reached) return { id: s.id, label: s.label, state: 'done', result }
    if (!hasCurrent && f.abandoned === undefined) {
      hasCurrent = true
      return { id: s.id, label: s.label, state: 'current', result }
    }
    return { id: s.id, label: s.label, state: 'pending' }
  })

  return {
    change,
    steps,
    pr: f.pr || undefined,
    waitingOn: f['waiting-on'] || undefined,
    manual: f.manual || undefined,
    followUps: parseFollowUps(text),
    isAbandoned: f.abandoned !== undefined,
  }
}

export function minutes(ms: number): string {
  const m = Math.floor(ms / 60000)
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`
}

export const register: Register = on => {
  // Reset by a reload, so a reload may open the pane once more; that's fine.
  let hasAutoOpened = false

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'ship-status',
      description: 'Show the ship-this pipeline for this branch in a pane',
    })

    const root = await $.session.root()
    const found = await $.process
      .run(['git', 'rev-parse', '--absolute-git-dir'], { cwd: root })
      .catch(() => undefined)
    const gitDir = found?.exitCode === 0 ? found.stdout.trim() : undefined

    const refresh = async () => {
      const current = gitDir === undefined ? null : await findShip(gitDir)
      if (current !== null) {
        const agents = await $.agent.list().catch((): AgentInfo[] => [])
        current.agents = agents
          .filter(a => a.status === 'running' || a.status === 'pending' || a.status === 'waiting')
          .map((a): RunningAgent => ({
            description: a.description || a.label || a.type,
            status: a.status,
            startTime: a.startTime,
          }))
      }
      await update($, ship, () => current)
      if (current !== null && !hasAutoOpened) {
        hasAutoOpened = true
        void $.ui.open({ id: PANE, title: `Ship: ${current.change}` }).catch(() => undefined)
      }
    }

    // A state file this old with no branch of its own is a ship left behind.
    const STALE_MS = 12 * 3600 * 1000

    const findShip = async (dir: string): Promise<Ship | null> => {
      const shipDir = `${dir}/ship-this`
      if (!(await $.fs.exists(shipDir))) return null
      const head = await $.fs.read(`${dir}/HEAD`).catch(() => '')
      const branch = /^ref: refs\/heads\/(.+)$/m.exec(head)?.[1]?.trim()

      if (branch !== undefined && (await $.fs.exists(`${shipDir}/${branch}.md`))) {
        const text = await $.fs.read(`${shipDir}/${branch}.md`)
        return { ...parseShip(branch, text), agents: [] }
      }

      // Before step 1 cuts the branch, or off it: the newest unfinished ship.
      const entries = (await $.fs.list(shipDir))
        .filter(x => x.kind === 'file' && x.name.endsWith('.md'))
        .filter(x => Date.now() - x.mtimeMs < STALE_MS)
        .sort((a, b) => b.mtimeMs - a.mtimeMs)
      for (const x of entries) {
        const text = await $.fs.read(`${shipDir}/${x.name}`)
        const parsed = parseShip(x.name.replace(/\.md$/, ''), text)
        const isOver = parsed.isAbandoned || parsed.steps.every(s => s.state !== 'current')
        if (!isOver) return { ...parsed, agents: [] }
      }
      return null
    }

    await refresh().catch(() => undefined)
    $.clock.every(POLL_MS, () => void refresh().catch(() => undefined))

    return next(e)
  })

  on('command.run', { command: 'ship-status' }, async $ => {
    const s = await read($, ship)
    const opened = await $.ui.open({ id: PANE, title: s ? `Ship: ${s.change}` : 'Ship' })
    return { text: opened.isPlaced ? 'Ship status pane opened.' : `Ship status pane waiting: ${opened.reason}` }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Progress } = $.ui.resolve(e)
    const s = await read($, ship)

    if (s === null) {
      return (
        <Box flexDirection="column">
          <Text dimColor>No ship-this run on this branch.</Text>
          <Text dimColor>It shows up here once ship-this writes its state file.</Text>
        </Box>
      )
    }

    const active = s.steps.filter(x => x.state !== 'skipped')
    const done = active.filter(x => x.state === "done").length
    const now = Date.now()

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="column">
          <Text bold>
            {s.change}
            {s.pr ? `  ·  PR #${s.pr}` : ''}
          </Text>
          <Progress label="Pipeline" value={done} max={active.length} valueText={`${done} of ${active.length} steps`} color="success" />
        </Box>

        <Box flexDirection="column">
          {s.steps.map(step =>
            step.state === 'skipped' ? (
              <Text color="subtle" dimColor>
                {'   '}
                {step.label}
              </Text>
            ) : step.state === 'done' ? (
              <Text>
                <Text color="success">{' ✓ '}</Text>
                {step.label}
                {step.result ? <Text dimColor>{`  ${step.result}`}</Text> : null}
              </Text>
            ) : step.state === 'current' ? (
              <Text bold color="claude">
                {' ▶ '}
                {step.label}
              </Text>
            ) : (
              <Text dimColor>
                {' · '}
                {step.label}
              </Text>
            ),
          )}
        </Box>

        <Box flexDirection="column">
          <Text bold>Agents</Text>
          {s.agents.length === 0 ? (
            <Text dimColor>none running</Text>
          ) : (
            s.agents.map(a => (
              <Text>
                <Text color="claude">{' ● '}</Text>
                {a.description}
                <Text dimColor>{`  ${a.status} ${minutes(now - a.startTime)}`}</Text>
              </Text>
            ))
          )}
        </Box>

        {s.followUps.length > 0 ? (
          <Box flexDirection="column">
            <Text bold>{`Follow-ups (${s.followUps.filter(x => x.issue === undefined).length} open)`}</Text>
            {s.followUps.map(x => (
              <Text dimColor={x.issue !== undefined}>
                <Text color="warning">{` ${x.id} `}</Text>
                {x.what || '(no description yet)'}
                <Text dimColor>
                  {[x.from, x.size, x.issue ? `→ ${x.issue}` : x.suggest].filter(Boolean).map(v => `  ${v}`).join('')}
                </Text>
              </Text>
            ))}
          </Box>
        ) : null}

        {s.waitingOn || s.manual || s.isAbandoned ? (
          <Box flexDirection="column">
            {s.isAbandoned ? <Text color="error">Abandoned</Text> : null}
            {s.waitingOn ? <Text color="warning">{`Waiting on: ${s.waitingOn}`}</Text> : null}
            {s.manual ? <Text>{`Manual tests: ${s.manual}`}</Text> : null}
          </Box>
        ) : null}
      </Box>
    )
  })
}
