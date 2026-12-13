# Test de bout en bout du mode « direct » avec le vrai serveur de diffusion Cloudflare (via la fonction sfu).
# Professeur + 12 élèves : le professeur est entendu par tous, il donne la parole à 5 (la 6e est refusée),
# les auditeurs entendent alors 6 voix, il en retire 2, un élève lève la main, un intervenant part brutalement.
import re, sys, time, json
from playwright.sync_api import sync_playwright
cfg = open('js/config.js').read()
URL = re.search(r"SUPABASE_URL: '([^']*)'", cfg).group(1); KEY = re.search(r"SUPABASE_ANON_KEY: '([^']*)'", cfg).group(1)
B = 'http://localhost:8765/scripts/qa/stage-harness.html'
ARGS = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required']
N = int(sys.argv[1]) if len(sys.argv) > 1 else 12
R, ok = {}, True
def check(name, cond, info=None):
    global ok
    R[name] = ('OK' if cond else 'ÉCHEC') + (f' · {info}' if info is not None else ''); ok &= bool(cond)
def until(fn, limit):
    t0 = time.time()
    while time.time() - t0 < limit:
        try:
            if fn(): return round(time.time() - t0, 1)
        except Exception: pass
        time.sleep(0.5)
    return None
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    ctx = br.new_context(permissions=['microphone']); room = 'r' + str(int(time.time()))
    q = f"&room={room}&url={URL}&key={KEY}"
    t = ctx.new_page(); t.on('console', lambda m: print('PROF', m.text[:200]) if m.type in ('error', 'warning') else None)
    t.goto(f"{B}?role=teacher&name=Prof{q}")
    ready = until(lambda: t.evaluate("window.__st && window.__ui?.peers?.length >= 0 && window.__st.stats().then(s=>s.publishing)") , 25)
    check('le professeur diffuse', ready is not None, ready)
    S = []
    for i in range(N):
        s = ctx.new_page(); s.goto(f"{B}?role=student&name=Eleve{i}{q}"); S.append(s); time.sleep(0.2)
    def pulled(pg): return pg.evaluate("window.__st.stats()")
    t1 = until(lambda: all(any(x['pid'] == 'teacher' and x['playing'] for x in pulled(s)['pulled']) for s in S), 60)
    check(f'les {N} élèves entendent le professeur', t1 is not None, f'{t1} s')
    a = [pulled(s)['inB'] for s in S]; time.sleep(3); b2 = [pulled(s)['inB'] for s in S]
    check('le son du professeur arrive en continu', all(y > x for x, y in zip(a, b2)), f'{sum(1 for x, y in zip(a, b2) if y > x)}/{N}')
    n = until(lambda: t.evaluate("window.__stage?.n") >= N, 30)
    check('le professeur voit toute la salle', n is not None, t.evaluate("window.__stage?.n"))
    ids = [x['id'] for x in t.evaluate("window.__stage.audience")]
    for sid in ids[:6]: t.evaluate(f"window.__st.give('{sid}')"); time.sleep(0.3)
    check('6e prise de parole refusée (5 au plus)', len(t.evaluate("window.__stage.speakers")) == 5)
    t2 = until(lambda: all(x['ready'] for x in t.evaluate("window.__stage.speakers")), 40)
    check('les 5 intervenants sont prêts', t2 is not None, f'{t2} s')
    listeners = [s for s in S if not s.evaluate("window.__stage?.speaking")]
    speakers = [s for s in S if s.evaluate("window.__stage?.speaking")]
    t3 = until(lambda: all(len([x for x in pulled(s)['pulled'] if x['playing']]) == 6 for s in listeners), 40)
    check('les auditeurs entendent 6 voix (prof + 5)', t3 is not None, f'{t3} s')
    t4 = until(lambda: all(len([x for x in pulled(s)['pulled'] if x['playing']]) == 5 for s in speakers), 40)
    check('chaque intervenant entend les 5 autres voix', t4 is not None, f'{t4} s')
    for sp in t.evaluate("window.__stage.speakers")[:2]: t.evaluate(f"window.__st.take('{sp['id']}')")
    t5 = until(lambda: all(len(pulled(s)['pulled']) == 4 for s in listeners), 30)
    check('après 2 retraits, les auditeurs entendent 4 voix', t5 is not None, f'{t5} s')
    listeners[0].evaluate("window.__st.raiseHand(true)")
    t6 = until(lambda: len(t.evaluate("window.__stage.hands")) == 1, 15)
    check('main levée vue par le professeur', t6 is not None, f'{t6} s')
    sp_ids = [x['id'] for x in t.evaluate("window.__stage.speakers")]
    victim = [s for s in S if s.evaluate("window.__stage?.speaking")][0]
    victim.evaluate("window.removeEventListener('pagehide', ()=>{})"); victim.close()
    t7 = until(lambda: len(t.evaluate("window.__stage.speakers")) == 2, 45)
    check('intervenant parti : place libérée', t7 is not None, f'{t7} s')
    br.close()
print(json.dumps(R, ensure_ascii=False, indent=1)); print('OK' if ok else 'ÉCHEC'); sys.exit(0 if ok else 1)
