import { useEffect, useRef, useState } from 'react'
import { supabase } from './lib/supabase'
import { listPortfolio, portfolioUrls, publicTiles } from './lib/salonPortfolio'
import type { GalleryPhoto, GalleryTile } from './lib/salonPortfolio'
import newPhotos from './salonPublicGallery.json'
import './salon-public-gallery.css'

interface SalonGalleryProps {
  isOpen: boolean
  initialTileKey?: string
  onClose: () => void
}

const GALLERY_IMAGES = [
  '/hero-radovi/rad-1.jpg',
  '/hero-radovi/rad-2.jpg',
  '/hero-radovi/rad-3.jpg',
  '/hero-radovi/rad-4.jpg',
  '/hero-radovi/rad-5.jpg',
  '/hero-radovi/rad-6.jpg',
  '/hero-radovi/rad-7.jpg',
  '/hero-radovi/rad-8.jpg',
  '/hero-radovi/rad-9.jpg',
]

const offlinePhotos: GalleryTile[] = [
  ...newPhotos.map(photo => ({ ...photo, key: photo.src })),
  ...GALLERY_IMAGES.map((src) => ({ src, thumb: src, key: src })),
]

export function SalonGallery({ isOpen, onClose, initialTileKey }: SalonGalleryProps) {
  return isOpen ? <OpenSalonGallery onClose={onClose} initialTileKey={initialTileKey} /> : null
}

