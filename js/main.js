// Point d'entrée : routeur, en-tête selon le rôle, contexte partagé entre les vues.
import { api } from './store.js';
import { $, esc, toast, avatar, loader } from './lib/dom.js';
import { guessTz } from './lib/time.js';
import { CONFIG, hasBackend, setDemo } from './config.js';
import { applyBigText, showGlossary } from './lib/help.js';
import { setPath, restorePath } from './lib/path.js';
import { startI18n, LANG, setLang } from './lib/i18n.js';
import { nudge, guestNudge } from './lib/install.js';
import { startAlluwa } from './lib/alluwa.js';

const ROUTES = {
  '': () => import('./views/home.js'),
  'connexion': () => import('./views/auth.js'),
  'inscription': () => import('./views/auth.js'),
  'parent': () => import('./views/parent.js'),
  'enseignants': () => import('./views/teachers.js'),
  'cours': () => import('./views/teachers.js'),
  'direct': () => import('./views/feed.js'),
  'classe': () => import('./views/classroom.js'),
  'progression': () => import('./views/progress.js'),
  'enfant': () => import('./views/kids.js'),
  'eleve': () => import('./views/student.js'),
  'parcours': () => import('./views/course.js'),
  'programme': () => import('./views/programme.js'),
  'lecon': () => import('./views/lesson.js'),
  'entrainement': () => import('./views/practice.js'),
  'reciter': () => import('./views/recite.js'),
  'live': () => import('./views/live.js'),
  'akhdari': () => import('./views/akhdari.js'),
  'ecoute': () => import('./views/listen.js'),
  'jeu': () => import('./views/games.js'),
  'enseignant': () => import('./views/teacher.js'),
  'profil-enseignant': () => import('./views/teacher-profile.js'),
  'admin': () => import('./views/admin.js'),
  'compte': () => import('./views/account.js'),
  'aide': () => import('./views/help.js')
};
const ACCESS = { parent: ['parent', 'admin'], eleve: ['student'], parcours: ['parent', 'student'], programme: ['parent', 'student'], lecon: ['parent', 'student'], entrainement: ['parent', 'student'], live: ['teacher', 'admin'], akhdari: ['parent', 'student'], progression: ['parent', 'teacher', 'admin', 'student'], enfant: ['parent'], jeu: ['parent', 'student'], enseignant: ['teacher'], 'profil-enseignant': ['teacher'], admin: ['admin'], classe: ['parent', 'teacher', 'admin', 'student'], compte: ['parent', 'teacher', 'admin', 'student'] };
const NAV = {
  parent: [['parent', 'Tableau de bord'], ['parcours', 'Apprendre'], ['ecoute', 'Écoute animée'], ['enseignants', 'Enseignants'], ['progression', 'Progression'], ['enfant', 'Espace enfant'], ['compte', 'Compte']],
  student: [['eleve', 'Accueil'], ['enseignants', 'Avec un enseignant'], ['ecoute', 'Écouter'], ['parcours', 'Apprendre'], ['compte', 'Compte']],
  teacher: [['enseignant', 'Séances'], ['progression', 'Élèves'], ['profil-enseignant', 'Mes cours'], ['live', 'Live TikTok'], ['ecoute', 'Écoute'], ['compte', 'Compte']],
  admin: [['admin', 'Administration'], ['enseignants', 'Enseignants'], ['compte', 'Compte']]
};
// Barre d'onglets en bas de l'écran sur téléphone : 4 ou 5 destinations, avec icônes.
const IC = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z"/>',
  book: '<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M4 19V5"/>',
  star: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.6c2.6.2 4.6 1.9 5.3 5.4"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.4 4.2-6.5 8-6.5s7 2.1 8 6.5"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>',
  listen: '<path d="M4 15v-3a8 8 0 0116 0v3"/><rect x="3" y="14" width="5" height="7" rx="2"/><rect x="16" y="14" width="5" height="7" rx="2"/>'
};
const TABS = {
  parent: [['parent', 'Accueil', 'home'], ['parcours', 'Apprendre', 'book'], ['ecoute', 'Écouter', 'listen'], ['enfant', 'Enfant', 'star'], ['enseignants', 'Cours', 'people'], ['compte', 'Compte', 'user']],
  student: [['eleve', 'Accueil', 'home'], ['enseignants', 'Enseignants', 'people'], ['ecoute', 'Écouter', 'listen'], ['parcours', 'Apprendre', 'book'], ['compte', 'Compte', 'user']],
  teacher: [['enseignant', 'Séances', 'cal'], ['progression', 'Élèves', 'chart'], ['ecoute', 'Écouter', 'listen'], ['profil-enseignant', 'Profil', 'user'], ['aide', 'Aide', 'book']],
  admin: [['admin', 'Admin', 'shield'], ['enseignants', 'Enseignants', 'people'], ['compte', 'Compte', 'user']],
  guest: [['', 'Accueil', 'home'], ['enseignants', 'Enseignants', 'people'], ['ecoute', 'Écouter', 'listen'], ['parcours', 'Apprendre', 'book'], ['connexion', 'Connexion', 'key']]
};

