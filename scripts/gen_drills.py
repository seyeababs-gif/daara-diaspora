# Génère js/data/drills.js : les « exercices de lecture » (تدريب) du cours « Lire le Coran », à la manière du livre
# « معلم القراءة » (Atiya Muhammad) : après chaque nouveau signe, beaucoup de vrais mots à lire, qui n'utilisent QUE
# ce qui a déjà été appris, puis un verset entier. Ici, tous les mots viennent du Coran (texte Tanzil de Tilawa,
# vendor/tilawa/w/), avec leur emplacement (sourate, verset) pour la récitation mot à mot.
#   python3 scripts/gen_drills.py
import json, re, collections, random

TR = {"ب": "b", "ت": "t", "ث": "th", "ج": "dj", "ح": "ḥ", "خ": "kh", "د": "d", "ذ": "dh", "ر": "r", "ز": "z", "س": "s",
      "ش": "ch", "ص": "ṣ", "ض": "ḍ", "ط": "ṭ", "ظ": "ẓ", "ع": "ʿ", "غ": "gh", "ف": "f", "ق": "q", "ك": "k", "ل": "l",
      "م": "m", "ن": "n", "ه": "h", "و": "w", "ي": "y", "أ": "'", "إ": "'"}
FA, KA, DA, SU, SH = 'َ', 'ِ', 'ُ', 'ْ', 'ّ'
TF, TD, TK = 'ً', 'ٌ', 'ٍ'
SHORT = {FA: 'a', KA: 'i', DA: 'ou'}
LONGV = {FA: 'â', KA: 'î', DA: 'oû'}
TAN = {TF: 'an', TK: 'in', TD: 'oun'}
LETTERS = set(TR) | {'ا'}
MARKS = {FA, KA, DA, SU, SH, TF, TD, TK}

def units(w):
    """Mot → liste [lettre, signes] ; None si un caractère n'est pas encore enseigné."""
    out = []
    for ch in w:
        if ch in LETTERS: out.append([ch, ''])
        elif ch in MARKS and out: out[-1][1] += ch
        else: return None
    return out

def analyse(w, wasla=False):
    """Renvoie (signes utilisés, syllabes) ou None si le mot n'est pas lisible simplement."""
    if wasla:
        if not w.startswith('ٱل'): return None
        rest = units(w[2:].lstrip(SU))
        if not rest: return None
        u = [['ا', ''], ['ل', SU if rest[0][1] != SH else '']] + rest
        art = 'shams' if SH in rest[0][1] else 'qamar'
    else:
        u = units(w); art = None
        if not u: return None
    if len(u) < 2 or len(u) > 6: return None
    used, syl = set(), []
    for i, (c, m) in enumerate(u):
        prev = u[i - 1] if i else None
        if c == 'ا' and wasla and i == 0: syl.append('al' if art == 'qamar' else 'a'); continue
        if c == 'ل' and wasla and i == 1:
            if art == 'qamar': continue
            continue   # lām solaire : muet
        # lettre longue : sans signe, après la voyelle qui lui correspond
        if m == '' and prev and c in 'اوي':
            pm = prev[1].replace(SH, '')
            if (c == 'ا' and pm == FA) or (c == 'ي' and pm == KA) or (c == 'و' and pm == DA):
                syl[-1] = syl[-1][:-len(SHORT[pm])] + LONGV[pm]; used.add('long'); continue
            if c == 'ا' and prev[1] in (TF, SH + TF) and i == len(u) - 1: continue   # alif du tanwin « an »
            return None
        if c == 'ا': return None
        if m == '': return None
        cons = TR[c]
        if c in 'أإ' and i == 0: cons = ''
        if SH in m:
            used.add('shadda'); m = m.replace(SH, '')
            if not syl: return None
            syl[-1] += cons if not (wasla and i == 2 and art == 'shams') else ''
            if wasla and i == 2 and art == 'shams': syl[-1] = 'a' + cons; used.add('shams')
        if m == SU:
            if not syl: return None
            if c in 'وي' and prev and prev[1].endswith(FA): used.add('lin')
            syl[-1] += cons; used.add('sukun'); continue
        if m in SHORT: syl.append(cons + SHORT[m]); used.add({FA: 'fatha', KA: 'kasra', DA: 'damma'}[m]); continue
        if m in TAN:
            if i < len(u) - 1 and not (i == len(u) - 2 and u[-1][0] == 'ا'): return None
            syl.append(cons + TAN[m]); used.add('tanwin'); continue
        return None
    if wasla: used.add('al')
    return used, syl

QURAN = {s: json.load(open(f'vendor/tilawa/w/{s}.json', encoding='utf-8')) for s in range(1, 115)}
occ = collections.defaultdict(list)
for s, ay in QURAN.items():
    for a, words in enumerate(ay, 1):
        for w in words: occ[w].append((s, a))

def skel(w): return re.sub('[\u064b-\u0652\u0670\u06dc-\u06ed]', '', w)
def allah(w): return 'لله' in skel(w)
def liaison(w):
    # voyelle finale de liaison : la même forme existe avec un soukoun à la fin (قُلِ / قُلْ, هُمُ / هُمْ, مِنَ / مِنْ)
    return w[-1] in (FA, KA, DA) and (w[:-1] + SU) in occ
def lam_alif(w): return re.search('ل[ً-ْ]*[اأإآ]', w) is not None

