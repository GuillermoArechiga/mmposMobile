import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { BellRing, ChevronLeft, ChevronRight, PackagePlus, SlidersHorizontal, type LucideIcon } from 'lucide-react-native'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { toneColors, type Tone } from '@/shared/ui/tone'
import { entryTitle } from '../domain/restock'
import { stockStatus } from '../domain/stock'
import type { StockEntry } from '../schemas'
import { AddStockForm, AdjustForm, ThresholdsForm } from './StockSheets'
import { stockText } from './stockText'

type View_ = 'menu' | 'adjust' | 'add' | 'thresholds'

export const STATUS_TONE: Record<'out' | 'low' | 'ok', Tone> = { out: 'error', low: 'warning', ok: 'success' }
export const STATUS_LABEL = { out: 'badgeOut', low: 'badgeLow', ok: 'badgeOk' } as const

/**
 * Everything about one product's stock in one sheet: what there is now (and its alert levels), then the three things
 * people do with it, in plain words. Each opens its form in the same sheet, with a way back.
 */
export function StockItemSheet({ entry, onClose, onDone }: { entry: StockEntry | null; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation('inventory')
  const [view, setView] = useState<View_>('menu')
  const close = () => {
    setView('menu')
    onClose()
  }
  const done = () => {
    setView('menu')
    onDone()
  }

  const ACTIONS: { id: Exclude<View_, 'menu'>; icon: LucideIcon; tone: Tone; title: string; hint: string }[] = [
    { id: 'adjust', icon: SlidersHorizontal, tone: 'warning', title: t('actionAdjust'), hint: t('actionAdjustHint') },
    { id: 'add', icon: PackagePlus, tone: 'success', title: t('actionAdd'), hint: t('actionAddHint') },
    { id: 'thresholds', icon: BellRing, tone: 'info', title: t('actionThresholds'), hint: t('actionThresholdsHint') }
  ]
  const current = ACTIONS.find((a) => a.id === view)

  return (
    <SheetModal visible={entry !== null} title={entry ? entryTitle(entry) : ''} onClose={close}>
      {entry && view === 'menu' ? (
        <>
          <Summary entry={entry} />
          <View style={styles.actions}>
            {ACTIONS.map((a) => (
              <ActionRow key={a.id} {...a} onPress={() => setView(a.id)} />
            ))}
          </View>
        </>
      ) : null}

      {entry && current ? (
        <>
          <Pressable onPress={() => setView('menu')} accessibilityRole="button" hitSlop={8} style={styles.back}>
            <ChevronLeft size={18} color={theme.color.primary} />
            <Text weight="semibold" tone="primary">
              {current.title}
            </Text>
          </Pressable>
          {view === 'adjust' ? <AdjustForm key={entry.id} entry={entry} onClose={() => setView('menu')} onDone={done} /> : null}
          {view === 'add' ? <AddStockForm key={entry.id} entry={entry} onClose={() => setView('menu')} onDone={done} /> : null}
          {view === 'thresholds' ? <ThresholdsForm key={entry.id} entry={entry} onClose={() => setView('menu')} onDone={done} /> : null}
        </>
      ) : null}
    </SheetModal>
  )
}

/** Now: quantity (with its unit), status, and the alert levels; where and what kind of product. */
function Summary({ entry }: { entry: StockEntry }) {
  const { t } = useTranslation('inventory')
  const format = useFormatters()
  const status = stockStatus(entry)
  const tone = STATUS_TONE[status]
  const level = (v: number | null) => (v === null ? '—' : stockText(format.number, v, entry.soldByWeight))
  return (
    <View style={[styles.summary, { borderColor: withOpacity(toneColors(tone).fg, 0.3), backgroundColor: withOpacity(toneColors(tone).fg, 0.06) }]}>
      <View style={styles.summaryTop}>
        <View style={styles.flex}>
          <Text variant="label">{t('currentStock')}</Text>
          <Text variant="title" weight="bold" style={status === 'ok' ? undefined : { color: toneColors(tone).fg }}>
            {stockText(format.number, entry.quantity, entry.soldByWeight)}
          </Text>
        </View>
        <Badge label={t(STATUS_LABEL[status])} tone={tone} />
      </View>
      <View style={styles.levels}>
        <Text variant="caption" tone="muted">
          {t('columnMin')} <Text variant="caption" weight="semibold">{level(entry.minStock)}</Text>
        </Text>
        <Text variant="caption" tone="muted">
          {t('columnMax')} <Text variant="caption" weight="semibold">{level(entry.maxStock)}</Text>
        </Text>
      </View>
      {entry.categoryName ? (
        <Text variant="caption" tone="muted">
          {entry.categoryName}
        </Text>
      ) : null}
    </View>
  )
}

function ActionRow({ icon: Icon, tone, title, hint, onPress }: { icon: LucideIcon; tone: Tone; title: string; hint: string; onPress: () => void }) {
  const { fg } = toneColors(tone)
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityHint={hint} style={({ pressed }) => [styles.action, pressed ? styles.pressed : null]}>
      <View style={[styles.actionIcon, { backgroundColor: withOpacity(fg, 0.12) }]}>
        <Icon size={18} color={fg} />
      </View>
      <View style={styles.flex}>
        <Text weight="semibold">{title}</Text>
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      </View>
      <ChevronRight size={18} color={theme.color.textMuted} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  summary: { gap: theme.space.sm, padding: theme.space.lg, borderRadius: theme.radius.card, borderWidth: theme.borderWidth },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  levels: { flexDirection: 'row', gap: theme.space.xl },
  actions: { gap: theme.space.sm },
  action: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingHorizontal: theme.space.md, paddingVertical: theme.space.md, borderRadius: theme.radius.card, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  actionIcon: { width: 40, height: 40, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: theme.color.page },
  back: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs, alignSelf: 'flex-start' }
})
