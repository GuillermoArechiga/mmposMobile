import { withOpacity } from './color.ts'

/** A stable hue (0–359) from any text, so a branch/person keeps the same colour everywhere without storing it. */
export function hueFor(seed: string): number {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360
  return h
}

function hslToHex(h: number, s: number, l: number): string {
  const a = (s * Math.min(l, 1 - l))
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(255 * c).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

/** Accent colour and its soft tint for an identity (the web's `hsl(hue 70% 55%)`). */
export function identityColors(seed: string): { accent: string; soft: string; ring: string } {
  const accent = hslToHex(hueFor(seed), 0.7, 0.55)
  return { accent, soft: withOpacity(accent, 0.14), ring: withOpacity(accent, 0.35) }
}

/** "Main Branch" → "MB", "Centro" → "CE", "" → "?". */
export function initialsFor(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[1][0]).toUpperCase()
}
