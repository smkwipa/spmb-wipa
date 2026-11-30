$("#formDaftar")?.addEventListener("submit", async e => {
  e.preventDefault();
  const btn = $("#btnDaftar");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Mengunggah berkas…";
  }

  try {
    const fd = new FormData(e.currentTarget);
    const [kk, akta, rapor, foto] = await Promise.all([
      fileToBase64(fd.get("fileKK")),
      fileToBase64(fd.get("fileAkta")),
      fileToBase64(fd.get("fileRapor")),
      fileToBase64(fd.get("fileFoto"))
    ]);

    const payload = {
      nama: fd.get("nama"),
      tempatLahir: fd.get("tempatLahir"),
      tanggalLahir: fd.get("tanggalLahir"),
      jenisKelamin: fd.get("jenisKelamin"),
      golonganDarah: fd.get("golonganDarah") || "Tidak Tahu",
      asalSekolah: fd.get("asalSekolah"),
      nisn: fd.get("nisn"),
      agama: fd.get("agama"),
      nkk: fd.get("nkk"),
      nik: fd.get("nik"),
      nilaiRata: fd.get("nilaiRata"),
      alamat: fd.get("alamat"),
      namaAyah: fd.get("namaAyah"),
      pekerjaanAyah: fd.get("pekerjaanAyah"),
      namaIbu: fd.get("namaIbu"),
      pekerjaanIbu: fd.get("pekerjaanIbu"),
      alamatOrtu: fd.get("alamatOrtu") || fd.get("alamat"),
      jurusan1: fd.get("jurusan1"),
      jurusan2: fd.get("jurusan2"),
      hp: fd.get("hp"),
      hpOrtu: fd.get("hpOrtu"),
      hpLain: fd.get("hpLain"),
      email: fd.get("email"),
      rekomendasi: fd.get("rekomendasi"),
      infoSiswaWp: fd.get("infoSiswaWp"),
      files: { kk, akta, rapor, foto },
      setuju: fd.get("setuju") === "on"
    };

    const r = await fetch("/api/daftar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw new Error(j.pesan || "Pendaftaran gagal dikirim");

    lastDaftar = {
      nomor: j.nomor,
      nisn: payload.nisn,
      nama: payload.nama,
      jurusan1: namaJurusan(payload.jurusan1),
      jurusan2: payload.jurusan2 ? namaJurusan(payload.jurusan2) : ""
    };

    localStorage.setItem("spmb_last_daftar", JSON.stringify(lastDaftar));
    tampilkanTiketPermanen(lastDaftar);

    toast(`Pendaftaran berhasil! ID: ${j.nomor} 🎉`);
    muatInfo();
    muatKlasemen();
  } catch (err) {
    toast(err.message, "err");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Kirim Pendaftaran 🚀";
    }
  }
});