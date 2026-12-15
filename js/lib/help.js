// Aide intégrée : programme du jour, guide de bienvenue, lexique, texte plus grand.
import { esc, modal } from './dom.js';
import { fDay, fTime, DAY } from './time.js';
import { surah, JUZ_AMMA, KIDS_PATH } from '../data/surahs.js';
import { COURSES, courseFor, nextLesson } from '../data/lessons.js';
import { isDue } from './srs.js';
import { AKH_CHAPTERS, nextAkh } from '../data/akhdari.js';

/* ---------- Lexique : les mots qu'un débutant ne connaît pas forcément ---------- */
export const GLOSSARY = [
  ['Tajwid', 'Les règles pour réciter le Coran correctement : prononciation de chaque lettre, prolongations, sons du nez, arrêts.'],
  ['Hifz', 'La mémorisation du Coran, sourate après sourate.'],
  ['Hafiz, hafiza', 'Une personne qui connaît tout le Coran par cœur.'],
  ['Ijaza', 'Une autorisation donnée par un maître reconnu : elle certifie qu\'une personne récite (ou enseigne) le Coran correctement.'],
  ['Qaïda nourania', 'Une méthode classique pour apprendre à lire l\'arabe du Coran, lettre par lettre puis syllabe par syllabe.'],
  ['Muraja\'a', 'La révision régulière des sourates déjà apprises, pour ne pas les oublier.'],
  ['Juz Amma', 'La dernière des 30 parties du Coran : 37 sourates courtes, souvent apprises en premier.'],
  ['Sourate, verset', 'Le Coran compte 114 sourates (chapitres). Chaque sourate est faite de versets (ayat).'],
  ['Daara', 'L\'école coranique traditionnelle d\'Afrique de l\'Ouest.'],
  ['Akhdari', 'Le Mukhtasar d\'al-Akhdari : un court traité de fiqh malikite (règles de la purification et de la prière), étudié dans les daaras après le Coran.'],
  ['Fiqh', 'La science des règles pratiques de la religion : comment faire les ablutions, la prière, le jeûne…'],
  ['Oustaz, Sokhna', 'Façons respectueuses de s\'adresser à un enseignant (Oustaz) ou à une enseignante (Sokhna).']
];

export function showGlossary(term) {
  const list = term ? GLOSSARY.filter(g => g[0].toLowerCase().includes(term.toLowerCase())) : GLOSSARY;
  return modal({ title: term ? list[0]?.[0] || term : 'Les mots à connaître', body: term && list.length === 1 ? `<p style="font-size:17px">${esc(list[0][1])}</p>` : `<div class="list">${list.map(([t, d]) => `<div><b>${esc(t)}</b><p class="mut" style="margin:2px 0 0">${esc(d)}</p></div>`).join('')}</div>`, actions: [{ label: 'J\'ai compris', value: true }] });
}

/* ---------- Programme du jour : 3 actions simples, dans l'ordre ---------- */
const doneToday = (id, k) => { try { return !!JSON.parse(localStorage.getItem(`daara.quest.${id}.${new Date().toDateString()}`) || '{}')[k]; } catch (e) { return false; } };
const MEMO_LISTS = { amma: () => [...JUZ_AMMA].reverse(), essentielles: () => [1, 18, 36, 55, 56, 67, 32, 103, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], ijaza: () => KIDS_PATH };

export function today({ learner, bookings, memo, lessons, tz, adult }) {
  const now = Date.now(), you = adult ? 'vous' : learner.first_name;
  const items = [];
  const goal = courseFor(learner);
  if (goal === 'akhdari') {
    const nx = nextAkh(lessons), did = doneToday(learner.id, 'lecon');
    items.push(nx ? { done: did, title: did ? 'Chapitre du jour étudié' : 'Étudier un chapitre de l\'Akhdari', sub: nx.title, href: `#/akhdari/${nx.n}`, cta: 'Ouvrir' }
      : { done: true, title: 'Akhdari terminé', sub: `Les ${AKH_CHAPTERS.length} chapitres sont étudiés`, href: '#/akhdari', cta: 'Voir' });
  } else if (COURSES[goal]) {
    const nx = nextLesson(goal, lessons);
    const did = doneToday(learner.id, 'lecon') || Object.values(lessons).some(l => new Date(l.completed_at).toDateString() === new Date().toDateString());
    items.push(nx
      ? { done: did, title: did ? 'Leçon du jour faite' : `Faire la leçon du jour`, sub: nx.title + ' · environ 10 minutes', href: `#/lecon/${nx.id}`, cta: 'Commencer' }
      : { done: true, title: 'Cours terminé', sub: `Toutes les leçons « ${COURSES[goal].name} » sont réussies`, href: '#/parcours', cta: 'Voir' });
  } else {
    const list = MEMO_LISTS[goal](), n = list.find(x => memo[x]?.state === 'learning') || list.find(x => memo[x]?.state !== 'memorized');
    const did = doneToday(learner.id, 'jeu');
    if (n) items.push({ done: did, title: did ? 'Mémorisation du jour faite' : 'Apprendre quelques versets', sub: `${surah(n).name} avec le guide · environ 10 minutes`, href: `#/jeu/memoriser/${n}`, cta: 'Commencer' });
  }
  const due = Object.values(memo).filter(m => isDue(m, now));
  items.push(due.length
    ? { done: false, title: `Réviser ${due.length} sourate${due.length > 1 ? 's' : ''}`, sub: due.slice(0, 3).map(m => surah(m.surah).name).join(', ') + ' · réciter de mémoire', href: '#/progression', cta: 'Réviser' }
    : { done: true, title: 'Révisions à jour', sub: Object.keys(memo).length ? 'Rien à réviser aujourd\'hui' : 'Les sourates apprises reviendront ici', href: '#/progression', cta: 'Voir' });
  const next = bookings.filter(b => b.child_id === learner.id && b.status === 'booked' && b.starts_at + b.duration_min * 6e4 > now).sort((a, b) => a.starts_at - b.starts_at)[0];
  items.push(next
    ? (next.starts_at - now < 30 * 6e4
      ? { done: false, now: true, title: 'Le cours commence bientôt', sub: `À ${fTime(next.starts_at, tz)} avec ${next.teacher_name}`, href: `#/classe/${next.id}`, cta: 'Rejoindre' }
      : { done: true, title: 'Prochain cours réservé', sub: `${fDay(next.starts_at, tz)} à ${fTime(next.starts_at, tz)} avec ${next.teacher_name}`, href: `#/classe/${next.id}`, cta: 'Voir' })
    : { done: false, title: 'Réserver le prochain cours', sub: 'Choisir un enseignant et un horaire', href: '#/enseignants', cta: 'Réserver' });
  return items;
}

