# Tests d'attaque : un visiteur, un élève malveillant et un enseignant essaient d'accéder à ce qui ne leur appartient pas.
import os, re, sys, json, random, urllib.request
from datetime import datetime, timezone, timedelta
from playwright.sync_api import sync_playwright
URL = os.environ['SUPABASE_URL']; SR = os.environ['SUPABASE_SERVICE_ROLE_KEY']; B = 'http://localhost:8765/'
ANON = re.search(r"SUPABASE_ANON_KEY:\s*'([^']+)'", open('js/config.js').read()).group(1)
def req(m, p, b=None, tok=None, prefer=None):
    h = {'apikey': ANON if tok is not None else SR, 'Authorization': 'Bearer ' + (tok or (ANON if tok == '' else SR)), 'Content-Type': 'application/json'}
    if prefer: h['Prefer'] = prefer
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers=h)
    try:
        with urllib.request.urlopen(r, timeout=30) as x: t = x.read().decode(); return json.loads(t) if t else None
    except urllib.error.HTTPError as e: return {'_err': e.code, 'body': e.read().decode()[:200]}
denied = lambda r: isinstance(r, dict) and '_err' in r
empty = lambda r: r == [] or denied(r)
tag = str(random.randint(10**5, 10**6)); PW = 'Sec-' + tag + '-aB9!'; ids = {}; R = {}
XSS = '<img src=x onerror="window.__x=1">'
def check(n, c, info=''): R[n] = bool(c); print(('✅ ' if c else '❌ ') + n, '' if c else str(info)[:200], flush=True)
def login(k): return req('POST', '/auth/v1/token?grant_type=password', {'email': f'sec-{k}-{tag}@alkabirou.test', 'password': PW}, '')['access_token']
try:
    for k, role, name in (('t', 'teacher', 'Oustaz ' + XSS + tag), ('s1', 'student', 'Awa ' + XSS + tag), ('s2', 'student', 'Pirate ' + tag), ('a', 'student', 'Admin ' + tag)):
        u = req('POST', '/auth/v1/admin/users', {'email': f'sec-{k}-{tag}@alkabirou.test', 'password': PW, 'email_confirm': True, 'user_metadata': {'full_name': name, 'role': role, 'timezone': 'Europe/Paris'}}); ids[k] = u['id']
    req('PATCH', f"/rest/v1/profiles?id=eq.{ids['a']}", {'role': 'admin'})
    req('PATCH', f"/rest/v1/teachers?id=eq.{ids['t']}", {'verified': True, 'bio': 'Bio ' + XSS, 'city': 'Dakar', 'languages': ['Français'], 'teaches_adults': True})
    req('POST', '/rest/v1/teacher_private', {'id': ids['t'], 'payout_method': 'wave', 'payout_account': '+221770000000'})
    req('PATCH', f"/rest/v1/profiles?id=eq.{ids['t']}", {'phone': '+221771111111'})
    kid = req('GET', f"/rest/v1/children?parent_id=eq.{ids['s1']}&select=id")[0]['id']
    d = (datetime.now(timezone.utc) + timedelta(days=3)).replace(hour=18, minute=0, second=0, microsecond=0); st = d.isoformat()
    of = req('POST', '/rest/v1/offers', {'teacher_id': ids['t'], 'title': 'Sécurité (test)', 'level': 'lecture', 'audience': 'tous', 'gender': 'mixte', 'languages': ['Français'], 'free': True, 'price_hour': 0, 'duration_min': 30, 'visibility': 'private', 'slots': [{'weekday': (d.weekday() + 1) % 7, 'start_minute_utc': 18 * 60}], 'active': True}, prefer='return=representation')
    oid = of[0]['id'] if isinstance(of, list) else None
    bk = req('POST', '/rest/v1/bookings', {'offer_id': oid, 'teacher_id': ids['t'], 'child_id': kid, 'parent_id': ids['s1'], 'starts_at': st}, prefer='return=representation')
    bid = bk[0]['id'] if isinstance(bk, list) else None
    check('préparation : réservation de test créée', bid, bk)
    T, S1, S2 = login('t'), login('s1'), login('s2')
    # --- Visiteur sans compte
    check('visiteur : pas de numéro de paiement des enseignants', empty(req('GET', '/rest/v1/teacher_private?select=*', tok='')))
    check('visiteur : pas de téléphone dans les profils', denied(req('GET', '/rest/v1/profiles?select=phone', tok='')))
    check('visiteur : aucune réservation lisible', empty(req('GET', '/rest/v1/bookings?select=*', tok='')))
    check('visiteur : aucun élève lisible', empty(req('GET', '/rest/v1/children?select=*', tok='')))
    check('visiteur : liste des comptes refusée', denied(req('POST', '/rest/v1/rpc/admin_users', {}, tok='')))
    pub = req('GET', f"/rest/v1/teachers?id=eq.{ids['t']}&select=*", tok='')
    check('visiteur : la fiche publique de l\'enseignant ne contient aucune donnée de paiement', isinstance(pub, list) and pub and not any(k in pub[0] for k in ('payout_account', 'payout_method', 'id_document_path')), pub)
    # --- Un autre élève (malveillant)
    check('autre élève : ne voit pas la réservation d\'Awa', empty(req('GET', f'/rest/v1/bookings?id=eq.{bid}&select=*', tok=S2)))
    check('autre élève : ne voit pas le profil élève d\'Awa', empty(req('GET', f'/rest/v1/children?id=eq.{kid}&select=*', tok=S2)))
    r = req('PATCH', f'/rest/v1/bookings?id=eq.{bid}', {'status': 'cancelled'}, tok=S2, prefer='return=representation')
    check('autre élève : ne peut pas annuler le cours d\'Awa', empty(r), r)
    r = req('POST', '/rest/v1/bookings', {'offer_id': oid, 'teacher_id': ids['t'], 'child_id': kid, 'parent_id': ids['s1'], 'starts_at': (d + timedelta(days=7)).isoformat()}, tok=S2)
    check('autre élève : ne peut pas réserver au nom d\'Awa', denied(r), r)
    check('autre élève : ne lit pas le numéro de paiement de l\'enseignant', empty(req('GET', '/rest/v1/teacher_private?select=*', tok=S2)))
    check('autre élève : ne lit pas le téléphone de l\'enseignant', denied(req('GET', f"/rest/v1/profiles?id=eq.{ids['t']}&select=phone", tok=S2)))
    # --- L'élève sur sa propre réservation
    check('élève : ne peut pas marquer son cours « fait » (faux avis)', denied(req('PATCH', f'/rest/v1/bookings?id=eq.{bid}', {'status': 'done'}, tok=S1)))
    check('élève : ne peut pas se déclarer « payé »', denied(req('PATCH', f'/rest/v1/bookings?id=eq.{bid}', {'payment_status': 'paid'}, tok=S1)))
    check('élève : ne peut pas changer le prix', denied(req('PATCH', f'/rest/v1/bookings?id=eq.{bid}', {'price_eur': 0.01}, tok=S1)))
    check('élève : ne peut pas déplacer le cours', denied(req('PATCH', f'/rest/v1/bookings?id=eq.{bid}', {'starts_at': st.replace('T', 'T0') if False else (datetime.now(timezone.utc) + timedelta(days=5)).isoformat()}, tok=S1)))
    check('élève : ne peut pas écrire un avis sans cours terminé', denied(req('POST', '/rest/v1/reviews', {'teacher_id': ids['t'], 'child_id': kid, 'parent_id': ids['s1'], 'rating': 5, 'comment': 'faux'}, tok=S1)))
    check('élève : ne peut pas devenir administrateur', denied(req('PATCH', f"/rest/v1/profiles?id=eq.{ids['s1']}", {'role': 'admin'}, tok=S1)))
    check('élève : ne peut pas valider un enseignant', denied(req('PATCH', f"/rest/v1/teachers?id=eq.{ids['t']}", {'verified': False}, tok=S1)) or req('GET', f"/rest/v1/teachers?id=eq.{ids['t']}&select=verified")[0]['verified'])
    check('élève : ne peut pas modifier l\'état de son abonnement', denied(req('PATCH', f"/rest/v1/subscriptions?parent_id=eq.{ids['s1']}", {'status': 'active'}, tok=S1)))
    check('élève : fonctions d\'administration refusées', all(denied(req('POST', f'/rest/v1/rpc/{f}', b, tok=S1)) for f, b in (('admin_users', {}), ('admin_set_role', {'uid': ids['s2'], 'new_role': 'admin'}), ('admin_block', {'uid': ids['s2'], 'blocked': True}), ('owner_commission', {}))))
    check('élève : ne peut pas s\'inscrire comme propriétaire', denied(req('POST', '/rest/v1/app_owner', {'id': ids['s1']}, tok=S1)))
    # --- L'enseignant
    pv = req('GET', '/rest/v1/teacher_private?select=payout_account', tok=T)
    check('enseignant : lit son propre numéro de paiement', isinstance(pv, list) and len(pv) == 1 and pv[0]['payout_account'] == '+221770000000', pv)
    r = req('PATCH', f'/rest/v1/bookings?id=eq.{bid}', {'status': 'done'}, tok=T, prefer='return=representation')
    check('enseignant : peut marquer son cours « fait »', isinstance(r, list) and r and r[0]['status'] == 'done', r)
    check('enseignant : ne peut pas se valider lui-même', denied(req('PATCH', f"/rest/v1/teachers?id=eq.{ids['t']}", {'verified': True, 'verified_at': datetime.now(timezone.utc).isoformat()}, tok=T)))
    # --- Texte piégé : il s'affiche comme du texte, sans s'exécuter
    with sync_playwright() as p:
        br = p.chromium.launch(); bad = []
        for k, pages in (('s1', ['eleve', 'enseignants', 'compte']), ('t', ['enseignant', 'profil-enseignant', 'progression']), ('a', ['admin'])):
            pg = br.new_page(viewport={'width': 390, 'height': 844}); pg.on('dialog', lambda d: d.dismiss())
            pg.goto(B + '#/connexion'); pg.wait_for_selector('#em'); pg.fill('#em', f'sec-{k}-{tag}@alkabirou.test'); pg.fill('#pw', PW); pg.click('#f [type=submit]'); pg.wait_for_timeout(3000)
            for r_ in pages:
                pg.goto(B + '#/' + r_); pg.wait_for_timeout(2500)
                if pg.evaluate('window.__x === 1') or pg.locator('#app img[src="x"]').count(): bad.append(f'{k}:{r_}')
            if k == 'a': pg.screenshot(path='security_admin.png', full_page=True)
            if k == 't':
                res = pg.evaluate("""async () => { const { api } = await import('/js/store.js');
                  await api.updateMyTeacher({ city: 'Thiès', payout_method: 'orange_money', payout_account: '+221781234567' });
                  const t = await api.myTeacher(); return [t.city, t.payout_method, t.payout_account]; }""")
                check('enseignant : enregistre sa fiche et son moyen de paiement (table privée)', res == ['Thiès', 'orange_money', '+221781234567'], res)
            pg.close()
        check('texte piégé (nom, présentation) jamais exécuté, sur 7 pages', not bad, bad)
        br.close()
finally:
    for i in ids.values():
        req('DELETE', f'/rest/v1/reviews?or=(parent_id.eq.{i},teacher_id.eq.{i})'); req('DELETE', f'/rest/v1/bookings?or=(parent_id.eq.{i},teacher_id.eq.{i})'); req('DELETE', f'/rest/v1/offers?teacher_id=eq.{i}')
        req('DELETE', f'/auth/v1/admin/users/{i}')
    left = req('GET', '/auth/v1/admin/users?per_page=300')
    print('comptes de test restants :', sum(1 for u in left['users'] if u['email'].endswith('@alkabirou.test')))
print('RÉSULTAT', 'OK' if all(R.values()) else 'ÉCHEC'); sys.exit(0 if all(R.values()) else 1)
