// Programme de mémorisation (hifz) en autonomie, à la manière du daara : chaque jour d'étude, une nouvelle
// alluwa (la planche) porte la leçon du jour ; on l'écoute, on la mémorise, on la récite sans faute, puis on
// « lave la planche » pour passer à la suivante. Les leçons apprises reviennent en révision.
//
// Le programme est ADAPTATIF : la taille de l'alluwa du jour = ce qui reste à apprendre ÷ jours d'étude restants.
// Un jour manqué fait grossir un peu les alluwas suivantes ; une avance les fait maigrir. La date reste tenue.
import { W, LETTERS_PER_PAGE } from '../data/weights.js';
import { surah, JUZ_AMMA } from '../data/surahs.js';

const range = (a, b) => { const r = []; for (let i = a; a <= b ? i <= b : i >= b; a <= b ? i++ : i--) r.push(i); return r; };
// Ordre du daara : on commence par la fin du Coran (les sourates courtes), en remontant.
export const HGOALS = [
  { id: 'amma', name: 'Juz Amma', desc: 'Al-Fatiha et les 37 sourates du 30e juz, d\'An-Nas à An-Naba', order: () => [1, ...range(114, 78)] },
  { id: 'essentielles', name: 'Les sourates essentielles', desc: 'Al-Fatiha, les sourates de la prière et celles qu\'on récite chaque jour', order: () => [1, 114, 113, 112, 111, 110, 109, 108, 107, 106, 105, 103, 67, 32, 55, 56, 36, 18] },
  { id: 'tabarak', name: 'Juz Amma et Tabarak', desc: 'Les deux derniers juz : d\'An-Nas à Al-Mulk', order: () => [1, ...range(114, 67)] },
  { id: 'trois', name: 'Les 3 derniers juz', desc: 'D\'An-Nas à Al-Mujadila (juz 28, 29 et 30)', order: () => [1, ...range(114, 58)] },
  { id: 'coran', name: 'Tout le Coran', desc: 'Devenir hafiz : les 114 sourates, en remontant depuis An-Nas', order: () => [1, ...range(114, 2)] },
  { id: 'sourates', name: 'Des sourates de mon choix', desc: 'De la sourate… à la sourate…', order: (a = 67, b = 78) => range(b, a).filter(x => x >= Math.min(a, b) && x <= Math.max(a, b)) }
];
export const hgoal = id => HGOALS.find(g => g.id === id) || HGOALS[0];
export const DURATIONS = [[1, '1 mois'], [3, '3 mois'], [6, '6 mois'], [12, '1 an'], [18, '18 mois'], [24, '2 ans'], [36, '3 ans'], [60, '5 ans']];
// « À mon rythme » : pas de date, on choisit la taille de l'alluwa (comme le serigne qui écrit selon l'élève).
export const SIZES = [[3 / 15, '3 lignes'], [5 / 15, '5 lignes'], [0.5, '½ page'], [1, '1 page'], [2, '2 pages']];
export const WEEKDAYS = [[1, 'Lun'], [2, 'Mar'], [3, 'Mer'], [4, 'Jeu'], [5, 'Ven'], [6, 'Sam'], [0, 'Dim']];
const MAX_PIECE = 20;   // Réciter vérifie au plus 20 versets d'un coup

/* ---------- Dates (jours locaux, format AAAA-MM-JJ) ---------- */
export const dayKey = (d = new Date()) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const parse = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addMonths = (k, n) => { const d = parse(k); d.setMonth(d.getMonth() + n); return dayKey(d); };
/** Jours d'étude entre deux dates (incluses). */
export function studyDays(from, to, days) {
  let n = 0; const d = parse(from), e = parse(to);
  while (d <= e) { if (days.includes(d.getDay())) n++; d.setDate(d.getDate() + 1); }
  return n;
}

/* ---------- La séquence à apprendre ---------- */
/** Versets à apprendre, dans l'ordre : [{ s, a, w }]. Les sourates déjà mémorisées sont mises de côté,
 *  ainsi que les versets déjà lavés dans un programme précédent (skipV : « sourate:verset »). */
export function sequence(order, skip = new Set(), skipV = new Set()) {
  const out = [];
  for (const s of order) { if (skip.has(s)) continue; W[s - 1].forEach((w, i) => { if (!skipV.has(s + ':' + (i + 1))) out.push({ s, a: i + 1, w }); }); }
  return out;
}
export const pages = letters => letters / LETTERS_PER_PAGE;
export const fmtPages = letters => { const p = pages(letters); if (letters <= 0) return '0 ligne'; return p < 1 ? `${Math.max(1, Math.round(p * 15))} ligne${Math.round(p * 15) > 1 ? 's' : ''}` : `${p.toFixed(p < 10 ? 1 : 0).replace('.', ',')} page${p >= 2 ? 's' : ''}`; };

