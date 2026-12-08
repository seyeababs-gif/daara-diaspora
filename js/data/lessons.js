// Cours intégrés : lecture de l'arabe coranique (inspiré de la qaïda nourania) et tajwid.
// Chaque leçon a des cartes à découvrir puis un exercice généré. Les exemples de tajwid
// renvoient à des versets précis, que l'élève peut écouter récités.

/* ---------- Les lettres ---------- */
// [lettre, nom, son en lettres latines, comment la prononcer]
export const LETTERS = [
  ['ا', 'Alif', 'a', 'Porte la voyelle « a ». Allongée, elle donne le « â » long.'],
  ['ب', 'Bā', 'b', 'Comme le « b » français.'],
  ['ت', 'Tā', 't', 'Comme le « t » français, langue derrière les dents du haut.'],
  ['ث', 'Thā', 'th', 'Comme le « th » anglais de « think » : bout de la langue entre les dents.'],
  ['ج', 'Jīm', 'dj', 'Comme « dj » dans « djembé ».'],
  ['ح', 'Ḥā', 'ḥ', 'Un « h » soufflé, fort, qui vient du milieu de la gorge, sans raclement.'],
  ['خ', 'Khā', 'kh', 'Un son raclé au fond de la gorge, comme la « jota » espagnole.'],
  ['د', 'Dāl', 'd', 'Comme le « d » français.'],
  ['ذ', 'Dhāl', 'dh', 'Comme le « th » anglais de « this » : langue entre les dents, avec la voix.'],
  ['ر', 'Rā', 'r', 'Un « r » roulé du bout de la langue.'],
  ['ز', 'Zāy', 'z', 'Comme le « z » français.'],
  ['س', 'Sīn', 's', 'Comme le « s » de « sable ».'],
  ['ش', 'Shīn', 'ch', 'Comme le « ch » de « chat ».'],
  ['ص', 'Ṣād', 'ṣ', 'Un « s » épais : l\'arrière de la langue se relève, le son devient plus grave.'],
  ['ض', 'Ḍād', 'ḍ', 'Un « d » épais : le bord de la langue s\'appuie contre les molaires.'],
  ['ط', 'Ṭā', 'ṭ', 'Un « t » épais, langue relevée, son grave.'],
  ['ظ', 'Ẓā', 'ẓ', 'Un « dh » épais : langue entre les dents, relevée vers le palais.'],
  ['ع', 'ʿAyn', 'ʿ', 'Un son du milieu de la gorge, sans équivalent en français : la gorge se resserre.'],
  ['غ', 'Ghayn', 'gh', 'Comme le « r » grasseyé parisien.'],
  ['ف', 'Fā', 'f', 'Comme le « f » français.'],
  ['ق', 'Qāf', 'q', 'Un « k » profond, prononcé tout au fond de la bouche, près de la luette.'],
  ['ك', 'Kāf', 'k', 'Comme le « k » français.'],
  ['ل', 'Lām', 'l', 'Comme le « l » français.'],
  ['م', 'Mīm', 'm', 'Comme le « m » français.'],
  ['ن', 'Nūn', 'n', 'Comme le « n » français.'],
  ['ه', 'Hā', 'h', 'Un « h » léger et expiré, comme dans l\'anglais « hello ».'],
  ['و', 'Wāw', 'w', 'Comme le « w » de « week-end ». Allongée, elle donne le « oû » long.'],
  ['ي', 'Yā', 'y', 'Comme le « y » de « yaourt ». Allongée, elle donne le « î » long.']
];
const L = Object.fromEntries(LETTERS.map(l => [l[0], { ch: l[0], name: l[1], tr: l[2], how: l[3] }]));
// Lettres qui ne s'attachent jamais à la lettre suivante
export const NON_JOINING = new Set(['ا', 'د', 'ذ', 'ر', 'ز', 'و']);

