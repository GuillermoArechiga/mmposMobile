import { useState } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import { Plus, Puzzle } from 'lucide-react-native'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useAutoSave } from '@/shared/hooks/useAutoSave'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { parseDecimal } from '@/shared/format/parseDecimal'
import { useFormPhotos } from '@/shared/photo/photos'
import { PhotoThumb } from '@/shared/photo/ProductPhoto'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { validModifier } from '../../domain/itemForm'
import { usePhotoUpload } from '../../hooks/usePhotoUpload'
import { itemService } from '../../services/itemService'
import type { Modifier } from '../../schemas'
import { AutoSaveBar, FormActions } from './FormActions'
import { DashedEmpty, FormSection } from './FormSection'
import { PartCard, PartGrid } from './PartCard'
import { PhotoField } from './PhotoField'
import { useItemsText } from '../../hooks/useDesktopItems'

export type ModifierRow = { key: string; modifierId: string | null; name: string; price: number; photoId: string | null }

type Props = {
  rows: ModifierRow[]
  /** How many products use a shared modifier. */
  usedIn: (modifierId: string | null) => number
  onAddNew: (name: string, price: number, photoId: string | null) => Promise<void>
  onLink: (modifier: Modifier) => Promise<void>
  onRemove: (row: ModifierRow) => Promise<void>
  /** Editing a saved product: tap a modifier to rename / reprice it (autosaves). */
  onEdit?: (row: ModifierRow, name: string, price: number) => Promise<void>
  /** Its photo, saved as soon as it is uploaded (null removes it). */
  onPhoto: (row: ModifierRow, photoId: string | null) => Promise<void>
}

/** The web's Modificadores card: extras a cashier can add to this product, new or picked from the business's list. */
export function ModifiersSection({ rows, usedIn, onAddNew, onLink, onRemove, onEdit, onPhoto }: Props) {
  const { t } = useItemsText()
  const format = useFormatters()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<ModifierRow | null>(null)
  const [failure, setFailure] = useState<AppError | null>(null)

  async function remove(row: ModifierRow) {
    setFailure(null)
    try {
      await onRemove(row)
    } catch (err) {
      setFailure(toAppError(err))
    }
  }

  return (
    <FormSection icon={Puzzle} title={t('modifiers.title')} count={rows.length} right={<Button size="sm" icon={Plus} label={t('form.add')} onPress={() => setAdding(true)} block={false} />}>
      {rows.length === 0 ? (
        <DashedEmpty>{t('modifiers.empty')}</DashedEmpty>
      ) : (
        <PartGrid>
          {rows.map((row) => (
            <PartCard
              key={row.key}
              title={row.name}
              detail={format.money(row.price)}
              photoId={row.photoId}
              onPress={onEdit ? () => setEditing(row) : undefined}
              removeLabel={t('modifiers.remove')}
              onRemove={() => confirmAction({ title: t('modifiers.removeConfirm'), body: row.name, confirmLabel: t('modifiers.remove'), cancelLabel: t('form.cancel'), onConfirm: () => remove(row) })}
            />
          ))}
        </PartGrid>
      )}
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}

      <SheetModal visible={adding} title={t('modifiers.addModifier')} onClose={() => setAdding(false)}>
        {adding ? (
          <AddModifier
            linkedIds={rows.map((r) => r.modifierId).filter((id): id is string => Boolean(id))}
            onCancel={() => setAdding(false)}
            onAddNew={async (name, price, photoId) => {
              await onAddNew(name, price, photoId)
              setAdding(false)
            }}
            onLink={async (m) => {
              await onLink(m)
              setAdding(false)
            }}
          />
        ) : null}
      </SheetModal>

      {onEdit ? (
        <SheetModal visible={editing !== null} title={t('modifiers.editModifier')} onClose={() => setEditing(null)}>
          {editing ? <EditModifier key={editing.key} row={editing} usedIn={usedIn(editing.modifierId)} onSave={(name, price) => onEdit(editing, name, price)} onPhoto={(photoId) => onPhoto(editing, photoId)} onClose={() => setEditing(null)} /> : null}
        </SheetModal>
      ) : null}
    </FormSection>
  )
}

