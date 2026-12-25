// Compte : informations, paiements des cours particuliers, confort de lecture, aide et signalement.
import { $, esc, toast, avatar, modal, confirmBox } from '../lib/dom.js';
import { TIMEZONES, fDay } from '../lib/time.js';
import { eur } from '../lib/offers.js';
import { addChildDialog } from './parent.js';
import { getBigText, applyBigText, maybeTour } from '../lib/help.js';
import { LANG, setLang } from '../lib/i18n.js';
import { installButton, isInstalled } from '../lib/install.js';

export default async function account(el, ctx) {
  const api = ctx.api, me = ctx.me, tz = ctx.tz;
  const payer = me.role === 'parent' || me.role === 'student';
  const [kids, bookings] = await Promise.all([me.role === 'parent' ? ctx.children() : [], payer ? api.bookings() : []]);
  const pays = bookings.filter(b => b.payment_status === 'paid' || b.payment_status === 'refunded').sort((a, b) => b.starts_at - a.starts_at);

  el.innerHTML = `<div class="page-head"><h2>Mon compte</h2></div>
  <div class="grid g2">
    <div class="stack">
      <form class="card" id="f">
        <h3>Mes informations</h3>
        <label class="f" for="fn">Nom complet</label><input id="fn" value="${esc(me.full_name)}">
        <label class="f" for="tz">J'habite (les horaires s'affichent à cette heure-là)</label>
        <select id="tz">${TIMEZONES.map(([z, l]) => `<option value="${z}" ${z === me.timezone ? 'selected' : ''}>${esc(l)}</option>`).join('')}${TIMEZONES.some(t => t[0] === me.timezone) ? '' : `<option selected>${esc(me.timezone)}</option>`}</select>
        ${me.email ? `<p class="small mut" style="margin-top:12px">E-mail : ${esc(me.email)}</p>` : ''}
        <button class="btn" type="submit" style="margin-top:14px">Enregistrer</button>
      </form>
      <div class="card"><h3>Application sur mon téléphone</h3>${isInstalled() ? '<p class="small mut" style="margin:0">✅ Vous utilisez l\'application installée.</p>' : `<p class="small mut">Ajoutez Alkabirou à votre écran d'accueil : il s'ouvre en plein écran, comme une application, et vous restez connecté.</p>${installButton('btn soft')}`}</div>
      ${api.mode === 'supabase' ? `<form class="card" id="pwf" ${sessionStorage.getItem('daara.recovery') ? 'style="border:2px solid var(--acc)"' : ''}>
        <h3>${sessionStorage.getItem('daara.recovery') ? 'Choisissez un nouveau mot de passe' : 'Mot de passe'}</h3>
        <label class="f" for="np">Nouveau mot de passe (8 caractères minimum)</label><input id="np" type="password" autocomplete="new-password" minlength="8">
        <button class="btn" type="submit" style="margin-top:12px">Changer le mot de passe</button>
      </form>` : ''}
      <div class="card">
        <h3>Confort</h3>
        <label class="switch"><input type="checkbox" id="big" ${getBigText() ? 'checked' : ''}><span><b>Texte plus grand</b><br><span class="small mut">Agrandit tout l'affichage, pratique sur téléphone.</span></span></label>
        <label class="f" for="lang" style="margin-top:14px">Langue · Language</label>
        <select id="lang" data-noi18n><option value="fr" ${LANG === 'fr' ? 'selected' : ''}>Français</option><option value="en" ${LANG === 'en' ? 'selected' : ''}>English</option></select>
        <div class="row" style="margin-top:14px"><button class="btn ghost" id="tour">Revoir le guide de bienvenue</button><a class="btn ghost" href="#/aide">Aide</a></div>
        <hr class="sep"><button class="btn ghost block" id="out">${ctx.CONFIG.DESIGN_MODE ? 'Changer d\'espace' : 'Se déconnecter'}</button>
      </div>
    </div>
    <div class="stack">
      ${payer && pays.length ? `<div class="card">
        <h3>Mes paiements</h3>
        <p class="small mut">Apprendre sur Alkabirou est gratuit. Vous ne payez que les cours particuliers que vous réservez, au prix fixé par l'enseignant. Le paiement en ligne arrive bientôt : en attendant, l'équipe vous indique comment régler avant le cours.</p>
        ${pays.length ? `<div class="list">${pays.slice(0, 8).map(b => `<div class="row between"><div><b class="small">${esc(fDay(b.starts_at, tz))} · ${esc(b.teacher_name)}</b><div class="small mut">${b.duration_min} min${b.status === 'cancelled' ? ' · annulé' : ''}</div></div><span class="chip ${b.payment_status === 'refunded' || b.status === 'cancelled' ? 'line' : b.payment_status === 'paid' ? 'ok' : 'warn'}">${eur(b.price_eur)}${b.payment_status === 'refunded' ? ' · remboursé' : b.payment_status === 'paid' ? ' · payé' : b.status === 'cancelled' ? '' : ' · à régler'}</span></div>`).join('')}</div>` : '<p class="small mut">Aucun paiement pour l\'instant.</p>'}
      </div>` : ''}
      ${me.role === 'parent' ? `<div class="card"><h3>Mes enfants</h3><div class="list">${kids.map(k => `<div class="row">${avatar(k.first_name, k.avatar_color, 40)}<div><b>${esc(k.first_name)}</b><div class="small mut">${k.birth_year ? 'Né(e) en ' + k.birth_year : ''}</div></div></div>`).join('')}</div>
        <button class="btn soft" id="add" style="margin-top:12px">Ajouter un enfant</button></div>` : ''}
      ${payer ? `<div class="card"><h3>Sécurité</h3><p class="small mut">${me.role === 'parent' ? 'Enseignants à identité vérifiée, aucun message privé entre enseignant et enfant, vous pouvez assister à chaque cours.' : 'Enseignants à identité vérifiée. Vos échanges passent par la plateforme.'} Un problème ? L'équipe vous répond sous 24 h.</p>
        <button class="btn ghost" id="safety">Signaler un problème</button>
        <p class="small mut" style="margin-top:12px">Vous pouvez demander la suppression de votre compte et de toutes ${me.role === 'parent' ? 'les données de vos enfants' : 'vos données'} à tout moment auprès de l'équipe.</p></div>` : ''}
    </div>
  </div>`;

  $('#f', el).addEventListener('submit', async e => {
    e.preventDefault();
    await api.updateProfile({ full_name: $('#fn', el).value.trim() || me.full_name, timezone: $('#tz', el).value });
    await ctx.refreshMe(); toast('Enregistré.', 'good');
  });
  $('#pwf', el)?.addEventListener('submit', async e => {
    e.preventDefault();
    const v = $('#np', el).value;
    if (v.length < 8) return toast('8 caractères minimum.', 'bad');
    try { await api.setPassword(v); sessionStorage.removeItem('daara.recovery'); $('#np', el).value = ''; toast('Mot de passe changé.', 'good'); } catch (x) { toast(x.message, 'bad'); }
  });
  $('#lang', el).addEventListener('change', e => setLang(e.target.value));
  $('#big', el).addEventListener('change', e => { applyBigText(e.target.checked); toast(e.target.checked ? 'Texte agrandi.' : 'Taille normale.'); });
  $('#out', el).addEventListener('click', async () => { await api.signOut(); ctx.me = null; ctx.go(ctx.CONFIG.DESIGN_MODE ? 'connexion' : ''); toast('À bientôt !'); });
  $('#tour', el).addEventListener('click', () => maybeTour(me.role, true));
  $('#add', el)?.addEventListener('click', async () => { if (await addChildDialog(ctx)) ctx.go('compte'); });
  el.addEventListener('click', async e => {
    if (e.target.closest('#safety')) {
      const mine = bookings.slice(-6).reverse();
      const body = await modal({ title: 'Signaler un problème', body: `<p class="mut small">Votre message va directement à l'équipe. En cas de danger immédiat, appelez les services d'urgence de votre pays.</p>
        <label class="f" for="sb">Cours concerné</label><select id="sb"><option value="">Aucun en particulier</option>${mine.map(b => `<option value="${b.id}">${esc(fDay(b.starts_at, tz))} · ${esc(b.teacher_name)}</option>`).join('')}</select>
        <label class="f" for="st">Que s'est-il passé ?</label><textarea id="st" rows="4"></textarea>`,
        actions: [{ label: 'Annuler', value: null, ghost: true }, { label: 'Envoyer', validate: ov => ov.querySelector('#st').value.trim().length > 4, value: ov => ({ b: ov.querySelector('#sb').value || null, t: ov.querySelector('#st').value.trim() }) }] });
      if (body) { await api.safetyReport(body.b, body.t); toast("Merci. L'équipe a reçu votre signalement.", 'good'); }
    }
  });
}
