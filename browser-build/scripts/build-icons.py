"""Regenerate the inline icon sprite/runtime and original WebP artwork.
Requires Pillow (WebP) and Playwright Chromium for --rebuild-art; normal builds
use the checked-in WebPs. Does not download anything.
"""
from pathlib import Path
import argparse, base64, io, json, os, re

parser=argparse.ArgumentParser()
parser.add_argument('--check',action='store_true')
parser.add_argument('--rebuild-art',action='store_true')
args=parser.parse_args()
root=Path(__file__).resolve().parents[1]
registry=json.loads((root/'assets/icons.json').read_text())
palettes={
 'divine':('#e1cb86','#fff3cb','#493c5f'),
 'chaos':('#d98d80','#ffce9a','#4a2538'),
 'exalted':('#dca359','#ffe3a2','#5d3923'),
 'omen':('#c7a0ec','#f2dcff','#413348'),
 'essence':('#7fd5c4','#c8fff0','#214648'),
 'rune':('#a4bcc8','#e7f1e3','#344a52'),
 'gem':('#93bbf5','#d7f1ff','#283b64'),
 'fragment':('#c7a781','#f5e7c1','#484133'),
 'scrap':('#aeb2bf','#ededdd','#383a47'),
}
assert all(re.fullmatch(r'[a-z][a-z-]+',k) and set(v)=={'outline','accent'} for k,v in registry.items())
assert all(re.fullmatch(r'[MmZzLlHhVvCcSsQqTtAaEe0-9.\s,\-]+',d) for v in registry.values() for d in v.values())
art=root/'assets/market-art'
if args.rebuild_art:
 from PIL import Image
 from playwright.sync_api import sync_playwright
 driver=sync_playwright().start()
 browser=driver.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':64,'height':64},device_scale_factor=4)
 art.mkdir(exist_ok=True)
 for key,(rim,light,base) in palettes.items():
  shape=registry[key]
  svg=f'''<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <defs><radialGradient id="glow" cx=".38" cy=".29" r=".72"><stop stop-color="{base}"/><stop offset="1" stop-color="#100e14"/></radialGradient><linearGradient id="rim" x2="1" y2="1"><stop stop-color="{light}"/><stop offset=".46" stop-color="{rim}"/><stop offset="1" stop-color="#64513f"/></linearGradient></defs>
  <circle cx="32" cy="32" r="29" fill="#100e12" stroke="{rim}" stroke-width="1.4"/>
  <circle cx="32" cy="32" r="26" fill="url(#glow)" stroke="{rim}" stroke-opacity=".5" stroke-width=".8"/>
  <path d="M32 7v4m0 42v4M7 32h4m42 0h4M14 14l3 3m30 30 3 3m0-36-3 3M17 47l-3 3" stroke="{rim}" stroke-opacity=".8" stroke-width="1.1" stroke-linecap="round"/>
  <g transform="translate(11 11) scale(1.75)">
   <path d="{shape['accent']}" fill="{rim}" fill-opacity=".16"/>
   <path d="{shape['outline']}" fill="none" stroke="#0b090a" stroke-width="2.45" stroke-linejoin="round" stroke-linecap="round"/>
   <path d="{shape['outline']}" fill="none" stroke="{light}" stroke-width="1.35" stroke-linejoin="round" stroke-linecap="round"/>
  </g></svg>'''
  page.set_content('<style>body{margin:0;background:transparent}svg{display:block}</style>'+svg)
  out=page.screenshot(omit_background=True)
  img=Image.open(io.BytesIO(out)).convert('RGBA').resize((64,64),Image.Resampling.LANCZOS)
  img.save(art/f'{key}.webp','WEBP',quality=84,method=6)
 browser.close();driver.stop()
symbol=''.join(
 f'<symbol id="eci-{n}" viewBox="0 0 24 24"><path class="eci-tone" fill="var(--eci-fill,none)" d="{i["accent"]}"/><path fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" d="{i["outline"]}"/></symbol>'
 for n,i in registry.items()
)
webp={key:'data:image/webp;base64,'+base64.b64encode((art/f'{key}.webp').read_bytes()).decode() for key in palettes}
for k,v in webp.items():
 b=base64.b64decode(v.split(',')[1]); assert b[:4]==b'RIFF' and b[8:12]==b'WEBP',k
