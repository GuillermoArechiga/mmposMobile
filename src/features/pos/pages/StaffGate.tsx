import { useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { userMessageKey } from '@/shared/api/errors'
import { useFormatSettings } from '@/shared/format/formatSettings'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { useLinkStore } from '@/shared/lan/linkStore'
import { useStaffSession } from '@/shared/lan/staffSession'
import { queryKey } from '@/shared/query/queryState'
import { MainStatus } from '@/features/link/components/MainStatus'
import { StaffOptions } from '../components/StaffFrame'
import { posKind } from '../domain/menu'
import type { PosContext } from '../schemas'
import { posService } from '../services/posService'
import { usePosSession } from '../store/usePosSession'
import { LockScreen } from './LockScreen'

/**
 * What a phone that staff unlock needs before its own screen: the main's context (signed in, with a location), then a
 * PIN the main accepts for this mode. `roleMessage` explains a refused role.
 */
export function StaffGate({ roleMessage, children }: { roleMessage?: string; children: (locationId: string) => ReactNode }) {
  const { t } = useTranslation('pos')
  const mainName = useLinkStore((s) => s.mainName)
  const savedPosType = useLinkStore((s) => s.posType)
  const setContext = usePosSession((s) => s.setContext)
  const context = useLiveQuery<PosContext>({
    cacheKey: queryKey('lan', 'context'),
    fetcher: () => posService.context()
  })
  const staff = useStaffSession((s) => s.user)

  const business = context.data?.business ?? null
  const device = context.data?.device ?? null
  useEffect(() => {
    if (!context.data) return
    useFormatSettings.getState().setCurrency(business?.currency)
    setContext({
      // The saved type follows the main while this screen is open (LinkGate); the context is read less often.
      kind: posKind(savedPosType ?? device?.posType),
      locationId: device?.locationId ?? null,
      businessName: business?.name ?? null,
      mainName
    })
  }, [context.data, business, device, savedPosType, mainName, setContext])

  if (!context.data) {
    const { error } = context
    return (
      <MainStatus
        title={error ? t(userMessageKey(error)) : t('gate.connecting')}
        waiting={!error}
        unreachable={!error || error.isConnectivity}
        onRetry={() => void context.refetch()}
        options={<StaffOptions />}
      />
    )
  }
  if (!context.data.signedIn) return <MainStatus title={t('gate.notSignedInTitle')} body={t('gate.notSignedInBody')} onRetry={() => void context.refetch()} options={<StaffOptions />} />
  if (!device?.locationId) return <MainStatus title={t('gate.noLocationTitle')} body={t('gate.noLocationBody')} onRetry={() => void context.refetch()} options={<StaffOptions />} />

  const title = business?.name || mainName || 'mmPos'
  if (!staff) return <LockScreen title={title} subtitle={mainName} footer={<StaffOptions />} roleMessage={roleMessage} />
  return <>{children(device.locationId)}</>
}
