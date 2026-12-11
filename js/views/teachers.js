// Catalogue des enseignants et réservation de cours.
import { $, esc, toast, modal, avatar, empty, confetti } from '../lib/dom.js';
import { fDay, fTime, fLong, upcomingSlots, DAKAR, TIMEZONES } from '../lib/time.js';
import { SURAHS, KIDS_PATH } from '../data/surahs.js';
import { addChildDialog } from './parent.js';
import { courseFor } from '../data/lessons.js';

export const SPEC = { qaida: 'Qaïda (débutants)', lecture: 'Lecture', tajwid: 'Tajwid', hifz: 'Mémorisation (hifz)' };

export default async function teachers(el, ctx) {
  const api = ctx.api, me = ctx.me;
  const [list, bookings, all] = await Promise.all([api.teachers(), me ? api.bookings() : Promise.resolve([]), api.takenSlots().catch(() => [])]);
  // Créneaux pris par n'importe quel élève (pas seulement les miens) : affichés comme indisponibles.
  const taken = new Set([...all, ...bookings.filter(b => b.status !== 'cancelled').map(b => b.teacher_id + '|' + b.starts_at)]);
  const langs = [...new Set(list.flatMap(t => t.languages))].sort();
  const KIDS = ctx.CONFIG.KIDS;
  const f = { subj: '', spec: '', lang: '', gender: '', ijaza: false, free: false, aud: !KIDS || me?.role === 'student' ? 'adults' : me?.role === 'parent' ? 'children' : '' };
  let tz = ctx.tz;

  el.innerHTML = `<div class="page-head"><div><h2>Apprendre avec un enseignant</h2><p class="mut">1. Choisissez un enseignant. 2. Touchez un créneau. 3. Confirmez. Les horaires sont à votre heure ; les cours marqués « gratuits » sont offerts par des bénévoles.</p></div>
    ${me ? '' : `<label class="small mut">Votre fuseau <select id="tz" style="width:auto;margin-left:6px">${TIMEZONES.map(([z, l]) => `<option value="${z}" ${z === tz ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`}</div>
    <div class="filters">
      <select id="f-subj" aria-label="Matière"><option value="">Toutes les matières</option><option value="coran">Coran</option><option value="akhdari">Al-Akhdari (fiqh)</option></select>
      <select id="f-spec" aria-label="Spécialité" ${KIDS ? '' : 'hidden'}><option value="">Toutes les spécialités</option>${Object.entries(SPEC).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      <select id="f-lang" aria-label="Langue"><option value="">Toutes les langues</option>${langs.map(l => `<option>${esc(l)}</option>`).join('')}</select>
      <select id="f-gender" aria-label="Enseignant"><option value="">Homme ou femme</option><option value="f">Une enseignante</option><option value="m">Un enseignant</option></select>
      <label class="chip ok" style="min-height:44px;padding:0 14px;cursor:pointer"><input type="checkbox" id="f-free" style="width:auto;min-height:0;margin:0"> Cours gratuits</label>
      <select id="f-aud" aria-label="Public" ${KIDS ? '' : 'hidden'}><option value="">Enfants et adultes</option><option value="children" ${f.aud === 'children' ? 'selected' : ''}>Cours pour enfants</option><option value="adults" ${f.aud === 'adults' ? 'selected' : ''}>Cours pour adultes</option></select>
      ${KIDS ? `<label class="chip line" style="min-height:44px;padding:0 14px;cursor:pointer"><input type="checkbox" id="f-ijaza" style="width:auto;min-height:0;margin:0"> Avec ijaza</label><button class="term" data-term="Ijaza" aria-label="Qu'est-ce qu'une ijaza ?" style="align-self:center">?</button>` : ''}
    </div>
    <div class="grid g2" id="list"></div>
    ${api.mode === 'demo' ? '<p class="small mut" style="margin-top:10px">Profils d\'exemple en mode démonstration.</p>' : ''}`;

  const draw = () => {
    const rows = list.filter(t => (!f.subj || (t.subjects || ['coran']).includes(f.subj)) && (!f.spec || t.specialties.includes(f.spec)) && (!f.lang || t.languages.includes(f.lang)) && (!f.gender || t.gender === f.gender) && (!f.ijaza || t.ijaza) && (!f.free || t.volunteer) && (f.aud !== 'adults' || t.teaches_adults !== false) && (f.aud !== 'children' || t.teaches_children !== false));
    $('#list', el).innerHTML = rows.length ? rows.map(t => {
      const slots = upcomingSlots(t.availability || [], 14).slice(0, 14);
      return `<article class="card tcard">
        <div class="head">${avatar(t.full_name, t.color, 60)}<div><h3 style="margin:0">${esc(t.full_name)}</h3>
          <div class="small mut">${esc(t.city || 'Sénégal')} · ${t.years_experience || 0} ans d'expérience</div>
          <div class="chips" style="margin-top:6px">${t.volunteer ? '<span class="chip warn">Bénévole · cours gratuits</span>' : ''}<span class="chip ok">✓ Identité vérifiée</span>${t.ijaza ? '<span class="chip warn">Ijaza</span>' : ''}${KIDS && t.teaches_children !== false ? '<span class="chip line">Enfants</span>' : ''}${KIDS && t.teaches_adults !== false ? '<span class="chip line">Adultes</span>' : ''}</div></div></div>
        <p style="margin:0">${esc(t.bio || '')}</p>
        <div class="chips">${(t.subjects || []).includes('akhdari') ? '<span class="chip ok">Coran + Al-Akhdari</span>' : ''}${t.specialties.map(s => `<span class="chip">${esc(SPEC[s] || s)}</span>`).join('')}${t.languages.map(l => `<span class="chip line">${esc(l)}</span>`).join('')}</div>
        <div><div class="small mut" style="margin-bottom:6px">Prochains créneaux (45 min)</div>
        <div class="slots">${slots.length ? slots.map(s => { const tk = taken.has(t.id + '|' + s); return `<button class="slot ${tk ? 'taken' : ''}" ${tk ? 'disabled aria-label="Déjà réservé"' : ''} data-t="${t.id}" data-at="${s}"><small>${esc(fDay(s, tz))}</small><b>${esc(fTime(s, tz))}</b><small>${esc(fTime(s, DAKAR))} Dakar</small></button>`; }).join('') : '<span class="mut small">Aucun créneau ces deux prochaines semaines.</span>'}</div></div>
      </article>`;
    }).join('') : `<div class="card">${empty('Aucun enseignant ne correspond', 'Essayez d\'élargir les filtres.')}</div>`;
  };
  draw();

  const bind = (id, k, prop = 'value') => $(id, el).addEventListener('change', e => { f[k] = e.target[prop]; draw(); });
  bind('#f-subj', 'subj'); bind('#f-spec', 'spec'); bind('#f-lang', 'lang'); bind('#f-gender', 'gender'); if (KIDS) bind('#f-ijaza', 'ijaza', 'checked'); bind('#f-aud', 'aud'); bind('#f-free', 'free', 'checked');
  $('#tz', el)?.addEventListener('change', e => { tz = e.target.value; draw(); });

  el.addEventListener('click', async e => {
    const s = e.target.closest('.slot:not(.taken)'); if (!s) return;
    if (!me) { sessionStorage.setItem('daara.after', '#/enseignants'); toast('Créez un compte pour réserver.'); return ctx.go('inscription'); }
    if (!['parent', 'student'].includes(me.role)) return toast('La réservation se fait depuis un compte élève.');
    const adult = me.role === 'student';
    let kids = await ctx.children();
    if (!kids.length) { if (adult) return toast('Profil élève introuvable.', 'bad'); const c = await addChildDialog(ctx); if (!c) return; kids = [c]; }
    const t = list.find(x => x.id === s.dataset.t), at = +s.dataset.at;
    if (adult ? t.teaches_adults === false : t.teaches_children === false) return toast(adult ? 'Cet enseignant ne donne des cours qu\'aux enfants.' : 'Cet enseignant ne donne des cours qu\'aux adultes.', 'bad');
    const res = await modal({
      title: 'Réserver ce cours',
      body: `<div class="row" style="margin-bottom:10px">${avatar(t.full_name, t.color, 44)}<div><b>${esc(t.full_name)}</b><div class="small mut">${esc(t.city)}</div></div></div>
        <div class="notice"><b>${esc(fLong(at, tz))} à ${esc(fTime(at, tz))}</b><br>${esc(fTime(at, DAKAR))} à Dakar pour l'enseignant · 45 minutes${t.volunteer ? '<br><b>Cours gratuit</b>, offert par une enseignante ou un enseignant bénévole.' : ''}</div>
        <label class="f ${adult ? 'hidden' : ''}" for="bk-c">Pour</label><select id="bk-c" class="${adult ? 'hidden' : ''}">${kids.map(k => `<option value="${k.id}" ${k.id === ctx.state.childId ? 'selected' : ''}>${esc(k.first_name)}</option>`).join('')}</select>
        ${(t.subjects || []).includes('akhdari') ? `<label class="f" for="bk-m">Matière</label><select id="bk-m"><option value="coran">Coran</option><option value="akhdari" ${f.subj === 'akhdari' || courseFor(kids.find(k => k.id === ctx.state.childId) || kids[0]) === 'akhdari' ? 'selected' : ''}>Al-Akhdari (fiqh)</option></select>` : ''}
        <label class="f" for="bk-s">Sourate à travailler (facultatif)</label><select id="bk-s"><option value="">Laisser l'enseignant choisir</option>${KIDS_PATH.map(n => SURAHS[n - 1]).map(x => `<option value="${x.num}">${x.num}. ${esc(x.name)}</option>`).join('')}</select>`,
      actions: [{ label: 'Annuler', value: null, ghost: true }, { label: 'Confirmer la réservation', value: ov => { const subject = ov.querySelector('#bk-m')?.value || 'coran'; return { child_id: ov.querySelector('#bk-c').value, subject, focus_surah: subject === 'coran' ? (+ov.querySelector('#bk-s').value || null) : null }; } }],
      onMount: ov => { const m = ov.querySelector('#bk-m'), s = ov.querySelector('#bk-s'); const sync = () => { const ak = m?.value === 'akhdari'; s.closest('select').hidden = ak; ov.querySelector('label[for="bk-s"]').hidden = ak; }; m?.addEventListener('change', sync); sync(); }
    });
    if (!res) return;
    try {
      await api.book({ teacher_id: t.id, starts_at: at, ...res });
      ctx.state.childId = res.child_id;
      confetti(); toast('Cours réservé ! Retrouvez-le dans votre tableau de bord.', 'good');
      ctx.go(adult ? 'eleve' : 'parent');
    } catch (x) { toast(x.message, 'bad'); if (/réservé/.test(x.message)) { taken.add(t.id + '|' + at); draw(); } }
  });
}
