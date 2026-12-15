// Page d'accueil publique : ce que fait le site, pour qui, et comment commencer.
import { esc } from '../lib/dom.js';
import { goalList } from '../lib/path.js';

const ic = {
  video: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="14" height="12" rx="3"/><path d="M16 10l6-3v10l-6-3"/></svg>',
  book: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M4 19V5"/></svg>',
  shield: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  clock: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  heart: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z"/></svg>',
  game: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="7" width="18" height="11" rx="5"/><path d="M8 11v3M6.5 12.5h3M15 12h.01M17 14h.01"/></svg>',
  list: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/></svg>',
  wallet: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M16 12h2"/><path d="M3 9h18"/></svg>'
};

// Entre deux cours : ce que l'apprenant fait seul, guidé par le site.
const BETWEEN = [
  ['list', 'Le plan du jour', 'Chaque jour, deux ou trois choses simples à faire : une leçon, quelques versets, une révision.'],
  ['book', 'Des leçons intégrées', 'Apprendre à lire (qaïda nourania) et les règles du tajwid pas à pas, en écoutant chaque lettre. Et les chapitres de l\'Akhdari avec leur explication.'],
  ['clock', 'Des révisions au bon moment', 'Chaque sourate apprise revient juste avant d\'être oubliée : la muraja\'a est organisée pour vous.'],
  ['game', 'L\'écoute animée', 'Le texte suit la voix du récitateur mot à mot, avec la traduction et la mélodie de la voix.']
];

// Confiance : ce qui protège l'élève et respecte l'enseignant.
const TRUST = [
  ['shield', 'Enseignants vérifiés', 'Identité, références, test de récitation et de pédagogie. Les enseignants qui ont une ijaza sont signalés.'],
  ['video', 'Un cours en direct, simplement', 'L\'appel audio et le texte synchronisé sont sur la même page : rien à installer.'],
  ['heart', 'Des cours gratuits', 'Des enseignants bénévoles donnent des cours à 0 €, seul ou en petit groupe, pour que personne ne reste sans apprendre.'],
  ['wallet', 'Juste pour les enseignants', 'Chaque enseignant fixe son prix et garde 90 % de ce qu\'il gagne, versé par Wave, Orange Money ou virement.']
];

const FAQ = [
  ['Puis-je apprendre sans enseignant ?', 'Oui. Choisissez un parcours : le site vous guide avec les leçons, la mémorisation verset par verset, les révisions et l\'écoute animée. Vous ajoutez des cours avec un enseignant quand vous voulez.'],
  ['Comment se passe un cours ?', 'À l\'heure prévue, vous entrez dans la classe : l\'appel audio démarre et votre écran suit celui de l\'enseignant, qui souligne le verset, le mot ou la lettre. La vidéo est facultative.'],
  ['Qu\'est-ce que l\'Akhdari ?', 'Un court traité de fiqh malikite étudié depuis des siècles dans les daaras d\'Afrique de l\'Ouest : la purification, la prière et l\'oubli dans la prière. Le texte arabe complet est sur le site, avec une explication simple de chaque chapitre. Il s\'étudie avec un enseignant.'],
  ['Quelle langue parlent les enseignants ?', 'Chaque cours indique les langues parlées : français, wolof, arabe, anglais, pulaar… Vous choisissez un cours dans votre langue.'],
  ['Et le décalage horaire ?', 'Où que soit l\'enseignant, les horaires s\'affichent toujours à votre heure : aucun calcul à faire.'],
  ['Y a-t-il des cours gratuits ?', 'Oui. Dans la liste des cours, choisissez « Cours gratuits ». Ils sont donnés par des enseignants bénévoles, en tête-à-tête ou en petit groupe ouvert à tous.'],
  ['Combien coûte un cours payant ?', 'Chaque enseignant fixe son prix à l\'heure ; il s\'affiche avant de réserver. Un cours payant se fait toujours en tête-à-tête. Vous payez à la réservation, et vous êtes remboursé si vous annulez au moins 24 h avant. La plateforme garde 10 % du prix ; le reste va à l\'enseignant.'],
  ['Faut-il un abonnement ?', 'Non. Apprendre seul est gratuit, les cours gratuits aussi. Vous ne payez que les cours particuliers que vous réservez, un par un, sans engagement.']
];

