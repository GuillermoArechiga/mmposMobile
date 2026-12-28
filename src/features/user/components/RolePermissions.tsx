import { useState } from 'react'
import { Boxes, RotateCcw, Settings2, ShoppingCart, WalletCards } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { SectionCard } from '@/shared/ui/SectionCard'
import { SegmentedControl } from '@/shared/ui/SegmentedControl'
import { ListSkeleton } from '@/shared/ui/Skeleton'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { Text } from '@/shared/ui/Text'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { businessService } from '@/features/business/services/businessService'
import { isPermissionOn, needsSell, PERMISSION_GROUPS, PERMISSION_ROLES, withPermission, type PermissionRole } from '../../../engine/rolePermissions.js'

const ICONS = {
  sales: ShoppingCart,
  drawer: WalletCards,
  stock: Boxes,
  device: Settings2
}

/** What each role may do on the tills. Every switch saves on its own; administrators may always do everything. */
export function RolePermissions() {
  const businessId = useAuthStore((s) => s.user?.business?.id ?? s.user?.businessId ?? null)
  const state = useLiveQuery<{ rolePermissions: string | null }>({
    cacheKey: queryKey('all', 'rolePermissions', { id: businessId }),
    fetcher: async () => ({
      rolePermissions: businessId ? ((await businessService.get(businessId))?.rolePermissions ?? null) : null
    }),
    enabled: Boolean(businessId)
  })
  return (
    <QueryBoundary state={state} skeleton={<ListSkeleton rows={6} />} onRetry={() => void state.refetch()}>
      {(data) => (businessId ? <Switches businessId={businessId} saved={data.rolePermissions} onSaved={() => state.refetch()} /> : null)}
    </QueryBoundary>
  )
}

function Switches({ businessId, saved, onSaved }: { businessId: string; saved: string | null; onSaved: () => Promise<unknown> }) {
  const { t } = useTranslation('user')
  const [role, setRole] = useState<PermissionRole>('CASHIER')
  // The switch moves at once and goes back if the server refuses it.
  const [pending, setPending] = useState<{ value: string | null } | null>(null)
  const [failure, setFailure] = useState<AppError | null>(null)
  const stored = pending ? pending.value : saved

  async function save(value: string | null) {
    setPending({ value })
    setFailure(null)
    try {
      await businessService.update({ id: businessId, rolePermissions: value })
      await onSaved()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setPending(null)
    }
  }

  const sells = isPermissionOn(role, 'sell', stored)
  return (
    <>
      <Text variant="caption" tone="muted">
        {t('permissions.intro')}
      </Text>
      <SegmentedControl
        options={PERMISSION_ROLES.map((value) => ({
          value,
          label: t(`roles.${value}`)
        }))}
        value={role}
        onChange={setRole}
      />
      {failure ? <Alert message={serverText(failure.serverMessage) ?? t(userMessageKey(failure))} /> : null}
      {PERMISSION_GROUPS.map(({ id, permissions }) => (
        <SectionCard key={id} title={t(`permissions.groups.${id}`)} icon={ICONS[id as keyof typeof ICONS]}>
          {permissions.map((permission) => {
            const blocked = needsSell(permission) && !sells
            return (
              <SwitchRow
                key={permission}
                label={t(`permissions.names.${permission}`)}
                hint={t(blocked ? 'permissions.needsSell' : `permissions.hints.${permission}`)}
                value={!blocked && isPermissionOn(role, permission, stored)}
                disabled={blocked || pending !== null}
                onChange={(on) => void save(withPermission(stored, role, permission, on))}
              />
            )
          })}
        </SectionCard>
      ))}
      <Text variant="caption" tone="muted">
        {t('permissions.others')}
      </Text>
      <Button variant="ghost" icon={RotateCcw} label={t('permissions.reset')} disabled={stored === null || pending !== null} onPress={() => void save(null)} />
    </>
  )
}
