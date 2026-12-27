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
  $('#verNote').hidden = m.files.some(f => f[4]); // tampilkan peringatan jika server belum mengenal tanda tangan digital
  try { ADM = await api('list'); } catch (er) { toast(er.message); if (/Sesi/.test(er.message)) logout(); return; }
  if (!$('#fJur').options.length) $('#fJur').innerHTML = '<option value="">Semua jurusan</option>' + m.jurusan.map(j => `<option>${j.k}</option>`).join('');
  renderAdm(); fillUnduh();
}
const SHORT = { foto: 'Foto', skn: 'SK Nilai', kk: 'KK', akta: 'Akta', bantuan: 'KIP/PKH', prestasi: 'Prestasi', tka: 'TKA', ttd: 'TTD' };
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
// ---------- unduh data peserta (Excel .xlsx): semua peserta atau per jurusan ----------
function fillUnduh() {
  const pilih = $('#optUnduh'), cur = pilih.value, n = k => ADM.filter(p => p.jurusan === k).length;
  pilih.innerHTML = `<option value="">Semua peserta (${ADM.length})</option>` + META.jurusan.map(j => `<option value="${j.k}">Jurusan ${j.k}: ${esc(j.n)} (${n(j.k)})</option>`).join('');
  pilih.value = cur;
}
function unduh() {
  if (!window.XLSX) return toast('Pustaka Excel belum termuat. Periksa koneksi internet lalu muat ulang halaman.');
  const k = $('#optUnduh').value, jo = x => META.jurusan.findIndex(j => j.k === x);
  const data = ADM.filter(p => !k || p.jurusan === k).sort((a, b) => jo(a.jurusan) - jo(b.jurusan) || (a.rank || 1e9) - (b.rank || 1e9) || a.no.localeCompare(b.no));
  if (!data.length) return toast('Belum ada peserta untuk diunduh.');
  const nm = x => (META.jurusan.find(j => j.k === x) || {}).n || x, tgl = s => String(s).split('-').reverse().join('/');
  const kol = [['No. Pendaftaran', p => p.no], ['Waktu Daftar', p => p.waktu], ['Nama Lengkap', p => p.nama], ['Tempat Lahir', p => p.tempat_lahir],
    ['Tanggal Lahir', p => tgl(p.tgl_lahir)], ['Jenis Kelamin', p => p.jk], ['Golongan Darah', p => p.gol_darah], ['Asal Sekolah', p => p.smp], ['NISN', p => p.nisn],
    ['Agama', p => p.agama], ['No. KK', p => p.nkk], ['NIK', p => p.nik], ['Alamat Peserta', p => p.alamat], ['Nama Ayah', p => p.ayah], ['Pekerjaan Ayah', p => p.pek_ayah],
    ['Nama Ibu', p => p.ibu], ['Pekerjaan Ibu', p => p.pek_ibu], ['Alamat Orang Tua', p => p.alamat_ortu], ['Kode Jurusan', p => p.jurusan], ['Jurusan', p => nm(p.jurusan)],
    ['HP Siswa', p => p.hp_siswa], ['HP Orang Tua', p => p.hp_ortu], ['HP Lainnya', p => p.hp_lain], ['Rekomendasi', p => p.rekomendasi], ['Info dari Siswa SMK WP', p => p.info_siswa],
    ['Rata-rata Nilai Rapor', p => p.rata], ['Nilai TKA', p => p.tka ? parseFloat(p.tka) : ''], ['Peringkat', p => p.rank || ''],
    ['Kuota', p => p.rank ? (p.masuk ? 'Masuk kuota' : 'Luar kuota') : ''], ['Status', p => p.status]]
    .concat(META.files.map(([key, l]) => ['Berkas: ' + l, p => p['f_' + key] || '']));
  const aoa = [['No'].concat(kol.map(c => c[0]))].concat(data.map((p, i) => [i + 1].concat(kol.map(c => c[1](p)))));
  const ws = XLSX.utils.aoa_to_sheet(aoa); // teks tetap teks: NIK/KK/HP tidak berubah jadi angka ilmiah
  ws['!cols'] = aoa[0].map((h, i) => ({ wch: Math.min(45, Math.max(String(h).length, ...aoa.slice(1, 60).map(r => String(r[i] ?? '').length)) + 2) }));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, k || 'Semua peserta');
  XLSX.writeFile(wb, `SPMB_Peserta_${k || 'Semua'}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  toast(`${data.length} peserta diunduh.`);
}
$('#btnUnduh').onclick = unduh;
$('#cari').oninput = $('#fJur').onchange = () => renderAdm();
$('#tbl').onclick = async e => {
  const a = e.target.dataset.a, no = e.target.closest('td') && e.target.closest('td').dataset.no;
  if (!a || !no) return;
  const p = ADM.find(x => x.no === no);
  try {
    if (a === 'pdf') {
      const w = window.open('', '_blank'); // dibuka sekarang agar tidak diblokir pop-up, diisi PDF setelah siap
      if (w) w.document.write('<title>Menyiapkan PDF</title><p style="font-family:sans-serif">Menyiapkan PDF...</p>');
      e.target.disabled = true; let g = {};
      try { g = await api('gambar', { no }); } catch (_) { try { g = { foto: await api('foto', { no }) }; } catch (_) {} } // pas foto + tanda tangan
      try { await cetakPDF(p, g.foto, w, g.ttd); } catch (er) { if (w) w.close(); toast(er.message); }
      e.target.disabled = false; return;
    }
    if (a === 'del') { if (!confirm(`Hapus ${p.nama} (${no}) beserta berkasnya? Tindakan ini tidak bisa dibatalkan.`)) return; await api('hapus', { no }); toast('Data dihapus'); }
    else { await api('verif', { no, status: a === 'ok' ? 'Terverifikasi' : 'Ditolak' }); toast('Status diperbarui'); }
    await loadAdm();
  } catch (er) { toast(er.message); e.target.disabled = false; }
};


initAdmin().catch(e => toast(e.message));
