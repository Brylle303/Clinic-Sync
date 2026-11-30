import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import ReschedulePage from './ReschedulePage'
import { doctors } from '../test/fixtures/doctors'
import { bookings } from '../test/fixtures/bookings'

const target = bookings[0]

describe('ReschedulePage', () => {
  it('renders current appointment', () => {
    render(<ReschedulePage rescheduleTarget={target} rescheduleSlot={null} setRescheduleSlot={vi.fn()} isSlotBooked={() => false} onConfirm={vi.fn()} onCancel={vi.fn()} doctors={doctors} rescheduleError="" setRescheduleError={vi.fn()} />)
    expect(screen.getByText('Reschedule Appointment')).toBeInTheDocument()
    expect(screen.getByText('9:00 AM')).toBeInTheDocument()
  })

  it('returns null if no target', () => {
    const { container } = render(<ReschedulePage rescheduleTarget={null} rescheduleSlot={null} setRescheduleSlot={vi.fn()} isSlotBooked={() => false} onConfirm={vi.fn()} onCancel={vi.fn()} doctors={doctors} rescheduleError="" setRescheduleError={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows doctor not found', () => {
    render(<ReschedulePage rescheduleTarget={{ ...target, doctor_id: 999 }} rescheduleSlot={null} setRescheduleSlot={vi.fn()} isSlotBooked={() => false} onConfirm={vi.fn()} onCancel={vi.fn()} doctors={doctors} rescheduleError="" setRescheduleError={vi.fn()} />)
    expect(screen.getByText('Doctor not found.')).toBeInTheDocument()
  })

  it('selects a slot and confirms', async () => {
    const setRescheduleSlot = vi.fn()
    const onConfirm = vi.fn()
    const user = userEvent.setup()
    render(<ReschedulePage rescheduleTarget={target} rescheduleSlot={null} setRescheduleSlot={setRescheduleSlot} isSlotBooked={() => false} onConfirm={onConfirm} onCancel={vi.fn()} doctors={doctors} rescheduleError="" setRescheduleError={vi.fn()} />)
    // pick a slot button (10:00 AM)
    await user.click(screen.getByText('10:00 AM'))
    expect(setRescheduleSlot).toHaveBeenCalledWith('10:00 AM')
  })

  it('shows error message', () => {
    render(<ReschedulePage rescheduleTarget={target} rescheduleSlot={null} setRescheduleSlot={vi.fn()} isSlotBooked={() => false} onConfirm={vi.fn()} onCancel={vi.fn()} doctors={doctors} rescheduleError="Please select a new time slot." setRescheduleError={vi.fn()} />)
    expect(screen.getByText('Please select a new time slot.')).toBeInTheDocument()
  })

  it('cancel calls onCancel', async () => {
    const onCancel = vi.fn()
    const user = userEvent.setup()
    render(<ReschedulePage rescheduleTarget={target} rescheduleSlot={null} setRescheduleSlot={vi.fn()} isSlotBooked={() => false} onConfirm={vi.fn()} onCancel={onCancel} doctors={doctors} rescheduleError="" setRescheduleError={vi.fn()} />)
    await user.click(screen.getByText('Keep Original Appointment'))
    expect(onCancel).toHaveBeenCalled()
  })
})
