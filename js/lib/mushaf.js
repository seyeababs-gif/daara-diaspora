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
 * Place la loupe juste à côté du mot touché : en dessous s'il y a la place, sinon au-dessus,
 * centrée sur le mot sans sortir de l'écran. Une petite flèche pointe vers le mot.
 */
export function placeLoupe(box, anchor, key = null) {
  if (!box || box.hidden || !anchor) return;
  const host = box.parentElement;
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  const hr = host.getBoundingClientRect(), ar = anchor.getBoundingClientRect();
  const vw = document.documentElement.clientWidth, pad = 8;
  const w = Math.min(380, vw - pad * 2);
  box.style.width = w + 'px';
  // Horizontal : centré sur le mot, sans dépasser de l'écran.
  let left = ar.left + ar.width / 2 - w / 2;
  left = Math.max(pad, Math.min(left, vw - pad - w));
  box.style.left = (left - hr.left) + 'px';
  box.style.setProperty('--ax', Math.max(18, Math.min(w - 18, ar.left + ar.width / 2 - left)) + 'px');
  // Vertical : sous le mot, ou au-dessus s'il n'y a pas la place (barre d'onglets comprise).
  const h = box.offsetHeight, bottomLimit = window.innerHeight - (window.innerWidth <= 760 ? 84 : 12);
  const below = ar.bottom + 10 + h <= bottomLimit || ar.top - 10 - h < 70;
  box.classList.toggle('above', !below);
  box.style.top = (below ? ar.bottom - hr.top + 10 : ar.top - hr.top - 10 - h) + 'px';
  // Si la loupe dépasse quand même de l'écran, on fait défiler juste ce qu'il faut.
  const br = box.getBoundingClientRect(), fresh = key == null || box.dataset.key !== String(key);
  box.dataset.key = key ?? '';
  if (fresh && (br.bottom > bottomLimit || br.top < 60)) window.scrollBy({ top: br.bottom > bottomLimit ? br.bottom - bottomLimit + 8 : br.top - 68, behavior: 'smooth' });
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
    placeLoupe(box, ay.querySelector(`.w[data-w="${st.k}"]`), `${st.i}-${st.k}`);
  };
  const onResize = () => placeLoupe(box, container.querySelector('.w.wself'), `${st.i}-${st.k}`);
  window.addEventListener('resize', onResize);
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
