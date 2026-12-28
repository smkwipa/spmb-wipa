/**
 * SPMB SMK Widya Praja Ungaran - Backend (Google Apps Script)
 * Pasang di Google Sheet: Extensions > Apps Script. Lihat README.md untuk langkah deploy.
 * Script Properties yang wajib diisi: ADMIN_USER dan ADMIN_PASS.
 */
const VERSI = '2026-12-27a'; // naikkan setiap kali kode diubah; tampil saat URL /exec dibuka di browser, untuk memastikan deployment sudah diperbarui
const FOLDER_ID = '1ASQJ4jMWldrszSR0yp40ECXV89DgCA-5'; // folder Google Drive tujuan berkas
const SHEET = 'Pendaftar';
const MAX_BYTES = 2 * 1024 * 1024;
const JUR = [
  { k: 'AKL', n: 'Akuntansi dan Keuangan Lembaga', q: 72 },
  { k: 'MPLB', n: 'Manajemen Perkantoran dan Layanan Bisnis', q: 72 },
  { k: 'DPB', n: 'Desain Produksi Busana', q: 108 },
  { k: 'KUL', n: 'Kuliner', q: 72 },
  { k: 'TO', n: 'Teknik Otomotif', q: 108 },
  { k: 'DKV', n: 'Desain Komunikasi Visual', q: 72 },
];
// [kunci, label, hanya JPG?, opsional?, tanda tangan?]
// Format berkas: pas foto = JPG; lainnya = JPG atau PDF. Tanda tangan digital (PNG) hanya dikirim saat mendaftar.
const FILES = [['foto', 'Pas Foto 3x4', 1], ['skn', 'Surat Keterangan Nilai Rapor'], ['kk', 'Kartu Keluarga'], ['akta', 'Akta Kelahiran'],
  ['bantuan', 'Kartu Penerima Bantuan (KIP/PKH/KKS)', 0, 1], ['prestasi', 'Sertifikat Prestasi', 0, 1], ['tka', 'Hasil TKA', 0, 1],
  ['ttd', 'Tanda Tangan Digital', 0, 0, 1]]; // ttd harus paling akhir: kolom baru selalu ditambahkan di ujung Sheet
const FIELDS = ['nama', 'tempat_lahir', 'tgl_lahir', 'jk', 'gol_darah', 'smp', 'nisn', 'agama', 'nkk', 'nik', 'alamat',
  'ayah', 'pek_ayah', 'ibu', 'pek_ibu', 'alamat_ortu', 'jurusan', 'hp_siswa', 'hp_ortu', 'hp_lain', 'rekomendasi', 'info_siswa', 'tka'];
const HEAD = ['no', 'waktu'].concat(FIELDS, ['rata', 'status', 'folder'], FILES.map(f => 'f_' + f[0]));
const REQ = FIELDS.filter(f => !['nisn', 'hp_lain', 'info_siswa', 'tka'].includes(f));

function doPost(e) {
  let r;
  try { r = { ok: 1, data: route(JSON.parse(e.postData.contents)) }; }
  catch (x) { r = { ok: 0, error: String(x.message || x) }; }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}
function doGet() { return ContentService.createTextOutput('API SPMB aktif, versi ' + VERSI); }

function route(d) {
  // Jika Script Property API_SECRET diisi, hanya permintaan dari Cloudflare (yang membawa kunci sama) yang dilayani.
  const sec = PropertiesService.getScriptProperties().getProperty('API_SECRET');
  if (sec && d.secret !== sec) throw new Error('Akses ditolak.');
  const pub = { meta, klasemen, daftar, upload, status, login, ada, hapus_saya, data_saya };
  const adm = { list, verif, hapus, foto, gambar };
  if (pub[d.action]) return pub[d.action](d);
  if (adm[d.action]) {
    if (!CacheService.getScriptCache().get('t_' + d.token)) throw new Error('Sesi admin habis, silakan login lagi.');
    return adm[d.action](d);
  }
  throw new Error('Aksi tidak dikenal');
}

