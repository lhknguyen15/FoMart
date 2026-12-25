import { renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { usePaymentNotice } from '../src/features/sales/hooks/usePayments'

const query = vi.hoisted(() => ({ data: [{ saleId: 'A', status: 'matched', version: '1' }], isFetchedAfterMount: true }))
vi.mock('@tanstack/react-query', () => ({ useQuery: () => query }))
vi.mock('../src/lib/feedback', () => ({ scanFeedback: vi.fn() }))

it('U05 does not announce an already matched sale when only its conflict flag changes', async () => {
  vi.useFakeTimers()
  try {
    const { result, rerender, unmount } = renderHook(usePaymentNotice)
    expect(result.current).toBeUndefined()
    query.data = [{ ...query.data[0], version: '2' }]
    rerender()
    await vi.advanceTimersByTimeAsync(1)
    rerender()
    expect(result.current).toBeUndefined()
    unmount()
  } finally {
    vi.useRealTimers()
  }
})