/** Découpe l'alluwa du jour à partir de la position p, pour un poids visé. Elle reste par morceaux d'une sourate
 *  (au plus 20 versets chacun) ; plusieurs petites sourates peuvent tenir sur la même alluwa, comme au daara. */
export const MIN_LETTERS = 3 * LETTERS_PER_PAGE / 15;   // une alluwa porte au moins 3 lignes
export const MAX_LETTERS = 3 * LETTERS_PER_PAGE;        // et au plus 3 pages : le rythme des internats de hifz
export function cut(seq, p, target) {
  target = Math.max(target, MIN_LETTERS);
  const pieces = []; let w = 0, i = p;
  while (i < seq.length) {
    const v = seq[i], last = pieces[pieces.length - 1];
    if (last && last.s === v.s && v.a - last.a < MAX_PIECE) last.b = v.a; else pieces.push({ s: v.s, a: v.a, b: v.a });
    w += v.w; i++;
    const endOfSurah = i >= seq.length || seq[i].s !== v.s;
    if (endOfSurah) { if (w >= target * 0.65) break; continue; }
    if (w >= target * 0.9) {
      // ne pas laisser une petite fin de sourate seule pour le lendemain : on la prend aujourd'hui
      let rest = 0, k = i; while (k < seq.length && seq[k].s === v.s) rest += seq[k++].w;
      if (rest < target * 0.45 && k - i <= 6) continue;
      break;
    }
  }
  return { pieces, w, from: p, to: i };
}

/* ---------- Le plan ---------- */
/** Versets déjà lavés dans un plan (toutes ses alluwas). */
export function washedVerses(plan) {
  const v = new Set(plan?.skipV || []);
  for (const d of plan?.done || []) for (const q of d.pieces) for (let a = q.a; a <= q.b; a++) v.add(q.s + ':' + a);
  return v;
}
/** Nouveau plan. opts : { goal, a, b, months | target, days, memorized:Set, carry: ancien plan }
 *  Changer d'objectif ne fait rien perdre : les alluwas lavées, la série, le calendrier et les versets déjà appris
 *  passent dans le nouveau programme (les versets appris ne sont pas redemandés). */
export function createPlan(opts) {
  const g = hgoal(opts.goal), order = g.order(opts.a, opts.b), carry = opts.carry || null;
  const skip = new Set([...(opts.memorized || [])].filter(s => order.includes(s)));
  const skipV = [...washedVerses(carry)].filter(k => { const s = +k.split(':')[0]; return order.includes(s) && !skip.has(s); });
  const seq = sequence(order, skip, new Set(skipV));
  const start = dayKey(), free = !!opts.free;
  const target = free ? null : opts.target || addMonths(start, opts.months || 12);
  return { v: 1, goal: g.id, a: opts.a, b: opts.b, order, skip: [...skip], start, target, free, size: free ? (opts.size || 5 / 15) * LETTERS_PER_PAGE : null, days: opts.days?.length ? opts.days : [1, 2, 3, 4, 5, 6],
    total: seq.reduce((x, v) => x + v.w, 0), p: 0, done: carry?.done ? [...carry.done] : [], cur: null, active: carry?.active ? [...carry.active] : [], created: Date.now(),
    skipV, since: carry ? (carry.since || carry.start) : start, rev: carry?.rev, revS: carry?.revS, prevGoals: carry ? [...(carry.prevGoals || []), carry.goal] : [] };
}
export const seqOf = plan => sequence(plan.order, new Set(plan.skip), new Set(plan.skipV || []));

