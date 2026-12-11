import { describe, it, expect } from 'vitest'
import { isSlotBooked, isDateBlocked, isRescheduleConflict, groupBookingsByDate } from './bookingRules'

const doctors = [{ id: 1, blocked_dates: ['2026-12-02'] }]
const bookings = [
  { id: 10, doctor_id: 1, date: '2026-11-30', slot: '9:00 AM' },
  { id: 11, doctor_id: 1, date: '2026-11-30', slot: '10:00 AM' },
]

describe('isSlotBooked', () => {
  it('true when exists', () => {
    expect(isSlotBooked(bookings, 1, '2026-11-30', '9:00 AM')).toBe(true)
  })
  it('false otherwise', () => {
    expect(isSlotBooked(bookings, 1, '2026-11-30', '11:00 AM')).toBe(false)
  })
  it('handles null bookings', () => {
    expect(isSlotBooked(null, 1, '2026-11-30', '9:00 AM')).toBe(false)
  })
})

describe('isDateBlocked', () => {
  it('true when blocked', () => {
    expect(isDateBlocked(doctors, 1, '2026-12-02')).toBe(true)
  })
  it('false otherwise', () => {
    expect(isDateBlocked(doctors, 1, '2026-12-03')).toBe(false)
  })
  it('false for unknown doctor', () => {
    expect(isDateBlocked(doctors, 99, '2026-12-02')).toBe(false)
  })
})

describe('isRescheduleConflict', () => {
  it('true when another booking takes slot', () => {
    expect(isRescheduleConflict(bookings, 10, 1, '2026-11-30', '10:00 AM')).toBe(true)
  })
  it('false for same booking (its own slot)', () => {
    expect(isRescheduleConflict(bookings, 10, 1, '2026-11-30', '9:00 AM')).toBe(false)
  })
  it('false for free slot', () => {
    expect(isRescheduleConflict(bookings, 10, 1, '2026-11-30', '11:00 AM')).toBe(false)
  })
})

describe('groupBookingsByDate', () => {
  it('groups', () => {
    const g = groupBookingsByDate(bookings)
    expect(Object.keys(g)).toEqual(['2026-11-30'])
    expect(g['2026-11-30']).toHaveLength(2)
  })
  it('empty for null', () => {
    expect(groupBookingsByDate(null)).toEqual({})
  })
})
