import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Away, Eco, Entry, Limit, Report, UsedSkill } from '../types'
import {
  PASSOS,
  dancerSvg,
  isBusy,
  isOpen,
  planStatus,
  progressPromptSubmit,
  progressSessionStart,
  progressToolCall,
  progressTurnComplete,
  registerProgress,
  stepsView,
  togglePane,
} from './progress'
import { GOOD, clearOldTheme, look, usageColor } from './colors'

const PANE = 'giovanni-kit-relatorio'

const away = atom({ plugin: 'giovanni-kit', key: 'away' } as const, null)
const log = atom({ plugin: 'giovanni-kit', key: 'log' } as const, [], { shape: 'log-2' })
const report = atom({ plugin: 'giovanni-kit', key: 'report' } as const, null, { shape: 'report-2' })
const eco = atom({ plugin: 'giovanni-kit', key: 'eco' } as const, null, { shape: 'eco-3' })
const usedSkills = atom({ plugin: 'giovanni-kit', key: 'usedSkills' } as const, [], { shape: 'skills-1' })
const hint = atom({ plugin: 'giovanni-kit', key: 'hint' } as const, null)

// Grupos guardados em ~/.claude/skills-off: palavra-chave no pedido -> skill que prova que o grupo está ligado.
const GROUPS = [
  { group: 'video', probe: 'hyperframes', re: /\b(v[ií]deos?|reels?|shorts?|hyperframes|legendas?|captions?|motion)\b/i },
  { group: 'apify', probe: 'apify-ultimate-scraper', re: /\b(scrap\w*|raspa\w*|apify|crawler|coletar dados)\b/i },
  { group: 'strix', probe: 'penetration-testing-with-strix', re: /\b(pentest\w*|vulnerabilidades?|owasp|strix|invas[aã]o)\b/i },
]

const CODE_FILE = /\.(tsx?|jsx?|mjs|cjs|py|swift|kt|go|rs|rb|php|vue|svelte|css|scss|html|sql)$/i
const TEST_CMD = /\b(npm (run )?test|pnpm test|yarn test|bun test|vitest|jest|pytest|go test|cargo test|swift test|xcodebuild test|playwright test|claude plugin test)\b/
const PRACTICAL_CMD = /\b(npm run (dev|start|preview)|pnpm (dev|start)|python3? [\w./-]+\.py|node [\w./-]+\.m?js|curl\s+\S*localhost|playwright-cli|open http)/
const PRACTICAL_TOOL = /^mcp__(Claude_Browser|Claude_Code_iOS_Simulator|claude-in-chrome)__/

const AWAY_RULES = `O dono está AUSENTE (modo /fora). Regras enquanto ele não volta:
- Faça o máximo possível sozinho, em branches separadas, com testes e revisão. Não pare para pedir aprovação de coisas já combinadas.
- Decisões que só ele pode tomar (gosto, produto, algo destrutivo, dinheiro, push ou merge na main) NÃO bloqueiam o trabalho: registre cada uma com a ferramenta mcp__giovanni-kit__decisao_pendente, de preferência com opções, e siga com o resto.
- Nunca faça push ou merge na main, nem apague dados, sem ele.
- Ao terminar, deixe um resumo curto do que foi feito e do que ficou para ele.`

const fmtTime = (ms: number) => new Date(ms).toTimeString().slice(0, 5)
const fmtUsd = (n: number) => `US$ ${n.toFixed(2).replace('.', ',')}`

