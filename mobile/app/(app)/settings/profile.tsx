import { useEffect, useRef, useState, type ComponentRef } from 'react'
import { ActivityIndicator, Alert, Pressable, Text, TextInput, View } from 'react-native'
import { ArrowLeftIcon, CheckIcon, ClockIcon, FloppyDiskIcon, ImageSquareIcon, UserIcon } from 'phosphor-react-native'
import { TrashIcon } from '../../../src/components/TrashIcon'
import { useProfile } from '../../../src/lib/use-profile'
import { toErrorMessage } from '../../../src/lib/error'
import { useUpdateProfile, type ProfilePatch } from '../../../src/features/cluster'
import { deleteAvatarObjects, uploadAvatar } from '../../../src/features/avatars'
import { validateAvatarAsset } from '../../../src/lib/upload-image'
import { pickAvatarFromLibrary, takeAvatarPhoto, type PickedAvatar } from '../../../src/lib/pick-avatar'
import { Avatar } from '../../../src/components/Avatar'
import { ConfirmDialog } from '../../../src/components/ConfirmDialog'
import { PronounField } from '../../../src/components/PronounField'
import { TimezonePicker } from '../../../src/components/TimezonePicker'
import { Field, PrimaryButton } from '../../../src/components/ui'
import { useClusterBack } from '../../../src/lib/use-cluster-back'
import { radii } from '../../../src/lib/theme-tokens'
import { useTheme } from '../../../src/lib/use-theme'
import { Card, Screen } from '../../../src/components/ui'

