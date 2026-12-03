import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import {
  AtSign,
  Bell,
  CalendarDays,
  CheckCheck,
  Flag,
  Heart,
  LockOpen,
  MailOpen,
  Megaphone,
  MessageCircle,
  MessageSquare,
  MessageSquareWarning,
  MoreVertical,
  PartyPopper,
  Phone,
  Scale,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react'
import { useDocumentTitle } from '../lib/use-document-title'
import { toErrorMessage } from '../lib/error'
import { cn } from '../lib/utils'
import {
  notificationTarget,
  timeAgo,
  useClearAllNotifications,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useMyNotifications,
  type MyNotification,
  type NotificationType,
} from '../features/notifications'
import { useMyClusters } from '../features/matching'

const MEETUP_TYPES: ReadonlySet<NotificationType> = new Set([
  'meetup_invite',
  'meetup_confirmed',
  'meetup_reminder_24h',
  'meetup_reminder_15m',
  'meetup_starting',
])

/** Cluster name for meetup rows so members in several clusters know which one. */
export function meetupClusterName(
  n: MyNotification,
  clusters: Map<string, string>,
): string | null {
  if (!MEETUP_TYPES.has(n.type)) return null
  if (!n.cluster_id) return null
  return clusters.get(n.cluster_id) ?? null
}

const ICONS: Record<NotificationType, typeof Bell> = {
  message: MessageSquare,
  mention: AtSign,
  reaction: Heart,
  vote_started: Scale,
  vote_result: Scale,
  cluster_formed: PartyPopper,
  invitation_received: MailOpen,
  signal_new: Megaphone,
  signal_reply: Megaphone,
  signal_status: Megaphone,
  replacement: UserPlus,
  unlocked: LockOpen,
  queue_update: Users,
  moderation_notice: ShieldCheck,
  post_comment: MessageCircle,
  post_like: Heart,
  report_new: Flag,
  appeal_new: MessageSquareWarning,
  meetup_invite: CalendarDays,
  meetup_confirmed: CalendarDays,
  meetup_reminder_24h: CalendarDays,
  meetup_reminder_15m: CalendarDays,
  meetup_starting: CalendarDays,
  incoming_call: Phone,
}

export function NotificationsPage() {
  useDocumentTitle('Notifications')
  const navigate = useNavigate()
  const notifications = useMyNotifications()
  const markRead = useMarkNotificationRead()
  const markAll = useMarkAllNotificationsRead()
  const clearAll = useClearAllNotifications()
  const [filter, setFilter] = useState<'all' | 'unread'>('all')
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuAbove, setMenuAbove] = useState(false)
  const menuWrapRef = useRef<HTMLDivElement>(null)

  const items = notifications.data ?? []
  const unread = items.filter((n) => n.read_at === null).length
  const visible = filter === 'unread' ? items.filter((n) => n.read_at === null) : items
  const clusters = useMyClusters(items.some((n) => MEETUP_TYPES.has(n.type)))
  const clusterNames = new Map(
    (clusters.data ?? []).map((c) => [c.cluster.id, c.cluster.name] as const),
  )

  useEffect(() => {
    if (!menuOpen) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [menuOpen])

  function toggleMenu() {
    if (menuOpen) {
      setMenuOpen(false)
      return
    }
    const wrap = menuWrapRef.current
    if (wrap) {
      const rect = wrap.getBoundingClientRect()
      const below = window.innerHeight - rect.bottom
      setMenuAbove(below < 120 && rect.top > below)
    } else {
      setMenuAbove(false)
    }
    setMenuOpen(true)
  }

  async function handleClick(n: MyNotification) {
    if (n.read_at === null) {
      markRead.mutate(n.id)
    }
    const target = notificationTarget(n)
    if (target) navigate(target.to)
  }

  // Runs right away, like the mobile menu; a failure shows above the list.
  function handleDeleteAll() {
    setMenuOpen(false)
    clearAll.mutate()
  }

  return (
    <div className="space-y-6">
      <header className="flex items-start justify-between gap-3 pt-2">
        <div>
          <h1 className="font-display text-3xl font-semibold text-on-surface">Notifications</h1>
          <p className="mt-1 text-sm text-on-surface-variant">
            {unread > 0 ? `${unread} unread` : 'You’re all caught up'}
          </p>
        </div>
        {items.length > 0 && (
          <div ref={menuWrapRef} className="relative">
            <button
              type="button"
              aria-label="More notification options"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={toggleMenu}
              className="grid h-12 w-12 place-items-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
            >
              <MoreVertical className="h-6 w-6" strokeWidth={2} aria-hidden />
            </button>
            {menuOpen && (
              <>
                <button
                  type="button"
                  aria-label="Close notification options"
                  className="fixed inset-0 z-10 cursor-default"
                  onClick={() => setMenuOpen(false)}
                  tabIndex={-1}
                />
                <div
                  role="menu"
                  aria-label="Notification options"
                  className={cn(
                    'absolute right-0 z-20 flex w-60 flex-col gap-1 rounded-xl bg-surface-lowest p-2 shadow-lift',
                    menuAbove ? 'bottom-full mb-2' : 'top-full mt-1',
                  )}
                >
                  <button
                    type="button"
                    role="menuitem"
                    disabled={markAll.isPending}
                    onClick={() => {
                      setMenuOpen(false)
                      markAll.mutate()
                    }}
                    className="flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-on-surface transition-colors hover:bg-surface-container disabled:opacity-50"
                  >
                    <CheckCheck className="h-4 w-4" strokeWidth={1.5} aria-hidden />
                    Mark all read
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={clearAll.isPending}
                    onClick={handleDeleteAll}
                    className="flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-error transition-colors hover:bg-error/10 disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden />
                    Delete all notifications
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </header>
      {clearAll.error && (
        <p role="alert" className="text-sm text-error">
          {toErrorMessage(clearAll.error, 'Could not delete notifications. Please try again.')}
        </p>
      )}

      {items.length > 0 ? (
        <div
          role="group"
          aria-label="Notification filter"
          className="flex rounded-pill bg-surface-container p-1"
        >
          <button
            type="button"
            aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
            className={cn(
              'min-h-[44px] flex-1 rounded-pill px-4 py-2 text-sm font-semibold transition-colors',
              filter === 'all'
                ? 'bg-surface-lowest text-on-surface shadow-soft dark:bg-surface-highest'
                : 'text-on-surface-variant hover:text-on-surface',
            )}
          >
            All
          </button>
          <button
            type="button"
            aria-pressed={filter === 'unread'}
            onClick={() => setFilter('unread')}
            className={cn(
              'min-h-[44px] flex-1 rounded-pill px-4 py-2 text-sm font-semibold transition-colors',
              filter === 'unread'
                ? 'bg-surface-lowest text-on-surface shadow-soft dark:bg-surface-highest'
                : 'text-on-surface-variant hover:text-on-surface',
            )}
          >
            Unread{unread > 0 ? ` · ${unread}` : ''}
          </button>
        </div>
      ) : null}

      {notifications.isLoading ? (
        <NotificationSkeleton />
      ) : notifications.isError ? (
        <div className="rounded-2xl border border-error/30 bg-error/10 p-10 text-center">
          <Bell className="mx-auto h-7 w-7 text-error" strokeWidth={1.5} aria-hidden />
          <p className="mt-3 text-sm font-semibold text-error">Couldn’t load your notifications</p>
          <p className="mt-1 text-sm text-on-surface-variant">
            Something went wrong while fetching them. Please try again.
          </p>
          <button
            type="button"
            onClick={() => {
              void notifications.refetch()
              void clusters.refetch()
            }}
            className="mt-3 rounded-lg px-3 py-2 text-[13px] font-semibold text-primary hover:underline min-h-[44px]"
          >
            Try again
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container/40 p-10 text-center">
          <Bell className="mx-auto h-7 w-7 text-on-surface-variant" strokeWidth={1.5} aria-hidden />
          <p className="mt-3 text-sm text-on-surface-variant">
            No notifications yet. Activity from your clusters will show up here.
          </p>
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container/40 p-10 text-center">
          <Bell className="mx-auto h-7 w-7 text-on-surface-variant" strokeWidth={1.5} aria-hidden />
          <p className="mt-3 text-sm text-on-surface-variant">
            You’re all caught up. Nothing unread right now.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {visible.map((n) => {
            const Icon = ICONS[n.type] ?? Bell
            const clusterName = meetupClusterName(n, clusterNames)
            const body = clusterName ? (n.body ? `${clusterName} · ${n.body}` : clusterName) : n.body
            return (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => void handleClick(n)}
                  className={cn(
                    'flex w-full items-start gap-4 rounded-2xl border p-4 text-left shadow-soft transition-colors hover:bg-surface-container/60',
                    n.read_at === null
                      ? 'border-primary/30 bg-primary-container/10'
                      : 'border-outline-variant/60 bg-surface',
                  )}
                >
                  <span
                    className={cn(
                      'grid h-10 w-10 shrink-0 place-items-center rounded-xl',
                      n.read_at === null
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface-container text-on-surface-variant',
                    )}
                  >
                    <Icon className="h-5 w-5" strokeWidth={1.5} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-sm font-semibold text-on-surface">{n.title}</span>
                      <span className="shrink-0 text-xs text-on-surface-variant">{timeAgo(n.created_at)}</span>
                    </span>
                    {body ? (
                      <span className="mt-0.5 block truncate text-sm text-on-surface-variant">{body}</span>
                    ) : null}
                  </span>
                  {n.read_at === null ? (
                    <span aria-label="Unread" className="mt-2.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                  ) : null}
                </button>
              </li>
            )
          })}
        </ul>
      )}

    </div>
  )
}

function NotificationSkeleton() {
  return (
    <ul className="space-y-2">
      {[0, 1, 2].map((i) => (
        <li key={i} className="flex animate-pulse items-start gap-4 rounded-2xl border border-outline-variant/60 bg-surface p-4">
          <span className="h-10 w-10 rounded-xl bg-surface-container" />
          <span className="flex-1 space-y-2">
            <span className="block h-4 w-1/2 rounded-full bg-surface-container" />
            <span className="block h-3 w-3/4 rounded-full bg-surface-container/70" />
          </span>
        </li>
      ))}
    </ul>
  )
}
