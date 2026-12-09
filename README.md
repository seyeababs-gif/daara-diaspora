# Daara Diaspora

Plateforme d'apprentissage du Coran en ligne pour les enfants de la diaspora, avec des enseignants vérifiés qui vivent au Sénégal.

## Ce que fait la plateforme

**Pour les familles**
- Profils des enfants (âge, niveau, couleur), plusieurs enfants par compte
- Catalogue d'enseignants filtrable (spécialité, langue, enseignant ou enseignante, ijaza)
- Réservation de créneaux affichés à l'heure de la famille, avec l'heure de Dakar à côté
- Tableau de bord : prochain cours, objectif de la semaine, comptes-rendus et devoirs, révisions du jour
- Formules d'abonnement (paiement via Stripe Payment Links)
- Signalement d'un problème à l'équipe

**Simple à utiliser**
- Sur l'accueil, « Aujourd'hui » : trois actions dans l'ordre (leçon du jour, révisions, prochain cours), un seul toucher pour commencer
- Guide de bienvenue à la première connexion, page Aide (comment faire, problèmes fréquents) et lexique des mots comme tajwid, hifz ou ijaza, accessible par les boutons « ? »
- Barre d'onglets en bas de l'écran sur téléphone, comme une application
- Option « Texte plus grand » dans le compte

