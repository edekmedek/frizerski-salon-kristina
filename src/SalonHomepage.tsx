
import { useEffect, useRef, useState } from 'react'
import type { GalleryPhoto, GalleryTile } from './lib/salonPortfolio'
import { supabase } from './lib/supabase'
import { initialHomepagePhotos, loadHomepage } from './lib/homepagePortfolio'
import './salon-homepage.css'

const services = [
  { title: 'Bojenje i toniranje', brand: 'JOICO', detail: 'Profesionalne boje i napredne tehnike za nijansu koja pristaje tebi i tvojoj kosi.' },
  { title: 'Keratinsko zaglađivanje', brand: 'COCOCHOCO', detail: 'Njega za kosu koju je teško oblikovati, za glađi izgled i jednostavnije stiliziranje.' },
  { title: 'Intenzivna njega', brand: 'MEDAVITA PRODIGE', detail: 'Tretman za poroznu i oštećenu kosu, prilagođen njezinu stanju. Njega počinje u salonu i nastavlja se kod kuće.' },
]

const serviceDetails = [
  {
    "id": "joico",
    "brand": "JOICO",
    "intro": "Bojenje nije samo odabir nijanse. Prvo pogledam prirodnu boju, prethodna bojenja i stanje vlasi pa predložim tehniku i ritam održavanja koji ti odgovaraju.",
    "sections": [
      [
        "Bojenje",
        "Za osvježenje nijanse, bogatiji ton ili prekrivanje sijedih biram boju prema tvojoj podlozi i željenom završetku."
      ],
      [
        "Posvjetljivanje i toniranje",
        "Pramenovi daju dimenziju. Tonerom mogu ublažiti toplinu nakon posvjetljivanja ili naglasiti toplije, zlatne tonove."
      ],
      [
        "Održavanje nijanse",
        "Na kraju dogovorimo njegu kod kuće i kada ima smisla osvježiti ton."
      ]
    ],
    "source": "https://www.joico.com/pro-color/"
  },
  {
    "id": "cocochoco",
    "brand": "COCOCHOCO",
    "intro": "Keratinsko zaglađivanje ima smisla kad ti kosa teško drži oblik ili se na vlazi brzo napuše. Cilj je da je lakše feniraš i oblikuješ kod kuće.",
    "sections": [
      [
        "Kome može odgovarati",
        "Gustoj, valovitoj ili neposlušnoj kosi kojoj želiš uredniji izgled bez svakodnevnog peglanja."
      ],
      [
        "Što gledam prije tretmana",
        "Važno je je li kosa bojena, posvijetljena ili osjetljiva te želiš li zadržati dio prirodnog vala."
      ],
      [
        "Njega poslije",
        "Objasnim što koristiti za pranje i njezino održavanje. Rezultat se razlikuje ovisno o kosi, odabranom tretmanu i njezi."
      ]
    ],
    "source": "https://cocochoco.hr/pages/cocochoco-keratinski-tretmani"
  },
  {
    "id": "medavita",
    "brand": "MEDAVITA PRODIGE",
    "intro": "Intenzivna njega za poroznu i oštećenu kosu, primjerice nakon posvjetljivanja ili čestog oblikovanja toplinom. Počinje u salonu, a nastavlja se kod kuće.",
    "sections": [
      [
        "Procjena vlasi",
        "Pogledam koliko je kosa porozna, kako se ponašaju duljine i vrhovi te koje je tretmane već prošla."
      ],
      [
        "Program u salonu",
        "Prema brošuri, plan obuhvaća od jednog do četiri salonska tretmana, ovisno o procjeni stanja kose."
      ],
      [
        "Četiri tjedna kod kuće",
        "Salonski tretman slijedi četverotjedna kućna njega prema dogovorenom programu."
      ]
    ],
    "source": null
  }
]

