# Génère les pages statiques de référencement d'Alkabirou (lisibles par Google sans JavaScript) :
#   - 114 pages « sourate » (texte arabe complet, liens vers l'écoute animée et la récitation corrigée)
#   - la liste des sourates, et des pages thématiques (apprendre le Coran en ligne, cours gratuits…)
#   - sitemap.xml et robots.txt
# Usage (depuis la racine du site) : python3 scripts/seo/build.py
# Relancer après chaque changement de contenu. Les pages sont écrasées à chaque fois.
import json, os, re, subprocess, unicodedata, html
from datetime import date

SITE = 'https://alkabirou.com'
TODAY = date.today().isoformat()
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
os.chdir(ROOT)


def node(expr):
    out = subprocess.run(['node', '--input-type=module', '-e', expr], capture_output=True, text=True, check=True).stdout
    return json.loads(out)


SURAHS = node("import {SURAHS} from './js/data/surahs.js'; console.log(JSON.stringify(SURAHS))")
AKH = node("import {AKH_CHAPTERS, AKH_PARTS} from './js/data/akhdari.js'; console.log(JSON.stringify({parts: AKH_PARTS, ch: AKH_CHAPTERS.map(c => ({n: c.n, part: c.part, title: c.title}))}))")
e = html.escape
AR_NUM = str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩')


def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def spath(x):
    return f"sourate/{x['num']}-{slug(x['name'])}/"


URLS = []  # (chemin, priorité)


def page(path, title, desc, body, jsonld=(), prio='0.6'):
    """Écrit path/index.html. Les liens sont relatifs, pour marcher aussi sur GitHub Pages."""
    depth = path.count('/')
    up = '../' * depth
    canon = f'{SITE}/{path}'
    ld = ''.join(f'<script type="application/ld+json">{json.dumps(j, ensure_ascii=False)}</script>\n' for j in jsonld)
    doc = f'''<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{canon}">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Alkabirou">
<meta property="og:locale" content="fr_FR">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{canon}">
<meta property="og:image" content="{SITE}/assets/og-alluwa.jpg">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0e4d3c">
<link rel="icon" href="{up}assets/favicon-64.png" type="image/png">
<link rel="apple-touch-icon" href="{up}assets/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Outfit:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="{up}css/app.css">
{ld}</head>
<body class="seo">
<header class="topbar"><div class="wrap in">
  <a class="logo" href="{up}"><img src="{up}assets/alkabirou-mark.png" alt="" width="50" height="38"><span>Alkabirou</span></a>
  <nav class="nav seo-nav" aria-label="Navigation"><a href="{up}sourate/">Sourates</a><a href="{up}apprendre-le-coran-en-ligne/">Apprendre</a><a href="{up}cours-de-coran-gratuit/">Cours gratuits</a></nav>
  <div class="user"><a class="btn acc" href="{up}#/inscription/adulte">Commencer</a></div>
</div></header>
<main class="wrap seo-main">
{body.replace('{up}', up)}
</main>
{footer(up)}
</body>
</html>
'''
    os.makedirs(path or '.', exist_ok=True)
    with open(os.path.join(path, 'index.html'), 'w') as f:
        f.write(doc)
    URLS.append((path, prio))


def footer(up):
    return f'''<footer class="seo-foot"><div class="wrap">
  <div class="seo-cols">
    <div><b>Alkabirou</b><p>Apprendre, réciter et mémoriser le Coran, seul ou avec un enseignant vérifié.</p></div>
    <div><b>Apprendre</b><a href="{up}apprendre-le-coran-en-ligne/">Apprendre le Coran en ligne</a><a href="{up}memoriser-le-coran/">Mémoriser le Coran</a><a href="{up}cours-de-coran-pour-enfants/">Cours de Coran pour enfants</a><a href="{up}akhdari/">L'Akhdari</a></div>
    <div><b>Cours</b><a href="{up}cours-de-coran-gratuit/">Cours de Coran gratuits</a><a href="{up}#/enseignants">Nos enseignants</a><a href="{up}#/direct">Lives en direct</a><a href="{up}devenir-enseignant-de-coran/">Devenir enseignant</a></div>
    <div><b>Sourates</b><a href="{up}sourate/1-al-fatiha/">Al-Fatiha</a><a href="{up}sourate/36-ya-sin/">Ya-Sin</a><a href="{up}sourate/67-al-mulk/">Al-Mulk</a><a href="{up}sourate/18-al-kahf/">Al-Kahf</a><a href="{up}sourate/">Les 114 sourates</a></div>
  </div>
  <p class="small">© {date.today().year} Alkabirou · <a href="{up}confidentialite/" style="color:inherit">Confidentialité</a> · <a href="mailto:contact@alkabirou.com" style="color:inherit">contact@alkabirou.com</a> · Texte coranique : alquran.cloud · Récitations : everyayah.com</p>
</div></footer>'''


