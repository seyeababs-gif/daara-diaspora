// Configuration de la plateforme.
// Laissez SUPABASE_URL vide pour lancer le mode démo (données stockées dans le navigateur).
// Pour la production, renseignez les clés de votre projet Supabase (voir README.md).
export const CONFIG = {
  APP_NAME: 'Daara Diaspora',

  // Phase de conception : pas d'authentification. Chacun choisit son espace (parent, élève, enseignant, admin)
  // sans mot de passe, avec des données d'exemple gardées dans son navigateur.
  // Passez à false pour activer les vrais comptes Supabase (déjà installés et testés).
  DESIGN_MODE: true,
  // Espace enfants / parents : masqué pour l'instant (l'application se concentre sur l'élève qui apprend et écoute).
  KIDS: false,

  SUPABASE_URL: 'https://kpsltmttwaljrzsdjsoq.supabase.co',
  // Clé publique « anon » : elle est faite pour être dans le navigateur, la sécurité vient des règles RLS.
  // Ne mettez jamais ici la clé « service_role ».
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtwc2x0bXR0d2FsanJ6c2Rqc29xIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3OTkwMDQsImV4cCI6MjExMjM3NTAwNH0.63T2D-C5CGQ-yB3kJble0QO7smcSwf3GJvlTzyhDa6Q',

  // Visioconférence : préfixe des salles Jitsi. En production, utilisez votre propre
  // serveur Jitsi ou 8x8 JaaS (voir README) pour garder la maîtrise des enregistrements.
  JITSI_DOMAIN: 'meet.jit.si',
  ROOM_PREFIX: 'DaaraDiaspora',
  // Passez à true une fois l'enregistrement des séances activé sur votre serveur vidéo (Jibri ou JaaS).
  RECORDING: false,

  // Liens de paiement Stripe (Payment Links) pour chaque formule. Vides = paiement simulé.
  STRIPE_LINKS: { decouverte: '', regulier: '', hifz: '', adulte_essentiel: '', adulte_regulier: '', adulte_intensif: '' },

  QURAN_API: 'https://api.alquran.cloud/v1',
  AUDIO_BASE: 'https://everyayah.com/data',

  SESSION_MINUTES: 45,
  TEACHER_RATE_FCFA: 6000,  // rémunération enseignant par séance (les bénévoles ne sont pas payés)
  MAX_FREE_UPCOMING: 2,     // cours gratuits à venir maximum par élève, pour partager les bénévoles
  EUR_TO_FCFA: 655.957
};

export const PLANS = [
  { id: 'decouverte', name: 'Découverte', price: 45, perWeek: 2, desc: '2 cours par semaine, idéal pour démarrer' },
  { id: 'regulier', name: 'Régulier', price: 65, perWeek: 3, desc: '3 cours par semaine, le rythme recommandé' },
  { id: 'hifz', name: 'Hifz intensif', price: 95, perWeek: 5, desc: '5 cours par semaine pour la mémorisation' }
];

export const PLANS_ADULT = [
  { id: 'adulte_essentiel', name: 'Essentiel', price: 49, perWeek: 2, desc: '2 cours par semaine, en soirée ou le week-end' },
  { id: 'adulte_regulier', name: 'Régulier', price: 69, perWeek: 3, desc: '3 cours par semaine pour progresser vite' },
  { id: 'adulte_intensif', name: 'Intensif', price: 99, perWeek: 5, desc: '5 cours par semaine, idéal pour le hifz ou l\'ijaza' }
];

// Parcours, rangés dans l'ordre logique d'apprentissage : on apprend d'abord à lire, puis à bien réciter,
// puis on mémorise de plus en plus, jusqu'à l'ijaza. L'Akhdari (fiqh) se suit à part, à tout moment.
// Chaque parcours a sa couleur, tirée de la palette du site (vert, or, sable, terre) :
// turquoise, bleu fleuve, vert daara, or, latérite, brun manuscrit. Elle s'affiche quand le parcours est choisi.
export const GOAL_GROUPS = [
  { id: 'coran', name: 'Le Coran, étape par étape' },
  { id: 'fiqh', name: 'Comprendre sa pratique' }
];
export const GOALS = [
  { id: 'lecture', short: 'Lire le Coran', group: 'coran', step: 1, color: '#2a8577', name: 'Apprendre à lire le Coran', desc: 'De l\'alphabet arabe à une lecture fluide, avec la qaïda nourania.' },
  { id: 'tajwid', short: 'Tajwid', group: 'coran', step: 2, color: '#3d6a96', name: 'Perfectionner sa récitation', desc: 'Les règles du tajwid appliquées verset par verset avec votre enseignant.' },
  { id: 'amma', short: 'Juz Amma', group: 'coran', step: 3, color: '#1f6b4f', name: 'Mémoriser le Juz Amma', desc: 'Les 37 sourates courtes récitées dans la prière.' },
  { id: 'essentielles', short: 'Sourates essentielles', group: 'coran', step: 4, color: '#b8860b', name: 'Les sourates essentielles', desc: 'Al-Kahf, Ya-Sin, Ar-Rahman, Al-Waqi\'a, Al-Mulk, As-Sajda et les dernières sourates.' },
  { id: 'ijaza', short: 'Ijaza', group: 'coran', step: 5, color: '#a3472f', name: 'Viser une ijaza', desc: 'Mémorisation complète et récitation validée par un enseignant habilité.' },
  { id: 'akhdari', short: 'Al-Akhdari', group: 'fiqh', step: 0, color: '#7d5f3a', name: 'Étudier Al-Akhdari', desc: 'Le fiqh malikite de base enseigné au daara : la purification et la prière.' }
];

export const hasBackend = () => !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);
// La démonstration reste accessible même quand la vraie base est branchée (bouton sur la page de connexion).
const forcedDemo = () => { try { return localStorage.getItem('daara.forceDemo') === '1'; } catch (e) { return false; } };
export const isDemo = () => CONFIG.DESIGN_MODE || !hasBackend() || forcedDemo();
export function setDemo(on) { try { on ? localStorage.setItem('daara.forceDemo', '1') : localStorage.removeItem('daara.forceDemo'); } catch (e) { /* */ } location.hash = '#/'; location.reload(); }
