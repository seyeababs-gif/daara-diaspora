# Vraie classe de l'application en mode direct (démo « Cercle de récitation en direct ») avec le vrai serveur :
# un professeur et deux élèves ; relève toutes les erreurs, la main levée et la prise de parole.
import re, sys, time, json
from playwright.sync_api import sync_playwright
B = 'http://localhost:8765/'
ARGS = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required']
errs = []
def watch(pg, who):
    pg.on('pageerror', lambda e: errs.append(f'{who} pageerror: {e}'))
    pg.on('console', lambda m: errs.append(f'{who} console.{m.type}: {m.text[:300]}') if m.type in ('error', 'warning') else None)
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, permissions=['microphone'])
    S = []
    s = ctx.new_page(); watch(s, 'ÉLÈVE1')
    s.goto(B + '#/connexion'); s.evaluate("localStorage.clear()"); s.reload(); s.wait_for_timeout(1500); s.click('[data-demo=student]'); s.wait_for_timeout(1500)
    bid = s.evaluate("JSON.parse(localStorage.getItem('daara.demo.v4')).bookings.find(b=>b.offer_id==='o-t1-live').id")
    room = s.evaluate("JSON.parse(localStorage.getItem('daara.demo.v4')).bookings.find(b=>b.offer_id==='o-t1-live').room")
    s.goto(B + '#/classe/' + bid); s.wait_for_timeout(2500); S.append(s)
    s2 = ctx.new_page(); watch(s2, 'ÉLÈVE2'); s2.goto(B + '#/classe/' + bid); s2.wait_for_timeout(2500); S.append(s2)
    t = ctx.new_page(); watch(t, 'PROF')
    t.goto(B + '#/'); t.evaluate("localStorage.setItem('daara.demo.session','u-t1')"); t.goto(B + '#/classe/' + room); t.reload(); t.wait_for_timeout(8000)
    for pg in [t] + S: pg.evaluate("document.querySelectorAll('.overlay').forEach(o=>o.remove())")
    info = lambda pg: pg.evaluate("(()=>({stage: document.body.querySelector('#app')?.classList.contains('is-stage') || !!document.querySelector('.is-stage'), box: document.querySelector('#stagebox')?.innerText?.slice(0,300), mic: document.querySelector('#mic')?.innerText, toast: document.querySelector('#toast')?.innerText}))()")
    print('PROF', json.dumps(info(t), ensure_ascii=False))
    for i, pg in enumerate(S): print('ÉLÈVE', i + 1, json.dumps(info(pg), ensure_ascii=False))
    S[0].click('#mic'); time.sleep(3)
    print('après main levée, PROF :', json.dumps(info(t), ensure_ascii=False))
    g = t.locator('[data-give]').first
    if g.count(): g.click(); time.sleep(6); print('après « Donner la parole », ÉLÈVE 1 :', json.dumps(info(S[0]), ensure_ascii=False))
    br.close()
print('\n'.join(dict.fromkeys(errs)) or 'aucune erreur')