export function todayHTML(items, title = 'Aujourd\'hui') {
  const left = items.filter(i => !i.done).length;
  return `<section class="card today" aria-label="${esc(title)}">
    <div class="row between"><h3 style="margin:0">${esc(title)}</h3><span class="chip ${left ? 'warn' : 'ok'}">${left ? `${left} chose${left > 1 ? 's' : ''} à faire` : 'Tout est fait, bravo !'}</span></div>
    <ol class="todo">${items.map((it, i) => `<li class="${it.done ? 'done' : ''} ${it.now ? 'now' : ''}"><a href="${it.href}">
      <span class="n">${it.done ? '✓' : i + 1}</span><span class="t"><b>${esc(it.title)}</b><small>${esc(it.sub)}</small></span><span class="go">${esc(it.cta)} →</span></a></li>`).join('')}</ol>
  </section>`;
}

/* ---------- Guide de bienvenue (une seule fois par rôle) ---------- */
const TOURS = {
  parent: [
    ['Bienvenue sur Alkabirou', 'Votre enfant apprend le Coran avec un enseignant vérifié, en visio, et s\'entraîne seul entre les cours.'],
    ['Chaque jour, 3 choses simples', 'Sur l\'accueil, la liste « Aujourd\'hui » dit quoi faire : la leçon du jour, les révisions, le prochain cours. Il suffit de toucher la ligne.'],
    ['L\'espace enfant', 'Donnez le téléphone à votre enfant sur « Espace enfant » : il y trouve ses leçons, ses jeux et son baobab qui grandit avec ses étoiles.'],
    ['Le jour du cours', 'Touchez « Rejoindre » : la vidéo et le Coran s\'ouvrent sur la même page. Vous pouvez rester à côté. Après le cours, l\'enseignant vous écrit un compte-rendu.']
  ],
  student: [
    ['Bienvenue sur Alkabirou', 'Vous apprenez à votre rythme, avec un enseignant vérifié en visio et des leçons à faire seul entre les cours.'],
    ['Chaque jour, 3 choses simples', 'Sur l\'accueil, la liste « Aujourd\'hui » indique la leçon du jour, les révisions et votre prochain cours. Touchez une ligne pour commencer.'],
    ['Votre parcours', 'Dans « Mon parcours », la plateforme vous guide pas à pas selon votre objectif : apprendre à lire, le tajwid ou la mémorisation. Vous pouvez en changer à tout moment.'],
    ['Le jour du cours', 'Touchez « Rejoindre » : la vidéo et le Coran s\'ouvrent sur la même page, et votre enseignant vous montre le verset à réciter.']
  ],
  teacher: [
    ['Bienvenue, et merci d\'enseigner', 'Vous donnez des cours en visio, où que vous soyez, à des élèves du monde entier. Vos horaires sont affichés à l\'heure de Dakar (GMT).'],
    ['Vos cours', 'Dans « Mon espace », créez vos cours : gratuit ou payant (votre prix à l\'heure), langues, durée, tête-à-tête ou groupe, et vos horaires. Les élèves réservent ensuite eux-mêmes.'],
    ['Pendant le cours', 'Touchez un verset pour le souligner en bleu chez l\'élève. Double-touchez pour passer au mot, puis à la lettre, puis revenir au verset. Le verset de l\'élève apparaît en doré. Notez : 1 = maîtrisé, 2 = à revoir, 3 = erreur de tajwid.'],
    ['Vos paiements', 'Pour un cours payant, vous recevez 90 % du prix (la plateforme garde 10 %). Demandez votre versement par Wave ou Orange Money depuis « Mes séances ».']
  ]
};

export async function maybeTour(role, force = false) {
  const steps = TOURS[role]; if (!steps) return;
  const key = 'daara.tour.' + role;
  try { if (!force && localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch (e) { if (!force) return; }
  for (let i = 0; i < steps.length; i++) {
    const [t, d] = steps[i];
    const v = await modal({
      title: t,
      body: `<p style="font-size:17px">${esc(d)}</p><div class="dots">${steps.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div>`,
      actions: [{ label: 'Passer', value: 'skip', ghost: true }, { label: i < steps.length - 1 ? 'Suivant' : 'C\'est parti !', value: 'next' }]
    });
    if (v !== 'next') break;
  }
}

/* ---------- Texte plus grand ---------- */
export const getBigText = () => { try { return localStorage.getItem('daara.bigtext') === '1'; } catch (e) { return false; } };
export function applyBigText(on = getBigText()) {
  document.documentElement.classList.toggle('big-text', on);
  try { localStorage.setItem('daara.bigtext', on ? '1' : '0'); } catch (e) { /* */ }
}
