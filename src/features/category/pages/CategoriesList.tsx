import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { confirmAction } from '@/shared/ui/confirm'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Row } from '@/shared/ui/Row'
import { SheetModal } from '@/shared/ui/SheetModal'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { validateCategoryName } from '../domain/categoryName'
import { categoriesService } from '../services/categoriesService'
import type { Category } from '../schemas'

/** Categories: add, rename, switch on/off, delete. */
export function CategoriesList() {
  const { t } = useTranslation('products')
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  const state = useLiveQuery<Category[]>({
    cacheKey: queryKey('all', 'categories'),
    fetcher: () => categoriesService.getAll()
  })

  return (
    <>
      <Button label={t('newCategory')} onPress={() => setEditing('new')} />
      <QueryBoundary state={state} onRetry={() => void state.refetch()} isEmpty={(rows) => rows.length === 0} emptyMessage={t('noCategories')}>
        {(rows) => (
          <Card>
            {rows.map((category) => (
              <Row
                key={category.id}
                title={category.name}
                right={<Badge label={category.isActive ? t('statusActive') : t('statusOff')} tone={category.isActive ? 'success' : 'neutral'} />}
                onPress={() => setEditing(category)}
              />
            ))}
          </Card>
        )}
      </QueryBoundary>
      <SheetModal
        visible={editing !== null}
        title={editing === 'new' ? t('newCategory') : t('editCategory')}
        onClose={() => setEditing(null)}
      >
        {editing ? (
          <CategoryForm
            key={editing === 'new' ? 'new' : editing.id}
            target={editing}
            all={state.data ?? []}
            onDone={() => {
              setEditing(null)
              void state.refetch()
            }}
            onCancel={() => setEditing(null)}
          />
        ) : null}
      </SheetModal>
    </>
  )
}

function CategoryForm({
  target,
  all,
  onDone,
  onCancel
}: {
  target: Category | 'new'
  all: Category[]
  onDone: () => void
  onCancel: () => void
}) {
  const { t } = useTranslation('products')
  const editing = target === 'new' ? null : target
  const [name, setName] = useState(editing?.name ?? '')
  const [active, setActive] = useState(editing?.isActive ?? true)
  const [error, setError] = useState<string | null>(null)
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setFailure(null)
    try {
      await action()
      onDone()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  function save() {
    const result = validateCategoryName(name, all, editing?.id ?? null)
    if (!result.ok) return setError(t(result.error))
    setError(null)
    void run(async () => {
      if (!editing) return categoriesService.create(result.name)
      if (result.name !== editing.name) await categoriesService.rename(editing.id, result.name)
      if (active !== editing.isActive) await categoriesService.setActive(editing.id, active)
    })
  }

  function remove() {
    if (!editing) return
    confirmAction({
      title: t('deleteCategoryTitle', { name: editing.name }),
      body: t('deleteCategoryBody'),
      confirmLabel: t('delete'),
      cancelLabel: t('common:cancel'),
      onConfirm: () => run(() => categoriesService.remove(editing.id))
    })
  }

  return (
    <>
      <TextField label={t('nameLabel')} value={name} onChangeText={setName} error={error} />
      {editing ? <SwitchRow label={t('activeLabel')} value={active} onChange={setActive} /> : null}
      {failure ? (
        <Text variant="caption" tone="error">
          {failure.serverMessage ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      <Button label={t('common:save')} onPress={save} loading={busy} />
      {editing ? <Button variant="danger" label={t('delete')} onPress={remove} disabled={busy} /> : null}
      <Button variant="ghost" label={t('common:cancel')} onPress={onCancel} disabled={busy} />
    </>
  )
}
