import { useCallback, useState, type ReactNode } from 'react'
import { StyleSheet } from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useStaffSession } from '@/shared/lan/staffSession'
import { theme } from '@/shared/theme/theme'
import { SellContent } from '@/features/pos/pages/SellContent'
import { TopBar } from '@/features/shell/components/TopBar'
import { mayOpen } from '../domain/mainMenu'
import { useMain } from '../hooks/useMain'

/** A till screen fills the page under the top bar and scrolls on its own. */
function TillScreen({ back, children }: { back?: (() => void) | null; children: ReactNode }) {
  return (
    <SafeAreaView style={styles.fill} edges={['left', 'right', 'bottom']}>
      <TopBar backTo={back ?? undefined} />
      {children}
    </SafeAreaView>
  )
}

/** Point of sale: the restaurant's or the shop's. */
export function SellPage() {
  const { locationId } = useMain()
  const router = useRouter()
  const staff = useStaffSession((s) => s.user)
  const [back, setBack] = useState<(() => void) | null>(null)
  const onBackChange = useCallback((next: (() => void) | null) => setBack(() => next), [])
  return (
    <TillScreen back={back}>
      <SellContent locationId={locationId} onBackChange={onBackChange} onTables={mayOpen(staff, 'tables') ? () => router.navigate('/main/tables?from=sell') : undefined} />
    </TillScreen>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: theme.color.page }
})
