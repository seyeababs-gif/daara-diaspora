// Cours publics « en direct » (comme un live) : le professeur est entendu par toute la salle, jusqu'à 5 élèves
// peuvent avoir la parole en même temps, choisis (et changés) par le professeur ; les autres écoutent et lèvent la main.
//
// La voix passe par le serveur de diffusion de Cloudflare (SFU) : chacun envoie sa voix une seule fois au serveur,
// qui la redistribue. Le téléphone d'un élève reçoit au plus 6 voix (professeur + 5 intervenants), quelle que soit
// la taille de la salle : la qualité ne baisse pas quand la salle grandit.
//
// Les décisions (qui parle, mains levées) passent par le canal en direct de la classe :
// - le professeur diffuse l'état de la scène à toute la salle (au changement, puis toutes les 4 s) ;
// - chaque élève écrit au professeur par son canal personnel (présence, main levée, « je suis prêt à parler »).
import { iceServers } from './call.js';

export const MAX_SPEAKERS = 5;
let sfuOk = null;

/** Le serveur de diffusion est-il configuré ? (réponse gardée pour la session) */
export async function sfuAvailable(cfg) {
  if (sfuOk !== null) return sfuOk;
  if (!cfg?.url) return (sfuOk = false);
  try {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 5000);
    const r = await fetch(cfg.url, { method: 'POST', headers: { ...cfg.headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'ping' }), signal: ctl.signal });
    clearTimeout(to);
    sfuOk = r.ok && !!(await r.json()).configured;
  } catch (e) { sfuOk = false; }
  return sfuOk;
}

