// Page d'accueil publique.
import { esc } from '../lib/dom.js';
import { PLANS, PLANS_ADULT, GOALS } from '../config.js';

const ic = {
  video: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="14" height="12" rx="3"/><path d="M16 10l6-3v10l-6-3"/></svg>',
  book: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M4 19V5"/></svg>',
  shield: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  clock: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  star: '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.8 5.8 21l1.4-7L2 9.3l7-.8z"/></svg>',
  wallet: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="6" width="18" height="13" rx="3"/><path d="M16 12h2"/><path d="M3 9h18"/></svg>'
};

const FEATURES = [
  ['video', 'Cours en direct, en tête-à-tête', "Visioconférence intégrée, sans application à installer. Le parent peut rejoindre la séance à tout moment."],
  ['book', 'Un mushaf partagé', "L'enseignant montre le verset à réciter, l'écoute et note chaque verset : maîtrisé, à revoir ou erreur de tajwid."],
  ['clock', 'Révisions intelligentes', "Chaque sourate apprise revient au bon moment pour ne jamais être oubliée : c'est la muraja'a, organisée automatiquement."],
  ['star', 'Un espace enfant ludique', 'Étoiles, badges, un baobab qui grandit, et des jeux pour apprendre l\'ordre des versets entre deux cours.'],
  ['shield', 'Sécurité de l\'enfant', 'Enseignants à identité vérifiée, parent libre d\'assister à chaque séance, aucun message privé entre enseignant et enfant.'],
  ['wallet', 'Juste pour les enseignants', 'Les enseignants au Sénégal sont payés chaque mois par Wave ou Orange Money, en FCFA.']
];

const FAQ = [
  ["À partir de quel âge ?", "Dès 5 ans pour l'alphabet et la qaïda. Les séances durent 45 minutes, avec des pauses et des jeux pour les plus jeunes."],
  ["Quelle langue parlent les enseignants ?", "Le français et le wolof pour la plupart, certains aussi le pulaar, l'anglais ou l'arabe. Vous filtrez selon la langue de votre enfant."],
  ["Et le décalage horaire ?", "Le Sénégal est à l'heure GMT toute l'année : une ou deux heures d'écart avec l'Europe. Les créneaux s'affichent toujours à votre heure."],
  ["Comment sont choisis les enseignants ?", "Entretien, vérification de l'identité et des références, test de récitation et de pédagogie avec des enfants. Les enseignants avec une ijaza sont signalés."],
  ["Et pour les adultes ?", "Oui. Un adulte crée son propre compte élève et choisit son parcours : apprendre à lire, perfectionner son tajwid, mémoriser le Juz Amma ou les sourates essentielles, ou viser une ijaza. Vous pouvez choisir un enseignant ou une enseignante, en soirée ou le week-end."],
  ["Y a-t-il des cours gratuits ?", "Oui. Des enseignants et enseignantes bénévoles donnent des cours gratuits. Dans la liste des enseignants, cochez « Cours gratuits ». Pour que chacun en profite, un élève peut avoir 2 cours gratuits à venir à la fois."],
  ["Puis-je arrêter quand je veux ?", "Oui, l'abonnement est sans engagement et se gère depuis votre compte."]
];

