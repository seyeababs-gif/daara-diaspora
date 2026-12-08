// Copie les fichiers publics du site dans dist/ (aucune dépendance, aucune compilation).
// Utilisé par les hébergeurs qui exigent une étape « build » (Hostinger Node.js, Vercel, Netlify…).
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist');
const PUBLIC = ['index.html', '404.html', 'manifest.webmanifest', 'sw.js', 'robots.txt', '.htaccess', 'css', 'js', 'assets'];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
for (const item of PUBLIC) {
  const src = path.join(root, item);
  if (fs.existsSync(src)) fs.cpSync(src, path.join(out, item), { recursive: true });
}
console.log('Site prêt dans dist/ :', fs.readdirSync(out).join(', '));
