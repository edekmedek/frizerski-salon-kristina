import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { SalonPortfolioAdmin } from './SalonPortfolioAdmin'
import { SalonHomepageAdmin } from './SalonHomepageAdmin'

export function SalonPublicPortfolioAdmin({client}:{client:SupabaseClient}) {
  const [home,setHome]=useState(false)
  return <>
    <div style={{marginBottom:12}}><button type="button" className="secondary" onClick={()=>setHome(v=>!v)}>{home?'Natrag u javnu galeriju':'Fotografije naslovnice'}</button></div>
    {home?<SalonHomepageAdmin client={client}/>:<SalonPortfolioAdmin client={client}/>}
  </>
}
