# Vrais comptes, de bout en bout, sur deux « appareils » séparés :
# un enseignant s'inscrit (comptes créés par l'API d'administration), l'équipe valide son profil,
# il crée un cours ; une élève le trouve dans le catalogue, le réserve ; le cours apparaît chez les deux ;
# les deux entrent en classe et l'appel se connecte. Les comptes de test sont supprimés à la fin.
import os, sys, json, time, random, urllib.request
from datetime import datetime, timezone, timedelta
from playwright.sync_api import sync_playwright

URL = os.environ['SUPABASE_URL']; SR = os.environ['SUPABASE_SERVICE_ROLE_KEY']; B = 'http://localhost:8765/'
H = {'apikey': SR, 'Authorization': 'Bearer ' + SR, 'Content-Type': 'application/json'}
def req(method, path, body=None, extra=None):
    r = urllib.request.Request(URL + path, method=method, data=json.dumps(body).encode() if body is not None else None, headers={**H, **(extra or {})})
    try:
        with urllib.request.urlopen(r, timeout=30) as x: t = x.read().decode(); return json.loads(t) if t else None
    except urllib.error.HTTPError as e: raise RuntimeError(f'{method} {path} → {e.code} {e.read().decode()[:300]}')

tag = str(random.randint(10**5, 10**6)); PW = 'Test-' + tag + '-aB9!'
users = {}
R, ok = {}, True
def check(name, cond, info=''):
    global ok
    R[name] = 'OK' if cond else f'ÉCHEC {info}'.strip(); ok = ok and bool(cond); print(('✅ ' if cond else '❌ ') + name, '' if cond else info, flush=True)
def until(fn, t=20, step=0.5):
    end = time.time() + t
    while time.time() < end:
        try:
            v = fn()
            if v: return v
        except Exception: pass
        time.sleep(step)
    return None

