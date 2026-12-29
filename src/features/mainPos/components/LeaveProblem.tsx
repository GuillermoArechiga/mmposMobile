import { useTranslation } from 'react-i18next'
import { Alert } from '@/shared/ui/Alert'
import { Button } from '@/shared/ui/Button'
import { confirmAction } from '@/shared/ui/confirm'
import { useMainPosStore } from '../store/useMainPosStore'

/**
 * Why the last action did not go through. When unsent sales are what stops leaving, the way to leave without them;
 * with `onForce`, the way to leave whatever the reason.
 */
export function LeaveProblem({ onDiscard, onForce }: { onDiscard: () => void; onForce?: () => void }) {
  const { t } = useTranslation('mainPos')
  const { error, unsent, busy } = useMainPosStore()
  if (!error) return null
  return (
    <>
      <Alert message={t(`errors.${error}`, { count: unsent })} />
      {onForce ? (
        <Button
          variant="ghost"
          label={t('logout.force')}
          disabled={busy}
          onPress={() => confirmAction({ title: t('logout.forceTitle'), body: t('logout.forceBody'), confirmLabel: t('logout.force'), cancelLabel: t('common:cancel'), onConfirm: onForce })}
        />
      ) : error === 'unsent' || error === 'unreadable' ? (
        <Button
          variant="ghost"
          label={t('discard')}
          disabled={busy}
          onPress={() =>
            confirmAction({ title: t('discardTitle'), body: t('discardBody'), confirmLabel: t('discard'), cancelLabel: t('common:cancel'), onConfirm: onDiscard })
          }
        />
      ) : null}
    </>
  )
}
