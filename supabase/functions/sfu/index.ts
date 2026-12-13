// Alkabirou : passerelle vers le serveur de diffusion de Cloudflare (Realtime SFU) pour les cours publics en direct.
// Le professeur et jusqu'à 5 intervenants envoient leur voix une seule fois au serveur, qui la redistribue à toute la salle.
// Secrets à définir dans Supabase (Edge Functions → Secrets) :
//   CF_SFU_APP_ID    : identifiant de l'application SFU (Cloudflare → Realtime → Serverless SFU)
//   CF_SFU_APP_TOKEN : jeton secret de cette application
// La clé secrète reste ici, côté serveur : le navigateur ne la voit jamais.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const ID = /^[A-Za-z0-9_-]{6,80}$/;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const app = Deno.env.get('CF_SFU_APP_ID'), token = Deno.env.get('CF_SFU_APP_TOKEN');
  let b: any = {};
  try { b = await req.json(); } catch { /* corps vide */ }
  if (!app || !token) return json({ configured: false });
  if (b.action === 'ping') return json({ configured: true });
  const base = `https://rtc.live.cloudflare.com/v1/apps/${app}`;
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await fetch(base + path, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const t = await r.text();
    let j: any = {}; try { j = JSON.parse(t); } catch { j = { errorCode: 'bad_json', errorDescription: t.slice(0, 200) }; }
    return json({ status: r.status, ...j }, r.ok ? 200 : 502);
  };
  const sid = String(b.sessionId || '');
  const sd = b.sessionDescription && typeof b.sessionDescription.sdp === 'string' && ['offer', 'answer'].includes(b.sessionDescription.type)
    ? { type: b.sessionDescription.type, sdp: b.sessionDescription.sdp.slice(0, 200000) } : undefined;
  const tracks = Array.isArray(b.tracks) ? b.tracks.slice(0, 12).map((t: any) => ({
    location: t.location === 'remote' ? 'remote' : 'local',
    ...(t.mid != null ? { mid: String(t.mid).slice(0, 20) } : {}),
    ...(t.trackName ? { trackName: String(t.trackName).slice(0, 80) } : {}),
    ...(t.sessionId ? { sessionId: String(t.sessionId).slice(0, 80) } : {}),
  })) : [];
  switch (b.action) {
    case 'new': return call('POST', '/sessions/new');
    case 'tracks':
      if (!ID.test(sid) || !tracks.length) return json({ error: 'bad request' }, 400);
      return call('POST', `/sessions/${sid}/tracks/new`, { ...(sd ? { sessionDescription: sd } : {}), tracks });
    case 'renegotiate':
      if (!ID.test(sid) || !sd) return json({ error: 'bad request' }, 400);
      return call('PUT', `/sessions/${sid}/renegotiate`, { sessionDescription: sd });
    case 'close':
      if (!ID.test(sid) || !tracks.length) return json({ error: 'bad request' }, 400);
      return call('PUT', `/sessions/${sid}/tracks/close`, { tracks: tracks.map((t: any) => ({ mid: t.mid })), force: !sd, ...(sd ? { sessionDescription: sd } : {}) });
    default: return json({ error: 'action' }, 400);
  }
});
