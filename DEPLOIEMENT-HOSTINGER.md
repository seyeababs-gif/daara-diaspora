# Mettre Daara Diaspora en ligne sur Hostinger

Le site n'a besoin ni de PHP, ni de Node.js, ni de base de données chez Hostinger : ce sont des fichiers statiques. N'importe quelle offre d'hébergement web Hostinger convient.

## 1. Préparer le site dans hPanel

1. **hPanel → Sites web** : ajoutez votre domaine (ou utilisez le domaine temporaire fourni).
2. **Sécurité → SSL** : vérifiez que le certificat SSL gratuit est **actif**. C'est indispensable : la visio, le micro (enregistrement des récitations) et l'installation sur téléphone ne fonctionnent qu'en HTTPS. Le fichier `.htaccess` du projet redirige ensuite automatiquement vers `https://`.
3. **Gestionnaire de fichiers** : le dossier `public_html` doit être **vide**, sinon le déploiement Git échoue. Supprimez le fichier `default.php` (ou `index.php`) que Hostinger crée au départ.

## 2. Relier GitHub

Deux chemins possibles dans Hostinger. Le premier est le plus simple ; le second fonctionne aussi si vous êtes passé par l'assistant « application Node.js ».

### Chemin A (recommandé) : site web classique + Git

1. **hPanel → Sites web → Tableau de bord du site → Avancé → Git**.
2. Cliquez sur **Continuer avec GitHub**, autorisez l'application Hostinger sur votre compte (au minimum sur le dépôt `daara-diaspora`).
3. Choisissez le dépôt **seyeababs-gif/daara-diaspora**, branche **main**, dossier **public_html** (racine du site).
4. Cliquez sur **Deploy**.

Le déploiement automatique est activé par défaut : chaque modification poussée sur `main` met le site à jour toute seule.

### Chemin B : assistant « Application Node.js »

Si Hostinger vous propose d'importer un dépôt pour une application Node.js, le projet contient un `package.json` prévu pour ça :

- **Framework** : Autre / Other
- **Commande d'installation** : `npm install` (rien n'est téléchargé, le projet n'a aucune dépendance)
- **Commande de build** : `npm run build`
- **Dossier de sortie** : `dist`
- **Commande de démarrage** (si on vous la demande) : `npm start`
- **Version de Node** : 18 ou plus

Avec ce chemin, c'est Hostinger qui sert les fichiers : le `.htaccess` peut ne pas être pris en compte. Activez alors le SSL et la redirection HTTPS depuis hPanel.

> Déployez à la **racine du domaine** (`public_html`), pas dans un sous-dossier : la page d'erreur 404 est prévue pour la racine. Pour un sous-domaine (par exemple `app.votredomaine.com`), créez d'abord le sous-domaine dans hPanel, puis déployez dans son dossier.

## 3. Vérifier après la mise en ligne

Ouvrez votre site et contrôlez :

- [ ] `http://votredomaine.com` redirige bien vers `https://votredomaine.com`
- [ ] la page d'accueil s'affiche avec les polices et la tablette en bois
- [ ] « Connexion » puis « Parent » ouvre le tableau de bord de démonstration
- [ ] la classe virtuelle affiche le texte du Coran (Al-Fatiha au moins) et le bouton « Écouter » lit l'audio
- [ ] « Démarrer la visio » ouvre la salle Jitsi et demande l'accès à la caméra
- [ ] `https://votredomaine.com/README.md` et `https://votredomaine.com/supabase/` renvoient une page « introuvable » (fichiers internes protégés)
- [ ] sur téléphone, le menu du navigateur propose « Ajouter à l'écran d'accueil »

## Ce que fait le fichier `.htaccess`

- force le HTTPS et active HSTS ;
- bloque l'accès public aux fichiers internes (`.git`, `.github`, `supabase/`, fichiers `.md` et `.sql`) ;
- ajoute les en-têtes de sécurité, dont une politique de contenu (CSP) qui n'autorise que les services utilisés : polices Google, jsDelivr (bibliothèque Supabase), alquran.cloud (texte), audio des récitateurs, Supabase, Jitsi ;
- autorise la caméra et le micro pour la page et pour la visio ;
- règle le cache : le navigateur revérifie le code à chaque visite, donc chaque mise à jour est visible immédiatement ;
- compresse les fichiers texte.

**Si vous ajoutez un service** (autre serveur vidéo, outil de statistiques, chat…), ajoutez son adresse dans la ligne `Content-Security-Policy` du `.htaccess`, sinon le navigateur le bloquera.

## Passer en mode réel

Le site démarre en mode démonstration. Pour de vrais comptes, suivez la section « Passer en production avec Supabase » du `README.md`, puis renseignez `SUPABASE_URL` et `SUPABASE_ANON_KEY` dans `js/config.js` et poussez sur GitHub : Hostinger redéploie automatiquement.

Dans Supabase, **Authentication → URL Configuration**, mettez votre domaine Hostinger comme « Site URL », sinon les liens de confirmation d'e-mail renverront au mauvais endroit.

## Et GitHub Pages ?

La copie sur `seyeababs-gif.github.io/daara-diaspora` continue de se mettre à jour. Vous pouvez la garder comme site de test, ou la désactiver dans **GitHub → Settings → Pages**.