/** Tout ce qu'il faut afficher : alluwa du jour, avancement, prévision. */
export function status(plan, today = dayKey()) {
  const seq = seqOf(plan);
  const doneW = seq.slice(0, plan.p).reduce((x, v) => x + v.w, 0), leftW = plan.total - doneW;
  const isStudy = plan.days.includes(parse(today).getDay());
  const doneToday = plan.done.some(x => x.day === today);
  // jours d'étude restants (aujourd'hui compris s'il n'a pas encore servi)
  const from = doneToday ? dayKey(new Date(parse(today).getTime() + 864e5)) : today;
  const baseDaily = plan.free ? plan.size : plan.total / Math.max(1, studyDays(plan.start, plan.target, plan.days));
  // date dépassée : on continue au rythme prévu au départ, sans tout entasser sur une alluwa
  const overdue = !plan.free && plan.target < from;
  const paceW = plan.free ? plan.size : baseDaily;
  const leftDays = plan.free || overdue ? Math.max(1, Math.ceil(leftW / Math.max(paceW, MIN_LETTERS) * 1.05)) : Math.max(1, studyDays(from, plan.target, plan.days));
  // en retard, l'alluwa grandit pour tenir la date, mais jamais au-delà du double du rythme prévu
  const need = leftW / leftDays, cap = Math.min(MAX_LETTERS, Math.max(baseDaily * 2, MIN_LETTERS * 2));
  const daily = Math.min(MAX_LETTERS, plan.free ? plan.size : overdue ? baseDaily : Math.min(need, cap));
  const capped = !plan.free && !overdue && need > cap;
  const cur = plan.cur || (plan.p < seq.length ? cut(seq, plan.p, daily) : null);
  // avance ou retard : ce qui devrait être appris à la fin d'aujourd'hui, comparé à ce qui l'est
  const elapsed = studyDays(plan.start, today, plan.days) - (isStudy && !doneToday ? 1 : 0);
  const expected = Math.min(plan.total, baseDaily * Math.max(0, elapsed));
  const gapDays = plan.free ? 0 : baseDaily ? (doneW - expected) / baseDaily : 0;
  // rythme réel des 3 dernières semaines → date de fin probable à ce rythme
  const recent = plan.done.filter(x => x.at > Date.now() - 21 * 864e5), recW = recent.reduce((x, d) => x + d.w, 0);
  const perDay = recent.length >= 3 ? recW / Math.max(1, studyDays(dayKey(Date.now() - 20 * 864e5), today, plan.days)) : 0;
  let eta = null;
  if (perDay > 0 && leftW > 0) { let n = Math.ceil(leftW / perDay), d = parse(today); while (n > 0) { d.setDate(d.getDate() + 1); if (plan.days.includes(d.getDay())) n--; } eta = dayKey(d); }
  // date de fin : celle choisie, ou (à mon rythme) celle qu'on atteint avec une alluwa par jour d'étude
  let end = plan.target;
  if (plan.free || overdue) { let n = leftDays - (doneToday ? 0 : 1), d = parse(today); while (n > 0) { d.setDate(d.getDate() + 1); if (plan.days.includes(d.getDay())) n--; } end = dayKey(d); }
  return { seq, cur, doneW, leftW, end, pct: plan.total ? doneW / plan.total : 1, daily, baseDaily, leftDays, isStudy, doneToday, gapDays, eta,
    overdue, capped, finished: plan.p >= seq.length, totalAlluwas: plan.done.length + (plan.p < seq.length ? Math.min(leftDays, Math.ceil(leftW / Math.max(daily, MIN_LETTERS) * 1.08)) : 0), streak: streak(plan, today) };
}
/** Série de jours d'étude tenus d'affilée (les jours de repos ne cassent pas la série). */
export function streak(plan, today = dayKey()) {
  const on = new Set(plan.active || []); let n = 0; const d = parse(today);
  if (!on.has(today)) d.setDate(d.getDate() - 1);
  for (let k = 0; k < 800; k++) {
    const key = dayKey(d);
    if (plan.days.includes(d.getDay())) { if (on.has(key)) n++; else break; }
    if (key < (plan.since || plan.start)) break;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
/** L'élève a lavé l'alluwa du jour : on avance. Renvoie les sourates terminées (à passer en révision). */
export function wash(plan, cur, scores = {}, self = false) {
  const seq = seqOf(plan), today = dayKey();
  const finished = [];
  for (let i = cur.from; i < cur.to; i++) { const v = seq[i], nx = seq[i + 1]; if (!nx || nx.s !== v.s) if (v.a === W[v.s - 1].length) finished.push(v.s); }
  plan.done.push({ n: plan.done.length + 1, pieces: cur.pieces, w: cur.w, at: Date.now(), day: today, scores, self });
  plan.p = cur.to; plan.cur = null;
  plan.active = [...new Set([...(plan.active || []), today])].slice(-400);
  return finished;
}
/** Révision proche (sabqi) : les dernières alluwas lavées, à réciter de nouveau. */
export const recent = (plan, n = 5) => plan.done.slice(-n).reverse();
export const pieceText = p => `${surah(p.s).name} ${p.a === p.b ? p.a : `${p.a}–${p.b}`}`;
export const piecesText = ps => ps.map(pieceText).join(' · ');
export const juzAmma = JUZ_AMMA;

/* ---------- Intensité et temps par jour ---------- */
export function pace(dailyLetters) {
  const p = pages(dailyLetters);
  const minutes = Math.round(Math.max(15, p * 45 + 10 + Math.min(20, p * 15)) / 5) * 5;   // nouvelle leçon + révisions
  const level = p > 2 ? ['Très intense', 'bad', 'Le rythme des internats de hifz à plein temps.']
    : p > 1 ? ['Soutenu', 'warn', 'Le rythme d\'un daara : il faut s\'y tenir chaque jour.']
      : p > 0.35 ? ['Régulier', 'ok', 'Un bon rythme, compatible avec l\'école ou le travail.']
        : ['Doux', 'ok', 'Idéal pour un enfant, un débutant ou un emploi du temps chargé.'];
  return { p, minutes, level };
}
