// Compte : nom, fuseau horaire, enfants.
import { $, esc, toast, avatar } from '../lib/dom.js';
import { TIMEZONES } from '../lib/time.js';
import { addChildDialog } from './parent.js';

export default async function account(el, ctx) {
  const me = ctx.me, kids = me.role === 'parent' ? await ctx.children() : [];
  el.innerHTML = `<div class="page-head"><h2>Mon compte</h2></div>
  <div class="grid g2">
    <form class="card" id="f">
      <h3>Informations</h3>
      <label class="f" for="fn">Nom complet</label><input id="fn" value="${esc(me.full_name)}">
      <label class="f" for="tz">Fuseau horaire (les horaires s'affichent selon ce réglage)</label>
      <select id="tz">${TIMEZONES.map(([z, l]) => `<option value="${z}" ${z === me.timezone ? 'selected' : ''}>${esc(l)}</option>`).join('')}${TIMEZONES.some(t => t[0] === me.timezone) ? '' : `<option selected>${esc(me.timezone)}</option>`}</select>
      ${me.email ? `<p class="small mut" style="margin-top:12px">E-mail : ${esc(me.email)}</p>` : ''}
      <button class="btn" type="submit" style="margin-top:14px">Enregistrer</button>
    </form>
    ${me.role === 'parent' ? `<div class="card"><h3>Mes enfants</h3><div class="list">${kids.map(k => `<div class="row">${avatar(k.first_name, k.avatar_color, 40)}<div><b>${esc(k.first_name)}</b><div class="small mut">${k.birth_year ? 'Né(e) en ' + k.birth_year : ''}</div></div></div>`).join('')}</div>
      <button class="btn soft" id="add" style="margin-top:12px">Ajouter un enfant</button>
      <hr class="sep"><h3>Vos données</h3><p class="small mut">Vous pouvez demander la suppression de votre compte et de toutes les données de vos enfants à tout moment auprès de l'équipe.</p></div>` : ''}
  </div>`;
  $('#f', el).addEventListener('submit', async e => {
    e.preventDefault();
    await ctx.api.updateProfile({ full_name: $('#fn', el).value.trim() || me.full_name, timezone: $('#tz', el).value });
    await ctx.refreshMe(); toast('Enregistré.', 'good');
  });
  $('#add', el)?.addEventListener('click', async () => { if (await addChildDialog(ctx)) ctx.go('compte'); });
}
