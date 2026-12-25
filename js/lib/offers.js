// Cours proposés par les enseignants : chaque enseignant crée ses cours (gratuits ou payants),
// avec leur matière, leur niveau, leurs langues, leur durée, leur format et leurs horaires de la semaine.
// La plateforme est gratuite pour apprendre ; sur un cours payant, elle garde une commission de 10 %.
import { LOCALE } from './i18n.js';
import { CONFIG } from '../config.js';

export const COMMISSION = 0.10;
/** Cours payants : désactivés pour l'instant, tout est gratuit sur la plateforme. Passer à true le jour où le paiement en ligne existe. */
export const PAID = false;
// Cours public « en direct » : le professeur choisit la taille de la salle (jusqu'à 300 personnes) ;
// le professeur et 5 élèves au plus parlent, les autres écoutent (serveur de diffusion).
export const MAX_GROUP = 300;
export const GROUP_SIZES = [5, 7, 10, 15, 20, 30, 50, 100, 200, 300];
export const PRICE_MIN = 3, PRICE_MAX = 200;   // prix d'une heure, en euros
export const DURATIONS = [30, 45, 60, 90];
export const SUBJECTS = { coran: 'Coran', akhdari: 'Al-Akhdari (fiqh)' };
export const LEVELS = { qaida: 'Apprendre à lire (qaïda)', lecture: 'Lecture du Coran', tajwid: 'Tajwid', hifz: 'Mémorisation (hifz)', revision: 'Révision et récitation', akhdari: 'Al-Akhdari' };
export const AUDIENCES = { adultes: 'Adultes', enfants: 'Enfants', tous: 'Enfants et adultes' };
export const GENDERS = { mixte: 'Ouvert à tous', femmes: 'Femmes et filles uniquement', hommes: 'Hommes et garçons uniquement' };
export const LANGS = ['Français', 'Wolof', 'Arabe', 'Anglais', 'Pulaar', 'Sérère', 'Diola', 'Mandingue', 'Soninké', 'Italien', 'Espagnol'];
export const CANCEL_HOURS = 24;        // annulation sans frais jusqu'à 24 h avant le cours

