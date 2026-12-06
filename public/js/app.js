const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const b64 = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(f); });
const MAX = 2 * 1024 * 1024;
const API = '/api/rpc'; // diteruskan oleh functions/api/[[path]].js ke Google Apps Script

// Urutan dan nama jurusan mengikuti website resmi sekolah. Halaman tetap tampil walau server belum tersambung.
// Kuota yang dipakai untuk peringkat tetap dari Code.gs (konstanta JUR); ubah di kedua tempat jika kuota berubah.
const JUR_INFO = [
  { k: 'AKL', s: 'Akuntansi', n: 'Akuntansi dan Keuangan Lembaga', q: 72, d: 'Belajar mencatat, mengolah, dan melaporkan keuangan lembaga, dari administrasi transaksi sampai penyusunan laporan keuangan.' },
  { k: 'MPLB', s: 'Manajemen Perkantoran', n: 'Manajemen Perkantoran dan Layanan Bisnis', q: 72, d: 'Belajar mengelola administrasi perkantoran, kearsipan, komunikasi bisnis, dan pelayanan pelanggan.' },
  { k: 'DPB', s: 'Busana', n: 'Desain Produksi Busana', q: 108, d: 'Belajar merancang pola, menjahit, dan memproduksi busana, dari sketsa desain sampai produk jadi.' },
  { k: 'KUL', s: 'Kuliner', n: 'Kuliner', q: 72, d: 'Belajar mengolah makanan dan minuman, termasuk pastry, kebersihan dapur, dan penyajian.' },
  { k: 'TO', s: 'Teknik Otomotif', n: 'Teknik Otomotif', q: 108, d: 'Belajar merawat, memeriksa, dan memperbaiki kendaraan, termasuk sepeda motor.' },
  { k: 'DKV', s: 'Desain Komunikasi Visual (DKV)', n: 'Desain Komunikasi Visual', q: 72, d: 'Belajar menyampaikan pesan lewat visual: desain grafis, ilustrasi, fotografi, dan konten digital.' },
];
const FILES_FB = [['foto', 'Pas Foto 3x4', 1], ['skn', 'Surat Keterangan Nilai Rapor'], ['kk', 'Kartu Keluarga'], ['akta', 'Akta Kelahiran']];
const MAPEL_FB = ['Pendidikan Agama dan Budi Pekerti', 'PPKn / Pendidikan Pancasila', 'Bahasa Indonesia', 'Matematika', 'Ilmu Pengetahuan Alam',
  'Ilmu Pengetahuan Sosial', 'Bahasa Inggris', 'Pendidikan Jasmani, Olahraga, dan Kesehatan', 'Seni Budaya'];
const emptyKlas = () => JUR_INFO.map(j => ({ k: j.k, n: j.n, q: j.q, total: null, batas: null, list: [] }));
let META, KLAS = emptyKlas(), selJur = '', formBuilt = false;

async function api(action, data = {}) {
  let j;
  try {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, ...data }) });
    j = await r.json();
  } catch (_) { throw new Error('Server belum dapat dihubungi. Coba lagi beberapa saat.'); }
  if (!j.ok) { console.warn('API:', j.error); throw new Error(/APPS_SCRIPT_URL/.test(j.error) ? 'Layanan pendaftaran belum aktif. Silakan hubungi sekolah.' : j.error); }
  return j.data;
}
function toast(m) { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = 'none', 4500); }
async function getMeta() { // jika server gagal, formulir tetap tampil memakai data statis
  if (META && !META.offline) return META;
  try { return (META = await api('meta')); } catch (_) { return (META = { offline: 1, jurusan: JUR_INFO, files: FILES_FB, mapel: MAPEL_FB }); }
}
async function getKlas() { // true jika data dari server
  try { KLAS = await api('klasemen'); return true; } catch (_) { KLAS = emptyKlas(); return false; }
}

