// Tableau de bord des parents.
import { $, esc, toast, modal, confirmBox, avatar, empty } from '../lib/dom.js';
import { fDay, fTime, fLong, relative, DAKAR, DAY } from '../lib/time.js';
import { surah } from '../data/surahs.js';
import { isDue } from '../lib/srs.js';
import { levelOf } from '../lib/rewards.js';
import { PLANS } from '../config.js';

const COLORS = ['#e0a526', '#3fb48f', '#c8553d', '#6b4fa0', '#2c6e91', '#d16ba5'];
const LEVELS = { debutant: 'Débutant (alphabet, qaïda)', lecture: 'Lecture', hifz: 'Mémorisation (hifz)' };

export async function addChildDialog(ctx) {
  const v = await modal({
    title: 'Ajouter un enfant',
    body: `<label class="f" for="cn">Prénom</label><input id="cn" maxlength="40">
      <label class="f" for="cy">Année de naissance</label><input id="cy" type="number" inputmode="numeric" min="2005" max="${new Date().getFullYear() - 3}" value="${new Date().getFullYear() - 8}">
      <label class="f" for="cl">Niveau</label><select id="cl">${Object.entries(LEVELS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
      <label class="f">Couleur</label><div class="row" id="cc">${COLORS.map((c, i) => `<button type="button" class="btn sm" data-c="${c}" aria-label="Couleur ${i + 1}" style="background:${c};width:44px;${i ? '' : 'outline:3px solid var(--ink)'}"></button>`).join('')}</div>`,
    actions: [{ label: 'Annuler', value: null, ghost: true }, {
      label: 'Ajouter', validate: ov => { const ok = ov.querySelector('#cn').value.trim().length > 0; if (!ok) ov.querySelector('#cn').focus(); return ok; },
      value: ov => ({ first_name: ov.querySelector('#cn').value.trim(), birth_year: +ov.querySelector('#cy').value || null, level: ov.querySelector('#cl').value, avatar_color: ov.querySelector('#cc').dataset.v || COLORS[0] })
    }],
    onMount: ov => ov.querySelector('#cc').addEventListener('click', e => {
      const b = e.target.closest('[data-c]'); if (!b) return;
      ov.querySelectorAll('[data-c]').forEach(x => (x.style.outline = '')); b.style.outline = '3px solid var(--ink)'; ov.querySelector('#cc').dataset.v = b.dataset.c;
    })
  });
  if (!v) return null;
  const c = await ctx.api.addChild(v);
  ctx.state.childId = c.id;
  toast(`${c.first_name} a été ajouté(e).`, 'good');
  return c;
}

