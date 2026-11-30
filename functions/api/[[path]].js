const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const tgl = s => { const d = new Date(s); return isNaN(d) ? s : d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }); };
const stClass = { "Menunggu Verifikasi": "st-wait", "Terverifikasi": "st-verify", "Diterima": "st-ok", "Ditolak": "st-no" };
let token = sessionStorage.getItem("spmbToken") || "";
let DATA = [];
let JUR = [];
let STATUS = ["Menunggu Verifikasi", "Terverifikasi", "Diterima", "Ditolak"];

async function api(url, opt = {}) {
  const r = await fetch(url, {
    ...opt,
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token, ...(opt.headers || {}) }
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { keluar(false); throw new Error(j.pesan || "Sesi habis, login ulang"); }
  if (!r.ok || j.ok === false) throw new Error(j.pesan || "Terjadi kesalahan");
  return j;
}

function tampilDash() {
  $("#loginView").hidden = true;
  $("#dashView").hidden = false;
  muatData();
}

function keluar(pesan = true) {
  token = "";
  sessionStorage.removeItem("spmbToken");
  $("#dashView").hidden = true;
  $("#loginView").hidden = false;
  if (pesan) toast("Sudah keluar dari panel admin");
}

$("#formLogin").addEventListener("submit", async e => {
  e.preventDefault();
  try {
    const r = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: $("#adminPass").value })
    });
    const j = await r.json();
    if (!r.ok || !j.ok) throw new Error(j.pesan || "Login gagal");
    token = j.token;
    sessionStorage.setItem("spmbToken", token);
    $("#adminPass").value = "";
    tampilDash();
    toast("Selamat datang, admin 👋");
  } catch (err) {
    toast(err.message, "err");
  }
});

async function muatData() {
  try {
    const j = await api("/api/admin/pendaftar");
    DATA = (j.data || []).map(p => ({ ...p, id: p.id || p.nomor }));
    JUR = j.jurusan || [];
    STATUS = j.statusList || STATUS;
    const fj = $("#fJurusan");
    if (fj.options.length <= 1) JUR.forEach(x => fj.add(new Option(x.kode + " — " + x.nama, x.kode)));
    render();
  } catch (err) {
    toast(err.message, "err");
  }
}

function render() {
  const q = $("#q").value.toLowerCase();
  const fs = $("#fStatus").value;
  const fj = $("#fJurusan").value;
  const rows = DATA.filter(p =>
    (!fs || p.status === fs) &&
    (!fj || p.jurusan1 === fj || p.jurusan2 === fj) &&
    (!q || [p.nama, p.nomor, p.nisn, p.asalSekolah].join(" ").toLowerCase().includes(q))
  );
  $("#adminStats").innerHTML = [["Total", DATA.length], ...STATUS.map(s => [s, DATA.filter(p => p.status === s).length])]
    .map(([k, v]) => `<div class="stat"><b>${v}</b><span>${esc(k)}</span></div>`).join("");
  $("#tbody").innerHTML = rows.length ? rows.map(p => {
    const rowId = esc(p.id || p.nomor || p.nisn || "");
    return `
    <tr data-id="${rowId}">
      <td class="mono">${esc(p.nomor)}</td>
      <td><b>${esc(p.nama)}</b><br><small>${esc(p.asalSekolah)}</small></td>
      <td class="mono">${esc(p.nisn)}</td>
      <td><span class="chip">${esc(p.jurusan1)}</span>${p.jurusan2 ? `<span class="chip">${esc(p.jurusan2)}</span>` : ""}</td>
      <td>${esc(p.hp)}</td>
      <td><select class="st-select ${stClass[p.status] || ""}" data-id="${rowId}">${STATUS.map(s => `<option${s === p.status ? " selected" : ""}>${esc(s)}</option>`).join("")}</select></td>
      <td>
        <div style="display:flex;gap:6px;align-items:center;">
          <button class="icon-btn" data-print="${rowId}" title="Cetak Formulir PDF" type="button" style="background:rgba(10,132,255,0.14);color:#0a6cff;">🖨️</button>
          <button class="icon-btn" data-del="${rowId}" title="Hapus" type="button">🗑</button>
        </div>
      </td>
    </tr>`;
  }).join("") : `<tr><td colspan="7" class="empty">Belum ada data yang cocok.</td></tr>`;
  $("#dashInfo").textContent = `Menampilkan ${rows.length} dari ${DATA.length} pendaftar · klik baris untuk detail lengkap.`;
}

