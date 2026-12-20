from pathlib import Path
from html.parser import HTMLParser
import subprocess,tempfile,re,json
class Check(HTMLParser):
 def __init__(self): super().__init__(); self.ids=set();self.tabs=[];self.scripts=[];self.in_script=False
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if 'id' in a:
   assert a['id'] not in self.ids, 'Duplicate ID: '+a['id'];self.ids.add(a['id'])
  if 'data-tab' in a:self.tabs.append(a['data-tab'])
  if tag=='script':self.in_script=True;self.scripts.append([a.get('type',''), ''])
 def handle_endtag(self,tag):
  if tag=='script':self.in_script=False
 def handle_data(self,data):
  if self.in_script:self.scripts[-1][1]+=data
p=Check();p.feed(Path('index.html').read_text());assert len(p.tabs)==len(set(p.tabs));assert set(p.tabs)<=p.ids
for kind,script in p.scripts:
 if kind=='application/json':json.loads(script);continue
 with tempfile.NamedTemporaryFile(suffix='.js',mode='w') as f:
  f.write(script);f.flush();subprocess.run(['node','--check',f.name],check=True)
print(f'PASS: {len(p.ids)} unique IDs, {len(p.tabs)} navigation targets, JavaScript syntax')

# Nav regression: former full-height sidebar rules must not leak into the top bar.
css=Path('index.html').read_text().split('</style>',1)[0]
for selector,body in re.findall(r'([^{}]+)\{([^{}]*)\}',css):
 if re.search(r'(?<![\w-])(?:#?nav|header)(?![\w-])|\.layout\b',selector):
  assert not re.search(r'(?:min-|max-)?height\s*:[^;{}]*100[dsl]?vh',body), 'Viewport-height navigation constraint: '+selector[:80]
def declarations(selector):
 matches=re.findall(r'(?:^|[}\n])\s*'+re.escape(selector)+r'\s*\{([^{}]*)\}',css)
 return dict((k.strip(),v.strip()) for chunk in matches for pair in chunk.split(';') if ':' in pair for k,v in [pair.split(':',1)])
nav=declarations('#nav.top-nav');button=declarations('#nav.top-nav button')
for k,v in {'height':'auto','min-height':'0','max-height':'none','align-items':'center','max-width':'100%','overflow-x':'auto','overflow-y':'hidden','flex-wrap':'nowrap'}.items():
 assert nav.get(k)==v, 'Missing compact navigation declaration: '+k
for k,v in {'height':'auto','align-self':'center','flex':'0 0 auto'}.items():
 assert button.get(k)==v, 'Missing compact tab declaration: '+k
print('PASS: compact navigation CSS guard (no viewport-height sidebar rules; horizontal overflow contained)')

assert 'class="top-nav"' in Path('index.html').read_text()
assert "classList.toggle('is-active'" in Path('index.html').read_text()
print('PASS: top-nav class and active-state compatibility present')

# Banner regression: keep natural image proportions and the artwork viewport bounded.
hero=declarations('.hero-banner');hero_image=declarations('.hero-banner img')
for k,v in {'width':'100%','max-width':'100%','height':'clamp(140px, 18vw, 240px)','overflow':'hidden','position':'relative'}.items():
 assert hero.get(k)==v, 'Missing responsive banner declaration: '+k
for k,v in {'width':'100%','height':'100%','object-fit':'cover','object-position':'center','display':'block'}.items():
 assert hero_image.get(k)==v, 'Missing banner image declaration: '+k
assert '<div class="hero-banner"><img src="data:image/webp;base64,' in Path('index.html').read_text()
print('PASS: responsive aspect-preserving embedded banner guard')

# Header graphics and controls remain separate, and the source uses an uncropped wide canvas.
html=Path('index.html').read_text()
assert re.search(r'<div class="hero-banner"><img src="data:image/webp;base64,[^"]+" width="2172" height="724"',html)
assert '<span class="hero-subtitle">Path of Exile 2 Companion</span>' in html
assert '<div class="hero-controls"><select id="profileSelect"' in html
print('PASS: background-only wide asset, separate live branding and controls')

# Preserve the scoped copy/paste keycap colors and contrast.
kbd=declarations('#app .workflow > div:first-child kbd, #gearPasteHelp kbd')
assert kbd['color']=='#B5EFD0' and kbd['background']=='#14251C' and kbd['border']=='1px solid #4A7960'
def luminance(hex_color):
 rgb=[int(hex_color[i:i+2],16)/255 for i in (1,3,5)]
 return sum(w*(v/12.92 if v<=0.04045 else ((v+0.055)/1.055)**2.4) for v,w in zip(rgb,(0.2126,0.7152,0.0722)))
ratio=(luminance(kbd['color'])+0.05)/(luminance(kbd['background'])+0.05)
assert ratio>=4.5
app_badge=declarations('button.primary kbd')
assert app_badge['color']=='#F0D4A0' and app_badge['background']=='rgba(19,13,7,.78)'
html=Path('index.html').read_text()
workflow=html.split('<div class="workflow" aria-label="How to inspect an item">',1)[1].split('</div></div>',1)[0]
first=workflow.split('</div>',1)[0]
assert re.findall(r'<kbd>(.*?)</kbd>',first)==['Ctrl+Alt+C']
assert re.findall(r'<kbd>(.*?)</kbd>',workflow)==['Ctrl+Alt+C','Ctrl+V','Shift+Insert']
assert 'id="quickHeader"' not in html
assert 'app' in p.tabs and 'app' in p.ids, 'Quick Appraisal tab must remain'
assert 'navigator.clipboard.readText' not in html
help=html.split('id="gearPasteHelp">',1)[1].split('</p>',1)[0]
assert re.findall(r'<kbd>(.*?)</kbd>',help)==['Ctrl+Alt+C','Ctrl+V','Enter','Shift+Enter']
print(f'PASS: scoped copy/paste shortcut contrast {ratio:.2f}:1; bronze keycap style and Appraisal tab preserved; header shortcut removed')

# Rebrand guard: browser title, signed-in-independent logo, metadata, and manifest agree.
import json
name="Exiles Compendium"
assert '<title>'+name+' ' in html
assert '<span class="brand-wordmark">'+name+'</span>' in html
assert 'name="application-name" content="'+name+'"' in html
assert 'property="og:title" content="'+name+'"' in html
assert json.loads(Path('manifest.webmanifest').read_text())['name']==name
assert json.loads(Path('package.json').read_text())['license']=='SEE LICENSE IN LICENSE'
print('PASS: Exiles Compendium wordmark, page metadata, manifest, and license reference')

# Generated sprite and compact layout contract.
from sys import executable
subprocess.run([executable,'scripts/build-icons.py','--check'],check=True)
assert '--nav-icon:' not in css
assert re.search(r'<symbol id="eci-[a-z-]+" viewBox="0 0 24 24"',html)
assert 'min-width:44px' in css and 'min-height:44px' in css
print('PASS: source-backed icon sprite, no legacy navigation masks, 44px mobile targets')