export default function EditProfileScreen() {
  const t = useTheme()
  const profile = useProfile()
  const [name, setName] = useState(profile.data?.display_name ?? '')
  const [bio, setBio] = useState(profile.data?.bio ?? '')
  const [pronouns, setPronouns] = useState(profile.data?.pronouns ?? '')
  const [status, setStatus] = useState(profile.data?.current_status ?? '')
  const [statusFocused, setStatusFocused] = useState(false)
  const [timezone, setTimezone] = useState(profile.data?.timezone ?? '')
  const [removeAvatarOpen, setRemoveAvatarOpen] = useState(false)
  const [avatarUploading, setAvatarUploading] = useState(false)
  const [avatarError, setAvatarError] = useState<string | null>(null)
  const [nameError, setNameError] = useState<string | null>(null)
  const nameInput = useRef<ComponentRef<typeof TextInput>>(null)
  const saveProfile = useUpdateProfile()
  const avatarUpdate = useUpdateProfile()
  const goBack = useClusterBack('/settings')

  // Profile loads async; pick up the saved zone once it arrives so saving
  // another field never wipes a value the user never touched.
  useEffect(() => {
    setTimezone(profile.data?.timezone ?? '')
  }, [profile.data?.timezone])

  async function uploadPicked(picked: PickedAvatar) {
    const invalid = validateAvatarAsset(picked.mime, picked.fileSize)
    if (invalid) {
      setAvatarError(invalid)
      return
    }
    setAvatarUploading(true)
    setAvatarError(null)
    let uploaded: { fullPath: string; thumbPath: string } | null = null
    const prevFull = profile.data?.avatar_url ?? null
    const prevThumb = profile.data?.avatar_thumb_url ?? null
    try {
      const userId = profile.data?.id
      if (!userId) throw new Error('Profile not loaded yet.')
      uploaded = await uploadAvatar(userId, picked.uri, picked.mime, picked.width, picked.height)
      await avatarUpdate.mutateAsync({ avatar_url: uploaded.fullPath, avatar_thumb_url: uploaded.thumbPath })
      await deleteAvatarObjects(prevFull, prevThumb).catch(() => {})
    } catch (err) {
      if (uploaded) {
        await deleteAvatarObjects(uploaded.fullPath, uploaded.thumbPath).catch(() => {})
      }
      setAvatarError(toErrorMessage(err, 'Couldn’t upload your photo.'))
    } finally {
      setAvatarUploading(false)
    }
  }

  function handleAvatar() {
    setAvatarError(null)
    Alert.alert('Add photo', 'Choose a square photo for your profile.', [
      {
        text: 'Choose from library',
        onPress: () => {
          void pickAvatarFromLibrary()
            .then((picked) => {
              if (picked) void uploadPicked(picked)
            })
            .catch((err) => setAvatarError(toErrorMessage(err, 'Couldn’t upload your photo.')))
        },
      },
      {
        text: 'Take photo',
        onPress: () => {
          void takeAvatarPhoto()
            .then((picked) => {
              if (picked) void uploadPicked(picked)
            })
            .catch((err) => setAvatarError(toErrorMessage(err, 'Couldn’t upload your photo.')))
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ])
  }

  const profileDirty =
    name.trim() !== (profile.data?.display_name ?? '') ||
    bio.trim() !== (profile.data?.bio ?? '') ||
    pronouns.trim() !== (profile.data?.pronouns ?? '')
  const statusDirty = status.trim() !== (profile.data?.current_status ?? '')
  const timezoneDirty = (timezone || '') !== (profile.data?.timezone ?? '')
  const dirty = profileDirty || statusDirty || timezoneDirty
  // The last save succeeded and nothing has been edited since.
  const justSaved = saveProfile.isSuccess && !dirty
  // Only changed sections are sent, so a save never rewrites a field the user
  // did not touch.
  const profilePatch: ProfilePatch = {
    ...(profileDirty
      ? { display_name: name.trim(), bio: bio.trim() || null, pronouns: pronouns.trim() || null }
      : {}),
    ...(statusDirty ? { current_status: status.trim() || null } : {}),
    ...(timezoneDirty ? { timezone: timezone || null } : {}),
  }

  function save() {
    // The database requires a display name, so a blank one is caught here
    // instead of being dropped from the save without a word. Save is pinned
    // while the field may be scrolled away, so focusing it brings the field
    // and its error into view.
    if (!name.trim()) {
      setNameError('Add a name so your cluster knows what to call you.')
      nameInput.current?.focus()
      return
    }
    void saveProfile.mutateAsync(profilePatch).catch(() => {})
  }

  const saveBar = (
    <View>
      {saveProfile.isError ? (
        <Text accessibilityRole="alert" style={{ marginBottom: 8, fontSize: 14, lineHeight: 20, color: t.error }}>
          Couldn’t save your changes. Please try again.
        </Text>
      ) : null}
      <PrimaryButton
        title={justSaved ? 'Saved' : 'Save changes'}
        loading={saveProfile.isPending}
        disabled={!dirty}
        quietDisabled={!justSaved}
        icon={
          justSaved ? (
            <CheckIcon size={16} color={t.onPrimary} weight="bold" />
          ) : (
            <FloppyDiskIcon size={16} color={t.onPrimary} weight="bold" />
          )
        }
        onPress={save}
      />
    </View>
  )

  return (
    <Screen avoiding footer={saveBar}>
      <Pressable
        onPress={goBack}
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={8}
        style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingVertical: 12, minHeight: 48, paddingRight: 16, marginBottom: 12 }}
      >
        <ArrowLeftIcon size={18} color={t.primary} weight="bold" />
        <Text style={{ fontSize: 15, fontWeight: '600', color: t.primary }}>
          Back
        </Text>
      </Pressable>
      <Text style={{ fontSize: 24, lineHeight: 30, letterSpacing: -0.2, fontWeight: '600', color: t.onSurface, marginBottom: 16 }} accessibilityRole="header">
        Edit profile
      </Text>

      <Card>
        <View style={{ marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 16 }}>
            <Avatar name={profile.data?.display_name ?? 'You'} src={profile.data?.avatar_url} thumbSrc={profile.data?.avatar_thumb_url ?? profile.data?.avatar_url} size={56} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 18, lineHeight: 24, fontWeight: '600', color: t.onSurface }} numberOfLines={1}>
                {profile.data?.display_name ?? 'You'}
              </Text>
              <Text style={{ fontSize: 14, color: t.onSurfaceVariant }} numberOfLines={1}>
                {profile.data?.email ?? ''}
              </Text>
            </View>
          </View>

          <View style={{ marginTop: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pressable
              onPress={() => void handleAvatar()}
              disabled={avatarUploading}
              accessibilityRole="button"
              accessibilityState={{ disabled: avatarUploading }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: t.outlineVariant, borderRadius: radii.pill, paddingHorizontal: 16, paddingVertical: 12, minHeight: 48, opacity: avatarUploading ? 0.6 : 1 }}
            >
              {avatarUploading ? (
                <ActivityIndicator size="small" color={t.onSurfaceVariant} />
              ) : (
                <ImageSquareIcon size={16} color={t.onSurfaceVariant} />
              )}
              <Text style={{ fontSize: 14, fontWeight: '400', color: t.onSurface }}>
                {profile.data?.avatar_url ? 'Change' : 'Upload photo'}
              </Text>
            </Pressable>
            {profile.data?.avatar_url ? (
              <Pressable
                accessibilityLabel="Remove photo"
                onPress={() => setRemoveAvatarOpen(true)}
                disabled={avatarUploading}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: t.outlineVariant, borderRadius: radii.pill, paddingHorizontal: 16, paddingVertical: 12, minHeight: 48, opacity: avatarUploading ? 0.6 : 1 }}
              >
                <TrashIcon size={16} color={t.onSurfaceVariant} />
                <Text style={{ fontSize: 14, fontWeight: '400', color: t.onSurface }}>
                  Remove
                </Text>
              </Pressable>
            ) : null}
          </View>
          {avatarError ? (
            <Text style={{ marginTop: 8, fontSize: 14, lineHeight: 20, color: t.error }}>{avatarError}</Text>
          ) : null}

          <View style={{ marginTop: 16 }}>
            <Field
              ref={nameInput}
              label="Display name"
              required
              error={nameError}
              value={name}
              onChangeText={(next) => {
                setName(next)
                setNameError(null)
              }}
              maxLength={40}
              placeholder="What members see"
              autoCapitalize="words"
            />
            <PronounField value={pronouns} onChange={setPronouns} />
            <Field
              label="About"
              value={bio}
              onChangeText={setBio}
              maxLength={500}
              multiline
              numberOfLines={3}
              placeholder="A few sentences so your cluster knows who you are."
              autoCapitalize="sentences"
              style={{ minHeight: 88, textAlignVertical: 'top' }}
            />
            <Text style={{ textAlign: 'right', fontSize: 12, color: t.onSurfaceVariant }}>
              {bio.length}/500
            </Text>
          </View>
        </View>
      </Card>

      <Card>
        <View style={{ marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <UserIcon size={20} color={t.primary} />
            <Text style={{ fontSize: 18, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>Status message</Text>
          </View>
          <Text style={{ marginTop: 4, fontSize: 14, color: t.onSurfaceVariant }}>
            Shown on your member card in every cluster.
          </Text>
          <View style={{ marginTop: 16, gap: 12 }}>
            <TextInput
              value={status}
              onChangeText={setStatus}
              maxLength={60}
              placeholder="e.g. Deep in a good book"
              placeholderTextColor={t.onSurfaceVariant}
              accessibilityLabel="Status message"
              onFocus={() => setStatusFocused(true)}
              onBlur={() => setStatusFocused(false)}
              style={{
                backgroundColor: t.surfaceContainer,
                borderWidth: 1,
                borderColor: statusFocused ? t.primary : t.outlineVariant,
                borderRadius: radii.md,
                paddingHorizontal: 16,
                paddingVertical: 12,
                fontSize: 16,
                minHeight: 48,
                color: t.onSurface,
              }}
            />
          </View>
        </View>
      </Card>

      <Card>
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <ClockIcon size={20} color={t.primary} />
            <Text style={{ fontSize: 18, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>Local time</Text>
          </View>
          <View style={{ marginTop: 12, gap: 8 }}>
            <TimezonePicker value={timezone} onChange={setTimezone} placeholder="Not set" />
          </View>
        </View>
      </Card>

      <RemoveAvatarModal
        open={removeAvatarOpen}
        onClose={() => setRemoveAvatarOpen(false)}
        avatarUrl={profile.data?.avatar_url ?? null}
        avatarThumbUrl={profile.data?.avatar_thumb_url ?? null}
      />
    </Screen>
  )
}

function RemoveAvatarModal({ open, onClose, avatarUrl, avatarThumbUrl }: { open: boolean; onClose: () => void; avatarUrl: string | null; avatarThumbUrl: string | null }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const updateProfile = useUpdateProfile()

  async function handleRemove() {
    setError(null)
    setPending(true)
    try {
      await updateProfile.mutateAsync({ avatar_url: null, avatar_thumb_url: null })
      await deleteAvatarObjects(avatarUrl, avatarThumbUrl).catch(() => {})
      onClose()
    } catch {
      setError('Could not remove your photo. Please try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      title="Remove photo?"
      body="Your photo will be removed from your profile, and members will see your initials instead."
      error={error}
      confirmTitle="Remove photo"
      loading={pending}
      tone="error"
      onConfirm={() => void handleRemove()}
    />
  )
}
