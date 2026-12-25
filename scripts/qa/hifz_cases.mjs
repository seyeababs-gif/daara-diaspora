globalThis.localStorage={getItem(){return null},setItem(){}};
const H = await import(process.cwd()+'/js/lib/hifz.js');
const ok=(n,c,x='')=>console.log((c?'✅ ':'❌ ')+n, c?'':x);
// 1. Juz Amma, 6 alluwas lavées, puis on passe à « Tout le Coran »
let p=H.createPlan({goal:'amma',free:true,size:5/15,days:[0,1,2,3,4,5,6],memorized:new Set()});
let st;
for(let i=0;i<6;i++){ st=H.status(p); const c={...st.cur}; H.wash(p,c); p.active=[...new Set([...p.active,H.dayKey(new Date(Date.now()-(5-i)*864e5))])]; }
const learnt=H.washedVerses(p), lastP=H.status(p).seq[p.p];
const q=H.createPlan({goal:'coran',free:true,size:5/15,days:p.days,memorized:new Set(),carry:p});
const sq=H.status(q);
ok('changer d\'objectif garde les alluwas lavées', q.done.length===6, q.done.length);
ok('la série est gardée', sq.streak===H.streak(p), [sq.streak,H.streak(p)]);
ok('les versets appris ne sont pas redemandés', sq.seq.every(v=>!learnt.has(v.s+':'+v.a)));
ok('le nouveau programme reprend juste après', sq.cur.pieces[0].s===lastP.s && sq.cur.pieces[0].a===lastP.a, [sq.cur.pieces[0], lastP]);
// 2. on revient à Juz Amma : toujours rien de perdu
const r=H.createPlan({goal:'amma',free:true,size:5/15,days:p.days,memorized:new Set(),carry:q});
ok('aller-retour entre objectifs : rien de perdu', r.done.length===6 && H.status(r).seq.length===H.status(H.createPlan({goal:'amma',free:true,size:5/15,days:p.days})).seq.length - learnt.size, [r.done.length, H.status(r).seq.length, H.status(p).seq.length]);
// 3. date dépassée
const d=H.createPlan({goal:'coran',months:12,days:[1,2,3,4,5,6],memorized:new Set()}); d.start='2025-01-01'; d.target='2025-12-01';
const sd=H.status(d);
ok('date dépassée : l\'alluwa garde une taille normale', sd.overdue && sd.daily<=sd.baseDaily*1.01 && H.pages(sd.cur.w)<3, [sd.overdue, H.pages(sd.daily), H.pages(sd.cur.w)]);
ok('date dépassée : une fin estimée est donnée', !!sd.end && sd.end>H.dayKey(), sd.end);
// 4. gros retard avant la date : plafond
const e=H.createPlan({goal:'amma',months:12,days:[1,2,3,4,5,6],memorized:new Set()}); const t=new Date(); t.setDate(t.getDate()-330); e.start=H.dayKey(t); e.target=H.addMonths(e.start,12);
const se=H.status(e);
ok('gros retard : alluwa au plus le double du rythme prévu', se.capped && se.daily<=Math.max(se.baseDaily*2, H.MIN_LETTERS*2)+1e-9, [se.capped,H.pages(se.daily),H.pages(se.baseDaily)]);
// 5. objectif déjà entièrement appris
const f=H.createPlan({goal:'amma',free:true,size:1,days:[1],memorized:new Set([1,...Array.from({length:37},(_,i)=>78+i)])});
ok('objectif déjà appris : rien à apprendre, pas de plantage', f.total===0 && H.status(f).finished);
// 6. un seul jour d'étude par semaine, date à 1 mois
const g=H.createPlan({goal:'coran',months:1,days:[5],memorized:new Set()}); const sg=H.status(g);
ok('objectif démesuré : alluwa plafonnée à 3 pages', H.pages(sg.daily)<=3.0001 && H.pages(sg.cur.w)<4, [H.pages(sg.daily),H.pages(sg.cur.w)]);
