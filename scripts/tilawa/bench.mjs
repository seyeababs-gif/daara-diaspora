// Banc d'essai des réglages de « Réciter » : fausses alertes sur des récitations justes (20 récitateurs, son normal et
// « téléphone » bruité) et erreurs trouvées sur des récitations avec erreurs. Tourne sur GitHub Actions.
import { createTilawa, readWav } from '@tilawa/core/node';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
const D = '/tmp/bench'; mkdirSync(D, { recursive: true });
const ff = (...a) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a]);
const pad = n => String(n).padStart(3, '0');
async function get(url, f) { if (existsSync(f)) return f; const r = await fetch(url); if (!r.ok) throw new Error(r.status + ' ' + url); writeFileSync(f, Buffer.from(await r.arrayBuffer())); return f; }
const PHONE = 'highpass=f=250,lowpass=f=3800,volume=0.6';
function render(files, out, phone) {
  const list = `${out}.txt`; writeFileSync(list, files.map(f => `file '${f}'`).join('\n'));
  if (!phone) ff('-f', 'concat', '-safe', '0', '-i', list, '-ar', '16000', '-ac', '1', out);
  else ff('-f', 'concat', '-safe', '0', '-i', list, '-f', 'lavfi', '-i', 'anoisesrc=color=pink:amplitude=0.02:r=16000', '-filter_complex', `[0:a]aresample=16000,${PHONE}[v];[v][1:a]amix=inputs=2:duration=first:normalize=0`, '-ar', '16000', '-ac', '1', out);
  return out;
}
const RECS = ['Husary_128kbps', 'Alafasy_128kbps', 'Minshawy_Murattal_128kbps', 'Abdul_Basit_Murattal_192kbps', 'Abdurrahmaan_As-Sudais_192kbps', 'Ghamadi_40kbps',
  'Abdullah_Basfar_192kbps', 'Ayman_Sowaid_64kbps', 'Hudhaify_128kbps', 'Muhammad_Ayyoub_128kbps', 'Saood_ash-Shuraym_128kbps', 'MaherAlMuaiqly128kbps',
  'Yasser_Ad-Dussary_128kbps', 'Husary_Muallim_128kbps', 'Ibrahim_Akhdar_32kbps', 'Fares_Abbad_64kbps', 'Nasser_Alqatami_128kbps', 'aziz_alili_128kbps',
  'Abu_Bakr_Ash-Shaatree_128kbps', 'Hani_Rifai_192kbps'];
