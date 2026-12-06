import '@testing-library/jest-dom/vitest'
import { afterEach,expect,it,vi } from 'vitest'
import { cleanup,fireEvent,render,screen,waitFor,within } from '@testing-library/react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { PortfolioMedia, PortfolioPair } from './lib/salonPortfolio'
import { SalonPortfolioAdmin } from './SalonPortfolioAdmin'
import { SalonGallery } from './SalonGallery'

const { api }=vi.hoisted(()=>({api:{ rpc:vi.fn(),from:vi.fn(),storage:{from:vi.fn()} }}))
vi.mock('./lib/supabase',()=>({supabase:api}))
let photos:PortfolioMedia[]=[]
let groups:PortfolioPair[]=[]
afterEach(()=>{cleanup();vi.clearAllMocks()})

function mockGallery(){
  photos=Array.from({length:5},(_,i)=>({id:String(i+1),label:'Fotografija '+(i+1),image_path:'/'+(i+1)+'.webp',thumb_path:'/'+(i+1)+'-m.webp',video_path:null,legacy:true,published:i<4,sort_order:i}))
  groups=[]
  const empty=(data:unknown)=>({data,error:null})
  api.from.mockImplementation((table:string)=>{
    let target=''; let updates:Partial<PortfolioMedia>={}
    const chain={select:()=>chain,order:()=>chain,eq:(key:string,value:string)=>{if(key==='id')target=value;return chain},update:(value:Partial<PortfolioMedia>)=>{updates=value;return chain},single:async()=>{const row=photos.find(item=>item.id===target);if(row)Object.assign(row,updates);return empty(row?{id:row.id}:null)},range:async()=>empty(table==='salon_portfolio_media'?structuredClone(photos):[])}
    return chain
  })
  api.rpc.mockImplementation(async (name:string,args:Record<string,string|boolean|null>)=>{
    const pick=()=>groups.find(g=>g.id===String(args.p_group))!
    const media=String(args.p_media)
    if(name==='list_salon_portfolio_groups')return empty(structuredClone(groups))
    if(name==='delete_salon_portfolio_group'){ const g=pick(); groups=groups.filter(group=>group!==g); return empty(g.id) }
    if(name==='set_salon_portfolio_group_visibility'){pick().published=Boolean(args.p_published);return empty(pick().id)}
    if(name==='edit_salon_portfolio_group_member'){
      const g=pick()
      const before=[g.before_id,...(g.extra_before_ids??[])].filter((id):id is string=>!!id&&id!==media)
      const after=[g.after_id,...(g.extra_after_ids??[])].filter((id):id is string=>!!id&&id!==media)
      if(args.p_phase==='before')before.push(media)
      if(args.p_phase==='after')after.push(media)
      g.before_id=before[0]??null;g.extra_before_ids=before.slice(1)
      g.after_id=after[0]??null;g.extra_after_ids=after.slice(1)
      return empty(g.id)
    }
    const g=args.p_group?pick():{id:'new-group',label:String(args.p_label),published:true,before_id:null,after_id:null}
    if(!args.p_group)groups.push(g)
    if(args.p_phase==='before') {
      if(g.before_id)g.extra_before_ids=[...(g.extra_before_ids??[]),media];else g.before_id=media
    }else{
      if(g.after_id)g.extra_after_ids=[...(g.extra_after_ids??[]),media];else g.after_id=media
    }
    return empty(g.id)
  })
}
async function openOptions(n:number) {
  fireEvent.click(await screen.findByRole('button',{name:'Povećaj: Fotografija '+n}))
  const d=await screen.findByRole('dialog',{name:'Povećana stavka'})
  fireEvent.click(await within(d).findByRole('button',{name:'Otvori izbornik stavke'}))
  expect(within(d).getByRole('button',{name:'Javno'})).toBeVisible()
  expect(within(d).getByRole('button',{name:'Privatno'})).toBeVisible()
  fireEvent.click(within(d).getByRole('button',{name:'Dodaj u usporedbu (Prije / Poslije)'}))
  return await screen.findByRole('dialog',{name:'Dodaj u usporedbu'})
}

