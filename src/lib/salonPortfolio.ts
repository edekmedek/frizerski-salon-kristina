import type { SupabaseClient } from '@supabase/supabase-js'

export const PORTFOLIO_BUCKET = 'salon-public-portfolio'
export type PortfolioMedia = {
  id: string; label: string; image_path: string; thumb_path: string; video_path: string | null
  published: boolean; legacy: boolean; sort_order: number
}
export type PortfolioPair = { id: string; before_id: string | null; after_id: string | null; published: boolean; label?: string | null; extra_before_ids?: string[]; extra_after_ids?: string[] }
export type GalleryPhoto = { src: string; thumb: string; video?: string }
export type GalleryTile = GalleryPhoto & { key: string; after?: GalleryPhoto; comparison?: { before: GalleryPhoto[]; after: GalleryPhoto[] } }

export async function listPortfolio(client: SupabaseClient, publicOnly: boolean, readGroups = true) {
  const media: PortfolioMedia[] = []
  const pairs: PortfolioPair[] = []
  const pageSize = 250
  for (let from = 0;; from += pageSize) {
    const query = client.from('salon_portfolio_media').select('id,label,image_path,thumb_path,video_path,published,legacy,sort_order')
    const result = await (publicOnly ? query.eq('published', true) : query)
      .order('sort_order').order('created_at', { ascending: false }).order('id').range(from, from + pageSize - 1)
    if (result.error) throw result.error
    media.push(...result.data)
    if (result.data.length < pageSize) break
  }
  if (readGroups && typeof client.rpc === 'function') {
    for (let from = 0;; from += pageSize) {
      const result = await client.rpc('list_salon_portfolio_groups', {p_public_only:publicOnly,p_offset:from,p_limit:pageSize})
      if (result.error) {
        if (from === 0 && ['PGRST202','42883'].includes(result.error.code)) break
        throw result.error
      }
      pairs.push(...(result.data as PortfolioPair[]))
      if (result.data.length < pageSize) return { media, pairs, groupsReady:true }
    }
  }
  for (let from = 0;; from += pageSize) {
    const query = client.from('salon_portfolio_pairs').select('id,before_id,after_id,published')
    const result = await (publicOnly ? query.eq('published', true) : query).order('id').range(from, from + pageSize - 1)
    if (result.error) throw result.error
    pairs.push(...result.data)
    if (result.data.length < pageSize) break
  }
  return { media, pairs, groupsReady:false }
}

export async function portfolioUrls(client: SupabaseClient, rows: PortfolioMedia[], thumbnailsOnly = false) {
  const paths = [...new Set(rows.filter(row => !row.legacy).flatMap(row => thumbnailsOnly ? [row.thumb_path] : [row.image_path, row.thumb_path, row.video_path]).filter((p): p is string => !!p))]
  const signed = new Map<string, string>()
  for (let i = 0; i < paths.length; i += 100) {
    const { data, error } = await client.storage.from(PORTFOLIO_BUCKET).createSignedUrls(paths.slice(i, i + 100), 900)
    if (error) throw error
    for (const entry of data) {
      if (entry.path && entry.signedUrl) signed.set(entry.path, entry.signedUrl)
    }
  }
  return signed
}

export function asPhoto(row: PortfolioMedia, signed: Map<string, string>): GalleryPhoto | undefined {
  const url = (path: string) => row.legacy ? path : signed.get(path)
  const src = url(row.image_path)
  const thumb = url(row.thumb_path)
  if (!src || !thumb) return undefined
  return { src, thumb, video: row.video_path ? url(row.video_path) : undefined }
}

