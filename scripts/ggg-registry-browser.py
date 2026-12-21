"""Use real collector and Pages staging with a synthetic pair outside core quote units."""
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from urllib.parse import unquote, urlsplit
from playwright.sync_api import expect, sync_playwright

repository = Path(__file__).resolve().parent.parent
origin = "https://example.github.io/Exiles-Compendium/"
one = "Metadata/Items/Currency/" + "a" * 125 + "/CurrencyFutureMote"
assert 161 < len(one) <= 180
two = "Metadata/Items/Currency/CurrencyTwilightMote"
node = r"""
const M=require('./scripts/ggg-market.cjs'), {stage}=require('./scripts/stage-ggg-pages.cjs');
const fs=require('node:fs'), path=require('node:path'), dir=process.argv[1];
const H=3_600_000, end=Math.floor(Date.now()/H)*H, now=end+60_000, start=(end-2*H)/1000;
const league='Conquerors of Wraeclast', attribution='GGG (synthetic fixture)', cfg={allowed:true,league,attribution,agent:'Compendium test'};
const I={
  ex:'Metadata/Items/Currency/CurrencyAddModToRare',
  ch:'Metadata/Items/Currency/CurrencyRerollRare',dv:'Metadata/Items/Currency/CurrencyModValues',
  a:process.argv[2],b:process.argv[3]
};
function pair(a,b,x,y){a=I[a];b=I[b];return {league,market_id:a+'|'+b,market_pair:[a,b],
  volume_traded:{[a]:x,[b]:y}};}
void async function(){
  const state=await M.collect({cfg,clock:()=>now,pause:async()=>{},fetcher:u=>{
    const n=Number(u.pathname.split('/').at(-1));
    if(n!==start&&n!==start+3600)throw Error('Unexpected fixture request');
    return new Response(JSON.stringify({next_change_id:n+3600,markets:[
      pair('dv','ex',10,1800),pair('ch','ex',10,120),pair('dv','ch',10,150),
      pair('a','b',10,n===start?10:20)
    ]}));
  }});
  const doc=M.publicSnapshot(state,attribution), marketFile=path.join(dir,'synthetic.json');
  if(!doc.views[0]?.exchangeItems.some(r=>r.id===I.a&&r.quoteId===I.b&&r.change===100))
    throw Error('Full-pair collector did not emit the known synthetic change');
  fs.writeFileSync(marketFile,JSON.stringify(doc));
  stage({src:'browser-build',destination:path.join(dir,'pages'),marketFile,requireMarket:true,revision:'local-unpublished',
    cfg,repository:'Example/Exiles-Compendium'});
}().catch(err=>{console.error(err);process.exitCode=1;});
"""
with TemporaryDirectory() as tmp:
    subprocess.run(["node", "-e", node, tmp, one, two], cwd=repository, check=True)
    stage = (Path(tmp) / "pages").resolve()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),args=["--no-sandbox"])
        context = browser.new_context(viewport={"width": 1280, "height": 900})
        missing, errors = [], []
        def route(r):
            if not r.request.url.startswith(origin):
                return r.abort()
            part = unquote(urlsplit(r.request.url).path.removeprefix("/Exiles-Compendium/"))
            file = (stage / (part or "index.html")).resolve()
            if file.is_relative_to(stage) and file.is_file():
                return r.fulfill(path=file)
            missing.append(part)
            return r.fulfill(status=404,body="unexpected missing bundle file")
        context.route("**/*",route)
        page=context.new_page()
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto(origin)
        expect(page.locator("#buildMarketOrbs")).to_contain_text("GGG snapshot")
        expect(page.locator("#dashMovers")).to_contain_text("Future Mote")
        assert page.evaluate("P().filters==null && P().wallet.chaosRate===0 && P().wallet.divineRate===0")
        page.get_by_role("button",name="Economy Tracker",exact=True).click()
        expect(page.locator("#hourlyEconomy")).to_be_visible()
        page.locator("#hourlyQuote").select_option(two)
        page.locator("#hourlySeries").select_option(one)
        expect(page.locator("#hourlyLegend")).to_contain_text("Future Mote")
        expect(page.locator("#hourlyLegend")).to_contain_text("Twilight Mote")
        page.locator("#hourlyFrom").select_option(one)
        page.locator("#hourlyTo").select_option(two)
        page.locator("#hourlyAmount").fill("5")
        expect(page.locator("#hourlyConversion")).to_contain_text("10 Currency Twilight Mote")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not missing and not errors,(missing,errors)
        browser.close()
print("PASS end-to-end collector → Pages artifact → full-pair chart, converter, and mover (synthetic non-core pair)")