export function stage(chan, me, ui, opts) {
  const id = Math.random().toString(36).slice(2, 10);
  // Identifiant stable de l'onglet : après un rechargement, l'ancienne place est remplacée au lieu d'être comptée deux fois.
  let tab = ''; try { tab = sessionStorage.getItem('alk.stage.tab') || ''; if (!tab) { tab = Math.random().toString(36).slice(2, 10); sessionStorage.setItem('alk.stage.tab', tab); } } catch { tab = id; }
  const isT = !!opts.isTeacher;
  // Aperçu (fil « En direct ») : on écoute seulement, sans se signaler au professeur ni compter dans la salle.
  const preview = !isT && !!opts.preview;
  let silent = false;
  let pc = null, sid = null, closed = false, muted = false, stream = null, pubTr = null, pubName = null, actx = null;
  const pulled = new Map();                    // « session:piste » -> { s, tr, name, pid, mid, audio }
  const key = x => x.s + ':' + x.tr;
  let ops = Promise.resolve();
  const q = fn => (ops = ops.then(() => (closed ? null : fn())).catch(e => { console.warn('Direct :', e); log('ERREUR', e?.message || e); fail(e); }));

  // ----- État de la scène -----
  // Professeur : il tient l'état ; élèves : ils le reçoivent.
  let live = isT ? { tkey: id, since: Date.now(), teacher: null, speakers: [], n: 0, cap: opts.cap || 0, name: me.name } : null;
  let passive = false;                         // (professeur) le direct a été rouvert sur un autre appareil ou onglet
  const audience = new Map();                  // (professeur) id élève -> { name, seen }
  const hands = new Map();                     // (professeur) id élève -> { name, at }
  let invited = false, micOk = false, failAt = 0, myHand = false, handAck = true, handSentAt = 0, speaking = false, wantSpeak = false, lastLive = 0, hiAt = 0;

  // Petit journal des 60 derniers événements (diagnostic d'un direct qui ne répond pas : window.__stageLog).
  const log = (...a) => { try { const L = (window.__stageLog = window.__stageLog || []); L.push(new Date().toISOString().slice(11, 23) + ' ' + a.join(' ')); if (L.length > 60) L.shift(); } catch (e) { /* */ } };
  const send = m => { log('→ tous', m.t); chan.send({ rtc: { ...m, from: id } }); };
  const sendTo = (to, m) => (log('→', to, m.t), chan.sendTo ? chan.sendTo(to, { rtc: { ...m, from: id, to } }) : chan.send({ rtc: { ...m, from: id, to } }));
  const listening = Promise.resolve(chan.listen?.(id)).catch(() => {});

  // ----- Serveur de diffusion -----
  async function sfu(action, body = {}) {
    const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 15000);
    const r = await fetch(opts.sfu.url, { method: 'POST', signal: ac.signal, headers: { ...opts.sfu.headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...body }) }).finally(() => clearTimeout(tm));
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.errorCode) throw new Error(j.errorDescription || j.errorCode || 'sfu ' + r.status);
    return j;
  }
  let state = 'connexion', reports = 0, lastReport = 0;
  const report = why => {
    if (!opts.report || reports >= 4 || Date.now() - lastReport < 20000) return;
    reports++; lastReport = Date.now();
    setTimeout(() => { try { opts.report(why, (window.__stageLog || []).slice(-60)); } catch (e) { /* */ } }, 1500);
  };
  async function ensurePc() {
    if (pc && sid) return;
    const ice = await iceServers(opts.turn);
    pc = new RTCPeerConnection({ iceServers: ice, bundlePolicy: 'max-bundle' });
    const mine = pc;
    pc.ontrack = e => {
      const mid = e.transceiver?.mid, p = [...pulled.values()].find(x => x.mid === mid);
      if (p) attach(p, e.track);
    };
    pc.onconnectionstatechange = () => {
      if (mine !== pc) return;
      const s = pc.connectionState;
      state = s === 'connected' ? 'ok' : s === 'failed' ? 'echec' : s === 'disconnected' ? 'coupe' : 'connexion';
      log('liaison', s, pubTr ? 'parle' : 'écoute');
      if (s === 'failed' || s === 'disconnected') report(s + (pubTr ? '-parle' : ''));
      if (s === 'failed') rebuild();
      if (s === 'disconnected') setTimeout(() => { if (mine === pc && pc.connectionState === 'disconnected') rebuild(); }, 5000);
      emit();
    };
    sid = (await sfu('new')).sessionId;
  }
  // Reconnexion complète au serveur (réseau perdu) : nouvelle session, on republie et on reprend toutes les voix.
  let rebuilding = false;
  function rebuild() {
    if (rebuilding || closed) return; rebuilding = true;
    q(async () => {
      const was = !!pubTr;
      try { pc?.close(); } catch (e) { /* */ }
      pc = null; sid = null; pubTr = null; pubName = null;
      for (const p of pulled.values()) { if (p.audio) p.audio.srcObject = null; }
      pulled.clear();
      await ensurePc();
      if (was) { const r = await publishNow(); announce(r); }
      rebuilding = false;
      syncNow();
    });
  }
  function fail() { if (!closed && pc && ['failed', 'closed'].includes(pc.connectionState)) rebuild(); }

  async function micStream() {
    if (stream && stream.getAudioTracks()[0]?.readyState === 'live') return stream;
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    meter(stream, 'me');
    return stream;
  }
  async function publishNow() {
    await ensurePc();
    if (pubTr) return { s: sid, tr: pubName };
    const track = (await micStream()).getAudioTracks()[0];
    track.enabled = !muted;
    pubTr = pc.addTransceiver(track, { direction: 'sendonly' });
    const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
    pubName = 'a-' + id + '-' + Date.now().toString(36);
    const j = await sfu('tracks', { sessionId: sid, sessionDescription: { type: 'offer', sdp: offer.sdp }, tracks: [{ location: 'local', mid: pubTr.mid, trackName: pubName }] });
    await pc.setRemoteDescription(j.sessionDescription);
    log('publie', pubName, 'mid', pubTr.mid, (j.tracks || []).map(t => t.errorCode || 'ok').join());
    return { s: sid, tr: pubName };
  }
  async function unpublishNow() {
    if (!pubTr || !pc) { pubTr = null; return; }
    const mid = pubTr.mid;
    try { await pubTr.sender.replaceTrack(null); } catch (e) { /* */ }
    pubTr.direction = 'inactive';
    const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
    const j = await sfu('close', { sessionId: sid, sessionDescription: { type: 'offer', sdp: offer.sdp }, tracks: [{ mid }] });
    if (j.sessionDescription) await pc.setRemoteDescription(j.sessionDescription);
    pubTr = null; pubName = null;
    if (!isT) { stream?.getTracks().forEach(t => t.stop()); stream = null; ui.level?.('me', 0); }
  }
  // Branche la voix reçue sur un lecteur audio. Appelée par « ontrack » ET après chaque renégociation :
  // quand le navigateur réutilise une ligne déjà servie (même voix redonnée une 2e fois), « ontrack » ne se redéclenche pas.
  function attach(p, track) {
    if (!track) return;
    if (p.audio?.srcObject?.getAudioTracks()[0] === track) return;
    const a = p.audio || (p.audio = Object.assign(new Audio(), { autoplay: true }));
    a.setAttribute('playsinline', ''); a.muted = silent;
    a.srcObject = new MediaStream([track]);
    a.play().catch(() => ui.needTap?.(() => resumeAll()));
    meter(a.srcObject, p.pid === 'teacher' ? 'teacher' : p.pid);
    emit();
  }
  function attachAll() {
    for (const p of pulled.values()) {
      const tr = pc?.getTransceivers().find(t => t.mid === p.mid);
      if (tr && tr.receiver?.track && tr.direction !== 'inactive') attach(p, tr.receiver.track);
    }
  }
  async function pullNow(list) {
    await ensurePc();
    const j = await sfu('tracks', { sessionId: sid, tracks: list.map(x => ({ location: 'remote', sessionId: x.s, trackName: x.tr })) });
    log('tire', list.map(x => x.name + ':' + x.tr).join(), '→', (j.tracks || []).map(t => (t.mid ?? '?') + (t.errorCode ? ' ' + t.errorCode : '')).join(), j.requiresImmediateRenegotiation ? 'reneg' : '');
    for (const t of j.tracks || []) {
      const x = list.find(y => y.s === t.sessionId && y.tr === t.trackName);
      if (x && !t.errorCode) pulled.set(key(x), { ...x, mid: t.mid });
    }
    if (j.requiresImmediateRenegotiation && j.sessionDescription) {
      await pc.setRemoteDescription(j.sessionDescription);
      // Le serveur peut réutiliser une ligne qu'on avait coupée (« inactive ») quand cette voix s'était tue :
      // sans la rouvrir en réception, notre réponse resterait « inactive » et on n'entendrait plus rien.
      const mids = new Set((j.tracks || []).filter(t => !t.errorCode).map(t => t.mid));
      for (const tr of pc.getTransceivers()) if (mids.has(tr.mid) && tr.direction !== 'recvonly') { log('rouvre', tr.mid, tr.direction); tr.direction = 'recvonly'; }
      const ans = await pc.createAnswer(); await pc.setLocalDescription(ans);
      await sfu('renegotiate', { sessionId: sid, sessionDescription: { type: 'answer', sdp: ans.sdp } });
    }
    attachAll();
  }
  async function unpullNow(keys) {
    const mids = [];
    for (const k of keys) {
      const p = pulled.get(k); if (!p) continue;
      const tr = pc?.getTransceivers().find(t => t.mid === p.mid);
      if (tr) tr.direction = 'inactive';
      if (p.audio) { p.audio.pause(); p.audio.srcObject = null; }
      ui.level?.(p.pid === 'teacher' ? 'teacher' : p.pid, 0);
      if (p.mid != null) mids.push(p.mid);
      pulled.delete(k);
    }
    log('lâche', mids.join());
    if (!mids.length || !pc) return;
    const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
    const j = await sfu('close', { sessionId: sid, sessionDescription: { type: 'offer', sdp: offer.sdp }, tracks: mids.map(mid => ({ mid })) });
    if (j.sessionDescription) await pc.setRemoteDescription(j.sessionDescription);
  }
  // Les voix à écouter : le professeur et les intervenants (sauf soi-même).
  function wanted() {
    if (!live) return [];
    const w = [];
    if (live.teacher?.s && !isT) w.push({ ...live.teacher, pid: 'teacher' });
    if (!preview) for (const sp of live.speakers) if (sp.id !== id && sp.s && sp.tr) w.push({ s: sp.s, tr: sp.tr, name: sp.name, pid: sp.id });
    return w;
  }
  async function syncNow() {
    const w = wanted(), wk = new Set(w.map(key));
    const gone = [...pulled.keys()].filter(k => !wk.has(k));
    if (gone.length) await unpullNow(gone);
    const add = w.filter(x => !pulled.has(key(x)));
    if (add.length) await pullNow(add);
    emit();
  }
  const sync = () => q(syncNow);

  // ----- Professeur -----
  const pubLive = () => { if (!isT || closed || passive) return; live.n = [...audience.values()].filter(a => Date.now() - a.seen < 45000).length; live.hands = [...hands.keys()]; send({ t: 'live', live }); emitStage(); };
  function give(sid2) {
    if (!isT) return false;
    if (live.speakers.some(s => s.id === sid2)) return true;
    if (live.speakers.length >= MAX_SPEAKERS) { ui.toast?.(`${MAX_SPEAKERS} personnes ont déjà la parole : retirez-la à quelqu'un d'abord.`); return false; }
    const a = audience.get(sid2) || hands.get(sid2) || {};
    live.speakers.push({ id: sid2, name: a.name || 'Élève', s: null, tr: null, at: Date.now() });
    hands.delete(sid2);
    sendTo(sid2, { t: 'speak', on: true });
    pubLive(); return true;
  }
  function lower(sid2) { if (!isT) return; hands.delete(sid2); sendTo(sid2, { t: 'hand', up: false }); emitStage(); }
  function take(sid2) {
    if (!isT) return;
    live.speakers = live.speakers.filter(s => s.id !== sid2);
    sendTo(sid2, { t: 'speak', on: false });
    pubLive(); sync();
  }
  // ----- Élève -----
  let tkey = null;
  function announce(r) { if (!isT && tkey && r) sendTo(tkey, { t: 'pub', s: r.s, tr: r.tr }); }
  const hello = () => { if (!isT && !preview && tkey) sendTo(tkey, { t: 'hi', name: me.name, place: me.place || '', hand: myHand, u: tab }); };

  // ----- Messages -----
  async function handleOne(m) {
    if (closed || !m || m.from === id || (m.to && m.to !== id)) return;
    log('←', m.from, m.t, m.to ? '(perso)' : '');
    if (isT) {
      // Un autre onglet ou appareil du professeur diffuse aussi : le plus récent anime, l'autre se retire.
      if (m.t === 'live') {
        const o = m.live || {};
        if (o.ended || passive) return;
        if ((o.since || 0) > live.since) {
          passive = true; log('relais', m.from);
          q(unpublishNow);
          ui.toast?.('Ce direct est maintenant animé depuis votre autre appareil ou onglet. Rechargez cette page pour le reprendre ici.', 'bad');
          emit(); emitStage();
        } else pubLive();
        return;
      }
      if (passive) return;
      const a = audience.get(m.from) || { name: m.name || 'Élève', first: Date.now() };
      if (m.name) a.name = m.name; if (m.place) a.place = m.place; a.seen = Date.now(); audience.set(m.from, a);
      if (m.u) { a.u = m.u; for (const [k, o] of audience) if (k !== m.from && o.u === m.u) { audience.delete(k); hands.delete(k); if (live.speakers.some(x => x.id === k)) { live.speakers = live.speakers.filter(x => x.id !== k); pubLive(); sync(); } } }
      if (m.t === 'hi') { if (Date.now() - (a.sent || 0) > 3000) { a.sent = Date.now(); sendTo(m.from, { t: 'live', live }); } if (m.hand) hands.set(m.from, { name: a.name, at: hands.get(m.from)?.at || Date.now() }); else if (m.hand === false) hands.delete(m.from); emitStage(); }
      else if (m.t === 'hand') { if (m.up) { if (!hands.has(m.from)) hands.set(m.from, { name: a.name, at: Date.now() }); } else hands.delete(m.from); sendTo(m.from, { t: 'handok', up: !!m.up }); emitStage(); }
      else if (m.t === 'pub') { const sp = live.speakers.find(s => s.id === m.from); if (sp) { sp.s = m.s; sp.tr = m.tr; pubLive(); sync(); } }
      else if (m.t === 'unpub') { if (m.why === 'declined') ui.toast?.(`${a.name} préfère continuer à écouter.`); else if (m.why) ui.toast?.(`${a.name} n'a pas pu ouvrir son micro${m.why === 'refused' ? ' (micro refusé sur son appareil)' : ''}.`); if (live.speakers.some(s => s.id === m.from)) { live.speakers = live.speakers.filter(s => s.id !== m.from); pubLive(); sync(); } }
      else if (m.t === 'bye') { audience.delete(m.from); hands.delete(m.from); if (live.speakers.some(s => s.id === m.from)) { live.speakers = live.speakers.filter(s => s.id !== m.from); pubLive(); sync(); } else emitStage(); }
      return;
    }
    if (m.t === 'live') {
      // Deux diffusions du professeur (deux onglets) : on suit la plus récente, sauf si elle s'est tue.
      if (tkey && m.live?.tkey !== tkey && (m.live?.ended || ((m.live?.since || 0) < (live?.since || 0) && Date.now() - lastLive < 12000))) return;
      const first = !tkey || m.live?.tkey !== tkey;
      live = m.live; tkey = live.tkey; lastLive = Date.now();
      if (Array.isArray(live.hands) && live.hands.includes(id) === myHand) handAck = true;
      if (first) hello();
      const me2 = live.speakers.find(s => s.id === id);
      // La scène dit que je parle mais je ne publie pas (page rechargée…) : je le signale.
      if (!me2 && (speaking || wantSpeak)) { speaking = false; wantSpeak = false; q(unpublishNow); ui.toast?.('Vous écoutez à nouveau.'); }
      if (!me2 && invited) invited = false;
      if (me2 && !me2.s && pubTr && !wantSpeak) announce({ s: sid, tr: pubName });
      // Le message « à vous » a pu se perdre : l'état de la salle suffit pour commencer.
      if (me2 && !speaking && !wantSpeak && !invited && !pubTr && Date.now() - failAt > 8000) offered();
      sync(); emitStage();
      return;
    }
    if (m.t === 'handok') { handAck = m.up === myHand; emitStage(); return; }
    if (m.t === 'hand' && m.up === false) { if (myHand) { myHand = false; ui.toast?.('Le professeur a baissé votre main.'); emitStage(); } return; }
    if (m.t === 'speak') {
      if (m.on) { if (!speaking && !wantSpeak && !invited) offered(); }
      else if (speaking || wantSpeak || invited) {
        const was = speaking || wantSpeak; speaking = false; wantSpeak = false; invited = false;
        if (was) { q(unpublishNow); ui.toast?.('Vous écoutez à nouveau.'); }
        emit(); emitStage();
      }
    }
  }
  // Le professeur me donne la parole. Si le micro a déjà été autorisé (main levée), on parle tout de suite ;
  // sinon l'élève touche « Prendre la parole » : le téléphone exige un geste pour ouvrir le micro.
  function offered() {
    myHand = false;
    if (micOk) { goSpeak(); return; }
    invited = true; try { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.([80, 60, 80]); } catch (e) { /* */ }
    emit(); emitStage();
  }
  function goSpeak(gotMic) {
    invited = false; wantSpeak = true; emitStage();
    q(async () => {
      try {
        if (gotMic) await gotMic;
        resumeAll(); setTimeout(resumeAll, 700); setTimeout(resumeAll, 2000);
        log('micro ouvert');
        const r = await publishNow(); micOk = true;
        resumeAll(); setTimeout(resumeAll, 1200);
        if (!wantSpeak) { await unpublishNow(); return; }       // parole retirée entre-temps
        speaking = true; wantSpeak = false; announce(r);
        ui.toast?.('🎙 Vous avez la parole : toute la salle vous entend.', 'good');
      } catch (e) {
        wantSpeak = false; log('micro', e?.name, e?.message); report('micro-' + (e?.name || 'erreur'));
        try { pubTr && await unpublishNow(); } catch (e2) { /* */ }
        if (!gotMic && e?.name !== 'NotAllowedError') { micOk = false; invited = true; ui.toast?.('🎙 Touchez « Prendre la parole » pour ouvrir votre micro.'); }
        else {
          failAt = Date.now();
          ui.toast?.(e?.name === 'NotAllowedError' ? '🎙 Le micro est refusé : autorisez-le dans les réglages du navigateur, puis levez à nouveau la main.' : '🎙 Votre micro n\'a pas pu s\'ouvrir. Levez à nouveau la main pour réessayer.', 'bad');
          sendTo(tkey, { t: 'unpub', why: e?.name === 'NotAllowedError' ? 'refused' : 'failed' });
        }
      }
      emit(); emitStage();
    });
  }
  // Appelées pendant le toucher de l'élève : le micro est demandé tout de suite (exigence de Safari).
  function accept() {
    if (isT || !invited) return;
    try { actx?.resume(); } catch (e) { /* */ }
    resumeAll();
    goSpeak(micStream());
  }
  function decline() {
    if (isT || !invited) return;
    invited = false; if (tkey) sendTo(tkey, { t: 'unpub', why: 'declined' }); emitStage();
  }
  let chain = Promise.resolve();
  const handle = m => { chain = chain.then(() => handleOne(m)).catch(e => console.warn(e)); return chain; };

  // ----- Interface -----
  function emit() {
    const ok = state === 'ok';
    const peers = isT
      ? [{ id: 'salle', name: `Salle (${live.n})`, role: 'student', state: ok ? (live.n ? 'ok' : 'connexion') : state }]
      : [{ id: 'teacher', name: live?.name || 'Professeur', role: 'teacher', state: ok && pulled.size ? 'ok' : live ? state : 'connexion' }];
    ui.update({ peers, muted: isT || speaking ? muted : true, mic: !!stream, micError: ui._micError || null, stage: true });
  }
  function emitStage() {
    if (isT) {
      const now = Date.now();
      // Noms distincts : deux « Khadija N. » deviennent « Khadija N. » et « Khadija N. (2) » (ordre d'arrivée).
      const present = [...audience.entries()].filter(([, a]) => now - a.seen < 45000).sort((x, y) => (x[1].first || 0) - (y[1].first || 0));
      const seenN = {}, label = {};
      for (const [aid, a] of present) { const k = a.name; seenN[k] = (seenN[k] || 0) + 1; label[aid] = seenN[k] > 1 ? `${a.name} (${seenN[k]})` : a.name; }
      const nm = x => label[x] || audience.get(x)?.name || hands.get(x)?.name || 'Élève';
      ui.stage?.({ isTeacher: true, n: present.length, cap: live.cap, max: MAX_SPEAKERS,
        speakers: live.speakers.map(s => ({ id: s.id, name: nm(s.id), place: audience.get(s.id)?.place || '', ready: !!s.s })),
        hands: [...hands.entries()].sort((a, b) => a[1].at - b[1].at).map(([hid, h]) => ({ id: hid, name: nm(hid), place: audience.get(hid)?.place || '', at: h.at })),
        audience: present.map(([aid, a]) => ({ id: aid, name: label[aid], place: a.place || '', speaking: live.speakers.some(s => s.id === aid), hand: hands.has(aid) })) });
    } else {
      ui.stage?.({ isTeacher: false, n: live?.n || 0, speaking, waiting: wantSpeak && !speaking, invited, hand: myHand, handSeen: myHand && handAck, handPos: myHand && Array.isArray(live?.hands) ? live.hands.indexOf(id) + 1 : 0, connected: !!tkey,
        speakers: (live?.speakers || []).map(s => ({ id: s.id, name: s.id === id ? 'Vous' : s.name })) });
    }
  }
  function meter(s, who) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const src = actx.createMediaStreamSource(s), an = actx.createAnalyser(); an.fftSize = 512; src.connect(an);
      const buf = new Uint8Array(an.fftSize); let last = 0;
      const loop = t => {
        if (closed || !s.active) return;
        if (t - last > 90) { last = t; an.getByteTimeDomainData(buf); let mx = 0; for (const v of buf) mx = Math.max(mx, Math.abs(v - 128)); ui.level?.(who, who === 'me' && muted ? 0 : mx / 128); }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    } catch (e) { /* pas d'indicateur de voix */ }
  }
  function resumeAll() { for (const p of pulled.values()) { const a = p.audio; if (a?.srcObject && (a.paused || a.muted !== silent)) { a.muted = silent; a.play().catch(() => {}); } } try { actx?.resume(); } catch (e) { /* */ } }

  // ----- Démarrage -----
  (async () => {
    await listening;
    if (isT) {
      q(async () => { await ensurePc(); const r = await publishNow(); live.teacher = { s: r.s, tr: r.tr, name: me.name }; pubLive(); });
    } else {
      q(ensurePc);
    }
    emit(); emitStage();
  })().catch(e => { console.warn(e); ui._micError = 'missing'; emit(); });

  const beat = setInterval(() => {
    if (closed) return;
    const now = Date.now();
    resumeAll(); attachAll();
    if (isT) {
      // Intervenant disparu (page fermée, réseau perdu) : sa place est libérée.
      const gone = live.speakers.filter(s => { const a = audience.get(s.id); return !a || now - a.seen > 30000; });
      if (gone.length) { live.speakers = live.speakers.filter(s => !gone.includes(s)); sync(); }
      const slow = live.speakers.filter(s => !s.s && s.at && now - s.at > 60000);
      if (slow.length) { live.speakers = live.speakers.filter(s => !slow.includes(s)); for (const x of slow) { sendTo(x.id, { t: 'speak', on: false }); ui.toast?.(`${x.name} n'a pas pris la parole : sa place est libérée.`); } sync(); }
      for (const [hid] of hands) if (!audience.get(hid) || now - audience.get(hid).seen > 45000) hands.delete(hid);
      pubLive();
    } else {
      if (tkey && !handAck && now - handSentAt > 2000) { handSentAt = now; sendTo(tkey, { t: 'hand', up: myHand }); }
      if (tkey && now - hiAt > 15000) { hiAt = now; hello(); }
      if (tkey && now - lastLive > 20000) { state = 'coupe'; emit(); }
    }
  }, 4000);
  const bye = () => { if (isT) send({ t: 'live', live: { ...live, ended: true } }); else if (tkey && !preview) sendTo(tkey, { t: 'bye' }); };
  window.addEventListener('pagehide', bye);
  const netBack = () => { if (!closed && pc && pc.connectionState !== 'connected') rebuild(); };
  window.addEventListener('online', netBack);
  const unlock = () => resumeAll();
  document.addEventListener('pointerdown', unlock, { passive: true });

  try { window.__stageStats = () => ({ state, speaking, invited, publishing: !!pubTr, pulled: [...pulled.values()].map(p => ({ pid: p.pid, name: p.name, playing: !!p.audio?.srcObject && !p.audio.paused && p.audio.srcObject.getAudioTracks().some(t => t.readyState === 'live' && !t.muted) })) }); } catch (e) { /* */ }
  return {
    stage: true,
    /** Aperçu : couper / remettre le son de la salle. */
    silence(v) { silent = !!v; for (const p of pulled.values()) if (p.audio) p.audio.muted = silent; if (!silent) resumeAll(); },
    /** Le son de la salle joue-t-il vraiment ? */
    hearing() { return [...pulled.values()].some(p => p.audio?.srcObject && !p.audio.paused && !p.audio.muted); },
    handle,
    join() { hello(); },
    startMic() { return isT || speaking ? micStream() : null; },
    setMuted(v) { muted = v; stream?.getAudioTracks().forEach(t => { t.enabled = !v; }); emit(); },
    get muted() { return muted; },
    repair() { resumeAll(); rebuild(); },
    resumeAll,
    async startCam() { ui.toast?.('La vidéo n\'est pas disponible dans les cours publics : seule la voix est diffusée.'); return false; },
    stopCam() {},
    get cam() { return false; },
    reconnected() { if (isT) pubLive(); else hello(); netBack(); },
    // Main levée (élève) ; donner / retirer la parole (professeur).
    raiseHand(up) { if (isT || preview || !tkey) return; myHand = !!up;
      if (up && !micOk) micStream().then(() => { micOk = true; if (!speaking && !wantSpeak && !pubTr) { stream?.getTracks().forEach(t => t.stop()); stream = null; } }).catch(e => { log('micro (main)', e?.name); if (e?.name === 'NotAllowedError') ui.toast?.('🎙 Votre micro est bloqué : autorisez-le pour pouvoir parler quand le professeur vous donnera la parole.', 'bad'); });
      handAck = false; handSentAt = Date.now(); sendTo(tkey, { t: 'hand', up: myHand }); setTimeout(() => { if (!handAck && !closed) { handSentAt = Date.now(); sendTo(tkey, { t: 'hand', up: myHand }); } }, 1500); emitStage(); },
    give, take, lower, accept, decline,
    leaveStage() { if (!isT && (speaking || wantSpeak)) { wantSpeak = false; speaking = false; wantSpeak = false; q(unpublishNow); if (tkey) sendTo(tkey, { t: 'unpub' }); emit(); emitStage(); } },
    async stats() {
      const out = { state, pulled: [...pulled.values()].map(p => ({ pid: p.pid, name: p.name, playing: !!p.audio?.srcObject })), publishing: !!pubTr, speaking, n: live?.n || 0, inB: 0 };
      try { (await pc?.getStats())?.forEach(r => { if (r.type === 'inbound-rtp' && r.kind === 'audio') out.inB += r.bytesReceived || 0; }); } catch (e) { /* */ }
      return out;
    },
    close() {
      if (closed) return;
      bye(); closed = true; clearInterval(beat);
      window.removeEventListener('pagehide', bye); window.removeEventListener('online', netBack); document.removeEventListener('pointerdown', unlock);
      for (const p of pulled.values()) if (p.audio) p.audio.srcObject = null;
      try { pc?.close(); } catch (e) { /* */ }
      stream?.getTracks().forEach(t => t.stop()); stream = null;
      try { actx?.close(); } catch (e) { /* */ }
    }
  };
}
