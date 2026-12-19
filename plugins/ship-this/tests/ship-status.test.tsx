import type { AgentInfo } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { parseFollowUps, parseShip } from '../hooks/register'

const STATE = `step: 2b-critique     # last step completed
pipeline: implement, critique, refactor, review
manual-plan: full
pr: 162
learnings: |
  - two contexts; one would do
critique: 9 findings, 3 fixed, 1 follow-up, 5 dropped
follow-ups:
  - id: F1                # F1, F2, … in order
    from: critique 4
    what: extract the path-masking table
    evidence: |
      what: not a field, inside a block
    size: S
    suggest: file
    issue:
  - id: F2
    from: refactor 2b
    what: guard the rollback
    size: M
    suggest: skip (nobody has felt it)
    issue: #171
waiting-on: agent B (refactor)
`

test('the state file becomes steps', () => {
  const ship = parseShip('my-change', STATE)
  const by = Object.fromEntries(ship.steps.map(s => [s.id, s.state]))
  expect(by.implement).toBe('done')
  expect(by.overdrive).toBe('skipped')
  expect(by.critique).toBe('done')
  expect(by.refactor).toBe('current')
  expect(by.polish).toBe('skipped')
  expect(by.manual).toBe('pending')
  expect(ship.pr).toBe('162')
  expect(ship.followUps.map(x => x.id)).toEqual(['F1', 'F2'])
  expect(ship.steps.find(s => s.id === 'critique')?.result).toBe('9 findings, 3 fixed, 1 follow-up, 5 dropped')
})

test('follow-up entries keep their fields', () => {
  const [f1, f2] = parseFollowUps(STATE)
  expect(f1).toEqual({ id: 'F1', from: 'critique 4', what: 'extract the path-masking table', size: 'S', suggest: 'file' })
  expect(f2?.issue).toBe('#171')
  expect(parseFollowUps('step: 4-pr\n')).toEqual([])
})

test('a session on a ship branch shows the pane', async ($, on) => {
  on('session.root', () => ({ value: '/repo' }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: '/repo/.git\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('fs.exists', () => ({ value: true }))
  on('fs.read', (_, e) => ({
    value: e.path.endsWith('HEAD') ? 'ref: refs/heads/my-change\n' : STATE,
  }))
  const agent: AgentInfo = {
    id: 'a1',
    description: 'Refactor B',
    type: 'general-purpose',
    status: 'running',
    kind: 'local_agent',
    taskStatus: 'running',
    label: 'Refactor B',
    startTime: Date.now() - 240000,
    cwd: '/repo',
    tokenCount: 0,
    tokenSamples: [],
    hasRow: true,
  }
  on('agent.list', () => ({ value: [agent] }))
  on('command.register', () => ({ value: { command: 'ship-status' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('clock.every', () => new Promise(() => {}))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })


  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({
      plugin: 'ship-this',
      surface,
      component: 'Pane',
      requestId: 'ship-status',
      props: { title: 'Ship', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} },
    })
    expect((await ui.find({ type: 'Text', text: /Refactor B/ }))?.text).toContain('running 4m')
    expect((await ui.find({ type: 'Text', text: /Waiting on/ }))?.text).toBe('Waiting on: agent B (refactor)')
    expect((await ui.find({ type: 'Text', text: /Follow-ups/ }))?.text).toBe('Follow-ups (1 open)')
    expect((await ui.find({ type: 'Text', text: /rollback/ }))?.text).toContain('→ #171')
    await ui.unmount()
  }
})
