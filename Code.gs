const CONFIG = {
  SHEET_NAME: 'Pendaftar',
  DRIVE_FOLDER_ID: '1ASQJ4jMWldrszSR0yp40ECXV89DgCA-5',
  API_SECRET: 'RAHASIA_SPMB_WP_2027',
  PREFIX_NO: 'SPMB-2027-'
};

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = String(params.action || 'status').toLowerCase().trim();

    if (action === 'ping') {
      return jsonResponse({ ok: true, message: 'GAS SPMB aktif' });
    }

    if (['cek', 'status', 'cari', 'detail'].includes(action)) {
      const q = String(params.q || params.nisn || params.nomor || params.id || '').trim();
      if (!q) {
        return jsonResponse({ ok: false, pesan: 'Masukkan nomor pendaftaran atau NISN.' });
      }
      const data = cariPendaftar_(q);
      if (!data) {
        return jsonResponse({ ok: false, pesan: 'Data pendaftar tidak ditemukan.' });
      }
      return jsonResponse({ ok: true, data: data });
    }

    if (['rekap', 'klasemen', 'jurusan', 'kuota'].includes(action)) {
      return jsonResponse({ ok: true, data: getRekapJurusan_() });
    }

    if (['getall', 'get_all', 'semua', 'list'].includes(action)) {
      return jsonResponse({ ok: true, data: getAllPendaftar_() });
    }

    return jsonResponse({ ok: false, pesan: 'Action GET tidak dikenali: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, pesan: 'Error GET: ' + err.message });
  }
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const body = JSON.parse(raw);

    if (CONFIG.API_SECRET && body.secret !== CONFIG.API_SECRET) {
      return jsonResponse({ ok: false, pesan: 'Akses ditolak: API secret tidak valid.' });
    }

    const action = String(body.action || 'daftar').toLowerCase().trim();

    if (['daftar', 'insert', 'add', 'tambah', 'submit', 'create', 'register', 'pendaftaran', 'simpan'].includes(action)) {
      return jsonResponse(prosesPendaftaran_(body, e));
    }

    if (['getall', 'get_all', 'semua', 'list', 'admin_list'].includes(action)) {
      return jsonResponse({ ok: true, data: getAllPendaftar_() });
    }

    if (['update_status', 'updatestatus', 'status', 'verifikasi', 'update'].includes(action)) {
      return jsonResponse(updateStatusPendaftar_(body));
    }

    if (['delete', 'hapus', 'remove', 'delete_pendaftar', 'hapus_pendaftar'].includes(action)) {
      return jsonResponse(hapusPendaftar_(body));
    }

    return jsonResponse({ ok: false, pesan: 'Action POST tidak dikenali: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, pesan: 'Error POST: ' + err.message });
  }
}

function prosesPendaftaran_(body, e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);

  try {
    const sheet = getPendaftarSheet_();
    ensureHeaders_(sheet);

    const paramFallback = (e && e.parameter) || {};
    const baseObj = (body && typeof body === 'object' && Object.keys(body).length > 0)
      ? body
      : paramFallback;

    const src = (baseObj && typeof baseObj.data === 'object' && baseObj.data !== null)
      ? baseObj.data
      : (baseObj && typeof baseObj.payload === 'object' && baseObj.payload !== null)
        ? baseObj.payload
        : (baseObj && typeof baseObj.form === 'object' && baseObj.form !== null)
          ? baseObj.form
          : baseObj;

    const nama = String(
      src.nama || src.nama_lengkap || src.namaLengkap || src.nama_siswa || src.namaSiswa || ''
    ).trim();

    const nisn = String(
      src.nisn || src.no_nisn || src.noNisn || ''
    ).trim();

    const jurusan1 = String(
      src.jurusan || src.jurusan1 || src.jurusan_1 || src.pilihan_jurusan || src.pilihanJurusan || ''
    ).trim();

    const jurusan2 = String(
      src.jurusan2 || src.jurusan_2 || src.pilihan_jurusan_2 || src.pilihanJurusan2 || ''
    ).trim();

    const asalSekolah = String(
      src.asalSekolah || src.asal_sekolah || src.sekolah_asal || src.sekolahAsal || ''
    ).trim();

    const noHp = String(
      src.noHp || src.no_hp || src.hp || src.no_hp_siswa || src.noHpSiswa || ''
    ).trim();

    const alamat = String(
      src.alamat || src.alamat_lengkap || src.alamatLengkap || ''
    ).trim();

    if (!nama || !nisn || !jurusan1) {
      return {
        ok: false,
        pesan: 'Nama, NISN, dan pilihan jurusan wajib diisi.',
        debug_keys: Object.keys(src || {})
      };
    }

    const rawNilai = src.nilaiRata !== undefined
      ? src.nilaiRata
      : (src.nilai_rata !== undefined ? src.nilai_rata : body.nilai_rata);
    const nilaiRata = parseNilaiRata_(rawNilai);

    const lastRow = sheet.getLastRow();
    const nextUrut = lastRow <= 1 ? 1 : lastRow;
    const nomorPendaftaran = CONFIG.PREFIX_NO + String(nextUrut).padStart(4, '0');
    const timestamp = Utilities.formatDate(
      new Date(),
      Session.getScriptTimeZone() || 'Asia/Jakarta',
      'yyyy-MM-dd HH:mm:ss'
    );

    const filesPayload = collectFilesPayload_(src, body);
    const uploadResult = simpanBerkasDrive_(nomorPendaftaran, nama, nisn, filesPayload);

    const namaAyah = String(src.namaAyah || src.nama_ayah || src.namaOrtu || src.nama_ortu || body.nama_ayah || '').trim();
    const namaIbu = String(src.namaIbu || src.nama_ibu || body.nama_ibu || '').trim();

    const extraJson = JSON.stringify({
      golongan_darah: String(src.golongan_darah || src.golDarah || 'Tidak Tahu').trim(),
      agama: String(src.agama || '').trim(),
      nkk: String(src.nkk || src.no_kk || '').trim(),
      pekerjaan_ayah: String(src.pekerjaan_ayah || src.pekerjaanAyah || '').trim(),
      pekerjaan_ibu: String(src.pekerjaan_ibu || src.pekerjaanIbu || '').trim(),
      alamat_ortu: String(src.alamat_ortu || src.alamatOrtu || alamat).trim(),
      no_hp_ortu: String(src.no_hp_ortu || src.hp_ortu || src.noHpOrtu || src.hpOrtu || '').trim(),
      no_hp_lain: String(src.no_hp_lain || src.hp_lain || src.noHpLain || src.hpLain || '').trim(),
      email: String(src.email || '').trim(),
      rekomendasi: String(src.rekomendasi || '').trim(),
      info_siswa_wp: String(src.info_siswa_wp || src.infoSiswaWp || '').trim()
    });

    const rowValues = [
      timestamp,
      nomorPendaftaran,
      nama,
      nisn,
      jurusan1,
      asalSekolah,
      noHp,
      alamat,
      String(src.nik || body.nik || '').trim(),
      String(src.tempatLahir || src.tempat_lahir || body.tempat_lahir || '').trim(),
      String(src.tanggalLahir || src.tanggal_lahir || body.tanggal_lahir || '').trim(),
      String(src.jenisKelamin || src.jenis_kelamin || body.jenis_kelamin || '').trim(),
      namaAyah,
      namaIbu,
      String(src.jalur || body.jalur || 'Reguler').trim(),
      String(src.status || body.status || 'Menunggu Verifikasi').trim(),
      String(src.catatan || body.catatan || '').trim(),
      jurusan2,
      nilaiRata,
      uploadResult.links.kk || '',
      uploadResult.links.akta || '',
      uploadResult.links.rapor || '',
      uploadResult.links.foto || '',
      uploadResult.folderUrl || '',
      extraJson
    ];

    sheet.appendRow(rowValues);

    return {
      ok: true,
      nomor: nomorPendaftaran,
      data: formatPendaftarRow_(rowValues)
    };
  } finally {
    lock.releaseLock();
  }
}

