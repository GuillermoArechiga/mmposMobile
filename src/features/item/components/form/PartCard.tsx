import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Trash2 } from 'lucide-react-native'
import { useFormPhotos } from '@/shared/photo/photos'
import { PhotoThumb } from '@/shared/photo/ProductPhoto'
import { theme } from '@/shared/theme/theme'
import { IconButton } from '@/shared/ui/IconButton'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { cardBody, cardOutside } from '@/shared/ui/splitAccess'
import { Text } from '@/shared/ui/Text'

/** The variations, extras or ingredients of a product, side by side; `wide` when each has fields inside. */
export function PartGrid({ wide = false, children }: { wide?: boolean; children: ReactNode }) {
  return (
    <ResponsiveGrid minItem={wide ? 240 : 140} max={3}>
      {children}
    </ResponsiveGrid>
  )
}

type Props = {
  title: string
  /** After the title, quieter: an ingredient's variation. */
  aside?: string | null
  detail: string
  /** Undefined: this kind has no photos. */
  photoId?: string | null
  onPress?: () => void
  onRemove: () => void
  removeLabel: string
  children?: ReactNode
}

/** One of them: name, price or quantity, and the button that takes it off. Tapped, it opens. */
export function PartCard({ title, aside, detail, photoId, onPress, onRemove, removeLabel, children }: Props) {
  const photos = useFormPhotos()
  const body = (
    <>
      <View style={styles.row} {...(onPress ? cardBody(onPress, [title, aside, detail].filter(Boolean).join(', ')) : null)}>
        {photoId ? <PhotoThumb source={photos} photoId={photoId} /> : null}
        <Text weight="semibold" style={styles.flex} numberOfLines={1}>
          {title}
          {aside ? <Text tone="muted">{` · ${aside}`}</Text> : null}
        </Text>
      </View>
      <View style={styles.row}>
        <Text variant="caption" tone="secondary" style={styles.flex} numberOfLines={1}>
          {detail}
        </Text>
        <IconButton icon={Trash2} tone="error" label={removeLabel} onPress={onRemove} />
      </View>
      {children}
    </>
  )
  if (!onPress) return <View style={styles.card}>{body}</View>
  return (
    <Pressable onPress={onPress} {...cardOutside} style={({ pressed }) => [styles.card, pressed ? styles.pressed : null]}>
      {body}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: { flexGrow: 1, gap: theme.space.sm, padding: theme.space.md, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: theme.color.border, backgroundColor: theme.color.surface },
  pressed: { borderColor: theme.color.primary, backgroundColor: theme.color.primaryTint },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm },
  flex: { flex: 1, minWidth: 0 }
})
