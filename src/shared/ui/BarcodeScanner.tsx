import { useEffect, useRef, useState } from 'react'
import { Animated, Easing, Linking, Modal, Platform, Pressable, StyleSheet, Vibration, View, useWindowDimensions } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { CameraOff, Flashlight, FlashlightOff, X } from 'lucide-react-native'
import { acceptScan, NO_SCAN, normalizeScan } from '../barcode/scanPolicy'
import { withOpacity } from '../theme/color'
import { MEDIUM_MIN } from '../layout/windowClass.ts'
import { theme } from '../theme/theme'
import { Button } from './Button'
import { Text } from './Text'

// 1D retail labels (what shops print) plus the common logistics ones.
const BARCODE_TYPES = ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'code93', 'itf14', 'codabar'] as const

type CameraModule = typeof import('expo-camera')
type Phase = { kind: 'starting' } | { kind: 'ready'; camera: CameraModule } | { kind: 'denied' } | { kind: 'unavailable' }

type Props = {
  visible: boolean
  onScan: (code: string) => void
  onClose: () => void
  /** `qr` reads QR codes only (e.g. linking to the main device), with a square frame. */
  kind?: 'barcode' | 'qr'
}

/**
 * Full-screen camera scanner: the back camera, a framed target, a torch button, one code reported to `onScan` (the
 * host closes it). The camera module loads on demand, so a build without the native camera shows a message instead of
 * crashing, and the camera is released as soon as the scanner closes.
 */
export function BarcodeScanner({ visible, onScan, onClose, kind = 'barcode' }: Props) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent supportedOrientations={['portrait', 'landscape']}>
      <ScannerBody onScan={onScan} onClose={onClose} kind={kind} />
    </Modal>
  )
}

function ScannerBody({ onScan, onClose, kind = 'barcode' }: Omit<Props, 'visible'>) {
  const { t } = useTranslation()
  const { width } = useWindowDimensions()
  const [phase, setPhase] = useState<Phase>({ kind: 'starting' })
  const [torch, setTorch] = useState(false)
  const last = useRef(NO_SCAN)

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const camera = await import('expo-camera')
        let permission = await camera.Camera.getCameraPermissionsAsync()
        if (!permission.granted && permission.canAskAgain) permission = await camera.Camera.requestCameraPermissionsAsync()
        if (active) setPhase(permission.granted ? { kind: 'ready', camera } : { kind: 'denied' })
      } catch {
        if (active) setPhase({ kind: 'unavailable' })
      }
    })()
    return () => {
      active = false
    }
  }, [])

  const handle = ({ type, data }: { type: string; data: string }) => {
    const { accept, next } = acceptScan(last.current, normalizeScan(type, data), Date.now())
    last.current = next
    if (!accept || !next.code) return
    if (Platform.OS === 'android') Vibration.vibrate(60)
    onScan(next.code)
  }

  // A tablet's camera view is much bigger: a larger frame is easier to aim than a 380 dp one in the middle of it.
  const frameWidth = Math.min(width * 0.82, width >= MEDIUM_MIN ? 520 : 380)
  const frameHeight = kind === 'qr' ? frameWidth : frameWidth * 0.5

  return (
    <View style={styles.screen}>
      {phase.kind === 'ready' ? (
        <phase.camera.CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: kind === 'qr' ? ['qr'] : [...BARCODE_TYPES] }}
          onBarcodeScanned={handle}
        />
      ) : null}

      {phase.kind === 'ready' ? (
        <View style={styles.overlay} pointerEvents="box-none">
          <View style={[styles.mask, styles.maskTop]} />
          <View style={{ height: frameHeight, flexDirection: 'row' }}>
            <View style={[styles.mask, styles.fill]} />
            <View style={{ width: frameWidth }}>
              <Corners />
              <ScanLine travel={frameHeight} />
            </View>
            <View style={[styles.mask, styles.fill]} />
          </View>
          <View style={[styles.mask, styles.maskBottom]}>
            <Text weight="medium" style={styles.hint}>
              {t('inventory:scanHint')}
            </Text>
            <Pressable
              onPress={() => setTorch((on) => !on)}
              accessibilityRole="button"
              accessibilityLabel={t('inventory:scanTorch')}
              accessibilityState={{ selected: torch }}
              style={[styles.torch, torch ? styles.torchOn : null]}
            >
              {torch ? <Flashlight size={22} color={theme.color.primary} /> : <FlashlightOff size={22} color={theme.color.text} />}
            </Pressable>
          </View>
        </View>
      ) : null}

      {phase.kind === 'denied' || phase.kind === 'unavailable' ? (
        <View style={styles.message}>
          <CameraOff size={44} color={theme.color.textMuted} strokeWidth={1.4} />
          <Text tone="secondary" style={styles.messageText}>
            {t(phase.kind === 'denied' ? 'inventory:scanPermissionDenied' : 'inventory:scanCameraError')}
          </Text>
          {phase.kind === 'denied' ? <Button label={t('inventory:scanOpenSettings')} onPress={() => void Linking.openSettings()} block={false} /> : null}
        </View>
      ) : null}

      <SafeAreaView edges={['top']} style={styles.top} pointerEvents="box-none">
        <View style={styles.topBar}>
          <Text variant="heading" weight="bold" numberOfLines={1} style={styles.title}>
            {t('inventory:scanTitle')}
          </Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('common:close')} style={styles.close}>
            <X size={20} color={theme.color.text} />
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  )
}

/** The four bracket corners of the target. */
function Corners() {
  return (
    <>
      <View style={[styles.corner, styles.tl]} />
      <View style={[styles.corner, styles.tr]} />
      <View style={[styles.corner, styles.bl]} />
      <View style={[styles.corner, styles.br]} />
    </>
  )
}

/** A thin line sweeping the target, so it is clear the camera is looking. */
function ScanLine({ travel }: { travel: number }) {
  const [progress] = useState(() => new Animated.Value(0))
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(progress, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true })
      ])
    )
    loop.start()
    return () => loop.stop()
  }, [progress])
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [8, travel - 10] })
  return <Animated.View pointerEvents="none" style={[styles.line, { transform: [{ translateY }] }]} />
}

const CORNER = 30
const corner = { position: 'absolute', width: CORNER, height: CORNER, borderColor: theme.color.primary, borderWidth: 4 } as const

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.color.page },
  fill: { flex: 1 },
  overlay: { ...StyleSheet.absoluteFill },
  mask: { backgroundColor: theme.color.scrim },
  maskTop: { flex: 1 },
  maskBottom: { flex: 1.3, alignItems: 'center', gap: theme.space.xl, paddingTop: theme.space.xl },
  hint: { textAlign: 'center', paddingHorizontal: theme.gutter },
  torch: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withOpacity(theme.color.text, 0.12),
    borderWidth: theme.borderWidth,
    borderColor: withOpacity(theme.color.text, 0.2)
  },
  torchOn: { backgroundColor: theme.color.primaryTint, borderColor: theme.color.primary },
  corner: { ...corner },
  tl: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 14 },
  tr: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 14 },
  bl: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 14 },
  br: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 14 },
  line: { position: 'absolute', left: 12, right: 12, height: 2, borderRadius: 1, backgroundColor: withOpacity(theme.color.primary, 0.9) },
  top: { position: 'absolute', top: 0, left: 0, right: 0 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingHorizontal: theme.gutter, paddingVertical: theme.space.md },
  title: { flex: 1 },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: withOpacity(theme.color.text, 0.12) },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.space.lg, paddingHorizontal: theme.gutter * 2 },
  messageText: { textAlign: 'center' }
})
