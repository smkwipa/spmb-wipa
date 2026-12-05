const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const b64 = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = no; r.readAsDataURL(f); });
const MAX = 2 * 1024 * 1024;
const API = '/api/rpc'; // diteruskan oleh functions/api/[[path]].js ke Google Apps Script
let META, KLAS, formBuilt = false;

async function api(action, data = {}) {
  // text/plain menghindari preflight CORS pada Apps Script
  const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, ...data }) });
  const j = await r.json();
  if (!j.ok) throw new Error(j.error);
  return j.data;
}
function toast(m) { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = 'none', 4500); }
const getMeta = async () => META || (META = await api('meta'));
const tglID = s => s ? s.split('-').reverse().join('/') : '';

// ---------- router ----------
const loaders = { beranda: loadKuota, jurusan: renderJur, klasemen: loadKlas, daftar: renderForm };
function route() {
  let id = (location.hash || '#beranda').slice(1);
  if (!$('#' + id) || !$('#' + id).classList.contains('page')) id = 'beranda';
  $$('.page').forEach(p => p.classList.toggle('on', p.id === id));
  $$('#nav a').forEach(a => a.classList.toggle('on', a.hash === '#' + id));
  scrollTo(0, 0);
  if (loaders[id]) loaders[id]().catch(e => toast(e.message));
}

// ---------- beranda / jurusan / klasemen ----------
async function loadKuota() {
  KLAS = await api('klasemen');
  $('#kuota').innerHTML = KLAS.map(j => `<div class="card"><b>${esc(j.n)}</b><div class="bar"><i style="width:${Math.min(100, j.total / j.q * 100)}%"></i></div>${j.total} pendaftar dari kuota ${j.q}</div>`).join('');
}
async function renderJur() {
  const m = await getMeta();
  $('#jurList').innerHTML = m.jurusan.map(j => `<div class="card"><b>${esc(j.n)} (${j.k})</b>Kuota ${j.q / 36} kelas, ${j.q} siswa</div>`).join('');
}
async function loadKlas() {
  KLAS = await api('klasemen');
  const cur = $('#tabs .on') ? $('#tabs .on').dataset.k : KLAS[0].k;
  $('#tabs').innerHTML = KLAS.map(j => `<button data-k="${j.k}" class="${j.k === cur ? 'on' : ''}">${j.k}</button>`).join('');
  showKlas(cur);
}
function showKlas(k) {
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.k === k));
  const j = KLAS.find(x => x.k === k);
  $('#klasBox').innerHTML = `<h3>${esc(j.n)}</h3><p class="muted">Kuota ${j.q}. Terdaftar ${j.total}.${j.batas !== null ? ' Nilai batas masuk saat ini ' + j.batas.toFixed(2) + '.' : ' Kuota belum penuh.'}</p>` +
    (j.list.length ? `<div class="scroll"><table><thead><tr><th>#</th><th>No. Daftar</th><th>Nama</th><th>Asal sekolah</th><th>Nilai</th></tr></thead><tbody>${j.list.map(p =>
      `<tr><td class="rank">${p.rank}</td><td>${esc(p.no)}</td><td>${esc(p.nama)}</td><td>${esc(p.smp)}</td><td>${p.rata.toFixed(2)}</td></tr>`).join('')}</tbody></table></div>` : '<p>Belum ada pendaftar di jurusan ini.</p>');
}
$('#tabs').onclick = e => { if (e.target.dataset.k) showKlas(e.target.dataset.k); };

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
  ['Nilai rata-rata rapor (0 sampai 100)', [1, 2, 3, 4, 5].map(i => ['n' + i, 'Rata-rata semester ' + i, 'nil'])],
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
async function renderForm() {
  if (formBuilt) return;
  const m = await getMeta();
  $('#frm').innerHTML = SEC.map(([t, fs]) => `<fieldset><legend>${t}</legend><div class="fg">${fs.map(f => fieldHTML(f, m)).join('')}</div></fieldset>`).join('') +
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
    f.reset(); box.scrollIntoView({ behavior: 'smooth' });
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
