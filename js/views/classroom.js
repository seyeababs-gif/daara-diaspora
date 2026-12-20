// Classe virtuelle : visio, mushaf partagé en temps réel, évaluation verset par verset,
// écoute d'un récitateur, compte-rendu et clôture du cours.
import { $, esc, toast, modal, avatar, empty, confetti, confirmBox, loader } from '../lib/dom.js';
import { fDay, fTime, DAKAR } from '../lib/time.js';
import { SURAHS, surah, KIDS_PATH, JUZ_AMMA } from '../data/surahs.js';
import { GOALS } from '../config.js';
import { keepAwake } from '../lib/awake.js';
import { COURSES, verseAudio, nextLesson, gridHTML, isPassed } from '../data/lessons.js';
import { wordPlayer, cellPop, cellSound } from '../lib/drill.js';
import { ESSENTIALS } from './student.js';
import { audioCall } from '../lib/call.js';
import { stage, sfuAvailable, MAX_SPEAKERS } from '../lib/stage.js';
import { authorName } from '../lib/reviews.js';
import { offerTitle } from '../lib/offers.js';
import { getSurahText, audioUrl, RECITERS, arabicDigits, BASMALA, OFFLINE_SURAHS, savedReciter, saveReciter, reciterOf, surahAudioUrl, hasVerseAudio, setAudio, loadToure } from '../data/quran.js';
import { schedule } from '../lib/srs.js';
import { words, letters, placeLoupe } from '../lib/mushaf.js';
import { AKH_CHAPTERS, akhChapter, akhSegments, hasText as akhHasText } from '../data/akhdari.js';

const GRADE = { ok: 'Maîtrisé', review: 'À revoir', tajwid: 'Erreur de tajwid' };