export const HOME = { parent: 'parent', student: 'eleve', teacher: 'enseignant', admin: 'admin' };

const state = {
  get childId() { try { return localStorage.getItem('daara.child'); } catch (e) { return null; } },
  set childId(v) { try { localStorage.setItem('daara.child', v); } catch (e) { /* */ } }
};

restorePath();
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
  document.body.classList.toggle('authed', !!me);
  $('#nav').innerHTML = me ? NAV[me.role].map(([p, l]) => `<a href="#/${p}" class="${active === p ? 'on' : ''}">${esc(l)}</a>`).join('') :
    `<a href="#/" class="${active === '' ? 'on' : ''}">Accueil</a><a href="#/ecoute" class="${active === 'ecoute' ? 'on' : ''}">Écoute animée</a><a href="#/enseignants" class="${active === 'enseignants' ? 'on' : ''}">Nos enseignants</a>`;
  $('#user').innerHTML = me
    ? `<button class="lang-btn" id="lang-btn" type="button" data-noi18n aria-label="${LANG === 'en' ? 'Passer en français' : 'Switch to English'}" title="${LANG === 'en' ? 'Français' : 'English'}">${LANG === 'en' ? 'FR' : 'EN'}</button><a class="help-btn" id="help-btn" href="#/aide" aria-label="Aide" title="Aide">?</a>${avatar(me.full_name, '#e0a526', 34)}<span class="name small">${esc(me.full_name.split(' ')[0])}</span><button class="btn ghost sm" id="logout">Déconnexion</button>`
    : `<button class="lang-btn" id="lang-btn" type="button" data-noi18n aria-label="${LANG === 'en' ? 'Passer en français' : 'Switch to English'}" title="${LANG === 'en' ? 'Français' : 'English'}">${LANG === 'en' ? 'FR' : 'EN'}</button><a class="help-btn" id="help-btn" href="#/aide" aria-label="Aide" title="Aide">?</a>${CONFIG.DESIGN_MODE ? '<a class="btn acc sm" href="#/connexion">Entrer</a>' : '<a class="btn ghost sm g-login" href="#/connexion" style="color:#fff;border-color:#ffffff40">Connexion</a><a class="btn acc sm" href="#/inscription">S\'inscrire</a>'}`;
  let tb = $('#tabbar'); if (!tb) { tb = document.createElement('nav'); tb.id = 'tabbar'; tb.className = 'tabbar'; tb.setAttribute('aria-label', 'Navigation'); document.body.appendChild(tb); }
  tb.innerHTML = TABS[me ? me.role : 'guest'].map(([p, l, i]) => `<a href="#/${p}" class="${active === p ? 'on' : ''} ${p === 'ecoute' ? 'tab-main' : ''}"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${IC[i]}</svg><span>${esc(l)}</span></a>`).join('');
  $('#help-btn')?.classList.toggle('on', active === 'aide');
  $('#lang-btn')?.addEventListener('click', () => setLang(LANG === 'en' ? 'fr' : 'en'));
  $('#logout')?.addEventListener('click', async () => { await api.signOut(); ctx.me = null; ctx.go(''); toast('À bientôt !'); });
  $('#demo-bar').innerHTML = api.mode === 'demo'
    ? (CONFIG.DESIGN_MODE
      ? `<div class="demo-bar"><span class="db-long">Version de conception : accès libre sans mot de passe, données d'exemple gardées dans ce navigateur.</span><span class="db-short">Version de conception · données d'exemple</span> ${me ? '<button id="switch-role">Changer d\'espace</button>' : ''}<button id="reset-demo">Réinitialiser</button></div>`
      : `<div class="demo-bar">Mode démonstration : les données restent dans ce navigateur. <button id="reset-demo">Réinitialiser</button>${hasBackend() ? '<button id="quit-demo">Quitter la démonstration</button>' : ''}</div>`) : '';
  $('#switch-role')?.addEventListener('click', async () => { await api.signOut(); ctx.me = null; ctx.go('connexion'); });
  // Administrateur : il passe d'un espace à l'autre (administration, enseignant, élève).
  if (me?.admin && api.mode !== 'demo') {
    const SP = [['admin', '🛡️ Administration'], ['teacher', '🧑‍🏫 Enseignant'], ['student', '📖 Élève']];
    $('#demo-bar').innerHTML = `<div class="space-bar" role="tablist" aria-label="Espace">${SP.map(([k, l]) => `<button type="button" role="tab" data-space="${k}" class="${me.role === k ? 'on' : ''}" aria-selected="${me.role === k}">${l}</button>`).join('')}</div>`;
    $('#demo-bar').querySelectorAll('[data-space]').forEach(b => b.addEventListener('click', async () => {
      if (b.dataset.space === me.role) return;
      api.setSpace(b.dataset.space); ctx.me = await api.me(); ctx.go(HOME[ctx.me.role]); if (location.hash === '#/' + HOME[ctx.me.role]) route();
    }));
  }
  $('#quit-demo')?.addEventListener('click', async () => { await api.signOut(); setDemo(false); });
  $('#reset-demo')?.addEventListener('click', async () => { await api.resetDemo(); await api.signOut(); ctx.me = null; ctx.go(''); toast('Démonstration réinitialisée.'); });
}

