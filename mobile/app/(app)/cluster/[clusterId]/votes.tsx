import { useMemo } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { ArrowRightIcon, HourglassIcon, TagIcon, UsersIcon } from 'phosphor-react-native'
import { useClusterMembers } from '../../../../src/features/matching'
import { useCluster } from '../../../../src/features/introductions'
import { useClusterChannel } from '../../../../src/features/realtime'
import {
  useClusterVotes,
  useVoteCounts,
  useReplacementRound,
  useVoteOn,
  parseVoteResult,
  type ReplacementRound,
  type Vote as VoteRow,
} from '../../../../src/features/votes'
import { ClusterSectionHeader } from '../../../../src/components/ClusterMenu'
import { ClusterThemeProvider, useClusterOnAccent, useClusterQuietFill } from '../../../../src/lib/cluster-theme'
import { mutateWithRetry } from '../../../../src/lib/mutate-retry'
import { radii, shadowShape, withAlpha } from '../../../../src/lib/theme-tokens'
import { useResolvedScheme } from '../../../../src/lib/theme-choice'
import { useTheme } from '../../../../src/lib/use-theme'
import { pastVoteSummary } from '../../../../src/lib/vote-summary'
import { ActiveVoteCard, type VoteChoice } from '../../../../src/components/votes/ActiveVoteCard'
import { Card, ErrorText, LoadingView, Screen } from '../../../../src/components/ui'
import { CreatedPendingGate } from '../../../../src/components/created/CreatedPendingGate'
import { usePullToRefresh } from '../../../../src/lib/use-pull-to-refresh'
import { refetchFailed } from '../../../../src/lib/refetch-failed'
import { useClusterBack } from '../../../../src/lib/use-cluster-back'

type MemberCard = { id: string; display_name: string; avatar_url: string | null }
type GovernableVoteType = Exclude<VoteRow['type'], 'select_candidate'>

const VOTE_TYPE_LABEL: Record<GovernableVoteType, string> = {
  replace_member: 'Replace member',
  change_name: 'Rename cluster',
}

export default function VotesScreen() {
  const { clusterId = '' } = useLocalSearchParams<{ clusterId: string }>()
  return (
    <ClusterThemeProvider clusterId={clusterId || null}>
      <VotesScreenContent />
    </ClusterThemeProvider>
  )
}

