import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { CalendarDotsIcon, ClockIcon } from 'phosphor-react-native'
import { useAuth } from '../../../../src/auth-context'
import { TrashIcon } from '../../../../src/components/TrashIcon'
import { useClusterMembers } from '../../../../src/features/matching'
import { useClusterChannel } from '../../../../src/features/realtime'
import { useActiveCall } from '../../../../src/features/cluster-calls'
import {
  useCancelMeetup,
  useCheckInMeetup,
  useClusterMeetups,
  useMeetupState,
  useRsvpMeetup,
  useVoteMeetupSlot,
  type Meetup,
} from '../../../../src/features/meetups'
import { ConfirmSheet } from '../../../../src/components/ConfirmSheet'
import { ConfirmDialog } from '../../../../src/components/ConfirmDialog'
import { CountdownTimer } from '../../../../src/components/CountdownTimer'
import { ClusterSectionHeader } from '../../../../src/components/ClusterMenu'
import { ClusterThemeProvider, useClusterOnAccent } from '../../../../src/lib/cluster-theme'
import { mutateWithRetry } from '../../../../src/lib/mutate-retry'
import { toErrorMessage } from '../../../../src/lib/error'
import { errorHaptic, successHaptic } from '../../../../src/lib/haptics'
import { useResolvedScheme } from '../../../../src/lib/theme-choice'
import { radii, shadowShape } from '../../../../src/lib/theme-tokens'
import { useTheme } from '../../../../src/lib/use-theme'
import { Card, ErrorText, LoadingView, PrimaryButton, Screen } from '../../../../src/components/ui'
import { Avatar } from '../../../../src/components/Avatar'
import { MeetupBallot } from '../../../../src/components/meetups/MeetupBallot'
import { usePullToRefresh } from '../../../../src/lib/use-pull-to-refresh'
import { getSuppressedPushCluster, setSuppressedPushCluster } from '../../../../src/lib/push-suppress'
import { useClusterBack } from '../../../../src/lib/use-cluster-back'
import { MEETUP_ENABLED, MEETUP_JOIN_LEAD_MS, MEETUP_QUORUM, canJoinMeetup, hasEnded, hasStarted, isLive, pluralize } from '../../../../src/lib/meetup'
import { formatSlotLabel, formatSlotShortLabel, phoneZoneNote } from '../../../../src/lib/slot-summary'

const ACTIVE_STATUSES = ['proposed', 'voting', 'confirmed', 'starting', 'active']

export default function MeetupsScreen() {
  const { clusterId = '' } = useLocalSearchParams<{ clusterId: string }>()
  return (
    <ClusterThemeProvider clusterId={clusterId || null}>
      <MeetupsScreenContent />
    </ClusterThemeProvider>
  )
}

function MeetupsScreenContent() {
  const t = useTheme()
  const { clusterId = '' } = useLocalSearchParams<{ clusterId: string }>()
  useClusterBack({ pathname: '/cluster/[clusterId]/room', params: { clusterId } })
  const id = MEETUP_ENABLED ? clusterId || null : null

  const meetups = useClusterMeetups(id)
  const members = useClusterMembers(id)
  useClusterChannel(id)
  useFocusEffect(
    useCallback(() => {
      setSuppressedPushCluster(clusterId || null)
      return () => {
        if (getSuppressedPushCluster() === (clusterId || null)) setSuppressedPushCluster(null)
      }
    }, [clusterId]),
  )
  const pull = usePullToRefresh([() => meetups.refetch(), () => members.refetch()])

  const active = useMemo(() => (meetups.data ?? []).find((m) => ACTIVE_STATUSES.includes(m.status)) ?? null, [meetups.data])
  const latest = (meetups.data ?? [])[0] ?? null

  if (active && !meetups.isError && !members.isPending) {
    return <MeetupDetail key={active.id} clusterId={clusterId} meetup={active} members={members.data ?? []} pull={pull} onRetryMembers={() => void members.refetch()} />
  }
  return (
    <MeetupsFrame clusterId={clusterId} pull={pull} hideError={meetups.isError}>
      {meetups.isPending || members.isPending ? (
        <LoadingView label="Loading meetups…" />
      ) : meetups.isError ? (
        <Card>
          <Text accessibilityRole="alert" style={{ fontSize: 14, lineHeight: 20, color: t.error }}>
            Could not load meetups. Please try again.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Try loading meetups again"
            hitSlop={8}
            onPress={() => pull.onRefresh()}
            style={{ marginTop: 4, paddingVertical: 8, minHeight: 44, alignItems: 'flex-start', justifyContent: 'center' }}
          >
            <Text style={{ fontSize: 14, fontWeight: '600', color: t.primary }}>
              Try again
            </Text>
          </Pressable>
        </Card>
      ) : (
        <View style={{ gap: 16 }}>
          {latest?.status === 'cancelled' && latest.cancelled_reason !== 'withdrawn' ? (
            <Card>
              <Text style={{ fontSize: 18, lineHeight: 24, fontWeight: '600', color: t.onSurface, textAlign: 'center' }}>
                This meetup expired
              </Text>
              <Text style={{ marginTop: 4, fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant, textAlign: 'center' }}>
                Fewer than {MEETUP_QUORUM} people voted in time. Propose a new time below.
              </Text>
            </Card>
          ) : null}
          <ProposeCard clusterId={clusterId} />
        </View>
      )}
    </MeetupsFrame>
  )
}

