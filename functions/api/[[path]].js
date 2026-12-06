// Cloudflare Pages Function: semua permintaan ke /api/* diteruskan ke Google Apps Script.
// Variabel (Settings > Variables and Secrets):
//   APPS_SCRIPT_URL atau GAS_URL : URL Web App Apps Script (berakhiran /exec), salah satu cukup
//   API_SECRET                   : kunci rahasia; dikirim ke Apps Script dan harus sama dengan Script Property API_SECRET
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const gasUrl = env => env.APPS_SCRIPT_URL || env.GAS_URL;

export async function onRequestPost({ request, env }) {
  const url = gasUrl(env);
  if (!url) return json({ ok: 0, error: 'APPS_SCRIPT_URL (atau GAS_URL) belum diatur di Cloudflare Pages.' }, 500);
  const raw = await request.text();
  if (raw.length > 6 * 1024 * 1024) return json({ ok: 0, error: 'Permintaan terlalu besar.' }, 413);
  let d;
  try { d = JSON.parse(raw); } catch (_) { return json({ ok: 0, error: 'Permintaan tidak valid.' }, 400); }
  if (env.API_SECRET) d.secret = env.API_SECRET; // browser tidak pernah melihat kunci ini
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(d), redirect: 'follow' });
    return new Response(await r.text(), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  } catch (e) {
    return json({ ok: 0, error: 'Server data tidak dapat dihubungi, coba lagi.' }, 502);
  }
}

// Buka https://<domain>/api/rpc di browser untuk memeriksa variabel (nilainya tidak ditampilkan).
export const onRequestGet = ({ env }) => json({ ok: 1, fungsi_api: 'aktif', APPS_SCRIPT_URL_terisi: !!gasUrl(env), API_SECRET_terisi: !!env.API_SECRET });

export const onRequest = () => json({ ok: 0, error: 'Gunakan metode POST.' }, 405);
