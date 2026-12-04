import { useState } from 'react'
import { Info } from 'lucide-react'
import { cn } from '../lib/utils'

/** Small info icon that reveals a short explanation on hover, focus, or tap. */
export function InfoTip({ label, text, align = 'left' }: { label: string; text: string; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false)
  return (
    <span className="group relative inline-flex shrink-0">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setOpen(false)}
        className="rounded-full text-on-surface-variant transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        <Info className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />
      </button>
      <span
        role="tooltip"
        className={cn(
          'pointer-events-none absolute top-full z-10 mt-1 w-48 rounded-lg border border-outline-variant/60 bg-surface-container p-2.5 text-left text-xs font-normal leading-5 normal-case tracking-normal text-on-surface shadow-soft transition-opacity duration-200',
          align === 'right' ? 'right-0' : 'left-0',
          open ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100',
        )}
      >
        {text}
      </span>
    </span>
  )
}
