import { useState, type ReactNode } from 'react'
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import { router, usePreventRemove } from 'expo-router'
import { KeyboardAvoidingView, useKeyboardState } from 'react-native-keyboard-controller'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { CropIcon, GifIcon, ImageSquareIcon, XIcon } from 'phosphor-react-native'
import { GifPicker } from './room/GifPicker'
import { ConfirmDialog } from './ConfirmDialog'
import {
  useCreatePost,
  useEditPost,
  usePostImageUrl,
  uploadPostImage,
  POST_CONTENT_MAX,
  POST_TITLE_MAX,
  type Post,
} from '../features/posts'
import type { Gif } from '../features/gifs'
import { toErrorMessage } from '../lib/error'
import { errorHaptic, successHaptic } from '../lib/haptics'
import { radii, spacing } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'
import { canCrop, validateAttachImage } from '../lib/attach-image'
import { requestCrop } from '../lib/crop-session'

export interface PickedPostImage {
  uri: string
  mime: string
  width: number
  height: number
  name: string
}

/** Full-screen post composer: plain title and body fields, the media shown in
 * the same square frame the feed uses, and a toolbar that rides the keyboard.
 * Given `post`, it edits that post's title and text instead; its media is
 * shown but cannot be changed, since edit_post only updates text. Leaving with
 * unsaved changes asks before discarding them. */
