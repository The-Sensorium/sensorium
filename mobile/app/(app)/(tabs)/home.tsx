import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Link, router, type Href } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowRightIcon, CheckIcon, ConfettiIcon, EnvelopeOpenIcon, MoonIcon, SunIcon } from 'phosphor-react-native'
import { useAuth } from '../../../src/auth-context'
import { useProfile } from '../../../src/lib/use-profile'
import { usePullToRefresh } from '../../../src/lib/use-pull-to-refresh'
import {
  useClusterMembers,
  useMyClusters,
  useLatestClusterFormed,
  useMyQueueStatus,
  type MatchingStatus,
} from '../../../src/features/matching'
import { useCluster } from '../../../src/features/introductions'
import {
  useMyPendingInvitations,
  useAcceptInvitation,
  useDeclineInvitation,
} from '../../../src/features/votes'
import { toErrorMessage } from '../../../src/lib/error'
import {
  getStartedStepStates,
  homeListError,
  isProfileMissingError,
  isProfileSetUp,
  resolveOnboardingState,
  shouldShowFresh,
} from '../../../src/lib/home-gating'
import { modeInfo, type MatchingMode } from '../../../src/lib/modes'
import { CLUSTER_SIZE } from '../../../src/lib/constants'
import { isModeAvailable, waitingQueues } from '../../../src/lib/mode-availability'
import { radii } from '../../../src/lib/theme-tokens'
import { useResolvedScheme } from '../../../src/lib/theme-choice'
import { STATUS_PALETTE } from '../../../src/lib/status-palette'
import { useTheme } from '../../../src/lib/use-theme'
import { Card, LoadingView, PrimaryButton, Screen } from '../../../src/components/ui'
import { Modal } from '../../../src/components/Modal'
import { PushPermissionPrompt } from '../../../src/components/PushPermissionPrompt'
import { ClusterCard } from '../../../src/components/ClusterCard'
import { useUnreadChatCounts } from '../../../src/features/notifications'

function daypart(): { label: string; Icon: typeof SunIcon } {
  const hour = new Date().getHours()
  if (hour >= 5 && hour < 12) return { label: 'Good morning', Icon: SunIcon }
  if (hour >= 12 && hour < 17) return { label: 'Good afternoon', Icon: SunIcon }
  // Overnight stays "Good evening": "Good night" is a farewell, not a greeting.
  return { label: 'Good evening', Icon: MoonIcon }
}

type GetStartedStepKey = 'profile' | 'local' | 'queue'

const ALL_GET_STARTED_STEPS: { key: GetStartedStepKey; to: Href; title: string; desc: string; mode?: MatchingMode }[] = [
  {
    key: 'profile',
    to: '/settings/profile',
    title: 'Set up your profile',
    desc: 'Add a photo, bio and status so your cluster knows who you are.',
  },
  {
    key: 'local',
    to: { pathname: '/mode/[modeId]', params: { modeId: 'local' } },
    title: 'Set your local area',
    desc: 'Pick a radius and you’ll be matched with people nearby.',
    mode: 'local',
  },
  {
    key: 'queue',
    to: '/clusters',
    title: 'Join a queue',
    desc: 'Choose a matching mode. Clusters form when 8 people match.',
  },
]

const GET_STARTED_STEPS = ALL_GET_STARTED_STEPS.filter((s) => !s.mode || isModeAvailable(s.mode))

