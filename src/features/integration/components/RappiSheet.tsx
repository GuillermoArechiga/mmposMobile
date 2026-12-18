import { serverText } from '@/i18n/serverText'
import { ListSkeleton } from '@/shared/ui/Skeleton'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Webhook, XCircle } from 'lucide-react-native'
import { API_URL } from '@/shared/config/env'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useFormatters } from '@/shared/hooks/useFormatters'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { theme } from '@/shared/theme/theme'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { CopyField } from '@/shared/ui/CopyField'
import { EmptyNote } from '@/shared/ui/EmptyNote'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Row } from '@/shared/ui/Row'
import { SectionCard } from '@/shared/ui/SectionCard'
import { SelectField } from '@/shared/ui/SelectField'
import { SheetModal } from '@/shared/ui/SheetModal'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { toneColors } from '@/shared/ui/tone'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { useLocationStore } from '@/features/location/store/useLocationStore'
import { emptyDeliveryForm, platformLabel, toCreateInput, toUpdateInput, validateDeliveryForm, webhookUrl, type DeliveryFormValues } from '../domain/deliveryForm'
import { integrationService } from '../services/integrationService'
import type { DeliveryConnection } from '../schemas'

const PLATFORM = 'RAPPI'
type View_ = { type: 'list' } | { type: 'add' } | { type: 'edit'; connection: DeliveryConnection } | { type: 'secret'; platform: string; secret: string; message: 'created' | 'regenerated' }

/**
 * Rappi issues a distinct store id per physical restaurant, so this manages a LIST (one connection per location).
 * Add / edit return to the list, so managing several locations does not mean reopening the card.
 */
export function RappiSheet({ open, onClose, onChanged }: { open: boolean; onClose: () => void; onChanged: () => void }) {
  const { t } = useTranslation('integrations')
  const [view, setView] = useState<View_>({ type: 'list' })
  const title = view.type === 'add' ? t('rappi.setupTitle') : view.type === 'edit' ? t('rappi.editTitle') : t('rappi.name')
  const close = () => {
    setView({ type: 'list' })
    onClose()
  }
  const back = () => {
    setView({ type: 'list' })
    onChanged()
  }
  return (
    <SheetModal visible={open} title={title} onClose={close}>
      {open && view.type === 'list' ? <ConnectionList onAdd={() => setView({ type: 'add' })} onEdit={(connection) => setView({ type: 'edit', connection })} onChanged={onChanged} /> : null}
      {open && view.type === 'add' ? <ConnectionForm key="add" mode="create" connection={null} onCancel={back} onSecret={(secret, platform) => setView({ type: 'secret', platform, secret, message: 'created' })} /> : null}
      {open && view.type === 'edit' ? <ConnectionForm key={view.connection.id} mode="edit" connection={view.connection} onCancel={back} onSecret={(secret, platform) => setView({ type: 'secret', platform, secret, message: 'regenerated' })} /> : null}
      {open && view.type === 'secret' ? <SecretReveal platform={view.platform} secret={view.secret} message={view.message} onDone={back} /> : null}
    </SheetModal>
  )
}

function ConnectionList({ onAdd, onEdit, onChanged }: { onAdd: () => void; onEdit: (c: DeliveryConnection) => void; onChanged: () => void }) {
  const { t } = useTranslation('integrations')
  const locations = useLocationStore((s) => s.locations)
  const [failure, setFailure] = useState<AppError | null>(null)
  const state = useLiveQuery<DeliveryConnection[]>({ cacheKey: queryKey('all', 'deliveryConnections'), fetcher: () => integrationService.deliveryConnections() })

  async function toggle(c: DeliveryConnection) {
    setFailure(null)
    try {
      await integrationService.setDeliveryActive(c.id, !c.isActive)
      await state.refetch()
      onChanged()
    } catch (err) {
      setFailure(toAppError(err))
    }
  }

  return (
    <QueryBoundary state={state} skeleton={<ListSkeleton rows={3} />} onRetry={() => void state.refetch()}>
      {(all) => {
        const rappi = all.filter((c) => c.platform === PLATFORM)
        return (
          <>
            <View style={styles.head}>
              <Text variant="caption" tone="muted" style={styles.flex}>
                {t('rappi.connectionsCount', { count: rappi.length })}
              </Text>
              <Button label={t('rappi.addConnection')} onPress={onAdd} />
            </View>
            {failure ? <Text variant="caption" tone="error">{serverText(failure.serverMessage) ?? t(userMessageKey(failure))}</Text> : null}
            {rappi.length === 0 ? (
              <EmptyNote>{t('rappi.noConnections')}</EmptyNote>
            ) : (
              rappi.map((c) => (
                <Row
                  key={c.id}
                  title={locations.find((l) => l.id === c.locationId)?.name ?? '—'}
                  subtitle={c.externalStoreId}
                  onPress={() => onEdit(c)}
                  right={
                    <View style={styles.right}>
                      <Badge label={c.isActive ? t('status.active') : t('status.inactive')} tone={c.isActive ? 'success' : 'neutral'} />
                      <Button variant={c.isActive ? 'danger' : 'outline'} label={c.isActive ? t('status.inactive') : t('status.active')} onPress={() => void toggle(c)} />
                    </View>
                  }
                />
              ))
            )}
          </>
        )
      }}
    </QueryBoundary>
  )
}

