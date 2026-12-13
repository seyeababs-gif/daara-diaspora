// Copie sur notre site les fichiers que Tilawa télécharge (modèle lite, référence, moteur ONNX WASM),
// avec vérification des empreintes sha256 du registre officiel.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, readFileSync, copyFileSync, readdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { MODEL_REGISTRY, REFERENCE } from '@tilawa/core';
const out = process.argv[2];
const sha = b => createHash('sha256').update(b).digest('hex');
async function grab(rel, expect) {
  const r = await fetch('https://tilawa.dev/v3/' + rel); if (!r.ok) throw new Error(rel + ' ' + r.status);
  const b = Buffer.from(await r.arrayBuffer());
  if (expect && sha(b) !== expect) throw new Error('empreinte fausse : ' + rel);
  mkdirSync(dirname(`${out}/${rel}`), { recursive: true }); writeFileSync(`${out}/${rel}`, b);
  console.log(rel, (b.length / 1e6).toFixed(1), 'Mo');
}
const lite = MODEL_REGISTRY.tiers.find(t => t.tier === 'lite');
await grab(lite.base + (lite.manifest.file || 'model.onnx'), lite.sha256);
await grab(REFERENCE.path, REFERENCE.sha256);
const ver = JSON.parse(readFileSync('node_modules/onnxruntime-web/package.json', 'utf8')).version;
const ort = `${out}/runtime/ort/${ver}`; mkdirSync(ort, { recursive: true });
for (const f of readdirSync('node_modules/onnxruntime-web/dist')) if (/^ort-wasm-simd-threaded\.jsep\.(mjs|wasm)$/.test(f)) { copyFileSync(`node_modules/onnxruntime-web/dist/${f}`, `${ort}/${f}`); console.log('ort', f); }
