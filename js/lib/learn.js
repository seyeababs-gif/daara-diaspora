// Apprendre en deux étapes, comme au daara : d'abord savoir lire, puis mémoriser alluwa après alluwa.
// Ce bandeau est le même partout (accueil, page Apprendre) : il dit où l'on en est et où aller ensuite.
import { COURSES, isPassed } from '../data/lessons.js';
import * as H from './hifz.js';

/** Où en est l'apprenant : { n, total, readOk, plan, st, step } (step = 1 lire, 2 mémoriser).
 *  Qui a choisi un objectif de mémorisation est déjà à l'étape 2 : il sait lire. */
export function learnState(done = {}, plan = null, memoGoal = false) {
  const L = COURSES.lecture.lessons, n = L.filter(l => isPassed(l.id, done)).length, readOk = n >= L.length;
  const st = plan ? H.status(plan) : null;
  return { n, total: L.length, readOk, plan, st, step: plan || readOk || memoGoal ? 2 : 1 };
}

const pl = (k, one, many) => `${k} ${k > 1 ? many : one}`;

/** Les deux étapes, en tuiles cliquables. */
export function learnSteps(s, { adult = true, here = '' } = {}) {
  const readLine = s.readOk ? 'Lecture acquise' : s.n ? `${pl(s.n, 'leçon réussie', 'leçons réussies')} sur ${s.total}` : `${s.total} leçons, de l'alphabet à la lecture`;
  const memoLine = s.st
    ? (s.st.finished ? '🏆 Objectif atteint' : `${Math.floor(s.st.pct * 100)} % · ${pl(s.plan.done.length, 'alluwa lavée', 'alluwas lavées')} · 🔥 ${s.st.streak}`)
    : s.readOk ? (adult ? 'Vous savez lire : choisissez votre objectif' : 'Il sait lire : choisissez son objectif') : 'Une alluwa par jour, à votre rythme';
  const pct2 = s.st ? Math.round(s.st.pct * 100) : 0;
  return `<nav class="ls" aria-label="Apprendre en deux étapes">
    <a class="ls-step ${s.readOk ? 'ok' : ''} ${s.step === 1 ? 'on' : ''} ${here === 'lire' ? 'here' : ''}" href="#/parcours/lire">
      <span class="ls-n">${s.readOk ? '✓' : '1'}</span>
      <span class="ls-b"><b>Lire le Coran</b><span class="ls-s">${readLine}</span><span class="bar g"><i style="width:${Math.max(2, Math.round(s.n / s.total * 100))}%"></i></span></span></a>
    <a class="ls-step ${s.step === 2 ? 'on' : ''} ${here === 'memo' ? 'here' : ''}" href="#/programme">
      <span class="ls-n">2</span>
      <span class="ls-b"><b>Mémoriser</b><span class="ls-s">${memoLine}</span><span class="bar g"><i style="width:${Math.max(2, pct2)}%"></i></span></span></a>
  </nav>`;
}
