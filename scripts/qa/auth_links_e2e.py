# Liens d'e-mail (format des modèles Alkabirou : /?token_hash=…&type=…) et bouton Google.
import os, sys, json, random, urllib.request
from playwright.sync_api import sync_playwright
URL = os.environ['SUPABASE_URL']; SR = os.environ['SUPABASE_SERVICE_ROLE_KEY']; B = 'http://localhost:8765/'
H = {'apikey': SR, 'Authorization': 'Bearer ' + SR, 'Content-Type': 'application/json'}
def req(m, p, b=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers=H)
    with urllib.request.urlopen(r, timeout=30) as x: t = x.read().decode(); return json.loads(t) if t else None
tag = str(random.randint(10**5, 10**6)); R = {}; ids = []
def check(n, c, info=''): R[n] = bool(c); print(('✅ ' if c else '❌ ') + n, '' if c else info, flush=True)
try:
    with sync_playwright() as p:
        br = p.chromium.launch()
        # 1) Inscription : lien de confirmation
        em = f'lien-{tag}@alkabirou.test'
        g = req('POST', '/auth/v1/admin/generate_link', {'type': 'signup', 'email': em, 'password': 'Lien-' + tag + '-aB9!', 'data': {'full_name': 'Awa Lien', 'role': 'student', 'timezone': 'Europe/Paris'}})
        ids.append(g.get('id') or g.get('user', {}).get('id'))
        pg = br.new_context().new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(B + f"?token_hash={g['hashed_token']}&type=email"); pg.wait_for_timeout(5000)
        check('confirmation : connecté et sur son tableau de bord', pg.evaluate("location.hash") == '#/eleve', pg.evaluate("location.href"))
        check('confirmation : adresse nettoyée', 'token_hash' not in pg.url, pg.url)
        pg.screenshot(path='auth_1_confirmation.png')
        # 2) Mot de passe oublié
        g2 = req('POST', '/auth/v1/admin/generate_link', {'type': 'recovery', 'email': em})
        pg2 = br.new_context().new_page(); pg2.on('pageerror', lambda e: errs.append(str(e)))
        pg2.goto(B + f"?token_hash={g2['hashed_token']}&type=recovery"); pg2.wait_for_timeout(5000)
        check('mot de passe oublié : arrive sur « Compte »', pg2.evaluate("location.hash") == '#/compte', pg2.evaluate("location.href"))
        check('mot de passe oublié : formulaire « nouveau mot de passe »', 'nouveau mot de passe' in pg2.inner_text('body').lower())
        pg2.fill('#np', 'Nouveau-' + tag + '-Zz9!'); pg2.click('#pwf [type=submit]'); pg2.wait_for_timeout(2500)
        check('mot de passe oublié : changé', 'changé' in pg2.inner_text('body'))
        pg2.screenshot(path='auth_2_recovery.png')
        # 3) Lien déjà utilisé
        pg3 = br.new_context().new_page(); pg3.goto(B + f"?token_hash={g2['hashed_token']}&type=recovery"); pg3.wait_for_timeout(4000)
        check('lien déjà utilisé : message clair', 'expiré' in pg3.inner_text('body'))
        # 4) Bouton Google présent (connexion et inscription élève, pas enseignant)
        pg4 = br.new_context().new_page(); pg4.goto(B + '#/connexion'); pg4.wait_for_timeout(2500)
        gon = json.loads(urllib.request.urlopen(urllib.request.Request(URL + '/auth/v1/settings', headers={'apikey': SR})).read())['external'].get('google')
        print('Google activé dans Supabase :', gon)
        check('bouton Google présent seulement si Google est activé', pg4.locator('#google').count() == (1 if gon else 0))
        pg4.goto(B + '#/inscription/enseignant'); pg4.wait_for_timeout(1500)
        check('pas de bouton Google pour l\'inscription enseignant', pg4.locator('#google').count() == 0)
        pg4.goto(B + '#/connexion'); pg4.wait_for_timeout(1500); pg4.screenshot(path='auth_3_connexion.png')
        if gon:
            pg4.click('#google'); pg4.wait_for_timeout(5000)
            check('Google : ouvre la page de connexion Google', 'accounts.google.com' in pg4.url, pg4.url)
        check('aucune erreur JavaScript', not errs, errs)
        br.close()
finally:
    for i in ids:
        try: req('DELETE', f'/auth/v1/admin/users/{i}')
        except Exception as e: print('nettoyage', e)
    left = req('GET', '/auth/v1/admin/users?per_page=200')
    print('comptes de test restants :', sum(1 for u in left['users'] if u['email'].endswith('@alkabirou.test')))
print('RÉSULTAT', 'OK' if all(R.values()) else 'ÉCHEC'); sys.exit(0 if all(R.values()) else 1)
