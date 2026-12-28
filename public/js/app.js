const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const b64 = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(f); });
const MAX = 2 * 1024 * 1024;
const VERSI_WEB = '2026-12-28a'; // samakan dengan ?v= di index.html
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
const FILES_FB = [['foto', 'Pas Foto 3x4', 1], ['skn', 'Surat Keterangan Nilai Rapor'], ['kk', 'Kartu Keluarga'], ['akta', 'Akta Kelahiran'],
  ['bantuan', 'Kartu Penerima Bantuan (KIP/PKH/KKS)', 0, 1], ['prestasi', 'Sertifikat Prestasi', 0, 1], ['tka', 'Hasil TKA', 0, 1],
  ['ttd', 'Tanda Tangan Digital', 0, 0, 1]];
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
  try { return (META = await api('meta')); } catch (_) { return (META = { offline: 1, jurusan: JUR_INFO, files: FILES_FB }); }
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
const LABEL_RATA = 'Rata-rata nilai rapor semester 1 sampai 5'; // ubah di sini jika ingin istilah lain
const rataHTML = () => `<fieldset><legend>Nilai rapor dan TKA</legend><div class="fg"><label>${LABEL_RATA}
  <input name="rata" inputmode="decimal" pattern="\\d{1,3}([.,]\\d{1,2})?" placeholder="contoh: 91,62" title="Angka 0 sampai 100, contoh 91,62" required>
  <small class="muted">Isi dengan angka pada baris RATA-RATA paling bawah di Surat Keterangan Nilai Rapor dari sekolah asal.</small></label>
  <label>Nilai TKA (opsional)<input name="tka" inputmode="decimal" pattern="\\d{1,3}([.,]\\d{1,2})?" placeholder="kosongkan jika belum ada" title="Angka 0 sampai 100">
  <small class="muted">Hasil Tes Kemampuan Akademik. Isi jika sudah punya, dan unggah hasilnya di bawah.</small></label></div></fieldset>`;
// ---------- tanda tangan digital (digambar di kotak, dikirim sebagai PNG saat mendaftar) ----------
const sigHTML = () => `<fieldset><legend>Tanda tangan digital</legend>
  <p class="muted">Tanda tangani di kotak ini dengan jari atau mouse. Tanda tangan dicetak pada formulir pendaftaran.</p>
  <canvas id="sig" width="900" height="300" aria-label="Kotak tanda tangan"></canvas>
  <p><button type="button" class="btn sm ghost" id="sigClear">Hapus tanda tangan</button></p></fieldset>`;
let sigLen = 0;
const sigAda = () => sigLen > 80; // harus ada goresan, bukan sekadar ketukan
function sigClear() { const c = $('#sig'); if (c) c.getContext('2d').clearRect(0, 0, c.width, c.height); sigLen = 0; }
function sigSetup() {
  const c = $('#sig'), g = c.getContext('2d');
  g.lineWidth = 5; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#000';
  let on = false, last;
  const pos = e => { const r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) * c.width / r.width, y: (e.clientY - r.top) * c.height / r.height }; };
  c.onpointerdown = e => { on = true; last = pos(e); c.setPointerCapture(e.pointerId); e.preventDefault(); };
  c.onpointermove = e => { if (!on) return; const p = pos(e); g.beginPath(); g.moveTo(last.x, last.y); g.lineTo(p.x, p.y); g.stroke(); sigLen += Math.hypot(p.x - last.x, p.y - last.y); last = p; };
  c.onpointerup = c.onpointercancel = () => { on = false; };
  $('#sigClear').onclick = sigClear;
}
const sigB64 = () => $('#sig').toDataURL('image/png').split(',')[1];

