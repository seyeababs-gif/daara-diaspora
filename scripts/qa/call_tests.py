# Tests automatiques des appels de classe (module js/lib/call.js), dans Chrome avec micro et caméra simulés.
# Lancement : python3 -m http.server 8765 &  puis  python3 scripts/qa/call_tests.py
# Échec (code 1) si une classe de 8 ne se connecte pas, si le son ne passe pas, ou si la reprise après panne échoue.
import time, sys, json
from playwright.sync_api import sync_playwright
B = 'http://localhost:8765/scripts/qa/call-harness.html'
ARGS = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required']
CHROME = '/usr/bin/google-chrome'
def states(pages): return [[x['state'] for x in pg.evaluate("window.__ui?.peers||[]")] for pg in pages]
def wait_all(pages, n, limit):
    t0 = time.time()
    while time.time() - t0 < limit:
        if all(len(s) == n and all(x == 'ok' for x in s) for s in states(pages)): return round(time.time() - t0, 1)
        time.sleep(0.5)
    return None
def browser(p): return p.chromium.launch(executable_path=CHROME, args=ARGS)
def opn(ctx, i, room, q=''):
    pg = ctx.new_page(); pg.goto(f"{B}?name=P{i}&room={room}{q}"); return pg
results, ok = {}, True
with sync_playwright() as p:
    # 1. Classe de 8, réseau normal : tout le monde connecté vite, le son de chacun arrive à chacun.
    br = browser(p); ctx = br.new_context(permissions=['microphone']); r = 'a' + str(time.time())
    pages = [opn(ctx, i, r) for i in range(8)]
    t = wait_all(pages, 7, 30); time.sleep(3)
    s1 = [pg.evaluate("window.__call.stats()") for pg in pages]; time.sleep(2)
    s2 = [pg.evaluate("window.__call.stats()") for pg in pages]
    flow = sum(1 for a, b in zip(s1, s2) for x, y in zip(sorted(a, key=lambda z: z['id']), sorted(b, key=lambda z: z['id'])) if y['inB'] > x['inB'])
    results['classe de 8'] = {'connectés en (s)': t, 'flux audio': f'{flow}/56'}; ok &= bool(t and t < 15 and flow == 56); br.close()
    # 2. Un quart des messages perdus et mélangés : tout le monde finit connecté.
    br = browser(p); ctx = br.new_context(permissions=['microphone']); r = 'b' + str(time.time())
    pages = [opn(ctx, i, r, '&loss=0.25&jitter=500') for i in range(6)]
    t = wait_all(pages, 5, 60); results['25 % de messages perdus'] = {'connectés en (s)': t}; ok &= bool(t); br.close()
    # 3. Panne du canal pendant qu'un nouveau arrive, puis départ et rechargement.
    br = browser(p); ctx = br.new_context(permissions=['microphone']); r = 'c' + str(time.time())
    pages = [opn(ctx, i, r) for i in range(4)]; wait_all(pages, 3, 20)
    pages[0].evaluate("window.__deaf(10000)"); pages.append(opn(ctx, 9, r))
    t = wait_all(pages, 4, 40); results['panne de 10 s'] = {'reconnectés en (s)': t}; ok &= bool(t)
    pages[4].close(); pages = pages[:4]; pages[3].reload()
    t = wait_all(pages, 3, 30); results['départ + rechargement'] = {'reconnectés en (s)': t}; ok &= bool(t); br.close()
print(json.dumps(results, ensure_ascii=False, indent=1))
print('OK' if ok else 'ÉCHEC'); sys.exit(0 if ok else 1)
