// « Mon programme » : mémoriser le Coran en autonomie, une alluwa par jour, avec un objectif et un suivi.
import { $, $$, esc, toast, modal, confirmBox, confetti, empty } from '../lib/dom.js';
import { surah, SURAHS } from '../data/surahs.js';
import { getSurahText } from '../data/quran.js';
import { schedule, isDue } from '../lib/srs.js';
import * as H from '../lib/hifz.js';
import { LOCALE } from '../lib/i18n.js';

const fDate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' }); };
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const pkey = p => `${p.s}:${p.a}-${p.b}`;
const PASS = 80;

export default async function programme(el, ctx, params = []) {
  const api = ctx.api, adult = ctx.me.role === 'student';
  const learners = await ctx.children();
  if (!learners.length) { el.innerHTML = `<div class="card">${empty('Aucun apprenant', 'Ajoutez d\'abord un enfant depuis le tableau de bord.', '<a class="btn" href="#/parent">Tableau de bord</a>')}</div>`; return; }
  const who = learners.find(k => k.id === ctx.state.childId) || learners[0];
  ctx.state.childId = who.id;
  const [plan0, memo] = await Promise.all([api.hifzPlan(who.id), api.memorization(who.id)]);
  let plan = plan0;
  const vous = (a, b) => (adult ? a : b);
  // Un programme arrêté est gardé sur l'appareil, pour pouvoir le reprendre.
  const BK = 'alk.hifz.prev.' + who.id;
  const keepBackup = p => { try { localStorage.setItem(BK, JSON.stringify(p)); } catch (e) { /* */ } };
  const loadBackup = () => { try { return JSON.parse(localStorage.getItem(BK) || 'null'); } catch (e) { return null; } };
  const dropBackup = () => { try { localStorage.removeItem(BK); } catch (e) { /* */ } };
  const save = async () => { try { await api.saveHifz(who.id, plan); } catch (e) { toast('Enregistré sur cet appareil : la synchronisation reprendra avec le réseau.'); } };
  const tabs = !adult && learners.length > 1 ? `<div class="kids-tabs">${learners.map(k => `<button class="kid-tab ${k.id === who.id ? 'on' : ''}" data-kid="${k.id}">${esc(k.first_name)}</button>`).join('')}</div>` : '';

  // Résultat d'une récitation faite dans Réciter pour l'alluwa du jour
  try {
    const r = JSON.parse(localStorage.getItem('alk.hifz.res') || 'null');
    if (r && Date.now() - r.at < 6 * 36e5) {
      const today = H.dayKey(); let used = false;
      const p = plan?.cur?.pieces.find(x => x.s === r.s && r.from <= x.a && r.to >= Math.min(x.b, x.a + 19));
      if (p) { plan.cur.scores = plan.cur.scores || {}; plan.cur.scores[pkey(p)] = Math.max(plan.cur.scores[pkey(p)] || 0, r.score); used = true; }
      // révision proche : une alluwa déjà lavée, récitée de nouveau
      const d = !p && plan && plan.done.slice(-7).find(x => x.pieces.some(q => q.s === r.s && r.from <= q.a && r.to >= Math.min(q.b, q.a + 19)));
      if (d && r.score >= PASS) { plan.rev = plan.rev?.day === today ? plan.rev : { day: today, n: [] }; if (!plan.rev.n.includes(d.n)) plan.rev.n.push(d.n); used = true; }
      // révision d'une sourate entière : la mémoire espacée avance (ou recule si la récitation est faible)
      if (!p && !d && r.from === 1 && memo[r.s]) { try { memo[r.s] = schedule(memo[r.s], r.score >= 90 ? 5 : r.score >= PASS ? 4 : 2); await api.setMemo(who.id, r.s, memo[r.s]); } catch (x) { /* */ } if (plan) plan.revS = plan.revS?.day === today ? plan.revS : { day: today, s: [] }; if (r.score >= PASS && !plan.revS.s.includes(r.s)) plan.revS.s.push(r.s); used = true; }
      if (used && plan) await save();
      localStorage.removeItem('alk.hifz.res');
    }
  } catch (e) { /* */ }

  if (params[0] === 'revoir') return workspace();
  if (!plan) return setup();
  if (params[0] === 'nouveau') return setup(plan);
  if (['ecouter', 'memoriser', 'reciter', 'revoir'].includes(params[0])) return workspace();
  return dashboard();

  /* =================== L'espace de travail de l'alluwa =================== */
  async function workspace() {
    const [mode, s, rg] = [params[0], +params[1], params[2] || ''];
    const [a, b] = /^\d+-\d+$/.test(rg) ? rg.split('-').map(Number) : [1, surah(s).ayahs];
    const cur = plan?.cur, isCur = !!cur?.pieces.some(p => p.s === s && p.a === a && p.b === b);
    const pieces = isCur ? cur.pieces : [{ s, a, b }];
    const scores = cur?.scores || {};
    const href = (m, p) => `#/programme/${m}/${p.s}/${p.a}-${p.b}`;
    const steps = mode === 'revoir' ? [['revoir', '🔁 Réviser']] : [['ecouter', '🎧 Écouter'], ['memoriser', '🧠 Mémoriser'], ['reciter', '🎙️ Réciter']];
    const cp = pieces.find(p => p.s === s && p.a === a) || pieces[0];
    const next = { ecouter: ['memoriser', 'Étape suivante : mémoriser →'], memoriser: ['reciter', 'Étape suivante : réciter →'] }[mode];
    el.className = 'wrap hz-ws';
    el.innerHTML = `
      <div class="hz-top">
        <a class="btn ghost sm" href="#/programme">← ${plan ? 'Ma planche' : 'Mes révisions'}</a>
        <div class="hz-top-t"><b>${mode === 'revoir' ? 'Révision' : `Alluwa n° ${(plan?.done.length || 0) + 1}`}</b><span class="small mut">${esc(H.pieceText(cp))}</span></div>
        <span class="hz-top-sp"></span>
      </div>
      <nav class="hz-steps" aria-label="Étapes de l'alluwa">${steps.map(([m, l]) => `<a class="${m === mode ? 'on' : ''}" href="${href(m, cp)}" ${m === mode ? 'aria-current="step"' : ''}>${l}${m === 'reciter' && (scores[pkey(cp)] || 0) >= PASS ? ' ✓' : ''}</a>`).join('')}</nav>
      ${pieces.length > 1 ? `<div class="chips hz-pcs">${pieces.map(p => `<a class="chip ${p === cp ? 'on' : ''}" href="${href(mode, p)}">${(scores[pkey(p)] || 0) >= PASS ? '✓ ' : ''}${esc(H.pieceText(p))}</a>`).join('')}</div>` : ''}
      <div id="hz-sub"></div>
      ${next && isCur ? `<a class="btn block hz-next" href="${href(next[0], cp)}">${next[1]}</a>` : ''}`;
    const sub = $('#hz-sub', el);
    const map = { ecouter: ['ecoute', [String(s), `${a}-${b}`]], memoriser: ['jeu', ['memoriser', String(s), `${a}-${b}`, 'prog']], reciter: ['reciter', [String(s), `${a}-${b}`, 'prog']], revoir: ['reciter', [String(s), `${a}-${b}`, 'prog']] }[mode];
    const mod = await { ecoute: () => import('./listen.js'), jeu: () => import('./games.js'), reciter: () => import('./recite.js') }[map[0]]();
    return mod.default(sub, ctx, map[1], map[0]);
  }

  /* =================== Choisir son objectif =================== */
  function setup(prev) {
    const known = new Set(Object.entries(memo).filter(([, m]) => m.state === 'memorized').map(([s]) => +s));
    const pre = params[0] === 'objectif' && H.HGOALS.some(g => g.id === params[1]) ? params[1] : null;
    const f = { goal: prev?.goal || pre || 'amma', a: prev?.a || 67, b: prev?.b || 78, months: 0, size: 5 / 15, target: '', days: prev?.days || [1, 2, 3, 4, 5, 6] };
    const backup = !prev ? loadBackup() : null;
    const dueNow = Object.entries(memo).filter(([, m]) => isDue(m)).map(([x]) => +x);
    const sOpt = v => SURAHS.map(x => `<option value="${x.num}" ${x.num === v ? 'selected' : ''}>${x.num}. ${esc(x.name)}</option>`).join('');
    el.className = 'wrap';
    el.innerHTML = `
    <div class="page-head"><div><h2>${vous('Mon programme de mémorisation', `Programme de ${esc(who.first_name)}`)}</h2>
      <p class="mut">Comme au daara : chaque jour, une nouvelle <b>alluwa</b>. On l'écoute, on la mémorise, on la récite sans faute, puis on lave la planche pour passer à la suivante.</p></div></div>
    ${tabs}
    ${prev ? `<div class="notice hz-carry">🔄 <b>Nouvel objectif, sans rien perdre :</b> vos ${prev.done.length} alluwa${prev.done.length > 1 ? 's' : ''} lavée${prev.done.length > 1 ? 's' : ''}, votre série 🔥 ${H.streak(prev)} et votre calendrier sont gardés. Les versets déjà appris ne seront pas redemandés.
      <div style="margin-top:8px"><a class="btn ghost sm" href="#/programme">← Garder mon programme actuel</a></div></div>`
      : backup ? `<div class="notice hz-carry">Votre programme précédent (${esc(H.hgoal(backup.goal).name)}, ${backup.done.length} alluwa${backup.done.length > 1 ? 's' : ''} lavée${backup.done.length > 1 ? 's' : ''}) est gardé. <button class="btn sm" id="hz-restore" type="button" style="margin-top:8px">Le reprendre</button></div>` : ''}
    ${dueNow.length ? `<div class="card hz-revcard"><h3>🔁 Révisions du jour</h3><p class="small mut">${dueNow.length} sourate${dueNow.length > 1 ? 's' : ''} à réviser pour ne pas ${dueNow.length > 1 ? 'les' : 'l\''} oublier. Récitez de mémoire : une bonne récitation repousse la prochaine révision.</p>
      ${dueNow.slice(0, 6).map(n => `<div class="row between hz-rev"><span>${esc(surah(n).name)}</span><a class="btn sm" href="#/programme/revoir/${n}/1-${surah(n).ayahs}">🎙️ Réciter</a></div>`).join('')}</div>` : ''}
    <div class="hz-setup">
      <div class="card"><h3><span class="hz-n">1</span> Que voulez-vous mémoriser ?</h3>
        <div class="hz-goals">${H.HGOALS.map(g => `<label class="hz-goal"><input type="radio" name="hg" value="${g.id}" ${g.id === f.goal ? 'checked' : ''}><b>${esc(g.name)}</b><span class="small mut">${esc(g.desc)}</span><span class="small hz-size" data-size="${g.id}"></span></label>`).join('')}</div>
        <div class="row hz-custom" ${f.goal === 'sourates' ? '' : 'hidden'} style="gap:8px;margin-top:10px;flex-wrap:wrap"><label class="small">De <select id="hz-a" style="width:auto">${sOpt(f.a)}</select></label><label class="small">à <select id="hz-b" style="width:auto">${sOpt(f.b)}</select></label></div>
      </div>
      <div class="card"><h3><span class="hz-n">2</span> En combien de temps ?</h3>
        <div class="chips hz-dur"><button type="button" class="chip on" data-m="0">🌱 À mon rythme</button>${H.DURATIONS.map(([m, l]) => `<button type="button" class="chip ${m === f.months ? 'on' : ''}" data-m="${m}">${l}</button>`).join('')}<label class="chip hz-date">Date : <input type="date" id="hz-t" min="${H.addMonths(H.dayKey(), 0)}"></label></div>
        <div id="hz-sz"><p class="small mut" style="margin:10px 0 6px">Sans date de fin : choisissez ce que porte chaque alluwa. Vous pourrez l'agrandir quand l'habitude sera prise.</p>
          <div class="chips">${H.SIZES.map(([v, l]) => `<button type="button" class="chip ${v === f.size ? 'on' : ''}" data-z="${v}">${l}</button>`).join('')}</div></div>
        <h3 style="margin-top:16px"><span class="hz-n">3</span> Quels jours ${vous('étudiez-vous', 'étudie-t-il')} ?</h3>
        <div class="chips hz-days">${H.WEEKDAYS.map(([d, l]) => `<button type="button" class="chip ${f.days.includes(d) ? 'on' : ''}" data-d="${d}" aria-pressed="${f.days.includes(d)}">${l}</button>`).join('')}</div>
        <p class="small mut" style="margin-top:6px">Les jours de repos ne cassent pas la série. Au daara, on se repose souvent le jeudi ou le vendredi.</p>
      </div>
      <div class="hz-prev alluwa" id="hz-prev" aria-live="polite"></div>
      <div class="row" style="justify-content:center;margin:8px 0 24px"><button class="btn big" id="hz-go">Commencer mon programme</button></div>
    </div>`;
    const sizes = () => H.HGOALS.forEach(g => {
      const order = g.order(f.a, f.b), seq = H.sequence(order, known), all = H.sequence(order);
      const k = order.filter(s => known.has(s)).length, w = seq.reduce((x, v) => x + v.w, 0);
      const box = el.querySelector(`[data-size="${g.id}"]`); if (box) box.textContent = `${order.length} sourate${order.length > 1 ? 's' : ''} · ${all.length} versets · ${H.fmtPages(all.reduce((x, v) => x + v.w, 0))}${k ? ` · ${k} déjà acquise${k > 1 ? 's' : ''}` : ''}${!w ? ' · déjà tout acquis' : ''}`;
    });
    const preview = () => {
      const p = H.createPlan({ goal: f.goal, a: f.a, b: f.b, months: f.months, target: f.target || null, free: !f.months && !f.target, size: f.size, days: f.days, memorized: known, carry: prev });
      const st = H.status(p), pc = H.pace(st.daily), cur = st.cur;
      // objectif trop ambitieux : au-delà de 3 pages par jour, on propose la date la plus proche tenable
      let soonest = null;
      if (!p.free && st.baseDaily > H.MAX_LETTERS) { let n = Math.ceil(p.total / H.MAX_LETTERS); const d = new Date(); while (n > 0) { d.setDate(d.getDate() + 1); if (f.days.includes(d.getDay())) n--; } soonest = H.dayKey(d); }
      const end = !p.free && st.totalAlluwas && st.leftDays > st.totalAlluwas * 1.15 ? `Avec au moins 3 lignes par alluwa, ce sera fini avant la date : vers ${st.totalAlluwas} jours d'étude.` : '';
      $('#hz-prev', el).innerHTML = !p.total ? `<p class="hz-big">MashaAllah !</p><p>Toutes ces sourates sont déjà marquées comme mémorisées. Choisissez un objectif plus grand.</p>` : `
        <p class="hz-kick">Votre programme</p>
        <p class="hz-big">${st.totalAlluwas - p.done.length} alluwas${prev ? ' à venir' : ''}</p>
        <p class="hz-sub">${p.free ? `à votre rythme · fin estimée vers le <b>${fDate(st.end)}</b>` : `jusqu'au <b>${fDate(p.target)}</b>`} · ${f.days.length} jour${f.days.length > 1 ? 's' : ''} d'étude par semaine</p>
        <div class="hz-figs"><div><b>${H.fmtPages(Math.max(st.daily, H.MIN_LETTERS))}</b><span>par alluwa</span></div><div><b>≈ ${pc.minutes} min</b><span>par jour, révisions comprises</span></div><div><b>${H.fmtPages(p.total)}</b><span>à apprendre</span></div></div>
        <p><span class="chip ${pc.level[1]}">${pc.level[0]}</span> ${esc(pc.level[2])}</p>
        ${end ? `<p class="small">${end}</p>` : ''}
        ${soonest ? `<p class="notice warn small" style="margin-top:8px">C'est trop pour une seule personne : il faudrait plus de 3 pages par jour. La date la plus proche tenable est le <b>${fDate(soonest)}</b>. <button class="linklike" type="button" id="hz-soon" data-d="${soonest}">Prendre cette date</button></p>` : ''}
        ${cur ? `<p class="small" style="margin-top:8px">Première alluwa : <b>${esc(H.piecesText(cur.pieces))}</b></p>` : ''}`;
      $('#hz-go', el).disabled = !p.total || !f.days.length;
    };
    el.addEventListener('change', e => {
      if (e.target.name === 'hg') { f.goal = e.target.value; el.querySelector('.hz-custom').hidden = f.goal !== 'sourates'; }
      if (e.target.id === 'hz-a') f.a = +e.target.value;
      if (e.target.id === 'hz-b') f.b = +e.target.value;
      if (e.target.id === 'hz-t') { f.target = e.target.value; f.months = f.target ? -1 : 0; $$('.hz-dur [data-m]', el).forEach(x => x.classList.toggle('on', !f.target && x.dataset.m === '0')); $('#hz-sz', el).hidden = !!f.target; }
      sizes(); preview();
    });
    el.addEventListener('click', async e => {
      const k = e.target.closest('[data-kid]'); if (k) { ctx.state.childId = k.dataset.kid; return ctx.go('programme'); }
      const sn = e.target.closest('#hz-soon'); if (sn) { f.target = sn.dataset.d; f.months = -1; $('#hz-t', el).value = f.target; $$('.hz-dur [data-m]', el).forEach(x => x.classList.remove('on')); $('#hz-sz', el).hidden = true; return preview(); }
      if (e.target.closest('#hz-restore')) { plan = backup; await save(); dropBackup(); toast('Programme repris là où vous l\'aviez laissé.', 'good'); return ctx.go('programme'); }
      const m = e.target.closest('[data-m]'); if (m) { f.months = +m.dataset.m; f.target = ''; $('#hz-t', el).value = ''; $$('.hz-dur [data-m]', el).forEach(x => x.classList.toggle('on', x === m)); $('#hz-sz', el).hidden = f.months !== 0; return preview(); }
      const z = e.target.closest('[data-z]'); if (z) { f.size = +z.dataset.z; $$('#hz-sz [data-z]', el).forEach(x => x.classList.toggle('on', x === z)); return preview(); }
      const d = e.target.closest('[data-d]');
      if (d) { const v = +d.dataset.d; f.days = f.days.includes(v) ? f.days.filter(x => x !== v) : [...f.days, v]; d.classList.toggle('on', f.days.includes(v)); d.setAttribute('aria-pressed', f.days.includes(v)); return preview(); }
      if (e.target.closest('#hz-go')) {
        if (!f.days.length) return toast('Choisissez au moins un jour d\'étude.', 'bad');
        plan = H.createPlan({ goal: f.goal, a: f.a, b: f.b, months: f.months, target: f.target || null, free: !f.months && !f.target, size: f.size, days: f.days, memorized: known, carry: prev });
        await save(); dropBackup(); confetti(); toast(prev ? 'Nouvel objectif enregistré : votre progression est gardée.' : 'Votre programme commence aujourd\'hui. Bismillah !', 'good');
        ctx.go('programme');
      }
    });
    sizes(); preview();
  }

  /* =================== Le tableau de bord =================== */
  async function dashboard() {
    const today = H.dayKey();
    let st = H.status(plan, today);
    // Une sourate mémorisée ailleurs (en classe, avec l'enseignant) n'est pas redemandée : on passe à la suivante.
    if (!plan.cur && !st.finished) {
      const seq = st.seq; let moved = false;
      while (plan.p < seq.length && seq[plan.p].a === 1 && memo[seq[plan.p].s]?.state === 'memorized') { const s0 = seq[plan.p].s; while (plan.p < seq.length && seq[plan.p].s === s0) plan.p++; moved = true; }
      if (moved) { await save(); st = H.status(plan, today); }
    }
    // L'alluwa reste sur la planche tant qu'elle n'est pas lavée (règle du daara) ; une nouvelle est écrite le jour d'étude.
    if (!plan.cur && !st.finished && st.isStudy && !st.doneToday) { plan.cur = { ...st.cur, day: today, scores: {} }; await save(); st = H.status(plan, today); }
    const g = H.hgoal(plan.goal), cur = plan.cur, pc = H.pace(st.daily);
    const texts = cur ? await Promise.all([...new Set(cur.pieces.map(p => p.s))].map(async s => [s, await getSurahText(s).catch(() => null)])) : [];
    const T = Object.fromEntries(texts);
    const scores = cur?.scores || {};
    const ready = cur && cur.pieces.every(p => (scores[pkey(p)] || 0) >= PASS);
    const gap = Math.round(st.gapDays);
    const gapChip = st.finished ? '' : gap >= 1 ? `<span class="chip ok">En avance de ${gap} jour${gap > 1 ? 's' : ''}</span>` : gap <= -1 ? `<span class="chip warn">${-gap} jour${gap < -1 ? 's' : ''} de retard</span>` : '<span class="chip ok">Dans les temps</span>';
    const grow = st.baseDaily ? Math.round((st.daily / st.baseDaily - 1) * 100) : 0;
    const due = Object.entries(memo).filter(([, m]) => isDue(m)).map(([s]) => +s);
    const washed = plan.done.length, N = Math.max(st.totalAlluwas, washed + (cur ? 1 : 0));
    // prochaine sourate terminée : on simule les alluwas à venir (celle du jour comprise) jusqu'à la fin de la sourate en cours
    const nextSurah = !st.finished ? (() => { const seq = st.seq, s0 = seq[plan.p]?.s; let end = plan.p; while (end < seq.length && seq[end].s === s0) end++;
      let p = plan.p, n = 0; if (cur) { p = cur.to; n = 1; } while (p < end && n < 500) { p = H.cut(seq, p, st.daily).to; n++; }
      return { s: s0, n: Math.max(1, n) }; })() : null;

    const pieceRow = p => {
      const sc = scores[pkey(p)], ok = (sc || 0) >= PASS;
      return `<div class="hz-piece ${ok ? 'ok' : ''}"><div><b>${esc(surah(p.s).name)}</b> <span class="mut small">versets ${p.a}${p.b > p.a ? `–${p.b}` : ''}</span>${sc != null ? ` <span class="chip ${ok ? 'ok' : 'warn'}">${sc}/100</span>` : ''}</div>
        <div class="hz-acts"><a class="btn ghost sm" href="#/programme/ecouter/${p.s}/${p.a}-${p.b}">🎧 Écouter</a><a class="btn ghost sm" href="#/programme/memoriser/${p.s}/${p.a}-${p.b}">🧠 Mémoriser</a><a class="btn ${ok ? 'ghost' : ''} sm" href="#/programme/reciter/${p.s}/${p.a}-${p.b}">🎙️ Réciter</a></div></div>`;
    };
    const board = cur ? `<div class="hz-board alluwa" id="hz-board">
        <p class="hz-kick">Alluwa n° ${washed + 1}${cur.day && cur.day < today ? ' · à terminer' : ' · aujourd\'hui'}</p>
        ${cur.pieces.map(p => `<p class="hz-src">${esc(surah(p.s).name)} <span class="ar">${surah(p.s).ar}</span></p><p class="ar hz-text" dir="rtl" lang="ar">${(T[p.s] || []).slice(p.a - 1, p.b).map((t, i) => `${esc(t)} <span class="hz-num">﴿${AR(p.a + i)}﴾</span>`).join(' ') || '…'}</p>`).join('')}
      </div>` : '';
    const heroSide = st.finished ? `<div class="card hz-done"><div style="font-size:54px">🏆</div><h2>MashaAllah, objectif atteint !</h2><p>${esc(g.name)} : ${washed} alluwas lavées. Gardez-les vivantes avec la révision chaque jour.</p><button class="btn" id="hz-new">Choisir un nouvel objectif</button></div>`
      : cur ? `<div class="card"><h3>Les étapes de l'alluwa</h3><p class="small mut">Écoutez, mémorisez avec le guide, puis récitez chaque passage : à partir de ${PASS}/100, il est validé.</p>
          ${cur.pieces.map(pieceRow).join('')}
          <button class="btn big hz-wash" id="hz-wash" ${ready ? '' : 'disabled'}>🫧 Laver l'alluwa</button>
          <p class="small" style="text-align:center;margin-top:8px"><button class="linklike" id="hz-self" type="button">${vous('Je l\'ai récitée à mon maître, sans erreur', 'Il l\'a récitée à son maître, sans erreur')}</button></p></div>`
        : st.doneToday ? `<div class="card hz-rest"><div style="font-size:46px">✨</div><h3>Alluwa du jour lavée</h3><p class="mut">Revenez demain pour la suivante. En attendant, la révision garde ce qui est appris.</p><div class="row" style="justify-content:center;gap:8px"><a class="btn" href="#/reciter/defi/appris">⚔️ ${vous('Me tester au Défi', 'Le tester au Défi')}</a><button class="btn ghost" id="hz-more">Prendre de l'avance</button></div></div>`
          : `<div class="card hz-rest"><div style="font-size:46px">🌙</div><h3>Jour de repos</h3><p class="mut">Pas de nouvelle alluwa aujourd'hui. C'est le bon moment pour réviser.</p><div class="row" style="justify-content:center;gap:8px"><a class="btn" href="#/reciter/defi/appris">⚔️ Défi de la semaine</a><button class="btn ghost" id="hz-more">Prendre de l'avance</button></div></div>`;

    // L'étagère : une petite alluwa par jour d'étude du programme
    const shelf = Array.from({ length: Math.min(N, 1600) }, (_, i) => {
      const d = plan.done[i];
      return `<i class="${d ? 'on' : i === washed && cur ? 'now' : ''}" title="${d ? `n° ${i + 1} · ${esc(H.piecesText(d.pieces))}` : `n° ${i + 1}`}"></i>`;
    }).join('');
    // Calendrier des 12 dernières semaines
    const on = new Set(plan.active || []), cal = [];
    const t0 = new Date(); t0.setDate(t0.getDate() - 83);
    for (let i = 0; i < 84; i++) { const d = new Date(t0); d.setDate(t0.getDate() + i); const k = H.dayKey(d), study = plan.days.includes(d.getDay());
      cal.push(`<i class="${on.has(k) ? 'on' : k < (plan.since || plan.start) || k > today ? 'out' : study && k < today ? 'miss' : study ? '' : 'rest'}" title="${fDate(k)}"></i>`); }
    const rec = H.recent(plan, 5);
    const revDone = new Set(plan.rev?.day === today ? plan.rev.n : []), revN = rec.filter(d => revDone.has(d.n)).length;
    const revS = new Set(plan.revS?.day === today ? plan.revS.s : []);

    el.className = 'wrap';
    el.innerHTML = `
    <div class="page-head"><div><h2>${vous('Mon programme', `Programme de ${esc(who.first_name)}`)}</h2><p class="mut">${esc(g.name)} · ${plan.days.length} jours par semaine · ${plan.free ? `à mon rythme (${H.fmtPages(plan.size)} par alluwa)` : `jusqu'au ${fDate(plan.target)}`}</p></div>
      <div class="row"><button class="btn ghost sm" id="hz-edit">Modifier</button></div></div>
    ${tabs}
    <div class="hz-stats">
      <div class="card"><span class="hz-l">Alluwas lavées</span><b>${washed}<small> / ${N}</small></b><div class="bar g"><i style="width:${Math.min(100, washed / Math.max(1, N) * 100)}%"></i></div></div>
      <div class="card"><span class="hz-l">Progression</span><b>${Math.floor(st.pct * 100)} %</b><span class="small mut">${H.fmtPages(st.doneW)} sur ${H.fmtPages(plan.total)}</span></div>
      <div class="card"><span class="hz-l">Série</span><b>🔥 ${st.streak}</b><span class="small mut">jour${st.streak > 1 ? 's' : ''} d'étude d'affilée</span></div>
      <div class="card"><span class="hz-l">${plan.free ? 'Fin estimée' : 'Fin prévue'}</span><b class="hz-date">${fDate(st.end || plan.target)}</b>${plan.free ? '<span class="chip ok">🌱 À mon rythme</span>' : gapChip}</div>
    </div>
    ${st.overdue && !st.finished ? `<p class="notice warn">La date choisie (${fDate(plan.target)}) est passée. Le programme continue au même rythme, sans alourdir l'alluwa. <button class="linklike" id="hz-edit3" type="button">Choisir une nouvelle date</button> ou <button class="linklike" id="hz-free" type="button">continuer à mon rythme</button>.</p>` : ''}
    ${st.capped && !st.finished ? `<p class="notice warn">Avec le retard, la date ne peut plus être tenue sans alluwas trop lourdes : elles restent au plus deux fois la taille prévue. <button class="linklike" id="hz-edit4" type="button">Repoussez la date</button> pour retrouver un rythme régulier.</p>` : ''}
    ${!st.finished && !st.capped && gap <= -1 && grow > 3 ? `<p class="notice warn">Pour tenir la date, chaque alluwa grandit un peu (+${grow} %). Si c'est trop, <button class="linklike" id="hz-edit2" type="button">repoussez la date</button>.</p>` : ''}
    ${plan.free && !st.finished && washed >= 5 && st.eta ? `<p class="notice">À votre rythme actuel, vous finirez vers le <b>${fDate(st.eta)}</b>. <button class="linklike" id="hz-fix" type="button">En faire votre objectif</button> pour suivre votre avance.</p>` : ''}
    ${st.eta && !st.finished && !plan.free ? `<p class="small mut" style="margin:-4px 0 12px">À votre rythme des 3 dernières semaines, vous finiriez le <b>${fDate(st.eta)}</b>.</p>` : ''}
    <div class="hz-hero">${board}${heroSide}</div>
    <div class="dash" style="margin-top:16px"><div>
      <div class="card"><div class="row between"><h3 style="margin:0">Mes alluwas</h3><span class="small mut">${washed} lavée${washed > 1 ? 's' : ''} sur ${N}</span></div>
        <div class="hz-shelf" aria-label="${washed} alluwas lavées sur ${N}">${shelf}</div>
        ${nextSurah ? `<p class="small mut" style="margin-top:10px">Prochaine étape : <b>${esc(surah(nextSurah.s).name)}</b> terminée ${nextSurah.n === 1 && cur ? 'avec l\'alluwa du jour' : `dans ${nextSurah.n} alluwa${nextSurah.n > 1 ? 's' : ''}`}.</p>` : ''}</div>
      <div class="card"><h3>Mes 12 dernières semaines</h3><div class="hz-cal">${cal.join('')}</div>
        <p class="small mut" style="margin-top:8px"><i class="hz-k on"></i> alluwa lavée <i class="hz-k miss"></i> jour d'étude manqué <i class="hz-k rest"></i> repos</p></div>
    </div><div class="stack">
      <div class="card"><h3>Révision proche ${revN ? `<span class="chip ok">${revN}/${rec.length} faite${revN > 1 ? 's' : ''}</span>` : ''}</h3><p class="small mut">Au daara, on relit chaque jour les dernières leçons. Récitez-les une fois, ici même.</p>
        ${rec.length ? rec.map(d => `<div class="row between hz-rev"><span>${revDone.has(d.n) ? '✓ ' : ''}n° ${d.n} · ${esc(H.piecesText(d.pieces))}</span><span class="row" style="gap:6px">${d.pieces.map(q => `<a class="btn ${revDone.has(d.n) ? 'ghost' : ''} sm" href="#/programme/revoir/${q.s}/${q.a}-${q.b}" aria-label="Réviser ${esc(H.pieceText(q))}">${d.pieces.length > 1 ? esc(surah(q.s).name) : 'Réciter'}</a>`).join('')}</span></div>`).join('') : '<p class="small mut">Vos alluwas lavées apparaîtront ici.</p>'}</div>
      <div class="card"><h3>Révision des sourates</h3>
        ${due.length ? `<p class="small mut">${due.length} sourate${due.length > 1 ? 's' : ''} à réviser aujourd'hui, pour ne pas les oublier. Une bonne récitation repousse la prochaine révision.</p>${due.slice(0, 6).map(s => `<div class="row between hz-rev"><span>${revS.has(s) ? '✓ ' : ''}${esc(surah(s).name)}</span><a class="btn ghost sm" href="#/programme/revoir/${s}/1-${surah(s).ayahs}">Réciter</a></div>`).join('')}`
          : '<p class="small mut">Rien à réviser aujourd\'hui. Chaque sourate terminée revient ici à intervalles de plus en plus longs.</p>'}</div>
      <div id="hz-ear"></div>
      <div class="card"><h3>Le rythme</h3><p><span class="chip ${pc.level[1]}">${pc.level[0]}</span></p><p class="small mut">${H.fmtPages(Math.max(st.daily, H.MIN_LETTERS))} par alluwa · ≈ ${pc.minutes} min par jour d'étude. ${esc(pc.level[2])}</p></div>
    </div></div>`;

    earCard($('#hz-ear', el));

    el.onclick = async e => {
      const k = e.target.closest('[data-kid]'); if (k) { ctx.state.childId = k.dataset.kid; return ctx.go('programme'); }
      if (e.target.closest('#hz-wash')) return doWash(false);
      if (e.target.closest('#hz-self')) {
        if (!await confirmBox('Laver l\'alluwa', vous('Vous confirmez avoir récité toute l\'alluwa sans erreur, à votre maître ou à un proche ?', `${who.first_name} a-t-il récité toute l'alluwa sans erreur ?`), 'Oui, laver l\'alluwa')) return;
        return doWash(true);
      }
      if (e.target.closest('#hz-more')) { const s2 = H.status(plan); if (s2.finished) return; const c = H.cut(s2.seq, plan.p, Math.max(s2.daily, s2.baseDaily)); plan.cur = { ...c, day: today, scores: {} }; await save(); return ctx.go('programme'); }
      if (e.target.closest('#hz-new')) return ctx.go('programme/nouveau');
      if (e.target.closest('#hz-free')) { plan.free = true; plan.size = Math.max(st.baseDaily, H.MIN_LETTERS); plan.target = null; await save(); toast('Le programme continue à votre rythme.', 'good'); return ctx.go('programme'); }
      if (e.target.closest('#hz-fix')) { plan.target = st.eta; plan.free = false; plan.size = null; await save(); toast('Objectif fixé : vous suivrez maintenant votre avance.', 'good'); return ctx.go('programme'); }
      if (e.target.closest('#hz-edit, #hz-edit2, #hz-edit3, #hz-edit4')) return edit();
    };

    async function doWash(self) {
      const board = $('#hz-board', el);
      board?.classList.add('washing');
      const finished = H.wash(plan, plan.cur, scores, self);
      await save();
      for (const s of finished) { try { await api.setMemo(who.id, s, schedule(memo[s] || {}, 5)); } catch (e) { /* */ } }
      setTimeout(() => {
        confetti();
        toast(finished.length ? `Alluwa lavée ! ${finished.map(s => surah(s).name).join(', ')} : sourate terminée, elle part en révision.` : 'Alluwa lavée ! MashaAllah.', 'good');
        ctx.go('programme');
      }, 1300);
    }
    async function edit() {
      const r = await modal({
        title: 'Modifier le programme',
        body: `<label class="f">Taille de l'alluwa <span class="mut small">(à mon rythme)</span></label><div class="chips" id="ed-z">${H.SIZES.map(([v, l]) => `<button type="button" class="chip ${plan.free && Math.abs(plan.size - v * H.LETTERS_PER_PAGE) < 1 ? 'on' : ''}" data-z="${v}">${l}</button>`).join('')}</div>
          <label class="f" for="ed-t">Ou une date de fin</label><input type="date" id="ed-t" value="${plan.target || ''}" min="${today}">
          <label class="f">Jours d'étude</label><div class="chips" id="ed-d">${H.WEEKDAYS.map(([d, l]) => `<button type="button" class="chip ${plan.days.includes(d) ? 'on' : ''}" data-d="${d}">${l}</button>`).join('')}</div>
          <p class="small mut" style="margin-top:10px">Ce qui est déjà appris est gardé : seules les prochaines alluwas sont recalculées.</p>
          <p style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost sm" type="button" id="ed-g">Changer d'objectif</button><button class="btn danger sm" type="button" id="ed-x">Arrêter le programme</button></p>
          <p class="small mut">En changeant d'objectif, vous gardez vos alluwas lavées, votre série et ce que vous avez appris.</p>`,
        onMount: (ov, close) => {
          ov.querySelector('#ed-d').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) b.classList.toggle('on'); });
          ov.querySelector('#ed-z').addEventListener('click', e => { const b = e.target.closest('[data-z]'); if (!b) return; ov.querySelectorAll('#ed-z .chip').forEach(x => x.classList.toggle('on', x === b)); ov.querySelector('#ed-t').value = ''; });
          ov.querySelector('#ed-t').addEventListener('input', () => ov.querySelectorAll('#ed-z .chip').forEach(x => x.classList.remove('on')));
          ov.querySelector('#ed-g').addEventListener('click', () => { close(null); ctx.go('programme/nouveau'); });
          ov.querySelector('#ed-x').addEventListener('click', async () => {
            close(null);
            if (!await confirmBox('Arrêter le programme', 'Les sourates terminées restent mémorisées et continuent de revenir en révision. Le programme est gardé : vous pourrez le reprendre là où vous l\'avez laissé.', 'Arrêter', true)) return;
            keepBackup(plan); plan = null; await api.saveHifz(who.id, null); ctx.go('programme');
          });
        },
        actions: [{ label: 'Annuler', value: null, ghost: true }, { label: 'Enregistrer', value: ov => ({ t: ov.querySelector('#ed-t').value, z: +(ov.querySelector('#ed-z .on')?.dataset.z || 0), d: [...ov.querySelectorAll('#ed-d .on')].map(b => +b.dataset.d) }) }]
      });
      if (!r || !plan) return;
      if (!r.d.length) return toast('Gardez au moins un jour d\'étude.', 'bad');
      if (r.t && r.t > today) { plan.target = r.t; plan.free = false; plan.size = null; }
      else if (r.z) { plan.free = true; plan.size = r.z * H.LETTERS_PER_PAGE; plan.target = null; }
      plan.days = r.d;
      if (plan.cur && !Object.keys(plan.cur.scores || {}).length && plan.cur.day === today) plan.cur = null;   // l'alluwa du jour est réécrite au nouveau rythme
      await save(); toast('Programme mis à jour.', 'good'); ctx.go('programme');
    }
  }
}