function AddModifier({ linkedIds, onCancel, onAddNew, onLink }: { linkedIds: string[]; onCancel: () => void; onAddNew: (name: string, price: number, photoId: string | null) => Promise<void>; onLink: (m: Modifier) => Promise<void> }) {
  const { t } = useItemsText()
  const format = useFormatters()
  const [tab, setTab] = useState<'new' | 'existing'>('new')
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [failure, setFailure] = useState<AppError | null>(null)
  const photo = usePhotoUpload(null)
  const photos = useFormPhotos()
  const list = useLiveQuery<Modifier[]>({ cacheKey: queryKey('all', 'modifiers'), fetcher: () => itemService.modifiers(), enabled: tab === 'existing' })
  const term = search.trim().toLowerCase()
  const options = (list.data ?? []).filter((m) => !linkedIds.includes(m.id) && (!term || m.name.toLowerCase().includes(term)))

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setFailure(null)
    try {
      await action()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  function addNew() {
    setSubmitted(true)
    const value = parseDecimal(price)
    if (!validModifier(name, price) || value === null) return
    void run(async () => {
      const { settled, photoId } = await photo.settle()
      if (settled) await onAddNew(name.trim(), value, photoId)
    })
  }

  return (
    <>
      <SegmentedControl
        options={[
          { value: 'new', label: t('form.new') },
          { value: 'existing', label: t('modifiers.existing') }
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'new' ? (
        <>
          <TextField label={`${t('modifierName')} *`} placeholder={t('modifierPlaceholder')} value={name} onChangeText={setName} autoFocus error={submitted && !name.trim() ? t('modifiers.nameRequired') : null} />
          <TextField label={`${t('form.price')} *`} placeholder="0.00" value={price} onChangeText={setPrice} keyboardType="decimal-pad" error={submitted && parseDecimal(price) === null ? t('form.invalidPrice') : null} />
          <PhotoField photo={photo} size="small" disabled={busy} />
          <FormActions label={t('form.add')} onConfirm={addNew} onCancel={onCancel} loading={busy} />
        </>
      ) : (
        <>
          <TextField placeholder={t('modifiers.searchPlaceholder')} value={search} onChangeText={setSearch} onClear={() => setSearch('')} />
          {list.data && list.data.length === 0 ? (
            <DashedEmpty>{t('modifiers.noModifiers')}</DashedEmpty>
          ) : options.length === 0 && list.data ? (
            <DashedEmpty>{t('modifiers.noMatches')}</DashedEmpty>
          ) : (
            options.map((m) => (
              <Pressable key={m.id} onPress={() => void run(() => onLink(m))} disabled={busy} accessibilityRole="button" accessibilityLabel={m.name} style={({ pressed }) => [styles.option, pressed ? styles.pressed : null]}>
                {options.some((o) => o.photoId) ? <PhotoThumb source={photos} photoId={m.photoId} /> : null}
                <Text weight="medium" style={styles.flex} numberOfLines={1}>
                  {m.name}
                </Text>
                <Text tone="secondary">{format.money(m.price)}</Text>
                <Plus size={16} color={theme.color.primary} />
              </Pressable>
            ))
          )}
        </>
      )}
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
    </>
  )
}

/** Rename / reprice: autosaves. The modifier is shared, so the sheet says every linked product changes. */
function EditModifier({ row, usedIn, onSave, onPhoto, onClose }: { row: ModifierRow; usedIn: number; onSave: (name: string, price: number) => Promise<void>; onPhoto: (photoId: string | null) => Promise<void>; onClose: () => void }) {
  const { t } = useItemsText()
  const [values, setValues] = useState({ name: row.name, price: String(row.price) })
  const { saving, invalid, error } = useAutoSave({
    data: values,
    validate: (v) => validModifier(v.name, v.price),
    onSave: async (v) => onSave(v.name.trim(), parseDecimal(v.price) ?? 0)
  })
  const failure = error ? toAppError(error) : null
  const photo = usePhotoUpload(row.photoId, onPhoto)
  return (
    <>
      <TextField label={`${t('modifierName')} *`} value={values.name} onChangeText={(name) => setValues((v) => ({ ...v, name }))} error={!values.name.trim() ? t('modifiers.nameRequired') : null} />
      <TextField label={`${t('form.price')} *`} value={values.price} onChangeText={(price) => setValues((v) => ({ ...v, price }))} keyboardType="decimal-pad" error={parseDecimal(values.price) === null ? t('form.invalidPrice') : null} />
      <PhotoField photo={photo} size="small" hint={usedIn > 0 ? t('photo.usedIn', { count: usedIn }) : null} />
      <Text variant="caption" tone="muted">
        {t('modifiers.sharedHint')}
      </Text>
      <AutoSaveBar saving={saving} invalid={invalid} error={failure ? (serverText(failure.serverMessage) ?? t(userMessageKey(failure))) : null} onClose={onClose} />
    </>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  option: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, minHeight: theme.touch.minTarget, paddingHorizontal: theme.space.md, borderRadius: theme.radius.field, borderWidth: theme.borderWidth, borderColor: theme.color.border },
  pressed: { opacity: 0.7 }
})
