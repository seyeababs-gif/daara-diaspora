// Profil enseignant et disponibilités hebdomadaires (grille en heure de Dakar).
import { LOCALE } from '../lib/i18n.js';
import { $, $$, esc, toast } from '../lib/dom.js';
import { SPEC } from './teachers.js';

const DAYS = [[1, 'Lun'], [2, 'Mar'], [3, 'Mer'], [4, 'Jeu'], [5, 'Ven'], [6, 'Sam'], [0, 'Dim']];
const HOURS = Array.from({ length: 16 }, (_, i) => i + 7); // 7 h à 22 h
const LANGS = ['Français', 'Wolof', 'Pulaar', 'Sérère', 'Diola', 'Arabe', 'Anglais', 'Italien', 'Espagnol'];
const COLORS = ['#0e4d3c', '#c8553d', '#6b4fa0', '#2c6e91', '#8a5a2b', '#b07a00'];

export default async function teacherProfile(el, ctx) {
  const api = ctx.api;
  const t = await api.myTeacher();
  const on = new Set((t.availability || []).map(a => `${a.weekday}|${a.start_minute_utc / 60}`));

  el.innerHTML = `
  <div class="page-head"><div><h2>Mon profil</h2><p class="mut">Ce que les familles voient avant de réserver.</p></div>
    <span class="chip ${t.verified ? 'ok' : 'warn'}">${t.verified ? '✓ Profil vérifié' : 'Vérification en cours'}</span></div>
  <form id="f" class="grid g2">
    <div class="card">
      <h3>Présentation</h3>
      <label class="f" for="city">Ville</label><input id="city" value="${esc(t.city || '')}" placeholder="Dakar, Thiès, Touba…">
      <label class="f" for="bio">Présentation (votre parcours, votre méthode avec les enfants)</label><textarea id="bio" rows="5" maxlength="600">${esc(t.bio || '')}</textarea>
      <div class="grid" style="grid-template-columns:1fr 1fr;gap:12px">
        <div><label class="f" for="yrs">Années d'expérience</label><input id="yrs" type="number" min="0" max="60" value="${t.years_experience || 0}"></div>
        <div><label class="f" for="gd">Je suis</label><select id="gd"><option value="m" ${t.gender === 'm' ? 'selected' : ''}>Un enseignant</option><option value="f" ${t.gender === 'f' ? 'selected' : ''}>Une enseignante</option></select></div>
      </div>
      <label class="f">Matières</label>
      <div class="chips"><label class="chip line" style="min-height:40px"><input type="checkbox" checked disabled style="width:auto;min-height:0"> Coran</label><label class="chip line" style="min-height:40px;cursor:pointer"><input type="checkbox" id="akh" ${(t.subjects || []).includes('akhdari') ? 'checked' : ''} style="width:auto;min-height:0"> Al-Akhdari (fiqh malikite)</label></div>
      <label class="f">J'enseigne</label>
      <div class="chips"><label class="chip line" style="min-height:40px;cursor:pointer"><input type="checkbox" id="tc" ${t.teaches_children !== false ? 'checked' : ''} style="width:auto;min-height:0"> Aux enfants</label><label class="chip line" style="min-height:40px;cursor:pointer"><input type="checkbox" id="ta" ${t.teaches_adults !== false ? 'checked' : ''} style="width:auto;min-height:0"> Aux adultes</label></div>
      <label class="switch" style="margin-top:14px"><input type="checkbox" id="vol" ${t.volunteer ? 'checked' : ''}><span><b>J'enseigne bénévolement</b><br><span class="small mut">Vos cours sont gratuits pour les familles. Vous ne recevez pas de paiement.</span></span></label>
      <label class="row" style="margin-top:12px"><input type="checkbox" id="ij" ${t.ijaza ? 'checked' : ''} style="width:auto;min-height:0"> J'ai une ijaza (sera vérifiée)</label>
      <label class="f">Spécialités</label><div class="chips">${Object.entries(SPEC).map(([k, l]) => `<label class="chip line" style="min-height:40px;cursor:pointer"><input type="checkbox" name="sp" value="${k}" ${t.specialties.includes(k) ? 'checked' : ''} style="width:auto;min-height:0"> ${l}</label>`).join('')}</div>
      <label class="f">Langues d'enseignement</label><div class="chips">${LANGS.map(l => `<label class="chip line" style="min-height:40px;cursor:pointer"><input type="checkbox" name="lg" value="${l}" ${t.languages.includes(l) ? 'checked' : ''} style="width:auto;min-height:0"> ${l}</label>`).join('')}</div>
      <label class="f">Couleur de mon profil</label><div class="row">${COLORS.map(c => `<label style="cursor:pointer"><input type="radio" name="col" value="${c}" ${t.color === c ? 'checked' : ''} style="width:auto;min-height:0"><span class="avatar" style="--c:${c};--s:32px;vertical-align:middle"></span></label>`).join('')}</div>
    </div>
    <div class="stack">
      <div class="card">
        <h3>Disponibilités chaque semaine</h3>
        <p class="small mut">Heure de Dakar. Touchez une case pour l'ouvrir ou la fermer : chaque case est une séance de 45 minutes.</p>
        <div class="scroll"><div class="avail" style="min-width:360px">
          <span></span>${DAYS.map(([, l]) => `<span class="hd">${l}</span>`).join('')}
          ${HOURS.map(h => `<span class="hr">${h} h</span>${DAYS.map(([d]) => `<button type="button" class="${on.has(`${d}|${h}`) ? 'on' : ''}" data-d="${d}" data-h="${h}" aria-label="${DAYS.find(x => x[0] === d)[1]} ${h} h"></button>`).join('')}`).join('')}
        </div></div>
        <p class="small mut" id="cnt" style="margin-top:8px"></p>
      </div>
      <div class="card">
        <h3>Versements</h3>
        <label class="f" for="pm">Recevoir mes paiements par</label>
        <select id="pm">${[['wave', 'Wave'], ['orange_money', 'Orange Money'], ['free_money', 'Free Money'], ['bank', 'Virement bancaire']].map(([k, l]) => `<option value="${k}" ${t.payout_method === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <label class="f" for="pa">Numéro ou IBAN</label><input id="pa" value="${esc(t.payout_account || '')}" placeholder="+221 77 …" autocomplete="tel">
      </div>
      <button class="btn block" type="submit">Enregistrer mon profil</button>
    </div>
  </form>`;

  const count = () => { $('#cnt', el).textContent = `${on.size} séance${on.size > 1 ? 's' : ''} par semaine` + ($('#vol', el).checked ? ', offertes bénévolement.' : `, soit environ ${(on.size * 4 * ctx.CONFIG.TEACHER_RATE_FCFA).toLocaleString(LOCALE)} FCFA par mois si tout est réservé.`); };
  $('#vol', el).addEventListener('change', count);
  count();
  $('.avail', el).addEventListener('click', e => {
    const b = e.target.closest('[data-d]'); if (!b) return;
    const k = `${b.dataset.d}|${b.dataset.h}`;
    if (on.has(k)) on.delete(k); else on.add(k);
    b.classList.toggle('on'); count();
  });
  $('#f', el).addEventListener('submit', async e => {
    e.preventDefault();
    if (!$('#tc', el).checked && !$('#ta', el).checked) return toast('Cochez au moins un public : enfants ou adultes.', 'bad');
    const btn = e.target.querySelector('[type=submit]'); btn.disabled = true;
    try {
      await api.updateMyTeacher({
        city: $('#city', el).value.trim(), bio: $('#bio', el).value.trim(), years_experience: +$('#yrs', el).value || 0, gender: $('#gd', el).value, ijaza: $('#ij', el).checked, teaches_children: $('#tc', el).checked, subjects: $('#akh', el).checked ? ['coran', 'akhdari'] : ['coran'], volunteer: $('#vol', el).checked, teaches_adults: $('#ta', el).checked,
        specialties: $$('[name=sp]:checked', el).map(x => x.value), languages: $$('[name=lg]:checked', el).map(x => x.value),
        color: ($('[name=col]:checked', el) || {}).value || t.color, payout_method: $('#pm', el).value, payout_account: $('#pa', el).value.trim()
      });
      await api.setAvailability([...on].map(k => { const [d, h] = k.split('|').map(Number); return { weekday: d, start_minute_utc: h * 60 }; }));
      toast('Profil enregistré.', 'good');
    } catch (x) { toast(x.message, 'bad'); }
    btn.disabled = false;
  });
}
