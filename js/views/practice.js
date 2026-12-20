// « S'entraîner » : 5 minutes qui mélangent les leçons déjà réussies (lecture et tajwid).
// Les questions ratées reviennent : le lendemain, puis à 3 jours, 7 jours, 21 jours (boîtes de Leitner).
import { $, esc, confetti } from '../lib/dom.js';
import { ALL_LESSONS } from '../data/lessons.js';
import { shuffle, wordPlayer, writtenQs, listenQs, oralQs, showQuestion } from '../lib/drill.js';

const DAY = 864e5, GAPS = [1, 3, 7, 21], SIZE = 10;
const KEY = id => 'daara.drill.' + id;
const load = id => { try { return JSON.parse(localStorage.getItem(KEY(id)) || '{}'); } catch (e) { return {}; } };
const save = (id, m) => { try { localStorage.setItem(KEY(id), JSON.stringify(m)); } catch (e) { /* stockage plein ou bloqué */ } };
const keyOf = it => [it.lid, it.oral ? 'o:' + it.oral.ar : (it.listen ? 'l:' : 'w:') + it.answer, (it.prompt || '').replace(/<[^>]+>/g, '')].join('|');

/** Nombre de notions à revoir aujourd'hui (pour le bouton de l'accueil). */
export function dueCount(childId, now = Date.now()) { return Object.values(load(childId)).filter(x => x.due <= now).length; }
/** Leçons d'exercice réussies (les leçons « lire une sourate » n'ont pas de questions). */
export const practicable = done => ALL_LESSONS.filter(l => done[l.id]?.passed && !l.read);

function buildSession(lessons, mem, now) {
  // 1. Ce qui est à revoir aujourd'hui, les plus anciens d'abord (5 au plus).
  const due = Object.values(mem).filter(x => x.due <= now).sort((a, b) => a.due - b.due).slice(0, 5)
    .map(x => ({ ...x.q, lid: x.lid, options: x.q.options ? shuffle(x.q.options) : undefined, review: true }));
  // 2. Le reste : un mélange de leçons, en commençant par les moins bien réussies.
  const order = shuffle(lessons).sort((a, b) => (a.score ?? 100) - (b.score ?? 100));
  const fresh = [];
  let listens = 0, orals = 0;
  for (const L of order) {
    if (due.length + fresh.length >= SIZE) break;
    const pool = [];
    if (listens < 3) pool.push(...listenQs(L, 1));
    if (orals < 2) pool.push(...oralQs(L, 1));
    pool.push(...shuffle(writtenQs(L)).slice(0, 2));
    for (const it of shuffle(pool).slice(0, lessons.length <= 3 ? 4 : 2)) {
      if (due.length + fresh.length >= SIZE) break;
      if (it.listen) listens++; if (it.oral) orals++;
      fresh.push({ ...it, lid: L.id });
    }
  }
  return shuffle([...due, ...fresh]);
}

export default async function practice(el, ctx) {
  const api = ctx.api;
  const learners = await ctx.children();
  const who = learners.find(k => k.id === ctx.state.childId) || learners[0];
  if (!who) return ctx.go('eleve');
  const done = await api.lessons(who.id);
  const lessons = practicable(done).map(L => Object.assign(Object.create(L), { score: done[L.id].score }));
  const audio = new Audio(), play = wordPlayer(audio);

  el.innerHTML = `<div class="play">
    <div class="row between" style="margin-bottom:12px"><a class="btn ghost sm" href="#/eleve">← Accueil</a><span class="small mut">${lessons.length} leçon${lessons.length > 1 ? 's' : ''} à travailler</span></div>
    <div class="card" style="background:var(--gd);color:#fff;border:0"><span class="small" style="opacity:.8">5 minutes par jour</span><h2 style="margin:2px 0 6px">S'entraîner</h2>
      <p style="margin:0;opacity:.92">Des questions mélangées de vos leçons réussies : lire, écouter, reconnaître. Ce que vous ratez revient demain, puis de moins en moins souvent.</p></div>
    <div class="card lesson alluwa" id="stage" style="margin-top:12px"></div></div>`;
  const stage = $('#stage', el);

  if (!lessons.length) {
    stage.innerHTML = `<div style="text-align:center"><div class="glyph" style="font-size:52px">🎯</div><h3>Réussissez d'abord une leçon</h3>
      <p class="mut">L'entraînement mélange les leçons que vous avez déjà réussies. Commencez par la première leçon de votre parcours.</p>
      <a class="btn" href="#/parcours">Aller à mes leçons</a></div>`;
    return () => audio.pause();
  }

  let Q, q, good, skipped, missed, mem;
  const start = () => { mem = load(who.id); Q = buildSession(lessons, mem, Date.now()); q = 0; good = 0; skipped = 0; missed = 0; ask(); };
  const ask = () => {
    if (q >= Q.length) return result();
    const it = Q[q], L = ALL_LESSONS.find(x => x.id === it.lid);
    const head = `<div class="row between small mut"><span>${q + 1} / ${Q.length}${it.review ? ' · <b class="drill-rev">à revoir</b>' : ''}</span><span>${esc(L?.title || '')}</span></div>
      <div class="bar g" style="margin:6px 0 10px"><i style="width:${Math.round(q / Q.length * 100)}%"></i></div>`;
    showQuestion(stage, it, head, play, ok => {
      const k = keyOf(it), now = Date.now(), { review, lid, ...plain } = it;
      if (ok === null) skipped++;
      else if (ok) {
        good++;
        if (mem[k]) { const box = mem[k].box + 1; if (box >= GAPS.length) delete mem[k]; else mem[k] = { ...mem[k], box, due: now + GAPS[box] * DAY }; }
      } else { missed++; mem[k] = { q: plain, lid, box: 0, due: now + GAPS[0] * DAY }; }
      save(who.id, mem);
      q++; ask();
    });
  };
  const result = () => {
    const total = Math.max(1, Q.length - skipped), score = Math.round(good / total * 100);
    if (score >= 80) confetti();
    const later = Object.values(mem).length;
    stage.innerHTML = `<div style="text-align:center">
      <div class="score ${score >= 70 ? 'ok' : ''}">${score} %</div>
      <h2>${score === 100 ? 'Parfait !' : score >= 70 ? 'Bien joué !' : 'C\'est en s\'entraînant qu\'on progresse'}</h2>
      <p class="mut">${good} bonne${good > 1 ? 's' : ''} réponse${good > 1 ? 's' : ''} sur ${total}.
        ${missed ? `Les ${missed} question${missed > 1 ? 's' : ''} ratée${missed > 1 ? 's' : ''} reviendront demain.` : ''}
        ${later ? `${later} notion${later > 1 ? 's' : ''} en révision au total.` : 'Rien à revoir : tout est acquis pour l\'instant.'}</p>
      <div class="row" style="justify-content:center"><button class="btn" id="more">Encore une série</button><a class="btn ghost" href="#/eleve">Retour à l'accueil</a></div></div>`;
    $('#more', stage).onclick = start;
  };
  start();
  return () => audio.pause();
}
