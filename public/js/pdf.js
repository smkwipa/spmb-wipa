// Cetak formulir pendaftaran, mengikuti format PDF contoh sekolah. Dipakai di website (pendaftar) dan Panel Admin.
const TAMPILKAN_HARI = true; // true: "Rabu, 26 April 2006" | false: "26 April 2006"
const BULAN_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
function tglIndo(y, m, d) { return (TAMPILKAN_HARI ? HARI_ID[new Date(y, m - 1, d).getDay()] + ', ' : '') + d + ' ' + BULAN_ID[m - 1] + ' ' + y; }
function lahirIndo(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? tglIndo(+m[1], +m[2], +m[3]) : s; }       // yyyy-mm-dd
function daftarIndo(s) { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s || ''); return m ? tglIndo(+m[3], +m[2], +m[1]) : s; }  // dd/MM/yyyy HH:mm:ss -> tanpa jam

async function cetakPDF(p, foto, win, ttd) { // win = tab kosong yang sudah dibuka saat tombol diklik (agar tidak diblokir pop-up)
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
  d.setFontSize(8); d.text('TAHUN PELAJARAN 2027/2028', 103, 59.5, { align: 'center' });

  // isi
  const B = 'band', S = { sub: 1 };
  const rows = [
    [B], ['1', 'Nomor Pendaftaran Online', p.no, { b: 1 }], [B],
    ['2', 'Nama Lengkap', up(p.nama)], ['3', 'Tempat Lahir', up(p.tempat_lahir)],
    ['4', 'Tanggal Lahir', lahirIndo(p.tgl_lahir)], ['5', 'Jenis Kelamin', p.jk], ['6', 'Golongan Darah', p.gol_darah],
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
  d.setFont('helvetica', 'normal'); d.text('Ungaran, ' + daftarIndo(p.waktu), 124, y + 2); d.text('Calon Peserta Didik,', 124, y + 6.2);
  if (ttd) { try { d.addImage(ttd, 'PNG', 124, y + 8.5, 54, 18); } catch (er) { console.warn('Tanda tangan gagal dipasang:', er.message); } } // tanda tangan digital, di atas nama
  d.setLineWidth(0.3); d.rect(37, y, 24, 32);
  if (foto) { try { d.addImage(foto, /png/.test(foto.slice(0, 20)) ? 'PNG' : 'JPEG', 37, y, 24, 32); } catch (_) {} }
  d.setFont('helvetica', 'bold'); const nm = up(p.nama), ny = y + 30;
  d.text(nm, 124, ny); d.line(124, ny + 0.8, 124 + d.getTextWidth(nm), ny + 0.8);

  const fname = `CETAK_SPMB_2027_2028_SMK_WP___${p.no}__${up(p.nama).replace(/[^A-Z0-9]+/g, '_')}.pdf`;
  d.setProperties({ title: `Formulir SPMB ${p.no} - ${p.nama}` });
  const url = d.output('bloburl'); // dibuka di tab baru; cetak lewat Ctrl+P atau tombol cetak penampil PDF
  if (win && !win.closed) win.location.href = url;
  else if (!window.open(url, '_blank')) d.save(fname); // pop-up diblokir: unduh saja
}

