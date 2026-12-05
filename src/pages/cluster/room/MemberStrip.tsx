import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { cn } from '../../../lib/utils'
import { Avatar } from '../../../components/Avatar'

type StripMember = {
  id: string
  display_name: string
  avatar_url: string | null
  avatar_thumb_url?: string | null
}

export function MemberStrip({
  members,
  userId,
  clusterId,
}: {
  members: readonly StripMember[]
  userId: string | null
  clusterId: string
}) {
  return (
    <>
      {/* Desktop keeps the full "who's here" card; mobile uses the compact
        native-style avatar pill below. */}
      <section
        aria-label="Who is in the cluster"
        className="hidden shrink-0 rounded-2xl border border-outline-variant/60 bg-surface px-4 py-3 shadow-soft lg:block"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h2 className="font-display text-sm font-semibold text-on-surface">
            <Link
              to="members"
              className="inline-flex items-baseline gap-2 whitespace-nowrap rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              In the cluster
            </Link>
          </h2>
          <ul className="flex flex-wrap items-center gap-2">
            {members.map((m) => {
              const isMe = m.id === userId
              return (
                <li key={m.id}>
                  <Link
                    to={`/profile/${m.id}?cluster=${clusterId}`}
                    title={`${m.display_name}${isMe ? ' (you)' : ''}`}
                    className="relative block"
                  >
                    <Avatar
                      name={m.display_name}
                      src={m.avatar_url}
                      thumbSrc={m.avatar_thumb_url ?? m.avatar_url}
                      className={cn('h-7 w-7', isMe && 'ring-2 ring-primary')}
                      textClassName="text-xs"
                    />
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      </section>
      {/* Compact member strip - mobile only, mirrors the native app: a slim
        horizontal avatar pill that links to members. Hidden while the iOS
        keyboard is open so the composer docks above the keys. */}
      <section
        aria-label="Who is in the cluster"
        className="shrink-0 lg:hidden max-lg:[html.keyboard-open_&]:hidden"
      >
        <Link
          to="members"
          aria-label="View all members"
          className="flex items-center gap-2 overflow-hidden rounded-full border border-outline-variant/60 bg-surface py-1.5 pl-3 pr-2 shadow-soft"
        >
          <span className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
            {members.slice(0, 8).map((m) => {
              const isMe = m.id === userId
              return (
                <span
                  key={m.id}
                  title={`${m.display_name}${isMe ? ' (you)' : ''}`}
                  className="relative block shrink-0 p-[2px]"
                >
                  <Avatar
                    name={m.display_name}
                    src={m.avatar_url}
                    thumbSrc={m.avatar_thumb_url ?? m.avatar_url}
                    className={cn('h-6 w-6', isMe && 'ring-2 ring-primary')}
                    textClassName="text-[10px]"
                  />
                </span>
              )
            })}
          </span>
          <span className="flex shrink-0 items-center gap-1 text-xs text-on-surface-variant">
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />
          </span>
        </Link>
      </section>
    </>
  )
}
