// Couche de données. Deux implémentations avec la même interface :
//  - démo : tout est stocké dans le navigateur (localStorage + IndexedDB pour l'audio)
//  - Supabase : base Postgres sécurisée par RLS, authentification, stockage et temps réel
import { CONFIG, isDemo, hasBackend } from './config.js';
import { DAY } from './lib/time.js';
import { REVIEW_DAYS, COMMENT_MAX, REPLY_MAX, authorName, summarize } from './lib/reviews.js';
import { normalize, problems, overlaps, sessionPrice, split, isGroup, seats, groupRoom, CANCEL_HOURS } from './lib/offers.js';

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function nextStreak(r) {
  const t = today();
  if (r.last_active === t) return r;
  const y = new Date(Date.now() - DAY); const yk = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
  return { ...r, streak: r.last_active === yk ? (r.streak || 0) + 1 : 1, last_active: t };
}

/* =====================================================================
   Synchronisation de la classe en direct (verset montré, évaluations)
   Passe par Supabase Realtime (canal « broadcast », sans compte ni base de données),
   et par BroadcastChannel entre onglets du même appareil.
   ===================================================================== */
const SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
let rtClient = null;
async function realtimeClient() {
  if (!rtClient) {
    const { createClient } = await import(SUPABASE_JS);
    rtClient = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return rtClient;
}
function liveChannel(room, onMsg, client, onStatus = () => {}) {
  const me = Math.random().toString(36).slice(2);
  const seen = new Set();
  const deliver = m => { if (!m || m._from === me || seen.has(m._id)) return; seen.add(m._id); if (seen.size > 200) seen.clear(); onMsg(m); };
  const bc = 'BroadcastChannel' in window ? new BroadcastChannel('daara-class-' + room) : null;
  if (bc) bc.onmessage = e => deliver(e.data);
  let ch = null, ready = false, closed = false, sbc = null, downTimer = 0, sbcDone; const queue = [];
  const sbcReady = new Promise(r => { sbcDone = r; });
  const push = m => ch.send({ type: 'broadcast', event: 'state', payload: m });
  // Abonnement au canal ; s'il reste coupé plus de 12 s (réseau perdu, mise en veille), on le recrée entièrement.
  const open = () => {
    if (closed || !sbc) return;
    ch = sbc.channel('class:' + room, { config: { broadcast: { self: false } } });
    const mine = ch;
    ch.on('broadcast', { event: 'state' }, ({ payload }) => deliver(payload)).subscribe(st => {
      if (mine !== ch) return;
      if (st === 'SUBSCRIBED') { clearTimeout(downTimer); downTimer = 0; ready = true; onStatus('live'); queue.splice(0).forEach(push); }
      else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') {
        ready = false; if (closed) return; onStatus('down');
        if (!downTimer) downTimer = setTimeout(() => { downTimer = 0; if (closed || ready) return; try { sbc.removeChannel(mine); } catch (e) { /* */ } open(); }, 12000);
      }
    });
  };
  (async () => {
    try {
      sbc = client || (hasBackend() ? await realtimeClient() : null);
      sbcDone();
      if (!sbc || closed) return onStatus('local');
      open();
    } catch (e) { sbcDone(); console.warn('Synchronisation en direct indisponible', e); onStatus('down'); }
  })();
  // Retour du réseau ou de l'onglet : si le canal est tombé, on le relance sans attendre.
  const revive = () => { if (!closed && sbc && !ready && !downTimer) { try { sbc.removeChannel(ch); } catch (e) { /* */ } open(); } };
  window.addEventListener('online', revive);
  document.addEventListener('visibilitychange', revive);
  // Canaux personnels : un message destiné à une seule personne (appel) ne passe que par son canal,
  // au lieu d'être livré à toute la classe (8 fois moins de messages dans un groupe de 8).
  const own = new Map(), out = new Map();
  // Abonnement au canal personnel ; la promesse est tenue quand il est prêt (ou au bout de 4 s au plus).
  const listen = key => new Promise(res => {
    if (closed || !sbc || own.has(key)) return res();
    const c = sbc.channel('class:' + room + ':' + key, { config: { broadcast: { self: false } } });
    const to = setTimeout(res, 4000);
    c.on('broadcast', { event: 'state' }, ({ payload }) => deliver(payload)).subscribe(st => { if (st === 'SUBSCRIBED') { clearTimeout(to); res(); } });
    own.set(key, c);
  });
  const sendTo = (key, m) => {
    const msg = { ...m, _from: me, _id: me + Date.now() + Math.random() };
    bc?.postMessage(msg);
    if (!sbc) return;
    let c = out.get(key);
    if (!c) { c = own.get(key) || sbc.channel('class:' + room + ':' + key, { config: { broadcast: { self: false } } }); if (!own.has(key)) c.subscribe(); out.set(key, c); if (out.size > 20) { const [k0, c0] = out.entries().next().value; out.delete(k0); try { sbc.removeChannel(c0); } catch (e) { /* */ } } }
    c.send({ type: 'broadcast', event: 'state', payload: msg }).catch?.(() => {});   // envoi direct, sans abonnement
  };
  return {
    listen: key => Promise.race([sbcReady.then(() => listen(key)), new Promise(r => setTimeout(r, 6000))]),
    sendTo,
    send: m => { const msg = { ...m, _from: me, _id: me + Date.now() + Math.random() }; bc?.postMessage(msg); if (ready) push(msg); else { queue.push(msg); if (queue.length > 60) queue.splice(0, queue.length - 60); } },
    close: () => { closed = true; for (const c of [...own.values(), ...out.values()]) { try { sbc.removeChannel(c); } catch (e) { /* */ } } clearTimeout(downTimer); window.removeEventListener('online', revive); document.removeEventListener('visibilitychange', revive); bc?.close(); if (ch) { try { sbc.removeChannel(ch); } catch (e) { ch.unsubscribe(); } } }
  };
}

/* =====================================================================
   Mode démo
   ===================================================================== */
const DKEY = 'daara.demo.v4', SKEY = 'daara.demo.session';

