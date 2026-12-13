// Langue de l'interface. Le site est écrit en français ; en anglais, chaque texte affiché
// est remplacé à la volée grâce au dictionnaire js/i18n/en.js (texte français → anglais).
// Les morceaux variables d'un texte (nom, nombre…) sont notés {} dans le dictionnaire.
const KEY = 'alk-lang';
export const LANG = (() => { try { return localStorage.getItem(KEY) === 'en' ? 'en' : 'fr'; } catch { return 'fr'; } })();
export const LOCALE = LANG === 'en' ? 'en-GB' : 'fr-FR';

export function setLang(l) {
  try { localStorage.setItem(KEY, l === 'en' ? 'en' : 'fr'); } catch {}
  location.reload();
}

const exact = new Map();      // texte français normalisé → anglais
const patterns = [];          // { re, out }
const outputs = new Set();    // textes déjà traduits (pour ne pas retraduire)
const cache = new Map();
const norm = s => s.replace(/\s+/g, ' ').trim();
const FRW = /(^|[\s'’])(le|la|les|des|du|de|et|à|au|aux|pour|avec|sur|dans|est|une|un|pas|vous|votre|ce|qui|que)(?=[\s,.:;!?]|$)/i;
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function fill(out, caps) {
  let i = 0;
  return out.replace(/\{(\d*)\}/g, (_, n) => {
    const v = caps[n === '' ? i++ : +n] ?? '';
    const k = norm(v);
    if (!k) return v;
    const r = exact.get(k) ?? (k.length < 200 ? tr(k) : null);
    return r == null ? v : v.replace(k, r);
  });
}

// Traduit un texte (sans les espaces autour). Renvoie null si rien ne correspond.
export function tr(s) {
  const k = norm(s);
  if (!k || outputs.has(k)) return null;
  if (cache.has(k)) return cache.get(k);
  let r = exact.get(k) ?? null;
  if (r == null && /[A-Za-zÀ-ÿ]/.test(k)) {
    cache.set(k, null); // évite une boucle si une valeur insérée renvoie au même texte
    for (const p of patterns) {
      const m = k.match(p.re); if (!m) continue;
      const caps = m.slice(1);
      // Une valeur insérée est un nom, un nombre ou un texte qu'on sait traduire ;
      // si elle contient une phrase française inconnue, ce gabarit n'est pas le bon.
      if (caps.some(c => FRW.test(c) && !exact.has(norm(c)) && tr(c) == null)) continue;
      r = fill(p.out, caps); break;
    }
  }
  if (r != null) outputs.add(norm(r));
  cache.set(k, r);
  return r;
}
// Pour le code : t('Texte français') renvoie la traduction si l'anglais est actif.
export const t = s => (LANG === 'en' && tr(s)) || s;

const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'svg']);

function doText(n) {
  const v = n.nodeValue;
  if (!v || !/[A-Za-zÀ-ÿ]/.test(v)) return;
  const r = tr(v);
  if (r == null) return;
  const lead = v.match(/^\s*/)[0], tail = v.match(/\s*$/)[0];
  const nv = lead + r + tail;
  if (nv !== v) n.nodeValue = nv;
}
function doAttrs(el) {
  for (const a of ATTRS) { const v = el.getAttribute?.(a); if (v) { const r = tr(v); if (r != null && r !== v) el.setAttribute(a, r); } }
  if (el.tagName === 'INPUT' && /^(button|submit)$/.test(el.type) && el.value) { const r = tr(el.value); if (r != null) el.value = r; }
}
function walk(root) {
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1 || SKIP.has(root.tagName) || root.closest?.('[data-noi18n]')) return;
  doAttrs(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: n => n.nodeType === 1 ? (n.tagName === 'svg' ? (doAttrs(n), NodeFilter.FILTER_REJECT) : SKIP.has(n.tagName) || n.hasAttribute('data-noi18n') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) : NodeFilter.FILTER_ACCEPT
  });
  let n; while ((n = w.nextNode())) { if (n.nodeType === 3) doText(n); else doAttrs(n); }
}

function load(D) {
  const pieces = [];
  for (const [fr, en] of Object.entries(D)) {
    const k = norm(fr);
    if (!k.includes('{}')) { exact.set(k, en); continue; }
    const lit = k.split('{}');
    patterns.push({ re: new RegExp('^' + lit.map(reEsc).join('([\\s\\S]*?)') + '$'), out: en, w: lit.join('').length });
    // Le texte peut être coupé par une balise insérée : on retient aussi les morceaux fixes.
    if (!/\{\d/.test(en)) {
      const enLit = en.split('{}');
      if (enLit.length === lit.length) lit.forEach((p, i) => { const a = norm(p), b = norm(enLit[i]); if (a.length > 3 && /[a-zà-ÿ]{3}/i.test(a) && b && !D[a]) pieces.push([a, b]); });
    }
  }
  for (const [a, b] of pieces) if (!exact.has(a)) exact.set(a, b);
  patterns.sort((x, y) => y.w - x.w);
}

export async function startI18n() {
  document.documentElement.lang = LANG;
  if (LANG !== 'en') return;
  try {
    const { default: D } = await import('../i18n/en.js');
    load(D);
  } catch (e) { console.error(e); return; }
  document.title = t(document.title);
  const md = document.querySelector('meta[name="description"]'); if (md) md.content = t(md.content);
  walk(document.body);
  new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'characterData') doText(m.target);
      else if (m.type === 'attributes') doAttrs(m.target);
      else m.addedNodes.forEach(walk);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  const { alert: A, confirm: C, prompt: P } = window;
  window.alert = m => A.call(window, t(String(m)));
  window.confirm = m => C.call(window, t(String(m)));
  window.prompt = (m, d) => P.call(window, t(String(m)), d);
}
