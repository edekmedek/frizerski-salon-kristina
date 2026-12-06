import { describe, expect, it } from 'vitest'
import type { PortfolioMedia } from './salonPortfolio'
import { initialHomepagePhotos, selectHomepageRows } from './homepagePortfolio'

const one='d8947342-06e2-4241-b433-68abda06369a'
const two='ce11a453-1bfb-4052-bf10-6e17c3c029a2'
const row=(id:string,published=true):PortfolioMedia=>({id,label:id,published,image_path:id+'/image.webp',thumb_path:id+'/thumb.webp',video_path:null,sort_order:0,legacy:false})
describe('published homepage photo selection',()=>{
  it('uses the same six already-public files for initial defaults',()=>expect(initialHomepagePhotos()).toHaveLength(6))
  it('keeps the approved default order after migration out of legacy storage',()=>expect(selectHomepageRows([row(two),row(one)],{revision:0,ids:[]}).map(item=>item.id)).toEqual([one,two]))
  it('keeps saved ordering and skips hidden or deleted images',()=>expect(selectHomepageRows([row(one),row(two),row('hidden',false)],{revision:1,ids:[two,'hidden','deleted',one]}).map(item=>item.id)).toEqual([two,one]))
  it('does not refill an intentionally empty selection',()=>expect(selectHomepageRows([row(one)],{revision:1,ids:[]})).toEqual([]))
})
