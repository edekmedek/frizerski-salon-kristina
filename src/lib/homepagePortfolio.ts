import type { SupabaseClient } from '@supabase/supabase-js'
import { asPhoto, listPortfolio, portfolioUrls, publicTiles } from './salonPortfolio'
import type { GalleryPhoto, GalleryTile, PortfolioMedia } from './salonPortfolio'
import publicMedia from '../salonPublicGallery.json'

export type HomepageChoice = GalleryPhoto & { id:string; label:string }
export type HomepageSelection = { revision:number; ids:string[] }
const defaultPaths = [
  '/galerija-radovi/rad-001-76efe55d.webp','/galerija-radovi/rad-012-31e36742.webp',
  '/galerija-radovi/rad-047-c1ff092c.webp','/galerija-radovi/rad-071-d01962f9.webp',
  '/galerija-radovi/rad-089-01ce6b95.webp','/galerija-radovi/rad-110-0a5b4ee4.webp',
]
const migratedDefaultIds = [
  'd8947342-06e2-4241-b433-68abda06369a','ce11a453-1bfb-4052-bf10-6e17c3c029a2',
  '7950a769-f543-4764-8d73-fccee66fa263','114f3920-3fab-40e4-8001-3d984b1c1e19',
  '2782e87f-50f3-4d98-a4b5-df2e1dc42926','ada806e9-4053-4fc3-9c7e-2aa4fccf846b',
]
const defaultPathSet = new Set(defaultPaths)

export function initialHomepagePhotos(): GalleryPhoto[] {
  return defaultPaths.flatMap(path=>publicMedia.find(item=>item.src===path) ?? [])
}

export async function readHomepageSelection(client:SupabaseClient, allowMissing=false):Promise<HomepageSelection> {
  const {data,error} = await client.rpc('get_salon_homepage_photos')
  if(error){
    if(allowMissing && (error.code==='PGRST202'||error.code==='42883')) return {revision:0,ids:[]}
    throw error
  }
  if(!data || !Number.isSafeInteger(data.revision) || !Array.isArray(data.ids) || data.ids.some((id:unknown)=>typeof id!=='string')) throw new Error('Neispravan odabir fotografija.')
  return {revision:data.revision,ids:data.ids}
}

export function selectHomepageRows(media:PortfolioMedia[], selection:HomepageSelection) {
  const published=media.filter(row=>row.published)
  const byId=new Map(published.map(row=>[row.id,row]))
  if(selection.revision>0) return selection.ids.flatMap(id=>byId.get(id) ?? [])
  const byPath=new Map(published.filter(row=>row.legacy&&defaultPathSet.has(row.image_path)).map(row=>[row.image_path,row]))
  return defaultPaths.flatMap((path,i)=>byId.get(migratedDefaultIds[i]) ?? byPath.get(path) ?? [])
}

export async function loadHomepage(client:SupabaseClient) {
  const [{media,pairs},selection]=await Promise.all([listPortfolio(client,true),readHomepageSelection(client,true)])
  const selected=selectHomepageRows(media,selection)
  const groupIds=new Set(pairs.filter(p=>p.published).slice(0,3).flatMap(p=>[p.before_id,p.after_id,...(p.extra_before_ids??[]),...(p.extra_after_ids??[])]))
  const groupRows=media.filter(row=>groupIds.has(row.id))
  const urls=await portfolioUrls(client,[...selected,...groupRows].map(row=>({...row,video_path:null})))
  const photos=selected.flatMap(row=>asPhoto(row,urls) ?? [])
  const comparisons:GalleryTile[]=publicTiles(groupRows,pairs,urls).filter(tile=>tile.after)
  return {photos,comparisons}
}

export async function loadHomepageAdmin(client:SupabaseClient) {
  const [{media},selection]=await Promise.all([listPortfolio(client,true),readHomepageSelection(client)])
  const urls=await portfolioUrls(client,media,true)
  const choices:HomepageChoice[]=media.filter(row=>row.published).flatMap(row=>{
    const thumb=row.legacy?row.thumb_path:urls.get(row.thumb_path)
    return thumb?[{id:row.id,label:row.label,thumb,src:thumb}]:[]
  })
  const byId=new Map(choices.map(photo=>[photo.id,photo]))
  const selected=selectHomepageRows(media,selection).flatMap(row=>byId.get(row.id)??[])
  return {choices,selected,revision:selection.revision}
}