function ConnectionForm({ mode, connection, onCancel, onSecret }: { mode: 'create' | 'edit'; connection: DeliveryConnection | null; onCancel: () => void; onSecret: (secret: string, platform: string) => void }) {
  const { t } = useTranslation('deliveryPlatform')
  const user = useAuthStore((s) => s.user)
  const locations = useLocationStore((s) => s.locations)
  const [values, setValues] = useState<DeliveryFormValues>(() => ({ ...emptyDeliveryForm(), externalStoreId: connection?.externalStoreId ?? '', locationId: connection?.locationId ?? '' }))
  const [errors, setErrors] = useState<Partial<Record<'locationId' | 'externalStoreId', string>>>({})
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<DeliveryFormValues>) => setValues((v) => ({ ...v, ...patch }))
  const err = (key: 'locationId' | 'externalStoreId') => (errors[key] ? t(errors[key] as string) : null)

  async function save() {
    const found = validateDeliveryForm(values, mode)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setBusy(true)
    setFailure(null)
    try {
      if (mode === 'create') {
        const created = await integrationService.createDelivery(toCreateInput(values, PLATFORM, user?.business?.id ?? user?.businessId ?? null))
        onSecret(created.webhookSecret, created.platform)
      } else if (connection) {
        await integrationService.updateDelivery(toUpdateInput(connection.id, values))
        onCancel()
      }
    } catch (e) {
      setFailure(toAppError(e))
    } finally {
      setBusy(false)
    }
  }

  function regenerate() {
    if (!connection) return
    confirmAction({
      title: t('edit.regenerateButton'),
      body: t('edit.regenerateConfirm'),
      confirmLabel: t('edit.regenerateButton'),
      cancelLabel: t('form.cancel'),
      onConfirm: async () => {
        try {
          onSecret(await integrationService.regenerateSecret(connection.id), connection.platform)
        } catch (e) {
          setFailure(toAppError(e))
        }
      }
    })
  }

  return (
    <>
      {mode === 'edit' && connection ? (
        <View style={styles.box}>
          <Text variant="caption" weight="medium">
            {t('edit.webhookUrl')}
          </Text>
          <CopyField value={webhookUrl(API_URL, connection.platform)} copyLabel={t('edit.webhookUrl')} />
          <Button variant="outline" label={t('edit.regenerateButton')} onPress={regenerate} />
        </View>
      ) : null}
      {mode === 'create' ? <SelectField label={`${t('form.location')} *`} placeholder={t('form.selectLocation')} value={values.locationId} options={locations.map((l) => ({ value: l.id, label: l.name }))} onChange={(locationId) => set({ locationId })} error={err('locationId')} /> : <TextField label={t('form.platform')} value={platformLabel(connection?.platform ?? PLATFORM)} editable={false} onChangeText={() => {}} />}
      <TextField label={`${t('form.externalStoreId')} *`} placeholder={t('form.externalStoreIdPlaceholder')} value={values.externalStoreId} onChangeText={(externalStoreId) => set({ externalStoreId })} autoCapitalize="none" error={err('externalStoreId')} />
      {mode === 'create' ? (
        <Text variant="caption" tone="muted">
          {t('form.externalStoreIdHint')}
        </Text>
      ) : null}
      <TextField label={t('form.clientId')} placeholder={mode === 'edit' ? t('edit.leaveBlank') : undefined} value={values.clientId} onChangeText={(clientId) => set({ clientId })} autoCapitalize="none" autoCorrect={false} autoComplete="off" />
      <TextField label={t('form.clientSecret')} placeholder={mode === 'edit' ? t('edit.leaveBlank') : undefined} value={values.clientSecret} onChangeText={(clientSecret) => set({ clientSecret })} secret autoComplete="off" />
      {failure ? <Text variant="caption" tone="error">{serverText(failure.serverMessage) ?? t(userMessageKey(failure))}</Text> : null}
      <Button label={mode === 'create' ? t('form.save') : t('form.saveChanges')} onPress={() => void save()} loading={busy} />
      <Button variant="ghost" label={t('form.cancel')} onPress={onCancel} disabled={busy} />
      {mode === 'edit' && connection ? <WebhookEvents connectionId={connection.id} /> : null}
    </>
  )
}

