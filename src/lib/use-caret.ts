import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react'

/**
 * Moves the caret of a controlled textarea after its value is replaced from
 * code (e.g. inserting a mention). Call the returned function in the same event
 * as the value update: the caret then moves in the same commit as the new text,
 * before the next keystroke. Deferring it to a later frame would pull the caret
 * back behind anything typed in between and scramble the text.
 *
 * Each request applies once. React re-runs layout effects when a Suspense
 * boundary shows a hidden tree again, which must not replay an old position.
 */
export function useCaret(ref: RefObject<HTMLTextAreaElement | null>) {
  const [caret, setCaret] = useState<{ position: number } | null>(null)
  const appliedRef = useRef(caret)

  useLayoutEffect(() => {
    const el = ref.current
    if (!caret || !el || appliedRef.current === caret) return
    appliedRef.current = caret
    el.setSelectionRange(caret.position, caret.position)
    el.focus()
  }, [caret, ref])

  return useCallback((position: number) => setCaret({ position }), [])
}
