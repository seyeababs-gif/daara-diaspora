# Défi mémorisation, de bout en bout : un verset de départ (Al-Ikhlas 1) est lu et affiché, puis une « voix »
# récite la suite dans le micro simulé. Cas 1 : suite exacte (versets 2 à 4) → bon score, aucune erreur.
# Cas 2 : le verset 3 est oublié → score plus bas et erreur signalée.
import json, subprocess, sys, urllib.request, os
from playwright.sync_api import sync_playwright
B = 'http://localhost:8765/'; R = {}
def check(n, c, info=''): R[n] = bool(c); print(('✅ ' if c else '❌ ') + n, '' if c else str(info)[:300], flush=True)
def mp3(a):
    f = f'/tmp/112{a:03d}.mp3'
    if not os.path.exists(f): urllib.request.urlretrieve(f'https://everyayah.com/data/Alafasy_128kbps/112{a:03d}.mp3', f)
    return f
def wav2(name, verses):   # plus simple : 7 s de silence puis les versets
    out = f'/tmp/defi_{name}.wav'; lst = f'/tmp/defi_{name}.txt'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono', '-t', '7', '/tmp/sil.wav'], check=True)
    parts = ['/tmp/sil.wav'] + (['/tmp/sil.wav', '/tmp/sil.wav', '/tmp/sil.wav', '/tmp/sil.wav'] if not verses else [])
    for a in verses:
        w = f'/tmp/v112_{a}.wav'; subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', mp3(a), '-ar', '16000', '-ac', '1', w], check=True); parts.append(w)
    open(lst, 'w').write(''.join(f"file '{p}'\n" for p in parts))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', out], check=True)
    return out
