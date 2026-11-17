import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const PANE = {
  plugin: 'giovanni-kit',
  component: 'Pane',
  requestId: 'giovanni-kit-relatorio',
  props: {
    title: 'Enquanto você estava fora',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

function engine(on: On) {
  on('command.register', () => ({ value: { command: 'x' } }))
  on('tool.register', () => ({ value: { tool: 'mcp__giovanni-kit__decisao_pendente' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  on('classic.Stop', () => ({}))
  let t = Date.UTC(2026, 10, 16, 23, 0)
  on('clock.now', () => ({ value: (t += 60_000) }))
  on('env.get', () => ({ value: '/home/teste' }))
  on('fs.exists', () => ({ value: false }))
  on('store.get', () => ({ value: undefined }) as never)
  on('prompt.compose', () => ({ sections: [] }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
}

test('modo ausente: /fora registra o trabalho e /voltei mostra o relatório', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const fora = await $.command.run({ command: 'fora', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 100 } })
  expect(fora.text).toMatch(/Modo ausente ligado/)
  const composed = await $.prompt.compose({ model: 'claude-opus-5-5', promptModel: 'claude-opus-5-5', surfaces: ['desktop'], tools: [], outputStyle: null, traits: [] })
  expect(composed.sections.some(x => x.id === 'giovanni-kit:fora' && /AUSENTE/.test(x.text))).toBe(true)

  await $.tool.call({ tool: 'Edit', file_path: '/p/app.ts', old_string: 'a', new_string: 'b' })
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  await $.tool.call({ tool: 'mcp__giovanni-kit__decisao_pendente', pergunta: 'Cor do botão?', opcoes: ['azul', 'verde'] } as never)

  const voltei = await $.command.run({ command: 'voltei', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 100 } })
  expect(voltei.text).toMatch(/1 arquivos editados, 1 comandos, 1 decisões/)

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /Cor do botão/ }))?.text).toBe('1. Cor do botão?')
    expect((await ui.find({ type: 'Text', text: /Recomendado/ }))?.text).toMatch(/azul/)
    expect((await ui.find({ type: 'Text', text: /app\.ts/ }))?.text).toBe('/p/app.ts')
    await ui.unmount()
  }
})

test('checklist de pronto: editou código sem testar, o Stop pede o teste', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.prompt.submit({ text: 'arruma o botão', wait: false, origin: { kind: 'composer' } })
  await $.tool.call({ tool: 'Edit', file_path: '/p/app.ts', old_string: 'a', new_string: 'b' })

  const blocked = await $.classic.Stop({ stop_hook_active: false })
  expect(blocked.block).toMatch(/Checklist de pronto/)

  const again = await $.classic.Stop({ stop_hook_active: true })
  expect(again.block).toBeUndefined()
})

test('checklist de pronto: com teste rodado, ou só editando texto, não pede nada', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.prompt.submit({ text: 'arruma o botão', wait: false, origin: { kind: 'composer' } })
  await $.tool.call({ tool: 'Edit', file_path: '/p/app.ts', old_string: 'a', new_string: 'b' })
  await $.tool.call({ tool: 'Bash', command: 'npm test' })
  expect((await $.classic.Stop({ stop_hook_active: false })).block).toBeUndefined()

  await $.prompt.submit({ text: 'atualiza o readme', wait: false, origin: { kind: 'composer' } })
  await $.tool.call({ tool: 'Edit', file_path: '/p/README.md', old_string: 'a', new_string: 'b' })
  expect((await $.classic.Stop({ stop_hook_active: false })).block).toBeUndefined()
})

const BAND = {
  plugin: 'giovanni-kit',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, bodyColumns: 100, scroll: { offset: 0, bodyRows: 6 }, view: {} },
} as const

