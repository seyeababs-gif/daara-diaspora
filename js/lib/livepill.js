// Petite pastille « ● En direct maintenant (N) » qui mène au fil des directs.
export async function livePill(api, { always = false } = {}) {
  let n = 0;
  try { n = (await Promise.race([api.liveNow(), new Promise((_, no) => setTimeout(() => no(new Error('lent')), 2500))])).length; } catch (e) { /* lent ou hors ligne : pas de pastille */ }
  if (!n && !always) return '';
  return `<a class="live-pill" href="#/direct"><span class="fd-dot"></span>${n ? `En direct maintenant · ${n} cours` : 'Les cours en direct'}<span aria-hidden="true">→</span></a>`;
}
