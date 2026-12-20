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
    ['Commencer', 'Accueil → « Seul, à mon rythme » → « ▶ Continuer ». Une étape à la fois ; une dizaine de minutes par jour suffit.'],
    ['Changer de parcours', 'Accueil → « Mon parcours » → « Changer » : lire le Coran, tajwid, mémorisation ou Al-Akhdari.'],
    ['Réserver un cours', '« Enseignants » → touchez un horaire → « Confirmer la réservation ». Couleurs : vert = gratuit, doré = payant, rouge = en direct (public), bleu = privé.'],
    ['Entrer en classe', 'Accueil → « Entrer en classe ». Le bouton s\'allume 15 minutes avant. Autorisez le micro : l\'appel se fait directement dans Alkabirou.'],
    ['Cours en direct', 'Vous entendez le professeur. Pour parler : « ✋ Lever la main », puis « Prendre la parole » quand il vous la donne.'],
    ['Pendant le cours', 'Ce que montre l\'enseignant est souligné en bleu. Touchez le verset que vous récitez : il apparaît en doré chez vous et chez lui.'],
    ['Réviser', 'Quand une sourate revient dans « Réviser », récitez-la de mémoire puis dites comment ça s\'est passé : la prochaine date est choisie pour vous.'],
    ['Défi mémorisation', '« Réciter » → « 🎲 Défi mémorisation » : un verset est tiré au hasard (dans le Juz Amma, le Coran entier ou une sourate). Vous l\'entendez et le lisez, puis vous récitez la suite de mémoire. Le récitateur vous corrige, chaque manche est notée sur 100, et votre meilleur score est gardé.'],
    ['Réciter de mémoire', '« Apprendre » → « Réciter » : récitez à voix haute, le texte apparaît au fur et à mesure. Si un mot est oublié ou faux, ou si vous bloquez, le récitateur vous dit le mot juste (option « Le récitateur me corrige »).'],
    ['Donner votre avis', 'Après un cours, l\'accueil vous propose de noter l\'enseignant. Votre avis aide les autres élèves à choisir.']
  ],
  teacher: [
    ['Faire valider votre profil', 'Après l\'inscription, l\'équipe vérifie votre identité. Votre profil et vos cours deviennent visibles des élèves ensuite.'],
    ['Proposer un cours', '« Mes cours » → « + Créer un cours » : gratuit ou payant (prix à l\'heure), langues, durée, tête-à-tête ou en direct, horaires (dans votre fuseau horaire).'],
    ['Donner le cours', '« Séances » → « Entrer en classe ». Un toucher souligne en bleu ; un double toucher passe du verset au mot, puis à la lettre.'],
    ['Cours en direct', 'La barre « Prise de parole » montre les mains levées dans l\'ordre : « Donner la parole » (5 personnes au plus), ✕ pour la reprendre.'],
    ['Noter', 'Notez le verset souligné : 1 = maîtrisé, 2 = à revoir, 3 = erreur de tajwid.'],
    ['Terminer le cours', 'Écrivez quelques mots et les devoirs, choisissez l\'état de la sourate, puis « Envoyer et terminer ».'],
    ['Être payé', 'Vous recevez 90 % du prix de vos cours payants. « Séances » → « Demander le versement » (Wave, Orange Money, Free Money ou virement).']
  ]
};

const FAQ = [
  ['Je n\'entends pas / l\'appel ne marche pas', 'Autorisez le micro quand le navigateur le demande (Chrome ou Safari à jour). En classe : « ⋯ Un souci de son ou de connexion ? » → « Je n\'entends pas ». En dernier recours : « Visio de secours ».'],
  ['Je n\'entends pas le récitateur', 'Vérifiez le volume et la connexion internet. Sur iPhone, désactivez le mode silencieux.'],
  ['Le texte du Coran ne s\'affiche pas', 'Il faut une connexion internet la première fois. Ensuite, les sourates déjà ouvertes restent disponibles.'],
  ['Mettre Alkabirou sur mon téléphone', 'Sur iPhone : bouton Partager → « Sur l\'écran d\'accueil ». Sur Android : menu ⋮ → « Installer l\'application ».'],
  ['Le texte est trop petit', '« Compte » → « Texte plus grand ». En classe, les boutons A− et A+ changent la taille du Coran.'],
  ['L\'élève ne voit pas ce que je montre', 'Le voyant de l\'appel doit être vert des deux côtés. Sinon, rechargez la page sur les deux appareils.'],
  ['Mot de passe oublié', '« Se connecter » → « Mot de passe oublié ? » : un lien vous est envoyé par e-mail.']
];

export default async function help(el, ctx) {
  const role = ctx.me?.role === 'teacher' ? 'teacher' : ctx.me?.role === 'parent' && ctx.CONFIG.KIDS ? 'parent' : 'student';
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
