import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import Dashboard from './Dashboard'
import { doctors } from '../test/fixtures/doctors'
import { bookings } from '../test/fixtures/bookings'

const getDoctorName = (id) => doctors.find(d => d.id === id)?.name || 'Unknown'

describe('Dashboard', () => {
  it('shows empty state when no bookings', () => {
    render(<Dashboard doctors={doctors} bookings={[]} onReschedule={vi.fn()} onCancel={vi.fn()} getDoctorName={getDoctorName} currentUser={{ username: 'alice' }} role="patient" />)
    expect(screen.getByText('No appointments booked yet.')).toBeInTheDocument()
  })

  it('patient sees only own bookings', () => {
    const { container } = render(<Dashboard doctors={doctors} bookings={bookings} onReschedule={vi.fn()} onCancel={vi.fn()} getDoctorName={getDoctorName} currentUser={{ username: 'alice' }} role="patient" />)
    const aptNames = Array.from(container.querySelectorAll('.apt-name')).map(n => n.textContent)
    expect(aptNames).toContain('Dr. Ana Reyes')
    expect(aptNames).not.toContain('Dr. Marco Santos')
  })

  it('excludes BLOCKED bookings', () => {
    render(<Dashboard doctors={doctors} bookings={bookings} onReschedule={vi.fn()} onCancel={vi.fn()} getDoctorName={getDoctorName} currentUser={{ username: 'staff1' }} role="staff" />)
    // blocked slot patient "BLOCKED" not shown as patient name
    expect(screen.queryByText('BLOCKED')).not.toBeInTheDocument()
  })

  it('excludes cancelled bookings', () => {
    const cancelled = [{ ...bookings[0], status: 'cancelled' }]
    render(<Dashboard doctors={doctors} bookings={cancelled} onReschedule={vi.fn()} onCancel={vi.fn()} getDoctorName={getDoctorName} currentUser={{ username: 'alice' }} role="patient" />)
    expect(screen.getByText('No appointments booked yet.')).toBeInTheDocument()
  })

  it('shows Available Doctors for patient', () => {
    render(<Dashboard doctors={doctors} bookings={[]} onReschedule={vi.fn()} onCancel={vi.fn()} getDoctorName={getDoctorName} currentUser={{ username: 'alice' }} role="patient" />)
    expect(screen.getByText('Available Doctors')).toBeInTheDocument()
    expect(screen.getByText('Dr. Ana Reyes')).toBeInTheDocument()
  })

  it('hides Available Doctors for staff', () => {
    render(<Dashboard doctors={doctors} bookings={[]} onReschedule={vi.fn()} onCancel={vi.fn()} getDoctorName={getDoctorName} currentUser={{ username: 'staff1' }} role="staff" />)
    expect(screen.queryByText('Available Doctors')).not.toBeInTheDocument()
  })

  it('handles null slots without crashing', () => {
    const docsWithNull = [...doctors, { id: 4, name: 'Dr. Null', specialty: 'X', slots: null }]
    render(<Dashboard doctors={docsWithNull} bookings={[]} onReschedule={vi.fn()} onCancel={vi.fn()} getDoctorName={getDoctorName} currentUser={{ username: 'alice' }} role="patient" />)
    expect(screen.getByText('No appointments booked yet.')).toBeInTheDocument()
  })

  it('doctor sees only bookings for their own doctor record', () => {
    const { container } = render(<Dashboard doctors={doctors} bookings={bookings} onReschedule={vi.fn()} onCancel={vi.fn()} getDoctorName={getDoctorName} currentUser={{ username: 'marco', id: 2 }} role="doctor" myDoctor={doctors[1]} />)
    const aptNames = Array.from(container.querySelectorAll('.apt-name')).map(n => n.textContent)
    expect(aptNames).toEqual(['bob'])
    expect(aptNames).not.toContain('alice')
  })

  it('doctor with no linked profile sees no appointments', () => {
    render(<Dashboard doctors={doctors} bookings={bookings} onReschedule={vi.fn()} onCancel={vi.fn()} getDoctorName={getDoctorName} currentUser={{ username: 'ghost', id: 99 }} role="doctor" myDoctor={null} />)
    expect(screen.getByText('No appointments booked yet.')).toBeInTheDocument()
  })

  it('calls onReschedule and onCancel', async () => {
    const onReschedule = vi.fn()
    const onCancel = vi.fn()
    const user = userEvent.setup()
    render(<Dashboard doctors={doctors} bookings={[bookings[0]]} onReschedule={onReschedule} onCancel={onCancel} getDoctorName={getDoctorName} currentUser={{ username: 'alice' }} role="patient" />)
    await user.click(screen.getByText('Reschedule'))
    expect(onReschedule).toHaveBeenCalledWith(bookings[0])
    await user.click(screen.getByText('Cancel'))
    expect(onCancel).toHaveBeenCalledWith(bookings[0].id)
  })
})
