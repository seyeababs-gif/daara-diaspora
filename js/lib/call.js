// Appel audio (et petite vidéo facultative) intégré à la classe : WebRTC, de navigateur à navigateur.
// La signalisation passe par le canal en direct de la classe (le même que la synchronisation des écrans).
// Chaque participant se connecte directement à chacun des autres (enseignant, élève(s), parent) : 8 personnes au plus.
//
// Fiabilité :
// - serveurs relais (TURN) quand ils sont configurés : l'appel passe aussi derrière les réseaux 4G/5G et d'entreprise ;
// - messages traités un par un, dans l'ordre ; candidats réseau gardés tant que l'offre n'est pas arrivée ;
// - candidats envoyés par paquets (moins de messages : le canal ne sature pas quand tout le groupe arrive) ;
// - présence annoncée régulièrement : un participant manqué est retrouvé ; un participant parti sans prévenir est retiré ;
// - coupure (Wi-Fi ↔ 4G, réseau qui revient) : relance automatique, puis reconnexion complète si elle ne suffit pas ;
// - en groupe, débit vidéo réduit pour que l'appel reste fluide pour tous.

const STUN = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
export const MAX_PEOPLE = 8;
let iceCache = null;

/** Serveurs ICE : STUN, plus des relais TURN temporaires fournis par le serveur (s'il est configuré). */
export async function iceServers(cfg = {}) {
  if (iceCache && iceCache.until > Date.now()) return iceCache.list;
  try {
    const raw = sessionStorage.getItem('alk.ice');
    if (raw) { const c = JSON.parse(raw); if (c.until > Date.now()) { iceCache = c; return c.list; } }
  } catch (e) { /* */ }
  let list = STUN;
  if (cfg.url) {
    try {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 4000);
      const r = await fetch(cfg.url, { method: 'POST', headers: cfg.headers || {}, signal: ctl.signal });
      clearTimeout(to);
      if (r.ok) { const j = await r.json(); if (Array.isArray(j.iceServers) && j.iceServers.length) list = [...STUN, ...j.iceServers.filter(s => s.urls)]; }
    } catch (e) { console.warn('Relais TURN indisponible : appel direct seulement.', e?.message || e); }
  }
  // Identifiants relais valables quelques heures : on les garde 1 h.
  iceCache = { list, until: Date.now() + (list === STUN ? 5 * 6e4 : 36e5) };
  try { sessionStorage.setItem('alk.ice', JSON.stringify(iceCache)); } catch (e) { /* */ }
  return list;
}

