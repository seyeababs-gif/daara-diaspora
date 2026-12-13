import fs from 'fs';
const D=(await import('js/i18n/en.js')).default;
const norm=s=>s.replace(/\s+/g,' ').trim();
const keys=new Set(Object.keys(D).map(norm));
const pats=Object.keys(D).filter(k=>k.includes('{}')).map(k=>new RegExp('^'+norm(k).split('{}').map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('[\\s\\S]*?')+'$'));
const FR=/\b(le|la|les|des|du|une|et|pour|avec|vous|votre|est|pas|sur|dans|de|ou|à|au)\b|[éèêàçùâîô]/i;
const files=process.argv.slice(2); const miss=new Map();
for(const f of files){ const src=fs.readFileSync(f,'utf8').replace(/^\s*\/\/.*$/gm,'');
  const cands=[];
  for(const m of src.matchAll(/>([^<>`]{3,}?)</g)) cands.push(m[1]);
  for(const m of src.matchAll(/(?:aria-label|title|placeholder|alt)=\\?["']([^"'\\]+)\\?["']/g)) cands.push(m[1]);
  for(const m of src.matchAll(/'((?:[^'\\\n]|\\.){3,})'/g)) cands.push(m[1].replace(/\\'/g,"'"));
  for(const m of src.matchAll(/`([^`]{3,}?)`/g)) cands.push(m[1]);
  for(let c of cands){ c=c.replace(/\$\{[^}]*\}/g,'{}'); for(let seg of c.split(/<[^>]*>|\{\}/)){ seg=norm(seg.replace(/&nbsp;/g,' ')); if(seg.length<3||!/[a-zà-ÿ]{3}/i.test(seg)||!FR.test(seg)||/[=;{}()]|=>|\.\w+\(/.test(seg)) continue;
    if(keys.has(seg)||pats.some(p=>p.test(seg))||[...keys].some(k=>k.includes(seg))) continue; miss.set(seg,f.split('/').pop()); } } }
for(const [k,f] of miss) console.log(f+'|'+k);
