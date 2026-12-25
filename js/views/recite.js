// « Réciter de mémoire » : l'élève récite, le téléphone l'écoute et signale les mots oubliés, faux ou en trop.
// Reconnaissance : Tilawa (tilawa.dev, code MIT, modèle CC BY 4.0), entièrement sur l'appareil : la voix n'est envoyée nulle part.
// Le modèle « lite » (25 Mo) n'est téléchargé qu'à la première utilisation, puis gardé par le navigateur.
// La prononciation (tajwid) n'est pas jugée : nos essais montrent encore trop de fausses alertes ; c'est le rôle du professeur.
import { $, $$, esc, toast, confetti, loader, modal } from '../lib/dom.js';
import { SURAHS, surah } from '../data/surahs.js';
import { wordAudio, verseAudio, skeleton } from '../data/lessons.js';
import { arabicDigits } from '../data/quran.js';
import { keepAwake } from '../lib/awake.js';

const PREF = 'daara.recite';
const loadPref = () => { try { return JSON.parse(localStorage.getItem(PREF) || '{}'); } catch (e) { return {}; } };
const savePref = p => { try { localStorage.setItem(PREF, JSON.stringify(p)); } catch (e) { /* stockage bloqué */ } };

// Mots de chaque verset, tels que Tilawa les compte (extraits de sa référence) : les numéros de mots correspondent.
const WORDS = new Map();
const wordsOf = s => {
  if (!WORDS.has(s)) WORDS.set(s, fetch(`vendor/tilawa/w/${s}.json`).then(r => { if (!r.ok) throw new Error('mots'); return r.json(); }).catch(e => { WORDS.delete(s); throw e; }));
  return WORDS.get(s);
};

// Rangement du modèle : le cache du navigateur s'il est disponible, sinon la mémoire (navigation privée,
// stockage plein sur iPhone…) : dans ce cas le modèle sera simplement retéléchargé à la prochaine visite.
function safeStorage() {
  const mem = new Map(); let box;
  const open = async () => { if (box === undefined) { try { box = await caches.open('alkabirou-tilawa'); } catch (e) { box = null; } } return box; };
  const url = k => `${location.origin}/__tilawa__/${encodeURIComponent(k)}`;
  return {
    async get(k) { if (mem.has(k)) return mem.get(k); try { const c = await open(); const r = c && await c.match(url(k)); return r ? new Uint8Array(await r.arrayBuffer()) : null; } catch (e) { return null; } },
    async put(k, b) { try { const c = await open(); if (!c) throw 0; await c.put(url(k), new Response(b)); } catch (e) { mem.set(k, b); } },
    async delete(k) { mem.delete(k); try { const c = await open(); await c?.delete(url(k)); } catch (e) { /* */ } },
    async keys() { const out = new Set(mem.keys()); try { const c = await open(); for (const r of (c ? await c.keys() : [])) out.add(decodeURIComponent(new URL(r.url).pathname.split('/__tilawa__/')[1] || '')); } catch (e) { /* */ } return [...out].filter(Boolean); },
  };
}
const errText = e => [e?.name, e?.message, e?.stage && `étape ${e.stage}`, e?.cause && `${e.cause.name || ''} ${e.cause.message || e.cause}`].filter(Boolean).join(' · ').slice(0, 300);

// Le moteur est chargé une fois par visite de la page, et libéré en partant (il occupe de la mémoire).
// Le module est chargé dès l'ouverture de la page : sur iPhone, le micro doit être ouvert DANS le toucher
// (prepareMicrophone), donc le module doit déjà être là à ce moment-là.
let engineP = null, onProg = null, MOD = null;
// Banc d'essai automatique (scripts/qa/recite_eval.py) : réglages imposés par le test, jamais par l'élève.
const TEST = (() => { try { return JSON.parse(localStorage.getItem('alk.recite.test') || 'null'); } catch (e) { return null; } })();
// Réglages retenus d'après le banc d'essai (scripts/qa/recite_eval.py, 50 récitations justes, 24 erreurs ajoutées) :
// modèle « précis » + confirmation après 2,5 s : 23/24 erreurs trouvées, 0 fausse alerte (léger : 18/24).
const TIER_KEY = 'daara.recite.tier';
const savedTier = () => { try { return localStorage.getItem(TIER_KEY); } catch (e) { return null; } };
const TUNE = { tier: savedTier() || 'full', confirm: { after: 'delay', ms: 2500 }, minConfidence: undefined, ...(TEST?.tune || {}) };
const SIZE = { full: '68 Mo', lite: '25 Mo' };
const modP = () => import('../../vendor/tilawa/tilawa.js').then(m => (MOD = m));
function engine() {
  if (!engineP) {
    // Modèle léger : servi par notre propre site (vendor/tilawa/v3/), Tilawa en secours.
    // Modèle précis : servi par Tilawa ; s'il ne se charge pas, on repasse au léger pour que l'élève puisse réciter.
    const own = new URL('vendor/tilawa/v3/', location.href).href, cdn = 'https://tilawa.dev/v3/';
    const make = (m, tier, assetBase) => m.createTilawa({ tier, telemetry: false, storage: safeStorage(), assetBase, onProgress: p => onProg?.(p) });
    engineP = modP()
      .then(m => TUNE.tier === 'lite'
        ? make(m, 'lite', own).catch(e => { console.warn('Tilawa (site) :', e); return make(m, 'lite', cdn); })
        : make(m, TUNE.tier, cdn).catch(e => { console.warn('Tilawa (précis) :', e); TUNE.tier = 'lite'; return make(m, 'lite', own); }))
      .catch(e => { engineP = null; throw e; });
  }
  return engineP;
}
/** Télécharge l'outil d'écoute à l'avance (depuis le programme), puis libère la mémoire. */
export async function prepareListening(tier, cb) {
  try { localStorage.setItem(TIER_KEY, tier); } catch (e) { /* */ }
  if (TUNE.tier !== tier) { TUNE.tier = tier; release(); }
  onProg = cb;
  try { await engine(); } finally { onProg = null; release(); }
}
/** L'outil d'écoute est-il déjà gardé sur ce téléphone ? */
export async function listeningReady() {
  try { const c = await caches.open('alkabirou-tilawa'); return (await c.keys()).length > 0; } catch (e) { return !!savedTier(); }
}
function release() { const p = engineP; engineP = null; p?.then(tw => tw.dispose()).catch(() => {}); }

const LABEL = {
  omitted_word: ['Mot oublié', 'Vous avez sauté ce mot.'],
  wrong_word: ['Mot différent', 'Le mot récité ne correspond pas.'],
  added_word: ['Mot en trop', 'Un mot a été ajouté à cet endroit.'],
  skipped_passage: ['Passage sauté', 'Vous êtes passé plus loin : un passage manque à partir d\'ici.'],
};

// ---------- Défi mémorisation : un verset au hasard est lu et affiché, l'élève récite la suite de mémoire ----------
const SCOPES = {
  amma: ['Juz Amma (sourates 78 à 114)', 78, 114],
  tabarak: ['Juz 29 et 30 (sourates 67 à 114)', 67, 114],
  j28: ['Juz 28 à 30 (sourates 58 à 114)', 58, 114],
  all: ['Tout le Coran', 1, 114],
};
const LEVELS = [[90, 'Hafiz confirmé ✨'], [75, 'Très solide'], [55, 'En bonne voie'], [0, 'À réviser']];
const GKEY = 'daara.defi';
const loadG = () => { try { return JSON.parse(localStorage.getItem(GKEY) || '{}'); } catch (e) { return {}; } };
const saveG = g => { try { localStorage.setItem(GKEY, JSON.stringify(g)); } catch (e) { /* */ } };
const promptAudio = (su, a) => `https://everyayah.com/data/Alafasy_128kbps/${String(su).padStart(3, '0')}${String(a).padStart(3, '0')}.mp3`;
/** Ce que l'élève a appris : les sourates mémorisées et les versets des alluwas lavées (« sourate:verset »). */
async function learntVerses(ctx) {
  const out = new Set();
  try {
    const kids = await ctx.children(), who = kids.find(k => k.id === ctx.state.childId) || kids[0]; if (!who) return out;
    const [memo, plan, H] = await Promise.all([ctx.api.memorization(who.id).catch(() => ({})), ctx.api.hifzPlan(who.id).catch(() => null), import('../lib/hifz.js')]);
    for (const m of Object.values(memo)) if (m.state === 'memorized') for (let a = 1; a <= surah(m.surah).ayahs; a++) out.add(m.surah + ':' + a);
    if (plan) for (const k of H.washedVerses(plan)) out.add(k);
  } catch (e) { /* */ }
  return out;
}
/** Verset de départ au hasard (chaque verset a la même chance), avec au moins un verset à réciter après lui.
 *  « Ce que j'ai appris » : le verset de départ et le suivant sont tous deux appris. */
