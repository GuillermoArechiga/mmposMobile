import { serverText } from '@/i18n/serverText'
import { FormSkeleton } from '@/shared/ui/Skeleton'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { Button } from '@/shared/ui/Button'
import { SelectField } from '@/shared/ui/SelectField'
import { SheetModal } from '@/shared/ui/SheetModal'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { toneColors } from '@/shared/ui/tone'
import { emptyReceiver, invoiceView, normalizeRfc, receiverInput, RFC_LOOKUP_MIN_LENGTH, validateReceiver, type Receiver } from '../domain/invoice'
import { CFDI_USE_OPTIONS, FISCAL_REGIME_OPTIONS } from '../domain/satCatalogs'
import { integrationService } from '../services/integrationService'
import type { Invoice, SavedCustomer } from '../schemas'
import { SavedCustomers } from './SavedCustomers'
import { ShareInvoice } from './ShareInvoice'

/** "Generate invoice" for one paid order: generic public receiver, or a specific RFC (autofilled from saved data). */
export function InvoiceSheet({ orderId, onClose, onInvoiced }: { orderId: string | null; onClose: () => void; onInvoiced?: () => void }) {
  const { t } = useTranslation('facturama')
  return (
    <SheetModal visible={orderId !== null} title={t('invoice.modalTitle')} onClose={onClose}>
      {orderId ? <InvoiceBody key={orderId} orderId={orderId} onClose={onClose} onInvoiced={onInvoiced} /> : null}
    </SheetModal>
  )
}

function InvoiceBody({ orderId, onClose, onInvoiced }: { orderId: string; onClose: () => void; onInvoiced?: () => void }) {
  const { t } = useTranslation('facturama')
  const [invoice, setInvoice] = useState<Invoice | null>(null)
  const [loading, setLoading] = useState(true)
  const [useRfc, setUseRfc] = useState(false)
  const [receiver, setReceiver] = useState<Receiver>(emptyReceiver())
  const [errors, setErrors] = useState<Partial<Record<keyof Receiver, string>>>({})
  const [rfcFound, setRfcFound] = useState(false)
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    integrationService
      .invoiceForOrder(orderId)
      .then((found) => active && setInvoice(found))
      .catch(() => {})
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [orderId])

  const set = (patch: Partial<Receiver>) => setReceiver((r) => ({ ...r, ...patch }))

  function fillFrom(customer: SavedCustomer) {
    setRfcFound(true)
    setErrors({})
    set({ ...customer, email: customer.email ?? '' })
  }

  async function lookupRfc() {
    const rfc = normalizeRfc(receiver.rfc)
    if (rfc.length < RFC_LOOKUP_MIN_LENGTH) return
    const customer = await integrationService.customerByRfc(rfc)
    if (customer) fillFrom(customer)
    else setRfcFound(false)
  }

  async function generate() {
    if (useRfc) {
      const found = validateReceiver(receiver)
      setErrors(found)
      if (Object.keys(found).length > 0) return
    }
    setBusy(true)
    setFailure(null)
    try {
      setInvoice(await integrationService.createInvoice(orderId, receiverInput(useRfc, receiver)))
      onInvoiced?.()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  const view = invoiceView(invoice, loading)
  const err = (key: keyof Receiver) => (errors[key] ? t(errors[key] as string) : null)

  if (view === 'loading') return <FormSkeleton fields={3} />
  if (view === 'stamped' && invoice) return <ShareInvoice invoice={invoice} email={useRfc ? receiver.email : ''} />
  if (view === 'terminal') return <Text tone="muted">{t('invoice.canceled')}</Text>

  return (
    <>
      {invoice?.status === 'ERROR' ? (
        <Text variant="caption" style={{ color: toneColors('error').fg }}>
          {invoice.errorMessage || t('invoice.errorGeneric')}
        </Text>
      ) : null}
      <SwitchRow label={t('invoice.useRfc')} value={useRfc} onChange={setUseRfc} />
      {!useRfc ? (
        <Text variant="caption" tone="muted">
          {t('invoice.genericHint')}
        </Text>
      ) : (
        <>
          <SavedCustomers onSelect={fillFrom} />
          <TextField label={t('invoice.rfc')} value={receiver.rfc} onChangeText={(rfc) => { setRfcFound(false); set({ rfc }) }} onBlur={() => void lookupRfc()} autoCapitalize="characters" autoCorrect={false} error={err('rfc')} />
          {rfcFound ? (
            <Text variant="caption" style={{ color: toneColors('success').fg }}>
              {t('invoice.savedDataFound')}
            </Text>
          ) : null}
          <TextField label={t('invoice.name')} value={receiver.name} onChangeText={(name) => set({ name })} error={err('name')} />
          <SelectField label={t('invoice.cfdiUse')} value={receiver.cfdiUse} options={CFDI_USE_OPTIONS} onChange={(cfdiUse) => set({ cfdiUse })} error={err('cfdiUse')} />
          <SelectField label={t('invoice.fiscalRegime')} placeholder={t('invoice.selectOption')} value={receiver.fiscalRegime} options={FISCAL_REGIME_OPTIONS} onChange={(fiscalRegime) => set({ fiscalRegime })} error={err('fiscalRegime')} />
          <TextField label={t('invoice.taxZipCode')} value={receiver.taxZipCode} onChangeText={(taxZipCode) => set({ taxZipCode })} keyboardType="number-pad" error={err('taxZipCode')} />
          <TextField label={t('invoice.email')} value={receiver.email} onChangeText={(email) => set({ email })} keyboardType="email-address" autoCapitalize="none" error={err('email')} />
        </>
      )}
      {failure ? (
        <Text variant="caption" tone="error">
          {serverText(failure.serverMessage) ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      <Button label={t('invoice.generate')} onPress={() => void generate()} loading={busy} />
      <Button variant="ghost" label={t('form.cancel')} onPress={onClose} disabled={busy} />
    </>
  )
}
