import { StyleSheet, View } from 'react-native'
import { Redirect, Tabs } from 'expo-router'
import { FEATURES } from '@/shared/config/features'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { theme } from '@/shared/theme/theme'
import { AppMenu, PermanentMenu } from '@/features/shell/components/AppMenu'
import { useShellFrame } from '@/features/shell/shellFrame'
import { MAIN_SCREENS } from '@/features/mainPos/domain/mainMenu'
import { MainGate } from '@/features/mainPos/pages/MainGate'

/** The main POS: the desktop's pages behind its gate (this location's main, unlocked with a PIN). */
export default function MainLayout() {
  if (!FEATURES.mainPos) return <Redirect href="/setup" />
  return (
    <MainGate>
      <MainPages />
    </MainGate>
  )
}

/** Hidden tabs driven by the menu, like the admin console (src/app/manager/_layout.tsx): each page is built once and kept. */
function MainPages() {
  const { sidebar } = useWindowClass()
  const { drawer } = useShellFrame()
  return (
    <>
      <View style={styles.row}>
        {sidebar && !drawer ? <PermanentMenu /> : null}
        <View style={styles.page}>
          <Tabs
            backBehavior="history"
            screenOptions={{
              headerShown: false,
              tabBarStyle: { display: 'none' },
              lazy: true,
              freezeOnBlur: true,
              animation: 'none',
              sceneStyle: { backgroundColor: theme.color.page }
            }}
          >
            {MAIN_SCREENS.map((name) => (
              <Tabs.Screen key={name} name={name} />
            ))}
          </Tabs>
        </View>
      </View>
      <AppMenu />
    </>
  )
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row', backgroundColor: theme.color.page },
  page: { flex: 1, minWidth: 0 }
})
