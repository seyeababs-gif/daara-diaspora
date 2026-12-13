// Garder l'écran allumé (cours en classe, extrait vidéo, live) : le téléphone ne se verrouille plus tout seul.
// 1) API « Wake Lock » quand elle existe (Chrome, Android, iPhone iOS 16.4+) ;
// 2) sinon, une minuscule vidéo muette qui tourne en boucle, invisible (les téléphones ne s'éteignent pas pendant une vidéo).
let lock = null, video = null, wanted = 0;

async function grab() {
  if (!wanted || document.hidden) return;
  try {
    if ('wakeLock' in navigator) {
      if (!lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
      return;
    }
  } catch (e) { /* refusé (batterie faible, réglage) : on passe à la vidéo */ }
  if (!video) {
    video = document.createElement('video');
    video.src = 'assets/awake.mp4'; video.muted = true; video.loop = true;
    video.setAttribute('playsinline', ''); video.setAttribute('muted', ''); video.setAttribute('aria-hidden', 'true');
    video.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0.01;pointer-events:none;left:0;bottom:0';
    document.body.appendChild(video);
  }
  video.play().catch(() => {});
}
function onVis() { if (!document.hidden) grab(); }
// le verrou saute quand on change d'appli : on le reprend au retour, et à chaque toucher (l'iPhone exige parfois un geste)
document.addEventListener('visibilitychange', onVis);
document.addEventListener('pointerdown', () => { if (wanted && !lock && !(video && !video.paused)) grab(); }, true);

/** Garde l'écran allumé ; renvoie une fonction pour libérer. */
export function keepAwake() {
  wanted++; grab();
  let done = false;
  return () => {
    if (done) return; done = true;
    if (--wanted > 0) return;
    try { lock?.release(); } catch (e) { /* */ }
    lock = null;
    if (video) { video.pause(); video.remove(); video = null; }
  };
}