// ---------- router (galat data ditampilkan di dalam halaman, tidak ada notifikasi saat berpindah menu) ----------
const loaders = { beranda: loadKuota, jurusan: renderJur, klasemen: loadKlas, daftar: renderForm };
function route() {
  let id = (location.hash || '#beranda').slice(1);
  if (!$('#' + id) || !$('#' + id).classList.contains('page')) id = 'beranda';
  $$('.page').forEach(p => p.classList.toggle('on', p.id === id));
  $$('#nav a').forEach(a => a.classList.toggle('on', a.hash === '#' + id));
  scrollTo(0, 0);
  if (loaders[id]) loaders[id]().catch(e => console.warn(e.message));
}

// ---------- beranda / jurusan / klasemen ----------
async function loadKuota() {
  await getKlas();
  $('#ringkas').textContent = `${KLAS.length} program keahlian dengan total kuota ${KLAS.reduce((a, j) => a + j.q, 0)} siswa.`;
  $('#kuota').innerHTML = KLAS.map(j => `<div class="card"><b>${esc(j.n)}</b>` + (j.total === null ? `Kuota ${j.q} siswa`
    : `<div class="bar"><i style="width:${Math.min(100, j.total / j.q * 100)}%"></i></div>${j.total} pendaftar dari kuota ${j.q}`) + '</div>').join('');
}
async function renderJur() {
  const draw = () => $('#jurList').innerHTML = JUR_INFO.map((j, i) => {
    const q = (KLAS.find(x => x.k === j.k) || j).q;
    return `<div class="card"><span class="tag">${i + 1}. ${j.k}</span><h3>${esc(j.s)}</h3><small class="muted">${esc(j.n)}</small><p>${esc(j.d)}</p>
      <p><b>Kuota ${q / 36} kelas (${q} siswa)</b></p><button class="btn sm ghost" data-k="${j.k}">Lihat klasemen</button></div>`;
  }).join('');
  draw(); if (await getKlas()) draw();
}
$('#jurList').onclick = e => { if (e.target.dataset.k) { selJur = e.target.dataset.k; location.hash = '#klasemen'; } };

async function loadKlas() {
  const sel = $('#klasJur');
  if (!sel.options.length) sel.innerHTML = JUR_INFO.map(j => `<option value="${j.k}">${esc(j.n)} (${j.k})</option>`).join('');
  showKlas(selJur || sel.value); // tabel langsung tampil, lalu diisi data server
  const ok = await getKlas();
  $('#klasNote').innerHTML = ok ? '' : '<div class="note err">Data klasemen belum dapat dimuat dari server, jadi tabel masih kosong.</div>';
  showKlas(selJur || sel.value);
}
function showKlas(k) {
  $('#klasJur').value = k; selJur = k;
  const j = KLAS.find(x => x.k === k) || KLAS[0];
  $('#klasBox').innerHTML = `<h3>${esc(j.n)}</h3><p class="muted">Kuota ${j.q} siswa.${j.total === null ? '' : ' Terdaftar ' + j.total + '.'}${j.batas !== null ? ' Nilai batas masuk saat ini ' + j.batas.toFixed(2) + '.' : ''}</p>
    <div class="scroll"><table><thead><tr><th>#</th><th>No. Daftar</th><th>Nama</th><th>Asal sekolah</th><th>Nilai</th></tr></thead><tbody>${j.list.length ? j.list.map(p =>
      `<tr><td class="rank">${p.rank}</td><td>${esc(p.no)}</td><td>${esc(p.nama)}</td><td>${esc(p.smp)}</td><td>${p.rata.toFixed(2)}</td></tr>`).join('')
      : '<tr><td colspan="5" class="muted">Belum ada pendaftar di jurusan ini.</td></tr>'}</tbody></table></div>`;
}
$('#klasJur').onchange = e => showKlas(e.target.value);