function collectFilesPayload_(src, body) {
  const result = {};
  const containers = [
    src && src.files,
    src && src.berkas,
    src && src.uploads,
    src && src.lampiran,
    body && body.files,
    body && body.berkas,
    src,
    body
  ];

  const aliases = {
    kk: ['kk', 'file_kk', 'fileKk', 'foto_kk', 'fotoKk', 'kartu_keluarga', 'kartuKeluarga'],
    akta: ['akta', 'file_akta', 'fileAkta', 'foto_akta', 'fotoAkta', 'akta_kelahiran', 'aktaKelahiran'],
    rapor: ['rapor', 'file_rapor', 'fileRapor', 'foto_rapor', 'fotoRapor', 'nilai_rapor', 'nilaiRapor'],
    foto: ['foto', 'file_foto', 'fileFoto', 'pas_foto', 'pasFoto', 'foto_siswa', 'fotoSiswa', 'photo']
  };

  Object.keys(aliases).forEach((key) => {
    for (let c = 0; c < containers.length; c++) {
      const box = containers[c];
      if (!box || typeof box !== 'object') continue;

      const names = aliases[key];
      for (let i = 0; i < names.length; i++) {
        const val = box[names[i]];
        if (!val) continue;

        if (typeof val === 'string' && (val.startsWith('data:') || val.length > 200)) {
          result[key] = {
            base64: val,
            mimeType: box[names[i] + '_mime'] || box[names[i] + 'Mime'] || box.mimeType || 'image/jpeg',
            name: box[names[i] + '_name'] || box[names[i] + 'Name'] || key
          };
          return;
        }

        if (typeof val === 'object') {
          const b64 = val.base64 || val.data || val.content || val.url || val.src || '';
          if (b64) {
            result[key] = {
              base64: b64,
              mimeType: val.mimeType || val.mime_type || val.type || val.contentType || 'image/jpeg',
              name: val.name || val.fileName || val.filename || key
            };
            return;
          }
        }
      }
    }
  });

  return result;
}

