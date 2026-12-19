'use strict';
// Voluntary personal/offline review on the reviewer's own machine. This
// helper never writes into browser-build or a publishable Pages directory.
const {mkdir,writeFile,readFile,rm}=require('node:fs/promises');
const {join,resolve}=require('node:path');
const {build}=require('./build-hourly-preview.cjs');
const {normalize,sync}=require('./sync-economy-item-icons.cjs');
const ASSET_LIMIT=128*1024;
const PNG=Buffer.from([137,80,78,71,13,10,26,10]);
function outputPath(row) {
 const ext=new URL(row.url).pathname.match(/\.(?:png|webp)$/i)?.[0].toLowerCase();
 return 'assets/icons/poe2/'+row.id+ext;
}
async function validIcon(row,fetcher=fetch){
 const ext=outputPath(row).split('.').at(-1);
 const r=await fetcher(row.url,{headers:{accept:'image/webp,image/png'},redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
 const type=(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
 if(r.status!==200||type!=='image/'+ext||!r.body||Number(r.headers.get('content-length'))>ASSET_LIMIT){
  await r.body?.cancel();throw Error('expected HTTP 200 '+ext+' image');
 }
 const parts=[];let size=0;
 for await(const v of r.body){
  size+=v.byteLength;
  if(size>ASSET_LIMIT)throw Error('art exceeds preview size budget');
  parts.push(Buffer.from(v));
 }
 const image=Buffer.concat(parts);
 if(ext==='png'?!image.subarray(0,8).equals(PNG):
   !(image.length>=12&&image.toString('ascii',0,4)==='RIFF'&&image.toString('ascii',8,12)==='WEBP'))throw Error('invalid image signature');
 return image;
}
async function cache(root,destination,{fetcher=fetch,report=console.warn}={}){
 const output=resolve(destination), source=resolve(root);
 if(output===source||output.startsWith(source+'/')||output.startsWith(source+'\\'))throw Error('Use a fresh personal directory outside browser-build.');
 const manifest=normalize(JSON.parse(await readFile(join(source,'economy-item-icons.json'),'utf8')));
 await mkdir(output);
 try{
  const icons=join(output,'assets','icons','poe2');
  await mkdir(icons,{recursive:true});
  const checked=new Array(manifest.items.length);
  let next=0;
  async function worker(){
   while(next<manifest.items.length){
    const i=next++,row=manifest.items[i];
    try{const local=outputPath(row);await writeFile(join(output,local),await validIcon(row,fetcher),{flag:'wx'});checked[i]={...row,local};}
    catch(e){report('Missing artwork in local cache: '+row.id+' ('+e.message+')');checked[i]=row;}
   }
  }
  await Promise.all(Array.from({length:Math.min(3,manifest.items.length)},worker));
  const name=join(output,'Economy-Offline-Review.html');
  build(join(source,'index.html'),name);
  const completed=sync(await readFile(name,'utf8'),{...manifest,items:checked},{privateCache:true});
  await writeFile(name,completed);
  return {name,cached:checked.filter(r=>r.local).length,total:checked.length};
 }catch(e){await rm(output,{recursive:true,force:true});throw e;}
}
if(require.main===module){
 const [option,out]=process.argv.slice(2);
 if(option!=='--personal-cache'||!out){console.error('Usage: node scripts/cache-economy-art-preview.cjs --personal-cache NEW_DIRECTORY');process.exitCode=1;}
 else cache(resolve(__dirname,'../browser-build'),out).then(x=>console.log('Cached '+x.cached+'/'+x.total+' verified art files for local review: '+x.name)).catch(e=>{console.error(e.message);process.exitCode=1;});
}
module.exports={cache,validIcon,outputPath};
