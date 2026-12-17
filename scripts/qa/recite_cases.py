# Préparation des récitations d'essai (justes, « comme un élève », ou avec erreurs ajoutées).
# Importé par recite_eval.py (application) et whisper_eval.py (modèle publié par Tarteel).
# Banc d'essai de « Réciter » : de vraies récitations sont jouées comme si on parlait dans le micro,
# telles quelles (aucune erreur ne doit être signalée) ou modifiées (mot oublié, mot changé, verset sauté :
# l'erreur doit être trouvée au bon endroit). Mesure aussi le suivi (le texte va-t-il jusqu'au bout ?).
import json, os, subprocess, sys, time, urllib.request, random

SURAHS = [int(x) for x in os.environ.get('SURAHS', '1,112,113,114,103').split(',')]
B = 'http://localhost:8765/'
W = '/tmp/rec'; os.makedirs(W, exist_ok=True)
random.seed(7)

def get(url, path=None):
    for i in range(3):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'alkabirou-qa'}), timeout=60).read()
            if path: open(path, 'wb').write(r)
            return r
        except Exception as e:
            err = e; time.sleep(2)
    raise err
def sh(*a): subprocess.run(a, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def dur(f): return float(subprocess.check_output(['ffprobe', '-v', 'quiet', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).decode().strip())

# ---------- Préparation des enregistrements ----------
def alafasy(s):
    """Sourate entière (Alafasy) + minutage de chaque mot (quran.com)."""
    j = json.loads(get(f'https://api.qurancdn.com/api/qdc/audio/reciters/7/audio_files?chapter={s}&segments=true'))
    af = j['audio_files'][0]; mp3 = f'{W}/ala{s}.mp3'
    if not os.path.exists(mp3): get(af['audio_url'], mp3)
    wav = f'{W}/ala{s}.wav'; sh('ffmpeg', '-y', '-i', mp3, '-ar', '16000', '-ac', '1', wav)
    verses = []
    for v in af['verse_timings']:
        segs = [(int(x[-3]) if len(x) >= 3 else 0, x[-2], x[-1]) for x in v.get('segments') or [] if len(x) >= 3]
        verses.append({'key': v['verse_key'], 'a': int(v['verse_key'].split(':')[1]), 'from': v['timestamp_from'], 'to': v['timestamp_to'], 'segs': segs})
    return wav, verses

def everyayah(folder, s, n):
    parts = []
    for a in range(1, n + 1):
        f = f'{W}/{folder}-{s:03d}{a:03d}.mp3'
        if not os.path.exists(f): get(f'https://everyayah.com/data/{folder}/{s:03d}{a:03d}.mp3', f)
        parts.append(f)
    lst = f'{W}/{folder}{s}.txt'; open(lst, 'w').write(''.join(f"file '{p}'\nfile '{W}/sil.wav'\n" for p in parts))
    out = f'{W}/{folder}{s}.wav'; sh('ffmpeg', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-ar', '16000', '-ac', '1', out)
    return out

def cut(src, out, spans):
    """Retire des morceaux [début, fin] (ms) ; spans = liste de (début, fin, remplacement_wav_ou_None)."""
    keep, last = [], 0
    for a, b, rep in sorted(spans):
        keep.append(('src', last, a));
        if rep: keep.append(('rep', rep, None))
        last = b
    keep.append(('src', last, None))
    pieces = []
    for i, (k, x, y) in enumerate(keep):
        p = f'{out}.{i}.wav'
        if k == 'src': sh('ffmpeg', '-y', '-i', src, '-ss', str(x / 1000), *(['-to', str(y / 1000)] if y else []), '-ar', '16000', '-ac', '1', p)
        else: sh('ffmpeg', '-y', '-i', x, '-ar', '16000', '-ac', '1', p)
        pieces.append(p)
    lst = out + '.txt'; open(lst, 'w').write(''.join(f"file '{p}'\n" for p in pieces))
    sh('ffmpeg', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', out)

def fx(src, out, af):
    sh('ffmpeg', '-y', '-i', src, '-af', af, '-ar', '16000', '-ac', '1', out)

def phone_noise(src, out):
    """Comme au téléphone dans une pièce : bande étroite, un peu moins fort, bruit de fond."""
    sh('ffmpeg', '-y', '-i', src, '-f', 'lavfi', '-i', 'anoisesrc=color=pink:amplitude=0.02:sample_rate=16000',
       '-filter_complex', '[0]highpass=f=250,lowpass=f=3600,volume=0.7[v];[v][1]amix=inputs=2:duration=first:normalize=0', '-ar', '16000', '-ac', '1', out)

sh('ffmpeg', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono', '-t', '0.5', f'{W}/sil.wav')
sh('ffmpeg', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono', '-t', '3', f'{W}/pause.wav')
# Un mot « étranger » pour simuler un mot faux : « ٱلْحَمْدُ » (1:2, premier mot), découpé chez Alafasy.
_, fat = alafasy(1)
donor = f'{W}/donor.wav'
w0 = next(v for v in fat if v['a'] == 2)['segs'][0]
sh('ffmpeg', '-y', '-i', f'{W}/ala1.wav', '-ss', str(w0[1] / 1000), '-to', str(w0[2] / 1000), donor)

cases = []   # (nom, sourate, fichier, erreur attendue : None ou (classe, verset, mot))
NV = {}
SEGS = {}   # minutage des mots (Alafasy) par sourate, pour mesurer le retard d'affichage
for s in SURAHS:
    wav, verses = alafasy(s); NV[s] = len(verses); SEGS[s] = verses
    cases.append(('propre · Alafasy', s, wav, None))
    n = len(verses)
    pn = f'{W}/ala{s}-tel.wav'; phone_noise(wav, pn); cases.append(('propre · téléphone + bruit', s, pn, None))
    cases.append(('propre · Husary', s, everyayah('Husary_128kbps', s, n), None))
    cases.append(('propre · Minshawi', s, everyayah('Minshawy_Murattal_128kbps', s, n), None))
    # Comme un élève : plus lent, plus rapide, voix plus aiguë (femme / adolescent), loin du micro,
    # une longue hésitation au milieu d'un verset, un verset repris depuis le début (aucun n'est une erreur).
    o = f'{W}/ala{s}-lent.wav'; fx(wav, o, 'atempo=0.8'); cases.append(('élève · lent', s, o, None))
    o = f'{W}/ala{s}-vite.wav'; fx(wav, o, 'atempo=1.2'); cases.append(('élève · rapide', s, o, None))
    o = f'{W}/ala{s}-aigu.wav'; fx(wav, o, 'asetrate=16000*1.25,aresample=16000,atempo=0.8'); cases.append(('élève · voix aiguë', s, o, None))
    o = f'{W}/ala{s}-loin.wav'; fx(wav, o, 'volume=0.35,aecho=0.8:0.7:40|80:0.25|0.15,highpass=f=200,lowpass=f=3400'); cases.append(('élève · loin du micro', s, o, None))
    hv = next((v for v in verses if len(v['segs']) >= 4), None)
    if hv:
        mid = hv['segs'][len(hv['segs']) // 2][1]
        o = f'{W}/ala{s}-pause.wav'; cut(wav, o, [(mid, mid, f'{W}/pause.wav')]); cases.append(('élève · hésitation 3 s', s, o, None))
        o = f'{W}/ala{s}-reprise.wav'
        sh('ffmpeg', '-y', '-i', wav, '-ss', str(hv['from'] / 1000), '-to', str(mid / 1000), '-ar', '16000', '-ac', '1', f'{W}/reprise{s}.wav')
        cut(wav, o, [(mid, mid, f'{W}/reprise{s}.wav')]); cases.append(('élève · reprend le verset', s, o, None))
    # verset et mot du milieu (pas le premier ni le dernier : la reprise doit être possible)
    vs = [v for v in verses if len(v['segs']) >= 3 and v['a'] > 1] or [v for v in verses if len(v['segs']) >= 3]
    v = vs[len(vs) // 2]; wi = len(v['segs']) // 2; pos, a0, b0 = v['segs'][wi]
    o = f'{W}/ala{s}-oubli.wav'; cut(wav, o, [(a0, b0, None)]); cases.append(('mot oublié', s, o, ('omitted_word', v['a'], pos)))
    o = f'{W}/ala{s}-faux.wav'; cut(wav, o, [(a0, b0, donor)]); cases.append(('mot changé', s, o, ('wrong_word', v['a'], pos)))
    if n >= 4:
        sv = verses[n // 2]
        o = f'{W}/ala{s}-saut.wav'; cut(wav, o, [(sv['from'], sv['to'], None)]); cases.append(('verset sauté', s, o, ('skipped_passage', sv['a'], 1)))
    o2 = f'{W}/ala{s}-oubli-tel.wav'; phone_noise(f'{W}/ala{s}-oubli.wav', o2); cases.append(('mot oublié · téléphone', s, o2, ('omitted_word', v['a'], pos)))
    o2 = f'{W}/ala{s}-faux-lent.wav'; fx(f'{W}/ala{s}-faux.wav', o2, 'atempo=0.85'); cases.append(('mot changé · lent', s, o2, ('wrong_word', v['a'], pos)))

