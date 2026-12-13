# Petit serveur local qui envoie la même politique de sécurité (CSP) que .htaccess sur Hostinger.
import http.server, re, functools
csp = re.search(r'Content-Security-Policy "(.+?)"\s*$', open('.htaccess').read(), re.M).group(1).replace('\\"', '"')
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream'}
    def end_headers(self):
        self.send_header('Content-Security-Policy', csp); super().end_headers()
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(('', 8765), H).serve_forever()