/** Réciter a besoin d'un outil d'écoute (25 ou 68 Mo) : on propose de le télécharger tout de suite, en Wi-Fi,
 *  plutôt qu'au milieu de la première alluwa. Jamais de gros téléchargement sans accord. */
async function earCard(box) {
  if (!box) return;
  const R = await import('./recite.js').catch(() => null);
  if (!R || await R.listeningReady()) return;
  const cell = navigator.connection?.type === 'cellular';
  box.innerHTML = `<div class="card hz-ear"><h3>📥 Préparer la récitation</h3>
    <p class="small mut">Pour vous écouter réciter, le téléphone a besoin d'un outil d'écoute, téléchargé une seule fois. Faites-le maintenant${cell ? ', de préférence en Wi-Fi' : ''} : la première alluwa ne sera pas interrompue.</p>
    <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn sm" data-ear="full">🎯 Écoute précise · 68 Mo</button><button class="btn ghost sm" data-ear="lite">⚡ Légère · 25 Mo</button></div>
    <div class="bar g" hidden style="margin-top:10px"><i style="width:0"></i></div><p class="small mut hz-ear-s" hidden></p></div>`;
  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-ear]'); if (!b) return;
    box.querySelectorAll('[data-ear]').forEach(x => (x.disabled = true));
    const bar = box.querySelector('.bar'), st = box.querySelector('.hz-ear-s'); bar.hidden = false; st.hidden = false; st.textContent = 'Téléchargement…';
    try {
      await R.prepareListening(b.dataset.ear, p => { const f = Math.round((p?.fraction || 0) * 100); bar.firstElementChild.style.width = f + '%'; st.textContent = `Téléchargement : ${f} %`; });
      box.innerHTML = '<p class="notice">✓ L\'écoute est prête : vous pouvez réciter, même hors connexion.</p>';
    } catch (x) { st.textContent = 'Le téléchargement n\'a pas abouti. Réessayez avec une meilleure connexion.'; box.querySelectorAll('[data-ear]').forEach(y => (y.disabled = false)); }
  });
}