/** Illustration : la tablette partagée, le verset de l'enseignant en bleu, celui de l'élève en doré, et la loupe. */
function heroArt() {
  return `<svg viewBox="0 0 520 440" width="100%" role="img" aria-label="Une tablette coranique partagée entre un enseignant à Dakar et un élève à Paris : le verset de l’enseignant en bleu, celui de l’élève en doré, et la loupe sur les lettres">
    <defs><linearGradient id="wd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1dfb6"/><stop offset="1" stop-color="#d9bd84"/></linearGradient></defs>
    <circle cx="260" cy="220" r="200" fill="#ffffff0d"/><circle cx="260" cy="220" r="140" fill="#ffffff0a"/>
    <path d="M70 200 C 150 80, 370 80, 450 200" stroke="#e0a526" stroke-width="2" stroke-dasharray="6 8" fill="none"/>
    <g transform="translate(170 60)">
      <rect x="6" y="10" width="180" height="300" rx="90" fill="#0006"/>
      <rect width="180" height="300" rx="90" fill="url(#wd)"/>
      <rect x="10" y="10" width="160" height="280" rx="80" fill="none" stroke="#b8955488" stroke-dasharray="4 5"/>
      <rect x="16" y="80" width="148" height="44" rx="10" fill="#2c6e9140" stroke="#2c6e91" stroke-width="2"/>
      <text x="90" y="110" text-anchor="middle" font-family="Amiri" font-size="23" fill="#3b2a10" direction="rtl">قُلْ هُوَ ٱللَّهُ أَحَدٌ</text>
      <rect x="22" y="130" width="136" height="40" rx="10" fill="#e0a52666" stroke="#e0a526" stroke-width="2"/>
      <text x="90" y="159" text-anchor="middle" font-family="Amiri" font-size="25" fill="#3b2a10" direction="rtl">ٱللَّهُ ٱلصَّمَدُ</text>
      <text x="90" y="206" text-anchor="middle" font-family="Amiri" font-size="22" fill="#3b2a10" direction="rtl">لَمْ يَلِدْ وَلَمْ يُولَدْ</text>
      <rect x="66" y="244" width="48" height="6" rx="3" fill="#b89554"/>
    </g>
    <g transform="translate(26 140)"><rect width="128" height="96" rx="16" fill="#0b3a2d" stroke="#2c6e91" stroke-width="2"/><circle cx="64" cy="40" r="17" fill="#c8553d"/><path d="M34 86c4-18 16-26 30-26s26 8 30 26" fill="#c8553d"/><g transform="translate(10 -23)"><rect width="6" height="13" fill="#00853f"/><rect x="6" width="6" height="13" fill="#fdef42"/><rect x="12" width="6" height="13" fill="#e31b23"/><path d="M9 4l.9 2.4h2.4l-2 1.5.8 2.4-2.1-1.5-2.1 1.5.8-2.4-2-1.5h2.4z" fill="#00853f"/></g><text x="34" y="-12" fill="#cfe6dd" font-family="Outfit" font-size="13">Dakar, 17:00</text></g>
    <g transform="translate(366 140)"><rect width="128" height="96" rx="16" fill="#0b3a2d" stroke="#e0a526" stroke-width="2"/><circle cx="64" cy="42" r="15" fill="#e0a526"/><path d="M38 86c4-15 14-22 26-22s22 7 26 22" fill="#e0a526"/><g transform="translate(10 -23)"><rect width="6" height="13" fill="#0055a4"/><rect x="6" width="6" height="13" fill="#fff"/><rect x="12" width="6" height="13" fill="#ef4135"/></g><text x="34" y="-12" fill="#cfe6dd" font-family="Outfit" font-size="13">Paris, 18:00</text></g>
    <g transform="translate(300 300)"><path d="M28 2l10 -12 10 12" fill="#fff8e8" stroke="#b89554" stroke-width="2"/><rect width="168" height="84" rx="14" fill="#fff8e8" stroke="#b89554" stroke-width="2"/>
      <text x="84" y="30" text-anchor="middle" font-family="Amiri" font-size="22" fill="#1d1508">ٱلصَّمَدُ</text>
      <rect x="12" y="42" width="40" height="32" rx="8" fill="#fff" stroke="#e6e1d5"/><rect x="64" y="42" width="40" height="32" rx="8" fill="#2c6e91"/><rect x="116" y="42" width="40" height="32" rx="8" fill="#fff" stroke="#e6e1d5"/>
      <text x="32" y="66" text-anchor="middle" font-family="Amiri" font-size="19" fill="#1d1508">دُ</text><text x="84" y="66" text-anchor="middle" font-family="Amiri" font-size="19" fill="#fff">مَ</text><text x="136" y="66" text-anchor="middle" font-family="Amiri" font-size="19" fill="#1d1508">صَّ</text></g>
    <g transform="translate(70 330)"><circle r="22" fill="#e0a526"/><path d="M0 -10l3 6.5 7 .8-5.2 4.8 1.4 7L0 5.8-6.2 9l1.4-7-5.2-4.8 7-.8z" fill="#0e4d3c"/></g>
  </svg>`;
}

