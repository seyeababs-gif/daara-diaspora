// Mode live (TikTok) : un tableau sur l'ordinateur, capturé par TikTok LIVE Studio,
// et une télécommande sur le téléphone de l'enseignant. Les deux se parlent par le canal de synchronisation
// déjà utilisé par la classe (salle « live-CODE »).
//   #/live                       → créer un live ou entrer un code
//   #/live/telecommande/CODE     → télécommande
import { $, esc, toast } from '../lib/dom.js';
import { SURAHS, surah } from '../data/surahs.js';
import { LREC } from './listen.js';

const newCode = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.random() * 31 | 0]).join('');
const clean = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
const base = () => location.href.split('#')[0];

export default async function live(el, ctx, params) {
  if (params[0] === 'telecommande' && clean(params[1])) return remote(el, ctx, clean(params[1]));
  let code = clean(localStorage.getItem('daara.live.code')) || newCode();
  const draw = () => {
    try { localStorage.setItem('daara.live.code', code); } catch (e) { /* */ }
    el.innerHTML = `
    <div class="page-head"><div><h2>Donner un cours en live sur TikTok</h2>
      <p class="mut">Le tableau Alkabirou s'affiche sur votre ordinateur et TikTok le diffuse. Vous le pilotez depuis votre téléphone : verset, mot surligné, récitation.</p></div></div>
    <div class="live-code card"><span class="small mut">Code de votre live</span><b>${esc(code)}</b><button class="btn ghost sm" id="new">Nouveau code</button></div>
    <div class="live-steps">
      <section class="card"><span class="live-n">1</span><h3>Sur l'ordinateur : le tableau</h3>
        <p class="mut">Ouvrez cette adresse dans le navigateur de l'ordinateur, puis cliquez une fois pour activer le son.</p>
        <code class="live-url">${esc(base())}#/ecoute/live/${esc(code)}</code>
        <div class="row" style="gap:8px;flex-wrap:wrap"><a class="btn" href="#/ecoute/live/${esc(code)}" target="_blank" rel="noopener">Ouvrir le tableau</a><button class="btn ghost" data-copy="${esc(base())}#/ecoute/live/${esc(code)}">Copier l'adresse</button></div></section>
      <section class="card"><span class="live-n">2</span><h3>Dans TikTok LIVE Studio</h3>
        <p class="mut">Ajoutez une source <b>Capture de fenêtre</b> sur le navigateur du tableau, en format portrait. Ajoutez votre caméra dans un coin si vous le souhaitez.</p>
        <p class="small mut">LIVE Studio fonctionne sur ordinateur Windows et n'est pas encore ouvert à tous les comptes. Vérifiez votre accès dans l'application TikTok.</p></section>
      <section class="card"><span class="live-n">3</span><h3>Sur votre téléphone : la télécommande</h3>
        <p class="mut">Ouvrez Alkabirou sur votre téléphone → <b>Live TikTok</b>, entrez le code <b>${esc(code)}</b>, ou ouvrez cette adresse :</p>
        <code class="live-url">${esc(base())}#/live/telecommande/${esc(code)}</code>
        <div class="row" style="gap:8px;flex-wrap:wrap"><a class="btn acc" href="#/live/telecommande/${esc(code)}">Ouvrir la télécommande ici</a><button class="btn ghost" data-copy="${esc(base())}#/live/telecommande/${esc(code)}">Copier l'adresse</button></div></section>
    </div>
    <div class="card" style="margin-top:14px"><h3>Vous avez déjà un code ?</h3>
      <form class="row" id="join" style="gap:8px"><input id="jc" placeholder="Code du live" autocomplete="off" style="max-width:200px;text-transform:uppercase"><button class="btn">Ouvrir la télécommande</button></form></div>`;
  };
  draw();
  el.addEventListener('click', async e => {
    if (e.target.closest('#new')) { code = newCode(); draw(); return; }
    const c = e.target.closest('[data-copy]');
    if (c) { try { await navigator.clipboard.writeText(c.dataset.copy); toast('Adresse copiée.', 'good'); } catch (x) { toast('Copiez l\'adresse affichée.'); } }
  });
  el.addEventListener('submit', e => { e.preventDefault(); const c = clean($('#jc', el).value); if (c) location.hash = `#/live/telecommande/${c}`; });
}