// ---------- berkas: hanya PDF atau JPG; foto besar (mis. dari kamera HP) diperkecil otomatis agar muat 2 MB ----------
const TIPE_FOTO = ['image/jpeg'], TIPE_UMUM = ['image/jpeg', 'application/pdf'];
function kompres(file) { // maks. 1800 px, kualitas diturunkan bertahap sampai di bawah batas
  return new Promise((ok, gagal) => {
    const url = URL.createObjectURL(file), img = new Image(), err = () => gagal(new Error('Foto tidak dapat diproses. Coba foto ulang.'));
    img.onerror = () => { URL.revokeObjectURL(url); err(); };
    img.onload = () => {
      URL.revokeObjectURL(url);
      const s = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const coba = q => c.toBlob(b => !b ? err() : (b.size <= MAX * 0.95 || q <= 0.4) ? ok(b) : coba(q - 0.15), 'image/jpeg', q);
      coba(0.85);
    };
    img.src = url;
  });
}
async function renderForm() {
  if (formBuilt) return;
  const m = await getMeta();
  $('#frm').innerHTML = SEC.map(([t, fs]) => `<fieldset><legend>${t}</legend><div class="fg">${fs.map(f => fieldHTML(f, m)).join('')}</div></fieldset>`).join('') + rataHTML() +
    `<fieldset><legend>Unggah berkas (PDF atau JPG, maks. 2 MB per file)</legend>
    <p class="muted">Tidak punya file? Foto dokumennya dengan kamera HP (JPG). Foto yang besar diperkecil otomatis. Pas foto harus JPG.</p><div class="fg">${m.files.filter(f => !f[4]).map(([k, l, img, opt]) =>
      `<label>${l}${opt ? ' (opsional)' : ''}<input type="file" name="file_${k}" accept="${img ? 'image/jpeg,.jpg,.jpeg' : 'image/jpeg,application/pdf,.jpg,.jpeg,.pdf'}"${opt ? '' : ' required'}></label>`).join('')}</div></fieldset>` +
    sigHTML() +
    `<button class="btn" id="btnKirim">Kirim pendaftaran</button> <span id="prog" class="muted"></span>`;
  formBuilt = true; sigSetup();
}
$('#frm').onsubmit = async e => {
  e.preventDefault();
  const f = e.target, m = await getMeta();
  if (!f.reportValidity()) return;
  if (!m.offline && !m.files.some(x => x[4])) return toast('Server pendaftaran belum diperbarui sehingga tanda tangan tidak bisa disimpan. Mohon hubungi admin sekolah.');
  const files = m.files.filter(f => !f[4]).map(([k, l]) => ({ k, l, file: f.elements['file_' + k].files[0] })).filter(x => x.file); // berkas opsional boleh kosong
  const salah = files.find(x => !(x.k === 'foto' ? TIPE_FOTO : TIPE_UMUM).includes(x.file.type));
  if (salah) return toast(salah.l + ': format harus ' + (salah.k === 'foto' ? 'JPG' : 'PDF atau JPG') + '.');
  if (!sigAda()) return toast('Tanda tangan digital belum diisi. Tanda tangani di kotak yang tersedia.');
  const form = {}; SEC.forEach(([, fs]) => fs.forEach(([n]) => form[n] = f.elements[n].value.trim()));
  form.rata = f.elements.rata.value.trim().replace(',', '.');
  if (!(parseFloat(form.rata) >= 0 && parseFloat(form.rata) <= 100)) return toast('Rata-rata nilai rapor harus berupa angka 0 sampai 100.');
  form.tka = f.elements.tka.value.trim().replace(',', '.');
  if (form.tka && !(parseFloat(form.tka) >= 0 && parseFloat(form.tka) <= 100)) return toast('Nilai TKA harus berupa angka 0 sampai 100, atau kosongkan.');
  const btn = $('#btnKirim'), prog = $('#prog'), box = $('#hasil'); btn.disabled = true; box.hidden = true;
  try {
    for (const x of files) if (x.file.type === 'image/jpeg' && x.file.size > MAX * 0.7) { prog.textContent = 'Memperkecil foto ' + x.l + '...'; x.file = await kompres(x.file); }
    const big = files.find(x => x.file.size > MAX);
    if (big) throw new Error(big.l + ' melebihi 2 MB. ' + (big.file.type === 'application/pdf' ? 'Perkecil PDF-nya, atau foto dokumennya sebagai JPG.' : 'Coba foto ulang dengan jarak lebih dekat.'));
    prog.textContent = 'Menyimpan data...';
    const { no, waktu, ttd } = await api('daftar', { form, ttd: sigB64() });
    setMine(no, waktu); // ID tampil permanen di header sampai data dihapus
    const gagal = [];
    for (const [i, x] of files.entries()) {
      prog.textContent = `Mengunggah ${x.l} (${i + 1}/${files.length})...`;
      const body = { no, tgl_lahir: form.tgl_lahir, key: x.k, mime: x.file.type, b64: await b64(x.file) };
      try { await api('upload', body); } catch (_) { try { await api('upload', body); } catch (er) { gagal.push(x.l + ': ' + er.message); } }
    }
    box.className = 'note' + (gagal.length || !ttd ? ' err' : ''); box.hidden = false;
    box.innerHTML = `<b>Nomor pendaftaran Anda: ${esc(no)}</b><br>Simpan nomor ini. Gunakan bersama tanggal lahir di menu Cek Status.` +
      (ttd ? '<br>Tanda tangan digital tersimpan.' : '<br><b>Tanda tangan digital TIDAK tersimpan</b> (server belum diperbarui). Mohon hubungi sekolah.') +
      (gagal.length ? `<br><br>Berkas berikut belum terunggah, mohon hubungi sekolah:<br>${gagal.map(esc).join('<br>')}` : '');
    f.reset(); sigClear(); box.scrollIntoView({ behavior: 'smooth' });
  } catch (er) { toast(er.message); }
  prog.textContent = ''; btn.disabled = false;
};

