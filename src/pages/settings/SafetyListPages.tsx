import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, Loader2 } from 'lucide-react'
import { useDocumentTitle } from '../../lib/use-document-title'
import { useMyBlocks, useMyMutes } from '../../features/moderation'
import { Avatar } from '../../components/Avatar'
import { MuteButton } from '../../components/MuteButton'
import { BlockButton } from '../../components/BlockButton'

type Row = { id: string; name: string; avatar: string | null | undefined; thumb?: string | null; action: ReactNode }

function SafetyListPage({
  title,
  intro,
  empty,
  errorText,
  query,
  rows,
}: {
  title: string
  intro: string
  empty: string
  errorText: string
  query: { isLoading: boolean; isError: boolean; refetch: () => unknown }
  rows: Row[]
}) {
  useDocumentTitle(title)
  return (
    <div className="mx-auto max-w-xl space-y-6 pt-2">
      <Link
        to="/settings"
        className="-ml-3 inline-flex items-center gap-2 self-start rounded-lg px-3 py-2 text-sm font-semibold text-primary transition-colors hover:bg-primary-container/15 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Back to settings
      </Link>
      <header>
        <h1 className="font-display text-3xl font-semibold text-on-surface">{title}</h1>
        <p className="mt-1 text-sm text-on-surface-variant">{intro}</p>
      </header>
      {query.isLoading ? (
        <p className="flex items-center gap-2 text-sm text-on-surface-variant">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading…
        </p>
      ) : query.isError ? (
        <div role="alert" className="flex items-center gap-3 rounded-xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-error">
          <span className="min-w-0 flex-1">{errorText}</span>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="min-h-[44px] shrink-0 rounded-lg px-3 py-2 text-[13px] font-semibold text-primary hover:underline"
          >
            Try again
          </button>
        </div>
      ) : rows.length === 0 ? (
        <p className="rounded-xl bg-surface-container/50 p-8 text-center text-sm text-on-surface-variant">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-4 rounded-xl border border-outline-variant/60 bg-surface px-4 py-2.5">
              <span className="flex min-w-0 items-center gap-3">
                <Avatar name={r.name} src={r.avatar} thumbSrc={r.thumb ?? r.avatar} className="h-8 w-8" textClassName="text-sm" />
                <span className="truncate text-sm text-on-surface">{r.name}</span>
              </span>
              {r.action}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function MutedMembersPage() {
  const mutes = useMyMutes()
  return (
    <SafetyListPage
      title="Muted members"
      intro="Muted members are hidden for you only. They are never told."
      empty="You haven’t muted anyone."
      errorText="Couldn’t load your muted members. Please try again."
      query={mutes}
      rows={(mutes.data ?? []).map((m) => {
        const name = m.display_name ?? 'Member'
        return {
          id: m.muted_user_id,
          name,
          avatar: m.avatar_url,
          thumb: m.avatar_thumb_url,
          action: <MuteButton targetUserId={m.muted_user_id} targetName={name} />,
        }
      })}
    />
  )
}

export function BlockedMembersPage() {
  const blocks = useMyBlocks()
  return (
    <SafetyListPage
      title="Blocked members"
      intro="You and a blocked member do not see each other’s messages, posts, comments, or signals. Neither person is told."
      empty="You haven’t blocked anyone."
      errorText="Couldn’t load your blocked members. Please try again."
      query={blocks}
      rows={(blocks.data ?? []).map((b) => {
        const name = b.display_name ?? 'Member'
        return {
          id: b.blocked_id,
          name,
          avatar: b.avatar_url,
          action: <BlockButton targetUserId={b.blocked_id} targetName={name} />,
        }
      })}
    />
  )
}
