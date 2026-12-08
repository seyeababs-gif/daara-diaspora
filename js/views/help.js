// Page d'aide : comment ça marche, questions fréquentes, lexique.
import { $, esc } from '../lib/dom.js';
import { GLOSSARY, maybeTour } from '../lib/help.js';

const HOWTO = {
  parent: [
    ['Ajouter mon enfant', 'Accueil → « Ajouter ». Indiquez son prénom, son âge et son niveau.'],
    ['Choisir ce qu\'il apprend', '« Leçons » → « Changer de parcours » : apprendre à lire, le tajwid ou la mémorisation.'],
    ['Réserver un cours', '« Enseignants » → touchez un horaire sous l\'enseignant choisi → « Confirmer ». L\'horaire affiché est le vôtre.'],
    ['Rejoindre le cours', 'Le jour venu, touchez « Rejoindre » sur l\'accueil, puis « Démarrer la visio ». Autorisez la caméra et le micro.'],
    ['Suivre ses progrès', 'Après chaque cours, le compte-rendu de l\'enseignant apparaît sur l\'accueil. La carte de toutes les sourates est dans « Progression ».']
  ],
  student: [
    ['Commencer', 'L\'accueil affiche « Aujourd\'hui » : faites les lignes dans l\'ordre, une dizaine de minutes suffit.'],
    ['Changer d\'objectif', '« Mon parcours » → « Changer de parcours ».'],
    ['Réserver un cours', '« Enseignants » → touchez un horaire → « Confirmer ». Filtrez par enseignant ou enseignante si vous le souhaitez.'],
    ['Rejoindre le cours', 'Le jour venu, touchez « Rejoindre », puis « Démarrer la visio ». Autorisez la caméra et le micro.'],
    ['Réviser', 'Quand une sourate revient dans « Réviser », récitez-la de mémoire puis dites honnêtement comment ça s\'est passé : la plateforme choisit la prochaine date.']
  ],
  teacher: [
    ['Ouvrir mes créneaux', '« Mon profil » → touchez les cases de la grille (heure de Dakar) → « Enregistrer ».'],
    ['Donner le cours', '« Mes séances » → « Ouvrir ». Touchez un verset pour le montrer, notez-le avec 1, 2 ou 3.'],
    ['Terminer le cours', 'Écrivez quelques mots et les devoirs, choisissez l\'état de la sourate, puis « Envoyer et terminer ».'],
    ['Être payé', '« Mes séances » → « Demander le versement » (Wave, Orange Money, Free Money ou virement).']
  ]
};

const FAQ = [
  ['La vidéo ne marche pas', 'Utilisez Chrome ou Safari à jour, autorisez la caméra et le micro quand le navigateur le demande. Si besoin, touchez « Ouvrir dans un nouvel onglet ».'],
  ['Je n\'entends pas le récitateur', 'Vérifiez le volume et la connexion internet. Sur iPhone, désactivez le mode silencieux.'],
  ['Le texte du Coran ne s\'affiche pas', 'Il faut une connexion internet la première fois. Ensuite, les sourates déjà ouvertes restent disponibles.'],
  ['Mettre l\'application sur mon téléphone', 'Sur iPhone : bouton Partager → « Sur l\'écran d\'accueil ». Sur Android : menu ⋮ → « Installer l\'application ».'],
  ['Le texte est trop petit', '« Compte » → « Texte plus grand ».']
];

export default async function help(el, ctx) {
  const role = ctx.me?.role === 'teacher' ? 'teacher' : ctx.me?.role === 'student' ? 'student' : 'parent';
  el.innerHTML = `
  <div class="page-head"><div><h2>Aide</h2><p class="mut">Tout ce qu'il faut savoir, en quelques lignes.</p></div>
    ${ctx.me && ctx.me.role !== 'admin' ? '<button class="btn ghost" id="tour">Revoir le guide de bienvenue</button>' : ''}</div>
  <div class="grid g2">
    <div class="card"><h3>Comment faire</h3>
      <ol class="todo plain">${HOWTO[role].map(([t, d], i) => `<li><span class="n">${i + 1}</span><span class="t"><b>${esc(t)}</b><small>${esc(d)}</small></span></li>`).join('')}</ol></div>
    <div class="stack">
      <div class="card"><h3>Un souci ?</h3><div class="list">${FAQ.map(([q, a]) => `<details><summary style="cursor:pointer;font-weight:600;min-height:32px">${esc(q)}</summary><p class="mut" style="margin:6px 0 0">${esc(a)}</p></details>`).join('')}</div></div>
      <div class="card"><h3>Les mots à connaître</h3><div class="list">${GLOSSARY.map(([t, d]) => `<div><b>${esc(t)}</b><p class="small mut" style="margin:2px 0 0">${esc(d)}</p></div>`).join('')}</div></div>
    </div>
  </div>`;
  $('#tour', el)?.addEventListener('click', () => maybeTour(ctx.me.role, true));
}
