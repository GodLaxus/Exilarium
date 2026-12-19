/* Local jewelry comparison. No storage, network, trade query, or UI access. */
(function (root, factory) {
  const core=factory();
  if(typeof module==='object'&&module.exports)module.exports=core;
  else root.UpgradeCore=core;
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const labels=Object.freeze({fire:'Fire resistance',cold:'Cold resistance',lightning:'Lightning resistance',
    chaos:'Chaos resistance',life:'Maximum life',mana:'Maximum mana',manaRegen:'Mana regeneration',
    str:'Strength',dex:'Dexterity',int:'Intelligence',spirit:'Spirit'});
  const elements=['fire','cold','lightning'],resistances=[...elements,'chaos'],attributes=['str','dex','int'];
  const keys=['life','mana','manaRegen',...resistances,...attributes,'spirit'];
  const currencies=new Set(['exalted','chaos','divine']);
  const finite=n=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=1e9;
  const number=n=>finite(n)?n:null;
  const nonnegative=n=>finite(n)&&n>=0?n:null;
  const own=(o,k)=>o!=null&&Object.prototype.hasOwnProperty.call(o,k);
  const compact=n=>Math.round(n*10000)/10000;
  const heading={meets:'Meets checked constraints',breaks:'Breaks a constraint',unknown:'Not enough information'};
  const signed='([+-]?[0-9]+(?:\\.[0-9]+)?)';
  const affixPatterns=[
    [elements,new RegExp('^'+signed+'% to all elemental resistances?$','i')],
    ...resistances.map(k=>[[k],new RegExp('^'+signed+'% to '+k+' resistance$','i')]),
    [['life'],new RegExp('^'+signed+' to maximum life$','i')],
    [['mana'],new RegExp('^'+signed+' to maximum mana$','i')],
    [['manaRegen'],new RegExp('^'+signed+'% (increased|reduced) mana regeneration rate$','i')],
    [['spirit'],new RegExp('^'+signed+' to spirit$','i')],
    [attributes,new RegExp('^'+signed+' to all attributes$','i')],
    ...attributes.map(k=>[[k],new RegExp('^'+signed+' to '+labels[k]+'$','i')])
  ];
  const affected=line=>[
    ...(/all (?:elemental )?resist|elemental resistances/i.test(line)?elements:[]),
    ...resistances.filter(k=>new RegExp(k+'.{0,20}resist','i').test(line)),
    ...(/maximum life/i.test(line)?['life']:[]),
    ...(/maximum mana/i.test(line)?['mana']:[]),
    ...(/mana.{0,25}regen/i.test(line)?['manaRegen']:[]),
    ...(/spirit/i.test(line)?['spirit']:[]),
    ...(/all attributes/i.test(line)?attributes:attributes.filter(k=>new RegExp(labels[k],'i').test(line)))
  ];
  function itemClass(item){
    const c=String(item?.cls||item?.category||'').trim().toLowerCase();
    return /^(?:accessory\.)?rings?$/.test(c)?'ring':/^(?:accessory\.)?amulets?$/.test(c)?'amulet':null;
  }
  function parseLine(raw){
    const text=raw.trim().normalize('NFKC').replace(/[−–]/g,'-')
      .replace(/(?<=\d)\(\s*[+-]?\d+(?:\.\d+)?(?:\s*(?:-|to)\s*[+-]?\d+(?:\.\d+)?)?\s*\)/g,'')
      .replace(/\s*\((?:augmented|implicit|fractured|desecrated)\)\s*$/gi,'')
      .replace(/\s+/g,' ').trim();
    for(const [hits,regex] of affixPatterns){
      const m=regex.exec(text),v=m?number(Number(m[1])):null;
      if(v!==null)return {hits,value:m[2]?.toLowerCase()==='reduced'?-Math.abs(v):v};
    }
    return null;
  }
  function normalize(item){
    const category=itemClass(item),empty={values:Object.fromEntries(keys.map(k=>[k,null])),unrecognized:[],category};
    if(!item||!category)return empty;
    // Structured adapter: null means unknown and omitted values do not assert a zero.
    if(item.values&&typeof item.values==='object'&&!Array.isArray(item.values)&&!item.unknown){
      const values=Object.fromEntries(keys.map(k=>[k,own(item.values,k)?number(item.values[k]):null]));
      return {category,values,unrecognized:Array.isArray(item.unknownModifiers)?item.unknownModifiers.filter(s=>typeof s==='string'&&s.trim()).slice(0,40):[]};
    }
    const raw=typeof item.raw==='string'?item.raw.replace(/\r/g,'').trim():'';
    if(item.unknown||raw.length>40000||!/^Item Class:[^\n]+\nRarity:[^\n]+/i.test(raw)||/^Unidentified$/im.test(raw))return empty;
    const lines=raw.split('\n');
    const start=lines.findIndex(l=>/^\s*-{3,}\s*$/.test(l));
    if(start<0)return empty;
    const sums=new Map(),blocked=new Set(),unrecognized=[];
    for(const line of lines.slice(start+1)){
      if(!line.trim()||/^\s*(?:-{3,}|\{[^}]*\})\s*$/.test(line)||
       /^\s*(?:(?:Sockets|Item Level|Quality|Requires|Level|Strength|Dexterity|Intelligence|Fee|Acc):|~(?:b\/o|price)\s|(?:Corrupted|Mirrored|Sanctified|Twice Corrupted|Fractured)\s*$)/i.test(line))continue;
      const parsed=parseLine(line);
      if(parsed){for(const k of parsed.hits)sums.set(k,(sums.get(k)||0)+parsed.value);continue;}
      unrecognized.push(line.trim().slice(0,300));
      for(const k of affected(line))blocked.add(k);
    }
    // A well-formed, wholly recognized copy can attest absence. An unknown affix
    // never implies zero; partial text can still supply independently known sums.
    const values=Object.fromEntries(keys.map(k=>[k,blocked.has(k)?null:sums.has(k)?number(compact(sums.get(k))):unrecognized.length?null:0]));
    return {category,values,unrecognized:unrecognized.slice(0,40)};
  }
  function manaFloor(old,options){
    return own(options,'manaRegenFloor')?nonnegative(options.manaRegenFloor):
      options.preserveManaRegen===false?null:nonnegative(old.values.manaRegen);
  }
  function resistanceFloor(key,options){
    return own(options.resistanceFloors,key)?number(options.resistanceFloors[key]):elements.includes(key)?75:null;
  }
  function suggest({equipped,character={},options={}}={}){
    const old=normalize(equipped),out=[];
    if(!old.category)return out;
    const needs=[];
    if(character.confirmed===true&&character.resistanceMode==='uncapped')for(const k of elements){
      const prior=number(character.resistances?.[k]),goal=resistanceFloor(k,options),oldRoll=old.values[k];
      if(prior!==null&&goal!==null&&oldRoll!==null&&goal>prior-oldRoll)needs.push([k,goal-prior+oldRoll]);
    }
    if(needs.length)out.push({key:'allres',label:'All elemental resistances',min:compact(Math.max(...needs.map(v=>v[1]))),
      reason:'One sufficient resistance target for '+needs.map(([k])=>labels[k].replace(' resistance','').toLowerCase()).join(', ')+' across the checked floors. Separate elemental rolls may also work.'});
    const floor=manaFloor(old,options);
    if(floor!==null&&(floor>0||own(options,'manaRegenFloor')&&options.manaRegenFloor===0))out.push({key:'manaRegen',
      label:labels.manaRegen,min:floor,reason:'Keeps the measured item mana regeneration floor at '+floor+'%. This is not the character regeneration total.'});
    const cap=options.maxPrice;
    if(nonnegative(cap?.amount)!==null&&currencies.has(cap.currency))out.push({key:'budget',label:'Maximum price',max:cap.amount,
      currency:cap.currency,reason:'Keeps the user-selected maximum in its original currency; no wallet defaults or conversion applied.'});
    return out;
  }
  function compare({equipped,candidate,character={},options={}}={}){
    const old=normalize(equipped),next=normalize(candidate);
    const itemChanges=[],projection=[],breaks=[],unknowns=[],suggestions=suggest({equipped,character,options});
    const issue=(target,key,label,scope,message,extra={})=>target.push({key,label,scope,message,...extra});
    const row=(key,scope,before,after,extra={})=>({key,label:labels[key],scope,before,after,
      delta:before===null||after===null?null:compact(after-before),trust:after===null||before===null?'unknown':'known',...extra});
    function finish(){
      const state=breaks.length?'breaks':unknowns.length?'unknown':'meets';
      return {state,outcome:heading[state],breaks,unknowns,itemChanges,projection,
        gains:itemChanges.filter(r=>r.delta>0),losses:itemChanges.filter(r=>r.delta<0),suggestions};
    }
    if(!old.category||!next.category||old.category!==next.category){
      issue(unknowns,'items','Comparable jewelry','item','Choose an equipped ring and candidate ring, or an equipped amulet and candidate amulet.');
      return finish();
    }
    for(const k of keys)itemChanges.push(row(k,'item',old.values[k],next.values[k]));
    for(const [label,x,parsed] of [['Equipped item',equipped,old],['Candidate item',candidate,next]]){
      if(x?.unknown||!keys.some(k=>parsed.values[k]!==null))issue(unknowns,'itemText',label,'item','A complete identified item copy or trusted item values are unavailable.');
      if(parsed.unrecognized.length)issue(unknowns,'unknownAffixes',label,'item',
        'Some copied modifiers could not be measured. They were not treated as zero.',{details:parsed.unrecognized});
    }
    const trusted=character.confirmed===true;
    for(const k of resistances){
      const goal=resistanceFloor(k,options);
      const prior=number(character.resistances?.[k]);
      const uncapped=trusted&&character.resistanceMode==='uncapped';
      const a=old.values[k],b=next.values[k];
      const without=uncapped&&prior!==null&&a!==null?compact(prior-a):null;
      const after=without!==null&&b!==null?compact(without+b):null;
      const threshold=goal===null||after===null?null:compact(Math.max(0,goal-after));
      projection.push(row(k,'character',prior,after,{floor:goal,shortfall:threshold,
        ...(after===null?{message:character.resistanceMode==='capped'?'Capped display cannot show hidden overcap.':'Confirm equipped uncapped resistance and both item contributions.'}:{})}));
      if(goal!==null&&threshold===null)issue(unknowns,k,labels[k],'character',
        character.resistanceMode==='capped'?'Capped-only resistance cannot establish the post-swap total.':'Need confirmed uncapped resistance and both item contributions.');
      if(threshold>0)issue(breaks,k,labels[k],'character',
        labels[k]+' would be '+after+', '+threshold+' short of '+goal+'.',{before:prior,after,floor:goal,shortfall:threshold});
    }
    for(const k of attributes){
      const prior=number(character.attributes?.[k]), a=old.values[k],b=next.values[k];
      const without=trusted&&prior!==null&&a!==null?compact(prior-a):null;
      const after=without!==null&&b!==null?compact(without+b):null;
      const candidateNeed=nonnegative(candidate?.req?.[k]);
      const remainingNeed=nonnegative(character.attributeRequirements?.[k]);
      projection.push(row(k,'character',prior,after,{beforeEquip:without,floor:remainingNeed,candidateRequirement:candidateNeed}));
      if(candidateNeed>0){
        if(without===null)issue(unknowns,k,labels[k],'character','Cannot confirm the candidate can be equipped without counting its own bonus.');
        else if(without<candidateNeed)issue(breaks,k,labels[k],'character',labels[k]+' before equipping would be '+without+', below the candidate requirement of '+candidateNeed+'.',{after:without,floor:candidateNeed});
      }
      if(options.protectAttributes===true&&remainingNeed===null)issue(unknowns,k,labels[k],'character','Other equipped gear’s '+labels[k].toLowerCase()+' requirement was not provided. Enter zero if none.');
      if(remainingNeed>0){
        if(after===null)issue(unknowns,k,labels[k],'character','Cannot confirm the requirement for other equipped gear.');
        else if(after<remainingNeed)issue(breaks,k,labels[k],'character',labels[k]+' after the swap would be '+after+', below the other gear requirement of '+remainingNeed+'.',{after,floor:remainingNeed});
      }
    }
    const floor=manaFloor(old,options);
    if(floor!==null&&(floor>0||own(options,'manaRegenFloor')&&options.manaRegenFloor===0)){
      if(next.values.manaRegen===null)issue(unknowns,'manaRegen',labels.manaRegen,'item','The candidate’s item mana regeneration contribution could not be measured.');
      else if(next.values.manaRegen<floor)issue(breaks,'manaRegen',labels.manaRegen,'item',
        'Candidate item mana regeneration is '+next.values.manaRegen+'%, below the '+floor+'% floor.',{after:next.values.manaRegen,floor});
    }
    const cap=options.maxPrice;
    if(cap!=null){
      if(nonnegative(cap.amount)===null||!currencies.has(cap.currency))issue(unknowns,'budget','Maximum price','trade','Supply a valid native-currency price cap; no conversion was assumed.');
      else{
        const price=candidate?.price;
        if(nonnegative(price?.amount)===null||price.currency!==cap.currency)issue(unknowns,'budget','Maximum price','trade','No same-currency candidate listing price was supplied.');
        else if(price.amount>cap.amount)issue(breaks,'budget','Maximum price','trade','The copied listing price of '+price.amount+' '+cap.currency+' exceeds the '+cap.amount+' cap.',{after:price.amount,floor:cap.amount});
      }
    }
    return finish();
  }
  return Object.freeze({compare,suggest,normalize});
});
