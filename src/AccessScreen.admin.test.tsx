import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AccessScreen } from './AccessScreen'

const { signIn, getRole, signOut, setSession } = vi.hoisted(() => ({
  signIn: vi.fn(), getRole: vi.fn(), signOut: vi.fn(), setSession: vi.fn(),
}))
vi.mock('./lib/supabase', () => ({ supabase: {
  auth: { signInWithPassword: signIn, signOut },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: getRole }) }) }),
} }))
vi.mock('./lib/portalStorage', () => ({ setPortalSession: setSession }))
afterEach(() => { cleanup(); vi.resetAllMocks() })

function openPicker() {
  render(<AccessScreen />)
  fireEvent.click(screen.getByRole('button', { name: 'Administracija' }))
}

it('asks for an identity before showing a password and clears it when switching', () => {
  openPicker()
  expect(screen.queryByLabelText('Lozinka')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Edo' }))
  expect(screen.getByRole('heading', { name: 'Prijava: Edo' })).toBeVisible()
  fireEvent.change(screen.getByLabelText('Lozinka'), { target: { value: 'test-only-password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Odaberi drugi račun' }))
  fireEvent.click(screen.getByRole('button', { name: 'Kristina' }))
  expect(screen.getByRole('heading', { name: 'Prijava: Kristina' })).toBeVisible()
  expect(screen.getByLabelText('Lozinka')).toHaveValue('')
})

it.each([['Edo', 'edekmedek@gmail.com'], ['Kristina', 'kristinajalusic@gmail.com']])('signs %s into the selected existing account and checks role', async (name, email) => {
  signIn.mockResolvedValue({ data: { user: { id: 'existing-admin' } }, error: null })
  getRole.mockResolvedValue({ data: { role: 'admin' }, error: null })
  openPicker()
  fireEvent.click(screen.getByRole('button', { name }))
  fireEvent.change(screen.getByLabelText('Lozinka'), { target: { value: 'test-only-password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Prijavi se' }))
  await waitFor(() => expect(setSession).toHaveBeenCalledWith({ role: 'administrator' }))
  expect(signIn).toHaveBeenCalledWith({ email, password: 'test-only-password' })
  expect(getRole).toHaveBeenCalledOnce()
})

it('does not grant admin access solely because an admin name was selected', async () => {
  signIn.mockResolvedValue({ data: { user: { id: 'not-an-admin' } }, error: null })
  getRole.mockResolvedValue({ data: { role: 'client' }, error: null })
  openPicker()
  fireEvent.click(screen.getByRole('button', { name: 'Edo' }))
  fireEvent.change(screen.getByLabelText('Lozinka'), { target: { value: 'test-only-password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Prijavi se' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('nema administratorske ovlasti')
  expect(signOut).toHaveBeenCalledOnce()
  expect(setSession).not.toHaveBeenCalled()
})
