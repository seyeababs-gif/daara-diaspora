# Fil « En direct », en vrai : un professeur validé donne un cours public en direct ; un visiteur (sans compte)
# ouvre le fil, entend la voix du professeur et voit le verset ; une élève rejoint la salle depuis le fil.
import os, sys, json, time, random, urllib.request
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright
URL = os.environ['SUPABASE_URL']; SR = os.environ['SUPABASE_SERVICE_ROLE_KEY']; B = 'http://localhost:8765/'
H = {'apikey': SR, 'Authorization': 'Bearer ' + SR, 'Content-Type': 'application/json'}
def req(m, p, b=None, prefer=None):
    h = {**H, **({'Prefer': prefer} if prefer else {})}
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers=h)
    try:
        with urllib.request.urlopen(r, timeout=30) as x: t = x.read().decode(); return json.loads(t) if t else None
    except urllib.error.HTTPError as e: raise RuntimeError(f'{m} {p} → {e.code} {e.read().decode()[:300]}')
tag = str(random.randint(10**5, 10**6)); PW = 'Feed-' + tag + '-aB9!'; users = {}; R, ok = {}, True
def check(n, c, info=''):
    global ok
    R[n] = 'OK' if c else f'ÉCHEC {info}'; ok = ok and bool(c); print(('✅ ' if c else '❌ ') + n, '' if c else info, flush=True)
def until(fn, t=20, step=0.5):
    end = time.time() + t
    while time.time() < end:
        try:
            v = fn()
            if v: return v
        except Exception: pass
        time.sleep(step)
    return None
try:
    for k, role, name in [('T', 'teacher', 'Oustaz Direct ' + tag), ('S', 'student', 'Fatou Test' + tag)]:
        u = req('POST', '/auth/v1/admin/users', {'email': f'feed-{k.lower()}-{tag}@alkabirou.test', 'password': PW, 'email_confirm': True, 'user_metadata': {'full_name': name, 'role': role, 'timezone': 'Europe/Paris'}})
        users[k] = {'id': u['id'], 'email': f'feed-{k.lower()}-{tag}@alkabirou.test'}
    req('PATCH', f"/rest/v1/teachers?id=eq.{users['T']['id']}", {'verified': True, 'verified_at': datetime.now(timezone.utc).isoformat(), 'city': 'Dakar', 'bio': 'Test du fil.', 'languages': ['Français']})
    now = datetime.now(timezone.utc); st = now.replace(minute=0 if now.minute < 30 else 30, second=0, microsecond=0)
    o = req('POST', '/rest/v1/offers', {'teacher_id': users['T']['id'], 'title': 'Direct de test', 'level': 'lecture', 'subject': 'coran', 'audience': 'tous', 'gender': 'mixte', 'languages': ['Français'],
        'free': True, 'price_hour': 0, 'duration_min': 60, 'visibility': 'public', 'capacity': 50, 'slots': [{'weekday': (st.weekday() + 1) % 7, 'start_minute_utc': st.hour * 60 + st.minute}], 'active': True}, prefer='return=representation')[0]
    child = req('GET', f"/rest/v1/children?parent_id=eq.{users['S']['id']}&select=id")[0]
    bk = req('POST', '/rest/v1/bookings', {'offer_id': o['id'], 'teacher_id': users['T']['id'], 'child_id': child['id'], 'parent_id': users['S']['id'], 'starts_at': st.isoformat()}, prefer='return=representation')[0]
    check('cours public en direct préparé (cours + 1 inscrite)', bk.get('room'), json.dumps(bk)[:200])
    with sync_playwright() as p:
        br = p.chromium.launch(args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'])
        def dev(label):
            c = br.new_context(viewport={'width': 390, 'height': 844}, permissions=['microphone']); pg = c.new_page()
            pg.on('pageerror', lambda e: print(f'[{label}] ERREUR', e)); return pg
        def login(pg, k):
            pg.goto(B + '#/connexion'); pg.wait_for_selector('#em', timeout=40000); pg.fill('#em', users[k]['email']); pg.fill('#pw', PW); pg.click('#f [type=submit]')
            pg.wait_for_function("!location.hash.includes('connexion')", timeout=20000); pg.wait_for_timeout(1200)
        T, V, S = dev('PROF'), dev('VISITEUR'), dev('ÉLÈVE')
        S.add_init_script("window.__h=[];addEventListener('hashchange',()=>window.__h.push(location.hash+' @'+Math.round(performance.now())))")
        login(T, 'T'); T.goto(B + '#/classe/' + bk['id'])
        live = until(lambda: T.evaluate("document.querySelector('#callst')?.className || ''").find('ok') >= 0 or 'direct' in T.locator('#stagebox').inner_text().lower(), 40)
        check('le professeur est en direct', live)
        T.wait_for_timeout(3000)
        # Le visiteur ouvre le fil
        V.goto(B + '#/direct')
        card = until(lambda: V.locator('.fd-card[data-i="0"]').count() > 0, 30)
        check('le direct apparaît dans le fil du visiteur', card, V.locator('#app').inner_text()[:200])
        V.mouse.click(195, 400)   # premier toucher : débloque le son
        hear = until(lambda: V.evaluate("(()=>{const s=window.__stageStats?.();return s&&s.pulled.some(p=>p.pid==='teacher'&&p.playing)})()"), 40)
        check('le visiteur entend la voix du professeur', hear, json.dumps(V.evaluate("window.__stageStats?.()")))
        verse = until(lambda: any('\u0600' <= ch <= '\u06ff' for ch in V.locator('.fd-card[data-i="0"] [data-verse]').inner_text()), 30)
        check('le visiteur voit le verset montré par le professeur', verse, V.locator('.fd-card[data-i="0"] [data-verse]').inner_text()[:80])
        V.screenshot(path='feed_visiteur.png')
        n_t = T.evaluate("document.querySelector('#stagebox .chip')?.textContent || ''")
        check('l\'aperçu ne compte pas dans la salle du professeur', not n_t.startswith('2'), n_t)
        # Rejoindre depuis le fil sans compte → inscription
        V.click('.fd-card[data-i="0"] .fd-join'); until(lambda: 'inscription' in V.url, 10)
        check('« Rejoindre » sans compte mène à l\'inscription', 'inscription' in V.url, V.url)
        # L'élève inscrite rejoint depuis le fil
        login(S, 'S'); S.goto(B + '#/direct'); until(lambda: S.locator('.fd-join').count() > 0, 30)
        S.mouse.click(195, 400); S.wait_for_timeout(500)
        S.locator('.fd-card[data-i="0"] .fd-join').first.click()
        j = until(lambda: '/classe/' in S.evaluate('location.hash'), 20)
        check('l\'élève rejoint la salle depuis le fil', j, S.url + ' ' + S.evaluate("JSON.stringify(window.__h)") + ' ' + S.evaluate("[...document.querySelectorAll('.toast')].map(t=>t.textContent).join(' | ')"))
        br.close()
finally:
    ids = ','.join(u['id'] for u in users.values())
    if ids:
        try: req('DELETE', f'/rest/v1/bookings?or=(parent_id.in.({ids}),teacher_id.in.({ids}))')
        except Exception as e: print('nettoyage', e)
    for u in users.values():
        try: req('DELETE', f"/auth/v1/admin/users/{u['id']}")
        except Exception as e: print('NETTOYAGE IMPOSSIBLE', e)
    print('comptes de test restants :', len(req('GET', '/rest/v1/profiles?select=id&id=in.(' + ids + ')') or []) if ids else 0)
print(json.dumps(R, ensure_ascii=False, indent=1)); sys.exit(0 if ok else 1)