export default async function classroom(el, ctx, params) {
  // pendant le cours, l'écran ne se met pas en veille (sinon le téléphone se verrouille et coupe le son)
  const awake = keepAwake();
  const api = ctx.api, me = ctx.me, tz = ctx.tz;
  let bookings = await api.bookings();
  let b = params[0] ? bookings.find(x => x.id === params[0] || x.room === params[0]) : null;
  if (!b) {
    const now = Date.now();
    b = bookings.filter(x => x.status === 'booked' && x.starts_at + x.duration_min * 6e4 > now)[0];
    if (!b) { el.innerHTML = `<div class="card" style="margin-top:20px">${empty('Aucun cours en vue', 'Réservez un cours pour ouvrir une salle de classe.', me.role === 'parent' ? '<a class="btn" href="#/enseignants">Réserver</a>' : '')}</div>`; return; }
  }
  // Le professeur de la séance est celui du cours, quel que soit l'espace d'où il entre (un administrateur qui enseigne
  // peut entrer depuis l'espace administration) ; tous les autres participants sont des élèves (ou le parent).
  const isTeacher = b.teacher_id === me.id;
  const myRole = isTeacher ? 'teacher' : me.role === 'parent' ? 'parent' : 'student';
  // Cours de groupe : tous les inscrits partagent la même salle ; l'enseignant les voit tous.
  const isGrp = !!b.is_group;
  const people = isGrp ? bookings.filter(x => x.room === b.room && x.status !== 'cancelled') : [b];
  const pupilName = isGrp ? (isTeacher ? `Élèves (${people.length})` : b.child_name) : b.child_name;
  const memo = await api.memorization(b.child_id);
  const learning = Object.values(memo).find(m => m.state === 'learning');
  // Parcours enseigné : choisi par l'enseignant pendant le cours (gardé pour cette séance, sur chaque appareil).
  // Al-Akhdari affiche des chapitres, les autres parcours des sourates ; les outils de la classe sont les mêmes.
  const PKEY = 'daara.class.path.' + b.id;
  let path = (() => { try { return localStorage.getItem(PKEY); } catch (e) { return null; } })() || (b.subject === 'akhdari' ? 'akhdari' : 'tout');
  const isAkh = path === 'akhdari';
  const LISTS = { lecture: [1, ...JUZ_AMMA.slice().reverse()], tajwid: [1, ...JUZ_AMMA.slice().reverse()], amma: [1, ...JUZ_AMMA.slice().reverse()], essentielles: ESSENTIALS, ijaza: SURAHS.map(x => x.num), tout: KIDS_PATH };
  const listOf = pid => LISTS[pid] || KIDS_PATH;
  const surOptions = pid => listOf(pid).map(n => `<option value="${n}">${n}. ${esc(surah(n).name)} · ${surah(n).ar}</option>`).join('');
  const pathName = pid => pid === 'tout' ? 'Tout le Coran' : GOALS.find(g => g.id === pid)?.name || 'Tout le Coran';
  const S = {
    surah: isAkh ? 0 : (b.focus_surah && listOf(path).includes(b.focus_surah) ? b.focus_surah : learning?.surah && listOf(path).includes(learning.surah) ? learning.surah : listOf(path).find(n => !memo[n]) || listOf(path)[0]),
    cur: 0, word: null, letter: null, pupil: null, pupilSurah: null, hide: false, follow: true, lead: true, synced: false, size: +(localStorage.getItem('daara.qsize') || 0) || null,
    reciter: savedReciter(), repeat: 3, playing: false, evals: {}, ayahs: []
  };
  // Synchronisation robuste (téléphones qui se mettent en veille, onglets en arrière-plan) :
  // - l'enseignant envoie l'état complet à chaque geste ET toutes les 3 secondes ;
  // - l'élève redemande l'état dès qu'il se reconnecte ou revient sur l'onglet ;
  // - un message plus ancien que le dernier reçu est ignoré, un état identique ne redessine rien.
  // Couleurs par personne, sur les deux écrans : enseignant en bleu (verset, mot ou lettre),
  // élève en doré (verset seulement). L'élève déplace son soulignage sans toucher à celui de l'enseignant.
  let lastT = 0, lastKey = '', lastPT = 0;
  const chan = api.classChannel(b.room, msg => {
    if (msg.rtc) { call?.handle(msg.rtc); return; }
    if (msg.hello) { if (isTeacher) share(); else { sharePupil(); if (call) chan.send({ micSt: { muted: S.autoMuted ? !!S.prevMuted : call.muted } }); } return; }
    if (msg.pupil) {
      if (!isTeacher) return;
      if (msg.t && msg.t < lastPT) return; lastPT = msg.t || lastPT;
      if (S.pupil !== msg.pupil.cur || S.pupilSurah !== msg.pupil.surah) { S.pupil = msg.pupil.cur; S.pupilSurah = msg.pupil.surah; drawMushaf(false); }
      return;
    }
    if (msg.micCtl) { if (!isTeacher) teacherMic(msg.micCtl.on); return; }
    if (msg.micSt) { if (isTeacher) { S.pupilMuted = !!msg.micSt.muted; drawMicCtl(); } return; }
    if (!isTeacher && msg.cmd) { remote(msg.cmd); return; }
    if (isTeacher || !msg.state) return;
    if (msg.state.lead !== undefined && (msg.state.lead !== false) !== S.lead) { S.lead = msg.state.lead !== false; if (S.lead) S.follow = true; applyLead(); }
    if (!S.follow) return;
    if (!S.synced) { S.synced = true; applyLead(); toast('Écran synchronisé avec l\'enseignant.', 'good'); }
    if (msg.t && msg.t < lastT) return;
    lastT = msg.t || lastT;
    const st = msg.state, key = JSON.stringify(st);
    if (key === lastKey) return;
    lastKey = key;
    if (st.path && st.path !== path) { if (applyPath(st.path)) return; }
    S.evals = st.evals || {}; S.word = st.word ?? null; S.letter = st.letter ?? null; S.hide = !!st.hide;
    if (JSON.stringify(st.lesson || null) !== JSON.stringify(S.lesson || null)) { S.lesson = st.lesson || null; drawLesson(); }
    if (st.surah !== S.surah) { S.surah = st.surah; S.cur = st.cur; S.pupil = null; loadSurah(); }
    else { S.cur = st.cur; drawMushaf(); }
  }, st => {
    const wasDown = liveSt === 'down';
    liveSt = st; applyLive();
    if (st === 'live' && wasDown) call?.reconnected();       // le canal revient après une coupure : l'appel se répare
    if (st === 'live') { if (isTeacher) { share(); chan.send({ hello: true }); } else { chan.send({ hello: true }); sharePupil(); } }
  });
  let liveSt = null;
  // ---------- Appel audio intégré ----------
  let call = null, tapFns = [], closedPage = false;
  const roleOf = r => (r === 'teacher' ? 'teacher' : 'student');   // compte parent = souvent l'appareil de l'enfant
  const callUI = {
    toast: (m, k) => toast(m, k),
    micError(kind) { callUI._micError = kind; },
    // Cours en direct : panneau de la scène (qui a la parole, mains levées, salle)
    stage(info) { S.stageSpeaking = !!info.speaking; S.stageHand = !!info.hand; S.stageInvited = !!info.invited; drawStage(info); },
    full: () => toast('La classe est complète (8 personnes au plus dans l\'appel).', 'bad'),
    update({ peers, muted, mic, micError, stage: isStage }) {
      const btn = $('#mic', el); if (!btn) return;
      if (isStage && !isTeacher && S.stageInvited) {
        btn.textContent = '🎙 Prendre la parole'; btn.className = 'btn pulse'; btn.disabled = false;
        const dm1 = $('#dkmic', el); if (dm1) { dm1.textContent = '🎙'; dm1.classList.remove('off'); dm1.classList.add('pulse'); dm1.disabled = false; dm1.title = btn.textContent; }
      } else if (isStage && !isTeacher && !S.stageSpeaking) {
        $('#dkmic', el)?.classList.remove('pulse');
        btn.textContent = S.stageHand ? '✋ Main levée · toucher pour baisser' : '✋ Lever la main pour parler'; btn.className = 'btn ' + (S.stageHand ? '' : 'ghost'); btn.disabled = false;
        const dm0 = $('#dkmic', el); if (dm0) { dm0.textContent = '✋'; dm0.classList.toggle('off', !S.stageHand); dm0.disabled = false; dm0.title = btn.textContent; }
      } else {
        $('#dkmic', el)?.classList.remove('pulse');
        btn.textContent = micError ? '🎙 Activer le micro' : S.autoMuted ? '🎧 Écoute en cours' : muted && S.cutByTeacher ? '🔇 Coupé par l\'enseignant · toucher pour rouvrir' : muted ? '🔇 Micro coupé' : '🎙 Micro activé';
      btn.className = 'btn ' + (micError || muted ? 'ghost' : '');
      btn.disabled = !micError && !!S.autoMuted;
      const dm = $('#dkmic', el);
      if (dm) { dm.textContent = micError || muted ? '🔇' : '🎙'; dm.classList.toggle('off', !!(micError || muted)); dm.disabled = !micError && !!S.autoMuted; dm.title = btn.textContent; }
      }
      // l'élève dit à l'enseignant si son micro est ouvert (pour le bouton « Couper / rendre la parole »)
      if (!isTeacher && !S.autoMuted && muted !== S._lastMute) { S._lastMute = muted; chan.send({ micSt: { muted } }); }
      const ok = peers.filter(p => p.state === 'ok');
      const st = $('#callst', el);
      st.className = 'chip ' + (ok.length ? 'ok' : peers.some(p => p.state === 'echec') ? 'bad' : 'warn');
      const dk = $('#dkst', el); if (dk) { dk.className = 'dk-st ' + (ok.length ? 'ok' : peers.some(p => p.state === 'echec') ? 'bad' : 'warn'); dk.title = ok.length ? 'En ligne' : 'En attente / connexion'; }
      st.textContent = ok.length ? `● En ligne (${ok.length + 1})` : peers.length ? 'Connexion…' : (isTeacher ? 'En attente de l\'élève' : 'En attente de l\'enseignant');
      el.querySelectorAll('#tiles .vid').forEach(t => {
        const role = t.dataset.role, mine = roleOf(myRole) === role;
        const p = peers.find(x => roleOf(x.role) === role);
        t.querySelector('.st').textContent = mine ? (micError ? 'Micro indisponible' : muted ? 'Vous · micro coupé' : 'Vous') : p ? ({ ok: 'En ligne', connexion: 'Connexion…', coupe: 'Connexion perdue…', echec: 'Appel bloqué par le réseau' })[p.state] : 'En attente';
      });
      const parent = peers.filter(x => x.role !== 'teacher').length > 1 ? peers.find(x => x.role === 'parent') : null;
      $('#callnote', el).textContent = micError === 'refused' ? 'Le micro est refusé : autorisez-le dans les réglages du navigateur (icône de cadenas), puis touchez « Activer le micro ».'
        : micError ? 'Aucun micro trouvé sur cet appareil.'
        : peers.some(p => p.state === 'echec') ? 'Le réseau bloque l\'appel direct : utilisez la « Visio de secours ».'
        : parent ? `${parent.name} (parent) écoute aussi la séance.` : 'Le micro s\'active tout seul : parlez normalement, le texte reste synchronisé.';
      if (!isTeacher && ok.some(p => p.role === 'teacher') && !tick) $('#tbtn', el)?.click();
    },
    level(who, v) {
      let tile = null;
      if (who === 'me') tile = el.querySelector(`#tiles .vid[data-role="${roleOf(myRole)}"]`);
      else { const p = callPeers().find(x => x.id === who); if (p) tile = el.querySelector(`#tiles .vid[data-role="${roleOf(p.role)}"]`); }
      tile?.style.setProperty('--lv', Math.min(1, v * 2.2).toFixed(2));
      tile?.classList.toggle('speaking', v > 0.06);
      const dkb = tile && el.querySelector(`#dock .dk-b[data-role="${tile.dataset.role}"]`); if (dkb) { dkb.style.setProperty('--lv', Math.min(1, v * 2.2).toFixed(2)); dkb.classList.toggle('speaking', v > 0.06); }
    },
    needTap(fn) { tapFns.push(fn); const t = $('#tapsound', el); if (t) t.hidden = false; },
    // Petite vidéo ronde dans la bulle du participant (à la place de ses initiales)
    video(who, ms) {
      let tile = null;
      if (who === 'me') tile = el.querySelector(`#tiles .vid[data-role="${roleOf(myRole)}"]`);
      else { const p = callPeers().find(x => x.id === who); if (p) tile = el.querySelector(`#tiles .vid[data-role="${roleOf(p.role)}"]`); else { setTimeout(() => callUI.video(who, ms), 800); return; } }
      const v = tile?.querySelector('.mini-v'); if (!v) return;
      const dv = el.querySelector(`#dock .dk-b[data-role="${tile.dataset.role}"] .dk-v`);
      for (const x of [v, dv]) { if (!x) continue;
        if (ms) { if (x.srcObject !== ms) x.srcObject = ms; x.hidden = false; x.classList.toggle('me', who === 'me'); x.play().catch(() => {}); }
        else { x.hidden = true; x.srcObject = null; } }
      tile.classList.toggle('has-v', !!ms); dv?.parentElement.classList.toggle('has-v', !!ms);
    },
    camError(kind) { toast(kind === 'refused' ? 'La caméra est refusée : autorisez-la dans les réglages du navigateur.' : 'Aucune caméra trouvée sur cet appareil.', 'bad'); }
  };
  // ----- Cours en direct : la scène -----
  let stageInfo = null, sheet = null, knownHands = new Set();
  const since = t => { const sec = Math.max(0, Math.round((Date.now() - t) / 1000)); return sec < 60 ? `il y a ${sec} s` : `il y a ${Math.round(sec / 60)} min`; };
  const who2 = x => `${esc(x.name)}${x.place ? ` <span class="mut small">· ${esc(x.place)}</span>` : ''}`;
  function stageHTML(info) {
    const head = `<div class="row between"><b class="stg-live">● En direct</b><span class="chip line">${info.n} dans la salle${info.cap ? ' / ' + info.cap : ''}</span></div>`;
    if (info.isTeacher) {
      const sp = info.speakers, hd = info.hands, au = info.audience.filter(a => !a.speaking), full = sp.length >= info.max;
      return `<div class="stg">${head}
        <div class="stg-sec"><div class="small mut">Ont la parole (${sp.length}/${info.max})</div>
          ${sp.length ? sp.map(x => `<div class="stg-row"><span>🎙 ${who2(x)}${x.ready ? '' : ' <span class="mut small">· connexion…</span>'}</span><button class="btn ghost sm" type="button" data-take="${x.id}">Retirer la parole</button></div>`).join('') : '<p class="small mut" style="margin:4px 0">Vous seul parlez. Donnez la parole à un élève depuis les mains levées ou la salle.</p>'}</div>
        <div class="stg-sec stg-hands"><div class="small mut">✋ Mains levées (${hd.length}) ${hd.length ? '· dans l\'ordre' : ''}</div>
          ${hd.length ? hd.map((x, k) => `<div class="stg-row ${Date.now() - x.at < 8000 ? 'new' : ''}"><span><b class="stg-n">${k + 1}</b> ${who2(x)} <span class="mut small">· ${since(x.at)}</span></span><span class="row" style="gap:6px;flex-wrap:nowrap"><button class="btn sm" type="button" data-give="${x.id}" ${full ? 'disabled' : ''}>Donner la parole</button><button class="btn ghost sm" type="button" data-lower="${x.id}" aria-label="Baisser sa main" title="Baisser sa main">✕</button></span></div>`).join('') : '<p class="small mut" style="margin:4px 0">Aucune main levée.</p>'}
          ${full && hd.length ? `<p class="small mut">${info.max} personnes ont déjà la parole : retirez-la à quelqu'un pour la donner.</p>` : ''}</div>
        <details class="stg-sec"><summary class="small">Dans la salle (${au.length})</summary>
          ${au.slice(0, 150).map(x => `<div class="stg-row"><span>${x.hand ? '✋ ' : ''}${who2(x)}</span><button class="btn ghost sm" type="button" data-give="${x.id}" ${full ? 'disabled' : ''}>Donner la parole</button></div>`).join('') || '<p class="small mut">Personne pour l\'instant.</p>'}
          ${au.length > 150 ? `<p class="small mut">… et ${au.length - 150} autres.</p>` : ''}</details></div>`;
    }
    const others = info.speakers.filter(x => x.name !== 'Vous').map(x => esc(x.name));
    return `<div class="stg">${head}
      ${info.speaking ? '<p class="stg-me">🎙 Vous avez la parole : toute la salle vous entend.</p><button class="btn ghost sm" type="button" data-leave>Rendre la parole</button>'
        : info.invited ? '<div class="stg-inv"><p><b>🎙 Le professeur vous donne la parole.</b></p><div class="row" style="gap:8px"><button class="btn" type="button" data-accept>🎙 Prendre la parole</button><button class="btn ghost sm" type="button" data-decline>Plus tard</button></div></div>'
        : info.waiting ? '<p class="small">🎙 Ouverture de votre micro…</p>'
        : info.hand ? `<p class="small">${info.handSeen ? `✋ Le professeur voit votre main${info.handPos > 0 ? ` (n° ${info.handPos} dans l'ordre)` : ''} : il peut vous donner la parole.` : '✋ Main levée… envoi au professeur.'} <button class="linkish" type="button" data-unhand>Baisser la main</button></p>`
        : `<p class="small mut" style="margin:6px 0">${info.connected ? `Vous écoutez le professeur${others.length ? ', avec ' + others.join(', ') : ''}. Levez la main pour demander la parole.` : 'Connexion au direct…'}</p>`}</div>`;
  }
  // Barre flottante au-dessus de la barre d'appel : donner / retirer la parole sans faire défiler la page.
  function floatHTML(info) {
    if (info.isTeacher) {
      const sp = info.speakers, hd = info.hands, full = sp.length >= info.max;
      if (!sp.length && !hd.length) return '';
      const head = `<div class="sf-head"><b class="stg-live">● Direct</b><span class="mut small">${info.n} dans la salle</span>${hd.length ? `<span class="sf-badge">✋ ${hd.length}</span>` : ''}<button class="sf-x" type="button" data-sfmin aria-label="${S.sfMin ? 'Agrandir' : 'Réduire'}">${S.sfMin ? '▴' : '▾'}</button></div>`;
      if (S.sfMin) return head;
      const chips = sp.length ? `<div class="sf-sp">${sp.map(x => `<span class="sf-chip ${x.ready ? '' : 'wait'}">🎙 ${esc(x.name)}${x.ready ? '' : ' …'}<button type="button" data-take="${x.id}" aria-label="Retirer la parole à ${esc(x.name)}" title="Retirer la parole">✕</button></span>`).join('')}</div>` : '';
      const rows = hd.slice(0, 3).map((x, k) => `<div class="sf-row ${Date.now() - x.at < 8000 ? 'new' : ''}"><span class="sf-who"><b class="stg-n">${k + 1}</b> ${who2(x)}</span><button class="btn sm" type="button" data-give="${x.id}" ${full ? 'disabled' : ''}>Donner la parole</button><button class="btn ghost sm sf-lo" type="button" data-lower="${x.id}" aria-label="Baisser sa main" title="Baisser sa main">✕</button></div>`).join('');
      const more = hd.length > 3 ? `+ ${hd.length - 3} autre${hd.length - 3 > 1 ? 's' : ''} · ` : '';
      return `${head}${chips}${rows}${full && hd.length ? `<p class="small mut sf-note">${info.max} personnes ont déjà la parole : retirez-la à quelqu'un pour la donner.</p>` : ''}<button class="sf-more" type="button" data-sheet>${more}Voir toute la salle</button>`;
    }
    if (info.invited) return '<div class="sf-row sf-inv"><span class="sf-who"><b>🎙 Le professeur vous donne la parole.</b></span><button class="btn pulse" type="button" data-accept>Prendre la parole</button><button class="btn ghost sm" type="button" data-decline>Plus tard</button></div>';
    if (info.speaking) return '<div class="sf-row"><span class="sf-who"><b>🎙 Vous avez la parole</b> <span class="mut small">· toute la salle vous entend</span></span><button class="btn ghost sm" type="button" data-leave>Rendre la parole</button></div>';
    if (info.waiting) return '<div class="sf-row"><span class="sf-who">🎙 Ouverture de votre micro…</span></div>';
    if (info.hand) return `<div class="sf-row"><span class="sf-who">✋ ${info.handSeen ? `Main levée${info.handPos > 0 ? ` · n° ${info.handPos}` : ''}` : 'Main levée… envoi'}</span><button class="btn ghost sm" type="button" data-unhand>Baisser la main</button></div>`;
    return '';
  }
  function drawFloat(info) {
    let f = $('#stgfloat', el);
    if (!f) { f = document.createElement('div'); f.id = 'stgfloat'; f.className = 'stg-float'; f.setAttribute('role', 'region'); f.setAttribute('aria-label', 'Prise de parole'); el.appendChild(f); }
    const h = floatHTML(info);
    f.hidden = !h; f.classList.toggle('min', !!(info.isTeacher && S.sfMin));
    if (f._h !== h) { f._h = h; f.innerHTML = h; }
    document.body.classList.toggle('stg-pad', !!h);
  }
  function drawStage(info) {
    stageInfo = info;
    drawFloat(info);
    const box = $('#stagebox', el); if (!box) return;
    box.hidden = false; box.innerHTML = stageHTML(info);
    if (sheet) sheet.innerHTML = stageHTML(info);
    const dk = $('#dkstage', el), pm = $('#dkpmic', el);
    if (pm) pm.hidden = true;                                  // en direct, on retire la parole au lieu de couper un micro
    if (dk && info.isTeacher) {
      dk.hidden = false;
      const bd = dk.querySelector('.dk-badge'); bd.hidden = !info.hands.length; bd.textContent = info.hands.length;
      dk.classList.toggle('ring', info.hands.length > 0);
      // Nouvelle main levée : le professeur est prévenu (message + petite vibration).
      const fresh = info.hands.filter(h => !knownHands.has(h.id));
      knownHands = new Set(info.hands.map(h => h.id));
      if (fresh.length) { S.sfMin = false; drawFloat(info); }
      if (fresh.length === 1) toast(`✋ ${fresh[0].name} lève la main`);
      else if (fresh.length > 1) toast(`✋ ${fresh.length} nouvelles mains levées`);
      if (fresh.length) try { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(60); } catch (e) { /* */ }
    }
    callUI.update({ peers: lastPeers, muted: call?.muted ?? true, mic: true, micError: callUI._micError || null, stage: true });
  }
  const stageClick = e => {
    if (e.target.closest('[data-sfmin]')) { S.sfMin = !S.sfMin; if (stageInfo) drawFloat(stageInfo); return true; }
    if (e.target.closest('[data-sheet]')) { openSheet(); return true; }
    const g = e.target.closest('[data-give]'); if (g && call?.give) { call.give(g.dataset.give); return true; }
    const t = e.target.closest('[data-take]'); if (t && call?.take) { call.take(t.dataset.take); return true; }
    const lo = e.target.closest('[data-lower]'); if (lo && call?.lower) { call.lower(lo.dataset.lower); return true; }
    if (e.target.closest('[data-accept]') && call?.accept) { call.accept(); return true; }
    if (e.target.closest('[data-decline]') && call?.decline) { call.decline(); return true; }
    if (e.target.closest('[data-leave]') && call?.leaveStage) { call.leaveStage(); return true; }
    if (e.target.closest('[data-unhand]') && call?.raiseHand) { S.stageHand = false; call.raiseHand(false); return true; }
  };
  el.addEventListener('click', stageClick);
  // Sur téléphone : le bouton 👥 de la barre d'appel ouvre la salle par-dessus le Coran.
  async function openSheet() {
    if (!stageInfo || sheet) return;
    await modal({ title: 'La salle', body: `<div id="stgsheet">${stageHTML(stageInfo)}</div>`,
      onMount: ov => { sheet = ov.querySelector('#stgsheet'); ov.addEventListener('click', stageClick); },
      actions: [{ label: 'Fermer', value: null }] });
    sheet = null;
  }
  $('#dkstage', el)?.addEventListener('click', openSheet);
  let lastPeers = [];
  const callPeers = () => lastPeers;
  const _upd = callUI.update; callUI.update = st => { lastPeers = st.peers; _upd(st); };
  function applyLive() {
    const st = liveSt, live = el.querySelector('#live'); if (!live || !st) return;
    const T = { live: ['ok', isTeacher ? '● En direct : l\'élève voit ce que vous montrez' : '● En direct avec l\'enseignant'], down: ['bad', '● Pas de liaison en direct : rechargez la page'], local: ['warn', '● Liaison limitée à cet appareil'] }[st];
    if (T) { live.className = 'chip ' + T[0]; live.textContent = T[1]; }
  }
  const share = () => isTeacher && chan.send({ t: Date.now(), state: { path, lesson: S.lesson || null, surah: S.surah, cur: S.cur, word: S.word, letter: S.letter, hide: S.hide, evals: S.evals, lead: S.lead } });
  const command = cmd => isTeacher && chan.send({ t: Date.now(), cmd });
  const sharePupil = () => !isTeacher && S.pupil != null && chan.send({ t: Date.now(), pupil: { surah: S.surah, cur: S.pupil } });
  if (!isTeacher) chan.send({ hello: true });
  if (b.status !== 'done' && window.RTCPeerConnection && navigator.mediaDevices?.getUserMedia) {
    // Relais TURN : identifiants temporaires fournis par la fonction « turn » du serveur (si elle est configurée).
    const turn = ctx.CONFIG.SUPABASE_URL ? { url: ctx.CONFIG.SUPABASE_URL + '/functions/v1/turn', headers: { apikey: ctx.CONFIG.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + ctx.CONFIG.SUPABASE_ANON_KEY } } : null;
    const who = { name: myRole === 'teacher' ? b.teacher_name : myRole === 'parent' ? me.full_name : b.child_name, role: myRole };
    const sfuCfg = ctx.CONFIG.SUPABASE_URL ? { url: ctx.CONFIG.SUPABASE_URL + '/functions/v1/sfu', headers: { apikey: ctx.CONFIG.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + ctx.CONFIG.SUPABASE_ANON_KEY } } : null;
    // Cours public : mode « direct » (professeur entendu par tous, 5 intervenants au plus) par le serveur de diffusion.
    // S'il n'est pas configuré, on garde l'appel direct entre participants (8 personnes au plus).
    if (isGrp) {
      (async () => {
        const ok = await sfuAvailable(sfuCfg);
        if (closedPage) return;
        // Dans une grande salle, le professeur doit reconnaître chacun : « Prénom N. » et le pays.
        const full = (me.full_name || '').trim().split(/\s+/);
        const sw = isTeacher ? who : { ...who, name: authorName(b.child_is_adult ? full[0] : b.child_name, full.slice(1).join(' ')), place: me.country || '' };
        call = ok ? stage(chan, sw, callUI, { isTeacher, sfu: sfuCfg, turn, cap: b.offer?.capacity || 0, report: (why, lines) => api.reportCall?.(b.room, why, lines) }) : audioCall(chan, who, callUI, { turn });
        if (ok) el.classList.add('is-stage');
      })();
    } else call = audioCall(chan, who, callUI, { turn });
  }
  // Chaque geste est envoyé tout de suite ; ce rappel toutes les 10 s ne sert qu'à rattraper un message perdu
  // (moins de messages = beaucoup plus de classes en même temps dans le forfait Supabase).
  const beat = setInterval(() => { if (!document.hidden) { if (isTeacher) share(); else sharePupil(); } }, 10000);
  const onVis = () => { if (!document.hidden) { if (isTeacher) { share(); chan.send({ hello: true }); } else { chan.send({ hello: true }); sharePupil(); } } };
  document.addEventListener('visibilitychange', onVis);

  const jitsiUrl = () => `https://${ctx.CONFIG.JITSI_DOMAIN}/${ctx.CONFIG.ROOM_PREFIX}-${b.room}#config.prejoinPageEnabled=false&config.startWithVideoMuted=false&config.defaultLanguage=%22fr%22&config.disableDeepLinking=true&lang=fr&userInfo.displayName=${encodeURIComponent('"' + (isTeacher ? me.full_name : b.child_name) + '"')}`;

  el.innerHTML = `
  <div class="page-head"><div><h2>${isGrp ? (isTeacher ? 'Cours de groupe · ' + esc(b.offer ? offerTitle(b.offer) : '') : 'Ma classe · cours de groupe') : myRole === 'student' ? 'Ma classe' : 'Classe de ' + esc(b.child_name)}${isAkh ? ' · Al-Akhdari' : ''}${b.child_is_adult && myRole !== 'student' && !isGrp ? ' <span class="chip line" style="vertical-align:middle">Adulte</span>' : ''}</h2>
    <p class="mut">${esc(fDay(b.starts_at, tz))} · ${esc(fTime(b.starts_at, tz))}${tz !== DAKAR ? ` (${esc(fTime(b.starts_at, DAKAR))} à Dakar)` : ''} · avec ${esc(b.teacher_name)}</p></div>
    <div class="row" style="gap:8px"><span class="chip ${b.status === 'done' ? 'ok' : 'warn'}">${b.status === 'done' ? 'Cours terminé' : 'Cours prévu'}</span>
      <button class="btn ghost sm" id="leave">Quitter la classe</button></div></div>
  <div class="room">
    <div class="stack">
      <div class="board alluwa" id="board">
        <div class="row" style="margin-bottom:10px;position:relative"><span id="live" class="chip warn" role="status">● Connexion en direct…</span>
          <span class="chip line who"><i class="dot t"></i>Enseignant <i class="dot p"></i>Élève</span>
          ${isTeacher ? '<div class="seg" id="modes" role="group" aria-label="Soulignage"><button type="button" data-mode="ayah">Verset</button><button type="button" data-mode="word">Mot</button><button type="button" data-mode="letter">Lettre</button></div>' : ''}</div>
        ${isTeacher
          ? `<div class="tnav" id="tnav"><button class="btn ghost tn-arrow" id="lesprev" aria-label="Précédent">‹</button>
              <button class="tn-main" id="tnpick" type="button"><small id="tnk"></small><b id="tnt"></b><span class="tn-chg">Changer ▾</span></button>
              <button class="btn ghost tn-arrow" id="lesnext" aria-label="Suivant">›</button></div>`
          : `<div class="path-pick"><span class="chip line">Parcours : <b id="ppath">${esc(pathName(path))}</b></span></div>`}
        <div class="board-top">
          <select id="sur" aria-label="${isAkh ? 'Chapitre' : 'Sourate'}">${isAkh ? AKH_CHAPTERS.map(c => `<option value="${c.n}">${c.n ? c.n + '. ' : ''}${esc(c.title)}</option>`).join('') : surOptions(path)}</select>
          <div class="row">
            <button class="btn ghost sm" id="hide" title="Masquer le texte pour réciter de mémoire">Masquer</button>
            <button class="btn ghost sm" id="szm" aria-label="Réduire le texte">A−</button><button class="btn ghost sm" id="szp" aria-label="Agrandir le texte">A+</button>
          </div>
        </div>
        ${isTeacher ? '' : '<div class="lead-band" id="leadband" hidden>L\'enseignant guide votre écran : il vous montre où lire.</div><div class="sync-wait" id="syncw"><div class="spinner"></div><b>Synchronisation avec l\'enseignant…</b><span class="small">Votre écran va suivre le sien automatiquement.</span></div>'}
        <div class="les-card" id="lescard" hidden></div>
        <div class="basmala ar" id="basm"></div>
        <div class="mushaf ar" id="mushaf" aria-live="polite"></div>
        <div class="loupe" id="loupe" hidden></div>
        ${isTeacher ? '' : '<div class="note-box" id="notebox" hidden></div><p class="small mut note-hint" id="nhint">📝 Touchez un verset pour y écrire une note.</p>'}
      </div>
      ${isTeacher ? `<div class="card ${isAkh ? 'hidden' : ''}">
        <div class="row between"><h3 style="margin:0">Verset <span id="ayn"></span></h3><span class="small mut">Un toucher déplace le soulignage · un double toucher passe de verset à mot, puis à lettre, puis revient au verset · 1, 2, 3 pour noter · flèches pour avancer</span></div>
        <div class="evbar" style="margin-top:10px">
          <button class="btn" data-g="ok">Maîtrisé</button><button class="btn acc" data-g="review">À revoir</button>
          <button class="btn danger" data-g="tajwid">Erreur de tajwid</button><button class="btn ghost" data-g="">Effacer</button>
          <button class="btn ghost" id="prev" aria-label="Verset précédent">→</button><button class="btn ghost" id="next" aria-label="Verset suivant">←</button>
        </div>
        <p class="small mut" id="sum" style="margin:10px 0 0"></p>
        <div class="lead-box">
          <label class="row small" style="flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="lead" checked> <span><b>Je guide l'écran de l'élève</b> : il voit tout ce que je montre et ne peut pas changer de sourate.</span></label>
          <div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap"><span class="small mut">Écouter ensemble (vous et l'élève) :</span>
            <button class="btn soft sm" data-cmd="verse">Ce verset</button><button class="btn soft sm" data-cmd="verse3">Ce verset × 3</button>
            <button class="btn soft sm" data-cmd="from">À partir d'ici</button><button class="btn ghost sm" data-cmd="stop">Arrêter le son</button></div>
        </div></div>`
      : `<div class="card ${isAkh ? 'hidden' : ''}"><div class="row between"><h3 style="margin:0">Écouter et répéter</h3>
          <label class="row small" id="followw"><input type="checkbox" id="follow" checked> Suivre l'enseignant</label></div>
        <div class="player" style="margin-top:10px">
          <button class="btn" id="play">Écouter à partir du verset <span id="ayn"></span></button>
          <select id="rec" style="width:auto" aria-label="Récitateur">${RECITERS.map(r => `<option value="${r.id}" ${r.id === S.reciter ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}</select>
          <select id="rep" style="width:auto" aria-label="Répétitions">${[1, 3, 5, 7].map(n => `<option value="${n}" ${n === 3 ? 'selected' : ''}>${n} fois chaque verset</option>`).join('')}</select>
          <button class="btn soft" id="full">Toute la sourate</button>
        </div>
        <p class="small mut" id="recnote" style="margin:8px 0 0"></p>
        <div class="legend" style="margin-top:12px"><span><i style="background:#0e6b4f"></i>Maîtrisé</span><span><i style="background:#a86c00"></i>À revoir</span><span><i style="background:var(--red)"></i>Erreur de tajwid</span></div>
        <p class="small mut" id="sum" style="margin:8px 0 0"></p></div>`}
    </div>

    <div class="stack">
      <div class="call-dock" id="dock" role="region" aria-label="Appel en cours">
        <button class="dk-st" id="dkst" title="Réduire / agrandir la barre d'appel" aria-label="Réduire ou agrandir la barre d'appel"></button>
        <span class="dk-b" data-role="teacher" title="${esc(b.teacher_name)}"><span class="dk-av">${avatar(b.teacher_name, b.teacher_color || '#0e4d3c', 40)}</span><video class="dk-v" playsinline autoplay muted hidden></video></span>
        <span class="dk-b" data-role="student" title="${esc(pupilName)}"><span class="dk-av">${isGrp && isTeacher ? '<span class="grp-av" style="width:40px;height:40px">👥</span>' : avatar(b.child_name, b.child_color || '#e0a526', 40)}</span><video class="dk-v" playsinline autoplay muted hidden></video></span>
        <button class="dk-btn" id="dkmic" aria-label="Micro">🎙</button>
        <button class="dk-btn off" id="dkcam" aria-label="Caméra">📷</button>
        ${isTeacher ? '<button class="dk-btn" id="dkpmic" aria-label="Micro de l\'élève" title="Couper ou rouvrir le micro de l\'élève">🔇<small>élève</small></button>' : ''}
        <button class="dk-btn" id="dkstage" hidden aria-label="La salle et les mains levées" title="La salle et les mains levées">👥<b class="dk-badge" hidden></b></button>
        <button class="dk-btn" id="dkhear" aria-label="Je n'entends pas" title="Je n'entends pas">🔈?</button>
      </div>
      <div class="card call-card">
        <div class="row between"><h3 style="margin:0">Appel</h3><span class="chip warn" id="callst">Connexion…</span></div>
        <div class="vids" id="tiles">
          <div class="vid" data-role="teacher">${ctx.CONFIG.RECORDING ? '<span class="rec">● Enregistré</span>' : ''}<span class="ring">${avatar(b.teacher_name, b.teacher_color || '#0e4d3c', 64)}<video class="mini-v" playsinline autoplay muted hidden></video></span><b>${esc(b.teacher_name)}</b><span class="small mut st">${isTeacher ? 'Vous' : 'En attente'}</span></div>
          <div class="vid" data-role="student"><span class="ring">${isGrp && isTeacher ? '<span class="grp-av" style="width:64px;height:64px;font-size:30px">👥</span>' : avatar(b.child_name, b.child_color || '#e0a526', 64)}<video class="mini-v" playsinline autoplay muted hidden></video></span><b>${esc(pupilName)}</b>${isGrp && isTeacher ? `<span class="small mut">${people.map(p => esc(p.child_name)).join(', ')}</span>` : ''}<span class="small mut st">${!isTeacher ? 'Vous' : 'En attente'}</span></div>
        </div>
        <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">
          <button class="btn" id="mic">🎙 Micro activé</button>
          <button class="btn ghost" id="cam">📷 Activer ma caméra</button>
          <button class="btn ghost" id="tapsound" hidden>🔈 Toucher pour entendre</button>
          ${isTeacher ? '<button class="btn sm ghost" id="pmic" data-on="0">🔇 Couper le micro de l\'élève</button>' : ''}
        </div>
        <p class="small listen-note" id="listennote" hidden>🎧 Écoute en cours : les micros sont en pause pour éviter l'écho, ils reviennent à la fin.</p>
        <div id="stagebox" hidden></div>
        <p class="small mut" id="callnote" style="margin:8px 0 0">Le micro s'active tout seul : parlez normalement, le texte reste synchronisé ci-contre.</p>
        <details class="call-more"><summary>Un souci de son ou de connexion ?</summary>
          <div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><button class="btn ghost sm" id="nohear" title="Relance le son et la connexion des deux côtés">🔈 Je n'entends pas</button></div>
          <div id="video"><button class="btn ghost sm" id="join" style="margin-top:8px">Visio de secours (Jitsi)</button></div>
        </details></div>
        <p class="small mut" style="margin:10px 0 0">${ctx.CONFIG.RECORDING ? 'Séance enregistrée pour la sécurité de l\'enfant. ' : ''}${isTeacher ? (b.child_is_adult ? '' : 'Le parent peut rejoindre à tout moment.') : myRole === 'student' ? '' : 'Vous pouvez rester à côté de votre enfant pendant le cours.'}</p>
      </div>
      <div class="card row between">
        <div><div class="small mut">Durée</div><div class="timer" id="timer">00:00</div></div>
        <button class="btn ghost" id="tbtn" ${isTeacher ? '' : 'hidden'}>Démarrer</button>
      </div>
      ${isTeacher ? `<div class="card">
        <h3>${isGrp ? 'Retour aux élèves' : b.child_is_adult ? 'Retour à l\'élève' : 'Compte-rendu aux parents'}</h3>${isGrp ? `<p class="small mut">Envoyé à chacun des ${people.length} inscrits.</p>` : ''}
        <label class="f" for="rb">Ce qui a été travaillé</label><textarea id="rb" rows="4" placeholder="Points forts, difficultés, conseils…"></textarea>
        <label class="f" for="rh">Devoirs pour la prochaine séance</label><textarea id="rh" rows="2"></textarea>
        <label class="f">${b.child_is_adult ? 'Bilan de la séance' : 'Ambiance de la séance'}</label>
        <div class="seg" id="mood"><button type="button" data-m="3" class="on">Excellente</button><button type="button" data-m="2">Bonne</button><button type="button" data-m="1">Difficile</button></div>
        <label class="f ${isAkh || isGrp ? 'hidden' : ''}" for="rs">Sourate travaillée</label>
        <select id="rs" class="${isAkh || isGrp ? 'hidden' : ''}"><option value="learning">En cours d'apprentissage</option><option value="memorized">Mémorisée, à mettre en révision</option><option value="none">Ne pas changer la progression</option></select>
        <button class="btn block" id="finish" style="margin-top:14px">Envoyer et terminer le cours</button>
      </div>` : (myRole === 'student' ? `<div class="card"><h3>Entre deux cours</h3><p class="small mut">Enregistrez votre récitation : votre enseignant l'écoute et vous répond.</p>${isAkh ? '<a class="btn soft block" href="#/akhdari">Revoir les chapitres</a>' : `<a class="btn soft block" href="#/jeu/enregistre/${S.surah}">M'enregistrer</a>`}</div>` : `<div class="card"><h3>Enregistrer une récitation</h3><p class="small mut">À la maison, ${esc(b.child_name)} peut s'enregistrer pour que l'enseignant corrige entre deux cours.</p><a class="btn soft block" href="#/enfant">Aller dans l'espace enfant</a></div>`)}
    </div>
  </div>`;

  const $sur = $('#sur', el);
  if (!isTeacher) el.classList.add('student-view');
  applyLive();
  if (S.size) $('#mushaf', el).style.setProperty('--qsize', S.size + 'px');

  async function loadSurah() {
    loadToure(S.surah).then(() => recNote());
    recNote();
    $sur.value = S.surah;
    try { drawLesBar(); } catch (e) { /* barre pas encore prête au tout premier chargement */ }
    $('#mushaf', el).innerHTML = loader();
    if (isAkh) {
      const c = akhChapter(S.surah);
      S.ayahs = akhSegments(c); S.evals = {}; $('#basm', el).textContent = '';
      if (!akhHasText(c)) { $('#mushaf', el).innerHTML = `<p class="mut" style="font:16px/1.5 Outfit,system-ui,sans-serif;direction:ltr;text-align:left">Le texte de ce chapitre n'est pas encore en ligne. Il se trouve aux pages ${esc(c.pages)} du livre : étudiez-le avec le livre, et utilisez la visio pour le montrer.</p>`; drawLoupe(); return; }
      S.cur = Math.min(S.cur, S.ayahs.length - 1); drawMushaf(); return;
    }
    try { S.ayahs = await getSurahText(S.surah); }
    catch (e) { $('#mushaf', el).innerHTML = `<p class="mut" style="font:16px/1.5 Outfit,system-ui,sans-serif;direction:ltr;text-align:left">Le texte de cette sourate n'a pas pu être chargé (connexion). Disponibles hors ligne : ${OFFLINE_SURAHS.map(n => surah(n).name).join(', ')}.</p>`; S.ayahs = []; return; }
    const ev = isGrp ? [] : await api.evaluations(b.child_id, S.surah);
    S.evals = Object.fromEntries(ev.map(x => [x.ayah - 1, x.grade]));
    S.cur = Math.min(S.cur, S.ayahs.length - 1);
    $('#basm', el).textContent = S.surah !== 1 && S.surah !== 9 ? BASMALA : '';
    drawMushaf();
  }
  // Chaque verset est découpé en mots (on peut toucher un mot) ; un mot est découpé en lettres
  // avec leurs voyelles pour la loupe (on peut toucher une lettre).
  function drawLoupe() {
    const box = $('#loupe', el), w = S.word != null ? words(S.ayahs[S.cur] || '')[S.word] : null;
    if (!w || (S.hide && !isTeacher)) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = `<div class="loupe-head"><span>${isTeacher ? (S.letter != null ? 'Touchez une lettre pour la montrer · double toucher : retour au verset' : 'Double-touchez le mot pour passer aux lettres') : 'L\'enseignant montre ce mot'}</span>${isTeacher ? '<button class="btn ghost sm" id="unsel">Effacer</button>' : ''}</div>
      <div class="loupe-word ar">${w}</div>
      <div class="loupe-letters ar">${letters(w).map((l, k) => `<button class="lt ${k === S.letter ? 'on' : ''}" data-l="${k}" ${isTeacher ? '' : 'tabindex="-1"'}>${l}</button>`).join('')}</div>`;
    placeLoupe(box, $(`#mushaf .ay[data-i="${S.cur}"] .w[data-w="${S.word}"]`, el), `${S.surah}-${S.cur}-${S.word}`);
  }
  // ---------- Notes de l'élève, verset par verset (gardées sur son appareil) ----------
  const NKEY = 'daara.notes.' + b.child_id;
  let notes = (() => { try { return JSON.parse(localStorage.getItem(NKEY) || '{}'); } catch (e) { return {}; } })();
  const nk = i => `${isAkh ? 'a' : 's'}${S.surah}:${i}`;
  let noteFor = null, noteT = 0;
  function drawNote() {
    const box = $('#notebox', el); if (!box || isTeacher) return;
    const i = S.pupil ?? null;
    if (i == null || !S.ayahs.length || S.noteClosed === nk(i)) { box.hidden = true; noteFor = null; return; }
    const k = nk(i);
    const mine = Object.entries(notes).filter(([key]) => key.startsWith(`${isAkh ? 'a' : 's'}${S.surah}:`)).sort((a, b2) => +a[0].split(':')[1] - +b2[0].split(':')[1]);
    if (noteFor !== k) {
      noteFor = k; box.hidden = false;
      box.innerHTML = `<div class="row between"><b>📝 Ma note · ${isAkh ? 'phrase' : 'verset'} ${i + 1}</b><span><span class="small mut" id="nsaved"></span><button class="note-x" id="nclose" aria-label="Fermer la note">✕</button></span></div>
        <textarea id="ntxt" rows="3" placeholder="Une règle, un mot à retenir, une correction de l'enseignant…">${esc(notes[k] || '')}</textarea>
        <div class="small mut" id="nlist"></div>`;
      $('#ntxt', box).addEventListener('input', e => {
        clearTimeout(noteT);
        noteT = setTimeout(() => {
          const v = e.target.value.trim(); if (v) notes[k] = v; else delete notes[k];
          try { localStorage.setItem(NKEY, JSON.stringify(notes)); } catch (x) { /* */ }
          $('#nsaved', box).textContent = 'Enregistré'; el.querySelector(`.ay[data-i="${i}"]`)?.classList.toggle('noted', !!v); drawNoteList();
        }, 400);
      });
      $('#nclose', box).onclick = () => { S.noteClosed = k; box.hidden = true; noteFor = null; };
    }
    drawNoteList();
    // la note s'ouvre juste sous le verset (ou au-dessus s'il n'y a pas la place), comme la loupe
    placeLoupe(box, $(`#mushaf .ay[data-i="${i}"]`, el), 'note-' + k);
  }
  function drawNoteList() {
    const l = $('#nlist', el); if (!l) return;
    const pre = `${isAkh ? 'a' : 's'}${S.surah}:`;
    const mine = Object.keys(notes).filter(key => key.startsWith(pre)).map(key => +key.split(':')[1]).sort((a, c) => a - c);
    l.innerHTML = mine.length ? `Mes notes ici : ${mine.map(i => `<button class="note-chip" data-ni="${i}">${isAkh ? 'Phrase' : 'Verset'} ${i + 1}</button>`).join('')}` : '';
  }
  function drawMushaf(scroll = true) {
    const pupilHere = S.pupil != null && (isTeacher ? S.pupilSurah === S.surah : true);
    $('#mushaf', el).innerHTML = S.ayahs.map((a, i) => `<span class="ay ${i === S.cur ? 'cur' : ''} ${pupilHere && i === S.pupil ? 'mine' : ''} ${S.evals[i] || ''} ${!isTeacher && notes[nk(i)] ? 'noted' : ''} ${S.hide && i >= S.cur ? 'hide' : ''}" data-i="${i}" tabindex="0" role="button" aria-label="Verset ${i + 1}">${words(a).map((w, k) => `<span class="w ${i === S.cur && k === S.word ? 'wsel' : ''}" data-w="${k}">${w}</span>`).join(' ')} <span class="num">﴿${arabicDigits(i + 1)}﴾</span></span>`).join(' ');
    drawLoupe(); drawNote();
    el.querySelectorAll('#modes [data-mode]').forEach(x => x.classList.toggle('on', x.dataset.mode === mode()));
    $('#ayn', el).textContent = S.ayahs.length ? `${(isTeacher ? S.cur : (S.pupil ?? S.cur)) + 1} / ${S.ayahs.length}` : '';
    $('#hide', el).textContent = S.hide ? 'Afficher' : 'Masquer';
    const v = Object.values(S.evals), c = g => v.filter(x => x === g).length;
    $('#sum', el).textContent = v.length ? `${c('ok')} maîtrisé(s), ${c('review')} à revoir, ${c('tajwid')} erreur(s) de tajwid sur ${S.ayahs.length} versets.` : (isTeacher ? 'Touchez pour souligner, double-touchez pour passer au mot puis à la lettre.' : 'Touchez un verset pour le souligner en doré : l\'enseignant le voit aussi.');
    if (scroll) (el.querySelector('.w.wsel') || el.querySelector('.ay.cur'))?.scrollIntoView({ block: isTeacher ? 'nearest' : 'center', behavior: 'smooth' });
  }
  const move = d => { if (!S.ayahs.length) return; S.cur = Math.max(0, Math.min(S.ayahs.length - 1, S.cur + d)); S.word = S.letter = null; drawMushaf(); share(); };
  async function grade(g) {
    if (!S.ayahs.length) return;
    if (g) S.evals[S.cur] = g; else delete S.evals[S.cur];
    drawMushaf();
    // En groupe, les marques servent pendant la séance ; seules les séances en tête-à-tête les gardent dans la progression.
    if (!isGrp) try { await api.setEvaluation({ child_id: b.child_id, surah: S.surah, ayah: S.cur + 1, grade: g || null, booking_id: b.id }); } catch (e) { toast(e.message, 'bad'); }
    share();
    if (g === 'ok' && S.cur < S.ayahs.length - 1) move(1);
  }

  // L'enseignant guide : l'élève suit sans pouvoir changer de sourate ; il peut toujours montrer son verset en doré.
  function applyLead() {
    if (isTeacher) return;
    const sel = $('#sur', el), fw = $('#followw', el), band = $('#leadband', el), wait = $('#syncw', el);
    if (wait) wait.hidden = S.synced;
    if (sel) sel.disabled = S.lead && S.synced;
    if (fw) fw.style.display = S.lead ? 'none' : '';
    if (band) band.hidden = !(S.lead && S.synced);
    if (S.lead) { S.follow = true; const f = $('#follow', el); if (f) f.checked = true; }
  }
  // ---------- Leçons du parcours ----------
  // Pour « Lire le Coran » et « Tajwid », l'enseignant ouvre une leçon et montre ses cartes une à une ;
  // l'élève voit la même carte. Les mots d'exemple se font entendre chez les deux.
  const lesAudio = new Audio(), playW = wordPlayer(lesAudio);
  const lessonsOf = pid => COURSES[pid]?.lessons || [];
  // La barre de l'enseignant dit en une ligne CE QUE VOIT L'ÉLÈVE ; ‹ › avancent (de carte en carte, puis de leçon en leçon),
  // « Changer » ouvre un seul panneau : parcours, leçons du parcours, ou texte du Coran.
  const curLesson = () => S.lesson && S.lesson.id !== '_toc' ? lessonsOf(path).find(l => l.id === S.lesson.id) : null;
  function drawLesBar() {
    if (!isTeacher) return;
    const L = curLesson(), k = $('#tnk', el), t = $('#tnt', el); if (!k) return;
    if (L) {
      const list = lessonsOf(path), i = list.indexOf(L), n = (L.cards || []).length;
      k.textContent = `${pathName(path)} · leçon ${i + 1} sur ${list.length}`;
      t.textContent = `${L.title}${n ? ` — carte ${Math.min((S.lesson.c || 0) + 1, n)}/${n}` : ''}`;
    } else {
      k.textContent = pathName(path);
      t.textContent = isAkh ? `Al-Akhdari` : `📖 ${surah(S.surah)?.name || 'Texte du Coran'}`;
    }
    $('#lesprev', el).hidden = $('#lesnext', el).hidden = !L;
  }
  function step(d) {
    const L = curLesson(); if (!L) return; autoLesson = false;
    const list = lessonsOf(path), i = list.indexOf(L), n = (L.cards || []).length, c = S.lesson.c || 0;
    if (d > 0 && c < n - 1) S.lesson = { id: L.id, c: c + 1 };
    else if (d < 0 && c > 0) S.lesson = { id: L.id, c: c - 1 };
    else if (d > 0 && list[i + 1]) { S.lesson = { id: list[i + 1].id, c: 0 }; toast(`Leçon suivante : ${list[i + 1].title}`); }
    else if (d < 0 && list[i - 1]) S.lesson = { id: list[i - 1].id, c: Math.max(0, (list[i - 1].cards || []).length - 1) };
    else return;
    drawLesBar(); drawLesson(); share();
  }
  async function openPicker() {
    const body = () => {
      const list = lessonsOf(path), units = [...new Set(list.map(l => l.unit))], nx = nextLesson(path, pupilDone), cur = curLesson();
      return `<div class="pk-paths" role="group" aria-label="Parcours">${['tout', ...GOALS.map(g => g.id)].map(id => `<button type="button" class="pk-pill ${id === path ? 'on' : ''}" data-p="${id}" ${id === path ? 'aria-pressed="true"' : ''}>${esc(id === 'tout' ? 'Libre' : (GOALS.find(g => g.id === id)?.short || pathName(id)))}</button>`).join('')}</div>
        ${path === 'akhdari' ? '' : `<button type="button" class="pk-item pk-quran ${cur ? '' : 'on'}" data-open="_quran"><b>📖 Texte du Coran</b><span class="small mut">Montrer une sourate et suivre la lecture verset par verset</span></button>`}
        ${units.map(u => `<h4 class="pk-unit">${esc(u)}</h4>${list.filter(l => l.unit === u).map(l => {
          const ok = isPassed(l.id, pupilDone), nxt = nx && nx.id === l.id;
          return `<button type="button" class="pk-item ${cur === l ? 'on' : ''}" data-open="${l.id}">${ok ? '<span class="pk-ok">✓</span>' : ''}<b>${esc(l.title)}</b>${nxt ? '<em class="pk-next">prochaine</em>' : ''}</button>`;
        }).join('')}`).join('')}
        ${units.length ? '<p class="small mut" style="margin-top:10px">✓ = déjà réussie par l\'élève. L\'élève voit tout de suite ce que vous ouvrez.</p>' : ''}`;
    };
    await modal({
      title: 'Que montrer à l\'élève ?', body: `<div class="pk" id="pk">${body()}</div>`, actions: [{ label: 'Fermer', value: null, ghost: true }],
      onMount: (ov, close) => {
        ov.querySelector('.dialog').classList.add('pk-dlg');
        ov.querySelector('#pk').addEventListener('click', e => {
          const p = e.target.closest('[data-p]');
          if (p && p.dataset.p !== path) {
            chan.send({ t: Date.now(), state: { path: p.dataset.p, surah: S.surah, cur: S.cur, lead: S.lead } });
            if (applyPath(p.dataset.p)) return close(null);
            share(); toast(`Parcours : ${pathName(p.dataset.p)}.`, 'good');
            ov.querySelector('#pk').innerHTML = body(); return;
          }
          const o = e.target.closest('[data-open]'); if (!o) return;
          autoLesson = false;
          S.lesson = o.dataset.open === '_quran' ? null : { id: o.dataset.open, c: 0 };
          drawLesBar(); drawLesson(); share(); close(null);
        });
        ov.querySelector('.pk-item.on')?.scrollIntoView({ block: 'center' });
      }
    });
  }
  // Leçons déjà réussies par l'élève (pour le sommaire et pour ouvrir directement la bonne leçon)
  let pupilDone = {};
  let autoLesson = true;   // la leçon ouverte d'office (avant que l'enseignant choisisse) suit la progression de l'élève
  api.lessons(b.child_id).then(d => {
    pupilDone = d || {};
    if (isTeacher && autoLesson && curLesson() && (S.lesson.c || 0) === 0) { const f = firstLesson(path); if (f && f !== S.lesson.id) { S.lesson = { id: f, c: 0 }; drawLesson(); share(); } }
    else if (S.lesson?.id === '_toc') drawLesson();
  }).catch(() => {});
  const firstLesson = pid => (nextLesson(pid, pupilDone) || lessonsOf(pid)[0])?.id;
  function drawToc(box) {
    const list = lessonsOf(path), units = [...new Set(list.map(l => l.unit))], nx = nextLesson(path, pupilDone);
    box.innerHTML = `<div class="les-head"><span class="small mut">${esc(pathName(path))}</span><b>Sommaire du parcours</b></div>
      ${units.map(u => `<div class="toc-unit"><h4>${esc(u)}</h4><div class="toc-list">${list.filter(l => l.unit === u).map(l => {
        const ok = isPassed(l.id, pupilDone), nxt = nx && nx.id === l.id;
        return `<${isTeacher ? 'button' : 'div'} class="toc-l ${ok ? 'ok' : ''} ${nxt ? 'next' : ''}" ${isTeacher ? `data-open="${l.id}"` : ''}>${ok ? '✓ ' : ''}${esc(l.title)}${nxt ? ' <em>prochaine</em>' : ''}</${isTeacher ? 'button' : 'div'}>`;
      }).join('')}</div></div>`).join('')}
      ${isTeacher ? '<p class="small mut">Touchez une leçon pour l\'ouvrir : l\'élève la voit en même temps. ✓ = déjà réussie par l\'élève.</p>' : ''}`;
  }
  function drawLesson() {
    const box = $('#lescard', el); if (!box) return;
    $('#board', el)?.classList.toggle('les-on', !!S.lesson);
    drawLesBar();
    if (S.lesson?.id === '_toc') { box.hidden = false; drawToc(box); return; }
    const L = S.lesson && lessonsOf(path).find(l => l.id === S.lesson.id) || (S.lesson && COURSES.lecture.lessons.concat(COURSES.tajwid.lessons).find(l => l.id === S.lesson.id));
    if (!L) { box.hidden = true; return; }
    const cards = L.cards || [], c = Math.max(0, Math.min(cards.length, S.lesson.c || 0));
    const k = cards[c];
    box.hidden = false;
    const prevScroll = box.querySelector('.lgrid')?.scrollTop || 0;
    box.innerHTML = `<div class="les-head"><span class="small mut">${esc(L.unit)}</span><b>${esc(L.title)}</b></div>` + (k
      ? `${k.big ? `<div class="les-glyph ar">${k.big}</div>` : ''}<h3>${esc(k.title)}</h3><p>${esc(k.text || '')}</p>${k.drill ? `<div class="dr-grid" dir="rtl">${k.drill.map((w, j) => `<${isTeacher ? 'button type="button"' : 'div'} class="dr-w${S.lesson.dw === j ? ' on seen' : ''}" data-lw="d${j}"><span class="ar">${w.ar}</span><small class="dr-tr" dir="ltr">${esc(w.tr)}</small></${isTeacher ? 'button' : 'div'}>`).join('')}</div>` : ''}${k.grid ? gridHTML(k.grid, { on: S.lesson.cell ?? -1, tall: k.grid.rows.length > 8 })  : ''}
        <div class="row" style="justify-content:center;gap:8px;flex-wrap:wrap">
          ${k.nameW ? `<button class="btn soft sm" data-lw="nw">🔊 ${k.steps ? '1. ' : ''}${esc(k.sayLabel)} · ${k.nameW.ar}</button>` : k.sayLabel ? `<span class="chip line">${k.steps ? '1. ' : ''}${esc(k.sayLabel)}</span>` : ''}
          ${k.speakLabel ? `<span class="chip line">${k.steps ? '2. ' : ''}${esc(k.speakLabel.replace(/^Écouter /, 'Se lit '))}</span>` : ''}
          ${k.w ? `<button class="btn soft sm" data-lw="w">🔊 ${k.steps ? '3. ' : ''}${k.w.ar} · « ${esc(k.w.tr)} »</button>` : ''}
          ${(k.pair || []).map((p2, j) => `<button class="btn soft sm" data-lw="p${j}">🔊 ${p2.la} · ${p2.ar}</button>`).join('')}
          ${k.ex ? `<button class="btn soft sm" data-lw="ex">🔊 Écouter le verset</button>` : ''}</div>`
      : c === 0 && L.read ? `<p>Leçon de lecture : ${L.read.surahs.map(n => esc(surah(n).name)).join(', ')}.</p>${isTeacher ? `<button class="btn sm" id="lesread">Ouvrir ${esc(surah(L.read.surahs[0]).name)} dans la classe</button>` : ''}`
      : `<p class="mut">${esc(L.intro || '')}</p>`);
    // la case montrée par l'enseignant reste visible (chez l'élève, le tableau défile tout seul jusqu'à elle)
    const g = box.querySelector('.lgrid'); if (g) g.scrollTop = prevScroll;
    const on = box.querySelector('.lg-c.on'); if (on && g && !isTeacher) on.scrollIntoView({ block: 'nearest' });
    // la fiche de la case s'ouvre juste à côté d'elle, chez l'enseignant comme chez l'élève
    if (k?.table) cellPop(box, k, S.lesson.cell ?? -1);
  }
  // un son de leçon : joué chez l'enseignant et chez l'élève
  function lessonSound(key, fromTeacher) {
    const L = COURSES.lecture.lessons.concat(COURSES.tajwid.lessons).find(l => l.id === S.lesson?.id); if (!L) return;
    const k = (L.cards || [])[S.lesson.c || 0]; if (!k) return;
    if (fromTeacher) command({ kind: 'lw', key });
    // nom et son des lettres : voix arabe de l'appareil, chez l'enseignant et chez l'élève
    listenMute(true);
    const done = () => listenMute(false);
    lesAudio.onended = done; lesAudio.onpause = done;
    if (key.startsWith('cs-')) { const w = cellSound(k, S.lesson.cell, key.slice(3)); if (w) playW(w).then(ok => ok || done()); else done(); return; }
    if (key === 'w' && k.w) playW(k.w).then(ok => ok || done());
    else if (key === 'nw' && k.nameW) playW(k.nameW).then(ok => ok || done());
    else if (key === 'ex' && k.ex) { lesAudio.src = verseAudio(k.ex[0], k.ex[1]); lesAudio.play().catch(done); }
    else if (key[0] === 'p' && k.pair?.[+key.slice(1)]) playW(k.pair[+key.slice(1)]).then(ok => ok || done());
    else if (key[0] === 'd' && k.drill?.[+key.slice(1)]) playW(k.drill[+key.slice(1)]).then(ok => ok || done());
    else done();
  }

  // ---------- Parcours enseigné ----------
  // Renvoie true si la page doit être redessinée (passage Coran ↔ Al-Akhdari).
  function applyPath(pid) {
    const wasAkh = path === 'akhdari';
    path = pid; try { localStorage.setItem(PKEY, pid); } catch (e) { /* */ }
    if ((pid === 'akhdari') !== wasAkh) { reload(); return true; }
    if (lessonsOf(pid).length) { if (!lessonsOf(pid).some(l => l.id === S.lesson?.id)) S.lesson = isTeacher ? { id: firstLesson(pid), c: 0 } : S.lesson; }
    else S.lesson = null;
    drawLesBar(); drawLesson();
    const sel = $('#sur', el); sel.innerHTML = surOptions(pid);
    const pp = $('#ppath', el); if (pp) pp.textContent = pathName(pid);
    if (!listOf(pid).includes(S.surah)) { S.surah = listOf(pid).find(n => !memo[n]) || listOf(pid)[0]; S.cur = 0; S.word = S.letter = null; loadSurah().then(share); }
    sel.value = S.surah;
    return false;
  }
  const reload = () => { stop(); stopFull(); ctx.leaveGuard = null; setTimeout(() => ctx.go(location.hash.slice(2) || 'classe/' + b.id), 50); };

  // ---------- Micros ----------
  // L'enseignant coupe ou rouvre le micro de l'élève ; l'élève garde la main et peut le rouvrir lui-même.
  function teacherMic(on) {
    S.cutByTeacher = !on;
    if (call) { if (S.autoMuted) S.prevMuted = !on; else call.setMuted(!on); }
    toast(on ? 'L\'enseignant a rouvert votre micro.' : 'L\'enseignant a coupé votre micro. Touchez « Micro » pour le rouvrir.', on ? 'good' : '');
  }
  function drawMicCtl() {
    const b2 = $('#pmic', el); if (!b2) return;
    b2.textContent = S.pupilMuted ? '🎙 Rouvrir le micro de l\'élève' : '🔇 Couper le micro de l\'élève';
    const dp = $('#dkpmic', el); if (dp) { dp.innerHTML = (S.pupilMuted ? '🎙' : '🔇') + '<small>élève</small>'; dp.classList.toggle('on', !!S.pupilMuted); dp.title = b2.textContent; }
    b2.dataset.on = S.pupilMuted ? '1' : '0';
    b2.className = 'btn sm ' + (S.pupilMuted ? 'acc' : 'ghost');
  }
  // Pendant que le récitateur est écouté, les micros se mettent en pause (pas d'écho), puis reviennent.
  function listenMute(on) {
    if (!call) return;
    if (on && !S.autoMuted) { S.prevMuted = call.muted; S.autoMuted = true; call.setMuted(true); }
    else if (!on && S.autoMuted) { S.autoMuted = false; call.setMuted(!!S.prevMuted); call.resumeAll?.(); }
    const n = $('#listennote', el); if (n) n.hidden = !S.autoMuted;
  }
  // Son demandé par l'enseignant : joué en même temps chez l'enseignant et chez l'élève
  function remote(cmd) {
    if (cmd.kind === 'lw') { if (!isTeacher) lessonSound(cmd.key, false); return; }
    if (cmd.surah && cmd.surah !== S.surah) { if (!isTeacher) toast('L\'enseignant fait écouter une autre sourate : touchez « Suivre l\'enseignant ».'); return; }
    stop(); stopFull();
    if (cmd.kind === 'stop') return;
    if (cmd.rec && RECITERS.some(r => r.id === cmd.rec)) { S.reciter = cmd.rec; const rs = $('#rec', el); if (rs) rs.value = cmd.rec; }
    listenMute(true);
    S.playing = true; playIdx = cmd.from ?? S.cur; playRep = 0; S.remoteRep = cmd.rep || 1; S.until = cmd.only ? playIdx : null;
    $('#play', el) && ($('#play', el).firstChild.textContent = 'Arrêter · verset ');
    playOne();
  }
  // Débloque le son sur téléphone dès le premier toucher (les navigateurs l'exigent)
  const unlock = () => { try { audio.muted = true; audio.play().then(() => { audio.pause(); audio.muted = false; }).catch(() => { audio.muted = false; }); } catch (e) { /* */ } };
  if (!isTeacher) el.addEventListener('pointerdown', unlock, { once: true });
  applyLead();
  const waitT = setTimeout(() => { const w = $('#syncw b', el); if (w && !S.synced) w.textContent = 'L\'enseignant n\'a pas encore ouvert la classe : votre écran se synchronisera dès son arrivée.'; }, 10000);

  // Lecture audio verset par verset avec répétitions
  const audio = new Audio();
  let playIdx = 0, playRep = 0;
  function stop() { S.playing = false; S.remoteRep = 0; audio.pause(); listenMute(false); $('#play', el) && ($('#play', el).firstChild.textContent = 'Écouter à partir du verset '); el.querySelectorAll('.ay.playing').forEach(x => x.classList.remove('playing')); }
  function playOne() {
    if (!S.playing) return;
    if (!S.ayahs.length) { stop(); toast('Le texte de la sourate n\'est pas encore chargé.', 'bad'); return; }
    if (S.until != null && playIdx > S.until) { S.until = null; stop(); return; }
    if (playIdx >= S.ayahs.length) { stop(); api.bump(b.child_id, { listened: S.ayahs.length, stars: 2 }).catch(() => {}); toast('Bravo, sourate écoutée !', 'good'); return; }
    el.querySelectorAll('.ay').forEach((x, i) => x.classList.toggle('playing', i === playIdx));
    setAudio(audio, S.reciter, S.surah, playIdx + 1);
    audio.play().catch(() => { stop(); toast(isTeacher ? 'Audio indisponible pour le moment.' : 'Touchez l\'écran pour autoriser le son, puis réessayez.', 'bad'); });
  }
  // Sourate entière : avec la voix de Cheikh Touré (enregistrement complet), sinon verset après verset.
  let fullOn = false;
  function stopFull() { fullOn = false; audio.pause(); $('#full', el) && ($('#full', el).textContent = 'Toute la sourate'); }
  function recNote() {
    const n = $('#recnote', el); if (!n) return;
    const r = reciterOf(S.reciter);
    n.textContent = r.whole ? (hasVerseAudio(S.reciter, S.surah) ? 'Cheikh Touré : début et fin des versets trouvés automatiquement, à vérifier.' : 'Cheikh Touré : minutage de cette sourate pas encore prêt ; un verset seul est récité par Al-Minshawi.') : '';
  }
  audio.addEventListener('ended', () => { if (fullOn) { stopFull(); api.bump(b.child_id, { listened: S.ayahs.length, stars: 2 }).catch(() => {}); return toast('Bravo, sourate écoutée !', 'good'); } playRep++; if (playRep >= (S.remoteRep || S.repeat)) { playRep = 0; playIdx++; } setTimeout(playOne, 350); });

  $sur.addEventListener('change', () => { if (!isTeacher && S.lead && S.synced) { $sur.value = S.surah; return; } S.surah = +$sur.value; S.cur = 0; S.word = S.letter = null; if (!isTeacher) S.pupil = null; stop(); loadSurah().then(share); });
  $('#hide', el).onclick = () => { S.hide = !S.hide; drawMushaf(); share(); };
  const resize = d => { const cur = parseFloat(getComputedStyle($('#mushaf', el)).fontSize); S.size = Math.max(20, Math.min(64, cur + d)); $('#mushaf', el).style.setProperty('--qsize', S.size + 'px'); try { localStorage.setItem('daara.qsize', S.size); } catch (e) { /* */ } };
  $('#szm', el).onclick = () => resize(-4); $('#szp', el).onclick = () => resize(4);
  // Trois niveaux de soulignage pour l'enseignant : verset → mot → lettre → verset.
  // Un toucher déplace le soulignage au niveau en cours ; un double toucher passe au niveau suivant.
  const MODES = ['ayah', 'word', 'letter'];
  const mode = () => (S.letter != null ? 'letter' : S.word != null ? 'word' : 'ayah');
  let lastTap = { t: 0, key: '' };
  const isDouble = key => { const now = Date.now(), d = now - lastTap.t < 400 && lastTap.key === key; lastTap = d ? { t: 0, key: '' } : { t: now, key }; return d; };
  function selectAt(i, k, l) {
    const m = mode();
    S.cur = i;
    if (m === 'ayah') { S.word = S.letter = null; }
    else if (m === 'word') { S.word = k ?? 0; S.letter = null; }
    else { if (k != null && k !== S.word) { S.word = k; S.letter = 0; } else if (l != null) S.letter = l; }
  }
  function nextMode(i, k) {
    const m = MODES[(MODES.indexOf(mode()) + 1) % 3];
    S.cur = i;
    if (m === 'ayah') { S.word = S.letter = null; }
    else if (m === 'word') { S.word = k ?? S.word ?? 0; S.letter = null; }
    else { S.word = k ?? S.word ?? 0; S.letter = 0; }
    // Le niveau en cours est affiché par les boutons Verset · Mot · Lettre (pas de message qui masquerait la loupe).
  }
  function setMode(m) {
    if (m === 'ayah') { S.word = S.letter = null; }
    else if (m === 'word') { S.word = S.word ?? 0; S.letter = null; }
    else { S.word = S.word ?? 0; S.letter = S.letter ?? 0; }
    drawMushaf(); share();
  }
  $('#mushaf', el).addEventListener('click', e => {
    const a = e.target.closest('.ay'); if (!a) return;
    const i = +a.dataset.i, w = e.target.closest('.w'), k = w ? +w.dataset.w : null;
    if (!isTeacher) { S.pupil = i; S.noteClosed = null; drawMushaf(false); sharePupil(); const h = $('#nhint', el); if (h) h.hidden = true; return; }
    if (isDouble(`${i}|${k}`)) nextMode(i, k); else selectAt(i, k, null);
    drawMushaf(); share();
  });
  $('#loupe', el).addEventListener('click', e => {
    if (!isTeacher) return;
    if (e.target.closest('#unsel')) { S.word = S.letter = null; drawMushaf(); share(); return; }
    const lt = e.target.closest('[data-l]'); if (!lt) return;
    const l = +lt.dataset.l;
    if (isDouble(`L${S.cur}|${S.word}|${l}`)) nextMode(S.cur, S.word);
    else { if (mode() !== 'letter') S.letter = 0; S.letter = l; }
    drawMushaf(); share();
  });
  el.querySelector('#modes')?.addEventListener('click', e => { const m = e.target.closest('[data-mode]'); if (m) setMode(m.dataset.mode); });
  $('#mushaf', el).addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const a = e.target.closest('.ay'); if (a) { e.preventDefault(); S.cur = +a.dataset.i; drawMushaf(); share(); } } });

  if (isTeacher) {
    el.querySelectorAll('[data-g]').forEach(x => (x.onclick = () => grade(x.dataset.g)));
    $('#lead', el).onchange = e => { S.lead = e.target.checked; share(); toast(S.lead ? 'Vous guidez l\'écran de l\'élève.' : 'L\'élève peut naviguer librement.'); };
    el.querySelectorAll('[data-cmd]').forEach(x => (x.onclick = () => {
      const k = x.dataset.cmd;
      if (k === 'stop') { command({ kind: 'stop' }); remote({ kind: 'stop' }); return; }
      const cmd = { kind: 'play', surah: S.surah, from: S.cur, rep: k === 'verse3' ? 3 : 1, only: k !== 'from', rec: S.reciter };
      command(cmd); remote(cmd);
      toast(k === 'from' ? 'Vous écoutez ensemble à partir de ce verset.' : 'Vous écoutez ce verset ensemble.');
    }));
    $('#next', el).onclick = () => move(1); $('#prev', el).onclick = () => move(-1);
    $('#mood', el).addEventListener('click', e => { const m = e.target.closest('[data-m]'); if (!m) return; el.querySelectorAll('#mood button').forEach(x => x.classList.toggle('on', x === m)); });
    $('#finish', el).onclick = async () => {
      const body = $('#rb', el).value.trim();
      if (!body) { $('#rb', el).focus(); return toast(isGrp || b.child_is_adult ? 'Écrivez quelques mots pour l\'élève.' : 'Écrivez quelques mots pour les parents.'); }
      const btn = $('#finish', el); btn.disabled = true;
      try {
        const homework = $('#rh', el).value.trim(), mood = +(el.querySelector('#mood .on')?.dataset.m || 2);
        const oks = Object.values(S.evals).filter(g => g === 'ok').length;
        if (isGrp) {
          for (const p of people) { await api.addReport({ child_id: p.child_id, booking_id: p.id, body, homework, mood }); await api.bump(p.child_id, { stars: 5 }); await api.updateBooking(p.id, { status: 'done' }); }
        } else {
          await api.addReport({ child_id: b.child_id, booking_id: b.id, body, homework, mood });
          const st = isAkh ? 'none' : $('#rs', el).value, m = isAkh ? {} : (await api.memorization(b.child_id))[S.surah] || {};
          if (st === 'learning') await api.setMemo(b.child_id, S.surah, { ...m, state: 'learning' });
          if (st === 'memorized') await api.setMemo(b.child_id, S.surah, schedule({ ...m, reps: 0 }, 5));
          await api.bump(b.child_id, { stars: 5 + oks });
          await api.updateBooking(b.id, { status: 'done' });
        }
        confetti(); toast('Compte-rendu envoyé. Cours terminé.', 'good'); ctx.leaveGuard = null; ctx.go('enseignant');
      } catch (e) { btn.disabled = false; toast(e.message, 'bad'); }
    };
  } else {
    $('#follow', el).onchange = e => { S.follow = e.target.checked; };
    $('#rec', el).onchange = e => { S.reciter = e.target.value; saveReciter(S.reciter); recNote(); };
    recNote();
    $('#full', el).onclick = () => {
      if (fullOn) return stopFull();
      stop(); const url = surahAudioUrl(S.reciter, S.surah);
      if (!url) { S.playing = true; playIdx = 0; playRep = S.repeat - 1; $('#play', el).firstChild.textContent = 'Arrêter · verset '; return playOne(); }
      fullOn = true; audio._clipOff?.(); $('#full', el).textContent = 'Arrêter la sourate';
      audio.src = url; audio.play().catch(() => { stopFull(); toast('Audio indisponible pour le moment.', 'bad'); });
    };
    $('#rep', el).onchange = e => { S.repeat = +e.target.value; };
    $('#play', el).onclick = () => { if (S.playing) return stop(); stopFull(); S.playing = true; playIdx = S.pupil ?? S.cur; playRep = 0; $('#play', el).firstChild.textContent = 'Arrêter · verset '; playOne(); };
  }

  $('#mic', el).onclick = async () => {
    if (!call) return toast('L\'appel audio n\'est pas disponible sur ce navigateur.', 'bad');
    // Cours en direct : un auditeur lève la main au lieu d'ouvrir son micro.
    if (call.stage && !isTeacher && S.stageInvited) { call.accept(); return; }
    if (call.stage && !isTeacher && !S.stageSpeaking) { S.stageHand = !S.stageHand; call.raiseHand(S.stageHand); toast(S.stageHand ? '✋ Main levée : le professeur peut vous donner la parole.' : 'Main baissée.'); return; }
    if (callUI._micError) { await call.startMic(); return; }   // nouvel essai après un refus
    call.setMuted(!call.muted);
    if (!call.muted) S.cutByTeacher = false;
  };
  $('#lesprev', el)?.addEventListener('click', () => step(-1));
  $('#lesnext', el)?.addEventListener('click', () => step(1));
  $('#tnpick', el)?.addEventListener('click', openPicker);
  $('#lescard', el).addEventListener('click', e => {
    const o = e.target.closest('[data-open]'); if (o && isTeacher) { S.lesson = { id: o.dataset.open, c: 0 }; drawLesBar(); drawLesson(); share(); return; }
    // l'enseignant touche une case du tableau : elle s'allume chez l'élève
    const gc = e.target.closest('[data-gi]'); if (gc && isTeacher) { S.lesson = { ...S.lesson, cell: +gc.dataset.gi }; drawLesson(); share(); return; }
    const cs = e.target.closest('[data-cs]'); if (cs) { lessonSound('cs-' + cs.dataset.cs, isTeacher); return; }
    if (e.target.closest('[data-lgx]')) { if (isTeacher) { S.lesson = { ...S.lesson, cell: null }; drawLesson(); share(); } else $('#lescard .lg-pop', el)?.setAttribute('hidden', ''); return; }
    const b2 = e.target.closest('[data-lw]');
    if (b2 && b2.dataset.lw[0] === 'd' && !isTeacher) return;   // les mots de l'exercice : c'est l'enseignant qui les montre
    if (b2 && b2.dataset.lw[0] === 'd') { S.lesson = { ...S.lesson, dw: +b2.dataset.lw.slice(1) }; drawLesson(); share(); }
    if (b2) return lessonSound(b2.dataset.lw, isTeacher);
    if (e.target.closest('#lesread')) {
      const L = lessonsOf(path).find(l => l.id === S.lesson?.id); const n = L?.read?.surahs?.[0]; if (!n) return;
      S.lesson = null; drawLesBar(); drawLesson(); S.surah = n; S.cur = 0; S.word = S.letter = null; const sel = $('#sur', el);
      if (![...sel.options].some(o => +o.value === n)) sel.insertAdjacentHTML('afterbegin', `<option value="${n}">${n}. ${esc(surah(n).name)} · ${surah(n).ar}</option>`);
      sel.value = n; loadSurah().then(share);
    }
  });
  el.addEventListener('click', e => { const ch = e.target.closest('[data-ni]'); if (ch) { S.pupil = +ch.dataset.ni; S.noteClosed = null; drawMushaf(false); sharePupil(); el.querySelector(`.ay[data-i="${S.pupil}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); } });
  if (isTeacher && lessonsOf(path).length && (!S.lesson || S.lesson.id === '_toc')) S.lesson = { id: firstLesson(path), c: 0 };
  drawLesBar(); drawLesson();

  $('#pmic', el)?.addEventListener('click', e => {
    const on = e.currentTarget.dataset.on === '1';            // « rendre la parole »
    chan.send({ micCtl: { on } }); S.pupilMuted = !on; drawMicCtl();
    toast(on ? 'Micro de l\'élève rouvert.' : 'Micro de l\'élève coupé. Il peut le rouvrir s\'il veut parler.');
  });
  // La barre se replie en une seule pastille (toucher le point d'état) pour ne jamais gêner le cours ; le choix est retenu.
  const dock = $('#dock', el);
  try { if (localStorage.getItem('daara.dock.min') === '1') dock.classList.add('min'); } catch (e) { /* */ }
  $('#dkst', el).onclick = () => { dock.classList.toggle('min'); try { localStorage.setItem('daara.dock.min', dock.classList.contains('min') ? '1' : '0'); } catch (e) { /* */ } };
  $('#dkmic', el).onclick = () => $('#mic', el).click();
  $('#dkcam', el).onclick = () => $('#cam', el).click();
  $('#dkhear', el).onclick = () => $('#nohear', el).click();
  $('#dkpmic', el)?.addEventListener('click', () => $('#pmic', el).click());
  document.body.classList.add('in-class');
  $('#cam', el).onclick = async () => {
    if (!call) return toast('L\'appel n\'est pas encore lancé.');
    const b2 = $('#cam', el); b2.disabled = true;
    if (call.cam) call.stopCam(); else await call.startCam();
    $('#dkcam', el).classList.toggle('off', !call.cam);
    b2.disabled = false; b2.textContent = call.cam ? '📷 Couper ma caméra' : '📷 Activer ma caméra'; b2.className = 'btn ' + (call.cam ? '' : 'ghost');
  };
  $('#nohear', el).onclick = () => {
    if (!call) return toast('L\'appel n\'est pas encore lancé.');
    call.repair();
    toast('Son et connexion relancés des deux côtés. Si vous n\'entendez toujours rien, vérifiez le volume du téléphone et qu\'il n\'est pas en silencieux.', 'good');
  };
  // Quitter la classe : toujours avec confirmation (bouton, menus, retour arrière, fermeture de la page)
  const askLeave = () => confirmBox('Quitter la classe ?', isTeacher ? 'L\'appel sera coupé pour vous et l\'élève ne verra plus ce que vous montrez.' : 'L\'appel sera coupé et votre écran ne suivra plus celui de l\'enseignant.', 'Quitter la classe', true);
  ctx.leaveGuard = askLeave;
  const onUnload = e => { e.preventDefault(); e.returnValue = ''; };
  window.addEventListener('beforeunload', onUnload);
  $('#leave', el).onclick = () => { location.hash = isTeacher ? '#/enseignant' : '#/eleve'; };
  $('#tapsound', el).onclick = () => { tapFns.splice(0).forEach(f => f()); $('#tapsound', el).hidden = true; };
  // Le cours démarre automatiquement quand l'enseignant entre dans la salle
  if (isTeacher && b.status !== 'done') setTimeout(() => { if (!tick) $('#tbtn', el)?.click(); }, 0);

  const onKey = e => {
    if (!isTeacher || /input|textarea|select/i.test(e.target.tagName)) return;
    if (e.key === '1') grade('ok'); else if (e.key === '2') grade('review'); else if (e.key === '3') grade('tajwid');
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const d = e.key === 'ArrowLeft' ? 1 : -1, m = mode();
      if (m === 'ayah') return move(d);
      const ws = words(S.ayahs[S.cur] || '');
      if (m === 'word') {
        let k = S.word + d, i = S.cur;
        if (k >= ws.length && i < S.ayahs.length - 1) { i++; k = 0; } else if (k < 0 && i > 0) { i--; k = words(S.ayahs[i]).length - 1; }
        S.cur = i; S.word = Math.max(0, Math.min(words(S.ayahs[i]).length - 1, k));
      } else {
        const n = letters(ws[S.word] || '').length; S.letter = Math.max(0, Math.min(n - 1, S.letter + d));
      }
      drawMushaf(); share();
    }
  };
  document.addEventListener('keydown', onKey);

  $('#join', el).onclick = () => {
    // Le serveur public meet.jit.si coupe les visios intégrées dans une page au bout de 5 minutes.
    // On l'ouvre donc dans un onglet (ou l'application Jitsi), sans limite. Avec 8x8 JaaS ou votre
    // propre serveur (JITSI_DOMAIN), la visio s'affiche directement dans la classe.
    if (ctx.CONFIG.JITSI_DOMAIN === 'meet.jit.si') {
      // Sur téléphone, l'onglet de la classe se met en pause quand on regarde un autre onglet.
      // L'application Jitsi garde le son pendant qu'on suit le Coran ici : c'est le choix conseillé.
      const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua), android = /Android/.test(ua);
      if ((ios || android) && !$('#join', el).dataset.choice) {
        const roomPath = `${ctx.CONFIG.JITSI_DOMAIN}/${ctx.CONFIG.ROOM_PREFIX}-${b.room}`;
        const appUrl = ios ? `org.jitsi.meet://${roomPath}` : `intent://${roomPath}#Intent;scheme=org.jitsi.meet;package=org.jitsi.meet;end`;
        const store = ios ? 'https://apps.apple.com/app/jitsi-meet/id1165103905' : 'https://play.google.com/store/apps/details?id=org.jitsi.meet';
        $('#join', el).dataset.choice = '1';
        $('#join', el).insertAdjacentHTML('afterend', `<div class="notice" style="margin-top:10px">
          <b>Sur téléphone, utilisez l'application Jitsi</b> : vous entendrez ${isTeacher ? 'l\'élève' : 'l\'enseignant'} tout en suivant le Coran ici.
          <div class="row" style="margin-top:10px"><a class="btn" href="${esc(appUrl)}">Ouvrir dans l'application</a><button class="btn ghost" id="join-web">Navigateur</button></div>
          <p class="small" style="margin:8px 0 0">Pas encore l'application ? <a href="${esc(store)}" target="_blank" rel="noopener">L'installer (gratuite)</a>, puis revenez ici.</p></div>`);
        $('#join', el).remove();
        $('#join-web', el).onclick = () => { window.open(jitsiUrl(), '_blank', 'noopener'); if (!tick) $('#tbtn', el).click(); };
        if (!tick) $('#tbtn', el).click();
        return;
      }
      window.open(jitsiUrl(), '_blank', 'noopener');
      $('#video', el).insertAdjacentHTML('beforeend', `<div class="notice" style="margin-top:10px">La visio s'est ouverte dans un nouvel onglet : revenez ici pour suivre le Coran pendant le cours.${isTeacher ? ' Si Jitsi vous demande de vous connecter, c\'est normal : la première personne de la salle doit s\'identifier (compte Google par exemple).' : ' Si la salle n\'est pas encore ouverte, patientez : l\'enseignant va la démarrer.'}
        <br><a href="${esc(jitsiUrl())}" target="_blank" rel="noopener">Rouvrir la visio</a></div>`);
      $('#join', el).remove();
      if (!tick) $('#tbtn', el).click();
      return;
    }
    $('#video', el).innerHTML = `<iframe class="jitsi" src="${esc(jitsiUrl())}" allow="camera; microphone; fullscreen; display-capture; autoplay" title="Visioconférence"></iframe>
      <div class="row between small" style="margin-top:8px"><span class="mut">Salle sécurisée ${esc(b.room.slice(0, 6))}…</span><a href="${esc(jitsiUrl())}" target="_blank" rel="noopener">Ouvrir dans un nouvel onglet</a></div>`;
    if (!tick) $('#tbtn', el).click();
  };

  let secs = 0, tick = null;
  $('#tbtn', el).onclick = () => {
    if (tick) { clearInterval(tick); tick = null; $('#tbtn', el).textContent = 'Reprendre'; return; }
    tick = setInterval(() => { secs++; $('#timer', el).textContent = `${String(secs / 60 | 0).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`; if (secs === ctx.CONFIG.SESSION_MINUTES * 60) toast('Les 45 minutes sont écoulées.'); }, 1000);
    $('#tbtn', el).textContent = 'Pause';
  };

  await loadSurah();
  share();
  return () => { closedPage = true; awake(); document.body.classList.remove('in-class', 'stg-pad'); window.removeEventListener('beforeunload', onUnload); lesAudio.pause(); call?.close(); chan.close(); stop(); clearInterval(tick); clearInterval(beat); clearTimeout(waitT); document.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onVis); };
}
