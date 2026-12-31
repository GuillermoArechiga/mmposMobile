import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Calculator, Info, Percent, TrendingUp } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { taxFormFrom, taxInput, validTaxPercent } from '@/shared/format/taxForm'
import { useAutoSave } from '@/shared/hooks/useAutoSave'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { AutoSaveStatus } from '@/shared/ui/AutoSaveStatus'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { SectionCard } from '@/shared/ui/SectionCard'
import { FormSkeleton } from '@/shared/ui/Skeleton'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { useActingBusinessId } from '@/features/auth/hooks/useActingUser'
import { businessService } from '@/features/business/services/businessService'
import { OptionCard } from '../components/OptionCard'
import { SettingsScreen } from '../components/SettingsScreen'
import { useErrorText } from '@/shared/hooks/useErrorText'
import { useWork } from '@/shared/hooks/useWork'
import type { MainTaxes } from '../schemas'
import { mainSettingsService } from '../services/mainSettingsService'

const BULLETS = ['howItWorksBullet1', 'howItWorksBullet2', 'howItWorksBullet3'] as const

/**
 * The desktop's Settings → Taxes: the rate, whether prices include it, and how it counts in the profit. The query shows
 * its last answer while it reads the current one: a different rate starts that field again (`key`).
 */
export function TaxesPage() {
  const { t } = useTranslation('mainAdmin')
  const businessId = useActingBusinessId() ?? ''
  const taxes = useLiveQuery<MainTaxes>({
    cacheKey: queryKey('main', 'taxes', {}),
    fetcher: mainSettingsService.taxes
  })
  const deduct = useLiveQuery<boolean>({
    cacheKey: queryKey('main', 'deductTax', {}),
    fetcher: async () => (await businessService.get(businessId))?.deductTaxFromProfit ?? true
  })
  return (
    <SettingsScreen screen="taxes">
      <QueryBoundary state={taxes} onRetry={() => void taxes.refetch()} skeleton={<FormSkeleton fields={3} label={t('settings.taxes')} />}>
        {(saved) => (
          <>
            <RateCard key={String(saved.rate)} taxes={saved} />
            <ModeCard taxes={saved} onSaved={() => taxes.refetch()} />
          </>
        )}
      </QueryBoundary>
      <QueryBoundary state={deduct} onRetry={() => void deduct.refetch()} skeleton={<FormSkeleton fields={2} label={t('taxes.profitTitle')} />}>
        {(value) => <ProfitCard businessId={businessId} deducts={value} onSaved={() => deduct.refetch()} />}
      </QueryBoundary>
      <SectionCard icon={Info} title={t('taxes.howItWorks')}>
        <Text tone="secondary">{t('taxes.howItWorksDesc1')}</Text>
        <Text tone="secondary">{t('taxes.howItWorksDesc2')}</Text>
        <View style={styles.bullets}>
          {BULLETS.map((key) => (
            <Text key={key} variant="caption" tone="muted">
              {`• ${t(`taxes.${key}`)}`}
            </Text>
          ))}
        </View>
      </SectionCard>
    </SettingsScreen>
  )
}

function RateCard({ taxes }: { taxes: MainTaxes }) {
  const { t } = useTranslation('mainAdmin')
  const errorText = useErrorText()
  const [percent, setPercent] = useState(() => taxFormFrom({ taxRate: taxes.rate }).taxPercent)
  const { saving, invalid, error } = useAutoSave({
    data: percent,
    enabled: !taxes.rateManaged,
    validate: validTaxPercent,
    onSave: async (taxPercent) =>
      void (await mainSettingsService.saveTaxes({
        rate: taxInput({ taxPercent, pricesIncludeTax: 'none' }).taxRate
      }))
  })
  return (
    <SectionCard icon={Percent} title={t('taxes.defaultRate')} subtitle={t('taxes.defaultRateDesc')}>
      <TextField
        label={t('common:taxSetting.rate')}
        value={percent}
        onChangeText={setPercent}
        editable={!taxes.rateManaged}
        keyboardType="decimal-pad"
        placeholder="0"
        hint={t(taxes.rateManaged ? 'taxes.managedOnWeb' : 'taxes.defaultRateHint')}
        error={validTaxPercent(percent) ? null : t('common:taxSetting.invalid')}
      />
      {taxes.rateManaged ? null : <AutoSaveStatus saving={saving} invalid={invalid} error={error ? errorText(error) : null} />}
    </SectionCard>
  )
}

function ModeCard({ taxes, onSaved }: { taxes: MainTaxes; onSaved: () => Promise<unknown> }) {
  const { t } = useTranslation('mainAdmin')
  const { busy, failure, run } = useWork()
  const choose = (inclusive: boolean) =>
    void run(async () => {
      await mainSettingsService.saveTaxes({ inclusive })
      await onSaved()
    })
  return (
    <SectionCard icon={Calculator} title={t('taxes.taxMode')} subtitle={t('taxes.taxModeDesc')}>
      <OptionCard title={t('taxes.inclusive')} body={t('taxes.inclusiveDesc')} selected={taxes.inclusive} disabled={busy || taxes.modeManaged} onPress={() => choose(true)} />
      <OptionCard title={t('taxes.exclusive')} body={t('taxes.exclusiveDesc')} selected={!taxes.inclusive} disabled={busy || taxes.modeManaged} onPress={() => choose(false)} />
      {taxes.modeManaged ? (
        <Text variant="caption" tone="muted">
          {t('taxes.managedOnWeb')}
        </Text>
      ) : null}
      {failure ? <Alert message={failure} /> : null}
    </SectionCard>
  )
}

function ProfitCard({ businessId, deducts, onSaved }: { businessId: string; deducts: boolean; onSaved: () => Promise<unknown> }) {
  const { t } = useTranslation('mainAdmin')
  const { busy, failure, run } = useWork()
  const choose = (deductTaxFromProfit: boolean) =>
    void run(async () => {
      await businessService.update({ id: businessId, deductTaxFromProfit })
      await onSaved()
    })
  return (
    <SectionCard icon={TrendingUp} title={t('taxes.profitTitle')} subtitle={t('taxes.profitDesc')}>
      <OptionCard title={t('taxes.deductOn')} body={t('taxes.deductOnDesc')} selected={deducts} disabled={busy} onPress={() => choose(true)} />
      <OptionCard title={t('taxes.deductOff')} body={t('taxes.deductOffDesc')} selected={!deducts} disabled={busy} onPress={() => choose(false)} />
      {failure ? <Alert message={failure} /> : null}
    </SectionCard>
  )
}

const styles = StyleSheet.create({ bullets: { gap: theme.space.xs } })
