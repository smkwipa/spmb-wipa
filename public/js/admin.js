// Panel admin SPMB: login, verifikasi, hapus, cetak PDF, dan unduh Excel. Tampilan: dashboard kaca hijau-teal (lihat css/admin.css).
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


const JUR_SHORT = { AKL: 'Akuntansi', MPLB: 'Manajemen Perkantoran', DPB: 'Busana', KUL: 'Kuliner', TO: 'Teknik Otomotif', DKV: 'Desain Komunikasi Visual' };
const JUR_NAV = { DKV: 'DKV' }; // label pendek di sidebar
const IC = { // ikon garis bergaya Lucide
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  ok: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  no: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
  cap: '<path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  up: '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
};
const svg = (n, s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
document.querySelectorAll('[data-ic]').forEach(el => el.innerHTML = svg(el.dataset.ic, +el.dataset.s || 18));

// ---------- sesi ----------
let FIL = 'semua'; // semua | s:<status> | j:<kode jurusan>
async function initAdmin() {
  $('#login').hidden = !!TOKEN; $('#app').hidden = !TOKEN;
  if (TOKEN) await loadAdm();
}
function logout() { TOKEN = ''; sessionStorage.removeItem('tk'); ADM = []; closeMenu(); initAdmin(); }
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
  renderAll();
}

