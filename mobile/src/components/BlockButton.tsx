import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Ban } from 'lucide-react-native'
import { useAuth } from '../auth-context'
import { useBlockUser, useIsBlocked, useUnblockUser } from '../features/moderation'
import { radii } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'
import { useClusterOnAccent } from '../lib/cluster-theme'
import { ConfirmSheet } from './ConfirmSheet'

export function BlockButton({ targetUserId, targetName, fill, menuItem, onDialogClose }: { targetUserId: string; targetName: string; fill?: boolean; menuItem?: boolean; onDialogClose?: () => void }) {
  const t = useTheme()
  const onAccent = useClusterOnAccent() ?? t.onPrimary
  const auth = useAuth()
  const selfId = auth.state === 'signedIn' ? auth.userId : null
  const blocked = useIsBlocked(targetUserId)
  const block = useBlockUser()
  const unblock = useUnblockUser()
  const pending = block.isPending || unblock.isPending
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [confirmKind, setConfirmKind] = useState<'block' | 'unblock' | null>(null)

  if (selfId !== null && targetUserId === selfId) return null

  const label = blocked ? 'Unblock' : 'Block'
  const error = block.error ?? unblock.error
  const dialogUnblock = (confirmKind ?? (blocked ? 'unblock' : 'block')) === 'unblock'
  const dialogTitle = dialogUnblock ? `Unblock ${targetName}?` : `Block ${targetName}?`
  const dialogLabel = dialogUnblock ? 'Unblock' : 'Block'

  function openConfirm() {
    setConfirmError(null)
    setConfirmKind(blocked ? 'unblock' : 'block')
    setConfirmOpen(true)
  }

  function closeConfirm() {
    setConfirmOpen(false)
    setConfirmError(null)
    setConfirmKind(null)
    onDialogClose?.()
  }

  async function handleConfirm() {
    setConfirmError(null)
    try {
      if (dialogUnblock) {
        await unblock.mutateAsync({ targetUserId })
      } else {
        await block.mutateAsync({ targetUserId, displayName: targetName })
      }
      closeConfirm()
    } catch {
      setConfirmError('Couldn’t update. Try again.')
    }
  }

  const confirmSheet = (
    <ConfirmSheet
      open={confirmOpen}
      onClose={() => { if (!pending) closeConfirm() }}
      title={dialogTitle}
      body={
        dialogUnblock
          ? `Unblocking ${targetName} shows each of you the other’s content again right away.`
          : `Blocking ${targetName} hides their messages, posts, comments, and signals from you, and yours from them, in every shared cluster. You stay in the same clusters. They are not told. You can unblock anytime.`
      }
      error={confirmError}
      confirmTitle={dialogLabel}
      confirmLoadingTitle="Saving…"
      confirmIcon={<Ban size={16} color={onAccent} strokeWidth={1.5} />}
      loading={pending}
      onConfirm={() => void handleConfirm()}
    />
  )

  if (menuItem) {
    return (
      <View>
        <Pressable
          disabled={pending}
          onPress={() => openConfirm()}
          accessibilityLabel={`${label} ${targetName}`}
          accessibilityRole="button"
          accessibilityState={{ disabled: pending }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingHorizontal: 12,
            paddingVertical: 12,
            minHeight: 52,
            opacity: pending ? 0.6 : 1,
          }}
        >
          <Ban size={18} color={t.onSurface} strokeWidth={1.5} />
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '600', color: t.onSurface }}>
            {label}
          </Text>
        </Pressable>
        {confirmSheet}
      </View>
    )
  }

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: fill ? 1 : 0 }}>
      <Pressable
        disabled={pending}
        onPress={() => openConfirm()}
        accessibilityLabel={`${label} ${targetName}`}
        accessibilityRole="button"
        accessibilityState={{ disabled: pending }}
        style={{
          flex: fill ? 1 : 0,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 6,
          borderWidth: 1,
          borderColor: t.outlineVariant,
          borderRadius: radii.pill,
          paddingHorizontal: 16,
          paddingVertical: 12,
          minHeight: fill ? 48 : 44,
          opacity: pending ? 0.6 : 1,
        }}
      >
        <Ban size={fill ? 16 : 14} color={t.onSurfaceVariant} strokeWidth={1.5} />
        <Text
          style={{
            fontSize: fill ? 16 : 14,
            lineHeight: fill ? 24 : 20,
            fontWeight: '600',
            color: t.onSurfaceVariant,
          }}
        >
          {label}
        </Text>
      </Pressable>
      {error ? (
        <Text style={{ fontSize: 12, color: t.error }}>Couldn’t update. Try again.</Text>
      ) : null}
      {confirmSheet}
    </View>
  )
}
