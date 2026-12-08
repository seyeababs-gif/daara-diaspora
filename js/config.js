// Configuration de la plateforme.
// Laissez SUPABASE_URL vide pour lancer le mode démo (données stockées dans le navigateur).
// Pour la production, renseignez les clés de votre projet Supabase (voir README.md).
export const CONFIG = {
  APP_NAME: 'Daara Diaspora',

  SUPABASE_URL: '',        // ex. https://xxxx.supabase.co
  SUPABASE_ANON_KEY: '',   // clé publique "anon" (jamais la clé service_role)

  // Visioconférence : préfixe des salles Jitsi. En production, utilisez votre propre
  // serveur Jitsi ou 8x8 JaaS (voir README) pour garder la maîtrise des enregistrements.
  JITSI_DOMAIN: 'meet.jit.si',
  ROOM_PREFIX: 'DaaraDiaspora',
  // Passez à true une fois l'enregistrement des séances activé sur votre serveur vidéo (Jibri ou JaaS).
  RECORDING: false,

  // Liens de paiement Stripe (Payment Links) pour chaque formule. Vides = paiement simulé.
  STRIPE_LINKS: { decouverte: '', regulier: '', hifz: '' },

  QURAN_API: 'https://api.alquran.cloud/v1',
  AUDIO_BASE: 'https://everyayah.com/data',

  SESSION_MINUTES: 45,
  TEACHER_RATE_FCFA: 6000,  // rémunération enseignant par séance
  EUR_TO_FCFA: 655.957
};

export const PLANS = [
  { id: 'decouverte', name: 'Découverte', price: 45, perWeek: 2, desc: '2 cours par semaine, idéal pour démarrer' },
  { id: 'regulier', name: 'Régulier', price: 65, perWeek: 3, desc: '3 cours par semaine, le rythme recommandé' },
  { id: 'hifz', name: 'Hifz intensif', price: 95, perWeek: 5, desc: '5 cours par semaine pour la mémorisation' }
];

export const isDemo = () => !CONFIG.SUPABASE_URL || !CONFIG.SUPABASE_ANON_KEY;