function heroArt() {
  return `<svg viewBox="0 0 520 440" width="100%" role="img" aria-label="Une tablette coranique en bois entre un enseignant au Sénégal et un enfant en Europe">
    <defs><linearGradient id="wd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1dfb6"/><stop offset="1" stop-color="#d9bd84"/></linearGradient></defs>
    <circle cx="260" cy="220" r="200" fill="#ffffff0d"/><circle cx="260" cy="220" r="140" fill="#ffffff0a"/>
    <path d="M70 200 C 150 80, 370 80, 450 200" stroke="#e0a526" stroke-width="2" stroke-dasharray="6 8" fill="none"/>
    <g transform="translate(170 70)">
      <rect x="6" y="10" width="180" height="300" rx="90" fill="#0006"/>
      <rect width="180" height="300" rx="90" fill="url(#wd)"/>
      <rect x="10" y="10" width="160" height="280" rx="80" fill="none" stroke="#b8955488" stroke-dasharray="4 5"/>
      <text x="90" y="110" text-anchor="middle" font-family="Amiri" font-size="30" fill="#3b2a10" direction="rtl">قُلْ هُوَ ٱللَّهُ أَحَدٌ</text>
      <rect x="22" y="128" width="136" height="40" rx="10" fill="#e0a52655"/>
      <text x="90" y="157" text-anchor="middle" font-family="Amiri" font-size="28" fill="#3b2a10" direction="rtl">ٱللَّهُ ٱلصَّمَدُ</text>
      <text x="90" y="206" text-anchor="middle" font-family="Amiri" font-size="24" fill="#3b2a10" direction="rtl">لَمْ يَلِدْ وَلَمْ يُولَدْ</text>
      <rect x="66" y="244" width="48" height="6" rx="3" fill="#b89554"/>
    </g>
    <g transform="translate(26 150)"><rect width="128" height="96" rx="16" fill="#0b3a2d" stroke="#ffffff30"/><circle cx="64" cy="40" r="17" fill="#c8553d"/><path d="M34 86c4-18 16-26 30-26s26 8 30 26" fill="#c8553d"/><text x="10" y="-10" fill="#cfe6dd" font-family="Outfit" font-size="13">Thiès, 17:00</text></g>
    <g transform="translate(366 150)"><rect width="128" height="96" rx="16" fill="#0b3a2d" stroke="#ffffff30"/><circle cx="64" cy="42" r="15" fill="#e0a526"/><path d="M38 86c4-15 14-22 26-22s22 7 26 22" fill="#e0a526"/><text x="10" y="-10" fill="#cfe6dd" font-family="Outfit" font-size="13">Paris, 18:00</text></g>
    <g transform="translate(392 300)"><circle r="22" fill="#e0a526"/><path d="M0 -10l3 6.5 7 .8-5.2 4.8 1.4 7L0 5.8-6.2 9l1.4-7-5.2-4.8 7-.8z" fill="#0e4d3c"/></g>
  </svg>`;
}

