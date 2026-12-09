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

// Récitateurs. Par défaut : Cheikh Mohamed El Hadi Touré (Sénégal). Ses enregistrements sont par sourate
// entière (archive.org, source tvQuran) : pour écouter un seul verset (répétition, mémorisation),
// on utilise la voix verset par verset d'Al-Husary en mode enseignant.
export const RECITERS = [
  { id: 'toure', label: 'Cheikh Mohamed El Hadi Touré (Sénégal)', whole: true },
  { id: 'Husary_Muallim_128kbps', label: 'Al-Husary — mode enseignant (lent)' },
  { id: 'Husary_64kbps', label: 'Mahmoud Khalil Al-Husary' },
  { id: 'Alafasy_64kbps', label: 'Mishary Alafasy' },
  { id: 'Minshawy_Murattal_128kbps', label: 'Al-Minshawi (murattal)' }
];
export const DEFAULT_RECITER = 'toure';
export const VERSE_FALLBACK = 'Husary_Muallim_128kbps';
// Copie sur le Supabase du projet (bucket public « quran-audio ») : versets découpés et sourates entières.
// manifest.json dit, sourate par sourate, si le découpage par verset est disponible (voir scripts/toure).
const STORE = `${CONFIG.SUPABASE_URL}/storage/v1/object/public/quran-audio/toure`;
let MAN = null;
try { MAN = JSON.parse(localStorage.getItem('daara.toure.manifest') || 'null'); } catch (e) { MAN = null; }
export async function loadAudioManifest() {
  if (!CONFIG.SUPABASE_URL) return;
  try {
    const r = await fetch(`${STORE}/manifest.json`, { cache: 'no-cache' });
    if (r.ok) { MAN = await r.json(); try { localStorage.setItem('daara.toure.manifest', JSON.stringify(MAN)); } catch (e) { /* */ } }
  } catch (e) { /* hors ligne : on garde la dernière version connue */ }
}
const toureEntry = n => MAN?.surahs?.[String(n)] || null;
const SURAH_AUDIO = {
  toure: n => (toureEntry(n)?.full ? `${STORE}/s/${pad(n)}.mp3` : `https://archive.org/download/hadi-turi/${pad(n)}.mp3`)
};

const pad = (x, n = 3) => String(x).padStart(n, '0');
export const reciterOf = id => RECITERS.find(r => r.id === id) || RECITERS[0];
/** Récitateur choisi (Cheikh Touré par défaut, y compris pour ceux qui n'avaient jamais changé l'ancien réglage). */
export function savedReciter() {
  try {
    if (localStorage.getItem('daara.reciter.def') !== DEFAULT_RECITER) {
      localStorage.setItem('daara.reciter', DEFAULT_RECITER); localStorage.setItem('daara.reciter.def', DEFAULT_RECITER);
    }
    return reciterOf(localStorage.getItem('daara.reciter')).id;
  } catch (e) { return DEFAULT_RECITER; }
}
export function saveReciter(id) { try { localStorage.setItem('daara.reciter', id); localStorage.setItem('daara.reciter.def', DEFAULT_RECITER); } catch (e) { /* */ } }
/** Vrai si ce récitateur a ce verset (ou, sans numéro de verset, toute la sourate) en fichier séparé.
 *  Cheikh Touré : seuls les versets dont le découpage est sûr sont publiés (manifest « v » : 1 = oui). */
export function hasVerseAudio(id, s, a = null) {
  if (!reciterOf(id).whole) return true;
  const e = id === 'toure' ? toureEntry(s) : null;
  if (!e) return false;
  if (!e.v) return false;            // ancien format (découpage sans marge de sécurité) : on ne s'y fie pas
  if (a == null) return !e.v.includes('0');
  return e.v[a - 1] === '1';
}
/** Nombre de versets de Cheikh Touré disponibles pour une sourate. */
export const toureVerseCount = s => (toureEntry(s)?.v || '').split('').filter(c => c === '1').length;
/** La voix utilisée pour un verset seul. */
export const verseReciter = (id, s, a = null) => (hasVerseAudio(id, s, a) ? id : VERSE_FALLBACK);
export const audioUrl = (reciter, s, a) => (reciter === 'toure' && hasVerseAudio('toure', s, a)
  ? `${STORE}/v/${pad(s)}${pad(a)}.mp3`
  : `${CONFIG.AUDIO_BASE}/${verseReciter(reciter, s, a)}/${pad(s)}${pad(a)}.mp3`);
/** Un seul fichier pour la sourate entière (null si on la joue verset après verset). */
export const surahAudioUrl = (reciter, n) => (hasVerseAudio(reciter, n) ? null : SURAH_AUDIO[reciter]?.(n) || null);

export const arabicDigits = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
