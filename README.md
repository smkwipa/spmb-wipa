# SPMB SMK Widya Praja Ungaran 2026/2027

Website statis di Cloudflare Pages, API perantara lewat Pages Function, backend Google Apps Script (data di Google Sheets, berkas di Google Drive).

```
spmb-wipa/                      <- isi repo GitHub (root)
├── apps-script/
│   └── Code.gs                 Backend: ditempel di Google Apps Script, bukan di-deploy ke Cloudflare
├── functions/
│   └── api/
│       └── [[path]].js         Cloudflare Pages Function: meneruskan /api/* ke Apps Script
├── public/                     <- Build output directory Cloudflare Pages
│   ├── assets/                 logo.png (website dan PDF), 1-4.jpeg (poster/brosur beranda), kontak.jpeg, thumb/ (versi kecil galeri)
│   ├── css/
│   │   ├── style.css           Tampilan website publik
│   │   └── admin.css           Tema Panel Admin (kaca hijau-teal)
│   ├── js/
│   │   ├── app.js              Website publik: klasemen, formulir, cek status, ID permanen, hapus data
│   │   ├── admin.js            Panel admin: login, verifikasi, hapus, tombol cetak PDF
│   │   └── pdf.js              Pembuat PDF formulir (jsPDF), dipakai website dan admin
│   ├── admin.html              Halaman Panel Admin
│   └── index.html              Beranda, Jurusan, Klasemen, Daftar, Cek Status, Kontak
└── README.md
```

Alur: browser -> `/api/rpc` (Pages Function) -> Apps Script -> Sheets + Drive.

## Urutan pemasangan
1. **Apps Script.** Buat Google Sheet, buka Extensions > Apps Script, tempel `apps-script/Code.gs`.
   - Project Settings > Script Properties: isi `ADMIN_USER` dan `ADMIN_PASS`. Jika project dibuat langsung dari script.google.com (bukan dari menu Extensions di Sheet), isi juga `SHEET_ID` (ID Google Sheet, bagian di antara `/d/` dan `/edit` pada URL Sheet).
   - Services (+) > Drive API > Add (agar folder terhapus permanen, bukan masuk Sampah).
   - Deploy > New deployment > Web app: Execute as **Me**, access **Anyone**. Salin URL berakhiran `/exec`.
2. **GitHub.** Upload seluruh isi folder ini ke `https://github.com/smkwipa/spmb-wipa` (branch utama).
3. **Cloudflare Pages.** Framework preset **None**, Build command **kosong**, Build output directory **`public`**.
   Folder `functions/` di root repo terbaca otomatis.
4. **Variabel (wajib).** Cloudflare Pages > Settings > Variables and Secrets: tambah variabel `APPS_SCRIPT_URL` (nama `GAS_URL` juga dibaca, salah satu cukup) berisi URL `/exec` dari langkah 1 (Production dan Preview).
   Variabel baru hanya terbaca setelah deploy ulang: Deployments > deployment terbaru > Retry deployment (atau push commit baru).
   Cek: buka `https://<domain>/api/rpc`. Harus muncul `APPS_SCRIPT_URL_terisi: true`. Cek juga URL `/exec` langsung di browser, harus tampil teks "API SPMB aktif, versi ...". Setelah memperbarui `Code.gs`, buka URL ini lagi dan pastikan nomor versinya berubah; jika tidak, deployment belum diperbarui.
   `API_SECRET` (opsional, disarankan): isi dengan nilai yang sama di Cloudflare dan di Script Properties Apps Script. Dengan ini Apps Script menolak panggilan langsung yang tidak lewat website.
   `ADMIN_USER` dan `ADMIN_PASS` dibaca dari Script Properties Apps Script. Variabel dengan nama yang sama di Cloudflare tidak dipakai.
5. Buka `https://<domain>/` untuk website dan `https://<domain>/admin.html` untuk panel admin.

Uji lokal: `npx wrangler pages dev public` dengan file `.dev.vars` berisi `APPS_SCRIPT_URL=...`.
Setelah mengubah `Code.gs`: Deploy > Manage deployments > ikon pensil > Version: **New version** > Deploy. URL `/exec` tetap sama, jadi Cloudflare tidak perlu diubah. Memakai **New deployment** menghasilkan URL baru: ganti `GAS_URL`/`APPS_SCRIPT_URL` di Cloudflare lalu Retry deployment.

