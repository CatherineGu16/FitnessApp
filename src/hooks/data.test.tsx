import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useToday } from './data'

afterEach(() => vi.useRealTimers())

describe('useToday', () => {
  it('flips exactly at local midnight, not up to a minute later', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    vi.setSystemTime(new Date(2026, 11, 1, 23, 59, 58))
    const { result } = renderHook(() => useToday())
    expect(result.current).toBe('2026-12-01')
    act(() => void vi.advanceTimersByTime(1_000))
    expect(result.current).toBe('2026-12-01')
    act(() => void vi.advanceTimersByTime(1_100))
    expect(result.current).toBe('2026-12-02')
  })

  it('catches up when the app returns to the foreground after timers were paused', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    vi.setSystemTime(new Date(2026, 11, 1, 22, 0))
    const { result } = renderHook(() => useToday())
    // The phone slept through midnight without running timers.
    vi.setSystemTime(new Date(2026, 11, 2, 7, 0))
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    expect(result.current).toBe('2026-12-02')
  })
})