function pickStart(g) {
  if (g.scope === 'mine') {
    const c = [...g.learnt].filter(k => { const [s, a] = k.split(':').map(Number); return g.learnt.has(s + ':' + (a + 1)); });
    if (c.length) { const [s, a] = c[Math.floor(Math.random() * c.length)].split(':').map(Number); return { s, a }; }
  }
  const pool = g.scope === 'one' ? [surah(g.one)] : SURAHS.filter(x => x.num >= SCOPES[g.scope][1] && x.num <= SCOPES[g.scope][2]);
  const ok = pool.filter(x => x.ayahs >= 2), total = ok.reduce((n, x) => n + x.ayahs - 1, 0);
  let r = Math.floor(Math.random() * total);
  for (const x of ok) { if (r < x.ayahs - 1) return { s: x.num, a: r + 1 }; r -= x.ayahs - 1; }
  return { s: 112, a: 1 };
}

// Défi entre amis : le lien contient les versets tirés, le prénom et les scores de celui qui défie.
const b64e = o => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64d = c => { try { return JSON.parse(decodeURIComponent(escape(atob(c.replace(/-/g, '+').replace(/_/g, '/'))))); } catch (e) { return null; } };
const SITE = () => location.origin + location.pathname;

/** Image 1080×1920 (format TikTok, statut WhatsApp, story Instagram) avec le score. */
async function shareImage({ avg, lvl, scope, rounds, name }) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 1920); g.addColorStop(0, '#0e4d3c'); g.addColorStop(1, '#06281f'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1920);
  const glow = (cx, cy, r, col) => { const rg = x.createRadialGradient(cx, cy, 0, cx, cy, r); rg.addColorStop(0, col); rg.addColorStop(1, 'transparent'); x.fillStyle = rg; x.fillRect(0, 0, 1080, 1920); };
  glow(220, 380, 620, '#1f8a6a66'); glow(900, 1500, 620, '#e0a52633');
  try { await document.fonts.ready; } catch (e) { /* */ }
  const F = w => `${w} px Outfit, Poppins, system-ui, sans-serif`.replace(' px', 'px');
  const logo = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = 'assets/alkabirou-mark.png'; });
  if (logo) x.drawImage(logo, 440, 150, 200, 200 * logo.height / logo.width);
  x.textAlign = 'center'; x.fillStyle = '#ffffff'; x.font = '700 64px Outfit, system-ui, sans-serif'; x.fillText('Alkabirou', 540, 420);
  x.fillStyle = '#f4d27a'; x.font = '600 46px Outfit, system-ui, sans-serif'; x.fillText('🎲 DÉFI MÉMORISATION', 540, 600);
  x.fillStyle = '#cfe6dd'; x.font = '500 44px Outfit, system-ui, sans-serif'; x.fillText(`${name ? name + ' · ' : ''}${scope}`, 540, 690); x.fillText(`${rounds} manche${rounds > 1 ? 's' : ''}`, 540, 750);
  x.fillStyle = '#ffffff'; x.font = '800 300px Outfit, system-ui, sans-serif'; x.fillText(String(avg), 540, 1120);
  x.fillStyle = '#9dc3b5'; x.font = '600 70px Outfit, system-ui, sans-serif'; x.fillText('/ 100', 540, 1220);
  x.fillStyle = '#f4d27a'; x.font = '700 64px Outfit, system-ui, sans-serif'; x.fillText(lvl, 540, 1360);
  x.fillStyle = '#ffffff'; x.font = '700 60px Outfit, system-ui, sans-serif'; x.fillText('Peux-tu faire mieux ?', 540, 1600);
  x.fillStyle = '#e0a526'; x.beginPath(); x.roundRect(240, 1660, 600, 110, 55); x.fill();
  x.fillStyle = '#1d1508'; x.font = '700 52px Outfit, system-ui, sans-serif'; x.fillText('alkabirou.com', 540, 1734);
  return new Promise(r => c.toBlob(r, 'image/png'));
}

