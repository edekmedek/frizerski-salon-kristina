import { useState } from 'react'
import type { HomepageChoice } from './lib/homepagePortfolio'
import './homepage-photo-editor.css'

export function HomepagePhotos({choices,selected,canSave,onSave}:{choices:HomepageChoice[];selected:HomepageChoice[];canSave:boolean;onSave:(ids:string[])=>Promise<string|null>}) {
  const [draft,setDraft]=useState(()=>selected.map(item=>item.id))
  const [editing,setEditing]=useState<number|null>(null)
  const [busy,setBusy]=useState(false)
  const [status,setStatus]=useState('')
  const [search,setSearch]=useState('')
  const byId=new Map(choices.map(photo=>[photo.id,photo]))
  const filtered=choices.filter(photo=>photo.label.toLocaleLowerCase('hr').includes(search.trim().toLocaleLowerCase('hr')))
  function move(i:number,by:number) {
    const next=draft.slice(); [next[i],next[i+by]]=[next[i+by],next[i]];setDraft(next);setStatus('')
  }
  function choose(photo:HomepageChoice) {
    if(editing===null || draft.includes(photo.id)) return
    const next=draft.slice();next[editing]=photo.id;setDraft(next);setEditing(null);setStatus('')
  }
  async function save(){
    setBusy(true);setStatus('')
    try {const error=await onSave(draft);setStatus(error ?? 'Fotografije naslovnice spremljene.')}
    finally {setBusy(false)}
  }
  return <section className="panel demo-home-editor" aria-labelledby="home-photo-title">
    <h2 id="home-photo-title">Fotografije naslovnice</h2>
    <p>Odaberi do šest fotografija iz javne galerije. Klikni mjesto za zamjenu, a strelicama promijeni redoslijed. Uklanjanje odavde ne briše fotografiju iz galerije.</p>
    <div className="demo-home-slots">
      {draft.map((id,i)=>{const photo=byId.get(id);return <article key={id}>
        <button className="demo-home-picture" type="button" aria-label={'Zamijeni fotografiju '+(i+1)} aria-pressed={editing===i} disabled={busy} onClick={()=>{setSearch('');setEditing(i)}}>
          {photo&&<img src={photo.thumb} alt="" />}<span>{i+1}. {i===1?'Središnja fotografija':'Zamijeni'}</span>
        </button>
        <div className="demo-home-tools">
          <button type="button" className="secondary" aria-label={'Pomakni fotografiju '+(i+1)+' ranije'} title="Pomakni ranije" disabled={!i||busy||editing!==null} onClick={()=>move(i,-1)}>←</button>
          <button type="button" className="secondary" aria-label={'Pomakni fotografiju '+(i+1)+' kasnije'} title="Pomakni kasnije" disabled={i===draft.length-1||busy||editing!==null} onClick={()=>move(i,1)}>→</button>
          <button type="button" className="secondary" aria-label={'Ukloni fotografiju '+(i+1)+' s naslovnice'} disabled={busy||editing!==null} onClick={()=>{setDraft(draft.filter((_,idx)=>idx!==i));setStatus('')}}>×</button>
        </div>
      </article>})}
      {draft.length<6&&<button type="button" className="secondary demo-home-add" disabled={busy} onClick={()=>{setSearch('');setEditing(draft.length)}}>+ Dodaj fotografiju</button>}
    </div>
    {editing!==null&&<div className="demo-home-picker" aria-label="Odabir iz javne galerije">
      <div className="demo-home-picker-head"><h3>Odaberi fotografiju za mjesto {editing+1}</h3><button type="button" className="secondary" onClick={()=>setEditing(null)}>Odustani od odabira</button></div>
      <label>Pronađi fotografiju <input type="search" autoFocus value={search} onChange={event=>setSearch(event.target.value)} /></label>
      <div className="demo-home-options">{filtered.map(photo=><button type="button" className="demo-home-picture" key={photo.id} disabled={draft.includes(photo.id)} onClick={()=>choose(photo)}>
        <img src={photo.thumb} alt="" loading="lazy"/><span>{photo.label}{draft.includes(photo.id)?' · odabrana':''}</span>
      </button>)}</div>
      {!filtered.length&&<p>Nema fotografija za ovaj upit.</p>}
    </div>}
    <div className="demo-home-picker-head"><button type="button" className="primary" disabled={!canSave||busy||editing!==null} onClick={()=>void save()}>{busy?'Spremam…':'Spremi naslovnicu'}</button><span role="status">{status}</span></div>
  </section>
}