def crumbs(*items):
    return {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": n, "item": f"{SITE}/{p}"} for i, (n, p) in enumerate(items)]}


def faq_ld(faq):
    return {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq]}


def faq_html(faq):
    return '<section class="seo-sec"><h2>Questions fréquentes</h2>' + ''.join(
        f'<details class="faq"><summary>{e(q)}</summary><p class="mut">{e(a)}</p></details>' for q, a in faq) + '</section>'


def cta(text='Commencer gratuitement'):
    return f'''<div class="seo-cta"><div><h2>Prêt à commencer ?</h2><p>Créez votre compte en deux minutes : apprenez seul dès aujourd'hui, ou réservez un cours avec un enseignant vérifié.</p></div>
<div class="row"><a class="btn acc" href="{{up}}#/inscription/adulte">{e(text)}</a><a class="btn ghost" href="{{up}}#/enseignants" style="color:#fff;border-color:#ffffff55">Voir les enseignants</a></div></div>'''


# ---------- Pages sourates ----------
for x in SURAHS:
    n, name, ar, nv = x['num'], x['name'], x['ar'], x['ayahs']
    words = json.load(open(f'vendor/tilawa/w/{n}.json'))
    verses = ''.join(f'<span class="seo-ay">{e(" ".join(v))} <span class="seo-n">﴿{str(i + 1).translate(AR_NUM)}﴾</span></span> ' for i, v in enumerate(words))
    prev_, next_ = (SURAHS[n - 2] if n > 1 else None), (SURAHS[n] if n < 114 else None)
    size = 'courte' if nv <= 20 else 'de longueur moyenne' if nv <= 80 else 'longue'
    tip = ('Récitez-la d\'une traite après l\'avoir écoutée quelques fois : l\'application vous corrige mot par mot.' if nv <= 20
           else 'Avancez par groupes de cinq versets : écoutez, répétez, puis récitez de mémoire avant de passer à la suite.' if nv <= 80
           else 'Apprenez-la par pages ou par groupes de trois à cinq versets par jour, et révisez chaque jour les passages déjà appris.')
    title = f'Sourate {name} ({ar}) : texte arabe, écoute et mémorisation | Alkabirou'
    desc = f'Lire, écouter et mémoriser la sourate {name} ({ar}), sourate n°{n} du Coran, {nv} versets. Texte arabe complet, écoute animée mot à mot et récitation corrigée.'
    body = f'''<nav class="seo-bc small"><a href="{{up}}">Accueil</a> › <a href="{{up}}sourate/">Sourates</a> › {e(name)}</nav>
<header class="seo-head"><p class="kicker">Sourate n°{n} · {nv} versets</p><h1>Sourate {e(name)} <span class="ar">{e(ar)}</span></h1>
<p class="lead">La sourate {e(name)} est la {n}{'re' if n == 1 else 'e'} sourate du Coran. C'est une sourate {size} de {nv} verset{'s' if nv > 1 else ''}. Lisez son texte arabe complet ci-dessous, écoutez-la mot à mot ou récitez-la de mémoire : Alkabirou vous corrige.</p>
<div class="row"><a class="btn acc" href="{{up}}#/ecoute/{n}">🎧 Écouter la sourate</a><a class="btn" href="{{up}}#/reciter/{n}">🎙️ La réciter de mémoire</a><a class="btn ghost" href="{{up}}#/enseignants">L'apprendre avec un enseignant</a></div></header>
<section class="seo-sec"><h2>Texte arabe de la sourate {e(name)}</h2><div class="seo-quran ar" lang="ar" dir="rtl">{verses}</div></section>
<section class="seo-sec"><h2>Comment mémoriser la sourate {e(name)} ?</h2>
<p>{tip}</p>
<ol><li><b>Écoutez</b> la sourate avec l'écoute animée : chaque mot s'illumine au moment où le récitateur le prononce.</li>
<li><b>Répétez</b> verset par verset, en suivant le texte, jusqu'à pouvoir le dire sans le regarder.</li>
<li><b>Récitez de mémoire</b> dans « Réciter » : le texte apparaît au fil de votre voix. Si vous oubliez un mot, le récitateur vous le dit.</li>
<li><b>Faites-vous écouter</b> par un enseignant pour corriger votre tajwid.</li></ol></section>
<nav class="seo-pn">{f'<a href="{{up}}{spath(prev_)}">← {e(prev_["name"])}</a>' if prev_ else '<span></span>'}<a href="{{up}}sourate/">Toutes les sourates</a>{f'<a href="{{up}}{spath(next_)}">{e(next_["name"])} →</a>' if next_ else '<span></span>'}</nav>
{cta()}'''
    ld = [crumbs(('Accueil', ''), ('Sourates', 'sourate/'), (f'Sourate {name}', spath(x))),
          {"@context": "https://schema.org", "@type": "LearningResource", "name": f"Sourate {name} ({ar})", "inLanguage": ["ar", "fr"],
           "learningResourceType": "Texte et récitation", "educationalLevel": "Tous niveaux", "isAccessibleForFree": True,
           "about": {"@type": "Thing", "name": "Coran"}, "url": f"{SITE}/{spath(x)}", "provider": {"@type": "Organization", "name": "Alkabirou", "url": SITE}}]
    page(spath(x), title, desc, body, ld, '0.7' if n in (1, 18, 36, 55, 56, 67, 112, 113, 114) else '0.5')

