import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { userMessageKey, toAppError } from '@/shared/api/errors'
import { Alert } from '@/shared/ui/Alert'
import { SelectField } from '@/shared/ui/SelectField'
import { LoadingState } from '@/shared/ui/StateViews'
import { TextLink } from '@/shared/ui/TextLink'
import { AuthShell } from '@/features/auth/components/AuthShell'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { NewPin } from '../components/NewPin'
import type { Person } from '../schemas'
import { posService } from '../services/posService'

/**
 * Someone unlocked with the PIN every administrator starts with. It cannot tell them apart, so nobody sells with it:
 * they say who they are and choose their own.
 */
export function DefaultPinPage({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation('pos')
  const accountId = useAuthStore((s) => s.user?.id)
  const [people, setPeople] = useState<Person[] | null>(null)
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)

  useEffect(() => {
    posService.defaultPinPeople().then(setPeople, (err: unknown) => setFailure(userMessageKey(toAppError(err))))
  }, [])

  // The account signed in on this device is the likely one, but they confirm it: the sales will carry that name.
  const suggested = people?.find((p) => p.id === accountId) ?? people?.[0]
  const person = people?.find((p) => p.id === chosenId) ?? suggested

  return (
    <AuthShell title={t('newPin.ownTitle')} subtitle={t('newPin.ownBody')} below={<TextLink label={t('common:back')} onPress={onBack} />}>
      {failure ? <Alert message={t(failure)} /> : null}
      {people === null && !failure ? <LoadingState /> : null}
      {people && person ? (
        <>
          <SelectField label={t('newPin.whoAreYou')} value={person.id} options={people.map((p) => ({ value: p.id, label: p.name }))} onChange={setChosenId} />
          <NewPin key={person.id} onSave={(pin) => posService.replaceDefaultPin(person.id, pin)} />
        </>
      ) : null}
    </AuthShell>
  )
}