export function PostComposer({
  clusterId,
  clusterName,
  post,
}: {
  clusterId: string
  clusterName?: string
  post?: Post
}) {
  const t = useTheme()
  const { bottom } = useSafeAreaInsets()
  const keyboardVisible = useKeyboardState((s) => s.isVisible)
  const editing = post !== undefined
  const initialDraft = post?.content ?? ''
  const initialTitle = post?.title ?? ''
  const [draft, setDraft] = useState(initialDraft)
  const [title, setTitle] = useState(initialTitle)
  const [image, setImage] = useState<PickedPostImage | null>(null)
  const [gif, setGif] = useState<Gif | null>(null)
  const [gifOpen, setGifOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null)
  const create = useCreatePost(clusterId)
  const edit = useEditPost(clusterId)
  const storedImage = usePostImageUrl(post?.image_url ?? null)
  const pending = create.isPending || edit.isPending

  const hasContent = Boolean(draft.trim() || image || gif)
  const dirty = editing
    ? draft !== initialDraft || title !== initialTitle
    : Boolean(draft.trim() || title.trim() || image || gif)
  // edit_post requires text, even on a post that has media.
  const canSubmit = editing ? dirty && draft.trim().length > 0 : hasContent
  const disablePrevention = usePreventRemove(dirty, ({ repeat }) => {
    if (pending) return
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
    const invalid = validateAttachImage(mime, asset.fileSize)
    if (invalid) {
      setError(invalid)
      return
    }
    const name = asset.fileName ?? 'image'
    const picked = { uri: asset.uri, mime, width: asset.width ?? 0, height: asset.height ?? 0 }
    // A picked photo goes straight to the crop screen. Done with no changes
    // keeps the original; Cancel drops the pick.
    const final = canCrop(picked) ? await requestCrop(picked) : picked
    if (!final) return
    setGif(null)
    setGifOpen(false)
    setImage({ ...final, name })
  }

  async function handleCrop() {
    if (!image) return
    setError(null)
    try {
      const cropped = await requestCrop(image)
      if (cropped) setImage({ ...cropped, name: image.name })
    } catch (e) {
      setError(toErrorMessage(e, 'Could not crop that image. Try again.'))
    }
  }

  async function handleSubmit() {
    const content = draft.trim()
    const trimmedTitle = title.trim() || null
    if (!canSubmit || pending) return
    setError(null)
    try {
      if (post) {
        await edit.mutateAsync({ postId: post.id, content, title: trimmedTitle })
      } else if (gif) {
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
      setError(toErrorMessage(e, editing ? 'Could not save your changes. Try again.' : 'Could not post. Try again.'))
    }
  }

  const mediaUri = editing
    ? (post.gif_url ?? storedImage.data ?? null)
    : (image?.uri ?? gif?.url ?? null)
  const mediaIsGif = editing ? Boolean(post.gif_url) : Boolean(gif)
  const submitDisabled = !canSubmit || pending
  const submitLabel = editing ? (pending ? 'Saving...' : 'Save') : (pending ? 'Posting...' : 'Post')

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
          disabled={pending}
          hitSlop={8}
          style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', opacity: pending ? 0.5 : 1 }}
        >
          <XIcon size={22} color={t.onSurface} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityRole="header" style={{ fontSize: 16, lineHeight: 22, fontWeight: '600', color: t.onSurface }}>
            {editing ? 'Edit post' : 'New post'}
          </Text>
          {clusterName ? (
            <Text numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: t.onSurfaceVariant }}>
              in {clusterName}
            </Text>
          ) : null}
        </View>
        <Pressable
          disabled={submitDisabled}
          accessibilityRole="button"
          accessibilityLabel={editing ? 'Save changes' : 'Post'}
          accessibilityState={{ disabled: submitDisabled, busy: pending }}
          onPress={() => void handleSubmit()}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: t.primary,
            borderRadius: radii.pill,
            paddingHorizontal: 20,
            minHeight: 44,
            opacity: submitDisabled ? 0.6 : 1,
          }}
        >
          {pending ? <ActivityIndicator size="small" color={t.onPrimary} /> : null}
          <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onPrimary }}>
            {submitLabel}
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
            placeholder="Title"
            placeholderTextColor={t.onSurfaceVariant}
            accessibilityLabel="Post title"
            editable={!pending}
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
            editable={!pending}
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
                accessibilityLabel={mediaIsGif ? (gif?.title || 'Post GIF') : 'Post image'}
                style={StyleSheet.absoluteFill}
                contentFit="contain"
                cachePolicy="memory-disk"
              />
              {editing ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={image ? 'Remove image' : 'Remove GIF'}
                onPress={() => {
                  setImage(null)
                  setGif(null)
                }}
                disabled={pending}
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
              )}
              {!editing && image && canCrop(image) ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Crop image"
                  onPress={() => void handleCrop()}
                  disabled={pending}
                  hitSlop={8}
                  style={{
                    position: 'absolute',
                    bottom: 12,
                    end: 12,
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: 'rgba(0,0,0,0.65)',
                  }}
                >
                  <CropIcon size={18} color="#fff" weight="bold" />
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {editing && !draft.trim() ? (
            <Text style={{ marginTop: 12, fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
              Add some text to save your changes.
            </Text>
          ) : null}
          {error ? (
            <Text accessibilityRole="alert" style={{ marginTop: 12, fontSize: 14, lineHeight: 20, color: t.error }}>
              {error}
            </Text>
          ) : null}
        </ScrollView>

        {/* The picker gets its own region below the form (two thirds of the
            space) instead of a fixed-height box inside the scrolling form. */}
        {gifOpen ? (
          <View style={{ flex: 2, paddingHorizontal: 12, paddingBottom: 8 }}>
            <GifPicker
              pending={pending}
              fill
              onSelect={(g) => {
                setGif(g)
                setImage(null)
                setGifOpen(false)
              }}
            />
          </View>
        ) : null}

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
          {editing ? null : (
          <>
          <ToolbarButton
            accessibilityLabel="Attach image"
            active={Boolean(image)}
            disabled={pending}
            icon={(color) => <ImageSquareIcon size={24} color={color} />}
            onPress={() => void handlePickImage()}
          />
          <ToolbarButton
            accessibilityLabel={gifOpen ? 'Close GIF picker' : 'Add a GIF'}
            active={Boolean(gif) || gifOpen}
            disabled={pending}
            icon={(color) => <GifIcon size={24} color={color} />}
            onPress={() => {
              if (!gifOpen) Keyboard.dismiss()
              setGifOpen((o) => !o)
            }}
          />
          </>
          )}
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
        title={editing ? 'Discard changes?' : 'Discard post?'}
        body={editing ? 'Your edits will be lost.' : 'Your draft will be lost.'}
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

/** Icon-only toolbar control: the GIF icon is itself the letters "GIF", so a
 * text label beside it would read twice. */
function ToolbarButton({
  accessibilityLabel,
  active,
  disabled,
  icon,
  onPress,
}: {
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
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: active ? t.surfaceContainer : 'transparent',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {icon(color)}
    </Pressable>
  )
}