# ---------- Liste des sourates ----------
rows = ''.join(f'<a class="seo-s" href="{{up}}{spath(x)}"><span class="seo-sn">{x["num"]}</span><span><b>{e(x["name"])}</b><small>{x["ayahs"]} versets</small></span><span class="ar">{e(x["ar"])}</span></a>' for x in SURAHS)
page('sourate/', 'Les 114 sourates du Coran : lire, écouter et mémoriser | Alkabirou',
     'Les 114 sourates du Coran en arabe : texte complet, écoute animée mot à mot et récitation corrigée pour mémoriser chaque sourate. De Al-Fatiha à An-Nas.',
     f'''<nav class="seo-bc small"><a href="{{up}}">Accueil</a> › Sourates</nav>
<header class="seo-head"><p class="kicker">Le Coran complet</p><h1>Les 114 sourates du Coran</h1>
<p class="lead">Choisissez une sourate pour lire son texte arabe, l'écouter mot à mot et la réciter de mémoire. Pour bien commencer, la plupart des élèves apprennent d'abord Al-Fatiha, puis les sourates courtes du Juz Amma (de An-Naba à An-Nas).</p></header>
<div class="seo-list">{rows}</div>{cta()}''',
     [crumbs(('Accueil', ''), ('Sourates', 'sourate/'))], '0.8')