const LIMIT_NAME: Record<string, string> = { five_hour: 'Limite 5h', seven_day: 'Semanal', spend_limit: 'Limite de gasto' }
const SHOWN_LIMITS = ['five_hour', 'seven_day']
const GROUP_NAME: Record<string, string> = { video: 'vídeo', apify: 'scraping', strix: 'segurança' }
// O que há em cada grupo guardado, com uma frase em português, para decidir se vale ligar num projeto.
const GROUP_SKILLS: Record<string, [string, string][]> = {
  video: [
    ['hyperframes', 'Porta de entrada: monta vídeos a partir de HTML e escolhe a skill certa para o pedido.'],
    ['hyperframes-core', 'Regras de estrutura de um projeto de vídeo: cenas, tempo e trilhas.'],
    ['hyperframes-animation', 'Animações, transições entre cenas e técnicas de motion design.'],
    ['hyperframes-creative', 'Direção criativa: paleta, tipografia, narração e roteiro por cenas.'],
    ['hyperframes-keyframes', 'Animação quadro a quadro com pontos-chave.'],
    ['hyperframes-audio', 'Trilha, efeitos sonoros e sincronia do som com o vídeo.'],
    ['hyperframes-cli', 'Comandos para criar, pré-visualizar e exportar o vídeo.'],
    ['hyperframes-registry', 'Busca blocos e componentes prontos antes de fazer à mão.'],
    ['hyperframes-studio', 'Editor visual para ajustar o vídeo no navegador.'],
    ['media-use', 'Acha e baixa música, efeitos, imagens, ícones, logos e vozes para o vídeo.'],
    ['general-video', 'Vídeo genérico a partir de um pedido livre.'],
    ['faceless-explainer', 'Transforma texto ou tema em vídeo explicativo sem rosto.'],
    ['motion-graphics', 'Peças curtas de motion graphics, como vinhetas e títulos animados.'],
    ['music-to-video', 'Vídeo no ritmo de uma música: clipe com letra ou slideshow.'],
    ['pr-to-video', 'Transforma um pull request do GitHub em vídeo explicando a mudança.'],
    ['product-launch-video', 'Vídeo de lançamento ou promoção a partir de um site ou roteiro.'],
    ['slideshow', 'Apresentação de imagens em vídeo, com transições.'],
    ['talking-head-recut', 'Põe títulos, legendas e cartões gráficos sobre vídeo de entrevista ou podcast.'],
    ['embedded-captions', 'Legendas animadas embutidas no vídeo.'],
    ['remotion-to-hyperframes', 'Converte um projeto de vídeo feito em Remotion.'],
    ['figma', 'Importa telas e marca do Figma para dentro do vídeo.'],
  ],
  apify: [
    ['apify-ultimate-scraper', 'Coleta dados de Instagram, TikTok, YouTube, Google Maps e outros sites.'],
    ['apify-actor-development', 'Cria e publica robôs de coleta (Actors) próprios.'],
    ['apify-actorization', 'Transforma um projeto existente num robô que roda na nuvem da Apify.'],
    ['apify-integration-development', 'Integra um produto com a Apify (Zapier, n8n, plugins de IA).'],
    ['apify-generate-output-schema', 'Antiga; foi substituída pela apify-actor-development.'],
  ],
  strix: [
    ['penetration-testing-with-strix', 'Teste de invasão completo em site, API, código ou domínio.'],
    ['web-app-penetration-testing', 'Ataca um site no ar ou em teste para achar falhas reais.'],
    ['api-security-testing', 'Testa a segurança de uma API (REST, GraphQL ou gRPC).'],
    ['find-security-vulnerabilities-in-code', 'Lê o código-fonte e aponta falhas de segurança.'],
    ['fix-security-vulnerabilities-with-strix', 'Corrige as falhas encontradas, pela causa e não pelo sintoma.'],
    ['owasp-top-10-testing', 'Testa as 10 falhas web mais comuns da lista OWASP.'],
    ['application-security-testing', 'Decide qual teste de segurança cada parte do produto precisa.'],
    ['ci-security-scanning-with-strix', 'Roda o teste de segurança em todo pull request, no CI.'],
    ['managed-pentesting-with-strix', 'Teste de invasão pela nuvem da Strix, sem Docker local.'],
  ],
  extras: [
    ['diagnosing-superpowers', 'Investiga por que uma sessão com Superpowers deu errado.'],
  ],
}
const GROUP_USE: Record<string, string> = {
  video: 'Para criar vídeos com código.',
  apify: 'Para coletar dados de sites. Cobra por uso.',
  strix: 'Para testar a segurança de algo seu. Precisa de Docker e chave.',
  extras: 'Diagnóstico do próprio Claude.',
}
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const WEEKDAY = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
const resetNote = (l: Limit) => {
  if (!l.resetsAt) return l.kind === 'five_hour' ? 'Zera a cada 5 horas' : 'Zera toda semana'
  const d = new Date(l.resetsAt), t = d.toTimeString().slice(0, 5)
  return l.kind === 'five_hour' ? `Zera às ${t}` : `Zera ${WEEKDAY[d.getDay()]} às ${t}`
}
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const bar = (pct: number) => {
  const full = Math.max(0, Math.min(8, Math.round(pct / 12.5)))
  return '▰'.repeat(full) + '▱'.repeat(8 - full)
}

