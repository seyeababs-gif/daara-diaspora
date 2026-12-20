# Écoute animée : style « planche » (alluwa) et style « nuit », sur téléphone. Captures pendant la lecture.
from playwright.sync_api import sync_playwright
B = 'http://localhost:8765/'
ok = True
def check(n, c, d=''):
    global ok; ok = ok and bool(c); print(('✅ ' if c else '❌ ') + n, '' if c else d)
with sync_playwright() as p:
    br = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    for scheme in ['dark', 'light']:
        c = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, color_scheme=scheme); pg = c.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(B + '#/ecoute/1'); pg.wait_for_selector('.lx-w', timeout=40000); pg.wait_for_timeout(1500)
        check(f'[{scheme}] planche par défaut', pg.locator('.lx-board.alluwa').count() == 1)
        clip = pg.evaluate("getComputedStyle(document.querySelector('#lx-board')).clipPath")
        check(f'[{scheme}] forme de la planche (tête arrondie)', clip.startswith('path('), clip[:40])
        pg.click('#lx-play'); pg.wait_for_timeout(9000)
        pg.screenshot(path=f'listen_planche_{scheme}.png')
        h = pg.evaluate("document.querySelector('#lx-board').getBoundingClientRect().height")
        check(f'[{scheme}] planche longue (verset, traduction et mélodie)', h >= 600, h)
        inside = pg.evaluate("['#lx-stage','#lx-fr','.lx-pitch','#lx-segs'].every(q => document.querySelector('#lx-board').contains(document.querySelector(q)))")
        check(f'[{scheme}] graphique du ton sur la planche', inside)
        pg.evaluate("scrollTo(0, 120)"); pg.wait_for_timeout(500); pg.screenshot(path=f'listen_planche_bas_{scheme}.png'); pg.evaluate("scrollTo(0, 0)")
        try: pg.wait_for_selector('.lx-v.on .lx-w.past', timeout=25000)
        except Exception: pass
        info = pg.evaluate("(() => { const p = document.querySelector('.lx-v.on .lx-w.past .lx-a'); return p ? [getComputedStyle(p).color, getComputedStyle(p.closest('.lx-w')).opacity, document.querySelectorAll('.lx-v.on .lx-w.past').length] : null })()")
        print('   mots déjà récités :', info)
        check(f'[{scheme}] mots récités à l\'encre noire', info and info[0].replace(' ', '') == 'rgb(28,20,12)' and float(info[1]) > .9, info)
        r = pg.evaluate("(() => { const b = document.querySelector('#lx-play').getBoundingClientRect(); return b.bottom <= innerHeight - 70 })()")
        check(f'[{scheme}] bouton lecture visible au-dessus de la barre', r)
        pg.click('#lx-sty'); pg.wait_for_timeout(1500)
        check(f'[{scheme}] style nuit', pg.locator('.lx-board.alluwa').count() == 0 and pg.evaluate("getComputedStyle(document.querySelector('#lx-board')).clipPath") in ('none', ''))
        pg.screenshot(path=f'listen_nuit_{scheme}.png')
        pg.click('#lx-sty'); pg.wait_for_timeout(800)
        check(f'[{scheme}] retour à la planche', pg.locator('.lx-board.alluwa').count() == 1)
        pg.reload(); pg.wait_for_selector('.lx-w', timeout=40000)
        check(f'[{scheme}] choix mémorisé', pg.locator('.lx-board.alluwa').count() == 1)
        if scheme == 'dark':
            pg.click('#lx-clip'); pg.wait_for_timeout(1200)
            pg.get_by_role('button', name="Préparer l'extrait").click(); pg.wait_for_timeout(2500)
            if pg.locator('#lx-cover:not([hidden])').count(): pg.click('#lx-cover'); pg.wait_for_timeout(9000)
            check('extrait vidéo en cours', pg.evaluate("document.body.classList.contains('lx-clip')"))
            pg.screenshot(path='listen_extrait_planche.png')
            hb = pg.evaluate("(() => { const b = document.querySelector('#lx-board').getBoundingClientRect(), p = document.querySelector('.lx-pitch').getBoundingClientRect(); return [b.height, p.height] })()")
            check('extrait vidéo : planche et graphique bien dimensionnés', hb[0] > 300 and hb[1] > 60, hb)
        pg.goto(B + '#/ecoute/112'); pg.wait_for_selector('.lx-w', timeout=40000); pg.wait_for_timeout(1000)
        pg.click('#lx-play'); pg.wait_for_selector('.lx-final', timeout=90000); pg.wait_for_timeout(2500)
        pg.screenshot(path=f'listen_fin_{scheme}.png')
        col = pg.evaluate("getComputedStyle(document.querySelector('.lx-final p')).color")
        check(f'[{scheme}] fin de sourate lisible sur le bois', col.replace(' ', '') in ('rgb(90,66,40)',), col)
        check(f'[{scheme}] aucune erreur JavaScript', not errs, errs[:3])
        c.close()
    br.close()
print('RÉSULTAT', 'OK' if ok else 'ÉCHEC')
