import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import LoginPage from './LoginPage'

describe('LoginPage', () => {
  it('renders login form', () => {
    render(<LoginPage onLogin={vi.fn()} onRegister={vi.fn()} loginError="" registerError="" loading={false} />)
    expect(screen.getByText('Sign in')).toBeInTheDocument()
  })

  it('shows error', () => {
    render(<LoginPage onLogin={vi.fn()} onRegister={vi.fn()} loginError="Invalid credentials." registerError="" loading={false} />)
    expect(screen.getByText('Invalid credentials.')).toBeInTheDocument()
  })

  it('disables submit while loading', () => {
    render(<LoginPage onLogin={vi.fn()} onRegister={vi.fn()} loginError="" registerError="" loading={true} />)
    expect(screen.getByRole('button', { name: /Signing in/i })).toBeDisabled()
  })

  it('submits login', async () => {
    const onLogin = vi.fn()
    const user = userEvent.setup()
    render(<LoginPage onLogin={onLogin} onRegister={vi.fn()} loginError="" registerError="" loading={false} />)
    await user.type(screen.getByLabelText(/Your email or username/i), 'alice')
    await user.type(screen.getByLabelText(/Your password/i), 'pass')
    await user.click(screen.getByText('Sign in'))
    expect(onLogin).toHaveBeenCalledWith('alice', 'pass')
  })

  it('switches to register and shows patient-only note', async () => {
    const user = userEvent.setup()
    render(<LoginPage onLogin={vi.fn()} onRegister={vi.fn()} loginError="" registerError="" loading={false} />)
    await user.click(screen.getByText("Don't have an account?"))
    expect(screen.getByText('Register')).toBeInTheDocument()
    expect(screen.getByText(/New accounts are created as patient accounts/i)).toBeInTheDocument()
  })

  it('submits register', async () => {
    const onRegister = vi.fn()
    const user = userEvent.setup()
    render(<LoginPage onLogin={vi.fn()} onRegister={onRegister} loginError="" registerError="" loading={false} />)
    await user.click(screen.getByText("Don't have an account?"))
    await user.type(screen.getByLabelText(/Your email or username/i), 'newuser')
    await user.type(screen.getAllByLabelText(/Your password/i)[0], 'pass')
    await user.type(screen.getByLabelText(/Confirm Password/i), 'pass')
    await user.click(screen.getByText('Register'))
    expect(onRegister).toHaveBeenCalledWith('newuser', 'pass', 'pass')
  })
})
