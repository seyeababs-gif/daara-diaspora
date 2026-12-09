// Tableau de bord des élèves adultes : parcours, prochain cours, révisions, exercices.
import { $, esc, toast, modal, confirmBox, avatar, empty } from '../lib/dom.js';
import { fDay, fTime, fLong, relative, DAKAR, DAY } from '../lib/time.js';
import { surah, JUZ_AMMA, TOTAL_AYAHS, KIDS_PATH } from '../data/surahs.js';
import { schedule, isDue, GRADES } from '../lib/srs.js';
import { PLANS_ADULT, GOALS } from '../config.js';
import { GAMES } from './kids.js';
import { COURSES, nextLesson } from '../data/lessons.js';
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
  const list = COURSES[goal]?.lessons || COURSES.lecture.lessons, n = list.filter(l => lessons[l.id]?.passed).length;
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
  const [bookings, reports, memo, rw, sub, evals, lessons] = await Promise.all([api.bookings(), api.reports(me.id), api.memorization(me.id), api.rewards(me.id), api.subscription(), api.evaluations(me.id), api.lessons(me.id)]);
  const mine = bookings.filter(b => b.child_id === me.id);
  const upcoming = mine.filter(b => b.status === 'booked' && b.starts_at + b.duration_min * 6e4 > now);
  const next = upcoming[0];
  const done = mine.filter(b => b.status === 'done');
  const mem = Object.values(memo).filter(m => m.state === 'memorized');
  const due = mem.filter(m => isDue(m, now)).sort((a, b) => (a.due_at || 0) - (b.due_at || 0));
  const learning = Object.values(memo).find(m => m.state === 'learning')?.surah;
  const goal = GOALS.find(g => g.id === me.goal) || GOALS[0];
  const path = pathProgress(goal.id, memo, evals, done.length, lessons);
  const plan = PLANS_ADULT.find(p => p.id === sub?.plan) || PLANS_ADULT[1];
  const week = upcoming.filter(b => b.starts_at < now + 7 * DAY).length;
  const current = learning || path.next[0] || 1;

  el.innerHTML = `
  <div class="page-head"><div><h2>Salam ${esc(ctx.me.full_name.split(' ')[0])}</h2><p class="mut">${esc(fLong(now, tz))}</p></div>
    <a class="btn" href="#/enseignants">Réserver un cours</a></div>
  ${todayHTML(today({ learner: me, bookings, memo, lessons, tz, adult: true }))}
  <div class="dash">
    <div class="next-card">
      <svg class="deco" width="260" height="260" viewBox="0 0 38 38" aria-hidden="true"><rect x="7" y="3" width="24" height="32" rx="12" fill="#fff"/></svg>
      <span style="opacity:.85">Votre prochain cours</span>
      ${next ? `<div class="big">${esc(fDay(next.starts_at, tz))} · ${esc(fTime(next.starts_at, tz))}</div>
        <div style="opacity:.92">Avec ${esc(next.teacher_name)} · ${esc(fTime(next.starts_at, DAKAR))} à Dakar · ${esc(relative(next.starts_at))}</div>
        ${next.focus_surah ? `<div style="opacity:.92">Au programme : ${esc(surah(next.focus_surah).name)}</div>` : ''}
        <div class="row" style="margin-top:14px"><a class="btn acc" href="#/classe/${next.id}">Ouvrir la salle de classe</a><a class="btn ghost" href="#/jeu/ecoute/${next.focus_surah || current}">Préparer le cours</a></div>`
      : `<div class="big">Aucun cours prévu</div><div style="opacity:.9">Choisissez un créneau en soirée ou le week-end.</div><div class="row" style="margin-top:14px"><a class="btn acc" href="#/enseignants">Choisir un enseignant</a></div>`}
    </div>
    <div class="card">
      <div class="row between"><span class="small mut">Mon parcours</span><button class="btn ghost sm" id="goal">Changer</button></div>
      <h3 style="margin:6px 0 4px">${esc(goal.name)}</h3>
      <p class="small mut">${esc(goal.desc)}</p>
      <div class="bar g" style="margin:10px 0 6px"><i style="width:${Math.round(path.pct * 100)}%"></i></div>
      <div class="row between small"><span>${esc(path.label)}</span><b>${Math.round(path.pct * 100)} %</b></div>
      ${path.lesson ? `<a class="btn block" href="#/lecon/${path.lesson.id}" style="margin-top:14px">Leçon suivante : ${esc(path.lesson.title)}</a>` : ''}
      ${path.akh ? `<a class="btn block" href="#/akhdari/${path.akh.n}" style="margin-top:14px">Chapitre suivant : ${esc(path.akh.title)}</a>` : ''}
      ${path.next.length ? `<a class="btn block" href="#/jeu/memoriser/${path.next[0]}" style="margin-top:14px">Mémoriser ${esc(surah(path.next[0]).name)} avec le guide</a><div class="small mut" style="margin-top:12px">Ensuite</div><div class="chips" style="margin-top:6px">${path.next.slice(1).map(n => `<a class="chip line" href="#/jeu/memoriser/${n}" style="text-decoration:none;color:inherit">${esc(surah(n).name)}</a>`).join('')}</div>` : ''}
      <a class="small" href="#/parcours" style="display:inline-block;margin-top:10px">Voir tout mon parcours →</a>
    </div>
  </div>

  <div class="grid g4" style="margin-bottom:16px">
    <div class="card stat"><b>${mem.length}</b><span>sourates mémorisées</span></div>
    <div class="card stat"><b>${mem.reduce((s, m) => s + surah(m.surah).ayahs, 0)}</b><span>versets mémorisés</span></div>
    <div class="card stat"><b>${rw.streak || 0}</b><span>jours d'affilée</span></div>
    <div class="card stat"><b>${week}/${plan.perWeek}</b><span>cours cette semaine</span></div>
  </div>

  <div class="grid g2">
    <div class="card">
      <h3>Révisions du jour ${due.length ? `<span class="chip bad">${due.length}</span>` : ''}</h3>
      <p class="small mut">Récitez la sourate de mémoire, puis indiquez honnêtement comment ça s'est passé : la prochaine révision est calculée pour vous.</p>
      <div class="list">${due.length ? due.slice(0, 6).map(m => `<div><div class="row between"><b>${esc(surah(m.surah).name)}</b><a class="small" href="#/jeu/ecoute/${m.surah}">Écouter</a></div>
        <div class="row" style="margin-top:6px">${GRADES.map(g => `<button class="btn sm ${g.cls === 'good' ? '' : g.cls === 'mid' ? 'acc' : 'danger'}" data-rev="${m.surah}" data-q="${g.q}" title="${esc(g.hint)}">${esc(g.label)}</button>`).join('')}</div></div>`).join('') : (mem.length ? '<p class="mut">Tout est révisé. Bravo !</p>' : '<p class="mut">Les sourates que vous mémorisez reviendront ici au bon moment pour être révisées.</p>')}</div>
    </div>
    <div class="card">
      <h3>Retours de l'enseignant</h3>
      <div class="list">${reports.length ? reports.slice(0, 4).map(r => `<div class="report">${avatar(r.teacher_name, '#0e4d3c', 38)}<div><b>${esc(r.teacher_name)}</b> <span class="small mut">· ${esc(fDay(r.created_at, tz))}</span><p style="margin:4px 0 0">${esc(r.body)}</p>${r.homework ? `<div class="hw"><b>À préparer :</b> ${esc(r.homework)}</div>` : ''}</div></div>`).join('') : empty('Pas encore de retour', 'Ils apparaîtront ici après chaque cours.')}</div>
    </div>
  </div>

  <h3 style="margin:24px 0 10px">S'entraîner entre deux cours</h3>
  <div class="grid g4">${GAMES.map(g => { const t = ADULT_TOOLS[g.id]; return `<a class="card" href="#/jeu/${g.id}/${g.id === 'ordre' && due[0] ? due[0].surah : current}" style="text-decoration:none;color:inherit"><span style="display:block;height:5px;border-radius:5px;background:${g.color};margin-bottom:12px"></span><b>${esc(t[0])}</b><p class="small mut" style="margin:4px 0 0">${esc(t[1])}</p></a>`; }).join('')}</div>

  <div class="grid g2" style="margin-top:16px">
    <div class="card">
      <h3>Cours à venir</h3>
      <div class="list">${upcoming.length ? upcoming.map(b => `<div class="row between"><div><b>${esc(fDay(b.starts_at, tz))} · ${esc(fTime(b.starts_at, tz))}</b><div class="small mut">${esc(b.teacher_name)}${b.focus_surah ? ' · ' + esc(surah(b.focus_surah).name) : ''}${b.subject === 'akhdari' ? ' · <span class="chip ok">Al-Akhdari</span>' : ''}${b.is_free ? ' · <span class="chip warn">Gratuit</span>' : ''}</div></div>
        <div class="row"><a class="btn soft sm" href="#/classe/${b.id}">Salle</a><button class="btn ghost sm" data-cancel="${b.id}" ${b.starts_at - now < DAY ? 'disabled title="Annulation possible jusqu\'à 24 h avant"' : ''}>Annuler</button></div></div>`).join('') : '<p class="mut">Aucun cours réservé.</p>'}</div>
    </div>
    <div class="card">
      <h3>Besoin d'aide ?</h3>
      <p class="mut">Un mot inconnu (tajwid, hifz, ijaza…) ? Un souci avec la vidéo ? Tout est expliqué simplement.</p>
      <div class="row"><a class="btn soft" href="#/aide">Ouvrir l'aide</a><button class="btn ghost" data-term="">Les mots à connaître</button><a class="btn ghost" href="#/compte">Ma formule</a></div>
    </div>
  </div>`;

  maybeTour('student');
  el.addEventListener('click', async e => {
    if (e.target.closest('#goal')) {
      const g = await modal({
        title: 'Choisir mon parcours',
        body: `<div class="list">${GOALS.map(x => `<label class="row" style="align-items:flex-start;cursor:pointer"><input type="radio" name="g" value="${x.id}" ${x.id === goal.id ? 'checked' : ''} style="width:auto;min-height:0;margin-top:5px"><span><b>${esc(x.name)}</b><br><span class="small mut">${esc(x.desc)}</span></span></label>`).join('')}</div>`,
        actions: [{ label: 'Annuler', value: null, ghost: true }, { label: 'Valider', value: ov => ov.querySelector('[name=g]:checked')?.value }]
      });
      if (g && g !== goal.id) { await api.updateChild(me.id, { goal: g }); toast('Parcours mis à jour. Votre enseignant le verra.', 'good'); ctx.go('eleve'); }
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
    if (c && !c.disabled) { if (await confirmBox('Annuler ce cours ?', "L'enseignant sera prévenu et le créneau libéré.", 'Annuler le cours', true)) { await api.updateBooking(c.dataset.cancel, { status: 'cancelled' }); toast('Cours annulé.'); ctx.go('eleve'); } return; }
    const p = e.target.closest('[data-plan]');
    if (p && p.dataset.plan !== plan.id) {
      const np = PLANS_ADULT.find(x => x.id === p.dataset.plan), link = ctx.CONFIG.STRIPE_LINKS[np.id];
      if (link) { location.href = link + (link.includes('?') ? '&' : '?') + 'client_reference_id=' + encodeURIComponent(ctx.me.id); return; }
      if (await confirmBox(`Passer à la formule ${np.name} ?`, `${np.price} € par mois, ${np.desc.toLowerCase()}.`, 'Confirmer')) { await api.setPlan(np.id); toast('Formule mise à jour.', 'good'); ctx.go('eleve'); }
    }
  });
}
