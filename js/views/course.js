// « Mon parcours » : le contenu s'adapte à l'objectif choisi.
// Lecture ou tajwid : leçons intégrées. Mémorisation : sourates du parcours et mémorisation guidée.
import { $, esc, toast, modal, avatar, empty } from '../lib/dom.js';
import { surah, JUZ_AMMA, KIDS_PATH } from '../data/surahs.js';
import { COURSES, courseFor, nextLesson, isPassed } from '../data/lessons.js';
import { GOALS } from '../config.js';
import { setPath, goalList, wireGoalList, goalChip, pathStrip } from '../lib/path.js';
import { dueCount, practicable } from './practice.js';
import { ESSENTIALS } from './student.js';
import { learnState, learnSteps } from '../lib/learn.js';
import { AKH_CHAPTERS, AKH_PARTS, akhId, nextAkh } from '../data/akhdari.js';

const MEMO_LISTS = { amma: () => [...JUZ_AMMA].reverse(), essentielles: () => ESSENTIALS, ijaza: () => KIDS_PATH };

export default async function course(el, ctx, params = []) {
  const api = ctx.api, adult = ctx.me.role === 'student';
  const learners = await ctx.children();
  if (!learners.length) { el.innerHTML = `<div class="card">${empty('Aucun apprenant', 'Ajoutez d\'abord un enfant depuis le tableau de bord.', '<a class="btn" href="#/parent">Tableau de bord</a>')}</div>`; return; }
  const who = learners.find(k => k.id === ctx.state.childId) || learners[0];
  ctx.state.childId = who.id;
  const [done, memo, plan] = await Promise.all([api.lessons(who.id), api.memorization(who.id), api.hifzPlan(who.id).catch(() => null)]);
  // « Lire le Coran » (étape 1) ouvre toujours les leçons de lecture, même si l'objectif choisi est la mémorisation.
  const saved = courseFor(who), toRead = params[0] === 'lire' && !['lecture', 'tajwid'].includes(saved);
  const goalId = toRead ? 'lecture' : saved;
  const LS = learnState(done, plan, !!MEMO_LISTS[saved]);
  const goal = GOALS.find(g => g.id === goalId) || GOALS[0];
  const isCourse = !!COURSES[goalId];
  if (!toRead) setPath(goalId);
  if (!adult) el.className = 'wrap kids-mode';

  const courseBlock = (cid, compact = false) => {
    const c = COURSES[cid], lessons = c.lessons, n = lessons.filter(l => isPassed(l.id, done)).length, nx = nextLesson(cid, done);
    const units = [...new Set(lessons.map(l => l.unit))];
    if (compact) return `<div class="card"><div class="row between"><b>${esc(c.name)}</b><span class="small mut">${n}/${lessons.length}</span></div><div class="bar g" style="margin:10px 0"><i style="width:${n / lessons.length * 100}%"></i></div><a class="btn soft block" href="#/lecon/${(nx || lessons[0]).id}">${nx ? (n ? 'Continuer' : 'Commencer') + ' : ' + esc(nx.title) : 'Revoir le cours'}</a></div>`;
    return units.map(u => `<div class="card" style="margin-bottom:12px"><h3>${esc(u)}</h3><div class="list">${lessons.filter(l => l.unit === u).map(l => {
      const d = isPassed(l.id, done) ? (done[l.id] || { passed: true, score: 100 }) : done[l.id], i = lessons.indexOf(l) + 1, cur = nx && nx.id === l.id;
      return `<div class="row between"><div class="row"><span class="avatar" style="--c:${d?.passed ? 'var(--gd)' : cur ? 'var(--acc)' : 'var(--sand)'};--s:38px;color:${d?.passed || cur ? '#fff' : 'var(--mut)'}">${d?.passed ? '✓' : i}</span><div><b>${esc(l.title)}</b>${d ? `<div class="small mut">Meilleur score : ${d.score} %</div>` : cur ? '<div class="small" style="color:var(--g)">Leçon suivante</div>' : ''}</div></div>
        <a class="btn ${cur ? '' : 'ghost'} sm" href="#/lecon/${l.id}">${d?.passed ? 'Revoir' : cur ? 'Commencer' : 'Ouvrir'}</a></div>`;
    }).join('')}</div></div>`).join('');
  };

  let hero, body, side;
  const akhDone = AKH_CHAPTERS.filter(c => done[akhId(c.n)]?.passed).length, akhNext = nextAkh(done);
  const akhCard = `<div class="card"><div class="row between"><b>Al-Akhdari</b><span class="small mut">${akhDone}/${AKH_CHAPTERS.length}</span></div><div class="bar g" style="margin:10px 0"><i style="width:${akhDone / AKH_CHAPTERS.length * 100}%"></i></div><a class="btn soft block" href="#/akhdari${akhNext ? '/' + akhNext.n : ''}">${akhNext ? (akhDone ? 'Continuer' : 'Commencer') + ' : ' + esc(akhNext.title) : 'Revoir les chapitres'}</a></div>`;
  if (goalId === 'akhdari') {
    hero = akhNext
      ? `<span style="opacity:.85">Chapitre ${akhNext.n || 'd\'introduction'} · ${esc(AKH_PARTS[akhNext.part])}</span><div class="big">${esc(akhNext.title)}</div><div style="opacity:.92">Préparez le chapitre avant le cours, puis révisez-le après avec les explications de votre enseignant.</div>
         <div class="row" style="margin-top:14px"><a class="btn acc" href="#/akhdari/${akhNext.n}">${akhDone ? 'Continuer' : 'Commencer'}</a><a class="btn ghost" href="#/akhdari">Tous les chapitres</a></div>`
      : `<span style="opacity:.85">Parcours terminé</span><div class="big">MashaAllah !</div><div style="opacity:.92">Tous les chapitres de l'Akhdari sont étudiés.</div>`;
    body = AKH_PARTS.map((p, pi) => `<div class="card" style="margin-bottom:12px"><h3>${esc(p)}</h3><div class="list">${AKH_CHAPTERS.filter(c => c.part === pi).map(c => { const d = done[akhId(c.n)]?.passed, cur = akhNext?.n === c.n; return `<div class="row between"><div class="row"><span class="avatar" style="--c:${d ? 'var(--gd)' : cur ? 'var(--acc)' : 'var(--sand)'};--s:38px;color:${d || cur ? '#fff' : 'var(--mut)'}">${d ? '✓' : c.n || 'I'}</span><b>${esc(c.title)}</b></div><a class="btn ${cur ? '' : 'ghost'} sm" href="#/akhdari/${c.n}">${d ? 'Relire' : 'Ouvrir'}</a></div>`; }).join('')}</div></div>`).join('');
    side = `<div class="card"><h3>Avec votre enseignant</h3><p class="small mut">L'Akhdari est très concis : chaque chapitre s'étudie en classe avec un enseignant, qui explique et donne des exemples. Réservez un cours en choisissant la matière « Al-Akhdari ».</p><a class="btn soft block" href="#/enseignants">Trouver un enseignant</a></div>${courseBlock('lecture', true)}`;
  } else if (isCourse) {
    const c = COURSES[goalId], nx = nextLesson(goalId, done), n = c.lessons.filter(l => isPassed(l.id, done)).length;
    hero = nx
      ? `<span style="opacity:.85">Leçon ${c.lessons.indexOf(nx) + 1} sur ${c.lessons.length} · ${esc(nx.unit)}</span><div class="big">${esc(nx.title)}</div><div style="opacity:.92">${esc(nx.intro)}</div>
         <div class="row" style="margin-top:14px"><a class="btn acc" href="#/lecon/${nx.id}">${n ? 'Continuer' : 'Commencer'} la leçon</a></div>`
      : `<span style="opacity:.85">Cours terminé</span><div class="big">MashaAllah !</div><div style="opacity:.92">Toutes les leçons de « ${esc(c.name)} » sont réussies. Vous savez lire : place à la mémorisation, une alluwa par jour.</div>
         <div class="row" style="margin-top:14px"><a class="btn acc" href="#/programme">Étape 2 : mémoriser</a>${goalId === 'lecture' ? '<button class="btn ghost" data-goal="tajwid">Approfondir : le tajwid</button>' : ''}</div>`;
    body = courseBlock(goalId);
    side = `<div class="card"><h3>Votre progression</h3><div class="stat"><b>${n}/${c.lessons.length}</b><span>leçons réussies</span></div><div class="bar g" style="margin-top:10px"><i style="width:${n / c.lessons.length * 100}%"></i></div>
      <p class="small mut" style="margin-top:12px">Chaque leçon se termine par un exercice : 70 % de bonnes réponses pour la valider. ${adult ? 'Votre enseignant' : 'L\'enseignant'} voit les leçons réussies et reprend en cours ce qui reste difficile.</p></div>
      ${goalId === 'tajwid' ? courseBlock('lecture', true) : courseBlock('tajwid', true)}${akhCard}`;
  } else {
    const list = MEMO_LISTS[goalId](), mem = n => memo[n]?.state === 'memorized';
    const nxt = list.find(n => memo[n]?.state === 'learning') || list.find(n => !mem(n));
    const d = list.filter(mem).length;
    const HG = { amma: 'amma', essentielles: 'essentielles', ijaza: 'coran' }[goalId] || 'amma';
    hero = plan
      ? `<span style="opacity:.85">Étape 2 · Mémoriser</span><div class="big">${adult ? 'Ma planche du jour' : 'Sa planche du jour'}</div>
         <div style="opacity:.92">Le programme guide chaque jour : écouter, mémoriser, réciter l'alluwa, puis la laver. Les révisions y sont aussi.</div>
         <div class="row" style="margin-top:14px"><a class="btn acc" href="#/programme">Ouvrir la planche</a></div>`
      : nxt ? `<span style="opacity:.85">Étape 2 · Mémoriser · ${d} sourate${d > 1 ? 's' : ''} sur ${list.length}</span><div class="big">${adult ? 'Créez votre programme' : 'Créez son programme'}</div>
         <div style="opacity:.92">Chaque jour, une alluwa à la bonne mesure : on l'écoute, on la mémorise, on la récite, puis on la lave. Le programme suit les révisions pour vous.</div>
         <div class="row" style="margin-top:14px"><a class="btn acc" href="#/programme/objectif/${HG}">Créer le programme</a></div>`
      : `<span style="opacity:.85">Parcours terminé</span><div class="big">MashaAllah !</div><div style="opacity:.92">Toutes les sourates du parcours sont mémorisées. Gardez-les avec les révisions du programme.</div>
         <div class="row" style="margin-top:14px"><a class="btn acc" href="#/programme">Mes révisions</a></div>`;
    body = `<div class="card"><h3>Les sourates du parcours</h3><div class="list">${list.slice(0, goalId === 'ijaza' ? 40 : list.length).map(n => {
      const m = memo[n], s = surah(n);
      return `<div class="row between"><div><b>${s.num}. ${esc(s.name)}</b> <span class="ar" style="font-size:20px">${s.ar}</span><div class="small mut">${s.ayahs} versets</div></div>
        <div class="row">${m?.state === 'memorized' ? '<span class="chip ok">Mémorisée</span>' : m?.state === 'learning' ? '<span class="chip warn">En cours</span>' : ''}${m?.state === 'memorized' ? `<a class="btn ghost sm" href="#/programme/revoir/${n}/1-${s.ayahs}">Réviser</a>` : ''}</div></div>`;
    }).join('')}${goalId === 'ijaza' ? '<p class="small mut">Les 40 premières étapes sont affichées. La carte complète est dans « Progression ».</p>' : ''}</div></div>`;
    side = `<div class="card"><h3>Les bases</h3><p class="small mut">Une mémorisation solide demande une lecture juste. Ces cours sont là si besoin.</p></div>${courseBlock('lecture', true)}${courseBlock('tajwid', true)}${akhCard}`;
  }

  el.innerHTML = `
  <div class="page-head"><div><h2>${adult ? 'Apprendre' : 'Apprendre · ' + esc(who.first_name)}</h2><p class="mut">${esc(goal.desc)} <button class="term" data-term="${{ lecture: 'Qaïda', tajwid: 'Tajwid', amma: 'Juz Amma', essentielles: 'Sourate', ijaza: 'Ijaza', akhdari: 'Akhdari' }[goalId]}" aria-label="Explication">?</button></p></div>
    </div>
  ${learnSteps(LS, { adult, here: MEMO_LISTS[goalId] ? 'memo' : 'lire' })}
  ${pathStrip(goalId)}
  ${practicable(done).length ? `<a class="card drill-card" href="#/entrainement"><span class="drill-ic">🎯</span><div><b>Réviser mes leçons · 5 min</b><div class="small mut">Questions mélangées de vos leçons réussies${dueCount(who.id) ? ` · <b>${dueCount(who.id)} à revoir</b>` : ''}</div></div><span aria-hidden="true">›</span></a>` : ''}
  ${!adult && learners.length > 1 ? `<div class="kids-tabs">${learners.map(k => `<button class="kid-tab ${k.id === who.id ? 'on' : ''}" data-kid="${k.id}">${avatar(k.first_name, k.avatar_color, 36)}${esc(k.first_name)}</button>`).join('')}</div>` : ''}
  <div class="next-card" style="margin-bottom:16px">${hero}</div>
  <div class="dash"><div>${body}</div><div class="stack">${side}</div></div>`;

  el.addEventListener('click', async e => {
    const k = e.target.closest('[data-kid]'); if (k) { ctx.state.childId = k.dataset.kid; return ctx.go('parcours'); }
    const g0 = e.target.closest('[data-goal]'); if (g0) { await api.updateChild(who.id, { goal: g0.dataset.goal }); toast('Parcours mis à jour.', 'good'); return ctx.go('parcours'); }
    if (e.target.closest('#goal')) {
      const g = await modal({
        title: adult ? 'Choisir mon parcours' : `Parcours de ${who.first_name}`,
        body: `<div id="gl">${goalList(goalId)}</div>`,
        onMount: ov => wireGoalList(ov.querySelector('#gl')),
        actions: [{ label: 'Annuler', value: null, ghost: true }, { label: 'Valider', value: ov => ov.querySelector('[name=g]:checked')?.value }]
      });
      if (g && g !== goalId) { await api.updateChild(who.id, { goal: g }); toast('Parcours mis à jour.', 'good'); ctx.go('parcours'); }
    }
  });
}
