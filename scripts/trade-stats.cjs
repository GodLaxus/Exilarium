#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const native = require('node:crypto');
const path = require('node:path');

const INPUT = 'compendium-trade-stat-review-v1';
const OUTPUT = 'compendium-trade-stat-registry-v1';
const MAX = 2_000_000;
const idPattern = /^(explicit|implicit|fractured|crafted|desecrated|enchant|rune|pseudo|sanctum|skill|crucible|scourge|monster|veiled|delve|ultimatum|unique)\.stat_[0-9]{1,10}$/;
const aliasSources = new Set(['explicit','implicit','fractured','crafted']);
const semantics = new Set(['local','global','not-applicable']);
const kinds = new Set(['numeric','option','presence','unknown']);
const memberships = new Set(['official-trade-ui','authorized-ggg-export']);
const exact = (v, keys) => v && typeof v === 'object' && !Array.isArray(v)
  && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v,k));
const str = (s,max) => typeof s === 'string' && s.length > 0 && s.length <= max
  && s === s.trim() && !/[\x00-\x1f\x7f<>]/u.test(s);
const id = (s,source) => typeof s === 'string' && typeof source === 'string' && idPattern.exec(s)?.[1] === source;
const category = s => typeof s === 'string' && /^[a-z][a-z0-9]*\.[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)?$/.test(s);
const norm = s => s.normalize('NFKC').toLowerCase().replace(/[−–]/gu,'-').replace(/\s+/gu,' ').trim();
const cmp = (a,b) => a < b ? -1 : a > b ? 1 : 0;
const by = f => (a,b) => cmp(f(a),f(b));
function req(ok,message) { if (!ok) throw new Error(message); }
function date(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s);
  return Number.isFinite(+d) && d.toISOString().slice(0,10) === s;
}
function optId(value) {
  return Number.isSafeInteger(value) && value >= 0 || str(value,100) && /^[\w.:-]+$/.test(value);
}
function numericTemplate(value, valueIndex) {
  return str(value,180) && value.normalize('NFC') === value && !/[0-9()]/.test(norm(value))
    && /\p{L}/u.test(value) && (valueIndex===undefined?(value.match(/#/g)||[]).length===1:(value.match(/#/g)||[]).length===2&&[0,1].includes(valueIndex));
}
function compile(input) {
  const inputKeys=['schema','version','patch','realm','locale','reviewedAt','reviewedAliases','officialCatalog'];
  const hasGroupReview=Object.hasOwn(input||{},'reviewedGroupWire');
  req(exact(input,hasGroupReview?[...inputKeys,'reviewedGroupWire']:inputKeys)
    && input.schema === INPUT && input.realm === 'poe2' && input.locale === 'en'
    && typeof input.version === 'string' && /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(input.version)
    && typeof input.patch === 'string' && /^\d{1,3}\.\d{1,3}\.\d{1,3}[a-z]?(?:-[a-z0-9.]+)?$/.test(input.patch) && input.patch.length <= 32
    && date(input.reviewedAt) && Array.isArray(input.reviewedAliases) && Array.isArray(input.officialCatalog)
    && input.reviewedAliases.length <= 1000 && input.officialCatalog.length <= 10_000,
    'Expected a versioned PoE 2 English stat review file.');
  const reviewedGroupWire={};
  if(hasGroupReview){
    const records=input.reviewedGroupWire;
    req(records&&typeof records==='object'&&!Array.isArray(records)&&Object.keys(records).every(k=>k==='or'||k==='count'),'Invalid reviewed Trade group proof.');
    for(const kind of ['or','count'])if(Object.hasOwn(records,kind)){
      const proof=records[kind];
      req(exact(proof,['provenance','reference'])&&proof.provenance==='official-trade-ui'&&str(proof.reference,500),'Group wire needs a reviewed first-party Trade UI proof.');
      reviewedGroupWire[kind]={provenance:proof.provenance,reference:proof.reference};
    }
    req(!reviewedGroupWire.or||!reviewedGroupWire.count||reviewedGroupWire.or.reference!==reviewedGroupWire.count.reference,'Count range and OR need separate group wire proofs.');
  }
  const official = new Map();
  for (const r of input.officialCatalog) {
    req(exact(r,['id','source','label','kind','options','provenance','reference']) && id(r.id,r.source)
      && str(r.label,360) && kinds.has(r.kind) && memberships.has(r.provenance) && str(r.reference,500)
      && Array.isArray(r.options) && (r.kind === 'option' ? r.options.length > 0 && r.options.length <= 250 : !r.options.length),
      'Invalid catalog row (exact source, label, kind, and official evidence are required).');
    req(!official.has(r.id), 'Duplicate official catalog ID: '+r.id);
    const seen = new Set();
    const options = r.options.map(o => {
      req(exact(o,['id','label']) && optId(o.id) && str(o.label,360), 'Invalid official option.');
      const key = String(o.id);
      req(!seen.has(key), 'Duplicate official option ID.');
      seen.add(key);
      return {id:o.id,label:o.label};
    }).sort(by(o => String(o.id)));
    official.set(r.id,{id:r.id,source:r.source,label:r.label,kind:r.kind,options,provenance:r.provenance,reference:r.reference});
  }
  const aliases = new Map();
  for (const r of input.reviewedAliases) {
    req(exact(r,['id','source','category','template','label','semantics','reference',...(Object.hasOwn(r||{},'valueIndex')?['valueIndex']:[])])
      && id(r.id,r.source) && aliasSources.has(r.source) && category(r.category) && numericTemplate(r.template,r.valueIndex)
      && str(r.label,200) && semantics.has(r.semantics) && str(r.reference,500),
      'Invalid reviewed alias (exact category, source, numeric template, scope semantics and independent review evidence required).');
    const entry = official.get(r.id);
    req(entry?.kind === 'numeric','Reviewed aliases require an independently identified official numeric catalog row: '+r.id);
    req(r.reference !== entry.reference,'Reviewed alias needs separate semantic verification evidence: '+r.id);
    const key = [r.source,r.category,norm(r.template)].join('\x00');
    req(!aliases.has(key),'Duplicate or ambiguous category/source/template alias: '+r.template);
    aliases.set(key,{id:r.id,source:r.source,category:r.category,template:norm(r.template),label:r.label,semantics:r.semantics,reference:r.reference,...(r.valueIndex===undefined?{}:{valueIndex:r.valueIndex})});
  }
  return {schema:OUTPUT,version:input.version,patch:input.patch,realm:'poe2',locale:'en',reviewedAt:input.reviewedAt,
    reviewedAliases:[...aliases].sort(by(p=>p[0])).map(p=>p[1]),officialCatalog:[...official.values()].sort(by(r=>r.id)),...(hasGroupReview?{reviewedGroupWire}:{})};
}

function currentMappings(html) {
  const match = /\bconst mods=\[([^]*?)\r?\n\];/.exec(html);
  req(match,'Could not find the existing T.mods allowlist.');
  const result = new Map();
  for (const [line,index] of match[1].split(/\r?\n/).map((s,i)=>[s,i])) {
    if (!line.trim()) continue;
    const m = /^\s*\['([a-z][A-Za-z0-9]*)','([^']+)','(\d{1,10})',\s*\//.exec(line);
    req(m,'Unexpected T.mods row '+(index+1)+'; review extraction before asserting coverage.');
    const [,key,label,num] = m;
    req(!result.has(key),'Duplicate T.mods key: '+key);
    result.set(key,{key,label,id:'explicit.stat_'+num});
  }
  req(result.size,'Empty T.mods allowlist.');
  return [...result.values()];
}
function audit(input, html) {
  const registry = compile(input);
  const official = new Map(registry.officialCatalog.map(r=>[r.id,r]));
  const mappings = currentMappings(html).map(r => {
    const seen = official.get(r.id);
    return {...r, status: !seen ? 'not-in-input' : seen.kind !== 'numeric' ? 'catalog-kind-mismatch' : 'catalog-id-present',
      reviewedCategories:[...new Set(registry.reviewedAliases.filter(a=>a.id===r.id).map(a=>a.category))].sort(cmp)};
  });
  return {schema:'compendium-trade-stat-audit-v1',version:registry.version,patch:registry.patch,
    note:'Catalog presence does not verify a T.mods regex, in-game origin, category, or local/global semantics. Unlisted IDs are not proof of removal.',
    mappings};
}
function boundedRead(file, cap) {
  const fd = fs.openSync(file,'r');
  try {
    const buffer=Buffer.alloc(cap+1);
    req(fs.fstatSync(fd).isFile(),'A regular local file is required.');
    let length=0;
    while(length<buffer.length) {
      const n=fs.readSync(fd,buffer,length,buffer.length-length,null);
      if(!n)break;
      length+=n;
    }
    req(length<=cap,'Input exceeds size limit.');
    return new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0,length));
  } finally { fs.closeSync(fd); }
}
const encode = j => JSON.stringify(j,null,2)+'\n';
function writeCandidate(file, data) {
  req(!fs.existsSync(file),'Output already exists; generate a separate candidate and review its diff.');
  fs.writeFileSync(file,data,{encoding:'utf8',flag:'wx'});
  process.stdout.write('Candidate SHA-256: '+native.createHash('sha256').update(data).digest('hex')+'\n');
}
function stamp(html, registry) {
  req(registry?.schema === OUTPUT,'Expected a generated registry.');
  const canonical = compile({...registry,schema:INPUT});
  req(encode(registry) === encode(canonical),'Registry is not the deterministic result of a reviewed input.');
  const keys = ['/* TRADE_REGISTRY_BEGIN */','/* TRADE_REGISTRY_END */'];
  req(keys.every(k=>html.split(k).length===2),'Expected exactly one registry marker pair.');
  const marker = /(^|\r?\n)([ \t]*const officialRegistry\s*=\s*\/\* TRADE_REGISTRY_BEGIN \*\/)([^]*?)(\/\* TRADE_REGISTRY_END \*\/\s*;)/;
  req(marker.test(html),'Registry comments must enclose the officialRegistry initializer.');
  const json = JSON.stringify(canonical).replace(/[<>&\u2028\u2029]/gu,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
  return html.replace(marker, (_m,lead,b,_old,e)=>lead+b+json+e);
}
function main(args) {
  const [mode,source,dest,candidate,...extra]=args;
  req(['build','check','audit','stamp'].includes(mode) && source && dest && !extra.length && (mode==='stamp' ? candidate : !candidate),
    'Usage: node scripts/trade-stats.cjs build|check reviewed-input.json registry.json\n       node scripts/trade-stats.cjs audit reviewed-input.json browser-build/index.html\n       node scripts/trade-stats.cjs stamp registry.json browser-build/index.html candidate.html');
  const input = JSON.parse(boundedRead(source,MAX));
  if(mode==='audit') { process.stdout.write(encode(audit(input,boundedRead(dest,8*MAX)))); return; }
  if(mode==='stamp') { writeCandidate(candidate,stamp(boundedRead(dest,8*MAX),input)); return; }
  const json=encode(compile(input));
  req(Buffer.byteLength(json)<=MAX,'Registry exceeds size limit.');
  if(mode==='check') {
    req(json===boundedRead(dest,MAX),'Registry differs; regenerate and review the diff.');
    process.stdout.write('Registry matches reviewed input.\n');
    return;
  }
  req(path.resolve(source)!==path.resolve(dest),'Input and output must be distinct.');
  writeCandidate(dest,json);
}
if (require.main===module) try { main(process.argv.slice(2)); }
catch (error) { process.stderr.write('Trade review: '+error.message+'\n'); process.exitCode=1; }
module.exports={compile,audit,currentMappings,stamp};
