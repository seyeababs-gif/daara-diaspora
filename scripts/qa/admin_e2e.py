# Super-administrateur : voit tous les comptes, change un rôle, bloque / débloque, confirme un e-mail.
import os, sys, json, random, urllib.request
from playwright.sync_api import sync_playwright
URL = os.environ['SUPABASE_URL']; SR = os.environ['SUPABASE_SERVICE_ROLE_KEY']; B = 'http://localhost:8765/'
H = {'apikey': SR, 'Authorization': 'Bearer ' + SR, 'Content-Type': 'application/json'}
def req(m, p, b=None, h=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers={**H, **(h or {})})
    try:
        with urllib.request.urlopen(r, timeout=30) as x: t = x.read().decode(); return json.loads(t) if t else None
    except urllib.error.HTTPError as e: return {'_err': e.code, 'body': e.read().decode()[:300]}
tag = str(random.randint(10**5, 10**6)); PW = 'Adm-' + tag + '-aB9!'; ids = {}; R = {}
def check(n, c, info=''): R[n] = bool(c); print(('✅ ' if c else '❌ ') + n, '' if c else info, flush=True)
try:
    a = req('POST', '/auth/v1/admin/users', {'email': f'adm-{tag}@alkabirou.test', 'password': PW, 'email_confirm': True, 'user_metadata': {'full_name': 'Admin Test' + tag, 'role': 'student'}}); ids['A'] = a['id']
    s = req('POST', '/auth/v1/admin/users', {'email': f'usr-{tag}@alkabirou.test', 'password': PW, 'email_confirm': False, 'user_metadata': {'full_name': 'Eleve Test' + tag, 'role': 'student'}}); ids['S'] = s['id']
    req('PATCH', f"/rest/v1/profiles?id=eq.{ids['A']}", {'role': 'admin'})
    with sync_playwright() as p:
        br = p.chromium.launch(); pg = br.new_page(viewport={'width': 1280, 'height': 900}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(B + '#/connexion'); pg.wait_for_selector('#em'); pg.fill('#em', f'adm-{tag}@alkabirou.test'); pg.fill('#pw', PW); pg.click('#f [type=submit]')
        pg.wait_for_function("location.hash === '#/admin'", timeout=20000); pg.wait_for_selector('#usr-b tr', timeout=20000)
        # chiffres = base de données, et un clic montre les personnes concernées
        allu = req('GET', '/auth/v1/admin/users?per_page=1000')['users']
        nb = len(allu); prof = req('GET', '/rest/v1/profiles?select=id,role'); nst = sum(1 for x in prof if x['role'] == 'student')
        k = pg.locator('[data-kpi="users:all"] b').inner_text(); k2 = pg.locator('[data-kpi="users:student"] b').inner_text()
        check(f'indicateur « comptes » exact ({nb})', k == str(nb), k)
        check(f'indicateur « élèves » exact ({nst})', k2 == str(nst), k2)
        pg.click('[data-kpi="users:student"]'); pg.wait_for_timeout(500)
        rows = pg.locator('#usr-b tr').count()
        check('clic sur « élèves » : la liste montre exactement ces élèves', rows == nst, rows)
        tv = req('GET', '/rest/v1/teachers?select=id,verified,bio'); roles = {x['id']: x['role'] for x in prof}
        pend = sum(1 for t in tv if not t['verified'] and (roles.get(t['id']) == 'teacher' or (roles.get(t['id']) == 'admin' and t['bio'])))
        kc = pg.locator('[data-kpi="teachers"] span').inner_text()
        check(f'candidatures exactes ({pend})', (f'{pend} candidature' in kc), kc)
        pg.click('[data-kpi="courses:upcoming"]'); pg.wait_for_timeout(400)
        check('clic sur « cours » : la liste des cours s\'ouvre', pg.locator('#crs-f [data-cf=upcoming].on').count() == 1)
        pg.fill('#usr-q', 'Eleve Test' + tag); pg.click('#usr-f [data-uf=all]'); pg.wait_for_timeout(400)
        row = pg.locator('#usr-b tr').first
        check('voit le compte élève, avec son e-mail', f'usr-{tag}@alkabirou.test' in row.inner_text(), row.inner_text())
        check('voit « non confirmé »', 'non confirmé' in row.inner_text())
        pg.on('dialog', lambda d: d.accept())
        row.locator('[data-confirm]').click(); pg.wait_for_timeout(1500)
        u = req('GET', f"/auth/v1/admin/users/{ids['S']}"); check('confirme l\'e-mail', bool(u.get('email_confirmed_at')))
        row.locator('[data-role]').select_option('teacher'); pg.wait_for_timeout(600)
        pg.locator('.overlay button', has_text='Changer le rôle').click(); pg.wait_for_timeout(1500)
        pr = req('GET', f"/rest/v1/profiles?id=eq.{ids['S']}&select=role"); t = req('GET', f"/rest/v1/teachers?id=eq.{ids['S']}&select=id")
        check('change le rôle en enseignant (et crée sa fiche)', pr and pr[0]['role'] == 'teacher' and len(t) == 1, (pr, t))
        row.locator('[data-block]').click(); pg.wait_for_timeout(600); pg.locator('.overlay button', has_text='Bloquer').click(); pg.wait_for_timeout(1500)
        tok = req('POST', '/auth/v1/token?grant_type=password', {'email': f'usr-{tag}@alkabirou.test', 'password': PW})
        check('le compte bloqué ne peut plus se connecter', '_err' in tok, tok)
        pg.screenshot(path='admin_users.png', full_page=True)
        row.locator('[data-block]').click(); pg.wait_for_timeout(1500)
        tok = req('POST', '/auth/v1/token?grant_type=password', {'email': f'usr-{tag}@alkabirou.test', 'password': PW})
        check('débloqué : il peut se reconnecter', tok and 'access_token' in tok, tok)
        pg.fill('#usr-q', 'Admin Test' + tag)
        pg.wait_for_timeout(300); check('son propre compte n\'a ni rôle modifiable ni bouton Bloquer', pg.locator('#usr-b [data-role], #usr-b [data-block]').count() == 0)
        # un élève ne peut pas appeler ces fonctions
        check('aucune erreur JavaScript', not errs, errs)
        br.close()
    # sécurité : un non-admin est refusé
    import re
    anon = re.search(r"SUPABASE_ANON_KEY:\s*'([^']+)'", open('js/config.js').read()).group(1)
    st = req('POST', '/auth/v1/token?grant_type=password', {'email': f'usr-{tag}@alkabirou.test', 'password': PW}, {'apikey': anon, 'Authorization': 'Bearer ' + anon})
    r = req('POST', '/rest/v1/rpc/admin_users', {}, {'apikey': anon, 'Authorization': 'Bearer ' + st['access_token']})
    check('un compte non administrateur est refusé', isinstance(r, dict) and '_err' in r, r)
finally:
    for k, i in ids.items():
        req('DELETE', f'/rest/v1/teachers?id=eq.{i}'); req('DELETE', f'/auth/v1/admin/users/{i}')
    left = req('GET', '/auth/v1/admin/users?per_page=300')
    print('comptes de test restants :', sum(1 for u in left['users'] if u['email'].endswith('@alkabirou.test')))
print('RÉSULTAT', 'OK' if all(R.values()) else 'ÉCHEC'); sys.exit(0 if all(R.values()) else 1)
