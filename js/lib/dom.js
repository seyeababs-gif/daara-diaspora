// Petits outils d'interface sans dépendance.
export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let toastTimer;
export function toast(msg, kind = '') {
  const el = $('#toast');
  el.textContent = msg;
  el.className = 'toast on ' + kind;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast'; }, 3200);
}

/** Ouvre une fenêtre modale. Renvoie une promesse résolue avec la valeur passée à close(). */
export function modal({ title, body, actions = [{ label: 'Fermer', value: null, ghost: true }], onMount }) {
  return new Promise(resolve => {
    const ov = document.createElement('div');
    ov.className = 'overlay';
    ov.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-t">
      <h3 id="dlg-t">${esc(title)}</h3><div class="dlg-body">${body}</div>
      <div class="dlg-actions">${actions.map((a, i) => `<button class="btn ${a.ghost ? 'ghost' : ''} ${a.danger ? 'danger' : ''}" data-i="${i}">${esc(a.label)}</button>`).join('')}</div></div>`;
    const prev = document.activeElement;
    const close = v => { ov.remove(); document.removeEventListener('keydown', onKey); prev?.focus?.(); resolve(v); };
    const onKey = e => { if (e.key === 'Escape') close(null); };
    ov.addEventListener('click', e => {
      if (e.target === ov) return close(null);
      const b = e.target.closest('[data-i]');
      if (!b) return;
      const a = actions[+b.dataset.i];
      if (a.validate && !a.validate(ov)) return;
      close(typeof a.value === 'function' ? a.value(ov) : a.value);
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(ov);
    onMount?.(ov, close);
    (ov.querySelector('input,select,textarea') || ov.querySelector('.dlg-actions .btn:last-child'))?.focus();
  });
}

export const confirmBox = (title, text, okLabel = 'Confirmer', danger = false) =>
  modal({ title, body: `<p>${esc(text)}</p>`, actions: [{ label: 'Annuler', value: false, ghost: true }, { label: okLabel, value: true, danger }] });

export const initials = name => String(name || '?').split(/\s+/).filter(Boolean).slice(-2).map(w => w[0]).join('').toUpperCase();

export const avatar = (name, color = '#0e4d3c', size = 48) =>
  `<span class="avatar" style="--c:${esc(color)};--s:${size}px" aria-hidden="true">${esc(initials(name))}</span>`;

export const empty = (title, text, action = '') =>
  `<div class="empty"><svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true"><rect x="14" y="6" width="36" height="52" rx="18" fill="var(--sand)"/><rect x="22" y="18" width="20" height="3" rx="1.5" fill="var(--g)"/><rect x="22" y="27" width="14" height="3" rx="1.5" fill="var(--g)"/><rect x="22" y="36" width="20" height="3" rx="1.5" fill="var(--g)"/></svg><h3>${esc(title)}</h3><p class="mut">${esc(text)}</p>${action}</div>`;

export function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('div');
  c.className = 'confetti';
  const colors = ['#e0a526', '#0e4d3c', '#c8553d', '#3fb48f', '#f4d27a'];
  c.innerHTML = Array.from({ length: 60 }, (_, i) =>
    `<i style="left:${Math.random() * 100}%;background:${colors[i % 5]};animation-delay:${Math.random() * .4}s;transform:rotate(${Math.random() * 360}deg)"></i>`).join('');
  document.body.appendChild(c);
  setTimeout(() => c.remove(), 2600);
}

/** Chargeur unique d'Alkabirou : le logo, un anneau doré qui tourne, et un texte facultatif. */
export const loader = (label = '', cls = '') => `<div class="ak-load ${cls}" role="status" aria-live="polite"><span class="ak-ring"><img src="assets/alkabirou-mark.png" alt="" width="34" height="26"></span>${label ? `<span class="ak-lbl">${esc(label)}</span>` : '<span class="sr">Chargement</span>'}</div>`;