# Étapes du cours (ordre des leçons) : signes permis, et signe(s) obligatoire(s) pour ce drill
BASE = {'fatha', 'kasra', 'damma'}
STAGES = [
    ('lec-9', 'fatha', {'fatha'}, {'fatha'}, 'La fatḥa seule'),
    ('lec-9', 'kasra', {'fatha', 'kasra'}, {'kasra'}, 'Fatḥa et kasra'),
    ('lec-9', 'damma', BASE, {'damma'}, 'Les trois voyelles'),
    ('lec-13', 'long', BASE | {'long'}, {'long'}, 'Voyelles longues'),
    ('lec-12', 'tanwin', BASE | {'long', 'tanwin'}, {'tanwin'}, 'Le tanwīn'),
    ('lec-10', 'sukun', BASE | {'long', 'tanwin', 'sukun'}, {'sukun'}, 'Le soukoun'),
    ('lec-18', 'lin', BASE | {'long', 'tanwin', 'sukun', 'lin'}, {'lin'}, 'Lettres douces'),
    ('lec-11', 'shadda', BASE | {'long', 'tanwin', 'sukun', 'lin', 'shadda'}, {'shadda'}, 'La chadda'),
    ('lec-19', 'qamar', BASE | {'long', 'tanwin', 'sukun', 'lin', 'shadda', 'al'}, {'al'}, '« al » lunaire'),
    ('lec-19', 'shams', BASE | {'long', 'tanwin', 'sukun', 'lin', 'shadda', 'al', 'shams'}, {'shams'}, '« al » solaire'),
]
LATE = {'lec-16', 'lec-19', 'lec-20', 'lec-21'}
random.seed(7)
out, verses = {}, {}
for lec, key, allow, need, title in STAGES:
    cand = []
    for w, places in occ.items():
        wasla = key in ('qamar', 'shams')
        if not wasla and w.startswith('ٱ'): continue
        if lec not in LATE and lam_alif(w): continue
        r = analyse(w, wasla)
        if not r: continue
        used, syl = r
        if not need <= used or not used <= allow: continue
        if key == 'qamar' and 'shams' in used: continue
        if key in ('fatha', 'kasra', 'damma') and len(syl) != len(units(w)): continue
        if allah(w): continue   # le nom d'Allah cache un « â » long : pas dans les exercices
        if liaison(w): continue
        if w in ('يُطِعِ',): continue   # voyelle de liaison (forme jussive)
        # la voyelle étudiée ne doit pas être seulement la dernière (souvent une voyelle de liaison : أَنِ، قُلِ، هُمُ)
        if key in ('kasra', 'damma'):
            mk = KA if key == 'kasra' else DA
            if not any(mk in m for _, m in units(w)[:-1]): continue
        # emplacement préféré : Juz ʿAmma / Al-Fatiha (sourates connues), sinon le premier
        # emplacements où le mot n'apparaît qu'une fois dans le verset (sinon l'audio pourrait être l'autre occurrence),
        # Juz ʿAmma et Al-Fatiha d'abord, puis les versets courts
        uniq = [p for p in places if sum(skel(x) == skel(w) for x in QURAN[p[0]][p[1] - 1]) == 1]
        if not uniq: continue
        alts = sorted(set(uniq), key=lambda p: (0 if p[0] == 1 or p[0] >= 78 else 1, len(QURAN[p[0]][p[1] - 1]), p[0], p[1]))[:6]
        cand.append((len(places), w, alts, '-'.join(syl)))
    cand.sort(key=lambda x: (-x[0], len(x[1])))
    pick = []
    for n, w, pl, tr in cand:
        if len(pick) >= 12: break
        if any(p[3] == tr for p in pick): continue
        pick.append((n, w, pl, tr))
    pick.sort(key=lambda x: len(x[3]))
    out.setdefault(lec, []).append({'key': key, 'title': title, 'words': [{'s': p[2][0][0], 'a': p[2][0][1], 'ar': p[1], 'tr': p[3], 'alts': [list(x) for x in p[2][1:]]} for p in pick]})
    print(f'{lec} {key}: {len(cand)} mots possibles → {" ".join(p[1] + "(" + p[3] + ")" for p in pick)}')
    # verset entier lisible avec ce qui est appris (sourates courtes d'abord)
    best = None
    for s in [1] + list(range(114, 77, -1)):
        for a, words in enumerate(QURAN[s], 1):
            ok = True; hit = False
            for w in words:
                wasla = w.startswith('ٱل')
                if wasla and 'al' not in allow: ok = False; break
                if lec not in LATE and lam_alif(w): ok = False; break
                if allah(w): ok = False; break
                r = analyse(w, wasla)
                if not r or not r[0] <= allow: ok = False; break
                if need & r[0]: hit = True
            if ok and hit and 2 <= len(words) <= 8 and not best: best = (s, a, ' '.join(words))
    if best and key in ('damma', 'long', 'tanwin', 'sukun', 'lin', 'shadda', 'shams'): verses[lec] = verses.get(lec) or {'s': best[0], 'a': best[1], 'ar': best[2]}
    if best: print('   verset :', best)

js = ('// Fichier généré par scripts/gen_drills.py — ne pas modifier à la main.\n'
      '// Exercices de lecture (« tadrīb ») : vrais mots du Coran qui n\'utilisent que les signes déjà appris.\n'
      f'export const DRILLS = {json.dumps(out, ensure_ascii=False)};\n'
      f'export const DRILL_VERSES = {json.dumps(verses, ensure_ascii=False)};\n')
open('js/data/drills.js', 'w', encoding='utf-8').write(js)
print('écrit js/data/drills.js')
