'use strict';

// The hosted build gets a canonical URL only from trusted CI repository
// identity, never the browser location, a remote request or a user input.
const ownerId=/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i;
const repoId=/^[a-z0-9_.-]{1,100}$/i;
const cover='./assets/exiles-compendium-hero-ruins.webp';
const defaults=[
  ['<link rel="canonical" href="./">','<link rel="canonical" href="BASE">', /<link\b[^>]*\brel\s*=\s*['"]canonical['"][^>]*>/gi],
  ['<meta property="og:url" content="./">','<meta property="og:url" content="BASE">', /<meta\b[^>]*\bproperty\s*=\s*['"]og:url['"][^>]*>/gi],
  ['<meta property="og:image" content="'+cover+'">','<meta property="og:image" content="COVER">', /<meta\b[^>]*\bproperty\s*=\s*['"]og:image['"][^>]*>/gi],
  ['<meta name="twitter:image" content="'+cover+'">','<meta name="twitter:image" content="COVER">', /<meta\b[^>]*\bname\s*=\s*['"]twitter:image['"][^>]*>/gi]
];

function pagesBase(repository) {
  if(typeof repository!=='string')throw Error('Invalid GitHub Pages repository identity.');
  const [owner,repo,...rest]=repository.split('/');
  if(rest.length||!ownerId.test(owner)||!repo||!repoId.test(repo)||repo==='.'||repo==='..') {
    throw Error('Invalid GitHub Pages repository identity.');
  }
  const host=owner.toLowerCase()+'.github.io';
  // GitHub Pages project paths are case-sensitive; retain the actual repository slug.
  return 'https://'+host+'/'+(repo.toLowerCase()===host?'':encodeURIComponent(repo)+'/');
}
function stampPagesMetadata(html,repository) {
  if(repository===undefined||repository==='')return html;
  const base=pagesBase(repository), image=new URL(cover,base).href;
  const close=html.indexOf('</head>');
  if(close<0)throw Error('Missing Pages metadata head.');
  let head=html.slice(0,close);
  for(const [relative,absolute,match] of defaults) {
    if(head.split(relative).length!==2||(head.match(match)||[]).length!==1)throw Error('Missing or ambiguous relative Pages metadata marker.');
    head=head.replace(relative,absolute.replace(/BASE|COVER/g,token=>token==='BASE'?base:image));
  }
  return head+html.slice(close);
}
module.exports={pagesBase,stampPagesMetadata};