CASES = [('exacte', [2, 3, 4], True), ('verset 3 oublié', [2, 4], False), ('muet', [], 'mute'), ('mauvais verset', [4], 'wrong')]
DUEL_LINK = None
with sync_playwright() as p:
    for name, verses, clean in CASES:
        f = wav2(name.replace(' ', '_'), verses)
        br = p.chromium.launch(args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', f'--use-file-for-fake-audio-capture={f}%noloop', '--autoplay-policy=no-user-gesture-required'])
        pg = br.new_context(viewport={'width': 390, 'height': 844}, permissions=['microphone']).new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(B + '#/connexion'); pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(800); pg.click('[data-demo=student]'); pg.wait_for_timeout(1000)
        pg.evaluate("""() => { localStorage.setItem('daara.recite.tier', 'lite');
          localStorage.setItem('alk.recite.test', JSON.stringify({ auto: true, tune: { tier: 'lite', autoFix: true }, defi: { s: 112, a: 1, set: { scope: 'one', one: 112, n: __N__, rounds: 1 } } })); }""".replace('__N__', '1' if clean in ('mute', 'wrong') else '3'))
        pg.goto(B + '#/reciter/defi'); pg.wait_for_selector('#g-go', timeout=20000)
        pg.wait_for_function("/Prêt/.test(document.querySelector('#rm-status')?.textContent || '') || !!window.__defi", timeout=240000); pg.wait_for_timeout(1500)
        pg.click('#g-go')
        pg.wait_for_selector('.rm-gq', timeout=30000)
        q = pg.inner_text('.rm-gq')
        check(f'[{name}] verset de départ affiché (Al-Ikhlas 1)', 'Al-Ikhlas' in q and 'verset 1' in q, q)
        pg.screenshot(path=f'defi_{name[:6]}_1.png', full_page=True)
        try: pg.wait_for_selector('.rm-gsum', timeout=60000)
        except Exception:
            pg.click('#rm-mic'); pg.wait_for_selector('.rm-gsum', timeout=20000)
        pg.wait_for_timeout(1600); sm = pg.inner_text('.rm-gsum'); score = int(pg.inner_text('.rm-gscore b'))
        pg.screenshot(path=f'defi_{name[:6]}_2.png', full_page=True)
        print(f'  [{name}] score {score} · ', sm.replace('\n', ' | ')[:200])
        fx = pg.evaluate("(window.__recite && window.__recite.fixes) || []")
        print(f'  [{name}] corrections du récitateur :', fx)
        if clean == 'mute': check('[élève bloqué dès le premier mot] le récitateur souffle et la manche se termine', len(fx) >= 1 and score < 50, (fx, score))
        elif clean == 'wrong': check('[mauvais verset récité] le récitateur corrige', len(fx) >= 1, fx)
        elif clean: check(f'[{name}] bon score (≥ 80)', score >= 80, sm)
        else: check(f'[{name}] score plus bas (< 80)', score < 80, score)
        if clean is True:
            pg.click('#g-duel'); pg.wait_for_selector('.overlay a[href*="wa.me"]', timeout=10000)
            href = pg.get_attribute('.overlay a[href*="wa.me"]', 'href')
            import urllib.parse
            msg = urllib.parse.unquote(href.split('text=')[1]); link = msg.split('\n')[-1]
            check('« Défier un ami » : lien WhatsApp avec le défi', '#/reciter/defi/' in link and 'te défie' in msg, msg)
            pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
            pg.evaluate("document.querySelectorAll('.overlay').forEach(o => o.remove())")
            with pg.expect_download(timeout=15000) as dl: pg.click('#g-img')
            d = dl.value; d.save_as('defi_image.png')
            from PIL import Image
            im = Image.open('defi_image.png'); check('image pour TikTok : 1080×1920', im.size == (1080, 1920), im.size)
            DUEL_LINK = link.replace(link.split('#')[0], B)
        check(f'[{name}] aucune erreur JavaScript', not errs, errs)
        br.close()
    # --- un ami SANS compte ouvre le lien et relève le défi (mêmes versets), avec la récitation exacte
    f = wav2('exacte', [2, 3, 4])
    br = p.chromium.launch(args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', f'--use-file-for-fake-audio-capture={f}%noloop', '--autoplay-policy=no-user-gesture-required'])
    pg = br.new_context(viewport={'width': 390, 'height': 844}, permissions=['microphone']).new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(B); pg.evaluate("() => { localStorage.clear(); localStorage.setItem('daara.recite.tier', 'lite'); localStorage.setItem('alk.recite.test', JSON.stringify({ auto: true, tune: { tier: 'lite', autoFix: true } })); }")
    pg.goto(DUEL_LINK); pg.wait_for_selector('.rm-duel', timeout=20000)
    dt = pg.inner_text('.rm-duel')
    check('ami sans compte : il voit « … vous défie » et le score à battre', 'vous défie' in dt and '100/100' in dt, dt)
    pg.wait_for_function("/Prêt/.test(document.querySelector('#rm-status')?.textContent || '') || true", timeout=5000); pg.wait_for_timeout(8000)
    pg.click('#g-go'); pg.wait_for_selector('.rm-gq', timeout=30000)
    check('ami : mêmes versets (Al-Ikhlas 1)', 'Al-Ikhlas' in pg.inner_text('.rm-gq') and 'verset 1' in pg.inner_text('.rm-gq'))
    try: pg.wait_for_selector('.rm-gsum', timeout=60000)
    except Exception: pg.click('#rm-mic'); pg.wait_for_selector('.rm-gsum', timeout=20000)
    sm = pg.inner_text('.rm-gsum'); pg.screenshot(path='defi_duel.png', full_page=True)
    check('ami : les deux scores côte à côte', pg.locator('.rm-vs').count() == 1 and ('Égalité' in sm or 'gagne' in sm), sm[:200])
    check('ami : aucune erreur JavaScript', not errs, errs)
    br.close()
print('RÉSULTAT', 'OK' if all(R.values()) else 'ÉCHEC'); sys.exit(0 if all(R.values()) else 1)
