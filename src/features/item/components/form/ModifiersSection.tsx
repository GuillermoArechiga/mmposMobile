import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Plus, Puzzle, Trash2 } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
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
import { AutoSaveStatus } from '@/shared/ui/AutoSaveStatus'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { IconButton } from '@/shared/ui/IconButton'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { validModifier } from '../../domain/itemForm'
import { usePhotoUpload } from '../../hooks/usePhotoUpload'
import { itemService } from '../../services/itemService'
import type { Modifier } from '../../schemas'
import { DashedEmpty, FormSection } from './FormSection'
import { PhotoField } from './PhotoField'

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
  const { t } = useTranslation('items')
  const format = useFormatters()
  const photos = useFormPhotos()
  const withPhotos = rows.some((r) => r.photoId)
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
    <FormSection icon={Puzzle} title={t('modifiers.title')} right={<Button size="sm" icon={Plus} label={t('form.add')} onPress={() => setAdding(true)} block={false} />}>
      {rows.length === 0 ? (
        <DashedEmpty>{t('modifiers.empty')}</DashedEmpty>
      ) : (
        rows.map((row) => (
          <Pressable key={row.key} onPress={onEdit ? () => setEditing(row) : undefined} disabled={!onEdit} accessibilityRole={onEdit ? 'button' : undefined} style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}>
            {withPhotos ? <PhotoThumb source={photos} photoId={row.photoId} /> : null}
            <Text weight="medium" style={styles.flex} numberOfLines={1}>
              {row.name}
            </Text>
            <Text tone="secondary">+{format.money(row.price)}</Text>
            <IconButton
              icon={Trash2}
              tone="error"
              label={t('modifiers.remove')}
              onPress={() =>
                confirmAction({ title: t('modifiers.removeConfirm'), body: row.name, confirmLabel: t('modifiers.remove'), cancelLabel: t('form.cancel'), onConfirm: () => remove(row) })
              }
            />
          </Pressable>
        ))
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
          {editing ? <EditModifier key={editing.key} row={editing} usedIn={usedIn(editing.modifierId)} onSave={(name, price) => onEdit(editing, name, price)} onPhoto={(photoId) => onPhoto(editing, photoId)} /> : null}
        </SheetModal>
      ) : null}
    </FormSection>
  )
}

function AddModifier({ linkedIds, onAddNew, onLink }: { linkedIds: string[]; onAddNew: (name: string, price: number, photoId: string | null) => Promise<void>; onLink: (m: Modifier) => Promise<void> }) {
  const { t } = useTranslation('items')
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
          <PhotoField photo={photo} size="small" disabled={busy} />
          <TextField label={t('form.nameLabel')} value={name} onChangeText={setName} autoFocus error={submitted && !name.trim() ? t('modifiers.nameRequired') : null} />
          <TextField label={t('form.price')} value={price} onChangeText={setPrice} keyboardType="decimal-pad" error={submitted && parseDecimal(price) === null ? t('form.invalidPrice') : null} />
          <Button label={t('form.add')} icon={Plus} onPress={addNew} loading={busy} />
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
                <Text tone="secondary">+{format.money(m.price)}</Text>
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
function EditModifier({ row, usedIn, onSave, onPhoto }: { row: ModifierRow; usedIn: number; onSave: (name: string, price: number) => Promise<void>; onPhoto: (photoId: string | null) => Promise<void> }) {
  const { t } = useTranslation('items')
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
      <View style={styles.status}>
        <AutoSaveStatus saving={saving} invalid={invalid} error={failure ? (serverText(failure.serverMessage) ?? t(userMessageKey(failure))) : null} />
      </View>
      <PhotoField photo={photo} size="small" hint={usedIn > 0 ? t('photo.usedIn', { count: usedIn }) : null} />
      <TextField label={t('form.nameLabel')} value={values.name} onChangeText={(name) => setValues((v) => ({ ...v, name }))} error={!values.name.trim() ? t('modifiers.nameRequired') : null} />
      <TextField label={t('form.price')} value={values.price} onChangeText={(price) => setValues((v) => ({ ...v, price }))} keyboardType="decimal-pad" error={parseDecimal(values.price) === null ? t('form.invalidPrice') : null} />
      <Text variant="caption" tone="muted">
        {t('modifiers.sharedHint')}
      </Text>
    </>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingVertical: theme.space.xs },
  option: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, minHeight: theme.touch.minTarget, paddingHorizontal: theme.space.md, borderRadius: theme.radius.field, borderWidth: theme.borderWidth, borderColor: theme.color.border },
  pressed: { opacity: 0.7 },
  status: { paddingHorizontal: theme.space.md, paddingVertical: theme.space.sm, borderRadius: theme.radius.box, backgroundColor: theme.color.page }
})