// Une page peut demander confirmation avant d'être quittée (ex. la classe : l'appel serait coupé).
// ctx.leaveGuard = async () => true/false ; remis à zéro à chaque changement de page.
// Chaque entrée d'historique porte un numéro : si l'on refuse de quitter, on annule le déplacement
// (retour ou avance) au lieu d'empiler des doublons dans l'historique.
let lastHash = location.hash, guarding = false, ignoreNext = false, idx = history.state?.i ?? 0;
async function route() {
  document.querySelectorAll('.overlay').forEach(o => o.remove());   // une fenêtre ouverte ne suit pas sur la page suivante
  if (ignoreNext) { ignoreNext = false; if (location.hash === lastHash) return; }
  const st = history.state;
  if (ctx.leaveGuard && !guarding && location.hash !== lastHash) {
    guarding = true;
    const ok = await ctx.leaveGuard().catch(() => true);
    guarding = false;
    if (!ok) {
      ignoreNext = true;
      if (st?.i == null || st.i > idx) history.back();   // lien ou avance : on revient
      else history.forward();                             // retour arrière : on revient en avant
      return;
    }
    ctx.leaveGuard = null;
  }
  idx = st?.i ?? idx + 1;
  try { history.replaceState({ ...(history.state || {}), i: idx }, ''); } catch (e) { /* */ }
  lastHash = location.hash; ctx.leaveGuard = null;
  const [name = '', ...params] = location.hash.replace(/^#\/?/, '').split('/');
  const key = ROUTES[name] ? name : '';
  if (cleanup) { try { cleanup(); } catch (e) { /* */ } cleanup = null; }
  // Nouvel élément à chaque page : les écouteurs de la page précédente disparaissent avec l'ancien.
  const old = $('#app'), el = old.cloneNode(false);
  old.replaceWith(el);
  if (ACCESS[key] && (!ctx.me || !(ACCESS[key].includes(ctx.me.role) || (ctx.me.admin && key === 'admin')))) {
    if (!ctx.me) { sessionStorage.setItem('daara.after', location.hash); return ctx.go('connexion'); }
    return ctx.go(HOME[ctx.me.role]);
  }
  if (key === '' && ctx.me) return ctx.go(HOME[ctx.me.role]);
  if (!CONFIG.DESIGN_MODE) { if (ctx.me) setTimeout(nudge, 4000); else guestNudge(); }
  if (!ctx.me || !['parent', 'student'].includes(ctx.me.role)) setPath(null);
  renderChrome({ cours: 'enseignants', programme: 'parcours', lecon: 'parcours', entrainement: 'parcours', akhdari: 'parcours' }[key] || key);
  el.className = 'wrap';
  el.innerHTML = loader();
  try {
    const mod = await ROUTES[key]();
    cleanup = (await mod.default(el, ctx, params, name)) || null;
  } catch (e) {
    console.error(e);
    el.innerHTML = `<div class="card" style="margin-top:20px"><h3>Un problème est survenu</h3><p class="mut">${esc(e.message)}</p><button class="btn" id="reload">Recharger</button></div>`;
    el.querySelector('#reload').addEventListener('click', () => location.reload());
  }
  window.scrollTo(0, 0);
  bootDone();
}
// Écran de démarrage (même logo, même anneau que partout) : il s'efface dès que la première page est prête.
function bootDone() { const b = document.getElementById('boot'); if (!b || b.dataset.out) return; b.dataset.out = '1'; b.classList.add('out'); setTimeout(() => b.remove(), 400); }
setTimeout(bootDone, 10000);

// Mise à jour discrète d'un tableau de bord : la page est refaite en coulisse, et ne remplace l'ancienne
// que si quelque chose a changé — sans écran de chargement, sans remonter en haut de la page.
let softBusy = false;
async function softRefresh() {
  if (softBusy) return; softBusy = true;
  const hash = location.hash, [name = '', ...params] = hash.replace(/^#\/?/, '').split('/');
  const old = $('#app'), el = old.cloneNode(false);
  el.hidden = true; old.after(el);
  try {
    const mod = await ROUTES[name]();
    const clean = (await mod.default(el, ctx, params, name)) || null;
    const same = el.innerHTML === old.innerHTML;
    if (location.hash !== hash || same || !document.contains(old) || !calmNow()) { try { clean?.(); } catch (e) { /* */ } el.remove(); return; }
    const y = window.scrollY;
    if (cleanup) { try { cleanup(); } catch (e) { /* */ } }
    cleanup = clean; el.hidden = false; old.remove(); window.scrollTo(0, y);
  } catch (e) { el.remove(); }
  finally { softBusy = false; }
}
const calmNow = () => !document.querySelector('.overlay') && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);

applyBigText();
// Filet de sécurité : une erreur inattendue affiche un message clair au lieu de bloquer en silence.
let lastErr = 0;
const oops = err => {
  console.error(err);
  if (/play\(\)|NotAllowedError|AbortError|Failed to fetch dynamically/i.test(String(err?.message || err))) return;
  if (Date.now() - lastErr < 4000) return; lastErr = Date.now();
  // En version de conception, on montre le détail : une capture d'écran suffit pour corriger.
  const detail = CONFIG.DESIGN_MODE ? ` (détail : ${String(err?.message || err).slice(0, 120)}${err?.stack ? ' · ' + String(err.stack).split('\n').find(l => /\.js/.test(l))?.trim().replace(/^at\s+/, '').replace(location.origin, '').slice(0, 80) : ''})` : '';
  toast('Un petit problème est survenu. Si quelque chose ne répond plus, rechargez la page.' + detail, 'bad');
};
addEventListener('unhandledrejection', e => oops(e.reason));
addEventListener('error', e => { if (e.error) oops(e.error); });
document.addEventListener('click', e => { const t = e.target.closest('[data-term]'); if (t) { e.preventDefault(); showGlossary(t.dataset.term); } });

(async () => {
  startAlluwa();
  await startI18n();
  try {
    await api.init(); ctx.me = await api.me();
    if (api.authNotice) { const [m, k] = api.authNotice; api.authNotice = null; setTimeout(() => toast(m, k), 400); }
    // Espace parent masqué pour l'instant : une ancienne session de démonstration « parent » passe en élève.
    if (!CONFIG.KIDS && ctx.me?.role === 'parent' && api.mode === 'demo') { await api.demoAs('student'); ctx.me = await api.me(); }
  }
  catch (e) { console.error(e); toast('Connexion au serveur impossible, réessayez.', 'bad'); }
  addEventListener('hashchange', route);
  // Tableaux de bord toujours à jour : une réservation faite sur un autre appareil apparaît quand on revient
  // sur l'application, et toutes les 2 minutes si l'écran reste ouvert (sauf pendant une saisie ou une fenêtre ouverte).
  if (!CONFIG.DESIGN_MODE) {
    const LIVE = /^#\/(eleve|enseignant|admin|parent)$/;
    let hiddenAt = 0;
    const calm = () => !document.querySelector('.overlay') && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      if (hiddenAt && Date.now() - hiddenAt > 30000 && LIVE.test(location.hash) && calm()) softRefresh();
    });
    setInterval(() => { if (!document.hidden && LIVE.test(location.hash) && calm()) softRefresh(); }, 120000);
  }
  route();
  // Mise à jour automatique : dès qu'une nouvelle version du site est publiée, chaque appareil
  // l'installe et recharge la page une fois, pour ne jamais rester sur une ancienne version.
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
      const check = () => reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
      setInterval(check, 5 * 60e3);
    }).catch(() => {});
  }
})();
