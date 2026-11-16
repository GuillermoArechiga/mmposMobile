import { ListSkeleton } from '@/shared/ui/Skeleton'
import { Trash2, Plus as PlusIcon, Users as UsersIcon } from 'lucide-react-native'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Tabs } from '@/shared/ui/Tabs'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { UserForm } from '../components/UserForm'
import { assignableRoles, canRestore, emptyUserForm, formFromUser, fullName, toCreateInput, toUpdateInput, usersFor } from '../domain/userRules'
import { userService } from '../services/userService'
import type { User } from '../schemas'

type View_ = 'active' | 'deleted'

/** The web's Users page: staff list with Active / Deleted tabs, add, edit, turn on/off, restore. */
export function UsersPage() {
  const { t } = useTranslation('user')
  const format = useFormatters()
  const me = useAuthStore((s) => s.user)
  const [view, setView] = useState<View_>('active')
  const [target, setTarget] = useState<User | 'new' | null>(null)
  const [actionError, setActionError] = useState<AppError | null>(null)
  const state = useLiveQuery<User[]>({ cacheKey: queryKey('all', 'users'), fetcher: () => userService.list() })

  const users = usersFor(state.data ?? [], view)
  const deletedCount = usersFor(state.data ?? [], 'deleted').length

  async function run(action: () => Promise<void>) {
    setActionError(null)
    try {
      await action()
      await state.refetch()
    } catch (err) {
      setActionError(toAppError(err))
    }
  }

  return (
    <AppScreen icon={UsersIcon} hue="cyan" title={t('title')} subtitle={t('subtitle')} withLocation={false} backTo="/manager/settings" refreshing={state.refreshing} onRefresh={() => void state.refetch()} actions={<Button size="sm" block={false} icon={PlusIcon} label={t('addUser')} onPress={() => setTarget('new')} />}>
      <Tabs tabs={[{ value: 'active', label: t('tabs.active') }, { value: 'deleted', label: t('tabs.deleted'), icon: Trash2, count: deletedCount > 0 ? deletedCount : undefined }]} value={view} onChange={setView} />
      {actionError ? <Text tone="error">{actionError.serverMessage ?? t(userMessageKey(actionError))}</Text> : null}
      <QueryBoundary state={state} skeleton={<ListSkeleton rows={6} />} onRetry={() => void state.refetch()} isEmpty={() => users.length === 0} emptyMessage={view === 'deleted' ? t('list.noDeleted') : t('list.noUsers')}>
        {() => (
          <>
            <Text variant="caption" tone="muted">
              {users.length} {t('list.total', { count: users.length })}
            </Text>
            {users.map((user, index) => (
              <Card key={user.id} onPress={view === 'deleted' ? undefined : () => setTarget(user)}>
                <View style={[styles.row, view === 'deleted' ? { opacity: 0.7 } : null]}>
                  <Text variant="label" style={styles.index}>
                    {index + 1}
                  </Text>
                  <View style={styles.flex}>
                    <Text weight="semibold">{fullName(user) || '—'}</Text>
                    <Text variant="caption" tone="muted">
                      {[user.email, user.phone].filter(Boolean).join(' · ') || '—'}
                    </Text>
                    <View style={styles.badges}>
                      <Badge label={t(`roles.${user.role}`, { defaultValue: user.role })} tone="neutral" />
                      {view === 'deleted' ? (
                        <Text variant="caption" tone="muted">
                          {t('list.colDeleted')}: {format.dateTime(user.deletedAt)}
                        </Text>
                      ) : (
                        <Badge label={user.isActive ? t('list.active') : t('list.disabled')} tone={user.isActive ? 'success' : 'neutral'} />
                      )}
                    </View>
                  </View>
                  {view === 'deleted' ? (
                    canRestore(me?.role) ? <Button variant="outline" label={t('list.restore')} onPress={() => void run(() => userService.restore(user.id))} /> : null
                  ) : (
                    <Button variant={user.isActive ? 'danger' : 'outline'} label={user.isActive ? t('list.disabled') : t('list.active')} onPress={() => void run(() => userService.setActive(user.id, !user.isActive))} />
                  )}
                </View>
              </Card>
            ))}
          </>
        )}
      </QueryBoundary>

      <SheetModal visible={target !== null} title={target === 'new' ? t('addUser') : t('form.updateUser')} onClose={() => setTarget(null)}>
        {target ? (
          <UserForm
            key={target === 'new' ? 'new' : target.id}
            initial={target === 'new' ? emptyUserForm(assignableRoles(me?.role)[0]) : formFromUser(target, target.id === me?.id)}
            roles={target !== 'new' && target.id === me?.id ? null : assignableRoles(me?.role)}
            submitLabel={target === 'new' ? t('form.saveUser') : t('form.updateUser')}
            onSubmit={async (values) => {
              if (target === 'new') await userService.create(toCreateInput(values))
              else await userService.update(toUpdateInput(target.id, values, target.id === me?.id))
              setTarget(null)
              await state.refetch()
            }}
            onCancel={() => setTarget(null)}
          />
        ) : null}
      </SheetModal>
    </AppScreen>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  index: { width: 18 },
  flex: { flex: 1, gap: theme.space.xs },
  badges: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: theme.space.sm }
})