// Liga um grupo guardado: move as skills de ~/.claude/skills-off/<grupo> para ~/.claude/skills.
async function enableGroup($: EngineInterface, group: string) {
  const home = await $.env.get('HOME')
  if (!home) return
  const run = await $.process.run(
    ['bash', '-c', 'off="$1/.claude/skills-off/$2"; for s in "$off"/*/; do [ -d "$s" ] || continue; n=$(basename "$s"); echo "$n" >> "$off/.members"; [ -e "$1/.claude/skills/$n" ] || mv "$s" "$1/.claude/skills/$n"; done; [ -f "$off/.members" ] && sort -u -o "$off/.members" "$off/.members"; true', 'enable', home, group],
    { timeoutMs: 10000 },
  )
  await update($, hint, () => null)
  $.ui.toast(run.exitCode === 0 ? `Skills de ${GROUP_NAME[group] ?? group} ligadas. Valem a partir da próxima conversa.` : 'Não consegui ligar o grupo. Use /skills on no lugar.')
  await refreshGroups($)
}

// Desliga: devolve para skills-off/<grupo> só as skills listadas em .members.
async function disableGroup($: EngineInterface, group: string) {
  const home = await $.env.get('HOME')
  if (!home) return
  const run = await $.process.run(
    ['bash', '-c', 'off="$1/.claude/skills-off/$2"; [ -f "$off/.members" ] || exit 3; while read -r n; do [ -d "$1/.claude/skills/$n" ] && mv "$1/.claude/skills/$n" "$off/$n"; done < "$off/.members"; true', 'disable', home, group],
    { timeoutMs: 10000 },
  )
  $.ui.toast(run.exitCode === 0 ? `Skills de ${GROUP_NAME[group] ?? group} guardadas. Vale a partir da próxima conversa.` : 'Não sei quais skills são desse grupo. Use /skills off no lugar.')
  await refreshGroups($)
}

const flags = { compacting: false }

// Uso (contexto, custo, limites 5h e semanal). Cada leitura pode trazer só um dos limites:
// o que não veio fica com o último valor conhecido (guardado entre conversas), zerado se a janela já virou.
type Usage = { context: { percent?: number | null }; cost?: { usd?: number } | undefined; rateLimits: readonly { kind: string; percentUsed: number; resetsAt?: string }[] }
function mergeLimits(prev: Limit[], incoming: Usage['rateLimits'], now: number): Limit[] {
  return SHOWN_LIMITS.flatMap(k => {
    const l = incoming.find(x => x.kind === k)
    if (l) return [{ kind: k, percent: l.percentUsed, ...(l.resetsAt ? { resetsAt: l.resetsAt } : {}) }]
    const old = prev.find(x => x.kind === k)
    if (!old) return []
    return [old.resetsAt && Date.parse(old.resetsAt) <= now ? { kind: k, percent: 0 } : old]
  })
}
async function applyUsage($: EngineInterface, u: Usage): Promise<Eco> {
  const now = await $.clock.now()
  const prev = (await read($, eco))?.limits ?? ((await $.store.get('limits').catch(() => undefined)) as Limit[] | undefined) ?? []
  const snap: Eco = { ctx: u.context.percent ?? null, usd: u.cost?.usd ?? null, limits: mergeLimits(prev, u.rateLimits, now) }
  await update($, eco, () => snap)
  if (snap.limits.length > 0) await $.store.set('limits', snap.limits).catch(() => null)
  return snap
}
const snapEco = async ($: EngineInterface) => applyUsage($, await $.session.usage())

// Skills usadas nesta conversa: quem e quantas vezes. Instaladas vêm de ~/.claude/skills.
async function noteSkill($: EngineInterface, name: string) {
  const at = await $.clock.now()
  await update($, usedSkills, list => {
    const old = list.find(x => x.name === name)
    if (old && at - old.at < 5000) return list
    return old ? list.map(x => (x.name === name ? { name, at, count: x.count + 1 } : x)) : [...list, { name, at, count: 1 }]
  })
}
let installedSkills: string[] = []
async function refreshInstalled($: EngineInterface) {
  const home = await $.env.get('HOME')
  if (!home) return
  const run = await $.process.run(['bash', '-c', 'ls -1 "$1/.claude/skills" 2>/dev/null', 'skills', home], { timeoutMs: 10000 })
  installedSkills = run.stdout.split('\n').map(x => x.trim()).filter(Boolean).sort()
  $.ui.invalidate('ui.render')
}

// Roda /compact fora do desenho (o botão não pode esperar o comando).
async function compact($: EngineInterface) {
  flags.compacting = true
  $.clock.after(1, () =>
    $.command.run({ command: 'compact' })
      .catch(() => $.ui.toast('Não consegui compactar. Rode /compact.'))
      .finally(() => { flags.compacting = false }),
  )
}

type GroupInfo = { name: string; stored: number; active: number }
let groupsCache: GroupInfo[] = []

