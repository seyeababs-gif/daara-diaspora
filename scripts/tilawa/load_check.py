# Vérifie que le moteur Tilawa se charge dans Chromium et WebKit (Safari), sur le site local et en ligne.
import sys
from playwright.sync_api import sync_playwright
SITES = ['http://localhost:8765/', 'https://reliable-antiquewhite-lapwing-24.hostingersite.com/']
JS = """async () => { const t0 = performance.now(); const log = [];
  try { const m = await import('./vendor/tilawa/tilawa.js'); log.push('module ok');
    const tw = await m.createTilawa({ tier: 'lite', telemetry: false });
    log.push('moteur ok en ' + Math.round(performance.now() - t0) + ' ms'); await tw.dispose(); }
  catch (e) { log.push('ERREUR ' + (e && e.name) + ' : ' + (e && e.message) + (e && e.stage ? ' (étape ' + e.stage + ')' : '') + (e && e.cause ? ' | cause : ' + (e.cause.name || '') + ' ' + (e.cause.message || e.cause) : '')); }
  return log.join(' · '); }"""
with sync_playwright() as p:
    for name in ['chromium', 'webkit']:
        b = getattr(p, name).launch()
        for site in SITES:
            pg = b.new_page(); cons = []
            pg.on('console', lambda m: m.type in ('error', 'warning') and cons.append(m.text[:200]))
            pg.on('requestfailed', lambda r: cons.append('échec ' + r.url[:120] + ' ' + str(r.failure)))
            try:
                pg.goto(site, timeout=60000); pg.wait_for_timeout(1500)
                print(f'{name} | {site} | {pg.evaluate(JS)} | console : {cons[:6]}', flush=True)
            except Exception as e:
                print(f'{name} | {site} | ÉCHEC PAGE {e}', flush=True)
            pg.close()
        b.close()
