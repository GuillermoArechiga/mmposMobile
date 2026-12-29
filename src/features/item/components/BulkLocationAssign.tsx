import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { Row } from '@/shared/ui/Row'
import { SectionCard } from '@/shared/ui/SectionCard'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { toneColors } from '@/shared/ui/tone'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { addPending, currentLocationsHint, toggleId } from '../domain/bulkLocations'
import { itemService } from '../services/itemService'
import type { Item } from '../schemas'

type Pending = { id: string; name: string; locationIds: string[] }

/**
 * Give many products the same set of locations at once: search, build a pending list, pick the target locations,
 * confirm one batch. It REPLACES each product's locations; none selected means "visible everywhere".
 */
export function BulkLocationAssign() {
  const { t } = useTranslation('items')
  const locations = useLocationStore((s) => s.locations)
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
    <>
      <SectionCard title={t('bulkLocationsFindHeading')} subtitle={t('bulkLocationsSubtitle')}>
        <TextField label={t('bulkLocationsSearchPlaceholder')} value={query} onChangeText={setQuery} onScan={setQuery} autoCapitalize="none" autoCorrect={false} />
        {!debounced ? (
          <Text variant="caption" tone="muted">
            {t('bulkLocationsSearchHint')}
          </Text>
        ) : results.length === 0 ? (
          <EmptyNote>{t('bulkLocationsNoResults')}</EmptyNote>
        ) : (
          results.map((item) => {
            const added = pending.some((p) => p.id === item.id)
            return (
              <Row
                key={item.id}
                title={item.name}
                chevron={false}
                right={<Text tone={added ? 'primary' : 'muted'}>{added ? '✓' : '＋'}</Text>}
                onPress={() => {
                  setPending((prev) => addPending(prev, { id: item.id, name: item.name, locationIds: item.locationIds }))
                  setQuery('')
                  setMessage(null)
                  setError(null)
                }}
              />
            )
          })
        )}
      </SectionCard>

      <SectionCard title={t('bulkLocationsPendingTitle')} action={pending.length > 0 ? <Button variant="ghost" label={t('bulkLocationsClearAll')} onPress={() => setPending([])} /> : undefined}>
        {pending.length === 0 ? (
          <EmptyNote>{t('bulkLocationsEmptyState')}</EmptyNote>
        ) : (
          pending.map((p) => {
            const hint = currentLocationsHint(p.locationIds)
            return (
              <Row key={p.id} title={p.name} subtitle={t(hint.key, { count: hint.count })} chevron={false} right={<Button variant="ghost" label={t('bulkLocationsRemove')} onPress={() => setPending((prev) => prev.filter((x) => x.id !== p.id))} />} />
            )
          })
        )}
        <View style={styles.targets}>
          <Text weight="semibold">{t('bulkLocationsTargetHeading')}</Text>
          <Text variant="caption" tone="muted">
            {t('bulkLocationsTargetEveryoneHint')}
          </Text>
          {locations.filter((l) => l.isActive).map((l) => (
            <SwitchRow key={l.id} label={l.name} value={targets.includes(l.id)} onChange={() => { setTargets((prev) => toggleId(prev, l.id)); setMessage(null) }} />
          ))}
        </View>
        {error ? <Text variant="caption" tone="error">{error}</Text> : null}
        {failure ? <Text variant="caption" tone="error">{serverText(failure.serverMessage) ?? t(userMessageKey(failure))}</Text> : null}
        {message ? <Text weight="semibold" style={{ color: toneColors('success').fg }}>{message}</Text> : null}
        <Button label={busy ? t('bulkLocationsProcessing') : t('bulkLocationsConfirm')} onPress={() => void confirm()} loading={busy} />
      </SectionCard>
    </>
  )
}

const styles = StyleSheet.create({ targets: { gap: theme.space.sm } })
