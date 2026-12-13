// Vérifie chaque mot d'exemple du cours de lecture contre le texte de quran.com :
// le mot existe bien dans son verset, son orthographe, et son audio mot à mot répond.
import { READING, skeleton } from '../js/data/lessons.js';
import { DRILL_VERSES } from '../js/data/drills.js';
const words = [];
for (const l of READING) for (const k of l.cards || []) {
  if (k.w) words.push([l.id, k.w]);
  if (k.nameW) words.push([l.id + ' (nom)', k.nameW]);
  for (const p of k.pair || []) words.push([l.id, p]);
  for (const d of k.drill || []) words.push([l.id + ' (exercice)', d]);
}
let bad = 0;
const cache = {};
for (const [id, w] of words) {
  const key = `${w.s}:${w.a}`;
  cache[key] ??= await (await fetch(`https://api.quran.com/api/v4/verses/by_key/${key}?words=true&word_fields=text_uthmani`)).json();
  const list = cache[key].verse.words.filter(x => x.char_type_name === 'word');
  const sk = skeleton(w.ar);
  const hit = list.find(x => skeleton(x.text_uthmani) === sk);
  if (!hit) { bad++; console.log(`ABSENT  ${id} ${key} «${w.ar}» verset: ${list.map(x => x.text_uthmani).join(' ')}`); continue; }
  const r = await fetch('https://audio.qurancdn.com/' + hit.audio_url, { method: 'HEAD' });
  const same = hit.text_uthmani === w.ar;
  if (!r.ok) bad++;
  console.log(`${r.ok ? 'OK' : 'AUDIO?'}${same ? '' : ' ORTHO'}  ${id} ${key}:${hit.position} «${w.ar}»${same ? '' : ` → «${hit.text_uthmani}»`} ${r.status}`);
}
console.log(`\n${words.length} mots vérifiés, ${bad} problème(s)`);
process.exit(bad ? 1 : 0);