const FATHA = 'َ', KASRA = 'ِ', DAMMA = 'ُ', SUKUN = 'ْ', SHADDA = 'ّ';
const TANWIN_F = 'ً', TANWIN_K = 'ٍ', TANWIN_D = 'ٌ';
const TAT = 'ـ';
// Consonnes « simples » pour les exercices de voyelles, avec leur son en français
const SIMPLE = [['ب', 'b'], ['ت', 't'], ['د', 'd'], ['ر', 'r'], ['س', 's'], ['ف', 'f'], ['ك', 'k'], ['ل', 'l'], ['م', 'm'], ['ن', 'n'], ['ج', 'dj'], ['ز', 'z']];

const pick = (arr, n, not = []) => { const pool = arr.filter(x => !not.includes(x)); const out = []; while (out.length < n && pool.length) out.push(pool.splice(Math.random() * pool.length | 0, 1)[0]); return out; };
const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [b[i], b[j]] = [b[j], b[i]]; } return b; };
const mcq = (prompt, answer, distractors, opts = {}) => ({ prompt, answer, options: shuffle([answer, ...distractors]), ...opts });

/* Exercice : reconnaître les lettres d'une leçon */
function letterQuiz(chars) {
  const all = LETTERS.map(l => l[0]);
  return () => shuffle(chars.flatMap(c => [
    mcq(`<span class="glyph">${c}</span><span class="q">Comment s'appelle cette lettre ?</span>`, L[c].name, pick(all, 3, [c]).map(x => L[x].name)),
    mcq(`<span class="q">Touchez la lettre <b>${L[c].name}</b></span>`, c, pick(chars.length >= 4 ? chars : all, 3, [c]), { arabic: true })
  ])).slice(0, Math.min(10, chars.length * 2));
}

/* ---------- Cours de lecture ---------- */
const letterLesson = (id, title, chars, extra = '') => ({
  id, course: 'lecture', unit: 'Les lettres', title,
  intro: `Découvrez ${chars.length} lettres : leur nom, leur son et comment les prononcer. ${extra}`.trim(),
  cards: chars.map(c => ({ big: c, title: `${L[c].name} · « ${L[c].tr} »`, text: L[c].how, speak: c + FATHA })),
  quiz: letterQuiz(chars)
});

const vowelSyllables = mark => SIMPLE.slice(0, 8).map(([c, tr]) => ({ ar: c + mark, tr }));

