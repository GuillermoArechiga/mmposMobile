import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Banknote, CreditCard, Globe, MoreHorizontal, Wallet, type LucideIcon } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useAutoSave } from '@/shared/hooks/useAutoSave'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { AutoSaveStatus } from '@/shared/ui/AutoSaveStatus'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { SectionCard } from '@/shared/ui/SectionCard'
import { FormSkeleton } from '@/shared/ui/Skeleton'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { TextField } from '@/shared/ui/TextField'
import type { PaymentMethod } from '@/features/pos/schemas'
import { SettingsScreen } from '../components/SettingsScreen'
import { useErrorText } from '@/shared/hooks/useErrorText'
import { mainSettingsService } from '../services/mainSettingsService'

const ICONS: Record<string, LucideIcon> = {
  CASH: Banknote,
  CARD: CreditCard,
  WALLET: Wallet,
  ONLINE: Globe
}
const SAVE_MS = 600

/** Which payment methods the checkout offers, and what they are called. */
export function PaymentsPage() {
  const { t } = useTranslation('mainAdmin')
  const methods = useLiveQuery<PaymentMethod[]>({
    cacheKey: queryKey('main', 'paymentMethods', {}),
    fetcher: mainSettingsService.paymentMethods
  })
  return (
    <SettingsScreen screen="payments">
      <QueryBoundary
        state={methods}
        onRetry={() => void methods.refetch()}
        isEmpty={(rows) => rows.length === 0}
        emptyMessage={t('payments.noMethods')}
        skeleton={<FormSkeleton fields={4} label={t('payments.availableMethods')} />}
      >
        {(rows) => <MethodsForm key={JSON.stringify(rows)} saved={rows} />}
      </QueryBoundary>
    </SettingsScreen>
  )
}

function MethodsForm({ saved }: { saved: PaymentMethod[] }) {
  const { t } = useTranslation('mainAdmin')
  const errorText = useErrorText()
  const [methods, setMethods] = useState(saved)
  const { saving, invalid, error } = useAutoSave({
    data: methods,
    delayMs: SAVE_MS,
    onSave: async (rows) => void (await mainSettingsService.savePaymentMethods(rows))
  })
  const change = (code: string, patch: Partial<PaymentMethod>) => setMethods((rows) => rows.map((row) => (row.code === code ? { ...row, ...patch } : row)))
  return (
    <SectionCard title={t('payments.availableMethods')} subtitle={t('payments.availableMethodsDesc')}>
      {methods.map((method) => {
        const Icon = ICONS[method.code] ?? MoreHorizontal
        return (
          <View key={method.code} style={styles.method}>
            <View style={styles.icon}>
              <Icon size={18} color={theme.color.primary} />
            </View>
            <View style={styles.fields}>
              <TextField label={method.code} value={method.label ?? ''} placeholder={t('payments.labelPlaceholder')} onChangeText={(label) => change(method.code, { label })} maxLength={40} />
              <SwitchRow label={t(method.isEnabled ? 'payments.enabled' : 'payments.disabled')} value={method.isEnabled} onChange={(isEnabled) => change(method.code, { isEnabled })} />
            </View>
          </View>
        )
      })}
      <AutoSaveStatus saving={saving} invalid={invalid} error={error ? errorText(error) : null} />
    </SectionCard>
  )
}

const styles = StyleSheet.create({
  method: {
    flexDirection: 'row',
    gap: theme.space.md,
    paddingBottom: theme.space.sm,
    borderBottomWidth: theme.borderWidth,
    borderBottomColor: theme.color.border
  },
  icon: {
    width: 36,
    height: 36,
    marginTop: theme.space.xl,
    borderRadius: theme.radius.field,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.color.primaryTint
  },
  fields: { flex: 1 }
})
