import { describe, it, expect } from 'vitest'
import { CLINIC_HOURS, normalizeDoctorName, timeToMinutes, toLocalDate, getWeekStart, sortSlots } from './scheduling'

describe('normalizeDoctorName', () => {
  it('strips Dr. prefix and lowercases', () => {
    expect(normalizeDoctorName('Dr. Ana Reyes')).toBe('anareyes')
  })
  it('handles no prefix and punctuation', () => {
    expect(normalizeDoctorName('Marco-Santos')).toBe('marcosantos')
  })
  it('handles empty', () => {
    expect(normalizeDoctorName()).toBe('')
  })
})

describe('timeToMinutes', () => {
  it('converts AM/PM correctly', () => {
    expect(timeToMinutes('12:00 AM')).toBe(0)
    expect(timeToMinutes('12:00 PM')).toBe(720)
    expect(timeToMinutes('9:00 AM')).toBe(540)
    expect(timeToMinutes('2:30 PM')).toBe(870)
  })
  it('returns MAX_SAFE_INTEGER for invalid', () => {
    expect(timeToMinutes('not a time')).toBe(Number.MAX_SAFE_INTEGER)
  })
})

describe('toLocalDate', () => {
  it('formats local date', () => {
    const d = new Date(2026, 11, 5, 23, 59) // Dec 5 local
    expect(toLocalDate(d)).toBe('2026-12-05')
  })
})

describe('getWeekStart', () => {
  it('returns Sunday of the week', () => {
    const d = new Date(2026, 11, 9) // Wed Dec 9 2026
    const ws = getWeekStart(d)
    expect(ws.getDay()).toBe(0)
    expect(toLocalDate(ws)).toBe('2026-12-06')
  })
})

describe('sortSlots', () => {
  it('sorts chronologically', () => {
    expect(sortSlots(['2:00 PM', '9:00 AM', '12:00 PM'])).toEqual(['9:00 AM', '12:00 PM', '2:00 PM'])
  })
})

describe('CLINIC_HOURS', () => {
  it('has 14 entries', () => {
    expect(CLINIC_HOURS).toHaveLength(14)
  })
})