# ---------- Pages thématiques ----------
TOPICS = [
  ('apprendre-le-coran-en-ligne', 'Apprendre le Coran en ligne, seul ou avec un enseignant | Alkabirou',
   'Apprendre le Coran en ligne : lecture de l\'arabe, tajwid et mémorisation, seul avec l\'écoute animée et la récitation corrigée, ou en direct avec un enseignant vérifié.',
   'Apprendre le Coran en ligne', 'Où que vous soyez, à votre rythme',
   [('Apprendre à lire l\'arabe du Coran', 'On commence par l\'alphabet et la qaïda nourania : les lettres, les voyelles, puis la lecture liée. Chaque leçon est courte et se fait en quelques minutes par jour.'),
    ('Perfectionner sa récitation (tajwid)', 'Les règles du tajwid s\'appliquent verset par verset. L\'enseignant vous écoute en direct, souligne le mot ou la lettre à reprendre, et vous laisse un compte-rendu après chaque séance.'),
    ('Mémoriser des sourates', 'L\'écoute animée vous fait entendre chaque mot, puis « Réciter » vous écoute réciter de mémoire et vous corrige : si vous oubliez un mot, le récitateur vous le dit.'),
    ('Avec un enseignant, quand vous voulez', 'Des enseignants vérifiés, au Sénégal, en France et ailleurs, donnent des cours en tête-à-tête ou en direct. Les horaires s\'affichent toujours à votre heure.')],
   [('Peut-on vraiment apprendre le Coran en ligne ?', 'Oui. Avec un enseignant qui vous écoute en direct et des exercices quotidiens, on progresse comme en présentiel, sans les trajets. Alkabirou réunit les deux : cours en direct et pratique guidée entre les cours.'),
    ('Faut-il savoir lire l\'arabe pour commencer ?', 'Non. Le parcours « Apprendre à lire le Coran » part de l\'alphabet arabe. Vous pouvez aussi suivre l\'écoute animée avec la translittération en lettres latines.'),
    ('Combien de temps faut-il par jour ?', 'Dix à vingt minutes par jour suffisent pour avancer régulièrement. La régularité compte plus que la durée.'),
    ('Est-ce payant ?', 'Apprendre seul est gratuit, et des enseignants bénévoles donnent des cours gratuits. Les cours particuliers sont au prix fixé par chaque enseignant, sans abonnement.')]),
  ('cours-de-coran-gratuit', 'Cours de Coran gratuits en ligne avec des enseignants bénévoles | Alkabirou',
   'Des cours de Coran gratuits en ligne, en tête-à-tête ou en direct, donnés par des enseignants bénévoles vérifiés. Leçons, écoute animée et récitation corrigée gratuites.',
   'Cours de Coran gratuits', 'Pour que personne ne reste sans apprendre',
   [('Des enseignants bénévoles', 'Sur Alkabirou, des enseignants vérifiés donnent une partie de leurs cours gratuitement. Ils sont signalés par l\'étiquette « Cours gratuits » dans la liste des enseignants.'),
    ('En tête-à-tête ou en direct', 'Un cours gratuit peut être particulier, ou ouvert à plusieurs élèves en direct. Les lives publics se regardent même sans compte, et on rejoint la classe en un toucher.'),
    ('Tout l\'apprentissage seul est gratuit', 'Les leçons, l\'écoute animée des 114 sourates, la mémorisation guidée, la récitation corrigée et les révisions ne coûtent rien.'),
    ('Sans abonnement', 'Vous ne payez que les cours particuliers que vous choisissez, un par un. Il n\'y a ni abonnement ni engagement.')],
   [('Comment trouver un cours de Coran gratuit ?', 'Dans la liste des enseignants, choisissez le filtre « Cours gratuits », ou ouvrez les lives en direct pour rejoindre un cours public en cours.'),
    ('Les cours gratuits sont-ils de qualité ?', 'Les enseignants bénévoles passent la même vérification que les autres : identité, références, test de récitation et de pédagogie.'),
    ('Faut-il créer un compte ?', 'Pour regarder un live public, non. Pour réserver un cours ou réciter dans la classe, oui : le compte est gratuit et se crée en deux minutes.')]),
  ('memoriser-le-coran', 'Mémoriser le Coran (hifz) avec une récitation corrigée | Alkabirou',
   'Mémoriser le Coran facilement : écoutez chaque mot, récitez de mémoire et laissez Alkabirou vous corriger. Un mot oublié ? Le récitateur vous le dit. Révisions guidées.',
   'Mémoriser le Coran', 'Écouter, répéter, réciter : et être corrigé',
   [('La récitation corrigée', 'Dans « Réciter », vous récitez à voix haute : le texte caché apparaît au fil de votre voix. Si un mot est oublié ou différent, il est signalé, et le récitateur vous dit le mot juste.'),
    ('Le souffleur', 'Si vous bloquez, l\'application attend, puis vous souffle le mot suivant, comme le ferait un maître au daara. Elle s\'adapte à votre rythme et à vos pauses.'),
    ('L\'écoute animée', 'Avant de réciter, écoutez la sourate : chaque mot s\'illumine au moment où il est prononcé, avec la translittération et le sens.'),
    ('Les révisions', 'Ce qui est appris doit être révisé. Alkabirou vous propose chaque jour les passages à revoir, et l\'enseignant voit votre progression.')],
   [('Par quelle sourate commencer ?', 'Par Al-Fatiha, puis les sourates courtes de la fin du Coran (An-Nas, Al-Falaq, Al-Ikhlas…), récitées dans la prière.'),
    ('Comment mémoriser plus vite ?', 'Peu à la fois mais chaque jour : écoutez un passage plusieurs fois, répétez-le verset par verset, récitez-le de mémoire, puis révisez-le le lendemain.'),
    ('L\'application fonctionne-t-elle sur téléphone ?', 'Oui, sur iPhone, Android et ordinateur, directement dans le navigateur. Il suffit d\'autoriser le micro.')]),
  ('cours-de-coran-pour-enfants', 'Cours de Coran pour enfants en ligne | Alkabirou',
   'Cours de Coran en ligne pour enfants, en France, au Sénégal et partout dans la diaspora : enseignants vérifiés, leçons courtes, jeux de lettres et suivi pour les parents.',
   'Cours de Coran pour enfants', 'Le daara, à la maison',
   [('Des enseignants vérifiés', 'Chaque enseignant est vérifié : identité, références, récitation et pédagogie. Les parents voient le profil, les langues parlées et les avis avant de réserver.'),
    ('Des leçons courtes et ludiques', 'Les lettres arabes s\'apprennent avec des exercices et des jeux courts, adaptés à l\'attention des enfants.'),
    ('Un suivi pour les parents', 'Après chaque séance, un compte-rendu indique les versets maîtrisés, ceux à revoir et les devoirs. Le tableau de bord parent montre la progression.'),
    ('Dans la langue de la famille', 'Les enseignants parlent français, wolof, arabe, anglais, pulaar… Les horaires s\'affichent à votre heure, où que vous viviez.')],
   [('À partir de quel âge ?', 'Dès que l\'enfant reconnaît les lettres, vers 5 ou 6 ans, avec des séances courtes. Les plus jeunes peuvent commencer par l\'écoute animée.'),
    ('Le parent doit-il être présent ?', 'Pour les plus jeunes, c\'est conseillé au début. Le cours se fait sur l\'écran familial, sans application à installer.'),
    ('Combien coûte un cours ?', 'Certains enseignants donnent des cours gratuits ; les autres fixent leur prix à l\'heure, affiché avant de réserver. Annulation gratuite jusqu\'à 24 h avant.')]),
  ('devenir-enseignant-de-coran', 'Devenir enseignant de Coran en ligne | Alkabirou',
   'Vous enseignez le Coran ? Rejoignez Alkabirou : fixez votre prix, gardez 90 % de vos gains (Wave, Orange Money, virement), donnez cours en direct depuis votre téléphone.',
   'Devenir enseignant de Coran en ligne', 'Enseignez à des élèves du monde entier',
   [('Vous fixez votre prix', 'Chaque enseignant décide du prix de ses cours particuliers, et garde 90 % de ce qu\'il gagne. Le paiement est versé par Wave, Orange Money ou virement.'),
    ('Une classe faite pour le Coran', 'Le texte est partagé avec l\'élève : vous soulignez le verset, le mot ou la lettre, et la loupe montre chaque lettre avec ses voyelles. L\'appel audio est intégré.'),
    ('Des lives publics', 'Donnez un cours en direct ouvert à tous : de nouveaux élèves vous découvrent en faisant défiler les lives.'),
    ('Une vérification sérieuse', 'Pour rassurer les familles, chaque candidature est vérifiée : identité, références, test de récitation et de pédagogie. L\'ijaza est signalée sur votre profil.')],
   [('Faut-il une ijaza ?', 'Non, mais elle est mise en avant sur votre profil. Il faut une récitation correcte et une bonne pédagogie, vérifiées à l\'inscription.'),
    ('Puis-je donner des cours gratuits ?', 'Oui. Vous pouvez proposer des cours bénévoles à 0 €, en tête-à-tête ou en direct, en plus de vos cours payants.'),
    ('De quoi ai-je besoin ?', 'D\'un téléphone ou d\'un ordinateur avec un micro et une connexion internet. Rien à installer.')]),
]
for slug_, title, desc, h1, kick, blocks, faq in TOPICS:
    body = f'''<nav class="seo-bc small"><a href="{{up}}">Accueil</a> › {e(h1)}</nav>
<header class="seo-head"><p class="kicker">{e(kick)}</p><h1>{e(h1)}</h1><p class="lead">{e(desc)}</p>
<div class="row"><a class="btn acc" href="{{up}}#/inscription/{'enseignant' if 'enseignant' in slug_ else 'adulte'}">{'Proposer ma candidature' if 'enseignant' in slug_ else 'Commencer gratuitement'}</a><a class="btn ghost" href="{{up}}#/enseignants">Voir les enseignants</a></div></header>
<div class="seo-blocks">{''.join(f'<section class="card"><h2>{e(t)}</h2><p class="mut">{e(d)}</p></section>' for t, d in blocks)}</div>
{faq_html(faq)}
<section class="seo-sec"><h2>Sourates les plus apprises</h2><p class="seo-links">{' · '.join(f'<a href="{{up}}{spath(SURAHS[i - 1])}">{e(SURAHS[i - 1]["name"])}</a>' for i in (1, 112, 113, 114, 36, 67, 18, 55, 56, 2))} · <a href="{{up}}sourate/">toutes les sourates</a></p></section>
{cta()}'''
    page(f'{slug_}/', title, desc, body, [crumbs(('Accueil', ''), (h1, f'{slug_}/')), faq_ld(faq)], '0.8')

