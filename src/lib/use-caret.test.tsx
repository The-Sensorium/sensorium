import { Suspense, use, useRef, useState } from 'react'
import { describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useCaret } from './use-caret'

const never = new Promise<never>(() => {})

function Pending(): never {
  return use(never)
}

function Field() {
  const ref = useRef<HTMLTextAreaElement>(null)
  const [value, setValue] = useState('hi there')
  const moveCaret = useCaret(ref)
  return (
    <>
      <textarea ref={ref} aria-label="Field" value={value} onChange={(e) => setValue(e.target.value)} />
      <button
        type="button"
        onClick={() => {
          setValue('hi @Rio there')
          moveCaret(8)
        }}
      >
        Insert
      </button>
    </>
  )
}

function Page({ pending }: { pending: boolean }) {
  return (
    <Suspense fallback={<p>Loading</p>}>
      <Field />
      {pending && <Pending />}
    </Suspense>
  )
}

const field = () => screen.getByLabelText('Field') as HTMLTextAreaElement
const insert = () => fireEvent.click(screen.getByRole('button', { name: 'Insert' }))

describe('useCaret', () => {
  it('moves the caret and focuses the field in the same commit as the new text', () => {
    render(<Page pending={false} />)
    insert()
    expect(field()).toHaveValue('hi @Rio there')
    expect(field().selectionStart).toBe(8)
    expect(field().selectionEnd).toBe(8)
    expect(field()).toHaveFocus()
  })

  it('applies a repeated request for the same position again', () => {
    render(<Page pending={false} />)
    insert()
    field().setSelectionRange(0, 0)
    insert()
    expect(field().selectionStart).toBe(8)
  })

  it('does not replay a past request when a Suspense boundary hides and shows the field', async () => {
    const { rerender } = render(<Page pending={false} />)
    insert()
    field().setSelectionRange(2, 2)
    field().blur()

    await act(async () => rerender(<Page pending />))
    expect(screen.getByText('Loading')).toBeInTheDocument()
    await act(async () => rerender(<Page pending={false} />))

    expect(screen.queryByText('Loading')).not.toBeInTheDocument()
    expect(field()).toHaveValue('hi @Rio there')
    expect(field().selectionStart).toBe(2)
    expect(field()).not.toHaveFocus()
  })
})
