// Jeux de l'espace enfant : écoute et répète, remettre dans l'ordre, verset suivant, s'enregistrer.
import { $, esc, toast, confetti } from '../lib/dom.js';
import { surah, KIDS_PATH } from '../data/surahs.js';
import { getSurahText, audioUrl, RECITERS, arabicDigits, OFFLINE_SURAHS } from '../data/quran.js';
import { GAMES, setQuest } from './kids.js';

const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [b[i], b[j]] = [b[j], b[i]]; } return b; };

export default async function games(el, ctx, params) {
  const api = ctx.api;
  const kids = await ctx.children();
  const kid = kids.find(k => k.id === ctx.state.childId) || kids[0];
  const game = GAMES.find(g => g.id === params[0]) || GAMES[0];
  let n = +params[1] || 1;
  const memo = await api.memorization(kid.id);
  const choices = [...new Set([n, ...KIDS_PATH.filter(x => memo[x]), ...OFFLINE_SURAHS])];
  let ayahs;
  try { ayahs = await getSurahText(n); }
  catch (e) { n = OFFLINE_SURAHS.includes(n) ? n : 112; ayahs = await getSurahText(n); toast('Hors connexion : on joue avec ' + surah(n).name + '.'); }

  el.className = ctx.me.role === 'student' ? 'wrap' : 'wrap kids-mode';
  el.innerHTML = `<div class="play">
    <div class="row between" style="margin-bottom:14px"><a class="btn ghost sm" href="#/${ctx.me.role === 'student' ? 'eleve' : 'enfant'}">← Mon espace</a>
      <select id="pick" style="width:auto" aria-label="Sourate">${choices.map(x => `<option value="${x}" ${x === n ? 'selected' : ''}>${esc(surah(x).name)}</option>`).join('')}</select></div>
    <div class="card" style="background:${game.color};color:#fff;border:0"><h2 style="margin:0">${esc(game.title)}</h2><p style="margin:4px 0 0;opacity:.9">${esc(game.desc)}</p></div>
    <div class="card" id="g" style="margin-top:14px"></div></div>`;
  $('#pick', el).onchange = e => ctx.go(`jeu/${game.id}/${e.target.value}`);
  const g = $('#g', el);

  const win = async (stars, quest, extra = {}) => {
    confetti();
    const r = await api.bump(kid.id, { stars, ...extra });
    setQuest(kid.id, quest);
    toast(ctx.me.role === 'student' ? 'Exercice réussi. Bravo !' : `+${stars} étoiles ! Tu en as ${r.stars}.`, 'good');
  };

  // ---------- Écoute et répète ----------
  if (game.id === 'ecoute') {
    let i = 0, rep = 0, reps = 3, on = false;
    const reciter = localStorage.getItem('daara.reciter') || RECITERS[0].id;
    const audio = new Audio();
    const draw = () => {
      g.innerHTML = `<div class="ar" style="font-size:clamp(28px,5vw,44px);line-height:2;text-align:center;min-height:120px">${ayahs[i]} <span class="num">﴿${arabicDigits(i + 1)}﴾</span></div>
        <button class="listen-big ${on ? 'on' : ''}" id="pl" aria-label="${on ? 'Pause' : 'Écouter'}">${on ? '<svg width="44" height="44" viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/></svg>' : '<svg width="48" height="48" viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg>'}</button>
        <div class="counter">${Array.from({ length: reps }, (_, k) => `<i class="${k < rep ? 'on' : ''}"></i>`).join('')}</div>
        <p class="mut" style="text-align:center">Verset ${i + 1} sur ${ayahs.length} · écoute puis répète à voix haute</p>
        <div class="bar g"><i style="width:${i / ayahs.length * 100}%"></i></div>
        <div class="row between" style="margin-top:14px"><button class="btn ghost" id="pv" ${i ? '' : 'disabled'}>Verset précédent</button>
          <select id="rp" style="width:auto">${[1, 3, 5, 7].map(x => `<option value="${x}" ${x === reps ? 'selected' : ''}>${x} répétitions</option>`).join('')}</select>
          <button class="btn ghost" id="nx">Verset suivant</button></div>`;
      $('#pl', g).onclick = () => { on = !on; if (on) play(); else audio.pause(); draw(); };
      $('#pv', g).onclick = () => { i = Math.max(0, i - 1); rep = 0; on && play(); draw(); };
      $('#nx', g).onclick = () => next();
      $('#rp', g).onchange = e => { reps = +e.target.value; rep = 0; draw(); };
    };
    const play = () => { audio.src = audioUrl(reciter, n, i + 1); audio.play().catch(() => { on = false; draw(); toast('Audio indisponible, vérifie la connexion.', 'bad'); }); };
    const next = async () => {
      rep = 0;
      if (i >= ayahs.length - 1) { on = false; audio.pause(); draw(); g.insertAdjacentHTML('afterbegin', `<p class="notice" style="text-align:center">Tu as écouté toute la sourate ${esc(surah(n).name)} !</p>`); await win(5, 'ecoute', { listened: ayahs.length }); return; }
      i++; draw(); if (on) play();
    };
    audio.addEventListener('ended', () => { rep++; if (rep >= reps) next(); else { draw(); setTimeout(play, 500); } });
    draw();
    return () => audio.pause();
  }

  // ---------- Remets dans l'ordre ----------
  if (game.id === 'ordre') {
    const start = ayahs.length > 6 ? Math.random() * (ayahs.length - 5) | 0 : 0;
    const part = ayahs.slice(start, start + 6).map((t, k) => ({ t, k }));
    let placed = 0, errors = 0;
    const pool = shuffle(part);
    const draw = () => {
      g.innerHTML = `<p class="mut">Versets ${start + 1} à ${start + part.length}. Touche le premier, puis le suivant…</p>
        <div class="slots-target">${part.slice(0, placed).map(p => `<div class="piece right">${p.t} <span class="num">﴿${arabicDigits(start + p.k + 1)}﴾</span></div>`).join('') || '<span class="mut" style="text-align:center;padding:16px">Les versets bien placés arrivent ici</span>'}</div>
        <div class="pieces">${pool.filter(p => p.k >= placed).map(p => `<button class="piece" data-k="${p.k}">${p.t}</button>`).join('')}</div>`;
    };
    draw();
    g.addEventListener('click', async e => {
      const b = e.target.closest('.piece[data-k]'); if (!b) return;
      if (+b.dataset.k === placed) { placed++; draw(); if (placed === part.length) { g.insertAdjacentHTML('beforeend', `<div class="notice" style="margin-top:14px;text-align:center"><b>Bravo !</b> ${errors ? errors + ' erreur(s)' : 'Sans aucune erreur'}. <button class="btn sm" id="again">Rejouer</button></div>`); $('#again', g).onclick = () => ctx.go(`jeu/ordre/${n}`); await win(errors ? 6 : 10, 'jeu', { games_won: 1 }); } }
      else { errors++; b.classList.remove('wrong'); void b.offsetWidth; b.classList.add('wrong'); }
    });
    return;
  }

  // ---------- Le verset suivant ----------
  if (game.id === 'suivant') {
    if (ayahs.length < 3) { g.innerHTML = '<p>Choisis une sourate plus longue pour ce jeu.</p>'; return; }
    let round = 0, score = 0;
    const ask = () => {
      if (round === 5) { g.innerHTML = `<div style="text-align:center"><div class="ar" style="font-size:60px">${arabicDigits(score)}/٥</div><h3>${score >= 4 ? 'Excellent !' : score >= 2 ? 'Bien joué !' : 'Continue à t\'entraîner !'}</h3><button class="btn" id="again">Rejouer</button></div>`; $('#again', g).onclick = () => { round = 0; score = 0; ask(); }; if (score >= 3) win(score * 2, 'suivant', { games_won: 1 }); return; }
      const k = Math.random() * (ayahs.length - 1) | 0;
      const wrong = shuffle(ayahs.map((_, j) => j).filter(j => j !== k + 1 && j !== k)).slice(0, 2);
      const opts = shuffle([k + 1, ...wrong]);
      g.innerHTML = `<div class="row between small mut"><span>Question ${round + 1} sur 5</span><span>★ ${score}</span></div>
        <div class="ar" style="font-size:clamp(26px,4vw,36px);line-height:2;background:var(--sand);border-radius:16px;padding:14px 18px;margin:12px 0">${ayahs[k]} <span class="num">﴿${arabicDigits(k + 1)}﴾</span></div>
        <p><b>Quel verset vient juste après ?</b></p><div class="pieces">${opts.map(o => `<button class="piece" data-o="${o}">${ayahs[o]}</button>`).join('')}</div>`;
      g.querySelectorAll('[data-o]').forEach(b => (b.onclick = () => {
        const good = +b.dataset.o === k + 1;
        b.classList.add(good ? 'right' : 'wrong');
        if (!good) g.querySelector(`[data-o="${k + 1}"]`).classList.add('right'); else score++;
        g.querySelectorAll('[data-o]').forEach(x => (x.disabled = true));
        round++; setTimeout(ask, good ? 900 : 1800);
      }));
    };
    ask();
    return;
  }

  // ---------- Enregistre-toi ----------
  if (game.id === 'enregistre') {
    let rec = null, chunks = [], stream = null, blob = null, t0 = 0, tm = null;
    const canRec = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
    g.innerHTML = `<div class="ar" style="font-size:clamp(24px,3.6vw,32px);line-height:2;max-height:260px;overflow:auto;background:var(--sand);border-radius:16px;padding:14px 18px">${ayahs.map((a, k) => `${a} <span class="num">﴿${arabicDigits(k + 1)}﴾</span>`).join(' ')}</div>
      <div style="text-align:center;margin-top:16px">
        ${canRec ? '<button class="recbtn" id="rb">Enregistrer</button><div class="timer" id="rt" style="margin-top:8px">00:00</div>' : '<p class="mut">L\'enregistrement direct n\'est pas disponible sur cet appareil. Choisis un fichier audio :</p>'}
        <p class="small mut">Ou choisis un fichier audio déjà enregistré :</p><input type="file" id="rf" accept="audio/*" style="max-width:320px;margin:0 auto">
        <div id="out" style="margin-top:14px"></div></div>`;
    const ready = b => {
      blob = b;
      $('#out', g).innerHTML = `<audio controls src="${URL.createObjectURL(b)}" style="width:100%"></audio><button class="btn block" id="send" style="margin-top:10px">Envoyer à mon enseignant</button>`;
      $('#send', g).onclick = async () => {
        $('#send', g).disabled = true;
        try { await api.addRecitation(kid.id, n, blob); await win(8, 'enregistre'); $('#out', g).innerHTML = '<p class="notice">Envoyé ! Ton enseignant va écouter et te répondre.</p>'; }
        catch (e) { toast(e.message, 'bad'); $('#send', g).disabled = false; }
      };
    };
    $('#rf', g).onchange = e => e.target.files[0] && ready(e.target.files[0]);
    if (canRec) $('#rb', g).onclick = async () => {
      if (rec) { rec.stop(); return; }
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      catch (e) { return toast('Autorise le micro pour t\'enregistrer.', 'bad'); }
      chunks = []; rec = new MediaRecorder(stream);
      rec.ondataavailable = e => chunks.push(e.data);
      rec.onstop = () => { stream.getTracks().forEach(t => t.stop()); clearInterval(tm); $('#rb', g).classList.remove('on'); $('#rb', g).textContent = 'Recommencer'; ready(new Blob(chunks, { type: rec.mimeType || 'audio/webm' })); rec = null; };
      rec.start(); t0 = Date.now(); $('#rb', g).classList.add('on'); $('#rb', g).textContent = 'Arrêter';
      tm = setInterval(() => { const s = (Date.now() - t0) / 1000 | 0; $('#rt', g).textContent = `${String(s / 60 | 0).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; if (s >= 600) rec?.stop(); }, 500);
    };
    return () => { try { rec?.stop(); } catch (e) { /* */ } stream?.getTracks().forEach(t => t.stop()); clearInterval(tm); };
  }
}