export const READING = [
  letterLesson('lec-1', 'Alif, Bā, Tā, Thā', ['ا', 'ب', 'ت', 'ث'], 'Bā, Tā et Thā ont la même forme : seuls les points changent.'),
  letterLesson('lec-2', 'Jīm, Ḥā, Khā', ['ج', 'ح', 'خ'], 'Même forme, points différents : un point dessous, aucun point, un point dessus.'),
  letterLesson('lec-3', 'Dāl, Dhāl, Rā, Zāy', ['د', 'ذ', 'ر', 'ز'], 'Ces quatre lettres ne s\'attachent jamais à la lettre qui suit.'),
  letterLesson('lec-4', 'Sīn, Shīn, Ṣād, Ḍād', ['س', 'ش', 'ص', 'ض']),
  letterLesson('lec-5', 'Ṭā, Ẓā, ʿAyn, Ghayn', ['ط', 'ظ', 'ع', 'غ']),
  letterLesson('lec-6', 'Fā, Qāf, Kāf, Lām', ['ف', 'ق', 'ك', 'ل'], 'Fā a un point, Qāf en a deux.'),
  letterLesson('lec-7', 'Mīm, Nūn, Hā, Wāw, Yā', ['م', 'ن', 'ه', 'و', 'ي']),
  {
    id: 'lec-8', course: 'lecture', unit: 'Les lettres', title: 'Les formes attachées',
    intro: 'Dans un mot, les lettres s\'attachent entre elles et changent un peu de forme : au début, au milieu et à la fin du mot. Six lettres (ا د ذ ر ز و) ne s\'attachent jamais à la suivante.',
    cards: ['ب', 'ج', 'س', 'ع', 'ه', 'م', 'ي', 'ر'].map(c => ({
      big: NON_JOINING.has(c) ? `${c}  ${TAT}${c}` : `${c}${TAT}  ${TAT}${c}${TAT}  ${TAT}${c}`,
      title: L[c].name, text: NON_JOINING.has(c) ? 'Seule, puis attachée à la lettre d\'avant. Elle ne s\'attache pas à la suivante.' : 'Au début, au milieu, puis à la fin d\'un mot (de droite à gauche).'
    })),
    quiz: () => shuffle(['ب', 'ج', 'س', 'ع', 'ه', 'م', 'ي', 'ف', 'ق', 'ك', 'ل', 'ن'].map(c =>
      mcq(`<span class="glyph">${TAT}${c}${TAT}</span><span class="q">Quelle lettre est au milieu de ce mot ?</span>`, c, pick(['ب', 'ج', 'س', 'ع', 'ه', 'م', 'ي', 'ف', 'ق', 'ك', 'ل', 'ن'], 3, [c]), { arabic: true }))).slice(0, 8)
  },
  {
    id: 'lec-9', course: 'lecture', unit: 'Les voyelles', title: 'Fatḥa, kasra, ḍamma',
    intro: 'Les voyelles courtes sont de petits signes. La fatḥa (trait au-dessus) donne « a », la kasra (trait en dessous) donne « i », la ḍamma (petit wāw au-dessus) donne « ou ».',
    cards: [
      { big: 'بَ', title: 'Fatḥa : « ba »', text: 'Petit trait au-dessus de la lettre.', speak: 'بَ' },
      { big: 'بِ', title: 'Kasra : « bi »', text: 'Petit trait sous la lettre.', speak: 'بِ' },
      { big: 'بُ', title: 'Ḍamma : « bou »', text: 'Petit wāw au-dessus de la lettre.', speak: 'بُ' },
      { big: 'كَتَبَ', title: '« ka-ta-ba »', text: 'Trois lettres, trois fatḥa : on lit syllabe par syllabe, de droite à gauche.', speak: 'كَتَبَ' }
    ],
    quiz: () => shuffle(SIMPLE.flatMap(([c, tr]) => [[FATHA, 'a'], [KASRA, 'i'], [DAMMA, 'ou']].map(([m, v]) => ({ c, tr, m, v })))).slice(0, 10)
      .map(({ c, tr, m, v }) => mcq(`<span class="glyph">${c}${m}</span><span class="q">Comment se lit cette syllabe ?</span>`, tr + v, ['a', 'i', 'ou'].filter(x => x !== v).map(x => tr + x).concat([pick(SIMPLE.filter(x => x[0] !== c), 1)[0][1] + v])))
  },
  {
    id: 'lec-10', course: 'lecture', unit: 'Les voyelles', title: 'Le soukoun',
    intro: 'Le soukoun est un petit rond au-dessus de la lettre : la lettre se prononce sans voyelle et se colle à la syllabe d\'avant.',
    cards: [
      { big: 'أَبْ', title: '« ab »', text: 'Le bā porte un soukoun : il ferme la syllabe.', speak: 'أَبْ' },
      { big: 'مِنْ', title: '« min »', text: 'Mot très fréquent dans le Coran (« de, parmi »).', speak: 'مِنْ' },
      { big: 'قُلْ', title: '« qoul »', text: '« Dis ! », premier mot de plusieurs sourates courtes.', speak: 'قُلْ' },
      { big: 'لَمْ', title: '« lam »', text: 'Comme dans « lam yalid » (Al-Ikhlas).', speak: 'لَمْ' }
    ],
    quiz: () => shuffle([['مِنْ', 'min', ['mina', 'man', 'moun']], ['قُلْ', 'qoul', ['qala', 'qil', 'qoula']], ['لَمْ', 'lam', ['lama', 'loum', 'lim']], ['عَنْ', "'an", ["'ana", "'in", "'oun"]], ['هُمْ', 'houm', ['houma', 'him', 'ham']], ['قَدْ', 'qad', ['qada', 'qid', 'qoud']]]
      .map(([ar, a, d]) => mcq(`<span class="glyph">${ar}</span><span class="q">Comment se lit ce mot ?</span>`, a, d)))
  },
  {
    id: 'lec-11', course: 'lecture', unit: 'Les voyelles', title: 'La chadda',
    intro: 'La chadda (petit « w » au-dessus) double la lettre : on la prononce deux fois, la première sans voyelle, la seconde avec.',
    cards: [
      { big: 'رَبِّ', title: '« rab-bi »', text: 'Le bā est doublé : « rab » puis « bi ». (Al-Fatiha, verset 2)', speak: 'رَبِّ' },
      { big: 'إِنَّ', title: '« in-na »', text: 'Le nūn est doublé et se prononce avec une résonance du nez.', speak: 'إِنَّ' },
      { big: 'ثُمَّ', title: '« thoum-ma »', text: '« Ensuite ». Le mīm est doublé.', speak: 'ثُمَّ' }
    ],
    quiz: () => shuffle([['رَبِّ', 'rabbi', ['rabi', 'raba', 'roubbi']], ['إِنَّ', 'inna', ['ina', 'anna', 'inni']], ['ثُمَّ', 'thoumma', ['thouma', 'thamma', 'thoummi']], ['كُلُّ', 'koullou', ['koulou', 'kalla', 'killi']], ['حَقَّ', 'ḥaqqa', ['ḥaqa', 'ḥouqqa', 'ḥiqqa']]]
      .map(([ar, a, d]) => mcq(`<span class="glyph">${ar}</span><span class="q">Comment se lit ce mot ?</span>`, a, d)))
  },
  {
    id: 'lec-12', course: 'lecture', unit: 'Les voyelles', title: 'Le tanwīn',
    intro: 'Le tanwīn est une voyelle doublée en fin de mot : elle ajoute un son « n ». Deux fatḥa donnent « an », deux kasra « in », deux ḍamma « oun ».',
    cards: [
      { big: 'أَحَدٌ', title: '« a-ḥa-doun »', text: 'Deux ḍamma sur le dāl. (Al-Ikhlas, verset 1)', speak: 'أَحَدٌ' },
      { big: 'كِتَابًا', title: '« ki-tâ-ban »', text: 'Deux fatḥa : le tanwīn « an » s\'écrit souvent avec un alif.', speak: 'كِتَابًا' },
      { big: 'بِحِجَارَةٍ', title: '« bi-ḥi-djâ-ra-tin »', text: 'Deux kasra sous la dernière lettre. (Al-Fil, verset 4)', speak: 'بِحِجَارَةٍ' }
    ],
    quiz: () => shuffle(SIMPLE.slice(0, 8).flatMap(([c, tr]) => [[TANWIN_F, 'an'], [TANWIN_K, 'in'], [TANWIN_D, 'oun']].map(([m, v]) => ({ c, tr, m, v })))).slice(0, 8)
      .map(({ c, tr, m, v }) => mcq(`<span class="glyph">${c}${m}</span><span class="q">Comment se lit cette syllabe ?</span>`, tr + v, ['an', 'in', 'oun'].filter(x => x !== v).map(x => tr + x).concat([tr + v.slice(0, -1)])))
  },
  {
    id: 'lec-13', course: 'lecture', unit: 'Les voyelles', title: 'Les voyelles longues',
    intro: 'Une voyelle suivie de sa lettre longue s\'allonge sur deux temps : fatḥa + alif = « â », kasra + yā = « î », ḍamma + wāw = « oû ».',
    cards: [
      { big: 'بَا', title: '« bâ »', text: 'Fatḥa suivie d\'un alif.', speak: 'بَا' },
      { big: 'بِي', title: '« bî »', text: 'Kasra suivie d\'un yā sans voyelle.', speak: 'بِي' },
      { big: 'بُو', title: '« boû »', text: 'Ḍamma suivie d\'un wāw sans voyelle.', speak: 'بُو' },
      { big: 'نُورٌ', title: '« noû-roun »', text: '« Lumière ».', speak: 'نُورٌ' }
    ],
    quiz: () => shuffle(SIMPLE.slice(0, 8).flatMap(([c, tr]) => [['ا', FATHA, 'â', 'a'], ['ي', KASRA, 'î', 'i'], ['و', DAMMA, 'oû', 'ou']].map(([ln, m, v, s]) => ({ c, tr, ln, m, v, s })))).slice(0, 8)
      .map(({ c, tr, ln, m, v, s }) => mcq(`<span class="glyph">${c}${m}${ln}</span><span class="q">Comment se lit cette syllabe ?</span>`, tr + v, [tr + s, ...['â', 'î', 'oû'].filter(x => x !== v).map(x => tr + x)]))
  },
  {
    id: 'lec-14', course: 'lecture', unit: 'Lire le Coran', title: 'Les mots d\'Al-Fatiha',
    intro: 'Vous savez maintenant lire tous les signes. Lisez les mots d\'Al-Fatiha, la sourate que l\'on récite dans chaque prière.',
    cards: [
      ['بِسْمِ', 'bismi', 'Au nom'], ['ٱللَّهِ', 'llâhi', 'd\'Allah'], ['ٱلرَّحْمَٰنِ', 'ar-raḥmâni', 'le Tout-Miséricordieux'], ['ٱلرَّحِيمِ', 'ar-raḥîm', 'le Très-Miséricordieux'],
      ['ٱلْحَمْدُ', 'al-ḥamdou', 'la louange'], ['رَبِّ', 'rabbi', 'Seigneur'], ['ٱلْعَٰلَمِينَ', 'al-ʿâlamîn', 'des mondes'], ['مَٰلِكِ', 'mâliki', 'Maître'],
      ['يَوْمِ', 'yawmi', 'du Jour'], ['ٱلدِّينِ', 'ad-dîn', 'de la Rétribution']
    ].map(([ar, tr, fr]) => ({ big: ar, title: `« ${tr} »`, text: `Sens : ${fr}. Le petit alif au-dessus (ٰ) se lit comme un « â » long ; l'alif avec un petit ṣād (ٱ) ne se prononce pas quand on enchaîne.` })),
    quiz: () => shuffle([['بِسْمِ', 'bismi'], ['ٱلْحَمْدُ', 'al-ḥamdou'], ['رَبِّ', 'rabbi'], ['ٱلْعَٰلَمِينَ', 'al-ʿâlamîn'], ['مَٰلِكِ', 'mâliki'], ['يَوْمِ', 'yawmi'], ['ٱلدِّينِ', 'ad-dîn'], ['ٱلرَّحِيمِ', 'ar-raḥîm']]
      .map(([ar, tr], i, all) => mcq(`<span class="glyph">${ar}</span><span class="q">Comment se lit ce mot ?</span>`, tr, pick(all.map(x => x[1]), 3, [tr]))))
  },
  {
    id: 'lec-15', course: 'lecture', unit: 'Lire le Coran', title: 'Lire Al-Fatiha en entier',
    intro: 'Dernière étape : lisez Al-Fatiha verset par verset. Écoutez d\'abord le récitateur en mode enseignant, puis lisez à voix haute.',
    read: { surah: 1 },
    quiz: null
  }
];

