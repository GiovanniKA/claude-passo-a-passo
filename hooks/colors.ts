import type { EngineInterface } from 'claude-code'

// Cor de destaque do mod (títulos, barra de passos): o laranja do Claude.
export const look = { accent: '#D97757' }

const hex = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0')

// Cor do uso em degradê, no mesmo verde dos passos feitos: verde até 50%, amarelo perto de 62%, vermelho a partir de 75%.
const HUES: [number, number][] = [[0, 150], [50, 128], [62, 48], [75, 10], [100, 0]]
export function usageColor(pct: number) {
  const p = Math.max(0, Math.min(100, pct))
  let h = 0
  for (let i = 1; i < HUES.length; i++) {
    const [p0, h0] = HUES[i - 1]!, [p1, h1] = HUES[i]!
    if (p <= p1) { h = h0 + ((p - p0) / (p1 - p0)) * (h1 - h0); break }
  }
  const s = 0.55, l = 0.56, a = s * Math.min(l, 1 - l)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    return hex(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
  }
  return `#${f(0)}${f(8)}${f(4)}`
}
export const GOOD = usageColor(0)

// Os temas foram retirados: se uma versão antiga deixou um salvo, limpa uma vez.
export async function clearOldTheme($: EngineInterface) {
  if ((await $.store.get('tema')) === undefined) return
  await $.theme.clear()
  await $.store.delete('tema')
}