function OpenSalonGallery({ onClose,initialTileKey }: Pick<SalonGalleryProps, 'onClose'|'initialTileKey'>) {
  const [galleryPhotos, setGalleryPhotos] = useState<GalleryTile[]>(supabase ? [] : offlinePhotos)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(supabase ? 'loading' : 'ready')
  const [groupOpen,setGroupOpen]=useState(false)
  const [groupPhoto,setGroupPhoto]=useState<GalleryPhoto|null>(null)
  useEffect(() => {
    const client = supabase
    if (!client) return
    let cancelled = false
    void (async () => {
      try {
        const { media, pairs } = await listPortfolio(client, true)
        const signed = await portfolioUrls(client, media)
        if (!cancelled) {
          const photos=publicTiles(media, pairs, signed)
          setGalleryPhotos(photos)
          const startingIndex=initialTileKey?photos.findIndex(photo=>photo.key===initialTileKey):-1
          if(startingIndex>=0){setCurrentIndex(startingIndex);if(photos[startingIndex].comparison)setGroupOpen(true);else setDetail(true)}
          setStatus('ready')
        }
      } catch {
        if (!cancelled) setStatus('error')
      }
    })()
    return () => { cancelled = true }
  }, [initialTileKey])
  const [detail, setDetail] = useState(false)
  const [playing, setPlaying] = useState(false)
  const gridRef = useRef<HTMLDivElement>(null)
  const detailRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (detail || groupOpen) detailRef.current?.focus()
    else if (!gridRef.current?.contains(document.activeElement)) {
      gridRef.current?.querySelector<HTMLButtonElement>('button[data-active="true"]')?.focus({ preventScroll: true })
    }
  }, [detail,groupOpen])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [panX, setPanX] = useState(0)
  const [panY, setPanY] = useState(0)
  const imageRef = useRef<HTMLImageElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const lastTouchRef = useRef({ distance: 0, centerX: 0, centerY: 0, timestamp: 0 })
  const lastPanRef = useRef({ x: 0, y: 0 })

  useEffect(() => {
    const bodyOverflow = document.body.style.overflow
    const rootOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = bodyOverflow
      document.documentElement.style.overflow = rootOverflow
    }
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        if (detail) {
          setPlaying(false)
          setDetail(false)
        }
        else onClose()
      }
      if (!detail || groupOpen || event.target instanceof HTMLVideoElement) return
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        const direction = event.key === 'ArrowLeft' ? -1 : 1
        setCurrentIndex((prev) => (prev + direction + galleryPhotos.length) % galleryPhotos.length)        setPlaying(false)
        resetZoom()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [detail, groupOpen, onClose, galleryPhotos.length])

  function resetZoom() {
    setZoom(1)
    setPanX(0)
    setPanY(0)
  }

  function nextImage() {    setCurrentIndex((prev) => (prev + 1) % galleryPhotos.length)
    setPlaying(false)
    resetZoom()
  }

  function prevImage() {    setCurrentIndex((prev) => (prev - 1 + galleryPhotos.length) % galleryPhotos.length)
    setPlaying(false)
    resetZoom()
  }

  // Pinch to zoom and double tap
  function handleTouchStart(e: React.TouchEvent) {
    if (e.touches.length === 2) {
      const touch1 = e.touches[0]
      const touch2 = e.touches[1]
      const distance = Math.hypot(touch2.clientX - touch1.clientX, touch2.clientY - touch1.clientY)
      const centerX = (touch1.clientX + touch2.clientX) / 2
      const centerY = (touch1.clientY + touch2.clientY) / 2
      lastTouchRef.current = { distance, centerX, centerY, timestamp: Date.now() }
    } else if (e.touches.length === 1) {
      lastPanRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
    }
  }

  function handleTouchMove(e: React.TouchEvent) {
    if (!containerRef.current || !imageRef.current) return

    if (e.touches.length === 2) {
      const touch1 = e.touches[0]
      const touch2 = e.touches[1]
      const distance = Math.hypot(touch2.clientX - touch1.clientX, touch2.clientY - touch1.clientY)
      const centerX = (touch1.clientX + touch2.clientX) / 2
      const centerY = (touch1.clientY + touch2.clientY) / 2

      const scale = distance / lastTouchRef.current.distance
      const newZoom = Math.max(1, Math.min(zoom * scale, 4))
      setZoom(newZoom)

      // Adjust pan to keep center fixed
      if (newZoom > 1) {
        const zoomDiff = (newZoom - zoom) / newZoom
        const dx = (centerX - lastTouchRef.current.centerX) * zoomDiff
        const dy = (centerY - lastTouchRef.current.centerY) * zoomDiff
        setPanX((prev) => prev + dx)
        setPanY((prev) => prev + dy)
      }

      lastTouchRef.current = { distance, centerX, centerY, timestamp: Date.now() }
    } else if (e.touches.length === 1 && zoom > 1) {
      // Pan when zoomed
      const touch = e.touches[0]
      const deltaX = touch.clientX - lastPanRef.current.x
      const deltaY = touch.clientY - lastPanRef.current.y
      setPanX((prev) => prev + deltaX)
      setPanY((prev) => prev + deltaY)
      lastPanRef.current = { x: touch.clientX, y: touch.clientY }
    } else if (e.touches.length === 1 && zoom === 1) {
      // Swipe to change image
      const touch = e.touches[0]
      const deltaX = touch.clientX - lastPanRef.current.x
      if (Math.abs(deltaX) > 50) {
        if (deltaX > 0) {
          prevImage()
        } else {
          nextImage()
        }
        lastPanRef.current = { x: touch.clientX, y: touch.clientY }
      }
    }
  }

  function handleDoubleClick(e: React.MouseEvent) {
    if (zoom > 1) {
      resetZoom()
    } else {
      const rect = imageRef.current?.getBoundingClientRect()
      if (rect) {
        const x = e.clientX - rect.left
        const y = e.clientY - rect.top
        setZoom(2)
        setPanX((rect.width / 2 - x) * 0.5)
        setPanY((rect.height / 2 - y) * 0.5)
      }
    }
  }

  const tile = galleryPhotos[currentIndex]
  const selectedPhoto = groupPhoto ?? tile
  const groupMedia = groupOpen ? tile?.comparison : undefined
  function openGroupPhoto(photo:GalleryPhoto,video:boolean) {
    setGroupPhoto(photo);setPlaying(video);setDetail(true);resetZoom()
    const target=containerRef.current
    if(target?.requestFullscreen)void target.requestFullscreen().catch(()=>undefined)
  }
  function closeDetail(){
    if(document.fullscreenElement===containerRef.current&&document.fullscreenElement)void document.exitFullscreen().catch(()=>undefined)
    setGroupPhoto(null);setPlaying(false);setDetail(false);resetZoom()
  }

  return (
    <div className="salon-gallery-modal" role="dialog" aria-modal="true" aria-label="Galerija frizura">
      <div className="salon-gallery-overlay" onClick={onClose}></div>
      <div className="salon-gallery-container" ref={containerRef}>
        <section className="salon-portfolio" hidden={detail || groupOpen}>
          <div className="salon-portfolio-header">
            <div>
              <h2>Galerija frizura</h2>
              <p>{status === 'loading' ? 'Učitavanje…' : status === 'error' ? 'Galerija trenutno nije dostupna.' : galleryPhotos.length + ' objava'}</p>
            </div>
            <button type="button" className="salon-portfolio-control" onClick={onClose} aria-label="Zatvori galeriju">×</button>
          </div>
          <div className="salon-portfolio-scroll">
            <div className="salon-portfolio-grid" ref={gridRef}>
              {galleryPhotos.map(({ key, thumb, video, after }, index) => (
                <button type="button" key={key} data-active={index === currentIndex}
                  aria-label={after ? 'Otvori Prije / Poslije ' + (index + 1) : video ? `Pokreni video ${index + 1}` : `Otvori fotografiju ${index + 1}`}
                  onClick={() => { setCurrentIndex(index); resetZoom(); if(after){setGroupOpen(true);setPlaying(false)}else{setPlaying(Boolean(video));setDetail(true)} }}>
                  <img src={thumb} alt="" loading={index < 12 ? 'eager' : 'lazy'} decoding="async" />
                  {after && <span className="salon-portfolio-pair-label">Prije / Poslije</span>}
                  {!after && video && <span className="salon-portfolio-playbadge" aria-hidden="true">▶</span>}
                </button>
              ))}
            </div>
          </div>
        </section>

        {groupMedia && !detail && <section className="salon-portfolio" aria-label="Sve slike i videi u grupi">
          <div className="salon-portfolio-header"><div><h2>Prije i poslije</h2></div>
            <button type="button" ref={detailRef} className="salon-portfolio-control" onClick={()=>setGroupOpen(false)}>Natrag u galeriju</button>
          </div>
          <div className="salon-portfolio-scroll">
            {(['before','after'] as const).map(phase=><section key={phase} className="salon-portfolio-group-side" aria-label={phase==='before'?'Prije':'Poslije'}>
              <h3>{phase==='before'?'Prije':'Poslije'}</h3>
              <div className="salon-portfolio-grid">{groupMedia[phase].flatMap((photo,i)=>(photo.video?[false,true]:[false]).map(video=>
                <button key={photo.src+String(video)} type="button" aria-label={(video?'Pokreni video ':'Otvori fotografiju ')+(i+1)} onClick={()=>openGroupPhoto(photo,video)}>
                  <img src={photo.thumb} alt="" loading="lazy" />{video&&<span className="salon-portfolio-playbadge" aria-hidden="true">▶</span>}
                </button>))}</div>
            </section>)}
          </div>
        </section>}
        {detail && selectedPhoto && <>
        <button ref={detailRef} type="button" className="salon-portfolio-control salon-portfolio-back" onClick={closeDetail}>
          {groupPhoto ? '‹ Natrag u usporedbu' : '‹ Sve fotografije'}
        </button>

        {/* Image counter */}
        {!groupPhoto && <div className="salon-gallery-counter">{currentIndex + 1} / {galleryPhotos.length}</div>}

        {/* Main image area */}
        <div className="salon-gallery-image-wrapper">
          {playing && selectedPhoto.video ? (
            <video
              key={selectedPhoto.video}
              className="salon-portfolio-video"
              src={selectedPhoto.video}
              poster={selectedPhoto.src}
              aria-label="Video frizure"
              playsInline
              muted
              controls
              autoPlay
              preload="none"
            />
          ) : <img
            ref={imageRef}
            src={selectedPhoto.src}
            alt={`Frizura iz salona, fotografija ${currentIndex + 1}`}
            className="salon-gallery-image"
            onDoubleClick={handleDoubleClick}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            style={{
              transform: `scale(${zoom}) translate(${panX}px, ${panY}px)`,
              transformOrigin: 'center',
              cursor: zoom > 1 ? 'grab' : 'pointer',
            }}
            draggable={false}
          />}
        </div>

        {!groupPhoto && <>
        <button type="button" className="salon-gallery-nav salon-gallery-nav-prev" onClick={prevImage} aria-label="Prethodna fotografija">‹</button>
        <button type="button" className="salon-gallery-nav salon-gallery-nav-next" onClick={nextImage} aria-label="Sljedeća fotografija">›</button>
        </>}

        {selectedPhoto.video ? (
          <button type="button" className="salon-portfolio-control salon-portfolio-video-control"
            onClick={() => { resetZoom(); setPlaying(!playing) }}>
            {playing ? 'Povratak na fotografiju' : '▶ Reproduciraj video'}
          </button>
        ) : !groupPhoto && <div className="salon-gallery-hint">Prijeđite prstom ili koristite strelice</div>}
        </>}
      </div>
    </div>
  )
}
