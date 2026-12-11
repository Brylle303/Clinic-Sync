import { describe, it, expect, vi, afterEach } from 'vitest'
import { toLocalDate, todayLocal } from './dates'

describe('dates', () => {
  afterEach(() => vi.useRealTimers())

  it('toLocalDate formats', () => {
    expect(toLocalDate(new Date(2026, 0, 5))).toBe('2026-01-05')
  })

  it('todayLocal matches local date (not UTC)', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 30, 23, 30)) // 11:30pm local
    const expected = '2026-12-30'
    expect(todayLocal()).toBe(expected)
  })
})
