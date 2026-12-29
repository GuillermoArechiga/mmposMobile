import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Check, MapPin, Package, Search, ShoppingCart, X, type LucideIcon } from 'lucide-react-native'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { useWindowClass } from '@/shared/layout/useWindowClass'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { IconButton } from '@/shared/ui/IconButton'
import { SectionCard } from '@/shared/ui/SectionCard'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { toneColors } from '@/shared/ui/tone'
import type { CategoryRow } from '@/features/category/schemas'
import { categoryApi } from '@/features/category/services/categoryService'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { addPending, currentLocationsHint, toggleId } from '../domain/bulkLocations'
import { useItemsText } from '../hooks/useDesktopItems'
import { itemService } from '../services/itemService'
import type { Item } from '../schemas'

type Pending = { id: string; name: string; categoryId: string | null; locationIds: string[] }

/**
 * Give many products the same set of locations at once: search, build a pending list, pick the target locations,
 * confirm one batch. It REPLACES each product's locations; none selected means "visible everywhere".
 */
export function BulkLocationAssign() {
  const { t } = useItemsText()
  const { isCompact } = useWindowClass()
  const locations = useLocationStore((s) => s.locations)
  const active = locations.filter((l) => l.isActive)
  const categories = useLiveQuery<CategoryRow[]>({ cacheKey: queryKey('all', 'categoryRows'), fetcher: () => categoryApi.list() })
  const nameOf = (id: string | null) => categories.data?.find((c) => c.id === id)?.name ?? null
  const [query, setQuery] = useState('')
  const debounced = useDebouncedValue(query.trim(), 350)
  const [results, setResults] = useState<Item[]>([])
  const [pending, setPending] = useState<Pending[]>([])
  const [targets, setTargets] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [failure, setFailure] = useState<AppError | null>(null)

  useEffect(() => {
    let active = true
    if (!debounced) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResults([])
      return
    }
    itemService
      .list({ search: debounced })
      .then((items) => active && setResults(items))
      .catch(() => active && setResults([]))
    return () => {
      active = false
    }
  }, [debounced])

  function add(item: Item) {
    setPending((prev) => addPending(prev, { id: item.id, name: item.name, categoryId: item.categoryId, locationIds: item.locationIds }))
    setQuery('')
    setMessage(null)
    setError(null)
  }

  async function confirm() {
    setMessage(null)
    if (pending.length === 0) return setError(t('bulkLocationsSelectItems'))
    setError(null)
    setBusy(true)
    setFailure(null)
    try {
      const count = await itemService.bulkSetLocations(pending.map((p) => p.id), targets)
      setMessage(t('bulkLocationsSuccess', { count }))
      setPending([])
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={isCompact ? styles.panels : styles.panelsWide}>
      <View style={isCompact ? null : styles.find}>
        <SectionCard title={t('bulkLocationsFindHeading')} subtitle={t('bulkLocationsSubtitle')}>
          <TextField icon={Search} placeholder={t('bulkLocationsSearchPlaceholder')} value={query} onChangeText={setQuery} onClear={() => setQuery('')} clearLabel={t('list.clearSearch')} onScan={setQuery} autoCapitalize="none" autoCorrect={false} />
          {!debounced ? (
            <Empty icon={Search} text={t('bulkLocationsSearchHint')} />
          ) : results.length === 0 ? (
            <EmptyNote>{t('bulkLocationsNoResults')}</EmptyNote>
          ) : (
            results.map((item) => {
              const added = pending.some((p) => p.id === item.id)
              const Icon = added ? Check : MapPin
              const { fg, bg } = toneColors(added ? 'success' : 'primary')
              return (
                <Pressable key={item.id} onPress={() => add(item)} accessibilityRole="button" accessibilityState={{ selected: added }} style={({ pressed }) => [styles.result, added ? { backgroundColor: bg } : null, pressed ? styles.pressed : null]}>
                  <View style={[styles.resultIcon, { backgroundColor: bg }]}>
                    <Icon size={14} color={fg} />
                  </View>
                  <View style={styles.flex}>
                    <Text weight="medium" numberOfLines={1}>
                      {item.name}
                    </Text>
                    {nameOf(item.categoryId) ? (
                      <Text variant="caption" tone="muted" numberOfLines={1}>
                        {nameOf(item.categoryId)}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              )
            })
          )}
        </SectionCard>
      </View>

      <View style={isCompact ? null : styles.flex}>
        <SectionCard
          title={`${t('bulkLocationsPendingTitle')}${pending.length > 0 ? ` (${pending.length})` : ''}`}
          action={pending.length > 0 ? <Button variant="ghost" size="sm" block={false} label={t('bulkLocationsClearAll')} onPress={() => setPending([])} disabled={busy} /> : undefined}
        >
          {pending.length === 0 ? (
            <Empty icon={ShoppingCart} text={t('bulkLocationsEmptyState')} />
          ) : (
            pending.map((p) => {
              const hint = currentLocationsHint(p.locationIds)
              return (
                <View key={p.id} style={styles.pending}>
                  <View style={styles.flex}>
                    <Text weight="medium" numberOfLines={1}>
                      {p.name}
                    </Text>
                    <Text variant="caption" tone="muted" numberOfLines={1}>
                      {`${nameOf(p.categoryId) ?? '—'} · ${t(hint.key, { count: hint.count })}`}
                    </Text>
                  </View>
                  <IconButton icon={X} label={t('bulkLocationsRemove')} disabled={busy} onPress={() => setPending((prev) => prev.filter((x) => x.id !== p.id))} />
                </View>
              )
            })
          )}
          <View style={styles.targets}>
            <Text variant="caption" weight="medium" tone="secondary">
              {t('bulkLocationsTargetHeading')}
            </Text>
            {active.length === 0 ? (
              <Text variant="caption" tone="muted">
                {t('locationsEmptyHint')}
              </Text>
            ) : (
              <View style={styles.chips}>
                {active.map((l) => {
                  const chosen = targets.includes(l.id)
                  return (
                    <Pressable
                      key={l.id}
                      onPress={() => {
                        setTargets((prev) => toggleId(prev, l.id))
                        setMessage(null)
                        setError(null)
                      }}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: chosen }}
                      style={[styles.chip, chosen ? styles.chipOn : null]}
                    >
                      <Text variant="caption" weight="semibold" style={{ color: chosen ? theme.color.on.primary : theme.color.text }}>
                        {l.name}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            )}
            <Text variant="caption" tone="muted">
              {targets.length === 0 ? t('bulkLocationsTargetEveryoneHint') : t('locationsHint')}
            </Text>
          </View>
          {error ? <Alert message={error} /> : null}
          {failure ? <Alert message={serverText(failure.serverMessage) ?? t(userMessageKey(failure))} /> : null}
          {message ? <Alert kind="success" message={message} /> : null}
          <Button icon={Package} label={busy ? t('bulkLocationsProcessing') : `${t('bulkLocationsConfirm')}${pending.length > 0 ? ` (${pending.length})` : ''}`} onPress={() => void confirm()} loading={busy} disabled={pending.length === 0} />
        </SectionCard>
      </View>
    </View>
  )
}

function Empty({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <View style={styles.empty}>
      <Icon size={32} strokeWidth={1.2} color={theme.color.textFaint} />
      <Text variant="caption" tone="muted" style={styles.emptyText}>
        {text}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  panels: { gap: theme.space.lg },
  panelsWide: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.lg },
  find: { width: 290 },
  result: { minHeight: theme.touch.minTarget, flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingHorizontal: theme.space.sm, borderRadius: theme.radius.box },
  resultIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: theme.color.page },
  pending: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md, paddingHorizontal: theme.space.md, paddingVertical: theme.space.sm, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderColor: theme.color.border },
  targets: { gap: theme.space.sm, paddingTop: theme.space.md, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: theme.space.lg, borderRadius: theme.radius.field, borderWidth: theme.borderWidth, borderColor: theme.color.neutral },
  chipOn: { backgroundColor: theme.color.primary, borderColor: theme.color.primary },
  empty: { alignItems: 'center', gap: theme.space.md, paddingVertical: theme.space.x3 },
  emptyText: { maxWidth: 220, textAlign: 'center' }
})