/** Shown once, right after a secret is generated: the backend never returns it again. */
function SecretReveal({ platform, secret, message, onDone }: { platform: string; secret: string; message: 'created' | 'regenerated'; onDone: () => void }) {
  const { t } = useTranslation('deliveryPlatform')
  const ok = toneColors('success')
  const warn = toneColors('warning')
  return (
    <>
      <Text variant="caption" weight="medium" style={[styles.note, { color: ok.fg, backgroundColor: ok.bg }]}>
        {message === 'created' ? t('created.success') : t('edit.regenerateSuccess')}
      </Text>
      <Text weight="medium">{t('created.webhookUrl')}</Text>
      <Text variant="caption" tone="muted">
        {t('created.webhookUrlHint')}
      </Text>
      <CopyField value={webhookUrl(API_URL, platform)} copyLabel={t('created.webhookUrl')} />
      <Text weight="medium">{t('created.webhookSecret')}</Text>
      <Text variant="caption" tone="muted">
        {t('created.webhookSecretHint')}
      </Text>
      <CopyField value={secret} copyLabel={t('created.webhookSecret')} />
      <Text variant="caption" style={[styles.note, { color: warn.fg, backgroundColor: warn.bg }]}>
        {t('created.secretWarning')}
      </Text>
      <Button label={t('created.done')} onPress={onDone} />
    </>
  )
}

/** The most recent webhook deliveries of one connection: when, which Rappi order, signature, result. */
function WebhookEvents({ connectionId }: { connectionId: string }) {
  const { t } = useTranslation('deliveryPlatform')
  const format = useFormatters()
  const state = useLiveQuery({ cacheKey: queryKey('all', 'webhookEvents', { connectionId }), fetcher: () => integrationService.webhookEvents(connectionId) })
  const events = state.data ?? []
  return (
    <SectionCard icon={Webhook} title={t('events.title')} subtitle={t('events.subtitle')} action={events.length > 0 ? <Badge label={String(events.length)} tone="neutral" /> : undefined}>
      {events.length === 0 ? (
        <EmptyNote>{t('events.none')}</EmptyNote>
      ) : (
        events.map((e) => (
          <View key={e.id} style={styles.event}>
            <View style={styles.flex}>
              <Text variant="caption" tone="muted">
                {format.dateTime(e.createdAt)}
              </Text>
              <Text variant="caption" weight="medium">
                {e.externalOrderId ?? '—'}
              </Text>
              {e.error ? (
                <Text variant="caption" tone="error">
                  {e.error}
                </Text>
              ) : e.orderId ? (
                <Text variant="caption" style={{ color: toneColors('success').fg }}>
                  {t('events.orderCreated')}
                </Text>
              ) : null}
            </View>
            <View style={styles.sig}>
              {e.signatureValid ? <CheckCircle2 size={12} color={toneColors('success').fg} /> : <XCircle size={12} color={toneColors('error').fg} />}
              <Text variant="caption" style={{ color: toneColors(e.signatureValid ? 'success' : 'error').fg }}>
                {e.signatureValid ? t('events.signatureValid') : t('events.signatureInvalid')}
              </Text>
            </View>
          </View>
        ))
      )}
    </SectionCard>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: theme.space.md },
  right: { alignItems: 'flex-end', gap: theme.space.xs },
  box: { gap: theme.space.sm, padding: theme.space.md, borderRadius: theme.radius.field, borderWidth: theme.borderWidth, borderColor: theme.color.border },
  note: { padding: theme.space.md, borderRadius: theme.radius.field },
  event: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.space.md, paddingVertical: theme.space.xs },
  sig: { flexDirection: 'row', alignItems: 'center', gap: theme.space.xs }
})