// ---------- data ----------
function sh() {
  // Script yang dibuat dari Sheet (Extensions > Apps Script) otomatis terikat. Jika dibuat terpisah, isi Script Property SHEET_ID.
  const s = SpreadsheetApp.getActive() || SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID'));
  let t = s.getSheetByName(SHEET), baru = false;
  if (!t) { t = s.insertSheet(SHEET); baru = true; }
  if (t.getMaxColumns() < HEAD.length) t.insertColumnsAfter(t.getMaxColumns(), HEAD.length - t.getMaxColumns());
  if (baru) { t.getRange(1, 1, t.getMaxRows(), HEAD.length).setNumberFormat('@'); t.appendRow(HEAD); t.setFrozenRows(1); } // teks: NIK/HP tidak rusak
  const cur = t.getRange(1, 1, 1, HEAD.length).getValues()[0], n = cur.indexOf(''), have = n < 0 ? cur : cur.slice(0, n);
  if (have.join('|') !== HEAD.join('|')) {
    if (have.length && have.length < HEAD.length && have.join('|') === HEAD.slice(0, have.length).join('|')) {
      // versi baru hanya menambah kolom di ujung: header ditambahkan, data lama tetap aman
      const w = HEAD.length - have.length;
      t.getRange(1, have.length + 1, t.getMaxRows(), w).setNumberFormat('@');
      t.getRange(1, have.length + 1, 1, w).setValues([HEAD.slice(have.length)]);
    } else if (t.getLastRow() > 1) {
      throw new Error('Struktur tab "Pendaftar" berbeda dari versi terbaru dan sudah berisi data. Pindahkan data lama, lalu hapus tab itu.');
    } else {
      t.clear(); t.getRange(1, 1, t.getMaxRows(), HEAD.length).setNumberFormat('@'); t.appendRow(HEAD); t.setFrozenRows(1); // tab kosong: header diperbarui otomatis
    }
  }
  return t;
}
function rows() {
  const t = sh(), tz = t.getParent().getSpreadsheetTimeZone();
  // Jaga-jaga: jika Sheets terlanjur mengubah teks menjadi tanggal, kembalikan ke format teks aslinya.
  const fix = (h, v) => v instanceof Date ? Utilities.formatDate(v, tz, h === 'tgl_lahir' ? 'yyyy-MM-dd' : 'dd/MM/yyyy HH:mm:ss') : String(v);
  return t.getDataRange().getValues().slice(1).map((r, i) => {
    const o = { _r: i + 2 }; HEAD.forEach((h, j) => o[h] = fix(h, r[j])); o.rata = parseFloat(o.rata) || 0; return o;
  });
}
// Peringkat per jurusan: nilai tertinggi di atas, seri -> yang daftar lebih dulu. Di atas kuota = tidak diterima.
function ranking(all) {
  const map = {};
  JUR.forEach(j => {
    all.filter(p => p.jurusan === j.k && p.status !== 'Ditolak')
      .sort((a, b) => b.rata - a.rata || a._r - b._r)
      .forEach((p, i) => map[p.no] = { rank: i + 1, masuk: i < j.q });
  });
  return map;
}
const jur = k => JUR.find(j => j.k === k);

// ---------- publik ----------
function meta() { return { jurusan: JUR, files: FILES, versi: VERSI }; }

function klasemen() {
  const all = rows(), rk = ranking(all);
  return JUR.map(j => {
    const list = all.filter(p => p.jurusan === j.k && rk[p.no] && rk[p.no].masuk)
      .sort((a, b) => rk[a.no].rank - rk[b.no].rank)
      .map(p => ({ rank: rk[p.no].rank, no: p.no, nama: p.nama, smp: p.smp, rata: p.rata }));
    const total = all.filter(p => p.jurusan === j.k && p.status !== 'Ditolak').length;
    return { k: j.k, n: j.n, q: j.q, total, batas: list.length >= j.q ? list[list.length - 1].rata : null, list };
  });
}

