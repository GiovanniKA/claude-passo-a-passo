import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { applyPlan, autoStep, describe as say, phase } from './progress'

const BAND = {
  plugin: 'giovanni-kit',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 6, bodyColumns: 100, scroll: { offset: 0, bodyRows: 6 }, view: {} },
} as const

function engine(on: On) {
  on('command.register', () => ({ value: { command: 'x' } }))
  on('tool.register', () => ({ value: { tool: 'x' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  let t = Date.UTC(2026, 10, 16, 23, 0)
  on('clock.now', () => ({ value: (t += 30_000) }))
  on('env.get', () => ({ value: '/home/teste' }))
  on('fs.exists', () => ({ value: true }))
  on('ui.open', () => ({ value: { isPlaced: true } }) as never)
  on('store.get', () => ({ value: undefined }) as never)
  on('prompt.compose', () => ({ sections: [] }))
}

const PLAN = 'mcp__ccd_turn__update_plan'
const items = [
  { content: 'Ler o guia', status: 'in_progress' },
  { content: 'Escrever o mod', status: 'pending' },
  { content: 'Testar', status: 'pending' },
]

test('o plano segue items, advance, done/start e o wrap_up', () => {
  let p = applyPlan(null, { items: items as never }, 0)
  expect(p?.steps.map(s => s.status)).toEqual(['in_progress', 'pending', 'pending'])
  p = applyPlan(p, { advance: true }, 10)
  expect(p?.steps.map(s => s.status)).toEqual(['completed', 'in_progress', 'pending'])
  expect(p?.steps[0]?.endedAt).toBe(10)
  p = applyPlan(p, { done: [2], start: 3 }, 20)
  expect(p?.steps.map(s => s.status)).toEqual(['completed', 'completed', 'in_progress'])
})

test('a ação atual vira frase em português', () => {
  expect(say('Edit', { file_path: '/a/b/register.tsx' })).toBe('editando register.tsx')
  expect(say('Bash', { command: 'npm test', description: 'Rodar os testes' })).toBe('rodando: Rodar os testes')
  expect(say(PLAN, {})).toBeNull()
})

test('a faixa mostra o passo atual, a contagem e o que estou fazendo', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: PLAN, items } as never)
  await $.tool.call({ tool: PLAN, advance: true } as never)
  await $.tool.call({ tool: 'Edit', file_path: '/p/register.tsx', old_string: 'a', new_string: 'b' })

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /Escrever o mod/ }))?.text).toBe('Escrever o mod')
  expect((await ui.find({ type: 'Text', text: /^1\/3/ }))?.text).toBe('1/3  50%')
  expect((await ui.find({ type: 'Text', text: /Agora:/ }))?.text).toMatch(/Agora: editando register\.tsx/)
  await ui.unmount()

  await $.tool.call({ tool: 'mcp__ccd_turn__wrap_up', recap: 'ok' } as never)
  const done = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await done.find({ type: 'Text', text: /Tudo pronto/ }))?.text).toBe('Tudo pronto')
  expect((await done.find({ type: 'Text', text: /^3\/3/ }))?.text).toBe('3/3  100%')
  await done.unmount()
})

test('no desktop a barra é um SVG com o passo atual no texto alternativo', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: PLAN, items } as never)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const svg = await ui.find({ type: 'Svg' })
  expect(svg).toBeDefined()
  await ui.unmount()
})

test('sem lista do Claude, cada fase de trabalho vira um passo', () => {
  let p = autoStep(null, phase('Read', { file_path: '/a.ts' })!, 1)
  p = autoStep(p, phase('Grep', { pattern: 'x' })!, 2)
  p = autoStep(p, phase('Edit', { file_path: '/a.ts' })!, 3)
  p = autoStep(p, phase('Bash', { command: 'npm test' })!, 4)
  expect(p?.auto).toBe(true)
  expect(p?.steps.map(s => s.title)).toEqual(['Lendo e pesquisando', 'Editando arquivos', 'Testando'])
  expect(p?.steps.map(s => s.status)).toEqual(['completed', 'completed', 'in_progress'])
  const real = applyPlan(p, { items: [{ content: 'Passo real', status: 'in_progress' }] }, 5)
  expect(real?.auto).toBeUndefined()
  expect(autoStep(real, 'Editando arquivos', 6)).toBe(real)
})
