// Lecteur de leçon : découvrir (cartes), s'exercer (quiz), résultat.
import { $, esc, toast, confetti } from '../lib/dom.js';
import { lessonById, COURSES, nextLesson, canSpeak, speak } from '../data/lessons.js';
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
    let ayahs; try { ayahs = await getSurahText(L.read.surah); } catch (e) { stage.innerHTML = '<p class="mut">Le texte n\'a pas pu être chargé. Vérifiez la connexion.</p>'; return; }
    let i = 0;
    const draw = () => {
      stage.innerHTML = `<p class="small mut">Verset ${i + 1} sur ${ayahs.length} · ${esc(surah(L.read.surah).name)}</p>
        ${L.read.surah !== 1 && i === 0 ? `<div class="ar" style="text-align:center;font-size:24px">${BASMALA}</div>` : ''}
        <div class="glyph mushaf-lite" id="rd" style="font-size:clamp(30px,5vw,46px);line-height:2">${ayahWords(ayahs[i])} <span class="num">﴿${arabicDigits(i + 1)}﴾</span></div>
        <p class="small mut" style="text-align:center;margin:0">Touchez un mot pour voir ses lettres</p>
        <div class="loupe" id="lp" hidden></div>
        <div class="row" style="justify-content:center;margin-top:12px"><button class="btn soft" id="ls">Écouter le récitateur</button><button class="btn" id="ok">J'ai lu ce verset à voix haute</button></div>
        <div class="bar g" style="margin-top:16px"><i style="width:${i / ayahs.length * 100}%"></i></div>`;
      selfLoupe($('#rd', stage), $('#lp', stage), () => ayahs[i]);
      $('#ls', stage).onclick = () => playAyah(L.read.surah, i + 1);
      $('#ok', stage).onclick = async () => {
        if (i < ayahs.length - 1) { i++; draw(); return; }
        await api.saveLesson(who.id, L.id, 100, true); await api.bump(who.id, { stars: 15 }); confetti();
        stage.innerHTML = `<div style="text-align:center"><div class="glyph" style="font-size:56px">🎉</div><h2>${adult ? 'Vous lisez Al-Fatiha !' : 'Tu sais lire Al-Fatiha !'}</h2>
          <p class="mut">Le cours de lecture est terminé. Lisez-la maintenant devant ${adult ? 'votre' : 'ton'} enseignant pour qu'il corrige les derniers détails.</p>
          <div class="row" style="justify-content:center"><a class="btn" href="#/parcours">Retour au parcours</a></div></div>`;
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
    stage.innerHTML = `<div class="glyph">${k.big}</div><h3 style="text-align:center;margin-top:6px">${esc(k.title)}</h3><p style="text-align:center;max-width:36em;margin:0 auto 12px">${esc(k.text)}</p>
      <div class="row" style="justify-content:center">${k.speak && canSpeak() ? '<button class="btn soft sm" id="tts">Écouter (voix de synthèse)</button>' : ''}${k.ex ? `<button class="btn soft sm" id="ex">Écouter le verset (${esc(surah(k.ex[0]).name)}, ${k.ex[1]})</button>` : ''}</div>
      <div class="dots">${L.cards.map((_, j) => `<i class="${j === c ? 'on' : ''}"></i>`).join('')}</div>
      <div class="row between"><button class="btn ghost" id="pv" ${c ? '' : 'disabled'}>Précédent</button><button class="btn" id="nx">${c < L.cards.length - 1 ? 'Suivant' : 'Passer à l\'exercice'}</button></div>`;
    $('#tts', stage)?.addEventListener('click', () => speak(k.speak));
    $('#ex', stage)?.addEventListener('click', () => playAyah(k.ex[0], k.ex[1]));
    $('#pv', stage).onclick = () => { c--; showCards(); };
    $('#nx', stage).onclick = () => { if (c < L.cards.length - 1) { c++; showCards(); } else startQuiz(); };
  };

  // ----- 2. S'exercer -----
  let Q = [], q = 0, good = 0;
  const startQuiz = () => { Q = L.quiz(); q = 0; good = 0; ask(); };
  const ask = () => {
    setStep(1);
    if (q >= Q.length) return result();
    const it = Q[q];
    stage.innerHTML = `<div class="row between small mut"><span>Question ${q + 1} sur ${Q.length}</span><span>${good} bonne${good > 1 ? 's' : ''} réponse${good > 1 ? 's' : ''}</span></div>
      <div class="qprompt">${it.prompt}</div>
      <div class="opts ${it.arabic ? 'ar-opts' : ''}">${it.options.map((o, j) => `<button class="opt ${it.arabic ? 'ar' : ''}" data-j="${j}">${esc(o)}</button>`).join('')}</div>`;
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
    const score = Math.round(good / Q.length * 100), passed = score >= PASS;
    try { await api.saveLesson(who.id, L.id, score, passed); if (passed) setQuest(who.id, 'lecon'); if (passed) await api.bump(who.id, { stars: 5 + Math.round(score / 20) }); } catch (e) { toast(e.message, 'bad'); }
    if (passed) confetti();
    const done = await api.lessons(who.id), nx = nextLesson(L.course, done);
    stage.innerHTML = `<div style="text-align:center">
      <div class="score ${passed ? 'ok' : ''}">${score} %</div>
      <h2>${passed ? (score === 100 ? 'Parfait !' : 'Leçon réussie !') : 'Encore un petit effort'}</h2>
      <p class="mut">${good} bonne${good > 1 ? 's' : ''} réponse${good > 1 ? 's' : ''} sur ${Q.length}. ${passed ? '' : `Il faut ${PASS} % pour valider : relisez les cartes puis réessayez.`}</p>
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