// ---------- formulir pendaftaran ----------
const OPT = {
  jk: ['LAKI - LAKI', 'PEREMPUAN'], gol_darah: ['Tidak Tahu', 'A', 'B', 'AB', 'O'],
  agama: ['ISLAM', 'KRISTEN', 'KATOLIK', 'HINDU', 'BUDDHA', 'KONGHUCU'],
  rekomendasi: ['Informasi dari siswa/i SMK Widya Praja Ungaran', 'Brosur / spanduk', 'Media sosial', 'Website sekolah', 'Guru SMP / BK', 'Lainnya'],
};
// [nama, label, tipe, opsional]
const SEC = [
  ['Data calon peserta', [['nama', 'Nama lengkap'], ['tempat_lahir', 'Tempat lahir'], ['tgl_lahir', 'Tanggal lahir', 'date'], ['jk', 'Jenis kelamin', 'sel'],
    ['gol_darah', 'Golongan darah', 'sel'], ['smp', 'Asal sekolah (SMP/MTs)'], ['nisn', 'NISN (10 digit)', 'nisn', 1], ['agama', 'Agama', 'sel'],
    ['nkk', 'Nomor Kartu Keluarga (16 digit)', 'n16'], ['nik', 'NIK (16 digit)', 'n16'], ['alamat', 'Alamat calon peserta', 'ta']]],
  ['Data orang tua', [['ayah', 'Nama ayah'], ['pek_ayah', 'Pekerjaan ayah'], ['ibu', 'Nama ibu'], ['pek_ibu', 'Pekerjaan ibu'], ['alamat_ortu', 'Alamat orang tua', 'ta']]],
  ['Program keahlian dan kontak', [['jurusan', 'Minat program keahlian', 'sel'], ['hp_siswa', 'No. HP siswa', 'tel'], ['hp_ortu', 'No. HP orang tua', 'tel'],
    ['hp_lain', 'No. HP lainnya', 'tel', 1], ['rekomendasi', 'Rekomendasi dari', 'sel'], ['info_siswa', 'Nama siswa/i SMK WP pemberi informasi', 'text', 1]]],
];
function fieldHTML([n, l, t = 'text', opt], m) {
  const r = opt ? '' : ' required';
  let c;
  if (t === 'sel') c = `<select name="${n}"${r}><option value="">Pilih...</option>${(n === 'jurusan' ? m.jurusan.map(j => [j.k, j.n]) : OPT[n].map(o => [o, o])).map(([v, x]) => `<option value="${esc(v)}">${esc(x)}</option>`).join('')}</select>`;
  else if (t === 'ta') c = `<textarea name="${n}"${r}></textarea>`;
  else if (t === 'n16') c = `<input name="${n}" inputmode="numeric" pattern="\\d{16}" maxlength="16" title="16 digit angka"${r}>`;
  else if (t === 'nisn') c = `<input name="${n}" inputmode="numeric" pattern="\\d{10}" maxlength="10" title="10 digit angka">`;
  else if (t === 'tel') c = `<input name="${n}" type="tel" inputmode="numeric" pattern="[0-9+]{8,15}"${r}>`;
  else if (t === 'nil') c = `<input name="${n}" type="number" step="0.01" min="0" max="100"${r}>`;
  else c = `<input name="${n}" type="${t}"${r}>`;
  return `<label>${l}${opt ? ' (opsional)' : ''}${c}</label>`;
}
const fmt2 = v => v.toFixed(2).replace('.', ',');
function nilaiHTML(m) { // tabel nilai seperti Surat Keterangan Nilai Rapor: mapel x semester I-V
  const mp = m.mapel || MAPEL_FB, smt = ['I', 'II', 'III', 'IV', 'V'];
  return `<fieldset><legend>Nilai rapor semester 1 sampai 5 (0 sampai 100)</legend>
    <p class="muted">Isi sesuai Surat Keterangan Nilai Rapor dari sekolah asal. Rata-rata dihitung otomatis.</p>
    <div class="scroll"><table class="nilai"><thead><tr><th>No</th><th>Mata pelajaran</th>${smt.map(x => `<th>SMT ${x}</th>`).join('')}<th>Rata-rata</th></tr></thead><tbody>${mp.map((x, r) =>
      `<tr><td>${r + 1}</td><td>${esc(x)}</td>${smt.map((_, c) => `<td><input name="n_${r}_${c}" type="number" step="0.01" min="0" max="100" inputmode="decimal" aria-label="${esc(x)} semester ${c + 1}" required></td>`).join('')}<td id="ra_${r}">-</td></tr>`).join('')}
      <tr><td></td><td><b>RATA-RATA</b></td><td colspan="5"></td><td><b id="ra_all">-</b></td></tr></tbody></table></div></fieldset>`;
}
function hitungNilai() {
  const f = $('#frm'), mp = (META && META.mapel) || MAPEL_FB, all = [];
  mp.forEach((_, r) => {
    const v = [0, 1, 2, 3, 4].map(c => parseFloat(f.elements[`n_${r}_${c}`].value)), ok = v.every(x => !isNaN(x));
    if (ok) all.push(...v);
    $('#ra_' + r).textContent = ok ? fmt2(v.reduce((a, b) => a + b, 0) / 5) : '-';
  });
  $('#ra_all').textContent = all.length === mp.length * 5 ? fmt2(all.reduce((a, b) => a + b, 0) / all.length) : '-';
}
$('#frm').addEventListener('input', e => { if (/^n_/.test(e.target.name || '')) hitungNilai(); });
async function renderForm() {
  if (formBuilt) return;
  const m = await getMeta();
  $('#frm').innerHTML = SEC.map(([t, fs]) => `<fieldset><legend>${t}</legend><div class="fg">${fs.map(f => fieldHTML(f, m)).join('')}</div></fieldset>`).join('') + nilaiHTML(m) +
    `<fieldset><legend>Unggah berkas (maks. 2 MB per file)</legend><div class="fg">${m.files.map(([k, l, img]) =>
      `<label>${l}<input type="file" name="file_${k}" accept="${img ? 'image/jpeg,image/png' : 'image/jpeg,image/png,application/pdf'}" required></label>`).join('')}</div></fieldset>` +
    `<button class="btn" id="btnKirim">Kirim pendaftaran</button> <span id="prog" class="muted"></span>`;
  formBuilt = true;
}
$('#frm').onsubmit = async e => {
  e.preventDefault();
  const f = e.target, m = await getMeta();
  if (!f.reportValidity()) return;
  const files = m.files.map(([k, l]) => ({ k, l, file: f.elements['file_' + k].files[0] }));
  const big = files.find(x => x.file.size > MAX);
  if (big) return toast(big.l + ' melebihi 2 MB. Perkecil dulu ukurannya.');
  const form = {}; SEC.forEach(([, fs]) => fs.forEach(([n]) => form[n] = f.elements[n].value.trim()));
  form.nilai = (m.mapel || MAPEL_FB).map((_, r) => [0, 1, 2, 3, 4].map(c => parseFloat(f.elements[`n_${r}_${c}`].value)));
  const btn = $('#btnKirim'), prog = $('#prog'), box = $('#hasil'); btn.disabled = true; box.hidden = true;
  try {
    prog.textContent = 'Menyimpan data...';
    const { no } = await api('daftar', { form });
    setMine(no); // ID tampil permanen di header sampai data dihapus
    const gagal = [];
    for (const [i, x] of files.entries()) {
      prog.textContent = `Mengunggah ${x.l} (${i + 1}/${files.length})...`;
      const body = { no, tgl_lahir: form.tgl_lahir, key: x.k, mime: x.file.type, b64: await b64(x.file) };
      try { await api('upload', body); } catch (_) { try { await api('upload', body); } catch (er) { gagal.push(x.l + ': ' + er.message); } }
    }
    box.className = 'note' + (gagal.length ? ' err' : ''); box.hidden = false;
    box.innerHTML = `<b>Nomor pendaftaran Anda: ${esc(no)}</b><br>Simpan nomor ini. Gunakan bersama tanggal lahir di menu Cek Status.` +
      (gagal.length ? `<br><br>Berkas berikut belum terunggah, mohon hubungi sekolah:<br>${gagal.map(esc).join('<br>')}` : '');
    f.reset(); hitungNilai(); box.scrollIntoView({ behavior: 'smooth' });
  } catch (er) { toast(er.message); }
  prog.textContent = ''; btn.disabled = false;
};