function ServiceIllustration({id}:{id:string}) {
  if(id==='joico') return <figure className="sh-illustration sh-art-joico">
    <svg viewBox="0 0 480 156" role="img" aria-label="Ilustracija četiriju tonova: čokolada, bakar, med i bež">
      {['#4b3031','#a45a3d','#cb9b60','#ebd5b2'].map((color,i)=><g key={color} transform={'translate('+(42+104*i)+' 0)'}>
        <path d="M22 18 C63 43 84 78 47 126 C50 89 2 65 22 18Z" fill={color}/>
        <path d="M25 25 C28 53 69 70 50 114 M33 32 C51 51 77 79 54 108 M24 36 C22 60 49 81 49 100" fill="none" stroke="#fff3df" strokeOpacity=".58" strokeWidth="2"/>
      </g>)}
    </svg><figcaption>Ilustracija toplih i neutralnih tonova, ne karta boja.</figcaption>
  </figure>
  if(id==='cocochoco') return <figure className="sh-illustration sh-art-keratin">
    <svg viewBox="0 0 480 150" role="img" aria-label="Shematski prikaz zaglađivanja vlasi">
      <g fill="none" strokeLinecap="round" strokeWidth="5">
        {[40,60,80,100].map((y,i)=><path key={y} d={'M42 '+y+' C70 '+(y-27)+' 112 '+(y+28)+' 144 '+y+' S181 '+(y-11)+' 199 '+y} stroke={i%2?'#96685e':'#c79177'}/>)}
        <path d="M221 70h38m-10-10 10 10-10 10" stroke="#87535c" strokeWidth="2"/>
        {[40,60,80,100].map((y,i)=><path key={y} d={'M281 '+y+' C336 '+(y-14)+' 380 '+(y+14)+' 436 '+y} stroke={i%2?'#96685e':'#c79177'}/>)}
      </g>
    </svg><figcaption>Shematski prikaz zaglađivanja, ne fotografija rezultata.</figcaption>
  </figure>
  return <figure className="sh-illustration sh-art-prodige">
    <svg viewBox="0 0 480 150" role="img" aria-label="Program njege: procjena, njega u salonu i nastavak kod kuće">
      <path d="M75 64H405" fill="none" stroke="#b09bba" strokeDasharray="3 7" strokeWidth="3" />
      {['Procjena','Salon','Kod kuće'].map((label,i)=><g key={label} transform={'translate('+(78+161*i)+' 0)'}>
        <circle cy="64" r="32" fill={['#775768','#9c7084','#684962'][i]}/>
        <text y="72" textAnchor="middle" fill="#fff" fontSize="22" fontFamily="Georgia">{i+1}</text>
        <text y="120" textAnchor="middle" fill="#442b40" fontSize="17" fontFamily="Segoe UI, sans-serif">{label}</text>
      </g>)}
    </svg><figcaption>Tri koraka njege Medavita Prodige.</figcaption>
  </figure>
}

function ServiceMark({index}:{index:number}) {
  return <svg className="sh-service-mark" viewBox="0 0 160 110" fill="none" aria-hidden="true">
    {index===0 ? <>
      <path d="M47 98C13 65 34 19 68 13c-17 30-8 54 18 67-14 16-28 23-39 18Z" fill="#dbb6a2" fillOpacity=".52"/>
      <path d="M74 98c-28-27-10-73 26-87-12 30-3 50 21 65-19 18-34 25-47 22Z" fill="#ad6b50" fillOpacity=".76"/>
      <path d="M102 97c-24-24-12-58 17-70-7 22-1 35 19 45-12 15-24 24-36 25Z" fill="#ead1ac"/>
      <path d="M66 21C42 51 46 77 57 88M101 17C74 49 81 72 91 89M119 34c-16 20-12 34-1 46" stroke="#f6dec9" strokeWidth="1.5" strokeLinecap="round"/>
    </> : index===1 ? <>
      <path d="M21 39c28-35 45 21 76-5 17-14 30-18 50-16M17 56c29-35 49 22 80-4 17-14 33-20 50-18M15 73c32-34 51 20 82-6 17-14 32-19 50-17M20 88c29-28 49 20 77-3 17-14 32-20 50-18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/>
      <path d="M124 78v20m-10-10h20" stroke="#f4e3bf" strokeWidth="1.4" strokeLinecap="round"/>
    </> : <>
      <path d="M80 9c-9 22-42 45-42 66a42 42 0 0 0 84 0C122 54 89 31 80 9Z" fill="currentColor" fillOpacity=".16" stroke="currentColor" strokeWidth="1.7"/>
      <path d="M66 95c-10-11-9-24 6-40M82 34c9 14 29 28 29 43" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
      <path d="M128 21v17m-8.5-8.5h17M31 40v12m-6-6h12" stroke="#f2d2e6" strokeLinecap="round"/>
    </>}
  </svg>
}

