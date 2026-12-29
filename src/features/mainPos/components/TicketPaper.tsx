import { useState } from 'react'
import { Image, Platform, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '@/shared/theme/theme'
import { Text } from '@/shared/ui/Text'
import type { TicketLine, TicketPreview } from '../schemas'

const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' })
/** Width of a letter of those fonts, of its size. */
const LETTER = 0.605
const MAX_LETTER_SIZE = 12
/** A printer's normal letter is 24 dots tall. */
const DOTS = 24
const LINE = 1.45
/** Dots across the printable part of the paper. */
const PAPER_DOTS: Record<number, number> = { 58: 384 }
const WIDE_PAPER_DOTS = 576

/** A ticket on its paper, letter by letter as the printer writes it (the desktop's RealTicketPreview.jsx). */
export function TicketPaper({ ticket }: { ticket: TicketPreview }) {
  const [width, setWidth] = useState(0)
  if (!('lines' in ticket)) return <Label ticket={ticket} />
  const size = width ? Math.min(MAX_LETTER_SIZE, width / (ticket.columns * LETTER)) : 0
  const paperWidth = ticket.columns * LETTER * size
  return (
    <View style={styles.paper}>
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={styles.printable}>
        {size ? (
          <View style={{ width: paperWidth }}>
            {ticket.lines.map((line, i) => (
              <Line key={i} line={line} size={size} dot={paperWidth / (PAPER_DOTS[ticket.paperWidth] ?? WIDE_PAPER_DOTS)} />
            ))}
          </View>
        ) : null}
      </View>
    </View>
  )
}

function Line({ line, size, dot }: { line: TicketLine; size: number; /** One of the printer's dots, on screen. */ dot: number }) {
  if (line.logo) return <Logo uri={line.logo.dataUrl} width={line.logo.width * dot} />
  if (line.ruleDots) {
    return (
      <View style={[styles.rule, { height: (line.ruleDots / DOTS) * size }]}>
        <View style={styles.ruleInk} />
      </View>
    )
  }
  if (line.qr) {
    return (
      <View style={styles.qr}>
        <Text variant="label" style={styles.ink}>
          {'QR'}
        </Text>
      </View>
    )
  }
  const big = line.tall || line.wide
  const height = (line.lineDots ? line.lineDots / DOTS : big ? 2.1 : LINE) * size
  // Big in one direction only: the letter is stretched, as the printer does.
  const stretch = line.tall === line.wide ? null : { transform: [{ scaleY: line.tall ? 2 : 0.5 }] }
  const letter = line.wide ? size * 2 : size
  return (
    <View style={{ height, justifyContent: 'center', alignItems: line.align === 'center' ? 'center' : line.align === 'right' ? 'flex-end' : 'flex-start' }}>
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        ellipsizeMode="clip"
        style={[styles.ink, styles.text, { fontSize: letter, lineHeight: letter * 1.1 }, line.bold ? styles.bold : null, stretch]}
      >
        {line.align === 'center' ? line.text.trim() : line.text}
      </Text>
    </View>
  )
}

/** A product label with a real product; it has no printed form yet. */
function Label({ ticket }: { ticket: Exclude<TicketPreview, { lines: unknown }> }) {
  const { t } = useTranslation('printer')
  const { business, headerText, item } = ticket
  if (!item) return null
  return (
    <View style={[styles.paper, styles.label]} accessibilityLabel={`${t('kindProduct')}: ${item.name}`}>
      {business ? <Text variant="label" style={styles.ink}>{business}</Text> : null}
      {headerText ? <Text variant="label" style={styles.ink}>{headerText}</Text> : null}
      <Text weight="bold" style={[styles.ink, styles.centered]}>
        {item.name}
      </Text>
      {item.code ? <Text variant="label" style={styles.ink}>{item.code}</Text> : null}
      <Text weight="bold" style={styles.ink}>
        {item.priceLabel}
      </Text>
    </View>
  )
}

/** As wide as it prints; its height is known once it loads. */
function Logo({ uri, width }: { uri: string; width: number }) {
  const [shape, setShape] = useState<number | null>(null)
  return (
    <Image
      source={{ uri }}
      style={[styles.logo, { width, height: shape ? width * shape : 1 }]}
      onLoad={({ nativeEvent: { source } }) => setShape(source.height / source.width)}
    />
  )
}

const styles = StyleSheet.create({
  paper: { paddingHorizontal: theme.space.lg, paddingVertical: theme.space.xl, borderRadius: theme.radius.field, backgroundColor: theme.color.paper },
  printable: { alignItems: 'center' },
  ink: { color: theme.color.ink },
  text: { fontFamily: MONO },
  bold: { fontWeight: '700' },
  logo: { alignSelf: 'center' },
  rule: { justifyContent: 'center' },
  ruleInk: { height: 1, backgroundColor: theme.color.ink },
  qr: { width: 72, height: 72, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginVertical: theme.space.md, borderWidth: 2, borderStyle: 'dashed', borderColor: theme.color.ink },
  label: { alignSelf: 'center', alignItems: 'center', gap: theme.space.sm, minWidth: 220 },
  centered: { textAlign: 'center' }
})
