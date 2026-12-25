# « Mon programme » avec un vrai compte : objectif, alluwa du jour (texte arabe), récitation validée, planche lavée,
# sauvegarde dans la base, reprise sur un autre appareil. Compte supprimé à la fin.
import os, json, random, urllib.request
from playwright.sync_api import sync_playwright
URL = os.environ['SUPABASE_URL']; SR = os.environ['SUPABASE_SERVICE_ROLE_KEY']; B = 'http://localhost:8765/'
H = {'apikey': SR, 'Authorization': 'Bearer ' + SR, 'Content-Type': 'application/json'}
def req(m, p, b=None):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers=H)
    with urllib.request.urlopen(r, timeout=30) as x: t = x.read().decode(); return json.loads(t) if t else None
ok = True
def check(n, c, d=''):
    global ok; ok = ok and bool(c); print(('✅ ' if c else '❌ ') + n, '' if c else d)
tag = str(random.randint(10**5, 10**6)); PW = 'Prog-' + tag + '-aB9!'; uid = None
EM = f'prog-{tag}@alkabirou.test'
def login(pg):
    pg.goto(B + '#/connexion'); pg.wait_for_selector('#em', timeout=40000)
    pg.fill('#em', EM); pg.fill('#pw', PW); pg.click('#f [type=submit]')
    pg.wait_for_function("!location.hash.includes('connexion')", timeout=20000); pg.wait_for_timeout(1200)
