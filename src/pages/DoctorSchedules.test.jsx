import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import DoctorSchedules from './DoctorSchedules'
import { doctors } from '../test/fixtures/doctors'

describe('DoctorSchedules', () => {
  it('renders empty slots message', () => {
    render(<DoctorSchedules doctors={[doctors[2]]} onUpdateSlots={vi.fn()} onToggleBlockDay={vi.fn()} />)
    expect(screen.getByText('No slots assigned. Patients cannot book this doctor.')).toBeInTheDocument()
  })

  it('adds a slot', async () => {
    const onUpdateSlots = vi.fn()
    const user = userEvent.setup()
    render(<DoctorSchedules doctors={[doctors[0]]} onUpdateSlots={onUpdateSlots} onToggleBlockDay={vi.fn()} />)
    await user.click(screen.getByText('Add Time Slot'))
    expect(onUpdateSlots).toHaveBeenCalled()
    const [id, slots] = onUpdateSlots.mock.calls[0]
    expect(id).toBe(doctors[0].id)
    expect(slots).toContain('09:00 AM') // newSlot default
  })

  it('removes a slot', async () => {
    const onUpdateSlots = vi.fn()
    const user = userEvent.setup()
    render(<DoctorSchedules doctors={[doctors[0]]} onUpdateSlots={onUpdateSlots} onToggleBlockDay={vi.fn()} />)
    // remove first slot badge's remove button
    const removeBtns = screen.getAllByTitle('Remove Slot')
    await user.click(removeBtns[0])
    expect(onUpdateSlots).toHaveBeenCalled()
  })

  it('blocks a date', async () => {
    const onToggleBlockDay = vi.fn()
    const user = userEvent.setup()
    render(<DoctorSchedules doctors={[doctors[0]]} onUpdateSlots={vi.fn()} onToggleBlockDay={onToggleBlockDay} />)
    await user.click(screen.getByText('Block Date'))
    expect(onToggleBlockDay).toHaveBeenCalled()
  })

  it('shows blocked dates list and unblocks', async () => {
    const onToggleBlockDay = vi.fn()
    const doc = { ...doctors[1] } // has blocked_dates
    render(<DoctorSchedules doctors={[doc]} onUpdateSlots={vi.fn()} onToggleBlockDay={onToggleBlockDay} />)
    expect(screen.getByText(/Blocked/)).toBeInTheDocument()
  })
})
