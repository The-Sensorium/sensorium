import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Link } from 'expo-router'
import { EnvelopeOpenIcon } from 'phosphor-react-native'
import { Modal } from './Modal'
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
        {accept.error ? (
          <Text accessibilityRole="alert" style={{ marginTop: 12, fontSize: 14, lineHeight: 20, color: t.error }}>
            {invitationErrorMessage(accept.error, 'accept')}
          </Text>
        ) : null}
        <View style={{ marginTop: 12, flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <PrimaryButton
              title="Accept"
              loadingTitle="Accepting…"
              loading={accepting}
              disabled={declining}
              onPress={() => accept.mutate(inv.id)}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => {
              // A decline is final for that cluster, so confirm first.
              decline.reset()
              setConfirmingDecline(true)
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
              opacity: busy ? 0.6 : 1,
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
      <Modal open={confirmingDecline} onClose={() => setConfirmingDecline(false)} title="Decline invitation?">
        <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
          You won’t be invited to {inv.cluster_name} again. You can still be invited to other clusters.
        </Text>
        {decline.error ? (
          <Text accessibilityRole="alert" style={{ marginTop: 12, fontSize: 14, lineHeight: 20, color: t.error }}>
            {invitationErrorMessage(decline.error, 'decline')}
          </Text>
        ) : null}
        <View style={{ marginTop: 20, flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Pressable
              onPress={() => setConfirmingDecline(false)}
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
              loading={declining}
              onPress={() => decline.mutate(inv.id, { onSuccess: () => setConfirmingDecline(false) })}
            />
          </View>
        </View>
      </Modal>
    </Card>
  )
}
