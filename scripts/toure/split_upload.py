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


def verse_weights(n, texts):
    w = []
    for i, t in enumerate(texts):
        if i == 0 and n not in (1, 9):
            t = BASMALA_RE.sub('', t)
        k = len(LETTER.findall(t))
        if i == 0 and n in MUQATTAAT and k <= 6:
            k *= 5                     # lettres isolées (الم…) : chacune est épelée et allongée
        w.append(max(k, 3))
    return w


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
def best_cuts(start, end, runs, weights):
    """Choisit len(weights)-1 pauses. Renvoie (coût moyen, coupures) ou None."""
    M = len(weights)
    if M == 1: return 0.0, []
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
    between = lambda a, b: pre[b] - pre[a + 1] if b > a + 1 else 0.0   # pauses strictement entre a et b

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
        if sc < INF: dp[0][c] = sc + bonus[c] + pre[c]
    for j in range(1, M - 1):
        e = k * weights[j]
        prev = dp[j - 1]
        for c in range(C):
            lo = bisect.bisect_left(mids, mids[c] - 4.0 * e)
            hi = bisect.bisect_right(mids, mids[c] - 0.25 * e)
            best, arg = INF, -1
            for p in range(lo, min(hi, c)):
                if prev[p] == INF: continue
                v = prev[p] + math.log((mids[c] - mids[p]) / e) ** 2 + between(p, c)
                if v < best: best, arg = v, p
            if arg >= 0:
                dp[j][c] = best + bonus[c]; bk[j][c] = arg
    best, arg = INF, -1
    for c in range(C):
        if dp[M - 2][c] == INF: continue
        v = dp[M - 2][c] + seg_cost(end - mids[c], weights[-1]) + (pre[C] - pre[c + 1])
        if v < best: best, arg = v, c
    if arg < 0: return None
    cuts = [arg]
    for j in range(M - 2, 0, -1):
        cuts.append(bk[j][cuts[-1]])
    cuts.reverse()
    return best, cuts


def segment(n, x, weights):
    """Essaie sans préambule, avec la basmala, avec isti'adha + basmala. Garde le plus cohérent."""
    start, end, runs = pauses(x)
    if n == 1 or n == 9: options = [[], [ISTIADHA_W]]
    else: options = [[], [BASMALA_W], [ISTIADHA_W, BASMALA_W]]
    best = None
    for pre in options:
        r = best_cuts(start, end, runs, pre + weights)
        if r is None: continue
        cost, cuts = r
        if best is None or cost < best[0]: best = (cost, cuts, pre)
    if best is None: return None
    cost, cuts, pre = best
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
    # Deuxième méthode, indépendante : les plus longues pauses. On n'accepte que si les deux sont d'accord :
    # chaque coupure choisie est plus longue que toutes les pauses laissées de côté.
    others = [runs[c][1] - runs[c][0] for c in range(len(runs)) if c not in set(cuts)]
    agree = not cuts or not others or min(cut_pauses) > max(others) * 1.1
    q = {
        'cost': round(cost / len(segs), 4),
        'median': round(float(np.median(ratios)), 3),
        'bad': round(sum(r > math.log(2.5) for r in ratios) / len(ratios), 3),
        'min_pause': round(min(cut_pauses), 2) if cut_pauses else None,
        'prefix': npre,
        'agree': agree,
        'pauses': len(runs)
    }
    ok = agree and q['median'] < 0.35 and q['bad'] <= 0.05 and (q['min_pause'] is None or q['min_pause'] >= 0.3)
    return ok, verses, q


# ---------- Fichiers et envoi ----------
def cut(src, a, b, dst, kbps=48):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{a:.3f}', '-to', f'{b:.3f}', '-i', src,
                    '-ac', '1', '-ar', '22050', '-b:a', f'{kbps}k', dst], check=True)


def whole(src, dst, kbps=48):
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
    weights = verse_weights(n, texts)
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, 'src.mp3')
        open(src, 'wb').write(http(SRC.format(n), timeout=600))
        x = decode(src)
        res = segment(n, x, weights)
        entry = {'n': len(weights)}
        if res and res[0]:
            ok, verses, q = res
            for i, (a, b) in enumerate(verses, 1):
                dst = os.path.join(tmp, f'{n:03d}{i:03d}.mp3')
                cut(src, a, b, dst)
                store.put(f'{DIR}/v/{n:03d}{i:03d}.mp3', open(dst, 'rb').read(), 'audio/mpeg')
            entry.update(ok=True, q=q)
            log(f'  découpée en {len(verses)} versets', q)
        else:
            q = res[2] if res else None
            dst = os.path.join(tmp, f'{n:03d}.mp3')
            whole(src, dst)
            store.put(f'{DIR}/s/{n:03d}.mp3', open(dst, 'rb').read(), 'audio/mpeg')
            entry.update(ok=False, full=True, q=q)
            log('  découpage pas assez sûr : sourate copiée en entier', q)
    man['surahs'][str(n)] = entry
    store.put(f'{DIR}/manifest.json', json.dumps(man, ensure_ascii=False).encode(), 'application/json')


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
    ok, verses, q = segment(2, x, weights[1:])
    errs = [abs(a - ta) + abs(b - tb) for (a, b), (ta, tb) in zip(verses, truth[1:])]
    log('test :', 'accepté' if ok else 'refusé', q, 'écart max', round(max(errs), 2), 's')
    assert ok and len(verses) == len(weights) - 1 and max(errs) < 0.6, 'le découpage de test a échoué'
    log('test réussi')


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if '--selftest' in sys.argv: selftest(); sys.exit(0)
    dry = '--dry' in sys.argv
    store = Store(dry)
    man = store.manifest()
    failed = []
    for n in parse_range(args[0] if args else '1-114'):
        try:
            process(n, store, man)
        except Exception as e:
            log(f'  ÉCHEC sourate {n} :', e); failed.append(n)
    ok = sum(1 for v in man['surahs'].values() if v.get('ok'))
    log(f'Terminé. Sourates découpées : {ok}. Copiées en entier : {len(man["surahs"]) - ok}. Échecs : {failed or "aucun"}')
    sys.exit(1 if failed else 0)