function VotesScreenContent() {
  const t = useTheme()
  const light = useResolvedScheme() === 'light'
  const quietFill = useClusterQuietFill() ?? t.surfaceContainer
  const { clusterId = '' } = useLocalSearchParams<{ clusterId: string }>()
  useClusterBack({ pathname: '/cluster/[clusterId]/room', params: { clusterId } })

  const votes = useClusterVotes(clusterId || null)
  const counts = useVoteCounts(clusterId || null)
  const round = useReplacementRound(clusterId || null)
  const members = useClusterMembers(clusterId || null)
  const cluster = useCluster(clusterId || null)
  const created = cluster.data?.origin === 'created'
  // Keep ballots and round live while watching: vote taps must not render stale.
  useClusterChannel(clusterId || null)
  const createdPending =
    created === true && (members.isPending || (members.data ?? []).length < 3) && !members.isError

  const voteOn = useVoteOn(clusterId || null)

  const pull = usePullToRefresh([
    () => votes.refetch(),
    () => counts.refetch(),
    () => round.refetch(),
    () => members.refetch(),
  ])

  const memberById = useMemo(
    () =>
      new Map(
        (members.data ?? []).map((m) => [
          m.id,
          { id: m.id, display_name: m.display_name, avatar_url: m.avatar_url } satisfies MemberCard,
        ]),
      ),
    [members.data],
  )

  const myChoiceByVote = useMemo(() => {
    const map = new Map<string, string>()
    for (const r of counts.data ?? []) {
      if (r.my_choice) map.set(r.vote_id, r.my_choice)
    }
    return map
  }, [counts.data])

  const quorum = Math.floor((members.data ?? []).length / 2) + 1
  const castCountByVote = useMemo(() => {
    const map = new Map<string, number>()
    for (const r of counts.data ?? []) map.set(r.vote_id, r.cast_count)
    return map
  }, [counts.data])

  async function castVote(voteId: string, choice: VoteChoice) {
    await mutateWithRetry(() => voteOn.mutateAsync({ voteId, choice }))
  }

  function startVote(type: 'replace' | 'name') {
    router.push({ pathname: '/cluster/[clusterId]/votes/new', params: { clusterId, type } })
  }

  if (votes.isPending || counts.isPending || members.isPending) {
    return (
      <Screen>
        <ClusterSectionHeader title="Governance" clusterId={clusterId} section="votes" />
        <LoadingView label="Loading votes…" />
      </Screen>
    )
  }

  // Without all three, the page would show a false "No open votes" or offer a
  // ballot that hides the vote already cast.
  if (!votes.data || !counts.data || !members.data) {
    return (
      <Screen onRefresh={pull.onRefresh} refreshing={pull.refreshing}>
        <ClusterSectionHeader title="Governance" clusterId={clusterId} section="votes" />
        <Card>
          <Text accessibilityRole="alert" style={{ fontSize: 14, lineHeight: 20, color: t.error }}>
            Couldn’t load votes. Please try again.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Try loading votes again"
            hitSlop={8}
            onPress={() => refetchFailed([votes, counts, round, members, cluster])}
            style={{ marginTop: 4, paddingVertical: 8, minHeight: 44, alignItems: 'flex-start', justifyContent: 'center' }}
          >
            <Text style={{ fontSize: 14, fontWeight: '600', color: t.primary }}>Try again</Text>
          </Pressable>
        </Card>
      </Screen>
    )
  }

  const openVotes = (votes.data ?? []).filter((v) => v.status === 'open' && v.type !== 'select_candidate')
  const closedVotes = (votes.data ?? []).filter((v) => v.status === 'closed' && v.type !== 'select_candidate')

  return (
    <Screen onRefresh={pull.onRefresh} refreshing={pull.refreshing}>
      <ClusterSectionHeader title="Governance" clusterId={clusterId} section="votes" />
      <ErrorText message={pull.error} />
      {createdPending ? (
        <CreatedPendingGate clusterId={clusterId} confirmedCount={(members.data ?? []).length} loading={members.isPending} />
      ) : (
      <>
      <Card>
        <View style={{ marginBottom: 12 }}>
          <Text style={{ fontSize: 18, fontWeight: '600', color: t.onSurface }}>
            Govern the cluster
          </Text>
          <Text style={{ marginTop: 2, fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
            Any member can start a community vote. Results are hidden until it closes.
          </Text>
          <View style={{ marginTop: 16, gap: 8 }}>
            {!created ? (
            <Pressable
              onPress={() => startVote('replace')}
              accessibilityRole="button"
              accessibilityLabel="Replace a member, put a member up for a community vote"
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                backgroundColor: light ? t.surfaceContainer : t.surfaceLow,
                borderRadius: radii.md,
                paddingHorizontal: 12,
                paddingVertical: 12,
                minHeight: 64,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <View
                style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: light ? t.surfaceRaised : withAlpha(t.errorContainer, 0.4), alignItems: 'center', justifyContent: 'center' }}
              >
                <UsersIcon size={18} color={t.error} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '600', color: t.onSurface }}>
                  Replace a member
                </Text>
                <Text style={{ marginTop: 2, fontSize: 12, color: t.onSurfaceVariant }} numberOfLines={2}>
                  Put a member up for a community vote
                </Text>
              </View>
              <ArrowRightIcon size={16} color={t.onSurfaceVariant} />
            </Pressable>
            ) : null}
            <Pressable
              onPress={() => startVote('name')}
              accessibilityRole="button"
              accessibilityLabel="Suggest a cluster name, propose a new name for everyone"
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                backgroundColor: light ? t.surfaceContainer : t.surfaceLow,
                borderRadius: radii.md,
                paddingHorizontal: 12,
                paddingVertical: 12,
                minHeight: 64,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <View
                style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: light ? t.surfaceRaised : t.surfaceHigh, alignItems: 'center', justifyContent: 'center' }}
              >
                <TagIcon size={18} color={t.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '600', color: t.onSurface }}>
                  Suggest a cluster name
                </Text>
                <Text style={{ marginTop: 2, fontSize: 12, color: t.onSurfaceVariant }} numberOfLines={2}>
                  Propose a new name for everyone
                </Text>
              </View>
              <ArrowRightIcon size={16} color={t.onSurfaceVariant} />
            </Pressable>
          </View>
        </View>
      </Card>

      {round.data ? (
        <ReplacementBanner
          round={round.data}
          memberById={memberById}
        />
      ) : null}

      <Text style={{ fontSize: 18, lineHeight: 24, fontWeight: '600', color: t.onSurface, marginTop: 20, marginBottom: 12 }}>
        Active votes
      </Text>
      {openVotes.length === 0 ? (
        <Card plain>
          <Text style={{ fontSize: 14, lineHeight: 20, textAlign: 'center', color: t.onSurfaceVariant }}>
            No open votes right now.
          </Text>
        </Card>
      ) : (
        openVotes.map((vote) => (
          <ActiveVoteCard
            key={vote.id}
            vote={vote}
            myChoice={myChoiceByVote.get(vote.id) ?? null}
            targetName={(vote.target_member_id && memberById.get(vote.target_member_id)?.display_name) || null}
            onVote={castVote}
            castCount={castCountByVote.get(vote.id) ?? 0}
            quorum={quorum}
          />
        ))
      )}

      {closedVotes.length > 0 ? (
        <>
          <Text style={{ fontSize: 18, lineHeight: 24, fontWeight: '600', color: t.onSurface, marginTop: 20, marginBottom: 12 }}>
            Past votes
          </Text>
          <View style={{ backgroundColor: quietFill, borderRadius: radii.xl, padding: 16, marginBottom: 16 }}>
            {closedVotes.map((vote, i) => (
              <PastVoteRow
                key={vote.id}
                vote={vote}
                memberById={memberById}
                castCount={castCountByVote.get(vote.id) ?? 0}
                first={i === 0}
              />
            ))}
          </View>
        </>
      ) : null}
      </>
      )}
    </Screen>
  )
}

