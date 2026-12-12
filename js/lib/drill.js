// Exercices partagés entre les leçons et l'espace « S'entraîner » :
// questions écrites, écoute (on entend le récitateur, on choisit) et lecture à voix haute.
import { $, esc, toast } from './dom.js';
import { wordAudio, verseAudio, letterInfo, gridCell } from '../data/lessons.js';
import { placeLoupe } from './mushaf.js';

export const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [b[i], b[j]] = [b[j], b[i]]; } return b; };

/** Joueur d'un mot du Coran ; si le mot seul ne se charge pas, le verset entier. Renvoie true si le son joue. */
export function wordPlayer(audio) {
  return async w => {
    const src = await wordAudio(w);
    audio.src = src.url;
    try { await audio.play(); return true; } catch (e) {
      if (src.word) { audio.src = verseAudio(w.s, w.a); try { await audio.play(); return true; } catch (e2) { /* */ } }
      toast('Audio indisponible, vérifiez la connexion.', 'bad'); return false;
    }
  };
}

const wordsOf = L => [...(L.cards || []).filter(k => k.w).map(k => ({ ...k.w, la: k.la })), ...(L.listenWords || [])];

/** Exercices d'écoute tirés des cartes de la leçon. */
export function listenQs(L, max = L.pairQuiz ? 6 : 4) {
  const words = wordsOf(L), out = [];
  const letters = words.filter(w => w.la).map(w => w.la);
  for (const w of words) {
    if (w.la && letters.length >= 2) out.push({ listen: w, prompt: '<span class="q">Écoutez ce mot. Par quelle lettre commence-t-il ?</span>', answer: w.la, options: shuffle([w.la, ...shuffle(letters.filter(x => x !== w.la)).slice(0, 3)]), arabic: true });
    else if (!w.la && words.length >= 3) out.push({ listen: w, prompt: '<span class="q">Écoutez, puis touchez le mot entendu.</span>', answer: w.ar, options: shuffle([w.ar, ...shuffle(words.filter(x => x.ar !== w.ar).map(x => x.ar)).slice(0, 3)]), arabic: true });
  }
  for (const k of L.cards || []) if (k.pair) for (const p of k.pair) out.push({ listen: p, prompt: '<span class="q">Écoutez. Quelle lettre entendez-vous au début du mot ?</span>', answer: p.la, options: shuffle(k.pair.map(x => x.la)), arabic: true });
  return shuffle(out).slice(0, max);
}
/** Lecture à voix haute : seulement pour les leçons qui le prévoient. */
export const oralQs = (L, max = 3) => L.oral ? shuffle(wordsOf(L)).slice(0, max).map(w => ({ oral: w })) : [];
export const writtenQs = L => (L.quiz ? L.quiz() : []);

/** Série complète d'une leçon : 12 questions au plus, écrites + écoute + oral. */
export function lessonQs(L) {
  const extra = [...listenQs(L), ...oralQs(L)];
  return shuffle([...writtenQs(L).slice(0, Math.max(4, 12 - extra.length)), ...extra]);
}

/** Affiche une question dans `stage`. done(true | false | null) : juste, faux, ou passée (audio absent). */
export function showQuestion(stage, it, head, play, done) {
  if (it.oral) {
    stage.innerHTML = `${head}<div class="qprompt"><span class="q">Lisez ce mot à voix haute</span><span class="glyph">${it.oral.ar}</span></div>
      <div id="orl" class="row" style="justify-content:center"><button class="btn" id="chk">J'ai lu, vérifier</button></div>`;
    $('#chk', stage).onclick = () => {
      play(it.oral);
      $('#orl', stage).outerHTML = `<p class="oral-ans">« ${esc(it.oral.tr)} »${it.oral.fr ? ` <span class="mut">· ${esc(it.oral.fr)}</span>` : ''}</p>
        <div class="row" style="justify-content:center"><button class="btn ghost sm" id="again">🔊 Réécouter</button></div>
        <p class="small mut" style="text-align:center">Avez-vous lu comme le récitateur ?</p>
        <div class="row" style="justify-content:center"><button class="btn ghost" data-self="0">Pas encore</button><button class="btn" data-self="1">Oui, je l'ai bien lu</button></div>`;
      $('#again', stage).onclick = () => play(it.oral);
      stage.querySelectorAll('[data-self]').forEach(b => (b.onclick = () => done(b.dataset.self === '1')));
    };
    return;
  }
  stage.innerHTML = `${head}
    ${it.listen ? '<div class="row" style="justify-content:center;margin:8px 0"><button class="lw-play big" id="lsn" aria-label="Écouter"><span>🔊</span></button></div>' : ''}
    <div class="qprompt">${it.prompt}</div>
    <div class="opts ${it.arabic ? 'ar-opts' : ''}">${it.options.map((o, j) => `<button class="opt ${it.arabic ? 'ar' : ''}" data-j="${j}">${esc(o)}</button>`).join('')}</div>`;
  if (it.listen) {
    const go = () => play(it.listen).then(ok => {
      if (ok || stage.querySelector('#skipq')) return;
      stage.insertAdjacentHTML('beforeend', '<div class="row" style="justify-content:center;margin-top:10px"><button class="btn ghost sm" id="skipq">Passer cette question (audio indisponible)</button></div>');
      $('#skipq', stage).onclick = () => done(null);
    });
    $('#lsn', stage).onclick = go; go();
  }
  stage.querySelectorAll('[data-j]').forEach(b => (b.onclick = () => {
    const ok = it.options[+b.dataset.j] === it.answer;
    stage.querySelectorAll('[data-j]').forEach(x => { x.disabled = true; if (it.options[+x.dataset.j] === it.answer) x.classList.add('right'); });
    if (!ok) b.classList.add('wrong');
    setTimeout(() => done(ok), ok ? 700 : 1500);
  }));
}

