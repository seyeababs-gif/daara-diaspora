// Extrait les morceaux de texte visibles (littéraux de chaînes) des fichiers JS.
import fs from 'fs';
const files = process.argv.slice(2);
const out = new Map();
function lits(src){ // tokenizer minimal : chaînes, gabarits (avec ${} imbriqués), commentaires
  const res=[]; let i=0; const n=src.length;
  function tpl(){ // i pointe après `
    let parts=[], cur='', start=i;
    while(i<n){ const c=src[i];
      if(c==='\\'){cur+=src[i]+src[i+1];i+=2;continue}
      if(c==='`'){i++;break}
      if(c==='$'&&src[i+1]==='{'){ i+=2; parts.push(cur); cur=''; parts.push(null); expr(); continue}
      cur+=c;i++;
    } parts.push(cur); res.push({t:'tpl',parts});
  }
  function expr(){ let d=1; while(i<n&&d>0){ const c=src[i];
      if(c==='`'){i++;tpl();continue}
      if(c==="'"||c==='"'){str(c);continue}
      if(c==='/'&&src[i+1]==='/'){while(i<n&&src[i]!=='\n')i++;continue}
      if(c==='{')d++; if(c==='}'){d--; if(d===0){i++;break}}
      i++; } }
  function str(q){ i++; let s=''; while(i<n&&src[i]!==q){ if(src[i]==='\\'){s+=src[i]+src[i+1];i+=2;continue} if(src[i]==='\n')break; s+=src[i++]; } i++; res.push({t:'str',s}); }
  while(i<n){ const c=src[i];
    if(c==='/'&&src[i+1]==='/'){while(i<n&&src[i]!=='\n')i++;continue}
    if(c==='/'&&src[i+1]==='*'){i=src.indexOf('*/',i+2)+2;continue}
    if(c==='`'){i++;tpl();continue}
    if(c==="'"||c==='"'){str(c);continue}
    if(c==='/' && /[=(,:;!&|?{}\[]\s*$/.test(src.slice(Math.max(0,i-20),i))){ // regex littérale
      i++; while(i<n&&src[i]!=='/'){ if(src[i]==='\\')i++; if(src[i]==='['){while(i<n&&src[i]!==']'){if(src[i]==='\\')i++;i++}} i++ } i++; continue }
    i++; }
  return res;
}
const FR=/[a-zA-ZÀ-ÿ]{2,}/;
function looksText(s){ s=s.trim(); if(!FR.test(s))return false;
  if(/^[a-z0-9_\-.#\[\]=:>*\s]+$/.test(s) && !/[àâçéèêëîïôûùüÿœ]/.test(s) && !/\s/.test(s)) return false; // identifiants
  if(/^(https?:|\.\/|\/|data:|#\/)/.test(s)) return false;
  if(/^[\w-]+(\s[\w-]+)*$/.test(s) && /^(btn|card|pill|row|muted|tag|ghost|on|small|primary)/.test(s)) return false;
  if(/[{};]\s*$/.test(s)&&/:/.test(s)) return false;
  return true; }
function add(k,f){ k=k.replace(/\s+/g,' ').trim(); if(!k||!looksText(k))return; if(!out.has(k))out.set(k,new Set()); out.get(k).add(f); }
for(const f of files){ const src=fs.readFileSync(f,'utf8');
  for(const L of lits(src)){
    if(L.t==='str'){ // peut contenir du HTML
      const s=L.s.replace(/\\'/g,"'").replace(/\\"/g,'"').replace(/\\n/g,' ');
      if(/<[a-z]/i.test(s)) s.split(/<[^>]*>/).forEach(x=>add(x.replace(/&nbsp;/g,' '),f)); else add(s,f);
      continue; }
    // gabarit : on remplace ${} par {} et on coupe aux balises
    let txt=''; let k=0; for(const p of L.parts){ if(p===null){txt+='\u0001';} else txt+=p.replace(/\\`/g,'`'); }
    // retire les balises (attributs inclus) ; attributs title/placeholder/aria-label/alt extraits à part
    for(const m of txt.matchAll(/(?:title|placeholder|aria-label|alt)="([^"]*)"/g)) add(m[1].replace(/\u0001/g,'{}'),f);
    txt.replace(/<[^>]*>/g,'\u0002').split('\u0002').forEach(seg=>{ const s=seg.replace(/\u0001/g,'{}'); if(s.replace(/\{\}/g,'').trim()) add(s,f); });
  }
}
const arr=[...out.keys()].sort();
fs.writeFileSync('scripts/i18n/strings.json',JSON.stringify(Object.fromEntries([...out].map(([k,v])=>[k,[...v].map(x=>x.split('/').pop())])),null,0));
console.log(arr.length,'chaînes', arr.reduce((a,b)=>a+b.length,0),'caractères');
