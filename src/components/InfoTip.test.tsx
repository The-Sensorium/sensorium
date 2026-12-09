import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { InfoTip } from './InfoTip'

describe('InfoTip', () => {
  it('exposes the explanation through a labelled control', () => {
    render(<InfoTip label="Why this matters" text="Because reasons" />)
    const button = screen.getByRole('button', { name: 'Why this matters' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('tooltip')).toHaveTextContent('Because reasons')
  })

  it('toggles the tooltip on click and closes on blur', () => {
    render(<InfoTip label="More" text="Details" />)
    const button = screen.getByRole('button', { name: 'More' })

    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(button)
    fireEvent.blur(button)
    expect(button).toHaveAttribute('aria-expanded', 'false')
  })

  it('supports right alignment', () => {
    render(<InfoTip label="More" text="Details" align="right" />)
    expect(screen.getByRole('tooltip').className).toContain('right-0')
  })
})
