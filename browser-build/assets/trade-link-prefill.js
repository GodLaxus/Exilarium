// Archived Trade URL encoder. This module makes no network requests.
'use strict';
(() => {
const ENABLE_PREFILL_URLS = true;
if (!ENABLE_PREFILL_URLS) return;
function token(q){let data=new TextEncoder().encode(JSON.stringify(q));if(data.length>65535)throw Error('Search contains too many filters.');let out=[31,139,8,0,0,0,0,0,0,255,1,data.length&255,data.length>>>8,(~data.length)&255,((~data.length)>>>8)&255];let crc=0xffffffff;for(let b of data){out.push(b);crc^=b;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}crc=(crc^0xffffffff)>>>0;for(let t of [crc,data.length])for(let i=0;i<4;i++)out.push((t>>>(i*8))&255);let s='';for(let b of out)s+=String.fromCharCode(b);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function url(f){
 const q=T.query(f),currency=q.filters.trade_filters?.filters.price?.option;
 if(currency&&!T.canPrefillPrice(currency))throw T.fieldError('This currency is manual entry only. Copy the filters and select the currency on official Trade.','fpriceCurrency');
 return 'https://www.pathofexile.com/trade2/search/poe2/'+T.leaguePath(f.league)+'/'+token(q);
}
window.CompendiumTradePrefill=Object.freeze({url});
})();
