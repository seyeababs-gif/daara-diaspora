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

export const todayKey = (tz) => fmt({ year: 'numeric', month: '2-digit', day: '2-digit' }, tz).format(new Date()).split('/').reverse().join('-');
export const startOfWeek = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