/* ---------- Télécommande ---------- */
function remote(el, ctx, code) {
  let st = null, seen = 0, word = -1;
  const send = m => chan.send(m);
  const chan = ctx.api.classChannel('live-' + code, m => { if (m.t === 'state') { st = m; seen = Date.now(); render(); } }, () => {});
  el.innerHTML = `<div class="rc">
    <div class="row between"><a class="btn ghost sm" href="#/live">← Live</a><span class="rc-st" id="rst">Recherche du tableau…</span></div>
    <h2 style="margin:8px 0 2px">Télécommande</h2><p class="small mut" style="margin:0 0 10px">Live <b>${esc(code)}</b> · ce que vous touchez ici s'affiche sur le tableau.</p>
    <div id="rbody"><div class="card"><p class="mut">Ouvrez le tableau sur l'ordinateur avec le code <b>${esc(code)}</b>, et cliquez dessus une fois pour activer le son. Cette page se met à jour toute seule.</p></div></div></div>`;
  const body = $('#rbody', el);
  const hello = setInterval(() => { if (Date.now() - seen > 6000) send({ t: 'hello' }); status(); }, 2000);
  send({ t: 'hello' });
  function status() {
    const on = st && Date.now() - seen < 9000;
    $('#rst', el).className = 'rc-st ' + (on ? 'on' : '');
    $('#rst', el).textContent = !on ? 'Tableau non connecté' : st.sound ? '● Tableau connecté' : '● Tableau connecté · son à activer (cliquez sur le tableau)';
  }
  function render() {
    status();
    if (!st?.ready) { body.innerHTML = '<div class="card"><p class="mut">Le tableau charge la sourate…</p></div>'; return; }
    const S = surah(st.n);
    body.innerHTML = `
      <div class="card rc-sec">
        <select id="rs" aria-label="Sourate">${SURAHS.map(x => `<option value="${x.num}" ${x.num === st.n ? 'selected' : ''}>${x.num}. ${esc(x.name)} · ${x.ar}</option>`).join('')}</select>
        <select id="rr" aria-label="Récitateur">${LREC.map(r => `<option value="${r.id}" ${r.id === st.rec ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}</select>
        <div class="row" style="gap:14px;flex-wrap:wrap"><label class="row" style="gap:6px"><input type="checkbox" id="rfr" ${st.fr ? 'checked' : ''} style="width:auto;min-height:0"> Traduction</label>
          <label class="row" style="gap:6px"><input type="checkbox" id="rtr" ${st.tr ? 'checked' : ''} style="width:auto;min-height:0"> Translittération</label></div>
      </div>
      <div class="card rc-sec">
        <div class="rc-verse"><button class="rc-arrow" data-v="${st.cur + 1}" ${st.cur >= st.ayahs ? 'disabled' : ''} aria-label="Verset suivant">‹</button>
          <div><span class="small mut">${esc(S.name)}</span><b>Verset ${st.cur || 1}</b><span class="small mut">sur ${st.ayahs}</span></div>
          <button class="rc-arrow" data-v="${Math.max(1, st.cur - 1)}" ${st.cur <= 1 ? 'disabled' : ''} aria-label="Verset précédent">›</button></div>
        <p class="small mut" style="margin:10px 0 6px">Touchez un mot pour le montrer sur le tableau :</p>
        <div class="rc-words">${st.words.map(([ar, tr], k) => `<button class="rc-w ${k === word ? 'on' : ''}" data-k="${k}"><span class="ar">${ar}</span><small>${esc(tr)}</small></button>`).join('')}</div>
        ${word >= 0 ? '<button class="btn ghost sm" data-k="-1" style="margin-top:8px">Effacer le surlignage</button>' : ''}
      </div>
      <div class="rc-play">
        ${st.playing ? '<button class="btn danger block rc-big" data-c="stop">■ Arrêter</button>'
          : `<button class="btn block rc-big" data-c="play">▶ Faire écouter le verset ${st.cur || 1}</button>
             <div class="row" style="gap:8px"><button class="btn acc" style="flex:1" data-c="rep3">🔁 Répéter ×3</button><button class="btn ghost" style="flex:1" data-c="range">▶ Jusqu'à la fin</button></div>`}
      </div>`;
  }
  el.addEventListener('click', e => {
    if (!st) return;
    const v = e.target.closest('[data-v]'); if (v && !v.disabled) { word = -1; return send({ t: 'verse', i: +v.dataset.v }); }
    const w = e.target.closest('[data-k]'); if (w) { word = +w.dataset.k === word ? -1 : +w.dataset.k; send({ t: 'word', k: word }); return render(); }
    const c = e.target.closest('[data-c]'); if (!c) return;
    word = -1;
    if (!st.sound) toast('Cliquez d\'abord une fois sur le tableau (ordinateur) pour activer le son.');
    const i = st.cur || 1;
    if (c.dataset.c === 'stop') send({ t: 'stop' });
    else if (c.dataset.c === 'play') send({ t: 'play', i, reps: 1 });
    else if (c.dataset.c === 'rep3') send({ t: 'play', i, reps: 3 });
    else if (c.dataset.c === 'range') send({ t: 'range', a: i, b: st.ayahs });
  });
  el.addEventListener('change', e => {
    if (e.target.id === 'rs' || e.target.id === 'rr') { word = -1; send({ t: 'load', n: +$('#rs', el).value, rec: $('#rr', el).value }); body.innerHTML = '<div class="card"><p class="mut">Le tableau charge la sourate…</p></div>'; st = { ...st, ready: false }; }
    if (e.target.id === 'rfr' || e.target.id === 'rtr') send({ t: 'opt', fr: $('#rfr', el).checked, tr: $('#rtr', el).checked });
  });
  return () => { clearInterval(hello); chan.close(); };
}
