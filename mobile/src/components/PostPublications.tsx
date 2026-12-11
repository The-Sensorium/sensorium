import { useEffect, useEffectEvent, useState } from 'react'
import { AccessibilityInfo, ActivityIndicator, Pressable, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { router } from 'expo-router'
import { CheckCircleIcon, WarningCircleIcon } from 'phosphor-react-native'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { ConfirmDialog } from './ConfirmDialog'
import { usePostPublications, usePublishActions, type PostPublication } from '../features/post-publishing'
import { isNetworkError } from '../lib/error'
import { publicationErrorMessage, publicationHeadline, publicationSnippet } from '../lib/post-publication'
import { radii } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'

const SENT_VISIBLE_MS = 4000

/** Status of the post being published, shown above the feed. One banner at a
 * time: the latest send, with earlier unsent ones following once it is
 * resolved. */
export function PostPublications() {
  const latest = usePostPublications().at(-1)
  return latest ? <PublicationBanner key={latest.input.draftId} publication={latest} /> : null
}

/** Banner anatomy: media, message, then at most two text buttons under it, the
 * dismissing one first. A failure keeps the banner until it is acted on. */
function PublicationBanner({ publication }: { publication: PostPublication }) {
  const t = useTheme()
  const { input, state, mutationId, error } = publication
  const actions = usePublishActions()
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const headline = publicationHeadline(state, input.clusterName)
  const failed = state === 'failed'
  const discardable = failed || state === 'offline'
  const thumbnail = input.image?.uri ?? input.gifUrl
  // Sending the same post again only helps when the connection was the problem.
  const retryable = failed && isNetworkError(error)
  const message = failed
    ? publicationErrorMessage(error)
    : state === 'offline'
      ? 'It will post when you’re back online.'
      : publicationSnippet(input)

  // A send that starts closes the dialog for good, so it cannot return by
  // itself if that send then fails.
  if (confirmDiscard && !discardable) setConfirmDiscard(false)

  const dismiss = useEffectEvent(() => actions.dismissSent(mutationId))
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(headline)
  }, [headline])
  useEffect(() => {
    if (state !== 'sent') return
    const timer = setTimeout(dismiss, SENT_VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [state])

  return (
    <Animated.View
      entering={FadeIn}
      exiting={FadeOut}
      style={{
        marginBottom: 12,
        paddingTop: 16,
        paddingHorizontal: 16,
        paddingBottom: discardable ? 4 : 16,
        borderRadius: radii.xl,
        backgroundColor: t.surfaceContainer,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: failed ? 'flex-start' : 'center', gap: 16 }}>
        {thumbnail ? (
          <Image
            source={{ uri: thumbnail }}
            accessible={false}
            contentFit="cover"
            style={{ width: 48, height: 48, borderRadius: radii.md, backgroundColor: t.surfaceHigh }}
          />
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '600', color: t.onSurface }}>{headline}</Text>
          <Text
            numberOfLines={discardable ? undefined : 1}
            style={{ marginTop: 2, fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}
          >
            {message}
          </Text>
        </View>
        {state === 'sent' ? (
          <CheckCircleIcon size={24} color={t.primary} weight="fill" />
        ) : failed ? (
          <WarningCircleIcon size={24} color={t.error} weight="fill" />
        ) : (
          <ActivityIndicator size="small" color={t.primary} />
        )}
      </View>
      {discardable ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, marginTop: 8, marginEnd: -8 }}>
          <BannerButton label="Discard" onPress={() => setConfirmDiscard(true)} />
          {retryable ? <BannerButton label="Retry" onPress={() => actions.publish(input)} /> : null}
          {failed && !retryable ? (
            <BannerButton
              label="Edit post"
              onPress={() =>
                router.push({ pathname: '/posts/new', params: { clusterId: input.clusterId, draftId: input.draftId } })
              }
            />
          ) : null}
        </View>
      ) : null}
      <ConfirmDialog
        open={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        title="Discard post?"
        body="Your draft will be lost."
        confirmTitle="Discard"
        cancelTitle="Keep"
        tone="error"
        onConfirm={() => {
          setConfirmDiscard(false)
          actions.discard(input)
        }}
      />
    </Animated.View>
  )
}

function BannerButton({ label, onPress }: { label: string; onPress: () => void }) {
  const t = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 48,
        paddingHorizontal: 12,
        borderRadius: radii.pill,
        justifyContent: 'center',
        backgroundColor: pressed ? t.surfaceHigh : 'transparent',
      })}
    >
      <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '600', color: t.primary }}>{label}</Text>
    </Pressable>
  )
}
