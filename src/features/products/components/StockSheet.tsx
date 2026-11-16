import { useState } from 'react'
import { View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { Row } from '@/shared/ui/Row'
import { SectionHeader } from '@/shared/ui/SectionHeader'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { useBusinessStore } from '@/features/business/store/useBusinessStore'
import { parseDecimal } from '@/shared/format/parseDecimal'
import { ADJUST_KINDS, computeAdjustment, stockRowName, type AdjustKind } from '../domain/stock'
import { productsService } from '../services/productsService'
import type { Movement, StockRow } from '../schemas'

const KIND_LABEL: Record<AdjustKind, string> = {
  restock: 'typeRestock',
  waste: 'typeWaste',
  correct: 'typeCorrect'
}

type Props = {
  row: StockRow | null
  locationId: string | null
  onClose: () => void
  onAdjusted: () => void
}

/** One stock row: recent movements and a small form to restock, record waste or correct to a count. */
export function StockSheet({ row, locationId, onClose, onAdjusted }: Props) {
  const { t } = useTranslation('products')
  return (
    <SheetModal
      visible={row !== null}
      title={row ? t('adjustTitle', { name: stockRowName(row) }) : ''}
      onClose={onClose}
    >
      {row && locationId ? <StockDetail row={row} locationId={locationId} onAdjusted={onAdjusted} /> : null}
    </SheetModal>
  )
}

function StockDetail({ row, locationId, onAdjusted }: { row: StockRow; locationId: string; onAdjusted: () => void }) {
  const { t } = useTranslation('products')
  const format = useFormatters()
  const userId = useBusinessStore((s) => s.context?.user?.id ?? null)
  const [kind, setKind] = useState<AdjustKind>('restock')
  const [typed, setTyped] = useState('')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [minText, setMinText] = useState(row.minStock === null ? '' : String(row.minStock))
  const [maxText, setMaxText] = useState(row.maxStock === null ? '' : String(row.maxStock))
  const [thresholdError, setThresholdError] = useState<string | null>(null)
  const [error, setError] = useState<AppError | null>(null)

  const movements = useLiveQuery<Movement[]>({
    cacheKey: queryKey(locationId, 'movements', { item: row.itemId, variation: row.variationId }),
    fetcher: () => productsService.getMovements(locationId, row)
  })

  const preview = typed.trim() ? computeAdjustment(kind, typed, row.quantity) : null

  async function apply() {
    const result = computeAdjustment(kind, typed, row.quantity)
    if (!result.ok) return
    setSaving(true)
    setError(null)
    try {
      await productsService.adjust({
        locationId,
        row,
        kind,
        delta: result.delta,
        reason: reason.trim() || null,
        userId
      })
      onAdjusted()
    } catch (err) {
      setError(toAppError(err))
    } finally {
      setSaving(false)
    }
  }

  async function saveThresholds() {
    const minStock = minText.trim() ? parseDecimal(minText) : null
    const maxStock = maxText.trim() ? parseDecimal(maxText) : null
    const bad = (minText.trim() && minStock === null) || (maxText.trim() && maxStock === null)
    if (bad || (minStock !== null && maxStock !== null && maxStock < minStock)) {
      setThresholdError(t('invalidThresholds'))
      return
    }
    setThresholdError(null)
    setSaving(true)
    setError(null)
    try {
      await productsService.updateThresholds({ inventoryItemId: row.id, minStock, maxStock })
      onAdjusted()
    } catch (err) {
      setError(toAppError(err))
    } finally {
      setSaving(false)
    }
  }

  const invalid = preview !== null && !preview.ok
  return (
    <>
      <Text tone="secondary">{t('currentStock', { value: format.number(row.quantity, 3) })}</Text>

      <SegmentedControl
        options={ADJUST_KINDS.map((k) => ({ value: k, label: t(KIND_LABEL[k]) }))}
        value={kind}
        onChange={(next) => {
          setKind(next)
          setTyped('')
          setError(null)
        }}
      />
      <TextField
        label={kind === 'correct' ? t('countedLabel') : t('amountLabel')}
        value={typed}
        onChangeText={setTyped}
        keyboardType="decimal-pad"
        error={invalid ? (preview.reason === 'zero' ? t('noChange') : t(kind === 'correct' ? 'invalidCount' : 'invalidQuantity')) : null}
      />
      <TextField label={t('reasonLabel')} value={reason} onChangeText={setReason} />
      {preview?.ok ? (
        <Text tone="secondary">{t('willBecome', { value: format.number(preview.resulting, 3) })}</Text>
      ) : null}
      {error ? (
        <Text variant="caption" tone="error">
          {error.serverMessage ?? t(userMessageKey(error))}
        </Text>
      ) : null}
      <Button label={t('apply')} onPress={() => void apply()} loading={saving} disabled={!preview?.ok} />

      <View style={{ gap: theme.space.md }}>
        <SectionHeader title={t('thresholds')} />
        <TextField label={t('minimum')} value={minText} onChangeText={setMinText} keyboardType="decimal-pad" error={thresholdError} />
        <TextField label={t('maximum')} value={maxText} onChangeText={setMaxText} keyboardType="decimal-pad" />
        <Button variant="outline" label={t('saveThresholds')} onPress={() => void saveThresholds()} loading={saving} />
      </View>

      <View>
        <SectionHeader title={t('movements')} />
        {movements.data && movements.data.length === 0 ? <Text tone="muted">{t('noMovements')}</Text> : null}
        {(movements.data ?? []).map((m) => {
          const signed = m.quantity > 0 ? `+${format.number(m.quantity, 3)}` : format.number(m.quantity, 3).replace('-', '−')
          return (
            <Row
              key={m.id}
              title={t(`movementType.${m.type}`, { defaultValue: m.type })}
              subtitle={[format.dateTime(m.createdAt), m.createdByName, m.reason].filter(Boolean).join(' · ')}
              right={<Text variant="money">{signed}</Text>}
            />
          )
        })}
      </View>
    </>
  )
}
