// Couleur du parcours : chaque parcours a sa couleur, reprise par le site quand il est choisi
// (bande sous la barre du haut, carte « prochaine étape », barres de progression, onglet actif).
import { GOALS, GOAL_GROUPS } from '../config.js';
import { esc } from './dom.js';

const KEY = 'daara.path';
export const goalOf = id => GOALS.find(g => g.id === id) || null;

/** Applique (ou retire, avec null) la couleur d'un parcours sur tout le site. */
export function setPath(id) {
  const g = goalOf(id), root = document.documentElement;
  if (g) { root.style.setProperty('--pc', g.color); root.dataset.path = g.id; }
  else { root.style.removeProperty('--pc'); delete root.dataset.path; }
  try { g ? localStorage.setItem(KEY, g.id) : localStorage.removeItem(KEY); } catch (e) { /* */ }
}
/** Au démarrage : reprend la dernière couleur choisie. */
export function restorePath() { try { setPath(localStorage.getItem(KEY)); } catch (e) { /* */ } }

const label = g => g.step ? `Étape ${g.step}` : 'À tout moment';

/** Liste des parcours rangés par famille, avec leur bande de couleur.
 *  mode 'radio' : pour choisir ; 'list' : simple présentation. */
export function goalList(current, mode = 'radio') {
  return GOAL_GROUPS.map(gr => `<div class="goal-group"><div class="goal-group-t">${esc(gr.name)}</div>
    ${GOALS.filter(g => g.group === gr.id).map(g => {
      const inner = `<span class="goal-step">${label(g)}</span><b>${esc(g.name)}</b><span class="small mut">${esc(g.desc)}</span>`;
      return mode === 'radio'
        ? `<label class="goal-opt ${g.id === current ? 'on' : ''}" style="--gc:${g.color}"><input type="radio" name="g" value="${g.id}" ${g.id === current ? 'checked' : ''}><span class="goal-txt">${inner}</span></label>`
        : `<div class="goal-opt" style="--gc:${g.color}"><span class="goal-txt">${inner}</span></div>`;
    }).join('')}</div>`).join('');
}
/** Petite pastille du parcours actuel. */
export const goalChip = g => g ? `<span class="goal-chip" style="--gc:${g.color}">${esc(g.name)}</span>` : '';

/** Met à jour la surbrillance quand on coche un autre parcours dans la fenêtre de choix. */
export function wireGoalList(box) {
  box?.addEventListener('change', e => {
    if (e.target.name !== 'g') return;
    box.querySelectorAll('.goal-opt').forEach(o => o.classList.toggle('on', o.contains(e.target)));
  });
}

/** Bandeau « Mon parcours » bien visible : tous les parcours en pastilles colorées,
 *  l'actuel en premier, rempli de sa couleur (toujours visible sur téléphone). Un toucher sur une autre pastille change de parcours
 *  (data-goal) ; « Comparer les parcours » ouvre la liste détaillée (#goal). */
export function pathStrip(current) {
  const g = goalOf(current) || GOALS[0];
  return `<section class="pstrip" style="--gc:${g.color}" aria-label="Mon parcours">
    <div class="pstrip-top"><div><span class="pstrip-k">Mon parcours</span><b class="pstrip-n">${esc(g.name)}</b></div>
      <button class="btn sm pstrip-all" id="goal" type="button">⇄ Changer de parcours</button></div>
    <div class="pstrip-row" role="list">${[g, ...GOALS.filter(x => x.id !== g.id)].map(x => `<button type="button" role="listitem" class="pill ${x.id === g.id ? 'on' : ''}" style="--gc:${x.color}" ${x.id === g.id ? 'aria-current="true" disabled' : `data-goal="${x.id}"`}>${esc(x.short || x.name)}</button>`).join('')}</div>
  </section>`;
}
