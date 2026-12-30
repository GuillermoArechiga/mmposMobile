import { serverText } from '@/i18n/serverText'
import { ListSkeleton } from '@/shared/ui/Skeleton'
import { Power, RotateCcw, ShieldCheck, Trash2, Plus as PlusIcon, Users as UsersIcon } from 'lucide-react-native'
import { useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { adminRoute } from '@/shared/navigation/adminRoute'
import { queryKey } from '@/shared/query/queryState'
import { withOpacity } from '@/shared/theme/color'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { cardBody } from '@/shared/ui/splitAccess'
import { confirmAction } from '@/shared/ui/confirm'
import { IconButton } from '@/shared/ui/IconButton'
import { formatNational } from '@/shared/ui/phoneFormat'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Tabs } from '@/shared/ui/Tabs'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { toneColors } from '@/shared/ui/tone'
import { useActingUser } from '@/features/auth/hooks/useActingUser'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { RolePermissions } from '../components/RolePermissions'
import { UserForm } from '../components/UserForm'
import { assignableRoles, canManage, rolesFor, meFirst, emptyUserForm, formFromUser, fullName, toAccessInput, toCreateInput, toUpdateInput, usersFor } from '../domain/userRules'
import { initialsOf } from '@/features/settings/domain/profile'
import { userService } from '../services/userService'
import type { User } from '../schemas'

export type UserFormProps = { target: User | 'new'; onClose: () => void; /** Reads the list again. */ onSaved: () => Promise<unknown> }

type View_ = 'active' | 'deleted' | 'permissions'

