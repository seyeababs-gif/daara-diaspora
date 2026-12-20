// Service worker : l'application s'ouvre même sans connexion (texte et pages déjà visités).
const V = 'daara-v176';
const CORE = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'assets/icon.svg', 'assets/alkabirou-mark.png', 'assets/favicon-64.png', 'assets/icon-192.png', 'js/main.js', 'js/config.js', 'js/store.js',
  'js/lib/dom.js', 'js/lib/time.js', 'js/lib/srs.js', 'js/lib/rewards.js', 'js/lib/help.js', 'js/lib/mushaf.js', 'js/lib/path.js', 'js/lib/call.js', 'js/lib/drill.js', 'js/lib/awake.js', 'js/lib/i18n.js', 'js/lib/offers.js', 'js/lib/reviews.js', 'js/lib/stage.js', 'js/lib/alluwa.js', 'js/i18n/en.js', 'js/data/surahs.js', 'js/data/quran.js', 'js/data/lessons.js', 'js/data/drills.js', 'js/data/akhdari.js',
  ...['home', 'auth', 'parent', 'student', 'course', 'lesson', 'practice', 'recite', 'live', 'help', 'akhdari', 'listen', 'teachers', 'classroom', 'progress', 'kids', 'games', 'teacher', 'teacher-profile', 'admin', 'account'].map(v => `js/views/${v}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k.startsWith('daara-')).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Code de l'application : réseau d'abord (mises à jour), cache en secours.
  // Moteur de « Réciter » (modèle, WASM) : très lourd, déjà gardé par le moteur lui-même → pas de copie ici.
  if (u.origin === location.origin && u.pathname.includes('/vendor/tilawa/v3/')) return;
  if (u.origin === location.origin) {
    // « no-cache » : on revérifie toujours auprès du serveur (réponse 304 très rapide),
    // pour qu'une mise à jour du site soit visible tout de suite sur tous les téléphones.
    const fresh = e.request.mode === 'navigate' ? fetch(e.request.url, { cache: 'no-cache' }) : fetch(e.request, { cache: 'no-cache' });
    e.respondWith(fresh.then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
  } else if (u.hostname === 'fonts.gstatic.com' || u.hostname === 'fonts.googleapis.com') {
    e.respondWith(caches.match(e.request).then(m => m || fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; })));
  }
});