export function publicTiles(rows: PortfolioMedia[], pairs: PortfolioPair[], signed: Map<string, string>): GalleryTile[] {
  const photos = new Map(rows.filter(r => r.published).flatMap(r => {
    const photo = asPhoto(r, signed)
    return photo ? [[r.id, photo] as const] : []
  }))
  const coverGroups = new Map<string, NonNullable<GalleryTile['comparison']> & {groupId:string}>()
  const groupedIds = new Set<string>()
  for (const pair of pairs) {
    if (!pair.published) continue
    const before = [pair.before_id, ...(pair.extra_before_ids ?? [])].filter((id): id is string => !!id && photos.has(id))
    const after = [pair.after_id, ...(pair.extra_after_ids ?? [])].filter((id): id is string => !!id && photos.has(id))
    if (!before.length || !after.length) continue
    coverGroups.set(before[0], { groupId:pair.id, before: before.map(id => photos.get(id)!), after: after.map(id => photos.get(id)!) })
    for (const id of [...before.slice(1), ...after]) groupedIds.add(id)
  }
  return rows.flatMap(row => {
    const photo = photos.get(row.id)
    if (!photo || groupedIds.has(row.id)) return []
    const comparison = coverGroups.get(row.id)
    return [{ ...photo, key: comparison?.groupId ?? row.id, after: comparison?.after[0],
      ...(comparison ? {comparison:{before:comparison.before,after:comparison.after}} : {}) }]
  })
}

async function makeWebp(source: CanvasImageSource, width: number, height: number, max: number): Promise<Blob> {
  const scale = Math.min(1, max / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Preglednik ne može obraditi sliku.')
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (blob?.type === 'image/webp') resolve(blob)
    else reject(new Error('Preglednik ne podržava obradu slika u WebP.'))
  }, 'image/webp', 0.84))
}

async function mediaPictures(blob: Blob, isVideo: boolean) {
  const url = URL.createObjectURL(blob)
  try {
    if (!isVideo) {
      const img = new Image()
      img.src = url
      await img.decode()
      return await Promise.all([makeWebp(img, img.naturalWidth, img.naturalHeight, 1480), makeWebp(img, img.naturalWidth, img.naturalHeight, 360)])
    }
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('Nije moguće pročitati video. Koristi MP4 (H.264) ili WebM.')), 12000)
      video.onloadeddata = () => { window.clearTimeout(timer); resolve() }
      video.onerror = () => { window.clearTimeout(timer); reject(new Error('Nije moguće pročitati video. Koristi MP4 (H.264) ili WebM.')) }
      video.src = url
    })
    return await Promise.all([makeWebp(video, video.videoWidth, video.videoHeight, 960), makeWebp(video, video.videoWidth, video.videoHeight, 360)])
  } finally { URL.revokeObjectURL(url) }
}

async function uploadMedia(client: SupabaseClient, id: string, image: Blob, thumb: Blob, video?: Blob, extension = 'mp4') {
  const paths = { image_path: id + '/image.webp', thumb_path: id + '/thumb.webp', video_path: video ? id + '/video.' + extension : null }
  const bucket = client.storage.from(PORTFOLIO_BUCKET)
  const entries: [string, Blob, string][] = [[paths.image_path, image, 'image/webp'], [paths.thumb_path, thumb, 'image/webp']]
  if (video && paths.video_path) entries.push([paths.video_path, video, extension === 'mp4' ? 'video/mp4' : 'video/webm'])
  const uploaded: string[] = []
  try {
    for (const [path, content, contentType] of entries) {
      const { error } = await bucket.upload(path, content, { contentType, cacheControl: '60', upsert: false })
      if (error) throw error
      uploaded.push(path)
    }
  } catch (error) {
    if (uploaded.length) await bucket.remove(uploaded)
    throw error
  }
  return paths
}