## Folder Drive, ID pendaftar, dan hapus data
- Setiap pendaftar otomatis dibuatkan subfolder di Drive bernama `SPMB0004 - NAMA PENDAFTAR`, berisi semua berkas yang ia unggah.
- Setelah mendaftar, ID tampil permanen di header (disimpan di browser perangkat itu) dan hilang otomatis jika datanya dihapus. Di perangkat lain, gunakan Cek Status.
- **Hapus oleh admin:** tombol Hapus di Panel Admin. **Hapus oleh pendaftar:** Cek Status (nomor/NISN + tanggal lahir), lalu **Cetak PDF** (formulir sendiri, dibuka di tab baru) atau Hapus pendaftaran saya.
- Hapus menghilangkan baris di Google Sheets dan folder Drive beserta isinya. Nomor pendaftaran = nomor terbesar yang ada + 1, jadi jika semua data dihapus, penomoran mulai lagi dari SPMB0001.
- Cek Status dan hapus data bisa memakai nomor pendaftaran atau NISN (10 digit, opsional), selalu bersama tanggal lahir.

## Format berkas, tanda tangan digital, dan unduh data
- Berkas hanya **PDF atau JPG** (pas foto: JPG). Server memeriksa isi file yang sebenarnya, bukan hanya nama/labelnya. Foto JPG yang lebih dari sekitar 1,4 MB (misal dari kamera HP) diperkecil otomatis di browser agar muat 2 MB. PDF tidak bisa diperkecil otomatis.
- **Tanda tangan digital**: digambar pendaftar di kotak pada formulir (wajib), disimpan sebagai `NOMOR_ttd.png` di folder Drive pendaftar, dan dicetak di atas nama pada PDF formulir.
- **Unduh data** (Panel Admin): pilih "Semua peserta" atau satu jurusan, lalu klik **Unduh Excel**. Hasilnya file `.xlsx` berisi seluruh data peserta, nilai, peringkat, status, dan tautan berkas, diurutkan per jurusan lalu peringkat.
- Kolom baru di Google Sheet (mis. `f_ttd`) ditambahkan otomatis di ujung tab `Pendaftar`; data lama tetap aman.

## Poster, foto kontak, dan tema admin
- Beranda menampilkan galeri poster/brosur dari `public/assets/1.jpeg` sampai `4.jpeg` (ketuk untuk memperbesar). Versi kecilnya ada di `assets/thumb/`; jika Anda mengganti gambar, buat ulang thumbnail dengan nama yang sama.
- Halaman Kontak memakai `assets/kontak.jpeg` dan nomor Bu Ida dan Bu Linda (ubah di `index.html`, bagian `#kontak`).
- Panel Admin memakai tema gelap bergaya kaca dengan sidebar, kartu statistik, dan kuota per jurusan. Semua warnanya ada di bagian atas `css/admin.css`.

## Memperbarui file situs
Tag `<script>` dan stylesheet di `index.html` dan `admin.html` memakai `?v=tanggal` (mis. `js/pdf.js?v=2026-12-27`). Setiap mengubah file JS/CSS, ganti tanggalnya agar browser tidak memakai file lama dari cache.

## Memeriksa versi
Footer situs (`index.html` dan `admin.html`) menampilkan `Situs <versi> · Server <versi>`. Jika tertulis **Server LAMA, belum diperbarui**, Apps Script yang dilayani lewat `GAS_URL` belum memakai `Code.gs` terbaru (buat **New version** pada deployment yang URL-nya dipakai di Cloudflare).

## Aturan klasemen
- Pendaftar mengisi satu angka: rata-rata nilai rapor semester 1 sampai 5, yaitu angka pada baris RATA-RATA di Surat Keterangan Nilai Rapor (0 sampai 100, 2 desimal). Angka ini menjadi nilai peringkat.
- Berkas wajib: pas foto, Surat Keterangan Nilai Rapor (satu file), Kartu Keluarga, akta kelahiran. Berkas opsional: kartu penerima bantuan (KIP/PKH/KKS), sertifikat prestasi, hasil TKA.
- Nilai TKA (opsional) hanya dicatat dan tampil di Panel Admin serta Cek Status. **Peringkat klasemen tetap memakai rata-rata nilai rapor.** Jika sekolah menetapkan bobot TKA, rumusnya perlu ditambahkan di `Code.gs` (fungsi `ranking`).
- Jika struktur tab `Pendaftar` berubah antar versi: tab yang masih kosong diperbarui otomatis, tab yang sudah berisi data uji perlu dihapus (dibuat ulang otomatis).
- Peringkat per jurusan pilihan: nilai tertinggi di atas; nilai sama, yang mendaftar lebih dulu di atas.
- Peserta di atas nomor kuota tidak tampil di klasemen, dan bisa masuk lagi jika ada yang bergeser atau ditolak. Peserta berstatus **Ditolak** tidak dihitung.
- Kuota diubah di konstanta `JUR` pada `Code.gs`.

## Catatan keamanan
- URL Apps Script hanya ada di variabel Cloudflare. Password admin hanya ada di Script Properties. Sesi admin berlaku 6 jam.
- Tautan berkas di panel admin hanya bisa dibuka oleh akun Google pemilik folder Drive.
- Klasemen publik menampilkan nama, asal sekolah, dan nilai. NIK, KK, dan nomor HP tidak ditampilkan.
