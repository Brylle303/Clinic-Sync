import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import PatientRecords from './PatientRecords'
import { patients } from '../test/fixtures/bookings'

describe('PatientRecords', () => {
  it('renders rows', () => {
    render(<PatientRecords patients={patients} editPatient={null} setEditPatient={vi.fn()} onSavePatient={vi.fn()} />)
    expect(screen.getByText('Alice Patient')).toBeInTheDocument()
    expect(screen.getByText('Bob Patient')).toBeInTheDocument()
  })

  it('empty state', () => {
    render(<PatientRecords patients={[]} editPatient={null} setEditPatient={vi.fn()} onSavePatient={vi.fn()} />)
    expect(screen.getByText('No patients found.')).toBeInTheDocument()
  })

  it('search filters by name/contact', async () => {
    const user = userEvent.setup()
    render(<PatientRecords patients={patients} editPatient={null} setEditPatient={vi.fn()} onSavePatient={vi.fn()} />)
    await user.type(screen.getByPlaceholderText(/Search by patient name/), 'Bob')
    expect(screen.getByText('Bob Patient')).toBeInTheDocument()
    expect(screen.queryByText('Alice Patient')).not.toBeInTheDocument()
  })

  it('opens edit modal and saves', async () => {
    const setEditPatient = vi.fn()
    const onSavePatient = vi.fn()
    const user = userEvent.setup()
    render(<PatientRecords patients={patients} editPatient={patients[0]} setEditPatient={setEditPatient} onSavePatient={onSavePatient} />)
    expect(screen.getByText('Edit Record')).toBeInTheDocument()
    await user.click(screen.getByText('Save Changes'))
    expect(onSavePatient).toHaveBeenCalledWith(patients[0])
  })

  it('cancel closes modal', async () => {
    const setEditPatient = vi.fn()
    const user = userEvent.setup()
    render(<PatientRecords patients={patients} editPatient={patients[0]} setEditPatient={setEditPatient} onSavePatient={vi.fn()} />)
    await user.click(screen.getByText('Cancel'))
    expect(setEditPatient).toHaveBeenCalledWith(null)
  })

  it('shows fallbacks for missing values', () => {
    render(<PatientRecords patients={[patients[1]]} editPatient={null} setEditPatient={vi.fn()} onSavePatient={vi.fn()} />)
    expect(screen.getByText('Bob Patient')).toBeInTheDocument()
  })
})
