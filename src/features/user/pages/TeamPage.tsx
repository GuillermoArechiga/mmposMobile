import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toAppError, userMessageKey, type AppError } from '@/shared/api/errors'
import { useLiveQuery } from '@/shared/hooks/useLiveQuery'
import { queryKey } from '@/shared/query/queryState'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { confirmAction } from '@/shared/ui/confirm'
import { QueryBoundary } from '@/shared/ui/QueryBoundary'
import { Row } from '@/shared/ui/Row'
import { SectionHeader } from '@/shared/ui/SectionHeader'
import { SelectField } from '@/shared/ui/SelectField'
import { SheetModal } from '@/shared/ui/SheetModal'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { Text } from '@/shared/ui/Text'
import { TextField } from '@/shared/ui/TextField'
import { ManagerScreen } from '@/features/manager/components/ManagerScreen'
import { useBusinessStore } from '@/features/business/store/useBusinessStore'
import { ASSIGNABLE_ROLES, fullName, isAssignableRole, isValidStaffPin, memberPermissions, roleTone, sanitizeStaffPin } from '../domain/team'
import { teamService } from '../services/teamService'
import type { TeamMember } from '../schemas'

/** Team: who works here, their role and location, on/off, and their 4-digit PIN. Accounts are created on the web. */
export function TeamPage() {
  const { t } = useTranslation('team')
  const selfId = useBusinessStore((s) => s.context?.user?.id ?? null)
  const [target, setTarget] = useState<TeamMember | null>(null)
  const state = useLiveQuery<TeamMember[]>({ cacheKey: queryKey('all', 'team'), fetcher: () => teamService.getAll() })

  return (
    <ManagerScreen title={t('title')} back withLocation={false} refreshing={state.refreshing} onRefresh={() => void state.refetch()}>
      <Text variant="caption" tone="muted">{t('createHint')}</Text>
      <QueryBoundary state={state} onRetry={() => void state.refetch()} isEmpty={(rows) => rows.length === 0} emptyMessage={t('empty')}>
        {(rows) => (
          <Card>
            {rows.map((member) => (
              <Row
                key={member.id}
                title={fullName(member) || member.email || '—'}
                subtitle={[member.locationName, member.email].filter(Boolean).join(' · ')}
                right={<><Badge label={t(`role.${member.role}`, { defaultValue: member.role })} tone={roleTone(member.role)} />{!member.isActive ? <Badge label={t('common:inactive')} tone="neutral" /> : null}</>}
                onPress={memberPermissions(member, selfId).canEdit ? () => setTarget(member) : undefined}
                chevron={memberPermissions(member, selfId).canEdit}
              />
            ))}
          </Card>
        )}
      </QueryBoundary>
      <SheetModal visible={target !== null} title={target ? fullName(target) : ''} onClose={() => setTarget(null)}>
        {target ? (
          <MemberForm
            key={target.id}
            member={target}
            selfId={selfId}
            onDone={() => {
              setTarget(null)
              void state.refetch()
            }}
            onCancel={() => setTarget(null)}
          />
        ) : null}
      </SheetModal>
    </ManagerScreen>
  )
}

function MemberForm({ member, selfId, onDone, onCancel }: { member: TeamMember; selfId: string | null; onDone: () => void; onCancel: () => void }) {
  const { t } = useTranslation('team')
  const locations = useBusinessStore((s) => s.locations)
  const permissions = memberPermissions(member, selfId)
  const [name, setName] = useState(member.name)
  const [lastName, setLastName] = useState(member.lastName)
  const [role, setRole] = useState(member.role)
  const [locationId, setLocationId] = useState<string | null>(member.locationId)
  const [active, setActive] = useState(member.isActive)
  const [pin, setPin] = useState('')
  const [pinError, setPinError] = useState<string | null>(null)
  const [failure, setFailure] = useState<AppError | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(action: () => Promise<unknown>, closes = true) {
    setBusy(true)
    setFailure(null)
    try {
      await action()
      if (closes) onDone()
    } catch (err) {
      setFailure(toAppError(err))
    } finally {
      setBusy(false)
    }
  }

  function save() {
    const input: Record<string, unknown> = { id: member.id, name: name.trim(), lastName: lastName.trim(), locationId, isActive: active ? 1 : 0 }
    if (isAssignableRole(role)) input.role = role
    void run(() => teamService.update(input))
  }

  function savePin() {
    if (!isValidStaffPin(pin)) return setPinError(t('pinInvalid'))
    setPinError(null)
    void run(async () => {
      await teamService.setPin(member.id, pin)
      setPin('')
    }, false)
  }

  return (
    <>
      <TextField label={t('name')} value={name} onChangeText={setName} />
      <TextField label={t('lastName')} value={lastName} onChangeText={setLastName} />
      <SelectField
        label={t('roleLabel')}
        value={role}
        options={ASSIGNABLE_ROLES.map((r) => ({ value: r as string, label: t(`role.${r}`) }))}
        onChange={setRole}
      />
      <SelectField
        label={t('locationLabel')}
        value={locationId ?? ''}
        placeholder={t('noLocation')}
        options={[{ value: '', label: t('noLocation') }, ...locations.map((l) => ({ value: l.id, label: l.name }))]}
        onChange={(id) => setLocationId(id || null)}
      />
      <SwitchRow label={t('activeLabel')} value={active} onChange={setActive} />
      <Button label={t('common:save')} onPress={save} loading={busy} />

      {permissions.canChangePin ? (
        <>
          <SectionHeader title={t('pinTitle')} />
          <TextField label={t('newPin')} value={pin} onChangeText={(v) => setPin(sanitizeStaffPin(v))} keyboardType="number-pad" secret maxLength={4} error={pinError} />
          <Button variant="outline" label={t('setPin')} onPress={savePin} disabled={busy} />
          <Button
            variant="ghost"
            label={t('clearPin')}
            disabled={busy}
            onPress={() =>
              confirmAction({
                title: t('clearPinTitle'),
                body: t('clearPinBody'),
                confirmLabel: t('clearPin'),
                cancelLabel: t('common:cancel'),
                onConfirm: () => run(() => teamService.clearPin(member.id), false)
              })
            }
          />
        </>
      ) : (
        <Text variant="caption" tone="muted">{t('adminPinNote')}</Text>
      )}

      {failure ? (
        <Text variant="caption" tone="error">
          {failure.serverMessage ?? t(userMessageKey(failure))}
        </Text>
      ) : null}
      {permissions.canRemove ? (
        <Button
          variant="danger"
          label={t('remove')}
          disabled={busy}
          onPress={() =>
            confirmAction({
              title: t('removeTitle', { name: fullName(member) }),
              body: t('removeBody'),
              confirmLabel: t('remove'),
              cancelLabel: t('common:cancel'),
              onConfirm: () => run(() => teamService.remove(member.id))
            })
          }
        />
      ) : null}
      <Button variant="ghost" label={t('common:cancel')} onPress={onCancel} disabled={busy} />
    </>
  )
}
