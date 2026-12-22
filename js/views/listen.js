// « Écoute animée » : la sourate est récitée d'un seul tenant (fichier complet du récitateur), le texte suit
// la voix mot à mot, avec la translittération, la traduction et la vraie mélodie de la voix.
// - Texte, translittération, traduction (Hamidullah) : API quran.com (v4).
// - Enregistrement complet et minutage de chaque mot : API audio de quran.com (qdc), sans coupure entre versets.
// - Mélodie : calculée à partir de l'enregistrement (scripts/pitch, YIN), en tons au-dessus de la note de base
//   du récitateur (la note sur laquelle il termine ses phrases), fichiers JSON dans le stockage Supabase.
import { plank } from '../lib/alluwa.js';
import { $, esc, toast, loader } from '../lib/dom.js';
import { surah, SURAHS } from '../data/surahs.js';
import { arabicDigits, loadToure, toureFullUrl, toureTiming, saveToureTiming, checkTourePin, BASMALA } from '../data/quran.js';
import { LANG } from '../lib/i18n.js';
import { modal } from '../lib/dom.js';
import { CONFIG } from '../config.js';
import { keepAwake } from '../lib/awake.js';

const QC = 'https://api.quran.com/api/v4';
const QDC = 'https://api.qurancdn.com/api/qdc/audio/reciters';
const PITCH = `${CONFIG.SUPABASE_URL}/storage/v1/object/public/quran-audio/pitch`;
export const LREC = [
  { id: 'minshawi', label: 'Mohamed Siddiq Al-Minshawi', qdc: 9 },
  { id: 'toure', label: 'Cheikh Mohamed El Hadi Touré', toure: true },
  { id: 'husary', label: 'Mahmoud Khalil Al-Husary', qdc: 6 },
  { id: 'husary_muallim', label: 'Al-Husary — mode enseignant (lent)', qdc: 12 },
  { id: 'minshawi_kids', label: 'Al-Minshawi — répétition pour enfants', qdc: 168 },
  { id: 'alafasy', label: 'Mishary Rashid Alafasy', qdc: 7 },
  { id: 'abdulbaset', label: 'Abdul Basit Abdus-Samad', qdc: 2 },
  { id: 'abdulbaset_mj', label: 'Abdul Basit Abdus-Samad (mujawwad)', qdc: 1 },
  { id: 'sudais', label: 'Abdur-Rahman As-Sudais', qdc: 3 },
  { id: 'shuraim', label: 'Saoud Ash-Shuraim', qdc: 10 },
  { id: 'shatri', label: 'Abu Bakr Ash-Shatri', qdc: 4 },
  { id: 'rifai', label: 'Hani Ar-Rifai', qdc: 5 },
  { id: 'dussary', label: 'Yasser Ad-Dussary', qdc: 97 },
  { id: 'tunaiji', label: 'Khalifa At-Tunaiji', qdc: 161 }
];
/** Étoile à n branches (khatam) : chemin SVG. */
const star = (r1, r2, n = 8, rot = 0) => Array.from({ length: n * 2 }, (_, i) => {
  const a = rot + Math.PI * i / n, rr = i % 2 ? r2 : r1;
  return `${i ? 'L' : 'M'}${(rr * Math.sin(a)).toFixed(2)} ${(-rr * Math.cos(a)).toFixed(2)}`;
}).join('') + 'Z';
// Rosace dorée derrière le verset : plusieurs étoiles et cercles, chaque couche tourne à son rythme.
const ROSE = `<svg class="lx-rose" id="lx-rose" viewBox="-100 -100 200 200" aria-hidden="true">
  <g class="r1"><circle r="96" /><path d="${star(92, 70, 16)}" /></g>
  <g class="r2"><path d="${star(78, 56, 8)}" /><path d="${star(78, 56, 8, Math.PI / 8)}" /></g>
  <g class="r3"><circle r="44" /><path d="${star(40, 28, 8)}" /><circle r="14" /></g>
</svg>`;
const MEDAL = `<svg viewBox="-50 -50 100 100" aria-hidden="true"><path d="${star(46, 34, 8)}" /><path d="${star(46, 34, 8, Math.PI / 8)}" opacity=".55" /><circle r="27" /></svg>`;
const memo = new Map();
const once = (key, fn) => { if (!memo.has(key)) memo.set(key, fn().catch(e => { memo.delete(key); throw e; })); return memo.get(key); };
const clean = t => String(t || '').replace(/<sup[^>]*>.*?<\/sup>/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

/** Texte : mots (arabe + translittération) et traduction de chaque verset. */
const loadText = n => once(`t${n}`, async () => {
  const out = [];
  for (let page = 1; page < 20; page++) {
    const r = await fetch(`${QC}/verses/by_chapter/${n}?words=true&word_fields=text_uthmani,transliteration&translations=${LANG === 'en' ? 20 : 31}&per_page=50&page=${page}`);
    if (!r.ok) throw new Error('texte');
    const d = await r.json();
    for (const v of d.verses) out.push({
      n: v.verse_number,
      words: v.words.filter(w => w.char_type_name === 'word').map(w => ({ ar: w.text_uthmani, tr: w.transliteration?.text || '', pos: w.position })),
      fr: clean(v.translations?.[0]?.text)
    });
    if (!d.pagination?.next_page) break;
  }
  return out;
});

/** Enregistrement complet + minutage (ms) de chaque verset et de chaque mot. */
const loadTiming = (n, rec) => rec.toure ? loadToureTiming(n) : once(`a${n}:${rec.id}`, async () => {
  const r = await fetch(`${QDC}/${rec.qdc}/audio_files?chapter=${n}&segments=true`);
  if (!r.ok) throw new Error('audio');
  const f = (await r.json()).audio_files?.[0];
  if (!f) throw new Error('audio');
  const verses = {};
  for (const t of f.verse_timings || []) {
    const vn = +String(t.verse_key).split(':')[1];
    const seg = {}, list = [];
    for (const s of t.segments || []) if (s.length >= 3) { const a = s[s.length - 2], b = s[s.length - 1]; if (!seg[s[0]]) seg[s[0]] = [a, b]; list.push([s[0], a, b]); }
    verses[vn] = { from: t.timestamp_from, to: t.timestamp_to, seg, list };
  }
  // Bornes des versets corrigées : chez certains récitateurs le premier mot commence avant le « début » officiel du verset,
  // et le verset suivant avant sa « fin » officielle. On ne coupe jamais un mot et on ne déborde jamais sur le verset suivant.
  const ks = Object.keys(verses).map(Number).sort((a, b) => a - b);
  for (const k of ks) { const v = verses[k]; if (v.list.length) v.from = Math.min(v.from, ...v.list.map(x => x[1])); }
  for (let i = 0; i < ks.length - 1; i++) { const v = verses[ks[i]]; v.to = Math.max(v.from + 1, Math.min(v.to, verses[ks[i + 1]].from)); }
  return { url: f.audio_url, verses };
});

/** Cheikh Touré : enregistrement complet + minutage des versets (automatique, à vérifier). Pas de minutage des mots. */
async function loadToureTiming(n) {
  const m = await loadToure(n);
  if (!Object.keys(m).length) throw new Error('minutage');
  const verses = {};
  for (const [k, t] of Object.entries(m)) verses[k] = { from: t.from * 1000, to: t.to * 1000, seg: {}, checked: t.checked };
  return { url: toureFullUrl(n), verses, toure: true };
}
/** Mots d'un verset répartis dans sa durée selon leur longueur (approximation pour Cheikh Touré). */
function approxWords(v, t) {
  const L = w => (w.ar.match(/[\u0621-\u064A\u0671]/g) || []).length || 1;
  const tot = v.words.reduce((a, w) => a + L(w), 0), dur = t.to - t.from;
  let x = t.from; t.seg = {};
  for (const w of v.words) { const d = dur * L(w) / tot; t.seg[w.pos] = [x, x + d]; x += d; }
}

/** Mélodie précalculée (peut ne pas exister encore pour une sourate). */
const loadPitch = (n, rec) => once(`p${n}:${rec.id}`, async () => {
  const r = await fetch(`${PITCH}/${rec.id}/${String(n).padStart(3, '0')}.json`);
  if (!r.ok) return null;
  return r.json();
});

export default async function listen(el, ctx, params) {
  // Tableau du mode live : #/ecoute/live/CODE[/N] ; piloté depuis le téléphone de l'enseignant.
  const liveCode = params[0] === 'live' ? String(params[1] || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) : null;
  if (liveCode) params = [params[2] || '1', `1-${surah(Math.min(114, Math.max(1, +params[2] || 1))).ayahs}`];
  if (!params[0]) { try { params = (localStorage.getItem('daara.listen.last') || '112').split('/'); } catch (e) { params = ['112']; } }
  const n = Math.min(114, Math.max(1, +params[0] || 112)), S = surah(n);
  const [a0, b0] = String(params[1] || '').split('-').map(Number);
  let from = a0 >= 1 && a0 <= S.ayahs ? a0 : 1;
  let to = b0 >= from && b0 <= S.ayahs ? b0 : a0 && !b0 ? from : Math.min(S.ayahs, from + 9);
  let rec = LREC.find(r => r.id === localStorage.getItem('daara.listen.rec')) || LREC[0];
  // Écriture affichée : 'both' (arabe + latin), 'ar' (arabe seul) ou 'lat' (latin seul, pour qui ne lit pas encore l'arabe)
  let scr = (() => { try { return localStorage.getItem('daara.listen.scr') || (localStorage.getItem('daara.listen.tr') === '0' ? 'ar' : 'both'); } catch (e) { return 'both'; } })();
  let showTr = scr === 'both', repeat = false;
  // Style : 'pl' (le verset s'écrit sur une alluwa) ou 'nuit' (lumière dorée sur fond sombre)
  const PL = () => sty === 'pl';
  // Le calame est facultatif (désactivé par défaut) : on l'active dans les options.
  let PENON = (() => { try { return localStorage.getItem('daara.listen.pen') === '1'; } catch (e) { return false; } })();
  let sty = (() => { try { return localStorage.getItem('daara.listen.sty') || 'pl'; } catch (e) { return 'pl'; } })();
  const SCR = [['both', 'Arabe + latin'], ['ar', 'Arabe seul'], ['lat', 'Latin seul']];
  const BASMALA_LAT = 'bismi llāhi r-raḥmāni r-raḥīm';
  const remember = () => { try { localStorage.setItem('daara.listen.last', `${n}/${from}-${to}`); } catch (e) { /* */ } };
  if (!liveCode) remember();

  el.className = 'lx-page';
  el.innerHTML = `<div class="lx${sty === 'pl' ? ' lx-pl' : ''}" id="lx">
    <canvas class="lx-amb" id="lx-amb" aria-hidden="true"></canvas>
    <div class="lx-glow" id="lx-glow"></div>
    ${ROSE}
    <div class="lx-sparks" id="lx-sparks" aria-hidden="true"></div>
    <div class="lx-pen" id="lx-pen" aria-hidden="true"><svg width="215" height="140" viewBox="-15 -20 215 140"><defs><linearGradient id="lxReed" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dcb57b"/><stop offset=".45" stop-color="#b8874a"/><stop offset="1" stop-color="#76491d"/></linearGradient></defs><g transform="rotate(28)"><path d="M0,0 L24,-5 L210,-7 Q219,-7 219,0 Q219,7 210,7 L24,5 Z" fill="url(#lxReed)"/><path d="M24,-5 L210,-7 Q219,-7 219,0" fill="none" stroke="#fff3d0" stroke-opacity=".5" stroke-width="1.1"/><g stroke="#5a3410" stroke-opacity=".55" stroke-width="1.5"><line x1="84" y1="-6" x2="84" y2="6"/><line x1="152" y1="-6.6" x2="152" y2="6.6"/></g><g stroke="#3a1e08" stroke-opacity=".18" stroke-width=".7"><line x1="28" y1="-2" x2="214" y2="-3"/><line x1="36" y1="2.4" x2="212" y2="3"/></g><path d="M0,0 L24,-5 L24,5 Z" fill="#c9a56e"/><path d="M0,0 L13,-2.8 L13,2.8 Z" fill="#120904"/><path d="M0,0 L24,-5 L24,0 Z" fill="#fff0cc" opacity=".35"/></g><circle r="2.6" fill="#0d0703"/></svg></div>
    <div class="lx-head">
      <button class="lx-back" id="lx-back" aria-label="Retour">←</button>
      <button class="lx-sty" id="lx-sty" type="button" aria-label="Style : planche ou nuit" title="Style : planche ou nuit">${sty === 'pl' ? '🌙' : '🪵'}</button>
      <div class="lx-title">SOURATE ${esc(S.name.toUpperCase())} · <span id="lx-range"></span></div>
      <div class="lx-ar ar">سورة ${esc(S.ar)}</div>
      <div class="lx-by">Récitation : <span id="lx-by"></span></div>
      <i class="lx-rule"></i>
    </div>
    <div class="lx-board${sty === 'pl' ? ' alluwa' : ''}" id="lx-board">
    <div class="lx-stage" id="lx-stage">${loader('', 'dark')}</div>
    <div class="lx-fr" id="lx-fr"></div>
    <div class="lx-pitch"><canvas id="lx-cv" aria-label="Mélodie de la voix"></canvas></div>
    <div class="lx-segs" id="lx-segs"></div>
    </div>
    <div class="lx-ctrl">
      <button class="lx-btn lx-sm" id="lx-zen" aria-label="Plein écran" title="Plein écran">⛶</button>
      <button class="lx-btn" id="lx-prev" aria-label="Verset précédent">⏮</button>
      <button class="lx-btn lx-play" id="lx-play" aria-label="Lecture">▶</button>
      <button class="lx-btn" id="lx-next" aria-label="Verset suivant">⏭</button>
      <button class="lx-btn lx-sm" id="lx-trq" aria-label="Écriture : arabe, latin" title="Écriture : arabe + latin, arabe seul, latin seul">Aa</button>
    </div>
    <div class="lx-opts">
      <select id="lx-sur" aria-label="Sourate">${SURAHS.map(x => `<option value="${x.num}" ${x.num === n ? 'selected' : ''}>${x.num}. ${esc(x.name)} · ${x.ar}</option>`).join('')}</select>
      <select id="lx-rec" aria-label="Récitateur">${LREC.map(r => `<option value="${r.id}" ${r.id === rec.id ? 'selected' : ''}>${esc(r.label)}${r.toure ? ' (à vérifier)' : ''}</option>`).join('')}</select>
      <label>Versets <select id="lx-from">${Array.from({ length: S.ayahs }, (_, i) => `<option ${i + 1 === from ? 'selected' : ''}>${i + 1}</option>`).join('')}</select>
        à <select id="lx-to">${Array.from({ length: S.ayahs }, (_, i) => `<option ${i + 1 === to ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>
      <label>Écriture <select id="lx-scr">${SCR.map(([k, l]) => `<option value="${k}" ${k === scr ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="lx-chk"><input type="checkbox" id="lx-rep"> En boucle</label>
      <label class="lx-chk" title="Style planche : un calame en bois écrit le verset"><input type="checkbox" id="lx-penon" ${PENON ? 'checked' : ''}> Calame qui écrit</label>
      <button class="lx-pill gold" id="lx-clip" type="button">🎬 Créer un extrait</button>
    </div>
    <div class="lx-mark" aria-hidden="true"><img src="assets/alkabirou-mark.png" alt=""><span><b>Alkabirou</b><small>Apprendre. Réciter. Mémoriser.</small></span></div>
    <div class="lx-cover" id="lx-cover" hidden></div>
    <p class="lx-note" id="lx-note"></p>
    <div class="lx-fix" id="lx-fix" hidden></div>
  </div>`;

  const audio = new Audio(); audio.preload = 'auto';
  const stage = $('#lx-stage', el), cv = $('#lx-cv', el), g = cv.getContext('2d');
  let text = [], tim = null, pitch = null, cur = 0, wordIx = -1, playing = false, raf = 0, alive = true, lastLine = -1, clipEnd = null;
  let breath = 0, lastSpark = -1, intro = false, ambRaf = 0;
  let liveRep = 0, liveGap = 0, gapOn = false, chan = null, unlocked = false;
  // écran allumé pendant la récitation, l'extrait et le live
  let playWake = null, modeWake = liveCode ? keepAwake() : null;
  // La basmala est récitée avant le verset 1 (sauf Al-Fatiha, où elle est le verset 1, et At-Tawba).
  const hasBasmala = () => from === 1 && n !== 1 && n !== 9 && (T(1)?.from ?? 0) > 1500;
  // Sinon on la fait réciter par le même récitateur, à partir de son enregistrement d'Al-Fatiha (verset 1 = basmala).
  const pre = new Audio(); pre.preload = 'auto';
  let preT = null, inPre = false, unlocking = false, skipPre = false;
  const needPre = () => !!preT && from === 1 && n !== 1 && n !== 9 && !hasBasmala();
  let preTimer = 0, preLive = false;
  /* iPhone : un lecteur audio ne peut démarrer seul (après un compte à rebours, après la basmala) que s'il a déjà été
     lancé une fois par un toucher. On « réveille » donc les deux lecteurs en silence au toucher qui lance l'extrait ou le live. */
  function unlockAudio() {
    for (const a of [audio, pre]) {
      if (a._ok || !a.paused || !a.src) continue;
      a._ok = true; a.muted = true;
      a.play().then(() => { if (!playing || (a === pre) !== inPre) a.pause(); }).catch(() => { a._ok = false; }).finally(() => { a.muted = false; });
    }
  }
  function endPre() { inPre = false; preLive = false; clearTimeout(preTimer); pre.pause(); }
  /* Basmala en cours ? Sinon on coupe tout de suite (jamais un mot d'Al-Fatiha) et la sourate enchaîne. */
  function preStep() {
    if (!inPre) return false;
    if (!preLive) return true; // la basmala est en train de démarrer
    if (!pre.ended && !pre.error && !pre.paused && pre.currentTime * 1000 < preT.end - 15) return true;
    pre.pause();
    if (unlocking) return true; // le lecteur de la sourate se prépare encore : un court silence
    endPre(); audio.currentTime = tStart();
    audio.play().catch(() => {
      skipPre = true; stop();
      if (clip) showCover('<div class="lx-cover-in"><span class="lx-cover-tap">Touchez pour continuer</span></div>', 'resume');
      else toast('Touchez ▶ pour continuer la récitation.');
    });
    return false;
  }
  // relais si l'écran est verrouillé ou l'onglet en arrière-plan (l'animation ne tourne plus)
  pre.addEventListener('timeupdate', () => { if (playing && inPre) preStep(); });
  pre.addEventListener('ended', () => { if (playing && inPre) preStep(); });
  const lx = $('#lx', el), sparks = $('#lx-sparks', el);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* Frise des versets : un segment par verset, le verset en cours se remplit. */
  function segs() {
    const box = $('#lx-segs', el), count = to - from + 1;
    box.classList.toggle('one', count > 40);
    box.innerHTML = count > 40 ? '<span><i id="lx-prog"></i></span>' : Array.from({ length: count }, (_, i) => `<span data-sv="${from + i}"><i></i></span>`).join('');
  }
  function progress(ms) {
    const box = $('#lx-segs', el);
    if (box.classList.contains('one')) { const span = (tEnd() - tStart()) || 1; $('#lx-prog', el).style.width = `${Math.max(0, Math.min(1, (ms / 1000 - tStart()) / span)) * 100}%`; return; }
    box.querySelectorAll('[data-sv]').forEach(sp => {
      const i = +sp.dataset.sv, t = T(i);
      const f = !t ? 0 : i < cur ? 1 : i > cur ? 0 : Math.max(0, Math.min(1, (ms - t.from) / Math.max(1, t.to - t.from)));
      sp.firstElementChild.style.width = `${f * 100}%`; sp.classList.toggle('on', i === cur);
    });
  }
  /* Étincelles dorées qui s'envolent du mot qui vient d'être récité. */
  function spark(w) {
    if (calm || !w || sparks.childElementCount > 40) return;
    const a = w.getBoundingClientRect(), b = lx.getBoundingClientRect();
    const x = a.left - b.left + a.width / 2, y = a.top - b.top + a.height * 0.4;
    for (let i = 0; i < 7; i++) {
      const d = document.createElement('i');
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, dist = 26 + Math.random() * 46;
      d.style.cssText = `left:${x + (Math.random() - 0.5) * a.width * 0.6}px;top:${y}px;--dx:${Math.cos(ang) * dist}px;--dy:${Math.sin(ang) * dist}px;--s:${0.5 + Math.random() * 0.9};animation-delay:${Math.random() * 90}ms`;
      sparks.appendChild(d); setTimeout(() => d.remove(), 1200);
    }
  }
  const note = t => { $('#lx-note', el).textContent = t || ''; };
  const V = i => text[i - 1];
  const T = i => tim?.verses[i];

  function header() {
    $('#lx-range', el).textContent = liveCode ? `${S.ayahs} VERSETS` : from === to ? `VERSET ${from}` : `VERSETS ${from} À ${to}`;
    $('#lx-by', el).textContent = rec.label + (rec.toure ? ' · minutage à vérifier' : '');
  }

  async function load() {
    header(); stop(true); stage.innerHTML = loader('', 'dark'); pitch = null; tim = null; cur = 0;
    try {
      [text, tim] = await Promise.all([loadText(n), loadTiming(n, rec)]);
    } catch (e) {
      stage.innerHTML = rec.toure
        ? '<p class="lx-note">Le minutage de Cheikh Touré pour cette sourate n\'est pas encore prêt. Choisissez un autre récitateur en attendant.</p>'
        : '<p class="lx-note">La récitation n\'a pas pu être chargée. Vérifiez la connexion, puis réessayez.</p>';
      $('#lx-fix', el).hidden = true;
      return;
    }
    if (!alive) return;
    audio.src = tim.url;
    preT = null; inPre = false; pre.pause();
    if (n !== 1 && n !== 9 && !hasBasmala()) {
      const r0 = rec;
      loadTiming(1, rec).then(f => {
        if (!alive || rec !== r0 || !f.verses[1]) return;
        const t = f.verses[1], nx = f.verses[2];
        let list = (t.list || []).filter(x => Number.isFinite(x[1]) && Number.isFinite(x[2]));
        // fin = dernier mot de la basmala + un souffle, jamais au-delà du début du verset 2
        const segEnd = list.length ? Math.max(...list.map(x => x[2])) + 250 : t.to;
        const end = Math.min(t.to, segEnd, nx ? nx.from - 40 : Infinity);
        // minutage incomplet (un seul segment, Cheikh Touré…) : les 4 mots se partagent la durée
        if (![1, 2, 3, 4].every(p => list.some(x => x[0] === p))) {
          const a = list.length ? Math.min(...list.map(x => x[1])) : t.from, d = (end - 250 - a) / 4;
          list = [0, 1, 2, 3].map(k => [k + 1, a + k * d, a + (k + 1) * d]);
        }
        preT = { from: t.from, end, list }; pre.src = f.url;
      }).catch(() => {});
    }
    note('');
    if (tim.toure) {
      for (const [k, t] of Object.entries(tim.verses)) { const v = V(+k); if (v) approxWords(v, t); }
      note('Cheikh Touré : le début et la fin de chaque verset ont été trouvés automatiquement et sont à vérifier. Le mot surligné est approximatif.');
    }
    drawFix();
    loadPitch(n, rec).then(p => { if (alive) { pitch = p; if (!p && tim?.toure) return paint(); if (p) { const v = p.t.filter(x => x != null).map(x => x / 20).sort((a, b) => a - b); p.hi = Math.ceil(v[Math.floor(v.length * 0.98)] || 4) + 0; } if (!p) note('La mélodie de cette sourate est en cours de préparation : le texte suit déjà la voix mot à mot.'); paint(); } }).catch(() => {});
    segs(); showVerse(from, true); progress((T(from)?.from ?? 0));
    paint(); liveState();
  }

  /* ---------- Affichage du verset : arrivée en douceur, surligneur doré qui glisse de mot en mot ---------- */
  const wordsHTML = v => v.words.map((w, k) => scr === 'lat'
      ? `<span class="lx-w" data-k="${k}" style="--d:${Math.min(k, 24) * 45}ms"><span class="lx-a lx-l">${esc(w.tr || w.ar)}<span class="lx-f" aria-hidden="true">${esc(w.tr || w.ar)}</span></span></span>`
      : `<span class="lx-w" data-k="${k}" style="--d:${Math.min(k, 24) * 45}ms"><span class="ar lx-a">${w.ar}<span class="lx-f" aria-hidden="true">${w.ar}</span></span>${showTr ? `<small>${esc(w.tr)}</small>` : ''}</span>`).join('')
    + `<span class="lx-num" style="--d:${Math.min(v.words.length, 24) * 45}ms">${MEDAL}<b class="${scr === 'lat' ? 'lx-nl' : 'ar'}">${scr === 'lat' ? v.n : arabicDigits(v.n)}</b></span>`;
  const vcls = () => scr === 'lat' ? 'lat' : 'ar';
  function showVerse(i, instant = false) {
    if (i === cur && !instant) return;
    cur = i; wordIx = -1; lastSpark = -1; intro = false; lx.classList.remove('lx-open', 'lx-end');
    const v = V(i); if (!v) return;
    // Seul le verset récité est affiché : la mélodie reste visible sur le même écran.
    const size = v.words.length > 14 ? 'xl' : v.words.length > 8 ? 'l' : '';
    stage.innerHTML = `<div class="lx-v on ${vcls()} ${size} ${instant ? '' : 'enter'}" id="lx-cur"><i class="lx-hl" id="lx-hl"></i>${wordsHTML(v)}</div>`;
    stage.scrollTop = 0; lastLine = -1;
    drawFix?.();
    const fr = $('#lx-fr', el);
    fr.classList.remove('in'); void fr.offsetWidth;
    fr.innerHTML = v.fr ? `« ${esc(v.fr)} »<small>Traduction : Muhammad Hamidullah · ${n}:${v.n}</small>` : '';
    fr.classList.add('in');
    liveState();
  }
  /* Ouverture : la basmala s'affiche pendant que le récitateur la prononce. */
  function showIntro() {
    if (intro) return;
    intro = true; cur = 0;
    const bw = scr === 'lat' ? BASMALA_LAT.split(' ') : BASMALA.split(' ');
    stage.innerHTML = `<div class="lx-v on ${vcls()} lx-basmala enter" id="lx-cur"><i class="lx-hl" id="lx-hl"></i>${bw.map((w, k) => `<span class="lx-w" data-k="${k}" style="--d:${k * 160}ms"><span class="${scr === 'lat' ? 'lx-l' : 'ar'} lx-a">${w}<span class="lx-f" aria-hidden="true">${w}</span></span></span>`).join('')}</div>`;
    const fr = $('#lx-fr', el); fr.classList.remove('in'); void fr.offsetWidth;
    fr.innerHTML = '« Au nom d\'Allah, le Tout Miséricordieux, le Très Miséricordieux »'; fr.classList.add('in');
    lx.classList.add('lx-open');
  }
  /* Final : « Ṣadaqa Allāhu al-ʿAẓīm », la rosace s'épanouit. */
  const sadaq = () => scr === 'lat' ? '<div class="lx-sadaq lx-l">ṣadaqa llāhu l-ʿaẓīm</div>' : '<div class="ar lx-sadaq">صَدَقَ ٱللَّهُ ٱلْعَظِيمُ</div>';
  function finale() {
    const whole = to === S.ayahs, nx = n < 114 ? surah(n + 1) : null;
    lx.classList.add('lx-end');
    if (clip || liveCode) {
      if (liveCode) { stage.innerHTML = `<div class="lx-final">${sadaq()}<p>${esc(S.name)}</p></div>`; $('#lx-fr', el).innerHTML = ''; liveState(); return; }
      stage.innerHTML = `<div class="lx-final">${sadaq()}<p>${esc(S.name)} · ${from === to ? `verset ${from}` : `versets ${from} à ${to}`}</p></div>`;
      $('#lx-fr', el).innerHTML = '';
      coverT = setTimeout(() => showCover('<div class="lx-cover-in mini"><b>Extrait terminé</b><span>Arrêtez l\'enregistrement d\'écran, puis touchez ici pour revenir.</span></div>', 'done'), 4500);
      return;
    }
    stage.innerHTML = `<div class="lx-final">${sadaq()}
      <p>${whole ? `Fin de la sourate ${esc(S.name)}` : `Fin de l'écoute · versets ${from} à ${to}`}</p>
      <div class="lx-final-b"><button class="lx-pill" id="lx-again">↺ Réécouter</button>
      ${whole ? (nx ? `<a class="lx-pill gold" href="#/ecoute/${nx.num}">Sourate suivante : ${esc(nx.name)} →</a>` : '') : `<a class="lx-pill gold" href="#/ecoute/${n}/${to + 1}-${Math.min(S.ayahs, to + 10)}">Continuer : versets ${to + 1} à ${Math.min(S.ayahs, to + 10)} →</a>`}</div></div>`;
    $('#lx-fr', el).innerHTML = '';
    $('#lx-again', el).onclick = () => { lx.classList.remove('lx-end'); audio.currentTime = tStart(); cur = 0; showVerse(from, true); start(); };
  }
  // Le calame en bois : sa pointe suit l'encre qui remplit le mot récité (de droite à gauche en arabe).
  function pen(w, frac) {
    const pn = $('#lx-pen', el); if (!pn) return;
    if (!PL() || !PENON || !w) { pn.classList.remove('on'); return; }
    const a = w.firstElementChild.getBoundingClientRect(), L = lx.getBoundingClientRect(), f = Math.max(0, Math.min(1, frac || 0));
    const x = (scr === 'lat' ? a.left + f * a.width : a.right - f * a.width) - L.left, y = a.top + a.height * (scr === 'lat' ? .78 : .7) - L.top;
    pn.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; pn.classList.add('on');
  }
  function moveHighlight(k, frac) {
    const box = $('#lx-cur', el), hl = $('#lx-hl', el); if (!box || !hl) return;
    const ws = box.querySelectorAll('.lx-w');
    ws.forEach((w, j) => {
      w.classList.toggle('past', j < k); w.classList.toggle('cur', j === k);
      const a = w.firstElementChild;
      if (j === k) a.style.setProperty('--p', `${Math.round(frac * 100)}%`); else a.style.removeProperty('--p');
    });
    if (k !== lastSpark) { if (lastSpark >= 0 && k > lastSpark) spark(ws[lastSpark]); lastSpark = k; }
    if (k === ws.length - 1 && frac > 0.85 && !box.classList.contains('done')) box.classList.add('done');
    const w = ws[k];
    pen(w, frac);
    if (!w) { hl.style.opacity = 0; return; }
    // verset long : la zone de texte défile toute seule pour garder la ligne récitée au centre
    if (w.offsetTop !== lastLine) {
      lastLine = w.offsetTop;
      const target = w.offsetTop - (stage.clientHeight - w.offsetHeight) / 2;
      stage.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
    }
    hl.style.opacity = 1;
    // position dans la mise en page (insensible aux animations et au défilement)
    hl.style.transform = `translate(${w.offsetLeft}px, ${w.offsetTop}px)`;
    hl.style.width = `${w.offsetWidth}px`; hl.style.height = `${w.offsetHeight}px`;
  }

  /* ---------- Lecture continue : un seul fichier, le texte suit le temps ---------- */
  const tStart = () => (hasBasmala() ? 0 : (T(from)?.from ?? 0)) / 1000;
  const tEnd = () => (T(to)?.to ?? audio.duration * 1000) / 1000;
  function stop(silent = false) {
    playWake?.(); playWake = null;
    clipEnd = null; playing = false; liveRep = 0; gapOn = false; clearTimeout(liveGap); audio.pause(); endPre(); cancelAnimationFrame(raf);
    const b = $('#lx-play', el); if (b) { b.textContent = '▶'; b.classList.remove('on'); }
    if (!silent) paint();
  }
  async function start() {
    dispatchEvent(new Event('alk:engaged'));   // il écoute : bon moment pour proposer l'application
    if (!tim) return;
    const t = audio.currentTime;
    lx.classList.remove('lx-end');
    if (!cur) cur = from;
    if (!(t >= tStart() && t < tEnd() - 0.05)) audio.currentTime = cur === from ? tStart() : T(cur)?.from / 1000 || tStart();
    playing = true; playWake ||= keepAwake(); $('#lx-play', el).textContent = '⏸'; $('#lx-play', el).classList.add('on');
    const usePre = !skipPre && needPre() && clipEnd == null && cur === from && Math.abs(audio.currentTime - tStart()) < 0.06;
    skipPre = false;
    if (usePre) {
      inPre = true; pre.currentTime = preT.from / 1000; showIntro();
      // Sur iPhone, chaque lecteur audio doit être lancé une première fois par le toucher de l'utilisateur :
      // on « réveille » en silence celui de la sourate en même temps que la basmala, sinon il refuse de démarrer après.
      unlocking = true; audio.muted = true;
      audio.play().then(() => audio.pause()).catch(() => {}).finally(() => { audio.muted = false; audio.currentTime = tStart(); unlocking = false; });
      try { await pre.play(); } catch (e) { inPre = false; stop(); toast('Touchez ▶ pour lancer la récitation.'); return; }
      if (!inPre) return;
      preLive = true; clearTimeout(preTimer);
      preTimer = setTimeout(function again() { if (playing && preStep()) preTimer = setTimeout(again, 30); }, Math.max(0, preT.end - 15 - pre.currentTime * 1000));
      tick(); return;
    }
    try { await audio.play(); } catch (e) { stop(); toast('Touchez ▶ pour lancer la récitation.'); return; }
    tick();
  }
  function tick() {
    cancelAnimationFrame(raf);
    const step = () => {
      if (!playing) return;
      if (inPre) {
        if (!audio.paused && !unlocking) endPre();
        else if (preStep()) {
          showIntro();
          const pm = pre.currentTime * 1000; let hit = null; for (const it of preT.list) if (pm >= it[1]) hit = it;
          if (hit) moveHighlight(hit[0] - 1, Math.min(1, (pm - hit[1]) / Math.max(1, hit[2] - hit[1])));
          raf = requestAnimationFrame(step); return;
        }
      }
      const ms = audio.currentTime * 1000;
      if (gapOn) { raf = requestAnimationFrame(step); return; }
      if (clipEnd != null && ms / 1000 >= clipEnd) {
        if (liveRep > 0) {
          // pause de 1,2 s puis le même verset recommence (une seule fois par répétition)
          liveRep--; gapOn = true; const back = T(cur).from / 1000; audio.pause();
          liveGap = setTimeout(() => { if (!alive || !playing) { gapOn = false; return; } audio.currentTime = back; gapOn = false; audio.play().catch(() => {}); }, 1200);
          raf = requestAnimationFrame(step); return;
        }
        clipEnd = null; stop(); liveState(); return;
      }
      if (ms / 1000 >= tEnd()) {
        if (repeat) { audio.currentTime = tStart(); showVerse(from); }
        else { stop(); progress(tEnd() * 1000 + 1); finale(); return; }
      }
      if (hasBasmala() && ms < T(1).from - 120) { showIntro(); progress(T(1).from); paint(); raf = requestAnimationFrame(step); return; }
      if (intro) { intro = false; cur = 0; showVerse(1); }
      let vi = cur;
      // un verset joué seul (live, correction) reste affiché du début à la fin
      if (clipEnd == null) for (let i = from; i <= to; i++) { const t = T(i); if (t && ms >= t.from && ms < t.to) { vi = i; break; } }
      if (vi !== cur) showVerse(vi);
      const t = T(cur), v = V(cur);
      if (t && v) {
        let k = -1, frac = 0;
        if (t.list?.length) {
          // dernier mot commencé (gère aussi les mots répétés)
          let hit = null; for (const it of t.list) if (ms >= it[1]) hit = it;
          if (hit) { k = v.words.findIndex(w => w.pos === hit[0]); frac = Math.min(1, (ms - hit[1]) / Math.max(1, hit[2] - hit[1])); }
        } else v.words.forEach((w, j) => { const sg = t.seg[w.pos]; if (sg && ms >= sg[0]) { k = j; frac = Math.min(1, (ms - sg[0]) / Math.max(1, sg[1] - sg[0])); } });
        wordIx = k; moveHighlight(k, frac);
      }
      progress(ms);
      paint();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  audio.addEventListener('ended', () => { if (playing && repeat) { audio.currentTime = tStart(); audio.play(); } else if (playing) { stop(); finale(); } else stop(); });

  /* ---------- Mélodie : fenêtre qui défile, passé en doré, à venir en gris, curseur au centre ---------- */
  function paint() {
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const now = tim ? audio.currentTime || tStart() : 0;
    const top = 16, bottom = H - 28, lo = -1, hi = Math.max(5, pitch?.hi || 0), y = tn => bottom - ((Math.max(lo, Math.min(hi, tn)) - lo) / (hi - lo)) * (bottom - top);
    g.font = '10px system-ui, sans-serif'; g.textBaseline = 'middle';
    for (let tn = 0; tn <= hi - 1; tn++) {
      g.strokeStyle = tn ? (PL() ? '#1c140c1c' : '#ffffff12') : (PL() ? '#7a4a1c99' : '#e0a52680'); g.setLineDash(tn ? [] : [5, 5]); g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, y(tn)); g.lineTo(W, y(tn)); g.stroke();
      g.fillStyle = tn ? (PL() ? '#3a2412b3' : '#ffffff80') : (PL() ? '#7a4a1c' : '#e0a526cc');
      g.fillText(tn ? `+${tn} ton${tn > 1 ? 's' : ''}` : 'Note de base', 6, y(tn) - 7);
    }
    g.setLineDash([]);
    const span = W < 500 ? 5 : 8, cx = W * 0.5, px = s => cx + (s - now) * (W / span);
    const v = V(cur), t = T(cur);
    if (v && t) {
      g.textAlign = 'center';
      let lastX = -1e9;
      v.words.forEach((w, j) => {
        const sg = t.seg[w.pos]; if (!sg) return;
        const x = px((sg[0] + sg[1]) / 2000); if (x < 24 || x > W - 24) return;
        if (Math.abs(x - lastX) < 56 && j !== wordIx) return; lastX = x;
        g.fillStyle = j === wordIx ? (PL() ? '#0e4d3c' : '#e0a526') : (PL() ? '#3a24129e' : '#ffffff70'); g.font = j === wordIx ? '600 11px system-ui, sans-serif' : '11px system-ui, sans-serif';
        g.fillText(w.tr, x, H - 11);
      });
      g.textAlign = 'left'; g.font = '10px system-ui, sans-serif';
    }
    g.strokeStyle = PL() ? '#1c140c40' : '#ffffff40'; g.beginPath(); g.moveTo(cx, top - 8); g.lineTo(cx, bottom + 6); g.stroke();
    if (!pitch) return;
    const st = pitch.step, a = Math.max(0, Math.floor((now - span / 2 - 0.5) / st)), b = Math.min(pitch.t.length, Math.ceil((now + span / 2 + 0.5) / st));
    const curve = (past) => {
      g.beginPath(); let on = false, prev = null;
      for (let i = a; i < b; i++) {
        const s = i * st, raw = pitch.t[i];
        if ((past && s > now) || (!past && s < now - st)) { on = false; prev = null; continue; }
        if (raw == null) { on = false; prev = null; continue; }
        const tn = raw / 20, x = px(s), yy = y(tn);
        if (on && prev != null && Math.abs(tn - prev) < 1.5) g.lineTo(x, yy); else { g.moveTo(x, yy); on = true; }
        prev = tn;
      }
      g.stroke();
    };
    // Voile doré sous la partie déjà chantée : chaque phrase devient une vague de lumière.
    const area = () => {
      let open = false, x0 = 0, prev = null, lastX = 0;
      const close = () => { if (open) { g.lineTo(lastX, bottom); g.lineTo(x0, bottom); g.closePath(); g.fill(); open = false; } };
      for (let i = a; i < b; i++) {
        const s = i * st, raw = pitch.t[i];
        if (s > now || raw == null || (prev != null && Math.abs(raw / 20 - prev) >= 1.5)) { close(); prev = raw == null || s > now ? null : raw / 20; if (raw == null || s > now) continue; }
        const x = px(s), yy = y(raw / 20);
        if (!open) { g.beginPath(); g.moveTo(x, bottom); g.lineTo(x, yy); x0 = x; open = true; } else g.lineTo(x, yy);
        lastX = x; prev = raw / 20;
      }
      close();
    };
    const fillG = g.createLinearGradient(0, top, 0, bottom); fillG.addColorStop(0, PL() ? '#0e4d3c40' : '#e0a52655'); fillG.addColorStop(1, PL() ? '#0e4d3c00' : '#e0a52600');
    g.fillStyle = fillG; area();
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.strokeStyle = PL() ? '#1c140c3d' : '#ffffff38'; g.lineWidth = 1.6; g.setLineDash([2, 5]); curve(false); g.setLineDash([]);
    const lineG = g.createLinearGradient(0, 0, cx, 0); if (PL()) { lineG.addColorStop(0, '#0e4d3c00'); lineG.addColorStop(0.35, '#0e4d3c'); lineG.addColorStop(1, '#1c140c'); } else { lineG.addColorStop(0, '#e0a52600'); lineG.addColorStop(0.35, '#e0a526'); lineG.addColorStop(1, '#ffe7a3'); }
    g.strokeStyle = lineG; g.lineWidth = 3.5; g.shadowColor = PL() ? '#0e4d3c' : '#e0a526'; g.shadowBlur = PL() ? 0 : 14; curve(true); g.shadowBlur = 0; g.lineWidth = 1;
    const fi = Math.round(now / st), here = pitch.t[fi] ?? pitch.t[fi - 1] ?? pitch.t[fi - 2];
    const glow = $('#lx-glow', el);
    const target = here != null && playing ? 0.35 + Math.max(0, Math.min(1, here / 20 / Math.max(3, hi - 1))) * 0.65 : 0;
    breath += (target - breath) * 0.12;
    lx.style.setProperty('--br', breath.toFixed(3));
    if (here != null) {
      // tête lumineuse avec halo qui pulse sur la voix
      const hy = y(here / 20), rg = g.createRadialGradient(cx, hy, 0, cx, hy, 22);
      rg.addColorStop(0, PL() ? '#0e4d3c55' : '#fff3c4cc'); rg.addColorStop(1, PL() ? '#0e4d3c00' : '#e0a52600');
      g.fillStyle = rg; g.beginPath(); g.arc(cx, hy, 22, 0, Math.PI * 2); g.fill();
      g.fillStyle = PL() ? '#0e4d3c' : '#fff8e1'; g.shadowColor = '#e0a526'; g.shadowBlur = PL() ? 0 : 18;
      g.beginPath(); g.arc(cx, hy, 5.5, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
      if (glow) glow.style.opacity = playing ? String(0.35 + breath * 0.5) : '0.25';
    } else if (glow) glow.style.opacity = '0.2';
  }

  /* ---------- Créer un extrait pour TikTok / Instagram : cadre vertical 9:16, sans boutons ---------- */
  let clip = false, coverT = 0;
  const cover = $('#lx-cover', el);
  const showCover = (html, cls = '') => { cover.className = 'lx-cover ' + cls; cover.innerHTML = html; cover.hidden = false; };
  // En extrait vidéo, le titre de la sourate s'écrit sur la planche : l'alluwa prend toute la hauteur.
  function headIn() {
    const hd = $('.lx-head', el), bd = $('#lx-board', el); if (!hd || !bd) return;
    const anchor = bd.parentElement?.classList.contains('alluwa-w') ? bd.parentElement : bd;
    if (PL() && document.body.classList.contains('lx-clip')) { if (hd.parentElement !== bd) bd.prepend(hd); }
    else if (hd.parentElement === bd) anchor.before(hd);
  }
  function clipOn(a, b, opt) {
    clip = true; modeWake ||= keepAwake();
    $('#lx-from', el).value = a; $('#lx-to', el).value = b; setRange();
    if (opt.scr && opt.scr !== scr) setScr(opt.scr, false);
    document.body.classList.add('lx-clip'); lx.classList.toggle('lx-nofr', !opt.fr); headIn();
    try { document.documentElement.requestFullscreen?.().catch(() => {}); } catch (e) { /* iPhone */ }
    setTimeout(onResize, 300);
    showCover(`<div class="lx-cover-in"><b>Prêt à filmer</b>
      <ol><li>Lancez l'<b>enregistrement d'écran</b> de votre téléphone.</li><li>Revenez ici et <b>touchez l'écran</b> : un compte à rebours démarre, puis la récitation.</li><li>À la fin, arrêtez l'enregistrement et coupez le début dans votre galerie.</li></ol>
      <span class="lx-cover-tap">Touchez pour démarrer</span><button class="lx-pill" data-quit>Annuler</button></div>`, 'ready');
  }
  function clipOff() {
    clip = false; if (!liveCode) { modeWake?.(); modeWake = null; } clearTimeout(coverT); cover.hidden = true; stop(true);
    document.body.classList.remove('lx-clip'); lx.classList.remove('lx-nofr', 'lx-end'); headIn();
    try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) { /* */ }
    cur = 0; showVerse(from, true); progress(T(from)?.from ?? 0); setTimeout(onResize, 300);
  }
  function countdown(k = 3) {
    if (!clip) return;
    if (k === 0) { cover.hidden = true; audio.currentTime = tStart(); cur = 0; showVerse(from, true); start(); return; }
    showCover(`<div class="lx-count">${k}</div>`, 'count');
    coverT = setTimeout(() => countdown(k - 1), 900);
  }
  cover.addEventListener('click', e => {
    e.stopPropagation();
    if (e.target.closest('[data-quit]')) return clipOff();
    if (cover.classList.contains('ready')) { unlockAudio(); countdown(); }
    else if (cover.classList.contains('resume')) { cover.hidden = true; start(); }
    else if (cover.classList.contains('done')) clipOff();
  });
  // Pendant l'extrait, un toucher fait apparaître « Quitter » quelques secondes (rien d'autre n'est affiché).
  lx.addEventListener('click', e => {
    if (!clip || !cover.hidden || liveCode) return;
    showCover('<div class="lx-cover-in mini"><button class="lx-pill" data-quit>Quitter l\'extrait</button></div>', 'mini');
    clearTimeout(coverT); coverT = setTimeout(() => { if (cover.classList.contains('mini')) cover.hidden = true; }, 2500);
  });
  $('#lx-clip', el).onclick = async e => {
    e.stopPropagation();
    if (!tim) return toast('La récitation n\'est pas encore chargée.');
    const opts = Array.from({ length: S.ayahs }, (_, i) => i + 1);
    const a0 = cur || from, b0 = Math.min(S.ayahs, a0 + 2);
    const res = await modal({
      title: '🎬 Créer un extrait',
      body: `<p class="mut">Une vidéo verticale (9:16) pour TikTok, Instagram ou WhatsApp : le texte animé, la mélodie et le logo Alkabirou. Gardez l'extrait court : 1 à 5 versets.</p>
        <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap">Versets <select id="cf" style="width:auto">${opts.map(i => `<option ${i === a0 ? 'selected' : ''}>${i}</option>`).join('')}</select>
          à <select id="ct" style="width:auto">${opts.map(i => `<option ${i === b0 ? 'selected' : ''}>${i}</option>`).join('')}</select></div>
        <p class="small mut" style="margin:6px 0">Récitateur : ${esc(rec.label)}${rec.toure ? ' (minutage à vérifier ; demandez l\'accord de la famille avant de publier)' : ''}</p>
        <label class="row" style="gap:8px"><input type="checkbox" id="cfr" checked> Afficher la traduction</label>
        <label class="row" style="gap:8px;align-items:center">Écriture <select id="cscr" style="width:auto">${SCR.map(([k, l]) => `<option value="${k}" ${k === scr ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`,
      actions: [{ label: 'Annuler', value: null, ghost: true }, { label: 'Préparer l\'extrait', value: ov => ({ a: +ov.querySelector('#cf').value, b: +ov.querySelector('#ct').value, fr: ov.querySelector('#cfr').checked, scr: ov.querySelector('#cscr').value }) }]
    });
    if (!res) return;
    clipOn(res.a, Math.max(res.a, res.b), res);
  };

  /* ---------- Mode live : ce tableau obéit à la télécommande (téléphone de l'enseignant) ---------- */
  function liveState() {
    if (!chan) return;
    const v = V(cur);
    chan.send({ t: 'state', n, rec: rec.id, cur, ayahs: S.ayahs, playing, ready: !!tim, sound: unlocked, tr: showTr, scr, fr: !lx.classList.contains('lx-nofr'),
      words: v ? v.words.map(w => [w.ar, w.tr]) : [] });
  }
  function liveCmd(m) {
    if (m.t === 'hello') return liveState();
    if (!tim) return;
    if (m.t === 'load') {
      if (m.rec && m.rec !== rec.id) { try { localStorage.setItem('daara.listen.rec', m.rec); } catch (e) { /* */ } }
      if (+m.n !== n || (m.rec && m.rec !== rec.id)) { location.hash = `#/ecoute/live/${liveCode}/${+m.n}`; return; }
    }
    if (m.t === 'opt') {
      if (typeof m.fr === 'boolean') lx.classList.toggle('lx-nofr', !m.fr);
      if (m.scr && m.scr !== scr) setScr(m.scr, false);
      else if (typeof m.tr === 'boolean' && m.tr !== showTr && scr !== 'lat') setScr(m.tr ? 'both' : 'ar', false);
      return liveState();
    }
    if (m.t === 'verse') { stop(true); lx.classList.remove('lx-end'); cur = 0; showVerse(Math.max(1, Math.min(S.ayahs, +m.i)), true); paint(); return; }
    if (m.t === 'word') { if (!playing) { moveHighlight(+m.k, 1); if (+m.k >= 0) spark(stage.querySelectorAll('.lx-w')[+m.k]); } return; }
    if (m.t === 'play') {
      const i = Math.max(1, Math.min(S.ayahs, +m.i || cur || 1)), t = T(i); if (!t) return;
      stop(true); lx.classList.remove('lx-end'); from = 1; to = S.ayahs;
      cur = 0; showVerse(i, true); audio.currentTime = t.from / 1000; clipEnd = t.to / 1000; liveRep = Math.max(0, (+m.reps || 1) - 1);
      start().then(liveState); return;
    }
    if (m.t === 'range') {
      stop(true); lx.classList.remove('lx-end');
      from = Math.max(1, Math.min(S.ayahs, +m.a)); to = Math.max(from, Math.min(S.ayahs, +m.b));
      cur = 0; showVerse(from, true); audio.currentTime = tStart(); start().then(liveState); return;
    }
    if (m.t === 'stop') { stop(); liveState(); }
  }
  if (liveCode) {
    document.body.classList.add('lx-clip', 'lx-live'); setTimeout(headIn);
    // Le navigateur de l'ordinateur n'autorise le son qu'après un clic : on le demande une fois.
    showCover(`<div class="lx-cover-in"><b>Tableau du live</b>
      <div class="lx-code">${esc(liveCode)}</div>
      <ol><li>Sur votre téléphone, ouvrez Alkabirou → <b>Live TikTok</b> → <b>Télécommande</b> et entrez ce code.</li>
      <li>Dans TikTok LIVE Studio, ajoutez une <b>capture de fenêtre</b> sur ce navigateur.</li></ol>
      <span class="lx-cover-tap">Cliquez ici pour activer le son</span></div>`, 'ready live');
    cover.onclick = e => {
      e.stopPropagation();
      unlockAudio();
      unlocked = true; cover.hidden = true; liveState();
    };
    chan = ctx.api.classChannel('live-' + liveCode, liveCmd, () => {});
  }

  /* ---------- Poussière de lumière : monte doucement, s'anime quand la voix s'élève ---------- */
  const amb = $('#lx-amb', el), ag = amb.getContext('2d');
  const motes = Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.8, v: 0.2 + Math.random() * 0.8, p: Math.random() * 6.28 }));
  function ambient() {
    if (!alive) return;
    ambRaf = requestAnimationFrame(ambient);
    if (document.hidden) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = amb.clientWidth, H = amb.clientHeight; if (!W || !H) return;
    if (amb.width !== Math.round(W * dpr) || amb.height !== Math.round(H * dpr)) { amb.width = Math.round(W * dpr); amb.height = Math.round(H * dpr); }
    ag.setTransform(dpr, 0, 0, dpr, 0, 0); ag.clearRect(0, 0, W, H);
    const speed = 0.00035 + breath * 0.0016;
    for (const m of motes) {
      m.y -= speed * m.v; m.p += 0.02; if (m.y < -0.02) { m.y = 1.02; m.x = Math.random(); }
      const a = (0.18 + breath * 0.55) * (0.5 + 0.5 * Math.sin(m.p));
      ag.fillStyle = `rgba(255, 220, 140, ${a.toFixed(3)})`;
      ag.beginPath(); ag.arc(m.x * W + Math.sin(m.p) * 6, m.y * H, m.r * (1 + breath * 0.6), 0, 6.283); ag.fill();
    }
  }
  if (!calm) ambient();

  /* ---------- Correction du minutage (Cheikh Touré) : début et fin de chaque verset, à l'oreille ---------- */
  const fmt = x => (x / 1000).toFixed(2).replace('.', ',') + ' s';
  function drawFix() {
    const box = $('#lx-fix', el);
    if (!tim?.toure) { box.hidden = true; return; }
    const t = T(cur); box.hidden = false;
    if (!t) { box.innerHTML = `<p class="lx-note">Verset ${cur} : pas de minutage.</p>`; return; }
    box.innerHTML = `<div class="lx-fix-h"><b>Corriger le verset ${cur}</b><span class="lx-tag ${t.checked ? 'ok' : ''}">${t.checked ? 'vérifié' : 'à vérifier'}</span></div>
      <div class="lx-fix-row"><span>Début ${fmt(t.from)}</span><button data-fx="s-">−0,1 s</button><button data-fx="s+">+0,1 s</button><button data-fx="s=">Ici</button></div>
      <div class="lx-fix-row"><span>Fin ${fmt(t.to)}</span><button data-fx="e-">−0,1 s</button><button data-fx="e+">+0,1 s</button><button data-fx="e=">Ici</button></div>
      <div class="lx-fix-row"><button data-fx="play">▶ Réécouter le verset</button><button data-fx="ok" class="lx-ok">✓ Valider</button></div>
      <p class="lx-note">« Ici » prend le moment de l'écoute en cours. Validez quand le verset commence et finit au bon endroit.</p>`;
  }
  async function getPin() {
    try { const p = localStorage.getItem('daara.toure.pin'); if (p) return p; } catch (e) { /* */ }
    const pin = await modal({ title: 'Code de correction', body: '<p class="mut">Ce code protège le minutage de Cheikh Touré.</p><input id="pin" inputmode="numeric" autocomplete="off" placeholder="Code à 6 chiffres">',
      actions: [{ label: 'Annuler', value: null, ghost: true }, { label: 'Continuer', value: ov => ov.querySelector('#pin').value.trim() }] });
    if (!pin) return null;
    if (!(await checkTourePin(pin))) { toast('Code incorrect.', 'bad'); return null; }
    try { localStorage.setItem('daara.toure.pin', pin); } catch (e) { /* */ }
    return pin;
  }
  $('#lx-fix', el).addEventListener('click', async e => {
    const b = e.target.closest('[data-fx]'); if (!b) return;
    const t = T(cur); if (!t) return;
    const now = audio.currentTime * 1000, f = b.dataset.fx;
    if (f === 's-') t.from = Math.max(0, t.from - 100); else if (f === 's+') t.from = Math.min(t.to - 200, t.from + 100);
    else if (f === 'e-') t.to = Math.max(t.from + 200, t.to - 100); else if (f === 'e+') t.to += 100;
    else if (f === 's=') { if (now < t.to - 200) t.from = now; } else if (f === 'e=') { if (now > t.from + 200) t.to = now; }
    else if (f === 'play') { stop(true); audio.currentTime = t.from / 1000; clipEnd = t.to / 1000; playing = true; $('#lx-play', el).textContent = '⏸'; await audio.play().catch(() => {}); tick(); return; }
    else if (f === 'ok') {
      const pin = await getPin(); if (!pin) return;
      try { await saveToureTiming(n, cur, t.from / 1000, t.to / 1000, pin); t.checked = true; toast(`Verset ${cur} enregistré.`, 'good'); }
      catch (x) { if (/code/i.test(x.message)) { try { localStorage.removeItem('daara.toure.pin'); } catch (y) { /* */ } } toast(x.message, 'bad'); }
    }
    const v = V(cur); if (v) approxWords(v, t);
    drawFix(); paint();
  });

  // ---------- Commandes ----------
  const seekVerse = i => { i = Math.max(from, Math.min(to, i)); showVerse(i, true); if (T(i)) { audio.currentTime = T(i).from / 1000; progress(T(i).from); } paint(); };
  $('#lx-back', el).onclick = () => (history.length > 1 ? history.back() : ctx.go(''));
  $('#lx-play', el).onclick = () => (playing ? stop() : start());
  $('#lx-prev', el).onclick = () => seekVerse(cur - 1);
  $('#lx-next', el).onclick = () => seekVerse(cur + 1);
  $('#lx-sur', el).onchange = e => { location.hash = `#/ecoute/${e.target.value}`; };
  $('#lx-rec', el).onchange = e => { rec = LREC.find(r => r.id === e.target.value); try { localStorage.setItem('daara.listen.rec', rec.id); } catch (x) { /* */ } load(); };
  const setRange = () => {
    from = +$('#lx-from', el).value; to = Math.max(from, +$('#lx-to', el).value); $('#lx-to', el).value = to;
    stop(true); header(); segs(); showVerse(from, true); if (T(from)) { audio.currentTime = T(from).from / 1000; progress(T(from).from); } paint();
    history.replaceState(null, '', `#/ecoute/${n}/${from}-${to}`); remember();
  };
  $('#lx-from', el).onchange = setRange; $('#lx-to', el).onchange = setRange;
  function setScr(k, save = true) {
    scr = k; showTr = k === 'both'; $('#lx-scr', el).value = k;
    if (save) try { localStorage.setItem('daara.listen.scr', k); } catch (x) { /* */ }
    $('#lx-trq', el).classList.toggle('on', k !== 'ar'); $('#lx-trq', el).textContent = k === 'lat' ? 'Ab' : k === 'ar' ? 'أ' : 'Aa';
    if (intro) { intro = false; showIntro(); } else if (cur) { const c = cur; cur = 0; showVerse(c, true); }
  }
  $('#lx-scr', el).onchange = e => setScr(e.target.value);
  function setSty(k) {
    sty = k; try { localStorage.setItem('daara.listen.sty', k); } catch (x) { /* */ }
    const on = k === 'pl';
    const bd = $('#lx-board', el);
    $('#lx', el).classList.toggle('lx-pl', on); bd.classList.toggle('alluwa', on);
    if (on) plank(bd); else { bd.style.clipPath = ''; bd._w = 0; }
    paint();
    $('#lx-sty', el).textContent = on ? '🌙' : '🪵'; headIn();
  }
  $('#lx-penon', el).onchange = e => { PENON = e.target.checked; try { localStorage.setItem('daara.listen.pen', PENON ? '1' : '0'); } catch (x) { /* */ } if (!PENON) $('#lx-pen', el)?.classList.remove('on'); };
  $('#lx-sty', el).onclick = () => setSty(sty === 'pl' ? 'nuit' : 'pl');
  $('#lx-rep', el).onchange = e => { repeat = e.target.checked; };
  // Plein écran : rien que le texte, la rosace et la mélodie.
  const zen = on => {
    document.body.classList.toggle('lx-zen', on);
    $('#lx-zen', el).classList.toggle('on', on);
    try { if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) { /* iPhone : pas d'API, le mode reste plein écran dans la page */ }
    setTimeout(onResize, 350);
  };
  $('#lx-zen', el).onclick = () => zen(!document.body.classList.contains('lx-zen'));
  const onFs = () => { if (!document.fullscreenElement && document.body.classList.contains('lx-zen') && !clip) zen(false); };
  document.addEventListener('fullscreenchange', onFs);
  $('#lx-trq', el).onclick = () => setScr(SCR[(SCR.findIndex(([k]) => k === scr) + 1) % SCR.length][0]);
  $('#lx-trq', el).classList.toggle('on', scr !== 'ar'); $('#lx-trq', el).textContent = scr === 'lat' ? 'Ab' : scr === 'ar' ? 'أ' : 'Aa';
  $('#lx-fr', el).onclick = e => e.currentTarget.classList.toggle('open');
  const onResize = () => { if (wordIx >= 0) moveHighlight(wordIx, 0); paint(); };
  window.addEventListener('resize', onResize);
  const onKey = e => {
    if (/SELECT|INPUT/.test(e.target.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); playing ? stop() : start(); }
    else if (e.code === 'ArrowLeft') seekVerse(cur + 1); else if (e.code === 'ArrowRight') seekVerse(cur - 1);
    else if (e.key === 'f' && !clip) zen(!document.body.classList.contains('lx-zen')); else if (e.key === 'Escape') { if (clip) clipOff(); else if (document.body.classList.contains('lx-zen')) zen(false); }
  };
  window.addEventListener('keydown', onKey);

  await load();
  return () => { alive = false; playWake?.(); modeWake?.(); cancelAnimationFrame(ambRaf); stop(true); document.removeEventListener('fullscreenchange', onFs); if (document.body.classList.contains('lx-zen')) zen(false); if (clip) clipOff();
    if (liveCode) { chan?.close(); document.body.classList.remove('lx-clip', 'lx-live'); } audio.removeAttribute('src'); audio.load(); window.removeEventListener('resize', onResize); window.removeEventListener('keydown', onKey); };
}
