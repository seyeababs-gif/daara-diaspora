// Espace enfant : niveau, quêtes du jour, jeux et badges.
import { $, esc, avatar, empty } from '../lib/dom.js';
import { surah, KIDS_PATH, JUZ_AMMA } from '../data/surahs.js';
import { isDue } from '../lib/srs.js';
import { levelOf, levelArt, computeBadges } from '../lib/rewards.js';
import { COURSES, courseFor, nextLesson } from '../data/lessons.js';
import { setPath } from '../lib/path.js';

export const GAMES = [
  { id: 'memoriser', title: 'Mémorise une sourate', desc: 'Le guide t\'aide verset par verset : écoute, lis, récite de mémoire, enchaîne.', color: 'linear-gradient(150deg,#2c6e91,#4f93b8)', icon: '<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M12 3a6 6 0 016 6c0 3-2 4-2 6H8c0-2-2-3-2-6a6 6 0 016-6z"/><path d="M9 18h6M10 21h4"/></svg>' },
  { id: 'ecoute', title: 'Écoute et répète', desc: 'Le récitateur lit chaque verset plusieurs fois. Répète après lui !', color: 'linear-gradient(150deg,#0e4d3c,#2f7d5a)', icon: '<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M4 14v-2a8 8 0 0116 0v2"/><rect x="3" y="14" width="4" height="6" rx="2"/><rect x="17" y="14" width="4" height="6" rx="2"/></svg>' },
  { id: 'ordre', title: 'Remets dans l\'ordre', desc: 'Les versets sont mélangés. Touche-les dans le bon ordre.', color: 'linear-gradient(150deg,#c8553d,#e07a5f)', icon: '<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01" stroke-width="3" stroke-linecap="round"/></svg>' },
  { id: 'suivant', title: 'Le verset suivant', desc: 'Lis un verset et trouve celui qui vient juste après.', color: 'linear-gradient(150deg,#6b4fa0,#8f74c4)', icon: '<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>' },
  { id: 'enregistre', title: 'Enregistre-toi', desc: 'Récite et envoie ton enregistrement à ton enseignant.', color: 'linear-gradient(150deg,#b07a00,#e0a526)', icon: '<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg>' }
];

export const questKey = id => `daara.quest.${id}.${new Date().toDateString()}`;
export const getQuests = id => { try { return JSON.parse(localStorage.getItem(questKey(id)) || '{}'); } catch (e) { return {}; } };
export const setQuest = (id, k) => { const q = getQuests(id); q[k] = true; try { localStorage.setItem(questKey(id), JSON.stringify(q)); } catch (e) { /* */ } };