$("#q").addEventListener("input", render);
$("#fStatus").addEventListener("change", render);
$("#fJurusan").addEventListener("change", render);
$("#btnRefresh").addEventListener("click", muatData);
$("#btnLogout").addEventListener("click", () => keluar());

$("#tbody").addEventListener("click", async e => {
  const printBtn = e.target.closest("[data-print]");
  if (printBtn) {
    e.stopPropagation();
    const id = printBtn.dataset.print;
    const p = DATA.find(x => String(x.id || x.nomor || x.nisn) === String(id));
    if (!p) return toast("Data pendaftar tidak ditemukan", "err");
    cetakFormulirPDF(p);
    return;
  }

  const del = e.target.closest("[data-del]");
  if (del) {
    e.stopPropagation();
    const id = del.dataset.del;
    if (!id || id === "undefined") return toast("ID pendaftar tidak valid", "err");
    const p = DATA.find(x => String(x.id || x.nomor || x.nisn) === String(id));
    const label = p ? `${p.nama} (${p.nomor})` : id;
    if (!confirm(`Hapus data ${label}?`)) return;
    try {
      await api("/api/admin/pendaftar/" + encodeURIComponent(id), { method: "DELETE" });
      toast("Data dihapus");
      muatData();
    } catch (err) {
      toast(err.message, "err");
    }
    return;
  }

  if (e.target.closest("select")) return;
  const tr = e.target.closest("tr[data-id]");
  if (tr) detail(tr.dataset.id);
});

$("#tbody").addEventListener("change", async e => {
  const sel = e.target.closest(".st-select");
  if (!sel) return;
  try {
    await api("/api/admin/pendaftar/" + encodeURIComponent(sel.dataset.id), { method: "PATCH", body: JSON.stringify({ status: sel.value }) });
    const p = DATA.find(x => String(x.id || x.nomor) === String(sel.dataset.id));
    if (p) p.status = sel.value;
    render();
    toast("Status diperbarui");
  } catch (err) {
    toast(err.message, "err");
    muatData();
  }
});

function formatTanggalIndoShort(str) {
  if (!str) return "";
  const m = String(str).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return String(str);
}

