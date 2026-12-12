// Appel audio intégré à la classe (WebRTC, de navigateur à navigateur, sans vidéo).
// La signalisation passe par le canal en direct de la classe (le même que la synchronisation des écrans).
// Chaque participant se connecte directement aux autres (enseignant, élève, parent : petit groupe).
// Limite connue : sans serveur relais (TURN), certains réseaux d'entreprise ou de téléphone bloquent l'appel ;
// la visio Jitsi reste alors disponible en secours.

const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];

export function audioCall(chan, me, ui) {
  const id = Math.random().toString(36).slice(2, 10);
  const peers = new Map();                    // id distant -> { pc, audio, name, role, state, timer }
  let stream = null, muted = false, closed = false, actx = null;
  const send = m => chan.send({ rtc: { ...m, from: id } });
  const emit = () => ui.update({ peers: [...peers.values()].map(p => ({ id: p.id, name: p.name, role: p.role, state: p.state })), muted, mic: !!stream, micError: ui._micError || null });

  async function startMic() {
    if (stream) return stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      ui._micError = null;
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
    const track = stream.getAudioTracks()[0];
    const trs = p.pc.getTransceivers().filter(x => !x.stopped && (x.receiver.track?.kind === 'audio' || x.sender.track?.kind === 'audio'));
    if (!trs.length) { p.pc.addTrack(track, stream); return; }
    for (const tr of trs) {
      if (tr.sender.track !== track) { tr.sender.replaceTrack(track).catch(() => {}); try { tr.sender.setStreams?.(stream); } catch (e) { /* */ } }
      if (tr.direction !== 'sendrecv') tr.direction = 'sendrecv';           // relance la négociation si besoin
    }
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
      const loop = () => {
        if (closed) return;
        an.getByteTimeDomainData(buf);
        let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128));
        ui.level?.(who, who === 'me' && muted ? 0 : m / 128);
        requestAnimationFrame(loop);
      };
      loop();
    } catch (e) { /* pas d'indicateur de voix */ }
  }

  function peer(rid, info = {}) {
    let p = peers.get(rid);
    if (p) { Object.assign(p, info); return p; }
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const audio = new Audio(); audio.autoplay = true; audio.setAttribute('playsinline', '');
    p = { id: rid, pc, audio, name: info.name || 'Participant', role: info.role || '', state: 'connexion', polite: id > rid, making: false, ignore: false };
    peers.set(rid, p);
    if (stream) stream.getTracks().forEach(t => pc.addTrack(t, stream));
    else pc.addTransceiver('audio', { direction: 'sendrecv' });
    pc.ontrack = e => {
      const ms = e.streams[0] || new MediaStream([e.track]);
      if (audio.srcObject !== ms) { audio.srcObject = ms; meter(ms, rid); }
      audio.play().catch(() => ui.needTap?.(() => resumeAll()));
      e.track.onunmute = () => resume(p);
    };
    pc.onicecandidate = e => { if (e.candidate) send({ to: rid, t: 'ice', c: e.candidate.toJSON() }); };
    // négociation « polie » : évite les collisions quand les deux côtés proposent en même temps
    pc.onnegotiationneeded = async () => {
      try { p.making = true; await pc.setLocalDescription(); send({ to: rid, t: 'sdp', d: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } }); }
      catch (e) { console.warn(e); } finally { p.making = false; }
    };
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      p.state = s === 'connected' ? 'ok' : s === 'failed' ? 'echec' : s === 'disconnected' ? 'coupe' : 'connexion';
      if (s === 'failed') { try { pc.restartIce(); } catch (e) { /* */ } }
      clearTimeout(p.timer);
      if (s === 'disconnected' || s === 'failed') p.timer = setTimeout(() => { if (['disconnected', 'failed'].includes(pc.connectionState)) drop(rid); }, 20000);
      emit();
    };
    emit();
    return p;
  }

  function drop(rid) {
    const p = peers.get(rid); if (!p) return;
    clearTimeout(p.timer); try { p.pc.close(); } catch (e) { /* */ } p.audio.srcObject = null;
    peers.delete(rid); ui.level?.(rid, 0); emit();
  }

  async function handle(m) {
    if (closed || !m || m.from === id || (m.to && m.to !== id)) return;
    if (m.t === 'join') {
      const known = peers.has(m.from);
      peer(m.from, { name: m.name, role: m.role });
      if (!known) send({ to: m.from, t: 'join', name: me.name, role: me.role });
      return;
    }
    if (m.t === 'leave') return drop(m.from);
    if (m.t === 'repair') { repair(true); return; }
    const p = peer(m.from);
    try {
      if (m.t === 'sdp') {
        const d = m.d, collision = d.type === 'offer' && (p.making || p.pc.signalingState !== 'stable');
        p.ignore = !p.polite && collision;
        if (p.ignore) return;
        await p.pc.setRemoteDescription(d);
        if (d.type === 'offer') { attachMic(p); await p.pc.setLocalDescription(); send({ to: m.from, t: 'sdp', d: { type: p.pc.localDescription.type, sdp: p.pc.localDescription.sdp } }); }
      } else if (m.t === 'ice') {
        try { await p.pc.addIceCandidate(m.c); } catch (e) { if (!p.ignore) console.warn(e); }
      }
    } catch (e) { console.warn('Appel :', e); }
  }

  // « Je n'entends pas » : on relance le son chez soi, on renégocie et on demande à l'autre d'en faire autant.
  function repair(fromRemote = false) {
    resumeAll();
    for (const p of peers.values()) {
      attachMic(p);
      try { p.pc.restartIce(); } catch (e) { /* */ }
    }
    if (!fromRemote) send({ t: 'repair' });
  }
  const join = () => send({ t: 'join', name: me.name, role: me.role });
  (async () => { await startMic(); join(); })();
  const again = setInterval(() => { if (!closed && ![...peers.values()].some(p => p.state === 'ok')) join(); }, 6000);
  // Surveillance toutes les 3 s : son reçu en pause → relancé ; plus aucun son reçu depuis 8 s alors que
  // l'appel est « connecté » (piste muette côté réseau) → on renégocie automatiquement.
  const watch = setInterval(() => {
    if (closed) return;
    for (const p of peers.values()) {
      resume(p);
      if (stream) attachMic(p);
      const tr = p.audio.srcObject?.getAudioTracks?.()[0];
      if (p.state === 'ok' && tr && tr.muted) { p.silent = (p.silent || 0) + 3; if (p.silent >= 8) { p.silent = 0; try { p.pc.restartIce(); } catch (e) { /* */ } send({ to: p.id, t: 'repair' }); } }
      else p.silent = 0;
    }
  }, 3000);
  // Le premier toucher sur la page débloque le son (règle des navigateurs mobiles).
  const unlock = () => resumeAll();
  document.addEventListener('pointerdown', unlock, { passive: true });
  document.addEventListener('visibilitychange', unlock);

  return {
    handle,
    join,
    startMic,
    setMuted(v) { muted = v; stream?.getAudioTracks().forEach(t => { t.enabled = !v; }); emit(); },
    get muted() { return muted; },
    repair,
    resumeAll,
    close() {
      closed = true; clearInterval(again); clearInterval(watch); send({ t: 'leave' });
      document.removeEventListener('pointerdown', unlock); document.removeEventListener('visibilitychange', unlock);
      for (const rid of [...peers.keys()]) drop(rid);
      stream?.getTracks().forEach(t => t.stop()); stream = null;
      try { actx?.close(); } catch (e) { /* */ }
    }
  };
}