function simpanBerkasDrive_(nomor, nama, nisn, filesObj) {
  const rootFolder = DriveApp.getFolderById(CONFIG.DRIVE_FOLDER_ID);
  const safeNama = sanitizeFolderName_(nama);
  const safeNisn = sanitizeFolderName_(nisn);
  const folderName = `${nomor} - ${safeNama} (${safeNisn})`;
  const subFolder = rootFolder.createFolder(folderName);

  const keys = ['kk', 'akta', 'rapor', 'foto'];
  const links = { kk: '', akta: '', rapor: '', foto: '' };

  keys.forEach((key) => {
    const fileItem = filesObj && filesObj[key];
    if (!fileItem || !fileItem.base64) return;

    const cleanBase64 = String(fileItem.base64).includes(',')
      ? String(fileItem.base64).split(',').pop()
      : String(fileItem.base64);

    const mimeType = fileItem.mimeType || fileItem.type || 'application/octet-stream';
    const ext = getExtensionFromMime_(mimeType, fileItem.name || '');
    const fileName = `${nomor}_${key.toUpperCase()}_${safeNisn}${ext}`;

    const bytes = Utilities.base64Decode(cleanBase64);
    const blob = Utilities.newBlob(bytes, mimeType, fileName);
    const createdFile = subFolder.createFile(blob);

    try {
      createdFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (_) {}

    links[key] = createdFile.getUrl();
  });

  return {
    folderUrl: subFolder.getUrl(),
    links: links
  };
}

function parseExtraJson_(rawVal) {
  if (!rawVal) return {};
  if (typeof rawVal === 'object') return rawVal;
  try {
    return JSON.parse(String(rawVal));
  } catch (_) {
    return {};
  }
}

function formatPendaftarRow_(row) {
  const noDaftar = String(row[1] || '').trim();
  const nama = String(row[2] || '').trim();
  const nisn = String(row[3] || '').trim();
  const jurusan1 = String(row[4] || '').trim();
  const jurusan2 = String(row[17] || '').trim();
  const tanggalDaftar = String(row[0] || '').trim();
  const status = String(row[15] || 'Menunggu Verifikasi').trim();
  const nilaiRata = parseNilaiRata_(row[18]);
  const alamat = String(row[7] || '').trim();
  const namaAyah = String(row[12] || '').trim();
  const namaIbu = String(row[13] || '').trim();
  const extra = parseExtraJson_(row[24]);

  return {
    id: noDaftar,
    created_at: tanggalDaftar,
    waktu_daftar: tanggalDaftar,
    tanggal_daftar: tanggalDaftar,
    tanggal: tanggalDaftar,
    nomor: noDaftar,
    no_pendaftaran: noDaftar,
    id_daftar: noDaftar,
    nama: nama,
    nisn: nisn,
    jurusan: jurusan1,
    jurusan_1: jurusan1,
    jurusan1: jurusan1,
    jurusan_2: jurusan2,
    jurusan2: jurusan2,
    asal_sekolah: String(row[5] || '').trim(),
    hp: String(row[6] || '').trim(),
    no_hp: String(row[6] || '').trim(),
    alamat: alamat,
    nik: String(row[8] || '').trim(),
    tempat_lahir: String(row[9] || '').trim(),
    tanggal_lahir: String(row[10] || '').trim(),
    jenis_kelamin: String(row[11] || '').trim(),
    nama_ayah: namaAyah,
    nama_ibu: namaIbu,
    nama_ortu: [namaAyah, namaIbu].filter(Boolean).join(' / '),
    jalur: String(row[14] || 'Reguler').trim(),
    status: status,
    catatan: String(row[16] || '').trim(),
    nilai_rata: nilaiRata,
    nilaiRata: nilaiRata,
    link_kk: String(row[19] || '').trim(),
    link_akta: String(row[20] || '').trim(),
    link_rapor: String(row[21] || '').trim(),
    link_foto: String(row[22] || '').trim(),
    link_folder: String(row[23] || '').trim(),
    golongan_darah: String(extra.golongan_darah || 'Tidak Tahu').trim(),
    agama: String(extra.agama || '').trim(),
    nkk: String(extra.nkk || '').trim(),
    pekerjaan_ayah: String(extra.pekerjaan_ayah || '').trim(),
    pekerjaan_ibu: String(extra.pekerjaan_ibu || '').trim(),
    alamat_ortu: String(extra.alamat_ortu || alamat).trim(),
    hp_ortu: String(extra.no_hp_ortu || '').trim(),
    no_hp_ortu: String(extra.no_hp_ortu || '').trim(),
    hp_lain: String(extra.no_hp_lain || '').trim(),
    no_hp_lain: String(extra.no_hp_lain || '').trim(),
    email: String(extra.email || '').trim(),
    rekomendasi: String(extra.rekomendasi || '').trim(),
    info_siswa_wp: String(extra.info_siswa_wp || '').trim(),
    klasemen: 'Terdaftar (' + jurusan1 + ')',
    peringkat: null
  };
}

function cariPendaftar_(query) {
  const sheet = getPendaftarSheet_();
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return null;

  const qLower = query.toLowerCase();

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const noDaftar = String(row[1] || '').trim();
    const nisn = String(row[3] || '').trim();

    if (noDaftar.toLowerCase() === qLower || nisn.toLowerCase() === qLower) {
      return formatPendaftarRow_(row);
    }
  }
  return null;
}