print('réglages Auth :', {k: v for k, v in req('GET', '/auth/v1/settings').items() if k in ('mailer_autoconfirm', 'disable_signup')})
try:
    for role, name in [('teacher', 'Oustaz Test ' + tag), ('student', 'Awa Test' + tag), ('student', 'Admin Test' + tag)]:
        email = f'qa+{role}{len(users)}-{tag}@alkabirou.test'
        u = req('POST', '/auth/v1/admin/users', {'email': email, 'password': PW, 'email_confirm': True, 'user_metadata': {'full_name': name, 'role': role, 'timezone': 'Europe/Paris', 'goal': 'lecture'}})
        users[['T', 'S', 'A'][len(users)]] = {'id': u['id'], 'email': email}
    req('PATCH', f"/rest/v1/profiles?id=eq.{users['A']['id']}", {'role': 'admin'})
    req('PATCH', f"/rest/v1/teachers?id=eq.{users['T']['id']}", {'city': 'Dakar', 'bio': 'Profil de test automatique.', 'languages': ['Français'], 'specialties': ['lecture']})
    check('3 comptes créés (enseignant, élève, équipe)', len(users) == 3)

    with sync_playwright() as p:
        br = p.chromium.launch(args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'])
        def device(label):
            c = br.new_context(viewport={'width': 390, 'height': 844}, permissions=['microphone']); pg = c.new_page()
            pg.on('pageerror', lambda e: print(f'[{label}] ERREUR', e))
            pg.on('console', lambda m: print(f'[{label}] console', m.text[:200]) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
            return pg
        def login(pg, who):
            pg.goto(B + '#/connexion'); pg.wait_for_selector('#em', timeout=20000)
            pg.fill('#em', users[who]['email']); pg.fill('#pw', PW); pg.click('#f [type=submit]')
            pg.wait_for_function("!location.hash.includes('connexion')", timeout=20000); pg.wait_for_timeout(1500)
        T, S, A = device('PROF'), device('ÉLÈVE'), device('ÉQUIPE')

        # 1. Connexion des trois
        login(T, 'T'); check('le professeur se connecte', 'enseignant' in T.url or 'profil' in T.url, T.url)
        login(A, 'A'); check('l\'équipe se connecte', 'admin' in A.url, A.url)
        # 2. L'équipe valide le profil de l'enseignant depuis son tableau de bord
        A.goto(B + '#/admin'); btn = until(lambda: A.locator(f"[data-ok='{users['T']['id']}']").count() > 0, 20)
        if btn: A.click(f"[data-ok='{users['T']['id']}']"); A.wait_for_timeout(2500)
        v = req('GET', f"/rest/v1/teachers?id=eq.{users['T']['id']}&select=verified")
        check('l\'équipe valide l\'enseignant', bool(btn) and v and v[0]['verified'], json.dumps(v))
        # 3. L'enseignant crée un cours gratuit en tête-à-tête, dans 2 h
        st = (datetime.now(timezone.utc) + timedelta(hours=2)).replace(second=0, microsecond=0)
        st = st.replace(minute=0 if st.minute < 30 else 30)
        slot = {'weekday': (st.weekday() + 1) % 7, 'start_minute_utc': st.hour * 60 + st.minute}
        T.reload(); T.wait_for_timeout(2000)
        res = T.evaluate("""async s => { try { const { api } = await import('/js/store.js');
            const o = await api.saveOffer({ title: 'Lecture (test)', level: 'lecture', audience: 'tous', gender: 'mixte', languages: ['Français'], free: true, price_hour: 0, duration_min: 30, visibility: 'private', slots: [s], description: 'Cours de test automatique.' });
            return { id: o.id }; } catch (e) { return { err: e.message } } }""", slot)
        check('l\'enseignant crée un cours', res and res.get('id'), json.dumps(res))
        # 4. L'élève, sur un autre appareil, le trouve dans le catalogue et le réserve
        login(S, 'S'); check('l\'élève se connecte', 'eleve' in S.url, S.url)
        S.goto(B + '#/enseignants')
        sel = f"button.slot[data-t='{users['T']['id']}']:not([disabled])"
        found = until(lambda: S.locator(sel).count() > 0, 25)
        check('le cours apparaît dans le catalogue de l\'élève', found)
        if found:
            S.locator(sel).first.click(); S.wait_for_timeout(800)
            S.get_by_role('button', name='Confirmer la réservation').click()
            until(lambda: 'eleve' in S.url, 20); S.wait_for_timeout(2000)
        bk = req('GET', f"/rest/v1/bookings?teacher_id=eq.{users['T']['id']}&select=id,status,starts_at,room")
        check('la réservation est enregistrée', bk and len(bk) == 1, json.dumps(bk))
        # 5. Le cours apparaît chez les deux
        S.goto(B + '#/eleve'); a = until(lambda: 'Oustaz Test' in S.locator('main, #app').first.inner_text(), 20)
        check('l\'élève voit son cours sur son accueil', a)
        T.goto(B + '#/enseignant'); T.reload(); b = until(lambda: 'Awa' in T.locator('main, #app').first.inner_text(), 20)
        check('le professeur voit la réservation sur son appareil', b, T.locator('main, #app').first.inner_text()[:500].replace('\n', ' | '))
        if not b: print('réservations vues par le prof :', T.evaluate("async () => { const { api } = await import('/js/store.js'); const r = await api.bookings(); return JSON.stringify(r.map(b => ({ n: b.child_name, s: b.status, at: b.starts_at, t: b.teacher_id }))) }"))
        # 6. Les deux entrent en classe : l'appel se connecte
        if bk:
            for pg in (T, S): pg.goto(B + '#/classe/' + bk[0]['id'])
            c1 = until(lambda: 'ok' in (T.get_attribute('#callst', 'class') or '') and 'ok' in (S.get_attribute('#callst', 'class') or ''), 45)
            check('appel connecté entre le professeur et l\'élève', c1, f"prof={T.get_attribute('#callst', 'class')} élève={S.get_attribute('#callst', 'class')}")
            T.screenshot(path='real_prof.png'); S.screenshot(path='real_eleve.png')
        # 7. Sécurité : l'élève ne peut pas se valider enseignant ni lire les données des autres
        sec = S.evaluate("""async (tid) => { const { api } = await import('/js/store.js');
            try { await api.verifyTeacher(tid, false); } catch (e) { return 'refusé: ' + e.message }
            return 'accepté' }""", users['T']['id'])
        v2 = req('GET', f"/rest/v1/teachers?id=eq.{users['T']['id']}&select=verified")
        check('un élève ne peut pas retirer la validation d\'un enseignant', v2 and v2[0]['verified'], sec + ' ' + json.dumps(v2))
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
print(json.dumps(R, ensure_ascii=False, indent=1))
sys.exit(0 if ok else 1)