function seed() {
  const now = Date.now(), H = 36e5;
  const P = { id: 'u-parent', role: 'parent', full_name: 'Fatou Seck', timezone: 'Europe/Paris', country: 'France', email: 'parent@demo.sn' };
  const ST = { id: 'u-student', role: 'student', full_name: 'Khadija Ndiaye', timezone: 'America/Toronto', country: 'Canada', email: 'adulte@demo.sn' };
  const A = { id: 'u-admin', role: 'admin', full_name: 'Équipe Alkabirou', timezone: 'Africa/Dakar', email: 'admin@demo.sn' };
  const T = [
    { id: 'u-t1', name: 'Oustaz Ibrahima Diop', city: 'Thiès', color: '#0e4d3c', gender: 'm', ijaza: true, exp: 14, spec: ['hifz', 'tajwid'], lang: ['Français', 'Wolof', 'Arabe'], bio: 'Hafiz, ijaza en lecture Warch. Patient avec les enfants de 8 à 14 ans, spécialiste de la révision régulière.', slots: [[1, 17], [1, 18], [3, 17], [3, 18], [5, 17], [6, 10], [6, 11]] },
    { id: 'u-t2', name: 'Sokhna Aminata Fall', city: 'Dakar', color: '#c8553d', gender: 'f', ijaza: false, exp: 8, spec: ['qaida', 'lecture'], lang: ['Français', 'Wolof'], kidsOnly: true, bio: 'Spécialiste des tout-petits : alphabet arabe, qaïda nourania et premières sourates, avec beaucoup de jeux.', slots: [[2, 16], [2, 17], [4, 16], [4, 17], [6, 9], [6, 10], [0, 10]] },
    { id: 'u-t3', name: 'Oustaz Cheikh Sow', city: 'Saint-Louis', color: '#6b4fa0', gender: 'm', ijaza: true, exp: 11, spec: ['tajwid', 'lecture'], lang: ['Français', 'Pulaar', 'Anglais'], bio: 'Enseigne aussi en anglais. Accompagne beaucoup d\'adultes qui apprennent à lire ou perfectionnent leur tajwid, en soirée.', slots: [[1, 21], [2, 21], [3, 22], [4, 21], [6, 15], [0, 15]] },
    { id: 'u-t4', name: 'Sokhna Mariama Ba', city: 'Touba', color: '#2c6e91', gender: 'f', ijaza: true, exp: 19, spec: ['hifz', 'qaida'], lang: ['Wolof', 'Arabe', 'Français'], bio: 'Hafiza formée au daara. Programme de mémorisation progressif, très attentive à la prononciation. Enseigne aux enfants et aux femmes adultes.', slots: [[1, 9], [3, 9], [5, 17], [0, 9], [0, 10]] },
    { id: 'u-t5', name: 'Oustaz Modou Faye', city: 'Kaolack', color: '#8a5a2b', gender: 'm', ijaza: false, exp: 5, spec: ['lecture'], lang: ['Wolof', 'Français'], bio: 'Jeune enseignant, candidature en cours de vérification.', slots: [[2, 18]], pending: true }
  ];
  const profiles = [P, ST, A, ...T.map(t => ({ id: t.id, role: 'teacher', full_name: t.name, timezone: 'Africa/Dakar', country: 'Sénégal', email: t.id.slice(2) + '@demo.sn' }))];
  const teachers = T.map(t => ({ id: t.id, city: t.city, bio: t.bio, specialties: t.spec, languages: t.lang, years_experience: t.exp, gender: t.gender, ijaza: t.ijaza, teaches_children: true, teaches_adults: !t.kidsOnly, verified: !t.pending, verified_at: t.pending ? null : now - 90 * DAY, payout_method: 'wave', payout_account: '+221 77 000 00 00', color: t.color }));
  const availability = T.flatMap(t => t.slots.map(([w, h]) => ({ id: uid(), teacher_id: t.id, weekday: w, start_minute_utc: h * 60 })));
  const children = [
    { id: 'c-aicha', parent_id: P.id, first_name: 'Aïcha', birth_year: 2017, avatar_color: '#e0a526', level: 'debutant' },
    { id: 'c-moussa', parent_id: P.id, first_name: 'Moussa', birth_year: 2014, avatar_color: '#3fb48f', level: 'hifz' },
    { id: 'c-khadija', parent_id: ST.id, first_name: 'Khadija', birth_year: 1991, avatar_color: '#2c6e91', level: 'lecture', is_adult: true, goal: 'essentielles' }
  ];
  // Cours passés (pour l'historique et les revenus) et à venir
  const slotAt = (daysFromNow, hourUtc) => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return d.getTime() + daysFromNow * DAY + hourUtc * H; };
  const bookings = [];
  for (let i = 1; i <= 16; i++) bookings.push({ id: uid(), teacher_id: i % 2 ? 'u-t2' : 'u-t1', child_id: i % 2 ? 'c-aicha' : 'c-moussa', parent_id: P.id, starts_at: slotAt(-i * 2, 17), duration_min: 45, status: 'done', room: uid().slice(0, 12) });
  bookings.push({ id: uid(), teacher_id: 'u-t2', child_id: 'c-aicha', parent_id: P.id, starts_at: 0, duration_min: 45, status: 'booked', room: 'a1b2c3d4e5', focus_surah: 1 });
  bookings.push({ id: uid(), teacher_id: 'u-t1', child_id: 'c-moussa', parent_id: P.id, starts_at: 0, duration_min: 45, status: 'booked', room: 'f6g7h8i9j0', focus_surah: 89 });
  for (let i = 1; i <= 6; i++) bookings.push({ id: uid(), teacher_id: 'u-t3', child_id: 'c-khadija', parent_id: ST.id, starts_at: slotAt(-i * 3, 22), duration_min: 45, status: 'done', room: uid().slice(0, 12) });
  bookings.push({ id: uid(), teacher_id: 'u-t1', child_id: 'c-khadija', parent_id: ST.id, starts_at: 0, duration_min: 45, status: 'booked', room: 'k1h2d3j4a5', focus_surah: 67 });
  const memo = [];
  const mm = (c, s, state, dueIn, reps = 2) => memo.push({ child_id: c, surah: s, state, ease: 2.5, interval_days: 5, reps, last_reviewed_at: now - 5 * DAY, due_at: now + dueIn * DAY });
  mm('c-aicha', 114, 'memorized', -1); mm('c-aicha', 113, 'memorized', 2); mm('c-aicha', 112, 'memorized', -3); mm('c-aicha', 1, 'learning', 0, 0);
  for (let s = 99; s <= 114; s++) mm('c-moussa', s, 'memorized', ((s * 7) % 11) - 4, 3);
  mm('c-moussa', 1, 'memorized', 6, 4);
  [1, 112, 113, 114, 108, 103].forEach((s, i) => mm('c-khadija', s, 'memorized', i - 2, 3)); mm('c-khadija', 67, 'learning', 0, 0); mm('c-moussa', 89, 'learning', 0, 0); mm('c-moussa', 93, 'memorized', -9);
  const reports = [
    { id: uid(), child_id: 'c-aicha', teacher_id: 'u-t2', body: "Très bonne séance. Aïcha récite Al-Ikhlas sans faute. On travaille maintenant le ص et le ض dans Al-Fatiha, elle progresse vite.", homework: 'Réciter Al-Fatiha 3 fois par jour avec l\'audio du mode enseignant.', mood: 3, created_at: now - 2 * DAY },
    { id: uid(), child_id: 'c-moussa', teacher_id: 'u-t1', body: "Al-Fajr, versets 1 à 14 acquis. Attention aux prolongations (madd) au verset 9. Moussa est concentré et motivé.", homework: 'Versets 15 à 22 d\'Al-Fajr, et révision d\'Ad-Duha.', mood: 3, created_at: now - DAY },
    { id: uid(), child_id: 'c-khadija', teacher_id: 'u-t3', body: "Al-Mulk versets 1 à 8 : lecture fluide. Bon travail sur l'idgham. Il reste à stabiliser la qalqala aux versets 3 et 4.", homework: 'Écouter Al-Mulk 1 à 12 en mode enseignant et préparer les versets 9 à 12.', mood: 3, created_at: now - 3 * DAY },
    { id: uid(), child_id: 'c-moussa', teacher_id: 'u-t1', body: "Révision d'Ad-Duha : quelques hésitations au verset 6. À revoir avant la prochaine séance.", homework: '', mood: 2, created_at: now - 5 * DAY }
  ];
  const rewards = [
    { child_id: 'c-aicha', stars: 86, streak: 4, last_active: null, games_won: 6, reviews: 9, listened: 41 },
    { child_id: 'c-khadija', stars: 128, streak: 6, last_active: null, games_won: 4, reviews: 22, listened: 160 },
    { child_id: 'c-moussa', stars: 342, streak: 12, last_active: null, games_won: 18, reviews: 47, listened: 220 }
  ];
  const evals = [1, 2, 3, 4].map(a => ({ id: uid(), child_id: 'c-aicha', teacher_id: 'u-t2', surah: 1, ayah: a, grade: a === 3 ? 'tajwid' : 'ok', created_at: now - 2 * DAY }));
  const payouts = [{ id: uid(), teacher_id: 'u-t1', amount_fcfa: 48000, sessions: 8, method: 'wave', status: 'paid', created_at: now - 30 * DAY, paid_at: now - 29 * DAY }];
  return { profiles, teachers, availability, children, bookings, memo, reports, rewards, evals, payouts, recitations: [], safety: [], subscriptions: [{ parent_id: P.id, plan: 'regulier', status: 'active', current_period_end: now + 18 * DAY }, { parent_id: ST.id, plan: 'adulte_regulier', status: 'active', current_period_end: now + 9 * DAY }] };
}

