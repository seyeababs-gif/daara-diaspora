# Jours affichés aux élèves pour les cours publiés (visiteur, fuseau de Paris et de Dakar).
from playwright.sync_api import sync_playwright
B = 'http://localhost:8765/'
with sync_playwright() as p:
    br = p.chromium.launch()
    for tz in ['Europe/Paris', 'Africa/Dakar']:
        c = br.new_context(viewport={'width': 390, 'height': 844}, timezone_id=tz, locale='fr-FR'); pg = c.new_page()
        pg.goto(B + '#/enseignants'); pg.wait_for_selector('.offer', timeout=30000); pg.wait_for_timeout(1500)
        print(tz, 'maintenant :', pg.evaluate("new Date().toString()"))
        print(tz, 'séances :', pg.evaluate("[...document.querySelectorAll('.offer .slot')].map(b => b.innerText.replace(/\\n/g, ' '))"))
        pg.screenshot(path=f'offer_days_{tz.split("/")[1]}.png', full_page=True); c.close()
    br.close()
print('RÉSULTAT OK')
