# Ouvre « Réciter » comme un iPhone (WebKit) et comme Chrome, touche le micro et lit le message obtenu.
from playwright.sync_api import sync_playwright
B = 'http://localhost:8765/'
with sync_playwright() as p:
    for name, dev in [('webkit', 'iPhone 13'), ('webkit', 'iPhone 15 Pro'), ('chromium', 'Pixel 7')]:
        b = getattr(p, name).launch()
        ctx = b.new_context(**p.devices[dev]); ctx.route('https://tilawa.dev/**', lambda r: r.abort()); pg = ctx.new_page(); cons = []
        pg.on('console', lambda m: m.type == 'error' and cons.append(m.text[:300]))
        pg.goto(B + '#/connexion'); pg.wait_for_timeout(1000)
        pg.click('.role-pick >> [data-demo=student]'); pg.wait_for_timeout(1000)
        pg.goto(B + '#/reciter/112'); pg.wait_for_timeout(1500)
        pg.click('#rm-mic')
        try: pg.wait_for_function("!document.querySelector('#rm-mic').disabled && !/Préparation|téléchargement/.test(document.querySelector('#rm-status').textContent)", timeout=120000)
        except Exception as e: pass
        print(f'{dev} ({name}) | message : {pg.inner_text("#rm-status")} | console : {cons[:4]}', flush=True)
        b.close()