let D;
const seedLessons = () => { const t = Date.now(); return [['c-aicha', 'lec-1', 100], ['c-aicha', 'lec-2', 83], ['c-aicha', 'lec-3', 88], ['c-khadija', 'lec-1', 100], ['c-khadija', 'taj-1', 88]].map(([child_id, lesson_id, score], i) => ({ child_id, lesson_id, score, passed: true, completed_at: t - (6 - i) * DAY })); };
// Cours d'exemple à venir : même jour et même heure sur tous les appareils, quel que soit le jour
// où la démonstration a été ouverte. Chacun revient chaque semaine sur un créneau de l'enseignant.
// [jour de la semaine (0 = dimanche), heure UTC = heure de Dakar]
const DEMO_SLOTS = { a1b2c3d4e5: [4, 16], f6g7h8i9j0: [5, 17], k1h2d3j4a5: [2, 21], akh1d2a3r4: [3, 18] };
function nextWeekly([wd, h], now = Date.now()) {
  const d = new Date(now); d.setUTCHours(h, 0, 0, 0);
  let t = d.getTime() + ((wd - d.getUTCDay() + 7) % 7) * DAY;
  if (t + 45 * 6e4 <= now) t += 7 * DAY; // le cours en train de se dérouler reste affiché
  return t;
}
function alignDemoClasses() {
  for (const b of D.bookings) {
    const slot = DEMO_SLOTS[b.room];
    if (slot && b.status === 'booked') b.starts_at = nextWeekly(slot);
    if (b.demo_group && b.status === 'booked') { b.starts_at = nextWeekly(b.demo_group); b.room = groupRoom(b.offer_id, b.starts_at); }
  }
}
const load = () => { try { D = JSON.parse(localStorage.getItem(DKEY) || 'null'); } catch (e) { D = null; } if (!D) { D = seed(); persist(); } if (!D.lessons) { D.lessons = seedLessons(); persist(); } addVolunteer(); addSubjects(); addOffers(); addLiveDemo(); addReviews(); alignDemoClasses(); persist(); };
// Matières des enseignants d'exemple (Coran pour tous, Al-Akhdari pour certains)
function addSubjects() {
  const AKH = ['u-t1', 'u-t3', 'u-t4'];
  for (const t of D.teachers) if (!t.subjects) t.subjects = AKH.includes(t.id) ? ['coran', 'akhdari'] : ['coran'];
  // Cours d'Akhdari d'exemple : Moussa avec Oustaz Ibrahima, chaque mercredi
  if (!D.bookings.some(b => b.room === 'akh1d2a3r4')) D.bookings.push({ id: uid(), teacher_id: 'u-t1', child_id: 'c-moussa', parent_id: 'u-parent', starts_at: 0, duration_min: 45, status: 'booked', room: 'akh1d2a3r4', subject: 'akhdari' });
}
// Enseignante bénévole d'exemple (ajoutée aussi aux démonstrations déjà ouvertes)
function addVolunteer() {
  if (D.profiles.some(p => p.id === 'u-t6')) return;
  D.profiles.push({ id: 'u-t6', role: 'teacher', full_name: 'Sokhna Ndèye Diagne', timezone: 'Africa/Dakar', country: 'Sénégal', email: 't6@demo.sn' });
  D.teachers.push({ id: 'u-t6', city: 'Ziguinchor', bio: 'Hafiza. J\'enseigne bénévolement, pour l\'amour d\'Allah, aux enfants comme aux adultes qui débutent.', specialties: ['qaida', 'lecture', 'hifz'], languages: ['Français', 'Wolof', 'Diola'], years_experience: 6, gender: 'f', ijaza: false, teaches_children: true, teaches_adults: true, volunteer: true, verified: true, verified_at: Date.now() - 40 * DAY, payout_method: 'wave', color: '#7a8b2c' });
  [[2, 18], [4, 18], [6, 11], [0, 11]].forEach(([w, h]) => D.availability.push({ id: uid(), teacher_id: 'u-t6', weekday: w, start_minute_utc: h * 60 }));
  persist();
}
// Cours proposés par les enseignants d'exemple (ajoutés aussi aux démonstrations déjà ouvertes).
// Gratuits ou payants, en tête-à-tête ou en groupe ; une séance payante rapporte 90 % à l'enseignant.
// Avis d'exemple, laissés par des élèves fictifs qui ont suivi des cours.
function addReviews() {
  if (D.reviews) return;
  const d = n => Date.now() - n * DAY;
  const R = (teacher_id, author_name, rating, comment, days, criteria = {}, reply = '') => ({ id: uid(), teacher_id, child_id: 'x-' + uid().slice(0, 6), parent_id: 'x', author_name, rating, criteria, comment, created_at: d(days), updated_at: d(days), reply, replied_at: reply ? d(days - 1) : null, hidden: false, flags: [] });
  D.reviews = [
    R('u-t1', 'Fatou S.', 5, 'Très patient avec ma fille, il prend le temps de corriger chaque lettre. Elle a mémorisé Al-Mulk en deux mois.', 12, { pedagogie: 5, patience: 5, tajwid: 5, ponctualite: 4 }, 'Barakallahu fikum, Aïcha travaille très bien.'),
    R('u-t1', 'Omar B.', 5, 'Méthode claire pour la mémorisation, et les révisions sont bien organisées.', 25, { pedagogie: 5, ponctualite: 5 }),
    R('u-t1', 'Aminata K.', 4, 'Très bon enseignant. Parfois un peu de retard au début du cours.', 40, { ponctualite: 3, pedagogie: 5 }),
    R('u-t1', 'Ismaïla N.', 5, '', 55),
    R('u-t1', 'Mariam T.', 5, 'Mes deux enfants adorent ses cours.', 70, { patience: 5 }),
    R('u-t2', 'Sophie M.', 5, 'Parfaite pour les petits : mon fils de 6 ans lit maintenant l\'alphabet seul.', 9, { patience: 5, pedagogie: 5 }),
    R('u-t2', 'Abdou D.', 4, 'Cours ludiques, on voit les progrès chaque semaine.', 30),
    R('u-t2', 'Nafi G.', 5, 'Douce et très encourageante.', 48, { patience: 5 }),
    R('u-t2', 'Yacine L.', 4, '', 60),
    R('u-t3', 'Julien A.', 5, 'Converti depuis peu, j\'avais peur de mal prononcer : il explique chaque règle avec calme, en anglais quand je bloque.', 6, { pedagogie: 5, tajwid: 5 }, 'Merci Julien, continuez ainsi !'),
    R('u-t3', 'Rokhaya F.', 5, 'Excellent en tajwid, très précis.', 20, { tajwid: 5 }),
    R('u-t3', 'Bilal H.', 4, 'Très compétent. Les cours du soir tombent bien avec mon travail.', 35),
    R('u-t4', 'Coumba W.', 5, 'Une enseignante très attentive à la prononciation.', 15, { tajwid: 5 }),
    R('u-t6', 'Awa D.', 5, 'Le groupe du samedi est très bienveillant, on n\'a pas honte de se tromper.', 8, { patience: 5 }),
    R('u-t6', 'Binta S.', 5, 'Merci Sokhna pour votre patience, et c\'est gratuit !', 16),
    R('u-t6', 'Karim O.', 4, 'Bon cours pour débutants.', 29)
  ];
  persist();
}
// Cours public en direct d'exemple, donné par le professeur de démonstration (Oustaz Ibrahima) :
// il existe à l'identique sur tous les appareils (même salle), pour essayer le direct avec plusieurs téléphones.
function addLiveDemo() {
  if (!D.offers || D.offers.some(o => o.id === 'o-t1-live')) return;
  D.offers.push(normalize({ id: 'o-t1-live', teacher_id: 'u-t1', title: 'Cercle de récitation en direct', level: 'revision', audience: 'tous', languages: ['Français', 'Wolof', 'Arabe'],
    free: true, visibility: 'public', capacity: 100, duration_min: 60, slots: [{ weekday: 0, start_minute_utc: 18 * 60 }],
    description: 'Le professeur récite, la salle écoute ; il donne la parole à tour de rôle à ceux qui lèvent la main.', created_at: Date.now() }));
  D.bookings.push({ id: uid(), teacher_id: 'u-t1', child_id: 'c-khadija', parent_id: 'u-student', offer_id: 'o-t1-live', starts_at: 0, duration_min: 60, status: 'booked', subject: 'coran',
    is_free: true, is_group: true, price_eur: 0, fee_eur: 0, net_eur: 0, payment_status: 'none', room: '', demo_group: [0, 18] });
  persist();
}
function addOffers() {
  if (D.offers) return;
  const sl = list => list.map(([w, h, m = 0]) => ({ weekday: w, start_minute_utc: h * 60 + m }));
  const O = [
    { id: 'o-t1-hifz', teacher_id: 'u-t1', level: 'hifz', audience: 'tous', languages: ['Français', 'Wolof', 'Arabe'], free: false, price_hour: 14, duration_min: 45, slots: sl([[1, 17], [1, 18], [2, 21], [3, 17], [3, 18], [5, 17]]), description: 'Mémorisation verset par verset et révision régulière (muraja\'a).' },
    { id: 'o-t1-akh', teacher_id: 'u-t1', level: 'akhdari', audience: 'tous', languages: ['Français', 'Wolof'], free: false, price_hour: 12, duration_min: 45, slots: sl([[3, 19], [6, 10], [6, 11]]), description: 'Le texte expliqué chapitre par chapitre, avec des exemples.' },
    { id: 'o-t2-qaida', teacher_id: 'u-t2', level: 'qaida', audience: 'enfants', languages: ['Français', 'Wolof'], free: false, price_hour: 10, duration_min: 30, slots: sl([[2, 16], [2, 17], [4, 16], [4, 17], [6, 9], [6, 10], [0, 10]]), description: 'L\'alphabet et la qaïda en jouant, pour les 5 à 10 ans.' },
    { id: 'o-t3-tajwid', teacher_id: 'u-t3', level: 'tajwid', audience: 'adultes', languages: ['Français', 'Anglais', 'Pulaar'], free: false, price_hour: 15, duration_min: 60, slots: sl([[1, 21], [2, 22], [3, 22], [4, 21], [6, 15], [0, 15]]), description: 'Corriger sa récitation règle par règle, en soirée.' },
    { id: 'o-t4-hifz', teacher_id: 'u-t4', level: 'hifz', audience: 'tous', gender: 'femmes', languages: ['Wolof', 'Arabe', 'Français'], free: false, price_hour: 12, duration_min: 45, slots: sl([[1, 9], [3, 9], [5, 17], [0, 9]]), description: 'Mémorisation progressive, très attentive à la prononciation.' },
    { id: 'o-t5-lect', teacher_id: 'u-t5', level: 'lecture', audience: 'tous', languages: ['Wolof', 'Français'], free: false, price_hour: 8, duration_min: 45, slots: sl([[2, 18]]) },
    { id: 'o-t6-groupe', teacher_id: 'u-t6', title: 'Lire le Coran ensemble (débutants)', level: 'lecture', audience: 'adultes', languages: ['Français', 'Wolof'], free: true, visibility: 'public', capacity: 30, duration_min: 60, slots: sl([[6, 11], [0, 11]]), description: 'Petit groupe bienveillant : chacun lit à son tour, on corrige ensemble.' },
    { id: 'o-t6-prive', teacher_id: 'u-t6', level: 'qaida', audience: 'tous', languages: ['Français', 'Wolof', 'Diola'], free: true, visibility: 'private', duration_min: 45, slots: sl([[2, 18], [4, 18]]), description: 'Pour celles et ceux qui commencent : l\'alphabet, puis les premières sourates.' }
  ];
  D.offers = O.map(o => normalize({ ...o, created_at: Date.now() }));
  // Les cours déjà réservés sont rattachés au cours proposé correspondant, avec leur prix.
  for (const b of D.bookings) {
    const o = D.offers.find(x => x.teacher_id === b.teacher_id && x.subject === (b.subject || 'coran')) || D.offers.find(x => x.teacher_id === b.teacher_id);
    if (!o) continue;
    const pr = split(sessionPrice(o));
    Object.assign(b, { offer_id: o.id, is_free: o.free, duration_min: o.duration_min, price_eur: pr.price, fee_eur: pr.fee, net_eur: pr.net, payment_status: o.free ? 'none' : 'paid', is_group: false });
  }
  // Un cours de groupe gratuit d'exemple : Khadija et deux autres élèves avec Sokhna Ndèye, le samedi.
  const ex = [['u-s2', 'Awa Diallo', 'Europe/Paris', 'France', 'c-awa', 'Awa', '#c8553d'], ['u-s3', 'Binta Sarr', 'Europe/Rome', 'Italie', 'c-binta', 'Binta', '#6b4fa0']];
  for (const [id, name, tz, country, cid, first, col] of ex) {
    if (!D.profiles.some(p => p.id === id)) D.profiles.push({ id, role: 'student', full_name: name, timezone: tz, country, email: id.slice(2) + '@demo.sn', demo_extra: true });
    if (!D.children.some(c => c.id === cid)) D.children.push({ id: cid, parent_id: id, first_name: first, birth_year: 1995, avatar_color: col, level: 'lecture', is_adult: true });
  }
  for (const [pid, cid] of [['u-student', 'c-khadija'], ['u-s2', 'c-awa'], ['u-s3', 'c-binta']])
    D.bookings.push({ id: uid(), teacher_id: 'u-t6', child_id: cid, parent_id: pid, offer_id: 'o-t6-groupe', starts_at: 0, duration_min: 60, status: 'booked', subject: 'coran', is_free: true, is_group: true, price_eur: 0, fee_eur: 0, net_eur: 0, payment_status: 'none', room: '', demo_group: [6, 11] });
  persist();
}
const persist = () => { try { localStorage.setItem(DKEY, JSON.stringify(D)); } catch (e) { /* quota */ } };
let session = null;
try { session = localStorage.getItem(SKEY); } catch (e) { /* */ }

