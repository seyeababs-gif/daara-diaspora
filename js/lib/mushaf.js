// Outils partagés pour afficher le Coran mot par mot et lettre par lettre (classe, leçons, jeux).
import { arabicDigits } from '../data/quran.js';
import { canSpeak, speak } from '../data/lessons.js';

/** Mots d'un verset. */
export const words = a => String(a || '').split(/\s+/).filter(Boolean);

/** Lettres d'un mot, chacune avec ses voyelles et signes (les marques suivent la lettre). */
export function letters(w) {
  const out = [];
  for (const ch of String(w || '')) { if (/\p{M}/u.test(ch) && out.length) out[out.length - 1] += ch; else out.push(ch); }
  return out;
}

/** Un verset découpé en mots cliquables. `sel` = index du mot souligné, `cls` = classe du soulignage. */
export const ayahWords = (text, sel = null, cls = 'wself') =>
  words(text).map((w, k) => `<span class="w ${k === sel ? cls : ''}" data-w="${k}">${w}</span>`).join(' ');

export const ayahNum = n => `<span class="num">﴿${arabicDigits(n)}﴾</span>`;

/** Loupe : le mot en grand et ses lettres. `on` = lettre allumée, `cls` = couleur de la lettre allumée. */
export function loupeHTML(word, { on = null, cls = 'self-on', head = '', close = true } = {}) {
  return `<div class="loupe-head"><span>${head}</span>${close ? '<button class="btn ghost sm" data-loupe-close>Fermer</button>' : ''}</div>
    <div class="loupe-word ar">${word}</div>
    <div class="loupe-letters ar">${letters(word).map((l, k) => `<button class="lt ${k === on ? cls : ''}" data-l="${k}">${l}</button>`).join('')}</div>`;
}

/**
 * Loupe d'apprentissage en autonomie : toucher un mot l'ouvre, toucher une lettre l'allume
 * (et la prononce si le téléphone a une voix arabe). L'apprenant seul est en doré.
 * `container` contient les mots (.w) ; `box` est l'élément de la loupe ; `getText(ayahIndex)` renvoie le verset.
 */
export function selfLoupe(container, box, getText) {
  let st = { i: null, k: null, l: null };
  const draw = () => {
    container.querySelectorAll('.w.wself').forEach(x => x.classList.remove('wself'));
    if (st.k == null) { box.hidden = true; box.innerHTML = ''; return; }
    const ay = (st.i != null && container.querySelector(`[data-i="${st.i}"]`)) || container;
    ay.querySelector(`.w[data-w="${st.k}"]`)?.classList.add('wself');
    const w = words(getText(st.i))[st.k];
    box.hidden = false;
    box.innerHTML = loupeHTML(w, { on: st.l, head: canSpeak() ? 'Touchez une lettre pour l\'entendre' : 'Le mot et ses lettres' });
  };
  container.addEventListener('click', e => {
    const w = e.target.closest('.w'); if (!w) return;
    const a = e.target.closest('[data-i]'), i = a ? +a.dataset.i : null, k = +w.dataset.w;
    st = st.i === i && st.k === k ? { i: null, k: null, l: null } : { i, k, l: null };
    draw();
  });
  box.addEventListener('click', e => {
    if (e.target.closest('[data-loupe-close]')) { st = { i: null, k: null, l: null }; return draw(); }
    const lt = e.target.closest('[data-l]'); if (!lt) return;
    st.l = +lt.dataset.l; draw();
    speak(lt.textContent);
  });
  return { reset: () => { st = { i: null, k: null, l: null }; draw(); }, redraw: draw };
}
