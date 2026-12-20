// Lecteur de leçon : découvrir (cartes), s'exercer (quiz), résultat.
import { $, esc, toast, confetti } from '../lib/dom.js';
import { lessonById, COURSES, nextLesson, gridHTML, gridCount } from '../data/lessons.js';
import { wordPlayer, lessonQs, showQuestion, cellPop, cellSound } from '../lib/drill.js';
import { getSurahText, audioUrl, arabicDigits, BASMALA } from '../data/quran.js';
import { surah } from '../data/surahs.js';
import { setQuest } from './kids.js';
import { ayahWords, selfLoupe } from '../lib/mushaf.js';

const PASS = 70;

export default async function lesson(el, ctx, params) {
  const api = ctx.api, adult = ctx.me.role === 'student';
  const L = lessonById(params[0]);
  if (!L) return ctx.go('parcours');
  const learners = await ctx.children();
  const who = learners.find(k => k.id === ctx.state.childId) || learners[0];
  const course = COURSES[L.course], idx = course.lessons.indexOf(L);
  const audio = new Audio();
  const playAyah = (s, a) => { audio.src = audioUrl('Husary_Muallim_128kbps', s, a); return audio.play().catch(() => toast('Audio indisponible, vérifiez la connexion.', 'bad')); };
  const playWord = wordPlayer(audio);
  // Seuls les sons sûrs sont joués : les mots et versets du Coran, par un vrai récitateur (vérifiés).
  // Le nom des lettres et les syllabes sont écrits, pas dits (pas de voix de synthèse).
  if (!adult) el.className = 'wrap kids-mode';

  el.innerHTML = `<div class="play">
    <div class="row between" style="margin-bottom:12px"><a class="btn ghost sm" href="#/parcours">← Parcours</a><span class="small mut">${esc(course.name)} · leçon ${idx + 1} sur ${course.lessons.length}</span></div>
    <div class="card" style="background:var(--gd);color:#fff;border:0"><span class="small" style="opacity:.8">${esc(L.unit)}</span><h2 style="margin:2px 0 6px">${esc(L.title)}</h2><p style="margin:0;opacity:.92">${esc(L.intro)}</p></div>
    <div class="steps-bar" id="sb"></div>
    <div class="card lesson alluwa" id="stage" style="margin-top:12px"></div></div>`;
  const stage = $('#stage', el);
  const steps = L.read ? ['Lire'] : ['Découvrir', 'S\'exercer', 'Résultat'];
  const setStep = i => {
    $('#sb', el).innerHTML = steps.map((s, j) => j === 0 && i > 0 && !L.read
      ? `<button type="button" class="done sb-back" id="sbback">← Revoir les cartes</button>`
      : `<span class="${j === i ? 'on' : j < i ? 'done' : ''}">${j < i ? '✓ ' : ''}${esc(s)}</span>`).join('');
    const bk = $('#sbback', el); if (bk) bk.onclick = () => { audio.pause(); c = Math.max(0, L.cards.length - 1); showCards(); };
  };

  // ----- Lecture d'une sourate verset par verset (dernière leçon du cours de lecture) -----
  if (L.read) {
    setStep(0);
    // Toutes les sourates de la leçon, à la suite : [{ s, a, text }]
    let ayahs = [];
    try { for (const n of L.read.surahs) (await getSurahText(n)).forEach((t, j) => ayahs.push({ s: n, a: j + 1, text: t })); }
    catch (e) { stage.innerHTML = '<p class="mut">Le texte n\'a pas pu être chargé. Vérifiez la connexion.</p>'; return; }
    let i = 0;
    const draw = () => {
      const v = ayahs[i];
      stage.innerHTML = `<p class="small mut">${esc(surah(v.s).name)} · verset ${v.a} · ${i + 1} sur ${ayahs.length}</p>
        ${v.s !== 1 && v.a === 1 ? `<div class="ar" style="text-align:center;font-size:24px">${BASMALA}</div>` : ''}
        <div class="glyph mushaf-lite" id="rd" style="font-size:clamp(30px,5vw,46px);line-height:2">${ayahWords(v.text)} <span class="num">﴿${arabicDigits(v.a)}﴾</span></div>
        <p class="small mut" style="text-align:center;margin:0">Touchez un mot pour voir ses lettres</p>
        <div class="loupe" id="lp" hidden></div>
        <div class="row" style="justify-content:center;margin-top:12px"><button class="btn soft" id="ls">Écouter le récitateur</button><button class="btn" id="ok">J'ai lu ce verset à voix haute</button></div>
        <div class="bar g" style="margin-top:16px"><i style="width:${i / ayahs.length * 100}%"></i></div>`;
      selfLoupe($('#rd', stage), $('#lp', stage), () => ayahs[i].text);
      $('#ls', stage).onclick = () => playAyah(v.s, v.a);
      $('#ok', stage).onclick = async () => {
        if (i < ayahs.length - 1) { i++; draw(); return; }
        await api.saveLesson(who.id, L.id, 100, true); await api.bump(who.id, { stars: 15 }); confetti();
        const done = await api.lessons(who.id), nx = nextLesson(L.course, done);
        const names = L.read.surahs.map(n => surah(n).name).join(', ');
        stage.innerHTML = `<div style="text-align:center"><div class="glyph" style="font-size:56px">🎉</div><h2>${adult ? 'Vous lisez' : 'Tu lis'} ${esc(names)} !</h2>
          <p class="mut">${nx ? 'Bravo, continuez avec la leçon suivante.' : 'Le cours de lecture est terminé.'} Lisez maintenant devant ${adult ? 'votre' : 'ton'} enseignant pour qu'il corrige les derniers détails.</p>
          <div class="row" style="justify-content:center">${nx ? `<a class="btn" href="#/lecon/${nx.id}">Leçon suivante : ${esc(nx.title)}</a>` : ''}<a class="btn ghost" href="#/parcours">Retour au parcours</a>${nx ? '' : '<a class="btn ghost" href="#/enseignants">Lire devant un enseignant</a>'}</div></div>`;
      };
    };
    draw();
    return () => audio.pause();
  }

  // ----- 1. Découvrir -----
  let c = 0;
  // Tableaux interactifs : case touchée (on) et cases déjà vues, par carte
  const seenBy = {}, onBy = {};
  const tableHTML = k => {
    const seen = seenBy[c] || (seenBy[c] = new Set()), on = onBy[c] ?? -1, total = gridCount(k.grid);
    return `${gridHTML(k.grid, { on, seen, tall: total > 30 })}
      <p class="small mut lg-prog">${seen.size ? `✓ ${seen.size} / ${total} vue${seen.size > 1 ? 's' : ''}` : 'Touchez une case.'}</p>`;
  };
  // Avancer ou reculer d'une carte (boutons, points, glisser du doigt, flèches du clavier)
  const go = d => {
    if (d < 0) { if (c > 0) { c--; showCards(); } return; }
    if (c < L.cards.length - 1) { c++; showCards(); } else startQuiz();
  };
  let inCards = false, tx = 0, ty = 0;
  stage.addEventListener('touchstart', e => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  stage.addEventListener('touchend', e => {
    if (!inCards || e.target.closest('.lgrid, .lg-pop')) return;
    const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
    if (Math.abs(dx) > 70 && Math.abs(dy) < 50) go(dx < 0 ? 1 : -1);   // glisser vers la gauche : carte suivante
  }, { passive: true });
  const onKey = e => { if (!inCards || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); };
  document.addEventListener('keydown', onKey);
  const showCards = () => {
    inCards = true;
    setStep(0);
    const k = L.cards[c];
    // Étapes sonores de la carte : le nom de la lettre, puis son son, puis un mot du Coran (récitateur).
    const n = k.steps ? [1, 2, 3] : [];
    const nav = `<div class="card-nav"><button class="btn ghost sm" data-nav="-1" ${c ? '' : 'disabled'} aria-label="Carte précédente">‹ Précédent</button>
      <span class="small mut">Carte ${c + 1} / ${L.cards.length}</span>
      <button class="btn ghost sm" data-nav="1" aria-label="Carte suivante">${c < L.cards.length - 1 ? 'Suivant ›' : 'Exercice ›'}</button></div>`;
    const dseen = k.drill ? (seenBy[c] || (seenBy[c] = new Set())) : null;
    const drillHTML = k.drill ? `<div class="dr-grid" dir="rtl">${k.drill.map((w, j) => `<button type="button" class="dr-w${dseen.has(j) ? ' seen' : ''}" data-dw="${j}" aria-label="Écouter ce mot"><span class="ar">${w.ar}</span><small class="dr-tr" dir="ltr">${esc(w.tr)}</small></button>`).join('')}</div>
      <p class="small mut dr-prog">${dseen.size ? `✓ ${dseen.size} / ${k.drill.length} mots vérifiés` : 'Lisez d\'abord le mot seul, à voix haute. Puis touchez-le : le récitateur le lit et la prononciation s\'affiche.'}</p>` : '';
    stage.innerHTML = `${nav}${k.big ? `<div class="glyph${k.ex && k.big.length > 14 ? ' gl-verse' : ''}">${k.big}</div>` : ''}<h3 style="text-align:center;margin-top:6px">${esc(k.title)}</h3><p style="text-align:center;max-width:36em;margin:0 auto 12px">${esc(k.text)}</p>${drillHTML}${k.grid ? (k.table ? `<div id="lgt">${tableHTML(k)}</div>` : gridHTML(k.grid)) : ''}
      ${k.sayLabel || k.speakLabel ? `<div class="lw-steps">${k.nameW
        ? `<button class="lw-step" id="nw"><span class="lw-play"><span>🔊</span></span><span>${n.length ? '<b>1.</b> ' : ''}${esc(k.sayLabel)}<small class="mut" style="display:block">${k.nameW.alone ? `Récité dans le Coran (${esc(surah(k.nameW.s).name)}, 1)` : `Récité dans le Coran : « ${esc(k.nameW.tr)} » (${esc(surah(k.nameW.s).name)}, ${k.nameW.a})`}</small></span></button>`
        : k.sayLabel ? `<div class="lw-step"><span>${n.length ? '<b>1.</b> ' : ''}${esc(k.sayLabel)}</span></div>` : ''}
        ${k.speakLabel ? `<div class="lw-step"><span>${n.length ? '<b>2.</b> ' : ''}${esc(k.speakLabel.replace(/^Écouter /, 'Se lit '))}</span></div>` : ''}</div>` : ''}
      ${k.w ? `<div class="lw-word"><button class="lw-play" id="wp" aria-label="Écouter"><span>🔊</span></button><div><span class="ar">${k.w.ar}</span><small>${n.length ? '<b>3.</b> Dans un mot du Coran : ' : k.example ? 'Exemple : ' : ''}« ${esc(k.w.tr)} »${k.w.fr ? ' · ' + esc(k.w.fr) : ''}</small></div></div>` : ''}
      ${k.pair ? `<div class="lw-pair">${k.pair.map((p, j) => `<button class="lw-word" data-pw="${j}"><span class="lw-play"><span>🔊</span></span><div><b class="ar">${p.la}</b> <span class="ar">${p.ar}</span><small>« ${esc(p.tr)} »</small></div></button>`).join('')}</div>` : ''}
      <div class="row" style="justify-content:center">${k.ex ? `<button class="btn soft sm" id="ex">🔊 Écouter le verset (${esc(surah(k.ex[0]).name)}, ${k.ex[1]})</button>` : ''}</div>
      <div class="dots">${L.cards.map((_, j) => `<button type="button" class="${j === c ? 'on' : ''}" data-dot="${j}" aria-label="Carte ${j + 1}"></button>`).join('')}</div>
      <div class="row between"><button class="btn ghost" id="pv" ${c ? '' : 'disabled'}>‹ Précédent</button><button class="btn" id="nx">${c < L.cards.length - 1 ? 'Suivant ›' : 'Passer à l\'exercice ›'}</button></div>`;
    $('#wp', stage)?.addEventListener('click', () => playWord(k.w));
    $('#nw', stage)?.addEventListener('click', () => playWord(k.nameW));
    stage.querySelectorAll('[data-pw]').forEach(b => b.addEventListener('click', () => playWord(k.pair[+b.dataset.pw])));
    $('#ex', stage)?.addEventListener('click', () => playAyah(k.ex[0], k.ex[1]));
    stage.querySelectorAll('[data-dw]').forEach(b => b.addEventListener('click', () => {
      const j = +b.dataset.dw, w = k.drill[j];
      dseen.add(j); b.classList.add('seen');
      stage.querySelectorAll('.dr-w.on').forEach(x => x.classList.remove('on')); b.classList.add('on');
      const pr = $('.dr-prog', stage); if (pr) pr.textContent = dseen.size === k.drill.length ? `✓ Les ${k.drill.length} mots sont vérifiés. Bravo !` : `✓ ${dseen.size} / ${k.drill.length} mots vérifiés`;
      playWord(w);
    }));
    $('#pv', stage).onclick = () => go(-1);
    $('#nx', stage).onclick = () => go(1);
    stage.querySelectorAll('[data-nav]').forEach(b => (b.onclick = () => go(+b.dataset.nav)));
    stage.querySelectorAll('[data-dot]').forEach(b => (b.onclick = () => { c = +b.dataset.dot; showCards(); }));
    if (k.table) $('#lgt', stage).onclick = e => {
      const s2 = e.target.closest('[data-cs]'); if (s2) { const w = cellSound(k, onBy[c], s2.dataset.cs); if (w) playWord(w); return; }
      if (e.target.closest('[data-lgx]')) { onBy[c] = -1; $('#lgt', stage).querySelector('.lg-c.on')?.classList.remove('on'); cellPop($('#lgt', stage), k, -1); return; }
      const cell = e.target.closest('[data-gi]'); if (!cell) return;
      const i = +cell.dataset.gi; onBy[c] = i; seenBy[c].add(i);
      const box = $('#lgt', stage), sc = box.querySelector('.lgrid')?.scrollTop || 0;
      box.innerHTML = tableHTML(k); const g = box.querySelector('.lgrid'); if (g) { g._popScroll = false; g.scrollTop = sc; }
      cellPop(box, k, i);
    };
  };

  // ----- 2. S'exercer -----
  let Q = [], q = 0, good = 0, skipped = 0;
  const startQuiz = () => { inCards = false; Q = lessonQs(L); q = 0; good = 0; skipped = 0; ask(); };
  const ask = () => {
    setStep(1);
    if (q >= Q.length) return result();
    const head = `<div class="row between small mut"><span>Question ${q + 1} sur ${Q.length}</span><span>${good} bonne${good > 1 ? 's' : ''} réponse${good > 1 ? 's' : ''}</span></div>`;
    showQuestion(stage, Q[q], head, playWord, ok => { if (ok === null) skipped++; else if (ok) good++; q++; ask(); });
  };

  // ----- 3. Résultat -----
  const result = async () => {
    setStep(2);
    const total = Math.max(1, Q.length - skipped);
    const score = Math.round(good / total * 100), passed = score >= PASS;
    try { await api.saveLesson(who.id, L.id, score, passed); if (passed) setQuest(who.id, 'lecon'); if (passed) await api.bump(who.id, { stars: 5 + Math.round(score / 20) }); } catch (e) { toast(e.message, 'bad'); }
    if (passed) confetti();
    const done = await api.lessons(who.id), nx = nextLesson(L.course, done);
    stage.innerHTML = `<div style="text-align:center">
      <div class="score ${passed ? 'ok' : ''}">${score} %</div>
      <h2>${passed ? (score === 100 ? 'Parfait !' : 'Leçon réussie !') : 'Encore un petit effort'}</h2>
      <p class="mut">${good} bonne${good > 1 ? 's' : ''} réponse${good > 1 ? 's' : ''} sur ${total}. ${passed ? '' : `Il faut ${PASS} % pour valider : relisez les cartes puis réessayez.`}</p>
      <div class="row" style="justify-content:center">
        ${passed ? '' : '<button class="btn ghost" id="again">Revoir les cartes</button><button class="btn" id="retry">Refaire l\'exercice</button>'}
        ${passed && nx ? `<a class="btn" href="#/lecon/${nx.id}">Leçon suivante : ${esc(nx.title)}</a>` : ''}
        ${passed ? '<a class="btn ghost" href="#/parcours">Retour au parcours</a>' : ''}
      </div></div>`;
    $('#again', stage)?.addEventListener('click', () => { c = 0; showCards(); });
    $('#retry', stage)?.addEventListener('click', startQuiz);
  };

  showCards();
  return () => { audio.pause(); document.removeEventListener('keydown', onKey); try { speechSynthesis.cancel(); } catch (e) { /* */ } };
}
