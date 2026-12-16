// Fil « En direct » : les cours publics en cours, en plein écran, l'un sous l'autre (on glisse comme sur TikTok).
// Sur l'écran visible seulement : on entend la voix du professeur (jamais celle des élèves) et le verset
// qu'il montre s'allume en direct. L'aperçu dure une minute ; pour continuer, on rejoint la salle.
// Quand aucun cours n'est en direct, on montre les prochains directs.
import { $, esc, toast, avatar } from '../lib/dom.js';
import { fDay, fTime, guessTz, relative } from '../lib/time.js';
import { surah } from '../data/surahs.js';
import { getSurahText } from '../data/quran.js';
import { stage, sfuAvailable } from '../lib/stage.js';
import { isGroup, nextSessions, offerTitle } from '../lib/offers.js';

const PREVIEW_MS = 60000;   // durée de l'aperçu avant de proposer de rejoindre

export default async function feed(el, ctx) {
  const api = ctx.api, tz = ctx.me?.timezone || guessTz();
  el.innerHTML = '<div class="spinner" aria-label="Chargement"></div>';
  const [lives, teachers] = await Promise.all([api.liveNow().catch(() => []), api.teachers().catch(() => [])]);

  // Prochains directs (7 jours) : un par cours public.
  const soon = teachers.flatMap(t => (t.offers || []).filter(o => o.active !== false && isGroup(o))
      .map(o => ({ o, t, at: nextSessions(o, 7, 0)[0] })))
    .filter(x => x.at && !lives.some(l => l.offer_id === x.o.id)).sort((a, b) => a.at - b.at).slice(0, 8);
  const soonHTML = soon.length
    ? `<div class="fd-soon">${soon.map(({ o, t, at }) => `<a class="fd-next" href="#/cours/${o.id}">
        <span class="fd-when"><b>${esc(fTime(at, tz))}</b><small>${esc(fDay(at, tz))}</small></span>
        <span class="fd-who">${avatar(t.full_name, t.color, 36)}<span><b>${esc(offerTitle(o))}</b><small>${esc(t.full_name)} · ${esc((o.languages || []).slice(0, 2).join(', '))}</small></span></span>
        <span class="fd-go">Réserver</span></a>`).join('')}</div>`
    : '<p class="mut small">Aucun direct n\'est prévu cette semaine pour l\'instant.</p>';

  if (!lives.length) {
    el.innerHTML = `<div class="fd-empty">
      <div class="page-head"><div><h2><span class="fd-dot"></span> En direct</h2><p class="mut">Aucun cours public en direct pour le moment.</p></div></div>
      <div class="card"><h3>Prochains directs</h3>${soonHTML}</div>
      <p class="small mut" style="margin-top:12px">Un direct, c'est un cours gratuit et public : on écoute le professeur réciter, on suit le verset, et on peut lever la main pour réciter à son tour.</p></div>`;
    return;
  }

  document.body.classList.add('fd-on');
  document.body.style.setProperty('--hdr', (document.querySelector('.topbar')?.offsetHeight || 56) + 'px');
  el.innerHTML = `<div class="feed" id="feed">
    ${lives.map((l, i) => `<section class="fd-card" data-i="${i}" style="--tc:${esc(l.teacher_color || '#0e4d3c')}">
      <div class="fd-top">
        <span class="fd-live"><span class="fd-dot"></span> En direct</span>
        <span class="fd-n" data-n>${l.booked} inscrit${l.booked > 1 ? 's' : ''}</span>
      </div>
      <div class="fd-mid">
        <div class="fd-sur" data-sur>${esc(offerTitle(l))}</div>
        <div class="fd-verse" data-verse dir="rtl" lang="ar"><span class="fd-wait" dir="ltr">Le professeur ouvre le Coran…</span></div>
        <div class="fd-vn" data-vn></div>
      </div>
      <div class="fd-bot">
        <div class="fd-who">${avatar(l.teacher_name, l.teacher_color, 44)}<div><b>${esc(l.teacher_name)}</b><small>${esc((l.languages || []).join(', '))} · ${esc(relative(l.starts_at + l.duration_min * 6e4).replace(/^dans /, 'encore '))}</small></div></div>
        <div class="fd-acts">
          <button class="fd-snd" type="button" data-snd aria-label="Couper le son">🔊</button>
          <button class="btn acc fd-join" type="button" data-join="${i}">Rejoindre</button>
        </div>
      </div>
      <div class="fd-tap" data-tap hidden><button class="btn" type="button">▶ Écouter le direct</button></div>
      <div class="fd-end" data-end hidden><p><b>Vous aimez ce direct ?</b><br>Rejoignez la salle pour continuer à écouter et lever la main.</p><button class="btn acc" type="button" data-join="${i}">Rejoindre</button></div>
      ${i === 0 && lives.length > 1 ? '<div class="fd-hint" aria-hidden="true">Glissez vers le haut ↑</div>' : ''}
    </section>`).join('')}
    <section class="fd-card fd-last"><div class="fd-mid" style="text-align:left;width:100%;max-width:520px"><h3>Prochains directs</h3>${soonHTML}</div></section>
  </div>`;

  // ---- Un seul direct actif à la fois : celui qui est à l'écran ----
  const sfu = ctx.CONFIG.SUPABASE_URL ? { url: ctx.CONFIG.SUPABASE_URL + '/functions/v1/sfu', headers: { apikey: ctx.CONFIG.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + ctx.CONFIG.SUPABASE_ANON_KEY } } : null;
  const turn = ctx.CONFIG.SUPABASE_URL ? { url: ctx.CONFIG.SUPABASE_URL + '/functions/v1/turn', headers: sfu.headers } : null;
  const canAudio = await sfuAvailable(sfu);
  let cur = null, muted = false, gesture = false;
  const cardOf = i => el.querySelector(`.fd-card[data-i="${i}"]`);

  async function showVerse(card, st) {
    const box = $('[data-verse]', card), sur = $('[data-sur]', card), vn = $('[data-vn]', card);
    if (st.lesson || !st.surah) { box.innerHTML = '<span class="fd-wait" dir="ltr">Leçon en cours</span>'; vn.textContent = ''; return; }
    sur.textContent = `${surah(st.surah).name} · ${surah(st.surah).ar || ''}`;
    const ay = await getSurahText(st.surah).catch(() => null);
    const i = Math.max(0, st.cur || 0);
    if (ay?.[i]) { box.textContent = ay[i]; box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop'); }
    vn.textContent = ay ? `Verset ${i + 1} / ${ay.length}` : '';
  }

  function stop() {
    if (!cur) return;
    clearTimeout(cur.timer); try { cur.call?.close(); } catch (e) { /* */ } try { cur.chan?.close(); } catch (e) { /* */ }
    cur = null;
  }
  function start(i) {
    if (cur?.i === i) return;
    stop();
    const l = lives[i], card = cardOf(i); if (!l || !card) return;
    const me = { i, card };
    cur = me;
    me.chan = api.classChannel(l.room, msg => {
      if (cur !== me) return;
      if (msg.rtc) { me.call?.handle(msg.rtc); return; }
      if (msg.state) showVerse(card, msg.state);
    });
    me.chan.send({ hello: true });   // le professeur renvoie l'état de la page (sourate, verset)
    if (canAudio && $('[data-end]', card).hidden) {
      me.call = stage(me.chan, { name: 'aperçu' }, {
        toast() {}, update() {}, micError() {},
        needTap: () => { if (!gesture) $('[data-tap]', card).hidden = false; },
        stage: info => { if (info.n) $('[data-n]', card).textContent = `${info.n} dans la salle`; }
      }, { preview: true, sfu, turn });
      me.call.silence(muted);
      // Fin de l'aperçu : on raccroche tout (son ET connexion), pour ne pas occuper le serveur inutilement.
      me.timer = setTimeout(() => { if (cur !== me) return; $('[data-end]', card).hidden = false; stop(); }, PREVIEW_MS);
    }
  }
  const io = new IntersectionObserver(es => {
    for (const e of es) if (e.isIntersecting && e.intersectionRatio > 0.6 && e.target.dataset.i) start(+e.target.dataset.i);
  }, { threshold: [0.6] });
  el.querySelectorAll('.fd-card[data-i]').forEach(c => io.observe(c));

  // ---- Gestes ----
  el.addEventListener('click', async e => {
    const tap = e.target.closest('[data-tap]');
    if (tap) { gesture = true; tap.hidden = true; cur?.call?.silence(muted); return; }
    const snd = e.target.closest('[data-snd]');
    if (snd) { gesture = true; muted = !muted; el.querySelectorAll('[data-snd]').forEach(b => { b.textContent = muted ? '🔇' : '🔊'; b.setAttribute('aria-label', muted ? 'Remettre le son' : 'Couper le son'); }); cur?.call?.silence(muted); return; }
    const j = e.target.closest('[data-join]');
    if (j) {
      const l = lives[+j.dataset.join];
      if (!ctx.me) { sessionStorage.setItem('daara.after', '#/direct'); toast('Créez votre compte gratuit pour rejoindre la salle.'); return ctx.go('inscription'); }
      j.disabled = true;
      try {
        const kids = await ctx.children(); const child = kids[0];
        if (!child) throw new Error('Votre profil d\'élève est introuvable. Rechargez la page.');
        // Déjà inscrit à cette séance ? On entre directement ; sinon on prend une place.
        const mine = () => api.bookings().then(list => list.find(b => b.offer_id === l.offer_id && Math.abs(b.starts_at - l.starts_at) < 6e4 && b.status !== 'cancelled'));
        let bk = await mine();
        if (!bk) {
          try { bk = await api.book({ offer_id: l.offer_id, child_id: child.id, starts_at: l.starts_at }); }
          catch (err) { bk = await mine(); if (!bk) throw err; }
        }
        stop(); location.hash = '#/classe/' + bk.id;
      } catch (err) { toast(err.message, 'bad'); j.disabled = false; }
    }
  });
  // Le premier toucher n'importe où débloque le son (exigence des navigateurs).
  el.addEventListener('pointerdown', () => { if (!gesture) { gesture = true; el.querySelectorAll('[data-tap]').forEach(t => t.hidden = true); cur?.call?.silence(muted); } }, { once: true });

  // Application en arrière-plan : on raccroche ; au retour, on reprend le direct affiché (si son aperçu n'est pas fini).
  let lastI = null;
  const onVis = () => {
    if (!location.hash.startsWith('#/direct')) return;
    if (document.hidden) { lastI = cur?.i ?? null; stop(); }
    else if (lastI != null && $('[data-end]', cardOf(lastI)).hidden) start(lastI);
  };
  document.addEventListener('visibilitychange', onVis);
  // En quittant la page : on coupe tout.
  const leave = () => { if (!location.hash.startsWith('#/direct')) { stop(); io.disconnect(); document.removeEventListener('visibilitychange', onVis); document.body.classList.remove('fd-on'); removeEventListener('hashchange', leave); } };
  addEventListener('hashchange', leave);
  addEventListener('pagehide', stop, { once: true });
}
