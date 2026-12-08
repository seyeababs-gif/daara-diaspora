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

export const RECITERS = [
  { id: 'Husary_Muallim_128kbps', label: 'Al-Husary — mode enseignant (lent)' },
  { id: 'Husary_64kbps', label: 'Mahmoud Khalil Al-Husary' },
  { id: 'Alafasy_64kbps', label: 'Mishary Alafasy' },
  { id: 'Minshawy_Murattal_128kbps', label: 'Al-Minshawi (murattal)' }
];

const pad = (x, n = 3) => String(x).padStart(n, '0');
export const audioUrl = (reciter, s, a) => `${CONFIG.AUDIO_BASE}/${reciter}/${pad(s)}${pad(a)}.mp3`;

export const arabicDigits = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
