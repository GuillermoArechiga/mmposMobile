import '@/i18n'
import { useEffect, useState } from 'react'
import { LogBox } from 'react-native'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import * as SplashScreen from 'expo-splash-screen'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { useAppFonts } from '@/shared/theme/fonts'
import { useMenuPhotosStore } from '@/shared/photo/useMenuPhotosStore'
import { theme } from '@/shared/theme/theme'
import { useLanguageStore } from '@/i18n/languageStore'
import { useDeviceModeStore } from '@/features/setup/store/useDeviceModeStore'

SplashScreen.preventAutoHideAsync()

// Known React Native dev-only noise: native-driven animations (screen transitions, sheets, the keyboard) emit this
// when no JS listener is attached. It is not an error and never shows in release builds.
LogBox.ignoreLogs(['Sending `onAnimatedValueUpdate` with no listeners registered'])

/** Reads what this phone remembers (language choice, mode, main-device link) before the first screen shows. */
async function restoreLocalState() {
  // Each restore is independent: a failure in one must not strand the others (or the splash).
  const session = useAuthStore.getState().hydrate()
  await Promise.allSettled([useLanguageStore.getState().hydrate(), useDeviceModeStore.getState().hydrate(), useMenuPhotosStore.getState().hydrate()])
  // A main POS opens without the server; the others show a sign-in or their data, so they wait to know which.
  if (useDeviceModeStore.getState().mode !== 'main') await Promise.allSettled([session])
}

/** Root: bundled fonts, saved local state and the dark page background for every screen. */
export default function RootLayout() {
  const fontsLoaded = useAppFonts()
  const [restored, setRestored] = useState(false)

  useEffect(() => {
    void restoreLocalState().finally(() => setRestored(true))
  }, [])

  const ready = fontsLoaded && restored
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync()
  }, [ready])

  if (!ready) return null

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'fade',
          contentStyle: { backgroundColor: theme.color.page }
        }}
      />
    </>
  )
}
