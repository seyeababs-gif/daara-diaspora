// Avis des élèves sur les enseignants.
// Règles : seul un élève qui a suivi un cours terminé avec l'enseignant (il y a 30 jours au plus) peut donner son avis ;
// un avis par élève et par enseignant (modifiable) ; la moyenne n'est affichée publiquement qu'à partir de 3 avis ;
// l'enseignant peut répondre une fois publiquement ; un avis peut être signalé, l'équipe le masque si besoin.
import { esc, modal, toast } from './dom.js';
import { LOCALE } from './i18n.js';

export const REVIEW_DAYS = 30;
export const MIN_SHOWN = 3;
export const COMMENT_MAX = 600, REPLY_MAX = 500;
export const CRITERIA = { pedagogie: 'Pédagogie', patience: 'Patience', tajwid: 'Correction de la récitation', ponctualite: 'Ponctualité' };

/** « Khadija Diallo » → « Khadija D. » */
export function authorName(first, last) {
  const f = (first || '').trim().split(/\s+/)[0] || 'Élève';
  const l = (last || '').trim();
  return l ? `${f} ${l[0].toUpperCase()}.` : f;
}
export const avg1 = n => (Math.round(n * 10) / 10).toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Résumé des avis visibles : moyenne, nombre, moyenne par critère. */
export function summarize(list) {
  const vis = list.filter(r => !r.hidden);
  const n = vis.length, avg = n ? vis.reduce((a, r) => a + r.rating, 0) / n : 0;
  const crit = {};
  for (const k of Object.keys(CRITERIA)) { const v = vis.map(r => r.criteria?.[k]).filter(x => x >= 1); if (v.length) crit[k] = v.reduce((a, b) => a + b, 0) / v.length; }
  return { n, avg, crit };
}

export const starsHTML = (v, size = 16) => `<span class="stars" style="--s:${size}px" role="img" aria-label="${v} sur 5">${[1, 2, 3, 4, 5].map(i => `<i class="${v >= i - 0.25 ? 'on' : v >= i - 0.75 ? 'half' : ''}">★</i>`).join('')}</span>`;

/** Petite ligne sous le nom d'un enseignant. */
export function ratingLine(r, teacherId) {
  if (!r || r.n < MIN_SHOWN) return `<button class="rate-line" type="button" data-reviews="${teacherId}"><span class="mut">Nouvel enseignant · pas encore assez d'avis</span></button>`;
  return `<button class="rate-line" type="button" data-reviews="${teacherId}">${starsHTML(r.avg, 15)} <b>${avg1(r.avg)}</b> <span class="mut">· ${r.n} avis</span></button>`;
}

const pick = (name, v, size) => `<span class="star-pick" data-name="${name}" style="--s:${size}px">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-v="${i}" class="${v >= i ? 'on' : ''}" aria-label="${i} sur 5">★</button>`).join('')}</span>`;

/** Fenêtre pour donner (ou modifier) son avis. Renvoie { rating, criteria, comment } ou null. */
export async function reviewDialog({ teacherName, author, existing, start = 0 }) {
  const st = { rating: existing?.rating || start, criteria: { ...(existing?.criteria || {}) } };
  return modal({
    title: existing ? 'Modifier mon avis' : `Votre avis sur ${teacherName}`,
    body: `<div class="rv-form">
      <p class="small mut" style="margin-top:0">Votre avis aide les autres élèves à choisir. Il est publié avec votre prénom et l'initiale de votre nom : <b>${esc(author)}</b></p>
      <label class="f">Votre note</label>${pick('rating', st.rating, 34)}
      <details ${Object.keys(st.criteria).length ? 'open' : ''}><summary class="small">Préciser (facultatif)</summary>
        ${Object.entries(CRITERIA).map(([k, l]) => `<div class="row between rv-crit"><span class="small">${esc(l)}</span>${pick(k, st.criteria[k] || 0, 20)}</div>`).join('')}
      </details>
      <label class="f" for="rv-c">Commentaire (facultatif)</label>
      <textarea id="rv-c" rows="4" maxlength="${COMMENT_MAX}" placeholder="Ce qui vous a aidé, la façon d'expliquer, l'ambiance du cours…">${esc(existing?.comment || '')}</textarea>
      <p class="small mut">Restez respectueux : un avis injurieux ou hors sujet peut être retiré par l'équipe.</p></div>`,
    onMount: ov => ov.addEventListener('click', e => {
      const b = e.target.closest('.star-pick button'); if (!b) return;
      const box = b.parentElement, v = +b.dataset.v, name = box.dataset.name;
      const cur = name === 'rating' ? st.rating : st.criteria[name] || 0, nv = name !== 'rating' && cur === v ? 0 : v;
      if (name === 'rating') st.rating = nv; else if (nv) st.criteria[name] = nv; else delete st.criteria[name];
      box.querySelectorAll('button').forEach(x => x.classList.toggle('on', +x.dataset.v <= nv));
    }),
    actions: [{ label: 'Annuler', value: null, ghost: true }, {
      label: existing ? 'Enregistrer' : 'Publier mon avis',
      validate: () => { if (!st.rating) { toast('Choisissez une note de 1 à 5 étoiles.', 'bad'); return false; } return true; },
      value: ov => ({ rating: st.rating, criteria: st.criteria, comment: ov.querySelector('#rv-c').value.trim() })
    }]
  });
}

