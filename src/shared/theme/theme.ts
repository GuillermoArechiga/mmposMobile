/**
 * Semantic theme for React Native, derived from the generated design tokens
 * (mmPosWeb/design is the single source). Components use these names —
 * never literal colours or sizes (see noLiteralColors.test.ts).
 *
 * Dark only, like the shipped web and POS themes: the design system's light
 * theme is still "proposed" (docs/decisions.md D6).
 */
import { tokens } from './tokens.generated.ts'
import { withOpacity } from './color.ts'

const c = tokens.color
const [, s1, s2, s3, s4, s5, s6, s8, s10, s12, s16] = tokens.space

export const theme = {
  color: {
    page: c.base200,
    surface: c.base100,
    chrome: c.base300,
    border: c.base300,
    text: c.content,
    textSecondary: withOpacity(c.content, tokens.opacity.textSecondary),
    textMuted: withOpacity(c.content, tokens.opacity.textMuted),
    textSubtle: withOpacity(c.content, tokens.opacity.textSubtle),
    textFaint: withOpacity(c.content, tokens.opacity.textFaint),
    primary: c.primary,
    secondary: c.secondary,
    accent: c.accent,
    neutral: c.neutral,
    info: c.info,
    success: c.success,
    warning: c.warning,
    error: c.error,
    on: c.on,
    // Chart series (same hues as the web charts): the subject is a strong hue, reference series stay neutral
    // and are told apart by lightness and dash, so identity never relies on colour alone.
    chart: {
      subject: '#3987e5',
      reference: '#a8a79f',
      referenceDim: '#6f6e68',
      cash: '#199e70',
      card: '#3987e5',
      transfer: '#9085e9',
      wallet: '#d55181',
      other: '#8b8a85'
    },
    // Expense categories keep one fixed colour each (identity never depends on rank): design tokens.
    category: c.expenseCategory,
    // Page / menu identity hues (the web's per-page icon tiles). The design package ships 8; orange, cyan and lime
    // are the same Tailwind 400 steps the web's Settings, Users and Business pages use.
    hue: { ...c.pageTone, orange: '#fb923c', cyan: '#22d3ee', lime: '#a3e635' },
    // Ticket paper is white in any theme.
    paper: c.print.paper,
    ink: c.print.ink,
    // Dim layer behind sheets and dialogs.
    scrim: withOpacity(c.base300, 0.7),
    primaryTint: withOpacity(c.primary, tokens.opacity.tintBackground),
    infoTint: withOpacity(c.info, tokens.opacity.tintBackground),
    warningTint: withOpacity(c.warning, tokens.opacity.tintBackground),
    errorTint: withOpacity(c.error, tokens.opacity.tintBackground),
    module: c.module
  },
  space: { xs: s1, sm: s2, md: s3, lg: s4, xl: s5, xxl: s6, x3: s8, x4: s10, x5: s12, x6: s16 },
  gutter: tokens.pageGutter,
  cardPadding: tokens.cardPadding,
  cardPaddingLarge: tokens.cardPaddingLarge,
  radius: tokens.radius,
  borderWidth: tokens.borderWidth,
  fontSize: tokens.fontSize,
  lineHeight: tokens.lineHeight,
  touch: tokens.touch,
  icon: tokens.icon,
  motion: tokens.motion,
  opacity: tokens.opacity,
  // Font family names registered by useAppFonts (src/shared/theme/fonts.ts).
  font: {
    display: 'PlusJakartaSans_800ExtraBold',
    regular: 'Inter_400Regular',
    medium: 'Inter_500Medium',
    semibold: 'Inter_600SemiBold',
    bold: 'Inter_700Bold'
  }
} as const

export type Theme = typeof theme
export type ToneName = 'primary' | 'info' | 'success' | 'warning' | 'error' | 'neutral'
