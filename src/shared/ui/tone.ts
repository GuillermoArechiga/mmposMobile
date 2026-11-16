import { theme } from '../theme/theme.ts'

export type Tone = 'primary' | 'success' | 'info' | 'warning' | 'error' | 'neutral'

/** Foreground and tinted background for a semantic tone (colour is never used alone: always pair with words). */
export function toneColors(tone: Tone): { fg: string; bg: string } {
  switch (tone) {
    case 'primary':
    case 'success':
      return { fg: theme.color.primary, bg: theme.color.primaryTint }
    case 'info':
      return { fg: theme.color.info, bg: theme.color.infoTint }
    case 'warning':
      return { fg: theme.color.warning, bg: theme.color.warningTint }
    case 'error':
      return { fg: theme.color.error, bg: theme.color.errorTint }
    case 'neutral':
      return { fg: theme.color.textSecondary, bg: theme.color.neutral }
  }
}
