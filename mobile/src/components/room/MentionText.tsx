import { Text } from 'react-native'
import { useRouter } from 'expo-router'
import { parseMentions, type MentionMember } from '../../features/mentions'
import { LinkifiedText } from '../LinkifiedText'
import { useTheme } from '../../lib/use-theme'
import { useClusterAccentText } from '../../lib/cluster-theme'

// Mentions follow the bubble-chat convention: semibold accent text with no
// fill or underline. Member mentions open the profile; `@everyone` is inert.
export function MentionText({
  content,
  members,
  clusterId,
  mine = false,
  fontSize = 16,
  lineHeight = 24,
}: {
  content: string
  members: MentionMember[]
  clusterId: string
  mine?: boolean
  fontSize?: number
  lineHeight?: number
}) {
  const t = useTheme()
  const router = useRouter()
  const accentText = useClusterAccentText() || t.primary
  const parts = parseMentions(content, members)
  return (
    <Text style={{ fontSize, lineHeight, color: mine ? t.onPrimary : t.onSurface }}>
      {parts.map((part, i) => {
        if (part.type === 'text') {
          return <LinkifiedText key={i} text={part.value} fontSize={fontSize} lineHeight={lineHeight} color={mine ? t.onPrimary : undefined} linkColor={mine ? t.onPrimary : undefined} />
        }
        const memberId = part.type === 'mention' ? part.id : null
        return (
          <Text key={i}>
            {part.prefix}
            <Text
              accessibilityRole={memberId ? 'link' : undefined}
              accessibilityLabel={memberId ? `Open ${part.name}'s profile` : undefined}
              onPress={
                memberId
                  ? () => router.push({ pathname: '/profile/[userId]', params: { userId: memberId, cluster: clusterId } })
                  : undefined
              }
              style={{ fontWeight: '600', color: mine ? t.onPrimary : accentText }}
            >
              @{part.name}
            </Text>
          </Text>
        )
      })}
    </Text>
  )
}