try:
    u = req('POST', '/auth/v1/admin/users', {'email': EM, 'password': PW, 'email_confirm': True, 'user_metadata': {'full_name': 'Awa Programme', 'role': 'student'}})
    uid = u['id']
    with sync_playwright() as p:
        br = p.chromium.launch()
        c = br.new_context(viewport={'width': 390, 'height': 844}); pg = c.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        login(pg)
        pg.goto(B + '#/parcours'); pg.wait_for_selector('.ls-step', timeout=30000)
        check('Apprendre : deux étapes, lire puis mémoriser', pg.locator('.ls-step').count() == 2 and 'Lire le Coran' in pg.inner_text('.ls'), pg.inner_text('.ls')[:120])
        pg.goto(B + '#/programme/objectif/essentielles'); pg.wait_for_selector('.hz-goal', timeout=30000)
        check('objectif choisi depuis Apprendre', pg.evaluate("document.querySelector('[name=hg]:checked')?.value") == 'essentielles')
        pg.goto(B + '#/eleve'); pg.wait_for_timeout(800)
        pg.goto(B + '#/programme'); pg.wait_for_selector('.hz-goal', timeout=30000)
        pg.wait_for_timeout(600)
        check('« À mon rythme » proposé d\'abord', 'votre rythme' in pg.inner_text('#hz-prev'), pg.inner_text('#hz-prev')[:120])
        pg.click('label.hz-goal:has(input[value=amma])'); pg.click('[data-m="6"]'); pg.wait_for_timeout(400)
        prev = pg.inner_text('#hz-prev'); print('  aperçu :', prev.replace('\n', ' | ')[:220])
        check('aperçu du programme (alluwas, date, rythme)', 'alluwas' in prev and 'min' in prev)
        pg.screenshot(path='programme_choix.png')
        pg.click('#hz-go'); pg.wait_for_selector('#hz-board', timeout=30000); pg.wait_for_timeout(2500)
        txt = pg.inner_text('#hz-board'); print('  alluwa :', txt.replace('\n', ' | ')[:200])
        check('alluwa du jour écrite en arabe sur la planche', any('\u0600' <= ch <= '\u06FF' for ch in txt) and '…' not in txt.split('|')[-1])
        pg.screenshot(path='programme_jour.png', full_page=True)
        pg.wait_for_timeout(1500)
        check('préparer l\'écoute de Réciter proposé dans le programme', 'Préparer la récitation' in pg.inner_text('#hz-ear'), pg.inner_text('#hz-ear')[:80])
        kid = req('GET', f'/rest/v1/children?select=id&parent_id=eq.{uid}')[0]['id']
        row = req('GET', f'/rest/v1/hifz_plans?select=plan&child_id=eq.{kid}')
        check('programme enregistré dans la base', row and row[0]['plan']['goal'] == 'amma' and row[0]['plan']['cur'], row)
        cur = row[0]['plan']['cur']
        # liens des étapes
        hrefs = pg.evaluate("[...document.querySelectorAll('.hz-acts a')].map(a=>a.getAttribute('href'))")
        check('écouter, mémoriser et réciter pointent sur le passage du jour', all(f"/{x['s']}/{x['a']}-{x['b']}" in ' '.join(hrefs) for x in cur['pieces']), hrefs)
        check('les étapes restent dans le programme', all(h.startswith('#/programme/') for h in hrefs), hrefs)
        pg.click('.hz-acts a:has-text("Écouter")'); pg.wait_for_selector('#hz-sub .lx-w', timeout=40000); pg.wait_for_timeout(800)
        check('écouter s\'ouvre dans le programme (étapes et retour à la planche)', pg.locator('.hz-steps a.on').inner_text().strip().endswith('Écouter') and pg.locator('a:has-text("Ma planche")').count() >= 1)
        pg.screenshot(path='programme_ecouter.png')
        pg.click('a.hz-next'); pg.wait_for_selector('#hz-sub #g', timeout=30000); pg.wait_for_timeout(2500)
        g = pg.inner_text('#g'); check('le guide (étape 2) ne travaille que le passage de l\'alluwa', 'Alluwa du jour' in g, g[:120])
        pg.screenshot(path='programme_memoriser.png')
        pg.click('a.hz-next'); pg.wait_for_selector('#hz-sub #rm-page', timeout=30000); pg.wait_for_timeout(2500)
        pg.screenshot(path='programme_reciter.png')
        rng = pg.evaluate("[document.querySelector('#rm-from')?.value, document.querySelector('#rm-to')?.value]")
        check('Réciter (étape 3) s\'ouvre sur les versets de l\'alluwa, dans le programme', rng == [str(cur['pieces'][0]['a']), str(min(cur['pieces'][0]['b'], cur['pieces'][0]['a'] + 19))], rng)
        for pc in cur['pieces']:   # récitations réussies (le score vient de Réciter)
            pg.evaluate(f"localStorage.setItem('alk.hifz.res', JSON.stringify({{s:{pc['s']},from:{pc['a']},to:{pc['b']},score:91,at:Date.now()}}))")
            pg.goto(B + '#/eleve'); pg.wait_for_timeout(1000); pg.goto(B + '#/programme'); pg.wait_for_selector('#hz-wash', timeout=30000); pg.wait_for_timeout(800)
        check('« Laver l\'alluwa » s\'active après les récitations validées', pg.evaluate("!document.querySelector('#hz-wash').disabled"))
        pg.click('#hz-wash'); pg.wait_for_timeout(4500)
        pg.screenshot(path='programme_lavee.png', full_page=True)
        row = req('GET', f'/rest/v1/hifz_plans?select=plan&child_id=eq.{kid}')[0]['plan']
        check('alluwa lavée et enregistrée (1 sur la planche des lavées)', len(row['done']) == 1 and row['cur'] is None, row.get('done'))
        fin = [x['s'] for x in cur['pieces'] if x['b'] == {1: 7, 114: 6, 113: 5, 112: 4, 111: 5, 110: 3, 109: 6, 108: 3}.get(x['s'], -1)]
        if fin:
            m = req('GET', f'/rest/v1/memorization?select=surah,state&child_id=eq.{kid}')
            check('les sourates terminées passent en révision', all(any(r['surah'] == s and r['state'] == 'memorized' for r in m) for s in fin), (fin, m))
        st = pg.inner_text('.hz-stats'); print('  suivi :', st.replace('\n', ' | ')[:200])
        check('suivi : 1 alluwa lavée et série de 1 jour', '1' in st and '🔥 1' in st, st)
        # révision proche faite depuis le programme
        pc = cur['pieces'][0]
        pg.goto(B + f"#/programme/revoir/{pc['s']}/{pc['a']}-{pc['b']}"); pg.wait_for_selector('#hz-sub #rm-page', timeout=30000)
        pg.evaluate(f"localStorage.setItem('alk.hifz.res', JSON.stringify({{s:{pc['s']},from:{pc['a']},to:{pc['b']},score:95,at:Date.now()}}))")
        pg.click('a:has-text("Ma planche")'); pg.wait_for_selector('.hz-stats', timeout=30000); pg.wait_for_timeout(1000)
        rv = pg.inner_text('.stack .card:first-child'); print('  révision :', rv.replace('\n', ' | ')[:160])
        check('révision proche cochée après la récitation', '✓' in rv and '1/1' in rv, rv)
        pg.goto(B + '#/eleve'); pg.wait_for_selector('.hz-today', timeout=30000)
        check('« Ma planche du jour » sur l\'accueil', 'lavée' in pg.inner_text('.hz-today'), pg.inner_text('.hz-today'))
        pg.screenshot(path='programme_accueil.png')
        check('accueil : les deux étapes, la mémorisation en cours', pg.locator('.choice .ls-step.on').count() == 1 and 'Mémoriser' in pg.inner_text('.choice .ls-step.on'))
        # changer d'objectif : rien n'est perdu
        pg.goto(B + '#/programme'); pg.wait_for_selector('#hz-edit', timeout=30000); pg.click('#hz-edit'); pg.click('#ed-g'); pg.wait_for_selector('.hz-carry', timeout=30000)
        check('changer d\'objectif annonce que rien n\'est perdu', '1 alluwa lavée' in pg.inner_text('.hz-carry'), pg.inner_text('.hz-carry')[:120])
        pg.click('label.hz-goal:has(input[value=coran])'); pg.wait_for_timeout(400); pg.click('#hz-go'); pg.wait_for_selector('.hz-stats', timeout=30000); pg.wait_for_timeout(1200)
        stx = pg.inner_text('.hz-stats'); print('  après changement :', stx.replace('\n', ' | ')[:160])
        row = req('GET', f'/rest/v1/hifz_plans?select=plan&child_id=eq.{kid}')[0]['plan']
        check('nouvel objectif : alluwa lavée et série gardées', row['goal'] == 'coran' and len(row['done']) == 1 and '🔥 1' in stx, (row['goal'], len(row['done'])))
        check('nouvel objectif : les versets appris ne sont pas redemandés', all(q['s'] in row['skip'] or f"{q['s']}:{a}" in row['skipV'] for q in cur['pieces'] for a in range(q['a'], q['b'] + 1)), (row['skip'], row['skipV'][:10]))
        # arrêter puis reprendre
        pg.click('#hz-edit'); pg.click('#ed-x'); pg.wait_for_selector('.overlay .dlg-actions .btn.danger', timeout=10000); pg.click('.overlay .dlg-actions .btn.danger'); pg.wait_for_selector('#hz-restore', timeout=30000)
        row = req('GET', f'/rest/v1/hifz_plans?select=plan&child_id=eq.{kid}')[0]['plan']
        check('programme arrêté : marqué arrêté dans la base', row.get('stopped') is True, row)
        pg.click('#hz-restore'); pg.wait_for_selector('.hz-stats', timeout=30000); pg.wait_for_timeout(800)
        row = req('GET', f'/rest/v1/hifz_plans?select=plan&child_id=eq.{kid}')[0]['plan']
        check('programme repris là où il était', row.get('goal') == 'coran' and len(row.get('done', [])) == 1, row.get('goal'))
        check('aucune erreur de page', not errs, errs)
        # même compte, autre appareil : le programme est retrouvé
        c2 = br.new_context(viewport={'width': 1280, 'height': 900}); p2 = c2.new_page(); login(p2)
        p2.goto(B + '#/programme'); p2.wait_for_selector('.hz-stats', timeout=30000); p2.wait_for_timeout(1200)
        check('programme retrouvé sur un autre appareil', 'Tout le Coran' in p2.inner_text('.page-head') and '🔥 1' in p2.inner_text('.hz-stats'), p2.inner_text('.page-head')[:80])
        p2.screenshot(path='programme_ordinateur.png', full_page=True)
        br.close()
finally:
    if uid:
        try: req('DELETE', f"/auth/v1/admin/users/{uid}")
        except Exception as e: print('NETTOYAGE IMPOSSIBLE', e)
        print('comptes de test restants :', len(req('GET', f'/rest/v1/profiles?select=id&id=eq.{uid}') or []))
print('RÉSULTAT', 'OK' if ok else 'ÉCHEC')
