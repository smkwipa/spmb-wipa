// Cloudflare Pages Function: semua permintaan ke /api/* diteruskan ke Google Apps Script.
// URL Apps Script disimpan di Cloudflare (Settings > Variables and Secrets > APPS_SCRIPT_URL), tidak ada di kode publik.
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export async function onRequestPost({ request, env }) {
  if (!env.APPS_SCRIPT_URL) return json({ ok: 0, error: 'APPS_SCRIPT_URL belum diatur di Cloudflare Pages.' }, 500);
  const body = await request.text();
  if (body.length > 6 * 1024 * 1024) return json({ ok: 0, error: 'Permintaan terlalu besar.' }, 413);
  try {
    const r = await fetch(env.APPS_SCRIPT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body, redirect: 'follow' });
    return new Response(await r.text(), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  } catch (e) {
    return json({ ok: 0, error: 'Server data tidak dapat dihubungi, coba lagi.' }, 502);
  }
}

// Buka https://<domain>/api/rpc di browser untuk memeriksa apakah variabel sudah terbaca (nilainya tidak ditampilkan).
export const onRequestGet = ({ env }) => json({ ok: 1, fungsi_api: 'aktif', APPS_SCRIPT_URL_terisi: !!env.APPS_SCRIPT_URL });

export const onRequest = () => json({ ok: 0, error: 'Gunakan metode POST.' }, 405);