function formatWaktuCetak(str) {
  if (!str) return "";
  const m = String(str).match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}:\d{2}:\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]} ${m[4]}`;
  return String(str);
}

function cetakFormulirPDF(p) {
  const nj = k => (JUR.find(j => j.kode === k) || {}).nama || k || "";
  const val = (v, fb = "") => (v !== undefined && v !== null && String(v).trim() !== "" ? String(v).trim() : fb);

  const noDaftar = val(p.nomor);
  const nama = val(p.nama).toUpperCase();
  const tempatLahir = val(p.tempatLahir).toUpperCase();
  const tanggalLahir = formatTanggalIndoShort(val(p.tanggalLahir));
  const jk = p.jenisKelamin === "L" ? "LAKI-LAKI" : (p.jenisKelamin === "P" ? "PEREMPUAN" : val(p.jenisKelamin).toUpperCase());
  const golDarah = val(p.golonganDarah, "Tidak Tahu");
  const asalSekolah = val(p.asalSekolah).toUpperCase();
  const nisn = val(p.nisn);
  const agama = val(p.agama).toUpperCase();
  const nkk = val(p.nkk);
  const nik = val(p.nik);
  const alamat = val(p.alamat).toUpperCase();
  const namaAyah = val(p.namaAyah);
  const kerjaAyah = val(p.pekerjaanAyah).toUpperCase();
  const namaIbu = val(p.namaIbu);
  const kerjaIbu = val(p.pekerjaanIbu).toUpperCase();
  const alamatOrtu = val(p.alamatOrtu || p.alamat);

  // Bagian Wali (17.1 - 17.4) tetap utuh pada hasil cetak PDF
  const namaWali = val(p.namaWali);
  const kerjaWali = val(p.pekerjaanWali);
  const hubWali = val(p.hubunganWali);
  const alamatWali = val(p.alamatWali);

  const j1 = nj(p.jurusan1).toUpperCase();
  const j2 = p.jurusan2 ? nj(p.jurusan2).toUpperCase() : "";
  const minatJurusan = j2 ? `${j1} / ${j2}` : j1;

  const hpSiswa = val(p.hp);
  const hpOrtu = val(p.hpOrtu);
  const hpLain = val(p.hpLain);
  const rekomendasi = val(p.rekomendasi);
  const infoSiswaWp = val(p.infoSiswaWp);
  const waktuDaftar = formatWaktuCetak(val(p.createdAt));

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>CETAK SPMB 2027_2028 SMK WP __${noDaftar}__${nama}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm 14mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 9.6pt; color: #000; line-height: 1.32; }
    .kop { display: flex; align-items: center; border-bottom: 3px double #000; padding-bottom: 6px; margin-bottom: 8px; }
    .kop-text { flex: 1; text-align: center; }
    .kop-text .yayasan { font-size: 10.5pt; font-weight: bold; }
    .kop-text .sekolah { font-size: 14.5pt; font-weight: bold; }
    .kop-text .prodi { font-size: 8pt; margin-top: 2px; }
    .kop-text .alamat { font-size: 8pt; margin-top: 2px; }
    .judul { text-align: center; font-weight: bold; font-size: 10.8pt; margin: 8px 0 10px; line-height: 1.35; }
    table.form-table { width: 100%; border-collapse: collapse; }
    table.form-table td { padding: 1.8px 4px; vertical-align: top; font-size: 9.5pt; }
    .no { width: 30px; }
    .lbl { width: 245px; }
    .sep { width: 12px; text-align: center; }
    .sub { padding-left: 16px; }
    .ttd-wrap { margin-top: 18px; display: flex; justify-content: flex-end; }
    .ttd-box { width: 260px; text-align: center; font-size: 9.5pt; }
    .ttd-space { height: 52px; }
    .ttd-nama { font-weight: bold; text-decoration: underline; }
  </style>
</head>
<body>
  <div class="kop">
    <div class="kop-text">
      <div class="yayasan">YAYASAN WIYATA WIDYA PRAJA UNGARAN</div>
      <div class="sekolah">SMK WIDYA PRAJA UNGARAN</div>
      <div class="prodi">
        Program Keahlian: 1) Manajemen Perkantoran dan Layanan Bisnis; 2) Akuntansi dan Keuangan Lembaga;<br>
        3) Busana; 4) Kuliner; 5) Teknik Otomotif; 6) Desain Komunikasi Visual
      </div>
      <div class="alamat">
        Jl. Jend. Gatot Subroto 63, Ungaran 50517, Telp./Fax.: (024) 6923124,<br>
        Website : www.smkwidyapraja.sch.id; E.mail: smk.wpung@yahoo.co.id; Facebook: smk widya praja ungaran
      </div>
    </div>
  </div>

  <div class="judul">
    FORMULIR PENDAFTARAN SISTEM PENERIMAAN MURID BARU<br>
    TAHUN PELAJARAN 2027/2028
  </div>

  <table class="form-table">
    <tr><td class="no">1.</td><td class="lbl">Nomor Pendaftaran Online</td><td class="sep">:</td><td><strong>${esc(noDaftar)}</strong></td></tr>
    <tr><td class="no">2.</td><td class="lbl">Nama Lengkap</td><td class="sep">:</td><td>${esc(nama)}</td></tr>
    <tr><td class="no">3.</td><td class="lbl">Tempat Lahir</td><td class="sep">:</td><td>${esc(tempatLahir)}</td></tr>
    <tr><td class="no">4.</td><td class="lbl">Tanggal Lahir</td><td class="sep">:</td><td>${esc(tanggalLahir)}</td></tr>
    <tr><td class="no">5.</td><td class="lbl">Jenis Kelamin</td><td class="sep">:</td><td>${esc(jk)}</td></tr>
    <tr><td class="no">6.</td><td class="lbl">Golongan Darah</td><td class="sep">:</td><td>${esc(golDarah)}</td></tr>
    <tr><td class="no">7.</td><td class="lbl">Asal Sekolah</td><td class="sep">:</td><td></td></tr>
    <tr><td class="no"></td><td class="lbl sub">7.1 SMP/MTs</td><td class="sep">:</td><td>${esc(asalSekolah)}</td></tr>
    <tr><td class="no"></td><td class="lbl sub">7.2 NISN</td><td class="sep">:</td><td>${esc(nisn)}</td></tr>
    <tr><td class="no">8.</td><td class="lbl">Agama</td><td class="sep">:</td><td>${esc(agama)}</td></tr>
    <tr><td class="no">9.</td><td class="lbl">Nomor Kartu Keluarga (NKK)</td><td class="sep">:</td><td>${esc(nkk)}</td></tr>
    <tr><td class="no">10.</td><td class="lbl">Nomor Induk Keluarga (NIK)</td><td class="sep">:</td><td>${esc(nik)}</td></tr>
    <tr><td class="no">11.</td><td class="lbl">Alamat Calon Peserta</td><td class="sep">:</td><td>${esc(alamat)}</td></tr>
    <tr><td class="no">12.</td><td class="lbl">Nama Ayah</td><td class="sep">:</td><td>${esc(namaAyah)}</td></tr>
    <tr><td class="no">13.</td><td class="lbl">Pekerjaan Ayah</td><td class="sep">:</td><td>${esc(kerjaAyah)}</td></tr>
    <tr><td class="no">14.</td><td class="lbl">Nama Ibu</td><td class="sep">:</td><td>${esc(namaIbu)}</td></tr>
    <tr><td class="no">15.</td><td class="lbl">Pekerjaan Ibu</td><td class="sep">:</td><td>${esc(kerjaIbu)}</td></tr>
    <tr><td class="no">16.</td><td class="lbl">Alamat Orang Tua</td><td class="sep">:</td><td>${esc(alamatOrtu)}</td></tr>
    <tr><td class="no">17.</td><td class="lbl">Apabila Calon Siswa Ikut Wali</td><td class="sep">:</td><td></td></tr>
    <tr><td class="no"></td><td class="lbl sub">17.1 Nama Wali</td><td class="sep">:</td><td>${esc(namaWali)}</td></tr>
    <tr><td class="no"></td><td class="lbl sub">17.2 Pekerjaan Wali</td><td class="sep">:</td><td>${esc(kerjaWali)}</td></tr>
    <tr><td class="no"></td><td class="lbl sub">17.3 Hubungan dengan Wali</td><td class="sep">:</td><td>${esc(hubWali)}</td></tr>
    <tr><td class="no"></td><td class="lbl sub">17.4 Alamat Wali</td><td class="sep">:</td><td>${esc(alamatWali)}</td></tr>
    <tr><td class="no">18.</td><td class="lbl">Minat ke Program Keahlian</td><td class="sep">:</td><td><strong>${esc(minatJurusan)}</strong></td></tr>
    <tr><td class="no">19.</td><td class="lbl">No. Telepon/HP/ Siswa</td><td class="sep">:</td><td>${esc(hpSiswa)}</td></tr>
    <tr><td class="no">20.</td><td class="lbl">No. Telepon/HP/ Orangtua/Wali</td><td class="sep">:</td><td>${esc(hpOrtu)}</td></tr>
    <tr><td class="no">21.</td><td class="lbl">No. Telepon/HP/Lainnya</td><td class="sep">:</td><td>${esc(hpLain)}</td></tr>
    <tr><td class="no">22.</td><td class="lbl">Rekomendasi dari</td><td class="sep">:</td><td>${esc(rekomendasi)}</td></tr>
    <tr><td class="no">23.</td><td class="lbl">Informasi dari Siswa/i SMK WP</td><td class="sep">:</td><td>${esc(infoSiswaWp)}</td></tr>
  </table>

  <div class="ttd-wrap">
    <div class="ttd-box">
      <div>Ungaran, ${esc(waktuDaftar)}</div>
      <div>Calon Peserta Didik,</div>
      <div class="ttd-space"></div>
      <div class="ttd-nama">${esc(nama)}</div>
    </div>
  </div>

  <script>
    window.onload = function() { window.print(); };
  </script>
</body>
</html>`;

  const win = window.open("", "_blank", "width=900,height=1100");
  if (!win) {
    toast("Izinkan pop-up browser untuk mencetak PDF", "err");
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}

