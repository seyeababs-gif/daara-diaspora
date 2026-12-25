// Espace enseignant : mes cours proposés (gratuits ou payants), ma présentation et mes versements.
import { t as tt } from '../lib/i18n.js';
import { slotIn, slotFrom, tzName, DAKAR, atFrom, fDay, fTime, todayKey } from '../lib/time.js';
import { $, $$, esc, toast, modal, confirmBox, empty } from '../lib/dom.js';
import { SPEC } from './teachers.js';
import { PAID, LEVELS, AUDIENCES, GENDERS, LANGS, DURATIONS, COMMISSION, MAX_GROUP, GROUP_SIZES, PRICE_MIN, PRICE_MAX, CANCEL_HOURS,
  normalize, problems, overlaps, sessionPrice, split, eur, fcfa, toFcfa, isGroup, seats, offerTitle, badges, shareOffer, kindClass, legendHTML } from '../lib/offers.js';

const DAYS = [[1, 'Lun'], [2, 'Mar'], [3, 'Mer'], [4, 'Jeu'], [5, 'Ven'], [6, 'Sam'], [0, 'Dim']];
const COLORS = ['#0e4d3c', '#c8553d', '#6b4fa0', '#2c6e91', '#8a5a2b', '#b07a00'];
const hm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const dayName = d => tt(DAYS.find(x => x[0] === d)[1]);
// Un horaire de la semaine (« Dim 18:00 ») ou une séance ponctuelle (« Le jeu. 25 déc. 18:00 »).
const slotLabel = (s, tz) => { if (s.at != null) return `${Date.parse(s.at) < Date.now() ? 'Passée : ' : 'Le '}${fDay(s.at, tz)} ${fTime(s.at, tz)}`; const l = slotIn(s, tz); return `${dayName(l.weekday)} ${hm(l.minute)}`; };
export const slotsText = (o, tz) => o.slots.map(s => slotLabel(s, tz)).join(' · ');

