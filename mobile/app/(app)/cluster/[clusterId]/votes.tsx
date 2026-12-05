import { useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { ArrowRightIcon, HourglassIcon, TagIcon, UsersIcon } from 'phosphor-react-native'
import { useAuth } from '../../../../src/auth-context'
import { useClusterMembers } from '../../../../src/features/matching'
import { useCluster } from '../../../../src/features/introductions'
import { useClusterChannel } from '../../../../src/features/realtime'
import {
  useClusterVotes,
  useVoteCounts,
  useReplacementRound,
  useStartReplaceVote,
  useStartNameVote,
  useVoteOn,
  parseVoteResult,
  type ReplacementRound,
  type Vote as VoteRow,
} from '../../../../src/features/votes'
import { Modal } from '../../../../src/components/Modal'
import { Avatar } from '../../../../src/components/Avatar'
import { CountdownTimer } from '../../../../src/components/CountdownTimer'
import { ClusterSectionHeader } from '../../../../src/components/ClusterMenu'
import { ClusterThemeProvider, useClusterOnAccent, useProvidedAppearanceId } from '../../../../src/lib/cluster-theme'
import { mutateWithRetry } from '../../../../src/lib/mutate-retry'
import { toErrorMessage } from '../../../../src/lib/error'
import { radii, shadowShape, withAlpha } from '../../../../src/lib/theme-tokens'
import { useTheme } from '../../../../src/lib/use-theme'
import { pastVoteSummary } from '../../../../src/lib/vote-summary'
import { Card, ErrorText, LoadingView, PrimaryButton, Screen } from '../../../../src/components/ui'
import { CreatedPendingGate } from '../../../../src/components/created/CreatedPendingGate'
import { usePullToRefresh } from '../../../../src/lib/use-pull-to-refresh'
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
  const themed = useProvidedAppearanceId() !== 'default'
  const { clusterId = '' } = useLocalSearchParams<{ clusterId: string }>()
  useClusterBack({ pathname: '/cluster/[clusterId]/room', params: { clusterId } })
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null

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

  const startReplace = useStartReplaceVote(clusterId || null)
  const startName = useStartNameVote(clusterId || null)
  const voteOn = useVoteOn(clusterId || null)

  const [modal, setModal] = useState<'replace' | 'name' | null>(null)
  const [targetId, setTargetId] = useState<string | null>(null)
  const [nameSuggestion, setNameSuggestion] = useState('')
  const [pendingVoteId, setPendingVoteId] = useState<string | null>(null)
  const [voteError, setVoteError] = useState<string | null>(null)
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

  async function castVote(voteId: string, choice: string) {
    setVoteError(null)
    setPendingVoteId(voteId)
    try {
      // Retries transient network failures; permanent RLS/validation
      // errors throw immediately. The generated useVoteOn hook itself is
      // owned by sync:db-types and must not be hand-edited.
      await mutateWithRetry(() => voteOn.mutateAsync({ voteId, choice }))
    } catch (err) {
      setVoteError(toErrorMessage(err, 'Could not cast your vote'))
    } finally {
      setPendingVoteId(null)
    }
  }

  async function confirmReplace() {
    if (!targetId) return
    setVoteError(null)
    try {
      await startReplace.mutateAsync(targetId)
      setModal(null)
      setTargetId(null)
    } catch (err) {
      setVoteError(toErrorMessage(err, 'Could not start the vote'))
    }
  }

  async function confirmName() {
    const name = nameSuggestion.trim()
    if (!name) return
    setVoteError(null)
    try {
      await startName.mutateAsync(name)
      setModal(null)
      setNameSuggestion('')
    } catch (err) {
      setVoteError(toErrorMessage(err, 'Could not start the vote'))
    }
  }

  if (votes.isLoading || counts.isLoading || members.isLoading) {
    return (
      <Screen>
        <ClusterSectionHeader title="Governance" clusterId={clusterId} section="votes" />
        <LoadingView label="Loading votes…" />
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
      {voteError ? (
        <Card>
          <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ fontSize: 14, color: t.error }}>{voteError}</Text>
        </Card>
      ) : null}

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
              onPress={() => setModal('replace')}
              accessibilityRole="button"
              accessibilityLabel="Replace a member, put a member up for a community vote"
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                borderWidth: 1,
                borderColor: t.outlineVariant,
                borderRadius: radii.md,
                paddingHorizontal: 12,
                paddingVertical: 12,
                minHeight: 64,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <View
                style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: withAlpha(t.errorContainer, 0.4), alignItems: 'center', justifyContent: 'center' }}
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
              onPress={() => setModal('name')}
              accessibilityRole="button"
              accessibilityLabel="Suggest a cluster name, propose a new name for everyone"
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                borderWidth: 1,
                borderColor: t.outlineVariant,
                borderRadius: radii.md,
                paddingHorizontal: 12,
                paddingVertical: 12,
                minHeight: 64,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <View
                style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: t.surfaceContainer, alignItems: 'center', justifyContent: 'center' }}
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
            memberById={memberById}
            pending={pendingVoteId === vote.id}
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
          <View style={{ backgroundColor: themed ? t.surfaceContainer : t.surfaceCard, borderRadius: radii.xl, padding: 16, marginBottom: 16 }}>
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

      <Modal open={modal === 'replace'} onClose={() => setModal(null)} title="Replace a member">
        <View style={{ marginTop: 12, gap: 12 }}>
          <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
            Pick who you’d like to put up for a community vote. Passing starts a replacement search.
          </Text>
          {(members.data ?? [])
            .filter((m) => m.id !== userId)
            .map((m) => {
              const active = targetId === m.id
              return (
                <Pressable
                  key={m.id}
                  onPress={() => setTargetId(m.id)}
                  accessibilityRole="radio"
                  accessibilityLabel={m.display_name}
                  accessibilityState={{ checked: active }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    borderWidth: 1,
                    borderColor: active ? t.primary : t.outlineVariant,
                    backgroundColor: active ? t.surfaceContainer : 'transparent',
                    borderRadius: radii.md,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                  }}
                >
                  <Avatar name={m.display_name} src={m.avatar_url} thumbSrc={m.avatar_thumb_url ?? m.avatar_url} size={36} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurface }} numberOfLines={1}>
                      {m.display_name}
                    </Text>
                    <Text style={{ fontSize: 12, color: t.onSurfaceVariant }} numberOfLines={1}>
                      {m.current_status || 'Cluster member'}
                    </Text>
                  </View>
                </Pressable>
              )
            })}
          <PrimaryButton
            title="Start replacement vote"
            loadingTitle="Starting…"
            loading={startReplace.isPending}
            tone="error"
            onPress={() => void confirmReplace()}
          />
        </View>
      </Modal>

      <Modal open={modal === 'name'} onClose={() => setModal(null)} title="Suggest a cluster name">
        <View style={{ marginTop: 12, gap: 12 }}>
          <Text style={{ fontSize: 14, color: t.onSurfaceVariant }}>
            Propose a new name for this cluster. Passing renames it for everyone.
          </Text>
          <TextInput
            value={nameSuggestion}
            onChangeText={setNameSuggestion}
            maxLength={60}
            placeholder="New cluster name"
            placeholderTextColor={t.onSurfaceVariant}
            style={{
              backgroundColor: t.surfaceContainer,
              borderWidth: 1,
              borderColor: t.outline,
              borderRadius: radii.md,
              paddingHorizontal: 14,
              paddingVertical: 10,
              fontSize: 14,
              color: t.onSurface,
            }}
          />
          <PrimaryButton
            title="Start name vote"
            loadingTitle="Starting…"
            loading={startName.isPending}
            onPress={() => void confirmName()}
          />
        </View>
      </Modal>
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

