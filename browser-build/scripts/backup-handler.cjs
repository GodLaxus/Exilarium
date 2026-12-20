'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8'),scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]),ui=scripts.at(-1);
const ctx=vm.createContext({console,TextEncoder,TextDecoder,Blob,DecompressionStream,atob,btoa,structuredClone,URL});
for(const code of scripts.slice(0,-1))vm.runInContext(code,ctx);
const block=(a,b)=>{let start=ui.indexOf(a),end=ui.indexOf(b,start);assert.ok(start>=0&&end>start,a);return ui.slice(start,end)};
ctx.fixture=JSON.parse(fs.readFileSync('scripts/fixtures/legacy-profile.json','utf8'));
vm.runInContext(`
let raw=JSON.stringify(fixture),writes=0,quota=false,notice='',accepted=true,persistenceWarning='';
const storage={getItem:()=>raw,setItem(k,v){if(quota)throw Error('quota');raw=v;writes++}};
const storageSession=StateIntegrity.session(storage,'lootlens3',()=>fixture);let state=storageSession.state;
let control={value:'',files:[]};const $=()=>control,confirm=()=>accepted,status=m=>notice=m,navigate=()=>{},activate=()=>{},uid=()=>Math.random().toString(36).slice(2);
${block('function oldLedger(','function validArt(')}
${block("$('importBackup').onchange=","header();refreshSlots();updateRecent();")}
`,ctx);
const run=s=>vm.runInContext(s,ctx),state=()=>JSON.parse(JSON.stringify(run('state'))),raw=()=>run('raw');
const initialState=state();let n=0;
async function test(name,cb){await cb();n++;console.log('PASS '+name)}
const submit=async obj=>{ctx.payload=typeof obj==='string'?obj:JSON.stringify(obj);await run("control.files=[{size:payload.length,text:async()=>payload}];control.onchange()")};
(async()=>{
 await test('Actual backup handler rejects malformed data and invalid nested values without writes',async()=>{let before=raw();for(let bad of ['{oops',{...ctx.fixture,schema:2},(()=>{let s=structuredClone(ctx.fixture);s.profiles.old.wallet.reserve=-1;return s})()]){await submit(bad);assert.match(run('notice'),/Import failed/);assert.equal(raw(),before);assert.deepEqual(state(),initialState);}assert.equal(run('writes'),0)});
 await test('Actual backup handler confirmation and quota failure retain old state',async()=>{let next=structuredClone(ctx.fixture);next.profiles.old.name='Restored';let before=raw();run('accepted=false');await submit(next);assert.equal(raw(),before);run('accepted=true;quota=true');await submit(next);assert.match(run('notice'),/quota/);assert.equal(raw(),before);assert.deepEqual(state(),initialState);run('quota=false');await submit(next);assert.equal(state().profiles.old.name,'Restored');assert.equal(run('writes'),1)});
 await test('Actual ledger import rejects duplicate, mixed and malformed legacy rows; accepts valid legacy row',async()=>{let before=raw();const row=ctx.fixture.profiles.old.ledger[0];for(let rows of [[row],[row,{name:'Legacy',cost:'1'}],[{name:'Invalid',cost:'-1'}],[{name:'Invalid',cost:'wat'}]]){await submit(rows);assert.match(run('notice'),/Import failed/);assert.equal(raw(),before);}await submit([{name:'Legacy purchase',cost:'3',sale:'5'}]);assert.equal(state().profiles.old.ledger.at(-1).costEx,3);assert.equal(state().profiles.old.ledger.at(-1).saleEx,5)});
 console.log('PASS '+n+' actual backup handler groups (form and storage doubles)');
})().catch(e=>{console.error(e);process.exitCode=1});