export function audioCall(chan, me, ui, opts = {}) {
  const id = Math.random().toString(36).slice(2, 10);
  const peers = new Map();                    // id distant -> participant
  let stream = null, muted = false, closed = false, actx = null;
  let cam = null;                              // caméra facultative : petite vidéo dans la bulle du participant
  let ICE = STUN;
  let listening = null, sdpSeq = 0;
  const ready = iceServers(opts.turn).then(l => { ICE = l; }).catch(() => {});
  // Messages ciblés (offre, réponse, adresses réseau) : par le canal personnel du destinataire quand il existe.
  const send = m => {
    if (closed && m.t !== 'leave') return;
    const msg = { rtc: { ...m, from: id, ...(m.t === 'sdp' ? { sq: ++sdpSeq } : {}) } };
    if (m.to && chan.sendTo) chan.sendTo(m.to, msg); else chan.send(msg);
  };
  listening = Promise.resolve(chan.listen?.(id)).catch(() => {});
  const emit = () => ui.update({ peers: [...peers.values()].map(p => ({ id: p.id, name: p.name, role: p.role, state: p.state })), muted, mic: !!stream, micError: ui._micError || null });

  async function startMic() {
    if (stream) return stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      ui._micError = null;
      stream.getAudioTracks().forEach(t => { t.enabled = !muted; t.onended = () => { stream = null; emit(); setTimeout(startMic, 1000); }; });
      meter(stream, 'me');
      for (const p of peers.values()) attachMic(p);
    } catch (e) {
      ui._micError = e.name === 'NotAllowedError' ? 'refused' : 'missing';
    }
    emit();
    return stream;
  }

  // Chaque canal audio vers un participant doit porter notre micro ET être en émission-réception.
  // Un canal resté « réception seule » donne un appel à sens unique : l'autre ne nous entend pas.
  function attachMic(p) {
    if (!stream || p.pc.signalingState === 'closed') return;
    const track = stream.getAudioTracks()[0]; if (!track) return;
    const trs = p.pc.getTransceivers().filter(x => !x.stopped && (x.receiver.track?.kind === 'audio' || x.sender.track?.kind === 'audio'));
    if (!trs.length) { p.pc.addTrack(track, stream); return; }
    for (const tr of trs) {
      if (tr.sender.track !== track) { tr.sender.replaceTrack(track).catch(() => {}); try { tr.sender.setStreams?.(stream); } catch (e) { /* */ } }
      if (tr.direction !== 'sendrecv') tr.direction = 'sendrecv';           // relance la négociation si besoin
    }
  }
  // ----- Vidéo (facultative, petite : 320 px, 15 images/s, pour garder l'appel léger) -----
  function attachCam(p) {
    if (p.pc.signalingState === 'closed') return;
    const vt = p.pc.getTransceivers().filter(x => !x.stopped && (x.receiver.track?.kind === 'video' || x.sender.track?.kind === 'video'));
    const track = cam?.getVideoTracks()[0] || null;
    if (!vt.length) { if (track) p.pc.addTrack(track, cam); return; }
    for (const tr of vt) {
      if (tr.sender.track !== track) tr.sender.replaceTrack(track).catch(() => {});
      if (track && tr.direction !== 'sendrecv') tr.direction = 'sendrecv';
    }
  }
  // Débit vidéo : en groupe, chaque personne envoie sa vidéo à tous les autres, on la réduit pour garder la voix fluide.
  // (On ne touche pas à la voix : ses réglages par défaut sont les bons.)
  function tune(p) {
    // Jamais pendant une négociation : modifier les débits à ce moment-là bloque la connexion.
    if (p.pc.connectionState !== 'connected' || p.pc.signalingState !== 'stable') return;
    const group = peers.size >= 2;
    for (const s of p.pc.getSenders()) {
      if (s.track?.kind !== 'video') continue;
      try {
        const prm = s.getParameters(); if (!prm.encodings?.length) continue;
        const e = prm.encodings[0], want = group ? 140000 : 350000;
        if (e.maxBitrate === want) continue;
        e.maxBitrate = want; e.scaleResolutionDownBy = group ? 1.5 : 1;
        s.setParameters(prm).catch(() => {});
      } catch (e) { /* navigateur sans réglage de débit */ }
    }
  }
  const tuneAll = () => { for (const p of peers.values()) tune(p); };
  async function startCam() {
    if (cam) return true;
    try {
      cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 320 }, frameRate: { max: 15 } }, audio: false });
    } catch (e) { ui.camError?.(e.name === 'NotAllowedError' ? 'refused' : 'missing'); return false; }
    ui.video?.('me', cam);
    for (const p of peers.values()) attachCam(p);
    send({ t: 'cam', on: true });
    setTimeout(tuneAll, 1500);
    return true;
  }
  function stopCam() {
    if (!cam) return;
    cam.getTracks().forEach(t => t.stop()); cam = null;
    for (const p of peers.values()) attachCam(p);
    ui.video?.('me', null); send({ t: 'cam', on: false });
  }
  // Le son de l'autre doit vraiment jouer : les téléphones (iPhone surtout) mettent parfois en pause
  // l'audio reçu (autre son joué, micro qui démarre, écran verrouillé). On le relance sans cesse.
  function resume(p) {
    const a = p.audio; if (!a.srcObject) return;
    if (a.paused || a.muted) { a.muted = false; a.play().catch(() => ui.needTap?.(() => resumeAll())); }
  }
  function resumeAll() { for (const p of peers.values()) resume(p); try { actx?.resume(); } catch (e) { /* */ } }
  function meter(s, who) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const src = actx.createMediaStreamSource(s), an = actx.createAnalyser(); an.fftSize = 512;
      src.connect(an);
      const buf = new Uint8Array(an.fftSize);
      let last = 0;
      const loop = t => {
        if (closed || (who !== 'me' && !peers.has(who))) return;
        if (t - last > 80) {             // 12 mesures par seconde suffisent pour l'indicateur de voix
          last = t; an.getByteTimeDomainData(buf);
          let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128));
          ui.level?.(who, who === 'me' && muted ? 0 : m / 128);
        }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    } catch (e) { /* pas d'indicateur de voix */ }
  }

  function peer(rid, info = {}) {
    let p = peers.get(rid);
    if (p) { Object.assign(p, info); return p; }
    if (peers.size >= MAX_PEOPLE - 1) { ui.full?.(); return null; }      // classe complète : on ne se connecte pas
    const pc = new RTCPeerConnection({ iceServers: ICE, bundlePolicy: 'max-bundle' });
    const audio = new Audio(); audio.autoplay = true; audio.setAttribute('playsinline', '');
    p = { id: rid, pc, audio, name: info.name || 'Participant', role: info.role || '', state: 'connexion', polite: id > rid,
      making: false, ignore: false, pending: [], out: [], outTimer: 0, since: Date.now(), seen: Date.now(), fixes: 0, badSince: 0, gen: info.gen || 0, mine: [], offerAt: 0, resentAt: 0, dbg: { sent: 0, recv: 0, added: 0, err: 0, pendIn: 0, last: '' } };
    peers.set(rid, p);
    if (stream) stream.getTracks().forEach(t => pc.addTrack(t, stream));
    else pc.addTransceiver('audio', { direction: 'sendrecv' });
    if (cam) cam.getTracks().forEach(t => pc.addTrack(t, cam));
    pc.ontrack = e => {
      if (e.track.kind === 'video') {
        const vs = new MediaStream([e.track]); p.vstream = vs;
        if (p.camOn !== false) ui.video?.(rid, vs);
        e.track.onmute = () => ui.video?.(rid, null);
        e.track.onunmute = () => { if (p.camOn !== false) ui.video?.(rid, p.vstream); };
        e.track.onended = () => ui.video?.(rid, null);
        return;
      }
      const ms = e.streams[0] || new MediaStream([e.track]);
      if (audio.srcObject !== ms) { audio.srcObject = ms; meter(ms, rid); }
      audio.play().catch(() => ui.needTap?.(() => resumeAll()));
      e.track.onunmute = () => resume(p);
    };
    // Candidats envoyés par paquets de 150 ms : quelques messages au lieu de dizaines.
    const flush = () => { clearTimeout(p.outTimer); p.outTimer = 0; if (p.out.length) { p.dbg.sent += p.out.length; send({ to: rid, t: 'ice', g: p.gen, cs: p.out.splice(0) }); } };
    pc.onicecandidate = e => {
      if (!e.candidate) return flush();
      const c = e.candidate.toJSON(); p.out.push(c); p.mine.push(c);
      if (!p.outTimer) p.outTimer = setTimeout(flush, 150);
    };
    // Négociation « polie » : évite les collisions quand les deux côtés proposent en même temps.
    pc.onnegotiationneeded = async () => {
      // Première connexion : un seul côté (toujours le même) fait l'offre. Deux offres croisées obligent l'un à annuler
      // la sienne, et après cette annulation le navigateur cesse parfois de chercher ses adresses réseau (appel bloqué).
      if (p.polite && !pc.remoteDescription) return;
      try { p.making = true; await pc.setLocalDescription(); if (pc.localDescription.type === 'offer') p.offerAt = Date.now(); send({ to: rid, t: 'sdp', g: p.gen, d: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } }); }
      catch (e) { console.warn(e); } finally { p.making = false; }
    };
    // Après chaque renégociation (caméra allumée, nouveau participant) : on réapplique le débit vidéo.
    pc.onsignalingstatechange = () => { if (pc.signalingState === 'stable') setTimeout(() => tune(p), 300); };
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      p.state = s === 'connected' ? 'ok' : s === 'failed' ? 'echec' : s === 'disconnected' ? 'coupe' : 'connexion';
      if (s === 'connected') { p.badSince = 0; p.fixes = 0; setTimeout(() => { tune(p); tuneAll(); }, 800); resume(p); }
      else if (!p.badSince) p.badSince = Date.now();
      if (s === 'failed') { try { pc.restartIce(); } catch (e) { /* */ } }
      emit();
    };
    emit();
    return p;
  }

  function drop(rid) {
    const p = peers.get(rid); if (!p) return;
    clearTimeout(p.outTimer); try { p.pc.close(); } catch (e) { /* */ }
    p.audio.pause?.(); p.audio.srcObject = null; ui.video?.(rid, null);
    peers.delete(rid); ui.level?.(rid, 0); tuneAll(); emit();
  }
  // Reconnexion complète avec un participant : on jette la connexion et on en refait une neuve des deux côtés.
  // Chaque reconnexion porte un numéro (génération) : les vieux messages de la connexion précédente sont ignorés.
  function reset(rid, gen) {
    const p = peers.get(rid), meta = p ? { name: p.name, role: p.role } : {}, seen = p?.seen;
    drop(rid);
    const n = peer(rid, { ...meta, gen });
    if (n && seen) n.seen = seen;           // une reconnexion n'est pas un signe de vie de l'autre
    return n;
  }

  async function handleOne(m) {
    await ready;
    if (closed || !m || m.from === id || (m.to && m.to !== id)) return;
    if (m.t === 'join') {
      const known = peers.has(m.from);
      const p = peer(m.from, { name: m.name, role: m.role });
      if (!p) return;
      if (!known) send({ to: m.from, t: 'join', name: me.name, role: me.role });
      if (!known && cam) send({ to: m.from, t: 'cam', on: true });
      return;
    }
    if (m.t === 'leave') return drop(m.from);
    if (m.t === 'reset') { const o = peers.get(m.from); if (!o || (m.g || 0) > o.gen) reset(m.from, m.g || 0); return; }
    // Réparation demandée par un participant : on ne relance que la connexion avec lui (pas tout le groupe).
    if (m.t === 'repair') { const r = peers.get(m.from); resumeAll(); if (r) { attachMic(r); if (r.pc.connectionState !== 'connected' || m.hard) try { r.pc.restartIce(); } catch (e) { /* */ } } return; }
    if (m.t === 'cam') { const p2 = peers.get(m.from); if (p2) { p2.camOn = !!m.on; ui.video?.(m.from, m.on ? p2.vstream || null : null); } return; }
    let p = peer(m.from, peers.has(m.from) ? {} : { gen: m.g || 0 }); if (!p) return;
    const g = m.g || 0;
    if (g < p.gen) return;                                   // message d'une ancienne connexion
    if (g > p.gen) { p = reset(m.from, g); if (!p) return; } // l'autre s'est reconnecté sans qu'on le sache
    try {
      if (m.t === 'sdp') {
        // Offres et réponses numérotées : une ancienne arrivée en retard ne remplace pas une plus récente.
        if (m.sq) { if (m.sq <= (p.lastSq || 0)) return; p.lastSq = m.sq; }
        const d = m.d, collision = d.type === 'offer' && (p.making || p.pc.signalingState !== 'stable');
        p.ignore = !p.polite && collision;
        if (p.ignore) return;
        if (d.type === 'answer' && p.pc.signalingState !== 'have-local-offer') return;   // réponse en retard : ignorée
        await p.pc.setRemoteDescription(d);
        for (const c of p.pending.splice(0)) { try { await p.pc.addIceCandidate(c); p.dbg.added++; } catch (e) { p.dbg.err++; p.dbg.last = String(e.message || e).slice(0, 80); } }
        if (d.type === 'offer') { attachMic(p); if (cam) attachCam(p); await p.pc.setLocalDescription(); send({ to: m.from, t: 'sdp', g: p.gen, d: { type: p.pc.localDescription.type, sdp: p.pc.localDescription.sdp } }); }
      } else if (m.t === 'ice') {
        for (const c of m.cs || (m.c ? [m.c] : [])) {
          p.dbg.recv++;
          if (!p.pc.remoteDescription) { p.pending.push(c); p.dbg.pendIn++; continue; }             // l'offre n'est pas encore là : on garde
          try { await p.pc.addIceCandidate(c); p.dbg.added++; } catch (e) { p.dbg.err++; p.dbg.last = String(e.message || e).slice(0, 80); if (!p.ignore) console.warn(e); }
        }
      }
    } catch (e) { console.warn('Appel :', e); }
  }
  // Les messages sont traités un par un, dans l'ordre d'arrivée (offre avant candidats, etc.).
  let chain = Promise.resolve();
  const handle = m => { if (m?.from && peers.has(m.from)) peers.get(m.from).seen = Date.now(); chain = chain.then(() => handleOne(m)).catch(e => console.warn(e)); return chain; };

  // « Je n'entends pas » : on relance le son chez soi, on renégocie et on demande aux autres d'en faire autant.
  function repair() {
    resumeAll();
    for (const p of peers.values()) {
      attachMic(p);
      try { p.pc.restartIce(); } catch (e) { /* */ }
    }
    send({ t: 'repair', hard: true });
  }
  const join = () => send({ t: 'join', name: me.name, role: me.role });
  // On s'annonce une fois prêt à recevoir les réponses (canal personnel abonné, relais connus, micro ouvert).
  (async () => { await ready; await listening; await startMic(); join(); })();

  // Présence : on se signale régulièrement (vite tant que quelqu'un manque, plus lentement ensuite).
  let lastJoin = Date.now();
  // Surveillance toutes les 2 s : son relancé, connexions bloquées réparées, participants disparus retirés.
  const watch = setInterval(() => {
    if (closed) return;
    const now = Date.now();
    const allOk = peers.size > 0 && [...peers.values()].every(p => p.state === 'ok');
    if (now - lastJoin > (allOk ? 15000 : 5000)) { lastJoin = now; join(); }
    for (const p of [...peers.values()]) {
      resume(p);
      if (stream) attachMic(p);
      // Plus aucun signe de vie depuis 30 s et pas connecté : parti sans prévenir.
      if (p.state !== 'ok' && now - p.seen > 30000) { drop(p.id); continue; }
      if (p.state !== 'ok') {
        const bad = now - (p.badSince || p.since);
        // Coupure courte (Wi-Fi ↔ 4G) : relance du chemin réseau après 3 s.
        if (p.state === 'coupe' && bad > 3000 && p.fixes === 0) { p.fixes = 1; try { p.pc.restartIce(); } catch (e) { /* */ } }
        // Messages perdus en route : on renvoie l'offre restée sans réponse, et toutes nos adresses réseau.
        if (p.pc.signalingState === 'have-local-offer' && now - p.offerAt > 3000 && now - p.resentAt > 3000) {
          p.resentAt = now; send({ to: p.id, t: 'sdp', g: p.gen, d: { type: 'offer', sdp: p.pc.localDescription.sdp } });
        } else if (p.pc.remoteDescription && p.mine.length && now - p.resentAt > 4000 && bad > 3000) {
          p.resentAt = now; send({ to: p.id, t: 'ice', g: p.gen, cs: p.mine });
          if (p.pc.localDescription?.type === 'answer') send({ to: p.id, t: 'sdp', g: p.gen, d: { type: 'answer', sdp: p.pc.localDescription.sdp } });
        }
        // Le côté qui attend l'offre ne l'a pas reçue au bout de 5 s : il relance l'invitation (puis toutes les 10 s).
        if (p.polite && !p.pc.remoteDescription && bad > 5000 && now - (p.askedAt || 0) > 10000) { const g2 = p.gen + 1, f = p.fixes + 1; send({ to: p.id, t: 'reset', g: g2 }); const n = reset(p.id, g2); if (n) { n.askedAt = now; n.fixes = f; } continue; }
        // Toujours pas connecté après 12 s : reconnexion complète (lancée par un seul des deux côtés).
        else if (bad > 10000 + Math.min(p.fixes, 3) * 5000 && now - (p.resetAt || 0) > 10000) {
          p.fixes++;
          if (!p.polite) { const f = p.fixes, g2 = p.gen + 1; send({ to: p.id, t: 'reset', g: g2 }); const n = reset(p.id, g2); if (n) { n.fixes = f; n.resetAt = now; } }
        }
      }
      // Son « connecté » mais muet depuis 8 s : on renégocie.
      const tr = p.audio.srcObject?.getAudioTracks?.()[0];
      if (p.state === 'ok' && tr && tr.muted) { p.silent = (p.silent || 0) + 2; if (p.silent >= 10) { p.silent = 0; if (!p.polite) try { p.pc.restartIce(); } catch (e) { /* */ } } }
      else p.silent = 0;
    }
  }, 2000);
  // Le premier toucher sur la page débloque le son (règle des navigateurs mobiles).
  const unlock = () => resumeAll();
  // Réseau qui revient ou qui change (Wi-Fi ↔ 4G) : on relance tout de suite.
  const netBack = () => { if (closed) return; join(); for (const p of peers.values()) if (p.state !== 'ok') { try { p.pc.restartIce(); } catch (e) { /* */ } } };
  // Page fermée ou rechargée : on prévient les autres pour qu'ils libèrent la place aussitôt.
  const bye = () => send({ t: 'leave' });
  document.addEventListener('pointerdown', unlock, { passive: true });
  document.addEventListener('visibilitychange', unlock);
  window.addEventListener('online', netBack);
  navigator.connection?.addEventListener?.('change', netBack);
  window.addEventListener('pagehide', bye);

  return {
    handle,
    join,
    startMic,
    setMuted(v) { muted = v; stream?.getAudioTracks().forEach(t => { t.enabled = !v; }); emit(); },
    get muted() { return muted; },
    repair,
    resumeAll,
    startCam,
    stopCam,
    /** Le canal en direct revient après une coupure : on se réannonce et on répare les connexions abîmées. */
    reconnected() { join(); netBack(); },
    get cam() { return !!cam; },
    /** Détail technique de chaque connexion (diagnostic). */
    async debugSdp(rid) { const p = peers.get(rid); if (!p) return null; const st = await p.pc.getStats(); let lc = 0; st.forEach(r => { if (r.type === 'local-candidate') lc++; }); return { lc, sdpCand: (p.pc.localDescription?.sdp.match(/a=candidate/g) || []).length, trs: p.pc.getTransceivers().map(t => t.mid + ':' + t.direction + ':' + (t.currentDirection || '-')), sdp: p.pc.localDescription?.sdp.slice(0, 400) }; },
    debug() { return [...peers.values()].map(p => ({ id: p.id, me: id, polite: p.polite, gen: p.gen, sig: p.pc.signalingState, ice: p.pc.iceConnectionState, gat: p.pc.iceGatheringState, conn: p.pc.connectionState, rd: !!p.pc.remoteDescription, ld: p.pc.localDescription?.type, pend: p.pending.length, making: p.making, ignore: p.ignore, fixes: p.fixes, ...p.dbg })); },
    /** État détaillé (pour les tests et l'aide) : connexion, octets reçus/envoyés, passage par un relais. */
    async stats() {
      const out = [];
      for (const p of peers.values()) {
        let inB = 0, outB = 0, relay = false;
        try {
          const st = await p.pc.getStats();
          const pairs = {}; st.forEach(r => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pairs.sel = r; });
          st.forEach(r => {
            if (r.type === 'inbound-rtp' && r.kind === 'audio') inB += r.bytesReceived || 0;
            if (r.type === 'outbound-rtp' && r.kind === 'audio') outB += r.bytesSent || 0;
            if (r.type === 'inbound-rtp' && r.kind === 'video') p.vin = r.bytesReceived || 0;
            if (r.type === 'outbound-rtp' && r.kind === 'video') p.vbr = r.targetBitrate || p.vbr;
            if (pairs.sel && r.type === 'local-candidate' && r.id === pairs.sel.localCandidateId) relay = r.candidateType === 'relay';
          });
        } catch (e) { /* */ }
        out.push({ id: p.id, name: p.name, state: p.state, inB, outB, relay, vin: p.vin || 0, vbr: p.vbr || 0 });
      }
      return out;
    },
    close() {
      if (closed) return;
      send({ t: 'leave' }); closed = true; clearInterval(watch);
      document.removeEventListener('pointerdown', unlock); document.removeEventListener('visibilitychange', unlock);
      window.removeEventListener('online', netBack); navigator.connection?.removeEventListener?.('change', netBack);
      window.removeEventListener('pagehide', bye);
      for (const rid of [...peers.keys()]) drop(rid);
      stream?.getTracks().forEach(t => t.stop()); stream = null;
      cam?.getTracks().forEach(t => t.stop()); cam = null;
      try { actx?.close(); } catch (e) { /* */ }
    }
  };
}
