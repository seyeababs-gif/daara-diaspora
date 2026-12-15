// Page d'aide : comment ça marche, questions fréquentes, lexique.
import { $, esc } from '../lib/dom.js';
import { GLOSSARY, maybeTour } from '../lib/help.js';

const HOWTO = {
  parent: [
    ['Ajouter mon enfant', 'Accueil → « Ajouter ». Indiquez son prénom, son âge et son niveau.'],
    ['Choisir ce qu\'il apprend', '« Leçons » → « Changer de parcours » : apprendre à lire, le tajwid ou la mémorisation.'],
    ['Réserver un cours', '« Enseignants » → touchez un horaire sous l\'enseignant choisi → « Confirmer ». L\'horaire affiché est le vôtre.'],
    ['Rejoindre le cours', 'Le jour venu, touchez « Rejoindre » sur l\'accueil, puis « Ouvrir la visio ». Sur téléphone, l\'application Jitsi (gratuite) est conseillée. Autorisez la caméra et le micro.'],
    ['Pendant le cours', 'Ce que montre l\'enseignant est souligné en bleu (verset, mot ou lettre). Votre enfant touche le verset qu\'il récite : il est souligné en doré, et l\'enseignant le voit aussi. Le voyant vert « En direct » confirme la liaison.'],
    ['Suivre ses progrès', 'Après chaque cours, le compte-rendu de l\'enseignant apparaît sur l\'accueil. La carte de toutes les sourates est dans « Progression ».']
  ],
  student: [
    ['Commencer', 'L\'accueil affiche « Aujourd\'hui » : faites les lignes dans l\'ordre, une dizaine de minutes suffit.'],
    ['Changer d\'objectif', '« Mon parcours » → « Changer de parcours ».'],
    ['Réserver un cours', '« Enseignants » → touchez un horaire → « Confirmer ». Filtrez par enseignant ou enseignante si vous le souhaitez.'],
    ['Rejoindre le cours', 'Le jour venu, touchez « Rejoindre », puis « Ouvrir la visio ». Sur téléphone, l\'application Jitsi (gratuite) est conseillée. Autorisez la caméra et le micro.'],
    ['Pendant le cours', 'L\'enseignant souligne en bleu (verset, mot ou lettre). Touchez le verset que vous récitez : il apparaît en doré chez vous et chez l\'enseignant.'],
    ['Seul, entre les cours', 'Dans les leçons et les exercices, touchez un mot pour l\'agrandir et voir ses lettres une par une.'],
    ['Réviser', 'Quand une sourate revient dans « Réviser », récitez-la de mémoire puis dites honnêtement comment ça s\'est passé : la plateforme choisit la prochaine date.']
  ],
  teacher: [
    ['Proposer un cours', '« Profil » → « + Créer un cours » : gratuit ou payant (prix à l\'heure), langues, durée, tête-à-tête ou groupe ouvert, horaires (heure de Dakar) → « Publier le cours ».'],
    ['Donner le cours', '« Mes séances » → « Ouvrir ». Un toucher souligne en bleu ; un double toucher passe du verset au mot, puis à la lettre (dans la loupe), puis revient au verset. Les boutons Verset · Mot · Lettre font la même chose. L\'élève voit tout en direct ; son propre verset apparaît en doré.'],
    ['Noter', 'Notez le verset souligné : 1 = maîtrisé, 2 = à revoir, 3 = erreur de tajwid. Sur ordinateur, les flèches avancent d\'un verset, d\'un mot ou d\'une lettre.'],
    ['Terminer le cours', 'Écrivez quelques mots et les devoirs, choisissez l\'état de la sourate, puis « Envoyer et terminer ».'],
    ['Être payé', 'Vous recevez 90 % du prix de vos cours payants. « Mes séances » → « Demander le versement » (Wave, Orange Money, Free Money ou virement).']
  ]
};

const FAQ = [
  ['La vidéo ne marche pas', 'Utilisez Chrome ou Safari à jour, autorisez la caméra et le micro quand le navigateur le demande. Si besoin, touchez « Ouvrir dans un nouvel onglet ».'],
  ['Je n\'entends pas le récitateur', 'Vérifiez le volume et la connexion internet. Sur iPhone, désactivez le mode silencieux.'],
  ['Le texte du Coran ne s\'affiche pas', 'Il faut une connexion internet la première fois. Ensuite, les sourates déjà ouvertes restent disponibles.'],
  ['Mettre l\'application sur mon téléphone', 'Sur iPhone : bouton Partager → « Sur l\'écran d\'accueil ». Sur Android : menu ⋮ → « Installer l\'application ».'],
  ['Le texte est trop petit', '« Compte » → « Texte plus grand ». Dans la classe, les boutons A− et A+ changent la taille du Coran.'],
  ['L\'élève ne voit pas ce que je montre', 'Vérifiez le voyant en haut du Coran : il doit être vert « En direct » des deux côtés. Sinon, rechargez la page sur les deux appareils.'],
  ['Jitsi demande de se connecter', 'Sur le service gratuit, la première personne de la salle (l\'enseignant) se connecte avec un compte Google. Les autres attendent qu\'il arrive.']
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