function ActiveVoteCard({
  vote,
  myChoice,
  memberById,
  pending,
  onVote,
  castCount,
  quorum,
}: {
  vote: VoteRow
  myChoice: string | null
  memberById: Map<string, MemberCard>
  pending: boolean
  onVote: (voteId: string, choice: string) => void
  castCount: number
  quorum: number
}) {
  const t = useTheme()
  const target = vote.target_member_id ? memberById.get(vote.target_member_id) : null

  return (
    <Card>
      <View style={{ marginBottom: 12 }}>
        <Text style={{ fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1, color: t.primary }}>
          {VOTE_TYPE_LABEL[vote.type as GovernableVoteType]}
        </Text>
        <Text style={{ marginTop: 2, fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>
          {vote.type === 'replace_member' ? (
            <>Replace {target ? target.display_name : 'a member'}</>
          ) : (
            <>Rename cluster to “{vote.name_suggestion}”</>
          )}
        </Text>
        <View style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: t.surfaceContainer, borderRadius: radii.pill, paddingHorizontal: 12, paddingVertical: 6, alignSelf: 'flex-start' }}>
          <HourglassIcon size={14} color={t.onSurfaceVariant} />
          <Text style={{ fontSize: 12, fontWeight: '600', color: t.onSurfaceVariant }}>
            Ends in <CountdownTimer deadline={vote.closes_at} />
          </Text>
        </View>
      </View>

      <Text style={{ marginTop: 8, fontSize: 12, fontWeight: '500', color: t.onSurfaceVariant }}>
        {`${castCount} of ${quorum} votes cast.`}
      </Text>
      {myChoice ? (
        <Text style={{ marginTop: 16, fontSize: 14, fontWeight: '600', color: t.onSurface }}>
          You voted: <Text style={{ color: t.primary }}>{myChoice}</Text>
        </Text>
      ) : (
        <View style={{ marginTop: 16, flexDirection: 'row', gap: 8 }}>
          <Pressable
            disabled={pending}
            onPress={() => onVote(vote.id, 'yes')}
            accessibilityRole="button"
            accessibilityLabel="Vote yes"
            accessibilityState={{ disabled: pending }}
            style={{ flex: 1, borderWidth: 1, borderColor: t.outlineVariant, borderRadius: radii.pill, paddingVertical: 12, minHeight: 48, justifyContent: 'center', alignItems: 'center', opacity: pending ? 0.6 : 1 }}
          >
            <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurface }}>Yes</Text>
          </Pressable>
          <Pressable
            disabled={pending}
            onPress={() => onVote(vote.id, 'no')}
            accessibilityRole="button"
            accessibilityLabel="Vote no"
            accessibilityState={{ disabled: pending }}
            style={{ flex: 1, borderWidth: 1, borderColor: t.outlineVariant, borderRadius: radii.pill, paddingVertical: 12, minHeight: 48, justifyContent: 'center', alignItems: 'center', opacity: pending ? 0.6 : 1 }}
          >
            <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurface }}>No</Text>
          </Pressable>
        </View>
      )}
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
  const themed = useProvidedAppearanceId() !== 'default'
  const chip = themed ? t.surface : t.surfacePost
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
        style={{ width: 36, height: 36, borderRadius: radii.md, backgroundColor: chip, borderWidth: themed ? 1 : 0, borderColor: t.outlineVariant, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon size={18} color={t.onSurfaceVariant} />
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ flex: 1, fontSize: 15, lineHeight: 20, fontWeight: '600', color: t.onSurface }} numberOfLines={1}>
            {title}
          </Text>
          <View style={{ backgroundColor: chip, borderWidth: themed ? 1 : 0, borderColor: t.outlineVariant, borderRadius: radii.pill, paddingHorizontal: 10, paddingVertical: 3, ...shadowShape, shadowColor: t.shadowColor }}>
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
