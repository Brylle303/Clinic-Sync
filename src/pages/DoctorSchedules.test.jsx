import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import DoctorSchedules from './DoctorSchedules'
import { doctors } from '../test/fixtures/doctors'

describe('DoctorSchedules', () => {
  it('renders empty slots message', () => {
    render(<DoctorSchedules myDoctor={doctors[2]} onUpdateSlots={vi.fn()} onToggleBlockDay={vi.fn()} />)
    expect(screen.getByText('No slots assigned. Patients cannot book this doctor.')).toBeInTheDocument()
  })

  it('adds a slot', async () => {
    const onUpdateSlots = vi.fn()
    const user = userEvent.setup()
    render(<DoctorSchedules myDoctor={doctors[0]} onUpdateSlots={onUpdateSlots} onToggleBlockDay={vi.fn()} />)
    await user.click(screen.getByText('Add Time Slot'))
    expect(onUpdateSlots).toHaveBeenCalled()
    const [id, slots] = onUpdateSlots.mock.calls[0]
    expect(id).toBe(doctors[0].id)
    expect(slots).toContain('09:00 AM') // newSlot default
  })

  it('removes a slot', async () => {
    const onUpdateSlots = vi.fn()
    const user = userEvent.setup()
    render(<DoctorSchedules myDoctor={doctors[0]} onUpdateSlots={onUpdateSlots} onToggleBlockDay={vi.fn()} />)
    // remove first slot badge's remove button
    const removeBtns = screen.getAllByTitle('Remove Slot')
    await user.click(removeBtns[0])
    expect(onUpdateSlots).toHaveBeenCalled()
    const [id, slots] = onUpdateSlots.mock.calls[0]
    expect(id).toBe(doctors[0].id)
    expect(slots).not.toContain(doctors[0].slots[0])
  })

  it('blocks a date', async () => {
    const onToggleBlockDay = vi.fn()
    const user = userEvent.setup()
    render(<DoctorSchedules myDoctor={doctors[0]} onUpdateSlots={vi.fn()} onToggleBlockDay={onToggleBlockDay} />)
    await user.click(screen.getByText('Block Date'))
    expect(onToggleBlockDay).toHaveBeenCalled()
    const [id, date, wasBlocked] = onToggleBlockDay.mock.calls[0]
    expect(id).toBe(doctors[0].id)
    expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(wasBlocked).toBe(false)
  })

  it('shows blocked dates list and unblocks', async () => {
    const onToggleBlockDay = vi.fn()
    const user = userEvent.setup()
    const doc = { ...doctors[1] } // has blocked_dates
    render(<DoctorSchedules myDoctor={doc} onUpdateSlots={vi.fn()} onToggleBlockDay={onToggleBlockDay} />)
    expect(screen.getByText(/Blocked Dates/)).toBeInTheDocument()
    expect(screen.getByText('Dec 2, 2026')).toBeInTheDocument()

    await user.click(screen.getByTitle('Unblock Date'))
    expect(onToggleBlockDay).toHaveBeenCalledWith(doc.id, '2026-12-02', true)
  })

  it('shows a message when the account has no linked doctor profile', () => {
    render(<DoctorSchedules myDoctor={null} onUpdateSlots={vi.fn()} onToggleBlockDay={vi.fn()} />)
    expect(screen.getByText('No doctor profile is linked to this account. Please contact clinic management.')).toBeInTheDocument()
    expect(screen.queryByText('Add Time Slot')).not.toBeInTheDocument()
  })
})
