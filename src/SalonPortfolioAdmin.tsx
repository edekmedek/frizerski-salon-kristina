import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { deletePortfolioMedia, hidePortfolioMedia, listPortfolio, migratePortfolioMedia, portfolioError, portfolioUrls, uploadPortfolioDraft } from './lib/salonPortfolio'
import type { PortfolioMedia, PortfolioPair } from './lib/salonPortfolio'
import './salon-portfolio-admin.css'
import { PortfolioAdminPreview } from './PortfolioAdminPreview'

export function SalonPortfolioAdmin({ client }: { client: SupabaseClient }) {
  const [preview,setPreview]=useState<PortfolioMedia|null>(null)
  const [media, setMedia] = useState<PortfolioMedia[]>([])
  const [pairs, setPairs] = useState<PortfolioPair[]>([])
  const [urls, setUrls] = useState(new Map<string, string>())
  const [before, setBefore] = useState('')
  const [after, setAfter] = useState('')
  const [filter, setFilter] = useState('all')
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState('')
  const [ready, setReady] = useState(false)
  const [canMigrate, setCanMigrate] = useState(false)
  const load = useCallback(async () => {
    const data = await listPortfolio(client, false)
    const signed = await portfolioUrls(client, data.media, true)
    setMedia(data.media)
    setPairs(data.pairs)
    setUrls(signed)
    setReady(true)
  }, [client])
  useEffect(() => {
    const timeout = window.setTimeout(() => { void load().catch(error => setFailure(portfolioError(error))) }, 0)
    return () => window.clearTimeout(timeout)
  }, [load])

  async function run(label: string, operation: () => Promise<void>, success: string) {
    setBusy(label)
    setFailure('')
    setNotice('')
    try {
      await operation()
      setNotice(success)
    } catch (error) {
      setFailure(portfolioError(error))
    } finally {
      try { await load() } catch (error) { setFailure(portfolioError(error)) }
      setBusy('')
    }
  }

  const get = (id: string | null) => media.find(row => row.id === id)
  const pairIds = new Set(pairs.flatMap(pair => [pair.before_id, pair.after_id]))
  const available = media.filter(row => !pairIds.has(row.id))
  const thumb = (row: PortfolioMedia) => row.legacy ? row.thumb_path : urls.get(row.thumb_path)
  const legacyRows = media.filter(row => row.legacy)
  const shown = media.filter(row => filter === 'all' || (filter === 'public' ? row.published : !row.published))
  return <section className="panel portfolio-admin">
    <div className="panel-head"><div><p className="eyebrow">STRANICA SALONA</p><h2>Javna galerija</h2></div></div>
    <p>Dodaj slike ili videe s mobitela. Nove stavke su skrivene dok ne klikneš Objavi.</p>
    {busy && <p role="status">{busy}</p>}
    {notice && <p role="status">{notice}</p>}
    {failure && <p role="alert">{failure}</p>}
    {!ready && !failure && <p>Učitavanje…</p>}
    {ready && <>
      <label className="portfolio-admin-upload">Dodaj slike ili videe
        <input type="file" accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm,.mp4,.webm" multiple disabled={!!busy}
          onChange={event => {
            const files = Array.from(event.target.files ?? [])
            event.target.value = ''
            if (!files.length) return
            void run('Spremanje nacrta…', async () => {
              const failures: string[] = []
              for (const [index, file] of files.entries()) {
                setBusy('Dodavanje ' + (index + 1) + ' / ' + files.length)
                try { await uploadPortfolioDraft(client, file) } catch (error) { failures.push(portfolioError(error)) }
              }
              if (failures.length) throw new Error('Spremljeno: ' + (files.length - failures.length) + ' / ' + files.length + '. ' + [...new Set(failures)].join(' '))
            }, 'Nacrti su spremljeni.')
          }} />
      </label>
      <small>JPG, PNG, WebP, AVIF, MP4 i WebM, do 50 MB. Video se prenosi s izvornim zvukom i podacima datoteke. Objavljuj samo snimke za koje imaš dopuštenje.</small>
      <fieldset disabled={!!busy}>
        <legend>Složi Prije / Poslije</legend>
        <div className="portfolio-admin-controls">
          <label>Prije <select value={before} onChange={event => setBefore(event.target.value)}><option value="">Odaberi</option>
            {available.filter(row => row.id !== after).map(row => <option key={row.id} value={row.id}>{row.label}</option>)}</select></label>
          <label>Poslije <select value={after} onChange={event => setAfter(event.target.value)}><option value="">Odaberi</option>
            {available.filter(row => row.id !== before).map(row => <option key={row.id} value={row.id}>{row.label}</option>)}</select></label>
          <button type="button" className="secondary" disabled={!before || !after || before === after}
            onClick={() => void run('Spremanje para…', async () => {
              const result = await client.from('salon_portfolio_pairs').insert({ before_id: before, after_id: after })
              if (result.error) throw result.error
              setBefore(''); setAfter('')
            }, 'Par je spremljen kao nacrt.')}>Spremi par kao nacrt</button>
        </div>
      </fieldset>
      {pairs.length > 0 && <div className="portfolio-admin-cards">{pairs.map(pair => {
        const first = get(pair.before_id)
        const second = get(pair.after_id)
        async function changePair(publish: boolean) {
          const result = await client.from('salon_portfolio_pairs').update({ published: publish }).eq('id', pair.id).select('id').single()
          if (result.error) throw result.error
        }
        return <article key={pair.id}>
          <div className="portfolio-admin-duo">{([['Prije', first], ['Poslije', second]] as const).map(([title, row]) =>
            <figure key={title}>{row && <button type="button" className="portfolio-admin-open" aria-label={'Otvori ' + row.label + ' · ' + title} onClick={()=>setPreview(row)}><img alt="" src={thumb(row)} loading="lazy" /></button>}<figcaption>{title}</figcaption></figure>)}</div>
          <p>{pair.published ? (first?.published && second?.published ? 'Par je javan' : 'Par nije vidljiv jer je jedna stavka skrivena') : 'Par je skriven'}</p>
          <div className="portfolio-admin-controls">
            <button type="button" className="secondary" disabled={!!busy || (!pair.published && (!first?.published || !second?.published))}
              onClick={() => void run('Spremanje…', () => changePair(!pair.published), pair.published ? 'Par je skriven; javne stavke vidljive su zasebno.' : 'Par je objavljen.')}>{pair.published ? 'Sakrij par' : 'Objavi par'}</button>
            <button type="button" className="secondary" disabled={!!busy} onClick={() => void run('Razdvajanje…', async () => {
              const result = await client.from('salon_portfolio_pairs').delete().eq('id', pair.id).select('id').single()
              if (result.error) throw result.error
            }, 'Par je razdvojen. Obje stavke su zadržane.')}>Razdvoji par</button>
          </div>
          {!pair.published && (!first?.published || !second?.published) && <small>Prvo objavi obje stavke pojedinačno.</small>}
        </article>
      })}</div>}
      {legacyRows.length > 0 && <details>
        <summary>Prijenos postojećih datoteka ({legacyRows.length})</summary>
        <p>Premješta samo dosadašnju javnu galeriju u spremište. Privatna arhiva nije uključena. Postojeće objave ostaju javne.</p>
        <label><input type="checkbox" checked={canMigrate} onChange={event => setCanMigrate(event.target.checked)} /> Pripremi stare stavke za uklanjanje</label>
        <button type="button" className="secondary" disabled={!!busy || !canMigrate} onClick={() => void run('Prijenos…', async () => {
          for (const [index, row] of legacyRows.entries()) {
            setBusy('Prijenos ' + (index + 1) + ' / ' + legacyRows.length)
            await migratePortfolioMedia(client, row)
          }
        }, 'Sve postojeće stavke su prenesene.')}>Prenesi postojeće stavke</button>
      </details>}
      <label>Prikaz <select value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="all">Sve stavke</option><option value="public">Objavljene</option><option value="draft">Skrivene i nacrti</option>
      </select></label>
      <div className="portfolio-admin-cards">{shown.map(row => <article key={row.id}>
        <button type="button" className="portfolio-admin-open" aria-label={'Otvori ' + row.label} onClick={()=>setPreview(row)}><img alt="" src={thumb(row)} loading="lazy" decoding="async" /></button>
        <p><strong>{row.label}</strong><br />{row.video_path ? 'Video' : 'Slika'} · {row.published ? 'Javno' : 'Skriveno'}{pairIds.has(row.id) ? ' · U paru' : ''}</p>
        <div className="portfolio-admin-controls">
          {!pairIds.has(row.id) && <button className="secondary" type="button" disabled={!!busy} onClick={() => {
            if (!before) setBefore(row.id)
            else setAfter(row.id)
          }}>{before === row.id ? 'Odabrano: Prije' : after === row.id ? 'Odabrano: Poslije' : before ? 'Odaberi kao Poslije' : 'Odaberi kao Prije'}</button>}
          <button type="button" className="secondary" disabled={!!busy} onClick={() => {
            if (!row.published && !window.confirm('Objaviti ovu stavku svim posjetiteljima?')) return
            void run('Spremanje…', async () => {
              if (row.published) { await hidePortfolioMedia(client, row); return }
              const result = await client.from('salon_portfolio_media').update({ published: true }).eq('id', row.id).select('id').single()
              if (result.error) throw result.error
            }, row.published ? 'Stavka je skrivena.' : 'Stavka je objavljena.')
          }}>{row.published ? 'Sakrij' : 'Objavi'}</button>
          <button type="button" className="secondary" disabled={!!busy || row.legacy} onClick={() => {
            if (!window.confirm('Trajno obrisati ovu stavku iz galerije? Ako je u paru, par će se razdvojiti.')) return
            void run('Brisanje…', () => deletePortfolioMedia(client, row), 'Stavka je obrisana.')
          }}>Obriši</button>
        </div>
      </article>)}</div>
      {!shown.length && <p>Nema stavki za ovaj prikaz.</p>}
    </>}
    {preview && <PortfolioAdminPreview key={preview.id} client={client} row={preview} thumbnail={thumb(preview)} onClose={()=>setPreview(null)} />}
  </section>
}