runtime=r'''
const failedPrimaryArt=new Set();
/** @typedef {16|20|24|32} IconSize */
/** @typedef {'outline'|'solid'|'duotone'|'art'} IconVariant */
/** @typedef {__TYPE__} IconName */
const iconNames=new Set(__NAMES__);
const currencyArtwork=Object.freeze(__ART__);
const iconRasters=new Set(__RASTERS__);
const iconArtNodeKey=(name)=>iconRasters.has(name)?name:null;
/**
 * Inline, no-fetch component. Decorative only: controls provide their own names.
 * @param {{name:IconName,size?:IconSize,variant?:IconVariant,priority?:boolean,primary?:string}} props
 */
function Icon({name,size=20,variant='outline',priority=false,primary=''}){
 const key=iconNames.has(name)?name:'fragment';
 const edge=[16,20,24,32].includes(size)?size:20;
 const mode=['outline','solid','duotone','art'].includes(variant)?variant:'outline';
 const vector='<svg class="app-icon icon-'+(mode==='art'?'duotone':mode)+'" data-icon="'+key+'" width="'+edge+'" height="'+edge+'" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#eci-'+key+'"></use></svg>';
 if(mode!=='art')return vector;
 const artKey=iconArtNodeKey(key);
 const fallback=artKey?(currencyArtwork[artKey]||(/^https?:$/.test(location.protocol)?'./assets/market-art/'+artKey+'.webp':'')):'';
 const remote=ArtRefs.url(primary);
 const useRemote=remote&&!failedPrimaryArt.has(remote)&&navigator.onLine!==false;
 const artSource=useRemote?remote:fallback;
 const eager=priority&&!matchMedia('(max-width:760px)').matches;
 // primary/fallback URLs are from the tight canonical allowlist or local constants.
 const attrs=useRemote?' data-art-primary="'+remote+'"':'';
 return '<span class="icon-art" style="--icon-edge:'+edge+'px" data-art="'+key+'" aria-hidden="true">'+vector+(artSource?'<img alt="" width="'+edge+'" height="'+edge+'" loading="'+(eager?'eager':'lazy')+'" decoding="async" referrerpolicy="no-referrer" data-icon-art="'+key+'" data-art-fallback="'+fallback+'"'+attrs+' src="'+artSource+'">':'')+'</span>';
}
function artworkFailed(el){
 if(!el.matches('img[data-icon-art]'))return;
 el.classList.remove('art-ready');
 const remote=el.getAttribute('data-art-primary'),fallback=el.getAttribute('data-art-fallback');
 if(remote){
  if(failedPrimaryArt.size>=500)failedPrimaryArt.delete(failedPrimaryArt.values().next().value);
  failedPrimaryArt.add(remote);el.removeAttribute('data-art-primary');
  if(fallback&&el.getAttribute('src')!==fallback){el.src=fallback;return;}
 }
 el.hidden=true;
}
function iconMountArt(){
 for(const im of document.querySelectorAll('img[data-icon-art]')){
  if(!im.complete||im.hidden)continue;
  if(im.naturalWidth>0)im.classList.add('art-ready');
 }
}
if(typeof document!=='undefined')document.addEventListener('load',e=>{const el=e.target;if(el instanceof HTMLImageElement&&el.hasAttribute('data-icon-art'))el.classList.add('art-ready');},true);
if(typeof document!=='undefined')document.addEventListener('error',e=>{const el=e.target;if(el instanceof HTMLImageElement)artworkFailed(el);},true);

'''
runtime=runtime.replace('__TYPE__','|'.join(repr(k) for k in registry)).replace('__NAMES__',json.dumps(list(registry),separators=(',',':'))).replace('__ART__',json.dumps({k:webp[k] for k in ('divine','chaos','exalted')},separators=(',',':'))).replace('__RASTERS__',json.dumps([k for k in palettes if k!='scrap'],separators=(',',':')))
# Bundle URL-only metadata into the offline HTML; do not request JSON or prices on load.
import urllib.parse
seed=json.loads((root/'currency-art-references.json').read_text())
canonical={'divine':'Divine Orb','chaos':'Chaos Orb','exalted':'Exalted Orb'}
assert set(seed)=={'schema','icons'} and seed['schema']=='exiles-compendium-art-v1'
assert isinstance(seed['icons'],list) and len(seed['icons'])==3
assert {i['id'] for i in seed['icons']}==set(canonical)
for i in seed['icons']:
 u=urllib.parse.urlsplit(i['icon'])
 assert set(i)=={'id','name','base','icon'} and i['name']==canonical[i['id']] and i['base']==''
 assert u.scheme=='https' and u.netloc=='assets.poe.ninja' and not u.query and not u.fragment
 assert re.fullmatch(r'/poe2/items/[a-zA-Z0-9/_-]+\.webp',u.path)
seed_js=json.dumps(seed,separators=(',',':'),ensure_ascii=True).replace('<','\\u003c')
runtime=(root/'scripts/art-reference.cjs').read_text()+'\nconst bundledCurrencyArt=Object.freeze(ArtRefs.rows('+seed_js+'));\n'+(root/'scripts/art-browser.js').read_text()+'\n'+(root/'scripts/market-snapshot.cjs').read_text()+'\n'+runtime
# The versioned starter market data is also inlined for offline/file access.
bundle=json.loads((root/'bundled-market-v1.json').read_text())
assert bundle['schema']=='exiles-compendium-bundled-market-v1' and bundle['source'] in {'fictional','poe.ninja'}
if bundle['source']=='fictional':assert not bundle['views']
if bundle['source']=='poe.ninja':assert {v['category'] for v in bundle['views']}=={'Currency','Runes','UniqueWeapons'}
assert all(v['league']==bundle['league'] and v['rows'] and v['fetchedAt'] for v in bundle['views'])
runtime+='\nconst bundledMarket=Object.freeze('+json.dumps(bundle,separators=(',',':'),ensure_ascii=True).replace('<','\\u003c')+');\n'
snippet='<!-- ICONS:BEGIN (generated by scripts/build-icons.py) -->\n<svg width="0" height="0" aria-hidden="true" focusable="false" class="compendium-icon-sprite" xmlns="http://www.w3.org/2000/svg">'+symbol+'</svg>\n<script>'+runtime+'</script>\n<!-- ICONS:END -->'
target=root/'index.html';original=target.read_text()
block=r'<!-- ICONS:BEGIN.*?<!-- ICONS:END -->'
if re.search(block,original,re.S):
 result=re.sub(block,lambda _:snippet,original,count=1,flags=re.S)
else:
 result,n=re.subn(r'<body(?:\s[^>]*)?>',lambda m:m.group()+'\n'+snippet,original,count=1);assert n==1
if args.check:
 if result!=original:raise SystemExit('Inline icons are out of sync. Run python3 scripts/build-icons.py.')
else:target.write_text(result)
