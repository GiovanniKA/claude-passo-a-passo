// Passo a passo: espelha a lista de tarefas do app (mcp__ccd_turn__update_plan) numa barra
// acima do prompt e num painel. Visual inspirado no Savvy Progress: uma linha em SVG no
// desktop, com pixels que cintilam nos passos feitos e o passo atual pulsando.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, On, RenderInput } from 'claude-code'

type PaneEvent = Extract<RenderInput, { component: 'Pane' }>

import type { Act, Plan, Step } from '../types'
import { GOOD, look } from './colors'

export const PASSOS = 'giovanni-kit-passos'

const plan = atom({ plugin: 'giovanni-kit', key: 'plan' } as const, null, { shape: 'plan-1' })
const acts = atom({ plugin: 'giovanni-kit', key: 'acts' } as const, [], { shape: 'acts-1' })

const PLAN_TOOL = 'mcp__ccd_turn__update_plan'
const WRAP_TOOL = 'mcp__ccd_turn__wrap_up'

const DONE = GOOD
const FONT = "-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',sans-serif"

// ---------------------------------------------------------------------------
// O plano: aplica cada chamada de update_plan como o app aplica.

type PlanInput = {
  items?: { content: string; status: Step['status'] }[]
  advance?: boolean
  done?: number[]
  start?: number
}

export function applyPlan(prev: Plan | null, input: PlanInput, now: number): Plan | null {
  const stamp = (s: Step, status: Step['status']): Step => ({
    ...s,
    status,
    startedAt: status !== 'pending' ? (s.startedAt ?? now) : null,
    endedAt: status === 'completed' ? (s.endedAt ?? now) : null,
  })

  if (input.items) {
    const steps = input.items.map((it, i) => {
      const old = prev?.steps.find(s => s.title === it.content) ?? prev?.steps[i]
      const base: Step = old && old.title === it.content ? old : { title: it.content, status: 'pending', startedAt: null, endedAt: null }
      return stamp(base, it.status)
    })
    return { steps, startedAt: prev?.finishedAt === null ? prev.startedAt : now, finishedAt: null }
  }
  if (prev === null) return null

  let steps = [...prev.steps]
  if (input.advance) {
    const cur = steps.findIndex(s => s.status === 'in_progress')
    if (cur >= 0) steps[cur] = stamp(steps[cur]!, 'completed')
    const nxt = steps.findIndex(s => s.status === 'pending')
    if (nxt >= 0) steps[nxt] = stamp(steps[nxt]!, 'in_progress')
  }
  for (const n of input.done ?? []) if (steps[n - 1]) steps[n - 1] = stamp(steps[n - 1]!, 'completed')
  if (input.start !== undefined && steps[input.start - 1]) {
    steps = steps.map(s => (s.status === 'in_progress' ? stamp(s, 'pending') : s))
    steps[input.start - 1] = stamp(steps[input.start - 1]!, 'in_progress')
  }
  return { ...prev, steps }
}

// Sem lista do Claude, o mod monta os passos sozinho pelo tipo de trabalho: cada mudança de fase vira um passo.
const TEST_RUN = /\b(npm (run )?test|pnpm test|yarn test|bun test|vitest|jest|pytest|go test|cargo test|claude plugin (test|validate)|tsc\b)/
export function phase(tool: string, input: Record<string, unknown>): string | null {
  if (tool === PLAN_TOOL || tool === WRAP_TOOL || tool === 'ToolSearch') return null
  if (/^(Read|Grep|Glob|WebSearch|WebFetch)$/.test(tool)) return 'Lendo e pesquisando'
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) return 'Editando arquivos'
  if (tool === 'Bash') return TEST_RUN.test(String(input.command ?? '')) ? 'Testando' : 'Rodando comandos'
  if (tool === 'AskUserQuestion') return 'Esperando sua resposta'
  if (tool === 'Agent') return 'Com subagente'
  if (/^mcp__(Claude_Browser|claude-in-chrome|Claude_Code_iOS_Simulator)__/.test(tool)) return 'Conferindo na tela'
  return 'Trabalhando'
}
export function autoStep(prev: Plan | null, title: string, now: number): Plan | null {
  if (prev !== null && !prev.auto && prev.finishedAt === null) return prev
  const base: Plan = prev?.auto && prev.finishedAt === null ? prev : { steps: [], startedAt: now, finishedAt: null, auto: true }
  const cur = base.steps[base.steps.length - 1]
  if (cur?.title === title) return base
  const steps = base.steps.map(s => (s.status === 'in_progress' ? { ...s, status: 'completed' as const, endedAt: now } : s))
  return { ...base, steps: [...steps, { title, status: 'in_progress', startedAt: now, endedAt: null }] }
}

