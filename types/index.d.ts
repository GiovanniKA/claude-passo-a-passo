export type Away = { since: number; note: string }
export type Entry = { at: number; kind: 'edit' | 'bash' | 'decisao'; text: string; opcoes?: string[] }
export type Report = { since: number; until: number; entries: Entry[] }
export type Step = { title: string; status: 'pending' | 'in_progress' | 'completed'; startedAt: number | null; endedAt: number | null }
export type Plan = { steps: Step[]; startedAt: number; finishedAt: number | null; auto?: boolean }
export type Act = { at: number; step: number; text: string }
export type Limit = { kind: string; percent: number; resetsAt?: string }
export type UsedSkill = { name: string; at: number; count: number }
export type Eco = { ctx: number | null; usd: number | null; limits: Limit[] }

declare module 'claude-code' {
  interface PluginState {
    'giovanni-kit': {
      away: Away | null
      log: Shaped<Entry[]>
      report: Shaped<Report | null>
      eco: Shaped<Eco | null>
      hint: string | null
      plan: Shaped<Plan | null>
      acts: Shaped<Act[]>
      usedSkills: Shaped<UsedSkill[]>
    }
  }
}
