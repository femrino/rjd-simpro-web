/**
 * ============================================================
 * SIMPRO -- simpro-spk
 * ============================================================
 * Halaman LANTAI PRODUKSI (produksi.html; URL lama spk.html masih dilayani).
 *
 * Semula halaman ini cuma soal SPK per line, lalu tumbuh jadi tempat mencatat
 * SELURUH pergerakan barang di lantai: hasil cutting, pembagian ke line,
 * setoran balik ke finishing, konfirmasi terima, dan riwayat/koreksi. Nama
 * "SPK" sudah tidak mewakili -- SPK kini cuma salah satu keluaran dari tab
 * "Loading" (data-tab tetap "bagi" -- nama teknis tidak diubah).
 *
 * Nama file (simpro-spk.js) SENGAJA tidak ikut diganti: mengganti nama file
 * berarti semua tag CDN lama menunjuk file yang hilang, dan itu risiko yang
 * tidak sepadan dengan kerapian nama.
 *
 * Menjawab satu urutan kerja yang selama ini tidak punya tempat di sistem:
 * setelah cutting selesai, potongan dibagi ke beberapa line jahit -- lalu tiap
 * line perlu SPK yang memuat JATAHNYA SENDIRI, bukan qty PO penuh.
 *
 * Sebelum ini SPK yang beredar di lantai selalu memuat qty PO penuh, jadi
 * penjahit membaca angka yang bukan jatahnya, dan output per line tidak punya
 * pembanding sama sekali.
 *
 * SENGAJA HALAMAN TERSENDIRI, bukan tab di Daftar Order: ini alur PRODUKSI.
 * Kepala produksi bisa membukanya tanpa melihat data harga & daftar order
 * lengkap. Pola sama dengan qc.html.
 *
 * TAB SENGAJA TIDAK BERNOMOR. Penomoran cocok untuk wizard -- langkah
 * berurutan yang dilalui SATU orang dalam SATU sesi. Halaman ini bukan itu:
 * lima tabnya adalah lima pintu untuk lima momen & peran berbeda (cutting,
 * kepala produksi, finishing, kepala line, siapa pun yang mengoreksi). Tidak
 * ada yang melalui 1-2-3-4 berurutan, dan nomor justru menyiratkan "harus
 * mulai dari 1". Urutan kiri-ke-kanan sudah cukup menunjukkan alurnya.
 *
 * SESI LOGIN DIPAKAI BERSAMA dengan Dashboard, Daftar Order, Pengiriman,
 * Invoice (localStorage "db_session").
 *
 * DIMUAT DI : produksi.html (dan spk.html, URL lama)
 * URUTAN    : simpro-global.js WAJIB lebih dulu.
 *
 * JANGAN diunggah ke Apps Script. Ini kode BROWSER, bukan server.
 */

const SP_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const SP_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";

let SP_ID_TOKEN = null;
// v383: sambungan modal Edit Order (komponen bersama di simpro-global.js, dipakai tab Orderan Berjalan).
// idToken lewat FUNGSI: SP_ID_TOKEN `let` yang terisi sesudah login. sesudahSimpan memuat ulang daftar PO
// (yang ikut merender ulang tab Orderan) dan MEMBUANG Detail Order yang tersimpan -- data yang baru diubah
// tidak boleh tampil basi (aturan 'snapshot tidak boleh tampil sesudah tulis').
if (typeof rjdEditPOPasang === "function") rjdEditPOPasang({
  apiUrl: SP_API_URL, idToken: function () { return SP_ID_TOKEN; },
  sesudahSimpan: function () {
    window.SP_DETAIL = null; window.SP_DETAIL_PO = null;
    if (typeof hbBasi_ === "function") hbBasi_();   // Rincian, Kiriman, Laporan di tab Order ikut dibaca ulang
    if (typeof spMuatDaftarPO === "function") spMuatDaftarPO();
    if (window.SP_TAB === "detailorder" && typeof spMuatDetailOrder_ === "function") spMuatDetailOrder_();
  }
});

function spShow(id) {
  ["sp-login-box", "sp-loading", "sp-isi"].forEach(function (x) {
    const el = document.getElementById(x);
    if (el) el.classList.add("hidden");
  });
  const t = document.getElementById(id);
  if (t) t.classList.remove("hidden");
}

function spBacaSesi_() {
  try {
    const raw = localStorage.getItem("db_session");
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data.exp || data.exp * 1000 <= Date.now()) return null;
    return data.token;
  } catch (e) { return null; }
}

function spSimpanSesi_(token) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    localStorage.setItem("db_session", JSON.stringify({ token: token, exp: payload.exp }));
  } catch (e) {}
}

function spHandleGoogleLogin(response) {
  SP_ID_TOKEN = response.credential;
  spSimpanSesi_(response.credential);
  spMulai();
}

function spLogout() {
  SP_ID_TOKEN = null;
  try { localStorage.removeItem("db_session"); } catch (e) {}
  if (typeof google !== "undefined" && google.accounts) google.accounts.id.disableAutoSelect();
  const el = document.getElementById("sp-nav-logout");
  if (el) el.classList.add("hidden");
  spShow("sp-login-box");
}

function spMulai() {
  // ---------- SATPAM HALAMAN (Lapis 2, 6 Agustus 2026) ----------
  // Isi lama fungsi ini dipindah UTUH ke spMulaiIsi_ di bawah; yang berubah cuma
  // ada gerbang di depannya. Login Google berhasil untuk email siapa pun --
  // itu bukti kepemilikan email, bukan bukti hak masuk. Tanpa gerbang ini,
  // klien yang tahu URL halaman ini melihat seluruh kerangkanya.
  //
  // Dibungkus `typeof`: kalau simpro-global.js gagal dimuat (jsDelivr mati),
  // halaman WAJIB tetap jalan. Kehilangan satpam jauh lebih ringan daripada
  // seluruh halaman staff mati serentak -- dan backend (pastikanBoleh_ di
  // akses-role.gs) tetap menolak datanya, jadi tidak ada yang bocor.
  // v226: daftar PO & line diminta SEKARANG, sejajar dengan pemeriksaan
  // peran -- bukan sesudahnya. Waktu tunggu = yang terlama, bukan jumlahnya.
  // Server tetap menolak yang tidak berhak; gerbang hanya mengatur tampilan.
  // Snapshot lokal (kalau ada) digambar lebih dulu di dalam kedua fungsi itu.
  window.SP_PREFETCH = true;
  spMuatDaftarPO();
  spMuatDaftarLine_();
  if (typeof rjdJagaHalaman === "function") {
    rjdJagaHalaman(SP_ID_TOKEN, SP_API_URL, spMulaiIsi_);
  } else {
    spMulaiIsi_();
  }
}

function spMulaiIsi_() {
  spShow("sp-isi");
  window.SP_LIHAT_SAJA = typeof rjdLihatSaja_ === "function" && rjdLihatSaja_();   // dari peran yang teringat; diganti jawaban server di spTerapkanBagian_, dan tetap berlaku kalau servernya tidak menjawab
  const el = document.getElementById("sp-nav-logout");
  if (el) el.classList.remove("hidden");
  spPasangPengamatOffset_();   // v346 (PF-7): terbitkan tinggi navwrap ke --sp-atas-konten
  spPasangCariRiwayat_();      // v348 (PF-8): tunda ketikan kotak saring riwayat
  if (!window.SP_PREFETCH) { spMuatDaftarPO(); spMuatDaftarLine_(); }   // v226: biasanya sudah berjalan dari spMulai
  window.SP_PREFETCH = false;

  // Saring tab per bagian. Memakai rjdAmbilPeran_ yang SUDAH di-cache oleh
  // satpam halaman -- jadi tidak menembak getPeranSaya untuk kedua kalinya.
  //
  // Dibungkus typeof: kalau simpro-global.js gagal dimuat, halaman tetap jalan
  // dengan semua tab terlihat. Backend tetap menolak yang bukan bagiannya, jadi
  // yang hilang cuma kenyamanan -- bukan pengamannya.
  if (typeof rjdAmbilPeran_ !== "function") {
    // simpro-global.js gagal dimuat. Tanpa ini halaman menunggu selamanya
    // dan tabnya tidak pernah muncul sama sekali.
    document.body.classList.add("sp-siap");
    const tautan = spBukaTautan_();   // v474: pendaratan di spTerapkanBagian_ tidak akan terjadi -- tautan tetap dibuka
    if (typeof pdMendarat_ === "function") pdMendarat_(tautan);
  }
  if (typeof rjdAmbilPeran_ === "function") {
    rjdAmbilPeran_(SP_API_URL, SP_ID_TOKEN)
      .then(function (d) { spTerapkanBagian_(d); })
      .catch(function (e) {
        // Gagal ambil peran -> tampilkan semua tab. Backend tetap menjaga,
        // dan halaman yang tabnya tidak pernah muncul jauh lebih buruk
        // daripada tab yang sesekali kelebihan.
        document.body.classList.add("sp-siap");
        const tautan = spBukaTautan_();   // v474: sama; sekali saja (SP_TAUTAN_DIPAKAI) kalau pendaratan sempat jalan sebelum galatnya
        if (typeof pdMendarat_ === "function") pdMendarat_(tautan);   // sekali saja juga
      });
  }
}

/** Daftar line untuk filter di tab Konfirmasi. */
/* v343 (AUDIT-PRODUKSI PF-3) -- JAWABAN YANG SUDAH BASI DIBUANG.

   Kepala line memilih PO 260804, jawaban lambat (penjaga fetch global v219
   mengulang baca sampai 3x dengan jeda 1,5 s lalu 3 s), ia sadar salah dan
   ganti ke PO 260819. Jawaban PO baru tiba duluan, form benar. Empat detik
   kemudian jawaban PO LAMA tiba dan menimpa: kartu 260819, tabel & payload
   260804. Setoran tersimpan ke PO yang salah, tanpa satu pun pesan.

   Penandanya URUTAN PER PEMUAT, bukan satu penanda generasi global. Dua alasan,
   keduanya terukur:

   1. Usulan di AUDIT-PRODUKSI menaikkan penanda global DI DALAM tiap pemuat
      (`const gen = ++window.SP_GEN`). Sejak v312 (PF-1) tab QC menembakkan
      qcMuatTersedia_ DAN qcMuatDitahan_ bersamaan untuk PO yang SAMA -- dengan
      pola itu, yang menjawab lebih dulu dibuang oleh kenaikan yang lain. Jadi
      usulannya tidak disalin buta.
   2. Penanda global yang hanya dinaikkan saat PO berganti TIDAK melihat
      penembakan ulang pemuat yang sama dengan PO yang sama -- padahal di situ
      balapannya paling sering: ganti pilihan line (sp-setor-line, sp-konf-line,
      qc-line) dan kotak cari riwayat yang menembak per huruf. Urutan per pemuat
      menangkap keduanya: ganti PO membuat spPilihPO -> spSwitchTab menembakkan
      ulang pemuat tab aktif, dan penembakan ulang itu sendiri yang menaikkan
      urutannya.

   Kuncinya = nama fungsi pemuatnya, jadi tidak mungkin bertabrakan dan
   terbaca sendiri di tempat pemakaian. Pemuat yang SUDAH punya penjaganya
   sendiri (spMuatRantaiLine_, qcMuatRiwayatPO_ -- keduanya membandingkan PO
   yang diminta dengan PO di state) dibiarkan: menambah urutan di sana berarti
   dua bentuk kunci untuk barang yang sama. */
const SP_MUAT_URUT = {};
function spMuatMulai_(kunci) { return (SP_MUAT_URUT[kunci] = (SP_MUAT_URUT[kunci] || 0) + 1); }
function spMuatBasi_(kunci, urutan) { return SP_MUAT_URUT[kunci] !== urutan; }
/* v343 (AUDIT-PRODUKSI PF-3) -- SIMPAN HANYA BOLEH KE PO YANG SEDANG DIPEGANG KARTU.

   Lapis kedua di belakang penjaga urutan di atas. Kalau jawaban basi lolos juga
   (mis. pemuatnya ditembak dari jalur yang belum lewat spMuatMulai_), yang
   berikutnya terjadi adalah TULISAN ke PO yang salah -- dan itu tidak bisa
   ditarik balik dari layar.

   Dua bentuk salahnya, keduanya ditutup di sini:
   - Empat form per-size (spSimpan/spSimpanCutting/spSimpanKeluar_/spSimpanSetoran)
     mengirim PO DARI DATANYA (SP_PO / SP_CUT / SP_KELUAR / SP_SETOR), jadi data
     basi = PO salah DAN barang salah.
   - Form marker & gelaran sebaliknya: mereka mengirim SP_PO_AKTIF (PO benar)
     tapi daftar marker-nya dari SP_MARKER yang dimuat untuk PO LAMA -- PO benar,
     barangnya salah. Karena itu SP_MARKER sekarang menyimpan PO-nya sendiri
     (SP_MARKER_PO) dan dibandingkan di sini juga.

   Pesannya menyebut KEDUA nomor PO, bukan cuma "data kedaluwarsa": yang
   membuat orang bisa bertindak adalah tahu form ini milik PO mana. */
function spPoFormSah_(idPoForm, apa) {
  const aktif = String(window.SP_PO_AKTIF || "");
  const form = String(idPoForm || "");
  if (!form || !aktif || form === aktif) return true;
  alert("Tidak disimpan. " + apa + " ini milik PO " + form + ", sementara kartu di atas PO " + aktif +
    ".\n\nIni terjadi kalau PO diganti saat data PO sebelumnya masih dimuat. " +
    "Pilih ulang PO " + aktif + " di kotak pencarian, lalu isi lagi.");
  return false;
}

/* v344 (AUDIT-PRODUKSI PF-5) -- SATU PENERJEMAH GALAT KE BAHASA OPERATOR.

   Yang dibaca operator sebelum ini, kata per kata: "SyntaxError: Unexpected
   token '<', "<!DOCTYPE "... is not valid JSON". Itu jawaban HTML halaman login
   Google, dan artinya SESI LOGIN HABIS -- bukan aplikasi rusak, bukan data
   salah. Tidak ada operator yang bisa menyimpulkan itu, jadi yang terjadi di
   lantai adalah menekan Simpan berulang lalu memanggil orang.

   Tiga kelas yang BISA dibedakan, dan hanya tiga:
   - ditandai jaringan  -> permintaan tidak sampai. Angkanya masih di layar,
                           jadi kalimatnya menyuruh coba lagi.
   - SyntaxError        -> jawaban bukan JSON; hampir selalu halaman login
                           Google, jadi kalimatnya menyebut login ulang.
   - TypeError TANPA penanda jaringan -> CACAT KODE di dalam `.then`, bukan
                           gangguan jaringan. Ini yang dulu paling menipu:
                           `.catch` di ujung rantai memayungi render juga, dan
                           melabeli cacat render "Gagal menghubungi server"
                           membuat operator menekan "coba lagi" berulang untuk
                           masalah yang tidak ada di jaringan. Kalimatnya harus
                           menyuruh MUAT ULANG dan melapor, bukan coba lagi.
   - sisanya            -> pesan yang KITA tulis sendiri (sudah bahasa Indonesia
                           dan sudah menyebut sebabnya) -- diteruskan apa adanya.

   Pembedaan jaringan TIDAK boleh dari teks pesannya: "Failed to fetch" /
   "NetworkError when attempting to fetch resource" / "Load failed" berbeda per
   browser, dan cocok-mencocokkan teks itu cara pembedanya mati diam-diam saat
   browser diperbarui. Karena itu penandanya dipasang di BATAS fetch
   (spTandaiJaringan_), tempat satu-satunya yang tahu pasti. */
/* v345 (AUDIT-PRODUKSI PF-9) -- SARAN KOMPONEN: SATU daftar, TIGA datalist ber-id BEDA.

   Sebelum ini tiga kotak Komponen (`sp-mkx-komponen` di matriks marker,
   `sp-mk-komponen` di form marker, `sp-gl-komponen` di form re-cut gelaran)
   menunjuk id datalist yang SAMA -- `sp-datalist-komponen` -- sementara dua
   blok render MASING-MASING memancarkan datalist dengan id itu, dan isinya
   BERBEDA: form marker memakai daftar bawaan 8 komponen kalau
   SP_SARAN_KOMPONEN belum ada, form gelaran memakai `|| []`.

   `list=` hanya mengikuti datalist PERTAMA di DOM, dan mana yang pertama
   bergantung pada tab mana yang sudah pernah dibuka -- datalist form marker
   baru ADA sesudah spRenderFormMarker_ jalan. Jadi kotak yang sama menawarkan
   8 saran atau nol saran tergantung urutan kunjungan tab. Diukur 15 Sep 2026:
   di halaman live `sp-panel-marker` memang mendahului `sp-panel-gelar`, jadi
   yang menang datalist marker -- TAPI hanya kalau tabnya sudah dibuka.

   Matriks marker bahkan tidak punya datalist sendiri; ia menumpang. Sekarang
   tiap blok memancarkan datalistnya sendiri dari SATU daftar bawaan. */
/* v345 (PF-9): peta alias panel ditulis dua kali (spSwitchTab & spRenderSub_) --
   nilai yang sama, jadi salah satu pasti tertinggal saat tab bermode ditambah. */
const SP_ALIAS_PANEL = { konfpot: "konf", konfset: "konf", qcring: "qc", qcpot: "qc", qcjahit: "qc", mwarna: "master", msize: "master", mkain: "master", pbeli: "beli", terima: "beli", gudang: "beli", mrp: "beli",
  lprpo: "laporan", lprselisih: "laporan" };   // v410: fase Laporan, satu panel fisik sp-panel-laporan
/** v379: subtab master -> jenis master (rute getMasterERP). Peta ini juga yang dipakai spSwitchTab mengenali tab master. */
const SP_MASTER_TAB = { mwarna: "warna", msize: "size", mkain: "kain" };
/** v380 (Tahap 2C): subtab beli -> jenis; keadaannya di sini juga (bukan di blok ujung berkas) karena alasan yang sama. */
const SP_BELI_TAB = { pbeli: "pb", terima: "gr", gudang: "st", mrp: "kb" };   // mrp (v387): Tahap 7B, pemuat sendiri (spMuatMRP_)   // gudang (v381) memakai data & pemuatnya sendiri (spMuatGudang_)
let SP_BELI = null, SP_BELI_URUT = 0, SP_BELI_STATUS = "", SP_BELI_PESAN = {};
/** v410 (butuh gs >= @437): fase Laporan -- laporan produksi per PO & daftar selisih. Keadaan di atas berkas, alasan sama dengan SP_BELI_TAB. */
const SP_LAPORAN_TAB = { lprpo: "po", lprselisih: "selisih" };
const SP_LPR = { po: "", data: null, status: "", urut: 0 };
const SP_LPS = { data: null, status: "", urut: 0, hari: 90, semua: false };   // pesan per form BERTAHAN melewati muat ulang
/** Panel master dibuat sekali, disisipkan sesudah panel terakhir supaya ikut disapu toggle [id^=sp-panel-]. */
function spPanelMaster_() {
  let p = document.getElementById("sp-panel-master");
  if (p) return p;
  const semua = document.querySelectorAll("[id^='sp-panel-']"), akhir = semua[semua.length - 1];
  if (!akhir || !akhir.parentNode) return null;
  p = document.createElement("div"); p.id = "sp-panel-master"; p.className = "hidden";
  p.innerHTML = '<div class="sp-card"><h3 class="sp-judul" id="sp-master-judul">Master</h3><div id="sp-master-isi"></div></div>';
  akhir.parentNode.insertBefore(p, akhir.nextSibling);
  return p;
}
function spMuatMaster_(tab) {
  const jenis = SP_MASTER_TAB[tab]; if (!jenis || typeof rjdMasterPasang !== "function") return;
  const p = spPanelMaster_(); if (!p) return;
  const judul = document.getElementById("sp-master-judul"); if (judul) judul.textContent = RJD_MASTER_SKEMA[jenis].judul;
  // Satu wadah per jenis: berpindah subtab tidak membuang daftar yang sudah dimuat, dan jawaban
  // yang datang terlambat untuk jenis lain tidak menimpa tabel yang sedang dilihat.
  const isi = document.getElementById("sp-master-isi");
  isi.querySelectorAll("[data-rjd-master]").forEach(function (w) { w.classList.toggle("hidden", w.dataset.rjdMaster !== jenis); });
  let w = isi.querySelector("[data-rjd-master='" + jenis + "']");
  if (!w) { w = document.createElement("div"); isi.appendChild(w); }
  rjdMasterPasang(w, jenis, { apiUrl: SP_API_URL, idToken: function () { return SP_ID_TOKEN; },   // let halaman, dibaca saat fetch
    // null = peran belum datang: tombol tetap tampil, server yang memutuskan (pola v156 gembok).
    bolehUbah: function () { const p = window.SP_PERAN; return p ? (p === "full" || p === "admin") : null; } });
}

const SP_KOMPONEN_BAWAAN = ["Variasi", "Kerah", "Manset", "Kerah, Manset",
  "Badan", "Lengan", "Saku", "Furing"];

function spDatalistKomponen_(id) {
  return '<datalist id="' + id + '">' +
    (window.SP_SARAN_KOMPONEN || SP_KOMPONEN_BAWAAN).map(function (k) {
      return '<option value="' + spEsc_(k) + '"></option>';
    }).join("") +
  '</datalist>';
}

function spTandaiJaringan_(e) {
  // Dipasang sebagai handler REJECT pada .then pertama sesudah fetch(), jadi ia
  // hanya kena galat fetch itu sendiri -- bukan apa pun yang dilempar .then
  // sesudahnya.
  try { if (e && typeof e === "object") e.spJaringan = true; } catch (x) {}
  throw e;
}

/* @P18-A (v373, butuh gs >= @397): pesan untuk jalur TULIS yang kehilangan jawaban. spPesanGalat_ berbunyi
   "tidak sampai ke server" -- untuk tulisan itu sering SALAH: permintaannya sampai & tercatat, yang hilang
   hanya jawabannya. Dulu operator disuruh "coba lagi" dan barangnya tercatat dua kali (terukur: 4 pasangan
   gelaran, 2 pasangan roll). Sekarang server menahan kiriman ulang ber-idPermintaan sama, jadi menekan Simpan
   lagi JUSTRU jalan yang aman -- dan pesannya harus mengatakan itu, bukan menyuruh menebak. */
/* @P18-A: tempel idPermintaan (terikat isian, rjdKunciIsian_) ke payload yang sudah jadi. Sidiknya dihitung
   SEBELUM kunci ditempel, jadi kunci lama tidak ikut mengubah sidik. */
function spPayloadKunci_(nama, payload) {
  payload.idPermintaan = rjdKunciIsian_(nama, payload);
  return payload;
}

function spPesanGalatTulis_(e, aksi) {
  if (e && e.spJaringan) {
    return "Jawaban server tidak sampai -- " + (aksi || "penyimpanan") + " BELUM PASTI tersimpan.\n\n" +
      "Tekan Simpan lagi tanpa mengubah isian: kiriman ulang dari isian yang sama tidak akan tercatat dua kali.";
  }
  return spPesanGalat_(e, aksi);
}

function spPesanGalat_(e, aksi) {
  const apa = aksi || "Permintaan";
  if (e && e.spJaringan) {
    return apa + " tidak sampai ke server \u2014 sambungan terputus di tengah jalan.\n\n" +
      "Yang sudah kamu isi masih di layar. Tunggu sebentar, lalu coba lagi.";
  }
  if (e instanceof SyntaxError) {
    return "Jawaban server tidak terbaca, biasanya karena yang terkirim balik " +
      "halaman login Google.\n\nSesi login kemungkinan sudah habis: login ulang, " +
      "lalu ulangi " + apa.toLowerCase() + ".";
  }
  if (e instanceof TypeError) {
    return "Ada kesalahan di halaman ini, bukan di jaringan (" +
      ((e && e.message) || "TypeError") + ").\n\n" +
      "Menekan Simpan lagi tidak akan menolong \u2014 muat ulang halamannya, dan " +
      "kalau masih begitu, tunjukkan pesan ini apa adanya.";
  }
  return (e && e.message) || String(e || "Gagal.");
}

/** Handler .catch siap pakai: memulihkan tombol (kalau ada) lalu menerjemahkan. */
function spGalatAlert_(aksi, pulih) {
  return function (e) {
    if (typeof pulih === "function") { try { pulih(); } catch (x) {} }
    alert(spPesanGalat_(e, aksi));
  };
}

/* v344 (PF-5) -- SESI DIPERIKSA SEBELUM SUBMIT, DAN ANGKANYA DISIMPAN DULU.

   Token Google berumur +-1 jam. Skenario yang terukur: login 07.00, isi setoran
   07.58 selama 3 menit, tekan Simpan 08.01 -> "Login gagal diverifikasi" ->
   overlay "Sesi login berakhir" -> tombol "Login ulang" = location.reload() ->
   24 angka per size LENYAP dan harus diketik ulang dari kertas.

   Penjaga sesi global (simpro-global.js) hanya menyadap JAWABAN, jadi ia baru
   tahu sesudah permintaannya dikirim. Yang hilang bukan permintaannya melainkan
   isian di layar, jadi pemeriksaannya harus SEBELUM submit. */
/**
 * Sisa umur sesi dalam ms, atau `null` kalau TIDAK BISA DINILAI.
 *
 * Bedanya penting. `spBacaSesi_()` mengembalikan null untuk dua keadaan yang
 * sangat berbeda: "token sudah kedaluwarsa" DAN "tidak ada catatan sesi" --
 * yang kedua terjadi di mode privat, karena `spSimpanSesi_` menelan galat
 * localStorage sementara SP_ID_TOKEN di memori tetap sah. Memakai spBacaSesi_
 * sebagai penjaga submit berarti MEMBLOKIR setiap simpan di mode privat, dan
 * pemeriksa yang menghalangi pekerjaan sah akan dicarikan jalan memutarnya --
 * sesudah itu ia tidak menjaga apa pun lagi.
 */
function spSesiSisaMs_() {
  try {
    const raw = localStorage.getItem("db_session");
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!d || !d.exp) return null;
    return d.exp * 1000 - Date.now();   // boleh negatif: itu "sudah habis"
  } catch (e) { return null; }
}

/* NISAN v344: versi pertama fungsi ini memanggil `spDraftSimpan_(nama)` di sini,
   "simpan dulu sebelum overlay me-reload" -- persis seperti usulan auditnya. Itu
   KODE MATI, dan yang membuktikannya sabotase: mencabut baris itu TIDAK membuat
   satu asersi pun merah. Sebabnya penyimpan draft sudah menempel di pengumpul
   total, yang jalan pada SETIAP ketikan; begitu ada angka di layar, draftnya
   sudah tersimpan jauh sebelum tombol Simpan disentuh.

   Dengan alasan yang sama, hook "overlay sesi menyimpan draft sebelum reload"
   di simpro-global.js juga TIDAK dibuat: ia menjaga hal yang sudah terjaga, dan
   penjaga kedua yang tidak pernah kena adalah penjaga yang tidak pernah diuji.
   Satu mekanisme yang jalan pada tiap ketikan malah menutup lebih banyak
   keadaan: tab ditutup, browser mati, halaman dimuat ulang dari mana pun. */
function spSesiSiap_() {
  const sisa = spSesiSisaMs_();
  if (sisa === null || sisa > 0) return true;   // tidak bisa dinilai -> LOLOSKAN
  if (typeof window.rjdSesiHabis_ === "function") window.rjdSesiHabis_();
  else alert("Sesi login berakhir. Login ulang, lalu ulangi langkah terakhirmu.");
  return false;
}

/* v344 (PF-5) -- DRAFT ANGKA PER FORM.

   Disimpan di sessionStorage, bukan localStorage: draft yang hidup melewati
   tutup-tab adalah draft yang suatu hari terpakai untuk PO yang salah, dan
   "isian otomatis yang salah lebih berbahaya daripada kotak kosong".

   KUNCINYA memuat PO, dan line HANYA untuk form yang tabelnya milik satu line
   (setoran: line dipilih SEBELUM tabelnya ada, dan isinya jatah line itu). Bukan
   divalidasi sesudah dibaca -- dijadikan kunci -- supaya ganti line setoran
   memberi form KOSONG dan kembali ke line semula memberi angkanya lagi, tanpa
   satu baris perbandingan. Form bagi TIDAK berkunci line sejak v479 (PF-32,
   alasannya di SP_DRAFT_FORM).

   Cap waktu `t` diperbarui tiap kali pengumpul jalan, dan pengumpul jalan pada
   SETIAP ketikan dan setiap render. Jadi `t` = kapan terakhir orangnya
   menyentuh halaman ini, dan draft yang lebih tua dari SP_DRAFT_UMUR_MS
   diabaikan: tab yang ditinggal menginap tidak menawarkan angka kemarin.

   Yang dipulihkan SELALU diberitahukan di layar berikut tombol Kosongkan.
   Tanpa itu ia jadi isian otomatis yang tidak bisa dilawan -- dan kotak yang
   sudah terisi cenderung dibiarkan, itu sebabnya isian otomatis yang salah
   lebih mahal daripada kotak kosong. */
const SP_DRAFT_UMUR_MS = 12 * 60 * 60 * 1000;
/* v479 (AUDIT-PRODUKSI PF-32) -- form BAGI berkunci PO SAJA, di ruang kunci baru.
   v344-v478 memberi bagi `kunci2: "sp-line"`. Tabel bagi ada DI ATAS pilihan line
   dan isinya per PO (sisa PO, bukan jatah line), jadi urutan layarnya qty dulu,
   baru line. Pada urutan itu draft tertulis di kunci line KOSONG, simpan sukses
   menghapus kunci line TERPILIH, lalu muat ulang (spRenderForm membangun ulang
   opsi #sp-line = kosong) memulihkan angka yang SUDAH tersimpan sambil berbunyi
   "BELUM tersimpan" -- yang percaya lalu menyimpannya ke line lain = potongan yang
   sama tercatat di dua line. Sisi baliknya: draft yang diketik SESUDAH memilih
   line tidak pernah pulih. Ganti line tidak merender ulang tabel, jadi kotak di
   layar memang tidak pernah ikut line; kuncinya kini sama.
   `ruang: "bagipo"`, bukan "bagi": kunci PO-saja di ruang lama SAMA PERSIS dengan
   kunci line-kosong v478, jadi sisa basi di tab yang terbuka saat rilis akan
   dipulihkan sekali lagi. Ruang baru tidak pernah membaca kunci lama; sisa itu
   mati bersama tabnya (sessionStorage) dan tidak perlu disapu -- penyapu kunci
   yang tidak pernah dibaca tidak mengubah apa pun yang terlihat. */
const SP_DRAFT_FORM = {
  bagi:    { inp: ".sp-qty",        btn: "sp-simpan-btn",       data: "SP_PO",      kunci2: "", ruang: "bagipo" },
  cutting: { inp: ".sp-cut-qty",    btn: "sp-cut-simpan-btn",   data: "SP_CUT",     kunci2: "" },
  keluar:  { inp: ".sp-keluar-qty", btn: "sp-keluar-simpan",    data: "SP_KELUAR",  kunci2: "" },
  setoran: { inp: ".sp-setor-qty",  btn: "sp-setor-simpan-btn", data: "SP_SETOR",   kunci2: "sp-setor-line" }
};

/* PO diambil dari DATA MILIK FORM (SP_PO/SP_CUT/SP_KELUAR/SP_SETOR), bukan dari
   SP_PO_AKTIF (kartu). Keduanya biasanya sama, tapi saat PO diganti, kartu
   berubah LEBIH DULU sementara isian di DOM masih milik PO lama -- mengunci
   draft ke kartu berarti angka PO lama tersimpan di bawah kunci PO baru, lalu
   dipulihkan ke form yang salah. Payload simpan juga memakai PO dari data yang
   sama (lihat spPoFormSah_, v343), jadi ini SATU bentuk kunci untuk satu barang,
   bukan dua. */
function spDraftKunci_(nama) {
  const cfg = SP_DRAFT_FORM[nama];
  const d = window[cfg.data];
  const idPo = (d && d.idPurchaseOrder) || window.SP_PO_AKTIF || "";
  const k2 = cfg.kunci2 ? ((document.getElementById(cfg.kunci2) || {}).value || "") : "";
  return "sp_draft_" + (cfg.ruang || nama) + "_" + idPo + "_" + k2;
}

function spDraftSimpan_(nama) {
  const cfg = SP_DRAFT_FORM[nama];
  if (!cfg) return;
  try {
    const isi = {};
    let ada = 0;
    document.querySelectorAll(cfg.inp).forEach(function (i) {
      if (String(i.value || "").trim() === "") return;
      isi[i.dataset.baris + "|" + i.dataset.size] = i.value;
      ada++;
    });
    // Form yang DIKOSONGKAN orangnya harus diingat sebagai kosong, bukan
    // dibiarkan memegang draft lama yang akan dipulihkan pada render berikutnya.
    if (!ada) { sessionStorage.removeItem(spDraftKunci_(nama)); return; }
    sessionStorage.setItem(spDraftKunci_(nama), JSON.stringify({ t: Date.now(), isi: isi }));
  } catch (e) { /* private mode / kuota penuh: draft memang fitur tambahan */ }
  // Diperiksa di sini, bukan hanya saat render: orang membuka form pukul 07.58
  // dengan sisa 50 menit lalu mengetik 24 angka sampai 08.01. Peringatan yang
  // cuma muncul saat render tidak pernah menyala pada satu-satunya keadaan yang
  // diciptakannya.
  spSesiPeringatan_(nama);
}

function spDraftHapus_(nama) {
  try { sessionStorage.removeItem(spDraftKunci_(nama)); } catch (e) {}
  const el = document.getElementById("sp-strip-" + nama);
  if (el) { el.textContent = ""; el.removeAttribute("data-jenis"); el.classList.add("hidden"); }
}

/** Baris pemberitahuan di atas tombol simpan; dibuat sekali, dipakai draft & sesi. */
function spStripEl_(nama) {
  const cfg = SP_DRAFT_FORM[nama];
  const btn = cfg && document.getElementById(cfg.btn);
  if (!btn || !btn.parentNode) return null;
  let el = document.getElementById("sp-strip-" + nama);
  if (!el || !el.parentNode) {
    el = document.createElement("div");
    el.id = "sp-strip-" + nama;
    el.className = "sp-strip-awas hidden";
    btn.parentNode.insertBefore(el, btn);
  }
  return el;
}

/* `jenis` menengahi dua isi yang memperebutkan satu kotak. Aturannya asimetris
   DAN itu disengaja: peringatan sesi boleh menimpa catatan draft (sesi yang
   habis lebih mendesak daripada asal-usul angka yang sudah terbaca), tapi
   catatan draft TIDAK boleh dihapus oleh pemeriksaan sesi yang "aman" -- kalau
   simetris, ketikan pertama menghapus satu-satunya keterangan kenapa kotaknya
   sudah terisi, dan isian otomatis tanpa keterangan tidak bisa dilawan. */
function spStripPesan_(nama, html, jenis) {
  const el = spStripEl_(nama);
  if (!el) return;
  if (!html) {
    if (jenis === "sesi" && el.getAttribute("data-jenis") === "draft") return;
    el.innerHTML = ""; el.removeAttribute("data-jenis"); el.classList.add("hidden"); return;
  }
  el.innerHTML = html;
  el.setAttribute("data-jenis", jenis || "draft");
  el.classList.remove("hidden");
}

function spDraftKosongkan(nama) {
  const cfg = SP_DRAFT_FORM[nama];
  if (!cfg) return;
  document.querySelectorAll(cfg.inp).forEach(function (i) { i.value = ""; });
  spDraftHapus_(nama);
  const hitung = { bagi: "spHitungTotal", cutting: "spHitungTotalCutting",
    keluar: "spHitungKeluar_", setoran: "spHitungTotalSetor" }[nama];
  if (typeof window[hitung] === "function") window[hitung]();
}

function spDraftPulih_(nama) {
  const cfg = SP_DRAFT_FORM[nama];
  if (!cfg) return;
  let d = null;
  try { d = JSON.parse(sessionStorage.getItem(spDraftKunci_(nama)) || "null"); } catch (e) {}
  if (!d || !d.isi || !d.t || (Date.now() - d.t) > SP_DRAFT_UMUR_MS) {
    spSesiPeringatan_(nama); return;
  }
  let dipulih = 0;
  document.querySelectorAll(cfg.inp).forEach(function (i) {
    const v = d.isi[i.dataset.baris + "|" + i.dataset.size];
    // Kotak yang SUDAH terisi tidak ditimpa: render ulang di tengah pengetikan
    // (ganti jenis setoran, muat ulang riwayat) tidak boleh memundurkan angka
    // yang baru saja diketik.
    if (v !== undefined && String(i.value || "").trim() === "") { i.value = v; dipulih++; }
  });
  if (dipulih) {
    spStripPesan_(nama, "<b>" + dipulih + " angka yang tadi kamu ketik dipulihkan</b> " +
      "\u2014 ini BELUM tersimpan. Periksa dulu, lalu tekan Simpan. " +
      '<button class="sp-strip-btn" onclick="spDraftKosongkan(\'' + nama + "')\" type=\"button\">Kosongkan</button>", "draft");
  } else {
    spSesiPeringatan_(nama);
  }
}

/** Peringatan kuning kalau sesi tinggal < 5 menit -- sebelum orangnya mengetik 24 angka. */
function spSesiPeringatan_(nama) {
  const sisa = spSesiSisaMs_();
  if (sisa !== null && sisa > 0 && sisa < 5 * 60 * 1000) {
    spStripPesan_(nama, "<b>Sesi login tinggal " + Math.max(1, Math.round(sisa / 60000)) +
      " menit.</b> Simpan yang sudah diisi sekarang \u2014 kalau habis di tengah, " +
      "angkanya disimpan sementara tapi kamu harus login ulang dulu.", "sesi");
  } else {
    spStripPesan_(nama, "", "sesi");
  }
}

function spMuatDaftarLine_() {
  // v226: snapshot lokal dulu (maks 7 hari), lalu segarkan.
  const snapL = (typeof rjdSnapshotBaca_ === "function") ? rjdSnapshotBaca_("produksi_line", 7 * 24 * 60) : null;
  if (snapL && snapL.data && !window.SP_DAFTAR_LINE) { window.SP_DAFTAR_LINE = snapL.data; spIsiFilterLineKonf_(window.SP_DAFTAR_LINE); }
  const urutMuat = spMuatMulai_("spMuatDaftarLine_");   // v343 (PF-3)
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "getDaftarLine" })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (spMuatBasi_("spMuatDaftarLine_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    if (d && d.success) {
      window.SP_DAFTAR_LINE = d.daftar || [];
      if (typeof rjdSnapshotSimpan_ === "function") rjdSnapshotSimpan_("produksi_line", window.SP_DAFTAR_LINE);
      spIsiFilterLineKonf_(window.SP_DAFTAR_LINE);
      spMuatLineSetoran_();
    }
  })
  .catch(function (e) { /* filter line opsional -- halaman tetap jalan; tidak menulis apa pun, jadi TIDAK butuh penjaga PF-3 */ });
}

/* ============================================================
 * LANGKAH 1 -- PILIH PO
 * ============================================================
 * Memakai rute getDaftarPO yang SUDAH ADA (daftar-po.gs), tidak bikin rute
 * baru. Daftarnya bisa ratusan baris, jadi dipakai kotak cari + dropdown
 * hasil, bukan <select> native -- pola yang sama dengan pemilih PO di qc.html.
 * ============================================================ */

/**
 * Penanda memuat: teks + setikan jahit berjalan (v166).
 *
 * Satu bentuk untuk SEMUA tempat yang menunggu data. Sebelumnya tiap tempat
 * menulis <p class="sp-info">Memuat ...</p> sendiri -- teks diam yang terbaca
 * sebagai keadaan akhir, bukan proses, dan itu yang membuat orang menunggu
 * sebentar lalu menyimpulkan halamannya rusak.
 *
 * Kelasnya ada di simpro-global.css supaya halaman lain bisa ikut memakainya
 * tanpa menyalin apa pun.
 */
function spMuatHtml_(teks) {
  return '<div class="rjd-muat">' +
    '<span class="rjd-muat-teks">' + spEsc_(teks || "Memuat...") + '</span>' +
    '<span class="rjd-muat-jahit"></span>' +
  '</div>';
}

function spMuatDaftarPO() {
  // v164: keadaan pemuatan DITANDAI, tidak ditebak dari daftar kosong.
  //
  // Sebelumnya tab Orderan menyimpulkan "belum termuat" hanya karena
  // arraynya kosong -- padahal kosong bisa berarti tiga hal berbeda: sedang
  // dimuat, gagal dimuat, atau memang tidak ada order. Yang tampil selalu
  // kalimat ketiga-tiganya: "Coba muat ulang halaman", saat yang benar cuma
  // menunggu sebentar. Menyuruh orang memuat ulang padahal sistemnya sedang
  // bekerja adalah cara tercepat membuat orang tidak percaya pada layar.
  window.SP_PO_STATUS = "memuat";
  // v474: "permintaan daftar segar sudah berakhir" (berhasil ATAU gagal) -- SP_PO_STATUS tidak bisa menjawabnya: snapshot yang
  // gagal diperbarui tetap berstatus "snapshot". Dibaca spTautanPO_ untuk memutuskan menunggu atau memberi tahu.
  window.SP_PO_SEGAR_SELESAI = false;
  // v226: snapshot lokal (maks 3 hari) digambar lebih dulu supaya kotak Pilih
  // PO & tab Orderan langsung bisa dipakai; status "snapshot" membedakannya
  // dari data segar. Jawaban server menggantikannya diam-diam.
  const snapPO = (typeof rjdSnapshotBaca_ === "function") ? rjdSnapshotBaca_("produksi_po", 3 * 24 * 60) : null;
  if (snapPO && Array.isArray(snapPO.data)) {
    spTerapkanDaftarPO_(snapPO.data);
    window.SP_PO_STATUS = "snapshot";
    window.SP_PO_SNAPSHOT_JAM = rjdJamPendek_(snapPO.waktu);
    spPesan_("sp-po-pesan", "Daftar tersimpan pukul " + window.SP_PO_SNAPSHOT_JAM + " \u00b7 memperbarui dari server\u2026", false);
    spTautanPO_();   // v474: PO tautan yang menunggu daftar
  }
  if (window.SP_TAB === "orderan" && typeof spRenderOrderan_ === "function") {
    spRenderOrderan_();
  }
  const urutMuat = spMuatMulai_("spMuatDaftarPO");   // v343 (PF-3)
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "getDaftarPO" })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (spMuatBasi_("spMuatDaftarPO", urutMuat)) return;   // v343 (PF-3): jawaban basi
    if (!d || !d.success) {
      window.SP_PO_STATUS = "galat";
      window.SP_PO_GALAT = (d && d.error) || "Gagal memuat daftar PO.";
      spPesan_("sp-po-pesan", window.SP_PO_GALAT, true);
      window.SP_PO_SEGAR_SELESAI = true; spTautanPO_();   // v474
      if (window.SP_TAB === "orderan" && typeof spRenderOrderan_ === "function") {
        spRenderOrderan_();
      }
      return;
    }
    // Order yang sudah Selesai tidak perlu dibagi lagi -- menyembunyikannya
    // membuat daftar jauh lebih pendek & relevan untuk lantai produksi.
    // TAPI disimpan terpisah, bukan dibuang: kasus Sienna (Agu 2026) -- PO
    // sudah Selesai, tim marker masih perlu membuat marker furing untuknya,
    // dan picker menjawab "tidak ditemukan" seolah datanya lenyap. Mengetik
    // NOMOR PO-nya adalah niat eksplisit; untuk itu pintunya tetap terbuka
    // (lihat spCariPO).
    // v158: TIGA kelompok, bukan dua.
    //
    // Versi lama cuma memisahkan "selesai" dari sisanya -- akibatnya order
    // BATAL ikut terhitung berjalan, muncul di kotak Pilih PO, dan ikut
    // ditawarkan untuk dikerjakan. Order yang sudah dibatalkan adalah satu-
    // satunya yang benar-benar TIDAK BOLEH disentuh siapa pun, jadi justru
    // itu yang paling tidak boleh nyasar ke daftar kerja.
    //
    // Pencocokan sengaja longgar (regex, bukan sama-dengan): sheet memakai
    // "Batal" dan "Dibatalkan" bergantian, dan sebagian order lama tertulis
    // "Cancel". Menuntut satu ejaan persis berarti sebagian order batal tetap
    // lolos ke daftar kerja tanpa ada yang menyadarinya.
    const semuaPO = d.daftar || [];
    spTerapkanDaftarPO_(semuaPO);
    if (typeof rjdSnapshotSimpan_ === "function") rjdSnapshotSimpan_("produksi_po", semuaPO);
    if (window.SP_PO_SNAPSHOT_JAM) spPesan_("sp-po-pesan", "");
    window.SP_PO_SNAPSHOT_JAM = "";
    // v163: kalau tab Orderan sedang terbuka saat daftarnya baru tiba, render
    // ulang. Urutan kedatangan tidak dijamin -- panel bisa terbuka lebih dulu
    // (menampilkan "daftar belum termuat") dan tanpa ini ia akan bertahan
    // begitu sampai orang mengklik subtabnya, mengira tidak ada order apa pun.
    window.SP_PO_STATUS = "siap";
    if (window.SP_TAB === "orderan" && typeof spRenderOrderan_ === "function") {
      spRenderOrderan_();
    }
    window.SP_PO_SEGAR_SELESAI = true; spTautanPO_();   // v474
  })
  .catch(function (e) {
    if (spMuatBasi_("spMuatDaftarPO", urutMuat)) return;   // v343 (PF-3): jawaban basi
    // v226: kalau snapshot sudah tampil, biarkan -- jangan ganti dengan pesan galat.
    if (window.SP_PO_STATUS === "snapshot") {
      spPesan_("sp-po-pesan", "Tidak bisa memperbarui dari server. Menampilkan daftar tersimpan pukul " + window.SP_PO_SNAPSHOT_JAM + ".", true);
      window.SP_PO_SEGAR_SELESAI = true; spTautanPO_();   // v474
      return;
    }
    window.SP_PO_STATUS = "galat";
    window.SP_PO_GALAT = spPesanGalat_(e, "Muat daftar PO");
    spPesan_("sp-po-pesan", window.SP_PO_GALAT, true);
    window.SP_PO_SEGAR_SELESAI = true; spTautanPO_();   // v474
    if (window.SP_TAB === "orderan" && typeof spRenderOrderan_ === "function") {
      spRenderOrderan_();
    }
  });
}

/** v226: tiga kelompok PO dari satu daftar mentah -- dipakai untuk snapshot maupun data segar. */
function spTerapkanDaftarPO_(semuaPO) {
  const stat_ = function (p) { return String(p.status || "").toLowerCase().trim(); };
  window.SP_DAFTAR_PO_SELESAI = semuaPO.filter(function (p) { return stat_(p) === "selesai"; });
  window.SP_DAFTAR_PO_BATAL = semuaPO.filter(function (p) { return /batal|cancel/.test(stat_(p)); });
  window.SP_DAFTAR_PO = semuaPO.filter(function (p) {
    const s = stat_(p);
    return s !== "selesai" && !/batal|cancel/.test(s);
  });
}

function spCariPO() {
  const q = (document.getElementById("sp-po-cari").value || "").trim().toLowerCase();
  const dd = document.getElementById("sp-po-dropdown");
  if (!dd) return;
  if (!q) { dd.classList.add("hidden"); return; }

  const semua = window.SP_DAFTAR_PO || [];
  const hasil = semua.filter(function (p) {
    return [p.idPurchaseOrder, p.noSO, p.namaKlien, (p.artikel || []).join(" ")]
      .join(" ").toLowerCase().indexOf(q) !== -1;
  });
  // PO Selesai: hanya kalau ketikan cocok dengan NOMOR PO-nya sendiri --
  // bukan nama klien / artikel, supaya penjelajahan biasa tetap bersih.
  (window.SP_DAFTAR_PO_SELESAI || []).forEach(function (p) {
    if (String(p.idPurchaseOrder || "").toLowerCase().indexOf(q) !== -1) {
      hasil.push(Object.assign({}, p, { spSelesai: true }));
    }
  });
  // v158: order BATAL juga tetap bisa dibuka -- tapi hanya lewat nomor PO,
  // sama seperti yang Selesai. Kadang perlu dilihat riwayatnya; yang tidak
  // boleh adalah ia nongol saat orang sekadar menjelajah cari pekerjaan.
  (window.SP_DAFTAR_PO_BATAL || []).forEach(function (p) {
    if (String(p.idPurchaseOrder || "").toLowerCase().indexOf(q) !== -1) {
      hasil.push(Object.assign({}, p, { spBatal: true }));
    }
  });
  const potong = hasil.slice(0, 25);

  dd.classList.remove("hidden");
  if (!potong.length) {
    dd.innerHTML = '<div class="sp-po-kosong">Tidak ada PO yang cocok.</div>';
    return;
  }
  dd.innerHTML = potong.map(function (p) {
    return '<div class="sp-po-opsi" data-id="' + rjdEscapeHtml_(p.idPurchaseOrder) +
      '" onclick="spPilihPO(this.dataset.id)"' +
      (p.spSelesai ? ' style="opacity:.75"' : '') + '>' +
      '<div class="sp-po-opsi-id">' + rjdEscapeHtml_(p.idPurchaseOrder) +
        (p.spSelesai ? ' <span style="font-weight:600;color:#8F2C22">&#183; Selesai</span>' : '') +
        (p.spBatal ? ' <span style="font-weight:600;color:#8F2C22">&#183; DIBATALKAN</span>' : '') + '</div>' +
      '<div class="sp-po-opsi-sub">' + rjdEscapeHtml_(p.namaKlien) +
        ' &#183; ' + (p.jumlah || 0) + ' pcs' +
        (p.deadline ? ' &#183; deadline ' + rjdEscapeHtml_(p.deadline) : '') +
        (p.spSelesai ? ' &#183; order sudah Selesai &#8212; lanjutkan hanya untuk marker/re-cut susulan' : '') + '</div>' +
    '</div>';
  }).join("");
}

/**
 * PO dipilih SEKALI, dipakai bersama kedua tab. Alur di lantai memang satu
 * rangkaian (potong -> bagi -> cetak SPK), jadi memaksa cari PO dua kali cuma
 * jadi friksi tanpa manfaat.
 */
/**
 * Tab yang sedang aktif. window.SP_TAB baru terisi setelah spSwitchTab
 * pertama kali dipanggil -- padahal SATU tab sudah aktif dari HTML (class
 * "active" bawaan template) tanpa pernah diklik. Fallback lama hardcode
 * "cutting": buka halaman -> tab Gelaran aktif bawaan -> pilih PO ->
 * halaman LOMPAT ke Hasil Cutting. Sumber kebenarannya tombol yang
 * benar-benar aktif di DOM, bukan tebakan.
 */
function spTabAktif_() {
  if (window.SP_TAB) return window.SP_TAB;
  // v112: cari di bar SUBTAB saja -- tombol fase juga berkelas .sp-tab
  // tapi tanpa data-tab, dan dialah yang tampil pertama di DOM.
  const btn = document.querySelector("#sp-subtabs .sp-tab.active");
  return (btn && btn.dataset && btn.dataset.tab) || "gelar";
}

function spPilihPO(idPO, tab) {
  // v474: PO dari tautan yang masih menunggu daftar DIBUANG -- pilihan orang menang (spTautanPO_ membuangnya sendiri sebelum
  // memanggil fungsi ini). `tab` hanya dari spBukaTautan_: pemanggil lain (onclick, baris Orderan) mengirim satu argumen.
  window.SP_TAUTAN_PO = "";
  // PO baru dipilih -> saringan konfirmasi menyala lagi (v117).
  window.SP_KONF_SEMUA = false;
  // Saringan tab Siapkan juga (13 Des 2026): dulu "Tampilkan semua order" di sana berlaku sampai halaman dimuat ulang, jadi order yang dipilih
  // sesudahnya tidak pernah menyaring apa pun. jalan215.
  window.SP_SIAPKAN_SEMUA = false;
  document.getElementById("sp-po-dropdown").classList.add("hidden");
  document.getElementById("sp-po-cari").value = idPO;
  spPesan_("sp-po-pesan", "", false);
  window.SP_PO_AKTIF = idPO;
  window.SP_PO = null;
  window.SP_CUT = null;
  window.SP_SETOR = null;
  // v160: cache detail order ikut dibuang. Kalau tidak, ganti PO akan
  // menampilkan detail PO SEBELUMNYA sampai orang menyadarinya sendiri --
  // dan itu jenis salah baca yang berakhir dengan memotong warna yang keliru.
  window.SP_DETAIL = null;
  window.SP_DETAIL_PO = null;
  SP_MASUK_PAKSA = true;   // v495: PO dipilih = data tab dimuat untuk PO lain -> isi panel masuk
  if (tab && typeof hbUntukPO_ === "function") hbUntukPO_(idPO, tab);   // 21 Des 2026: Ringkasan QC dan Riwayat dibuka untuk order itu
  spSwitchTab(tab || spTabAktif_());
}

/* ---------- TAUTAN MASUK (v474, opsi A Femri 3 Des 2026) ----------
 * /p/produksi.html?po=<PO>&tab=marker -- dibuka tombol "Buat / ubah marker" halaman cutting di TAB BARU. Dibaca SEKALI, saat
 * pendaratan (spTerapkanBagian_; jalur peran gagal & global.js tak termuat ikut, lihat spMulaiIsi_), dan MENGGANTIKAN pendaratan
 * di Orderan. Hanya tab di daftar putih SP_TAUTAN_TAB. Boleh-mengisi tetap aturan halaman ini (spTabEditBoleh_ marker = bagian
 * pola): tautan membuka pintu, bukan memberi hak.
 * PO dari URL TIDAK PERNAH dipakai apa adanya: dicocokkan PERSIS dengan daftar PO (berjalan / selesai / batal) dan yang dipilih
 * adalah ID dari DAFTAR -- nilai URL hanya keluar lewat textContent (spPesan_), jadi tautan karangan tidak bisa menyelipkan
 * markup ke render tab mana pun. Daftar belum ada -> ditunggu: spTautanPO_ dipanggil lagi sesudah snapshot, data segar, dan
 * galat (spMuatDaftarPO); snapshot tanpa PO itu menunggu data segar. Pilihan orang menang (spPilihPO membuang yang menunggu).
 * URL TIDAK dibersihkan sesudah dipakai: muat ulang = membuka tautan yang sama (pola tautan dalam), bukan mendarat di Orderan. */
// Des 2026: "cutting" (Hasil Potong) & "gelar" (Re-cut / Panel klien) ikut -- dibuka tautan "Lanjut di Produksi" halaman Cutting.
const SP_TAUTAN_TAB = { marker: true, gelar: true, cutting: true };
function spTautanAwal_() {
  let q = null;
  try { q = new URLSearchParams(window.location.search || ""); } catch (e) { return null; }
  const tab = String(q.get("tab") || "").trim(), po = String(q.get("po") || "").trim();
  return SP_TAUTAN_TAB[tab] === true ? { tab: tab, po: po } : null;   // === true: "constructor" dkk. bukan tab
}
function spTautanCari_(po) {
  return [].concat(window.SP_DAFTAR_PO || [], window.SP_DAFTAR_PO_SELESAI || [], window.SP_DAFTAR_PO_BATAL || [])
    .filter(function (p) { return String(p.idPurchaseOrder || "") === po; })[0] || null;
}
/** Pendaratan lewat tautan. true = tautan dipakai (pendaratan biasa dilewati). */
function spBukaTautan_() {
  if (window.SP_TAUTAN_DIPAKAI) return false;
  if (window.SP_LIHAT_SAJA) return false;   // tautannya menuju form
  const t = spTautanAwal_(); if (!t) return false;
  window.SP_TAUTAN_DIPAKAI = true;
  const p = t.po ? spTautanCari_(t.po) : null;
  if (p) { spPilihPO(p.idPurchaseOrder, t.tab); if (typeof hsTautan_ === "function") hsTautan_(p.idPurchaseOrder); return true; }   // satu kali muat tab, langsung dengan PO-nya; hsTautan_: kartu hasil potongnya sekalian terbuka
  spSwitchTab(t.tab);
  if (t.po) { window.SP_TAUTAN_PO = t.po; spTautanPO_(); }
  return true;
}
/** PO tautan yang belum terpilih: dipilih begitu ada di daftar; daftar segar selesai tanpa PO itu = diberi tahu, tidak ditebak. */
function spTautanPO_() {
  if (typeof pdKabarPO_ === "function") pdKabarPO_();   // 16 Des 2026: daftar PO tiba, diperbarui, atau gagal -- tab Pekerjaan dan Order ikut
  const po = window.SP_TAUTAN_PO; if (!po) return;
  const p = spTautanCari_(po);
  if (p) { window.SP_TAUTAN_PO = ""; spPilihPO(p.idPurchaseOrder); if (typeof hsTautan_ === "function") hsTautan_(p.idPurchaseOrder); return; }
  if (!window.SP_PO_SEGAR_SELESAI) return;   // masih memuat / baru snapshot: tunggu data segar
  window.SP_TAUTAN_PO = "";
  // Gagal: SEBAB dari server tetap disebut (pesan ini menimpa kotak tempat sebab itu baru saja ditulis spMuatDaftarPO).
  // Tanda pisah "—" (bukan "--"): pada huruf kecil "--" tampil rapat dengan kata sesudahnya (pratinjau v472 & v473).
  const sebab = window.SP_PO_STATUS === "galat" ? String(window.SP_PO_GALAT || "Daftar PO gagal dimuat.")
    : "Daftar PO terbaru gagal dimuat — yang tampil daftar tersimpan pukul " + (window.SP_PO_SNAPSHOT_JAM || "?") + ".";
  spPesan_("sp-po-pesan", window.SP_PO_STATUS === "siap"
    ? "PO " + po + " dari tautan tidak ada di daftar PO — periksa nomornya, atau pilih PO di kotak Pilih PO."
    : sebab + " PO " + po + " dari tautan belum bisa dibuka — muat ulang halaman untuk mencoba lagi.", true);
}

/** Muat data tab "Loading" (perilaku lama spPilihPO). */
function spMuatDistribusi() {
  const idPO = window.SP_PO_AKTIF;
  if (!idPO) return;
  document.getElementById("sp-form").classList.add("hidden");
  document.getElementById("sp-memuat-po").classList.remove("hidden");

  const urutMuat = spMuatMulai_("spMuatDistribusi");   // v343 (PF-3)
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "getPOUntukDistribusi", idPurchaseOrder: idPO })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (spMuatBasi_("spMuatDistribusi", urutMuat)) return;   // v343 (PF-3): jawaban basi
    document.getElementById("sp-memuat-po").classList.add("hidden");
    if (!d || !d.success) {
      spPesan_("sp-po-pesan", (d && d.error) || "Gagal memuat rincian PO.", true);
      return;
    }
    window.SP_PO = d;
    spRenderForm();
    document.getElementById("sp-form").classList.remove("hidden");
  })
  .catch(function (e) {
    if (spMuatBasi_("spMuatDistribusi", urutMuat)) return;   // v343 (PF-3): jawaban basi
    document.getElementById("sp-memuat-po").classList.add("hidden");
    spPesan_("sp-po-pesan", spPesanGalat_(e, "Muat distribusi"), true);
  });
}

/* ============================================================
 * LANGKAH 2 -- ISI PEMBAGIAN
 * ============================================================ */

/**
 * Tabel isian. Tiap sel menampilkan SISA yang belum dibagi, dan input dibatasi
 * ke angka itu (max). Petugas tidak perlu menghitung sendiri berapa yang masih
 * boleh dibagi -- itu justru sumber kesalahan yang mau dihilangkan.
 */
/* ============================================================
 * v192 -- DAFTAR SPK PER LINE: kartu, pencarian, pratinjau dalam halaman
 * ============================================================
 * Sebelumnya satu baris datar per line, serahannya berjejer sebagai tautan
 * bergaris bawah yang membungkus ke baris berikutnya. Pada PO dengan 6 line
 * x 6 serahan, mata tidak punya tempat berpijak: nama line, qty, dan tautan
 * semuanya seukuran. Sekarang tiap line jadi kartu, serahan jadi chip
 * bernomor, dan ada kotak cari begitu linenya lebih dari empat.
 *
 * Tautan cetak dibuka sebagai PRATINJAU di dalam halaman (iframe
 * /p/cetak.html, origin sama sehingga sesi login ikut terbaca) -- bukan tab
 * baru. Mencetak enam SPK berarti enam tab yang harus ditutup satu per satu,
 * dan orang kehilangan tempatnya di halaman produksi. Tombol "Buka tab baru"
 * tetap ada untuk yang memang mau menyimpan berkasnya.
 *
 * Data tombol dititipkan lewat atribut data-*, BUKAN dirangkai ke dalam
 * onclick: nama line yang mengandung apostrof (mis. "Bu Ta'ah") akan memutus
 * string JavaScript-nya dan tombolnya mati tanpa pesan apa pun.
 */
function spDaftarSPKRangkaHtml_(jumlahLine) {
  const cari = jumlahLine > 4
    ? '<input class="sp-spk-cari" id="sp-spk-cari" type="search" ' +
      'placeholder="Cari line..." oninput="spRenderDaftarSPK_()" autocomplete="off"/>'
    : '';
  return '<div class="sp-spk-kepala">' +
      '<div class="sp-ringkas-judul">Sudah dibagi ke ' +
        '<span class="sp-spk-hitung">' + jumlahLine + ' line</span></div>' +
      cari +
    '</div>' +
    '<div class="sp-spk-list" id="sp-spk-list"></div>';
}

function spRenderDaftarSPK_() {
  const wadah = document.getElementById("sp-spk-list");
  if (!wadah) return;
  const idPO = window.SP_SPK_PO || "";
  const kotak = document.getElementById("sp-spk-cari");
  const cari = kotak ? kotak.value.trim().toLowerCase() : "";
  const daftar = (window.SP_SPK_LINE || []).filter(function (l) {
    return !cari || String(l.namaLine || "").toLowerCase().indexOf(cari) !== -1;
  });

  if (!daftar.length) {
    wadah.innerHTML = '<p class="sp-info">Tidak ada line bernama &#8220;' +
      rjdEscapeHtml_(cari) + '&#8221; di PO ini.</p>';
    return;
  }

  // Tombol pratinjau: seluruh datanya lewat data-*, dibaca spPratinjauDari_.
  const tombol_ = spTombolDok_;

  wadah.innerHTML = daftar.map(function (l) {
    const urlGabung = "/p/cetak.html?jenis=spk&id=" + encodeURIComponent(idPO) +
      "&line=" + encodeURIComponent(l.idLine);
    const urlRekap = "/p/cetak.html?jenis=rekapline&line=" + encodeURIComponent(l.idLine);
    const batch = l.batch || [];
    // @358 (PR-7): PENGEMBALIAN bukan serahan. Sejak @350 sebagian batch adalah baris pembalik
    // (turunan setoran pengembalian), dan sampai v313 strip ini menyebut semuanya "serahan" lalu
    // mencetak angkanya dengan tanda minus -- kartu Pak Ali berbunyi "3 serahan: 220, -70, -20"
    // padahal yang terjadi SATU serahan 220 pcs dan DUA pengembalian 90 pcs. Server mengirim
    // `jenis` sejak @358; di sini ia dipakai untuk tiga hal: label yang jujur, penomoran yang
    // hanya menghitung serahan, dan chip pengembalian TANPA tautan cetak.
    const serahan = batch.filter(function (b) { return b.jenis !== "pengembalian"; });
    const kembali = batch.filter(function (b) { return b.jenis === "pengembalian"; }), pindah = kembali.filter(function (b) { return b.pindahKe; }).length, pulang = kembali.length - pindah;   // 21 Des 2026: yang pindah ke line lain bukan pengembalian
    // Chip muncul kalau ada lebih dari satu serahan ATAU ada pengembalian. Pada satu serahan tanpa
    // pengembalian, SPK gabungan dan SPK serahan isinya identik -- dua tombol, satu dokumen.
    const chip = (serahan.length > 1 || kembali.length)
      ? '<div class="sp-spk-batch">' +
          '<span class="sp-spk-batch-lbl">' + serahan.length + ' serahan' +
            (pulang ? ' &#183; ' + pulang + ' pengembalian' : '') + (pindah ? ' &#183; ' + pindah + ' dipindahkan' : '') + '</span>' +
          batch.map(function (b) {
            const qty = (b.qtyMutlak !== undefined && b.qtyMutlak !== null) ? b.qtyMutlak : Math.abs(b.qty || 0);
            if (b.jenis === "pengembalian") {
              // SENGAJA bukan tombol: batch pembalik tidak punya SPK, dan sampai v313 tombolnya
              // ada lalu gagal dengan "<line> tidak punya jatah qty untuk PO ..." -- keterangan
              // palsu tentang keadaan produksi. Angkanya POSITIF dengan kata "kembali", bukan
              // minus tanpa keterangan: tanda minus saja menuntut pembacanya hafal @350.
              return '<span class="sp-batch-chip sp-batch-chip-kembali" title="' + (b.pindahKe ? 'Dipindahkan ke line lain; SPK-nya di line penerima.' : 'Pengembalian potongan ' +
                'dari line -- bukan serah-terima, jadi tidak ada SPK untuknya.') + '"><b>' + (b.pindahKe ? '&#8594;' : '&#8592;') + '</b>' +
                rjdEscapeHtml_(b.tanggalSerah || "-") +
                '<span>' + (b.pindahKe ? qty + ' pcs ke ' + rjdEscapeHtml_(b.pindahKe) : 'kembali ' + qty + ' pcs') + '</span></span>';
            }
            const n = serahan.map(function (x) { return x.idBatch; }).indexOf(b.idBatch) + 1;
            return tombol_("sp-batch-chip",
              '<b>' + n + '</b>' + rjdEscapeHtml_(b.tanggalSerah || "-") +
                '<span>' + qty + ' pcs' + (b.pindahDari ? ' dari ' + rjdEscapeHtml_(b.pindahDari) : '') + '</span>',
              urlGabung + "&batch=" + encodeURIComponent(b.idBatch),
              "SPK " + l.namaLine + " \u00b7 serahan " + n,
              (b.tanggalSerah || "-") + " \u00b7 " + qty + " pcs");
          }).join("") +
        '</div>'
      : '';

    return '<div class="sp-spk-kartu" data-line="' + rjdEscapeHtml_(l.idLine) + '">' +
      '<div class="sp-spk-atas">' +
        '<div class="sp-spk-nama">' + rjdEscapeHtml_(l.namaLine) +
          (l.targetSelesai
            ? '<span class="sp-ringkas-target">target ' + rjdEscapeHtml_(l.targetSelesai) + '</span>'
            : '<span class="sp-ringkas-target kosong">target belum diisi</span>') +
        '</div>' +
        '<div class="sp-spk-qty">' + l.qty + '<span>pcs</span></div>' +
      '</div>' +
      spRantaiLineHtml_(l.idLine) +   // v299
      '<div class="sp-spk-aksi">' +
        tombol_("sp-spk-btn utama", serahan.length > 1 ? "SPK gabungan" : "Cetak SPK",
          urlGabung, "SPK " + l.namaLine, "seluruh jatah line di PO ini") +
        tombol_("sp-spk-btn", "Rekap Line", urlRekap,
          "Rekap Line " + l.namaLine, "semua PO yang dipegang line ini") +
      '</div>' + chip +
    '</div>';
  }).join("");
}

/* ============================================================
 * v299 (7 Sep 2026) -- RANTAI PER LINE di kartu SPK & Rekap Line (butuh gs >= @331)
 * ============================================================
 * Sesi keempat opsi 1: hubungan SPK per line <-> setoran <-> QC akhirnya terbaca di satu
 * tempat. Tiap kartu line memuat keluar (potongan diserahkan) -> di line (belum disetor)
 * -> setor jadi-baju (+ menunggu konfirmasi) -> QC diperiksa / lolos / afkir / ditahan ->
 * belum di-QC, dari rute getRantaiLinePO. Angka negatif TIDAK disembunyikan: "belum QC -2"
 * berarti QC dicatat atas nama line yang tidak menyetor -- itu yang harus dilihat, bukan 0.
 */
window.SP_RANTAI = null;   // { idPurchaseOrder, perLine: {idLine: baris}, total, error }
function spMuatRantaiLine_(idPO) {
  if (!idPO) return;
  window.SP_RANTAI = { idPurchaseOrder: idPO, memuat: true, perLine: {} };
  fetch(SP_API_URL, { method: "POST", body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "getRantaiLinePO", idPurchaseOrder: idPO }) })
    .then(function (r) { return r.json(); }, spTandaiJaringan_)
    .then(function (d) {
      if (!window.SP_RANTAI || window.SP_RANTAI.idPurchaseOrder !== idPO) return;   // PO sudah berganti
      const perLine = {};
      if (d && d.success) (d.daftar || []).forEach(function (l) { perLine[l.idLine] = l; });
      window.SP_RANTAI = { idPurchaseOrder: idPO, perLine: perLine, total: d && d.success ? d.total : null,
        error: (d && d.success) ? "" : ((d && d.error) || "Gagal memuat rantai per line.") };
      spRenderDaftarSPK_();
    })
    .catch(function (e) {
      if (!window.SP_RANTAI || window.SP_RANTAI.idPurchaseOrder !== idPO) return;
      window.SP_RANTAI = { idPurchaseOrder: idPO, perLine: {}, total: null, error: spPesanGalat_(e, "Muat rantai line") };
      spRenderDaftarSPK_();
    });
}
function spRantaiLineHtml_(idLine) {
  const R = window.SP_RANTAI;
  if (!R || R.idPurchaseOrder !== window.SP_SPK_PO) return '<div class="sp-spk-rantai sp-spk-rantai-muat">Rantai keluar &#8594; setor &#8594; QC belum dimuat.</div>';
  if (R.memuat) return '<div class="sp-spk-rantai sp-spk-rantai-muat">Memuat rantai keluar &#8594; setor &#8594; QC...</div>';
  if (R.error) return '<div class="sp-spk-rantai sp-spk-rantai-galat">Rantai per line tidak terbaca: ' + rjdEscapeHtml_(R.error) + '</div>';
  const l = R.perLine[idLine];
  if (!l) return '<div class="sp-spk-rantai sp-spk-rantai-muat">Belum ada setoran maupun QC dari line ini.</div>';
  const angka_ = function (label, n, kelas) { return '<span class="sp-spk-rantai-item' + (kelas ? ' ' + kelas : '') + '">' + label + ' <b>' + n + '</b></span>'; };
  const belumKelas = l.belumQC > 0 ? "perlu" : (l.belumQC < 0 ? "negatif" : "beres");
  const diLineKelas = l.diLine < 0 ? "negatif" : "";
  // @359 (PR-9): "keluar" adalah kata BRUTO, dan sejak @350 angkanya NETO. Sampai v314 baris ini
  // mencetak "keluar 130 - kembali 90 - di line 0 - setor 130": empat angka berdampingan yang TIDAK
  // BISA DIJUMLAHKAN pembacanya (130 - 90 - 130 = -90, bukan 0), karena `kembali` sudah termuat di
  // dalam `keluar`. Diukur 10 Sep 2026 di PO 260804/Inara: 3 dari 6 line tampil begitu; tiga sisanya
  // "konsisten" hanya karena pengembaliannya nol.
  //
  // Yang diganti KATANYA, bukan bilangannya: "jatah" menyebut apa yang benar-benar jadi tanggungan
  // line sekarang, dan itu memang neto. Angka brutonya tidak hilang -- ia pindah ke keterangan
  // terpisah di bawah, tempat ia bisa berdiri sebagai sejarah tanpa ikut dijumlah.
  let html = '<div class="sp-spk-rantai">' +
    angka_("jatah", l.keluar) + angka_("di line", l.diLine, diLineKelas) +
    angka_("setor", l.setor) + (l.setorMenunggu ? angka_("menunggu", l.setorMenunggu, "tunggu") : "") +
    angka_("QC", l.diperiksa) + angka_("lolos", l.lolos) + (l.afkir ? angka_("afkir", l.afkir, "afkir") : "") + (l.ditahan ? angka_("ditahan", l.ditahan, "tunggu") : "") +
    angka_("belum QC", l.belumQC, belumKelas) + '</div>';
  // @359: sejarahnya dicetak TERPISAH dan hanya kalau memang ada pengembalian -- baris ini yang
  // menjawab "kok jatahnya 130, bukankah SPK-nya 220?". `keluarBruto`/`kembaliDist` datang dari
  // LEDGER YANG SAMA dengan `keluar`, jadi ketiganya selalu rekonsiliasi (bruto - kembali = jatah).
  // Kalau gs masih < @359 field-nya tidak ada, dan baris ini cukup tidak muncul.
  const bruto = Number(l.keluarBruto || 0), kembaliDist = Number(l.kembaliDist || 0), pindah = Number(l.pindahKeluar || 0);
  if (kembaliDist > 0 && bruto > 0) {
    html += '<div class="sp-spk-rantai-asal">pernah diserahkan <b>' + bruto + '</b> pcs' +
      (kembaliDist !== pindah ? ' &#183; dikembalikan <b>' + (kembaliDist - pindah) + '</b> pcs' : '') + (pindah ? ' &#183; dipindahkan ke line lain <b>' + pindah + '</b> pcs' : '') +
      ' &#183; jatah sekarang <b>' + (bruto - kembaliDist) + '</b> pcs</div>';
  }
  if ((l.warna || []).length > 1 || (l.warna || []).some(function (w) { return w.belumQC !== 0; })) {
    html += '<div class="sp-spk-rantai-warna">' + l.warna.map(function (w) {
      return '<span>' + rjdEscapeHtml_(w.warna || "-") + ': setor ' + w.setor + ' &#183; QC ' + w.diperiksa + ' &#183; lolos ' + w.lolos +
        (w.belumQC ? ' &#183; <b class="' + (w.belumQC > 0 ? 'perlu' : 'negatif') + '">belum ' + w.belumQC + '</b>' : '') + '</span>';
    }).join("") + '</div>';
  }
  return html;
}

/**
 * v193 -- satu pembuat tombol pratinjau untuk SELURUH halaman produksi.
 *
 * Datanya dititipkan lewat data-*, tidak pernah dirangkai ke dalam onclick:
 * nama line atau nomor dokumen yang mengandung apostrof akan memutus string
 * JavaScript-nya, dan tombolnya mati tanpa pesan apa pun.
 */
function spTombolDok_(kelas, teks, url, judul, sub) {
  return '<button class="' + kelas + '" type="button" onclick="spPratinjauDari_(this)" ' +
    'data-url="' + spEsc_(url) + '" data-judul="' + spEsc_(judul) + '" ' +
    'data-sub="' + spEsc_(sub || "") + '">' + teks + '</button>';
}

function spPratinjauDari_(btn) {
  if (!btn) return;
  spPratinjauDok_(btn.dataset.url, btn.dataset.judul, btn.dataset.sub);
}

/**
 * Pratinjau dokumen cetak DI DALAM halaman. Iframe menunjuk /p/cetak.html di
 * origin yang sama, jadi sesi (db_session) terbaca tanpa login ulang, dan
 * print() dari sini mencetak isi iframe -- bukan halaman produksi di
 * belakangnya.
 *
 * NAMA sengaja *Dok_ , bukan *Pratinjau_ : spTutupPratinjau_/#sp-pratinjau
 * sudah dipakai pratinjau GAMBAR marker sejak v128. Dua fungsi bernama sama
 * di satu berkas tidak melempar error apa pun -- yang belakangan menang
 * diam-diam, dan pratinjau marker akan mati tanpa jejak.
 */
function spPratinjauDok_(url, judul, sub) {
  if (!url) return;
  spTutupPratinjauDok_();   // satu pratinjau saja pada satu waktu
  const ov = document.createElement("div");
  ov.className = "rjd-modal-overlay";
  ov.id = "sp-dok-ov";
  ov.innerHTML =
    '<div class="rjd-modal sp-dok">' +
      '<div class="rjd-modal-head">' +
        '<div><div class="rjd-modal-title">' + rjdEscapeHtml_(judul || "Dokumen") + '</div>' +
          '<div class="rjd-modal-sub">' + rjdEscapeHtml_(sub || "") + '</div></div>' +
        '<button class="rjd-modal-close" onclick="spTutupPratinjauDok_()" type="button" ' +
          'aria-label="Tutup">&#10005;</button>' +
      '</div>' +
      '<div class="rjd-modal-body sp-dok-body">' +
        '<div class="sp-dok-muat" id="sp-dok-muat">Memuat dokumen...</div>' +
        '<iframe id="sp-dok-frame" title="Pratinjau dokumen" src="' + spEsc_(url) + '"></iframe>' +
      '</div>' +
      '<div class="rjd-modal-foot">' +
        '<a class="sp-spk-btn" href="' + spEsc_(url) + '" rel="noopener" target="_blank">Buka tab baru</a>' +
        '<button class="sp-spk-btn utama" onclick="spCetakPratinjauDok_()" type="button">Cetak</button>' +
      '</div>' +
    '</div>';
  ov.addEventListener("click", function (e) { if (e.target === ov) spTutupPratinjauDok_(); });
  document.body.appendChild(ov);
  // v202: dokumen bisa SUDAH selesai dimuat sebelum pendengar terpasang --
  // terjadi kalau /p/cetak.html masih di cache. Spanduk "Memuat dokumen..."
  // ber-position:absolute, jadi ia MENUTUPI dokumennya, bukan sekadar hiasan
  // di belakang: yang terlihat orang adalah modal yang menggantung selamanya.
  // Karena itu keadaan iframe diperiksa sekali di sini, tidak hanya ditunggu.
  const f = document.getElementById("sp-dok-frame");
  function lepasSpanduk_() {
    const m = document.getElementById("sp-dok-muat");
    if (m) m.remove();
  }
  if (f) {
    f.addEventListener("load", lepasSpanduk_);
    try {
      const d = f.contentDocument;
      if (d && d.readyState === "complete") lepasSpanduk_();
    } catch (e) { /* beda origin -- biarkan pendengar yang bekerja */ }
  }
  document.body.style.overflow = "hidden";
  document.addEventListener("keydown", spEscDok_);
}

function spEscDok_(e) { if (e.key === "Escape") spTutupPratinjauDok_(); }

function spTutupPratinjauDok_() {
  const ov = document.getElementById("sp-dok-ov");
  if (!ov) return;
  ov.remove();
  document.body.style.overflow = "";
  document.removeEventListener("keydown", spEscDok_);
}

function spCetakPratinjauDok_() {
  const f = document.getElementById("sp-dok-frame");
  if (!f || !f.contentWindow) { alert("Dokumen belum selesai dimuat."); return; }
  f.contentWindow.focus();
  f.contentWindow.print();
}

function spRenderForm() {
  const po = window.SP_PO;
  if (!po) return;

  // Dropdown line
  const selLine = document.getElementById("sp-line");
  selLine.innerHTML = '<option value="">-- Pilih line penerima --</option>' +
    (po.daftarLine || []).map(function (l) {
      return '<option value="' + rjdEscapeHtml_(l.idLine) + '">' +
        rjdEscapeHtml_(l.namaLine) + (l.lokasi ? " (" + rjdEscapeHtml_(l.lokasi) + ")" : "") +
        '</option>';
    }).join("");
  if (!(po.daftarLine || []).length) {
    spPesan_("sp-po-pesan", "Belum ada line terdaftar. Isi dulu sheet SD Master Line.", true);
  }

  // Ringkasan pembagian yang sudah ada -- v192: kartu per line, kotak cari,
  // dan pratinjau dokumen di dalam halaman. Lihat spRenderDaftarSPK_.
  const rk = document.getElementById("sp-ringkas");
  if ((po.perLine || []).length) {
    window.SP_SPK_PO = po.idPurchaseOrder;
    window.SP_SPK_LINE = po.perLine;
    rk.innerHTML = spDaftarSPKRangkaHtml_(po.perLine.length);
    spMuatRantaiLine_(po.idPurchaseOrder);   // v299: keluar -> setor -> QC per line (gs >= @331)
    spRenderDaftarSPK_();
    rk.classList.remove("hidden");
  } else {
    rk.innerHTML = '';
    rk.classList.add("hidden");
  }

  // Kolom size yang BENAR-BENAR dipakai PO ini saja -- kalau semua 10 kolom
  // ditampilkan, tabelnya penuh kolom kosong dan sulit dibaca di HP.
  const dipakai = {};
  po.baris.forEach(function (b) {
    Object.keys(b.sizeQty).forEach(function (sz) { dipakai[sz] = true; });
  });
  const kolom = po.sizeKolom.filter(function (sz) { return dipakai[sz]; });
  window.SP_KOLOM = kolom;

  document.getElementById("sp-tabel").innerHTML =
    '<div class="sp-tabelwrap"><table class="sp-tabel"><thead><tr>' +
      '<th>Artikel / Warna</th>' +
      kolom.map(function (sz) { return '<th class="num">' + rjdEscapeHtml_(sz) + '</th>'; }).join("") +
      '<th class="num">Total</th>' +
    '</tr></thead><tbody>' +
    po.baris.map(function (b, i, semua) {
      const habis = b.totalSisa <= 0;
      // ---- Kelompok per ITEM (v108) ----
      // Baris dikelompokkan per (artikel+style) dengan baris header + subtotal
      // sisa item. DIPILIH kelompok, BUKAN filter: satu serahan ke line sering
      // campuran beberapa item -- filter memaksa admin submit berkali-kali
      // untuk satu serahan (mengubah alur kerja), kelompok hanya merapikan
      // pandangan. Nama item tidak diulang lagi di tiap baris warna.
      const kunciItem = [b.artikel, b.style].filter(Boolean).join(" / ") || "(tanpa nama)";
      const kunciSebelum = i > 0
        ? ([semua[i-1].artikel, semua[i-1].style].filter(Boolean).join(" / ") || "(tanpa nama)")
        : null;
      let kepala = "";
      if (kunciItem !== kunciSebelum) {
        let sisaItem = 0, qtyItem = 0;
        semua.forEach(function (x) {
          const k = [x.artikel, x.style].filter(Boolean).join(" / ") || "(tanpa nama)";
          if (k !== kunciItem) return;
          sisaItem += (x.totalSisa > 0 ? x.totalSisa : 0);
          qtyItem += (x.totalQty || 0);
        });
        kepala = '<tr class="sp-grup-item"><td colspan="' + (kolom.length + 2) + '">' +
          rjdEscapeHtml_(kunciItem) +
          '<span class="sp-grup-sisa">' + (sisaItem > 0
            ? 'sisa ' + sisaItem + ' dari ' + qtyItem + ' pcs'
            : 'sudah dibagi semua') + '</span></td></tr>';
      }
      return kepala + '<tr' + (habis ? ' class="sp-habis"' : '') + '>' +
        // @363 (P10 #22): server sudah mengirim `b.keluar` dan `b.dikembalikan` sejak @353,
        // lengkap dengan komentar yang MENJANJIKAN pemakaiannya ("angkanya tetap dibaca supaya
        // bisa DITAMPILKAN"), tapi tidak satu pun pernah dirender -- kode mati selama tujuh hari.
        // Akibatnya baris ini berbunyi "sisa 72 dari 220 pcs" tanpa satu kata pun tentang KE MANA
        // 148 sisanya pergi: sebagian ke line, sebagian keluar ke klien, sebagian kembali lagi.
        // Yang paling tidak punya pengganti adalah `keluar`: potongan yang diambil klien mengurangi
        // kolom sisa DI BARIS YANG SAMA yang menghitungnya, dan tidak ada layar lain yang
        // menyebutkannya di konteks ini.
        '<td><div class="sp-warna">' + rjdEscapeHtml_(b.warna || "-") + '</div>' +
          '<div class="sp-sisa-info">' + (habis ? 'sudah dibagi semua'
            : ('sisa ' + b.totalSisa + ' dari ' + b.totalQty + ' pcs')) +
            (function () {
              const jml = function (o) {
                return Object.keys(o || {}).reduce(function (a, k) { return a + (Number(o[k]) || 0); }, 0);
              };
              const kel = jml(b.keluar), kem = jml(b.dikembalikan);
              if (!kel && !kem) return '';
              const bagian = [];
              if (kel) bagian.push(kel + ' keluar ke klien');
              // "kembali dari line" SUDAH ditambahkan lagi ke kolam ini (itu memang benar sejak
              // @350: potongan yang dikembalikan boleh dibagikan lagi). Disebutkan supaya kolam
              // yang bertambah karena pengembalian tidak tampak identik dengan kolam yang memang
              // belum pernah dibagi -- dua keadaan berbeda tidak boleh tampak sama.
              if (kem) bagian.push(kem + ' kembali dari line');
              return '<div class="sp-sisa-asal">' + bagian.join(' &#183; ') + '</div>';
            })() +
          '</div></td>' +
        kolom.map(function (sz) {
          const order = b.sizeQty[sz] || 0;
          const sisa = b.sisa[sz] === undefined ? 0 : b.sisa[sz];
          if (!order) return '<td class="num sp-kosong">&#183;</td>';
          if (sisa <= 0) return '<td class="num sp-kosong" title="sudah dibagi semua">0</td>';
          return '<td class="num"><input class="sp-qty" type="number" min="0" max="' + sisa + '"' +
            ' data-baris="' + i + '" data-size="' + rjdEscapeHtml_(sz) + '"' +
            ' oninput="spHitungTotal()" placeholder="0"/>' +
            '<div class="sp-maks">/' + sisa + '</div></td>';
        }).join("") +
        '<td class="num sp-total-baris" id="sp-tot-' + i + '">0</td>' +
      '</tr>';
    }).join("") +
    '</tbody></table></div>';

  // Tanggal serah default hari ini
  const t = new Date();
  const inp = document.getElementById("sp-tanggal");
  if (inp && !inp.value) {
    inp.value = t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") +
      "-" + String(t.getDate()).padStart(2, "0");
  }
  spDraftPulih_("bagi");   // v344 (PF-5)
  spHitungTotal();
}

/** Hitung ulang total per baris & keseluruhan tiap ada ketikan. */
/* ============================================================
 * MESIN HITUNG TABEL PER-SIZE (v353, AUDIT-PRODUKSI PF-9)
 * ============================================================
 * Menggantikan spHitungTotal / spHitungTotalCutting / spHitungKeluar_ /
 * spHitungTotalSetor yang 92 baris dan 48-88% identik (diukur difflib atas token
 * ternormalkan, 15 Sep 2026). Yang dipusatkan di sini bukan cuma barisnya: hook
 * draft PF-5, penanda `sp-lebih`, dan pembaruan total per baris kini SATU tempat,
 * jadi perbaikan berikutnya tidak perlu diulang empat kali -- itu alasan PF-9 ada.
 *
 * KELUARGA RENDER-nya SENGAJA TIDAK disatukan: terukur hanya 30-57% mirip
 * (rata-rata ~43%), jadi satu mesin di sana berarti percabangan per-form yang
 * berat -- abstraksi bocor yang membuat perbaikan LEBIH sulit. Lihat
 * AUDIT-PRODUKSI.md PF-9.
 *
 * Tiga medan cfg di bawah ada semata-mata untuk MEMPERTAHANKAN perbedaan yang
 * sudah ada, bukan karena rancangan. Jangan "dirapikan" tanpa mengukur:
 *   wajibPo     -- bagi & cutting berhenti kalau state-nya kosong (total TIDAK
 *                  diperbarui); keluar & setoran tetap memperbarui. Perilaku beda.
 *   tandaiLebih -- cutting TIDAK menandai `sp-lebih`, dan itu BENAR: kotak
 *                  `sp-cut-qty` tidak punya atribut `max` karena cutting mencatat
 *                  berapa yang SUNGGUH dipotong, yang sah melebihi order. Mesin
 *                  yang selalu menandai akan mencap SETIAP entri cutting "melebihi".
 *   nolSaja     -- cutting memakai `total === 0`, tiga lainnya `total <= 0`, jadi
 *                  total NEGATIF masih bisa disimpan di cutting. Ketidakseragaman
 *                  NYATA, ditandai [UKUR DULU] di AUDIT-PRODUKSI.md -- dipertahankan
 *                  di sini supaya refactor ini netral perilaku. Gerbang
 *                  uji/banding-tabelsize.py merekam `tombol.negatif` justru untuk
 *                  itu: menyeragamkannya akan terlihat sebagai satu sel yang berubah.
 */
function spHitungTabelSize_(cfg) {
  const po = window[cfg.state];
  if (cfg.wajibPo && !po) return;
  const perBaris = {};
  let total = 0;
  document.querySelectorAll("." + cfg.kelas).forEach(function (inp) {
    const i = inp.dataset.baris;
    const v = Number(inp.value) || 0;
    // Ditandai di layar; backend tetap menolak juga (pengaman berlapis).
    if (cfg.tandaiLebih) inp.classList.toggle("sp-lebih", v > (Number(inp.max) || 0));
    perBaris[i] = (perBaris[i] || 0) + v;
    total += v;
  });
  ((po && po.baris) || []).forEach(function (b, i) {
    const el = document.getElementById(cfg.awalanTot + i);
    if (el) el.textContent = perBaris[i] || 0;
  });
  const elTotal = document.getElementById(cfg.idTotal);
  if (elTotal) elTotal.textContent = total;
  const btn = document.getElementById(cfg.idBtn);
  if (btn) btn.disabled = cfg.nolSaja ? (total === 0) : (total <= 0);
  spDraftSimpan_(cfg.draf);   // v344 (PF-5): pengumpul draft = pengumpul total, jadi tiap ketikan tersimpan
}

function spHitungTotal() {
  spHitungTabelSize_({ state: "SP_PO", wajibPo: true, kelas: "sp-qty", tandaiLebih: true,
    awalanTot: "sp-tot-", idTotal: "sp-total", idBtn: "sp-simpan-btn", draf: "bagi" });
}

function spSimpan() {
  const po = window.SP_PO;
  if (!po) return;
  if (!spPoFormSah_(po.idPurchaseOrder, "Form bagi ke line")) return;   // v343 (PF-3)
  if (!spSesiSiap_()) return;   // v344 (PF-5): sesi terbukti habis -> jangan kirim

  const idLine = document.getElementById("sp-line").value;
  if (!idLine) { alert("Pilih dulu line yang menerima potongan."); return; }

  // Kumpulkan per baris warna
  const perBaris = {};
  document.querySelectorAll(".sp-qty").forEach(function (inp) {
    const v = Number(inp.value) || 0;
    if (v <= 0) return;
    const i = inp.dataset.baris;
    if (!perBaris[i]) perBaris[i] = {};
    perBaris[i][inp.dataset.size] = v;
  });

  const barisKirim = Object.keys(perBaris).map(function (i) {
    const b = po.baris[i];
    return {
      noSO: b.noSO, brand: b.brand, artikel: b.artikel, style: b.style,
      warna: b.warna, sizeQty: perBaris[i]
    };
  });
  if (!barisKirim.length) { alert("Belum ada qty yang diisi."); return; }

  const btn = document.getElementById("sp-simpan-btn");
  btn.disabled = true;
  btn.textContent = "Menyimpan...";

  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({
      idToken: SP_ID_TOKEN,
      action: "simpanDistribusiPotongan",
      payload: {
        idPurchaseOrder: po.idPurchaseOrder,
        idLine: idLine,
        tanggalSerah: document.getElementById("sp-tanggal").value || "",
        targetSelesai: (document.getElementById("sp-target") || {}).value || "",
        diterimaOleh: document.getElementById("sp-diterima").value || "",
        catatan: document.getElementById("sp-catatan").value || "",
        baris: barisKirim
      }
    })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (h) {
    btn.disabled = false;
    btn.textContent = "Simpan Pembagian";
    if (!h || !h.success) {
      alert((h && h.error) || "Gagal menyimpan pembagian.");
      return;
    }
    // Tautan cetak langsung muncul -- itu tujuan seluruh halaman ini.
    spDraftHapus_("bagi");   // v344 (PF-5): sudah tersimpan -> draft tidak boleh kembali
    const kotak = document.getElementById("sp-sukses");
    kotak.innerHTML =
      '<div class="sp-sukses-isi">' +
        '<b>' + h.totalQty + ' pcs</b> tersimpan untuk <b>' + rjdEscapeHtml_(h.namaLine) + '</b>' +
        ' (' + h.jumlahBaris + ' baris warna).' +
        // P17 PX-2 (butuh gs >= @401): server kini menjawab kembar HANYA untuk kiriman ulang dengan ISI yang sama --
        // layar harus mengatakannya, bukan 'tersimpan' seolah pembagian baru (pola setoran :5387).
        (h.kembar ? ' <i>(sudah tersimpan sebelumnya -- tidak dicatat dua kali)</i>' : '') +
        // v186: tautan utama = SPK BATCH INI (yang barusan disimpan). Kertas
        // yang ikut ke tumpukan potongan harus memuat tumpukan itu saja.
        // v193: pratinjau di dalam halaman -- sesudah menyimpan, orang masih
        // berada di tengah pekerjaan membagi; tab baru membuang tempatnya.
        spTombolDok_("sp-cetak-btn", "Cetak SPK serahan ini",
          "/p/cetak.html?jenis=spk&id=" + encodeURIComponent(h.idPurchaseOrder) +
            "&line=" + encodeURIComponent(h.idLine) +
            (h.idBatch ? "&batch=" + encodeURIComponent(h.idBatch) : ""),
          "SPK " + h.namaLine, "serahan yang baru disimpan \u00b7 " + h.totalQty + " pcs") +
        spTombolDok_("sp-tautan sp-tautan-btn", "SPK gabungan " + rjdEscapeHtml_(h.namaLine),
          "/p/cetak.html?jenis=spk&id=" + encodeURIComponent(h.idPurchaseOrder) +
            "&line=" + encodeURIComponent(h.idLine),
          "SPK " + h.namaLine, "seluruh jatah line di PO ini") +
      '</div>';
    kotak.classList.remove("hidden");
    // Muat ulang supaya kolom sisa & ringkasan line ikut ter-update -- kalau
    // tidak, layar menampilkan sisa yang sudah basi dan pembagian berikutnya
    // dihitung dari angka salah.
    spSesudahTulis_("distribusi");   // v312 (P7 PF-1)
    spMuatDistribusi();
  })
  .catch(function (e) {
    btn.disabled = false;
    btn.textContent = "Simpan Pembagian";
    alert(spPesanGalat_(e, "Simpan"));
  });
}

/* ============================================================
 * TAB 1 -- HASIL CUTTING (qty potong AKTUAL)
 * ============================================================
 * Titik kontrol kuantitas yang selama ini hilang dari sistem:
 *
 *     qty order  ->  QTY POTONG  ->  dibagi ke line  ->  output
 *
 * Tanpa angka potong, saat barang kirim tidak sama dengan order, tidak ada
 * yang bisa menjawab di titik mana selisihnya lahir. Untuk order CMT (kain
 * dari klien) ini lebih penting lagi: tanpa catatan potong + kain terpakai,
 * RJD tidak punya dasar apa pun saat klien menagih kekurangan barang.
 *
 * BEDA SIKAP dengan tab Loading: di sini TIDAK ADA batas atas. Overcut
 * (potong lebih untuk cadangan) itu praktik normal, dan memblokirnya cuma
 * akan bikin petugas mengisi angka bohong supaya tersimpan. Selisih terhadap
 * order tetap ditampilkan, tapi sebagai INFORMASI, bukan penghalang.
 * ============================================================ */

/** Pindah tab. Data tiap tab dimuat MALAS -- baru diambil saat tabnya dibuka. */
/**
 * ============================================================
 * PENYARINGAN TAB PER BAGIAN
 * ============================================================
 * Tab yang bukan bagiannya TIDAK ditampilkan. Ini menyelesaikan sebagian besar
 * masalah, karena penyebab data dobel/kosong biasanya kebingungan siapa yang
 * bertanggung jawab -- bukan niat mengisi punya orang lain.
 *
 * MURNI KENYAMANAN. Penolakan sebenarnya ada di pastikanBagianBoleh_
 * (akses-role.gs): siapa pun yang tahu nama rutenya bisa memanggilnya
 * langsung, dan menyembunyikan tombol tidak menghalangi itu.
 *
 * Tab "Riwayat" TIDAK pernah disembunyikan -- melihat catatan bagian lain itu
 * justru yang membuat serah terima antar bagian bisa diperiksa.
 */
/**
 * ============================================================
 * NAVIGASI DUA TINGKAT (v110) -- fase di atas, langkah di bawah
 * ============================================================
 * Peta tab hidup di SINI SAJA; kedua bar dirender dari peta ini
 * (markup template cuma dua wadah kosong). Aturan nama dari
 * KAMUS-ISTILAH-SIMPRO: fase = nama divisi, subtab = Indonesia.
 *
 * Subtab memakai ID TAB LAMA apa adanya -- spSwitchTab, wildcard panel
 * sp-panel-* (v105), penyaring bagian, dan semua pemanggil programatik
 * (mis. lompatan gelaran->cutting) bekerja tanpa diubah.
 *
 * Konfirmasi (v116): dua subtab bermode -- konfpot (Sewing) & konfset
 * (Finishing) -- adalah dua pintu ke SATU panel fisik sp-panel-konf
 * (alias di spSwitchTab). Subtab yang menentukan mode; sakelar internal
 * lama dipensiunkan.
 *
 * Approval (Sampel) & Packing/Stok BELUM di peta -- cetak biru melarang
 * tab lahir kosong; masuk begitu form-nya jadi.
 */
const SP_FASE_PETA = [
  // v156: SOP paling kiri -- panduan kerja mestinya yang pertama terlihat
  // orang baru. Tapi ia TIDAK dijadikan fase awal (lihat spTerapkanBagian_):
  // yang membuka halaman ini tiap hari datang untuk bekerja, bukan membaca.
  ["sop", "SOP", [["sop", "SOP"]]],
  // v157: keluhan tim saat uji coba -- tiap tab meminta nomor PO, tapi tidak
  // ada tempat melihat order mana yang sedang berjalan. Orang harus membuka
  // halaman Orderan di tab browser lain, mencatat nomornya, lalu kembali.
  //
  // TIDAK memindahkan halaman Orderan ke sini: daftarnya SUDAH ada di memori
  // halaman ini (SP_DAFTAR_PO, dipakai kotak Pilih PO). Yang kurang cuma
  // tempat melihatnya utuh. Nol rute baru, nol fetch tambahan.
  //
  // Soal harga terselesaikan sendiri: getDaftarPO tidak pernah mengirim
  // harga ke halaman produksi. Pemisahan barang vs uang sudah ada sejak awal
  // dan tidak perlu dilonggarkan lalu ditambal filter.
  // v160: subtab kedua "Detail Order" -- isi SPK produksi tanpa harus mencetak.
  // v339: "Orderan Masuk" PALING KIRI -- urutannya mengikuti urutan hidup
  // sebuah order: pengajuan klien -> disetujui jadi PO -> rinciannya. Subtab
  // ini hanya LAHIR untuk peran ber-area "order" (lihat spTabBoleh_), jadi
  // untuk staf lantai deret ini tetap dua seperti sebelumnya.
  ["orderan", "Orderan", [["ordermasuk", "Orderan Masuk"], ["orderan", "Orderan Berjalan"], ["detailorder", "Detail Order"]]],
  ["polamarker", "Pola & Marker", [["pola", "Pola"], ["marker", "Marker"]]],
  ["sampel",     "Sampel",        [["sampel", "Sampel"], ["approval", "Approval"]]],
  // v181: QC pindah ke rumah pemiliknya. Tiga pintu, SATU panel fisik
  // sp-panel-qc (alias, pola konfpot/konfset v116), tahap TERKUNCI per pintu.
  // Alasannya sederhana: tim cutting tidak akan pernah membuka fase Finishing
  // untuk mencatat cacat potong -- selama formnya di sana, QC Potong kosong
  // selamanya (terbukti: 0 catatan sampai v180). Keputusan 24 Agu 2026:
  // Potong & Jahit self-check oleh timnya, Finishing tetap orang QC --
  // pagarnya ditegakkan backend per tahap (pastikanBagianTahapQC_).
  ["cutting",    "Cutting",       [["gelar", "Gelaran"], ["cutting", "Hasil Potong"], ["qcpot", "QC Potong"]]],
  // v145: subtab "Siapkan Potongan" menutup celah peran yang membingungkan
  // lantai (22 Agu). "Bagi ke Line" itu KEPUTUSAN (qty per line + target
  // selesai); tim loading cuma MENYIAPKAN fisiknya. Dua pekerjaan berbeda
  // sekarang punya pintunya masing-masing di dalam satu rumah.
  //
  // v151: "Potongan Keluar" DIPINDAH ke sini dari fase Cutting. Alasannya
  // bukan soal urutan waktu (di lantai memang terjadi sebelum loading),
  // melainkan APA YANG DIKERJAKAN TERHADAP POOL:
  //
  //     Cutting  MENGISI pool   (Gelaran -> Hasil Potong)
  //     Loading  MENGELOLA pool (keluar ke line / keluar ke klien)
  //
  // "Bagi ke Line" dan "Potongan Keluar" adalah DUA PINTU KELUAR dari pool
  // yang sama, dengan batas qty dari rumus yang sama persis -- kodenya pun
  // begitu: getPOUntukPotonganKeluar_ memakai getPOUntukDistribusi_ sebagai
  // basisnya. Menaruhnya di fase berbeda menyembunyikan hubungan itu, dan
  // orang yang hendak membagi 990 pcs tidak melihat bahwa 30 sudah keluar.
  //
  // v152: urutan mengikuti SIFAT pekerjaan, bukan seberapa sering dipakai --
  // prinsip yang sama dengan alasan tab ini pindah fase:
  //
  //     1-2  Bagi ke Line + Potongan Keluar  -> dua pintu keluar pool (KEPUTUSAN)
  //     3    Siapkan Potongan                -> EKSEKUSI fisik
  //     4    SPK & Rekap                     -> DOKUMEN
  //
  // Dua pintu pool berdampingan itu yang penting: orang yang hendak membagi
  // 990 pcs melihat "Potongan Keluar" persis di sebelahnya, jadi pertanyaan
  // "apa ada yang sudah keluar?" muncul sebelum ia membagi, bukan sesudah.
  ["loading",    "Loading",       [["bagi", "Bagi ke Line"], ["keluar", "Potongan Keluar"], ["siapkan", "Siapkan Potongan"], ["spkrekap", "SPK dan Rekap Line"]]],
  ["sewing",     "Sewing",        [["konfpot", "Terima Potongan"], ["qcjahit", "QC Jahit"], ["setor", "Setoran ke Finishing"]]],
  ["finishing",  "Finishing",     [["konfset", "Terima Setoran"], ["qc", "QC Finishing"], ["btj", "BTJ"], ["qcring", "Ringkasan QC"]]],
  // v419 (SPEC-PACKING 1C, butuh gs >= @447): Packing di antara stok dan surat jalan -- urutan kerja lantainya:
  // lihat yang siap, kemas ke plastik & karung, baru kirim.
  ["packing",    "Packing & Kirim", [["stok", "Siap Kirim"], ["kemas", "Packing"], ["terkirim", "Terkirim"]]],
  // v410 (butuh gs >= @437, keputusan Femri 3 Nov 2026): ujung rantai -- laporan produksi per PO (sama dengan dokumen cetak) dan
  // daftar PO yang rantainya belum seimbang. Sesudah Packing karena ia merangkum semua fase sebelumnya; baca saja.
  ["laporan",    "Laporan",       [["lprpo", "Laporan per PO"], ["lprselisih", "Daftar Selisih"]]],
  ["riw",        "Riwayat",       [["riw", "Riwayat"]]],
  // ROADMAP-ERP Tahap 1 sub-rilis C (v379): master berkode yang dirujuk semua transaksi sejak gs @411.
  // Paling kanan karena ia data RUJUKAN, bukan langkah kerja; semua staf boleh melihat, yang boleh
  // mengubah full/admin (server: erpBolehUbah_). Tiga subtab, SATU panel fisik sp-panel-master yang
  // dibuat JS (spPanelMaster_) -- template Blogger tidak disentuh.
  ["master",     "Master",        [["mwarna", "Warna"], ["msize", "Size"], ["mkain", "Kain"]]],
  // ROADMAP-ERP Tahap 2C (v380): permintaan beli (siapa pun) & terima barang (bagian gudang). Nol rupiah (getPembelianLantai).
  ["beli",       "Beli",          [["pbeli", "Permintaan Beli"], ["terima", "Terima Barang"], ["gudang", "Stok dan Opname"], ["mrp", "Kebutuhan Bahan"]]]   // v381: Tahap 3C (tab `stok` = Stok Siap Kirim, sudah ada); v387: Tahap 7B MRP
];

/** Boleh-tidaknya satu tab untuk pemakai -- dari peta bagian, BUKAN dari DOM. */
/**
 * ============================================================
 * v156: SEMUA TAB TERLIHAT, YANG DIBATASI CUMA MENGISI
 * ============================================================
 * Sampai v155 tab yang bukan bagian pemakai TIDAK DILAHIRKAN sama sekali.
 * Akibatnya asimetri penuh: yang mencatat tahu, yang dicatat tidak. Kepala
 * line tidak bisa memeriksa apakah angka yang tercatat dibagi ke dia benar,
 * dan tim cutting tidak pernah tahu hasil potongnya berakhir di mana.
 *
 * Padahal pemeriksa terbaik atas sebuah catatan adalah orang yang pekerjaannya
 * dicatat -- dan itu gratis. Sejak v156 semua tab dibuka; yang dijaga cuma
 * kemampuan MENGISI.
 *
 * AMAN, bukan sekadar bisa dipaksakan: penegakan sebenarnya ada di BACKEND
 * (BAGIAN_PER_AKSI + pastikanBagianBoleh_ di akses-role.gs), per AKSI. Yang
 * di frontend ini lapisan kedua -- mencegah orang mengisi form panjang lalu
 * ditolak server, dan menandai dengan jujur tab mana yang bukan miliknya.
 *
 * Halaman produksi seluruhnya data BARANG (qty, lokasi, tanggal). Harga, HPP,
 * dan upah tidak pernah ada di sini -- itu sudah dipisah ke halaman lain
 * dengan gerbang peran, dan pemisahan itu TIDAK ikut dilonggarkan.
 */
function spTabBoleh_(tab) {
  // v156: semua tab PRODUKSI terlihat; yang dibatasi cuma MENGISI
  // (spTabEditBoleh_). v339 menambah SATU pengecualian, dan cuma satu --
  // lihat alasannya di kepala blok SUBTAB "ORDERAN MASUK" di bawah.
  //
  // Fungsi ini memang sempat jadi stub (`return true`) sejak v156. Ia tidak
  // dihapus karena SUDAH tersambung ke dua tempat yang menentukan: pemilihan
  // subtab awal di spPilihFase_ dan tampil-tidaknya bar subtab di
  // spRenderSub_. Menghidupkannya kembali = nol konsep baru.
  if (window.SP_LIHAT_SAJA) return tab === "orderan" || (typeof hbPindah_ === "function" && hbPindah_(tab));   // isi tab Order; lihat spTerapkanBagian_
  if (tab === "ordermasuk") return spBisaOrderMasuk_();
  return true;
}

/** Boleh MENGISI tab ini? Ini yang menggantikan peran lama spTabBoleh_. */
function spTabEditBoleh_(tab) {
  if (window.SP_LIHAT_SAJA) return false;
  if (window.SP_BAGIAN_SEMUA !== false) return true;   // peran belum datang / admin
  const perlu = SP_BAGIAN_TAB[tab];
  const bagian = window.SP_BAGIAN || [];
  return !perlu || (Array.isArray(perlu)
    ? perlu.some(function (p) { return bagian.indexOf(p) !== -1; })
    : bagian.indexOf(perlu) !== -1);
}

function spFaseBoleh_(f) {
  return f[2].some(function (s) { return spTabBoleh_(s[0]); });
}

/** Fase pemilik sebuah tab -- fase aktif menang kalau memuat tab itu (kasus konf ganda). */
function spFaseDariTab_(tab) {
  const skrg = SP_FASE_PETA.filter(function (f) { return f[0] === window.SP_FASE; })[0];
  if (skrg && skrg[2].some(function (s) { return s[0] === tab; })) return skrg[0];
  const f = SP_FASE_PETA.filter(function (x) {
    return x[2].some(function (s) { return s[0] === tab; });
  })[0];
  return f ? f[0] : null;
}

function spRenderFase_() {
  const w = document.getElementById("sp-tabs");
  if (!w) return;
  // 16 Des 2026 (simpro-produksi.js): bilah 13 fase diganti tiga tab -- Pekerjaan, Order, Semua menu. Deret 13 fase di bawah ini tetap
  // dipakai kalau berkas itu tidak termuat (daftar cadangan loader), jadi halamannya tidak pernah tanpa bilah.
  if (typeof pdRenderTab_ === "function") { pdRenderTab_(w); if (typeof rjdTabKartuRoda_ === "function") rjdTabKartuRoda_(w); return; }
  w.innerHTML = SP_FASE_PETA.map(function (f) {
    if (!spFaseBoleh_(f)) return "";
    // v340: lencana angka. Hanya fase "Orderan", hanya untuk peran yang boleh
    // melihat subtabnya, dan hanya kalau angkanya > 0 -- penanda yang menyala
    // terus berhenti jadi penanda. Dirender dari window.OM_PERLU_AKSI setiap
    // kali deret ini digambar, bukan diisi sekali ke elemennya: fungsi ini
    // menimpa innerHTML-nya tiap ganti tab, jadi elemen yang diisi sekali pasti
    // hilang (itu sebabnya omSetLencana_ dipensiunkan).
    const n = (f[0] === "orderan" && spBisaOrderMasuk_()) ? (window.OM_PERLU_AKSI || 0) : 0;
    const lencana = n > 0
      ? ' <span class="sp-tab-lencana" aria-label="' + n + ' pengajuan perlu tindakan">' + n + '</span>'
      : '';
    return '<button class="sp-tab' + (f[0] === window.SP_FASE ? ' active' : '') +
      (n > 0 ? ' sp-tab-berlencana' : '') +
      '" data-fase="' + f[0] + '" onclick="spPilihFase_(\'' + f[0] + '\')" type="button">' +
      f[1] + lencana + '</button>';
  }).join("");
  if (typeof rjdTabKartuRoda_ === "function") rjdTabKartuRoda_(w);   // v510: deretnya tanpa garis gulir; sekali per elemen, jadi aman dipanggil tiap gambar ulang
}

function spRenderSub_() {
  const w = document.getElementById("sp-subtabs");
  if (!w) return;
  if (typeof PD_TAB !== "undefined" && PD_TAB[window.SP_TAB]) { w.innerHTML = ""; w.style.display = "none"; return; }   // tiga tab baru tidak bersubtab
  const f = SP_FASE_PETA.filter(function (x) { return x[0] === window.SP_FASE; })[0];
  if (!f) { w.innerHTML = ""; return; }
  // v339: disaring spTabBoleh_ dulu. Sampai v338 baris ini me-map SEMUA
  // subtab fase dan spTabBoleh_ cuma dipakai di baris display di bawah --
  // artinya tombol yang "tidak boleh" tetap dilahirkan. Itu benar selama
  // tidak ada tab yang harus disembunyikan; sekarang ada satu.
  // 17 Des 2026: Potongan Keluar sudah jadi tombol "Diambil klien" di kartu Bagi ke Line, jadi tidak ditawarkan dua kali. Tabnya tetap di peta: hak, jejak,
  // dan form lamanya masih dipakai kalau kartu itu gagal dimuat.
  // 21 Des 2026: Detail Order, Siap Kirim, Terkirim, Laporan per PO sudah jadi bagian satu order di tab Order (simpro-halaman-baca.js); tanpa berkas itu tetap di sini.
  w.innerHTML = f[2].filter(function (s) { return spTabBoleh_(s[0]) && !(typeof hbPindah_ === "function" && hbPindah_(s[0])) && !(s[0] === "keluar" && window.SP_TAB !== "keluar" && typeof pdKlien_ === "function" && pdKlien_()); }).map(function (s) {
    // v156: tab yang tidak boleh diisi tetap DILAHIRKAN, cuma diberi gembok.
    // Penandanya di ikon, bukan warna pudar: tab pudar terbaca "rusak" atau
    // "belum siap", padahal isinya benar-benar bisa dibaca.
    const kunci = spTabEditBoleh_(s[0]) ? "" : ' <span class="sp-tab-kunci">&#128274;</span>';
    return '<button class="sp-tab' + (s[0] === window.SP_TAB ? ' active' : '') +
      (kunci ? ' sp-tab-baca' : '') +
      '" data-tab="' + s[0] + '" onclick="spSwitchTab(\'' + s[0] + '\')" type="button">' +
      rjdEscapeHtml_(spNamaSub_(s)) + kunci + '</button>';
  }).join("");
  // fase dengan SATU subtab: barisnya cuma mengulang nama fase -- sembunyikan
  w.style.display = f[2].filter(function (s) { return spTabBoleh_(s[0]) && !(typeof hbPindah_ === "function" && hbPindah_(s[0])); }).length > 1 ? "" : "none";
  // Des 2026: subtab berbentuk tab Kas, nama utuh; deret yang tidak muat (HP) digeser, tanpa garis gulir -> roda mouse ikut menggesernya
  if (typeof rjdTabKartuRoda_ === "function") rjdTabKartuRoda_(w);
}

function spPilihFase_(fase) {
  window.SP_FASE = fase;
  window.SP_SUBTAB_TERAKHIR = window.SP_SUBTAB_TERAKHIR || {};
  const f = SP_FASE_PETA.filter(function (x) { return x[0] === fase; })[0];
  const ingat = window.SP_SUBTAB_TERAKHIR[fase];
  let target = (ingat && f[2].some(function (s) { return s[0] === ingat; }) && spTabBoleh_(ingat))
    ? ingat : null;
  if (!target) {
    const pertama = f[2].filter(function (s) { return spTabBoleh_(s[0]); })[0];
    target = pertama ? pertama[0] : null;
  }
  if (target) spSwitchTab(target);
  else { spRenderFase_(); spRenderSub_(); }
}

const SP_BAGIAN_TAB = {
  // Pola dan Sampel dipisah: PIC-nya berbeda orang, dan menggabungkannya
  // membuat masing-masing melihat form yang bukan miliknya.
  //
  // Pola digabung satu tab dengan Marker karena memang satu rangkaian --
  // "Layout Marker" adalah langkah terakhir pembuatan pola.
  pola:    "pola",
  sampel:  ["pola", "sampel"],
  marker:  "pola",
  gelar:   "cutting",
  cutting: "cutting",
  // v151: melepas potongan ke klien adalah KEPUTUSAN, sekelas dengan "bagi" --
  // bukan eksekusi fisik seperti "siapkan". Karena itu bagiannya "ppic", bukan
  // "loading": tim loading menyiapkan barang, tidak memutuskan barang mana yang
  // boleh keluar dari pabrik. Kepala produksi lolos lewat peran full/produksi.
  keluar:  "ppic",
  // v149: "Bagi ke Line" adalah KEPUTUSAN (qty per line + target selesai),
  // dan yang memutuskan adalah kepala produksi/PPIC. Sampai v148 entri ini
  // berbunyi "loading" -- sistem menyuruh tim loading memutuskan hal yang
  // bukan wewenangnya, dan itulah akar kebingungan yang mereka laporkan.
  //
  // Bagian "ppic" belum tentu ada isinya di SD Staff, dan memang tidak perlu:
  // kepala produksi berperan full/produksi sehingga lolos semua gerbang
  // (lihat spTerapkanBagian_). Entri ini justru bekerja dengan MENUTUP tab
  // bagi dari bagian "loading". Kalau kelak ada staf PPIC yang bukan full,
  // tinggal isi bagiannya "ppic" -- tanpa menyentuh kode.
  bagi:    "ppic",
  // v145: papan kerja tim loading. Sengaja bagian yang sama dengan "bagi"
  // untuk sekarang -- pemetaan siapa yang BOLEH membagi masih menunggu
  // keputusan organisasi (tidak ada bagian "ppic" di SD Staff). Begitu
  // diputuskan, cukup pindahkan entri "bagi" ke bagian pemutus; entri ini
  // tidak perlu ikut berubah.
  siapkan: "loading",
  setor:   "sewing",
  // v181: cermin pagar backend (QC_BAGIAN_PER_TAHAP di qc-inspeksi.gs).
  // Potong & Jahit self-check timnya; Finishing tetap qc saja -- gerbang
  // stok -> surat jalan -> tagihan tidak ikut dilonggarkan.
  qc:      "qc",
  qcpot:   ["cutting", "qc"],
  qcjahit: ["sewing", "qc"],
  approval: ["pola", "sampel"],
  spkrekap: "loading",
  stok:    ["finishing", "gudang"],   // kursi gudang disiapkan duluan
  kemas:   ["gudang", "packing"],     // v419: cermin BAGIAN rute lantai packing (akses-role.js @447); keputusan tutup/buka/batal = peran full/admin
  terkirim: ["finishing", "gudang"],
  qcring:  "qc",
  btj:     "qc",       // 15 Des 2026: cermin BAGIAN rute simpanBtj / batalkanBtj (akses-role.js); gudang melihat, QC yang mencatat
  // Konfirmasi terpecah dua subtab bermode (v116): sewing menerima potongan
  // dari loading, finishing menerima setoran dari sewing. Entri "konf" lama
  // pensiun bersama sakelar internalnya.
  // Array = boleh salah satu.
  konfpot: "sewing",
  konfset: "finishing",
  riw:     null,       // selalu tampil
  // SOP boleh dibaca siapa pun. Nilainya null berarti tidak ada bagian yang
  // "memilikinya" -- itu juga yang membuat spTerapkanBagian_ tidak pernah
  // mendaratkan orang di sini: pencarian fase awal mencari fase yang BOLEH
  // DIISI, dan SOP tidak diisi siapa-siapa.
  sop:     null,
  // Sama seperti SOP: tidak dimiliki bagian mana pun, jadi tidak pernah jadi
  // fase pendaratan. Isinya memang cuma dibaca.
  orderan: null,
  detailorder: null,
  // v339: sama seperti dua di atas -- tidak ada BAGIAN yang memilikinya.
  // Pembatasnya PERAN, dan itu diurus spTabBoleh_, bukan peta ini.
  ordermasuk: null
};

/**
 * Sembunyikan tab yang bukan bagian pemakai.
 * Dipanggil sekali saat halaman dimuat, memakai rjdAmbilPeran_ yang sudah
 * di-cache -- tidak menambah permintaan ke server.
 */
function spTerapkanBagian_(d) {
  const bagian = (d && d.bagian) ? d.bagian : [];
  const lintas = !!(d && d.lintasBagian);
  window.SP_PERAN = (d && d.peran) ? String(d.peran) : "";   // v379: dibaca layar master (boleh ubah = full/admin)
  // 26 Des 2026: peran tanpa area produksi yang boleh melihat (finance) hanya mendapat tab Order, tanpa satu tombol pun yang menulis: semuanya
  // bertanya ke spTabEditBoleh_. Datanya aksi yang disebut AKSI_LIHAT_SAJA di akses-role.gs; yang lain ditolak server.
  window.SP_LIHAT_SAJA = typeof rjdLihatSaja_ === "function" && rjdLihatSaja_(d);
  // v383: tombol Edit di Orderan Berjalan bergantung peran; kalau tabnya sudah dirender sebelum jawaban peran
  // tiba (peran dan daftar PO datang dari dua permintaan yang berlomba), render ulang -- tanpa ini tombolnya baru
  // lahir sesudah pindah tab dan kembali.
  if (window.SP_TAB === "orderan" && typeof spRenderOrderan_ === "function") spRenderOrderan_();

  // v339: gerbang subtab "Orderan Masuk". bisaOrder = punya area "order" di
  // AREA_PER_AKSI -- cerminan gerbang server, BUKAN daftar peran kedua yang
  // ditulis ulang di frontend.
  //
  // Kalau jawaban peran TIDAK PERNAH DATANG (fetch gagal, atau
  // simpro-global.js tidak termuat sehingga rjdAmbilPeran_ tidak ada),
  // nilainya tetap undefined dan subtabnya TIDAK lahir. Itu KEBALIKAN dari
  // konvensi halaman ini (gagal -> tampilkan semua tab) dan disengaja:
  // datanya tidak bisa bocor karena server tetap menolak, jadi yang tersisa
  // cuma pilihan tampilan -- dan staf lantai yang melihat tab bernama
  // "Orderan Masuk" berisi pesan ditolak akan bertanya-tanya, atau lebih
  // buruk, mengira sistemnya rusak.
  window.SP_BISA_ORDER = !!(d && d.bisaOrder);
  if (window.SP_BISA_ORDER) {
    spPastikanPanelOrderMasuk_();
    // v340: dimuat SEKARANG, tidak menunggu subtabnya dibuka -- kalau menunggu,
    // lencana di tab fase "Orderan" tidak akan punya angka sampai orang membuka
    // tab yang lencananya justru dimaksudkan untuk memberitahunya. Satu
    // permintaan, dan penjaga di spMuatOrderMasuk_ mencegah yang kedua.
    spMuatOrderMasuk_();
  }

  // Kosong = semua bagian (staf lama yang kolomnya belum diisi).
  // Lintas = peran full/admin.
  const semua = lintas || !bagian.length ||
    bagian.some(function (b) { return b === "produksi" || b === "semua" || b === "all"; });

  window.SP_BAGIAN = bagian;
  // Penanda "peran sudah datang". Dipakai CSS untuk dua hal:
  //   - deret tab baru ditampilkan SETELAH disaring, jadi tidak berkedip dari
  //     sembilan tab menyusut jadi tiga
  //   - hero mengecil, memberi ruang lebih untuk isinya
  //
  // Hero DIKECILKAN, bukan disembunyikan: judul halaman tetap perlu terbaca
  // supaya orang yang membuka beberapa tab browser tahu ada di mana.
  document.body.classList.add("sp-siap");
  // Line yang dipegang staf ini -- dipakai untuk membatasi pembatalan setoran.
  window.SP_ID_LINE = (d && d.idLine) ? d.idLine : [];
  window.SP_BAGIAN_SEMUA = semua;

  // v163: PENDARATAN DIPINDAH KE SINI, sebelum jalan pintas peran-penuh.
  //
  // v162 menaruhnya di bawah, setelah "if (semua) ... return" -- akibatnya
  // justru peran FULL/ADMIN yang tidak pernah mendarat di mana pun: panel
  // awalnya tetap kosong sampai orang mengklik subtabnya sendiri. Staf
  // berbagian sempit tidak mengalaminya, jadi bug ini hanya terlihat oleh
  // orang yang paling jarang melaporkan bug: yang punya akses penuh.
  //
  // Pelajaran yang berulang hari ini: kode yang bercabang menurut peran harus
  // diperiksa dari KEDUA cabang. Cabang "istimewa" justru yang paling sering
  // ketinggalan karena ia ditulis sebagai jalan pintas.
  if (!window.SP_SUDAH_MENDARAT) {
    window.SP_SUDAH_MENDARAT = true;
    // v339: subtab pertama yang BOLEH baru diketahui sekarang -- sebelum
    // jawaban peran tiba, "Orderan Masuk" belum lahir. Masalahnya
    // spPilihFase_ menghormati SP_SUBTAB_TERAKHIR, dan blok DOM-ready sudah
    // mengisinya lewat spSwitchTab("orderan") -- jadi tanpa baris di bawah,
    // pendaratan selalu jatuh ke Orderan Berjalan.
    //
    // Yang ditimpa HANYA nilai otomatis itu, bukan pilihan orang: pola
    // penjaga yang sama dengan spIsiKodeKain_ (v143) -- timpa kalau isinya
    // persis apa yang kita taruh sendiri. Kalau orang sempat mengklik subtab
    // lain selama menunggu peran, pilihannya dihormati.
    //
    // BATASNYA, supaya tercatat: kalau yang diklik justru subtab yang SAMA dengan
    // pilihan otomatis itu, penjaga ini tidak bisa membedakannya dari klik siapa pun --
    // nilainya identik. Akibatnya orang itu tetap dipindahkan ke Orderan Masuk. Tidak
    // ditutup karena mengklik tab yang sudah aktif bukan tindakan yang berarti, dan
    // menutupnya butuh membedakan klik dari pemanggilan programatik -- satu lapis
    // mekanisme baru untuk keadaan yang tidak ada gunanya bagi siapa pun.
    const ingat = (window.SP_SUBTAB_TERAKHIR || {})["orderan"];
    if (ingat && ingat === window.SP_TAB_AWAL_OTOMATIS) {
      delete window.SP_SUBTAB_TERAKHIR["orderan"];
    }
    // v474: tautan masuk (?po=&tab=marker dari halaman cutting) MENGGANTIKAN pendaratan di Orderan -- lihat kepala TAUTAN MASUK.
    const tautan = spBukaTautan_();
    if (typeof pdMendarat_ === "function") pdMendarat_(tautan); else if (!tautan) spPilihFase_("orderan");
    if (typeof kskTautan_ === "function") kskTautan_();   // 22 Des 2026: ?koreksi=<ID setoran> dari halaman Subkon (simpro-koreksi-setoran.js); peran sudah tiba di sini
  }

  if (semua) { spRenderFase_(); spRenderSub_(); return; }

  // v110: penyaringan lewat PETA (spTabBoleh_ membaca SP_BAGIAN yang barusan
  // diisi), lalu kedua bar dirender ulang -- tombol yang tidak boleh memang
  // tidak pernah dilahirkan, bukan disembunyikan. SP_BAGIAN_SEMUA=false
  // menandakan penyaringan aktif.
  window.SP_BAGIAN_SEMUA = false;
  spRenderFase_();
  spRenderSub_();

  spSegarkanBaca_(window.SP_TAB);

  // Sub-tab Konfirmasi ikut disaring begitu peran datang -- panelnya mungkin
  // sudah terbuka sebelum jawaban peran tiba.
  spTerapkanBagianKonf_();

  // Beri tahu kenapa tabnya sedikit -- kalau tidak, orang akan mengira
  // fiturnya hilang lalu menanyakannya, atau lebih buruk: mencari jalan lain.
  const wadah = document.getElementById("sp-tabs");
  if (wadah && !document.getElementById("sp-bagian-info")) {
    const info = document.createElement("div");
    info.id = "sp-bagian-info";
    info.className = "sp-bagian-info";
    info.textContent = "Anda terdaftar di bagian: " + bagian.join(", ") +
      ". Tab lain bisa dilihat, tapi tidak bisa diisi (bertanda \u{1F512}).";
    wadah.parentNode.insertBefore(info, wadah.nextSibling);
  }
}

/**
 * ============================================================
 * PANDUAN PENGISIAN PER TAB
 * ============================================================
 * Ditaruh DI DALAM layar, bukan dokumen terpisah. Dokumen SOP yang harus
 * dibuka di tempat lain tidak akan dibaca -- orang yang sedang bingung di
 * depan form tidak akan berhenti untuk mencari file.
 *
 * Tertutup secara bawaan: yang sudah hafal tidak perlu melewatinya tiap kali,
 * dan panduan yang selalu terbuka justru mendorong orang mengabaikannya.
 *
 * Isinya sengaja BUKAN pengulangan label. Yang dijelaskan adalah hal yang
 * tidak terbaca dari form: kapan memilih apa, apa yang sering salah, dan
 * akibatnya kalau salah.
 */
const SP_PANDUAN = {
  pola: {
    judul: "Cara mengisi Pola",
    isi: [
      ["Dicatat per ARTIKEL, bukan per order",
       "Artikel yang polanya sudah pernah dibuat akan muncul keterangan " +
       "\"sudah dikerjakan di order lain\" -- itu berarti TIDAK perlu dibuat ulang."],
      ["Isi durasi tiap langkah",
       "Angka jam ini satu-satunya sumber untuk menghitung biaya pola di HPP nanti. " +
       "Tidak bisa diambil dari mana pun selain di sini."],
      ["Satu langkah boleh dicatat berkali-kali",
       "Kalau Pecah Pola dikerjakan tiga hari, catat tiga kali dengan durasi " +
       "masing-masing hari. Sistem menjumlahkannya."],
      ["Langkah terakhir: Layout Marker",
       "Setelah itu, markernya sendiri diisi di tab Marker -- panjang, susunan " +
       "size, dan gambar layoutnya."]
    ]
  },
  sampel: {
    judul: "Cara mengisi Sampel",
    isi: [
      ["Tiap perubahan status = catatan baru",
       "Jangan mengedit catatan lama. Sampel yang bolak-balik revisi justru " +
       "perlu terlihat riwayatnya."],
      ["Status Revisi dipakai saat klien minta perbaikan",
       "Jumlah revisi terhitung otomatis. Angka itu yang memberi tahu apakah " +
       "spesifikasi dari klien sudah cukup jelas di awal."],
      ["Durasi boleh kosong untuk catatan status",
       "\"Dikirim ke klien\" tidak punya durasi kerja. Isi durasi hanya untuk " +
       "langkah yang benar-benar dikerjakan."]
    ]
  },
  marker: {
    judul: "Cara mengisi Marker",
    isi: [
      ["Panjang marker diisi APA ADANYA dari software pola",
       "Jangan ditambah allowance. Allowance punya kolom sendiri supaya " +
       "efisiensi marker tetap bisa dinilai."],
      ["Susunan size = berapa pola tiap ukuran dalam SATU lapis",
       "Kalau marker memuat S1 M1 L1 XL1, isi 1 di masing-masing. " +
       "Pcs per lapis terhitung otomatis."],
      ["Komponen dikosongkan kalau marker memuat semua panel",
       "Isi hanya kalau sebagian panel punya marker sendiri -- mis. \"Variasi\" " +
       "atau \"Kerah, Manset\" untuk interlining. Tanpa ini, dua marker dengan " +
       "kain sama akan dijumlahkan dan set lengkap jadi terlalu optimis."],
      ["Marker yang dipakai beberapa style: pilih \"SEMUA style\"",
       "Komponen kombinasi yang sama untuk Long Sleeve maupun Short Sleeve " +
       "tidak perlu dibuat dua kali. Marker itu akan muncul saat menggelar " +
       "style mana pun, dan potongannya masuk ke style yang dipilih saat menggelar."],
      ["Revisi lebar kain: pakai tombol Revisi",
       "Marker lama tetap tersimpan. Jangan hapus lalu buat baru."]
    ]
  },
  gelar: {
    judul: "Cara mencatat Gelaran",
    isi: [
      ["Satu gelaran = satu jenis kain",
       "Kalau satu warna perlu brokat dan polos, catat dua kali. " +
       "Set lengkap dihitung dari jumlah terkecil di antara komponennya."],
      ["Yang diketik cuma jumlah lapis",
       "Output per size dan pemakaian kain dihitung dari marker. " +
       "Periksa pratinjaunya sebelum menyimpan."],
      ["Re-cut untuk mengganti panel yang cacat",
       "Pilih mode Re-cut. Kainnya terhitung, tapi TIDAK menambah jumlah baju -- " +
       "bajunya sudah terhitung waktu dipotong pertama."],
      ["Roll kain dicatat dua kali saja",
       "Saat kain datang (nomor & panjang), dan saat sisa diukur setelah " +
       "selesai digelar. Bukan tiap kali menggelar."]
    ]
  },
  cutting: {
    judul: "Cara mencatat Hasil Cutting",
    isi: [
      ["Lebih cepat lewat kartu Catat hasil potong",
       "Buka dari daftar di atas atau dari tab Pekerjaan. Jumlahnya sudah terisi dari Cutting per roll, " +
       "tinggal menyebut yang beda. Form di bawah ini hanya cadangan. Jangan diisi dua kali."],
      ["Isi jumlah yang BENAR-BENAR dipotong",
       "Boleh lebih dari qty order (kain cadangan) -- itu wajar dan tidak diblokir."],
      ["Potong bertahap? Catat tiap kali",
       "Angkanya dijumlahkan. Jangan menunggu selesai semua lalu mencatat sekali."],
      ["Kalau sudah mencatat gelaran, pakai tombol dari Set Lengkap",
       "Angkanya sudah terisi dan sudah dikurangi yang pernah dicatat sebelumnya."]
    ]
  },
  bagi: {
    judul: "Cara mengisi Loading",
    isi: [
      ["Angka di bawah kotak isian = sisa yang belum dibagi",
       "Tidak boleh melebihi itu. Kalau sisanya kurang, berarti hasil cutting " +
       "belum dicatat lengkap."],
      ["Potongan yang dikembalikan line muncul lagi di sini",
       "Line yang mengembalikan potongan tanpa dijahit membuat sisanya bertambah, " +
       "dan bisa dibagikan ke line lain, kecuali yang dijawab tidak bisa dijahit."],
      ["Mau dikerjakan line lain? Pindahkan, tidak perlu dikembalikan",
       "Buka ordernya di tab Order. Di langkah Jahit, tekan Pindahkan pada line " +
       "yang memegang potongannya."],
      ["Cetak SPK setelah membagi",
       "Itu yang dibawa line sebagai bukti serah terima."]
    ]
  },
  setor: {
    judul: "Cara mencatat Setoran Hasil",
    isi: [
      ["Pilih dulu: Jadi baju atau Dikembalikan",
       "Dikembalikan = potongan yang tidak jadi dijahit. Barangnya keluar dari " +
       "line, tapi TIDAK dihitung sebagai baju jadi."],
      ["Dikembalikan: potongannya bisa dijahit lagi atau tidak?",
       "Bisa = dibagi lagi ke line, juga kalau panel rusaknya akan dipotong ulang. " +
       "Tidak bisa = langsung tercatat barang tidak jadi (BTJ) dan tidak ditawarkan lagi. " +
       "Kalau cacatnya sudah dicatat cutting di QC Potong, kartunya bertanya dulu supaya tidak berkurang dua kali."],
      ["Angka di bawah kotak = sisa yang masih dipegang line",
       "Kalau line menyetor lebih dari itu, berarti ada yang belum tercatat " +
       "di Loading."],
      ["Setoran menunggu dihitung ulang finishing",
       "Statusnya \"Menunggu\" sampai finishing mengonfirmasi di tab " +
       "Konfirmasi Terima."]
    ]
  },
  konf: {
    judul: "Cara mengisi Konfirmasi Terima",
    isi: [
      ["Isi \"Nama yang menerima\" dulu",
       "Berlaku untuk semua konfirmasi di halaman ini, bukan per kartu."],
      ["Terima sesuai = angkanya cocok setelah dihitung",
       "Bukan sekadar barangnya sampai. Konfirmasi ini soal hasil hitung ulang."],
      ["Ada selisih = isi angka yang BENAR-BENAR terhitung",
       "Angka asli tidak diubah. Selisihnya dicatat sebagai koreksi tersendiri " +
       "supaya jejaknya tidak hilang."],
      ["Dua jenis serah terima",
       "Potongan dari Loading dikonfirmasi bagian sewing; setoran ke finishing " +
       "dikonfirmasi bagian finishing."]
    ]
  },
  // v155: tab yang lahir setelah SP_PANDUAN pertama dibuat.
  konfpot: {
    judul: "Cara mengonfirmasi potongan",
    isi: [
      ["Ini serah-terima, bukan formalitas",
       "Selisih jumlah paling murah diselesaikan di titik ini. Sesudah potongannya " +
       "dijahit, tidak ada yang bisa membuktikan berapa yang benar-benar diterima."],
      ["Hitung dulu, baru konfirmasi",
       "Kalau jumlahnya beda, pilih \"Ada selisih\" dan tulis angka sebenarnya — " +
       "jangan dikonfirmasi cocok lalu dibereskan lisan."],
      ["Kotak masuk ini LINTAS ORDER",
       "Tanpa memilih PO, yang tampil semua yang menunggu. Memilih PO cuma menyaring."],
      ["Panel cacat: minta re-cut, jangan dikembalikan",
       "Potongan yang dikembalikan otomatis bisa dibagi lagi ke line lain — " +
       "dan panel cacat tidak boleh sampai ke sana."]
    ]
  },
  konfset: {
    judul: "Cara mengonfirmasi setoran",
    isi: [
      ["Yang dikonfirmasi di sini boleh diperiksa QC",
       "Kalau QC mengeluh barangnya ada tapi tidak bisa dipilih, biasanya setorannya " +
       "belum dikonfirmasi di sini."],
      ["Selisih dicatat apa adanya",
       "Angka yang dirapikan membuat kebocoran tidak pernah terlihat, dan biayanya " +
       "tetap ditanggung — cuma tidak diketahui dari mana."]
    ]
  },
  siapkan: {
    judul: "Cara memakai Siapkan Potongan",
    isi: [
      ["Daftar ini pekerjaan hari ini, LINTAS ORDER",
       "Dikelompokkan per line tujuan, bukan per PO — satu tumpuk untuk satu line, " +
       "sekali angkut."],
      ["Menandai TIDAK wajib",
       "Kepala line tetap bisa konfirmasi terima walau penandaan terlewat. Yang " +
       "hilang cuma jejak waktunya, bukan barangnya."],
      ["Label merah = sudah lama menunggu",
       "Potongan yang sudah dibagi tapi belum disiapkan berhari-hari biasanya berarti " +
       "ada line sedang menganggur menunggu."],
      ["Tab ini tidak membagi apa pun",
       "Pembagian ada di tab sebelah dan itu wewenang kepala produksi/PPIC."]
    ]
  },
  keluar: {
    judul: "Cara mencatat potongan yang diambil klien",
    isi: [
      ["Hanya untuk potongan yang SUDAH ADA di gudang",
       "Kalau panelnya harus dipotong dulu, itu bukan di sini — pakai mode " +
       "\"Panel klien\" di tab Gelaran. Salah tempat = kain terhitung dua kali."],
      ["Qty dihitung dalam PCS BAJU, bukan lembar panel",
       "Set yang panelnya diambil tidak bisa jadi baju lagi, jadi satu set hilang " +
       "penuh dari hitungan."],
      ["Catat SEBELUM barangnya dibawa",
       "Kalau terlambat, sistem masih menawarkan barang yang sudah pergi — dan " +
       "itu persis saat orang membaginya ke line."],
      ["Potongan yang dipegang line tidak bisa diambil",
       "Tarik dulu lewat pengembalian setoran. Sisa di sini hanya menghitung yang " +
       "masih ada di gudang."],
      ["Yang dikeluarkan mengurangi jumlah yang bisa dikirim",
       "Itu bukan selisih yang perlu dicari-cari nanti — itu kesepakatan."]
    ]
  },
  btj: {
    judul: "Cara mencatat BTJ",
    isi: [
      ["BTJ = barang yang tidak jadi dan tidak bisa diperbaiki",
       "Yang masih bisa diperbaiki bukan BTJ: tahan dulu di QC Finishing sampai selesai."],
      ["Dicatat supaya jumlah kiriman sama dengan hasil potong",
       "Klien seperti PT MAS mengenakan denda kalau yang dikirim kurang dari data cutting. " +
       "Barang yang tidak jadi tetap dikirim, di kolom sendiri, dan tidak ditagih."],
      ["QC mencatat jumlah dan alasan, gudang yang mengirim",
       "Sesudah dicatat di sini, BTJ muncul di form surat jalan dan saat surat jalan terbit dari packing."],
      ["Potongan yang dikembalikan line sudah tercatat sendiri",
       "Yang dijawab tidak bisa dijahit di kartu setoran langsung masuk ke sini. Jangan dicatat dua kali."],
      ["Alasannya dibaca klien",
       "Alasan dan keterangan tercetak di surat jalan. Tulis yang jelas, mis. Cacat kain (serat putus)."],
      ["Salah catat? Batalkan sebelum dikirim",
       "Yang sudah ikut surat jalan baru bisa dibatalkan sesudah surat jalannya dibatalkan."]
    ]
  },
  qcring: {
    judul: "Cara membaca Ringkasan QC",
    isi: [
      ["Defect rate akan NAIK setelah form baru dipakai -- itu kabar baik",
       "Dulu pembilangnya cuma afkir; sekarang termasuk yang sempat diperbaiki. " +
       "Mutu tidak memburuk, mutu akhirnya kelihatan."],
      ["Tiga angka, tiga pertanyaan",
       "Afkir = barang hilang (ongkos bahan). Tingkat perbaikan = waktu kerja " +
       "ulang. Cacat ditemukan = keduanya -- ukuran mutu proses."],
      ["Angka per line untuk belajar, bukan menghukum",
       "Line dengan perbaikan tinggi butuh dicek prosesnya, bukan orangnya. " +
       "Angka self-check jangan pernah dipakai memotong upah."]
    ]
  },
  ordermasuk: {
    judul: "Cara memproses Orderan Masuk",
    isi: [
      ["Ini pengajuan, BUKAN PO",
       "Order di layar ini belum punya nomor PO dan belum boleh dikerjakan. " +
       "Setujui dulu -- PO-nya dibuat otomatis, dan barulah ia muncul di daftar order."],
      ["Klien baru: verifikasi dulu, setujui kemudian",
       "Pengajuan dari klien baru perlu Client ID sebelum bisa jadi PO. Lengkapi nama resmi, " +
       "kontak, telepon, dan email di kotak biru -- barulah tombol Setujui berarti."],
      ["Harga diisi di sini, dan cuma di sini",
       "Kolom harga per warna tidak ada di tab lain mana pun. Angka yang Anda setujui jadi " +
       "dasar invoice, jadi periksa SEBELUM menekan Setujui -- bukan sesudah PO terbit."]
    ]
  },
  orderan: {
    judul: "Cara membaca daftar order",
    isi: [
      ["Kartu PO di atas adalah kunci semua tab",
       "Pilih PO di sini dulu -- form Gelaran sampai QC mengikuti PO yang aktif."],
      ["Urutan tab mengikuti urutan barang",
       "Order -> Pola & Marker -> Cutting -> Sewing -> Finishing -> Kirim. Kalau " +
       "bingung mencatat di mana, ikuti di mana barangnya sekarang."]
    ]
  },
  detailorder: {
    judul: "Cara membaca Detail Order",
    isi: [
      ["Rincian warna + size dari Rincian SO",
       "Angka order di sini jadi pembanding semua tahap: potong, bagi, setor, QC."],
      ["Ada yang janggal? Lapor admin, jangan dikira-kira",
       "Rincian yang salah menular ke seluruh rantai -- betulkan di sumbernya."]
    ]
  },
  qc: {
    judul: "Cara mengisi QC Finishing",
    isi: [
      ["Yang bisa diperiksa = yang sudah dikonfirmasi diterima finishing",
       "Barang yang belum dikonfirmasi tidak akan muncul di daftar."],
      ["Lolos QC yang menentukan stok siap kirim",
       "Berapa pun yang sudah dijahit, yang belum diperiksa tidak akan bisa dikirim."],
      ["Yang diisi hanya yang cacat",
       "Jumlah lolos per size dihitung sendiri dari setorannya. Kalau baru sebagian " +
       "yang diperiksa, pilih Periksa sebagian lalu isi jumlahnya per size."],
      ["Catat juga yang langsung dibetulkan di tempat",
       "Pilih Sudah dibetulkan: barangnya tetap dihitung lolos. Angka ini yang " +
       "memberi tahu di mana waktu kerja ulang terbuang."],
      ["Belum selesai dibetulkan? Pilih Masih dibetulkan",
       "Jangan dipaksa memilih lolos atau afkir. Barangnya menunggu di daftar " +
       "pekerjaan, hasil akhirnya dicatat dari sana, boleh dicicil."],
      ["Afkir dicatat apa adanya",
       "Ini satu-satunya sumber angka mutu. Yang dirapikan di sini membuat masalah " +
       "produksi tidak pernah ketemu akarnya."]
    ]
  },
  // v181: panduan pintu self-check. Nadanya sengaja "untuk kalian sendiri",
  // bukan "setor laporan ke atas" -- form yang terasa sebagai kewajiban
  // administratif akan berhenti diisi begitu tidak ada yang menagih.
  qcpot: {
    judul: "Cara mengisi QC Potong",
    isi: [
      ["Sekarang ikut kartu Catat hasil potong",
       "Waktu mencatat hasil potong, sebut saja yang cacat: QC Potong-nya tercatat sendiri. " +
       "Form ini hanya untuk cacat yang ketahuan sesudahnya. Jangan diisi dua kali."],
      ["Catat sebelum potongan dibagi ke line",
       "Cacat yang ketahuan sesudah dibagi jauh lebih mahal: sudah tercampur " +
       "dan sudah jalan."],
      ["Angka jujur, bukan angka bagus",
       "Catatan ini deteksi dini untuk tim sendiri -- salah ukuran pola dan kain " +
       "cacat yang tercatat itulah yang membuat marker dan bahan diperbaiki."],
      ["Panel rusak dari line juga dicatat di sini",
       "Line setor sisa panelnya sebagai Dikembalikan, lalu cutting mencatat afkirnya di form ini, " +
       "bukan di QC Jahit. Kalau line sudah menjawab Tidak bisa dijahit lagi, form ini bertanya dulu " +
       "supaya potongan yang sama tidak berkurang dua kali."],
      ["Centang koreksi + tombol re-cut menuntaskan bukunya",
       "Koreksi mengeluarkan panel mati dari sisa boleh dibagi; re-cut memotong " +
       "penggantinya dengan jejak QC yang sama."],
      ["Kain penggantinya: Gelaran mode Re-cut, BUKAN Normal",
       "Gelaran Normal menaikkan set lengkap dan meninggalkan panel hantu " +
       "\"belum dicatat\". Mode Re-cut hanya menambah pemakaian kain."],
      ["Cacat potong tidak memotong stok",
       "Stok siap kirim dihitung dari QC Finishing. Di sini tidak ada angka yang " +
       "menghukum siapa pun."]
    ]
  },
  qcjahit: {
    judul: "Cara mengisi QC Jahit",
    isi: [
      ["Sekarang ikut kartu Setoran ke finishing",
       "Waktu mencatat setoran, jawab saja pertanyaan jahitan yang tadi dibetulkan: QC Jahit-nya " +
       "tercatat sendiri. Form ini hanya untuk yang belum tercatat di sana. Jangan diisi dua kali."],
      ["Catat sebelum setoran ke finishing",
       "Setoran yang bersih dari awal tidak bolak-balik -- ini yang membuat " +
       "target line tercapai tanpa lembur menambal."],
      ["Isi juga yang sempat cacat lalu diperbaiki",
       "Barang yang sudah beres tetap lolos. Angka perbaikannya menunjukkan " +
       "proses mana yang paling sering minta kerja ulang."],
      ["Panel rusak BUKAN cacat jahit -- jangan catat di sini",
       "Setor panelnya sebagai Dikembalikan (catatan: panel rusak), biar cutting " +
       "yang mencatat afkirnya di QC Potong. Defect rate line tidak boleh " +
       "menanggung dosa cutting."],
      ["Finishing memeriksa barang yang sama",
       "Angka di sini akan bersanding dengan temuan QC Finishing per line -- " +
       "yang jujur dari awal tidak pernah perlu menjelaskan selisih."]
    ]
  },
  approval: {
    judul: "Cara mengisi Approval",
    isi: [
      ["Tiap putaran revisi dicatat terpisah",
       "Sampel yang bolak-balik tiga kali perlu terlihat tiga kali — itu bahan " +
       "bicara kalau klien menuntut jadwal cepat."],
      ["Tanggal approval jadi titik mulai produksi",
       "Memotong sebelum approval adalah risiko yang ditanggung sendiri; sistem " +
       "tidak menahannya, tapi jejaknya tercatat."]
    ]
  },
  spkrekap: {
    judul: "Cara memakai SPK & Rekap",
    isi: [
      ["SPK = dokumen kerja PO ini untuk satu line",
       "Isinya jatah line itu saja, bukan seluruh order."],
      ["Rekap Line = semua PO yang dipegang satu line",
       "Dipakai kepala line untuk melihat beban kerjanya lintas order."],
      ["Cetak setelah pembagian final",
       "Mencetak lalu membagi ulang membuat dua lembar beredar dengan angka berbeda."]
    ]
  },
  stok: {
    judul: "Cara membaca Stok Siap Kirim",
    isi: [
      ["Angka ini TURUNAN, bukan saldo yang diisi",
       "Stok siap kirim = lolos QC − sudah terkirim. Kalau terasa salah, yang " +
       "keliru salah satu kejadiannya — cari di QC atau di pengiriman."],
      ["Minus tidak disembunyikan",
       "Angka minus berarti terkirim melebihi yang lolos QC. Itu bukan tampilan " +
       "yang perlu dirapikan, itu masalah yang perlu ditelusuri."]
    ]
  },
  terkirim: {
    judul: "Cara membaca Terkirim",
    isi: [
      ["Daftar ini sumber angka invoice",
       "Yang tidak tercatat terkirim tidak akan pernah tertagih."],
      ["Surat jalan bisa dicetak ulang kapan saja",
       "Nomornya tetap sama — tidak ada dokumen kembar untuk satu pengiriman."]
    ]
  },
  riw: {
    judul: "Cara memakai Riwayat",
    isi: [
      ["Salah input? Batalkan, lalu catat ulang",
       "Barisnya tidak dihapus -- ditandai batal dan tidak ikut dihitung. " +
       "Jejaknya sengaja disimpan supaya jelas pernah ada kesalahan."],
      ["Pembatalan minta alasan",
       "Alasan itu yang menjelaskan kenapa angkanya berubah kalau ditanya nanti."]
    ]
  }
};

function spPanduanHtml_(tab) {
  const p = SP_PANDUAN[tab];
  if (!p) return "";
  return '<details class="sp-panduan">' +
    '<summary>' + spEsc_(p.judul) + '</summary>' +
    '<div class="sp-panduan-isi">' +
      p.isi.map(function (x) {
        return '<div class="sp-panduan-item">' +
          '<b>' + spEsc_(x[0]) + '</b>' +
          '<span>' + spEsc_(x[1]) + '</span>' +
        '</div>';
      }).join("") +
    '</div>' +
  '</details>';
}

/* ============================================================
   MODE BACA-SAJA (v156)
   ============================================================
   Dipasang ke panel tab yang bukan bagian pemakai. Tiga hal, urut dari yang
   paling penting:

   1. BANNER di atas panel -- orang harus tahu KENAPA tombolnya mati, bukan
      mengira halamannya rusak lalu mencari jalan lain.
   2. Isian dimatikan -- mencegah orang mengetik panjang lalu ditolak server.
   3. Tombol EDIT dimatikan; tombol BACA dan tautan tetap hidup.

   Pembeda tombol edit vs baca sengaja memakai DAFTAR PUTIH kelas yang boleh
   tetap hidup, bukan daftar hitam tombol yang harus mati: tombol baru yang
   lahir kelak akan default MATI di mode ini. Salah arah yang aman -- tombol
   baca yang tak sengaja mati cuma merepotkan, tombol edit yang tak sengaja
   hidup membuat orang mengisi data yang bukan haknya.

   Tautan <a> (cetak SPK, surat jalan) tidak pernah disentuh: itu membuka
   dokumen, bukan menulis apa pun.
   ============================================================ */

/** Kelas tombol yang TETAP HIDUP di mode baca-saja -- semuanya membaca. */
// v419: sp-kms-baca = Segarkan & pilih packing -- melihat packing lain bukan mengubah apa pun.
// 16 Des 2026: pd-r, pd-btn, pd-lagi = daftar di #fp-qc; penjaga menyimpannya ada di kartunya (simpro-form-produksi.js).
const SP_TOMBOL_BACA = ["sp-tab", "sp-konf-tab", "sp-tautan", "sp-mode-sub", "sp-kms-baca", "pd-r", "pd-btn", "pd-lagi", "mk-r", "mk-lg", "mk-t"];

function spPanelBacaSaja_(panel, tab) {
  if (!panel) return;
  const bolehEdit = spTabEditBoleh_(tab);

  // Banner: dipasang sekali, dibuang lagi kalau ternyata boleh mengedit
  // (peran bisa datang terlambat -- jawaban server tiba setelah panel dibuka).
  const idBanner = "sp-baca-banner-" + tab;
  const lama = document.getElementById(idBanner);
  if (bolehEdit) {
    if (lama) lama.remove();
    panel.querySelectorAll("[data-sp-kunci]").forEach(function (el) {
      el.disabled = false;
      el.removeAttribute("data-sp-kunci");
    });
    return;
  }
  if (!lama) {
    const perlu = SP_BAGIAN_TAB[tab];
    const namaBagian = (Array.isArray(perlu) ? perlu.join(" / ") : String(perlu || "")).toUpperCase();
    const b = document.createElement("div");
    b.id = idBanner;
    b.className = "sp-baca-banner";
    b.innerHTML = '<b>&#128274; Hanya bisa dilihat.</b> Tab ini diisi bagian <b>' +
      spEsc_(namaBagian) + '</b>. Kamu bisa memeriksa angkanya di sini &#8212; ' +
      'kalau ada yang tidak cocok, sampaikan ke bagian itu.';
    panel.insertAdjacentElement("afterbegin", b);
  }

  // Isian & tombol edit dimatikan. Ditandai data-sp-kunci supaya bisa
  // dinyalakan lagi tanpa menyentuh elemen yang memang disabled karena
  // alasan lain (mis. tombol simpan yang mati karena qty masih nol).
  panel.querySelectorAll("input, select, textarea, button").forEach(function (el) {
    if (el.disabled) return;                       // sudah mati, bukan urusan kita
    if (el.tagName === "BUTTON") {
      const kelas = String(el.className || "");
      const baca = SP_TOMBOL_BACA.some(function (k) { return kelas.indexOf(k) !== -1; });
      if (baca) return;
    }
    el.disabled = true;
    el.setAttribute("data-sp-kunci", "1");
  });
}

/** Sisipkan panduan ke panel tab yang sedang aktif, sekali saja per panel. */
function spPasangPanduan_(tab) {
  // v155: panel dicari dengan KONVENSI yang sama dengan spSwitchTab
  // (id panel = "sp-panel-" + tab, dengan alias untuk tab bermode), bukan
  // daftar keras. Daftar lama membuat tab yang lahir kemudian diam-diam
  // kehilangan panduannya: konfpot/konfset sejak v116, siapkan sejak v145,
  // keluar sejak v150 -- tidak ada satu pun yang melempar error, panduannya
  // cuma tidak pernah muncul.
  const ALIAS = SP_ALIAS_PANEL;
  const panel = document.getElementById("sp-panel-" + (ALIAS[tab] || tab));
  if (!panel || panel.querySelector(".sp-panduan")) return;
  const html = spPanduanHtml_(tab);
  if (html) panel.insertAdjacentHTML("afterbegin", html);
}

/**
 * Segarkan mode baca-saja untuk tab yang sedang terbuka.
 *
 * Dipanggil dari dua arah: saat tab dibuka, dan lewat MutationObserver saat
 * isi panel dirender belakangan (hampir semua panel diisi SETELAH data tiba
 * dari server). Tanpa pengamat, tombol yang lahir sesudah pengunciannya
 * berjalan akan hidup -- dan itu justru tombol simpan, karena form biasanya
 * dirender paling akhir.
 */
function spSegarkanBaca_(tab) {
  const t = tab || window.SP_TAB;
  if (!t) return;
  const ALIAS = SP_ALIAS_PANEL;
  const panel = document.getElementById("sp-panel-" + (ALIAS[t] || t));
  if (!panel) return;
  spPanelBacaSaja_(panel, t);

  // Pengamat dipasang sekali per panel. Ia hanya menyalakan penjadwalan
  // ringan (requestAnimationFrame) supaya render besar tidak memicu
  // penguncian puluhan kali dalam satu tarikan napas.
  if (panel.dataset.spAmatBaca) return;
  panel.dataset.spAmatBaca = "1";
  if (typeof MutationObserver !== "function") return;
  let jadwal = null;
  new MutationObserver(function () {
    if (jadwal) return;
    jadwal = requestAnimationFrame(function () {
      jadwal = null;
      if (window.SP_TAB === t) spPanelBacaSaja_(panel, t);
    });
  }).observe(panel, { childList: true, subtree: true });
}

/* ============================================================================================================================
 * v495 -- ANIMASI MASUK SELURUH ISI PANEL (rjdMasuk_ di simpro-global.js; langkah 3 roadmap animasi sesudah Upah v493 dan Kas dkk. v494)
 * KAPAN: tab / fase BERGANTI (termasuk pendaratan pertama), PO dipilih, lalu SEKALI lagi per blok saat datanya tiba.
 * TIDAK: muat ulang senyap sesudah Simpan, mengetik / mengisi form, render ulang biasa, tab yang sama dipanggil lagi.
 * Halaman ini punya +-40 pemuat dan panel yang bloknya tidak berkelas bersama, jadi pemicunya SATU, di spSwitchTab:
 *   1. blok = anak langsung panel yang terlihat (satu pembungkus tunggal dibuka satu tingkat), barisnya = baris tabel di dalamnya;
 *   2. sesudah itu panel DIJAGA MutationObserver: blok yang isinya berganti (data tiba) masuk SEKALI lagi. Penjagaan lepas begitu orang
 *      menyentuh halaman (pointerdown / keydown), tab berganti, atau 12 detik -- sesudah itu render apa pun tidak beranimasi. Itulah
 *      yang membuat muat ulang sesudah Simpan diam: Simpan didahului pointerdown.
 * JANGAN menganimasikan leluhur elemen position:fixed (SP_MASUK_TETAP): transform pada leluhur menjadikannya acuan si fixed, jadi
 * bilah aksi yang menempel di dasar layar ikut meloncat selama animasi (nisan .sp-siap-aksi di simpro-spk.css). Blok yang memuatnya
 * dibuka satu tingkat; elemen fixed-nya sendiri tidak pernah dianimasikan. Menambah elemen fixed di dalam panel = tambahkan di sini.
 * ============================================================================================================================ */
const SP_MASUK_TETAP = ".sp-pratinjau, .sp-siap-aksi, .sp-konf-aksi-massal, .sp-keatas";
const SP_MASUK_PETA = { akar: "blok", baris: "tbody > tr" };
let SP_MASUK_JAGA = null, SP_MASUK_PAKSA = false, SP_MASUK_DENGAR = false, SP_MASUK_PERTAMA = true;
function spMasukTampak_(el) {
  return el.nodeType === 1 && !/^(SCRIPT|STYLE|TEMPLATE)$/.test(el.tagName) && !el.classList.contains("hidden") && !el.matches(SP_MASUK_TETAP) && el.getClientRects().length > 0;
}
function spMasukBlok_(panel) {
  let anak = Array.prototype.filter.call(panel.children, spMasukTampak_);
  if (anak.length === 1 && anak[0].tagName !== "TABLE" && anak[0].children.length > 1) anak = Array.prototype.filter.call(anak[0].children, spMasukTampak_);
  const keluar = [];
  anak.forEach(function (el) {
    if (!el.querySelector(SP_MASUK_TETAP)) { keluar.push(el); return; }
    Array.prototype.forEach.call(el.children, function (c) { if (spMasukTampak_(c) && !c.querySelector(SP_MASUK_TETAP)) keluar.push(c); });
  });
  return keluar;
}
function spMasukLepas_() { const j = SP_MASUK_JAGA; SP_MASUK_JAGA = null; if (j) { j.obs.disconnect(); clearTimeout(j.batas); } }
function spMasukPanel_(kartuBaru) {
  if (typeof rjdMasuk_ !== "function") return;
  spMasukLepas_();
  const panel = document.querySelector("[id^='sp-panel-']:not(.hidden)"); if (!panel) return;
  const blok = spMasukBlok_(panel), kartuPO = document.getElementById("sp-kartu-po");
  if ((SP_MASUK_PERTAMA || kartuBaru) && kartuPO && spMasukTampak_(kartuPO)) blok.unshift(kartuPO);   // kartu Pilih PO ikut hanya saat ia BARU muncul
  SP_MASUK_PERTAMA = false;
  if (blok.length) rjdMasuk_(blok, SP_MASUK_PETA);
  if (typeof MutationObserver !== "function") return;
  if (typeof PD_TAB !== "undefined" && PD_TAB[window.SP_TAB]) return;   // tujuh daftarnya tiba satu-satu: animasi per kedatangan = berkedip tujuh kali
  const tiba = new WeakSet(), jaga = {};
  jaga.obs = new MutationObserver(function (ms) {
    if (SP_MASUK_JAGA !== jaga) return;
    const semua = spMasukBlok_(panel), kena = [];
    const catat = function (b) { if (b && !tiba.has(b) && kena.indexOf(b) < 0) kena.push(b); };
    ms.forEach(function (m) {
      const baru = Array.prototype.filter.call(m.addedNodes, function (n) { return n.nodeType === 1; });
      if (!baru.length) return;
      const induk = semua.filter(function (b) { return b === m.target || b.contains(m.target); })[0];
      if (induk) { catat(induk); return; }
      semua.forEach(function (b) { if (baru.some(function (n) { return n === b || n.contains(b); })) catat(b); });   // blok BARU (isi pembungkus diganti)
    });
    kena.forEach(function (b) { tiba.add(b); });
    if (kena.length) rjdMasuk_(kena, SP_MASUK_PETA);
  });
  jaga.obs.observe(panel, { childList: true, subtree: true });
  jaga.batas = setTimeout(function () { if (SP_MASUK_JAGA === jaga) spMasukLepas_(); }, 12000);
  SP_MASUK_JAGA = jaga;
  if (!SP_MASUK_DENGAR) {
    SP_MASUK_DENGAR = true;
    document.addEventListener("pointerdown", spMasukLepas_, true);
    document.addEventListener("keydown", spMasukLepas_, true);
  }
}
function spSwitchTab(tab) {
  if (typeof pdAlihDaftar_ === "function" && pdAlihDaftar_(tab)) return;   // 22 Des 2026: Orderan Masuk dan Order selesai dan batal jadi pilihan di tab Order
  if (typeof hbAlih_ === "function" && hbAlih_(tab)) return;   // 21 Des 2026: empat tab per order dibuka di tab Order, dari mana pun dipanggil
  if (window.SP_LIHAT_SAJA && typeof pdBuka_ === "function") tab = "pdorder";   // tab lain tidak ada baginya, dari mana pun dipanggil
  const lama_ = window.SP_TAB, paksa_ = SP_MASUK_PAKSA, k_ = document.getElementById("sp-kartu-po"), kSembunyi_ = !!k_ && k_.classList.contains("hidden"); SP_MASUK_PAKSA = false;
  spSwitchTabInti_(tab);
  if (lama_ !== tab || paksa_ || SP_MASUK_PERTAMA) spMasukPanel_(kSembunyi_);   // v495 (PERTAMA: SP_TAB sudah "orderan" sejak spInitDuaTingkat_, jadi pendaratan tidak terbaca berganti)
}
function spSwitchTabInti_(tab) {
  window.SP_TAB = tab;
  // Dua tingkat (v110): pastikan fase pemilik tab ini yang terbuka --
  // pemanggil programatik (lompatan gelaran->cutting, pilih PO, penyaring
  // bagian) tidak tahu-menahu soal fase, dan memang tidak perlu tahu.
  const faseTab = spFaseDariTab_(tab);
  if (faseTab) {
    window.SP_FASE = faseTab;
    window.SP_SUBTAB_TERAKHIR = window.SP_SUBTAB_TERAKHIR || {};
    window.SP_SUBTAB_TERAKHIR[faseTab] = tab;
  }
  spRenderFase_();
  spRenderSub_();
  // HANYA bar subtab (perbaikan v112): selector lama menyapu SEMUA .sp-tab
  // termasuk tombol fase (ber-data-fase, tanpa data-tab) -- kelas active
  // fase yang barusan dipasang renderer langsung dilucuti lagi di sini,
  // pil navy fase tak pernah terlihat. Fase milik spRenderFase_, bar ini
  // hanya mengurus langkahnya.
  document.querySelectorAll("#sp-subtabs .sp-tab").forEach(function (b) {
    b.classList.toggle("active", b.dataset.tab === tab);
  });
  // Bar tab v96 satu baris gulung: tab aktif dibawa ke tengah pandangan --
  // tanpa ini, pindah ke tab yang sedang terpotong di tepi terasa "hilang".
  try {
    // dua bar, dua gulungan: tombol FASE aktif dan tombol SUBTAB aktif
    // sama-sama dibawa ke tengah pandangan (v112).
    const btnFase = document.querySelector('#sp-tabs .sp-tab[data-fase="' + window.SP_FASE + '"]');
    if (btnFase && btnFase.scrollIntoView) {
      btnFase.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    }
    const btnAktif = document.querySelector('#sp-subtabs .sp-tab[data-tab="' + tab + '"]');
    if (btnAktif && btnAktif.scrollIntoView) {
      btnAktif.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    }
  } catch (eTab) { /* browser tua: biarkan */ }
  // Panduan disisipkan saat tab pertama kali dibuka, bukan saat halaman
  // dimuat -- sembilan blok panduan sekaligus di DOM tidak ada gunanya.
  spPasangPanduan_(tab);
  // v156: mode baca-saja dipasang SESUDAH panel terbuka. Isi panel banyak yang
  // dirender belakangan (setelah data tiba), jadi ini diulang di spSegarkanBaca_
  // yang dipanggil renderer -- sekali di sini saja tidak cukup.
  spSegarkanBaca_(tab);
  // ---- Buka-tutup panel: WILDCARD, bukan daftar keras (v105) ----
  // Dulu sembilan getElementById eksplisit -- dan panel KESEPULUH (sp-panel-qc,
  // v103) lupa didaftarkan: kelas hidden-nya tidak pernah dilepas, tab QC
  // tampil kosong walau datanya sudah termuat. Bug kelas "daftar keras yang
  // harus diingat manusia". Sekarang satu aturan untuk semua id sp-panel-*:
  // panel yang lahir kapan pun otomatis ikut, tidak ada lagi yang bisa lupa.
  // Konvensi yang menopangnya: data-tab tombol == akhiran id panelnya.
  // Alias panel (v116): konfpot & konfset adalah DUA PINTU ke SATU panel
  // fisik sp-panel-konf -- subtab yang menentukan modenya, bukan sakelar
  // internal (sakelar lama dipensiunkan, lihat spMuatKonfMode_).
  if (SP_MASTER_TAB[tab]) spPanelMaster_();   // v379: panel master harus ADA sebelum toggle di bawah
  if (SP_BELI_TAB[tab]) spPanelBeli_();       // v380: panel beli, sama
  if (SP_LAPORAN_TAB[tab]) spPanelLaporan_(); // v410: panel laporan, sama
  if (tab === "kemas") spPanelKemas_();        // v419: panel packing, sama
  if (typeof pdPanel_ === "function") pdPanel_(tab);   // 16 Des 2026: panel Pekerjaan, Order, Semua menu -- dibuat JS, tanpa tempel template
  if (tab === "btj") spPanelBtj_();            // 15 Des 2026: panel BTJ, sama
  const SP_PANEL_ALIAS = SP_ALIAS_PANEL;
  const idPanelTujuan = "sp-panel-" + (SP_PANEL_ALIAS[tab] || tab);
  document.querySelectorAll("[id^='sp-panel-']").forEach(function (p) {
    p.classList.toggle("hidden", p.id !== idPanelTujuan);
  });
  // v213: bar pintasan generik -- dirakit untuk subtab ini (lihat SP_PINTASAN_PETA).
  spPintasanUntuk_(tab);
  // Kartu "Pilih PO" cuma relevan untuk dua tab pertama. Tab Konfirmasi
  // melihat semua yang menunggu LINTAS ORDER -- memaksa pilih PO dulu di situ
  // justru membalik cara kepala line bekerja (dia pegang beberapa order).
  const kartuPO = document.getElementById("sp-kartu-po");
  // v107: tab QC memakai kartu PO BERSAMA seperti tab lain -- picker internal
  // bawaan qc.html-lah yang disembunyikan (lihat qcSinkronPOAktif_). Satu
  // halaman satu cara memilih PO.
  // v117: kartu PO tampil juga di konfpot/konfset -- sebagai PENYARING
  // OPSIONAL, bukan syarat. Konfirmasi itu kotak masuk lintas-PO: kosong
  // = tampil semua (orang membukanya justru untuk tahu apa yang menunggu);
  // PO terpilih = daftar tersaring, dengan chip "tampilkan semua" untuk
  // melepas saringan tanpa mengganggu PO aktif tab lain.
  // v156: SOP ikut menyembunyikan kartu PO -- panduan kerja tidak ada
  // hubungannya dengan order mana pun, dan kartu yang tetap tampil di situ
  // mengundang orang mengira SOP-nya berbeda per PO.
  // Tab Orderan ikut menyembunyikan kartu Pilih PO: daftarnya sendiri SUDAH
  // pemilih PO (klik baris = pilih + lompat ke fase kerja). Dua pemilih di
  // satu layar cuma bikin ragu mana yang berlaku.
  // detailorder TIDAK ikut disembunyikan: ia justru butuh PO terpilih, dan
  // kartunya adalah satu-satunya cara mengganti PO tanpa balik ke daftar.
  // ordermasuk (v339) ikut menyembunyikan kartu Pilih PO, dan alasannya
  // paling telanjang di antara semuanya: isi tab itu justru order yang BELUM
  // punya PO. Kartu pemilih PO di atasnya cuma mengundang salah paham.
  if (kartuPO) kartuPO.classList.toggle("hidden",
    tab === "riw" || tab === "sop" || tab === "orderan" || tab === "ordermasuk" || !!SP_MASTER_TAB[tab] || !!SP_BELI_TAB[tab] || tab === "lprselisih" ||
    (typeof PD_TAB !== "undefined" && !!PD_TAB[tab]));

  if (typeof pdBuka_ === "function" && pdBuka_(tab)) return;
  if (tab === "konfpot") { spMuatKonfMode_("potongan"); return; }
  if (tab === "konfset") { spMuatKonfMode_("setoran"); return; }
  if (tab === "pola" || tab === "sampel") { spMuatTahap(tab); return; }
  if (tab === "marker") { spMuatMarker(); spMuatSemuaMarker_(); return; }
  // v181: tiga pintu, satu panel, tahap terkunci per pintu. Pintu Finishing
  // IKUT dikunci -- kalau cuma Potong & Jahit yang terkunci, pintu Finishing
  // masih menampilkan pemilih tahap dan orang bisa mencatat Potong dari sana,
  // menghidupkan lagi kebingungan yang justru mau ditutup.
  // v312 (P7 PF-1): sesudah spSesudahTulis_ membuang cache, tab QC WAJIB memuat ulang -- kalau tidak,
  // qcSinkronPOAktif_ pulang lebih awal (PO & rincian masih sama) dan layar menampilkan "tersedia 0"
  // untuk setoran yang barusan dikonfirmasi di tab sebelah.
  if (tab === "qc") { spMuatQC_(); qcSinkronPOAktif_(); qcSegarkanBilaBasi_(); qcModeSub_("input"); qcKunciTahap_("Finishing"); return; }
  if (tab === "qcpot") { spMuatQC_(); qcSinkronPOAktif_(); qcSegarkanBilaBasi_(); qcModeSub_("input"); qcKunciTahap_("Potong"); return; }
  if (tab === "qcjahit") { spMuatQC_(); qcSinkronPOAktif_(); qcSegarkanBilaBasi_(); qcModeSub_("input"); qcKunciTahap_("Jahit"); return; }
  if (tab === "qcring") { spMuatQC_(); qcSinkronPOAktif_(); qcModeSub_("ringkasan"); qcMuatRiwayatPO_(); return; }   // v298: sesi QC PO aktif
  if (tab === "approval") { spMuatApproval_(); return; }
  if (tab === "sop") { spMuatSOP_(); return; }
  if (tab === "ordermasuk") { spMuatOrderMasuk_(); return; }   // tanpa paksa: lihat penjaga di fungsinya
  if (tab === "orderan") { spRenderOrderan_(); return; }
  if (tab === "detailorder") { spMuatDetailOrder_(); return; }
  // v178: daftar tercatat dimuat SEKALIGUS saat tabnya dibuka, tidak menunggu
  // line/warna dipilih. Koreksi sering dilakukan tanpa niat mencatat apa pun --
  // memaksa mengisi form dulu berarti menyuruh orang menyiapkan input untuk
  // sesuatu yang justru ingin dibatalkannya.
  const jenisTercatat = { cutting: "cutting", bagi: "distribusi", setor: "setoran" }[tab];
  if (jenisTercatat && window.SP_PO_AKTIF) spMuatTercatat_(jenisTercatat);
  if (tab === "keluar") { if (window.SP_PO_AKTIF) spMuatKeluar_(); return; }
  if (tab === "siapkan") { spMuatSiapkan_(); return; }
  if (tab === "spkrekap") { if (!window.SP_PO) spMuatDistribusi(); return; }
  if (tab === "stok") { spMuatStok_(); return; }
  if (tab === "kemas") { spMuatKemas_(); return; }   // v419
  if (tab === "btj") { spMuatBtj_(); return; }       // 15 Des 2026
  if (tab === "terkirim") { spMuatTerkirim_(); return; }
  if (tab === "gelar") { spMuatGelaran(); return; }
  if (tab === "riw") { spMuatRiwayat(); return; }
  if (SP_MASTER_TAB[tab]) { spMuatMaster_(tab); return; }   // v379
  if (SP_BELI_TAB[tab]) { spMuatBeli_(tab); return; }       // v380
  if (SP_LAPORAN_TAB[tab]) { spMuatLaporan_(tab); return; } // v410
  if (tab === "setor") { spMuatLineSetoran_(); spMuatSetoran(); return; }
  if (!window.SP_PO_AKTIF) return;
  if (tab === "cutting" && !window.SP_CUT) spMuatCutting();
  if (tab === "bagi" && !window.SP_PO) spMuatDistribusi();
}

function spMuatCutting() {
  const wadah = document.getElementById("sp-cut-tabel");
  if (wadah) wadah.innerHTML = spMuatHtml_("Memuat rincian PO...");
  const urutMuat = spMuatMulai_("spMuatCutting");   // v343 (PF-3)
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({
      idToken: SP_ID_TOKEN, action: "getPOUntukCutting",
      idPurchaseOrder: window.SP_PO_AKTIF,
      // v477 (size anak tahap 2): HANYA form hasil cutting yang meminta size LABEL
      // ("5-6" .. "15+") sebagai kolom sendiri. Pemanggil lain rute yang sama
      // (form QC, approval sampel) sengaja tidak mengirimnya: mereka masih bekerja
      // per size baku sampai tahap 3. Butuh gs >= @498; gs lama mengabaikan bendera
      // ini dan menjawab bentuk lama (label tetap di All Size), jadi urutan rilis aman.
      sizeLabel: true
    })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (spMuatBasi_("spMuatCutting", urutMuat)) return;   // v343 (PF-3): jawaban basi
    if (!d || !d.success) {
      wadah.innerHTML = '<p class="sp-pesan sp-galat">' +
        rjdEscapeHtml_((d && d.error) || "Gagal memuat rincian PO.") + '</p>';
      return;
    }
    window.SP_CUT = d;
    spRenderFormCutting();
  })
  .catch(function (e) {
    if (spMuatBasi_("spMuatCutting", urutMuat)) return;   // v343 (PF-3): jawaban basi
    wadah.innerHTML = '<p class="sp-pesan sp-galat">' + spEsc_(spPesanGalat_(e, "Muat cutting")) + '</p>';
  });
}

/**
 * Tabel isian hasil potong. Tiap sel menampilkan qty ORDER sebagai acuan dan
 * berapa yang SUDAH tercatat dipotong -- supaya petugas tahu ini pencatatan
 * ke berapa, bukan mengira harus mengisi total dari nol tiap kali.
 */
function spRenderFormCutting() {
  const po = window.SP_CUT;
  if (!po) return;

  const dipakai = {};
  po.baris.forEach(function (b) {
    Object.keys(b.sizeQty).forEach(function (sz) { dipakai[sz] = true; });
  });
  const kolom = po.sizeKolom.filter(function (sz) { return dipakai[sz]; });

  // Ringkasan catatan yang sudah ada -- konteks sebelum mengisi.
  const rk = document.getElementById("sp-cut-ringkas");
  if (po.sudahAdaCatatan) {
    const kain = Object.keys(po.kainTotal || {});
    rk.innerHTML = '<div class="sp-ringkas-judul">Sudah tercatat dipotong</div>' +
      '<div class="sp-ringkas-list"><div class="sp-ringkas-item">' +
        '<span>' + po.jumlahBarisCatatan + ' catatan' +
          (po.tanggalTerakhir ? ' &#183; terakhir ' + rjdEscapeHtml_(po.tanggalTerakhir) : '') + '</span>' +
        '<b>' + po.totalPotong + ' pcs</b></div>' +
        (kain.length ? '<div class="sp-ringkas-item"><span>Kain terpakai</span><b>' +
          kain.map(function (s) { return po.kainTotal[s] + " " + rjdEscapeHtml_(s); }).join(", ") +
          '</b></div>' : '') +
      '</div>';
    rk.classList.remove("hidden");
  } else {
    rk.innerHTML = '';
    rk.classList.add("hidden");
  }

  document.getElementById("sp-cut-tabel").innerHTML =
    '<div class="sp-tabelwrap"><table class="sp-tabel"><thead><tr>' +
      '<th>Artikel / Warna</th>' +
      kolom.map(function (sz) { return '<th class="num">' + rjdEscapeHtml_(sz) + '</th>'; }).join("") +
      '<th class="num">Total</th>' +
    '</tr></thead><tbody>' +
    po.baris.map(function (b, i, semua) {
      const s = b.totalSelisih;
      // ---- Kelompok per ITEM (v109) -- pola yang sama dengan tabel Loading.
      // Header per (artikel+style) + subtotal order/potong item; nama item
      // tidak diulang di tiap baris warna.
      const kunciItem = [b.artikel, b.style].filter(Boolean).join(" / ") || "(tanpa nama)";
      const kunciSebelum = i > 0
        ? ([semua[i-1].artikel, semua[i-1].style].filter(Boolean).join(" / ") || "(tanpa nama)")
        : null;
      let kepala = "";
      if (kunciItem !== kunciSebelum) {
        let orderItem = 0, potongItem = 0;
        semua.forEach(function (x) {
          const k = [x.artikel, x.style].filter(Boolean).join(" / ") || "(tanpa nama)";
          if (k !== kunciItem) return;
          orderItem += (x.totalOrder || 0);
          potongItem += (x.totalPotong || 0);
        });
        kepala = '<tr class="sp-grup-item"><td colspan="' + (kolom.length + 2) + '">' +
          rjdEscapeHtml_(kunciItem) +
          '<span class="sp-grup-sisa">order ' + orderItem + ' &#183; potong ' + potongItem + '</span></td></tr>';
      }
      return kepala + '<tr data-artikel="' + rjdEscapeHtml_(b.artikel || "") +
        '" data-style="' + rjdEscapeHtml_(b.style || "") +
        '" data-warna="' + rjdEscapeHtml_(b.warna || "") + '">' +
        '<td><div class="sp-warna">' + rjdEscapeHtml_(b.warna || "-") + '</div>' +
          '<div class="sp-sisa-info">order ' + b.totalOrder + ' &#183; potong ' + b.totalPotong +
            (b.totalPotong ? (s === 0 ? ' (pas)' : (s > 0 ? ' (+' + s + ' overcut)' : ' (' + s + ')')) : '') +
          '</div></td>' +
        kolom.map(function (sz) {
          const order = b.sizeQty[sz] || 0;
          if (!order) return '<td class="num sp-kosong">&#183;</td>';
          const sudah = b.sudahPotong[sz] || 0;
          return '<td class="num"><input class="sp-cut-qty" type="number"' +
            ' data-baris="' + i + '" data-size="' + rjdEscapeHtml_(sz) + '"' +
            ' oninput="spHitungTotalCutting()" placeholder="0"/>' +
            '<div class="sp-maks">order ' + order + (sudah ? ' &#183; ada ' + sudah : '') + '</div></td>';
        }).join("") +
        '<td class="num sp-total-baris" id="sp-cut-tot-' + i + '">0</td>' +
      '</tr>';
    }).join("") +
    '</tbody></table></div>';

  const t = new Date();
  const inp = document.getElementById("sp-cut-tanggal");
  if (inp && !inp.value) {
    inp.value = t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") +
      "-" + String(t.getDate()).padStart(2, "0");
  }
  spDraftPulih_("cutting");   // v344 (PF-5)
  spHitungTotalCutting();
  spTerapkanRecutPending_();   // v183: pemandu re-cut ikut tiap render ulang
}

function spHitungTotalCutting() {
  spHitungTabelSize_({ state: "SP_CUT", wajibPo: true, kelas: "sp-cut-qty", tandaiLebih: false,
    awalanTot: "sp-cut-tot-", idTotal: "sp-cut-total", idBtn: "sp-cut-simpan-btn",
    nolSaja: true, draf: "cutting" });
}

function spSimpanCutting() {
  const po = window.SP_CUT;
  if (!po) return;
  if (!spPoFormSah_(po.idPurchaseOrder, "Form hasil potong")) return;   // v343 (PF-3)
  if (!spSesiSiap_()) return;   // v344 (PF-5)

  const perBaris = {};
  document.querySelectorAll(".sp-cut-qty").forEach(function (inp) {
    const v = Number(inp.value) || 0;
    if (v === 0) return;
    const i = inp.dataset.baris;
    if (!perBaris[i]) perBaris[i] = {};
    perBaris[i][inp.dataset.size] = v;
  });
  const barisKirim = Object.keys(perBaris).map(function (i) {
    const b = po.baris[i];
    return {
      noSO: b.noSO, brand: b.brand, artikel: b.artikel, style: b.style,
      warna: b.warna, sizeQty: perBaris[i]
    };
  });
  if (!barisKirim.length) { alert("Belum ada qty yang diisi."); return; }

  const btn = document.getElementById("sp-cut-simpan-btn");
  const totalKirim = barisKirim.reduce(function (a, b) { return a + Object.keys(b.sizeQty).reduce(function (x, k) { return x + b.sizeQty[k]; }, 0); }, 0);
  const sebelum = Number(po.totalPotong) || 0;   // v304 (PL-6): pembanding periksa()
  spKirim_("simpanHasilCutting", {
    idPurchaseOrder: po.idPurchaseOrder,
    tanggalPotong: (document.getElementById("sp-cut-tanggal") || {}).value || "",
    dipotongOleh: (document.getElementById("sp-cut-oleh") || {}).value || "",
    lokasi: (document.getElementById("sp-cut-lokasi") || {}).value || "",
    kainDipakai: (document.getElementById("sp-cut-kain") || {}).value || "",
    satuanKain: (document.getElementById("sp-cut-satuan") || {}).value || "meter",
    catatan: (document.getElementById("sp-cut-catatan") || {}).value || "",
    // v183: jejak re-cut ikut hanya kalau sesi ini memang lahir dari
    // tombol "Buat re-cut" -- potong biasa tidak membawa apa-apa.
    recutDariQC: (window.SP_RECUT_PENDING && window.SP_RECUT_PENDING.idQC) || "",
    baris: barisKirim
  }, {
    btn: btn,
    periksa: function () {
      return spPeriksaNaik_("getPOUntukCutting", { idPurchaseOrder: po.idPurchaseOrder },
        function (d) { return d.totalPotong; }, sebelum, totalKirim);
    },
    sukses: function (h) {
      spDraftHapus_("cutting");   // v344 (PF-5)
      const kotak = document.getElementById("sp-cut-sukses");
      kotak.innerHTML = h
        ? '<div class="sp-sukses-isi"><b>' + h.totalQty + ' pcs</b> tersimpan (' + h.jumlahBaris + ' baris warna). Total potong PO ini sekarang <b>' + h.totalPotongKumulatif + ' pcs</b>.</div>'
        : '<div class="sp-sukses-isi"><b>' + totalKirim + ' pcs</b> sudah tersimpan (jawaban server hilang di jalan, diperiksa ulang).</div>';
      kotak.classList.remove("hidden");
      // KEDUANYA dikosongkan: catatan potong baru mengubah "sisa yang boleh
      // dibagi" di tab sebelah. Kalau tidak direset, tab Loading masih
      // memakai angka lama dan pembagian berikutnya dihitung dari dasar salah.
      spSesudahTulis_("cutting");   // v312 (P7 PF-1)
      // v312 (P7 PF-2): kotak "Kain dipakai" & "Catatan" DIKOSONGKAN. Backend menulis kain sekali per
      // penyimpanan (baris pertama), jadi kotak yang tetap berisi 45 membuat penyimpanan warna
      // berikutnya membawa 45 m lagi -- "Kain terpakai" dan HPP jadi 90 m padahal 75. Catatan
      // "Re-cut QC-..." yang tertinggal juga mencap potongan biasa berikutnya sebagai re-cut.
      ["sp-cut-kain", "sp-cut-catatan"].forEach(function (id) {
        const el = document.getElementById(id);
        if (el) el.value = "";
      });
      // v183: satu jejak untuk satu penyimpanan. Kalau pending tidak dihapus,
      // potongan biasa berikutnya ikut tercap re-cut QC yang sama.
      window.SP_RECUT_PENDING = null;
      spTerapkanRecutPending_();
      spMuatCutting();
    }
  });
}

/* ============================================================
 * TAB 3 -- KONFIRMASI TERIMA (kepala line)
 * ============================================================
 * Kontrol pihak kedua. Cutting yang MENCATAT serah-terima, line yang
 * MEMBENARKAN -- kalau line mencatat sendiri jatahnya, tidak ada pembanding
 * saat terjadi sengketa, padahal angka ini nanti jadi dasar upah borongan.
 *
 * Selisih TIDAK mengedit angka asli: backend membuat baris KOREKSI berisi
 * selisihnya, sehingga total alokasi jadi benar TANPA menghapus jejak "cutting
 * menyerahkan sekian, line mengaku terima sekian". Justru selisih itulah datanya.
 *
 * Tab ini TIDAK butuh PO dipilih -- kepala line melihat semua yang menunggu
 * untuknya, lintas order.
 * ============================================================ */

/**
 * Dua jenis serah terima yang perlu dikonfirmasi, dan keduanya punya alasan
 * yang sama: barang berpindah antara dua pihak, dan angkanya baru terbukti
 * setelah dihitung ulang -- bukan saat diserahkan.
 *
 *   potongan : Loading -> Sewing     (dikonfirmasi bagian sewing)
 *   setoran  : Sewing  -> Finishing  (dikonfirmasi bagian finishing)
 */
/**
 * Sub-tab konfirmasi milik BAGIAN PENERIMA masing-masing:
 *   potongan : Loading -> Sewing     (dikonfirmasi sewing)
 *   setoran  : Sewing  -> Finishing  (dikonfirmasi finishing)
 *
 * Tanpa penyaringan ini, sewing bisa mengonfirmasi setoran yang dia sendiri
 * kirim -- persis kesalahan yang perbaikan konfirmasi ini ada untuk mencegah.
 * Backend tetap menolaknya, tapi tombol yang terlihat lalu gagal saat ditekan
 * membuat orang mengira sistemnya rusak.
 */
const SP_KONF_BAGIAN = { potongan: "sewing", setoran: "finishing" };

function spTerapkanBagianKonf_() {
  // Peran diambil ASINKRON. Kalau tab Konfirmasi dibuka sebelum jawabannya
  // datang, SP_BAGIAN masih undefined -- dan tanpa penjagaan ini, SEMUA
  // sub-tab akan disembunyikan karena tidak ada yang cocok.
  if (window.SP_BAGIAN === undefined) return;

  const bagian = window.SP_BAGIAN || [];
  // Bagian KOSONG = semua bagian. Aturan yang sama berlaku di penyaring tab
  // utama dan di backend -- staf lama yang kolom Bagian-nya belum diisi tidak
  // boleh mendadak kehilangan sub-tab.
  const semua = window.SP_BAGIAN_SEMUA || !bagian.length;
  let pertama = null;

  document.querySelectorAll(".sp-konf-tab").forEach(function (b) {
    const perlu = SP_KONF_BAGIAN[b.dataset.jenis];
    const boleh = semua || !perlu || bagian.indexOf(perlu) !== -1;
    b.classList.toggle("hidden", !boleh);
    if (boleh && !pertama) pertama = b.dataset.jenis;
  });

  // Kalau jenis yang sedang aktif ternyata bukan miliknya, pindah ke yang
  // pertama boleh -- kalau tidak, daftarnya kosong tanpa penjelasan.
  const aktif = window.SP_KONF_JENIS || "potongan";
  const perluAktif = SP_KONF_BAGIAN[aktif];
  if (!semua && perluAktif && bagian.indexOf(perluAktif) === -1 && pertama) {
    spSwitchKonf(pertama);
  }
}

/**
 * v116: mode konfirmasi DITENTUKAN SUBTAB fase (Sewing>Konfirmasi Potongan
 * = potongan; Finishing>Konfirmasi Setoran = setoran). Sakelar internal
 * .sp-konf-tabs dipensiunkan -- disembunyikan di sini, markup dibiarkan
 * (menghapusnya = bedah template; kalau kelak dibongkar, hapus sekalian
 * spSwitchKonf & spTerapkanBagianKonf_ di bawah). Dua navigasi untuk satu
 * pilihan hanya melahirkan keadaan saling bertentangan -- persis yang
 * terjadi: berdiri di "Konfirmasi Potongan" sambil melihat alur setoran.
 */

/* ============================================================
   SIAPKAN POTONGAN -- papan kerja tim loading (v145)
   ============================================================
   Menjawab "hari ini saya harus menyiapkan apa saja". LINTAS PO: kartu Pilih
   PO di atas berlaku sebagai PENYARING OPSIONAL, sama seperti tab Konfirmasi
   (v117) -- kosong berarti tampil semua, karena orang membuka tab ini justru
   untuk tahu apa yang menunggu.

   Tab ini SENGAJA tidak bisa membagi apa pun. Pembagian tetap di subtab
   sebelahnya. Dua pintu untuk satu keputusan adalah sumber kebingungan yang
   pemisahan ini justru dibuat untuk menyelesaikannya.

   Menandai "sudah disiapkan" BUKAN GERBANG: kepala line tetap bisa
   konfirmasi terima walau penandaannya terlewat. Yang hilang cuma jejak
   waktunya, bukan barangnya.
   ============================================================ */

/* ============================================================
 * POTONGAN KELUAR -- potongan yang diambil klien (v150)
 * ============================================================
 * Dua kejadian, satu form:
 *   Set Lengkap -- klien menjahit sendiri (kejar deadline photoshoot)
 *   Panel       -- klien minta panel saja dari potongan yang sudah ada
 *
 * Efek keduanya ke pool sama: sekian pcs tidak akan jadi baju di sini. Yang
 * berbeda cuma keterangannya, dan itu perlu dicatat supaya pertanyaan "kenapa
 * 20 pcs Dusty Pink berkurang" bisa dijawab setahun lagi tanpa menebak.
 *
 * Panel yang DIPOTONG KHUSUS bukan di sini -- itu mode "Panel klien" di tab
 * Gelaran. Kainnya bertambah, potongannya tidak pernah masuk pool.
 *
 * Sisa yang boleh dikeluarkan dihitung BACKEND dengan rumus yang sama persis
 * dengan form pembagian (keduanya mengambil dari pool yang sama), lalu
 * dikurangi lagi dengan yang sudah pernah keluar.
 * ============================================================ */

function spMuatKeluar_() {
  const idPO = window.SP_PO_AKTIF;
  if (!idPO) return;
  const wadah = document.getElementById("sp-keluar-tabel");
  if (wadah) wadah.innerHTML = spMuatHtml_("Memuat rincian PO...");
  const urutMuat = spMuatMulai_("spMuatKeluar_");   // v343 (PF-3)
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "getPOUntukPotonganKeluar", idPurchaseOrder: idPO })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (spMuatBasi_("spMuatKeluar_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    if (!d || !d.success) {
      wadah.innerHTML = '<p class="sp-pesan sp-galat">' +
        rjdEscapeHtml_((d && d.error) || "Gagal memuat rincian PO.") + '</p>';
      return;
    }
    window.SP_KELUAR = d;
    spRenderKeluar_();
  })
  .catch(function (e) {
    if (spMuatBasi_("spMuatKeluar_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    wadah.innerHTML = '<p class="sp-pesan sp-galat">' + spEsc_(spPesanGalat_(e, "Muat potongan keluar")) + '</p>';
  });
}

/** Mode terpilih: "Set Lengkap" | "Panel". */
function spKeluarJenis_() {
  const r = document.querySelector('input[name="sp-keluar-jenis"]:checked');
  return (r && r.value) ? r.value : "Set Lengkap";
}

function spUbahJenisKeluar_() {
  const panel = spKeluarJenis_() === "Panel";
  const blok = document.getElementById("sp-keluar-panel-blok");
  if (blok) blok.classList.toggle("hidden", !panel);
  document.querySelectorAll("#sp-keluar-mode .sp-mode-opsi").forEach(function (el) {
    const inp = el.querySelector("input");
    el.classList.toggle("aktif", !!(inp && inp.checked));
  });
}

function spRenderKeluar_() {
  const po = window.SP_KELUAR;
  const wadah = document.getElementById("sp-keluar-tabel");
  if (!po || !wadah) return;

  // Kolom size yang benar-benar dipakai PO ini saja.
  const dipakai = {};
  (po.baris || []).forEach(function (b) {
    Object.keys(b.sizeQty || {}).forEach(function (sz) { dipakai[sz] = true; });
  });
  const kolom = (po.sizeKolom || []).filter(function (sz) { return dipakai[sz]; });
  window.SP_KELUAR_KOLOM = kolom;

  wadah.innerHTML =
    '<div class="sp-tabelwrap"><table class="sp-tabel"><thead><tr>' +
      '<th>Artikel / Warna</th>' +
      kolom.map(function (sz) { return '<th class="num">' + rjdEscapeHtml_(sz) + '</th>'; }).join("") +
      '<th class="num">Total</th>' +
    '</tr></thead><tbody>' +
    (po.baris || []).map(function (b, i, semua) {
      const habis = b.totalSisa <= 0;
      const kunciItem = [b.artikel, b.style].filter(Boolean).join(" / ") || "(tanpa nama)";
      const kunciSebelum = i > 0
        ? ([semua[i-1].artikel, semua[i-1].style].filter(Boolean).join(" / ") || "(tanpa nama)")
        : null;
      let kepala = "";
      if (kunciItem !== kunciSebelum) {
        let sisaItem = 0, keluarItem = 0;
        semua.forEach(function (x) {
          const k = [x.artikel, x.style].filter(Boolean).join(" / ") || "(tanpa nama)";
          if (k !== kunciItem) return;
          sisaItem += (x.totalSisa > 0 ? x.totalSisa : 0);
          keluarItem += (x.totalSudahKeluar || 0);
        });
        kepala = '<tr class="sp-grup-item"><td colspan="' + (kolom.length + 2) + '">' +
          rjdEscapeHtml_(kunciItem) +
          '<span class="sp-grup-sisa">tersedia ' + sisaItem + ' pcs' +
          (keluarItem ? ' \u00b7 sudah keluar ' + keluarItem : '') + '</span></td></tr>';
      }
      return kepala + '<tr' + (habis ? ' class="sp-habis"' : '') + '>' +
        '<td><div class="sp-warna">' + rjdEscapeHtml_(b.warna || "-") + '</div>' +
          '<div class="sp-sisa-info">' + (habis ? 'tidak ada yang tersedia'
            : ('tersedia ' + b.totalSisa + ' pcs')) +
          ((b.totalSudahKeluar || 0) ? ' \u00b7 keluar ' + b.totalSudahKeluar : '') +
          '</div></td>' +
        kolom.map(function (sz) {
          const order = b.sizeQty[sz] || 0;
          const sisa = b.sisa[sz] === undefined ? 0 : b.sisa[sz];
          if (!order) return '<td class="num sp-kosong">&#183;</td>';
          if (sisa <= 0) return '<td class="num sp-kosong" title="tidak ada yang tersedia">0</td>';
          return '<td class="num"><input class="sp-keluar-qty" type="number" min="0" max="' + sisa + '"' +
            ' data-baris="' + i + '" data-size="' + rjdEscapeHtml_(sz) + '"' +
            ' oninput="spHitungKeluar_()" placeholder="0"/>' +
            '<div class="sp-maks">/' + sisa + '</div></td>';
        }).join("") +
        '<td class="num sp-total-baris" id="sp-keluar-tot-' + i + '">0</td>' +
      '</tr>';
    }).join("") +
    '</tbody></table></div>';

  // Tanggal default hari ini
  const t = new Date();
  const inp = document.getElementById("sp-keluar-tanggal");
  if (inp && !inp.value) {
    inp.value = t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") +
      "-" + String(t.getDate()).padStart(2, "0");
  }
  spRenderRiwayatKeluar_();
  spUbahJenisKeluar_();
  spDraftPulih_("keluar");   // v344 (PF-5)
  spHitungKeluar_();
}

function spRenderRiwayatKeluar_() {
  const po = window.SP_KELUAR;
  const el = document.getElementById("sp-keluar-riwayat");
  if (!el) return;
  const riw = (po && po.riwayatKeluar) || [];
  if (!riw.length) {
    el.innerHTML = '<p class="sp-info">Belum ada potongan yang keluar untuk PO ini.</p>';
    return;
  }
  // Dikelompokkan per NOMOR SURAT JALAN -- satu serah-terima ke klien bisa
  // berisi beberapa warna, dan yang dibatalkan orang adalah serahannya,
  // bukan barisnya satu per satu.
  const perSJ = {};
  riw.forEach(function (b) {
    const k = b.noSuratJalan || "(tanpa nomor)";
    if (!perSJ[k]) perSJ[k] = [];
    perSJ[k].push(b);
  });
  el.innerHTML = '<div class="sp-ringkas-judul">Sudah keluar (' + po.totalKeluar + ' pcs)</div>' +
    Object.keys(perSJ).map(function (sj) {
      const grup = perSJ[sj];
      const g0 = grup[0];
      let tot = 0;
      grup.forEach(function (x) { tot += x.totalQty || 0; });
      return '<div class="sp-keluar-kartu">' +
        '<div class="sp-keluar-kepala">' +
          // v153: nomornya jadi TAUTAN CETAK. Dokumennya bukan surat jalan
          // biasa -- isinya potongan, bukan barang jadi, dan halaman cetak
          // menuliskannya terang-terangan supaya penerima tidak salah kira.
          '<b>' + spTombolDok_("sp-tautan sp-tautan-btn", rjdEscapeHtml_(sj),
            "/p/cetak.html?jenis=sjpotongan&id=" + encodeURIComponent(sj),
            "Surat Jalan Potongan " + sj, tot + " pcs \u00b7 " + (g0.jenisKeluar || "")) + '</b>' +
          '<span>' + rjdEscapeHtml_(g0.jenisKeluar || "") +
            (g0.komponen ? ' \u00b7 ' + rjdEscapeHtml_(g0.komponen) : '') + '</span>' +
          '<b class="sp-keluar-qty-total">' + tot + ' pcs</b>' +
        '</div>' +
        '<div class="sp-keluar-meta">' +
          rjdEscapeHtml_(g0.tanggal || "") +
          (g0.diambilOleh ? ' \u00b7 diambil ' + rjdEscapeHtml_(g0.diambilOleh) : '') +
          (g0.keperluan ? ' \u00b7 ' + rjdEscapeHtml_(g0.keperluan) : '') +
        '</div>' +
        grup.map(function (x) {
          // v478 (size anak tahap 3A): teks MENTAH di sini, di-escape SEKALI di <small> di bawah -- pola v477 daftar gelaran.
          // Dulu sz di-escape di sini DAN `per` lagi di sel: label size dari Detail All Size diketik orang ("S & M" tampil
          // "S &amp; M"), dan sejak gs @499 label itu memang sampai ke potongan keluar.
          const per = Object.keys(x.sizeQty || {}).map(function (sz) {
            return sz + " " + x.sizeQty[sz];
          }).join("  ");
          return '<div class="sp-keluar-baris">' +
            '<span>' + rjdEscapeHtml_(x.warna || "-") +
              ' <small>' + rjdEscapeHtml_(per) + '</small></span>' +
            '<button class="sp-btn-kecil sp-btn-bahaya" data-id="' + spEsc_(x.idKeluar) +
              '" onclick="spBatalKeluar_(this.dataset.id)" type="button">Batalkan</button>' +
          '</div>';
        }).join("") +
      '</div>';
    }).join("");
}

function spHitungKeluar_() {
  spHitungTabelSize_({ state: "SP_KELUAR", kelas: "sp-keluar-qty", tandaiLebih: true,
    awalanTot: "sp-keluar-tot-", idTotal: "sp-keluar-total", idBtn: "sp-keluar-simpan",
    draf: "keluar" });
}

function spSimpanKeluar_() {
  const po = window.SP_KELUAR;
  if (!po) return;
  if (!spPoFormSah_(po.idPurchaseOrder, "Form potongan keluar")) return;   // v343 (PF-3)
  if (!spSesiSiap_()) return;   // v344 (PF-5)
  const jenis = spKeluarJenis_();
  const diambil = (document.getElementById("sp-keluar-diambil") || {}).value || "";
  const komponen = (document.getElementById("sp-keluar-komponen") || {}).value || "";
  if (!String(diambil).trim()) {
    alert("Nama yang mengambil wajib diisi.\n\nIni bukti serah-terima ke klien."); return;
  }
  if (jenis === "Panel" && !String(komponen).trim()) {
    alert("Panel yang diambil wajib diisi.\n\nMisal: Badan Depan, Lengan."); return;
  }

  // Rakit per baris warna, hanya yang berisi.
  const perBaris = {};
  document.querySelectorAll(".sp-keluar-qty").forEach(function (inp) {
    const v = Number(inp.value) || 0;
    if (v <= 0) return;
    const i = inp.dataset.baris;
    if (!perBaris[i]) perBaris[i] = {};
    perBaris[i][inp.dataset.size] = v;
  });
  const baris = Object.keys(perBaris).map(function (i) {
    const b = po.baris[i];
    // v478 (size anak tahap 3A): medan detailAllSize DICABUT. Isinya teks Detail All Size ORDER warna ini (dari kolam),
    // bukan potongan yang keluar -- gs <= @498 menyalinnya apa adanya ke baris potongan keluar dan pembacanya menghitung
    // seluruh order sebagai keluar (tanda "SAMA DENGAN TEKS ORDER" di lihatSizeLabelHilir). gs @499 mengabaikannya; label
    // yang keluar kini dikirim sebagai kunci sizeQty biasa.
    return {
      noSO: b.noSO || "", brand: b.brand || "", artikel: b.artikel || "",
      style: b.style || "", warna: b.warna || "",
      sizeQty: perBaris[i]
    };
  });
  if (!baris.length) { alert("Belum ada qty yang diisi."); return; }

  let total = 0;
  baris.forEach(function (b) {
    Object.keys(b.sizeQty).forEach(function (sz) { total += b.sizeQty[sz]; });
  });
  if (!confirm("Catat " + total + " pcs keluar sebagai " + jenis + "?\n\n" +
      "Potongan ini TIDAK akan kembali jadi baju di sini: jumlah yang bisa " +
      "dibagi ke line dan yang bisa dikirim ikut berkurang.")) return;

  const btn = document.getElementById("sp-keluar-simpan");
  btn.disabled = true;
  btn.textContent = "Menyimpan...";
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({
      idToken: SP_ID_TOKEN, action: "simpanPotonganKeluar",
      payload: spPayloadKunci_("keluar", {
        idPurchaseOrder: po.idPurchaseOrder,
        jenisKeluar: jenis,
        komponen: komponen,
        diambilOleh: diambil,
        keperluan: (document.getElementById("sp-keluar-keperluan") || {}).value || "",
        tanggal: (document.getElementById("sp-keluar-tanggal") || {}).value || "",
        catatan: (document.getElementById("sp-keluar-catatan") || {}).value || "",
        baris: baris
      })
    })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    rjdKunciLepas_("keluar");   // @P18-A
    btn.disabled = false;
    btn.textContent = "Simpan Potongan Keluar";
    if (!d || !d.success) { alert((d && d.error) || "Gagal menyimpan."); return; }
    spDraftHapus_("keluar");   // v344 (PF-5)
    alert(d.sudahTercatat
      ? "Potongan keluar ini SUDAH tercatat sebelumnya -- kiriman tadi tidak dicatat dua kali.\nNomor surat jalan: " + d.noSuratJalan
      : "Tercatat: " + d.totalQty + " pcs keluar.\nNomor surat jalan: " + d.noSuratJalan);
    // PO aktif dimuat ulang: sisa di tab Bagi ke Line ikut berubah, dan
    // membiarkan angka lama di layar adalah cara termudah membuat orang
    // membagi barang yang sudah tidak ada.
    spSesudahTulis_("keluar");   // v312 (P7 PF-1)
    spMuatKeluar_();
  })
  .catch(function (e) {   // @P18-A
    btn.disabled = false;
    btn.textContent = "Simpan Potongan Keluar";
    alert(spPesanGalatTulis_(e, "potongan keluar ini"));
  });
}

function spBatalKeluar_(idKeluar) {
  if (!confirm("Batalkan baris " + idKeluar + "?\n\n" +
      "Barisnya tidak dihapus \u2014 statusnya jadi Dibatalkan, dan potongannya " +
      "kembali dihitung tersedia.")) return;
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "batalkanPotonganKeluar", idKeluar: idKeluar })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (!d || !d.success) { alert((d && d.error) || "Gagal membatalkan."); return; }
    spSesudahTulis_("keluar");   // v312 (P7 PF-1)
    spMuatKeluar_();
  })
  .catch(spGalatAlert_("Pembatalan potongan keluar"));
}

/**
 * Tab SOP (v156). Isinya dirender oleh simpro-sop.js -- berkas yang sama
 * dengan halaman /p/sop.html, jadi tidak ada dua versi SOP yang bisa berbeda.
 *
 * Kalau berkasnya belum dimuat (template belum diperbarui, atau jsDelivr
 * bermasalah), tabnya memberi tahu apa adanya dan menawarkan halaman
 * terpisahnya -- bukan panel kosong yang terbaca seperti fitur rusak.
 */
/* ============================================================
 * TAB ORDERAN BERJALAN (v157)
 * ============================================================
 * Menjawab keluhan tim saat uji coba: tiap tab meminta nomor PO, tapi tidak
 * ada tempat melihat order mana yang sedang berjalan.
 *
 * Datanya SUDAH ADA di memori (SP_DAFTAR_PO, dimuat sekali untuk kotak Pilih
 * PO). Tab ini cuma menampilkannya utuh -- tidak ada rute baru, tidak ada
 * fetch tambahan, dan tidak ada harga karena getDaftarPO memang tidak pernah
 * mengirimkannya ke halaman produksi.
 *
 * Klik baris = pilih PO DAN langsung lompat ke fase kerja orang itu. Itu
 * gunanya tab ini: bukan sekadar melihat, tapi jalan masuk ke pekerjaan.
 * ============================================================ */

/** Sisa hari ke deadline. null kalau tanggalnya tidak terbaca. */
function spSisaHari_(iso) {
  if (!iso) return null;
  const t = new Date(String(iso) + "T00:00:00");
  if (isNaN(t.getTime())) return null;
  const kini = new Date();
  return Math.round((t.getTime() - kini.setHours(0, 0, 0, 0)) / 86400000);
}

/**
 * v348 (PF-8): ketikan di kotak cari menulis ulang WILAYAH HASIL saja, bukan
 * seluruh panel.
 *
 * Sebelumnya fungsi ini memanggil spRenderOrderan_() -- 197 baris yang menulis
 * panel.innerHTML PENUH setiap huruf, termasuk kotak carinya sendiri. Kotak itu
 * ikut dibongkar & dibuat ulang, jadi fokusnya hilang tiap ketukan dan harus
 * dikembalikan dengan focus() + setSelectionRange. Penyelamat itu dijaga
 * `if (inp && q)` -- hanya berlaku kalau kotaknya TIDAK kosong -- sehingga
 * menghapus huruf TERAKHIR membuang fokus keluar dari kotak, dan huruf
 * berikutnya yang diketik operator tidak masuk ke mana pun.
 *
 * Dengan hanya menulis #sp-ord-hasil, kotak carinya TIDAK PERNAH DISENTUH:
 * fokus & posisi kursor tidak perlu dipulihkan sama sekali, dan cacat `&& q`
 * di atas hilang alih-alih ditambal. Ringkasan, judul dan bilah alat memang
 * tidak bergantung pada ketikan -- ringkasannya dihitung dari window.SP_DAFTAR_PO
 * UTUH (lihat komentarnya di spRenderOrderan_), bukan dari daftar tersaring.
 */
function spOrderanCari_() {
  const wadah = document.getElementById("sp-ord-hasil");
  // Panel belum pernah dirender (mis. dipanggil sebelum tab dibuka) -> render
  // penuh. Tanpa cabang ini ketikan pertama tidak menampilkan apa pun.
  if (!wadah) { spRenderOrderan_(); return; }
  wadah.innerHTML = spOrderanHasilHtml_(spOrderanBaris_());
}

/**
 * v158: filter status menggantikan sakelar "tampilkan Selesai".
 * "berjalan" | "tutup" (selesai dan batal) | "selesai" | "batal" | "semua"
 */
function spOrderanFilter_(nilai) {
  window.SP_ORD_STATUS = nilai || "berjalan";
  spRenderOrderan_();
}

/**
 * 17 Des 2026: dengan tiga tab baru (simpro-produksi.js) order berjalan sudah punya tab sendiri, jadi daftar ini bernama "Order selesai dan batal" dan
 * selama orang belum memilih saringan isinya yang dua itu. Tanpa berkas itu (bilah 13 fase cadangan) nama dan isinya tetap order berjalan.
 */
function spOrdTutup_() { return typeof pdGambarMenu_ === "function"; }
function spOrdStatus_() { return window.SP_ORD_STATUS || (spOrdTutup_() ? "tutup" : "berjalan"); }
/** Nama subtab s = [kode, nama] dari SP_FASE_PETA, untuk deret subtab, jejak, dan Semua menu. */
function spNamaSub_(s) { return s[0] === "orderan" && spOrdTutup_() ? SP_ORD_JUDUL.tutup : s[1]; }
const SP_ORD_JUDUL = { berjalan: "Orderan Berjalan", tutup: "Order selesai dan batal", selesai: "Order selesai", batal: "Order dibatalkan", semua: "Semua order" };

/** v158: "baru" (tanggal pesanan terbaru) | "deadline" (terdekat). */
function spOrderanUrut_(nilai) {
  window.SP_ORD_URUT = nilai || "baru";
  spRenderOrderan_();
}

/**
 * Klik baris: pilih PO, lalu buka DETAIL ORDER-nya.
 *
 * v161 memperbaiki dua hal sekaligus.
 *
 * (a) Perilakunya salah sasaran. Versi v157 melompat ke "fase kerja" orang
 *     ini, dengan anggapan yang mengklik sudah tahu ordernya apa dan tinggal
 *     mengerjakan. Nyatanya sebaliknya: orang mengklik justru untuk TAHU --
 *     ordernya apa, warnanya apa, standar kliennya bagaimana. Melempar dia
 *     ke form kosong menjawab pertanyaan yang tidak diajukan.
 *
 * (b) Pencariannya cacat untuk peran FULL/ADMIN. "Fase pertama yang boleh
 *     diisi" hanya bermakna kalau bagiannya sempit; bagi yang boleh mengisi
 *     semuanya, fase pertama selalu Pola & Marker -- dan itulah yang terjadi
 *     di layar. Bug ini tidak akan pernah terlihat oleh staf berbagian
 *     tunggal, jadi bisa bertahan lama tanpa ada yang melaporkannya.
 *
 * Detail Order tidak punya masalah itu: ia sama benarnya untuk semua peran.
 */
function spOrderanPilih_(idPO) {
  spPilihPO(idPO);
  spSwitchTab("detailorder");
}

/* [DIHAPUS v161] spLihatDetailOrder_ -- klik baris sendiri sekarang membuka
   Detail Order, jadi fungsi ini tidak punya pemanggil lagi. Dibuang, bukan
   ditinggalkan: fungsi tanpa pemanggil membuat pembaca berikutnya mencari-cari
   dari mana ia dipakai. */

/* ============================================================
   SUBTAB "ORDERAN MASUK" (v339) -- proofing pengajuan order klien
   ============================================================
   Pintu KEDUA ke komponen yang sama dengan section Order Masuk di halaman
   dashboard. Kodenya tidak di sini: ia tinggal di simpro-global.js sejak
   v339 (lihat nisan di simpro-dashboard.js). Yang ada di berkas ini cuma
   tiga hal -- cangkang panel, pemetaan id, dan gerbang tampilannya.

   GERBANG. Satu-satunya syarat: `bisaOrder` dari getPeranSaya, yaitu
   PERSIS gerbang server untuk keenam rutenya (AREA_PER_AKSI menaruh
   getOrderRequests, rewrite, verifikasi, reject, hapus di area "order" dan
   approve di "keuangan"+bagian admin; yang punya area "order" cuma peran
   full & admin). SENGAJA bukan `peran === "full" || peran === "admin"`:
   dua bentuk kunci untuk satu barang pasti melenceng suatu hari, dan kalau
   nanti ada peran baru ber-area order, subtab ini ikut sendiri.

   Menyembunyikan subtab BUKAN PENGAMAN -- siapa pun yang tahu nama rutenya
   tetap bisa memanggilnya, dan yang menolak tetap pastikanBoleh_ di server.
   Yang dicegah di sini cuma satu keadaan: staf lantai membuka tab bernama
   "Orderan Masuk" lalu mendapat pesan ditolak.

   MENYIMPANG dari v156 ("semua tab terlihat, yang dibatasi cuma mengisi"),
   dan itu disengaja. v156 bicara soal data PRODUKSI, di mana keterbukaan
   justru gunanya: orang yang pekerjaannya dicatat adalah pemeriksa terbaik
   atas catatan itu. Isi tab ini bukan data produksi -- di dalamnya kontak
   klien, harga per warna, dan keputusan komersial. Karena itu ia
   satu-satunya subtab halaman ini yang disaring per PERAN, bukan per BAGIAN.

   BELUM ADA, dan itu keputusan: lencana angka di tab fase "Orderan".
   Supaya menyala tanpa membuka subtabnya, halaman ini harus menembak
   getOrderRequests tiap kali dimuat untuk semua admin -- dan seberapa
   sering angkanya nol belum diukur. Penanda yang menyala hampir selalu
   bukan penanda. Kalau nanti ditambah, tempatnya spRenderFase_.
   ============================================================ */

/** Gerbang subtab. undefined (peran belum/tidak pernah datang) -> false. */
function spBisaOrderMasuk_() {
  return window.SP_BISA_ORDER === true;
}

/**
 * Cangkang panel, DIBUAT DARI SINI.
 *
 * Markup halaman produksi tinggal di template Blogger -- di luar repo, dan
 * menempelnya langkah manual yang gagal tanpa suara. Panel ini dibuat JS
 * supaya subtabnya cukup satu rilis berkas: pola yang sama dengan
 * spMuatSemuaMarker_ dan beberapa wadah lain di halaman ini.
 *
 * Ditaruh sebagai TETANGGA sp-panel-orderan, bukan di dalamnya: wildcard
 * [id^='sp-panel-'] di spSwitchTab-lah yang membuka-tutup panel, dan ia
 * menemukan panel yang lahir kapan pun selama id-nya berpola itu dan
 * induknya sama.
 */
function spPastikanPanelOrderMasuk_() {
  if (document.getElementById("sp-panel-ordermasuk")) return true;
  const tetangga = document.getElementById("sp-panel-orderan");
  if (!tetangga || !tetangga.parentNode) return false;
  const p = document.createElement("div");
  p.id = "sp-panel-ordermasuk";
  p.className = "hidden";
  p.innerHTML =
    '<div class="sp-card">' +
      '<div class="sp-om-kepala">' +
        '<h3 class="sp-judul">Orderan Masuk</h3>' +
        // Antrean berubah sepanjang hari dan halaman ini tidak dimuat ulang tiap
        // menit. Tanpa tombol ini, satu-satunya cara menyegarkan adalah F5 --
        // dan data yang dibaca sekali lalu didiamkan adalah snapshot, yang di
        // sistem ini sudah punya aturannya sendiri.
        '<button type="button" class="sp-btn-kecil" id="sp-om-segarkan" ' +
          'onclick="spMuatOrderMasuk_(true)">Segarkan</button>' +
      '</div>' +
      '<p class="sp-info">Pengajuan order dari klien yang belum jadi PO. ' +
        'Klik kartunya untuk proofing; yang disetujui otomatis terbit sebagai ' +
        'Purchase Order.</p>' +
      '<div id="sp-om-summary" class="om-stat-grid"></div>' +
      '<div id="sp-om-list"></div>' +
    '</div>';
  tetangga.parentNode.insertBefore(p, tetangga.nextSibling);
  return true;
}

/**
 * Muat/segarkan daftar Orderan Masuk.
 *
 * `paksa` mengikuti pola yang sudah dipakai di halaman ini (spMuatSemuaMarker_)
 * dan dulu di dashboard (jpMuatData, sudah dihapus): tanpa paksa, pemuatan kedua dan seterusnya
 * dilewati. Alasannya bukan hemat-hematan -- sejak v340 fungsi ini dipanggil
 * dari DUA tempat: sekali saat peran datang (supaya lencana tab fase punya
 * angka tanpa orang membuka subtabnya) dan sekali tiap subtabnya dibuka. Tanpa
 * penjaga ini, mendarat di subtab itu berarti dua permintaan untuk satu layar.
 */
function spMuatOrderMasuk_(paksa) {
  if (!spBisaOrderMasuk_()) return;
  if (!spPastikanPanelOrderMasuk_()) return;
  // Penjaga: lewati kalau sudah termuat ATAU sedang dalam perjalanan. Yang
  // menandai "sudah termuat" hanya render yang BERHASIL (lihat sesudahRender di
  // bawah) -- kalau pemuatan gagal, masuk lagi ke subtab ini mencobanya ulang,
  // bukan memperlihatkan pesan galat yang sama selamanya.
  if (!paksa && (window.SP_OM_JALAN || window.SP_OM_DIMUAT)) return;
  // simpro-global.js gagal dimuat -> komponennya tidak ada. Katakan apa
  // adanya; panel kosong tanpa sebab bikin orang mengira datanya habis.
  if (typeof omRender_ !== "function") {
    const el = document.getElementById("sp-om-list");
    if (el) el.innerHTML = '<p class="sp-info">Komponen Orderan Masuk gagal dimuat. ' +
      'Muat ulang halaman (Ctrl+F5); kalau tetap begini, laporkan.</p>';
    return;
  }
  window.SP_OM_JALAN = true;
  const btn = document.getElementById("sp-om-segarkan");
  if (btn) { btn.disabled = true; btn.textContent = "Memuat..."; }
  omRender_({
    api: SP_API_URL,
    token: SP_ID_TOKEN,
    idList: "sp-om-list",
    idSummary: "sp-om-summary",
    // v340: modal proofing dibuka DI TEMPAT. Opsi `bukaDi` yang menautkannya ke
    // dashboard sudah dibuang bersama alasannya -- 105 aturan komponen form
    // dikonsolidasikan ke simpro-global.css, dan celah 74-dari-77 kelas itu
    // sekarang nol (terukur).
    sesudahRender: function (daftar, berhasil) {
      window.SP_OM_JALAN = false;
      // Hanya render BERHASIL yang menandai "sudah termuat". Pada kegagalan,
      // OM_PERLU_AKSI sengaja DIBIARKAN apa adanya: lencana yang menunjukkan
      // angka terakhir yang diketahui lebih baik daripada lencana yang hilang,
      // karena hilang terbaca "tidak ada yang perlu dikerjakan".
      window.SP_OM_DIMUAT = berhasil ? Date.now() : 0;
      const b = document.getElementById("sp-om-segarkan");
      if (b) { b.disabled = false; b.textContent = "Segarkan"; }
      // Lencana tab fase dirender dari window.OM_PERLU_AKSI, jadi deret fase
      // harus digambar ULANG begitu angkanya datang. Dipanggil di tiap render,
      // termasuk sesudah approve/reject -- itu justru yang dibutuhkan: angka
      // yang tidak turun sesudah antreannya dikerjakan akan berhenti dipercaya.
      spRenderFase_();
      if (typeof pdKabarAjuan_ === "function") pdKabarAjuan_(berhasil);   // 16 Des 2026: baris Proofing dan Cek klien baru di tab Pekerjaan
    }
  });
}

function spRenderOrderan_() {
  const panel = document.getElementById("sp-panel-orderan");
  if (!panel) return;
  const aktif = window.SP_DAFTAR_PO || [];
  const selesai = window.SP_DAFTAR_PO_SELESAI || [];

  // Tiga keadaan, tiga kalimat berbeda -- bukan satu kalimat untuk semuanya.
  const st = window.SP_PO_STATUS || "memuat";
  if (st === "memuat") {
    // v166: <span/> DIGANTI <span></span>.
    //
    // Penulisan self-closing itu sah di XML (template Blogger memang menuntut
    // begitu), tapi HTML tidak mengenalnya untuk elemen non-void. Browser
    // membaca '<span class="x"/>' sebagai span yang TIDAK PERNAH DITUTUP,
    // jadi teks sesudahnya masuk ke dalam span -- dan ikut kena
    // animation: rotate(360deg). Hasilnya kalimat "Memuat daftar order..."
    // berputar seperti baling-baling kipas.
    //
    // Kebiasaan menulis XML terbawa ke string HTML adalah jebakan yang wajar
    // di proyek ini: template .xml dan innerHTML JS ditulis berselang-seling
    // sepanjang hari, dan keduanya TIDAK memakai aturan yang sama.
    panel.innerHTML = '<div class="sp-card">' +
      spMuatHtml_("Memuat daftar order...") + '</div>';
    return;
  }
  if (st === "galat") {
    panel.innerHTML = '<div class="sp-card"><p class="sp-pesan sp-galat">' +
      rjdEscapeHtml_(window.SP_PO_GALAT || "Gagal memuat daftar order.") + '</p>' +
      '<p class="sp-info"><a href="#" onclick="spMuatDaftarPO();return false;">Coba lagi</a> ' +
      '&#8212; tanpa perlu memuat ulang seluruh halaman.</p></div>';
    return;
  }
  if (!aktif.length && !selesai.length) {
    panel.innerHTML = '<div class="sp-card"><p class="sp-info">Belum ada order sama sekali ' +
      'di sistem.</p></div>';
    return;
  }

  const q = String((document.getElementById("sp-ord-cari") || {}).value || "")
    .trim().toLowerCase();
  const status = spOrdStatus_();
  const urut = window.SP_ORD_URUT || "baru";

  const baris = spOrderanBaris_();
  // Ringkasan SELALU dari kelompok berjalan, tidak ikut berubah saat filter
  // digeser ke Selesai/Batal: "berapa yang sedang dikerjakan" adalah angka
  // yang sama sepanjang hari, dan angka ringkasan yang berubah-ubah mengikuti
  // filter membuat orang mengira jumlah ordernya berubah.
  let totalPcs = 0, mendesak = 0, lewat = 0;
  aktif.forEach(function (p) {
    totalPcs += p.jumlah || 0;
    const s = spSisaHari_(p.deadlineIso);
    if (s === null) return;
    if (s < 0) lewat++; else if (s <= 7) mendesak++;
  });

  panel.innerHTML =
    '<div class="sp-card">' +
      '<h3 class="sp-judul">' + (SP_ORD_JUDUL[status] || SP_ORD_JUDUL.semua) + '</h3>' +
      '<p class="sp-info">' + (status === "berjalan" ? 'Semua order yang belum Selesai. Klik satu baris untuk langsung mengerjakannya \u2014 PO-nya terpilih dan ' +
        'halaman pindah ke tahap kerjamu.' : 'Klik satu baris untuk membuka rinciannya.') + '</p>' +

      (status === "tutup" ? "" : '<div class="sp-siap-ringkas">' +
        '<div class="sp-siap-kotak"><span>Order berjalan</span><b>' + aktif.length + '</b></div>' +
        '<div class="sp-siap-kotak"><span>Total pcs</span><b>' + totalPcs.toLocaleString("id-ID") + '</b></div>' +
        '<div class="sp-siap-kotak"><span>Deadline &#8804; 7 hari</span><b>' + mendesak +
          (lewat ? ' <small style="font-size:11px;color:#8F2C22">+' + lewat + ' lewat</small>' : '') +
          '</b></div>' +
      '</div>') +

      '<div class="sp-ord-alat">' +
        '<input id="sp-ord-cari" oninput="spOrderanCari_()" placeholder="Cari PO, No SO, klien, atau artikel..." ' +
          'type="text" value="' + rjdEscapeHtml_(q) + '"/>' +
        '<select onchange="spOrderanFilter_(this.value)" title="Status order">' +
          [["berjalan", "Berjalan"], ["tutup", "Selesai dan batal"], ["selesai", "Selesai"], ["batal", "Dibatalkan"], ["semua", "Semua"]]
            .map(function (o) {
              return '<option value="' + o[0] + '"' +
                (status === o[0] ? ' selected="selected"' : '') + '>' + o[1] + '</option>';
            }).join("") +
        '</select>' +
        '<select onchange="spOrderanUrut_(this.value)" title="Urutan">' +
          [["baru", "Terbaru dulu"], ["deadline", "Deadline terdekat"]].map(function (o) {
            return '<option value="' + o[0] + '"' +
              (urut === o[0] ? ' selected="selected"' : '') + '>' + o[1] + '</option>';
          }).join("") +
        '</select>' +
      '</div>' +

      // v348 (PF-8): wadah ber-id supaya mengetik di kotak cari hanya menulis
      // ulang BAGIAN INI. Wadahnya selalu ada, juga saat hasilnya kosong --
      // kalau pesan "tidak ada yang cocok" menggantikan wadahnya, ketikan
      // berikutnya tidak punya tempat menulis dan jalurnya jatuh ke render
      // penuh diam-diam.
      '<div id="sp-ord-hasil">' + spOrderanHasilHtml_(baris) + '</div>' +
    '</div>';
}

/**
 * v348 (PF-8): daftar order yang lolos saring + urut. Dipakai DUA jalur --
 * render penuh dan penulisan ulang wilayah hasil -- jadi aturan saringnya
 * tidak boleh punya dua salinan.
 */
function spOrderanBaris_() {
  const aktif = window.SP_DAFTAR_PO || [];
  const selesai = window.SP_DAFTAR_PO_SELESAI || [];
  const q = String((document.getElementById("sp-ord-cari") || {}).value || "")
    .trim().toLowerCase();
  const status = spOrdStatus_();
  const urut = window.SP_ORD_URUT || "baru";
  const batal = window.SP_DAFTAR_PO_BATAL || [];

  const tandai_ = function (arr, kunci) {
    return arr.map(function (p) {
      const o = Object.assign({}, p);
      o[kunci] = true;
      return o;
    });
  };
  let sumber;
  if (status === "selesai") sumber = tandai_(selesai, "spSelesai");
  else if (status === "batal") sumber = tandai_(batal, "spBatal");
  else if (status === "tutup") sumber = tandai_(selesai, "spSelesai").concat(tandai_(batal, "spBatal"));
  else if (status === "semua") {
    sumber = aktif.concat(tandai_(selesai, "spSelesai")).concat(tandai_(batal, "spBatal"));
  } else sumber = aktif;

  const baris = sumber.filter(function (p) {
    if (!q) return true;
    return [p.idPurchaseOrder, p.noSO, p.namaKlien, (p.artikel || []).join(" ")]
      .join(" ").toLowerCase().indexOf(q) !== -1;
  });

  // v158: default TERBARU DI ATAS. Yang dicari orang di lantai hampir selalu
  // order yang baru masuk -- itu yang belum hafal nomornya. Urutan deadline
  // tetap tersedia karena berguna untuk pertanyaan yang berbeda ("mana yang
  // harus dikejar duluan"), tapi bukan pertanyaan yang membawa orang ke sini.
  //
  // Tanpa tanggal selalu ke BAWAH di kedua mode -- bukan dianggap paling baru
  // atau paling mendesak hanya karena datanya kosong.
  baris.sort(function (a, b) {
    if (urut === "deadline") {
      const sa = spSisaHari_(a.deadlineIso), sb = spSisaHari_(b.deadlineIso);
      if (sa === null && sb === null) return 0;
      if (sa === null) return 1;
      if (sb === null) return -1;
      return sa - sb;
    }
    const ta = String(a.tanggalPesananIso || ""), tb = String(b.tanggalPesananIso || "");
    if (!ta && !tb) return 0;
    if (!ta) return 1;
    if (!tb) return -1;
    return tb.localeCompare(ta);   // terbaru dulu
  });

  return baris;
}

/**
 * v348 (PF-8): isi wilayah hasil -- tabel, atau kalimat "tidak ada yang cocok".
 */
/** v383: tombol Edit di Orderan Berjalan hanya untuk peran yang lolos gerbang server simpanEditPO (bagian admin,
 *  atau lintas bagian = full/admin) -- cerminan, bukan daftar peran kedua; server tetap menolak yang lain. */
function spBolehEditOrder_() {
  const p = window.SP_PERAN;
  return (p === "full" || p === "admin") && typeof dbBukaEditPO === "function";
}

/**
 * v427 (butuh gs >= @461; keputusan Femri 13 Nov 2026 "kerjakan A dan B"): lencana Saran Status di sel Tahap. Teks dan
 * jenisnya DITURUNKAN server -- sinkron tahap (tiap 4 jam) menulis kolom Saran Status, daftar-po.js membawa saranStatus +
 * saranJenis -- jadi layar tidak menebak dari angka atau dari awal kalimat. Lencana hanya memberi tahu; menutup PO tetap satu
 * klik orang di bilah Status PO (tombol Edit). Kalimat lengkapnya (kiriman, tanggal) di title; di layar sentuh ia terbaca di
 * pratinjau bilah Status PO. Order Selesai/Dibatalkan tidak pernah berlencana walau snapshot lokal masih membawa saran lama.
 * Medan tidak ada (gs lama) atau saran kosong -> string kosong, sel identik dengan sebelum v427.
 */
function spOrderanSaranHtml_(p) {
  if (!p || p.spSelesai || p.spBatal) return "";
  const j = p.saranJenis;
  if (j !== "siap" && j !== "putuskan") return "";
  return ' <span class="sp-ord-saran sp-ord-saran-' + j + '" title="' + rjdEscapeHtml_(p.saranStatus || "") + '">' +
    (j === "siap" ? "Siap ditutup" : "Perlu keputusan") + '</span>';
}

function spOrderanHasilHtml_(baris) {
  const bolehEdit = spBolehEditOrder_();   // v383
  return (baris.length
        // v159: sp-tabel-kartu -- di bawah 760px tabel berubah jadi kartu,
        // satu order satu kartu. Enam kolom di HP membuat tiap kolom
        // selebar dua-tiga huruf: "260819/Khoi ro Ummah" terpotong di
        // tengah kata, dan satu baris jadi setinggi layar.
        ? '<div class="sp-tabelwrap"><table class="sp-tabel sp-tabel-kartu"><thead><tr>' +
            '<th>PO / Klien</th><th>Artikel</th><th class="num">Qty</th>' +
            // <th></th>, bukan <th/> -- alasan sama dengan spinner di atas.
            // Di sini akibatnya kebetulan tidak terlihat karena </tr> tepat
            // sesudahnya memaksa browser menutupnya, tapi bergantung pada
            // penyelamatan tak sengaja bukan cara menulis markup.
            '<th>Masuk</th><th>Deadline</th><th>Tahap</th><th></th>' +
          '</tr></thead><tbody>' +
          baris.map(function (p) {
            const sisa = spSisaHari_(p.deadlineIso);
            let tandaDl = "";
            if (!p.spSelesai && !p.spBatal && sisa !== null) {
              if (sisa < 0) tandaDl = '<span class="sp-ord-lewat">' + Math.abs(sisa) + ' hari lewat</span>';
              else if (sisa <= 7) tandaDl = '<span class="sp-ord-dekat">' + sisa + ' hari lagi</span>';
            }
            // Artikel dipangkas: satu order seragam bisa punya 4-5 artikel,
            // dan menulis semuanya membuat satu baris setinggi layar tanpa
            // menambah keputusan apa pun. Sisanya tetap bisa dicari lewat
            // kotak pencarian -- yang menyaring daftar LENGKAP, bukan yang
            // tampil.
            const daftarArt = p.artikel || [];
            const art = daftarArt.slice(0, 2).map(rjdEscapeHtml_).join(", ") +
              (daftarArt.length > 2 ? ' <span class="sp-ord-lebih">+' +
                (daftarArt.length - 2) + ' lainnya</span>' : '');
            return '<tr class="sp-ord-baris' +
              (p.spSelesai || p.spBatal ? ' sp-ord-selesai' : '') + '" ' +
              'onclick="spOrderanPilih_(\'' + rjdAttrJs_(p.idPurchaseOrder) + '\')">' +
              '<td data-label="Order"><b>' + rjdEscapeHtml_(p.idPurchaseOrder) + '</b>' +
                (p.spSelesai ? ' <span class="sp-riw-kunci">Selesai</span>' : '') +
                (p.spBatal ? ' <span class="sp-tag-batal">DIBATALKAN</span>' : '') +
                '<div class="sp-gelar-size">' + rjdEscapeHtml_(p.namaKlien || "-") +
                (p.noSO ? ' \u00b7 ' + rjdEscapeHtml_(p.noSO) : '') + '</div>' +
                // v383: Edit order dari sini -- modal yang sama dengan halaman Order List. Ditaruh di sel
                // PO/Klien, BUKAN di sel panah: sel panah disembunyikan CSS di mode kartu (< 760 px), dan
                // tombol yang hilang di HP adalah tombol yang tidak ada. stopPropagation: baris ini sendiri
                // membuka Detail Order saat diklik. Order DIBATALKAN tidak diedit dari sini.
                (bolehEdit && !p.spBatal
                  ? '<div class="sp-ord-aksi"><button type="button" class="sp-ord-edit" onclick="event.stopPropagation(); dbBukaEditPO(' +
                      '\'' + rjdAttrJs_(p.idPurchaseOrder) + '\'' + ')" title="Edit order ini -- form yang sama dengan halaman Order List">Edit</button></div>'
                  : '') +
                '</td>' +
              // art sudah memuat markup (span "+N lainnya"), jadi bagian
              // teksnya di-escape saat dirakit -- bukan di sini.
              '<td data-label="Artikel">' + (daftarArt.length
                ? art : '<span class="sp-kosong">&#183;</span>') + '</td>' +
              '<td class="num" data-label="Qty">' + (p.jumlah || 0) + '</td>' +
              // Tanggal masuk ditampilkan karena jadi dasar urutan default --
              // urutan yang dasarnya tak terlihat bikin orang mengira acak.
              '<td data-label="Masuk">' + rjdEscapeHtml_(p.tanggalPesanan || "-") + '</td>' +
              '<td data-label="Deadline">' + rjdEscapeHtml_(p.deadline || "-") +
                (tandaDl ? ' ' + tandaDl : '') + '</td>' +
              '<td data-label="Tahap">' + (p.tahap
                ? rjdEscapeHtml_(p.tahap)
                : '<span class="sp-kosong">belum mulai</span>') + spOrderanSaranHtml_(p) + '</td>' +
              // v161: tombol "Detail" DIBUANG. Setelah klik baris sendiri
              // membuka detail, tombol itu cuma target kedua untuk aksi yang
              // sama -- dan tombol yang mengulang perilaku barisnya membuat
              // orang ragu apakah keduanya berbeda. Diganti tanda panah:
              // penunjuk arah, bukan tombol.
              '<td data-label="" class="sp-td-aksi sp-ord-panah">&#8250;</td>' +
            '</tr>';
          }).join("") +
          '</tbody></table></div>'
        : '<p class="sp-info">Tidak ada order yang cocok dengan pencarian.</p>');
}

/* ============================================================
 * DETAIL ORDER (v160)
 * ============================================================
 * Isi SPK produksi, dibaca di layar tanpa harus mencetak.
 *
 * Menjawab pertanyaan yang selama ini dijawab dengan mencetak lembar SPK lalu
 * mencarinya lagi di tumpukan: warna apa saja, size berapa, standar klien
 * apa, catatan apa yang menempel di item ini. Semua itu sudah diinput lewat
 * Form Order dan tidak pernah bisa dilihat lagi dari lantai.
 *
 * Memakai rute getSPKCetak yang SUDAH ADA: fungsinya menerima ID Order
 * Request MAUPUN ID Purchase Order (jatuh ke getSPKDariPurchaseOrder_ kalau
 * tidak ketemu sebagai Order Request). Nol rute baru.
 *
 * NOL DATA HARGA, dan itu bukan kebetulan: payload SPK memang dirancang
 * tanpa harga sejak awal ("bahan: []" di tiap warna) karena dokumennya
 * dipegang lantai produksi. Jadi tab ini aman dibuka semua bagian tanpa
 * filter apa pun.
 * ============================================================ */

function spMuatDetailOrder_() {
  const panel = document.getElementById("sp-panel-detailorder");
  if (!panel) return;
  const idPO = window.SP_PO_AKTIF;
  if (!idPO) {
    panel.innerHTML = '<div class="sp-card"><h3 class="sp-judul">Detail Order</h3>' +
      '<p class="sp-info">Pilih Purchase Order dulu &#8212; atau klik salah satu order ' +
      'di tab <b>Order</b>.</p></div>';
    return;
  }
  if (window.SP_DETAIL_PO === idPO && window.SP_DETAIL) { spRenderDetailOrder_(); return; }

  panel.innerHTML = '<div class="sp-card">' + spMuatHtml_("Memuat detail order...") + '</div>';
  const urutMuat = spMuatMulai_("spMuatDetailOrder_");   // v343 (PF-3)
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "getSPKCetak", id: idPO })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (spMuatBasi_("spMuatDetailOrder_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    if (!d || !d.success) {
      panel.innerHTML = '<div class="sp-card"><p class="sp-pesan sp-galat">' +
        rjdEscapeHtml_((d && d.error) || "Gagal memuat detail order.") + '</p></div>';
      return;
    }
    window.SP_DETAIL = d.data || d;
    window.SP_DETAIL_PO = idPO;
    spRenderDetailOrder_();
  })
  .catch(function (e) {
    if (spMuatBasi_("spMuatDetailOrder_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    panel.innerHTML = '<div class="sp-card"><p class="sp-pesan sp-galat">' +
      '' + spEsc_(spPesanGalat_(e, "Muat detail order")) + '</p></div>';
  });
}

/** Nama kain satu item di tab Detail Order (3 Des 2026). kainArtikel = daftar nama (jalur Order Request; jalur PO sejak gs @497).
 *  Cadangannya komposisiKain Master Artikel (objek {nama, ...}) yang sudah dikirim jalur PO sejak lama -- tanpa cadangan ini SEMUA PO
 *  tampil "Kain belum tercatat" walau kainnya terdaftar. */
function spDetailNamaKain_(it) {
  const sumber = (it.kainArtikel && it.kainArtikel.length) ? it.kainArtikel : (it.komposisiKain || []);
  return sumber.map(function (k) { return (k && typeof k === "object") ? String(k.nama || k.jenis || "") : String(k || ""); })
    .filter(function (x) { return x.trim() !== ""; });
}

/** Total pcs kepala Detail Order (3 Des 2026): totalQtyKeseluruhan (jalur Order Request; jalur PO sejak gs @497), cadangannya totalQty
 *  -- jalur PO dulu hanya mengirim totalQty, jadi kepala "Total" tampil 0 pcs untuk SEMUA PO. */
function spDetailTotal_(d) {
  if (d.totalQtyKeseluruhan !== undefined && d.totalQtyKeseluruhan !== null) return Number(d.totalQtyKeseluruhan) || 0;
  return Number(d.totalQty) || 0;
}

/** Tabel warna x size untuk satu item. */
function spDetailTabelItem_(it) {
  const kolom = it.sizeColumns || [];
  // 3 Des 2026 (size anak tahap 1): size LABEL ("5-6", "S/M") ikut di sizeColumns sejak gs @497 dan nilainya tinggal di
  // detailAllSizeParsed -- sel dibaca seperti halaman cetak (qtyDi di simpro-cetak.js), bukan dari sizeQty saja. "Size lain"
  // tinggal untuk label yang TIDAK punya kolom (gs lama mengirim kolom baku saja), jadi layar ini benar dengan gs lama
  // maupun baru dan satu label tidak pernah tampil dua kali (kolom kosong + "Size lain").
  const qtyDi = function (w, sz) {
    const sq = w.sizeQty || {};
    if (sq[sz] !== undefined && sq[sz] !== null) return Number(sq[sz]) || 0;
    const c = (w.detailAllSizeParsed || []).filter(function (x) { return (x.label || x.size || "") === sz; })[0];
    return c ? (Number(c.qty) || 0) : 0;
  };
  const lainDari = function (w) {
    return (w.detailAllSizeParsed || []).filter(function (x) { return kolom.indexOf(x.label || x.size || "") === -1; });
  };
  const adaNonStandar = (it.warnaList || []).some(function (w) { return lainDari(w).length > 0; });
  // v162: TETAP TABEL di layar sempit, tidak berubah jadi kartu.
  //
  // Kartu masuk akal untuk tabel berkolom banyak dan berteks panjang (daftar
  // order). Di sini kebalikannya: kolomnya sedikit dan isinya angka pendek,
  // jadi satu kartu per warna memakan empat baris untuk menyampaikan "Brown
  // S 28 M 29" -- sepuluh warna jadi empat puluh baris yang harus digulung,
  // padahal seluruhnya muat dalam satu tabel yang digeser sedikit.
  //
  // Membandingkan qty antar warna juga cuma mungkin kalau angkanya sekolom.
  return '<div class="sp-tabelwrap sp-det-tabelwrap"><table class="sp-tabel"><thead><tr>' +
      '<th>Warna</th>' +
      kolom.map(function (sz) { return '<th class="num">' + rjdEscapeHtml_(sz) + '</th>'; }).join("") +
      (adaNonStandar ? '<th>Size lain</th>' : '') +
      '<th class="num">Total</th>' +
    '</tr></thead><tbody>' +
    (it.warnaList || []).map(function (w) {
      const lain = lainDari(w).map(function (x) {
        return rjdEscapeHtml_(x.label || x.size || "") + " " + (x.qty || 0);
      }).join(", ");
      return '<tr>' +
        '<td data-label="Warna"><b>' + rjdEscapeHtml_(w.warna || "-") + '</b></td>' +
        kolom.map(function (sz) {
          const v = qtyDi(w, sz);
          return '<td class="num" data-label="' + rjdEscapeHtml_(sz) + '">' +
            (v ? v : '<span class="sp-kosong">&#183;</span>') + '</td>';
        }).join("") +
        (adaNonStandar ? '<td data-label="Size lain">' +
          (lain || '<span class="sp-kosong">&#183;</span>') + '</td>' : '') +
        '<td class="num" data-label="Total"><b>' + (w.totalQtyWarna || 0) + '</b></td>' +
      '</tr>';
    }).join("") +
    '</tbody></table></div>';
}

function spRenderDetailOrder_() {
  const d = window.SP_DETAIL;
  const panel = document.getElementById("sp-panel-detailorder");
  if (!d || !panel) return;

  const baris_ = function (label, isi) {
    if (!isi) return "";
    return '<div class="sp-det-baris"><span>' + label + '</span><b>' + isi + '</b></div>';
  };

  // Jadwal kirim bertahap: yang penting bagi lantai adalah TANGGAL dan QTY-nya,
  // bukan bahwa jadwalnya ada. Kalau cuma satu tahap, tidak ditampilkan --
  // target kirim di atas sudah menjawab.
  const jadwal = (d.jadwalKirim || []).length > 1
    ? '<div class="sp-det-blok"><h4>Jadwal kirim bertahap</h4>' +
      '<ul class="sp-det-list">' + d.jadwalKirim.map(function (j) {
        return '<li><b>' + rjdEscapeHtml_(j.tanggal || j.tanggalKirim || "-") + '</b> &#183; ' +
          (j.qty || j.jumlah || 0) + ' pcs' +
          (j.catatan ? ' <span>' + rjdEscapeHtml_(j.catatan) + '</span>' : '') + '</li>';
      }).join("") + '</ul></div>'
    : "";

  const items = (d.itemGroups || []).map(function (it, i) {
    const nama = [it.artikel, it.style].filter(String).join(" / ") || "(tanpa nama)";
    return '<div class="sp-det-item">' +
      '<div class="sp-det-item-kepala">' +
        '<h4>' + rjdEscapeHtml_(nama) + '</h4>' +
        '<span>' + (it.brand ? rjdEscapeHtml_(it.brand) + ' &#183; ' : '') +
          (it.totalQtyItem || 0) + ' pcs</span>' +
      '</div>' +
      // Catatan & gambar melekat pada ITEM, bukan order -- itu sebabnya
      // ditampilkan di sini, bukan digabung ke catatan umum di bawah.
      // v162: catatan ditampilkan APA ADANYA termasuk baris barunya (kelas
      // sp-det-pre -> white-space: pre-wrap). Isi catatan hampir selalu
      // spesifikasi bernomor ("1. Panjang depan 160cm  2. Panjang tali...")
      // yang di Form Order diketik satu baris per poin. Diratakan jadi satu
      // paragraf, poin-poinnya menyatu dan orang harus membacanya berulang
      // untuk memisahkan mana ukuran mana -- padahal ini justru bagian yang
      // paling tidak boleh salah baca.
      //
      // Tanda kutip DIBUANG: pada teks bernomor multi-baris ia tidak lagi
      // menandai kutipan, cuma menambah karakter di awal angka.
      (it.catatanOrder ? '<p class="sp-det-catatan sp-det-pre">' +
        rjdEscapeHtml_(it.catatanOrder) + '</p>' : '') +
      (spDetailNamaKain_(it).length
        ? '<p class="sp-det-kain"><b>Kain:</b> ' +
          spDetailNamaKain_(it).map(function (k) { return rjdEscapeHtml_(k); }).join(", ") + '</p>'
        : '<p class="sp-det-kain sp-det-kain-kosong">Kain belum tercatat untuk item ini.</p>') +
      spDetailTabelItem_(it) +
      ((it.gambarOrder || it.scOrder) ? '<div class="sp-det-thumb-grid">' +
        spThumbLampiran_(it.gambarOrder, "Gambar model") +
        spThumbLampiran_(it.scOrder, "Size chart") +
      '</div>' : '') +
    '</div>';
  }).join("");

  const lampiran = (d.urlFileLainnya || []).length
    ? '<div class="sp-det-blok"><h4>Lampiran</h4><div class="sp-det-thumb-grid">' +
      d.urlFileLainnya.map(function (u, i) {
        return spThumbLampiran_(u, "Berkas " + (i + 1));
      }).join("") + '</div></div>'
    : "";

  panel.innerHTML =
    '<div class="sp-card">' +
      '<h3 class="sp-judul">Detail Order</h3>' +
      (d.isDraft
        ? '<div class="sp-baca-banner"><b>Order ini belum disetujui.</b> ' +
          'Isinya masih bisa berubah &#8212; jangan dijadikan dasar memotong kain.</div>'
        : '') +

      '<div class="sp-det-kepala">' +
        baris_("Purchase Order", rjdEscapeHtml_(d.idPurchaseOrderHasil || window.SP_PO_AKTIF || "-")) +
        baris_("No SO", rjdEscapeHtml_(d.noSOHasil || "-")) +
        baris_("Klien", rjdEscapeHtml_(d.namaKlien || "-")) +
        baris_("Masuk", rjdEscapeHtml_(d.tanggalDiajukan || "-")) +
        baris_("Target kirim", rjdEscapeHtml_(d.targetTanggalKirim || "-")) +
        baris_("Total", spDetailTotal_(d) + " pcs") +
      '</div>' +

      // Standar klien & asal kain ditaruh DI ATAS rincian item: keduanya
      // mengubah cara seluruh order dikerjakan, jadi harus terbaca sebelum
      // orang tenggelam di angka size.
      // v162: standarKlien adalah OBJEK { url, catatan } dari profil-klien.gs,
      // bukan teks. Versi v160 merendernya langsung sehingga layar menampilkan
      // "[object Object]" -- kesalahan yang tidak akan pernah dilaporkan
      // sebagai bug oleh orang lantai; mereka cuma menganggap bagian itu rusak
      // lalu berhenti membacanya.
      //
      // Isinya standar TETAP klien (mis. "jahitan rantai, label di dalam"),
      // berlaku untuk semua ordernya -- itu sebabnya disimpan di profil klien,
      // bukan per order.
      (function () {
        const sk = d.standarKlien;
        if (!sk) return "";
        const catatan = (typeof sk === "string") ? sk : String(sk.catatan || "");
        const url = (typeof sk === "string") ? "" : String(sk.url || "");
        if (!catatan && !url) return "";
        return '<div class="sp-det-blok sp-det-standar"><h4>Standar klien</h4>' +
          (catatan ? '<p class="sp-det-pre">' + rjdEscapeHtml_(catatan) + '</p>' : '') +
          (url ? '<div class="sp-det-tautan"><a href="' + rjdEscapeHtml_(url) +
            '" target="_blank">Buka dokumen standar</a></div>' : '') +
          '</div>';
      })() +
      // 3 Des 2026: blok ini dulu muncul di SEMUA order -- kainDariKlien selalu DAFTAR (kosong pun), dan daftar kosong bernilai
      // benar di JS. Kini hanya kalau ada kainnya, dan kainnya disebut (nama, warna, jumlah, sudah/belum diterima, keterangan --
      // isinya sama dengan tabel kain klien di halaman cetak; `tanggal` di sana = tanggal TERIMA).
      ((Array.isArray(d.kainDariKlien) && d.kainDariKlien.length)
        ? '<div class="sp-det-blok sp-det-standar"><h4>Kain dari klien</h4>' +
          '<p>Kain disediakan klien. Kekurangan kain bukan tanggung jawab RJD &#8212; ' +
          'catat pemakaian apa adanya supaya ada dasar saat ditanyakan.</p>' +
          '<ul class="sp-det-list">' + d.kainDariKlien.map(function (k) {
            k = k || {};
            return '<li><b>' + rjdEscapeHtml_(k.nama || "-") + '</b>' +
              (k.warna ? ' &#183; ' + rjdEscapeHtml_(k.warna) : '') +
              (Number(k.jumlah) ? ' &#183; ' + (Number(k.jumlah) || 0) + ' ' + rjdEscapeHtml_(k.satuan || "yds") : '') +
              ' <span>' + (String(k.tanggal || "").trim() ? 'diterima ' + rjdEscapeHtml_(k.tanggal) : 'belum diterima') +
                (String(k.keterangan || "").trim() ? ' &#183; ' + rjdEscapeHtml_(String(k.keterangan).trim()) : '') + '</span>' +
            '</li>';
          }).join("") + '</ul></div>'
        : '') +

      jadwal +

      '<div class="sp-det-blok"><h4>Rincian item (' + (d.itemGroups || []).length + ')</h4>' +
        (items || '<p class="sp-info">Belum ada rincian item.</p>') +
      '</div>' +

      (d.catatanKlien ? '<div class="sp-det-blok"><h4>Catatan klien</h4>' +
        '<p class="sp-det-catatan sp-det-pre">' + rjdEscapeHtml_(d.catatanKlien) + '</p></div>' : '') +
      (d.catatanAdmin ? '<div class="sp-det-blok"><h4>Catatan admin</h4>' +
        '<p class="sp-det-catatan sp-det-pre">' + rjdEscapeHtml_(d.catatanAdmin) + '</p></div>' : '') +
      lampiran +

      '<div class="sp-det-tautan sp-det-cetak">' +
        // v194: bergaya tombol, seragam dengan daftar SPK di tab Loading.
        // Sebagai teks bergaris bawah di dasar halaman panjang, ia tidak
        // terbaca sebagai tindakan -- padahal inilah tindakan utama layar ini.
        spTombolDok_("sp-spk-btn utama sp-det-cetak-btn", "&#128438; Cetak SPK produksi",
          "/p/cetak.html?jenis=spk&id=" + encodeURIComponent(window.SP_PO_AKTIF || ""),
          "SPK produksi", "PO penuh \u2014 semua line") +
      '</div>' +
    '</div>';
}

function spMuatSOP_() {
  const panel = document.getElementById("sp-panel-sop");
  if (!panel) return;
  if (panel.dataset.spTerisi === "1") return;   // cukup sekali, isinya statis
  if (typeof sopIsiHtml_ !== "function") {
    panel.innerHTML = '<div class="sp-card"><p class="sp-info">Panduan belum bisa dimuat ' +
      'di sini. Buka <a href="/p/sop.html" target="_blank">halaman SOP</a> sebagai gantinya.</p></div>';
    return;
  }
  panel.innerHTML = '<div class="sp-card sop-embed">' + sopIsiHtml_({ tanpaNav: true }) + '</div>';
  panel.dataset.spTerisi = "1";
}

function spMuatSiapkan_() {
  const wadah = document.getElementById("sp-siapkan-daftar");
  if (wadah) wadah.innerHTML = spMuatHtml_("Memuat daftar...");
  const opsi = {};
  // PO aktif = penyaring, kecuali pemakai minta "tampilkan semua".
  if (!window.SP_SIAPKAN_SEMUA && window.SP_PO_AKTIF) {
    opsi.idPurchaseOrder = window.SP_PO_AKTIF;
  }
  const urutMuat = spMuatMulai_("spMuatSiapkan_");   // v343 (PF-3)
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "getPerluDisiapkan", opsi: opsi })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (spMuatBasi_("spMuatSiapkan_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    if (!d || !d.success) {
      wadah.innerHTML = '<p class="sp-pesan sp-galat">' +
        rjdEscapeHtml_((d && d.error) || "Gagal memuat daftar.") + '</p>';
      return;
    }
    window.SP_SIAPKAN = d.baris || [];
    window.SP_SIAPKAN_PILIH = {};
    spRenderSiapkan_();
  })
  .catch(function (e) {
    if (spMuatBasi_("spMuatSiapkan_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    wadah.innerHTML = '<p class="sp-pesan sp-galat">' + spEsc_(spPesanGalat_(e, "Muat siapkan")) + '</p>';
  });
}

function spSiapkanSemua_() {
  window.SP_SIAPKAN_SEMUA = true;
  spMuatSiapkan_();
}

/** Umur antrean dalam hari. Potongan yang lama menunggu biasanya menahan line. */
function spSiapkanUmur_(iso) {
  if (!iso) return null;
  const t = new Date(String(iso) + "T00:00:00");
  if (isNaN(t.getTime())) return null;
  const kini = new Date();
  return Math.floor((kini.setHours(0, 0, 0, 0) - t.getTime()) / 86400000);
}

function spSiapkanToggle_(id, el) {
  if (!window.SP_SIAPKAN_PILIH) window.SP_SIAPKAN_PILIH = {};
  if (el.checked) window.SP_SIAPKAN_PILIH[id] = true;
  else delete window.SP_SIAPKAN_PILIH[id];
  spSiapkanTombol_();
}

/** v200: centang/lepas seluruh baris satu serahan. */
function spSiapkanPilihBatch_(cb) {
  if (!window.SP_SIAPKAN_PILIH) window.SP_SIAPKAN_PILIH = {};
  String(cb.dataset.ids || "").split(",").filter(Boolean).forEach(function (id) {
    if (cb.checked) window.SP_SIAPKAN_PILIH[id] = true; else delete window.SP_SIAPKAN_PILIH[id];
    const kotak = document.getElementById("sp-siap-cek-" + id);
    if (kotak) kotak.checked = cb.checked;
  });
  spSiapkanTombol_();
}

function spSiapkanPilihLine_(idLine, el) {
  (window.SP_SIAPKAN || []).forEach(function (b) {
    if (b.idLine !== idLine) return;
    if (el.checked) window.SP_SIAPKAN_PILIH[b.idDistribusi] = true;
    else delete window.SP_SIAPKAN_PILIH[b.idDistribusi];
    const kotak = document.getElementById("sp-siap-cek-" + b.idDistribusi);
    if (kotak) kotak.checked = !!el.checked;
  });
  spSiapkanTombol_();
}

function spSiapkanTombol_() {
  const n = Object.keys(window.SP_SIAPKAN_PILIH || {}).length;
  const btn = document.getElementById("sp-siapkan-btn");
  const info = document.getElementById("sp-siapkan-info");
  if (btn) btn.disabled = n === 0;
  // v148: bilah aksi melayang naik dari bawah begitu ada baris dicentang.
  // Gerakannya bagian dari umpan balik, bukan hiasan -- lihat catatan
  // panjang di .sp-siap-aksi (simpro-spk.css) sebelum mengubah pola ini.
  //
  // Tombol tetap di-disable saat nol pilihan sebagai jaring kedua: kelas CSS
  // bisa gagal dimuat (jsDelivr bermasalah), status disabled tidak.
  const bilah = document.querySelector(".sp-siap-aksi");
  if (bilah) bilah.classList.toggle("tampil", n > 0);
  if (info) {
    let pcs = 0;
    (window.SP_SIAPKAN || []).forEach(function (b) {
      if (window.SP_SIAPKAN_PILIH[b.idDistribusi]) pcs += b.totalQty || 0;
    });
    info.textContent = n ? (n + " baris dipilih \u00b7 " + pcs + " pcs") : "Belum ada yang dipilih";
  }
}

function spRenderSiapkan_() {
  const daftar = window.SP_SIAPKAN || [];
  const wadah = document.getElementById("sp-siapkan-daftar");
  const ringkas = document.getElementById("sp-siapkan-ringkas");
  if (!wadah) return;

  const menyaring = !window.SP_SIAPKAN_SEMUA && window.SP_PO_AKTIF;
  const chip = menyaring
    ? '<p class="sp-info">Disaring ke <b>' + rjdEscapeHtml_(window.SP_PO_AKTIF) + '</b>. ' +
      '<a href="#" onclick="spSiapkanSemua_();return false;">Tampilkan semua order</a></p>'
    : "";

  if (!daftar.length) {
    if (ringkas) ringkas.innerHTML = "";
    wadah.innerHTML = chip + '<p class="sp-info">Tidak ada potongan yang menunggu disiapkan. ' +
      'Semua pembagian sudah ditandai atau sudah diterima line.</p>';
    spSiapkanTombol_();
    return;
  }

  let totalPcs = 0;
  const perLine = {};
  daftar.forEach(function (b) {
    totalPcs += b.totalQty || 0;
    if (!perLine[b.idLine]) perLine[b.idLine] = { nama: b.namaLine, lokasi: b.lokasi, baris: [], pcs: 0 };
    perLine[b.idLine].baris.push(b);
    perLine[b.idLine].pcs += b.totalQty || 0;
  });

  if (ringkas) {
    ringkas.innerHTML =
      '<div class="sp-siap-kotak"><span>Baris menunggu</span><b>' + daftar.length + '</b></div>' +
      '<div class="sp-siap-kotak"><span>Total pcs</span><b>' + totalPcs + '</b></div>' +
      '<div class="sp-siap-kotak"><span>Line tujuan</span><b>' + Object.keys(perLine).length + '</b></div>';
  }

  // Dikelompokkan per LINE: tim loading menyiapkan per tujuan, satu tumpuk
  // sekali angkut -- bukan per PO.
  //
  // v200: di dalam line, per SERAHAN (satu kali Simpan Pembagian = prefix
  // ID Distribusi = satu SPK). Sebelumnya semua baris satu line dijejer
  // rata: "Kloter 3" tanggal 13 Agustus bercampur dengan serahan 27 Agustus,
  // dan yang menyiapkan harus membaca tanggal tiap baris untuk tahu mana
  // yang satu tumpuk. Sekarang satu serahan = satu blok, dengan centang
  // "siapkan seluruh serahan ini" dan tombol SPK-nya -- kertas yang ikut ke
  // tumpukan itu. Urutan: serahan paling lama menunggu di atas.
  wadah.innerHTML = chip + Object.keys(perLine).map(function (idLine) {
    const g = perLine[idLine];
    const batch = {}, urutBatch = [];
    g.baris.forEach(function (b) {
      const idB = String(b.idDistribusi || "").split("-")[0];
      if (!batch[idB]) {
        batch[idB] = { idBatch: idB, iso: b.tanggalSerah || "", po: b.idPurchaseOrder || "", baris: [], pcs: 0 };
        urutBatch.push(batch[idB]);
      }
      batch[idB].baris.push(b);
      batch[idB].pcs += b.totalQty || 0;
    });
    urutBatch.sort(function (a, b) { return (a.iso || "9999").localeCompare(b.iso || "9999") || a.idBatch.localeCompare(b.idBatch); });

    return '<div class="sp-siap-grup">' +
      '<div class="sp-siap-kepala">' +
        '<label class="sp-siap-ceksemua">' +
          '<input onchange="spSiapkanPilihLine_(\'' + rjdAttrJs_(idLine) + '\', this)" type="checkbox"/>' +
          '<span><b>' + rjdEscapeHtml_(g.nama) + '</b>' +
            (g.lokasi ? ' <small>' + rjdEscapeHtml_(g.lokasi) + '</small>' : '') + '</span>' +
        '</label>' +
        '<span class="sp-siap-pcs">' + g.pcs + ' pcs \u00b7 ' + urutBatch.length + ' serahan \u00b7 ' + g.baris.length + ' baris</span>' +
      '</div>' +
      urutBatch.map(function (bt, n) {
        const umurB = spSiapkanUmur_(bt.iso);
        const ids = bt.baris.map(function (b) { return b.idDistribusi; });
        const semuaDipilih = ids.every(function (id) { return (window.SP_SIAPKAN_PILIH || {})[id]; });
        // Semua baris satu serahan berasal dari satu PO (satu kali Simpan
        // Pembagian selalu dalam satu PO), jadi PO cukup di kepala serahan.
        const urlSpk = "/p/cetak.html?jenis=spk&id=" + encodeURIComponent(bt.po) +
          "&line=" + encodeURIComponent(idLine) + "&batch=" + encodeURIComponent(bt.idBatch);
        return '<div class="sp-siap-serahan">' +
          '<div class="sp-siap-serahan-head">' +
            '<label class="sp-siap-serahan-cek">' +
              '<input type="checkbox"' + (semuaDipilih ? ' checked' : '') +
                ' data-ids="' + rjdEscapeHtml_(ids.join(",")) + '" onchange="spSiapkanPilihBatch_(this)"/>' +
              '<span class="sp-siap-serahan-tgl">' + rjdEscapeHtml_(spTglIndo_(bt.iso)) + '</span>' +
              (umurB !== null && umurB >= 2 ? '<span class="sp-siap-lama">' + umurB + ' hari</span>' : '') +
              '<span class="sp-siap-serahan-po">' + rjdEscapeHtml_(bt.po) + '</span>' +
            '</label>' +
            '<span class="sp-siap-serahan-ringkas">' + bt.pcs + ' pcs \u00b7 ' + bt.baris.length + ' baris</span>' +
            spTombolDok_("sp-btn-kecil", "SPK", urlSpk, "SPK " + g.nama,
              "serahan " + spTglIndo_(bt.iso) + " \u00b7 " + bt.pcs + " pcs") +
          '</div>' +
          bt.baris.map(function (b) {
        // v478 (size anak tahap 3A): teks MENTAH, di-escape SEKALI di .sp-siap-detail -- alasan yang sama dengan riwayat
        // potongan keluar (sejak gs @499 serahan berlabel sampai ke papan ini).
        const per = Object.keys(b.sizeQty || {}).map(function (sz) {
          return sz + " " + b.sizeQty[sz];
        }).join("  ");
        // v200: umur & PO sudah di kepala serahan -- baris cukup warna + size.
        const dipilih = !!(window.SP_SIAPKAN_PILIH || {})[b.idDistribusi];
        return '<label class="sp-siap-baris">' +
          '<input id="sp-siap-cek-' + rjdEscapeHtml_(b.idDistribusi) + '" ' + (dipilih ? 'checked ' : '') +
            'onchange="spSiapkanToggle_(\'' + rjdAttrJs_(b.idDistribusi) + '\', this)" type="checkbox"/>' +
          '<span class="sp-siap-isi">' +
            '<span class="sp-siap-judul">' + rjdEscapeHtml_(b.warna || "-") +
              ' <small>' + rjdEscapeHtml_([b.artikel, b.style].filter(String).join(" / ")) + '</small></span>' +
            (per ? '<span class="sp-siap-detail">' + rjdEscapeHtml_(per) + '</span>' : '') +
            (b.catatan ? '<span class="sp-siap-catatan">\u201c' + rjdEscapeHtml_(b.catatan) + '\u201d</span>' : '') +
          '</span>' +
          '<b class="sp-siap-qty">' + (b.totalQty || 0) + '</b>' +
        '</label>';
          }).join("") +
        '</div>';
      }).join("") +
    '</div>';
  }).join("");

  spSiapkanTombol_();
}

function spTandaiSiapkan_() {
  const ids = Object.keys(window.SP_SIAPKAN_PILIH || {});
  if (!ids.length) return;
  let pcs = 0;
  (window.SP_SIAPKAN || []).forEach(function (b) {
    if (window.SP_SIAPKAN_PILIH[b.idDistribusi]) pcs += b.totalQty || 0;
  });
  if (!confirm("Tandai " + ids.length + " baris (" + pcs + " pcs) sebagai SUDAH DISIAPKAN?\n\n" +
      "Namamu dan waktunya tercatat. Ini catatan penyiapan \u2014 kepala line tetap " +
      "perlu konfirmasi terima seperti biasa.")) return;

  const btn = document.getElementById("sp-siapkan-btn");
  btn.disabled = true;
  btn.textContent = "Menyimpan...";
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({
      idToken: SP_ID_TOKEN, action: "tandaiDisiapkan",
      payload: { idDistribusi: ids }
    })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    btn.disabled = false;
    btn.textContent = "Tandai sudah disiapkan";
    if (!d || !d.success) { alert((d && d.error) || "Gagal menandai."); return; }
    let pesan = d.ditandai + " baris ditandai disiapkan.";
    if (d.dilewati && d.dilewati.length) pesan += "\n\nDilewati: " + d.dilewati.join(", ");
    alert(pesan);
    spMuatSiapkan_();
  })
  .catch(spGalatAlert_("Tandai sudah disiapkan", function () {
    btn.disabled = false;
    btn.textContent = "Tandai sudah disiapkan";
  }));
}

function spMuatKonfMode_(jenis) {
  window.SP_KONF_JENIS = jenis;
  const sakelar = document.querySelector(".sp-konf-tabs");
  if (sakelar) sakelar.classList.add("hidden");
  spMuatKonfirmasi();
}

function spKonfSemua_() {
  window.SP_KONF_SEMUA = true;
  spRenderKonfirmasi();
  spTampilSetoranTerkonfirmasi_();   // v296: blok terkonfirmasi ikut melepas saringan PO
}

function spSwitchKonf(jenis) {
  window.SP_KONF_JENIS = jenis;
  document.querySelectorAll(".sp-konf-tab").forEach(function (b) {
    b.classList.toggle("active", b.dataset.jenis === jenis);
  });
  spMuatKonfirmasi();
}

function spMuatKonfirmasi() {
  const wadah = document.getElementById("sp-konf-daftar");
  if (wadah) wadah.innerHTML = spMuatHtml_("Memuat daftar...");
  const idLine = (document.getElementById("sp-konf-line") || {}).value || "";
  const jenis = window.SP_KONF_JENIS || "potongan";

  const urutMuat = spMuatMulai_("spMuatKonfirmasi");   // v343 (PF-3)
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify(jenis === "setoran"
      ? { idToken: SP_ID_TOKEN, action: "getSetoranMenunggu", opsi: { idLine: idLine } }
      : { idToken: SP_ID_TOKEN, action: "getMenungguKonfirmasi", idLine: idLine })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (spMuatBasi_("spMuatKonfirmasi", urutMuat)) return;   // v343 (PF-3): jawaban basi
    if (!d || !d.success) {
      wadah.innerHTML = '<p class="sp-pesan sp-galat">' +
        rjdEscapeHtml_((d && d.error) || "Gagal memuat daftar konfirmasi.") + '</p>';
      return;
    }
    window.SP_KONF = d.daftar || [];
    spRenderKonfirmasi();
    spTampilSetoranTerkonfirmasi_();   // v296
  })
  .catch(function (e) {
    if (spMuatBasi_("spMuatKonfirmasi", urutMuat)) return;   // v343 (PF-3): jawaban basi
    wadah.innerHTML = '<p class="sp-pesan sp-galat">' + spEsc_(spPesanGalat_(e, "Muat konfirmasi")) + '</p>';
    spTampilSetoranTerkonfirmasi_();
  });
}

/* ============================================================
 * v296 (7 Sep 2026) -- SETORAN TERKONFIRMASI di Finishing > Konfirmasi Setoran
 * ============================================================
 * Dulu panel ini hanya menampilkan yang MENUNGGU: begitu dikonfirmasi, barisnya
 * lenyap dari layar orang finishing, dan jejaknya cuma ada di Sewing > Setoran
 * (blok Setoran Tercatat) atau tab Riwayat. Yang menerima tidak punya bukti apa
 * yang baru ia terima, dan tidak tahu mana yang belum di-QC.
 * Blok ini: daftar setoran jadi-baju berstatus Diterima / Ada Selisih (termasuk
 * baris koreksi -KOR) untuk PO aktif (atau 40 terakhir lintas PO), ditambah
 * ringkasan "belum di-QC Finishing" dari getTersediaQC. Rute yang dipakai sudah
 * ada semua (getRiwayatSetoran, getTersediaQC); tidak ada rute baru.
 * Diukur 7 Sep (diagnosaSetoranVsQC): 15 dari 36 warna terkonfirmasi belum/
 * baru sebagian di-QC, 242 pcs -- angka yang selama ini tidak terlihat di sini.
 */
function spTampilSetoranTerkonfirmasi_() {
  const daftar = document.getElementById("sp-konf-daftar");
  if (!daftar) return;
  let w = document.getElementById("sp-konf-terkonfirmasi");
  if (!w) {
    w = document.createElement("div");
    w.id = "sp-konf-terkonfirmasi"; w.className = "sp-konf-terkonfirmasi";
    daftar.insertAdjacentElement("afterend", w);
  }
  if ((window.SP_KONF_JENIS || "potongan") !== "setoran") { w.innerHTML = ""; return; }
  const po = (!window.SP_KONF_SEMUA && window.SP_PO_AKTIF) ? window.SP_PO_AKTIF : "";
  const judul = '<div class="sp-konf-terkonfirmasi-judul">Setoran terkonfirmasi' +
    (po ? ' untuk <b>' + rjdEscapeHtml_(po) + '</b>' : ' <small>(semua PO, 40 terakhir)</small>') + '</div>';
  w.innerHTML = judul + spMuatHtml_("Memuat setoran terkonfirmasi...");
  const urutMuat = spMuatMulai_("spTampilSetoranTerkonfirmasi_");   // v343 (PF-3)
  const minta = [
    fetch(SP_API_URL, { method: "POST", body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "getRiwayatSetoran", opsi: { idPurchaseOrder: po, batas: po ? 80 : 40 } }) })
      .then(function (r) { return r.json(); }, spTandaiJaringan_)
  ];
  if (po) {
    minta.push(fetch(SP_API_URL, { method: "POST", body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "getTersediaQC", idPurchaseOrder: po }) })
      .then(function (r) { return r.json(); }, spTandaiJaringan_).catch(function (e) { return null; }));
  } else {
    // v298 (gs >= @330): tanpa PO aktif / "semua PO" -> daftar belum di-QC LINTAS PO
    minta.push(fetch(SP_API_URL, { method: "POST", body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "getSetoranBelumQC" }) })
      .then(function (r) { return r.json(); }, spTandaiJaringan_).catch(function (e) { return null; }));
  }
  Promise.all(minta).then(function (hasil) {
    if (spMuatBasi_("spTampilSetoranTerkonfirmasi_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    const d = hasil[0];
    if (!d || !d.success) {
      w.innerHTML = judul + '<p class="sp-pesan sp-galat">' + rjdEscapeHtml_((d && d.error) || "Gagal memuat setoran terkonfirmasi.") + '</p>';
      return;
    }
    const baris = (d.daftar || []).filter(function (k) {
      return k.jenisSetoran !== "Dikembalikan" && (k.status === "Diterima" || k.status === "Ada Selisih");
    });
    let ringkas = "";
    const t = hasil[1];
    // v297 (gs >= @329): status QC per setoran dari getTersediaQC.perSetoran
    const perSetoran = {};
    if (po && t && t.success) (t.baris || []).forEach(function (b) { (b.perSetoran || []).forEach(function (x) { perSetoran[x.idSetoran] = x; }); });
    const statusQC_ = function (k) {
      const x = perSetoran[String(k.idSetoran || "").replace(/-KOR\d*$/, "")];   // v302: -KOR2/-KOR3 pemulihan PD-1 ikut induk
      if (!x) return "";
      if (x.tersedia <= 0) return '<span class="sp-konf-qc selesai">QC selesai ' + x.sudahDiperiksa + '/' + x.setor + '</span>';
      if (x.sudahDiperiksa > 0) return '<span class="sp-konf-qc sebagian">QC ' + x.sudahDiperiksa + '/' + x.setor + ' &#183; sisa ' + x.tersedia + '</span>';
      return '<span class="sp-konf-qc belum">belum di-QC</span>';
    };
    if (po && t && t.success) {
      const belum = (t.baris || []).filter(function (b) { return b.tersedia > 0; });
      const pcs = belum.reduce(function (a, b) { return a + b.tersedia; }, 0);
      ringkas = belum.length
        ? '<p class="sp-info sp-konf-belumqc">Belum di-QC Finishing: <b>' + pcs + ' pcs</b> di ' + belum.length + ' warna (' +
          belum.map(function (b) { return rjdEscapeHtml_(b.warna || "-") + ' ' + b.tersedia; }).join(", ") + ') &#183; lanjut ke <b>QC Finishing</b>.</p>'
        : (baris.length ? '<p class="sp-info sp-konf-belumqc">Semua setoran terkonfirmasi PO ini sudah di-QC.</p>' : "");
    } else if (po && t && t.error) {
      ringkas = '<p class="sp-info sp-konf-belumqc">Angka belum di-QC tidak terbaca: ' + rjdEscapeHtml_(t.error) + '</p>';
    } else if (!po) {
      ringkas = spBlokBelumQCLintasPO_(t);   // v298
    }
    if (!baris.length) {
      w.innerHTML = judul + ringkas + '<p class="sp-info">Belum ada setoran terkonfirmasi' + (po ? ' untuk PO ini' : '') + '.</p>';
      return;
    }
    w.innerHTML = judul + ringkas + baris.map(function (k) {
      return '<div class="sp-riw-kartu sp-konf-kartu-terkonfirmasi">' +
        '<div class="sp-riw-head"><div>' +
          '<div class="sp-riw-id">' + rjdEscapeHtml_(k.idSetoran) + '</div>' +
          '<div class="sp-riw-sub">' + rjdEscapeHtml_(k.idPurchaseOrder) + ' &#183; ' + rjdEscapeHtml_(k.tanggal || "-") +
            (k.disetorkanOleh ? ' &#183; ' + rjdEscapeHtml_(k.disetorkanOleh) : '') +
            (k.diterimaOleh ? ' &#8594; ' + rjdEscapeHtml_(k.diterimaOleh) : '') + '</div></div>' +
          '<div class="sp-riw-qty">' + k.total + '<span>pcs</span></div></div>' +
        '<div class="sp-riw-artikel">' + rjdEscapeHtml_(k.artikel) + ' &#183; <b>' + rjdEscapeHtml_(k.warna || "-") + '</b> &#8592; ' + rjdEscapeHtml_(k.namaLine || "-") + '</div>' +
        '<div class="sp-riw-sizes">' + Object.keys(k.sizeQty || {}).map(function (sz) {
          return '<span class="sp-konf-size">' + rjdEscapeHtml_(sz) + ' <b>' + k.sizeQty[sz] + '</b></span>'; }).join("") + '</div>' +
        '<div class="sp-riw-status-row"><span class="sp-riw-status' + (k.status === "Ada Selisih" ? ' selisih' : '') + '">' + rjdEscapeHtml_(k.status) + '</span>' + statusQC_(k) + '</div>' +
        (k.catatan ? '<div class="sp-riw-catatan">' + rjdEscapeHtml_(k.catatan) + '</div>' : '') +
      '</div>';
    }).join("");
  }).catch(function (e) {
    if (spMuatBasi_("spTampilSetoranTerkonfirmasi_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    w.innerHTML = judul + '<p class="sp-pesan sp-galat">' + spEsc_(spPesanGalat_(e, "Muat setoran terkonfirmasi")) + '</p>';
  });
}

/* ============================================================
 * v298 (7 Sep 2026) -- BELUM DI-QC FINISHING, LINTAS PO (butuh gs >= @330)
 * ============================================================
 * Sesi ketiga opsi 1. Semua tampilan Finishing berangkat dari PO aktif, jadi setoran
 * yang terkonfirmasi lalu tidak pernah di-QC (diukur 7 Sep: 15 warna, 242 pcs, 7 di
 * antaranya satu line yang sama) tidak muncul di layar mana pun. Blok ini tampil saat
 * tidak ada PO aktif atau "Tampilkan semua PO": satu baris per PO x warna, urut setoran
 * tertua, dengan tombol yang memilih PO-nya dan membuka form QC Finishing.
 */
function spBlokBelumQCLintasPO_(d) {
  if (!d) return '<p class="sp-info sp-konf-belumqc">Daftar belum di-QC lintas PO tidak terbaca (gagal menghubungi server).</p>';
  if (!d.success) return '<p class="sp-info sp-konf-belumqc">Daftar belum di-QC lintas PO tidak terbaca: ' + rjdEscapeHtml_(d.error || "?") + '</p>';
  const daftar = d.daftar || [];
  if (!daftar.length) return '<p class="sp-info sp-konf-belumqc">Semua setoran terkonfirmasi (semua PO) sudah di-QC Finishing.</p>';
  const tot = d.total || {};
  const namaLine_ = function (id) { return (typeof qcNamaLine_ === "function" && QC_MASTER) ? qcNamaLine_(id) : id; };
  return '<div class="sp-belumqc"><div class="sp-belumqc-judul">Belum di-QC Finishing &#8212; semua PO: <b>' + (tot.pcs || 0) + ' pcs</b> di ' + (tot.warna || daftar.length) + ' warna, ' + (tot.po || "?") + ' PO</div>' +
    daftar.map(function (b) {
      const setoran = (b.setoran || []).map(function (x) {
        return '<span class="sp-belumqc-setoran">' + rjdEscapeHtml_(x.idSetoran) + ' &#183; ' + rjdEscapeHtml_(namaLine_(x.idLine) || "-") + (x.tanggal ? ' &#183; ' + rjdEscapeHtml_(x.tanggal) : '') + ' &#183; sisa <b>' + x.tersedia + '</b></span>';
      }).join("");
      const catatan = (b.diperiksaTanpaSetoran > 0 ? '<span class="sp-belumqc-catatan">' + b.diperiksaTanpaSetoran + ' pcs diperiksa tanpa ID setoran (sesi lama)</span>' : '') +
        (b.menunggu > 0 ? '<span class="sp-belumqc-catatan">' + b.menunggu + ' pcs masih menunggu konfirmasi</span>' : '');
      return '<div class="sp-belumqc-baris" data-po="' + rjdEscapeHtml_(b.idPurchaseOrder) + '">' +
        '<div class="sp-belumqc-item"><b>' + rjdEscapeHtml_(b.idPurchaseOrder) + '</b> &#183; ' + rjdEscapeHtml_(b.artikel || "-") + ' &#183; <b>' + rjdEscapeHtml_(b.warna || "-") + '</b>' +
          '<div class="sp-belumqc-sub">' + setoran + catatan + '</div></div>' +
        '<div class="sp-belumqc-qty">' + b.tersedia + '<span>pcs</span></div>' +
        '<button class="sp-btn-kecil sp-belumqc-btn" type="button" onclick="spKeQCFinishing_(' + JSON.stringify(String(b.idPurchaseOrder)).replace(/"/g, "&quot;") + ')">QC &#8594;</button>' +
      '</div>';
    }).join("") + '</div>';
}
function spKeQCFinishing_(idPO) {
  spPilihPO(idPO);
  spSwitchTab("qc");
}

/** Isi dropdown filter line di tab konfirmasi (dari daftar line aktif). */
function spIsiFilterLineKonf_(daftarLine) {
  const sel = document.getElementById("sp-konf-line");
  if (!sel) return;
  const terpilih = sel.value;
  sel.innerHTML = '<option value="">Semua line</option>' +
    (daftarLine || []).map(function (l) {
      return '<option value="' + rjdEscapeHtml_(l.idLine) + '">' + rjdEscapeHtml_(l.namaLine) + '</option>';
    }).join("");
  if (terpilih) sel.value = terpilih;
}

function spRenderKonfirmasi() {
  const wadah = document.getElementById("sp-konf-daftar");
  if (!wadah) return;
  const semua = window.SP_KONF || [];

  // Penyaring PO opsional (v117): SP_PO_AKTIF menyaring, SP_KONF_SEMUA
  // (chip "tampilkan semua") melepasnya secara lokal tanpa menghapus PO
  // aktif -- tab lain tetap memegang PO-nya. Memilih PO baru di kartu
  // otomatis memasang saringan lagi (spPilihPO mereset penanda ini).
  const poFilter = (!window.SP_KONF_SEMUA && window.SP_PO_AKTIF) ? window.SP_PO_AKTIF : "";
  const daftar = poFilter
    ? semua.filter(function (k) { return String(k.idPurchaseOrder || "").trim() === poFilter; })
    : semua;

  let chip = "";
  if (poFilter) {
    chip = '<p class="sp-info">Menampilkan hanya <b>' + rjdEscapeHtml_(poFilter) + '</b> (' +
      daftar.length + ' dari ' + semua.length + ') &#183; ' +
      '<button class="sp-btn-kecil" onclick="spKonfSemua_()" type="button">Tampilkan semua PO</button></p>';
  }

  if (!daftar.length) {
    wadah.innerHTML = chip + '<p class="sp-info">Tidak ada serah-terima yang menunggu konfirmasi' +
      (poFilter ? ' untuk PO ini' : '') + '.</p>';
    return;
  }

  // v198: pilih-semua yang TAMPIL (menghormati saringan line & PO). Kalau
  // menyaring per line lalu "pilih semua", yang tercentang hanya line itu.
  const semuaTampilDipilih = daftar.every(function (k) {
    return (window.SP_KONF_PILIH || {})[k.idDistribusi || k.idSetoran];
  });
  chip += '<label class="sp-konf-ceksemua"><input type="checkbox"' + (semuaTampilDipilih ? ' checked' : '') +
    ' onchange="spKonfCentangSemua_(this.checked)"/>' +
    '<span>Pilih semua yang tampil <small>(' + daftar.length + ' bundel)</small></span></label>';

  // v199: DIKELOMPOKKAN per line + tanggal serah = satu "serahan". Itu unit
  // fisiknya di lantai: tumpukan bundel yang diantar sekali jalan. Sebelumnya
  // tujuh kartu sejajar dengan nama line & tanggal diulang di tiap kartu --
  // mata harus membaca tanggal di tiap kartu untuk tahu ini kiriman kapan.
  // Sekarang tanggal & line hanya di kepala grup, kartunya cukup PO + warna.
  // Kepala grup punya centangnya sendiri: "seluruh serahan ini cocok".
  // v348 (PF-8): peta indeks disegarkan tiap render -- SP_KONF bisa sudah
  // diganti jawaban baru, dan peta lama akan menunjuk objek yang tidak ada lagi.
  spKonfIndeksBangun_();

  const grup = {}, urutGrup = [];
  daftar.forEach(function (k) {
    const iso = k.tanggalSerahIso || k.tanggal || "";
    const kunci = (k.idLine || k.namaLine || "-") + "|" + iso;
    if (!grup[kunci]) {
      grup[kunci] = { kunci: kunci, namaLine: k.namaLine || k.idLine || "-", iso: iso, item: [], pcs: 0 };
      urutGrup.push(grup[kunci]);
    }
    grup[kunci].item.push(k);
    grup[kunci].pcs += Number(k.totalQty !== undefined ? k.totalQty : k.total) || 0;
  });
  // Paling lama menunggu di atas -- itu yang paling berisiko terlupakan.
  urutGrup.sort(function (a, b) {
    return (a.iso || "9999").localeCompare(b.iso || "9999") || a.namaLine.localeCompare(b.namaLine);
  });

  wadah.innerHTML = chip + urutGrup.map(function (g) {
    const semuaDipilih = g.item.every(function (k) {
      return (window.SP_KONF_PILIH || {})[k.idDistribusi || k.idSetoran];
    });
    const idsGrup = g.item.map(function (k) { return k.idDistribusi || k.idSetoran || ""; });
    // v201: <div>, bukan <section> -- simpro-global.css punya aturan tema
    // `section{padding:88px 0}` untuk seksi halaman depan, dan grup ini ikut
    // kena: jarak 88px di atas & bawah tiap serahan. Tidak ada error, cuma
    // ruang kosong yang tak bisa dijelaskan.
    return '<div class="sp-konf-grup">' +
      '<label class="sp-konf-grup-head">' +
        '<input type="checkbox"' + (semuaDipilih ? ' checked' : '') +
          ' data-ids="' + rjdEscapeHtml_(idsGrup.join(",")) + '" onchange="spKonfCentangGrup_(this)"/>' +
        '<span class="sp-konf-grup-line">' + rjdEscapeHtml_(g.namaLine) + '</span>' +
        '<span class="sp-konf-grup-tgl">' + rjdEscapeHtml_(spTglIndo_(g.iso)) + '</span>' +
        '<span class="sp-konf-grup-ringkas">' + g.item.length + ' bundel &#183; ' + g.pcs + ' pcs</span>' +
      '</label>' +
      g.item.map(spKonfKartuHtml_).join("") +
    '</div>';
  }).join("");
  spKonfTombolMassal_();
}

/** v199: "2026-08-09" -> "9 Agustus 2026". Non-ISO dikembalikan apa adanya. */
function spTglIndo_(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso || "-";
  const bln = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
  return Number(m[3]) + " " + bln[Number(m[2]) - 1] + " " + m[1];
}

/** v199: centang/lepas seluruh bundel dalam satu serahan. */
function spKonfCentangGrup_(cb) {
  if (!window.SP_KONF_PILIH) window.SP_KONF_PILIH = {};
  const ids = String(cb.dataset.ids || "").split(",").filter(Boolean);
  ids.forEach(function (id) {
    if (cb.checked) window.SP_KONF_PILIH[id] = true; else delete window.SP_KONF_PILIH[id];
    const kotak = document.querySelector('#sp-konf-daftar .sp-konf-cek input[data-id="' + id.replace(/"/g, '\\"') + '"]');
    if (kotak) {
      kotak.checked = cb.checked;
      const kartu = kotak.closest(".sp-konf-kartu");
      if (kartu) kartu.classList.toggle("dipilih", cb.checked);
    }
  });
  spKonfTombolMassal_();
}

/**
 * v348 (PF-8): peta objek kartu -> indeksnya di window.SP_KONF, dibangun SEKALI
 * per render.
 *
 * Sebelumnya tiap kartu memanggil semua.indexOf(k) -- sapuan linier atas
 * SP_KONF untuk SETIAP kartu, jadi O(n^2). Aman di puluhan kartu, masalah kalau
 * kotak masuk lintas-PO mencapai ratusan.
 *
 * JANGAN diganti parameter kedua. Kartunya dirender lewat
 * g.item.map(spKonfKartuHtml_), dan g.item adalah daftar per-GRUP yang sudah
 * dikelompokkan -- indeks di dalamnya BUKAN indeks di SP_KONF. Array.prototype.map
 * memanggil callback-nya dengan (elemen, indeks, larik), jadi
 * `function spKonfKartuHtml_(k, i)` akan menerima indeks grup-LOKAL tanpa satu
 * pun galat, dan tombol Terima/Selisih membaca window.SP_KONF[i] -> KARTU YANG
 * SALAH DITERIMA. Grup pertama kebetulan cocok, jadi cacatnya tidak terlihat
 * di layar pertama.
 *
 * `let` tingkat atas, BUKAN window.* -- lihat PF-1b.
 */
let SP_KONF_INDEKS = null;

function spKonfIndeksBangun_() {
  const semua = window.SP_KONF || [];
  SP_KONF_INDEKS = new Map();
  // indexOf pada objek memakai identitas rujukan, jadi Map berperilaku identik
  // dan O(1). Kalau satu objek muncul dua kali, indexOf mengembalikan yang
  // PERTAMA -- Map di sini juga, karena set() berikutnya ditolak.
  for (let i = 0; i < semua.length; i++) {
    if (!SP_KONF_INDEKS.has(semua[i])) SP_KONF_INDEKS.set(semua[i], i);
  }
}

function spKonfKartuHtml_(k) {
    // indeks HARUS menunjuk ke SP_KONF asli -- tombol Terima/Selisih membaca
    // window.SP_KONF[i]; indeks daftar tersaring akan salah kartu.
    if (!SP_KONF_INDEKS) spKonfIndeksBangun_();
    const i = SP_KONF_INDEKS.has(k) ? SP_KONF_INDEKS.get(k) : -1;
    const sizes = Object.keys(k.sizeQty || {});
    const idK = k.idDistribusi || k.idSetoran || "";
    const dicentang = !!(window.SP_KONF_PILIH || {})[idK];
    return '<div class="sp-konf-kartu' + (dicentang ? ' dipilih' : '') + '" id="sp-konf-' + i + '">' +
      '<div class="sp-konf-head">' +
        // v198: centang = "bundel ini cocok, terima nanti sekaligus". Kotaknya
        // di kepala kartu, bukan mengganti tombol: per kartu tetap bisa
        // diterima satuan atau ditandai selisih seperti sebelumnya.
        '<label class="sp-konf-cek"><input type="checkbox" data-id="' + rjdEscapeHtml_(idK) + '"' +
          (dicentang ? ' checked' : '') + ' onchange="spKonfCentang_(this)"/></label>' +
        '<div class="sp-konf-teks">' +
          // v199: line & tanggal sudah di kepala grup -- di kartu cukup
          // warna (yang dicocokkan dengan bundel fisik) dan PO-nya.
          // Nama field berbeda antara dua sumber: distribusi memakai
          // totalQty/diserahkanOleh, setoran memakai total/disetorkanOleh.
          '<div class="sp-konf-line">' + rjdEscapeHtml_(k.warna || "-") + '</div>' +
          '<div class="sp-konf-sub">' + rjdEscapeHtml_(k.idPurchaseOrder) +
            ' &#183; ' + rjdEscapeHtml_([k.artikel, k.style].filter(Boolean).join(" / ")) +
            (k.diserahkanOleh || k.disetorkanOleh
              ? ' &#183; dari ' + rjdEscapeHtml_(k.diserahkanOleh || k.disetorkanOleh) : '') + '</div>' +
        '</div>' +
        '<div class="sp-konf-qty">' +
          (k.totalQty !== undefined ? k.totalQty : (k.total || 0)) +
          '<span>pcs</span></div>' +
      '</div>' +
      // Rincian size ditampilkan supaya kepala line bisa mencocokkan bundel
      // fisik dengan angkanya, bukan cuma total.
      '<div class="sp-konf-sizes">' +
        sizes.map(function (sz) {
          return '<span class="sp-konf-size">' + rjdEscapeHtml_(sz) + ' <b>' + k.sizeQty[sz] + '</b></span>';
        }).join("") +
      '</div>' +
      (k.asalPindah ? '<div class="sp-konf-catatan"><b>Pindahan dari ' + rjdEscapeHtml_(k.asalPindah) + '</b>' + (k.sudahDikerjakan ? ', sudah dijahit ' + rjdEscapeHtml_(k.sudahDikerjakan) : '') + '. Kalau jumlahnya kurang, yang kurang kembali tercatat di sana.</div>' : '') +
      (k.catatan ? '<div class="sp-konf-catatan">' + rjdEscapeHtml_(k.catatan) + '</div>' : '') +

      '<div class="sp-konf-aksi">' +
        '<button class="sp-konf-btn terima" data-i="' + i + '" onclick="spKonfirmasiCocok(this.dataset.i)" type="button">Terima sesuai</button>' +
        '<button class="sp-konf-btn selisih" data-i="' + i + '" onclick="spBukaSelisih(this.dataset.i)" type="button">Ada selisih</button>' +
      '</div>' +

      // Panel selisih: isi qty yang BENAR-BENAR diterima per size.
      '<div class="sp-konf-selisih hidden" id="sp-konf-selisih-' + i + '">' +
        '<p class="sp-konf-hint">Isi jumlah yang benar-benar diterima. Angka asli tidak diubah &#8212; selisihnya dicatat sebagai baris koreksi tersendiri.</p>' +
        '<div class="sp-konf-size-grid">' +
          sizes.map(function (sz) {
            return '<div class="sp-konf-size-sel"><label>' + rjdEscapeHtml_(sz) + '</label>' +
              '<input class="sp-konf-qty-input" type="number" min="0" data-kartu="' + i + '"' +
              ' data-size="' + rjdEscapeHtml_(sz) + '" value="' + k.sizeQty[sz] + '"/>' +
              '<div class="sp-konf-size-asal">dari ' + k.sizeQty[sz] + '</div></div>';
          }).join("") +
        '</div>' +
        '<div class="sp-field" style="margin-top:10px">' +
          '<label>Catatan (kenapa berbeda)</label>' +
          '<input id="sp-konf-catatan-' + i + '" placeholder="mis. 3 pcs kain cacat, dikembalikan ke cutting" type="text"/>' +
        '</div>' +
        '<div class="sp-konf-aksi">' +
          '<button class="sp-konf-btn batal" data-i="' + i + '" onclick="spTutupSelisih(this.dataset.i)" type="button">Batal</button>' +
          '<button class="sp-konf-btn selisih maju" data-i="' + i + '" onclick="spKonfirmasiSelisih(this.dataset.i)" type="button">Simpan selisih</button>' +
        '</div>' +
      '</div>' +
    '</div>';
}

/* ============================================================
 * v198 -- KONFIRMASI MASSAL "terima sesuai"
 * ============================================================
 * Di lantai, kepala line memegang 5-10 bundel yang sudah dihitung dan cocok
 * semua. Sebelumnya: klik Terima, tunggu 2-3 detik, daftar dimuat ulang,
 * cari kartu berikutnya, klik lagi. Untuk 10 bundel, setengah menit menatap
 * layar -- dan orang mulai malas mengonfirmasi, padahal konfirmasi adalah
 * satu-satunya bukti bahwa angka loading benar.
 *
 * Sekarang: centang yang cocok, tekan sekali. "Ada selisih" SENGAJA tetap
 * per kartu -- ia butuh angka per size dan alasan, dan justru tidak boleh
 * dikerjakan terburu-buru.
 *
 * Pilihan disimpan per ID (bukan indeks) supaya bertahan saat daftar
 * dirender ulang oleh saringan line/PO.
 */
function spKonfCentang_(cb) {
  if (!window.SP_KONF_PILIH) window.SP_KONF_PILIH = {};
  const id = cb.dataset.id;
  if (cb.checked) window.SP_KONF_PILIH[id] = true; else delete window.SP_KONF_PILIH[id];
  const kartu = cb.closest(".sp-konf-kartu");
  if (kartu) kartu.classList.toggle("dipilih", cb.checked);
  spKonfTombolMassal_();
}

function spKonfCentangSemua_(nyala) {
  if (!window.SP_KONF_PILIH) window.SP_KONF_PILIH = {};
  document.querySelectorAll("#sp-konf-daftar .sp-konf-cek input").forEach(function (cb) {
    cb.checked = nyala;
    const id = cb.dataset.id;
    if (nyala) window.SP_KONF_PILIH[id] = true; else delete window.SP_KONF_PILIH[id];
    const kartu = cb.closest(".sp-konf-kartu");
    if (kartu) kartu.classList.toggle("dipilih", nyala);
  });
  spKonfTombolMassal_();
}

function spKonfTombolMassal_() {
  const pilih = window.SP_KONF_PILIH || {};
  const semua = window.SP_KONF || [];
  let n = 0, pcs = 0;
  semua.forEach(function (k) {
    const id = k.idDistribusi || k.idSetoran;
    if (pilih[id]) { n++; pcs += Number(k.totalQty != null ? k.totalQty : k.total) || 0; }
  });
  const bilah = document.querySelector(".sp-konf-aksi-massal");
  const btn = document.getElementById("sp-konf-massal-btn");
  const info = document.getElementById("sp-konf-massal-info");
  if (bilah) bilah.classList.toggle("tampil", n > 0);
  if (btn) { btn.disabled = n === 0; btn.textContent = "Terima sesuai " + (n ? "(" + n + ")" : ""); }
  if (info) info.textContent = n ? (n + " bundel dicentang \u00b7 " + pcs + " pcs") : "Belum ada yang dicentang";
}

function spKonfirmasiMassal_() {
  const ids = Object.keys(window.SP_KONF_PILIH || {});
  if (!ids.length) return;
  const elNama = document.getElementById("sp-konf-nama");
  const nama = ((elNama || {}).value || "").trim();
  if (!nama) {
    alert("Isi dulu \"Nama yang menerima\" di atas.\n\nSatu nama dipakai untuk semua bundel yang dicentang.");
    if (elNama) elNama.focus();
    return;
  }
  if (!confirm("Terima " + ids.length + " bundel sesuai angka yang tercatat?\n\n" +
      "Pastikan semuanya SUDAH dihitung. Yang jumlahnya berbeda jangan dicentang -- pakai \"Ada selisih\" di kartunya.")) return;

  const setoran = (window.SP_KONF_JENIS || "potongan") === "setoran";
  const btn = document.getElementById("sp-konf-massal-btn");
  if (btn) { btn.disabled = true; btn.textContent = "Menyimpan " + ids.length + " bundel..."; }

  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({
      idToken: SP_ID_TOKEN,
      action: setoran ? "konfirmasiTerimaSetoranMassal" : "konfirmasiTerimaMassal",
      payload: { ids: ids, diterimaOleh: nama }
    })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (h) {
    if (!h || !h.success) {
      alert((h && h.error) || "Gagal menyimpan konfirmasi.");
      spKonfTombolMassal_();
      return;
    }
    // Yang berhasil dilepas dari pilihan; yang gagal TETAP tercentang supaya
    // kelihatan dan bisa dicoba lagi (atau ditangani satuan).
    (h.berhasil || []).forEach(function (id) { delete window.SP_KONF_PILIH[id]; });
    let pesan = h.diterima + " bundel diterima.";
    if (h.gagal && h.gagal.length) {
      pesan += "\n\n" + h.gagal.length + " GAGAL (masih tercentang):\n" +
        h.gagal.map(function (g) { return "\u2022 " + g.id + ": " + g.error; }).join("\n");
    }
    alert(pesan);
    spSesudahTulis_("konfirmasi");   // v312 (P7 PF-1): alokasi & tersedia QC ikut berubah
    spMuatKonfirmasi();
  })
  .catch(function (e) { alert(spPesanGalat_(e, "Konfirmasi massal")); spKonfTombolMassal_(); });
}

function spBukaSelisih(i) {
  const el = document.getElementById("sp-konf-selisih-" + i);
  if (el) el.classList.remove("hidden");
}
function spTutupSelisih(i) {
  const el = document.getElementById("sp-konf-selisih-" + i);
  if (el) el.classList.add("hidden");
}

function spKonfirmasiCocok(i) {
  const k = (window.SP_KONF || [])[i];
  if (!k) return;
  // idDistribusi dipakai sebagai nama umum; spKirimKonfirmasi_ yang
  // menerjemahkannya jadi idSetoran kalau jenisnya setoran.
  spKirimKonfirmasi_({ idDistribusi: k.idDistribusi || k.idSetoran, cocok: true });
}

function spKonfirmasiSelisih(i) {
  const k = (window.SP_KONF || [])[i];
  if (!k) return;

  const sizeQtyDiterima = {};
  let ada = false;
  document.querySelectorAll('.sp-konf-qty-input[data-kartu="' + i + '"]').forEach(function (inp) {
    const v = Number(inp.value) || 0;
    sizeQtyDiterima[inp.dataset.size] = v;
    if (v !== (k.sizeQty[inp.dataset.size] || 0)) ada = true;
  });
  if (!ada) {
    alert("Angkanya sama persis dengan yang dicatat.\n\nKalau memang cocok, pakai tombol \"Terima sesuai\".");
    return;
  }
  const catatan = (document.getElementById("sp-konf-catatan-" + i) || {}).value || "";
  if (!catatan.trim()) {
    alert("Isi dulu catatan kenapa jumlahnya berbeda.\n\nStatus \"ada selisih\" tanpa keterangan tidak menolong siapa pun saat ditelusuri nanti.");
    return;
  }
  // v302: nol semua harus ditegaskan -- server (gs >= @333) menolak diterima 0 total tanpa nolSemua.
  const totalDiterima = Object.keys(sizeQtyDiterima).reduce(function (a, sz) { return a + sizeQtyDiterima[sz]; }, 0);
  let nolSemua = false;
  if (totalDiterima === 0) {
    if (!confirm("Semua size diisi 0 -- artinya TIDAK ADA satu pun yang diterima dari setoran ini.\n\nBenar begitu? Kalau sebagian diterima, batalkan dan isi jumlahnya per size.")) return;
    nolSemua = true;
  }
  spKirimKonfirmasi_({
    idDistribusi: k.idDistribusi || k.idSetoran,
    cocok: false,
    sizeQtyDiterima: sizeQtyDiterima,
    nolSemua: nolSemua,
    catatan: catatan.trim()
  });
}

function spKirimKonfirmasi_(payload) {
  const elNama = document.getElementById("sp-konf-nama");
  payload.diterimaOleh = (elNama || {}).value || "";

  // Nama penerima adalah inti dari konfirmasi: tanpa itu, catatannya cuma
  // "barang diterima" tanpa ada yang bisa ditanya kalau nanti selisihnya
  // dipersoalkan. Diminta di sini, bukan dijadikan wajib di backend, supaya
  // pesannya muncul di layar tempat orangnya sedang bekerja.
  if (!payload.diterimaOleh.trim()) {
    alert("Isi dulu \"Nama yang menerima\" di atas.\n\n" +
      "Nama itu yang tercatat sebagai penerima untuk semua konfirmasi di halaman ini.");
    if (elNama) elNama.focus();
    return;
  }
  const setoran = (window.SP_KONF_JENIS || "potongan") === "setoran";

  // Bentuk payload berbeda antara dua rute: distribusi memakai
  // {idDistribusi, cocok}, setoran memakai {idSetoran, sesuai}. Diterjemahkan
  // di sini supaya sisa kode UI tidak perlu tahu bedanya.
  // v304 (PL-6): klik ganda "Terima sesuai" dulu mengirim dua permintaan (server menolak yang kedua
  // dengan "sudah berstatus", dan operator mengira ada yang salah). Semua tombol kartu dimatikan
  // sampai jawaban tiba.
  if (window.SP_KONF_SIBUK) return;
  window.SP_KONF_SIBUK = true;
  const tombolKonf = Array.from(document.querySelectorAll("#sp-konf-daftar .sp-konf-btn"));
  tombolKonf.forEach(function (b) { b.disabled = true; });
  const lepasSibuk_ = function () { window.SP_KONF_SIBUK = false; tombolKonf.forEach(function (b) { b.disabled = false; }); };
  const badan = setoran
    ? {
        idToken: SP_ID_TOKEN, action: "konfirmasiTerimaSetoran",
        payload: {
          idSetoran: payload.idDistribusi,
          sesuai: !!payload.cocok,
          // v302 (8 Sep 2026, AUDIT-PRODUKSI PD-1) -- BUG DIPERBAIKI: sejak commit pertama field ini
          // membaca payload.diterima yang tidak pernah ada (spKonfirmasiSelisih mengumpulkan
          // sizeQtyDiterima), jadi server menerima undefined dan mencatat SEMUA size diterima 0:
          // baris -KOR menarik seluruh setoran. Sejak gs @333 server menolak rincian kosong.
          diterima: payload.sizeQtyDiterima || {},
          nolSemua: payload.nolSemua === true,
          catatan: payload.catatan,
          diterimaOleh: payload.diterimaOleh
        }
      }
    : { idToken: SP_ID_TOKEN, action: "konfirmasiTerima", payload: payload };

  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify(badan)
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (h) {
    lepasSibuk_();
    if (!h || !h.success) {
      alert((h && h.error) || "Gagal menyimpan konfirmasi.");
      return;
    }
    // Konfirmasi mengubah alokasi (kalau ada koreksi), jadi cache tab Bagi ke
    // Line dikosongkan -- kalau tidak, sisa di sana memakai angka sebelum koreksi.
    spSesudahTulis_("konfirmasi");   // v312 (P7 PF-1)
    if (window.SP_KONF_PILIH) delete window.SP_KONF_PILIH[payload.idDistribusi];   // v198
    spMuatKonfirmasi();
  })
  .catch(function (e) { lepasSibuk_(); alert(spPesanGalat_(e, "Kirim konfirmasi")); });
}

/* ============================================================
 * TAB 4 -- RIWAYAT & KOREKSI
 * ============================================================
 * Menjawab dua kebutuhan yang selama ini tidak ada tempatnya:
 *
 *   1. "Apa saja yang sudah dicatat?" -- sebelumnya harus pilih PO dulu, jadi
 *      pertanyaan sehari-hari ("apa yang dibagi hari ini", "mana yang barusan
 *      saya input") tidak bisa dijawab tanpa tahu PO-nya lebih dulu.
 *   2. "Saya salah input, bagaimana membetulkannya?"
 *
 * SENGAJA TIDAK ADA TOMBOL EDIT. Kalau baris lama bisa ditimpa, jejak "siapa
 * mencatat apa kapan" hilang -- padahal itu dasar upah borongan nanti, dan
 * justru alasan seluruh struktur ini dibuat sebagai ledger.
 *
 * Gantinya BATALKAN: barisnya tetap ada tapi dilewati saat dijumlahkan, alasan
 * wajib diisi, lalu input ulang yang benar. Fakta "pernah ada kesalahan" tetap
 * tercatat -- itu yang dibutuhkan saat ditelusuri, bukan disembunyikan.
 * ============================================================ */

function spSwitchRiwayat(jenis) {
  if (typeof hbRiwJenis_ === "function" && hbRiwJenis_(jenis)) return;   // 21 Des 2026: saringan di daftar gabungan
  window.SP_RIW_JENIS = jenis;
  document.querySelectorAll(".sp-riw-tab").forEach(function (b) {
    b.classList.toggle("active", b.dataset.jenis === jenis);
  });
  spMuatRiwayat();
}

/**
 * v348 (PF-8): ketikan di kotak saring riwayat DITUNDA, bukan satu POST per huruf.
 *
 * Kotaknya (#sp-riw-cari) hidup di TEMPLATE Blogger dengan
 * oninput='spMuatRiwayat()' -- di luar repo ini, jadi atributnya tidak bisa
 * diubah lewat rilis biasa. Menunda spMuatRiwayat() itu sendiri juga salah:
 * fungsi yang sama dipanggil saat pergantian tab, dan pergantian tab harus
 * memuat SEKETIKA.
 *
 * Jadi yang ditunda cuma jalur KETIKAN: properti .oninput ditimpa dari JS
 * (menyetel propertinya MENGGANTIKAN handler inline dari atribut), sementara
 * spMuatRiwayat() sendiri tetap langsung. Sebelum ini, mengetik "260804"
 * berarti enam POST ke Apps Script, dan penjaga fetch v219 mengulang aksi baca
 * sampai 3x -- jadi sampai 18 permintaan untuk satu kata.
 *
 * Penanda data-tunda mencegah pemasangan ganda (pola spPasangPengamatOffset_,
 * v346). SP_RIW_TUNDA `let` tingkat atas, BUKAN window.* -- menulis window.X
 * untuk variabel seperti ini membuat kembaran yang diam (PF-1b).
 */
let SP_RIW_TUNDA = null;
const SP_RIW_TUNDA_MS = 300;

function spPasangCariRiwayat_() {
  const el = document.getElementById("sp-riw-cari");
  if (!el || el.dataset.tunda === "1") return;
  el.dataset.tunda = "1";
  el.oninput = function () {
    clearTimeout(SP_RIW_TUNDA);
    SP_RIW_TUNDA = setTimeout(spMuatRiwayat, SP_RIW_TUNDA_MS);
  };
}

function spMuatRiwayat() {
  if (typeof hbRiwUlang_ === "function" && hbRiwUlang_()) return;   // 21 Des 2026: ketiga jenis dalam satu daftar (simpro-halaman-baca.js)
  const jenis = window.SP_RIW_JENIS || SP_RIW_JENIS_AWAL;
  const wadah = document.getElementById("sp-riw-daftar");
  if (wadah) wadah.innerHTML = spMuatHtml_("Memuat riwayat...");

  const cari = (document.getElementById("sp-riw-cari") || {}).value || "";
  const urutMuat = spMuatMulai_("spMuatRiwayat");   // v343 (PF-3)
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({
      idToken: SP_ID_TOKEN,
      action: jenis === "cutting" ? "getRiwayatCutting"
        : (jenis === "setoran" ? "getRiwayatSetoran" : "getRiwayatDistribusi"),
      opsi: { idPurchaseOrder: cari.trim() }
    })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (spMuatBasi_("spMuatRiwayat", urutMuat)) return;   // v343 (PF-3): jawaban basi
    if (!d || !d.success) {
      wadah.innerHTML = '<p class="sp-pesan sp-galat">' +
        rjdEscapeHtml_((d && d.error) || "Gagal memuat riwayat.") + '</p>';
      return;
    }
    window.SP_RIW = d.daftar || [];
    spRenderRiwayat();
  })
  .catch(function (e) {
    if (spMuatBasi_("spMuatRiwayat", urutMuat)) return;   // v343 (PF-3): jawaban basi
    wadah.innerHTML = '<p class="sp-pesan sp-galat">' + spEsc_(spPesanGalat_(e, "Muat riwayat")) + '</p>';
  });
}

/* [DIGANTI v178] Blok "SETORAN TERCATAT" khusus dulu di sini
   (spMuatSetoranTercatat_, spRenderSetoranTercatat_, spBatalSetoranTercatat_).
   Digantikan mesin UMUM di bawah yang melayani tiga jenis sekaligus.

   Alasannya bukan kerapian: begitu Hasil Potong dan Bagi ke Line menyusul,
   tiga blok yang hampir sama akan berakhir seperti biasanya -- satu
   diperbaiki, dua lainnya tidak, lalu perilakunya berbeda tanpa ada yang
   menyadari. Jangan hidupkan lagi versi per-jenis. */
/* ============================================================
 * CATATAN TERCATAT DI TABNYA SENDIRI (v178)
 * ============================================================
 * v177 mengerjakan Setoran; v178 menuntaskan Hasil Potong dan Bagi ke Line.
 *
 * DITULIS UMUM, bukan tiga salinan. Versi Setoran di v177 ditulis khusus, dan
 * begitu tab kedua menyusul, tiga blok yang hampir sama akan berakhir seperti
 * biasanya: satu diperbaiki, dua lainnya tidak, lalu perilakunya berbeda tanpa
 * ada yang menyadari.
 *
 * Yang membedakan antar jenis cuma isi kolom tengahnya, dan itu ditaruh di
 * SP_TERCATAT_PROFIL. Rute API, aturan boleh-batal, teks konfirmasi, dan
 * penyegaran setelah batal SEMUANYA sama -- dan memang harus sama.
 *
 * Rute yang dipakai identik dengan tab Riwayat (getRiwayat* + batalkan*),
 * begitu juga spBolehBatalRiwayat_. Tab Riwayat tetap ada untuk pandangan
 * LINTAS PO; yang di sini per PO.
 * ============================================================ */

const SP_TERCATAT_PROFIL = {
  cutting: {
    wadah: "sp-cut-tercatat",
    judul: "Hasil Potong Tercatat",
    aksiMuat: "getRiwayatCutting",
    aksiBatal: "batalkanHasilCutting",
    kunciId: "idCutting",
    // v179: nama kolom qty & tanggal BERBEDA di tiap jenis, dan itu harus
    // ditulis di sini, bukan ditebak dengan rantai `a || b || c`.
    //
    // Versi v178 memakai `k.totalQty || k.total || 0` -- rantai itu tidak
    // pernah melempar error, cuma menghasilkan 0 dan "-" untuk cutting, dan
    // angka nol di daftar catatan terbaca seperti data yang memang nol.
    // Ditulis eksplisit supaya kalau kelak ada jenis baru yang namanya lain
    // lagi, kolomnya kosong dengan jelas -- bukan diam-diam nol.
    kunciQty: "totalPotong",
    kunciTanggal: "tanggalPotong",
    kosong: "Belum ada hasil potong untuk PO ini.",
    // Disegarkan sesudah batal: qty hasil potong adalah BATAS yang boleh
    // dibagi ke line, jadi form pembagian yang masih memakai angka lama akan
    // menerima input yang sebenarnya sudah tidak sah.
    segarkan: function () { if (typeof spMuatCutting === "function") spMuatCutting(); }
  },
  distribusi: {
    wadah: "sp-bagi-tercatat",
    judul: "Pembagian Tercatat",
    aksiMuat: "getRiwayatDistribusi",
    aksiBatal: "batalkanDistribusi",
    kunciId: "idDistribusi",
    kunciQty: "totalQty",
    kunciTanggal: "tanggalSerah",
    kosong: "Belum ada pembagian untuk PO ini.",
    segarkan: function () { if (typeof spMuatDistribusi === "function") spMuatDistribusi(); }
  },
  setoran: {
    wadah: "sp-setor-tercatat",
    judul: "Setoran Tercatat",
    aksiMuat: "getRiwayatSetoran",
    aksiBatal: "batalkanSetoran",
    kunciId: "idSetoran",
    kunciQty: "total",
    kunciTanggal: "tanggal",
    kosong: "Belum ada setoran untuk PO ini.",
    segarkan: function () { if (typeof spMuatSetoran === "function") spMuatSetoran(); }
  }
};

/**
 * Rincian size jadi teks pendek: "S 5  M 5".
 *
 * v179: DUA BENTUK yang harus dilayani, dan itu bukan pilihan gaya --
 * rutenya memang mengirim berbeda:
 *   setoran            -> k.sizeQty = { S: 5, M: 5 }     (objek)
 *   cutting/distribusi -> k.rincian = [{size,qty}, ...]  (array)
 *
 * Versi v178 cuma membaca sizeQty, jadi rincian cutting dan pembagian hilang
 * tanpa jejak. Ditangani di satu tempat supaya tiga pemanggilnya tidak perlu
 * tahu bedanya.
 */
/** Baris pemindahan antar line di daftar tercatat dan Riwayat (gs pindah-line.js): line lawannya. Yang boleh dibatalkan baris line penerimanya; pasangannya ikut batal. */
const SP_KUNCI_PINDAH = "batalkan dari baris line penerimanya";
function spPindah_(k) { return k.pindahKe ? ", dipindahkan ke " + rjdEscapeHtml_(k.pindahKe) : k.pindahDari ? ", pindahan dari " + rjdEscapeHtml_(k.pindahDari) : ""; }
function spTercatatSize_(k) {
  if (k && k.sizeQty && Object.keys(k.sizeQty).length) {
    const sq = k.sizeQty;
    return Object.keys(sq).filter(function (s) { return Number(sq[s]) > 0; })
      .map(function (s) { return spEsc_(s) + " " + sq[s]; }).join("  ");
  }
  if (k && Array.isArray(k.rincian)) {
    return k.rincian.filter(function (x) { return Number(x.qty) > 0; })
      .map(function (x) { return spEsc_(x.size) + " " + x.qty; }).join("  ");
  }
  return "";
}

function spMuatTercatat_(jenis) {
  const p = SP_TERCATAT_PROFIL[jenis];
  if (!p) return;
  const wadah = document.getElementById(p.wadah);
  if (!wadah) return;
  const idPO = window.SP_PO_AKTIF;
  if (!idPO) { wadah.innerHTML = ""; return; }

  wadah.innerHTML = '<div class="sp-card">' + spMuatHtml_("Memuat " +
    p.judul.toLowerCase() + "...") + '</div>';

  const urutMuat = spMuatMulai_("spMuatTercatat_");   // v343 (PF-3)
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({
      idToken: SP_ID_TOKEN, action: p.aksiMuat,
      opsi: { idPurchaseOrder: idPO }
    })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (spMuatBasi_("spMuatTercatat_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    if (!d || !d.success) {
      wadah.innerHTML = '<div class="sp-card"><p class="sp-pesan sp-galat">' +
        rjdEscapeHtml_((d && d.error) || "Gagal memuat " + p.judul.toLowerCase() + ".") +
        '</p></div>';
      return;
    }
    window.SP_TERCATAT = window.SP_TERCATAT || {};
    window.SP_TERCATAT[jenis] = d.daftar || d.data || [];
    spRenderTercatat_(jenis);
  })
  .catch(function (e) {
    if (spMuatBasi_("spMuatTercatat_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    wadah.innerHTML = '<div class="sp-card"><p class="sp-pesan sp-galat">' +
      '' + spEsc_(spPesanGalat_(e, "Muat tercatat")) + '</p></div>';
  });
}

function spRenderTercatat_(jenis) {
  const p = SP_TERCATAT_PROFIL[jenis];
  if (!p) return;
  const wadah = document.getElementById(p.wadah);
  if (!wadah) return;
  const daftar = ((window.SP_TERCATAT || {})[jenis]) || [];

  if (!daftar.length) {
    wadah.innerHTML = '<div class="sp-card"><h3 class="sp-judul">' + p.judul + '</h3>' +
      '<p class="sp-info">' + p.kosong + '</p></div>';
    return;
  }

  // @361 (P12): pengembalian BUKAN pembagian. Penghitung ini menyebut semuanya "tercatat",
  // sehingga 1 pembagian + 2 pengembalian terbaca "3 tercatat" -- persis kekeliruan yang sudah
  // diperbaiki di strip chip pada v314, tapi panel ini tertinggal.
  // Gerbangnya STATUS, bukan `pembalikDari`: kriterianya jadi sama dengan ledger, dan baris
  // "Dikembalikan" yang DITULIS TANGAN (tarikan PPIC) ikut terlabeli -- ia juga bukan pembagian.
  const kembaliBaris_ = function (k) { return jenis === "distribusi" && k.status === "Dikembalikan"; };
  const hidup = daftar.filter(function (k) { return k.status !== "Dibatalkan"; });
  const aktif = hidup.filter(function (k) { return !kembaliBaris_(k); }).length;
  const nPindah = hidup.filter(function (k) { return kembaliBaris_(k) && k.pindahKe; }).length, nKembali = hidup.length - aktif - nPindah;
  const batal = daftar.length - hidup.length;

  wadah.innerHTML = '<div class="sp-card">' +
    '<h3 class="sp-judul">' + p.judul + '</h3>' +
    '<p class="sp-info">' + aktif + ' tercatat' +
      (nKembali ? ' &#183; ' + nKembali + ' pengembalian' : '') +
      (nPindah ? ' &#183; ' + nPindah + ' dipindahkan' : '') +
      (batal ? ' &#183; ' + batal + ' dibatalkan' : '') +
      '. Salah input? Batalkan lalu catat ulang &#8212; barisnya tidak dihapus, ' +
      'supaya jelas pernah ada kesalahan.</p>' +
    '<div class="sp-tabelwrap"><table class="sp-tabel sp-tabel-kartu"><thead><tr>' +
      '<th>Catatan</th><th>Item</th><th class="num">Qty</th><th>Tanggal</th><th></th>' +
    '</tr></thead><tbody>' +
    daftar.map(function (k, i) {
      const dibatalkan = k.status === "Dibatalkan";
      // Serah-terima yang SUDAH dikonfirmasi kepala line tidak bisa dibatalkan:
      // begitu pihak kedua membenarkan, catatan itu bukan lagi input sepihak.
      // Aturan yang sama dipakai tab Riwayat -- disalin ke sini karena
      // spBolehBatalRiwayat_ tidak memeriksanya (ia soal BAGIAN, bukan status).
      const terkunci = jenis === "distribusi" &&
        (k.status === "Diterima" || k.status === "Ada Selisih");
      // @356 (PR-5): baris PEMBALIK adalah cermin otomatis dari pengembalian di SD Setoran Hasil,
      // bukan input serah-terima. Membatalkannya membuat alokasi line melompat balik ke BRUTO
      // sementara setoran pengembaliannya tetap hidup -- hitung-ganda @350 terbuka lagi.
      // Backend menolaknya sejak @356; menampilkan tombolnya tetap salah, karena orang menekan,
      // gagal, lalu berhenti percaya pada layarnya (alasan yang sama dengan `bolehBatal` di bawah).
      // `pembalikDari` dihitung SERVER (idSetoranDariPembalik_) supaya penandanya hanya punya satu
      // definisi; jangan menyalin regexnya ke sini.
      const pembalik = jenis === "distribusi" && !!k.pembalikDari;
      const diNota = jenis === "setoran" && !!(k.notaSubkon && k.notaSubkon.status);   // server menolak membatalkan setoran yang sudah masuk nota
      const boleh = (typeof spBolehBatalRiwayat_ === "function")
        ? spBolehBatalRiwayat_(jenis, k) : true;
      const sz = spTercatatSize_(k);
      // k.artikel dari rute riwayat SUDAH gabungan brand/artikel/style --
      // menambahkan k.style lagi menghasilkan "Inara Dress / / Butter" dengan
      // garis miring ganda. Warna dipisah karena ia yang paling dicari mata
      // saat memeriksa catatan.
      const item = spEsc_(k.artikel || "-") +
        (k.warna ? ' &#183; <b>' + spEsc_(k.warna) + '</b>' : '');
      // Arah panah membedakan dua hal yang angkanya sama-sama "pcs":
      // distribusi keluar ke line, setoran masuk dari line.
      const kembali = kembaliBaris_(k);
      // @361 (P12): arah panah dipilih dari JENIS DAFTAR saja, tidak pernah melihat status --
      // sehingga baris pengembalian terbaca "&#8594; Pak Ali" alias barang KELUAR ke line,
      // padahal ia justru PULANG.
      const line = k.namaLine
        ? ((jenis === "distribusi" && !kembali) ? " &#8594; " : " &#8592; ") + spEsc_(k.namaLine) + spPindah_(k)
        : "";
      return '<tr' + (dibatalkan ? ' class="sp-ord-selesai"' : '') + '>' +
        '<td data-label="Catatan"><b>' + spEsc_(k[p.kunciId] || "-") + '</b>' +
          (dibatalkan ? ' <span class="sp-tag-batal">DIBATALKAN</span>' : '') +
          // @361 (P12): lencananya sudah ada di rumah (dipakai sisi setoran sejak lama);
          // sisi distribusi saja yang belum pernah memakainya.
          (kembali && !dibatalkan ? ' <span class="sp-tag-kembali">' + (k.pindahKe ? 'DIPINDAHKAN' : 'DIKEMBALIKAN') + '</span>' : '') +
          (k.status && !dibatalkan && !k.pindahKe
            ? '<div class="sp-gelar-size">' + spEsc_(k.status) + '</div>' : '') +
          '</td>' +
        '<td data-label="Item">' + item + line +
          (sz ? '<div class="sp-gelar-size">' + sz + '</div>' : '') + '</td>' +
        // @361 (P12): qty tetap POSITIF -- konvensi v314 -- tapi diberi KATA, karena angka
        // telanjang di kolom yang sama dengan pembagian terbaca sebagai pembagian.
        '<td class="num" data-label="Qty">' + (kembali ? '<span class="sp-qty-kembali">' + (k.pindahKe ? 'pindah' : 'kembali') + '</span> ' : '') +
          '<b>' + (Number(k[p.kunciQty]) || 0) + '</b></td>' +
        '<td data-label="Tanggal">' + spEsc_(k[p.kunciTanggal] || "-") + '</td>' +
        '<td data-label="" class="sp-td-aksi">' +
          (dibatalkan
            ? '<span class="sp-riw-kunci">sudah dibatalkan</span>'
            : diNota
              ? spNotaSubkon_(k)
            : pembalik
              ? '<span class="sp-riw-kunci">cermin pengembalian &#8212; batalkan setorannya</span>'
              : jenis === "distribusi" && k.pindahKe
                ? '<span class="sp-riw-kunci">' + SP_KUNCI_PINDAH + '</span>'
              : terkunci
                ? '<span class="sp-riw-kunci">sudah dikonfirmasi</span>'
                : boleh
                ? '<button class="sp-btn-kecil sp-btn-bahaya" type="button" data-jenis="' + spEsc_(jenis) + '" data-i="' + i +
                  '" onclick="spBatalTercatat_(this.dataset.jenis, Number(this.dataset.i))">Batalkan</button>'
                : '<span class="sp-riw-kunci">bukan bagianmu</span>') +
          (!dibatalkan && !diNota && jenis === "setoran" ? spNotaSubkon_(k) : "") +
        '</td>' +
      '</tr>';
    }).join("") +
    '</tbody></table></div></div>';
}

/**
 * 21 Des 2026 (butuh gs >= @535): setoran line subkon di Setoran Tercatat menunjukkan notanya, atau tombol membuatnya. Server mengirim notaSubkon hanya untuk line subkon
 * dan hanya ke peran yang boleh melihat rupiah, jadi peran Produksi tidak melihat apa pun. Baris koreksi (-KOR) dan potongan yang dikembalikan tidak punya tombol sendiri.
 */
function spNotaSubkon_(k) {
  const n = k.notaSubkon, id = String(k.idSetoran || ""); if (!n || k.jenisSetoran === "Dikembalikan" || /-KOR\d*$/.test(id) || !n.status && k.status !== "Diterima" && k.status !== "Ada Selisih") return "";
  if (n.status === "Sudah dibayar") return '<span class="sp-riw-kunci">sudah dibayar sebelum ada nota</span>';
  const teks = n.status ? (n.no || "Draf nota") + (n.no ? ", " + String(n.status).toLowerCase() : "") : "Buat nota";
  return '<a class="sp-btn-kecil sp-nota-subkon" href="/p/subkon.html?setoran=' + encodeURIComponent(id) + '">' + spEsc_(teks) + '</a>';
}

function spBatalTercatat_(jenis, i) {
  const p = SP_TERCATAT_PROFIL[jenis];
  if (!p) return;
  const k = (((window.SP_TERCATAT || {})[jenis]) || [])[i];
  if (!k) return;
  const id = k[p.kunciId];

  // 15 Des 2026: alasannya diminta kartu melayang (rjdKartu_, simpro-global.js), bukan kotak tanya peramban. Ditolak server = sebabnya tampil
  // di kartu dan isiannya utuh. Tersimpan = kartunya ditutup DULU, baru daftar dimuat ulang: cacat render sesudahnya tidak tampil sebagai
  // penolakan di kartu, tapi lewat diLuar (alert, seperti dulu).
  rjdKartu_({ id: "sp-tercatat-batal", judul: "Batalkan catatan", siapa: '<b>' + rjdEscapeHtml_(id) + '</b>' + (p.judul ? ' &#183; ' + rjdEscapeHtml_(p.judul) : ''),
    ket: "Barisnya tidak dihapus: ditandai batal dan tidak ikut dihitung, supaya jelas pernah ada kesalahan.",
    isian: [{ nama: "alasan", label: "Alasan", maks: 300 }], tombol: "Batalkan catatan", bahaya: true,
    diLuar: function (t) { alert(t); },
    kirim: function (n) {
      const payload = {};
      payload[p.kunciId] = id;
      payload.alasan = n.alasan;
      return fetch(SP_API_URL, {
        method: "POST",
        body: JSON.stringify({ idToken: SP_ID_TOKEN, action: p.aksiBatal, payload: payload })
      })
      .then(function (r) { return r.json(); }, spTandaiJaringan_)
      .then(function (d) {
        if (!d || !d.success) return (d && d.error) || "Gagal membatalkan.";
        rjdMlTutup_();
        spMuatTercatat_(jenis);
        p.segarkan();
        return true;
      })
      .catch(function (e) { return spPesanGalat_(e, "Batalkan tercatat"); });
    } });
}

function spRenderRiwayat() {
  const wadah = document.getElementById("sp-riw-daftar");
  if (!wadah) return;
  const jenis = window.SP_RIW_JENIS || SP_RIW_JENIS_AWAL;
  const daftar = window.SP_RIW || [];

  if (!daftar.length) {
    wadah.innerHTML = '<p class="sp-info">Belum ada catatan.</p>';
    return;
  }

  wadah.innerHTML = daftar.map(function (k, i) {
    const dibatalkan = k.status === "Dibatalkan";
    // Serah-terima yang SUDAH dikonfirmasi kepala line tidak bisa dibatalkan --
    // begitu pihak kedua membenarkan, catatan itu bukan lagi input sepihak.
    const terkunci = jenis === "distribusi" &&
      (k.status === "Diterima" || k.status === "Ada Selisih");
    // @356 (PR-5): sama dengan "Pembagian Tercatat" -- baris pembalik tidak boleh ditawarkan
    // untuk dibatalkan. Dua layar, satu aturan; sampai @355 KEDUANYA hanya mengunci
    // "Diterima"/"Ada Selisih", jadi menambal satu saja menyisakan tombol hidup di satunya.
    const pembalik = jenis === "distribusi" && !!k.pembalikDari;
    // @361 (P12): SEMUA baris distribusi berstatus "Dikembalikan", bukan hanya yang cermin.
    // Tarikan PPIC yang ditulis tangan juga barang PULANG, dan sampai v316 ia tampil sebagai
    // serah-terima keluar bertanda plus tanpa satu penanda pun.
    const kembaliDist = jenis === "distribusi" && k.status === "Dikembalikan";
    // Membatalkan catatan bagian lain akan ditolak backend. Menampilkan
    // tombolnya tetap salah: orang menekan, gagal, lalu berhenti percaya pada
    // layarnya. Yang MELIHAT riwayat tetap semua bagian -- itu justru yang
    // membuat serah terima antar bagian bisa diperiksa.
    const bolehBatal = spBolehBatalRiwayat_(jenis, k);
    const id = jenis === "cutting" ? k.idCutting
      : (jenis === "setoran" ? k.idSetoran : k.idDistribusi);
    const total = jenis === "cutting" ? k.totalPotong
      : (jenis === "setoran" ? k.total : k.totalQty);
    const tanggal = jenis === "cutting" ? k.tanggalPotong
      : (jenis === "setoran" ? k.tanggal : k.tanggalSerah);
    const oleh = jenis === "cutting" ? k.dipotongOleh
      : (jenis === "setoran" ? k.disetorkanOleh : k.diserahkanOleh);

    return '<div class="sp-riw-kartu' + (dibatalkan ? ' batal' : '') + '">' +
      '<div class="sp-riw-head">' +
        '<div>' +
          '<div class="sp-riw-id">' + rjdEscapeHtml_(id) + '</div>' +
          '<div class="sp-riw-sub">' + rjdEscapeHtml_(k.idPurchaseOrder) +
            ' &#183; ' + rjdEscapeHtml_(tanggal || "-") +
            (oleh ? ' &#183; ' + rjdEscapeHtml_(oleh) : '') + '</div>' +
        '</div>' +
        '<div class="sp-riw-qty">' + total + '<span>pcs</span></div>' +
      '</div>' +
      '<div class="sp-riw-artikel">' + rjdEscapeHtml_(k.artikel) +
        ' &#183; <b>' + rjdEscapeHtml_(k.warna || "-") + '</b>' +
        (jenis === "distribusi" ? (kembaliDist ? ' &#8592; ' : ' &#8594; ') + rjdEscapeHtml_(k.namaLine) + spPindah_(k) : '') +
        (jenis === "setoran" ? ' &#8592; ' + rjdEscapeHtml_(k.namaLine || "-") : '') +
        // Pengembalian ditandai jelas: angkanya sama-sama "pcs", tapi artinya
        // sangat berbeda -- satu jadi baju, satu masih potongan.
        // @361 (P12): sisi DISTRIBUSI ikut memakai lencana yang sama. Di sini ia lebih penting
        // daripada di chip: `totalQty` tersimpan POSITIF, jadi kartunya terbaca "70 pcs" persis
        // seperti serahan biasa, dan satu-satunya pembedanya cuma teks status kecil di bawah.
        ((jenis === "setoran" && k.jenisSetoran === "Dikembalikan") || kembaliDist
          ? ' <span class="sp-tag-kembali">' + (k.pindahKe ? 'DIPINDAHKAN' : 'DIKEMBALIKAN') + '</span>' : '') + '</div>' +
      '<div class="sp-riw-sizes">' +
        (jenis === "setoran"
          ? Object.keys(k.sizeQty || {}).map(function (sz) {
              return '<span class="sp-konf-size">' + rjdEscapeHtml_(sz) +
                ' <b>' + k.sizeQty[sz] + '</b></span>';
            }).join("")
          : (k.rincian || []).map(function (x) {
              return '<span class="sp-konf-size">' + rjdEscapeHtml_(x.size) + ' <b>' + x.qty + '</b></span>';
            }).join("")) +
      '</div>' +
      '<div class="sp-riw-status-row">' +
        '<span class="sp-riw-status' + (dibatalkan ? ' batal' : '') + '">' +
          rjdEscapeHtml_(k.pindahKe && !dibatalkan ? "Dipindahkan" : k.status || "-") + '</span>' +
        (dibatalkan
          ? ''
          : jenis === "distribusi" && k.pindahKe
          ? '<span class="sp-riw-kunci">' + SP_KUNCI_PINDAH + '</span>'
          : (pembalik
            ? '<span class="sp-riw-kunci">cermin otomatis pengembalian ' +
              rjdEscapeHtml_(String(k.pembalikDari)) +
              ' &#8212; batalkan setoran itu, bukan baris ini</span>'
            : (terkunci
              ? '<span class="sp-riw-kunci">sudah dikonfirmasi, tidak bisa dibatalkan</span>'
              : (bolehBatal
                  ? '<button class="sp-riw-btn" data-i="' + i + '" onclick="spBatalkanCatatan(this.dataset.i)" type="button">Batalkan</button>'
                  : '<span class="sp-riw-kunci">' +
                    (jenis === "setoran" && k.namaLine
                      ? 'hanya bisa dibatalkan ' + rjdEscapeHtml_(k.namaLine)
                      : 'hanya bisa dibatalkan bagian ' +
                        rjdEscapeHtml_(SP_RIW_BAGIAN[jenis] || "-")) + '</span>')))) +
      '</div>' +
      (k.catatan ? '<div class="sp-riw-catatan">' + rjdEscapeHtml_(k.catatan) + '</div>' : '') +
      // v186: SPK untuk serahan INI saja. Batch = prefix ID Distribusi sebelum "-".
      // @358 (PR-8): baris PEMBALIK tidak punya SPK. Sampai v313 tombol ini tetap dipasang dan
      // gagal dengan "<line> tidak punya jatah qty untuk PO ..." -- dan di kartu Riwayat ia LEBIH
      // menyesatkan daripada di chip, karena `totalQty` di sini tersimpan POSITIF sehingga barisnya
      // terbaca "70 pcs" seperti serahan biasa. Backend menolaknya sejak @358; tombolnya tetap
      // tidak boleh ada, dengan alasan yang sama seperti tombol Batalkan (PR-5).
      // @361 (P12): gerbangnya `kembaliDist` (status), bukan `pembalikDari` (penanda cermin).
      // Baris tarikan PPIC tulis tangan juga tidak punya SPK -- server menolaknya sejak @358 --
      // jadi menawarkan tombolnya berarti mengundang kegagalan yang pasti.
      (jenis === "distribusi" && !dibatalkan && !kembaliDist && id
        ? '<div class="sp-riw-cetak">' +
            spTombolDok_("sp-tautan sp-tautan-btn", "Cetak SPK serahan ini",
              "/p/cetak.html?jenis=spk&id=" + encodeURIComponent(k.idPurchaseOrder) +
                "&line=" + encodeURIComponent(k.idLine || "") +
                "&batch=" + encodeURIComponent(String(id).split("-")[0]),
              "SPK " + (k.namaLine || "line"), String(id) + " \u00b7 " + tanggal) +
          '</div>'
        : '') +
    '</div>';
  }).join("");
}

/**
 * Bagian yang berhak MEMBATALKAN tiap jenis catatan. Sama persis dengan
 * BAGIAN_PER_AKSI di akses-role.gs -- backend sudah menolak yang bukan haknya,
 * jadi ini murni supaya tombolnya tidak muncul sia-sia.
 *
 * Kalau kedua daftar ini pernah berbeda, yang menang backend. Layar cuma
 * kehilangan tombol yang seharusnya ada -- bukan sebaliknya.
 */
/**
 * Sub-tab riwayat yang terbuka pertama. HARUS sama dengan yang berkelas
 * "active" di template -- kalau berbeda, tab yang tersorot bukan yang isinya
 * tampil, dan orang mengira daftarnya salah.
 *
 * Ditaruh sebagai konstanta supaya kalau urutannya diubah lagi, cukup satu
 * tempat yang disesuaikan.
 */
const SP_RIW_JENIS_AWAL = "cutting";

const SP_RIW_BAGIAN = {
  distribusi: "loading",
  setoran: "sewing",
  cutting: "cutting"
};

function spBolehBatalRiwayat_(jenis, k) {
  // Peran belum dimuat -> tampilkan saja. Backend tetap menjaga, dan
  // menyembunyikan tombol karena data yang belum tiba lebih membingungkan
  // daripada tombol yang sesekali ditolak.
  if (window.SP_BAGIAN === undefined) return true;
  if (window.SP_BAGIAN_SEMUA) return true;
  const bagian = window.SP_BAGIAN || [];
  if (!bagian.length) return true;   // kosong = semua bagian
  const perlu = SP_RIW_BAGIAN[jenis];
  if (perlu && bagian.indexOf(perlu) === -1) return false;

  // Setoran: hanya line yang menginput. Bagian "sewing" saja tidak cukup --
  // satu bagian memuat banyak line, dan kepala line A tidak seharusnya bisa
  // membatalkan setoran line B.
  //
  // Kosong = tidak dibatasi, sama seperti kolom Bagian.
  if (jenis === "setoran" && k) {
    const lineStaf = window.SP_ID_LINE || [];
    if (lineStaf.length && k.idLine && lineStaf.indexOf(k.idLine) === -1) return false;
  }
  return true;
}

function spBatalkanCatatan(i) {
  const jenis = window.SP_RIW_JENIS || SP_RIW_JENIS_AWAL;
  const k = (window.SP_RIW || [])[i];
  if (!k) return;
  const id = jenis === "cutting" ? k.idCutting
    : (jenis === "setoran" ? k.idSetoran : k.idDistribusi);

  // 15 Des 2026: kartu melayang, bukan kotak tanya peramban (pola sama dengan spBatalTercatat_).
  const apa = jenis === "cutting" ? "Hasil potong" : (jenis === "setoran" ? "Setoran" : "Distribusi");
  rjdKartu_({ id: "sp-riw-batal", judul: "Batalkan catatan", siapa: '<b>' + rjdEscapeHtml_(id) + '</b> &#183; ' + apa,
    ket: "Barisnya tidak dihapus: ditandai batal dan tidak ikut dihitung, supaya jelas pernah ada kesalahan.",
    isian: [{ nama: "alasan", label: "Alasan", maks: 300 }], tombol: "Batalkan catatan", bahaya: true,
    diLuar: function (t) { alert(t); },
    kirim: function (n) {
      const alasan = n.alasan;
      return fetch(SP_API_URL, {
        method: "POST",
        body: JSON.stringify({
          idToken: SP_ID_TOKEN,
          action: jenis === "cutting" ? "batalkanHasilCutting"
            : (jenis === "setoran" ? "batalkanSetoran" : "batalkanDistribusi"),
          payload: jenis === "cutting"
            ? { idCutting: id, alasan: alasan }
            : (jenis === "setoran"
              ? { idSetoran: id, alasan: alasan }
              : { idDistribusi: id, alasan: alasan })
        })
      })
      .then(function (r) { return r.json(); }, spTandaiJaringan_)
      .then(function (h) {
        if (!h || !h.success) return (h && h.error) || "Gagal membatalkan.";
        rjdMlTutup_();
        // Pembatalan mengubah angka di tab lain -- cache dikosongkan supaya sisa &
        // total tidak menampilkan angka sebelum pembatalan.
        spSesudahTulis_("qc");   // v312 (P7 PF-1): pembatalan menyentuh semua turunan
        spMuatRiwayat();
        return true;
      })
      .catch(function (e) { return spPesanGalat_(e, "Batalkan catatan"); });
    } });
}

/* ============================================================
 * TAB -- SETORAN HASIL (line/subkon -> Finishing)
 * ============================================================
 * Menutup lubang di tengah rantai: potongan keluar sudah tercatat, barang jadi
 * masuk kembali belum. Tanpa ini, WIP per line tidak terlihat dan upah borongan
 * tidak punya dasar yang benar -- dasarnya harus qty DISETOR, bukan qty yang
 * dibagikan (line yang kehilangan 5 pcs jangan sampai dibayar penuh).
 *
 * Yang ditampilkan sebagai batas adalah SISA DI TANGAN LINE, bukan qty order.
 * Line tidak mungkin menyetor lebih dari yang dia terima -- angka yang melebihi
 * pasti salah input, dan backend menolaknya.
 * ============================================================ */

function spMuatLineSetoran_() {
  // Dropdown line diisi dari daftar yang sudah dimuat untuk tab Konfirmasi --
  // satu sumber, tidak perlu panggil server dua kali.
  const sel = document.getElementById("sp-setor-line");
  if (!sel || !window.SP_DAFTAR_LINE) return;
  const terpilih = sel.value;
  sel.innerHTML = '<option value="">-- Pilih line penyetor --</option>' +
    window.SP_DAFTAR_LINE.map(function (l) {
      return '<option value="' + rjdEscapeHtml_(l.idLine) + '">' + rjdEscapeHtml_(l.namaLine) +
        (l.lokasi ? " (" + rjdEscapeHtml_(l.lokasi) + ")" : "") + '</option>';
    }).join("");
  if (terpilih) sel.value = terpilih;
}

function spMuatSetoran() {
  const wadah = document.getElementById("sp-setor-tabel");
  if (!window.SP_PO_AKTIF) {
    if (wadah) wadah.innerHTML = '<p class="sp-info">Pilih Purchase Order dulu di atas.</p>';
    return;
  }
  const idLine = (document.getElementById("sp-setor-line") || {}).value || "";
  if (!idLine) {
    if (wadah) wadah.innerHTML = '<p class="sp-info">Pilih line yang menyetor.</p>';
    window.SP_SETOR = null;
    spHitungTotalSetor();
    return;
  }
  if (wadah) wadah.innerHTML = spMuatHtml_("Memuat...");

  const urutMuat = spMuatMulai_("spMuatSetoran");   // v343 (PF-3)
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({
      idToken: SP_ID_TOKEN, action: "getLineUntukSetoran",
      idPurchaseOrder: window.SP_PO_AKTIF, idLine: idLine
    })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (spMuatBasi_("spMuatSetoran", urutMuat)) return;   // v343 (PF-3): jawaban basi
    if (!d || !d.success) {
      wadah.innerHTML = '<p class="sp-pesan sp-galat">' +
        rjdEscapeHtml_((d && d.error) || "Gagal memuat data setoran.") + '</p>';
      window.SP_SETOR = null;
      spHitungTotalSetor();
      return;
    }
    window.SP_SETOR = d;
    spRenderFormSetoran();
  })
  .catch(function (e) {
    if (spMuatBasi_("spMuatSetoran", urutMuat)) return;   // v343 (PF-3): jawaban basi
    wadah.innerHTML = '<p class="sp-pesan sp-galat">' + spEsc_(spPesanGalat_(e, "Muat setoran")) + '</p>';
  });
}

function spRenderFormSetoran() {
  const po = window.SP_SETOR;
  if (!po) return;

  const dipakai = {};
  po.baris.forEach(function (b) {
    Object.keys(b.dipegang).forEach(function (sz) { dipakai[sz] = true; });
  });
  const kolom = po.sizeKolom.filter(function (sz) { return dipakai[sz]; });

  const wip = po.totalDipegang - po.totalSudahSetor;
  document.getElementById("sp-setor-ringkas").innerHTML =
    '<div class="sp-ringkas-judul">' + rjdEscapeHtml_(po.namaLine) +
      ' <span class="sp-setor-jenis">' + rjdEscapeHtml_(po.jenisLine) + '</span></div>' +
    '<div class="sp-ringkas-list">' +
      // @359 (PR-9): "Diterima line ini" adalah kata BRUTO untuk angka NETO. Sampai v314 kartu ini
      // mencetak empat angka yang tidak menjumlah: diterima 130, disetor 130, dikembalikan 90,
      // masih di tangan 0. Sekarang tiga angka yang MENJUMLAH (jatah - disetor = sisa), dan
      // sejarahnya diberi barisnya sendiri di bawah.
      '<div class="sp-ringkas-item"><span>Jatah line ini sekarang</span><b>' + po.totalDipegang + ' pcs</b></div>' +
      '<div class="sp-ringkas-item"><span>Sudah disetor</span><b>' + po.totalSudahSetor + ' pcs</b></div>' +
      '<div class="sp-ringkas-item"><span>Masih di tangan line</span><b>' + wip + ' pcs</b></div>' +
      // Baris sejarah hanya muncul kalau memang ada pengembalian -- kalau selalu ditampilkan
      // dengan nilai 0, ringkasan jadi penuh angka yang tidak berarti apa-apa untuk mayoritas
      // line. `totalPernahDiserahkan` dikirim server sejak @359; kalau gs masih lama, baris ini
      // tidak muncul dan kartunya tetap benar (cuma tanpa sejarah).
      (po.totalPernahDiserahkan && po.totalDikembalikanDistribusi
        ? '<div class="sp-ringkas-item sp-ringkas-asal"><span>Pernah diserahkan</span><b>' +
          po.totalPernahDiserahkan + ' pcs</b></div>' +
          (po.totalDikembalikanDistribusi !== (po.totalDipindahkan || 0) ? '<div class="sp-ringkas-item sp-ringkas-asal"><span>Dikembalikan (belum dijahit)</span><b>' +
          (po.totalDikembalikanDistribusi - (po.totalDipindahkan || 0)) + ' pcs</b></div>' : '') +
          (po.totalDipindahkan ? '<div class="sp-ringkas-item sp-ringkas-asal"><span>Dipindahkan ke line lain</span><b>' + po.totalDipindahkan + ' pcs</b></div>' : '')
        : (po.totalDikembalikan
            ? '<div class="sp-ringkas-item sp-ringkas-asal"><span>Dikembalikan (belum dijahit)</span><b>' +
              po.totalDikembalikan + ' pcs</b></div>'
            : '')) +
      // v119: basis setoran = serah-terima TERKONFIRMASI. Yang masih Menunggu
      // ditampilkan sebagai peringatan, bukan disembunyikan -- supaya line
      // tahu kenapa angkanya "kurang" dan ke mana harus mengonfirmasi.
      ((po.totalMenungguKonfirmasi || 0) > 0
        ? '<div class="sp-ringkas-item" style="color:#8F5A16"><span>&#9888; Menunggu konfirmasi (belum bisa disetor)</span><b>' +
          po.totalMenungguKonfirmasi + ' pcs</b></div>' +
          '<p class="sp-info" style="margin:6px 0 0">Konfirmasi dulu di <b>Sewing &#8250; Terima Potongan</b> &#8212; angka di atas hanya menghitung serah-terima yang sudah divalidasi kepala line.</p>'
        : '') +
    '</div>';
  document.getElementById("sp-setor-ringkas").classList.remove("hidden");

  // Pemilih jenis SEBELUM tabel: seluruh makna angka yang diisi berubah dari
  // sini. "Jadi baju" masuk hitungan produksi selesai; "dikembalikan" cuma
  // memindahkan barang keluar dari line.
  const wadahJenis = document.getElementById("sp-setor-jenis-wrap");
  if (wadahJenis && !document.querySelector('input[name="sp-setor-jenis"]')) {
    wadahJenis.innerHTML =
      '<div class="sp-mode">' +
        '<label class="sp-mode-opsi aktif"><input checked="checked" name="sp-setor-jenis" ' +
          'onchange="spUbahJenisSetoran_()" type="radio" value="Jadi Baju"/>' +
          '<span><b>Jadi baju</b><small>sudah dijahit, lanjut ke finishing</small></span></label>' +
        '<label class="sp-mode-opsi"><input name="sp-setor-jenis" ' +
          'onchange="spUbahJenisSetoran_()" type="radio" value="Dikembalikan"/>' +
          '<span><b>Dikembalikan</b><small>masih potongan, belum dijahit</small></span></label>' +
      '</div>' +
      '<p class="hidden sp-info sp-setor-info-kembali" id="sp-setor-ket">' +
        'Potongan yang dikembalikan TIDAK dihitung sebagai baju jadi. ' +
        'Barangnya keluar dari tangan line, dan bisa dibagikan lagi ke line lain ' +
        'lewat tab Loading.</p>';
  }

  document.getElementById("sp-setor-tabel").innerHTML =
    '<div class="sp-tabelwrap"><table class="sp-tabel"><thead><tr>' +
      '<th>Artikel / Warna</th>' +
      kolom.map(function (sz) { return '<th class="num">' + rjdEscapeHtml_(sz) + '</th>'; }).join("") +
      '<th class="num">Total</th>' +
    '</tr></thead><tbody>' +
    po.baris.map(function (b, i) {
      const habis = b.totalSisa <= 0;
      return '<tr' + (habis ? ' class="sp-habis"' : '') + '>' +
        '<td><div class="sp-warna">' + rjdEscapeHtml_(b.warna || "-") + '</div>' +
          '<div class="sp-artikel">' + rjdEscapeHtml_([b.artikel, b.style].filter(Boolean).join(" / ")) + '</div>' +
          '<div class="sp-sisa-info">' + (habis ? 'sudah disetor semua'
            : ('sisa ' + b.totalSisa + ' dari ' + b.totalDipegang + ' pcs')) + '</div></td>' +
        kolom.map(function (sz) {
          const dipegangSz = b.dipegang[sz] || 0;
          if (!dipegangSz) return '<td class="num sp-kosong">&#183;</td>';
          const sisa = b.sisa[sz] === undefined ? 0 : b.sisa[sz];
          if (sisa <= 0) return '<td class="num sp-kosong" title="sudah disetor semua">0</td>';
          return '<td class="num"><input class="sp-setor-qty" type="number" min="0" max="' + sisa + '"' +
            ' data-baris="' + i + '" data-size="' + rjdEscapeHtml_(sz) + '"' +
            ' oninput="spHitungTotalSetor()" placeholder="0"/>' +
            '<div class="sp-maks">/' + sisa + '</div></td>';
        }).join("") +
        '<td class="num sp-total-baris" id="sp-setor-tot-' + i + '">0</td>' +
      '</tr>';
    }).join("") +
    '</tbody></table></div>';

  const t = new Date();
  const inp = document.getElementById("sp-setor-tanggal");
  if (inp && !inp.value) {
    inp.value = t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") +
      "-" + String(t.getDate()).padStart(2, "0");
  }
  spDraftPulih_("setoran");   // v344 (PF-5)
  spHitungTotalSetor();
}

function spHitungTotalSetor() {
  spHitungTabelSize_({ state: "SP_SETOR", kelas: "sp-setor-qty", tandaiLebih: true,
    awalanTot: "sp-setor-tot-", idTotal: "sp-setor-total", idBtn: "sp-setor-simpan-btn",
    draf: "setoran" });
}

function spUbahJenisSetoran_() {
  const kembali = spJenisSetoranKembali_();
  const ket = document.getElementById("sp-setor-ket");
  if (ket) ket.classList.toggle("hidden", !kembali);
  document.querySelectorAll('input[name="sp-setor-jenis"]').forEach(function (inp) {
    const el = inp.closest(".sp-mode-opsi");
    if (el) el.classList.toggle("aktif", inp.checked);
  });
}

function spJenisSetoranKembali_() {
  const r = document.querySelector('input[name="sp-setor-jenis"]:checked');
  return !!(r && r.value === "Dikembalikan");
}

function spSimpanSetoran() {
  const po = window.SP_SETOR;
  if (!po) return;
  if (!spPoFormSah_(po.idPurchaseOrder, "Form setoran")) return;   // v343 (PF-3)
  if (!spSesiSiap_()) return;   // v344 (PF-5)

  const perBaris = {};
  document.querySelectorAll(".sp-setor-qty").forEach(function (inp) {
    const v = Number(inp.value) || 0;
    if (v <= 0) return;
    const i = inp.dataset.baris;
    if (!perBaris[i]) perBaris[i] = {};
    perBaris[i][inp.dataset.size] = v;
  });
  const barisKirim = Object.keys(perBaris).map(function (i) {
    const b = po.baris[i];
    return { brand: b.brand, artikel: b.artikel, style: b.style, warna: b.warna, sizeQty: perBaris[i] };
  });
  if (!barisKirim.length) { alert("Belum ada qty yang diisi."); return; }

  const btn = document.getElementById("sp-setor-simpan-btn");
  const kembali = spJenisSetoranKembali_();
  const totalKirim = barisKirim.reduce(function (a, b) { return a + Object.keys(b.sizeQty).reduce(function (x, k) { return x + b.sizeQty[k]; }, 0); }, 0);
  // v304 (PL-6): kumulatif sebelum kirim -- pembanding periksa() kalau jawaban hilang di jalan
  const sebelum = kembali ? (Number(po.totalDikembalikan) || 0) : (Number(po.totalSudahSetor) || 0);
  spKirim_("simpanSetoranHasil", {
    idPurchaseOrder: po.idPurchaseOrder,
    idLine: po.idLine,
    jenisSetoran: kembali ? "Dikembalikan" : "Jadi Baju",
    tanggalSetor: (document.getElementById("sp-setor-tanggal") || {}).value || "",
    disetorkanOleh: (document.getElementById("sp-setor-dari") || {}).value || "",
    diterimaOleh: (document.getElementById("sp-setor-penerima") || {}).value || "",
    catatan: (document.getElementById("sp-setor-catatan") || {}).value || "",
    baris: barisKirim
  }, {
    btn: btn,
    periksa: function () {
      return spPeriksaNaik_("getLineUntukSetoran", { idPurchaseOrder: po.idPurchaseOrder, idLine: po.idLine },
        function (d) { return kembali ? d.totalDikembalikan : d.totalSudahSetor; }, sebelum, totalKirim);
    },
    sukses: function (h) {
      spDraftHapus_("setoran");   // v344 (PF-5)
      const kotak = document.getElementById("sp-setor-sukses");
      if (h) {
        // @361 (P13, temuan #19): jembatan @350 (setoran pengembalian -> baris pembalik di
        // SD Distribusi Potongan) boleh GAGAL tanpa menggagalkan pencatatan setoran -- itu
        // sengaja, karena pengembaliannya nyata sedangkan pembaliknya cuma turunan. Tapi sampai
        // v316 kegagalan itu TIDAK PUNYA LAYAR sama sekali: galatnya cuma masuk Logger, dan
        // `pembalikDistribusi` yang sudah dikirim server sejak @350 nol kali dibaca frontend.
        // Yang lebih buruk: kotak sukses tetap mencetak `sisaDiTangan` yang sudah memperhitungkan
        // pengembalian, padahal alokasinya BELUM berkurang -- angkanya meleset persis sebesar
        // qty pengembalian, dan tidak ada yang tahu.
        const pb = h.pembalikDistribusi;
        const jembatanGagal = !!(pb && (pb.galat || pb.ditulis === 0));
        // Kata kerjanya mengikuti JENIS. Sampai v316 kotak ini selalu berkata "disetor", termasuk
        // untuk pengembalian -- bertentangan dengan paragraf di layar yang SAMA yang berbunyi
        // "Potongan yang dikembalikan TIDAK dihitung sebagai baju jadi".
        const kerja = kembali ? ' pcs</b> dikembalikan oleh <b>' : ' pcs</b> disetor oleh <b>';
        kotak.innerHTML = '<div class="sp-sukses-isi"><b>' + h.totalQty + kerja +
          rjdEscapeHtml_(h.namaLine) + '</b>' + (kembali ? ' (belum dijahit)' : '') + '. ' +
          // Pada cabang gagal, `sisaDiTangan` SENGAJA tidak dicetak: dua keadaan yang berbeda
          // tidak boleh mengeluarkan kotak yang sama, dan angka yang salah lebih buruk daripada
          // angka yang tidak ada.
          (jembatanGagal
            ? ''
            : 'Sisa di tangan line: <b>' + h.sisaDiTangan + ' pcs</b>.') +
          (h.kembar ? ' <i>(sudah tersimpan sebelumnya -- tidak dicatat dua kali)</i>' : '') + '</div>' +
          (jembatanGagal
            ? '<div class="sp-sukses-galat"><b>&#9888; Pengembalian tercatat, TAPI jatah line ' +
              'BELUM berkurang.</b> Baris pembalik di SD Distribusi Potongan gagal ditulis' +
              (pb && pb.galat ? ': ' + rjdEscapeHtml_(String(pb.galat)) : '') + '. ' +
              'Sampai itu dijalankan susulan, layar Bagi ke Line akan berkata potongan ini masih ' +
              'di tangan line. Minta admin menjalankan <b>jalankanSemuaPembalikSetoranTertunda()</b> ' +
              'dari editor Apps Script (distribusi-potongan.gs).</div>'
            : '');
      } else {
        kotak.innerHTML = '<div class="sp-sukses-isi"><b>' + totalKirim + ' pcs</b> sudah tersimpan (jawaban server hilang di jalan, diperiksa ulang).</div>';
      }
      kotak.classList.remove("hidden");
      spSesudahTulis_("setoran");   // v312 (P7 PF-1): tersedia QC & rantai line ikut berubah
      spMuatSetoran();
    }
  });
}

function spPesan_(id, teks, bahaya) {
  const el = document.getElementById(id);
  if (!el) return;
  if (!teks) { el.classList.add("hidden"); el.textContent = ""; return; }
  el.textContent = teks;
  el.classList.toggle("sp-galat", !!bahaya);
  el.classList.remove("hidden");
}

function spSetupTombolGoogle() {
  if (typeof google === "undefined" || !google.accounts) return;
  google.accounts.id.initialize({ client_id: SP_OAUTH_CLIENT_ID, callback: spHandleGoogleLogin });
  const wadah = document.getElementById("sp-google-btn");
  if (wadah) google.accounts.id.renderButton(wadah, { theme: "outline", size: "large", width: 260 });
}

window.onload = function () {
  spSetupTombolGoogle();
  const token = spBacaSesi_();
  if (token) { SP_ID_TOKEN = token; spMulai(); }
  else spShow("sp-login-box");

  // Tutup dropdown PO kalau klik di luar kotaknya.
  document.addEventListener("click", function (e) {
    const wrap = document.getElementById("sp-po-field");
    const dd = document.getElementById("sp-po-dropdown");
    if (wrap && dd && !wrap.contains(e.target)) dd.classList.add("hidden");
  });
};

/* ============================================================
   MARKER (bagian: pola)
   ============================================================ */

/** Ukuran standar, dipakai kalau sumber lain tidak memberi jawaban. */
const SP_SIZE_STANDAR = ["S", "M", "L", "XL", "2XL", "3XL", "4XL", "All Size"];

/**
 * Ukuran yang bisa dipakai di susunan marker. TIGA sumber, dicoba berurutan.
 *
 * Sumber utamanya jawaban getMarkerPO (backend membacanya dari Rincian SO).
 * Tapi form ini TIDAK BOLEH hilang cuma karena satu sumber kosong: tim pola
 * yang membuka halaman lalu tidak menemukan apa pun akan menyimpulkan sistemnya
 * rusak, dan kembali mencatat marker di kertas.
 *
 * Dua kejadian yang sudah terbukti membuatnya kosong:
 *   1. window.SP_CUT dipakai sebagai sumber, padahal cuma dimuat di tab
 *      Hasil Cutting -- di tab Marker selalu kosong.
 *   2. Backend belum di-deploy ulang, jadi sizeTersedia tidak dikirim sama
 *      sekali dan `d.sizeTersedia || []` menghasilkan array kosong.
 *
 * Keduanya menghasilkan gejala yang sama persis. Karena itu sekarang ada
 * cadangan berlapis, dan sumber mana yang terpakai diberitahukan ke pemakai --
 * bukan disembunyikan.
 */
/**
 * Daftar size yang boleh dibuatkan marker.
 *
 * v327: menerima ITEM. Sampai v326 daftarnya se-PO, dan di PO multi-item itu salah -- Femri
 * 11 Sep 2026: PO 260901/Abelia punya Dress (S M L XL) dan Koko Short Sleeve (M L XL), dan form
 * menawarkan S untuk Koko sehingga operator bisa membuat marker untuk size yang tidak dipesan.
 * gs @368 mengirim `size` per item di daftarItem; kalau item itu tidak punya satu pun qty > 0,
 * daftarnya kosong dan kita jatuh ke daftar se-PO -- lebih banyak pilihan daripada yang perlu
 * masih bisa dipakai, grid tanpa satu baris pun tidak.
 *
 * Tanpa argumen = perilaku lama (se-PO), dipakai pemanggil yang memang tidak sedang membicarakan
 * satu item tertentu.
 */
function spSizePO_(item) {
  const perItem = (item && item.size) || [];
  if (perItem.length) { window.SP_SIZE_SUMBER = "order"; return perItem; }
  const dariBackend = window.SP_PO_SIZE || [];
  if (dariBackend.length) { window.SP_SIZE_SUMBER = "order"; return dariBackend; }

  // Cadangan 1: data tab Hasil Cutting, kalau kebetulan sudah dimuat.
  const cut = window.SP_CUT;
  if (cut && cut.baris && cut.baris.length) {
    const set = {};
    cut.baris.forEach(function (b) {
      Object.keys(b.sizeQty || {}).forEach(function (sz) {
        if (Number(b.sizeQty[sz]) > 0) set[sz] = true;
      });
    });
    const ada = SP_SIZE_STANDAR.filter(function (sz) { return set[sz]; })
      .concat(Object.keys(set).filter(function (sz) { return SP_SIZE_STANDAR.indexOf(sz) === -1; }));
    if (ada.length) { window.SP_SIZE_SUMBER = "cutting"; return ada; }
  }

  // Cadangan 2: daftar standar. Lebih banyak pilihan daripada yang perlu, tapi
  // form tetap bisa dipakai -- dan itu jauh lebih baik daripada tidak ada form.
  window.SP_SIZE_SUMBER = "standar";
  return SP_SIZE_STANDAR;
}

/**
 * Thumbnail gambar layout marker.
 *
 * Tautan Drive biasa (".../file/d/ID/view") tidak bisa dipakai di <img> --
 * yang keluar halaman HTML, bukan gambar. Perlu bentuk thumbnail.
 * Kalau gagal dimuat (file dihapus / izin berubah), onerror menggantinya
 * dengan tautan teks, bukan ikon rusak.
 */
/**
 * v194 -- ID berkas Drive dari sebuah tautan, atau "" kalau bukan Drive.
 * Dipisah supaya spThumbMarker_ (layout marker) dan spThumbLampiran_
 * (gambar model, size chart, lampiran order) memakai aturan yang SAMA.
 * Tautan Drive biasa (".../file/d/ID/view") tidak bisa dipakai di <img> --
 * yang keluar halaman HTML, bukan gambar.
 */
function spIdDrive_(url) {
  const m = String(url).match(/\/file\/d\/([^/]+)/) || String(url).match(/[?&]id=([^&]+)/);
  return m ? m[1] : "";
}
function spSrcDrive_(url, lebar) {
  const id = spIdDrive_(url);
  return id
    ? ("https://drive.google.com/thumbnail?id=" + encodeURIComponent(id) + "&sz=w" + lebar)
    : url;
}

/**
 * v194 -- thumbnail berlabel untuk Detail Order (gambar model, size chart,
 * lampiran). Sebelumnya semuanya tautan teks "Gambar model": untuk tahu
 * modelnya seperti apa, orang harus meninggalkan halaman dan kembali lagi --
 * padahal justru gambar itu yang paling sering dilihat saat membaca order.
 *
 * Klik membuka pratinjau gambar yang SAMA dengan layout marker
 * (spBukaPratinjau_), lengkap dengan tautan ke Drive di dalamnya untuk yang
 * perlu ukuran asli atau mengunduh.
 *
 * Berkas yang bukan gambar (.plt, .pdf, .xlsx) tidak akan pernah termuat
 * sebagai <img>; onerror menggantinya dengan tautan unduh, bukan ikon rusak.
 */
function spThumbLampiran_(url, label) {
  if (!url) return "";
  return '<button class="sp-det-thumb" type="button" onclick="spBukaThumb_(this)" ' +
      'data-besar="' + spEsc_(spSrcDrive_(url, 1600)) + '" data-asli="' + spEsc_(url) + '" ' +
      'title="' + spEsc_(label) + '">' +
    '<span class="sp-det-thumb-kotak">' +
      '<img alt="' + spEsc_(label) + '" loading="lazy" onerror="spThumbGagal_(this)" ' +
        'src="' + spEsc_(spSrcDrive_(url, 400)) + '"/>' +
    '</span>' +
    '<span class="sp-det-thumb-lbl">' + spEsc_(label) + '</span>' +
  '</button>';
}

function spBukaThumb_(btn) {
  if (btn) spBukaPratinjau_(btn.dataset.besar, btn.dataset.asli);
}

function spThumbMarker_(url) {
  const m = String(url).match(/\/file\/d\/([^/]+)/) || String(url).match(/[?&]id=([^&]+)/);
  const src = m
    ? ("https://drive.google.com/thumbnail?id=" + encodeURIComponent(m[1]) + "&sz=w400")
    : url;
  // Versi besar untuk pratinjau. Memakai ID yang sama dengan lebar lebih besar
  // -- bukan URL Drive aslinya, karena halaman Drive tidak bisa disematkan
  // sebagai <img>.
  const besar = m
    ? ("https://drive.google.com/thumbnail?id=" + encodeURIComponent(m[1]) + "&sz=w1600")
    : url;

  // Klik membuka PRATINJAU di halaman, bukan tab Drive. Memeriksa layout
  // marker itu pekerjaan berulang -- tiap kali pindah tab lalu kembali
  // memutus alurnya, dan untuk 45 marker itu jadi mahal.
  //
  // Tautan ke Drive tetap disediakan di dalam pratinjau, untuk yang memang
  // perlu mengunduh atau melihat ukuran asli.
  return '<button class="sp-thumb" data-besar="' + spEsc_(besar) + '" data-url="' + spEsc_(url) +
      '" onclick="spBukaPratinjau_(this.dataset.besar, this.dataset.url)" ' +
      'title="Lihat gambar layout" type="button">' +
    '<img alt="layout" loading="lazy" onerror="spThumbGagal_(this)" src="' + spEsc_(src) + '"/>' +
  '</button>';
}

/**
 * Pratinjau gambar layar penuh. Dibuat sekali lalu dipakai ulang -- membuat
 * elemen baru tiap klik meninggalkan sampah di DOM.
 */
function spBukaPratinjau_(urlBesar, urlAsli) {
  let wadah = document.getElementById("sp-pratinjau");
  if (!wadah) {
    wadah = document.createElement("div");
    wadah.id = "sp-pratinjau";
    wadah.className = "sp-pratinjau";
    // Klik di LUAR gambar menutup. Klik pada gambarnya sendiri tidak --
    // orang sering mengklik gambar untuk memperbesar, dan menutupnya di situ
    // terasa seperti salah pencet.
    wadah.onclick = function (e) {
      if (e.target === wadah || e.target.classList.contains("sp-pratinjau-tutup")) {
        spTutupPratinjau_();
      }
    };
    document.body.appendChild(wadah);
  }
  wadah.innerHTML =
    '<button class="sp-pratinjau-tutup" title="Tutup" type="button">&#215;</button>' +
    '<img alt="layout marker" src="' + spEsc_(urlBesar) + '"/>' +
    (urlAsli
      ? '<a class="sp-pratinjau-drive" href="' + spEsc_(urlAsli) + '" rel="noopener" ' +
        'target="_blank">Buka di Google Drive</a>'
      : '');
  wadah.classList.add("tampil");
  // Halaman di belakang tidak ikut menggulir saat pratinjau terbuka.
  document.body.style.overflow = "hidden";
}

function spTutupPratinjau_() {
  const wadah = document.getElementById("sp-pratinjau");
  if (wadah) wadah.classList.remove("tampil");
  document.body.style.overflow = "";
}

// Esc menutup pratinjau. Dipasang sekali di tingkat dokumen, bukan per
// pratinjau -- kalau tidak, penanganannya menumpuk tiap kali dibuka.
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") spTutupPratinjau_();
});

function spThumbGagal_(img) {
  // v194: thumbnail Detail Order punya rangka sendiri (.sp-det-thumb) dan
  // bisa saja memang bukan gambar (.plt, .pdf) -- diganti tautan unduh,
  // supaya berkasnya tetap bisa diambil.
  const d = img.closest(".sp-det-thumb");
  if (d) {
    const url = d.dataset.asli || "";
    const lbl = (d.querySelector(".sp-det-thumb-lbl") || {}).textContent || "Berkas";
    d.outerHTML = '<a class="sp-det-thumb-gagal" href="' + spEsc_(url) + '" ' +
      'rel="noopener" target="_blank">&#128196; ' + spEsc_(lbl) + '</a>';
    return;
  }
  const a = img.closest(".sp-thumb");
  if (!a) return;
  a.classList.add("sp-thumb-gagal");
  a.innerHTML = '<span>gambar tidak tampil</span>';
}

/** Tautan berkas non-gambar (.plt dsb) -- ditampilkan sebagai tautan unduh. */
function spTautanFile_(url, i) {
  return '<a class="sp-file-link" href="' + spEsc_(url) + '" rel="noopener" target="_blank">' +
    '&#128196; file ' + (i + 1) + '</a>';
}

function spPecahUrl_(gabungan) {
  return String(gabungan || "").split(";")
    .map(function (x) { return x.trim(); })
    .filter(function (x) { return x; });
}

function spMuatMarker() {
  if (!window.SP_PO_AKTIF) {
    document.getElementById("sp-marker-daftar").innerHTML =
      '<p class="sp-info">Pilih Purchase Order dulu.</p>';
    document.getElementById("sp-marker-form").innerHTML = "";
    return;
  }
  document.getElementById("sp-marker-daftar").innerHTML = spMuatHtml_("Memuat...");
  const urutMuat = spMuatMulai_("spMuatMarker");   // v343 (PF-3)
  // v343 (PF-3): SATU nilai PO untuk permintaan DAN cap SP_MARKER_PO -- kalau
  // keduanya membaca SP_PO_AKTIF sendiri-sendiri, mereka bisa berbeda tepat
  // pada kejadian yang sedang dijaga.
  const idPoMinta = window.SP_PO_AKTIF;
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "getMarkerPO",
      idPurchaseOrder: idPoMinta })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (spMuatBasi_("spMuatMarker", urutMuat)) return;   // v343 (PF-3): jawaban basi
    if (!d || !d.success) throw new Error((d && d.error) || "Gagal memuat marker.");
    window.SP_MARKER = d.marker || [];
    window.SP_MARKER_PO = idPoMinta;   // v343 (PF-3): daftar marker tahu PO-nya sendiri
    window.SP_PO_SIZE = d.sizeTersedia || [];
    window.SP_PO_WARNA = d.warna || [];
    window.SP_PO_ITEM = d.item || {};
    window.SP_PO_DAFTAR_ITEM = d.daftarItem || [];
    window.SP_PO_KAIN = d.jenisKain || [];
    spRenderMarker_();
  })
  .catch(function (e) {
    if (spMuatBasi_("spMuatMarker", urutMuat)) return;   // v343 (PF-3): jawaban basi
    document.getElementById("sp-marker-daftar").innerHTML =
      '<p class="sp-info">' + spEsc_(spPesanGalat_(e, "Muat daftar marker")) + '</p>';
  });
}

/* ============================================================
 * BATAL MASSAL MARKER (v323, butuh gs >= @365)
 * ============================================================
 * Femri minta fitur HAPUS marker usang berikut lampiran gambar dan .plt-nya. Diukur dulu, dan
 * pengukurannya menjawab lain:
 *
 *   Dari 71 marker usang (68 Batal + 3 Digantikan): 65 berkas Drive-nya DIPAKAI BERSAMA marker
 *   penggantinya -- form revisi terisi dari marker asal TERMASUK URL lampirannya, lalu
 *   simpanMarker_ menggabungnya. 3 dipakai gelaran aktif. Hanya 5 yang lolos semua saringan, dan
 *   kelimanya tanpa lampiran sama sekali. Jadi "hapus berikut lampiran" hari ini akan menghapus
 *   5 baris dan 0 berkas, sambil membawa risiko mematikan gambar milik marker yang MASIH dipakai.
 *   Folder Lampiran Marker 472 berkas / 60,8 MB; yang benar-benar yatim cuma 20 berkas / 1,3 MB.
 *
 * Dan yang menentukan: daftar ini memang SUDAH menyembunyikan Batal & Digantikan sejak @340. Jadi
 * tombol Batal sudah memberi hasil yang dicari -- yang kurang cuma cara melakukannya sekaligus.
 * Abelia/Dress sendiri memegang 27 marker aktif yang NOL dipakai gelaran (sisa tiga generasi
 * rancangan); lewat tombol satuan itu 27 klik dan 27 permintaan.
 *
 * Marker yang dipakai gelaran aktif TIDAK bisa dicentang, dan alasannya tertulis di barisnya --
 * `dipakaiGelaran` datang dari getMarkerPO_ (@365). Memberi tahu SEBELUM dicoba, bukan menolak
 * sesudah dikirim: 145 dari 233 marker aktif memang sedang dipakai produksi, jadi penolakan itu
 * keadaan biasa, bukan kejadian langka.
 */
function spMkbTerpilih_() {
  const out = [];
  document.querySelectorAll(".sp-mkb-pilih").forEach(function (cb) {
    if (cb.checked && !cb.disabled) out.push(cb.dataset.id);
  });
  return out;
}

/** Setiap perubahan pilihan membatalkan pratinjau -- alasan yang sama dengan spMkxUbah_. */
function spMkbUbah_() {
  const n = spMkbTerpilih_().length;
  const b = document.getElementById("sp-mkb-tombol");
  if (b) {
    b.textContent = n ? "Batalkan " + n + " marker terpilih" : "Belum ada yang dipilih";
    b.disabled = !n;
  }
  const w = document.getElementById("sp-mkb-pratinjau");
  if (w && w.innerHTML) w.innerHTML = "";
  const bar = document.getElementById("sp-mkb-bar");
  if (bar) bar.classList.toggle("sp-mkb-aktif", n > 0);
}

function spMkbPilihSemua(el) {
  const nyala = !!(el && el.checked);
  document.querySelectorAll(".sp-mkb-pilih").forEach(function (cb) {
    if (!cb.disabled) cb.checked = nyala;
  });
  spMkbUbah_();
}

function spMkbPratinjau() {
  const ids = spMkbTerpilih_();
  const wadah = document.getElementById("sp-mkb-pratinjau");
  if (!wadah) return;
  if (!ids.length) { wadah.innerHTML = ""; return; }
  const peta = {};
  (window.SP_MARKER || []).forEach(function (m) { peta[m.idMarker] = m; });
  wadah.innerHTML =
    '<div class="sp-mkb-kotak">' +
      '<h5>Periksa dulu &#8212; ' + ids.length + ' marker akan dibatalkan</h5>' +
      '<p class="sp-info">Barisnya <b>tidak dihapus</b> dan lampirannya <b>tidak disentuh</b>: ' +
        'statusnya jadi Batal, dan daftar ini memang tidak menampilkan yang berstatus Batal. ' +
        'Kalau ternyata salah pilih, marker itu masih ada di sheet.</p>' +
      '<ul class="sp-mkb-daftar">' +
        ids.map(function (id) {
          const m = peta[id] || {};
          return "<li><b>" + spEsc_(m.kodeMarker || id) + "</b> &#183; " +
            spEsc_(m.style || "semua style") + " &#183; " + spEsc_(m.idMarker || id) + "</li>";
        }).join("") +
      '</ul>' +
      '<div class="sp-mkb-status" id="sp-mkb-status"></div>' +
      '<button class="sp-simpan-btn" onclick="spMkbBatalkan(this)" type="button">Ya, batalkan ' +
        ids.length + ' marker</button>' +
    '</div>';
}

/**
 * Satu permintaan untuk seluruh rombongan -- kebalikan dari panel matriks, yang mengirim per baris
 * karena lampirannya besar. Di sini tidak ada lampiran sama sekali, jadi satu permintaan berarti
 * satu lock dan satu penyisiran gelaran.
 */
function spMkbBatalkan(btn) {
  const ids = spMkbTerpilih_();
  if (!ids.length) return;
  const st = document.getElementById("sp-mkb-status");
  if (btn) { btn.disabled = true; btn.textContent = "Membatalkan..."; }
  if (st) st.textContent = "Mengirim " + ids.length + " marker...";
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "batalkanMarkerMassal",
      payload: { idMarker: ids } })
  })
  .then(function (r) { return r.text(); }, spTandaiJaringan_)
  .then(function (t) {
    let d = null;
    try { d = JSON.parse(t); } catch (e) {
      throw new Error("Sesi login sepertinya sudah habis. Muat ulang halaman ini, lalu coba lagi.");
    }
    if (!d || !d.success) throw new Error((d && d.error) || "Gagal membatalkan.");
    const tolak = (d.hasil || []).filter(function (x) { return x.keadaan === "tolak"; });
    if (!tolak.length) {
      alert(d.nBatal + " marker dibatalkan" + (d.nSudah ? " (" + d.nSudah + " memang sudah tidak aktif)" : "") + ".");
      spMuatMarker();
      return;
    }
    // Sebagian ditolak -> daftar TIDAK disegarkan otomatis. Menyegarkannya menghapus panel
    // beserta sebab penolakan yang justru perlu dibaca.
    //
    // Yang BERHASIL dicentang-lepas dulu, supaya "Coba lagi yang tersisa" benar-benar hanya
    // mengirim yang tersisa. Server memang idempoten (yang sudah Batal dijawab "sudah", bukan
    // galat), jadi ini bukan soal keamanan -- tapi ringkasan berikutnya yang berbunyi
    // "0 dibatalkan, 5 sudah, 1 ditolak" membuat orang mengira ada yang gagal.
    (d.hasil || []).forEach(function (x) {
      if (x.keadaan === "tolak") return;
      const cb = document.querySelector('.sp-mkb-pilih[data-id="' + x.idMarker + '"]');
      if (cb) cb.checked = false;
    });
    if (st) {
      st.innerHTML = '<b>' + d.nBatal + ' dibatalkan, ' + tolak.length + ' ditolak.</b>' +
        '<ul class="sp-mkb-tolak">' + tolak.map(function (x) {
          const m = (window.SP_MARKER || []).filter(function (y) { return y.idMarker === x.idMarker; })[0];
          return "<li><b>" + spEsc_((m && m.kodeMarker) || x.idMarker) + "</b>: " + spEsc_(x.pesan) + "</li>";
        }).join("") + "</ul>" +
        '<p class="sp-info">Tekan Segarkan kalau sudah selesai membaca.</p>' +
        '<button class="sp-btn-kecil" onclick="spMuatMarker()" type="button">Segarkan daftar</button>';
    }
    if (btn) { btn.disabled = false; btn.textContent = "Coba lagi yang tersisa"; }
  })
  .catch(function (e) {
    if (st) st.innerHTML = '<span class="sp-mkb-galat">' + spEsc_(spPesanGalat_(e, "Pembatalan marker massal")) + '</span>';
    if (btn) { btn.disabled = false; btn.textContent = "Coba lagi"; }
  });
}

function spRenderMarker_() {
  const daftar = window.SP_MARKER || [];
  const wadah = document.getElementById("sp-marker-daftar");

  wadah.innerHTML = daftar.length
    // v323: bar Batal massal DI ATAS tabel, dan kolom centang paling kiri. Ditaruh di dalam
    // cabang "ada marker" -- kalau daftarnya kosong, bar tanpa apa pun untuk dipilih cuma perabot.
    ? '<div class="sp-mkb-bar" id="sp-mkb-bar">' +
          '<label class="sp-mkb-semua"><input onchange="spMkbPilihSemua(this)" type="checkbox"/> ' +
            'Pilih semua yang bisa dibatalkan</label>' +
          '<button class="sp-mkb-tombol" id="sp-mkb-tombol" onclick="spMkbPratinjau()" ' +
            'type="button" disabled="disabled">Belum ada yang dipilih</button>' +
        '</div>' +
        '<div id="sp-mkb-pratinjau"></div>' +
        '<div class="sp-tabelwrap sp-tabelwrap-kartu"><table class="sp-tabel sp-tabel-kartu"><thead><tr>' +
        '<th class="sp-mkb-th"></th>' +
        '<th>Kode</th><th>Style</th><th>Layout</th><th>Lebar (cm)</th><th>Panjang</th><th>Allow</th>' +
        '<th>Susunan</th><th>Pcs/lapis</th><th>Komponen</th><th>Status</th><th></th></tr></thead><tbody>' +
        daftar.map(function (m) {
          const susun = Object.keys(m.susunanSize || {})
            .map(function (sz) { return sz + ":" + m.susunanSize[sz]; }).join(" ");
          const layout = spPecahUrl_(m.urlLayout);
          const berkas = spPecahUrl_(m.urlFileMarker);
          // data-label dipakai CSS di layar sempit: tabel berubah jadi kartu,
          // dan tiap sel memakai label ini sebagai judulnya. Tanpa itu, 9 kolom
          // dipaksa muat di layar HP dan kode marker terpotong huruf per huruf.
          // Terkunci = milik PO lain (warisan) atau sedang dipakai gelaran aktif. Alasannya
          // ditulis di barisnya, bukan disembunyikan di balik kotak yang mati tanpa keterangan.
          const terkunci = m.warisan || Number(m.dipakaiGelaran) > 0;
          return '<tr' + (terkunci ? ' class="sp-mkb-terkunci"' : "") + '>' +
            '<td class="sp-mkb-td" data-label="">' +
              '<input class="sp-mkb-pilih" data-id="' + spEsc_(m.idMarker) + '" ' +
                'onchange="spMkbUbah_()" type="checkbox"' + (terkunci ? ' disabled="disabled"' : "") + '/>' +
            '</td>' +
            '<td data-label="Kode"><b>' + spEsc_(m.kodeMarker || "-") + '</b>' +
              (m.warisan ? '<div class="sp-sub" style="color:var(--gold,#C8964A)">dari ' +
                spEsc_(m.poAsal) + '</div>' : '') + '</td>' +
            '<td data-label="Style">' + (m.style
              ? spEsc_(m.style)
              : '<span class="sp-mk-semua">semua style</span>') + '</td>' +
            '<td class="sp-td-layout" data-label="Layout">' +
              (layout.length ? layout.map(spThumbMarker_).join("") : '<span class="sp-kosong">&#183;</span>') +
              (berkas.length ? '<div class="sp-file-list">' +
                berkas.map(spTautanFile_).join("") + '</div>' : '') +
            '</td>' +
            '<td data-label="Lebar kain">' + (m.lebarKain || "-") + ' cm</td>' +
            '<td data-label="Panjang">' + m.panjangMarker + " " + spEsc_(m.satuanPanjang) + '</td>' +
            '<td data-label="Allowance">' + (m.allowancePerLapis !== undefined ? m.allowancePerLapis : "-") + '</td>' +
            '<td data-label="Susunan">' + spEsc_(susun || "-") + '</td>' +
            '<td data-label="Pcs/lapis"><b>' + m.pcsPerLapis + '</b></td>' +
            '<td data-label="Komponen">' + (m.komponen
              ? spEsc_(m.komponen)
              : '<span class="sp-kosong">semua panel</span>') + '</td>' +
            '<td data-label="Status">' + spEsc_(m.status) +
              (m.idMarkerAsal ? ' <small>(revisi)</small>' : '') +
              // v323: kenapa baris ini tidak bisa dicentang. 145 dari 233 marker aktif memang
              // sedang dipakai produksi, jadi ini keadaan biasa -- bukan kejadian langka yang
              // cukup dijelaskan lewat pesan penolakan sesudah dikirim.
              (Number(m.dipakaiGelaran) > 0
                ? '<div class="sp-mkb-kunci">dipakai ' + m.dipakaiGelaran + ' gelaran</div>' : '') +
            '</td>' +
            '<td class="sp-td-aksi" data-label="">' +
              (m.warisan
                ? '<span class="sp-sub">kelola dari PO asalnya</span>'
                : '<button class="sp-btn-kecil" data-id="' + spEsc_(m.idMarker) +
                  '" onclick="spRevisiMarker(this.dataset.id)" type="button">Revisi</button> ' +
                  // v323: tombol satuan ikut mati kalau markernya dipakai gelaran aktif. Kotak
                  // centang massal sudah mati untuk baris yang sama; menyisakan tombol hidup di
                  // sebelahnya untuk aksi yang PERSIS sama berarti menawarkan jalan yang sudah
                  // kita tahu akan ditolak server -- dan penolakannya baru terbaca sesudah
                  // permintaannya terkirim.
                  '<button class="sp-btn-kecil" data-id="' + spEsc_(m.idMarker) + '"' +
                  (Number(m.dipakaiGelaran) > 0
                    ? ' disabled="disabled" title="Dipakai ' + m.dipakaiGelaran +
                      ' gelaran aktif. Batalkan dulu gelarannya."'
                    : '') +
                  ' onclick="spBatalMarker(this.dataset.id)" type="button">Batal</button>') + '</td></tr>';
        }).join("") +
      '</tbody></table></div>'
    : '<p class="sp-info">Belum ada marker untuk PO ini.</p>';

  spRenderFormMarker_(null);
  spMkbUbah_();
}

/**
 * Form marker. Susunan size memakai input ANGKA PER SIZE, bukan teks "S:1".
 * Format teks pernah diisi "S" saja tanpa jumlah -- sistem menerimanya diam-diam
 * dan pcs per lapis jadi 0, yang membuat seluruh output gelaran nol tanpa ada
 * yang tahu sebabnya.
 */
/**
 * Item yang sedang dipilih di form Gelaran.
 *
 * Membaca dropdown kalau ada. Kalau tidak ada -- yaitu SAAT form sedang
 * dibangun ulang, ketika dropdown lama sudah terhapus dan yang baru belum
 * jadi -- dipakai indeks yang diingat.
 *
 * Tanpa ingatan itu, memilih style kedua tidak pernah bertahan: onchange
 * memicu render ulang, render ulang membuat dropdown baru tanpa `selected`,
 * dan browser kembali ke indeks 0. Akibatnya bukan cuma layar yang balik --
 * saat Simpan ditekan, nilai yang terbaca juga indeks 0, jadi potongan Short
 * Sleeve tercatat sebagai Long Sleeve.
 */
function spItemGelaranTerpilih_() {
  const daftar = window.SP_PO_DAFTAR_ITEM || [];
  const sel = document.getElementById("sp-gl-item");
  if (sel && daftar[Number(sel.value)]) return daftar[Number(sel.value)];
  const ingat = Number(window.SP_GL_ITEM_IDX);
  if (daftar[ingat]) return daftar[ingat];
  return daftar[0] || window.SP_PO_ITEM || {};
}

/** Indeks item terpilih, sudah dijaga tetap di dalam rentang daftar. */
function spItemGelaranIdx_() {
  const daftar = window.SP_PO_DAFTAR_ITEM || [];
  const ingat = Number(window.SP_GL_ITEM_IDX);
  return daftar[ingat] ? ingat : 0;
}

/**
 * Dipanggil saat dropdown Item diubah. Simpan pilihannya DULU, baru render
 * ulang -- urutan ini yang membuat pilihannya bertahan.
 */
/**
 * Marker digambar untuk kain tertentu -- kalau marker yang dipilih membawa
 * jenis kainnya (kolom Jenis Kain di SD Marker: dideklarasikan saat marker
 * dibuat sejak v91, atau dipelajari dari gelaran pertama), dropdown kain
 * MEWARISINYA. Nilainya tetap bisa diganti manual: pewarisan mengisi, tidak
 * mengunci -- marker lama tanpa kain dan kain pengganti darurat tetap jalan.
 * "(tanpa marker)" atau marker tanpa data kain: dropdown dibiarkan.
 */
/**
 * Kartu "Semua Marker Terdaftar" di tab Marker -- daftar lintas PO.
 * Lahir dari kejadian tim marker (Agu 2026): input beberapa marker, re-login,
 * PO tidak ketemu di picker (picker menyaring order Selesai), dan tidak ada
 * cara memastikan markernya masuk / salah kamar selain menebak nomor PO.
 * Wadahnya dibuat lewat JS (bukan template) supaya tidak menambah beban
 * rilis template; dimuat sekali per sesi, tombol Segarkan untuk memuat ulang.
 */
function spMuatSemuaMarker_(paksa) {
  const panel = document.getElementById("sp-panel-marker");
  if (!panel) return;
  let wadah = document.getElementById("sp-marker-semua");
  if (!wadah) {
    wadah = document.createElement("div");
    wadah.id = "sp-marker-semua";
    wadah.className = "sp-kartu";
    panel.appendChild(wadah);
  }
  // Gaya kartu ini disuntik sekali dari sini (bukan template) supaya rilisnya
  // cukup satu file. Daftarnya ratusan baris dan terus tumbuh: tanpa batas
  // tinggi, kartu ini menelan seluruh halaman. Kepala tabel dibuat sticky --
  // sticky DI DALAM wadah ber-overflow aman; yang berbahaya cuma
  // overflow-x:hidden di body (pelajaran lama).
  if (!document.getElementById("sp-marker-semua-css")) {
    const st = document.createElement("style");
    st.id = "sp-marker-semua-css";
    st.textContent =
      "#sp-marker-semua .sp-tabelwrap{max-height:60vh;overflow:auto;" +
        "border:1px solid var(--line,#E5E0D6);border-radius:10px}" +
      "#sp-marker-semua .sp-tabel thead th{position:sticky;top:0;" +
        "background:var(--cream,#F9F7F2);z-index:2;" +
        "box-shadow:0 1px 0 var(--line,#E5E0D6)}";
    document.head.appendChild(st);
  }
  if (window.SP_SEMUA_MARKER && !paksa) { spRenderSemuaMarker_(); return; }
  wadah.innerHTML = spMuatHtml_("Memuat daftar semua marker...");

  const urutMuat = spMuatMulai_("spMuatSemuaMarker_");   // v343 (PF-3)
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "getDaftarSemuaMarker" })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (spMuatBasi_("spMuatSemuaMarker_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    if (!d || d.error) {
      wadah.innerHTML = '<p class="sp-pesan sp-galat">' +
        rjdEscapeHtml_((d && d.error) || "Gagal memuat daftar marker.") + '</p>';
      return;
    }
    window.SP_SEMUA_MARKER = d;
    spRenderSemuaMarker_();
  })
  .catch(function (e) {
    if (spMuatBasi_("spMuatSemuaMarker_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    wadah.innerHTML = '<p class="sp-pesan sp-galat">' + spEsc_(spPesanGalat_(e, "Muat daftar marker")) + '</p>';
  });
}

function spRenderSemuaMarker_() {
  const wadah = document.getElementById("sp-marker-semua");
  const d = window.SP_SEMUA_MARKER;
  if (!wadah || !d) return;

  // KERANGKA (judul + kotak cari + tombol + wadah hasil) dibangun SEKALI.
  // Versi pertama menulis ulang seluruh kartu di tiap ketikan -- kotak cari
  // ikut dihancurkan-dibuat-ulang, nilainya selamat tapi FOKUS KURSOR mati:
  // mengetik "furing" butuh enam klik, satu per huruf. Sekarang mengetik
  // hanya merender ulang #sp-semua-hasil; kotaknya tidak pernah disentuh.
  if (!document.getElementById("sp-semua-hasil")) {
    wadah.innerHTML = '<div class="sp-lbl">Semua Marker Terdaftar</div>' +
      '<p class="sp-info">Lintas PO, terbaru di atas' +
      (d.total > (d.marker || []).length
        ? ' &#8212; menampilkan ' + d.marker.length + ' terbaru dari ' + d.total + ' total'
        : ' &#8212; ' + (d.marker || []).length + ' marker') +
      '. Ketik untuk mencari: kode, artikel, PO, kain, atau nama pembuat. ' +
      'Kalau ada yang <b>salah kamar</b> (nempel di PO yang keliru), betulkan ' +
      'kolom ID Purchase Order barisnya di SD Marker &#8212; selama belum ' +
      'dipakai gelaran, itu satu sel saja.</p>' +
      '<input id="sp-semua-cari" oninput="spRenderSemuaMarker_()" ' +
        'placeholder="cari: furing / Sienna / 260725 / nama pembuat" type="text"/> ' +
      '<button class="sp-btn-kecil" onclick="spMuatSemuaMarker_(true)" type="button">Segarkan</button>' +
      '<div id="sp-semua-hasil"></div>';
  }

  const q = ((document.getElementById("sp-semua-cari") || {}).value || "")
    .trim().toLowerCase();
  const baris = (d.marker || []).filter(function (m) {
    if (!q) return true;
    return [m.idMarker, m.idPurchaseOrder, m.brand, m.artikel, m.style,
      m.kodeMarker, m.jenisKain, m.komponen, m.dibuatOleh]
      .join(" ").toLowerCase().indexOf(q) !== -1;
  });

  let html = "";
  if (q) {
    html += '<p class="sp-info">' + baris.length + ' marker cocok dengan "' +
      rjdEscapeHtml_(q) + '".</p>';
  }
  if (!baris.length) {
    html += '<p class="sp-info">Tidak ada marker yang cocok dengan pencarian.</p>';
  } else {
    // sp-tabel-kartu: pola mobile yang SUDAH ADA di CSS -- di bawah 760px
    // tabel berubah jadi kartu label-nilai (data-label tiap sel).
    html += '<div class="sp-tabelwrap sp-tabelwrap-kartu">' +
      '<table class="sp-tabel sp-tabel-kartu"><thead><tr>' +
      '<th>Tanggal</th><th>Kode</th><th>PO</th><th>Artikel &#183; Style</th>' +
      '<th>Kain</th><th>Pcs/Lapis</th><th>Oleh</th><th>Status</th>' +
      '</tr></thead><tbody>' +
      baris.map(function (m) {
        return '<tr>' +
          '<td data-label="Tanggal">' + rjdEscapeHtml_(m.tanggal || "-") + '</td>' +
          '<td data-label="Kode"><b>' + rjdEscapeHtml_(m.kodeMarker || m.idMarker) + '</b>' +
            (m.komponen ? '<div class="sp-sub">' + rjdEscapeHtml_(m.komponen) + '</div>' : '') + '</td>' +
          '<td data-label="PO">' + rjdEscapeHtml_(m.idPurchaseOrder || "-") + '</td>' +
          '<td data-label="Artikel">' + rjdEscapeHtml_([m.artikel, m.style]
            .filter(function (x) { return x; }).join(" \u00b7 ")) + '</td>' +
          '<td data-label="Kain">' + rjdEscapeHtml_(m.jenisKain || "-") + '</td>' +
          '<td data-label="Pcs/Lapis">' + (m.pcsPerLapis || "-") + '</td>' +
          '<td data-label="Oleh">' + rjdEscapeHtml_((m.dibuatOleh || "").split("@")[0]) + '</td>' +
          '<td data-label="Status">' + rjdEscapeHtml_(m.status || "-") + '</td>' +
        '</tr>';
      }).join("") +
      '</tbody></table></div>';
  }
  document.getElementById("sp-semua-hasil").innerHTML = html;
}

function spMarkerGelaranGanti_() {
  const sel = document.getElementById("sp-gl-marker");
  const opt = sel && sel.options ? sel.options[sel.selectedIndex] : null;
  const kain = opt && opt.dataset ? String(opt.dataset.kain || "").trim() : "";
  if (kain) {
    const k = document.getElementById("sp-gl-kain");
    if (k) {
      if (k.tagName === "SELECT") {
        let ada = false;
        for (let i2 = 0; i2 < k.options.length; i2++) {
          if (k.options[i2].value === kain) { ada = true; break; }
        }
        if (!ada) {
          const o = document.createElement("option");
          o.value = kain; o.textContent = kain;
          k.appendChild(o);
        }
      }
      k.value = kain;
    }
  }
  spHitungGelaran_();
}

function spGantiItemGelaran_(nilai) {
  window.SP_GL_ITEM_IDX = Number(nilai) || 0;
  spRenderFormGelaran_();
}

/** Daftar item PO. Dipakai form Marker dan form Gelaran. */
function spDaftarItemPO_() {
  return window.SP_PO_DAFTAR_ITEM || [];
}

/* ============================================================
 * MATRIKS MARKER -- input banyak marker sekaligus (v322)
 * ============================================================
 * Bentuk kerja yang SEBENARNYA, diukur 10 Sep 2026 atas 236 marker aktif:
 *
 *   217 dari 236 (92%) susunan size-nya SATU size saja; 170 di antaranya satu pola. Kode marker
 *   mengikuti pola "<kain/warna> - <size>": "Motif - S > Motif - M > Motif - L > ..." lalu
 *   "White - S > White - M > ...". Jadi marker bukan DAFTAR, melainkan MATRIKS kain x size.
 *
 *   Dalam satu grup berawalan kode sama (44 grup, 193 marker):
 *     allowance konstan 44 dari 44 | lebar 43 dari 44 | komponen 43 dari 44 | jenis kain 36 dari 44
 *     PANJANG berbeda di setiap baris pada 35 dari 44 grup.
 *
 * Artinya untuk satu warna operator mengetik ulang awalan/lebar/allowance/kain/komponen 6-12 kali,
 * dan yang benar-benar berubah cuma SIZE dan PANJANG. Panel ini membalik urutannya: medan bersama
 * diisi SEKALI di atas, lalu satu baris per size yang isinya panjang saja.
 *
 * KENAPA ADA PRATINJAU, bukan langsung simpan. Dari 68 marker berstatus Batal, 47 berpola "ketik
 * ulang cepat" -- dibatalkan lalu diketik ulang dalam <= 60 menit dengan <= 3 medan berbeda. Itu
 * bukan masalah kecepatan mengetik, itu masalah kesempatan MEMERIKSA. Mempercepat penyimpanan
 * tanpa menambah pemeriksaan akan memperbanyak angka itu, bukan menguranginya. Jadi yang dipangkas
 * pengetikannya; pemeriksaannya justru ditambah satu langkah wajib.
 *
 * KENAPA SATU PERMINTAAN PER BARIS, bukan satu permintaan massal. Lampiran diukur BERBEDA di setiap
 * baris pada 41 dari 44 grup (bukan dipakai bersama), dan 227 dari 236 marker punya gambar layout.
 * Satu payload berisi 12 baris x 2 berkas melewati batas doPost. Memakai rute simpanMarker yang
 * sudah ada juga berarti TIDAK ADA rute tulis baru ke ledger: anti-kembar berjendela 300 detik dari
 * @364 membuat pengiriman ulang aman, dan baris yang gagal bisa diulang sendiri tanpa menyentuh
 * yang sudah berhasil -- baris berhasil dicentang-lepas, baris gagal tetap tercentang.
 */
/**
 * v330: panel matriks TERBUKA sebagai bawaan, form satuan dilipat di bawahnya.
 *
 * Femri, 11 Sep 2026: *"sekarang bagian form lama (marker satuan) jadi tidak diperlukan lagi,
 * bagaimana kalau form multi marker dijadikan default?"* -- dan memang: sejak v328 satu baris
 * matriks dengan satu size terisi menghasilkan marker yang persis sama dengan form satuan.
 *
 * Form satuannya TIDAK dihapus, cuma dilipat. Dua alasan: REVISI memakainya (47 dari 246 marker
 * aktif adalah baris revisi) dan ia terbuka sendiri saat merevisi; dan kalau matriks bermasalah,
 * menghapus satu-satunya jalur lain berarti tidak ada pintu masuk sama sekali.
 */
function spMkxBukaAwal_() {
  return window.SP_MKX_BUKA === undefined ? true : !!window.SP_MKX_BUKA;
}

function spMkxToggle() {
  window.SP_MKX_BUKA = !spMkxBukaAwal_();
  const isi = document.getElementById("sp-mkx-isi");
  const tg = document.getElementById("sp-mkx-toggle");
  if (isi) isi.hidden = !window.SP_MKX_BUKA;
  if (tg) tg.innerHTML = spMkxLabelToggle_();
  if (spMkxBukaAwal_()) spMkxIsiDariTerakhir_();
}

function spMkxLabelToggle_() {
  return (spMkxBukaAwal_() ? "&#9660; " : "&#9654; ") +
    "Input banyak marker sekaligus &#8212; satu baris per marker";
}

/**
 * Pola kode dari sebuah marker: "Motif - S" dengan susunan {S:1} menjadi "Motif - {size}".
 *
 * Hanya dikembalikan kalau token size benar-benar ada di EKOR kode (boleh diikuti kurung tutup
 * atau spasi). Kalau tidak, pola dibiarkan kosong -- menebak awalan pada penamaan bebas seperti
 * "Khiban Square 140" justru menanam kode yang salah di 12 baris sekaligus.
 */
function spMkxPolaDariKode_(kode, susunan) {
  const sz = Object.keys(susunan || {});
  if (sz.length !== 1) return "";
  const k = String(kode || "");
  const t = String(sz[0]);
  const p = k.toUpperCase().lastIndexOf(t.toUpperCase());
  if (p === -1) return "";
  const ekor = k.slice(p + t.length);
  if (ekor.replace(/[\s\)\]]/g, "") !== "") return "";
  return k.slice(0, p) + "{size}" + ekor;
}

/**
 * v326: kode marker memuat "panel" -> kainnya sudah terukur, allowance biasanya 0.
 *
 * Femri, 11 Sep 2026: *"tidak semua kain/motif terukur, biasanya kain/motif yang sudah terukur
 * kita menyebutnya sesuai 'panel', dan di kode marker biasanya saya tulis motif (panel)."*
 *
 * Penandanya ada di KODE MARKER, kolom yang tidak pernah dicurigai -- bukan di Jenis Kain. Itu
 * yang membuat pengukuran sebelumnya buntu: dari 47 marker berkain "Motif", 42 beralowance 0,02,
 * jadi nama kain memang tidak meramalkan apa pun.
 *
 * Diukur DUA ARAH atas 246 marker aktif (diagnosaPenandaPanel, 11 Sep 2026):
 *   kode memuat "panel": 10 | allowance 0: 10 | keduanya: 10
 *   -> 10/10 dari dua arah, tanpa satu pun pengecualian, dan kata itu tidak muncul di Jenis Kain,
 *      Komponen, maupun Catatan.
 *
 * MENYARANKAN, BUKAN MENGISI, dan itu bukan kehati-hatian basa-basi: contohnya baru 10 dan
 * semuanya dibuat dalam dua hari oleh satu orang. Kecocokan sempurna pada sampel sekecil itu
 * cukup untuk menunjuk, belum cukup untuk memutuskan sendiri. Arah sebaliknya (allowance 0 tanpa
 * kata "panel") sengaja TIDAK dijaga: sama-sama 10/10, tapi melarang orang memakai 0 untuk kain
 * yang kebetulan tidak dinamai begitu adalah aturan yang dibuat dari sepuluh baris.
 */
function spKodePanel_(kode) {
  return String(kode || "").toLowerCase().indexOf("panel") !== -1;
}

function spSaranAllowancePanelHtml_(idTombol, fnPakai) {
  return '<span class="sp-mkx-saran-teks">Kode memuat <b>panel</b> &#8212; kain terukur biasanya ' +
    'tanpa allowance. Semua 10 marker berkode "panel" di sistem ini beralowance 0.</span> ' +
    '<button class="sp-mkx-saran-btn" id="' + idTombol + '" onclick="' + fnPakai +
    '" type="button">Pakai 0</button>';
}

/**
 * {size} diganti daftar size baris itu. Untuk baris SATU size hasilnya sama persis dengan
 * sebelumnya; untuk baris gabungan, sizenya digabung dengan PEMISAH YANG DIPILIH.
 *
 * Pemisahnya ditawarkan, tidak ditebak -- alasan yang sama dengan saran bentuk pola di v324, dan
 * datanya memang terbelah: dari 16 marker multi-size yang kodenya menyebut sizenya, 9 memakai
 * spasi ("Brokat - (S M L)") dan 7 memakai titik ("Polos 1 - S.M.L.XL (badan depan)").
 */
function spMkxPemisah_() {
  const el = document.getElementById("sp-mkx-pemisah");
  const v = el ? String(el.value) : " ";
  return (v === "titik") ? "." : (v === "koma") ? ", " : " ";
}

function spMkxKode_(pola, sz) {
  const daftar = Array.isArray(sz) ? sz : [sz];
  return String(pola || "").split("{size}").join(daftar.join(spMkxPemisah_())).trim();
}

// (nisan) spMkxSaranPola_ + spMkxPakaiPola DIHAPUS: saran "tambahkan {size}" lahir saat kode dibangkitkan dari SATU pola, dan pola
// tanpa {size} berarti semua baris berkode sama. Sejak kode ditulis per baris dan awalan tanpa {size} berarti NOMOR URUT, keadaan
// yang disarankannya bukan kesalahan lagi. Kode yang benar-benar kembar ditandai per baris (sp-mkx-kembar) dan ditolak pengumpul.

function spMkxPakaiAllowanceNol() {
  const el = document.getElementById("sp-mkx-allow");
  if (!el) return;
  el.value = "0";
  spMkxUbah_();
}

/**
 * Isi medan bersama dari marker AKTIF TERAKHIR pada item yang sedang dipilih -- dan HANYA medan
 * yang masih kosong, supaya tidak pernah menimpa yang sudah diketik.
 *
 * Ketepatannya diukur pada 160 pasangan marker berurutan (PO sama, jeda <= 2 jam, bukan revisi):
 *   allowance 99% | komponen 98% | lebar 90% | jenis kain 86%
 * Jenis kain paling sering meleset -- 22 dari 160 -- dan melesetnya SENYAP: tidak ada yang salah
 * di layar, markernya cuma tercatat pada kain yang keliru. Karena itu medannya diberi penanda
 * .sp-mkx-awas dan disebut namanya di catatan, bukan diam-diam dipercaya.
 */
function spMkxIsiDariTerakhir_() {
  const it = spMkxItem_();
  const daftar = (window.SP_MARKER || []).filter(function (m) {
    if (m.warisan) return false;
    if (String(m.status || "") === "Batal") return false;
    if (!it) return true;
    if (it.style) return m.artikel === it.artikel && m.style === it.style;
    return m.artikel === it.artikel;
  });
  const m = daftar[daftar.length - 1];
  const cat = document.getElementById("sp-mkx-asal");
  const isi = function (id, nilai) {
    const el = document.getElementById(id);
    if (el && !String(el.value || "").trim() && nilai !== undefined && nilai !== null &&
        String(nilai) !== "") el.value = nilai;
  };
  if (!m) {
    // Tidak ada marker sebelumnya di item ini: allowance jatuh ke bawaan lama 0,02 -- angka yang
    // dipakai 236 dari 246 marker aktif. Diisi DI SINI, bukan di markup, supaya saat ADA marker
    // sebelumnya kotaknya masih kosong dan salinannya bisa menang.
    isi("sp-mkx-allow", "0.02");
    isi("sp-mkx-pola", "Rasio");   // Des 2026: belum ada marker di item ini -> penamaan yang dipakai sejak Nov 2026
    window.SP_MKX_ASAL = null;
    if (cat) cat.innerHTML = "";
    spMkxSegarkanKode_();
    return;
  }
  isi("sp-mkx-pola", spMkxAwalanDariKode_(m.kodeMarker, m.susunanSize));
  isi("sp-mkx-lebar", m.lebarKain);
  isi("sp-mkx-allow", m.allowancePerLapis);
  isi("sp-mkx-kain", m.jenisKain);
  isi("sp-mkx-komponen", m.komponen);
  // v325: diingat supaya panel bisa tahu kalau operator MENGGANTI kainnya tapi membiarkan
  // allowance-nya ikut marker lama. Bukan aturan "kain X -> allowance Y" -- data hidup tidak
  // mendukungnya (dari 47 marker berkain "Motif", 42 beralowance 0,02 dan hanya 5 nol) --
  // melainkan pengingat bahwa dua medan itu bergerak bersama.
  window.SP_MKX_ASAL = { kain: String(m.jenisKain || ""), allow: String(m.allowancePerLapis) };
  if (cat) {
    cat.innerHTML = 'Medan bersama disalin dari marker terakhir <b>' + spEsc_(m.kodeMarker || m.idMarker) +
      '</b>. Diukur pada 160 pasangan marker berurutan, salinan begini benar untuk allowance 99%, ' +
      'komponen 98%, lebar 90% &#8212; tapi <b>jenis kain cuma 86%</b> (meleset 22 dari 160, dan ' +
      'melesetnya tanpa tanda apa pun di layar). Periksa kotak Jenis Kain sebelum lanjut.';
  }
  spMkxSegarkanKode_();
}

/** Item terpilih di panel matriks; sejalan dengan pembacaan di spSimpanMarker. */
function spMkxItem_() {
  const daftar = spDaftarItemPO_();
  const sel = document.getElementById("sp-mkx-item");
  if (sel && sel.value === "semua") {
    const dasar = daftar[0] || window.SP_PO_ITEM || {};
    return { brand: dasar.brand, artikel: dasar.artikel, style: "" };
  }
  if (sel && daftar[Number(sel.value)]) return daftar[Number(sel.value)];
  return daftar[0] || window.SP_PO_ITEM || {};
}

/** Perbarui kolom pratayang kode di tiap baris. Dipanggil tiap pola/centang berubah. */
/* ---------- Kode marker per baris (Des 2026) ----------
 * Terukur 10 Des 2026 (diagnosaMarkerMultiSize, diagnosa-kembali-alokasi.js): sejak 1 Nov 2026, 50 dari 51 marker multi-size
 * aktif berkode "<awalan> Rasio N" ("Rasio 1", "Tunik Rasio 2", "Inner Rasio 1", "Rasio 1 Motif sama") -- bentuk yang TIDAK bisa
 * dibangkitkan Pola Kode ber-{size} (v322, dirancang saat 92% marker satu size). Jadi kodenya sekarang KOTAK ISIAN per baris:
 * terisi sendiri "<awalan> <nomor urut>", boleh diganti apa saja. Penjaganya pola spIsiKodeKain_ (v143): kotak hanya ditimpa
 * kalau KOSONG atau isinya persis yang ditaruh isian otomatis sebelumnya (data-auto) -- ketikan orang tidak pernah ditimpa.
 * Awalan yang memuat {size} tetap bekerja seperti dulu ("Motif - {size}" -> "Motif - S"). */

/** Awalan dari kode marker terakhir: "Motif - S" -> "Motif - {size}" (aturan lama), "Tunik Rasio 3" -> "Tunik Rasio",
 *  "Rasio 1 Motif sama" -> "Rasio". Penamaan bebas lain ("Khiban Square 140") TIDAK ditebak: jatuh ke "Rasio". */
function spMkxAwalanDariKode_(kode, susunan) {
  const pola = spMkxPolaDariKode_(kode, susunan);
  if (pola) return pola;
  const k = String(kode || "").trim();
  const m = /^(.*\D)\s+\d{1,2}$/.exec(k) || /^(.*?rasio)\s+\d{1,2}(\D|$)/i.exec(k);
  return m ? m[1].trim() : "Rasio";
}

/** Nomor urut pertama untuk baris baru: sesudah nomor TERBESAR yang sudah dipakai awalan ini pada item DAN jenis kain yang
 *  sama (marker aktif), termasuk baris yang baru saja tersimpan di tabel ini. Per jenis kain, karena daftar marker di form
 *  gelaran & halaman Cutting disaring per kain -- "Rasio 1" kain utama dan "Rasio 1" kain furing bukan kembar di sana. */
function spMkxNomorMulai_(awalan) {
  const a = String(awalan || "").trim().toUpperCase();
  if (!a) return 1;
  const it = spMkxItem_();
  const kain = String((document.getElementById("sp-mkx-kain") || {}).value || "").trim().toUpperCase();
  let maks = 0;
  const lihat = function (kode) {
    const k = String(kode || "").trim().toUpperCase();
    if (k.indexOf(a + " ") !== 0) return;
    const m = /^(\d{1,3})(\D|$)/.exec(k.slice(a.length + 1).trim());
    if (m) maks = Math.max(maks, Number(m[1]));
  };
  (window.SP_MARKER || []).forEach(function (m) {
    if (m.warisan || String(m.status || "") === "Batal") return;
    if (it && it.style) { if (m.artikel !== it.artikel || m.style !== it.style) return; }
    else if (it && m.artikel !== it.artikel) return;
    // Jenis Kain KOSONG = marker lama yang di Cutting per roll tampil di SEMUA kain -- ikut dihitung supaya nomornya tidak kembar di sana.
    if (kain && String(m.jenisKain || "").trim() && String(m.jenisKain || "").trim().toUpperCase() !== kain) return;
    lihat(m.kodeMarker);
  });
  document.querySelectorAll("#sp-mkx-tabel tbody tr.sp-mkx-ok .sp-mkx-kode-isi").forEach(function (i) { lihat(i.value); });
  return maks + 1;
}

/** Taruh kode otomatis di kotak baris -- HANYA kalau kotaknya kosong dan tidak sedang diketik atau isinya masih milik isian
 *  otomatis sebelumnya. data-beku = baris yang sudah pernah dikirim: kodenya tidak digeser lagi (kunci kirimannya memuat kode). */
function spMkxKodeIsiAuto_(inp, auto) {
  // Kotak beku yang DIKOSONGKAN orang (dan tidak sedang diketik) = permintaan kembali ke otomatis -- petunjuk di layar menjanjikannya.
  // Sama saja dengan mengetik kode lain di kotak beku, yang memang boleh: isian berubah, kunci kirimannya ikut baru.
  if (inp.dataset.beku === "1" && String(inp.value || "").trim() === "" && inp.dataset.ketik !== "1") delete inp.dataset.beku;
  if (inp.dataset.beku !== "1") {
    const kini = String(inp.value || "");
    // Kotak yang SEDANG diketik (data-ketik, dipasang oninput kotaknya, dilepas saat selesai) tidak diisi ulang di tengah ketikan.
    const boleh = kini.trim() === "" ? inp.dataset.ketik !== "1" : (inp.dataset.auto !== undefined && kini === inp.dataset.auto);
    if (boleh) { inp.value = auto; inp.dataset.auto = auto; }
  }
  inp.classList.toggle("sp-mkx-kode-tangan", !!String(inp.value || "").trim() && inp.value !== inp.dataset.auto);
}

/** Perbarui kode & tanda tiap baris. Dipanggil tiap isian panel berubah. */
function spMkxSegarkanKode_() {
  const pola = String((document.getElementById("sp-mkx-pola") || {}).value || "").trim();
  const pakaiSize = pola.indexOf("{size}") !== -1;
  let n = 0;
  let urut = pakaiSize ? 0 : spMkxNomorMulai_(pola);
  let adaGabungan = false;
  document.querySelectorAll("#sp-mkx-tabel tbody tr").forEach(function (tr) {
    const cb = tr.querySelector(".sp-mkx-aktif");
    const inp = tr.querySelector(".sp-mkx-kode-isi");
    const selSz = tr.querySelector(".sp-mkx-sz");
    if (!inp) return;
    const aktif = !!(cb && cb.checked);
    tr.classList.toggle("sp-mkx-mati", !aktif);
    if (aktif) n++;
    // Kolom Size TURUNAN: size mana saja yang qty-nya terisi di baris itu.
    const daftarSz = Object.keys(spMkxSusunBaris_(tr));
    if (daftarSz.length > 1) adaGabungan = true;
    if (selSz) selSz.textContent = daftarSz.join(" ") || "·";
    // Tiap baris AKTIF memakai satu nomor, diketik tangan atau tidak -- mengganti kode baris 2 tidak menggeser nomor baris 3.
    let auto = "";
    if (aktif && daftarSz.length) auto = pakaiSize ? spMkxKode_(pola, daftarSz) : (pola ? pola + " " + (urut++) : "");
    if (tr.classList.contains("sp-mkx-ok")) return;   // sudah tersimpan: kodenya catatan, bukan isian
    spMkxKodeIsiAuto_(inp, auto);
  });
  // Pemisah cuma berarti kalau kodenya memakai {size} DAN ada baris bergabung.
  const wp = document.getElementById("sp-mkx-pemisah-wadah");
  if (wp) wp.hidden = !(adaGabungan && pakaiSize);
  // Kode KEMBAR antarbaris ditandai di tabelnya sendiri (v324). Kotak kosong bukan kembar (v329).
  const hitung = {};
  const kunci = function (tr) {
    const cb = tr.querySelector(".sp-mkx-aktif");
    if (!cb || !cb.checked) return "";
    return String((tr.querySelector(".sp-mkx-kode-isi") || {}).value || "").trim().toUpperCase();
  };
  document.querySelectorAll("#sp-mkx-tabel tbody tr").forEach(function (tr) { const k = kunci(tr); if (k) hitung[k] = (hitung[k] || 0) + 1; });
  document.querySelectorAll("#sp-mkx-tabel tbody tr").forEach(function (tr) {
    const sel = tr.querySelector(".sp-mkx-kode");
    if (sel) sel.classList.toggle("sp-mkx-kembar", hitung[kunci(tr)] > 1);
  });
  spMkxAwasAllowance_();
  const b = document.getElementById("sp-mkx-tombol");
  if (b) {
    b.textContent = n ? "Pratinjau " + n + " marker" : "Pilih minimal satu baris";
    b.disabled = !n;
  }
}

/**
 * Setiap perubahan di dalam panel MEMBATALKAN pratinjau.
 *
 * Tanpa ini gerbangnya bocor secara halus: pratinjau memperlihatkan keadaan SEBELUM perubahan,
 * sementara tombol di bawahnya mengirim keadaan SESUDAH. Janji gerbang ini adalah "yang dilihat
 * sama dengan yang tersimpan"; melanggarnya diam-diam lebih buruk daripada tidak punya gerbang,
 * karena orang berhenti memeriksa justru sesudah percaya. Aturan yang sama sudah berlaku untuk
 * seluruh frontend: snapshot tidak boleh tampil sesudah keadaannya berubah.
 *
 * Dipasang SEKALI di wadah panel, bukan di tiap kotak -- input dan change menggelembung, jadi
 * kotak yang ditambahkan nanti ikut terjaga tanpa perlu diingat.
 */
function spMkxUbah_() {
  const w = document.getElementById("sp-mkx-pratinjau");
  if (w && w.innerHTML) w.innerHTML = "";
  spMkxSegarkanKode_();
}

/**
 * v325: Jenis Kain diganti, tapi Allowance masih persis milik marker yang disalin.
 *
 * Sampai 10 Sep 2026 allowance praktis konstanta: 236 dari 246 marker aktif 0,02. Sejak 11 Sep
 * ia berhenti konstan -- Femri memakai 0 untuk kain yang sudah terukur mengikuti panel motifnya.
 * Sejak itu, menyalin allowance dari marker sebelumnya benar SELAMA kainnya sama, dan menjadi
 * salah tepat pada saat kainnya berganti. Diukur: dari 160 pasangan marker berurutan, kainnya
 * berganti 32 kali.
 *
 * Sengaja TIDAK menebak nilainya. Aturan "motif -> 0" akan salah 42 kali dari 47 di data hidup;
 * yang benar cuma bisa dikatakan orang yang memegang kainnya. Jadi panel menunjuk, bukan mengisi.
 */
function spMkxAwasAllowance_() {
  const asal = window.SP_MKX_ASAL;
  const elK = document.getElementById("sp-mkx-kain");
  const elA = document.getElementById("sp-mkx-allow");
  const elP = document.getElementById("sp-mkx-pola");
  const wadah = document.getElementById("sp-mkx-awas-allow");
  if (!elA || !wadah) return;
  const lbl = elA.parentNode;
  const rapi = function (x) { return String(x || "").trim().toLowerCase(); };
  // v326: penanda "panel" didahulukan -- ia menyebut nilai yang SEHARUSNYA, sedangkan peringatan
  // ganti-kain cuma menyebut bahwa sesuatu perlu diperiksa. Menampilkan keduanya sekaligus
  // membuat yang lebih berguna tenggelam.
  if (spKodePanel_(elP && elP.value) && spParseDesimal_(elA.value) !== 0) {
    if (lbl) lbl.classList.add("sp-mkx-awas");
    wadah.innerHTML = spSaranAllowancePanelHtml_("sp-mkx-panel-nol", "spMkxPakaiAllowanceNol()");
    return;
  }
  const ganti = !!(asal && elK && rapi(elK.value) !== rapi(asal.kain) &&
    rapi(elA.value) === rapi(asal.allow));
  if (lbl) lbl.classList.toggle("sp-mkx-awas", ganti);
  wadah.innerHTML = ganti
    ? "Jenis Kain diganti jadi <b>" + spEsc_(String(elK.value || "").trim() || "(kosong)") +
      "</b>, tapi Allowance masih <b>" + spEsc_(String(elA.value || "").trim() || "(kosong)") +
      "</b> &#8212; ikut marker sebelumnya (" + spEsc_(asal.kain || "(kosong)") + "). " +
      "Periksa: allowance bisa berbeda per jenis kain."
    : "";
}

/**
 * Baca grid jadi daftar baris siap kirim. Galat menyebut SIZE-nya, bukan cuma "ada yang kosong" --
 * pesan tanpa identitas tidak bisa ditindaklanjuti pada grid berisi 12 baris.
 */
function spMkxKumpulkan_() {
  const galat = [];
  const baris = [];
  // @P18-C WJ-4: lebar & allowance medan BERSAMA -- divalidasi di sini supaya pratinjau menyebutnya sebelum Simpan.
  const lebarTeks = (document.getElementById("sp-mkx-lebar") || {}).value || "";
  const allowTeks = (document.getElementById("sp-mkx-allow") || {}).value || "";
  const gLebar = spGalatDesimal_("Lebar kain", lebarTeks, SP_BATAS_DESIMAL.lebar, "cm");
  const gAllow = spGalatDesimal_("Allowance per lapis", allowTeks, SP_BATAS_DESIMAL.allowance, "m");
  if (gLebar) galat.push(gLebar);
  if (gAllow) galat.push(gAllow);
  const pola = (document.getElementById("sp-mkx-pola") || {}).value || "";
  const trs = [];
  document.querySelectorAll("#sp-mkx-tabel tbody tr").forEach(function (tr) { trs.push(tr); });
  const dipakai = {};
  const bentrok = [];
  trs.forEach(function (tr) {
    const cb = tr.querySelector(".sp-mkx-aktif");
    if (!cb || !cb.checked) return;
    const susun = spMkxSusunBaris_(tr);
    const daftarSz = Object.keys(susun);
    const sz = daftarSz.join(" ") || "(kosong)";
    const panjangTeks = String((tr.querySelector(".sp-mkx-panjang") || {}).value || "").trim();
    const panjang = spParseDesimal_(panjangTeks);   // @P18-C WJ-4
    const elKode = tr.querySelector(".sp-mkx-kode-isi");
    const kode = daftarSz.length ? String((elKode && elKode.value) || "").trim() : "";
    if (!daftarSz.length) {
      galat.push("Baris ke-" + (baris.length + 1) + ": belum ada size yang diisi pola/lapisnya. " +
        "Isi minimal satu kotak di kolom Pola/lapis, atau lepas centangnya.");
    } else {
      if (!kode) galat.push("Size " + sz + ": kode marker kosong. Isi kotak kodenya, atau isi Awalan kode di atas.");
      const gPanjang = spGalatDesimal_("Size " + sz + ": panjang marker", panjangTeks, SP_BATAS_DESIMAL.panjangMarker, "m");
      if (gPanjang) galat.push(gPanjang);
      else if (!(panjang > 0)) galat.push("Size " + sz + ": panjang marker belum diisi.");
    }
    // Dua size yang menghasilkan kode SAMA berarti pola tidak memuat {size}: baris kedua dan
    // seterusnya akan ditolak server sebagai kembar. Dikumpulkan dulu, dilaporkan SEKALI di bawah.
    //
    // Versi pertama (v322) mengeluh per PASANGAN: memilih empat size menghasilkan tiga baris galat
    // yang mengulang fakta yang sama dan tidak satu pun bisa ditindaklanjuti. Satu sebab = satu
    // pesan; yang perlu diketahui operator adalah "polanya kurang {size}", bukan pasangan mana
    // saja yang bentrok.
    // Kode KOSONG bukan kode kembar. Sampai v329 baris berkode kosong (Pola Kode belum diisi)
    // saling dianggap kembar dan SEMUA barisnya ditandai merah "(kembar)" -- peringatan yang
    // muncul sebelum orang sempat mengetik apa pun, dan karena itu berhenti dibaca.
    if (kode) {
      const kunciKode = kode.toUpperCase();
      if (dipakai[kunciKode]) { if (bentrok.indexOf(kode) === -1) bentrok.push(kode); }
      else dipakai[kunciKode] = sz;
    }
    // @P18-C WJ-10: SATU idPermintaan per baris, bertahan selama isinya sama -- 'Simpan ulang yang gagal' sesudah
    // jawaban hilang (berapa menit pun) dijawab server dengan marker yang sudah tercatat. Pola daftar bentangan.
    const sidikIdp = [kode, panjangTeks, JSON.stringify(susun), lebarTeks, allowTeks,
      (document.getElementById("sp-mkx-kain") || {}).value || "", (document.getElementById("sp-mkx-komponen") || {}).value || ""].join("|");
    if (!tr.dataset.idp || tr.dataset.idpSidik !== sidikIdp) { tr.dataset.idp = rjdKunciKirimBaru_(); tr.dataset.idpSidik = sidikIdp; }
    baris.push({ tr: tr, cb: cb, sz: sz, kode: kode, panjang: panjang, susun: susun, idPermintaan: tr.dataset.idp,
      catatan: String((tr.querySelector(".sp-mkx-catatan-isi") || {}).value || "").trim(),
      qty: daftarSz.reduce(function (a, k) { return a + susun[k]; }, 0),
      sudahAda: spMkxKodeSudahAda_(kode),
      elLayout: tr.querySelector(".sp-mkx-layout"), elFile: tr.querySelector(".sp-mkx-file"),
      hasil: tr.querySelector(".sp-mkx-hasil-teks") });
  });
  if (!baris.length) galat.push("Belum ada size yang dicentang.");
  if (bentrok.length) {
    galat.push("Ada baris yang kodenya sama: '" + bentrok.join("', '") + "'. Tiap marker butuh kode sendiri -- " +
      "ganti salah satunya (kotak yang dikosongkan kembali terisi nomor urut).");
  }
  return { baris: baris, galat: galat, bentrok: bentrok };
}

/**
 * Marker AKTIF di item ini yang kodenya sama persis -- PERINGATAN, bukan larangan.
 *
 * Kesalahan paling mungkin yang dilahirkan panel ini: satu warna selesai, lalu Pola Kode LUPA
 * diganti dan enam marker berikutnya lahir berkode sama dengan yang barusan. Anti-kembar @364
 * berjendela 300 detik hanya menangkapnya kalau kebetulan cepat, dan panjangnya berbeda sehingga
 * ia BUKAN kembar menurut definisi mana pun -- yang lahir adalah dua entri berkode sama dengan
 * panjang berbeda di dropdown gelaran, persis penyakit yang @340 (PK-3) sudah harus tambal.
 *
 * TIDAK dilarang, karena di data hidup pengulangan kode itu kadang DISENGAJA: LQ 4.0 punya 12
 * marker "Grey - ..." dengan 6 kode dan 12 panjang berbeda. Melarangnya akan menolak pekerjaan
 * yang sah. Jadi disebutkan saja di pratinjau, dengan ID marker yang sudah ada.
 */
function spMkxKodeSudahAda_(kode) {
  const it = spMkxItem_();
  const k = String(kode || "").trim().toUpperCase();
  if (!k) return null;
  const kainKini = String((document.getElementById("sp-mkx-kain") || {}).value || "").trim().toUpperCase();
  const sekode = (window.SP_MARKER || []).filter(function (m) {
    if (m.warisan) return false;
    if (String(m.status || "") === "Batal") return false;
    if (String(m.kodeMarker || "").trim().toUpperCase() !== k) return false;
    if (kainKini && String(m.jenisKain || "").trim() && String(m.jenisKain || "").trim().toUpperCase() !== kainKini) return false;   // kosong = semua kain
    return true;
  });
  const seitem = function (m) {
    if (it && it.style) return m.artikel === it.artikel && m.style === it.style;
    if (it) return m.artikel === it.artikel;
    return true;
  };
  const sama = sekode.filter(seitem);
  if (sama.length) return sama[sama.length - 1];
  // Des 2026 (opsi 1 Femri): item LAIN di PO & kain yang sama. Nomor urut tetap per item (keputusan), jadi "Rasio 1" item kedua
  // sah -- tapi daftar marker Cutting per roll lintas item, dan di sana keduanya berdampingan. Peringatan, bukan larangan; SALINAN
  // bertanda itemLain supaya pratinjau menyebut itemnya. Digantikan dilewati: ia tidak tampil di daftar Cutting.
  const lain = sekode.filter(function (m) { return !seitem(m) && String(m.status || "") !== "Digantikan"; });
  return lain.length ? Object.assign({}, lain[lain.length - 1], { itemLain: true }) : null;
}

/** Gerbang pratinjau. Tidak ada jalur yang melewati ini menuju penyimpanan. */
function spMkxPratinjau() {
  const info = spMkxKumpulkan_();
  const wadah = document.getElementById("sp-mkx-pratinjau");
  if (!wadah) return;
  if (info.galat.length) {
    wadah.innerHTML = '<div class="sp-mkx-galat"><b>Belum bisa disimpan:</b><ul>' +
      info.galat.map(function (g) { return "<li>" + spEsc_(g) + "</li>"; }).join("") + "</ul></div>";
    return;
  }
  const it = spMkxItem_();
  const kain = (document.getElementById("sp-mkx-kain") || {}).value || "";
  const lebar = (document.getElementById("sp-mkx-lebar") || {}).value || "";
  const allow = (document.getElementById("sp-mkx-allow") || {}).value || "";
  const komponen = (document.getElementById("sp-mkx-komponen") || {}).value || "";
  wadah.innerHTML =
    '<div class="sp-mkx-pratinjau">' +
      '<h5>Periksa dulu &#8212; ' + info.baris.length + ' marker akan dibuat</h5>' +
      '<p class="sp-info">Item <b>' + spEsc_(it.artikel || "-") +
        (it.style ? " &#183; " + spEsc_(it.style) : " &#183; semua style") + '</b> &#183; ' +
        'kain <b class="' + (kain ? "" : "sp-mkx-kosong") + '">' + spEsc_(kain || "(kosong)") + '</b> &#183; ' +
        // v325: kotak kosong dikirim apa adanya dan backend menggantinya dengan bawaan 0,02
        // (simpanMarker_). Menampilkannya "-" membuat gerbang pratinjau menjanjikan "tanpa
        // allowance" lalu menyimpan 0,02 -- persis jenis kebohongan yang gerbang ini ada untuk
        // mencegahnya.
        'lebar ' + spEsc_(lebar || "-") + ' cm &#183; allowance ' +
        (String(allow).trim() === "" ? '0,02 <span class="sp-mkx-kosong">(bawaan)</span>'
          : spEsc_(allow)) + ' &#183; ' +
        'komponen ' + spEsc_(komponen || "semua panel") + '</p>' +
      '<div class="sp-tabelwrap"><table class="sp-tabel"><thead><tr>' +
        '<th>Kode Marker</th><th>Size</th><th>Pola/lapis</th><th>Panjang</th><th>Lampiran</th>' +
      '</tr></thead><tbody>' +
      info.baris.map(function (b) {
        const nL = (b.elLayout && b.elLayout.files) ? b.elLayout.files.length : 0;
        const nF = (b.elFile && b.elFile.files) ? b.elFile.files.length : 0;
        return '<tr' + (b.sudahAda ? ' class="sp-mkx-sudah"' : "") + '>' +
          '<td><b>' + spEsc_(b.kode) + '</b>' +
          (b.sudahAda ? '<div class="sp-mkx-sudah-teks">kode ini sudah dipakai ' +
            spEsc_(b.sudahAda.idMarker) + ' (' + b.sudahAda.panjangMarker + ' m)' +
            (b.sudahAda.itemLain ? ' di item lain: ' + spEsc_([b.sudahAda.artikel, b.sudahAda.style].filter(Boolean).join(" / ") || "(tanpa nama)") : "") +
            '</div>' : "") +
          '</td><td>' + spEsc_(b.sz) + '</td>' +
          '<td>' + Object.keys(b.susun).map(function (k) {
            return spEsc_(k) + ":" + b.susun[k]; }).join(" ") + '</td><td>' + b.panjang + ' m</td>' +
          '<td>' + (nL + nF ? (nL + " gambar, " + nF + " file") :
            '<span class="sp-mkx-kosong">tidak ada</span>') + '</td></tr>';
      }).join("") +
      '</tbody></table></div>' +
      (info.baris.filter(function (b) { return b.sudahAda; }).length
        ? '<p class="sp-mkx-ingat"><b>Periksa kodenya.</b> ' +
            info.baris.filter(function (b) { return b.sudahAda; }).length +
            ' dari ' + info.baris.length + ' kode sudah dipakai marker aktif ' +
            (function (nLain, n) {
              if (!nLain) return 'di item &amp; kain ini. ';
              return (nLain === n ? 'ITEM LAIN di PO ini (kain yang sama). ' : 'di PO ini (' + nLain + ' oleh item lain, kain yang sama). ') +
                'Daftar marker di halaman Cutting per roll memuat semua item: di sana yang sekode dibedakan nama itemnya &#8212; ' +
                'beri awalan sendiri (mis. nama item) kalau ingin kodenya berbeda. ';
            })(info.baris.filter(function (b) { return b.sudahAda && b.sudahAda.itemLain; }).length, info.baris.filter(function (b) { return b.sudahAda; }).length) +
            'Kadang memang disengaja &#8212; tapi dua marker sekode tampil kembar di dropdown gelaran, ' +
            'dan tempel dari Excel di halaman Cutting tidak bisa memilih salah satunya.</p>'
        : "") +
      '<p class="sp-info">Disimpan satu per satu, bukan sekaligus &#8212; kalau ada yang gagal, ' +
        'baris lain tetap tersimpan dan yang gagal bisa diulang tanpa membuat kembar.</p>' +
      '<div class="sp-mkx-status" id="sp-mkx-status"></div>' +
      '<button class="sp-simpan-btn" onclick="spMkxSimpan(this)" type="button">Simpan ' +
        info.baris.length + ' marker</button>' +
    '</div>';
}

function spMkxKirim_(payload) {
  return fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "simpanMarker", payload: payload })
  })
  // Dibaca sebagai TEKS dulu, baru JSON -- pola yang sama dengan spKirim_ (PL-6). Jawaban bukan
  // JSON hampir selalu halaman login Google, bukan cacat data; tanpa terjemahan ini dua belas
  // baris sekaligus menampilkan "Unexpected token <" dan tidak seorang pun tahu artinya
  // "muat ulang halamannya".
  .then(function (r) { return r.text(); }, spTandaiJaringan_)
  .then(function (t) {
    let d = null;
    try { d = JSON.parse(t); } catch (e) {
      // Tanpa entitas HTML: pesan ini masuk lewat spEsc_ saat ditampilkan, jadi "&#8212;" akan
      // terbaca mentah sebagai "&#8212;" di layar, bukan sebagai tanda pisah.
      throw new Error("Sesi login sepertinya sudah habis. Muat ulang halaman ini, lalu simpan lagi. " +
        "Baris yang sudah tersimpan tidak akan terkirim dua kali.");
    }
    if (!d || !d.success) throw new Error((d && d.error) || "Gagal menyimpan.");
    return d;
  });
}

/**
 * Kirim baris demi baris. Berhasil -> centangnya dilepas dan ID-nya ditulis di baris itu; gagal ->
 * tetap tercentang beserta sebabnya, jadi menekan Simpan lagi hanya mengulang yang gagal.
 * Daftar marker baru disegarkan kalau SEMUA baris beres -- menyegarkannya saat masih ada yang
 * gagal akan menghapus grid berikut pekerjaan yang belum tersimpan.
 */
async function spMkxSimpan(btn) {
  // v343 (PF-3): dijaga di PINTU, bukan di spMkxKirim_/spGbKirim_ yang
  // dipanggil di dalam loop -- penjaga di sana memunculkan alert per baris.
  if (!spPoFormSah_(window.SP_MARKER_PO, "Matriks marker")) return;
  const info = spMkxKumpulkan_();
  if (info.galat.length) { spMkxPratinjau(); return; }
  // Des 2026: kode baris yang DIKIRIM dibekukan -- kunci kirimannya memuat kode, jadi kode yang bergeser sesudah kiriman
  // sebagian gagal akan melahirkan kunci baru (= kemungkinan marker kembar saat diulang).
  info.baris.forEach(function (b) { const k = b.tr.querySelector(".sp-mkx-kode-isi"); if (k) k.dataset.beku = "1"; });
  const it = spMkxItem_();
  const kain = (document.getElementById("sp-mkx-kain") || {}).value || "";
  const lebar = spParseDesimal_((document.getElementById("sp-mkx-lebar") || {}).value) || 0;   // @P18-C WJ-4
  const allowTeks = String((document.getElementById("sp-mkx-allow") || {}).value || "").trim();
  const allow = allowTeks === "" ? "" : spParseDesimal_(allowTeks);   // kosong -> bawaan server; sah sudah diperiksa spMkxKumpulkan_
  const komponen = (document.getElementById("sp-mkx-komponen") || {}).value || "";
  const st = document.getElementById("sp-mkx-status");
  if (btn) { btn.disabled = true; btn.textContent = "Menyimpan..."; }
  let ok = 0, gagal = 0;
  for (let n = 0; n < info.baris.length; n++) {
    const b = info.baris[n];
    if (st) st.textContent = "Menyimpan " + (n + 1) + " dari " + info.baris.length + ": " + b.kode + " ...";
    let fileLayout = [], fileMarker = [];
    try {
      if (b.elLayout && b.elLayout.files && b.elLayout.files.length) {
        fileLayout = await ofBacaBanyakFileSebagaiBase64_(b.elLayout.files);
      }
      if (b.elFile && b.elFile.files && b.elFile.files.length) {
        fileMarker = await ofBacaBanyakFileSebagaiBase64_(b.elFile.files);
      }
    } catch (errUp) {
      // Sama dengan jalur satuan: lampiran yang gagal dibaca TIDAK membatalkan markernya.
      fileLayout = []; fileMarker = [];
    }
    const susunan = b.susun;
    try {
      const d = await spMkxKirim_({
        idPurchaseOrder: window.SP_PO_AKTIF,
        brand: it.brand || "", artikel: it.artikel || "", style: it.style || "",
        kodeMarker: b.kode, lebarKain: lebar, panjangMarker: b.panjang,
        allowancePerLapis: allow, komponen: komponen, jenisKain: kain,
        satuanPanjang: "m", susunanSize: susunan, status: "Final", idMarkerAsal: "",
        catatan: b.catatan || "", urlLayout: "", urlFileMarker: "",
        fileLayout: fileLayout, fileMarker: fileMarker,
        idPermintaan: b.idPermintaan   // @P18-C WJ-10
      });
      ok++;
      b.cb.checked = false;
      b.tr.classList.remove("sp-mkx-gagal");
      b.tr.classList.add("sp-mkx-ok");
      if (b.hasil) {
        b.hasil.innerHTML = '<span class="sp-mkx-ok-teks">' + spEsc_(d.idMarker || "tersimpan") +
          (d.kembar ? " (sudah ada)" : "") + '</span>';
      }
    } catch (e) {
      gagal++;
      b.tr.classList.remove("sp-mkx-ok");
      b.tr.classList.add("sp-mkx-gagal");
      if (b.hasil) {
        b.hasil.innerHTML = '<span class="sp-mkx-gagal-teks">' + spEsc_(spPesanGalat_(e, "Simpan marker")) + '</span>';
      }
    }
  }
  if (btn) { btn.disabled = false; btn.textContent = "Simpan ulang yang gagal"; }
  spMkxSegarkanKode_();
  if (st) {
    st.innerHTML = (gagal
      ? '<b>' + ok + ' tersimpan, ' + gagal + ' gagal.</b> Baris yang gagal masih tercentang beserta ' +
        'sebabnya &#8212; perbaiki lalu tekan Simpan lagi. Yang sudah tersimpan tidak akan terkirim dua kali.'
      : '<b>' + ok + ' marker tersimpan.</b>');
  }
  if (!gagal) {
    alert(ok + " marker tersimpan.");
    spMuatMarker();
  }
}

/** Panel matriks. Hanya untuk marker BARU -- revisi punya bentuk kerja sendiri. */
/**
 * Satu baris = SATU MARKER (v328), bukan satu size.
 *
 * Rancangan Femri, 11 Sep 2026: *"bagian pola/lapis berisi field size yang bisa diisi qty nya,
 * lalu nama marker otomatis dari field size yang diisi."* Kolom Pola/lapis berubah dari satu
 * kotak jadi grid size -> qty, dan kolom Size jadi TURUNAN: ia menampilkan size mana saja yang
 * qty-nya terisi.
 *
 * Kenapa qty boleh beda tiap size, padahal diukur seragam di 18 dari 18 marker multi-size:
 * Femri menyebutnya bisa berbeda, dan 18 contoh tidak cukup untuk membantah orang yang memegang
 * markernya. Grid yang mengizinkan qty berbeda juga tidak memaksa siapa pun memakainya.
 *
 * Bawaannya tetap SATU BARIS PER SIZE dengan sizenya sendiri terisi 1 -- bentuk yang dipakai 228
 * dari 246 marker aktif, dan mengubahnya berarti memperlambat 92% pekerjaan demi 7%. Yang
 * ditambahkan cuma KEMAMPUAN: mengisi size lain di baris yang sama, atau menambah baris kosong
 * lewat tombol di bawah grid.
 */
function spMkxBarisSatuHtml_(sizes, sizeTerisi, dariOrder) {
  const isi = sizeTerisi || {};
  return '<tr>' +
    '<td data-label=""><input class="sp-mkx-aktif" ' +
      'type="checkbox"' + (dariOrder ? ' checked="checked"' : "") + '/></td>' +
    '<td class="sp-mkx-sz" data-label="Size">&#183;</td>' +
    '<td class="sp-mkx-kode" data-label="Kode"><input autocomplete="off" class="sp-mkx-kode-isi" ' +
      'oninput="this.dataset.ketik=1" onchange="this.removeAttribute(&#39;data-ketik&#39;)" ' +
      'onblur="this.removeAttribute(&#39;data-ketik&#39;); spMkxSegarkanKode_()" placeholder="kode marker" type="text"/></td>' +
    '<td data-label="Panjang"><input class="sp-mkx-panjang" min="0" placeholder="1.207" ' +
      'inputmode="decimal" type="text"/></td>' +
    '<td class="sp-mkx-susun" data-label="Pola/lapis"><div class="sp-mkx-szgrid">' +
      sizes.map(function (sz) {
        return '<label><span>' + spEsc_(sz) + '</span>' +
          // v330: type TEKS + inputmode numerik, BUKAN type=number.
          //
          // v329 mencoba mematikan spinner-nya lewat `appearance: textfield`, dan di harness itu
          // berhasil -- tapi cara itu bergantung pada tidak adanya aturan lain yang menang, dan
          // berkas ini sendiri sudah punya lima aturan sejenis yang di-scope `[id^="sp-panel-"]`.
          // Bertarung soal `appearance` untuk kotak selebar dua digit tidak sepadan: kotak TEKS
          // tidak pernah punya spinner sama sekali, di peramban mana pun, apa pun CSS-nya.
          // `inputmode="numeric"` tetap memunculkan papan angka di HP.
          //
          // Yang hilang: panah naik/turun dan tombol panah keyboard. Untuk angka yang diketik
          // sekali per marker, itu bukan kehilangan -- dan Femri sendiri yang mengusulkannya
          // sesudah dua rilis gagal membuat angkanya terbaca.
          '<input class="sp-mkx-qty" data-size="' + spEsc_(sz) + '" inputmode="numeric" ' +
          'placeholder="0" type="text" value="' + (isi[sz] === undefined ? "" : isi[sz]) + '"/></label>';
      }).join("") +
    '</div></td>' +
    // Label lampiran: keduanya masuk KOLOM YANG BERBEDA di sheet (URL Layout vs URL File Marker),
    // dan daftar marker merendernya berbeda pula -- gambar jadi thumbnail, berkas jadi tautan.
    // Sampai v327 keduanya cuma dua tombol "Choose Files" tanpa keterangan, dan tertukar berarti
    // thumbnail rusak di satu sisi dan tautan yang tidak bisa dibuka di sisi lain.
    '<td class="sp-mkx-lamp" data-label="Lampiran">' +
      '<label class="sp-mkx-lbl-file">Gambar' +
        '<input accept="image/*" class="sp-mkx-layout" multiple="multiple" type="file"/></label>' +
      '<label class="sp-mkx-lbl-file">File .plt' +
        '<input class="sp-mkx-file" multiple="multiple" type="file"/></label></td>' +
    '<td class="sp-mkx-hasil" data-label="">' +
      // v330: Catatan per baris, disembunyikan sampai diminta. Diukur 11 Sep 2026: hanya 7 dari
      // 246 marker aktif punya catatan (3%), TAPI isinya instruksi yang dibutuhkan pemotong --
      // "1 motif = 14,5 cm ; Pemakaian 2 Motif", "Manset ikut layout size S". Panel matriks
      // sampai v329 mengirim catatan kosong untuk SETIAP marker, jadi memensiunkan form satuan
      // tanpa ini berarti menghapus medan yang masih terisi, diam-diam.
      //
      // Per BARIS, bukan medan bersama: dua dari tujuh catatan itu khas satu marker saja.
      '<button class="sp-mkx-catatan-btn" onclick="spMkxCatatanBuka(this)" type="button" ' +
        'title="Tambah catatan untuk marker baris ini">+ catatan</button>' +
      '<input class="sp-mkx-catatan-isi" hidden="hidden" placeholder="catatan marker ini" ' +
        'type="text"/>' +
      // v330: hasil simpan ditulis ke SPAN tersendiri, bukan ke seluruh sel. Menulis innerHTML ke
      // selnya akan menghapus kotak catatan berikut isinya -- dan itu paling merugikan tepat pada
      // baris yang GAGAL, yang justru akan dikirim ulang.
      '<div class="sp-mkx-hasil-teks"></div>' +
    '</td></tr>';
}

/** Buka kotak catatan baris itu. Sekali dibuka tidak ditutup lagi -- isinya sudah terlanjur ada. */
function spMkxCatatanBuka(btn) {
  const td = btn && btn.parentNode;
  const inp = td && td.querySelector(".sp-mkx-catatan-isi");
  if (!inp) return;
  inp.hidden = false;
  btn.hidden = true;
  inp.focus();
}

/** Grid bawaan: satu baris per size, sizenya sendiri terisi 1. */
function spMkxBarisHtml_(sizes, dariOrder) {
  return sizes.map(function (sz) {
    const isi = {};
    isi[sz] = 1;
    return spMkxBarisSatuHtml_(sizes, isi, dariOrder);
  }).join("");
}

/** Tambah satu baris KOSONG -- untuk marker gabungan yang bukan salah satu size tunggal. */
function spMkxTambahBaris() {
  const tb = document.querySelector("#sp-mkx-tabel tbody");
  if (!tb) return;
  const sizes = spSizePO_(spMkxItem_());
  tb.insertAdjacentHTML("beforeend", spMkxBarisSatuHtml_(sizes, {}, true));
  spMkxUbah_();
}

/** Susunan size satu baris: {size: qty} untuk qty > 0 saja. */
function spMkxSusunBaris_(tr) {
  const out = {};
  tr.querySelectorAll(".sp-mkx-qty").forEach(function (inp) {
    const q = Number(inp.value) || 0;
    if (q > 0) out[inp.dataset.size] = q;
  });
  return out;
}

/**
 * v327: ITEM berganti -> grid dirakit ulang dengan size milik item itu, dan medan bersama
 * DIKOSONGKAN lalu disalin ulang dari marker terakhir item yang baru.
 *
 * Medan bersama sengaja dikosongkan dulu: catatan di bawahnya menyebut dari marker mana salinan
 * itu datang, dan kalau kotaknya masih memegang nilai item LAMA sementara catatannya sudah
 * menyebut marker item BARU, panel kembali memberitahu satu hal sambil melakukan hal lain --
 * cacat yang persis sama dengan allowance di v325.
 */
function spMkxGantiItem() {
  const it = spMkxItem_();
  const sizes = spSizePO_(it);
  const tb = document.querySelector("#sp-mkx-tabel tbody");
  if (tb) tb.innerHTML = spMkxBarisHtml_(sizes, window.SP_SIZE_SUMBER === "order");
  ["sp-mkx-pola", "sp-mkx-kain", "sp-mkx-lebar", "sp-mkx-allow", "sp-mkx-komponen"]
    .forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
  window.SP_MKX_ASAL = null;
  const w = document.getElementById("sp-mkx-pratinjau");
  if (w) w.innerHTML = "";
  spMkxIsiDariTerakhir_();
  spMkxUbah_();
}

function spMkxPanelHtml_() {
  const sizes = spSizePO_(spMkxItem_());
  const dariOrder = (window.SP_SIZE_SUMBER === "order");
  const buka = spMkxBukaAwal_();
  return '' +
    '<div class="sp-mkx" id="sp-mkx">' +
      '<button class="sp-mkx-toggle" id="sp-mkx-toggle" onclick="spMkxToggle()" type="button">' +
        spMkxLabelToggle_() + '</button>' +
      '<div class="sp-mkx-isi" id="sp-mkx-isi" onchange="spMkxUbah_()" oninput="spMkxUbah_()"' +
        (buka ? "" : ' hidden="hidden"') + '>' +
        '<p class="sp-info">Satu kain/warna. <b>Satu baris = satu marker</b>; isi kotak ' +
          'Pola/lapis untuk tiap size yang masuk dalam SATU lapis. <b>Kode marker</b> terisi sendiri: ' +
          'Awalan kode + nomor urut, melanjutkan nomor terakhir item &amp; kain ini &#8212; dan <b>boleh ' +
          'diganti</b> langsung di kotaknya (kosongkan kotaknya untuk kembali otomatis). ' +
          '<b>Tidak langsung tersimpan</b>: ada pratinjau dulu.</p>' +
        // v330: medan bersama jadi DUA baris, diurutkan menurut SEBERAPA SERING berubah --
        // bukan menurut urutan lama. Baris atas yang disentuh tiap ganti warna (item, pola kode,
        // jenis kain); baris bawah yang biasanya tetap sepanjang satu item (lebar, allowance,
        // komponen). Sebelumnya tiga baris, dan Item sendirian memakan satu baris penuh.
        '<div class="sp-grid3">' +
          (spDaftarItemPO_().length > 1
            ? '<label>Item (artikel &#183; style)<select id="sp-mkx-item" ' +
                'onchange="spMkxGantiItem()">' +
                spDaftarItemPO_().map(function (it, idx) {
                  return '<option value="' + idx + '">' + spEsc_(it.artikel) +
                    (it.style ? " &#183; " + spEsc_(it.style) : "") + '</option>';
                }).join("") +
                '<option value="semua">&#8212; Berlaku untuk SEMUA style &#8212;</option>' +
              '</select></label>'
            : "") +
          '<label>Awalan kode<input id="sp-mkx-pola" ' +
            'placeholder="mis. Rasio, Tunik Rasio" type="text" value=""/>' +
            '<small class="sp-mkx-sub">Kode pakai nama size? Tulis {size}, mis. Motif - {size}</small></label>' +
          '<label class="sp-mkx-awas">Jenis Kain<input id="sp-mkx-kain" list="sp-datalist-kain" ' +
            'placeholder="mis. Polos" value=""/></label>' +
        '</div>' +
        '<div class="sp-grid3">' +
          '<label>Lebar Kain (cm)<input id="sp-mkx-lebar" min="0" placeholder="150" ' +
            'inputmode="decimal" type="text" value=""/></label>' +
          // v325: value KOSONG, 0.02 tinggal jadi placeholder. Sebelumnya kotak ini dirender
          // value="0.02", dan karena salinan medan bersama hanya mengisi kotak yang MASIH KOSONG,
          // salinan allowance TIDAK PERNAH berjalan -- padahal catatan di layar menjanjikan
          // "disalin dari marker terakhir, benar untuk allowance 99%". Panel memberitahu satu hal
          // dan melakukan hal lain, dan yang menang selalu 0,02 apa pun isi marker sebelumnya.
          // Berbahaya sejak allowance berhenti jadi konstanta: 11 Sep 2026 Femri memakai 0 untuk
          // kain yang sudah terukur mengikuti panel motif dan 0,02 untuk polos.
          '<label>Allowance per lapis (m)<input id="sp-mkx-allow" min="0" placeholder="0.02" ' +
            'inputmode="decimal" type="text" value=""/></label>' +
          '<label>Komponen<input id="sp-mkx-komponen" list="sp-dl-komponen-mkx" ' +
            'placeholder="kosongkan = semua panel" type="text" value=""/></label>' +
          spDatalistKomponen_("sp-dl-komponen-mkx") +   // v345 (PF-9): datalist sendiri, bukan menumpang
        '</div>' +
        '<div class="sp-mkx-saran" id="sp-mkx-awas-allow"></div>' +
        '<p class="sp-info sp-mkx-catatan" id="sp-mkx-asal"></p>' +

        (dariOrder ? "" : '<p class="sp-info sp-size-catatan">Rincian ukuran order tidak terbaca, ' +
          'jadi daftar di bawah ukuran standar dan tidak ada yang dicentang otomatis. Centang ' +
          'hanya ukuran yang memang ada di order ini.</p>') +
        '<div class="sp-mkx-pemisah-wadah" hidden="hidden" id="sp-mkx-pemisah-wadah">' +
          '<label>Pemisah size di kode gabungan ' +
            '<select id="sp-mkx-pemisah">' +
              '<option value="spasi">S M L (spasi)</option>' +
              '<option value="titik">S.M.L (titik)</option>' +
              '<option value="koma">S, M, L (koma)</option>' +
            '</select></label>' +
        '</div>' +
        '<div class="sp-tabelwrap"><table class="sp-tabel sp-mkx-tabel" id="sp-mkx-tabel"><thead><tr>' +
          '<th></th><th>Size</th><th>Kode Marker</th><th>Panjang (m)</th><th>Pola/lapis</th>' +
          '<th>Lampiran</th><th></th></tr></thead><tbody>' +
          spMkxBarisHtml_(sizes, dariOrder) +
        '</tbody></table></div>' +
        '<button class="sp-btn-kecil sp-mkx-tambah" onclick="spMkxTambahBaris()" type="button">' +
          '+ Tambah baris</button>' +
        '<button class="sp-simpan-btn" id="sp-mkx-tombol" onclick="spMkxPratinjau()" ' +
          'type="button">Pratinjau</button>' +
        '<div id="sp-mkx-pratinjau"></div>' +
      '</div>' +
    '</div>';
}

function spRenderFormMarker_(asal) {
  const a = asal || {};
  // @364: INGAT pilihan Item sebelum innerHTML ditimpa.
  //
  // Bug yang diperbaiki: `terpilih` dihitung `a.artikel === it.artikel && a.style === it.style`,
  // dan pada render marker BARU `a = {}` -- jadi `undefined === "Abelia"` bernilai false untuk
  // SETIAP opsi, tidak ada satu pun yang ber-selected, dan browser jatuh ke item PERTAMA.
  // Jalur sukses menyimpan memanggil spMuatMarker() -> spRenderMarker_ -> spRenderFormMarker_(null),
  // sehingga di PO multi-item dropdown Item KEMBALI KE ITEM #1 SESUDAH SETIAP SIMPAN.
  //
  // Akibatnya bukan cuma label: kalau yang sedang dikerjakan item ke-2 dan sekali saja lupa
  // memilih ulang, markernya masuk style yang SALAH -- dan dropdown marker di form Gelaran
  // menyaring per style, jadi marker itu tidak akan muncul saat menggelar style yang benar
  // (alasan yang sama sudah ditulis di komentar pilihan Item di bawah). Ini kandidat penyebab
  // sebagian dari 68 marker berstatus Batal.
  //
  // Yang diingat NILAI dropdown-nya (indeks atau "semua"), bukan artikel/style, supaya opsi
  // "berlaku untuk SEMUA style" ikut bertahan. Direset saat PO berganti -- ingatan yang menyeberang
  // PO justru melahirkan kesalahan yang sama dengan bentuk berbeda.
  const selLama = document.getElementById("sp-mk-item");
  if (selLama && window.SP_MK_ITEM_PO === window.SP_PO_AKTIF) {
    window.SP_MK_ITEM_PILIH = selLama.value;
  } else if (window.SP_MK_ITEM_PO !== window.SP_PO_AKTIF) {
    window.SP_MK_ITEM_PILIH = null;
  }
  window.SP_MK_ITEM_PO = window.SP_PO_AKTIF;
  const pilihIngat = asal ? null : window.SP_MK_ITEM_PILIH;
  // v327: size mengikuti ITEM yang terpilih, dan indeksnya dihitung dengan aturan yang PERSIS
  // sama dengan yang dipakai membuat <option> di bawah -- kalau dihitung dengan cara lain, suatu
  // hari daftar sizenya akan menggambarkan item yang berbeda dari yang tertulis di dropdown.
  const spItemAktif_ = function () {
    const daftar = spDaftarItemPO_();
    if (pilihIngat !== null && pilihIngat !== undefined) {
      return (String(pilihIngat) === "semua") ? null : (daftar[Number(pilihIngat)] || null);
    }
    for (let n = 0; n < daftar.length; n++) {
      if (a.artikel === daftar[n].artikel && a.style === daftar[n].style) return daftar[n];
    }
    // "Berlaku untuk SEMUA style" -> tidak ada satu item pun, jadi daftar se-PO yang benar.
    if (a.artikel && !a.style) return null;
    return daftar[0] || null;
  };
  const sizes = spSizePO_(spItemAktif_());
  // Catatan sumber ukuran. Muncul HANYA kalau bukan dari order -- kalau selalu
  // muncul, pesannya berhenti dibaca dan justru menutupi kasus yang benar-benar
  // perlu diperhatikan.
  const catatanSumber = (window.SP_SIZE_SUMBER === "order") ? "" :
    '<p class="sp-info sp-size-catatan">' +
      (window.SP_SIZE_SUMBER === "cutting"
        ? "Ukuran diambil dari data cutting karena rincian order tidak terbaca."
        : "Rincian ukuran order tidak terbaca, jadi ditampilkan daftar ukuran standar. " +
          "Isi hanya ukuran yang memang ada di order ini.") +
    '</p>';
  document.getElementById("sp-marker-form").innerHTML =
    // v322: panel matriks di ATAS form satuan, dan hanya untuk marker BARU -- saat merevisi,
    // yang dikerjakan satu marker tertentu dan panel massal cuma mengalihkan perhatian.
    (asal ? "" : spMkxPanelHtml_()) +
    // v330: saat marker BARU, form satuan dilipat di balik tombol -- panel matriks sudah jadi
    // jalur utamanya. Saat REVISI ia terbuka apa adanya, karena memang itu satu-satunya jalurnya.
    (asal
      ? '<h4 class="sp-subjudul">Revisi marker ' + spEsc_(a.kodeMarker) + '</h4>'
      : '') +   // Des 2026: tombol "Buat SATU marker saja (form lama)" dihilangkan; satu baris matriks = marker yang sama (v328)
    '<div class="sp-mk-satuan" id="sp-mk-satuan"' + (asal ? "" : ' hidden="hidden"') + '>' +
    (asal ? '<p class="sp-info">Marker lama tetap tersimpan. Yang ini jadi baris baru berstatus Revisi.</p>' : '') +
    // Pilihan ITEM. Marker milik ITEM (artikel + style), bukan PO. Tanpa
    // pilihan ini, semua marker ARUZA tercatat "Kemeja Long Sleeve" -- termasuk
    // marker Polos SS yang jelas untuk Short Sleeve.
    //
    // Akibatnya bukan cuma label salah: dropdown marker di form Gelaran
    // menyaring per style, jadi marker yang salah style tidak akan muncul saat
    // menggelar style yang benar.
    (spDaftarItemPO_().length > 1
      ? '<div class="sp-grid3">' +
          '<label>Item (artikel &#183; style)' +
            '<select id="sp-mk-item" onchange="spMkGantiItem()">' +
              spDaftarItemPO_().map(function (it, idx) {
                // @364: kalau ada ingatan (marker baru berturut-turut di PO yang sama), ia yang
                // menentukan. Kalau tidak ada, perilaku lama: cocokkan dengan `asal` saat revisi.
                const terpilih = (pilihIngat !== null && pilihIngat !== undefined)
                  ? (String(pilihIngat) === String(idx))
                  : (a.artikel === it.artikel && a.style === it.style);
                return '<option' + (terpilih ? ' selected="selected"' : '') +
                  ' value="' + idx + '">' + spEsc_(it.artikel) +
                  (it.style ? ' &#183; ' + spEsc_(it.style) : '') + '</option>';
              }).join("") +
              // Sebagian marker memuat komponen yang dipakai LEBIH DARI SATU
              // style -- mis. potongan motif kombinasi yang sama untuk Long
              // Sleeve maupun Short Sleeve. Memaksanya terdaftar di satu style
              // membuat marker itu tidak muncul saat menggelar style lainnya.
              //
              // Style dikosongkan, bukan diisi dua nilai: potongan komponen
              // bersama baru bisa dipasangkan ke style tertentu SAAT DIGELAR,
              // dan itu memang dipilih di form Gelaran.
              '<option' + ((pilihIngat !== null && pilihIngat !== undefined)
                  ? (String(pilihIngat) === "semua" ? ' selected="selected"' : '')
                  : (a.artikel && !a.style ? ' selected="selected"' : '')) +
                ' value="semua">&#8212; Berlaku untuk SEMUA style &#8212;</option>' +
            '</select></label>' +
        '</div>' +
        '<p class="sp-info">PO ini punya ' + spDaftarItemPO_().length + ' item. ' +
          'Pilih yang markernya sedang dibuat &#8212; marker milik ITEM, bukan order.</p>'
      : '') +
    '<div class="sp-grid3">' +
      // v326: oninput dipasang di kotaknya sendiri, bukan di wadah form -- wadah #sp-marker-form
      // juga memuat panel matriks, dan handler di sana akan ikut menyala tiap kotak matriks
      // diketik.
      '<label>Kode Marker<input id="sp-mk-kode" oninput="spMkAwasPanel_()" ' +
        'placeholder="mis. A" type="text" value="' + spEsc_(a.kodeMarker || "") + '"/></label>' +
      '<label>Lebar Kain (cm)<input id="sp-mk-lebar" min="0" placeholder="150" step="0.5" type="number" value="' +
        (a.lebarKain || "") + '"/></label>' +
      '<label>Panjang Marker (m)<input id="sp-mk-panjang" min="0" placeholder="1.207" step="0.001" type="number" value="' +
        (a.panjangMarker || "") + '"/></label>' +
    '</div>' +
    '<div class="sp-grid3">' +
      '<label>Allowance per lapis (m)<input id="sp-mk-allow" min="0" oninput="spMkAwasPanel_()" ' +
        'placeholder="0.02" step="0.001" type="number" value="' +
        (a.allowancePerLapis !== undefined ? a.allowancePerLapis : "0.02") + '"/></label>' +
      '<label>Jenis Kain<input id="sp-mk-kain" list="sp-datalist-kain" placeholder="mis. Polos" value="' +
        spEsc_(a.jenisKain || "") + '"/></label>' +
      '<label>Komponen<input id="sp-mk-komponen" list="sp-dl-komponen-mk" ' +
        'placeholder="kosongkan = semua panel" type="text" value="' +
        spEsc_(a.komponen || "") + '"/></label>' +
    '</div>' +
    '<div class="sp-mkx-saran" id="sp-mk-awas-allow"></div>' +
    '<p class="sp-info"><b>Komponen</b>: kosongkan kalau marker ini memuat semua panel ' +
      '(kasus paling umum). Isi hanya kalau sebagian panel punya marker sendiri &#8212; ' +
      'mis. "Variasi" atau "Kerah, Manset" untuk interlining. Tanpa ini, dua marker ' +
      'dengan kain yang sama akan dijumlahkan dan set lengkap jadi terlalu optimis.</p>' +
    '<p class="sp-info">Panjang marker diisi APA ADANYA dari software pola. Allowance ' +
      'dipisah supaya efisiensi marker tetap bisa dinilai, dan kalau sisa kain meleset ' +
      'nanti ketahuan penyebabnya yang mana.</p>' +
    catatanSumber +
    '<label class="sp-lbl">Susunan Size &#8212; berapa pola tiap size dalam SATU lapis</label>' +
    '<div class="sp-susun">' + spSusunHtml_(sizes, a.susunanSize) + '</div>' +
    '<p class="sp-info" id="sp-mk-hitung">Pcs per lapis: <b>0</b></p>' +
    '<div class="sp-grid3" style="margin-top:14px">' +
      '<label>Catatan<input id="sp-mk-catatan" placeholder="opsional" type="text"/></label>' +
    '</div>' +
    // ---- Lampiran ----
    // Marker tanpa gambar layout cuma catatan angka: tidak ada yang bisa
    // memeriksa susunannya sebelum kain digelar. File .plt melengkapinya --
    // supaya yang tersimpan bukan cuma laporan, tapi juga bahan cetak polanya.
    '<div class="sp-lampiran">' +
      '<div class="sp-lbl">Lampiran</div>' +
      (spPecahUrl_(a.urlLayout).length
        ? '<div class="sp-thumb-grid">' + spPecahUrl_(a.urlLayout).map(spThumbMarker_).join("") + '</div>'
        : '') +
      (spPecahUrl_(a.urlFileMarker).length
        ? '<div class="sp-file-list">' + spPecahUrl_(a.urlFileMarker).map(spTautanFile_).join("") + '</div>'
        : '') +
      '<label class="sp-lbl-kecil">Gambar layout (png/jpg)' +
        '<input accept="image/*" id="sp-mk-layout" multiple="multiple" type="file"/></label>' +
      '<label class="sp-lbl-kecil">File marker (.plt, .dxf, .zip)' +
        '<input id="sp-mk-file" multiple="multiple" type="file"/></label>' +
      '<div class="sp-info">File baru DITAMBAHKAN &#8212; lampiran lama tidak terhapus. ' +
        'Maksimal 8MB per file.</div>' +
      '<input id="sp-mk-url-layout" type="hidden" value="' + spEsc_(a.urlLayout || "") + '"/>' +
      '<input id="sp-mk-url-file" type="hidden" value="' + spEsc_(a.urlFileMarker || "") + '"/>' +
    '</div>' +
    spDatalistKomponen_("sp-dl-komponen-mk") +
    '<datalist id="sp-datalist-kain">' +
      (window.SP_PO_KAIN || []).map(function (k) {
        return '<option value="' + spEsc_(k) + '"></option>';
      }).join("") +
    '</datalist>' +
    '<input id="sp-mk-asal" type="hidden" value="' + spEsc_(a.idMarker || "") + '"/>' +
    '<button class="sp-simpan-btn" onclick="spSimpanMarker()" type="button">Simpan Marker</button>' +
    '</div>';
  spHitungMarker_();
  spMkAwasPanel_();
  // v322: panel matriks dirakit ulang bersama form ini, jadi keadaan terbuka/tertutupnya
  // dipulihkan dari ingatan dan medan bersamanya diisi ulang dari marker terakhir.
  if (!asal && spMkxBukaAwal_()) spMkxIsiDariTerakhir_();
  if (!asal) spMkxSegarkanKode_();
}

// (nisan) spMkSatuanToggle DIHAPUS bersama tombol "Buat SATU marker saja (form lama)": satu baris matriks menghasilkan marker yang
// sama (v328), jadi tombol itu jalur kedua untuk pekerjaan yang sama. Form satuannya SENDIRI tetap ada -- ia satu-satunya jalur REVISI.

/**
 * v326: saran allowance 0 di form SATUAN. Sama aturannya dengan panel matriks -- dua form untuk
 * pekerjaan yang sama tidak boleh menangkap kesalahan yang berbeda.
 */
function spMkAwasPanel_() {
  const elK = document.getElementById("sp-mk-kode");
  const elA = document.getElementById("sp-mk-allow");
  const wadah = document.getElementById("sp-mk-awas-allow");
  if (!elA || !wadah) return;
  const lbl = elA.parentNode;
  const perlu = spKodePanel_(elK && elK.value) && Number(elA.value) !== 0;
  if (lbl) lbl.classList.toggle("sp-mkx-awas", perlu);
  wadah.innerHTML = perlu
    ? spSaranAllowancePanelHtml_("sp-mk-panel-nol", "spMkPakaiAllowanceNol()") : "";
}

function spMkPakaiAllowanceNol() {
  const el = document.getElementById("sp-mk-allow");
  if (!el) return;
  el.value = "0";
  spMkAwasPanel_();
}

/** Kotak angka per size di form satuan -- dipisah supaya bisa dirakit ulang saat ITEM berganti. */
function spSusunHtml_(sizes, susunan) {
  return sizes.map(function (sz) {
    const v = (susunan || {})[sz] || "";
    return '<div class="sp-susun-item"><span>' + spEsc_(sz) + '</span>' +
      '<input class="sp-mk-sz" data-size="' + spEsc_(sz) + '" min="0" ' +
      'oninput="spHitungMarker_()" placeholder="0" type="number" value="' + v + '"/></div>';
  }).join("");
}

/**
 * v327: ITEM berganti di form SATUAN -> kotak size dirakit ulang saja, form tidak dirender ulang.
 *
 * Merender ulang seluruh form akan menghapus kode, panjang, lebar dan lampiran yang sudah
 * diketik. Yang benar-benar berubah karena pergantian item hanyalah daftar sizenya, dan angka
 * yang sudah terisi di size lama memang tidak berlaku lagi.
 */
function spMkGantiItem() {
  const sel = document.getElementById("sp-mk-item");
  const daftar = spDaftarItemPO_();
  const it = (sel && String(sel.value) !== "semua") ? daftar[Number(sel.value)] : null;
  const wadah = document.querySelector("#sp-marker-form .sp-susun");
  if (wadah) wadah.innerHTML = spSusunHtml_(spSizePO_(it), {});
  spHitungMarker_();
}

function spHitungMarker_() {
  let n = 0;
  document.querySelectorAll(".sp-mk-sz").forEach(function (inp) { n += Number(inp.value) || 0; });
  const el = document.getElementById("sp-mk-hitung");
  if (el) el.innerHTML = "Pcs per lapis: <b>" + n + "</b>";
}

function spRevisiMarker(idMarker) {
  const m = (window.SP_MARKER || []).filter(function (x) { return x.idMarker === idMarker; })[0];
  if (!m) return;
  spRenderFormMarker_(m);
  document.getElementById("sp-marker-form").scrollIntoView({ behavior: "smooth", block: "start" });
}

async function spSimpanMarker() {
  // v343 (PF-3): daftar marker/roll yang terender milik PO mana?
  if (!spPoFormSah_(window.SP_MARKER_PO, "Form marker")) return;
  const susunan = {};
  document.querySelectorAll(".sp-mk-sz").forEach(function (inp) {
    const v = Number(inp.value) || 0;
    if (v > 0) susunan[inp.dataset.size] = v;
  });
  if (!Object.keys(susunan).length) { alert("Susunan size wajib diisi minimal satu."); return; }
  const panjang = Number((document.getElementById("sp-mk-panjang") || {}).value) || 0;
  if (panjang <= 0) { alert("Panjang marker wajib diisi."); return; }

  const asal = (document.getElementById("sp-mk-asal") || {}).value || "";
  // Item terpilih; kalau PO cuma punya satu, pakai yang itu.
  const daftarMk = spDaftarItemPO_();
  const selMk = document.getElementById("sp-mk-item");
  // "semua" -> style dikosongkan, artikel & brand tetap dari item pertama
  // (mereka sama untuk semua style dalam satu artikel).
  let itemMk;
  if (selMk && selMk.value === "semua") {
    const dasar = daftarMk[0] || window.SP_PO_ITEM || {};
    itemMk = { brand: dasar.brand, artikel: dasar.artikel, style: "" };
  } else if (selMk && daftarMk[Number(selMk.value)]) {
    itemMk = daftarMk[Number(selMk.value)];
  } else {
    itemMk = daftarMk[0] || window.SP_PO_ITEM || {};
  }

  const btn = event && event.target ? event.target : null;
  if (btn) { btn.disabled = true; btn.textContent = "Menyimpan..."; }

  // Baca lampiran jadi base64 sebelum dikirim. Gagal baca file TIDAK
  // membatalkan penyimpanan -- data markernya jauh lebih penting daripada
  // lampirannya, dan menggagalkan semuanya karena satu file bermasalah akan
  // membuat orang berhenti melampirkan apa pun.
  let fileLayout = [], fileMarker = [];
  try {
    const elL = document.getElementById("sp-mk-layout");
    const elF = document.getElementById("sp-mk-file");
    if (elL && elL.files && elL.files.length) fileLayout = await ofBacaBanyakFileSebagaiBase64_(elL.files);
    if (elF && elF.files && elF.files.length) fileMarker = await ofBacaBanyakFileSebagaiBase64_(elF.files);
  } catch (errUp) {
    alert("Lampiran gagal dibaca: " + (errUp.message || errUp) + "\n\nData marker tetap disimpan.");
  }

  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({
      idToken: SP_ID_TOKEN, action: "simpanMarker",
      payload: {
        idPurchaseOrder: window.SP_PO_AKTIF,
        brand: itemMk.brand || "", artikel: itemMk.artikel || "", style: itemMk.style || "",
        kodeMarker: (document.getElementById("sp-mk-kode") || {}).value || "",
        lebarKain: Number((document.getElementById("sp-mk-lebar") || {}).value) || 0,
        panjangMarker: panjang,
        allowancePerLapis: (document.getElementById("sp-mk-allow") || {}).value,
        komponen: (document.getElementById("sp-mk-komponen") || {}).value || "",
        jenisKain: (document.getElementById("sp-mk-kain") || {}).value || "",
        satuanPanjang: "m",
        susunanSize: susunan,
        status: asal ? "Revisi" : "Final",
        idMarkerAsal: asal,
        catatan: (document.getElementById("sp-mk-catatan") || {}).value || "",
        urlLayout: (document.getElementById("sp-mk-url-layout") || {}).value || "",
        urlFileMarker: (document.getElementById("sp-mk-url-file") || {}).value || "",
        fileLayout: fileLayout,
        fileMarker: fileMarker
      }
    })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (!d || !d.success) throw new Error((d && d.error) || "Gagal menyimpan.");
    alert("Marker tersimpan: " + d.idMarker + " (" + d.pcsPerLapis + " pcs/lapis)");
    spMuatMarker();
  })
  .catch(spGalatAlert_("Simpan marker"))
  .then(function () { if (btn) { btn.disabled = false; btn.textContent = "Simpan Marker"; } });
}

function spBatalMarker(idMarker) {
  if (!confirm("Batalkan marker " + idMarker + "?\n\nBarisnya tidak dihapus, cuma ditandai Batal.")) return;
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "batalkanMarker",
      payload: { idMarker: idMarker } })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (!d || !d.success) throw new Error((d && d.error) || "Gagal membatalkan.");
    spMuatMarker();
  })
  .catch(spGalatAlert_("Pembatalan marker"));
}

/* ============================================================
   GELARAN (bagian: cutting)
   ============================================================ */

/* ============================================================
 * v213 -- PINTASAN ANTARBAGIAN (generik, semua subtab panjang)
 * ============================================================
 * v211 membuatnya khusus tab Gelaran dengan chip yang ditulis di template.
 * Sekarang SATU bar (#sp-pintasan di navwrap) dan SATU peta: subtab ->
 * daftar bagian {id, label}. Bar merakit dirinya sendiri dari bagian yang
 * BENAR-BENAR ADA dan TERLIHAT saat itu -- kartu ringkasan yang masih
 * .hidden (belum pilih PO) atau wadah yang masih kosong tidak dapat chip.
 * Karena isi panel berubah setelah data dimuat, bar dirakit ulang lewat
 * MutationObserver (didebounce), bukan dipanggil manual dari tiap pemuat --
 * pemuat berikutnya tidak perlu ingat memanggil apa pun.
 *
 * Bar hanya tampil kalau ada >= 2 bagian: satu chip tidak memberi arah.
 *
 * Menambah tab: tambah baris di peta ini. Menambah bagian: beri id pada
 * elemennya, daftarkan di sini. Tidak ada tempat lain yang perlu disentuh.
 */
const SP_PINTASAN_PETA = {
  gelar: [
    ["sp-gl-sec-catat", "Catat"], ["sp-gl-sec-tercatat", "Tercatat"], ["sp-gl-sec-set", "Set Lengkap"],
    ["sp-gl-sec-roll", "Roll Kain"], ["sp-gl-sec-rekap", "Rekap Kain"], ["sp-gl-sec-recut", "Re-cut"]
  ],
  marker:  [["sp-marker-form", "Marker"], ["sp-marker-daftar", "Tercatat"]],
  cutting: [["sp-cut-ringkas", "Ringkasan"], ["sp-cut-tabel", "Catat"], ["sp-cut-tercatat", "Tercatat"]],
  bagi:    [["sp-form", "Bagi"], ["sp-bagi-tercatat", "Tercatat"]],
  setor:   [["sp-setor-ringkas", "Ringkasan"], ["sp-setor-tabel", "Catat"], ["sp-setor-tercatat", "Tercatat"]],
  keluar:  [["sp-keluar-tabel", "Catat"], ["sp-keluar-riwayat", "Riwayat"]],
  konf:    [["sp-konf-line", "Saring"], ["sp-konf-daftar", "Daftar"]],
  konfpot: [["sp-konf-line", "Saring"], ["sp-konf-daftar", "Daftar"]],
  konfset: [["sp-konf-line", "Saring"], ["sp-konf-daftar", "Daftar"]],
  siapkan: [["sp-siapkan-ringkas", "Ringkasan"], ["sp-siapkan-daftar", "Daftar"]]
};
window.SP_PINTASAN_TAB = "";
let SP_PINTASAN_OBS = null;      // IntersectionObserver bagian aktif
let SP_PINTASAN_MUT = null;      // MutationObserver perakit ulang
let SP_PINTASAN_TIMER = null;

function spOffsetPintasan_() {
  // Bar ada di navwrap. Saat menempel, tepi bawah navwrap = top sticky-nya +
  // tingginya; itu batas atas area konten. Dihitung dari nilai sticky (bukan
  // posisi saat ini) supaya benar juga ketika halaman masih di atas.
  const nav = document.getElementById("sp-navwrap");
  if (!nav) return 80;
  const top = parseFloat(getComputedStyle(nav).top);
  return (isNaN(top) ? 72 : top) + nav.offsetHeight + 8;
}

/* v346 (AUDIT-PRODUKSI PF-7) -- TINGGI AREA NAVWRAP DITERBITKAN KE CSS.

   `.sp-konf-grup-head` menempel di `top: 64px` sementara navwrap yang menempel
   menempati 72..121 px. Terukur 15 Sep 2026 pada render konfirmasi SUNGGUHAN:
   kepala grup 64..137, jadi 57 px teratasnya DI BALIK navwrap -- dan
   `document.elementFromPoint` di titik tengah checkbox "seluruh serahan"
   mengembalikan `#sp-navwrap` pada SEMUA posisi gulir tempat kepalanya menempel
   (27-29 posisi, di 390/640/1000 px). Jadi centang itu memang tidak bisa
   disentuh sampai digulir balik, persis seperti laporan lantai.

   Angka yang benar sudah dihitung `spOffsetPintasan_()` sejak v211 --
   `stickyTop + nav.offsetHeight + 8`. Ia TIDAK diduplikasi jadi konstanta CSS;
   nilainya diterbitkan dari situ ke `--sp-atas-konten`, karena tinggi navwrap
   berubah saat bilah tabnya membungkus. Satu barang, satu bentuk kunci.

   Diperbarui pada tiga kejadian: DOM siap, `resize`, dan ResizeObserver pada
   navwrap-nya sendiri (bilah tab bisa tumbuh tanpa jendela berubah ukuran --
   mis. lencana antrean muncul). */
function spTerbitkanOffsetKonten_() {
  const nav = document.getElementById("sp-navwrap");
  if (!nav) return;
  document.documentElement.style.setProperty("--sp-atas-konten", spOffsetPintasan_() + "px");
}

function spPasangPengamatOffset_() {
  if (window.__spOffsetDiamati) return;   // sekali per halaman
  window.__spOffsetDiamati = true;
  spTerbitkanOffsetKonten_();
  window.addEventListener("resize", spTerbitkanOffsetKonten_);
  const nav = document.getElementById("sp-navwrap");
  if (nav && typeof ResizeObserver === "function") {
    new ResizeObserver(spTerbitkanOffsetKonten_).observe(nav);
  }
}

/** Elemen layak dapat chip: ada, tidak .hidden (sendiri/induk sampai panel), dan punya isi. */
function spBagianTerlihat_(el, panel) {
  if (!el) return false;
  for (let a = el; a && a !== panel; a = a.parentElement) {
    if (a.classList && a.classList.contains("hidden")) return false;
  }
  return el.offsetHeight > 0 && (el.children.length > 0 || el.textContent.trim().length > 0);
}

function spRakitPintasan_() {
  const bar = document.getElementById("sp-pintasan");
  if (!bar) return;
  const tab = window.SP_PINTASAN_TAB || "";
  const peta = SP_PINTASAN_PETA[tab];
  const panel = document.querySelector("[id^='sp-panel-']:not(.hidden)");
  if (!peta || !panel) { bar.classList.add("hidden"); bar.innerHTML = ""; return; }

  const bagian = peta.filter(function (b) {
    return spBagianTerlihat_(document.getElementById(b[0]), panel);
  });
  if (bagian.length < 2) { bar.classList.add("hidden"); bar.innerHTML = ""; return; }

  // Rakit ulang hanya kalau daftarnya berubah -- jangan mengedipkan chip aktif.
  const tanda = bagian.map(function (b) { return b[0]; }).join("|");
  if (bar.dataset.tanda !== tanda) {
    bar.dataset.tanda = tanda;
    bar.innerHTML = bagian.map(function (b) {
      return '<a href="#' + b[0] + '" onclick="spLoncat_(event, this)">' + rjdEscapeHtml_(b[1]) + '</a>';
    }).join("");
    if (typeof rjdTabKartuRoda_ === "function") rjdTabKartuRoda_(bar);   // Des 2026: tanpa garis gulir, deretnya digeser roda mouse seperti tab fase
    if (SP_PINTASAN_OBS) SP_PINTASAN_OBS.disconnect();
    if ("IntersectionObserver" in window) {
      const terlihat = {};
      SP_PINTASAN_OBS = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { terlihat[e.target.id] = e.isIntersecting; });
        let aktif = null;
        bagian.forEach(function (b) { if (terlihat[b[0]] && !aktif) aktif = b[0]; });
        bar.querySelectorAll("a").forEach(function (a) {
          a.classList.toggle("aktif", aktif !== null && a.getAttribute("href") === "#" + aktif);
        });
      }, { rootMargin: "-40% 0px -55% 0px" });
      bagian.forEach(function (b) { SP_PINTASAN_OBS.observe(document.getElementById(b[0])); });
    }
  }
  bagian.forEach(function (b) {
    document.getElementById(b[0]).style.scrollMarginTop = spOffsetPintasan_() + "px";
  });
  bar.classList.remove("hidden");
}

function spPintasanUntuk_(tab) {
  window.SP_PINTASAN_TAB = tab;
  const bar = document.getElementById("sp-pintasan");
  if (bar) { bar.dataset.tanda = ""; bar.innerHTML = ""; bar.classList.add("hidden"); }
  spRakitPintasan_();
  // Rakit ulang saat isi panel berubah (data dimuat, kartu muncul/hilang).
  if (SP_PINTASAN_MUT) SP_PINTASAN_MUT.disconnect();
  const panel = document.querySelector("[id^='sp-panel-']:not(.hidden)");
  if (panel && "MutationObserver" in window) {
    SP_PINTASAN_MUT = new MutationObserver(function () {
      clearTimeout(SP_PINTASAN_TIMER);
      SP_PINTASAN_TIMER = setTimeout(spRakitPintasan_, 250);
    });
    SP_PINTASAN_MUT.observe(panel, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  }
  spPasangKeAtas_();
}

function spPasangKeAtas_() {
  if (document.getElementById("sp-keatas")) return;
  const b = document.createElement("button");
  b.id = "sp-keatas"; b.type = "button"; b.className = "sp-keatas"; b.title = "Ke atas";
  b.innerHTML = "&#8593;";
  b.onclick = function () { window.scrollTo({ top: 0, behavior: "smooth" }); };
  document.body.appendChild(b);
  window.addEventListener("scroll", function () {
    b.classList.toggle("tampil", window.scrollY > 600);
    // Menghindar dari bilah aksi melayang yang sedang tampil.
    b.classList.toggle("naik", !!document.querySelector(".sp-siap-aksi.tampil, .sp-konf-aksi-massal.tampil"));
  }, { passive: true });
  window.addEventListener("resize", function () { spRakitPintasan_(); });
}

/** v211: tetap dipakai nama lamanya oleh spMuatGelaran -- sekarang cuma pemicu rakit ulang. */
function spPasangPintasan_() { spRakitPintasan_(); }

function spLoncat_(ev, a) {
  if (ev) ev.preventDefault();
  const id = (a.getAttribute("href") || "").replace(/^#/, "");
  const target = document.getElementById(id);
  if (!target) return;
  const y = target.getBoundingClientRect().top + window.scrollY - spOffsetPintasan_();
  window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
}

function spMuatGelaran() {
  spPasangPintasan_();   // v211
  if (!window.SP_PO_AKTIF) {
    document.getElementById("sp-gelar-form").innerHTML =
      '<p class="sp-info">Pilih Purchase Order dulu.</p>';
    document.getElementById("sp-kain-rekap").innerHTML = "";
    return;
  }
  document.getElementById("sp-gelar-form").innerHTML = spMuatHtml_("Memuat...");
  const urutMuat = spMuatMulai_("spMuatGelaran");   // v343 (PF-3)
  const idPoMinta = window.SP_PO_AKTIF;   // v343 (PF-3): lihat catatan di spMuatMarker
  Promise.all([
    fetch(SP_API_URL, { method: "POST", body: JSON.stringify({
      idToken: SP_ID_TOKEN, action: "getMarkerPO", idPurchaseOrder: idPoMinta }) })
      .then(function (r) { return r.json(); }, spTandaiJaringan_),
    fetch(SP_API_URL, { method: "POST", body: JSON.stringify({
      idToken: SP_ID_TOKEN, action: "getRekapKainPO", idPurchaseOrder: idPoMinta }) })
      .then(function (r) { return r.json(); }, spTandaiJaringan_),
    fetch(SP_API_URL, { method: "POST", body: JSON.stringify({
      idToken: SP_ID_TOKEN, action: "getRingkasanGelaranPO", idPurchaseOrder: idPoMinta }) })
      .then(function (r) { return r.json(); }, spTandaiJaringan_),
    fetch(SP_API_URL, { method: "POST", body: JSON.stringify({
      idToken: SP_ID_TOKEN, action: "getRollPO", idPurchaseOrder: idPoMinta }) })
      .then(function (r) { return r.json(); }, spTandaiJaringan_)
  ])
  .then(function (hasil) {
    if (spMuatBasi_("spMuatGelaran", urutMuat)) return;   // v343 (PF-3): jawaban basi
    window.SP_MARKER = (hasil[0] && hasil[0].marker) || [];
    window.SP_MARKER_PO = idPoMinta;   // v343 (PF-3): daftar marker tahu PO-nya sendiri
    window.SP_PO_SIZE = (hasil[0] && hasil[0].sizeTersedia) || [];
    window.SP_PO_WARNA = (hasil[0] && hasil[0].warna) || [];
    window.SP_PO_ITEM = (hasil[0] && hasil[0].item) || {};
    window.SP_PO_DAFTAR_ITEM = (hasil[0] && hasil[0].daftarItem) || [];
    // PO baru = daftar item baru. Indeks yang diingat dari PO sebelumnya bisa
    // menunjuk item yang tidak ada lagi, atau -- lebih berbahaya -- item lain
    // yang kebetulan ada di posisi yang sama.
    window.SP_GL_ITEM_IDX = 0;
    window.SP_GL_MODE = "";   // PO baru (atau muat ulang sesudah simpan) = belum ada jenis yang dipilih
    window.SP_PO_KAIN = (hasil[0] && hasil[0].jenisKain) || [];
    window.SP_KAIN = (hasil[1] && hasil[1].kain) || [];
    window.SP_KAIN_AMBANG = hasil[1] || {};
    window.SP_SET_LENGKAP = (hasil[2] && hasil[2].setLengkap) || [];
    window.SP_RECUT = (hasil[2] && hasil[2].recut) || {};
    window.SP_DAFTAR_GELARAN = (hasil[2] && hasil[2].daftarGelaran) || [];
    // v143: kode kain RENCANA per (warna, slot) dari order -- dipakai mengisi
    // kotak Kode Kain otomatis. Saran, bukan paksaan.
    window.SP_BAHAN_RENCANA = (hasil[2] && hasil[2].bahanRencana) || { peta: {}, semuaKode: [] };
    window.SP_LINE_GELARAN = (hasil[2] && hasil[2].daftarLine) || [];   // v154
    window.SP_SARAN_KOMPONEN = (hasil[2] && hasil[2].saranKomponen) || [];
    window.SP_ROLL = (hasil[3] && hasil[3].kain) || [];
    spRenderFormGelaran_();
    spRenderDaftarGelaran_();
    spRenderSetLengkap_();
    spRenderRekapKain_();
    spRenderRecut_();
    spRenderRoll_();
  })
  .catch(function (e) {
    if (spMuatBasi_("spMuatGelaran", urutMuat)) return;   // v343 (PF-3): jawaban basi
    document.getElementById("sp-gelar-form").innerHTML =
      '<p class="sp-info">' + spEsc_(spPesanGalat_(e, "Muat gelaran")) + '</p>';
  });
}

/* ---------- Tab Gelaran tanpa jenis bawaan (Des 2026) ----------
   Terukur di data hidup (lihatCuttingRoll, 4 PO terbaru, 10 Des 2026): 216 gelaran normal, SEMUANYA dicatat lewat halaman Cutting
   per roll ("tanpa roll 0"); satu-satunya gelaran yang lahir dari tab ini adalah 1 re-cut. Jadi form ini de-facto form Re-cut /
   Panel klien, tapi masih terbuka dalam mode Gelaran normal -- jalur catat KEDUA yang melewati roll (gelaran dari sini tampil
   sebagai "tanpa roll" di neraca per roll). Karena itu tidak ada mode bawaan; isian baru muncul sesudah jenisnya dipilih. */
function spGlPengarahHtml_() {
  const po = window.SP_PO_AKTIF || "";
  return '<div class="sp-gl-pengarah"><div><b>Gelaran normal dicatat di halaman Cutting per roll.</b> ' +
    '<small>Di sana panjang, lapis, dan sisa tiap roll tercatat sekaligus &#8212; neraca kain per roll hanya lengkap kalau gelarannya dicatat di sana.</small></div>' +
    '<a class="sp-btn-kecil sp-gl-pengarah-btn" href="/p/cutting.html?po=' + encodeURIComponent(po) + '" rel="noopener" target="_blank">Buka Cutting per roll &#8599;</a></div>';
}
/** Isian form tampil hanya sesudah jenis gelaran DIPILIH; pilihan diingat selama PO yang sama (ganti item merender ulang form). */
function spGlIsiTampil_() {
  const r = document.querySelector('input[name="sp-gl-jenis"]:checked');
  window.SP_GL_MODE = r ? r.value : "";
  const isi = document.getElementById("sp-gl-isi");
  if (isi) isi.classList.toggle("hidden", !r);
  const awas = document.getElementById("sp-gl-awas-normal");
  if (awas) awas.classList.toggle("hidden", !(r && r.value === "Normal"));
}
function spGlModePulih_() {
  if (!window.SP_GL_MODE) return;
  Array.prototype.forEach.call(document.querySelectorAll('input[name="sp-gl-jenis"]'), function (r) { r.checked = r.value === window.SP_GL_MODE; });
}
/** Kode marker sebuah gelaran, dari daftar marker PO yang sudah dimuat tab ini. */
function spGlKodeMarker_(idMarker) {
  const m = (window.SP_MARKER || []).filter(function (x) { return x.idMarker === idMarker; })[0];
  return m ? (m.kodeMarker || idMarker) : (idMarker || "-");
}
function spGlTgl_(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[3] + "/" + m[2] + "/" + m[1] : (iso || "-");
}
/** Ringkasan gelaran AKTIF: pcs (hanya gelaran normal yang menghasilkan baju) dan kain per satuan. */
function spGlNormal_(g) { const j = String(g.jenisGelaran || "").toLowerCase(); return j !== "re-cut" && !/panel/.test(j); }
function spGlTotalTeks_(daftar) {
  let pcs = 0, adaLain = false; const kain = {};
  daftar.forEach(function (g) {
    if (g.dibatalkan) return;
    if (spGlNormal_(g)) pcs += Number(g.total) || 0; else adaLain = true;   // re-cut & panel klien punya qty, tapi bukan baju baru
    const s = g.satuanKain || "m";
    kain[s] = (kain[s] || 0) + (Number(g.kainTerpakai) || 0);
  });
  const teksKain = Object.keys(kain).map(function (s) { return (Math.round(kain[s] * 100) / 100).toLocaleString("id-ID") + " " + s; }).join(" + ");
  return ' &#183; <b>' + pcs.toLocaleString("id-ID") + ' pcs</b>' + (adaLain ? ' dari gelaran normal' : '') + (teksKain ? ' &#183; kain ' + spEsc_(teksKain) : '');
}

function spRenderFormGelaran_() {
  // Marker disaring per ITEM terpilih. Marker milik (artikel, style) --
  // menampilkan marker Kemeja Long Sleeve saat menggelar Short Sleeve akan
  // menghasilkan potongan yang tercatat di style yang salah.
  //
  // Kalau tidak ada marker yang cocok, JANGAN kosongkan daftarnya: marker lama
  // yang style-nya belum diisi jadi tidak bisa dipakai sama sekali, dan orang
  // terjebak tanpa penjelasan.
  const itemAktif = spItemGelaranTerpilih_();
  const semuaMarker = (window.SP_MARKER || []).filter(function (m) {
    return String(m.status || "").toLowerCase() !== "batal" && m.pcsPerLapis > 0;
  });
  const cocokItem = semuaMarker.filter(function (m) {
    if (!itemAktif.style) return true;
    return !m.style || m.style === itemAktif.style;
  });
  const marker = cocokItem.length ? cocokItem : semuaMarker;
  if (!marker.length) {
    document.getElementById("sp-gelar-form").innerHTML =
      '<p class="sp-info">Belum ada marker yang siap dipakai. Minta tim pola mengisinya dulu ' +
      'di tab Marker.</p>';
    return;
  }
  // Warna juga bercadangan: kalau backend belum mengirimnya, ambil dari data
  // cutting. Kalau dua-duanya kosong, form tetap tampil dengan input teks --
  // form yang mati total lebih buruk daripada form yang harus diketik manual.
  // Item aktif dipakai DUA saringan di bawah (warna dan jenis kain) --
  // dua-duanya milik (artikel+style), bukan milik PO.
  const itemAktifGl = (window.SP_PO_DAFTAR_ITEM || [])[spItemGelaranIdx_()] || {};

  // Warna mengikuti ITEM yang dipilih (v90, menyusul kain di v89): baris
  // Rincian SO milik item ini saja -- warna koko tidak ditawarkan saat yang
  // digelar Denara Dress. Cadangan berjenjang kalau backend lama: gabungan
  // se-PO, lalu dari data cutting (disaring style item kalau ada).
  let warna = (itemAktifGl.warna && itemAktifGl.warna.length)
    ? itemAktifGl.warna.slice()
    : (window.SP_PO_WARNA || []);
  if (!warna.length && window.SP_CUT && window.SP_CUT.baris) {
    warna = window.SP_CUT.baris
      .filter(function (b) {
        return !itemAktifGl.style || !b.style || b.style === itemAktifGl.style;
      })
      .map(function (b) { return b.warna; })
      .filter(function (w, i, a) { return w && a.indexOf(w) === i; });
  }
  // Jenis kain dari konteks PO (komposisi artikel + kain klien). Versi pertama
  // mengambilnya dari REKAP -- yang isinya cuma kain yang sudah ada
  // penerimaannya. Untuk PO tanpa catatan kain klien, satu-satunya pilihan jadi
  // "(tanpa nama)" dan tidak ada yang bisa dipilih.
  // Jenis kain mengikuti ITEM yang dipilih (v89). Komposisi kain milik
  // (artikel+style), bukan milik PO -- kain Motif Koko tidak boleh
  // ditawarkan saat yang digelar Denara Dress. Backend (marker-gelaran.gs)
  // mengirim daftar per item di daftarItem[i].jenisKain sejak perbaikan
  // Agustus 2026; SP_PO_KAIN (gabungan semua item) jadi cadangan kalau
  // backend yang terpasang masih versi lama, lalu cadangan terakhir dari
  // rekap kain -- form yang mati total lebih buruk daripada daftar yang
  // kurang presisi. Ganti item -> spGantiItemGelaran_ -> render ulang ->
  // daftar ini ikut berganti.
  let kain = (itemAktifGl.jenisKain && itemAktifGl.jenisKain.length)
    ? itemAktifGl.jenisKain.slice()
    : (window.SP_PO_KAIN || []);
  if (!kain.length) {
    kain = (window.SP_KAIN || []).map(function (k) { return k.jenis; })
      .filter(function (x) { return x && x !== "(tanpa nama)"; });
  }

  // Pilihan ITEM (artikel + style). Satu artikel bisa punya beberapa style
  // dengan warna yang sama -- tanpa pilihan ini, potongan Kemeja Long Sleeve
  // dan Short Sleeve tercampur jadi satu dan set lengkapnya salah.
  //
  // Ditampilkan HANYA kalau PO punya lebih dari satu item. Untuk order biasa,
  // dropdown berisi satu pilihan cuma menambah langkah tanpa gunanya.
  const daftarItem = window.SP_PO_DAFTAR_ITEM || [];
  const perluPilihItem = daftarItem.length > 1;
  const itemIdx = spItemGelaranIdx_();

  document.getElementById("sp-gelar-form").innerHTML =
    spGlPengarahHtml_() +
    (perluPilihItem
      ? '<div class="sp-grid3">' +
          '<label>Item (artikel &#183; style)' +
            '<select id="sp-gl-item" onchange="spGantiItemGelaran_(this.value)">' +
              daftarItem.map(function (it, idx) {
                return '<option' + (idx === itemIdx ? ' selected="selected"' : '') +
                  ' value="' + idx + '">' +
                  spEsc_(it.artikel) + (it.style ? ' &#183; ' + spEsc_(it.style) : '') +
                  '</option>';
              }).join("") +
            '</select></label>' +
        '</div>' +
        '<p class="sp-info">PO ini punya ' + daftarItem.length + ' item. Pilih yang ' +
          'sedang digelar &#8212; potongan tiap style dihitung terpisah.</p>'
      : '') +
    // Pemilih mode di paling atas: seluruh perilaku form berubah dari sini,
    // jadi keputusannya harus diambil SEBELUM mengisi apa pun -- bukan sesudah
    // semua terisi lalu baru sadar salah mode.
    '<p class="sp-info sp-gl-mode-judul">Yang dicatat di tab ini &#8212; pilih jenisnya:</p>' +
    '<div class="sp-mode">' +
      '<label class="sp-mode-opsi"><input name="sp-gl-jenis" onchange="spUbahModeGelaran_()" ' +
        'type="radio" value="Re-cut"/>' +
        '<span><b>Re-cut</b><small>ganti panel cacat &#183; kain saja</small></span></label>' +
      // v149: panel yang dipotong khusus atas permintaan klien (biasanya
      // mengejar photoshoot, dijahit sendiri di tempat mereka). Mekanismenya
      // sama dengan re-cut, tapi ARTINYA berlawanan -- re-cut itu pemborosan
      // yang ingin ditekan, ini pekerjaan yang diminta. Dipisah supaya angka
      // "kain untuk mengganti panel cacat" tidak tercemar.
      '<label class="sp-mode-opsi"><input name="sp-gl-jenis" onchange="spUbahModeGelaran_()" ' +
        'type="radio" value="Panel Klien"/>' +
        '<span><b>Panel klien</b><small>diminta klien &#183; kain saja</small></span></label>' +
      '<label class="sp-mode-opsi"><input name="sp-gl-jenis" onchange="spUbahModeGelaran_()" type="radio" value="Normal"/>' +
        '<span><b>Gelaran normal</b><small>tanpa roll &#183; cara lama</small></span></label>' +
    '</div>' +
    '<p class="sp-info sp-gl-awas-normal hidden" id="sp-gl-awas-normal">Gelaran yang dicatat dari sini <b>tidak terhubung ke roll</b>: ' +
      'di neraca per roll ia tampil sebagai &#8220;gelaran tanpa roll&#8221; dan sisa rollnya tidak ikut terhitung. ' +
      'Pakai hanya kalau kainnya memang tidak dicatat per roll.</p>' +
    '<div class="hidden" id="sp-gl-isi">' +
    // Panel matriks berdiri SENDIRI, di LUAR .sp-grid3. Versi pertamanya disisipkan di dalam grid
    // tiga kolom itu, jadi seluruh tabelnya terjepit jadi satu sel selebar sepertiga layar --
    // nama marker terpecah per huruf -- dan </div> penutupnya menutup elemen yang salah sehingga
    // Jumlah Lapis serta Kode Kain milik form satuan bocor keluar padahal formnya sedang
    // disembunyikan. Ujinya LOLOS karena ia memeriksa kelas dan jumlah sel, bukan apa yang
    // benar-benar terlihat. Sekarang blok #sp-gl-satuan membungkus SELURUH form satuan berikut
    // grid-nya, bukan dibuka di tengah-tengah.
    '<div id="sp-gb-panel">' + spGbPanelHtml_(marker, warna, kain) + '</div>' +
    '<div class="hidden" id="sp-gl-satuan">' +
    '<div class="sp-grid3">' +
      '<label>Marker<select id="sp-gl-marker" onchange="spMarkerGelaranGanti_()">' +
        '<option value="">(tanpa marker &#8212; potong manual)</option>' +
        marker.map(function (m) {
          return '<option data-panjang="' + m.panjangMarker + '" data-pcs="' + m.pcsPerLapis +
            '" data-allow="' + (m.allowancePerLapis !== undefined ? m.allowancePerLapis : 0.02) +
            '" data-kain="' + spEsc_(m.jenisKain || "") +
            '" data-susun="' + spEsc_(JSON.stringify(m.susunanSize)) + '" value="' + m.idMarker + '">' +
            spEsc_(m.kodeMarker || m.idMarker) + " &#183; " + spNumPendek_(m.panjangMarker) + "m &#183; " +
            m.pcsPerLapis + " pcs/lapis" +
            (m.jenisKain ? (" &#183; " + spEsc_(m.jenisKain)) : "") +
            (m.komponen ? (" &#183; " + spEsc_(m.komponen)) : "") +
            (m.warisan ? " &#183; dari " + spEsc_(m.poAsal) : "") + "</option>";
        }).join("") +
      '</select></label>' +
      '<label>Warna' +
        (warna.length
          ? '<select id="sp-gl-warna" onchange="spIsiKodeKain_()">' + warna.map(function (w) {
              return '<option value="' + spEsc_(w) + '">' + spEsc_(w) + '</option>';
            }).join("") + '</select>'
          : '<input id="sp-gl-warna" onchange="spIsiKodeKain_()" ' +
            'placeholder="ketik nama warna" type="text"/>') +
      '</label>' +
      '<label>Jenis Kain' +
        (kain.length
          ? '<select id="sp-gl-kain" onchange="spIsiKodeKain_()">' + kain.map(function (k) {
              return '<option value="' + spEsc_(k) + '">' + spEsc_(k) + '</option>';
            }).join("") + '</select>'
          : '<input id="sp-gl-kain" onchange="spIsiKodeKain_()" ' +
            'placeholder="ketik jenis kain" type="text"/>') +
      '</label>' +
    (kain.length ? '' :
      '<p class="sp-info sp-size-catatan">Daftar kain kosong. Isi Komposisi Kain di ' +
      'Edit Order (panel ARTIKEL) atau Kain Dari Klien di order &#8212; setelah itu ' +
      'pilihannya muncul di sini. Sementara boleh diketik manual.</p>') +
    '</div>' +
    '<div class="sp-grid3">' +
      '<label>Jumlah Lapis<input id="sp-gl-lapis" min="1" oninput="spHitungGelaran_()" ' +
        'placeholder="0" type="number"/></label>' +
      '<label>Tanggal<input id="sp-gl-tanggal" type="date" value="' +
        spHariIniLokal_() + '"/></label>' +
      '<label>Allowance/lapis (m)<input id="sp-gl-allow" inputmode="decimal" oninput="spHitungGelaran_()" ' +
        'type="text"/></label>' +
    '</div>' +
    '<div class="sp-grid3">' +
      // v143: KODE kain yang benar-benar digelar. "Jenis Kain" di atas itu
      // SLOT (Brokat/Polos); ini barang fisiknya. Satu slot bisa terisi lebih
      // dari satu kode dalam satu PO -- beda batch, atau diganti kain lain
      // berwarna sama karena stok kurang. Terisi otomatis dari rencana order,
      // boleh ditimpa kalau kenyataannya beda.
      '<label>Kode Kain<input id="sp-gl-kodekain" list="sp-datalist-kodekain" ' +
        'placeholder="terisi dari order &#183; ubah bila beda" type="text"/></label>' +
      '<label>Catatan<input id="sp-gl-catatan" placeholder="opsional" type="text"/></label>' +
    '</div>' +
    '<datalist id="sp-datalist-kodekain">' +
      ((window.SP_BAHAN_RENCANA && window.SP_BAHAN_RENCANA.semuaKode) || [])
        .map(function (k) { return '<option value="' + spEsc_(k) + '"></option>'; }).join("") +
    '</datalist>' +
    // JANGAN self-closing. Di XML <div/> sah, tapi innerHTML browser
    // menafsirkannya sebagai div yang TIDAK ditutup -- tombol Simpan di
    // bawahnya jadi ANAK div ini, lalu ikut terhapus setiap kali
    // spHitungGelaran_ menulis ulang isinya. Gejalanya: tombol Simpan Gelaran
    // hilang dan satu-satunya tombol yang tersisa adalah Simpan Hasil Ukur.
    // Blok re-cut disembunyikan di mode normal. Ditampilkan/disembunyikan,
    // bukan dirender ulang -- supaya isian yang sudah diketik tidak hilang
    // kalau operator berganti mode bolak-balik.
    '<div class="sp-recut-blok hidden" id="sp-gl-recut">' +
      '<div class="sp-grid3">' +
        '<label id="sp-gl-lbl-komponen">Komponen yang diganti' +
          '<input id="sp-gl-komponen" list="sp-dl-komponen-gl" ' +
            'placeholder="mis. Lengan" type="text"/></label>' +
        '<label id="sp-gl-lbl-alasan">Alasan<input id="sp-gl-alasan" placeholder="mis. kain sobek" type="text"/></label>' +
        '<label>Kain terpakai (m)<input id="sp-gl-kain-manual" min="0" ' +
          'inputmode="decimal" oninput="spHitungGelaran_()" placeholder="0" type="text"/></label>' +
      '</div>' +
      // v154: kotak "Untuk Line" -- OPSIONAL. Gunanya menjawab pertanyaan yang
      // sekarang tidak bisa dijawab sama sekali: panel apa yang paling sering
      // cacat, dan apakah polanya menumpuk di satu line. Yang pertama menunjuk
      // ke mutu potong, yang kedua ke cara kerja atau mesin di line itu.
      // Kosong tidak menghalangi simpan -- memaksanya diisi hanya akan membuat
      // orang memilih asal, dan data asal lebih buruk daripada kolom kosong.
      '<div id="sp-gl-untukline-blok">' +
        '<label>Untuk line <small>(opsional)</small>' +
          '<select id="sp-gl-untukline">' +
            '<option value="">-- tidak dicatat --</option>' +
            (window.SP_LINE_GELARAN || []).map(function (l) {
              return '<option value="' + spEsc_(l.idLine) + '">' + spEsc_(l.namaLine) +
                (l.lokasi ? " (" + spEsc_(l.lokasi) + ")" : "") + '</option>';
            }).join("") +
          '</select></label>' +
        // v185: jejak sesi QC Potong yang minta re-cut ini. Terisi otomatis
        // dari QC Potong terakhir yang berafkir (window.SP_RECUT_QC_GELARAN);
        // boleh diedit/dihapus. Nilainya menyambung baris kain ini dengan
        // baris koreksi dan baris potong pengganti di SD Hasil Cutting.
        '<label>Dari QC Potong <small>(opsional, ID QC)</small>' +
          '<input type="text" id="sp-gl-recut-qc" placeholder="mis. QC-..." value="' +
            spEsc_((window.SP_RECUT_QC_GELARAN && window.SP_RECUT_QC_GELARAN.idQC) || "") + '"/></label>' +
      '</div>' +
      spDatalistKomponen_("sp-dl-komponen-gl") +
      '<p class="sp-info" id="sp-gl-recut-hint">Re-cut TIDAK menambah jumlah baju &#8212; bajunya sudah terhitung ' +
        'waktu dipotong pertama. Yang bertambah cuma pemakaian kain.</p>' +
      // v154: kesalahan paling mahal di alur ini, dicegah dengan satu kalimat.
      // Kalau panel pengganti dicatat sebagai pembagian baru, line tercatat
      // menerima lebih banyak daripada yang akan disetorkannya -- selisihnya
      // jadi hutang yang tidak akan pernah lunas, dan tidak ada layar mana pun
      // yang bisa membetulkannya belakangan. Pengembalian panel cacat punya
      // akibat kembar: pool menawarkan barang yang sudah rusak.
      '<p class="sp-info sp-gl-aturan" id="sp-gl-aturan-recut">' +
        '<b>Aturan:</b> panel pengganti diserahkan langsung ke line &#8212; ' +
        'JANGAN dicatat lagi sebagai pembagian baru di tab Bagi ke Line. ' +
        'Panel cacatnya juga jangan dikembalikan lewat form pengembalian setoran.' +
      '</p>' +
    '</div>' +
    '<div class="sp-hitung" id="sp-gl-hasil"></div>' +
    '<button class="sp-simpan-btn" onclick="spSimpanGelaran()" type="button">Simpan Gelaran</button>' +
    '</div>' +
    '</div>';
  spGlModePulih_();
  spGbUbah_();
  spUbahModeGelaran_();
}

/**
 * Pratinjau hasil SEBELUM disimpan. Ini yang membuat "satu angka diketik" terasa
 * aman: operator melihat 30 lapis jadi berapa pcs dan berapa meter kain sebelum
 * menekan simpan, bukan sesudahnya.
 */
/** Mode gelaran berubah -> tampilkan/sembunyikan blok re-cut, hitung ulang. */
function spUbahModeGelaran_() {
  spGlIsiTampil_();
  const mode = spModeGelaran_();
  // Re-cut dan Panel Klien berbagi SATU blok isian -- yang dibutuhkan sama
  // persis (komponen, alasan, kain manual). Yang berbeda cuma kata-katanya,
  // dan itu penting: "komponen yang diganti" tidak masuk akal untuk panel
  // yang diserahkan ke klien.
  const bukanBaju = (mode === "Re-cut" || mode === "Panel Klien");

  // MATRIKS HANYA UNTUK GELARAN NORMAL. Re-cut dan Panel Klien menuntut komponen dan alasan yang
  // KHAS satu kejadian ("Lengan", "kain sobek") -- keduanya tidak punya arti kalau disebar ke
  // seluruh sel marker x warna, dan keduanya memang peristiwa tunggal, bukan pekerjaan borongan.
  // Jadi kedua mode itu memakai form satuan yang sudah ada, persis seperti revisi marker memakai
  // form satuannya sendiri sejak v330.
  const panelMx = document.getElementById("sp-gb-panel");
  const formSatuan = document.getElementById("sp-gl-satuan");
  if (panelMx) panelMx.classList.toggle("hidden", bukanBaju);
  if (formSatuan) formSatuan.classList.toggle("hidden", !bukanBaju);

  const blok = document.getElementById("sp-gl-recut");
  if (blok) blok.classList.toggle("hidden", !bukanBaju);
  if (bukanBaju) {
    const panel = mode === "Panel Klien";
    const lblK = document.getElementById("sp-gl-lbl-komponen");
    const lblA = document.getElementById("sp-gl-lbl-alasan");
    const inpK = document.getElementById("sp-gl-komponen");
    const inpA = document.getElementById("sp-gl-alasan");
    const hint = document.getElementById("sp-gl-recut-hint");
    // Teks label diganti lewat childNodes[0] supaya elemen <input> di
    // dalamnya tidak ikut tertimpa -- innerHTML akan menghapusnya berikut
    // isian yang sudah diketik.
    if (lblK && lblK.childNodes[0]) {
      lblK.childNodes[0].nodeValue = panel ? "Panel yang diserahkan" : "Komponen yang diganti";
    }
    if (lblA && lblA.childNodes[0]) {
      lblA.childNodes[0].nodeValue = panel ? "Keperluan" : "Alasan";
    }
    if (inpK) inpK.placeholder = panel ? "mis. Badan Depan" : "mis. Lengan";
    if (inpA) inpA.placeholder = panel ? "mis. photoshoot klien" : "mis. kain sobek";
    if (hint) {
      hint.innerHTML = panel
        ? "Panel ini keluar pabrik dan tidak akan kembali jadi baju di sini. " +
          "Jumlah baju TIDAK bertambah &#8212; yang bertambah cuma pemakaian kain."
        : "Re-cut TIDAK menambah jumlah baju &#8212; bajunya sudah terhitung " +
          "waktu dipotong pertama. Yang bertambah cuma pemakaian kain.";
    }
    // v154: dua hal ini cuma masuk akal untuk RE-CUT. Panel klien tidak
    // diserahkan ke line mana pun -- menampilkan "Untuk line" di situ
    // mengundang orang mengisinya, dan aturan soal pembagian ke line justru
    // membingungkan karena tidak ada pembagian yang terlibat.
    const blokLine = document.getElementById("sp-gl-untukline-blok");
    const aturan = document.getElementById("sp-gl-aturan-recut");
    if (blokLine) blokLine.classList.toggle("hidden", panel);
    // v185: form bisa saja sudah dirender SEBELUM QC Potong disimpan -- isi
    // prefill saat mode Re-cut dipilih, hanya kalau kotaknya masih kosong.
    const kotakQC = document.getElementById("sp-gl-recut-qc");
    if (!panel && kotakQC && !kotakQC.value && window.SP_RECUT_QC_GELARAN) {
      kotakQC.value = window.SP_RECUT_QC_GELARAN.idQC || "";
    }
    if (aturan) aturan.classList.toggle("hidden", panel);
    // Nilai ikut dikosongkan saat pindah ke Panel Klien -- kotak tersembunyi
    // yang masih menyimpan pilihan lama akan ikut terkirim diam-diam.
    if (panel) {
      const selLine = document.getElementById("sp-gl-untukline");
      if (selLine) selLine.value = "";
    }
  }
  // Penanda visual mode aktif dipasang dari sini, bukan lewat :has() di CSS --
  // selektor itu belum didukung browser lama.
  document.querySelectorAll(".sp-mode-opsi").forEach(function (el) {
    const inp = el.querySelector("input");
    el.classList.toggle("aktif", !!(inp && inp.checked));
  });
  spHitungGelaran_();
}

/**
 * ID line -> nama yang bisa dibaca. Kalau daftarnya belum termuat, ID-nya
 * dikembalikan apa adanya: menampilkan ID mentah jauh lebih baik daripada
 * kosong, karena masih bisa dicocokkan dengan sheet.
 */
function spNamaLine_(idLine) {
  const d = (window.SP_LINE_GELARAN || []).filter(function (l) { return l.idLine === idLine; })[0];
  return d ? d.namaLine : idLine;
}

/** Mode gelaran terpilih: "Normal" | "Re-cut" | "Panel Klien". */
/** Penjaga di JALUR AKSI, bukan cuma di tampilan: form gelaran tidak punya jenis bawaan dan tombol Simpan tersembunyi sampai
 *  jenisnya dipilih -- tetapi spModeGelaran_ membaca "tidak ada yang terpilih" sebagai Normal, jadi pemanggil lain mana pun akan
 *  menyimpan gelaran NORMAL tanpa ada yang memilihnya. Form yang pilihan jenisnya belum terender sama sekali tidak dihalangi. */
function spGlJenisDipilih_() {
  if (!document.querySelector('input[name="sp-gl-jenis"]')) return true;
  if (document.querySelector('input[name="sp-gl-jenis"]:checked')) return true;
  alert("Pilih dulu jenis gelarannya: Re-cut, Panel klien, atau Gelaran normal.");
  return false;
}

function spModeGelaran_() {
  const r = document.querySelector('input[name="sp-gl-jenis"]:checked');
  return (r && r.value) ? r.value : "Normal";
}

/** Dua mode yang memakai kain tanpa menghasilkan baju baru. */
function spModeRecut_() {
  const m = spModeGelaran_();
  return m === "Re-cut" || m === "Panel Klien";
}

/**
 * v143: isi kotak Kode Kain dari rencana order untuk (warna, jenis kain)
 * yang sedang dipilih.
 *
 * TIDAK menimpa isian yang sudah diketik manual -- kalau operator sengaja
 * menulis kode lain (roll diganti, batch beda), pilihan warna/kain berikutnya
 * tidak boleh menghapusnya diam-diam. Penanda "dari rencana" disimpan di
 * data-attribute, bukan dibaca dari teksnya: identitas data tidak pernah
 * bersandar pada apa yang kebetulan tampil.
 */
function spIsiKodeKain_() {
  const kotak = document.getElementById("sp-gl-kodekain");
  if (!kotak) return;
  const rencana = (window.SP_BAHAN_RENCANA && window.SP_BAHAN_RENCANA.peta) || {};
  const warna = (document.getElementById("sp-gl-warna") || {}).value || "";
  const kain = (document.getElementById("sp-gl-kain") || {}).value || "";
  const norm = function (s) { return String(s || "").trim().toLowerCase().replace(/\s+/g, " "); };
  const kode = rencana[norm(warna) + "||" + norm(kain)] || "";

  const isiSekarang = String(kotak.value || "").trim();
  const dariRencana = kotak.getAttribute("data-dari-rencana") || "";
  // Boleh ditimpa hanya kalau kosong, atau isinya memang hasil isian otomatis
  // sebelumnya (bukan ketikan manusia).
  if (isiSekarang && isiSekarang !== dariRencana) return;
  kotak.value = kode;
  kotak.setAttribute("data-dari-rencana", kode);
}

/* ============================================================
 * DAFTAR BENTANGAN -- satu baris = satu gelaran
 * ============================================================
 *
 * Menggantikan panel MATRIKS (marker x warna) yang hidup satu hari di v333/v334.
 *
 * Femri, 11 Sep 2026: *"yang tidak ada di form ini adalah field kode kain tiap warna dan jenis
 * kain, jadi setiap kode marker itu biasanya mewakili jenis kain, dan setiap jenis kain bisa
 * banyak warna, dan setiap warna memiliki kode kain, jadi urutannya pilih marker, jenis kain,
 * warna, kode kain, allowance, jumlah lapis. redesain formnya.. jangan tampilkan semua marker
 * sekaligus seperti sekarang karena tidak semua marker digunakan saat gelaran."*
 *
 * Dia benar, dan dua pengukuran sesudahnya membantah dua keputusan saya di matriks:
 *
 * 1. KODE KAIN BUKAN MILIK WARNA. Matriks menaruhnya di kepala kolom warna. Diukur: pada
 *    260901/Abelia satu hari, warna "Warna A" memakai TIGA kode -- CERUTYCNA, ARMANICN67,
 *    LUNASOFTCN36 -- dan ketiganya jenis kain yang berbeda. Kode kain milik pasangan
 *    (JENIS KAIN x WARNA), persis kalimat Femri, dan persis kunci `SP_BAHAN_RENCANA.peta`
 *    ("warna||jenisKain") yang sudah lama ada di sistem ini. Kotak per kolom warna akan
 *    menempelkan CERUTYCNA ke baris Armani.
 *
 * 2. MARKER TANPA JENIS KAIN BUKAN KASUS PINGGIR. Diukur: 52 dari 243 marker aktif (21%) kolom
 *    Jenis Kain-nya KOSONG. `simpanGelaran_` menolak payload tanpa jenisKain, dan matriks
 *    mengirim `m.jenisKain` apa adanya -- jadi satu dari lima marker PASTI gagal disimpan lewat
 *    matriks. Form satuan lama aman karena operator memilih kainnya sendiri. Cacat itu saya
 *    rilis pagi ini dan ditemukan saat merancang penggantinya.
 *
 * KENAPA DAFTAR, BUKAN MATRIKS. Matriks menampilkan SEMUA marker x SEMUA warna; di layar Femri
 * mayoritas selnya kosong. Daftar mulai kosong dan tumbuh sebanyak yang dipakai. Harganya: hari
 * tersibuk (20 marker x 5 warna = 72 baris) butuh lebih banyak klik -- dan itu dibayar tombol
 * "Tambah banyak" yang melahirkan baris dari kisi centang, tanpa satu pun kotak ketikan.
 *
 * TIDAK ADA TOMBOL SALIN LAPIS: diukur, jumlah lapis seragam antar warna cuma 36%, dan tidak ada
 * sumbu yang cukup rapat untuk disalin. Yang ditekan cuma perjalanan tangan -- Enter memindahkan
 * fokus ke kotak lapis baris berikutnya.
 */

/** "idMarker|warna" -> { lapis, tanggal } dari gelaran yang sudah tercatat (tanpa yang dibatalkan). */
/*
 * Ikon tombol aksi baris. Teks "salin"/"hapus" diganti ikon atas permintaan Femri (12 Sep 2026).
 *
 * DUA SYARAT yang tidak boleh ditawar, dan keduanya sudah pernah menggigit di proyek ini.
 * SATU: ikon TANPA teks hanya boleh dipakai kalau bentuknya sendiri sudah bercerita, karena
 * `title` TIDAK ADA di layar sentuh -- alasan yang sama kenapa sebab gagal gelaran ditulis
 * sebagai teks di barisnya, bukan tooltip (v335). Dua-gambar-bertumpuk dan tong sampah adalah
 * dua ikon yang paling tidak ambigu; "silang" sengaja TIDAK dipakai karena di dalam tabel ia
 * lebih sering dibaca "tutup" daripada "hapus". DUA: tiap tombol tetap membawa `aria-label`,
 * jadi yang memakai pembaca layar mendengar kata kerjanya, bukan "tombol".
 *
 * SVG-nya inline (bukan berkas) supaya tidak menambah satu pun permintaan jaringan ke halaman
 * yang sudah memuat 13 berkas, dan mewarisi `currentColor` supaya ikut tema tanpa aturan warna
 * kedua.
 */
const SP_IKON_GANDA =
  '<svg aria-hidden="true" focusable="false" height="15" viewBox="0 0 16 16" width="15">' +
    '<rect height="9" rx="1.6" width="8" x="5.8" y="5.8"/>' +
    '<path d="M10.2 3.4H4.3A1.7 1.7 0 0 0 2.6 5.1v6.1"/>' +
  '</svg>';
const SP_IKON_HAPUS =
  '<svg aria-hidden="true" focusable="false" height="15" viewBox="0 0 16 16" width="15">' +
    '<path d="M2.6 4.3h10.8"/>' +
    '<path d="M6.4 4.3V3.1a1 1 0 0 1 1-1h1.2a1 1 0 0 1 1 1v1.2"/>' +
    '<path d="M4.1 4.3l.6 8.3a1.3 1.3 0 0 0 1.3 1.2h4a1.3 1.3 0 0 0 1.3-1.2l.6-8.3"/>' +
    '<path d="M6.7 6.9v4.6M9.3 6.9v4.6"/>' +
  '</svg>';

function spGbSudah_() {
  const peta = {};
  (window.SP_DAFTAR_GELARAN || []).forEach(function (g) {
    if (String(g.status || "").toLowerCase() === "dibatalkan") return;
    const k = (g.idMarker || "") + "|" + (g.warna || "");
    if (!peta[k]) peta[k] = { lapis: 0, tanggal: "" };
    peta[k].lapis += Number(g.jumlahLapis) || 0;
    const t = String(g.tanggal || g.tanggalPotong || "").slice(0, 10);
    if (t && t > peta[k].tanggal) peta[k].tanggal = t;
  });
  return peta;
}

function spGbPetaMarker_() {
  const peta = {};
  (window.SP_MARKER || []).forEach(function (m) { peta[m.idMarker] = m; });
  return peta;
}

/**
 * Opsi marker DIKELOMPOKKAN per jenis kain.
 *
 * Femri: "setiap kode marker itu biasanya mewakili jenis kain". Optgroup mewujudkan hierarki itu
 * di tempat yang memang dilihat orang saat memilih, tanpa menambah satu medan pun. Marker tanpa
 * kain dikumpulkan di grup sendiri yang menyebut dirinya -- 21% dari markernya ada di situ, dan
 * menyembunyikannya berarti orang baru tahu saat penyimpanannya ditolak.
 */
/* Panjang marker DITAMPILKAN 2 desimal. Sumbernya bisa 2.569464, dan enam desimal itu noise yang
   memakan ~33px di label select yang ruangnya sudah diperebutkan. Hanya untuk TAMPILAN --
   perhitungan kain tetap memakai nilai aslinya (lihat spGbHitung_). */
function spNumPendek_(n) {
  const a = Number(n);
  if (!isFinite(a)) return (n === undefined || n === null) ? "" : String(n);
  return String(Math.round(a * 100) / 100);
}

function spGbOpsiMarkerHtml_(marker) {
  const grup = {};
  marker.forEach(function (m) {
    const k = m.jenisKain || "(belum berjenis kain)";
    (grup[k] = grup[k] || []).push(m);
  });
  return '<option value="">— pilih marker —</option>' +
    Object.keys(grup).sort(function (a, b) {
      // Grup tanpa kain selalu TERAKHIR: ia perlu terlihat, tapi bukan yang pertama ditawarkan.
      if (a.indexOf("(belum") === 0) return 1;
      if (b.indexOf("(belum") === 0) return -1;
      return a.localeCompare(b);
    }).map(function (k) {
      return '<optgroup label="' + spEsc_(k) + '">' + grup[k].map(function (m) {
        return '<option value="' + spEsc_(m.idMarker) + '">' +
          spEsc_(m.kodeMarker || m.idMarker) + ' &#183; ' + spNumPendek_(m.panjangMarker) + ' m &#183; ' +
          m.pcsPerLapis + ' pcs/lapis' + (m.komponen ? ' &#183; ' + spEsc_(m.komponen) : '') +
          '</option>';
      }).join("") + '</optgroup>';
    }).join("");
}

function spGbBarisHtml_(marker, warna, kain) {
  // Nomor urut cuma untuk menautkan <input list> ke <datalist> miliknya sendiri. Datalist harus
  // per baris karena isinya disaring per (jenis kain, warna) baris itu.
  window.SP_GB_URUT = (window.SP_GB_URUT || 0) + 1;
  const urut = window.SP_GB_URUT;
  return '<tr class="sp-gb-baris">' +
    '<td class="sp-gb-mk">' +
      '<select class="sp-gb-marker" onchange="spGbGantiMarker(this)">' +
        spGbOpsiMarkerHtml_(marker) + '</select>' +
      '<div class="sp-gb-baca"></div>' +
    '</td>' +
    '<td class="sp-gb-kain">' +
      '<select class="sp-gb-kain-pilih" onchange="spGbGantiKain(this)">' +
        '<option value="">— kain —</option>' +
        kain.map(function (k) { return '<option value="' + spEsc_(k) + '">' + spEsc_(k) + '</option>'; }).join("") +
      '</select>' +
    '</td>' +
    '<td><select class="sp-gb-warna" onchange="spGbGantiWarna(this)">' +
      '<option value="">— warna —</option>' +
      warna.map(function (w) { return '<option value="' + spEsc_(w) + '">' + spEsc_(w) + '</option>'; }).join("") +
      '</select></td>' +
    '<td class="sp-gb-kode-sel">' +
      '<input class="sp-gb-kode" list="sp-gb-dl-' + urut + '" placeholder="opsional" type="text"/>' +
      '<datalist id="sp-gb-dl-' + urut + '"></datalist>' +
    '</td>' +
    '<td><input class="sp-gb-allow" inputmode="decimal" oninput="spGbUbah_()" type="text"/></td>' +
    '<td><input class="sp-gb-lapis" inputmode="numeric" oninput="spGbUbah_()" ' +
      'onkeydown="spGbKunci(event, this)" placeholder="0" type="text"/></td>' +
    '<td class="sp-gb-hasil">' +
      '<span class="sp-gb-hasil-teks"></span>' +
      '<span class="sp-gb-sudah"></span>' +
      '<span class="sp-gb-galat"></span>' +
    '</td>' +
    '<td class="sp-gb-aksi">' +
      '<button aria-label="Gandakan baris ini" class="sp-gb-ikon" onclick="spGbSalin(this)" ' +
        'title="Gandakan baris ini" type="button">' + SP_IKON_GANDA + '</button>' +
      '<button aria-label="Hapus baris ini" class="sp-gb-ikon sp-gb-ikon-hapus" ' +
        'onclick="spGbHapus(this)" title="Hapus baris ini" type="button">' + SP_IKON_HAPUS + '</button>' +
    '</td>' +
  '</tr>';
}

function spGbPanelHtml_(marker, warna, kain) {
  if (!marker || !marker.length) {
    return '<p class="sp-info">Belum ada marker yang siap dipakai.</p>';
  }
  window.SP_GB_MARKER = marker;
  window.SP_GB_WARNA = warna || [];
  window.SP_GB_KAIN = kain || [];
  return '<div class="sp-gb">' +
    '<p class="sp-info">Satu baris = satu bentangan, sama persis dengan form satuan. ' +
    'Tambah baris sebanyak yang digelar &#8212; yang tidak digelar tidak perlu ada di sini.</p>' +
    '<div class="sp-grid3">' +
      '<label>Tanggal<input id="sp-gb-tanggal" type="date" value="' +
        spHariIniLokal_() + '"/></label>' +
      '<label>Catatan (untuk semua)<input id="sp-gb-catatan" placeholder="opsional" type="text"/></label>' +
    '</div>' +
    '<div class="sp-gb-gulung">' +
      '<table class="sp-gb-tabel" id="sp-gb-tabel">' +
        '<thead><tr>' +
          '<th>Marker</th><th>Jenis Kain</th><th>Warna</th><th>Kode Kain</th>' +
          '<th>Allow</th><th>Lapis</th><th>Hasil</th><th></th>' +
        '</tr></thead><tbody>' + spGbBarisHtml_(marker, warna || [], kain || []) + '</tbody>' +
      '</table>' +
    '</div>' +
    '<div class="sp-gb-tombol">' +
      '<button class="sp-mini" onclick="spGbTambah()" type="button">+ Tambah baris</button>' +
      '<button class="sp-mini" onclick="spGbBanyakBuka()" type="button">+ Tambah banyak &#8230;</button>' +
    '</div>' +
    '<div class="hidden" id="sp-gb-banyak"></div>' +
    '<div class="sp-hitung" id="sp-gb-ringkas"></div>' +
    '<div class="sp-gb-status" id="sp-gb-status"></div>' +
    '<button class="sp-simpan-btn" id="sp-gb-btn" onclick="spGbSimpan(this)" type="button">' +
      'Simpan Gelaran</button>' +
  '</div>';
}

function spGbTambah(idMarker, warnaTerpilih) {
  const tb = document.querySelector("#sp-gb-tabel tbody");
  if (!tb) return null;
  const tmp = document.createElement("tbody");
  tmp.innerHTML = spGbBarisHtml_(window.SP_GB_MARKER || [], window.SP_GB_WARNA || [],
    window.SP_GB_KAIN || []);
  const tr = tmp.firstChild;
  tb.appendChild(tr);
  if (idMarker) {
    const sel = tr.querySelector(".sp-gb-marker");
    sel.value = idMarker;
    spGbGantiMarker(sel);
  }
  if (warnaTerpilih) {
    const wn = tr.querySelector(".sp-gb-warna");
    wn.value = warnaTerpilih;
    spGbGantiWarna(wn);
  }
  spGbUbah_();
  return tr;
}

function spGbHapus(btn) {
  const tr = btn.closest("tr");
  const tb = tr.parentNode;
  tr.parentNode.removeChild(tr);
  // Jangan pernah menyisakan tabel tanpa baris: layar kosong tanpa kotak isian terbaca sebagai
  // rusak, bukan sebagai "belum ada isi".
  if (!tb.querySelector("tr")) spGbTambah();
  spGbUbah_();
}

/**
 * Salin baris: marker, jenis kain dan allowance IKUT; warna, kode kain dan lapis DIKOSONGKAN.
 * Yang disalin adalah yang melekat pada markernya; yang dikosongkan adalah yang membedakan satu
 * bentangan dari bentangan berikutnya. Menyalin warna berarti menawarkan baris kembar.
 */
function spGbSalin(btn) {
  const tr = btn.closest("tr");
  const mk = tr.querySelector(".sp-gb-marker").value;
  const baru = spGbTambah(mk);
  if (!baru) return;
  const allow = tr.querySelector(".sp-gb-allow").value;
  if (allow) baru.querySelector(".sp-gb-allow").value = allow;
  // Jenis kain SELALU ikut tersalin. Sampai v335 ia hanya disalin kalau kotaknya "terbuka"
  // (yaitu saat markernya tidak berkain) -- sisa dari masa ketika kain terkunci mengikuti marker.
  // Sekarang kain boleh diubah tangan, jadi menyalin baris tanpa membawa kainnya justru membuang
  // satu-satunya isian yang sengaja dikoreksi orang.
  const kp = tr.querySelector(".sp-gb-kain-pilih");
  if (kp && kp.value) {
    spGbPastikanOpsi_(baru.querySelector(".sp-gb-kain-pilih"), kp.value);
    baru.classList.remove("sp-gb-tanpa-kain");
  }
  const wn = baru.querySelector(".sp-gb-warna");
  if (wn) wn.focus();
}

/** Enter / panah bawah -> kotak lapis baris berikutnya. Shift+Enter / panah atas -> sebelumnya. */
function spGbKunci(ev, inp) {
  const turun = ev.key === "Enter" && !ev.shiftKey;
  const naik = (ev.key === "Enter" && ev.shiftKey) || ev.key === "ArrowUp";
  if (!turun && !naik && ev.key !== "ArrowDown") return;
  ev.preventDefault();
  const semua = Array.prototype.slice.call(document.querySelectorAll(".sp-gb-lapis"));
  const i = semua.indexOf(inp);
  const j = (naik ? i - 1 : i + 1);
  if (j >= 0 && j < semua.length) { semua[j].focus(); semua[j].select(); }
  else if (!naik) { const b = document.getElementById("sp-gb-btn"); if (b) b.focus(); }
}

/** Marker berganti -> jenis kain, allowance, dan baris baca-balik ikut. */
/**
 * Pastikan `pilih` punya opsi bernilai `nilai`, lalu pilih. Kembalikan true kalau ada isinya.
 *
 * Perlu karena jenis kain MARKER tidak selalu ada di daftar kain PO. Terukur 12 Sep 2026: 30 dari
 * 320 baris gelaran memakai jenis kain yang BERBEDA dari markernya, dan bentuk bedanya nyata --
 * marker menulis nama bahannya ("Toyobo") sementara gelaran menulis slot penyusun style
 * ("Polos"). Kalau nilai marker dipasang ke select yang tidak memuatnya, select diam-diam
 * menampilkan kosong dan orang mengira markernya belum berkain.
 */
function spGbPastikanOpsi_(pilih, nilai) {
  const v = String(nilai || "").trim();
  if (!v) { pilih.value = ""; return false; }
  const ada = Array.prototype.some.call(pilih.options, function (o) { return o.value === v; });
  if (!ada) {
    const o = document.createElement("option");
    o.value = v;
    o.textContent = v + " (dari marker)";
    pilih.appendChild(o);
  }
  pilih.value = v;
  return true;
}

function spGbGantiMarker(sel) {
  const tr = sel.closest("tr");
  const m = spGbPetaMarker_()[sel.value];
  const pilih = tr.querySelector(".sp-gb-kain-pilih");
  const baca = tr.querySelector(".sp-gb-baca");
  const allow = tr.querySelector(".sp-gb-allow");

  if (!m) {
    pilih.value = "";
    baca.textContent = ""; allow.value = "";
    tr.classList.remove("sp-gb-tanpa-kain");
    // DAFTAR dulu, baru isian awal -- urutan yang sama dengan cabang marker terisi di bawah.
    // v336 memanggil spGbKodeAwal_ saja di sini, jadi kotaknya benar-benar dikosongkan tapi
    // datalist dan placeholder-nya tertinggal: label "rencana order untuk Brokat Butter" dan
    // tulisan "dari rencana - bisa diganti" masih terbaca di baris yang sudah tidak punya marker.
    // Kosmetik, tapi ia berbohong tentang ADA-nya usulan, dan penanda yang berbohong saat kosong
    // adalah penanda yang tidak bisa dipercaya saat terisi.
    spGbDaftarKode_(tr);
    spGbKodeAwal_(tr);
    spGbUbah_(); return;
  }

  // JENIS KAIN = ISIAN AWAL, bukan kunci (Femri, 12 Sep 2026). v335 menguncinya sebagai teks
  // karena kain dianggap milik marker; diukur, 9,4% baris gelaran menyimpang dari markernya, jadi
  // kunci itu memaksa orang keluar dari form untuk kasus yang terjadi sekali dalam sebelas baris.
  // Yang tetap dipertahankan dari v335: marker TANPA jenis kain menandai barisnya, karena server
  // menolak payload tanpa jenisKain -- dan jawabannya mengajari markernya lewat
  // mgAjariJenisKainMarker_ di backend, yang tidak pernah menimpa sel yang sudah terisi.
  const adaKain = spGbPastikanOpsi_(pilih, m.jenisKain);
  tr.classList.toggle("sp-gb-tanpa-kain", !adaKain);

  const susun = m.susunanSize || {};
  const isiSusun = Object.keys(susun).map(function (sz) { return sz + ":" + susun[sz]; }).join(" ");
  baca.textContent = m.pcsPerLapis + " pcs/lapis" + (isiSusun ? " · " + isiSusun : "") +
    " · " + spNumPendek_(m.panjangMarker) + " m/lapis";

  // Allowance MILIK MARKER dan diisi ulang tiap ganti marker -- di layar Femri ada marker
  // beralowance 0 (motif panel, kain sudah terukur) bersebelahan dengan 0,02 (kain polos).
  // Membiarkan angka marker sebelumnya adalah cara allowance tertukar tanpa ada yang sadar.
  allow.value = (m.allowancePerLapis !== undefined && m.allowancePerLapis !== "")
    ? m.allowancePerLapis : "0.02";

  spGbDaftarKode_(tr);
  spGbKodeAwal_(tr);
  spGbUbah_();
}

function spGbGantiWarna(sel) {
  const tr = sel.closest("tr");
  spGbDaftarKode_(tr);
  spGbKodeAwal_(tr);
  spGbUbah_();
}

/** Jenis kain diubah tangan: usulan kode kain ikut berubah, karena kuncinya (kain x warna). */
function spGbGantiKain(sel) {
  const tr = sel.closest("tr");
  tr.classList.toggle("sp-gb-tanpa-kain", !sel.value);
  spGbDaftarKode_(tr);
  spGbKodeAwal_(tr);
  spGbUbah_();
}

/**
 * Kode rencana untuk pasangan (jenis kain, warna) baris ini, atau "" kalau tidak ada.
 *
 * Kuncinya bukan pilihan gaya -- diukur, satu warna bisa memakai tiga kode berbeda dalam sehari
 * (CERUTYCNA, ARMANICN67, LUNASOFTCN36 pada warna yang sama), dan yang membedakannya jenis kain.
 * `SP_BAHAN_RENCANA.peta` memang sudah berkunci "warna||jenisKain" -- granularitas yang sama.
 */
function spGbKodeRencana_(tr) {
  const rencana = (window.SP_BAHAN_RENCANA || {}).peta || {};
  const norm = function (s) { return String(s || "").trim().toLowerCase().replace(/\s+/g, " "); };
  const warna = tr.querySelector(".sp-gb-warna").value || "";
  const kain = spGbKainBaris_(tr);
  if (!warna || !kain) return "";
  return rencana[norm(warna) + "||" + norm(kain)] || "";
}

/**
 * ISIAN AWAL kode kain -- terisi sendiri, tetap bisa diedit, dan TIDAK PERNAH menimpa ketikan.
 *
 * Femri membalik keputusannya di sini, dan pembalikannya benar. 11 Sep 2026 dia minta "dibantu
 * daftar pilihan saja, jangan otomatis"; 12 Sep 2026 dia minta isian awal yang bisa diedit. Yang
 * menyelesaikan perbedaannya bukan pendapat melainkan tiga angka:
 *
 *   1. Form gelaran SATUAN sudah mengisi kotak ini otomatis sejak v143 (`spIsiKodeKain_`), dan
 *      form terima roll sejak v203. Yang menyimpang dari kebiasaan rumah justru daftar v335.
 *   2. Dari 31 baris gelaran yang punya kode kain, 30 sama dengan rencana dan 1 DITIMPA tangan --
 *      dan yang ditimpa itu baris RE-CUT, persis keadaan di mana rencana memang sudah tidak
 *      berlaku (panel cacat diganti dari gulungan yang kebetulan ada). Jadi isian otomatisnya
 *      terbukti bisa dilawan, bukan de-facto paksaan.
 *   3. Server MEMBAKUKAN kodenya sendiri lewat `normKodeKain_` (v203) di kedua pintu masuk, roll
 *      dan gelaran, jadi mengisi "Ceruty CN A" tetap tersimpan "CERUTYCNA" -- kunci bersama sisi
 *      masuk dan sisi keluar tidak pecah oleh ejaan rencana.
 *
 * PENJAGANYA (dipinjam utuh dari `spIsiKodeKain_` v143, jangan disederhanakan): kotak hanya boleh
 * ditimpa kalau ia KOSONG, atau isinya persis apa yang ditaruh isian otomatis sebelumnya. Begitu
 * seseorang mengetik sendiri, pergantian warna atau kain berikutnya tidak boleh menghapusnya
 * diam-diam. Penandanya disimpan di data-attribute, bukan disimpulkan dari teks yang kebetulan
 * tampil -- identitas data tidak pernah bersandar pada tampilan.
 */
function spGbKodeAwal_(tr) {
  const kotak = tr.querySelector(".sp-gb-kode");
  if (!kotak) return;
  const kode = spGbKodeRencana_(tr);
  const isiSekarang = String(kotak.value || "").trim();
  const dariRencana = kotak.getAttribute("data-dari-rencana") || "";
  if (isiSekarang && isiSekarang !== dariRencana) return;   // ketikan manusia: jangan disentuh
  kotak.value = kode;
  kotak.setAttribute("data-dari-rencana", kode);
}

/**
 * Susun DAFTAR PILIHAN kode kain untuk baris ini: kode rencana PALING ATAS berikut labelnya,
 * sisanya menyusul. Daftar tetap ada walau kotaknya sudah terisi awal -- gulungan yang benar
 * sering bukan yang direncanakan, dan mengganti lewat daftar lebih cepat daripada mengetik.
 */
function spGbDaftarKode_(tr) {
  const kotak = tr.querySelector(".sp-gb-kode");
  const dl = tr.querySelector("datalist");
  if (!kotak || !dl) return;
  const bahan = window.SP_BAHAN_RENCANA || {};
  const kain = spGbKainBaris_(tr);
  const warna = tr.querySelector(".sp-gb-warna").value || "";
  const cocok = spGbKodeRencana_(tr);
  const lain = (bahan.semuaKode || []).filter(function (k) { return k && k !== cocok; });
  dl.innerHTML = (cocok
    ? '<option value="' + spEsc_(cocok) + '">rencana order untuk ' + spEsc_(kain) + ' ' +
      spEsc_(warna) + '</option>'
    : "") + lain.map(function (k) { return '<option value="' + spEsc_(k) + '"></option>'; }).join("");
  kotak.setAttribute("placeholder", cocok ? "dari rencana · bisa diganti" : "opsional");
}

/** Jenis kain baris ini. Satu sumber: kotak pilihnya sendiri, terisi awal dari markernya. */
function spGbKainBaris_(tr) {
  const pilih = tr.querySelector(".sp-gb-kain-pilih");
  return pilih ? (pilih.value || "") : "";
}

/**
 * Kumpulkan baris terisi. Satu baris = satu gelaran.
 *
 * SEMUA pencarian elemen dikurung ke `tr`-nya sendiri. Versi matriks memakai
 * `document.querySelector('.sp-glx-allow-inp[data-marker=...]')` yang GLOBAL; di daftar ini marker
 * yang sama boleh muncul di beberapa baris, dan selektor global akan mengambil allowance baris
 * pertama untuk semua baris bermarker sama.
 */
/**
 * Sidik jari isi sebuah baris -- dipakai untuk tahu apakah barisnya SUDAH BERUBAH sejak gagal.
 *
 * Sengaja dibaca dari DOM, bukan dari objek hasil pengumpulan: sebab gagal harus bisa dibersihkan
 * juga pada baris yang sekarang TIDAK SAH (mis. lapisnya dikosongkan), dan baris begitu tidak
 * pernah sampai ke `out.baris`.
 */
function spGbSidik_(tr) {
  const v = function (sel) { const e = tr.querySelector(sel); return e ? String(e.value || "") : ""; };
  return [v(".sp-gb-marker"), v(".sp-gb-warna"), v(".sp-gb-kain-pilih"),
    v(".sp-gb-lapis"), v(".sp-gb-allow"), v(".sp-gb-kode")].join("|");
}

function spGbKumpulkan_() {
  const peta = spGbPetaMarker_();
  const out = { baris: [], galat: [] };
  const dipakai = {};
  Array.prototype.forEach.call(document.querySelectorAll("#sp-gb-tabel tbody tr"), function (tr, i) {
    // BARIS YANG SUDAH TERSIMPAN TIDAK IKUT TERKUMPUL LAGI. Tanpa baris ini, menekan tombol yang
    // berbunyi "Simpan ulang yang gagal" akan mengirim ULANG semua baris yang tadi berhasil --
    // dan SD Gelaran tidak punya anti-kembar, jadi hasilnya baris gelaran KEMBAR: output pcs naik
    // DAN pemakaian kain naik, dua-duanya salah, dan keduanya tidak saling membatalkan.
    //
    // v335 mengunci baris sukses lewat `el.disabled = true` lalu menulis di layar "Yang sudah
    // tersimpan dikunci, jadi tekan Simpan lagi tidak mengirimnya dua kali". Janji itu TIDAK
    // ditepati: `disabled` menghentikan pengeditan, bukan pengumpulan -- querySelectorAll tetap
    // menemukan elemen disabled dan `.value`-nya tetap terbaca. Kelas `sp-gb-ok` sendiri cuma
    // pernah DITULIS dan diberi warna, tidak pernah sekali pun dibaca sebagai penjaga.
    //
    // Pola yang benar sudah ada di berkas yang sama: `spMkxSimpan` melepas centang baris yang
    // sukses DAN `spMkxKumpulkan_` melewati baris tak tercentang. Daftar bentangan menyalin
    // kalimat janjinya tanpa menyalin mekanismenya.
    if (tr.classList.contains("sp-gb-ok")) return;

    const idMk = tr.querySelector(".sp-gb-marker").value;
    const warna = tr.querySelector(".sp-gb-warna").value;
    const lapisTeks = String(tr.querySelector(".sp-gb-lapis").value || "").trim();
    const kosongSemua = !idMk && !warna && !lapisTeks;
    tr.classList.remove("sp-gb-salah");

    // Sebab gagal dari server berlaku untuk ISI yang waktu itu dikirim. Begitu barisnya diubah,
    // sebab itu kedaluwarsa dan harus hilang -- kalau tidak, baris yang sudah dibetulkan tetap
    // merah dengan alasan yang tidak lagi benar, dan orang berhenti mempercayai warnanya.
    // Dibandingkan per SIDIK ISI, bukan dibersihkan borongan: pengumpul ini berjalan pada SETIAP
    // ketikan di baris MANA PUN, jadi membersihkan tanpa syarat akan menghapus sebab gagal baris
    // lain yang belum disentuh siapa pun.
    const sidikGagal = tr.getAttribute("data-gagal-sidik");
    if (sidikGagal && sidikGagal !== spGbSidik_(tr)) {
      tr.classList.remove("sp-gb-gagal");
      const g = tr.querySelector(".sp-gb-galat");
      if (g) g.textContent = "";
      tr.removeAttribute("data-gagal-sidik");
    }

    if (kosongSemua) return;   // baris kosong diabaikan, bukan dikeluhkan

    const m = peta[idMk];
    const nomor = "Baris " + (i + 1);
    if (!m) { out.galat.push(nomor + ": marker belum dipilih"); tr.classList.add("sp-gb-salah"); return; }
    const nama = (m.kodeMarker || idMk);
    if (!warna) { out.galat.push(nomor + " (" + nama + "): warna belum dipilih"); tr.classList.add("sp-gb-salah"); return; }
    const kain = spGbKainBaris_(tr);
    if (!kain) {
      out.galat.push(nomor + " (" + nama + "): marker ini belum punya Jenis Kain, pilih kainnya");
      tr.classList.add("sp-gb-salah"); return;
    }
    // @P18-C WJ-11: lapis = digit saja. Dulu Number('1.000') = 1 dan Number('1,000'.replace) = 1 lolos diam-diam.
    const lapis = /^\d+$/.test(lapisTeks) ? Number(lapisTeks) : NaN;
    if (!lapisTeks || !isFinite(lapis) || lapis <= 0) {
      out.galat.push(nomor + " (" + nama + " × " + warna +
        "): jumlah lapis harus bilangan bulat lebih dari 0" + (lapisTeks ? " (terbaca \"" + lapisTeks + "\")" : ""));
      tr.classList.add("sp-gb-salah"); return;
    }
    const kunci = idMk + "|" + warna;
    if (dipakai[kunci]) {
      // TIDAK memblokir: menggelar marker x warna yang sama dua kali dalam sehari memang terjadi.
      // Yang dilakukan cuma memberitahu, karena gelaran ganda yang TIDAK disengaja merugikan dua
      // kali -- output naik DAN pemakaian kain naik, dan keduanya tidak saling membatalkan.
      out.galat.push("__AWAS__" + nomor + " (" + nama + " × " + warna +
        "): pasangan ini sudah ada di baris " + dipakai[kunci] + " daftar ini. Disimpan sebagai dua gelaran terpisah.");
    }
    dipakai[kunci] = i + 1;
    // @P18-C WJ-11: allowance lewat pembaca bersama. '0,0,2' dulu terkirim '0.0,2' (server 0), '-0.02' mengurangi kain.
    const allowTeksGb = String(tr.querySelector(".sp-gb-allow").value || "").trim();
    const gAllowGb = spGalatDesimal_(nomor + " (" + nama + "): allowance", allowTeksGb, SP_BATAS_DESIMAL.allowance, "m");
    if (gAllowGb) { out.galat.push(gAllowGb); tr.classList.add("sp-gb-salah"); return; }

    // @P18-A: SATU idPermintaan per baris, bertahan melewati percobaan SELAMA isi barisnya sama -- kiriman
    // ulang baris yang jawabannya hilang dijawab server dengan gelaran yang sudah tercatat, bukan baris
    // kedua. Isi baris berubah = kunci baru (lihat rjdKunciIsian_).
    const sidikIdp = [idMk, warna, kain, lapis, tr.querySelector(".sp-gb-allow").value, tr.querySelector(".sp-gb-kode").value].join("|");
    if (!tr.dataset.idp || tr.dataset.idpSidik !== sidikIdp) { tr.dataset.idp = rjdKunciKirimBaru_(); tr.dataset.idpSidik = sidikIdp; }
    out.baris.push({
      tr: tr, marker: m, idMarker: idMk, warna: warna, kain: kain, lapis: lapis, idPermintaan: tr.dataset.idp,
      // Kosong dikirim "" -> server memakai allowance MARKER-nya (dulu dipaksa 0.02, menimpa marker ber-allowance 0).
      allow: allowTeksGb === "" ? "" : spParseDesimal_(allowTeksGb),
      kodeKain: String(tr.querySelector(".sp-gb-kode").value || "").trim()
    });
  });
  return out;
}

function spGbUbah_() {
  const ringkas = document.getElementById("sp-gb-ringkas");
  if (!ringkas) return;
  const info = spGbKumpulkan_();
  const sudah = spGbSudah_();

  const perWarna = {};
  let totPcs = 0, totKain = 0;
  info.baris.forEach(function (b) {
    const susun = b.marker.susunanSize || {};
    const pcs = Object.keys(susun).reduce(function (a, sz) {
      return a + (Number(susun[sz]) || 0) * b.lapis;
    }, 0);
    const allowPakai = b.allow === "" ? (Number(b.marker.allowancePerLapis) || 0) : b.allow;   // @P18-C
    const kain = Math.round(((Number(b.marker.panjangMarker) || 0) + allowPakai) * b.lapis * 100) / 100;
    totPcs += pcs; totKain += kain;
    if (!perWarna[b.warna]) perWarna[b.warna] = { pcs: 0, kain: 0 };
    perWarna[b.warna].pcs += pcs;
    perWarna[b.warna].kain += kain;
    // Hasil ditulis ke SPAN tersendiri, bukan ke seluruh sel -- pelajaran v330: menulis ke sel
    // menghapus kotak isian yang ada di sel yang sama.
    const el = b.tr.querySelector(".sp-gb-hasil-teks");
    if (el) el.textContent = pcs + " pcs · " + kain + " m";
  });

  // Lencana "sudah digelar" -- angka dan tanggal, bukan warna latar. Warna latar cuma bilang
  // "ada sesuatu"; angka bilang BERAPA, dan itu yang menentukan apakah ini gelaran lanjutan atau
  // pengulangan yang tidak disengaja.
  Array.prototype.forEach.call(document.querySelectorAll("#sp-gb-tabel tbody tr"), function (tr) {
    const el = tr.querySelector(".sp-gb-sudah");
    if (!el) return;
    const k = tr.querySelector(".sp-gb-marker").value + "|" + tr.querySelector(".sp-gb-warna").value;
    const s = sudah[k];
    el.textContent = s ? ("sudah " + s.lapis + " lapis" + (s.tanggal ? " · " + s.tanggal : "")) : "";
    if (!tr.querySelector(".sp-gb-lapis").value) {
      const hs = tr.querySelector(".sp-gb-hasil-teks");
      if (hs) hs.textContent = "";
    }
  });

  const awas = info.galat.filter(function (g) { return g.indexOf("__AWAS__") === 0; })
    .map(function (g) { return g.slice(8); });
  const salah = info.galat.filter(function (g) { return g.indexOf("__AWAS__") !== 0; });

  if (!info.baris.length && !salah.length && !awas.length) {
    ringkas.innerHTML = '<span class="sp-info">Pilih marker, warna, lalu isi jumlah lapis.</span>';
    return;
  }
  ringkas.innerHTML =
    (salah.length
      ? '<div class="sp-gb-galat-ringkas"><b>' + salah.length + ' baris belum siap:</b><br/>' +
        salah.map(function (g) { return spEsc_(g); }).join("<br/>") + '</div>'
      : "") +
    (awas.length
      ? '<div class="sp-gb-awas-ringkas"><b>Perhatikan:</b><br/>' +
        awas.map(function (g) { return spEsc_(g); }).join("<br/>") + '</div>'
      : "") +
    '<div class="sp-hitung-baris"><span>Bentangan</span><div><b class="sp-hitung-total">' +
      info.baris.length + '</b> baris akan dibuat</div></div>' +
    (Object.keys(perWarna).length
      ? '<div class="sp-hitung-baris"><span>Per warna</span><div>' +
        Object.keys(perWarna).map(function (w) {
          return '<span class="sp-chip">' + spEsc_(w) + ' <b>' + perWarna[w].pcs + '</b> pcs &#183; ' +
            (Math.round(perWarna[w].kain * 100) / 100) + ' m</span>';
        }).join("") + '</div></div>'
      : "") +
    '<div class="sp-hitung-baris"><span>Total</span><div><b class="sp-hitung-total">' +
      totPcs + ' pcs</b> &#183; kain <b>' + (Math.round(totKain * 100) / 100) + ' m</b></div></div>';
}

/**
 * "Tambah banyak": kisi centang marker x warna yang MELAHIRKAN baris.
 *
 * Ini yang membayar harga bentuk daftar di hari tersibuk (20 marker x 5 warna = 72 baris terukur).
 * Tidak ada satu pun kotak ketikan di kisi ini -- ia cuma memilih pasangan; angka lapis tetap
 * diketik di daftarnya, karena memang tidak ada sumbu yang bisa disalin.
 */
function spGbBanyakBuka() {
  const wadah = document.getElementById("sp-gb-banyak");
  if (!wadah) return;
  if (!wadah.classList.contains("hidden")) { wadah.classList.add("hidden"); return; }
  const marker = window.SP_GB_MARKER || [], warna = window.SP_GB_WARNA || [];
  const sudah = spGbSudah_();
  wadah.innerHTML =
    '<p class="sp-info">Centang pasangan yang digelar, lalu tekan Buat. Angka lapisnya diketik ' +
    'di daftar. Pasangan yang sudah ada di daftar tidak dibuat ulang.</p>' +
    '<div class="sp-gb-gulung"><table class="sp-gb-kisi"><thead><tr><th>Marker</th>' +
    warna.map(function (w) {
      return '<th>' + spEsc_(w) + '<br/><button class="sp-mkx-catatan-btn" type="button" ' +
        // P18-B WJ-5: warna dari form klien -> data-*, bukan string JS (spEsc_ tidak melindungi konteks itu).
        'data-warna="' + spEsc_(w) + '" onclick="spGbKisiKolom(this.dataset.warna)">semua</button></th>';
    }).join("") + '</tr></thead><tbody>' +
    marker.map(function (m) {
      return '<tr><td class="sp-gb-mk"><b>' + spEsc_(m.kodeMarker || m.idMarker) + '</b>' +
        '<small>' + spEsc_(m.jenisKain || "(belum berjenis kain)") + '</small></td>' +   // P18-B WJ-5
        warna.map(function (w) {
          const s = sudah[m.idMarker + "|" + w];
          return '<td class="sp-gb-kisi-sel"><label><input class="sp-gb-centang" type="checkbox" ' +
            'data-marker="' + spEsc_(m.idMarker) + '" data-warna="' + spEsc_(w) + '"/>' +
            (s ? '<span class="sp-gb-sudah">' + s.lapis + '</span>' : '') + '</label></td>';
        }).join("") + '</tr>';
    }).join("") + '</tbody></table></div>' +
    '<button class="sp-mini" onclick="spGbBanyakBuat()" type="button">Buat baris dari yang dicentang</button>';
  wadah.classList.remove("hidden");
}

function spGbKisiKolom(warna) {
  // P18-B WJ-5: disaring lewat dataset, bukan selektor rakitan -- warna ber-" melempar SyntaxError di selektor.
  const kotak = Array.prototype.filter.call(document.querySelectorAll('.sp-gb-centang'), function (c) { return c.dataset.warna === warna; });
  const semua = Array.prototype.every.call(kotak, function (c) { return c.checked; });
  Array.prototype.forEach.call(kotak, function (c) { c.checked = !semua; });
}

function spGbBanyakBuat() {
  const ada = {};
  Array.prototype.forEach.call(document.querySelectorAll("#sp-gb-tabel tbody tr"), function (tr) {
    const k = tr.querySelector(".sp-gb-marker").value + "|" + tr.querySelector(".sp-gb-warna").value;
    if (tr.querySelector(".sp-gb-marker").value) ada[k] = true;
  });
  let dibuat = 0, dilewati = 0;
  Array.prototype.forEach.call(document.querySelectorAll(".sp-gb-centang:checked"), function (c) {
    const k = c.dataset.marker + "|" + c.dataset.warna;
    if (ada[k]) { dilewati++; return; }
    spGbTambah(c.dataset.marker, c.dataset.warna);
    ada[k] = true;
    dibuat++;
  });
  // Baris kosong bawaan dibuang kalau baris sungguhan sudah lahir -- kalau tidak, daftar selalu
  // diakhiri satu baris hampa yang terbaca seperti pekerjaan yang belum selesai.
  if (dibuat) {
    Array.prototype.forEach.call(document.querySelectorAll("#sp-gb-tabel tbody tr"), function (tr) {
      if (!tr.querySelector(".sp-gb-marker").value && document.querySelectorAll("#sp-gb-tabel tbody tr").length > 1) {
        tr.parentNode.removeChild(tr);
      }
    });
  }
  const wadah = document.getElementById("sp-gb-banyak");
  if (wadah) wadah.classList.add("hidden");
  const st = document.getElementById("sp-gb-status");
  if (st) {
    st.textContent = dibuat + " baris dibuat" + (dilewati ? ", " + dilewati + " sudah ada di daftar" : "") + ".";
  }
  spGbUbah_();
}

async function spGbSimpan(btn) {
  // v343 (PF-3): dijaga di PINTU, bukan di spMkxKirim_/spGbKirim_ yang
  // dipanggil di dalam loop -- penjaga di sana memunculkan alert per baris.
  if (!spPoFormSah_(window.SP_MARKER_PO, "Daftar bentangan")) return;
  if (!spGlJenisDipilih_()) return;
  const info = spGbKumpulkan_();
  const salah = info.galat.filter(function (g) { return g.indexOf("__AWAS__") !== 0; });
  if (salah.length) { spGbUbah_(); return; }
  if (!info.baris.length) { alert("Belum ada baris yang siap disimpan."); return; }

  const item = spItemGelaranTerpilih_();
  const tgl = (document.getElementById("sp-gb-tanggal") || {}).value || "";
  const catatan = (document.getElementById("sp-gb-catatan") || {}).value || "";
  const st = document.getElementById("sp-gb-status");
  if (btn) { btn.disabled = true; btn.textContent = "Menyimpan..."; }

  let ok = 0, gagal = 0;
  for (let n = 0; n < info.baris.length; n++) {
    const b = info.baris[n];
    const nama = (b.marker.kodeMarker || b.idMarker) + " × " + b.warna;
    if (st) st.textContent = "Menyimpan " + (n + 1) + " dari " + info.baris.length + ": " + nama + " ...";
    try {
      const d = await spGbKirim_({
        idPurchaseOrder: window.SP_PO_AKTIF,
        idMarker: b.idMarker, warna: b.warna, jenisKain: b.kain,
        jenisGelaran: "Normal",
        komponen: "", alasan: "", untukLine: "", recutDariQC: "", kainTerpakai: "",
        jumlahLapis: b.lapis, allowancePerLapis: b.allow,
        tanggalPotong: tgl, catatan: catatan, kodeKain: b.kodeKain,
        noSO: item.noSO || "", brand: item.brand || "",
        artikel: item.artikel || "", style: item.style || "",
        idPermintaan: b.idPermintaan   // @P18-A
      });
      ok++;
      b.tr.classList.remove("sp-gb-gagal");
      b.tr.classList.add("sp-gb-ok");
      b.tr.querySelector(".sp-gb-galat").textContent = "";
      const hs = b.tr.querySelector(".sp-gb-hasil-teks");
      // @P18-A: angka dari SERVER (untuk kiriman ulang: yang benar-benar tercatat pertama kali, bukan isian layar).
      if (hs) hs.textContent = (d.totalPotongan || "") + " pcs · " + (d.kainTerpakai || "") + " m" +
        (d.sudahTercatat ? " (sudah tersimpan sebelumnya)" : "");
      // Baris yang berhasil DIKUNCI, bukan dihapus: operator perlu melihat apa yang barusan
      // tersimpan, dan mengunci membuat tekan-ulang tidak mengirimnya dua kali.
      Array.prototype.forEach.call(b.tr.querySelectorAll("input, select, button"), function (el) {
        el.disabled = true;
      });
    } catch (e) {
      gagal++;
      b.tr.classList.remove("sp-gb-ok");
      b.tr.classList.add("sp-gb-gagal");
      // Sebab gagal sebagai TEKS di barisnya, bukan title: tooltip tidak ada di layar sentuh, dan
      // sebab yang tidak terbaca sama saja dengan tidak ada sebab.
      b.tr.querySelector(".sp-gb-galat").textContent = spPesanGalatTulis_(e, "gelaran ini");   // @P18-A
      // Sidik isi SAAT gagal: pengumpul memakainya untuk tahu kapan sebab ini kedaluwarsa.
      b.tr.setAttribute("data-gagal-sidik", spGbSidik_(b.tr));
    }
  }
  if (btn) { btn.disabled = false; btn.textContent = gagal ? "Simpan ulang yang gagal" : "Simpan Gelaran"; }
  if (st) {
    st.innerHTML = gagal
      ? '<b>' + ok + ' tersimpan, ' + gagal + ' gagal.</b> Baris yang gagal masih berisi isiannya ' +
        'beserta sebabnya. Yang sudah tersimpan dikeluarkan dari daftar kirim, jadi tekan Simpan ' +
        'lagi hanya mengirim yang gagal.'
      : '<b>' + ok + ' gelaran tersimpan.</b>';
  }
  if (!gagal) {
    alert(ok + " gelaran tersimpan.");
    spMuatGelaran();
  }
}

function spGbKirim_(payload) {
  return fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "simpanGelaran", payload: payload })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (!d || !d.success) throw new Error((d && d.error) || "Gagal menyimpan.");
    return d;
  });
}

function spHitungGelaran_() {
  const sel = document.getElementById("sp-gl-marker");
  const el = document.getElementById("sp-gl-hasil");
  if (!sel || !el) return;
  const opt = sel.options[sel.selectedIndex];
  if (!opt) { el.innerHTML = ""; return; }
  const recut = spModeRecut_();

  // Re-cut tanpa marker: kain diisi manual, output tidak dihitung sama sekali.
  if (recut && !sel.value) {
    const kainManual = spParseDesimal_((document.getElementById("sp-gl-kain-manual") || {}).value) || 0;   // @P18-C
    el.innerHTML = kainManual > 0
      ? '<div class="sp-hitung-baris"><span>Kain terpakai</span><div><b class="sp-hitung-total">' +
          kainManual + ' m</b> <small>(diisi manual)</small></div></div>' +
        '<div class="sp-hitung-baris"><span>Baju bertambah</span><div><b>tidak</b> ' +
          '<small>&#8212; re-cut hanya mengganti panel</small></div></div>'
      : '<span class="sp-info">Isi kain terpakai untuk melihat ringkasannya.</span>';
    return;
  }

  // Allowance kosong -> isi dengan bawaan markernya. Diisi ke FIELD, bukan
  // cuma dipakai diam-diam: operator perlu melihat angka yang sedang dipakai,
  // dan bisa mengubahnya kalau kain hari itu butuh lebih.
  const inpAllow = document.getElementById("sp-gl-allow");
  if (inpAllow && inpAllow.value === "") {
    inpAllow.value = opt.dataset.allow || "0.02";
  }
  const allow = inpAllow ? (spParseDesimal_(inpAllow.value) || 0) : 0.02;   // @P18-C WJ-4

  const lapis = Number((document.getElementById("sp-gl-lapis") || {}).value) || 0;
  const panjang = Number(opt.dataset.panjang) || 0;
  let susun = {};
  try { susun = JSON.parse(opt.dataset.susun || "{}"); } catch (e) { susun = {}; }

  if (lapis <= 0) {
    el.innerHTML = '<span class="sp-info">Isi jumlah lapis untuk melihat hasilnya.</span>';
    return;
  }
  const perSize = Object.keys(susun).map(function (sz) {
    return '<span class="sp-chip">' + spEsc_(sz) + " <b>" + (susun[sz] * lapis) + "</b></span>";
  }).join("");
  const total = Object.keys(susun).reduce(function (a, sz) { return a + susun[sz] * lapis; }, 0);
  const kain = Math.round((panjang + allow) * lapis * 100) / 100;

  el.innerHTML =
    '<div class="sp-hitung-baris"><span>' + (recut ? 'Panel dipotong' : 'Output') +
      '</span><div>' + perSize +
      ' <b class="sp-hitung-total">' + total + ' pcs</b>' +
      (recut ? ' <small>&#8212; TIDAK menambah jumlah baju</small>' : '') + '</div></div>' +
    '<div class="sp-hitung-baris"><span>Kain terpakai</span><div><b class="sp-hitung-total">' +
      kain + ' m</b> <small>((' + panjang + ' m marker + ' + allow +
      ' m allowance) &#215; ' + lapis + ' lapis)</small></div></div>';
}

function spSimpanGelaran() {
  // v343 (PF-3): daftar marker/roll yang terender milik PO mana?
  if (!spPoFormSah_(window.SP_MARKER_PO, "Form gelaran")) return;
  if (!spGlJenisDipilih_()) return;
  const sel = document.getElementById("sp-gl-marker");
  const lapis = Number((document.getElementById("sp-gl-lapis") || {}).value) || 0;
  const recut = spModeRecut_();

  if (recut) {
    const panel = spModeGelaran_() === "Panel Klien";
    if (!(document.getElementById("sp-gl-komponen") || {}).value) {
      alert(panel
        ? "Panel yang diserahkan wajib diisi.\n\nMisal: Badan Depan, Lengan."
        : "Komponen yang diganti wajib diisi.\n\nMisal: Lengan, Badan Depan."); return;
    }
    if (!sel.value && !(spParseDesimal_((document.getElementById("sp-gl-kain-manual") || {}).value) > 0)) {
      alert((panel ? "Panel klien" : "Re-cut") + " tanpa marker: isi kain terpakai."); return;
    }
  } else {
    if (!sel || !sel.value) { alert("Marker wajib dipilih."); return; }
    if (lapis <= 0) { alert("Jumlah lapis wajib diisi."); return; }
  }
  const warna = (document.getElementById("sp-gl-warna") || {}).value || "";
  if (!warna) { alert("Warna wajib dipilih."); return; }
  // @P18-C WJ-4: kotak desimal diperiksa sebelum kirim -- ketikan tak terbaca tidak boleh jadi 0 diam-diam.
  const glAllowTeks = String((document.getElementById("sp-gl-allow") || {}).value || "").trim();
  const glKainTeks = String((document.getElementById("sp-gl-kain-manual") || {}).value || "").trim();
  const glGalat = spGalatDesimal_("Allowance/lapis", glAllowTeks, SP_BATAS_DESIMAL.allowance, "m") ||
    spGalatDesimal_("Kain terpakai", glKainTeks, null, "m");
  if (glGalat) { alert(glGalat); return; }

  // Item terpilih; kalau PO cuma punya satu, pakai yang itu.
  const item = spItemGelaranTerpilih_();
  const btn = event && event.target ? event.target : null;
  if (btn) { btn.disabled = true; btn.textContent = "Menyimpan..."; }

  const payloadGl = {
        idPurchaseOrder: window.SP_PO_AKTIF,
        idMarker: sel.value,
        warna: warna,
        jenisKain: (document.getElementById("sp-gl-kain") || {}).value || "",
        // v149: kirim MODE apa adanya. Versi lama memampatkannya jadi
        // boolean ("Re-cut" atau "Normal") -- begitu mode ketiga lahir,
        // Panel Klien akan tersimpan sebagai Re-cut dan mencemari justru
        // angka yang pemisahannya dibuat untuk melindunginya.
        jenisGelaran: spModeGelaran_(),
        komponen: (document.getElementById("sp-gl-komponen") || {}).value || "",
        alasan: (document.getElementById("sp-gl-alasan") || {}).value || "",
        untukLine: (document.getElementById("sp-gl-untukline") || {}).value || "",
        recutDariQC: (document.getElementById("sp-gl-recut-qc") || {}).value || "",   // v185
        kainTerpakai: glKainTeks === "" ? "" : spParseDesimal_(glKainTeks),
        jumlahLapis: lapis,
        allowancePerLapis: glAllowTeks === "" ? "" : spParseDesimal_(glAllowTeks),
        tanggalPotong: (document.getElementById("sp-gl-tanggal") || {}).value || "",
        catatan: (document.getElementById("sp-gl-catatan") || {}).value || "",
        kodeKain: (document.getElementById("sp-gl-kodekain") || {}).value || "",
        noSO: item.noSO || "", brand: item.brand || "",
        artikel: item.artikel || "", style: item.style || ""
      };
  // @P18-A: kunci kiriman terikat isian (rjdKunciIsian_) -- Simpan lagi sesudah jawaban hilang tidak mencatat dua kali.
  payloadGl.idPermintaan = rjdKunciIsian_("gelaran", payloadGl);
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({
      idToken: SP_ID_TOKEN, action: "simpanGelaran",
      payload: payloadGl
    })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    rjdKunciLepas_("gelaran");   // server MENJAWAB: berhasil atau menolak, keadaannya diketahui
    if (!d || !d.success) throw new Error((d && d.error) || "Gagal menyimpan.");
    alert((d.sudahTercatat
      ? "Gelaran ini SUDAH tersimpan sebelumnya (" + (d.idGelaran || "") + ") -- kiriman tadi tidak dicatat dua kali.\n"
      : "Gelaran tersimpan.\n") + d.totalPotongan + " potongan " +
      (document.getElementById("sp-gl-kain") || {}).value + ", kain " +
      d.kainTerpakai + " " + d.satuanKain);
    // v185: satu prefill untuk satu gelaran re-cut. Kalau dibiarkan, gelaran
    // re-cut berikutnya (kejadian lain) ikut tercap QC yang sama.
    const qcDipakai = (document.getElementById("sp-gl-recut-qc") || {}).value || "";
    if (window.SP_RECUT_QC_GELARAN && qcDipakai === window.SP_RECUT_QC_GELARAN.idQC) {
      window.SP_RECUT_QC_GELARAN = null;
    }
    spMuatGelaran();
  })
  .catch(function (e) { alert(spPesanGalatTulis_(e, "gelaran ini")); })   // @P18-A
  .then(function () { if (btn) { btn.disabled = false; btn.textContent = "Simpan Gelaran"; } });
}

/**
 * Panel SET LENGKAP.
 *
 * Ini bagian yang menjelaskan kenapa gelaran tidak boleh langsung jadi qty
 * potong: satu warna bisa perlu beberapa jenis kain, dan yang siap dijahit
 * adalah MINIMUM dari semua komponen -- bukan jumlahnya.
 *
 * Kelebihan di atas minimum ditampilkan sebagai "menunggu", bukan disembunyikan:
 * itu justru yang memberi tahu kain mana yang menahan produksi.
 */
/**
 * Daftar gelaran tercatat, dengan tombol Batalkan per baris.
 *
 * Sebelumnya `batalkanGelaran` sudah ada di backend tapi TIDAK ada tombolnya
 * di layar — satu-satunya cara membetulkan salah input adalah mengedit
 * spreadsheet langsung. Itu jenis jalan pintas yang membuat orang berhenti
 * memakai layarnya, dan pada akhirnya merusak data dengan cara lain.
 *
 * Baris yang sudah dibatalkan tetap ditampilkan (diredupkan) — supaya jelas
 * pernah ada kesalahan, dan orang tidak mencari catatan yang dikiranya hilang.
 */
function spRenderDaftarGelaran_() {
  const wadah = document.getElementById("sp-gelar-daftar");
  if (!wadah) return;
  const daftar = window.SP_DAFTAR_GELARAN || [];
  if (!daftar.length) {
    wadah.innerHTML = '<p class="sp-info">Belum ada gelaran tercatat untuk PO ini.</p>';
    return;
  }

  const aktif = daftar.filter(function (g) { return !g.dibatalkan; }).length;
  const batal = daftar.length - aktif;

  // Tampilkan 8 terbaru dulu. Yang baru saja salah diinput itu yang paling
  // sering dicari untuk dibatalkan; 31 baris sekaligus membuat halaman panjang
  // tanpa ada yang benar-benar membacanya sampai bawah.
  const BATAS = 8;
  const semuaTampil = !!window.SP_GELARAN_SEMUA;
  const tampil = semuaTampil ? daftar : daftar.slice(0, BATAS);
  const sisa = daftar.length - tampil.length;

  // Kolom Item ditampilkan HANYA kalau PO punya lebih dari satu item. Untuk
  // order satu style, kolom yang isinya sama semua cuma memakan lebar tabel.
  const banyakItem = (window.SP_PO_DAFTAR_ITEM || []).length > 1;
  // Kalau ada baris yang style-nya kosong, kolomnya tetap ditampilkan meski
  // PO cuma punya satu item -- baris kosong itu justru yang perlu dibereskan.
  const adaTanpaStyle = daftar.some(function (g) { return !g.style; });
  const pakaiKolomItem = banyakItem || adaTanpaStyle;

  wadah.innerHTML =
    '<p class="sp-info">' + aktif + ' gelaran tercatat' + spGlTotalTeks_(daftar) +
      (batal ? ' &#183; ' + batal + ' dibatalkan' : '') +
      '. Salah input? Batalkan lalu catat ulang &#8212; barisnya tidak dihapus.</p>' +
    (adaTanpaStyle
      ? '<p class="sp-info">Ada baris yang <b>belum punya style</b>. Baris seperti ' +
        'itu ikut terhitung di semua style dan membuat set lengkap tercampur &#8212; ' +
        'batalkan lalu catat ulang lewat form di atas.</p>'
      : '') +
    '<div class="sp-tabelwrap sp-tabelwrap-kartu"><table class="sp-tabel sp-tabel-kartu">' +
      '<thead><tr>' +
      (pakaiKolomItem ? '<th>Item</th>' : '') +
      '<th>Marker</th><th>Warna</th><th>Kain</th><th>Lapis</th>' +
      '<th>Potongan</th><th>Kain terpakai</th><th>Tanggal</th><th></th></tr></thead><tbody>' +
      tampil.map(function (g) {
        // v477 (size anak tahap 2): teks MENTAH di sini, di-escape SEKALI saat ditulis ke sel di bawah. Dulu sz
        // di-escape di sini DAN `per` di-escape lagi di sel -- tak terlihat selama sizenya baku (S, M, L), tapi
        // label size dari Detail All Size diketik orang: "S & M" tampil "S &amp; M".
        const per = Object.keys(g.sizeQty).map(function (sz) {
          return sz + " " + g.sizeQty[sz];
        }).join("  ");
        const recut = String(g.jenisGelaran || "").toLowerCase() === "re-cut";
        // Artikel hanya ditulis kalau PO memang punya lebih dari satu artikel.
        // Mengulang "ARUZA" di 12 baris tidak membedakan apa pun; yang
        // membedakan adalah style-nya.
        const banyakArtikel = (window.SP_PO_DAFTAR_ITEM || [])
          .map(function (it) { return it.artikel; })
          .filter(function (a, idx, arr) { return arr.indexOf(a) === idx; }).length > 1;
        // Penanda RE-CUT & DIBATALKAN pindah ke kolom Warna. Dua penanda itu
        // dulu menumpang di kolom ID; kolom ID dihilangkan, tapi penandanya
        // TIDAK boleh ikut hilang -- baris re-cut yang tidak dikenali akan
        // dikira gelaran biasa dan dihitung sebagai baju.
        //
        // Warna dipilih karena selalu ada, sedangkan kolom Item bersyarat.
        // v153: PANEL KLIEN dapat penandanya sendiri. Tanpa ini, satu-satunya
        // cara membedakannya dari gelaran normal adalah membuka sheet --
        // padahal efeknya ke jumlah baju berbeda total (tidak menambah), dan
        // itu justru yang paling perlu terlihat sekilas.
        const panelKlien = /panel/i.test(String(g.jenisGelaran || ""));
        const penanda =
          (recut ? ' <span class="sp-tag-kembali">RE-CUT</span>' : '') +
          (panelKlien ? ' <span class="sp-tag-kembali">PANEL KLIEN</span>' : '') +
          (g.dibatalkan ? ' <span class="sp-tag-batal">DIBATALKAN</span>' : '');
        const selItem = pakaiKolomItem
          ? '<td data-label="Item">' +
              (g.style
                ? spEsc_(g.style)
                : '<span class="sp-tag-batal">TANPA STYLE</span>') +
              (banyakArtikel && g.artikel ? '<div class="sp-gelar-size">' +
                spEsc_(g.artikel) + '</div>' : '') +
            '</td>'
          : '';
        // ID gelaran berformat GLR/RCT + yyMMddHHmmss, jadi JAM input sudah ada
        // di dalamnya. Kolom Tanggal menampilkan tanggal yang sama untuk semua
        // baris yang diinput sehari -- yang benar-benar membedakan justru
        // jamnya, dan itu selama ini terkubur di dalam ID.
        //
        // Diambil hanya kalau formatnya persis cocok. Kalau suatu saat pola ID
        // berubah, yang terjadi cuma jamnya tidak tampil -- bukan angka salah
        // yang terlanjur dipercaya.
        // v153: PKL (Panel Klien) ikut dikenali. Versi v149 menambah jenis
        // gelaran ketiga tapi melewatkan pola ID di sini -- akibatnya jam
        // gelaran panel klien tidak pernah tampil, diam-diam, karena pola
        // yang tidak cocok memang sengaja gagal tanpa suara. Daftar keras
        // yang harus diingat manusia, lagi.
        const cocokId = /^(?:GLR|RCT|PKL)\d{12}$/.test(String(g.idGelaran || ""));
        const jam = cocokId
          ? String(g.idGelaran).substr(9, 2) + ":" + String(g.idGelaran).substr(11, 2)
          : "";
        // ID tetap melekat di barisnya lewat title -- tidak makan lebar, tapi
        // masih bisa dicocokkan dengan SD Gelaran saat menelusuri sesuatu.
        return '<tr title="' + spEsc_(g.idGelaran) + '"' +
          (g.dibatalkan ? ' class="sp-gelar-batal"' : '') + '>' +
          selItem +
          // v143: CATATAN akhirnya terlihat. Sebelum ini kolomnya tersimpan
          // ke SD Gelaran dan bahkan ikut dikirim ke layar -- tapi tidak
          // pernah dirender, jadi mengisinya terasa sia-sia. Ditaruh di
          // kolom Warna karena kolom itu satu-satunya yang selalu tampil.
          '<td data-label="Marker">' + spEsc_(spGlKodeMarker_(g.idMarker)) + '</td>' +
          '<td data-label="Warna">' + spEsc_(g.warna || "-") + penanda +
            (g.catatan ? '<div class="sp-gelar-size" title="catatan">&#8220;' +
              spEsc_(g.catatan) + '&#8221;</div>' : '') + '</td>' +
          // v143: kode kain aktual tampil di bawah slot kainnya. Selama ini
          // kode cuma ada di rencana order -- yang benar-benar digelar tidak
          // pernah terlihat di mana pun.
          '<td data-label="Kain">' + spEsc_(g.jenisKain || "-") +
            (g.komponen ? ' <small>(' + spEsc_(g.komponen) + ')</small>' : '') +
            (g.kodeKain ? '<div class="sp-gelar-size">' + spEsc_(g.kodeKain) + '</div>' : '') +
            // v154: line pemohon re-cut. Ditampilkan supaya polanya kelihatan
            // tanpa perlu membuka sheet -- "Payak lagi" tiga baris berturut
            // adalah petunjuk yang tidak akan pernah muncul dari angka total.
            (g.untukLine ? '<div class="sp-gelar-size">&#8594; ' +
              spEsc_(spNamaLine_(g.untukLine)) + '</div>' : '') +
            '</td>' +
          '<td data-label="Lapis">' + (g.jumlahLapis || "&#8212;") + '</td>' +
          '<td data-label="Potongan"><b>' + g.total + '</b>' +
            (per ? '<div class="sp-gelar-size">' + spEsc_(per) + '</div>' : '') + '</td>' +
          '<td data-label="Kain terpakai">' + g.kainTerpakai + ' ' + spEsc_(g.satuanKain) + '</td>' +
          '<td data-label="Tanggal">' + spEsc_(spGlTgl_(g.tanggal)) +
            (jam ? '<div class="sp-gelar-size">' + jam + '</div>' : '') + '</td>' +
          // v153: baris PANEL KLIEN dapat tautan surat jalan -- panelnya keluar
          // pabrik sama seperti potongan yang diambil dari stok, jadi berhak
          // atas bukti serah-terima. Nomornya diterbitkan saat tautan dibuka
          // (lihat pkCetakDariPanelKlien_) dan disimpan balik, jadi membukanya
          // lagi memberi nomor yang sama.
          '<td data-label="">' + (g.dibatalkan
            ? '<span class="sp-riw-kunci">sudah dibatalkan</span>'
            : ((/panel/i.test(String(g.jenisGelaran || ""))
                ? spTombolDok_("sp-btn-kecil", "Surat Jalan",
                    "/p/cetak.html?jenis=sjpotongan&id=" + encodeURIComponent(g.idGelaran),
                    "Surat Jalan Potongan", g.idGelaran) + ' '
                : '') +
              '<button class="sp-btn-kecil sp-btn-bahaya" onclick="spBatalGelaran(\'' +
              rjdAttrJs_(g.idGelaran) + '\')" type="button">Batalkan</button>')) + '</td>' +
        '</tr>';
      }).join("") +
    '</tbody></table></div>' +
    (sisa > 0
      ? '<p class="sp-info"><a class="sp-tautan" href="#" ' +
        'onclick="window.SP_GELARAN_SEMUA=true;spRenderDaftarGelaran_();return false;">' +
        'Tampilkan ' + sisa + ' gelaran lainnya</a></p>'
      : '');
}

function spBatalGelaran(idGelaran) {
  // Konfirmasi menyebut akibatnya, bukan cuma "yakin?" — membatalkan gelaran
  // mengubah set lengkap dan rekap kain sekaligus.
  // v304 (PL-4): alasan wajib -- server (gs >= @337) menolak tanpa alasan dan mencatat siapa/kapan.
  // 15 Des 2026: alasannya lewat kartu melayang (rjdKartu_); penolakan tampil di kartu, peringatan server tetap alert sesudah kartunya ditutup.
  rjdKartu_({ id: "sp-gelaran-batal", judul: "Batalkan gelaran", siapa: '<b>' + rjdEscapeHtml_(idGelaran) + '</b>',
    ket: "Barisnya tidak dihapus, hanya ditandai batal. Set lengkap dan rekap kain ikut menyesuaikan.",
    isian: [{ nama: "alasan", label: "Alasan", maks: 300 }], tombol: "Batalkan gelaran", bahaya: true,
    diLuar: function (t) { alert(t); },
    kirim: function (n) {
      return fetch(SP_API_URL, {
        method: "POST",
        body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "batalkanGelaran",
          payload: { idGelaran: idGelaran, alasan: n.alasan } })
      })
      .then(function (r) { return r.json(); }, spTandaiJaringan_)
      .then(function (d) {
        if (!d || !d.success) return (d && d.error) || "Gagal membatalkan.";
        rjdMlTutup_();
        if (d.peringatan) alert(d.peringatan);
        spMuatGelaran();
        return true;
      })
      .catch(function (e) { return spPesanGalat_(e, "Pembatalan gelaran"); });
    } });
}

function spRenderSetLengkap_() {
  const daftar = window.SP_SET_LENGKAP || [];
  const wadah = document.getElementById("sp-set-lengkap");
  if (!wadah) return;
  if (!daftar.length) {
    wadah.innerHTML = '<p class="sp-info">Belum ada gelaran tercatat untuk PO ini.</p>';
    return;
  }

  wadah.innerHTML = daftar.map(function (w) {
    // Yang ditawarkan untuk dicatat adalah yang BELUM dicatat, bukan set
    // lengkap kumulatif. Tanpa pembedaan ini, sesi kedua akan menawarkan angka
    // yang sebagian sudah masuk kemarin.
    const belum = w.belumDicatat || w.siap;
    const totalBelum = (w.totalBelumDicatat !== undefined) ? w.totalBelumDicatat : w.totalSiap;
    const sudah = w.sudahDicatat || 0;

    const siapChip = Object.keys(belum).map(function (sz) {
      return '<span class="sp-chip">' + spEsc_(sz) + " <b>" + belum[sz] + "</b></span>";
    }).join("");

    const barisKain = w.kain.map(function (k) {
      // v477: teks mentah, di-escape SEKALI di sel "Per size" -- alasan yang sama dengan daftar gelaran.
      const per = Object.keys(k.sizeQty).map(function (sz) {
        return sz + " " + k.sizeQty[sz];
      }).join("  ");
      const tahan = w.tertahan[k.jenis];
      return '<tr' + (tahan ? ' class="sp-kain-perhatikan"' : '') + '>' +
        '<td data-label="Jenis kain">' + spEsc_(k.jenisKain || k.jenis) + '</td>' +
        '<td data-label="Komponen">' + (k.komponen && k.komponen !== "(semua panel)"
          ? '<b>' + spEsc_(k.komponen) + '</b>'
          : '<span class="sp-kosong">semua panel</span>') + '</td>' +
        '<td data-label="Per size">' + spEsc_(per || "-") + '</td>' +
        '<td data-label="Potongan"><b>' + k.total + '</b></td>' +
        '<td data-label="Gelar">' + k.lapis + ' lapis</td>' +
        '<td data-label="Kain">' + k.kainTerpakai + ' m</td>' +
        '<td data-label="Menunggu">' + (tahan ? '<b>' + tahan.total + '</b> menunggu' : '&#8212;') + '</td></tr>';
    }).join("");

    return '<div class="sp-set-blok">' +
      '<div class="sp-set-judul">' +
        (w.style
          ? spEsc_(w.style) + ' <span class="sp-set-warna">' + spEsc_(w.warnaMurni) + '</span>'
          : spEsc_(w.warna)) +
        '<span class="sp-set-siap">' +
          (sudah > 0 ? 'BELUM DICATAT' : 'SIAP DIJAHIT') +
          ' <b>' + totalBelum + ' pcs</b></span></div>' +
      (sudah > 0
        ? '<p class="sp-info">Set lengkap seluruhnya <b>' + w.totalSiap + ' pcs</b>, ' +
          '<b>' + sudah + '</b> sudah tercatat di Hasil Cutting.</p>'
        : '') +
      (siapChip ? '<div class="sp-set-chip">' + siapChip + '</div>' : '') +
      '<div class="sp-tabelwrap sp-tabelwrap-kartu"><table class="sp-tabel sp-tabel-kartu"><thead><tr>' +
        '<th>Jenis Kain</th><th>Komponen</th><th>Per size</th><th>Potongan</th><th>Gelar</th>' +
        '<th>Kain</th><th>Menunggu</th></tr></thead><tbody>' + barisKain + '</tbody></table></div>' +
      (w.totalTertahan > 0
        ? '<p class="sp-info">' + w.totalTertahan + ' potongan menunggu pasangan kain lain. ' +
          'Belum bisa dihitung sebagai baju sampai semua komponennya lengkap.</p>'
        : '') +
      // v306 (AUDIT-PRODUKSI PK-6, gs >= @340): Hasil Cutting yang MELEBIHI set lengkap gelaran dulu
      // dibungkam Math.max(0, ...) di server -> "semua sudah dicatat" padahal pool distribusi memuat
      // pcs yang kainnya tidak pernah digelar. Kini dilaporkan per size, tidak diblokir.
      (w.totalLebihDariGelaran > 0
        ? '<p class="sp-info sp-set-lebih">Hasil Cutting mencatat <b>' + w.totalLebihDariGelaran + ' pcs LEBIH</b> dari yang digelar (' +
          Object.keys(w.lebihDariGelaran || {}).map(function (sz) { return spEsc_(sz) + ' ' + w.lebihDariGelaran[sz]; }).join(', ') +
          ') &#8212; periksa warna/marker gelaran atau catatan hasil potongnya.</p>'
        : '') +
      (totalBelum > 0
        ? '<button class="sp-btn-kecil" data-warna="' + spEsc_(w.warna) +
          '" onclick="spKeCutting(this.dataset.warna)" ' +
          'type="button">Catat ' + totalBelum + ' pcs sebagai Hasil Cutting</button>'
        : (sudah > 0
          ? '<p class="sp-info">Semua set lengkap sudah tercatat di Hasil Cutting.</p>'
          : '')) +
    '</div>';
  }).join("");
}

/**
 * Pindah ke tab Hasil Cutting dengan angka set lengkap sudah terisi.
 *
 * SENGAJA tidak menulis otomatis. Kadang komponen memang sengaja dipotong lebih
 * dulu dan setnya belum mau dinyatakan siap; memaksa sistem menyimpulkan sendiri
 * kapan sebuah set "lengkap" akan salah di kasus yang tidak terduga. Yang
 * dihilangkan cuma pekerjaan menyalin angkanya.
 */
function spKeCutting(warna) {
  const w = (window.SP_SET_LENGKAP || []).filter(function (x) { return x.warna === warna; })[0];
  if (!w) return;
  // Tabel Hasil Cutting punya baris per (item, warna) -- kolom .sp-warna
  // berisi warna MURNI, bukan "style · warna". Kirim keduanya: warna untuk
  // mencocokkan, style untuk memilih baris yang benar kalau warnanya sama.
  window.SP_ISI_CUTTING = {
    warna: w.warnaMurni || warna,
    style: w.style || "",
    siap: w.belumDicatat || w.siap
  };
  spSwitchTab("cutting");

  // Tabel cutting mungkin belum dimuat (spSwitchTab baru memanggilnya, dan
  // jawabannya datang dari server). Ditunggu sampai barisnya benar-benar ada,
  // bukan menebak dengan satu setTimeout -- di koneksi lambat 600ms tidak cukup,
  // dan gejalanya persis seperti "baris tidak ketemu".
  let coba = 0;
  const tunggu = setInterval(function () {
    coba++;
    const ada = document.querySelectorAll("#sp-cut-tabel tbody tr").length;
    if (ada || coba > 20) {          // maks ~6 detik
      clearInterval(tunggu);
      spTerapkanIsiCutting_();
    }
  }, 300);
}

/**
 * Isi kolom qty di tab Hasil Cutting dari set lengkap.
 *
 * Tiga hal yang harus tepat, dan versi pertama salah di ketiganya:
 *   - tabelnya `#sp-cut-tabel`, BUKAN `#sp-tabel` (itu tabel Loading)
 *   - input-nya `.sp-cut-qty`, bukan sembarang input[data-size]
 *   - nama warna ada di `.sp-warna`, dan dicocokkan PERSIS -- `indexOf` membuat
 *     "Butter Motif 1" juga cocok dengan "Butter Motif 12"
 *
 * Menebak struktur DOM tab lain memang rapuh. Karena itu kalau tidak ketemu,
 * angkanya tetap diberitahukan supaya bisa disalin manual -- bukan gagal diam.
 */
function spTerapkanIsiCutting_() {
  const isi = window.SP_ISI_CUTTING;
  if (!isi) return;

  const rapikan = function (x) {
    return String(x || "").trim().toLowerCase().replace(/\s+/g, " ");
  };
  const targetWarna = rapikan(isi.warna);

  let terisi = 0, barisKetemu = false;
  document.querySelectorAll("#sp-cut-tabel tbody tr").forEach(function (tr) {
    const elWarna = tr.querySelector(".sp-warna");
    if (!elWarna || rapikan(elWarna.textContent) !== targetWarna) return;
    // Warna saja tidak cukup kalau PO punya beberapa style dengan warna sama.
    // Sub-baris item memuat "Artikel / Style" -- dicocokkan kalau style dikirim.
    if (isi.style) {
      // Perbaikan v122: v109 memindahkan nama item dari baris ke header
      // kelompok, jadi mencocokkan lewat teks baris SELALU gagal -- tombol
      // "Catat X pcs" mati sejak itu. Baris kini membawa identitasnya
      // sebagai data-attribute; teks tampilan bukan tempat menyimpan data.
      const cocokDs = rapikan(tr.dataset.style || "") === rapikan(isi.style) ||
        rapikan(tr.dataset.artikel || "") === rapikan(isi.style);
      const adaDs = (tr.dataset.style || tr.dataset.artikel);
      if (adaDs) { if (!cocokDs) return; }
      else if (rapikan(tr.textContent || "").indexOf(rapikan(isi.style)) === -1) return;
    }
    barisKetemu = true;
    tr.querySelectorAll(".sp-cut-qty").forEach(function (inp) {
      const v = isi.siap[inp.dataset.size];
      if (v > 0) { inp.value = v; terisi++; }
    });
  });

  window.SP_ISI_CUTTING = null;

  if (terisi) {
    // Total di baris & ringkasan bawah tidak ikut terhitung kalau cuma value
    // yang diubah -- oninput tidak menyala untuk perubahan dari kode.
    if (typeof spHitungTotalCutting === "function") spHitungTotalCutting();
    const el = document.getElementById("sp-cut-tabel");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }

  const angka = Object.keys(isi.siap)
    .map(function (sz) { return sz + " " + isi.siap[sz]; }).join(", ");
  alert(barisKetemu
    ? ("Baris '" + isi.warna + "' ketemu, tapi ukurannya (" + angka + ") tidak ada " +
       "kolom isian di tab Hasil Cutting.\n\nBiasanya karena ukuran itu qty ordernya 0. " +
       "Periksa dulu rincian ordernya.")
    : ("Baris warna '" + isi.warna + "' tidak ketemu di tab Hasil Cutting.\n\n" +
       "Isi angkanya manual: " + angka));
}

function spRenderRekapKain_() {
  const semua = window.SP_KAIN || [];
  const wadah = document.getElementById("sp-kain-rekap");
  // v210: tombol Laporan Cutting -- dokumen cetak per PO yang merangkum
  // hasil potong vs order, konsumsi kain, sisa roll, gelaran, dan mutu.
  // Dibuka sebagai pratinjau modal seperti dokumen lain. Dideklarasikan di
  // sini, DI LUAR cabang kosong -- const berskop blok, dan cabang render
  // utama juga memakainya.
  const tombolLaporan = window.SP_PO_AKTIF
    ? '<div class="sp-laporan-aksi">' +
        spTombolDok_("sp-spk-btn utama", "&#128438; Cetak Laporan Cutting",
          "/p/cetak.html?jenis=laporancutting&id=" + encodeURIComponent(window.SP_PO_AKTIF),
          "Laporan Cutting " + window.SP_PO_AKTIF, "hasil potong, konsumsi kain, sisa roll, gelaran, mutu") +
      '</div>'
    : '';
  if (!semua.length) {
    wadah.innerHTML = tombolLaporan + '<p class="sp-info">Belum ada data kain untuk PO ini.</p>';
    return;
  }
  // Kain x warna menghasilkan perkalian: 4 kain x 5 warna = 20 baris, padahal
  // mungkin cuma 6 kombinasi yang dipakai. Baris kosong bukan sekadar
  // memanjangkan tabel -- ia menyembunyikan baris yang perlu diperiksa di
  // antara belasan angka nol.
  //
  // Yang belum ada angkanya tetap bisa DIBUKA: di situlah hasil ukur diisi
  // kalau ternyata kombinasinya dipakai juga.
  const berangka = semua.filter(function (k) { return !k.hanyaPerkiraan; });
  const belum = semua.filter(function (k) { return k.hanyaPerkiraan; });
  const tampilSemua = !!window.SP_KAIN_SEMUA;
  const dipakai = (tampilSemua || !berangka.length) ? semua : berangka;

  wadah.innerHTML = tombolLaporan +
    (belum.length && !tampilSemua && berangka.length
      ? '<p class="sp-info">' + berangka.length + ' kombinasi punya angka. ' +
        '<a class="sp-tautan" href="#" onclick="window.SP_KAIN_SEMUA=true;' +
        'spRenderRekapKain_();return false;">Tampilkan ' + belum.length +
        ' kombinasi lain</a> yang belum dipakai.</p>'
      : '') +
    '<div class="sp-tabelwrap sp-tabelwrap-kartu"><table class="sp-tabel sp-tabel-kartu"><thead><tr>' +
      '<th>Kain</th><th>Warna</th><th>Diterima</th><th>Terpakai</th><th>Re-cut</th><th>Panel klien</th>' +
      '<th>Sisa hitung</th><th>Sisa ukur</th><th>Selisih</th></tr></thead><tbody>' +
      dipakai.map(function (k) {
        const kelas = k.tanda ? ("sp-kain-" + k.tanda) : "";
        const kodeSungguhan = (k.perKode || []).filter(function (pk) { return !!pk.kode; });
        const satuKode = ((k.perKode || []).length === 1 && kodeSungguhan.length === 1) ? kodeSungguhan[0] : null;
        return '<tr class="' + kelas + '">' +
          '<td data-label="Kain"><b>' + spEsc_(k.jenis) + '</b></td>' +
          // Kain klien selalu datang per warna, jadi warna sekelas dengan nama
          // kain di rekap ini -- bukan pelengkap.
          '<td data-label="Warna">' + (k.warna && k.warna !== "(semua warna)"
            ? spEsc_(k.warna)
            : '<span class="sp-kosong">semua warna</span>') +
            // v203: satu kode saja -> ditempel di sini, tidak perlu baris rincian
            // (angkanya pasti sama dengan induknya).
            (satuKode ? ' <span class="sp-kode-kain">' + spEsc_(satuKode.kode) + '</span>' : '') +
            '</td>' +
          // Kalau roll sudah dicatat, angka DITERIMA berasal dari roll dan
          // estimasi order jadi pembanding -- bukan diganti diam-diam.
          // Selisihnya sendiri informasi: estimasi 100 yds tapi datang 95 yds
          // adalah hal yang perlu ketahuan, bukan disembunyikan.
          '<td data-label="Diterima">' + k.diterima + ' m' +
            (k.diterimaAsli && k.satuanAsli
              ? ' <small>(' + k.diterimaAsli + ' ' + spEsc_(k.satuanAsli) + ')</small>' : '') +
            (k.estimasiBeda
              ? '<div class="sp-estimasi-beda">estimasi ' + k.estimasi + ' m</div>' : '') +
            '</td>' +
          '<td data-label="Terpakai">' + k.terpakai + '</td>' +
          '<td data-label="Re-cut">' + (k.terpakaiRecut
            ? (k.terpakaiRecut + ' m' + (k.qtyRecut ? ' <small>(' + k.qtyRecut + ' pcs)</small>' : ''))
            : '&#8212;') + '</td>' +
          // v306 (PK-2, gs >= @340): kain yang dibawa klien sebagai panel -- dulu tidak ada di neraca,
          // tampil sebagai "selisih -6,5 m PERHATIKAN" tanpa penjelasan.
          '<td data-label="Panel klien">' + (k.terpakaiPanelKlien
            ? (k.terpakaiPanelKlien + ' m' + (k.qtyPanelKlien ? ' <small>(' + k.qtyPanelKlien + ' pcs)</small>' : ''))
            : '&#8212;') + '</td>' +
          '<td data-label="Sisa hitung">' + k.sisaHitung + '</td>' +
          // v207: kotak ukur manual HANYA untuk kain yang rollnya belum
          // tercatat. Kalau roll ada, sisa datang dari pengukuran per roll
          // dan backend memang mengabaikan isian di sini (terukurRoll menang
          // atas terukur) -- menampilkan kotak yang tidak berpengaruh adalah
          // mengundang orang mengisi sesuatu yang hilang tanpa jejak.
          '<td data-label="Sisa ukur">' + (
            k.sisaDariRoll
              ? '<span class="sp-kain-dariroll' + (k.rollLengkap ? '' : ' belum') + '">' +
                  k.sisaTerukur + '<small>' +
                  (k.rollLengkap
                    ? (k.rollDiukur + ' roll diukur')
                    : (k.rollDiukur + ' dari ' + k.jumlahRoll + ' roll \u00b7 belum lengkap')) +
                  '</small></span>'
              : (k.jumlahRoll > 0
                  ? '<span class="sp-kosong">ukur per roll di atas' +
                      (k.jumlahRoll > k.rollDiukur
                        ? ' &#183; ' + (k.jumlahRoll - k.rollDiukur) + ' belum' : '') +
                    '</span>'
                  : (k.sisaTerukur === null
                      ? '<input class="sp-kain-ukur" data-jenis="' + spEsc_(k.jenis) +
                        '" data-warna="' + spEsc_(k.warna === "(semua warna)" ? "" : (k.warna || "")) +
                        '" inputmode="decimal" placeholder="ukur" type="text"/>'
                      : k.sisaTerukur))) + '</td>' +
          '<td data-label="Selisih">' + (k.selisih === null ? "-"
            : (k.selisih + " (" + k.persenSelisih + "%) " + k.tanda)) + '</td></tr>' +
          // v203: rincian per KODE KAIN di bawah baris kain/warna -- bahasa
          // yang dipakai klien di surat jalannya. Baris induk tetap angka
          // total; rincian hanya kalau ada kode sungguhan. Sisa ukur dan
          // selisih memang tidak per kode: hasil ukur dicatat per roll, dan
          // roll sudah membawa kodenya masing-masing di panel Roll Kain.
          (satuKode ? [] : (k.perKode || [])).map(function (pk) {
            return '<tr class="sp-kain-kode">' +
              '<td data-label="Kain"></td>' +
              '<td data-label="Kode">' + (pk.kode
                ? '<span class="sp-kode-kain">' + spEsc_(pk.kode) + '</span>'
                : '<span class="sp-kosong">tanpa kode</span>') +
                (pk.jumlahRoll ? ' <small>' + pk.jumlahRoll + ' roll</small>' : '') + '</td>' +
              '<td data-label="Diterima">' + pk.diterima + ' m</td>' +
              '<td data-label="Terpakai">' + pk.terpakai + '</td>' +
              '<td data-label="Re-cut"></td>' +
              '<td data-label="Panel klien"></td>' +
              '<td data-label="Sisa hitung">' + pk.sisaHitung + '</td>' +
              '<td data-label="Sisa ukur"></td><td data-label="Selisih"></td></tr>';
          }).join("");
      }).join("") +
    '</tbody></table></div>' +
    // v207: tombol ikut hilang kalau tidak ada satu pun kotak ukur manual --
    // tombol simpan yang tidak punya isian adalah janji kosong.
    (dipakai.some(function (k) { return !k.sisaDariRoll && !(k.jumlahRoll > 0) && k.sisaTerukur === null; })
      ? '<button class="sp-simpan-btn" onclick="spSimpanSisaKain(this)" type="button">Simpan Hasil Ukur</button>'
      : '') +
    '<p class="sp-info">Selisih wajar sampai ' + (window.SP_KAIN_AMBANG.ambangWajar || 3) +
      '%. Di atas ' + (window.SP_KAIN_AMBANG.ambangPeriksa || 7) + '% perlu diperiksa. ' +
      'Selisih memang selalu ada &#8212; penyusutan kain dan potongan yang tidak utuh.</p>';
}

/**
 * Riwayat re-cut. Ditampilkan di bawah rekap kain -- di situlah pertanyaan
 * "kenapa kainnya habis lebih cepat" muncul, dan jawabannya ada di sini.
 */
function spRenderRecut_() {
  const wadah = document.getElementById("sp-recut-riwayat");
  if (!wadah) return;
  const recut = window.SP_RECUT || {};
  const kainList = Object.keys(recut);
  if (!kainList.length) {
    wadah.innerHTML = '<p class="sp-info">Belum ada re-cut tercatat.</p>';
    return;
  }

  let totalKain = 0, totalPcs = 0;
  const baris = [];
  kainList.forEach(function (kain) {
    totalKain += recut[kain].kainTerpakai || 0;
    totalPcs += recut[kain].total || 0;
    (recut[kain].rincian || []).forEach(function (r) {
      baris.push('<tr>' +
        '<td data-label="Tanggal">' + spEsc_(spGlTgl_(r.tanggal)) + '</td>' +
        '<td data-label="Warna">' + spEsc_(r.warna || "-") + '</td>' +
        '<td data-label="Komponen"><b>' + spEsc_(r.komponen || "-") + '</b></td>' +
        '<td data-label="Kain">' + spEsc_(kain) + '</td>' +
        '<td data-label="Jumlah">' + (r.qty || 0) + ' pcs</td>' +
        '<td data-label="Kain terpakai">' + (r.kain || 0) + ' m</td>' +
        '<td data-label="Alasan">' + spEsc_(r.alasan || "-") +
          (r.recutDariQC ? ' <span class="sp-tag-kembali">' + spEsc_(r.recutDariQC) + '</span>' : '') +   // v185
        '</td></tr>');
    });
  });

  wadah.innerHTML =
    '<div class="sp-tabelwrap sp-tabelwrap-kartu"><table class="sp-tabel sp-tabel-kartu"><thead><tr>' +
      '<th>Tanggal</th><th>Warna</th><th>Komponen</th><th>Kain</th>' +
      '<th>Jumlah</th><th>Kain terpakai</th><th>Alasan</th></tr></thead><tbody>' +
      baris.join("") + '</tbody></table></div>' +
    '<p class="sp-info">Total re-cut: <b>' + totalPcs + ' panel</b>, kain <b>' +
      (Math.round(totalKain * 100) / 100) + ' m</b>. ' +
      'Angka ini yang menjelaskan selisih sisa kain &#8212; bukan sekadar "penyusutan".</p>';
}

/**
 * Panel ROLL KAIN. Dua bagian, sesuai dua titik catatnya:
 *   atas  -> daftar roll yang sudah diterima + isian sisa per roll
 *   bawah -> form tambah roll (dipakai saat kain datang)
 */
function spRenderRoll_() {
  const wadah = document.getElementById("sp-roll-panel");
  if (!wadah) return;
  const daftar = window.SP_ROLL || [];

  const blok = daftar.map(function (g) {
    const baris = g.roll.map(function (r) {
      const diukur = r.sisaTerukur !== null && r.sisaTerukur !== undefined;
      // v445 SPEC-CUTTING-KG D11: roll kain timbangan tampil APA ADANYA (berat kg, tanpa angka meter palsu); sisanya ditimbang di halaman
      // Cutting per roll -- form ini tidak menawarkan isian (server juga menolak: simpanSisaRoll_ tolakKg).
      if (String(r.satuan || "").trim().toLowerCase() === "kg") {
        const kgT = function (v) { return spEsc_(String(v).replace(".", ",")); };
        return '<tr class="sp-roll-kg"><td data-label="No Roll"><b>' + spEsc_(r.noRoll || "-") + '</b>' + (r.kodeKain ? '<div class="sp-kode-kain">' + spEsc_(r.kodeKain) + '</div>' : '') + '</td>' +
          '<td data-label="Panjang awal">' + kgT(r.panjangAwal) + ' kg' + (r.gpm ? ' <small>(' + kgT(r.gpm) + ' g/m)</small>' : '') + '</td>' +
          '<td data-label="Terpakai">&#8212;</td>' +
          '<td data-label="Sisa terukur">' + (diukur ? kgT(r.sisaTerukur) + ' kg' : '<small class="sp-roll-kg-ket">ditimbang di halaman Cutting per roll</small>') + '</td>' +
          '<td data-label="Kondisi"><span class="sp-roll-kondisi-auto">' + spEsc_(r.kondisiSisa || "-") + '</span></td>' +
          '<td data-label=""><button class="sp-btn-kecil sp-btn-bahaya" onclick="spBatalRoll(\'' + rjdAttrJs_(r.idRoll) + '\')" type="button">Batal</button></td></tr>';
      }
      // v204: sisa boleh diukur dalam satuan lain (roll 100 yds, diukur
      // dengan meteran). Terpakai karena itu dihitung di METER, lalu
      // ditampilkan dalam meter juga -- mencampur "100 yds" dengan "10 m"
      // dalam satu pengurangan adalah persis kesalahan yang mau dihindari.
      const satuanRoll = r.satuan || "m";
      // Belum diukur -> bawaan METER (alat ukur di lantai). Sudah diukur ->
      // satuan yang tersimpan; data sebelum v204 kosong dan dibaca backend
      // sebagai satuan roll, jadi angkanya tidak berubah arti.
      const satuanSisa = r.satuanSisa || (diukur ? satuanRoll : "m");
      const keM = function (v, u) { return (u === "yds") ? (v * 0.9144) : v; };
      const terpakai = diukur
        ? (Math.round((keM(r.panjangAwal, satuanRoll) - keM(r.sisaTerukur, satuanSisa)) * 100) / 100)
        : null;
      return '<tr' + (diukur ? '' : ' class="sp-roll-belum"') + '>' +
        '<td data-label="No Roll"><b>' + spEsc_(r.noRoll || "-") + '</b>' +
          // v203: kode kain dari surat jalan klien, per roll.
          (r.kodeKain ? '<div class="sp-kode-kain">' + spEsc_(r.kodeKain) + '</div>' : '') + '</td>' +
        // Angka ASLI di depan, konversi di belakang dalam kurung. Roll yang
        // datang 60 yds ditampilkan "60 yds" -- bukan "54,86 m" yang terasa
        // seperti angka lain saat dicocokkan dengan surat jalan supplier.
        '<td data-label="Panjang awal">' + r.panjangAwal + ' ' + spEsc_(r.satuan || "m") +
          (r.satuan && r.satuan !== "m"
            ? ' <small>(' + r.panjangAwalMeter + ' m)</small>' : '') + '</td>' +
        '<td data-label="Terpakai">' + (terpakai === null ? "&#8212;"
          : (terpakai + ' m')) + '</td>' +
        // Satuan ditempel di label kolom, bukan cuma di header: di layar sempit
        // tabel jadi kartu dan headernya hilang -- kalau satuan cuma di header,
        // orang mengisi angka tanpa tahu satuannya apa.
        // v204: satuan sisa dipilih di sebelah angkanya, default METER --
        // itu yang dipakai meteran di lantai. Sebelumnya angka masuk sebagai
        // satuan roll tanpa label apa pun di layar lebar, jadi "10" yang
        // dimaksud 10 m tercatat 10 yds tanpa ada yang bisa menyadarinya.
        '<td data-label="Sisa terukur" class="sp-roll-sisa-sel">' +
          '<div class="sp-roll-ukur">' +
            '<input class="sp-roll-sisa" data-id="' + spEsc_(r.idRoll) +
              '" inputmode="decimal" placeholder="ukur" oninput="spKonversiSisaRoll_(this)" ' +
              'type="text" value="' + (diukur ? r.sisaTerukur : "") + '"/>' +
            '<select class="sp-roll-satuansisa" data-id="' + spEsc_(r.idRoll) +
              '" onchange="spKonversiSisaRoll_(this)">' +
              ["m", "yds"].map(function (u) {
                return '<option' + (u === satuanSisa ? ' selected="selected"' : '') +
                  ' value="' + u + '">' + u + '</option>';
              }).join("") +
            '</select>' +
          '</div>' +
          '<div class="sp-konversi" data-awal-m="' +
            (Math.round(keM(r.panjangAwal, satuanRoll) * 100) / 100) + '"></div></td>' +
        '<td data-label="Kondisi">' +
          // v206: kondisi DITURUNKAN dari sisa vs panjang awal, tidak dipilih.
          // Dropdown yang bisa bertentangan dengan angkanya adalah sumber
          // ringkasan "utuh" yang berbohong.
          '<span class="sp-roll-kondisi-auto">' + spEsc_(spKondisiSisa_(
            (diukur ? r.sisaTerukur : null), satuanSisa, keM(r.panjangAwal, satuanRoll))) +
          '</span></td>' +
        '<td data-label=""><button class="sp-btn-kecil sp-btn-bahaya" onclick="spBatalRoll(\'' +
          rjdAttrJs_(r.idRoll) + '\')" type="button">Batal</button></td></tr>';
    }).join("");

    // Rincian utuh vs potongan: ini yang membuat sisa bisa dijelaskan ke klien.
    // "Sisa 57 m" tidak cukup -- 45 m roll utuh dan 12 m potongan punya nilai
    // yang sangat berbeda.
    const rincian = (g.sudahDiukur > 0)
      ? '<div class="sp-roll-rincian">' +
          '<span>Sisa <b>' + g.totalSisa + ' m</b></span>' +
          '<span class="sp-chip">utuh <b>' + g.sisaUtuh + '</b></span>' +
          '<span class="sp-chip">potongan <b>' + g.sisaPotongan + '</b></span>' +
          (g.belumDiukur ? '<span class="sp-roll-belum-tag">' + g.belumDiukur +
            ' roll belum diukur</span>' : '') +
        '</div>'
      : '<div class="sp-roll-rincian"><span class="sp-roll-belum-tag">' +
          g.jumlahRoll + ' roll belum diukur</span></div>';

    // v203: kalau semua roll satu kode, tampilkan di judul supaya tidak
    // diulang di tiap baris; kalau campur, biarkan per baris yang bicara.
    const kodeSemua = g.roll.map(function (r) { return r.kodeKain || ""; })
      .filter(function (k, i, a) { return a.indexOf(k) === i; });
    const kodeJudul = (kodeSemua.length === 1 && kodeSemua[0])
      ? ' <span class="sp-kode-kain sp-kode-kain-inline">' + spEsc_(kodeSemua[0]) + '</span>' : '';
    return '<div class="sp-set-blok">' +
      '<div class="sp-set-judul">' + spEsc_(g.jenis) +
        (g.warna && g.warna !== "(semua warna)" ? ' &#183; ' + spEsc_(g.warna) : '') + kodeJudul +
        '<span class="sp-set-siap">' + g.jumlahRoll + ' ROLL <b>' +
          g.totalPanjangAwal + ' m</b>' +
          (g.satuanAsli && g.satuanAsli !== "m"
            ? ' <small>(dicatat dalam ' + spEsc_(g.satuanAsli) + ')</small>' : '') +
        '</span></div>' +
      rincian +
      '<div class="sp-tabelwrap sp-tabelwrap-kartu"><table class="sp-tabel sp-tabel-kartu">' +
        '<thead><tr><th>No Roll</th><th>Panjang awal</th><th>Terpakai</th>' +
        '<th>Sisa terukur</th><th>Kondisi</th><th></th></tr></thead><tbody>' + baris +
        '</tbody></table></div>' +
    '</div>';
  }).join("");

  // v204b: form "Tambah roll" DI ATAS daftar. Urutan kerjanya memang begitu --
  // kain datang lebih dulu, sisanya diukur berminggu kemudian. Di bawah
  // daftar, form itu perlu digulir melewati 16 baris roll setiap kali kiriman
  // baru masuk. "Simpan Hasil Ukur Roll" tetap menempel di bawah daftar,
  // dekat dengan kotak-kotak yang barusan diisi.
  wadah.innerHTML =
    spFormTambahRoll_() +
    (daftar.length
      ? blok + '<button class="sp-simpan-btn" onclick="spSimpanSisaRoll(this)" type="button">' +
        'Simpan Hasil Ukur Roll</button>'
      : '<p class="sp-info">Belum ada roll tercatat. Isi saat kain datang &#8212; ' +
        'nomor roll dan panjangnya. Sisanya diukur nanti setelah selesai digelar.</p>');
}

function spFormTambahRoll_() {
  const kain = window.SP_PO_KAIN || [];
  const warna = window.SP_PO_WARNA || [];
  return '<div class="sp-roll-tambah">' +
    '<details class="sp-roll-lipat"' + ((window.SP_ROLL || []).length ? '' : ' open="open"') + '>' +
    '<summary class="sp-lbl">Tambah roll (saat kain datang)</summary>' +
    '<p class="sp-info">Roll yang dicatat lewat Cutting per roll sudah otomatis masuk daftar di bawah. Form ini hanya untuk mendaftarkan roll lebih dulu, sebelum dipotong.</p>' +
    // v354: MODE KARTU disambungkan. `data-label` sudah ditulis di tiap <td>
    // sejak form ini dibuat dan `simpro-spk.css:382` sudah punya media query
    // di bawah 760px -- yang kurang hanya kedua kelas ini, jadi tujuh kolom
    // tetap jadi tabel di layar HP. Terukur di 390 px: kotak Warna 28 px
    // dengan RUANG TEKS 10 px untuk "Dusty Pink" yang butuh 65 px, dan lima
    // dari enam kotak terpotong. Tabel DAFTAR roll tepat di bawahnya sudah
    // memakai kedua kelas ini sejak awal; form inilah yang menyimpang.
    '<div class="sp-tabelwrap sp-tabelwrap-kartu"><table class="sp-tabel sp-tabel-kartu"><thead><tr>' +
      '<th>Jenis Kain</th><th>Warna</th><th>Kode Kain</th><th>No Roll</th><th>Panjang</th>' +
      '<th>Satuan</th><th></th>' +
    '</tr></thead><tbody id="sp-roll-baru"></tbody></table></div>' +
    '<button class="sp-btn-kecil" onclick="spTambahBarisRoll()" type="button">+ Tambah baris</button> ' +
    '<button class="sp-simpan-btn" onclick="spSimpanRoll(this)" type="button">Simpan Roll</button>' +
    '<datalist id="sp-datalist-kainroll">' +
      kain.map(function (k) { return '<option value="' + spEsc_(k) + '"></option>'; }).join("") +
    '</datalist>' +
    '<datalist id="sp-datalist-warnaroll">' +
      warna.map(function (w) { return '<option value="' + spEsc_(w) + '"></option>'; }).join("") +
    '</datalist>' +
    '</details>' +
  '</div>';
}

function spTambahBarisRoll() {
  const tb = document.getElementById("sp-roll-baru");
  if (!tb) return;
  // Baris baru mewarisi kain & warna dari baris sebelumnya: kain datang
  // biasanya beberapa roll sekaligus untuk warna yang sama, dan mengetik
  // ulang tiap baris itu pekerjaan sia-sia.
  const terakhir = tb.querySelector("tr:last-child");
  const kainLama = terakhir ? (terakhir.querySelector(".sp-rb-kain").value || "") : "";
  const warnaLama = terakhir ? (terakhir.querySelector(".sp-rb-warna").value || "") : "";
  // v203: kode ikut disalin ke baris berikutnya -- 16 roll satu kiriman
  // biasanya satu kode; yang berbeda tinggal diganti.
  const kodeLama = terakhir ? ((terakhir.querySelector(".sp-rb-kode") || {}).value || "") : "";
  const satuanLama = terakhir
    ? ((terakhir.querySelector(".sp-rb-satuan") || {}).value || "m") : "m";
  tb.insertAdjacentHTML("beforeend",
    '<tr>' +
      '<td data-label="Jenis Kain"><input class="sp-rb-kain" list="sp-datalist-kainroll" ' +
        'placeholder="jenis kain" type="text" value="' + spEsc_(kainLama) + '"/></td>' +
      '<td data-label="Warna"><input class="sp-rb-warna" list="sp-datalist-warnaroll" ' +
        'placeholder="warna" type="text" value="' + spEsc_(warnaLama) + '"' +
        ' onchange="spIsiKodeRoll_(this)"/></td>' +
      // v203: kode kain dari surat jalan klien. Datalist = kode rencana SO
      // (sp-datalist-kodekain, dibuat form gelaran); saat warna dipilih dan
      // kotak masih kosong, diisi dari rencana untuk (warna, kain) itu.
      '<td data-label="Kode Kain"><input class="sp-rb-kode" list="sp-datalist-kodekain" ' +
        'placeholder="mis. C75" type="text" value="' + spEsc_(kodeLama) + '" ' +
        'style="text-transform:uppercase"/></td>' +
      '<td data-label="No Roll"><input class="sp-rb-no" placeholder="mis. R-01" type="text"/></td>' +
      '<td data-label="Panjang"><input class="sp-rb-panjang" min="0" ' +
        'inputmode="decimal" oninput="spHitungKonversiRoll_(this)" placeholder="0" type="text"/>' +
        '<div class="sp-konversi"></div></td>' +
      // Satuan DIPILIH, tidak diasumsikan. Backend sebelumnya memasang "m"
      // diam-diam -- dan roll 60 yard yang diketik "60" akan salah 12% tanpa
      // ada yang menyadarinya. Form kain klien juga punya pilihan yds/m, jadi
      // orang wajar mengira di sini bisa memilih juga.
      '<td data-label="Satuan"><select class="sp-rb-satuan" ' +
        'onchange="spHitungKonversiRoll_(this)">' +
        ['m', 'yds'].map(function (u) {
          return '<option' + (u === satuanLama ? ' selected="selected"' : '') +
            ' value="' + u + '">' + u + '</option>';
        }).join("") +
      '</select></td>' +
      '<td data-label=""><button class="sp-btn-kecil sp-btn-bahaya" onclick="this.closest(\'tr\').remove()" ' +
        'type="button">&#10005;</button></td>' +
    '</tr>');
}

/**
 * Pratinjau konversi saat mengetik. Muncul HANYA kalau satuannya bukan meter --
 * kalau selalu tampil, "(100 m)" di bawah "100 m" cuma jadi bising.
 *
 * Ini yang membuat "60 yds" terasa aman diketik: angkanya tetap 60 seperti di
 * surat jalan supplier, dan setaranya dalam meter terlihat langsung.
 */
/** v203: isi kode kain roll dari rencana SO kalau kotaknya masih kosong. */
function spIsiKodeRoll_(el) {
  const tr = el.closest("tr");
  if (!tr) return;
  const kotak = tr.querySelector(".sp-rb-kode");
  if (!kotak || kotak.value.trim()) return;
  const rencana = (window.SP_BAHAN_RENCANA && window.SP_BAHAN_RENCANA.peta) || {};
  const norm = function (x) { return String(x || "").trim().toLowerCase().replace(/\s+/g, " "); };
  const warna = (tr.querySelector(".sp-rb-warna") || {}).value || "";
  const kain = (tr.querySelector(".sp-rb-kain") || {}).value || "";
  kotak.value = rencana[norm(warna) + "||" + norm(kain)] || "";
}

function spHitungKonversiRoll_(el) {
  const tr = el.closest("tr");
  if (!tr) return;
  const wadah = tr.querySelector(".sp-konversi");
  if (!wadah) return;
  const nilai = spParseDesimal_((tr.querySelector(".sp-rb-panjang") || {}).value) || 0;   // @P18-C
  const satuan = (tr.querySelector(".sp-rb-satuan") || {}).value || "m";
  if (!nilai || satuan === "m") { wadah.textContent = ""; return; }
  // 1 yard = 0.9144 m -- angka yang sama dengan METER_PER_YARD di backend.
  wadah.textContent = "= " + (Math.round(nilai * 0.9144 * 100) / 100) + " m";
}

function spSimpanRoll(btn) {
  // v343 (PF-3): daftar marker/roll yang terender milik PO mana?
  if (!spPoFormSah_(window.SP_MARKER_PO, "Form terima roll")) return;
  const roll = [], galatRoll = [];
  document.querySelectorAll("#sp-roll-baru tr").forEach(function (tr) {
    const jenisKain = (tr.querySelector(".sp-rb-kain").value || "").trim();
    // @P18-C WJ-4: '50,5' dulu jadi 505 (browser Inggris) atau baris hilang diam-diam (NaN).
    const panjangTeks = String(tr.querySelector(".sp-rb-panjang").value || "").trim();
    const gRoll = spGalatDesimal_("Panjang roll " + (jenisKain || ""), panjangTeks, SP_BATAS_DESIMAL.roll, "");
    if (gRoll) { galatRoll.push(gRoll); return; }
    const panjang = spParseDesimal_(panjangTeks);
    if (!jenisKain || !(panjang > 0)) return;
    roll.push({
      jenisKain: jenisKain,
      warna: (tr.querySelector(".sp-rb-warna").value || "").trim(),
      noRoll: (tr.querySelector(".sp-rb-no").value || "").trim(),
      kodeKain: ((tr.querySelector(".sp-rb-kode") || {}).value || "").trim(),   // v203
      panjangAwal: panjang,
      satuan: (tr.querySelector(".sp-rb-satuan") || {}).value || "m"
    });
  });
  if (galatRoll.length) { alert(galatRoll.join("\n")); return; }
  if (!roll.length) { alert("Isi minimal satu roll: jenis kain dan panjangnya."); return; }
  const pulih = spTombolSibuk_(btn, "Menyimpan " + roll.length + " roll...");

  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "simpanRollKain",
      payload: spPayloadKunci_("roll", { idPurchaseOrder: window.SP_PO_AKTIF, roll: roll }) })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    rjdKunciLepas_("roll");   // @P18-A
    if (!d || !d.success) throw new Error((d && d.error) || "Gagal menyimpan.");
    alert(d.sudahTercatat
      ? "Roll ini SUDAH tersimpan sebelumnya -- kiriman tadi tidak dicatat dua kali. Periksa daftar roll di bawah."
      : d.tersimpan + " roll tersimpan" +
      (d.rincianSatuan ? (" (" + d.rincianSatuan + ")") : "") + ".");
    spMuatGelaran();   // tombol dipulihkan oleh render ulang
  })
  .catch(function (e) { try { pulih(); } catch (x) {} alert(spPesanGalatTulis_(e, "roll ini")); });   // @P18-A
}

/**
 * v204 -- indikator "sedang bekerja" untuk tombol aksi.
 *
 * Tiga tombol di area Roll & Rekap Kain (Simpan Roll, Simpan Hasil Ukur Roll,
 * Simpan Hasil Ukur) mengirim fetch TANPA tanda apa pun: tombolnya tetap
 * hidup, teksnya tidak berubah, dan sukses cuma memuat ulang daftar --
 * yang perlu beberapa detik. Orang wajar menyimpulkan kliknya tidak masuk,
 * lalu menekan lagi berkali-kali. Setiap tekanan = satu permintaan lagi.
 *
 * Tombol lain (Simpan Hasil Potong, Setoran, dll) sudah punya pola ini
 * sejak lama; di sini pola itu dijadikan satu helper supaya tombol
 * berikutnya tidak perlu mengulang tiga baris yang sama -- dan tidak ada
 * lagi tombol yang lupa diberi tanda.
 *
 * Dipakai: const pulih = spTombolSibuk_(btn, "Menyimpan...");  ... pulih();
 */
/* ============================================================
 * v304 (8 Sep 2026, AUDIT-PRODUKSI PL-6) -- SATU PEMBUNGKUS KIRIM UNTUK RUTE TULIS
 * ============================================================
 * Masalah lama di 12 jalur simpan: sesudah "Failed to fetch" tombol dinyalakan lagi dengan
 * isian tetap di layar, padahal Google kadang menjawab 200 tanpa header CORS SESUDAH server
 * menulis (simpro-global.js v219). Klik kedua = baris kedua. Pembungkus ini:
 *   1. membaca jawaban sebagai teks lalu JSON.parse -- jawaban HTML (login habis) jadi pesan
 *      yang terbaca, bukan "Unexpected token <";
 *   2. pada TypeError (jaringan/CORS) memanggil opsi.periksa() -> Promise<bool> "sudah masuk?"
 *      SEBELUM tombol dinyalakan: kalau sudah, beri tahu dan lanjutkan seperti sukses; kalau
 *      belum, baru tawarkan simpan lagi; kalau pemeriksaan gagal, larang simpan lagi.
 * Pengaman sejati tetap di server (anti-kembar @335-@337); ini jaring kedua di layar.
 * opsi = { btn, sukses(res|null), periksa(): Promise<bool>, teksSibuk, kunci, aksi }
 * v443 -- opsi.kunci = nama kunci rjdKunciIsian_ milik form itu: DILEPAS begitu jawaban server TERBACA (berhasil maupun
 * ditolak), DITAHAN kalau jawabannya tidak sampai (jaringan) atau tidak terbaca -- pola gelaran/surat jalan (P18-A). Pemakai
 * tanpa kunci tidak berubah. Dengan kunci, jaringan putus memakai pesan spPesanGalatTulis_ ("Tekan Simpan lagi tanpa
 * mengubah isian") -- kiriman ulang isian yang sama justru jalan yang aman. opsi.aksi = nama barangnya di pesan itu.
 */
function spKirim_(action, payload, opsi) {
  opsi = opsi || {};
  const pulih = spTombolSibuk_(opsi.btn, opsi.teksSibuk || "Menyimpan...");
  return fetch(SP_API_URL, { method: "POST", body: JSON.stringify({ idToken: SP_ID_TOKEN, action: action, payload: payload }) })
    .then(function (r) { return r.text(); }, spTandaiJaringan_)
    .then(function (teks) {
      let res;
      try { res = JSON.parse(teks); }
      catch (e) {
        throw new Error("Jawaban server bukan data (" + String(teks || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) + "). Login ulang atau coba lagi.");
      }
      if (opsi.kunci) rjdKunciLepas_(opsi.kunci);   // v443: server MENJAWAB -- berhasil atau menolak, keadaannya diketahui
      pulih();
      if (!res || !res.success) { alert((res && res.error) || "Ditolak server."); return null; }
      return opsi.sukses ? opsi.sukses(res) : res;
    })
    .catch(function (e) {
      // v344 (PF-5): syaratnya PENANDA JARINGAN, bukan `e instanceof TypeError`.
      // Bedanya bukan gaya: `opsi.sukses` berjalan di dalam rantai ini, jadi cacat
      // render di sana juga TypeError -- dan dengan syarat lama ia masuk ke jalur
      // periksa(), lalu dilaporkan sebagai "jawaban hilang di jalan". Dua kalimat
      // yang bisa keluar dari situ dua-duanya salah untuk cacat render: yang satu
      // menyatakan datanya sudah tersimpan, yang lain menyuruh SIMPAN LAGI.
      if (!(e && e.spJaringan) || typeof opsi.periksa !== "function") {
        pulih(); alert(opsi.kunci ? spPesanGalatTulis_(e, opsi.aksi) : spPesanGalat_(e, "Simpan")); return null;
      }
      if (opsi.btn) opsi.btn.textContent = "Jawaban tidak sampai, memeriksa...";
      return opsi.periksa().then(function (sudah) {
        pulih();
        if (sudah) {
          alert("Jawaban server hilang di jalan, tapi datanya SUDAH TERSIMPAN. Tidak perlu simpan lagi.");
          return opsi.sukses ? opsi.sukses(null) : null;
        }
        alert("Tidak sampai ke server. Angka masih di layar -- coba simpan lagi.");
        return null;
      }, function () {
        pulih();
        alert("Jawaban tidak sampai dan pemeriksaan gagal. JANGAN simpan lagi sebelum melihat daftar yang sudah tercatat.");
        return null;
      });
    });
}
/** v304: bandingkan angka kumulatif sebelum/sesudah lewat rute baca -- "sudah masuk?" untuk periksa(). */
function spPeriksaNaik_(action, badan, ambil, sebelum, tambah) {
  return fetch(SP_API_URL, { method: "POST", body: JSON.stringify(Object.assign({ idToken: SP_ID_TOKEN, action: action }, badan)) })
    .then(function (r) { return r.json(); }, spTandaiJaringan_)
    .then(function (d) {
      if (!d || !d.success) throw new Error((d && d.error) || "gagal");
      const sesudah = Number(ambil(d)) || 0;
      return sesudah >= (Number(sebelum) || 0) + (Number(tambah) || 0);
    });
}

function spTombolSibuk_(el, teks) {
  if (!el || el.tagName !== "BUTTON") return function () {};
  const teksAsli = el.textContent;
  el.disabled = true;
  el.textContent = teks || "Menyimpan...";
  return function () { el.disabled = false; el.textContent = teksAsli; };
}

/**
 * v204 -- pratinjau saat mengukur sisa roll.
 * Menampilkan setara meter kalau satuannya yds, dan MEMPERINGATKAN kalau
 * sisa melebihi panjang awal (backend menolaknya; lebih baik ketahuan
 * sebelum ditekan Simpan, bukan sesudah).
 */
/**
 * v206: label kondisi sisa. Aturannya sama persis dengan backend
 * (kondisiSisaRoll2_) -- kalau berbeda, layar dan sheet akan bercerita
 * lain tentang roll yang sama.
 */
function spKondisiSisa_(sisa, satuan, awalMeter) {
  if (sisa === null || sisa === undefined || sisa === "") return "\u2014";
  const m = (satuan === "yds") ? Number(sisa) * 0.9144 : Number(sisa);
  if (!(m > 0.001)) return "Habis";
  if (awalMeter > 0 && m >= awalMeter - 0.5) return "Utuh";
  return "Potongan";
}

function spKonversiSisaRoll_(el) {
  const td = el.closest("td");
  if (!td) return;
  const wadah = td.querySelector(".sp-konversi");
  if (!wadah) return;
  const mentah = String((td.querySelector(".sp-roll-sisa") || {}).value || "").trim();
  const nilai = spParseDesimal_(mentah);   // @P18-C
  const satuan = (td.querySelector(".sp-roll-satuansisa") || {}).value || "m";
  const awalM = Number(wadah.dataset.awalM) || 0;

  // v206: label kondisi diperbarui LEBIH DULU dan tanpa syarat. Sebelumnya
  // fungsi ini keluar lebih awal untuk nilai 0/kosong, jadi mengetik 0
  // meninggalkan label di nilai sebelumnya -- "Utuh" untuk roll yang habis.
  const tr0 = td.closest("tr");
  const lbl0 = tr0 ? tr0.querySelector(".sp-roll-kondisi-auto") : null;
  if (lbl0) lbl0.textContent = spKondisiSisa_(mentah === "" ? null : nilai, satuan, awalM);

  if (!(nilai > 0)) { wadah.textContent = ""; wadah.classList.remove("lebih"); return; }
  const nilaiM = satuan === "yds" ? nilai * 0.9144 : nilai;
  const lebih = awalM > 0 && nilaiM > awalM + 0.01;
  wadah.classList.toggle("lebih", lebih);
  wadah.textContent = lebih
    ? ("melebihi panjang awal " + (Math.round(awalM * 100) / 100) + " m")
    : (satuan === "yds" ? ("= " + (Math.round(nilaiM * 100) / 100) + " m") : "");

}

function spSimpanSisaRoll(btn) {
  // v343 (PF-3): daftar marker/roll yang terender milik PO mana?
  if (!spPoFormSah_(window.SP_MARKER_PO, "Form sisa roll")) return;
  const sisa = [], galatSisa = [];
  document.querySelectorAll(".sp-roll-sisa").forEach(function (inp) {
    if (String(inp.value || "").trim() === "") return;
    // @P18-C WJ-4: dulu yang tak terbaca DILEWATI diam-diam -- 'N roll tersimpan' tanpa menyebut yang hilang.
    const gS = spGalatDesimal_("Sisa roll " + inp.dataset.id, inp.value, SP_BATAS_DESIMAL.roll, "");
    if (gS) { galatSisa.push(gS); return; }
    const v = spParseDesimal_(inp.value);
    const selSat = document.querySelector('.sp-roll-satuansisa[data-id="' + inp.dataset.id + '"]');
    // v206: kondisi tidak dikirim lagi -- backend menurunkannya dari angka.
    sisa.push({ idRoll: inp.dataset.id, sisa: v, satuan: selSat ? selSat.value : "m" });
  });
  if (galatSisa.length) { alert(galatSisa.join("\n")); return; }
  if (!sisa.length) { alert("Belum ada sisa roll yang diisi."); return; }
  const pulih = spTombolSibuk_(btn, "Menyimpan " + sisa.length + " roll...");

  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "simpanSisaRoll",
      payload: { idPurchaseOrder: window.SP_PO_AKTIF, sisa: sisa } })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (!d || !d.success) throw new Error((d && d.error) || "Gagal menyimpan.");
    // Daftar dimuat ulang (beberapa detik). Tombol SENGAJA tetap mati sampai
    // render selesai -- kalau dipulihkan di sini, layar masih menampilkan
    // angka lama dengan tombol hidup, dan orang menekannya lagi.
    alert(sisa.length + " roll tersimpan.");
    spMuatGelaran();
  })
  .catch(spGalatAlert_("Simpan sisa roll", pulih));
}

function spBatalRoll(idRoll) {
  if (!confirm("Batalkan roll " + idRoll + "?\n\nBarisnya tidak dihapus, cuma ditandai batal.")) return;
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "batalkanRollKain",
      payload: { idRoll: idRoll } })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (!d || !d.success) throw new Error((d && d.error) || "Gagal membatalkan.");
    spMuatGelaran();
  })
  .catch(spGalatAlert_("Pembatalan roll"));
}

function spSimpanSisaKain(btn) {
  // v343 (PF-3): daftar marker/roll yang terender milik PO mana?
  if (!spPoFormSah_(window.SP_MARKER_PO, "Form sisa kain")) return;
  const sisa = [], galatUkur = [];
  document.querySelectorAll(".sp-kain-ukur").forEach(function (inp) {
    const gU = spGalatDesimal_("Ukur " + (inp.dataset.jenis || "kain") + (inp.dataset.warna ? " " + inp.dataset.warna : ""), inp.value, null, "m");   // @P18-C
    if (gU) { galatUkur.push(gU); return; }
    const v = spParseDesimal_(inp.value);
    if (String(inp.value || "").trim() !== "" && !isNaN(v)) {
      // Warna ikut dikirim: hasil ukur milik satu (kain, warna), bukan seluruh
      // jenis kain. Kosong = penerimaan lama yang belum punya warna.
      sisa.push({
        jenisKain: inp.dataset.jenis,
        warna: inp.dataset.warna || "",
        jumlah: v, satuan: "m"
      });
    }
  });
  if (galatUkur.length) { alert(galatUkur.join("\n")); return; }
  if (!sisa.length) { alert("Belum ada hasil ukur yang diisi."); return; }
  const pulih = spTombolSibuk_(btn, "Menyimpan " + sisa.length + " baris...");

  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "simpanSisaKain",
      payload: { idPurchaseOrder: window.SP_PO_AKTIF, sisa: sisa } })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (!d || !d.success) throw new Error((d && d.error) || "Gagal menyimpan.");
    alert(sisa.length + " hasil ukur tersimpan.");
    spMuatGelaran();   // tombol dipulihkan oleh render ulang
  })
  .catch(spGalatAlert_("Simpan sisa kain", pulih));
}

/** Escape HTML sederhana -- dipakai di seluruh render tab Marker & Gelaran. */
/**
 * v312 (AUDIT-PRODUKSI Sesi P7 PF-1): SATU titik invalidasi sesudah setiap penulisan.
 * Aturan lama "snapshot tidak boleh tampil sesudah tulis" dipegang per form, jadi bocor lintas tab:
 * orang finishing mengonfirmasi 60 pcs setoran lalu pindah ke tab QC dan masih membaca "tersedia 0",
 * bahkan pra-cek FE MEMBLOKIR angka yang sebenarnya sudah sah di server. Yang dikosongkan sengaja
 * hanya cache di memori -- pemuatnya menembak lagi saat tab dibuka.
 * @param {string} apa - "setoran" | "konfirmasi" | "cutting" | "distribusi" | "keluar" | "qc" | "gelaran" | "marker"
 */
function qcSegarkanBilaBasi_() {
  // v312 (P7 PF-1): dipanggil saat tab QC dibuka. Hanya menembak kalau cache-nya memang sudah dibuang
  // (null), jadi berpindah tab bolak-balik tidak menambah permintaan.
  //
  // v351 (PF-1b): `window.` DIBUANG dari keempat nama di bawah. `QC_RINCIAN_PO`, `QC_TERSEDIA` dan
  // `QC_DITAHAN` dideklarasikan `let` di tingkat atas (:10090, :10122, :10126), jadi mereka BUKAN
  // properti window -- dan tidak ada satu pun penulis yang menyetel bayangannya. Akibatnya
  // `window.QC_RINCIAN_PO` selalu `undefined` dan fungsi ini SELALU berhenti di baris pertamanya:
  // v312 tidak pernah menyegarkan apa pun sejak ditulis. RALAT atas AUDIT-PRODUKSI PF-1b, yang
  // menyatakan `QC_TERSEDIA`/`QC_DITAHAN` "diselamatkan kebetulan karena fungsi ini membaca
  // bayangan yang sama" -- tidak, ia tidak pernah sampai ke sana. Jangan menambahkan `window.`
  // kembali: yang benar nama polos, dan sebelum menulis `window.X` grep dulu deklarasi `X`.
  try {
    if (!QC_RINCIAN_PO) return;
    if (QC_TERSEDIA === null && typeof qcMuatTersedia_ === "function") qcMuatTersedia_();
    if (QC_DITAHAN === null && typeof qcMuatDitahan_ === "function") qcMuatDitahan_();
  } catch (e) { /* pemuat punya penanganan sendiri */ }
}

function spSesudahTulis_(apa) {
  if (typeof pdBasi_ === "function") pdBasi_();   // 16 Des 2026: antrean dan rincian order di tiga tab dianggap basi
  const a = String(apa || "");
  window.SP_PO = null;
  window.SP_RANTAI = null;
  window.SP_SETOR = null;
  window.SP_KELUAR = null;
  if (/setoran|konfirmasi|qc/.test(a)) {
    // v351 (PF-1b): nama POLOS, bukan `window.*` -- ketiganya `let` tingkat atas, jadi `window.X`
    // membuat variabel LAIN yang tidak dibaca siapa pun. Yang paling terasa `QC_RINGKASAN_DIMUAT`:
    // pembacanya (`if (tab === "ringkasan" && !QC_RINGKASAN_DIMUAT)`) memakai nama polos, jadi tab
    // Ringkasan QC menampilkan angka SEBELUM tulisan sampai halaman dimuat ulang.
    QC_TERSEDIA = null;
    QC_DITAHAN = null;
    QC_RINGKASAN_DIMUAT = false;
  }
  if (/cutting|gelaran|qc|marker/.test(a)) window.SP_CUT = null;
}

/* @P18-C WJ-4/WJ-11: kotak desimal (panjang/lebar/allowance marker, allowance & kain gelaran, roll, sisa roll,
   ukur kain) kini type=text inputmode=decimal dan dibaca SATU pembaca. Dulu type=number: di browser berbahasa
   Inggris koma DIBUANG ('1,207' -> 1207 m, '0,02' -> 2 m), dan Number('0,02') = NaN -> 0 diam-diam. Satu
   pemisah saja, koma = titik. Kosong = 0 (pemanggil yang membedakan kosong dari nol memeriksa teksnya sendiri);
   tak terbaca = NaN, dan pemanggil MENOLAK dengan nama kotaknya. Batas wajar sama dengan server (gs @406,
   BATAS_* di konstanta-bersama.js; diturunkan dari data hidup 22 Sep 2026). */
const SP_BATAS_DESIMAL = { panjangMarker: 15, allowance: 0.5, lebar: 400, roll: 1000 };
function spParseDesimal_(v) {
  const t = String(v === null || v === undefined ? "" : v).trim().replace(/\s/g, "");
  if (t === "") return 0;
  if (!/^\d+([.,]\d+)?$/.test(t)) return NaN;
  return Number(t.replace(",", "."));
}
/** Pesan galat untuk satu kotak desimal, atau "" kalau sah. Kosong dianggap sah (pemanggil yang mewajibkan). */
function spGalatDesimal_(label, teks, maks, satuan) {
  const t = String(teks === null || teks === undefined ? "" : teks).trim();
  if (t === "") return "";
  const n = spParseDesimal_(t);
  if (isNaN(n)) return label + " '" + t + "' tidak terbaca -- pakai titik atau koma sekali saja (1.207 atau 1,207).";
  if (maks != null && n > maks) return label + " " + n + " " + satuan + " di luar batas wajar (maks " + maks + " " + satuan + ") -- periksa komanya.";
  return "";
}
/* @P18-C WJ-8: tanggal bawaan kotak Tanggal = hari LOKAL. toISOString() memberi tanggal UTC: dibuka sebelum
   07.00 WIB, gelaran/progres/approval tercatat KEMARIN. Pola yang sama dengan cutting & setoran. */
function spHariIniLokal_() {
  const t = new Date();
  return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
}

function spEsc_(v) {
  // v312 (AUDIT-PRODUKSI Sesi P7 PF-4): apostrof IKUT. Nilai ini masuk ke atribut HTML yang isinya
  // string JavaScript (onclick="f('...')"); tanpa &#39; sebuah warna bernama "Navy 'Dark'" memutus
  // string itu -- tombolnya mati diam-diam -- dan nama yang disusun jahat menjalankan kode di sesi
  // siapa pun yang membuka tab itu. Enam pemakaian terakhir dipindah ke data-* di rilis yang sama,
  // jadi ini lapis kedua, bukan satu-satunya.
  // v345 (PF-9): SATU implementasi aturannya. Sejak v312 isi spEsc_ identik
  // dengan rjdEscapeHtml_ (simpro-global.js) -- keduanya escape & < > " ' --
  // jadi dua salinan hanya menunggu salah satunya diperbaiki sendirian.
  // Namanya dipertahankan (183 pemakaian) beserta nisan v312 di atas.
  return rjdEscapeHtml_(v);
}

/* ============================================================
   POLA & SAMPEL (bagian: pola)
   ============================================================ */

function spMuatTahap(jenis) {
  const t = jenis || window.SP_TAHAP_AKTIF || "pola";
  window.SP_TAHAP_AKTIF = t;
  const wadah = document.getElementById(t === "sampel" ? "sp-sampel-daftar" : "sp-pola-daftar");
  if (!wadah) return;
  if (!window.SP_PO_AKTIF) {
    wadah.innerHTML = '<p class="sp-info">Pilih Purchase Order dulu.</p>';
    return;
  }
  wadah.innerHTML = spMuatHtml_("Memuat...");
  const urutMuat = spMuatMulai_("spMuatTahap");   // v343 (PF-3)
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "getProgresTahapPO",
      idPurchaseOrder: window.SP_PO_AKTIF })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (spMuatBasi_("spMuatTahap", urutMuat)) return;   // v343 (PF-3): jawaban basi
    if (!d || !d.success) throw new Error((d && d.error) || "Gagal memuat.");
    window.SP_TAHAP = d.artikel || [];
    window.SP_TAHAP_SUBTIPE = d.subTipe || {};
    window.SP_TAHAP_STATUS = d.statusPilihan || {};
    window.SP_TAHAP_LANGKAH = d.langkahPilihan || {};
    spRenderTahap_(t);
  })
  .catch(function (e) {
    if (spMuatBasi_("spMuatTahap", urutMuat)) return;   // v343 (PF-3): jawaban basi
    wadah.innerHTML = '<p class="sp-info">' + spEsc_(spPesanGalat_(e, "Muat progres tahap")) + '</p>';
  });
}

function spRenderTahap_(tahap) {
  const daftar = window.SP_TAHAP || [];
  const wadah = document.getElementById(tahap === "sampel" ? "sp-sampel-daftar" : "sp-pola-daftar");
  if (!wadah) return;
  if (!daftar.length) {
    wadah.innerHTML = '<p class="sp-info">PO ini belum punya artikel di Rincian Sales Order.</p>';
    return;
  }
  wadah.innerHTML = daftar.map(function (a, i) {
    return '<div class="sp-set-blok">' +
      '<div class="sp-set-judul">' + spEsc_(a.artikel) +
        (a.style ? ' &#183; ' + spEsc_(a.style) : '') + '</div>' +
      spKartuTahap_(a, tahap, i) +
    '</div>';
  }).join("");
}

/**
 * Satu kartu tahap: keadaan sekarang, rekap jam per langkah, lalu form untuk
 * mencatat langkah berikutnya.
 */
function spKartuTahap_(a, tahap, i) {
  const r = a[tahap] || {};
  const dariOrderLain = tahap === "pola" ? a.polaDariOrderLain : a.sampelDariOrderLain;
  const label = tahap === "pola" ? "Pola" : "Sampel";
  const statusPilihan = (window.SP_TAHAP_STATUS || {})[tahap] || [];
  const subPilihan = (window.SP_TAHAP_SUBTIPE || {})[tahap] || [];
  const langkahPilihan = (window.SP_TAHAP_LANGKAH || {})[tahap] || [];

  let ringkas;
  if (!r.ada) {
    ringkas = '<span class="sp-tahap-kosong">belum ada catatan</span>';
  } else {
    ringkas =
      '<span class="sp-tahap-status' + (r.selesai ? ' selesai' : '') + '">' +
        spEsc_(r.status) + '</span>' +
      (r.umurHari !== null
        ? '<span class="sp-tahap-umur">' + r.umurHari + ' hari</span>' : '') +
      (r.totalJam
        ? '<span class="sp-tahap-jam">' + r.totalJam + ' jam kerja</span>' : '') +
      (r.jumlahRevisi
        ? '<span class="sp-tahap-revisi">revisi ' + r.jumlahRevisi + '&#215;</span>' : '') +
      (dariOrderLain
        ? '<div class="sp-tahap-lain">Sudah dikerjakan di order <b>' +
          spEsc_(r.idPurchaseOrderAwal) + '</b> &#8212; tidak perlu diulang.</div>'
        : '');
  }

  // Rekap jam PER LANGKAH -- ini yang jadi bahan HPP nanti. Ditampilkan
  // sekarang juga supaya tim pola melihat gunanya mengisi durasi, bukan
  // sekadar diminta.
  const rekapLangkah = (r.perLangkah && Object.keys(r.perLangkah).length)
    ? '<div class="sp-langkah-rekap">' +
        langkahPilihan.concat(
          Object.keys(r.perLangkah).filter(function (x) {
            return langkahPilihan.indexOf(x) === -1;
          })
        ).map(function (lg) {
          const e = r.perLangkah[lg];
          return '<div class="sp-langkah-item' + (e ? '' : ' belum') + '">' +
            '<span>' + spEsc_(lg) + '</span>' +
            '<b>' + (e ? (e.jam + ' jam' + (e.kali > 1 ? ' (' + e.kali + '&#215;)' : '')) : '&#8212;') + '</b>' +
          '</div>';
        }).join("") +
      '</div>'
    : '';

  return '<div class="sp-tahap-baris">' +
    '<div class="sp-tahap-kepala"><b>' + label + '</b>' + ringkas + '</div>' +
    rekapLangkah +
    '<div class="sp-grid3">' +
      '<label>Langkah<select class="sp-th-langkah" data-i="' + i + '" data-tahap="' + tahap + '">' +
        '<option value="">(tanpa langkah &#8212; catatan status saja)</option>' +
        langkahPilihan.map(function (x) {
          return '<option value="' + spEsc_(x) + '">' + spEsc_(x) + '</option>';
        }).join("") +
      '</select></label>' +
      '<label>Durasi (jam)<input class="sp-th-durasi" data-i="' + i + '" data-tahap="' + tahap +
        '" max="24" min="0" placeholder="mis. 3.5" step="0.25" type="number"/></label>' +
      '<label>Tanggal<input class="sp-th-tgl" data-i="' + i + '" data-tahap="' + tahap +
        '" type="date" value="' + spHariIniLokal_() + '"/></label>' +
    '</div>' +
    '<div class="sp-grid3">' +
      '<label>Jenis<select class="sp-th-sub" data-i="' + i + '" data-tahap="' + tahap + '">' +
        '<option value="">-- pilih jenis --</option>' +
        subPilihan.map(function (x) {
          return '<option value="' + spEsc_(x) + '">' + spEsc_(x) + '</option>';
        }).join("") +
      '</select></label>' +
      '<label>Status<select class="sp-th-status" data-i="' + i + '" data-tahap="' + tahap + '">' +
        '<option value="">-- pilih status --</option>' +
        statusPilihan.map(function (x) {
          return '<option value="' + spEsc_(x) + '">' + spEsc_(x) + '</option>';
        }).join("") +
      '</select></label>' +
      '<label>Catatan<input class="sp-th-catatan" data-i="' + i + '" data-tahap="' + tahap +
        '" placeholder="opsional" type="text"/></label>' +
    '</div>' +
    '<button class="sp-btn-kecil" onclick="spCatatTahap(' + i + ',\'' + tahap + '\')" ' +
      'type="button">Catat ' + label + '</button>' +
    (r.ada && r.riwayat && r.riwayat.length > 1 ? spRiwayatTahap_(r.riwayat) : '') +
  '</div>';
}

/** Riwayat ditampilkan hanya kalau lebih dari satu langkah -- kalau cuma satu,
 *  ringkasan di atas sudah memuat semuanya. */
function spRiwayatTahap_(riwayat) {
  return '<details class="sp-tahap-riwayat"><summary>Riwayat (' + riwayat.length + ')</summary>' +
    riwayat.map(function (x) {
      // Tombol Batalkan per jejak. Tanpa ini, salah catat langkah atau durasi
      // cuma bisa dibetulkan lewat spreadsheet -- dan durasi yang salah akan
      // ikut ke hitungan HPP nanti.
      return '<div class="sp-tahap-jejak">' +
        '<span>' + spEsc_(x.tanggal || "-") + '</span>' +
        '<b>' + spEsc_(x.status) + '</b>' +
        (x.langkah ? '<span>' + spEsc_(x.langkah) + '</span>' : '') +
        (x.durasiJam ? '<span>' + x.durasiJam + ' jam</span>' : '') +
        (x.dikerjakanOleh ? '<span>' + spEsc_(x.dikerjakanOleh) + '</span>' : '') +
        (x.catatan ? '<i>' + spEsc_(x.catatan) + '</i>' : '') +
        (x.idProgres
          ? '<button class="sp-btn-kecil sp-btn-bahaya" onclick="spBatalTahap(\'' +
            rjdAttrJs_(x.idProgres) + '\')" type="button">Batalkan</button>' : '') +
      '</div>';
    }).join("") +
  '</details>';
}

function spBatalTahap(idProgres) {
  if (!confirm("Batalkan catatan " + idProgres + "?\n\n" +
      "Barisnya TIDAK dihapus, cuma ditandai batal. Status dan rekap jam " +
      "ikut menyesuaikan.")) return;
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "batalkanProgresTahap",
      payload: { idProgres: idProgres } })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (!d || !d.success) throw new Error((d && d.error) || "Gagal membatalkan.");
    spMuatTahap(window.SP_TAHAP_AKTIF);
  })
  .catch(spGalatAlert_("Pembatalan progres tahap"));
}

function spCatatTahap(i, tahap) {
  const a = (window.SP_TAHAP || [])[i];
  if (!a) return;
  const ambil = function (kelas) {
    const el = document.querySelector("." + kelas + '[data-i="' + i + '"][data-tahap="' + tahap + '"]');
    return el ? el.value : "";
  };
  const status = ambil("sp-th-status");
  if (!status) { alert("Pilih status dulu."); return; }

  const btn = event && event.target ? event.target : null;
  if (btn) { btn.disabled = true; btn.textContent = "Menyimpan..."; }

  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({
      idToken: SP_ID_TOKEN, action: "catatProgresTahap",
      payload: {
        idArtikel: a.idArtikel, idKlien: a.idKlien,
        brand: a.brand, artikel: a.artikel, style: a.style,
        idPurchaseOrder: window.SP_PO_AKTIF,
        tahap: tahap === "sampel" ? "Sampel" : "Pola",
        subTipe: ambil("sp-th-sub"),
        langkah: ambil("sp-th-langkah"),
        durasiJam: ambil("sp-th-durasi"),
        status: status,
        tanggal: ambil("sp-th-tgl"),
        catatan: ambil("sp-th-catatan")
      }
    })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (!d || !d.success) throw new Error((d && d.error) || "Gagal menyimpan.");
    spMuatTahap(tahap);
  })
  .catch(spGalatAlert_("Catat progres tahap"))
  .then(function () {
    if (btn) { btn.disabled = false; btn.textContent = "Catat " + (tahap === "pola" ? "Pola" : "Sampel"); }
  });
}

/* ============================================================
   TAB QC (v103) -- diport dari simpro-qc.js, halaman qc.html pensiun
   ============================================================
   Pemindahan LENGKAP (form inspeksi + ringkasan) atas keputusan Femri:
   satu form satu rumah -- dua rumah berarti dua versi yang cepat atau
   lambat bercerai. Backend TIDAK berubah: rute getMasterQC /
   submitInspeksiQC / getRiwayatInspeksiPO / getDaftarPO dipakai apa
   adanya; blok ini cuma pemanggil keduanya pindah alamat.

   Yang SENGAJA tidak ikut diport: login/sesi/nav qc.html (qcShow,
   qcBacaSesi_, qcHandleGoogleLogin, qcLogout, qcMulai, qcRefresh,
   qcSetupTombolGoogle, window.onload) -- halaman produksi sudah punya
   semuanya, dan window.onload kedua justru akan MENIMPA milik produksi.
   QC_API_URL/QC_ID_TOKEN diganti SP_API_URL/SP_ID_TOKEN (sesi produksi).

   Panel QC dulu self-contained: punya picker PO sendiri (qcCariPO/qcPilihPO),
   TIDAK dikopel ke SP_PO_AKTIF. ITU SUDAH TIDAK BENAR dan komentarnya sempat
   bertahan setelah perilakunya berubah. Sekarang panel QC DIKOPEL ke PO aktif:
   qcSinkronPOAktif_ menyembunyikan picker-nya tanpa syarat lalu memanggil
   qcMuatRincianPO_(window.SP_PO_AKTIF). Kode picker-nya dihapus v348 (PF-8);
   nisannya ada di dekat qcMuatRincianPO_, beserta ketergantungan template yang
   ikut tertinggal.
   ============================================================ */
let QC_MASTER = null;
let QC_PO_TERPILIH = null;
// Default "Finishing" (v118): tab ini hidup di fase Finishing dan 90%
// pemakaiannya QC Finishing (sumber stok siap kirim). Potong/Jahit tetap
// sekali klik. Tombol tahap di markup di-highlight saat panel dimuat.
let QC_TAHAP_DIPILIH = "Finishing";
let QC_RINGKASAN_DIMUAT = false;
let QC_RINCIAN_PO = null;
let QC_WARNA_DIPILIH = null;

/** Pemuat malas tab QC: master + daftar PO dimuat SEKALI per sesi. */
function spMuatQC_() {
  if (window.QC_SUDAH_DIMUAT) return;
  window.QC_SUDAH_DIMUAT = true;
  qcMuatMaster_();
  // sorot tombol tahap default (Finishing) -- markup lahir tanpa active
  try { qcPilihTahap(QC_TAHAP_DIPILIH); } catch (e) { /* elemen belum ada */ }
}

/**
 * SHIM qcShow (perbaikan v104). Di qc.html, qcShow menukar tiga layar
 * (login/loading/isi); qcMuatMaster_ hasil port masih memanggilnya di
 * tiga tempat (sukses + dua jalur galat). Tanpa shim ini panggilan itu
 * ReferenceError dan rantai render MATI DIAM-DIAM tepat setelah data
 * tiba -- tab QC tampil kosong. Di halaman produksi visibilitas panel
 * sudah diurus spSwitchTab dan layar login tidak ada, jadi shim kosong
 * adalah terjemahan yang benar. Dibiarkan sebagai shim (bukan mengedit
 * badan fungsi hasil port satu-satu) supaya port tetap setipis mungkin
 * dan penyimpangan dari sumber terpusat di satu tempat ini.
 */
function qcShow() { /* sengaja kosong -- lihat komentar */ }

/* ============================================================
   TERSEDIA UNTUK QC FINISHING (v121)
   ============================================================
   Cermin aturan setoran v119: QC Finishing hanya atas setoran jadi-baju
   yang SUDAH dikonfirmasi finishing. Angka tersedia ditampilkan di bawah
   Qty Diperiksa SEBELUM operator mengetik; pengaman kerasnya di server
   (submitInspeksiQC) -- pra-cek di sini cuma sopan santun. */
let QC_TERSEDIA = null;   // baris getTersediaQC utk PO aktif
// v182: keranjang ditahan PO aktif + mode sesi form.
// "baru" = inspeksi biasa; "penyelesaian" = menutup keranjang (baris
// pembukuan: diperiksa 0, ditahan negatif). Mode diganti lewat spanduk.
let QC_DITAHAN = null;
let QC_MODE_SESI = "baru";

function qcKunciWarnaFE_(brand, artikel, style, warna) {
  return [brand, artikel, style, warna].map(function (x) {
    return String(x || "").trim().toLowerCase().replace(/\s+/g, " ");
  }).join("|");
}

function qcMuatTersedia_() {
  QC_TERSEDIA = null;
  const po = (QC_PO_TERPILIH && QC_PO_TERPILIH.idPurchaseOrder) || window.SP_PO_AKTIF || "";
  if (!po) { qcTampilTersedia_(); return; }
  const urutMuat = spMuatMulai_("qcMuatTersedia_");   // v343 (PF-3)
  fetch(SP_API_URL, { method: "POST", body: JSON.stringify({
    idToken: SP_ID_TOKEN, action: "getTersediaQC", idPurchaseOrder: po }) })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (spMuatBasi_("qcMuatTersedia_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    if (!d.error) QC_TERSEDIA = d.baris || [];
    qcRenderSetoran_();   // v297
    qcPilihSetoranLine_();
    qcTampilTersedia_();
    qcIsiOtomatis_();   // v296
  })
  .catch(function (e) { if (spMuatBasi_("qcMuatTersedia_", urutMuat)) return; qcTampilTersedia_(); });   // v343 (PF-3)
}

/* ============================================================
 * v296 (7 Sep 2026) -- FORM QC FINISHING BERANGKAT DARI SETORAN
 * ============================================================
 * Sesi pertama opsi 1 (QC dari setoran), tanpa mengubah alur simpan:
 *   1. tersedia PER LINE (getTersediaQC.perLine, gs >= @328) ditampilkan di bawah
 *      Qty Diperiksa; memilih line memperbarui angkanya. Diukur: 10 dari 36 warna
 *      disetor >1 line, jadi angka per warna saja tidak bisa menegur line yang salah.
 *   2. Qty Diperiksa dan rincian per size DIISI OTOMATIS dari sisa setoran (perSize:
 *      setor - lolos). Qty Lolos SENGAJA dibiarkan kosong: kalau ikut diisi sama
 *      dengan diperiksa, form mendorong "100 diperiksa 100 lolos" -- persis bias
 *      yang v180 lawan. Checker menyatakan sendiri berapa yang lolos.
 *      Nilai otomatis ditandai data-auto; begitu diketik tangan, tidak ditimpa lagi.
 *   3. isian cacat (diperbaiki, ditahan, jenis cacat, keputusan, kotak cacat) TERLIPAT
 *      selama tidak ada yang tidak lolos -- 58 dari 58 sesi QC 3 bulan terakhir
 *      bersih; membuka otomatis begitu lolos < diperiksa atau ada yang diketik.
 */
function qcNamaLine_(idLine) {
  const l = ((QC_MASTER && QC_MASTER.daftarLine) || []).filter(function (x) { return x.idLine === idLine; })[0];
  return l ? l.namaLine : idLine;
}
/* ============================================================
 * v297 (7 Sep 2026) -- QC FINISHING PER SETORAN (butuh gs >= @329)
 * ============================================================
 * Sesi kedua opsi 1. Sesudah warna dipilih, form menawarkan SETORAN mana yang sedang
 * diperiksa (getTersediaQC.perSetoran: setoran jadi-baju terkonfirmasi warna itu yang
 * masih punya sisa). Memilih setoran = line ikut penyetornya, Qty Diperiksa & size
 * diisi dari SISA SETORAN ITU (bukan sisa warna), dan idSetoran ikut payload -- server
 * menegakkan tersedia per setoran, line = penyetor, lolos per size <= isi setoran.
 * Setoran tertua yang masih bersisa dipilih otomatis (FIFO); "(tanpa setoran)" = alur
 * v296 per warna, untuk setoran lama yang sebagian sudah di-QC tanpa ID.
 */
let QC_SETORAN_DIPILIH = "";   // idSetoran yang dipilih di form ("" = tanpa setoran)
/* v303 (8 Sep 2026, AUDIT-QC QC-1 / Q-1) -- KUNCI IDEMPOTEN per pengisian form (gs >= @336).
 * Dibuat saat form mulai diisi, dikirim di payload, dan BARU diganti sesudah server menjawab
 * sukses. Jaringan putus sesudah server menulis -> checker menekan Simpan lagi -> server mengenali
 * kuncinya dan menjawab sesi yang sudah ada (duplikat:true), bukan menulis baris kedua. */
let QC_ID_PERMINTAAN = "";
function qcIdPermintaan_() {
  if (!QC_ID_PERMINTAAN) {
    QC_ID_PERMINTAAN = (window.crypto && typeof crypto.randomUUID === "function")
      ? crypto.randomUUID()
      : "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  return QC_ID_PERMINTAAN;
}
function qcSetoranTerpilih_() {
  const t = qcCariTersedia_();
  if (!t || !QC_SETORAN_DIPILIH || !t.perSetoran) return null;
  return t.perSetoran.filter(function (x) { return x.idSetoran === QC_SETORAN_DIPILIH; })[0] || null;
}
function qcTanggalPendek_(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso || "";
  const B = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  return Number(iso.slice(8, 10)) + " " + B[Number(iso.slice(5, 7)) - 1];
}
function qcRenderSetoran_() {
  const selWarna = document.getElementById("qc-warna");
  const fieldWarna = selWarna ? selWarna.closest(".qc-field") : null;
  if (!fieldWarna) return;
  let field = document.getElementById("qc-setoran-field");
  if (!field) {
    field = document.createElement("div");
    field.id = "qc-setoran-field"; field.className = "qc-field qc-setoran-field hidden";
    field.innerHTML = '<label for="qc-setoran">Setoran yang diperiksa</label>' +
      '<select id="qc-setoran" onchange="qcPilihSetoran_()"></select>' +
      '<div class="qc-hint" id="qc-setoran-hint"></div>';
    fieldWarna.insertAdjacentElement("afterend", field);
  }
  const sel = document.getElementById("qc-setoran"), hint = document.getElementById("qc-setoran-hint");
  const tahap = window.QC_TAHAP_DIPILIH || QC_TAHAP_DIPILIH;
  const t = (tahap === "Finishing" && QC_MODE_SESI === "baru" && QC_WARNA_DIPILIH && QC_TERSEDIA) ? qcCariTersedia_() : null;
  // Diukur live 7 Sep 2026 (lihatTersediaQC 260804/Inara): semua QC lama tanpa ID Setoran, jadi tiap
  // setoran lama TAMPAK utuh (sisa 128) padahal warnanya tersisa 1. Warna yang habis tidak menawarkan
  // setoran sama sekali; yang masih bersisa dibatasi sisa warna (qcTersediaTerpilih_).
  const daftar = (t && t.perSetoran && t.tersedia > 0) ? t.perSetoran.filter(function (x) { return x.tersedia > 0; }) : [];
  if (!daftar.length) {
    field.classList.add("hidden");
    if (QC_SETORAN_DIPILIH) { QC_SETORAN_DIPILIH = ""; }
    sel.innerHTML = "";
    return;
  }
  field.classList.remove("hidden");
  // pilihan lama dipertahankan kalau masih ada; kalau tidak, setoran tertua yang bersisa (FIFO)
  const masihAda = daftar.some(function (x) { return x.idSetoran === QC_SETORAN_DIPILIH; });
  if (!masihAda && sel.dataset.tanpa !== "1") QC_SETORAN_DIPILIH = daftar[0].idSetoran;
  else if (!masihAda) QC_SETORAN_DIPILIH = "";
  sel.innerHTML = daftar.map(function (x) {
    return '<option value="' + rjdEscapeHtml_(x.idSetoran) + '">' + rjdEscapeHtml_(x.idSetoran) + ' &#183; ' +
      rjdEscapeHtml_(qcNamaLine_(x.idLine) || "(tanpa line)") + (x.tanggal ? ' &#183; ' + rjdEscapeHtml_(qcTanggalPendek_(x.tanggal)) : '') +
      ' &#183; sisa ' + x.tersedia + (x.tersedia !== x.setor ? ' dari ' + x.setor : '') + ' pcs</option>';
  }).join("") + '<option value="">(tanpa setoran tertentu -- hitung per warna)</option>';
  sel.value = QC_SETORAN_DIPILIH;
  const lain = (t.diperiksaTanpaSetoran > 0) ? ' &#183; ' + t.diperiksaTanpaSetoran + ' pcs sudah diperiksa tanpa setoran (sesi lama) &#8212; sisa warna ' + t.tersedia + ' pcs yang jadi batas' : '';
  hint.innerHTML = daftar.length + ' setoran belum selesai diperiksa' + lain + '.';
}
function qcPilihSetoran_() {
  const sel = document.getElementById("qc-setoran");
  QC_SETORAN_DIPILIH = sel ? sel.value : "";
  if (sel) sel.dataset.tanpa = QC_SETORAN_DIPILIH ? "" : "1";
  const st = qcSetoranTerpilih_();
  const selLine = document.getElementById("qc-line");
  if (st && selLine && st.idLine && selLine.querySelector('option[value="' + st.idLine.replace(/"/g, '&quot;') + '"]')) selLine.value = st.idLine;
  // nilai otomatis lama dilepas supaya diisi ulang dari setoran ini
  const periksa = document.getElementById("qc-periksa");
  if (periksa && periksa.dataset.auto === "1") periksa.value = "";
  document.querySelectorAll(".qc-size-qty").forEach(function (inp) { if (inp.dataset.auto === "1") inp.value = ""; });
  qcTampilTersedia_();
  qcIsiOtomatis_();
}
function qcGantiLine_() {
  // line diganti tangan ke line yang bukan penyetor -> setoran dilepas (alur per warna)
  const st = qcSetoranTerpilih_();
  const line = (document.getElementById("qc-line") || {}).value || "";
  if (st && st.idLine && line !== st.idLine) {
    QC_SETORAN_DIPILIH = "";
    const sel = document.getElementById("qc-setoran");
    if (sel) { sel.value = ""; sel.dataset.tanpa = "1"; }
  }
  qcTampilTersedia_();
  qcIsiOtomatis_();
}
function qcTersediaTerpilih_() {
  const t = qcCariTersedia_();
  if (!t) return null;
  const st = qcSetoranTerpilih_();
  if (st) {   // v297; sisa setoran dibatasi sisa WARNA (QC lama tanpa ID sudah memakai sebagian setoran)
    const dibatasi = st.tersedia > t.tersedia;
    return { n: Math.min(st.tersedia, t.tersedia), line: st.idLine, perSize: dibatasi ? null : (st.perSize || null), setoran: st, dibatasi: dibatasi };
  }
  const line = (document.getElementById("qc-line") || {}).value || "";
  // size per warna hanya dipakai kalau tersedia line = tersedia warna (satu-satunya line yang masih
  // punya sisa); kalau line lain juga menyetor, rincian per size line ini tidak diketahui -> kosong.
  if (line && t.perLine && t.perLine[line]) return { n: t.perLine[line].tersedia, line: line, perSize: (t.perLine[line].tersedia === t.tersedia) ? (t.perSize || null) : null };
  if (line && t.perLine) return { n: 0, line: line, perSize: null };   // line ini tidak pernah menyetor warna ini
  return { n: t.tersedia, line: "", perSize: t.perSize || null };
}
function qcIsiOtomatis_() {
  if ((window.QC_TAHAP_DIPILIH || QC_TAHAP_DIPILIH) !== "Finishing" || QC_MODE_SESI !== "baru") return;
  if (!QC_WARNA_DIPILIH || !QC_TERSEDIA) return;
  const s = qcTersediaTerpilih_();
  const periksa = document.getElementById("qc-periksa"), lolos = document.getElementById("qc-lolos");
  if (!periksa || !lolos) return;
  const bolehIsi = function (el) { return el.value === "" || el.dataset.auto === "1"; };
  if (!s || !(s.n > 0)) {
    if (bolehIsi(periksa)) { periksa.value = ""; periksa.dataset.auto = ""; }
    lolos.placeholder = "";
    document.querySelectorAll(".qc-size-qty").forEach(function (inp) { if (bolehIsi(inp)) { inp.value = ""; inp.dataset.auto = ""; } });
    qcRecalc();
    return;
  }
  if (bolehIsi(periksa)) { periksa.value = s.n; periksa.dataset.auto = "1"; }
  lolos.placeholder = "berapa yang lolos dari " + periksa.value;
  // rincian size hanya dari sisa per size WARNA -- kalau tersedia line lebih kecil dari
  // warna (line lain juga menyetor), size tidak ditebak: dikosongkan, checker mengisi.
  const perSize = s.perSize;
  document.querySelectorAll(".qc-size-qty").forEach(function (inp) {
    if (!bolehIsi(inp)) return;
    const z = perSize ? perSize[inp.dataset.size] : null;
    inp.value = (z && z.sisa > 0) ? z.sisa : "";
    inp.dataset.auto = "1";
  });
  qcRecalc();
}
let QC_CACAT_TERBUKA = false;
let QC_CACAT_TUTUP_MANUAL = false;   // ditutup tangan saat masih ada cacat -> jangan dibuka lagi otomatis sampai bersih
function qcElemenCacat_() {
  const el = [];
  ["qc-perbaiki", "qc-ditahan", "qc-detail-rows", "qc-keputusan-override"].forEach(function (id) {
    const e = document.getElementById(id); const f = e ? e.closest(".qc-field") : null; if (f) el.push(f);
  });
  const kotak = document.querySelector(".qc-cacat-box"); if (kotak) el.push(kotak);
  const rinci = document.getElementById("qc-cacat-rinci"); if (rinci) el.push(rinci);
  return el;
}
function qcLipatCacat_(buka) {
  QC_CACAT_TERBUKA = !!buka;
  qcElemenCacat_().forEach(function (e) { e.classList.toggle("qc-terlipat", !buka); });
  let t = document.getElementById("qc-cacat-toggle");
  if (!t) {
    const acuan = document.getElementById("qc-perbaiki"); const field = acuan ? acuan.closest(".qc-field") : null;
    if (!field) return;
    t = document.createElement("button"); t.id = "qc-cacat-toggle"; t.type = "button"; t.className = "qc-cacat-toggle";
    t.onclick = function () { QC_CACAT_TUTUP_MANUAL = QC_CACAT_TERBUKA; qcLipatCacat_(!QC_CACAT_TERBUKA); };
    field.insertAdjacentElement("beforebegin", t);
  }
  t.innerHTML = buka ? "Sembunyikan rincian cacat &#9652;" : "Ada yang cacat, diperbaiki, atau ditahan? Rincikan &#9662;";
  t.classList.toggle("terbuka", !!buka);
}

function qcMuatDitahan_() {
  QC_DITAHAN = null;
  const po = (QC_PO_TERPILIH && QC_PO_TERPILIH.idPurchaseOrder) || window.SP_PO_AKTIF || "";
  if (!po) { qcTampilDitahan_(); return; }
  const urutMuat = spMuatMulai_("qcMuatDitahan_");   // v343 (PF-3)
  fetch(SP_API_URL, { method: "POST", body: JSON.stringify({
    idToken: SP_ID_TOKEN, action: "getDitahanQC", idPurchaseOrder: po }) })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (spMuatBasi_("qcMuatDitahan_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    if (!d.error) QC_DITAHAN = d.baris || [];
    qcTampilDitahan_();
  })
  .catch(function (e) { if (spMuatBasi_("qcMuatDitahan_", urutMuat)) return; qcTampilDitahan_(); });   // v343 (PF-3)
}

/** Keranjang terbuka untuk tahap + warna yang sedang dipilih. */
function qcCariDitahan_() {
  if (!QC_DITAHAN || !QC_WARNA_DIPILIH) return null;
  const tahap = window.QC_TAHAP_DIPILIH || QC_TAHAP_DIPILIH || "";
  const w = QC_WARNA_DIPILIH;
  const kunci = tahap + "|" + qcKunciWarnaFE_(w.brand, w.artikel, w.style, w.warna);
  return QC_DITAHAN.filter(function (b) {
    return (b.tahap + "|" + qcKunciWarnaFE_(b.brand, b.artikel, b.style, b.warna)) === kunci;
  })[0] || null;
}

/**
 * Spanduk keranjang: tampil hanya kalau tahap+warna terpilih PUNYA barang
 * ditahan yang belum diselesaikan. Elemen dibuat sekali, pola sama dengan
 * qcTampilTersedia_ -- template tidak perlu markup baru untuk spanduknya.
 */
function qcTampilDitahan_() {
  const acuan = document.getElementById("qc-warna");
  if (!acuan) return;
  const field = acuan.closest(".qc-field");
  if (!field) return;
  let b = document.getElementById("qc-ditahan-banner");
  if (!b) {
    b = document.createElement("div");
    b.id = "qc-ditahan-banner";
    b.className = "qc-ditahan-banner hidden";
    field.insertAdjacentElement("afterend", b);
  }
  const k = qcCariDitahan_();
  if (!k || !(k.terbuka > 0) || QC_MODE_SESI === "penyelesaian") {
    b.classList.add("hidden");
    // NISAN v296 (7 Sep 2026): di sini dulu `if (QC_MODE_SESI !== "penyelesaian") qcSetModeSesi_("baru");`.
    // QC_MODE_SESI hanya punya dua nilai, jadi cabang itu selalu berjalan saat mode sudah "baru",
    // dan qcSetModeSesi_ menutup dengan memanggil qcTampilDitahan_ lagi -> rekursi tanpa henti
    // ("Maximum call stack size exceeded") setiap ganti tahap/warna tanpa keranjang. Tidak pernah
    // terlihat karena terjadi di setTimeout dan efek sampingnya idempoten; ditangkap harness jalan71.
    return;
  }
  b.classList.remove("hidden");
  b.innerHTML = '<b>' + k.terbuka + ' pcs masih di keranjang perbaikan</b> untuk warna ini' +
    (k.idLine ? ' (terakhir di line ' + rjdEscapeHtml_(k.idLine) + ')' : '') +
    '. Sebelum diselesaikan, barang itu tidak masuk stok siap kirim.' +
    '<button onclick="qcSetModeSesi_(\'penyelesaian\')" type="button">Selesaikan sekarang</button>';
}

function qcCariTersedia_() {
  if (!QC_TERSEDIA || !QC_WARNA_DIPILIH) return null;
  const w = QC_WARNA_DIPILIH;
  const kunci = qcKunciWarnaFE_(w.brand, w.artikel, w.style, w.warna);
  return QC_TERSEDIA.filter(function (b) {
    return qcKunciWarnaFE_(b.brand, b.artikel, b.style, b.warna) === kunci;
  })[0] || { tersedia: 0, menunggu: 0, terkonfirmasi: 0, sudahDiperiksa: 0 };
}

function qcTampilTersedia_() {
  // hint hidup di bawah field Qty Diperiksa, dibuat sekali
  //
  // v180 -- BUG DIPERBAIKI: id yang dicari "qc-diperiksa", padahal input di
  // template ber-id "qc-periksa". getElementById mengembalikan null, fungsi
  // langsung return, dan hint jumlah tersedia (fitur v121) TIDAK PERNAH SEKALI
  // PUN TAMPIL sejak dipasang. Tidak ada error di console -- kegagalan senyap,
  // jenis yang cuma ketahuan kalau ada yang menelusuri id satu per satu.
  const inp = document.getElementById("qc-periksa");
  if (!inp) return;
  const field = inp.closest(".qc-field");
  if (!field) return;
  let hint = document.getElementById("qc-tersedia-hint");
  if (!hint) {
    hint = document.createElement("div");
    hint.id = "qc-tersedia-hint";
    hint.style.cssText = "font-size:12px;margin-top:6px;color:var(--ink-soft)";
    field.appendChild(hint);
  }
  const tahap = window.QC_TAHAP_DIPILIH || QC_TAHAP_DIPILIH;
  if (tahap !== "Finishing" || !QC_WARNA_DIPILIH) { hint.innerHTML = ""; return; }
  const t = qcCariTersedia_();
  if (!t) { hint.innerHTML = ""; return; }
  let teks = 'Tersedia untuk QC: <b>' + t.tersedia + ' pcs</b>' +
    ' <span style="color:var(--ink-soft)">(terkonfirmasi ' + t.terkonfirmasi +
    ' &#8722; diperiksa ' + t.sudahDiperiksa + ')</span>';
  const st = qcSetoranTerpilih_();   // v297
  if (st) {
    teks += '<br/><span class="qc-tersedia-line qc-tersedia-setoran">Setoran <b>' + rjdEscapeHtml_(st.idSetoran) + '</b> (' +
      rjdEscapeHtml_(qcNamaLine_(st.idLine) || "tanpa line") + (st.tanggal ? ', ' + rjdEscapeHtml_(qcTanggalPendek_(st.tanggal)) : '') +
      '): sisa <b>' + st.tersedia + ' pcs</b> dari ' + st.setor + (st.sudahDiperiksa ? ' (sudah diperiksa ' + st.sudahDiperiksa + ')' : '') +
      (st.tersedia > t.tersedia ? ' &#8212; <span style="color:#8F5A16">dibatasi sisa warna <b>' + t.tersedia + ' pcs</b>: ' + t.diperiksaTanpaSetoran + ' pcs diperiksa di sesi lama tanpa ID setoran</span>' : '') + '</span>';
  }
  // v296: per line (gs >= @328). Line dipilih -> angka line itu; belum -> daftar line yang menyetor.
  if (!st && t.perLine && Object.keys(t.perLine).length) {
    const line = (document.getElementById("qc-line") || {}).value || "";
    if (line) {
      const l = t.perLine[line];
      teks += '<br/><span class="qc-tersedia-line">' + (l
        ? 'Line <b>' + rjdEscapeHtml_(qcNamaLine_(line)) + '</b>: tersedia <b>' + l.tersedia + ' pcs</b> (setor ' + l.terkonfirmasi + ' &#8722; diperiksa ' + l.sudahDiperiksa + ')'
        : 'Line <b>' + rjdEscapeHtml_(qcNamaLine_(line)) + '</b> tidak pernah menyetor warna ini &#8212; periksa pilihan line.') + '</span>';
    } else {
      teks += '<br/><span class="qc-tersedia-line">per line: ' + Object.keys(t.perLine).map(function (id) {
        return rjdEscapeHtml_(qcNamaLine_(id) || "(tanpa line)") + ' <b>' + t.perLine[id].tersedia + '</b>'; }).join(' &#183; ') + '</span>';
    }
  }
  if (t.menunggu > 0) {
    teks += '<br/><span style="color:#8F5A16">&#9888; ' + t.menunggu +
      ' pcs setoran menunggu konfirmasi &#8212; konfirmasi di <b>Finishing &#8250; Terima Setoran</b> dulu.</span>';
  }
  hint.innerHTML = teks;
}

/**
 * Integrasi v107: QC memakai POLA HALAMAN, bukan pulau sendiri.
 * - PO dipilih lewat kartu "Pilih Purchase Order" bersama (SP_PO_AKTIF);
 *   picker internal bawaan qc.html disembunyikan (field-nya, bukan dihapus
 *   dari markup -- markup panel sengaja tidak diubah sejak pemindahan).
 * - Pemilih ITEM (artikel + style) disuntik di atas Warna, dibangun dari
 *   baris rincian yang sudah ada ((warna x item) dari getPOUntukCutting) --
 *   nol rute baru. Warna lalu disaring per item, meniru form Gelaran.
 * - Nilai option Warna tetap INDEKS GLOBAL baris rincian, jadi qcPilihWarna
 *   dan seluruh rantai submit tidak berubah satu huruf pun.
 */
function qcSinkronPOAktif_() {
  // picker internal selalu disembunyikan di rumah baru
  const inp = document.getElementById("qc-po");
  if (inp && inp.closest(".qc-field")) inp.closest(".qc-field").classList.add("hidden");

  const po = window.SP_PO_AKTIF || "";
  const selW = document.getElementById("qc-warna");
  if (!po) {
    QC_PO_TERPILIH = null; QC_RINCIAN_PO = null; QC_WARNA_DIPILIH = null;
    if (selW) selW.innerHTML = '<option value="">-- Pilih PO lewat kartu di atas --</option>';
    qcIsiDropdownItem_();
    qcRenderSizeLolos_();
    return;
  }
  if (QC_PO_TERPILIH && QC_PO_TERPILIH.idPurchaseOrder === po && QC_RINCIAN_PO) return;
  QC_PO_TERPILIH = { idPurchaseOrder: po };
  qcMuatRincianPO_(po);
}

let QC_ITEM_DIPILIH = "";

function qcKunciItem_(b) {
  return [b.artikel || "", b.style || ""].join("||");
}

/** Suntik field "Item (artikel + style)" tepat di atas field Warna -- sekali. */
function qcPastikanFieldItem_() {
  if (document.getElementById("qc-item")) return;
  const selW = document.getElementById("qc-warna");
  const fieldW = selW ? selW.closest(".qc-field") : null;
  if (!fieldW || !fieldW.parentNode) return;
  const f = document.createElement("div");
  f.className = "qc-field";
  f.innerHTML = "<label for='qc-item'>Item (artikel \u00b7 style)</label>" +
    "<select id='qc-item' onchange='qcPilihItem()'>" +
    "<option value=''>-- Pilih PO lewat kartu di atas --</option></select>";
  fieldW.parentNode.insertBefore(f, fieldW);
}

function qcIsiDropdownItem_() {
  qcPastikanFieldItem_();
  const sel = document.getElementById("qc-item");
  if (!sel) return;
  if (!QC_RINCIAN_PO || !(QC_RINCIAN_PO.baris || []).length) {
    sel.innerHTML = '<option value="">-- Pilih PO lewat kartu di atas --</option>';
    QC_ITEM_DIPILIH = "";
    return;
  }
  const urut = [], lihat = {};
  QC_RINCIAN_PO.baris.forEach(function (b) {
    const k = qcKunciItem_(b);
    if (lihat[k]) return;
    lihat[k] = true;
    urut.push({ k: k, label: [b.artikel, b.style].filter(Boolean).join(" \u00b7 ") || "(tanpa nama)" });
  });
  // item pertama jadi pilihan awal -- meniru form Gelaran
  QC_ITEM_DIPILIH = urut.length ? urut[0].k : "";
  sel.innerHTML = urut.map(function (it) {
    return '<option value="' + rjdEscapeHtml_(it.k) + '">' + rjdEscapeHtml_(it.label) + '</option>';
  }).join("");
  sel.value = QC_ITEM_DIPILIH;
}

function qcPilihItem() {
  const sel = document.getElementById("qc-item");
  QC_ITEM_DIPILIH = sel ? sel.value : "";
  QC_WARNA_DIPILIH = null;
  qcIsiDropdownWarna_();
  qcRenderSizeLolos_();
}

function qcMuatMaster_() {
  const urutMuat = spMuatMulai_("qcMuatMaster_");   // v343 (PF-3)
  // v348 (PF-8): fetch getDaftarPO DIBUANG. Ia hanya mengisi QC_DAFTAR_PO untuk
  // pemilih PO internal QC (#qc-po), dan pemilih itu disembunyikan TANPA SYARAT
  // oleh qcSinkronPOAktif_ -- keempat tab QC memanggilnya. Jadi satu fetch besar
  // ke Apps Script per sesi QC, semata untuk mengisi kotak yang tidak bisa
  // dilihat maupun disentuh siapa pun. PO aktif datang dari kartu di atas
  // (window.SP_PO_AKTIF), dan daftar PO-nya sudah ada di window.SP_DAFTAR_PO.
  fetch(SP_API_URL, { method: "POST", body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "getMasterQC" }) })
    .then(function (r) { return r.json(); }, spTandaiJaringan_)
    .then(function (d) {
      if (spMuatBasi_("qcMuatMaster_", urutMuat)) return;   // v343 (PF-3): jawaban basi
      if (!d || !d.success) {
        qcShow("qc-isi");
        document.getElementById("qc-panel-input").innerHTML =
          '<p style="font-size:12.5px;color:var(--thread)">' + rjdEscapeHtml_((d && d.error) || "Gagal memuat data QC.") + '</p>';
        return;
      }
      QC_MASTER = d;
      qcIsiDaftarOperator_();
      qcIsiDropdownLine_();
      qcShow("qc-isi");
    })
    .catch(function (e) {
      if (spMuatBasi_("qcMuatMaster_", urutMuat)) return;   // v343 (PF-3): jawaban basi
      qcShow("qc-isi");
      document.getElementById("qc-panel-input").innerHTML =
        '<p style="font-size:12.5px;color:var(--thread)">' + spEsc_(spPesanGalat_(e, "Muat master QC")) + '</p>';
    });
}

function qcIsiDaftarOperator_() {
  const dl = document.getElementById("qc-operator-list");
  if (!dl || !QC_MASTER) return;
  dl.innerHTML = (QC_MASTER.daftarOperator || []).map(function (op) {
    return '<option value="' + rjdEscapeHtml_(op) + '"></option>';
  }).join("");
}

/* ============ KOTAK CARI PO INTERNAL QC -- DIHAPUS v348 (PF-8) ============
   qcCariPO() dan qcPilihPO() ada di sini sampai v347, bersama QC_DAFTAR_PO.
   Ketiganya TIDAK TERJANGKAU: qcSinkronPOAktif_ menyembunyikan .qc-field
   pemilih PO TANPA SYARAT ("picker internal selalu disembunyikan di rumah
   baru"), dan keempat tab QC (qc, qcpot, qcjahit, qcring) memanggilnya. PO
   aktif datang dari kartu di atas (window.SP_PO_AKTIF) lewat qcSinkronPOAktif_
   -> qcMuatRincianPO_, bukan dari pemilih ini. Ikut terbuang: fetch
   getDaftarPO di qcMuatMaster_ -- satu permintaan besar per sesi QC untuk
   mengisi kotak yang tidak bisa dilihat siapa pun.

   KETERGANTUNGAN TEMPLATE, jangan sampai lupa: markup #qc-po di template
   Blogger /p/produksi.html masih membawa oninput='qcCariPO()'. Hari ini itu
   aman -- field-nya hidden, jadi tidak ada yang bisa mengetik di situ. Kalau
   kelak template dibongkar dan field itu ditampilkan lagi, handler-nya HARUS
   ikut dicabut; kalau tidak ia melempar "qcCariPO is not defined". Elemen
   terkait yang juga tinggal di template: #qc-po-dropdown, #qc-po-terpilih,
   #qc-po-terpilih-id, #qc-po-terpilih-sub.

   /p/qc.html TIDAK relevan di sini: halaman itu tidak merender form QC sama
   sekali dan tidak ada di daftar rute VERSI.json (terukur 15 Sep 2026).
   ============================================================ */


/**
 * Ambil rincian Warna + Size PO yang dipilih.
 *
 * SENGAJA memakai rute "getPOUntukCutting" yang sudah ada, bukan bikin rute
 * baru: keluarannya persis yang dibutuhkan di sini (daftar warna beserta size
 * yang benar-benar dipesan), dan menambah rute kembar cuma menambah tempat
 * yang harus ikut diperbaiki kalau cara baca Rincian SO berubah.
 */

/**
 * Rincian size dari server (sizeLabel) memuat ukuran di luar kolom baku, mis. "5-6", sebagai size sendiri. Yang memakainya apa adanya hanya kotak
 * size panel afkir (b.sizePotong): hasil potong dikurangi di size itu. Kotak lolos tetap kolom baku, karena server QC menolak size lain: di sana
 * jumlahnya melebur ke "All Size", persis bentuk yang dikirim server sebelum v565.
 */
function qcSizeBaku_(q) {
  const h = {}; let lain = 0;
  Object.keys(q || {}).forEach(function (sz) { if (OF_SIZE_CENTANG.indexOf(sz) !== -1) h[sz] = q[sz]; else lain += Number(q[sz]) || 0; });
  if (lain) h["All Size"] = (Number(h["All Size"]) || 0) + lain;
  return h;
}

function qcMuatRincianPO_(idPO) {
  QC_RINCIAN_PO = null;
  QC_WARNA_DIPILIH = null;
  const sel = document.getElementById("qc-warna");
  if (sel) sel.innerHTML = '<option value="">Memuat warna...</option>';
  qcRenderSizeLolos_();

  const urutMuat = spMuatMulai_("qcMuatRincianPO_");   // v343 (PF-3)
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "getPOUntukCutting", idPurchaseOrder: idPO, sizeLabel: true })
  })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (spMuatBasi_("qcMuatRincianPO_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    if (!d || !d.success) {
      if (sel) sel.innerHTML = '<option value="">Gagal memuat warna</option>';
      qcTampilkanError_((d && d.error) || "Gagal memuat rincian warna PO ini.");
      return;
    }
    (d.baris || []).forEach(function (b) { b.sizePotong = b.sizeQty; b.sizeQty = qcSizeBaku_(b.sizeQty); });
    QC_RINCIAN_PO = d;
    qcIsiDropdownItem_();
    qcIsiDropdownWarna_();
    qcMuatTersedia_();
    qcMuatDitahan_();
  })
  .catch(function (e) {
    if (spMuatBasi_("qcMuatRincianPO_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    if (sel) sel.innerHTML = '<option value="">Gagal memuat warna</option>';
    qcTampilkanError_(spPesanGalat_(e, "Muat rincian PO"));
  });
}

function qcIsiDropdownWarna_() {
  const sel = document.getElementById("qc-warna");
  if (!sel || !QC_RINCIAN_PO) return;
  // v107: pastikan pemilih item ada & tersaring -- warna hanya milik item
  // terpilih. Nilai option TETAP indeks global baris rincian (i), bukan
  // indeks hasil saringan, supaya qcPilihWarna & submit tidak berubah.
  if (!document.getElementById("qc-item")) qcIsiDropdownItem_();
  sel.innerHTML = '<option value="">-- Pilih warna --</option>' +
    QC_RINCIAN_PO.baris.map(function (b, i) {
      if (QC_ITEM_DIPILIH && qcKunciItem_(b) !== QC_ITEM_DIPILIH) return "";
      return '<option value="' + i + '">' + rjdEscapeHtml_(b.warna || "(tanpa warna)") +
        ' (' + b.totalOrder + ' pcs)</option>';
    }).join("");
}

function qcPilihWarna() {
  setTimeout(qcTampilTersedia_, 0);   // v121: hint tersedia ikut warna
  // v182: spanduk keranjang ikut warna; ganti warna membatalkan mode penyelesaian.
  setTimeout(function () {
    if (QC_MODE_SESI !== "baru") qcSetModeSesi_("baru"); else qcTampilDitahan_();
  }, 0);
  const v = document.getElementById("qc-warna").value;
  QC_WARNA_DIPILIH = (v === "" || !QC_RINCIAN_PO) ? null : QC_RINCIAN_PO.baris[Number(v)];
  qcRenderSizeLolos_();
  QC_SETORAN_DIPILIH = "";   // v297: ganti warna = pilih ulang setoran (FIFO)
  const selSet = document.getElementById("qc-setoran"); if (selSet) selSet.dataset.tanpa = "";
  qcRenderSetoran_();
  qcPilihSetoranLine_();
  qcIsiOtomatis_();   // v296: ganti warna = isi ulang nilai otomatis (yang diketik tangan tidak disentuh)
}
/** v297: line ikut penyetor setoran yang terpilih (tanpa mengosongkan isian lain). */
function qcPilihSetoranLine_() {
  const st = qcSetoranTerpilih_();
  const selLine = document.getElementById("qc-line");
  if (st && selLine && st.idLine && selLine.querySelector('option[value="' + st.idLine.replace(/"/g, '&quot;') + '"]')) selLine.value = st.idLine;
}

/**
 * Input qty lolos PER SIZE.
 *
 * Cuma qty LOLOS yang dirinci per size, bukan diperiksa & cacat sekaligus --
 * kalau ketiganya, checker harus mengisi 30 angka per sesi dan form ini akan
 * ditinggalkan. Yang dibutuhkan hilir (stok siap kirim, pengiriman) memang
 * qty lolos per size; defect rate cukup di tingkat sesi.
 */

function qcRenderSizeLolos_() {
  const wadah = document.getElementById("qc-size-rows");
  if (!wadah) return;
  if (!QC_WARNA_DIPILIH) {
    wadah.innerHTML = '<p class="qc-hint">Pilih warna dulu untuk merinci qty lolos per size.</p>';
    qcHitungTotalSize_();
    return;
  }
  const sizes = Object.keys(QC_WARNA_DIPILIH.sizeQty);
  if (!sizes.length) {
    wadah.innerHTML = '<p class="qc-hint">Warna ini tidak punya rincian size di Rincian SO.</p>';
    qcHitungTotalSize_();
    return;
  }
  wadah.innerHTML = '<div class="qc-size-grid">' +
    sizes.map(function (sz) {
      return '<div class="qc-size-sel"><label>' + rjdEscapeHtml_(sz) + '</label>' +
        '<input class="qc-size-qty" type="number" min="0" data-size="' + rjdEscapeHtml_(sz) + '"' +
        ' oninput="this.dataset.auto=\'\';qcHitungTotalSize_()" placeholder="0"/>' +
        '<div class="qc-size-order">order ' + QC_WARNA_DIPILIH.sizeQty[sz] + '</div></div>';
    }).join("") + '</div>';
  qcHitungTotalSize_();
}

/**
 * Cocokkan jumlah per size dengan Qty Lolos. Ditandai di layar SEBELUM submit
 * -- backend juga menolak kalau tidak sama, tapi memberi tahu setelah gagal
 * simpan itu terlambat buat checker yang sedang buru-buru di lantai.
 */

function qcHitungTotalSize_() {
  let total = 0;
  document.querySelectorAll(".qc-size-qty").forEach(function (inp) {
    total += Number(inp.value) || 0;
  });
  const qtyLolos = Number((document.getElementById("qc-lolos") || {}).value) || 0;
  const el = document.getElementById("qc-size-total");
  if (!el) return;
  if (!QC_WARNA_DIPILIH) { el.textContent = ""; el.className = "qc-hint"; return; }
  if (total === qtyLolos) {
    el.textContent = "Rincian size: " + total + " (cocok dengan Qty Lolos)";
    el.className = "qc-size-total ok";
  } else {
    el.textContent = "Rincian size: " + total + " -- Qty Lolos: " + qtyLolos + " (harus sama)";
    el.className = "qc-size-total beda";
  }
}

function qcKumpulkanLolosPerSize_() {
  const hasil = {};
  document.querySelectorAll(".qc-size-qty").forEach(function (inp) {
    const v = Number(inp.value) || 0;
    if (v > 0) hasil[inp.dataset.size] = v;
  });
  return hasil;
}

/** Isi dropdown Line dari master. Kosong = distribusi-potongan.gs belum terpasang. */

function qcIsiDropdownLine_() {
  const sel = document.getElementById("qc-line");
  if (!sel || !QC_MASTER) return;
  sel.onchange = qcGantiLine_;   // v296: tersedia per line & isi otomatis ikut line
  const periksa = document.getElementById("qc-periksa");
  if (periksa && !periksa.dataset.pasangAuto) { periksa.dataset.pasangAuto = "1"; periksa.addEventListener("input", function () { periksa.dataset.auto = ""; }); }
  qcLipatCacat_(false);
  const daftar = QC_MASTER.daftarLine || [];
  sel.innerHTML = '<option value="">-- Pilih line --</option>' +
    daftar.map(function (l) {
      return '<option value="' + rjdEscapeHtml_(l.idLine) + '">' + rjdEscapeHtml_(l.namaLine) +
        (l.lokasi ? " (" + rjdEscapeHtml_(l.lokasi) + ")" : "") + '</option>';
    }).join("");
}

function qcGantiPO() {
  QC_PO_TERPILIH = null;
  QC_RINCIAN_PO = null;
  QC_WARNA_DIPILIH = null;
  QC_SETORAN_DIPILIH = "";   // v297
  qcRenderSetoran_();
  const selWarna = document.getElementById("qc-warna");
  if (selWarna) selWarna.innerHTML = '<option value="">-- Pilih PO lewat kartu di atas --</option>';
  qcRenderSizeLolos_();
  document.getElementById("qc-po-terpilih").classList.remove("show");
  document.getElementById("qc-po-terpilih").classList.add("hidden");   // pasangan perbaikan v106
  const input = document.getElementById("qc-po");
  input.classList.remove("hidden");
  input.value = "";
  input.focus();
}

// ============ TAB SWITCHER ============

/**
 * v118: Input/Ringkasan naik jadi SUBTAB FASE (Finishing > QC / Ringkasan
 * QC) -- dua rel segmen bertumpuk itu satu terlalu banyak, dan preseden
 * peleburannya sudah ada (konfirmasi, v116). Rel internal .qc-tabs
 * dipensiunkan: disembunyikan di sini, markup dibiarkan bertombstone.
 */
function qcModeSub_(mode) {
  const rel = document.querySelector(".qc-tabs");
  if (rel) rel.classList.add("hidden");
  qcSwitchTab(mode);
}

function qcSwitchTab(tab) {
  document.querySelectorAll(".qc-tab").forEach(function (b) {
    b.classList.toggle("active", b.dataset.tab === tab);
  });
  document.getElementById("qc-panel-input").classList.toggle("hidden", tab !== "input");
  document.getElementById("qc-panel-ringkasan").classList.toggle("hidden", tab !== "ringkasan");
  if (tab === "ringkasan" && !QC_RINGKASAN_DIMUAT) qcMuatRingkasan();
}

// ============ MODE A: FORM INPUT ============

/**
 * v181: kunci tahap sesuai pintu yang dibuka. Pemilih tahap disembunyikan --
 * pintunya yang menentukan, bukan tombol. Markup pemilih SENGAJA dibiarkan
 * di template sebagai jaring pengaman versi: kalau template baru berjalan
 * dengan JS lama (yang tidak memanggil fungsi ini), pemilihnya tetap tampil
 * dan form tetap bisa dipakai seperti v180.
 *
 * Panduan panel ikut ditukar per pintu: spPasangPanduan_ hanya memasang
 * SEKALI per panel (guard querySelector .sp-panduan), padahal panel qc
 * sekarang dipakai tiga pintu -- tanpa penukaran ini, pintu yang dibuka
 * pertama menentukan panduan untuk semuanya.
 */
function qcKunciTahap_(tahap) {
  window.QC_TAHAP_KUNCI = tahap || "";
  const toggle = document.getElementById("qc-tahap-toggle");
  const field = toggle ? toggle.closest(".qc-field") : null;
  if (field) field.classList.toggle("hidden", !!tahap);
  if (tahap) qcPilihTahap(tahap);

  const panel = document.getElementById("sp-panel-qc");
  if (panel && typeof spPanduanHtml_ === "function") {
    const lama = panel.querySelector(".sp-panduan");
    if (lama) lama.remove();
    const html = spPanduanHtml_(window.SP_TAB);
    if (html) panel.insertAdjacentHTML("afterbegin", html);
  }
}

/**
 * v182: pindah antara sesi inspeksi biasa dan sesi PENYELESAIAN keranjang.
 *
 * Mode penyelesaian menyembunyikan isian yang tidak relevan (diperiksa,
 * diperbaiki, ditahan, jenis cacat, override keputusan) -- cacatnya sudah
 * tercatat di sesi asal, yang ditanya di sini cuma NASIB AKHIR barang
 * keranjang: berapa akhirnya lolos (per size, karena masuk stok siap kirim)
 * dan berapa akhirnya diafkir. Sisanya pembukuan otomatis di backend.
 */
function qcSetModeSesi_(mode) {
  QC_MODE_SESI = mode === "penyelesaian" ? "penyelesaian" : "baru";
  const py = QC_MODE_SESI === "penyelesaian";

  const sembunyi_ = function (id, ya) {
    const el = document.getElementById(id);
    const field = el ? el.closest(".qc-field") : null;
    if (field) field.classList.toggle("hidden", ya);
  };
  sembunyi_("qc-periksa", py);
  sembunyi_("qc-perbaiki", py);
  sembunyi_("qc-ditahan", py);
  sembunyi_("qc-detail-rows", py);
  sembunyi_("qc-keputusan-override", py);
  const tgl = document.getElementById("qc-cacat-toggle"); if (tgl) tgl.classList.toggle("hidden", py);   // v296
  const kotakCacat = document.querySelector(".qc-cacat-box");
  if (kotakCacat) kotakCacat.classList.toggle("hidden", py);

  const lblLolos = document.querySelector('label[for="qc-lolos"]');
  if (lblLolos) lblLolos.textContent = py ? "Akhirnya lolos (selesai diperbaiki)" : "Qty lolos";
  sembunyi_("qc-py-afkir", !py);

  const kepala = document.getElementById("qc-py-kepala");
  if (kepala) {
    kepala.classList.toggle("hidden", !py);
    if (py) {
      const k = qcCariDitahan_();
      kepala.innerHTML = '<b>Menyelesaikan keranjang perbaikan</b> -- terbuka ' +
        ((k && k.terbuka) || 0) + ' pcs. Boleh dicicil; sisanya tetap tercatat ditahan. ' +
        '<button onclick="qcSetModeSesi_(\'baru\')" type="button">Batal, kembali ke inspeksi biasa</button>';
    }
  }
  const btn = document.getElementById("qc-submit-btn");
  if (btn) btn.textContent = py ? "Simpan penyelesaian" : "Simpan inspeksi";
  const afkirEl = document.getElementById("qc-py-afkir");
  if (afkirEl && !py) afkirEl.value = "";
  qcTampilDitahan_();
  qcRecalc();
}

function qcPilihTahap(tahap) {
  QC_TAHAP_DIPILIH = tahap;
  setTimeout(qcTampilTersedia_, 0);   // v121: hint hanya utk Finishing
  setTimeout(qcRenderSetoran_, 0);    // v297: pemilih setoran hanya utk Finishing
  // v182: ganti tahap = keranjang yang relevan ikut ganti; mode kembali normal.
  if (QC_MODE_SESI !== "baru") qcSetModeSesi_("baru"); else setTimeout(qcTampilDitahan_, 0);
  document.querySelectorAll(".qc-tahap-btn").forEach(function (b) {
    b.classList.toggle("active", b.dataset.t === tahap);
  });
  // Ganti tahap = daftar jenis cacat yang relevan ikut ganti -- baris yang
  // sudah diisi dikosongkan lagi, biar tidak ada baris "jenis cacat Jahit"
  // nyangkut padahal tahap sudah dipindah ke Finishing.
  document.getElementById("qc-detail-rows").innerHTML = "";
  const tambahBtn = document.getElementById("qc-detail-tambah");
  const hint = document.getElementById("qc-detail-hint");
  if (tambahBtn) tambahBtn.disabled = false;
  if (hint) hint.classList.add("hidden");
}

/**
 * ============================================================
 * v180 -- TIGA ANGKA MUTU, SATU ISIAN BARU
 * ============================================================
 * Temuan lapangan: tim mencatat QC SESUDAH barang cacat diperbaiki, jadi
 * hasilnya selalu "diperiksa 100, lolos 100, cacat 0". Angka stoknya benar,
 * tapi data mutunya hilang seluruhnya.
 *
 * Yang hilang cuma SATU angka -- berapa yang sempat cacat lalu diperbaiki --
 * jadi tambahannya juga satu isian, bukan satu form baru:
 *
 *     afkir     = diperiksa - lolos            (turunan, tidak diketik)
 *     ditemukan = afkir + diperbaiki           (turunan, tidak diketik)
 *
 * Rumus gerbang TIDAK tersentuh: stok siap kirim tetap dari Qty Lolos per
 * size di tahap Finishing.
 */
function qcRecalc() {
  // Qty Lolos berubah -> pembanding rincian size ikut berubah.
  if (typeof qcHitungTotalSize_ === "function") setTimeout(qcHitungTotalSize_, 0);
  // v182 mode penyelesaian: kotak cacat & pratinjau tidak relevan -- yang
  // dihitung cuma sisa keranjang, ditampilkan di kepala mode.
  if (QC_MODE_SESI === "penyelesaian") {
    const prev0 = document.getElementById("qc-keputusan-preview");
    if (prev0) prev0.classList.remove("show");
    return;
  }
  const p = Number(document.getElementById("qc-periksa").value) || 0;
  const l = Number(document.getElementById("qc-lolos").value) || 0;
  const b = Math.max(Number((document.getElementById("qc-perbaiki") || {}).value) || 0, 0);
  const t = Math.max(Number((document.getElementById("qc-ditahan") || {}).value) || 0, 0);
  const afkir = Math.max(p - l - t, 0);
  const ditemukan = afkir + b + t;
  // v296: ada yang tidak lolos / diperbaiki / ditahan -> rincian cacat dibuka sendiri
  // lolos KOSONG belum berarti afkir (angka afkir turunan = diperiksa - 0): baru dianggap ada cacat
  // kalau lolos sudah diketik dan lebih kecil dari diperiksa, atau diperbaiki/ditahan diisi.
  const lolosTerisi = String((document.getElementById("qc-lolos") || {}).value || "") !== "";
  const adaCacat = b > 0 || t > 0 || (lolosTerisi && p > 0 && l < p);
  if (!adaCacat) QC_CACAT_TUTUP_MANUAL = false;
  if (!QC_CACAT_TERBUKA && adaCacat && !QC_CACAT_TUTUP_MANUAL) qcLipatCacat_(true);

  const box = document.getElementById("qc-cacat-angka");
  box.textContent = ditemukan;
  box.parentElement.classList.toggle("qc-cacat-nol", ditemukan === 0);

  // Rincian ditaruh di elemen SENDIRI di bawah kotak, bukan span ketiga di
  // dalamnya: .qc-cacat-box di simpro-qc.css memakai span:first-child dan
  // span:last-child: menambah span ketiga akan memindahkan gaya angka besar
  // ke elemen yang salah.
  const rinci = document.getElementById("qc-cacat-rinci");
  if (rinci) {
    if (l + t > p && p > 0) {
      rinci.textContent = "Qty lolos (" + l + ") + ditahan (" + t + ") melebihi qty diperiksa (" + p + "). Cek lagi angkanya.";
      rinci.className = "qc-hint qc-cacat-rinci-salah";
    } else if (b > l && l >= 0 && p > 0) {
      rinci.textContent = "Qty diperbaiki (" + b + ") tidak boleh lebih besar dari Qty Lolos (" +
        l + ") -- barang yang diperbaiki berakhir sebagai barang lolos.";
      rinci.className = "qc-hint qc-cacat-rinci-salah";
    } else if (ditemukan === 0) {
      rinci.textContent = p > 0
        ? "Belum ada cacat tercatat. Kalau tadi ada yang sempat cacat lalu diperbaiki, isi kolom di atas -- angka itu yang selama ini tidak pernah tersimpan."
        : "";
      rinci.className = "qc-hint";
    } else {
      rinci.textContent = b + " diperbaiki \u00B7 " + afkir + " afkir" +
        (t > 0 ? " \u00B7 " + t + " ditahan (nasibnya dicatat lewat sesi penyelesaian)" : "");
      rinci.className = "qc-hint";
    }
  }

  // Isian tidak masuk akal (diperbaiki > lolos): JANGAN tampilkan pratinjau
  // keputusan. Angka turunannya ikut mustahil ("cacat ditemukan 105%"), dan
  // pratinjau mustahil di sebelah peringatan merah cuma membuat checker ragu
  // mana yang harus dipercaya. Satu pesan saja: yang merah.
  qcRenderKoreksiCutting_(afkir);

  if (b > l || l + t > p) {
    const prev = document.getElementById("qc-keputusan-preview");
    if (prev) prev.classList.remove("show");
    return;
  }
  qcUpdatePreviewKeputusan_(p, afkir, b + t);
}

/**
 * v184 -- blok koreksi Hasil Potong. Tampil HANYA di tahap Potong dengan
 * afkir > 0. Checkbox default AKTIF (alur dominan: hasil potong dicatat dulu,
 * QC belakangan -- jadi panel afkir hampir selalu sudah terhitung); dimatikan
 * kalau panelnya memang belum pernah masuk catatan potong. Salah ke arah
 * mana pun: nonaktif = kolam menggendut (panel hantu), aktif keliru = kolam
 * kurus (konservatif, ketahuan saat panel fisiknya ketemu) -- arah kedua
 * yang lebih aman, makanya jadi default.
 *
 * Rincian SIZE wajib: kolam "boleh dibagi" dihitung per size, koreksi tanpa
 * size cuma membetulkan totalnya sambil membiarkan angka per size bohong.
 * Checker memegang panelnya -- dia tahu size-nya.
 */
function qcRenderKoreksiCutting_(afkir) {
  const wadah = document.getElementById("qc-koreksi-wrap");
  if (!wadah) return;
  const tampil = (QC_TAHAP_DIPILIH === "Potong") && afkir > 0 && QC_MODE_SESI === "baru";
  wadah.classList.toggle("hidden", !tampil);
  if (!tampil) { wadah.dataset.afkir = "0"; return; }

  const sizes = QC_WARNA_DIPILIH ? Object.keys(QC_WARNA_DIPILIH.sizePotong || {}) : [];
  // Dirender ulang hanya saat daftar size berubah -- supaya angka yang sudah
  // diketik tidak hilang tiap kali qcRecalc jalan.
  if (wadah.dataset.sizes !== sizes.join("|")) {
    wadah.dataset.sizes = sizes.join("|");
    wadah.innerHTML =
      '<label class="qc-koreksi-cek"><input checked="checked" id="qc-koreksi-aktif" type="checkbox"/> ' +
      'Kurangi Hasil Potong otomatis (panel afkir ini sudah terhitung di catatan potong)</label>' +
      '<div class="qc-size-grid">' + sizes.map(function (sz) {
        return '<div class="qc-size-sel"><label>' + rjdEscapeHtml_(sz) + '</label>' +
          '<input class="qc-kor-size" data-size="' + rjdEscapeHtml_(sz) +
          '" min="0" oninput="qcRecalc()" placeholder="0" type="number"/></div>';
      }).join("") + '</div>' +
      '<p class="qc-hint" id="qc-koreksi-hint"></p>';
  }
  wadah.dataset.afkir = String(afkir);
  let tot = 0;
  document.querySelectorAll(".qc-kor-size").forEach(function (i) { tot += Number(i.value) || 0; });
  const hint = document.getElementById("qc-koreksi-hint");
  const aktif = (document.getElementById("qc-koreksi-aktif") || {}).checked;
  if (hint) {
    hint.textContent = !aktif ? "Nonaktif -- Hasil Potong tidak disentuh."
      : (tot === afkir ? "Rincian size pas (" + tot + " dari " + afkir + " pcs afkir)."
        : "Isi size panel afkir: " + tot + " dari " + afkir + " pcs.");
    hint.className = "qc-hint" + (aktif && tot !== afkir ? " qc-cacat-rinci-salah" : "");
  }
}

/**
 * Keputusan dihitung dari AFKIR, bukan dari cacat ditemukan -- sama dengan
 * backend, dan disengaja. Keputusan menjawab "barangnya boleh lanjut atau
 * tidak", dan barang yang cacat lalu diperbaiki memang boleh lanjut. Kalau
 * dasarnya cacat ditemukan, batch yang 30% cacat tapi SELURUHNYA sudah beres
 * berlabel "Reject-Rework" -- dan checker cepat belajar mengabaikan labelnya.
 */
function qcUpdatePreviewKeputusan_(qtyDiperiksa, qtyAfkir, qtyDiperbaiki) {
  const el = document.getElementById("qc-keputusan-preview");
  if (!qtyDiperiksa) { el.classList.remove("show"); return; }
  const batas = (QC_MASTER && QC_MASTER.batasToleransiDefect) || 0.10;
  const rate = qtyAfkir / qtyDiperiksa;
  const ditemukan = qtyAfkir + (qtyDiperbaiki || 0);
  let kelas, teks;
  if (qtyAfkir === 0) {
    kelas = "lolos"; teks = "Lolos -- tidak ada yang diafkir.";
  } else if (rate <= batas) {
    kelas = "bersyarat"; teks = "Lolos bersyarat -- afkir " + (rate * 100).toFixed(1) + "%, di bawah batas toleransi " + (batas * 100).toFixed(0) + "%.";
  } else {
    kelas = "reject"; teks = "Reject-Rework -- afkir " + (rate * 100).toFixed(1) + "%, di atas batas toleransi " + (batas * 100).toFixed(0) + "%.";
  }
  if (ditemukan > qtyAfkir) {
    teks += " Cacat ditemukan " + ((ditemukan / qtyDiperiksa) * 100).toFixed(1) +
      "% termasuk yang diperbaiki -- itu beban kerja ulang, bukan penentu keputusan.";
  }
  el.className = "qc-keputusan-preview show " + kelas;
  el.textContent = teks;
  // v197: rekomendasi disimpan supaya handler override bisa membandingkan.
  window.QC_REKOMENDASI = kelas === "lolos" ? "Lolos" : (kelas === "bersyarat" ? "Lolos Bersyarat" : "Reject-Rework");
  qcGantiKeputusan_();
}

/**
 * v197 -- override keputusan.
 * Memilih yang LEBIH LONGGAR dari rekomendasi wajib beralasan di Catatan
 * (backend menolak kalau kosong). Memperketat tidak perlu alasan. Di sini
 * cuma diberi tahu lebih awal supaya orang tidak menulis alasannya SETELAH
 * ditolak -- label Catatan ikut berubah jadi "(wajib)".
 */
const QC_URUTAN_KEPUTUSAN = ["Lolos", "Lolos Bersyarat", "Reject-Rework"];

function qcGantiKeputusan_() {
  const sel = document.getElementById("qc-keputusan-override");
  const hint = document.getElementById("qc-keputusan-hint");
  const lblCatatan = document.querySelector('label[for="qc-catatan"]');
  const kotak = document.getElementById("qc-catatan");
  if (!sel || !hint) return;
  const pilih = sel.value;
  const rek = window.QC_REKOMENDASI || "";
  const longgar = pilih && rek &&
    QC_URUTAN_KEPUTUSAN.indexOf(pilih) < QC_URUTAN_KEPUTUSAN.indexOf(rek);
  if (!pilih) {
    hint.textContent = rek
      ? "Yang tersimpan: " + rek + " (rekomendasi sistem)."
      : "Isi qty diperiksa dulu; rekomendasi muncul otomatis.";
    hint.className = "qc-hint";
  } else if (longgar) {
    hint.textContent = "Lebih longgar dari rekomendasi (" + rek + "). Tulis alasannya di Catatan -- tanpa alasan, sistem menolak.";
    hint.className = "qc-hint qc-cacat-rinci-salah";
  } else if (pilih === rek) {
    hint.textContent = "Sama dengan rekomendasi sistem.";
    hint.className = "qc-hint";
  } else {
    hint.textContent = "Lebih ketat dari rekomendasi (" + rek + "). Tidak perlu alasan -- lebih hati-hati selalu boleh.";
    hint.className = "qc-hint";
  }
  if (lblCatatan) lblCatatan.textContent = longgar ? "Catatan (wajib -- alasan melonggarkan keputusan)" : "Catatan (opsional)";
  if (kotak) kotak.classList.toggle("qc-wajib", !!longgar);
}

/**
 * v182: kirim sesi PENYELESAIAN keranjang. Dua angka nasib akhir: lolos
 * (per size, masuk stok siap kirim) dan afkir. Boleh dicicil -- backend
 * memastikan tidak melebihi keranjang terbuka, frontend cuma mengingatkan
 * lebih awal.
 */
function qcSubmitPenyelesaian_() {
  const idPO = QC_PO_TERPILIH ? QC_PO_TERPILIH.idPurchaseOrder : "";
  const idLine = (document.getElementById("qc-line") || {}).value || "";
  const qtyLolos = Math.max(Number((document.getElementById("qc-lolos") || {}).value) || 0, 0);
  const qtyAfkir = Math.max(Number((document.getElementById("qc-py-afkir") || {}).value) || 0, 0);
  const total = qtyLolos + qtyAfkir;
  const lolosPerSize = qcKumpulkanLolosPerSize_();
  const totalSize = Object.keys(lolosPerSize).reduce(function (a, k) { return a + lolosPerSize[k]; }, 0);
  const k = qcCariDitahan_();

  if (!idPO) return qcTampilkanError_("Pilih PO dulu.");
  if (!QC_TAHAP_DIPILIH) return qcTampilkanError_("Pilih tahap dulu.");
  if (!QC_WARNA_DIPILIH) return qcTampilkanError_("Pilih warna dulu.");
  if (QC_TAHAP_DIPILIH !== "Potong" && !idLine) {
    return qcTampilkanError_("Pilih line untuk tahap " + QC_TAHAP_DIPILIH + ".");
  }
  if (total <= 0) return qcTampilkanError_("Isi berapa yang akhirnya lolos dan/atau diafkir.");
  if (k && total > k.terbuka) {
    return qcTampilkanError_("Mau menyelesaikan " + total + " pcs, tapi keranjang warna ini tinggal " +
      k.terbuka + " pcs. Barang cacat BARU dicatat lewat sesi inspeksi biasa.");
  }
  if (qtyLolos > 0 && totalSize !== qtyLolos) {
    return qcTampilkanError_("Rincian qty lolos per size (" + totalSize +
      ") harus sama dengan yang akhirnya lolos (" + qtyLolos + ").");
  }

  const btn = document.getElementById("qc-submit-btn");
  btn.disabled = true;
  btn.textContent = "Menyimpan...";

  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({
      idToken: SP_ID_TOKEN,
      action: "submitInspeksiQC",
      payload: {
        jenisSesi: "penyelesaian",
        idPermintaan: qcIdPermintaan_(),   // v303, gs >= @336
        idPurchaseOrder: idPO,
        tahap: QC_TAHAP_DIPILIH,
        idLine: idLine,
        operator: document.getElementById("qc-operator").value.trim(),
        brand: QC_WARNA_DIPILIH.brand || "",
        artikel: QC_WARNA_DIPILIH.artikel || "",
        style: QC_WARNA_DIPILIH.style || "",
        warna: QC_WARNA_DIPILIH.warna || "",
        qtyLolos: qtyLolos,
        qtyAfkir: qtyAfkir,
        lolosPerSize: lolosPerSize,
        catatan: document.getElementById("qc-catatan").value.trim()
      }
    })
  })
    .then(function (r) { return r.json(); }, spTandaiJaringan_)
    .then(function (d) {
      btn.disabled = false;
      if (!d || !d.success) {
        btn.textContent = "Simpan penyelesaian";
        qcTampilkanError_((d && d.error) || "Gagal menyimpan penyelesaian. Coba lagi.");
        return;
      }
      const el = document.getElementById("qc-submit-sukses");
      el.textContent = (d.duplikat ? "Sudah tersimpan sebelumnya: keranjang ditutup " : "Keranjang ditutup ") + (qtyLolos + qtyAfkir) + " pcs (" + d.idQC + ") -- " +
        qtyLolos + " lolos, " + qtyAfkir + " afkir" +
        (d.duplikat ? ". Permintaan ulang tidak dicatat dua kali." : (d.sisaTerbuka > 0 ? ". Sisa ditahan: " + d.sisaTerbuka + " pcs." : ". Keranjang habis."));
      el.classList.remove("hidden");
      qcSetModeSesi_("baru");
      qcResetForm_();
      qcMuatDitahan_();   // spanduk menyegarkan diri dengan sisa terbaru
    })
    .catch(function (e) {
      btn.disabled = false;
      btn.textContent = "Simpan penyelesaian";
      qcTampilkanError_(spPesanGalat_(e, "Simpan penyelesaian"));
    });
}

/**
 * v183: sambungan cacat potong -> re-cut. Membawa konteks QC ke subtab Hasil
 * Potong (fase yang sama, PO yang sama -- kartu PO aktif tidak berubah), lalu
 * spTerapkanRecutPending_ yang memandu di sana. Baris re-cut tetap baris
 * potong Normal biasa; bedanya cuma jejak "Re-cut Dari QC" di sheet.
 */
/** v184: kumpulkan isi blok koreksi. null di luar tahap Potong / tanpa afkir. */
function qcKumpulkanKoreksi_(afkir) {
  const wadah = document.getElementById("qc-koreksi-wrap");
  if (!wadah || wadah.classList.contains("hidden") || QC_TAHAP_DIPILIH !== "Potong" || !(afkir > 0)) return null;
  const perSize = {};
  let tot = 0;
  document.querySelectorAll(".qc-kor-size").forEach(function (i) {
    const v = Number(i.value) || 0;
    if (v > 0) { perSize[i.dataset.size] = v; tot += v; }
  });
  return { aktif: !!(document.getElementById("qc-koreksi-aktif") || {}).checked,
    afkirPerSize: perSize, totalSize: tot };
}

function qcKeRecut_() {
  if (!window.QC_RECUT_SIAP) return;
  window.SP_RECUT_PENDING = window.QC_RECUT_SIAP;
  window.QC_RECUT_SIAP = null;
  spSwitchTab("cutting");
}

/**
 * Dipanggil di akhir render tabel Hasil Potong. Tiga hal: spanduk pemandu,
 * catatan terisi jejak, baris warna yang cocok disorot. Qty per size SENGAJA
 * tidak diisi otomatis -- afkir QC dicatat total (bukan per size), jadi
 * pembagian ulangnya memang keputusan kepala cutting, bukan tebakan sistem.
 */
function spTerapkanRecutPending_() {
  const lamaB = document.getElementById("sp-recut-banner");
  const pend = window.SP_RECUT_PENDING;
  if (!pend) { if (lamaB) lamaB.remove(); return; }

  const panel = document.getElementById("sp-panel-cutting");
  if (!panel) return;
  let b = lamaB;
  if (!b) {
    b = document.createElement("div");
    b.id = "sp-recut-banner";
    b.className = "qc-ditahan-banner";
    const anchor = panel.querySelector(".sp-panduan");
    if (anchor) anchor.insertAdjacentElement("afterend", b);
    else panel.insertAdjacentElement("afterbegin", b);
  }
  b.innerHTML = '<b>Re-cut ' + pend.afkir + ' pcs</b> pengganti afkir potong ' +
    rjdEscapeHtml_(pend.idQC) + ' -- warna <b>' + rjdEscapeHtml_(pend.warna || "-") + '</b>' +
    (pend.artikel ? ' (' + rjdEscapeHtml_(pend.artikel) + ')' : '') +
    '. Isi qty di baris yang disorot; pembagian per size terserah kepala cutting, totalnya ' +
    pend.afkir + ' pcs. Jejak QC tercatat otomatis saat disimpan.' +
    '<button onclick="window.SP_RECUT_PENDING=null; spTerapkanRecutPending_();" type="button">Batal, potong biasa saja</button>';

  const kw = qcKunciWarnaFE_(pend.brand, pend.artikel, pend.style, pend.warna);
  document.querySelectorAll("#sp-panel-cutting tr[data-warna]").forEach(function (tr) {
    const cocok = qcKunciWarnaFE_("", tr.dataset.artikel, tr.dataset.style, tr.dataset.warna)
      === qcKunciWarnaFE_("", pend.artikel, pend.style, pend.warna);
    tr.classList.toggle("sp-recut-target", cocok);
  });

  const cat = document.getElementById("sp-cut-catatan");
  if (cat && !cat.value) cat.value = "Re-cut " + pend.idQC + " (" + pend.afkir + " pcs, warna " + (pend.warna || "-") + ")";
}

function qcTambahBarisCacat() {
  if (!QC_TAHAP_DIPILIH) {
    const hint = document.getElementById("qc-detail-hint");
    if (hint) hint.classList.remove("hidden");
    return;
  }
  const daftarJenis = (QC_MASTER && QC_MASTER.jenisCacatPerTahap && QC_MASTER.jenisCacatPerTahap[QC_TAHAP_DIPILIH]) || [];
  const wrap = document.getElementById("qc-detail-rows");
  qcPastikanDatalistCacat_();
  const row = document.createElement("div");
  row.className = "qc-detail-row";
  // v196: pilihan terakhir = ketik sendiri. Kalau jenis yang ditemukan tidak
  // ada di daftar, checker sebelumnya cuma punya dua pilihan yang sama-sama
  // buruk: memilih yang "paling mirip" (data mutu jadi bohong) atau tidak
  // merinci sama sekali -- dan submit ditolak karena rincian harus menjumlah
  // ke cacat ditemukan.
  row.innerHTML =
    '<div class="qc-detail-jenis">' +
      '<select onchange="qcPilihJenisCacat_(this)">' +
        daftarJenis.map(function (j) {
          return '<option value="' + rjdEscapeHtml_(j) + '">' + rjdEscapeHtml_(j) + '</option>';
        }).join("") +
        '<option value="' + QC_JENIS_LAIN + '">+ Jenis lain (ketik sendiri)</option>' +
      '</select>' +
      '<input class="qc-detail-lain hidden" list="qc-datalist-cacat" type="text" ' +
        'placeholder="Tulis jenis cacatnya, mis. Resleting macet" autocomplete="off"/>' +
    '</div>' +
    '<input min="0" type="number" value="1"/>' +
    '<button onclick="this.closest(\'.qc-detail-row\').remove(); qcRecalc();" type="button" title="Hapus baris">&times;</button>';
  wrap.appendChild(row);
}

/** Penanda opsi "ketik sendiri". Diawali karakter yang tidak mungkin jadi nama cacat. */
const QC_JENIS_LAIN = "__lain__";

function qcPilihJenisCacat_(sel) {
  const kotak = sel.parentElement.querySelector(".qc-detail-lain");
  if (!kotak) return;
  const lain = sel.value === QC_JENIS_LAIN;
  kotak.classList.toggle("hidden", !lain);
  if (lain) kotak.focus(); else kotak.value = "";
}

/**
 * Datalist berisi jenis cacat dari SEMUA tahap -- bukan tahap ini saja.
 * Alasannya justru anti-duplikat: waktu "Jahitan lepas / putus" ditemukan di
 * Finishing, saran ini memberi ejaan yang SUDAH dipakai di Jahit, sehingga
 * tidak lahir ejaan kedua untuk cacat yang sama. Backend tetap menyelaraskan
 * ejaan sekali lagi saat menyimpan; ini lapis pertama, yang lebih murah.
 */
function qcPastikanDatalistCacat_() {
  let dl = document.getElementById("qc-datalist-cacat");
  if (!dl) {
    dl = document.createElement("datalist");
    dl.id = "qc-datalist-cacat";
    document.body.appendChild(dl);
  }
  const peta = (QC_MASTER && QC_MASTER.jenisCacatPerTahap) || {};
  const set = {};
  Object.keys(peta).forEach(function (t) {
    (peta[t] || []).forEach(function (j) { if (j) set[j] = true; });
  });
  dl.innerHTML = Object.keys(set).sort().map(function (j) {
    return '<option value="' + rjdEscapeHtml_(j) + '"></option>';
  }).join("");
}

function qcKumpulkanDetailCacat_() {
  const hasil = [];
  document.querySelectorAll("#qc-detail-rows .qc-detail-row").forEach(function (row) {
    const sel = row.querySelector("select");
    // v196: qty ada di input[type=number]; kotak ketik-sendiri juga <input>,
    // jadi querySelector("input") saja sudah salah sasaran sejak baris ini
    // punya dua input.
    const qty = Number((row.querySelector('input[type="number"]') || {}).value) || 0;
    let jenis = sel.value;
    if (jenis === QC_JENIS_LAIN) {
      jenis = ((row.querySelector(".qc-detail-lain") || {}).value || "").trim();
    }
    if (jenis && qty > 0) hasil.push({ jenisCacat: jenis, qty: qty });
  });
  return hasil;
}

function qcTampilkanError_(pesan) {
  const el = document.getElementById("qc-submit-error");
  el.textContent = pesan;
  el.classList.remove("hidden");
  document.getElementById("qc-submit-sukses").classList.add("hidden");
}

function qcResetForm_() {
  QC_ID_PERMINTAAN = "";   // v303: sesi berikutnya = kunci baru; kunci lama bertahan selama form yang sama dikirim ulang
  // v301 (8 Sep 2026) -- BUG DIPERBAIKI: qcGantiPO() warisan qc.html (yang punya pemilih PO
  // sendiri) mengosongkan QC_PO_TERPILIH & QC_RINCIAN_PO. Di halaman produksi pemilih itu
  // tersembunyi (PO dari kartu bersama), jadi sesudah simpan dropdown warna berbunyi "Pilih PO
  // lewat kartu di atas" dan checker harus memilih PO ulang untuk sesi kedua (laporan layar
  // Femri 8 Sep). Di rumah baru: PO, item, dan warna TETAP, hanya isian sesi yang dikosongkan;
  // qcMuatTersedia_ sesudahnya memilih setoran berikutnya (FIFO) dan mengisi angkanya.
  if (window.SP_PO_AKTIF && QC_PO_TERPILIH && QC_RINCIAN_PO) {
    QC_SETORAN_DIPILIH = "";
    qcRenderSizeLolos_();   // input size dibuat ulang kosong (data-auto ikut hilang)
    const periksa = document.getElementById("qc-periksa"); if (periksa) periksa.dataset.auto = "";
    const lolos = document.getElementById("qc-lolos"); if (lolos) lolos.placeholder = "";
    QC_CACAT_TUTUP_MANUAL = false;
    qcLipatCacat_(false);
  } else {
    qcGantiPO();
  }
  document.getElementById("qc-operator").value = "";
  document.getElementById("qc-periksa").value = "";
  document.getElementById("qc-lolos").value = "";
  const perbaiki = document.getElementById("qc-perbaiki");
  if (perbaiki) perbaiki.value = "";
  const tahan = document.getElementById("qc-ditahan");
  if (tahan) tahan.value = "";
  const pyAfkir = document.getElementById("qc-py-afkir");
  if (pyAfkir) pyAfkir.value = "";
  document.getElementById("qc-detail-rows").innerHTML = "";
  // 22 Des 2026: rincian size panel afkir dan centangnya milik sesi yang tadi. Dibiarkan, sesi berikutnya yang afkirnya kebetulan sama banyak
  // dianggap pas dengan size yang lama. Digambar ulang kosong begitu ada afkir lagi (qcRenderKoreksiCutting_).
  const kor = document.getElementById("qc-koreksi-wrap");
  if (kor) { kor.classList.add("hidden"); kor.innerHTML = ""; delete kor.dataset.sizes; }
  document.getElementById("qc-keputusan-override").value = "";
  document.getElementById("qc-catatan").value = "";
  document.getElementById("qc-cacat-angka").textContent = "0";
  const rinci = document.getElementById("qc-cacat-rinci");
  if (rinci) { rinci.textContent = ""; rinci.className = "qc-hint"; }
  document.getElementById("qc-keputusan-preview").classList.remove("show");
  window.QC_REKOMENDASI = "";
  qcGantiKeputusan_();
  // Tahap SENGAJA TIDAK direset -- checker biasanya periksa banyak PO
  // berturut-turut di tahap yang SAMA, jadi lebih cepat kalau tetap terpilih.
}

function qcSubmitInspeksi() {
  // Pra-cek v121 (server tetap penjaga sesungguhnya)
  if ((window.QC_TAHAP_DIPILIH || QC_TAHAP_DIPILIH) === "Finishing") {
    const t = qcCariTersedia_();
    // v180 -- BUG DIPERBAIKI: id salah (lihat qcTampilTersedia_), jadi qd
    // selalu 0 dan pra-cek ini tidak pernah menyala. Server tetap menolak,
    // tapi checker menerima pesan mentah dari server, bukan peringatan ramah
    // yang menyebut apa yang harus dilakukan.
    const qd = Number((document.getElementById("qc-periksa") || {}).value) || 0;
    const st = qcSetoranTerpilih_();   // v297
    if (st && qd > st.tersedia && !(t && st.tersedia > t.tersedia)) {
      alert("Qty diperiksa (" + qd + ") melebihi sisa setoran " + st.idSetoran + " yang belum diperiksa (" +
        st.tersedia + " dari " + st.setor + " pcs). Pilih setoran lain, atau '(tanpa setoran tertentu)' kalau sisanya memang gabungan.");
      return;
    }
    if (t && qd > t.tersedia) {
      alert("Qty diperiksa (" + qd + ") melebihi yang tersedia untuk QC (" + t.tersedia +
        " pcs)." + (t.menunggu > 0
          ? " Ada " + t.menunggu + " pcs setoran menunggu konfirmasi -- konfirmasi dulu di Finishing > Terima Setoran."
          : " Pastikan setoran jadi-baju warna ini sudah dicatat & dikonfirmasi."));
      return;
    }
  }
  document.getElementById("qc-submit-error").classList.add("hidden");
  document.getElementById("qc-submit-sukses").classList.add("hidden");

  // v182: mode penyelesaian punya jalurnya sendiri -- payload berbeda,
  // validasi berbeda, dan tidak menyentuh pengaman tersedia-Finishing
  // (barangnya sudah terhitung diperiksa di sesi asal).
  if (QC_MODE_SESI === "penyelesaian") return qcSubmitPenyelesaian_();

  const idPO = QC_PO_TERPILIH ? QC_PO_TERPILIH.idPurchaseOrder : "";
  const operator = document.getElementById("qc-operator").value.trim();
  const idLine = (document.getElementById("qc-line") || {}).value || "";
  const qtyDiperiksa = Number(document.getElementById("qc-periksa").value) || 0;
  const qtyLolos = Number(document.getElementById("qc-lolos").value) || 0;
  // v180. Elemen bisa saja belum ada kalau template tertinggal satu rilis --
  // dalam kasus itu nilainya 0 dan perilakunya persis seperti v179.
  const qtyDiperbaiki = Math.max(Number((document.getElementById("qc-perbaiki") || {}).value) || 0, 0);
  const qtyDitahan = Math.max(Number((document.getElementById("qc-ditahan") || {}).value) || 0, 0);
  const qtyAfkir = Math.max(qtyDiperiksa - qtyLolos - qtyDitahan, 0);
  const qtyCacat = qtyAfkir + qtyDiperbaiki + qtyDitahan;   // cacat DITEMUKAN
  const detailCacat = qcKumpulkanDetailCacat_();
  const totalDetail = detailCacat.reduce(function (s, d) { return s + d.qty; }, 0);
  const lolosPerSize = qcKumpulkanLolosPerSize_();
  const totalSize = Object.keys(lolosPerSize).reduce(function (s, k) { return s + lolosPerSize[k]; }, 0);

  if (!idPO) return qcTampilkanError_("Pilih PO dari daftar (ketik lalu tap hasilnya) -- jangan dikosongkan.");
  if (!QC_TAHAP_DIPILIH) return qcTampilkanError_("Pilih tahap (Potong/Jahit/Finishing) dulu.");
  if (!QC_WARNA_DIPILIH) return qcTampilkanError_("Pilih warna dulu -- tanpa warna, qty lolos tidak bisa dihubungkan ke stok siap kirim.");
  // Line WAJIB di Jahit & Finishing, opsional di Potong -- cutting bukan line
  // jahit. Aturan yang sama ditegakkan backend, ini cuma supaya checker tahu
  // sebelum menekan simpan.
  if (QC_TAHAP_DIPILIH !== "Potong" && !idLine) {
    return qcTampilkanError_("Pilih line untuk tahap " + QC_TAHAP_DIPILIH + ".");
  }
  if (qtyDiperiksa <= 0) return qcTampilkanError_("Qty diperiksa harus lebih dari 0.");
  if (qtyLolos < 0 || qtyLolos > qtyDiperiksa) return qcTampilkanError_("Qty lolos tidak masuk akal (harus 0..Qty Diperiksa).");
  // Aturan yang sama ditegakkan backend; ini supaya checker tahu sebelum
  // menekan simpan, bukan sesudah.
  if (qtyDiperbaiki > qtyLolos) {
    return qcTampilkanError_("Qty diperbaiki (" + qtyDiperbaiki + ") tidak boleh lebih besar dari Qty Lolos (" +
      qtyLolos + "). Barang yang diperbaiki berakhir sebagai barang lolos.");
  }
  if (qtyLolos + qtyDitahan > qtyDiperiksa) {
    return qcTampilkanError_("Qty lolos (" + qtyLolos + ") + qty ditahan (" + qtyDitahan +
      ") melebihi qty diperiksa (" + qtyDiperiksa + "). Cek lagi angkanya.");
  }
  // v184: koreksi aktif wajib rinciannya pas -- server menolak juga, ini
  // supaya ketahuan sebelum tombol dipencet.
  const korKirim = qcKumpulkanKoreksi_(qtyAfkir);
  if (korKirim && korKirim.aktif && korKirim.totalSize !== qtyAfkir) {
    return qcTampilkanError_("Rincian size panel afkir (" + korKirim.totalSize +
      ") harus sama dengan afkir (" + qtyAfkir + "), atau matikan centang koreksi.");
  }
  if (qtyLolos > 0 && totalSize !== qtyLolos) {
    return qcTampilkanError_("Rincian qty lolos per size (" + totalSize + ") harus sama dengan Qty Lolos (" + qtyLolos + ").");
  }
  // v180: pembandingnya cacat DITEMUKAN (afkir + diperbaiki), bukan afkir saja.
  // Justru itu yang dicari: "jahitan miring 5 pcs, semuanya diperbaiki" adalah
  // temuan mutu yang berguna, dan sebelumnya tidak punya tempat sama sekali.
  if (qtyCacat > 0 && totalDetail !== qtyCacat) {
    return qcTampilkanError_("Total qty jenis cacat (" + totalDetail + ") harus sama dengan cacat ditemukan (" +
      qtyCacat + " = " + qtyAfkir + " afkir + " + qtyDiperbaiki + " diperbaiki). Cek lagi rincian jenis cacat.");
  }

  // Payloadnya disimpan utuh: jawaban "Potongan yang sama?" dikirim ulang dengan isian dan ID Permintaan yang sama (qcTanyaTidakJadi_).
  const isi = {
    idPurchaseOrder: idPO,
    tahap: QC_TAHAP_DIPILIH,
    idLine: idLine,
    operator: operator,
    brand: QC_WARNA_DIPILIH.brand || "",
    artikel: QC_WARNA_DIPILIH.artikel || "",
    style: QC_WARNA_DIPILIH.style || "",
    warna: QC_WARNA_DIPILIH.warna || "",
    idSetoran: QC_TAHAP_DIPILIH === "Finishing" ? (QC_SETORAN_DIPILIH || "") : "",   // v297, gs >= @329
    idPermintaan: qcIdPermintaan_(),   // v303, gs >= @336
    qtyDiperiksa: qtyDiperiksa,
    qtyLolos: qtyLolos,
    qtyDiperbaiki: qtyDiperbaiki,
    qtyDitahan: qtyDitahan,
    koreksiCutting: korKirim,
    lolosPerSize: lolosPerSize,
    detailCacat: detailCacat,
    catatan: document.getElementById("qc-catatan").value.trim(),
    keputusanOverride: document.getElementById("qc-keputusan-override").value || ""
  };
  if (korKirim && korKirim.aktif) korKirim.tidakJadi = "tanya";   // gs >= @540; server lama mengabaikannya dan langsung menyimpan
  qcTombolSimpan_(true);
  qcKirimSesi_(isi)
    .then(function (d) {
      qcTombolSimpan_(false);
      if (!d || !d.success) {
        qcTampilkanError_((d && d.error) || "Gagal menyimpan inspeksi. Coba lagi.");
        if (d && d.tanyaTidakJadi) qcTanyaTidakJadi_(isi, d.tanyaTidakJadi);
        return;
      }
      qcSesudahSimpan_(isi, d);
    })
    .catch(function (e) {
      qcTombolSimpan_(false);
      qcTampilkanError_(spPesanGalat_(e, "Simpan inspeksi"));
    });
}

function qcTombolSimpan_(sibuk) {
  const btn = document.getElementById("qc-submit-btn");
  btn.disabled = sibuk;
  btn.textContent = sibuk ? "Menyimpan..." : "Simpan inspeksi";
}
function qcKirimSesi_(isi) {
  return fetch(SP_API_URL, { method: "POST", body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "submitInspeksiQC", payload: isi }) })
    .then(function (r) { return r.json(); }, spTandaiJaringan_);
}

/* ---------- QC Potong: potongannya sudah dicatat tidak jadi dari line? (Femri 22 Des 2026, butuh gs >= @540) ----------
 * Line yang mengembalikan potongan bisa menjawab "Tidak bisa" dijahit lagi, dan potongan itu langsung keluar dari hitungan (setoran-tidak-jadi.js).
 * Kalau cacatnya dicatat lagi di sini dengan koreksi, hasil potongnya berkurang dua kali. Server yang memeriksa, dan balik bertanya (tanyaTidakJadi)
 * sebelum menulis apa pun. Peringatan saja: barang, warna, dan size yang sama belum tentu potongan yang sama, jadi orangnya yang menjawab.
 * isi = kiriman yang tadi; yang berubah hanya jawabannya. t = { pcs, sisa: afkir selebihnya, catatan: [{ namaLine, tanggal, jumlah, size, alasan }] }. */
function qcTanyaTidakJadi_(isi, t) {
  const pcs = Number(t.pcs) || 0, sisa = Number(t.sisa) || 0, semua = pdN_(pcs + sisa), N = pdNama_(isi.artikel, isi.style);
  let jawab = "";
  const el = rjdKartu_({ id: "qc-tj-kartu", judul: "Potongan yang sama?", utama: true, tombol: "Simpan", tidak: "Kembali ke form", diLuar: qcTampilkanError_,
    siapa: "<b>" + [N.nama + (N.gaya ? " " + N.gaya : ""), isi.warna].map(pdE_).join(" &#183; ") + "</b><br>" + pdE_(isi.idPurchaseOrder),
    ket: "Sudah dicatat tidak jadi waktu dikembalikan line, jadi sudah tidak dihitung lagi:",
    periksa: function () { return jawab ? "" : "Jawab dulu: potongan yang sama atau bukan?"; },
    kirim: function () {
      isi.koreksiCutting.tidakJadi = jawab;
      qcTombolSimpan_(true);
      return qcKirimSesi_(isi).then(function (d) {
        if (!d || !d.success) return (d && d.error) || "Gagal menyimpan inspeksi. Coba lagi.";
        qcSesudahSimpan_(isi, d);
        return true;
      }).catch(function (e) { return spPesanGalat_(e, "Simpan inspeksi"); }).then(function (hasil) { qcTombolSimpan_(false); return hasil; });
    } });
  qcTjKotak_(el, (t.catatan || []).map(function (x) {
    const line = pdT_(x.namaLine);
    return "<b>" + pdN_(x.jumlah) + " pcs</b> (" + fpKmsSizeTeks_(x.size || {}) + ")" + (line ? ", " + pdE_((/^line\s/i.test(line) ? "" : "Line ") + line) : "") + (pdTgl_(x.tanggal) ? ", " + pdTgl_(x.tanggal) : "") +
      "<br>" + pdE_(pdTjSebab_(x.alasan, ": "));
  }), sisa ? "Dari " + semua + " pcs yang diafkir sekarang, " + pdN_(pcs) + " pcs potongan itu juga?" : semua + " pcs yang diafkir sekarang potongan itu juga?",
    sisa ? "hasil potong dikurangi " + pdN_(sisa) + " pcs saja" : "hasil potong tidak dikurangi lagi", "hasil potong dikurangi " + semua + " pcs", function (j) { jawab = j; });
}
/** Isi kartu "Potongan yang sama?": catatan yang sudah ada (li = HTML per catatan), pertanyaannya, dan dua jawaban dengan akibatnya. pilih("sama" | "lain")
 * dipanggil tiap jawabannya ditekan. Dipakai form QC Potong di atas dan kartu setoran (pdTanyaQcPotong_, simpro-produksi.js): pertanyaannya satu, arahnya dua. */
function qcTjKotak_(el, li, tanya, akibatSama, akibatLain, pilih) {
  const kotak = document.createElement("div");
  kotak.className = "qc-tj";
  kotak.innerHTML = "<ul>" + li.map(function (x) { return "<li>" + x + "</li>"; }).join("") + '</ul><p class="qc-tj-tanya">' + tanya + '</p><div class="qc-tj-pilih">' +
    [["sama", "Ya, potongan itu", akibatSama], ["lain", "Bukan, potongan lain", akibatLain]].map(function (x) {
      return '<button aria-pressed="false" data-jawab="' + x[0] + '" type="button">' + x[1] + "<small>" + x[2] + "</small></button>";
    }).join("") + "</div>";
  kotak.addEventListener("click", function (e) {
    const b = e.target.closest("[data-jawab]");
    if (!b || (RJD_ML && RJD_ML.sibuk)) return;
    pilih(b.dataset.jawab);
    kotak.querySelectorAll("[data-jawab]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
    rjdMlPesan_("");
  });
  el.querySelector(".rjd-ml-aksi").insertAdjacentElement("beforebegin", kotak);
}

/** Sesudah server menyimpan sesinya. isi = payload yang dikirim, bukan isian yang sedang tampil: formnya dikosongkan di sini. */
function qcSesudahSimpan_(isi, d) {
  document.getElementById("qc-submit-error").classList.add("hidden");   // "Belum tersimpan" dari pertanyaan di atas
  const el = document.getElementById("qc-submit-sukses");
  // v183: cacat potong -> tombol "Buat re-cut". Konteks warna DIREKAM
  // SEBELUM qcResetForm_ menghapusnya -- tombolnya dipencet sesudah reset.
  const afkirPotong = (isi.tahap === "Potong" && d.qtyAfkir > 0) ? d.qtyAfkir : 0;
  if (afkirPotong) {
    window.QC_RECUT_SIAP = {
      idQC: d.idQC, afkir: afkirPotong,
      brand: isi.brand, artikel: isi.artikel, style: isi.style, warna: isi.warna
    };
    // v185: prefill TERPISAH untuk form Gelaran (buku kain). SP_RECUT_PENDING
    // hidup-mati bersama tombol "Buat re-cut" (buku baju); yang ini bertahan
    // sampai gelaran re-cut dengan ID ini tersimpan, urutan mana pun yang
    // dipilih kepala cutting.
    window.SP_RECUT_QC_GELARAN = { idQC: d.idQC, afkir: afkirPotong, po: isi.idPurchaseOrder, warna: isi.warna };
    // v184: laporkan nasib koreksinya -- gagal harus KELIHATAN, karena
    // artinya sheet perlu dibetulkan tangan.
    const kor = d.koreksiCutting;
    const sudah = Number(((kor && kor.sukses) ? kor : d).tidakDikurangi) || 0;   // pcs yang sudah dicatat tidak jadi waktu dikembalikan line
    const dijawab = /^(sama|lain)$/.test((isi.koreksiCutting || {}).tidakJadi || "");
    // kiriman ulang: jawabannya bisa sudah diganti, jadi yang disebut nasib kiriman yang tersimpan
    const infoKor = !kor ? (!d.duplikat ? "" : " Yang tersimpan kiriman sebelumnya, tidak dicatat dua kali." +
        (sudah ? " Di situ " + sudah + " pcs tidak dikurangi dari Hasil Potong: sudah tercatat tidak jadi waktu dikembalikan line." : dijawab ? " Di situ Hasil Potong dikurangi penuh." : ""))
      : (sudah ? (kor.totalDikurangkan > 0 ? " Hasil Potong dikurangi " + kor.totalDikurangkan + " pcs saja: " + sudah + " pcs"
          : " Hasil Potong tidak dikurangi lagi: " + sudah + " pcs ini") + " sudah tercatat tidak jadi waktu dikembalikan line."
        : kor.sukses ? " Hasil Potong dikurangi " + kor.totalDikurangkan + " pcs otomatis."
        : ' <b class="qc-kor-gagal">Koreksi Hasil Potong GAGAL: ' + rjdEscapeHtml_(kor.error || "") +
          " -- kurangi manual di SD Hasil Cutting.</b>");
    el.innerHTML = "Tersimpan (" + rjdEscapeHtml_(d.idQC) + ") -- " + rjdEscapeHtml_(d.keputusan) +
      ", defect rate " + d.defectRate + "%." + infoKor + (sudah ? " Kalau mau diganti:" : " <b>" + afkirPotong + " pcs afkir potong perlu diganti.</b>") +
      '<button class="qc-recut-btn" onclick="qcKeRecut_()" type="button">Buat re-cut ' + afkirPotong + ' pcs &#8594;</button>';
  } else {
    el.textContent = (d.duplikat ? "Sudah tersimpan sebelumnya (" : "Tersimpan (") + d.idQC + ") -- " + d.keputusan + ", defect rate " + d.defectRate + "%." +
      (d.duplikat ? " Permintaan ulang tidak dicatat dua kali." : "");
  }
  // v311 (AUDIT-QC Sesi QC-4 Q-3, gs >= @348): pagar LUNAK Jahit/Potong. Sesi TERSIMPAN, tapi
  // qty diperiksa melebihi potongan yang diterima line / hasil potong warna ini. Ditempel di teks
  // sukses DAN dialertkan -- angka ini masuk progres tahap yang dilihat klien, jadi tidak boleh
  // lewat tanpa dibaca checker.
  if (d.peringatan && d.peringatan.length) {
    el.innerHTML = el.innerHTML +
      ' <b class="qc-kor-gagal">PERIKSA LAGI: ' + rjdEscapeHtml_(d.peringatan.join(" ")) + '</b>';
    alert("Tersimpan, tapi periksa lagi:\n" + d.peringatan.join("\n"));
  }
  // v196: jenis cacat baru masuk master -> muncul di dropdown berikutnya.
  // Dikabarkan supaya checker tahu tidak perlu mengetik ulang lain kali,
  // dan supaya salah ketik ketahuan saat itu juga, bukan sebulan kemudian.
  if (d.jenisCacatBaru && d.jenisCacatBaru.length) {
    el.innerHTML = el.innerHTML +
      '<div class="qc-jenis-baru">Jenis cacat baru masuk daftar: <b>' +
      d.jenisCacatBaru.map(rjdEscapeHtml_).join(", ") +
      '</b> &#183; mulai sekarang ada di dropdown tahap ini.</div>';
    if (QC_MASTER && QC_MASTER.jenisCacatPerTahap && QC_MASTER.jenisCacatPerTahap[isi.tahap]) {
      d.jenisCacatBaru.forEach(function (j) {
        if (QC_MASTER.jenisCacatPerTahap[isi.tahap].indexOf(j) === -1) {
          QC_MASTER.jenisCacatPerTahap[isi.tahap].push(j);
        }
      });
      qcPastikanDatalistCacat_();
    }
  }
  el.classList.remove("hidden");
  qcResetForm_();
  QC_SETORAN_DIPILIH = "";
  spSesudahTulis_("qc");   // v312 (P7 PF-1): SP_PO/SP_RANTAI/SP_CUT ikut basi sesudah sesi QC
  qcMuatTersedia_();   // v297: angka per setoran/warna segar untuk sesi berikutnya (snapshot tidak boleh tampil sesudah tulis)
  // v310 (AUDIT-QC Sesi QC-3 Q-7): keranjang ditahan & ringkasan juga BASI sesudah sesi ini.
  // Dulu hanya jalur penyelesaian yang memanggil qcMuatDitahan_, jadi checker yang mencatat
  // "ditahan 5" tidak melihat spanduk keranjangnya sama sekali (sejak v301 warna tetap terpilih,
  // tidak ada pemicu ganti warna yang memuat ulang) lalu menyimpulkan keranjangnya kosong.
  // Tab Ringkasan pun menampilkan angka SEBELUM sesi barusan sampai halaman dimuat ulang.
  qcMuatDitahan_();
  QC_RINGKASAN_DIMUAT = false;
  // Operator baru yang barusan diketik ikut masuk daftar autocomplete
  // tanpa perlu refresh halaman -- kecil, tapi lumayan buat checker yang
  // input banyak PO berturut-turut dengan operator yang sama.
  if (QC_MASTER && QC_MASTER.daftarOperator && QC_MASTER.daftarOperator.indexOf(isi.operator) === -1) {
    QC_MASTER.daftarOperator.push(isi.operator);
    qcIsiDaftarOperator_();
  }
}

// ============ MODE B: RINGKASAN & DASHBOARD ============

function qcMuatRingkasan() {
  QC_RINGKASAN_DIMUAT = true;
  const wadah = document.getElementById("qc-ringkasan-isi");
  wadah.innerHTML = '<p style="font-size:12.5px;color:var(--ink-soft)">Memuat ringkasan...</p>';

  const urutMuat = spMuatMulai_("qcMuatRingkasan");   // v343 (PF-3)
  fetch(SP_API_URL, {
    method: "POST",
    body: JSON.stringify({
      idToken: SP_ID_TOKEN,
      action: "getRingkasanQC",
      payload: {
        periode: document.getElementById("qc-filter-periode").value,
        tahap: document.getElementById("qc-filter-tahap").value,
        cari: document.getElementById("qc-filter-cari").value.trim()
      }
    })
  })
    .then(function (r) { return r.json(); }, spTandaiJaringan_)
    .then(function (d) {
      if (spMuatBasi_("qcMuatRingkasan", urutMuat)) return;   // v343 (PF-3): jawaban basi
      if (!d || !d.success) {
        wadah.innerHTML = '<p style="font-size:12.5px;color:var(--thread)">' + rjdEscapeHtml_((d && d.error) || "Gagal memuat ringkasan.") + '</p>';
        return;
      }
      qcRenderRingkasan_(d);
    })
    .catch(function (e) {
      if (spMuatBasi_("qcMuatRingkasan", urutMuat)) return;   // v343 (PF-3): jawaban basi
      wadah.innerHTML = '<p style="font-size:12.5px;color:var(--thread)">' + spEsc_(spPesanGalat_(e, "Muat ringkasan QC")) + '</p>';
    });
}

/* v298: SESI QC PO AKTIF di tab Ringkasan -- rute getRiwayatInspeksiPO (sudah ada sejak v103,
 * belum pernah dipanggil halaman ini). Kolom Setoran = ID setoran yang diperiksa (gs >= @329);
 * sesi lama tanpa ID tampil "-". */
function qcMuatRiwayatPO_() {
  const isi = document.getElementById("qc-ringkasan-isi");
  if (!isi) return;
  let w = document.getElementById("qc-riwayat-po");
  if (!w) {
    w = document.createElement("div"); w.id = "qc-riwayat-po"; w.className = "qc-riwayat-po";
    isi.insertAdjacentElement("afterend", w);
  }
  const po = window.SP_PO_AKTIF || "";
  const judul = '<div class="qc-subjudul">Sesi QC ' + (po ? 'PO <b>' + rjdEscapeHtml_(po) + '</b>' : 'per PO') + '</div>';
  if (!po) { w.innerHTML = judul + '<div class="qc-kosong">Pilih PO di kartu atas untuk melihat sesi QC-nya.</div>'; return; }
  w.innerHTML = judul + '<div class="qc-kosong">Memuat sesi QC...</div>';
  fetch(SP_API_URL, { method: "POST", body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "getRiwayatInspeksiPO", idPurchaseOrder: po }) })
    .then(function (r) { return r.json(); }, spTandaiJaringan_)
    .then(function (d) {
      if (window.SP_PO_AKTIF !== po) return;   // PO sudah berganti saat jawaban tiba
      if (!d || !d.success) { w.innerHTML = judul + '<div class="qc-kosong">' + rjdEscapeHtml_((d && d.error) || "Gagal memuat sesi QC.") + '</div>'; return; }
      const riw = d.riwayat || [];
      if (!riw.length) { w.innerHTML = judul + '<div class="qc-kosong">Belum ada sesi QC untuk PO ini.</div>'; return; }
      w.innerHTML = judul + '<div class="qc-riwayat-gulir"><table class="qc-riwayat-tabel"><thead><tr><th>Tanggal</th><th>Tahap</th><th>Line</th><th>Warna</th><th>Setoran</th><th>Diperiksa</th><th>Lolos</th><th>Cacat</th><th>Keputusan</th></tr></thead><tbody>' +
        riw.map(function (x) {
          const namaLine = (typeof qcNamaLine_ === "function" && QC_MASTER) ? qcNamaLine_(x.idLine || "") : (x.idLine || "");
          return '<tr class="' + (x.qtyDiperiksa > 0 ? '' : 'qc-riwayat-penyelesaian') + '"><td>' + rjdEscapeHtml_(x.tanggal || "") + '</td><td>' + rjdEscapeHtml_(x.tahap || "") + '</td><td>' + rjdEscapeHtml_(namaLine || "-") + '</td>' +
            '<td>' + rjdEscapeHtml_(x.warna || "-") + '</td><td class="qc-riwayat-setoran">' + (x.idSetoran ? rjdEscapeHtml_(x.idSetoran) : '<span class="qc-riwayat-tanpa">-</span>') + '</td>' +
            '<td>' + x.qtyDiperiksa + '</td><td>' + x.qtyLolos + '</td><td>' + x.qtyCacat + (x.qtyDitahan ? ' <small>(ditahan ' + x.qtyDitahan + ')</small>' : '') + '</td><td>' + rjdEscapeHtml_(x.keputusan || "") + '</td></tr>';
        }).join("") + '</tbody></table></div>';
    })
    .catch(function (e) { if (window.SP_PO_AKTIF === po) w.innerHTML = judul + '<div class="qc-kosong">' + spEsc_(spPesanGalat_(e, "Muat riwayat QC")) + '</div>'; });
}

function qcKelasBar_(rate) {
  if (rate <= 3) return "ok";
  if (rate <= 7) return "warn";
  return "bahaya";
}

function qcRenderRingkasan_(d) {
  const wadah = document.getElementById("qc-ringkasan-isi");

  if (!d.totalDiperiksa) {
    wadah.innerHTML = '<div class="qc-kosong">Belum ada data inspeksi untuk filter ini.</div>';
    return;
  }

  const kartu =
    '<div class="qc-kartu-grid">' +
    '<div class="qc-kartu"><div class="qc-kartu-label">Defect rate keseluruhan</div>' +
    '<div class="qc-kartu-angka' + (d.defectRateKeseluruhan > 7 ? ' bahaya' : '') + '">' + d.defectRateKeseluruhan + '%</div></div>' +
    '<div class="qc-kartu"><div class="qc-kartu-label">First pass yield</div>' +
    '<div class="qc-kartu-angka">' + d.firstPassYield + '%</div></div>' +
    '<div class="qc-kartu"><div class="qc-kartu-label">PO reject terbanyak</div>' +
    '<div class="qc-kartu-angka" style="font-size:15px">' + rjdEscapeHtml_(d.poRejectTerbanyak || "-") + '</div></div>' +
    '<div class="qc-kartu"><div class="qc-kartu-label">Jenis cacat dominan</div>' +
    '<div class="qc-kartu-angka" style="font-size:15px">' + rjdEscapeHtml_(d.jenisCacatDominan || "-") + '</div></div>' +
    '</div>';

  const barTahap =
    '<div class="qc-subjudul">Defect rate per tahap</div>' +
    '<div class="qc-bar-list">' +
    d.perTahap.map(function (t) {
      const kelas = qcKelasBar_(t.defectRate);
      return '<div class="qc-bar-row">' +
        '<span class="qc-bar-label">' + rjdEscapeHtml_(t.tahap) + '</span>' +
        '<div class="qc-bar-track"><div class="qc-bar-fill ' + kelas + '" style="width:' + Math.min(t.defectRate * 4, 100) + '%"></div></div>' +
        '<span class="qc-bar-angka">' + t.defectRate + '%</span></div>';
    }).join("") +
    '</div>';

  const perOperator = d.perOperator.length
    ? '<table class="qc-operator-tabel">' + d.perOperator.map(function (o) {
      const kelas = qcKelasBar_(o.defectRate);
      return '<tr><td>' + rjdEscapeHtml_(o.operator) + '</td>' +
        '<td><span class="qc-operator-mini-bar"><span class="qc-operator-mini-fill ' + kelas + '" style="width:' + Math.min(o.defectRate * 4, 100) + '%"></span></span></td>' +
        '<td>' + o.defectRate + '%</td></tr>';
    }).join("") + '</table>'
    : '<div class="qc-kosong">Belum ada data.</div>';

  const jenisCacat = d.topJenisCacat.length
    ? '<div class="qc-jenis-list">' + d.topJenisCacat.map(function (j) {
      return '<div class="qc-jenis-row"><span>' + rjdEscapeHtml_(j.jenis) + '</span><span>' + j.jumlah + 'x</span></div>';
    }).join("") + '</div>'
    : '<div class="qc-kosong">Belum ada data.</div>';

  wadah.innerHTML = kartu + barTahap +
    '<div class="qc-dua-kolom">' +
    '<div><div class="qc-subjudul">Defect rate per operator</div>' + perOperator + '</div>' +
    '<div><div class="qc-subjudul">Top jenis cacat</div>' + jenisCacat + '</div>' +
    '</div>';
}

/* Init navigasi dua tingkat (v110): render bar dengan fase Cutting > Gelaran
   aktif -- meniru keadaan awal lama (tombol Gelaran ber-class active dari
   HTML). SENGAJA tidak memanggil spSwitchTab di sini: dulu pun panel awal
   tampil tanpa loader terpicu; loader jalan saat interaksi pertama. */
(function spInitDuaTingkat_() {
  const mulai = function () {
    if (!document.getElementById("sp-tabs")) return;
    // v162: pembuka halaman = ORDERAN. Nilai lama ("cutting"/"gelar") lahir
    // sebelum tab Orderan ada, waktu satu-satunya isi halaman ini memang
    // form kerja. Sekarang membuka di form kosong berarti pertanyaan pertama
    // orang -- "ada pekerjaan apa" -- justru tidak terjawab di layar pertama.
    if (window.SP_FASE === undefined) window.SP_FASE = "orderan";
    if (window.SP_TAB === undefined) window.SP_TAB = typeof pdBuka_ === "function" ? "pdkerja" : "orderan";
    window.SP_BAGIAN_SEMUA = (window.SP_BAGIAN_SEMUA === undefined)
      ? true : window.SP_BAGIAN_SEMUA;
    spRenderFase_();
    spRenderSub_();
    // v163: panel awal DIISI di sini, tidak menunggu klik.
    //
    // Komentar lama di atas menyatakan spSwitchTab sengaja tidak dipanggil --
    // dan itu benar SELAMA panel awal berupa form statis yang markupnya sudah
    // ada di template (dulu: Gelaran). Panel Orderan dirender JS, jadi tanpa
    // pemanggilan ini ia tetap kosong sampai orang mengklik subtabnya, dan
    // kartu Pilih PO ikut tertinggal tampil karena spSwitchTab juga yang
    // mengaturnya.
    //
    // Aman dipanggil di sini: tab orderan cuma membaca memori, tidak menembak
    // server. Kalau daftarnya belum tiba, panel menampilkan keadaan itu apa
    // adanya dan dirender ulang begitu datanya masuk (lihat spMuatDaftarPO).
    spSwitchTab(window.SP_TAB);
    // v339: tandai bahwa subtab ini pilihan OTOMATIS, bukan klik orang.
    // Pendaratan di spTerapkanBagian_ memakainya untuk memutuskan boleh atau
    // tidaknya menimpanya begitu jawaban peran datang.
    window.SP_TAB_AWAL_OTOMATIS = window.SP_TAB;
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mulai);
  } else { mulai(); }
})();

/* ============================================================
   APPROVAL SAMPEL & STOK SIAP KIRIM (v115)
   ============================================================
   Dua subtab baru sesuai cetak biru IA. Keduanya memakai kartu PO
   BERSAMA (SP_PO_AKTIF), cangkang panel kosong di template, dan
   backend yang sudah terpasang lebih dulu (approval-sampel.gs,
   stok-siap-kirim.gs). Gaya field mewarisi restyle v95 otomatis
   karena panel ber-id sp-panel-*. */

let APS_STATUS = null;       // hasil getStatusApprovalSampel PO aktif
let APS_ITEM_PO = null;      // daftar item unik PO aktif (dari rincian cutting)
let APS_JENIS = "Kirim";

function spMuatApproval_() {
  const panel = document.getElementById("sp-panel-approval");
  if (!panel) return;
  const po = window.SP_PO_AKTIF || "";
  if (!po) {
    panel.innerHTML = '<div class="sp-card"><h3 class="sp-judul">Approval Sampel</h3>' +
      '<p class="sp-info">Pilih Purchase Order dulu lewat kartu di atas.</p></div>';
    return;
  }
  panel.innerHTML = '<div class="sp-card">' + spMuatHtml_("Memuat approval sampel...") + '</div>';
  const urutMuat = spMuatMulai_("spMuatApproval_");   // v343 (PF-3)
  Promise.all([
    fetch(SP_API_URL, { method: "POST", body: JSON.stringify({
      idToken: SP_ID_TOKEN, action: "getPOUntukCutting", idPurchaseOrder: po }) })
      .then(function (r) { return r.json(); }, spTandaiJaringan_),
    fetch(SP_API_URL, { method: "POST", body: JSON.stringify({
      idToken: SP_ID_TOKEN, action: "getStatusApprovalSampel", idPurchaseOrder: po }) })
      .then(function (r) { return r.json(); }, spTandaiJaringan_)
  ]).then(function (hasil) {
    if (spMuatBasi_("spMuatApproval_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    const rincian = hasil[0], status = hasil[1];
    if (rincian.error || status.error) {
      panel.innerHTML = '<div class="sp-card"><p class="sp-pesan sp-galat">' +
        rjdEscapeHtml_(rincian.error || status.error) + '</p></div>';
      return;
    }
    const lihat = {}; APS_ITEM_PO = [];
    (rincian.baris || []).forEach(function (b) {
      const k = [b.brand || "", b.artikel || "", b.style || ""].join("||");
      if (lihat[k]) return;
      lihat[k] = true;
      APS_ITEM_PO.push({ brand: b.brand || "", artikel: b.artikel || "", style: b.style || "" });
    });
    APS_STATUS = status;
    spRenderApproval_();
  }).catch(function (e) {
    if (spMuatBasi_("spMuatApproval_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    panel.innerHTML = '<div class="sp-card"><p class="sp-pesan sp-galat">' + spEsc_(spPesanGalat_(e, "Muat approval")) + '</p></div>';
  });
}

function spRenderApproval_() {
  const panel = document.getElementById("sp-panel-approval");
  if (!panel) return;
  // v312 (AUDIT-PRODUKSI Sesi P7 PF-6): menekan Kirim/Revisi/ACC merender ulang panel ini, dan dulu
  // kotak catatan lahir kosong -- poin revisi yang sudah diketik panjang hilang, lalu "Revisi wajib
  // catatan" menolak; orang akhirnya memilih ACC supaya tersimpan. Nilainya dibawa lewat render.
  const catatanLama = (document.getElementById("aps-catatan") || {}).value || "";
  const jenisBtn = ["Kirim", "Revisi", "ACC"].map(function (j) {
    const aktif = j === APS_JENIS;
    return '<button type="button" class="sp-btn-kecil" data-jenis="' + spEsc_(j) +
      '" onclick="apsPilihJenis_(this.dataset.jenis)" ' +
      'style="flex:1;padding:12px 0;' + (aktif
        ? 'background:var(--navy);color:var(--cream);border-color:var(--navy);'
        : '') + '">' + j + '</button>';
  }).join("");

  let html = '<div class="sp-card"><h3 class="sp-judul">Catat Kejadian Approval</h3>' +
    '<p class="sp-info">Satu baris per kejadian: <b>Kirim</b> sampel ke klien, klien minta <b>Revisi</b> (wajib catatan), atau <b>ACC</b>. Ronde &amp; status dihitung dari riwayat &#8212; tidak ada yang diedit.</p>' +
    '<div class="sp-grid3">' +
    '<label>Item (artikel &#183; style)<select id="aps-item">' +
      APS_ITEM_PO.map(function (it, i) {
        return '<option value="' + i + '">' + rjdEscapeHtml_(
          [it.artikel, it.style].filter(Boolean).join(" \u00b7 ") || "(tanpa nama)") + '</option>';
      }).join("") + '</select></label>' +
    '<label>Tanggal<input id="aps-tanggal" type="date" value="' +
      spHariIniLokal_() + '"/></label>' +
    '</div>' +
    '<div class="sp-lbl">Jenis kejadian</div>' +
    '<div style="display:flex;gap:8px">' + jenisBtn + '</div>' +
    '<div class="sp-grid3" style="margin-top:12px"><label style="grid-column:1/-1">Catatan' +
      '<input id="aps-catatan" placeholder="wajib diisi untuk Revisi &#8212; poin revisinya apa" type="text" value="' +
      rjdEscapeHtml_(catatanLama) + '"/></label></div>' +
    '<button class="sp-simpan-btn" id="aps-simpan" onclick="apsSimpan_()" style="width:100%;margin-top:14px" type="button">Simpan Kejadian</button>' +
    '</div>';

  html += '<div class="sp-card"><h3 class="sp-judul">Status per Item</h3>';
  const item = (APS_STATUS && APS_STATUS.item) || [];
  if (!item.length) {
    html += '<p class="sp-info">Belum ada kejadian approval untuk PO ini.</p>';
  } else {
    html += item.map(function (it) {
      const rantai = it.kejadian.map(function (k) {
        return '<span title="' + rjdEscapeHtml_(k.tanggal + (k.catatan ? " \u2014 " + k.catatan : "")) + '">' +
          rjdEscapeHtml_(k.jenis) + '</span>';
      }).join(' <span style="color:var(--ink-soft)">&#8594;</span> ');
      return '<div style="padding:12px 0;border-bottom:1px dashed var(--line,#E5E0D6)">' +
        '<b>' + rjdEscapeHtml_([it.artikel, it.style].filter(Boolean).join(" \u00b7 ")) + '</b>' +
        ' <span style="font-weight:700;color:' + (it.acc ? 'var(--emerald,#2D8A5F)' : 'var(--gold,#C8964A)') + '">' +
          rjdEscapeHtml_(it.status) + '</span>' +
        '<div class="sp-sub" style="margin-top:4px">' + rantai +
        (it.catatanTerakhir ? ' &#183; <i>' + rjdEscapeHtml_(it.catatanTerakhir) + '</i>' : '') + '</div></div>';
    }).join("");
  }
  html += '</div>';
  panel.innerHTML = html;
}

function apsPilihJenis_(j) { APS_JENIS = j; spRenderApproval_(); }

function apsSimpan_() {
  const it = APS_ITEM_PO[Number((document.getElementById("aps-item") || {}).value) || 0];
  if (!it) { alert("Pilih item dulu."); return; }
  const catatan = (document.getElementById("aps-catatan") || {}).value || "";
  if (APS_JENIS === "Revisi" && !catatan.trim()) {
    alert("Kejadian Revisi wajib membawa catatan \u2014 poin revisinya apa.");
    return;
  }
  const btn = document.getElementById("aps-simpan");
  if (btn) { btn.disabled = true; btn.textContent = "Menyimpan..."; }
  const isiAps = {
    idToken: SP_ID_TOKEN, action: "catatApprovalSampel",
    idPurchaseOrder: window.SP_PO_AKTIF,
    brand: it.brand, artikel: it.artikel, style: it.style,
    jenis: APS_JENIS, catatan: catatan,
    tanggal: (document.getElementById("aps-tanggal") || {}).value || ""
  };
  // @P18-A: medan approval dikirim di TINGKAT ATAS body (rutenya meneruskan body utuh), kuncinya ikut di sana.
  // Tanpa kunci, 'Kirim' yang dikirim ulang menaikkan ronde (1 -> 2) dan 'ACC' ulang ditolak "respon hanya sah setelah Kirim".
  isiAps.idPermintaan = rjdKunciIsian_("approval", [window.SP_PO_AKTIF, it.brand, it.artikel, it.style, APS_JENIS, catatan, isiAps.tanggal]);
  fetch(SP_API_URL, { method: "POST", body: JSON.stringify(isiAps) })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    rjdKunciLepas_("approval");
    if (d.error) { alert(d.error); if (btn) { btn.disabled = false; btn.textContent = "Simpan Kejadian"; } return; }
    alert((d.sudahTercatat ? "SUDAH tercatat sebelumnya (kiriman tadi tidak dicatat dua kali): " : "Tercatat: ") +
      d.jenis + " (ronde " + d.ronde + ").");
    spMuatApproval_();     // muat ulang status -- kerangka dirender ulang, aman
  })
  .catch(function (e) {
    alert(spPesanGalatTulis_(e, "kejadian approval ini"));   // @P18-A
    if (btn) { btn.disabled = false; btn.textContent = "Simpan Kejadian"; }
  });
}

// ============ TERKIRIM (v124) ============
// Tampilan agregat SURAT JALAN untuk PO aktif -- data yang sama yang
// dipakai mesin stok sebagai pengurang, kini disajikan sebagai daftar.
// Satu rute (getStokSiapKirim), dua subtab: tidak ada buku kedua.

function spMuatTerkirim_() {
  const panel = document.getElementById("sp-panel-terkirim");
  if (!panel) return;
  const po = window.SP_PO_AKTIF || "";
  if (!po) {
    panel.innerHTML = '<div class="sp-card"><h3 class="sp-judul">Terkirim</h3>' +
      '<p class="sp-info">Pilih Purchase Order dulu lewat kartu di atas.</p></div>';
    return;
  }
  panel.innerHTML = '<div class="sp-card">' + spMuatHtml_("Memuat daftar kiriman...") + '</div>';
  const urutMuat = spMuatMulai_("spMuatTerkirim_");   // v343 (PF-3)
  fetch(SP_API_URL, { method: "POST", body: JSON.stringify({
    idToken: SP_ID_TOKEN, action: "getStokSiapKirim", idPurchaseOrder: po }) })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (spMuatBasi_("spMuatTerkirim_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    if (d.error) {
      panel.innerHTML = '<div class="sp-card"><p class="sp-pesan sp-galat">' + rjdEscapeHtml_(d.error) + '</p></div>';
      return;
    }
    const daftar = d.pengiriman || [];
    // v125: tampilan utama = TABEL agregat per item-warna x size -- struktur
    // yang sama persis dengan Stok Siap Kirim (permintaan Femri); daftar
    // surat jalan turun jadi kartu kedua. Datanya sudah ada di d.baris
    // (kolom terkirim per size) -- nol fetch tambahan.
    let html = '<div class="sp-card"><h3 class="sp-judul">Terkirim</h3>' +
      '<p class="sp-info">Agregat semua surat jalan PO ini (yang batal tidak dihitung). Total terkirim <b>' +
      (d.totalTerkirim || 0) + ' pcs</b> dari lolos QC <b>' + (d.totalLolos || 0) + ' pcs</b>. ' +
      '<button class="sp-btn-kecil" onclick="spMuatTerkirim_()" type="button">Segarkan</button></p>';

    const barisKirim = (d.baris || []).filter(function (b) { return (b.totalTerkirim || 0) > 0; });
    if (!barisKirim.length && !daftar.length) {
      html += '<p class="sp-info">Belum ada surat jalan untuk PO ini.</p></div>';
      panel.innerHTML = html;
      return;
    }
    const sz = d.sizeKolom || [];
    html += '<div class="sp-tabelwrap"><table class="sp-tabel sp-tabel-kartu"><thead><tr>' +
      '<th>Item &#183; Warna</th>' +
      sz.map(function (s) { return '<th>' + rjdEscapeHtml_(s) + '</th>'; }).join("") +
      '<th>Terkirim</th></tr></thead><tbody>' +
      barisKirim.map(function (b) {
        return '<tr>' +
          '<td data-label="Item"><b>' + rjdEscapeHtml_([b.artikel, b.style].filter(Boolean).join(" \u00b7 ")) + '</b>' +
            '<div class="sp-sub">' + rjdEscapeHtml_(b.warna || "-") +
            ' &#183; lolos ' + b.totalLolos + ' &#183; siap ' + b.totalSiap + '</div></td>' +
          sz.map(function (s) {
            const n = (b.terkirim && b.terkirim[s] !== undefined) ? b.terkirim[s] : "";
            return '<td data-label="' + rjdEscapeHtml_(s) + '">' + (n === "" ? "-" : n) + '</td>';
          }).join("") +
          '<td data-label="Terkirim"><b>' + b.totalTerkirim + '</b></td></tr>';
      }).join("") +
      '</tbody></table></div></div>';

    html += '<div class="sp-card"><h3 class="sp-judul">Daftar Surat Jalan</h3>';
    if (!daftar.length) html += '<p class="sp-info">Belum ada surat jalan untuk PO ini.</p>';
    html += daftar.map(function (p) {
      // v126: rincian dikelompokkan per item-warna -- nama item SEKALI,
      // size jadi chip ringkas, subtotal di kanan. Sebelumnya nama item
      // diulang untuk tiap size dan jadi tembok teks tak terbaca.
      const grup = {}, urut = [];
      (p.baris || []).forEach(function (b) {
        const k = [b.artikel, b.style, b.warna].join("||");
        if (!grup[k]) {
          grup[k] = { item: [b.artikel, b.style].filter(Boolean).join(" \u00b7 "),
            warna: b.warna || "-", sizeQty: {}, total: 0 };
          urut.push(k);
        }
        grup[k].sizeQty[b.size] = (grup[k].sizeQty[b.size] || 0) + b.jumlah;
        grup[k].total += b.jumlah;
      });
      // v127: rincian per surat jalan memakai TABEL berstruktur identik
      // dengan Stok Siap Kirim & Terkirim -- satu bahasa untuk seluruh fase.
      const barisGrup = '<div class="sp-tabelwrap"><table class="sp-tabel sp-tabel-kartu"><thead><tr>' +
        '<th>Item &#183; Warna</th>' +
        sz.map(function (s) { return '<th>' + rjdEscapeHtml_(s) + '</th>'; }).join("") +
        '<th>Total</th></tr></thead><tbody>' +
        urut.map(function (k) {
          const g = grup[k];
          return '<tr>' +
            '<td data-label="Item"><b>' + rjdEscapeHtml_(g.item) + '</b>' +
              '<div class="sp-sub">' + rjdEscapeHtml_(g.warna) + '</div></td>' +
            sz.map(function (s) {
              const n = g.sizeQty[s];
              return '<td data-label="' + rjdEscapeHtml_(s) + '">' + (n === undefined ? "-" : n) + '</td>';
            }).join("") +
            '<td data-label="Total"><b>' + g.total + '</b></td></tr>';
        }).join("") +
        '</tbody></table></div>';
      return '<div style="padding:14px 0 8px;border-bottom:2px solid var(--line,#E5E0D6)">' +
        '<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:6px">' +
          '<div><b>' + rjdEscapeHtml_(p.tanggal || "-") + '</b>' +
            (p.metode ? ' &#183; ' + rjdEscapeHtml_(p.metode) : '') +
            (p.jenis ? ' &#183; ' + rjdEscapeHtml_(p.jenis) : '') +
            (p.noResi ? '<div class="sp-sub">Resi: ' + rjdEscapeHtml_(p.noResi) + '</div>' : '') +
          '</div>' +
          '<div style="font-family:\'IBM Plex Mono\',monospace;font-weight:700">' + p.total + ' pcs</div>' +
        '</div>' + barisGrup +
      '</div>';
    }).join("");
    html += '</div>';
    panel.innerHTML = html;
  })
  .catch(function (e) {
    if (spMuatBasi_("spMuatTerkirim_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    panel.innerHTML = '<div class="sp-card"><p class="sp-pesan sp-galat">' + spEsc_(spPesanGalat_(e, "Muat terkirim")) + '</p></div>';
  });
}

// ============ STOK SIAP KIRIM ============

function spMuatStok_() {
  const panel = document.getElementById("sp-panel-stok");
  if (!panel) return;
  const po = window.SP_PO_AKTIF || "";
  if (!po) {
    panel.innerHTML = '<div class="sp-card"><h3 class="sp-judul">Stok Siap Kirim</h3>' +
      '<p class="sp-info">Pilih Purchase Order dulu lewat kartu di atas.</p></div>';
    return;
  }
  panel.innerHTML = '<div class="sp-card"><p class="sp-info">Menghitung stok siap kirim...</p></div>';
  const urutMuat = spMuatMulai_("spMuatStok_");   // v343 (PF-3)
  fetch(SP_API_URL, { method: "POST", body: JSON.stringify({
    idToken: SP_ID_TOKEN, action: "getStokSiapKirim", idPurchaseOrder: po }) })
  .then(function (r) { return r.json(); }, spTandaiJaringan_)
  .then(function (d) {
    if (spMuatBasi_("spMuatStok_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    if (d.error) {
      panel.innerHTML = '<div class="sp-card"><p class="sp-pesan sp-galat">' + rjdEscapeHtml_(d.error) + '</p></div>';
      return;
    }
    let html = '<div class="sp-card"><h3 class="sp-judul">Stok Siap Kirim</h3>' +
      '<p class="sp-info"><b>Siap = lolos QC Finishing &#8722; terkirim.</b> Nol input baru: angka ini turunan dari QC dan Surat Jalan. ' +
      'Angka MINUS berarti ada barang terkirim yang lolos QC-nya belum dicatat &#8212; sinyal disiplin QC, sengaja tidak disembunyikan. ' +
      '<button class="sp-btn-kecil" onclick="spMuatStok_()" type="button">Segarkan</button></p>';
    if (!(d.baris || []).length) {
      html += '<p class="sp-info">Belum ada QC tahap Finishing untuk PO ini &#8212; stok siap kirim lahir dari sana. ' +
        'Catat inspeksi Finishing di tab <b>Finishing &#8250; QC</b> dulu.</p></div>';
      panel.innerHTML = html;
      return;
    }
    const sz = d.sizeKolom || [];
    html += '<div class="sp-tabelwrap"><table class="sp-tabel sp-tabel-kartu"><thead><tr>' +
      '<th>Item &#183; Warna</th>' +
      sz.map(function (s) { return '<th>' + rjdEscapeHtml_(s) + '</th>'; }).join("") +
      '<th>Siap</th></tr></thead><tbody>' +
      d.baris.map(function (b) {
        return '<tr>' +
          '<td data-label="Item"><b>' + rjdEscapeHtml_([b.artikel, b.style].filter(Boolean).join(" \u00b7 ")) + '</b>' +
            '<div class="sp-sub">' + rjdEscapeHtml_(b.warna || "-") +
            ' &#183; lolos ' + b.totalLolos + ' &#183; terkirim ' + b.totalTerkirim +
            // 15 Des 2026 (gs btj.js): selisih lolos - terkirim - siap = yang lolos QC tapi ternyata tidak jadi
            (b.totalLolos - b.totalTerkirim - b.totalSiap > 0 ? ' &#183; BTJ ' + (b.totalLolos - b.totalTerkirim - b.totalSiap) : '') + '</div></td>' +
          sz.map(function (s) {
            const n = (b.siap && b.siap[s] !== undefined) ? b.siap[s] : "";
            return '<td data-label="' + rjdEscapeHtml_(s) + '"' +
              (n !== "" && n < 0 ? ' style="color:#8F2C22;font-weight:700"' : '') + '>' +
              (n === "" ? "-" : n) + '</td>';
          }).join("") +
          '<td data-label="Siap"><b' + (b.totalSiap < 0 ? ' style="color:#8F2C22"' : '') + '>' +
            b.totalSiap + '</b></td></tr>';
      }).join("") +
      '</tbody></table></div>' +
      '<p class="sp-info" style="margin-top:10px">Total: lolos <b>' + d.totalLolos +
      '</b> &#183; terkirim <b>' + d.totalTerkirim + '</b> &#183; siap kirim <b>' + d.totalSiap + '</b> pcs.</p>' +
      // v169: JEMBATAN ke halaman Surat Jalan, PO sudah terbawa.
      //
      // DI BAWAH daftar, bukan di atasnya. v168 menaruhnya sesudah paragraf
      // pengantar -- yang secara kode terlihat seperti "akhir kepala panel",
      // tapi di layar jadi tombol besar yang menghalangi angka stoknya.
      // Urutan membaca di tab ini: lihat angka, putuskan apa yang dikirim,
      // BARU buat surat jalan. Tombol di atas membalik urutan itu.
      //
      // Posisinya kini sama dengan tombol aksi di fase Loading -- satu
      // kebiasaan untuk seluruh halaman: aksi utama selalu di bawah isinya.
      '<div class="sp-stok-jembatan">' +
        '<a class="sp-tautan-kotak" href="/p/pengiriman.html?po=' +
          encodeURIComponent(po) + '" target="_blank" rel="noopener">' +
          'Buat Surat Jalan untuk PO ini &#8250;</a>' +
        '<span class="sp-stok-jembatan-ket">Terbuka di tab baru, PO sudah terpilih di sana.</span>' +
      '</div></div>';
    panel.innerHTML = html;
  })
  .catch(function (e) {
    if (spMuatBasi_("spMuatStok_", urutMuat)) return;   // v343 (PF-3): jawaban basi
    panel.innerHTML = '<div class="sp-card"><p class="sp-pesan sp-galat">' + spEsc_(spPesanGalat_(e, "Muat stok")) + '</p></div>';
  });
}

/* ============================================================
   PENJAGA SESI KEDALUWARSA -- DIPINDAH (v141)
   ============================================================
   Blok v123 yang dulu di sini (sadap fetch SP_API_URL + layar "sesi
   berakhir") NAIK ke simpro-global.js supaya SEMUA halaman terlindungi,
   bukan cuma SPK. Jangan pasang ulang di sini: dua penyadap fetch =
   fetch terbungkus dua kali. window.rjdSesiHabis_ tetap tersedia --
   sekarang dari global. */

/* ============================================================================
 * ROADMAP-ERP Tahap 2 sub-rilis C (v380) -- FASE "BELI" DI HALAMAN PRODUKSI: permintaan beli (siapa pun) dan
 * terima barang (bagian gudang; server menegakkan BAGIAN_PER_AKSI, di sini cuma gembok). Nol rupiah: rute
 * getPembelianLantai (gs @414) membuang harga/PPN/estimasi -- halaman produksi tetap halaman BARANG (v156).
 * Panel dibuat JS (spPanelBeli_), pola panel master v379; jawaban yang disusul dibuang (PF-3).
 * Satu idPermintaan per ISIAN (rjdKunciIsian_, P18-A): kiriman ulang isian yang sama dijawab sudahTercatat.
 * ========================================================================== */
// (SP_BELI_TAB & keadaan SP_BELI dideklarasikan di ATAS berkas, di sebelah SP_MASTER_TAB: spSwitchTab membacanya saat
//  berkas dimuat, dan const di ujung berkas masih di zona mati -- terukur jalan126 "Cannot access before initialization".)

function spPanelBeli_() {
  let p = document.getElementById("sp-panel-beli");
  if (p) return p;
  const semua = document.querySelectorAll("[id^='sp-panel-']"), akhir = semua[semua.length - 1];
  if (!akhir || !akhir.parentNode) return null;
  p = document.createElement("div"); p.id = "sp-panel-beli"; p.className = "hidden";
  p.innerHTML = '<div class="sp-card"><h3 class="sp-judul" id="sp-beli-judul">Pembelian</h3><div id="sp-beli-isi"></div></div>';
  akhir.parentNode.insertBefore(p, akhir.nextSibling);
  return p;
}
function spMuatBeli_(tab, paksa) {
  if (!SP_BELI_TAB[tab] || !spPanelBeli_()) return;
  if (tab === "gudang") { spMuatGudang_(paksa); return; }   // v381: rute & keadaan sendiri (getStokLantai)
  if (tab === "mrp") { spMuatMRP_(paksa); return; }        // v387: Tahap 7B kebutuhan bahan (getKebutuhanBahan)
  const judul = document.getElementById("sp-beli-judul"); if (judul) judul.textContent = tab === "terima" ? "Terima barang" : "Permintaan beli";
  if (SP_BELI && !paksa) { spBeliRender_(); return; }
  if (SP_BELI_STATUS === "memuat" && !paksa) { spBeliRender_(); return; }   // subtab diklik lagi saat masih memuat: satu fetch saja
  const urut = ++SP_BELI_URUT;
  SP_BELI_STATUS = "memuat"; spBeliRender_();
  fetch(SP_API_URL, { method: "POST", body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "getPembelianLantai" }) })
    .then(function (r) { return r.text(); })
    .then(function (teks) {
      let d; try { d = JSON.parse(teks); } catch (e) { throw new Error("Jawaban server tidak terbaca: " + String(teks || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 60)); }
      if (!d || !d.success) throw new Error((d && d.error) || "Permintaan ditolak server.");
      if (urut !== SP_BELI_URUT) return;
      SP_BELI = d; SP_BELI_STATUS = ""; spBeliRender_();
    })
    .catch(function (e) {
      if (urut !== SP_BELI_URUT) return;
      SP_BELI_STATUS = /Failed to fetch|NetworkError|jaringan/i.test(String(e && e.message || e)) ? "Data pembelian tidak sampai ke server -- sambungan terputus di tengah jalan. Coba lagi." : "Gagal memuat: " + String((e && e.message) || e);
      spBeliRender_();
    });
}
function spBeliE_(s) { return rjdEscapeHtml_(s === null || s === undefined ? "" : String(s)); }
function spBeliHariIni_() { return typeof spHariIniLokal_ === "function" ? spHariIniLokal_() : new Date().toISOString().slice(0, 10); }
function spBeliBolehTerima_() { return window.SP_BAGIAN_SEMUA !== false || (window.SP_BAGIAN || []).indexOf("gudang") !== -1; }

function spBeliRender_() {
  const W = document.getElementById("sp-beli-isi"); if (!W) return;
  const tab = window.SP_TAB;
  if (SP_BELI_STATUS) {
    const memuat = SP_BELI_STATUS === "memuat";
    W.innerHTML = '<p class="sp-info' + (memuat ? '' : ' rjd-beli-galat') + '">' + spBeliE_(memuat ? "Memuat data pembelian..." : SP_BELI_STATUS) + '</p>' +
      (memuat ? '' : '<button type="button" class="sp-btn" onclick="spMuatBeli_(window.SP_TAB, true)">Coba lagi</button>');
    return;
  }
  if (!SP_BELI) { W.innerHTML = ""; return; }
  W.innerHTML = tab === "terima" ? spBeliHtmlTerima_() : spBeliHtmlPB_();
  if (tab === "terima") spBeliGantiSumber_();
  // Pesan sukses/gagal dipasang LAGI sesudah render: sukses simpan memuat ulang daftar, dan render ulang menimpa panel --
  // tanpa ini "Tercatat PB-..." hilang tepat saat orang ingin membacanya (terukur jalan126).
  Object.keys(SP_BELI_PESAN).forEach(function (id) { const el = document.getElementById(id), m = SP_BELI_PESAN[id]; if (el && m) { el.textContent = m.teks; el.className = m.kelas; } });
}

// ---------------------------------------------------------------- permintaan beli
function spBeliBarisItemHtml_(i, opsi) {
  opsi = opsi || {};
  const kain = (SP_BELI.kain || []).map(function (k) { return '<option value="' + spBeliE_(k.kode) + '">' + spBeliE_(k.nama) + '</option>'; }).join("");
  return '<tr class="rjd-beli-item" data-i="' + i + '">' +
    '<td><input type="text" class="rjd-beli-nama" placeholder="mis. Toyobo CN 40 / Kancing 18L" maxlength="80"></td>' +
    '<td><input type="text" class="rjd-beli-kode" list="rjd-beli-kain" placeholder="KN-.. (opsional)" maxlength="40"></td>' +
    '<td><input type="text" class="rjd-beli-qty" inputmode="decimal" placeholder="0"></td>' +
    '<td><input type="text" class="rjd-beli-satuan" value="' + spBeliE_(opsi.satuan || "pcs") + '" maxlength="10"></td>' +
    (opsi.tanpaEstimasi ? '' : '<td><input type="text" class="rjd-beli-estimasi" inputmode="numeric" placeholder="Rp (opsional)"></td>') +
    (opsi.roll ? '<td><input type="text" class="rjd-beli-roll" placeholder="no roll" maxlength="40"></td>' : '<td><input type="text" class="rjd-beli-ket" placeholder="keterangan" maxlength="200"></td>') +
    '<td><button type="button" class="sp-btn sp-btn-bahaya rjd-beli-hapus" aria-label="Hapus baris" onclick="spBeliHapusBaris_(this)">&times;</button></td></tr>' +
    (i === 0 ? '<datalist id="rjd-beli-kain">' + kain + '</datalist>' : '');
}
function spBeliHapusBaris_(btn) { const tb = btn.closest("tbody"); const tr = btn.closest("tr"); if (tb && tb.querySelectorAll("tr.rjd-beli-item").length > 1) tr.remove(); }
function spBeliTambahBaris_(idTabel, opsi) {
  const tb = document.querySelector("#" + idTabel + " tbody"); if (!tb) return;
  const n = tb.querySelectorAll("tr.rjd-beli-item").length;
  tb.insertAdjacentHTML("beforeend", spBeliBarisItemHtml_(n, opsi));
}
function spBeliHtmlPB_() {
  const po = (window.SP_DAFTAR_PO || []).map(function (p) { return '<option value="' + spBeliE_(p.idPurchaseOrder) + '">' + spBeliE_((p.namaKlien || "") + " " + ((p.artikel || []).join(", "))) + '</option>'; }).join("");
  const daftar = (SP_BELI.pb || []).slice().reverse();
  const perPB = {}; daftar.forEach(function (o) { const k = o["ID PB"]; (perPB[k] = perPB[k] || []).push(o); });
  const barisPB = Object.keys(perPB).map(function (id) {
    const b = perPB[id], s = b[0];
    return '<tr data-id="' + spBeliE_(id) + '"><td class="rjd-beli-kode-sel">' + spBeliE_(id) + '</td><td>' + spBeliE_(s.Tanggal) + '</td><td>' + spBeliE_(s.Pemohon) + '</td>' +
      '<td>' + b.map(function (o) { return spBeliE_(o["Nama Item"] + " " + o.Qty + " " + o.Satuan); }).join("<br>") + '</td>' +
      '<td><span class="rjd-beli-status rjd-beli-status-' + spBeliE_(String(s.Status || "").toLowerCase().replace(/\s+/g, "-")) + '">' + spBeliE_(s.Status) + '</span>' + (s["ID PO Supplier"] ? '<br><span class="ks-mono">' + spBeliE_(s["ID PO Supplier"]) + '</span>' : '') + (s.Alasan ? '<br><small>' + spBeliE_(s.Alasan) + '</small>' : '') + '</td></tr>';
  }).join("");
  return '<p class="sp-info">Ajukan bahan/aksesoris yang perlu dibeli. Keuangan menyetujui, menerbitkan PO ke supplier, dan mencatat tagihannya; kamu tinggal <b>Terima barang</b> saat datang.</p>' +
    '<form class="rjd-beli-form" id="sp-pb-form" onsubmit="return false">' +
    '<div class="rjd-beli-field"><label for="sp-pb-tanggal">Tanggal</label><input id="sp-pb-tanggal" type="date" value="' + spBeliE_(spBeliHariIni_()) + '"></div>' +
    '<div class="rjd-beli-field"><label for="sp-pb-po">Untuk PO (opsional)</label><input id="sp-pb-po" type="text" list="sp-pb-po-list" placeholder="ID Purchase Order" maxlength="40"><datalist id="sp-pb-po-list">' + po + '</datalist></div>' +
    '<div class="rjd-beli-tabelwrap rjd-beli-lebar"><table class="rjd-beli-tabel" id="sp-pb-item"><thead><tr><th>Nama item *</th><th>Kode kain</th><th>Qty *</th><th>Satuan</th><th>Estimasi Rp</th><th>Keterangan</th><th></th></tr></thead><tbody>' + spBeliBarisItemHtml_(0) + '</tbody></table></div>' +
    '<div class="rjd-beli-aksi rjd-beli-lebar"><button type="button" class="sp-btn" onclick="spBeliTambahBaris_(\'sp-pb-item\')">+ Baris</button>' +
    '<button type="button" class="sp-btn sp-btn-utama" id="sp-pb-kirim" onclick="spBeliKirimPB_(this)">Ajukan permintaan</button><span id="sp-pb-pesan" class="rjd-beli-pesan"></span></div></form>' +
    '<h4 class="rjd-beli-sub">Permintaan beli (' + Object.keys(perPB).length + ')</h4>' +
    '<div class="rjd-beli-tabelwrap"><table class="rjd-beli-tabel" id="sp-pb-daftar"><thead><tr><th>ID PB</th><th>Tanggal</th><th>Pemohon</th><th>Item</th><th>Status</th></tr></thead><tbody>' +
    (barisPB || '<tr><td colspan="5" class="rjd-beli-kosong">Belum ada permintaan beli.</td></tr>') + '</tbody></table></div>';
}
function spBeliKumpulItem_(idTabel, opsi) {
  opsi = opsi || {};
  const item = [], galat = [];
  document.querySelectorAll("#" + idTabel + " tr.rjd-beli-item").forEach(function (tr, i) {
    const nama = (tr.querySelector(".rjd-beli-nama") || {}).value || "", qtyT = (tr.querySelector(".rjd-beli-qty") || {}).value || "";
    if (!String(nama).trim() && !String(qtyT).trim()) return;   // baris kosong dilewati
    if (!String(nama).trim()) { galat.push("Baris " + (i + 1) + ": nama item kosong."); return; }
    const qty = spParseDesimal_(qtyT);
    if (isNaN(qty) || qty <= 0) { galat.push("Baris " + (i + 1) + " (" + nama + "): qty '" + qtyT + "' harus angka lebih dari 0 -- titik/koma = desimal, jangan pakai titik ribuan."); return; }
    const it = { nama: String(nama).trim(), kodeItem: ((tr.querySelector(".rjd-beli-kode") || {}).value || "").trim(), qty: qty, satuan: ((tr.querySelector(".rjd-beli-satuan") || {}).value || "pcs").trim() || "pcs" };
    const est = tr.querySelector(".rjd-beli-estimasi"); if (est && String(est.value).trim()) { const e = spParseDesimal_(String(est.value).replace(/\./g, "")); if (isNaN(e)) { galat.push("Baris " + (i + 1) + ": estimasi '" + est.value + "' bukan angka."); return; } it.estimasiRp = e; }
    const ket = tr.querySelector(".rjd-beli-ket"); if (ket) it.keterangan = String(ket.value || "").trim();
    const roll = tr.querySelector(".rjd-beli-roll"); if (roll) it.noRoll = String(roll.value || "").trim();
    item.push(it);
  });
  return { item: item, galat: galat };
}
function spBeliPesan_(id, teks, galat) {
  const kelas = "rjd-beli-pesan" + (galat ? " rjd-beli-galat" : (teks ? " rjd-beli-ok" : ""));
  if (teks) SP_BELI_PESAN[id] = { teks: teks, kelas: kelas }; else delete SP_BELI_PESAN[id];
  const el = document.getElementById(id); if (!el) return; el.textContent = teks || ""; el.className = kelas;
}
function spBeliKirimPB_(btn) {
  const k = spBeliKumpulItem_("sp-pb-item");
  if (k.galat.length) { spBeliPesan_("sp-pb-pesan", k.galat[0], true); return; }
  if (!k.item.length) { spBeliPesan_("sp-pb-pesan", "Isi minimal satu item (nama & qty).", true); return; }
  const payload = { tanggal: document.getElementById("sp-pb-tanggal").value, idPurchaseOrder: (document.getElementById("sp-pb-po").value || "").trim(), item: k.item };
  // v443 KEPUTUSAN: isian yang sama sesudah BERHASIL = permintaan BARU (barang yang sama habis lagi dan diminta lagi) -- kunci
  // dilepas begitu server menjawab. Permintaan kembar yang keliru tertahan di GERBANG PERSETUJUAN keuangan (keduanya tampil di
  // daftar Diajukan), bukan di kunci; kunci yang ditahan dulu menjawab "SUDAH tercatat" untuk permintaan sah kedua.
  payload.idPermintaan = rjdKunciIsian_("sp-pb", payload);
  spBeliPesan_("sp-pb-pesan", "");
  spKirim_("simpanPermintaanBeli", payload, { btn: btn, teksSibuk: "Mengirim...", kunci: "sp-pb", aksi: "permintaan beli ini", sukses: function (res) {
    if (res && res.sudahTercatat) spBeliPesan_("sp-pb-pesan", "Permintaan ini SUDAH tercatat sebelumnya sebagai " + res.idPB + " -- tidak dikirim dua kali.");
    else if (res) spBeliPesan_("sp-pb-pesan", "Tercatat " + res.idPB + " (" + res.item + " item).");
    spMuatBeli_("pbeli", true); return res; } });
}

// ---------------------------------------------------------------- terima barang
function spBeliHtmlTerima_() {
  const boleh = spBeliBolehTerima_();
  const posOpsi = (SP_BELI.pos || []).map(function (o) { return '<option value="' + spBeliE_(o["ID PO Supplier"]) + '">' + spBeliE_(o["ID PO Supplier"] + " -- " + o["Nama Supplier"] + " (" + o.Status + ")") + '</option>'; }).join("");
  const gr = (SP_BELI.gr || []).slice().reverse();
  const perGR = {}; gr.forEach(function (o) { const k = o["ID GR"]; (perGR[k] = perGR[k] || []).push(o); });
  const dibalik = {}; gr.forEach(function (o) { if (o.Membatalkan) dibalik[o.Membatalkan] = true; });
  const barisGR = Object.keys(perGR).map(function (id) {
    const b = perGR[id], s = b[0], pembalik = !!s.Membatalkan;
    return '<tr data-id="' + spBeliE_(id) + '"' + (pembalik ? ' class="rjd-beli-pembalik"' : '') + '><td class="rjd-beli-kode-sel">' + spBeliE_(id) + (pembalik ? '<br><small>membatalkan ' + spBeliE_(s.Membatalkan) + '</small>' : '') + '</td><td>' + spBeliE_(s.Tanggal) + '</td>' +
      '<td>' + spBeliE_(s["ID PO Supplier"] || ("milik " + s.Pemilik + (s["ID Klien"] ? " " + s["ID Klien"] : ""))) + '</td>' +
      '<td>' + b.map(function (o) { return spBeliE_(o["Nama Item"] + " " + o["Qty Terima"] + " " + o.Satuan + (o["No Roll"] ? " (" + o["No Roll"] + ")" : "")); }).join("<br>") + '</td>' +
      '<td>' + spBeliE_(s["Diterima Oleh"]) + '</td><td>' + (boleh && !pembalik && !dibalik[id] ? '<button type="button" class="sp-btn sp-btn-bahaya rjd-beli-kecil" data-aksi="batal-gr" data-id="' + spBeliE_(id) + '" onclick="spBeliBatalGR_(this)">Batalkan</button>' : '') + '</td></tr>';
  }).join("");
  return '<p class="sp-info">Catat barang yang DATANG: pilih PO supplier-nya, isi qty yang benar-benar diterima (boleh sebagian; sisanya bisa diterima lagi nanti). Kain titipan klien tanpa PO: pilih "Tanpa PO".' + (boleh ? '' : ' <b>Bagianmu bukan gudang -- form ini hanya bisa dibaca.</b>') + '</p>' +
    '<form class="rjd-beli-form" id="sp-gr-form" onsubmit="return false">' +
    '<div class="rjd-beli-field"><label for="sp-gr-sumber">PO supplier</label><select id="sp-gr-sumber" onchange="spBeliGantiSumber_()"><option value="">-- pilih PO supplier --</option>' + posOpsi + '<option value="__klien">Tanpa PO (barang milik klien)</option></select></div>' +
    '<div class="rjd-beli-field"><label for="sp-gr-tanggal">Tanggal terima</label><input id="sp-gr-tanggal" type="date" value="' + spBeliE_(spBeliHariIni_()) + '"></div>' +
    '<div class="rjd-beli-field hidden" id="sp-gr-klien-wrap"><label for="sp-gr-klien">ID Klien *</label><input id="sp-gr-klien" type="text" placeholder="ID klien pemilik kain" maxlength="40"></div>' +
    '<div class="rjd-beli-field rjd-beli-lebar"><label for="sp-gr-catatan">Catatan</label><input id="sp-gr-catatan" type="text" maxlength="200"></div>' +
    '<div class="rjd-beli-lebar" id="sp-gr-item-wrap"></div>' +
    '<div class="rjd-beli-aksi rjd-beli-lebar"><button type="button" class="sp-btn sp-btn-utama" id="sp-gr-kirim" onclick="spBeliKirimGR_(this)"' + (boleh ? '' : ' disabled') + '>Catat penerimaan</button><span id="sp-gr-pesan" class="rjd-beli-pesan"></span></div></form>' +
    '<h4 class="rjd-beli-sub">Penerimaan terakhir</h4>' +
    '<div class="rjd-beli-tabelwrap"><table class="rjd-beli-tabel" id="sp-gr-daftar"><thead><tr><th>ID GR</th><th>Tanggal</th><th>PO / pemilik</th><th>Item</th><th>Oleh</th><th></th></tr></thead><tbody>' +
    (barisGR || '<tr><td colspan="6" class="rjd-beli-kosong">Belum ada penerimaan.</td></tr>') + '</tbody></table></div>';
}
function spBeliGantiSumber_() {
  const sel = document.getElementById("sp-gr-sumber"), wrap = document.getElementById("sp-gr-item-wrap"), kw = document.getElementById("sp-gr-klien-wrap");
  if (!sel || !wrap) return;
  const v = sel.value; kw.classList.toggle("hidden", v !== "__klien");
  if (!v) { wrap.innerHTML = ""; return; }
  if (v === "__klien") {
    wrap.innerHTML = '<div class="rjd-beli-tabelwrap"><table class="rjd-beli-tabel" id="sp-gr-item"><thead><tr><th>Nama item *</th><th>Kode kain</th><th>Qty *</th><th>Satuan</th><th>No roll</th><th></th></tr></thead><tbody>' + spBeliBarisItemHtml_(0, { tanpaEstimasi: true, roll: true, satuan: "m" }) + '</tbody></table></div>' +
      '<button type="button" class="sp-btn" onclick="spBeliTambahBaris_(\'sp-gr-item\', { tanpaEstimasi: true, roll: true, satuan: \'m\' })">+ Baris</button>';
    return;
  }
  const pos = (SP_BELI.pos || []).filter(function (o) { return o["ID PO Supplier"] === v; })[0];
  if (!pos) { wrap.innerHTML = ""; return; }
  wrap.innerHTML = '<div class="rjd-beli-tabelwrap"><table class="rjd-beli-tabel" id="sp-gr-item-pos"><thead><tr><th>Item</th><th>Dipesan</th><th>Sudah diterima</th><th>Sisa</th><th>Qty terima sekarang</th><th>No roll</th></tr></thead><tbody>' +
    (pos.detail || []).map(function (d, i) {
      const pesan = Number(d["Qty Pesan"]) || 0, sudah = Number(d.qtyTerima) || 0, sisa = Math.max(0, Math.round((pesan - sudah) * 100) / 100);
      return '<tr class="rjd-beli-item-pos" data-i="' + i + '" data-kode="' + spBeliE_(d["Kode Item"]) + '" data-nama="' + spBeliE_(d["Nama Item"]) + '" data-satuan="' + spBeliE_(d.Satuan) + '">' +
        '<td>' + spBeliE_(d["Nama Item"]) + (d["Kode Item"] ? ' <span class="ks-mono">' + spBeliE_(d["Kode Item"]) + '</span>' : '') + '</td><td>' + spBeliE_(pesan + " " + d.Satuan) + '</td><td>' + spBeliE_(sudah) + '</td><td' + (sisa > 0 ? '' : ' class="rjd-beli-ok"') + '>' + spBeliE_(sisa) + '</td>' +
        '<td><input type="text" class="rjd-beli-qty" inputmode="decimal" placeholder="0" aria-label="Qty terima ' + spBeliE_(d["Nama Item"]) + '"></td><td><input type="text" class="rjd-beli-roll" placeholder="no roll" maxlength="40"></td></tr>';
    }).join("") + '</tbody></table></div>';
}
function spBeliKirimGR_(btn) {
  const sumber = (document.getElementById("sp-gr-sumber") || {}).value || "";
  if (!sumber) { spBeliPesan_("sp-gr-pesan", "Pilih PO supplier dulu, atau 'Tanpa PO' untuk kain milik klien.", true); return; }
  const payload = { tanggal: document.getElementById("sp-gr-tanggal").value, catatan: (document.getElementById("sp-gr-catatan").value || "").trim(), item: [] };
  if (sumber === "__klien") {
    payload.pemilik = "Klien"; payload.idKlien = (document.getElementById("sp-gr-klien").value || "").trim();
    if (!payload.idKlien) { spBeliPesan_("sp-gr-pesan", "ID Klien wajib untuk kain milik klien.", true); return; }
    const k = spBeliKumpulItem_("sp-gr-item"); if (k.galat.length) { spBeliPesan_("sp-gr-pesan", k.galat[0], true); return; } payload.item = k.item;
  } else {
    payload.idPOS = sumber; payload.pemilik = "RJD";
    const galat = [];
    document.querySelectorAll("#sp-gr-item-pos tr.rjd-beli-item-pos").forEach(function (tr) {
      const t = (tr.querySelector(".rjd-beli-qty") || {}).value || ""; if (!String(t).trim()) return;
      const q = spParseDesimal_(t); if (isNaN(q) || q <= 0) { galat.push("Qty '" + t + "' untuk " + tr.dataset.nama + " harus angka lebih dari 0."); return; }
      payload.item.push({ kodeItem: tr.dataset.kode, nama: tr.dataset.nama, qty: q, satuan: tr.dataset.satuan, noRoll: ((tr.querySelector(".rjd-beli-roll") || {}).value || "").trim() });
    });
    if (galat.length) { spBeliPesan_("sp-gr-pesan", galat[0], true); return; }
  }
  if (!payload.item.length) { spBeliPesan_("sp-gr-pesan", "Isi qty yang diterima minimal untuk satu item.", true); return; }
  // v443 KEPUTUSAN: isian yang sama sesudah BERHASIL = barang DATANG LAGI (kiriman sebagian kedua dengan qty yang sama, hari
  // yang sama) -- kunci dilepas begitu server menjawab. Penerimaan yang keliru dibalik lewat Batalkan (baris pembalik). Catatan:
  // No Roll yang sama dua kali bisa berarti roll yang sama -- itu bukan tugas kunci (kunci hilang saat halaman dimuat ulang).
  payload.idPermintaan = rjdKunciIsian_("sp-gr", payload);
  spBeliPesan_("sp-gr-pesan", "");
  spKirim_("terimaBarang", payload, { btn: btn, teksSibuk: "Mencatat...", kunci: "sp-gr", aksi: "penerimaan ini", sukses: function (res) {
    if (res && res.sudahTercatat) spBeliPesan_("sp-gr-pesan", "Penerimaan ini SUDAH tercatat sebagai " + res.idGR + " -- tidak dicatat dua kali.");
    else if (res) spBeliPesan_("sp-gr-pesan", "Tercatat " + res.idGR + (res.statusPOS ? " -- PO kini " + res.statusPOS : "") + ".");
    spMuatBeli_("terima", true); return res; } });
}
/** 15 Des 2026: alasannya lewat kartu melayang (rjdKartu_). spKirim_ dipakai banyak rute dan memberi alert sendiri bila ditolak, jadi kartunya
 *  ditutup begitu dikirim dan jawabannya tetap seperti dulu (tombol barisnya "Membatalkan...", alert bila ditolak). */
function spBeliBatalGR_(btn) {
  const id = btn.dataset.id;
  rjdKartu_({ id: "sp-gr-batal", judul: "Batalkan penerimaan", siapa: '<b>' + rjdEscapeHtml_(id) + '</b>',
    ket: "Baris pembalik akan dicatat; penerimaan aslinya tetap ada.",
    isian: [{ nama: "alasan", label: "Alasan", maks: 300 }], tombol: "Batalkan penerimaan", bahaya: true,
    kirim: function (n) {
      rjdMlTutup_();
      spKirim_("batalkanPenerimaan", { idGR: id, alasan: n.alasan }, { btn: btn, teksSibuk: "Membatalkan...", sukses: function (res) { spMuatBeli_("terima", true); return res; } });
      return Promise.resolve(true);
    } });
}

/* ============================================================================
 * ROADMAP-ERP Tahap 3 sub-rilis C (v381) -- SUBTAB "STOK & OPNAME" (tab `gudang`) DI FASE BELI
 * NAMA TAB `stok` & spMuatStok_ SUDAH DIPAKAI "Stok Siap Kirim" (fase Packing) -- versi pertama v381 menimpanya (ketahuan sabotase X1 yang tidak merah). (halaman produksi, nol rupiah).
 * Rute getStokLantai (gs @415): saldo per item/pemilik tanpa nilai, mutasi terakhir, opname Diajukan, master kain.
 * Opname = saldo awal yang jujur (SD Stok mulai dari nol 1 Okt 2026): gudang menghitung fisik, keuangan menyetujui.
 * Gembok BAGIAN gudang sama dengan terima barang; server (BAGIAN_PER_AKSI) yang menegakkan.
 * ========================================================================== */
let SP_GUDANG = null, SP_GUDANG_URUT = 0, SP_GUDANG_STATUS = "";

function spMuatGudang_(paksa) {
  if (!spPanelBeli_()) return;
  const judul = document.getElementById("sp-beli-judul"); if (judul) judul.textContent = "Stok & opname gudang";
  if (SP_GUDANG && !paksa) { spGudangRender_(); return; }
  if (SP_GUDANG_STATUS === "memuat" && !paksa) { spGudangRender_(); return; }
  const urut = ++SP_GUDANG_URUT;
  SP_GUDANG_STATUS = "memuat"; spGudangRender_();
  fetch(SP_API_URL, { method: "POST", body: JSON.stringify({ idToken: SP_ID_TOKEN, action: "getStokLantai" }) })
    .then(function (r) { return r.text(); })
    .then(function (teks) {
      let d; try { d = JSON.parse(teks); } catch (e) { throw new Error("Jawaban server tidak terbaca: " + String(teks || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 60)); }
      if (!d || !d.success) throw new Error((d && d.error) || "Permintaan ditolak server.");
      if (urut !== SP_GUDANG_URUT) return;
      SP_GUDANG = d; SP_GUDANG_STATUS = ""; spGudangRender_();
    })
    .catch(function (e) {
      if (urut !== SP_GUDANG_URUT) return;
      SP_GUDANG_STATUS = /Failed to fetch|NetworkError|jaringan/i.test(String(e && e.message || e)) ? "Data stok tidak sampai ke server -- sambungan terputus di tengah jalan. Coba lagi." : "Gagal memuat: " + String((e && e.message) || e);
      spGudangRender_();
    });
}
function spGudangRender_() {
  const W = document.getElementById("sp-beli-isi"); if (!W || window.SP_TAB !== "gudang") return;
  if (SP_GUDANG_STATUS) {
    const memuat = SP_GUDANG_STATUS === "memuat";
    W.innerHTML = '<p class="sp-info' + (memuat ? '' : ' rjd-beli-galat') + '">' + spBeliE_(memuat ? "Memuat stok..." : SP_GUDANG_STATUS) + '</p>' + (memuat ? '' : '<button type="button" class="sp-btn" onclick="spMuatGudang_(true)">Coba lagi</button>');
    return;
  }
  if (!SP_GUDANG) { W.innerHTML = ""; return; }
  const boleh = spBeliBolehTerima_(), kain = (SP_GUDANG.kain || []).map(function (k) { return '<option value="' + spBeliE_(k.kode) + '">' + spBeliE_(k.nama) + '</option>'; }).join("");
  const saldo = (SP_GUDANG.saldo || []).map(function (s) {
    return '<tr data-kode="' + spBeliE_(s.kode) + '"><td class="rjd-beli-kode-sel">' + spBeliE_(s.kode.indexOf("NAMA:") === 0 ? "(tanpa kode)" : s.kode) + '</td><td>' + spBeliE_(s.nama) + '</td><td>' + spBeliE_(s.pemilik + (s.idKlien ? " " + s.idKlien : "")) + '</td><td class="ks-td-rp">' + spBeliE_(s.qty) + ' ' + spBeliE_(s.satuan) + '</td><td>' + spBeliE_(s.lokasi) + '</td></tr>';
  }).join("");
  const opname = (SP_GUDANG.opname || []), perOp = {}; opname.forEach(function (o) { (perOp[o["ID Opname"]] = perOp[o["ID Opname"]] || []).push(o); });
  const barisOp = Object.keys(perOp).reverse().map(function (id) { const b = perOp[id]; return '<tr data-id="' + spBeliE_(id) + '"><td class="rjd-beli-kode-sel">' + spBeliE_(id) + '</td><td>' + spBeliE_(b[0].Tanggal) + '</td><td>' + b.map(function (o) { return spBeliE_(o["Nama Item"] + ": sistem " + o["Qty Sistem"] + ", hitung " + o["Qty Hitung"] + " (" + (Number(o.Selisih) > 0 ? "+" : "") + o.Selisih + ")"); }).join("<br>") + '</td><td>' + spBeliE_(b[0].Status) + '</td></tr>'; }).join("");
  const mutasi = (SP_GUDANG.mutasi || []).slice().reverse().slice(0, 30).map(function (m) { return '<tr><td>' + spBeliE_(m.Tanggal) + '</td><td class="rjd-beli-kode-sel">' + spBeliE_(m["Kode Item"]) + '</td><td>' + spBeliE_(m["Nama Item"]) + '</td><td>' + spBeliE_(m.Pemilik) + '</td><td class="ks-td-rp">' + spBeliE_(m.Qty) + ' ' + spBeliE_(m.Satuan) + '</td><td>' + spBeliE_(m.Sumber + (m.Ref ? " " + m.Ref : "") + (m["ID Purchase Order"] ? " PO " + m["ID Purchase Order"] : "")) + '</td></tr>'; }).join("");
  W.innerHTML = '<p class="sp-info">Saldo gudang dihitung dari mutasi sejak ' + spBeliE_(SP_GUDANG.mulai || "") + ' (barang datang, gelaran, opname). <b>Opname</b> = hitung fisik; selisihnya jadi penyesuaian sesudah disetujui keuangan -- itu juga cara mengisi saldo awal.' + (boleh ? '' : ' <b>Bagianmu bukan gudang -- hanya bisa dibaca.</b>') + '</p>' +
    '<h4 class="rjd-beli-sub">Saldo (' + (SP_GUDANG.saldo || []).length + ')</h4><div class="rjd-beli-tabelwrap"><table class="rjd-beli-tabel" id="sp-stok-saldo"><thead><tr><th>Kode</th><th>Item</th><th>Pemilik</th><th>Qty</th><th>Lokasi</th></tr></thead><tbody>' + (saldo || '<tr><td colspan="5" class="rjd-beli-kosong">Belum ada saldo -- mulai dengan opname.</td></tr>') + '</tbody></table></div>' +
    '<form class="rjd-beli-form" id="sp-op-form" onsubmit="return false"><h4 class="rjd-beli-sub rjd-beli-lebar">Opname (hitung fisik)</h4>' +
    '<div class="rjd-beli-field"><label for="sp-op-tanggal">Tanggal hitung</label><input id="sp-op-tanggal" type="date" value="' + spBeliE_(spBeliHariIni_()) + '"></div>' +
    '<div class="rjd-beli-tabelwrap rjd-beli-lebar"><table class="rjd-beli-tabel" id="sp-op-item"><thead><tr><th>Item *</th><th>Kode kain</th><th>Pemilik</th><th>Qty hitung *</th><th>Satuan</th><th>Alasan / catatan</th><th></th></tr></thead><tbody>' + spGudangBarisOpHtml_(0) + '</tbody></table></div>' +
    '<div class="rjd-beli-aksi rjd-beli-lebar"><button type="button" class="sp-btn" onclick="spGudangTambahBaris_()">+ Baris</button><button type="button" class="sp-btn sp-btn-utama" id="sp-op-kirim" onclick="spGudangKirimOpname_(this)"' + (boleh ? '' : ' disabled') + '>Ajukan opname</button><span id="sp-op-pesan" class="rjd-beli-pesan"></span></div></form>' +
    '<datalist id="sp-stok-kain">' + kain + '</datalist>' +
    '<form class="rjd-beli-form" id="sp-kl-form" onsubmit="return false"><h4 class="rjd-beli-sub rjd-beli-lebar">Keluar barang (aksesoris ke PO / retur ke supplier)</h4>' +
    '<div class="rjd-beli-field"><label for="sp-kl-nama">Item *</label><input id="sp-kl-nama" type="text" list="sp-stok-kain" maxlength="80" placeholder="nama item"></div>' +
    '<div class="rjd-beli-field"><label for="sp-kl-kode">Kode kain</label><input id="sp-kl-kode" type="text" list="sp-stok-kain" maxlength="40"></div>' +
    '<div class="rjd-beli-field"><label for="sp-kl-qty">Qty *</label><input id="sp-kl-qty" type="text" inputmode="decimal"></div>' +
    '<div class="rjd-beli-field"><label for="sp-kl-satuan">Satuan</label><input id="sp-kl-satuan" type="text" value="pcs" maxlength="10"></div>' +
    '<div class="rjd-beli-field"><label for="sp-kl-sumber">Jenis</label><select id="sp-kl-sumber"><option value="keluar-ke-PO">Keluar ke PO</option><option value="retur">Retur ke supplier</option></select></div>' +
    '<div class="rjd-beli-field"><label for="sp-kl-po">ID Purchase Order</label><input id="sp-kl-po" type="text" list="sp-pb-po-list" maxlength="40"><datalist id="sp-pb-po-list">' + (window.SP_DAFTAR_PO || []).map(function (p) { return '<option value="' + spBeliE_(p.idPurchaseOrder) + '"></option>'; }).join("") + '</datalist></div>' +
    '<div class="rjd-beli-aksi rjd-beli-lebar"><button type="button" class="sp-btn sp-btn-utama" id="sp-kl-kirim" onclick="spGudangKirimKeluar_(this)"' + (boleh ? '' : ' disabled') + '>Catat keluar</button><span id="sp-kl-pesan" class="rjd-beli-pesan"></span></div></form>' +
    '<h4 class="rjd-beli-sub">Opname menunggu persetujuan (' + Object.keys(perOp).length + ')</h4><div class="rjd-beli-tabelwrap"><table class="rjd-beli-tabel" id="sp-op-daftar"><thead><tr><th>ID</th><th>Tanggal</th><th>Item</th><th>Status</th></tr></thead><tbody>' + (barisOp || '<tr><td colspan="4" class="rjd-beli-kosong">Tidak ada.</td></tr>') + '</tbody></table></div>' +
    '<h4 class="rjd-beli-sub">Mutasi terakhir</h4><div class="rjd-beli-tabelwrap"><table class="rjd-beli-tabel" id="sp-stok-mutasi"><thead><tr><th>Tanggal</th><th>Kode</th><th>Item</th><th>Pemilik</th><th>Qty</th><th>Sumber</th></tr></thead><tbody>' + (mutasi || '<tr><td colspan="6" class="rjd-beli-kosong">Belum ada mutasi.</td></tr>') + '</tbody></table></div>';
  Object.keys(SP_BELI_PESAN).forEach(function (id) { const el = document.getElementById(id), m = SP_BELI_PESAN[id]; if (el && m) { el.textContent = m.teks; el.className = m.kelas; } });
}
function spGudangBarisOpHtml_(i) {
  return '<tr class="rjd-beli-item"><td><input type="text" class="rjd-beli-nama" list="sp-stok-kain" placeholder="nama item" maxlength="80"></td><td><input type="text" class="rjd-beli-kode" list="sp-stok-kain" maxlength="40"></td>' +
    '<td><select class="rjd-beli-pemilik"><option value="RJD">RJD</option><option value="Klien">Klien</option></select></td><td><input type="text" class="rjd-beli-qty" inputmode="decimal" placeholder="0"></td><td><input type="text" class="rjd-beli-satuan" value="m" maxlength="10"></td>' +
    '<td><input type="text" class="rjd-beli-ket" maxlength="200" placeholder="mis. hitung bersama Ani"></td><td><button type="button" class="sp-btn sp-btn-bahaya rjd-beli-hapus" aria-label="Hapus baris" onclick="spBeliHapusBaris_(this)">&times;</button></td></tr>';
}
function spGudangTambahBaris_() { const tb = document.querySelector("#sp-op-item tbody"); if (tb) tb.insertAdjacentHTML("beforeend", spGudangBarisOpHtml_(tb.querySelectorAll("tr").length)); }
function spGudangKirimOpname_(btn) {
  const item = [], galat = [];
  document.querySelectorAll("#sp-op-item tr.rjd-beli-item").forEach(function (tr, i) {
    const nama = (tr.querySelector(".rjd-beli-nama").value || "").trim(), qT = tr.querySelector(".rjd-beli-qty").value;
    if (!nama && !String(qT).trim()) return;
    if (!nama) { galat.push("Baris " + (i + 1) + ": nama item kosong."); return; }
    const q = spParseDesimal_(qT); if (isNaN(q) || q < 0) { galat.push("Baris " + (i + 1) + " (" + nama + "): qty hitung '" + qT + "' bukan angka."); return; }
    item.push({ namaItem: nama, kodeItem: (tr.querySelector(".rjd-beli-kode").value || "").trim(), pemilik: tr.querySelector(".rjd-beli-pemilik").value, qtyHitung: q, satuan: (tr.querySelector(".rjd-beli-satuan").value || "m").trim() || "m", alasan: (tr.querySelector(".rjd-beli-ket").value || "").trim() });
  });
  if (galat.length) { spBeliPesan_("sp-op-pesan", galat[0], true); return; }
  if (!item.length) { spBeliPesan_("sp-op-pesan", "Isi minimal satu item yang dihitung (qty 0 pun boleh -- itu informasi).", true); return; }
  const payload = { tanggal: document.getElementById("sp-op-tanggal").value, item: item };
  // v444 KEPUTUSAN (butuh gs >= @476): opname yang sama sesudah BERHASIL = TANDA SALAH (hitungan yang sama untuk item yang masih
  // menunggu persetujuan). Di v443 kuncinya SENGAJA DITAHAN karena server tidak menjaganya: setujuiOpname_ menerapkan Selisih
  // tersimpan, jadi dua opname Diajukan yang sama-sama disetujui = penyesuaian dua kali. Sejak gs @476 penjaganya ada di SERVER --
  // catatOpname_ menolak item yang masih punya opname Diajukan (menyebut ID-nya), item ganda, dan opname mundur; setujuiOpname_
  // menolak opname yang Qty Sistem-nya basi -- permanen dan lintas perangkat. Jadi kunci dilepas begitu server menjawab, seperti
  // form lain (yang dulu ditahan hanya menjaga satu sesi halaman, dan menjawab "SUDAH diajukan" untuk opname yang sudah DITOLAK).
  payload.idPermintaan = rjdKunciIsian_("sp-op", payload);
  spBeliPesan_("sp-op-pesan", "");
  spKirim_("catatOpname", payload, { btn: btn, teksSibuk: "Mengajukan...", kunci: "sp-op", aksi: "opname ini", sukses: function (res) {
    if (res && res.sudahTercatat) spBeliPesan_("sp-op-pesan", "Opname ini SUDAH diajukan sebagai " + res.idOpname + ".");
    else if (res) spBeliPesan_("sp-op-pesan", "Diajukan " + res.idOpname + " (" + res.item + " item, " + res.berselisih + " berselisih) -- menunggu persetujuan keuangan.");
    spMuatGudang_(true); return res; } });
}
function spGudangKirimKeluar_(btn) {
  const nama = (document.getElementById("sp-kl-nama").value || "").trim(), qT = document.getElementById("sp-kl-qty").value, q = spParseDesimal_(qT);
  if (!nama) { spBeliPesan_("sp-kl-pesan", "Nama item wajib.", true); return; }
  if (isNaN(q) || q <= 0) { spBeliPesan_("sp-kl-pesan", "Qty '" + qT + "' harus angka lebih dari 0.", true); return; }
  const sumber = document.getElementById("sp-kl-sumber").value, po = (document.getElementById("sp-kl-po").value || "").trim();
  if (sumber === "keluar-ke-PO" && !po) { spBeliPesan_("sp-kl-pesan", "Keluar ke PO: isi ID Purchase Order.", true); return; }
  const payload = { namaItem: nama, kodeItem: (document.getElementById("sp-kl-kode").value || "").trim(), qty: q, satuan: (document.getElementById("sp-kl-satuan").value || "pcs").trim() || "pcs", sumber: sumber, idPurchaseOrder: po };
  // v443 KEPUTUSAN: isian yang sama sesudah BERHASIL = barang KELUAR LAGI (aksesoris ke PO yang sama untuk kedua kalinya) --
  // kunci dilepas begitu server menjawab. Server menjaga yang lain: keluar melebihi saldo ditolak (keluarStok_).
  payload.idPermintaan = rjdKunciIsian_("sp-kl", payload);
  spBeliPesan_("sp-kl-pesan", "");
  spKirim_("keluarStok", payload, { btn: btn, teksSibuk: "Mencatat...", kunci: "sp-kl", aksi: "mutasi keluar ini", sukses: function (res) {
    if (res && res.sudahTercatat) spBeliPesan_("sp-kl-pesan", "Mutasi ini SUDAH tercatat (" + res.idMutasi + ").");
    else if (res) spBeliPesan_("sp-kl-pesan", "Tercatat " + res.idMutasi + " (" + res.qty + ").");
    spMuatGudang_(true); return res; } });
}


/* ============================================================================
 * ROADMAP-ERP Tahap 7 sub-rilis B (v387, butuh gs >= @423) -- SUBTAB "KEBUTUHAN BAHAN" (MRP) di fase Beli halaman produksi.
 * Semua PO dari cache (getKebutuhanBahan tanpa payload) atau SATU PO dihitung segar beserta janji lead time (payload
 * idPurchaseOrder). Tombol: Hitung ulang semua (hitungUlangKebutuhanBahan), Buat permintaan beli yang kurang untuk PO terpilih
 * (buatPermintaanBeliMRP -> PB Diajukan; server melewati item yang sudah punya PB). Aksi tulis dikunci selama sibuk; jawaban
 * yang disusul dibuang; baris cache (nama kolom sheet) dan baris segar (camelCase) dinormalkan ke SATU bentuk. Nol rupiah.
 * ========================================================================== */
let SP_MRP = null, SP_MRP_URUT = 0, SP_MRP_STATUS = "", SP_MRP_PO = "", SP_MRP_PESAN = null, SP_MRP_SIBUK = false;

function spMrpNormal_(r) {
  if (r.idPO !== undefined) return r;   // segar (camelCase dari mrpHitung_)
  return { idPO: r["ID Purchase Order"], idKlien: r["ID Klien"], statusPO: r["Status PO"], jenisOrder: r["Jenis Order"], jenis: r.Jenis, kode: r["Kode Item"], nama: r["Nama Item"], satuan: r.Satuan,
    kebutuhan: Number(r.Kebutuhan) || 0, kebutuhanAllowance: Number(r["Kebutuhan + Allowance"]) || 0, tersedia: Number(r.Tersedia) || 0, dipesan: Number(r.Dipesan) || 0, kekurangan: Number(r.Kekurangan) || 0,
    tanggalButuh: r["Tanggal Butuh"] || "", sumberTanggal: r["Sumber Tanggal"] || "", leadTime: Number(r["Lead Time Hari"]) || 0, saranBeli: r["Saran Tanggal Beli"] || "", idSupplier: r["ID Supplier"] || "", idPB: r["ID PB"] || "", status: r.Status, catatan: r.Catatan || "" };
}
function spMrpKirim_(action, payload) {
  return fetch(SP_API_URL, { method: "POST", body: JSON.stringify({ idToken: SP_ID_TOKEN, action: action, payload: payload || {} }) })
    .then(function (r) { return r.text(); })
    .then(function (teks) {
      let d; try { d = JSON.parse(teks); } catch (e) { throw new Error("Jawaban server tidak terbaca: " + String(teks || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 60)); }
      if (!d || !d.success) throw new Error((d && d.error) || "Permintaan ditolak server.");
      return d;
    });
}
function spMuatMRP_(paksa) {
  if (!spPanelBeli_()) return;
  const judul = document.getElementById("sp-beli-judul"); if (judul) judul.textContent = "Kebutuhan bahan (MRP)";
  if (SP_MRP && !paksa) { spMrpRender_(); return; }
  if (SP_MRP_STATUS === "memuat" && !paksa) { spMrpRender_(); return; }
  const urut = ++SP_MRP_URUT, po = SP_MRP_PO;
  SP_MRP_STATUS = "memuat"; spMrpRender_();
  spMrpKirim_("getKebutuhanBahan", po ? { idPurchaseOrder: po } : {})
    .then(function (d) { if (urut !== SP_MRP_URUT) return; SP_MRP = d; SP_MRP_STATUS = ""; if (d.segar && !d.janji) spMrpJanjiMuat_(); spMrpRender_(); })
    .catch(function (e) { if (urut !== SP_MRP_URUT) return; SP_MRP_STATUS = /Failed to fetch|NetworkError|jaringan/i.test(String(e && e.message || e)) ? "Kebutuhan bahan tidak sampai ke server -- sambungan terputus di tengah jalan. Coba lagi." : "Gagal memuat: " + String(e && e.message || e); spMrpRender_(); });
}
/* Perkiraan selesai satu PO (getJanjiLeadTime) diminta SESUDAH kebutuhan bahannya tampil: hitungannya bisa setengah menit, bahannya tidak perlu ikut menunggu.
   d.janji = jawabannya, d.jg = sebab gagal, keduanya kosong = sedang dihitung. Hanya kotaknya yang diganti, supaya pilihan PO yang sedang dibuka tidak tertutup. */
function spMrpJanjiMuat_() {
  const d = SP_MRP; if (!d || !d.segar) return; d.jg = "";
  const lalu = function () { if (SP_MRP !== d) return; const el = document.getElementById("sp-mrp-janji"); if (el) el.outerHTML = spMrpJanji_(d); };
  spMrpKirim_("getJanjiLeadTime", { idPurchaseOrder: d.idPurchaseOrder }).then(function (j) { d.janji = j; }, function (e) { d.jg = spJanjiSebab_(e); }).then(lalu); lalu();
}
function spJanjiSebab_(e) { const s = String((e && e.message) || e); return /Failed to fetch|NetworkError|jaringan/i.test(s) ? "Sambungan ke server terputus." : s; }
/** "2027-01-06" -> "6 Januari 2027"; kosong = "". Dipakai juga form pengajuan (simpro-form-produksi.js). */
function spJanjiTgl_(t) { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(t || "")); return m ? Number(m[3]) + " " + ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"][m[2] - 1] + " " + m[1] : ""; }
function spMrpJanji_(d) {
  const E = spBeliE_, j = d.janji, bungkus = function (h) { return '<div class="sp-mrp-janji" id="sp-mrp-janji">' + h + '</div>'; };
  if (d.jg) return bungkus('<span class="rjd-beli-galat">Perkiraan selesainya belum bisa dihitung.</span> ' + E(d.jg) + ' <button type="button" class="sp-btn" onclick="spMrpJanjiMuat_()">Coba lagi</button>');
  if (!j) return bungkus('<span class="sp-mrp-sub">Menghitung perkiraan selesai</span>');
  const b = j.bahan || {}, kurang = b.kurang || [], t = j.janjiSelesai, sanggup = j.sanggup === true ? '<span class="sp-mrp-sanggup">masih sempat</span>' : j.sanggup === false ? '<span class="sp-mrp-tidak">lewat tanggal kirim</span>' : "";
  return bungkus('<div class="rjd-beli-ringkas"><div>' + (t && j.akurasi ? 'Paling cepat selesai' : 'Kira-kira selesai') + '<b id="sp-mrp-janji-tanggal">' + E(spJanjiTgl_(t) || "belum bisa dikira") + '</b>' + (b.geserHariKerja ? '<span class="sp-mrp-sub">tanpa menunggu bahan ' + E(spJanjiTgl_(j.estimasiProduksi)) + '</span>' : '') + '</div>' +
    '<div>Bahan<b>' + (b.lengkap ? 'lengkap' : kurang.length + ' kurang') + '</b>' + (b.lengkap ? '' : '<span class="sp-mrp-sub">tiba ' + E(spJanjiTgl_(b.tanggalBahanTiba) || "belum diketahui") + '</span>') + '</div>' +
    '<div>Tanggal kirim<b>' + E(spJanjiTgl_(j.deadline) || "belum diisi") + '</b>' + sanggup + '</div></div>' +
    ((j.catatan || []).length ? '<ul class="sp-mrp-catatan">' + j.catatan.map(function (c) { return '<li>' + E(spJanjiKalimat_(c)) + '</li>'; }).join("") + '</ul>' : ''));
}
/** Tanggal di dalam kalimat catatan server ditulis seperti tanggal lainnya. */
function spJanjiKalimat_(c) { return String(c).replace(/\b\d{4}-\d\d-\d\d\b/g, spJanjiTgl_); }
function spMrpPilihPO_(id) { SP_MRP_PO = String(id || ""); SP_MRP = null; spMuatMRP_(true); }
function spMrpPesan_(teks, galat) {
  SP_MRP_PESAN = teks ? { teks: teks, galat: !!galat } : null;
  const el = document.getElementById("sp-mrp-pesan"); if (el) { el.textContent = teks || ""; el.className = "rjd-beli-pesan" + (galat ? " rjd-beli-galat" : (teks ? " rjd-beli-ok" : "")); }
}
function spMrpAksi_(action, payload, sesudah) {
  if (SP_MRP_SIBUK) return;
  SP_MRP_SIBUK = true; spMrpPesan_("Mengirim...", false); spMrpRender_();
  spMrpKirim_(action, payload).then(function (d) { SP_MRP_SIBUK = false; SP_MRP_PESAN = { teks: sesudah(d), galat: false }; SP_MRP = null; spMuatMRP_(true); })
    .catch(function (e) { SP_MRP_SIBUK = false; spMrpPesan_(String(e && e.message || e), true); spMrpRender_(); });
}
function spMrpHitungUlang() {
  spMrpAksi_("hitungUlangKebutuhanBahan", {}, function (d) { return "Dihitung ulang: " + d.jumlahPO + " PO, " + d.baris + " baris, " + d.kurang + " kurang" + (d.tanpaMarker ? ", " + d.tanpaMarker + " tanpa marker" : "") + (d.tanpaResep ? ", " + d.tanpaResep + " tanpa resep" : "") + (d.peringatan ? " -- " + d.peringatan : "") + "."; });
}
function spMrpBuatPB() {
  if (!SP_MRP_PO) { spMrpPesan_("Pilih satu PO dulu.", true); return; }
  if (!window.confirm("Buat permintaan beli (status Diajukan) untuk semua bahan yang KURANG di PO " + SP_MRP_PO + "? Item yang sudah punya PB dilewati server.")) return;
  spMrpAksi_("buatPermintaanBeliMRP", { idPurchaseOrder: SP_MRP_PO }, function (d) {
    return d.item ? "PB " + d.idPB + " dibuat: " + d.item + " item Diajukan" + ((d.dilewati || []).length ? "; dilewati " + d.dilewati.length + " (" + d.dilewati.slice(0, 3).join(", ") + (d.dilewati.length > 3 ? ", ..." : "") + ")" : "") + "."
      : (d.sudahTercatat ? "PB " + d.idPB + " sudah tercatat sebelumnya (kiriman ulang)." : (d.pesan || "Tidak ada yang perlu dibeli.") + ((d.dilewati || []).length ? " Dilewati: " + d.dilewati.join(", ") : ""));
  });
}
function spMrpQty_(v, satuan) { const n = Number(v) || 0; return (Math.round(n * 100) / 100).toLocaleString("id-ID") + (satuan ? " " + satuan : ""); }
function spMrpRender_() {
  const W = document.getElementById("sp-beli-isi"); if (!W || window.SP_TAB !== "mrp") return;
  const E = spBeliE_;
  const daftarPO = (window.SP_DAFTAR_PO || []).map(function (p) { return '<option value="' + E(p.idPurchaseOrder) + '"' + (p.idPurchaseOrder === SP_MRP_PO ? ' selected' : '') + '>' + E(p.idPurchaseOrder + " -- " + (p.namaKlien || "") + " " + ((p.artikel || []).join(", "))) + '</option>'; }).join("");
  const alat = '<div class="rjd-beli-aksi sp-mrp-alat"><label>PO <select id="sp-mrp-po" onchange="spMrpPilihPO_(this.value)"><option value=""' + (SP_MRP_PO ? '' : ' selected') + '>semua PO aktif (cache)</option>' + daftarPO + '</select></label>' +
    '<button type="button" class="sp-btn" id="sp-mrp-hitung" onclick="spMrpHitungUlang()"' + (SP_MRP_SIBUK ? ' disabled' : '') + '>' + (SP_MRP_SIBUK ? 'Mengirim...' : 'Hitung ulang semua') + '</button>' +
    '<button type="button" class="sp-btn" id="sp-mrp-pb" onclick="spMrpBuatPB()"' + (SP_MRP_SIBUK || !SP_MRP_PO ? ' disabled' : '') + '>Buat permintaan beli yang kurang</button>' +
    '<button type="button" class="sp-btn" onclick="spMuatMRP_(true)">Muat ulang</button></div>';
  const pesan = '<div id="sp-mrp-pesan" class="rjd-beli-pesan' + (SP_MRP_PESAN ? (SP_MRP_PESAN.galat ? ' rjd-beli-galat' : ' rjd-beli-ok') : '') + '">' + (SP_MRP_PESAN ? E(SP_MRP_PESAN.teks) : '') + '</div>';
  if (SP_MRP_STATUS) {
    const memuat = SP_MRP_STATUS === "memuat";
    W.innerHTML = alat + pesan + '<p class="sp-info' + (memuat ? '' : ' rjd-beli-galat') + '" id="sp-mrp-status">' + E(memuat ? "Menghitung kebutuhan bahan..." : SP_MRP_STATUS) + '</p>' + (memuat ? '' : '<button type="button" class="sp-btn" onclick="spMuatMRP_(true)">Coba lagi</button>');
    return;
  }
  if (!SP_MRP) { W.innerHTML = alat + pesan; return; }
  const d = SP_MRP, baris = (d.baris || []).map(spMrpNormal_), kurang = baris.filter(function (b) { return b.status === "Kurang"; }).length;
  const ringkas = '<div class="rjd-beli-ringkas" id="sp-mrp-ringkas"><div>' + (d.segar ? 'PO' : 'PO di cache') + '<b>' + E(d.segar ? d.idPurchaseOrder : ((d.ringkas || {}).po || 0)) + '</b></div><div>Baris<b>' + baris.length + '</b></div><div class="' + (kurang ? 'rjd-beli-awas' : '') + '">Kurang<b>' + kurang + '</b></div>' +
    (d.segar ? '<div>Dihitung<b>segar dari sumber</b></div>' : '<div>Diperbarui<b>' + E(d.diperbarui || (d.adaCache ? "-" : "belum pernah -- tekan Hitung ulang semua")) + '</b></div>') + '</div>';
  const janji = d.segar ? spMrpJanji_(d) : "";
  const catatanPO = d.segar && (d.catatan || []).length ? '<div class="rjd-beli-awas sp-mrp-catatan-po" id="sp-mrp-catatan-po">' + d.catatan.map(E).join("; ") + '</div>' : '';
  const tabel = baris.length ? '<div class="rjd-beli-tabelwrap"><table class="rjd-beli-tabel sp-mrp-tabel" id="sp-mrp-tabel"><thead><tr>' + (d.segar ? '' : '<th>PO</th>') + '<th>Jenis</th><th>Item</th><th>Kode</th><th>Butuh</th><th>Tersedia</th><th>Dipesan</th><th>Kurang</th><th>Butuh tgl</th><th>Saran beli</th><th>Status</th><th>PB</th></tr></thead><tbody>' +
    baris.map(function (b) {
      const kur = b.status === "Kurang";
      return '<tr data-po="' + E(b.idPO) + '" data-kode="' + E(b.kode) + '" class="' + (kur ? 'sp-mrp-kurang' : '') + '">' + (d.segar ? '' : '<td class="rjd-beli-kode-sel">' + E(b.idPO) + '</td>') + '<td>' + E(b.jenis) + '</td><td>' + E(b.nama) + (b.catatan ? '<div class="sp-mrp-sub">' + E(b.catatan) + '</div>' : '') + '</td>' +
        '<td class="rjd-beli-kode-sel">' + E(b.kode && b.kode.indexOf("NAMA:") === 0 ? "(tanpa kode)" : b.kode) + '</td><td>' + spMrpQty_(b.kebutuhanAllowance, b.satuan) + (b.kebutuhan !== b.kebutuhanAllowance ? '<div class="sp-mrp-sub">marker ' + spMrpQty_(b.kebutuhan) + '</div>' : '') + '</td>' +
        '<td>' + spMrpQty_(b.tersedia) + '</td><td>' + spMrpQty_(b.dipesan) + '</td><td class="sp-mrp-kek">' + spMrpQty_(b.kekurangan) + '</td><td>' + E(b.tanggalButuh || "-") + (b.sumberTanggal && b.sumberTanggal !== "jadwal" ? '<div class="sp-mrp-sub">' + E(b.sumberTanggal) + '</div>' : '') + '</td>' +
        '<td>' + E(b.saranBeli || "-") + (b.leadTime ? '<div class="sp-mrp-sub">lead ' + b.leadTime + ' hr</div>' : '') + '</td><td>' + E(b.status) + '</td><td class="rjd-beli-kode-sel">' + E(b.idPB || "") + '</td></tr>';
    }).join("") + '</tbody></table></div>' : '<p class="sp-info" id="sp-mrp-kosong">' + (d.segar ? 'PO ini tidak punya baris Detail PO -- tidak ada yang bisa dihitung.' : 'Cache kebutuhan bahan kosong. Tekan <b>Hitung ulang semua</b>.') + '</p>';
  W.innerHTML = alat + ringkas + pesan + janji + catatanPO + tabel;
}


/* ==========================================================================
 * v410 -- FASE LAPORAN: laporan produksi per PO + daftar selisih (butuh gs >= @437; keputusan Femri 3 Nov 2026)
 * ==========================================================================
 * Laporan per PO = isi yang SAMA dengan dokumen cetak (rjdLaporanProduksiHtml_, simpro-global.js), plus tombol cetak.
 * Daftar Selisih = PO yang rantainya belum seimbang (merah: catatan mustahil; kuning: barang belum jelas sesudah PO
 * terkirim penuh), lintas PO -- kartu Pilih PO disembunyikan di sana. Peringatan, bukan pemblokir: tidak ada form lain yang
 * dikunci karena selisih. Panel dibuat JS (pola spPanelBeli_), template tidak disentuh. Keadaan dideklarasikan di ATAS
 * berkas (SP_LAPORAN_TAB, SP_LPR, SP_LPS) karena alasan zona mati yang sama dengan SP_BELI_TAB.
 */
function spPanelLaporan_() {
  let p = document.getElementById("sp-panel-laporan");
  if (p) return p;
  const semua = document.querySelectorAll("[id^='sp-panel-']"), akhir = semua[semua.length - 1];
  if (!akhir || !akhir.parentNode) return null;
  p = document.createElement("div"); p.id = "sp-panel-laporan"; p.className = "hidden";
  p.innerHTML = '<div class="sp-card"><div id="sp-lpr-isi"></div></div>';
  akhir.parentNode.insertBefore(p, akhir.nextSibling);
  return p;
}
function spMuatLaporan_(tab, paksa) {
  if (!SP_LAPORAN_TAB[tab] || !spPanelLaporan_()) return;
  if (tab === "lprselisih") spMuatSelisih_(paksa); else spMuatLaporanPO_(paksa);
}
/** Satu fetch baca untuk fase ini; galat jaringan ditandai seperti rantai fetch lain (spTandaiJaringan_). */
function spLprAmbil_(aksi, payload) {
  return fetch(SP_API_URL, { method: "POST", body: JSON.stringify({ idToken: SP_ID_TOKEN, action: aksi, payload: payload }) })
    .then(function (r) { return r.text(); }, spTandaiJaringan_)
    .then(function (teks) {
      let d; try { d = JSON.parse(teks); } catch (e) { throw new SyntaxError("Jawaban server tidak terbaca."); }
      if (!d || !d.success) throw new Error((d && d.error) || "Permintaan ditolak server.");
      return d.data;
    });
}

// ---------- laporan per PO ----------
function spMuatLaporanPO_(paksa) {
  const po = window.SP_PO_AKTIF || "";
  if (!po) { SP_LPR.po = ""; SP_LPR.data = null; SP_LPR.status = ""; spRenderLaporanPO_(); return; }
  if (!paksa && SP_LPR.po === po && (SP_LPR.data || SP_LPR.status === "memuat")) { spRenderLaporanPO_(); return; }
  const urut = ++SP_LPR.urut;
  SP_LPR.po = po; SP_LPR.data = null; SP_LPR.status = "memuat"; spRenderLaporanPO_();
  spLprAmbil_("getLaporanProduksi", { idPurchaseOrder: po })
    .then(function (d) { if (urut !== SP_LPR.urut) return; SP_LPR.data = d; SP_LPR.status = ""; spRenderLaporanPO_(); })
    .catch(function (e) { if (urut !== SP_LPR.urut) return; SP_LPR.status = spPesanGalat_(e, "Memuat laporan produksi"); spRenderLaporanPO_(); });
}
function spRenderLaporanPO_() {
  const W = document.getElementById("sp-lpr-isi"); if (!W || window.SP_TAB !== "lprpo") return;
  const E = spEsc_, po = SP_LPR.po;
  if (!po) {
    W.innerHTML = '<h3 class="sp-judul">Laporan produksi</h3><p class="sp-info" id="sp-lpr-kosong">Pilih PO di kotak <b>Pilih PO</b> di atas, atau buka dari subtab <b>Daftar Selisih</b>.</p>';
    return;
  }
  const alat = '<div class="sp-lpr-alat">' +
    '<button type="button" class="sp-btn" id="sp-lpr-muat" onclick="spMuatLaporanPO_(true)"' + (SP_LPR.status === "memuat" ? ' disabled' : '') + '>' + (SP_LPR.status === "memuat" ? 'Menyusun...' : 'Muat ulang') + '</button>' +
    (SP_LPR.data ? spTombolDok_("sp-spk-btn utama", "&#128438; Cetak Laporan Produksi", "/p/cetak.html?jenis=laporanproduksi&id=" + encodeURIComponent(po),
      "Laporan Produksi " + po, "rantai potong, line, setor, QC, kirim, tagih + selisih") : '') + '</div>';
  const judul = '<h3 class="sp-judul">Laporan produksi &#8212; ' + E(po) + '</h3>';
  if (SP_LPR.status === "memuat") { W.innerHTML = judul + alat + '<p class="sp-info" id="sp-lpr-status">Menyusun laporan dari semua catatan produksi PO ini (bisa sampai 15 detik)...</p>'; return; }
  if (SP_LPR.status) { W.innerHTML = judul + alat + '<p class="sp-info sp-lpr-galat" id="sp-lpr-status">' + E(SP_LPR.status) + '</p>'; return; }
  W.innerHTML = judul + alat + rjdLaporanProduksiHtml_(SP_LPR.data);
}

// ---------- daftar selisih ----------
function spMuatSelisih_(paksa) {
  if (!paksa && (SP_LPS.data || SP_LPS.status === "memuat")) { spRenderSelisih_(); return; }
  const urut = ++SP_LPS.urut;
  SP_LPS.status = "memuat"; spRenderSelisih_();
  spLprAmbil_("getDaftarSelisihProduksi", { hari: SP_LPS.hari, semua: SP_LPS.semua })
    .then(function (d) { if (urut !== SP_LPS.urut) return; SP_LPS.data = d; SP_LPS.status = ""; spRenderSelisih_(); })
    .catch(function (e) { if (urut !== SP_LPS.urut) return; SP_LPS.status = spPesanGalat_(e, "Memuat daftar selisih"); spRenderSelisih_(); });
}
function spLpsAtur_(hari, semua) {
  SP_LPS.hari = Number(hari) || 90; SP_LPS.semua = !!semua; SP_LPS.data = null;
  spMuatSelisih_(true);
}
/** Buka laporan satu PO dari daftar: PO aktif diganti lewat pemilih yang sama dengan kartu Pilih PO, lalu subtab laporan. */
function spLprBuka_(btn) {
  const po = btn && btn.dataset ? btn.dataset.po : "";
  if (!po) return;
  window.SP_TAB = "lprpo";
  spPilihPO(po);
}
function spRenderSelisih_() {
  const W = document.getElementById("sp-lpr-isi"); if (!W || window.SP_TAB !== "lprselisih") return;
  const E = spEsc_, A = rjdLpAngka_, d = SP_LPS.data, memuat = SP_LPS.status === "memuat";
  const pilihan = [30, 90, 180, 365].map(function (h) { return '<option value="' + h + '"' + (h === SP_LPS.hari ? ' selected' : '') + '>' + h + ' hari</option>'; }).join("");
  const alat = '<div class="sp-lpr-alat">' +
    '<label>PO selesai dalam <select id="sp-lps-hari" onchange="spLpsAtur_(this.value, document.getElementById(\'sp-lps-semua\').checked)">' + pilihan + '</select></label>' +
    '<label class="sp-lps-cek"><input type="checkbox" id="sp-lps-semua"' + (SP_LPS.semua ? ' checked' : '') + ' onchange="spLpsAtur_(document.getElementById(\'sp-lps-hari\').value, this.checked)"/> tampilkan juga yang seimbang</label>' +
    '<button type="button" class="sp-btn" id="sp-lps-muat" onclick="spMuatSelisih_(true)"' + (memuat ? ' disabled' : '') + '>' + (memuat ? 'Menghitung...' : 'Muat ulang') + '</button></div>';
  const judul = '<h3 class="sp-judul">Daftar selisih produksi</h3><p class="sp-info">PO yang rantai potong &#8594; line &#8594; setor &#8594; QC &#8594; kirim &#8594; tagih-nya belum seimbang. ' +
    'Semua PO yang belum selesai ikut dihitung; yang sudah selesai hanya dalam periode di bawah. Peringatan, bukan pemblokir.</p>';
  if (memuat) { W.innerHTML = judul + alat + '<p class="sp-info" id="sp-lps-status">Menghitung rantai semua PO...</p>'; return; }
  if (SP_LPS.status) { W.innerHTML = judul + alat + '<p class="sp-info sp-lpr-galat" id="sp-lps-status">' + E(SP_LPS.status) + '</p><button type="button" class="sp-btn" onclick="spMuatSelisih_(true)">Coba lagi</button>'; return; }
  if (!d) { W.innerHTML = judul + alat; return; }
  const h = d.hitung || {};
  const ringkas = '<div class="sp-lps-ringkas" id="sp-lps-ringkas"><div>PO dihitung<b>' + A(h.dihitung) + '</b></div><div class="sp-lps-merah">Harus diperbaiki<b>' + A(h.merah) + '</b></div>' +
    '<div class="sp-lps-kuning">Perlu ditelusuri<b>' + A(h.kuning) + '</b></div><div class="sp-lps-hijau">Seimbang<b>' + A(h.seimbang) + '</b></div></div>';
  const baris = (d.daftar || []).map(function (x) {
    const temuan = (x.temuan || []).map(function (t) {
      return '<div class="sp-lps-t rlp-' + E(t.tingkat) + '"><b>' + E(t.judul) + '</b> ' + A(t.total) + ' ' + E(t.satuan || "pcs") +
        (t.sel && t.sel.length ? '<span class="rlp-kecil"> &#8212; ' + t.sel.map(E).join(", ") + (t.lebih ? ', +' + t.lebih + ' lagi' : '') + '</span>' : '') +
        (t.catatan ? '<div class="rlp-kecil sp-lps-catatan">' + E(t.catatan) + '</div>' : '') + '</div>';   // 4C: catatan hanya temuan packing
    }).join("") || '<span class="rlp-ok">seimbang</span>';
    const tt = x.total || {};
    return '<tr data-po="' + E(x.idPurchaseOrder) + '"><td><b>' + E(x.idPurchaseOrder) + '</b><div class="rlp-kecil">' + E(x.namaKlien || "") + '</div></td>' +
      '<td>' + E(x.status || "-") + (x.tuntas ? '<div class="rlp-kecil">terkirim penuh</div>' : '') + '</td>' +
      '<td class="num">' + A(tt.order) + '</td><td class="num">' + A(Math.max(tt.potong || 0, tt.hasilPotong || 0)) + '</td><td class="num">' + A(tt.kirim) + '</td>' +
      '<td class="sp-lps-temuan">' + temuan + '</td>' +
      '<td><button type="button" class="sp-btn" data-po="' + E(x.idPurchaseOrder) + '" onclick="spLprBuka_(this)">Buka laporan</button></td></tr>';
  }).join("");
  const tabel = baris
    ? '<div class="rlp-gulir"><table class="rlp-tabel sp-lps-tabel" id="sp-lps-tabel"><thead><tr><th>PO</th><th>Status</th><th class="num">Order</th><th class="num">Potong</th><th class="num">Kirim</th><th>Temuan</th><th></th></tr></thead><tbody>' + baris + '</tbody></table></div>'
    : '<p class="rlp-ok" id="sp-lps-kosong">Tidak ada PO berselisih dalam periode ini.</p>';
  W.innerHTML = judul + alat + ringkas + tabel + ((d.gagal || []).length ? '<p class="sp-info sp-lpr-galat">Gagal dihitung: ' + d.gagal.map(E).join("; ") + '</p>' : '') +
    '<p class="rlp-catatan">Dihitung ' + E(d.dihitungPada || "") + ' &#183; ' + A(d.calon) + ' PO calon &#183; ' + (Math.round((d.ms || 0) / 100) / 10).toString().replace(".", ",") + ' detik.</p>';
}

/* ============================================================
 * SUBTAB BTJ -- barang tidak jadi (15 Des 2026, keputusan Femri "A, ikut saran"; butuh gs btj.js)
 * ============================================================
 * QC mencatat berapa potong yang tidak jadi, size apa, dan kenapa. Gudang lalu mengikutkannya di surat jalan (halaman Pengiriman, atau saat
 * surat jalan terbit dari packing); barangnya tertulis di kertas surat jalan dan TIDAK ditagih, kecuali ditandai rusak dari kain klien.
 * Satu simpan = satu alasan, boleh beberapa size. Kotak jumlah kosong bawaannya. Yang salah dibatalkan beralasan (bukan dihapus), dan hanya
 * selama belum ikut surat jalan. Batas per size dihitung server; di sini angkanya dipakai untuk menandai kotak sebelum dikirim.
 * Panel dibuat lewat JS (pola spPanelKemas_), tanpa menempel template.
 */
const SP_BTJ = { data: null, pesan: null, mengirim: false };
function spPanelBtj_() {
  let p = document.getElementById("sp-panel-btj");
  if (p) return p;
  const semua = document.querySelectorAll("[id^='sp-panel-']"), akhir = semua[semua.length - 1];
  if (!akhir || !akhir.parentNode) return null;
  p = document.createElement("div"); p.id = "sp-panel-btj"; p.className = "hidden";
  p.innerHTML = '<div id="sp-btj-isi"></div>';
  akhir.parentNode.insertBefore(p, akhir.nextSibling);
  p.addEventListener("click", function (e) {
    const t = e.target && e.target.closest ? e.target.closest("[data-btj-aksi]") : null; if (!t || t.disabled) return;
    const aksi = t.getAttribute("data-btj-aksi");
    if (aksi === "segarkan") spMuatBtj_();
    if (aksi === "simpan") spBtjSimpan_(t);
    if (aksi === "batal") spBtjBatal_(t);
  });
  p.addEventListener("input", spBtjHitung_);
  p.addEventListener("change", spBtjHitung_);
  return p;
}
function spBtjPesan_(teks, ok) {
  SP_BTJ.pesan = teks ? { teks: teks, ok: !!ok } : null;
  const el = document.getElementById("sp-btj-pesan"); if (el) { el.className = "sp-pesan " + (teks ? (ok ? "sp-kms-ok" : "sp-galat") : "hidden"); el.textContent = teks || ""; }
}
function spMuatBtj_(pertahankanPesan) {
  const w = document.getElementById("sp-btj-isi"); if (!w) return;
  if (window.SP_TAB === "btj") spSegarkanBaca_("btj");   // panel baru lahir: banner baca-saja dipasang sesudah panelnya ada (pola packing)
  const po = window.SP_PO_AKTIF || "", esc = rjdEscapeHtml_;
  if (!pertahankanPesan) SP_BTJ.pesan = null;
  const urut = spMuatMulai_("spMuatBtj_");
  if (!po) { SP_BTJ.data = null; w.innerHTML = '<div class="sp-card"><h3 class="sp-judul">Barang Tidak Jadi (BTJ)</h3><p class="sp-info">Pilih Purchase Order dulu lewat kartu di atas.</p></div>'; return; }
  if (!SP_BTJ.data || SP_BTJ.data.idPurchaseOrder !== po) { SP_BTJ.data = null; w.innerHTML = '<div class="sp-card">' + spMuatHtml_("Memuat BTJ...") + '</div>'; }
  spKmsPost_("getBtjPO", { idPurchaseOrder: po }).then(function (d) {
    if (spMuatBasi_("spMuatBtj_", urut)) return;
    SP_BTJ.data = d; spRenderBtj_();
  }).catch(function (e) {
    if (spMuatBasi_("spMuatBtj_", urut)) return;
    const tetap = SP_BTJ.pesan;   // "sudah tersimpan" tidak boleh hilang hanya karena daftarnya gagal dimuat ulang
    SP_BTJ.data = null;
    w.innerHTML = '<div class="sp-card"><h3 class="sp-judul">Barang Tidak Jadi (BTJ)</h3>' + (tetap ? '<p class="sp-pesan ' + (tetap.ok ? "sp-kms-ok" : "sp-galat") + '">' + esc(tetap.teks) + '</p>' : '') +
      '<p class="sp-pesan sp-galat">' + esc(e.jaringan ? e.message : "Gagal memuat BTJ: " + e.message) + '</p><button class="sp-btn-kecil sp-kms-baca" type="button" data-btj-aksi="segarkan">Coba lagi</button></div>';
  });
}
function spRenderBtj_() {
  const w = document.getElementById("sp-btj-isi"), d = SP_BTJ.data; if (!w || !d) return;
  const esc = rjdEscapeHtml_, t = d.total || {}, sekarang = new Date();
  const hariIni = sekarang.getFullYear() + "-" + String(sekarang.getMonth() + 1).padStart(2, "0") + "-" + String(sekarang.getDate()).padStart(2, "0");
  const baris = (d.baris || []).map(function (b, i) {
    return '<tr' + (b.maks > 0 ? '' : ' class="sp-btj-penuh"') + '><td><b>' + esc([b.warna, b.size].filter(Boolean).join(" · ") || "-") + '</b><div class="sp-kms-sub">' + esc(b.style || b.artikel || "") + '</div>' +
      '<div class="sp-kms-sub sp-btj-sempit">' + (d.adaPotong ? "potong " + b.potong : "order " + b.order) + ' · lolos ' + b.lolos + ' · kirim ' + b.terkirim + (b.btj ? ' · BTJ ' + b.btj : '') + '</div></td>' +
      '<td class="num sp-btj-lebar">' + (d.adaPotong ? b.potong : b.order) + '</td><td class="num sp-btj-lebar">' + b.lolos + '</td><td class="num sp-btj-lebar">' + b.terkirim + '</td>' +
      '<td class="num sp-btj-lebar">' + (b.btj || "-") + '</td>' +
      '<td class="num">' + (b.maks > 0 ? '<input class="sp-btj-qty" type="number" inputmode="numeric" min="0" max="' + b.maks + '" data-i="' + i + '" placeholder="0" aria-label="Jumlah BTJ ' + esc([b.warna, b.size].join(" ")) + '"/>' : '<span class="sp-kms-sub">habis</span>') + '</td></tr>';
  }).join("");
  const form = '<div class="sp-card"><h3 class="sp-judul">Barang Tidak Jadi (BTJ) &#8212; ' + esc(d.idPurchaseOrder) + '</h3>' +
    '<p class="sp-pesan ' + (SP_BTJ.pesan ? (SP_BTJ.pesan.ok ? "sp-kms-ok" : "sp-galat") : "hidden") + '" id="sp-btj-pesan" role="status">' + esc(SP_BTJ.pesan ? SP_BTJ.pesan.teks : "") + '</p>' +
    '<p class="sp-info">Barang yang tidak jadi tetap ikut dikirim dan tertulis di surat jalan, tapi tidak ditagih. ' + (d.adaPotong ? "" : "PO ini belum punya catatan hasil potong, jadi pembandingnya qty order. ") +
      '<button class="sp-btn-kecil sp-kms-baca" type="button" data-btj-aksi="segarkan">Segarkan</button></p>' +
    '<div class="sp-tabelwrap"><table class="sp-tabel sp-btj-tabel"><thead><tr><th>Warna · size</th><th class="num sp-btj-lebar">' + (d.adaPotong ? "Dipotong" : "Order") + '</th><th class="num sp-btj-lebar">Lolos QC</th><th class="num sp-btj-lebar">Terkirim</th><th class="num sp-btj-lebar">BTJ tercatat</th><th class="num">BTJ baru</th></tr></thead><tbody>' + baris + '</tbody></table></div>' +
    '<div class="sp-kms-form sp-btj-form">' +
      '<label class="sp-kms-f">Alasan<select id="sp-btj-alasan"><option value="">Pilih alasan</option>' + (d.pilihanAlasan || []).map(function (a) { return '<option value="' + esc(a) + '">' + esc(a) + '</option>'; }).join("") + '</select></label>' +
      '<label class="sp-kms-f sp-kms-f-item">Keterangan<input id="sp-btj-catatan" type="text" maxlength="120" placeholder="opsional, ikut tercetak di surat jalan"/></label>' +
      '<label class="sp-kms-f">Tanggal<input id="sp-btj-tanggal" type="date" max="' + hariIni + '" value="' + hariIni + '"/></label></div>' +
    '<label class="sp-btj-tagih"><input id="sp-btj-ditagih" type="checkbox"/> Rusaknya dari kain klien, tetap ditagih</label>' +
    '<button class="sp-simpan-btn" id="sp-btj-simpan" type="button" data-btj-aksi="simpan" disabled>Catat BTJ</button></div>';
  const daftar = (d.catatan || []).map(function (c) {
    const status = !c.aktif ? '<span class="sp-kms-st sp-kms-st-batal">Dibatalkan</span><div class="sp-kms-sub">' + esc(c.alasanBatal || "") + '</div>'
      : c.sisa <= 0 ? '<span class="sp-kms-st sp-kms-st-terbit">Terkirim</span><div class="sp-kms-sub">' + esc((c.sj || []).join(", ")) + '</div>'
      : '<span class="sp-kms-st sp-kms-st-draft">' + (c.terkirim > 0 ? c.sisa + " belum dikirim" : "Belum dikirim") + '</span>' + ((c.sj || []).length ? '<div class="sp-kms-sub">' + esc(c.sj.join(", ")) + '</div>' : '');
    return '<tr' + (c.aktif ? '' : ' class="sp-btj-batal"') + '><td data-label="Tanggal">' + esc(c.tanggal || "-") + '</td><td data-label="Item"><b>' + esc([c.warna, c.size].filter(Boolean).join(" · ")) + '</b></td><td class="num" data-label="Jumlah">' + c.jumlah + '</td>' +
      '<td data-label="Alasan"><div>' + esc(c.alasan || "-") + (c.ditagih ? '<div class="sp-kms-sub"><b>tetap ditagih</b></div>' : '') + '<div class="sp-kms-sub">' + esc(c.oleh || "") + '</div></div></td><td data-label="Status"><div>' + status + '</div></td>' +
      '<td class="' + (c.aktif && !(c.terkirim > 0) ? 'sp-td-aksi' : 'sp-kms-kosong') + '" data-label="">' + (c.aktif && !(c.terkirim > 0) ? '<button class="sp-btn-kecil sp-btn-bahaya" type="button" data-btj-aksi="batal" data-id="' + esc(c.idBtj) + '" data-sebut="' + esc([c.warna, c.size, c.jumlah + " pcs"].filter(Boolean).join(" · ")) + '">Batalkan</button>' : '') + '</td></tr>';
  }).join("");
  w.innerHTML = form + '<div class="sp-card"><h3 class="sp-judul">Tercatat</h3>' + (daftar
    ? '<p class="sp-info">Tercatat <b>' + (t.tercatat || 0) + '</b> pcs · sudah dikirim <b>' + (t.terkirim || 0) + '</b> · belum dikirim <b>' + (t.sisa || 0) + '</b>.' +
        (t.sisa > 0 ? ' <a class="sp-tautan" href="/p/pengiriman.html?po=' + encodeURIComponent(d.idPurchaseOrder) + '" target="_blank" rel="noopener">Buat surat jalan</a>' : '') + '</p>' +
      '<div class="sp-tabelwrap sp-tabelwrap-kartu"><table class="sp-tabel sp-tabel-kartu sp-btj-daftar"><thead><tr><th>Tanggal</th><th>Warna · size</th><th class="num">Jumlah</th><th>Alasan</th><th>Status</th><th></th></tr></thead><tbody>' + daftar + '</tbody></table></div>'
    : '<p class="sp-info">Belum ada BTJ untuk PO ini.</p>') + '</div>';
  spBtjHitung_();
}
/** Jumlah yang diketik + sebab belum bisa disimpan ("" = siap). Kotak yang melewati batasnya ditandai. */
function spBtjHitung_() {
  let total = 0, lewat = false, pecahan = false;
  document.querySelectorAll("#sp-btj-isi .sp-btj-qty").forEach(function (x) {
    const v = Number(x.value) || 0, salah = v > Number(x.max) || v < 0 || Math.floor(v) !== v;
    x.classList.toggle("sp-btj-lewat", salah); if (v > Number(x.max)) lewat = true; else if (salah) pecahan = true; total += v;
  });
  const b = document.getElementById("sp-btj-simpan");
  if (b && !SP_BTJ.mengirim) { b.disabled = !(total > 0); b.textContent = total > 0 ? "Catat " + total + " pcs BTJ" : "Catat BTJ"; }
  return { total: total, sebab: !(total > 0) ? "Belum ada jumlah yang diisi." : lewat ? "Ada jumlah yang melebihi barang yang ada (kotak merah)." : pecahan ? "Jumlah harus bilangan bulat." : "" };
}
function spBtjSimpan_(tombol) {
  const d = SP_BTJ.data; if (!d || SP_BTJ.mengirim) return;
  // Penjaga di jalur aksinya: kartu bisa sudah berganti PO sementara form ini masih milik PO sebelumnya.
  if (d.idPurchaseOrder !== window.SP_PO_AKTIF) { spBtjPesan_("PO di kartu sudah berganti. Tunggu sebentar sampai rinciannya dimuat.", false); return; }
  const h = spBtjHitung_(), alasan = spKmsNilai_("sp-btj-alasan"), catatan = spKmsNilai_("sp-btj-catatan"), tanggal = spKmsNilai_("sp-btj-tanggal");
  const sebab = h.sebab || (!alasan ? "Pilih alasannya dulu." : alasan === "Lainnya" && catatan.length < 4 ? "Alasan Lainnya wajib diberi keterangan, karena tercetak di surat jalan." : !/^\d{4}-\d{2}-\d{2}$/.test(tanggal) ? "Tanggal wajib diisi." : "");
  if (sebab) { spBtjPesan_(sebab, false); return; }
  const isi = [];
  document.querySelectorAll("#sp-btj-isi .sp-btj-qty").forEach(function (x) {
    const v = Number(x.value) || 0, b = d.baris[Number(x.getAttribute("data-i"))]; if (!(v > 0) || !b) return;
    isi.push({ idDetailOrder: b.idDetailOrder, brand: b.brand, artikel: b.artikel, style: b.style, warna: b.warna, size: b.size, jumlah: v });
  });
  const payload = { idPurchaseOrder: d.idPurchaseOrder, tanggal: tanggal, alasan: alasan, catatan: catatan, ditagih: !!(document.getElementById("sp-btj-ditagih") || {}).checked, baris: isi };
  spBtjKirim_(tombol, "simpanBtj", payload, "btj:" + d.idPurchaseOrder, function (r) {
    return r.totalPcs + " pcs BTJ " + (r.sudahTercatat ? "SUDAH tercatat sebelumnya, tidak dicatat dua kali." : "tercatat.") + ((r.peringatan || []).length ? " Perhatikan: " + r.peringatan.join("; ") + "." : "");
  });
}
function spBtjBatal_(tombol) {
  const id = tombol.getAttribute("data-id") || "", d = SP_BTJ.data; if (!id || !d) return;
  const asal = (d.catatan || []).some(function (x) { return x.idBtj === id && x.dariSetoran; });   // potongan yang dikembalikan line, dicatat dari kartu setoran
  rjdKartu_({ id: "sp-btj-batal", judul: "Batalkan catatan BTJ", siapa: '<b>' + rjdEscapeHtml_(d.idPurchaseOrder) + '</b> &#183; ' + rjdEscapeHtml_(tombol.getAttribute("data-sebut") || ""),
    ket: asal ? "Potongannya dianggap bisa dijahit lagi dan kembali ke Bagi ke Line. Setorannya tetap tercatat dikembalikan." : "Barangnya kembali dihitung sebagai barang jadi yang siap dikirim.", isian: [{ nama: "alasan", label: "Alasan", min: 5, maks: 200, petunjuk: "mis. salah hitung" }], tombol: "Batalkan catatan", bahaya: true,
    kirim: function (n) { return spBtjKirim_(tombol, "batalkanBtj", { idBtj: id, alasan: n.alasan }, null, function (r) { return r.sudahDibatalkan ? "Catatan itu sudah dibatalkan sebelumnya." : "Catatan BTJ dibatalkan."; }); } });
}
/** Satu kiriman tulis. Jawabannya untuk kartu: true = tersimpan, teks = sebab gagal. Pesannya menyebut PO-nya kalau kartu sudah berganti PO. */
function spBtjKirim_(tombol, aksi, payload, kunci, sukses) {
  if (SP_BTJ.mengirim) return Promise.resolve("Yang tadi masih diproses, tunggu sebentar.");
  const po = SP_BTJ.data.idPurchaseOrder, lama = tombol.textContent, untuk = function () { return po === window.SP_PO_AKTIF ? "" : "PO " + po + ": "; };
  if (kunci) payload.idPermintaan = rjdKunciIsian_(kunci, payload);
  SP_BTJ.mengirim = true; tombol.disabled = true; tombol.textContent = "Menyimpan...";
  return spKmsPost_(aksi, payload).then(function (r) {
    if (kunci) rjdKunciLepas_(kunci);
    SP_BTJ.mengirim = false;
    spSesudahTulis_("btj");
    spBtjPesan_(untuk() + sukses(r), true);
    if (window.SP_TAB === "btj") spMuatBtj_(true);
    return true;
  }).catch(function (e) {
    if (kunci && !e.jaringan) rjdKunciLepas_(kunci);
    SP_BTJ.mengirim = false; tombol.disabled = false; tombol.textContent = lama;
    const teks = untuk() + (e.jaringan ? "Jawaban server tidak sampai, MUNGKIN sudah tersimpan. Tekan lagi tanpa mengubah isian: server mengenali kiriman yang sama." : "Tidak tersimpan: " + e.message);
    spBtjPesan_(teks, false);
    return teks;
  });
}

/* ============================================================
 * SUBTAB PACKING -- plastik & karung per kiriman (SPEC-PACKING rilis 1C, 5 Nov 2026; butuh gs >= @447)
 * ============================================================
 * Stok siap packing (lolos QC - terkirim - sudah dipacking) per item/warna/size, daftar packing PO aktif (satu Draft per PO), dan isi
 * packing Draft: tambah plastik sekaligus (isi standar, plastik terakhir = sisa), karung (buat, isi per RENTANG nomor plastik, tutup
 * dengan berat, buka, batal kosong), plastik per rentang (batalkan / keluarkan). Keputusan tutup / buka / batal packing hanya untuk
 * peran full/admin -- server memeriksa ulang (packing.js kmsKeputusan_); di layar tombolnya mati dengan alasan.
 * Panel dibuat lewat JS (pola spPanelMaster_), tanpa menempel template. Rute tulis memakai kunci kiriman terikat isian
 * (rjdKunciIsian_): jawaban hilang -> kirim lagi tanpa mengubah isian = server menjawab dengan catatan yang sama.
 * Status barang (Normal / Noda / Tanpa Label) hanya keterangan; batas qty memakai lolos QC (SPEC D5, D7).
 */
const SP_KMS = { data: null, detail: null, pilih: "", pesan: null, mengirim: false, urut: 0, tampilBatal: false, mk: null };
function spPanelKemas_() {
  let p = document.getElementById("sp-panel-kemas");
  if (p) return p;
  const semua = document.querySelectorAll("[id^='sp-panel-']"), akhir = semua[semua.length - 1];
  if (!akhir || !akhir.parentNode) return null;
  p = document.createElement("div"); p.id = "sp-panel-kemas"; p.className = "hidden";
  p.innerHTML = '<div id="sp-kms-isi"></div>';
  akhir.parentNode.insertBefore(p, akhir.nextSibling);
  p.addEventListener("click", spKmsKlik_);
  p.addEventListener("input", spKmsKetik_);
  p.addEventListener("change", spKmsKetik_);
  return p;
}
/** null = peran belum datang: tombol tetap hidup, server yang memutuskan (pola spMuatMaster_ / v156 gembok). */
function spKmsBolehPutus_() { const p = window.SP_PERAN; return !p || p === "full" || p === "admin"; }
function spKmsBolehIsi_() { return typeof spTabEditBoleh_ !== "function" || spTabEditBoleh_("kemas"); }
function spKmsLabel_(o) { return [o.style || o.artikel, o.warna, o.size].filter(Boolean).join(" · "); }
/** Berat bersen tampil berkoma (7,5 kg), sama dengan cara operator mengetiknya. */
function spKmsKg_(v) { return String(Math.round((Number(v) || 0) * 100) / 100).replace(".", ","); }
function spKmsNo_(n) { return "P" + String(n).padStart(3, "0"); }
function spKmsPesan_(teks, ok) { SP_KMS.pesan = teks ? { teks: teks, ok: !!ok } : null; const el = document.getElementById("sp-kms-pesan"); if (el) { el.className = "sp-pesan " + (ok ? "sp-kms-ok" : "sp-galat") + (teks ? "" : " hidden"); el.textContent = teks || ""; } }
/** Kirim satu rute packing: teks -> JSON, penanda jaringan, kunci kiriman untuk rute pembuat. */
function spKmsPost_(action, payload) {
  return fetch(SP_API_URL, { method: "POST", body: JSON.stringify({ idToken: SP_ID_TOKEN, action: action, payload: payload }) })
    .then(function (r) { return r.text(); }, function () { const e = new Error("Jawaban server tidak sampai -- sambungan terputus di tengah jalan."); e.jaringan = true; throw e; })
    .then(function (t) {
      let d; try { d = JSON.parse(t); } catch (e) { throw new Error("Jawaban server tidak terbaca: " + String(t).replace(/<[^>]*>/g, " ").trim().slice(0, 80)); }
      if (!d || !d.success) { const e = new Error((d && d.error) || "Ditolak server."); e.server = true; throw e; }
      return d;
    });
}
function spMuatKemas_(pertahankanPesan) {
  const w = document.getElementById("sp-kms-isi"); if (!w) return;
  // Mode baca-saja: spSwitchTab memanggil spSegarkanBaca_ SEBELUM panel ini lahir (panel dibuat JS), jadi pada pembukaan
  // pertama banner & penguncinya tidak pernah terpasang. Dipanggil di sini, sesudah panel ada (pengamatnya dipasang sekali).
  if (typeof spSegarkanBaca_ === "function" && window.SP_TAB === "kemas") spSegarkanBaca_("kemas");
  const po = window.SP_PO_AKTIF || "";
  if (!pertahankanPesan) SP_KMS.pesan = null;
  if (!po) { SP_KMS.data = null; SP_KMS.detail = null; w.innerHTML = '<div class="sp-card"><h3 class="sp-judul">Packing</h3><p class="sp-info" id="sp-kms-kosong">Pilih Purchase Order dulu lewat kartu di atas.</p></div>'; return; }
  if (!SP_KMS.data || SP_KMS.data.idPurchaseOrder !== po) { SP_KMS.pilih = ""; w.innerHTML = '<div class="sp-card"><p class="sp-info">Menghitung stok siap packing...</p></div>'; }
  const urut = spMuatMulai_("spMuatKemas_");
  spKmsPost_("getPackingSiap", { idPurchaseOrder: po }).then(function (d) {
    if (spMuatBasi_("spMuatKemas_", urut)) return null;
    SP_KMS.data = d;
    const ada = (d.packing || []).map(function (x) { return x.idPacking; });
    if (!SP_KMS.pilih || ada.indexOf(SP_KMS.pilih) === -1) {
      const draft = (d.packing || []).filter(function (x) { return x.status === "Draft"; })[0];
      // Cara 3 (13 Nov 2026): pilihan otomatis = packing TERAKHIR yang tidak Batal. Dulu yang terakhir apa adanya, jadi PO dengan
      // T1 Terbit + T2-T4 Batal membuka T4 Batal -- dan kartu terpilih selalu tampil, sehingga kartu Batal yang disembunyikan
      // muncul lagi lewat pintu ini. Kalau semuanya Batal, tetap yang terakhir.
      const hidup = (d.packing || []).filter(function (x) { return x.status !== "Batal"; }).map(function (x) { return x.idPacking; });
      SP_KMS.pilih = draft ? draft.idPacking : (hidup.length ? hidup[hidup.length - 1] : (ada.length ? ada[ada.length - 1] : ""));
    }
    if (!SP_KMS.pilih) { SP_KMS.detail = null; spRenderKemas_(); return null; }
    return spKmsPost_("getDetailPacking", { idPacking: SP_KMS.pilih }).then(function (dt) {
      if (spMuatBasi_("spMuatKemas_", urut)) return;
      SP_KMS.detail = dt; spRenderKemas_();
    });
  }).catch(function (e) {
    if (spMuatBasi_("spMuatKemas_", urut)) return;
    w.innerHTML = '<div class="sp-card"><h3 class="sp-judul">Packing</h3><p class="sp-pesan sp-galat">' + rjdEscapeHtml_(e.jaringan ? e.message : "Gagal memuat packing: " + e.message) +
      '</p><button class="sp-btn-kecil sp-kms-baca" type="button" data-kms-aksi="segarkan">Coba lagi</button></div>';
  });
}
/** Plastik aktif berurutan dikelompokkan jadi rentang: item, size, status barang, qty, dan karung sama.
 *  1G: per PLASTIK (rjdKmsUnitPlastik_) -- plastik gabung satu nomor walau isinya beberapa baris; qty-nya = SET, pcs dijumlah. */
function spKmsRentang_(plastik) {
  const hasil = [];
  rjdKmsUnitPlastik_(plastik).filter(function (x) { return x.status === "Aktif"; }).forEach(function (x) {
    const r = hasil[hasil.length - 1], pcs = x.gabung ? x.pcs : x.qty;
    if (r && r.akhir === x.no - 1 && r.idDetailOrder === x.idDetailOrder && r.statusBarang === x.statusBarang && r.qty === x.qty && r.idKarung === x.idKarung && r.idSetPO === (x.idSetPO || "") &&
        r.gabung === !!x.gabung && r.kunciIsi === (x.kunciIsi || "")) { r.akhir = x.no; r.ids.push(x.idPlastik); r.pcs += pcs; return; }
    hasil.push({ awal: x.no, akhir: x.no, ids: [x.idPlastik], idDetailOrder: x.idDetailOrder, label: x.gabung ? rjdKmsWarnaSizeGabung_(x) : spKmsLabel_(x), statusBarang: x.statusBarang, qty: x.qty, idKarung: x.idKarung, idSetPO: x.idSetPO || "",
      gabung: !!x.gabung, kunciIsi: x.kunciIsi || "", pcs: pcs, gaya: x.gabung ? x.anggota.map(function (a) { return a.style || a.artikel; }) : null });
  });
  return hasil;
}
/* ---- PACKING SUSULAN (SPEC-PACKING D23, 30 Nov 2026; butuh gs >= @487) ----
 * Packing yang dibuat UNTUK surat jalan yang sudah ada (dibuat langsung dari halaman Pengiriman). Barangnya sudah terkirim, jadi batas
 * isinya ISI SURAT JALAN itu -- bukan "siap packing" PO. getDetailPacking membawa `susulan` (isi SJ vs yang sudah dipacking) HANYA untuk
 * packing susulan; spKmsSiap_ adalah SATU pintu batas isi untuk semua form (per item, per set, pratinjau, pemeriksaan sebelum kirim):
 * packing biasa = o.siap apa adanya, jadi PO tanpa packing susulan berperilaku & ber-HTML identik dengan sebelumnya.
 * Tutup packing susulan = TAUTKAN ke surat jalannya (server menolak kalau isinya belum sama persis); nomor SJ & invoice tidak berubah.
 */
function spKmsSusulan_() { const dt = SP_KMS.detail; return dt && dt.susulan ? dt.susulan : null; }
function spKmsSiap_(o) {
  if (!o) return 0;
  const S = spKmsSusulan_(); if (!S) return o.siap;
  const r = (S.item || []).filter(function (x) { return x.idDetailOrder === o.idDetailOrder; })[0];
  return r ? r.sisa : 0;
}
/** Kotak "packing susulan untuk SJ ...": isi surat jalan vs yang sudah dipacking, per item. Kosong untuk packing biasa. */
function spKmsSusulanHtml_(dt) {
  const S = dt && dt.susulan; if (!S) return "";
  const esc = rjdEscapeHtml_, pk = dt.packing;
  const kepala = '<b>Packing susulan untuk surat jalan ' + esc(S.idPengiriman) + '</b>' + (S.tanggal ? ' (' + esc(rjdLpTgl_(S.tanggal)) + ')' : '') + '. ';
  if (!S.ada || S.batal) return '<div class="sp-kms-awas sp-kms-susulan" id="sp-kms-susulan">' + kepala + (S.ada ? 'Surat jalan itu sudah DIBATALKAN' : 'Surat jalan itu tidak ditemukan lagi') +
    ' &#8212; packing ini tidak bisa diisi atau ditautkan. Batalkan packing ini.</div>';
  const tertaut = pk.status !== "Draft" && pk.idPengiriman === S.idPengiriman;
  const ket = tertaut ? 'Sudah ditautkan: nomor surat jalan dan invoicenya tidak berubah.'
    : 'Barangnya sudah terkirim, jadi batas isinya <b>isi surat jalan itu</b>, bukan stok siap packing. Sesudah isinya sama persis, pemilik/admin menekan <b>Tutup &amp; tautkan</b>; nomor surat jalan dan invoice tidak berubah.';
  const baris = (S.item || []).map(function (x) {
    return '<tr><td>' + esc(spKmsLabel_(x)) + '</td><td class="num">' + x.sj + '</td><td class="num">' + x.dipacking + '</td><td class="num' + (x.sisa ? ' sp-kms-minus' : '') + '">' +
      (x.sisa > 0 ? 'kurang ' + x.sisa : (x.sisa < 0 ? 'lebih ' + (-x.sisa) : 'pas')) + '</td></tr>';
  }).join("");
  const luar = (S.diLuar || []).length ? '<p class="sp-pesan sp-galat">' + (S.diLuar.length) + ' barang di surat jalan / packing ini tidak ada di Detail PO: ' + esc(S.beda.filter(function (t) { return /tidak ada di Detail PO/.test(t); }).join("; ")) + '</p>' : '';
  return '<div class="sp-kms-awas sp-kms-susulan" id="sp-kms-susulan">' + kepala + ket + '</div>' + luar +
    '<div class="sp-tabelwrap"><table class="sp-tabel sp-kms-ring sp-kms-susulan-tabel"><thead><tr><th>Item · warna · size</th><th class="num">Di surat jalan</th><th class="num">Dipacking</th><th class="num">Selisih</th></tr></thead><tbody>' +
    baris + '</tbody><tfoot><tr><td><b>Total</b></td><td class="num"><b>' + S.total + '</b></td><td class="num"><b>' + S.dipacking + '</b></td><td class="num"><b>' +
    (S.cocok ? 'sama' : (S.total - S.dipacking > 0 ? 'kurang ' + (S.total - S.dipacking) : (S.total - S.dipacking < 0 ? 'lebih ' + (S.dipacking - S.total) : 'belum sama'))) + '</b></td></tr></tfoot></table></div>';
}
/** Daftar surat jalan aktif PO ini yang dibuat LANGSUNG (tanpa packing) + tombol Buat packing susulan. Kosong kalau tidak ada. */
function spKmsSjTanpaHtml_(d, draft, bolehIsi) {
  const sj = Array.isArray(d.sjTanpaPacking) ? d.sjTanpaPacking : [];
  if (!sj.length && !d.sjTanpaPackingGalat) return "";
  const esc = rjdEscapeHtml_;
  if (!sj.length) return '<p class="sp-pesan sp-galat">' + esc(d.sjTanpaPackingGalat) + '</p>';
  return '<details class="sp-kms-sjtanpa" id="sp-kms-sjtanpa"><summary>Surat jalan tanpa packing (' + sj.length + ')</summary>' +
    '<p class="sp-info">Surat jalan ini dibuat langsung dari halaman Pengiriman, jadi isi karung &amp; plastiknya belum tercatat. <b>Packing susulan</b> mencatatnya tanpa mengubah nomor surat jalan maupun invoice. ' +
    'Kiriman kecil yang memang tidak dikarungkan boleh dibiarkan.</p>' +
    sj.map(function (s) {
      const alasan = s.susulan ? 'Sedang dibuatkan ' + s.susulan : (draft ? 'Selesaikan packing Draft ' + draft.idPacking + ' dulu' : (bolehIsi ? '' : 'Bukan bagian gudang/packing'));
      return '<div class="sp-kms-sjbaris"><span><b>' + esc(s.idPengiriman) + '</b> ' + (s.tanggal ? esc(rjdLpTgl_(s.tanggal)) + ' &#183; ' : '') + (s.pcs || 0) + ' pcs' +
        (s.susulan ? ' <span class="sp-kms-sub">packing susulan ' + esc(s.susulan) + '</span>' : '') + '</span>' +
        '<button class="sp-btn-kecil" type="button" data-kms-aksi="buat-susulan" data-id="' + esc(s.idPengiriman) + '"' + (alasan ? ' disabled title="' + esc(alasan) + '"' : '') + '>Buat packing susulan</button></div>';
    }).join("") + '</details>';
}
function spKmsPratinjau_() {
  const el = document.getElementById("sp-kms-pratinjau"); if (!el) return;
  const t = parseInt(String((document.getElementById("sp-kms-total") || {}).value || "").trim(), 10), isi = parseInt(String((document.getElementById("sp-kms-isiplastik") || {}).value || "").trim(), 10);
  const item = ((SP_KMS.data || {}).item || []).filter(function (o) { return o.idDetailOrder === (document.getElementById("sp-kms-item") || {}).value; })[0];
  if (!(t > 0) || !(isi > 0)) { el.textContent = "Isi total pcs dan isi per plastik."; el.className = "sp-info"; return; }
  const penuh = Math.floor(t / isi), sisa = t % isi;
  let teks = penuh + " plastik × " + isi + (sisa ? " + 1 plastik isi " + sisa + " (sisa)" : "") + " = " + (penuh + (sisa ? 1 : 0)) + " plastik.";
  let awas = false;
  const susulan = !!spKmsSusulan_();
  if (item && t > spKmsSiap_(item)) { teks += (susulan ? " MELEBIHI isi surat jalan: sisa " : " MELEBIHI siap packing ") + spKmsSiap_(item) + " pcs."; awas = true; }
  else if (!susulan && item && item.order > 0 && item.terkirim + item.terpacking + t > item.order) teks += " Total kirim jadi melebihi order " + item.order + " (boleh, dicatat).";
  el.textContent = teks; el.className = "sp-info" + (awas ? " sp-galat" : "");
}
function spRenderKemas_() {
  const w = document.getElementById("sp-kms-isi"), d = SP_KMS.data; if (!w || !d) return;
  const esc = rjdEscapeHtml_, bolehIsi = spKmsBolehIsi_();
  const pesan = '<p class="sp-pesan ' + (SP_KMS.pesan ? (SP_KMS.pesan.ok ? "sp-kms-ok" : "sp-galat") : "hidden") + '" id="sp-kms-pesan" role="status">' + esc(SP_KMS.pesan ? SP_KMS.pesan.teks : "") + '</p>';
  const angka = function (v, label, minus) { return '<td class="num' + (minus && v < 0 ? ' sp-kms-minus' : '') + '" data-label="' + label + '">' + (v || 0) + '</td>'; };
  const semua = (d.item || []).concat(d.diLuarOrder || []);
  const tabel = semua.length ? '<div class="sp-tabelwrap sp-tabelwrap-kartu"><table class="sp-tabel sp-kms-siap sp-tabel-kartu"><thead><tr><th>Item · warna · size</th><th class="num">Order</th><th class="num">Lolos QC</th>' +
    '<th class="num">Terkirim</th><th class="num">Dipacking</th><th class="num">Siap</th></tr></thead><tbody>' +
    semua.map(function (o) {
      return '<tr' + (o.diLuarOrder ? ' class="sp-kms-luar"' : '') + '><td data-label="Item">' + (o.btj ? '<span class="sp-kms-itemset">' : '') + esc(spKmsLabel_(o)) + (o.diLuarOrder ? '<div class="sp-kms-sub">di luar order &#8212; tidak bisa dipacking</div>' : '') +
        (o.lebihOrder ? '<div class="sp-kms-sub">kirim melebihi order</div>' : '') + (o.btj ? '<span class="sp-kms-sub">BTJ ' + o.btj + ' pcs, tidak ikut dipacking</span></span>' : '') + '</td>' + angka(o.order, "Order") + angka(o.lolos, "Lolos QC") + angka(o.terkirim, "Terkirim") + angka(o.terpacking, "Dipacking") + angka(o.siap, "Siap", true) + '</tr>';
    }).join("") + '</tbody></table></div>' : '<p class="sp-info">PO ini belum punya rincian Detail PO.</p>';
  const t = d.total || {};
  const kartuSiap = '<div class="sp-card"><h3 class="sp-judul">Packing &#8212; ' + esc(d.idPurchaseOrder) + '</h3>' + pesan +
    '<p class="sp-info"><b>Siap packing = lolos QC Finishing &#8722; terkirim &#8722; sudah dipacking.</b> ' + (d.adaQC ? "" : "Belum ada QC Finishing untuk PO ini &#8212; barang baru bisa dipacking sesudah lolos QC. ") +
    'Total siap ' + (t.siap || 0) + ' pcs. <button class="sp-btn-kecil sp-kms-baca" type="button" data-kms-aksi="segarkan">Segarkan</button></p>' +
    ((d.ganda || []).length ? '<p class="sp-pesan sp-galat">Detail PO ganda untuk satu item/warna/size: ' + esc(d.ganda.join("; ")) + '</p>' : '') + tabel + '</div>';
  w.innerHTML = kartuSiap + spKmsKartuDaftarHtml_() + spKmsDetailHtml_();
  spKmsPratinjau_();
  spKmsSetPratinjau_();   // 1E
}
/**
 * Kartu "Packing PO ini". Cara 3 (keputusan Femri 13 Nov 2026): kartu Batal DISEMBUNYIKAN bawaan -- data coba-coba / salah input
 * (MCONX A33: T2-T4 Batal kosong) memenuhi deret kartu, padahal yang dicari orang packing yang hidup. Tombol "Tampilkan yang batal
 * (N)" membukanya; packing yang sedang DIPILIH selalu tampil walau Batal (baru dibatalkan = tetap di depan mata). Pasangannya di
 * server: packing Batal tanpa SJ tidak memakan nomor T (kmsKirimanKe_, packing.js gs).
 * PO TANPA packing Batal: HTML IDENTIK dengan sebelum cara 3 (jalan148 P membandingkannya byte demi byte dengan v422).
 * Dipanggil ulang SENDIRI saat tombol ditekan (spKmsKlik_ mengganti kartu ini saja), supaya isian form packing di bawahnya tidak hilang.
 */
function spKmsKartuDaftarHtml_() {
  const d = SP_KMS.data || {}, esc = rjdEscapeHtml_, bolehIsi = spKmsBolehIsi_();
  const draft = (d.packing || []).filter(function (x) { return x.status === "Draft"; })[0];
  const adaSiap = (d.item || []).some(function (o) { return o.siap > 0; });
  const tombolBuat = draft ? '' : '<button class="sp-simpan-btn" type="button" data-kms-aksi="buat"' + (bolehIsi && adaSiap ? '' : ' disabled title="' + (bolehIsi ? 'Belum ada barang siap packing' : 'Bukan bagian gudang/packing') + '"') + '>+ Packing baru</button>';
  const semuaPk = d.packing || [];
  const nBatal = semuaPk.filter(function (x) { return x.status === "Batal"; }).length;
  const tampil = semuaPk.filter(function (x) { return x.status !== "Batal" || SP_KMS.tampilBatal || x.idPacking === SP_KMS.pilih; });
  const togel = !nBatal ? '' : '<p class="sp-info sp-kms-togel"><button type="button" class="sp-btn-kecil sp-kms-baca" data-kms-aksi="togelBatal" aria-pressed="' + (SP_KMS.tampilBatal ? 'true' : 'false') + '">' +
    (SP_KMS.tampilBatal ? 'Sembunyikan yang batal' : 'Tampilkan yang batal (' + nBatal + ')') + '</button> Packing batal yang belum pernah punya surat jalan tidak memakan nomor T.</p>';
  return '<div class="sp-card"><h3 class="sp-judul">Packing PO ini</h3>' +
    (semuaPk.length ? (tampil.length ? '<div class="sp-kms-daftar">' + tampil.map(function (x) {
      return '<button type="button" class="sp-kms-pk sp-kms-baca' + (x.idPacking === SP_KMS.pilih ? ' aktif' : '') + '" data-kms-aksi="pilih" data-id="' + esc(x.idPacking) + '"><b>T' + x.kirimanKe + '</b> ' + esc(x.idPacking) +
        ' <span class="sp-kms-st sp-kms-st-' + esc(String(x.status).toLowerCase()) + '">' + esc(x.status) + '</span><span class="sp-kms-sub">' + x.plastik + ' plastik &#183; ' + x.karung + ' karung &#183; ' + x.pcs + ' pcs' +
        (x.idPengiriman ? ' &#183; ' + esc(x.idPengiriman) : '') +   // 3C: SJ yang terbit dari packing ini
        (x.susulanUntukSJ && !x.idPengiriman ? ' &#183; susulan ' + esc(x.susulanUntukSJ) : '') + '</span></button>';   // D23
    }).join("") + '</div>' : '<p class="sp-info">Semua packing PO ini dibatalkan.</p>') + togel
      : '<p class="sp-info">Belum ada packing untuk PO ini. Nomor kiriman (T1, T2, ...) ditentukan server -- surat jalan lama ikut dihitung.</p>') + tombolBuat +
    spKmsSjTanpaHtml_(d, draft, bolehIsi) + '</div>';   // D23: kosong kalau PO tidak punya surat jalan langsung
}
/* ---- ISI & TUTUP BANYAK KARUNG (13 Nov 2026, keputusan Femri "form banyak karung"; rute isiKarungMassal, butuh gs >= @463) ----
 * Terukur sebelum ini (lihatWaktuPacking, MCONX A33): satu tombol karung ±11-14 dtk (rute tulis + muat ulang getPackingSiap 5,1 dtk +
 * getDetailPacking 3,2 dtk), tiga tombol per karung, ±4-5 menit untuk tujuh karung dengan layar terkunci. Panel ini menyusun SATU
 * rencana di layar lalu mengirimnya dalam SATU panggilan; muat ulang terjadi sekali di akhir.
 * Susunan rencana: (1) karung Terbuka yang SUDAH berisi -> baris "tutup"; (2) plastik Aktif tanpa karung, urut nomor, dipotong per
 * "isi per karung" -- potongan pertama mengisi karung Terbuka yang masih KOSONG (tidak meninggalkan karung kosong), sisanya karung
 * baru bernomor lanjut (labelnya = nomor yang akan diberikan server: No tertinggi packing ini + 1, termasuk karung Batal).
 * Keadaan di SP_KMS.mk (milik satu packing): isi, berat, dan ubahan per baris (kunci = ID karung atau "baru:<plastik pertama>") --
 * panel digambar ulang tiap layar dimuat ulang, jadi rencana disusun ulang dari keadaan, bukan disimpan sebagai HTML.
 * Set terbelah: server menjawab perluKonfirmasi TANPA menulis; layar menyebut peringatannya dan bertanya -- tetap simpan
 * (abaikanPeringatan) atau tidak (rencana tetap di layar untuk disusun ulang).
 */
function spKmsMkBawaan_(dt) {
  const kr = (dt.karung || []).filter(function (k) { return k.status !== "Batal" && k.plastik > 0; }), hitung = {};
  let isi = 0, n = 0;
  kr.forEach(function (k) { hitung[k.plastik] = (hitung[k.plastik] || 0) + 1; if (hitung[k.plastik] > n || (hitung[k.plastik] === n && k.plastik > isi)) { n = hitung[k.plastik]; isi = k.plastik; } });
  const tutup = (dt.karung || []).filter(function (k) { return k.status === "Tertutup" && k.beratKg > 0; }).sort(function (a, b) { return b.no - a.no; })[0];
  return { isi: isi || dt.saranPlastikKarung || 8, berat: tutup ? spKmsKg_(tutup.beratKg) : "" };
}
function spKmsMkSusun_(dt) {
  const m = SP_KMS.mk, isi = Math.max(1, parseInt(m.isi, 10) || 1), ubah = m.ubah || {};
  const semua = dt.karung || [], kode = function (no) { return "K" + String(no).padStart(2, "0"); };
  let noMaks = 0; semua.forEach(function (k) { noMaks = Math.max(noMaks, k.no || 0); });
  const aktif = rjdKmsUnitPlastik_(dt.plastik || []).filter(function (x) { return x.status === "Aktif"; });   // 1G: per plastik, bukan per baris isi
  const urut = function (a, b) { return a.no - b.no; };
  const terbuka = semua.filter(function (k) { return k.status === "Terbuka"; }).sort(urut);
  const kosong = terbuka.filter(function (k) { return !k.plastik; });
  const bebas = aktif.filter(function (x) { return !x.idKarung; }).sort(urut);
  const baris = [];
  const tambah = function (o) {
    const u = ubah[o.kunci] || {};
    o.berat = u.berat !== undefined ? u.berat : m.berat; o.tutup = u.tutup !== undefined ? u.tutup : true;
    const g = {}, gu = []; o.isiPl.forEach(function (x) { const k = x.gabung ? spKmsNamaSet_(x.idSetPO) + " " + [x.warna, x.size].filter(Boolean).join(" ") + " (gabung)" : [x.style || x.artikel, x.warna, x.size].filter(Boolean).join(" "); if (!g[k]) { g[k] = 0; gu.push(k); } g[k]++; });
    o.ringkas = gu.map(function (k) { return k + ": " + g[k]; }).join(" · ");
    o.plastik = o.isiPl.length; o.pcs = o.isiPl.reduce(function (a, x) { return a + (x.gabung ? x.pcs : (x.qty || 0)); }, 0);
    baris.push(o);
  };
  terbuka.filter(function (k) { return k.plastik > 0; }).forEach(function (k) {
    tambah({ kunci: k.idKarung, idKarung: k.idKarung, label: kode(k.no), jenis: "terbuka", idPlastik: [], nomor: "sudah berisi",
      isiPl: aktif.filter(function (x) { return x.idKarung === k.idKarung; }) });
  });
  for (let i = 0; i < bebas.length; i += isi) {
    const potong = bebas.slice(i, i + isi), k = kosong.shift();
    tambah({ kunci: k ? k.idKarung : "baru:" + potong[0].idPlastik, idKarung: k ? k.idKarung : "", label: kode(k ? k.no : ++noMaks), jenis: k ? "kosong" : "baru",
      idPlastik: potong.map(function (x) { return x.idPlastik; }), nomor: spKmsNo_(potong[0].no) + (potong.length > 1 ? "–" + spKmsNo_(potong[potong.length - 1].no) : ""), isiPl: potong });
  }
  return { baris: baris, bebas: bebas.length };
}
function spKmsMkHtml_(dt, bolehIsi) {
  const esc = rjdEscapeHtml_, m = SP_KMS.mk;
  if (!m || m.idPacking !== dt.packing.idPacking) {
    return '<div class="sp-kms-mk"><button class="sp-btn-kecil" type="button" data-kms-aksi="mk-buka"' + (bolehIsi ? '' : ' disabled title="Bukan bagian gudang/packing"') + '>Isi &amp; tutup banyak karung</button></div>';
  }
  const r = spKmsMkSusun_(dt), jenis = { terbuka: "terbuka", kosong: "terbuka, kosong", baru: "baru" };
  const dikirim = r.baris.filter(function (b) { return b.idPlastik.length || b.tutup; });
  const nTutup = dikirim.filter(function (b) { return b.tutup; }).length, nBaru = r.baris.filter(function (b) { return b.jenis === "baru"; }).length;
  const tabel = r.baris.length ? '<div class="sp-tabelwrap sp-tabelwrap-kartu"><table class="sp-tabel sp-tabel-kartu sp-kms-mk-tabel"><thead><tr><th>Karung</th><th>Plastik</th><th>Isi</th><th class="num">Pcs</th><th>Berat kg</th><th>Tutup</th></tr></thead><tbody>' +
    r.baris.map(function (b) {
      const k = esc(b.kunci);
      return '<tr><td data-label="Karung"><b>' + esc(b.label) + '</b> <span class="sp-kms-sub">' + jenis[b.jenis] + '</span></td><td data-label="Plastik">' + esc(b.nomor) + ' <span class="sp-kms-sub">(' + b.plastik + ' plastik)</span></td>' +
        '<td data-label="Isi">' + esc(b.ringkas) + '</td><td class="num" data-label="Pcs">' + b.pcs + '</td>' +
        '<td data-label="Berat kg"><input type="text" inputmode="decimal" class="sp-kms-mk-berat" data-kms-mk-berat="' + k + '" value="' + esc(b.berat || "") + '"/></td>' +
        '<td data-label="Tutup"><label class="sp-kms-mk-cek"><input type="checkbox" data-kms-mk-tutup="' + k + '"' + (b.tutup ? ' checked' : '') + '/> tutup</label></td></tr>';
    }).join("") + '</tbody></table></div>' : '<p class="sp-info">Tidak ada karung terbuka berisi dan tidak ada plastik yang belum berkarung.</p>';
  return '<div class="sp-kms-mk sp-kms-mk-buka"><h4>Isi &amp; tutup banyak karung</h4>' +
    '<div class="sp-kms-form"><label class="sp-kms-f sp-kms-f-angka">Isi per karung (plastik)<input id="sp-kms-mk-isi" type="text" inputmode="numeric" value="' + esc(String(m.isi)) + '"/></label>' +
    '<label class="sp-kms-f sp-kms-f-angka">Berat per karung kg<input id="sp-kms-mk-beratsemua" type="text" inputmode="decimal" value="' + esc(m.berat || "") + '"/></label>' +
    '<button class="sp-btn-kecil" type="button" data-kms-aksi="mk-susun">Susun ulang</button><button class="sp-btn-kecil" type="button" data-kms-aksi="mk-tutuppanel">Tutup panel</button></div>' +
    '<p class="sp-info">' + r.bebas + ' plastik belum berkarung. Berat bisa diubah per baris; hilangkan centang untuk karung yang belum ditutup. Susun ulang memakai isi &amp; berat di atas untuk semua baris.</p>' + tabel +
    (dikirim.length ? '<p class="sp-info sp-kms-mk-ringkas">Rencana: ' + (nBaru ? nBaru + ' karung baru, ' : '') + r.baris.reduce(function (a, b) { return a + b.idPlastik.length; }, 0) + ' plastik dimasukkan, ' + nTutup + ' karung ditutup &#8212; satu kali simpan.</p>' +
      '<button class="sp-simpan-btn" type="button" data-kms-aksi="mk-simpan"' + (bolehIsi ? '' : ' disabled title="Bukan bagian gudang/packing"') + '>Simpan rencana</button>' : '') + '</div>';
}
/** Kirim rencana: SATU panggilan isiKarungMassal. perluKonfirmasi (set terbelah) = server tidak menulis; tanya, lalu kirim ulang dengan abaikanPeringatan. */
function spKmsMkKirim_(tombol, abaikan) {
  const dt = SP_KMS.detail; if (!dt || !SP_KMS.mk || SP_KMS.mengirim) return;
  const r = spKmsMkSusun_(dt), kurang = [], baris = [];
  r.baris.forEach(function (b) {
    if (!b.idPlastik.length && !b.tutup) return;
    const berat = String(b.berat || "").trim();
    if (b.tutup && !berat) kurang.push(b.label);
    baris.push({ idKarung: b.idKarung, idPlastik: b.idPlastik, tutup: !!b.tutup, beratKg: b.tutup ? berat : "" });
  });
  if (!baris.length) { spKmsPesan_("Tidak ada yang dikerjakan -- semua centang Tutup kosong dan tidak ada plastik yang dimasukkan.", false); return; }
  if (kurang.length) { spKmsPesan_("Isi berat untuk " + kurang.join(", ") + " -- atau hilangkan centang Tutup-nya.", false); return; }
  const payload = { idPacking: dt.packing.idPacking, baris: baris }; if (abaikan) payload.abaikanPeringatan = true;
  const kunci = "kms-mk:" + payload.idPacking;
  payload.idPermintaan = typeof rjdKunciIsian_ === "function" ? rjdKunciIsian_(kunci, payload) : String(Date.now());
  SP_KMS.mengirim = true; const lama = tombol ? tombol.textContent : ""; if (tombol) { tombol.disabled = true; tombol.textContent = "Menyimpan..."; }
  spKmsPesan_("Menyimpan " + baris.length + " karung sekaligus...", true);
  return spKmsPost_("isiKarungMassal", payload).then(function (d) {
    if (typeof rjdKunciLepas_ === "function") rjdKunciLepas_(kunci);
    SP_KMS.mengirim = false;
    if (d.perluKonfirmasi) {
      if (tombol) { tombol.disabled = false; tombol.textContent = lama; }
      const daftar = (d.peringatan || []).join("; ");
      if (window.confirm("Rencana ini membelah set:\n- " + (d.peringatan || []).join("\n- ") + "\n\nTetap simpan?")) return spKmsMkKirim_(tombol, true);
      spKmsPesan_("Belum disimpan -- set terbelah: " + daftar + ". Ubah isi per karung lalu Susun ulang.", false);
      return;
    }
    SP_KMS.mk = null;
    const kb = d.karungBaru || [], kode = function (id) { return String(id).slice(-3); };
    spKmsPesan_(d.sudahTercatat ? "Rencana ini sudah tersimpan sebelumnya (kiriman yang sama)." :
      (kb.length ? kb.length + " karung baru (" + kode(kb[0]) + (kb.length > 1 ? "–" + kode(kb[kb.length - 1]) : "") + "), " : "") + (d.diisi || 0) + " plastik masuk karung, " +
      (d.ditutup || []).length + " karung ditutup." + ((d.peringatan || []).length ? " PERINGATAN: " + d.peringatan.join("; ") + "." : ""), true);
    spMuatKemas_(true);
  }).catch(function (e) {
    if (!e.jaringan && typeof rjdKunciLepas_ === "function") rjdKunciLepas_(kunci);
    SP_KMS.mengirim = false; if (tombol) { tombol.disabled = false; tombol.textContent = lama; }
    spKmsPesan_(e.jaringan ? "Jawaban server tidak sampai -- MUNGKIN sudah tersimpan. Tekan lagi TANPA mengubah rencana: server mengenali kiriman yang sama." : "Tidak tersimpan: " + e.message, false);
  });
}
function spKmsDetailHtml_() {
  const dt = SP_KMS.detail, d = SP_KMS.data; if (!dt || !dt.packing) return "";
  const esc = rjdEscapeHtml_, pk = dt.packing, draft = pk.status === "Draft", bolehIsi = spKmsBolehIsi_() && draft, putus = spKmsBolehPutus_();
  const mati = function (boleh, alasan) { return boleh ? '' : ' disabled title="' + esc(alasan) + '"'; };
  const kepala = '<h3 class="sp-judul">T' + pk.kirimanKe + ' &#183; ' + esc(pk.idPacking) + ' <span class="sp-kms-st sp-kms-st-' + esc(String(pk.status).toLowerCase()) + '">' + esc(pk.status) + '</span></h3>' +
    '<p class="sp-info">' + pk.plastik + ' plastik &#183; ' + pk.karung + ' karung &#183; <b>' + pk.pcs + ' pcs</b>' + (pk.beratKg ? ' &#183; ' + spKmsKg_(pk.beratKg) + ' kg' : '') +
    (pk.plastikTanpaKarung ? ' &#183; <span class="sp-kms-minus">' + pk.plastikTanpaKarung + ' plastik belum masuk karung</span>' : '') + (pk.karungTerbuka ? ' &#183; ' + pk.karungTerbuka + ' karung terbuka' : '') +
    ' &#183; isi standar ' + pk.isiStandar + (pk.alasanBatal ? ' &#183; batal: ' + esc(pk.alasanBatal) : '') +
    // 3C (butuh gs >= @452): SJ yang terbit dari packing ini, dengan tautan cetaknya
    (pk.idPengiriman ? ' &#183; SJ <a class="sp-kms-sjlink" target="_blank" rel="noopener" href="' + esc('/p/cetak.html?jenis=suratjalan&id=' + encodeURIComponent(pk.idPengiriman)) + '">' + esc(pk.idPengiriman) + '</a>' : '') +
    // 4C (butuh gs >= @454): penerimaan -- tanggal & nama penerima dari Tanda Terima
    (pk.status === "Diterima" ? ' &#183; <span class="sp-kms-diterima">diterima ' + rjdLpTgl_(pk.tanggalDiterima) + (pk.diterimaOleh ? ' oleh ' + esc(pk.diterimaOleh) : '') + '</span>' : '') + '</p>' +
    (((dt.set || {}).peringatan || []).length ? '<div class="sp-kms-awas"><b>Karung tertutup tidak seimbang</b> (peringatan, bukan pemblokir): ' +
      dt.set.peringatan.map(function (x) { return esc(x); }).join("; ") + '</div>' : '') +   // 1E
    spKmsSusulanHtml_(dt);   // D23: kosong untuk packing biasa
  const susulan = spKmsSusulan_(), kataSiap = susulan ? "sisa" : "siap";
  const pilihan = (d.item || []).filter(function (o) { return spKmsSiap_(o) > 0 && o.idDetailOrder; });
  const form = draft ? '<div class="sp-kms-blok"><h4>Tambah plastik</h4><div class="sp-kms-form">' +
    '<label class="sp-kms-f sp-kms-f-item">Item<select id="sp-kms-item">' + (pilihan.length ? pilihan.map(function (o) { return '<option value="' + esc(o.idDetailOrder) + '">' + esc(spKmsLabel_(o)) + ' (' + kataSiap + ' ' + spKmsSiap_(o) + ')</option>'; }).join("") : '<option value="">' + (susulan ? '(isi surat jalan sudah terpacking semua)' : '(tidak ada yang siap)') + '</option>') + '</select></label>' +
    '<label class="sp-kms-f">Status barang<select id="sp-kms-status">' + ((d.konstanta || {}).statusBarang || ["Normal", "Noda", "Tanpa Label"]).map(function (s) { return '<option>' + esc(s) + '</option>'; }).join("") + '</select></label>' +
    '<label class="sp-kms-f sp-kms-f-angka">Total pcs<input id="sp-kms-total" type="text" inputmode="numeric"/></label>' +
    '<label class="sp-kms-f sp-kms-f-angka">Isi per plastik<input id="sp-kms-isiplastik" type="text" inputmode="numeric" value="' + pk.isiStandar + '"/></label>' +
    '<label class="sp-kms-f">Packer<input id="sp-kms-packer" type="text" maxlength="60"/></label>' +
    '<label class="sp-kms-f">Pemeriksa<input id="sp-kms-pemeriksa" type="text" maxlength="60"/></label></div>' +
    '<p class="sp-info" id="sp-kms-pratinjau"></p>' +
    '<button class="sp-simpan-btn" type="button" data-kms-aksi="plastik"' + mati(bolehIsi && pilihan.length, pilihan.length ? "Bukan bagian gudang/packing" : (susulan ? "Isi surat jalan sudah terpacking semua" : "Tidak ada barang siap")) + '>Simpan plastik</button></div>' : '';
  const karung = '<div class="sp-kms-blok"><h4>Karung <span class="sp-kms-sub">saran ' + (dt.saranPlastikKarung || 8) + ' plastik per karung</span></h4>' +
    (dt.karung.length ? dt.karung.map(function (k) {
      const no = "K" + String(k.no).padStart(2, "0"), id = esc(k.idKarung);
      const kanan = k.status === "Terbuka" && draft
        ? '<span class="sp-kms-kr-aksi"><label class="sp-kms-f sp-kms-f-angka">Plastik dari<input type="text" inputmode="numeric" data-kms-dari="' + id + '"/></label>' +
          '<label class="sp-kms-f sp-kms-f-angka">sampai<input type="text" inputmode="numeric" data-kms-sampai="' + id + '"/></label>' +
          '<button class="sp-btn-kecil" type="button" data-kms-aksi="isi-karung" data-id="' + id + '"' + mati(bolehIsi, "Bukan bagian gudang/packing") + '>Masukkan</button>' +
          '<label class="sp-kms-f sp-kms-f-angka">Berat kg<input type="text" inputmode="decimal" data-kms-berat="' + id + '"/></label>' +
          '<button class="sp-btn-kecil" type="button" data-kms-aksi="tutup-karung" data-id="' + id + '"' + mati(bolehIsi, "Bukan bagian gudang/packing") + '>Tutup karung</button>' +
          (k.plastik ? '' : '<button class="sp-btn-kecil sp-btn-bahaya" type="button" data-kms-aksi="batal-karung" data-id="' + id + '"' + mati(bolehIsi, "Bukan bagian gudang/packing") + '>Batalkan</button>') + '</span>'
        : (k.status === "Tertutup" && draft ? '<button class="sp-btn-kecil" type="button" data-kms-aksi="buka-karung" data-id="' + id + '"' + mati(bolehIsi, "Bukan bagian gudang/packing") + '>Buka</button>' : '');
      return '<div class="sp-kms-kr"><span><b>' + no + '</b> <span class="sp-kms-st sp-kms-st-' + esc(k.status.toLowerCase()) + '">' + esc(k.status) + '</span> ' + k.plastik + ' plastik &#183; ' + k.pcs + ' pcs' + (k.beratKg ? ' &#183; ' + spKmsKg_(k.beratKg) + ' kg' : '') + spKmsKondisiHtml_(k) + '</span>' + kanan +
        ((k.set || []).length ? '<div class="sp-kms-krsetwrap">' + k.set.map(spKmsSetBarisHtml_).join("") + '</div>' : '') + '</div>';   // 1E
    }).join("") : '<p class="sp-info">Belum ada karung.</p>') +
    (draft ? spKmsMkHtml_(dt, bolehIsi) : '') +   // 13 Nov 2026: isi & tutup banyak karung sekaligus
    (draft ? '<button class="sp-simpan-btn" type="button" data-kms-aksi="karung-baru"' + mati(bolehIsi, "Bukan bagian gudang/packing") + '>+ Karung baru</button>' : '') + '</div>';
  const kodeK = {}; dt.karung.forEach(function (k) { kodeK[k.idKarung] = { no: "K" + String(k.no).padStart(2, "0"), status: k.status }; });
  const rentang = spKmsRentang_(dt.plastik || []);
  const daftar = '<div class="sp-kms-blok"><h4>Plastik</h4>' + (rentang.length ? '<div class="sp-tabelwrap sp-tabelwrap-kartu"><table class="sp-tabel sp-kms-pl sp-tabel-kartu"><thead><tr><th>Nomor</th><th>Item</th><th>Status</th><th class="num">Pcs</th><th>Karung</th>' + (draft ? '<th></th>' : '') + '</tr></thead><tbody>' +
    rentang.map(function (r) {
      const nom = spKmsNo_(r.awal) + (r.akhir > r.awal ? "–" + spKmsNo_(r.akhir) : ""), n = r.ids.length, kr = r.idKarung ? kodeK[r.idKarung] : null;
      // Sel aksi kosong (rentang di karung TERTUTUP) diberi kelas sendiri: di mode kartu HP ia disembunyikan, bukan jadi baris kosong bergaris.
      const tombolR = (kr && kr.status === "Tertutup" ? '' : '<button class="sp-btn-kecil sp-btn-bahaya" type="button" data-kms-aksi="batal-rentang" data-ids="' + esc(r.ids.join(",")) + '"' + mati(bolehIsi, "Bukan bagian gudang/packing") + '>Batalkan</button>') +
        (kr && kr.status === "Terbuka" ? ' <button class="sp-btn-kecil" type="button" data-kms-aksi="keluar-rentang" data-ids="' + esc(r.ids.join(",")) + '"' + mati(bolehIsi, "Bukan bagian gudang/packing") + '>Keluarkan</button>' : '');
      const aksi = draft ? (tombolR ? '<td class="sp-td-aksi" data-label="">' + tombolR + '</td>' : '<td class="sp-kms-kosong" data-label=""></td>') : '';
      // 1G: plastik gabung -- nama set + warna·size, anggota di bawahnya; isi dihitung SET, pcs = jumlah semua baris isinya
      const selItem = r.gabung ? '<span class="sp-kms-itemset">' + esc(spKmsNamaSet_(r.idSetPO) + ' · ' + r.label) + '<span class="sp-kms-sub">satu plastik: ' + esc(r.gaya.join(" + ")) + '</span></span>'
        : (r.idSetPO ? '<span class="sp-kms-itemset">' + esc(r.label) + '<span class="sp-kms-sub">set ' + esc(spKmsNamaSet_(r.idSetPO)) + '</span></span>' : esc(r.label));
      const selPcs = r.gabung ? (n > 1 ? n + ' × ' + r.qty + ' set = ' + (n * r.qty) + ' set' : r.qty + ' set') + ' (' + r.pcs + ' pcs)' : (n > 1 ? n + ' × ' + r.qty + ' = ' + (n * r.qty) : r.qty);
      return '<tr><td data-label="Nomor"><b>' + nom + '</b></td><td data-label="Item">' + selItem + '</td><td data-label="Status">' + esc(r.statusBarang) + '</td>' +
        '<td class="num" data-label="Pcs">' + selPcs + '</td><td data-label="Karung">' + (kr ? kr.no : '<span class="sp-kms-minus">belum</span>') + '</td>' + aksi + '</tr>';
    }).join("") + '</tbody></table></div>' : '<p class="sp-info">Belum ada plastik.</p>') +
    ((dt.plastik || []).some(function (x) { return x.status !== "Aktif"; }) ? '<p class="sp-kms-sub">' + rjdKmsUnitPlastik_(dt.plastik).filter(function (x) { return x.status !== "Aktif"; }).length + ' plastik dibatalkan (nomornya tidak dipakai ulang).</p>' : '') + spKmsRingkasHtml_(dt.plastik || []) + spKmsRingkasSetHtml_(dt) + '</div>';
  const alasanPutus = "Hanya pemilik atau admin";
  // 3C (butuh gs >= @452): surat jalan TERBIT dari packing Ditutup -- isinya = plastik aktif, tidak bisa diedit di sini (SPEC §7); batal SJ
  // mengembalikan packing ke Ditutup. Tanggal bawaan = hari ini (zona perangkat; server memeriksa periode bulannya).
  const sekarang = new Date(), hariIni = sekarang.getFullYear() + "-" + String(sekarang.getMonth() + 1).padStart(2, "0") + "-" + String(sekarang.getDate()).padStart(2, "0");
  const formTerbit = '<div class="sp-kms-terbit"><h4>Terbitkan surat jalan</h4><p class="sp-info">Isi surat jalan = <b>' + pk.pcs + ' pcs</b> dari ' + pk.plastik + ' plastik dalam ' + pk.karung +
    ' karung &#8212; tidak bisa diubah di surat jalan. Kalau isinya salah, buka kembali packing-nya.</p><div class="sp-kms-form">' +
    '<label class="sp-kms-f">Tanggal kirim<input id="sp-kms-sjtgl" type="date" value="' + hariIni + '"/></label>' +
    '<label class="sp-kms-f">Metode<input id="sp-kms-sjmetode" type="text" maxlength="60" placeholder="mis. Ekspedisi / Diambil"/></label>' +
    '<label class="sp-kms-f">Kurir<input id="sp-kms-sjkurir" type="text" maxlength="60"/></label>' +
    '<label class="sp-kms-f">No. resi<input id="sp-kms-sjresi" type="text" maxlength="80"/></label>' +
    '<label class="sp-kms-f sp-kms-f-item">Catatan<input id="sp-kms-sjcatatan" type="text" maxlength="300"/></label></div>' + spKmsBtjHtml_() +
    '<button class="sp-simpan-btn" type="button" data-kms-aksi="terbit-sj"' + mati(putus, alasanPutus) + '>Terbitkan surat jalan</button></div>';
  const isiPutus = draft
    ? '<label class="sp-kms-f">Diperiksa oleh<input id="sp-kms-diperiksa" type="text" maxlength="60"/></label>' +
      '<button class="sp-simpan-btn" type="button" data-kms-aksi="tutup-packing"' + mati(putus, alasanPutus) + '>' + (susulan ? 'Tutup &amp; tautkan ke ' + esc(susulan.idPengiriman) : 'Tutup packing') + '</button> ' +
      '<button class="sp-btn-kecil sp-btn-bahaya" type="button" data-kms-aksi="batal-packing"' + mati(putus, alasanPutus) + '>Batalkan packing</button>'
    : (pk.status === "Ditutup" ? '<button class="sp-btn-kecil" type="button" data-kms-aksi="buka-packing"' + mati(putus, alasanPutus) + '>Buka kembali</button> ' +
      '<button class="sp-btn-kecil sp-btn-bahaya" type="button" data-kms-aksi="batal-packing"' + mati(putus, alasanPutus) + '>Batalkan packing</button>' + formTerbit
    : (pk.status === "Terbit" && pk.idPengiriman ? (susulan
      // D23: packing susulan yang sudah ditautkan -- isinya salah? Buka kembali melepas tautannya; surat jalan & invoicenya tidak tersentuh
      ? '<p class="sp-info">Packing susulan ini sudah <b>ditautkan</b> ke surat jalan <b>' + esc(pk.idPengiriman) + '</b>. Isi packing-nya salah? Buka kembali: tautannya dilepas, packing kembali Draft, ' +
        'surat jalan dan invoicenya tidak berubah.</p><button class="sp-btn-kecil" type="button" data-kms-aksi="buka-packing"' + mati(putus, alasanPutus) + '>Buka kembali (lepas tautan)</button> '
      : '<p class="sp-info">Surat jalan <b>' + esc(pk.idPengiriman) + '</b> sudah terbit. Batalkan hanya kalau surat jalannya salah dan BELUM ditagih: ' +
      'packing kembali Ditutup, nomornya tidak dipakai ulang.</p>') + '<button class="sp-btn-kecil sp-btn-bahaya" type="button" data-kms-aksi="batal-sj" data-id="' + esc(pk.idPengiriman) + '"' + mati(putus, alasanPutus) + '>Batalkan surat jalan</button>' +
      spKmsFormTerimaHtml_(dt, hariIni, mati(putus, alasanPutus))
    : (pk.status === "Diterima" ? '<p class="sp-info">Diterima <b>' + rjdLpTgl_(pk.tanggalDiterima) + '</b>' + (pk.diterimaOleh ? ' oleh <b>' + esc(pk.diterimaOleh) + '</b>' : '') +
      (pk.penerimaanDicatatOleh ? ' (dicatat ' + esc(pk.penerimaanDicatatOleh) + ')' : '') + (pk.karungBukanBaik ? ' &#183; <span class="sp-kms-minus">' + pk.karungBukanBaik + ' karung bukan Baik</span>' : '') +
      '. Surat jalan ' + esc(pk.idPengiriman) + ' tidak bisa dibatalkan selama penerimaannya tercatat. Salah catat? Batalkan penerimaan: packing kembali Terbit, isi lama tersimpan di riwayat.</p>' +
      '<button class="sp-btn-kecil sp-btn-bahaya" type="button" data-kms-aksi="batal-terima"' + mati(putus, alasanPutus) + '>Batalkan penerimaan</button>'
    : '<p class="sp-info">Tidak ada keputusan untuk status ' + esc(pk.status) + '.</p>'))) +
    (pk.riwayatPenerimaan ? '<details class="sp-kms-riwayat"><summary>Riwayat penerimaan yang dibatalkan (' + pk.riwayatPenerimaan.split("\n").length + ')</summary><div>' +
      pk.riwayatPenerimaan.split("\n").map(function (x) { return '<p>' + esc(x) + '</p>'; }).join("") + '</div></details>' : '');
  const keputusan = '<div class="sp-kms-blok sp-kms-putus"><h4>Keputusan</h4>' + isiPutus +
    (putus ? '' : '<p class="sp-kms-sub">Tutup / buka / batal packing hanya untuk pemilik atau admin.</p>') + '</div>';
  const formSet = draft && ((d.set || []).length || d.setGalat) ? spKmsSetFormHtml_(d, pk, bolehIsi) : '';   // 1E
  // 2B (v422, butuh gs >= @450): dokumen cetak packing -- tab baru; cetak.html memuat datanya sendiri (getPackingCetak), jadi isian layar
  // ini tidak tersentuh. Tautan, bukan tombol: membuka dokumen bukan menulis, dan mode baca-saja tidak menguncinya.
  const cetak = '<div class="sp-kms-cetak"><b>Cetak:</b> ' + [["list", "Packing List"], ["labelplastik", "Label plastik"], ["labelkarung", "Label karung"],
    ["slip", "Slip isi karung"], ["terima", "Tanda Terima"]].map(function (x) {
      return '<a class="sp-btn-kecil" target="_blank" rel="noopener" data-kms-cetak="' + x[0] + '" href="' + esc('/p/cetak.html?jenis=packing&id=' + encodeURIComponent(pk.idPacking) + '&dok=' + x[0]) + '">' + x[1] + '</a>';
    }).join(" ") + '</div>';
  return '<div class="sp-card sp-kms-detail">' + kepala + cetak + form + formSet + karung + daftar + keputusan + '</div>';
}
/**
 * 4C (butuh gs >= @454): form Catat penerimaan untuk packing Terbit -- isinya dari Tanda Terima yang ditandatangani penerima. Kondisi
 * tiap karung SENGAJA kosong di awal (isian otomatis yang salah lebih berbahaya daripada kotak kosong, CLAUDE.md); "Semua Baik" mengisi
 * HANYA yang masih kosong, atas permintaan. Catatan wajib bila bukan Baik (server juga menolak).
 */
const SP_KMS_KONDISI = ["Baik", "Terbuka", "Rusak", "Hilang"];
function spKmsFormTerimaHtml_(dt, hariIni, mati) {
  const esc = rjdEscapeHtml_, kr = (dt.karung || []).filter(function (k) { return k.status !== "Batal"; });
  return '<div class="sp-kms-terima"><h4>Catat penerimaan</h4><p class="sp-info">Isi dari Tanda Terima yang ditandatangani penerima: kondisi tiap karung, nama penerima, ' +
    'tanggal terima. Isi karung <b>Hilang</b> tidak dihitung diterima.</p><div class="sp-kms-form">' +
    '<label class="sp-kms-f">Tanggal terima<input id="sp-kms-trtgl" type="date" value="' + hariIni + '"/></label>' +
    '<label class="sp-kms-f">Nama penerima<input id="sp-kms-trnama" type="text" maxlength="80" placeholder="yang menandatangani"/></label></div>' +
    '<div class="sp-kms-trdaftar">' + kr.map(function (k) {
      const id = esc(k.idKarung);
      return '<div class="sp-kms-trk"><span class="sp-kms-trkode"><b>K' + String(k.no).padStart(2, "0") + '</b><span class="sp-kms-sub">' + k.plastik + ' plastik &#183; ' + k.pcs + ' pcs</span></span>' +
        '<select data-kms-kondisi="' + id + '" aria-label="Kondisi karung K' + String(k.no).padStart(2, "0") + '"><option value="">(pilih kondisi)</option>' +
        SP_KMS_KONDISI.map(function (o) { return '<option>' + o + '</option>'; }).join("") + '</select>' +
        '<input type="text" maxlength="200" data-kms-trcatatan="' + id + '" placeholder="catatan (wajib bila bukan Baik)"/></div>';
    }).join("") + '</div>' +
    '<button class="sp-btn-kecil" type="button" data-kms-aksi="terima-semua-baik">Semua Baik</button> ' +
    '<button class="sp-simpan-btn" type="button" data-kms-aksi="terima"' + mati + '>Catat penerimaan</button></div>';
}
/** Tag kondisi terima satu karung (kosong = belum diterima: tidak ada apa pun, baris karung identik dengan v423). */
function spKmsKondisiHtml_(k) {
  if (!k.kondisiTerima) return "";
  const esc = rjdEscapeHtml_;
  return ' <span class="sp-kms-kond sp-kms-kond-' + esc(String(k.kondisiTerima).toLowerCase()) + '">' + esc(k.kondisiTerima) + '</span>' +
    (k.catatanTerima ? ' <span class="sp-kms-kondket">' + esc(k.catatanTerima) + '</span>' : '');
}
/** Ringkasan isi (SPEC §9): pcs plastik AKTIF per item/warna/size x status barang, plus total. Status berurutan baku (Normal, Noda,
 *  Tanpa Label), status lain di belakangnya; sel nol ditulis "–" supaya angka yang ada menonjol. */
function spKmsRingkasHtml_(plastik) {
  const aktif = plastik.filter(function (x) { return x.status === "Aktif"; }); if (!aktif.length) return "";
  const esc = rjdEscapeHtml_, baku = ["Normal", "Noda", "Tanpa Label"], ada = [], baris = {}, urut = [], kol = {};
  aktif.forEach(function (x) {
    const s = x.statusBarang || "Normal", k = spKmsLabel_(x);
    if (ada.indexOf(s) === -1) ada.push(s);
    if (!baris[k]) { baris[k] = {}; urut.push(k); }
    baris[k][s] = (baris[k][s] || 0) + x.qty; kol[s] = (kol[s] || 0) + x.qty;
  });
  const st = baku.filter(function (s) { return ada.indexOf(s) !== -1; }).concat(ada.filter(function (s) { return baku.indexOf(s) === -1; }));
  const sel = function (v) { return '<td class="num">' + (v ? v : "–") + '</td>'; };
  const jumlah = function (o) { return st.reduce(function (a, s) { return a + (o[s] || 0); }, 0); };
  return '<h4 class="sp-kms-ring-judul">Ringkasan isi</h4><div class="sp-tabelwrap"><table class="sp-tabel sp-kms-ring"><thead><tr><th>Item · warna · size</th>' +
    st.map(function (s) { return '<th class="num">' + esc(s) + '</th>'; }).join("") + '<th class="num">Total</th></tr></thead><tbody>' +
    urut.map(function (k) { return '<tr><td>' + esc(k) + '</td>' + st.map(function (s) { return sel(baris[k][s]); }).join("") + '<td class="num"><b>' + jumlah(baris[k]) + '</b></td></tr>'; }).join("") +
    '</tbody><tfoot><tr><td><b>Total</b></td>' + st.map(function (s) { return '<td class="num"><b>' + kol[s] + '</b></td>'; }).join("") + '<td class="num"><b>' + jumlah(kol) + '</b></td></tr></tfoot></table></div>';
}
/* ============================================================
 * SUBTAB PACKING -- BARANG SET (SPEC-PACKING v0.3 §5.6 rilis 1E, 11 Nov 2026; butuh gs >= @449)
 * ============================================================
 * Keputusan Femri 11 Nov 2026: satu plastik berisi SATU style; anggota satu set dimasukkan ke KARUNG yang sama (mis. 6 plastik outer
 * + 6 plastik dress). Server @449 membuat plastik semua anggota sekaligus & berblok (buatPlastikSet) dan menghitung pasangan per
 * karung; layar ini cuma: form Tambah plastik per set (hanya bila PO punya set aktif), "N set (M pcs)" + peringatan tidak seimbang
 * di tiap karung, ringkasan per set & size, dan nama set di baris plastik. PO tanpa set: HTML IDENTIK byte dengan v420 (jalan146 P).
 * Aturan pasangan warna SAMA dengan gs kmsSatuWarnaSet_: kalau tiap anggota hanya punya satu warna, warna diabaikan (Dress Hitam +
 * Outer Motif tetap sepasang) dan pilihan dipasangkan per size; selain itu per warna + size (K9: default anggota sewarna & sesize).
 * Nomor di pratinjau PERKIRAAN (plastik terbesar packing ini + 1, termasuk yang batal -- D4); server yang memberi nomor di dalam lock.
 */
function spKmsNamaSet_(id) {
  const info = ((SP_KMS.detail || {}).set || {}).info || [], aktif = (SP_KMS.data || {}).set || [];
  const s = info.filter(function (x) { return x.id === id; })[0] || aktif.filter(function (x) { return x.id === id; })[0];
  return s && s.nama ? s.nama : id + " (tidak dikenal)";
}
function spKmsSetDipilih_() {
  const set = (SP_KMS.data || {}).set || [], id = spKmsNilai_("sp-kms-set");
  return set.filter(function (s) { return s.id === id; })[0] || set[0] || null;
}
function spKmsSetSatuWarna_(s) {
  return s.anggota.every(function (a) { const w = {}; (a.item || []).forEach(function (o) { w[o.warna] = true; }); return Object.keys(w).length <= 1; });
}
/** Kombinasi yang dimiliki SEMUA anggota: [{ kunci, label, item: [item per anggota], siapSet }] -- siapSet = siap anggota TERKECIL. */
function spKmsSetKombinasi_(s) {
  const satu = spKmsSetSatuWarna_(s), per = {}, urut = [];
  s.anggota.forEach(function (a, i) {
    (a.item || []).forEach(function (o) {
      const k = satu ? o.size : o.warna + "|" + o.size;
      if (!per[k]) { per[k] = []; urut.push(k); }
      if (!per[k][i]) per[k][i] = o;
    });
  });
  return urut.filter(function (k) { return s.anggota.every(function (a, i) { return per[k][i]; }); }).map(function (k) {
    const it = per[k];
    return { kunci: k, label: satu ? "Size " + it[0].size : it[0].warna + " · " + it[0].size, item: it,
      siapSet: Math.min.apply(null, it.map(function (o) { return spKmsSiap_(o); })) };   // D23: packing susulan -> sisa isi surat jalan
  });
}
function spKmsSetAnggotaHtml_(s) {
  const esc = rjdEscapeHtml_, komb = spKmsSetKombinasi_(s);
  const k0 = komb.filter(function (k) { return k.siapSet > 0; })[0] || komb[0] || null;
  return '<label class="sp-kms-f sp-kms-f-item">Warna · size<select id="sp-kms-setsel">' + (komb.length ? komb.map(function (k) {
      return '<option value="' + esc(k.kunci) + '"' + (k0 && k.kunci === k0.kunci ? ' selected="selected"' : '') + '>' + esc(k.label) + ' (' + (spKmsSusulan_() ? 'sisa ' : 'siap ') + k.siapSet + ' set)</option>';
    }).join("") : '<option value="">(tidak ada warna/size yang dimiliki semua anggota)</option>') + '</select></label>' +
    s.anggota.map(function (a, i) {
      const pilih = k0 ? k0.item[i].idDetailOrder : "";
      return '<label class="sp-kms-f sp-kms-f-item">' + esc(a.style) + '<select data-kms-anggota="' + i + '">' + (a.item || []).map(function (o) {
        return '<option value="' + esc(o.idDetailOrder) + '"' + (o.idDetailOrder === pilih ? ' selected="selected"' : '') + '>' + esc([o.warna, o.size].filter(Boolean).join(" · ")) + ' (' + (spKmsSusulan_() ? 'sisa ' : 'siap ') + spKmsSiap_(o) + ')</option>';
      }).join("") + '</select></label>';
    }).join("");
}
function spKmsSetFormHtml_(d, pk, bolehIsi) {
  const esc = rjdEscapeHtml_, set = d.set || [];
  const galat = d.setGalat ? '<p class="sp-pesan sp-galat">' + esc(d.setGalat) + ' &#8212; form per item di atas tetap bisa dipakai.</p>' : '';
  if (!set.length) return '<div class="sp-kms-blok sp-kms-setform"><h4>Tambah plastik per set</h4>' + galat + '</div>';
  const mati = bolehIsi ? '' : ' disabled title="Bukan bagian gudang/packing"';
  // 1G (K23): pilihan Bungkus HANYA bila server mengenalnya (gs >= 1F mengirim set.bungkusTerakhir) -- server lama akan diam-diam membuat
  // plastik terpisah untuk pilihan "gabung". Awalnya mengikuti plastik aktif terakhir set itu di PO ini; belum ada = terpisah.
  const bisaGabung = set.some(function (s) { return s.bungkusTerakhir !== undefined; }), gabung0 = set[0].bungkusTerakhir === "gabung";
  return '<div class="sp-kms-blok sp-kms-setform"><h4>Tambah plastik per set <span class="sp-kms-sub">' + (bisaGabung ? 'terpisah = satu plastik satu style; gabung = semua anggota satu plastik; anggota satu set masuk karung yang sama'
    : 'satu plastik satu style; anggota satu set masuk karung yang sama') + '</span></h4>' + galat +
    '<div class="sp-kms-form"><label class="sp-kms-f">Set<select id="sp-kms-set">' + set.map(function (s) {
      return '<option value="' + esc(s.id) + '">' + esc(s.nama) + ' (' + s.anggota.map(function (a) { return esc(a.style); }).join(" + ") + ')</option>'; }).join("") + '</select></label></div>' +
    '<div class="sp-kms-form" id="sp-kms-setanggota">' + spKmsSetAnggotaHtml_(set[0]) + '</div>' +
    '<div class="sp-kms-form">' +
      '<label class="sp-kms-f">Status barang<select id="sp-kms-setstatus">' + ((d.konstanta || {}).statusBarang || ["Normal", "Noda", "Tanpa Label"]).map(function (s) { return '<option>' + esc(s) + '</option>'; }).join("") + '</select></label>' +
      (bisaGabung ? '<label class="sp-kms-f sp-kms-f-item">Bungkus<select id="sp-kms-setbungkus"><option value="terpisah"' + (gabung0 ? '' : ' selected="selected"') + '>Terpisah per style</option>' +
        '<option value="gabung"' + (gabung0 ? ' selected="selected"' : '') + '>Gabung satu plastik</option></select></label>' : '') +
      '<label class="sp-kms-f sp-kms-f-angka">Jumlah set<input id="sp-kms-jmlset" type="text" inputmode="numeric"/></label>' +
      '<label class="sp-kms-f sp-kms-f-angka">' + (bisaGabung ? '<span id="sp-kms-setisi-lbl">' + (gabung0 ? 'Set per plastik' : 'Isi per plastik') + '</span>' : 'Isi per plastik') +
        '<input id="sp-kms-setisi" type="text" inputmode="numeric" value="' + pk.isiStandar + '"/></label>' +
      '<label class="sp-kms-f">Packer<input id="sp-kms-setpacker" type="text" maxlength="60"/></label>' +
      '<label class="sp-kms-f">Pemeriksa<input id="sp-kms-setpemeriksa" type="text" maxlength="60"/></label></div>' +
    '<p class="sp-info" id="sp-kms-setpratinjau"></p>' +
    '<button class="sp-simpan-btn" type="button" data-kms-aksi="plastik-set"' + mati + '>Simpan plastik set</button></div>';
}
/** 1G: cara bungkus terpilih -- "gabung" hanya bila kotak Bungkus ada dan memilihnya (server lama tidak punya kotaknya). */
function spKmsSetBungkus_() { const el = document.getElementById("sp-kms-setbungkus"); return el && el.value === "gabung" ? "gabung" : "terpisah"; }
function spKmsSetLabelIsi_() { const l = document.getElementById("sp-kms-setisi-lbl"); if (l) l.textContent = spKmsSetBungkus_() === "gabung" ? "Set per plastik" : "Isi per plastik"; }
/** Ganti set -> Bungkus kembali ke cara bungkus plastik terakhir set ITU (K23). */
function spKmsSetBungkusBawaan_() {
  const el = document.getElementById("sp-kms-setbungkus"), s = spKmsSetDipilih_(); if (!el || !s) return;
  el.value = s.bungkusTerakhir === "gabung" ? "gabung" : "terpisah"; spKmsSetLabelIsi_();
}
/** Item terpilih per anggota (urut susunan set), dari kotak pilihan anggota. */
function spKmsSetItemTerpilih_(s) {
  return s.anggota.map(function (a, i) {
    const el = document.querySelector('#sp-panel-kemas [data-kms-anggota="' + i + '"]'), id = el ? el.value : "";
    return (a.item || []).filter(function (o) { return o.idDetailOrder === id; })[0] || null;
  });
}
function spKmsSetPratinjau_() {
  const el = document.getElementById("sp-kms-setpratinjau"); if (!el) return;
  const s = spKmsSetDipilih_(); if (!s) return;
  const n = parseInt(spKmsNilai_("sp-kms-jmlset"), 10), isi = parseInt(spKmsNilai_("sp-kms-setisi"), 10);
  if (!(n > 0) || !(isi > 0)) { el.textContent = "Isi jumlah set dan isi per plastik."; el.className = "sp-info"; return; }
  let no = 0; ((SP_KMS.detail || {}).plastik || []).forEach(function (x) { no = Math.max(no, x.no || 0); });
  const item = spKmsSetItemTerpilih_(s), penuh = Math.floor(n / isi), sisa = n % isi, nPl = penuh + (sisa ? 1 : 0);
  const kataBatas = spKmsSusulan_() ? "sisa" : "siap", kataLebih = spKmsSusulan_() ? " MELEBIHI isi surat jalan: " : " MELEBIHI siap packing: ";   // D23
  if (spKmsSetBungkus_() === "gabung") {   // 1G: semua anggota SATU plastik -- satu rentang nomor untuk seluruh set, isi dihitung SET
    const kurangG = s.anggota.map(function (a, i) { const o = item[i]; return o && n > spKmsSiap_(o) ? a.style + " " + kataBatas + " " + spKmsSiap_(o) : ""; }).filter(Boolean);
    const bedaG = item.some(function (o) { return o && item[0] && (o.size !== item[0].size || (!spKmsSetSatuWarna_(s) && o.warna !== item[0].warna)); });
    el.textContent = n + " set → " + nPl + " plastik gabung " + spKmsNo_(no + 1) + (nPl > 1 ? "–" + spKmsNo_(no + nPl) : "") + " (" +
      [penuh ? penuh + " × " + isi + " set" : "", sisa ? "1 isi " + sisa + " set" : ""].filter(Boolean).join(" + ") + "), tiap plastik " +
      s.anggota.map(function (a) { return a.style; }).join(" + ") + ". Nomor perkiraan." +
      (kurangG.length ? kataLebih + kurangG.join(", ") + "." : "") + (bedaG ? " Anggota beda warna/size -- pastikan memang pasangannya." : "");
    el.className = "sp-info" + (kurangG.length ? " sp-galat" : "");
    return;
  }
  const kurang = [];
  const bagian = s.anggota.map(function (a, i) {
    const o = item[i], awal = no + 1; no += nPl;
    if (o && n > spKmsSiap_(o)) kurang.push(a.style + " " + kataBatas + " " + spKmsSiap_(o));
    return a.style + (o ? " · " + [o.warna, o.size].filter(Boolean).join(" · ") : "") + ": " + (penuh ? penuh + " × " + isi : "") + (penuh && sisa ? " + " : "") +
      (sisa ? "1 isi " + sisa : "") + " = " + nPl + " plastik, " + spKmsNo_(awal) + (nPl > 1 ? "–" + spKmsNo_(no) : "");
  });
  const beda = item.some(function (o) { return o && item[0] && (o.size !== item[0].size || (!spKmsSetSatuWarna_(s) && o.warna !== item[0].warna)); });
  el.textContent = n + " set → " + bagian.join("; ") + ". Nomor perkiraan, berblok per anggota." +
    (kurang.length ? kataLebih + kurang.join(", ") + "." : "") + (beda ? " Anggota beda warna/size -- pastikan memang pasangannya." : "");
  el.className = "sp-info" + (kurang.length ? " sp-galat" : "");
}
/** Satu kelompok set (karung / ringkasan) dari server: "Set X · M: 72 set (144 pcs)", tidak seimbang menyebut qty tiap anggota. */
function spKmsSetBarisHtml_(r) {
  const esc = rjdEscapeHtml_;
  return '<div class="sp-kms-krset' + (r.seimbang ? '' : ' sp-kms-krset-awas') + '">' + esc(r.nama || spKmsNamaSet_(r.idSet)) +
    (r.warna || r.size ? ' · ' + esc([r.warna, r.size].filter(Boolean).join(" ")) : '') + ': <b>' + r.jumlahSet + ' set</b> (' + r.pcs + ' pcs)' +
    (r.seimbang ? '' : ' &#8212; tidak seimbang: ' + r.anggota.map(function (a) { return esc(a.style) + ' ' + a.qty + (a.bukanAnggota ? ' (bukan anggota)' : ''); }).join(", ")) + '</div>';
}
function spKmsRingkasSetHtml_(dt) {
  const r = ((dt || {}).set || {}).ringkasan || [];
  if (!r.length) return "";
  return '<h4 class="sp-kms-ring-judul">Ringkasan set <span class="sp-kms-sub">set lengkap = qty anggota terkecil; pcs tetap satuan surat jalan &amp; invoice</span></h4>' +
    '<div class="sp-kms-setring">' + r.map(spKmsSetBarisHtml_).join("") + '</div>';
}
function spKmsKetik_(e) {
  const t = e.target || {}, id = t.id;
  if (id === "sp-kms-total" || id === "sp-kms-isiplastik" || id === "sp-kms-item") spKmsPratinjau_();
  // 1E: ganti set -> kotak anggota digambar ulang untuk set itu; ganti warna/size -> tiap anggota ikut (K9: default sewarna & sesize).
  if (id === "sp-kms-set" && e.type === "change") { const w = document.getElementById("sp-kms-setanggota"), s = spKmsSetDipilih_(); if (w && s) w.innerHTML = spKmsSetAnggotaHtml_(s); spKmsSetBungkusBawaan_(); }
  if (id === "sp-kms-setbungkus") spKmsSetLabelIsi_();   // 1G
  if (id === "sp-kms-setsel") {
    const s = spKmsSetDipilih_(), k = s ? spKmsSetKombinasi_(s).filter(function (x) { return x.kunci === t.value; })[0] : null;
    if (k) k.item.forEach(function (o, i) { const el = document.querySelector('#sp-panel-kemas [data-kms-anggota="' + i + '"]'); if (el) el.value = o.idDetailOrder; });
  }
  if (id === "sp-kms-set" || id === "sp-kms-setsel" || id === "sp-kms-jmlset" || id === "sp-kms-setisi" || id === "sp-kms-setbungkus" || (t.hasAttribute && t.hasAttribute("data-kms-anggota"))) spKmsSetPratinjau_();
  // Isi & tutup banyak karung: ubahan per baris disimpan di keadaan (panel digambar ulang dari keadaan); centang Tutup menggambar
  // ulang panelnya supaya ringkasan "N karung ditutup" ikut benar -- ketikan berat TIDAK (fokus kotak tidak dicuri).
  if (SP_KMS.mk && t.getAttribute) {
    const kb = t.getAttribute("data-kms-mk-berat"), kt = t.getAttribute("data-kms-mk-tutup"), u = SP_KMS.mk.ubah;
    if (kb !== null) (u[kb] = u[kb] || {}).berat = t.value;
    if (kt !== null && e.type === "change") {
      (u[kt] = u[kt] || {}).tutup = !!t.checked;
      const w = t.closest(".sp-kms-mk"), dt = SP_KMS.detail; if (w && dt) w.outerHTML = spKmsMkHtml_(dt, spKmsBolehIsi_() && dt.packing.status === "Draft");
    }
  }
}
function spKmsNilai_(id) { const el = document.getElementById(id); return el ? String(el.value || "").trim() : ""; }
/** Jalankan satu aksi tulis: tombol terkunci, kunci kiriman untuk rute pembuat, muat ulang sesudah berhasil. */
/** Jawabannya untuk kartu melayang (rjdKartu_, 15 Des 2026): true = tersimpan, teks = sebab gagal (sama dengan pesan di panel). */
function spKmsJalan_(tombol, action, payload, kunci, suksesTeks) {
  if (SP_KMS.mengirim) return Promise.resolve("Yang tadi masih diproses, tunggu sebentar.");
  if (kunci) payload.idPermintaan = typeof rjdKunciIsian_ === "function" ? rjdKunciIsian_(kunci, payload) : String(Date.now());
  SP_KMS.mengirim = true; const lama = tombol ? tombol.textContent : ""; if (tombol) { tombol.disabled = true; tombol.textContent = "Menyimpan..."; }
  spKmsPesan_("Menyimpan...", true);
  return spKmsPost_(action, payload).then(function (d) {
    if (kunci && typeof rjdKunciLepas_ === "function") rjdKunciLepas_(kunci);
    SP_KMS.mengirim = false;
    spKmsPesan_(typeof suksesTeks === "function" ? suksesTeks(d) : suksesTeks, true);
    spMuatKemas_(true);
    return true;
  }).catch(function (e) {
    if (kunci && !e.jaringan && typeof rjdKunciLepas_ === "function") rjdKunciLepas_(kunci);
    SP_KMS.mengirim = false; if (tombol) { tombol.disabled = false; tombol.textContent = lama; }
    const sebab = e.jaringan ? "Jawaban server tidak sampai -- MUNGKIN sudah tersimpan. Tekan lagi TANPA mengubah isian: server mengenali kiriman yang sama." : "Tidak tersimpan: " + e.message;
    spKmsPesan_(sebab, false);
    return sebab;
  });
}
/** BTJ yang belum dikirim, untuk ikut surat jalan packing ini (15 Des 2026, butuh gs btj.js): di luar karung, kotaknya kosong bawaannya. "" = tidak ada. */
function spKmsBtjHtml_() {
  const esc = rjdEscapeHtml_, sisa = ((SP_KMS.data && SP_KMS.data.btj && SP_KMS.data.btj.catatan) || []).filter(function (c) { return c.sisa > 0; });
  if (!sisa.length) return "";
  return '<div class="sp-kms-btj" id="sp-kms-btj"><b>Barang tidak jadi (BTJ) yang ikut dikirim</b><p class="sp-info">Di luar karung, tidak ditagih. Isi jumlah yang ikut; yang kosong menyusul.</p><div class="sp-kms-form">' +
    sisa.map(function (c) { return '<label class="sp-kms-f sp-kms-f-btj">' + esc([c.warna, c.size].filter(Boolean).join(" ")) + ' &#183; ' + esc(c.alasan || "-") + '<input type="number" inputmode="numeric" min="0" max="' + c.sisa + '" data-kms-btj="' + esc(c.idBtj) + '" placeholder="dari ' + c.sisa + '"/></label>'; }).join("") + '</div></div>';
}
/** { daftar, pcs, belum, sebab } dari kotak BTJ form terbit. */
function spKmsBtjKetik_() {
  const h = { daftar: [], pcs: 0, belum: 0, sebab: "" };
  document.querySelectorAll("#sp-panel-kemas [data-kms-btj]").forEach(function (x) {
    const v = Number(x.value) || 0, maks = Number(x.max);
    if (v < 0 || Math.floor(v) !== v) h.sebab = "Jumlah BTJ harus bilangan bulat."; else if (v > maks) h.sebab = "Jumlah BTJ melebihi yang belum dikirim (" + maks + ").";
    h.belum += Math.max(0, maks - v); if (v > 0) { h.pcs += v; h.daftar.push({ idBtj: x.getAttribute("data-kms-btj"), jumlah: v }); }
  });
  return h;
}
/** Kartu alasan pembatalan packing / penerimaan / surat jalan (kotak tanya peramban sampai v521). Minimal 5 huruf, seperti dulu. */
function spKmsKartuBatal_(o) {
  rjdKartu_({ id: o.id, judul: o.judul, siapa: '<b>' + rjdEscapeHtml_(o.nomor) + '</b>' + (o.sebut ? ' &#183; ' + rjdEscapeHtml_(o.sebut) : ''), ket: o.ket,
    isian: [{ nama: "alasan", label: "Alasan", min: 5, maks: 300, petunjuk: o.contoh }], tombol: o.tombol, bahaya: true, kirim: function (n) { return o.kirim(n.alasan); } });
}
function spKmsKlik_(e) {
  const t = e.target && e.target.closest ? e.target.closest("[data-kms-aksi]") : null; if (!t || t.disabled) return;
  const aksi = t.getAttribute("data-kms-aksi"), id = t.getAttribute("data-id") || "", dt = SP_KMS.detail, pk = dt && dt.packing ? dt.packing.idPacking : "";
  if (aksi === "segarkan") { spMuatKemas_(); return; }
  if (aksi === "pilih") { SP_KMS.pilih = id; spMuatKemas_(); return; }
  if (aksi === "togelBatal") {   // cara 3: hanya kartu daftar yang digambar ulang -- tanpa fetch, isian form di bawahnya utuh
    SP_KMS.tampilBatal = !SP_KMS.tampilBatal;
    const kartu = t.closest(".sp-card"); if (kartu) kartu.outerHTML = spKmsKartuDaftarHtml_();
    return;
  }
  // Isi & tutup banyak karung: buka / susun ulang / tutup panel = tanpa fetch, hanya panelnya yang digambar ulang (isian form lain utuh)
  if (aksi === "mk-buka" || aksi === "mk-susun" || aksi === "mk-tutuppanel") {
    if (!dt || !dt.packing) return;
    if (aksi === "mk-buka") { const bw = spKmsMkBawaan_(dt); SP_KMS.mk = { idPacking: dt.packing.idPacking, isi: bw.isi, berat: bw.berat, ubah: {} }; }
    if (aksi === "mk-tutuppanel") SP_KMS.mk = null;
    if (aksi === "mk-susun" && SP_KMS.mk) {
      const isi = spKmsNilai_("sp-kms-mk-isi");
      if (!/^\d+$/.test(isi) || parseInt(isi, 10) < 1) { spKmsPesan_("Isi per karung harus bilangan bulat 1 atau lebih.", false); return; }
      SP_KMS.mk.isi = parseInt(isi, 10); SP_KMS.mk.berat = spKmsNilai_("sp-kms-mk-beratsemua"); SP_KMS.mk.ubah = {};
    }
    const w = t.closest(".sp-kms-mk"); if (w) w.outerHTML = spKmsMkHtml_(dt, spKmsBolehIsi_() && dt.packing.status === "Draft");
    return;
  }
  if (SP_KMS.mengirim) return;
  if (aksi === "mk-simpan") { spKmsMkKirim_(t, false); return; }
  if (aksi === "buat") { spKmsJalan_(t, "buatPacking", { idPurchaseOrder: window.SP_PO_AKTIF }, "kms-buat:" + window.SP_PO_AKTIF, function (d) { SP_KMS.pilih = d.idPacking; return d.sudahTercatat ? "Packing " + d.idPacking + " sudah dibuat sebelumnya (kiriman yang sama)." : "Packing " + d.idPacking + " (kiriman ke-" + d.kirimanKe + ") dibuat."; }); return; }
  // D23 (butuh gs >= @487): packing susulan untuk surat jalan yang dibuat langsung. Server menolak SJ batal / yang sudah berpacking / yang
  // isinya tidak ada di Detail PO, dan PO yang masih punya packing Draft.
  if (aksi === "buat-susulan") {
    if (!window.confirm("Buat packing susulan untuk surat jalan " + id + "?\n\nIsi karung & plastiknya dicatat di sini, lalu ditautkan ke surat jalan itu. Nomor surat jalan dan invoice tidak berubah.")) return;
    spKmsJalan_(t, "buatPacking", { idPurchaseOrder: window.SP_PO_AKTIF, susulanUntukSJ: id }, "kms-susulan:" + id, function (d) {
      SP_KMS.pilih = d.idPacking;
      return d.sudahTercatat ? "Packing " + d.idPacking + " sudah dibuat sebelumnya (kiriman yang sama)." : "Packing susulan " + d.idPacking + " (kiriman ke-" + d.kirimanKe + ") dibuat untuk surat jalan " + id + ".";
    });
    return;
  }
  if (aksi === "plastik") {
    const total = spKmsNilai_("sp-kms-total"), isi = spKmsNilai_("sp-kms-isiplastik"), packer = spKmsNilai_("sp-kms-packer"), ido = spKmsNilai_("sp-kms-item");
    const item = ((SP_KMS.data || {}).item || []).filter(function (o) { return o.idDetailOrder === ido; })[0];
    const n = parseInt(total, 10), nIsi = parseInt(isi, 10);
    if (!(String(n) === total && n > 0)) { spKmsPesan_("Total pcs harus bilangan bulat lebih dari 0.", false); return; }
    if (!(String(nIsi) === isi && nIsi > 0)) { spKmsPesan_("Isi per plastik harus bilangan bulat lebih dari 0.", false); return; }
    if (dt.packing.isiStandar && nIsi > dt.packing.isiStandar) { spKmsPesan_("Isi per plastik paling banyak " + dt.packing.isiStandar + " (isi standar packing ini).", false); return; }
    if (!packer) { spKmsPesan_("Nama packer wajib diisi.", false); return; }
    if (item && n > spKmsSiap_(item)) { spKmsPesan_(spKmsSusulan_() ? "Melebihi isi surat jalan " + spKmsLabel_(item) + ": sisa " + spKmsSiap_(item) + " pcs." : "Melebihi siap packing " + spKmsLabel_(item) + ": siap " + item.siap + " pcs.", false); return; }
    spKmsJalan_(t, "buatPlastikBatch", { idPacking: pk, idDetailOrder: ido, statusBarang: spKmsNilai_("sp-kms-status"), totalPcs: total, isi: isi, packer: packer, pemeriksa: spKmsNilai_("sp-kms-pemeriksa") },
      "kms-plastik:" + pk, function (d) { return d.jumlahPlastik + " plastik tersimpan" + (d.sudahTercatat ? " (sudah tercatat sebelumnya)" : "") + (d.sisa ? " -- plastik terakhir isi " + d.sisa : "") + "." + (d.info ? " " + d.info : ""); });
    return;
  }
  // 1E (butuh gs >= @449): plastik semua anggota satu set sekaligus -- server menulisnya BERBLOK dalam satu lock, dan menolak SELURUH
  // permintaan kalau satu anggota kurang siap. Pemeriksaan di sini cuma menghemat satu putaran; penjaganya tetap di server.
  if (aksi === "plastik-set") {
    const s = spKmsSetDipilih_(); if (!s) return;
    const jml = spKmsNilai_("sp-kms-jmlset"), isi = spKmsNilai_("sp-kms-setisi"), packer = spKmsNilai_("sp-kms-setpacker");
    const n = parseInt(jml, 10), nIsi = parseInt(isi, 10), item = spKmsSetItemTerpilih_(s);
    const gabung = spKmsSetBungkus_() === "gabung", kataIsi = gabung ? "Set per plastik" : "Isi per plastik";   // 1G (K24: isi gabung = SET)
    if (!(String(n) === jml && n > 0)) { spKmsPesan_("Jumlah set harus bilangan bulat lebih dari 0.", false); return; }
    if (!(String(nIsi) === isi && nIsi > 0)) { spKmsPesan_(kataIsi + " harus bilangan bulat lebih dari 0.", false); return; }
    if (dt.packing.isiStandar && nIsi > dt.packing.isiStandar) { spKmsPesan_(kataIsi + " paling banyak " + dt.packing.isiStandar + " (isi standar packing ini).", false); return; }
    if (!packer) { spKmsPesan_("Nama packer wajib diisi.", false); return; }
    if (item.some(function (o) { return !o; })) { spKmsPesan_("Pilih warna/size untuk tiap anggota set.", false); return; }
    const sus = !!spKmsSusulan_();   // D23: batasnya sisa isi surat jalan
    const kurang = s.anggota.map(function (a, i) { return n > spKmsSiap_(item[i]) ? a.style + " " + [item[i].warna, item[i].size].filter(Boolean).join(" ") + (sus ? " sisa " : " siap ") + spKmsSiap_(item[i]) : ""; }).filter(Boolean);
    if (kurang.length) { spKmsPesan_((sus ? "Melebihi isi surat jalan untuk " : "Melebihi siap packing untuk ") + n + " set: " + kurang.join("; ") + ". Tidak ada plastik yang dibuat.", false); return; }
    // 1G: bungkus dikirim HANYA untuk gabung -- payload terpisah identik dengan sebelum 1G (server menganggap kosong = terpisah)
    spKmsJalan_(t, "buatPlastikSet", Object.assign({ idPacking: pk, idSetPO: s.id, jumlahSet: jml, isi: isi, statusBarang: spKmsNilai_("sp-kms-setstatus"), packer: packer,
      pemeriksa: spKmsNilai_("sp-kms-setpemeriksa"), anggota: item.map(function (o) { return { idDetailOrder: o.idDetailOrder }; }) }, gabung ? { bungkus: "gabung" } : {}), "kms-plastikset:" + pk, function (d) {
      if (d.sudahTercatat) return d.jumlahPlastik + " plastik set ini sudah tercatat sebelumnya (kiriman yang sama).";
      const nomor = function (ids) { const a = String(ids[0] || "").split("-").pop(), b = String(ids[ids.length - 1] || "").split("-").pop(); return ids.length > 1 ? a + "–" + b : a; };
      if (gabung && d.bungkus !== "gabung") return "PERHATIAN: server belum mengenal bungkus gabung -- " + d.jumlahPlastik + " plastik dibuat TERPISAH per style. Batalkan plastik itu dan hubungi admin.";
      if (gabung) { const a0 = (d.perAnggota || [])[0] || {};
        return d.jumlahSet + " set " + d.namaSet + " tersimpan: " + d.jumlahPlastik + " plastik gabung " + nomor(d.idPlastik || []) + (a0.sisa ? " (terakhir isi " + a0.sisa + " set)" : "") + "." + (d.info ? " " + d.info : ""); }
      return d.jumlahSet + " set " + d.namaSet + " tersimpan: " + (d.perAnggota || []).map(function (a) {
        return a.style + " " + a.jumlahPlastik + " plastik " + nomor(a.idPlastik || []) + (a.sisa ? " (terakhir isi " + a.sisa + ")" : ""); }).join("; ") + "." + (d.info ? " " + d.info : "");
    });
    return;
  }
  if (aksi === "karung-baru") { spKmsJalan_(t, "buatKarung", { idPacking: pk }, "kms-karung:" + pk + ":" + (dt.karung || []).length, function (d) { return "Karung " + d.idKarung.slice(-3) + " dibuat."; }); return; }
  if (aksi === "isi-karung") {
    const dari = parseInt((document.querySelector('[data-kms-dari="' + id + '"]') || {}).value, 10), sampai = parseInt((document.querySelector('[data-kms-sampai="' + id + '"]') || {}).value, 10);
    if (!(dari > 0) || !(sampai >= dari)) { spKmsPesan_("Isi nomor plastik dari dan sampai (mis. 1 sampai 8).", false); return; }
    const ids = rjdKmsUnitPlastik_(dt.plastik || []).filter(function (x) { return x.status === "Aktif" && !x.idKarung && x.no >= dari && x.no <= sampai; }).map(function (x) { return x.idPlastik; });   // 1G: satu ID per plastik
    if (!ids.length) { spKmsPesan_("Tidak ada plastik aktif tanpa karung di nomor " + spKmsNo_(dari) + "–" + spKmsNo_(sampai) + ".", false); return; }
    spKmsJalan_(t, "masukkanPlastikKeKarung", { idKarung: id, idPlastik: ids }, null, function (d) { return d.dimasukkan + " plastik masuk karung " + id.slice(-3) + "."; }); return;
  }
  if (aksi === "tutup-karung") {
    const berat = String((document.querySelector('[data-kms-berat="' + id + '"]') || {}).value || "").trim();
    if (!berat) { spKmsPesan_("Isi berat karung (kg) sebelum ditutup.", false); return; }
    spKmsJalan_(t, "tutupKarung", { idKarung: id, beratKg: berat }, null, function (d) { return "Karung " + id.slice(-3) + " ditutup: " + d.plastik + " plastik, " + d.pcs + " pcs, " + spKmsKg_(d.beratKg) + " kg." + ((d.peringatan || []).length ? " PERINGATAN: " + d.peringatan.join("; ") + "." : ""); }); return;
  }
  if (aksi === "buka-karung") { spKmsJalan_(t, "bukaKarung", { idKarung: id }, null, "Karung " + id.slice(-3) + " dibuka."); return; }
  if (aksi === "batal-karung") { spKmsJalan_(t, "batalkanKarung", { idKarung: id }, null, "Karung " + id.slice(-3) + " dibatalkan."); return; }
  if (aksi === "batal-rentang" || aksi === "keluar-rentang") {
    const ids = String(t.getAttribute("data-ids") || "").split(",").filter(Boolean);
    if (aksi === "batal-rentang") {
      // D4 diubah 14 Nov 2026 (gs >= @464): nomor batal DI UJUNG dipakai lagi oleh plastik berikutnya -- label lamanya harus dibuang.
      if (!window.confirm("Batalkan " + ids.length + " plastik? Kalau nomornya paling akhir, plastik berikutnya akan memakai nomor itu lagi -- buang label lamanya.")) return;
      spKmsJalan_(t, "batalkanPlastik", { idPacking: pk, idPlastik: ids }, null, function (d) { return d.dibatalkan + " plastik dibatalkan."; });
    } else spKmsJalan_(t, "keluarkanPlastikDariKarung", { idPacking: pk, idPlastik: ids }, null, function (d) { return d.dikeluarkan + " plastik dikeluarkan dari karung."; });
    return;
  }
  if (aksi === "tutup-packing") {
    const sus = spKmsSusulan_();   // D23: Tutup packing susulan = tautkan ke surat jalannya (server menolak kalau isinya belum sama persis)
    if (sus && !window.confirm("Tutup packing " + pk + " dan tautkan ke surat jalan " + sus.idPengiriman + "?\n\nIsi packing harus sama persis dengan isi surat jalan itu (" + sus.total + " pcs). Nomor surat jalan dan invoice tidak berubah.")) return;
    spKmsJalan_(t, "tutupPacking", { idPacking: pk, diperiksaOleh: spKmsNilai_("sp-kms-diperiksa") }, null, function (d) {
      const isi = d.sudahDitutup ? "" : ": " + d.plastik + " plastik, " + d.karung + " karung, " + d.pcs + " pcs, " + spKmsKg_(d.beratKg) + " kg";
      if (d.ditautkan) return "Packing ditutup dan DITAUTKAN ke surat jalan " + d.idPengiriman + isi + ". Nomor surat jalan dan invoice tidak berubah." + (d.peringatan ? " " + d.peringatan : "");
      if (sus) return "PERHATIAN: server belum mengenal packing susulan -- packing hanya ditutup, BELUM ditautkan ke surat jalan " + sus.idPengiriman + ". Hubungi admin.";
      return "Packing ditutup" + isi + "." + (d.peringatan ? " " + d.peringatan : "");
    });
    return;
  }
  if (aksi === "buka-packing") { spKmsJalan_(t, "bukaPacking", { idPacking: pk }, null, function (d) { return d && d.susulanDilepas ? "Tautan ke surat jalan " + d.idPengiriman + " dilepas; packing kembali Draft. Surat jalan dan invoicenya tidak berubah." : "Packing dibuka kembali (Draft)."; }); return; }
  if (aksi === "batal-packing") {
    spKmsKartuBatal_({ id: "sp-kms-batal-packing", judul: "Batalkan packing", nomor: pk, sebut: (SP_KMS.data && SP_KMS.data.idPurchaseOrder) || "", tombol: "Batalkan packing", contoh: "mis. salah pilih PO",
      kirim: function (alasan) { return spKmsJalan_(t, "batalkanPacking", { idPacking: pk, alasan: alasan }, null, "Packing " + pk + " dibatalkan."); } });
    return;
  }
  // 3C (butuh gs >= @452): terbit & batal surat jalan. Server menolak yang bukan pemilik/admin, packing yang bukan Ditutup, isi yang berubah
  // sesudah ditutup, siap kirim minus, dan periode tertutup -- pemeriksaan di sini cuma menghemat satu putaran.
  if (aksi === "terbit-sj") {
    const tgl = spKmsNilai_("sp-kms-sjtgl");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) { spKmsPesan_("Tanggal kirim wajib diisi.", false); return; }
    const btj = spKmsBtjKetik_(); if (btj.sebab) { spKmsPesan_(btj.sebab, false); return; }
    if (!window.confirm("Terbitkan surat jalan untuk " + pk + " (" + dt.packing.pcs + " pcs, " + dt.packing.karung + " karung" + (btj.pcs ? ", ditambah BTJ " + btj.pcs + " pcs" : "") + ") bertanggal " + tgl + "?" +
      (btj.belum ? "\n\nMasih ada " + btj.belum + " pcs BTJ yang TIDAK ikut surat jalan ini. Bisa dikirim belakangan." : ""))) return;
    const isiTerbit = { idPacking: pk, tanggal: tgl, metodePengiriman: spKmsNilai_("sp-kms-sjmetode"), kurir: spKmsNilai_("sp-kms-sjkurir"),
      noResi: spKmsNilai_("sp-kms-sjresi"), catatan: spKmsNilai_("sp-kms-sjcatatan") };
    if (btj.daftar.length) isiTerbit.btj = btj.daftar;   // payload PO tanpa BTJ identik v525
    spKmsJalan_(t, "terbitkanSJDariPacking", isiTerbit, "kms-terbit:" + pk, function (d) {
        if (d.sudahTerbit) return "Surat jalan " + d.idPengiriman + " sudah terbit sebelumnya -- tidak terbit dua kali.";
        if (d.dilanjutkan) return "Surat jalan " + d.idPengiriman + " sudah tertulis sebelumnya; packing kini ditandai Terbit (tidak terbit dua kali).";
        return "Surat jalan " + d.idPengiriman + " terbit: " + d.totalQty + " pcs, " + d.totalKarung + " karung, " + d.totalPlastik + " plastik" + (d.totalBtj ? ", BTJ " + d.totalBtj + " pcs" : "") + "." + ((d.info || []).length ? " Info: " + d.info.join("; ") + "." : "");
      });
    return;
  }
  // 4C (butuh gs >= @454): penerimaan per karung. Server menolak yang bukan pemilik/admin, packing yang bukan Terbit, SJ batal, karung yang
  // kurang/asing, catatan kosong untuk yang bukan Baik, dan tanggal sebelum SJ / di masa depan -- pemeriksaan di sini cuma menghemat putaran.
  if (aksi === "terima-semua-baik") {
    document.querySelectorAll("#sp-panel-kemas [data-kms-kondisi]").forEach(function (s) { if (!s.value) s.value = "Baik"; });
    return;
  }
  if (aksi === "terima") {
    const tgl = spKmsNilai_("sp-kms-trtgl"), nama = spKmsNilai_("sp-kms-trnama");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) { spKmsPesan_("Tanggal terima wajib diisi.", false); return; }
    if (!nama) { spKmsPesan_("Nama penerima wajib diisi (yang menandatangani Tanda Terima).", false); return; }
    const kode = {}; (dt.karung || []).forEach(function (k) { kode[k.idKarung] = "K" + String(k.no).padStart(2, "0"); });
    const karung = Array.prototype.map.call(document.querySelectorAll("#sp-panel-kemas [data-kms-kondisi]"), function (s) {
      const idK = s.getAttribute("data-kms-kondisi"), c = document.querySelector('#sp-panel-kemas [data-kms-trcatatan="' + idK + '"]');
      return { idKarung: idK, kondisi: s.value, catatan: c ? String(c.value || "").trim() : "" };
    });
    const kosong = karung.filter(function (x) { return !x.kondisi; }).map(function (x) { return kode[x.idKarung]; });
    if (kosong.length) { spKmsPesan_("Kondisi belum dipilih untuk " + kosong.join(", ") + ".", false); return; }
    const tanpaKet = karung.filter(function (x) { return x.kondisi !== "Baik" && x.catatan.length < 3; }).map(function (x) { return kode[x.idKarung] + " (" + x.kondisi + ")"; });
    if (tanpaKet.length) { spKmsPesan_("Catatan wajib untuk karung bukan Baik: " + tanpaKet.join(", ") + ".", false); return; }
    const bukan = karung.filter(function (x) { return x.kondisi !== "Baik"; }).map(function (x) { return kode[x.idKarung] + " " + x.kondisi; });
    if (!window.confirm("Catat penerimaan " + pk + " (surat jalan " + dt.packing.idPengiriman + "): " + karung.length + " karung" + (bukan.length ? ", bukan Baik: " + bukan.join(", ") : ", semua Baik") +
      ", diterima " + tgl + " oleh " + nama + "?\nSesudah dicatat, surat jalannya tidak bisa dibatalkan (kecuali penerimaannya dibatalkan)." )) return;
    spKmsJalan_(t, "catatPenerimaanPacking", { idPacking: pk, tanggal: tgl, namaPenerima: nama, karung: karung }, "kms-terima:" + pk, function (d) {
      if (d.sudahDiterima) return "Penerimaan " + pk + " sudah tercatat sebelumnya -- tidak dicatat dua kali.";
      return "Penerimaan dicatat: " + d.karung + " karung, diterima " + d.pcsDiterima + " pcs" + (d.pcsHilang ? ", HILANG " + d.pcsHilang + " pcs" : "") +
        ((d.bukanBaik || []).length ? "; bukan Baik: " + d.bukanBaik.map(function (b) { return b.kode + " " + b.kondisi; }).join(", ") : "") + ".";
    });
    return;
  }
  if (aksi === "batal-terima") {
    spKmsKartuBatal_({ id: "sp-kms-batal-terima", judul: "Batalkan penerimaan", nomor: pk, sebut: dt.packing.idPengiriman || "", tombol: "Batalkan penerimaan", contoh: "mis. salah catat kondisi karung",
      ket: "Packing kembali Terbit; isi penerimaan lama tersimpan di riwayat.",
      kirim: function (alasan) {
        return spKmsJalan_(t, "batalkanPenerimaanPacking", { idPacking: pk, alasan: alasan }, null, function (d) {
          return d.sudahDibatalkan ? "Penerimaan " + pk + " sudah dibatalkan sebelumnya" + (d.karungDibersihkan ? " (sisa kondisi " + d.karungDibersihkan + " karung dibersihkan)" : "") + "."
            : "Penerimaan dibatalkan; packing kembali Terbit -- catat ulang penerimaannya, atau batalkan surat jalannya."; });
      } });
    return;
  }
  if (aksi === "batal-sj") {
    spKmsKartuBatal_({ id: "sp-kms-batal-sj", judul: "Batalkan surat jalan", nomor: id, sebut: pk, tombol: "Batalkan surat jalan", contoh: "mis. salah tanggal kirim",
      ket: "Nomornya tidak dipakai ulang; packing kembali Ditutup.",
      kirim: function (alasan) {
        return spKmsJalan_(t, "batalkanSJ", { idPengiriman: id, alasan: alasan }, null, function (d) {
          return "Surat jalan " + d.idPengiriman + (d.sudahBatal ? " sudah dibatalkan sebelumnya" : " dibatalkan") + (d.packingKembali ? "; packing kembali Ditutup." : "."); });
      } });
  }
}
