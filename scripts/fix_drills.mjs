// Pour chaque mot des exercices, garde le premier emplacement (sourate:verset) dont l'audio mot à mot existe sur quran.com
// et dont l'orthographe correspond (voyelles comprises). Réécrit js/data/drills.js. Lancé par GitHub Actions.
import { readFileSync, writeFileSync } from 'node:fs';
import { DRILLS, DRILL_VERSES } from '../js/data/drills.js';
import { skeleton } from '../js/data/lessons.js';
const strip = t => t.replace(/[ۖ-ٰۭـ\s]/g, '').replace(/ۡ/g, 'ْ');
const cache = {};
async function ok(s, a, ar) {
  const key = `${s}:${a}`;
  cache[key] ??= await (await fetch(`https://api.quran.com/api/v4/verses/by_key/${key}?words=true&word_fields=text_uthmani`)).json();
  const hit = cache[key].verse.words.filter(x => x.char_type_name === 'word').find(x => skeleton(x.text_uthmani) === skeleton(ar));
  if (!hit || strip(hit.text_uthmani) !== strip(ar)) return false;
  return (await fetch('https://audio.qurancdn.com/' + hit.audio_url, { method: 'HEAD' })).ok;
}
let fixed = 0, lost = 0;
for (const lec of Object.values(DRILLS)) for (const d of lec) {
  const keep = [];
  for (const w of d.words) {
    const places = [[w.s, w.a], ...(w.alts || [])];
    let good = null;
    for (const [s, a] of places) if (await ok(s, a, w.ar)) { good = [s, a]; break; }
    if (!good) { lost++; console.log('RETIRÉ', w.ar, places.join(' ')); continue; }
    if (good[0] !== w.s || good[1] !== w.a) { fixed++; console.log('DÉPLACÉ', w.ar, `${w.s}:${w.a} → ${good.join(':')}`); }
    keep.push({ s: good[0], a: good[1], ar: w.ar, tr: w.tr });
  }
  d.words = keep;
}
const src = readFileSync('js/data/drills.js', 'utf8').split('\n').slice(0, 2).join('\n');
writeFileSync('js/data/drills.js', `${src}\nexport const DRILLS = ${JSON.stringify(DRILLS)};\nexport const DRILL_VERSES = ${JSON.stringify(DRILL_VERSES)};\n`);
console.log(`déplacés ${fixed}, retirés ${lost}`);
