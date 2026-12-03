import { Link } from 'react-router'
import { MessagesSquare, Users } from 'lucide-react'
import type { MyCluster } from '../features/matching'
import { isCreatedCluster } from '../features/created-clusters'
import { modeInfo } from '../lib/modes'
import { cn } from '../lib/utils'
import { useClusterAppearance } from '../lib/cluster-appearance'

export function ClusterCard({ item, unreadCount }: { item: MyCluster; unreadCount?: number }) {
  const { cluster } = item
  const info = modeInfo(cluster.matching_mode)
  const count = unreadCount ?? 0
  const created = isCreatedCluster(cluster)
  const appearance = useClusterAppearance(cluster.id)
  const themed = appearance !== 'default'
  const ModeIcon = created ? Users : info.icon

  return (
    // The card carries the cluster's own theme, so a themed cluster reads as
    // its tinted surface and accent here too.
    <Link
      to={`/cluster/${cluster.id}`}
      data-e2e={`cluster-card-${cluster.id}`}
      data-cluster-appearance={themed ? appearance : undefined}
      aria-label={
        count > 0
          ? `Open ${cluster.name}, ${count} unread ${count === 1 ? 'message' : 'messages'}`
          : `Open ${cluster.name}`
      }
      className={cn(
        'block min-w-0 rounded-xl p-4 shadow-soft transition-shadow hover:shadow-lift focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
        themed ? 'bg-surface' : 'bg-surface-container',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="flex min-w-0 items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
          <ModeIcon className="h-5 w-5 shrink-0" strokeWidth={1.5} aria-hidden />
          <span className="truncate">{created ? 'Created cluster' : info.label}</span>
        </p>
        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 rounded-pill bg-surface-lowest px-3 py-1.5 text-xs font-semibold text-on-surface-variant',
            themed && 'border border-outline-variant',
          )}
        >
          <Users className="h-5 w-5" strokeWidth={1.5} aria-hidden />
          {item.memberCount} members
        </span>
      </div>
      <div className="mt-3 flex min-h-[48px] items-center gap-3">
        <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface-lowest">
          <MessagesSquare
            className={cn('h-[22px] w-[22px]', count > 0 ? 'text-primary' : 'text-on-surface-variant')}
            strokeWidth={1.5}
            aria-hidden
          />
          {count > 0 && (
            <span
              data-e2e={`cluster-unread-badge-${cluster.id}`}
              aria-hidden
              className="absolute -right-1 -top-1 grid min-h-[20px] min-w-[20px] place-items-center rounded-full bg-error px-1 text-[11px] font-semibold leading-4 text-on-error"
            >
              {count > 9 ? '9+' : count}
            </span>
          )}
        </span>
        <h3 className="min-w-0 flex-1 truncate text-lg font-semibold text-on-surface">{cluster.name}</h3>
      </div>
    </Link>
  )
}
