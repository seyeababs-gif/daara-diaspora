# Poids de chaque verset (nombre de lettres arabes, sans les voyelles) pour découper les alluwas du programme.
import json, re, pathlib
R = pathlib.Path(__file__).resolve().parents[2]
L = re.compile(r'[\u0621-\u063A\u0641-\u064A\u0671-\u06D3]')
out = []
for n in range(1, 115):
    ay = json.loads((R / 'vendor/tilawa/w' / f'{n}.json').read_text())
    out.append([sum(len(L.findall(w)) for w in v) for v in ay])
tot = sum(map(sum, out))
js = ('// Généré par scripts/hifz/gen_weights.py : nombre de lettres de chaque verset (sourate par sourate).\n'
      f'// Total : {tot} lettres, soit {tot / 604:.0f} lettres par page du mushaf de Médine en moyenne.\n'
      f'export const LETTERS_PER_PAGE = {tot / 604:.1f};\nexport const W = ' + json.dumps(out, separators=(',', ':')) + ';\n')
(R / 'js/data/weights.js').write_text(js)
print(tot, len(js), sum(map(len, out)))
