// Gamification de l'espace enfant : étoiles, niveaux (du grain au baobab) et badges.
export const LEVELS = [
  { min: 0, name: 'Graine', icon: 'seed' },
  { min: 40, name: 'Pousse', icon: 'sprout' },
  { min: 120, name: 'Arbuste', icon: 'bush' },
  { min: 300, name: 'Jeune baobab', icon: 'young' },
  { min: 700, name: 'Grand baobab', icon: 'baobab' }
];

export function levelOf(stars) {
  let i = 0;
  while (i + 1 < LEVELS.length && stars >= LEVELS[i + 1].min) i++;
  const cur = LEVELS[i], next = LEVELS[i + 1];
  return { ...cur, index: i, next, progress: next ? (stars - cur.min) / (next.min - cur.min) : 1 };
}

// Chaque badge se débloque à partir de l'état de l'enfant (mémorisation, série, jeux).
export const BADGES = [
  { id: 'first', name: 'Première sourate', desc: 'Mémoriser une première sourate', test: s => s.memorized >= 1 },
  { id: 'fatiha', name: 'La Mère du Livre', desc: 'Mémoriser Al-Fatiha', test: s => s.memSet.has(1) },
  { id: 'quls', name: 'Les trois Qul', desc: 'Al-Ikhlas, Al-Falaq et An-Nas', test: s => [112, 113, 114].every(n => s.memSet.has(n)) },
  { id: 'ten', name: 'Dix sourates', desc: 'Mémoriser 10 sourates', test: s => s.memorized >= 10 },
  { id: 'amma', name: 'Juz Amma complet', desc: 'Les 37 sourates du Juz Amma', test: s => s.ammaDone >= 37 },
  { id: 'streak7', name: 'Une semaine fidèle', desc: '7 jours d\'affilée', test: s => s.streak >= 7 },
  { id: 'streak30', name: 'Un mois de constance', desc: '30 jours d\'affilée', test: s => s.streak >= 30 },
  { id: 'games10', name: 'Joueur assidu', desc: 'Réussir 10 jeux', test: s => s.gamesWon >= 10 },
  { id: 'review', name: 'Gardien de la mémoire', desc: '20 révisions faites', test: s => s.reviews >= 20 },
  { id: 'listener', name: 'Oreille attentive', desc: 'Écouter 50 versets', test: s => s.listened >= 50 }
];

export function computeBadges(stats) {
  return BADGES.map(b => ({ ...b, unlocked: !!b.test(stats) }));
}

// Illustrations des niveaux : un petit baobab qui grandit.
export function levelArt(icon, size = 120) {
  const trunk = { seed: 0, sprout: 0, bush: 10, young: 18, baobab: 26 }[icon];
  const crown = { seed: 0, sprout: 12, bush: 22, young: 32, baobab: 44 }[icon];
  return `<svg viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true">
    <ellipse cx="60" cy="104" rx="44" ry="8" fill="var(--sand)"/>
    ${icon === 'seed' ? '<ellipse cx="60" cy="96" rx="9" ry="7" fill="#8a5a2b"/><path d="M60 90 q2 -6 6 -8" stroke="#3fb48f" stroke-width="3" fill="none" stroke-linecap="round"/>' : ''}
    ${icon === 'sprout' ? '<path d="M60 102 V80" stroke="#2f7d5a" stroke-width="4" stroke-linecap="round"/><ellipse cx="50" cy="78" rx="11" ry="6" fill="#3fb48f" transform="rotate(-25 50 78)"/><ellipse cx="70" cy="74" rx="12" ry="6" fill="#3fb48f" transform="rotate(25 70 74)"/>' : ''}
    ${trunk ? `<path d="M${60 - trunk / 2} 104 Q60 ${80 - trunk} ${60 - trunk / 3} ${66 - trunk} L${60 + trunk / 3} ${66 - trunk} Q60 ${80 - trunk} ${60 + trunk / 2} 104 Z" fill="#9b6a3c"/>
    <ellipse cx="60" cy="${58 - trunk}" rx="${crown}" ry="${crown * .55}" fill="#2f7d5a"/><ellipse cx="${60 - crown * .4}" cy="${54 - trunk}" rx="${crown * .5}" ry="${crown * .35}" fill="#3fb48f"/>
    <ellipse cx="${60 + crown * .45}" cy="${56 - trunk}" rx="${crown * .45}" ry="${crown * .3}" fill="#3fb48f"/>` : ''}
  </svg>`;
}
