// « Écoute animée » : le texte suit la récitation mot à mot, avec la translittération, la traduction
// et la mélodie de la voix (courbe des tons), sur fond sombre.
// Texte, translittération, traduction (Hamidullah) et minutage des mots : API de quran.com.
// Cheikh Touré : synchronisé verset par verset quand sa sourate est découpée sur le Supabase du projet.
import { $, esc, toast } from '../lib/dom.js';
import { surah, SURAHS } from '../data/surahs.js';
import { audioUrl, hasVerseAudio, arabicDigits } from '../data/quran.js';

const QC = 'https://api.quran.com/api/v4';
const LREC = [
  { id: 'toure', label: 'Cheikh Mohamed El Hadi Touré', qc: 6, toure: true },
  { id: 'husary', label: 'Mahmoud Khalil Al-Husary', qc: 6 },
  { id: 'minshawi', label: 'Al-Minshawi (murattal)', qc: 9 },
  { id: 'alafasy', label: 'Mishary Alafasy', qc: 7 },
  { id: 'muallim', label: 'Al-Husary — mode enseignant', qc: 12 }
];
const cache = new Map();
const clean = t => String(t || '').replace(/<sup[^>]*>.*?<\/sup>/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const abs = u => (!u ? '' : u.startsWith('//') ? 'https:' + u : /^https?:/.test(u) ? u : 'https://verses.quran.com/' + u);

/** Versets d'une sourate avec mots, translittération, traduction et minutage (quran.com). */
async function loadVerses(n, qcId) {
  const key = `${n}:${qcId}`;
  if (cache.has(key)) return cache.get(key);
  const out = [];
  for (let page = 1; page < 20; page++) {
    const r = await fetch(`${QC}/verses/by_chapter/${n}?words=true&word_fields=text_uthmani,transliteration&translations=31&audio=${qcId}&per_page=50&page=${page}`);
    if (!r.ok) throw new Error('quran.com');
    const d = await r.json();
    for (const v of d.verses) {
      const words = v.words.filter(w => w.char_type_name === 'word').map(w => ({ ar: w.text_uthmani, tr: w.transliteration?.text || '', pos: w.position }));
      const seg = {};
      for (const s of v.audio?.segments || []) if (s.length >= 4) seg[s[1]] = [s[2], s[3]];
      words.forEach(w => { w.t = seg[w.pos] || null; });
      out.push({ n: v.verse_number, words, fr: clean(v.translations?.[0]?.text), url: abs(v.audio?.url) });
    }
    if (!d.pagination?.next_page) break;
  }
  cache.set(key, out);
  return out;
}

/* ---------- Mélodie : hauteur de la voix, par autocorrélation (20 ms par point) ---------- */
function pitchTrack(buf) {
  const sr0 = buf.sampleRate, ch = buf.getChannelData(0), k = Math.max(1, Math.round(sr0 / 8000)), sr = sr0 / k;
  const n = Math.floor(ch.length / k), x = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < k; j++) s += ch[i * k + j]; x[i] = s / k; }
  const hop = Math.round(sr * 0.02), win = Math.round(sr * 0.04), lo = Math.floor(sr / 500), hi = Math.ceil(sr / 75);
  let emax = 0; const en = [];
  for (let p = 0; p + win + hi < n; p += hop) { let e = 0; for (let i = 0; i < win; i++) e += x[p + i] * x[p + i]; en.push(e); if (e > emax) emax = e; }
  const f = [];
  for (let fi = 0, p = 0; fi < en.length; fi++, p += hop) {
    if (en[fi] < emax * 0.02) { f.push(null); continue; }
    const rs = new Float32Array(hi + 1); let best = 0;
    for (let L = lo; L <= hi; L++) {
      let s = 0, a = 0, b = 0;
      for (let i = 0; i < win; i++) { const u = x[p + i], v = x[p + i + L]; s += u * v; a += u * u; b += v * v; }
      rs[L] = s / Math.sqrt(a * b + 1e-12); if (rs[L] > best) best = rs[L];
    }
    // premier pic presque aussi fort que le meilleur : évite de prendre l'octave du dessous
    let lag = 0;
    for (let L = lo + 1; L < hi; L++) if (rs[L] >= best * 0.88 && rs[L] >= rs[L - 1] && rs[L] >= rs[L + 1]) { lag = L; break; }
    f.push(best > 0.55 && lag ? sr / lag : null);
  }
  // lissage (médiane sur 5 points) puis tons par rapport à la note de base (bas de la voix)
  const m = f.map((v, i) => { if (v == null) return null; const w = f.slice(Math.max(0, i - 2), i + 3).filter(Boolean).sort((a, b) => a - b); return w[w.length >> 1]; });
  const voiced = m.filter(Boolean).sort((a, b) => a - b);
  if (voiced.length < 5) return null;
  const base = voiced[Math.floor(voiced.length * 0.12)];
  return { step: 0.02, base, tones: m.map(v => (v ? Math.max(-1, Math.min(5, 6 * Math.log2(v / base))) : null)) };
}

