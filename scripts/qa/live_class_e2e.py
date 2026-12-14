# Test du direct dans la VRAIE classe de l'application (démo), avec le vrai Supabase et le vrai serveur Cloudflare.
# Professeur (Chrome) + élèves (Chrome et WebKit, le moteur de Safari) : erreurs relevées, main levée, prise de parole.
import re, sys, time, json
from playwright.sync_api import sync_playwright
B = 'http://localhost:8765/'
ARGS = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required']
R, errs, ok = {}, [], True
import random
ROOM = 'qa-live-' + str(random.randint(10**6, 10**7))
def check(k, c, info=None):
    global ok
    R[k] = ('OK' if c else 'ÉCHEC') + (f' · {info}' if info is not None else ''); ok &= bool(c)
def until(fn, limit):
    t0 = time.time()
    while time.time() - t0 < limit:
        try:
            if fn(): return round(time.time() - t0, 1)
        except Exception: pass
        time.sleep(0.5)
    return None
def watch(pg, who):
    pg.on('pageerror', lambda e: errs.append(f'{who} pageerror: {e}'))
    pg.on('console', lambda m: errs.append(f'{who} console.{m.type}: {m.text[:300]} @ {m.location.get("url","")}:{m.location.get("lineNumber","")}') if m.type in ('error', 'warning') and 'favicon' not in m.text and '404' not in m.text else None)
def login(pg, role, name=None):
    pg.goto(B + '#/connexion'); pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(1200)
    pg.click(f'[data-demo={role}]'); pg.wait_for_timeout(1200)
    if name: pg.evaluate(f"(()=>{{const d=JSON.parse(localStorage.getItem('daara.demo.v4'));d.profiles.find(p=>p.id==='u-student').full_name='{name}';d.children.find(c=>c.id==='c-khadija').first_name='{name}';localStorage.setItem('daara.demo.v4',JSON.stringify(d));}})()")
    pg.evaluate("document.querySelectorAll('.overlay').forEach(o=>o.remove())")
def open_live(pg):
    # Salle à part pour le test : il ne se mélange pas aux vrais essais faits au même moment dans la classe de démonstration.
    pg.evaluate("(()=>{const d=JSON.parse(localStorage.getItem('daara.demo.v4'));d.bookings.filter(b=>b.offer_id==='o-t1-live').forEach(b=>b.room='" + ROOM + "');localStorage.setItem('daara.demo.v4',JSON.stringify(d));})()")
    bid = pg.evaluate("JSON.parse(localStorage.getItem('daara.demo.v4')).bookings.find(b=>b.offer_id==='o-t1-live').id")
    pg.goto(B + '#/classe/' + bid); pg.reload(); pg.wait_for_timeout(1500)
    pg.evaluate("document.querySelectorAll('.overlay').forEach(o=>o.remove())")
