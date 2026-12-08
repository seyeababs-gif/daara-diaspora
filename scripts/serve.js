// Petit serveur statique sans dépendance, pour les hébergements qui lancent « npm start ».
// Sert dist/ s'il existe (après « npm run build »), sinon la racine du projet.
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dir = fs.existsSync(path.join(root, 'dist', 'index.html')) ? path.join(root, 'dist') : root;
const port = process.env.PORT || 3000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8' };
const BLOCKED = /(^|\/)(\.git|\.github|supabase|node_modules|scripts)(\/|$)|\.(md|sql|yml)$/;

http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(dir, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
  if (!file.startsWith(dir) || BLOCKED.test(p)) { res.writeHead(404); return res.end('Introuvable'); }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': TYPES['.html'] });
      return fs.createReadStream(path.join(dir, '404.html')).on('error', () => res.end('Introuvable')).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    res.end(data);
  });
}).listen(port, () => console.log(`Daara Diaspora sur le port ${port}`));
