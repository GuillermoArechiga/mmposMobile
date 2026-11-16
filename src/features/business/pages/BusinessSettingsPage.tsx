import { FormSkeleton } from '@/shared/ui/Skeleton'
import { Building2 as Building2Icon } from 'lucide-react-native'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { SelectField } from '@/shared/ui/SelectField'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { CURRENCIES, formFromBusiness, toBusinessInput, validateBusinessForm, type BusinessFormValues } from '../domain/businessForm'
import { businessService } from '../services/businessService'
import type { Business } from '../schemas'

/** The web's Business Info page: name, address, language and currency of the current business. */
export function BusinessSettingsPage() {
  const { t } = useTranslation('settings')
  const businessId = useAuthStore((s) => s.user?.business?.id ?? s.user?.businessId ?? null)
  const state = useLiveQuery<Business | null>({ cacheKey: queryKey('all', 'business', { id: businessId }), fetcher: () => (businessId ? businessService.get(businessId) : Promise.resolve(null)), enabled: Boolean(businessId) })

  return (
    <AppScreen icon={Building2Icon} hue="lime" title={t('businessInfo.title')} subtitle={t('businessInfo.description')} withLocation={false} backTo="/manager/settings" refreshing={state.refreshing} onRefresh={() => void state.refetch()}>
      <QueryBoundary state={state} skeleton={<FormSkeleton fields={4} />} onRetry={() => void state.refetch()} isEmpty={(b) => b === null} emptyMessage="—">
        {(business) => (business ? <BusinessForm key={business.id} business={business} /> : null)}
      </QueryBoundary>
    </AppScreen>
  )
}

function BusinessForm({ business }: { business: Business }) {
  const { t } = useTranslation('business')
  const patchBusiness = useAuthStore((s) => s.patchBusiness)
  const [values, setValues] = useState<BusinessFormValues>(() => formFromBusiness(business))
  const [errors, setErrors] = useState<Partial<Record<'name', string>>>({})
  const [failure, setFailure] = useState<AppError | null>(null)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<BusinessFormValues>) => {
    setSaved(false)
    setValues((v) => ({ ...v, ...patch }))
  }

  async function save() {
    const found = validateBusinessForm(values)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setBusy(true)
    setFailure(null)
    try {
      const updated = await businessService.update(toBusinessInput(business.id, values))
      // Language and currency follow the business everywhere (formatters, the app language).
      patchBusiness({ id: business.id, ...(updated ?? {}), name: values.name.trim(), language: values.language, currency: values.currency })
      setSaved(true)
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <TextField label={t('form.businessName')} value={values.name} onChangeText={(name) => set({ name })} error={errors.name ? t(errors.name) : null} />
      <TextField label={t('form.address')} value={values.address} onChangeText={(address) => set({ address })} />
      <SelectField label={t('form.language')} value={values.language} options={[{ value: 'en', label: 'English' }, { value: 'es', label: 'Español' }]} onChange={(language) => set({ language })} />
      <SelectField label={t('form.currency')} value={values.currency} options={CURRENCIES.map(([code, label]) => ({ value: code as string, label: `${code} — ${label}` }))} onChange={(currency) => set({ currency })} />
      {failure ? (
        <Text variant="caption" tone="error">
          {failure.serverMessage ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      {saved ? (
        <Text variant="caption" tone="primary">
          {t('form.saved')}
        </Text>
      ) : null}
      <Button label={t('form.updateBusiness')} onPress={() => void save()} loading={busy} />
    </Card>
  )
}
