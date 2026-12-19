# Vérifie l'envoi des e-mails (SMTP Resend) : inscription puis « mot de passe oublié » vers delivered@resend.dev,
# l'adresse de test de Resend (aucune vraie boîte ne reçoit rien). Le compte créé est supprimé à la fin.
import os, re, sys, json, urllib.request
URL = os.environ['SUPABASE_URL']; SR = os.environ['SUPABASE_SERVICE_ROLE_KEY']
ANON = re.search(r"SUPABASE_ANON_KEY:\s*'([^']+)'", open('js/config.js').read()).group(1)
def call(m, p, b=None, key=ANON):
    r = urllib.request.Request(URL + p, method=m, data=json.dumps(b).encode() if b is not None else None,
                               headers={'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(r, timeout=40) as x: t = x.read().decode(); return x.status, (json.loads(t) if t else {})
    except urllib.error.HTTPError as e: return e.code, e.read().decode()[:400]
EM = 'delivered@resend.dev'; ok = True
# nettoyage préalable (un ancien essai)
s, users = call('GET', '/auth/v1/admin/users?per_page=1000', key=SR)
for u in users.get('users', []):
    if u['email'] == EM: call('DELETE', f"/auth/v1/admin/users/{u['id']}", key=SR)
s, r = call('POST', '/auth/v1/signup', {'email': EM, 'password': 'Smtp-test-aB9!x', 'data': {'full_name': 'Test Envoi', 'role': 'student'}})
print('inscription →', s, r if s >= 400 else 'e-mail de confirmation envoyé'); ok &= s < 400
uid = r.get('id') or (r.get('user') or {}).get('id') if isinstance(r, dict) else None
s, r = call('POST', '/auth/v1/recover', {'email': EM})
print('mot de passe oublié →', s, r if s >= 400 else 'e-mail envoyé'); ok &= s < 400
s, users = call('GET', '/auth/v1/admin/users?per_page=1000', key=SR)
for u in users.get('users', []):
    if u['email'] == EM: call('DELETE', f"/auth/v1/admin/users/{u['id']}", key=SR); print('compte de test supprimé')
print('RÉSULTAT', 'OK' if ok else 'ÉCHEC'); sys.exit(0 if ok else 1)
