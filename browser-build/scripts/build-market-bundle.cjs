const fs=require('node:fs');
const path=require('node:path');
// Offline generator: category JSON + its original server .headers file.
const [input,league]=process.argv.slice(2);
const M=require('./market-snapshot.cjs');
if(!input||!M.LEAGUE.test(league||''))throw Error('Usage: node scripts/build-market-bundle.cjs <capture-directory> <league>');
const kinds=['Currency','Runes','UniqueWeapons'];
const views=kinds.map(category=>{
 const prefix=path.join(input,category);
 const data=JSON.parse(fs.readFileSync(prefix+'.json','utf8'));
 const dates=[...fs.readFileSync(prefix+'.headers','utf8').matchAll(/^date: ([^\r\n]+)/gim)];
 if(!dates.length)throw Error('Missing capture response date: '+category);
 const fetchedAt=new Date(dates.at(-1)[1]).toISOString();
 const market=M.market(data,league,category,Date.parse(fetchedAt));
 const ranked=market.rows.sort((a,b)=>(b.activity??-1)-(a.activity??-1));
 const rows=ranked.slice(0,12);
 if(category==='Currency')for(const id of ['divine','chaos','exalted']){
  const row=ranked.find(r=>r.id===id);
  if(row&&!rows.includes(row))rows.push(row);
 }
 const {icons,rows:ignored,...meta}=market;
 console.log(category,fetchedAt,rows.length,rows[0].name,rows.filter(r=>r.samples.filter(Number.isFinite).length>=2).length);
 return {...meta,refs:Object.fromEntries(Object.entries(meta.refs).filter(([k])=>['divine','chaos','exalted',meta.primary].includes(k))),
 rows, fetchedAt,refreshAfter:fetchedAt,
 ...(category==='Currency'?{rates:(({icons,...rest})=>rest)(M.rates(data,league,Date.parse(fetchedAt)))}:{})};
});
const s=JSON.stringify({schema:'exiles-compendium-bundled-market-v1',source:'poe.ninja',league,views})+'\n';
fs.writeFileSync(path.join(__dirname,'../bundled-market-v1.json'),s);
console.log('bytes:',Buffer.byteLength(s));
