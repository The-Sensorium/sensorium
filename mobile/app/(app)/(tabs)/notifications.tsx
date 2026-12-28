import { useRef, useState, type ComponentType } from 'react'
import { router } from 'expo-router'
import { AtIcon, BellIcon, CalendarDotsIcon, ChatCenteredTextIcon, ChecksIcon, ConfettiIcon, DotsThreeVerticalIcon, EnvelopeOpenIcon, FlagIcon, HeartIcon, LockOpenIcon, MegaphoneIcon, PhoneIcon, ScalesIcon, ShieldCheckIcon, UserPlusIcon, UsersIcon, WarningCircleIcon } from 'phosphor-react-native'
import { useQueryClient } from '@tanstack/react-query'
import { CommentIcon } from '../../../src/components/CommentIcon'
import { TrashIcon } from '../../../src/components/TrashIcon'
import {
  timeAgo,
  useClearAllNotifications,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useMyNotifications,
  type MyNotification,
  type NotificationType,
} from '../../../src/features/notifications'
import { isTabTarget, mobileTarget } from '../../../src/lib/notification-routing'
import { useMyClusters } from '../../../src/features/matching'
import { radii, shadowShape, spacing } from '../../../src/lib/theme-tokens'
import { toErrorMessage } from '../../../src/lib/error'
import { useTheme } from '../../../src/lib/use-theme'
import { ConfirmDialog } from '../../../src/components/ConfirmDialog'
import { Card, EmptyState, ErrorText, IconButton, LoadingView, SegmentedControl } from '../../../src/components/ui'
import { usePullToRefresh } from '../../../src/lib/use-pull-to-refresh'
import {
  Dimensions,
  FlatList,
  Modal as RNModal,
  Pressable,
  RefreshControl,
  Text,
  View,
  type ViewInstance,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

const MEETUP_TYPES: ReadonlySet<NotificationType> = new Set([
  'meetup_invite',
  'meetup_confirmed',
  'meetup_reminder_24h',
  'meetup_reminder_15m',
  'meetup_starting',
])

const MENU_WIDTH = 248
const MENU_HEIGHT = 120

// Anchor the overflow menu under the button that opened it, flipping above
// when there is no room below.
function menuPosition(anchor: { x: number; y: number; width: number; height: number }) {
  const { width: windowWidth, height: windowHeight } = Dimensions.get('window')
  const left = Math.min(Math.max(8, anchor.x + anchor.width - MENU_WIDTH), windowWidth - MENU_WIDTH - 8)
  const below = anchor.y + anchor.height + 4
  const top = below + MENU_HEIGHT > windowHeight - 16 ? Math.max(16, anchor.y - MENU_HEIGHT - 4) : below
  return { left, top }
}

const ICONS: Record<NotificationType, ComponentType<{ size: number; color: string }>> = {
  message: ChatCenteredTextIcon,
  mention: AtIcon,
  reaction: HeartIcon,
  vote_started: ScalesIcon,
  vote_result: ScalesIcon,
  cluster_formed: ConfettiIcon,
  invitation_received: EnvelopeOpenIcon,
  signal_new: MegaphoneIcon,
  signal_reply: MegaphoneIcon,
  signal_status: MegaphoneIcon,
  replacement: UserPlusIcon,
  unlocked: LockOpenIcon,
  queue_update: UsersIcon,
  moderation_notice: ShieldCheckIcon,
  post_comment: CommentIcon,
  post_like: HeartIcon,
  report_new: FlagIcon,
  appeal_new: WarningCircleIcon,
  meetup_invite: CalendarDotsIcon,
  meetup_confirmed: CalendarDotsIcon,
  meetup_reminder_24h: CalendarDotsIcon,
  meetup_reminder_15m: CalendarDotsIcon,
  meetup_starting: CalendarDotsIcon,
  incoming_call: PhoneIcon,
}

export default function NotificationsScreen() {
  const t = useTheme()
  const notifications = useMyNotifications()
  const markRead = useMarkNotificationRead()
  const markAll = useMarkAllNotificationsRead()
  const clearAll = useClearAllNotifications()
  const queryClient = useQueryClient()
  const pull = usePullToRefresh([
    () => notifications.refetch(),
    () => queryClient.refetchQueries({ queryKey: ['notifications', 'unread'] }),
    // Meetup names resolve via clusters, but only when a meetup notification
    // exists. Guard like posts.tsx: refetch() on a disabled query runs its
    // queryFn, which would surface as a spurious failure.
    () => (items.some((n) => MEETUP_TYPES.has(n.type)) ? clusters.refetch() : Promise.resolve()),
  ])
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const menuButton = useRef<ViewInstance>(null)
  const [menuAt, setMenuAt] = useState<{ left: number; top: number } | null>(null)
  const [confirmingClear, setConfirmingClear] = useState(false)

  function openMenu() {
    menuButton.current?.measureInWindow((x, y, width, height) => {
      setMenuAt(menuPosition({ x, y, width, height }))
    })
  }

  const items = notifications.data ?? []
  const unread = items.filter((n) => n.read_at === null).length
  const visible = filter === 'unread' ? items.filter((n) => n.read_at === null) : items
  const clusters = useMyClusters(items.some((n) => MEETUP_TYPES.has(n.type)))
  const clusterNames = new Map(
    (clusters.data ?? []).map((c) => [c.cluster.id, c.cluster.name] as const),
  )
  function clusterNameFor(n: MyNotification): string | null {
    if (!MEETUP_TYPES.has(n.type) || !n.cluster_id) return null
    return clusterNames.get(n.cluster_id) ?? null
  }

  function handleClick(n: MyNotification) {
    if (n.read_at === null) {
      markRead.mutate(n.id)
    }
    const target = mobileTarget(n)
    if (target) {
      if (isTabTarget(target)) router.navigate(target)
      else router.push(target)
    }
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: t.background }}>
      <FlatList
        data={visible}
        keyExtractor={(n) => n.id}
        windowSize={5}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        removeClippedSubviews={false}
        renderItem={({ item }) => (
          <NotificationRow item={item} clusterName={clusterNameFor(item)} onPress={() => handleClick(item)} />
        )}
        ListHeaderComponent={
          <>
            <View style={{ marginBottom: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48 }}>
                <Text style={{ flexShrink: 1, fontSize: 24, lineHeight: 30, letterSpacing: -0.2, fontWeight: '600', color: t.onSurface }} accessibilityRole="header">Notifications</Text>
                {items.length > 0 ? (
                  <View ref={menuButton} collapsable={false}>
                    <IconButton
                      onPress={openMenu}
                      accessibilityLabel="More notification options"
                      icon={<DotsThreeVerticalIcon size={24} color={t.onSurfaceVariant} weight="bold" />}
                    />
                  </View>
                ) : null}
              </View>
              <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
                {unread > 0 ? `${unread} unread` : 'You’re all caught up'}
              </Text>
            </View>
            {items.length > 0 ? (
              <View style={{ marginBottom: 16 }}>
                <SegmentedControl
                  fill
                  accessibilityLabel="Notification filter"
                  value={filter}
                  onChange={setFilter}
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'unread', label: unread > 0 ? `Unread · ${unread}` : 'Unread' },
                  ]}
                />
              </View>
            ) : null}
            <ErrorText message={notifications.isError ? null : pull.error} />
          </>
        }
        ListEmptyComponent={
          notifications.isLoading ? (
            <LoadingView />
          ) : notifications.isError ? (
            <Card>
              <View style={{ alignItems: 'center', padding: 16 }}>
                <BellIcon size={28} color={t.error} />
                <Text accessibilityRole="alert" style={{ marginTop: 12, fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.error }}>
                  Couldn’t load your notifications
                </Text>
                <Text style={{ marginTop: 4, fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
                  Something went wrong while fetching them. Please try again.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Try loading notifications again"
                  hitSlop={8}
                  onPress={() => pull.onRefresh()}
                  style={{ marginTop: 4, paddingVertical: 8, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text style={{ fontSize: 14, fontWeight: '600', color: t.primary }}>
                    Try again
                  </Text>
                </Pressable>
              </View>
            </Card>
          ) : items.length > 0 && visible.length === 0 ? (
            <EmptyState icon={BellIcon} body="Nothing unread right now." />
          ) : (
            <EmptyState icon={BellIcon} body="No notifications yet. Activity from your clusters will show up here." />
          )
        }
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, padding: spacing.containerMargin, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={pull.refreshing}
            onRefresh={pull.onRefresh}
            tintColor={t.primary}
            colors={[t.primary]}
            progressBackgroundColor={t.surfaceContainer}
          />
        }
      />
      <RNModal visible={menuAt !== null} transparent animationType="fade" onRequestClose={() => setMenuAt(null)}>
        <View style={{ flex: 1 }}>
          <Pressable
            onPress={() => setMenuAt(null)}
            accessibilityLabel="Close notification options"
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          />
          {menuAt ? (
            <View
              accessibilityLabel="Notification options"
              style={{
                position: 'absolute',
                top: menuAt.top,
                left: menuAt.left,
                width: MENU_WIDTH,
                backgroundColor: t.surfaceRaised,
                borderWidth: 1,
                borderColor: t.outlineVariant,
                borderRadius: radii.xl,
                paddingVertical: 4,
                ...shadowShape,
                shadowColor: t.shadowColor,
              }}
            >
              <Pressable
                onPress={() => {
                  setMenuAt(null)
                  void markAll.mutateAsync()
                }}
                disabled={unread === 0 || markAll.isPending}
                accessibilityLabel="Mark all notifications read"
                accessibilityRole="button"
                accessibilityState={{ disabled: unread === 0 || markAll.isPending }}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 52, backgroundColor: pressed ? t.surfaceContainer : 'transparent', opacity: unread === 0 || markAll.isPending ? 0.5 : 1 })}
              >
                <ChecksIcon size={20} color={t.onSurfaceVariant} />
                <Text style={{ fontSize: 15, lineHeight: 20, color: t.onSurface }}>Mark all read</Text>
              </Pressable>
              <View style={{ height: 1, marginHorizontal: 16, backgroundColor: t.outlineVariant }} />
              <Pressable
                onPress={() => {
                  setMenuAt(null)
                  clearAll.reset()
                  setConfirmingClear(true)
                }}
                accessibilityLabel="Delete all notifications"
                accessibilityRole="button"
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 52, backgroundColor: pressed ? t.surfaceContainer : 'transparent' })}
              >
                <TrashIcon size={20} color={t.onSurfaceVariant} />
                <Text style={{ fontSize: 15, lineHeight: 20, color: t.onSurface }}>Delete all notifications</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </RNModal>
      <ConfirmDialog
        open={confirmingClear}
        onClose={() => setConfirmingClear(false)}
        title="Delete all notifications?"
        error={clearAll.error ? toErrorMessage(clearAll.error, 'Could not delete notifications. Please try again.') : null}
        confirmTitle="Delete all"
        confirmLoadingTitle="Deleting…"
        loading={clearAll.isPending}
        tone="error"
        onConfirm={() => clearAll.mutate(undefined, { onSuccess: () => setConfirmingClear(false) })}
      />
    </SafeAreaView>
  )
}

