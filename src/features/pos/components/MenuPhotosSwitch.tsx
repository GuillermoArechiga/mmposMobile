import { useTranslation } from 'react-i18next'
import { useMenuPhotosStore } from '@/shared/photo/useMenuPhotosStore'
import { SwitchRow } from '@/shared/ui/SwitchRow'

/** "Show photos in the menu": this device's own choice, for the selling screens only. */
export function MenuPhotosSwitch() {
  const { t } = useTranslation('pos')
  const show = useMenuPhotosStore((s) => s.show)
  const setShow = useMenuPhotosStore((s) => s.setShow)
  return <SwitchRow label={t('photos.show')} hint={t('photos.showHint')} value={show} onChange={(on) => void setShow(on)} />
}
