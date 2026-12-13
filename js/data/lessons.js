// Cours intégrés : lecture de l'arabe coranique (inspiré de la qaïda nourania) et tajwid.
// Chaque leçon a des cartes à découvrir puis un exercice généré. Les exemples de tajwid
// renvoient à des versets précis, que l'élève peut écouter récités.

import { DRILLS, DRILL_VERSES } from './drills.js';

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
  ['ر', 'Rā', 'r', 'Un « r » battu du bout de la langue, comme en espagnol ou en wolof. Jamais le « r » français de la gorge.'],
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
// Progression d'un professeur de qaïda (nourania / baghdadiya), pensée pour un francophone :
// 1. les lettres par familles de formes, puis les sons qui n'existent pas en français ;
// 2. les voyelles dans l'ordre où on les rencontre (courtes, tanwīn, longues, douces, soukoun, chadda) ;
// 3. les signes propres au Mushaf ; 4. lire de vraies sourates.
// Chaque mot d'exemple est un mot du Coran [sourate, verset, mot] : on l'entend récité par un vrai
// récitateur (audio mot à mot). Les exercices mêlent : reconnaître, écouter puis choisir, lire à voix haute.

// Un mot du Coran par lettre, qui commence par cette lettre.
const LETTER_WORD = {
  'ا': [112, 1, 'أَحَدٌ', 'aḥadoun'], 'ب': [1, 1, 'بِسْمِ', 'bismi'], 'ت': [111, 1, 'تَبَّتْ', 'tabbat'], 'ث': [102, 4, 'ثُمَّ', 'thoumma'],
  'ج': [110, 1, 'جَآءَ', 'djâ\'a'], 'ح': [113, 5, 'حَاسِدٍ', 'ḥâsidin'], 'خ': [113, 2, 'خَلَقَ', 'khalaqa'], 'د': [109, 6, 'دِينُكُمْ', 'dînoukoum'],
  'ذ': [99, 7, 'ذَرَّةٍ', 'dharratin'], 'ر': [1, 2, 'رَبِّ', 'rabbi'], 'ز': [102, 2, 'زُرْتُمُ', 'zourtoumou'], 'س': [102, 3, 'سَوْفَ', 'sawfa'],
  'ش': [113, 2, 'شَرِّ', 'charri'], 'ص': [1, 7, 'صِرَٰطَ', 'ṣirâṭa'], 'ض': [93, 7, 'ضَآلًّا', 'ḍâllan'], 'ط': [105, 3, 'طَيْرًا', 'ṭayran'],
  'ظ': [94, 3, 'ظَهْرَكَ', 'ẓahraka'], 'ع': [1, 7, 'عَلَيْهِمْ', 'ʿalayhim'], 'غ': [1, 7, 'غَيْرِ', 'ghayri'], 'ف': [108, 2, 'فَصَلِّ', 'faṣalli'],
  'ق': [112, 1, 'قُلْ', 'qoul'], 'ك': [112, 4, 'كُفُوًا', 'koufouwan'], 'ل': [112, 3, 'لَمْ', 'lam'], 'م': [1, 4, 'مَٰلِكِ', 'mâliki'],
  'ن': [110, 1, 'نَصْرُ', 'naṣrou'], 'ه': [112, 1, 'هُوَ', 'houwa'], 'و': [112, 3, 'وَلَمْ', 'walam'], 'ي': [112, 3, 'يَلِدْ', 'yalid']
};
// Où naît le son (makhraj), dit simplement.
const ZONE = {
  'ء': 'gorge', 'ه': 'gorge', 'ع': 'gorge', 'ح': 'gorge', 'غ': 'gorge', 'خ': 'gorge',
  'ق': 'fond de la langue', 'ك': 'fond de la langue', 'ج': 'milieu de la langue', 'ش': 'milieu de la langue', 'ي': 'milieu de la langue',
  'ب': 'lèvres', 'م': 'lèvres', 'و': 'lèvres', 'ف': 'lèvre et dents'
};
// Lettres « lourdes » (isti'lā') : prononcées avec l'arrière de la langue relevé, son grave.
const HEAVY = new Set(['خ', 'ص', 'ض', 'غ', 'ط', 'ق', 'ظ']);

// Nom de chaque lettre, écrit en arabe pour être prononcé par la voix arabe du téléphone.
const NAME_AR = { 'ا': 'أَلِف', 'ب': 'بَاء', 'ت': 'تَاء', 'ث': 'ثَاء', 'ج': 'جِيم', 'ح': 'حَاء', 'خ': 'خَاء', 'د': 'دَال', 'ذ': 'ذَال', 'ر': 'رَاء',
  'ز': 'زَاي', 'س': 'سِين', 'ش': 'شِين', 'ص': 'صَاد', 'ض': 'ضَاد', 'ط': 'طَاء', 'ظ': 'ظَاء', 'ع': 'عَيْن', 'غ': 'غَيْن', 'ف': 'فَاء',
  'ق': 'قَاف', 'ك': 'كَاف', 'ل': 'لَام', 'م': 'مِيم', 'ن': 'نُون', 'ه': 'هَاء', 'و': 'وَاو', 'ي': 'يَاء' };
// Nom des lettres récité dans le Coran (lettres isolées au début de certaines sourates) : un son sûr,
// dit par le récitateur. Seules 14 lettres y figurent ; pour les autres, le nom est seulement écrit.
const NAME_Q = {
  'ص': [38, 1, 'صٓ', 'ṣād', true], 'ق': [50, 1, 'قٓ', 'qāf', true], 'ن': [68, 1, 'نٓ', 'nūn', true],
  'ا': [2, 1, 'الٓمٓ', 'alif · lām · mīm'], 'ل': [2, 1, 'الٓمٓ', 'alif · lām · mīm'], 'م': [2, 1, 'الٓمٓ', 'alif · lām · mīm'],
  'ر': [10, 1, 'الٓر', 'alif · lām · rā'], 'ك': [19, 1, 'كٓهيعٓصٓ', 'kāf · hā · yā · ʿayn · ṣād'], 'ه': [20, 1, 'طه', 'ṭā · hā'],
  'ط': [20, 1, 'طه', 'ṭā · hā'], 'ي': [36, 1, 'يسٓ', 'yā · sīn'], 'س': [36, 1, 'يسٓ', 'yā · sīn'],
  'ع': [42, 2, 'عٓسٓقٓ', 'ʿayn · sīn · qāf'], 'ح': [40, 1, 'حمٓ', 'ḥā · mīm']
};
// Son de la lettre avec une fatḥa (l'alif porte la hamza pour être prononcé « a »).
const SOUND = c => (c === 'ا' ? 'أَ' : c + FATHA);
/** Mot du Coran utilisé comme exemple : [sourate, verset, texte, translittération]. */
const W = (s, a, ar, tr, fr) => ({ s, a, ar, tr, fr });

const letterLesson = (id, title, chars, extra = '') => ({
  id, course: 'lecture', unit: '1 · Les lettres', title,
  intro: `${chars.length} lettres. Pour chacune, trois étapes : 1. son nom, 2. son son (avec « a »), 3. un mot du Coran qui commence par elle. Touchez chaque 🔊 et répétez à voix haute. ${extra}`.trim(),
  cards: [
    // l'alphabet entier, au tout début du cours
    ...(id === 'lec-1' ? [{ title: 'L\'alphabet : les 28 lettres', text: 'Voici toutes les lettres, de droite à gauche, avec leur nom. On les apprend quatre par quatre, en commençant par celles qui se ressemblent.',
      grid: { head: [], rows: chunk(ALL.map(c => [c, L[c].name]), 4) } }] : []),
    // les lettres de la leçon, d'un coup d'œil
    { title: `Les ${chars.length} lettres de cette leçon`, text: 'Regardez-les bien : leur forme, leur nom et leur son (avec « a »). On les voit ensuite une par une.',
      grid: { head: [], rows: [chars.map(c => [c, `${L[c].name} · ${c === 'ا' ? 'a' : L[c].tr + 'a'}`])] } },
    ...chars.map(c => {
    const [s, a, ar, tr] = LETTER_WORD[c];
    const tips = [L[c].how, ZONE[c] ? `Le son naît : ${ZONE[c]}.` : '', HEAVY.has(c) ? 'Lettre lourde : son grave, bouche arrondie.' : ''].filter(Boolean).join(' ');
    return { big: c, title: L[c].name, text: tips, steps: true,
      sayLabel: `Nom : ${L[c].name}`,
      nameW: NAME_Q[c] ? { ...W(NAME_Q[c][0], NAME_Q[c][1], NAME_Q[c][2], NAME_Q[c][3]), alone: !!NAME_Q[c][4] } : null,
      speakLabel: `Son : « ${c === 'ا' ? 'a' : L[c].tr + 'a'} »`,
      w: W(s, a, ar, tr), example: true, la: c };
  }),
    // récapitulatif : chaque lettre seule, au début, au milieu et à la fin d'un mot
    { title: 'Récapitulatif : les formes de ces lettres', text: 'Chaque ligne : la lettre seule, puis au début, au milieu et à la fin d\'un mot (de droite à gauche).',
      grid: { head: FORMS4.map(f => f.head), rows: chars.map(c => FORMS4.map(f => [f.ar(c), f.head === 'seule' ? L[c].name : ''])) } }
  ],
  quiz: letterQuiz(chars)
});

