import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { InfoTip } from '../../../components/InfoTip'
import { cn } from '../../../lib/utils'

import { TONE_TEXT, type SignalTone } from './signal-tone'

/** One fact about a person, tinted by how much it should worry the reviewer. Render inside a PersonCard column. */
export function Signal({
  tone = 'neutral',
  icon: Icon,
  info,
  role,
  children,
}: {
  tone?: SignalTone
  icon?: LucideIcon
  info?: string
  role?: 'alert'
  children: ReactNode
}) {
  return (
    <li role={role} className={cn('flex items-start gap-2 text-sm', TONE_TEXT[tone], tone !== 'neutral' && 'font-medium')}>
      {Icon ? <Icon className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden /> : null}
      <span className="min-w-0">{children}</span>
      {info ? (
        <span className="mt-0.5">
          <InfoTip label="More about this" text={info} />
        </span>
      ) : null}
    </li>
  )
}

/**
 * One row of PeopleCard. Rows share the card's columns through subgrid (name, clusters, notable
 * facts), so both people line up. Notes only hold facts worth a reviewer's attention.
 */
export function PersonCard({
  icon: Icon,
  label,
  name,
  href,
  clusters,
  notes,
}: {
  icon: LucideIcon
  label: string
  name: string
  href?: string | null
  clusters?: ReactNode
  notes?: ReactNode
}) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-y-2 px-4 py-3 md:col-span-3 md:grid-cols-subgrid md:items-center">
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-xs text-on-surface-variant">
          <Icon className="h-3.5 w-3.5 text-primary" strokeWidth={1.75} aria-hidden />
          {label}
        </p>
        <p className="mt-0.5 truncate text-base font-semibold">
          {href ? (
            <Link to={href} className="text-primary hover:underline">
              {name}
            </Link>
          ) : (
            <span className="text-on-surface">{name}</span>
          )}
        </p>
      </div>
      <ul className="min-w-0">{clusters}</ul>
      <ul className="flex min-w-0 flex-wrap gap-x-6 gap-y-1">{notes}</ul>
    </div>
  )
}

/** Holds the PersonCard rows and owns their shared columns. */
export function PeopleCard({ children }: { children: ReactNode }) {
  return (
    <section
      aria-label="People"
      className="divide-y divide-outline-variant/40 rounded-lg border border-outline-variant/60 bg-surface md:grid md:grid-cols-[minmax(8rem,12rem)_minmax(0,max-content)_minmax(0,1fr)] md:gap-x-8"
    >
      {children}
    </section>
  )
}
