import { useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { HomepagePhotos } from './HomepagePhotoEditor'
import { loadHomepageAdmin } from './lib/homepagePortfolio'

export function SalonHomepageAdmin({client}:{client:SupabaseClient}) {
  const [data,setData]=useState<Awaited<ReturnType<typeof loadHomepageAdmin>>|null>(null)
  const [error,setError]=useState('')
  const [attempt,setAttempt]=useState(0)
  const revision=useRef(0)
  useEffect(()=>{
    let active=true
    void loadHomepageAdmin(client).then(result=>{
      if(!active)return
      revision.current=result.revision
      setData(result)
    }).catch(()=>{if(active)setError('Uređivanje naslovnice trenutno nije dostupno.')})
    return ()=>{active=false}
  },[client,attempt])
  if(error)return <section className="panel"><p role="alert">{error}</p><button className="secondary" type="button" onClick={()=>{setError('');setAttempt(v=>v+1)}}>Pokušaj ponovno</button></section>
  if(!data)return <p role="status">Učitavam fotografije naslovnice…</p>
  return <HomepagePhotos choices={data.choices} selected={data.selected} canSave onSave={async(ids)=>{
    const {data:next,error}=await client.rpc('set_salon_homepage_photos',{photo_ids:ids,expected_revision:revision.current})
    if(error || !Number.isSafeInteger(next)){
      if(error?.code==='40001') {setData(null);setError('Netko je u međuvremenu spremio naslovnicu. Učitaj najnoviji odabir prije ponovnog spremanja.')}
      return 'Nije spremljeno. Provjeri jesu li fotografije još javne i pokušaj ponovno.'
    }
    revision.current=next as number
    return null
  }}/>
}