const finish = (p: Plan, now: number): Plan => ({
  ...p,
  steps: p.steps.map(s => (s.status === 'completed' ? s : { ...s, status: 'completed', startedAt: s.startedAt ?? now, endedAt: now })),
  finishedAt: now,
})

const currentIndex = (p: Plan) => {
  const i = p.steps.findIndex(s => s.status === 'in_progress')
  if (i >= 0) return i
  const last = p.steps.map(s => s.status).lastIndexOf('completed')
  return Math.max(0, last)
}
const doneCount = (p: Plan) => p.steps.filter(s => s.status === 'completed').length

// ---------------------------------------------------------------------------
// O que estou fazendo agora, em português, a partir da ferramenta.

const base = (path: string) => path.split('/').pop() ?? path

export function describe(tool: string, input: Record<string, unknown>): string | null {
  const str = (k: string) => (typeof input[k] === 'string' ? (input[k] as string) : '')
  if (tool === PLAN_TOOL || tool === WRAP_TOOL || tool === 'ToolSearch') return null
  if (tool === 'Read') return `lendo ${base(str('file_path'))}`
  if (tool === 'Edit' || tool === 'MultiEdit') return `editando ${base(str('file_path'))}`
  if (tool === 'Write') return `escrevendo ${base(str('file_path'))}`
  if (tool === 'Bash') return str('description') ? `rodando: ${str('description')}` : `rodando ${str('command').split('\n')[0]?.slice(0, 50)}`
  if (tool === 'Grep' || tool === 'Glob') return `procurando ${str('pattern').slice(0, 40)}`
  if (tool === 'WebSearch') return `pesquisando: ${str('query').slice(0, 50)}`
  if (tool === 'WebFetch') return 'lendo uma página da web'
  if (tool === 'Agent') return `subagente: ${str('description')}`
  if (tool === 'Skill') return `usando a skill ${str('skill')}`
  if (tool === 'AskUserQuestion') return 'esperando sua resposta'
  if (tool.startsWith('mcp__Claude_Browser__')) return 'no navegador'
  if (tool.startsWith('mcp__')) return `usando ${tool.split('__').pop()?.replace(/_/g, ' ')}`
  return `usando ${tool}`
}

// ---------------------------------------------------------------------------
// Desenho (SVG para o desktop, texto para o terminal).

