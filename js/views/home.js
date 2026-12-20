// Page d'accueil publique : ce que fait le site, pour qui, et comment commencer.
import { installButton } from '../lib/install.js';
import { livePill } from '../lib/livepill.js';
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

// Confiance : ce qui protège l'élève et respecte l'enseignant.
const TRUST = [
  ['shield', 'Enseignants vérifiés', 'Identité, références, test de récitation et de pédagogie. Les enseignants qui ont une ijaza sont signalés.'],
  ['video', 'Un cours en direct, simplement', 'L\'appel audio et le texte synchronisé sont sur la même page : rien à installer.'],
  ['heart', 'Des cours gratuits', 'Des enseignants bénévoles donnent des cours à 0 €, en tête-à-tête ou en direct, pour que personne ne reste sans apprendre.'],
  ['wallet', 'Juste pour les enseignants', 'Chaque enseignant fixe son prix et garde 90 % de ce qu\'il gagne, versé par Wave, Orange Money ou virement.']
];

const FAQ = [
  ['Puis-je apprendre sans enseignant ?', 'Oui. Choisissez un parcours : le site vous guide avec les leçons, la mémorisation verset par verset, les révisions et l\'écoute animée. Vous ajoutez des cours avec un enseignant quand vous voulez.'],
  ['Comment se passe un cours ?', 'À l\'heure prévue, vous entrez dans la classe : l\'appel audio démarre et votre écran suit celui de l\'enseignant, qui souligne le verset, le mot ou la lettre. La vidéo est facultative.'],
  ['Qu\'est-ce que l\'Akhdari ?', 'Un court traité de fiqh malikite étudié depuis des siècles dans les daaras d\'Afrique de l\'Ouest : la purification, la prière et l\'oubli dans la prière. Le texte arabe complet est sur le site, avec une explication simple de chaque chapitre. Il s\'étudie avec un enseignant.'],
  ['Quelle langue parlent les enseignants ?', 'Chaque cours indique les langues parlées : français, wolof, arabe, anglais, pulaar… Vous choisissez un cours dans votre langue.'],
  ['Et le décalage horaire ?', 'Où que soit l\'enseignant, les horaires s\'affichent toujours à votre heure : aucun calcul à faire.'],
  ['Y a-t-il des cours gratuits ?', 'Oui. Dans la liste des cours, choisissez « Cours gratuits ». Ils sont donnés par des enseignants bénévoles, en tête-à-tête ou en direct, ouverts à tous.'],
  ['Combien coûte un cours payant ?', 'Chaque enseignant fixe son prix à l\'heure ; il s\'affiche avant de réserver. Un cours payant se fait toujours en tête-à-tête. Vous payez à la réservation, et vous êtes remboursé si vous annulez au moins 24 h avant. La plateforme garde 10 % du prix ; le reste va à l\'enseignant.'],
  ['Faut-il un abonnement ?', 'Non. Apprendre seul est gratuit, les cours gratuits aussi. Vous ne payez que les cours particuliers que vous réservez, un par un, sans engagement.']
];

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

