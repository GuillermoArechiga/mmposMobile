import { useEffect, type ReactNode } from 'react'
import { useLinkStore } from '@/shared/lan/linkStore'
import type { PairingKind } from '@/shared/lan/pairing'
import { LoadingState } from '@/shared/ui/StateViews'
import { useChangeMode } from '@/features/setup/hooks/useChangeMode'
import { LinkPage } from '../pages/LinkPage'
import { LinkedSuccess } from './LinkedSuccess'

/**
 * The first thing every LAN mode shows (handheld POS, kitchen display): read what this phone remembers, link it to the
 * main if it is not (PIN or QR; `wants` makes the main refuse a PIN made for another kind), confirm the link for a
 * moment, then show the mode's own screen.
 */
export function LinkGate({ minApiVersion, wants, children }: { minApiVersion: number; wants: PairingKind; children: ReactNode }) {
  const status = useLinkStore((s) => s.status)
  const hydrate = useLinkStore((s) => s.hydrate)
  const justLinked = useLinkStore((s) => s.justLinked)
  const ackLinked = useLinkStore((s) => s.ackLinked)
  const mainName = useLinkStore((s) => s.mainName)
  const deviceName = useLinkStore((s) => s.deviceName)
  const changeMode = useChangeMode()

  useEffect(() => {
    if (status === 'loading') void hydrate()
  }, [status, hydrate])

  if (status === 'loading') return <LoadingState />
  if (status === 'unlinked') return <LinkPage minApiVersion={minApiVersion} wants={wants} onBack={changeMode} />
  // Just linked: say so (and to which main) for a moment before the mode opens.
  if (justLinked) return <LinkedSuccess mainName={mainName} deviceName={deviceName} onDone={ackLinked} />
  return <>{children}</>
}
