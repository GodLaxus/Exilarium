/* Presentation only: relative assets from the supplied original artwork sheet. */
'use strict';
(() => {
 const SLOT_ARTWORK=Object.freeze(Object.fromEntries([
  ['mainHand','Main Hand','main-hand'],['offHand','Off Hand','off-hand'],['helmet','Helmet','helmet'],
  ['body','Body Armour','body-armour'],['gloves','Gloves','gloves'],['boots','Boots','boots'],
  ['amulet','Amulet','amulet'],['ring1','Ring 1','ring-1'],['ring2','Ring 2','ring-2'],
  ['belt','Belt','belt'],['lifeFlask','Life Flask','life-flask'],['manaFlask','Mana Flask','mana-flask'],
  ['charm1','Charm I','charm-1'],['charm2','Charm II','charm-2'],['charm3','Charm III','charm-3']
 ].map(([key,label,file],index)=>[key,Object.freeze({label,src:'./assets/slots/'+file+'.webp',pos:(index%3*50)+'% '+(Math.floor(index/3)*25)+'%'})])));
 const aliases={main:'mainHand',main2:'mainHand',off:'offHand',off2:'offHand'};
 const svgNS='http://www.w3.org/2000/svg';
 function gild(fallback,slot){
  const svg=fallback.querySelector('svg'), use=svg?.querySelector('use');
  const source=document.getElementById(use?.getAttribute('href')?.slice(1));
  if(!source||!use)return;
  const defs=document.createElementNS(svgNS,'defs'),gradient=document.createElementNS(svgNS,'linearGradient');
  const id='slot-gold-'+slot;
  gradient.id=id;gradient.setAttribute('x1','0%');gradient.setAttribute('y1','0%');gradient.setAttribute('x2','100%');gradient.setAttribute('y2','100%');
  for(const [offset,color] of [['0%','#fff3bd'],['38%','#e8bf72'],['70%','#a56f37'],['100%','#e8c680']]){
   const stop=document.createElementNS(svgNS,'stop');
   stop.setAttribute('offset',offset);stop.setAttribute('stop-color',color);gradient.append(stop);
  }
  defs.append(gradient);
  const shapes=Array.from(source.children,shape=>shape.cloneNode(true));
  for(const shape of shapes){
   for(const part of [shape,...shape.querySelectorAll('[stroke],[fill]')]){
    if(part.getAttribute('stroke')==='currentColor')part.setAttribute('stroke','url(#'+id+')');
    if(part.classList.contains('eci-tone')){part.setAttribute('fill','url(#'+id+')');part.setAttribute('fill-opacity','.28');}
   }
  }
  use.replaceWith(defs,...shapes);
 }
 function render(tile){
  if(tile.querySelector('.slot-art-frame'))return;
  const slot=tile.dataset.slot,key=aliases[slot]||slot, artwork=SLOT_ARTWORK[key];
  const glyph=tile.querySelector('.slot-glyph');
  if(!artwork||!glyph)return;
  const frame=document.createElement('span');
  frame.className='slot-art-frame';frame.setAttribute('aria-hidden','true');
  glyph.replaceWith(frame);frame.append(glyph);
  const img=new Image(28,28);
  img.alt='';img.decoding='async';img.hidden=true;img.dataset.slotArt=key;
  const complete=()=>{
   const ok=img.naturalWidth>0;
   if(!ok)gild(glyph,slot);
   img.hidden=!ok;glyph.hidden=ok;
   frame.dataset.slotArtState=ok?'image':'fallback';
  };
  img.addEventListener('load',complete,{once:true});
  img.addEventListener('error',complete,{once:true});
  frame.append(img);img.src=artwork.src;
  if(img.complete)complete();
 }
 window.CompendiumSlotArtwork=Object.freeze({SLOT_ARTWORK,render});
})();
