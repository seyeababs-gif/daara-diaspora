// Catalogue des enseignants et de leurs cours (gratuits ou payants, en tête-à-tête ou en groupe), et réservation.
import { t as tt } from '../lib/i18n.js';
import { $, esc, toast, modal, avatar, empty, confetti } from '../lib/dom.js';
import { fDay, fTime, fLong, DAKAR, TIMEZONES, tzName } from '../lib/time.js';
import { SURAHS, KIDS_PATH } from '../data/surahs.js';
import { addChildDialog } from './parent.js';
import { ratingLine, reviewsDialog, reviewDialog } from '../lib/reviews.js';
import { livePill } from '../lib/livepill.js';
import { PAID, LEVELS, AUDIENCES, GENDERS, CANCEL_HOURS, COMMISSION, nextSessions, isGroup, seats, sessionPrice, split, eur, offerTitle, badges, shareOffer, kindClass, legendHTML } from '../lib/offers.js';

export const SPEC = { qaida: 'Qaïda (débutants)', lecture: 'Lecture', tajwid: 'Tajwid', hifz: 'Mémorisation (hifz)' };

export default async function teachers(el, ctx, params = [], name = '') {
  const api = ctx.api, me = ctx.me;
  const [list, bookings, taken, targets] = await Promise.all([api.teachers(), me ? api.bookings() : Promise.resolve([]), api.seatsTaken().catch(() => ({})),
    me && ['parent', 'student'].includes(me.role) ? api.reviewTargets().catch(() => []) : Promise.resolve([])]);
  const mineAt = new Set(bookings.filter(b => b.status !== 'cancelled').map(b => b.offer_id + '|' + b.starts_at));
  const offersOf = t => (t.offers || []).filter(o => o.active && o.slots?.length);
  const langs = [...new Set(list.flatMap(t => offersOf(t).flatMap(o => o.languages)))].sort();
  const KIDS = ctx.CONFIG.KIDS;
  const f = { level: '', price: '', format: '', lang: '', gender: '', aud: !KIDS || me?.role === 'student' ? 'adultes' : me?.role === 'parent' ? 'enfants' : '' };
  let tz = ctx.tz;
  // #/cours/<id> : la page d'un seul cours, celle qu'on ouvre depuis un lien partagé.
  const only = name === 'cours' && params[0] ? params[0] : null;
  const onlyT = only && list.find(t => (t.offers || []).some(o => o.id === only));
  const onlyO = onlyT && onlyT.offers.find(o => o.id === only);
  if (only) Object.assign(f, { aud: '' });

  const pill = only ? '' : await livePill(api, { always: true });
  el.innerHTML = only ? `<div class="page-head"><div><a class="small" href="#/enseignants">← Voir tous les cours</a><h2 style="margin-top:6px">${onlyO ? esc(offerTitle(onlyO)) : 'Cours introuvable'}</h2>
      <p class="mut">${onlyO ? (onlyO.active ? 'Touchez une date pour réserver. Les horaires sont à votre heure.' : 'Ce cours est en pause pour le moment.') : 'Ce lien ne correspond plus à un cours proposé. Il a peut-être été supprimé.'}</p></div>
      ${me ? '' : `<label class="small mut">Votre fuseau <select id="tz" style="width:auto;margin-left:6px">${TIMEZONES.map(([z, l]) => `<option value="${z}" ${z === tz ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`}</div>
    ${legendHTML()}<div class="grid g2" id="list"></div>` : `${pill ? `<div style="margin:0 0 10px">${pill}</div>` : ''}<div class="page-head"><div><h2>Apprendre avec un enseignant</h2><p class="mut">Chaque enseignant propose ses cours, tous gratuits : en tête-à-tête ou en direct. Choisissez un cours, touchez une date, confirmez. Les horaires sont à votre heure.</p></div>
    ${me ? '' : `<label class="small mut">Votre fuseau <select id="tz" style="width:auto;margin-left:6px">${TIMEZONES.map(([z, l]) => `<option value="${z}" ${z === tz ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`}</div>
    <div class="filters">
      <select id="f-level" aria-label="Ce que vous voulez apprendre"><option value="">Matière : toutes</option>${Object.entries(LEVELS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select>
      <select id="f-price" aria-label="Prix" ${PAID ? '' : 'hidden'}><option value="">Prix : tous</option><option value="free">Cours gratuits</option><option value="paid">Cours payants</option></select>
      <select id="f-format" aria-label="Format"><option value="">Format : tous</option><option value="solo">Tête-à-tête</option><option value="group">En groupe</option></select>
      <select id="f-lang" aria-label="Langue du cours"><option value="">Langue : toutes</option>${langs.map(l => `<option>${esc(l)}</option>`).join('')}</select>
      <select id="f-gender" aria-label="Enseignant"><option value="">Genre : tous</option><option value="f">Une enseignante</option><option value="m">Un enseignant</option></select>
      <select id="f-aud" aria-label="Public" ${KIDS ? '' : 'hidden'}><option value="">Enfants et adultes</option><option value="enfants" ${f.aud === 'enfants' ? 'selected' : ''}>Cours pour enfants</option><option value="adultes" ${f.aud === 'adultes' ? 'selected' : ''}>Cours pour adultes</option></select>
    </div>
    ${legendHTML()}
    <div class="grid g2" id="list"></div>
    ${api.mode === 'demo' ? '<p class="small mut" style="margin-top:10px">Profils d\'exemple en mode démonstration.</p>' : ''}`;
  if (only && !onlyO) return;

  const fits = o => (!f.level || o.level === f.level) && (!f.price || (f.price === 'free') === o.free) && (!f.format || (f.format === 'group') === isGroup(o))
    && (!f.lang || o.languages.includes(f.lang)) && (!f.aud || o.audience === 'tous' || o.audience === f.aud);
  // « Chaque dimanche et lundi à 19:00 » : les jours choisis par l'enseignant reviennent chaque semaine.
  const weekly = o => {
    const wkS = o.slots.filter(x => x.at == null), all = nextSessions(o, 14);
    const at = wkS.map(x => all.find(t => new Date(t).getUTCDay() === x.weekday && new Date(t).getUTCHours() * 60 + new Date(t).getUTCMinutes() === x.start_minute_utc)).filter(Boolean);
    const days = [...new Set(at.map(x => new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: tz }).format(x)))];
    const hours = [...new Set(at.map(x => fTime(x, tz)))];
    const parts = [];
    if (days.length) parts.push(`Chaque ${days.join(days.length > 2 ? ', ' : ' et ')}${hours.length === 1 ? ' à ' + hours[0] : ''}`);
    const once = o.slots.filter(x => x.at != null && Date.parse(x.at) > Date.now()).length;
    if (once) parts.push(!days.length && once === 1 ? 'Séance unique' : `${once} séance${once > 1 ? 's' : ''} à date fixe`);
    return parts.join(' · ');
  };
  const offerHTML = (t, o) => {
    const ses = nextSessions(o, 14).slice(0, 10), cap = seats(o);
    return `<div class="offer ${kindClass(o)}">
      <div class="row between" style="align-items:flex-start;gap:8px"><b class="of-t">${esc(offerTitle(o))}</b><span class="row" style="gap:8px;flex-wrap:nowrap">${o.free ? '' : `<span class="of-p">${eur(sessionPrice(o))}<small>la séance</small></span>`}<button class="share-btn" type="button" data-share="${o.id}" data-tn="${esc(t.full_name)}" aria-label="Partager le lien du cours" title="Partager le lien du cours">🔗</button></span></div>
      <div class="chips">${badges(o)}</div>
      <div class="small mut">🗣 ${o.languages.map(l => esc(tt(l))).join(', ')} · ${esc(AUDIENCES[o.audience])}${o.gender !== 'mixte' ? ' · ' + esc(GENDERS[o.gender]) : ''}</div>
      ${o.description ? `<p class="small" style="margin:0">${esc(o.description)}</p>` : ''}
      ${ses.length ? `<p class="small" style="margin:6px 0 0"><b>${esc(weekly(o))}</b> · prochaines séances :</p>` : ''}
      <div class="slots">${ses.length ? ses.map(s => {
        const k = o.id + '|' + s, n = taken[k] || 0, mine = mineAt.has(k), full = n >= cap;
        const left = isGroup(o) ? `<small>${full ? 'Complet' : cap - n === 1 ? '1 place' : (cap - n) + ' places'}</small>` : `<small>${esc(fTime(s, DAKAR))} Dakar</small>`;
        return `<button class="slot ${full || mine ? 'taken' : ''} ${mine ? 'mine' : ''}" ${full || mine ? `disabled aria-label="${mine ? 'Déjà inscrit' : 'Déjà réservé'}"` : ''} data-o="${o.id}" data-t="${t.id}" data-at="${s}"><small>${esc(fDay(s, tz))}</small><b>${esc(fTime(s, tz))}</b>${mine ? '<small>Inscrit ✓</small>' : left}</button>`;
      }).join('') : '<span class="mut small">Pas de séance ces deux prochaines semaines.</span>'}</div>
      ${ses.length && fTime(ses[0], tz) !== fTime(ses[0], DAKAR) ? `<p class="small mut" style="margin:4px 0 0">Heures affichées en ${esc(tzName(tz))}. L'enseignant les a fixées à l'heure de Dakar (${esc(fTime(ses[0], DAKAR))} là-bas).</p>` : ''}
    </div>`;
  };
  const draw = () => {
    const rows = only ? [{ t: onlyT, os: [onlyO] }] : list.map(t => ({ t, os: offersOf(t).filter(fits) })).filter(({ t, os }) => os.length && (!f.gender || t.gender === f.gender));
    $('#list', el).innerHTML = rows.length ? rows.map(({ t, os }) => `<article class="card tcard">
        <div class="head">${avatar(t.full_name, t.color, 60)}<div><h3 style="margin:0">${esc(t.full_name)}</h3>
          <div class="small mut">${[t.city ? esc(t.city) : '', t.years_experience ? `${t.years_experience} ans d'expérience` : ''].filter(Boolean).join(' · ')}</div>
          ${ratingLine(t.rating, t.id)}
          <div class="chips" style="margin-top:6px"><span class="chip ok">✓ Identité vérifiée</span>${t.ijaza ? '<span class="chip warn">Ijaza</span>' : ''}</div></div></div>
        ${targets.filter(x => x.teacher_id === t.id).map(x => `<button class="btn soft sm" type="button" data-review="${t.id}" data-child="${x.child_id}" style="align-self:flex-start">★ ${x.review ? 'Modifier mon avis' : 'Donner mon avis'}${targets.filter(y => y.teacher_id === t.id).length > 1 ? ' · ' + esc(x.child_name) : ''}</button>`).join('')}
        ${t.bio ? `<p style="margin:0">${esc(t.bio)}</p>` : ''}
        ${os.map(o => offerHTML(t, o)).join('')}
      </article>`).join('') : `<div class="card">${empty('Aucun cours ne correspond', 'Essayez d\'élargir les filtres.')}</div>`;
  };
  draw();

  const bind = (id, k) => $(id, el)?.addEventListener('change', e => { f[k] = e.target.value; draw(); });
  bind('#f-level', 'level'); bind('#f-price', 'price'); bind('#f-format', 'format'); bind('#f-lang', 'lang'); bind('#f-gender', 'gender'); bind('#f-aud', 'aud');
  $('#tz', el)?.addEventListener('change', e => { tz = e.target.value; draw(); });

  el.addEventListener('click', async e => {
    const rv = e.target.closest('[data-reviews]');
    if (rv) return reviewsDialog(api, list.find(t => t.id === rv.dataset.reviews), me);
    const gv = e.target.closest('[data-review]');
    if (gv) {
      const x = targets.find(y => y.teacher_id === gv.dataset.review && y.child_id === gv.dataset.child), t = list.find(y => y.id === x.teacher_id);
      const v = await reviewDialog({ teacherName: t.full_name, author: await api.myAuthorName(x.child_id), existing: x.review });
      if (!v) return;
      try { await api.saveReview({ teacher_id: t.id, child_id: x.child_id, ...v }); toast('Merci pour votre avis !', 'good'); ctx.go(location.hash.slice(2) || 'enseignants'); } catch (err) { toast(err.message, 'bad'); }
      return;
    }
    const sh = e.target.closest('[data-share]');
    if (sh) { const o = list.flatMap(t => t.offers || []).find(x => x.id === sh.dataset.share); return shareOffer(o, sh.dataset.tn, toast); }
    const s = e.target.closest('.slot:not(.taken)'); if (!s) return;
    if (!me) { sessionStorage.setItem('daara.after', location.hash || '#/enseignants'); toast('Créez un compte pour réserver.'); return ctx.go('inscription'); }
    if (!['parent', 'student'].includes(me.role)) return toast('La réservation se fait depuis un compte élève.');
    const adult = me.role === 'student';
    let kids = await ctx.children();
    if (!kids.length) { if (adult) return toast('Profil élève introuvable.', 'bad'); const c = await addChildDialog(ctx); if (!c) return; kids = [c]; }
    const t = list.find(x => x.id === s.dataset.t), o = t.offers.find(x => x.id === s.dataset.o), at = +s.dataset.at;
    if (o.audience === 'enfants' && adult) return toast('Ce cours est réservé aux enfants.', 'bad');
    const group = isGroup(o), pr = split(sessionPrice(o)), cap = seats(o), n = taken[o.id + '|' + at] || 0;
    const res = await modal({
      title: o.free ? 'Réserver ce cours gratuit' : 'Réserver ce cours',
      body: `<div class="row" style="margin-bottom:10px">${avatar(t.full_name, t.color, 44)}<div><b>${esc(t.full_name)}</b><div class="small mut">${esc(offerTitle(o))}</div></div></div>
        <div class="notice"><b>${esc(fLong(at, tz))} à ${esc(fTime(at, tz))}</b><br>${tz !== DAKAR ? `${esc(fTime(at, DAKAR))} à Dakar · ` : ''}${o.duration_min} minutes · heure de votre fuseau (${esc((TIMEZONES.find(z => z[0] === tz) || [0, tz])[1])})<br>
          ${group ? `👥 Cours de groupe gratuit · ${cap - n} place${cap - n > 1 ? 's' : ''} libre${cap - n > 1 ? 's' : ''} sur ${cap}` : '👤 Cours en tête-à-tête : vous seul avec l\'enseignant'}<br>🗣 ${o.languages.map(l => esc(tt(l))).join(', ')}</div>
        ${o.free ? '' : `<div class="bill"><div class="row between"><span>Prix de la séance (${eur(o.price_hour)} / h × ${o.duration_min} min)</span><b>${eur(pr.price)}</b></div>
          <div class="small mut">Vous payez ${eur(pr.price)} ; l'enseignant reçoit ${eur(pr.net)} et ${Math.round(COMMISSION * 100)} % (${eur(pr.fee)}) font vivre la plateforme.</div>
          <div class="small mut">Annulation gratuite et remboursée jusqu'à ${CANCEL_HOURS} h avant le cours.</div>
          ${api.mode === 'demo' ? '<div class="small mut"><b>Démonstration :</b> aucun paiement réel n\'est demandé.</div>' : '<div class="small mut"><b>Paiement en ligne bientôt disponible :</b> votre place est réservée dès maintenant, et l\'équipe vous indique comment régler avant le cours.</div>'}</div>`}
        ${o.gender !== 'mixte' ? `<label class="row small" style="margin-top:10px;align-items:flex-start"><input type="checkbox" id="bk-g"> <span>Ce cours est réservé aux ${o.gender === 'femmes' ? 'femmes et aux filles' : 'hommes et aux garçons'} : je confirme en faire partie.</span></label>` : ''}
        <label class="f ${adult ? 'hidden' : ''}" for="bk-c">Pour</label><select id="bk-c" class="${adult ? 'hidden' : ''}">${kids.map(k => `<option value="${k.id}" ${k.id === ctx.state.childId ? 'selected' : ''}>${esc(k.first_name)}</option>`).join('')}</select>
        ${!group && o.subject === 'coran' ? `<label class="f" for="bk-s">Sourate à travailler (facultatif)</label><select id="bk-s"><option value="">Laisser l'enseignant choisir</option>${KIDS_PATH.map(n => SURAHS[n - 1]).map(x => `<option value="${x.num}">${x.num}. ${esc(x.name)}</option>`).join('')}</select>` : ''}`,
      actions: [{ label: 'Annuler', value: null, ghost: true }, {
        label: o.free || api.mode !== 'demo' ? 'Confirmer la réservation' : `Payer ${eur(pr.price)} et réserver`,
        validate: ov => { const g = ov.querySelector('#bk-g'); if (g && !g.checked) { toast('Cochez la case pour confirmer.', 'bad'); return false; } return true; },
        value: ov => ({ child_id: ov.querySelector('#bk-c').value, focus_surah: +ov.querySelector('#bk-s')?.value || null })
      }]
    });
    if (!res) return;
    try {
      await api.book({ offer_id: o.id, starts_at: at, ...res });
      ctx.state.childId = res.child_id;
      confetti(); toast(group ? 'Inscription confirmée ! Retrouvez le cours sur votre accueil.' : 'Cours réservé ! Retrouvez-le sur votre accueil.', 'good');
      ctx.go(adult ? 'eleve' : 'parent');
    } catch (x) { toast(x.message, 'bad'); if (/réservé|complète/.test(x.message)) { taken[o.id + '|' + at] = cap; draw(); } }
  });
}