const xml = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c)
const charEm = (ch: string) => (/[\s.,:;'|!il1()[\]]/.test(ch) ? 0.3 : /[A-ZmwM@%]/.test(ch) ? 0.72 : 0.56)
const textWidth = (s: string, size: number) => [...s].reduce((w, ch) => w + charEm(ch) * size, 0)
const fit = (s: string, size: number, max: number) => {
  if (textWidth(s, size) <= max) return s
  let out = ''
  for (const ch of s) {
    if (textWidth(out + ch + '…', size) > max) break
    out += ch
  }
  return out + '…'
}
const noise = (x: number, y: number) => {
  const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
  return v - Math.floor(v)
}

const STYLE = `<style>
.t{fill:#1f1f1f}.m{fill:#8a8a8a}.k{fill:#e7e5e0}.p{fill:#ffffff}
@media (prefers-color-scheme: dark){.t{fill:#ececec}.m{fill:#9a9a9a}.k{fill:#2c2b29}.p{fill:#1f1f1f}}
.d0,.d1,.d2{animation:tw 2.4s ease-in-out infinite}.d1{animation-duration:3.1s;animation-delay:-.8s}.d2{animation-duration:1.9s;animation-delay:-1.4s}
.run{animation:run 1.6s ease-in-out infinite}.dot{animation:run 1.6s ease-in-out infinite}
@keyframes tw{0%,100%{opacity:1}50%{opacity:.35}}
@keyframes run{0%,100%{opacity:.35}50%{opacity:.9}}
@media (prefers-reduced-motion: reduce){.d0,.d1,.d2,.run,.dot{animation:none}}
</style>`

export const H = 30
const BAR_H = 16

export function rowSvg(p: Plan, W: number, isWorking: boolean): string {
  const i = currentIndex(p)
  const total = p.steps.length
  const done = doneCount(p)
  const isFinished = p.finishedAt !== null
  const color = isFinished ? DONE : look.accent
  const title = fit(isFinished ? 'Tudo pronto' : (p.steps[i]?.title ?? ''), 15, Math.max(100, W * 0.42))
  const right = `${done}/${total}`
  const RIGHT_W = 52
  const BAR_X = Math.round(22 + textWidth(title, 15) + 18)
  const BAR_W = Math.max(60, W - BAR_X - RIGHT_W)
  const GAP = 3
  const segW = (BAR_W - GAP * (total - 1)) / total
  const y0 = (H - BAR_H) / 2

  const segs: string[] = []
  p.steps.forEach((s, n) => {
    const x = n * (segW + GAP)
    segs.push(`<rect class="k" x="${x.toFixed(1)}" width="${segW.toFixed(1)}" height="${BAR_H}" rx="3"/>`)
    if (s.status === 'completed') {
      // pixels pontilhados, mais densos à direita, cintilando em três grupos
      for (let c = 0; c < Math.floor(segW / 3); c++) {
        for (let r = 0; r < Math.floor(BAR_H / 3); r++) {
          if (noise(n * 40 + c, r) < 0.45 + 0.5 * (c / Math.max(1, segW / 3))) {
            segs.push(`<rect class="d${Math.floor(noise(r, n * 40 + c) * 3)}" fill="${color}" x="${(x + c * 3 + 0.5).toFixed(1)}" y="${r * 3 + 1}" width="2" height="2"/>`)
          }
        }
      }
    } else if (s.status === 'in_progress') {
      segs.push(`<rect class="${isWorking ? 'run' : ''}" fill="${color}" opacity=".55" x="${x.toFixed(1)}" width="${segW.toFixed(1)}" height="${BAR_H}" rx="3"/>`)
    }
  })

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${STYLE}
<circle class="${isWorking && !isFinished ? 'dot' : ''}" cx="7" cy="${H / 2}" r="5" fill="${color}"/>
<text class="t" x="22" y="${H / 2 + 5}" font-family="${FONT}" font-size="15" font-weight="600">${xml(title)}</text>
<g transform="translate(${BAR_X},${y0})">${segs.join('')}</g>
<text class="t" x="${W - 2}" y="${H / 2 + 5}" text-anchor="end" font-family="${FONT}" font-size="15" font-weight="600" font-variant-numeric="tabular-nums">${right}</text>
</svg>`
}

// Um passo no painel: ícone de estado, linha que liga os passos, título e duração.
export function stepSvg(s: Step, n: number, total: number, W: number, now: number, isWorking: boolean): string {
  const SH = 44
  const cx = 12
  const cy = 16
  const color = s.status === 'completed' ? DONE : look.accent
  const icon =
    s.status === 'completed'
      ? `<circle cx="${cx}" cy="${cy}" r="8" fill="${DONE}"/><path d="M${cx - 4} ${cy} l3 3 l5 -6" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
      : s.status === 'in_progress'
        ? `<circle class="${isWorking ? 'run' : ''}" cx="${cx}" cy="${cy}" r="8" fill="${look.accent}" opacity=".3"/><circle cx="${cx}" cy="${cy}" r="4" fill="${look.accent}"/>`
        : `<circle cx="${cx}" cy="${cy}" r="7" fill="none" stroke="#8a8a8a" stroke-width="1.4"/>`
  const line = n < total - 1 ? `<rect x="${cx - 0.75}" y="${cy + 9}" width="1.5" height="${SH - cy - 9}" fill="${s.status === 'completed' ? DONE : '#8a8a8a'}" opacity="${s.status === 'completed' ? 0.8 : 0.35}"/>` : ''
  const dur = s.startedAt === null ? '' : fmtDur((s.endedAt ?? now) - s.startedAt)
  const title = fit(s.title, 14, W - 32 - 60)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${SH}" viewBox="0 0 ${W} ${SH}">${STYLE}
${line}${icon}
<text class="${s.status === 'pending' ? 'm' : 't'}" x="30" y="${cy + 4.5}" font-family="${FONT}" font-size="14" font-weight="${s.status === 'in_progress' ? 600 : 400}">${xml(title)}</text>
<text class="m" x="${W - 4}" y="${cy + 4.5}" text-anchor="end" font-family="${FONT}" font-size="11.5" font-variant-numeric="tabular-nums" fill="${color}">${dur}</text>
</svg>`
}

const hhmm = (t: number) => {
  const d = new Date(t)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export const fmtDur = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m}min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

// Progresso geral: passos feitos, com o passo atual contando pela metade.
export const percent = (p: Plan) =>
  p.finishedAt !== null ? 100 : Math.round(((doneCount(p) + (p.steps.some(s => s.status === 'in_progress') ? 0.5 : 0)) / Math.max(1, p.steps.length)) * 100)

// Tempo para fechar: média dos passos já feitos vezes o que falta. Null até o primeiro passo terminar.
export function eta(p: Plan, now: number): number | null {
  if (p.finishedAt !== null) return 0
  const done = p.steps.filter(s => s.status === 'completed' && s.startedAt !== null && s.endedAt !== null)
  if (done.length === 0) return null
  const avg = done.reduce((t, s) => t + (s.endedAt! - s.startedAt!), 0) / done.length
  const cur = p.steps.find(s => s.status === 'in_progress')
  const pending = p.steps.filter(s => s.status === 'pending').length
  return avg * pending + (cur?.startedAt ? Math.max(avg * 0.2, avg - (now - cur.startedAt)) : 0)
}
export const etaText = (p: Plan, now: number) => {
  if (p.auto && p.finishedAt === null) return 'Passos automáticos, sem estimativa'
  const t = eta(p, now)
  return p.finishedAt !== null ? 'Concluído' : t === null ? 'Calculando o tempo' : `Faltam ~${fmtDur(t)}`
}

// A rodinha: anel com a porcentagem no meio. size 30 na faixa, 56 no painel.
export function ringSvg(pct: number, size: number, isDone: boolean): string {
  const r = size / 2 - (size > 40 ? 5 : 3), c = 2 * Math.PI * r, w = size > 40 ? 6 : 3.5
  const color = isDone ? DONE : look.accent
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#8a8a8a" stroke-opacity=".25" stroke-width="${w}"/>
<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"
 stroke-dasharray="${((c * pct) / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
<text x="50%" y="50%" dy=".35em" text-anchor="middle" font-family="${FONT}" font-size="${size > 40 ? (pct >= 100 ? 12 : 14) : pct >= 100 ? 6.5 : 8}" font-weight="600" fill="${color}">${pct}%</text>
</svg>`
}

const textBar = (p: Plan, width: number) =>
  p.steps.map(s => (s.status === 'completed' ? '█' : s.status === 'in_progress' ? '▓' : '░').repeat(Math.max(1, Math.floor(width / p.steps.length)))).join('')

export async function togglePane($: EngineInterface, isOpen: { value: boolean }) {
  if (isOpen.value) {
    isOpen.value = false
    await $.ui.close({ id: PASSOS })
  } else {
    isOpen.value = true
    await $.ui.open({ id: PASSOS, title: 'Passo a passo', columns: 56 })
  }
  $.ui.invalidate('ui.render')
}

// O painel: todos os passos, com duração, e as ações do passo atual. Null sem tarefa.
export async function stepsView($: EngineInterface, e: PaneEvent) {
    const ui = $.ui.resolve(e)
    const { Box, Text } = ui
    const p = await read($, plan)
    if (p === null) return null
    const list = await read($, acts)
    const now = await $.clock.now()
    const cur = currentIndex(p)
    const W = Math.max(220, Math.min(900, (e.props.bodyColumns || 60) * 8 - 32))
    const hasSvg = e.surface !== 'terminal' && 'Svg' in ui
    return (
      <Box flexDirection="column">
        <Box flexDirection="row" alignItems="center" columnGap={2}>
          {hasSvg && 'Svg' in ui && !(p.auto && p.finishedAt === null) && <ui.Svg source={ringSvg(percent(p), 56, p.finishedAt !== null)} alt={`${percent(p)}% feito`} width={56} height={56} />}
          <Box flexDirection="column">
            <Text bold>{p.finishedAt !== null ? 'Tudo pronto' : `Passo ${cur + 1} de ${p.steps.length}`}{hasSvg ? '' : `  ·  ${percent(p)}%`}</Text>
            <Text dimColor>{etaText(p, now)}  ·  {fmtDur((p.finishedAt ?? now) - p.startedAt)} até agora</Text>
          </Box>
        </Box>
        {hasSvg && 'Svg' in ui && (
          <Box marginTop={1} marginBottom={2}>
            <ui.Svg source={rowSvg(p, W, isWorking)} alt={`${doneCount(p)} de ${p.steps.length} passos feitos`} width={W} height={H} />
          </Box>
        )}
        {!hasSvg && <Box marginBottom={1}><Text color={look.accent}>{textBar(p, 24)} {doneCount(p)}/{p.steps.length}</Text></Box>}
        {p.steps.map((s, n) => (
          <Box flexDirection="column">
            {hasSvg && 'Svg' in ui ? (
              <ui.Svg source={stepSvg(s, n, p.steps.length, W, now, isWorking)} alt={`${n + 1}. ${s.title}: ${s.status}`} width={W} height={44} />
            ) : (
              <Text dimColor={s.status === 'pending'} bold={s.status === 'in_progress'}>
                {s.status === 'completed' ? '✓' : s.status === 'in_progress' ? '●' : '○'} {s.title}
              </Text>
            )}
            {n === cur &&
              list
                .filter(a => a.step === n)
                .slice(-8)
                .map(a => (
                  <Box flexDirection="row" gap={2} paddingLeft={4}>
                    <Text dimColor>{hhmm(a.at)}</Text>
                    <Text dimColor wrap="truncate-end">{cap(a.text)}</Text>
                  </Box>
                ))}
            {n === cur && <Box height={1} />}
          </Box>
        ))}
      </Box>
    )
}

// ---------------------------------------------------------------------------

let isWorking = false
export const isOpen = { value: false }
// Fechou o painel durante este plano: não reabre sozinho até o próximo.
let closedThisPlan = false

// Chamadas a partir dos ganchos do arquivo principal (o mesmo evento não pode ser registrado duas vezes).
export async function progressSessionStart($: EngineInterface) {
  await $.command.register({ name: 'passos', description: 'Abre ou fecha o painel do passo a passo da tarefa atual' })
}

export async function progressPromptSubmit($: EngineInterface) {
  const p = await read($, plan)
  if (p?.finishedAt != null) {
    closedThisPlan = false
    await update($, plan, () => null)
    await update($, acts, () => [])
  }
}

export async function progressTurnComplete($: EngineInterface, agentId: string | undefined) {
  if (agentId !== undefined) return
  isWorking = false
  const now = await $.clock.now()
  await update($, plan, p => (p?.auto && p.finishedAt === null ? finish(p, now) : p))
  $.ui.invalidate('ui.render')
}

export async function progressToolCall($: EngineInterface, tool: string, input: Record<string, unknown>, agentId: string | undefined) {
  const now = await $.clock.now()
  if (tool === PLAN_TOOL) {
    await update($, plan, p => applyPlan(p, input as PlanInput, now))
    if ((input as PlanInput).items) {
      await update($, acts, () => [])
      if (agentId === undefined && !isOpen.value && !closedThisPlan) {
        isOpen.value = true
        await $.ui.open({ id: PASSOS, title: 'Passo a passo', columns: 56 }).catch(() => { isOpen.value = false })
        $.ui.invalidate('ui.render')
      }
    }
  } else if (tool === WRAP_TOOL) {
    await update($, plan, p => (p === null ? p : finish(p, now)))
  } else if (agentId === undefined) {
    const ph = phase(tool, input)
    if (ph !== null) await update($, plan, p => autoStep(p, ph, now))
    const text = describe(tool, input)
    const p = await read($, plan)
    if (text !== null && p !== null) await update($, acts, list => [...list, { at: now, step: currentIndex(p), text }].slice(-80))
  }
}

export function registerProgress(on: On) {
  on('command.run', { command: 'passos' }, async $ => {
    await togglePane($, isOpen)
    return { text: isOpen.value ? 'Painel do passo a passo aberto.' : 'Painel fechado.' }
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) isWorking = true
    return next(e)
  })

  // A barra acima do prompt.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const p = await read($, plan)
    if (p === null || p.steps.length === 0 || e.props.hasSurvey) return next(e)
    const drawn = await Promise.resolve(next(e)).catch(() => null)
    const below = drawn && typeof drawn === 'object' && (drawn as { type?: string }).type !== 'engine' ? drawn : null
    const ui = $.ui.resolve(e)
    const { Box, Text, Button } = ui
    const list = await read($, acts)
    const last: Act | undefined = list[list.length - 1]
    const now = await $.clock.now()
    const i = currentIndex(p)
    const step = p.steps[i]
    const activity =
      p.finishedAt !== null
        ? `Concluído em ${fmtDur(p.finishedAt - p.startedAt)}`
        : [etaText(p, now), last && last.step === i ? `Agora: ${last.text}` : null, step?.startedAt ? `Neste passo há ${fmtDur(now - step.startedAt)}` : null]
            .filter(Boolean)
            .join('  ·  ')
    const buttons = (
      <Box flexDirection="row" gap={1}>
        <Button key="passos" label={isOpen.value ? 'Fechar painel' : 'Abrir painel'} variant="secondary" onPress={() => togglePane($, isOpen)} />
        {p.finishedAt !== null && <Button key="passos-x" label="Dispensar" plain dimColor onPress={() => update($, plan, () => null)} />}
      </Box>
    )

    if (e.surface !== 'terminal' && 'Svg' in ui) {
      const { Svg } = ui
      const W = Math.max(240, Math.min(1100, (e.props.bodyColumns || 100) * 8 - 220))
      // Com o painel aberto, a atividade já aparece lá: a faixa fica numa linha só.
      return (
        <Box flexDirection="column" rowGap={1}>
          <Box flexDirection="row" alignItems="center" columnGap={2} paddingX={1}>
            {!(p.auto && p.finishedAt === null) && <Svg source={ringSvg(percent(p), 30, p.finishedAt !== null)} alt={`${percent(p)}% feito`} width={30} height={30} />}
            <Svg source={rowSvg(p, W, isWorking)} alt={`Passo ${i + 1} de ${p.steps.length}: ${step?.title ?? ''}`} width={W} height={H} />
            {buttons}
          </Box>
          {activity !== '' && !isOpen.value && (
            <Box paddingLeft={4}>
              <Text dimColor>{activity}</Text>
            </Box>
          )}
          {below}
        </Box>
      )
    }

    const cols = e.props.bodyColumns || 100
    return (
      <Box flexDirection="column">
        <Box flexDirection="row" gap={2}>
          <Text color={p.finishedAt !== null ? GOOD : look.accent}>●</Text>
          <Box width={Math.min(36, Math.floor(cols / 3))} flexShrink={0}>
            <Text wrap="truncate-end">{p.finishedAt !== null ? 'Tudo pronto' : (step?.title ?? '')}</Text>
          </Box>
          <Text color={p.finishedAt !== null ? GOOD : look.accent}>{textBar(p, Math.max(8, Math.min(32, cols - 60)))}</Text>
          <Text bold>{doneCount(p)}/{p.steps.length}{p.auto && p.finishedAt === null ? '' : `  ${percent(p)}%`}</Text>
          {buttons}
        </Box>
        {activity !== '' && <Text dimColor>  {activity}</Text>}
        {below}
      </Box>
    )
  })

  on('ui.close', async ($, e, next) => {
    if ((e as { id?: string }).id === PASSOS || (e as { requestId?: string }).requestId === PASSOS) {
      isOpen.value = false
      closedThisPlan = true
      $.ui.invalidate('ui.render')
    }
    return next(e)
  })
}

