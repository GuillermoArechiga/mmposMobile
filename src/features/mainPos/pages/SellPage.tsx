import type { ReactNode } from 'react'
import { StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { theme } from '@/shared/theme/theme'
import { MainQuickInventory } from '@/features/inventory/components/MainQuickInventory'
import { SellContent } from '@/features/pos/pages/SellContent'
import { TopBar } from '@/features/shell/components/TopBar'
import { useMain } from '../hooks/useMain'

/** A till screen fills the page under the top bar and scrolls on its own. */
function TillScreen({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.fill}>
      <TopBar />
      {children}
    </SafeAreaView>
  )
}

/** Point of sale: the restaurant's or the shop's. */
export function SellPage() {
  const { locationId } = useMain()
  return (
    <TillScreen>
      <SellContent locationId={locationId} />
    </TillScreen>
  )
}

/** Goods that arrived, for whoever may receive them without being an administrator. */
export function ReceivePage() {
  const { locationId } = useMain()
  return (
    <TillScreen>
      <MainQuickInventory locationId={locationId} />
    </TillScreen>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: theme.color.page }
})