export async function uploadPortfolioDraft(client: SupabaseClient, file: File) {
  const ext = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase()
  const isVideo = ext === 'mp4' || ext === 'webm'
  if (file.size > 50000000) throw new Error('Datoteka je veća od 50 MB.')
  if (!isVideo && !/^image\/(jpeg|png|webp|avif)$/.test(file.type)) throw new Error('Odaberi JPG, PNG, WebP, AVIF, MP4 ili WebM.')
  const [image, thumb] = await mediaPictures(file, isVideo)
  const id = crypto.randomUUID()
  const paths = await uploadMedia(client, id, image, thumb, isVideo ? file : undefined, ext)
  const { error } = await client.from('salon_portfolio_media').insert({
    id, ...paths, label: (isVideo ? 'Video ' : 'Fotografija ') + new Intl.DateTimeFormat('hr-HR', { dateStyle: 'short', timeStyle: 'medium' }).format(new Date()),
  })
  if (error) {
    await client.storage.from(PORTFOLIO_BUCKET).remove(Object.values(paths).filter((p): p is string => !!p))
    throw error
  }
}

export async function migratePortfolioMedia(client: SupabaseClient, row: PortfolioMedia) {
  if (!row.legacy) return
  const get = async (path: string) => {
    const response = await fetch(path)
    if (!response.ok) throw new Error('Nedostaje postojeća datoteka: ' + path)
    return response.blob()
  }
  const image = await get(row.image_path)
  const video = row.video_path ? await get(row.video_path) : undefined
  const [full, thumb] = image.type === 'image/webp' ? [image, await get(row.thumb_path)] : await mediaPictures(image, false)
  const paths = await uploadMedia(client, row.id, full, thumb, video)
  const { data, error } = await client.from('salon_portfolio_media').update({ ...paths, legacy: false })
    .eq('id', row.id).eq('legacy', true).select('id').single()
  if (error || !data) {
    await client.storage.from(PORTFOLIO_BUCKET).remove(Object.values(paths).filter((p): p is string => !!p))
    throw error ?? new Error('Stavka je u međuvremenu izmijenjena.')
  }
}


export async function hidePortfolioMedia(client: SupabaseClient, row: PortfolioMedia) {
  const hidden = await client.from('salon_portfolio_media').update({ published: false }).eq('id', row.id).select('id').single()
  if (hidden.error) throw hidden.error
  if (row.legacy) return
  const prefix = row.id + '/' + crypto.randomUUID()
  const paths = { image_path: prefix + '/image.webp', thumb_path: prefix + '/thumb.webp',
    video_path: row.video_path ? prefix + '/video.' + row.video_path.split('.').at(-1) : null }
  const bucket = client.storage.from(PORTFOLIO_BUCKET)
  const moved: string[] = []
  const old: string[] = []
  try {
    for (const key of ['image_path', 'thumb_path', 'video_path'] as const) {
      const from = row[key], to = paths[key]
      if (!from || !to) continue
      const result = await bucket.copy(from, to)
      if (result.error) throw result.error
      old.push(from)
      moved.push(to)
    }
    const result = await client.from('salon_portfolio_media').update(paths)
      .eq('id', row.id).eq('published', false).eq('image_path', row.image_path).select('id').single()
    if (result.error) throw result.error
  } catch {
    if (moved.length) await bucket.remove(moved)
    throw new Error('Stavka je skrivena iz galerije, ali stara poveznica još može vrijediti. Obriši stavku za uklanjanje datoteka.')
  }
  const removed = await bucket.remove(old)
  if (removed.error) throw new Error('Stavka je skrivena, no stare datoteke nije bilo moguće ukloniti.')
}
export async function deletePortfolioMedia(client: SupabaseClient, row: PortfolioMedia) {
  if (row.legacy) throw new Error('Prvo prebaci staru datoteku u spremište galerije.')
  const hidden = await client.from('salon_portfolio_media').update({ published: false }).eq('id', row.id).select('id').single()
  if (hidden.error) throw hidden.error
  const removed = await client.storage.from(PORTFOLIO_BUCKET).remove(
    [row.image_path, row.thumb_path, row.video_path].filter((p): p is string => !!p),
  )
  if (removed.error) throw removed.error
  const deleted = await client.from('salon_portfolio_media').delete().eq('id', row.id).select('id').single()
  if (deleted.error) throw deleted.error
}

export function portfolioError(error: unknown) {
  return typeof error === 'object' && error && 'message' in error ? String(error.message) : 'Došlo je do pogreške.'
}
