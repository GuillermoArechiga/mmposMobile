import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { X } from 'lucide-react-native'
import { theme } from '../theme/theme'
import { Text } from './Text'

type Props = { visible: boolean; title: string; onClose: () => void; children: ReactNode }

/** Bottom sheet for forms and details: inset 16px, one scrolling body (design rules for modals). */
export function SheetModal({ visible, title, onClose, children }: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.fill}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={title} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text variant="heading" style={styles.title} numberOfLines={2}>
              {title}
            </Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="close">
              <X size={20} color={theme.color.textSecondary} />
            </Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: theme.color.scrim },
  sheet: {
    maxHeight: '88%',
    backgroundColor: theme.color.surface,
    borderTopLeftRadius: theme.radius.hero,
    borderTopRightRadius: theme.radius.hero,
    borderWidth: theme.borderWidth,
    borderColor: theme.color.border
  },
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
  body: { padding: theme.gutter, gap: theme.space.lg, paddingBottom: theme.space.x5 }
})
