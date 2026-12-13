// Banc d'essai de tilawa (détection d'erreurs de récitation) — exécuté sur GitHub Actions, ne touche pas au site.
import { createTilawa, readWav } from '@tilawa/core/node';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';

const D = '/tmp/tw'; mkdirSync(D, { recursive: true });
const sh = (...a) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a]);
async function get(url, file) { if (existsSync(file)) return file; const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); writeFileSync(file, Buffer.from(await r.arrayBuffer())); return file; }
const pad = n => String(n).padStart(3, '0');
async function verse(rec, s, a) { return get(`https://everyayah.com/data/${rec}/${pad(s)}${pad(a)}.mp3`, `${D}/${rec}-${s}-${a}.mp3`); }
function concat(files, out) {
  const list = `${D}/list-${Math.random()}.txt`; writeFileSync(list, files.map(f => `file '${f}'`).join('\n'));
  sh('-f', 'concat', '-safe', '0', '-i', list, '-ar', '16000', '-ac', '1', out); return out;
}
function cut(src, parts, out) { // parts: [[from,to],…] en secondes, recollés
  const fl = parts.map(([a, b], i) => `[0:a]atrim=${a}:${b},asetpts=PTS-STARTPTS[p${i}]`).join(';') + ';' + parts.map((_, i) => `[p${i}]`).join('') + `concat=n=${parts.length}:v=0:a=1[o]`;
  sh('-i', src, '-filter_complex', fl, '-map', '[o]', '-ar', '16000', '-ac', '1', out); return out;
}
function splice(segs, out) { // segs: [[fichier, from, to],…]
  const ins = segs.flatMap(([f]) => ['-i', f]);
  const fl = segs.map(([, a, b], i) => `[${i}:a]atrim=${a}:${b},asetpts=PTS-STARTPTS,aresample=16000,aformat=channel_layouts=mono[p${i}]`).join(';') + ';' + segs.map((_, i) => `[p${i}]`).join('') + `concat=n=${segs.length}:v=0:a=1[o]`;
  sh(...ins, '-filter_complex', fl, '-map', '[o]', '-ar', '16000', '-ac', '1', out); return out;
}

// --- Audio de test ---
const cases = [];
for (const rec of ['Husary_128kbps', 'Alafasy_128kbps', 'Minshawy_Murattal_128kbps', 'Abdul_Basit_Murattal_192kbps']) {
  const v = []; for (let a = 1; a <= 4; a++) v.push(await verse(rec, 112, a));
  cases.push({ name: `${rec} · Al-Ikhlas propre`, wav: concat(v, `${D}/${rec}-112-clean.wav`), passage: { surah: 112, fromAyah: 1, toAyah: 4 }, expect: 'aucune' });
  const f = []; for (let a = 1; a <= 7; a++) f.push(await verse(rec, 1, a));
  cases.push({ name: `${rec} · Al-Fatiha propre`, wav: concat(f, `${D}/${rec}-1-clean.wav`), passage: { surah: 1, fromAyah: 1, toAyah: 7 }, expect: 'aucune' });
}
const H = []; for (let a = 1; a <= 4; a++) H.push(await verse('Husary_128kbps', 112, a));
cases.push({ name: 'Husary · verset 3 sauté', wav: concat([H[0], H[1], H[3]], `${D}/skip.wav`), passage: { surah: 112, fromAyah: 1, toAyah: 4 }, expect: 'verset 112:3 manquant' });
cases.push({ name: 'Husary · versets 2 et 3 inversés', wav: concat([H[0], H[2], H[1], H[3]], `${D}/swap.wav`), passage: { surah: 112, fromAyah: 1, toAyah: 4 }, expect: 'ordre faux' });

// Mots : minutage mot à mot de Husary (quran.com) pour couper / remplacer un mot
const qj = await (await fetch('https://api.qurancdn.com/api/qdc/audio/reciters/6/audio_files?chapter=112&segments=true')).json();
const af = qj.audio_files[0]; const ch = await get(af.audio_url, `${D}/husary-112-chapter.mp3`);
const seg = {}; for (const t of af.verse_timings) { const a = +t.verse_key.split(':')[1]; seg[a] = { from: t.timestamp_from / 1000, to: t.timestamp_to / 1000, w: Object.fromEntries(t.segments.filter(s => s.length >= 3).map(s => [s[0], [s[1] / 1000, s[2] / 1000]])) }; }
const end = seg[4].to;
// mot oublié : « ٱللَّهُ » (112:1 mot 3)
cases.push({ name: 'Husary · mot oublié (112:1 « Allahu »)', wav: cut(ch, [[seg[1].from, seg[1].w[3][0]], [seg[1].w[3][1], end]], `${D}/omit.wav`), passage: { surah: 112, fromAyah: 1, toAyah: 4 }, expect: 'omitted_word 112:1:3' });
// mot faux : 112:2 « ٱللَّهُ ٱلصَّمَدُ » → « ٱللَّهُ أَحَدٌ »
cases.push({ name: 'Husary · mot faux (112:2 « as-samad » → « ahad »)', wav: splice([[ch, seg[1].from, seg[2].w[1][1]], [ch, seg[1].w[4][0], seg[1].w[4][1]], [ch, seg[3].from, end]], `${D}/wrong.wav`), passage: { surah: 112, fromAyah: 1, toAyah: 4 }, expect: 'wrong_word 112:2:2' });
// mot ajouté : « أَحَدٌ » répété à la fin de 112:2
cases.push({ name: 'Husary · mot ajouté (« ahad » en trop après 112:2)', wav: splice([[ch, seg[1].from, seg[2].to], [ch, seg[1].w[4][0], seg[1].w[4][1]], [ch, seg[3].from, end]], `${D}/added.wav`), passage: { surah: 112, fromAyah: 1, toAyah: 4 }, expect: 'added_word après 112:2' });

// --- Moteur ---
const out = [];
for (const tier of ['lite', 'full']) {
  const t0 = performance.now();
  const tw = await createTilawa({ tier, telemetry: false });
  const load = Math.round(performance.now() - t0);
  out.push(`\n=== Modèle ${tier} — chargement ${load} ms — mémoire ${Math.round(process.memoryUsage().rss / 1e6)} Mo`);
  for (const pron of [false, true]) {
    out.push(`--- ${pron ? 'MÉMORISATION + PRONONCIATION' : 'MÉMORISATION seule'}`);
    for (const c of cases) {
      const { samples, sampleRate } = await readWav(c.wav);
      const s = tw.startMemorization(c.passage, { pronunciation: pron });
      const t1 = performance.now();
      for (let i = 0; i < samples.length; i += 4800) s.pushAudio(samples.subarray(i, i + 4800), sampleRate);
      await s.end();
      const ms = performance.now() - t1, dur = samples.length / sampleRate;
      const m = s.mistakes().map(x => `${x.errorClass}@${x.location ? [x.location.surah, x.location.ayah, x.location.word].join(':') : '?'}`);
      out.push(`${c.name} | attendu : ${c.expect} | trouvé : ${m.length ? m.join(', ') : 'aucune'} | ${dur.toFixed(1)} s d'audio en ${(ms / 1000).toFixed(1)} s`);
      s.dispose?.();
    }
  }
  await tw.dispose();
}
console.log(out.join('\n'));
writeFileSync('tilawa-results.txt', out.join('\n'));
