import { serverText } from '@/i18n/serverText'
import { currencyOptions } from '@/shared/format/currencies'
import { FormSkeleton } from '@/shared/ui/Skeleton'
import { Building2 as Building2Icon, Globe, MapPin, Percent } from 'lucide-react-native'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import { useAutoSave } from '@/shared/hooks/useAutoSave'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { isAnsweredHere } from '@/shared/lan/rpc'
import { adminRoute } from '@/shared/navigation/adminRoute'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { AutoSaveStatus } from '@/shared/ui/AutoSaveStatus'
import { Badge } from '@/shared/ui/Badge'
import { Card } from '@/shared/ui/Card'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { ResponsiveGrid } from '@/shared/ui/ResponsiveGrid'
import { SectionCard } from '@/shared/ui/SectionCard'
import { SelectField } from '@/shared/ui/SelectField'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { TaxFields } from '@/shared/ui/TaxFields'
import { useActingBusinessId } from '@/features/auth/hooks/useActingUser'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { initialsOf } from '@/features/settings/domain/profile'
import { AppScreen } from '@/features/shell/components/AppScreen'
import { formFromBusiness, toBusinessInput, validateBusinessForm, type BusinessFormValues } from '../domain/businessForm'
import { TicketLogoField } from '../components/TicketLogoField'
import { businessService } from '../services/businessService'
import type { Business } from '../schemas'

/** The web's Business Info page: name, address, language and currency of the current business. */
export function BusinessSettingsPage() {
  const { t } = useTranslation('settings')
  const businessId = useActingBusinessId()
  const state = useLiveQuery<Business | null>({ cacheKey: queryKey('all', 'business', { id: businessId }), fetcher: () => (businessId ? businessService.get(businessId) : Promise.resolve(null)), enabled: Boolean(businessId) })

  return (
    <AppScreen icon={Building2Icon} hue="lime" title={t('businessInfo.title')} subtitle={t('businessInfo.description')} backTo={adminRoute('/manager/settings')} onRefresh={() => state.refetch()}>
      <QueryBoundary state={state} skeleton={<FormSkeleton fields={4} />} onRetry={() => void state.refetch()} isEmpty={(b) => b === null} emptyMessage="—">
        {(business) => (business ? <BusinessForm key={business.id} business={business} /> : null)}
      </QueryBoundary>
    </AppScreen>
  )
}

/** Autosaves like every edit page on the web: no save button, the status sits in the header card. */
function BusinessForm({ business }: { business: Business }) {
  const { t, i18n } = useTranslation('business')
  const patchBusiness = useAuthStore((s) => s.patchBusiness)
  const [values, setValues] = useState<BusinessFormValues>(() => formFromBusiness(business))
  const set = (patch: Partial<BusinessFormValues>) => setValues((v) => ({ ...v, ...patch }))
  const errors = validateBusinessForm(values)
  const { saving, invalid, error } = useAutoSave({
    data: values,
    validate: (v) => Object.keys(validateBusinessForm(v)).length === 0,
    onSave: async (v) => {
      const updated = await businessService.update(toBusinessInput(business.id, v))
      // Language and currency follow the business everywhere (formatters, the app language).
      patchBusiness({ id: business.id, ...(updated ?? {}), name: v.name.trim(), language: v.language, currency: v.currency })
    }
  })
  const failure = error ? toAppError(error) : null
  const name = values.name.trim() || '—'

  const status = <AutoSaveStatus saving={saving} invalid={invalid} error={failure ? (serverText(failure.serverMessage) ?? t(userMessageKey(failure))) : null} />
  const nameField = <TextField label={t('form.businessName')} value={values.name} onChangeText={(next) => set({ name: next })} autoCapitalize="words" error={errors.name ? t(errors.name) : null} />
  const addressField = <TextField label={t('form.address')} icon={MapPin} value={values.address} onChangeText={(address) => set({ address })} autoCapitalize="sentences" />
  const languageField = <SelectField label={t('form.language')} value={values.language} options={LANGUAGES} onChange={(language) => set({ language })} />
  const currencyField = <SelectField label={t('form.currency')} value={values.currency} options={currencyOptions(i18n.language === 'en' ? 'en' : 'es')} onChange={(currency) => set({ currency })} />
  const logo = { value: values.ticketLogo === undefined ? (business.ticketLogo ?? null) : values.ticketLogo, onChange: (ticketLogo: string | null) => set({ ticketLogo }) }

  // A main POS has the desktop's page: one card, and a page of its own for its taxes.
  if (isAnsweredHere()) {
    return (
      <Card style={styles.single}>
        <ResponsiveGrid minItem={FIELD_WIDTH} max={2} gap={theme.space.lg}>
          {nameField}
          {addressField}
        </ResponsiveGrid>
        <TicketLogoField {...logo} plain />
        <ResponsiveGrid minItem={FIELD_WIDTH} max={2} gap={theme.space.lg}>
          {languageField}
          {currencyField}
        </ResponsiveGrid>
        <View style={styles.singleBar}>{status}</View>
      </Card>
    )
  }

  return (
    <>
      <Card style={styles.heroCard}>
        <View style={styles.hero}>
          <View style={styles.avatar}>
            <Text variant="title" tone="onPrimary">
              {initialsOf({ name: values.name.trim().split(/\s+/)[0], lastName: values.name.trim().split(/\s+/)[1] })}
            </Text>
          </View>
          <View style={styles.heroText}>
            <Text variant="heading" numberOfLines={1}>
              {name}
            </Text>
            <View style={styles.badges}>
              <Badge label={LANGUAGES.find((l) => l.value === values.language)?.label ?? values.language} tone="neutral" />
              <Badge label={values.currency} tone="neutral" />
            </View>
          </View>
        </View>
        <View style={styles.statusBar}>
          {status}
        </View>
      </Card>

      <SectionCard title={t('sections.info')} subtitle={t('sections.infoHint')} icon={Building2Icon}>
        {nameField}
        {addressField}
      </SectionCard>

      <TicketLogoField {...logo} />

      <SectionCard title={t('sections.regional')} subtitle={t('sections.regionalHint')} icon={Globe}>
        {languageField}
        {currencyField}
      </SectionCard>

      <SectionCard title={t('sections.taxes')} subtitle={t('sections.taxesHint')} icon={Percent}>
        <TaxFields values={values} onChange={set} emptyLabel={t('form.taxPerTill')} />
        <SwitchRow
          label={t('form.deductTax')}
          hint={t(values.deductTaxFromProfit ? 'form.deductOnDesc' : 'form.deductOffDesc')}
          value={values.deductTaxFromProfit}
          onChange={(deductTaxFromProfit) => set({ deductTaxFromProfit })}
        />
      </SectionCard>
    </>
  )
}

const FIELD_WIDTH = 220

const LANGUAGES = [
  { value: 'es', label: 'Español' },
  { value: 'en', label: 'English' }
]

const styles = StyleSheet.create({
  single: { gap: theme.space.xl, borderRadius: theme.radius.hero },
  singleBar: { paddingTop: theme.space.lg, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border },
  heroCard: { padding: 0, borderRadius: theme.radius.hero, overflow: 'hidden' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: theme.space.lg, padding: theme.cardPadding },
  avatar: { width: 56, height: 56, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primary },
  heroText: { flex: 1, minWidth: 0, gap: theme.space.xs },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space.sm },
  statusBar: { paddingHorizontal: theme.cardPadding, paddingVertical: theme.space.md, borderTopWidth: theme.borderWidth, borderTopColor: theme.color.border }
})