# ---------- Akhdari ----------
parts = ''.join(f'<section class="card"><h2>{e(p)}</h2><ol start="{min(c["n"] for c in AKH["ch"] if c["part"] == i) + 1}">' + ''.join(f'<li>{e(c["title"])}</li>' for c in AKH['ch'] if c['part'] == i) + '</ol></section>' for i, p in enumerate(AKH['parts']) if any(c['part'] == i for c in AKH['ch']))
akh_faq = [('Qu\'est-ce que l\'Akhdari ?', 'Le Mukhtasar d\'al-Akhdari est un court traité de fiqh malikite écrit au XVIᵉ siècle. Il enseigne la foi, la purification, la prière et la réparation des oublis dans la prière.'),
           ('Pourquoi l\'étudier ?', 'C\'est souvent le premier livre de fiqh étudié au daara en Afrique de l\'Ouest : il donne les bases pour faire ses ablutions et sa prière correctement.'),
           ('Comment l\'étudier sur Alkabirou ?', 'Le texte arabe complet est disponible, avec une explication simple de chaque chapitre. Il s\'étudie ensuite avec un enseignant qui l\'explique et répond aux questions.')]
page('akhdari/', 'L\'Akhdari : fiqh malikite de la purification et de la prière | Alkabirou',
     'Étudier le Mukhtasar d\'al-Akhdari en ligne : texte arabe complet, explication simple de chaque chapitre (purification, ablutions, prière, oubli) et cours avec un enseignant.',
     f'''<nav class="seo-bc small"><a href="{{up}}">Accueil</a> › L'Akhdari</nav>
<header class="seo-head"><p class="kicker">Fiqh malikite</p><h1>L'Akhdari <span class="ar">الأخضري</span></h1>
<p class="lead">Le Mukhtasar d'al-Akhdari est le traité de fiqh malikite étudié depuis des siècles dans les daaras d'Afrique de l'Ouest. Sur Alkabirou, lisez son texte arabe complet, chapitre par chapitre, avec une explication simple, puis étudiez-le avec un enseignant.</p>
<div class="row"><a class="btn acc" href="{{up}}#/akhdari">Lire l'Akhdari</a><a class="btn ghost" href="{{up}}#/enseignants">Trouver un enseignant</a></div></header>
<h2>Les chapitres du traité</h2><div class="seo-blocks">{parts}</div>
{faq_html(akh_faq)}{cta()}''', [crumbs(('Accueil', ''), ('L\'Akhdari', 'akhdari/')), faq_ld(akh_faq)], '0.8')

