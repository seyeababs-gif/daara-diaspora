// Révision espacée (muraja'a) : chaque sourate mémorisée revient selon un intervalle
// qui s'allonge quand la récitation est solide et se raccourcit en cas d'oubli.
// Inspiré de l'algorithme SM-2, adapté à des enfants (intervalles plafonnés à 30 jours).
export const GRADES = [
  { q: 1, label: 'Oubliée', hint: 'à reprendre avec l\'enseignant', cls: 'bad' },
  { q: 3, label: 'Hésitante', hint: 'quelques erreurs', cls: 'mid' },
  { q: 5, label: 'Parfaite', hint: 'sans erreur', cls: 'good' }
];

export function schedule(item, q, now = Date.now()) {
  let ease = item.ease ?? 2.5, interval = item.interval_days ?? 0, reps = item.reps ?? 0;
  if (q < 3) { reps = 0; interval = 1; }
  else {
    reps += 1;
    interval = reps === 1 ? 2 : reps === 2 ? 5 : Math.round(interval * ease);
    ease = Math.max(1.3, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  }
  interval = Math.min(30, Math.max(1, interval));
  return { ...item, state: q < 3 ? 'learning' : 'memorized', ease: +ease.toFixed(2), interval_days: interval, reps, last_reviewed_at: now, due_at: now + interval * 864e5 };
}

export const isDue = (item, now = Date.now()) => item.state === 'memorized' && (item.due_at ?? 0) <= now;
export const isWeak = item => item.state === 'memorized' && (item.due_at ?? 0) < Date.now() - 7 * 864e5;
