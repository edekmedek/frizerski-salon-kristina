import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import photos from './salonPublicGallery.json'
import { SalonGallery } from './SalonGallery'

vi.mock('./lib/supabase', () => ({ supabase: null }))
afterEach(cleanup)

it('opens the public grid, enlarges a photograph and returns to the grid', () => {
  const close = vi.fn()
  const { rerender } = render(<SalonGallery isOpen={false} onClose={close} />)
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  rerender(<SalonGallery isOpen onClose={close} />)
  expect(screen.getAllByRole('button', { name: /^(Otvori fotografiju|Pokreni video)/ })).toHaveLength(photos.length + 9)
  const first = screen.getByRole('button', { name: /^(Otvori fotografiju|Pokreni video) 1$/ })
  expect(first.querySelector('img')).toHaveAttribute('src', photos[0].thumb)
  expect(screen.getByRole('button', { name: /^(Otvori fotografiju|Pokreni video) 20$/ }).querySelector('img')).toHaveAttribute('loading', 'lazy')
  const existingPhoto = photos.length + 1
  fireEvent.click(screen.getByRole('button', { name: 'Otvori fotografiju ' + existingPhoto }))
  expect(screen.getByRole('img', { name: 'Frizura iz salona, fotografija ' + existingPhoto })).toHaveAttribute('src', '/hero-radovi/rad-1.jpg')
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  expect(screen.getByRole('img', { name: 'Frizura iz salona, fotografija ' + (existingPhoto + 1) })).toHaveAttribute('src', '/hero-radovi/rad-2.jpg')
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(screen.getByRole('button', { name: 'Otvori fotografiju ' + (existingPhoto + 1) })).toBeVisible()
  expect(close).not.toHaveBeenCalled()
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(close).toHaveBeenCalledOnce()
})

it('loads only the selected video and restores the photograph when browsing', () => {
  render(<SalonGallery isOpen onClose={vi.fn()} />)
  const videoIndex = photos.findIndex((photo) => 'video' in photo)
  const choice = photos[videoIndex]
  expect(choice).toHaveProperty('video')
  expect(screen.queryByLabelText('Video frizure')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Pokreni video ' + (videoIndex + 1) }))
  expect(screen.getByLabelText('Video frizure')).toHaveAttribute('src', 'video' in choice ? choice.video : '')
  expect(screen.getByLabelText('Video frizure')).toHaveAttribute('playsinline')
  expect(screen.getByLabelText('Video frizure')).toHaveAttribute('autoplay')
  expect(screen.getByLabelText('Video frizure')).toHaveProperty('muted', true)
  fireEvent.click(screen.getByRole('button', { name: 'Sljedeća fotografija' }))
  expect(screen.queryByLabelText('Video frizure')).not.toBeInTheDocument()
  expect(screen.getByRole('img', { name: 'Frizura iz salona, fotografija ' + (videoIndex + 2) })).toBeVisible()
})