export default async function parent(el, ctx) {
  const api = ctx.api, tz = ctx.tz;
  const kids = await ctx.children();
  if (!kids.length) {
    el.innerHTML = `<div class="card" style="margin-top:20px">${empty('Bienvenue ' + ctx.me.full_name.split(' ')[0], 'Commencez par créer le profil de votre enfant.', '<button class="btn" id="add">Ajouter un enfant</button>')}</div>`;
    $('#add', el).onclick = async () => { if (await addChildDialog(ctx)) ctx.go('parent'); };
    return;
  }
  const kid = kids.find(k => k.id === ctx.state.childId) || kids[0];
  const [bookings, reports, memo, rw, sub, recs] = await Promise.all([api.bookings(), api.reports(kid.id), api.memorization(kid.id), api.rewards(kid.id), api.subscription(), api.recitations(kid.id)]);
  const now = Date.now();
  const mine = bookings.filter(b => b.child_id === kid.id);
  const upcoming = mine.filter(b => b.status === 'booked' && b.starts_at + b.duration_min * 6e4 > now);
  const next = upcoming[0];
  const memorized = Object.values(memo).filter(m => m.state === 'memorized');
  const due = memorized.filter(m => isDue(m));
  const learning = Object.values(memo).filter(m => m.state === 'learning');
  const monthDone = mine.filter(b => b.status === 'done' && b.starts_at > now - 30 * DAY).length;
  const plan = PLANS.find(p => p.id === sub?.plan) || PLANS[1];
  const weekCount = upcoming.filter(b => b.starts_at < now + 7 * DAY).length;
  const lvl = levelOf(rw.stars);
  const canJoin = next && next.starts_at - now < 15 * 6e4;

  el.innerHTML = `
  <div class="page-head"><div><h2>Bonjour ${esc(ctx.me.full_name.split(' ')[0])}</h2><p class="mut">${esc(fLong(now, tz))}</p></div>
    <a class="btn" href="#/enseignants">Réserver un cours</a></div>
  <div class="kids-tabs">${kids.map(k => `<button class="kid-tab ${k.id === kid.id ? 'on' : ''}" data-kid="${k.id}">${avatar(k.first_name, k.avatar_color, 42)}<span>${esc(k.first_name)}${k.birth_year ? `<span class="small mut">, ${new Date().getFullYear() - k.birth_year} ans</span>` : ''}</span></button>`).join('')}
    <button class="kid-tab" id="add-kid"><span class="avatar" style="--c:var(--sand);--s:42px;color:var(--g)">+</span>Ajouter</button></div>

  <div class="dash">
    <div class="next-card">
      <svg class="deco" width="260" height="260" viewBox="0 0 38 38" aria-hidden="true"><rect x="7" y="3" width="24" height="32" rx="12" fill="#fff"/></svg>
      <span style="opacity:.85">Prochain cours de ${esc(kid.first_name)}</span>
      ${next ? `<div class="big">${esc(fDay(next.starts_at, tz))} · ${esc(fTime(next.starts_at, tz))}</div>
        <div style="opacity:.92">Avec ${esc(next.teacher_name)} · ${esc(fTime(next.starts_at, DAKAR))} à Dakar · ${esc(relative(next.starts_at))}</div>
        ${next.focus_surah ? `<div style="opacity:.92">Au programme : ${esc(surah(next.focus_surah).name)}</div>` : ''}
        <div class="row" style="margin-top:14px"><a class="btn acc" href="#/classe/${next.id}">${canJoin ? 'Rejoindre la classe' : 'Ouvrir la salle de classe'}</a><a class="btn ghost" href="#/enfant">Réviser avant le cours</a></div>`
      : `<div class="big">Aucun cours prévu</div><div style="opacity:.9">Réservez un créneau avec un enseignant.</div><div class="row" style="margin-top:14px"><a class="btn acc" href="#/enseignants">Choisir un enseignant</a></div>`}
    </div>
    <div class="card">
      <div class="grid" style="grid-template-columns:1fr 1fr;gap:18px">
        <div class="stat"><b>${memorized.length}</b><span>sourates mémorisées</span></div>
        <div class="stat"><b>${rw.streak || 0}</b><span>jours d'affilée</span></div>
        <div class="stat"><b>${monthDone}</b><span>cours ces 30 jours</span></div>
        <div class="stat"><b>${rw.stars}</b><span>étoiles · ${esc(lvl.name)}</span></div>
      </div>
      <hr class="sep">
      <div class="row between small"><span>Objectif : ${plan.perWeek} cours par semaine</span><span class="mut">${weekCount}/${plan.perWeek}</span></div>
      <div class="bar" style="margin-top:6px"><i style="width:${Math.min(100, weekCount / plan.perWeek * 100)}%"></i></div>
      ${due.length ? `<a href="#/enfant" class="notice" style="display:block;margin-top:14px;text-decoration:none;color:inherit">${due.length} sourate${due.length > 1 ? 's' : ''} à réviser aujourd'hui : ${esc(due.slice(0, 3).map(m => surah(m.surah).name).join(', '))}${due.length > 3 ? '…' : ''}</a>` : ''}
    </div>
  </div>

  <div class="grid g2">
    <div class="card">
      <h3>Comptes-rendus des enseignants</h3>
      <div class="list">${reports.length ? reports.slice(0, 5).map(r => `<div class="report">${avatar(r.teacher_name, '#0e4d3c', 38)}<div><b>${esc(r.teacher_name)}</b> <span class="small mut">· ${esc(fDay(r.created_at, tz))}</span> ${r.mood === 3 ? '<span class="chip ok">Excellente séance</span>' : r.mood === 1 ? '<span class="chip warn">Séance difficile</span>' : ''}
        <p style="margin:4px 0 0">${esc(r.body)}</p>${r.homework ? `<div class="hw"><b>Devoirs :</b> ${esc(r.homework)}</div>` : ''}</div></div>`).join('') : empty('Pas encore de compte-rendu', 'Il apparaîtra ici après le premier cours.')}</div>
    </div>
    <div class="stack">
      <div class="card">
        <h3>Cours à venir</h3>
        <div class="list">${upcoming.length ? upcoming.map(b => `<div class="row between"><div><b>${esc(fDay(b.starts_at, tz))} · ${esc(fTime(b.starts_at, tz))}</b><div class="small mut">${esc(b.teacher_name)}${b.focus_surah ? ' · ' + esc(surah(b.focus_surah).name) : ''}</div></div>
          <div class="row"><a class="btn soft sm" href="#/classe/${b.id}">Salle</a><button class="btn ghost sm" data-cancel="${b.id}" ${b.starts_at - now < DAY ? 'disabled title="Annulation possible jusqu\'à 24 h avant"' : ''}>Annuler</button></div></div>`).join('') : '<p class="mut">Aucun cours réservé.</p>'}</div>
      </div>
      <div class="card">
        <div class="row between"><h3 style="margin:0">En cours d'apprentissage</h3><a class="small" href="#/parcours">Parcours et leçons →</a></div>
        <div class="chips">${learning.length ? learning.map(m => `<span class="chip warn">${esc(surah(m.surah).name)}</span>`).join('') : '<span class="mut">Rien pour le moment.</span>'}</div>
        ${recs.length ? `<h3 style="margin-top:16px">Récitations envoyées</h3><div class="list">${recs.slice(0, 3).map(r => `<div><div class="row between"><span>${r.surah ? esc(surah(r.surah).name) : 'Récitation'} <span class="small mut">· ${esc(fDay(r.created_at, tz))}</span></span><span class="chip ${r.status === 'reviewed' ? 'ok' : 'warn'}">${r.status === 'reviewed' ? 'Corrigée' : 'En attente'}</span></div>${r.feedback ? `<p class="small" style="margin:4px 0 0">${esc(r.feedback)}</p>` : ''}</div>`).join('')}</div>` : ''}
      </div>
    </div>
  </div>

  <div class="card" style="margin-top:16px">
    <div class="row between"><h3 style="margin:0">Votre formule</h3><span class="chip ${sub?.status === 'active' ? 'ok' : 'warn'}">${sub?.status === 'active' ? 'Active' : 'Essai'}</span></div>
    <div class="grid g3" style="margin-top:14px">${PLANS.map(p => `<button class="price ${p.id === plan.id ? 'on' : ''}" data-plan="${p.id}"><b>${esc(p.name)}</b><span class="amt">${p.price} €<span class="small mut"> /mois</span></span><span class="mut small">${esc(p.desc)}</span></button>`).join('')}</div>
    <div class="row between" style="margin-top:16px">
      <span class="small mut">Protection de l'enfant : enseignants vérifiés · parent présent à tout moment · aucun message privé enseignant–enfant.</span>
      <button class="btn ghost sm" id="safety">Signaler un problème</button>
    </div>
  </div>`;

  el.addEventListener('click', async e => {
    const k = e.target.closest('[data-kid]'); if (k) { ctx.state.childId = k.dataset.kid; return ctx.go('parent'); }
    if (e.target.closest('#add-kid')) { if (await addChildDialog(ctx)) ctx.go('parent'); return; }
    const c = e.target.closest('[data-cancel]');
    if (c && !c.disabled) { if (await confirmBox('Annuler ce cours ?', "L'enseignant sera prévenu et le créneau libéré.", 'Annuler le cours', true)) { await api.updateBooking(c.dataset.cancel, { status: 'cancelled' }); toast('Cours annulé.'); ctx.go('parent'); } return; }
    const p = e.target.closest('[data-plan]');
    if (p && p.dataset.plan !== plan.id) {
      const np = PLANS.find(x => x.id === p.dataset.plan), link = ctx.CONFIG.STRIPE_LINKS[np.id];
      if (link) { location.href = link + (link.includes('?') ? '&' : '?') + 'client_reference_id=' + encodeURIComponent(ctx.me.id) + '&prefilled_email=' + encodeURIComponent(ctx.me.email || ''); return; }
      if (await confirmBox(`Passer à la formule ${np.name} ?`, `${np.price} € par mois, ${np.desc.toLowerCase()}.`, 'Confirmer')) { await api.setPlan(np.id); toast('Formule mise à jour.', 'good'); ctx.go('parent'); }
      return;
    }
    if (e.target.closest('#safety')) {
      const body = await modal({ title: 'Signaler un problème', body: `<p class="mut small">Votre message est transmis directement à l'équipe, qui vous répond sous 24 h. En cas de danger immédiat, contactez les services d'urgence de votre pays.</p>
        <label class="f" for="sb">Cours concerné</label><select id="sb"><option value="">Aucun en particulier</option>${mine.slice(-6).reverse().map(b => `<option value="${b.id}">${esc(fDay(b.starts_at, tz))} · ${esc(b.teacher_name)}</option>`).join('')}</select>
        <label class="f" for="st">Que s'est-il passé ?</label><textarea id="st" rows="4"></textarea>`,
        actions: [{ label: 'Annuler', value: null, ghost: true }, { label: 'Envoyer', validate: ov => ov.querySelector('#st').value.trim().length > 4, value: ov => ({ b: ov.querySelector('#sb').value || null, t: ov.querySelector('#st').value.trim() }) }] });
      if (body) { await api.safetyReport(body.b, body.t); toast("Merci. L'équipe a reçu votre signalement.", 'good'); }
    }
  });
}