function getAllPendaftar_() {
  const sheet = getPendaftarSheet_();
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];

  const hasil = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const noDaftar = String(row[1] || '').trim();
    const nama = String(row[2] || '').trim();
    if (!noDaftar && !nama) continue;

    hasil.push(formatPendaftarRow_(row));
  }

  return hasil;
}

function updateStatusPendaftar_(body) {
  const nomor = String(body.nomor || body.id || '').trim();
  const statusBaru = String(body.status || '').trim();
  const catatanBaru = body.catatan !== undefined ? String(body.catatan).trim() : null;

  if (!nomor || !statusBaru) {
    return { ok: false, pesan: 'Nomor pendaftaran dan status baru wajib diisi.' };
  }

  const sheet = getPendaftarSheet_();
  const values = sheet.getDataRange().getValues();

  for (let i = 1; i < values.length; i++) {
    if (String(values[i][1] || '').trim().toLowerCase() === nomor.toLowerCase()) {
      const rowNum = i + 1;
      sheet.getRange(rowNum, 16).setValue(statusBaru);
      if (catatanBaru !== null) {
        sheet.getRange(rowNum, 17).setValue(catatanBaru);
      }
      return { ok: true, pesan: 'Status pendaftar berhasil diperbarui.' };
    }
  }

  return { ok: false, pesan: 'Nomor pendaftaran tidak ditemukan.' };
}