function MeetupsFrame({
  clusterId,
  pull,
  hideError,
  footer,
  children,
}: {
  clusterId: string
  pull: ReturnType<typeof usePullToRefresh>
  hideError?: boolean
  footer?: ReactNode
  children: ReactNode
}) {
  return (
    <Screen avoiding footer={footer} refreshing={pull.refreshing} onRefresh={pull.onRefresh}>
      <ClusterSectionHeader title="Meetups" clusterId={clusterId} section="meetups" />
      <ErrorText message={hideError ? null : pull.error} />
      {children}
    </Screen>
  )
}

function ProposeCard({ clusterId }: { clusterId: string }) {
  const t = useTheme()
  const onAccent = useClusterOnAccent() ?? t.onPrimary

  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 48, height: 48, borderRadius: radii.lg, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center' }}>
          <CalendarDotsIcon size={24} color={onAccent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 18, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>Cluster Meetup</Text>
          <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>Meet the people behind the messages.</Text>
        </View>
      </View>
      <Text style={{ marginTop: 16, fontSize: 14, lineHeight: 20, color: t.onSurface }}>
        Pick a few times for a casual group call this week.
      </Text>
      <View style={{ marginTop: 12 }}>
        <PrimaryButton
          title="Propose a time"
          onPress={() => router.push({ pathname: '/cluster/[clusterId]/meetups/new', params: { clusterId } })}
        />
      </View>
    </Card>
  )
}

