#!/usr/bin/env python3
"""
Récitation de Cheikh Mohamed El Hadi Touré : copie sur le Supabase de Daara Diaspora, découpée verset par verset.

Pour chaque sourate :
  1. télécharge l'enregistrement complet (archive.org, item « hadi-turi », source tvQuran) ;
  2. repère les pauses dans le son ;
  3. choisit, parmi ces pauses, celles qui séparent les versets : la durée de chaque verset doit
     correspondre à sa longueur dans le texte (programmation dynamique) ;
  4. contrôle la qualité : si le découpage n'est pas sûr, la sourate n'est PAS découpée
     (le site garde alors la voix d'Al-Husary pour un verset seul) et on copie la sourate entière ;
  5. envoie les fichiers dans le stockage Supabase (bucket public « quran-audio », dossier « toure/ »)
     et met à jour toure/manifest.json, que le site lit pour savoir quelles sourates sont découpées.

Utilisation :
  SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... python3 split_upload.py 1-114
  python3 split_upload.py 112 --dry           (sans envoi, fichiers dans ./out)
  python3 split_upload.py --selftest          (test sur un son fabriqué)
La clé service_role reste dans les secrets GitHub : elle n'est jamais écrite dans le code du site.
"""
import bisect, json, math, os, re, subprocess, sys, tempfile, urllib.request, urllib.error
import numpy as np

SRC = 'https://archive.org/download/hadi-turi/{:03d}.mp3'
TEXT = 'https://api.alquran.cloud/v1/surah/{}/quran-uthmani'
BUCKET, DIR = 'quran-audio', 'toure'
SR, HOP = 8000, 0.02           # analyse à 8 kHz, une mesure toutes les 20 ms
MIN_PAUSE = 0.18               # une pause candidate dure au moins 180 ms
MARGIN = float(os.environ.get('AKH_MARGIN', '1.2'))   # écart minimal avec le 2e meilleur découpage
ISTIADHA_W, BASMALA_W = 23, 19 # longueur (en lettres) de la isti'adha et de la basmala
MUQATTAAT = {2, 3, 7, 10, 11, 12, 13, 14, 15, 19, 20, 26, 27, 28, 29, 30, 31, 32, 36, 38, 40, 41, 42, 43, 44, 45, 46, 50, 68}
UA = {'User-Agent': 'DaaraDiaspora-audio-import/1.0'}


def log(*a): print(*a, flush=True)