with sync_playwright() as p:
    cr = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    wk = p.webkit.launch()
    tctx = cr.new_context(viewport={'width': 390, 'height': 844}, permissions=['microphone'])
    t = tctx.new_page(); watch(t, 'PROF'); login(t, 'teacher'); open_live(t)
    check('mode direct actif chez le professeur', until(lambda: t.locator('#stagebox .stg').count() > 0, 20) is not None, t.locator('#stagebox').inner_text()[:80] if t.locator('#stagebox').count() else '?')
    S = []
    for i, (br, nm) in enumerate([(cr, 'Awa'), (wk, 'Binta'), (cr, 'Coumba'), (wk, 'Dior')]):
        c = br.new_context(viewport={'width': 390, 'height': 844}, **({'permissions': ['microphone']} if br is cr else {}))
        s = c.new_page(); watch(s, f'ÉLÈVE {nm} ({"WebKit" if br is wk else "Chrome"})'); login(s, 'student', nm); open_live(s); S.append((nm, s))
    for nm, s in S:
        r = until(lambda: 'Vous écoutez le professeur' in s.locator('#stagebox').inner_text(), 30)
        check(f'{nm} : connecté au direct', r is not None, s.locator('#stagebox').inner_text()[:90].replace('\n', ' ') if s.locator('#stagebox').count() else 'pas de panneau')
    n = until(lambda: t.evaluate("document.querySelector('#stagebox .chip')?.textContent || ''").startswith(str(len(S))), 30)
    check('le professeur voit les élèves', n is not None, t.evaluate("document.querySelector('#stagebox .chip')?.textContent"))
    # Deux élèves lèvent la main
    S[1][1].click('#mic'); S[3][1].click('#mic')
    h = until(lambda: 'Binta' in t.locator('#stagebox').inner_text() and 'Dior' in t.locator('#stagebox').inner_text() and 'Mains levées (2)' in t.locator('#stagebox').inner_text(), 20)
    check('mains levées visibles avec les noms', h is not None, t.locator('#stagebox').inner_text()[:200].replace('\n', ' | '))
    t.screenshot(path='stage_prof.png', full_page=True)
    # Le professeur donne la parole à Binta (WebKit)
    t.evaluate("[...document.querySelectorAll('#stagebox .stg-row')].find(r=>r.textContent.includes('Binta'))?.querySelector('[data-give]')?.click()")
    # La machine de test n'a pas de micro pour Safari : on vérifie que l'échec est expliqué des deux côtés.
    inv = until(lambda: S[1][1].locator('[data-accept]').count() > 0, 20)
    S[1][1].screenshot(path='float_binta_invite.png')
    check('Binta voit « Prendre la parole »', inv is not None)
    S[1][1].evaluate("document.querySelector('[data-accept]')?.click()")
    g = until(lambda: 'pas pu ouvrir son micro' in t.evaluate("[...document.querySelectorAll('.toast,#toast')].map(x=>x.textContent).join(' ')"), 30)
    check('micro impossible chez Binta (Safari) : le professeur est prévenu', g is not None)
    S[1][1].screenshot(path='stage_eleve.png', full_page=True)
    t.evaluate("[...document.querySelectorAll('#stagebox .stg-row')].find(r=>r.textContent.includes('Awa'))?.querySelector('[data-give]')?.click()")
    g2 = until(lambda: (S[0][1].evaluate("document.querySelector('[data-accept]')?.click()") or True) and 'Vous avez la parole' in S[0][1].locator('#stagebox').inner_text(), 30)
    check('Awa (Chrome) reçoit la parole', g2 is not None)
    # Et surtout : la salle l'entend vraiment (le professeur et Coumba reçoivent sa voix).
    hear = "(()=>{const s=window.__stageStats?.();return s?s.pulled.filter(p=>p.playing).map(p=>p.name).join(','):''})()"
    h1 = until(lambda: 'Awa' in t.evaluate(hear), 30)
    check('le professeur entend Awa', h1 is not None, t.evaluate(hear))
    h2 = until(lambda: 'Awa' in S[2][1].evaluate(hear), 30)
    check('Coumba entend Awa', h2 is not None, S[2][1].evaluate(hear))
    rd = until(lambda: 'connexion…' not in (t.evaluate("[...document.querySelectorAll('#stagebox .stg-row')].find(r=>r.textContent.includes('Awa'))?.textContent") or 'connexion…'), 20)
    check('Awa marquée prête chez le professeur', rd is not None)
    t.screenshot(path='float_prof.png'); S[0][1].screenshot(path='float_awa.png'); S[3][1].screenshot(path='float_dior.png')
    # La barre flottante permet d'agir sans défiler : retirer la parole depuis la barre.
    check('barre flottante visible chez le professeur', t.evaluate("(()=>{const f=document.querySelector('#stgfloat');if(!f||f.hidden)return false;const r=f.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&!!f.querySelector('[data-take]')})()"))
    # Le cas signalé : l'élève rend la parole, redemande la parole, la reçoit à nouveau → il doit être entendu. 3 tours.
    for tour in (2, 3, 4):
        if tour == 3: t.evaluate("document.querySelector('#stgfloat [data-take]')?.click()")     # retirée par le professeur
        else: S[0][1].evaluate("document.querySelector('#stgfloat [data-leave]')?.click()")      # rendue par l'élève
        off = until(lambda: 'Vous avez la parole' not in S[0][1].locator('#stagebox').inner_text() and 'Awa' not in t.evaluate(hear), 20)
        check(f'tour {tour} : Awa n\'a plus la parole', off is not None, t.evaluate(hear))
        time.sleep(2)
        S[0][1].click('#mic')                                                                       # elle lève la main
        hand = until(lambda: t.locator('#stgfloat [data-give]').count() > 0 and 'Awa' in t.locator('#stgfloat').inner_text(), 20)
        t.evaluate("[...document.querySelectorAll('#stgfloat .sf-row')].find(r=>r.textContent.includes('Awa'))?.querySelector('[data-give]')?.click()")
        sp = until(lambda: (S[0][1].evaluate("document.querySelector('[data-accept]')?.click()") or True) and 'Vous avez la parole' in S[0][1].locator('#stagebox').inner_text(), 30)
        h_t = until(lambda: 'Awa' in t.evaluate(hear), 30)
        h_d = until(lambda: 'Awa' in S[3][1].evaluate(hear), 30)
        check(f'tour {tour} : parole redonnée, le professeur et Dior (Safari) entendent Awa', hand is not None and sp is not None and h_t is not None and h_d is not None, f'main={hand} parole={sp} prof={t.evaluate(hear)} dior={S[3][1].evaluate(hear)}')
    for nm, s2 in [('PROF', t), ('Awa', S[0][1])]:
        print('--- journal fin', nm); print('\n'.join(s2.evaluate("window.__stageLog || []")[-40:])); print(json.dumps(s2.evaluate("window.__stageStats?.()")))
    # Le professeur rouvre le cours dans un second onglet : les élèves suivent le nouvel onglet, l'ancien se retire.
    t2 = tctx.new_page(); watch(t2, 'PROF-2'); t2.goto(B); t2.wait_for_timeout(1500); open_live(t2)
    sw = until(lambda: t2.evaluate("document.querySelector('#stagebox .chip')?.textContent || ''").startswith(str(len(S))), 40)
    check('second onglet du professeur : il retrouve les élèves', sw is not None, t2.evaluate("document.querySelector('#stagebox .chip')?.textContent"))
    S[2][1].click('#mic')
    h4 = until(lambda: 'Coumba' in t2.locator('#stagebox').inner_text() and 'Mains levées (' in t2.locator('#stagebox').inner_text(), 20)
    check('main levée reçue par le nouvel onglet', h4 is not None, t2.locator('#stagebox').inner_text()[:160].replace('\n', ' | '))
    time.sleep(8)
    br_errs = [e for e in errs if 'Importing a module script failed' not in e or 'main.js' not in e]
    check('aucune erreur dans les pages', not br_errs, len(br_errs))
    cr.close(); wk.close()
print(json.dumps(R, ensure_ascii=False, indent=1))
print('\n'.join(errs[:40]))
print('OK' if ok else 'ÉCHEC'); sys.exit(0 if ok else 1)