export default function HomeScreen() {
  const t = useTheme()
  const scheme = useResolvedScheme()
  const amber = STATUS_PALETTE.amber[scheme]
  const auth = useAuth()
  const profile = useProfile()
  const clusters = useMyClusters()
  const formed = useLatestClusterFormed()
  const queueStatus = useMyQueueStatus()
  const queues = waitingQueues(queueStatus.data)
  const formedMembers = useClusterMembers(
    formed.data?.cluster_id ?? null,
    formed.data?.cluster_id != null,
  )
  const formedCluster = useCluster(
    formed.data?.cluster_id ?? null,
    formed.data?.cluster_id != null,
  )
  const formedCount = formedMembers.data?.length
  // Dynamic copy only for user-created activations; queue clusters keep the
  // established copy even if membership later dips below 8. While either the
  // roster or the cluster row is still loading (origin unknown), show a
  // neutral line instead of flashing the queue copy.
  const formedCopy =
    formedCluster.data?.origin === 'queue'
      ? 'Eight of you were matched. Jump in and say hello.'
      : formedCount == null
        ? 'Your cluster is active. Jump in and say hello.'
        : formedCount >= 8
          ? 'Eight of you were matched. Jump in and say hello.'
          : `${formedCount} of you are in. Jump in and say hello.`
  const invitations = useMyPendingInvitations()
  const acceptInvite = useAcceptInvitation()
  const declineInvite = useDeclineInvitation()
  const [confirmDeclineId, setConfirmDeclineId] = useState<string | null>(null)
  const confirmDecline = (invitations.data ?? []).find((i) => i.id === confirmDeclineId) ?? null
  const queryClient = useQueryClient()
  const clusterIds = useMemo(() => (clusters.data ?? []).map((c) => c.cluster.id), [clusters.data])
  const unread = useUnreadChatCounts(clusterIds.length > 0)
  const unreadByCluster = unread.data ?? new Map<string, number>()
  const pull = usePullToRefresh([
    () => clusters.refetch(),
    () => invitations.refetch(),
    () => formed.refetch(),
    () => queueStatus.refetch(),
    () => unread.refetch(),
    () => queryClient.refetchQueries({ queryKey: ['notification-prefs'] }),
    () => queryClient.refetchQueries({ queryKey: ['cluster-members'] }),
  ])

  // Fail closed like the web RequireMemberShell guard: a transient profile
  // fetch error must not look like "not onboarded" (see home-gating tests).
  // Gate on isPending so retry backoff and offline pauses keep the spinner
  // instead of routing to onboarding on slow connections.
  const profileMissing = !profile.data && isProfileMissingError(profile.error)
  const onboardingState = resolveOnboardingState({
    isPending: profile.isPending,
    isError: profile.isError,
    profileMissing,
    onboardingCompletedAt: profile.data?.onboarding_completed_at,
  })

  useEffect(() => {
    if (auth.state === 'signedIn' && onboardingState === 'incomplete') {
      router.replace('/(onboarding)')
    }
  }, [auth.state, onboardingState])

  // Log the underlying failure (code + message) so a sticky list error can
  // be diagnosed instead of guessed at. Console output lands in logcat.
  useEffect(() => {
    if (clusters.error) console.warn('Home lists: clusters failed', clusters.error)
    if (invitations.error) console.warn('Home lists: invitations failed', invitations.error)
    if (formed.error) console.warn('Home lists: formed failed', formed.error)
  }, [clusters.error, invitations.error, formed.error])

  if (profile.isPending || onboardingState === 'incomplete') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: t.background, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </SafeAreaView>
    )
  }

  if (onboardingState === 'error') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: t.background, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ padding: 24, width: '100%', maxWidth: 400 }}>
          <Card>
            <Text style={{ fontSize: 18, fontWeight: '600', color: t.onSurface, textAlign: 'center' }}>
              Couldn’t load your profile
            </Text>
            <Text style={{ marginTop: 8, fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant, textAlign: 'center' }}>
              Something went wrong while checking your account. Please try again.
            </Text>
            <View style={{ marginTop: 16 }}>
              <PrimaryButton title="Try Again" onPress={() => void profile.refetch()} />
            </View>
          </Card>
        </View>
      </SafeAreaView>
    )
  }

  const firstName = profile.data?.display_name?.split(' ')[0]
  const stepStates = getStartedStepStates(
    GET_STARTED_STEPS.map((step) =>
      step.key === 'profile'
        ? isProfileSetUp(profile.data)
        : step.key === 'local'
          ? !!profile.data?.local_area
          : queues.length > 0,
    ),
  )
  const { label: daypartLabel, Icon: DaypartIcon } = daypart()
  const inviteError =
    toErrorMessage(acceptInvite.error, '') || toErrorMessage(declineInvite.error, '') || null
  // Gate list freshness on isPending so retry backoff and offline pauses keep
  // skeletons instead of flashing the get-started steps at existing users.
  // A failed queue status only hides the queue list; it is not a list error.
  const loading =
    clusters.isPending ||
    invitations.isPending ||
    formed.isPending ||
    (queueStatus.isPending && !queueStatus.isError)
  const hasClusters = (clusters.data?.length ?? 0) > 0
  const hasInvites = (invitations.data?.length ?? 0) > 0
  // Never mistake a list fetch error for a fresh account: errors show the
  // listError card above, not the get-started steps below.
  const listFailed = clusters.isError || invitations.isError || formed.isError
  const isFresh = shouldShowFresh({
    loading,
    listFailed,
    hasClusters,
    hasInvites,
    hasFormed: formed.data != null,
    hasQueues: queues.length > 0,
    stepsDone: stepStates.every((state) => state === 'done'),
  })
  const listError = homeListError({
    clustersError: clusters.isError,
    invitationsError: invitations.isError,
    formedError: formed.isError,
  })
  // One error surface for the whole screen: the specific list copy when a
  // list failed, otherwise the generic swipe failure. Either way the same
  // Try again recovery runs the swipe refresh. Note pull.error only reflects
  // the direct-refetch tasks: refetchQueries tasks resolve void, so a
  // background-poll failure there stays silent until its query errors.
  const refreshError = listError ? `${listError} Please try again.` : pull.error

  return (
    <Screen onRefresh={pull.onRefresh} refreshing={pull.refreshing}>
      <Text style={{ fontSize: 24, lineHeight: 30, letterSpacing: -0.2, fontWeight: '600', color: t.onSurface }} accessibilityRole="header">
        {firstName ? `Welcome, ${firstName}` : 'Home'}
      </Text>
      <View style={{ marginTop: 4, marginBottom: 24, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <DaypartIcon size={16} color={amber} weight="fill" />
        <Text style={{ fontSize: 17, lineHeight: 22, color: t.onSurfaceVariant }}>
          {daypartLabel}
        </Text>
      </View>
      {/* The single error card below reports refresh failures (and
      recovers them with Try again), so the swipe's own message stays out. */}
      <PushPermissionPrompt compact />
      {(invitations.data ?? []).map((inv) => (
        <Card key={inv.id}>
          <View style={{ marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  backgroundColor: t.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <EnvelopeOpenIcon size={20} color={t.onPrimary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 18, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>
                  You’re invited to join a cluster
                </Text>
                {inv.origin === 'created' ? (
                  <Text style={{ fontSize: 14, color: t.onSurfaceVariant }} numberOfLines={1}>
                    Cluster name:{' '}
                    <Text style={{ fontWeight: '600', color: t.onSurface }}>
                      {inv.cluster_name}
                    </Text>
                  </Text>
                ) : (
                  <Text style={{ fontSize: 14, color: t.onSurfaceVariant }}>
                    {inv.cluster_name} · {inv.mode_label}
                  </Text>
                )}
                {inv.origin === 'created' && inv.inviter_name ? (
                  <Text style={{ fontSize: 14, color: t.onSurfaceVariant }}>
                    Created by {inv.inviter_name}
                  </Text>
                ) : null}
              </View>
            </View>
            {inviteError ? (
              <Text style={{ marginTop: 12, fontSize: 14, color: t.error }}>{inviteError}</Text>
            ) : null}
            <View style={{ marginTop: 12, flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  title="Accept"
                  loading={acceptInvite.isPending}
                  onPress={() => void acceptInvite.mutateAsync(inv.id).catch(() => {})}
                />
              </View>
              <Pressable
                disabled={acceptInvite.isPending || declineInvite.isPending}
                onPress={() => {
                  // A decline is final for that cluster, so confirm first.
                  setConfirmDeclineId(inv.id)
                }}
                style={{
                  flex: 1,
                  borderWidth: 1,
                  borderColor: t.outlineVariant,
                  borderRadius: radii.pill,
                  paddingHorizontal: 20,
                  paddingVertical: 12,
                  minHeight: 48,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: acceptInvite.isPending || declineInvite.isPending ? 0.6 : 1,
                }}
              >
                <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>Decline</Text>
              </Pressable>
            </View>
            {inv.origin === 'created' ? (
              <Link
                href={{ pathname: '/invites/[invitationId]', params: { invitationId: inv.id } }}
                asChild
              >
                <Pressable
                  hitSlop={8}
                  style={{ marginTop: 8, paddingVertical: 8, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text style={{ fontSize: 13, fontWeight: '600', color: t.primary }}>
                    View invitation details
                  </Text>
                </Pressable>
              </Link>
            ) : null}
          </View>
        </Card>
      ))}

      {refreshError ? (
        <Card>
          <Text style={{ fontSize: 14, color: t.error }}>{refreshError}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Try loading your lists again"
            hitSlop={8}
            // Same refresh the swipe gesture uses, so both error sources
            // clear together.
            onPress={() => pull.onRefresh()}
            style={{ marginTop: 4, paddingVertical: 8, minHeight: 44, alignItems: 'flex-start', justifyContent: 'center' }}
          >
            <Text style={{ fontSize: 14, fontWeight: '600', color: t.primary }}>
              Try again
            </Text>
          </Pressable>
        </Card>
      ) : null}

      {formed.data ? (
        <Link href="/cluster-created" asChild>
          <Pressable
            style={{
              backgroundColor: t.surfaceCard,
              borderRadius: radii.xl,
              padding: 20,
              marginBottom: 16,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 16,
            }}
          >
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                backgroundColor: t.primary,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ConfettiIcon size={20} color={t.onPrimary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 18, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>
                Your cluster is ready
              </Text>
              <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
                {formedCopy}
              </Text>
            </View>
            <ArrowRightIcon size={20} color={t.primary} weight="bold" />
          </Pressable>
        </Link>
      ) : null}

      {loading ? (
        <LoadingView />
      ) : isFresh ? (
        <Card>
          <Text style={{ fontSize: 20, lineHeight: 28, fontWeight: '600', color: t.onSurface }}>
            Welcome to Sensorium
          </Text>
          <Text style={{ marginTop: 8, fontSize: 14, lineHeight: 22, color: t.onSurfaceVariant }}>
            You’ll be matched into clusters of 8 people. Here’s how to get started.
          </Text>
          <View style={{ marginTop: 12, gap: 8 }}>
            {GET_STARTED_STEPS.map((step, i) => {
              const state = stepStates[i]
              return (
                <Pressable
                  key={step.title}
                  onPress={() => router.push(step.to)}
                  accessibilityRole="button"
                  accessibilityLabel={`Step ${i + 1}, ${step.title}${state === 'done' ? ', done' : ''}`}
                  accessibilityHint={step.desc}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    backgroundColor: pressed ? t.surfaceHigh : t.surfaceContainer,
                    borderRadius: radii.md,
                    paddingVertical: 12,
                    paddingHorizontal: 16,
                  })}
                >
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      backgroundColor: state === 'next' ? t.primary : state === 'done' ? t.surfaceRaised : 'transparent',
                      borderWidth: state === 'upcoming' ? 1.5 : 0,
                      borderColor: t.primary,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {state === 'done' ? (
                      <CheckIcon size={16} color={t.primary} weight="bold" />
                    ) : (
                      <Text style={{ fontSize: 14, fontWeight: '700', color: state === 'next' ? t.onPrimary : t.primary }}>
                        {i + 1}
                      </Text>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: state === 'done' ? '400' : '600',
                        color: state === 'done' ? t.onSurfaceVariant : t.onSurface,
                      }}
                    >
                      {step.title}
                    </Text>
                    {state === 'done' ? null : (
                      <Text style={{ marginTop: 2, fontSize: 12, lineHeight: 18, color: t.onSurfaceVariant }}>
                        {step.desc}
                      </Text>
                    )}
                  </View>
                  {state === 'done' ? (
                    <Text style={{ fontSize: 12, fontWeight: '600', color: t.onSurfaceVariant }}>Done</Text>
                  ) : (
                    <ArrowRightIcon size={16} color={t.primary} weight="bold" />
                  )}
                </Pressable>
              )
            })}
          </View>
        </Card>
      ) : (
        hasClusters && (
          <View>
            <View
              style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}
            >
              <Text style={{ fontSize: 20, lineHeight: 28, fontWeight: '600', color: t.onSurface }}>
                Your clusters
              </Text>
              <Link href="/clusters" asChild>
                <Pressable hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, padding: 12, minHeight: 44 }}>
                  <Text style={{ fontSize: 14, fontWeight: '600', color: t.primary }}>
                    View all clusters
                  </Text>
                  <ArrowRightIcon size={16} color={t.primary} weight="bold" />
                </Pressable>
              </Link>
            </View>
            {(clusters.data ?? []).map((item) => (
              <ClusterCard
                key={item.cluster.id}
                item={item}
                unreadCount={unreadByCluster.get(item.cluster.id) ?? 0}
              />
            ))}
          </View>
        )
      )}
      {!loading && queues.length > 0 ? <InQueue queues={queues} /> : null}
      <Modal
        open={confirmDecline !== null}
        onClose={() => setConfirmDeclineId(null)}
        title="Decline invitation?"
      >
        <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
          {confirmDecline
            ? `You won’t be invited to ${confirmDecline.cluster_name} again. You can still be invited to other clusters.`
            : null}
        </Text>
        {declineInvite.error ? (
          <Text
            accessibilityRole="alert"
            style={{ marginTop: 12, fontSize: 14, lineHeight: 20, color: t.error }}
          >
            {toErrorMessage(declineInvite.error, 'Could not decline the invitation. Please try again.')}
          </Text>
        ) : null}
        <View style={{ marginTop: 20, flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Pressable
              onPress={() => setConfirmDeclineId(null)}
              accessibilityRole="button"
              style={{
                borderWidth: 1,
                borderColor: t.outlineVariant,
                borderRadius: radii.pill,
                paddingHorizontal: 20,
                paddingVertical: 12,
                minHeight: 48,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>
                Keep invitation
              </Text>
            </Pressable>
          </View>
          <View style={{ flex: 1 }}>
            <PrimaryButton
              title="Decline"
              loadingTitle="Declining…"
              loading={declineInvite.isPending}
              onPress={() => {
                if (!confirmDecline) return
                void declineInvite
                  .mutateAsync(confirmDecline.id)
                  .then(() => setConfirmDeclineId(null))
                  .catch(() => {
                    // Surfaced via declineInvite.error inside the dialog; stay open to retry.
                  })
              }}
            />
          </View>
        </View>
      </Modal>
    </Screen>
  )
}

function InQueue({ queues }: { queues: MatchingStatus[] }) {
  const t = useTheme()
  return (
    <View style={{ marginTop: 8 }}>
      <Text
        accessibilityRole="header"
        style={{ fontSize: 20, lineHeight: 28, fontWeight: '600', color: t.onSurface, marginBottom: 12 }}
      >
        In queue
      </Text>
      {queues.map((q) => {
        const { label, icon: Icon } = modeInfo(q.mode)
        const waiting = Math.min(q.waiting, CLUSTER_SIZE)
        return (
          <Link key={q.mode} href={{ pathname: '/mode/[modeId]', params: { modeId: q.mode } }} asChild>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${label}, ${waiting} of ${CLUSTER_SIZE} in queue`}
              style={{ backgroundColor: t.surfaceCard, borderRadius: radii.xl, padding: 16, marginBottom: 16 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Icon size={20} color={t.primary} />
                <Text style={{ flex: 1, fontSize: 15, lineHeight: 20, fontWeight: '600', color: t.onSurface }} numberOfLines={1}>
                  {label}
                </Text>
                <ArrowRightIcon size={16} color={t.primary} weight="bold" />
              </View>
              <View
                style={{ marginTop: 16, height: 6, borderRadius: radii.pill, overflow: 'hidden', backgroundColor: t.surfaceRaised }}
              >
                <View
                  style={{ height: '100%', width: `${(waiting / CLUSTER_SIZE) * 100}%`, borderRadius: radii.pill, backgroundColor: t.primary }}
                />
              </View>
              <Text style={{ marginTop: 8, fontSize: 12, fontWeight: '600', color: t.onSurfaceVariant }}>
                {waiting} of {CLUSTER_SIZE} in queue
              </Text>
            </Pressable>
          </Link>
        )
      })}
    </View>
  )
}