function ReplacementBanner({
  round,
  memberById,
}: {
  round: ReplacementRound
  memberById: Map<string, MemberCard>
}) {
  const t = useTheme()
  const onAccent = useClusterOnAccent() ?? t.onPrimary
  const invited =
    round.invited_user_id && memberById.get(round.invited_user_id)?.display_name

  return (
    <Card>
      <View style={{ marginBottom: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View
            style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center' }}
          >
              {round.status === 'selecting_candidates' ? (
                <ActivityIndicator size="small" color={onAccent} />
              ) : (
                <HourglassIcon size={20} color={onAccent} />
              )}
          </View>
          <View style={{ flex: 1 }}>
            {round.status === 'selecting_candidates' ? (
              <>
                <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>
                  Finding a new member
                </Text>
                <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
                  A member recently left. No one is waiting in line yet. We check hourly
                  and will invite the next eligible person as soon as someone queues.
                </Text>
              </>
            ) : round.status === 'inviting' ? (
              <>
                <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>
                  Invitation sent
                </Text>
                <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
                  {invited
                    ? `Waiting for ${invited} to respond.`
                    : 'Waiting for the selected candidate to respond.'}
                </Text>
              </>
            ) : (
              <>
                <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>
                  Replacement in progress
                </Text>
                <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>Finding the next member.</Text>
              </>
            )}
          </View>
        </View>
      </View>
    </Card>
  )
}

function PastVoteRow({
  vote,
  memberById,
  castCount,
  first,
}: {
  vote: VoteRow
  memberById: Map<string, MemberCard>
  castCount: number
  first: boolean
}) {
  const t = useTheme()
  const chip = t.surfaceRaised
  const target = vote.target_member_id ? memberById.get(vote.target_member_id) : null
  const { title, status, outcome, yes, no, cast, tally } = pastVoteSummary(vote, parseVoteResult(vote.result), {
    castCount,
    targetName: target?.display_name ?? null,
  })
  const started = new Date(vote.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  const Icon = vote.type === 'replace_member' ? UsersIcon : TagIcon
  const statusColor = t.primary

  return (
    <View
      accessible
      accessibilityLabel={`${VOTE_TYPE_LABEL[vote.type as GovernableVoteType]}: ${title}. ${status}, ${yes} yes, ${no} no, ${cast} cast.`}
      style={{
        flexDirection: 'row',
        gap: 12,
        marginTop: first ? 0 : 14,
        paddingTop: first ? 0 : 14,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: t.outlineVariant,
      }}
    >
      <View
        style={{ width: 36, height: 36, borderRadius: radii.md, backgroundColor: chip, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon size={18} color={t.onSurfaceVariant} />
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ flex: 1, fontSize: 15, lineHeight: 20, fontWeight: '600', color: t.onSurface }} numberOfLines={1}>
            {title}
          </Text>
          <View style={{ backgroundColor: chip, borderRadius: radii.pill, paddingHorizontal: 10, paddingVertical: 3, ...shadowShape, shadowColor: t.shadowColor }}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: statusColor }}>{status}</Text>
          </View>
        </View>
        <Text style={{ marginTop: 2, fontSize: 13, lineHeight: 18, color: t.onSurfaceVariant }} numberOfLines={1}>
          {`${outcome} · started ${started}`}
        </Text>
        <View style={{ marginTop: 10, flexDirection: 'row', height: 6, borderRadius: radii.pill, overflow: 'hidden', backgroundColor: chip, gap: yes > 0 && no > 0 ? 2 : 0 }}>
          {yes > 0 ? <View style={{ flex: yes, backgroundColor: t.primary }} /> : null}
          {no > 0 ? <View style={{ flex: no, backgroundColor: withAlpha(t.onSurfaceVariant, 0.35) }} /> : null}
        </View>
        <View style={{ marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ fontSize: 12, fontWeight: '500', color: t.onSurfaceVariant }}>
            <Text style={{ color: t.onSurface }}>{yes}</Text> yes  ·  <Text style={{ color: t.onSurface }}>{no}</Text> no
          </Text>
          <Text style={{ marginLeft: 'auto', fontSize: 12, color: t.onSurfaceVariant }}>
            {tally}
          </Text>
        </View>
      </View>
    </View>
  )
}
