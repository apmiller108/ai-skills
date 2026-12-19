export type StepState = 'done' | 'current' | 'pending' | 'skipped'

export type Step = { id: string; label: string; state: StepState; result?: string }

export type RunningAgent = { description: string; status: string; startTime: number }

export type FollowUp = { id: string; what: string; from?: string; size?: string; suggest?: string; issue?: string }

export type Ship = {
  change: string
  steps: Step[]
  pr?: string
  waitingOn?: string
  manual?: string
  followUps: FollowUp[]
  isAbandoned: boolean
  agents: RunningAgent[]
}

declare module 'claude-code' {
  interface PluginState {
    'ship-this': { ship: Shaped<Ship | null> }
  }
}