// Dans les paires, l'alif d'« aḥad » porte une hamza : c'est elle que l'on oppose au ʿayn.
const pname = c => c === 'ا' ? 'Hamza' : L[c].name;
/* ---------- Tableaux complets : chaque règle sur toutes les lettres, comme dans une qaïda ---------- */
const ALL = LETTERS.map(l => l[0]);
const NOALIF = ALL.filter(c => c !== 'ا');
const HAMZA_V = { [FATHA]: 'أَ', [KASRA]: 'إِ', [DAMMA]: 'أُ' };
const trOf = c => (c === 'ا' ? '' : L[c].tr);
const chunk = (a, n) => a.reduce((o, x, i) => (i % n ? o[o.length - 1].push(x) : o.push([x]), o), []);
/* Exercice de lecture (« tadrīb », comme dans le livre « معلم القراءة ») : de vrais mots du Coran qui n'utilisent
   QUE les signes déjà appris (choisis automatiquement, voir scripts/gen_drills.py), à lire seul puis vérifier. */
const DRILL_TITLE = { fatha: 'Lire : la fatḥa seule', kasra: 'Lire : fatḥa et kasra', damma: 'Lire : les trois voyelles', long: 'Lire : les voyelles longues', tanwin: 'Lire : le tanwīn', sukun: 'Lire : le soukoun', lin: 'Lire : les lettres douces', shadda: 'Lire : la chadda', qamar: 'Lire : « al » qui se prononce', shams: 'Lire : « al » qui se tait' };
function drillCard(lec, key, text) {
  const d = (DRILLS[lec] || []).find(x => x.key === key);
  return d && d.words.length ? { title: DRILL_TITLE[key] || 'Exercice de lecture', text, drill: d.words } : null;
}
function verseCard(lec) {
  const v = DRILL_VERSES[lec];
  return v ? { big: v.ar, title: 'Lire un verset entier', text: 'Tous les signes de ce verset sont déjà connus. Lisez-le seul, lentement, puis écoutez le récitateur pour vérifier.', ex: [v.s, v.a] } : null;
}
// Question : « Comment se lit ce mot ? » ; réponses fausses obtenues en changeant une voyelle
const VSWAP = { a: ['i', 'ou', 'â'], i: ['a', 'ou', 'î'], ou: ['a', 'i', 'oû'], 'â': ['a', 'î'], 'î': ['i', 'â'], 'oû': ['ou', 'â'], an: ['in', 'oun', 'a'], in: ['an', 'oun', 'i'], oun: ['an', 'in', 'ou'] };
function drillQs(words, n) {
  return shuffle(words).slice(0, n).map(w => {
    const syl = w.tr.split('-'), wrong = new Set();
    for (let t = 0; t < 40 && wrong.size < 3; t++) {
      const i = Math.random() * syl.length | 0, m = syl[i].match(/(oun|oû|ou|an|in|â|î|a|i)([^aiouâîû]*)$/);
      if (!m) continue;
      const alt = VSWAP[m[1]] || ['a'], v = alt[Math.random() * alt.length | 0];
      const s2 = [...syl]; s2[i] = syl[i].slice(0, m.index) + v + m[2];
      const x = s2.join('-'); if (x !== w.tr) wrong.add(x);
    }
    return mcq(`<span class="glyph ar">${w.ar}</span><span class="q">Comment se lit ce mot du Coran ?</span>`, w.tr, [...wrong]);
  });
}
const HEAVY_NOTE = 'Les lettres lourdes (خ ص ض غ ط ق ظ) se disent avec la bouche arrondie : leur « a » sonne plus grave.';
/**
 * Cartes « tableau » : pour chaque groupe de lettres, une ligne par lettre et une colonne par forme.
 * cols : [{ head, ar: c => texte arabe, tr: c => lecture }]
 */
/** Un seul tableau complet, toutes les lettres : on touche une case pour l'agrandir. */
const fullTable = (title, letters, cols, text) => ({
  title, text: text + ' Touchez une case pour l\'agrandir.', table: true,
  grid: { head: cols.map(c => c.head), rows: letters.map(ch => cols.map(c => [c.ar(ch), c.tr(ch)])) }
});
function tables(title, letters, cols, text, per = 4) {
  const groups = chunk(letters, per);
  return groups.map((g, i) => ({
    title: `${title} · tableau ${i + 1} sur ${groups.length}`,
    text: i === 0 ? text : 'Lisez chaque ligne de droite à gauche, à voix haute, sans vous presser.',
    grid: { head: cols.map(c => c.head), rows: g.map(ch => cols.map(c => [c.ar(ch), c.tr(ch)])) }
  }));
}
const V3 = [
  { head: 'fatḥa', ar: c => (c === 'ا' ? HAMZA_V[FATHA] : c + FATHA), tr: c => trOf(c) + 'a' },
  { head: 'kasra', ar: c => (c === 'ا' ? HAMZA_V[KASRA] : c + KASRA), tr: c => trOf(c) + 'i' },
  { head: 'ḍamma', ar: c => (c === 'ا' ? HAMZA_V[DAMMA] : c + DAMMA), tr: c => trOf(c) + 'ou' }
];
const LONG3 = [
  { head: '« â »', ar: c => (c === 'ا' ? 'آ' : c + FATHA + 'ا'), tr: c => trOf(c) + 'â' },
  { head: '« î »', ar: c => (c === 'ا' ? 'إِي' : c + KASRA + 'ي'), tr: c => trOf(c) + 'î' },
  { head: '« oû »', ar: c => (c === 'ا' ? 'أُو' : c + DAMMA + 'و'), tr: c => trOf(c) + 'oû' }
];
const TAN3 = [
  { head: '« an »', ar: c => c + TANWIN_F + (c === 'ء' ? '' : 'ا'), tr: c => (c === 'ء' ? '\'' : trOf(c)) + 'an' },
  { head: '« in »', ar: c => c + TANWIN_K, tr: c => (c === 'ء' ? '\'' : trOf(c)) + 'in' },
  { head: '« oun »', ar: c => c + TANWIN_D, tr: c => (c === 'ء' ? '\'' : trOf(c)) + 'oun' }
];
const HAMZA_SUK = { 0: ['رَأْ', 'ra\''], 1: ['بِئْ', 'bi\''], 2: ['مُؤْ', 'mou\''] };
const SUK3 = [
  { head: 'a + lettre', ar: c => (c === 'ء' ? HAMZA_SUK[0][0] : 'أَ' + c + SUKUN), tr: c => (c === 'ء' ? HAMZA_SUK[0][1] : 'a' + trOf(c)) },
  { head: 'i + lettre', ar: c => (c === 'ء' ? HAMZA_SUK[1][0] : 'إِ' + c + SUKUN), tr: c => (c === 'ء' ? HAMZA_SUK[1][1] : 'i' + trOf(c)) },
  { head: 'ou + lettre', ar: c => (c === 'ء' ? HAMZA_SUK[2][0] : 'أُ' + c + SUKUN), tr: c => (c === 'ء' ? HAMZA_SUK[2][1] : 'ou' + trOf(c)) }
];
const SHAD3 = [
  { head: 'chadda + a', ar: c => 'أَ' + c + SHADDA + FATHA, tr: c => `a${trOf(c)}-${trOf(c)}a` },
  { head: 'chadda + i', ar: c => 'أَ' + c + SHADDA + KASRA, tr: c => `a${trOf(c)}-${trOf(c)}i` },
  { head: 'chadda + ou', ar: c => 'أَ' + c + SHADDA + DAMMA, tr: c => `a${trOf(c)}-${trOf(c)}ou` }
];
const SOFT2 = [
  { head: '« aw »', ar: c => c + FATHA + 'وْ', tr: c => trOf(c) + 'aw' },
  { head: '« ay »', ar: c => c + FATHA + 'يْ', tr: c => trOf(c) + 'ay' }
];
const FORMS4 = [
  { head: 'seule', ar: c => c, tr: () => '' },
  { head: 'début', ar: c => (NON_JOINING.has(c) ? c : c + TAT), tr: () => '' },
  { head: 'milieu', ar: c => TAT + c + (NON_JOINING.has(c) ? '' : TAT), tr: () => '' },
  { head: 'fin', ar: c => TAT + c, tr: () => '' }
];
const vowelQuiz = (cols, n = 8) => () => shuffle(NOALIF.flatMap(c => cols.map((col, j) => ({ c, j })))).slice(0, n).map(({ c, j }) =>
  mcq(`<span class="glyph">${cols[j].ar(c)}</span><span class="q">Comment se lit cette syllabe ?</span>`, cols[j].tr(c),
    cols.filter((_, k) => k !== j).map(x => x.tr(c)).concat([cols[j].tr(pick(NOALIF.filter(x => x !== c && L[x].tr !== L[c].tr), 1)[0])])));

