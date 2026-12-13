# Test de bout en bout de « Réciter de mémoire » : Chrome, faux micro qui joue une récitation, vrai modèle Tilawa.
import json, subprocess, urllib.request, os, sys, time
from playwright.sync_api import sync_playwright
D = '/tmp/e2e'; os.makedirs(D, exist_ok=True)
def get(url, f):
    if not os.path.exists(f):
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        open(f, 'wb').write(urllib.request.urlopen(req, timeout=60).read())
    return f
def ff(*a): subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', *a], check=True)
q = json.load(urllib.request.urlopen(urllib.request.Request('https://api.qurancdn.com/api/qdc/audio/reciters/6/audio_files?chapter=112&segments=true', headers={'User-Agent': 'Mozilla/5.0'})))['audio_files'][0]
ch = get(q['audio_url'], f'{D}/h112.mp3')
seg = {}
for t in q['verse_timings']:
    a = int(t['verse_key'].split(':')[1]); seg[a] = {'from': t['timestamp_from'] / 1000, 'to': t['timestamp_to'] / 1000, 'w': {s[0]: (s[1] / 1000, s[2] / 1000) for s in t['segments'] if len(s) >= 3}}
end = seg[4]['to']
def make(name, parts):  # parts : [(début, fin)] dans la sourate de Husary ; 1 s de silence avant, 4 s après
    fl = ';'.join(f'[0:a]atrim={a}:{b},asetpts=PTS-STARTPTS[p{i}]' for i, (a, b) in enumerate(parts))
    fl += ';[1:a]atrim=0:1[s0];[1:a]atrim=0:4[s1];[s0]' + ''.join(f'[p{i}]' for i in range(len(parts))) + f'[s1]concat=n={len(parts) + 2}:v=0:a=1[o]'
    out = f'{D}/{name}.wav'
    ff('-i', ch, '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-filter_complex', fl, '-map', '[o]', '-ar', '44100', '-ac', '1', '-c:a', 'pcm_s16le', out)
    return out, sum(b - a for a, b in parts) + 5
CASES = [
    ('juste', make('juste', [(seg[1]['from'], end)]), 'aucune erreur'),
    ('mot_faux', make('mot_faux', [(seg[1]['from'], seg[2]['w'][1][1]), seg[1]['w'][4], (seg[3]['from'], end)]), 'mot différent au verset 2 (ٱلصَّمَدُ)'),
    ('verset_saute', make('verset_saute', [(seg[1]['from'], seg[2]['to']), (seg[4]['from'], end)]), 'passage sauté au verset 3'),
]
B = 'http://localhost:8765/'
res = []
with sync_playwright() as p:
    for name, (wav, dur), expect in CASES:
        b = p.chromium.launch(channel='chrome', args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-audio-capture={wav}%noloop', '--autoplay-policy=no-user-gesture-required'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, permissions=['microphone'])
        ext = []
        ctx.route('https://tilawa.dev/**', lambda r: (ext.append(r.request.url), r.abort()))
        pg = ctx.new_page(); errs = []
        pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:160]))
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(B + '#/connexion'); pg.wait_for_timeout(800)
        pg.click('.role-pick >> [data-demo=student]'); pg.wait_for_timeout(1000)
        pg.goto(B + '#/reciter/112'); pg.wait_for_timeout(1500)
        t0 = time.time(); pg.click('#rm-mic')
        for _ in range(360):
            if 'on' in (pg.get_attribute('#rm-mic', 'class') or '') or 'pas pu' in pg.inner_text('#rm-status'): break
            pg.wait_for_timeout(500)
        load = time.time() - t0
        pg.wait_for_timeout(int(dur * 1000))
        pg.click('#rm-mic'); pg.wait_for_timeout(4000)
        ok = pg.locator('.rw.ok').count(); err = [pg.locator('.rw.err').nth(i).get_attribute('data-k') for i in range(pg.locator('.rw.err').count())]
        lst = [pg.locator('.rm-err').nth(i).inner_text().replace('\n', ' ') for i in range(pg.locator('.rm-err').count())]
        res.append(f'{name} | attendu : {expect} | statut : {pg.inner_text("#rm-status")} | mots validés {ok}/15 | erreurs : {lst or "aucune"} | chargement {load:.1f} s | tilawa.dev : {len(ext)} requête(s) | erreurs : {errs or "aucune"}')
        pg.screenshot(path=f'{D}/{name}.png', full_page=True)
        b.close()
print('\n'.join(res)); open('e2e-results.txt', 'w').write('\n'.join(res))
