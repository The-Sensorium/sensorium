import { useEffect, useRef, useState } from 'react'
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useKeyboardState } from 'react-native-keyboard-controller'
import Animated, { FadeIn, FadeOut, SlideOutDown } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ArrowBendUpLeftIcon, ArrowLeftIcon, CopyIcon, FlagIcon, InfoIcon, PlusIcon } from 'phosphor-react-native'
import { createEmojiPicker, FlatListEngine } from 'rn-expo-emoji-picker/flatlist'
import type { EmojiSelection } from 'rn-expo-emoji-picker/flatlist'
import { readSkinTone, saveSkinTone } from '../../lib/emoji-skin-tone'
import { lightHaptic } from '../../lib/haptics'
import { radii } from '../../lib/theme-tokens'
import { useResolvedScheme } from '../../lib/theme-choice'
import { useTheme } from '../../lib/use-theme'
import { KeyboardSheet } from '../FormSheet'
import { PreciseEmojiRow } from './PreciseEmojiRow'
import { PencilIcon } from '../PencilIcon'
import { TrashIcon } from '../TrashIcon'

const QUICK_REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏']

// Same FlatList engine and dataset as the default entry, but with per-emoji
// touch targets (see PreciseEmojiRow) so a tap can never land on a neighbor.
const FullEmojiPicker = createEmojiPicker(FlatListEngine, PreciseEmojiRow)

// Inline overlay instead of a native dialog. A native modal lives in a
// separate window and opening or closing it churns Android window insets,
// which snaps the inverted chat list back to the latest message. Rendering
// in the screen hierarchy leaves the list untouched.
export function MessageActionsSheet({
  open,
  mine,
  canEdit = true,
  canCopy = false,
  myReactionKeys,
  messageId,
  onClose,
  onToggleReaction,
  onCopy,
  onReply,
  onInfo,
  onEdit,
  onDelete,
  onReport,
}: {
  open: boolean
  mine: boolean
  canEdit?: boolean
  canCopy?: boolean
  myReactionKeys: ReadonlySet<string>
  messageId: string
  onClose: () => void
  onToggleReaction(messageId: string, emoji: string): void
  onCopy?: () => void
  onReply: () => void
  onInfo: () => void
  onEdit: () => void
  onDelete: () => void
  onReport: () => void
}) {
  const t = useTheme()
  const { bottom } = useSafeAreaInsets()
  const [emojiOpen, setEmojiOpen] = useState(false)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])
  useEffect(() => {
    if (!open) setEmojiOpen(false)
  }, [open])
  useEffect(() => {
    if (!open) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (emojiOpen) {
        setEmojiOpen(false)
        return true
      }
      closeRef.current()
      return true
    })
    return () => sub.remove()
  }, [open, emojiOpen ])
  if (!open) return null
  const handlePick = (selection: EmojiSelection) => {
    lightHaptic()
    onToggleReaction(messageId, selection.emoji)
    onClose()
  }
  return (
    <View style={styles.root} accessibilityViewIsModal>
      <Animated.View
        entering={FadeIn.duration(150)}
        exiting={FadeOut.duration(150)}
        style={[styles.backdrop, { backgroundColor: t.scrim }]}
      >
        <Pressable
          accessibilityLabel="Dismiss menu"
          onPress={() => {
            if (emojiOpen) setEmojiOpen(false)
            else onClose()
          }}
          style={{ flex: 1 }}
        />
      </Animated.View>
      <KeyboardSheet exiting={SlideOutDown.duration(200)}>
        <View accessibilityLabel="Message actions" style={[styles.panel, { paddingBottom: bottom + 16 }]}>
          <View
            style={{
              alignSelf: 'center',
              width: 40,
              height: 4,
              borderRadius: 2,
              backgroundColor: t.outlineVariant,
              marginBottom: 8,
            }}
          />
          {emojiOpen ? (
            <View accessibilityLabel="Choose a reaction" style={{ flexShrink: 1 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to message actions"
                hitSlop={8}
                onPress={() => setEmojiOpen(false)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 12, minHeight: 48 }}
              >
                <ArrowLeftIcon size={18} color={t.onSurface} />
                <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>All reactions</Text>
              </Pressable>
              <View style={{ height: 360, flexShrink: 1 }}>
                <ReactionPicker onPick={handlePick} />
              </View>
            </View>
          ) : (
            <>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-around',
                  backgroundColor: t.surfaceContainer,
                  borderRadius: radii.pill,
                  paddingHorizontal: 4,
                  paddingVertical: 8,
                  marginBottom: 4,
                }}
              >
                {QUICK_REACTION_EMOJIS.map((emoji) => {
                  const active = myReactionKeys.has(`${messageId}:${emoji}`)
                  return (
                    <Pressable
                      key={emoji}
                      accessibilityLabel={`React ${emoji}`}
                      hitSlop={4}
                      onPress={() => {
                        lightHaptic()
                        onToggleReaction(messageId, emoji)
                        onClose()
                      }}
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 22,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: active ? t.surfaceRaised : 'transparent',
                        borderWidth: active ? 1 : 0,
                        borderColor: t.primary,
                      }}
                    >
                      <Text style={{ fontSize: 20 }}>{emoji}</Text>
                    </Pressable>
                  )
                })}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="More reactions"
                  accessibilityHint="Opens the full emoji picker"
                  hitSlop={4}
                  onPress={() => setEmojiOpen(true)}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: t.surfaceRaised,
                    borderWidth: 1,
                    borderColor: t.outlineVariant,
                  }}
                >
                  <PlusIcon size={20} color={t.onSurface} />
                </Pressable>
              </View>
              {canCopy && onCopy ? (
                <SheetRow label="Copy" onPress={onCopy}>
                  <CopyIcon size={18} color={t.onSurface} />
                </SheetRow>
              ) : null}
              <SheetRow label="Reply" onPress={onReply}>
                <ArrowBendUpLeftIcon size={18} color={t.onSurface} />
              </SheetRow>
              {mine ? (
                <SheetRow label="Info" onPress={onInfo}>
                  <InfoIcon size={18} color={t.onSurface} />
                </SheetRow>
              ) : null}
              {mine && canEdit ? (
                <>
                  <SheetRow label="Edit" onPress={onEdit}>
                    <PencilIcon size={18} color={t.onSurface} />
                  </SheetRow>
                  <SheetRow label="Delete" onPress={onDelete}>
                    <TrashIcon size={18} color={t.onSurface} />
                  </SheetRow>
                </>
              ) : mine ? (
                <SheetRow label="Delete" onPress={onDelete}>
                  <TrashIcon size={18} color={t.onSurface} />
                </SheetRow>
              ) : (
                <SheetRow label="Report" danger onPress={onReport}>
                  <FlagIcon size={18} color={t.destructive} />
                </SheetRow>
              )}
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close menu"
                style={{ marginTop: 8, backgroundColor: t.surfaceContainer, borderRadius: radii.md, paddingVertical: 14, minHeight: 48, justifyContent: 'center', alignItems: 'center' }}
              >
                <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>Cancel</Text>
              </Pressable>
            </>
          )}
        </View>
      </KeyboardSheet>
    </View>
  )
}

