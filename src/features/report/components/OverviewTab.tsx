import { useTranslation } from 'react-i18next'
import { TextLink } from '@/shared/ui/TextLink'
import type { Report } from '../schemas'
import { PaymentMethodsChart, SalesTrendChart, TopItemsChart } from './ReportCharts'
import { ReportKpis } from './ReportKpis'

export type ReportTab = 'overview' | 'items' | 'operations'

/** Overview: KPIs, the sales trend, the top five items and the payment mix. */
export function OverviewTab({ report, goTo }: { report: Report; goTo: (tab: ReportTab) => void }) {
  const { t } = useTranslation('report')
  return (
    <>
      <ReportKpis report={report} />
      <SalesTrendChart rows={report.salesTrend} groupBy={report.range.groupBy} />
      <TopItemsChart rows={report.topItems} limit={5} action={<TextLink label={`${t('overviewLinks.products')} ›`} onPress={() => goTo('items')} />} />
      <PaymentMethodsChart rows={report.paymentMethods} action={<TextLink label={`${t('overviewLinks.operations')} ›`} onPress={() => goTo('operations')} />} />
    </>
  )
}