function daftar(d) {
  const p = d.form || {};
  REQ.forEach(f => { if (!String(p[f] || '').trim()) throw new Error('Data belum lengkap: ' + f); });
  if (!/^\d{16}$/.test(p.nik) || !/^\d{16}$/.test(p.nkk)) throw new Error('NIK dan No. KK harus 16 digit angka.');
  if (p.nisn && !/^\d{10}$/.test(p.nisn)) throw new Error('NISN harus 10 digit angka.');
  if (!jur(p.jurusan)) throw new Error('Jurusan tidak valid.');
  // rata-rata nilai rapor semester 1-5 = angka pada baris RATA-RATA di Surat Keterangan Nilai Rapor
  const rata = Math.round(parseFloat(String(p.rata).replace(',', '.')) * 100) / 100;
  if (isNaN(rata) || rata < 0 || rata > 100) throw new Error('Rata-rata nilai rapor harus berupa angka 0 sampai 100.');
  const tkaTxt = String(p.tka || '').replace(',', '.').trim(); // nilai TKA opsional; hanya dicatat, belum memengaruhi peringkat
  if (tkaTxt && (isNaN(parseFloat(tkaTxt)) || parseFloat(tkaTxt) < 0 || parseFloat(tkaTxt) > 100)) throw new Error('Nilai TKA harus berupa angka 0 sampai 100, atau dikosongkan.');
  p.tka = tkaTxt ? String(Math.round(parseFloat(tkaTxt) * 100) / 100) : '';
  let sig = []; try { sig = Utilities.base64Decode(String(d.ttd || '')); } catch (e) {}
  if (sniff(sig) !== 'image/png' || sig.length > 300 * 1024) throw new Error('Tanda tangan digital belum diisi atau tidak valid.');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const all = rows();
    if (all.some(r => r.nik === p.nik)) throw new Error('NIK ini sudah terdaftar. Gunakan menu Cek Status.');
    if (p.nisn && all.some(r => r.nisn === p.nisn)) throw new Error('NISN ini sudah terdaftar. Gunakan menu Cek Status.');
    // nomor terbesar yang ada + 1: jika semua data dihapus, penomoran mulai lagi dari SPMB0001
    const next = all.reduce((m, r) => Math.max(m, parseInt(r.no.slice(4)) || 0), 0) + 1;
    const no = 'SPMB' + ('0000' + next).slice(-4);
    const folder = DriveApp.getFolderById(FOLDER_ID).createFolder(no + ' - ' + p.nama.slice(0, 60));
    const ttdFile = folder.createFile(Utilities.newBlob(sig, 'image/png', no + '_ttd.png'));
    const rec = { no, waktu: Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd/MM/yyyy HH:mm:ss'), rata, status: 'Menunggu', folder: folder.getId(), f_ttd: ttdFile.getId() };
    FIELDS.forEach(f => rec[f] = String(p[f] || '').trim());
    const t = sh(), row = t.getLastRow() + 1;
    if (row > t.getMaxRows()) t.insertRowsAfter(t.getMaxRows(), 200);
    const rg = t.getRange(row, 1, 1, HEAD.length);
    rg.setNumberFormat('@'); // teks murni: tanggal lahir, NIK, dan nomor HP tidak diubah oleh Sheets
    rg.setValues([HEAD.map(h => rec[h] === undefined ? '' : String(rec[h]))]);
    return { no, waktu: rec.waktu, ttd: true }; // ttd: true = tanda tangan sudah tersimpan di Drive
  } finally { lock.releaseLock(); }
}

// q = nomor pendaftaran atau NISN; tgl (opsional) = tanggal lahir yyyy-mm-dd untuk verifikasi
function find(q, tgl) {
  q = String(q).trim().toUpperCase();
  const p = rows().find(r => (r.no === q || (r.nisn && r.nisn === q)) && (tgl === undefined || r.tgl_lahir === tgl));
  if (!p) throw new Error('Data pendaftaran tidak ditemukan. Periksa nomor/NISN dan tanggal lahir.');
  return p;
}

// Jenis file sebenarnya dari byte awal (byte di Apps Script bertanda, jadi dinormalkan). Mencegah file palsu berlabel JPG/PDF.
function sniff(b) {
  const x = i => (b[i] << 24) >> 24;
  if (b.length > 3 && x(0) === -1 && x(1) === -40 && x(2) === -1) return 'image/jpeg';
  if (b.length > 4 && x(0) === 37 && x(1) === 80 && x(2) === 68 && x(3) === 70) return 'application/pdf';
  if (b.length > 4 && x(0) === -119 && x(1) === 80 && x(2) === 78 && x(3) === 71) return 'image/png';
  return null;
}
function upload(d) {
  const p = find(d.no, d.tgl_lahir), f = FILES.find(x => x[0] === d.key);
  if (!f || f[4]) throw new Error('Jenis berkas tidak valid.'); // tanda tangan hanya lewat pendaftaran
  const okMime = f[2] ? ['image/jpeg'] : ['image/jpeg', 'application/pdf'], fmt = f[2] ? 'JPG' : 'PDF atau JPG';
  if (!okMime.includes(d.mime)) throw new Error(f[1] + ': format harus ' + fmt + '.');
  const bytes = Utilities.base64Decode(d.b64);
  if (bytes.length > MAX_BYTES) throw new Error(f[1] + ': ukuran melebihi 2 MB.');
  if (sniff(bytes) !== d.mime) throw new Error(f[1] + ': isi file bukan ' + fmt + ' yang valid.');
  const file = DriveApp.getFolderById(p.folder).createFile(Utilities.newBlob(bytes, d.mime, p.no + '_' + d.key + (d.mime === 'application/pdf' ? '.pdf' : '.jpg')));
  sh().getRange(p._r, HEAD.indexOf('f_' + d.key) + 1).setValue(file.getId());
  return 1;
}

