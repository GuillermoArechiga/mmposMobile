import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ScanLine, Search, Tag } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { photoOf, type PhotoSource } from '@/shared/photo/photoPlace'
import { useMenuPhotos } from '@/shared/photo/photos'
import { PhotoThumb } from '@/shared/photo/ProductPhoto'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { BarcodeScanner } from '@/shared/ui/BarcodeScanner'
import { Button } from '@/shared/ui/Button'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import type { MenuItem, PriceCheckAnswer, PriceCheckResult } from '../schemas'
import { posService } from '../services/posService'
import { usePosSession } from '../store/usePosSession'
import { ToolButton } from './PosToolbar'

/**
 * "Check price", like the desktop checkout's: scan or type, see the price. It never opens an order, so nothing is left
 * pending for the shift close. Renders its own button; the sheet and the camera come with it.
 */
export function PriceCheckButton({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
  const { t } = useTranslation('pos')
  const [open, setOpenState] = useState(false)
  const setOpen = (next: boolean) => {
    setOpenState(next)
    onOpenChange?.(next)
  }
  return (
    <>
      <ToolButton icon={Tag} label={t('priceCheck.title')} active={open} onPress={() => setOpen(true)} />
      <SheetModal visible={open} title={t('priceCheck.title')} onClose={() => setOpen(false)}>
        {open ? <PriceCheckBody /> : null}
      </SheetModal>
    </>
  )
}

/** The main's answer has prices only: photos come from the menu the selling screens already read. */
function photoFor(menu: readonly MenuItem[], result: PriceCheckResult): string | null {
  const item = menu.find((i) => i.id === result.id)
  if (!item) return null
  // One option: the variation that was scanned.
  return photoOf(item, result.options.length === 1 ? item.variations.find((v) => v.id === result.options[0].id) : null)
}

function PriceCheckBody() {
  const { t } = useTranslation('pos')
  const locationId = usePosSession((s) => s.locationId)
  const [query, setQuery] = useState('')
  const [scanning, setScanning] = useState(false)
  const [answer, setAnswer] = useState<PriceCheckAnswer | null>(null)
  const [error, setError] = useState<AppError | null>(null)
  const term = useDebouncedValue(query, 250).trim()

  useEffect(() => {
    if (!term) return undefined
    let live = true
    posService
      .checkPrice(term, locationId)
      .then((found) => {
        if (!live) return
        setError(null)
        setAnswer(found)
      })
      .catch((err) => {
        if (live) setError(toAppError(err))
      })
    return () => {
      live = false
    }
  }, [term, locationId])

  // A main that does not know this yet refuses it: the fix is updating that computer, not a permission.
  const errorKey = error ? (error.code === 'FORBIDDEN' ? 'errors:mainTooOld' : userMessageKey(error)) : null
  const shown = query.trim() ? answer : null
  const photos = useMenuPhotos()
  const { data: menu } = useLiveQuery<MenuItem[]>({ cacheKey: queryKey('lan', 'menu'), fetcher: () => posService.menu(), enabled: photos !== null })
  const withPhotos = photos !== null && menu !== null && (shown?.results.some((result) => photoFor(menu, result)) ?? false)

  return (
    <>
      <Text variant="caption" tone="muted">
        {t('priceCheck.hint')}
      </Text>
      <TextField icon={Search} placeholder={t('retail.scanOrSearch')} value={query} onChangeText={setQuery} onClear={() => setQuery('')} autoCorrect={false} returnKeyType="search" forReader />
      <Button icon={ScanLine} label={t('menu.scan')} onPress={() => setScanning(true)} />

      {errorKey ? (
        <Text variant="caption" tone="error">
          {(error?.code === 'FORBIDDEN' ? null : serverText(error?.serverMessage)) ?? t(errorKey)}
        </Text>
      ) : !shown ? null : shown.results.length === 0 ? (
        <EmptyNote>{t('priceCheck.notFound')}</EmptyNote>
      ) : (
        <View style={styles.list} accessibilityLiveRegion="polite">
          {shown.results.map((result) => (
            <ResultCard key={result.id} result={result} photos={withPhotos ? photos : null} photoId={menu ? photoFor(menu, result) : null} />
          ))}
          {shown.taxAdded ? (
            <Text variant="caption" tone="muted">
              {t('priceCheck.taxIncluded')}
            </Text>
          ) : null}
        </View>
      )}

      <BarcodeScanner
        visible={scanning}
        onScan={(code) => {
          setScanning(false)
          setQuery(code)
        }}
        onClose={() => setScanning(false)}
      />
    </>
  )
}

function ResultCard({ result, photos, photoId }: { result: PriceCheckResult; photos: PhotoSource | null; photoId: string | null }) {
  const { t } = useTranslation('pos')
  const format = useFormatters()
  const priceText = (price: number) => (result.soldByWeight ? t('weight.perKg', { price: format.money(price) }) : format.money(price))
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        {photos ? <PhotoThumb source={photos} photoId={photoId} /> : null}
        <Text weight="semibold" style={styles.fill}>
          {result.name}
        </Text>
        {result.options.length > 0 ? null : result.variablePrice ? (
          <Text variant="caption" tone="muted">
            {t('priceCheck.variablePrice')}
          </Text>
        ) : (
          <Text variant="money">{priceText(result.price)}</Text>
        )}
      </View>
      {result.options.map((option) => (
        <View key={option.id} style={styles.row}>
          <Text tone="secondary" style={styles.fill}>
            {option.name}
          </Text>
          <Text variant="money">{priceText(option.price)}</Text>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  list: { gap: theme.space.sm },
  card: { gap: theme.space.sm, padding: theme.space.md, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: theme.color.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md }
})