/** Tout ce qu'il faut savoir d'une lettre : nom, son, où il naît, formes, nom récité, mot du Coran. */
export function letterInfo(c) {
  if (!L[c]) return null;
  const [s, a, ar, tr] = LETTER_WORD[c];
  return {
    c, name: L[c].name, sound: c === 'ا' ? 'a' : L[c].tr + 'a', how: L[c].how, zone: ZONE[c] || '', heavy: HEAVY.has(c), joins: !NON_JOINING.has(c),
    forms: FORMS4.map(f => [f.head, f.ar(c)]),
    nameW: NAME_Q[c] ? { ...W(NAME_Q[c][0], NAME_Q[c][1], NAME_Q[c][2], NAME_Q[c][3]), alone: !!NAME_Q[c][4] } : null,
    w: W(s, a, ar, tr)
  };
}
const formsQuiz = () => shuffle(ALL.filter(c => !NON_JOINING.has(c)).map(c =>
  mcq(`<span class="glyph">${TAT}${c}${TAT}</span><span class="q">Quelle lettre est au milieu de ce mot ?</span>`, c, pick(ALL.filter(x => !NON_JOINING.has(x)), 3, [c]), { arabic: true }))).slice(0, 3);

/** Paire de sons à ne pas confondre : une carte avec deux mots à écouter. */
const pair = (a, b, text) => ({
  big: `${a === 'ا' ? 'ء' : a}  ·  ${b}`, title: `${pname(a)} ou ${pname(b)}`, text,
  pair: [a, b].map(c => ({ ...W(...LETTER_WORD[c]), la: c === 'ا' ? 'ء' : c }))
});

