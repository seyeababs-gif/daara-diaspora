// Les 114 sourates : [nom translittéré, nom arabe, nombre de versets]
const RAW = [
  ['Al-Fatiha','الفاتحة',7],['Al-Baqara','البقرة',286],["Al-Imran",'آل عمران',200],['An-Nisa','النساء',176],["Al-Ma'ida",'المائدة',120],
  ["Al-An'am",'الأنعام',165],["Al-A'raf",'الأعراف',206],['Al-Anfal','الأنفال',75],['At-Tawba','التوبة',129],['Yunus','يونس',109],
  ['Hud','هود',123],['Yusuf','يوسف',111],["Ar-Ra'd",'الرعد',43],['Ibrahim','إبراهيم',52],['Al-Hijr','الحجر',99],
  ['An-Nahl','النحل',128],["Al-Isra",'الإسراء',111],['Al-Kahf','الكهف',110],['Maryam','مريم',98],['Ta-Ha','طه',135],
  ["Al-Anbiya",'الأنبياء',112],['Al-Hajj','الحج',78],["Al-Mu'minun",'المؤمنون',118],['An-Nur','النور',64],['Al-Furqan','الفرقان',77],
  ["Ash-Shu'ara",'الشعراء',227],['An-Naml','النمل',93],['Al-Qasas','القصص',88],['Al-Ankabut','العنكبوت',69],['Ar-Rum','الروم',60],
  ['Luqman','لقمان',34],['As-Sajda','السجدة',30],['Al-Ahzab','الأحزاب',73],["Saba",'سبأ',54],['Fatir','فاطر',45],
  ['Ya-Sin','يس',83],["As-Saffat",'الصافات',182],['Sad','ص',88],['Az-Zumar','الزمر',75],['Ghafir','غافر',85],
  ['Fussilat','فصلت',54],['Ash-Shura','الشورى',53],['Az-Zukhruf','الزخرف',89],['Ad-Dukhan','الدخان',59],['Al-Jathiya','الجاثية',37],
  ['Al-Ahqaf','الأحقاف',35],['Muhammad','محمد',38],['Al-Fath','الفتح',29],['Al-Hujurat','الحجرات',18],['Qaf','ق',45],
  ['Adh-Dhariyat','الذاريات',60],['At-Tur','الطور',49],['An-Najm','النجم',62],['Al-Qamar','القمر',55],['Ar-Rahman','الرحمن',78],
  ["Al-Waqi'a",'الواقعة',96],['Al-Hadid','الحديد',29],['Al-Mujadila','المجادلة',22],['Al-Hashr','الحشر',24],['Al-Mumtahana','الممتحنة',13],
  ['As-Saff','الصف',14],["Al-Jumu'a",'الجمعة',11],['Al-Munafiqun','المنافقون',11],['At-Taghabun','التغابن',18],['At-Talaq','الطلاق',12],
  ['At-Tahrim','التحريم',12],['Al-Mulk','الملك',30],['Al-Qalam','القلم',52],['Al-Haqqa','الحاقة',52],["Al-Ma'arij",'المعارج',44],
  ['Nuh','نوح',28],['Al-Jinn','الجن',28],['Al-Muzzammil','المزمل',20],['Al-Muddaththir','المدثر',56],['Al-Qiyama','القيامة',40],
  ['Al-Insan','الإنسان',31],['Al-Mursalat','المرسلات',50],["An-Naba",'النبأ',40],["An-Nazi'at",'النازعات',46],['Abasa','عبس',42],
  ['At-Takwir','التكوير',29],['Al-Infitar','الانفطار',19],['Al-Mutaffifin','المطففين',36],['Al-Inshiqaq','الانشقاق',25],['Al-Buruj','البروج',22],
  ['At-Tariq','الطارق',17],["Al-A'la",'الأعلى',19],['Al-Ghashiya','الغاشية',26],['Al-Fajr','الفجر',30],['Al-Balad','البلد',20],
  ['Ash-Shams','الشمس',15],['Al-Layl','الليل',21],['Ad-Duha','الضحى',11],['Ash-Sharh','الشرح',8],['At-Tin','التين',8],
  ['Al-Alaq','العلق',19],['Al-Qadr','القدر',5],['Al-Bayyina','البينة',8],['Az-Zalzala','الزلزلة',8],['Al-Adiyat','العاديات',11],
  ["Al-Qari'a",'القارعة',11],['At-Takathur','التكاثر',8],['Al-Asr','العصر',3],['Al-Humaza','الهمزة',9],['Al-Fil','الفيل',5],
  ['Quraysh','قريش',4],["Al-Ma'un",'الماعون',7],['Al-Kawthar','الكوثر',3],['Al-Kafirun','الكافرون',6],['An-Nasr','النصر',3],
  ['Al-Masad','المسد',5],['Al-Ikhlas','الإخلاص',4],['Al-Falaq','الفلق',5],['An-Nas','الناس',6]
];

export const SURAHS = RAW.map(([name, ar, ayahs], i) => ({ num: i + 1, name, ar, ayahs }));
export const surah = n => SURAHS[n - 1];
export const TOTAL_AYAHS = SURAHS.reduce((s, x) => s + x.ayahs, 0);

// Parcours conseillé pour les enfants : Al-Fatiha puis le Juz Amma de la fin vers le début,
// puis Juz Tabarak (67 à 77), puis le reste du Coran.
export const KIDS_PATH = [1, ...range(114, 78), ...range(77, 67), ...range(66, 2)];
export const JUZ_AMMA = range(78, 114);

export const GROUPS = [
  { id: 'amma', label: 'Juz Amma', list: range(114, 78) },
  { id: 'tabarak', label: 'Juz Tabarak', list: range(77, 67) },
  { id: 'fatiha', label: 'Al-Fatiha', list: [1] },
  { id: 'rest', label: 'Reste du Coran', list: range(2, 66) }
];

function range(a, b) {
  const out = [];
  if (a <= b) for (let i = a; i <= b; i++) out.push(i);
  else for (let i = a; i >= b; i--) out.push(i);
  return out;
}
