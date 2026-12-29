import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { Button } from '@/shared/ui/Button'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { activationConflicts, type Conflict, type Edits } from '../domain/reactivation'
import { itemService } from '../services/itemService'
import type { Item } from '../schemas'

/** An off product that cannot be turned on as it is, with every product to compare it with. */
export type Reactivation = { item: Item; items: Item[] }

type Props = {
  target: Reactivation | null
  onClose: () => void
  onActivated: (itemId: string) => void
  onRemoved: () => void
}

export function ReactivateSheet({ target, onClose, onActivated, onRemoved }: Props) {
  const { t } = useTranslation('items')
  return (
    <SheetModal visible={target !== null} title={t('reactivate.title')} onClose={onClose}>
      {target ? <ReactivateForm key={target.item.id} {...target} onClose={onClose} onActivated={onActivated} onRemoved={onRemoved} /> : null}
    </SheetModal>
  )
}

/**
 * The user changes the repeated data and turns the product on, leaves it off, or deletes it for good.
 */
export function ReactivateForm({ item, items, onClose, onActivated, onRemoved }: Reactivation & Omit<Props, 'target'>) {
  const { t } = useTranslation('items')
  // Every field that clashed on opening stays on screen, so an input does not vanish while it is being typed in.
  const [initial] = useState<Conflict[]>(() => activationConflicts(items, item))
  const [edits, setEdits] = useState<Edits>({})
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<AppError | null>(null)

  const current = activationConflicts(items, item, edits)
  const rows = [...initial, ...current.filter((c) => !initial.some((i) => i.key === c.key))]
  const nameMissing = edits[':name']?.trim() === ''

  async function run(action: () => Promise<void>, done: () => void) {
    setBusy(true)
    setFailure(null)
    try {
      await action()
      done()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  /** Variations first, then the product, then on: the server checks each step, and the product stays off until the last. */
  async function activate() {
    const own: Record<string, string> = {}
    const variations = new Map<string, Record<string, string>>()
    for (const row of rows) {
      const value = edits[row.key]
      if (value === undefined) continue
      if (row.variationId) variations.set(row.variationId, { ...variations.get(row.variationId), [row.field]: value.trim() })
      else own[row.field] = value.trim()
    }
    for (const [id, changes] of variations) await itemService.updateVariation({ id, ...changes })
    if (Object.keys(own).length) await itemService.update({ id: item.id, ...own })
    await itemService.setActive(item.id, true)
  }

  const message = failure ? (serverText(failure.serverMessage) ?? t(userMessageKey(failure))) : null
  const error = message ? (
    <Text variant="caption" tone="error" accessibilityLiveRegion="polite">
      {message}
    </Text>
  ) : null

  if (confirmRemove) {
    return (
      <>
        <Text variant="heading">{t('reactivate.removeTitle')}</Text>
        <Text tone="secondary">{t('reactivate.removeIntro', { name: item.name })}</Text>
        {error}
        <Button variant="danger" label={t('reactivate.removeConfirm')} onPress={() => void run(() => itemService.archive(item.id), onRemoved)} loading={busy} />
        <Button
          variant="ghost"
          label={t('reactivate.back')}
          onPress={() => {
            setConfirmRemove(false)
            setFailure(null)
          }}
          disabled={busy}
        />
      </>
    )
  }

  return (
    <>
      <Text tone="secondary">{t('reactivate.intro', { name: item.name })}</Text>
      {rows.map((row) => {
        const clash = current.find((c) => c.key === row.key)
        const label = t(`reactivate.fields.${row.field}`)
        return (
          <TextField
            key={row.key}
            label={row.variationName ? `${label} · ${row.variationName}` : label}
            value={edits[row.key] ?? row.value}
            onChangeText={(value) => {
              setEdits((previous) => ({ ...previous, [row.key]: value }))
              setFailure(null)
            }}
            error={clash ? t(clash.otherActive ? 'reactivate.usedBy' : 'reactivate.usedByOff', { name: clash.otherName }) : undefined}
            hint={clash ? undefined : t('reactivate.free')}
            autoCapitalize={row.field === 'name' ? 'sentences' : 'none'}
            autoCorrect={false}
            onScan={row.field === 'barcode' ? (value) => setEdits((previous) => ({ ...previous, [row.key]: value })) : undefined}
          />
        )
      })}
      {rows.some((r) => r.field !== 'name') ? (
        <Text variant="caption" tone="muted">
          {t('reactivate.emptyHint')}
        </Text>
      ) : null}
      {error}
      <Button label={t('reactivate.turnOn')} onPress={() => void run(activate, () => onActivated(item.id))} loading={busy} disabled={current.length > 0 || nameMissing} />
      <Button variant="ghost" label={t('reactivate.cancel')} onPress={onClose} disabled={busy} />
      <Button
        variant="ghost"
        label={t('reactivate.remove')}
        onPress={() => {
          setConfirmRemove(true)
          setFailure(null)
        }}
        disabled={busy}
      />
    </>
  )
}
