// Panel admin SPMB: login, verifikasi, hapus, dan cetak PDF formulir per peserta.
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const API = '/api/rpc'; // diteruskan oleh functions/api/[[path]].js ke Google Apps Script
let META, ADM = [], TOKEN = sessionStorage.getItem('tk') || '';
async function api(action, data = {}) {
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, token: TOKEN, ...data }) });
  const j = await r.json();
  if (!j.ok) throw new Error(j.error);
  return j.data;
}
function toast(m) { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = 'none', 4500); }
const getMeta = async () => META || (META = await api('meta'));

// ---------- admin ----------
async function initAdmin() {
  $('#frmLogin').hidden = !!TOKEN; $('#adm').hidden = !TOKEN;
  if (TOKEN) await loadAdm();
}
function logout() { TOKEN = ''; sessionStorage.removeItem('tk'); ADM = []; initAdmin(); }
$('#btnOut').onclick = logout;
$('#frmLogin').onsubmit = async e => {
  e.preventDefault();
  try { TOKEN = (await api('login', { user: e.target.user.value, pass: e.target.pass.value })).token; sessionStorage.setItem('tk', TOKEN); e.target.reset(); await initAdmin(); }
  catch (er) { toast(er.message); }
};
async function loadAdm() {
  const m = await getMeta();
  try { ADM = await api('list'); } catch (er) { toast(er.message); if (/Sesi/.test(er.message)) logout(); return; }
  if (!$('#fJur').options.length) $('#fJur').innerHTML = '<option value="">Semua jurusan</option>' + m.jurusan.map(j => `<option>${j.k}</option>`).join('');
  renderAdm();
}
const SHORT = { foto: 'Foto', skn: 'SK Nilai', kk: 'KK', akta: 'Akta', bantuan: 'KIP/PKH', prestasi: 'Prestasi', tka: 'TKA' };
function renderAdm() {
  const q = $('#cari').value.toLowerCase(), fj = $('#fJur').value;
  const lab = META.files;
  $('#tbl tbody').innerHTML = ADM.filter(p => (!fj || p.jurusan === fj) && (p.nama + p.no + p.nik + p.nisn).toLowerCase().includes(q)).map(p => `<tr>
    <td>${esc(p.no)}</td><td>${esc(p.nama)}<br><small class="muted">NIK ${esc(p.nik)}</small></td><td>${esc(p.jurusan)}</td><td>${p.rata.toFixed(2)}${p.tka ? `<br><small class="muted">TKA ${esc(p.tka)}</small>` : ''}</td>
    <td>${p.rank ? p.rank + (p.masuk ? ' <span class="tag ok">kuota</span>' : ' <span class="tag no">luar kuota</span>') : '-'}</td>
    <td><span class="tag ${p.status === 'Terverifikasi' ? 'ok' : p.status === 'Ditolak' ? 'no' : ''}">${esc(p.status)}</span></td>
    <td>${lab.map(([k, l, , opt]) => p['f_' + k] ? `<a href="${esc(p['f_' + k])}" target="_blank" rel="noopener">${esc(SHORT[k] || l)}</a>` : opt ? '' : `<s>${esc(SHORT[k] || l)}</s>`).join(' ')}</td>
    <td data-no="${esc(p.no)}"><button class="btn sm grn" data-a="ok">Verifikasi</button> <button class="btn sm ghost" data-a="no">Tolak</button>
      <button class="btn sm" data-a="pdf">Cetak PDF</button> <button class="btn sm red" data-a="del">Hapus</button></td></tr>`).join('') || '<tr><td colspan="8">Belum ada data.</td></tr>';
}
$('#cari').oninput = $('#fJur').onchange = () => renderAdm();
$('#tbl').onclick = async e => {
  const a = e.target.dataset.a, no = e.target.closest('td') && e.target.closest('td').dataset.no;
  if (!a || !no) return;
  const p = ADM.find(x => x.no === no);
  try {
    if (a === 'pdf') {
      const w = window.open('', '_blank'); // dibuka sekarang agar tidak diblokir pop-up, diisi PDF setelah siap
      if (w) w.document.write('<title>Menyiapkan PDF</title><p style="font-family:sans-serif">Menyiapkan PDF...</p>');
      e.target.disabled = true; let foto = null; try { foto = await api('foto', { no }); } catch (_) {}
      try { await cetakPDF(p, foto, w); } catch (er) { if (w) w.close(); toast(er.message); }
      e.target.disabled = false; return;
    }
    if (a === 'del') { if (!confirm(`Hapus ${p.nama} (${no}) beserta berkasnya? Tindakan ini tidak bisa dibatalkan.`)) return; await api('hapus', { no }); toast('Data dihapus'); }
    else { await api('verif', { no, status: a === 'ok' ? 'Terverifikasi' : 'Ditolak' }); toast('Status diperbarui'); }
    await loadAdm();
  } catch (er) { toast(er.message); e.target.disabled = false; }
};


initAdmin().catch(e => toast(e.message));