const fDate = t => new Date(t).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });
export function reviewItem(r, { canFlag = false, canReply = false } = {}) {
  return `<article class="rv" data-id="${r.id}">
    <div class="row between"><span>${starsHTML(r.rating, 14)} <b class="small">${esc(r.author_name)}</b></span><span class="small mut">${esc(fDate(r.updated_at || r.created_at))}</span></div>
    ${r.comment ? `<p>${esc(r.comment)}</p>` : ''}
    ${r.reply ? `<div class="rv-reply"><b class="small">Réponse de l'enseignant</b><p>${esc(r.reply)}</p></div>` : ''}
    <div class="row" style="gap:12px">${canReply ? `<button class="linkish small" type="button" data-reply="${r.id}">${r.reply ? 'Modifier ma réponse' : 'Répondre'}</button>` : ''}
      ${canFlag ? `<button class="linkish small mut" type="button" data-flag="${r.id}">Signaler</button>` : ''}</div>
  </article>`;
}

/** Fenêtre publique : tous les avis d'un enseignant. */
export async function reviewsDialog(api, teacher, me) {
  const list = await api.teacherReviews(teacher.id);
  const s = summarize(list);
  const head = s.n >= MIN_SHOWN
    ? `<div class="rv-sum"><div class="rv-big">${avg1(s.avg)}</div><div>${starsHTML(s.avg, 18)}<div class="small mut">${s.n} avis d'élèves ayant suivi un cours</div></div></div>
       ${Object.keys(s.crit).length ? `<div class="rv-crits">${Object.entries(s.crit).map(([k, v]) => `<div class="row between small"><span>${esc(CRITERIA[k])}</span><span>${starsHTML(v, 13)} ${avg1(v)}</span></div>`).join('')}</div>` : ''}`
    : `<p class="mut">${s.n ? `${s.n} avis pour l'instant : la note s'affichera à partir de ${MIN_SHOWN} avis.` : 'Pas encore d\'avis.'}</p>`;
  const body = `${head}<p class="small mut">Seuls les élèves qui ont suivi un cours avec cet enseignant peuvent donner leur avis.</p>
    <div class="stack" style="gap:10px">${list.filter(r => !r.hidden).map(r => reviewItem(r, { canFlag: !!me && r.parent_id !== me.id })).join('')}</div>`;
  await modal({
    title: `Avis sur ${teacher.full_name}`, body,
    onMount: ov => ov.addEventListener('click', async e => {
      const b = e.target.closest('[data-flag]'); if (!b) return;
      const why = await modal({ title: 'Signaler cet avis', body: `<label class="f" for="fl-r">Pourquoi ?</label><select id="fl-r"><option>Injurieux ou irrespectueux</option><option>Hors sujet</option><option>Faux avis</option><option>Informations personnelles</option><option>Autre</option></select>`,
        actions: [{ label: 'Annuler', value: null, ghost: true }, { label: 'Signaler', value: o => o.querySelector('#fl-r').value }] });
      if (!why) return;
      try { await api.flagReview(b.dataset.flag, why); b.replaceWith(Object.assign(document.createElement('span'), { className: 'small mut', textContent: 'Signalé à l\'équipe' })); toast('Merci : l\'équipe va regarder cet avis.', 'good'); }
      catch (x) { toast(x.message, 'bad'); }
    }),
    actions: [{ label: 'Fermer', value: null }]
  });
}
