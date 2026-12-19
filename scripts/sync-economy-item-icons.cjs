'use strict';
// The manifest contains pointers, not redistributable image data. Inline the
// vetted pointers so file:// previews never need to fetch a JSON manifest.
const fs=require('node:fs');
const {resolve}=require('node:path');
const SCHEMA='exiles-compendium-economy-art-v1';
const key=x=>typeof x==='string'?x.normalize('NFKC').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,''):'';
const idPattern=/^[a-z][a-z0-9-]{0,75}$/;
const iconTag=/<script id="economyItemArt" type="application\/json">[^<]*<\/script>/g;
function iconURL(v) {
 if(typeof v!=='string'||v.length>1400||/[\\\s<>"']/.test(v))return false;
 try{
  const u=new URL(v);
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||
    !/^[a-z0-9\/_.%~-]+$/i.test(u.pathname)||/%(?:2e|2f|5c|00)/i.test(u.pathname)||!/\.(?:png|webp)$/i.test(u.pathname))return false;
  return (u.hostname==='assets.poe.ninja'&&u.pathname.startsWith('/poe2/items/'))||
    (u.hostname==='web.poecdn.com'&&u.pathname.startsWith('/gen/image/'))||
    (u.hostname==='cdn.poe2db.tw'&&/^\/image\/Art\/2DItems\/(?:Currency|Gems)\/[A-Za-z0-9_/-]+\.webp$/.test(u.pathname));
 }catch{return false;}
}
function normalize(doc,{privateCache=false}={}){
 if(!doc||doc.schema!==SCHEMA||!Array.isArray(doc.items)||doc.items.length<1||doc.items.length>2500)throw Error('Invalid item icon manifest.');
 const used=new Map();
 const items=doc.items.map(row=>{
  if(!row||!idPattern.test(row.id)||typeof row.name!=='string'||!key(row.name)||row.name.length>110||
    !Array.isArray(row.aliases)||row.aliases.length>12||row.aliases.some(x=>typeof x!=='string'||x.length>200||!key(x))||!iconURL(row.url)||
    Object.keys(row).some(k=>!['id','name','aliases','url',...(privateCache?['local']:[])].includes(k)))throw Error('Invalid Economy art record: '+row?.id);
  for(const entry of [row.id,row.name,...row.aliases]){
   const k=key(entry), prior=used.get(k);
   if(prior&&prior!==row.id)throw Error('Ambiguous Economy art mapping: '+entry);
   used.set(k,row.id);
  }
  const expected='assets/icons/poe2/'+row.id+new URL(row.url).pathname.match(/\.(?:png|webp)$/i)[0].toLowerCase();
  if(row.local&&(!privateCache||row.local!==expected))throw Error('Unsafe local artwork path.');
  return {id:row.id,name:row.name,aliases:[...new Set(row.aliases)],url:row.url,...(row.local?{local:row.local}:{})};
 });
 if(new Set(items.map(r=>r.id)).size!==items.length)throw Error('Duplicate Economy icon ID.');
 return {schema:SCHEMA,items};
}
function sync(html,manifest,options){
 const doc=normalize(manifest,options);
 const source=JSON.stringify(doc).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
 if([...html.matchAll(iconTag)].length!==1)throw Error('Expected one embedded Economy item art manifest.');
 return html.replace(iconTag,()=>'<script id="economyItemArt" type="application/json">'+source+'</script>');
}
function main(){
 const root=resolve(__dirname,'../browser-build');
 const json=JSON.parse(fs.readFileSync(resolve(root,'economy-item-icons.json'),'utf8'));
 const path=resolve(root,'index.html'), before=fs.readFileSync(path,'utf8'), result=sync(before,json);
 if(result===before)return;
 if(process.argv[2]==='--check')throw Error('Embedded Economy art manifest is out of date. Run node scripts/sync-economy-item-icons.cjs.');
 fs.writeFileSync(path,result);
}
if(require.main===module)try{main();}catch(e){console.error(e.message);process.exitCode=1;}
module.exports={SCHEMA,key,normalize,iconURL,sync};
