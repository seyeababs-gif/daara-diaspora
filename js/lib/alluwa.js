// Alluwa : la planche en bois du daara. Tout élément .alluwa prend la forme d'une planche
// d'un seul morceau, avec sa tête arrondie percée en haut (dessinée en clip-path, recalculée à chaque taille).
function pathFor(W, H, sm) {
  const HH = sm ? 22 : 54, hw = sm ? Math.min(60, W * 0.34) : Math.min(128, W * 0.4), f = sm ? 7 : 13, r = sm ? 10 : 14, rb = Math.min(sm ? 16 : 32, H / 4), cx = W / 2, a = cx - hw / 2, b = cx + hw / 2, y1 = HH - f;
  return `M0,${HH + r} Q0,${HH} ${r},${HH} L${a - f},${HH} Q${a},${HH} ${a},${y1} A${hw / 2},${y1} 0 0 1 ${b},${y1} Q${b},${HH} ${b + f},${HH} L${W - r},${HH} Q${W},${HH} ${W},${HH + r} L${W},${H - rb} Q${W},${H} ${W - rb},${H} L${rb},${H} Q0,${H} 0,${H - rb} Z`;
}
function shape(el) {
  if (!el.classList.contains('alluwa')) return;
  const W = el.offsetWidth, H = el.offsetHeight;
  if (!W || !H || (el._w === W && el._h === H)) return;
  el._w = W; el._h = H;
  el.style.clipPath = `path('${pathFor(W, H, el.classList.contains('alluwa-sm'))}')`;
}
const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(es => es.forEach(e => shape(e.target))) : null;
export function plank(el) {
  if (el.dataset.al) { el._w = 0; shape(el); return; }
  el.dataset.al = '1';
  // l'ombre portée se met sur une enveloppe : l'ombre de l'élément lui-même serait coupée par sa forme
  if (!el.parentElement?.classList.contains('alluwa-w')) {
    const w = document.createElement('div');
    w.className = 'alluwa-w';
    el.before(w); w.append(el);
  }
  if (ro) ro.observe(el); else shape(el);
}
export function startAlluwa() {
  const scan = () => document.querySelectorAll('.alluwa:not([data-al])').forEach(plank);
  scan();
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
}
