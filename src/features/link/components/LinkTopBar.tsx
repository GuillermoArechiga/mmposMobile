import type { ReactNode } from 'react'
import { AppBar } from '@/shared/ui/AppBar'
import { HomeButton } from '@/features/setup/components/HomeButton'
import { DeviceOptions } from './DeviceOptions'

/** The top of a linked screen with nothing of its own to say: the main menu on the left, the ⋮ menu on the right. */
export function LinkTopBar({ options }: { /** The screen's own ⋮ menu; the common one otherwise. */ options?: ReactNode }) {
  return <AppBar leading={<HomeButton />} actions={options ?? <DeviceOptions />} />
}