export default async function recite(el, ctx, params = []) {
  const GAME = params[0] === 'defi';
  const MINE = GAME && params[1] === 'appris';   // depuis le programme : seulement ce qui est appris
  const DUEL = GAME && params[1] && !MINE ? b64d(params[1]) : null;   // défi reçu d'un ami
  const pref = loadPref();
  let s = Math.min(114, Math.max(1, (GAME ? 0 : +params[0]) || pref.s || 112));
  let from = 1, to = surah(s).ayahs, hide = GAME ? true : pref.hide ?? true;
  // Correction à voix haute : en cas d'erreur, ou si l'élève bloque, le récitateur dit le mot juste.
  let fixOn = TEST ? !!TUNE.autoFix : pref.fix ?? true;
  let gate = null, fixing = false, lastMove = 0, hinted = -1, stuckT = null, jump = null, lostAt = 0, heardAt = 0, calmUntil = 0, afterFix = false, lastEx = null, maxGap = 0;
  const said = new Set();   // mots déjà dits par le récitateur pendant cette récitation
  let roundEnding = false, hints = 0, promptOn = false;
  const G = { ...{ scope: 'amma', one: 67, n: 3, rounds: 5 }, ...loadG().set, ...(TEST?.defi?.set || {}), round: 0, results: [], cur: null };
  if (DUEL?.r?.length) Object.assign(G, { n: DUEL.k || 3, rounds: DUEL.r.length, fixed: DUEL.r, scopeLabel: DUEL.sc });
  if (pref.s === s) { from = pref.from || 1; to = Math.min(pref.to || to, surah(s).ayahs); }
  // Ouvert depuis « Mon programme » : #/reciter/<sourate>/<a>-<b>/prog → le passage de l'alluwa du jour.
  const PROG = !GAME && params[2] === 'prog';
  if (!GAME && /^\d+-\d+$/.test(params[1] || '')) { const [a1, b1] = params[1].split('-').map(Number); from = Math.max(1, Math.min(a1, surah(s).ayahs)); to = Math.max(from, Math.min(b1, surah(s).ayahs)); }
  if (to - from > 19) to = from + 19; // un passage raisonnable : 20 versets au plus
  let ayahs = null, flat = [], idx = new Map(), maxDone = -1, mic = null, session = null, wake = null, alive = true;
  let rec = [], recLen = 0; // l'enregistrement de la récitation (reste sur le téléphone ; téléchargeable pour signaler un souci)
  const marks = new Map(); // id d'erreur → { e, state }
  const audio = new Audio();
  audio.setAttribute('playsinline', '');
  const SILENCE = 'data:audio/wav;base64,UklGRmQGAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YUAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

  el.innerHTML = `<div class="play rm">
    <div class="row between pl-head" style="margin-bottom:12px"><a class="btn ghost sm" href="${ctx.me ? '#/eleve' : '#/'}">← Accueil</a><a class="btn ghost sm" href="#/ecoute/${s}" id="rm-listen">🎧 Écouter d'abord</a></div>
    ${GAME ? `<div class="card pl-banner" style="background:var(--gd);color:#fff;border:0"><span class="small" style="opacity:.8">Jeu · testez votre mémorisation</span><h2 style="margin:2px 0 6px">🎲 Défi mémorisation</h2>
      <p style="margin:0;opacity:.92">Un verset est tiré au hasard : vous l'entendez et le lisez, puis vous récitez la suite de mémoire. Le récitateur vous corrige, et chaque manche est notée.</p></div>`
    : `<div class="card pl-banner" style="background:var(--gd);color:#fff;border:0"><span class="small" style="opacity:.8">Apprendre en autonomie · nouveau</span><h2 style="margin:2px 0 6px">Réciter de mémoire</h2>
      <p style="margin:0;opacity:.92">Récitez à voix haute : le texte apparaît au fur et à mesure, et l'application vous signale un mot oublié, différent ou en trop.</p></div>
    <a class="card rm-defi-link" href="#/reciter/defi"><span>🎲</span><span><b>Défi mémorisation</b><small>Un verset au hasard, vous récitez la suite : testez-vous comme dans un jeu.</small></span><span class="fx-go">Jouer →</span></a>`}
    <div id="rm-tier"></div>
    <div id="rm-game"></div>
    <div class="card rm-set"${GAME ? ' hidden' : ''}>
      <label class="rm-f"><span class="small mut">Sourate</span><select id="rm-s">${SURAHS.map(x => `<option value="${x.num}"${x.num === s ? ' selected' : ''}>${x.num} · ${esc(x.name)}</option>`).join('')}</select></label>
      <label class="rm-f sm"><span class="small mut">Du verset</span><select id="rm-from"></select></label>
      <label class="rm-f sm"><span class="small mut">au verset</span><select id="rm-to"></select></label>
      <label class="rm-hide"><input type="checkbox" id="rm-hide"${hide ? ' checked' : ''}> Cacher le texte</label>
      <label class="rm-hide"><input type="checkbox" id="rm-fix"${fixOn ? ' checked' : ''}> Le récitateur me corrige</label>
    </div>
    <div class="card rm-page alluwa" id="rm-page" dir="rtl">${loader('Chargement du texte…')}</div>
    <div class="rm-bar">
      <div class="rm-status" id="rm-status" aria-live="polite">Touchez le micro, puis récitez posément.</div>
      <div class="rm-prog" id="rm-prog" hidden><i></i></div>
      <div class="row" style="gap:10px;justify-content:center;align-items:center">
        <button class="btn ghost sm" id="rm-hint" disabled title="Montrer le mot suivant">💡 Indice</button>
        <button class="rm-mic" id="rm-mic" aria-label="Commencer à réciter">🎙️</button>
        <button class="btn ghost sm" id="rm-reset" disabled>${GAME ? '⏭ Je ne sais plus' : '↺ Reprendre'}</button>
      </div>
    </div>
    <div id="rm-errs"></div>
    <p class="small mut rm-note">Votre voix reste sur votre téléphone : rien n'est envoyé. Pour l'instant, l'application repère les mots, pas encore la prononciation (le tajwid) : pour cela, rien ne remplace un professeur. Conçu pour des voix d'adultes et une récitation posée.<br>
      Écoute <b id="rm-tiername"></b> · <a href="#" id="rm-tierchg">changer</a> · reconnaissance vocale : <a href="https://tilawa.dev" target="_blank" rel="noopener">Tilawa</a> (modèle sous licence CC BY 4.0).</p>
  </div>`;

  const page = $('#rm-page', el), status = $('#rm-status', el), micBtn = $('#rm-mic', el), errsBox = $('#rm-errs', el);
  const setStatus = (t, kind = '') => { status.textContent = t; status.className = 'rm-status ' + kind; };

  function fillRange() {
    const n = surah(s).ayahs, opt = (v, sel) => `<option value="${v}"${v === sel ? ' selected' : ''}>${v}</option>`;
    $('#rm-from', el).innerHTML = Array.from({ length: n }, (_, i) => opt(i + 1, from)).join('');
    $('#rm-to', el).innerHTML = Array.from({ length: n - from + 1 }, (_, i) => opt(from + i, to)).join('');
  }
  fillRange();

  async function draw() {
    page.innerHTML = loader('Chargement du texte…');
    try { ayahs = await wordsOf(s); } catch (e) { page.innerHTML = '<p class="mut" style="text-align:center">Texte indisponible : vérifiez votre connexion.</p>'; return; }
    if (!alive) return;
    flat = []; idx = new Map();
    let h = '';
    for (let a = from; a <= to; a++) {
      h += (ayahs[a - 1] || []).map((w, i) => {
        const k = `${a}:${i + 1}`; idx.set(k, flat.length); flat.push({ a, w: i + 1, ar: w });
        return `<span class="rw${hide ? ' hid' : ''}" data-k="${k}">${esc(w)}</span>`;
      }).join(' ') + ` <span class="rm-end">${arabicDigits(a)}</span> `;
    }
    page.innerHTML = `<div class="ar rm-text">${h}</div>`;
    page.classList.toggle('hiding', hide);
    if (!GAME) savePref({ s, from, to, hide, fix: fixOn });
    $('#rm-listen', el).href = `#/ecoute/${s}`;
  }
  const wordEl = k => page.querySelector(`.rw[data-k="${k}"]`);
  const refKey = r => r ? `${r.ayah}:${r.word}` : '';

  function reveal(upTo) {
    for (let i = maxDone + 1; i <= upTo && i < flat.length; i++) {
      const sp = wordEl(`${flat[i].a}:${flat[i].w}`);
      if (sp && !sp.classList.contains('err') && !sp.classList.contains('skip')) sp.classList.add('ok');
      sp?.classList.remove('hid');
    }
    if (upTo > maxDone) { const now = Date.now(); if (lastMove && !fixing && now - lastMove < 20000) maxGap = Math.max(maxGap, now - lastMove); lastMove = now; }
    if (TEST && upTo > maxDone) window.__recite?.shown.push([Math.round(performance.now()), upTo]);
    maxDone = Math.max(maxDone, upTo);
    if (GAME && mic && !roundEnding && maxDone >= flat.length - 1) { roundEnding = true; setTimeout(() => { if (mic) stop(); }, 1800); }
  }
  function setCur(k) {
    $$('.rw.cur', page).forEach(x => x.classList.remove('cur'));
    const sp = k && wordEl(k); if (sp) { sp.classList.add('cur'); if (!isVisible(sp)) sp.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  }
  const isVisible = n => { const r = n.getBoundingClientRect(); return r.top > 80 && r.bottom < innerHeight - 200; };

  function onEvent(e) {
    if (!alive) return;
    if (e.type === 'position') {
      const st = e.state;
      if (st === 'acquiring') setStatus('Je vous écoute… commencez à réciter.');
      else if (st === 'lost') setStatus('Je ne vous suis plus : reprenez au début du verset.', 'warn');
      else if (st === 'locked' || st === 'ambiguous') setStatus('Je vous suis ✔', 'good');
      // On avance sur le mot ATTENDU du passage (le suivi de Tilawa reste dans le passage déclaré),
      // pas sur le mot « entendu », qui peut sauter vers une phrase semblable ailleurs (ex. « ar-Rahmân ar-Rahîm »).
      const ex = e.expected && e.expected.surah === s ? idx.get(refKey(e.expected)) : null;
      // Le mot signalé est celui que l'élève vient de dire (fin de ce qui a été reconnu) : on l'affiche tout de suite,
      // et le soulignement passe au mot suivant (avant : affiché un mot trop tard).
      if (st === 'locked' || st === 'ambiguous') heardAt = Date.now();
      if (st === 'lost') lostAt = lostAt || Date.now(); else if (st === 'locked' || st === 'ambiguous') lostAt = 0;
      const prevEx = lastEx; if (ex != null) lastEx = ex;
      if (ex != null && ex !== prevEx && (st === 'locked' || st === 'ambiguous')) {
        if (TUNE.oldReveal) { reveal(ex - 1); setCur(refKey(e.expected)); }
        else if (ex <= maxDone) {          // l'écoute croit l'élève revenu plus haut : on ne recule jamais
          jump = null;
          const nx = flat[maxDone + 1];
          if (ex !== lastEx && nx && skeleton(flat[ex].ar) === skeleton(nx.ar)) reveal(maxDone + 1);   // même mot que le suivant : c'est la suite
        }
        else if (ex - maxDone - 1 < 3 || maxDone < 3 || !fixOn) { jump = null; afterFix = false; reveal(ex); }   // au tout début, l'écoute se cale : pas de saut
        else if (!jump || ex < jump.to || ex > jump.to + 4) jump = { to: ex };   // saut : on attend la confirmation
        else if (fixing || Date.now() < calmUntil) { if (!jump) jump = { to: ex }; }   // juste après une correction : on laisse à l'élève le temps de reprendre
        else { // le saut se confirme : les mots passés n'ont pas été récités
          const from = maxDone + 1;
          if (TEST) window.__recite?.gaps.push([from, jump.to - 1]);
          // après une correction, l'élève a continué plus loin au lieu de reprendre : on le suit (pas de nouvelle correction en chaîne)
          if (fixOn && !afterFix && !said.has(from)) { jump = null; correctAt(from); }   // l'élève reprend au mot oublié : rien n'est affiché après
          else {
            for (let i = from; i < jump.to; i++) { const w = wordEl(`${flat[i].a}:${flat[i].w}`); if (w) { w.classList.remove('hid', 'ok'); w.classList.add('skip'); } }
            jump = null; afterFix = false; reveal(ex);
          }
        }
        const nx = flat[maxDone + 1]; setCur(nx ? `${nx.a}:${nx.w}` : '');
      }
      // dernier mot du passage : il n'y a plus de mot « attendu » après lui
      const ob = e.observed?.[0]?.word;
      if (ob && st === 'locked' && ob.surah === s && idx.get(refKey(ob)) === flat.length - 1 && ex === flat.length - 1) reveal(flat.length - 1);
    } else if (e.type === 'checker') {
      const k = refKey(e.location), sp = wordEl(k);
      const prev = marks.get(e.id);
      if (prev?.k && prev.k !== k) wordEl(prev.k)?.classList.remove('sus', 'err');
      marks.set(e.id, { e, k, state: e.state });
      if (!sp) return;
      sp.classList.remove('sus', 'err', 'add');
      // « soupçonné » : rien à l'écran tant que ce n'est pas confirmé (sinon l'élève voit des alertes qui disparaissent).
      if (e.state === 'confirmed') {
        sp.classList.add('err'); sp.classList.remove('hid', 'ok');
        if (e.errorClass === 'added_word') sp.classList.add('add');
        // passage sauté : la suite du verset n'a pas été récitée, elle passe en gris (pas en vert)
        if (e.errorClass === 'skipped_passage') for (let i = idx.get(k) + 1; i < flat.length && flat[i].a === e.location.ayah; i++) {
          const w = wordEl(`${flat[i].a}:${flat[i].w}`); if (w && !w.classList.contains('err')) { w.classList.remove('ok', 'hid'); w.classList.add('skip'); }
        }
        if (navigator.vibrate) try { navigator.vibrate(120); } catch (x) { /* */ }
        const ei = idx.get(k);
        if (fixOn && e.errorClass !== 'added_word' && ei != null && ei >= maxDone - 2) sayWord(ei, 'error');
        drawErrors();
      } else if (e.state === 'resolved') { if (idx.get(k) <= maxDone) { sp.classList.add('ok'); sp.classList.remove('hid'); } else if (hide) sp.classList.add('hid'); drawErrors(); }   // pas de mot affiché plus loin que l'élève
      else drawErrors();
    }
  }

  function drawErrors(final = false) {
    const list = [...marks.values()].filter(m => m.state === 'confirmed');
    if (!list.length && !final) { errsBox.innerHTML = ''; return; }
    errsBox.innerHTML = `<div class="card rm-errs"><b>${list.length ? `${list.length} point${list.length > 1 ? 's' : ''} à revoir` : 'Aucune erreur repérée'}</b>
      ${list.length ? '<span class="small mut">L\'application peut se tromper : réécoutez le mot, et touchez « C\'était juste » si vous l\'aviez bien récité.</span>' : ''}
      ${list.map(m => {
        const f = flat[idx.get(m.k)], [t, d] = LABEL[m.e.errorClass] || ['À vérifier', ''];
        return `<div class="rm-err"><span class="rm-tag ${m.e.errorClass}">${t} ?</span>
          <span class="ar rm-w">${f ? esc(f.ar) : ''}</span><span class="small mut">verset ${m.e.location.ayah}${d ? ' · ' + d : ''}</span>
          <span class="rm-acts">${f ? `<button class="btn soft sm" data-play="${m.k}">▶ Écouter</button>` : ''}<button class="btn ghost sm" data-ok="${esc(m.e.id)}" title="L'application s'est trompée">✓ C'était juste</button></span></div>`;
      }).join('')}</div>`;
  }
  errsBox.addEventListener('click', async ev => {
    const okb = ev.target.closest('[data-ok]');
    if (okb) { // fausse alerte : l'élève la retire
      const m = marks.get(okb.dataset.ok);
      if (m) { m.state = 'dismissed'; const sp = wordEl(m.k); if (sp) { sp.classList.remove('err', 'add', 'sus'); sp.classList.add('ok'); } }
      drawErrors(!mic); return;
    }
    const b = ev.target.closest('[data-play]'); if (!b) return;
    const f = flat[idx.get(b.dataset.play)]; if (!f) return;
    b.disabled = true;
    try { const r = await wordAudio({ s, a: f.a, ar: f.ar }); audio.src = r.url; await audio.play(); }
    catch (e) { try { audio.src = verseAudio(s, f.a); await audio.play(); } catch (x) { toast('Son indisponible.'); } }
    b.disabled = false;
  });

  // Pendant que le récitateur parle, le micro est mis en silence : sa voix n'est pas prise pour celle de l'élève.
  const hush = on => { try { gate?.getAudioTracks().forEach(t => { t.enabled = !on; }); } catch (e) { /* */ } };
  async function sayWord(i, why) {
    const f = flat[i]; if (!f || fixing || !mic || said.has(i)) return;
    said.add(i); fixing = true; hush(true);
    if (TEST) window.__recite?.fixes.push([i, why]);
    const sp = wordEl(`${f.a}:${f.w}`); sp?.classList.add('peek');
    setStatus(why === 'stuck' ? '🔊 Le mot suivant…' : '🔊 Écoutez le mot juste…', 'warn');
    try {
      const r = await wordAudio({ s, a: f.a, ar: f.ar });
      audio.src = r.url; audio.currentTime = 0;
      await audio.play();
      await new Promise(res => { const done = () => { audio.removeEventListener('ended', done); res(); }; audio.addEventListener('ended', done); setTimeout(done, r.word ? 4000 : 12000); });
    } catch (e) { /* son indisponible : on continue sans */ }
    audio.pause(); sp?.classList.remove('peek');
    if (why === 'stuck' && sp && i > maxDone) {   // mot soufflé : il reste affiché (en doré), et on passe au suivant
      sp.classList.remove('hid'); sp.classList.add('aided');
      maxDone = i; const nx = flat[i + 1]; setCur(nx ? `${nx.a}:${nx.w}` : '');
      if (GAME && mic && !roundEnding && maxDone >= flat.length - 1) { roundEnding = true; setTimeout(() => { if (mic) stop(); }, 1800); }
    }
    await new Promise(r => setTimeout(r, 250));   // la fin du son ne doit pas être entendue par le micro
    if (!promptOn) hush(false); fixing = false; lastMove = Date.now(); calmUntil = Date.now() + 3000;
    if (mic) setStatus(why === 'stuck' ? 'À vous : continuez.' : 'À vous : reprenez à partir de ce mot.', 'good');
  }
  // Correction : on revient au mot fautif. Ce qui avait été affiché après lui est de nouveau caché,
  // et l'affichage repart de là, au rythme de l'élève qui reprend à partir de ce mot.
  function correctAt(i) {
    if (!mic || fixing || said.has(i) || !flat[i]) return;
    const w = wordEl(`${flat[i].a}:${flat[i].w}`); if (w) { w.classList.remove('hid', 'ok', 'skip'); w.classList.add('err'); }
    maxDone = i; jump = null; afterFix = true;
    const nx = flat[i + 1]; setCur(nx ? `${nx.a}:${nx.w}` : '');
    sayWord(i, 'error');
  }
  // L'élève bloque (plus rien n'avance pendant 5 s) : le récitateur lui souffle le mot suivant, une fois par mot.
  const watchStuck = () => {
    clearInterval(stuckT);
    stuckT = setInterval(() => {
      if (!mic || !fixOn || fixing || promptOn || (maxDone < 0 && !GAME)) return;
      const next = maxDone + 1;
      const idle = Date.now() - lastMove, lost = lostAt && Date.now() - lostAt > 2500;
      // délai avant de souffler : plus long en début de verset (on y respire), et jamais plus court que les pauses de l'élève
      const wait = GAME && next === 0 ? 6000 : Math.min(15000, Math.max(flat[next]?.w === 1 ? 9000 : 5000, maxGap * 1.4));
      if (next >= flat.length || hinted === next || (idle < wait && !lost) || Date.now() - heardAt < 2500) return;
      hinted = next; sayWord(next, 'stuck');
    }, 700);
  };
  function resetMarks() {
    marks.clear(); maxDone = -1; errsBox.innerHTML = '';
    $$('.rw', page).forEach(x => { x.className = 'rw' + (hide ? ' hid' : ''); });
  }

  const prog = $('#rm-prog', el);
  onProg = p => {
    if (p.fromCache) return;
    prog.hidden = false; prog.firstElementChild.style.width = Math.round((p.fraction || 0) * 100) + '%';
    setStatus(`Première utilisation : téléchargement de l'outil d'écoute (${Math.round((p.fraction || 0) * 100)} %)… une seule fois.`);
  };

  async function start(ready) {
    micBtn.disabled = true;
    // iPhone : le son n'est permis que s'il démarre pendant un toucher. On « ouvre » le lecteur maintenant
    // (silence très court) pour que la voix du récitateur puisse ensuite corriger sans toucher l'écran.
    if (fixOn && !promptOn) { try { audio.src = SILENCE; audio.play().catch(() => {}); } catch (e) { /* */ } }
    // iPhone : micro et son ouverts tout de suite, pendant le toucher (avant toute attente)
    let prep = null;
    try { prep = MOD?.prepareMicrophone?.() || null; } catch (e) { prep = null; }
    setStatus('Préparation de l\'écoute…');
    let tw;
    try { tw = await engine(); }
    catch (e) {
      prep?.release();
      console.error('Tilawa', e);
      micBtn.disabled = false; prog.hidden = true;
      setStatus('L\'outil d\'écoute n\'a pas pu se charger. Vérifiez votre connexion et réessayez.', 'warn');
      status.insertAdjacentHTML('beforeend', `<small class="rm-detail">Détail : ${esc(errText(e) || 'inconnu')}</small>`);
      return;
    }
    prog.hidden = true;
    if (ready) { try { await ready; } catch (e) { /* */ } }
    if (!alive) return;
    resetMarks();
    session = tw.startMemorization({ surah: s, fromAyah: from, toAyah: to }, { confirm: TUNE.confirm, ...(TUNE.minConfidence != null && { minConfidence: TUNE.minConfidence }) });
    if (TEST) window.__recite = { log: [], shown: [], fixes: [], gaps: [], t0: Math.round(performance.now()), get marks() { return [...marks.values()].map(m => ({ cls: m.e.errorClass, at: m.k, state: m.state })); }, get done() { return maxDone + 1; }, total: flat.length };
    if (TEST) session.subscribe(e => window.__recite.log.push({ t: Math.round(performance.now()), type: e.type, st: e.state, cls: e.errorClass, at: e.location ? `${e.location.ayah}:${e.location.word}` : e.expected ? `${e.expected.ayah}:${e.expected.word}` : '' }));
    session.subscribe(onEvent);
    rec = []; recLen = 0;
    session.onAudio?.(pcm => { if (recLen < 16000 * 600) { rec.push(pcm.slice()); recLen += pcm.length; } });
    if (!prep) { try { prep = MOD?.prepareMicrophone?.() || null; } catch (e) { prep = null; } }
    try { mic = await tw.listen(session, prep ? { prepared: prep } : {}); gate = prep ? await prep.stream.catch(() => null) : null; }
    catch (e) {
      prep?.release();
      micBtn.disabled = false; session = null;
      const r = e?.reason;
      setStatus(r === 'denied' ? 'Le micro est refusé : autorisez-le dans les réglages du navigateur pour ce site.' : r === 'insecure-context' ? 'Le micro demande une connexion sécurisée (https).' : 'Aucun micro disponible sur cet appareil.', 'warn');
      return;
    }
    if (promptOn) hush(true);
    wake = keepAwake(); lastMove = Date.now(); hinted = -1; jump = null; lostAt = 0; afterFix = false; lastEx = null; maxGap = 0; said.clear(); watchStuck();
    micBtn.disabled = false; micBtn.classList.add('on'); micBtn.textContent = '⏹'; micBtn.setAttribute('aria-label', 'Terminer');
    $('#rm-hint', el).disabled = false; $('#rm-reset', el).disabled = false;
    lockSettings(true);
    setStatus(promptOn ? '🔊 Écoutez le verset…' : GAME ? 'À vous : récitez la suite de mémoire.' : 'Je vous écoute… commencez à réciter.');
    setCur(flat[0] ? `${flat[0].a}:${flat[0].w}` : '');
    roundEnding = false; hints = 0;
  }

  async function stop(show = true) {
    const m = mic, ses = session; mic = null; session = null;
    clearInterval(stuckT); audio.pause(); hush(false); fixing = false; gate = null;
    wake?.(); wake = null;
    micBtn.classList.remove('on'); micBtn.textContent = '🎙️'; micBtn.setAttribute('aria-label', 'Commencer à réciter');
    $('#rm-hint', el).disabled = true; lockSettings(false);
    if (!m) return;
    micBtn.disabled = true; setStatus('Je termine l\'analyse…');
    try { await m.stop(); } catch (e) { /* déjà arrêté */ }
    micBtn.disabled = false;
    // erreurs confirmées à la toute fin (au moment de l'arrêt) : on les ajoute aussi
    try {
      for (const x of ses?.mistakes?.() || []) {
        if (marks.get(x.id)?.state === 'confirmed' || marks.get(x.id)?.state === 'dismissed') continue;
        const i = idx.get(refKey(x.location));
        if (i == null || i > maxDone) continue;   // après le dernier mot récité : l'élève s'est arrêté là, ce n'est pas un oubli
        onEvent({ ...x, type: 'checker', state: 'confirmed' });
      }
    } catch (e) { /* */ }
    if (!alive || !show) { ses?.dispose?.(); return; }
    setCur('');
    if (GAME) { endRound(); ses?.dispose?.(); return; }
    const errs = [...marks.values()].filter(x => x.state === 'confirmed').length;
    const doneWords = maxDone + 1;
    if (doneWords < 2) { setStatus('Je n\'ai presque rien entendu. Rapprochez-vous du micro et récitez à voix haute.', 'warn'); ses?.dispose?.(); return; }
    if (PROG) {   // note de la récitation, pour laver l'alluwa du programme
      let good = 0; flat.forEach((f, i) => { const w = wordEl(`${f.a}:${f.w}`); if (w && w.classList.contains('ok') && !said.has(i) && !w.dataset.hint) good++; });
      const score = Math.max(0, Math.round(100 * good / (flat.length || 1)));
      try { localStorage.setItem('alk.hifz.res', JSON.stringify({ s, from, to, score, at: Date.now() })); } catch (e) { /* */ }
      setTimeout(() => errsBox.insertAdjacentHTML('afterbegin', `<div class="notice ${score >= 80 ? 'good' : 'warn'}" style="text-align:center;margin-bottom:10px"><b>${score}/100</b> · ${score >= 80 ? 'Passage validé pour votre alluwa.' : 'Il faut 80/100 pour laver l\'alluwa : reprenez le passage avec le guide, puis récitez à nouveau.'}<div style="margin-top:8px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">${score >= 80 ? '<a class="btn sm" href="#/programme">✓ Retour à ma planche</a>' : `<a class="btn sm" href="#/programme/memoriser/${s}/${from}-${to}">🧠 Revoir avec le guide</a><a class="btn ghost sm" href="#/programme">Ma planche</a>`}</div></div>`), 0);
    }
    if (!errs && doneWords >= flat.length - 1) { setStatus('Macha Allah ! Récitation sans erreur repérée.', 'good'); confetti(); }
    else setStatus(errs ? `Terminé : ${errs} point${errs > 1 ? 's' : ''} à revoir ci-dessous.` : 'Terminé.', errs ? 'warn' : 'good');
    // le texte complet réapparaît pour comparer
    $$('.rw.hid', page).forEach(x => x.classList.remove('hid'));
    drawErrors(true);
    if (recLen > 16000) errsBox.insertAdjacentHTML('beforeend', `<p class="small mut" style="text-align:center;margin-top:8px">Un résultat bizarre ? <a href="#" id="rm-dl">Télécharger mon enregistrement</a> et l'envoyer à l'équipe.</p>`);
    ses?.dispose?.();
  }
  function wavBlob() {
    const pcm = new Int16Array(recLen); let o = 0;
    for (const c of rec) for (let i = 0; i < c.length; i++) pcm[o++] = Math.max(-1, Math.min(1, c[i])) * 32767;
    const b = new ArrayBuffer(44 + pcm.byteLength), v = new DataView(b), w = (p, t) => [...t].forEach((ch, i) => v.setUint8(p + i, ch.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + pcm.byteLength, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, pcm.byteLength, true);
    new Int16Array(b, 44).set(pcm); return new Blob([b], { type: 'audio/wav' });
  }
  errsBox.addEventListener('click', ev => {
    if (ev.target.id !== 'rm-dl') return; ev.preventDefault();
    const a = document.createElement('a'); a.href = URL.createObjectURL(wavBlob()); a.download = `recitation-${s}-${from}-${to}.wav`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });

  function lockSettings(on) { ['#rm-s', '#rm-from', '#rm-to'].forEach(q => { $(q, el).disabled = on; }); }

  micBtn.addEventListener('click', () => (mic ? stop() : GAME ? (G.cur ? playRound(false) : G.round > 0 && G.round < G.rounds ? playRound(true) : startGame()) : start()));
  $('#rm-reset', el).addEventListener('click', async () => { if (GAME) { if (mic) await stop(); return; } await stop(false); resetMarks(); setStatus('Touchez le micro, puis récitez posément.'); $('#rm-reset', el).disabled = true; });
  $('#rm-hint', el).addEventListener('click', () => {
    const c = page.querySelector('.rw.cur') || page.querySelector('.rw.hid'); if (!c) return;
    if (GAME) { hints++; c.dataset.hint = '1'; }
    c.classList.add('peek'); setTimeout(() => c.classList.remove('peek'), 2200);
  });
  $('#rm-fix', el).addEventListener('change', e => { fixOn = e.target.checked; savePref({ ...loadPref(), fix: fixOn }); });
  $('#rm-hide', el).addEventListener('change', e => {
    hide = e.target.checked; page.classList.toggle('hiding', hide);
    $$('.rw', page).forEach(x => x.classList.toggle('hid', hide && !x.classList.contains('ok') && !x.classList.contains('err')));
    savePref({ s, from, to, hide, fix: fixOn });
  });
  $('#rm-s', el).addEventListener('change', e => { s = +e.target.value; from = 1; to = Math.min(surah(s).ayahs, 20); fillRange(); draw(); history.replaceState(history.state, '', `#/reciter/${s}`); });
  $('#rm-from', el).addEventListener('change', e => { from = +e.target.value; to = Math.min(Math.max(to, from), from + 19); fillRange(); draw(); });
  $('#rm-to', el).addEventListener('change', e => { to = +e.target.value; draw(); });

  /* ---------- Défi ---------- */
  const gbox = $('#rm-game', el);
  const scopeName = g => g.scopeLabel || (g.scope === 'mine' ? 'Ce que j\'ai appris' : g.scope === 'one' ? `Sourate ${surah(g.one).name}` : SCOPES[g.scope][0]);
  const myName = () => (ctx.me?.full_name || loadG().name || '').trim().split(/\s+/)[0] || '';
  const ayahCount = k => k === 'mine' ? G.learnt.size : (k === 'one' ? [surah(G.one)] : SURAHS.filter(x => x.num >= SCOPES[k][1] && x.num <= SCOPES[k][2])).reduce((n, x) => n + x.ayahs, 0);
  const MEDAL = v => v >= 90 ? '🥇' : v >= 75 ? '🥈' : v >= 55 ? '🥉' : '📖';
  const dots = () => `<div class="rm-dots" aria-label="Manche ${G.round} sur ${G.rounds}">${Array.from({ length: G.rounds }, (_, i) => { const r = G.results[i]; return `<i class="${r ? (r.score >= 75 ? 'ok' : r.score >= 50 ? 'mid' : 'low') : i === G.round - 1 ? 'now' : ''}"></i>`; }).join('')}</div>`;
  // compteur animé (score qui monte, anneau qui se remplit)
  const countUp = (node, to, ms = 1100) => { if (!node) return; const t0 = performance.now(); const tick = t => { const k = Math.min(1, (t - t0) / ms), v = Math.round(to * (1 - Math.pow(1 - k, 3))); node.textContent = v; node.closest('.rm-ring')?.style.setProperty('--p', v); if (k < 1) requestAnimationFrame(tick); }; requestAnimationFrame(tick); };
  function setupGame() {
    G.cur = null; G.round = 0; G.results = [];
    page.innerHTML = ''; page.hidden = true; errsBox.innerHTML = ''; micBtn.disabled = false;
    if (DUEL?.r?.length) {   // un ami nous défie : mêmes versets, on compare à la fin
      gbox.innerHTML = `<div class="card rm-duel"><div class="rm-duel-ic">⚔️</div><b class="rm-duel-t">${esc(DUEL.n || 'Un ami')} vous défie !</b>
        <div class="rm-duel-sc"><span>Score à battre</span><b>${DUEL.t}<small>/100</small></b></div>
        <div class="rm-chips-ro"><span>📖 ${esc(DUEL.sc || '')}</span><span>🎯 ${DUEL.r.length} manches</span><span>🔢 ${DUEL.k || 3} verset${(DUEL.k || 3) > 1 ? 's' : ''}</span></div>
        <p class="small mut" style="margin:0">Mêmes versets que ${esc(DUEL.n || 'votre ami')} : ferez-vous mieux ?</p>
        <label class="rm-tog"><input type="checkbox" id="g-fix"${fixOn ? ' checked' : ''}><span></span> Le récitateur me corrige</label>
        <button class="btn acc block rm-play" id="g-go">⚔️ Relever le défi</button></div>`;
      setStatus('Touchez « Relever le défi » quand vous êtes prêt.'); return;
    }
    const best = loadG().best || {};
    const canMine = [...G.learnt].some(k => { const [s, a] = k.split(':').map(Number); return G.learnt.has(s + ':' + (a + 1)); });
    if (G.scope === 'mine' && !canMine) G.scope = 'amma';
    const tiles = [...(canMine ? [['mine', 'Ce que j\'ai appris', `${G.learnt.size} verset${G.learnt.size > 1 ? 's' : ''}`]] : []), ...Object.entries(SCOPES).map(([k, [l, a, b]]) => [k, l.replace(/ \(.*\)/, ''), k === 'all' ? '114 sourates' : `sourates ${a} à ${b}`]), ['one', 'Une sourate', 'au choix']];
    gbox.innerHTML = `<div class="card rm-lobby">
      <span class="rm-lab">1 · Où vous tester ?</span>
      <div class="rm-tiles">${tiles.map(([k, l, sub]) => `<button type="button" class="rm-tile${G.scope === k ? ' on' : ''}" data-scope="${k}"><b>${esc(l)}</b><small>${esc(sub)}</small>${best[k === 'mine' ? 'Ce que j\'ai appris' : k === 'one' ? `Sourate ${surah(G.one).name}` : SCOPES[k]?.[0]] != null ? `<em>🏆 ${best[k === 'one' ? `Sourate ${surah(G.one).name}` : SCOPES[k][0]]}</em>` : ''}</button>`).join('')}</div>
      <label class="rm-f" id="g-one-w"${G.scope === 'one' ? '' : ' hidden'}><select id="g-one" aria-label="Sourate">${SURAHS.filter(x => x.ayahs >= 3).map(x => `<option value="${x.num}"${x.num === G.one ? ' selected' : ''}>${x.num} · ${esc(x.name)}</option>`).join('')}</select></label>
      <span class="rm-lab">2 · Difficulté</span>
      <div class="rm-seg">${[[1, 'Facile', '1 verset'], [2, 'Moyen', '2 versets'], [3, 'Difficile', '3 versets'], [5, 'Expert', '5 versets']].map(([v, l, sub]) => `<button type="button" data-n="${v}" class="${G.n === v ? 'on' : ''}"><b>${l}</b><small>${sub}</small></button>`).join('')}</div>
      <span class="rm-lab">3 · Manches</span>
      <div class="rm-seg sm">${[3, 5, 10].map(v => `<button type="button" data-r="${v}" class="${G.rounds === v ? 'on' : ''}"><b>${v}</b></button>`).join('')}</div>
      <label class="rm-tog"><input type="checkbox" id="g-fix"${fixOn ? ' checked' : ''}><span></span> Le récitateur me corrige</label>
      <button class="btn acc block rm-play" id="g-go">▶ Jouer</button>
      <p class="small mut" style="margin:0;text-align:center">${ayahCount(G.scope).toLocaleString('fr')} versets possibles · tirage au hasard</p></div>`;
    setStatus('Choisissez votre défi, puis touchez « Jouer ».');
  }
  gbox.addEventListener('change', e => {
    if (e.target.id === 'g-one') { G.one = +e.target.value; saveG({ ...loadG(), set: { scope: G.scope, one: G.one, n: G.n, rounds: G.rounds } }); setupGame(); }
    if (e.target.id === 'g-fix') { fixOn = e.target.checked; savePref({ ...loadPref(), fix: fixOn }); }
  });
  gbox.addEventListener('click', e => {
    const t = e.target.closest('[data-scope],[data-n],[data-r]'); if (!t || mic) return;
    if (t.dataset.scope) G.scope = t.dataset.scope; else if (t.dataset.n) G.n = +t.dataset.n; else G.rounds = +t.dataset.r;
    saveG({ ...loadG(), set: { scope: G.scope, one: G.one, n: G.n, rounds: G.rounds } }); setupGame();
  });
  gbox.addEventListener('click', e => {
    if (e.target.closest('#g-duel')) return shareDuel();
    if (e.target.closest('#g-img')) return shareImg();
    if (e.target.closest('#g-go') || e.target.closest('#g-again')) return startGame();
    if (e.target.closest('#g-next')) return playRound(true);
    if (e.target.closest('#g-menu')) return DUEL ? ctx.go('reciter/defi') : setupGame();
    if (e.target.closest('#g-replay')) { audio.src = promptAudio(G.cur.s, G.cur.a); audio.play().catch(() => {}); }
  });
  async function shareDuel() {
    let name = myName();
    if (!name) {
      const v = await modal({ title: 'Votre prénom', body: '<p class="small mut">Il s\'affichera chez votre ami : « … vous défie ».</p><input id="g-name" maxlength="24" autocomplete="given-name" placeholder="Votre prénom">', actions: [{ label: 'Annuler', value: null, ghost: true }, { label: 'Continuer', value: 'ok' }], onMount: o => o.querySelector('#g-name').focus() });
      if (!v) return; name = (document.querySelector('#g-name')?.value || '').trim().slice(0, 24) || 'Un ami';
    }
    if (!ctx.me) saveG({ ...loadG(), name });
    const code = b64e({ v: 1, n: name, sc: G.last.scope, k: G.n, r: G.results.map(r => [r.s, r.a]), t: G.last.avg });
    const url = `${SITE()}#/reciter/defi/${code}`;
    const text = `⚔️ ${name} te défie sur Alkabirou : ${G.last.avg}/100 au Défi mémorisation (${G.last.scope}). Mêmes versets pour toi : feras-tu mieux ?`;
    const wa = `https://wa.me/?text=${encodeURIComponent(text + '\n' + url)}`;
    await modal({ title: '⚔️ Défier un ami', body: `<p class="small mut">Votre ami récitera exactement les mêmes versets, puis vos scores s'afficheront côte à côte.</p>
      <div class="rm-sharebtns"><a class="btn acc" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>${navigator.share ? '<button class="btn soft" id="sh-any">Autre appli…</button>' : ''}<button class="btn ghost" id="sh-copy">Copier le lien</button></div>`,
      actions: [{ label: 'Fermer', value: null, ghost: true }],
      onMount: o => {
        o.querySelector('#sh-any')?.addEventListener('click', () => navigator.share({ title: 'Défi Alkabirou', text, url }).catch(() => {}));
        o.querySelector('#sh-copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(text + '\n' + url); toast('Lien copié : collez-le où vous voulez.', 'good'); } catch (x) { prompt('Copiez ce lien :', url); } });
      } });
  }
  async function shareImg() {
    const blob = await shareImage({ ...G.last, name: myName() });
    if (!blob) return toast('Image indisponible.');
    const file = new File([blob], 'defi-alkabirou.png', { type: 'image/png' });
    const text = `Mon score au Défi mémorisation : ${G.last.avg}/100 ! Peux-tu faire mieux ? alkabirou.com`;
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'defi-alkabirou.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Image enregistrée : publiez-la sur TikTok, Instagram ou votre statut WhatsApp.', 'good');
  }
  function startGame() {
    if ($('#rm-tier', el).innerHTML.trim()) { toast('Choisissez d\'abord votre écoute, juste au-dessus.'); $('#rm-tier', el).scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    G.round = 0; G.results = []; playRound(true);
  }
  async function playRound(fresh) {
    if (fresh) { G.round++; G.cur = G.fixed ? { s: G.fixed[G.round - 1][0], a: G.fixed[G.round - 1][1] } : TEST?.defi ? { s: TEST.defi.s, a: TEST.defi.a } : pickStart(G); }
    const { s: su, a } = G.cur;
    s = su; from = a + 1; to = Math.min(a + G.n, surah(su).ayahs); page.hidden = false;
    if (G.scope === 'mine' && !G.fixed) { let t = from; while (t < to && G.learnt.has(su + ':' + (t + 1))) t++; to = t; }
    // le son du verset est lancé DANS le toucher (sinon l'iPhone le bloque)
    promptOn = true; audio.src = promptAudio(su, a); audio.currentTime = 0;
    const done = () => { promptOn = false; if (mic) { hush(false); setStatus('À vous : récitez la suite de mémoire.', 'good'); lastMove = Date.now(); } };
    audio.onended = done; audio.onerror = done; audio.play().catch(done);
    // micro ouvert tout de suite (toucher), le texte se charge pendant ce temps
    const ready = draw(); start(ready);
    const words = (await wordsOf(su))[a - 1] || [];
    gbox.innerHTML = `<div class="card rm-gq">
      <div class="row between" style="align-items:center"><span class="rm-lab" style="margin:0">Manche ${G.round} / ${G.rounds}</span>${dots()}</div>
      <div class="rm-gverse-w"><div class="rm-gmeta"><span>Sourate <b>${esc(surah(su).name)}</b> · verset ${a}</span><button class="rm-replay" id="g-replay" aria-label="Réécouter le verset">🔊</button></div>
        <div class="ar rm-gverse" dir="rtl">${words.map(esc).join(' ')} <span class="rm-end">${arabicDigits(a)}</span></div></div>
      <div class="rm-gask">🎙️ Récitez la suite de mémoire : <b>${to - a} verset${to - a > 1 ? 's' : ''}</b> <span class="mut">(${from === to ? `verset ${from}` : `versets ${from} à ${to}`})</span></div></div>`;
    hints = 0;
  }
  function endRound() {
    const total = flat.length || 1;
    let good = 0;
    flat.forEach((f, i) => { const w = wordEl(`${f.a}:${f.w}`); if (w && w.classList.contains('ok') && !said.has(i) && !w.dataset.hint) good++; });
    const errs = [...marks.values()].filter(x => x.state === 'confirmed').length;
    const score = Math.max(0, Math.round(100 * good / total));
    G.results.push({ s, a: G.cur.a, to, score, errs, help: said.size + hints });
    $('#rm-reset', el).disabled = true;
    $$('.rw.hid', page).forEach(x => x.classList.remove('hid'));
    drawErrors(true);
    const last = G.round >= G.rounds;
    if (!last) {
      setStatus(`Manche ${G.round} : ${score}/100${errs ? ` · ${errs} erreur${errs > 1 ? 's' : ''}` : ''}.`, score >= 75 ? 'good' : 'warn');
      gbox.insertAdjacentHTML('beforeend', `<div class="card rm-gend"><div class="rm-ring sm" style="--p:0"><b class="rm-cnt">0</b></div><div><b>${score >= 90 ? 'Macha Allah !' : score >= 60 ? 'Bien joué !' : 'Courage, continuez !'}</b><div class="small mut">${errs ? `${errs} erreur${errs > 1 ? 's' : ''}` : 'Aucune erreur'}${said.size + hints ? ` · ${said.size + hints} aide${said.size + hints > 1 ? 's' : ''}` : ''}</div></div><button class="btn acc" id="g-next">Manche suivante →</button></div>`);
      countUp(gbox.querySelector('.rm-gend .rm-cnt'), score, 800);
      micBtn.disabled = true; setTimeout(() => { micBtn.disabled = false; }, 400);
      G.cur = null; return;
    }
    const avg = Math.round(G.results.reduce((n, r) => n + r.score, 0) / G.results.length);
    const lvl = LEVELS.find(([m]) => avg >= m)[1];
    const st = loadG(), key = scopeName(G), best = st.best || {};
    const hadBest = best[key] != null, record = !hadBest || avg > best[key];
    if (record) { best[key] = avg; saveG({ ...st, best }); }
    if (avg >= 80) confetti();
    G.cur = null;
    const duelBox = DUEL?.r ? (() => { const win = avg > DUEL.t, tie = avg === DUEL.t; return `<div class="rm-vs ${win ? 'win' : tie ? 'tie' : 'lose'}"><div class="me"><b>${avg}</b><span>Vous</span></div><i>${win ? '🏆' : tie ? '🤝' : '⚔️'}</i><div><b>${DUEL.t}</b><span>${esc(DUEL.n || 'Votre ami')}</span></div></div>
        <p class="rm-vs-t">${win ? 'Vous gagnez le duel !' : tie ? 'Égalité parfaite !' : `${esc(DUEL.n || 'Votre ami')} gagne… cette fois !`}</p>`; })() : '';
    gbox.innerHTML = `<div class="card rm-gsum alluwa">
      <span class="rm-lab" style="text-align:center">${esc(key)} · ${G.results.length} manche${G.results.length > 1 ? 's' : ''}</span>
      <div class="rm-ring" style="--p:0"><div class="rm-gscore"><b class="rm-cnt">0</b><span>/100</span></div></div>
      <div class="rm-glvl"><span class="rm-medal">${MEDAL(avg)}</span> ${esc(lvl)}</div>${record && (hadBest || avg >= 55) ? '<div class="rm-record">🏆 Nouveau record</div>' : ''}
      ${duelBox}
      <ol class="rm-glist">${G.results.map((r, i) => `<li><span class="rm-gi">${i + 1}</span><span class="rm-gn">${esc(surah(r.s).name)} <small>${r.to > r.a + 1 ? `${r.a + 1}–${r.to}` : r.a + 1}</small>${r.score < 75 ? ` <a class="small" href="#/reciter/${r.s}">réviser</a>` : ''}</span><span class="rm-gbar"><i style="width:${r.score}%" class="${r.score >= 75 ? 'ok' : r.score >= 50 ? 'mid' : 'low'}"></i></span><b>${r.score}</b></li>`).join('')}</ol>
      <div class="rm-share"><button class="btn rm-wa" id="g-duel">⚔️ ${DUEL?.r ? 'Renvoyer le défi' : 'Défier un ami'}</button><button class="btn rm-tt" id="g-img">🎬 Partager sur TikTok</button></div>
      <div class="row" style="justify-content:center;gap:8px;margin-top:4px"><button class="btn ghost" id="g-again">↻ Rejouer</button><button class="btn ghost" id="g-menu">Changer de défi</button></div></div>`;
    countUp(gbox.querySelector('.rm-gsum .rm-cnt'), avg);
    G.last = { avg, lvl, scope: key, rounds: G.results.length };
    setStatus(`Défi terminé : ${avg}/100 · ${lvl}.`, avg >= 75 ? 'good' : 'warn');
    page.innerHTML = ''; page.hidden = true; errsBox.innerHTML = '';
    gbox.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  if (GAME) {
    // Le Défi teste d'abord ce qui est appris : choisi d'office la première fois, et toujours depuis le programme.
    G.learnt = await learntVerses(ctx);
    if (MINE || (!loadG().set?.scope && G.learnt.size)) G.scope = 'mine';
    setupGame();
  } else await draw();
  // Choix de l'écoute avant le premier téléchargement (68 ou 25 Mo) : jamais de gros téléchargement sans accord.
  const tierBox = $('#rm-tier', el);
  const tierName = () => { $('#rm-tiername', el).textContent = TUNE.tier === 'lite' ? 'légère' : 'précise'; };
  tierName();
  const preload = () => engine().then(() => { tierName(); if (alive && !mic) { prog.hidden = true; if (/Préparation|téléchargement/.test(status.textContent)) setStatus('Prêt. Touchez le micro, puis récitez posément.'); } }).catch(() => {});
  function askTier() {
    tierBox.innerHTML = `<div class="card rm-tiers"><b>Choisissez votre écoute</b><span class="small mut">Téléchargée une seule fois, puis gardée sur ce téléphone.</span>
      <button class="rm-tierbtn" data-tier="full"><span>🎯 <b>Écoute précise</b> · recommandée</span><small>Repère presque toutes les erreurs · ${SIZE.full}, idéal en Wi-Fi</small></button>
      <button class="rm-tierbtn" data-tier="lite"><span>⚡ <b>Écoute légère</b></span><small>Plus rapide à télécharger · ${SIZE.lite}, repère moins d'erreurs</small></button></div>`;
    micBtn.disabled = true;
    setStatus('Choisissez votre écoute pour commencer.');
  }
  tierBox.addEventListener('click', e => {
    const b = e.target.closest('[data-tier]'); if (!b) return;
    try { localStorage.setItem(TIER_KEY, b.dataset.tier); } catch (x) { /* */ }
    if (TUNE.tier !== b.dataset.tier) { TUNE.tier = b.dataset.tier; release(); }
    tierBox.innerHTML = ''; micBtn.disabled = false; tierName(); setStatus('Préparation de l\'écoute…'); preload();
  });
  $('#rm-tierchg', el).addEventListener('click', e => { e.preventDefault(); if (mic) return; askTier(); tierBox.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  if (TEST || savedTier()) preload(); else askTier();
  if (TEST?.auto) { window.__reciteStart = () => start(); window.__reciteStop = () => stop(); window.__defi = G; }

  return () => { alive = false; audio.pause(); onProg = null; stop(false).finally(release); };
}
