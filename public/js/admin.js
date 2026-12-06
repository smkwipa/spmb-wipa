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
function detRow(p) { // rincian nilai untuk dicocokkan dengan Surat Keterangan Nilai Rapor
  let m = []; try { m = JSON.parse(p.nilai); } catch (_) {}
  const mp = META.mapel || [], f = v => v.toFixed(2).replace('.', ',');
  const body = m.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(mp[i] || '')}</td>${r.map(v => `<td>${f(v)}</td>`).join('')}<td><b>${f(r.reduce((a, b) => a + b, 0) / r.length)}</b></td></tr>`).join('');
  return `<tr class="det" hidden><td colspan="8"><div class="scroll"><table><thead><tr><th>No</th><th>Mata pelajaran</th><th>SMT I</th><th>SMT II</th><th>SMT III</th><th>SMT IV</th><th>SMT V</th><th>Rata-rata</th></tr></thead><tbody>${body}<tr><td></td><td><b>RATA-RATA</b></td><td colspan="5"></td><td><b>${f(p.rata)}</b></td></tr></tbody></table></div></td></tr>`;
}
function renderAdm() {
  const q = $('#cari').value.toLowerCase(), fj = $('#fJur').value;
  const lab = META.files;
  $('#tbl tbody').innerHTML = ADM.filter(p => (!fj || p.jurusan === fj) && (p.nama + p.no + p.nik + p.nisn).toLowerCase().includes(q)).map(p => `<tr>
    <td>${esc(p.no)}</td><td>${esc(p.nama)}<br><small class="muted">NIK ${esc(p.nik)}</small></td><td>${esc(p.jurusan)}</td><td>${p.rata.toFixed(2)}</td>
    <td>${p.rank ? p.rank + (p.masuk ? ' <span class="tag ok">kuota</span>' : ' <span class="tag no">luar kuota</span>') : '-'}</td>
    <td><span class="tag ${p.status === 'Terverifikasi' ? 'ok' : p.status === 'Ditolak' ? 'no' : ''}">${esc(p.status)}</span></td>
    <td>${lab.map(([k, l]) => p['f_' + k] ? `<a href="${esc(p['f_' + k])}" target="_blank" rel="noopener">${esc(l.replace('Rapor Semester ', 'R'))}</a>` : `<s>${esc(l.replace('Rapor Semester ', 'R'))}</s>`).join(' ')}</td>
    <td data-no="${esc(p.no)}"><button class="btn sm grn" data-a="ok">Verifikasi</button> <button class="btn sm ghost" data-a="no">Tolak</button>
      <button class="btn sm ghost" data-a="nil">Nilai</button> <button class="btn sm" data-a="pdf">Cetak PDF</button> <button class="btn sm red" data-a="del">Hapus</button></td></tr>${detRow(p)}`).join('') || '<tr><td colspan="8">Belum ada data.</td></tr>';
}
$('#cari').oninput = $('#fJur').onchange = () => renderAdm();
$('#tbl').onclick = async e => {
  const a = e.target.dataset.a, no = e.target.closest('td') && e.target.closest('td').dataset.no;
  if (!a || !no) return;
  if (a === 'nil') { const r = e.target.closest('tr').nextElementSibling; r.hidden = !r.hidden; return; }
  const p = ADM.find(x => x.no === no);
  try {
    if (a === 'pdf') { e.target.disabled = true; let foto = null; try { foto = await api('foto', { no }); } catch (_) {} await cetakPDF(p, foto); e.target.disabled = false; return; }
    if (a === 'del') { if (!confirm(`Hapus ${p.nama} (${no}) beserta berkasnya? Tindakan ini tidak bisa dibatalkan.`)) return; await api('hapus', { no }); toast('Data dihapus'); }
    else { await api('verif', { no, status: a === 'ok' ? 'Terverifikasi' : 'Ditolak' }); toast('Status diperbarui'); }
    await loadAdm();
  } catch (er) { toast(er.message); e.target.disabled = false; }
};


// Cetak formulir pendaftaran per peserta, mengikuti format PDF contoh sekolah.
async function cetakPDF(p, foto) {
  const d = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }), cx = 118;
  const up = s => String(s || '').toUpperCase();
  const jn = ((typeof META !== 'undefined' && META.jurusan || []).find(j => j.k === p.jurusan) || {}).n || p.jurusan;

  // kop surat
  try {
    const bl = await (await fetch('assets/logo.png')).blob();
    const u = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(bl); });
    d.addImage(u, 'PNG', 14, 9, 21, 27.3);
  } catch (_) {}
  d.setFont('times', 'bold'); d.setFontSize(12); d.text('YAYASAN WIYATA WIDYA PRAJA UNGARAN', cx, 14, { align: 'center' });
  d.setFontSize(21); d.text('SMK WIDYA PRAJA UNGARAN', cx, 22.5, { align: 'center' });
  d.setFont('helvetica', 'bold'); d.setFontSize(6.6);
  d.text('Program Keahlian : 1) Manajemen Perkantoran dan Layanan Bisnis; 2) Akuntansi dan Keuangan Lembaga;', cx, 26.8, { align: 'center' });
  d.text('3) Busana; 4) Kuliner; 5) Teknik Otomotif; 6) Desain Komunikasi Visual', cx, 29.8, { align: 'center' });
  d.setFont('helvetica', 'bolditalic'); d.text('Jl. Jend. Gatot Subroto 63, Ungaran 50517, Telp./Fax. : (024) 6923124,', cx, 32.8, { align: 'center' });
  d.setFont('helvetica', 'bold');
  d.text('Website : www.smkwidyapraja.sch.id; E.mail : smk.wpung@yahoo.co.id;', cx, 35.8, { align: 'center' });
  d.text('Facebook : smk widya praja ungaran', cx, 38.8, { align: 'center' });
  d.setLineWidth(1); d.line(12, 42, 198, 42); d.setLineWidth(0.3); d.line(12, 43.8, 198, 43.8);

  // judul
  d.setLineWidth(0.5); d.roundedRect(35, 48, 136, 15, 2.5, 2.5);
  d.setFontSize(10.5); d.text('FORMULIR PENDAFTARAN SISTEM PENERIMAAN MURID BARU', 103, 55, { align: 'center' });
  d.setFontSize(8); d.text('TAHUN PELAJARAN 2026/2027', 103, 59.5, { align: 'center' });

  // isi
  const B = 'band', S = { sub: 1 };
  const rows = [
    [B], ['1', 'Nomor Pendaftaran Online', p.no, { b: 1 }], [B],
    ['2', 'Nama Lengkap', up(p.nama)], ['3', 'Tempat Lahir', up(p.tempat_lahir)],
    ['4', 'Tanggal Lahir', p.tgl_lahir.split('-').reverse().join('/')], ['5', 'Jenis Kelamin', p.jk], ['6', 'Golongan Darah', p.gol_darah],
    ['7', 'Asal Sekolah', ''], ['7.1', 'SMP/MTs', up(p.smp), S], ['7.2', 'NISN', p.nisn, S], ['8', 'Agama', p.agama], [B],
    ['9', 'Nomor Kartu Keluarga (NKK)', p.nkk], ['10', 'Nomor Induk Keluarga (NIK)', p.nik], ['11', 'Alamat Calon Peserta', up(p.alamat)],
    ['12', 'Nama Ayah', p.ayah], ['13', 'Pekerjaan Ayah', up(p.pek_ayah)], ['14', 'Nama Ibu', p.ibu], ['15', 'Pekerjaan Ibu', up(p.pek_ibu)],
    ['16', 'Alamat Orang Tua', p.alamat_ortu], [B],
    ['17', 'Apabila Calon Siswa Ikut Wali', ''], ['17.1', 'Nama Wali', '', S], ['17.2', 'Pekerjaan Wali', '', S],
    ['17.3', 'Hubungan dengan Wali', '', S], ['17.4', 'Alamat Wali', '', S], [B],
    ['18', 'Minat ke Program Keahlian', up(jn)], ['19', 'No. Telepon/HP/ Siswa', p.hp_siswa], ['20', 'No. Telepon/HP/ Orangtua/Wali', p.hp_ortu],
    ['21', 'No. Telepon/HP/ Lainnya', p.hp_lain], ['22', 'Rekomendasi dari', p.rekomendasi], ['23', 'Informasi dari Siswa/i SMK WP', p.info_siswa], [B],
  ];
  let y = 68; d.setFontSize(9);
  rows.forEach(([n, l, v, o = {}]) => {
    if (n === B) { d.setFillColor(217, 217, 217); d.rect(1.5, y - 2.4, 207, 3, 'F'); y += 3; return; }
    d.setFont('helvetica', o.b ? 'bold' : 'normal');
    const lines = d.splitTextToSize(String(v || ''), 100);
    if (o.sub) d.text(n + '  ' + l, 37, y); else { d.text(n + '.', 31, y); d.text(l, 37, y); }
    d.text(':', 98, y); d.text(lines, 102, y);
    y += lines.length * 4.1 + 0.8;
  });

  // tanda tangan + pas foto
  y += 3;
  d.setFont('helvetica', 'normal'); d.text('Ungaran, ' + p.waktu, 124, y + 2); d.text('Calon Peserta Didik,', 124, y + 6.2);
  d.setLineWidth(0.3); d.rect(37, y, 24, 32);
  if (foto) { try { d.addImage(foto, /png/.test(foto.slice(0, 20)) ? 'PNG' : 'JPEG', 37, y, 24, 32); } catch (_) {} }
  d.setFont('helvetica', 'bold'); const nm = up(p.nama), ny = y + 30;
  d.text(nm, 124, ny); d.line(124, ny + 0.8, 124 + d.getTextWidth(nm), ny + 0.8);

  d.save(`CETAK_SPMB_2026_2027_SMK_WP___${p.no}__${up(p.nama).replace(/[^A-Z0-9]+/g, '_')}.pdf`);
}

initAdmin().catch(e => toast(e.message));
