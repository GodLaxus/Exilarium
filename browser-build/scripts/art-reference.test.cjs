'use strict';
const assert=require('node:assert/strict');
const R=require('./art-reference.cjs');
const a='https://assets.poe.ninja/poe2/items/stackablecurrency/currencymodvalues.webp';
const b='https://web.poecdn.com/gen/image/r/Example.png';
const sample={core:{items:[{id:'divine',name:'Divine Orb',image:a}]},lines:[
 {id:123,name:'Example Unique',baseType:'Sceptre',icon:b},
 {id:124,name:'Example Unique',baseType:'Wand',icon:'https://web.poecdn.com/gen/image/r/Another.webp'},
 {id:'scrap',name:"Armourer's Scrap",icon:'https://assets.poe.ninja.invalid/poe2/items/scam.png'}
]};
const list=R.rows(sample);
assert.equal(list.length,3);
assert.equal(R.exact(list,'Divine Orb'),a);
assert.equal(R.exact(list,'Example Unique','Sceptre'),b);
assert.equal(R.exact(list,'Example Unique','Unknown'),'');
assert.equal(R.exact(list,'Example Unique'),'');
assert.equal(R.exact(list,"Armourer’s Scrap"),'');
assert.equal(R.currency("Armourer's Scrap"),'scrap');
for(const x of ['javascript:alert(1)','https://assets.poe.ninja.evil.test/poe2/items/x.webp','http://assets.poe.ninja/poe2/items/x.webp','https://user@assets.poe.ninja/poe2/items/x.webp','https://assets.poe.ninja:444/poe2/items/x.webp','https://assets.poe.ninja/poe2/items/svg.svg','https://assets.poe.ninja/poe2/items/x.webp?tracking=1','https://web.poecdn.com/poe2/items/chaos.webp','https://assets.poe.ninja/poe1/items/chaos.webp','https://assets.poe.ninja/poe2/items/%2f..x.webp'])assert.equal(R.url(x),'',x);
assert.equal(R.url(a),a);
assert.equal(R.url(b),b);
console.log('PASS artwork references: both provider hosts, exact currency/item mapping, ambiguous names and untrusted URLs rejected');
