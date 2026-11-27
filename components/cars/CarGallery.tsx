'use client';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
export type GalleryPhoto = { src: string; thumbnail?: string; alt: string };
function Photo({photo,priority=false}:{photo:GalleryPhoto;priority?:boolean}) {
 const [failed,setFailed]=useState(false);
 return failed ? <div className="absolute inset-0 flex items-center justify-center text-text-muted" role="status">Fotografia indisponível</div> : <Image src={photo.src} alt={photo.alt} fill unoptimized={photo.src.startsWith('/media/')} priority={priority} sizes="(max-width: 1024px) 100vw, 66vw" className="object-contain" onError={()=>setFailed(true)}/>;
}
export function CarGallery({photos}:{photos:GalleryPhoto[]}) {
 const [selected,setSelected]=useState(0),[expanded,setExpanded]=useState(false);
 const opener=useRef<HTMLButtonElement>(null),dialog=useRef<HTMLDialogElement>(null),touch=useRef<number|null>(null);
 const index=Math.min(selected,Math.max(0,photos.length-1));
 const step=(direction:number)=>setSelected((index+direction+photos.length)%photos.length);
 useEffect(()=>{
  if(!expanded)return;
  const el=dialog.current,trigger=opener.current;el?.showModal();
  const previous=document.body.style.overflow;document.body.style.overflow='hidden';
  return()=>{el?.close();document.body.style.overflow=previous;trigger?.focus();};
 },[expanded]);
 if(!photos.length)return <div className="aspect-[4/3] flex items-center justify-center rounded-2xl border border-line bg-bg-2 text-text-muted">Fotografias por disponibilizar</div>;
 const navigation=<div className="flex justify-between items-center gap-3 py-3"><button type="button" disabled={photos.length<2} onClick={()=>step(-1)} aria-label="Fotografia anterior" className="px-4 py-2 border border-line rounded-lg disabled:opacity-40">←</button><span aria-live="polite">{index+1} / {photos.length}</span><button type="button" disabled={photos.length<2} onClick={()=>step(1)} aria-label="Fotografia seguinte" className="px-4 py-2 border border-line rounded-lg disabled:opacity-40">→</button></div>;
 return <section aria-label="Galeria de fotografias" onTouchStart={e=>{touch.current=e.changedTouches[0].clientX;}} onTouchEnd={e=>{if(touch.current!==null){const delta=e.changedTouches[0].clientX-touch.current;if(Math.abs(delta)>60)step(delta<0?1:-1);}touch.current=null;}}>
  <button ref={opener} type="button" aria-label="Ampliar fotografia" onClick={()=>setExpanded(true)} className="relative block aspect-[4/3] w-full rounded-2xl overflow-hidden shadow-card bg-bg-2 border border-line focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand"><Photo key={photos[index].src} photo={photos[index]} priority/><span className="absolute bottom-3 right-3 bg-black/70 text-white rounded-lg px-3 py-2 text-sm">Ampliar · {index+1}/{photos.length}</span></button>
  {navigation}
  {photos.length>1&&<div className="flex gap-2 overflow-x-auto pb-2" aria-label="Miniaturas">{photos.map((p,i)=><button key={p.src} type="button" onClick={()=>setSelected(i)} aria-label={'Selecionar fotografia '+(i+1)} aria-pressed={index===i} className={'relative shrink-0 w-24 h-20 rounded-lg overflow-hidden border-2 '+(index===i?'border-brand':'border-line')}><Photo photo={{...p,src:p.thumbnail??p.src}}/></button>)}</div>}
  {expanded&&<dialog ref={dialog} aria-label="Fotografias da viatura" onCancel={e=>{e.preventDefault();setExpanded(false);}} onKeyDown={e=>{if(e.key==='ArrowLeft'){e.preventDefault();step(-1);}if(e.key==='ArrowRight'){e.preventDefault();step(1);}}} className="fixed m-auto w-[95vw] max-w-6xl max-h-[95dvh] bg-bg-0 text-text border border-line rounded-2xl p-4 backdrop:bg-black/90"><div className="flex justify-end"><button autoFocus type="button" onClick={()=>setExpanded(false)} className="px-4 py-2 border border-line rounded-lg">Fechar</button></div><div className="relative h-[65dvh]"><Photo key={photos[index].src} photo={photos[index]}/></div>{navigation}</dialog>}
 </section>;
}


