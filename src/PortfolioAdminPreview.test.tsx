import '@testing-library/jest-dom/vitest'
import { afterEach,expect,it,vi } from 'vitest'
import { cleanup,fireEvent,render,screen } from '@testing-library/react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { PortfolioMedia } from './lib/salonPortfolio'
import { SalonPortfolioAdmin } from './SalonPortfolioAdmin'

afterEach(cleanup)
const row:PortfolioMedia={id:'a',label:'Fotografija za probu',image_path:'a/image.webp',thumb_path:'a/thumb.webp',video_path:null,legacy:false,published:true,sort_order:1}

it('opens a migrated public-gallery thumbnail and loads its original on demand',async()=>{
  const keys:string[][]=[]
  const createSignedUrls=vi.fn(async (paths:string[])=>{
    keys.push(paths)
    return {data:paths.map(path=>({path,signedUrl:'/'+path})),error:null}
  })
  const storage={from:()=>({createSignedUrls})}
  const mockFrom=vi.fn((table:string)=>{
    const chain={select:()=>chain,order:()=>chain,range:async()=>({data:table==='salon_portfolio_media'?[row]:[],error:null})}
    return chain
  })
  const client={from:mockFrom,storage}
  if(!HTMLDialogElement.prototype.showModal) HTMLDialogElement.prototype.showModal=function(){this.open=true}
  render(<SalonPortfolioAdmin client={client as unknown as SupabaseClient}/>)
  const thumbnail=await screen.findByRole('button',{name:'Otvori Fotografija za probu'})
  expect(keys).toEqual([[row.thumb_path]])
  fireEvent.click(thumbnail)
  expect(screen.getByRole('dialog',{name:row.label})).toBeVisible()
  expect(await screen.findByRole('img',{name:row.label})).toBeVisible()
  await vi.waitFor(()=>expect(screen.getByRole('img',{name:row.label})).toHaveAttribute('src','/a/image.webp'))
  expect(keys.at(-1)).toContain(row.image_path)
  fireEvent.click(screen.getByRole('button',{name:'Zatvori pregled'}))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})