const PASSAGES = [[1, 1, 7], [112, 1, 4], [67, 1, 4], [103, 1, 3]];
const clean = [];
for (const rec of RECS) for (const [s, a0, a1] of PASSAGES) {
  try {
    const v = []; for (let a = a0; a <= a1; a++) v.push(await get(`https://everyayah.com/data/${rec}/${pad(s)}${pad(a)}.mp3`, `${D}/${rec}-${s}-${a}.mp3`));
    for (const phone of [false, true]) clean.push({ name: `${rec} ${s} ${phone ? 'tél' : ''}`, wav: render(v, `${D}/${rec}-${s}${phone ? '-p' : ''}.wav`, phone), passage: { surah: s, fromAyah: a0, toAyah: a1 } });
  } catch (e) { console.log('ignoré', rec, s, e.message); }
}
// Récitations avec erreurs : verset par verset (Husary, Alafasy, Minshawi), mot retiré au milieu ou verset sauté
const errs = [];
async function wordCut(rec, qdc, s, a, w, kind, a1) {
  const q = await (await fetch(`https://api.qurancdn.com/api/qdc/audio/reciters/${qdc}/audio_files?chapter=${s}&segments=true`)).json();
  const f = q.audio_files[0]; const src = await get(f.audio_url, `${D}/qdc${qdc}-${s}.mp3`);
  const T = Object.fromEntries(f.verse_timings.map(t => [+t.verse_key.split(':')[1], t]));
  const sg = n => T[a].segments.find(x => x[0] === n);
  const st = T[1].timestamp_from / 1000, en = T[a1].timestamp_to / 1000;
  let parts;
  if (kind === 'omit') parts = [[st, sg(w)[1] / 1000], [sg(w + 1)[1] / 1000, en]];
  else if (kind === 'skip') parts = [[st, T[a].timestamp_from / 1000], [T[a + 1].timestamp_from / 1000, en]];
  const out = [];
  for (const phone of [false, true]) {
    const o = `${D}/err-${qdc}-${s}-${a}-${w}-${kind}${phone ? '-p' : ''}.wav`;
    const fl = parts.map(([x, y], i) => `[0:a]atrim=${x}:${y},asetpts=PTS-STARTPTS[p${i}]`).join(';') + ';' + parts.map((_, i) => `[p${i}]`).join('') + `concat=n=${parts.length}:v=0:a=1,aresample=16000${phone ? ',' + PHONE : ''}[o]`;
    if (!phone) ff('-i', src, '-filter_complex', fl, '-map', '[o]', '-ac', '1', o);
    else ff('-i', src, '-f', 'lavfi', '-i', 'anoisesrc=color=pink:amplitude=0.02:r=16000', '-filter_complex', fl + ';[o][1:a]amix=inputs=2:duration=first:normalize=0[m]', '-map', '[m]', '-ac', '1', '-ar', '16000', o);
    out.push({ name: `${qdc} ${s}:${a}:${w} ${kind}${phone ? ' tél' : ''}`, wav: o, passage: { surah: s, fromAyah: 1, toAyah: a1 }, want: { ayah: a, kind } });
  }
  return out;
}
for (const qdc of [6, 7, 9]) {
  errs.push(...await wordCut('', qdc, 1, 5, 2, 'omit', 7));   // na'budu
  errs.push(...await wordCut('', qdc, 1, 7, 3, 'omit', 7));   // fin de Fatiha, mot du milieu
  errs.push(...await wordCut('', qdc, 1, 4, 0, 'skip', 7));   // verset 4 sauté
  errs.push(...await wordCut('', qdc, 67, 2, 4, 'omit', 4));
  errs.push(...await wordCut('', qdc, 112, 3, 0, 'skip', 4));
}
const SETTINGS = {
  'suivant/0.6': { confirm: { after: 'next-word' } },
  'délai/0.6': {},
  'délai/0.7': { minConfidence: 0.7 },
  'délai/0.8': { minConfidence: 0.8 },
};
const tw = await createTilawa({ tier: 'lite', telemetry: false });
const cache = new Map();
async function run(c, opt) {
  if (!cache.has(c.wav)) cache.set(c.wav, await readWav(c.wav));
  const { samples, sampleRate } = cache.get(c.wav);
  const s = tw.startMemorization(c.passage, opt);
  for (let i = 0; i < samples.length; i += 4800) s.pushAudio(samples.subarray(i, i + 4800), sampleRate);
  await s.end(); const m = s.mistakes(); s.dispose?.(); return m;
}
const lines = [];
for (const [k, opt] of Object.entries(SETTINGS)) {
  let fa = 0, faClips = [], hit = 0, miss = [];
  for (const c of clean) { const m = await run(c, opt); if (m.length) { fa += m.length; faClips.push(`${c.name}:${m.map(x => x.errorClass + '@' + x.location.ayah + ':' + x.location.word).join(',')}`); } }
  for (const c of errs) { const m = await run(c, opt); if (m.some(x => x.location?.ayah === c.want.ayah || x.location?.ayah === c.want.ayah + 1)) hit++; else miss.push(c.name); }
  lines.push(`\n=== ${k} : fausses alertes ${fa} sur ${clean.length} récitations justes | erreurs trouvées ${hit}/${errs.length}`);
  lines.push('  fausses : ' + (faClips.join(' | ') || 'aucune'));
  lines.push('  manquées : ' + (miss.join(' | ') || 'aucune'));
  console.log(lines.slice(-3).join('\n'));
}
writeFileSync('bench-results.txt', lines.join('\n'));
await tw.dispose();