/** The web's Users page: staff list with Active / Deleted tabs, add, edit, turn on/off, delete (soft), restore. */
export function UsersPage({ form }: { /** The form of a main POS, in place of the console's: a page of its own, as on the desktop. */ form?: (props: UserFormProps) => ReactNode } = {}) {
  const { t } = useTranslation('user')
  const me = useActingUser()
  const [view, setView] = useState<View_>('active')
  const [target, setTarget] = useState<User | 'new' | null>(null)
  const [actionError, setActionError] = useState<AppError | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const state = useLiveQuery<User[]>({ cacheKey: queryKey('all', 'users'), fetcher: () => userService.list() })

  const users = meFirst(usersFor(state.data ?? [], view === 'deleted' ? 'deleted' : 'active'), me?.id)
  const deletedCount = usersFor(state.data ?? [], 'deleted').length

  async function run(id: string, action: () => Promise<void>) {
    setActionError(null)
    setBusyId(id)
    try {
      await action()
      await state.refetch()
    } catch (err) {
      setActionError(toAppError(err))
    } finally {
      setBusyId(null)
    }
  }

  if (form && target) {
    const close = () => setTarget(null)
    return (
      <AppScreen
        key="form"
        icon={UsersIcon}
        hue="cyan"
        title={t(target === 'new' ? 'addUser' : 'editUser')}
        subtitle={t('subtitle')}
        backTo={close}
      >
        {form({ target, onClose: close, onSaved: state.refetch })}
      </AppScreen>
    )
  }

  return (
    <AppScreen icon={UsersIcon} hue="cyan" title={t('title')} subtitle={t('subtitle')} backTo={adminRoute('/manager/settings')} onRefresh={() => state.refetch()} actions={[{ label: t('addUser'), icon: PlusIcon, onPress: () => setTarget('new'), primary: true }]}>
      <Tabs tabs={[{ value: 'active', label: t('tabs.active') }, { value: 'deleted', label: t('tabs.deleted'), icon: Trash2, count: deletedCount > 0 ? deletedCount : undefined }, { value: 'permissions', label: t('tabs.permissions'), icon: ShieldCheck }]} value={view} onChange={setView} />
      {actionError ? (
        <Text variant="caption" tone="error">
          {serverText(actionError.serverMessage) ?? t(userMessageKey(actionError))}
        </Text>
      ) : null}
      {view === 'permissions' ? (
        <RolePermissions />
      ) : (
        <QueryBoundary state={state} skeleton={<ListSkeleton rows={6} />} onRetry={() => void state.refetch()} isEmpty={() => users.length === 0} emptyMessage={view === 'deleted' ? t('list.noDeleted') : t('list.noUsers')}>
          {() => (
            <>
              <Text variant="caption" tone="muted">
                {t('list.total', { count: users.length })}
              </Text>
              {users.map((user) => (
                <UserRow
                  key={user.id}
                  user={user}
                  isMe={user.id === me?.id}
                  deleted={view === 'deleted'}
                  busy={busyId === user.id}
                  manageable={canManage(me, user)}
                  onEdit={() => setTarget(user)}
                  onToggle={() => void run(user.id, () => userService.setActive(user.id, !user.isActive))}
                  onDelete={() =>
                    confirmAction({
                      title: t('list.deleteTitle', { name: fullName(user) || user.email || '—' }),
                      body: t('list.deleteBody'),
                      confirmLabel: t('list.delete'),
                      cancelLabel: t('form.cancel'),
                      onConfirm: () => run(user.id, () => userService.remove(user.id))
                    })
                  }
                  onRestore={() => void run(user.id, () => userService.restore(user.id))}
                />
              ))}
            </>
          )}
        </QueryBoundary>
      )}

      <SheetModal visible={target !== null} title={target === 'new' ? t('addUser') : t('form.updateUser')} onClose={() => setTarget(null)}>
        {target ? (
          <UserForm
            key={target === 'new' ? 'new' : target.id}
            initial={target === 'new' ? emptyUserForm(assignableRoles(me?.role)[0]) : formFromUser(target, target.id === me?.id)}
            locationId={target === 'new' ? '' : (target.locationId ?? '')}
            hasPin={target === 'new' ? undefined : target.hasPin === true}
            roles={target === 'new' ? assignableRoles(me?.role) : rolesFor(me, target)}
            lockPhone={target !== 'new' && target.id === me?.id}
            submitLabel={target === 'new' ? t('form.saveUser') : t('form.updateUser')}
            onSubmit={async (values, access) => {
              const till = toAccessInput(access, values.role)
              if (target === 'new') await userService.create({ ...toCreateInput(values), ...till })
              else await userService.update({ ...toUpdateInput(target.id, values, target.id === me?.id), ...till })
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

type RowProps = {
  user: User
  isMe: boolean
  deleted: boolean
  busy: boolean
  /** Turn on/off, delete and restore. */
  manageable: boolean
  onEdit: () => void
  onToggle: () => void
  onDelete: () => void
  onRestore: () => void
}

/** One staff member: avatar (status ring), name, one contact line, role, and compact actions on the right. */
function UserRow({ user, isMe, deleted, busy, manageable, onEdit, onToggle, onDelete, onRestore }: RowProps) {
  const { t } = useTranslation('user')
  const format = useFormatters()
  const inactive = deleted || !user.isActive
  // Your own row is the solid one: filled avatar, primary border and a light primary wash.
  const avatar = isMe ? { fg: theme.color.on.primary, bg: theme.color.primary } : toneColors(inactive ? 'neutral' : 'primary')
  // Status has no words on screen: active users wear a green ring + dot on the avatar; off and deleted ones lose
  // both and the row dims (shape and contrast, not colour alone). Screen readers hear it in words.
  const online = !deleted && user.isActive
  const statusLabel = deleted ? t('list.colDeleted') : user.isActive ? t('list.active') : t('list.disabled')
  const phone = user.phone ? `${user.phonePrefix ?? ''} ${formatNational(user.phone)}`.trim() : null
  const contact = [user.email, phone].filter(Boolean).join(' · ') || t('list.contactNone')

  return (
    <Card onPress={deleted ? undefined : onEdit} hasButtons style={isMe ? styles.mine : undefined}>
      <View style={styles.row}>
        <View style={[styles.ring, online ? styles.ringOn : null]}>
          <View style={[styles.avatar, { backgroundColor: avatar.bg }]}>
            <Text weight="semibold" style={{ color: avatar.fg }}>
              {initialsOf(user)}
            </Text>
          </View>
          {online ? <View style={styles.onlineDot} /> : null}
        </View>

        <View
          style={[styles.info, inactive ? styles.dim : null]}
          {...cardBody(deleted ? undefined : onEdit, `${fullName(user) || user.email || '—'}, ${t(`roles.${user.role}`, { defaultValue: user.role })}, ${statusLabel}`)}
        >
          <View style={styles.nameLine}>
            <Text weight="semibold" numberOfLines={1} style={styles.name}>
              {fullName(user) || user.email || '—'}
            </Text>
            {isMe ? <Badge label={t('list.you')} tone="primary" /> : null}
          </View>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {contact}
          </Text>
          <View style={styles.meta}>
            <Badge label={t(`roles.${user.role}`, { defaultValue: user.role })} tone="neutral" />
            {deleted ? (
              <Text variant="caption" tone="muted" numberOfLines={1} style={styles.shrink}>
                {t('list.colDeleted')} {format.date(user.deletedAt)}
              </Text>
            ) : null}
          </View>
        </View>

        {deleted ? (
          manageable ? <Button size="sm" variant="outline" block={false} icon={RotateCcw} label={t('list.restore')} onPress={onRestore} loading={busy} /> : null
        ) : manageable ? (
          <View style={styles.actions}>
            <IconButton icon={Power} tone={user.isActive ? 'neutral' : 'success'} label={user.isActive ? t('list.disable') : t('list.enable')} onPress={onToggle} disabled={busy} />
            <IconButton icon={Trash2} tone="error" label={t('list.delete')} onPress={onDelete} disabled={busy} />
          </View>
        ) : null}
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  mine: { borderColor: theme.color.primary, borderWidth: 1.5, backgroundColor: withOpacity(theme.color.primary, 0.06) },
  // The ring sits 2px off the avatar so it reads as a ring, not a thicker avatar.
  ring: { width: 50, height: 50, borderRadius: 25, padding: 2, borderWidth: 2, borderColor: 'transparent' },
  ringOn: { borderColor: theme.color.success },
  avatar: { flex: 1, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  onlineDot: { position: 'absolute', right: -1, bottom: -1, width: 13, height: 13, borderRadius: 7, backgroundColor: theme.color.success, borderWidth: 2, borderColor: theme.color.surface },
  info: { flex: 1, minWidth: 0, gap: theme.space.xs },
  dim: { opacity: 0.6 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  name: { flexShrink: 1 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  shrink: { flexShrink: 1 },
  actions: { flexDirection: 'row', gap: theme.space.sm }
})