# ---------- Politique de confidentialité ----------
import sys as _sys; _sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import legal
legal.build(page, crumbs, e, date.today().strftime('%d/%m/%Y'))

# ---------- Sitemap et robots ----------
with open('sitemap.xml', 'w') as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
    f.write(f'  <url><loc>{SITE}/</loc><lastmod>{TODAY}</lastmod><changefreq>weekly</changefreq><priority>1.0</priority></url>\n')
    for p, pr in URLS:
        f.write(f'  <url><loc>{SITE}/{p}</loc><lastmod>{TODAY}</lastmod><priority>{pr}</priority></url>\n')
    f.write('</urlset>\n')
with open('robots.txt', 'w') as f:
    f.write(f'User-agent: *\nAllow: /\nDisallow: /supabase/\nDisallow: /scripts/\n\nSitemap: {SITE}/sitemap.xml\n')
print(len(URLS) + 1, 'adresses dans le plan du site')

# ---------- Données structurées de la page d'accueil (index.html) ----------
src = open('js/views/home.js').read()
arr = src[src.index('const FAQ = ['):]
arr = arr[arr.index('['):arr.index('];') + 1]
HOME_FAQ = json.loads(subprocess.run(['node', '-e', f'console.log(JSON.stringify({arr}))'], capture_output=True, text=True, check=True).stdout)
LD = [
    {"@context": "https://schema.org", "@type": "EducationalOrganization", "@id": f"{SITE}/#org", "name": "Alkabirou", "url": f"{SITE}/",
     "logo": f"{SITE}/assets/icon-512.png", "image": f"{SITE}/assets/og-alluwa.jpg",
     "description": "Plateforme pour apprendre, réciter et mémoriser le Coran : récitation corrigée, écoute animée et cours en direct avec des enseignants vérifiés.",
     "slogan": "Apprendre. Réciter. Mémoriser.", "areaServed": ["SN", "FR", "BE", "CH", "CA", "CI", "ML", "GN", "MR", "GM"],
     "knowsLanguage": ["fr", "wo", "ar", "en", "ff"]},
    {"@context": "https://schema.org", "@type": "WebSite", "@id": f"{SITE}/#site", "name": "Alkabirou", "alternateName": "Alkabirou — le Coran en ligne",
     "url": f"{SITE}/", "inLanguage": "fr", "publisher": {"@id": f"{SITE}/#org"}},
    {"@context": "https://schema.org", "@type": "WebApplication", "name": "Alkabirou", "url": f"{SITE}/", "applicationCategory": "EducationalApplication",
     "operatingSystem": "iOS, Android, Windows, macOS (navigateur)", "offers": {"@type": "Offer", "price": "0", "priceCurrency": "EUR"},
     "featureList": ["Récitation de mémoire corrigée mot à mot", "Écoute animée des 114 sourates", "Cours en direct avec un enseignant vérifié", "Parcours guidés : lecture, tajwid, mémorisation", "Étude de l'Akhdari"]},
    faq_ld(HOME_FAQ),
]
block = '<!--seo:ld-->\n' + ''.join(f'<script type="application/ld+json">{json.dumps(j, ensure_ascii=False)}</script>\n' for j in LD) + '<!--/seo:ld-->'
idx = open('index.html').read()
idx = re.sub(r'<!--seo:ld-->.*?<!--/seo:ld-->', lambda m: block, idx, flags=re.S)
open('index.html', 'w').write(idx)
print('index.html : données structurées à jour')
