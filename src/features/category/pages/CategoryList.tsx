import { serverText } from '@/i18n/serverText'
import { ListSkeleton } from '@/shared/ui/Skeleton'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import type { PageControls } from '@/shared/hooks/pageControls'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Row } from '@/shared/ui/Row'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { DesktopCategoryList } from '../components/DesktopCategoryList'
import { categoryApi } from '../services/categoryService'
import type { CategoryRow } from '../schemas'

/** The web's category list: name and status, tap to rename, turn off / on. "Add category" is the page's header button. */
export function CategoryList({ controlsRef, onOpen }: { controlsRef: RefObject<PageControls | null>; /** A main POS has the desktop's table, and opens the form as a page. */ onOpen?: (target: CategoryRow | 'new') => void }) {
  const { t } = useTranslation('items')
  const [target, setTarget] = useState<CategoryRow | 'new' | null>(null)
  const state = useLiveQuery<CategoryRow[]>({ cacheKey: queryKey('all', 'categoryRows'), fetcher: () => categoryApi.list() })
  const { refetch } = state
  const open = onOpen ?? ((next: CategoryRow | 'new') => setTarget(next))
  const openRef = useRef(open)
  useEffect(() => {
    openRef.current = open
  })
  useEffect(() => {
    controlsRef.current = { refresh: refetch, add: () => openRef.current('new') }
    return () => {
      controlsRef.current = null
    }
  }, [controlsRef, refetch])

  const done = () => {
    setTarget(null)
    void state.refetch()
  }

  return (
    <>
      <QueryBoundary state={state} skeleton={<ListSkeleton rows={6} />} onRetry={() => void state.refetch()} isEmpty={(rows) => rows.length === 0} emptyMessage={t('categoryNoneYet')}>
        {(rows) => onOpen ? <DesktopCategoryList rows={rows} onEdit={onOpen} onChanged={refetch} /> : (
          <Card>
            {rows.map((category, index) => (
              <Row
                key={category.id}
                title={`${index + 1}. ${category.name}`}
                right={<Badge label={category.isActive ? t('categoryActive') : t('categoryDisabled')} tone={category.isActive ? 'success' : 'neutral'} />}
                onPress={() => setTarget(category)}
              />
            ))}
          </Card>
        )}
      </QueryBoundary>
      <SheetModal visible={target !== null} title={target === 'new' ? t('categoryAddTitle') : t('categoryEditTitle')} onClose={() => setTarget(null)}>
        {target ? <CategoryForm key={target === 'new' ? 'new' : target.id} target={target} onDone={done} onCancel={() => setTarget(null)} /> : null}
      </SheetModal>
    </>
  )
}

function CategoryForm({ target, onDone, onCancel }: { target: CategoryRow | 'new'; onDone: () => void; onCancel: () => void }) {
  const { t } = useTranslation('items')
  const editing = target === 'new' ? null : target
  const [name, setName] = useState(editing?.name ?? '')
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
    const trimmed = name.trim().replace(/\s+/g, ' ')
    if (!trimmed) return setError(t('categoryNameRequired'))
    setError(null)
    void run(() => (editing ? categoryApi.rename(editing.id, trimmed) : categoryApi.create(trimmed)))
  }

  return (
    <>
      <TextField label={t('categoryName')} value={name} onChangeText={setName} error={error} />
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      <Button label={t('categorySave')} onPress={save} loading={busy} />
      {editing ? (
        <Button
          variant={editing.isActive ? 'danger' : 'outline'}
          label={editing.isActive ? t('categoryDisable') : t('categoryEnable')}
          onPress={() => void run(() => categoryApi.setActive(editing.id, !editing.isActive))}
          disabled={busy}
        />
      ) : null}
      <Button variant="ghost" label={t('form.cancel')} onPress={onCancel} disabled={busy} />
    </>
  )
}