const r2 = n => Math.round(n * 100) / 100;
/** Prix d'une séance (le prix est fixé à l'heure, la séance peut durer 30 à 90 minutes). */
export const sessionPrice = o => o.free ? 0 : r2((+o.price_hour || 0) * (o.duration_min || 60) / 60);
/** Répartition d'un prix : la commission de la plateforme et ce que reçoit l'enseignant. */
export function split(price) { const fee = r2(price * COMMISSION); return { price: r2(price), fee, net: r2(price - fee) }; }
export const eur = n => (+n || 0).toLocaleString(LOCALE, { style: 'currency', currency: 'EUR', minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
export const fcfa = n => Math.round(+n || 0).toLocaleString(LOCALE) + ' FCFA';
export const toFcfa = e => Math.round((+e || 0) * CONFIG.EUR_TO_FCFA);

export const isGroup = o => !!(o?.free && o.visibility === 'public');
export const seats = o => isGroup(o) ? Math.min(MAX_GROUP, Math.max(2, +o.capacity || 6)) : 1;

/** Règles d'un cours : un cours payant est toujours en tête-à-tête (privé, une place). */
export function normalize(o) {
  const x = { ...o };
  x.free = !PAID || !!x.free;
  if (!x.free) { x.visibility = 'private'; x.capacity = 1; x.price_hour = r2(Math.min(PRICE_MAX, Math.max(PRICE_MIN, +x.price_hour || 0))); }
  else { x.price_hour = 0; x.visibility = x.visibility === 'public' ? 'public' : 'private'; x.capacity = x.visibility === 'public' ? seats(x) : 1; }
  x.duration_min = DURATIONS.includes(+x.duration_min) ? +x.duration_min : 45;
  x.languages = (x.languages || []).filter(Boolean);
  // Deux sortes d'horaires : chaque semaine {weekday, start_minute_utc} ou une seule fois {at} (instant UTC).
  const wk = (x.slots || []).filter(s => s && s.at == null).map(s => ({ weekday: +s.weekday, start_minute_utc: +s.start_minute_utc })).sort((a, b) => a.weekday - b.weekday || a.start_minute_utc - b.start_minute_utc);
  const once = (x.slots || []).filter(s => s && s.at != null && !isNaN(Date.parse(s.at))).map(s => ({ at: new Date(s.at).toISOString() })).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  x.slots = [...wk, ...once];
  x.subject = x.level === 'akhdari' ? 'akhdari' : 'coran';
  x.audience = AUDIENCES[x.audience] ? x.audience : 'adultes';
  x.gender = GENDERS[x.gender] ? x.gender : 'mixte';
  x.active = x.active !== false;
  return x;
}
/** Ce qui manque pour publier un cours (liste vide = le cours est prêt). */
export function problems(o) {
  const p = [];
  if (!o.level) p.push('Choisissez ce que vous enseignez.');
  if (!o.languages?.length) p.push('Indiquez au moins une langue parlée pendant le cours.');
  if (!o.free && !(+o.price_hour >= PRICE_MIN)) p.push(`Indiquez le prix d'une heure (au moins ${PRICE_MIN} €).`);
  if (!o.slots?.length) p.push('Ajoutez au moins un horaire : chaque semaine ou à une date précise.');
  else if (!o.slots.some(s => s.at == null || Date.parse(s.at) > Date.now())) p.push('Les dates de ce cours sont toutes passées : ajoutez un horaire à venir.');
  return p;
}
const MIN = 6e4, DAY = 864e5;
/** Les horaires de deux cours se chevauchent-ils ? (minutes depuis lundi 0 h, heure de Dakar = UTC) */
export function overlaps(a, b) {
  // Horaire de la semaine : minutes depuis lundi 0 h. Séance ponctuelle : comparée à sa vraie date (avec une autre
  // séance ponctuelle) ou à son jour de la semaine (avec un horaire qui revient chaque semaine).
  const wk = s => { const d = s.at ? new Date(s.at) : null; const st = d ? ((d.getUTCDay() + 6) % 7) * 1440 + d.getUTCHours() * 60 + d.getUTCMinutes() : ((s.weekday + 6) % 7) * 1440 + s.start_minute_utc; return st; };
  for (const x of a.slots || []) for (const y of b.slots || []) {
    if (x.at && y.at) { const s1 = Date.parse(x.at), s2 = Date.parse(y.at); if (s1 < s2 + b.duration_min * MIN && s2 < s1 + a.duration_min * MIN) return true; continue; }
    const s1 = wk(x), s2 = wk(y); if (s1 < s2 + b.duration_min && s2 < s1 + a.duration_min) return true;
  }
  return false;
}
/** Prochaines séances d'un cours sur N jours. */
export function nextSessions(o, days = 14, leadMs = 3 * 36e5) {
  const out = [], base = new Date(); base.setUTCHours(0, 0, 0, 0);
  for (let i = 0; i <= days; i++) {
    const d = base.getTime() + i * DAY, wd = new Date(d).getUTCDay();
    for (const s of o.slots || []) if (s.at == null && s.weekday === wd) { const t = d + s.start_minute_utc * MIN; if (t > Date.now() + leadMs) out.push(t); }
  }
  // Séances ponctuelles : affichées dès qu'elles sont publiées (jusqu'à 3 mois à l'avance).
  for (const s of o.slots || []) if (s.at != null) { const t = Date.parse(s.at); if (t > Date.now() + leadMs && t < Date.now() + 92 * DAY) out.push(t); }
  return out.sort((a, b) => a - b);
}
/** Salle commune d'une séance de groupe : la même pour tous les inscrits. */
export function groupRoom(offerId, at) {
  let h = 2166136261; for (const c of offerId + '|' + at) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return 'g' + (h >>> 0).toString(36) + at.toString(36);
}
/** Titre lisible d'un cours. */
export const offerTitle = o => o.title?.trim() || LEVELS[o.level] || SUBJECTS[o.subject] || 'Cours';
/** Code couleur d'un cours, le même partout :
 *  prix   → vert = gratuit, doré = payant ;
 *  format → rouge = en direct, public ; bleu = privé, en tête-à-tête. */
export const kindClass = o => `${o.free ? 'k-free' : 'k-paid'} ${isGroup(o) ? 'k-live' : 'k-solo'}`;
/** Petites étiquettes d'un cours (prix, format, durée). */
export function badges(o) {
  const b = [];
  b.push(o.free ? '<span class="chip k-free">Gratuit</span>' : `<span class="chip k-paid">${eur(o.price_hour)} / h</span>`);
  b.push(isGroup(o) ? `<span class="chip k-live">● En direct · public · ${seats(o)} places</span>` : '<span class="chip k-solo">🔒 Privé · tête-à-tête</span>');
  b.push(`<span class="chip line">${o.duration_min} min</span>`);
  return b.join('');
}
/** Légende du code couleur (catalogue, page des cours du professeur). */
export const legendHTML = () => '<div class="k-legend small" aria-label="Code couleur des cours"><span><i class="k-dot k-free"></i>Gratuit</span>' + (PAID ? '<span><i class="k-dot k-paid"></i>Payant</span>' : '') + '<span><i class="k-dot k-live"></i>En direct, public</span><span><i class="k-dot k-solo"></i>Privé, tête-à-tête</span></div>';

/** Lien public d'un cours : on l'envoie à quelqu'un, il arrive directement sur ce cours et peut le réserver. */
export const offerUrl = id => location.origin + location.pathname + '#/cours/' + id;
/** Partage le lien d'un cours (WhatsApp, SMS… sur téléphone ; sinon copie dans le presse-papiers). */
export async function shareOffer(o, teacherName, toast) {
  const url = offerUrl(o.id);
  const text = `${offerTitle(o)} · ${teacherName} · ${o.free ? 'gratuit' : eur(o.price_hour) + ' / h'} — Alkabirou`;
  if (navigator.share) { try { await navigator.share({ title: offerTitle(o), text, url }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Lien du cours copié : collez-le dans WhatsApp, un SMS ou un e-mail.', 'good'); }
  catch (e) { window.prompt('Copiez le lien du cours :', url); }
}
