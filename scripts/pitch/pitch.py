#!/usr/bin/env python3
"""
Mélodie réelle des récitations, pour l'écoute animée.

Pour chaque récitateur et chaque sourate : on télécharge l'enregistrement complet de la sourate,
on mesure la hauteur de la voix toutes les 20 ms (algorithme YIN), puis on l'exprime en tons
au-dessus de la « note de base » du récitateur : la note sur laquelle il termine ses phrases
(la tonique du maqam), estimée sur les fins de phrase de toute la sourate.
Le résultat (un petit fichier JSON par sourate) est envoyé dans le stockage Supabase :
  quran-audio/pitch/<récitateur>/<NNN>.json   →  {"v":1,"step":0.02,"tonic":Hz,"t":[tons×20 ou null…]}

Utilisation : SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… python3 pitch.py <récitateur> 1-114
              python3 pitch.py --selftest
Récitateurs : husary (qdc 6), alafasy (qdc 7), minshawi (qdc 9), toure (archive.org).
"""
import json, os, subprocess, sys, tempfile, urllib.request, urllib.error
import numpy as np

SR, HOP, WIN = 16000, 0.02, 0.048
FMIN, FMAX = 65.0, 520.0
QDC = {'husary': 6, 'alafasy': 7, 'minshawi': 9, 'husary_muallim': 12, 'minshawi_kids': 168, 'abdulbaset': 2,
       'abdulbaset_mj': 1, 'sudais': 3, 'shuraim': 10, 'shatri': 4, 'rifai': 5, 'dussary': 97, 'tunaiji': 161}
UA = {'User-Agent': 'DaaraDiaspora-pitch/1.0'}


def log(*a): print(*a, flush=True)