export function SalonHomepage({onGallery,onClient,onAdmin,onPrices}:{onGallery:(tile?:GalleryTile)=>void;onClient:()=>void;onAdmin:()=>void;onPrices:()=>void}) {
  const [content,setContent]=useState(()=>({photos:supabase?[]:initialHomepagePhotos(),comparisons:[] as GalleryTile[]}))
  const [csvUrl,setCsvUrl]=useState('/cjenik/')
  const showcase=content.photos
  const visible=content.comparisons
  useEffect(()=>{
    const controller=new AbortController()
    void fetch('/cjenik/manifest.json',{cache:'no-store',signal:controller.signal}).then(response=>{if(!response.ok)throw Error();return response.json()}).then((manifest:{current?:string})=>{if(typeof manifest.current==='string'&&/^[A-Z0-9_]+\.csv$/.test(manifest.current))setCsvUrl('/cjenik/'+manifest.current)}).catch(()=>{})
    const client=supabase
    let active=true
    if(client)void loadHomepage(client).then(value=>{if(active)setContent(value)}).catch(()=>{})
    return ()=>{active=false;controller.abort()}
  },[])
  const featured = visible.filter(tile=>tile.after).slice(0,3)
  const [detail,setDetail] = useState<number|null>(null)
  const [showcasePhoto,setShowcasePhoto] = useState<GalleryPhoto|null>(null)
  const photoDialog = useRef<HTMLDialogElement>(null)
  const serviceDialog = useRef<HTMLDialogElement>(null)
  const activeService = detail === null ? null : serviceDetails[detail]
  return <main className="salon-home">
    <img className="sh-salon-bg" src="/salon-hero.jpg" alt="Interijer Frizerskog salona Kristina" fetchPriority="high" />
    <header className="sh-header sh-wrap">
      <a className="sh-brand" href="#vrh" aria-label="Frizerski salon Kristina, naslovnica"><span>Kristina</span><small>FRIZERSKI SALON</small></a>
      <nav aria-label="Glavni izbornik">
        <a href="#usluge">Usluge</a>
        <a href="#radovi">Radovi</a>
        <a href="#o-meni">O meni</a>
      </nav>
      <div className="sh-access">
        <button type="button" className="sh-button sh-outline" onClick={onClient}>Prijava klijenata</button>
      </div>
    </header>
    <section className="sh-hero sh-hero-mosaic" id="vrh" aria-labelledby="sh-home-title">
      <div className="sh-wrap">
        <h1 className="sh-sr-only" id="sh-home-title">Frizerski salon Kristina</h1>
        {showcase.length > 0 && <div className="sh-mosaic" data-count={showcase.length}>
          {showcase.map((photo,i)=><button type="button" className="sh-mosaic-tile" key={photo.src} aria-label={'Povećaj fotografiju rada ' + (i+1)} aria-haspopup="dialog" onClick={()=>{setShowcasePhoto(photo);photoDialog.current?.showModal()}}>
            <img src={photo.src} alt="" decoding="async" fetchPriority={i===0?'high':'auto'}/>
          </button>)}
        </div>}
        <div className="sh-actions sh-photo-actions"><button type="button" className="sh-button" onClick={onClient}>Zatraži termin</button><button type="button" className="sh-link" onClick={()=>onGallery()}>Otvori galeriju <span aria-hidden="true">↗</span></button></div>
      </div>
    </section>
    <section className="sh-work sh-wrap" id="radovi">
      <div className="sh-section-heading">
        <div><p className="sh-kicker">STVARNI RADOVI</p><h2>Prije i poslije</h2></div>
        <button className="sh-link" type="button" onClick={()=>onGallery()}>Otvori galeriju <span aria-hidden="true">↗</span></button>
      </div>
      {featured.length > 0 ? <div className="sh-work-grid">{featured.map((tile,i)=><button type="button" key={tile.key} className="sh-pair" onClick={()=>onGallery(tile)} aria-label={'Otvori usporedbu ' + (i+1)}>
        <span className="sh-pair-side"><img src={tile.thumb} alt="" loading="lazy" /><strong>Prije</strong></span>
        <span className="sh-pair-side"><img src={tile.after?.thumb} alt="" loading="lazy" /><strong>Poslije</strong></span>
      </button>)}</div> : <p>Pogledaj moje radove i pronađi ideju za sljedeću frizuru.</p>}
    </section>
    <section className="sh-core sh-wrap" id="usluge" aria-labelledby="sh-core-title">
      <p className="sh-kicker">USLUGE SALONA</p><h2 id="sh-core-title">Od šišanja do gotove frizure</h2>
      <div className="sh-core-grid">
        <article><h3>Žensko šišanje</h3><p>Mogu osvježiti postojeći rez ili predložiti novi oblik prema tome kako najčešće nosiš kosu.</p></article>
        <article><h3>Muško šišanje</h3><p>Uređujem postojeću frizuru, a ako želiš promjenu, zajedno biramo rez i duljinu.</p></article>
        <article><h3>Oblikovanje frizura</h3><p>Oblikujem kosu za svaki dan i za posebne prilike. Reci mi kakvu frizuru želiš i koliko vremena imaš za održavanje.</p></article>
      </div>
    </section>
    <section className="sh-services" id="koloristika-i-njega"><div className="sh-wrap">
      <p className="sh-kicker">MOJA SPECIJALNOST</p><h2>Koloristika i njega kose</h2><p className="sh-specialty-copy">Radim s profesionalnim JOICO bojama i naprednim tehnikama bojenja. Prije tretmana pogledam u kakvom je stanju kosa i zajedno dogovorimo rezultat. Za keratinsko zaglađivanje koristim COCOCHOCO, a za intenzivnu njegu oštećene kose Medavita Prodige.</p>
      <div className="sh-service-grid">{services.map((service,i)=><article key={service.brand} className="sh-service" data-brand={serviceDetails[i].id}>
        <button type="button" className="sh-service-trigger" aria-haspopup="dialog" aria-label={'Više o ' + service.brand} onClick={()=>{setDetail(i);serviceDialog.current?.showModal()}}>
          <span className="sh-service-top"><span className="sh-kicker">{service.brand}</span></span><ServiceMark index={i} />
          <span className="sh-service-title">{service.title}</span><span className="sh-service-desc">{service.detail}</span>
          <span className="sh-service-more">Saznaj više <span aria-hidden="true">↗</span></span>
        </button>
      </article>)}</div>
    </div></section>
    <section className="sh-about sh-wrap" id="o-meni">
      <img src="/kristina-karikatura.jpeg" alt="Kristinina karikatura" loading="lazy" />
      <div><p className="sh-kicker">TKO RADI TVOJU KOSU</p><h2>Ja sam Kristina.</h2><p>Svaki termin radim osobno. Prvo razgovaramo o tome što želiš i pogledam u kakvom je stanju kosa. Dogovorimo šišanje ili oblikovanje, a ako želiš promjenu boje ili njegu, predložim ti što ima smisla za tvoju kosu.</p></div>
    </section>
    <section className="sh-book" id="termin"><div className="sh-wrap">
      <p className="sh-kicker">TERMINI PREMA DOGOVORU</p><h2>Dogovorimo termin.</h2>
      <p>Reci mi što želiš napraviti i kad ti odgovara. Termin ti potvrđujem osobno.</p>
      <button className="sh-button" type="button" onClick={onClient}>Ulaz za klijente</button>

    </div></section>
    <footer className="sh-footer sh-wrap"><strong>Salon Kristina</strong><span>Školska 18, Pušćine, 40305 Nedelišće</span>
      <nav className="sh-footer-utils" aria-label="Cjenik i administracija">
        <button type="button" onClick={onPrices}>Cjenik</button>
        <a href={csvUrl}>CSV</a>
        <a href="/cjenik/" target="_blank" rel="noreferrer">Arhiva cjenika</a>
        <button type="button" onClick={onAdmin} aria-haspopup="dialog">Administracija</button>
      </nav>
    </footer>
    <dialog ref={photoDialog} className="sh-photo-dialog" aria-label="Fotografija rada" onClose={()=>setShowcasePhoto(null)}>
      <form method="dialog"><button className="sh-sheet-close" aria-label="Zatvori fotografiju">×</button></form>
      {showcasePhoto && <img src={showcasePhoto.src} alt="Fotografija rada iz salona" />}
    </dialog>
    <dialog ref={serviceDialog} className="sh-detail-sheet" aria-label={activeService?.brand ?? 'Opis usluge'}>
      {activeService && <><div className="sh-sheet-head"><div><p className="sh-kicker">{activeService.brand}</p><h2>{services[detail!].title}</h2></div><form method="dialog"><button className="sh-sheet-close" aria-label="Zatvori opis">×</button></form></div>
        <p className="sh-sheet-intro">{activeService.intro}</p>
        <ServiceIllustration id={activeService.id} />
        <div className="sh-sheet-sections">{activeService.sections.map(([title,copy])=><section key={title}><h3>{title}</h3><p>{copy}</p></section>)}</div>
        {activeService.source && <a className="sh-sheet-source" href={activeService.source} target="_blank" rel="noreferrer">Više o brendu ↗</a>}
      </>}
    </dialog>
  </main>
}