/** Category tabs do nothing during a search, so they make way for results while
 * the keyboard is open. */
function ReactionPicker({ onPick }: { onPick: (selection: EmojiSelection) => void }) {
  const t = useTheme()
  const scheme = useResolvedScheme()
  const keyboardOpen = useKeyboardState((k) => k.isVisible)
  const [savedTone] = useState(readSkinTone)
  return (
    <FullEmojiPicker
      onEmojiSelected={onPick}
      colorScheme={scheme}
      storage={AsyncStorage}
      enableSearch
      enableRecentlyUsed
      enableSkinToneSelector
      defaultSkinTone={savedTone}
      onSkinToneChange={saveSkinTone}
      categoryBarPosition={keyboardOpen ? 'hidden' : 'top'}
      theme={{
        colors: {
          background: t.surfaceRaised,
          text: t.onSurface,
          secondaryText: t.onSurfaceVariant,
          accent: t.primary,
          searchBackground: t.surfaceContainer,
          searchText: t.onSurface,
          searchPlaceholder: t.onSurfaceVariant,
          divider: t.outlineVariant,
          categoryBarBackground: t.surfaceRaised,
          categoryActiveBackground: t.surfaceContainer,
          overlayBackdrop: t.scrim,
          overlaySurface: t.surfaceRaised,
        },
      }}
    />
  )
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 50,
    elevation: 50,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  panel: {
    flexShrink: 1,
    paddingHorizontal: 8,
    paddingTop: 8,
  },
})

function SheetRow({
  label,
  danger,
  onPress,
  children,
}: {
  label: string
  danger?: boolean
  onPress: () => void
  children: React.ReactNode
}) {
  const t = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 14, minHeight: 48 }}
    >
      {children}
      <Text style={{ fontSize: 16, lineHeight: 24, color: danger ? t.destructive : t.onSurface }}>{label}</Text>
    </Pressable>
  )
}
