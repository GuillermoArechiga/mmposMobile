import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useLinkStore } from '@/shared/lan/linkStore'
import type { PairingKind } from '@/shared/lan/pairing'
import { useFollowMain } from '@/shared/lan/useFollowMain'
import { LoadingState } from '@/shared/ui/StateViews'
import { useChangeMode } from '@/features/setup/hooks/useChangeMode'
import { LinkPage } from '../pages/LinkPage'
import { LinkedSuccess } from './LinkedSuccess'
import { MainStatus } from './MainStatus'

const RETRY_MS = 5000

/**
 * The first thing every LAN mode shows (handheld POS, kitchen display, secondary display): read what this phone
 * remembers, link it to the main if it is not (PIN or QR; `wants` makes the main refuse a PIN made for another kind),
 * confirm the link for a moment, then show the mode's own screen. A phone already linked for another mode is changed
 * on the main first, without linking again.
 */
export function LinkGate({ minApiVersion, wants, children }: { minApiVersion: number; wants: PairingKind; children: ReactNode }) {
  const status = useLinkStore((s) => s.status)
  const role = useLinkStore((s) => s.role)
  const hydrate = useLinkStore((s) => s.hydrate)
  const switchRole = useLinkStore((s) => s.switchRole)
  const justLinked = useLinkStore((s) => s.justLinked)
  const ackLinked = useLinkStore((s) => s.ackLinked)
  const mainName = useLinkStore((s) => s.mainName)
  const deviceName = useLinkStore((s) => s.deviceName)
  const changeMode = useChangeMode()

  useEffect(() => {
    if (status === 'loading') void hydrate()
  }, [status, hydrate])

  // What the main is (restaurant or store) can change while this screen is open.
  useFollowMain(status === 'linked')

  const switching = status === 'linked' && role !== wants
  const [failure, setFailure] = useState<AppError | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!switching) return undefined
    let alive = true
    switchRole(wants, minApiVersion).then(
      () => alive && setFailure(null),
      (err) => alive && setFailure(toAppError(err))
    )
    return () => {
      alive = false
    }
  }, [switching, wants, minApiVersion, attempt, switchRole])
  // The main may only be off for a moment: keep asking.
  useEffect(() => {
    if (!switching || !failure?.isConnectivity) return undefined
    const again = setTimeout(() => setAttempt((n) => n + 1), RETRY_MS)
    return () => clearTimeout(again)
  }, [switching, failure])

  if (status === 'loading') return <LoadingState />
  if (status === 'unlinked') return <LinkPage minApiVersion={minApiVersion} wants={wants} onBack={changeMode} />
  // Just linked: say so (and to which main) for a moment before the mode opens.
  if (justLinked) return <LinkedSuccess mainName={mainName} deviceName={deviceName} onDone={ackLinked} />
  if (switching) return <Switching failure={failure} onRetry={() => setAttempt((n) => n + 1)} />
  return <>{children}</>
}

/** The main has not changed this phone's mode yet: asking, or why it cannot (the ⋮ menu offers the ways out). */
function Switching({ failure, onRetry }: { failure: AppError | null; onRetry: () => void }) {
  const { t } = useTranslation('pos')
  const { t: tAll } = useTranslation()
  if (!failure) return <MainStatus title={t('gate.connecting')} waiting onRetry={onRetry} />
  if (failure.isConnectivity) return <MainStatus title={tAll(userMessageKey(failure))} unreachable onRetry={onRetry} />
  if (failure.code === 'MAIN_TOO_OLD') return <MainStatus title={tAll(userMessageKey(failure))} onRetry={onRetry} />
  return <MainStatus title={t('gate.switchFailedTitle')} body={t('gate.switchFailedBody')} onRetry={onRetry} />
}
