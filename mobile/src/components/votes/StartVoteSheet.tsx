import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { useAuth } from '../../auth-context'
import { useClusterMembers } from '../../features/matching'
import { useStartNameVote, useStartReplaceVote } from '../../features/votes'
import { errorHaptic, successHaptic } from '../../lib/haptics'
import { radii } from '../../lib/theme-tokens'
import { useTheme } from '../../lib/use-theme'
import { voteErrorMessage } from '../../lib/vote-error'
import { Avatar } from '../Avatar'
import { FormSheet, SheetFooter } from '../FormSheet'
import { LoadingView, PrimaryButton } from '../ui'

/** Same limit the server applies to a suggested cluster name. */
const NAME_LIMIT = 50

type SheetProps = { clusterId: string; onClose: () => void }

/** Runs a start-vote request and closes the sheet once the vote exists. The
 * close waits for focus: the sheet can be dismissed mid-request, and a call can
 * open over it, and going back then would close the wrong screen. A failure
 * after the sheet is gone is shown in an alert instead. */
function useStartVote(onClose: () => void) {
  const [error, setError] = useState<string | null>(null)
  const [started, setStarted] = useState(false)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  useFocusEffect(
    useCallback(() => {
      if (started) onClose()
    }, [started, onClose]),
  )
  async function start(request: () => Promise<unknown>) {
    setError(null)
    try {
      await request()
      successHaptic()
      setStarted(true)
    } catch (e) {
      errorHaptic()
      const message = voteErrorMessage(e, 'start the vote')
      if (mounted.current) setError(message)
      else Alert.alert('Vote not started', message)
    }
  }
  return { error, start, started }
}

function SheetError({ message }: { message: string | null }) {
  const t = useTheme()
  if (!message) return null
  return (
    <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ fontSize: 14, lineHeight: 20, color: t.error }}>
      {message}
    </Text>
  )
}

export function ReplaceMemberSheet({ clusterId, onClose }: SheetProps) {
  const t = useTheme()
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const members = useClusterMembers(clusterId)
  const replace = useStartReplaceVote(clusterId)
  const { error, start, started } = useStartVote(onClose)
  const pending = replace.isPending || started
  const [targetId, setTargetId] = useState<string | null>(null)
  const others = (members.data ?? []).filter((m) => m.id !== userId)
  const target = others.find((m) => m.id === targetId) ?? null

  return (
    <FormSheet title="Replace a member" onClose={onClose}>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12 }}>
        <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
          Pick who you’d like to put up for a community vote. If it passes, they leave the cluster and a replacement search starts.
        </Text>
        {members.isPending ? (
          <LoadingView label="Loading members…" />
        ) : others.length === 0 ? (
          <Text style={{ marginTop: 16, fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
            {members.isError ? 'Couldn’t load the members. Close this and try again.' : 'There’s no one else in this cluster yet.'}
          </Text>
        ) : (
          <View accessibilityRole="radiogroup" style={{ marginTop: 16, gap: 8 }}>
            {others.map((m) => {
              const active = targetId === m.id
              return (
                <Pressable
                  key={m.id}
                  onPress={() => setTargetId(m.id)}
                  disabled={pending}
                  accessibilityRole="radio"
                  accessibilityLabel={m.display_name}
                  accessibilityState={{ checked: active, disabled: pending }}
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
          </View>
        )}
      </ScrollView>
      <SheetFooter>
        <SheetError message={error} />
        <PrimaryButton
          title="Start replacement vote"
          loadingTitle="Starting…"
          loading={pending}
          disabled={!target}
          tone="error"
          onPress={() => {
            if (target) void start(() => replace.mutateAsync(target.id))
          }}
        />
      </SheetFooter>
    </FormSheet>
  )
}

export function RenameClusterSheet({ clusterId, onClose }: SheetProps) {
  const t = useTheme()
  const rename = useStartNameVote(clusterId)
  const { error, start, started } = useStartVote(onClose)
  const pending = rename.isPending || started
  const [name, setName] = useState('')
  const trimmed = name.trim()

  return (
    <FormSheet title="Suggest a cluster name" onClose={onClose}>
      <ScrollView
        style={{ flexShrink: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 4 }}
      >
        <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
          Propose a new name for this cluster. Passing renames it for everyone.
        </Text>
      </ScrollView>
      <SheetFooter divider={false}>
        <View>
          <TextInput
            value={name}
            onChangeText={setName}
            maxLength={NAME_LIMIT}
            editable={!pending}
            accessibilityLabel="New cluster name"
            placeholder="New cluster name"
            placeholderTextColor={t.onSurfaceVariant}
            style={{
              backgroundColor: t.surfaceContainer,
              borderWidth: 1,
              borderColor: t.outlineVariant,
              borderRadius: radii.md,
              paddingHorizontal: 14,
              minHeight: 48,
              fontSize: 16,
              color: t.onSurface,
            }}
          />
          <Text style={{ marginTop: 4, fontSize: 12, textAlign: 'right', color: t.onSurfaceVariant }}>
            {name.length}/{NAME_LIMIT}
          </Text>
        </View>
        <SheetError message={error} />
        <PrimaryButton
          title="Start name vote"
          loadingTitle="Starting…"
          loading={pending}
          disabled={!trimmed}
          onPress={() => void start(() => rename.mutateAsync(trimmed))}
        />
      </SheetFooter>
    </FormSheet>
  )
}