/* ---------- Cours de tajwid ---------- */
// Exemples : [texte, sourate, verset, explication]
export const TAJWID = [
  {
    id: 'taj-1', course: 'tajwid', unit: 'Les bases', title: 'L\'article « al » : lettres solaires et lunaires',
    intro: 'Devant 14 lettres « solaires », le lām de « al » ne se prononce pas et la lettre suivante est doublée (chadda). Devant les 14 lettres « lunaires », le lām se prononce.',
    cards: [
      { big: 'ٱلنَّاسِ', title: 'Solaire : « an-nâs »', text: 'Le lām disparaît, le nūn est doublé.', ex: [114, 1] },
      { big: 'ٱلْفَلَقِ', title: 'Lunaire : « al-falaq »', text: 'Le lām porte un soukoun et se prononce.', ex: [113, 1] },
      { big: 'ت ث د ذ ر ز س ش ص ض ط ظ ل ن', title: 'Les 14 lettres solaires', text: 'Toutes les autres lettres sont lunaires.' }
    ],
    quiz: () => shuffle([['ٱلنَّاسِ', 'Solaire'], ['ٱلْفَلَقِ', 'Lunaire'], ['ٱلرَّحِيمِ', 'Solaire'], ['ٱلْحَمْدُ', 'Lunaire'], ['ٱلدِّينِ', 'Solaire'], ['ٱلْعَٰلَمِينَ', 'Lunaire'], ['ٱلصَّمَدُ', 'Solaire'], ['ٱلْمُسْتَقِيمَ', 'Lunaire']]
      .map(([ar, a]) => mcq(`<span class="glyph">${ar}</span><span class="q">Lettre solaire ou lunaire ?</span>`, a, [a === 'Solaire' ? 'Lunaire' : 'Solaire'])))
  },
  {
    id: 'taj-2', course: 'tajwid', unit: 'Nūn sākina et tanwīn', title: 'Les quatre règles du nūn sākin',
    intro: 'Un nūn sans voyelle (ou un tanwīn) se prononce de quatre façons selon la lettre qui suit.',
    cards: [
      { big: 'أَنْعَمْتَ', title: 'Iẓhār : prononcé clairement', text: 'Devant les 6 lettres de la gorge (ء ه ع ح غ خ), le nūn se prononce net.', ex: [1, 7] },
      { big: 'فَمَن يَعْمَلْ', title: 'Idghām avec ghunna : fusion nasale', text: 'Devant ي ن م و, le nūn se fond dans la lettre suivante avec une résonance du nez.', ex: [99, 7] },
      { big: 'يَكُن لَّهُۥ', title: 'Idghām sans ghunna', text: 'Devant ل et ر, le nūn se fond complètement, sans résonance.', ex: [112, 4] },
      { big: 'لَيُنۢبَذَنَّ', title: 'Iqlāb : devient « m »', text: 'Devant ب, le nūn se transforme en mīm caché, avec ghunna. Un petit mīm (ۢ) l\'indique.', ex: [104, 4] },
      { big: 'مِن شَرِّ', title: 'Ikhfā : caché', text: 'Devant les 15 autres lettres, le nūn est à moitié caché, avec une résonance du nez.', ex: [113, 2] }
    ],
    quiz: () => shuffle([
      ['أَنْعَمْتَ', 'Iẓhār', 'ن suivi de ع'], ['فَمَن يَعْمَلْ', 'Idghām avec ghunna', 'ن suivi de ي'], ['يَكُن لَّهُۥ', 'Idghām sans ghunna', 'ن suivi de ل'],
      ['لَيُنۢبَذَنَّ', 'Iqlāb', 'ن suivi de ب'], ['مِن شَرِّ', 'Ikhfā', 'ن suivi de ش'], ['مِنْ خَوْفٍ', 'Iẓhār', 'ن suivi de خ'], ['مِن شَرِّ مَا خَلَقَ', 'Ikhfā', 'ن suivi de ش']
    ].map(([ar, a, hint]) => mcq(`<span class="glyph">${ar}</span><span class="q">Quelle règle pour le nūn ? <small>(${hint})</small></span>`, a, ['Iẓhār', 'Idghām avec ghunna', 'Idghām sans ghunna', 'Iqlāb', 'Ikhfā'].filter(x => x !== a).slice(0, 3))))
  },
  {
    id: 'taj-3', course: 'tajwid', unit: 'Mīm sākina', title: 'Les trois règles du mīm sākin',
    intro: 'Un mīm sans voyelle suit trois règles selon la lettre qui vient après.',
    cards: [
      { big: 'تَرْمِيهِم بِحِجَارَةٍ', title: 'Ikhfā shafawī', text: 'Devant ب, le mīm est caché entre les lèvres, avec ghunna.', ex: [105, 4] },
      { big: 'وَءَامَنَهُم مِّنْ', title: 'Idghām shafawī', text: 'Devant un autre م, les deux mīm fusionnent avec ghunna.', ex: [106, 4] },
      { big: 'عَلَيْهِمْ غَيْرِ', title: 'Iẓhār shafawī', text: 'Devant toutes les autres lettres, le mīm se prononce clairement, sans ghunna.', ex: [1, 7] }
    ],
    quiz: () => shuffle([['تَرْمِيهِم بِحِجَارَةٍ', 'Ikhfā shafawī'], ['وَءَامَنَهُم مِّنْ', 'Idghām shafawī'], ['عَلَيْهِمْ غَيْرِ', 'Iẓhār shafawī'], ['لَمْ يَلِدْ', 'Iẓhār shafawī'], ['لَكُمْ دِينُكُمْ', 'Iẓhār shafawī']]
      .map(([ar, a]) => mcq(`<span class="glyph">${ar}</span><span class="q">Quelle règle pour le mīm ?</span>`, a, ['Ikhfā shafawī', 'Idghām shafawī', 'Iẓhār shafawī'].filter(x => x !== a))))
  },
  {
    id: 'taj-4', course: 'tajwid', unit: 'Ghunna et qalqala', title: 'La ghunna et la qalqala',
    intro: 'La ghunna est une résonance du nez de deux temps sur le nūn et le mīm doublés. La qalqala est un léger rebond sur cinq lettres (ق ط ب ج د) quand elles portent un soukoun.',
    cards: [
      { big: 'ٱلنَّاسِ', title: 'Ghunna sur le nūn doublé', text: 'On tient la résonance du nez deux temps.', ex: [114, 1] },
      { big: 'ق ط ب ج د', title: 'Les lettres de la qalqala', text: 'Moyen mnémotechnique : « qoṭb jad ».' },
      { big: 'لَمْ يَلِدْ وَلَمْ يُولَدْ', title: 'Qalqala sur le dāl', text: 'Le dāl sans voyelle rebondit légèrement.', ex: [112, 3] },
      { big: 'ٱلْفَلَقِ', title: 'Qalqala forte en fin de verset', text: 'Quand on s\'arrête sur le qāf, le rebond est plus marqué.', ex: [113, 1] }
    ],
    quiz: () => shuffle([['يَلِدْ', 'Qalqala'], ['ٱلنَّاسِ', 'Ghunna'], ['أَحَدٌ (à l\'arrêt)', 'Qalqala'], ['إِنَّ', 'Ghunna'], ['ثُمَّ', 'Ghunna'], ['ٱلْفَلَقِ (à l\'arrêt)', 'Qalqala']]
      .map(([ar, a]) => mcq(`<span class="glyph">${ar}</span><span class="q">Ghunna ou qalqala ?</span>`, a, [a === 'Ghunna' ? 'Qalqala' : 'Ghunna'])))
  },
  {
    id: 'taj-5', course: 'tajwid', unit: 'Les prolongations (madd)', title: 'Les madd',
    intro: 'Les voyelles longues se prolongent plus ou moins longtemps. On compte en « temps » (ḥaraka), environ la durée de plier un doigt.',
    cards: [
      { big: 'مَٰلِكِ', title: 'Madd naturel : 2 temps', text: 'Voyelle longue sans hamza ni soukoun après.', ex: [1, 4] },
      { big: 'جَآءَ', title: 'Madd joint (muttaṣil) : 4 ou 5 temps', text: 'Hamza juste après la voyelle longue, dans le même mot.', ex: [110, 1] },
      { big: 'لَآ أَعْبُدُ', title: 'Madd séparé (munfaṣil) : 4 ou 5 temps', text: 'Hamza au début du mot suivant.', ex: [109, 2] },
      { big: 'ٱلضَّآلِّينَ', title: 'Madd obligatoire (lāzim) : 6 temps', text: 'Voyelle longue suivie d\'une lettre doublée. Le signe ~ (madda) avertit d\'une prolongation.', ex: [1, 7] }
    ],
    quiz: () => shuffle([['مَٰلِكِ', 'Madd naturel (2 temps)'], ['جَآءَ', 'Madd joint (4 ou 5 temps)'], ['لَآ أَعْبُدُ', 'Madd séparé (4 ou 5 temps)'], ['ٱلضَّآلِّينَ', 'Madd obligatoire (6 temps)'], ['نُورٌ', 'Madd naturel (2 temps)']]
      .map(([ar, a]) => mcq(`<span class="glyph">${ar}</span><span class="q">Quel madd ?</span>`, a, ['Madd naturel (2 temps)', 'Madd joint (4 ou 5 temps)', 'Madd séparé (4 ou 5 temps)', 'Madd obligatoire (6 temps)'].filter(x => x !== a))))
  },
  {
    id: 'taj-6', course: 'tajwid', unit: 'Les bases', title: 'Le lām du nom d\'Allah',
    intro: 'Le lām du mot « Allah » est épais (tafkhīm) après une fatḥa ou une ḍamma, et fin (tarqīq) après une kasra.',
    cards: [
      { big: 'ٱللَّهُ ٱلصَّمَدُ', title: 'Épais : au début ou après « a », « ou »', text: 'La bouche s\'arrondit, le son est grave.', ex: [112, 2] },
      { big: 'بِسْمِ ٱللَّهِ', title: 'Fin : après une kasra', text: 'Le lām reste léger, comme un « l » français.', ex: [1, 1] }
    ],
    quiz: () => shuffle([['بِسْمِ ٱللَّهِ', 'Fin'], ['ٱللَّهُ ٱلصَّمَدُ', 'Épais'], ['هُوَ ٱللَّهُ', 'Épais'], ['لِلَّهِ', 'Fin'], ['قَالَ ٱللَّهُ', 'Épais']]
      .map(([ar, a]) => mcq(`<span class="glyph">${ar}</span><span class="q">Le lām d'Allah est-il épais ou fin ?</span>`, a, [a === 'Fin' ? 'Épais' : 'Fin'])))
  }
];

