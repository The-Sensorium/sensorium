import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useAuth } from '../../app/auth-context'
import { useDocumentTitle } from '../../lib/use-document-title'
import { cn } from '../../lib/utils'
import {
  CLUSTER_APPEARANCE_IDS,
  CLUSTER_APPEARANCES,
  setClusterAppearance,
  useClusterAppearance,
  type ClusterAppearanceId,
} from '../../lib/cluster-appearance'

export function AppearanceView() {
  useDocumentTitle('Appearance')
  const { clusterId = '' } = useParams()
  const navigate = useNavigate()
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const stored = useClusterAppearance(clusterId)
  const [picked, setPicked] = useState<ClusterAppearanceId | null>(null)
  const pending = picked ?? stored

  function apply() {
    if (pending !== stored) setClusterAppearance(userId, clusterId, pending)
    navigate(`/cluster/${clusterId}`)
  }

  return (
    <section aria-labelledby="appearance-title" className="mx-auto w-full max-w-2xl space-y-4">
      <div>
        <h2 id="appearance-title" className="font-display text-xl font-semibold text-on-surface">
          Appearance
        </h2>
        <p className="mt-1 text-sm text-on-surface-variant">This only changes how this cluster looks to you.</p>
      </div>
      <div role="radiogroup" aria-label="Cluster theme" className="space-y-3">
        {CLUSTER_APPEARANCE_IDS.map((id) => {
          const meta = CLUSTER_APPEARANCES[id]
          const selected = pending === id
          return (
            // Each card carries its own theme, so the preview, border and
            // radio use that theme's tokens whatever the page is themed with.
            <div key={id} data-cluster-appearance={id}>
              <button
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`${meta.name} theme`}
                onClick={() => setPicked(id)}
                className={cn(
                  'flex w-full flex-col gap-3 rounded-xl bg-surface-container p-4 text-left transition-colors sm:flex-row sm:items-center',
                  selected ? 'ring-2 ring-primary' : 'ring-1 ring-outline-variant hover:ring-outline',
                )}
              >
                <span
                  aria-hidden
                  className="flex w-full shrink-0 flex-col gap-1.5 rounded-md border border-outline-variant bg-background p-2.5 sm:w-[120px]"
                >
                  <span className="h-[18px] w-[72px] rounded-[10px] bg-surface-container" />
                  <span className="h-[18px] w-16 self-end rounded-[10px] bg-chat-outgoing" />
                </span>
                <span className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold text-on-surface">{meta.name}</span>
                    <span className="mt-1 block text-sm text-on-surface-variant">{meta.description}</span>
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      'grid h-6 w-6 shrink-0 place-items-center rounded-full border-2',
                      selected ? 'border-primary' : 'border-outline-variant',
                    )}
                  >
                    {selected && <span className="h-3 w-3 rounded-full bg-primary" />}
                  </span>
                </span>
              </button>
            </div>
          )
        })}
      </div>
      <button
        type="button"
        onClick={apply}
        disabled={!userId}
        className="inline-flex min-h-[48px] w-full items-center justify-center rounded-pill bg-primary px-5 py-3 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-60"
      >
        Apply theme
      </button>
    </section>
  )
}
