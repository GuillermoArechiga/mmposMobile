import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toAppError } from '@/shared/api/errors'
import { useAutoSave } from '@/shared/hooks/useAutoSave'
import { Alert } from '@/shared/ui/Alert'
import { TextField } from '@/shared/ui/TextField'
import { useErrorText } from '@/shared/hooks/useErrorText'
import { AutoSaveBar, FormActions } from '@/shared/ui/FormActions'
import { categoryApi } from '../services/categoryService'
import type { CategoryRow } from '../schemas'

const clean = (name: string) => name.trim().replace(/\s+/g, ' ')

/** The desktop's CategoryAdd: saved with its button. */
export function CategoryAddForm({ onCreated, onClose }: { onCreated?: (category: CategoryRow) => void; onClose: () => void }) {
  const errorText = useErrorText()
  const { t } = useTranslation('items')
  const [name, setName] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  async function save() {
    setSubmitted(true)
    if (!clean(name)) return
    setBusy(true)
    setFailure(null)
    try {
      const created = await categoryApi.create(clean(name))
      if (created) onCreated?.(created)
      onClose()
    } catch (err) {
      setFailure(errorText(err))
      setBusy(false)
    }
  }

  return (
    <>
      <TextField label={`${t('categoryName')} *`} placeholder={t('categoryPlaceholder')} value={name} onChangeText={setName} error={submitted && !clean(name) ? t('categoryNameRequired') : null} />
      {failure ? <Alert message={failure} /> : null}
      <FormActions label={t('form.save')} onConfirm={() => void save()} onCancel={onClose} loading={busy} />
    </>
  )
}

/** The desktop's CategoryEdit: saves by itself. */
export function CategoryEditForm({ category, onSaved, onClose }: { category: CategoryRow; onSaved: () => void; onClose: () => void }) {
  const errorText = useErrorText()
  const { t } = useTranslation('items')
  const [name, setName] = useState(category.name)
  const { saving, invalid, error } = useAutoSave({
    data: name,
    validate: (value) => clean(value) !== '',
    onSave: async (value) => {
      await categoryApi.rename(category.id, clean(value))
      onSaved()
    }
  })
  const failure = error ? toAppError(error) : null
  return (
    <>
      <TextField label={`${t('categoryName')} *`} value={name} onChangeText={setName} error={clean(name) ? null : t('categoryNameRequired')} />
      <AutoSaveBar saving={saving} invalid={invalid} error={errorText(failure)} onClose={onClose} />
    </>
  )
}
