import { useState } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { CircleAlert, FolderOpen, ImageUp, Images, Printer, Trash2 } from 'lucide-react-native'
import { LogoError } from '@/engine/ticketLogoImage'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { SectionCard } from '@/shared/ui/SectionCard'
import { Text } from '@/shared/ui/Text'
import { ticketLogoService, type LogoSource } from '../services/ticketLogoService'

/** The logo at the top of printed tickets: choose a picture and see it as it prints. */
export function TicketLogoField({ value, onChange, plain = false }: { value: string | null; onChange: (logo: string | null) => void; /** Inside a card with other fields, instead of a card of its own. */ plain?: boolean }) {
  const { t } = useTranslation('business')
  const [converting, setConverting] = useState<LogoSource | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const choose = async (source: LogoSource) => {
    setProblem(null)
    try {
      const picture = await ticketLogoService.choose(source)
      if (!picture) return
      setConverting(source)
      onChange(await ticketLogoService.convert(picture))
    } catch (error) {
      setProblem(error instanceof LogoError ? error.code : 'logoFailed')
    } finally {
      setConverting(null)
    }
  }
  const title = converting ? 'logoConverting' : value ? 'logoReady' : 'logoDrop'

  const field = (
    <>
      <View style={[styles.area, problem ? styles.areaProblem : null]}>
        {value ? (
          <View style={styles.paper}>
            <Image source={{ uri: value }} style={styles.logo} resizeMode="contain" accessibilityLabel={t('form.logo')} />
          </View>
        ) : (
          <View style={styles.icon}>
            <ImageUp size={20} color={theme.color.primary} />
          </View>
        )}
        <View style={styles.texts}>
          <Text variant="body" weight="semibold">
            {t(`form.${title}`)}
          </Text>
          <Text variant="caption" tone="muted">
            {t('form.logoFormats')}
          </Text>
        </View>
      </View>
      {problem ? (
        <View style={styles.problem} accessibilityRole="alert">
          <CircleAlert size={14} color={theme.color.error} />
          <Text variant="caption" tone="error" style={styles.problemText}>
            {t(`form.${problem}`)}
          </Text>
        </View>
      ) : null}
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button label={t('form.logoPhotos')} icon={Images} variant="outline" loading={converting === 'photos'} disabled={converting !== null} onPress={() => void choose('photos')} />
        </View>
        <View style={styles.action}>
          <Button label={t('form.logoFiles')} icon={FolderOpen} variant="outline" loading={converting === 'files'} disabled={converting !== null} onPress={() => void choose('files')} />
        </View>
      </View>
      {value ? <Button label={t('form.logoRemove')} icon={Trash2} variant="dangerSoft" disabled={converting !== null} onPress={() => onChange(null)} /> : null}
    </>
  )
  if (!plain) {
    return (
      <SectionCard title={t('form.logo')} subtitle={t('form.logoHint')} icon={Printer}>
        {field}
      </SectionCard>
    )
  }
  return (
    <View style={styles.plain}>
      <View>
        <Text variant="caption" weight="medium">
          {t('form.logo')}
        </Text>
        <Text variant="caption" tone="muted">
          {t('form.logoHint')}
        </Text>
      </View>
      {field}
    </View>
  )
}

const styles = StyleSheet.create({
  plain: { gap: theme.space.md },
  area: { flexDirection: 'row', alignItems: 'center', gap: theme.space.lg, padding: theme.space.lg, borderRadius: theme.radius.box, borderWidth: theme.borderWidth, borderStyle: 'dashed', borderColor: theme.color.textFaint },
  areaProblem: { borderColor: theme.color.error },
  icon: { width: 44, height: 44, borderRadius: theme.radius.box, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.color.primaryTint },
  // Printed on white paper, whatever the app's theme.
  paper: { width: 112, height: 80, padding: theme.space.sm, borderRadius: theme.radius.field, backgroundColor: theme.color.paper },
  logo: { flex: 1 },
  texts: { flex: 1, gap: theme.space.xs },
  actions: { flexDirection: 'row', gap: theme.space.sm },
  action: { flex: 1 },
  problem: { flexDirection: 'row', gap: theme.space.sm },
  problemText: { flexShrink: 1 }
})
