import { useEffect, useState, type ReactNode } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { Image } from 'expo-image'
import { Package } from 'lucide-react-native'
import { theme } from '../theme/theme'
import type { PhotoSize, PhotoSource } from './photoPlace.ts'

/** A photo that is not there yet (the main is still downloading it, no signal) is asked for again. */
const RETRY_MS = 60_000

type Props = {
  source: PhotoSource | null
  photoId: string | null
  size?: PhotoSize
  /** The frame, always the same size with or without a picture: lists never jump. */
  style: StyleProp<ViewStyle>
  /** What the frame shows without a picture; a quiet product icon otherwise. */
  children?: ReactNode
}

/** A product, variation or extra's photo filling a fixed frame. Decorative: its name is always written next to it. */
export function ProductPhoto({ source, photoId, size = 'thumb', style, children }: Props) {
  const image = photoId ? (source?.image(photoId, size) ?? null) : null
  const [failedUri, setFailedUri] = useState<string | null>(null)
  useEffect(() => {
    if (!failedUri) return undefined
    const timer = setTimeout(() => setFailedUri(null), RETRY_MS)
    return () => clearTimeout(timer)
  }, [failedUri])

  return (
    <View style={[styles.frame, style]} accessible={false} importantForAccessibility="no-hide-descendants">
      {image && image.uri !== failedUri ? (
        <Image
          source={{ uri: image.uri, headers: image.headers }}
          cachePolicy={image.cachePolicy}
          recyclingKey={image.uri}
          contentFit="cover"
          accessible={false}
          onError={() => setFailedUri(image.uri)}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        (children ?? <Package size={18} color={theme.color.textFaint} />)
      )}
    </View>
  )
}

/** The small square used in rows. */
export function PhotoThumb({ source, photoId, children }: Pick<Props, 'source' | 'photoId' | 'children'>) {
  return (
    <ProductPhoto source={source} photoId={photoId} style={styles.thumb}>
      {children}
    </ProductPhoto>
  )
}

const styles = StyleSheet.create({
  frame: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: theme.radius.field, backgroundColor: theme.color.primaryTint },
  thumb: { width: 40, height: 40 }
})
