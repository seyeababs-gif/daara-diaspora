# Propriétaire protégé ; administrateurs avec espaces enseignant et élève ; commission réservée au propriétaire.
import os, re, sys, json, random, urllib.request
from playwright.sync_api import sync_playwright
URL = os.environ['SUPABASE_URL']; SR = os.environ['SUPABASE_SERVICE_ROLE_KEY']; B = 'http://localhost:8765/'
ANON = re.search(r"SUPABASE_ANON_KEY:\s*'([^']+)'", open('js/config.js').read()).group(1)
def req(m, p, b=None, tok=None):
    k = tok or SR; h = {'apikey': ANON if tok else SR, 'Authorization': 'Bearer ' + k, 'Content-Type': 'application/json'}
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers=h)
    try:
        with urllib.request.urlopen(r, timeout=30) as x: t = x.read().decode(); return json.loads(t) if t else None
    except urllib.error.HTTPError as e: return {'_err': e.code, 'body': e.read().decode()[:200]}
tag = str(random.randint(10**5, 10**6)); PW = 'Own-' + tag + '-aB9!'; ids = {}; R = {}
def check(n, c, info=''): R[n] = bool(c); print(('✅ ' if c else '❌ ') + n, '' if c else info, flush=True)
def login(k): return req('POST', '/auth/v1/token?grant_type=password', {'email': f'{k}-{tag}@alkabirou.test', 'password': PW}, ANON)['access_token']
OWNER = req('GET', '/rest/v1/app_owner?select=id')[0]['id']
try:
    for k in ('a1', 'a2'):
        u = req('POST', '/auth/v1/admin/users', {'email': f'{k}-{tag}@alkabirou.test', 'password': PW, 'email_confirm': True, 'user_metadata': {'full_name': f'Admin {k} {tag}', 'role': 'student'}}); ids[k] = u['id']
    req('PATCH', f"/rest/v1/profiles?id=eq.{ids['a1']}", {'role': 'admin'})
    t1 = login('a1')
    r = req('POST', '/rest/v1/rpc/admin_set_role', {'uid': ids['a2'], 'new_role': 'admin'}, t1)
    check('un administrateur peut nommer un autre administrateur', r is None or '_err' not in r, r)
    sp = req('GET', f"/rest/v1/teachers?id=eq.{ids['a2']}&select=id"), req('GET', f"/rest/v1/children?parent_id=eq.{ids['a2']}&is_adult=eq.true&select=id")
    check('le nouvel administrateur a un espace enseignant et un espace élève', len(sp[0]) == 1 and len(sp[1]) == 1, sp)
    r = req('POST', '/rest/v1/rpc/admin_set_role', {'uid': OWNER, 'new_role': 'student'}, t1)
    check('un administrateur ne peut PAS changer le rôle du propriétaire', isinstance(r, dict) and '_err' in r, r)
    r = req('POST', '/rest/v1/rpc/admin_block', {'uid': OWNER, 'blocked': True}, t1)
    check('un administrateur ne peut PAS bloquer le propriétaire', isinstance(r, dict) and '_err' in r, r)
    r = req('PATCH', f'/rest/v1/profiles?id=eq.{OWNER}', {'role': 'student'}, t1)
    check('ni en modifiant directement son profil', isinstance(r, dict) and '_err' in r, r)
    o = req('GET', f'/rest/v1/profiles?id=eq.{OWNER}&select=role')
    check('le propriétaire est toujours administrateur', o and o[0]['role'] == 'admin', o)
    r = req('POST', '/rest/v1/rpc/is_owner', {'uid': OWNER}, t1)
    check('un administrateur ne peut pas savoir qui est propriétaire', r is False, r)
    r = req('POST', '/rest/v1/rpc/admin_set_role', {'uid': OWNER, 'new_role': 'teacher'}, t1)
    check('refus neutre (« Action impossible sur ce compte »)', isinstance(r, dict) and 'Action impossible' in r.get('body', ''), r)
    r = req('POST', '/rest/v1/rpc/owner_commission', {}, t1)
    check('la commission est refusée à un administrateur', isinstance(r, dict) and '_err' in r, r)
    with sync_playwright() as p:
        br = p.chromium.launch(); pg = br.new_page(viewport={'width': 390, 'height': 844}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(B + '#/connexion'); pg.wait_for_selector('#em'); pg.fill('#em', f'a2-{tag}@alkabirou.test'); pg.fill('#pw', PW); pg.click('#f [type=submit]')
        pg.wait_for_function("location.hash === '#/admin'", timeout=20000); pg.wait_for_selector('.space-bar', timeout=15000); pg.wait_for_timeout(1500)
        check('barre d\'espaces visible', pg.locator('.space-bar [data-space]').count() == 3)
        body = pg.inner_text('#app')
        check('pas de commission affichée', 'commission' not in body.lower(), body[:300])
        pg.fill('#usr-q', ''); pg.wait_for_timeout(300)
        check('aucune mention « propriétaire » (discrétion)', 'propriétaire' not in pg.inner_text('body').lower())
        pg.screenshot(path='owner_admin.png', full_page=True)
        pg.click('.space-bar [data-space=teacher]'); pg.wait_for_function("location.hash === '#/enseignant'", timeout=15000); pg.wait_for_timeout(2500)
        try: pg.wait_for_function("!document.querySelector('#app .spinner, #app .ak-load')", timeout=20000)
        except Exception: pass
        check('espace enseignant ouvert', pg.locator('#app .spinner').count() == 0 and len(pg.inner_text('#app')) > 50, pg.inner_text('#app')[:200])
        pg.screenshot(path='owner_teacher.png', full_page=True)
        pg.goto(B + '#/profil-enseignant'); pg.wait_for_timeout(2500)
        check('« Mes cours » (profil enseignant) accessible', pg.evaluate("location.hash") == '#/profil-enseignant')
        pg.click('.space-bar [data-space=student]'); pg.wait_for_function("location.hash === '#/eleve'", timeout=15000); pg.wait_for_timeout(2500)
        check('espace élève ouvert', len(pg.inner_text('#app')) > 50)
        pg.screenshot(path='owner_student.png', full_page=True)
        pg.goto(B + '#/admin')
        try: pg.wait_for_selector('#usr-b', timeout=15000)
        except Exception: pass
        print('après retour :', pg.evaluate("location.hash"), pg.inner_text('#app')[:150].replace('\n', ' '))
        check('retour à l\'administration possible depuis l\'espace élève', pg.evaluate("location.hash") == '#/admin' and pg.locator('#usr-b').count() == 1)
        check('aucune erreur JavaScript', not errs, errs)
        br.close()
finally:
    for i in ids.values():
        for t in ('bookings?parent_id', 'children?parent_id', 'subscriptions?parent_id', 'teachers?id'): req('DELETE', f'/rest/v1/{t}=eq.{i}')
        req('DELETE', f'/auth/v1/admin/users/{i}')
    left = req('GET', '/auth/v1/admin/users?per_page=300')
    print('comptes de test restants :', sum(1 for u in left['users'] if u['email'].endswith('@alkabirou.test')))
print('RÉSULTAT', 'OK' if all(R.values()) else 'ÉCHEC'); sys.exit(0 if all(R.values()) else 1)