export default async function teacherProfile(el, ctx) {
  const api = ctx.api, TZ = ctx.me.timezone || DAKAR;
  const [t, bookings] = await Promise.all([api.myTeacher(), api.bookings()]);
  let offers = await api.myOffers();
  const now = Date.now();
  const upcomingOf = id => bookings.filter(b => b.offer_id === id && b.status === 'booked' && b.starts_at > now).length;

  const offerCard = o => `<div class="offer ${kindClass(o)} ${o.active ? '' : 'paused'}">
      <div class="row between" style="align-items:flex-start;gap:8px"><b class="of-t">${esc(offerTitle(o))}</b>${o.active ? '' : '<span class="chip warn">En pause</span>'}</div>
      <div class="chips">${badges(o)}</div>
      <div class="small mut">🗣 ${o.languages.map(l => esc(tt(l))).join(', ')} · ${esc(AUDIENCES[o.audience])}${o.gender !== 'mixte' ? ' · ' + esc(GENDERS[o.gender]) : ''}</div>
      <div class="small">🕒 ${esc(slotsText(o, TZ))} <span class="mut">(${esc(tzName(TZ))})</span></div>
      ${o.free ? '' : `<div class="small mut">Séance : ${eur(sessionPrice(o))} · vous recevez ${eur(split(sessionPrice(o)).net)} (≈ ${fcfa(toFcfa(split(sessionPrice(o)).net))})</div>`}
      <div class="small mut">${upcomingOf(o.id)} réservation${upcomingOf(o.id) > 1 ? 's' : ''} à venir</div>
      <div class="row" style="gap:8px"><button class="btn soft sm" type="button" data-edit="${o.id}">Modifier</button>
        <button class="btn ghost sm" type="button" data-pause="${o.id}">${o.active ? 'Mettre en pause' : 'Réactiver'}</button>
        <button class="btn ghost sm" type="button" data-del="${o.id}">Supprimer</button>
        ${o.active ? `<button class="btn ghost sm" type="button" data-share="${o.id}">🔗 Partager le lien</button>` : ''}</div>
    </div>`;
  const drawOffers = () => {
    $('#offers', el).innerHTML = offers.length ? offers.map(offerCard).join('') : empty('Aucun cours proposé', 'Créez votre premier cours : gratuit ou payant, en tête-à-tête ou en groupe.');
  };

  el.innerHTML = `
  <div class="page-head"><div><h2>Mon espace enseignant</h2><p class="mut">Vos cours et votre présentation : c'est ce que les élèves voient avant de réserver.</p></div>
    <span class="chip ${t.verified ? 'ok' : 'warn'}">${t.verified ? '✓ Profil vérifié' : 'Vérification en cours'}</span></div>
  <div class="grid g2">
    <div class="stack">
      <div class="card">
        <div class="row between"><h3 style="margin:0">Mes cours</h3><button class="btn sm" type="button" id="new">+ Créer un cours</button></div>${legendHTML()}
        ${PAID ? `<div class="small mut">Gratuit ou payant, langues, durée, format et horaires : vous décidez. <details class="inline-more"><summary>Comment ça marche ?</summary>Un cours payant se donne toujours en tête-à-tête, à votre prix à l'heure. La plateforme garde ${Math.round(COMMISSION * 100)} % du prix des cours payants ; les cours gratuits ne coûtent rien à personne.</details></div>` : '<div class="small mut">Langues, durée, format et horaires : vous décidez. Pour l\'instant, tous les cours d\'Alkabirou sont gratuits.</div>'}
        <div class="stack" id="offers" style="gap:10px"></div>
      </div>
    </div>
    <form id="f" class="stack">
      <div class="card">
        <h3>Ma présentation</h3>
        <label class="f" for="city">Ville</label><input id="city" value="${esc(t.city || '')}" placeholder="Dakar, Thiès, Touba…">
        <label class="f" for="bio">Présentation (votre parcours, votre méthode)</label><textarea id="bio" rows="5" maxlength="600">${esc(t.bio || '')}</textarea>
        <div class="grid" style="grid-template-columns:1fr 1fr;gap:12px">
          <div><label class="f" for="yrs">Années d'expérience</label><input id="yrs" type="number" min="0" max="60" value="${t.years_experience || 0}"></div>
          <div><label class="f" for="gd">Je suis</label><select id="gd"><option value="m" ${t.gender === 'm' ? 'selected' : ''}>Un enseignant</option><option value="f" ${t.gender === 'f' ? 'selected' : ''}>Une enseignante</option></select></div>
        </div>
        <label class="row" style="margin-top:12px"><input type="checkbox" id="ij" ${t.ijaza ? 'checked' : ''} > J'ai une ijaza (sera vérifiée)</label>
        <label class="f">Couleur de mon profil</label><div class="row swatches" role="radiogroup" aria-label="Couleur de mon profil">${COLORS.map(c => `<label class="swatch" style="cursor:pointer"><input type="radio" name="col" value="${c}" ${t.color === c ? 'checked' : ''} aria-label="Couleur ${c}"><span class="avatar" style="--c:${c};--s:32px;vertical-align:middle"></span></label>`).join('')}</div>
      </div>
      <div class="card" ${PAID ? '' : 'hidden'}>
        <h3>Versements</h3>
        <p class="small mut">Pour vos cours payants : vous recevez ${100 - Math.round(COMMISSION * 100)} % du prix, en FCFA.</p>
        <label class="f" for="pm">Recevoir mes paiements par</label>
        <select id="pm">${[['wave', 'Wave'], ['orange_money', 'Orange Money'], ['free_money', 'Free Money'], ['bank', 'Virement bancaire']].map(([k, l]) => `<option value="${k}" ${t.payout_method === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <label class="f" for="pa">Numéro ou IBAN</label><input id="pa" value="${esc(t.payout_account || '')}" placeholder="+221 77 …" autocomplete="tel">
      </div>
      <button class="btn block" type="submit">Enregistrer ma présentation</button>
    </form>
  </div>`;
  drawOffers();

  async function edit(o0) {
    let draft = normalize(o0 || { level: '', languages: (t.languages || []).slice(0, 1), free: false, price_hour: 10, duration_min: 45, audience: 'adultes', gender: 'mixte', visibility: 'private', capacity: 6, slots: [], active: true });
    if (!o0) draft.level = '';
    const v = await modal({
      title: o0 ? 'Modifier le cours' : 'Créer un cours',
      body: `<div class="oe">
        <label class="f" for="oe-l">Ce que j'enseigne</label><select id="oe-l"><option value="">Choisir…</option>${Object.entries(LEVELS).map(([k, l]) => `<option value="${k}" ${draft.level === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
        <label class="f" for="oe-t">Titre (facultatif)</label><input id="oe-t" maxlength="70" value="${esc(draft.title || '')}" placeholder="Ex. : Tajwid pour adultes, le soir">
        <label class="f" ${PAID ? '' : 'hidden'}>Prix</label>
        <div class="seg" role="radiogroup" id="oe-pay" ${PAID ? '' : 'hidden'}><button type="button" data-free="1" class="${draft.free ? 'on' : ''}">Gratuit</button><button type="button" data-free="0" class="${draft.free ? '' : 'on'}">Payant</button></div>
        <div id="oe-paid" ${draft.free ? 'hidden' : ''}>
          <label class="f" for="oe-p">Prix d'une heure (en euros)</label><input id="oe-p" type="number" inputmode="decimal" min="${PRICE_MIN}" max="${PRICE_MAX}" step="0.5" value="${draft.free ? 10 : draft.price_hour}">
          <p class="small mut" id="oe-calc"></p>
          <p class="small mut">Un cours payant se donne toujours en tête-à-tête : un seul élève réserve la séance.</p>
        </div>
        <div id="oe-freeopt" ${draft.free ? '' : 'hidden'}>
          <label class="f">Format</label>
          <div class="seg" id="oe-vis"><button type="button" data-vis="private" class="${draft.visibility !== 'public' ? 'on' : ''}">Tête-à-tête</button><button type="button" data-vis="public" class="${draft.visibility === 'public' ? 'on' : ''}">Public en direct</button></div>
          <div id="oe-cap" ${draft.visibility === 'public' ? '' : 'hidden'}><label class="f" for="oe-c">Taille de la salle</label><select id="oe-c">${GROUP_SIZES.map(n => `<option value="${n}" ${seats({ ...draft, free: true, visibility: 'public' }) === n ? 'selected' : ''}>${n} personnes</option>`).join('')}</select>
            <p class="small mut">Un cours public se passe en direct : toute la salle vous entend, et vous donnez la parole à 5 élèves au plus à la fois (ils lèvent la main, vous choisissez, vous pouvez changer à tout moment). Les autres écoutent et suivent le texte.</p></div>
        </div>
        <label class="f">Langues parlées pendant le cours</label>
        <div class="chips" id="oe-lg">${LANGS.map(l => `<label class="chip line" style="min-height:40px;cursor:pointer"><input type="checkbox" value="${esc(l)}" ${draft.languages.includes(l) ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div>
        <div class="grid" style="grid-template-columns:1fr 1fr;gap:12px">
          <div><label class="f" for="oe-d">Durée d'une séance</label><select id="oe-d">${DURATIONS.map(d => `<option value="${d}" ${draft.duration_min === d ? 'selected' : ''}>${d} min</option>`).join('')}</select></div>
          <div><label class="f" for="oe-a">Pour qui</label><select id="oe-a">${Object.entries(AUDIENCES).map(([k, l]) => `<option value="${k}" ${draft.audience === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
        </div>
        <label class="f" for="oe-g">Qui peut s'inscrire</label><select id="oe-g">${Object.entries(GENDERS).map(([k, l]) => `<option value="${k}" ${draft.gender === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
        <label class="f">Horaires <span class="mut">(${esc(tzName(TZ))})</span></label>
        <div class="seg" id="oe-kind" style="margin-bottom:8px"><button type="button" class="on" data-k="w">Chaque semaine</button><button type="button" data-k="o">Une seule fois</button></div>
        <div class="chips" id="oe-sl"></div>
        <div class="row" style="gap:8px;margin-top:6px;flex-wrap:wrap"><input id="oe-date" type="date" min="${todayKey(TZ)}" value="${todayKey(TZ)}" aria-label="Date de la séance" hidden style="width:auto"><select id="oe-wd" style="width:auto">${DAYS.map(([d, l]) => `<option value="${d}">${l}</option>`).join('')}</select><input id="oe-hm" type="time" value="18:00" step="900" style="width:auto"><button class="btn soft sm" type="button" id="oe-add">+ Ajouter</button></div>
        <label class="f" for="oe-de">Description (facultatif)</label><textarea id="oe-de" rows="3" maxlength="300" placeholder="Niveau attendu, méthode, ce que l'élève doit préparer…">${esc(draft.description || '')}</textarea>
        <p class="small mut" style="margin-top:10px">Les élèves peuvent annuler sans frais jusqu'à ${CANCEL_HOURS} h avant ; si vous annulez, l'élève est remboursé.</p>
      </div>`,
      onMount: ov => {
        const q = s => ov.querySelector(s);
        const calc = () => { const p = split(sessionPrice({ free: false, price_hour: +q('#oe-p').value || 0, duration_min: +q('#oe-d').value }));
          q('#oe-calc').textContent = `Séance de ${q('#oe-d').value} min : l'élève paie ${eur(p.price)}, vous recevez ${eur(p.net)} (≈ ${fcfa(toFcfa(p.net))}), commission de la plateforme ${Math.round(COMMISSION * 100)} % : ${eur(p.fee)}.`; };
        const drawSl = () => { q('#oe-sl').innerHTML = draft.slots.length ? draft.slots.map((s, i) => `<span class="chip${s.at != null && Date.parse(s.at) < Date.now() ? ' mut' : ''}">${esc(slotLabel(s, TZ))} <button type="button" class="x" data-rm="${i}" aria-label="Retirer">×</button></span>`).join('') : '<span class="small mut">Aucun horaire pour l\'instant.</span>'; };
        q('#oe-pay').addEventListener('click', e => { const b = e.target.closest('[data-free]'); if (!b) return; draft.free = b.dataset.free === '1'; q('#oe-pay').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); q('#oe-paid').hidden = draft.free; q('#oe-freeopt').hidden = !draft.free; });
        q('#oe-vis').addEventListener('click', e => { const b = e.target.closest('[data-vis]'); if (!b) return; draft.visibility = b.dataset.vis; q('#oe-vis').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); q('#oe-cap').hidden = draft.visibility !== 'public'; });
        q('#oe-p').addEventListener('input', calc); q('#oe-d').addEventListener('change', calc);
        let kind = 'w';
        q('#oe-kind').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; kind = b.dataset.k;
          q('#oe-kind').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); q('#oe-wd').hidden = kind === 'o'; q('#oe-date').hidden = kind !== 'o'; });
        q('#oe-add').addEventListener('click', () => { const [h, m] = (q('#oe-hm').value || '18:00').split(':').map(Number);
          if (kind === 'o') {   // séance unique, à une date précise
            const at = atFrom(q('#oe-date').value, h * 60 + m, TZ);
            if (!at || Date.parse(at) < Date.now() + 36e5) return toast('Choisissez une date et une heure à venir.', 'bad');
            if (!draft.slots.some(x => x.at === at)) draft.slots = normalize({ ...draft, slots: [...draft.slots, { at }] }).slots; return drawSl();
          }
          const s = slotFrom(+q('#oe-wd').value, h * 60 + m, TZ);
          if (!draft.slots.some(x => x.at == null && x.weekday === s.weekday && x.start_minute_utc === s.start_minute_utc)) draft.slots = normalize({ ...draft, slots: [...draft.slots, s] }).slots; drawSl(); });
        q('#oe-sl').addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (b) { draft.slots.splice(+b.dataset.rm, 1); drawSl(); } });
        calc(); drawSl();
      },
      actions: [{ label: 'Annuler', value: null, ghost: true }, {
        label: o0 ? 'Enregistrer' : 'Publier le cours',
        validate: ov => {
          const q = s => ov.querySelector(s);
          Object.assign(draft, { level: q('#oe-l').value, title: q('#oe-t').value.trim(), price_hour: +q('#oe-p').value || 0, capacity: +q('#oe-c').value,
            languages: [...q('#oe-lg').querySelectorAll('input:checked')].map(x => x.value), duration_min: +q('#oe-d').value, audience: q('#oe-a').value, gender: q('#oe-g').value, description: q('#oe-de').value.trim() });
          const x = normalize(draft), pb = problems(x);
          if (!draft.free && (draft.price_hour < PRICE_MIN || draft.price_hour > PRICE_MAX)) pb.unshift(`Le prix d'une heure doit être entre ${PRICE_MIN} et ${PRICE_MAX} €.`);
          const clash = offers.find(y => y.id !== x.id && y.active && overlaps(x, y));
          if (clash) pb.push(`Un horaire tombe en même temps que votre cours « ${offerTitle(clash)} ».`);
          if (pb.length) { toast(pb[0], 'bad'); return false; }
          return true;
        },
        value: () => normalize(draft)
      }]
    });
    if (!v) return;
    try { await api.saveOffer(v); offers = await api.myOffers(); drawOffers(); toast(o0 ? 'Cours mis à jour.' : 'Cours publié : les élèves peuvent le réserver. Partagez son lien avec « 🔗 Partager le lien ».', 'good'); }
    catch (x) { toast(x.message, 'bad'); }
  }

  el.addEventListener('click', async e => {
    if (e.target.closest('#new')) return edit(null);
    const sh = e.target.closest('[data-share]'); if (sh) return shareOffer(offers.find(o => o.id === sh.dataset.share), ctx.me.full_name, toast);
    const ed = e.target.closest('[data-edit]'); if (ed) return edit(offers.find(o => o.id === ed.dataset.edit));
    const pa = e.target.closest('[data-pause]');
    if (pa) { const o = offers.find(x => x.id === pa.dataset.pause); try { await api.saveOffer({ ...o, active: !o.active }); offers = await api.myOffers(); drawOffers(); toast(o.active ? 'Cours en pause : il n\'est plus proposé. Les séances déjà réservées restent prévues.' : 'Cours de nouveau proposé.', 'good'); } catch (x) { toast(x.message, 'bad'); } return; }
    const de = e.target.closest('[data-del]');
    if (de && await confirmBox('Supprimer ce cours ?', 'Il ne sera plus proposé aux élèves.', 'Supprimer', true)) {
      try { await api.deleteOffer(de.dataset.del); offers = await api.myOffers(); drawOffers(); toast('Cours supprimé.'); } catch (x) { toast(x.message, 'bad'); }
    }
  });

  $('#f', el).addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.target.querySelector('[type=submit]'); btn.disabled = true;
    try {
      // Langues, matières et public du profil : déduits des cours proposés (c'est là qu'ils se règlent).
      const act = offers.filter(o => o.active);
      await api.updateMyTeacher({
        city: $('#city', el).value.trim(), bio: $('#bio', el).value.trim(), years_experience: +$('#yrs', el).value || 0, gender: $('#gd', el).value, ijaza: $('#ij', el).checked,
        color: ($('[name=col]:checked', el) || {}).value || t.color, payout_method: $('#pm', el).value, payout_account: $('#pa', el).value.trim(),
        ...(act.length ? { languages: [...new Set(act.flatMap(o => o.languages))], subjects: [...new Set(['coran', ...act.map(o => o.subject)])], specialties: [...new Set(act.map(o => o.level).filter(l => SPEC[l]))],
          volunteer: act.every(o => o.free), teaches_children: act.some(o => o.audience !== 'adultes'), teaches_adults: act.some(o => o.audience !== 'enfants') } : {})
      });
      toast('Présentation enregistrée.', 'good');
    } catch (x) { toast(x.message, 'bad'); }
    btn.disabled = false;
  });
}
