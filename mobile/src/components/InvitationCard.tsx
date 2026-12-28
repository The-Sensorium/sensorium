import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Link } from 'expo-router'
import { CaretRightIcon, ClockIcon, UsersIcon } from 'phosphor-react-native'
import { Avatar } from './Avatar'
import { ConfirmDialog } from './ConfirmDialog'
import { CountdownTimer } from './CountdownTimer'
import { Card, PrimaryButton } from './ui'
import { useAcceptInvitation, useDeclineInvitation, useMyPendingInvitations } from '../features/votes'
import { invitationErrorMessage } from '../lib/invitation-error'
import { radii } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'

type Invitation = NonNullable<ReturnType<typeof useMyPendingInvitations>['data']>[number]

/** One pending invitation. Each card owns its mutations, so progress and errors
 * stay on the invitation that was answered. */
export function InvitationCard({ invitation: inv }: { invitation: Invitation }) {
  const t = useTheme()
  const accept = useAcceptInvitation()
  const decline = useDeclineInvitation()
  const [confirmingDecline, setConfirmingDecline] = useState(false)
  // Success holds until the list drops this card, so it cannot be answered twice.
  const accepting = accept.isPending || accept.isSuccess
  const declining = decline.isPending || decline.isSuccess
  const busy = accepting || declining

  return (
    <Card>
      {inv.origin === 'created' ? (
        <Link href={{ pathname: '/invites/[invitationId]', params: { invitationId: inv.id } }} asChild>
          <Pressable accessibilityRole="button" accessibilityHint="Shows who’s in the cluster">
            <InvitationSummary invitation={inv} />
          </Pressable>
        </Link>
      ) : (
        <InvitationSummary invitation={inv} />
      )}
      {accept.error ? (
        <Text accessibilityRole="alert" style={{ marginTop: 12, fontSize: 14, lineHeight: 20, color: t.error }}>
          {invitationErrorMessage(accept.error, 'accept')}
        </Text>
      ) : null}
      <View style={{ marginTop: 16, flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={() => {
              // A decline is final for that cluster, so confirm first.
              decline.reset()
              setConfirmingDecline(true)
            }}
            style={{
              borderWidth: 1,
              borderColor: t.outlineVariant,
              borderRadius: radii.pill,
              paddingHorizontal: 20,
              paddingVertical: 11,
              minHeight: 48,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: busy ? 0.6 : 1,
            }}
          >
            <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>Decline</Text>
          </Pressable>
        </View>
        <View style={{ flex: 1 }}>
          <PrimaryButton
            title="Accept"
            loadingTitle="Accepting…"
            loading={accepting}
            disabled={declining}
            onPress={() => accept.mutate(inv.id)}
          />
        </View>
      </View>
      <DeclineInvitationDialog
        open={confirmingDecline}
        clusterName={inv.cluster_name}
        error={decline.error}
        loading={declining}
        onClose={() => setConfirmingDecline(false)}
        onConfirm={() => decline.mutate(inv.id, { onSuccess: () => setConfirmingDecline(false) })}
      />
    </Card>
  )
}

/** Who the invitation is from, how long it stays open, and the cluster. */
function InvitationSummary({ invitation: inv }: { invitation: Invitation }) {
  const t = useTheme()
  const created = inv.origin === 'created'
  const inviter = inv.inviter_name || 'A member'
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {created ? (
            <Avatar name={inviter} size={44} />
          ) : (
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: t.surfaceContainer,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <UsersIcon size={22} color={t.primary} />
            </View>
          )}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '600', color: t.onSurface }} numberOfLines={2}>
            {created ? inviter : inv.mode_label}
          </Text>
          <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
            {created ? 'invited you to join' : 'A spot opened up for you'}
          </Text>
        </View>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            alignSelf: 'flex-start',
            backgroundColor: t.surfaceContainer,
            borderRadius: radii.pill,
            paddingHorizontal: 10,
            paddingVertical: 6,
          }}
        >
          <ClockIcon size={14} color={t.onSurfaceVariant} />
          <Text style={{ fontSize: 12, lineHeight: 16, color: t.onSurfaceVariant }} maxFontSizeMultiplier={1.4}>
            <CountdownTimer deadline={inv.expires_at} compact />
          </Text>
        </View>
      </View>
      <View style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 20, lineHeight: 28, fontWeight: '600', color: t.onSurface }} numberOfLines={2}>
            {inv.cluster_name}
          </Text>
          {created ? (
            <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>See who’s in it</Text>
          ) : null}
        </View>
        {created ? <CaretRightIcon size={20} color={t.onSurfaceVariant} /> : null}
      </View>
    </View>
  )
}

/** The confirm step before declining, shared by the card and the details page. */
export function DeclineInvitationDialog({
  open,
  clusterName,
  error,
  loading,
  onClose,
  onConfirm,
}: {
  open: boolean
  clusterName: string
  error: unknown
  loading: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  return (
    <ConfirmDialog
      open={open}
      // The answer is on its way: closing now would hide whether it failed.
      onClose={() => {
        if (!loading) onClose()
      }}
      title="Decline invitation?"
      body={`You won’t be invited to ${clusterName} again. You can still be invited to other clusters.`}
      error={error ? invitationErrorMessage(error, 'decline') : null}
      confirmTitle="Decline"
      confirmLoadingTitle="Declining…"
      cancelTitle="Keep invitation"
      tone="error"
      loading={loading}
      onConfirm={onConfirm}
    />
  )
}