test('faixa: dica de skill guardada e economia da sessão', async ($, on) => {
  engine(on)
  on('session.usage', () => ({
    value: { startedAt: 0, context: { window: 200000, tokens: 150000, percent: 75 }, rateLimits: [{ kind: 'five_hour', percentUsed: 40 }, { kind: 'seven_day', percentUsed: 12 }], cost: { usd: 1.5 } },
  }))
  on('turn.complete', () => ({ text: 'ok' }))
  on('ui.toast', () => ({ value: undefined }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: 'video 16 0\nstrix 9 0\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.prompt.submit({ text: 'quero editar um vídeo curto', wait: false, origin: { kind: 'composer' } })
  await $.turn.complete({ answer: 'ok', durationMs: 1000, isAborted: false, turnId: 't1', reason: 'end_turn' } as never)

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text', text: /guardadas/ }))?.text).toBe('As skills de vídeo estão guardadas.')
    expect((await ui.find({ type: 'Text', text: /cheio/ }))?.text).toBe('Contexto 75% cheio')
    // custo e limite folgado ficam fora da faixa (vão para o painel)
    expect(await ui.find({ type: 'Text', text: /US\$/ })).toBeUndefined()
    expect((await ui.find({ type: 'Text', text: /Limite 5h/ }))?.text).toBe('Limite 5h 40%')
    expect((await ui.find({ type: 'Text', text: /Semanal/ }))?.text).toBe('Semanal 12%')
    await ui.unmount()
  }

  for (const surface of ['terminal', 'desktop'] as const) {
    const pane = await $.ui.mount({
      plugin: 'giovanni-kit',
      component: 'Pane',
      requestId: 'giovanni-kit-passos',
      surface,
      props: { title: 'Passo a passo', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
    })
    expect((await pane.find({ type: 'Text', text: /Custo desta conversa/ }))?.text).toBe('Custo desta conversa: US$ 1,50')
    expect((await pane.find({ type: 'Text', text: /^Limite 5h$/ }))?.text).toBe('Limite 5h')
    expect(await pane.find({ type: 'Text', text: /Código editado/ })).toBeDefined()
    await pane.unmount()
  }
})

test('limites: leitura com um só limite mantém o outro; skills usadas vão para a aba Em uso', async ($, on) => {
  engine(on)
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000, percent: 10 }, rateLimits: [] } }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('store.set', () => ({ value: undefined }) as never)
  on('process.run', () => ({ value: { exitCode: 0, stdout: 'ponytail\nbrainstorming\n', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.session.measure({ context: { window: 200000, percent: 10 }, rateLimits: [{ kind: 'five_hour', percentUsed: 40 }, { kind: 'seven_day', percentUsed: 12 }], changed: ['rateLimits'] } as never)
  await $.session.measure({ context: { window: 200000, percent: 11 }, rateLimits: [{ kind: 'five_hour', percentUsed: 55 }], changed: ['rateLimits'] } as never)
  await $.tool.call({ tool: 'Skill', skill: 'ponytail:ponytail' } as never)

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /Limite 5h/ }))?.text).toBe('Limite 5h 55%')
  expect((await ui.find({ type: 'Text', text: /Semanal/ }))?.text).toBe('Semanal 12%')
  await ui.unmount()

  const props = { title: 'Passo a passo', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 60 }, view: {} } as const
  let pane = await $.ui.mount({ plugin: 'giovanni-kit', component: 'Pane', requestId: 'giovanni-kit-passos', surface: 'desktop', props })
  await pane.press({ key: 'expandir' })
  expect((await pane.find({ type: 'Text', text: /^ponytail:ponytail$/ }))?.text).toBe('ponytail:ponytail')
  await pane.unmount()
  pane = await $.ui.mount({ plugin: 'giovanni-kit', component: 'Pane', requestId: 'giovanni-kit-passos', surface: 'desktop', props })
  await pane.press({ key: 'tab-livres' })
  expect((await pane.find({ type: 'Text', text: /brainstorming/ }))?.text).toBe('brainstorming')
  await pane.unmount()
})