const card = ([i, t, d]) => `<div class="feature"><span class="ic">${ic[i]}</span><div><h3>${esc(t)}</h3><p class="mut">${esc(d)}</p></div></div>`;

/** Aperçu fixe de la classe, avec les mêmes couleurs que la vraie : enseignant en bleu, élève en doré. */
function classPreview() {
  const w = (t, c = '') => `<span class="w ${c}">${t}</span>`;
  return `<div class="board home-board" role="img" aria-label="Aperçu de la classe : le verset de l’enseignant en bleu, celui de l’élève en doré, et la loupe sur un mot">
    <div class="who row" style="justify-content:space-between;direction:ltr;margin-bottom:6px;position:relative"><span><i class="dot t"></i> Enseignant</span><span><i class="dot p"></i> Élève</span></div>
    <div class="mushaf ar home-mushaf">
      <span class="ay cur">${w('قُلْ')} ${w('هُوَ')} ${w('ٱللَّهُ')} ${w('أَحَدٌ')} <span class="num">﴿١﴾</span></span>
      <span class="ay mine">${w('ٱللَّهُ')} ${w('ٱلصَّمَدُ', 'wsel')} <span class="num">﴿٢﴾</span></span>
      <span class="ay">${w('لَمْ')} ${w('يَلِدْ')} ${w('وَلَمْ')} ${w('يُولَدْ')} <span class="num">﴿٣﴾</span></span>
    </div>
    <div class="loupe home-loupe"><div class="loupe-head"><span>L'enseignant montre une lettre</span></div>
      <div class="loupe-word ar">ٱلصَّمَدُ</div>
      <div class="loupe-letters ar"><span class="lt">ٱ</span><span class="lt">ل</span><span class="lt">صَّ</span><span class="lt on">مَ</span><span class="lt">دُ</span></div></div>
  </div>`;
}

