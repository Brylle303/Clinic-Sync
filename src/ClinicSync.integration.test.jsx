import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import ClinicSync from './ClinicSync'
import { createSmartSupabase } from './test/mocks/supabase'
import { doctors } from './test/fixtures/doctors'
import { bookings } from './test/fixtures/bookings'
import { patients, users } from './test/fixtures/bookings'

vi.mock('./supabase', () => ({ supabase: { from: vi.fn(), channel: vi.fn(), removeChannel: vi.fn() } }))
import { supabase as supabaseMock } from './supabase'

describe('ClinicSync integration', () => {
  let smart

  beforeEach(() => {
    smart = createSmartSupabase({
      users: { select: { data: null, error: null } },
      doctors: { select: { data: doctors, error: null } },
      bookings: { select: { data: bookings, error: null } },
      patients: { select: { data: patients, error: null } },
    })
    supabaseMock.from = smart.supabase.from
    supabaseMock.channel = smart.supabase.channel
    supabaseMock.removeChannel = smart.supabase.removeChannel
  })

  it('renders landing when unauthenticated', () => {
    render(<MemoryRouter initialEntries={['/']}><ClinicSync /></MemoryRouter>)
    expect(screen.queryByText('My Appointments')).not.toBeInTheDocument()
  })

  it('login success navigates to dashboard and fetches data', async () => {
    smart.setResult('users', 'select', { data: users[0], error: null })
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/login']}><ClinicSync /></MemoryRouter>)
    await user.type(screen.getByLabelText(/Your email or username/i), 'alice')
    await user.type(screen.getByLabelText(/Your password/i), 'pass')
    await user.click(screen.getByText('Sign in'))
    expect(await screen.findByText(/Good Morning, alice/i)).toBeInTheDocument()
    expect(await screen.findByText('My Appointments')).toBeInTheDocument()
  })

  it('login failure shows error', async () => {
    smart.setResult('users', 'select', { data: null, error: { message: 'no rows' } })
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/login']}><ClinicSync /></MemoryRouter>)
    await user.type(screen.getByLabelText(/Your email or username/i), 'alice')
    await user.type(screen.getByLabelText(/Your password/i), 'wrong')
    await user.click(screen.getByText('Sign in'))
    expect(await screen.findByText('Invalid credentials.')).toBeInTheDocument()
  })

  it('patient nav does not include records or schedule', async () => {
    smart.setResult('users', 'select', { data: users[0], error: null })
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/login']}><ClinicSync /></MemoryRouter>)
    await user.type(screen.getByLabelText(/Your email or username/i), 'alice')
    await user.type(screen.getByLabelText(/Your password/i), 'pass')
    await user.click(screen.getByText('Sign in'))
    await screen.findByText(/Good Morning, alice/i)
    expect(screen.queryByText('Patient Records')).not.toBeInTheDocument()
    expect(screen.queryByText('Shift Manager')).not.toBeInTheDocument()
  })

  it('patient can book an appointment', async () => {
    smart.setResult('users', 'select', { data: users[0], error: null })
    smart.setResult('bookings', 'insert', { data: { id: 99, doctor_id: 1, date: '2026-11-30', slot: '3:00 PM', patient: 'alice', username: 'alice' }, error: null })
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/login']}><ClinicSync /></MemoryRouter>)
    await user.type(screen.getByLabelText(/Your email or username/i), 'alice')
    await user.type(screen.getByLabelText(/Your password/i), 'pass')
    await user.click(screen.getByText('Sign in'))
    await screen.findByText(/Good Morning, alice/i)

    await user.click(screen.getByText('Booking'))
    await user.click(screen.getByText('Dr. Ana Reyes'))
    // select a free slot
    await user.click(screen.getByText('3:00 PM'))
    const nameInput = screen.getByPlaceholderText('Enter patient name...')
    if (nameInput.value === '') await user.type(nameInput, 'alice')
    await user.click(screen.getByText('Confirm & Book Appointment'))
    expect(await screen.findByText(/Appointment booked for alice/i)).toBeInTheDocument()
  })

  it('patient can cancel a booking', async () => {
    smart.setResult('users', 'select', { data: users[0], error: null })
    smart.setResult('bookings', 'update', { data: [bookings[0]], error: null })
    smart.setResult('bookings', 'delete', { data: null, error: null })
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/login']}><ClinicSync /></MemoryRouter>)
    await user.type(screen.getByLabelText(/Your email or username/i), 'alice')
    await user.type(screen.getByLabelText(/Your password/i), 'pass')
    await user.click(screen.getByText('Sign in'))
    await screen.findByText(/Good Morning, alice/i)
    // cancel the first booking
    await user.click(screen.getAllByText('Cancel')[0])
    // booking row should be removed
    expect(await screen.findByText('No appointments booked yet.')).toBeInTheDocument()
  })

  it('patient can reschedule a booking', async () => {
    smart.setResult('users', 'select', { data: users[0], error: null })
    smart.setResult('bookings', 'update', { data: [bookings[0]], error: null })
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/login']}><ClinicSync /></MemoryRouter>)
    await user.type(screen.getByLabelText(/Your email or username/i), 'alice')
    await user.type(screen.getByLabelText(/Your password/i), 'pass')
    await user.click(screen.getByText('Sign in'))
    await screen.findByText(/Good Morning, alice/i)
    await user.click(screen.getAllByText('Reschedule')[0])
    expect(await screen.findByText('Reschedule Appointment')).toBeInTheDocument()
    await user.click(screen.getByText('2:00 PM'))
    await user.click(screen.getByText('Confirm Reschedule'))
    expect(await screen.findByText('My Appointments')).toBeInTheDocument()
  })

  it('staff can edit a patient record', async () => {
    const staffUser = users[2]
    smart.setResult('users', 'select', { data: staffUser, error: null })
    smart.setResult('patients', 'update', { data: [patients[0]], error: null })
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/login']}><ClinicSync /></MemoryRouter>)
    await user.type(screen.getByLabelText(/Your email or username/i), 'staff1')
    await user.type(screen.getByLabelText(/Your password/i), 'pass')
    await user.click(screen.getByText('Sign in'))
    await screen.findByText(/Good Morning, staff1/i)
    await user.click(screen.getByText('Patient Records'))
    await user.click(screen.getAllByText('Edit')[0])
    expect(screen.getByText('Edit Record')).toBeInTheDocument()
    const nameInput = screen.getByDisplayValue('Alice Patient')
    await user.clear(nameInput)
    await user.type(nameInput, 'Alice Updated')
    await user.click(screen.getByText('Save Changes'))
    expect(await screen.findByText('Alice Updated')).toBeInTheDocument()
  })

  it('doctor can block a day in schedule manager', async () => {
    const doctorUser = users[1]
    smart.setResult('users', 'select', { data: doctorUser, error: null })
    smart.setResult('doctors', 'update', { data: [doctors[1]], error: null })
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/login']}><ClinicSync /></MemoryRouter>)
    await user.type(screen.getByLabelText(/Your email or username/i), 'marco')
    await user.type(screen.getByLabelText(/Your password/i), 'pass')
    await user.click(screen.getByText('Sign in'))
    await screen.findByText(/Good Morning, Dr\. marco/i)
    await user.click(screen.getByText('Doctor Schedule'))
    await user.click(screen.getByText('Weekly'))
    const blockBtns = screen.getAllByText('Block Day')
    await user.click(blockBtns[0])
    expect(screen.getAllByText('Unblock Day').length).toBeGreaterThanOrEqual(2)
  })

  it('logout returns to landing', async () => {
    smart.setResult('users', 'select', { data: users[0], error: null })
    const user = userEvent.setup()
    render(<MemoryRouter initialEntries={['/login']}><ClinicSync /></MemoryRouter>)
    await user.type(screen.getByLabelText(/Your email or username/i), 'alice')
    await user.type(screen.getByLabelText(/Your password/i), 'pass')
    await user.click(screen.getByText('Sign in'))
    await screen.findByText(/Good Morning, alice/i)
    await user.click(screen.getByText('Log out'))
    // landing page renders sign-in link? Check login not shown; landing has no dashboard
    expect(screen.queryByText('My Appointments')).not.toBeInTheDocument()
  })
})
