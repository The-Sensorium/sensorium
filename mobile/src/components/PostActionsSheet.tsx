import { Modal as RNModal, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { FlagIcon } from 'phosphor-react-native'
import { radii } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'
import { PencilIcon } from './PencilIcon'
import { TrashIcon } from './TrashIcon'

export function PostActionsSheet({
  open,
  mine,
  onClose,
  onEdit,
  onDelete,
  onReport,
  label = 'Post actions',
}: {
  open: boolean
  mine: boolean
  onClose: () => void
  onEdit?: () => void
  onDelete: () => void
  onReport: () => void
  label?: string
}) {
  const t = useTheme()
  const { bottom } = useSafeAreaInsets()
  return (
    <RNModal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      presentationStyle="overFullScreen"
      statusBarTranslucent
      accessibilityViewIsModal
    >
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: t.scrim }}>
        <Pressable
          accessibilityLabel="Dismiss menu"
          onPress={onClose}
          style={{ position: 'absolute', start: 0, end: 0, top: 0, bottom: 0 }}
        />
        <View
          accessibilityLabel={label}
          style={{
            backgroundColor: t.surfaceRaised,
            borderTopLeftRadius: radii.xl,
            borderTopRightRadius: radii.xl,
            paddingHorizontal: 8,
            paddingTop: 8,
            paddingBottom: bottom + 16,
          }}
        >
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
          {mine ? (
            <>
              {onEdit ? (
                <SheetRow label="Edit" onPress={onEdit}>
                  <PencilIcon size={18} color={t.onSurface} />
                </SheetRow>
              ) : null}
              <SheetRow label="Delete" onPress={onDelete}>
                <TrashIcon size={18} color={t.onSurface} />
              </SheetRow>
            </>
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
        </View>
      </View>
    </RNModal>
  )
}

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