def http(url, data=None, headers=None, method=None, timeout=120):
    req = urllib.request.Request(url, data=data, headers={**UA, **(headers or {})}, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


# ---------- Texte : poids de chaque verset ----------
LETTER = re.compile(r'[ء-يٱ]')
BASMALA_RE = re.compile(r'^\s*بِسْمِ\s+[ٱا]للَّهِ\s+[ٱا]لرَّحْمَٰنِ\s+[ٱا]لرَّحِيمِ\s*')


WAQF = re.compile(r'[\u06D6-\u06DC]')


def verse_weights(n, texts):
    """Poids (nombre de lettres) de chaque verset et position (0 à 1) de ses signes de pause (waqf)."""
    w, marks = [], []
    for i, t in enumerate(texts):
        if i == 0 and n not in (1, 9):
            t = BASMALA_RE.sub('', t)
        k = len(LETTER.findall(t))
        pos, seen = [], 0
        for ch in t:
            if LETTER.match(ch): seen += 1
            elif WAQF.match(ch) and k: pos.append(seen / k)
        if i == 0 and n in MUQATTAAT and k <= 6:
            k *= 5                     # lettres isolées (الم…) : chacune est épelée et allongée
        w.append(max(k, 3)); marks.append(pos)
    return w, marks


def fetch_text(n):
    d = json.loads(http(TEXT.format(n)))
    return [a['text'] for a in d['data']['ayahs']]


# ---------- Son : pauses ----------
def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0


def pauses(x):
    hop = int(SR * HOP)
    n = len(x) // hop
    fr = x[:n * hop].reshape(n, hop)
    db = 10 * np.log10(np.mean(fr ** 2, axis=1) + 1e-10)
    floor, loud = np.percentile(db, 8), np.percentile(db, 92)
    thr = floor + 0.30 * (loud - floor)
    quiet = db < thr
    # début et fin de la récitation
    voiced = np.where(~quiet)[0]
    start, end = voiced[0] * HOP, (voiced[-1] + 1) * HOP
    runs, i = [], 0
    while i < n:
        if quiet[i]:
            j = i
            while j < n and quiet[j]: j += 1
            a, b = i * HOP, j * HOP
            if b - a >= MIN_PAUSE and a > start and b < end:
                runs.append((a, b))
            i = j
        else:
            i += 1
    return start, end, runs


# ---------- Choix des coupures ----------
def best_cuts(start, end, runs, weights, marks=None):
    """Choisit len(weights)-1 pauses. Renvoie (coût moyen, coupures) ou None."""
    M = len(weights)
    if M == 1: return 0.0, [], []
    C = len(runs)
    if C < M - 1: return None
    total_w = float(sum(weights))
    k = (end - start) / total_w                       # secondes par lettre
    mids = [(a + b) / 2 for a, b in runs]
    lens = [b - a for a, b in runs]
    bonus = [0.35 * (1 - min(l / 0.9, 1.0)) for l in lens]   # préfère les pauses longues
    # Une longue pause laissée de côté est suspecte : c'est souvent une fin de verset.
    skip = [1.2 * min(max((l - 0.3) / 0.6, 0.0), 1.0) for l in lens]
    pre = [0.0]
    for v in skip: pre.append(pre[-1] + v)
    marks = marks or [[] for _ in weights]

    def between(a, b, j, ta, tb):
        # pauses strictement entre les coupures a et b (a = -1 : début ; b = C : fin), pour le verset j
        lo_i, hi_i = a + 1, b
        if hi_i <= lo_i: return 0.0
        if not marks[j]: return pre[hi_i] - pre[lo_i]
        tot = 0.0
        for q in range(lo_i, hi_i):
            fq = (mids[q] - ta) / max(tb - ta, 1e-6)
            if not any(abs(fq - m) <= 0.2 for m in marks[j]): tot += skip[q]
        return tot

    def seg_cost(dur, w):
        e = k * w
        if dur < 0.25 * e or dur > 4.0 * e: return math.inf
        return math.log(dur / e) ** 2

    INF = math.inf
    # dp[j][c] : coût minimal quand la j-ième coupure (0-index) est la pause c
    dp = [[INF] * C for _ in range(M - 1)]
    bk = [[-1] * C for _ in range(M - 1)]
    for c in range(C):
        sc = seg_cost(mids[c] - start, weights[0])
        if sc < INF: dp[0][c] = sc + bonus[c] + between(-1, c, 0, start, mids[c])
    for j in range(1, M - 1):
        e = k * weights[j]
        prev = dp[j - 1]
        for c in range(C):
            lo = bisect.bisect_left(mids, mids[c] - 4.0 * e)
            hi = bisect.bisect_right(mids, mids[c] - 0.25 * e)
            best, arg = INF, -1
            for p in range(lo, min(hi, c)):
                if prev[p] == INF: continue
                v = prev[p] + math.log((mids[c] - mids[p]) / e) ** 2 + between(p, c, j, mids[p], mids[c])
                if v < best: best, arg = v, p
            if arg >= 0:
                dp[j][c] = best + bonus[c]; bk[j][c] = arg
    best, arg = INF, -1
    for c in range(C):
        if dp[M - 2][c] == INF: continue
        v = dp[M - 2][c] + seg_cost(end - mids[c], weights[-1]) + between(c, C, M - 1, mids[c], end)
        if v < best: best, arg = v, c
    if arg < 0: return None
    cuts = [arg]
    for j in range(M - 2, 0, -1):
        cuts.append(bk[j][cuts[-1]])
    cuts.reverse()
    # Marge de chaque coupure : le meilleur découpage qui place cette fin de verset AILLEURS coûte combien de plus ?
    # (calcul avant + arrière). Une marge faible veut dire « hésitation » : la sourate sera refusée.
    bw = [[INF] * C for _ in range(M - 1)]
    for c in range(C):
        bw[M - 2][c] = seg_cost(end - mids[c], weights[-1]) + between(c, C, M - 1, mids[c], end)
    for j in range(M - 3, -1, -1):
        e = k * weights[j + 1]
        nxt = bw[j + 1]
        for c in range(C):
            lo = bisect.bisect_left(mids, mids[c] + 0.25 * e)
            hi = bisect.bisect_right(mids, mids[c] + 4.0 * e)
            b = INF
            for q in range(max(lo, c + 1), hi):
                if nxt[q] == INF: continue
                v = math.log((mids[q] - mids[c]) / e) ** 2 + between(c, q, j + 1, mids[c], mids[q]) + bonus[q] + nxt[q]
                if v < b: b = v
            bw[j][c] = b
    margins = []
    for j, cj in enumerate(cuts):
        alt = min((dp[j][c] + bw[j][c] for c in range(C) if abs(mids[c] - mids[cj]) > 0.4 and dp[j][c] < INF and bw[j][c] < INF), default=INF)
        margins.append(alt - best)
    return best, cuts, margins


def segment(n, x, weights, marks=None):
    """Découpe une sourate. Renvoie (ok_sourate, versets [(début, fin)], verset_sûr [bool], rapport).

    Chaque verset est jugé séparément : il n'est publié que si ses deux bords sont sûrs (marge suffisante
    face au 2e meilleur découpage), si sa durée colle à sa longueur, et s'il ne contient pas de longue pause
    hors des signes de waqf. Le préambule (basmala, isti'adha) doit lui aussi être sans ambiguïté."""
    start, end, runs = pauses(x)
    marks = marks or [[] for _ in weights]
    if n == 1 or n == 9: options = [[], [ISTIADHA_W]]
    else: options = [[], [BASMALA_W], [ISTIADHA_W, BASMALA_W]]
    tried = []
    for pre in options:
        r = best_cuts(start, end, runs, pre + weights, [[] for _ in pre] + marks)
        if r is not None: tried.append((r[0], r[1], pre, r[2]))
    if not tried: return None
    tried.sort(key=lambda t: t[0])
    cost, cuts, pre, margins = tried[0]
    pre_margin = (tried[1][0] - cost) if len(tried) > 1 else math.inf
    npre = len(pre)
    bounds = [start] + [(runs[c][0], runs[c][1]) for c in cuts] + [end]
    segs = []
    for i in range(len(cuts) + 1):
        a = bounds[0] if i == 0 else bounds[i][1]
        b = bounds[-1] if i == len(cuts) else bounds[i + 1][0]
        segs.append((max(0.0, a - 0.06), b + 0.18))
    verses = segs[npre:]
    k = (end - start) / float(sum(pre) + sum(weights))
    ratios = [abs(math.log(max(b - a, 0.05) / (k * w))) for (a, b), w in zip(verses, weights)]
    cut_pauses = [runs[c][1] - runs[c][0] for c in cuts]
    used = set(cuts)
    long_min = max(0.35, 0.75 * min(cut_pauses)) if cut_pauses else 0.35
    odd_v = set(); odd = []
    for j, (a, b) in enumerate(verses):
        for c, (ra, rb) in enumerate(runs):
            if c in used or rb - ra < long_min or not (a < ra and rb < b): continue
            fq = ((ra + rb) / 2 - a) / max(b - a, 1e-6)
            if not any(abs(fq - m) <= 0.2 for m in marks[j]): odd_v.add(j); odd.append((j + 1, round(fq, 2), round(rb - ra, 2)))
    # marge des bords de chaque verset (début = coupure npre+j-1, fin = coupure npre+j)
    def edge(ci):
        return math.inf if ci < 0 or ci >= len(margins) else margins[ci]
    sure = []
    for j in range(len(verses)):
        m = min(edge(npre + j - 1), edge(npre + j))
        sure.append(m >= MARGIN and ratios[j] < math.log(2.0) and j not in odd_v)
    global_ok = pre_margin >= MARGIN and float(np.median(ratios)) < 0.35
    if not global_ok: sure = [False] * len(verses)
    q = {
        'cost': round(cost / len(segs), 4),
        'median': round(float(np.median(ratios)), 3),
        'prefix': npre, 'prefix_margin': round(pre_margin, 2) if pre_margin < math.inf else None,
        'sure': sum(sure), 'verses': len(verses),
        'margin_q10': round(float(np.percentile([m for m in margins if m < math.inf] or [0], 10)), 2),
        'odd': odd[:6], 'pauses': len(runs)
    }
    return all(sure), verses, sure, q


# ---------- Fichiers et envoi ----------
def cut(src, a, b, dst, kbps=48):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{a:.3f}', '-to', f'{b:.3f}', '-i', src,
                    '-ac', '1', '-ar', '22050', '-b:a', f'{kbps}k', dst], check=True)