function detail(id) {
  const p = DATA.find(x => String(x.id || x.nomor) === String(id));
  if (!p) return;
  const nj = k => (JUR.find(j => j.kode === k) || {}).nama || k || "-";
  const rows = [
    ["Nomor", p.nomor], ["Status", p.status], ["Nama", p.nama], ["NISN", p.nisn],
    ["NKK", p.nkk || "-"], ["NIK", p.nik], ["Agama", p.agama || "-"],
    ["Gol. Darah", p.golonganDarah || "Tidak Tahu"],
    ["Nilai Rata-rata", p.nilaiRata || "-"],
    ["TTL", p.tempatLahir + ", " + tgl(p.tanggalLahir)],
    ["Jenis Kelamin", p.jenisKelamin === "L" ? "Laki-laki" : "Perempuan"],
    ["Asal Sekolah", p.asalSekolah], ["Jurusan 1", nj(p.jurusan1)],
    ["Jurusan 2", p.jurusan2 ? nj(p.jurusan2) : "-"],
    ["Alamat Siswa", p.alamat], ["Alamat Ortu", p.alamatOrtu || "-"],
    ["Ayah", `${p.namaAyah || "-"} (${p.pekerjaanAyah || "-"})`],
    ["Ibu", `${p.namaIbu || "-"} (${p.pekerjaanIbu || "-"})`],
    ["HP/WA Siswa", p.hp], ["HP/WA Ortu", p.hpOrtu], ["HP Lainnya", p.hpLain || "-"],
    ["Email", p.email || "-"], ["Rekomendasi", p.rekomendasi || "-"],
    ["Info Siswa WP", p.infoSiswaWp || "-"],
    ["Waktu Daftar", new Date(p.createdAt).toLocaleString("id-ID")]
  ];
  const berkasHtml = `
    <div class="info-row">
      <span class="k">Berkas & Folder</span>
      <span class="v" style="display:flex;gap:6px;flex-wrap:wrap;">
        ${p.linkKK ? `<a class="btn ghost small" href="${esc(p.linkKK)}" target="_blank" rel="noopener">📄 KK</a>` : ""}
        ${p.linkAkta ? `<a class="btn ghost small" href="${esc(p.linkAkta)}" target="_blank" rel="noopener">📄 Akta</a>` : ""}
        ${p.linkRapor ? `<a class="btn ghost small" href="${esc(p.linkRapor)}" target="_blank" rel="noopener">📄 Rapor</a>` : ""}
        ${p.linkFoto ? `<a class="btn ghost small" href="${esc(p.linkFoto)}" target="_blank" rel="noopener">🖼️ Foto</a>` : ""}
        ${p.linkFolder ? `<a class="btn primary small" href="${esc(p.linkFolder)}" target="_blank" rel="noopener">📁 Folder</a>` : ""}
        <button class="btn ghost small" type="button" onclick="cetakFormulirPDF(DATA.find(x => String(x.id || x.nomor) === '${esc(p.id || p.nomor)}'))">🖨️ Cetak PDF</button>
      </span>
    </div>
  `;
  $("#modalBody").innerHTML = rows.map(([k, v]) => `<div class="info-row"><span class="k">${esc(k)}</span><span class="v">${esc(v)}</span></div>`).join("") + berkasHtml;
  $("#overlay").hidden = false;
}

