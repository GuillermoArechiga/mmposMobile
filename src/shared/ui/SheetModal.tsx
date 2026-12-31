import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { ChevronLeft, X } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { theme } from '../theme/theme'
import { windowClassFor } from '../layout/windowClass.ts'
import { useWindowClass } from '../layout/useWindowClass.ts'
import { Text } from './Text'

type Props = { visible: boolean; title: string; onClose: () => void; /** Content in two columns on a tablet. */ wide?: boolean; /** One step back inside the sheet. */ onBack?: () => void; /** Over the sheet: a short confirmation. */ overlay?: ReactNode; children: ReactNode }

const PinContext = createContext<(footer: ReactNode) => void>(() => {})

/** What always stays in sight at the bottom of the sheet, above the keyboard: the button that ends it. */
export function SheetFooter({ children }: { children: ReactNode }) {
  const pin = useContext(PinContext)
  useEffect(() => pin(children), [pin, children])
  useEffect(() => () => pin(null), [pin])
  return null
}

const RaiseContext = createContext<(part: ComponentRef<typeof View> | null) => void>(() => {})

/** Scrolls the sheet until that part is at its top: a search near the end, whose results the keyboard would cover. */
export const useRaiseInSheet = () => useContext(RaiseContext)

/** Widest a dialog grows on a tablet. */
const DIALOG_MAX_WIDTH = 600
const WIDE_DIALOG_MAX_WIDTH = 900

/**
 * Bottom sheet for forms and details on a phone: inset 16px, one scrolling body (design rules for modals). On a
 * tablet the same content is a centred dialog: a full-width sheet across 1000+ dp would put the form's fields far
 * from the title and the thumbs.
 */
export function SheetModal({ visible, title, onClose, wide = false, onBack, overlay, children }: Props) {
  const { width } = useWindowClass()
  const { t } = useTranslation('common')
  const [footer, setFooter] = useState<ReactNode>(null)
  const dialog = windowClassFor(width) !== 'compact'
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null)
  const bodyRef = useRef<ComponentRef<typeof View>>(null)
  const raise = useCallback((part: ComponentRef<typeof View> | null) => {
    if (part && bodyRef.current) part.measureLayout(bodyRef.current, (_, y) => scrollRef.current?.scrollTo({ y, animated: true }))
  }, [])
  return (
    <Modal visible={visible} transparent animationType={dialog ? 'fade' : 'slide'} onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.fill, dialog ? styles.fillDialog : null]}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={title} />
        <View style={[styles.sheet, dialog ? styles.dialog : null, dialog && wide ? styles.wide : null]}>
          <View style={styles.header}>
            {onBack ? (
              <Pressable onPress={onBack} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('back')}>
                <ChevronLeft size={22} color={theme.color.textSecondary} />
              </Pressable>
            ) : null}
            <Text variant="heading" style={styles.title} numberOfLines={2}>
              {title}
            </Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('close')}>
              <X size={20} color={theme.color.textSecondary} />
            </Pressable>
          </View>
          <ScrollView ref={scrollRef} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View ref={bodyRef} collapsable={false} style={styles.body}>
              <RaiseContext value={raise}>
                <PinContext value={setFooter}>{children}</PinContext>
              </RaiseContext>
            </View>
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
      {overlay}
    </Modal>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  fillDialog: { justifyContent: 'center', alignItems: 'center', padding: theme.gutter },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: theme.color.scrim },
  sheet: {
    maxHeight: '88%',
    backgroundColor: theme.color.surface,
    borderTopLeftRadius: theme.radius.hero,
    borderTopRightRadius: theme.radius.hero,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border
  },
  dialog: { width: '100%', maxWidth: DIALOG_MAX_WIDTH, maxHeight: '90%', borderRadius: theme.radius.hero },
  wide: { maxWidth: WIDE_DIALOG_MAX_WIDTH },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.space.md,
    padding: theme.gutter,
    borderBottomWidth: theme.borderWidth,
    borderBottomColor: theme.color.border
  },
  title: { flex: 1 },
  footer: { padding: theme.gutter, gap: theme.space.md, paddingBottom: theme.space.x3, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  body: { padding: theme.gutter, gap: theme.space.lg, paddingBottom: theme.space.x5 }
})