// IndexedDB pour garder les enregistrements audio en mode démo
const idb = () => new Promise((res, rej) => { const r = indexedDB.open('daara-audio', 1); r.onupgradeneeded = () => r.result.createObjectStore('a'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const idbPut = async (k, v) => { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction('a', 'readwrite'); tx.objectStore('a').put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); };
const idbGet = async k => { const db = await idb(); return new Promise((res, rej) => { const r = db.transaction('a').objectStore('a').get(k); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); };

const prof = id => D.profiles.find(p => p.id === id);
const teacherFull = t => ({ ...t, full_name: prof(t.id)?.full_name || '', availability: D.availability.filter(a => a.teacher_id === t.id), offers: (D.offers || []).filter(o => o.teacher_id === t.id), rating: summarize((D.reviews || []).filter(r => r.teacher_id === t.id)) });
const bookingFull = b => {
  const t = D.teachers.find(x => x.id === b.teacher_id), c = D.children.find(x => x.id === b.child_id), p = prof(b.parent_id);
  const o = (D.offers || []).find(x => x.id === b.offer_id);
  return { ...b, offer: o || null, teacher_name: prof(b.teacher_id)?.full_name, teacher_color: t?.color, child_name: c?.first_name, child_is_adult: !!c?.is_adult, child_color: c?.avatar_color, child_birth_year: c?.birth_year, parent_name: p?.full_name, parent_tz: p?.timezone };
};

const demo = {
  mode: 'demo',
  async init() { load(); },
  async me() { const p = session && prof(session); return p ? { ...p } : null; },
  async demoAs(role) { const p = D.profiles.find(x => x.role === role); session = p.id; try { localStorage.setItem(SKEY, p.id); } catch (e) { /* */ } return p; },
  async signIn(email) {
    const p = D.profiles.find(x => x.email === email.trim().toLowerCase());
    if (!p) throw new Error('Compte de démonstration introuvable. Utilisez les boutons « Essayer en tant que ».');
    session = p.id; try { localStorage.setItem(SKEY, p.id); } catch (e) { /* */ } return p;
  },
  async signUp({ email, full_name, role, timezone, goal }) {
    if (D.profiles.some(p => p.email === email)) throw new Error('Cet e-mail est déjà utilisé.');
    const p = { id: uid(), role: ['teacher', 'student'].includes(role) ? role : 'parent', full_name, timezone, email: email.trim().toLowerCase() };
    D.profiles.push(p);
    if (p.role === 'teacher') D.teachers.push({ id: p.id, city: '', bio: '', specialties: [], languages: [], years_experience: 0, teaches_children: true, teaches_adults: true, subjects: ['coran'], verified: false, payout_method: 'wave', color: '#0e4d3c' });
    else if (p.role === 'student') {
      const c = { id: uid(), parent_id: p.id, first_name: full_name.split(' ')[0] || 'Moi', is_adult: true, goal: goal || 'lecture', level: 'lecture', avatar_color: '#2c6e91' };
      D.children.push(c); D.rewards.push({ child_id: c.id, stars: 0, streak: 0, games_won: 0, reviews: 0, listened: 0 });
      D.subscriptions.push({ parent_id: p.id, plan: 'adulte_regulier', status: 'trialing' });
    } else D.subscriptions.push({ parent_id: p.id, plan: 'regulier', status: 'trialing' });
    persist(); session = p.id; try { localStorage.setItem(SKEY, p.id); } catch (e) { /* */ }
    return { needsConfirmation: false };
  },
  async signOut() { session = null; try { localStorage.removeItem(SKEY); } catch (e) { /* */ } },
  async resetPassword() { /* rien à envoyer en démonstration */ },
  async setPassword() { /* */ },
  async resetDemo() { D = seed(); D.lessons = seedLessons(); addVolunteer(); addSubjects(); addOffers(); addLiveDemo(); addReviews(); alignDemoClasses(); persist(); },
  async updateProfile(patch) { Object.assign(prof(session), patch); persist(); },

  async children() { const me = prof(session); return D.children.filter(c => me.role === 'admin' || c.parent_id === session); },
  async addChild(c) { if (prof(session)?.role === 'student') throw new Error('Un compte élève adulte ne peut pas ajouter d\'enfant.'); const x = { id: uid(), parent_id: session, avatar_color: '#e0a526', level: 'debutant', ...c }; D.children.push(x); D.rewards.push({ child_id: x.id, stars: 0, streak: 0, games_won: 0, reviews: 0, listened: 0 }); persist(); return x; },
  async updateChild(id, patch) { Object.assign(D.children.find(c => c.id === id), patch); persist(); },
  async students() { const ids = new Set(D.bookings.filter(b => b.teacher_id === session && b.status !== 'cancelled').map(b => b.child_id)); return D.children.filter(c => ids.has(c.id)).map(c => ({ ...c, parent_name: prof(c.parent_id)?.full_name })); },

  async subscription() { return D.subscriptions.find(s => s.parent_id === session) || null; },
  async setPlan(plan) { const s = D.subscriptions.find(x => x.parent_id === session); if (s) { s.plan = plan; s.status = 'active'; } else D.subscriptions.push({ parent_id: session, plan, status: 'active' }); persist(); },

  async teachers({ all = false } = {}) { return D.teachers.filter(t => all || t.verified).map(teacherFull); },
  async myTeacher() { const t = D.teachers.find(x => x.id === session); return t ? teacherFull(t) : null; },
  async updateMyTeacher(patch) { const t = D.teachers.find(x => x.id === session); delete patch.verified; Object.assign(t, patch); persist(); },
  async setAvailability(list) { D.availability = D.availability.filter(a => a.teacher_id !== session).concat(list.map(a => ({ id: uid(), teacher_id: session, ...a }))); persist(); },

  async bookings() { const me = prof(session); return D.bookings.filter(b => me.role === 'admin' || b.parent_id === session || b.teacher_id === session).map(bookingFull).sort((a, b) => a.starts_at - b.starts_at); },
  async booking(id) { const b = D.bookings.find(x => x.id === id); return b ? bookingFull(b) : null; },
  async takenSlots() { return D.bookings.filter(b => b.status !== 'cancelled').map(b => b.teacher_id + '|' + b.starts_at); },
  /** Places prises par séance : { 'idDuCours|début': nombre }. */
  async seatsTaken() { const m = {}; for (const b of D.bookings) if (b.status !== 'cancelled' && b.offer_id) { const k = b.offer_id + '|' + b.starts_at; m[k] = (m[k] || 0) + 1; } return m; },
  async myOffers() { return (D.offers || []).filter(o => o.teacher_id === session); },
  // --- Avis ---
  /** Enseignants que l'élève connecté peut noter : un cours terminé avec lui il y a 30 jours au plus. */
  async reviewTargets() {
    const lim = Date.now() - REVIEW_DAYS * DAY, out = new Map();
    for (const b of D.bookings) {
      if (b.parent_id !== session || b.status !== 'done' || b.starts_at < lim) continue;
      const k = b.teacher_id + '|' + b.child_id, x = out.get(k);
      if (!x || x.last_at < b.starts_at) out.set(k, { teacher_id: b.teacher_id, child_id: b.child_id, last_at: b.starts_at, teacher_name: prof(b.teacher_id)?.full_name, teacher_color: D.teachers.find(t => t.id === b.teacher_id)?.color, child_name: D.children.find(c => c.id === b.child_id)?.first_name });
    }
    return [...out.values()].map(x => ({ ...x, review: D.reviews.find(r => r.teacher_id === x.teacher_id && r.child_id === x.child_id) || null }));
  },
  async myAuthorName(child_id) { const c = D.children.find(x => x.id === child_id), p = prof(session); const last = (p?.full_name || '').trim().split(/\s+/).slice(1).join(' '); return authorName(c?.is_adult ? (p?.full_name || '').split(/\s+/)[0] : c?.first_name, last); },
  async saveReview({ teacher_id, child_id, rating, criteria = {}, comment = '' }) {
    const ok = (await this.reviewTargets()).some(x => x.teacher_id === teacher_id && x.child_id === child_id);
    if (!ok) throw new Error(`Seuls les élèves qui ont suivi un cours avec cet enseignant ces ${REVIEW_DAYS} derniers jours peuvent donner leur avis.`);
    rating = Math.round(+rating); if (!(rating >= 1 && rating <= 5)) throw new Error('Choisissez une note de 1 à 5 étoiles.');
    const crit = Object.fromEntries(Object.entries(criteria).filter(([, v]) => v >= 1 && v <= 5).map(([k, v]) => [k, Math.round(v)]));
    const r = D.reviews.find(x => x.teacher_id === teacher_id && x.child_id === child_id), now = Date.now(), text = String(comment).slice(0, COMMENT_MAX);
    if (r) Object.assign(r, { rating, criteria: crit, comment: text, updated_at: now });
    else D.reviews.push({ id: uid(), teacher_id, child_id, parent_id: session, author_name: await this.myAuthorName(child_id), rating, criteria: crit, comment: text, created_at: now, updated_at: now, reply: '', replied_at: null, hidden: false, flags: [] });
    persist();
  },
  async teacherReviews(teacher_id) { return D.reviews.filter(r => r.teacher_id === teacher_id && (!r.hidden || r.parent_id === session || r.teacher_id === session)).sort((a, b) => b.updated_at - a.updated_at).map(({ flags, ...r }) => r); },
  async replyReview(id, reply) {
    const r = D.reviews.find(x => x.id === id && x.teacher_id === session); if (!r) throw new Error('Action non autorisée.');
    r.reply = String(reply).trim().slice(0, REPLY_MAX); r.replied_at = r.reply ? Date.now() : null; persist();
  },
  async flagReview(id, reason) {
    const r = D.reviews.find(x => x.id === id); if (!r || !session) throw new Error('Action non autorisée.');
    if (!r.flags.some(f => f.user_id === session)) r.flags.push({ user_id: session, reason, at: Date.now(), handled: false }); persist();
  },
  async flaggedReviews() { return D.reviews.filter(r => r.flags.some(f => !f.handled)).map(r => ({ ...r, teacher_name: prof(r.teacher_id)?.full_name, reasons: r.flags.filter(f => !f.handled).map(f => f.reason) })); },
  async moderateReview(id, hide) { const r = D.reviews.find(x => x.id === id); if (!r) return; r.hidden = !!hide; r.flags.forEach(f => f.handled = true); persist(); },
  async saveOffer(o) {
    const x = normalize({ ...o, teacher_id: session });
    const pb = problems(x); if (pb.length) throw new Error(pb[0]);
    const other = (D.offers || []).find(y => y.teacher_id === session && y.id !== x.id && y.active && x.active && overlaps(x, y));
    if (other) throw new Error('Un de vos autres cours a déjà lieu à cette heure-là. Changez l\'horaire.');
    if (x.id) { const i = D.offers.findIndex(y => y.id === x.id && y.teacher_id === session); if (i < 0) throw new Error('Action non autorisée.'); D.offers[i] = { ...D.offers[i], ...x }; }
    else { x.id = uid(); x.created_at = Date.now(); D.offers.push(x); }
    persist(); return x;
  },
  async deleteOffer(id) {
    if (D.bookings.some(b => b.offer_id === id && b.status === 'booked' && b.starts_at > Date.now())) throw new Error('Des élèves ont réservé ce cours : mettez-le en pause au lieu de le supprimer, et honorez les séances déjà réservées.');
    D.offers = D.offers.filter(o => !(o.id === id && o.teacher_id === session)); persist();
  },
  async book({ offer_id, child_id, starts_at, focus_surah }) {
    const o = (D.offers || []).find(x => x.id === offer_id);
    if (!o || !o.active) throw new Error('Ce cours n\'est plus proposé.');
    const tt = D.teachers.find(x => x.id === o.teacher_id), cc = D.children.find(x => x.id === child_id);
    if (!tt?.verified) throw new Error('Cet enseignant n\'est pas encore disponible.');
    if (starts_at < Date.now() + 36e5) throw new Error('Ce créneau est trop proche, choisissez-en un autre.');
    const d = new Date(starts_at); if (!o.slots.some(s => s.at != null ? Date.parse(s.at) === d.getTime() : s.weekday === d.getUTCDay() && s.start_minute_utc === d.getUTCHours() * 60 + d.getUTCMinutes())) throw new Error('Cet horaire ne fait pas partie du cours.');
    if (o.audience === 'enfants' && cc?.is_adult) throw new Error('Ce cours est réservé aux enfants.');
    if (o.audience === 'adultes' && cc && !cc.is_adult) throw new Error('Ce cours est réservé aux adultes.');
    const here = D.bookings.filter(b => b.offer_id === o.id && b.starts_at === starts_at && b.status !== 'cancelled');
    if (here.some(b => b.child_id === child_id)) throw new Error('Vous êtes déjà inscrit à cette séance.');
    if (here.length >= seats(o)) throw new Error(isGroup(o) ? 'Cette séance de groupe est complète. Choisissez une autre date.' : 'Ce créneau vient d\'être réservé par un autre élève. Choisissez-en un autre.');
    const pr = split(sessionPrice(o)), group = isGroup(o);
    const b = { id: uid(), teacher_id: o.teacher_id, offer_id: o.id, child_id, parent_id: session, starts_at, subject: o.subject, is_free: o.free, is_group: group, duration_min: o.duration_min,
      price_eur: pr.price, fee_eur: pr.fee, net_eur: pr.net, payment_status: o.free ? 'none' : 'paid', status: 'booked',
      room: group ? groupRoom(o.id, starts_at) : uid().replace(/-/g, '').slice(0, 18), focus_surah: group ? null : focus_surah };
    D.bookings.push(b); persist(); return bookingFull(b);
  },
  /** Annulation : sans frais (et remboursée si payée) jusqu'à 24 h avant ; l'enseignant peut toujours annuler (remboursement complet). */
  async cancelBooking(id) {
    const b = D.bookings.find(x => x.id === id); if (!b) return;
    const byTeacher = b.teacher_id === session, early = b.starts_at - Date.now() > CANCEL_HOURS * 36e5;
    if (!byTeacher && !early && !b.is_free) throw new Error(`Un cours payant ne s'annule plus moins de ${CANCEL_HOURS} h avant. Contactez l'équipe en cas de problème.`);
    b.status = 'cancelled'; if (b.payment_status === 'paid') b.payment_status = 'refunded'; persist();
  },
  async updateBooking(id, patch) { Object.assign(D.bookings.find(b => b.id === id), patch); persist(); },

  async memorization(child_id) { return Object.fromEntries(D.memo.filter(m => m.child_id === child_id).map(m => [m.surah, m])); },
  async hifzPlan(child_id) { try { return JSON.parse(localStorage.getItem('demo.hifz.' + child_id) || 'null'); } catch (e) { return null; } },
  async saveHifz(child_id, plan) { try { plan ? localStorage.setItem('demo.hifz.' + child_id, JSON.stringify(plan)) : localStorage.removeItem('demo.hifz.' + child_id); } catch (e) { /* */ } },
  async setMemo(child_id, surah, item) {
    const i = D.memo.findIndex(m => m.child_id === child_id && m.surah === surah);
    if (!item) { if (i >= 0) D.memo.splice(i, 1); }
    else { const x = { ...item, child_id, surah }; if (i >= 0) D.memo[i] = x; else D.memo.push(x); }
    persist();
  },
  async evaluations(child_id, surah) { return D.evals.filter(e => e.child_id === child_id && (surah == null || e.surah === surah)); },
  async setEvaluation({ child_id, surah, ayah, grade, booking_id }) {
    D.evals = D.evals.filter(e => !(e.child_id === child_id && e.surah === surah && e.ayah === ayah));
    if (grade) D.evals.push({ id: uid(), child_id, surah, ayah, grade, booking_id, teacher_id: session, created_at: Date.now() });
    persist();
  },
  async reports(child_id) { return D.reports.filter(r => !child_id || r.child_id === child_id).map(r => ({ ...r, teacher_name: prof(r.teacher_id)?.full_name, child_name: D.children.find(c => c.id === r.child_id)?.first_name })).sort((a, b) => b.created_at - a.created_at); },
  async addReport(r) { D.reports.push({ id: uid(), teacher_id: session, created_at: Date.now(), ...r }); persist(); },

  async lessons(child_id) { return Object.fromEntries(D.lessons.filter(l => l.child_id === child_id).map(l => [l.lesson_id, l])); },
  async saveLesson(child_id, lesson_id, score, passed) {
    const cur = D.lessons.find(l => l.child_id === child_id && l.lesson_id === lesson_id);
    if (cur) { cur.score = Math.max(cur.score, score); cur.passed = cur.passed || passed; cur.completed_at = Date.now(); }
    else D.lessons.push({ child_id, lesson_id, score, passed, completed_at: Date.now() });
    persist();
  },
  async rewards(child_id) { return D.rewards.find(r => r.child_id === child_id) || { child_id, stars: 0, streak: 0, games_won: 0, reviews: 0, listened: 0 }; },
  async bump(child_id, delta) {
    let r = D.rewards.find(x => x.child_id === child_id);
    if (!r) { r = { child_id, stars: 0, streak: 0, games_won: 0, reviews: 0, listened: 0 }; D.rewards.push(r); }
    Object.assign(r, nextStreak(r));
    for (const k in delta) r[k] = (r[k] || 0) + delta[k];
    persist(); return { ...r };
  },

  async recitations(child_id) { const mine = new Set((await this.students()).map(c => c.id)); return D.recitations.filter(r => child_id ? r.child_id === child_id : mine.has(r.child_id)).map(r => ({ ...r, child_name: D.children.find(c => c.id === r.child_id)?.first_name })).sort((a, b) => b.created_at - a.created_at); },
  async addRecitation(child_id, surah, blob) { const id = uid(); await idbPut(id, blob); D.recitations.push({ id, child_id, surah, storage_path: id, status: 'pending', created_at: Date.now() }); persist(); },
  async recitationUrl(r) { const b = await idbGet(r.storage_path); return b ? URL.createObjectURL(b) : null; },
  async reviewRecitation(id, feedback) { Object.assign(D.recitations.find(r => r.id === id), { status: 'reviewed', feedback, teacher_id: session }); persist(); },

  async payouts() { const me = prof(session); return D.payouts.filter(p => me.role === 'admin' || p.teacher_id === session).map(p => ({ ...p, teacher_name: prof(p.teacher_id)?.full_name })).sort((a, b) => b.created_at - a.created_at); },
  async requestPayout({ amount_fcfa, sessions, method }) { D.payouts.push({ id: uid(), teacher_id: session, amount_fcfa, sessions, method, status: 'requested', created_at: Date.now() }); persist(); },
  async markPaid(id) { Object.assign(D.payouts.find(p => p.id === id), { status: 'paid', paid_at: Date.now() }); persist(); },
  async verifyTeacher(id, ok) { const t = D.teachers.find(x => x.id === id); t.verified = ok; t.verified_at = ok ? Date.now() : null; persist(); },
  async safetyReport(booking_id, body) { D.safety.push({ id: uid(), reporter_id: session, booking_id, body, resolved: false, created_at: Date.now() }); persist(); },
  async safetyReports() { return D.safety.map(s => ({ ...s, reporter_name: prof(s.reporter_id)?.full_name })).sort((a, b) => b.created_at - a.created_at); },
  async resolveSafety(id) { D.safety.find(s => s.id === id).resolved = true; persist(); },
  async ownerCommission() { return { commission: 0, paid: 0 }; },
  async adminUsers() { return D.profiles.map(p => ({ id: p.id, email: p.email || `${p.role}@demo.sn`, full_name: p.full_name, role: p.role, provider: 'email', created_at: p.created_at || Date.now(), last_sign_in_at: null, banned: !!p.banned, confirmed: true })); },
  async adminSetRole(id, role) { if (id === session) throw new Error('Vous ne pouvez pas changer votre propre rôle.'); prof(id).role = role; persist(); },
  async adminBlock(id, b) { if (id === session) throw new Error('Vous ne pouvez pas bloquer votre propre compte.'); prof(id).banned = b; persist(); },
  async adminConfirmEmail() {},
  async adminStats() {
    const now = Date.now();
    return { families: D.profiles.filter(p => p.role === 'parent').length, adults: D.profiles.filter(p => p.role === 'student').length, children: D.children.filter(c => !c.is_adult).length, teachers: D.teachers.filter(t => t.verified).length, volunteers: D.teachers.filter(t => t.verified && t.volunteer).length, pending: D.teachers.filter(t => !t.verified).length,
      upcoming: D.bookings.filter(b => b.status === 'booked' && b.starts_at > now).length, done: D.bookings.filter(b => b.status === 'done').length,
      paid: D.bookings.filter(b => !b.is_free && b.status !== 'cancelled').length, free: D.bookings.filter(b => b.is_free && b.status !== 'cancelled').length,
      commission: D.bookings.filter(b => b.payment_status === 'paid' && b.status !== 'cancelled').reduce((a, b) => a + (b.fee_eur || 0), 0),
      offers: (D.offers || []).filter(o => o.active).length };
  },

  classChannel(room, onMsg, onStatus) { return liveChannel(room, onMsg, null, onStatus); },
  async liveNow() {
    const now = Date.now(), g = {};
    for (const b of D.bookings) {
      const o = (D.offers || []).find(x => x.id === b.offer_id);
      if (!b.is_group || b.status === 'cancelled' || !o || b.starts_at > now + 6e5 || b.starts_at + o.duration_min * 6e4 <= now) continue;
      const t = D.teachers.find(x => x.id === o.teacher_id), k = o.id + b.starts_at;
      g[k] = g[k] || { offer_id: o.id, title: o.title, level: o.level, languages: o.languages, teacher_id: o.teacher_id, teacher_name: t?.full_name || '', teacher_color: t?.color, room: b.room, starts_at: b.starts_at, duration_min: o.duration_min, booked: 0, capacity: o.capacity };
      g[k].booked++;
    }
    return Object.values(g).sort((a, b) => b.booked - a.booked);
  },
};

/* =====================================================================
   Supabase
   ===================================================================== */
let sb;
const ms = v => (v ? new Date(v).getTime() : null);
const iso = v => (v == null ? null : new Date(v).toISOString());
const FR = [
  [/Invalid login credentials/i, 'E-mail ou mot de passe incorrect.'],
  [/Email not confirmed/i, 'Confirmez d\'abord votre adresse : cliquez sur le lien reçu par e-mail.'],
  [/User already registered/i, 'Un compte existe déjà avec cet e-mail. Connectez-vous.'],
  [/Password should be at least/i, 'Le mot de passe doit faire au moins 8 caractères.'],
  [/rate limit|too many/i, 'Trop de tentatives. Réessayez dans quelques minutes.'],
  [/Failed to fetch|NetworkError/i, 'Connexion impossible. Vérifiez internet et réessayez.'],
  [/slot too soon/i, 'Ce créneau est trop proche, choisissez-en un autre.'],
  [/teacher not verified/i, 'Cet enseignant n\'est pas encore disponible.'],
  [/does not teach adults/i, 'Cet enseignant ne donne pas de cours aux adultes.'],
  [/does not teach children/i, 'Cet enseignant ne donne pas de cours aux enfants.'],
  [/does not teach this subject/i, 'Cet enseignant n\'enseigne pas cette matière.'],
  [/row-level security|permission denied|not allowed/i, 'Action non autorisée.']
];
const fr = m => (FR.find(([re]) => re.test(m)) || [null, m])[1];
const ok = ({ data, error }) => { if (error) throw new Error(fr(error.message)); return data; };
let me_ = null;

const supa = {
  mode: 'supabase',
  async init() {
    const { createClient } = await import(SUPABASE_JS);
    // PKCE : le retour de Google arrive en « ?code=… », sans toucher au « #/… » de l'application.
    sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, flowType: 'pkce', detectSessionInUrl: true } });
    sb.auth.onAuthStateChange(ev => { me_ = null; if (ev === 'PASSWORD_RECOVERY') { sessionStorage.setItem('daara.recovery', '1'); setTimeout(() => { location.hash = '#/compte'; }, 0); } });
    await this.handleAuthLink();
    // Le bouton Google n'apparaît que si Google est activé dans Supabase (Authentication → Providers).
    this.googleOn = await fetch(CONFIG.SUPABASE_URL + '/auth/v1/settings', { headers: { apikey: CONFIG.SUPABASE_ANON_KEY } })
      .then(r => r.json()).then(j => !!j?.external?.google).catch(() => false);
  },
  /** Liens reçus par e-mail (confirmation d'inscription, mot de passe oublié) et retour de Google.
   *  Les e-mails pointent vers  https://alkabirou.com/?token_hash=…&type=email|recovery : ce lien marche
   *  même s'il est ouvert dans un autre navigateur (appli Gmail, etc.). */
  async handleAuthLink() {
    const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.replace(/^#\/?/, '').includes('=') ? location.hash.slice(1) : '');
    const th = q.get('token_hash'), type = q.get('type'), code = q.get('code');
    const err = q.get('error_description') || h.get('error_description');
    let next = null;
    if (th && type) {
      try {
        ok(await sb.auth.verifyOtp({ token_hash: th, type }));
        if (type === 'recovery') { sessionStorage.setItem('daara.recovery', '1'); next = '#/compte'; this.authNotice = ['Choisissez votre nouveau mot de passe.', 'good']; }
        else this.authNotice = ['Adresse e-mail confirmée. Bienvenue sur Alkabirou !', 'good'];
      } catch (x) { this.authNotice = ['Ce lien a expiré ou a déjà servi. Demandez-en un nouveau.', 'bad']; }
    } else if (code) {
      await sb.auth.getSession();   // l'échange du code est fait par la bibliothèque à l'ouverture
      const { data: { user } } = await sb.auth.getUser();
      if (user) {
        this.authNotice = ['Connecté avec Google. Bienvenue !', 'good'];
        // Compte tout neuf créé par Google : on règle le fuseau horaire de l'appareil.
        if (Date.now() - new Date(user.created_at).getTime() < 120000) {
          try { const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; if (tz) await sb.from('profiles').update({ timezone: tz }).eq('id', user.id); } catch (x) { /* */ }
        }
      } else this.authNotice = ['La connexion avec Google n\'a pas abouti. Réessayez.', 'bad'];
    } else if (err) this.authNotice = [fr(err), 'bad'];
    if (th || code || q.get('error') || err) history.replaceState(null, '', location.pathname + (next || (h.has('error') || h.has('access_token') ? '#/' : location.hash)));
  },
  async signInWithGoogle() {
    ok(await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } }));
  },
  async me() {
    if (me_) return me_;
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return null;
    const p = ok(await sb.from('profiles').select('id, role, full_name, timezone, created_at').eq('id', user.id).single());
    me_ = { ...p, email: user.email };
    if (p.role === 'admin') {
      // Un administrateur peut aussi donner des cours (espace enseignant) ou en suivre (espace élève).
      let sp = 'admin'; try { sp = localStorage.getItem('alk.space') || 'admin'; } catch (e) { /* */ }
      me_.admin = true; me_.realRole = 'admin'; me_.role = ['teacher', 'student'].includes(sp) ? sp : 'admin';
      me_.owner = !!(await sb.rpc('is_owner')).data;
    }
    return me_;
  },
  async signIn(email, password) { ok(await sb.auth.signInWithPassword({ email, password })); me_ = null; },
  async signUp({ email, password, full_name, role, timezone, goal }) {
    const d = ok(await sb.auth.signUp({ email, password, options: { data: { full_name, role, timezone, goal }, emailRedirectTo: location.origin + location.pathname } }));
    return { needsConfirmation: !d.session };
  },
  async signOut() { await sb.auth.signOut(); me_ = null; try { localStorage.removeItem('alk.space'); } catch (e) { /* */ } },
  setSpace(sp) { try { localStorage.setItem('alk.space', sp); } catch (e) { /* */ } me_ = null; },
  /** Administrateur dans son espace enseignant ou élève : on ne montre que ses propres données. */
  acting() { return me_?.admin && me_.role !== 'admin'; },
  async resetPassword(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); },
  async setPassword(password) { ok(await sb.auth.updateUser({ password })); },
  async updateProfile(patch) { const m = await this.me(); ok(await sb.from('profiles').update(patch).eq('id', m.id)); me_ = null; },

  async children() { let q = sb.from('children').select('*').order('created_at'); if (this.acting()) q = q.eq('parent_id', me_.id); return ok(await q); },
  async addChild(c) { const m = await this.me(); return ok(await sb.from('children').insert({ ...c, parent_id: m.id }).select().single()); },
  async updateChild(id, patch) { ok(await sb.from('children').update(patch).eq('id', id)); },
  async students() {
    let q = sb.from('children').select('*, profiles!children_parent_id_fkey(full_name)');
    if (this.acting()) { const ids = [...new Set((ok(await sb.from('bookings').select('child_id').eq('teacher_id', me_.id)) || []).map(b => b.child_id))]; q = q.in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']); }
    const rows = ok(await q); return rows.map(c => ({ ...c, parent_name: c.profiles?.full_name })); },

  async subscription() { return ok(await sb.from('subscriptions').select('*').maybeSingle()); },
  async setPlan(plan) { const m = await this.me(); ok(await sb.from('subscriptions').update({ plan }).eq('parent_id', m.id)); },

  async teachers({ all = false } = {}) {
    let q = sb.from('teachers').select('*, profiles!inner(full_name), availability(*), offers(*)');
    if (!all) q = q.eq('verified', true);
    const [rows, rt] = await Promise.all([q, sb.rpc('teacher_ratings')]);
    const R = Object.fromEntries((rt.data || []).map(r => [r.teacher_id, { n: r.n, avg: +r.avg, crit: {} }]));
    return ok(rows).map(t => ({ ...t, full_name: t.profiles.full_name, verified_at: ms(t.verified_at), rating: R[t.id] || { n: 0, avg: 0, crit: {} } }));
  },
  async myTeacher() {
    const m = await this.me();
    const [t, pv] = await Promise.all([sb.from('teachers').select('*, availability(*), offers(*)').eq('id', m.id).maybeSingle(), sb.from('teacher_private').select('payout_method, payout_account').eq('id', m.id).maybeSingle()]);
    const row = ok(t); return row && { ...row, ...(pv.data || {}), full_name: m.full_name };
  },
  /** Fiche publique (teachers) et données privées (teacher_private : moyen et numéro de paiement) enregistrées séparément. */
  async updateMyTeacher(patch) {
    const m = await this.me(); delete patch.verified; delete patch.verified_at;
    const priv = {}; for (const k of ['payout_method', 'payout_account', 'id_document_path']) if (k in patch) { priv[k] = patch[k]; delete patch[k]; }
    if (Object.keys(patch).length) ok(await sb.from('teachers').update(patch).eq('id', m.id));
    if (Object.keys(priv).length) ok(await sb.from('teacher_private').upsert({ id: m.id, ...priv }));
  },
  async setAvailability(list) { const m = await this.me(); ok(await sb.from('availability').delete().eq('teacher_id', m.id)); if (list.length) ok(await sb.from('availability').insert(list.map(a => ({ ...a, teacher_id: m.id })))); },

  async bookings() {
    let bq = sb.from('bookings').select('*, offer:offers(*), children(first_name, avatar_color, birth_year, is_adult), teachers(color, profiles(full_name)), parent:profiles!bookings_parent_id_fkey(full_name, timezone)').order('starts_at');
    if (this.acting()) bq = bq.or(`parent_id.eq.${me_.id},teacher_id.eq.${me_.id}`);
    const rows = ok(await bq);
    return rows.map(b => ({ ...b, price_eur: +b.price_eur, fee_eur: +b.fee_eur, net_eur: +b.net_eur, starts_at: ms(b.starts_at), teacher_name: b.teachers?.profiles?.full_name, teacher_color: b.teachers?.color, child_name: b.children?.first_name, child_is_adult: !!b.children?.is_adult, child_color: b.children?.avatar_color, child_birth_year: b.children?.birth_year, parent_name: b.parent?.full_name, parent_tz: b.parent?.timezone }));
  },
  async booking(id) { return (await this.bookings()).find(b => b.id === id) || null; },
  async takenSlots() { const { data } = await sb.rpc('taken_slots'); return (data || []).map(r => r.teacher_id + '|' + ms(r.starts_at)); },
  // --- Avis (le serveur vérifie qu'il y a bien eu un cours terminé, et calcule le nom affiché) ---
  async reviewTargets() {
    const m = await this.me(), since = new Date(Date.now() - REVIEW_DAYS * 864e5).toISOString();
    const rows = ok(await sb.from('bookings').select('teacher_id, child_id, starts_at, children(first_name), teachers(color, profiles(full_name))').eq('parent_id', m.id).eq('status', 'done').gte('starts_at', since));
    const mine = ok(await sb.from('reviews').select('*').eq('parent_id', m.id));
    const out = new Map();
    for (const b of rows) { const k = b.teacher_id + '|' + b.child_id, at = ms(b.starts_at), x = out.get(k);
      if (!x || x.last_at < at) out.set(k, { teacher_id: b.teacher_id, child_id: b.child_id, last_at: at, teacher_name: b.teachers?.profiles?.full_name, teacher_color: b.teachers?.color, child_name: b.children?.first_name }); }
    return [...out.values()].map(x => ({ ...x, review: mine.find(r => r.teacher_id === x.teacher_id && r.child_id === x.child_id) || null }));
  },
  async myAuthorName(child_id) {
    const m = await this.me(), c = ok(await sb.from('children').select('first_name, is_adult').eq('id', child_id).single());
    const parts = (m.full_name || '').trim().split(/\s+/);
    return authorName(c.is_adult ? parts[0] : c.first_name, parts.slice(1).join(' '));
  },
  async saveReview({ teacher_id, child_id, rating, criteria = {}, comment = '' }) {
    const m = await this.me();
    const { error } = await sb.from('reviews').upsert({ teacher_id, child_id, parent_id: m.id, rating, criteria, comment: String(comment).slice(0, COMMENT_MAX) }, { onConflict: 'teacher_id,child_id' });
    if (error) throw new Error(/review not allowed/.test(error.message) ? `Seuls les élèves qui ont suivi un cours avec cet enseignant ces ${REVIEW_DAYS} derniers jours peuvent donner leur avis.` : fr(error.message));
  },
  async teacherReviews(teacher_id) {
    return ok(await sb.from('reviews').select('*').eq('teacher_id', teacher_id).order('updated_at', { ascending: false }))
      .map(r => ({ ...r, created_at: ms(r.created_at), updated_at: ms(r.updated_at), replied_at: ms(r.replied_at) }));
  },
  async replyReview(id, reply) { ok(await sb.from('reviews').update({ reply: String(reply).trim().slice(0, REPLY_MAX) }).eq('id', id)); },
  async flagReview(id, reason) {
    const { error } = await sb.from('review_flags').insert({ review_id: id, reason });
    if (error && error.code !== '23505') throw new Error(fr(error.message));
  },
  async flaggedReviews() {
    const fl = ok(await sb.from('review_flags').select('reason, reviews(*, teachers(profiles(full_name)))').eq('handled', false));
    const m = new Map(); for (const f of fl) { const r = f.reviews; if (!r) continue; const x = m.get(r.id) || { ...r, teacher_name: r.teachers?.profiles?.full_name, reasons: [] }; x.reasons.push(f.reason); m.set(r.id, x); }
    return [...m.values()];
  },
  async moderateReview(id, hide) {
    ok(await sb.from('reviews').update({ hidden: !!hide }).eq('id', id));
    ok(await sb.from('review_flags').update({ handled: true }).eq('review_id', id));
  },
  async seatsTaken() { const { data } = await sb.rpc('seats_taken'); const m = {}; for (const r of data || []) m[r.offer_id + '|' + ms(r.starts_at)] = r.n; return m; },
  async myOffers() { const m = await this.me(); return ok(await sb.from('offers').select('*').eq('teacher_id', m.id).order('created_at')).map(o => ({ ...o, price_hour: +o.price_hour })); },
  async saveOffer(o) {
    const m = await this.me(), x = normalize({ ...o, teacher_id: m.id });
    const pb = problems(x); if (pb.length) throw new Error(pb[0]);
    const mine = await this.myOffers();
    if (x.active && mine.some(y => y.id !== x.id && y.active && overlaps(x, y))) throw new Error('Un de vos autres cours a déjà lieu à cette heure-là. Changez l\'horaire.');
    const row = { teacher_id: m.id, title: x.title || null, description: x.description || null, level: x.level, subject: x.subject, audience: x.audience, gender: x.gender, languages: x.languages, free: x.free, price_hour: x.price_hour, duration_min: x.duration_min, visibility: x.visibility, capacity: x.capacity, slots: x.slots, active: x.active };
    return x.id ? ok(await sb.from('offers').update(row).eq('id', x.id).select().single()) : ok(await sb.from('offers').insert(row).select().single());
  },
  async deleteOffer(id) {
    const { count } = await sb.from('bookings').select('id', { count: 'exact', head: true }).eq('offer_id', id).eq('status', 'booked').gte('starts_at', new Date().toISOString());
    if (count) throw new Error('Des élèves ont réservé ce cours : mettez-le en pause au lieu de le supprimer, et honorez les séances déjà réservées.');
    ok(await sb.from('offers').delete().eq('id', id));
  },
  async book({ offer_id, child_id, starts_at, focus_surah }) {
    const m = await this.me();
    // Le serveur recalcule tout à partir du cours (enseignant, prix, format, salle) : teacher_id n'est qu'une valeur provisoire.
    const o = ok(await sb.from('offers').select('teacher_id').eq('id', offer_id).single());
    const { data, error } = await sb.from('bookings').insert({ offer_id, teacher_id: o.teacher_id, child_id, parent_id: m.id, starts_at: iso(starts_at), focus_surah }).select().single();
    if (error) {
      const E = { 'group full': 'Cette séance de groupe est complète. Choisissez une autre date.', 'slot not in offer': 'Cet horaire ne fait pas partie du cours.', 'offer not available': 'Ce cours n\'est plus proposé.', 'children only': 'Ce cours est réservé aux enfants.', 'adults only': 'Ce cours est réservé aux adultes.' };
      const k = Object.keys(E).find(k => error.message.includes(k));
      throw new Error(k ? E[k] : error.code === '23505' ? (/child_once/.test(error.message) ? 'Vous êtes déjà inscrit à cette séance.' : 'Ce créneau vient d\'être réservé par un autre élève. Choisissez-en un autre.') : fr(error.message));
    }
    return { ...data, starts_at: ms(data.starts_at) };
  },
  async cancelBooking(id) {
    const { error } = await sb.from('bookings').update({ status: 'cancelled' }).eq('id', id);
    if (error) throw new Error(/late cancel/.test(error.message) ? `Un cours payant ne s'annule plus moins de ${CANCEL_HOURS} h avant. Contactez l'équipe en cas de problème.` : fr(error.message));
  },
  async updateBooking(id, patch) { ok(await sb.from('bookings').update(patch).eq('id', id)); },

  // Programme de mémorisation : gardé aussi sur l'appareil, pour s'ouvrir sans réseau.
  async hifzPlan(child_id) {
    let local = null; try { local = JSON.parse(localStorage.getItem('alk.hifz.' + child_id) || 'null'); } catch (e) { /* */ }
    try {
      const { data, error } = await sb.from('hifz_plans').select('plan, updated_at').eq('child_id', child_id).maybeSingle();
      if (error) throw error;
      const remote = data?.plan || null;
      // Deux appareils : pour un même programme, celui qui a le plus d'alluwas lavées gagne (une alluwa lavée
      // hors connexion n'est jamais perdue) ; sinon, le plus récent. Le gagnant local est renvoyé à la base.
      const same = local && remote && local.created === remote.created;
      const pick = !local ? remote : !remote ? local
        : same && local.done.length !== remote.done.length ? (local.done.length > remote.done.length ? local : remote)
        : (local.saved || 0) > (remote.saved || 0) ? local : remote;
      if (pick && pick === local && pick !== remote) sb.from('hifz_plans').upsert({ child_id, plan: local, updated_at: new Date().toISOString() }).then(() => {}, () => {});
      return pick?.stopped ? null : pick;
    } catch (e) { return local; }
  },
  async saveHifz(child_id, plan) {
    if (plan) plan.saved = Date.now();
    try { plan ? localStorage.setItem('alk.hifz.' + child_id, JSON.stringify(plan)) : localStorage.removeItem('alk.hifz.' + child_id); } catch (e) { /* */ }
    // Un programme arrêté laisse une marque datée : un autre appareil ne le fait pas revenir.
    const q = sb.from('hifz_plans').upsert({ child_id, plan: plan || { stopped: true, saved: Date.now() }, updated_at: new Date().toISOString() });
    const { error } = await q; if (error) throw error;
  },
  async memorization(child_id) {
    const rows = ok(await sb.from('memorization').select('*').eq('child_id', child_id));
    return Object.fromEntries(rows.map(r => [r.surah, { ...r, due_at: ms(r.due_at), last_reviewed_at: ms(r.last_reviewed_at) }]));
  },
  async setMemo(child_id, surah, item) {
    if (!item) return ok(await sb.from('memorization').delete().match({ child_id, surah }));
    const { state, ease, interval_days, reps } = item;
    ok(await sb.from('memorization').upsert({ child_id, surah, state, ease, interval_days: interval_days || 0, reps: reps || 0, due_at: iso(item.due_at), last_reviewed_at: iso(item.last_reviewed_at), updated_at: new Date().toISOString() }));
  },
  async evaluations(child_id, surah) { let q = sb.from('ayah_evaluations').select('*').eq('child_id', child_id); if (surah != null) q = q.eq('surah', surah); return ok(await q); },
  async setEvaluation({ child_id, surah, ayah, grade, booking_id }) {
    const m = await this.me();
    ok(await sb.from('ayah_evaluations').delete().match({ child_id, surah, ayah, teacher_id: m.id }));
    if (grade) ok(await sb.from('ayah_evaluations').insert({ child_id, surah, ayah, grade, booking_id, teacher_id: m.id }));
  },
  async reports(child_id) {
    let q = sb.from('reports').select('*, teachers(profiles(full_name)), children(first_name)').order('created_at', { ascending: false });
    if (child_id) q = q.eq('child_id', child_id);
    else if (this.acting()) q = me_.role === 'teacher' ? q.eq('teacher_id', me_.id) : q.in('child_id', (await this.children()).map(c => c.id));
    return ok(await q).map(r => ({ ...r, created_at: ms(r.created_at), teacher_name: r.teachers?.profiles?.full_name, child_name: r.children?.first_name }));
  },
  async addReport(r) { const m = await this.me(); ok(await sb.from('reports').insert({ ...r, teacher_id: m.id })); },

  async lessons(child_id) {
    const rows = ok(await sb.from('lesson_progress').select('*').eq('child_id', child_id));
    return Object.fromEntries(rows.map(r => [r.lesson_id, { ...r, completed_at: ms(r.completed_at) }]));
  },
  async saveLesson(child_id, lesson_id, score, passed) {
    const cur = ok(await sb.from('lesson_progress').select('*').match({ child_id, lesson_id }).maybeSingle());
    ok(await sb.from('lesson_progress').upsert({ child_id, lesson_id, score: Math.max(score, cur?.score || 0), passed: passed || !!cur?.passed, completed_at: new Date().toISOString() }));
  },
  async rewards(child_id) { return ok(await sb.from('rewards').select('*').eq('child_id', child_id).maybeSingle()) || { child_id, stars: 0, streak: 0, games_won: 0, reviews: 0, listened: 0 }; },
  async bump(child_id, delta) {
    let r = nextStreak(await this.rewards(child_id));
    r = { ...r }; for (const k in delta) r[k] = (r[k] || 0) + delta[k];
    ok(await sb.from('rewards').upsert(r)); return r;
  },

  async recitations(child_id) {
    let q = sb.from('recitations').select('*, children(first_name)').order('created_at', { ascending: false });
    if (child_id) q = q.eq('child_id', child_id);
    else if (this.acting()) q = q.in('child_id', (me_.role === 'teacher' ? await this.students() : await this.children()).map(c => c.id));
    return ok(await q).map(r => ({ ...r, created_at: ms(r.created_at), child_name: r.children?.first_name }));
  },
  async addRecitation(child_id, surah, blob) {
    const path = `${child_id}/${Date.now()}.${(blob.type.split('/')[1] || 'webm').split(';')[0]}`;
    ok(await sb.storage.from('recitations').upload(path, blob, { contentType: blob.type }));
    ok(await sb.from('recitations').insert({ child_id, surah, storage_path: path }));
  },
  async recitationUrl(r) { const d = ok(await sb.storage.from('recitations').createSignedUrl(r.storage_path, 3600)); return d.signedUrl; },
  async reviewRecitation(id, feedback) { const m = await this.me(); ok(await sb.from('recitations').update({ status: 'reviewed', feedback, teacher_id: m.id }).eq('id', id)); },

  async payouts() { let q = sb.from('payouts').select('*, teachers(profiles(full_name))').order('created_at', { ascending: false }); if (this.acting()) q = q.eq('teacher_id', me_.id); return ok(await q).map(p => ({ ...p, created_at: ms(p.created_at), paid_at: ms(p.paid_at), teacher_name: p.teachers?.profiles?.full_name })); },
  async requestPayout({ amount_fcfa, sessions, method }) { const m = await this.me(); ok(await sb.from('payouts').insert({ teacher_id: m.id, amount_fcfa, sessions, method })); },
  async markPaid(id) { ok(await sb.from('payouts').update({ status: 'paid', paid_at: new Date().toISOString() }).eq('id', id)); },
  // Journal technique d'un appel en direct (diagnostic d'une coupure) : déposé par l'appareil, lu par les administrateurs.
  async reportCall(room, reason, lines) { try { await sb.from('call_logs').insert({ room: String(room).slice(0, 80), reason: String(reason).slice(0, 40), ua: navigator.userAgent.slice(0, 300), lines: (lines || []).slice(-60) }); } catch (e) { /* */ } },
  async verifyTeacher(id, v) { ok(await sb.from('teachers').update({ verified: v, verified_at: v ? new Date().toISOString() : null }).eq('id', id)); },
  async safetyReport(booking_id, body) { const m = await this.me(); ok(await sb.from('safety_reports').insert({ reporter_id: m.id, booking_id, body })); },
  async safetyReports() { return ok(await sb.from('safety_reports').select('*, profiles(full_name)').order('created_at', { ascending: false })).map(s => ({ ...s, created_at: ms(s.created_at), reporter_name: s.profiles?.full_name })); },
  async resolveSafety(id) { ok(await sb.from('safety_reports').update({ resolved: true }).eq('id', id)); },
  async ownerCommission() { const r = (ok(await sb.rpc('owner_commission')) || [])[0] || {}; return { commission: +r.commission || 0, paid: +r.paid_count || 0 }; },
  async adminUsers() { return (ok(await sb.rpc('admin_users')) || []).map(u => ({ ...u, created_at: ms(u.created_at), last_sign_in_at: u.last_sign_in_at ? ms(u.last_sign_in_at) : null })); },
  async adminSetRole(uid, role) { ok(await sb.rpc('admin_set_role', { uid, new_role: role })); },
  async adminBlock(uid, blocked) { ok(await sb.rpc('admin_block', { uid, blocked })); },
  async adminConfirmEmail(uid) { ok(await sb.rpc('admin_confirm_email', { uid })); },
  async adminStats() {
    const c = async (t, f) => { let q = sb.from(t).select('*', { count: 'exact', head: true }); if (f) q = f(q); const { count } = await q; return count || 0; };
    return { families: await c('profiles', q => q.eq('role', 'parent')), adults: await c('profiles', q => q.eq('role', 'student')), children: await c('children', q => q.eq('is_adult', false)), teachers: await c('teachers', q => q.eq('verified', true)), volunteers: await c('teachers', q => q.eq('verified', true).eq('volunteer', true)), pending: await c('teachers', q => q.eq('verified', false)),
      upcoming: await c('bookings', q => q.eq('status', 'booked').gte('starts_at', new Date().toISOString())), done: await c('bookings', q => q.eq('status', 'done')),
      paid: await c('bookings', q => q.eq('is_free', false).neq('status', 'cancelled')), free: await c('bookings', q => q.eq('is_free', true).neq('status', 'cancelled')), offers: await c('offers', q => q.eq('active', true)),
      ...(await (async () => { const m = await this.me(); if (!m.owner) return { commission: null }; const r = (ok(await sb.rpc('owner_commission')) || [])[0] || {}; return { commission: +r.commission || 0, paid: +r.paid_count || 0 }; })()) };
  },

  classChannel(room, onMsg, onStatus) { return liveChannel(room, onMsg, sb, onStatus); },
  /** Cours publics en direct maintenant (fil « En direct »). */
  async liveNow() { const { data, error } = await sb.rpc('live_now'); if (error) throw error; return (data || []).map(r => ({ ...r, starts_at: ms(r.starts_at) })); },
};

export const api = isDemo() ? demo : supa;
