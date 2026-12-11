// Lecteur de leçon : découvrir (cartes), s'exercer (quiz), résultat.
import { $, esc, toast, confetti } from '../lib/dom.js';
import { lessonById, COURSES, nextLesson, canSpeak, speak, wordAudio, verseAudio } from '../data/lessons.js';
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
  // Un mot du Coran, par la voix d'un récitateur. Si le mot seul ne se charge pas, le verset entier.
  const playWord = async w => {
    const src = await wordAudio(w);
    audio.src = src.url;
    try { await audio.play(); return true; } catch (e) {
      if (src.word) { audio.src = verseAudio(w.s, w.a); try { await audio.play(); return true; } catch (e2) { /* */ } }
      toast('Audio indisponible, vérifiez la connexion.', 'bad'); return false;
    }
  };
  const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const words = (L.cards || []).filter(k => k.w).map(k => ({ ...k.w, la: k.la }));
  if (!adult) el.className = 'wrap kids-mode';

  el.innerHTML = `<div class="play">
    <div class="row between" style="margin-bottom:12px"><a class="btn ghost sm" href="#/parcours">← Parcours</a><span class="small mut">${esc(course.name)} · leçon ${idx + 1} sur ${course.lessons.length}</span></div>
    <div class="card" style="background:var(--gd);color:#fff;border:0"><span class="small" style="opacity:.8">${esc(L.unit)}</span><h2 style="margin:2px 0 6px">${esc(L.title)}</h2><p style="margin:0;opacity:.92">${esc(L.intro)}</p></div>
    <div class="steps-bar" id="sb"></div>
    <div class="card lesson" id="stage" style="margin-top:12px"></div></div>`;
  const stage = $('#stage', el);
  const steps = L.read ? ['Lire'] : ['Découvrir', 'S\'exercer', 'Résultat'];
  const setStep = i => { $('#sb', el).innerHTML = steps.map((s, j) => `<span class="${j === i ? 'on' : j < i ? 'done' : ''}">${j < i ? '✓ ' : ''}${esc(s)}</span>`).join(''); };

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
  const showCards = () => {
    setStep(0);
    const k = L.cards[c];
    const hasVoice = k.w || k.pair || k.ex;
    stage.innerHTML = `<div class="glyph">${k.big}</div><h3 style="text-align:center;margin-top:6px">${esc(k.title)}</h3><p style="text-align:center;max-width:36em;margin:0 auto 12px">${esc(k.text)}</p>
      ${k.w ? `<div class="lw-word"><button class="lw-play" id="wp" aria-label="Écouter"><span>🔊</span></button><div><span class="ar">${k.w.ar}</span><small>${k.example ? 'Exemple : ' : ''}« ${esc(k.w.tr)} »${k.w.fr ? ' · ' + esc(k.w.fr) : ''}</small></div></div>` : ''}
      ${k.pair ? `<div class="lw-pair">${k.pair.map((p, j) => `<button class="lw-word" data-pw="${j}"><span class="lw-play"><span>🔊</span></span><div><b class="ar">${p.la}</b> <span class="ar">${p.ar}</span><small>« ${esc(p.tr)} »</small></div></button>`).join('')}</div>` : ''}
      <div class="row" style="justify-content:center">${k.speak && !hasVoice && canSpeak() ? '<button class="btn soft sm" id="tts">Écouter (voix de synthèse)</button>' : ''}${k.ex ? `<button class="btn soft sm" id="ex">🔊 Écouter le verset (${esc(surah(k.ex[0]).name)}, ${k.ex[1]})</button>` : ''}</div>
      <div class="dots">${L.cards.map((_, j) => `<i class="${j === c ? 'on' : ''}"></i>`).join('')}</div>
      <div class="row between"><button class="btn ghost" id="pv" ${c ? '' : 'disabled'}>Précédent</button><button class="btn" id="nx">${c < L.cards.length - 1 ? 'Suivant' : 'Passer à l\'exercice'}</button></div>`;
    $('#tts', stage)?.addEventListener('click', () => speak(k.speak));
    $('#wp', stage)?.addEventListener('click', () => playWord(k.w));
    stage.querySelectorAll('[data-pw]').forEach(b => b.addEventListener('click', () => playWord(k.pair[+b.dataset.pw])));
    $('#ex', stage)?.addEventListener('click', () => playAyah(k.ex[0], k.ex[1]));
    $('#pv', stage).onclick = () => { c--; showCards(); };
    $('#nx', stage).onclick = () => { if (c < L.cards.length - 1) { c++; showCards(); } else startQuiz(); };
  };

  // ----- 2. S'exercer -----
  let Q = [], q = 0, good = 0, skipped = 0;
  // Exercices d'écoute (on entend le récitateur, on choisit) et de lecture à voix haute,
  // ajoutés aux questions écrites de la leçon.
  const listenQs = () => {
    const out = [];
    const letters = words.filter(w => w.la).map(w => w.la);
    for (const w of words) {
      if (w.la && letters.length >= 2) out.push({ listen: w, prompt: '<span class="q">Écoutez ce mot. Par quelle lettre commence-t-il ?</span>', answer: w.la, options: shuffle([w.la, ...shuffle(letters.filter(x => x !== w.la)).slice(0, 3)]), arabic: true });
      else if (!w.la && words.length >= 3) out.push({ listen: w, prompt: '<span class="q">Écoutez, puis touchez le mot entendu.</span>', answer: w.ar, options: shuffle([w.ar, ...shuffle(words.filter(x => x.ar !== w.ar).map(x => x.ar)).slice(0, 3)]), arabic: true });
    }
    for (const k of L.cards || []) if (k.pair) for (const p of k.pair) out.push({ listen: p, prompt: '<span class="q">Écoutez. Quelle lettre entendez-vous au début du mot ?</span>', answer: p.la, options: shuffle(k.pair.map(x => x.la)), arabic: true });
    return shuffle(out).slice(0, L.pairQuiz ? 6 : 4);
  };
  const oralQs = () => L.oral ? shuffle(words).slice(0, 3).map(w => ({ oral: w })) : [];
  const startQuiz = () => {
    const extra = [...listenQs(), ...oralQs()];
    const written = L.quiz ? L.quiz() : [];
    Q = shuffle([...written.slice(0, Math.max(4, 12 - extra.length)), ...extra]);
    q = 0; good = 0; skipped = 0; ask();
  };
  const ask = () => {
    setStep(1);
    if (q >= Q.length) return result();
    const it = Q[q];
    const head = `<div class="row between small mut"><span>Question ${q + 1} sur ${Q.length}</span><span>${good} bonne${good > 1 ? 's' : ''} réponse${good > 1 ? 's' : ''}</span></div>`;
    // Lire à voix haute : l'élève lit, puis écoute le récitateur et juge honnêtement.
    if (it.oral) {
      stage.innerHTML = `${head}<div class="qprompt"><span class="q">Lisez ce mot à voix haute</span><span class="glyph">${it.oral.ar}</span></div>
        <div id="orl" class="row" style="justify-content:center"><button class="btn" id="chk">J'ai lu, vérifier</button></div>`;
      $('#chk', stage).onclick = () => {
        playWord(it.oral);
        $('#orl', stage).outerHTML = `<p class="oral-ans">« ${esc(it.oral.tr)} »${it.oral.fr ? ` <span class="mut">· ${esc(it.oral.fr)}</span>` : ''}</p>
          <div class="row" style="justify-content:center"><button class="btn ghost sm" id="again">🔊 Réécouter</button></div>
          <p class="small mut" style="text-align:center">Avez-vous lu comme le récitateur ?</p>
          <div class="row" style="justify-content:center"><button class="btn ghost" data-self="0">Pas encore</button><button class="btn" data-self="1">Oui, je l'ai bien lu</button></div>`;
        $('#again', stage).onclick = () => playWord(it.oral);
        stage.querySelectorAll('[data-self]').forEach(b => (b.onclick = () => { if (b.dataset.self === '1') good++; q++; ask(); }));
      };
      return;
    }
    stage.innerHTML = `${head}
      ${it.listen ? '<div class="row" style="justify-content:center;margin:8px 0"><button class="lw-play big" id="lsn" aria-label="Écouter"><span>🔊</span></button></div>' : ''}
      <div class="qprompt">${it.prompt}</div>
      <div class="opts ${it.arabic ? 'ar-opts' : ''}">${it.options.map((o, j) => `<button class="opt ${it.arabic ? 'ar' : ''}" data-j="${j}">${esc(o)}</button>`).join('')}</div>`;
    if (it.listen) {
      const go = () => playWord(it.listen).then(ok => { if (!ok && !stage.querySelector('#skipq')) stage.insertAdjacentHTML('beforeend', '<div class="row" style="justify-content:center;margin-top:10px"><button class="btn ghost sm" id="skipq">Passer cette question (audio indisponible)</button></div>'); const sk = $('#skipq', stage); if (sk) sk.onclick = () => { skipped++; q++; ask(); }; });
      $('#lsn', stage).onclick = go; go();
    }
    stage.querySelectorAll('[data-j]').forEach(b => (b.onclick = () => {
      const ok = it.options[+b.dataset.j] === it.answer;
      if (ok) good++;
      stage.querySelectorAll('[data-j]').forEach(x => { x.disabled = true; if (it.options[+x.dataset.j] === it.answer) x.classList.add('right'); });
      if (!ok) b.classList.add('wrong');
      q++; setTimeout(ask, ok ? 700 : 1500);
    }));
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
  return () => { audio.pause(); try { speechSynthesis.cancel(); } catch (e) { /* */ } };
}
