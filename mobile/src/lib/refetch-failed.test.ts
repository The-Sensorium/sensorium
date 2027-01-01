import { expect, it, vi } from 'vitest'
import { refetchFailed } from './refetch-failed'

it('retries failed queries every time, even while another one hangs', () => {
  const failed = { isError: true, refetch: vi.fn(() => new Promise(() => {})) }
  const hanging = { isError: false, refetch: vi.fn() }
  refetchFailed([hanging, failed])
  refetchFailed([hanging, failed])
  expect(failed.refetch).toHaveBeenCalledTimes(2)
  expect(hanging.refetch).not.toHaveBeenCalled()
})