export default async function home(el, ctx) {
  el.className = '';
  const teachers = (await ctx.api.teachers().catch(() => [])).slice(0, 4);
  el.innerHTML = `
  <section class="hero"><div class="wrap in">
    <div>
      <h1>Le Coran avec un vrai enseignant du Sénégal, où que vous viviez.</h1>
      <p class="lead">Des cours en direct pour les enfants de la diaspora, avec des enseignants vérifiés, un suivi verset par verset et des révisions qui ne laissent rien s'oublier.</p>
      <div class="row" style="margin-top:22px">
        <a class="btn acc" href="#/inscription">Commencer l'essai gratuit</a>
        <a class="btn ghost" href="#/enseignants" style="color:#fff;border-color:#ffffff55">Voir les enseignants</a>
      </div>
      <p class="small" style="color:#bcd9cd;margin-top:16px">Premier cours offert · Sans engagement · Français, wolof, pulaar, anglais · <a href="#/inscription/adulte" style="color:#f4d27a">Aussi pour les adultes</a></p>
    </div>
    <div class="art">${heroArt()}</div>
  </div></section>

  <section class="band"><div class="wrap">
    <h2>Tout ce qu'il faut pour apprendre, réunir et garder</h2>
    <p class="mut" style="max-width:40em">Une école coranique complète en ligne, pensée pour les familles éloignées du pays et pour les enseignants qui y vivent.</p>
    <div class="grid g3" style="margin-top:22px">
      ${FEATURES.map(([i, t, d]) => `<div class="feature"><span class="ic">${ic[i]}</span><div><h3>${esc(t)}</h3><p class="mut">${esc(d)}</p></div></div>`).join('')}
    </div>
  </div></section>

  <section class="band sand"><div class="wrap">
    <h2>Comment ça marche</h2>
    <div class="steps" style="margin-top:18px">
      <div><b class="n">1</b><h3>Créez le profil de votre enfant</h3><p class="mut">Âge, niveau et langue parlée à la maison.</p></div>
      <div><b class="n">2</b><h3>Choisissez un enseignant</h3><p class="mut">Les créneaux s'affichent à votre heure, avec l'heure de Dakar à côté.</p></div>
      <div><b class="n">3</b><h3>Rejoignez la classe</h3><p class="mut">Un clic suffit. Le mushaf, la vidéo et l'audio sont dans la même page.</p></div>
      <div><b class="n">4</b><h3>Suivez les progrès</h3><p class="mut">Compte-rendu après chaque séance, devoirs, carte de mémorisation et révisions.</p></div>
    </div>
  </div></section>

  <section class="band" id="adultes"><div class="wrap">
    <div class="grid g2" style="align-items:center">
      <div>
        <h2>Vous êtes adulte ? Il n'est jamais trop tard.</h2>
        <p class="mut" style="max-width:34em">Parents qui veulent accompagner leurs enfants, étudiants, nouveaux musulmans : apprenez à votre rythme, en tête-à-tête, avec un enseignant ou une enseignante du Sénégal. Cours en soirée et le week-end, sans jeu ni étoiles si vous préférez, avec le même suivi verset par verset.</p>
        <div class="row" style="margin-top:14px"><a class="btn" href="#/inscription/adulte">Créer mon compte élève</a><span class="small mut">À partir de ${PLANS_ADULT[0].price} € par mois</span></div>
      </div>
      <div class="list card">${GOALS.map(g => `<div><b>${esc(g.name)}</b><div class="small mut">${esc(g.desc)}</div></div>`).join('')}</div>
    </div>
  </div></section>

  <section class="band sand"><div class="wrap">
    <div class="row between"><h2 style="margin:0">Quelques enseignants</h2><a href="#/enseignants">Voir tous les enseignants →</a></div>
    <div class="grid g4" style="margin-top:18px">
      ${teachers.map(t => `<div class="card"><div class="row"><span class="avatar" style="--c:${esc(t.color)};--s:48px">${esc(t.full_name.split(' ').slice(-2).map(w => w[0]).join(''))}</span><div><b>${esc(t.full_name)}</b><div class="small mut">${esc(t.city)} · ${t.years_experience} ans</div></div></div><div class="chips" style="margin-top:10px">${t.ijaza ? '<span class="chip ok">Ijaza</span>' : ''}${t.languages.slice(0, 3).map(l => `<span class="chip line">${esc(l)}</span>`).join('')}</div></div>`).join('')}
    </div>
    ${ctx.api.mode === 'demo' ? '<p class="small mut" style="margin-top:8px">Profils d\'exemple en mode démonstration.</p>' : teachers.length ? '' : '<p class="mut" style="margin-top:8px">Nos premiers enseignants arrivent très bientôt.</p>'}
  </div></section>

  <section class="band"><div class="wrap">
    <h2>Des formules simples</h2>
    <p class="mut">Des enseignants bénévoles proposent aussi des <a href="#/enseignants">cours gratuits</a>. Le premier cours est offert. L'enseignant reçoit une rémunération fixe par séance. Formules pour enfants ci-dessous ; pour les adultes, de ${PLANS_ADULT[0].price} à ${PLANS_ADULT[2].price} € par mois.</p>
    <div class="grid g3" style="margin-top:18px">
      ${PLANS.map(p => `<div class="price ${p.id === 'regulier' ? 'on' : ''}"><b>${esc(p.name)}</b><span class="amt">${p.price} €<span class="small mut"> /mois</span></span><span class="mut">${esc(p.desc)}</span><a class="btn ${p.id === 'regulier' ? '' : 'ghost'}" href="#/inscription" style="margin-top:10px">Choisir</a></div>`).join('')}
    </div>
  </div></section>

  <section class="band sand"><div class="wrap" style="max-width:820px">
    <h2>Questions fréquentes</h2>
    <div class="list" style="margin-top:12px">
      ${FAQ.map(([q, a]) => `<details><summary style="cursor:pointer;font-weight:600;min-height:32px">${esc(q)}</summary><p class="mut" style="margin-top:8px">${esc(a)}</p></details>`).join('')}
    </div>
    <div class="card" style="margin-top:28px;text-align:center;background:var(--gd);color:#fff;border:0">
      <h2>Prêt à commencer ?</h2><p style="color:#d6ebe2">Créez votre compte en deux minutes et réservez le premier cours offert.</p>
      <a class="btn acc" href="#/inscription">Créer mon compte famille</a>
      <p class="small" style="color:#bcd9cd;margin:12px 0 0">Vous êtes enseignant au Sénégal ? <a href="#/inscription/enseignant" style="color:#f4d27a">Rejoignez l'équipe</a></p>
    </div>
  </div></section>`;
}
