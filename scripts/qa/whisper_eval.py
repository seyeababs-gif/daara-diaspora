# Même banc d'essai que recite_eval.py, mais avec le modèle publié librement par Tarteel
# (tarteel-ai/whisper-*-ar-quran, licence Apache 2.0) : transcription, puis alignement mot à mot
# avec le texte attendu pour trouver les mots oubliés, changés ou en trop.
import json, os, re, sys, time, unicodedata
from difflib import SequenceMatcher
from recite_cases import cases, NV

MODEL = sys.argv[1] if len(sys.argv) > 1 else 'tarteel-ai/whisper-base-ar-quran'
ROOT = os.path.dirname(os.path.abspath(__file__)) + '/../../'

# ---- Normalisation : on compare le squelette des mots (sans voyelles ni signes de lecture) ----
DIAC = re.compile('[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u0640]')
def norm(w):
    w = unicodedata.normalize('NFKC', w)
    w = DIAC.sub('', w)
    w = re.sub('[ٱأإآ]', 'ا', w).replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي').replace('ء', '')
    return re.sub('[^\u0621-\u064A]', '', w)
def sim(a, b):
    a, b = norm(a), norm(b)
    if not a or not b: return 0.0
    if a == b: return 1.0
    # écritures différentes (ottomane / courante) : « صرط » ≈ « صراط », « رحمن » ≈ « رحمان »
    a2, b2 = a.replace('ا', ''), b.replace('ا', '')
    if a2 == b2: return 0.95
    return SequenceMatcher(None, a2, b2).ratio()

def align(ref, hyp):
    """Alignement global (Needleman-Wunsch) : renvoie la liste (i_ref | None, j_hyp | None, score)."""
    n, m = len(ref), len(hyp); G = -0.6
    S = [[0.0] * (m + 1) for _ in range(n + 1)]; P = [[None] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1): S[i][0] = S[i - 1][0] + G; P[i][0] = 'u'
    for j in range(1, m + 1): S[0][j] = S[0][j - 1] + G; P[0][j] = 'l'
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            s = sim(ref[i - 1], hyp[j - 1]); d = S[i - 1][j - 1] + (s * 2 - 1)
            u = S[i - 1][j] + G; l = S[i][j - 1] + G
            S[i][j], P[i][j] = max((d, 'd'), (u, 'u'), (l, 'l'))
    out, i, j = [], n, m
    while i or j:
        p = P[i][j]
        if p == 'd': out.append((i - 1, j - 1, sim(ref[i - 1], hyp[j - 1]))); i -= 1; j -= 1
        elif p == 'u': out.append((i - 1, None, 0)); i -= 1
        else: out.append((None, j - 1, 0)); j -= 1
    return out[::-1]

def mistakes(ref_keys, ref, hyp):
    errs = []; al = align(ref, hyp); last_ref = -1
    for k, (i, j, s) in enumerate(al):
        if i is not None and j is not None:
            last_ref = i
            if s < 0.6: errs.append(('wrong_word', ref_keys[i]))
        elif i is not None: errs.append(('omitted_word', ref_keys[i]))
        else:
            # mot en trop : une reprise (l'élève répète un mot déjà dit juste avant) n'est pas une erreur
            w = hyp[j]
            if any(sim(w, ref[x]) >= 0.8 for x in range(max(0, last_ref - 8), last_ref + 9) if 0 <= x < len(ref)): continue
            errs.append(('added_word', ref_keys[max(0, last_ref)]))
    # plusieurs mots oubliés à la suite (3 ou plus) = un passage sauté
    out, run = [], []
    def flush():
        if len(run) >= 3: out.append(('skipped_passage', run[0][1]))
        else: out.extend(run)
        run.clear()
    for e in errs:
        if e[0] == 'omitted_word' and run and ref_keys.index(e[1]) == ref_keys.index(run[-1][1]) + 1: run.append(e); continue
        flush()
        if e[0] == 'omitted_word': run.append(e)
        else: out.append(e)
    flush()
    return out

import torch
from transformers import pipeline
asr = pipeline('automatic-speech-recognition', model=MODEL, device='cpu', chunk_length_s=30)
res = []
for name, s, f, want in cases:
    words = json.load(open(f'{ROOT}vendor/tilawa/w/{s}.json'))
    n = min(NV[s], 20)
    ref, keys = [], []
    for a in range(1, n + 1):
        for wi, w in enumerate(words[a - 1]): ref.append(w); keys.append((a, wi + 1))
    t0 = time.time()
    out = asr(f)   # le modèle est déjà réglé pour l'arabe (forced_decoder_ids)
    hyp = [w for w in out['text'].split() if norm(w)]
    errs = mistakes(keys, ref, hyp)
    secs = time.time() - t0
    marks = [{'cls': c, 'at': f'{k[0]}:{k[1]}'} for c, k in errs]
    if want:
        cls, a, w = want
        hit = [m for m in marks if int(m['at'].split(':')[0]) == a and (cls == 'skipped_passage' or abs(int(m['at'].split(':')[1]) - w) <= 1)]
        row = {'cas': name, 's': s, 'trouvée': bool(hit), 'classe': hit[0]['cls'] if hit else '', 'fausses': len([m for m in marks if m not in hit]), 'attendu': f'{cls} {a}:{w}', 'vu': [f"{m['cls']} {m['at']}" for m in marks], 's_calc': round(secs, 1)}
    else:
        row = {'cas': name, 's': s, 'fausses': len(marks), 'vu': [f"{m['cls']} {m['at']}" for m in marks], 's_calc': round(secs, 1)}
    if row.get('fausses') or (want and not row['trouvée']): row['texte'] = out['text'][:160]
    res.append(row); print(json.dumps(row, ensure_ascii=False), flush=True)

clean = [r for r in res if 'trouvée' not in r]; err = [r for r in res if 'trouvée' in r]
summary = {'modèle': MODEL,
  'récitations justes sans aucune fausse alerte': f"{sum(r['fausses'] == 0 for r in clean)}/{len(clean)}",
  'fausses alertes au total': sum(r['fausses'] for r in clean),
  'erreurs trouvées au bon endroit': f"{sum(r['trouvée'] for r in err)}/{len(err)}",
  'élèves sans fausse alerte': f"{sum(r['fausses'] == 0 for r in clean if r['cas'].startswith('élève'))}/{sum(1 for r in clean if r['cas'].startswith('élève'))}"}
print('RÉSUMÉ', json.dumps(summary, ensure_ascii=False))