// ---------- cek status ----------
$('#frmStatus').onsubmit = async e => {
  e.preventDefault();
  const f = e.target, b = $('#statusBox'); b.innerHTML = '<p>Memeriksa...</p>';
  try {
    const s = await api('status', { no: f.q.value, tgl_lahir: f.tgl.value });
    b.innerHTML = `<div class="note"><b>${esc(s.nama)}</b> (${esc(s.no)})<br>Jurusan: ${esc(s.jurusan)}<br>Nilai rata-rata: ${s.rata.toFixed(2)}<br>Terdaftar: ${esc(s.waktu)}<br>
      Verifikasi: <span class="tag ${s.status === 'Terverifikasi' ? 'ok' : s.status === 'Ditolak' ? 'no' : ''}">${esc(s.status)}</span><br>
      ${s.rank ? `Peringkat sementara: ${s.rank} dari kuota ${s.kuota} (<b>${s.masuk ? 'masuk kuota' : 'di luar kuota'}</b>)<br>` : ''}
      Berkas: ${s.berkas.map(x => `${esc(x.label)} ${x.ada ? '&#10003;' : '(belum ada)'}`).join(', ')}
      <p><button class="btn sm red" id="btnHapusSaya" data-no="${esc(s.no)}" data-tgl="${esc(f.tgl.value)}">Hapus pendaftaran saya</button></p></div>`;
  } catch (er) { b.innerHTML = `<div class="note err">${esc(er.message)}</div>`; }
};

