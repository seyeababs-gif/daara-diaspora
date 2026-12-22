# Tour de l'application réelle avec des comptes neufs : captures de chaque page (téléphone),
# erreurs de page, débordements. Comptes supprimés à la fin.
import os, json, random, urllib.request
from playwright.sync_api import sync_playwright
URL = os.environ['SUPABASE_URL']; SR = os.environ['SUPABASE_SERVICE_ROLE_KEY']; B = 'http://localhost:8765/'
H = {'apikey': SR, 'Authorization': 'Bearer ' + SR, 'Content-Type': 'application/json'}
def req(m, p, b=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers=H)
    with urllib.request.urlopen(r, timeout=30) as x: t = x.read().decode(); return json.loads(t) if t else None
tag = str(random.randint(10**5, 10**6)); PW = 'Tour-' + tag + '-aB9!'; users = {}
PAGES = {
  'guest': ['', 'enseignants', 'ecoute', 'ecoute/107', 'direct', 'parcours', 'connexion', 'inscription', 'inscription/enseignant', 'aide'],
  'S': ['eleve', 'enseignants', 'ecoute', 'parcours', 'programme', 'entrainement', 'reciter', 'reciter/112', 'akhdari', 'progression', 'direct', 'compte', 'aide'],
  'T': ['enseignant', 'progression', 'profil-enseignant', 'live', 'ecoute', 'compte', 'aide'],
  'A': ['admin', 'enseignants', 'compte'],
}
CHECK = "(()=>({over: document.documentElement.scrollWidth > innerWidth + 1, h: document.documentElement.scrollHeight}))()"
out = {}
try:
    for k, role, name in [('S', 'student', 'Mariama Diallo'), ('T', 'teacher', 'Oustaz Moussa Ndiaye'), ('A', 'student', 'Équipe Test')]:
        u = req('POST', '/auth/v1/admin/users', {'email': f'tour-{k.lower()}-{tag}@alkabirou.test', 'password': PW, 'email_confirm': True, 'user_metadata': {'full_name': name, 'role': role, 'timezone': 'Europe/Paris', 'goal': 'lecture'}})
        users[k] = {'id': u['id'], 'email': f'tour-{k.lower()}-{tag}@alkabirou.test'}
    req('PATCH', f"/rest/v1/profiles?id=eq.{users['A']['id']}", {'role': 'admin'})
    with sync_playwright() as p:
        br = p.chromium.launch(args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'])
        for who, routes in PAGES.items():
            c = br.new_context(viewport={'width': 390, 'height': 844}, permissions=['microphone']); pg = c.new_page()
            errs = []; pg.on('requestfailed', lambda r: errs.append('ÉCHEC RÉSEAU ' + r.url[:120] + ' ' + str(r.failure))); pg.on('pageerror', lambda e: errs.append(str(e)[:200])); pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
            if who != 'guest':
                pg.goto(B + '#/connexion')
                try: pg.wait_for_selector('#em', timeout=40000)
                except Exception:
                    pg.screenshot(path=f'tour-{who}-bloque.png'); print(who, 'BLOQUÉ sur la connexion', pg.url, errs, pg.evaluate("document.querySelector('#app').innerHTML.slice(0,300)"), flush=True); continue
                pg.fill('#em', users[who]['email']); pg.fill('#pw', PW); pg.click('#f [type=submit]')
                pg.wait_for_function("!location.hash.includes('connexion')", timeout=20000); pg.wait_for_timeout(1500)
            for r in routes:
                errs.clear(); t0 = __import__('time').time(); pg.goto(B + '#/' + r)
                try: pg.wait_for_function("!document.querySelector('#app > .spinner')", timeout=25000)
                except Exception: errs.append('TOUJOURS EN CHARGEMENT après 25 s')
                pg.wait_for_timeout(1200); errs.append(f'chargé en {__import__("time").time() - t0:.1f} s')
                key = f"{who}-{r.replace('/', '_') or 'accueil'}"
                pg.screenshot(path=f'tour-{key}.png', full_page=True)
                out[key] = {**pg.evaluate(CHECK), 'errs': list(errs)}; print(key, json.dumps(out[key], ensure_ascii=False)[:400], flush=True)
            c.close()
        br.close()
finally:
    # Les réservations bloquent la suppression d'un compte : on les efface d'abord, puis on vérifie qu'il ne reste rien.
    ids = ','.join(u['id'] for u in users.values())
    if ids:
        for q in (f'/rest/v1/bookings?or=(parent_id.in.({ids}),teacher_id.in.({ids}))', f'/rest/v1/reviews?or=(parent_id.in.({ids}),teacher_id.in.({ids}))'):
            try: req('DELETE', q)
            except Exception as e: print('nettoyage', q, e)
    for k, u in users.items():
        try: req('DELETE', f"/auth/v1/admin/users/{u['id']}")
        except Exception as e: print('NETTOYAGE IMPOSSIBLE', k, e)
    left = req('GET', '/rest/v1/profiles?select=id&id=in.(' + ids + ')') if ids else []
    print('comptes de test restants :', len(left or []))
print(json.dumps(out, ensure_ascii=False, indent=1))