/** Démonstration animée de « Réciter » : les mots apparaissent au fil de la voix, une erreur est corrigée par le récitateur. */
const DEMO = [['قُلْ', 'هُوَ', 'ٱللَّهُ', 'أَحَدٌ'], ['ٱللَّهُ', 'ٱلصَّمَدُ'], ['لَمْ', 'يَلِدْ', 'وَلَمْ', 'يُولَدْ'], ['وَلَمْ', 'يَكُن', 'لَّهُۥ', 'كُفُوًا', 'أَحَدٌۢ']];
const NUM = ['١', '٢', '٣', '٤'];
function reciteDemo() {
  return `<div class="hd-phone alluwa" aria-hidden="true">
    <div class="hd-top"><span class="hd-dot"></span> Réciter · Al-Ikhlas</div>
    <div class="hd-text ar">${DEMO.map((v, a) => `<span class="hd-ay">${v.map(w => `<span class="hd-w">${w}</span>`).join(' ')} <span class="hd-n">${NUM[a]}</span></span>`).join(' ')}</div>
    <div class="hd-bubble"><span>🔊</span> <b class="ar">ٱلصَّمَدُ</b></div>
    <div class="hd-foot"><span class="hd-status">Je vous suis ✔</span><span class="hd-mic"><i></i><i></i><i></i><i></i><i></i></span></div>
  </div>`;
}
function playDemo(box) {
  const words = [...box.querySelectorAll('.hd-w')], st = box.querySelector('.hd-status'), bub = box.querySelector('.hd-bubble');
  if (!words.length) return () => {};
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still) { words.forEach(w => w.classList.add('ok')); return () => {}; }
  const ERR = 5;   // « ٱلصَّمَدُ » : l'élève l'oublie, le récitateur le dit
  let i = 0, t = null;
  const step = () => {
    if (i === 0) { words.forEach(w => w.className = 'hd-w'); st.textContent = 'Je vous suis ✔'; st.className = 'hd-status'; }
    const w = words[i];
    if (i === ERR) {
      w.classList.add('err'); bub.classList.add('on'); st.textContent = '🔊 Écoutez le mot juste…'; st.className = 'hd-status warn';
      t = setTimeout(() => { bub.classList.remove('on'); w.classList.remove('err'); w.classList.add('fix'); st.textContent = 'À vous : reprenez à partir de ce mot.'; st.className = 'hd-status'; i++; t = setTimeout(step, 1400); }, 1900);
      return;
    }
    w.classList.add('ok'); i++;
    if (i >= words.length) { st.textContent = 'Bravo, sourate récitée ✨'; st.className = 'hd-status good'; i = 0; t = setTimeout(step, 3200); return; }
    t = setTimeout(step, 520);
  };
  t = setTimeout(step, 900);
  return () => clearTimeout(t);
}

const FEATURES = [
  ['🎙️', 'Réciter de mémoire', 'Récitez à voix haute : le texte apparaît au fil de votre voix. Un mot oublié ? Le récitateur vous le dit.', '#/reciter/112', 'Essayer'],
  ['🎧', 'Écoute animée', 'Le texte suit la récitation mot à mot, avec la translittération et la traduction.', '#/ecoute/112', 'Écouter'],
  ['👳🏾', 'Cours avec un enseignant', 'Un enseignant vérifié vous fait lire en direct : audio, texte partagé, loupe sur les lettres.', '#/enseignants', 'Choisir'],
  ['🔴', 'Lives publics', 'Des cours en direct ouverts à tous : faites défiler, écoutez, rejoignez la classe.', '#/direct', 'Voir les lives'],
  ['🧭', 'Parcours guidés', 'Lire l\'arabe, le tajwid, mémoriser un juz : chaque jour, l\'étape suivante vous attend.', '#/parcours', 'Commencer'],
  ['📜', 'L\'Akhdari', 'Le traité de fiqh malikite des daaras, en arabe, avec une explication simple de chaque chapitre.', '#/akhdari', 'Découvrir']
];
const STEPS = [
  ['Créez votre compte', 'En deux minutes, gratuitement. Choisissez votre parcours : lire, tajwid, mémoriser…'],
  ['Apprenez chaque jour', 'Leçons, écoute animée et récitation corrigée : le site vous propose l\'étape suivante.'],
  ['Récitez à un enseignant', 'Quand vous voulez, en tête-à-tête ou en direct, dans votre langue et à votre heure.']
];
const LANGS = ['Français', 'Wolof', 'العربية', 'English', 'Pulaar', 'Soninké', 'Bambara', 'Mandinka', 'Diola', 'Sérère'];