def whole(src, dst, kbps=48, duration=None):
    # le stockage refuse les fichiers de plus de 50 Mo : débit réduit pour les très longues sourates
    if duration: kbps = max(24, min(kbps, int(46 * 8 * 1024 / duration)))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-ac', '1', '-ar', '22050', '-b:a', f'{kbps}k', dst], check=True)


class Store:
    def __init__(self, dry):
        self.dry = dry
        self.url = os.environ.get('SUPABASE_URL', '').rstrip('/')
        self.key = os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '')
        if not dry and not (self.url and self.key):
            sys.exit('SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont nécessaires (secrets GitHub).')

    def put(self, name, data, ctype):
        if self.dry:
            p = os.path.join('out', name); os.makedirs(os.path.dirname(p), exist_ok=True)
            open(p, 'wb').write(data); return
        for attempt in range(4):
            try:
                http(f'{self.url}/storage/v1/object/{BUCKET}/{name}', data=data, method='POST',
                     headers={'Authorization': f'Bearer {self.key}', 'apikey': self.key, 'x-upsert': 'true',
                              'Content-Type': ctype, 'Cache-Control': 'max-age=31536000'})
                return
            except urllib.error.HTTPError as e:
                log('  envoi refusé', name, e.code, e.read()[:200])
                if attempt == 3: raise
            except Exception as e:
                log('  envoi interrompu', name, e)
                if attempt == 3: raise

    def manifest(self):
        if self.dry:
            p = os.path.join('out', DIR, 'manifest.json')
            return json.load(open(p)) if os.path.exists(p) else {'v': 1, 'surahs': {}}
        try:
            return json.loads(http(f'{self.url}/storage/v1/object/public/{BUCKET}/{DIR}/manifest.json?t={os.getpid()}'))
        except Exception:
            return {'v': 1, 'surahs': {}}