function hapusPendaftar_(body) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);

  try {
    const src = (body && typeof body.data === 'object' && body.data !== null) ? body.data : body;
    const target = String(src.nomor || src.no_pendaftaran || src.id || src.nisn || '').trim();

    if (!target) {
      return { ok: false, pesan: 'Nomor pendaftaran atau NISN wajib diisi untuk menghapus.' };
    }

    const sheet = getPendaftarSheet_();
    const values = sheet.getDataRange().getValues();
    const targetLower = target.toLowerCase();

    for (let i = 1; i < values.length; i++) {
      const noDaftar = String(values[i][1] || '').trim().toLowerCase();
      const nisn = String(values[i][3] || '').trim().toLowerCase();

      if (noDaftar === targetLower || nisn === targetLower) {
        sheet.deleteRow(i + 1);
        return { ok: true, pesan: 'Data pendaftar berhasil dihapus.' };
      }
    }

    return { ok: false, pesan: 'Data pendaftar tidak ditemukan.' };
  } finally {
    lock.releaseLock();
  }
}

function getRekapJurusan_() {
  const sheet = getPendaftarSheet_();
  const values = sheet.getDataRange().getValues();
  const rekap = {};

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    const jurusan = String(row[4] || '').trim();
    if (!jurusan) continue;

    if (!rekap[jurusan]) {
      rekap[jurusan] = {
        jurusan: jurusan,
        total: 0,
        diterima: 0,
        menunggu: 0,
        pendaftar: []
      };
    }

    const status = String(row[15] || 'Menunggu Verifikasi').trim();
    const nilai = parseNilaiRata_(row[18]);

    rekap[jurusan].total += 1;
    if (/terima|lulus|lolos/i.test(status)) {
      rekap[jurusan].diterima += 1;
    } else {
      rekap[jurusan].menunggu += 1;
    }

    rekap[jurusan].pendaftar.push({
      id: String(row[1] || ''),
      nomor: String(row[1] || ''),
      no_pendaftaran: String(row[1] || ''),
      nama: String(row[2] || ''),
      nisn: String(row[3] || ''),
      jurusan: jurusan,
      jurusan_1: jurusan,
      nilai_rata: nilai,
      status: status
    });
  }

  Object.keys(rekap).forEach((jur) => {
    rekap[jur].pendaftar.sort((a, b) => b.nilai_rata - a.nilai_rata);
    rekap[jur].pendaftar.forEach((item, idx) => {
      item.peringkat = idx + 1;
      item.klasemen = 'Peringkat #' + (idx + 1) + ' (' + jur + ')';
    });
  });

  return rekap;
}

function getPendaftarSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(CONFIG.SHEET_NAME) || ss.getSheets()[0];
}

function ensureHeaders_(sheet) {
  const expectedHeaders = [
    'waktu_daftar', 'no_pendaftaran', 'nama', 'nisn', 'jurusan', 'asal_sekolah',
    'no_hp', 'alamat', 'nik', 'tempat_lahir', 'tanggal_lahir', 'jenis_kelamin',
    'nama_ayah', 'nama_ibu', 'jalur', 'status', 'catatan', 'jurusan_2',
    'nilai_rata', 'link_kk', 'link_akta', 'link_rapor', 'link_foto', 'link_folder',
    'extra_json'
  ];

  const lastCol = Math.max(sheet.getLastColumn(), expectedHeaders.length);
  const currentFirstRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  const isEmptyRow = currentFirstRow.every((cell) => String(cell || '').trim() === '');

  if (isEmptyRow) {
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
  }
}

function parseNilaiRata_(val) {
  if (val === null || val === undefined || val === '') return 0;
  const normalized = String(val).replace(',', '.').replace(/[^0-9.]/g, '');
  const num = parseFloat(normalized);
  return Number.isNaN(num) ? 0 : Number(num.toFixed(2));
}

function sanitizeFolderName_(str) {
  return String(str || 'TANPA_NAMA')
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getExtensionFromMime_(mimeType, originalName) {
  const nameMatch = String(originalName || '').match(/\.[a-zA-Z0-9]+$/);
  if (nameMatch) return nameMatch[0].toLowerCase();

  const map = {
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'application/pdf': '.pdf'
  };
  return map[String(mimeType || '').toLowerCase()] || '';
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function cekIzinDrive() {
  const folder = DriveApp.getFolderById(CONFIG.DRIVE_FOLDER_ID);
  const sheet = getPendaftarSheet_();
  Logger.log('Folder OK: ' + folder.getName());
  Logger.log('Sheet OK: ' + sheet.getName());
}