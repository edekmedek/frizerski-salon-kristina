import { useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { asPhoto, portfolioUrls } from './lib/salonPortfolio'
import type { GalleryPhoto, PortfolioMedia } from './lib/salonPortfolio'
import './portfolio-admin-preview.css'

export function PortfolioAdminPreview({client,row,thumbnail,onClose}:{client:SupabaseClient;row:PortfolioMedia;thumbnail?:string;onClose:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null)
  const [photo,setPhoto]=useState<GalleryPhoto|undefined>(()=>row.legacy?asPhoto(row,new Map()):undefined)
  const [failed,setFailed]=useState(false)
  const [videoFailed,setVideoFailed]=useState(false)
  useEffect(()=>{
    const dialog=ref.current
    if(dialog&&!dialog.open)dialog.showModal()
  },[])
  useEffect(()=>{
    if(row.legacy)return
    let mounted=true
    void portfolioUrls(client,[row]).then(urls=>{
      if(!mounted)return
      const resolved=asPhoto(row,urls)
      setPhoto(resolved)
      if(!resolved||(row.video_path&&!resolved.video))setFailed(true)
    }).catch(()=>{if(mounted)setFailed(true)})
    return ()=>{mounted=false}
  },[client,row])
  const src=failed ? thumbnail : photo?.src ?? thumbnail
  return <dialog ref={ref} className="portfolio-admin-preview-dialog" aria-label={row.label}
    onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===e.currentTarget)onClose()}}>
    <div className="portfolio-admin-preview-body">
      <div className="portfolio-admin-preview-head"><h3>{row.label}</h3><button type="button" className="secondary" autoFocus onClick={onClose}>Zatvori pregled</button></div>
      {photo?.video&&!videoFailed ? <video src={photo.video} poster={photo.src} controls playsInline preload="metadata" onError={()=>setVideoFailed(true)} />
        : src && <img src={src} alt={row.label} onError={()=>setFailed(true)} />}
      {failed||videoFailed ? <p role="alert">Izvornu datoteku nije moguće otvoriti.</p> : !photo && <p role="status">Učitavam izvornu datoteku…</p>}
    </div>
  </dialog>
}
