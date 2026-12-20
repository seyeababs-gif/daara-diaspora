// Administration : chiffres exacts (chaque chiffre s'ouvre sur la liste des personnes ou des cours concernés),
// candidatures, signalements, avis, versements, comptes et cours. Dates dans le fuseau de l'administrateur.
import { LOCALE } from '../lib/i18n.js';
import { esc, toast, avatar, confirmBox } from '../lib/dom.js';
import { fDay, fTime, DAKAR, DAY } from '../lib/time.js';
import { SPEC } from './teachers.js';
import { eur } from '../lib/offers.js';

const METHODS = { wave: 'Wave', orange_money: 'Orange Money', free_money: 'Free Money', bank: 'Virement' };
const ROLES = { student: 'Élève', teacher: 'Enseignant', admin: 'Administrateur', parent: 'Parent' };

export default async function admin(el, ctx) {
  const api = ctx.api, TZ = ctx.me.timezone || DAKAR, owner = !!ctx.me.owner, now = Date.now();
  const [stats, teachers, payouts, safety, bookings, flagged, users] = await Promise.all([owner ? api.ownerCommission().catch(() => ({ commission: null })) : { commission: null }, api.teachers({ all: true }), api.payouts(), api.safetyReports(), api.bookings(), api.flaggedReviews().catch(() => []), api.adminUsers().catch(() => [])]);

  // Tout est calculé à partir des listes réelles, pour que chaque chiffre corresponde à ce qu'on voit en cliquant.
  const roleOf = new Map(users.map(u => [u.id, u.role]));
  // Les administrateurs ont une fiche enseignant : elle n'apparaît en candidature que s'ils l'ont remplie
  // ou s'ils ont publié un cours (sinon ce cours resterait invisible pour les élèves sans que personne ne le voie).
  const isT = t => roleOf.get(t.id) === 'teacher' || (roleOf.get(t.id) === 'admin' && (t.bio || t.verified || (t.offers || []).length));
  const pending = teachers.filter(t => !t.verified && isT(t));
  const active = teachers.filter(t => t.verified && isT(t));
  const toPay = payouts.filter(p => p.status === 'requested');
  const openSafety = safety.filter(s => !s.resolved);
  const live = bookings.filter(b => b.status !== 'cancelled');
  const upcomingB = live.filter(b => b.status === 'booked' && b.starts_at > now);
  const doneB = live.filter(b => b.status === 'done' || (b.status === 'booked' && b.starts_at <= now));
  const cancelledB = bookings.filter(b => b.status === 'cancelled');
  const students = users.filter(u => u.role === 'student'), admins = users.filter(u => u.role === 'admin');
  const weekNew = users.filter(u => u.created_at > now - 7 * DAY).length;
  const todo = pending.length + toPay.length + openSafety.length + flagged.length;
  const pl = (n, s, p = s + 's') => `${n} ${n > 1 ? p : s}`;

  el.innerHTML = `
  <div class="page-head"><div><h2>Administration</h2><p class="mut">Vue d'ensemble de la plateforme · heures affichées : ${esc(TZ === DAKAR ? 'Dakar' : TZ.split('/').pop().replace(/_/g, ' '))}.</p></div></div>
  ${todo ? `<div class="card todo-card"><span class="eyebrow">À traiter</span><div class="todo-row">
    ${pending.length ? `<button type="button" class="td-pill" data-goto="cand">🧑‍🏫 <b>${pending.length}</b> candidature${pending.length > 1 ? 's' : ''}</button>` : ''}
    ${toPay.length ? `<button type="button" class="td-pill" data-goto="pay">💸 <b>${toPay.length}</b> versement${toPay.length > 1 ? 's' : ''}</button>` : ''}
    ${openSafety.length ? `<button type="button" class="td-pill bad" data-goto="safe">⚠️ <b>${openSafety.length}</b> signalement${openSafety.length > 1 ? 's' : ''}</button>` : ''}
    ${flagged.length ? `<button type="button" class="td-pill" data-goto="flag">⭐ <b>${flagged.length}</b> avis signalé${flagged.length > 1 ? 's' : ''}</button>` : ''}</div></div>` : '<div class="card todo-card ok"><span class="eyebrow">À traiter</span><p class="small" style="margin:6px 0 0">✅ Rien en attente.</p></div>'}
  <div class="kpis">
    <button type="button" class="kpi kpi-btn" data-kpi="users:all"><b>${users.length}</b><span>${users.length > 1 ? 'comptes' : 'compte'} · ${weekNew} cette semaine</span></button>
    <button type="button" class="kpi kpi-btn" data-kpi="users:student"><b>${students.length}</b><span>${students.length > 1 ? 'élèves' : 'élève'}</span></button>
    <button type="button" class="kpi kpi-btn" data-kpi="teachers"><b>${active.length}</b><span>${active.length > 1 ? 'enseignants validés' : 'enseignant validé'} · ${pl(pending.length, 'candidature')}</span></button>
    <button type="button" class="kpi kpi-btn" data-kpi="courses:upcoming"><b>${upcomingB.length}</b><span>cours à venir · ${doneB.length} passé${doneB.length > 1 ? 's' : ''}</span></button>
    ${owner && stats.commission != null ? `<div class="kpi"><b>${eur(stats.commission || 0)}</b><span>commission · ${stats.paid || 0} cours payé${(stats.paid || 0) > 1 ? 's' : ''}</span></div>` : ''}
  </div>
  ${flagged.length ? `<div class="card" id="flag" style="margin-bottom:16px;border-color:var(--acc)"><h3>Avis signalés (${flagged.length})</h3><div class="list">${flagged.map(r => `<div class="stack" style="gap:6px">
      <div class="small"><b>${esc(r.author_name)}</b> sur <b>${esc(r.teacher_name)}</b> · ${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</div>
      ${r.comment ? `<p style="margin:0">${esc(r.comment)}</p>` : ''}<div class="small mut">Motif : ${r.reasons.map(esc).join(', ')}</div>
      <div class="row" style="gap:8px"><button class="btn sm" data-rvhide="${r.id}">Masquer l'avis</button><button class="btn ghost sm" data-rvkeep="${r.id}">Garder</button></div></div>`).join('')}</div></div>` : ''}
  ${openSafety.length ? `<div class="card" id="safe" style="margin-bottom:16px;border-color:var(--red)"><h3 style="color:var(--red)">Signalements à traiter (${openSafety.length})</h3><div class="list">${openSafety.map(s => `<div><div class="row between"><b>${esc(s.reporter_name)}</b><span class="small mut">${esc(fDay(s.created_at, TZ))}</span></div><p style="margin:4px 0">${esc(s.body)}</p><button class="btn sm ghost" data-safe="${s.id}">Marquer comme traité</button></div>`).join('')}</div></div>` : ''}
  <div class="grid g2">
    <div class="card" id="cand">
      <h3>Candidatures d'enseignants ${pending.length ? `<span class="chip warn">${pending.length}</span>` : ''}</h3>
      <p class="small mut">Avant de valider : entretien vidéo, pièce d'identité, références, test de récitation et de pédagogie.</p>
      <div class="list">${pending.length ? pending.map(t => `<div><div class="row">${avatar(t.full_name, t.color, 44)}<div style="flex:1"><b>${esc(t.full_name)}</b><div class="small mut">${[t.city ? esc(t.city) : 'Ville non renseignée', t.years_experience ? `${t.years_experience} ans d'expérience` : '', t.ijaza ? 'ijaza déclarée' : '', t.email ? esc(t.email) : ''].filter(Boolean).join(' · ')}</div></div></div>
        <p class="small" style="margin:6px 0">${t.bio ? esc(t.bio) : '<span class="mut">Présentation pas encore écrite.</span>'}</p><div class="chips">${(t.specialties || []).map(s => `<span class="chip">${esc(SPEC[s] || s)}</span>`).join('')}${(t.languages || []).map(l => `<span class="chip line">${esc(l)}</span>`).join('')}</div>
        <div class="row" style="margin-top:8px"><button class="btn sm" data-ok="${t.id}">Valider le profil</button></div></div>`).join('') : '<p class="mut">Aucune candidature en attente.</p>'}</div>
      <h3 style="margin-top:20px" id="actifs">Enseignants validés ${active.length ? `<span class="chip ok">${active.length}</span>` : ''}</h3>
      <div class="list">${active.length ? active.map(t => `<div class="row between"><div class="row">${avatar(t.full_name, t.color, 34)}<span>${esc(t.full_name)}${t.city ? ` <span class="small mut">· ${esc(t.city)}</span>` : ''}</span></div><button class="btn ghost sm" data-ko="${t.id}">Suspendre</button></div>`).join('') : '<p class="mut">Aucun enseignant validé pour l\'instant.</p>'}</div>
    </div>
    <div class="stack">
      <div class="card" id="pay">
        <h3>Versements à effectuer</h3>
        ${toPay.length ? `<table class="stack-t"><thead><tr><th>Enseignant</th><th>Mode</th><th class="num">Montant</th><th></th></tr></thead><tbody>${toPay.map(p => `<tr><td data-l="Enseignant">${esc(p.teacher_name)}<div class="small mut">${p.sessions} séances</div></td><td data-l="Mode">${esc(METHODS[p.method] || p.method)}</td><td class="num" data-l="Montant">${p.amount_fcfa.toLocaleString(LOCALE)} FCFA</td><td data-l=""><button class="btn sm" data-pay="${p.id}">Marquer versé</button></td></tr>`).join('')}</tbody></table>` : '<p class="mut">Aucune demande en attente.</p>'}
      </div>
      <div class="card" id="courses">
        <div class="row between" style="flex-wrap:wrap;gap:8px"><h3 style="margin:0">Cours</h3>
          <div class="seg" id="crs-f">
            <button type="button" data-cf="upcoming">À venir (${upcomingB.length})</button><button type="button" data-cf="done">Passés (${doneB.length})</button><button type="button" data-cf="cancelled">Annulés (${cancelledB.length})</button>
          </div></div>
        <div class="list" id="crs-l" style="margin-top:10px"></div>
      </div>
    </div>
  </div>
  <div class="card" id="users" style="margin-top:16px">
    <div class="row between" style="flex-wrap:wrap;gap:8px"><h3 style="margin:0">Comptes</h3>
      <input id="usr-q" type="search" placeholder="Chercher un nom ou un e-mail" style="max-width:280px"></div>
    <div class="seg" id="usr-f" style="margin:10px 0">
      ${[['all', 'Tous', users.length], ['student', 'Élèves', students.length], ['teacher', 'Enseignants', users.filter(u => u.role === 'teacher').length], ['admin', 'Administrateurs', admins.length], ['blocked', 'Bloqués', users.filter(u => u.banned).length], ['unconfirmed', 'E-mail non confirmé', users.filter(u => !u.confirmed).length]]
        .map(([k, l, n]) => `<button type="button" data-uf="${k}">${l} (${n})</button>`).join('')}
    </div>
    <p class="small mut" style="margin:0 0 10px">Changez un rôle, bloquez un compte ou confirmez une adresse e-mail. Un compte bloqué ne peut plus se connecter.</p>
    <div class="table-wrap"><table class="stack-t users-t"><thead><tr><th>Nom</th><th>E-mail</th><th>Inscrit</th><th>Rôle</th><th></th></tr></thead><tbody id="usr-b"></tbody></table></div>
  </div>`;

  /* ---------- Cours ---------- */
  let cf = 'upcoming';
  const drawCourses = () => {
    el.querySelectorAll('#crs-f [data-cf]').forEach(b => b.classList.toggle('on', b.dataset.cf === cf));
    const list = cf === 'upcoming' ? upcomingB : cf === 'done' ? [...doneB].reverse() : [...cancelledB].reverse();
    el.querySelector('#crs-l').innerHTML = list.length ? list.slice(0, 60).map(b => `<div class="row between" style="gap:10px;align-items:flex-start">
        <div><b>${esc(b.child_name || 'Élève')}</b> avec ${esc(b.teacher_name || 'enseignant')}${b.is_group ? ' <span class="chip line">groupe</span>' : ''}${owner ? (b.is_free ? ' <span class="chip ok">gratuit</span>' : ` <span class="chip warn">${eur(+b.price_eur || 0)}</span>`) : ''}
          ${b.parent_name && b.parent_name !== b.child_name ? `<div class="small mut">compte de ${esc(b.parent_name)}</div>` : ''}</div>
        <span class="small mut" style="white-space:nowrap;text-align:right">${esc(fDay(b.starts_at, TZ))}<br>${esc(fTime(b.starts_at, TZ))}</span></div>`).join('')
      : `<p class="mut">${cf === 'upcoming' ? 'Aucun cours à venir.' : cf === 'done' ? 'Aucun cours passé.' : 'Aucun cours annulé.'}</p>`;
  };
  drawCourses();
  el.querySelector('#crs-f').addEventListener('click', e => { const b = e.target.closest('[data-cf]'); if (b) { cf = b.dataset.cf; drawCourses(); } });

  /* ---------- Comptes ---------- */
  let uf = 'all';
  const drawUsers = () => {
    el.querySelectorAll('#usr-f [data-uf]').forEach(b => b.classList.toggle('on', b.dataset.uf === uf));
    const q = (el.querySelector('#usr-q').value || '').toLowerCase().trim();
    const list = users.filter(u => (uf === 'all' || (uf === 'blocked' ? u.banned : uf === 'unconfirmed' ? !u.confirmed : u.role === uf))
      && (!q || (u.full_name || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q)));
    el.querySelector('#usr-b').innerHTML = list.slice(0, 300).map(u => {
      const self = u.id === ctx.me.id;
      return `<tr class="${u.banned ? 'usr-off' : ''}"><td data-l="Nom"><b>${esc(u.full_name || '—')}</b>${self ? ' <span class="chip ok">vous</span>' : ''}${u.banned ? ' <span class="chip bad">bloqué</span>' : ''}</td>
        <td data-l="E-mail">${esc(u.email || '')}<div class="small mut">${u.provider === 'google' ? 'Google' : 'E-mail'}${u.confirmed ? '' : ' · <b style="color:var(--red)">non confirmé</b>'}</div></td>
        <td data-l="Inscrit">${esc(fDay(u.created_at, TZ))}<div class="small mut">${u.last_sign_in_at ? 'vu le ' + esc(fDay(u.last_sign_in_at, TZ)) : 'jamais connecté'}</div></td>
        <td data-l="Rôle">${self ? ROLES[u.role] || u.role : `<select data-role="${u.id}" aria-label="Rôle">${['student', 'teacher', 'admin'].map(r => `<option value="${r}" ${r === u.role ? 'selected' : ''}>${ROLES[r]}</option>`).join('')}</select>`}</td>
        <td data-l="">${self ? '' : `<div class="row" style="gap:6px;flex-wrap:wrap">${u.confirmed ? '' : `<button class="btn ghost sm" data-confirm="${u.id}">Confirmer l'e-mail</button>`}<button class="btn ${u.banned ? '' : 'ghost'} sm" data-block="${u.id}" data-on="${u.banned ? 0 : 1}">${u.banned ? 'Débloquer' : 'Bloquer'}</button></div>`}</td></tr>`;
    }).join('') || '<tr><td colspan="5" class="mut">Aucun compte dans cette liste.</td></tr>';
  };
  drawUsers();
  el.querySelector('#usr-q').addEventListener('input', drawUsers);
  el.querySelector('#usr-f').addEventListener('click', e => { const b = e.target.closest('[data-uf]'); if (b) { uf = b.dataset.uf; drawUsers(); } });
  el.addEventListener('change', async e => {
    const r = e.target.closest('[data-role]'); if (!r) return;
    const u = users.find(x => x.id === r.dataset.role), to = r.value;
    if (!(await confirmBox(`Passer ${u.full_name || u.email} en « ${ROLES[to]} » ?`, to === 'admin' ? 'Un administrateur peut tout voir et tout faire sur Alkabirou.' : 'Son espace changera à sa prochaine visite.', 'Changer le rôle', to === 'admin'))) { r.value = u.role; return; }
    try { await api.adminSetRole(u.id, to); u.role = to; toast('Rôle changé.', 'good'); return ctx.go('admin'); } catch (x) { toast(x.message, 'bad'); r.value = u.role; }
  });

  const show = id => el.querySelector('#' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  el.addEventListener('click', async e => {
    const k = e.target.closest('[data-kpi]'); if (k) {
      const [what, f] = k.dataset.kpi.split(':');
      if (what === 'users') { uf = f; el.querySelector('#usr-q').value = ''; drawUsers(); show('users'); }
      else if (what === 'courses') { cf = f; drawCourses(); show('courses'); }
      else show(pending.length ? 'cand' : 'actifs');
      return;
    }
    const go = e.target.closest('[data-goto]'); if (go) { show(go.dataset.goto); return; }
    const rh = e.target.closest('[data-rvhide]'); if (rh) { await api.moderateReview(rh.dataset.rvhide, true); toast('Avis masqué.'); return ctx.go('admin'); }
    const rk = e.target.closest('[data-rvkeep]'); if (rk) { await api.moderateReview(rk.dataset.rvkeep, false); toast('Avis gardé.'); return ctx.go('admin'); }
    const ok = e.target.closest('[data-ok]'); if (ok) { await api.verifyTeacher(ok.dataset.ok, true); toast('Enseignant validé : il est maintenant visible des élèves.', 'good'); return ctx.go('admin'); }
    const ko = e.target.closest('[data-ko]'); if (ko) { if (await confirmBox('Suspendre ce profil ?', 'Il ne sera plus visible des élèves. Les cours déjà réservés restent à gérer.', 'Suspendre', true)) { await api.verifyTeacher(ko.dataset.ko, false); toast('Profil suspendu.'); ctx.go('admin'); } return; }
    const p = e.target.closest('[data-pay]'); if (p) { if (await confirmBox('Confirmer le versement ?', 'À faire après avoir envoyé l\'argent par le moyen choisi.', 'C\'est versé')) { await api.markPaid(p.dataset.pay); toast('Versement enregistré.', 'good'); ctx.go('admin'); } return; }
    const bl = e.target.closest('[data-block]'); if (bl) {
      const u = users.find(x => x.id === bl.dataset.block), on = bl.dataset.on === '1';
      if (on && !(await confirmBox(`Bloquer ${u.full_name || u.email} ?`, 'Il ne pourra plus se connecter. Vous pourrez le débloquer à tout moment.', 'Bloquer', true))) return;
      try { await api.adminBlock(u.id, on); u.banned = on; drawUsers(); toast(on ? 'Compte bloqué.' : 'Compte débloqué.', 'good'); } catch (x) { toast(x.message, 'bad'); }
      return;
    }
    const cf2 = e.target.closest('[data-confirm]'); if (cf2) { const u = users.find(x => x.id === cf2.dataset.confirm); try { await api.adminConfirmEmail(u.id); u.confirmed = true; drawUsers(); toast('Adresse confirmée.', 'good'); } catch (x) { toast(x.message, 'bad'); } return; }
    const s = e.target.closest('[data-safe]'); if (s) { await api.resolveSafety(s.dataset.safe); toast('Signalement traité.'); ctx.go('admin'); }
  });
}
