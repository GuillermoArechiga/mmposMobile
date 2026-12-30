import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { theme } from '@/shared/theme/theme'
import { HomeButton } from '@/features/setup/components/HomeButton'
import { DeviceOptions } from './DeviceOptions'

/** The top of a linked screen that has no bar of its own: the main menu on the left, the ⋮ menu on the right. */
export function LinkTopBar({ options }: { /** The screen's own ⋮ menu; the common one otherwise. */ options?: ReactNode }) {
  return (
    <View style={styles.bar}>
      <HomeButton />
      {options ?? <DeviceOptions />}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.space.md }
})
