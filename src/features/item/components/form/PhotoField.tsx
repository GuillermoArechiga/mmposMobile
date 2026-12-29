import { useState } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import { Camera, CircleAlert, ImageUp, Images, RefreshCw, RotateCcw, Trash2 } from 'lucide-react-native'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { useFormPhotos } from '@/shared/photo/photos'
import type { PhotoSource } from '@/shared/photo/photoPlace'
import { ProductPhoto } from '@/shared/photo/ProductPhoto'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { Text } from '@/shared/ui/Text'
import type { PhotoUpload } from '../../hooks/usePhotoUpload'
import { useItemsText } from '../../hooks/useDesktopItems'

type Props = {
  photo: PhotoUpload
  /** `small` for variations and extras. */
  size?: 'normal' | 'small'
  /** What else to know (an extra's photo is shared). */
  hint?: string | null
  disabled?: boolean
}

/** The photo of a product, variation or extra. Not there at all while the server does not take photos. */
export function PhotoField(props: Props) {
  const place = useFormPhotos()
  const enabled = useLiveQuery<boolean>({ cacheKey: queryKey('all', 'photosEnabled'), fetcher: () => place.enabled() })
  return enabled.data ? <Field {...props} source={place} /> : null
}

function Field({ photo, size = 'normal', hint, disabled = false, source }: Props & { source: PhotoSource }) {
  const { t } = useItemsText()
  const [changing, setChanging] = useState(false)
  const { photoId, preview, phase, problem } = photo.state
  const working = phase === 'converting' || phase === 'uploading'
  const failed = phase === 'failed'
  const has = preview !== null || photoId !== null
  const small = size === 'small'
  // The picture just chosen is on the phone already.
  const shown: PhotoSource = preview ? { image: () => ({ uri: preview, cachePolicy: 'memory' }) } : source
  const status = phase === 'converting' ? t('photo.converting') : phase === 'uploading' ? t('photo.saving') : failed ? t('photo.failed') : has ? t('photo.ready') : t('photo.empty')
  const choose = (origin: 'camera' | 'gallery') => {
    setChanging(false)
    void photo.choose(origin)
  }

  return (
    <View style={styles.field}>
      <Text variant="caption" weight="medium" tone="secondary">
        {t('photo.label')}
      </Text>
      <View style={[styles.area, has ? styles.areaFull : null, problem ? styles.areaProblem : null]}>
        <View accessible accessibilityRole="image" accessibilityLabel={`${t('photo.label')}: ${status}`}>
          <ProductPhoto source={shown} photoId={preview ?? photoId} size={small ? 'thumb' : 'full'} style={[small ? styles.previewSmall : styles.preview, working ? styles.working : null]}>
            <ImageUp size={small ? 18 : 24} color={theme.color.primary} />
          </ProductPhoto>
        </View>
        <View style={styles.side}>
          <Text variant="caption" tone="muted" accessibilityLiveRegion="polite">
            {status}
          </Text>
          {working ? (
            <Button size="sm" block={false} variant="outline" label={status} loading onPress={() => undefined} />
          ) : failed ? (
            <View style={styles.actions}>
              <Button size="sm" block={false} variant="outline" icon={RotateCcw} label={t('photo.retry')} disabled={disabled} onPress={() => void photo.retry()} />
              <Button size="sm" block={false} variant="ghost" label={t('photo.giveUp')} disabled={disabled} onPress={photo.giveUp} />
            </View>
          ) : has && !changing ? (
            <View style={styles.actions}>
              <Button size="sm" block={false} variant="outline" icon={RefreshCw} label={t('photo.change')} disabled={disabled} onPress={() => setChanging(true)} />
              <Button size="sm" block={false} variant="dangerSoft" icon={Trash2} label={t('photo.remove')} disabled={disabled} onPress={() => void photo.remove()} />
            </View>
          ) : (
            <View style={styles.actions}>
              <Button size="sm" block={false} variant="outline" icon={Camera} label={t('photo.take')} disabled={disabled} onPress={() => choose('camera')} />
              <Button size="sm" block={false} variant="outline" icon={Images} label={t('photo.gallery')} disabled={disabled} onPress={() => choose('gallery')} />
              {changing ? <Button size="sm" block={false} variant="ghost" label={t('form.cancel')} onPress={() => setChanging(false)} /> : null}
            </View>
          )}
        </View>
      </View>
      {problem ? (
        <View style={styles.problem} accessibilityRole="alert">
          <CircleAlert size={14} color={theme.color.error} />
          <Text variant="caption" tone="error" style={styles.problemText}>
            {t(`photo.problems.${problem}`)}
          </Text>
        </View>
      ) : null}
      {problem === 'cameraDenied' ? <Button size="sm" block={false} variant="ghost" label={t('photo.openSettings')} onPress={() => void Linking.openSettings()} /> : null}
      {hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  field: { gap: theme.space.sm },
  area: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, padding: theme.space.md, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderStyle: 'dashed', borderColor: theme.color.textFaint },
  areaFull: { borderStyle: 'solid', borderColor: theme.color.border },
  areaProblem: { borderColor: theme.color.error },
  preview: { width: 112, height: 112 },
  previewSmall: { width: 56, height: 56 },
  working: { opacity: theme.opacity.disabled },
  side: { flex: 1, minWidth: 0, gap: theme.space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  problem: { flexDirection: 'row', gap: theme.space.sm },
  problemText: { flexShrink: 1 }
})