async function refreshGroups($: EngineInterface) {
  const home = await $.env.get('HOME')
  if (!home) return
  const run = await $.process.run(
    ['bash', '-c', 'for d in "$1"/.claude/skills-off/*/; do g=$(basename "$d"); s=$(find "$d" -mindepth 1 -maxdepth 1 -type d | wc -l); a=0; [ -f "$d/.members" ] && while read -r n; do [ -d "$1/.claude/skills/$n" ] && a=$((a+1)); done < "$d/.members"; echo "$g $s $a"; done', 'status', home],
    { timeoutMs: 10000 },
  )
  groupsCache = run.stdout
    .split('\n')
    .map(l => l.trim().split(/\s+/))
    .filter(x => x.length === 3 && x[0])
    .map(([name, stored, active]) => ({ name: name ?? '', stored: Number(stored), active: Number(active) }))
  $.ui.invalidate('ui.render')
}

// Anota no registro do modo ausente (só enquanto ele está ligado).
async function addLog($: EngineInterface, kind: Entry['kind'], text: string) {
  if ((await read($, away)) === null) return
  const at = await $.clock.now()
  await update($, log, list => [...list, { at, kind, text }].slice(-500))
}

export const register: Register = on => {
  registerProgress(on)

  // Rodada atual (reinicia a cada pedido): alimenta o checklist de pronto.
  let edited = false
  let tested = false
  let practical = false
  let warnedCtx = false
  let expanded = false
  const openGroups = new Set<string>()
  let groupsLoaded = false
  let skillTab: 'uso' | 'livres' | 'guardadas' = 'uso'

  on('session.start', async ($, e, next) => {
    await progressSessionStart($)
    await clearOldTheme($).catch(() => null)
    await snapEco($).catch(() => null)
    await $.command.register({ name: 'fora', description: 'Modo ausente: trabalho sozinho e anoto o que ficar para você' })
    await $.command.register({ name: 'voltei', description: 'Sai do modo ausente e mostra o relatório do que foi feito' })
    await $.tool.register({
      name: 'decisao_pendente',
      description:
        'Registra uma decisão que só o dono pode tomar (gosto, produto, algo destrutivo, dinheiro, push na main) enquanto ele está ausente. Use em vez de parar o trabalho; depois siga com o resto.',
      inputSchema: {
        type: 'object',
        properties: {
          pergunta: { type: 'string', description: 'A decisão, em uma frase' },
          opcoes: { type: 'array', items: { type: 'string' }, description: 'Opções sugeridas, a recomendada primeiro' },
        },
        required: ['pergunta'],
      },
    })
    return next(e)
  })

  // Modo ausente: enquanto ligado, as regras entram nas instruções do Claude.
  on('prompt.compose', async ($, e, next) => {
    const r = await next(e)
    if ((await read($, away)) === null) return r
    return { sections: [...r.sections, { id: 'giovanni-kit:fora', text: AWAY_RULES, scope: 'session' as const }] }
  })

  // Limites e contexto empurrados pelo app sempre que mudam.
  on('session.measure', async ($, e, next) => {
    await applyUsage($, e).catch(() => null)
    return next(e)
  })

  // Skill usada (pelo Claude ou por você com /nome).
  on('skill.prompt', async ($, e, next) => {
    await noteSkill($, e.skill).catch(() => null)
    return next(e)
  })

  // /fora [nota]
  on('command.run', { command: 'fora' }, async ($, e) => {
    const since = await $.clock.now()
    const state: Away = { since, note: (e.args ?? '').trim() }
    await update($, away, () => state)
    await update($, log, () => [])
    return { text: `Modo ausente ligado às ${fmtTime(since)}. Vou trabalhar sozinho e anotar o que ficar para você. Use /voltei quando chegar.` }
  })

  // /voltei
  on('command.run', { command: 'voltei' }, async $ => {
    const state = await read($, away)
    if (state === null) return { text: 'O modo ausente não estava ligado.' }
    const until = await $.clock.now()
    const entries = await read($, log)
    const rep: Report = { since: state.since, until, entries }
    await update($, report, () => rep)
    await update($, away, () => null)
    void $.ui.open({ id: PANE, title: 'Enquanto você estava fora' })
    const n = (k: Entry['kind']) => entries.filter(x => x.kind === k).length
    const files = new Set(entries.filter(x => x.kind === 'edit').map(x => x.text)).size
    return {
      text: `Bem-vindo de volta. Das ${fmtTime(state.since)} às ${fmtTime(until)}: ${files} arquivos editados, ${n('bash')} comandos, ${n('decisao')} decisões esperando você. O relatório está no painel.`,
    }
  })

  // A ferramenta que o Claude usa para deixar decisões para depois.
  on('tool.call', { tool: /^mcp__giovanni-kit__decisao_pendente$/ }, async ($, e) => {
    const input = e as unknown as { pergunta?: string; opcoes?: string[] }
    const at = await $.clock.now()
    const entry: Entry = { at, kind: 'decisao', text: input.pergunta ?? '?', opcoes: input.opcoes ?? [] }
    await update($, log, list => [...list, entry].slice(-500))
    return { result: 'Anotado para o dono decidir quando voltar. Siga com o restante do trabalho.' }
  })

  // Observa as ferramentas: registro do modo ausente + checklist de pronto. Nunca bloqueia nada.
  on('tool.call', async ($, e, next) => {
    const tool = String(e.tool)
    await progressToolCall($, tool, e as unknown as Record<string, unknown>, (e as { agentId?: string }).agentId)
    const input = e as unknown as { file_path?: string; notebook_path?: string; command?: string }
    const path = input.file_path ?? input.notebook_path
    if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool) && path) {
      if (CODE_FILE.test(path)) edited = true
      await addLog($, 'edit', path)
    } else if (tool === 'Bash' && input.command) {
      if (TEST_CMD.test(input.command)) tested = true
      if (PRACTICAL_CMD.test(input.command)) practical = true
      await addLog($, 'bash', (input.command.split('\n')[0] ?? '').slice(0, 100))
    } else if (tool === 'Skill' && typeof (e as { skill?: unknown }).skill === 'string') {
      await noteSkill($, (e as unknown as { skill: string }).skill)
    } else if (PRACTICAL_TOOL.test(tool)) {
      practical = true
    }
    return next(e)
  })

  // Novo pedido: zera a rodada e procura dica de skill guardada.
  on('prompt.submit', async ($, e, next) => {
    await progressPromptSubmit($)
    edited = tested = practical = false
    let tip: string | null = null
    const g = GROUPS.find(x => x.re.test(e.text))
    if (g) {
      const home = await $.env.get('HOME')
      const isOn = home ? await $.fs.exists(`${home}/.claude/skills/${g.probe}`) : true
      if (!isOn) tip = g.group
    }
    await update($, hint, () => tip)
    return next(e)
  })

  // Checklist de pronto: editou código e não testou nem rodou um caso real? Pede antes de encerrar (uma vez).
  on('classic.Stop', async ($, e, next) => {
    const r = await next(e)
    if (r.block || e.stop_hook_active || !edited || tested || practical) return r
    return {
      ...r,
      block:
        'Checklist de pronto (giovanni-kit): você editou código nesta rodada mas não rodou testes nem um caso prático real. Rode os testes e um caso real e mostre o resultado. Se não houver como, diga claramente por quê.',
    }
  })

  // Economia: fotografia do uso ao fim de cada rodada principal.
  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    await progressTurnComplete($, e.agentId)
    if (e.agentId !== undefined) return r
    const snap = await snapEco($)
    if ((snap.ctx ?? 0) >= 80 && !warnedCtx) {
      warnedCtx = true
      $.ui.toast('Contexto acima de 80%: um /compact agora economiza nas próximas mensagens.')
    }
    return r
  })

  // Faixa acima do prompt, no padrão dos mods de referência: uma linha por assunto,
  // medidores ▰▱ em cor apagada, botão com atalho, e a faixa de outros mods mantida embaixo.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || e.props.isCollapsed) return next(e)
    const [a, s, group, entries] = [await read($, away), await read($, eco), await read($, hint), await read($, log)]
    const ctx = s?.ctx == null ? null : Math.round(s.ctx)
    // Economia só sobe para a faixa quando aperta; o resto fica no painel expandido.
    const isTight = (ctx ?? 0) >= 70 || (s?.limits ?? []).some(l => l.percent >= 70)
    if (a === null && s === null && group === null) return next(e)
    const drawn = await Promise.resolve(next(e)).catch(() => null)
    // O desktop descarta uma faixa que aninha o espaço reservado do próprio Claude Code.
    const theirs = drawn && typeof drawn === 'object' && (drawn as { type?: string }).type !== 'engine' ? drawn : null
    const { Box, Text, Button } = $.ui.resolve(e)

    const noPlan = (await planStatus($)) === 'none'
    const canCompact = ctx !== null && !e.props.isWorking && !flags.compacting
    const edits = new Set(entries.filter(x => x.kind === 'edit').map(x => x.text)).size
    const decisions = entries.filter(x => x.kind === 'decisao').length

    return (
      <Box flexDirection="column" rowGap={1}>
        {a !== null && (
          <Box flexDirection="row" alignItems="center" columnGap={2} paddingX={1}>
            <Text color={look.accent} bold>Modo ausente desde {fmtTime(a.since)}</Text>
            <Text dimColor>{plural(edits, 'arquivo', 'arquivos')} · {plural(decisions, 'decisão pendente', 'decisões pendentes')}</Text>
            <Text dimColor>Use /voltei ao chegar</Text>
          </Box>
        )}
        {s !== null && (
          <Box flexDirection="row" alignItems="center" columnGap={3} paddingX={1}>
            {SHOWN_LIMITS.map(k => {
              const l = s.limits.find(x => x.kind === k)
              return l ? (
                <Text color={usageColor(l.percent)}>{LIMIT_NAME[k]} {Math.round(l.percent)}%</Text>
              ) : (
                <Text dimColor>{LIMIT_NAME[k]} --</Text>
              )
            })}
            {ctx !== null && ctx >= 70 && <Text color={usageColor(ctx)}>Contexto {ctx}% cheio</Text>}
            {canCompact && isTight && <Button key="compact" label="Compactar agora" variant="secondary" onPress={() => compact($)} />}
            {noPlan && <Button key="hub" label={isOpen.value ? 'Fechar painel' : 'Abrir painel'} variant="secondary" onPress={() => togglePane($, isOpen)} />}
          </Box>
        )}
        {group !== null && (
          <Box flexDirection="row" alignItems="center" columnGap={2} paddingX={1}>
            <Text dimColor>As skills de {GROUP_NAME[group] ?? group} estão guardadas.</Text>
            <Button key="ligar" label="Ligar" variant="secondary" onPress={() => enableGroup($, group)} />
          </Box>
        )}
        {theirs}
      </Box>
    )
  })

  // Painel da direita: passo a passo em cima; "Expandir" mostra o resto do kit.
  on('ui.render', { component: 'Pane', requestId: PASSOS }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const { Box, Text, Button } = ui
    const hasSvg = e.surface !== 'terminal' && 'Svg' in ui
    const status = await planStatus($)
    const steps = await stepsView($, e)
    const showAll = expanded || steps === null
    if (showAll && !groupsLoaded) {
      groupsLoaded = true
      void refreshGroups($)
      void refreshInstalled($)
    }
    const [a, s, entries] = [await read($, away), await read($, eco), await read($, log)]
    // Paleta única: laranja do Claude nos títulos, verde/amarelo/vermelho do mesmo degradê para estado, cinza para explicação.
    const WARN = usageColor(62)
    const Card = (p: { title: string; hint: string; children?: unknown }) => (
      <Box flexDirection="column" marginTop={1} borderStyle="round" borderColor="inactive" paddingX={2} paddingY={1} rowGap={1}>
        <Box flexDirection="column">
          <Text bold color={look.accent}>{p.title}</Text>
          <Text dimColor size="footnote">{p.hint}</Text>
        </Box>
        {p.children as never}
      </Box>
    )
    const Meter = (p: { label: string; pct: number; note: string }) => (
      <Box flexDirection="row" columnGap={2}>
        <Box width={16}><Text>{p.label}</Text></Box>
        <Text color={usageColor(p.pct)}>{bar(p.pct)}</Text>
        <Box width={5}><Text bold color={usageColor(p.pct)}>{Math.round(p.pct)}%</Text></Box>
        <Text dimColor>{p.note}</Text>
      </Box>
    )
    const Check = (p: { ok: boolean; label: string; note: string }) => (
      <Box flexDirection="row" columnGap={1}>
        <Text color={p.ok ? GOOD : undefined} dimColor={!p.ok}>{p.ok ? '●' : '○'}</Text>
        <Box width={16}><Text dimColor={!p.ok}>{p.label}</Text></Box>
        <Text dimColor>{p.note}</Text>
      </Box>
    )
    const ctx = s?.ctx == null ? null : Math.round(s.ctx)
    const used = await read($, usedSkills)
    const usedBase = new Set(used.map(u => u.name.split(':').pop()))
    const unused = installedSkills.filter(n => !usedBase.has(n))

    return (
      <Box flexDirection="column" paddingX={2} paddingY={1}>
        <Box flexDirection="row" alignItems="center" justifyContent="space-between">
          <Box flexDirection="row" alignItems="center" columnGap={2}>
            {hasSvg && 'Svg' in ui && <ui.Svg source={dancerSvg(isBusy(), status === 'done')} alt="mascote dançando" width={64} height={64} />}
            <Box flexDirection="column">
              <Text bold size="heading">giovanni-kit</Text>
              <Text dimColor>{status === 'running' ? 'Trabalhando' : status === 'done' ? 'Tarefa concluída' : 'Sem tarefa agora'}</Text>
            </Box>
          </Box>
          {steps !== null && (
            <Button
              key="expandir"
              label={expanded ? 'Recolher' : 'Expandir'}
              hotkey="e"
              plain
              dimColor
              onPress={() => {
                expanded = !expanded
                $.ui.invalidate('ui.render')
              }}
            />
          )}
        </Box>

        {steps !== null ? (
          <Box marginTop={2}>{steps}</Box>
        ) : (
          <Box marginTop={2}><Text dimColor>Nenhuma tarefa com passos em andamento.</Text></Box>
        )}

        {showAll && (
          <Box flexDirection="column" marginTop={1}>
            <Card title="Economia" hint="Quanto desta conversa e do seu plano já foi usado. Verde está folgado, amarelo pede atenção, vermelho está perto do fim.">
              {s === null && <Text dimColor>Os números aparecem depois da primeira resposta.</Text>}
              {ctx !== null && <Meter label="Contexto" pct={ctx} note="Memória da conversa" />}
              {(s?.limits ?? []).map(l => (
                <Meter label={LIMIT_NAME[l.kind] ?? l.kind} pct={l.percent} note={resetNote(l)} />
              ))}
              {s?.usd != null && <Text dimColor>Custo desta conversa: {fmtUsd(s.usd)}</Text>}
              {ctx !== null && !isBusy() && !flags.compacting && (
                <Box flexDirection="row" alignItems="center" columnGap={2}>
                  <Button key="h-compact" label="Compactar agora" variant={ctx >= 70 ? 'primary' : 'secondary'} onPress={() => compact($)} />
                  <Text dimColor size="footnote">Resume a conversa para liberar memória.</Text>
                </Box>
              )}
            </Card>

            <Card title="Skills" hint="Quais skills já foram usadas nesta conversa, quais estão instaladas e ainda não foram usadas, e os grupos guardados.">
              <Box flexDirection="row" columnGap={1}>
                {([['uso', `Em uso (${used.length})`], ['livres', `Não usadas (${unused.length})`], ['guardadas', `Guardadas (${groupsCache.length})`]] as const).map(([id, label]) => (
                  <Button key={`tab-${id}`} label={label} variant={skillTab === id ? 'primary' : 'secondary'} onPress={() => { skillTab = id; $.ui.invalidate('ui.render') }} />
                ))}
              </Box>
              {skillTab === 'uso' && used.length === 0 && <Text dimColor>Nenhuma skill usada nesta conversa ainda.</Text>}
              {skillTab === 'uso' && [...used].sort((x, y) => y.at - x.at).map(u => (
                <Box flexDirection="row" columnGap={2}>
                  <Text color={GOOD}>●</Text>
                  <Box width={28}><Text bold wrap="truncate-end">{u.name}</Text></Box>
                  <Text dimColor>{u.count === 1 ? 'Usada 1 vez' : `Usada ${u.count} vezes`}, última às {fmtTime(u.at)}</Text>
                </Box>
              ))}
              {skillTab === 'livres' && installedSkills.length === 0 && <Text dimColor>Carregando...</Text>}
              {skillTab === 'livres' && unused.length > 0 && <Text dimColor>{unused.join('  ·  ')}</Text>}
              {skillTab === 'guardadas' && (
                <Box flexDirection="column" rowGap={1}>
                  <Text dimColor size="footnote">Grupos de nicho ficam desligados para não pesar em toda conversa. Ligue quando precisar; vale a partir da próxima conversa.</Text>
              {groupsCache.length === 0 && <Text dimColor>Carregando...</Text>}
              {groupsCache.map(g => (
                <Box flexDirection="column" rowGap={1}>
                  <Box flexDirection="row" alignItems="center" columnGap={2}>
                    <Text color={g.active > 0 ? GOOD : undefined} dimColor={g.active === 0}>{g.active > 0 ? '●' : '○'}</Text>
                    <Box width={12}><Text bold>{cap(GROUP_NAME[g.name] ?? g.name)}</Text></Box>
                    <Box width={16}><Text dimColor>{g.active > 0 ? `Ligado, ${plural(g.active, 'skill', 'skills')}` : `Guardado, ${plural(g.stored, 'skill', 'skills')}`}</Text></Box>
                    {g.active > 0 ? (
                      <Button key={`off-${g.name}`} label="Guardar" variant="secondary" onPress={() => disableGroup($, g.name)} />
                    ) : (
                      <Button key={`on-${g.name}`} label="Ligar" variant="secondary" onPress={() => enableGroup($, g.name)} />
                    )}
                    <Button
                      key={`ver-${g.name}`}
                      label={openGroups.has(g.name) ? 'Esconder' : 'Ver skills'}
                      plain
                      dimColor
                      onPress={() => {
                        if (openGroups.has(g.name)) openGroups.delete(g.name)
                        else openGroups.add(g.name)
                        $.ui.invalidate('ui.render')
                      }}
                    />
                  </Box>
                  {GROUP_USE[g.name] && <Box paddingLeft={3}><Text dimColor size="footnote">{GROUP_USE[g.name]}</Text></Box>}
                  {openGroups.has(g.name) && (
                    <Box flexDirection="column" paddingLeft={3} rowGap={1}>
                      {(GROUP_SKILLS[g.name] ?? []).map(([n, d]) => (
                        <Box flexDirection="column">
                          <Text color={look.accent}>{n}</Text>
                          <Text dimColor>{d}</Text>
                        </Box>
                      ))}
                    </Box>
                  )}
                </Box>
              ))}
                </Box>
              )}
            </Card>

            <Card title="Modo ausente" hint="Digite /fora antes de sair: o Claude trabalha sozinho e guarda as decisões que só você pode tomar. Digite /voltei ao chegar para ver o relatório.">
              {a !== null ? (
                <Box flexDirection="row" alignItems="center" columnGap={2}>
                  <Text color={WARN}>●</Text>
                  <Text>Ligado desde {fmtTime(a.since)} · {plural(entries.filter(x => x.kind === 'decisao').length, 'decisão pendente', 'decisões pendentes')}</Text>
                </Box>
              ) : (
                <Box flexDirection="row" alignItems="center" columnGap={2}>
                  <Text dimColor>○</Text>
                  <Text dimColor>Desligado</Text>
                </Box>
              )}
            </Card>

            <Card title="Checklist de pronto" hint="O que já foi feito nesta rodada. Se houve código e faltar teste ou caso real, o Claude é lembrado antes de encerrar.">
              <Check ok={edited} label="Código editado" note={edited ? 'Houve mudança' : 'Nada mudou ainda'} />
              <Check ok={tested} label="Testes" note={tested ? 'Rodaram' : 'Ainda não rodaram'} />
              <Check ok={practical} label="Caso real" note={practical ? 'Rodado e mostrado' : 'Ainda não mostrado'} />
            </Card>
          </Box>
        )}
      </Box>
    )
  })

  // Painel do relatório (/voltei), no padrão do Replay Theater: caixa com borda, cabeçalho, botão de fechar.
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const rep = await read($, report)
    if (rep === null) return <Text dimColor>Nenhum relatório ainda. Use /fora antes de sair.</Text>
    const decisions = rep.entries.filter(x => x.kind === 'decisao')
    const files = [...new Set(rep.entries.filter(x => x.kind === 'edit').map(x => x.text))]
    const cmds = rep.entries.filter(x => x.kind === 'bash')
    const room = Math.max(3, (e.props.scroll?.bodyRows ?? 30) - 14 - decisions.length * 2)
    const Section = ({ title, n }: { title: string; n: number }) => (
      <Box flexDirection="row" columnGap={1} marginTop={1}>
        <Text bold>{title}</Text>
        <Text dimColor>{n}</Text>
      </Box>
    )
    return (
      <Box flexDirection="column" borderStyle="round" borderColor={look.accent} paddingX={1}>
        <Box flexDirection="row" justifyContent="space-between">
          <Text bold color={look.accent}>Enquanto você estava fora</Text>
          <Text bold>{fmtTime(rep.since)} – {fmtTime(rep.until)}</Text>
        </Box>

        <Section title="Decisões para você" n={decisions.length} />
        {decisions.length === 0 && <Text dimColor>Nenhuma. Tudo seguiu sem precisar de você.</Text>}
        {decisions.map((d, i) => (
          <Box flexDirection="column">
            <Text>{i + 1}. {d.text}</Text>
            {(d.opcoes ?? []).map((o, j) => (
              <Text dimColor={j > 0} color={j === 0 ? look.accent : undefined}>   {j === 0 ? 'Recomendado' : 'Ou'}: {o}</Text>
            ))}
          </Box>
        ))}

        <Section title="Arquivos editados" n={files.length} />
        {files.slice(0, room).map(f => <Text color="suggestion" wrap="truncate-start">{f}</Text>)}
        {files.length > room && <Text dimColor>… mais {files.length - room}</Text>}

        <Section title="Comandos" n={cmds.length} />
        {cmds.slice(-Math.min(10, room)).map(c => <Text dimColor wrap="truncate-end">{fmtTime(c.at)}  {c.text}</Text>)}

        <Box flexDirection="row" marginTop={1}>
          <Button key="close" label="Fechar" hotkey="c" onPress={() => $.ui.close({ id: PANE })} />
        </Box>
      </Box>
    )
  })
}
