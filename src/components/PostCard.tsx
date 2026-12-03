import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Check, Copy, Flag, Heart, Loader2, MessageSquare, MoreVertical, Pencil, Trash2 } from 'lucide-react'
import { useAuth } from '../app/auth-context'
import { Avatar } from './Avatar'
import { LinkifiedText } from './LinkifiedText'
import { PostMedia } from './PostMedia'
import { Modal } from './Modal'
import { ReportModal } from './ReportModal'
import { useDeletePost, useEditPost, type Post } from '../features/posts'
import { toErrorMessage } from '../lib/error'
import { cn } from '../lib/utils'
import { formatPostAge, formatPostTimestamp } from '../pages/cluster/room/format'

export function PostCard({
  post,
  clusterId,
  author,
  likeCount,
  likedByMe,
  commentCount,
  onLike,
  onDeleted,
  clusterName,
  compact,
}: {
  post: Post
  clusterId: string
  author: { id: string; display_name: string; avatar_url: string | null; avatar_thumb_url?: string | null } | undefined
  likeCount: number
  likedByMe: boolean
  commentCount: number
  onLike: (postId: string) => void
  onDeleted?: () => void
  clusterName?: string
  compact?: boolean
}) {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const isMine = post.author_id === userId

  const wrapRef = useRef<HTMLDivElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuAbove, setMenuAbove] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(post.content ?? '')
  const [titleDraft, setTitleDraft] = useState(post.title ?? '')
  const [editError, setEditError] = useState<string | null>(null)
  const [reportOpen, setReportOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  const edit = useEditPost(clusterId)
  const del = useDeletePost(clusterId)
  const navigate = useNavigate()

  const hasMedia = Boolean(post.image_url || post.gif_url)
  const bodyRef = useRef<HTMLParagraphElement>(null)
  const [bodyOverflows, setBodyOverflows] = useState(false)

  useEffect(() => {
    if (!compact || hasMedia || !post.content) {
      setBodyOverflows(false)
      return
    }
    const el = bodyRef.current
    if (!el) {
      setBodyOverflows(false)
      return
    }
    const update = () => setBodyOverflows(el.scrollHeight > el.clientHeight + 1)
    update()
    window.addEventListener('resize', update)
    if (typeof ResizeObserver === 'undefined') {
      return () => window.removeEventListener('resize', update)
    }
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => {
      window.removeEventListener('resize', update)
      observer.disconnect()
    }
  }, [compact, hasMedia, post.content, post.id])

  function handleCardClick(e: MouseEvent) {
    const el = e.target as HTMLElement
    if (el.closest('button, a, [role="menu"], [role="dialog"], input, textarea, select')) return
    void navigate(`/posts/${post.id}`)
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/posts/${post.id}`)
    } catch {
      // Clipboard may be unavailable (e.g. denied permission); still give feedback.
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  function toggleMenu() {
    const wrap = wrapRef.current
    if (wrap) {
      const rect = wrap.getBoundingClientRect()
      setMenuAbove(rect.top > window.innerHeight - rect.bottom)
    } else {
      setMenuAbove(false)
    }
    setMenuOpen((o) => !o)
  }

  async function handleDelete() {
    setDeleteError(null)
    try {
      await del.mutateAsync(post.id)
      setConfirmOpen(false)
      onDeleted?.()
    } catch (e) {
      setDeleteError(toErrorMessage(e, 'Could not delete your post. Try again.'))
    }
  }

  async function handleEdit() {
    const content = draft.trim()
    if (!content || edit.isPending) return
    setEditError(null)
    try {
      await edit.mutateAsync({ postId: post.id, content, title: titleDraft.trim() || null })
      setEditing(false)
    } catch (e) {
      setEditError(toErrorMessage(e, 'Could not edit your post. Try again.'))
    }
  }

  // Feeds show a short age; the detail view keeps the exact date and time.
  const fullTimestamp = formatPostTimestamp(post.created_at)
  const shownTime = compact ? formatPostAge(post.created_at) : fullTimestamp
  const authorName = author?.display_name ?? 'Member'

  return (
    <article
      onClick={handleCardClick}
      className="relative cursor-pointer rounded-xl bg-surface-lowest p-4 shadow-soft"
    >
      <Link to={`/posts/${post.id}`} className="block rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
        {/* Right padding leaves room for the actions button in the corner. */}
        <div className="flex items-center gap-3 pr-10">
          <Avatar
            name={authorName}
            src={author?.avatar_url}
            thumbSrc={author?.avatar_thumb_url ?? author?.avatar_url}
            className="h-10 w-10"
            textClassName="text-sm"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] leading-5 text-on-surface">
              <span className="font-semibold">{authorName}</span>
              {isMine && <span className="text-[13px] text-on-surface-variant"> (you)</span>}
            </p>
            <p className="mt-0.5 truncate text-[13px] leading-[18px] text-on-surface-variant">
              {clusterName && (
                <>
                  <span className="font-semibold text-primary">{clusterName}</span>
                  {' · '}
                </>
              )}
              <time dateTime={post.created_at} title={fullTimestamp}>
                {shownTime}
              </time>
              {post.edited_at && ' · edited'}
            </p>
          </div>
        </div>
        {post.title && (
          <h3
            className={cn(
              'mt-3 font-display text-[17px] font-semibold leading-6 tracking-[-0.2px] text-on-surface',
              compact && 'line-clamp-2',
            )}
          >
            {post.title}
          </h3>
        )}
        {post.content && !(compact && hasMedia) && (
          <div className={cn('relative', post.title ? 'mt-1' : 'mt-3')}>
            <p
              ref={bodyRef}
              className={cn('whitespace-pre-wrap text-[15px] leading-[22px] text-on-surface', compact && 'line-clamp-5')}
            >
              <LinkifiedText text={post.content} />
            </p>
            {/* The card is the link to the full post, so "more" is a cue at the
                end of the last line, not a second control. */}
            {compact && bodyOverflows && (
              <span
                aria-hidden
                className="absolute bottom-0 right-0 bg-surface-lowest pl-1 text-[15px] font-semibold leading-[22px] text-primary"
              >
                <span className="font-normal text-on-surface">… </span>more
              </span>
            )}
          </div>
        )}
        <PostMedia imageUrl={post.image_url} gifUrl={post.gif_url} alt={post.content ?? 'Post media'} compact={compact} />
      </Link>

      {/* Like and Comment are spaced evenly across the card. */}
      <div className="-mb-2 mt-2 flex justify-evenly">
        <button
          type="button"
          aria-pressed={likedByMe}
          aria-label={`Like post, ${likeCount}`}
          onClick={() => onLike(post.id)}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-pill px-4 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-high"
        >
          <Heart
            className={cn('h-[22px] w-[22px] transition-transform active:scale-90', likedByMe && 'text-like')}
            strokeWidth={2.25}
            aria-hidden
            {...(likedByMe ? { fill: 'currentcolor' } : {})}
          />
          Like · {likeCount}
        </button>
        <span
          aria-label={`${commentCount} comments`}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 px-4 text-sm font-semibold text-on-surface-variant"
        >
          <MessageSquare className="h-[22px] w-[22px]" strokeWidth={2.25} aria-hidden />
          Comment · {commentCount}
        </span>
      </div>

      <div ref={wrapRef} className="absolute right-1 top-3">
        <button
          type="button"
          aria-label="Post actions"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={toggleMenu}
          className="grid h-12 w-12 place-items-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
        >
          <MoreVertical className="h-5 w-5" strokeWidth={2.25} aria-hidden />
        </button>
        {menuOpen && (
          <>
            <button
              type="button"
              aria-label="Close post actions"
              className="fixed inset-0 z-10 cursor-default"
              onClick={() => setMenuOpen(false)}
              tabIndex={-1}
            />
            <div
              role="menu"
              aria-label="Post actions"
              className={cn(
                'absolute right-0 z-20 flex w-40 flex-col gap-1 rounded-xl bg-surface-lowest p-2 shadow-lift',
                menuAbove ? 'bottom-full mb-1' : 'top-full mt-1',
              )}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleCopy()}
                className="flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-on-surface transition-colors hover:bg-surface-container sm:min-h-0 sm:py-2"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-primary" strokeWidth={1.5} aria-hidden />
                ) : (
                  <Copy className="h-4 w-4" strokeWidth={1.5} aria-hidden />
                )}
                {copied ? 'Copied!' : 'Copy link'}
              </button>
              {isMine ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setEditing(true)
                      setMenuOpen(false)
                    }}
                    className="flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-on-surface transition-colors hover:bg-surface-container sm:min-h-0 sm:py-2"
                  >
                    <Pencil className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Edit
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false)
                      setConfirmOpen(true)
                    }}
                    className="flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-on-surface transition-colors hover:bg-surface-container sm:min-h-0 sm:py-2"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Delete
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setReportOpen(true)
                    setMenuOpen(false)
                  }}
                  className="flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-error transition-colors hover:bg-error/10 sm:min-h-0 sm:py-2"
                >
                  <Flag className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Report
                </button>
              )}
            </div>
          </>
        )}
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => {
          if (!del.isPending) setConfirmOpen(false)
        }}
        title="Delete post?"
      >
        <p className="mt-3 text-sm text-on-surface-variant">
          This removes your post from the cluster. This action can't be undone.
        </p>
        {deleteError && (
          <p role="alert" className="mt-3 text-sm text-error">
            {deleteError}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmOpen(false)}
            disabled={del.isPending}
            className="min-h-[44px] rounded-pill px-5 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleDelete()}
            disabled={del.isPending}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-pill bg-error px-5 py-3 text-sm font-semibold text-on-error transition-colors hover:opacity-90 disabled:opacity-60"
          >
            {del.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {del.isPending ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </Modal>

      <Modal open={editing} onClose={() => setEditing(false)} title="Edit post">
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            void handleEdit()
          }}
        >
          <label htmlFor="edit-post-title" className="sr-only">
            Edit post title
          </label>
          <input
            id="edit-post-title"
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            maxLength={200}
            placeholder="Post title (optional)"
            className="w-full rounded-xl border border-outline-variant/70 bg-surface-lowest px-4 py-2.5 text-base font-semibold leading-6 text-on-surface outline-none transition-colors placeholder:font-normal placeholder:text-on-surface-variant/60 focus:border-primary sm:text-sm"
          />
          <label htmlFor="edit-post" className="sr-only">
            Edit post
          </label>
          <textarea
            id="edit-post"
            rows={4}
            maxLength={2000}
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="w-full resize-none rounded-xl border border-outline-variant/70 bg-surface-lowest px-4 py-3 text-base leading-6 text-on-surface outline-none transition-colors placeholder:text-on-surface-variant/60 focus:border-primary sm:text-sm"
          />
          {editError && (
            <p role="alert" className="text-xs text-error">
              {editError}
            </p>
          )}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="min-h-[44px] rounded-pill px-5 py-2.5 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!draft.trim() || edit.isPending}
              className="min-h-[48px] rounded-pill bg-primary px-5 py-3 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-60"
            >
              {edit.isPending ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>

      {author && (
        <ReportModal
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          clusterId={clusterId}
          target={{ id: author.id, name: author.display_name }}
          contentTarget={{ kind: 'post', id: post.id }}
        />
      )}
    </article>
  )
}
