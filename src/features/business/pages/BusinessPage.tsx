import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { SectionHeader } from '@/shared/ui/SectionHeader'
import { SelectField } from '@/shared/ui/SelectField'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { LANGUAGES } from '@/i18n/language'
import { ManagerScreen } from '@/features/manager/components/ManagerScreen'
import { CURRENCIES } from '../domain/currencies'
import { togglePaymentMethod, toBusinessPayload, validateBusinessForm, type PaymentMethod } from '../domain/businessForm'
import { businessService } from '../services/businessService'
import { useBusinessStore } from '../store/useBusinessStore'

/** Business settings (name, address, language, currency) and which payment methods the till accepts. */
export function BusinessPage() {
  const { t } = useTranslation('settings')
  return (
    <ManagerScreen title={t('businessTitle')} back withLocation={false}>
      <BusinessForm />
      <PaymentMethods />
    </ManagerScreen>
  )
}

function BusinessForm() {
  const { t } = useTranslation('settings')
  const business = useBusinessStore((s) => s.context?.business ?? null)
  const refresh = useBusinessStore((s) => s.refresh)
  const [name, setName] = useState(business?.name ?? '')
  const [address, setAddress] = useState(business?.address ?? '')
  const [language, setLanguage] = useState(business?.language ?? 'es')
  const [currency, setCurrency] = useState(business?.currency ?? 'USD')
  const [errors, setErrors] = useState<Partial<Record<'name' | 'language' | 'currency', string>>>({})
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  if (!business?.id) return null
  const businessId = business.id

  async function save() {
    const values = { name, address, language, currency }
    const found = validateBusinessForm(values)
    setErrors(found)
    setSaved(false)
    if (Object.keys(found).length > 0) return
    setBusy(true)
    setFailure(null)
    try {
      await businessService.updateBusiness(toBusinessPayload(businessId, values))
      await refresh()
      setSaved(true)
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <SectionHeader title={t('business')} />
      <TextField label={t('businessName')} value={name} onChangeText={setName} error={errors.name ? t(errors.name) : null} />
      <TextField label={t('address')} value={address} onChangeText={setAddress} />
      <SelectField label={t('businessLanguage')} value={language} options={LANGUAGES.map((l) => ({ value: l.code as string, label: l.nativeName }))} onChange={setLanguage} />
      <SelectField label={t('currency')} value={currency} options={CURRENCIES.map((c) => ({ value: c as string, label: c }))} onChange={setCurrency} error={errors.currency ? t(errors.currency) : null} />
      {failure ? (
        <Text variant="caption" tone="error">
          {failure.serverMessage ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      {saved ? <Text variant="caption" tone="primary">{t('saved')}</Text> : null}
      <Button label={t('common:save')} onPress={() => void save()} loading={busy} />
    </Card>
  )
}

function PaymentMethods() {
  const { t } = useTranslation('settings')
  const [failure, setFailure] = useState<AppError | null>(null)
  const [refused, setRefused] = useState(false)
  const state = useLiveQuery<PaymentMethod[]>({
    cacheKey: queryKey('all', 'paymentMethods'),
    fetcher: () => businessService.getPaymentMethods()
  })

  async function toggle(methods: PaymentMethod[], code: string, enabled: boolean) {
    const next = togglePaymentMethod(methods, code, enabled)
    setRefused(next === null)
    if (!next) return
    setFailure(null)
    try {
      await businessService.updatePaymentMethods(next)
      await state.refetch()
    } catch (err) {
      setFailure(toAppError(err))
    }
  }

  return (
    <Card>
      <SectionHeader title={t('paymentMethods')} />
      <QueryBoundary state={state} onRetry={() => void state.refetch()}>
        {(methods) => (
          <>
            {methods.map((m) => (
              <SwitchRow
                key={m.code}
                label={t(`method.${m.code}`, { defaultValue: m.label })}
                value={m.isEnabled}
                onChange={(enabled) => void toggle(methods, m.code, enabled)}
              />
            ))}
            {refused ? <Text variant="caption" tone="error">{t('keepOneMethod')}</Text> : null}
            {failure ? <Text variant="caption" tone="error">{failure.serverMessage ?? t(userMessageKey(failure))}</Text> : null}
          </>
        )}
      </QueryBoundary>
    </Card>
  )
}
