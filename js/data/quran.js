// Texte du Coran (écriture uthmani) et récitations audio verset par verset.
// Le texte vient de l'API publique alquran.cloud et est mis en cache sur l'appareil.
// Quelques sourates courtes sont incluses pour fonctionner hors ligne.
import { CONFIG } from '../config.js';

const OFFLINE = {
  1: ['بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', 'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ', 'ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', 'مَٰلِكِ يَوْمِ ٱلدِّينِ', 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ', 'ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ', 'صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ ٱلْمَغْضُوبِ عَلَيْهِمْ وَلَا ٱلضَّآلِّينَ'],
  112: ['قُلْ هُوَ ٱللَّهُ أَحَدٌ', 'ٱللَّهُ ٱلصَّمَدُ', 'لَمْ يَلِدْ وَلَمْ يُولَدْ', 'وَلَمْ يَكُن لَّهُۥ كُفُوًا أَحَدٌۢ'],
  113: ['قُلْ أَعُوذُ بِرَبِّ ٱلْفَلَقِ', 'مِن شَرِّ مَا خَلَقَ', 'وَمِن شَرِّ غَاسِقٍ إِذَا وَقَبَ', 'وَمِن شَرِّ ٱلنَّفَّٰثَٰتِ فِى ٱلْعُقَدِ', 'وَمِن شَرِّ حَاسِدٍ إِذَا حَسَدَ'],
  114: ['قُلْ أَعُوذُ بِرَبِّ ٱلنَّاسِ', 'مَلِكِ ٱلنَّاسِ', 'إِلَٰهِ ٱلنَّاسِ', 'مِن شَرِّ ٱلْوَسْوَاسِ ٱلْخَنَّاسِ', 'ٱلَّذِى يُوَسْوِسُ فِى صُدُورِ ٱلنَّاسِ', 'مِنَ ٱلْجِنَّةِ وَٱلنَّاسِ']
};
export const OFFLINE_SURAHS = Object.keys(OFFLINE).map(Number);
export const BASMALA = OFFLINE[1][0];

const mem = new Map();
const KEY = n => `daara.quran.v1.${n}`;

/** Renvoie la liste des versets d'une sourate (sans la basmala, sauf pour Al-Fatiha). */
export async function getSurahText(n) {
  if (mem.has(n)) return mem.get(n);
  try {
    const cached = localStorage.getItem(KEY(n));
    if (cached) { const v = JSON.parse(cached); mem.set(n, v); return v; }
  } catch (e) { /* stockage indisponible */ }
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    const r = await fetch(`${CONFIG.QURAN_API}/surah/${n}/quran-uthmani`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    const ayahs = j.data.ayahs.map((a, i) => {
      let txt = a.text.trim();
      // L'API colle la basmala au premier verset des sourates autres que 1 et 9.
      if (i === 0 && n !== 1 && n !== 9 && txt.startsWith('بِسْمِ')) txt = txt.split(' ').slice(4).join(' ').trim();
      return txt;
    });
    mem.set(n, ayahs);
    try { localStorage.setItem(KEY(n), JSON.stringify(ayahs)); } catch (e) { /* plein */ }
    return ayahs;
  } catch (e) {
    if (OFFLINE[n]) { mem.set(n, OFFLINE[n]); return OFFLINE[n]; }
    throw new Error('offline');
  }
}

// Récitateurs. Par défaut : Al-Minshawi (murattal), verset par verset.
// Cheikh Mohamed El Hadi Touré (Sénégal) : enregistrements par sourate entière, copiés sur le Supabase du projet ;
// un verset seul est joué grâce au minutage de la table toure_timings (automatique, « à vérifier », corrigé à l'oreille).
export const RECITERS = [
  { id: 'Minshawy_Murattal_128kbps', label: 'Al-Minshawi (murattal)' },
  { id: 'toure', label: 'Cheikh Mohamed El Hadi Touré (minutage à vérifier)', whole: true },
  { id: 'Husary_Muallim_128kbps', label: 'Al-Husary — mode enseignant (lent)' },
  { id: 'Husary_64kbps', label: 'Mahmoud Khalil Al-Husary' },
  { id: 'Alafasy_64kbps', label: 'Mishary Alafasy' }
];
export const DEFAULT_RECITER = 'Minshawy_Murattal_128kbps';
export const VERSE_FALLBACK = 'Minshawy_Murattal_128kbps';
const SB = CONFIG.SUPABASE_URL, ANON = CONFIG.SUPABASE_ANON_KEY;
const STORE = `${SB}/storage/v1/object/public/quran-audio/toure`;
const pad = (x, n = 3) => String(x).padStart(n, '0');
export const toureFullUrl = n => `${STORE}/s/${pad(n)}.mp3`;

/* ---------- Minutage de Cheikh Touré (début et fin de chaque verset, en secondes) ---------- */
const TT = new Map();   // sourate -> { verset: { from, to, checked } }
export function loadToure(n) {
  if (TT.has(n)) return Promise.resolve(TT.get(n));
  if (!SB) return Promise.resolve({});
  return fetch(`${SB}/rest/v1/toure_timings?select=verse,t_from,t_to,checked&surah=eq.${n}`, { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` } })
    .then(r => (r.ok ? r.json() : []))
    .then(rows => { const m = {}; for (const r of rows) m[r.verse] = { from: r.t_from, to: r.t_to, checked: r.checked }; TT.set(n, m); return m; })
    .catch(() => ({}));
}
export const toureTiming = (n, a) => TT.get(n)?.[a] || null;
export function setToureTiming(n, a, t) { const m = TT.get(n) || {}; m[a] = t; TT.set(n, m); }
/** Vérifie un code de correction. */
export async function checkTourePin(pin) {
  const r = await fetch(`${SB}/rest/v1/rpc/check_toure_pin`, { method: 'POST', headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_pin: pin }) });
  return r.ok && (await r.json()) === true;
}
/** Enregistre la correction d'un verset (marqué comme vérifié). */
export async function saveToureTiming(n, a, from, to, pin) {
  const r = await fetch(`${SB}/rest/v1/rpc/save_toure_timing`, { method: 'POST', headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_surah: n, p_verse: a, p_from: from, p_to: to, p_checked: true, p_pin: pin }) });
  if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.message || 'Enregistrement impossible'); }
  setToureTiming(n, a, { from, to, checked: true });
}

export const reciterOf = id => RECITERS.find(r => r.id === id) || RECITERS[0];
/** Récitateur choisi (Al-Minshawi par défaut, y compris pour ceux qui avaient l'ancien réglage par défaut). */
export function savedReciter() {
  try {
    if (localStorage.getItem('daara.reciter.def') !== DEFAULT_RECITER) {
      localStorage.setItem('daara.reciter', DEFAULT_RECITER); localStorage.setItem('daara.reciter.def', DEFAULT_RECITER);
    }
    return reciterOf(localStorage.getItem('daara.reciter')).id;
  } catch (e) { return DEFAULT_RECITER; }
}
export function saveReciter(id) { try { localStorage.setItem('daara.reciter', id); localStorage.setItem('daara.reciter.def', DEFAULT_RECITER); } catch (e) { /* */ } }
/** Vrai si ce récitateur peut jouer ce verset seul. */
export function hasVerseAudio(id, s, a = null) {
  if (!reciterOf(id).whole) return true;
  if (id !== 'toure') return false;
  return a == null ? Object.keys(TT.get(s) || {}).length > 0 : !!toureTiming(s, a);
}
export const verseReciter = (id, s, a = null) => (hasVerseAudio(id, s, a) ? id : VERSE_FALLBACK);
/** Fichier d'un verset (récitateurs verset par verset). Pour Cheikh Touré, utiliser setAudio. */
export const audioUrl = (reciter, s, a) => `${CONFIG.AUDIO_BASE}/${reciter === 'toure' ? VERSE_FALLBACK : verseReciter(reciter, s, a)}/${pad(s)}${pad(a)}.mp3`;
/** La sourate entière en un fichier (Cheikh Touré) ; null pour les récitateurs verset par verset. */
export const surahAudioUrl = (reciter, n) => (reciter === 'toure' ? toureFullUrl(n) : null);

/**
 * Prépare la lecture d'un verset dans un élément audio. Pour Cheikh Touré : on lit le passage du verset dans
 * l'enregistrement complet, et on émet « ended » à la fin du verset, comme pour un fichier séparé.
 */
export function setAudio(audio, reciter, s, a) {
  if (audio._clipOff) { audio._clipOff(); audio._clipOff = null; }
  const t = reciter === 'toure' ? toureTiming(s, a) : null;
  if (!t) { audio.src = audioUrl(reciter, s, a); return; }
  const url = toureFullUrl(s);
  const seek = () => { try { audio.currentTime = t.from; } catch (e) { /* */ } };
  if (audio.src !== url) { audio.src = url; audio.addEventListener('loadedmetadata', seek, { once: true }); } else seek();
  const iv = setInterval(() => {
    if (!audio.paused && audio.currentTime >= t.to) {
      clearInterval(iv); audio._clipOff = null; audio.pause(); audio.dispatchEvent(new Event('ended'));
    }
  }, 30);
  audio._clipOff = () => clearInterval(iv);
}

export const arabicDigits = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
