import { useEffect, useState } from 'react'
import { ScanFace } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useStaffSession } from '@/shared/lan/staffSession'
import { Alert } from '@/shared/ui/Alert'
import { SectionCard } from '@/shared/ui/SectionCard'
import { SwitchRow } from '@/shared/ui/SwitchRow'
import { askPhoneLock, hasPhoneLock } from '../services/phoneLock'
import { usePhoneRecoveryStore } from '../store/usePhoneRecoveryStore'

/** Lets the unlocked administrator choose a new PIN later with this phone's lock, without their account's password. */
export function PhoneRecoverySwitch() {
  const { t } = useTranslation('mainPos')
  const staff = useStaffSession((s) => s.user)
  const { owner, hydrate, setOwner } = usePhoneRecoveryStore()
  const [noLock, setNoLock] = useState(false)
  useEffect(() => void hydrate(), [hydrate])
  if (!staff) return null

  const change = async (on: boolean) => {
    setNoLock(false)
    if (!on) return setOwner(null)
    if (!(await hasPhoneLock())) return setNoLock(true)
    if (await askPhoneLock({ message: t('phoneLock.turnOn'), cancelLabel: t('common:cancel') })) await setOwner({ id: staff.id, name: staff.name })
  }
  return (
    <SectionCard icon={ScanFace} title={t('phoneLock.title')}>
      <SwitchRow label={t('phoneLock.switch')} hint={t('phoneLock.hint')} value={owner?.id === staff.id} onChange={(on) => void change(on)} />
      {owner && owner.id !== staff.id ? <Alert kind="info" message={t('phoneLock.other', { name: owner.name })} /> : null}
      {noLock ? <Alert kind="warning" message={t('phoneLock.none')} /> : null}
    </SectionCard>
  )
}
