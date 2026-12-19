// « Installer l'application » : Alkabirou s'ajoute à l'écran d'accueil et s'ouvre en plein écran, comme une appli.
// Android / ordinateur (Chrome, Edge…) : la vraie fenêtre d'installation du navigateur.
// iPhone / iPad : Safari n'a pas de bouton automatique → on montre les 3 gestes, avec la bonne icône.
import { modal, toast } from './dom.js';

let deferred = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; document.querySelectorAll('[data-install]').forEach(b => { b.hidden = false; }); });
addEventListener('appinstalled', () => { deferred = null; document.querySelectorAll('[data-install]').forEach(b => { b.hidden = true; }); toast('Alkabirou est installé sur votre écran d\'accueil.', 'good'); });

const ua = navigator.userAgent || '';
export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = () => /Android/.test(ua);
const inApp = () => /FBAN|FBAV|Instagram|Line\/|GSA\/|Snapchat|TikTok|WhatsApp|LinkedInApp|Twitter/i.test(ua);
const iosSafari = () => isIOS() && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua) && !inApp();

/** Bouton à placer dans une page ; caché si l'application est déjà installée. */
export const installButton = (cls = 'btn ghost') => isInstalled() ? '' : `<button type="button" class="${cls}" data-install>📲 Installer l'application</button>`;

const SHARE = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-5px"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 11v8a2 2 0 002 2h10a2 2 0 002-2v-8"/></svg>';
const steps = list => `<ol class="inst-steps">${list.map(s => `<li>${s}</li>`).join('')}</ol>`;

export async function install() {
  if (isInstalled()) return toast('Vous utilisez déjà l\'application installée.', 'good');
  if (deferred) {
    const p = deferred; deferred = null;
    p.prompt(); const r = await p.userChoice.catch(() => null);
    if (r?.outcome === 'accepted') toast('Installation en cours…', 'good');
    return;
  }
  let body;
  if (isIOS() && !iosSafari()) body = `<p>Sur iPhone, l'installation se fait depuis <b>Safari</b>.</p>${steps([
    'Copiez l\'adresse <b>alkabirou.com</b> (ou touchez ⋯ → « Ouvrir dans Safari »).',
    'Dans Safari, touchez ' + SHARE + ' <b>Partager</b>.',
    'Touchez <b>« Sur l\'écran d\'accueil »</b>, puis <b>Ajouter</b>.'])}`;
  else if (isIOS()) body = steps([
    'Touchez ' + SHARE + ' <b>Partager</b>, en bas de l\'écran (en haut sur iPad).',
    'Faites défiler et touchez <b>« Sur l\'écran d\'accueil »</b>.',
    'Touchez <b>Ajouter</b> : l\'icône Alkabirou apparaît sur votre écran d\'accueil.']);
  else if (isAndroid() && inApp()) body = `<p>Ouvrez d'abord le site dans <b>Chrome</b> : menu ⋮ → « Ouvrir dans Chrome ».</p>${steps([
    'Dans Chrome, touchez le menu <b>⋮</b> en haut à droite.', 'Touchez <b>« Installer l\'application »</b> (ou « Ajouter à l\'écran d\'accueil »).', 'Confirmez.'])}`;
  else if (isAndroid()) body = steps([
    'Touchez le menu <b>⋮</b> en haut à droite de Chrome.', 'Touchez <b>« Installer l\'application »</b> (ou « Ajouter à l\'écran d\'accueil »).', 'Confirmez : l\'icône Alkabirou apparaît sur votre écran d\'accueil.']);
  else body = `<p>Sur ordinateur, dans Chrome ou Edge : touchez l'icône d'installation <b>⊕</b> à droite de la barre d'adresse, puis <b>Installer</b>.</p>
    <p class="small mut">Sur téléphone, ouvrez <b>alkabirou.com</b> : iPhone → Safari → Partager → « Sur l'écran d'accueil » ; Android → Chrome → ⋮ → « Installer l'application ».</p>`;
  await modal({ title: '📲 Installer Alkabirou', body: `${body}<p class="small mut" style="margin-top:12px">Gratuit, sans passer par l'App Store ni Google Play. Vous restez connecté, et les mises à jour arrivent toutes seules.</p>`, actions: [{ label: 'Compris', value: true }] });
}

document.addEventListener('click', e => { if (e.target.closest('[data-install]')) { e.preventDefault(); install(); } });

/** Petit rappel (téléphone, connecté, pas encore installé) : au plus une fois par semaine, refermable. */
// Visiteur non connecté : suggestion après 45 s passées sur le site, ou dès qu'il écoute une sourate.
let guestT = null;
export function guestNudge() { if (guestT) return; guestT = setTimeout(nudge, 45000); }
addEventListener('alk:engaged', () => { clearTimeout(guestT); guestT = -1; setTimeout(nudge, 3000); });

export function nudge() {
  try {
    if (isInstalled() || !(isIOS() || isAndroid()) || document.querySelector('.inst-nudge')) return;
    const last = +localStorage.getItem('alk.inst.nudge') || 0; if (Date.now() - last < 7 * 864e5) return;
    localStorage.setItem('alk.inst.nudge', String(Date.now()));
    const n = document.createElement('div'); n.className = 'inst-nudge'; n.setAttribute('role', 'status');
    n.innerHTML = `<span>📲 Mettez Alkabirou sur votre écran d'accueil</span><button type="button" class="btn sm acc" data-install>Installer</button><button type="button" class="inst-x" aria-label="Fermer">×</button>`;
    n.querySelector('.inst-x').onclick = () => n.remove(); n.querySelector('[data-install]').addEventListener('click', () => n.remove());
    document.body.appendChild(n); setTimeout(() => n.remove(), 20000);
  } catch (e) { /* */ }
}