export default async function home(el, ctx) {
  el.className = '';
  const [teachersAll, pill] = await Promise.all([ctx.api.teachers().catch(() => []), livePill(ctx.api)]);
  const teachers = teachersAll.slice(0, 4);
  el.innerHTML = `
  <section class="hero hx"><div class="hx-glow" aria-hidden="true"></div><div class="hx-stars" aria-hidden="true"></div><div class="wrap in">
    <div class="hx-copy">
      <p class="hero-k"><span class="hx-rot" aria-hidden="true"><span>Apprendre.</span><span>Réciter.</span><span>Mémoriser.</span></span><span class="sr">Apprendre. Réciter. Mémoriser.</span></p>
      <h1>Le Coran, avec vous, <span class="hx-gold">où que vous soyez.</span></h1>
      <p class="lead">Récitez de mémoire et laissez-vous corriger, écoutez le texte s'animer verset par verset, et lisez en direct avec un enseignant vérifié, de Dakar à Paris, dans votre langue et à votre heure.</p>
      <div class="row" style="margin-top:22px">
        <a class="btn acc hx-cta" href="#/inscription/adulte">Commencer gratuitement</a>
        <a class="btn ghost" href="#/enseignants" style="color:#fff;border-color:#ffffff55">Trouver un enseignant</a>
      </div>
      ${installButton('btn ghost sm hx-inst')}
      ${pill ? `<div style="margin-top:16px">${pill}</div>` : ''}
      <ul class="hx-proof"><li><b>114</b> sourates</li><li><b>6 236</b> versets</li><li><b>0 €</b> pour apprendre</li><li><b>90 %</b> pour l'enseignant</li></ul>
    </div>
    <div class="hx-demo">${reciteDemo()}</div>
  </div></section>

  <div class="hx-langs" aria-label="Langues des enseignants"><div class="hx-track">${[...LANGS, ...LANGS].map(l => `<span>${esc(l)}</span>`).join('<i>✦</i>')}</div></div>

  <section class="band"><div class="wrap">
    <div class="rv"><p class="kicker">Tout au même endroit</p><h2>Tout pour apprendre le Coran</h2>
    <p class="mut" style="max-width:40em">Seul à votre rythme ou avec un enseignant : chaque outil est pensé pour faire avancer votre lecture et votre mémorisation.</p></div>
    <div class="fx-grid">${FEATURES.map(([e, t, d, href, cta], i) => `<a class="fx rv" style="--d:${i * 70}ms" href="${href}"><span class="fx-ic">${e}</span><h3>${esc(t)}</h3><p class="mut">${esc(d)}</p><span class="fx-go">${esc(cta)} →</span></a>`).join('')}</div>
  </div></section>

  <section class="band sand"><div class="wrap">
    <div class="rv" style="text-align:center"><p class="kicker">En trois étapes</p><h2>Comment ça marche</h2></div>
    <ol class="steps3">${STEPS.map(([t, d], i) => `<li class="rv" style="--d:${i * 120}ms"><span class="st-n">${i + 1}</span><h3>${esc(t)}</h3><p class="mut">${esc(d)}</p></li>`).join('')}</ol>
    <div style="text-align:center;margin-top:8px" class="rv"><a class="btn" href="#/inscription/adulte">Créer mon compte</a></div>
  </div></section>

  <section class="band"><div class="wrap">
    <div class="grid g2" style="align-items:center;gap:32px">
      <div class="rv">
        <p class="kicker">La classe en direct</p>
        <h2>Comme au daara, à distance</h2>
        <ul class="home-list">
          <li><b>Le même texte sur les deux écrans.</b> L'enseignant souligne en <span class="tag-t">bleu</span> ; l'élève montre son verset en <span class="tag-p">doré</span>.</li>
          <li><b>Du verset à la lettre.</b> La loupe s'ouvre à côté du mot, avec chaque lettre et ses voyelles.</li>
          <li><b>L'appel audio intégré.</b> Rien à installer ; la vidéo reste facultative.</li>
          <li><b>Un compte-rendu après chaque séance.</b> Versets maîtrisés, à revoir, devoirs.</li>
        </ul>
        <a class="btn" href="#/enseignants" style="margin-top:16px">Choisir mon enseignant</a>
      </div>
      <div class="rv" style="--d:120ms">${classPreview()}</div>
    </div>
  </div></section>

  <section class="band sand"><div class="wrap">
    <div class="grid g2" style="align-items:start;gap:32px">
      <div class="rv">
        <p class="kicker">Un parcours pour chacun</p>
        <h2>On commence là où on en est</h2>
        <p class="mut" style="max-width:34em">Les étapes du Coran se suivent dans l'ordre ; l'Akhdari s'étudie à tout moment, en plus. Le parcours se change quand vous voulez, et l'enseignant le voit avant chaque cours.</p>
        <a class="btn" href="#/inscription" style="margin-top:6px">Choisir mon parcours</a>
      </div>
      <div class="card rv" style="--d:120ms">${goalList(null, 'list')}</div>
    </div>
  </div></section>

  ${teachers.length || ctx.api.mode === 'demo' ? `<section class="band"><div class="wrap">
    <div class="row between rv"><h2 style="margin:0">Quelques enseignants</h2><a href="#/enseignants">Voir tous les enseignants →</a></div>
    <div class="grid g4" style="margin-top:18px">
      ${teachers.map((t, i) => `<a class="card tcard rv" style="--d:${i * 70}ms;text-decoration:none;color:inherit" href="#/enseignants"><div class="row"><span class="avatar" style="--c:${esc(t.color)};--s:48px">${esc(t.full_name.split(' ').slice(-2).map(w => w[0]).join(''))}</span><div><b>${esc(t.full_name)}</b><div class="small mut">${[t.city ? esc(t.city) : '', t.years_experience ? `${t.years_experience} ans d'expérience` : ''].filter(Boolean).join(' · ')}</div></div></div><div class="chips" style="margin-top:10px">${t.volunteer ? '<span class="chip ok">Cours gratuits</span>' : ''}${t.ijaza ? '<span class="chip ok">Ijaza</span>' : ''}${(t.subjects || []).includes('akhdari') ? '<span class="chip warn">Akhdari</span>' : ''}${(t.languages || []).slice(0, 2).map(l => `<span class="chip line">${esc(l)}</span>`).join('')}</div></a>`).join('')}
    </div>
    ${ctx.api.mode === 'demo' ? '<p class="small mut" style="margin-top:8px">Profils d\'exemple pendant la conception.</p>' : ''}
  </div></section>` : ''}

  <section class="band ${teachers.length || ctx.api.mode === 'demo' ? 'sand' : ''}"><div class="wrap">
    <div class="rv"><p class="kicker">Tarifs</p><h2>Gratuit pour apprendre</h2>
    <p class="mut">Leçons, écoute animée, récitation corrigée et révisions sont gratuites. Chaque enseignant fixe lui-même le prix de ses cours particuliers.</p></div>
    <div class="grid g3" style="margin-top:18px">
      <div class="price rv"><b>Apprendre seul</b><span class="amt">0 €</span><span class="mut">Leçons, écoute animée, mémorisation guidée, récitation corrigée, révisions.</span><a class="btn ghost" href="#/parcours" style="margin-top:10px">Commencer</a></div>
      <div class="price on rv" style="--d:80ms"><b>Cours gratuits</b><span class="amt">0 €</span><span class="mut">Donnés par des enseignants bénévoles, en tête-à-tête ou en direct.</span><a class="btn" href="#/enseignants" style="margin-top:10px">Voir les cours</a></div>
      <div class="price rv" style="--d:160ms"><b>Cours particuliers</b><span class="amt price-txt">Prix de l'enseignant</span><span class="mut">En tête-à-tête. Annulation gratuite jusqu'à 24 h avant.</span><a class="btn ghost" href="#/enseignants" style="margin-top:10px">Choisir</a></div>
    </div>
  </div></section>

  <section class="band"><div class="wrap">
    <div class="rv"><p class="kicker">En confiance</p><h2>Sérieux, simple et juste</h2></div>
    <div class="grid duo" style="margin-top:18px">${TRUST.map((c, i) => card(c).replace('class="feature"', `class="feature rv" style="--d:${i * 70}ms"`)).join('')}</div>
  </div></section>

  <section class="band sand"><div class="wrap" style="max-width:820px">
    <h2 class="rv">Questions fréquentes</h2>
    <div class="list" style="margin-top:12px">
      ${FAQ.map(([q, a]) => `<details class="faq"><summary>${esc(q)}</summary><p class="mut">${esc(a)}</p></details>`).join('')}
    </div>
  </div></section>

  <section class="band"><div class="wrap">
    <div class="hx-end rv">
      <h2>Prêt à commencer ?</h2><p>Créez votre compte en deux minutes : apprenez seul dès aujourd'hui, ou réservez un cours gratuit ou particulier.</p>
      <div class="row" style="justify-content:center"><a class="btn acc" href="#/inscription/adulte">Créer mon compte</a><a class="btn ghost" href="#/ecoute/112" style="color:#fff;border-color:#ffffff55">🎧 Écouter</a></div>
      <p class="small" style="margin:12px 0 0">Vous enseignez le Coran ? <a href="#/inscription/enseignant">Rejoignez l'équipe</a></p>
    </div>
  </div></section>`;

  // Apparition au défilement
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' }) : null;
  el.querySelectorAll('.rv').forEach(n => io ? io.observe(n) : n.classList.add('in'));
  const stop = playDemo(el.querySelector('.hd-phone'));
  return () => { stop(); io?.disconnect(); };
}
