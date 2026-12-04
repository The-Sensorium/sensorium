import { useState } from 'react'
import { ScrollView, Text, TextInput } from 'react-native'
import { router } from 'expo-router'
import { useDeleteAccount } from '../features/moderation'
import { errorHaptic, successHaptic } from '../lib/haptics'
import { radii } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'
import { FormSheet, SheetFooter } from './FormSheet'
import { PrimaryButton } from './ui'

/** Delete account confirmation as a FormSheet, rendered by the transparent
 * `settings/delete-account` route. Typing DELETE arms the button. */
export function DeleteAccountSheet({ onClose }: { onClose: () => void }) {
  const t = useTheme()
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const deleteAccount = useDeleteAccount()
  const armed = confirm.trim() === 'DELETE'

  async function handleDelete() {
    if (!armed) return
    setError(null)
    try {
      const { unregisterPushToken } = await import('../lib/push')
      await unregisterPushToken().catch(() => {})
      await deleteAccount.mutateAsync()
      const { teardownRealtime } = await import('../lib/supabase')
      await teardownRealtime()
      successHaptic()
      router.replace('/')
    } catch {
      errorHaptic()
      setError('Could not delete your account. Please try again.')
    }
  }

  return (
    <FormSheet title="Delete account?" onClose={onClose} closeDisabled={deleteAccount.isPending}>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 4 }}>
        <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
          This permanently deletes your profile, messages, signals and memberships. This cannot be undone.
        </Text>
      </ScrollView>
      <SheetFooter divider={false}>
        <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
          Type <Text style={{ fontWeight: '600', color: t.onSurface }}>DELETE</Text> to confirm.
        </Text>
        <TextInput
          value={confirm}
          onChangeText={setConfirm}
          accessibilityLabel="Type DELETE to confirm"
          placeholder="DELETE"
          placeholderTextColor={t.onSurfaceVariant}
          autoCapitalize="characters"
          autoCorrect={false}
          editable={!deleteAccount.isPending}
          style={{
            backgroundColor: t.surfaceContainer,
            borderWidth: 1,
            borderColor: t.outlineVariant,
            borderRadius: radii.md,
            paddingHorizontal: 14,
            minHeight: 48,
            fontSize: 14,
            color: t.onSurface,
          }}
        />
        {error ? (
          <Text accessibilityRole="alert" style={{ fontSize: 14, lineHeight: 20, color: t.error }}>
            {error}
          </Text>
        ) : null}
        <PrimaryButton
          title="Delete my account"
          loadingTitle="Deleting..."
          loading={deleteAccount.isPending}
          disabled={!armed}
          tone="error"
          onPress={() => void handleDelete()}
        />
      </SheetFooter>
    </FormSheet>
  )
}