function status(d) {
  const p = find(d.no, d.tgl_lahir), r = ranking(rows())[p.no];
  return { no: p.no, nama: p.nama, jurusan: jur(p.jurusan).n, rata: p.rata, tka: p.tka, status: p.status, waktu: p.waktu,
    rank: r ? r.rank : null, masuk: r ? r.masuk : false, kuota: jur(p.jurusan).q,
    berkas: FILES.map(f => ({ label: f[1], ada: !!p['f_' + f[0]], opsi: !!f[3] })) };
}

// ---------- admin ----------
function login(d) {
  const pr = PropertiesService.getScriptProperties();
  Utilities.sleep(700);
  if (d.user !== pr.getProperty('ADMIN_USER') || d.pass !== pr.getProperty('ADMIN_PASS')) throw new Error('Username atau password salah.');
  const t = Utilities.getUuid();
  CacheService.getScriptCache().put('t_' + t, '1', 6 * 3600);
  return { token: t };
}
function list() {
  const all = rows(), rk = ranking(all);
  return all.map(p => {
    const o = Object.assign({}, p, rk[p.no] || { rank: null, masuk: false });
    FILES.forEach(f => o['f_' + f[0]] = p['f_' + f[0]] ? 'https://drive.google.com/file/d/' + p['f_' + f[0]] + '/view' : '');
    return o;
  }).reverse();
}
function verif(d) {
  if (!['Menunggu', 'Terverifikasi', 'Ditolak'].includes(d.status)) throw new Error('Status tidak valid');
  const p = find(d.no);
  sh().getRange(p._r, HEAD.indexOf('status') + 1).setValue(d.status);
  return 1;
}
// Hapus baris di Sheet + folder Drive beserta isinya. Permanen jika layanan Drive API aktif, jika tidak masuk Sampah Drive.
function wipe(no) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const p = find(no);
    try { Drive.Files.remove(p.folder); }
    catch (e) { try { DriveApp.getFolderById(p.folder).setTrashed(true); } catch (e2) {} }
    sh().deleteRow(p._r);
  } finally { lock.releaseLock(); }
  return 1;
}
function hapus(d) { return wipe(find(d.no).no); }                         // oleh admin
function hapus_saya(d) { return wipe(find(d.no, d.tgl_lahir).no); }       // oleh pendaftar (nomor/NISN + tanggal lahir)
// Untuk ID permanen di browser: cocok jika nomor DAN waktu daftar sama, jadi nomor yang dipakai ulang tidak salah mengenali orang lain
function ada(d) { const no = String(d.no).trim().toUpperCase(); return { ada: rows().some(r => r.no === no && (!d.waktu || r.waktu === d.waktu)) }; }
function dataUrl(id) { // isi file Drive sebagai data URL, untuk dicetak di PDF
  if (!id) return null;
  try { const b = DriveApp.getFileById(id).getBlob(); return 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes()); } catch (e) { return null; }
}
function data_saya(d) { // data lengkap untuk cetak PDF oleh pendaftar sendiri (nomor/NISN + tanggal lahir)
  const p = find(d.no, d.tgl_lahir), rec = { no: p.no, waktu: p.waktu };
  FIELDS.forEach(f => rec[f] = p[f]);
  return { rec, foto: dataUrl(p.f_foto), ttd: dataUrl(p.f_ttd) };
}
function foto(d) { return dataUrl(find(d.no).f_foto); }                                        // pas foto (tetap ada untuk kompatibilitas)
function gambar(d) { const p = find(d.no); return { foto: dataUrl(p.f_foto), ttd: dataUrl(p.f_ttd) }; } // pas foto + tanda tangan untuk PDF admin