$("#modalClose").addEventListener("click", () => $("#overlay").hidden = true);
$("#overlay").addEventListener("click", e => { if (e.target === e.currentTarget) e.currentTarget.hidden = true; });
document.addEventListener("keydown", e => { if (e.key === "Escape") $("#overlay").hidden = true; });

$("#btnCsv").addEventListener("click", () => {
  const head = ["Nomor", "Nama", "NISN", "NKK", "NIK", "Agama", "GolDarah", "NilaiRata", "TempatLahir", "TanggalLahir", "JK", "AsalSekolah", "Alamat", "AlamatOrtu", "NamaAyah", "PekerjaanAyah", "NamaIbu", "PekerjaanIbu", "HP", "HPortu", "HPLain", "Email", "Rekomendasi", "InfoSiswaWP", "Jurusan1", "Jurusan2", "Status", "WaktuDaftar"];
  const baris = DATA.map(p => [p.nomor, p.nama, p.nisn, p.nkk, p.nik, p.agama, p.golonganDarah, p.nilaiRata, p.tempatLahir, p.tanggalLahir, p.jenisKelamin, p.asalSekolah, p.alamat, p.alamatOrtu, p.namaAyah, p.pekerjaanAyah, p.namaIbu, p.pekerjaanIbu, p.hp, p.hpOrtu, p.hpLain, p.email, p.rekomendasi, p.infoSiswaWp, p.jurusan1, p.jurusan2, p.status, p.createdAt]);
  const csv = "\uFEFF" + [head, ...baris].map(r => r.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = "pendaftar-spmb.csv";
  a.click();
  URL.revokeObjectURL(a.href);
  toast("CSV diunduh ⬇️");
});

if (token) tampilDash();