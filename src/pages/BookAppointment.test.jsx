import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import BookAppointment from './BookAppointment'
import { doctors } from '../test/fixtures/doctors'

const baseProps = {
  doctors,
  selectedDoctor: null,
  setSelectedDoctor: vi.fn(),
  selectedDate: '2026-11-30',
  setSelectedDate: vi.fn(),
  selectedSlot: null,
  setSelectedSlot: vi.fn(),
  patientName: '',
  setPatientName: vi.fn(),
  bookMsg: '',
  setBookMsg: vi.fn(),
  isSlotBooked: () => false,
  isDateBlocked: () => false,
  onBook: vi.fn(),
  currentUser: { username: 'alice', id: 1 },
  role: 'patient',
  bookings: [],
  onCancel: vi.fn(),
  onReschedule: vi.fn(),
  onToggleBlockSlot: vi.fn(),
  onToggleBlockDay: vi.fn(),
  myDoctor: null,
}

describe('BookAppointment (patient)', () => {
  it('renders search and doctors', () => {
    render(<BookAppointment {...baseProps} />)
    expect(screen.getByPlaceholderText(/Search by name or specialty/)).toBeInTheDocument()
    expect(screen.getByText('Dr. Ana Reyes')).toBeInTheDocument()
  })

  it('filters doctors by search', async () => {
    const user = userEvent.setup()
    render(<BookAppointment {...baseProps} />)
    await user.type(screen.getByPlaceholderText(/Search by name or specialty/), 'Pediatrics')
    expect(screen.getByText('Dr. Marco Santos')).toBeInTheDocument()
    expect(screen.queryByText('Dr. Ana Reyes')).not.toBeInTheDocument()
  })

  it('shows no doctors found', async () => {
    const user = userEvent.setup()
    render(<BookAppointment {...baseProps} />)
    await user.type(screen.getByPlaceholderText(/Search by name or specialty/), 'zzzz')
    expect(screen.getByText('No doctors found.')).toBeInTheDocument()
  })

  it('expands doctor and shows date tiles', async () => {
    const setSelectedDoctor = vi.fn()
    const setSelectedDate = vi.fn()
    const setSelectedSlot = vi.fn()
    const setBookMsg = vi.fn()
    const user = userEvent.setup()
    render(<BookAppointment {...baseProps} setSelectedDoctor={setSelectedDoctor} setSelectedDate={setSelectedDate} setSelectedSlot={setSelectedSlot} setBookMsg={setBookMsg} />)
    await user.click(screen.getByText('Dr. Ana Reyes'))
    expect(setSelectedDoctor).toHaveBeenCalledWith(doctors[0].id)
  })

  it('shows booked slot label', () => {
    const props = { ...baseProps, selectedDoctor: doctors[0].id }
    // isSlotBooked true for 9:00 AM
    props.isSlotBooked = (docId, date, slot) => slot === '9:00 AM'
    render(<BookAppointment {...props} />)
    expect(screen.getByText(/9:00 AM \(Booked\)/)).toBeInTheDocument()
  })

  it('disables booking until slot and name', () => {
    const props = { ...baseProps, selectedDoctor: doctors[0].id }
    render(<BookAppointment {...props} />)
    expect(screen.getByText('Confirm & Book Appointment')).toBeDisabled()
  })

  it('shows book message', () => {
    render(<BookAppointment {...baseProps} bookMsg="Appointment booked!" />)
    expect(screen.getByText('Appointment booked!')).toBeInTheDocument()
  })

  it('shows unavailable on blocked date', () => {
    const props = { ...baseProps, selectedDoctor: doctors[0].id, isDateBlocked: () => true }
    render(<BookAppointment {...props} />)
    expect(screen.getByText('The doctor is unavailable on this date.')).toBeInTheDocument()
  })
})

describe('BookAppointment (doctor view)', () => {
  const doctorProps = {
    ...baseProps,
    role: 'doctor',
    currentUser: { username: 'marco', id: 2 },
    doctors,
    myDoctor: doctors[1],
  }

  it('renders schedule manager for the linked doctor', () => {
    render(<BookAppointment {...doctorProps} />)
    expect(screen.getByText('Schedule Manager')).toBeInTheDocument()
    expect(screen.queryByText('No doctor profile is linked to this account. Please contact clinic management.')).not.toBeInTheDocument()
  })

  it('shows view toggles without a doctor selector', () => {
    render(<BookAppointment {...doctorProps} />)
    expect(screen.getByText('Monthly')).toBeInTheDocument()
    expect(screen.getByText('Weekly')).toBeInTheDocument()
    // Doctors can no longer manage other doctors' schedules.
    expect(screen.queryByText('Select a Doctor to Manage:')).not.toBeInTheDocument()
  })

  it('switches to weekly view', async () => {
    const user = userEvent.setup()
    render(<BookAppointment {...doctorProps} />)
    await user.click(screen.getByText('Weekly'))
    // week nav appears
    expect(screen.getByText('This Week')).toBeInTheDocument()
  })

  it('shows a message when the account has no linked doctor profile', () => {
    render(<BookAppointment {...doctorProps} myDoctor={null} />)
    expect(screen.getByText('No doctor profile is linked to this account. Please contact clinic management.')).toBeInTheDocument()
    expect(screen.queryByText('Monthly')).not.toBeInTheDocument()
  })
})
