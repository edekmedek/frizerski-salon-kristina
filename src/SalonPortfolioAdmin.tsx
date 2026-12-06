import { useCallback, useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { asPhoto, deletePortfolioMedia, hidePortfolioMedia, listPortfolio, migratePortfolioMedia, portfolioError, portfolioUrls, uploadPortfolioDraft } from './lib/salonPortfolio'
import type { GalleryPhoto, PortfolioMedia, PortfolioPair } from './lib/salonPortfolio'
import { comparisonSlot, listComparisonNames, newComparisonGroup, saveComparisonMember, type ComparisonPhase } from './salonPortfolioGroups'
import './salon-portfolio-admin.css'

export function SalonPortfolioAdmin({ client, allowMultiple = true, localPreview = false }: { client: SupabaseClient; allowMultiple?: boolean; localPreview?: boolean }) {
  const [media, setMedia] = useState<PortfolioMedia[]>([])
  const [pairs, setPairs] = useState<PortfolioPair[]>([])
  const [urls, setUrls] = useState(new Map<string, string>())
  const [names, setNames] = useState(new Map<string, string>())
  const [context, setContext] = useState<{ row: PortfolioMedia; x: number; y: number; inPreview: boolean } | null>(null)
  const [editingGroupId, setEditingGroupId] = useState('')
  const [confirmGroupDelete, setConfirmGroupDelete] = useState(false)
  const [addingMediaId, setAddingMediaId] = useState('')
  const [addingPhase, setAddingPhase] = useState<ComparisonPhase>('before')
  const [grouping, setGrouping] = useState<PortfolioMedia | null>(null)
  const [phase, setPhase] = useState<ComparisonPhase>('before')
  const [group, setGroup] = useState('')
  const [groupName, setGroupName] = useState('')
  const [preview, setPreview] = useState<{ row: PortfolioMedia; photo?: GalleryPhoto } | null>(null)
  const [playingVideo, setPlayingVideo] = useState(false)
  const request = useRef(0)
  const [filter, setFilter] = useState('all')
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState('')
  const [groupsReady,setGroupsReady]=useState(false)
  const [ready, setReady] = useState(false)
  const [canMigrate, setCanMigrate] = useState(false)
  const load = useCallback(async () => {
    const data = await listPortfolio(client, false, !localPreview)
    const [signed, groupNames] = await Promise.all([portfolioUrls(client, data.media, true), localPreview ? listComparisonNames(client) : new Map(data.pairs.flatMap(pair=>pair.label?[[pair.id,pair.label] as const]:[]))])
    setGroupsReady(localPreview || data.groupsReady)
    setMedia(data.media)
    setPairs(data.pairs)
    setNames(groupNames)
    setUrls(signed)
    setReady(true)
  }, [client,localPreview])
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
      return true
    } catch (error) {
      setFailure(portfolioError(error))
      return false
    } finally {
      try { await load() } catch (error) { setFailure(portfolioError(error)) }
      setBusy('')
    }
  }

  const get = (id: string | null) => media.find(row => row.id === id)
  const pairIds = new Set(pairs.flatMap(pair => [pair.before_id, pair.after_id, ...(pair.extra_before_ids ?? []), ...(pair.extra_after_ids ?? [])]))
  const named = (pair: PortfolioPair) => names.get(pair.id) || 'Grupa ' + pairs.indexOf(pair).toString().padStart(2, '0')
  const isNewGroup = group === newComparisonGroup
  const selectedGroup = !isNewGroup && group ? pairs.find(pair => pair.id === group) : undefined
  const nextPhase: ComparisonPhase = selectedGroup?.before_id ? 'after' : 'before'
  const selectedPhase = isNewGroup || allowMultiple ? phase : nextPhase
  const canSaveGroup = isNewGroup ? !!groupName.trim() : !!selectedGroup && (allowMultiple || !selectedGroup[comparisonSlot[nextPhase]])

  useEffect(() => {
    if (!context && !grouping && !preview && !editingGroupId) return
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (context) setContext(null)
        else if (grouping) setGrouping(null)
        else if (preview) { setPreview(null); request.current += 1 }
        else setEditingGroupId('')
      }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [context, grouping, preview, editingGroupId])

  async function showPreview(row: PortfolioMedia) {
    const seq = ++request.current
    setContext(null)
    setPlayingVideo(false)
    setPreview({ row })
    try {
      const photo = asPhoto(row, await portfolioUrls(client, [row]))
      if (seq === request.current) setPreview({ row, photo })
      if (!photo) throw new Error('Pregled datoteke nije dostupan.')
    } catch (error) {
      if (seq === request.current) { setPreview(null); setFailure(portfolioError(error)) }
    }
  }

  function showMenu(row: PortfolioMedia, x: number, y: number, inPreview = false) {
    if (busy) return
    setContext({ row: get(row.id) ?? row, inPreview, x: Math.max(6, Math.min(x, window.innerWidth - 285)), y: Math.max(6, Math.min(y, window.innerHeight - 235)) })
  }

  function setVisibility(row: PortfolioMedia, published: boolean) {
    setContext(null)
    if (published === row.published) return
    request.current += 1
    setPreview(null)
    void run('Spremanje…', async () => {
      if (!published) { await hidePortfolioMedia(client, row); return }
      const result = await client.from('salon_portfolio_media').update({ published: true }).eq('id', row.id).select('id').single()
      if (result.error) throw result.error
    }, published ? 'Stavka je javna.' : row.legacy ? 'Stavka je skrivena iz galerije. Stara izravna poveznica još postoji.' : 'Stavka je privatna.')
  }
  const editingGroup = pairs.find(pair => pair.id === editingGroupId)
  const ungrouped = media.filter(row => !pairIds.has(row.id))
  const pendingMedia = ungrouped.find(row => row.id === addingMediaId)
  const groupMembers = (pair: PortfolioPair, side: ComparisonPhase) =>
    [pair[comparisonSlot[side]], ...((side === 'before' ? pair.extra_before_ids : pair.extra_after_ids) ?? [])]
      .flatMap(id => { const row = get(id); return row ? [row] : [] })
  const groupIsVisible = (pair: PortfolioPair) => pair.published &&
    groupMembers(pair, 'before').some(row => row.published) && groupMembers(pair, 'after').some(row => row.published)

  async function editMember(pair: PortfolioPair, row: PortfolioMedia, side: ComparisonPhase | null) {
    await run('Spremanje…', async () => {
      const result = await client.rpc('edit_salon_portfolio_group_member', {p_group: pair.id, p_media: row.id, p_phase: side})
      if (result.error) throw result.error
    }, side ? 'Slika je premještena.' : 'Slika je izbačena iz grupe, ali ostaje u galeriji.')
  }

  const thumb = (row: PortfolioMedia) => row.legacy ? row.thumb_path : urls.get(row.thumb_path)
  const legacyRows = media.filter(row => row.legacy)
  const shown = media.filter(row => filter === 'all' || (filter === 'public' ? row.published : !row.published))
  const menu = context && <>
        <div className="portfolio-admin-menu-backdrop" onClick={() => setContext(null)} onContextMenu={event => { event.preventDefault(); setContext(null) }} />
        <div className="portfolio-admin-menu" style={{ left: context.x, top: context.y }} aria-label="Opcije stavke" role="group">
          <button type="button" autoFocus aria-pressed={context.row.published} onClick={() => setVisibility(context.row, true)}>Javno</button>
          <button type="button" aria-pressed={!context.row.published} onClick={() => setVisibility(context.row, false)}>Privatno</button>
          <button type="button" disabled={!groupsReady || pairIds.has(context.row.id)} onClick={() => {
            if (context.inPreview) { setPreview(null); request.current += 1 }
            setGrouping(context.row); setContext(null); setPhase('before')
            setGroup(''); setGroupName(''); setFailure('')
          }}>Dodaj u usporedbu (Prije / Poslije)</button>
        </div>
      </>
  return <section className="panel portfolio-admin">
    <div className="panel-head"><div><p className="eyebrow">STRANICA SALONA</p><h2>Javna galerija</h2></div></div>
    <p>Klikni sličicu za veći prikaz. Na povećanoj slici klikni za javni ili privatni prikaz i dodavanje u usporedbu.</p>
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
      {pairs.length > 0 && <div className="portfolio-admin-cards">{pairs.map(pair => {
        const first = get(pair.before_id)
        const second = get(pair.after_id)
        async function changePair(publish: boolean) {
          const result = await client.from('salon_portfolio_pairs').update({ published: publish }).eq('id', pair.id).select('id').single()
          if (result.error) throw result.error
        }
        if (allowMultiple && groupsReady) return <article key={pair.id}><button type="button" className="portfolio-group-open"
          onClick={() => {setEditingGroupId(pair.id);setConfirmGroupDelete(false);setAddingMediaId('');setAddingPhase('before')}}>
          <strong>{named(pair)}</strong>
          <div className="portfolio-admin-duo">{(['before','after'] as const).map(side => {
            const members = groupMembers(pair,side)
            return <div key={side}>{side === 'before' ? 'Prije' : 'Poslije'} ({members.length})
              {members[0] && <img alt="" src={thumb(members[0])} loading="lazy" />}
            </div>
          })}</div>
          <span>{groupIsVisible(pair) ? 'Javna grupa' : pair.published ? 'Čeka javnu sliku prije i poslije' : 'Grupa skrivena'}</span>
        </button></article>
        return <article key={pair.id}><h3>{named(pair)}</h3>
          <div className="portfolio-admin-duo">{([['Prije', pair.before_id, pair.extra_before_ids], ['Poslije', pair.after_id, pair.extra_after_ids]] as const).map(([title, lead, extras]) => {
            const members = [lead, ...(extras ?? [])].flatMap(id => { const row = get(id); return row ? [row] : [] })
            return <div key={title}><strong>{title} ({members.length})</strong>
              <div className="portfolio-group-thumbs">{members.map(row => <button key={row.id} type="button" className="portfolio-admin-thumb" aria-label={'Povećaj: ' + row.label} onClick={() => void showPreview(row)}>
                <img alt="" src={thumb(row)} loading="lazy" />
              </button>)}</div></div>
          })}</div>
          <p>{pair.published ? (first?.published && second?.published ? 'Par je javan' : 'Par nije vidljiv jer je jedna stavka skrivena') : first && second ? 'Nacrt' : 'Nedostaje jedna stavka'}</p>
          <div className="portfolio-admin-controls">
            <button type="button" className="secondary" disabled={!!busy || (!pair.published && (!first?.published || !second?.published))}
              onClick={() => void run('Spremanje…', () => changePair(!pair.published), pair.published ? 'Par je skriven; javne stavke vidljive su zasebno.' : 'Par je objavljen.')}>{pair.published ? 'Sakrij par' : 'Objavi par'}</button>
            <button type="button" className="secondary" disabled={!!busy} onClick={() => void run('Razdvajanje…', async () => {
              const result = await client.from('salon_portfolio_pairs').delete().eq('id', pair.id).select('id').single()
              if (result.error) throw result.error
            }, 'Par je razdvojen. Obje stavke su zadržane.')}>Razdvoji par</button>
          </div>
          {!pair.published && (!first?.published || !second?.published) && <small>Najprije dodaj i označi obje stavke kao javne.</small>}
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
      <div className="portfolio-admin-thumbs">{shown.map(row => <article key={row.id}>
        <button type="button" className="portfolio-admin-thumb" aria-label={'Povećaj: ' + row.label}
          onClick={() => void showPreview(row)}
          onContextMenu={event => { event.preventDefault(); showMenu(row, event.clientX, event.clientY) }}
          onKeyDown={event => {
            if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
              event.preventDefault()
              const rect = event.currentTarget.getBoundingClientRect()
              showMenu(row, rect.left, rect.bottom)
            }
          }}>
          <img alt="" src={thumb(row)} loading="lazy" decoding="async" />
          {row.video_path && <span className="portfolio-admin-play" aria-label="Video">▶</span>}
        </button>
        <p title={row.label}>{row.label}</p>
        <small>{row.published ? 'Javno' : 'Privatno'}{pairIds.has(row.id) ? ' · U usporedbi' : ''}</small>
      </article>)}</div>
      {context && !context.inPreview && menu}
      {!groupsReady && <small>Usporedbe još nisu dostupne za uređivanje.</small>}
      {grouping && <div className="portfolio-admin-modal-backdrop" onClick={() => setGrouping(null)}>
        <form className="portfolio-admin-modal" role="dialog" aria-modal="true" aria-label="Dodaj u usporedbu" onClick={event => event.stopPropagation()} onSubmit={event => {
          event.preventDefault()
          if (!canSaveGroup || busy) return
          const row = grouping
          void run('Spremanje grupe…', () => saveComparisonMember(client, row.id, selectedPhase, group, groupName), 'Stavka je dodana u grupu. Vidljivost nije promijenjena.').then(saved => { if (saved) setGrouping(null) })
        }}>
          <h3>Dodaj u usporedbu</h3>
          {busy && <p role="status">{busy}</p>}
          {failure && <p role="alert">{failure}</p>}
          <button type="button" className="secondary" aria-pressed={isNewGroup} onClick={() => { setGroup(newComparisonGroup); setPhase('before') }}>+ Kreiraj novu grupu</button>
          <label>Postojeća grupa <select autoFocus value={isNewGroup ? '' : group} onChange={event => { const id = event.target.value; setGroup(id); if (allowMultiple) setPhase(pairs.find(pair => pair.id === id)?.before_id ? 'after' : 'before') }} disabled={!pairs.length}>
            <option value="">{pairs.length ? 'Odaberi postojeću grupu' : 'Još nema grupa'}</option>
            {pairs.map(pair => {
              const full = !allowMultiple && !!(pair.before_id && pair.after_id)
              return <option key={pair.id} value={pair.id} disabled={full}>{named(pair)}{full ? ' (popunjeno)' : ''}</option>
            })}
          </select></label>
          {isNewGroup && <label>Interni naziv grupe <input value={groupName} onChange={event => setGroupName(event.target.value)} autoComplete="off" maxLength={100} placeholder="Upiši naziv nove grupe" autoFocus required /></label>}
          {(isNewGroup || (allowMultiple && selectedGroup)) && <label>Mjesto <select value={phase} onChange={event => { setPhase(event.target.value as ComparisonPhase) }}>
              <option value="before">Prije</option><option value="after">Poslije</option>
            </select></label>}
          {!allowMultiple && selectedGroup && <p>Slobodno mjesto: <strong>{nextPhase === 'before' ? 'Prije' : 'Poslije'}</strong></p>}
          <small>Naziv nije javan. {allowMultiple ? 'Dodaj slike s istog tretmana.' : 'U grupu idu dvije stavke s istog tretmana.'}</small>
          <div className="portfolio-admin-controls">
            <button type="submit" className="primary" disabled={!canSaveGroup || !!busy}>Spremi u grupu</button>
            <button type="button" className="secondary" onClick={() => setGrouping(null)}>Odustani</button>
          </div>
        </form>
      </div>}
      {editingGroup && <div className="portfolio-admin-modal-backdrop" onClick={() => {if (!busy) setEditingGroupId('')}}>
        <div className="portfolio-admin-modal portfolio-admin-group-editor" role="dialog" aria-modal="true" aria-label="Uredi grupu" onClick={event => event.stopPropagation()}>
          <h3>{named(editingGroup)}</h3>
          <label className="portfolio-admin-ack"><input type="checkbox" checked={editingGroup.published} disabled={!!busy} onChange={event => {
            const publish = event.currentTarget.checked
            void run('Spremanje…', async () => {
              const result = localPreview ? await client.from('salon_portfolio_pairs').update({published: publish}).eq('id', editingGroup.id).select('id').single() : await client.rpc('set_salon_portfolio_group_visibility',{p_group:editingGroup.id,p_published:publish})
              if (result.error) throw result.error
            }, publish ? 'Javni prikaz grupe je uključen.' : 'Javni prikaz grupe je isključen.')
          }} /> Prikaži grupu javno</label>
          <small>{groupIsVisible(editingGroup) ? 'Grupa je vidljiva posjetiteljima.' : editingGroup.published ? 'Prikazat će se kad ima barem jednu javnu sliku na svakoj strani.' : 'Grupa nije javna. Pojedinačne slike zadržavaju svoju vidljivost.'}</small>
          {failure && <p role="alert">{failure}</p>}
          <div className="portfolio-admin-duo">{(['before','after'] as const).map(side => {
            const members = groupMembers(editingGroup, side)
            return <section key={side}><h4>{side === 'before' ? 'Prije' : 'Poslije'} ({members.length})</h4>
              <div className="portfolio-group-members">{members.map(row => <article key={row.id}>
                <img alt={row.label} src={thumb(row)} loading="lazy" />
                <label>{row.label}<select aria-label={'Strana: ' + row.label} value={side} disabled={!!busy}
                  onChange={event => void editMember(editingGroup, row, event.target.value as ComparisonPhase)}><option value="before">Prije</option><option value="after">Poslije</option></select></label>
                <button type="button" className="secondary" disabled={!!busy} onClick={() => void editMember(editingGroup, row, null)}>Izbaci iz grupe</button>
              </article>)}</div>
            </section>
          })}</div>
          <form className="portfolio-group-add" onSubmit={event => {
            event.preventDefault()
            if (!pendingMedia || busy) return
            setAddingMediaId('')
            void run('Dodavanje…', () => saveComparisonMember(client, pendingMedia.id, addingPhase, editingGroup.id, ''), 'Slika je dodana.')
          }}>
            <h4>Dodaj sliku iz galerije</h4>
            <label>Slika <select value={addingMediaId} onChange={event => setAddingMediaId(event.target.value)} disabled={!!busy || !ungrouped.length}>
              <option value="">{ungrouped.length ? 'Odaberi sliku' : 'Nema slobodnih slika'}</option>
              {ungrouped.map(row => <option key={row.id} value={row.id}>{row.label}</option>)}
            </select></label>
            {pendingMedia && <img src={thumb(pendingMedia)} alt={pendingMedia.label} />}
            <label>Dodaj pod <select value={addingPhase} onChange={event => setAddingPhase(event.target.value as ComparisonPhase)}>
              <option value="before">Prije</option><option value="after">Poslije</option>
            </select></label>
            <button type="submit" className="primary" disabled={!pendingMedia || !!busy}>Dodaj u grupu</button>
          </form>
          {confirmGroupDelete && <div role="group" aria-label="Potvrda brisanja grupe">
            <p>Obrisat će se samo grupa. Slike i videi ostaju u galeriji sa svojom dosadašnjom vidljivošću.</p>
            <div className="portfolio-admin-controls">
              <button type="button" className="secondary" disabled={!!busy} onClick={() => setConfirmGroupDelete(false)}>Odustani</button>
              <button type="button" className="secondary" disabled={!!busy} onClick={() => {
                const groupId = editingGroup.id
                void run('Brisanje grupe…', async () => {
                  const result = localPreview
                    ? await client.from('salon_portfolio_pairs').delete().eq('id', groupId).select('id').single()
                    : await client.rpc('delete_salon_portfolio_group', {p_group:groupId})
                  if (result.error) {
                    if (result.error.code === 'PGRST202' || result.error.code === '42883') throw new Error('Brisanje grupa još nije uključeno u bazi.')
                    throw result.error
                  }
                }, 'Grupa je obrisana. Slike i videi su zadržani.').then(saved => {
                  if (saved) { setEditingGroupId(''); setConfirmGroupDelete(false) }
                })
              }}>Potvrdi brisanje grupe</button>
            </div>
          </div>}
          <div className="portfolio-admin-controls">
            <button type="button" className="secondary" autoFocus disabled={!!busy} onClick={() => setEditingGroupId('')}>Zatvori</button>
            {!confirmGroupDelete && <button type="button" className="secondary" disabled={!!busy} onClick={() => setConfirmGroupDelete(true)}>Obriši grupu</button>}
          </div>
        </div>
      </div>}
      {preview && <div className="portfolio-admin-modal-backdrop" onClick={() => { request.current += 1; setPreview(null) }}>
        <div className="portfolio-admin-modal portfolio-admin-preview" role="dialog" aria-modal="true" aria-label="Povećana stavka" onClick={event => event.stopPropagation()}>
          <h3>{preview.row.label}</h3>
          {!preview.photo ? <p>Učitavanje…</p> : playingVideo && preview.photo.video
            ? <video src={preview.photo.video} poster={preview.photo.src} controls autoPlay muted playsInline />
            : <button type="button" className="portfolio-admin-image-options" aria-label="Otvori izbornik stavke" aria-expanded={!!context?.inPreview}
                onClick={event => {
                  const rect = event.currentTarget.getBoundingClientRect()
                  showMenu(preview.row, event.detail ? event.clientX : rect.left, event.detail ? event.clientY : rect.top, true)
                }}
                onContextMenu={event => { event.preventDefault(); showMenu(preview.row, event.clientX, event.clientY, true) }}>
                <img alt={preview.row.label} src={preview.photo.src} />
              </button>}
          {context?.inPreview && menu}
          {preview.photo && !playingVideo && <small>Klikni sliku za opcije.</small>}
          {failure && <p role="alert">{failure}</p>}
          <div className="portfolio-admin-controls">
            {preview.photo?.video && <button type="button" className="secondary" onClick={() => setPlayingVideo(value => !value)}>{playingVideo ? 'Prikaži sliku' : 'Pokreni video'}</button>}
            {playingVideo && <button type="button" className="secondary" onClick={event => {
              const rect = event.currentTarget.getBoundingClientRect()
              showMenu(preview.row, rect.left, rect.top, true)
            }}>Opcije</button>}
            <button type="button" className="secondary" autoFocus onClick={() => { request.current += 1; setPreview(null) }}>Zatvori</button>
            <button type="button" className="secondary" disabled={!!busy || preview.row.legacy} onClick={() => {
              if (!window.confirm('Trajno obrisati ovu stavku iz galerije? Ako je u paru, par će se razdvojiti.')) return
              const row = preview.row
              request.current += 1; setPreview(null)
              void run('Brisanje…', () => deletePortfolioMedia(client, row), 'Stavka je obrisana.')
            }}>Obriši</button>
          </div>
        </div>
      </div>}
      {!shown.length && <p>Nema stavki za ovaj prikaz.</p>}
    </>}
  </section>
}
