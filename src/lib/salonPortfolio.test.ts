import { describe, expect, it } from 'vitest'
import { publicTiles, type PortfolioMedia, type PortfolioPair } from './salonPortfolio'

function row(id: string, published = true, legacy = true): PortfolioMedia {
  return { id, label: id, published, legacy, sort_order: 0, image_path: '/'+id+'.jpg', thumb_path: '/'+id+'-small.jpg', video_path: '/'+id+'.mp4' }
}
const pair: PortfolioPair = { id: 'pair', before_id: 'a', after_id: 'b', published: true }
describe('javna galerija', () => {
  it('povezuje dvije javne stavke u jednu karticu, s videom', () => {
    const tiles = publicTiles([row('a'), row('b'), row('c')], [pair], new Map())
    expect(tiles.map(tile => tile.key)).toEqual(['pair', 'c'])
    expect(tiles[0].after?.video).toBe('/b.mp4')
  })
  it('ne uključuje skrivene stavke i ne skriva preostalu javnu stavku', () => {
    expect(publicTiles([row('a', false), row('b')], [pair], new Map()).map(tile => tile.key)).toEqual(['b'])
    expect(publicTiles([row('a'), row('b')], [{ ...pair, published: false }], new Map()).map(tile => tile.key)).toEqual(['a', 'b'])
  })
  it('ne učitava novu stavku bez autoriziranih poveznica', () => {
    expect(publicTiles([row('a', true, false)], [], new Map())).toEqual([])
  })
})
