import { useEffect, useRef, type ReactNode } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { useLinkStore } from '@/shared/lan/linkStore'
import { theme } from '@/shared/theme/theme'
import { Button } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { ContentColumn } from '@/shared/ui/ContentColumn'
import { LinesSkeleton } from '@/shared/ui/Skeleton'
import { Text } from '@/shared/ui/Text'
import { LinkTopBar } from './LinkTopBar'

type Props = {
  title: string
  body?: string
  onRetry: () => void
  /** Still waiting for the main's answer. */
  waiting?: boolean
  /** The main has not been reached: show which address this device is trying and what to check. */
  unreachable?: boolean
  /** The mode's own ⋮ menu; the common one otherwise. */
  options?: ReactNode
}

/**
 * A LAN mode with nothing to show yet: connecting to the main, or why it cannot. It always keeps a way out (retry,
 * the main menu and ⋮) inside the safe area, and scrolls on a small screen, so a device is never stuck here.
 */
export function MainStatus({ title, body, onRetry, waiting = false, unreachable = waiting, options }: Props) {
  const { t } = useTranslation('pos')
  const url = useLinkStore((s) => s.url)
  // The main was found at a new address: ask it there, without waiting for someone to tap retry.
  const askedAt = useRef(url)
  useEffect(() => {
    if (askedAt.current === url) return
    askedAt.current = url
    onRetry()
  }, [url, onRetry])
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.top}>
        <LinkTopBar options={options} />
      </View>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ContentColumn max="form">
          <Card>
            <View style={styles.body}>
              <Text variant="heading">{title}</Text>
              {body ? <Text tone="secondary">{body}</Text> : null}
              {waiting ? <LinesSkeleton label={title} /> : null}
              {unreachable ? (
                <View style={styles.help}>
                  <Text variant="caption" tone="secondary">
                    {t('gate.unreachableHint')}
                  </Text>
                  {url ? (
                    <Text variant="caption" tone="muted">
                      {t('gate.mainAddress', { address: url })}
                    </Text>
                  ) : null}
                </View>
              ) : null}
              <Button label={t('gate.retry')} onPress={onRetry} />
            </View>
          </Card>
        </ContentColumn>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.page },
  top: { paddingHorizontal: theme.gutter, paddingTop: theme.space.lg },
  content: { flexGrow: 1, justifyContent: 'center', padding: theme.gutter },
  body: { gap: theme.space.lg },
  help: { gap: theme.space.xs }
})