def process(n, store, man):
    log(f'Sourate {n}')
    texts = fetch_text(n)
    weights, marks = verse_weights(n, texts)
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, 'src.mp3')
        open(src, 'wb').write(http(SRC.format(n), timeout=600))
        x = decode(src)
        res = segment(n, x, weights, marks)
        # Copie de la sourate entière, toujours (c'est la sauvegarde, et la lecture « toute la sourate »).
        dst = os.path.join(tmp, f'{n:03d}.mp3')
        whole(src, dst, duration=len(x) / SR)
        store.put(f'{DIR}/s/{n:03d}.mp3', open(dst, 'rb').read(), 'audio/mpeg')
        entry = {'n': len(weights), 'full': True}
        if res:
            all_ok, verses, sure, q = res
            for i, ((a, b), ok) in enumerate(zip(verses, sure), 1):
                if not ok: continue
                vd = os.path.join(tmp, f'{n:03d}{i:03d}.mp3')
                cut(src, a, b, vd)
                store.put(f'{DIR}/v/{n:03d}{i:03d}.mp3', open(vd, 'rb').read(), 'audio/mpeg')
            entry.update(ok=all_ok, v=''.join('1' if ok else '0' for ok in sure), q=q)
            log(f'  versets sûrs : {sum(sure)}/{len(sure)}', q)
        else:
            entry.update(ok=False, v='0' * len(weights))
            log('  aucun découpage possible : seule la sourate entière est copiée')
    man['surahs'][str(n)] = entry
    store.put(f'{DIR}/manifest.json', json.dumps(man, ensure_ascii=False).encode(), 'application/json')


