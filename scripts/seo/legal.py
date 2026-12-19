# Politique de confidentialité d'Alkabirou (page statique /confidentialite/). Utilisé par build.py.
CONTACT = 'contact@alkabirou.com'
MAIL = f'<a href="mailto:{CONTACT}">{CONTACT}</a>'

PRIV = [
    ('Qui sommes-nous ?',
     f"<p>Alkabirou (alkabirou.com) est une plateforme pour apprendre, réciter et mémoriser le Coran, seul ou avec un enseignant. "
     f"Pour toute question sur vos données, écrivez-nous à {MAIL}.</p>"),
    ('Les données que nous recueillons',
     "<ul>"
     "<li><b>Votre compte</b> : nom, adresse e-mail, mot de passe (enregistré sous forme chiffrée : nous ne le connaissons pas), "
     "fuseau horaire, rôle (élève ou enseignant) et objectif d'apprentissage. Si vous vous connectez avec Google, "
     "nous recevons seulement votre nom et votre adresse e-mail.</li>"
     "<li><b>Votre apprentissage</b> : leçons suivies, sourates en mémorisation et révisions, étoiles et régularité.</li>"
     "<li><b>Vos cours</b> : réservations, comptes-rendus et évaluations laissés par l'enseignant, avis que vous publiez, signalements.</li>"
     "<li><b>Les enregistrements que vous choisissez d'envoyer</b> à votre enseignant, s'il y a lieu.</li>"
     "<li><b>Pour les enseignants</b> : ville, présentation, langues, expérience, disponibilités, pièce d'identité fournie pour la "
     "vérification, et moyen de paiement (Wave, Orange Money ou virement) pour recevoir leurs gains.</li>"
     "</ul>"),
    ('Le microphone et la caméra',
     "<p><b>Réciter</b> : votre voix est analysée <b>directement sur votre appareil</b>, dans le navigateur. Elle n'est ni envoyée "
     "ni enregistrée sur nos serveurs. Si vous touchez « Télécharger mon enregistrement », le fichier est gardé sur votre appareil uniquement.</p>"
     "<p><b>Cours en direct</b> : le son (et la vidéo, si vous l'activez) passe en direct entre les participants, au besoin par un "
     "relais de Cloudflare. Les cours ne sont pas enregistrés.</p>"),
    ('Pourquoi nous les utilisons',
     "<ul><li>Créer et sécuriser votre compte, vous connecter.</li>"
     "<li>Vous proposer vos leçons et vos révisions, et suivre vos progrès.</li>"
     "<li>Organiser les cours entre élèves et enseignants, et vérifier les enseignants pour la sécurité des élèves.</li>"
     "<li>Vous envoyer les e-mails nécessaires : confirmation d'inscription, mot de passe oublié.</li></ul>"
     "<p>Nous ne vendons pas vos données, nous n'affichons aucune publicité et il n'y a aucun traceur publicitaire sur le site.</p>"),
    ('Avec qui elles sont partagées',
     "<p>Seulement avec les services qui font fonctionner Alkabirou, chacun pour son rôle :</p>"
     "<ul><li><b>Supabase</b> : base de données et comptes, hébergés en Irlande (Union européenne).</li>"
     "<li><b>Hostinger</b> : hébergement du site.</li>"
     "<li><b>Resend</b> : envoi des e-mails de compte.</li>"
     "<li><b>Cloudflare</b> : relais audio des cours en direct.</li>"
     "<li><b>Google</b> : connexion avec Google si vous la choisissez, et polices d'écriture.</li>"
     "<li><b>quran.com, everyayah.com, tilawa.dev</b> : texte du Coran, récitations et modèle de reconnaissance, téléchargés par votre navigateur.</li></ul>"
     "<p>Votre enseignant voit votre nom, votre objectif et vos progrès pour les cours que vous réservez avec lui. "
     "Les avis publiés sont visibles de tous, avec le prénom de leur auteur.</p>"),
    ('Stockage sur votre appareil',
     "<p>Le site garde sur votre appareil (stockage local du navigateur) votre session de connexion et vos préférences : langue, "
     "récitateur, écriture, réglages de Réciter. Ce ne sont pas des cookies publicitaires.</p>"),
    ('Combien de temps',
     f"<p>Vos données sont gardées tant que votre compte existe. Si vous demandez la suppression de votre compte à {MAIL}, "
     "il est supprimé avec vos données sous 30 jours, sauf ce que la loi nous oblige à conserver (par exemple les traces des paiements).</p>"),
    ('Les enfants',
     "<p>Les enfants de moins de 15 ans utilisent Alkabirou avec l'accord et sous la responsabilité d'un parent. "
     "Les cours ne sont pas enregistrés et chaque enseignant est vérifié avant d'apparaître sur le site.</p>"),
    ('Vos droits',
     f"<p>Vous pouvez à tout moment accéder à vos données, les corriger, les faire supprimer, en demander une copie ou vous opposer "
     f"à leur utilisation : écrivez à {MAIL}. Nous répondons sous un mois. Si vous estimez que vos droits ne sont pas respectés, "
     "vous pouvez saisir la CNIL (cnil.fr) ou l'autorité de protection des données de votre pays.</p>"),
]


def build(page, crumbs, e, today):
    body = ('<nav class="seo-bc small"><a href="{up}">Accueil</a> › Confidentialité</nav>'
            '<header class="seo-head"><h1>Politique de confidentialité</h1>'
            '<p class="lead">Nous recueillons le moins de données possible, uniquement pour vous faire apprendre et organiser vos cours. '
            'Votre voix, quand vous récitez, reste sur votre appareil.</p>'
            f'<p class="small mut">Mise à jour : {today}</p></header>'
            '<div class="seo-legal">' + ''.join(f'<section><h2>{e(t)}</h2>{b}</section>' for t, b in PRIV) + '</div>')
    page('confidentialite/', 'Politique de confidentialité | Alkabirou',
         "Comment Alkabirou protège vos données : ce qui est recueilli, pourquoi, avec qui c'est partagé, et vos droits.",
         body, [crumbs(('Accueil', ''), ('Confidentialité', 'confidentialite/'))], '0.3')
