# Test de bout en bout de « Réciter de mémoire » : Chrome, faux micro qui joue une récitation, vrai modèle Tilawa,
# politique de sécurité de Hostinger, tilawa.dev bloqué.
import json, subprocess, urllib.request, os, time
from playwright.sync_api import sync_playwright
D = '/tmp/e2e'; os.makedirs(D, exist_ok=True)
UA = {'User-Agent': 'Mozilla/5.0'}
def get(url, f):
    if not os.path.exists(f): open(f, 'wb').write(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90).read())
    return f
def ff(*a): subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *a], check=True)
def husary(ch):
    q = json.load(urllib.request.urlopen(urllib.request.Request(f'https://api.qurancdn.com/api/qdc/audio/reciters/6/audio_files?chapter={ch}&segments=true', headers=UA)))['audio_files'][0]
    seg = {}
    for t in q['verse_timings']:
        a = int(t['verse_key'].split(':')[1]); seg[a] = {'from': t['timestamp_from'] / 1000, 'to': t['timestamp_to'] / 1000, 'w': {s[0]: (s[1] / 1000, s[2] / 1000) for s in t['segments'] if len(s) >= 3}}
    return get(q['audio_url'], f'{D}/h{ch}.mp3'), seg
def make(name, src, parts):  # 1 s de silence avant, 4 s après
    fl = ';'.join(f'[0:a]atrim={a}:{b},asetpts=PTS-STARTPTS[p{i}]' for i, (a, b) in enumerate(parts))
    fl += ';[1:a]atrim=0:1[s0];[1:a]atrim=0:4[s1];[s0]' + ''.join(f'[p{i}]' for i in range(len(parts))) + f'[s1]concat=n={len(parts) + 2}:v=0:a=1[o]'
    out = f'{D}/{name}.wav'
    ff('-i', src, '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-filter_complex', fl, '-map', '[o]', '-ar', '44100', '-ac', '1', '-c:a', 'pcm_s16le', out)
    return out, sum(b - a for a, b in parts) + 5
c112, s112 = husary(112); c1, s1 = husary(1); c67, s67 = husary(67)
W = lambda sg, a, w: sg[a]['w'][w]
CASES = [  # nom, (wav, durée), sourate, dernier verset, attendu
    ('ikhlas_juste', make('ikhlas_juste', c112, [(s112[1]['from'], s112[4]['to'])]), 112, 4, 'aucune'),
    ('ikhlas_mot_faux', make('ikhlas_mot_faux', c112, [(s112[1]['from'], W(s112, 2, 1)[1]), W(s112, 1, 4), (s112[3]['from'], s112[4]['to'])]), 112, 4, 'mot différent 2:2'),
    ('fatiha_juste', make('fatiha_juste', c1, [(s1[1]['from'], s1[7]['to'])]), 1, 7, 'aucune'),
    ('fatiha_verset4_saute', make('fatiha_v4', c1, [(s1[1]['from'], s1[3]['to']), (s1[5]['from'], s1[7]['to'])]), 1, 7, 'passage sauté 4'),
    ('fatiha_mot_oublie', make('fatiha_omit', c1, [(s1[1]['from'], W(s1, 5, 2)[0]), (W(s1, 5, 3)[0], s1[7]['to'])]), 1, 7, 'mot oublié 5:2'),
    ('mulk_juste', make('mulk_juste', c67, [(s67[1]['from'], s67[4]['to'])]), 67, 4, 'aucune'),
    ('mulk_mot_oublie', make('mulk_omit', c67, [(s67[1]['from'], W(s67, 2, 4)[0]), (W(s67, 2, 5)[0], s67[4]['to'])]), 67, 4, 'mot oublié 2:4'),
    ('mulk_mot_faux', make('mulk_faux', c67, [(s67[1]['from'], W(s67, 3, 3)[0]), W(s67, 1, 2), (W(s67, 3, 4)[0], s67[4]['to'])]), 67, 4, 'mot différent 3:3'),
]
B = 'http://localhost:8765/'
res = []
with sync_playwright() as p:
    for name, (wav, dur), sura, last, expect in CASES:
        b = p.chromium.launch(channel='chrome', args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-audio-capture={wav}%noloop', '--autoplay-policy=no-user-gesture-required'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, permissions=['microphone'])
        ext = []; ctx.route('https://tilawa.dev/**', lambda r: (ext.append(r.request.url), r.abort()))
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(B + '#/connexion'); pg.wait_for_timeout(800)
        pg.click('.role-pick >> [data-demo=student]'); pg.wait_for_timeout(1000)
        pg.goto(B + f'#/reciter/{sura}'); pg.wait_for_timeout(1500)
        pg.select_option('#rm-from', '1'); pg.wait_for_timeout(300); pg.select_option('#rm-to', str(last)); pg.wait_for_timeout(800)
        total = pg.locator('.rw').count()
        t0 = time.time(); pg.click('#rm-mic')
        for _ in range(360):
            if 'on' in (pg.get_attribute('#rm-mic', 'class') or '') or 'pas pu' in pg.inner_text('#rm-status'): break
            pg.wait_for_timeout(500)
        pg.wait_for_timeout(int(dur * 1000))
        pg.click('#rm-mic'); pg.wait_for_timeout(4000)
        ok = pg.locator('.rw.ok').count(); skip = pg.locator('.rw.skip').count()
        lst = [pg.locator('.rm-err').nth(i).inner_text().split('·')[0].replace('\n', ' ').strip() for i in range(pg.locator('.rm-err').count())]
        res.append(f'{name} | attendu : {expect} | trouvé : {lst or "aucune"} | verts {ok}/{total}, gris {skip} | tilawa.dev {len(ext)} | JS {errs or "ok"}')
        print(res[-1], flush=True)
        pg.screenshot(path=f'{D}/{name}.png', full_page=True); b.close()
open('e2e-results.txt', 'w').write('\n'.join(res))
