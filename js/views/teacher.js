// Tableau de bord des enseignants (dans leur fuseau horaire, Dakar par défaut ; revenus en FCFA).
import { LOCALE } from '../lib/i18n.js';
import { $, esc, toast, modal, avatar, empty, confirmBox } from '../lib/dom.js';
import { fDay, fTime, fLong, relative, DAKAR, DAY, tzName } from '../lib/time.js';
import { surah } from '../data/surahs.js';
import { maybeTour } from '../lib/help.js';
import { PAID, eur, toFcfa, offerTitle, COMMISSION, nextSessions, isGroup, shareOffer } from '../lib/offers.js';
import { summarize, starsHTML, avg1, reviewItem, MIN_SHOWN, REPLY_MAX } from '../lib/reviews.js';

const METHODS = { wave: 'Wave', orange_money: 'Orange Money', free_money: 'Free Money', bank: 'Virement bancaire' };
const fcfa = n => Math.round(n).toLocaleString(LOCALE) + ' FCFA';

export default async function teacher(el, ctx) {
  const api = ctx.api, now = Date.now(), TZ = ctx.me.timezone || DAKAR;
  const [t, bookings, recs, payouts, offers] = await Promise.all([api.myTeacher(), api.bookings(), api.recitations(), api.payouts(), api.myOffers().catch(() => [])]);
  let reviews = t ? await api.teacherReviews(t.id).catch(() => []) : [];
  const mine = bookings.filter(b => b.teacher_id === ctx.me.id);
  const upcoming = mine.filter(b => b.status === 'booked' && b.starts_at + b.duration_min * 6e4 > now);
  const done = mine.filter(b => b.status === 'done');
  const lastPayout = payouts.filter(p => p.status !== 'rejected').map(p => p.created_at).sort((a, b) => b - a)[0] || 0;
  // Revenus : 90 % du prix de chaque cours payant donné (la plateforme garde 10 %), versés en FCFA.
  const unpaid = done.filter(b => b.starts_at > lastPayout && !b.is_free && b.payment_status === 'paid');
  const owedEur = unpaid.reduce((a, b) => a + (b.net_eur || 0), 0), owed = toFcfa(owedEur);
  const offered = new Set(done.filter(b => b.is_free).map(b => b.room)).size;
  const month = done.filter(b => new Date(b.starts_at).getMonth() === new Date().getMonth() && new Date(b.starts_at).getFullYear() === new Date().getFullYear());
  const toReview = recs.filter(r => r.status === 'pending');
  const students = [...new Map(mine.filter(b => b.status !== 'cancelled').map(b => [b.child_id, b])).values()];
  const todayKey = fDay(now, TZ);
  // Une séance de groupe = plusieurs réservations dans la même salle : on l'affiche une seule fois.
  const sessions = [...upcoming.reduce((m, b) => { const k = b.is_group ? b.room : b.id; const x = m.get(k); if (x) x.people.push(b); else m.set(k, { ...b, people: [b] }); return m; }, new Map()).values()];
  // Séances de groupe déjà planifiées mais encore sans inscrit : elles apparaissent aussi dans le planning.
  const have = new Set(sessions.map(b => b.offer_id + '|' + b.starts_at));
  if (t?.verified) for (const o of offers.filter(o => o.active && isGroup(o)))
    for (const at of nextSessions(o, 14, 0)) if (!have.has(o.id + '|' + at)) sessions.push({ pending: true, offer: o, offer_id: o.id, starts_at: at, duration_min: o.duration_min, people: [] });
  sessions.sort((a, b) => a.starts_at - b.starts_at);
  const groups = {};
  sessions.forEach(b => { const k = fDay(b.starts_at, TZ); (groups[k] = groups[k] || []).push(b); });

  const volunteerCard = n => `<div class="card">
        <h3>Merci pour votre engagement</h3>
        <div class="money">${n}</div>
        <div class="small mut">séance${n > 1 ? 's' : ''} offerte${n > 1 ? 's' : ''} bénévolement aux familles. Qu'Allah vous récompense.</div>
      </div>`;
  const paidCard = () => `<div class="card">
        <h3>Revenus</h3>
        <div class="money">${fcfa(owed)}</div>
        <div class="small mut">${unpaid.length} cours payant${unpaid.length > 1 ? 's' : ''} non encore versé${unpaid.length > 1 ? 's' : ''} · ${eur(owedEur)} après la commission de ${Math.round(COMMISSION * 100)} %</div>
        <div class="row" style="margin-top:12px">
          <select id="pm" style="flex:1">${Object.entries(METHODS).map(([k, l]) => `<option value="${k}" ${t?.payout_method === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <button class="btn acc" id="payout" ${unpaid.length ? '' : 'disabled'}>Demander le versement</button>
        </div>
        ${payouts.length ? `<table style="margin-top:14px" class="stack-t"><thead><tr><th>Date</th><th>Mode</th><th class="num">Montant</th><th>Statut</th></tr></thead><tbody>${payouts.slice(0, 5).map(p => `<tr><td data-l="Date">${esc(fDay(p.created_at, TZ))}</td><td data-l="Mode">${esc(METHODS[p.method] || p.method)}</td><td class="num" data-l="Montant">${fcfa(p.amount_fcfa)}</td><td data-l="Statut"><span class="chip ${p.status === 'paid' ? 'ok' : 'warn'}">${p.status === 'paid' ? 'Versé' : 'Demandé'}</span></td></tr>`).join('')}</tbody></table>` : ''}
      </div>
      ${offered ? `<p class="small mut" style="margin-top:8px">Et ${offered} séance${offered > 1 ? 's' : ''} offerte${offered > 1 ? 's' : ''} bénévolement.</p>` : ''}`;
  // Le prochain cours en premier : c'est l'action du jour.
  const rs = summarize(reviews);
  const shortF = n => n >= 1e6 ? (n / 1e6).toLocaleString(LOCALE, { maximumFractionDigits: 1 }) + ' M' : n >= 1e4 ? Math.round(n / 1e3).toLocaleString(LOCALE) + ' k' : Math.round(n).toLocaleString(LOCALE);
  const nextHTML = () => {
    const b = sessions[0]; if (!b) return '';
    const live = b.starts_at - now < 15 * 6e4;
    const who = b.is_group ? `${esc(b.offer ? offerTitle(b.offer) : 'Cours de groupe')} <span class="chip k-live">● ${b.people.length} inscrit${b.people.length > 1 ? 's' : ''}</span>` : `${esc(b.child_name)}${b.price_eur && !b.is_free ? ` <span class="chip k-paid">${eur(b.price_eur)}</span>` : ''}`;
    return `<div class="card nx-card ${live ? 'now' : ''}">
      <div class="nc-when"><span class="nc-day">${fDay(b.starts_at, TZ) === todayKey ? 'Aujourd\'hui' : esc(fDay(b.starts_at, TZ))}</span><b>${esc(fTime(b.starts_at, TZ))}</b></div>
      <div class="nc-what"><span class="eyebrow">${live ? '● C\'est l\'heure' : 'Prochain cours'} · ${esc(relative(b.starts_at))}</span><div class="nc-who">${b.is_group ? '<span class="grp-av">👥</span>' : avatar(b.child_name, b.child_color, 40)}<div><b>${who}</b><div class="small mut">${b.subject === 'akhdari' ? 'Al-Akhdari' : b.focus_surah ? esc(surah(b.focus_surah).name) : ''}${b.duration_min ? ' · ' + b.duration_min + ' min' : ''}</div></div></div></div>
      <a class="btn ${live ? 'acc' : ''} nc-go" href="#/classe/${b.id}">Entrer en classe</a></div>`;
  };
  const fresh = !mine.length && !reviews.length && !recs.length;
  if (fresh) {
    const steps = [
      [!!(t?.bio && t?.city), 'Présentez-vous', 'Ville, parcours, ijaza : c\'est ce que les élèves lisent avant de réserver.', '#/profil-enseignant', 'Compléter'],
      [offers.length > 0, 'Créez votre premier cours', PAID ? 'Gratuit ou payant, en tête-à-tête ou en direct, avec vos horaires.' : 'En tête-à-tête ou en direct, avec vos horaires.', '#/profil-enseignant', 'Créer un cours'],
      [!!t?.verified, 'Validation par l\'équipe', t?.verified ? 'Votre profil est visible des élèves.' : 'Un court entretien vidéo et la vérification de votre identité. Nous vous contactons.', '', '']
    ];
    const n = steps.filter(x => x[0]).length;
    el.innerHTML = `
    <div class="page-head"><div><h2>Salam, ${esc(ctx.me.full_name.split(' ').slice(-2).join(' '))}</h2><p class="mut">Bienvenue sur Alkabirou.</p></div></div>
    <div class="card setup">
      <span class="eyebrow">Pour recevoir vos premiers élèves · ${n}/3</span>
      <div class="bar g" style="margin:8px 0 14px"><i style="width:${Math.max(4, n / 3 * 100)}%"></i></div>
      <ol class="setup-steps">${steps.map(([ok, h, d, href, cta], i) => `<li class="${ok ? 'done' : ''}"><span class="ss-n">${ok ? '✓' : i + 1}</span><div><b>${h}</b><p class="small mut">${d}</p></div>${!ok && href ? `<a class="btn sm" href="${href}">${cta}</a>` : ''}</li>`).join('')}</ol>
      ${t?.verified && offers.length ? `<p class="small" style="margin:12px 0 0">Vos cours sont en ligne. Partagez-les : <a href="#/cours/${offers[0].id}">lien de votre cours</a>.</p>` : ''}
    </div>`;
    maybeTour('teacher');
    return;
  }
  el.innerHTML = `
  <div class="page-head"><div><h2>Salam, ${esc(ctx.me.full_name.split(' ').slice(-2).join(' '))}</h2><p class="mut">${esc(fLong(now, TZ))} · ${esc(tzName(TZ))} ${esc(fTime(now, TZ))}</p></div>
    <div class="row head-acts"><a class="btn ghost sm" href="#/profil-enseignant">Mes cours</a><a class="btn ghost sm" href="#/live">🎥 Live TikTok</a></div></div>
  ${t && !t.verified ? '<div class="notice" style="margin-bottom:16px"><b>Profil en cours de vérification.</b> Notre équipe va vous contacter pour l\'entretien. Vous serez visible des élèves dès la validation. Complétez votre profil en attendant.</div>' : ''}
  ${nextHTML()}
  <div class="kpis">
    <div class="kpi"><b>${sessions.length}</b><span>séances à venir</span></div>
    <div class="kpi"><b>${students.length}</b><span>élèves suivis</span></div>
    <div class="kpi"><b>${rs.n ? `${avg1(rs.avg)}<small>★</small>` : '—'}</b><span>${rs.n ? `note · ${rs.n} avis` : 'note (pas d\'avis)'}</span></div>
    <div class="kpi"><b>${unpaid.length || !offered ? shortF(owed) : offered}</b><span>${unpaid.length || !offered ? 'FCFA à verser' : 'séances offertes'}</span></div>
  </div>
  <div class="grid g2">
    <div class="card">
      <h3>Mon planning</h3>
      ${sessions.length ? Object.entries(groups).map(([d, list]) => `<div class="small mut" style="margin:12px 0 4px;font-weight:600">${d === todayKey ? 'Aujourd\'hui' : esc(d)}</div>
        <div class="sched list">${list.map(b => b.pending ? `<div><span class="h">${esc(fTime(b.starts_at, TZ))}</span>
          <div class="row"><span class="grp-av">👥</span><div><b>${esc(offerTitle(b.offer))}</b> <span class="chip">0 inscrit</span><div class="small mut">La salle s'ouvre ici dès la première inscription : partagez le lien de votre cours.</div></div>
          <button class="btn sm ghost" type="button" data-share="${b.offer.id}">Partager</button></div></div>` : `<div><span class="h">${esc(fTime(b.starts_at, TZ))}</span>
          <div class="row">${b.is_group ? `<span class="grp-av">👥</span><div><b>${esc(b.offer ? offerTitle(b.offer) : 'Cours de groupe')}</b> <span class="chip k-live">● ${b.people.length} inscrit${b.people.length > 1 ? 's' : ''}</span><div class="small mut">${b.people.map(p => esc(p.child_name)).join(', ')} · ${esc(relative(b.starts_at))}</div></div></div>` : `${avatar(b.child_name, b.child_color, 36)}<div><b>${esc(b.child_name)}</b>${b.is_free ? ' <span class="chip ok">Gratuit</span>' : b.price_eur ? ` <span class="chip k-paid">${eur(b.price_eur)}</span>` : ''}${b.child_is_adult ? ' <span class="chip line">Adulte</span>' : b.child_birth_year ? `<span class="small mut">, ${new Date().getFullYear() - b.child_birth_year} ans</span>` : ''}<div class="small mut">${b.subject === 'akhdari' ? 'Al-Akhdari · ' : b.focus_surah ? esc(surah(b.focus_surah).name) + ' · ' : ''}${esc(relative(b.starts_at))}</div></div></div>`}
          <a class="btn sm" href="#/classe/${b.id}">Entrer</a></div>`).join('')}</div>`).join('') : empty('Aucune séance prévue', t?.verified ? 'Créez un cours (gratuit ou payant) pour recevoir des réservations.' : 'Votre planning apparaîtra après la validation de votre profil.', '<a class="btn soft" href="#/profil-enseignant">Gérer mes cours</a>')}
    </div>
    <div class="stack">
      ${!PAID ? volunteerCard(offered) : !unpaid.length && !payouts.length && offered ? volunteerCard(offered) : paidCard()}
      <div class="card ${toReview.length ? 'hl' : ''}">
        <h3>Récitations à écouter${toReview.length ? ` <span class="chip warn">${toReview.length}</span>` : ''}</h3>
        <div class="list">${toReview.length ? toReview.map(r => `<div><div class="row between"><b>${esc(r.child_name)}</b><span class="small mut">${r.surah ? esc(surah(r.surah).name) + ' · ' : ''}${esc(fDay(r.created_at, TZ))}</span></div>
          <div class="row" style="margin-top:6px"><button class="btn soft sm" data-listen="${r.id}">Écouter</button><button class="btn sm" data-fb="${r.id}">Répondre</button></div><div data-audio="${r.id}"></div></div>`).join('') : '<p class="mut">Aucune récitation en attente.</p>'}</div>
      </div>
      <div class="card" id="myrev"></div>
      <div class="card">
        <h3>Mes élèves</h3>
        <div class="list">${students.length ? students.map(b => `<div class="row between"><div class="row">${avatar(b.child_name, b.child_color, 36)}<div><b>${esc(b.child_name)}</b><div class="small mut">${b.child_is_adult ? 'Élève adulte' : 'Famille ' + esc((b.parent_name || '').split(' ').slice(-1)[0])}${b.parent_tz ? ' · ' + esc(b.parent_tz.split('/')[1]?.replace('_', ' ')) : ''}</div></div></div><button class="btn ghost sm" data-prog="${b.child_id}">Progression</button></div>`).join('') : '<p class="mut">Pas encore d\'élève.</p>'}</div>
        ${ctx.CONFIG.KIDS ? `<p class="small mut" style="margin-top:10px">Pour la sécurité des enfants, les échanges passent par les comptes-rendus aux parents. Il n'y a pas de messagerie directe avec les enfants ; les élèves adultes reçoivent vos retours de la même façon.</p>` : ''}
      </div>
    </div>
  </div>`;

  // Mes avis : visibles par moi même sous 3 avis ; je peux répondre une fois publiquement à chacun.
  let allRev = false;
  const drawRev = () => {
    const sm = summarize(reviews);
    $('#myrev', el).innerHTML = `<div class="row between"><h3 style="margin:0">Mes avis</h3>${sm.n ? `<span>${starsHTML(sm.avg, 16)} <b>${avg1(sm.avg)}</b> <span class="small mut">· ${sm.n} avis</span></span>` : ''}</div>
      ${sm.n < MIN_SHOWN ? `<p class="small mut">Votre note sera visible par les élèves à partir de ${MIN_SHOWN} avis.</p>` : '<p class="small mut">Visible sur votre profil. Seuls vos élèves ayant suivi un cours peuvent donner un avis.</p>'}
      <div class="stack" style="gap:10px">${reviews.length ? reviews.slice(0, allRev ? 50 : 3).map(r => (r.hidden ? '<p class="small mut">Un avis a été masqué par l\'équipe.</p>' : reviewItem(r, { canReply: true }))).join('') : '<p class="small mut">Pas encore d\'avis. Ils arrivent après vos premiers cours.</p>'}</div>
      ${reviews.length > 3 && !allRev ? `<button class="btn ghost sm" type="button" data-allrev style="margin-top:10px">Voir tous les avis (${reviews.length})</button>` : ''}`;
  };
  drawRev();
  maybeTour('teacher');
  el.addEventListener('click', async e => {
    const sh = e.target.closest('[data-share]'); if (sh) return shareOffer(offers.find(o => o.id === sh.dataset.share), ctx.me.full_name, toast);
    if (e.target.closest('[data-allrev]')) { allRev = true; drawRev(); return; }
    const rp = e.target.closest('[data-reply]');
    if (rp) {
      const r = reviews.find(x => x.id === rp.dataset.reply);
      const txt = await modal({ title: r.reply ? 'Modifier ma réponse' : 'Répondre à cet avis',
        body: `<p class="small mut" style="margin-top:0">Votre réponse sera publique, sous l'avis de ${esc(r.author_name)}. Restez courtois, même si l'avis est sévère.</p><textarea id="rp-t" rows="4" maxlength="${REPLY_MAX}">${esc(r.reply || '')}</textarea>`,
        actions: [{ label: 'Annuler', value: null, ghost: true }, { label: 'Publier', value: o => o.querySelector('#rp-t').value.trim() }] });
      if (txt == null) return;
      try { await api.replyReview(r.id, txt); reviews = await api.teacherReviews(t.id); drawRev(); toast(txt ? 'Réponse publiée.' : 'Réponse retirée.', 'good'); } catch (x) { toast(x.message, 'bad'); }
      return;
    }
    if (e.target.closest('#payout')) {
      const method = $('#pm', el).value, amount = owed;
      if (!(await confirmBox('Demander le versement', `${fcfa(amount)} pour ${unpaid.length} séances, par ${METHODS[method]}${t?.payout_account ? ' au ' + t.payout_account : ''}.`, 'Confirmer'))) return;
      await api.requestPayout({ amount_fcfa: amount, sessions: unpaid.length, method });
      if (t && t.payout_method !== method) await api.updateMyTeacher({ payout_method: method });
      toast('Demande envoyée. Versement sous 48 h ouvrées.', 'good'); return ctx.go('enseignant');
    }
    const l = e.target.closest('[data-listen]');
    if (l) { const r = recs.find(x => x.id === l.dataset.listen), url = await api.recitationUrl(r); el.querySelector(`[data-audio="${r.id}"]`).innerHTML = url ? `<audio controls autoplay src="${esc(url)}" style="width:100%;margin-top:8px"></audio>` : '<p class="small mut">Fichier introuvable.</p>'; return; }
    const f = e.target.closest('[data-fb]');
    if (f) {
      const txt = await modal({ title: 'Répondre à la récitation', body: '<p class="small mut">Votre réponse est envoyée aux parents et visible par l\'enfant.</p><textarea id="fbt" rows="4" placeholder="Bravo ! Attention au madd du verset 3…"></textarea>', actions: [{ label: 'Annuler', value: null, ghost: true }, { label: 'Envoyer', validate: ov => ov.querySelector('#fbt').value.trim().length > 1, value: ov => ov.querySelector('#fbt').value.trim() }] });
      if (txt) { await api.reviewRecitation(f.dataset.fb, txt); toast('Réponse envoyée.', 'good'); ctx.go('enseignant'); }
      return;
    }
    const p = e.target.closest('[data-prog]'); if (p) { ctx.state.childId = p.dataset.prog; ctx.go('progression'); }
  });
}