/** Fiche d'une case touchée dans un tableau. Pour l'alphabet : tout sur la lettre (sons : data-cs="nw" / "w"). */
export function cellDetailHTML(card, i) {
  const cell = gridCell(card.grid, i); if (!cell) return '';
  if (card.alpha) {
    const x = letterInfo(cell[0]); if (!x) return '';
    return `<div class="lg-detail"><button class="lgd-x" data-lgx aria-label="Fermer">✕</button><div class="lgd-top"><span class="ar lgd-big">${x.c}</span><div><b>${esc(x.name)}</b><span>Son : « ${esc(x.sound)} »${x.heavy ? ' · lettre lourde' : ''}</span></div></div>
      <p>${esc(x.how)}${x.zone ? ` Le son naît : ${esc(x.zone)}.` : ''}${x.joins ? '' : ' Elle ne s\'attache pas à la lettre suivante.'}</p>
      <div class="lgd-forms">${x.forms.map(([h, ar]) => `<div><span class="ar">${ar}</span><small>${esc(h)}</small></div>`).join('')}</div>
      <div class="lgd-snd">${x.nameW ? `<button class="btn soft sm" data-cs="nw">🔊 Son nom, récité : ${x.nameW.ar}${x.nameW.alone ? '' : ` (« ${esc(x.nameW.tr)} »)`}</button>` : ''}
        <button class="btn soft sm" data-cs="w">🔊 Dans un mot du Coran : ${x.w.ar} « ${esc(x.w.tr)} »</button></div></div>`;
  }
  return `<div class="lg-detail center"><button class="lgd-x" data-lgx aria-label="Fermer">✕</button><span class="ar lgd-big">${cell[0]}</span>${cell[1] ? `<b class="lgd-tr">« ${esc(cell[1])} »</b>` : ''}<span class="small mut">Lisez-la à voix haute.</span></div>`;
}
/** Son d'une fiche d'alphabet : nom récité (nw) ou mot du Coran (w). */
export function cellSound(card, i, key) {
  const cell = card?.alpha && gridCell(card.grid, i); if (!cell) return null;
  const x = letterInfo(cell[0]); return key === 'nw' ? x?.nameW : x?.w;
}

/** Ouvre la fiche d'une case juste à côté de la case (comme la loupe des mots), dans `host`. i < 0 : ferme. */
export function cellPop(host, card, i) {
  let pop = host.querySelector(':scope > .lg-pop');
  if (i == null || i < 0) { if (pop) pop.hidden = true; return; }
  if (!pop) { pop = document.createElement('div'); pop.className = 'lg-pop'; host.appendChild(pop); }
  pop.innerHTML = cellDetailHTML(card, i); pop.hidden = false;
  const cell = host.querySelector(`.lgrid [data-gi="${i}"]`), grid = host.querySelector('.lgrid');
  const place = () => { if (!pop.hidden) placeLoupe(pop, cell, 'cell-' + i); };
  // la case doit être visible dans le tableau qui défile, puis la fiche se place contre elle
  // (les défilements faits ici ne doivent pas refermer la fiche)
  if (grid) grid._lock = Date.now() + 400;
  if (cell && grid) { const g = grid.getBoundingClientRect(), c = cell.getBoundingClientRect(); if (c.top < g.top || c.bottom > g.bottom) grid.scrollTop += c.top - g.top - (g.height - c.height) / 2; }
  place();
  if (grid && !grid._popScroll) { grid._popScroll = true; grid.addEventListener('scroll', () => { if (Date.now() < (grid._lock || 0)) return; const p2 = host.querySelector(':scope > .lg-pop'); if (p2 && !p2.hidden) p2.hidden = true; }, { passive: true }); }
}
