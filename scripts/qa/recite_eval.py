# Banc d'essai de « Réciter » : de vraies récitations sont jouées comme si on parlait dans le micro,
# telles quelles (aucune erreur ne doit être signalée) ou modifiées (mot oublié, mot changé, verset sauté :
# l'erreur doit être trouvée au bon endroit). Mesure aussi le suivi (le texte va-t-il jusqu'au bout ?).
# Usage : python recite_eval.py <nom-du-réglage> '<réglages JSON>'
import json, os, subprocess, sys, time, urllib.request, random
from playwright.sync_api import sync_playwright

from recite_cases import cases, NV, SEGS, get, dur, W, B
NAME, TUNE = sys.argv[1], json.loads(sys.argv[2])

# ---------- Passage dans l'application ----------
res = []
with sync_playwright() as p:
    for name, s, f, want in cases:
        d = dur(f)
        br = p.chromium.launch(args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', f'--use-file-for-fake-audio-capture={f}%noloop', '--autoplay-policy=no-user-gesture-required'])
        c = br.new_context(viewport={'width': 390, 'height': 844}, permissions=['microphone']); pg = c.new_page()
        pg.goto(B + '#/connexion'); pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(800); pg.click('[data-demo=student]'); pg.wait_for_timeout(1000)
        n = NV[s]
        pg.evaluate("([s, t, n]) => { localStorage.setItem('alk.recite.test', JSON.stringify({ auto: true, tune: t })); localStorage.setItem('daara.recite', JSON.stringify({ s, from: 1, to: Math.min(n, 20), hide: true })); }", [s, TUNE, n])
        pg.goto(B + f'#/reciter/{s}'); pg.wait_for_function("window.__reciteStart && /Prêt/.test(document.querySelector('#rm-status')?.textContent || '')", timeout=240000)
        pg.evaluate("window.__reciteStart()")
        pg.wait_for_timeout(int(d * 1000) + 4000)
        pg.evaluate("window.__reciteStop()"); pg.wait_for_timeout(2500)
        r = pg.evaluate("({ marks: window.__recite.marks.filter(m => m.state === 'confirmed'), done: window.__recite.done, total: window.__recite.total, status: document.querySelector('#rm-status').textContent, shown: window.__recite.shown, fixes: window.__recite.fixes, gaps: window.__recite.gaps, t0: window.__recite.t0 })")
        lag = None
        if name == 'propre · Alafasy':
            # retard d'affichage : moment où le mot apparaît − moment où il finit d'être prononcé
            words = json.load(open('vendor/tilawa/w/%d.json' % s)); flat = [(a, w + 1) for a in range(1, min(n, 20) + 1) for w in range(len(words[a - 1]))]
            ends = {}
            for v in SEGS[s]:
                if len(v['segs']) == len(words[v['a'] - 1]):
                    for k, (pos, a0, b0) in enumerate(v['segs']): ends[(v['a'], k + 1)] = b0
            first = {}
            for t, i in r['shown']:
                for j in range(i + 1):
                    first.setdefault(j, t)
            lags = sorted(first[j] - r['t0'] - ends[flat[j]] for j in first if j < len(flat) and flat[j] in ends)
            if lags: lag = {'médiane_ms': lags[len(lags) // 2], 'max_ms': lags[-1], 'mots': len(lags)}
        br.close()
        ok_track = r['done'] >= r['total']
        if want:
            cls, a, w = want
            hit = [m for m in r['marks'] if int(m['at'].split(':')[0]) == a and (cls == 'skipped_passage' or abs(int(m['at'].split(':')[1]) - w) <= 1)]
            extra = [m for m in r['marks'] if m not in hit]
            row = {'cas': name, 's': s, 'trouvée': bool(hit), 'classe': hit[0]['cls'] if hit else '', 'fausses': len(extra), 'suivi': ok_track, 'attendu': f'{cls} {a}:{w}', 'vu': [f"{m['cls']} {m['at']}" for m in r['marks']], 'voix': r.get('fixes'), 'sauts': r.get('gaps')}
        else:
            row = {'cas': name, 's': s, 'fausses': len(r['marks']), 'suivi': ok_track, 'retard': lag, 'vu': [f"{m['cls']} {m['at']}" for m in r['marks']], 'avance': f"{r['done']}/{r['total']}", 'voix': r.get('fixes'), 'sauts': r.get('gaps')}
        res.append(row); print(json.dumps(row, ensure_ascii=False), flush=True)

clean = [r for r in res if 'trouvée' not in r]; err = [r for r in res if 'trouvée' in r]
summary = {
  'réglage': NAME,
  'récitations justes sans aucune fausse alerte': f"{sum(r['fausses'] == 0 for r in clean)}/{len(clean)}",
  'fausses alertes au total (récitations justes)': sum(r['fausses'] for r in clean),
  'erreurs trouvées au bon endroit': f"{sum(r['trouvée'] for r in err)}/{len(err)}",
  'suivi jusqu\'au bout (récitations justes)': f"{sum(r['suivi'] for r in clean)}/{len(clean)}",
  'retard d\'affichage médian (ms, Alafasy)': [r['retard']['médiane_ms'] for r in clean if r.get('retard')],
  'élèves (lent, rapide, aigu, loin, hésitation, reprise) sans fausse alerte': f"{sum(r['fausses'] == 0 for r in clean if r['cas'].startswith('élève'))}/{sum(1 for r in clean if r['cas'].startswith('élève'))}",
}
print('RÉSUMÉ', json.dumps(summary, ensure_ascii=False))
json.dump({'summary': summary, 'rows': res}, open(f'recite-{NAME}.json', 'w'), ensure_ascii=False, indent=1)