def http(url, data=None, headers=None, method=None, timeout=300):
    req = urllib.request.Request(url, data=data, headers={**UA, **(headers or {})}, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def audio_url(rec, n):
    if rec == 'toure':
        return f'https://archive.org/download/hadi-turi/{n:03d}.mp3'
    d = json.loads(http(f'https://api.qurancdn.com/api/qdc/audio/reciters/{QDC[rec]}/audio_files?chapter={n}'))
    return d['audio_files'][0]['audio_url']


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0


def yin(x):
    """Hauteur (Hz) et « apériodicité » (0 = voix très nette) toutes les 20 ms."""
    hop, win = int(SR * HOP), int(SR * WIN)
    tmin, tmax = int(SR / FMAX), int(SR / FMIN)
    n = max(0, (len(x) - win - tmax) // hop)
    f0 = np.full(n, np.nan, dtype=np.float32); ap = np.ones(n, dtype=np.float32); en = np.zeros(n, dtype=np.float32)
    taus = np.arange(1, tmax + 1)
    B = 400                                     # trames traitées par paquets (vectorisé)
    for s in range(0, n, B):
        idx = np.arange(s, min(n, s + B)) * hop
        frames = np.stack([x[i:i + win + tmax] for i in idx])          # (b, win+tmax)
        base = frames[:, :win]
        en[s:s + len(idx)] = np.sqrt(np.mean(base ** 2, axis=1))
        # fonction de différence d(tau) = somme (x_t - x_{t+tau})^2, par FFT
        L = 1 << int(np.ceil(np.log2(win + tmax + win)))
        Fa = np.fft.rfft(frames, L); Fb = np.fft.rfft(base, L)
        corr = np.fft.irfft(Fa * np.conj(Fb), L)[:, 1:tmax + 1]        # sum x_t x_{t+tau}
        e0 = np.sum(base ** 2, axis=1, keepdims=True)
        cs = np.cumsum(frames ** 2, axis=1)
        etau = cs[:, win - 1 + taus] - np.concatenate([np.zeros((len(idx), 1)), cs[:, taus[:-1]]], axis=1)  # sum_{t} x_{t+tau}^2
        d = e0 + etau - 2 * corr
        cm = d * taus / np.maximum(np.cumsum(d, axis=1), 1e-12)        # différence normalisée cumulée
        for r in range(len(idx)):
            row = cm[r]; t = -1
            below = np.where(row[tmin - 1:] < 0.15)[0]
            if below.size:
                t = below[0] + tmin - 1
                while t + 1 < len(row) and row[t + 1] < row[t]: t += 1
            else:
                t = int(np.argmin(row[tmin - 1:])) + tmin - 1
            a = row[t]
            if 0 < t < len(row) - 1:                                   # interpolation parabolique
                y0, y1, y2 = row[t - 1], row[t], row[t + 1]
                den = y0 - 2 * y1 + y2
                tt = t + (0.5 * (y0 - y2) / den if den != 0 else 0)
            else:
                tt = t
            f0[s + r] = SR / (tt + 1); ap[s + r] = a
    return f0, ap, en


def track(x):
    f0, ap, en = yin(x)
    thr = max(np.percentile(en, 5) * 3, np.percentile(en, 95) * 0.1)
    voiced = (ap < 0.25) & (en > thr) & (f0 >= FMIN) & (f0 <= FMAX)
    p = np.where(voiced, f0, np.nan)
    # correction des sauts d'octave par rapport à la médiane locale
    med = np.copy(p)
    for i in range(len(p)):
        w = p[max(0, i - 12):i + 13]; w = w[~np.isnan(w)]
        med[i] = np.median(w) if w.size >= 5 else np.nan
    for i in range(len(p)):
        if np.isnan(p[i]) or np.isnan(med[i]): continue
        r = p[i] / med[i]
        if 1.8 < r < 2.2: p[i] /= 2
        elif 0.45 < r < 0.56: p[i] *= 2
    # lissage médian sur 5 points, et suppression des points isolés
    q = np.copy(p)
    for i in range(len(p)):
        w = p[max(0, i - 2):i + 3]; w = w[~np.isnan(w)]
        q[i] = np.median(w) if w.size >= 3 and not np.isnan(p[i]) else np.nan
    return q, voiced, en


def tonic(p):
    """Note de base : le bas de la tessiture tenue par le récitateur.
    On garde les notes tenues (stables à ±0,3 demi-ton pendant 100 ms), puis on prend leur 10e centile :
    la voix descend rarement en dessous, et c'est sur ce plancher que se posent les fins de phrase."""
    st = 12 * np.log2(p / 100.0)
    keep = []
    for i in range(2, len(st) - 2):
        w = st[i - 2:i + 3]
        if not np.isnan(w).any() and (w.max() - w.min()) < 0.6: keep.append(st[i])
    v = np.array(keep) if len(keep) >= 20 else st[~np.isnan(st)]
    if not v.size: return 100.0
    return float(100.0 * 2 ** (np.percentile(v, 10) / 12))


def fold(tones):
    """Dernières erreurs d'octave : une note à plus de 2,5 tons sous la base ou à plus de 6,5 tons au-dessus
    est presque toujours une octave mal lue (6 tons) ; on la ramène dans la tessiture."""
    out = np.copy(tones)
    for i, v in enumerate(out):
        if np.isnan(v): continue
        if v < -2.5 and -1.5 <= v + 6 <= 6: out[i] = v + 6
        elif v > 6.5 and -1.5 <= v - 6 <= 6: out[i] = v - 6
    return out


def analyse(x):
    p, _, _ = track(x)
    t0 = tonic(p)
    tones = fold(6 * np.log2(p / t0))                                # 1 ton = 2 demi-tons
    out = [None if np.isnan(v) else int(round(max(-3.0, min(8.0, v)) * 20)) for v in tones]
    return {'v': 1, 'step': HOP, 'tonic': round(t0, 2), 't': out}


def put(name, data):
    url = os.environ['SUPABASE_URL'].rstrip('/'); key = os.environ['SUPABASE_SERVICE_ROLE_KEY']
    for attempt in range(4):
        try:
            http(f'{url}/storage/v1/object/quran-audio/{name}', data=data, method='POST',
                 headers={'Authorization': f'Bearer {key}', 'apikey': key, 'x-upsert': 'true',
                          'Content-Type': 'application/json', 'Cache-Control': 'max-age=31536000'})
            return
        except Exception as e:
            log('  envoi', name, 'raté :', e)
            if attempt == 3: raise


def selftest():
    # une « voix » synthétique : notes tenues à 0, +1, +2, 0 tons au-dessus de 140 Hz, avec harmoniques
    t0 = 140.0; seq = [0, 1, 2, 1, 0, 0]; parts = []
    for k, tn in enumerate(seq):
        f = t0 * 2 ** (tn / 6); d = 0.6
        tt = np.arange(int(SR * d)) / SR
        sig = sum((0.5 / h) * np.sin(2 * np.pi * f * h * tt) for h in range(1, 6))
        parts += [sig.astype(np.float32), np.zeros(int(SR * 0.35), dtype=np.float32)]
    x = np.concatenate(parts); x += np.random.default_rng(0).normal(0, 0.003, len(x)).astype(np.float32)
    r = analyse(x)
    vals = [v / 20 for v in r['t'] if v is not None]
    log('tonique', r['tonic'], 'Hz ; tons mesurés de', min(vals), 'à', max(vals))
    assert abs(r['tonic'] - t0) < 4, 'tonique fausse'
    assert abs(max(vals) - 2) < 0.15 and abs(min(vals)) < 0.15, 'tons faux'
    log('test réussi')


if __name__ == '__main__':
    if '--selftest' in sys.argv: selftest(); sys.exit(0)
    rec = sys.argv[1]; rng = sys.argv[2] if len(sys.argv) > 2 else '1-114'
    nums = []
    for part in rng.split(','):
        if '-' in part: a, b = part.split('-'); nums += range(int(a), int(b) + 1)
        elif part: nums.append(int(part))
    failed = []
    for n in nums:
        try:
            with tempfile.TemporaryDirectory() as tmp:
                src = os.path.join(tmp, 'a.mp3')
                open(src, 'wb').write(http(audio_url(rec, n), timeout=900))
                r = analyse(decode(src))
                put(f'pitch/{rec}/{n:03d}.json', json.dumps(r, separators=(',', ':')).encode())
                v = sum(1 for k in r['t'] if k is not None)
                vals = np.array([k / 20 for k in r['t'] if k is not None]) if v else np.array([0.0])
                pc = np.percentile(vals, [5, 25, 50, 75, 95]).round(2).tolist()
                log(f'{rec} {n} : tonique {r["tonic"]} Hz, {v}/{len(r["t"])} points chantés, tons p5/p25/p50/p75/p95 = {pc}, sous la base : {round(float((vals < -0.25).mean()) * 100)} %')
        except Exception as e:
            log(f'{rec} {n} : ÉCHEC {e}'); failed.append(n)
    log('Terminé.', 'Échecs :', failed or 'aucun')
    sys.exit(1 if failed else 0)
