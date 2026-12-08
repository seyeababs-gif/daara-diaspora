// Carte de mémorisation et révisions espacées (pour les parents et les enseignants).
import { $, esc, toast, modal, avatar, empty, confetti } from '../lib/dom.js';
import { fDay } from '../lib/time.js';
import { SURAHS, surah, GROUPS, JUZ_AMMA, TOTAL_AYAHS } from '../data/surahs.js';
import { schedule, isDue, GRADES } from '../lib/srs.js';
import { COURSES } from '../data/lessons.js';

export default async function progress(el, ctx) {
  const api = ctx.api, tz = ctx.tz;
  const kids = ctx.me.role === 'teacher' ? await api.students() : await ctx.children();
  if (!kids.length) { el.innerHTML = `<div class="card" style="margin-top:20px">${empty('Aucun élève', ctx.me.role === 'teacher' ? 'Vos élèves apparaîtront ici après leur première réservation.' : 'Ajoutez d\'abord un enfant depuis le tableau de bord.')}</div>`; return; }
  const kid = kids.find(k => k.id === ctx.state.childId) || kids[0];
  ctx.state.childId = kid.id;
  let memo = await api.memorization(kid.id);
  const evals = await api.evaluations(kid.id);
  const lessons = await api.lessons(kid.id);
  let showRest = false;

  const draw = () => {
    const items = Object.values(memo), now = Date.now();
    const mem = items.filter(m => m.state === 'memorized');
    const ammaDone = JUZ_AMMA.filter(n => memo[n]?.state === 'memorized').length;
    const ayahsDone = mem.reduce((s, m) => s + surah(m.surah).ayahs, 0);
    const pct = Math.round(ammaDone / JUZ_AMMA.length * 100);
    const due = mem.filter(m => isDue(m, now)).sort((a, b) => (a.due_at || 0) - (b.due_at || 0));
    const C = 2 * Math.PI * 84;
    const tile = n => { const m = memo[n], s = surah(n); return `<button class="tile ${m?.state || ''} ${m && isDue(m, now) ? 'due' : ''}" data-s="${n}" aria-label="${esc(s.name)}"><span class="n">${n}</span><span class="ar">${s.ar}</span>${esc(s.name)}</button>`; };

    el.innerHTML = `
    <div class="page-head"><div><h2>${ctx.me.role === 'student' ? 'Ma progression' : 'Progression de ' + esc(kid.first_name)}</h2><p class="mut">${mem.length} sourates mémorisées · ${ayahsDone} versets sur ${TOTAL_AYAHS}</p></div>
      ${kids.length > 1 ? `<div class="kids-tabs" style="margin:0">${kids.map(k => `<button class="kid-tab ${k.id === kid.id ? 'on' : ''}" data-kid="${k.id}">${avatar(k.first_name, k.avatar_color, 36)}${esc(k.first_name)}</button>`).join('')}</div>` : ''}</div>
    <div class="prog">
      <div class="stack">
        <div class="card">
          <div class="ring"><svg width="210" height="210" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="84" fill="none" stroke="var(--sand)" stroke-width="18"/><circle cx="100" cy="100" r="84" fill="none" stroke="var(--acc)" stroke-width="18" stroke-linecap="round" transform="rotate(-90 100 100)" stroke-dasharray="${C * pct / 100} ${C}"/></svg>
            <div class="c"><b>${pct}%</b><span class="small mut">du Juz Amma</span></div></div>
          <p class="small mut" style="text-align:center;margin:8px 0 0">${ammaDone} sourates sur 37</p>
        </div>
        <div class="card"><h3>Leçons intégrées</h3>${Object.entries(COURSES).map(([id, c]) => { const n = c.lessons.filter(l => lessons[l.id]?.passed).length; return `<div style="margin-top:10px"><div class="row between small"><span>${esc(c.name)}</span><b>${n}/${c.lessons.length}</b></div><div class="bar g" style="margin-top:4px"><i style="width:${n / c.lessons.length * 100}%"></i></div></div>`; }).join('')}
          ${ctx.me.role !== 'teacher' ? '<a class="btn soft block" href="#/parcours" style="margin-top:14px">Ouvrir le parcours</a>' : '<p class="small mut" style="margin-top:10px">Réussies en autonomie par l\'élève entre les cours.</p>'}</div>
        <div class="card">
          <h3>Révisions du jour <button class="term" data-term="Muraja" aria-label="Explication">?</button> ${due.length ? `<span class="chip bad">${due.length}</span>` : ''}</h3>
          <p class="small mut">Faites réciter la sourate de mémoire, puis indiquez comment ça s'est passé. La prochaine révision est programmée automatiquement.</p>
          <div class="list">${due.length ? due.slice(0, 8).map(m => `<div><div class="row between"><b>${esc(surah(m.surah).name)}</b><span class="small mut">${m.last_reviewed_at ? 'revue ' + esc(fDay(m.last_reviewed_at, tz)) : ''}</span></div>
            <div class="row" style="margin-top:6px">${GRADES.map(g => `<button class="btn sm ${g.cls === 'good' ? '' : g.cls === 'mid' ? 'acc' : 'danger'}" data-rev="${m.surah}" data-q="${g.q}" title="${esc(g.hint)}">${esc(g.label)}</button>`).join('')}</div></div>`).join('') : '<p class="mut">Tout est à jour. Bravo !</p>'}</div>
        </div>
      </div>
      <div class="card">
        <div class="legend" style="margin-bottom:12px"><span><i style="background:var(--gd)"></i>Mémorisée</span><span><i style="background:var(--acc)"></i>En apprentissage</span><span><i style="box-shadow:inset 0 0 0 2px var(--red)"></i>À réviser</span><span><i style="border:1px solid var(--line)"></i>Pas commencée</span></div>
        ${GROUPS.filter(g => g.id !== 'rest' || showRest).map(g => `<h3 style="margin:16px 0 8px">${esc(g.label)}</h3><div class="tiles">${g.list.map(tile).join('')}</div>`).join('')}
        ${showRest ? '' : '<button class="btn ghost block" id="more" style="margin-top:16px">Afficher le reste du Coran (sourates 2 à 66)</button>'}
        <p class="small mut" style="margin-top:12px">Touchez une sourate pour voir le détail verset par verset et changer son état.</p>
      </div>
    </div>`;
  };
  draw();

  el.addEventListener('click', async e => {
    const k = e.target.closest('[data-kid]'); if (k) { ctx.state.childId = k.dataset.kid; return ctx.go('progression'); }
    if (e.target.closest('#more')) { showRest = true; return draw(); }
    const r = e.target.closest('[data-rev]');
    if (r) {
      const n = +r.dataset.rev, q = +r.dataset.q, next = schedule(memo[n], q);
      await api.setMemo(kid.id, n, next); memo[n] = next;
      await api.bump(kid.id, { reviews: 1, stars: q === 5 ? 3 : 1 });
      toast(q < 3 ? `${surah(n).name} repasse en apprentissage.` : `Prochaine révision dans ${next.interval_days} jour${next.interval_days > 1 ? 's' : ''}.`, q < 3 ? '' : 'good');
      return draw();
    }
    const t = e.target.closest('[data-s]');
    if (t) {
      const n = +t.dataset.s, s = surah(n), m = memo[n], ev = evals.filter(x => x.surah === n);
      const g = Object.fromEntries(ev.map(x => [x.ayah, x.grade]));
      const v = await modal({
        title: `${s.num}. ${s.name} · ${s.ar}`,
        body: `<p class="mut small">${s.ayahs} versets${m?.due_at && m.state === 'memorized' ? ` · prochaine révision ${esc(fDay(m.due_at, tz))}` : ''}</p>
          ${ev.length ? `<div class="small mut" style="margin-bottom:6px">Évaluations de l'enseignant, verset par verset</div><div class="heat">${Array.from({ length: s.ayahs }, (_, i) => `<i class="${g[i + 1] === 'ok' ? 'l3' : g[i + 1] === 'review' ? 'l2' : g[i + 1] === 'tajwid' ? 'l1' : ''}" title="Verset ${i + 1}"></i>`).join('')}</div>
            <p class="small mut" style="margin-top:6px">${ev.filter(x => x.grade === 'ok').length} maîtrisés · ${ev.filter(x => x.grade === 'review').length} à revoir · ${ev.filter(x => x.grade === 'tajwid').length} erreurs de tajwid</p>` : '<p class="small mut">Pas encore évaluée en classe.</p>'}
          <label class="f">État</label>
          <div class="seg" id="st">${[['', 'Pas commencée'], ['learning', 'En apprentissage'], ['memorized', 'Mémorisée']].map(([k, l]) => `<button type="button" data-v="${k}" class="${(m?.state || '') === k ? 'on' : ''}">${l}</button>`).join('')}</div>`,
        actions: [{ label: 'Fermer', value: null, ghost: true }, { label: 'Enregistrer', value: ov => ov.querySelector('#st .on')?.dataset.v ?? null }],
        onMount: ov => ov.querySelector('#st').addEventListener('click', e2 => { const b = e2.target.closest('[data-v]'); if (!b) return; ov.querySelectorAll('#st button').forEach(x => x.classList.toggle('on', x === b)); })
      });
      if (v === null || v === (m?.state || '')) return;
      let next = null;
      if (v === 'learning') next = { ...(m || {}), state: 'learning' };
      if (v === 'memorized') { next = schedule({ ...(m || {}), reps: 0 }, 5); confetti(); await api.bump(kid.id, { stars: 10 }); }
      await api.setMemo(kid.id, n, next);
      if (next) memo[n] = next; else delete memo[n];
      toast('Progression mise à jour.', 'good');
      draw();
    }
  });
}