function NotificationRow({
  item,
  clusterName,
  onPress,
}: {
  item: MyNotification
  clusterName: string | null
  onPress: () => void
}) {
  const t = useTheme()
  const Icon = ICONS[item.type] ?? BellIcon
  const isUnread = item.read_at === null
  const body = clusterName ? (item.body ? `${clusterName} · ${item.body}` : clusterName) : item.body
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{
        flexDirection: 'row',
        gap: 16,
        backgroundColor: isUnread ? t.surfaceContainer : t.surfaceRaised,
        borderRadius: radii.xl,
        padding: 16,
        marginBottom: 8,
        minHeight: 44,
      }}
    >
      <View
        style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: isUnread ? t.primary : t.surfaceContainer, alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon size={20} color={isUnread ? t.onPrimary : t.onSurfaceVariant} />
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
          <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '600', color: t.onSurface }} numberOfLines={2} maxFontSizeMultiplier={1.4}>
            {item.title}
          </Text>
          <Text style={{ flexShrink: 0, fontSize: 12, lineHeight: 16, color: t.onSurfaceVariant }} numberOfLines={1} maxFontSizeMultiplier={1.4}>{timeAgo(item.created_at)}</Text>
        </View>
        {body ? (
          <Text style={{ marginTop: 2, fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }} numberOfLines={2}>
            {body}
          </Text>
        ) : null}
      </View>
      {isUnread ? (
        <View style={{ marginTop: 10, width: 8, height: 8, borderRadius: 4, backgroundColor: t.primary }} />
      ) : null}
    </Pressable>
  )
}
