// Alkabirou : identifiants temporaires pour les serveurs relais (TURN) de Cloudflare.
// Sans relais, un appel de navigateur à navigateur échoue sur certains réseaux (4G/5G, entreprise, hôtel).
// Secrets à définir dans Supabase (Edge Functions → Secrets) :
//   CF_TURN_KEY_ID    : identifiant de la clé TURN (tableau de bord Cloudflare → Realtime → TURN)
//   CF_TURN_KEY_TOKEN : jeton secret de cette clé
// Sans ces secrets, la fonction renvoie une liste vide et l'appel reste direct (STUN seulement).
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const id = Deno.env.get('CF_TURN_KEY_ID'), token = Deno.env.get('CF_TURN_KEY_TOKEN');
  if (!id || !token) return json({ iceServers: [], relay: false });
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      // 4 h : plus long que le plus long des cours, assez court pour limiter un usage détourné.
      body: JSON.stringify({ ttl: 14400 }),
    });
    if (!r.ok) return json({ iceServers: [], relay: false, error: 'turn ' + r.status });
    const j = await r.json();
    const list = Array.isArray(j.iceServers) ? j.iceServers : j.iceServers ? [j.iceServers] : [];
    return json({ iceServers: list, relay: true });
  } catch (e) {
    return json({ iceServers: [], relay: false, error: String(e) });
  }
});
