import { Image } from 'lucide-react-native'
import { useTranslation } from 'react-i18next'
import { useMenuPhotosStore } from '@/shared/photo/useMenuPhotosStore'
import { OptionRow } from '@/shared/ui/OptionList'

/** "Show photos in the menu": this device's own choice, for the selling screens only. */
export function MenuPhotosSwitch() {
  const { t } = useTranslation('pos')
  const show = useMenuPhotosStore((s) => s.show)
  const setShow = useMenuPhotosStore((s) => s.setShow)
  return <OptionRow icon={Image} title={t('photos.show')} hint={t('photos.showHint')} value={show} onChange={(on) => void setShow(on)} />
}
