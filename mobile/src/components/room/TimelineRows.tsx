import type { ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Link, type Href } from 'expo-router'
import { CaretRightIcon, MegaphoneIcon, ScalesIcon, type Icon } from 'phosphor-react-native'
import { DayDivider } from './DayDivider'
import { dateTimeFormatter } from './format'
import { Avatar } from '../Avatar'
import { CountdownTimer } from '../CountdownTimer'
import type { Signal } from '../../features/signals'
import type { Vote } from '../../features/votes'
import { radii, shadowShape, withAlpha } from '../../lib/theme-tokens'
import { useTheme } from '../../lib/use-theme'
import { useClusterAccentText, useProvidedAppearanceId } from '../../lib/cluster-theme'
import { SIGNAL_STATUS_META } from '../../lib/signal-status'
import { replyCountLabel } from '../../lib/vote-summary'

type Person = { display_name: string; avatar_url: string | null; avatar_thumb_url?: string | null }

function TimelineEventCard({
  href,
  icon: KindIcon,
  kind,
  status,
  title,
  author,
  isMine,
  createdAt,
  meta,
  accessibilityHint,
}: {
  href: Href
  icon: Icon
  kind: string
  status: string
  title: string
  author: Person | undefined
  isMine: boolean
  createdAt: string
  meta: ReactNode
  accessibilityHint: string
}) {
  const t = useTheme()
  const themed = useProvidedAppearanceId() !== 'default'
  const accent = useClusterAccentText() ?? t.primary
  const name = author?.display_name ?? 'Member'
  return (
    <Link href={href} asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityHint={accessibilityHint}
        style={{
          marginVertical: 6,
          backgroundColor: t.surfaceRaised,
          borderWidth: themed ? 1 : 0,
          borderColor: t.outlineVariant,
          borderRadius: radii.xl,
          paddingHorizontal: 16,
          paddingVertical: 14,
          ...shadowShape,
          shadowColor: t.shadowColor,
        }}
      >
        {({ pressed }) => (
        <View style={{ opacity: pressed ? 0.6 : 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View
            style={{ width: 24, height: 24, borderRadius: radii.pill, backgroundColor: withAlpha(accent, 0.16), alignItems: 'center', justifyContent: 'center' }}
          >
            <KindIcon size={13} color={accent} weight="bold" />
          </View>
          <Text style={{ flex: 1, fontSize: 12, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase', color: t.onSurfaceVariant }}>
            {kind}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 6, height: 6, borderRadius: radii.pill, backgroundColor: accent }} />
            <Text style={{ fontSize: 12, fontWeight: '600', color: accent }}>{status}</Text>
          </View>
        </View>

        <Text style={{ marginTop: 8, fontSize: 16, lineHeight: 22, fontWeight: '600', color: t.onSurface }} numberOfLines={3}>
          {title}
        </Text>

        <View style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Avatar name={name} src={author?.avatar_url ?? null} thumbSrc={author?.avatar_thumb_url ?? author?.avatar_url ?? null} size={20} />
          <Text style={{ flex: 1, fontSize: 12, color: t.onSurfaceVariant }} numberOfLines={1}>
            {isMine ? 'You' : name} · {dateTimeFormatter.format(new Date(createdAt))}
          </Text>
          <Text style={{ fontSize: 12, fontWeight: '500', color: t.onSurfaceVariant }} numberOfLines={1}>
            {meta}
          </Text>
          <CaretRightIcon size={14} color={t.onSurfaceVariant} />
        </View>
        </View>
        )}
      </Pressable>
    </Link>
  )
}

export function SignalRow({
  signal,
  author,
  isMine,
  replyCount,
  clusterId,
  showDay,
}: {
  signal: Signal
  author: Person | undefined
  isMine: boolean
  replyCount: number
  clusterId: string
  showDay: boolean
}) {
  const meta = SIGNAL_STATUS_META[signal.status]
  const replies = replyCountLabel(replyCount)
  return (
    <View>
      {showDay ? <DayDivider iso={signal.created_at} /> : null}
      <TimelineEventCard
        href={{ pathname: '/cluster/[clusterId]/signals/[signalId]', params: { clusterId, signalId: signal.id } }}
        icon={MegaphoneIcon}
        kind="Signal"
        status={meta.label}
        title={signal.prompt}
        author={author}
        isMine={isMine}
        createdAt={signal.created_at}
        meta={replies}
        accessibilityHint="Opens the Signal"
      />
    </View>
  )
}

export function VoteRow({
  vote,
  initiator,
  target,
  isMine,
  clusterId,
  showDay,
}: {
  vote: Vote
  initiator: Person | undefined
  target: { display_name: string; avatar_url: string | null } | undefined
  isMine: boolean
  clusterId: string
  showDay: boolean
}) {
  const title =
    vote.type === 'change_name'
      ? `Rename to “${vote.name_suggestion ?? '?'}”`
      : vote.type === 'replace_member'
        ? `Replace ${target?.display_name ?? 'a member'}`
        : 'Choose a new member'
  const isOpen = vote.status === 'open'
  return (
    <View>
      {showDay ? <DayDivider iso={vote.created_at} /> : null}
      <TimelineEventCard
        href={{ pathname: '/cluster/[clusterId]/votes', params: { clusterId } }}
        icon={ScalesIcon}
        kind="Community vote"
        status={isOpen ? 'Open' : 'Closed'}
        title={title}
        author={initiator}
        isMine={isMine}
        createdAt={vote.created_at}
        meta={isOpen ? <>Ends in <CountdownTimer deadline={vote.closes_at} /></> : 'See results'}
        accessibilityHint="Opens Governance"
      />
    </View>
  )
}
