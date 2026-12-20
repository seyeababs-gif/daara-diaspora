// Matière Al-Akhdari : sommaire des chapitres et lecture d'un chapitre (arabe + explication).
import { $, esc, toast, avatar, empty, confetti } from '../lib/dom.js';
import { AKH_PARTS, AKH_CHAPTERS, akhChapter, akhId, hasText, akhSegments, nextAkh, akhLink } from '../data/akhdari.js';
import { setPath } from '../lib/path.js';
import { ayahWords, ayahNum, selfLoupe } from '../lib/mushaf.js';
import { setQuest } from './kids.js';

export default async function akhdari(el, ctx, params) {
  const api = ctx.api, adult = ctx.me.role === 'student';
  setPath('akhdari');
  const learners = await ctx.children();
  if (!learners.length) { el.innerHTML = `<div class="card">${empty('Aucun apprenant', 'Ajoutez d\'abord un enfant depuis le tableau de bord.', '<a class="btn" href="#/parent">Tableau de bord</a>')}</div>`; return; }
  const who = learners.find(k => k.id === ctx.state.childId) || learners[0];
  const done = await api.lessons(who.id);
  const studied = AKH_CHAPTERS.filter(c => done[akhId(c.n)]?.passed).length;

  // ----- Sommaire -----
  if (params[0] == null || params[0] === '') {
    const nx = nextAkh(done);
    el.innerHTML = `
    <div class="page-head"><div><h2>Al-Akhdari</h2><p class="mut">Le fiqh malikite de base : la purification puis la prière, chapitre par chapitre.</p></div>
      <a class="btn ghost" href="#/parcours">Mon parcours</a></div>
    ${!adult && learners.length > 1 ? `<div class="kids-tabs">${learners.map(k => `<button class="kid-tab ${k.id === who.id ? 'on' : ''}" data-kid="${k.id}">${avatar(k.first_name, k.avatar_color, 36)}${esc(k.first_name)}</button>`).join('')}</div>` : ''}
    <div class="next-card alluwa" style="margin-bottom:16px">
      <span style="opacity:.85">${studied} chapitre${studied > 1 ? 's' : ''} étudié${studied > 1 ? 's' : ''} sur ${AKH_CHAPTERS.length}</span>
      ${nx ? `<div class="big">${esc(nx.title)}</div><div style="opacity:.92">${esc(AKH_PARTS[nx.part])} · pages ${esc(nx.pages)} du livre</div>
        <div class="row" style="margin-top:14px"><a class="btn acc" href="#/akhdari/${nx.n}">${studied ? 'Continuer' : 'Commencer'}</a></div>`
      : '<div class="big">MashaAllah !</div><div style="opacity:.92">Tous les chapitres sont étudiés. Révisez-les avec votre enseignant.</div>'}
    </div>
    <p class="notice">L'Akhdari s'étudie avec un enseignant : le texte est très concis et demande des explications. Les leçons ici servent à préparer et à réviser les cours.</p>
    ${AKH_PARTS.map((p, pi) => `<div class="card" style="margin-top:12px"><h3>${esc(p)}</h3><div class="list">${AKH_CHAPTERS.filter(c => c.part === pi).map(c => {
      const d = done[akhId(c.n)]?.passed;
      return `<div class="row between"><div class="row"><span class="avatar" style="--c:${d ? 'var(--gd)' : nx?.n === c.n ? 'var(--acc)' : 'var(--sand)'};--s:38px;color:${d || nx?.n === c.n ? '#fff' : 'var(--mut)'}">${d ? '✓' : c.n || 'I'}</span>
        <div><b>${esc(c.title)}</b><div class="small mut">Pages ${esc(c.pages)} · ${c.ar?.length || 0} phrase${(c.ar?.length || 0) > 1 ? 's' : ''}</div></div></div>
        <a class="btn ${nx?.n === c.n ? '' : 'ghost'} sm" href="#/akhdari/${c.n}">${d ? 'Relire' : 'Ouvrir'}</a></div>`;
    }).join('')}</div></div>`).join('')}`;
    el.addEventListener('click', e => { const k = e.target.closest('[data-kid]'); if (k) { ctx.state.childId = k.dataset.kid; ctx.go('akhdari'); } });
    return;
  }

  // ----- Lecture d'un chapitre -----
  const c = akhChapter(params[0]);
  if (!c) return ctx.go('akhdari');
  const prev = akhChapter(c.n - 1), next = akhChapter(c.n + 1), d = done[akhId(c.n)]?.passed;
  el.innerHTML = `<div class="play">
    <div class="row between" style="margin-bottom:12px"><a class="btn ghost sm" href="#/akhdari">← Sommaire</a><span class="small mut">${esc(AKH_PARTS[c.part])} · chapitre ${c.n || 'd\'introduction'}</span></div>
    <div class="card path-head" style="background:var(--gd);color:#fff;border:0"><span class="small" style="opacity:.8">Al-Akhdari · pages ${esc(c.pages)} du livre</span><h2 style="margin:2px 0 0">${esc(c.title)}</h2></div>
    ${hasText(c) ? `
      <div class="board alluwa" style="margin-top:12px">
        <div class="mushaf ar akh-text" id="tx">${akhSegments(c).map((s, i) => {
          const h = (c.heads || []).find(x => x[0] === i);
          return `${h ? `<div class="akh-h"><span>${esc(h[1])}</span><small>${esc(h[2])}</small></div>` : ''}<span class="ay" data-i="${i}">${ayahWords(s)} ${ayahNum((c.from || 1) + i)}</span>`;
        }).join(' ')}</div>
        <p class="small" style="margin:8px 0 0;color:#7a6233;position:relative">Touchez un mot pour voir ses lettres.</p>
        <div class="loupe" id="lp" hidden></div>
      </div>
      <div class="card" style="margin-top:12px"><h3>Explication</h3>${(c.fr || []).map(p => `<p>${esc(p)}</p>`).join('')}
        <div class="row" style="gap:8px;flex-wrap:wrap;margin:6px 0"><a class="btn ghost sm" href="${akhLink(c)}" target="_blank" rel="noopener">Lire la traduction française ↗</a></div>
        ${c.review ? '<p class="small mut" style="margin:0">Texte et explication à faire valider par un enseignant avant le lancement.</p>' : ''}</div>`
    : `<div class="card" style="margin-top:12px">${empty('Texte bientôt en ligne', `Ce chapitre se trouve aux pages ${c.pages} du livre. Votre enseignant l'étudie avec vous en classe ; le texte et son explication seront ajoutés ici.`)}<p style="text-align:center;margin:0"><a class="btn ghost sm" href="${akhLink(c)}" target="_blank" rel="noopener">Lire la traduction française ↗</a></p></div>`}
    <div class="row between" style="margin-top:14px">
      ${prev ? `<a class="btn ghost" href="#/akhdari/${prev.n}">← Précédent</a>` : '<span></span>'}
      <button class="btn ${d ? 'soft' : ''}" id="done">${d ? '✓ Chapitre étudié' : 'J\'ai étudié ce chapitre'}</button>
      ${next ? `<a class="btn ghost" href="#/akhdari/${next.n}">Suivant →</a>` : '<span></span>'}
    </div></div>`;
  if (hasText(c)) selfLoupe($('#tx', el), $('#lp', el), i => akhSegments(c)[i ?? 0]);
  $('#done', el).onclick = async () => {
    if (d) return toast('Déjà noté comme étudié.');
    await api.saveLesson(who.id, akhId(c.n), 100, true); setQuest(who.id, 'lecon');
    await api.bump(who.id, { stars: 5 }); confetti();
    toast('Chapitre noté comme étudié.', 'good');
    ctx.go(next ? `akhdari/${next.n}` : 'akhdari');
  };
}
