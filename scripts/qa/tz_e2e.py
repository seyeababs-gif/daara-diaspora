# Fuseaux horaires de bout en bout : un enseignant à Paris (heure locale), une élève à Montréal/Toronto.
# Le créneau saisi « 18:00 heure de Paris » doit être enregistré au bon instant UTC, montré à l'élève dans SON heure,
# et réapparaître à 18:00 chez l'enseignant.
import os, sys, json, random, urllib.request, time
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright
URL = os.environ['SUPABASE_URL']; SR = os.environ['SUPABASE_SERVICE_ROLE_KEY']; B = 'http://localhost:8765/'
H = {'apikey': SR, 'Authorization': 'Bearer ' + SR, 'Content-Type': 'application/json'}
def req(m, p, b=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers=H)
    try:
        with urllib.request.urlopen(r, timeout=30) as x: t = x.read().decode(); return json.loads(t) if t else None
    except urllib.error.HTTPError as e: return {'_err': e.code, 'body': e.read().decode()[:300]}
tag = str(random.randint(10**5, 10**6)); PW = 'Tz-' + tag + '-aB9!'; ids = {}; R = {}
def check(n, c, info=''): R[n] = bool(c); print(('✅ ' if c else '❌ ') + n, '' if c else info, flush=True)
def until(fn, t=20):
    end = time.time() + t
    while time.time() < end:
        try:
            if fn(): return True
        except Exception: pass
        time.sleep(.5)
    return False
PARIS, TOR = ZoneInfo('Europe/Paris'), ZoneInfo('America/Toronto')
# demain, 18:00 heure de Paris
d = (datetime.now(PARIS) + timedelta(days=1)).replace(hour=18, minute=0, second=0, microsecond=0)
utc = d.astimezone(timezone.utc); tor = d.astimezone(TOR)
WD_JS = (d.weekday() + 1) % 7
try:
    for k, role, name, tz in (('T', 'teacher', 'Oustaz Paris ' + tag, 'Europe/Paris'), ('S', 'student', 'Awa Toronto ' + tag, 'America/Toronto')):
        u = req('POST', '/auth/v1/admin/users', {'email': f'tz-{k.lower()}-{tag}@alkabirou.test', 'password': PW, 'email_confirm': True, 'user_metadata': {'full_name': name, 'role': role, 'timezone': tz}}); ids[k] = u['id']
    req('PATCH', f"/rest/v1/teachers?id=eq.{ids['T']}", {'verified': True, 'bio': 'Test fuseaux', 'city': 'Paris', 'languages': ['Français']})
    with sync_playwright() as p:
        br = p.chromium.launch(); errs = []
        def page(tzid):
            pg = br.new_context(timezone_id=tzid, viewport={'width': 1200, 'height': 900}).new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); return pg
        def login(pg, k):
            pg.goto(B + '#/connexion'); pg.wait_for_selector('#em'); pg.fill('#em', f'tz-{k.lower()}-{tag}@alkabirou.test'); pg.fill('#pw', PW); pg.click('#f [type=submit]'); pg.wait_for_timeout(3500)
        T = page('Europe/Paris'); login(T, 'T')
        # l'enseignant ajoute « demain 18:00 » dans l'éditeur (sa saisie est en heure de Paris)
        slot = T.evaluate("async ([wd, m]) => { const t = await import('/js/lib/time.js'); return t.slotFrom(wd, m, 'Europe/Paris'); }", [WD_JS, 18 * 60])
        check(f'18:00 à Paris → enregistré {utc:%H:%M} UTC', slot['start_minute_utc'] == utc.hour * 60 + utc.minute and slot['weekday'] == (utc.weekday() + 1) % 7, slot)
        res = T.evaluate("""async s => { const { api } = await import('/js/store.js');
            const o = await api.saveOffer({ title: 'Fuseaux (test)', level: 'lecture', audience: 'tous', gender: 'mixte', languages: ['Français'], free: true, price_hour: 0, duration_min: 30, visibility: 'private', slots: [s], description: 'Test.' }); return o.id; }""", slot)
        T.goto(B + '#/profil-enseignant'); T.wait_for_timeout(2500); txt = T.inner_text('#app')
        check('l\'enseignant relit « 18:00 » en heure locale (France)', '18:00' in txt and 'France' in txt, txt[:400])
        S = page('America/Toronto'); login(S, 'S'); S.goto(B + '#/enseignants')
        sel = f"button.slot[data-t='{ids['T']}']:not([disabled])"
        found = until(lambda: S.locator(sel).count() > 0, 25)
        check('l\'élève voit le créneau', found)
        if found:
            btxt = S.locator(sel).first.inner_text()
            check(f'l\'élève le voit à {tor:%H:%M} (heure de Toronto)', f'{tor:%H:%M}' in btxt, btxt)
            S.locator(sel).first.click(); S.wait_for_timeout(800)
            ntxt = S.locator('.overlay').inner_text()
            check('la confirmation indique son fuseau', 'Canada' in ntxt or 'Toronto' in ntxt, ntxt[:300])
            S.get_by_role('button', name='Confirmer la réservation').click(); until(lambda: 'eleve' in S.url, 20); S.wait_for_timeout(2000)
        bk = req('GET', f"/rest/v1/bookings?teacher_id=eq.{ids['T']}&select=id,starts_at")
        ok_at = bk and isinstance(bk, list) and len(bk) == 1 and datetime.fromisoformat(bk[0]['starts_at'].replace('Z', '+00:00')) == utc
        check(f'réservation enregistrée à {utc:%Y-%m-%d %H:%M} UTC', ok_at, bk)
        S.goto(B + '#/eleve'); S.wait_for_timeout(3000)
        check(f'accueil élève : {tor:%H:%M}', f'{tor:%H:%M}' in S.inner_text('#app'), S.inner_text('#app')[:300])
        T.goto(B + '#/enseignant'); T.reload(); T.wait_for_timeout(3500)
        check('tableau de bord enseignant : 18:00', '18:00' in T.inner_text('#app'), T.inner_text('#app')[:400])
        T.screenshot(path='tz_prof.png', full_page=True); S.screenshot(path='tz_eleve.png', full_page=True)
        check('aucune erreur JavaScript', not errs, errs)
        br.close()
finally:
    for i in ids.values():
        req('DELETE', f'/rest/v1/bookings?or=(parent_id.eq.{i},teacher_id.eq.{i})'); req('DELETE', f'/rest/v1/offers?teacher_id=eq.{i}')
        req('DELETE', f'/auth/v1/admin/users/{i}')
    left = req('GET', '/auth/v1/admin/users?per_page=300')
    print('comptes de test restants :', sum(1 for u in left['users'] if u['email'].endswith('@alkabirou.test')))
print('RÉSULTAT', 'OK' if all(R.values()) else 'ÉCHEC'); sys.exit(0 if all(R.values()) else 1)