export default async function kids(el, ctx) {
  const api = ctx.api;
  const list = await ctx.children();
  if (!list.length) { el.innerHTML = `<div class="card" style="margin-top:20px">${empty('Pas encore d\'enfant', 'Ajoutez votre enfant depuis le tableau de bord.', '<a class="btn" href="#/parent">Tableau de bord</a>')}</div>`; return; }
  const kid = list.find(k => k.id === ctx.state.childId) || list[0];
  const [memo, rw, lessons] = await Promise.all([api.memorization(kid.id), api.rewards(kid.id), api.lessons(kid.id)]);
  setPath(courseFor(kid));
  const cid = courseFor(kid), course = COURSES[cid], nxl = course ? nextLesson(cid, lessons) : null;
  const items = Object.values(memo), mem = items.filter(m => m.state === 'memorized');
  const due = mem.filter(m => isDue(m));
  const current = items.find(m => m.state === 'learning')?.surah || KIDS_PATH.find(n => !memo[n]) || 1;
  const lvl = levelOf(rw.stars);
  const q = getQuests(kid.id);
  const stats = { memorized: mem.length, memSet: new Set(mem.map(m => m.surah)), ammaDone: JUZ_AMMA.filter(n => memo[n]?.state === 'memorized').length, streak: rw.streak || 0, gamesWon: rw.games_won || 0, reviews: rw.reviews || 0, listened: rw.listened || 0 };
  const badges = computeBadges(stats);
  const quests = [
    ...(nxl ? [{ k: 'lecon', t: `Leçon du jour : ${nxl.title}`, href: `#/lecon/${nxl.id}` }] : []),
    { k: 'ecoute', t: `Écoute ${surah(current).name} en entier`, href: `#/jeu/ecoute/${current}` },
    { k: 'jeu', t: due.length ? `Révise ${surah(due[0].surah).name} en remettant les versets dans l'ordre` : 'Gagne une partie de « Remets dans l\'ordre »', href: `#/jeu/ordre/${due[0]?.surah || current}` },
    { k: 'suivant', t: 'Trouve 5 versets suivants', href: `#/jeu/suivant/${mem[0]?.surah || current}` }
  ];
  const doneCount = quests.filter(x => q[x.k] || (x.k === 'lecon' && Object.values(lessons).some(l => new Date(l.completed_at).toDateString() === new Date().toDateString()))).length;

  el.className = 'wrap kids-mode';
  el.innerHTML = `
  ${list.length > 1 ? `<div class="kids-tabs">${list.map(k => `<button class="kid-tab ${k.id === kid.id ? 'on' : ''}" data-kid="${k.id}">${avatar(k.first_name, k.avatar_color, 40)}${esc(k.first_name)}</button>`).join('')}</div>` : ''}
  <section class="kids-hero">
    <div class="tree">${levelArt(lvl.icon, 150)}</div>
    <div>
      <div style="opacity:.85">Salam ${esc(kid.first_name)} !</div>
      <div class="lvl">${esc(lvl.name)}</div>
      <div class="row" style="margin:10px 0"><span class="stars">★ ${rw.stars} étoiles</span><span class="stars">🔥 ${rw.streak || 0} jour${(rw.streak || 0) > 1 ? 's' : ''}</span></div>
      ${lvl.next ? `<div class="bar"><i style="width:${Math.round(lvl.progress * 100)}%"></i></div><div class="small" style="opacity:.85;margin-top:6px">Encore ${lvl.next.min - rw.stars} étoiles pour devenir ${esc(lvl.next.name)}</div>` : '<div class="small">Tu as atteint le plus haut niveau. MashaAllah !</div>'}
    </div>
  </section>

  <div class="grid g2" style="margin-top:18px">
    <div class="card">
      <div class="row between"><h3 style="margin:0">Mes quêtes du jour</h3><span class="chip ${doneCount === quests.length ? 'ok' : ''}">${doneCount}/${quests.length}</span></div>
      <div class="quests" style="margin-top:12px">${quests.map(x => { const dn = q[x.k] || (x.k === 'lecon' && Object.values(lessons).some(l => new Date(l.completed_at).toDateString() === new Date().toDateString())); return `<a class="quest ${dn ? 'done' : ''}" href="${x.href}" style="text-decoration:none;color:inherit"><span class="chk">${dn ? '✓' : ''}</span><span>${esc(x.t)}</span></a>`; }).join('')}</div>
    </div>
    <div class="card alluwa">
      <h3>Ma sourate du moment</h3>
      <div class="ar" style="font-size:44px;line-height:1.4;color:var(--g)">${surah(current).ar}</div>
      <p><b>${esc(surah(current).name)}</b> <span class="mut">· ${surah(current).ayahs} versets</span></p>
      <div class="row"><a class="btn" href="#/jeu/ecoute/${current}">Écouter</a><a class="btn ghost" href="#/ecoute/${current}">Écoute animée</a><a class="btn ghost" href="#/jeu/enregistre/${current}">M'enregistrer</a></div>
      ${due.length ? `<p class="notice" style="margin-top:14px">À réviser aujourd'hui : ${esc(due.map(m => surah(m.surah).name).join(', '))}</p>` : ''}
    </div>
  </div>

  ${cid === 'akhdari' ? `<a class="card" href="#/akhdari" style="display:flex;gap:16px;align-items:center;margin-top:18px;text-decoration:none;color:inherit;border:2px solid var(--acc)"><span class="ar" style="font-size:40px;line-height:1;color:var(--g)">ٱلْأَخْضَرِي</span><span style="flex:1"><b style="font-size:19px">Al-Akhdari</b><br><span class="mut">La purification et la prière, chapitre par chapitre</span></span><span class="btn">Ouvrir</span></a>` : ''}
  ${course ? `<a class="card" href="#/parcours" style="display:flex;gap:16px;align-items:center;margin-top:18px;text-decoration:none;color:inherit;border:2px solid var(--acc)">
    <span class="ar" style="font-size:54px;line-height:1;color:var(--g)">${cid === 'lecture' ? 'أ ب ت' : 'تَجْوِيد'}</span>
    <span style="flex:1"><b style="font-size:19px">${esc(course.name)}</b><br><span class="mut">${course.lessons.filter(l => lessons[l.id]?.passed).length} leçons réussies sur ${course.lessons.length}${nxl ? ' · prochaine : ' + esc(nxl.title) : ' · bravo, tout est fini !'}</span></span>
    <span class="btn">${nxl ? 'Continuer' : 'Revoir'}</span></a>` : ''}
  <h2 style="margin-top:28px">Jeux</h2>
  <div class="games">${GAMES.map(g => `<a class="game" href="#/jeu/${g.id}/${g.id === 'ordre' && due[0] ? due[0].surah : current}" style="background:${g.color};text-decoration:none">${g.icon}<div><h3>${esc(g.title)}</h3><span style="opacity:.9">${esc(g.desc)}</span></div></a>`).join('')}</div>

  <h2 style="margin-top:28px">Mes badges <span class="small mut">${badges.filter(b => b.unlocked).length}/${badges.length}</span></h2>
  <div class="grid g4" style="grid-template-columns:repeat(auto-fill,minmax(130px,1fr))">${badges.map((b, i) => `<div class="badge ${b.unlocked ? '' : 'locked'}"><span class="medal">${b.unlocked ? '★' : '?'}</span><b>${esc(b.name)}</b><span class="mut">${esc(b.desc)}</span></div>`).join('')}</div>`;

  el.addEventListener('click', e => { const k = e.target.closest('[data-kid]'); if (k) { ctx.state.childId = k.dataset.kid; ctx.go('enfant'); } });
}
