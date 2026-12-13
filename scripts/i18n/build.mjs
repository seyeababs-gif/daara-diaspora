import fs from 'fs';
const keys=JSON.parse(fs.readFileSync('scripts/i18n/keys.json'));
const D={};
for(const f of fs.readdirSync('/tmp/i18n').filter(f=>/^t\d+\.txt$/.test(f)).sort()){
  for(const line of fs.readFileSync('scripts/i18n/'+f,'utf8').split('\n')){ const m=line.match(/^(\d+)\|(.*)$/); if(!m)continue;
    const k=keys[+m[1]]; if(k===undefined){console.error('id?',m[1]);continue}
    const n=(k.match(/\{\}/g)||[]).length, used=[...m[2].matchAll(/\{(\d*)\}/g)];
    if(used.some(u=>u[1]===''&&n===0)) console.error('placeholder en trop',m[1],k);
    if(used.filter(u=>u[1]==='').length && used.filter(u=>u[1]==='').length!==n) console.error('compte {}',m[1],k,'=>',m[2]);
    if(k!==m[2]) D[k]=m[2]; }
}
for(const line of fs.readFileSync('scripts/i18n/extra.txt','utf8').split('\n')){ const i=line.indexOf('|'); if(i>0) D[line.slice(0,i)]=line.slice(i+1); }
D['Langue · Language']='Language';
// translittérations françaises isolées → usage anglais
const tr=s=>s.replace(/oû/g,'ū').replace(/â/g,'ā').replace(/î/g,'ī').replace(/dj/g,'j').replace(/ch/g,'sh').replace(/ou/g,'u');
let nt=0; for(const k of keys){ if(D[k])continue; const c=k.replace(/[«»“”"]/g,'').trim(); if(/^[a-zâîûḥṣṭḍẓʿ'\-.· ]+$/.test(c)&&!/Alkabirou/i.test(c)&&/(ou|dj|ch|â|î|oû)/.test(c)&&c.length<30){ const v=tr(k).replace(/«\s*/g,'“').replace(/\s*»/g,'”'); if(v!==k){D[k]=v;nt++} } }
fs.writeFileSync('js/i18n/en.js','// Traduction anglaise : texte français affiché → texte anglais. {} = valeur insérée, {n} = n-ième valeur.\nexport default '+JSON.stringify(D,null,0).replace(/","/g,'",\n"')+';\n');
console.log(Object.keys(D).length,'entrées dont',nt,'translittérations');