export default async function listen(el, ctx, params) {
  // Sans sourate dans le lien : la dernière écoutée (sinon Al-Ikhlas).
  if (!params[0]) { try { params = (localStorage.getItem('daara.listen.last') || '112').split('/'); } catch (e) { params = ['112']; } }
  const n = Math.min(114, Math.max(1, +params[0] || 112)), S = surah(n);
  const [a0, b0] = String(params[1] || '').split('-').map(Number);
  let from = a0 >= 1 && a0 <= S.ayahs ? a0 : 1, to = b0 >= from && b0 <= S.ayahs ? b0 : (a0 && !b0 ? Math.min(S.ayahs, from) : Math.min(S.ayahs, from + 9));
  const rangeOk = (a, b) => { for (let i = a; i <= b; i++) if (!hasVerseAudio('toure', n, i)) return false; return true; };
  let toureOk = rangeOk(from, to);
  let rec = LREC.find(r => r.id === (localStorage.getItem('daara.listen.rec') || 'toure')) || LREC[0];
  if (rec.toure && !toureOk) rec = LREC[1];
  let showTr = localStorage.getItem('daara.listen.tr') !== '0', repeat = false;

  el.className = 'lx-page';
  el.innerHTML = `<div class="lx">
    <div class="lx-head">
      <button class="lx-back" id="lx-back" aria-label="Retour">←</button>
      <div class="lx-title">SOURATE ${esc(S.name.toUpperCase())} · <span id="lx-range"></span></div>
      <div class="lx-ar ar">سورة ${esc(S.ar)}</div>
      <div class="lx-by">Récitation : <span id="lx-by"></span></div>
      <i class="lx-rule"></i>
    </div>
    <div class="lx-stage" id="lx-stage"><div class="spinner"></div></div>
    <div class="lx-fr" id="lx-fr"></div>
    <div class="lx-pitch"><canvas id="lx-cv" aria-label="Mélodie de la voix"></canvas></div>
    <div class="lx-bar"><i id="lx-prog"></i></div>
    <div class="lx-ctrl">
      <button class="lx-btn" id="lx-prev" aria-label="Verset précédent">⏮</button>
      <button class="lx-btn lx-play" id="lx-play" aria-label="Lecture">▶</button>
      <button class="lx-btn" id="lx-next" aria-label="Verset suivant">⏭</button>
    </div>
    <div class="lx-opts">
      <select id="lx-sur" aria-label="Sourate">${SURAHS.map(x => `<option value="${x.num}" ${x.num === n ? 'selected' : ''}>${x.num}. ${esc(x.name)} · ${x.ar}</option>`).join('')}</select>
      <select id="lx-rec" aria-label="Récitateur">${LREC.map(r => `<option value="${r.id}" ${r.id === rec.id ? 'selected' : ''} ${r.toure && !toureOk ? 'disabled' : ''}>${esc(r.label)}${r.toure && !toureOk ? ' (bientôt)' : ''}</option>`).join('')}</select>
      <label>Versets <select id="lx-from">${Array.from({ length: S.ayahs }, (_, i) => `<option ${i + 1 === from ? 'selected' : ''}>${i + 1}</option>`).join('')}</select>
        à <select id="lx-to">${Array.from({ length: S.ayahs }, (_, i) => `<option ${i + 1 === to ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>
      <label class="lx-chk"><input type="checkbox" id="lx-trc" ${showTr ? 'checked' : ''}> Translittération</label>
      <label class="lx-chk"><input type="checkbox" id="lx-rep"> En boucle</label>
    </div>
    <p class="lx-note" id="lx-note"></p>
  </div>`;

  const remember = () => { try { localStorage.setItem('daara.listen.last', `${n}/${from}-${to}`); } catch (e) { /* */ } };
  remember();
  const audio = new Audio(); audio.preload = 'auto';
  let verses = [], cur = from, playing = false, raf = 0, pitch = null, blobUrl = '', token = 0, actx = null;
  const stage = $('#lx-stage', el), cv = $('#lx-cv', el), g2 = cv.getContext('2d');
  const note = t => { $('#lx-note', el).textContent = t || ''; };

  function header() {
    $('#lx-range', el).textContent = from === to ? `VERSET ${from}` : `VERSETS ${from} À ${to}`;
    $('#lx-by', el).textContent = rec.label;
  }

  async function load() {
    header(); stage.innerHTML = '<div class="spinner"></div>';
    try { verses = await loadVerses(n, rec.qc); }
    catch (e) { stage.innerHTML = '<p class="lx-note">Le texte n\'a pas pu être chargé. Vérifiez la connexion, puis réessayez.</p>'; return; }
    note(rec.toure ? 'Avec Cheikh Touré, le texte suit la récitation verset par verset.' : 'Le texte suit la récitation mot à mot.');
    if (!toureOk && localStorage.getItem('daara.listen.rec') === 'toure') note('La synchronisation avec Cheikh Touré arrive dès que sa récitation sera copiée sur le serveur. En attendant : Al-Husary.');
    show(cur);
  }

  const V = i => verses[i - 1];
  function wordsHTML(v, active) {
    return v.words.map((w, k) => `<span class="lx-w" data-k="${k}"><span class="ar">${w.ar}</span>${showTr ? `<small>${esc(w.tr)}</small>` : ''}</span>`).join('')
      + `<span class="lx-num ar">﴿${arabicDigits(v.n)}﴾</span>`;
  }
  function show(i) {
    cur = i; const v = V(i); if (!v) return;
    const nx = i < to ? V(i + 1) : null;
    stage.innerHTML = `<div class="lx-v on ar" id="lx-cur">${wordsHTML(v)}</div>${nx ? `<div class="lx-v next ar">${wordsHTML(nx)}</div>` : ''}`;
    $('#lx-fr', el).innerHTML = v.fr ? `« ${esc(v.fr)} »<small>Traduction : Muhammad Hamidullah · ${n}:${v.n}</small>` : '';
    $('#lx-prog', el).style.width = `${((i - from) / Math.max(1, to - from + 1)) * 100}%`;
    paint(0);
  }

  async function playVerse(i) {
    const my = ++token; show(i); pitch = null; paint(0);
    const v = V(i);
    const url = rec.toure ? audioUrl('toure', n, i) : v.url;
    if (!url) { toast('Audio indisponible pour ce verset.', 'bad'); return stop(); }
    if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = ''; }
    let src = url;
    try {
      const r = await fetch(url); if (!r.ok) throw new Error('audio');
      const ab = await r.arrayBuffer(); if (my !== token) return;
      blobUrl = URL.createObjectURL(new Blob([ab], { type: 'audio/mpeg' })); src = blobUrl;
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        const buf = await actx.decodeAudioData(ab.slice(0));
        if (my === token) pitch = pitchTrack(buf);
      } catch (e) { pitch = null; }
    } catch (e) { src = url; }               // sans accès direct au fichier : pas de courbe, mais le son joue
    if (my !== token || !playing) return;
    audio.src = src;
    audio.play().catch(() => { toast('Touchez ▶ pour lancer la récitation.', ''); stop(); });
    loop();
  }
  function stop() { playing = false; audio.pause(); cancelAnimationFrame(raf); $('#lx-play', el).textContent = '▶'; }
  function start() { playing = true; $('#lx-play', el).textContent = '⏸'; playVerse(cur); }
  audio.onended = () => {
    if (!playing) return;
    if (cur < to) setTimeout(() => playing && playVerse(cur + 1), 450);
    else if (repeat) setTimeout(() => playing && playVerse(from), 900);
    else { stop(); $('#lx-prog', el).style.width = '100%'; }
  };

  function loop() {
    cancelAnimationFrame(raf);
    const tick = () => {
      const t = audio.currentTime * 1000, v = V(cur);
      if (v) {
        const ws = el.querySelectorAll('#lx-cur .lx-w');
        let ix = -1;
        if (!rec.toure) v.words.forEach((w, k) => { if (w.t && t >= w.t[0]) ix = k; });
        ws.forEach((w, k) => {
          w.classList.toggle('cur', !rec.toure && k === ix);
          w.classList.toggle('past', rec.toure ? !audio.paused : k < ix);
        });
        const d = audio.duration || 1;
        $('#lx-prog', el).style.width = `${((cur - from + Math.min(1, audio.currentTime / d)) / Math.max(1, to - from + 1)) * 100}%`;
        paint(audio.currentTime);
      }
      if (playing) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  /* ---------- Courbe : passé en doré, à venir en gris, curseur au milieu ---------- */
  function paint(time) {
    const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W) return;
    if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
    g2.setTransform(dpr, 0, 0, dpr, 0, 0); g2.clearRect(0, 0, W, H);
    const top = 14, bottom = H - 26, y = tn => bottom - ((tn + 0.6) / 5.4) * (bottom - top);
    g2.font = '10px system-ui, sans-serif'; g2.textBaseline = 'middle';
    for (let tn = 0; tn <= 4; tn++) {
      g2.strokeStyle = tn ? '#ffffff14' : '#e0a52666'; g2.setLineDash(tn ? [] : [4, 4]);
      g2.beginPath(); g2.moveTo(0, y(tn)); g2.lineTo(W, y(tn)); g2.stroke();
      g2.fillStyle = '#ffffff99'; g2.fillText(tn ? `+${tn} ton${tn > 1 ? 's' : ''}` : 'Note de base', 6, y(tn) - 7);
    }
    g2.setLineDash([]);
    const span = 6, cx = W * 0.5, px = s => cx + (s - time) * (W / span);
    g2.strokeStyle = '#ffffff55'; g2.beginPath(); g2.moveTo(cx, top - 6); g2.lineTo(cx, bottom + 4); g2.stroke();
    const v = V(cur);
    if (v && !rec.toure) {
      g2.fillStyle = '#ffffff80'; g2.textAlign = 'center';
      v.words.forEach(w => { if (w.t) { const x = px(w.t[0] / 1000); if (x > 20 && x < W - 20) g2.fillText(w.tr, x, H - 10); } });
      g2.textAlign = 'left';
    }
    if (!pitch) {
      g2.fillStyle = '#ffffff66'; g2.textAlign = 'center';
      g2.fillText(playing ? 'Mélodie de la voix…' : 'La mélodie de la voix s\'affiche pendant la récitation', W / 2, (top + bottom) / 2);
      g2.textAlign = 'left'; return;
    }
    const draw = (past) => {
      g2.beginPath(); let on = false;
      pitch.tones.forEach((tn, i) => {
        const s = i * pitch.step;
        if ((past && s > time) || (!past && s < time - 0.02)) { on = false; return; }
        const x = px(s); if (x < -10 || x > W + 10 || tn == null) { on = false; return; }
        const pv = pitch.tones[i - 1];
        if (on && pv != null && Math.abs(tn - pv) < 1.2) g2.lineTo(x, y(tn)); else { g2.moveTo(x, y(tn)); on = true; }
      });
      g2.stroke();
    };
    g2.lineJoin = 'round'; g2.lineCap = 'round';
    g2.strokeStyle = '#ffffff40'; g2.lineWidth = 1.5; draw(false);
    g2.strokeStyle = '#e0a526'; g2.lineWidth = 4; g2.shadowColor = '#e0a526'; g2.shadowBlur = 10; draw(true); g2.shadowBlur = 0; g2.lineWidth = 1;
    const fi = Math.round(time / pitch.step), tn = pitch.tones[fi] ?? pitch.tones[fi - 1];
    if (tn != null && playing) {
      g2.fillStyle = '#fff3c4'; g2.shadowColor = '#e0a526'; g2.shadowBlur = 16;
      g2.beginPath(); g2.arc(cx, y(tn), 5, 0, Math.PI * 2); g2.fill(); g2.shadowBlur = 0;
    }
  }

  // ---------- Commandes ----------
  $('#lx-back', el).onclick = () => (history.length > 1 ? history.back() : ctx.go(''));
  $('#lx-play', el).onclick = () => (playing ? stop() : start());
  $('#lx-prev', el).onclick = () => { const i = Math.max(from, cur - 1); playing ? playVerse(i) : show(i); };
  $('#lx-next', el).onclick = () => { const i = Math.min(to, cur + 1); playing ? playVerse(i) : show(i); };
  $('#lx-rec', el).onchange = e => { stop(); rec = LREC.find(r => r.id === e.target.value); try { localStorage.setItem('daara.listen.rec', rec.id); } catch (x) { /* */ } load(); };
  const setRange = () => {
    from = +$('#lx-from', el).value; to = Math.max(from, +$('#lx-to', el).value); $('#lx-to', el).value = to;
    stop(); cur = from;
    toureOk = rangeOk(from, to);
    const o = el.querySelector('#lx-rec option[value="toure"]'); o.disabled = !toureOk; o.textContent = LREC[0].label + (toureOk ? '' : ' (bientôt)');
    if (rec.toure && !toureOk) { rec = LREC[1]; $('#lx-rec', el).value = rec.id; load(); return history.replaceState(null, '', `#/ecoute/${n}/${from}-${to}`); }
    header(); show(cur);
    history.replaceState(null, '', `#/ecoute/${n}/${from}-${to}`); remember();
  };
  $('#lx-from', el).onchange = setRange; $('#lx-to', el).onchange = setRange;
  $('#lx-sur', el).onchange = e => { location.hash = `#/ecoute/${e.target.value}`; };
  $('#lx-trc', el).onchange = e => { showTr = e.target.checked; try { localStorage.setItem('daara.listen.tr', showTr ? '1' : '0'); } catch (x) { /* */ } show(cur); };
  $('#lx-rep', el).onchange = e => { repeat = e.target.checked; };
  const onResize = () => paint(audio.currentTime || 0);
  window.addEventListener('resize', onResize);

  await load();
  return () => { token++; stop(); window.removeEventListener('resize', onResize); if (blobUrl) URL.revokeObjectURL(blobUrl); try { actx?.close(); } catch (e) { /* */ } };
}
