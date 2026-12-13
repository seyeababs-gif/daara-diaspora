// Extrait de la référence de tilawa (ref-v3, texte Tanzil) la liste des mots de chaque verset, une fichier par sourate :
// l'écran « Réciter » affiche ainsi exactement les mots que tilawa compte (les numéros de mots correspondent).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const ref = JSON.parse(readFileSync('node_modules/@tilawa/core/assets/ref-v3.json', 'utf8'));
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const by = {};
for (const x of ref.ayahs) (by[x.s] ||= [])[x.a - 1] = x.w;
for (const [s, ay] of Object.entries(by)) writeFileSync(`${out}/${s}.json`, JSON.stringify(ay));
console.log('sourates', Object.keys(by).length);
