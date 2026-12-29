import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Search } from 'lucide-react-native'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { theme } from '@/shared/theme/theme'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { LinesSkeleton } from '@/shared/ui/Skeleton'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { FISCAL_REGIME_OPTIONS } from '../domain/satCatalogs'
import { integrationService } from '../services/integrationService'
import type { SavedCustomer } from '../schemas'

const SEARCH_DELAY_MS = 250
const MAX_SHOWN = 200 // what the backend answers at most
const MAX_PICKER = 5

const regimeLabel = (code: string) => FISCAL_REGIME_OPTIONS.find((o) => o.value === code)?.label ?? code

/** Everyone the business has invoiced, with their billing data. With `onSelect` it is a picker: it lists nothing until something is typed. */
export function SavedCustomers({ onSelect }: { onSelect?: (customer: SavedCustomer) => void }) {
  const { t } = useTranslation('facturama')
  const [search, setSearch] = useState('')
  const [customers, setCustomers] = useState<SavedCustomer[] | null>(null)
  const [failure, setFailure] = useState<AppError | null>(null)
  const term = search.trim()
  const idle = Boolean(onSelect) && !term

  useEffect(() => {
    if (idle) return
    let current = true
    const timer = setTimeout(() => {
      integrationService
        .customers(term)
        .then((found) => {
          if (!current) return
          setCustomers(found)
          setFailure(null)
        })
        .catch((e) => current && setFailure(toAppError(e)))
    }, SEARCH_DELAY_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [term, idle])

  const pick = (customer: SavedCustomer) => {
    setSearch('')
    setCustomers(null)
    onSelect?.(customer)
  }
  const shown = idle || failure ? [] : (customers ?? []).slice(0, onSelect ? MAX_PICKER : MAX_SHOWN)

  return (
    <View style={styles.box}>
      <TextField icon={Search} placeholder={t('customers.search')} value={search} onChangeText={setSearch} autoCapitalize="none" autoCorrect={false} returnKeyType="search" />
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      {!idle && !failure && !customers ? <LinesSkeleton lines={3} /> : null}
      {!idle && !failure && customers?.length === 0 ? <EmptyNote>{term ? t('customers.noMatch') : t('customers.empty')}</EmptyNote> : null}
      {shown.map((customer) => (
        <Pressable key={customer.rfc} accessibilityRole={onSelect ? 'button' : undefined} disabled={!onSelect} onPress={() => pick(customer)} style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}>
          <Text weight="medium">{customer.name}</Text>
          <Text variant="caption" tone="muted" selectable={!onSelect}>
            {[customer.rfc, customer.email].filter(Boolean).join(' · ')}
          </Text>
          {onSelect ? null : (
            <Text variant="caption" tone="muted">
              {`${regimeLabel(customer.fiscalRegime)} · ${t('invoice.taxZipCode')} ${customer.taxZipCode}`}
            </Text>
          )}
        </Pressable>
      ))}
      {!onSelect && shown.length >= MAX_SHOWN ? (
        <Text variant="caption" tone="muted">
          {t('customers.more', { count: MAX_SHOWN })}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: theme.space.sm },
  row: { gap: 2, paddingVertical: theme.space.md, borderBottomWidth: theme.borderWidth, borderBottomColor: theme.color.border },
  pressed: { backgroundColor: theme.color.page }
})