/** Carte « Ma planche du jour » pour l'accueil et le parcours : tout ramène au programme. */
export async function todayCard(api, kid, adult = true) {
  let plan = null; try { plan = await api.hifzPlan(kid.id); } catch (e) { /* */ }
  if (!plan) return null;
  const st = H.status(plan), today = H.dayKey(), cur = plan.cur || (st.isStudy && !st.doneToday && !st.finished ? st.cur : null);
  const state = st.finished ? '🏆 Objectif atteint' : cur ? `Alluwa n° ${plan.done.length + 1} : <b>${esc(H.piecesText(cur.pieces))}</b>` : st.doneToday ? '✨ Alluwa du jour lavée' : '🌙 Jour de repos';
  return `<a class="card hz-today" href="#/programme">
    <div class="hz-today-ic" aria-hidden="true"></div>
    <div><span class="hz-l">${adult ? 'Ma planche du jour' : `La planche de ${esc(kid.first_name)}`}</span><p style="margin:2px 0 6px">${state}</p>
      <div class="bar g"><i style="width:${Math.round(st.pct * 100)}%"></i></div>
      <span class="small mut">${Math.floor(st.pct * 100)} % de ${esc(H.hgoal(plan.goal).name)} · 🔥 ${st.streak} · ${plan.done.length} alluwa${plan.done.length > 1 ? 's' : ''} lavée${plan.done.length > 1 ? 's' : ''}</span></div>
    <span aria-hidden="true">›</span></a>`;
}