// ---------- cek status ----------
$('#frmStatus').onsubmit = async e => {
  e.preventDefault();
  const f = e.target, b = $('#statusBox'); b.innerHTML = '<p>Memeriksa...</p>';
  try {
    const s = await api('status', { no: f.q.value, tgl_lahir: f.tgl.value });
    b.innerHTML = `<div class="note"><b>${esc(s.nama)}</b> (${esc(s.no)})<br>Jurusan: ${esc(s.jurusan)}<br>Nilai rata-rata: ${s.rata.toFixed(2)}<br>${s.tka ? 'Nilai TKA: ' + esc(s.tka) + '<br>' : ''}Terdaftar: ${esc(s.waktu)}<br>
      Verifikasi: <span class="tag ${s.status === 'Terverifikasi' ? 'ok' : s.status === 'Ditolak' ? 'no' : ''}">${esc(s.status)}</span><br>
      ${s.rank ? `Peringkat sementara: ${s.rank} dari kuota ${s.kuota} (<b>${s.masuk ? 'masuk kuota' : 'di luar kuota'}</b>)<br>` : ''}
      Berkas: ${s.berkas.map(x => `${esc(x.label)} ${x.ada ? '&#10003;' : x.opsi ? '(opsional)' : '(belum ada)'}`).join(', ')}
      <p><button class="btn sm" id="btnCetakSaya" data-no="${esc(s.no)}" data-tgl="${esc(f.tgl.value)}">Cetak PDF</button> <button class="btn sm red" id="btnHapusSaya" data-no="${esc(s.no)}" data-tgl="${esc(f.tgl.value)}">Hapus pendaftaran saya</button></p></div>`;
  } catch (er) { b.innerHTML = `<div class="note err">${esc(er.message)}</div>`; }
};

$('#statusBox').onclick = async e => {
  if (e.target.id === 'btnCetakSaya') { // cetak formulir sendiri, dibuka di tab baru
    const { no, tgl } = e.target.dataset, w = window.open('', '_blank');
    if (w) w.document.write('<title>Menyiapkan PDF</title><p style="font-family:sans-serif">Menyiapkan PDF...</p>');
    e.target.disabled = true;
    try { await getMeta(); const r = await api('data_saya', { no, tgl_lahir: tgl }); await cetakPDF(r.rec, r.foto, w, r.ttd); }
    catch (er) { if (w) w.close(); toast(er.message); }
    e.target.disabled = false; return;
  }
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
const mine = () => { try { const v = localStorage.getItem('spmb_id') || ''; return v[0] === '{' ? JSON.parse(v) : { no: v }; } catch (_) { return { no: '' }; } };
const myId = () => mine().no || '';
function setMine(no, waktu) { try { no ? localStorage.setItem('spmb_id', JSON.stringify({ no, waktu })) : localStorage.removeItem('spmb_id'); } catch (_) {} showMine(); }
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
  try { if (!(await api('ada', { no: myId(), waktu: mine().waktu })).ada) setMine(''); } catch (_) {}
}

// ---------- galeri poster: ketuk gambar untuk memperbesar ----------
const lb = $('#lb');
$('#galeri').onclick = e => { const b = e.target.closest('.gi'); if (!b) return; $('#lbImg').src = b.dataset.full; $('#lbImg').alt = b.querySelector('img').alt; lb.showModal(); };
lb.onclick = e => { if (e.target === lb || e.target.classList.contains('lbx')) lb.close(); };
lb.onclose = () => $('#lbImg').removeAttribute('src');

addEventListener('hashchange', route);
showMine(); checkMine();
(async () => { // versi situs dan versi server di footer, untuk memastikan keduanya sudah diperbarui
  const m = await getMeta(), s = m.offline ? '<span class="bad">tidak terhubung</span>' : m.versi ? esc(m.versi) : '<span class="bad">LAMA, belum diperbarui</span>';
  $('#ver').innerHTML = `Situs ${VERSI_WEB} &middot; Server ${s}`;
})();
route();