it('opens options by clicking the enlarged image, saves a new group plus more images and reloads it',async()=>{
  mockGallery()
  const renderAdmin=()=>render(<SalonPortfolioAdmin client={api as unknown as SupabaseClient}/>)
  const root=renderAdmin()
  const create=await openOptions(1)
  fireEvent.click(within(create).getByRole('button',{name:/Kreiraj novu grupu/}))
  fireEvent.change(within(create).getByLabelText('Interni naziv grupe'),{target:{value:'Test tretman'}})
  fireEvent.click(within(create).getByRole('button',{name:'Spremi u grupu'}))
  await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Dodaj u usporedbu'})).not.toBeInTheDocument())
  for(const [n,side] of [[2,'after'],[3,'before'],[4,'after']] as const){
    const select=await openOptions(n)
    fireEvent.change(within(select).getByLabelText('Postojeća grupa'),{target:{value:'new-group'}})
    fireEvent.change(within(select).getByLabelText('Mjesto'),{target:{value:side}})
    fireEvent.click(within(select).getByRole('button',{name:'Spremi u grupu'}))
    await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Dodaj u usporedbu'})).not.toBeInTheDocument())
  }
  root.unmount();renderAdmin()
  fireEvent.click(await screen.findByRole('button',{name:/Test tretman/}))
  const group=screen.getByRole('dialog',{name:'Uredi grupu'})
  expect(within(group).getByRole('heading',{name:'Prije (2)'})).toBeVisible()
  expect(within(group).getByRole('heading',{name:'Poslije (2)'})).toBeVisible()
  const pub=within(group).getByRole('checkbox',{name:'Prikaži grupu javno'})
  expect(pub).toBeChecked()
  fireEvent.click(pub)
  await waitFor(()=>expect(pub).not.toBeChecked())
  fireEvent.change(within(group).getByLabelText('Strana: Fotografija 3'),{target:{value:'after'}})
  await waitFor(()=>expect(within(group).getByRole('heading',{name:'Poslije (3)'})).toBeVisible())
  const card=within(group).getByLabelText('Strana: Fotografija 3').closest('article')!
  fireEvent.click(within(card).getByRole('button',{name:'Izbaci iz grupe'}))
  await waitFor(()=>expect(within(group).getByRole('heading',{name:'Poslije (2)'})).toBeVisible())
  expect(photos).toHaveLength(5)
})

it('shows all public members and opens the selected photograph, then returns to the group',async()=>{
  mockGallery();groups=[{id:'group',before_id:'1',extra_before_ids:['3','5'],after_id:'2',extra_after_ids:['4'],published:true,label:'Interno ime'}]
  render(<SalonGallery isOpen onClose={()=>undefined}/>)
  fireEvent.click(await screen.findByRole('button',{name:'Otvori Prije / Poslije 1'}))
  const before=screen.getByRole('region',{name:'Prije'})
  const after=screen.getByRole('region',{name:'Poslije'})
  expect(within(before).getAllByRole('button')).toHaveLength(2)
  expect(within(after).getAllByRole('button')).toHaveLength(2)
  expect(screen.queryByText('Interno ime')).not.toBeInTheDocument()
  fireEvent.click(within(after).getByRole('button',{name:'Otvori fotografiju 2'}))
  expect(screen.getByAltText(/Frizura iz salona/)).toHaveAttribute('src','/4.webp')
  fireEvent.click(screen.getByRole('button',{name:/Natrag u usporedbu/}))
  expect(screen.getByRole('region',{name:'Poslije'})).toBeVisible()
})

it('switches between private and public from the enlarged image menu',async()=>{
  mockGallery()
  render(<SalonPortfolioAdmin client={api as unknown as SupabaseClient}/>)
  for(const [label,published] of [['Privatno',false],['Javno',true]] as const){
    fireEvent.click(await screen.findByRole('button',{name:'Povećaj: Fotografija 1'}))
    const preview=await screen.findByRole('dialog',{name:'Povećana stavka'})
    fireEvent.click(await within(preview).findByRole('button',{name:'Otvori izbornik stavke'}))
    fireEvent.click(within(preview).getByRole('button',{name:label}))
    await waitFor(()=>expect(photos[0].published).toBe(published))
    await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Povećana stavka'})).not.toBeInTheDocument())
  }
})

it('deletes only the selected group after confirmation and preserves photos, videos and visibility after reload',async()=>{
  mockGallery()
  photos[1].video_path='/test-video.mp4'
  groups=[
    {id:'old',label:'Stara grupa',before_id:'1',after_id:'2',extra_after_ids:['5'],published:true},
    {id:'other',label:'Druga grupa',before_id:'3',after_id:'4',published:true},
  ]
  const original=structuredClone(photos)
  const renderAdmin=()=>render(<SalonPortfolioAdmin client={api as unknown as SupabaseClient}/>)
  const root=renderAdmin()
  fireEvent.click(await screen.findByRole('button',{name:/Stara grupa/}))
  const editor=screen.getByRole('dialog',{name:'Uredi grupu'})
  fireEvent.click(within(editor).getByRole('button',{name:'Obriši grupu'}))
  fireEvent.click(within(editor).getByRole('button',{name:'Odustani'}))
  expect(groups).toHaveLength(2)
  fireEvent.click(within(editor).getByRole('button',{name:'Obriši grupu'}))
  fireEvent.click(within(editor).getByRole('button',{name:'Potvrdi brisanje grupe'}))
  await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Uredi grupu'})).not.toBeInTheDocument())
  expect(api.rpc).toHaveBeenCalledWith('delete_salon_portfolio_group',{p_group:'old'})
  expect(photos).toEqual(original)
  root.unmount();renderAdmin()
  expect(await screen.findByRole('button',{name:/Druga grupa/})).toBeVisible()
  expect(screen.queryByRole('button',{name:/Stara grupa/})).not.toBeInTheDocument()
  for (const n of [1,2,5]) expect(screen.getByRole('button',{name:'Povećaj: Fotografija '+n})).toBeVisible()
})
