// Alluwa : la planche en bois du daara. Tout élément .alluwa prend la forme d'une planche
// d'un seul morceau, avec sa tête arrondie percée en haut (dessinée en clip-path, recalculée à chaque taille).
// Forme d'une vraie alluwa du Sénégal : un grand dôme arrondi dont les épaules descendent en courbe douce,
// surmonté d'une petite tête percée. A = hauteur du dôme.
function dims(W, sm) { const A = sm ? Math.min(W * 0.5, 60) : Math.min(W * 0.6, 220); return { A, hw: Math.min(W * 0.36, sm ? 50 : 150), ty: A * 0.3 }; }
function pathFor(W, H, sm) {
  const { A, hw, ty } = dims(W, sm), cx = W / 2, a = cx - hw / 2, b = cx + hw / 2, rb = Math.min(sm ? 16 : 34, H / 5), sh = Math.min(W * 0.1, 60);
  return `M0,${H - rb} L0,${A} C0,${A * 0.52} ${a - sh},${ty * 1.25} ${a},${ty} A${hw / 2},${ty} 0 0 1 ${b},${ty} C${b + sh},${ty * 1.25} ${W},${A * 0.52} ${W},${A} L${W},${H - rb} Q${W},${H} ${W - rb},${H} L${rb},${H} Q0,${H} 0,${H - rb} Z`;
}
function shape(el) {
  if (!el.classList.contains('alluwa')) return;
  const W = el.offsetWidth, H = el.offsetHeight;
  if (!W || !H || (el._w === W && el._h === H)) return;
  el._w = W; el._h = H;
  const sm = el.classList.contains('alluwa-sm');
  el.style.setProperty('--alh', dims(W, sm).A + 'px');
  el.style.clipPath = `path('${pathFor(W, H, sm)}')`;
}
// la forme est appliquée à l'image suivante : la changer pendant l'observation relancerait l'observateur en boucle
const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(es => requestAnimationFrame(() => es.forEach(e => shape(e.target)))) : null;
export function plank(el) {
  if (el.dataset.al) { el._w = 0; shape(el); return; }
  el.dataset.al = '1';
  // l'ombre portée se met sur une enveloppe : l'ombre de l'élément lui-même serait coupée par sa forme
  if (!el.parentElement?.classList.contains('alluwa-w')) {
    const w = document.createElement('div');
    w.className = 'alluwa-w';
    el.before(w); w.append(el);
  }
  if (ro) ro.observe(el, { box: 'border-box' }); else shape(el);
}
export function startAlluwa() {
  const scan = () => document.querySelectorAll('.alluwa:not([data-al])').forEach(plank);
  scan();
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
}
