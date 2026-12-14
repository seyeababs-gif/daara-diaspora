// Tableau de bord des élèves adultes : parcours, prochain cours, révisions, exercices.
import { LOCALE } from '../lib/i18n.js';
import { $, esc, toast, modal, confirmBox, avatar, empty } from '../lib/dom.js';
import { fDay, fTime, fLong, relative, DAKAR, DAY } from '../lib/time.js';
import { surah, JUZ_AMMA, TOTAL_AYAHS, KIDS_PATH } from '../data/surahs.js';
import { schedule, isDue, GRADES } from '../lib/srs.js';
import { GOALS } from '../config.js';
import { eur } from '../lib/offers.js';
import { reviewDialog } from '../lib/reviews.js';
import { setPath, goalList, wireGoalList, pathStrip } from '../lib/path.js';
import { dueCount, practicable } from './practice.js';
import { COURSES, nextLesson, isPassed } from '../data/lessons.js';
import { AKH_CHAPTERS, akhId, nextAkh } from '../data/akhdari.js';
import { today, todayHTML, maybeTour } from '../lib/help.js';

const ADULT_TOOLS = {
  memoriser: ['Mémorisation guidée', 'Écouter, lire, réciter de mémoire puis enchaîner, verset par verset.'],
  ecoute: ['Écouter et répéter', 'Le récitateur lit chaque verset plusieurs fois, vous répétez.'],
  ordre: ['Ordre des versets', 'Retrouvez l\'ordre de versets mélangés.'],
  suivant: ['Enchaîner les versets', 'Trouvez le verset qui suit : idéal pour la récitation de mémoire.'],
  enregistre: ['S\'enregistrer', 'Récitez et envoyez l\'audio à votre enseignant pour une correction.']
};

export const ESSENTIALS = [1, 18, 36, 55, 56, 67, 32, 103, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114];

/** Avancement du parcours choisi : { pct, label, next: [sourates suggérées] } */
export function pathProgress(goal, memo, evals, sessionsDone, lessons = {}) {
  const mem = n => memo[n]?.state === 'memorized';
  const listPath = list => { const d = list.filter(mem).length; return { pct: d / list.length, label: `${d} sourates sur ${list.length}`, next: list.filter(n => !mem(n)).slice(0, 3) }; };
  if (goal === 'akhdari') { const n = AKH_CHAPTERS.filter(c => lessons[akhId(c.n)]?.passed).length, nx = nextAkh(lessons); return { pct: n / AKH_CHAPTERS.length, label: `${n} chapitres étudiés sur ${AKH_CHAPTERS.length}`, next: [], akh: nx }; }
  if (goal === 'amma') return listPath([...JUZ_AMMA].reverse());
  if (goal === 'essentielles') return listPath(ESSENTIALS);
  if (goal === 'ijaza') {
    const a = Object.values(memo).filter(m => m.state === 'memorized').reduce((s, m) => s + surah(m.surah).ayahs, 0);
    return { pct: a / TOTAL_AYAHS, label: `${a} versets mémorisés sur ${TOTAL_AYAHS}`, next: KIDS_PATH.filter(n => !mem(n)).slice(0, 3) };
  }
  const list = COURSES[goal]?.lessons || COURSES.lecture.lessons, n = list.filter(l => isPassed(l.id, lessons)).length;
  if (goal === 'tajwid') {
    const ok = evals.filter(e => e.grade === 'ok').length;
    return { pct: n / list.length, label: `${n} leçons sur ${list.length}` + (evals.length ? ` · ${ok}/${evals.length} versets maîtrisés en classe` : ''), next: [], lesson: nextLesson('tajwid', lessons) };
  }
  return { pct: n / list.length, label: `${n} leçons sur ${list.length} · ${sessionsDone} cours avec l'enseignant`, next: [], lesson: nextLesson('lecture', lessons) };
}

