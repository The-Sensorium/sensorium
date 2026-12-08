import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { router } from 'expo-router'
import { CaretRightIcon, UsersIcon } from 'phosphor-react-native'
import { Avatar } from '../Avatar'
import { radii } from '../../lib/theme-tokens'
import { useTheme } from '../../lib/use-theme'

// Avatars are fixed-size, so the strip measures its row at runtime and fits
// whole avatars dynamically instead of a fixed cap.
const STRIP_AVATAR = 24
const STRIP_GAP = 8
// Breathing room for the self avatar's 2px ring. The ring is drawn with a
// negative margin so it stays layout neutral; the inset keeps the row's clip
// boundary from shaving the ring's outer edge.
const STRIP_INSET = 2

type StripMember = {
  id: string
  display_name: string
  avatar_url: string | null
  avatar_thumb_url?: string | null
}

export function MemberStrip({
  clusterId,
  members,
  userId,
}: {
  clusterId: string
  members: readonly StripMember[]
  userId: string | null
}) {
  const t = useTheme()
  const [stripWidth, setStripWidth] = useState(0)
  const memberCount = members.length
  // Single-row strip that fits itself: show only whole avatars that fit the
  // measured row width, with a +N chip for the rest. A fixed cap wastes
  // space on wide screens yet still wraps on narrow ones under display zoom.
  const stripFit = stripWidth > 0 ? Math.floor((stripWidth - STRIP_INSET * 2 + STRIP_GAP) / (STRIP_AVATAR + STRIP_GAP)) : 8
  const stripHasOverflow = stripFit < memberCount
  const stripVisibleCount = stripHasOverflow ? Math.max(0, stripFit - 1) : memberCount
  const stripVisible = members.slice(0, stripVisibleCount)
  const stripRemainder = memberCount - stripVisibleCount

  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`View all members, ${memberCount} members`}
        onPress={() => router.push({ pathname: '/cluster/[clusterId]/members', params: { clusterId } })}
        style={{
          backgroundColor: t.surfaceRaised,
          borderWidth: 1,
          borderColor: t.outlineVariant,
          borderRadius: radii.xl,
          paddingHorizontal: 16,
          paddingVertical: 12,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              gap: STRIP_GAP,
              overflow: 'hidden',
              paddingVertical: STRIP_INSET,
              marginVertical: -STRIP_INSET,
              paddingHorizontal: STRIP_INSET,
            }}
            onLayout={(e) => {
              const w = e.nativeEvent.layout.width
              setStripWidth((prev) => (prev === w ? prev : w))
            }}
          >
            {stripVisible.map((m) => {
              const isMe = m.id === userId
              const face = <Avatar name={m.display_name} src={m.avatar_url} thumbSrc={m.avatar_thumb_url ?? m.avatar_url} size={STRIP_AVATAR} />
              // Own avatar gets a primary ring, mirroring web's
              // `ring-2 ring-primary`. The -2 margin keeps the ring
              // layout-neutral so the strip doesn't reshuffle.
              return (
                <View key={m.id}>
                  {isMe ? (
                    <View
                      style={{
                        borderWidth: 2,
                        borderColor: t.primary,
                        borderRadius: 14,
                        margin: -2,
                      }}
                    >
                      {face}
                    </View>
                  ) : (
                    face
                  )}
                </View>
              )
            })}
            {stripRemainder > 0 ? (
              <View
                accessibilityLabel={`${stripRemainder} more members`}
                style={{
                  width: STRIP_AVATAR,
                  height: STRIP_AVATAR,
                  borderRadius: STRIP_AVATAR / 2,
                  backgroundColor: t.surfaceContainer,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text
                  style={{ fontSize: 10, fontWeight: '700', color: t.onSurfaceVariant }}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  +{stripRemainder}
                </Text>
              </View>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <UsersIcon size={14} color={t.onSurfaceVariant} />
            <Text style={{ fontSize: 12, color: t.onSurfaceVariant }}>
              {memberCount}
            </Text>
            <CaretRightIcon size={14} color={t.onSurfaceVariant} />
          </View>
        </View>
      </Pressable>
    </View>
  )
}