// Mascote original do painel: um bichinho que dança enquanto trabalho e balança devagar parado.
export function dancerSvg(isWorking: boolean, isDone: boolean): string {
  const speed = isWorking ? 0.7 : 2.6
  const body = isDone ? DONE : look.accent
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
<style>
.b{transform-box:fill-box;transform-origin:50% 100%;animation:hop ${speed}s ease-in-out infinite}
.al{transform-box:fill-box;transform-origin:100% 50%;animation:wl ${speed}s ease-in-out infinite}
.ar{transform-box:fill-box;transform-origin:0% 50%;animation:wr ${speed}s ease-in-out infinite}
.e{animation:blink 4s infinite}
.sh{fill:#000;opacity:.12}
@keyframes hop{0%,100%{transform:translateY(0) rotate(-6deg) scaleY(1)}25%{transform:translateY(-7px) rotate(0) scaleY(1.04)}50%{transform:translateY(0) rotate(6deg) scaleY(.94)}75%{transform:translateY(-7px) rotate(0) scaleY(1.04)}}
@keyframes wl{0%,100%{transform:rotate(30deg)}50%{transform:rotate(-40deg)}}
@keyframes wr{0%,100%{transform:rotate(40deg)}50%{transform:rotate(-30deg)}}
@keyframes blink{0%,94%,100%{opacity:1}96%{opacity:0}}
@media (prefers-reduced-motion: reduce){.b,.al,.ar,.e{animation:none}}
</style>
<ellipse class="sh" cx="32" cy="59" rx="14" ry="3"/>
<g class="b">
<rect class="al" x="6" y="30" width="12" height="5" rx="2.5" fill="${body}"/>
<rect class="ar" x="46" y="30" width="12" height="5" rx="2.5" fill="${body}"/>
<path d="M18 56 Q16 22 32 18 Q48 22 46 56 Z" fill="${body}"/>
<path d="M24 20 L22 10 L29 17 Z M40 20 L42 10 L35 17 Z" fill="${body}"/>
<g class="e"><circle cx="27" cy="33" r="2.6" fill="#1f1f1f"/><circle cx="37" cy="33" r="2.6" fill="#1f1f1f"/></g>
<path d="M28 40 Q32 ${isDone ? 46 : 43} 36 40" stroke="#1f1f1f" stroke-width="1.8" fill="none" stroke-linecap="round"/>
<circle cx="23" cy="39" r="2" fill="#fff" opacity=".35"/><circle cx="41" cy="39" r="2" fill="#fff" opacity=".35"/>
</g>
</svg>`
}

export const isBusy = () => isWorking

export async function planStatus($: EngineInterface): Promise<'none' | 'running' | 'done'> {
  const p = await read($, plan)
  return p === null ? 'none' : p.finishedAt !== null ? 'done' : 'running'
}