// ---------- tampilan dashboard ----------
const cocok = (p, f) => f === 'semua' || (f[0] === 's' ? p.status === f.slice(2) : p.jurusan === f.slice(2));
const judul = f => f === 'semua' ? 'Semua peserta' : f[0] === 's' ? ({ Menunggu: 'Menunggu verifikasi', Terverifikasi: 'Terverifikasi', Ditolak: 'Ditolak' }[f.slice(2)]) : `${JUR_SHORT[f.slice(2)] || f.slice(2)} (${f.slice(2)})`;
const isi = k => ADM.filter(p => p.jurusan === k && p.status !== 'Ditolak').length; // sama dengan hitungan klasemen
function renderAll() { renderNav(); renderStats(); renderQuota(); renderAdm(); fillUnduh(); }
function renderNav() {
  const n = f => ADM.filter(p => cocok(p, f)).length;
  const it = (f, ic, label) => `<button class="nv${FIL === f ? ' on' : ''}" data-f="${f}">${svg(ic)}<span>${esc(label)}</span><em>${n(f)}</em></button>`;
  $('#navList').innerHTML = '<div class="grp">Pendaftar</div>' + it('semua', 'users', 'Semua peserta') + it('s:Menunggu', 'clock', 'Menunggu') + it('s:Terverifikasi', 'ok', 'Terverifikasi') + it('s:Ditolak', 'no', 'Ditolak')
    + '<div class="grp">Jurusan</div>' + META.jurusan.map(j => it('j:' + j.k, 'cap', JUR_NAV[j.k] || JUR_SHORT[j.k] || j.n)).join('')
    + `<div class="grp">Lainnya</div><a class="nv" href="index.html">${svg('globe')}<span>Lihat website</span></a><button class="nv" data-keluar="1">${svg('out')}<span>Keluar</span></button>`;
}
function renderStats() {
  const c = s => ADM.filter(p => p.status === s).length, d = new Date(), z = x => String(x).padStart(2, '0');
  const baru = ADM.filter(p => String(p.waktu).startsWith(`${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()}`)).length;
  const K = (ic, w, t, v, sub) => `<div class="card"><span class="ci ${w}">${svg(ic, 18)}</span><div class="t">${t}</div><div class="v">${v}</div><div class="d">${sub}</div></div>`;
  $('#stats').innerHTML = K('users', 'em', 'Total pendaftar', ADM.length, `${svg('up', 14)} +${baru} hari ini`)
    + K('clock', 'am', 'Menunggu verifikasi', c('Menunggu'), 'perlu diperiksa')
    + K('ok', 'te', 'Terverifikasi', c('Terverifikasi'), `${ADM.length ? Math.round(c('Terverifikasi') / ADM.length * 100) : 0}% dari total`)
    + K('no', 'ro', 'Ditolak', c('Ditolak'), 'tidak dihitung di klasemen');
}
function renderQuota() {
  const tq = META.jurusan.reduce((a, j) => a + j.q, 0), ti = META.jurusan.reduce((a, j) => a + isi(j.k), 0);
  $('#qTxt').textContent = `${ti} dari ${tq} kursi`; $('#qBar').style.width = Math.min(100, ti / tq * 100) + '%';
  $('#quota').innerHTML = META.jurusan.map(j => `<div class="qj"><div><b>${esc(JUR_SHORT[j.k] || j.n)}</b><span>${isi(j.k)} / ${j.q}</span></div><div class="bar"><i style="width:${Math.min(100, isi(j.k) / j.q * 100)}%"></i></div></div>`).join('');
}
function renderAdm() {
  const q = $('#cari').value.toLowerCase(), lab = META.files;
  const data = ADM.filter(p => cocok(p, FIL) && (p.nama + p.no + p.nik + p.nisn).toLowerCase().includes(q));
  $('#judul').textContent = judul(FIL); $('#cnt').textContent = `${data.length} peserta` + (q ? ' cocok dengan pencarian' : '');
  $('#tglChip').textContent = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  $('#tbl tbody').innerHTML = data.map(p => `<tr>
    <td>${esc(p.no)}</td><td><b>${esc(p.nama)}</b><br><small>NIK ${esc(p.nik)}</small></td><td>${esc(p.jurusan)}</td><td>${p.rata.toFixed(2)}${p.tka ? `<br><small>TKA ${esc(p.tka)}</small>` : ''}</td>
    <td>${p.rank ? p.rank + (p.masuk ? ' <span class="tag ok">kuota</span>' : ' <span class="tag no">luar kuota</span>') : '-'}</td>
    <td><span class="tag ${p.status === 'Terverifikasi' ? 'ok' : p.status === 'Ditolak' ? 'no' : ''}">${esc(p.status)}</span></td>
    <td>${lab.map(([k, l, , opt]) => p['f_' + k] ? `<a href="${esc(p['f_' + k])}" target="_blank" rel="noopener">${esc(SHORT[k] || l)}</a>` : opt ? '' : `<s>${esc(SHORT[k] || l)}</s>`).join(' ')}</td>
    <td data-no="${esc(p.no)}"><div class="act"><button class="btn sm grn" data-a="ok">Verifikasi</button><button class="btn sm" data-a="no">Tolak</button>
      <button class="btn sm am" data-a="pdf">Cetak PDF</button><button class="btn sm red" data-a="del">Hapus</button></div></td></tr>`).join('') || '<tr><td colspan="8" class="mut">Belum ada data.</td></tr>';
}
// ---------- unduh data peserta (Excel .xlsx): semua peserta atau per jurusan ----------
function fillUnduh() {
  const pilih = $('#optUnduh'), cur = pilih.value, n = k => ADM.filter(p => p.jurusan === k).length;
  pilih.innerHTML = `<option value="">Semua peserta (${ADM.length})</option>` + META.jurusan.map(j => `<option value="${j.k}">Jurusan ${j.k}: ${esc(j.n)} (${n(j.k)})</option>`).join('');
  pilih.value = cur;
}
const SHORT = { foto: 'Foto', skn: 'SK Nilai', kk: 'KK', akta: 'Akta', bantuan: 'KIP/PKH', prestasi: 'Prestasi', tka: 'TKA', ttd: 'TTD' };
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
$('#cari').oninput = () => renderAdm();
$('#navList').onclick = e => {
  if (e.target.closest('[data-keluar]')) return logout();
  const b = e.target.closest('[data-f]'); if (!b) return;
  FIL = b.dataset.f; closeMenu(); renderNav(); renderAdm();
};
$('#btnRefresh').onclick = async () => { const b = $('#btnRefresh'); b.disabled = true; await loadAdm(); b.disabled = false; toast('Data dimuat ulang.'); };
const closeMenu = () => { $('#side').classList.remove('open'); $('#scrim').hidden = true; };
$('#btnMenu').onclick = () => { $('#side').classList.add('open'); $('#scrim').hidden = false; };
$('#scrim').onclick = closeMenu;
addEventListener('keydown', e => { // tekan "/" untuk langsung mencari
  const t = ((document.activeElement || {}).tagName || '');
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(t)) { e.preventDefault(); $('#cari').focus(); }
});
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


const VERSI_WEB = '2026-12-28a'; // samakan dengan ?v= di admin.html
getMeta().then(m => $('#ver').innerHTML = `Situs ${VERSI_WEB} &middot; Server ${m.versi ? esc(m.versi) : '<span class="bad">LAMA, belum diperbarui</span>'}`)
  .catch(() => $('#ver').innerHTML = `Situs ${VERSI_WEB} &middot; Server <span class="bad">tidak terhubung</span>`);
initAdmin().catch(e => toast(e.message));