export default async function home(el, ctx) {
  el.className = '';
  const teachers = (await ctx.api.teachers().catch(() => [])).slice(0, 4);
  el.innerHTML = `
  <section class="hero"><div class="wrap in">
    <div>
      <p class="hero-k">Apprendre. Réciter. Mémoriser.</p>
      <h1>Le Coran, à la portée de tous : seul ou avec un enseignant, où que vous soyez.</h1>
      <p class="lead">Des enseignants vérifiés vous font lire et réciter en direct, verset par verset, depuis Dakar, Paris ou ailleurs, dans votre langue et à votre heure. Entre deux cours, avancez seul avec les leçons, la mémorisation guidée et l'écoute animée.</p>
      <div class="row" style="margin-top:22px">
        <a class="btn acc" href="#/enseignants">Choisir mon enseignant</a>
        <a class="btn ghost" href="#/inscription/adulte" style="color:#fff;border-color:#ffffff55">Apprendre seul</a>
        <a class="btn ghost" href="#/ecoute/112" style="color:#fff;border-color:#ffffff55">🎧 Écouter</a>
      </div>
      <p class="small" style="color:#bcd9cd;margin-top:16px">Gratuit pour apprendre · Cours gratuits avec des bénévoles · Cours particuliers au prix de l'enseignant</p>
    </div>
    <div class="art">${heroArt()}</div>
  </div></section>

  <section class="band"><div class="wrap">
    <h2>Deux façons d'apprendre</h2>
    <div class="choose" style="margin-top:18px">
      <div class="card choice main"><span class="choice-k">Recommandé · avec un enseignant vérifié</span><h3>Apprendre avec un enseignant</h3>
        <p class="mut">Choisissez un enseignant, touchez un créneau, confirmez. Le cours se fait ici, en direct : l'appel audio et le texte synchronisé sur la même page.</p>
        <a class="btn acc block" href="#/enseignants" style="margin-top:auto">Choisir mon enseignant</a></div>
      <div class="card choice"><span class="choice-k">Seul, à mon rythme</span><h3>Apprendre en autonomie</h3>
        <p class="mut">Choisissez un parcours (lire, tajwid, mémoriser, Akhdari…) : chaque jour, le site vous propose l'étape suivante. Leçons, mémorisation guidée, révisions et écoute animée.</p>
        <a class="btn ghost block" href="#/inscription/adulte" style="margin-top:auto">Commencer seul</a></div>
    </div>
    <p class="small mut" style="margin-top:12px">Vous enseignez le Coran, où que vous soyez ? <a href="#/inscription/enseignant">Rejoignez l'équipe</a>.</p>
  </div></section>

  <section class="band sand"><div class="wrap">
    <div class="grid g2" style="align-items:center;gap:32px">
      <div>
        <h2>Une classe comme au daara, à distance</h2>
        <ul class="home-list">
          <li><b>Le même texte sur les deux écrans.</b> L'enseignant souligne en <span class="tag-t">bleu</span> ; l'élève suit et peut montrer son propre verset en <span class="tag-p">doré</span>.</li>
          <li><b>Du verset à la lettre.</b> Un double toucher passe du verset au mot, puis à la lettre. La loupe s'ouvre à côté du mot, avec chaque lettre et ses voyelles.</li>
          <li><b>L'appel audio intégré.</b> Le micro s'active en entrant dans la classe, sans application à installer. La vidéo reste facultative.</li>
          <li><b>Un compte-rendu après chaque séance.</b> Versets maîtrisés, à revoir, erreurs de tajwid et devoirs pour la prochaine fois.</li>
          <li><b>L'écoute animée.</b> Entre deux cours, le texte suit la récitation mot à mot, avec la translittération, la traduction et la mélodie de la voix.</li>
        </ul>
        <a class="btn" href="#/ecoute/112" style="margin-top:16px">Essayer l'écoute animée</a>
      </div>
      ${classPreview()}
    </div>
  </div></section>

  <section class="band"><div class="wrap">
    <div class="grid g2" style="align-items:start;gap:32px">
      <div>
        <h2>Un parcours pour chacun</h2>
        <p class="mut" style="max-width:34em">On commence là où on en est. Les étapes du Coran se suivent dans l'ordre ; l'Akhdari s'étudie à tout moment, en plus. Chaque parcours a sa couleur, que l'on retrouve sur le site une fois choisi.</p>
        <p class="mut" style="max-width:34em">Le parcours se change à tout moment, et l'enseignant le voit avant chaque cours.</p>
        <a class="btn" href="#/inscription" style="margin-top:6px">Choisir mon parcours</a>
      </div>
      <div class="card">${goalList(null, 'list')}</div>
    </div>
  </div></section>

  <section class="band sand"><div class="wrap">
    <h2>Apprendre seul, guidé chaque jour</h2>
    <p class="mut" style="max-width:40em">Le site prend le relais de l'enseignant : chaque apprenant sait quoi faire aujourd'hui, en quelques minutes.</p>
    <div class="grid duo" style="margin-top:22px">${BETWEEN.map(card).join('')}</div>
  </div></section>

  <section class="band"><div class="wrap">
    <h2>Comment ça marche</h2>
    <div class="steps" style="margin-top:18px">
      <div><b class="n">1</b><h3>Créez votre compte</h3><p class="mut">Et choisissez ce que vous voulez apprendre.</p></div>
      <div><b class="n">2</b><h3>Choisissez un enseignant</h3><p class="mut">Gratuit ou payant, seul ou en groupe, dans votre langue. Les horaires s'affichent à votre heure.</p></div>
      <div><b class="n">3</b><h3>Suivez le cours en direct</h3><p class="mut">Le texte souligné sur la page, la visio en un bouton.</p></div>
      <div><b class="n">4</b><h3>Avancez chaque jour</h3><p class="mut">Le plan du jour, les leçons, les révisions et les progrès, au même endroit.</p></div>
    </div>
  </div></section>

  <section class="band sand"><div class="wrap">
    <div class="row between"><h2 style="margin:0">Quelques enseignants</h2><a href="#/enseignants">Voir tous les enseignants →</a></div>
    <div class="grid g4" style="margin-top:18px">
      ${teachers.map(t => `<div class="card"><div class="row"><span class="avatar" style="--c:${esc(t.color)};--s:48px">${esc(t.full_name.split(' ').slice(-2).map(w => w[0]).join(''))}</span><div><b>${esc(t.full_name)}</b><div class="small mut">${esc(t.city)} · ${t.years_experience} ans</div></div></div><div class="chips" style="margin-top:10px">${t.volunteer ? '<span class="chip ok">Cours gratuits</span>' : ''}${t.ijaza ? '<span class="chip ok">Ijaza</span>' : ''}${(t.subjects || []).includes('akhdari') ? '<span class="chip warn">Akhdari</span>' : ''}${(t.languages || []).slice(0, 2).map(l => `<span class="chip line">${esc(l)}</span>`).join('')}</div></div>`).join('')}
    </div>
    ${ctx.api.mode === 'demo' ? '<p class="small mut" style="margin-top:8px">Profils d\'exemple pendant la conception.</p>' : teachers.length ? '' : '<p class="mut" style="margin-top:8px">Nos premiers enseignants arrivent très bientôt.</p>'}
  </div></section>

  <section class="band"><div class="wrap">
    <h2>Gratuit pour apprendre</h2>
    <p class="mut">Alkabirou ne vous facture rien : leçons, écoute animée, mémorisation guidée et révisions sont gratuites. Chaque enseignant fixe lui-même ses cours.</p>
    <div class="grid g3" style="margin-top:18px">
      <div class="price"><b>Apprendre seul</b><span class="amt">0 €</span><span class="mut">Leçons, écoute animée, mémorisation guidée, récitation corrigée, révisions.</span><a class="btn ghost" href="#/parcours" style="margin-top:10px">Commencer</a></div>
      <div class="price on"><b>Cours gratuits</b><span class="amt">0 €</span><span class="mut">Donnés par des enseignants bénévoles, en tête-à-tête ou en petit groupe ouvert.</span><a class="btn" href="#/enseignants" style="margin-top:10px">Voir les cours</a></div>
      <div class="price"><b>Cours particuliers</b><span class="amt price-txt">Prix de l'enseignant</span><span class="mut">En tête-à-tête, au prix à l'heure fixé par l'enseignant. Annulation gratuite jusqu'à 24 h avant.</span><a class="btn ghost" href="#/enseignants" style="margin-top:10px">Choisir</a></div>
    </div>
  </div></section>

  <section class="band sand"><div class="wrap">
    <h2>En confiance</h2>
    <div class="grid duo" style="margin-top:18px">${TRUST.map(card).join('')}</div>
  </div></section>

  <section class="band"><div class="wrap" style="max-width:820px">
    <h2>Questions fréquentes</h2>
    <div class="list" style="margin-top:12px">
      ${FAQ.map(([q, a]) => `<details><summary style="cursor:pointer;font-weight:600;min-height:32px">${esc(q)}</summary><p class="mut" style="margin-top:8px">${esc(a)}</p></details>`).join('')}
    </div>
    <div class="card" style="margin-top:28px;text-align:center;background:var(--gd);color:#fff;border:0">
      <h2>Prêt à commencer ?</h2><p style="color:#d6ebe2">Créez votre compte en deux minutes : apprenez seul dès aujourd'hui, ou réservez un cours gratuit ou particulier.</p>
      <div class="row" style="justify-content:center"><a class="btn acc" href="#/inscription/adulte">Créer mon compte</a><a class="btn ghost" href="#/ecoute/112" style="color:#fff;border-color:#ffffff55">🎧 Écouter</a></div>
      <p class="small" style="color:#bcd9cd;margin:12px 0 0">Vous enseignez le Coran, où que vous soyez ? <a href="#/inscription/enseignant" style="color:#f4d27a">Rejoignez l'équipe</a></p>
    </div>
  </div></section>`;
}
