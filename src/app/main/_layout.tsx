import { Redirect } from 'expo-router'
import { FEATURES } from '@/shared/config/features'
import { ShellPages } from '@/features/shell/components/ShellPages'
import { MAIN_SCREENS } from '@/features/mainPos/domain/mainMenu'
import { MainGate } from '@/features/mainPos/pages/MainGate'

/** The main POS: the desktop's pages behind its gate (this location's main, unlocked with a PIN). */
export default function MainLayout() {
  if (!FEATURES.mainPos) return <Redirect href="/setup" />
  return (
    <MainGate>
      <ShellPages screens={MAIN_SCREENS} />
    </MainGate>
  )
}
