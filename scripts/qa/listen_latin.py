# Écoute animée, écriture « latin seul » : Al-Ma'un, on lance la lecture et on capture (téléphone).
import sys
from playwright.sync_api import sync_playwright
B = 'http://localhost:8765/'; ok = True
with sync_playwright() as p:
    br = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    pg = br.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(B); pg.evaluate("localStorage.setItem('daara.listen.scr', 'lat')")
    pg.goto(B + '#/ecoute/107/1-7'); pg.wait_for_selector('#lx-cur .lx-w', timeout=30000); pg.wait_for_timeout(4000)
    pg.screenshot(path='latin_0.png')
    pg.click('#lx-play'); pg.wait_for_timeout(9000); pg.screenshot(path='latin_1.png')
    pg.wait_for_timeout(7000); pg.screenshot(path='latin_2.png')
    lat = pg.evaluate("[...document.querySelectorAll('#lx-cur .lx-w')].map(w => w.textContent.trim()).slice(0, 6)")
    cur = pg.evaluate("document.querySelector('#lx-cur .lx-w.cur')?.textContent.trim() || ''")
    arab = pg.evaluate("!!document.querySelector('#lx-cur .ar.lx-a')")
    print('mots :', lat, '| mot en cours :', cur, '| arabe visible :', arab, '| erreurs :', errs)
    pg.click('#lx-trq'); pg.wait_for_timeout(800); pg.screenshot(path='latin_3_arabe_plus_latin.png')
    print('après Aa :', pg.evaluate("document.querySelector('#lx-scr').value"))
    ok = bool(lat) and not arab and all(not any('\u0600' <= c <= '\u06ff' for c in w) for w in lat) and not errs
    br.close()
print('RÉSULTAT', 'OK' if ok else 'ÉCHEC'); sys.exit(0 if ok else 1)
