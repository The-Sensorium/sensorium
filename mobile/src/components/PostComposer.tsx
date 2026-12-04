import { useState, type ReactNode } from 'react'
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { router, usePreventRemove } from 'expo-router'
import { KeyboardAvoidingView, useKeyboardState } from 'react-native-keyboard-controller'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { GifIcon, ImageSquareIcon, XIcon } from 'phosphor-react-native'
import { GifPicker } from './room/GifPicker'
import { ConfirmDialog } from './ConfirmDialog'
import { useCreatePost, uploadPostImage, POST_CONTENT_MAX, POST_TITLE_MAX } from '../features/posts'
import type { Gif } from '../features/gifs'
import { toErrorMessage } from '../lib/error'
import { errorHaptic, successHaptic } from '../lib/haptics'
import { radii, spacing } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

export interface PickedPostImage {
  uri: string
  mime: string
  width: number
  height: number
  name: string
}

/** Full-screen post composer: plain title and body fields, the media shown in
 * the same square frame the feed uses, and a toolbar that rides the keyboard.
 * Leaving with an unsent draft asks before discarding it. */
export function PostComposer({ clusterId, clusterName }: { clusterId: string; clusterName?: string }) {
  const t = useTheme()
  const { bottom } = useSafeAreaInsets()
  const keyboardVisible = useKeyboardState((s) => s.isVisible)
  const [draft, setDraft] = useState('')
  const [title, setTitle] = useState('')
  const [image, setImage] = useState<PickedPostImage | null>(null)
  const [gif, setGif] = useState<Gif | null>(null)
  const [gifOpen, setGifOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null)
  const create = useCreatePost(clusterId)

  const hasContent = Boolean(draft.trim() || image || gif)
  const dirty = Boolean(draft.trim() || title.trim() || image || gif)
  const disablePrevention = usePreventRemove(dirty, ({ repeat }) => {
    if (create.isPending) return
    setPendingLeave(() => repeat)
  })

  function close() {
    if (router.canGoBack()) router.back()
    else router.replace('/posts')
  }

  async function handlePickImage() {
    setError(null)
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 })
    if (result.canceled || result.assets.length === 0) return
    const asset = result.assets[0]
    const mime = asset.mimeType ?? 'image/jpeg'
    if (!ALLOWED_IMAGE_TYPES.has(mime)) {
      setError('Only JPG, PNG, WebP and GIF images are supported.')
      return
    }
    if (asset.fileSize && asset.fileSize > MAX_IMAGE_BYTES) {
      setError('Images must be 5 MB or smaller.')
      return
    }
    setGif(null)
    setGifOpen(false)
    setImage({
      uri: asset.uri,
      mime,
      width: asset.width ?? 0,
      height: asset.height ?? 0,
      name: asset.fileName ?? 'image',
    })
  }

  async function handlePost() {
    const content = draft.trim()
    const trimmedTitle = title.trim() || null
    if (!hasContent || create.isPending) return
    setError(null)
    try {
      if (gif) {
        await create.mutateAsync({ content: content || null, gifUrl: gif.url, title: trimmedTitle })
      } else if (image) {
        const path = await uploadPostImage(clusterId, image.uri, image.mime, image.width, image.height)
        await create.mutateAsync({ content: content || null, imageUrl: path, title: trimmedTitle })
      } else {
        await create.mutateAsync({ content: content || null, title: trimmedTitle })
      }
      successHaptic()
      disablePrevention()
      close()
    } catch (e) {
      errorHaptic()
      setError(toErrorMessage(e, 'Could not post. Try again.'))
    }
  }

  const mediaUri = image?.uri ?? gif?.url ?? null
  const postDisabled = !hasContent || create.isPending

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: t.background }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          paddingHorizontal: 12,
          paddingVertical: 8,
          borderBottomWidth: 1,
          borderBottomColor: t.outlineVariant,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close composer"
          onPress={close}
          disabled={create.isPending}
          hitSlop={8}
          style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: create.isPending ? 0.5 : 1 }}
        >
          <XIcon size={22} color={t.onSurface} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityRole="header" style={{ fontSize: 16, lineHeight: 22, fontWeight: '600', color: t.onSurface }}>
            New post
          </Text>
          {clusterName ? (
            <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: t.onSurfaceVariant }}>
              in {clusterName}
            </Text>
          ) : null}
        </View>
        <Pressable
          disabled={postDisabled}
          accessibilityRole="button"
          accessibilityLabel="Post"
          accessibilityState={{ disabled: postDisabled, busy: create.isPending }}
          onPress={() => void handlePost()}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: t.primary,
            borderRadius: radii.pill,
            paddingHorizontal: 20,
            minHeight: 44,
            opacity: postDisabled ? 0.6 : 1,
          }}
        >
          {create.isPending ? <ActivityIndicator size="small" color={t.onPrimary} /> : null}
          <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onPrimary }}>
            {create.isPending ? 'Posting...' : 'Post'}
          </Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: spacing.containerMargin, paddingTop: 16 }}
          keyboardShouldPersistTaps="handled"
        >
          <TextInput
            value={title}
            onChangeText={setTitle}
            maxLength={POST_TITLE_MAX}
            placeholder="Title (optional)"
            placeholderTextColor={t.onSurfaceVariant}
            accessibilityLabel="Post title"
            editable={!create.isPending}
            style={{ fontSize: 20, lineHeight: 28, fontWeight: '600', color: t.onSurface, paddingVertical: 8 }}
          />
          <TextInput
            value={draft}
            onChangeText={setDraft}
            maxLength={POST_CONTENT_MAX}
            multiline
            scrollEnabled={false}
            autoFocus
            placeholder="Share something with your cluster…"
            placeholderTextColor={t.onSurfaceVariant}
            accessibilityLabel="Post text"
            editable={!create.isPending}
            style={{ fontSize: 16, lineHeight: 24, color: t.onSurface, minHeight: 120, paddingVertical: 8, textAlignVertical: 'top' }}
          />
          {mediaUri ? (
            <View
              style={{
                marginTop: 12,
                width: '100%',
                aspectRatio: 1,
                borderRadius: radii.xl,
                overflow: 'hidden',
                backgroundColor: t.surfaceHigh,
              }}
            >
              <Image
                source={{ uri: mediaUri }}
                accessibilityLabel={image ? 'Selected image' : (gif?.title || 'Selected GIF')}
                style={StyleSheet.absoluteFill}
                contentFit="contain"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={image ? 'Remove image' : 'Remove GIF'}
                onPress={() => {
                  setImage(null)
                  setGif(null)
                }}
                disabled={create.isPending}
                hitSlop={8}
                style={{
                  position: 'absolute',
                  top: 12,
                  end: 12,
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: 'rgba(0,0,0,0.65)',
                }}
              >
                <XIcon size={18} color="#fff" weight="bold" />
              </Pressable>
            </View>
          ) : null}
          {error ? (
            <Text accessibilityRole="alert" style={{ marginTop: 12, fontSize: 14, lineHeight: 20, color: t.error }}>
              {error}
            </Text>
          ) : null}
          {gifOpen ? (
            <View style={{ marginTop: 12 }}>
              <GifPicker
                pending={create.isPending}
                gridHeight={280}
                onSelect={(g) => {
                  setGif(g)
                  setImage(null)
                  setGifOpen(false)
                }}
              />
            </View>
          ) : null}
        </ScrollView>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            paddingHorizontal: 12,
            paddingTop: 4,
            paddingBottom: keyboardVisible ? 4 : 4 + bottom,
            borderTopWidth: 1,
            borderTopColor: t.outlineVariant,
            backgroundColor: t.background,
          }}
        >
          <ToolbarButton
            label="Image"
            accessibilityLabel="Attach image"
            active={Boolean(image)}
            disabled={create.isPending}
            icon={(color) => <ImageSquareIcon size={20} color={color} />}
            onPress={() => void handlePickImage()}
          />
          <ToolbarButton
            label="GIF"
            accessibilityLabel={gifOpen ? 'Close GIF picker' : 'Add a GIF'}
            active={Boolean(gif) || gifOpen}
            disabled={create.isPending}
            icon={(color) => <GifIcon size={20} color={color} />}
            onPress={() => {
              if (!gifOpen) Keyboard.dismiss()
              setGifOpen((o) => !o)
            }}
          />
          <Text
            accessibilityLabel={`${draft.length} of ${POST_CONTENT_MAX} characters`}
            style={{
              marginLeft: 'auto',
              paddingHorizontal: 12,
              fontSize: 12,
              color: draft.length >= POST_CONTENT_MAX ? t.error : t.onSurfaceVariant,
            }}
          >
            {draft.length}/{POST_CONTENT_MAX}
          </Text>
        </View>
      </KeyboardAvoidingView>

      <ConfirmDialog
        open={pendingLeave !== null}
        onClose={() => setPendingLeave(null)}
        title="Discard post?"
        body="Your draft will be lost."
        confirmTitle="Discard"
        cancelTitle="Keep editing"
        tone="error"
        onConfirm={() => {
          const leave = pendingLeave
          setPendingLeave(null)
          leave?.()
        }}
      />
    </SafeAreaView>
  )
}

function ToolbarButton({
  label,
  accessibilityLabel,
  active,
  disabled,
  icon,
  onPress,
}: {
  label: string
  accessibilityLabel: string
  active: boolean
  disabled: boolean
  icon: (color: string) => ReactNode
  onPress: () => void
}) {
  const t = useTheme()
  const color = active ? t.primary : t.onSurfaceVariant
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, selected: active }}
      onPress={onPress}
      disabled={disabled}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        minHeight: 48,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {icon(color)}
      <Text style={{ fontSize: 14, fontWeight: '600', color }}>{label}</Text>
    </Pressable>
  )
}
