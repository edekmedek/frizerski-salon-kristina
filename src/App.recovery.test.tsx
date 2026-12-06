import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { Session } from '@supabase/supabase-js'
import App from './App'

const mock = vi.hoisted(() => ({ listener: null as null | ((event: string, session: Session | null) => void), checkRole: vi.fn() }))
vi.mock('./AdminApp', () => ({ default: () => <h1>Administratorski panel</h1> }))
vi.mock('./ClientPortal', () => ({ ClientPortal: () => null }))
vi.mock('./lib/useKeyboardViewport', () => ({ useKeyboardViewport: () => {} }))
vi.mock('./lib/appBadge', () => ({ updateAppBadge: vi.fn() }))
vi.mock('./lib/clientPush', () => ({ registerSalonPushWorker: vi.fn() }))
vi.mock('./lib/portalStorage', () => ({ setPortalSession: vi.fn() }))
vi.mock('./AccessScreen', () => ({ AccessScreen: () => <button onClick={() => {
  window.history.replaceState({}, '', '/')
  mock.listener?.('SIGNED_IN', { user: { id: 'existing-admin' } } as Session)
}}>Dovrši obnovu i prijavi se</button> }))
vi.mock('./lib/supabase', () => ({ supabase: {
  auth: {
    onAuthStateChange: (listener: NonNullable<typeof mock.listener>) => {
      mock.listener = listener
      return { data: { subscription: { unsubscribe: () => { mock.listener = null } } } }
    },
    getSession: async () => ({ data: { session: { user: { id: 'existing-admin' } } }, error: null }),
  },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mock.checkRole }) }) }),
} }))

afterEach(() => {
  cleanup()
  window.history.replaceState({}, '', '/')
  vi.resetAllMocks()
})

it('allows admin sign-in without reloading after leaving the password recovery URL', async () => {
  mock.checkRole.mockResolvedValue({ data: { role: 'admin' }, error: null, status: 200 })
  window.history.replaceState({}, '', '/?admin-recovery=1')
  render(<App />)
  const button = await screen.findByRole('button', { name: 'Dovrši obnovu i prijavi se' })
  expect(mock.checkRole).not.toHaveBeenCalled()
  fireEvent.click(button)
  expect(await screen.findByRole('heading', { name: 'Administratorski panel' })).toBeVisible()
  expect(mock.checkRole).toHaveBeenCalledOnce()
})