export default async function student(el, ctx) {
  const api = ctx.api, tz = ctx.tz, now = Date.now();
  const [me] = await ctx.children();
  if (!me) { el.innerHTML = `<div class="card">${empty('Profil introuvable', 'Contactez l\'équipe pour finaliser votre compte.')}</div>`; return; }
  ctx.state.childId = me.id;
  const [bookings, reports, memo, evals, lessons, targets] = await Promise.all([api.bookings(), api.reports(me.id), api.memorization(me.id), api.evaluations(me.id), api.lessons(me.id), api.reviewTargets().catch(() => [])]);
  // Invitation à donner son avis après un cours terminé (une seule à la fois, celle du cours le plus récent).
  const ask = targets.filter(x => !x.review).sort((a, b) => b.last_at - a.last_at)[0];
  const mine = bookings.filter(b => b.child_id === me.id);
  const upcoming = mine.filter(b => b.status === 'booked' && b.starts_at + b.duration_min * 6e4 > now);
  const next = upcoming[0];
  const done = mine.filter(b => b.status === 'done');
  const mem = Object.values(memo).filter(m => m.state === 'memorized');
  const due = mem.filter(m => isDue(m, now)).sort((a, b) => (a.due_at || 0) - (b.due_at || 0));
  const learning = Object.values(memo).find(m => m.state === 'learning')?.surah;
  const goal = GOALS.find(g => g.id === me.goal) || GOALS[0];
  setPath(goal.id);
  const path = pathProgress(goal.id, memo, evals, done.length, lessons);
  const current = learning || path.next[0] || 1;
  // L'étape suivante, une seule : c'est le bouton principal de l'apprentissage en autonomie.
  const step = path.lesson ? { href: `#/lecon/${path.lesson.id}`, label: `Leçon : ${path.lesson.title}` }
    : path.akh ? { href: `#/akhdari/${path.akh.n}`, label: `Chapitre : ${path.akh.title}` }
    : { href: `#/jeu/memoriser/${current}`, label: `Mémoriser ${surah(current).name}` };
  const report = reports[0];
  const due2 = dueCount(me.id);

  // Accueil épuré : une salutation, le parcours sur une ligne, puis deux cartes avec UNE action principale chacune.
  // Le détail (autres cours réservés, annulation, dernier retour) est replié dans « Mes cours ».
  const nCours = upcoming.length + (report ? 1 : 0);
  el.innerHTML = `
  <div class="home-head"><h2>Salam ${esc(ctx.me.full_name.split(' ')[0])}</h2>
    <button class="path-chip" id="goal" type="button" style="--gc:${goal.color}" aria-label="Changer de parcours"><span class="small mut">Mon parcours</span><b>${esc(goal.short || goal.name)}</b><span class="path-chg">Changer</span></button></div>
  <div class="choose">
    <section class="card choice main">
      <span class="choice-k">Avec un enseignant · recommandé</span>
      ${next ? `<div class="next-row"><div class="next-date"><b>${new Date(next.starts_at).toLocaleDateString(LOCALE, { day: 'numeric', timeZone: tz })}</b><small>${esc(new Date(next.starts_at).toLocaleDateString(LOCALE, { month: 'short', timeZone: tz }))}</small></div>
          <div><b>Prochain cours · ${esc(fTime(next.starts_at, tz))}</b><div class="small mut">${esc(next.teacher_name)} · ${esc(relative(next.starts_at))}</div></div></div>
        <a class="btn block" href="#/classe/${next.id}" style="margin-top:12px">Entrer en classe</a>`
      : `<h3>Apprendre avec un enseignant</h3><p class="mut small">Un enseignant vous fait lire et vous corrige, en direct, ici.</p>
        <a class="btn block" href="#/enseignants" style="margin-top:12px">Choisir un enseignant</a>`}
      ${nCours ? `<details class="home-more"><summary>Mes cours${upcoming.length ? ` (${upcoming.length})` : ''}${report ? ' · dernier retour' : ''}</summary>
        ${upcoming.length ? `<div class="list" style="margin-top:8px">${upcoming.map(b => `<div class="row between"><div><b class="small">${esc(fDay(b.starts_at, tz))} · ${esc(fTime(b.starts_at, tz))}</b><div class="small mut">${esc(b.teacher_name)}${b.subject === 'akhdari' ? ' · Al-Akhdari' : ''}${b.is_group ? ' · en groupe' : ''}${b.is_free ? ' · gratuit' : b.price_eur ? ' · ' + eur(b.price_eur) : ''}</div></div>
          <span class="row" style="gap:6px;flex-wrap:nowrap"><a class="btn sm" href="#/classe/${b.id}">Entrer</a><button class="btn ghost sm" data-cancel="${b.id}" ${b.starts_at - now < DAY ? 'disabled title="Annulation possible jusqu\'à 24 h avant"' : ''}>Annuler</button></span></div>`).join('')}</div>` : ''}
        ${report ? `<div class="report" style="margin-top:12px">${avatar(report.teacher_name, '#0e4d3c', 30)}<div><b class="small">Retour de ${esc(report.teacher_name)}</b><p class="small" style="margin:2px 0 0">${esc(report.body)}</p>${report.homework ? `<div class="hw small"><b>À préparer :</b> ${esc(report.homework)}</div>` : ''}</div></div>` : ''}
        <a class="small" href="#/enseignants" style="display:inline-block;margin-top:10px">Réserver un autre cours →</a>
      </details>` : ''}
    </section>
    <section class="card choice">
      <span class="choice-k">Seul, à mon rythme</span>
      <div class="row between" style="align-items:baseline;gap:8px"><b class="small">${esc(path.label)}</b><span class="small mut">${Math.round(path.pct * 100)} %</span></div>
      <div class="bar g" style="margin:6px 0 0"><i style="width:${Math.round(path.pct * 100)}%"></i></div>
      <a class="btn block" href="${step.href}" style="margin-top:12px">Continuer · ${esc(step.label)}</a>
      <div class="quick">
        ${practicable(lessons).length ? `<a class="quick-t" href="#/entrainement"><span>🎯</span>S'entraîner${due2 ? `<i class="drill-due">${due2}</i>` : ''}</a>` : ''}
        <a class="quick-t" href="#/ecoute/${current}"><span>🎧</span>Écouter</a>
        <a class="quick-t" href="#/reciter/${current}"><span>🎙️</span>Réciter</a>
        ${due.length ? `<button class="quick-t" id="rev" type="button"><span>🔁</span>Réviser<i class="drill-due">${due.length}</i></button>` : `<a class="quick-t" href="#/parcours"><span>🧭</span>Parcours</a>`}
      </div>
    </section>
  </div>
  ${ask ? `<section class="card rv-ask" style="margin-top:14px"><div class="row">${avatar(ask.teacher_name, ask.teacher_color, 40)}<div><b>Comment s'est passé votre cours avec ${esc(ask.teacher_name)} ?</b><div class="small mut">Votre avis aide les autres élèves à choisir.</div></div></div>
    <div class="star-pick" style="--s:34px">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-ask="${i}" aria-label="${i} sur 5">★</button>`).join('')}</div></section>` : ''}
  <div id="revbox"></div>`;

  const showRev = () => {
    $('#revbox', el).innerHTML = `<div class="card" style="margin-top:16px"><h3>Révisions du jour</h3>
      <p class="small mut">Récitez la sourate de mémoire, puis dites comment ça s'est passé : la prochaine révision est calculée pour vous.</p>
      <div class="list">${due.slice(0, 8).map(m => `<div><div class="row between"><b>${esc(surah(m.surah).name)}</b><a class="small" href="#/ecoute/${m.surah}">Écouter</a></div>
        <div class="row" style="margin-top:6px">${GRADES.map(g => `<button class="btn sm ${g.cls === 'good' ? '' : g.cls === 'mid' ? 'acc' : 'danger'}" data-rev="${m.surah}" data-q="${g.q}" title="${esc(g.hint)}">${esc(g.label)}</button>`).join('')}</div></div>`).join('')}</div></div>`;
    $('#revbox', el).scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  el.addEventListener('click', async e => {
    if (e.target.closest('#rev')) return showRev();
    const st = e.target.closest('[data-ask]');
    if (st && ask) {
      const v = await reviewDialog({ teacherName: ask.teacher_name, author: await api.myAuthorName(ask.child_id), start: +st.dataset.ask });
      if (!v) return;
      try { await api.saveReview({ teacher_id: ask.teacher_id, child_id: ask.child_id, ...v }); toast('Merci pour votre avis !', 'good'); return ctx.go('eleve'); } catch (x) { return toast(x.message, 'bad'); }
    }
    const pick = e.target.closest('[data-goal]');
    if (pick) { await api.updateChild(me.id, { goal: pick.dataset.goal }); toast(`Parcours : ${GOALS.find(g => g.id === pick.dataset.goal).name}`, 'good'); return ctx.go('eleve'); }
    if (e.target.closest('#goal')) {
      const g = await modal({
        title: 'Choisir mon parcours',
        body: `<div id="gl">${goalList(goal.id)}</div>`,
        onMount: ov => wireGoalList(ov.querySelector('#gl')),
        actions: [{ label: 'Annuler', value: null, ghost: true }, { label: 'Valider', value: ov => ov.querySelector('[name=g]:checked')?.value }]
      });
      if (g && g !== goal.id) { await api.updateChild(me.id, { goal: g }); toast(`Parcours : ${GOALS.find(x => x.id === g).name}`, 'good'); ctx.go('eleve'); }
      return;
    }
    const r = e.target.closest('[data-rev]');
    if (r) {
      const n = +r.dataset.rev, q = +r.dataset.q, nx = schedule(memo[n], q);
      await api.setMemo(me.id, n, nx); await api.bump(me.id, { reviews: 1, stars: q === 5 ? 3 : 1 });
      toast(q < 3 ? `${surah(n).name} repasse en apprentissage.` : `Prochaine révision dans ${nx.interval_days} jour${nx.interval_days > 1 ? 's' : ''}.`, q < 3 ? '' : 'good');
      return ctx.go('eleve');
    }
    const c = e.target.closest('[data-cancel]');
    if (c && !c.disabled) { const bk = upcoming.find(x => x.id === c.dataset.cancel); if (await confirmBox('Annuler ce cours ?', bk && !bk.is_free ? `L'enseignant sera prévenu, le créneau libéré et vos ${eur(bk.price_eur)} remboursés.` : "L'enseignant sera prévenu et le créneau libéré.", 'Annuler le cours', true)) { try { await api.cancelBooking(c.dataset.cancel); toast(bk && !bk.is_free ? 'Cours annulé et remboursé.' : 'Cours annulé.'); ctx.go('eleve'); } catch (x) { toast(x.message, 'bad'); } } }
  });
}
