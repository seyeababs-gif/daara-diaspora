#!/bin/sh
# Vérifie la syntaxe de tous les fichiers comme le navigateur les lit (modules). À lancer avant chaque envoi.
bad=0
for f in $(git ls-files 'js/*.js' 'js/**/*.js'); do node --input-type=module --check < "$f" 2>/dev/null || { echo "ERREUR : $f"; node --input-type=module --check < "$f" 2>&1 | head -4; bad=1; }; done
node --check sw.js || bad=1
[ $bad = 0 ] && echo "syntaxe OK"
exit $bad