**Des cours intégrés qui suivent le parcours choisi**
- **Apprendre à lire** : 15 leçons inspirées de la qaïda nourania. Les 28 lettres avec leur prononciation, les formes attachées, les voyelles, le soukoun, la chadda, le tanwīn, les voyelles longues, les mots d'Al-Fatiha, puis la lecture d'Al-Fatiha avec le récitateur
- **Le tajwid** : 6 leçons (lettres solaires et lunaires, nūn et mīm sākin, ghunna et qalqala, madd, lām d'Allah), chacune avec des exemples tirés du Coran à écouter
- **Mémorisation** (Juz Amma, sourates essentielles, ijaza) : les sourates du parcours dans l'ordre et une mémorisation guidée verset par verset (écouter, lire, réciter de mémoire, enchaîner)
- Dans la lecture d'Al-Fatiha, « Écoute et répète » et la mémorisation guidée, toucher un mot ouvre la loupe de ses lettres (en doré)
- Chaque leçon : cartes à découvrir, exercice généré, 70 % pour la valider ; l'enseignant voit les leçons réussies

**Pour les adultes**
- Compte « élève adulte » : l'adulte s'inscrit et réserve pour lui-même
- Cinq parcours : apprendre à lire, perfectionner son tajwid, mémoriser le Juz Amma, les sourates essentielles (Al-Kahf, Ya-Sin, Ar-Rahman, Al-Waqi'a, Al-Mulk…), viser une ijaza
- Tableau de bord sobre : avancement du parcours, révisions, retours de l'enseignant, exercices
- Formules dédiées, filtre « cours pour adultes » et choix d'un enseignant ou d'une enseignante
- Les enseignants indiquent s'ils enseignent aux enfants, aux adultes ou aux deux

**Enseignants bénévoles**
- Un enseignant peut choisir d'enseigner bénévolement : ses cours sont gratuits pour les familles et ne donnent pas lieu à versement
- Badge « Bénévole · cours gratuits » et filtre « Cours gratuits » dans la liste des enseignants
- Pour partager les bénévoles, 2 cours gratuits à venir maximum par élève (réglable dans `js/config.js`, et dans `0004_volunteers.sql` côté base)

**La classe virtuelle**
- Visioconférence Jitsi intégrée à la page
- Mushaf partagé en temps réel. Une couleur par personne, la même sur les deux écrans : l'enseignant en bleu, l'élève en doré
- L'enseignant souligne un verset, un mot ou une lettre : un toucher déplace, un double toucher passe de verset à mot, de mot à lettre, puis revient au verset (ou boutons Verset · Mot · Lettre). Une loupe montre le mot en grand et ses lettres avec leurs voyelles
- L'élève souligne son propre verset (celui qu'il récite), indépendamment de l'enseignant
- Voyant « En direct » ; synchronisation robuste (renvoi de l'état toutes les 3 secondes, reprise après mise en veille du téléphone)
- Évaluation verset par verset (maîtrisé, à revoir, erreur de tajwid) avec raccourcis clavier
- Mode « masquer le texte » pour réciter de mémoire, taille du texte réglable
- Écoute d'un récitateur verset par verset avec répétitions (Al-Husary en mode enseignant, Alafasy, Al-Minshawi)
- Compte-rendu aux parents, devoirs et mise à jour de la progression en fin de cours

**Suivi de la mémorisation**
- Carte des 114 sourates (Juz Amma, Juz Tabarak, puis le reste du Coran)
- Révisions espacées (muraja'a) : chaque sourate revient au bon moment selon la qualité de la récitation
- Détail des évaluations verset par verset pour chaque sourate

**Espace enfant (ludique)**
- Étoiles, série de jours, niveaux (de la graine au grand baobab), 10 badges
- Trois quêtes par jour
- Jeux : « Écoute et répète », « Remets dans l'ordre », « Le verset suivant », « Enregistre-toi » (la récitation est envoyée à l'enseignant)

**Pour les enseignants**
- Planning à l'heure de Dakar, élèves suivis, récitations à écouter et à corriger
- Grille de disponibilités hebdomadaires
- Revenus en FCFA et demandes de versement (Wave, Orange Money, Free Money, virement)

**Pour l'équipe**
- Validation des candidatures d'enseignants, suspension
- Versements à effectuer, signalements de sécurité, activité

**Protection de l'enfant** : un enseignant n'accède qu'aux enfants qu'il a en cours, il n'existe aucune messagerie privée enseignant–enfant, un enseignant ne peut pas valider son propre profil, et les fichiers audio sont privés. Ces règles sont appliquées par la base de données (Row Level Security), pas seulement par l'interface.

## Phase de conception (accès libre)

Pour l'instant, `DESIGN_MODE: true` dans `js/config.js` : pas de mot de passe ni d'inscription. Sur « Entrer », chacun choisit son espace (parent, élève adulte, enseignant, équipe) et découvre la plateforme avec des données d'exemple gardées dans son navigateur. Le bouton « Changer d'espace » de la bande jaune permet de passer d'un rôle à l'autre.

Une fois le fonctionnement validé, passez `DESIGN_MODE` à `false` : les vrais comptes Supabase (déjà installés et testés) prennent le relais.

## Essayer tout de suite (mode démonstration)

Sans clés Supabase, l'application tourne en mode démonstration. Avec les clés, la démonstration reste accessible par le bouton « Essayer la démonstration » de la page de connexion : les données d'exemple sont stockées dans le navigateur. Sur la page de connexion, les boutons « Parent », « Élève adulte », « Enseignant » et « Administrateur » ouvrent chaque espace.

En local :

```bash
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

Il n'y a aucune étape de compilation : HTML, CSS et JavaScript (modules ES) servis tels quels.

## Mise en ligne sur Hostinger

Voir le guide pas à pas : [DEPLOIEMENT-HOSTINGER.md](DEPLOIEMENT-HOSTINGER.md). Le fichier `.htaccess` fourni règle HTTPS, sécurité et cache.

## Mise en ligne avec GitHub Pages

1. Dans le dépôt GitHub : **Settings → Pages → Source : GitHub Actions**.
2. Chaque `git push` sur `main` déploie le site (fichier `.github/workflows/pages.yml`).
3. L'adresse sera `https://<votre-compte>.github.io/daara-diaspora/`.

Netlify, Vercel ou Cloudflare Pages fonctionnent aussi : publiez simplement le dossier racine.

## Passer en production avec Supabase

1. Créez un projet sur [supabase.com](https://supabase.com).
2. Dans **SQL Editor**, exécutez dans l'ordre `supabase/migrations/0001_init.sql` (tables, sécurité, stockage, temps réel) puis `0002_adults.sql` (élèves adultes) `0003_lessons.sql` (suivi des leçons) et `0004_volunteers.sql` (enseignants bénévoles).
3. Dans **Authentication → URL Configuration**, ajoutez l'adresse de votre site.
4. Dans `js/config.js`, renseignez `SUPABASE_URL` et `SUPABASE_ANON_KEY` (la clé publique « anon », jamais la clé `service_role`).
5. Créez votre compte, puis faites-vous administrateur dans le SQL Editor :
   ```sql
   update profiles set role = 'admin' where id = (select id from auth.users where email = 'vous@exemple.com');
   ```
6. Les enseignants s'inscrivent avec « Je suis un enseignant », puis vous validez leur profil dans l'espace Administration après l'entretien.

## Paiements

- **Familles** : créez un Payment Link Stripe (abonnement mensuel) par formule et collez les liens dans `STRIPE_LINKS` de `js/config.js`. Pour activer automatiquement l'abonnement après paiement, ajoutez une Edge Function Supabase qui reçoit le webhook Stripe `checkout.session.completed` et met à jour la table `subscriptions` (le `client_reference_id` contient l'identifiant du parent).
- **Enseignants** : les demandes de versement arrivent dans l'espace Administration. Le versement se fait ensuite depuis votre compte Wave Business ou Orange Money, puis vous cliquez sur « Marquer versé ».

## Visioconférence et enregistrement

L'application utilise par défaut le serveur public `meet.jit.si`, qui convient pour tester. Pour la production :
- utilisez **8x8 JaaS** (Jitsi as a Service) ou votre propre serveur Jitsi, et changez `JITSI_DOMAIN` dans `js/config.js` ;
- pour enregistrer les séances (recommandé pour la sécurité des enfants), activez Jibri ou l'enregistrement JaaS, puis passez `RECORDING: true` dans `js/config.js`. Tant que ce réglage vaut `false`, l'application n'affiche jamais que la séance est enregistrée.

## Sources du texte et de l'audio

- Texte coranique (écriture uthmani) : API publique [alquran.cloud](https://alquran.cloud), mis en cache sur l'appareil. Al-Fatiha, Al-Ikhlas, Al-Falaq et An-Nas sont inclus pour fonctionner hors ligne.
- Récitations verset par verset : [everyayah.com](https://everyayah.com).

Faites relire le texte affiché par un enseignant avant le lancement.

## Organisation du code

```
index.html               page unique
css/app.css              styles (clair et sombre, mobile d'abord)
js/config.js             réglages (Supabase, Jitsi, Stripe, tarifs)
js/main.js               routeur et menus selon le rôle
js/store.js              données : mode démo et Supabase, même interface
js/lib/                  outils (interface, fuseaux horaires, révisions espacées, récompenses)
js/data/                 sourates et accès au texte et à l'audio du Coran
js/views/                une page par fichier
supabase/migrations/     schéma de la base et règles de sécurité
sw.js, manifest          application installable sur téléphone (PWA)
```

## Prochaines étapes conseillées

- Rappels par e-mail ou WhatsApp avant chaque cours (Edge Function planifiée)
- Webhook Stripe pour activer automatiquement les abonnements
- Traduction de l'interface en anglais et en wolof
- Application mobile (la PWA s'installe déjà depuis le navigateur)
- Cours en petit groupe pour les adultes (plusieurs élèves par séance, tarif réduit)