def seed_timings(n, store):
    """Minutage « à vérifier » de chaque verset (meilleur découpage trouvé, même sans certitude),
    écrit dans la table toure_timings. Les versets déjà corrigés à la main (auto = false) ne sont pas touchés."""
    texts = fetch_text(n)
    weights, marks = verse_weights(n, texts)
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, 'src.mp3')
        open(src, 'wb').write(http(SRC.format(n), timeout=600))
        x = decode(src)
    res = segment(n, x, weights, marks)
    if res:
        _, verses, sure, q = res
        how = f"découpage par les pauses ({q['sure']} versets sûrs)"
    else:
        # pas assez de pauses : partage proportionnel à la longueur du texte, à corriger
        start, end, _ = pauses(x)
        tot = float(sum(weights)); t = start; verses = []; sure = [False] * len(weights)
        for w in weights:
            d = (end - start) * w / tot; verses.append((t, t + d)); t += d
        how = 'partage proportionnel (aucune pause exploitable)'
    url, key = store.url, store.key
    hdr = {'Authorization': f'Bearer {key}', 'apikey': key}
    done = json.loads(http(f'{url}/rest/v1/toure_timings?select=verse&surah=eq.{n}&auto=eq.false', headers=hdr))
    manual = {r['verse'] for r in done}
    rows = [{'surah': n, 'verse': i, 't_from': round(a, 3), 't_to': round(b, 3), 'checked': False, 'auto': True}
            for i, (a, b) in enumerate(verses, 1) if i not in manual]
    if rows:
        http(f'{url}/rest/v1/toure_timings?on_conflict=surah,verse', data=json.dumps(rows).encode(), method='POST',
             headers={**hdr, 'Content-Type': 'application/json', 'Prefer': 'resolution=merge-duplicates,return=minimal'})
    log(f'Sourate {n} : {len(rows)} versets minutés ({how}), {len(manual)} déjà corrigés à la main')


def parse_range(s):
    out = []
    for part in s.split(','):
        if '-' in part:
            a, b = part.split('-'); out += range(int(a), int(b) + 1)
        elif part.strip():
            out.append(int(part))
    return [n for n in out if 1 <= n <= 114]


# ---------- Test sur un son fabriqué ----------
def selftest():
    rng = np.random.default_rng(1)
    weights = [19, 12, 30, 25, 8, 40, 22]       # basmala puis 6 versets
    k, parts, truth, t = 0.075, [np.zeros(int(0.6 * SR))], [], 0.6
    for j, w in enumerate(weights):
        d = k * w * rng.uniform(0.8, 1.25)
        if w >= 30:                              # un verset long avec une courte respiration au milieu
            half = d / 2
            parts += [rng.normal(0, .2, int(half * SR)), np.zeros(int(0.2 * SR)), rng.normal(0, .2, int(half * SR))]
            d += 0.2
        else:
            parts.append(rng.normal(0, .2, int(d * SR)))
        truth.append((t, t + d)); t += d
        gap = rng.uniform(0.5, 1.2)
        parts.append(np.zeros(int(gap * SR))); t += gap
    x = np.concatenate(parts).astype(np.float32) + rng.normal(0, .002, int(sum(len(p) for p in parts))).astype(np.float32)
    ok, verses, sure, q = segment(2, x, weights[1:])
    errs = [abs(a - ta) + abs(b - tb) for (a, b), (ta, tb) in zip(verses, truth[1:])]
    log('test :', q, 'écart max', round(max(errs), 2), 's')
    assert len(verses) == len(weights) - 1 and max(errs) < 0.6, 'le découpage de test a échoué'
    log('test réussi')


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if '--selftest' in sys.argv: selftest(); sys.exit(0)
    dry = '--dry' in sys.argv
    store = Store(dry)
    if '--timings' in sys.argv:
        failed = []
        for n in parse_range(args[0] if args else '1-114'):
            try: seed_timings(n, store)
            except Exception as e: log(f'  ÉCHEC sourate {n} :', e); failed.append(n)
        log('Terminé. Échecs :', failed or 'aucun'); sys.exit(1 if failed else 0)
    man = store.manifest()
    failed = []
    for n in parse_range(args[0] if args else '1-114'):
        try:
            process(n, store, man)
        except Exception as e:
            log(f'  ÉCHEC sourate {n} :', e); failed.append(n)
    nv = sum(v.get('v', '').count('1') for v in man['surahs'].values()); tv = sum(v.get('n', 0) for v in man['surahs'].values())
    ok = sum(1 for v in man['surahs'].values() if v.get('ok'))
    log(f'Terminé. Sourates copiées : {len(man["surahs"])}. Entièrement découpées : {ok}. Versets découpés : {nv}/{tv}. Échecs : {failed or "aucun"}')
    sys.exit(1 if failed else 0)
