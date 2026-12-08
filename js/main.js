// Point d'entrée : routeur, en-tête selon le rôle, contexte partagé entre les vues.
import { api } from './store.js';
import { $, esc, toast, avatar } from './lib/dom.js';
import { guessTz } from './lib/time.js';
import { CONFIG } from './config.js';

const ROUTES = {
  '': () => import('./views/home.js'),
  'connexion': () => import('./views/auth.js'),
  'inscription': () => import('./views/auth.js'),
  'parent': () => import('./views/parent.js'),
  'enseignants': () => import('./views/teachers.js'),
  'classe': () => import('./views/classroom.js'),
  'progression': () => import('./views/progress.js'),
  'enfant': () => import('./views/kids.js'),
  'eleve': () => import('./views/student.js'),
  'parcours': () => import('./views/course.js'),
  'lecon': () => import('./views/lesson.js'),
  'jeu': () => import('./views/games.js'),
  'enseignant': () => import('./views/teacher.js'),
  'profil-enseignant': () => import('./views/teacher-profile.js'),
  'admin': () => import('./views/admin.js'),
  'compte': () => import('./views/account.js')
};
const ACCESS = { parent: ['parent', 'admin'], eleve: ['student'], parcours: ['parent', 'student'], lecon: ['parent', 'student'], progression: ['parent', 'teacher', 'admin', 'student'], enfant: ['parent'], jeu: ['parent', 'student'], enseignant: ['teacher'], 'profil-enseignant': ['teacher'], admin: ['admin'], classe: ['parent', 'teacher', 'admin', 'student'], compte: ['parent', 'teacher', 'admin', 'student'] };
const NAV = {
  parent: [['parent', 'Tableau de bord'], ['parcours', 'Leçons'], ['enseignants', 'Enseignants'], ['progression', 'Progression'], ['enfant', 'Espace enfant'], ['compte', 'Compte']],
  student: [['eleve', 'Mon espace'], ['parcours', 'Mon parcours'], ['enseignants', 'Enseignants'], ['progression', 'Ma progression'], ['compte', 'Compte']],
  teacher: [['enseignant', 'Mes séances'], ['progression', 'Suivi des élèves'], ['profil-enseignant', 'Mon profil'], ['compte', 'Compte']],
  admin: [['admin', 'Administration'], ['enseignants', 'Enseignants'], ['compte', 'Compte']]
};
export const HOME = { parent: 'parent', student: 'eleve', teacher: 'enseignant', admin: 'admin' };

const state = {
  get childId() { try { return localStorage.getItem('daara.child'); } catch (e) { return null; } },
  set childId(v) { try { localStorage.setItem('daara.child', v); } catch (e) { /* */ } }
};

const ctx = {
  api, state, me: null, CONFIG,
  get tz() { return ctx.me?.timezone || guessTz(); },
  go: path => { if (location.hash === '#/' + path) route(); else location.hash = '#/' + path; },
  refreshMe: async () => { ctx.me = await api.me(); renderChrome(); },
  async children() {
    const list = await api.children();
    if (list.length && !list.some(c => c.id === state.childId)) state.childId = list[0].id;
    return list;
  }
};

let cleanup = null;

function renderChrome(active = '') {
  const me = ctx.me;
  $('#nav').innerHTML = me ? NAV[me.role].map(([p, l]) => `<a href="#/${p}" class="${active === p ? 'on' : ''}">${esc(l)}</a>`).join('') :
    `<a href="#/" class="${active === '' ? 'on' : ''}">Accueil</a><a href="#/enseignants" class="${active === 'enseignants' ? 'on' : ''}">Nos enseignants</a>`;
  $('#user').innerHTML = me
    ? `${avatar(me.full_name, '#e0a526', 34)}<span class="name small">${esc(me.full_name.split(' ')[0])}</span><button class="btn ghost sm" id="logout">Déconnexion</button>`
    : `<a class="btn ghost sm" href="#/connexion" style="color:#fff;border-color:#ffffff40">Connexion</a><a class="btn acc sm" href="#/inscription">Essai gratuit</a>`;
  $('#logout')?.addEventListener('click', async () => { await api.signOut(); ctx.me = null; ctx.go(''); toast('À bientôt !'); });
  $('#demo-bar').innerHTML = api.mode === 'demo'
    ? `<div class="demo-bar">Mode démonstration : les données restent dans ce navigateur. <button id="reset-demo">Réinitialiser</button></div>` : '';
  $('#reset-demo')?.addEventListener('click', async () => { await api.resetDemo(); await api.signOut(); ctx.me = null; ctx.go(''); toast('Démonstration réinitialisée.'); });
}

async function route() {
  const [name = '', ...params] = location.hash.replace(/^#\/?/, '').split('/');
  const key = ROUTES[name] ? name : '';
  if (cleanup) { try { cleanup(); } catch (e) { /* */ } cleanup = null; }
  // Nouvel élément à chaque page : les écouteurs de la page précédente disparaissent avec l'ancien.
  const old = $('#app'), el = old.cloneNode(false);
  old.replaceWith(el);
  if (ACCESS[key] && (!ctx.me || !ACCESS[key].includes(ctx.me.role))) {
    if (!ctx.me) { sessionStorage.setItem('daara.after', location.hash); return ctx.go('connexion'); }
    return ctx.go(HOME[ctx.me.role]);
  }
  if (key === '' && ctx.me) return ctx.go(HOME[ctx.me.role]);
  renderChrome(key);
  el.className = 'wrap';
  el.innerHTML = '<div class="spinner" aria-label="Chargement"></div>';
  try {
    const mod = await ROUTES[key]();
    cleanup = (await mod.default(el, ctx, params, name)) || null;
  } catch (e) {
    console.error(e);
    el.innerHTML = `<div class="card" style="margin-top:20px"><h3>Un problème est survenu</h3><p class="mut">${esc(e.message)}</p><button class="btn" id="reload">Recharger</button></div>`;
    el.querySelector('#reload').addEventListener('click', () => location.reload());
  }
  window.scrollTo(0, 0);
}

(async () => {
  try { await api.init(); ctx.me = await api.me(); }
  catch (e) { console.error(e); toast('Connexion au serveur impossible, réessayez.', 'bad'); }
  addEventListener('hashchange', route);
  route();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