$('#statusBox').onclick = async e => {
  if (e.target.id !== 'btnHapusSaya') return;
  const { no, tgl } = e.target.dataset;
  if (!confirm(`Hapus pendaftaran ${no}? Data di sistem dan semua berkas yang diunggah akan dihapus dan tidak bisa dikembalikan.`)) return;
  e.target.disabled = true;
  try {
    await api('hapus_saya', { no, tgl_lahir: tgl });
    if (myId() === no) setMine('');
    $('#statusBox').innerHTML = `<div class="note">Pendaftaran ${esc(no)} dan seluruh berkasnya sudah dihapus.</div>`;
  } catch (er) { toast(er.message); e.target.disabled = false; }
};

// ---------- ID pendaftar permanen (disimpan di browser perangkat ini) ----------
const myId = () => { try { return localStorage.getItem('spmb_id') || ''; } catch (_) { return ''; } };
function setMine(v) { try { v ? localStorage.setItem('spmb_id', v) : localStorage.removeItem('spmb_id'); } catch (_) {} showMine(); }
function showMine() {
  const id = myId(), m = $('#mine');
  m.hidden = !id;
  if (id) m.innerHTML = `ID pendaftaran Anda: <b>${esc(id)}</b> <button class="btn sm ghost" id="btnMine" style="color:#fff">Kelola atau hapus</button>`;
}
$('#mine').onclick = e => {
  if (e.target.id !== 'btnMine') return;
  location.hash = '#status'; $('#frmStatus').elements.q.value = myId(); $('#frmStatus').elements.tgl.focus();
};
async function checkMine() { // ID hilang otomatis jika datanya sudah dihapus (oleh admin atau pendaftar)
  if (!myId()) return;
  try { if (!(await api('ada', { no: myId() })).ada) setMine(''); } catch (_) {}
}

addEventListener('hashchange', route);
showMine(); checkMine();
route();