function MeetupDetail({
  clusterId,
  meetup,
  members,
  pull,
  onRetryMembers,
}: {
  clusterId: string
  meetup: Meetup
  members: Array<{ id: string; display_name: string | null; avatar_url: string | null; avatar_thumb_url?: string | null; timezone?: string | null }>
  pull: ReturnType<typeof usePullToRefresh>
  onRetryMembers: () => void
}) {
  const t = useTheme()
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const state = useMeetupState(meetup.id)
  const vote = useVoteMeetupSlot(clusterId, meetup.id)
  const checkIn = useCheckInMeetup(clusterId, meetup.id)
  const rsvp = useRsvpMeetup(clusterId, meetup.id)
  const activeCall = useActiveCall(clusterId)

  const [picked, setPicked] = useState<string | null>(null)
  const [voting, setVoting] = useState(false)
  const [voteError, setVoteError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [declineOpen, setDeclineOpen] = useState(false)
  const [joinOpen, setJoinOpen] = useState(false)
  const [joining, setJoining] = useState(false)
  const [, setJoinOpened] = useState(false)
  // Join appears on the page when it opens, without needing a refresh.
  const startsAt = state.data?.meetup.starts_at ?? null
  useEffect(() => {
    const wait = startsAt ? new Date(startsAt).getTime() - MEETUP_JOIN_LEAD_MS - Date.now() : 0
    if (!(wait > 0)) return
    const id = setTimeout(() => setJoinOpened(true), wait)
    return () => clearTimeout(id)
  }, [startsAt])

  if (state.isPending) {
    return (
      <MeetupsFrame clusterId={clusterId} pull={pull}>
        <LoadingView label="Loading meetup…" />
      </MeetupsFrame>
    )
  }
  if (state.isError || !state.data) {
    return (
      <MeetupsFrame clusterId={clusterId} pull={pull}>
        <ErrorText message="Could not load this meetup." />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Try loading this meetup again"
          hitSlop={8}
          onPress={() => {
            void state.refetch()
            onRetryMembers()
          }}
          style={{ paddingVertical: 8, minHeight: 44, alignItems: 'flex-start', justifyContent: 'center' }}
        >
          <Text style={{ fontSize: 14, fontWeight: '600', color: t.primary }}>
            Try again
          </Text>
        </Pressable>
      </MeetupsFrame>
    )
  }
  const detail = state.data
  const row = detail.meetup
  const endsValid = row.ends_at ? !Number.isNaN(new Date(row.ends_at).getTime()) : false
  const live = isLive(row.starts_at, row.ends_at) || (hasStarted(row.starts_at) && !endsValid && canJoinMeetup(row.starts_at))
  // A call that outlasts the schedule stays rejoinable.
  const callLive = Boolean(activeCall.data?.id)
  const joinable = canJoinMeetup(row.starts_at) || (callLive && hasStarted(row.starts_at))
  const isCreator = userId !== null && row.created_by === userId
  const hasVoted = detail.my_slot_id !== null
  const myZone = members.find((m) => m.id === userId)?.timezone
  const pickedSlot = detail.slots.find((s) => s.id === picked && s.id !== detail.my_slot_id) ?? null

  async function handleVote(slotId: string) {
    setError(null)
    setVoteError(null)
    setVoting(true)
    try {
      await mutateWithRetry(() => vote.mutateAsync(slotId))
      successHaptic()
      // Hold the pick until the new counts are in, so the card never flashes
      // back to the previous vote.
      await state.refetch()
      setPicked(null)
    } catch (err) {
      errorHaptic()
      setVoteError(toErrorMessage(err, 'Could not submit your vote'))
    } finally {
      setVoting(false)
    }
  }

  // The call screen asks for devices and then starts or joins the cluster's
  // call, so no one is rung before the user commits.
  async function handleJoin() {
    setError(null)
    setJoining(true)
    try {
      await checkIn.mutateAsync()
    } catch {
      // Attendance is best-effort; the call is the point.
    } finally {
      setJoining(false)
    }
    successHaptic()
    const callId = activeCall.data?.id
    router.push({ pathname: '/cluster/[clusterId]/call', params: callId ? { clusterId, callId } : { clusterId } })
  }

  if (row.status === 'completed') {
    return (
      <MeetupsFrame clusterId={clusterId} pull={pull}>
        <Card>
          {detail.checked_in_count > 0 ? (
            <>
              <Text style={{ fontSize: 18, lineHeight: 26, fontWeight: '600', color: t.onSurface, textAlign: 'center' }}>You met this week</Text>
              <Text style={{ marginTop: 4, fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant, textAlign: 'center' }}>
                {pluralize(detail.checked_in_count, 'member', 'members')} joined your Cluster Meetup.
              </Text>
            </>
          ) : (
            <Text style={{ fontSize: 18, lineHeight: 26, fontWeight: '600', color: t.onSurface, textAlign: 'center' }}>This meetup has ended</Text>
          )}
          <View style={{ marginTop: 12 }}>
            <PrimaryButton title="Propose a time for next week" onPress={() => router.push({ pathname: '/cluster/[clusterId]/meetups/new', params: { clusterId } })} />
          </View>
        </Card>
      </MeetupsFrame>
    )
  }

  if (row.status === 'confirmed' || row.status === 'starting' || row.status === 'active') {
    // propose stays hidden here: create_meetup rejects with meetup_active
    // until expire_meetups completes this row, then the propose card appears.
    // Stay on the live card while a call may still be up: a live cluster
    // call (other screen/device) that members can still rejoin. Past the end
    // with no live call, read as finished even inside the start-based join
    // window, so Join never lingers after the meetup ended. While the call
    // query is still loading, hold the live card so a live call never
    // flashes as ended.
    if (hasEnded(row.ends_at) && !callLive && !activeCall.isPending) {
      return (
        <MeetupsFrame clusterId={clusterId} pull={pull}>
          <Card>
            <View style={{ alignItems: 'center' }}>
              <CalendarDotsIcon size={30} color={t.primary} />
            </View>
            {detail.checked_in_count > 0 ? (
              <>
                <Text style={{ marginTop: 10, fontSize: 18, lineHeight: 26, fontWeight: '600', color: t.onSurface, textAlign: 'center' }}>You met this week</Text>
                <Text style={{ marginTop: 4, fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant, textAlign: 'center' }}>
                  {pluralize(detail.checked_in_count, 'member', 'members')} joined your Cluster Meetup.
                </Text>
                <Text style={{ marginTop: 4, fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant, textAlign: 'center' }}>
                  This meetup has ended.
                </Text>
              </>
            ) : (
              <Text style={{ marginTop: 10, fontSize: 18, lineHeight: 26, fontWeight: '600', color: t.onSurface, textAlign: 'center' }}>This meetup has ended</Text>
            )}
          </Card>
        </MeetupsFrame>
      )
    }
    const joiningCount =
      detail.going_user_ids !== undefined && detail.going_user_ids !== null
        ? Math.max(detail.going_count, detail.checked_in_count)
        : detail.votes_cast
    const iAmIn = detail.my_rsvp === 'going'
    const memberById = new Map(members.map((m) => [m.id, m]))
    // Avatars follow the live going list (same data as the count). Pre-0183
    // backends omit going_user_ids, so fall back to confirmed-slot voters.
    const joiningIds =
      detail.going_user_ids !== undefined && detail.going_user_ids !== null
        ? detail.going_user_ids
        : (row.confirmed_slot_id ? detail.voters.filter((v) => v.slot_id === row.confirmed_slot_id) : []).map(
            (v) => v.user_id,
          )
    const joiningMembers = joiningIds
      .map((id) => memberById.get(id))
      .filter((m): m is (typeof members)[number] => m !== undefined)
    const shownJoining = joiningMembers.slice(0, 5)
    const joiningOverflow = Math.max(0, joiningCount - shownJoining.length)

    async function handleConfirmJoinRsvp() {
      setError(null)
      try {
        await mutateWithRetry(() => rsvp.mutateAsync('going'))
        successHaptic()
        setJoinOpen(false)
      } catch (e) {
        errorHaptic()
        setJoinOpen(false)
        setError(toErrorMessage(e, 'Could not update your RSVP. Try again.'))
      }
    }

    async function handleConfirmDecline() {
      setError(null)
      try {
        await mutateWithRetry(() => rsvp.mutateAsync('declined'))
        successHaptic()
        setDeclineOpen(false)
      } catch (e) {
        errorHaptic()
        setDeclineOpen(false)
        setError(toErrorMessage(e, 'Could not update your RSVP. Try again.'))
      }
    }

    return (
      <MeetupsFrame clusterId={clusterId} pull={pull}>
        <Card>
          <View style={{ alignItems: 'center' }}>
            <CalendarDotsIcon size={30} color={t.primary} />
          </View>
          <Text style={{ marginTop: 10, fontSize: 18, lineHeight: 24, fontWeight: '600', color: t.onSurface, textAlign: 'center' }}>Your cluster meetup is set</Text>
          <Text style={{ marginTop: 6, fontSize: 22, lineHeight: 30, fontWeight: '700', color: t.onSurface, textAlign: 'center' }}>
            {row.starts_at ? formatSlotLabel(row.starts_at) : ''}
          </Text>
          <ZoneNote note={row.starts_at ? phoneZoneNote([row.starts_at], myZone) : null} center />
          {shownJoining.length > 0 ? (
            <View
              style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}
              accessibilityRole="image"
              accessibilityLabel={pluralize(joiningCount, 'member joining', 'members joining')}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                {shownJoining.map((m, i) => (
                  <View
                    key={m.id}
                    style={{
                      marginLeft: i === 0 ? 0 : -8,
                      borderWidth: 2,
                      borderColor: t.surfaceRaised,
                      borderRadius: 16,
                    }}
                  >
                    <Avatar name={m.display_name ?? ''} src={m.avatar_url} thumbSrc={m.avatar_thumb_url ?? m.avatar_url} size={28} />
                  </View>
                ))}
                {joiningOverflow > 0 ? (
                  <View
                    style={{
                      marginLeft: -8,
                      width: 28,
                      height: 28,
                      borderRadius: 14,
                      backgroundColor: t.surfaceContainer,
                      borderWidth: 2,
                      borderColor: t.surfaceRaised,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: '600', color: t.onSurfaceVariant }}>
                      +{joiningOverflow}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}
          <Text style={{ marginTop: 3, fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant, textAlign: 'center' }}>
            {pluralize(joiningCount, 'member joining', 'members joining')}
          </Text>
          {live ? (
            <View style={{ marginTop: 3, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <ClockIcon size={16} color={t.onSurfaceVariant} />
              <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
                <Text style={{ fontWeight: '600', color: t.primary }}>Live now</Text>
                {row.ends_at ? ` - ends ${new Date(row.ends_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : ''}
              </Text>
            </View>
          ) : callLive && hasStarted(row.starts_at) ? (
            <View style={{ marginTop: 3, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <ClockIcon size={16} color={t.onSurfaceVariant} />
              <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
                <Text style={{ fontWeight: '600', color: t.primary }}>Live now</Text>
                {' - call still live'}
              </Text>
            </View>
          ) : row.starts_at && !hasStarted(row.starts_at) ? (
            <View style={{ marginTop: 3, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <ClockIcon size={16} color={t.onSurfaceVariant} />
              <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
                Starts in <CountdownTimer deadline={row.starts_at} />
              </Text>
            </View>
          ) : null}
          <ErrorText message={error} />
          {iAmIn && joinable ? (
            <View style={{ marginTop: 10 }}>
              <PrimaryButton title="Join Meetup" loading={joining} onPress={() => void handleJoin()} />
            </View>
          ) : null}
          {iAmIn && !hasStarted(row.starts_at) && !joinable ? (
            <Text style={{ marginTop: 4, fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant, textAlign: 'center' }}>
              Join opens {MEETUP_JOIN_LEAD_MS / 60000} minutes before. We’ll remind you.
            </Text>
          ) : null}
          {!iAmIn ? (
            hasVoted ? (
              <View style={{ marginTop: 10 }}>
                <PrimaryButton title="Count me in" loading={rsvp.isPending} onPress={() => setJoinOpen(true)} />
              </View>
            ) : (
              <View style={{ marginTop: 10, gap: 8 }}>
                <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant, textAlign: 'center' }}>
                  {"Didn't vote? You can still join us."}
                </Text>
                <PrimaryButton title="Count me in" loading={rsvp.isPending} onPress={() => setJoinOpen(true)} />
              </View>
            )
          ) : hasStarted(row.starts_at) ? null : (
            <View style={{ marginTop: 8, alignItems: 'center' }}>
              <Pressable
                accessibilityRole="button"
                disabled={rsvp.isPending}
                hitSlop={8}
                onPress={() => setDeclineOpen(true)}
                style={{ minHeight: 48, justifyContent: 'center', opacity: rsvp.isPending ? 0.5 : 1 }}
              >
                <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.primary, textAlign: 'center', textDecorationLine: 'underline' }}>
                  I can’t make it
                </Text>
              </Pressable>
            </View>
          )}
          <ConfirmDialog
            open={declineOpen}
            onClose={() => { if (!rsvp.isPending) setDeclineOpen(false) }}
            title="Can’t make it?"
            body="You’ll be removed from the meetup. The meetup time won’t change."
            confirmTitle="I can’t make it"
            loading={rsvp.isPending}
            tone="error"
            cancelTitle="Keep me in"
            onConfirm={() => void handleConfirmDecline()}
          />
          <ConfirmSheet
            open={joinOpen}
            onClose={() => { if (!rsvp.isPending) setJoinOpen(false) }}
            title="Count me in?"
            body="You’ll be added to the meetup. We’ll remind you before it starts."
            confirmTitle="Count me in"
            loading={rsvp.isPending}
            onConfirm={() => void handleConfirmJoinRsvp()}
          />
        </Card>
      </MeetupsFrame>
    )
  }

  return (
    <MeetupsFrame
      clusterId={clusterId}
      pull={pull}
      footer={
        pickedSlot ? (
          <View>
            <ErrorText message={voteError} />
            <PrimaryButton
              title={`${detail.my_slot_id ? 'Change vote to' : 'Vote for'} ${formatSlotShortLabel(pickedSlot.starts_at)}`}
              loading={voting}
              onPress={() => void handleVote(pickedSlot.id)}
            />
          </View>
        ) : undefined
      }
    >
      <View style={{ marginBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>Pick a time</Text>
        {row.voting_closes_at ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <ClockIcon size={14} color={t.onSurfaceVariant} />
            <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
              <CountdownTimer deadline={row.voting_closes_at} /> left
            </Text>
          </View>
        ) : null}
      </View>
      <ZoneNote note={phoneZoneNote(detail.slots.map((s) => s.starts_at), myZone)} />
      <ErrorText message={error} />
      <MeetupBallot
        state={{ ...detail, quorum: detail.quorum ?? MEETUP_QUORUM }}
        members={members}
        selfId={userId}
        picked={pickedSlot?.id ?? null}
        disabled={voting}
        onPick={(slotId) => {
          setVoteError(null)
          setPicked(slotId)
        }}
      />
      {isCreator && !pickedSlot ? <CancelRow clusterId={clusterId} meetupId={row.id} onError={setError} /> : null}
    </MeetupsFrame>
  )
}

function ZoneNote({ note, center = false }: { note: string | null; center?: boolean }) {
  const t = useTheme()
  if (!note) return null
  return (
    <Text style={{ marginBottom: center ? 0 : 12, fontSize: 12, lineHeight: 16, color: t.onSurfaceVariant, textAlign: center ? 'center' : 'left' }}>
      {note}
    </Text>
  )
}

function CancelRow({ clusterId, meetupId, onError }: { clusterId: string; meetupId: string; onError: (m: string | null) => void }) {
  const t = useTheme()
  const scheme = useResolvedScheme()
  const cancel = useCancelMeetup(clusterId, meetupId)
  const [confirming, setConfirming] = useState(false)
  if (!confirming) {
    return (
      <View style={{ marginTop: 16 }}>
        <Pressable
          onPress={() => setConfirming(true)}
          accessibilityRole="button"
          accessibilityLabel="Withdraw proposal"
          style={({ pressed }) => ({
            minHeight: 48,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            // The light tonal fills look muddy on the cream page.
            backgroundColor: scheme === 'light' ? t.surfaceRaised : t.surfaceHighest,
            borderRadius: radii.pill,
            paddingHorizontal: 20,
            paddingVertical: 12,
            opacity: pressed ? 0.6 : 1,
            ...shadowShape,
            shadowColor: t.shadowColor,
          })}
        >
          <TrashIcon size={20} color={t.onSurface} />
          <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>
            Withdraw proposal
          </Text>
        </Pressable>
      </View>
    )
  }
  return (
    <ConfirmDialog
      open={confirming}
      onClose={() => { if (!cancel.isPending) setConfirming(false) }}
      title="Withdraw proposal?"
      body="This removes your proposal before anyone else confirms it."
      confirmTitle="Withdraw proposal"
      confirmLoadingTitle="Withdrawing…"
      loading={cancel.isPending}
      tone="error"
      cancelTitle="Keep proposal"
      onConfirm={() =>
        void mutateWithRetry(() => cancel.mutateAsync())
          .then(() => {
            successHaptic()
            setConfirming(false)
          })
          .catch((e: unknown) => {
            errorHaptic()
            onError(toErrorMessage(e, 'Could not withdraw the proposal'))
          })
      }
    />
  )
}

