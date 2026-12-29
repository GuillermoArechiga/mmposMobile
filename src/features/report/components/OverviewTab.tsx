import { Split } from '@/shared/ui/Split'
import { TextLink } from '@/shared/ui/TextLink'
import { useReportText } from '../hooks/useReportText'
import type { Report } from '../schemas'
import { PaymentMethodsChart, SalesTrendChart, TopItemsChart } from './ReportCharts'
import { ReportKpis } from './ReportKpis'

export type ReportTab = 'overview' | 'items' | 'operations'

/** Overview: KPIs, the sales trend, the top five items and the payment mix. */
export function OverviewTab({ report, goTo }: { report: Report; goTo: (tab: ReportTab) => void }) {
  const { t } = useReportText()
  return (
    <>
      <ReportKpis report={report} />
      <SalesTrendChart rows={report.salesTrend} groupBy={report.range.groupBy} />
      <Split
        weights={[2, 1]}
        minWidth={860}
        left={<TopItemsChart rows={report.topItems} limit={5} action={<TextLink label={`${t('overviewLinks.products')} ›`} onPress={() => goTo('items')} />} />}
        right={<PaymentMethodsChart rows={report.paymentMethods} action={<TextLink label={`${t('overviewLinks.operations')} ›`} onPress={() => goTo('operations')} />} />}
      />
    </>
  )
}
