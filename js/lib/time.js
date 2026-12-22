// Fuseaux horaires : les familles voient leur heure locale, les enseignants l'heure de Dakar.
import { LOCALE } from './i18n.js';
export const DAKAR = 'Africa/Dakar';
export const DAY = 864e5;

export const TIMEZONES = [
  ['Europe/Paris', 'France / Belgique'], ['Europe/Rome', 'Italie'], ['Europe/Madrid', 'Espagne'],
  ['Europe/Berlin', 'Allemagne'], ['Europe/London', 'Royaume-Uni'], ['America/New_York', 'États-Unis (Est)'],
  ['America/Chicago', 'États-Unis (Centre)'], ['America/Los_Angeles', 'États-Unis (Ouest)'], ['America/Toronto', 'Canada (Montréal, Toronto)'],
  ['Africa/Abidjan', "Côte d'Ivoire"], ['Africa/Casablanca', 'Maroc'], ['Asia/Dubai', 'Émirats'], [DAKAR, 'Sénégal']
];

export const guessTz = () => {
  try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; return TIMEZONES.some(t => t[0] === z) ? z : z || 'Europe/Paris'; }
  catch (e) { return 'Europe/Paris'; }
};

const fmt = (o, tz) => { try { return new Intl.DateTimeFormat(LOCALE, { timeZone: tz, ...o }); } catch (e) { return new Intl.DateTimeFormat(LOCALE, o); } };
export const fTime = (d, tz) => fmt({ hour: '2-digit', minute: '2-digit' }, tz).format(new Date(d));
export const fDay = (d, tz) => fmt({ weekday: 'short', day: 'numeric', month: 'short' }, tz).format(new Date(d));
export const fLong = (d, tz) => fmt({ weekday: 'long', day: 'numeric', month: 'long' }, tz).format(new Date(d));
export const fDate = (d, tz) => fmt({ day: 'numeric', month: 'short', year: 'numeric' }, tz).format(new Date(d));

export function relative(ms) {
  const diff = ms - Date.now(), abs = Math.abs(diff), m = Math.round(abs / 6e4);
  const s = m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} j`;
  return diff >= 0 ? `dans ${s}` : `il y a ${s}`;
}

/** Créneaux des N prochains jours à partir des disponibilités hebdomadaires (en minutes UTC, Dakar = UTC). */
export function upcomingSlots(availability, days = 14, minLeadMs = 3 * 36e5) {
  const out = [], base = new Date(); base.setUTCHours(0, 0, 0, 0);
  for (let i = 0; i <= days; i++) {
    const d = new Date(base.getTime() + i * DAY), wd = d.getUTCDay();
    for (const a of availability) if (a.weekday === wd) {
      const t = d.getTime() + a.start_minute_utc * 6e4;
      if (t > Date.now() + minLeadMs) out.push(t);
    }
  }
  return out.sort((a, b) => a - b);
}

// AAAA-MM-JJ dans le fuseau donné (indépendant de la langue d'affichage)
export const todayKey = (tz) => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } };

/* ---------- Horaires hebdomadaires des enseignants ----------
   Les créneaux sont enregistrés en UTC (jour + minute), ce qui est aussi l'heure de Dakar. Un enseignant qui vit
   ailleurs les saisit et les lit dans SON fuseau : la conversion utilise le décalage du jour (heure d'été comprise). */
const WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
function wall(t, tz) {   // heure « murale » d'un instant dans un fuseau
  const p = {}; new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', weekday: 'short', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
    .formatToParts(new Date(t)).forEach(x => { p[x.type] = x.value; });
  return { y: +p.year, mo: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, wd: WD[p.weekday] };
}
export const tzOffsetMin = (tz, t = Date.now()) => { const w = wall(t, tz); return Math.round((Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi) - Math.floor(t / 6e4) * 6e4) / 6e4); };
/** Créneau UTC → jour et minute dans le fuseau tz (pour la semaine à venir). */
export function slotIn(s, tz) {
  if (!tz || tz === DAKAR) return { weekday: s.weekday, minute: s.start_minute_utc };
  const base = new Date(); base.setUTCHours(0, 0, 0, 0);
  let t = base.getTime() + s.start_minute_utc * 6e4; while (new Date(t).getUTCDay() !== s.weekday) t += DAY;
  const w = wall(t, tz); return { weekday: w.wd, minute: w.h * 60 + w.mi };
}
/** Jour et heure saisis dans le fuseau tz → créneau UTC (au décalage de la semaine à venir). */
export function slotFrom(weekday, minute, tz) {
  if (!tz || tz === DAKAR) return { weekday, start_minute_utc: minute };
  const now = Date.now();
  for (let i = 0; i < 8; i++) {
    const w = wall(now + i * DAY, tz); if (w.wd !== weekday) continue;
    let t = Date.UTC(w.y, w.mo - 1, w.d, Math.floor(minute / 60), minute % 60);
    t -= tzOffsetMin(tz, t) * 6e4; t = Date.UTC(w.y, w.mo - 1, w.d, Math.floor(minute / 60), minute % 60) - tzOffsetMin(tz, t) * 6e4;
    const u = new Date(t); return { weekday: u.getUTCDay(), start_minute_utc: u.getUTCHours() * 60 + u.getUTCMinutes() };
  }
  return { weekday, start_minute_utc: minute };
}
/** Date (AAAA-MM-JJ) et heure saisies dans le fuseau tz → instant UTC (ISO), pour une séance ponctuelle. */
export function atFrom(date, minute, tz) {
  const [y, mo, d] = String(date).split('-').map(Number); if (!y || !mo || !d) return null;
  const t0 = Date.UTC(y, mo - 1, d, Math.floor(minute / 60), minute % 60);
  if (!tz || tz === DAKAR) return new Date(t0).toISOString();
  let t = t0 - tzOffsetMin(tz, t0) * 6e4; t = t0 - tzOffsetMin(tz, t) * 6e4;
  return new Date(t).toISOString();
}
export const tzName = tz => tz === DAKAR ? 'heure de Dakar' : `heure locale (${(TIMEZONES.find(z => z[0] === tz) || [0, String(tz || '').split('/').pop().replace(/_/g, ' ')])[1]})`;
export const startOfWeek = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
