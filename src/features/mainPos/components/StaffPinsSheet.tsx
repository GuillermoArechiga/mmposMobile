import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { KeyRound, Trash2 } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { serverText } from '@/i18n/serverText'
import { toAppError, userMessageKey } from '@/shared/api/errors'
import { theme } from '@/shared/theme/theme'
import { Alert } from '@/shared/ui/Alert'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { IconButton } from '@/shared/ui/IconButton'
import { Row } from '@/shared/ui/Row'
import { SheetModal } from '@/shared/ui/SheetModal'
import { LoadingState } from '@/shared/ui/StateViews'
import { Text } from '@/shared/ui/Text'
import { staffPinService, type StaffPin } from '../services/staffPinService'
import { NewPin } from '@/features/pos/components/NewPin'

/** The PIN each person unlocks this main and its linked devices with. */
export function StaffPinsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation('mainPos')
  return (
    <SheetModal visible={visible} title={t('pins.title')} onClose={onClose}>
      {visible ? <StaffPins /> : null}
    </SheetModal>
  )
}

function StaffPins() {
  const { t } = useTranslation('mainPos')
  const [staff, setStaff] = useState<StaffPin[] | null>(null)
  const [editing, setEditing] = useState<StaffPin | null>(null)
  const [savedFor, setSavedFor] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)

  const failed = (err: unknown) => {
    const error = toAppError(err)
    setFailure(serverText(error.serverMessage) ?? t(userMessageKey(error)))
  }
  const load = () => staffPinService.list().then(setStaff)
  useEffect(() => {
    staffPinService.list().then(setStaff, (err: unknown) => setFailure(userMessageKey(toAppError(err))))
  }, [])

  if (editing) {
    return (
      <>
        <Text tone="secondary">{t('pins.newFor', { name: editing.name })}</Text>
        <NewPin
          onSave={async (pin) => {
            await staffPinService.set(editing.id, pin)
            await load()
            setSavedFor(editing.name)
            setEditing(null)
          }}
        />
        <Button variant="ghost" label={t('common:cancel')} onPress={() => setEditing(null)} />
      </>
    )
  }
  return (
    <>
      <Text tone="secondary">{t('pins.body')}</Text>
      {failure ? <Alert message={t(failure, { defaultValue: failure })} /> : null}
      {savedFor ? <Alert kind="success" message={t('pins.saved', { name: savedFor })} /> : null}
      {staff === null && !failure ? <LoadingState /> : null}
      <View>
        {staff?.map((person) => (
          <Row
            key={person.id}
            title={person.name}
            subtitle={t(`team:role.${person.role}`, { defaultValue: person.role })}
            right={
              <View style={styles.right}>
                <Badge tone={person.hasPin ? 'success' : 'neutral'} label={t(person.hasPin ? 'pins.has' : 'pins.none')} />
                {person.canSet ? (
                  <IconButton
                    icon={KeyRound}
                    label={t('pins.setFor', { name: person.name })}
                    onPress={() => {
                      setFailure(null)
                      setSavedFor(null)
                      setEditing(person)
                    }}
                  />
                ) : null}
                {person.canRemove ? (
                  <IconButton
                    icon={Trash2}
                    tone="error"
                    label={t('pins.removeFor', { name: person.name })}
                    onPress={() =>
                      confirmAction({
                        title: t('pins.removeTitle', { name: person.name }),
                        body: t('pins.removeBody'),
                        confirmLabel: t('pins.remove'),
                        cancelLabel: t('common:cancel'),
                        onConfirm: () => {
                          setSavedFor(null)
                          staffPinService.remove(person.id).then(load).catch(failed)
                        }
                      })
                    }
                  />
                ) : null}
              </View>
            }
          />
        ))}
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  right: { flexDirection: 'row', alignItems: 'center', gap: theme.space.sm }
})