const READING_ALL = [
  {
    id: 'lec-abc', course: 'lecture', unit: '1 · Les lettres', title: 'L\'alphabet : les 28 lettres',
    intro: 'Tout l\'alphabet dans un seul tableau. Touchez une lettre : vous voyez son nom, son son, l\'endroit où il naît, ses formes dans un mot, et vous l\'entendez dans un mot du Coran. Avancez ligne par ligne, à votre rythme.',
    cards: [
      { big: 'ا ب ت ث', title: 'Comment s\'écrit l\'arabe', text: 'On lit de droite à gauche. Il y a 28 lettres ; beaucoup se ressemblent et ne diffèrent que par leurs points. Dans un mot, les lettres s\'attachent entre elles et changent un peu de forme.' },
      { title: 'L\'alphabet', text: 'Touchez chaque lettre, écoutez-la et répétez son nom et son son à voix haute. Les cases touchées se marquent ✓.', table: true, alpha: true,
        grid: { head: [], rows: chunk(ALL.map(c => [c, L[c].name]), 4) } },
      { big: 'ا  د  ذ  ر  ز  و', title: 'Les six lettres qui ne s\'attachent pas à gauche', text: 'Elles s\'attachent à la lettre d\'avant, jamais à celle d\'après : après elles, le mot se coupe. Exemple : دَار (dâr), وَرْد (ward).' }
    ],
    // exercices d'écoute : entendre un mot du Coran et trouver sa première lettre
    listenWords: ALL.map(c => ({ ...W(...LETTER_WORD[c]), la: c })),
    quiz: () => shuffle([...letterQuiz(ALL)().slice(0, 7), ...formsQuiz()])
  },
  letterLesson('lec-1', 'Alif, Bā, Tā, Thā', ['ا', 'ب', 'ت', 'ث'], 'Bā, Tā et Thā ont la même forme : seuls les points changent.'),
  letterLesson('lec-2', 'Jīm, Ḥā, Khā', ['ج', 'ح', 'خ'], 'Même forme, points différents : un point dessous, aucun point, un point dessus.'),
  letterLesson('lec-3', 'Dāl, Dhāl, Rā, Zāy', ['د', 'ذ', 'ر', 'ز'], 'Ces quatre lettres ne s\'attachent jamais à la lettre qui suit.'),
  letterLesson('lec-4', 'Sīn, Shīn, Ṣād, Ḍād', ['س', 'ش', 'ص', 'ض'], 'Ṣād et Ḍād sont des lettres lourdes.'),
  letterLesson('lec-5', 'Ṭā, Ẓā, ʿAyn, Ghayn', ['ط', 'ظ', 'ع', 'غ']),
  letterLesson('lec-6', 'Fā, Qāf, Kāf, Lām', ['ف', 'ق', 'ك', 'ل'], 'Fā a un point, Qāf en a deux.'),
  letterLesson('lec-7', 'Mīm, Nūn, Hā, Wāw, Yā', ['م', 'ن', 'ه', 'و', 'ي']),
  {
    id: 'lec-16', course: 'lecture', unit: '3 · Lettres et signes particuliers', title: 'La hamza, la tā marbūṭa et lām-alif',
    intro: 'Trois formes que l\'on voit partout dans le Coran. La hamza (ء) est un petit coup de glotte, comme entre les deux « a » de « Ah ! Ah ! ». Elle se pose seule ou sur un support : alif, wāw ou yā sans points.',
    cards: [
      { big: 'ء  أ  إ', title: 'La hamza', text: 'Seule (ء), sur l\'alif (أ, avec voyelle « a » ou « ou ») ou sous l\'alif (إ, voyelle « i »). Le son est toujours le même petit arrêt de la gorge.', w: W(110, 1, 'إِذَا', 'idhâ', 'quand') },
      { big: 'ؤ  ئ', title: 'Hamza sur wāw ou sur yā', text: 'Le wāw ou le yā ne sont alors qu\'un support : on ne lit que la hamza. Le yā support perd ses points.', w: W(99, 4, 'يَوْمَئِذٍ', 'yawma\'idhin', 'ce jour-là') },
      { big: 'ة', title: 'La tā marbūṭa', text: 'Un hā fermé avec deux points, toujours en fin de mot. On la lit « t » en enchaînant, et « h » quand on s\'arrête.', w: W(101, 1, 'ٱلْقَارِعَةُ', 'al-qâriʿah', 'le Fracas') },
      { big: 'لَا', title: 'Lām-alif : « lâ »', text: 'Le lām suivi d\'un alif s\'écrit d\'un seul trait, en forme de V. C\'est le mot « non » très fréquent.', w: W(109, 2, 'لَآ', 'lâ', 'non') }
    ],
    quiz: () => shuffle([
      mcq('<span class="glyph">ة</span><span class="q">Comment se lit cette lettre quand on s\'arrête ?</span>', '« h »', ['« t »', '« a »', 'Elle ne se lit pas']),
      mcq('<span class="glyph">أ</span><span class="q">Que lit-on ici ?</span>', 'Une hamza (petit arrêt)', ['Un alif long « â »', 'Un ʿayn', 'Rien']),
      mcq('<span class="glyph">لَا</span><span class="q">Comment se lit ce mot ?</span>', 'lâ', ['la', 'al', 'li']),
      mcq('<span class="glyph">ئ</span><span class="q">Ce yā sans points porte…</span>', 'une hamza', ['une voyelle longue', 'une chadda', 'rien']),
      mcq('<span class="glyph">إِ</span><span class="q">Quelle voyelle ?</span>', 'i', ['a', 'ou', 'â'])
    ])
  },
  {
    id: 'lec-17', course: 'lecture', unit: '1 · Les lettres', title: 'Les sons à ne pas confondre',
    intro: 'Pour un francophone, la vraie difficulté est là : ces paires se ressemblent à l\'oreille, mais changer l\'une pour l\'autre change le sens du mot. Écoutez chaque paire plusieurs fois et répétez.',
    cards: [
      pair('ه', 'ح', 'Hā : un souffle léger, comme pour embuer une vitre. Ḥā : un souffle fort qui frotte au milieu de la gorge.'),
      pair('ا', 'ع', 'La hamza est un simple arrêt. Le ʿayn serre le milieu de la gorge, comme un « a » étranglé.'),
      pair('ك', 'ق', 'Kāf : un « k » français. Qāf : beaucoup plus au fond, contre la luette, son grave.'),
      pair('س', 'ص', 'Sīn : un « s » clair. Ṣād : la langue se creuse, le son devient grave et plein.'),
      pair('ت', 'ط', 'Tā : un « t » léger. Ṭā : un « t » lourd, bouche arrondie.'),
      pair('د', 'ض', 'Dāl : un « d » français. Ḍād : le bord de la langue appuie sur les molaires, son lourd.'),
      pair('ذ', 'ظ', 'Dhāl : « th » de l\'anglais « this ». Ẓā : le même, mais lourd. Ne les lisez jamais « z ».'),
      pair('خ', 'غ', 'Khā : un raclement sans voix, comme la « jota ». Ghayn : avec la voix, comme le « r » parisien.')
    ],
    pairQuiz: true,
    quiz: () => shuffle([['ه', 'ح'], ['ا', 'ع'], ['ك', 'ق'], ['س', 'ص'], ['ت', 'ط'], ['د', 'ض'], ['ذ', 'ظ'], ['خ', 'غ']].flatMap(([a, b]) => [
      mcq(`<span class="glyph">${b}</span><span class="q">Quelle lettre est-ce ?</span>`, pname(b), [pname(a)]),
      mcq(`<span class="q">Touchez la lettre <b>${pname(a)}</b></span>`, a === 'ا' ? 'ء' : a, [b], { arabic: true })
    ])).slice(0, 8)
  },
  {
    id: 'lec-8', course: 'lecture', unit: '1 · Les lettres', title: 'Les formes attachées',
    intro: 'Dans un mot, les lettres s\'attachent entre elles et changent un peu de forme : au début, au milieu et à la fin du mot. Six lettres (ا د ذ ر ز و) ne s\'attachent jamais à la suivante.',
    cards: [
      { big: 'بـ  ـبـ  ـب', title: '1. Une lettre change de forme', text: 'Seule, au début, au milieu ou à la fin d\'un mot, la lettre garde son « cœur » (ici le point du bā) mais s\'attache à ses voisines par un trait.' },
      { big: 'ا  د  ذ  ر  ز  و', title: '2. Les six lettres qui ne s\'attachent pas à gauche', text: 'Elles s\'attachent à la lettre d\'avant, jamais à celle d\'après : après elles, le mot se coupe.' },
      ...tables('Les 28 lettres', ALL, FORMS4, 'Chaque ligne : la lettre seule, au début, au milieu et à la fin d\'un mot (de droite à gauche).')
    ],
    quiz: () => shuffle(['ب', 'ج', 'س', 'ع', 'ه', 'م', 'ي', 'ف', 'ق', 'ك', 'ل', 'ن'].map(c =>
      mcq(`<span class="glyph">${TAT}${c}${TAT}</span><span class="q">Quelle lettre est au milieu de ce mot ?</span>`, c, pick(['ب', 'ج', 'س', 'ع', 'ه', 'م', 'ي', 'ف', 'ق', 'ك', 'ل', 'ن'], 3, [c]), { arabic: true }))).slice(0, 8)
  },
  {
    id: 'lec-9', course: 'lecture', unit: '2 · Les voyelles', title: 'Fatḥa, kasra, ḍamma',
    intro: 'Les voyelles sont de petits signes posés sur les lettres. On les apprend une par une : la fatḥa, puis la kasra, puis la ḍamma. Après chacune, on lit tout de suite de vrais mots du Coran qui n\'utilisent que ce qu\'on connaît déjà.',
    cards: [
      { big: 'ـَ   ـِ   ـُ', title: 'Les trois voyelles courtes', text: 'La fatḥa est un petit trait au-dessus : « a ». La kasra, un petit trait en dessous : « i ». La ḍamma, un petit wāw au-dessus : « ou ». Seules, elles ne se lisent pas : il leur faut une lettre. On commence par la fatḥa.' },
      { big: 'بَ  تَ  ثَ  جَ', title: '1. La fatḥa : « ba · ta · tha · dja »', text: 'La lettre donne la consonne, la fatḥa donne « a ». On lit les deux d\'un seul coup. Avec l\'alif, c\'est la hamza qui porte la voyelle : أَ = « a ».' },
      drillCard('lec-9', 'fatha', 'Uniquement des fatḥa : chaque lettre se lit « …a ». Lisez le mot seul, à voix haute, puis touchez-le pour vérifier avec le récitateur.'),
      { big: 'بِ  تِ  ثِ  جِ', title: '2. La kasra : « bi · ti · thi · dji »', text: 'Le petit trait passe sous la lettre : « i ». Avec l\'alif, la kasra se met sous la hamza : إِ = « i ».' },
      drillCard('lec-9', 'kasra', 'Des fatḥa et des kasra mélangées : regardez bien si le trait est au-dessus (« a ») ou en dessous (« i »).'),
      { big: 'بُ  تُ  ثُ  جُ', title: '3. La ḍamma : « bou · tou · thou · djou »', text: 'Un petit wāw au-dessus de la lettre : « ou ». Avec l\'alif : أُ = « ou ».' },
      drillCard('lec-9', 'damma', 'Les trois voyelles mélangées. Prenez le temps : une syllabe après l\'autre, de droite à gauche.'),
      fullTable('Les trois voyelles sur les 28 lettres', ALL, V3, 'Pour réviser : chaque ligne, une lettre avec fatḥa, kasra et ḍamma. Lisez les lignes, puis les colonnes, puis dans le désordre. L\'alif porte la voyelle grâce à la hamza (أَ إِ أُ). ' + HEAVY_NOTE)
    ].filter(Boolean),
    quiz: vowelQuiz(V3), _oldQuiz: () => shuffle(SIMPLE.flatMap(([c, tr]) => [[FATHA, 'a'], [KASRA, 'i'], [DAMMA, 'ou']].map(([m, v]) => ({ c, tr, m, v })))).slice(0, 8)
      .map(({ c, tr, m, v }) => mcq(`<span class="glyph">${c}${m}</span><span class="q">Comment se lit cette syllabe ?</span>`, tr + v, ['a', 'i', 'ou'].filter(x => x !== v).map(x => tr + x).concat([pick(SIMPLE.filter(x => x[0] !== c), 1)[0][1] + v])))
  },
  {
    id: 'lec-12', course: 'lecture', unit: '2 · Les voyelles', title: 'Le tanwīn',
    intro: 'Le tanwīn est une voyelle doublée en fin de mot : elle ajoute un son « n ». Deux fatḥa donnent « an », deux kasra « in », deux ḍamma « oun ».',
    cards: [
      { big: 'بً  بٍ  بٌ', title: 'Le tanwīn : « ban · bin · boun »', text: 'La voyelle est doublée en fin de mot : on ajoute un « n ». Deux fatḥa donnent « an » (écrit avec un alif muet), deux kasra « in », deux ḍamma « oun ».' },
      { big: 'ءً  ءٍ  ءٌ', title: 'Avec l\'alif (hamza) : « an · in · oun »', text: 'La hamza peut porter le tanwīn, comme dans مَاءً (mâ\'an, « de l\'eau »).' },
      fullTable('Le tanwīn sur les 28 lettres', ['ء', ...NOALIF], TAN3, 'Chaque lettre avec « an », « in », « oun ». Première ligne : l\'alif, sous sa forme de hamza (ءً ءٍ ءٌ), car l\'alif seul ne porte pas de voyelle.'),
      { big: 'أَ + حَ + دٌ', title: 'Dans un mot : « a-ḥa-doun »', text: 'Deux ḍamma sur le dāl. (Al-Ikhlas, verset 1)', w: W(112, 1, 'أَحَدٌ', 'aḥadoun', 'Unique') },
      { big: 'أَ + بَ + دًا', title: '« a-ba-dan »', text: 'Deux fatḥa : l\'alif final ne se prononce pas.', w: W(98, 8, 'أَبَدًا', 'abadan', 'pour toujours') },
      { big: 'حَا + سِ + دٍ', title: '« ḥâ-si-din »', text: 'Deux kasra sous la dernière lettre. (Al-Falaq, verset 5)', w: W(113, 5, 'حَاسِدٍ', 'ḥâsidin', 'un envieux') }
    ],
    quiz: vowelQuiz(TAN3), _oldQuiz: () => shuffle(SIMPLE.slice(0, 8).flatMap(([c, tr]) => [[TANWIN_F, 'an'], [TANWIN_K, 'in'], [TANWIN_D, 'oun']].map(([m, v]) => ({ c, tr, m, v })))).slice(0, 8)
      .map(({ c, tr, m, v }) => mcq(`<span class="glyph">${c}${m}</span><span class="q">Comment se lit cette syllabe ?</span>`, tr + v, ['an', 'in', 'oun'].filter(x => x !== v).map(x => tr + x).concat([tr + v.slice(0, -1)])))
  },
  {
    id: 'lec-13', course: 'lecture', unit: '2 · Les voyelles', title: 'Les voyelles longues',
    intro: 'Une voyelle suivie de sa lettre longue s\'allonge sur deux temps : fatḥa + alif = « â », kasra + yā = « î », ḍamma + wāw = « oû ». La lettre longue ne porte aucun signe. Deux temps, c\'est le temps de plier deux doigts.',
    cards: [
      { big: 'بَا  بِي  بُو', title: 'Allonger la voyelle : « bâ · bî · boû »', text: 'Après une fatḥa, un alif sans signe allonge le « a ». Après une kasra, un yā sans signe allonge le « i ». Après une ḍamma, un wāw sans signe allonge le « ou ». On tient le son deux temps (le temps de plier deux doigts).' },
      { big: 'آ  إِي  أُو', title: 'Avec l\'alif : « â · î · oû »', text: 'Le « â » long de l\'alif s\'écrit avec une madda : آ. Puis إِي (î) et أُو (oû).' },
      fullTable('Les voyelles longues sur les 28 lettres', ALL, LONG3, 'Chaque lettre allongée en « â », « î », « oû ».'),
      { big: 'إِ + ذَا', title: 'Dans un mot : « i-dhâ »', text: 'Le « â » est long : fatḥa + alif. (An-Nasr, verset 1)', w: W(110, 1, 'إِذَا', 'idhâ', 'quand') },
      { big: 'دِي + نِ', title: '« dî-ni »', text: 'Le « î » est long : kasra + yā. (Al-Kafirun, verset 6)', w: W(109, 6, 'دِينِ', 'dîni', 'ma religion') },
      { big: 'يَ + قُو + لُ', title: '« ya-qoû-lou »', text: 'Le « oû » est long : ḍamma + wāw. (Al-Qiyama, verset 10)', w: W(75, 10, 'يَقُولُ', 'yaqoûlou', 'il dira') }
    ],
    quiz: vowelQuiz(LONG3), _oldQuiz: () => shuffle(SIMPLE.slice(0, 8).flatMap(([c, tr]) => [['ا', FATHA, 'â', 'a'], ['ي', KASRA, 'î', 'i'], ['و', DAMMA, 'oû', 'ou']].map(([ln, m, v, s]) => ({ c, tr, ln, m, v, s })))).slice(0, 8)
      .map(({ c, tr, ln, m, v, s }) => mcq(`<span class="glyph">${c}${m}${ln}</span><span class="q">Comment se lit cette syllabe ?</span>`, tr + v, [tr + s, ...['â', 'î', 'oû'].filter(x => x !== v).map(x => tr + x)]))
  },
  {
    id: 'lec-18', course: 'lecture', unit: '2 · Les voyelles', title: 'Les lettres douces : « aw » et « ay »',
    intro: 'Un wāw ou un yā qui porte un soukoun, après une fatḥa, ne s\'allonge pas : il glisse. Fatḥa + wāw donne « aw » (comme « ciao »), fatḥa + yā donne « ay » (comme « ail »).',
    cards: [
      { big: 'بَوْ  بَيْ', title: 'Les lettres douces : « aw · ay »', text: 'Un wāw ou un yā avec soukoun, après une fatḥa, ne s\'allonge pas : il glisse. « baw » comme dans « ciao », « bay » comme dans « ail ».' },
      fullTable('Les lettres douces sur les lettres', NOALIF.filter(c => c !== 'و' && c !== 'ي'), SOFT2, 'Chaque lettre suivie de « aw » puis de « ay ». L\'alif ne peut pas commencer une syllabe douce : le tableau commence donc par bā.'),
      { big: 'يَوْ + مِ', title: '« yaw-mi »', text: 'Fatḥa + wāw sans voyelle. (Al-Fatiha)', w: W(1, 4, 'يَوْمِ', 'yawmi', 'du Jour') },
      { big: 'سَوْ + فَ', title: '« saw-fa »', text: '« Bientôt ».', w: W(102, 3, 'سَوْفَ', 'sawfa', 'bientôt') },
      { big: 'عَ + لَيْ + هِمْ', title: '« ʿa-lay-him »', text: 'Fatḥa + yā sans voyelle.', w: W(1, 7, 'عَلَيْهِمْ', 'ʿalayhim', 'sur eux') },
      { big: 'قُ + رَيْ + شٍ', title: '« qou-ray-chin »', text: 'La tribu de Quraych.', w: W(106, 1, 'قُرَيْشٍ', 'qourayshin', 'Quraych') }
    ],
    quiz: () => shuffle([['يَوْمِ', 'yawmi', ['yoûmi', 'yâmi', 'yamî']], ['سَوْفَ', 'sawfa', ['soûfa', 'sâfa', 'safa']], ['عَلَيْهِمْ', 'ʿalayhim', ['ʿalîhim', 'ʿalâhim', 'ʿalihim']], ['خَيْرٌ', 'khayroun', ['khîroun', 'khâroun', 'kharoun']], ['بَيْتِ', 'bayti', ['bîti', 'bâti', 'bouti']]]
      .map(([ar, a, d]) => mcq(`<span class="glyph">${ar}</span><span class="q">Comment se lit ce mot ?</span>`, a, d)))
  },
  {
    id: 'lec-10', course: 'lecture', unit: '2 · Les voyelles', title: 'Le soukoun',
    intro: 'Le soukoun est un petit rond au-dessus de la lettre : la lettre se prononce sans voyelle et ferme la syllabe d\'avant.',
    cards: [
      { big: 'ـْ   أَبْ', title: 'Le soukoun : « ab »', text: 'Un petit rond au-dessus de la lettre : elle n\'a pas de voyelle. Elle ne se lit jamais seule, elle ferme la syllabe d\'avant : « a » + « b » = « ab ».' },
      fullTable('Le soukoun sur les 28 lettres', ['ء', ...NOALIF], SUK3, 'La lettre au soukoun ferme la syllabe : « ab », « ib », « oub ». Première ligne : la hamza au soukoun, posée sur la lettre qui correspond à la voyelle d\'avant (رَأْ comme dans رَأْس, بِئْ comme dans بِئْر, مُؤْ comme dans مُؤْمِن). Avec و et ي après « a », on obtient « aw » et « ay ».'),
      { big: 'قُلْ', title: '« qoul »', text: '« Dis ! », premier mot de plusieurs sourates courtes.', w: W(112, 1, 'قُلْ', 'qoul', 'dis') },
      { big: 'لَمْ', title: '« lam »', text: 'Comme dans « lam yalid » (Al-Ikhlas).', w: W(112, 3, 'لَمْ', 'lam', 'ne… pas') },
      { big: 'يَ + لِدْ', title: '« ya-lid »', text: 'Le dāl porte le soukoun.', w: W(112, 3, 'يَلِدْ', 'yalid', 'il n\'a pas engendré') },
      { big: 'أَنْ + عَمْ + تَ', title: '« an-ʿam-ta »', text: 'Deux soukoun : sur le nūn et sur le mīm. (Al-Fatiha, verset 7)', w: W(1, 7, 'أَنْعَمْتَ', 'anʿamta', 'Tu as comblé') }
    ],
    quiz: () => shuffle([['مِنْ', 'min', ['mina', 'man', 'moun']], ['قُلْ', 'qoul', ['qala', 'qil', 'qoula']], ['لَمْ', 'lam', ['lama', 'loum', 'lim']], ['عَنْ', "ʿan", ["ʿana", "ʿin", "ʿoun"]], ['هُمْ', 'houm', ['houma', 'him', 'ham']], ['قَدْ', 'qad', ['qada', 'qid', 'qoud']]]
      .map(([ar, a, d]) => mcq(`<span class="glyph">${ar}</span><span class="q">Comment se lit ce mot ?</span>`, a, d)))
  },
  {
    id: 'lec-11', course: 'lecture', unit: '2 · Les voyelles', title: 'La chadda',
    intro: 'La chadda (petit « w » au-dessus) double la lettre : on la prononce deux fois, la première sans voyelle, la seconde avec. Sur le nūn et le mīm, on tient en plus une résonance du nez (ghunna).',
    cards: [
      { big: 'ـّ   بّ = بْ + بَ', title: 'La chadda : la lettre doublée', text: 'Un petit « w » au-dessus de la lettre : on la dit deux fois, une fois sans voyelle (soukoun), une fois avec : أَبَّ = « ab-ba ». Sur le nūn et le mīm, on garde en plus une résonance dans le nez.' },
      fullTable('La chadda sur les lettres', NOALIF, SHAD3, 'Chaque lettre doublée, avec « a », « i » puis « ou ». L\'alif ne porte jamais de chadda : le tableau commence donc par bā.'),
      { big: 'رَبْ + بِ', title: '« rab-bi »', text: 'Le bā est doublé. (Al-Fatiha, verset 2)', w: W(1, 2, 'رَبِّ', 'rabbi', 'Seigneur') },
      { big: 'ثُمْ + مَ', title: '« thoum-ma »', text: 'Le mīm est doublé, avec la résonance du nez.', w: W(102, 4, 'ثُمَّ', 'thoumma', 'ensuite') },
      { big: 'شَرْ + رِ', title: '« char-ri »', text: 'Le rā est doublé.', w: W(113, 2, 'شَرِّ', 'charri', 'le mal') },
      { big: 'فَ + صَلْ + لِ', title: '« fa-ṣal-li »', text: 'Le lām est doublé : « prie ».', w: W(108, 2, 'فَصَلِّ', 'faṣalli', 'prie donc') }
    ],
    quiz: () => shuffle([['رَبِّ', 'rabbi', ['rabi', 'raba', 'roubbi']], ['إِنَّ', 'inna', ['ina', 'anna', 'inni']], ['ثُمَّ', 'thoumma', ['thouma', 'thamma', 'thoummi']], ['كُلُّ', 'koullou', ['koulou', 'kalla', 'killi']], ['شَرِّ', 'charri', ['chari', 'charra', 'chourri']]]
      .map(([ar, a, d]) => mcq(`<span class="glyph">${ar}</span><span class="q">Comment se lit ce mot ?</span>`, a, d)))
  },
  {
    id: 'lec-19', course: 'lecture', unit: '3 · Lettres et signes particuliers', title: 'L\'alif de liaison et l\'article « al »',
    intro: 'L\'alif avec un petit ṣād (ٱ) ne se prononce que si l\'on commence par lui. Au milieu d\'une phrase, on le saute et on enchaîne. Devant les lettres « solaires », le lām de « al » se tait et la lettre suivante est doublée.',
    cards: [
      { big: 'ٱلْحَمْدُ', title: 'Au début : « al-ḥamdou »', text: 'On commence par ce mot : l\'alif se lit « a ».', w: W(1, 2, 'ٱلْحَمْدُ', 'al-ḥamdou', 'la louange') },
      { big: 'بِسْمِ ٱللَّهِ', title: 'En liaison : « bismi-llâhi »', text: 'L\'alif de liaison disparaît : on passe directement du « mi » au « llâh ».', ex: [1, 1] },
      { big: 'ٱلنَّاسِ', title: 'Lettre solaire : « an-nâs »', text: 'Le lām ne se prononce pas, le nūn est doublé.', w: W(114, 1, 'ٱلنَّاسِ', 'an-nâs', 'les hommes') },
      { big: 'ٱلْفَلَقِ', title: 'Lettre lunaire : « al-falaq »', text: 'Le lām porte un soukoun et se prononce.', w: W(113, 1, 'ٱلْفَلَقِ', 'al-falaq', 'l\'aube') },
      { table: true, title: 'Les 14 lettres solaires', text: 'Après « al », ces lettres prennent une chadda et le lām se tait : « ash-shams », « an-nâs ».', grid: { head: [], rows: chunk(['ت', 'ث', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ل', 'ن'].map(c => ['ٱل' + c + SHADDA, L[c].name]), 7) } },
      { table: true, title: 'Les 14 lettres lunaires', text: 'Après « al », ces lettres laissent le lām se prononcer, avec un soukoun : « al-qamar », « al-falaq ».', grid: { head: [], rows: chunk(['أ', 'ب', 'ج', 'ح', 'خ', 'ع', 'غ', 'ف', 'ق', 'ك', 'م', 'ه', 'و', 'ي'].map(c => ['ٱلْ' + c, c === 'أ' ? 'Hamza' : L[c].name]), 7) } }
    ],
    oral: true,
    quiz: () => shuffle([['ٱلنَّاسِ', 'an-nâs', ['al-nâs', 'in-nâs', 'an-nas']], ['ٱلْفَلَقِ', 'al-falaq', ['af-falaq', 'il-falaq', 'al-falâq']], ['ٱلرَّحِيمِ', 'ar-raḥîm', ['al-raḥîm', 'ar-raḥim', 'ir-raḥîm']], ['ٱلْحَمْدُ', 'al-ḥamdou', ['aḥ-ḥamdou', 'il-ḥamdou', 'al-hamdî']], ['ٱلصَّمَدُ', 'aṣ-ṣamadou', ['al-ṣamadou', 'as-samadou', 'aṣ-ṣâmadou']]]
      .map(([ar, a, d]) => mcq(`<span class="glyph">${ar}</span><span class="q">Comment se lit ce mot en début de phrase ?</span>`, a, d)))
  },
  {
    id: 'lec-20', course: 'lecture', unit: '3 · Lettres et signes particuliers', title: 'Les petits signes du Coran',
    intro: 'Le Mushaf ajoute de petits signes qui guident la lecture. Une fois connus, plus rien ne vous arrête.',
    cards: [
      { big: 'مَٰلِكِ', title: 'Le petit alif (ٰ) : « â »', text: 'Un alif écrit en petit au-dessus de la lettre : on allonge en « â ».', w: W(1, 4, 'مَٰلِكِ', 'mâliki', 'Maître') },
      { big: 'لَّهُۥ', title: 'Le petit wāw (ۥ) : « oû »', text: 'Après le hā du pronom, un petit wāw allonge en « oû » : « lahoû ».', ex: [112, 4] },
      { big: 'جَآءَ', title: 'La madda (~) : on prolonge', text: 'Ce trait ondulé demande de tenir la voyelle plus longtemps (4 à 6 temps).', w: W(110, 1, 'جَآءَ', 'djâ\'a', 'est venu') },
      { big: 'فَلْيَعْبُدُوا۟', title: 'Le petit rond (۟) : lettre muette', text: 'Une lettre surmontée d\'un petit rond ovale ne se prononce pas : « falyaʿboudoû ».', w: W(106, 3, 'فَلْيَعْبُدُوا۟', 'falyaʿboudoû', 'qu\'ils adorent donc') }
    ],
    oral: true,
    quiz: () => shuffle([
      mcq('<span class="glyph">مَٰلِكِ</span><span class="q">Comment se lit ce mot ?</span>', 'mâliki', ['maliki', 'mouliki', 'mâlikî']),
      mcq('<span class="glyph">لَهُۥ</span><span class="q">Comment se lit ce mot ?</span>', 'lahoû', ['lahou', 'laha', 'lahi']),
      mcq('<span class="glyph">ٰ</span><span class="q">Ce petit alif au-dessus d\'une lettre…</span>', 'allonge en « â »', ['ne se lit pas', 'double la lettre', 'arrête la lecture']),
      mcq('<span class="glyph">آ</span><span class="q">La madda (~) demande de…</span>', 'prolonger la voyelle', ['s\'arrêter', 'ne pas lire la lettre', 'doubler la lettre']),
      mcq('<span class="glyph">وا۟</span><span class="q">L\'alif avec le petit rond…</span>', 'ne se prononce pas', ['se lit « â »', 'se lit « a »', 'double le wāw'])
    ])
  },
  {
    id: 'lec-21', course: 'lecture', unit: '3 · Lettres et signes particuliers', title: 'S\'arrêter en fin de verset',
    intro: 'Quand on s\'arrête, la dernière voyelle tombe : on finit sur une consonne. Exceptions : le tanwīn « an » devient « â », et la tā marbūṭa (ة) devient « h ». Les petits signes au-dessus du texte indiquent où s\'arrêter.',
    cards: [
      { big: 'ٱلْفَلَقِ ← al-falaq', title: 'La voyelle finale tombe', text: 'On écrit « al-falaqi » mais on s\'arrête sur « al-falaq ». Écoutez la fin du verset.', ex: [113, 1] },
      { big: 'أَحَدٌ ← aḥad', title: 'Le tanwīn « oun » ou « in » tombe aussi', text: '« Aḥadoun » devient « aḥad » à l\'arrêt.', ex: [112, 1] },
      { big: 'أَفْوَاجًا ← afwâjâ', title: 'Le tanwīn « an » devient « â »', text: 'C\'est le seul tanwīn qui laisse une trace : un « â » long.', ex: [110, 2] },
      { big: 'ٱلْقَارِعَةُ ← al-qâriʿah', title: 'La tā marbūṭa devient « h »', text: 'À l\'arrêt, ة se lit comme un « h » léger.', ex: [101, 1] },
      { big: 'مـ   لا   ج   ۖ   ۗ', title: 'Les signes d\'arrêt', text: 'م : arrêt obligatoire. لا : ne pas s\'arrêter. ج : arrêt permis. ۖ : mieux vaut enchaîner. ۗ : mieux vaut s\'arrêter. Le rond du numéro de verset (﴿١﴾) marque aussi une pause.' }
    ],
    quiz: () => shuffle([
      mcq('<span class="glyph">ٱلْفَلَقِ</span><span class="q">À l\'arrêt, on lit…</span>', 'al-falaq', ['al-falaqi', 'al-falaqa', 'al-falaqoun']),
      mcq('<span class="glyph">أَحَدٌ</span><span class="q">À l\'arrêt, on lit…</span>', 'aḥad', ['aḥadoun', 'aḥadâ', 'aḥadou']),
      mcq('<span class="glyph">أَفْوَاجًا</span><span class="q">À l\'arrêt, on lit…</span>', 'afwâjâ', ['afwâjan', 'afwâj', 'afwâjou']),
      mcq('<span class="glyph">ٱلْقَارِعَةُ</span><span class="q">À l\'arrêt, on lit…</span>', 'al-qâriʿah', ['al-qâriʿatou', 'al-qâriʿat', 'al-qâriʿa']),
      mcq('<span class="glyph">لا</span><span class="q">Ce petit signe au-dessus du texte veut dire…</span>', 'ne pas s\'arrêter', ['arrêt obligatoire', 'arrêt permis', 'fin de sourate']),
      mcq('<span class="glyph">مـ</span><span class="q">Ce petit signe veut dire…</span>', 'arrêt obligatoire', ['ne pas s\'arrêter', 'prolonger', 'lettre muette'])
    ])
  },
  {
    id: 'lec-14', course: 'lecture', unit: '4 · Lire le Coran', title: 'Les mots d\'Al-Fatiha',
    intro: 'Vous savez maintenant lire tous les signes. Lisez les mots d\'Al-Fatiha, la sourate que l\'on récite dans chaque prière : écoutez, puis lisez à voix haute.',
    cards: [
      [1, 1, 'بِسْمِ', 'bismi', 'Au nom'], [1, 1, 'ٱللَّهِ', 'llâhi', 'd\'Allah'], [1, 1, 'ٱلرَّحْمَٰنِ', 'ar-raḥmâni', 'le Tout-Miséricordieux'], [1, 1, 'ٱلرَّحِيمِ', 'ar-raḥîm', 'le Très-Miséricordieux'],
      [1, 2, 'ٱلْحَمْدُ', 'al-ḥamdou', 'la louange'], [1, 2, 'رَبِّ', 'rabbi', 'Seigneur'], [1, 2, 'ٱلْعَٰلَمِينَ', 'al-ʿâlamîn', 'des mondes'], [1, 4, 'مَٰلِكِ', 'mâliki', 'Maître'],
      [1, 4, 'يَوْمِ', 'yawmi', 'du Jour'], [1, 4, 'ٱلدِّينِ', 'ad-dîn', 'de la Rétribution']
    ].map(([s, a, ar, tr, fr]) => ({ big: ar, title: `« ${tr} »`, text: `Sens : ${fr}.`, w: W(s, a, ar, tr, fr) })),
    oral: true,
    quiz: () => shuffle([['بِسْمِ', 'bismi'], ['ٱلْحَمْدُ', 'al-ḥamdou'], ['رَبِّ', 'rabbi'], ['ٱلْعَٰلَمِينَ', 'al-ʿâlamîn'], ['مَٰلِكِ', 'mâliki'], ['يَوْمِ', 'yawmi'], ['ٱلدِّينِ', 'ad-dîn'], ['ٱلرَّحِيمِ', 'ar-raḥîm']]
      .map(([ar, tr], i, all) => mcq(`<span class="glyph">${ar}</span><span class="q">Comment se lit ce mot ?</span>`, tr, pick(all.map(x => x[1]), 3, [tr])))).slice(0, 6)
  },
  {
    id: 'lec-15', course: 'lecture', unit: '4 · Lire le Coran', title: 'Lire Al-Fatiha en entier',
    intro: 'Lisez Al-Fatiha verset par verset. Écoutez d\'abord le récitateur, puis lisez à voix haute. Touchez un mot pour voir ses lettres.',
    read: { surahs: [1] },
    quiz: null
  },
  {
    id: 'lec-22', course: 'lecture', unit: '4 · Lire le Coran', title: 'Lire Al-Ikhlas, Al-Falaq et An-Nas',
    intro: 'Les trois sourates protectrices, courtes et récitées chaque jour. Lisez chaque verset seul d\'abord, puis vérifiez avec le récitateur.',
    read: { surahs: [112, 113, 114] },
    quiz: null
  }
];
// Ordre pédagogique : chaque leçon n'utilise que ce qui a déjà été appris.
// Voyelles : courtes → longues → tanwīn → soukoun → lettres douces (qui demandent le soukoun) → chadda.
// Les anciennes leçons de lettres (lec-1 à lec-8) restent connues (progrès, liens) mais ne sont plus proposées :
// tout l'alphabet est dans « lec-abc », un tableau interactif.
// Exercices de lecture (« tadrīb ») et verset entier ajoutés à la fin des leçons concernées, et 3 questions de
// lecture de vrais mots dans l'exercice de chaque leçon.
const DRILL_PLACE = {
  'lec-13': [['long', 'Repérez la lettre longue (ا ي و sans signe) : on tient le son deux temps. Lisez seul, puis touchez le mot.']],
  'lec-12': [['tanwin', 'Le tanwīn est toujours sur la dernière lettre : « an », « in » ou « oun ».']],
  'lec-10': [['sukun', 'La lettre au soukoun ferme la syllabe d\'avant : « qad », « min », « la-houm ».']],
  'lec-18': [['lin', 'Fatḥa + wāw ou yā au soukoun : « aw », « ay ». Ça glisse, ça ne s\'allonge pas.']],
  'lec-11': [['shadda', 'La lettre à chadda se dit deux fois : « in-na », « rab-bi ».']],
  'lec-19': [['qamar', 'Devant ces lettres, on entend bien le lām : « al-ḥamdou », « al-yawma ».'], ['shams', 'Devant ces lettres, le lām se tait et la lettre suivante est doublée : « an-nâs », « ad-dîn ».']]
};
for (const L of READING_ALL) {
  for (const [key, text] of DRILL_PLACE[L.id] || []) { const c = drillCard(L.id, key, text); if (c) L.cards.push(c); }
  const v = DRILL_PLACE[L.id] && verseCard(L.id); if (v) L.cards.push(v);
  const ws = (DRILLS[L.id] || []).flatMap(d => d.words);
  if (ws.length && typeof L.quiz === 'function') { const q0 = L.quiz; L.quiz = () => shuffle([...q0(), ...drillQs(ws, 3)]); }
}

export const READING = ['lec-abc', 'lec-17',
  'lec-9', 'lec-13', 'lec-12', 'lec-10', 'lec-18', 'lec-11',
  'lec-16', 'lec-19', 'lec-20', 'lec-21',
  'lec-14', 'lec-15', 'lec-22'].map(id => READING_ALL.find(l => l.id === id));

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

export const COURSES = { lecture: { name: 'Lire le Coran', lessons: READING }, tajwid: { name: 'Le tajwid', lessons: TAJWID } };
export const ALL_LESSONS = [...READING_ALL, ...TAJWID];
export const lessonById = id => ALL_LESSONS.find(l => l.id === id);

/** Parcours conseillé pour un apprenant : objectif choisi, sinon déduit du niveau. */
export const courseFor = learner => learner.goal || ({ debutant: 'lecture', lecture: 'tajwid', hifz: 'amma' }[learner.level] || 'lecture');

/** Prochaine leçon non réussie d'un cours. */
// L'alphabet compte comme acquis pour qui avait réussi les anciennes leçons de lettres.
const OLD_ABC = ['lec-1', 'lec-2', 'lec-3', 'lec-4', 'lec-5', 'lec-6', 'lec-7'];
export const isPassed = (id, done) => !!done[id]?.passed || (id === 'lec-abc' && OLD_ABC.every(x => done[x]?.passed));
export const nextLesson = (course, done) => (COURSES[course]?.lessons || []).find(l => !isPassed(l.id, done)) || null;

/* ---------- Voix de synthèse (si le téléphone en a une en arabe) ---------- */
let arVoice = null;
const findVoice = () => { try { arVoice = speechSynthesis.getVoices().find(v => v.lang?.toLowerCase().startsWith('ar')) || null; } catch (e) { arVoice = null; } };
if (typeof speechSynthesis !== 'undefined') { findVoice(); speechSynthesis.addEventListener?.('voiceschanged', findVoice); }
export const canSpeak = () => typeof speechSynthesis !== 'undefined';
/** Dit un texte arabe avec la voix arabe de l'appareil (lente, pour l'apprentissage). */
export function speak(text, rate = 0.6) {
  if (typeof speechSynthesis === 'undefined') return false;
  if (!arVoice) findVoice();
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (arVoice) u.voice = arVoice;
    u.lang = arVoice?.lang || 'ar-SA'; u.rate = rate;
    speechSynthesis.speak(u); return true;
  } catch (e) { return false; }
}

/* ---------- Voix réelle, mot à mot ---------- */
// Chaque mot d'exemple est retrouvé dans son verset (texte de quran.com) en comparant les lettres
// sans les voyelles : la position exacte du mot n'a pas besoin d'être tenue à la main.
// Si le mot ou le réseau manque, on joue le verset entier, récité lentement (Husary, mode enseignant).
const QC = 'https://api.quran.com/api/v4', WBW = 'https://audio.qurancdn.com/';
const pad = n => String(n).padStart(3, '0');
export const verseAudio = (s, a) => `https://everyayah.com/data/Husary_Muallim_128kbps/${pad(s)}${pad(a)}.mp3`;
export const skeleton = t => (t || '').normalize('NFC')
  .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
  .replace(/[ٱأإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ء/g, '').replace(/\s+/g, '');
const verseWords = new Map();
async function wordsOf(s, a) {
  const k = s + ':' + a;
  if (!verseWords.has(k)) {
    verseWords.set(k, (async () => {
      try { const c = JSON.parse(localStorage.getItem('daara.wbw.' + k) || 'null'); if (c) return c; } catch (e) { /* */ }
      const r = await fetch(`${QC}/verses/by_key/${k}?words=true&word_fields=text_uthmani`);
      if (!r.ok) throw new Error('quran.com ' + r.status);
      const j = await r.json();
      const list = (j.verse?.words || []).filter(w => w.char_type_name === 'word').map(w => ({ t: w.text_uthmani || w.text, p: w.position, u: w.audio_url }));
      try { localStorage.setItem('daara.wbw.' + k, JSON.stringify(list)); } catch (e) { /* */ }
      return list;
    })().catch(e => { verseWords.delete(k); throw e; }));
  }
  return verseWords.get(k);
}
/** Adresse de l'audio d'un mot du Coran ; le verset entier si le mot n'est pas retrouvé. */
export async function wordAudio(w) {
  try {
    const list = await wordsOf(w.s, w.a), sk = skeleton(w.ar);
    const hit = list.find(x => skeleton(x.t) === sk) || list.find(x => skeleton(x.t).includes(sk) || sk.includes(skeleton(x.t)));
    if (hit) return { url: hit.u ? WBW + hit.u : `${WBW}wbw/${pad(w.s)}_${pad(w.a)}_${pad(hit.p)}.mp3`, word: true };
  } catch (e) { /* réseau absent : verset entier */ }
  return { url: verseAudio(w.s, w.a), word: false };
}

/** Tableau d'une carte : lu de droite à gauche, la lecture en lettres latines sous chaque case.
 *  Cases numérotées (data-gi) pour être touchées ; on : case active ; seen : cases déjà vues. */
export function gridHTML(g, { on = -1, seen = null, tall = false } = {}) {
  const e = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const cols = Math.max(...g.rows.map(r => r.length));
  let n = 0;
  return `<div class="lgrid ${tall ? 'tall' : ''}" style="--cols:${cols}">${g.head?.length ? g.head.map(h => `<div class="lg-h">${e(h)}</div>`).join('') : ''}${g.rows.map(r => r.map(([ar, tr]) => { const i = n++; return `<button type="button" class="lg-c ${i === on ? 'on' : ''} ${seen?.has(i) ? 'seen' : ''}" data-gi="${i}"><span class="ar">${ar}</span>${tr ? `<small>${e(tr)}</small>` : ''}</button>`; }).join('')).join('')}</div>`;
}
/** Case n° i d'un tableau : [texte arabe, lecture]. */
export const gridCell = (g, i) => g.rows.flat()[i] || null;
export const gridCount = g => g.rows.reduce((t, r) => t + r.length, 0);
