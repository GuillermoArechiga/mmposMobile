import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ArrowRight, Check, History } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { costChange, costToConfirm } from '../../domain/itemForm'
import { itemService } from '../../services/itemService'
import type { CostHistoryEntry } from '../../schemas'
import { FormSection } from './FormSection'

/**
 * The web's CostPanel: the current cost, a "new cost" field with an explicit Update (cost is never autosaved, every
 * saved value goes to the history), and previous → current. For the product itself (variationId null) or a variation.
 */
export function CostSection({ itemId, variationId = null, currentCost, perKg, onSave, onSaved, framed = true }: {
  itemId: string
  variationId?: string | null
  currentCost: number | null
  perKg?: boolean
  onSave: (cost: number) => Promise<void>
  onSaved: () => void
  /** false inside another card (a variation sheet): no section frame. */
  framed?: boolean
}) {
  const { t } = useTranslation('items')
  const format = useFormatters()
  const history = useLiveQuery<CostHistoryEntry[]>({ cacheKey: queryKey('all', 'itemCostHistory', { id: itemId }), fetcher: () => itemService.costHistory(itemId) })
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [failure, setFailure] = useState<AppError | null>(null)
  const next = costToConfirm(text, currentCost)
  const change = costChange(history.data ?? [], variationId, currentCost)

  async function confirm() {
    if (next === null) return
    setBusy(true)
    setFailure(null)
    try {
      await onSave(next)
      setText('')
      setDone(true)
      await history.refetch()
      onSaved()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  const body = (
    <>
      <View style={styles.row}>
        <View style={styles.flex}>
          <TextField
            placeholder={t('costPanel.newCostPlaceholder')}
            value={text}
            onChangeText={(v) => {
              setDone(false)
              setText(v)
            }}
            keyboardType="decimal-pad"
            accessibilityLabel={perKg ? t('form.costPerKg') : t('form.cost')}
          />
        </View>
        <Button label={t('costPanel.updateCost')} icon={Check} onPress={() => void confirm()} disabled={next === null} loading={busy} block={false} />
      </View>
      {next !== null ? (
        <Text variant="caption" tone="secondary">
          {format.money(currentCost)} → {format.money(next)}
        </Text>
      ) : null}
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : done ? (
        <Text variant="caption" tone="primary">
          {t('costPanel.costUpdated')}
        </Text>
      ) : (
        <Text variant="caption" tone="muted">
          {t('costPanel.confirmHint')}
        </Text>
      )}

      <View style={styles.historyHead}>
        <History size={15} color={theme.color.textMuted} />
        <Text weight="medium">{t('costHistory.title')}</Text>
      </View>
      <View style={styles.historyBox}>
        <View style={styles.flex}>
          <Text variant="caption" tone="muted">
            {t('costHistory.previousCost')}
          </Text>
          <Text variant="money">{change.previous === null ? '—' : format.money(change.previous)}</Text>
        </View>
        <ArrowRight size={16} color={theme.color.textFaint} />
        <View style={[styles.flex, styles.end]}>
          <Text variant="caption" tone="muted">
            {t('costHistory.currentCost')}
          </Text>
          <Text variant="money">{change.current === null ? '—' : format.money(change.current)}</Text>
        </View>
      </View>
    </>
  )

  if (!framed) return <View style={styles.bare}>{body}</View>
  return (
    <FormSection title={perKg ? t('form.costPerKg') : t('form.cost')} right={<Text variant="money">{currentCost === null ? '—' : format.money(currentCost)}</Text>}>
      {body}
    </FormSection>
  )
}

const styles = StyleSheet.create({
  bare: { gap: theme.space.md },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: theme.space.sm },
  flex: { flex: 1, gap: theme.space.xs },
  end: { alignItems: 'flex-end' },
  historyHead: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  historyBox: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, padding: theme.space.lg, borderRadius: theme.radius.box, backgroundColor: theme.color.page }
})