export const COURSES = { lecture: { name: 'Apprendre à lire', lessons: READING }, tajwid: { name: 'Le tajwid', lessons: TAJWID } };
export const ALL_LESSONS = [...READING, ...TAJWID];
export const lessonById = id => ALL_LESSONS.find(l => l.id === id);

/** Parcours conseillé pour un apprenant : objectif choisi, sinon déduit du niveau. */
export const courseFor = learner => learner.goal || ({ debutant: 'lecture', lecture: 'tajwid', hifz: 'amma' }[learner.level] || 'lecture');

/** Prochaine leçon non réussie d'un cours. */
export const nextLesson = (course, done) => (COURSES[course]?.lessons || []).find(l => !done[l.id]?.passed) || null;

/* ---------- Voix de synthèse (si le téléphone en a une en arabe) ---------- */
let arVoice = null;
const findVoice = () => { try { arVoice = speechSynthesis.getVoices().find(v => v.lang?.toLowerCase().startsWith('ar')) || null; } catch (e) { arVoice = null; } };
if (typeof speechSynthesis !== 'undefined') { findVoice(); speechSynthesis.addEventListener?.('voiceschanged', findVoice); }
export const canSpeak = () => !!arVoice;
export function speak(text) {
  if (!arVoice) return false;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.voice = arVoice; u.lang = arVoice.lang; u.rate = 0.7; speechSynthesis.speak(u); return true; } catch (e) { return false; }
}
