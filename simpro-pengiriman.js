/**
 * ============================================================
 * SIMPRO -- simpro-pengiriman
 * ============================================================
 * Halaman PENGIRIMAN (pengiriman.html).
 *
 * Fokusnya SATU pertanyaan: order mana yang belum selesai dikirim, dan kurang
 * berapa. Itu sebabnya kolom utamanya "Sisa", bukan daftar pengiriman apa
 * adanya -- daftar mentah sudah bisa dilihat di AppSheet.
 *
 * SESI LOGIN DIPAKAI BERSAMA dengan Dashboard & Daftar Order
 * (localStorage "db_session").
 *
 * DIMUAT DI : pengiriman.html
 * URUTAN    : simpro-global.js WAJIB lebih dulu.
 *
 * JANGAN diunggah ke Apps Script. Ini kode BROWSER, bukan server.
 */

const KR_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const KR_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";

let KR_ID_TOKEN = null;

function krShow(id){
  ["kr-login-box", "kr-loading", "kr-isi"].forEach(function(x){
    const el = document.getElementById(x);
    if(el) el.classList.add("hidden");
  });
  const t = document.getElementById(id);
  if(t) t.classList.remove("hidden");
}

function krBacaSesi_(){
  try{
    const raw = localStorage.getItem("db_session");
    if(!raw) return null;
    const data = JSON.parse(raw);
    if(!data.exp || data.exp * 1000 <= Date.now()) return null;
    return data.token;
  }catch(e){ return null; }
}

function krSimpanSesi_(token){
  try{
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    localStorage.setItem("db_session", JSON.stringify({ token: token, exp: payload.exp }));
  }catch(e){}
}

function krHandleGoogleLogin(response){
  KR_ID_TOKEN = response.credential;
  krSimpanSesi_(response.credential);
  krMulai();
}

function krLogout(){
  KR_ID_TOKEN = null;
  // Daftar yang masih dimuat tidak dipakai lagi: jawabannya akan membuka halaman yang baru ditinggalkan. Tabel dari data tersimpan milik orang ini
  // juga tidak bertahan: kalau muatan orang berikutnya gagal, yang tampil sebabnya.
  KR_MUAT_PAKAI = ++KR_MUAT_URUT; KR_SNAP_WAKTU = null;
  if(typeof rjdSnapshotBarHapus_ === "function") rjdSnapshotBarHapus_("kr-tabel");
  try{ localStorage.removeItem("db_session"); }catch(e){}
  if(typeof google !== "undefined" && google.accounts) google.accounts.id.disableAutoSelect();
  ["kr-nav-logout", "kr-nav-refresh"].forEach(function(id){
    const el = document.getElementById(id);
    if(el) el.classList.add("hidden");
  });
  krShow("kr-login-box");
}

function krMulai() {
  // ---------- SATPAM HALAMAN (Lapis 2, 6 Agustus 2026) ----------
  // Isi lama fungsi ini dipindah UTUH ke krMulaiIsi_ di bawah; yang berubah cuma
  // ada gerbang di depannya. Login Google berhasil untuk email siapa pun --
  // itu bukti kepemilikan email, bukan bukti hak masuk. Tanpa gerbang ini,
  // klien yang tahu URL halaman ini melihat seluruh kerangkanya.
  //
  // Dibungkus `typeof`: kalau simpro-global.js gagal dimuat (jsDelivr mati),
  // halaman WAJIB tetap jalan. Kehilangan satpam jauh lebih ringan daripada
  // seluruh halaman staff mati serentak -- dan backend (pastikanBoleh_ di
  // akses-role.gs) tetap menolak datanya, jadi tidak ada yang bocor.
  if (typeof rjdJagaHalaman === "function") {
    rjdJagaHalaman(KR_ID_TOKEN, KR_API_URL, krMulaiIsi_);
  } else {
    krMulaiIsi_();
  }
}

function krMulaiIsi_() {
  // [DIHAPUS 6 Agustus 2026] Dulu di sini ada panggilan rjdMuatPeran(). Fungsi
  // itu sudah dihapus dari simpro-global.js karena tidak pernah bekerja sekali
  // pun -- lihat tombstone lengkapnya di sana. Penyesuaian menu menurut peran
  // sudah ditangani rjdTerapkanPeranKeMenu(), yang berjalan OTOMATIS di
  // DOMContentLoaded untuk semua halaman, jadi halaman ini tidak perlu
  // memanggil apa pun. Baris lamanya dijaga `typeof ... === "function"`,
  // sehingga penghapusannya tidak mengubah perilaku apa pun -- pemeriksaan itu
  // sudah gagal diam-diam sejak file JS baru diunggah.
  krShow("kr-loading");
  ["kr-nav-logout", "kr-nav-refresh"].forEach(function(id){
    const el = document.getElementById(id);
    if(el) el.classList.remove("hidden");
  });
  window.KR_DAFTAR = null;
  krSusun_(); krUmSegarkan_();   // masuk lagi: daftar milik orang sebelumnya tidak dipakai
  krMuat();

  // ============================================================
  // v168: JEMBATAN DARI HALAMAN PRODUKSI
  // ============================================================
  // Tab "Stok Siap Kirim" di /p/produksi.html punya tombol yang membuka
  // halaman ini dengan ?po=... -- supaya orang yang baru saja melihat stok
  // tidak perlu MENCARI PO YANG SAMA sekali lagi di sini.
  //
  // Itu keluhan yang sebenarnya: bukan "harus dua halaman", tapi harus
  // mengetik ulang nomor yang barusan dilihat. Jembatan menutup jarak itu
  // tanpa memindahkan apa pun.
  //
  // Dipilih daripada memindahkan seluruh halaman ini ke produksi karena
  // langkah yang bisa dibatalkan lebih murah daripada langkah yang benar:
  // kalau kelak dipindah beneran, tombolnya tetap berguna sebagai pintasan.
  krBukaDariTautan_();
}

/**
 * Baca ?po=... dan langsung buka tab Buat Surat Jalan dengan PO itu terpilih.
 *
 * Parameter DIBERSIHKAN dari URL sesudah dipakai (history.replaceState):
 * tanpa itu, memuat ulang halaman berjam-jam kemudian akan melompat lagi ke
 * PO lama -- padahal orangnya sudah mengerjakan hal lain.
 */
function krBukaDariTautan_() {
  let po = "";
  try {
    po = new URLSearchParams(window.location.search).get("po") || "";
  } catch (e) { return; }        // browser tua: jembatan mati, halaman tetap normal
  po = String(po).trim();
  if (!po) return;

  // v175: jembatan TIDAK BOLEH menembus gerbang bagian.
  //
  // Tab "Buat Surat Jalan" disembunyikan CSS untuk yang bukan bagian gudang,
  // tapi fungsi ini memanggil krSwitchTab langsung -- kalau tidak diperiksa,
  // tautan ?po=... dari halaman produksi akan membuka panel yang seharusnya
  // tidak terlihat. Menyembunyikan pintu tidak ada gunanya kalau ada lorong
  // yang menuju ke ruangan yang sama.
  //
  // Penandanya body[data-bagian] (v175). "lintas" = peran full/admin atau
  // kolom Bagian kosong. Kalau penandanya BELUM ADA -- jawaban peran belum
  // tiba -- jembatan tetap dijalankan: gerbang sesungguhnya ada di backend,
  // dan menahan orang yang berhak lebih merugikan daripada membuka tab yang
  // isinya tetap akan ditolak saat disimpan.
  if (krLihatSaja_()) return;   // sama untuk yang hanya melihat, juga sebelum penandanya terpasang
  const tanda = document.body.getAttribute("data-bagian");
  if (tanda !== null && !/\b(gudang|lintas)\b/.test(tanda)) return;

  krSwitchTab("buat");
  // Rincian PO dimuat lewat rute yang sama dengan pilihan manual, jadi tidak
  // ada jalur kedua yang bisa berbeda perilakunya.
  krPilihPO(po);

  try {
    const bersih = window.location.pathname + window.location.hash;
    window.history.replaceState({}, "", bersih);
  } catch (e) { /* tidak fatal */ }
}

/* v228 -- SNAPSHOT LOKAL (Tipe B)
   Data terakhir yang berhasil dimuat digambar lebih dulu supaya halaman
   terpakai dalam < 1 detik, lalu diganti diam-diam oleh jawaban server.
   BENDERA di bawah adalah inti keamanannya: snapshot HANYA boleh tampil
   sebelum halaman ini pernah sekali pun menerima data segar. Sesudah itu --
   tombol Refresh, atau muat ulang sesudah menyimpan sesuatu -- menampilkan
   snapshot berarti memperlihatkan keadaan SEBELUM perubahan yang baru saja
   dibuat orang. Itu bukan lambat, itu salah. */
var KR_SUDAH_SEGAR = false;
var KR_SNAP_WAKTU = null;   // v243: jam snapshot yang sedang TAMPIL; null = yang tampil data segar

// v492: baris masuk beranimasi HANYA pada render pertama tiap pemuatan data (bukan tiap ketukan di kotak cari / ganti filter).
/* v494 -- ANIMASI MASUK seluruh isi halaman (perintah Femri 8 Des 2026; mekanisme di simpro-global.css blok v493). Dipanggil pemuat data
 * pada saat yang SAMA dengan penanda baris masuk v492 -- render pertama tiap pemuatan, bukan tiap ketukan di kotak cari. Baris tabel TIDAK
 * ada di peta: ia sudah beranimasi lewat kelas rjd-baris-masuk. Pemuatan PERTAMA ikut memasukkan bilah alat dan deret tab; Refresh hanya isinya. */
var KR_MASUK_PERTAMA = true;
function krMasuk_() {
  if (typeof rjdMasuk_ !== "function") return;
  var a = document.getElementById("kr-isi"); if (!a) return;
  // Isi #kr-tabel saja: daftar juga dimuat ulang di latar sesudah menyimpan, dan tabel form yang sedang diisi tidak boleh ikut bergerak.
  rjdMasuk_(a, { kartu: "#kr-ringkas > .kr-kartu", blok: (KR_MASUK_PERTAMA ? ".rjd-tabkartu, .kr-alat, " : "") + "#kr-tabel > .kx-kel" }); KR_MASUK_PERTAMA = false;
}
/* pindah tab: isi tab yang DIBUKA masuk (kartu form, ringkasan, tabel beserta barisnya). Hanya kalau tabnya memang berganti. */
function krMasukTab_(tab) {
  if (typeof rjdMasuk_ !== "function") return;
  var p = document.getElementById("kr-panel-" + tab); if (!p) return;
  rjdMasuk_(p, { kartu: "#kr-ringkas > .kr-kartu", blok: ".kr-alat, .kx-kel, .kr-buat-card, .kr-buat-ringkas, .kx-bawah", baris: ".kx-daftar > tbody > tr:not(.kr-rincian)" });
}
var KR_BARIS_MASUK = false;
/* 13 Des 2026 -- DAFTAR SESUDAH MENYIMPAN. Aturan dan alasannya sama dengan blok bernama sama di simpro-invoice.js: menyimpan (atau MUNGKIN
 * menyimpan) surat jalan memanggil krDaftarBerubah_(), yang memuat daftarnya saat itu juga; KR_DAFTAR yang bukan larik = belum ada, bukan daftar
 * kosong; jawaban yang diminta sebelum menyimpan atau lebih tua daripada yang tampil tidak dipakai. jalan215. */
var KR_MUAT_URUT = 0;     // nomor permintaan daftar yang terakhir (Keluar juga menaikkannya)
var KR_MUAT_PAKAI = 0;    // jawaban bernomor di bawah ini kedaluwarsa
var KR_MUAT_GALAT = "";   // sebab muatan terakhir gagal; "" = sedang dimuat
function krDaftarBerubah_(){
  KR_MUAT_PAKAI = KR_MUAT_URUT + 1;
  window.KR_DAFTAR = null;
  // Snapshot = keadaan SEBELUM menyimpan: tidak boleh tampil lagi, juga tidak sebagai pengganti kalau muatan ini gagal.
  KR_SUDAH_SEGAR = true; KR_SNAP_WAKTU = null;
  if(typeof rjdSnapshotBarHapus_ === "function") rjdSnapshotBarHapus_("kr-tabel");
  if(!KR_ID_TOKEN) return;   // Keluar ditekan selagi menyimpan: daftarnya dimuat saat masuk lagi
  krMuat();
  krRender(); krCariPO();
}
function krBelumAdaHtml_(){
  if(!KR_MUAT_GALAT) return '<p class="kr-buat-info">Memuat ulang status kirim...</p>';
  return '<p class="kr-buat-galat">' + rjdEscapeHtml_(KR_MUAT_GALAT) +
    (document.querySelector("#kr-ringkas .kr-kartu") ? '<br/>Angka ringkasan di atas belum diperbarui.' : '') + '</p>' +
    '<button type="button" class="kx-btn" onclick="krRefresh()">Coba lagi</button>';
}
function krMuatGagal_(urut, sebab){
  if(urut !== KR_MUAT_URUT) return;
  krShow("kr-isi");
  KR_MUAT_GALAT = sebab;   // dicatat juga kalau snapshot yang tetap tampil: daftar yang belum ada tidak boleh berkata "memuat" terus
  krSusun_(); krCariPO();
  if(krGagalDenganSnapshot_()) return;
  document.getElementById("kr-tabel").innerHTML = krBelumAdaHtml_();
}
function krMuat(){
  var masuk = true;
  if(window.KR_DAFTAR && KR_SUDAH_SEGAR){ KR_BARIS_MASUK = masuk; krRender(); krCariPO(); if (masuk) krMasuk_(); masuk = false; return; }
  if(!KR_SUDAH_SEGAR && typeof rjdSnapshotBaca_ === "function"){
    const snap = rjdSnapshotBaca_("pengiriman_daftar", 3 * 24 * 60);
    if(snap && Array.isArray(snap.data)){
      window.KR_DAFTAR = snap.data;
      krShow("kr-isi");
      KR_BARIS_MASUK = masuk; krRender(); krCariPO(); if (masuk) krMasuk_(); masuk = false;
      if(typeof rjdSnapshotBar_ === "function") rjdSnapshotBar_("kr-tabel", snap.waktu);
      KR_SNAP_WAKTU = snap.waktu;
    }
  }
  const urut = ++KR_MUAT_URUT;
  KR_MUAT_GALAT = "";
  fetch(KR_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: KR_ID_TOKEN, action: "getDaftarPengiriman" })
  })
  .then(function(r){ return r.json(); })
  .then(function(d){
    if(!d || !d.success){ krMuatGagal_(urut, (d && d.error) || "Gagal memuat data."); return; }
    if(urut < KR_MUAT_PAKAI) return;
    KR_MUAT_PAKAI = urut;
    krShow("kr-isi");
    window.KR_DAFTAR = d.daftar || [];
    window.KR_SET_GALAT = d.setGalat || "";   // 12 Des 2026: angka set gagal dihitung server -> tabel per potong + kalimat ini (bukan diam)
    KR_SUDAH_SEGAR = true;
    KR_SNAP_WAKTU = null;
    if(typeof rjdSnapshotSimpan_ === "function") rjdSnapshotSimpan_("pengiriman_daftar", window.KR_DAFTAR);
    KR_BARIS_MASUK = masuk; krRender(); krCariPO(); if (masuk) krMasuk_(); masuk = false;
    if(typeof rjdSnapshotBarHapus_ === "function") rjdSnapshotBarHapus_("kr-tabel");
  })
  .catch(function(){ krMuatGagal_(urut, "Gagal menghubungi server."); });
}

/* v243: jalur GAGAL saat yang sedang tampil adalah SNAPSHOT. Pola Dashboard
   v229: jangan timpa tabel tersimpan dengan layar galat -- itu membuang data
   yang masih berguna -- dan jangan biarkan bilah "memperbarui dari server..."
   menetap, karena itu menyiratkan sesuatu masih berjalan padahal sudah
   menyerah. Ganti bilahnya dengan versi gagal yang menyebut jam snapshot-nya.
   Bilah adalah SAUDARA #kr-tabel (v229), jadi ia bertahan walau innerHTML tabel
   ditulis ulang -- itulah kenapa dulu ia menetap dengan kalimat yang salah.
   Ditemukan jalan27 (v230), tertimbun 23 merah palsu sampai 2 Sep 2026.
   @return {boolean} true = sudah ditangani di sini, pemanggil harus berhenti. */
function krGagalDenganSnapshot_(){
  if(!KR_SNAP_WAKTU || typeof rjdSnapshotBarGagal_ !== "function") return false;
  rjdSnapshotBarGagal_("kr-tabel", KR_SNAP_WAKTU);
  return true;
}

function krRefresh(){
  const ikon = document.getElementById("kr-refresh-icon");
  if(ikon) ikon.classList.add("spinning");
  window.KR_DAFTAR = null;
  krShow("kr-loading");
  krUmSegarkan_();
  krMuat();
  setTimeout(function(){ if(ikon) ikon.classList.remove("spinning"); }, 1200);
}

/* ============================================================================================================================
 * TAMPILAN HALAMAN (15 Des 2026, pratinjau disetujui Femri: "Ya, bangun semuanya kecuali nomor 3")
 * ============================================================================================================================
 * Awalan kx = bagian tampilan; yang menghitung, memeriksa, dan mengirim tetap kr / krUm. Yang diubah dan kenapa:
 *   - Ordernya dikelompokkan menurut STATUS PO, bukan satu tabel: dari 121 order "belum selesai kirim" hanya 10 yang masih berjalan, sisanya
 *     PO yang sudah ditutup atau dibatalkan (sensus 15 Des 2026). Yang dibatalkan tidak dihitung "belum dikirim". Ini pembagian di LAYAR:
 *     jawaban server tidak berubah.
 *   - Di HP tabelnya jadi daftar (CSS), jadi tidak ada lagi tabel 840 px yang harus digeser.
 *   - Pemilih order langsung memperlihatkan order berjalan; rincian order punya tombol "Buat surat jalan".
 *   - Nomor 3 yang TIDAK dibangun: tombol "Isi semua" per warna. Jumlahnya tetap diketik sendiri.
 * Markup template Blogger tidak diubah: krSusun_ menata ulang elemennya, id-nya tetap.
 * NISAN: tabel sembilan kolom .kr-tabel beserta .kr-tabelwrap, .kr-bar, .kr-status, kartu .kr-kartu-angka, dan krSetAngka_ / krBtjKecil_ dihapus.
 * ============================================================================================================================ */
const KX_TAMPIL = 30;   // baris per kelompok sebelum "Tampilkan semua"
/** buka / semua = kelompok yang dibuka / ditampilkan penuh; rinci = order yang rinciannya terbuka (bertahan saat digambar ulang); tampil = order per baris. */
const KX = { buka: {}, semua: {}, rinci: {}, tampil: [], label: {} };
const KX_IKON = {
  cari: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.8-3.8"/></svg>',
  saring: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4"/></svg>',
  bawah: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  tambah: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>'
};
function kxE(t) { return rjdEscapeHtml_(t == null ? "" : String(t)); }
function kxN(n) { return Number(n || 0).toLocaleString("id-ID"); }
function kxTgl(iso) { return /^\d{4}-\d{2}-\d{2}/.test(iso || "") ? krUmTgl_(String(iso).slice(0, 10)) : ""; }
/** "261118/Alana Tunic" -> nomor dan namanya. */
function kxPisah(id) { id = String(id || ""); const g = id.indexOf("/"); return g === -1 ? { no: id, nama: "" } : { no: id.slice(0, g), nama: id.slice(g + 1).trim() }; }

/* ---------- kelompok & saringan ---------- */
/** Tidak ada lagi yang ditunggu: barangnya terkirim semua DAN BTJ-nya ikut. BTJ yang belum ikut surat jalan = belum selesai. */
function kxBeres(p) { return p.statusKirim === "Selesai" && !(p.btj && p.btj.sisa > 0); }
function kxKelompok(p) {
  if (kxBeres(p)) return "beres";
  return dbStatusPOBatal_(p.statusPO) ? "batal" : /^selesai$/i.test(String(p.statusPO || "").trim()) ? "tutup" : "jalan";   // simpro-global.js; sama dengan statusPoDibatalkan_ di server
}
const KX_KELOMPOK = [
  ["jalan", "Masih berjalan", ""],
  ["tutup", "PO sudah Selesai, kirimannya tercatat kurang", "Produksinya sudah ditutup, tapi jumlah di surat jalan belum sama dengan jumlah order. Bisa memang kurang kirim, bisa surat jalannya belum dicatat."],
  ["batal", "PO dibatalkan", "Tidak ditunggu lagi, jadi tidak dihitung sebagai belum dikirim."],
  ["beres", "Sudah terkirim semua", ""]
];
const KX_SARING = [["belum", "Belum selesai"], ["telat", "Lewat deadline"], ["Belum kirim", "Belum dikirim sama sekali"], ["Sebagian", "Terkirim sebagian"], ["Selesai", "Sudah terkirim semua"], ["", "Semua order"]];
function kxCocok(p, f) {
  if (f === "belum") return !kxBeres(p);
  if (f === "telat") return !!p.telatHari && kxKelompok(p) === "jalan";   // PO yang sudah ditutup atau dibatalkan tidak mengejar deadline lagi
  return !f || p.statusKirim === f;
}

/* ---------- menata markup template (sekali; aman dipanggil berulang) ---------- */
function krSusun_() {
  krUmPasang_();
  const tab = document.querySelector("#kr-isi .kr-tabs");
  if (tab && !tab.classList.contains("rjd-tabkartu-deret")) {   // kartu tab bersama, sama dengan Kas, Upah, dan Produksi
    const k = document.createElement("div"); k.className = "rjd-tabkartu"; tab.parentNode.insertBefore(k, tab); k.appendChild(tab); tab.classList.add("rjd-tabkartu-deret");
  }
  kxBilah("kr-cari", "kr-status", "kr-sr-tombol", "Cari order, No SO, atau klien", KX_SARING, function (f) {
    return (Array.isArray(window.KR_DAFTAR) ? window.KR_DAFTAR : []).filter(function (p) { return kxCocok(p, f); }).length;
  });
  kxBilah("kr-um-cari", "kr-um-status", "kr-um-sr-tombol", "Cari penerima, barang, atau PO", [["", "Semua"], ["belum", "Belum kembali"], ["batal", "Dibatalkan"]], function (f) {
    return ((KR_UM.data && KR_UM.data.daftar) || []).filter(function (o) { return krUmCocok_(o, f); }).length;
  });
  kxSusunForm_();
}
/** Kotak cari + tombol saringan yang membuka kartu pilihan. <select> template tetap sumber keadaannya, hanya tidak ditampilkan. */
function kxBilah(idCari, idPilih, idTombol, petunjuk, pilihan, hitung) {
  const inp = document.getElementById(idCari), sel = document.getElementById(idPilih);
  if (!inp || !sel || document.getElementById(idTombol)) return;
  const wadah = inp.parentNode, c = document.createElement("div"), b = document.createElement("button"), k = document.createElement("div");
  wadah.classList.add("kx-alat");
  c.className = "kx-cari"; c.innerHTML = KX_IKON.cari; wadah.insertBefore(c, inp); c.appendChild(inp);
  inp.type = "search"; inp.placeholder = petunjuk; inp.setAttribute("aria-label", petunjuk);
  sel.hidden = true;
  b.type = "button"; b.id = idTombol; b.className = "kx-sr-tombol"; b.setAttribute("aria-expanded", "false"); c.after(b);
  k.className = "kx-sr-kartu"; k.hidden = true; k.setAttribute("role", "group"); k.setAttribute("aria-label", "Saring daftar"); b.after(k);
  const tutup = function () { k.hidden = true; wadah.classList.remove("buka"); b.setAttribute("aria-expanded", "false"); };
  const label = function () {
    const p = pilihan.filter(function (x) { return x[0] === sel.value; })[0] || pilihan[0];
    b.innerHTML = KX_IKON.saring + "<span>" + kxE(p[1]) + "</span>" + KX_IKON.bawah; b.classList.toggle("ada", sel.value !== pilihan[0][0]);
  };
  b.addEventListener("click", function () {
    if (!k.hidden) { tutup(); return; }
    k.innerHTML = pilihan.map(function (x) { return '<button type="button" data-v="' + kxE(x[0]) + '" aria-pressed="' + (sel.value === x[0]) + '"><span>' + kxE(x[1]) + '</span><b>' + kxN(hitung(x[0])) + '</b></button>'; }).join("");
    k.hidden = false; wadah.classList.add("buka"); b.setAttribute("aria-expanded", "true");
  });
  k.addEventListener("click", function (e) { const t = e.target.closest("[data-v]"); if (!t) return; tutup(); kxSaring(idPilih, t.dataset.v); b.focus({ preventScroll: true }); });
  wadah.addEventListener("keydown", function (e) { if (e.key === "Escape" && !k.hidden) { tutup(); b.focus({ preventScroll: true }); } });
  wadah.addEventListener("click", function (e) { if (e.target === wadah) tutup(); });   // klik di luar kartu jatuh ke alasnya: ::before milik wadah
  KX.label[idPilih] = label; label();
}
/** Pindah saringan lewat <select>-nya: pendengar change yang lama (template & krUmPasang_) yang menggambar ulang. */
function kxSaring(idPilih, v) { const s = document.getElementById(idPilih); s.value = v; s.dispatchEvent(new Event("change")); }

/* ---------- Status Kirim ---------- */
function kxPilihTelat() {
  kxSaring("kr-status", document.getElementById("kr-status").value === "telat" ? "belum" : "telat");
  const b = document.getElementById("kx-telat"); if (b) b.focus({ preventScroll: true });   // ringkasannya digambar ulang: fokusnya dikembalikan
}
function kxSatuan(n, sat) { return '<b>' + kxN(n) + '</b> <small>' + sat + '</small>'; }
/** PO ber-set (12 Des 2026, MCONX A32): dibaca dalam SET, pcs di baris kecilnya. Sisa NEGATIF = terkirim melebihi order: ditulis "lebih", bukan seperti
 *  sisa biasa. */
function kxSisa(p) {
  const n = p.set ? p.set.sisa : p.sisa, sat = p.set ? "set" : "pcs";
  if (!n && !p.sisa) return '<b class="kx-nol">-</b>';
  const lebih = n < 0 || (!n && p.sisa < 0);
  return (lebih ? '<small>lebih </small>' : '') + kxSatuan(Math.abs(n), sat) + (p.set ? '<i>' + kxN(Math.abs(p.sisa)) + ' pcs</i>' : '');
}
/** [tulisan, kelas, tanggal]. Merah hanya untuk order yang masih berjalan; yang sudah ditutup cukup tanggalnya. */
function kxTenggat(p, kel) {
  const tgl = kxTgl(p.deadlineIso) || String(p.deadline || "");
  if (!tgl) return ["tanpa deadline", "redup", ""];
  if (kel !== "jalan") return [tgl, "redup", ""];
  if (p.telatHari) return ["telat " + p.telatHari + " hari", "telat", tgl];
  const h = p.deadlineIso ? Math.round((new Date(p.deadlineIso + "T00:00:00+07:00") - new Date(krUmHariIni_() + "T00:00:00+07:00")) / 86400000) : -1;
  if (h < 0) return [tgl, "redup", ""];   // lewat tapi tidak telat: barangnya sudah terkirim, tinggal BTJ
  return [h === 0 ? "hari ini" : h === 1 ? "besok" : h + " hari lagi", h <= 7 ? "dekat" : "", tgl];
}
function kxBaris(p, kel) {
  const i = KX.tampil.push(p) - 1, x = kxPisah(p.idPurchaseOrder), t = kxTenggat(p, kel), buka = !!KX.rinci[p.idPurchaseOrder];
  // .kr-nomor + .kr-nama dibaca kotak Cari (rjdCariBarisTabel_, simpro-global.js) untuk menemukan barisnya; rinciannya digambar sejak awal karena
  // kotak itu membukanya langsung, tidak lewat krToggleRincian.
  return '<tr class="kr-baris" onclick="krToggleRincian(' + i + ')">' +
      '<td class="kx-po">' + (x.nama ? '<b class="kr-nama">' + kxE(x.nama) + '</b><span class="kr-nomor">' + kxE(x.no) + '</span>' : '<b class="kr-nomor">' + kxE(x.no) + '</b>') + '</td>' +
      '<td class="kx-klien"><span class="kx-hp">' + (x.nama ? kxE(x.no) + ' · ' : '') + '</span>' + kxE(p.namaKlien) + '</td>' +
      '<td class="kx-maju"><div class="kx-batang"><i style="width:' + (Number(p.persen) || 0) + '%"></i></div><span>' +
          (p.set ? kxN(p.set.terkirim) + ' dari ' + kxN(p.set.order) + ' set' : kxN(p.terkirim) + ' dari ' + kxN(p.qtyOrder) + ' pcs') + (p.btj && p.btj.terkirim ? ' + ' + kxN(p.btj.terkirim) + ' BTJ' : '') + '</span>' +
        (p.btj && p.btj.sisa > 0 ? '<span class="kx-tanda">BTJ ' + kxN(p.btj.sisa) + ' pcs belum dikirim</span>' : '') + '</td>' +
      '<td class="kx-sisa">' + kxSisa(p) + '</td>' +
      '<td class="kx-dl ' + t[1] + '"><b>' + kxE(t[0]) + '</b>' + (t[2] ? '<span>' + kxE(t[2]) + '</span>' : '') + '</td>' +
      '<td class="kr-panah"><button type="button" aria-expanded="' + buka + '" aria-controls="kr-rincian-' + i + '" aria-label="Rincian ' + kxE(p.idPurchaseOrder) + '">' + KX_IKON.bawah + '</button></td>' +
    '</tr><tr class="kr-rincian' + (buka ? '' : ' hidden') + '" id="kr-rincian-' + i + '"><td colspan="6">' + krRincianHtml_(p) + '</td></tr>';
}
function kxTabel(daftar, kel, masuk) {
  const semua = KX.semua[kel] || daftar.length <= KX_TAMPIL + 5;
  return '<table class="kx-daftar' + (masuk ? ' rjd-baris-masuk' : '') + '"><thead><tr><th>Order</th><th>Klien</th><th>Terkirim</th><th class="kan">Sisa</th><th>Deadline</th><th><span class="kx-sr">Rincian</span></th></tr></thead><tbody>' +
    (semua ? daftar : daftar.slice(0, KX_TAMPIL)).map(function (p) { return kxBaris(p, kel); }).join("") + '</tbody></table>' +
    (semua ? '' : '<button type="button" class="kx-lagi" onclick="KX.semua.' + kel + '=true;krRender()">Tampilkan semua (' + daftar.length + ')</button>');
}
/**
 * Saring + render. Saringan awal "Belum selesai" -- halaman ini dibuka untuk mencari yang KURANG, bukan untuk melihat semuanya.
 * Kelompok selain "Masih berjalan" terlipat; mencari membuka semuanya, supaya hasilnya tidak bersembunyi di kelompok yang terlipat.
 */
function krRender(){
  krSusun_();
  const wadah = document.getElementById("kr-tabel");
  if(!wadah) return;
  const barisMasuk = KR_BARIS_MASUK; KR_BARIS_MASUK = false;
  if(KX.label["kr-status"]) KX.label["kr-status"]();   // kotak Cari mengisi <select>-nya tanpa peristiwa change
  if(!Array.isArray(window.KR_DAFTAR)){ wadah.innerHTML = krBelumAdaHtml_(); return; }
  const q = (document.getElementById("kr-cari").value || "").trim().toLowerCase(), f = document.getElementById("kr-status").value;
  const per = { jalan: [], tutup: [], batal: [], beres: [] }, isi = { jalan: [], tutup: [], batal: [], beres: [] };
  window.KR_DAFTAR.forEach(function(p){
    const k = kxKelompok(p); per[k].push(p);
    if(kxCocok(p, f) && (!q || [p.idPurchaseOrder, p.noSO, p.namaKlien].join(" ").toLowerCase().indexOf(q) !== -1)) isi[k].push(p);
  });

  // Ringkasan: dari SELURUH daftar, tidak ikut saringan dan kotak cari.
  const pcs = function(a){ return a.reduce(function(s, p){ return s + Math.max(0, p.sisa || 0); }, 0); }, telat = per.jalan.filter(function(p){ return p.telatHari; }).length;
  const sel = function(n, judul, ket, atribut){   // nol = tidak ada yang dibuka, jadi bukan tombol
    const t = '<span>' + judul + '</span><b>' + kxN(n) + ' <small>order</small></b><i>' + ket + '</i>';
    return n || f === "telat" && atribut.indexOf("kx-telat") !== -1 ? '<button type="button" class="kx-sel" ' + atribut + '>' + t + '</button>' : '<div class="kx-sel">' + t + '</div>';
  };
  document.getElementById("kr-ringkas").innerHTML = '<div class="kr-kartu">' +
    '<div class="kx-sel utama"><span>Belum dikirim</span><b>' + kxN(pcs(per.jalan)) + ' <small>pcs</small></b><i>' + per.jalan.length + ' order berjalan</i></div>' +
    sel(telat, "Lewat deadline", f === "telat" ? "Tampilkan semua lagi" : telat ? "Lihat ordernya" : "Tidak ada", 'id="kx-telat" aria-pressed="' + (f === "telat") + '" onclick="kxPilihTelat()"') +
    sel(per.tutup.length, "Perlu dicocokkan", "PO sudah Selesai", 'onclick="kxLoncat(\'tutup\')"') + '</div>';

  KX.tampil = [];
  const ada = KX_KELOMPOK.filter(function(k){ return isi[k[0]].length; });
  wadah.innerHTML =
    (window.KR_SET_GALAT ? '<p class="kr-set-galat">' + kxE(window.KR_SET_GALAT) + '. PO ber-set ditampilkan per potong.</p>' : '') +
    (ada.map(function(k){
      const id = k[0], d = isi[id], lipat = id !== "jalan" && ada.length > 1 && !q, buka = !lipat || !!KX.buka[id];
      const kepala = '<span class="kx-kel-nama">' + k[1] + '</span><span class="kx-kel-n">' + d.length + ' order' + (id === "tutup" ? ', ' + kxN(pcs(d)) + ' pcs' : '') + '</span>';
      return '<div class="kx-kel ' + id + (buka ? ' buka' : '') + '" id="kx-kel-' + id + '">' +
        (lipat ? '<button type="button" class="kx-kel-kepala" aria-expanded="' + buka + '" onclick="kxLipat(\'' + id + '\')">' + kepala + KX_IKON.bawah + '</button>' : '<div class="kx-kel-kepala">' + kepala + '</div>') +
        (buka ? (k[2] ? '<p class="kx-kel-ket">' + k[2] + '</p>' : '') + kxTabel(d, id, barisMasuk) : '') + '</div>';
    }).join("") ||
    '<div class="kx-kosong"><b>Tidak ada order yang cocok</b><span>' + (q ? 'Tidak ada yang memuat "' + kxE(q) + '" di saringan ini.' : 'Coba saringan lain.') + '</span>' +
      '<button type="button" class="kx-btn" onclick="kxSemuaOrder()">Tampilkan semua order</button></div>');
}
function kxSemuaOrder() { document.getElementById("kr-cari").value = ""; kxSaring("kr-status", ""); }
function kxLipat(k) { KX.buka[k] = !KX.buka[k]; krRender(); const b = document.querySelector("#kx-kel-" + k + " > button"); if (b) b.focus({ preventScroll: true }); }
/** Dari ringkasan ke kelompoknya: saringan atau kata cari yang menyembunyikannya dilepas dulu. */
function kxLoncat(k) {
  document.getElementById("kr-cari").value = ""; document.getElementById("kr-status").value = "belum"; KX.buka[k] = true; krRender();
  const el = document.getElementById("kx-kel-" + k); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

/** Rincian pengiriman 1 PO, muncul saat barisnya diklik. */
function krRincianHtml_(p){
  // Nomor surat jalannya ditampilkan: itu yang dipakai klien waktu menanyakan kiriman lewat WhatsApp. Baris lama bisa tidak punya ID (data warisan
  // AppSheet): ditulis apa adanya, tanpa tautan cetak yang pasti gagal dibuka.
  // 3C (v423, butuh gs >= @452): SJ BATAL tetap tampil -- bertanda, berketerangan alasan, jumlahnya tidak dihitung terkirim (server) -- dan SJ
  // aktif punya tombol Batalkan (keputusan: hanya pemilik/admin, diperiksa server; di sini cuma dinonaktifkan dengan alasannya).
  // Tetap <table>: kotak Cari menggulir ke <tr> surat jalannya. Susunannya diatur CSS.
  const putus = krBolehPutus_(), rincian = p.rincian || [];
  const f = function(l, v){ return v ? '<div><dt>' + l + '</dt><dd>' + v + '</dd></div>' : ''; };
  const jumlah = function(set, n){ return (p.set ? kxN(set) + ' set, ' : '') + kxN(n) + ' pcs'; };
  const artikel = rincian.map(function(k){ return String(k.artikel || "").trim(); }).filter(function(a, i, s){ return a && s.indexOf(a) === i; });   // disebut per surat jalan hanya kalau berbeda-beda
  return '<dl class="kx-fakta">' + f("No SO", kxE(p.noSO)) + f("Order", jumlah(p.set && p.set.order, p.qtyOrder)) +
      f("Terkirim", jumlah(p.set && p.set.terkirim, p.terkirim) + (p.set && p.set.lepas ? ', ' + kxN(p.set.lepas) + ' tanpa pasangan' : '') + (p.btj && p.btj.terkirim ? ' + ' + kxN(p.btj.terkirim) + ' BTJ' : '')) +
      f("Tahap", kxE(p.tahap)) + f("Deadline", kxE(kxTgl(p.deadlineIso) || p.deadline)) + '</dl>' +
    (!rincian.length ? '<p class="kx-belum">Belum ada surat jalan untuk order ini.</p>' : '<table class="kr-subtabel"><tbody>' + rincian.map(function(k){
      const id = String(k.idPengiriman || "").trim();
      const ket = [artikel.length > 1 ? k.artikel : "", k.jenis && k.jenis !== "Produksi" ? k.jenis : "", k.metode, k.resi ? "resi " + k.resi : "", k.catatan].filter(Boolean).map(kxE).join(" · ");
      return '<tr' + (k.batal ? ' class="kr-sj-batal"' : '') + '><td class="kx-sj-kiri"><b>' + kxE(kxTgl(k.tanggalIso) || k.tanggal || "-") + '</b>' + (k.batal ? '<em class="kr-batal-tanda">BATAL</em>' : '') +
          (id ? '<span class="kr-sj-nomor">' + kxE(id) + '</span>' : '<span class="kr-buat-kosong">tanpa nomor</span>') +
          (ket ? '<span class="kx-sj-ket">' + ket + '</span>' : '') +
          (k.batal ? '<span class="kx-sj-ket kr-batal-ket">Dibatalkan' + (k.waktuDibatalkan ? ' ' + kxE(k.waktuDibatalkan) : '') + (k.dibatalkanOleh ? ' oleh ' + kxE(k.dibatalkanOleh) : '') + (k.alasanBatal ? ': ' + kxE(k.alasanBatal) : '') + '</span>' : '') + '</td>' +
        '<td class="num">' + (k.set ? kxSatuan(k.set.set, "set") + '<i>' + kxN(k.jumlah) + ' pcs' + (k.set.lepas ? ', ' + kxN(k.set.lepas) + ' tanpa pasangan' : '') + '</i>' : kxSatuan(k.jumlah, "pcs")) + (k.btj ? '<i>+ ' + kxN(k.btj) + ' BTJ</i>' : '') + '</td>' +
        '<td class="kx-sj-aksi">' + (id ? '<a class="kx-btn kr-cetak-link" target="_blank" rel="noopener" href="/p/cetak.html?jenis=suratjalan&amp;id=' + encodeURIComponent(id) + '">Cetak</a>' : '') +
          (id && !k.batal ? '<button type="button" class="kx-btn bahaya kr-batal-btn" data-sj="' + kxE(id) + '" data-sebut="' + kxE([k.tanggal, k.artikel].filter(Boolean).join(" · ")) + '" onclick="krBatalSJ(this)"' + (putus ? '' : ' disabled title="Hanya pemilik atau admin"') + '>Batalkan</button>' : '') + '</td></tr>';
    }).join("") + '</tbody></table>') +
    (kxKelompok(p) === "batal" || kxBeres(p) ? '' : '<button type="button" class="kx-btn utama rjd-bagian-gudang rjd-bagian-inline" data-id="' + kxE(p.idPurchaseOrder) + '" onclick="kxBuatDari(this.dataset.id)">Buat surat jalan</button>');
}

/** 3C: peran dari penanda body[data-peran] (simpro-global.js). Belum ditandai = tombol hidup -- penjaganya tetap di server. */
function krBolehPutus_(){
  const peran = document.body.getAttribute("data-peran");
  return peran === null || peran === "full" || peran === "admin";
}

/** 3C (butuh gs >= @452): batalkan satu surat jalan. Alasan wajib; nomornya tidak dipakai ulang; packing tertautnya kembali Ditutup.
 *  Kiriman ulang aman (server menjawab sudahBatal), jadi jawaban yang hilang cukup dicoba lagi. */
/* 15 Des 2026: alasannya diminta kartu melayang (rjdKartu_), bukan kotak tanya peramban; penolakan server dan jawaban yang tidak sampai tampil
 * di kartu dengan alasannya utuh. Yang berhasil tetap diberitahukan kotak pesan sesudah kartunya tertutup, seperti dulu. */
function krBatalSJ(tombol){
  const id = String(tombol.getAttribute("data-sj") || "").trim(); if(!id || tombol.disabled) return;
  const sebut = String(tombol.getAttribute("data-sebut") || "");
  rjdKartu_({ id: "kr-batal-sj", judul: "Batalkan surat jalan", siapa: '<b>' + rjdEscapeHtml_(id) + '</b>' + (sebut ? ' &#183; ' + rjdEscapeHtml_(sebut) : ''),
    ket: "Nomornya tidak dipakai ulang. Surat jalan yang sudah ditagih invoice aktif tidak bisa dibatalkan.",
    isian: [{ nama: "alasan", label: "Alasan", min: 5, maks: 300, petunjuk: "mis. salah pilih PO" }], tombol: "Batalkan surat jalan", bahaya: true,
    kirim: function (n) { return krBatalSJKirim_(tombol, id, n.alasan); }, diLuar: function (t) { alert(t); } });
}
function krBatalSJKirim_(tombol, id, alasan){
  tombol.disabled = true; tombol.textContent = "Membatalkan...";
  return fetch(KR_API_URL, { method: "POST", body: JSON.stringify({ idToken: KR_ID_TOKEN, action: "batalkanSJ", payload: { idPengiriman: id, alasan: alasan } }) })
  .then(function(r){ return r.json(); })
  .then(function(h){
    if(!h || !h.success){ tombol.disabled = false; tombol.textContent = "Batalkan"; return (h && h.error) || "Surat jalan tidak dibatalkan."; }
    rjdMlTutup_();
    alert("Surat jalan " + h.idPengiriman + (h.sudahBatal ? " sudah dibatalkan sebelumnya." : " dibatalkan.") + (h.packingKembali ? " Packing " + h.idPacking + " kembali Ditutup." : ""));
    // Daftar berubah (terkirim & status kirim) -- dimuat ulang dari server, BUKAN dari snapshot (sesudah tulis, snapshot = keadaan lama).
    window.KR_DAFTAR = null; KR_SUDAH_SEGAR = true;
    krMuat();
    return true;
  })
  .catch(function(){
    tombol.disabled = false; tombol.textContent = "Batalkan";
    return "Jawaban server tidak sampai -- surat jalan BELUM PASTI dibatalkan. Tekan Batalkan surat jalan lagi: server mengenali surat jalan yang sudah dibatalkan.";
  });
}

function krToggleRincian(i){
  const el = document.getElementById("kr-rincian-" + i), p = KX.tampil[i]; if(!el || !p) return;
  const tutup = el.classList.toggle("hidden");
  KX.rinci[p.idPurchaseOrder] = !tutup;
  el.previousElementSibling.querySelector(".kr-panah button").setAttribute("aria-expanded", String(!tutup));
}

/* ============================================================
 * TAB "BUAT SURAT JALAN"
 * ============================================================
 * Melengkapi rantai terakhir yang masih dikerjakan di AppSheet.
 *
 * BATAS QTY BERTINGKAT (ditentukan backend, lihat buat-pengiriman.gs):
 *   - PO sudah punya catatan QC Finishing -> batas = qty LOLOS QC
 *   - belum -> batas = hasil potong, lalu qty order
 * Layar menampilkan sumber batasnya terang-terangan supaya admin tahu angka
 * yang dia lihat itu berdasarkan apa.
 *
 * 15 Des 2026: panelnya dua keadaan (data-kx): "pilih" = daftar order, "isi" = form order yang dipilih. Yang lain disembunyikan CSS.
 * ============================================================ */

/** Yang hanya boleh melihat (finance, 26 Des 2026): daftar, rincian, dan cetak. Tombol yang menulis hilang lewat data-bagian "lihat" (rjdPasangMenuPeran_). */
function krLihatSaja_() { return typeof rjdLihatSaja_ === "function" && rjdLihatSaja_(); }
function krSwitchTab(tab) {
  if (tab === "buat" && krLihatSaja_()) tab = "daftar";
  krSusun_();   // kotak Cari bisa meminta tab "umum" sebelum tabnya dipasang
  var panelTuju_ = document.getElementById("kr-panel-" + tab), ganti_ = !!(panelTuju_ && panelTuju_.classList.contains("hidden"));   // v494
  document.querySelectorAll(".kr-tab").forEach(function (b) {
    b.classList.toggle("active", b.dataset.tab === tab);
  });
  document.getElementById("kr-panel-daftar").classList.toggle("hidden", tab !== "daftar");
  document.getElementById("kr-panel-buat").classList.toggle("hidden", tab !== "buat");
  if (document.getElementById("kr-panel-umum")) document.getElementById("kr-panel-umum").classList.toggle("hidden", tab !== "umum");
  if (typeof rjdTabKartuGeser_ === "function") rjdTabKartuGeser_(document.querySelector("#kr-isi .kr-tabs"));
  if (tab === "buat") krCariPO();
  if (ganti_) krMasukTab_(tab);   // v494
  if (tab === "buat" && !window.KR_DAFTAR_PO) krMuatDaftarPO();
  if (tab === "umum") krUmBuka_();
}

/** Daftar PO (getDaftarPO): nama artikel untuk pencarian order, dan saran PO di form surat jalan umum. Order-nya sendiri dari KR_DAFTAR. */
function krMuatDaftarPO() {
  fetch(KR_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: KR_ID_TOKEN, action: "getDaftarPO" })
  })
  .then(function (r) { return r.json(); })
  .then(function (d) {
    if (!d || !d.success) return;
    window.KR_DAFTAR_PO = d.daftar || [];
    krCariPO();
  })
  .catch(function () { /* tanpa daftar ini order tetap bisa dicari lewat nomor, No SO, dan klien */ });
}

/** Menata kartu form: pemilih order, jumlah, data pengiriman, dan bilah simpan yang selalu terlihat. Elemen dan id-nya milik template. */
function kxSusunForm_() {
  const p = document.getElementById("kr-panel-buat"), el = function (id) { return document.getElementById(id); };
  if (!p || p.dataset.kx) return;
  const kartu = p.querySelectorAll(":scope > .kr-buat-card"), cari = el("kr-buat-cari"), met = el("kr-buat-metode"); if (kartu.length !== 2 || !cari || !met) return;
  const satu = kartu[0], dua = kartu[1], buat = function (kelas) { const d = document.createElement("div"); d.className = kelas; return d; };
  p.dataset.kx = "pilih";

  satu.classList.add("kx-satu"); satu.querySelector(".kr-buat-judul").textContent = "Pilih order"; satu.querySelector(".kr-buat-info").remove();
  const dd = el("kr-buat-dropdown"); if (dd) dd.remove();   // diganti daftar yang selalu terlihat
  const w = buat("kx-cari"); w.innerHTML = KX_IKON.cari; cari.parentNode.insertBefore(w, cari); w.appendChild(cari);
  cari.type = "search"; cari.placeholder = "Cari nomor PO, klien, atau artikel"; cari.setAttribute("aria-label", cari.placeholder);
  const pl = buat(""); pl.id = "kx-pilihan"; satu.appendChild(pl);
  pl.addEventListener("click", function (e) { const t = e.target.closest("[data-id]"); if (t) kxBukaOrder(t.dataset.id); });

  dua.classList.add("kx-dua"); dua.querySelector(".kr-buat-judul").textContent = "Jumlah yang dikirim"; dua.querySelector(".kr-buat-info").remove();
  const kanan = buat("kx-kanan"), tiga = buat("kr-buat-card"), bawah = buat("kx-bawah"); p.appendChild(kanan); kanan.appendChild(tiga); kanan.appendChild(bawah);
  tiga.innerHTML = '<h3 class="kr-buat-judul">Data pengiriman</h3>'; tiga.appendChild(dua.querySelector(".kr-buat-grid"));
  bawah.appendChild(dua.querySelector(".kr-buat-total-kotak")); bawah.querySelector("span").textContent = "Total dikirim"; bawah.appendChild(el("kr-buat-simpan-btn"));
  p.insertBefore(el("kr-buat-sukses"), satu);   // kabar tersimpan paling atas: terlihat di form maupun di daftar order

  // Cara kirim yang paling sering: satu ketukan. Kotaknya tetap bisa diketik bebas.
  met.parentNode.classList.add("penuh"); el("kr-buat-catatan").parentNode.classList.add("penuh"); met.placeholder = "Pilih di bawah atau ketik";
  const cepat = buat("kx-cepat"); cepat.setAttribute("role", "group"); cepat.setAttribute("aria-label", "Metode kirim yang sering dipakai"); met.after(cepat);
  cepat.innerHTML = ["Diambil", "Diantar", "JNE", "Gojek"].map(function (m) { return '<button type="button" data-m="' + m + '" aria-pressed="false">' + m + '</button>'; }).join("");
  const tandai = function () { cepat.querySelectorAll("[data-m]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.m === met.value.trim())); }); };
  cepat.addEventListener("click", function (e) { const t = e.target.closest("[data-m]"); if (!t) return; met.value = met.value.trim() === t.dataset.m ? "" : t.dataset.m; tandai(); });
  met.addEventListener("input", tandai); tandai();
  ["kurir", "resi", "catatan"].forEach(function (k) { const i = el("kr-buat-" + k), l = i.parentNode.querySelector("label"); i.placeholder = ""; if (l) l.insertAdjacentHTML("beforeend", " <small>boleh kosong</small>"); });
}

function kxOpsi(p) {
  const x = kxPisah(p.idPurchaseOrder), k = kxKelompok(p), t = kxTenggat(p, k);
  return '<button type="button" class="kx-opsi" data-id="' + kxE(p.idPurchaseOrder) + '"><span class="kx-opsi-a"><b>' + kxE(x.nama || x.no) + '</b><i>' + kxE((x.nama ? x.no + " · " : "") + (p.namaKlien || "")) + '</i></span>' +
    '<span class="kx-opsi-b"><b>' + (p.set && p.set.sisa > 0 ? 'sisa ' + kxN(p.set.sisa) + ' set' : p.sisa > 0 ? 'sisa ' + kxN(p.sisa) : p.btj && p.btj.sisa > 0 ? 'BTJ ' + kxN(p.btj.sisa) : 'terkirim semua') + '</b><i class="' + (k === "jalan" ? t[1] : "redup") + '">' + (k === "jalan" ? kxE(t[0]) : k === "batal" ? "PO dibatalkan" : k === "tutup" ? "PO sudah Selesai" : "") + '</i></span></button>';
}
/** Pemilih order. Tanpa kata cari: order yang masih berjalan. Dengan kata cari: SEMUA order, yang berjalan lebih dulu; yang sudah Selesai atau dibatalkan
 *  ditandai, bukan disembunyikan -- surat jalan yang tertinggal justru milik PO yang sudah ditutup. */
function krCariPO() {
  const w = document.getElementById("kx-pilihan"); if (!w) return;
  if (!Array.isArray(window.KR_DAFTAR)) {
    w.innerHTML = KR_MUAT_GALAT ? '<p class="kr-buat-galat">' + kxE(KR_MUAT_GALAT) + '</p><button type="button" class="kx-btn" onclick="krRefresh()">Coba lagi</button>' : '<p class="kx-belum">Memuat daftar order...</p>';
    return;
  }
  const q = (document.getElementById("kr-buat-cari").value || "").trim().toLowerCase(), urut = { jalan: 0, tutup: 1, beres: 2, batal: 3 }, art = {};
  (window.KR_DAFTAR_PO || []).forEach(function (p) { art[p.idPurchaseOrder] = (p.artikel || []).join(" "); });
  const cocok = window.KR_DAFTAR.filter(function (p) {
    return q ? [p.idPurchaseOrder, p.noSO, p.namaKlien, art[p.idPurchaseOrder]].join(" ").toLowerCase().indexOf(q) !== -1 : kxKelompok(p) === "jalan";
  });
  const d = q ? cocok.slice().sort(function (a, b) { return urut[kxKelompok(a)] - urut[kxKelompok(b)]; }).slice(0, 25) : cocok;
  w.innerHTML = '<p class="kx-pilihan-ket" role="status">' + (!q ? (d.length ? d.length + " order masih berjalan. Order lama dicari lewat kotak di atas." : "Tidak ada order yang masih berjalan. Order lama dicari lewat kotak di atas.")
      : !d.length ? 'Tidak ada order yang memuat "' + kxE(q) + '".' : d.length < cocok.length ? d.length + " dari " + cocok.length + " order yang cocok. Ketik lebih lengkap untuk mempersempit." : d.length + " order cocok") + '</p>' +
    (d.length ? '<div class="kx-opsi-daftar">' + d.map(kxOpsi).join("") + '</div>' : '');
}
/** Order dipilih dari daftar atau dari rinciannya. Order yang formnya sedang terbuka dimuat ulang TANPA membuang jumlah yang sudah diketik. */
function kxBukaOrder(id) {
  if (window.KR_BUAT && krFormMilik_(id)) krSetPOMuatUlang_(); else krPilihPO(id);
  window.scrollTo({ top: 0 });
}
function kxBuatDari(id) { krSwitchTab("buat"); kxBukaOrder(id); }
/** "Ganti order": kembali ke daftar. Form order yang ditinggalkan belum dibuang sebelum order lain dipilih. */
function kxGanti() {
  document.getElementById("kr-panel-buat").dataset.kx = "pilih"; document.getElementById("kr-buat-cari").value = "";
  document.getElementById("kr-buat-sukses").classList.add("hidden"); krCariPO(); window.scrollTo({ top: 0 });
}

/* 13 Des 2026 -- FORM INI MILIK ORDER YANG TERAKHIR DIPILIH. Dulu tanpa penjaga: dua order dipilih berurutan, jawaban yang pertama menyusul, dan
 * formnya milik order pertama di bawah nomor order kedua; surat jalannya tersimpan untuk order pertama. Pola spMuatMulai_ / spMuatBasi_
 * (simpro-spk.js). Memilih order LAIN membuang KR_BUAT, ringkasan, jumlah, dan alasan order sebelumnya, selama memuat maupun kalau gagal
 * (tanggal, jenis, metode, kurir, resi, dan catatan tetap, seperti sebelumnya). Jawaban simpan (surat jalan, set) yang tiba belakangan
 * bertanya krFormMilik_ dulu. Surat jalan disimpan SATU PER SATU: tombol dan kunci kirimannya (rjdKunciIsian_) cuma satu untuk semua order.
 * jalan215. */
var KR_PO_URUT = 0;       // nomor pilihan yang terakhir; jawaban pilihan sebelumnya tidak dipakai
var KR_PO_DIPILIH = "";   // order yang terakhir dipilih: form ini miliknya, juga selama dimuat dan kalau gagal dimuat
var KR_MENYIMPAN = false; // surat jalan sedang disimpan: Simpan mati untuk order mana pun sampai dijawab
function krFormMilik_(idPO) { return KR_PO_DIPILIH === String(idPO || "").trim(); }   // server memangkas nomornya
/** Formnya milik order ini DAN sedang terbuka. "Ganti order" selagi menyimpan: jawaban yang menyusul tidak menarik orangnya kembali ke form. */
function kxFormTerbuka_(idPO) { return krFormMilik_(idPO) && document.getElementById("kr-panel-buat").dataset.kx !== "pilih"; }
/** Semua isian surat jalan di layar (kotak cari order bukan isian): yang ikut menentukan kunci kirimannya. */
function krIsianLayar_() {
  return JSON.stringify(Array.prototype.map.call(
    document.querySelectorAll('.kr-kirim-qty, .kr-btj-qty, input[id^="kr-buat-"]:not(#kr-buat-cari), select[id^="kr-buat-"]'),
    function (e) { return [e.id, e.type === "checkbox" ? e.checked : e.value]; }));
}
function krPilihPO(idPO, izinkanLebih) {
  krSusun_();
  const urut = ++KR_PO_URUT;
  document.getElementById("kr-panel-buat").dataset.kx = "isi";
  document.getElementById("kr-buat-cari").value = idPO;
  const wadah = document.getElementById("kr-buat-tabel");
  wadah.innerHTML = '<p class="kr-buat-info">Memuat rincian...</p>';

  // Diingat supaya centang "izinkan lebih" bertahan saat rincian dimuat ulang.
  window.KR_IZIN_LEBIH = !!izinkanLebih;
  // D23: alasan "tanpa packing" milik SATU PO -- berganti PO mengosongkannya (muat ulang PO yang sama mempertahankannya)
  if (!krFormMilik_(idPO)) {
    KR_PO_DIPILIH = String(idPO || "").trim();
    window.KR_ALASAN_PACKING = "";
    window.KR_BUAT = null; window.KR_QTY_SIMPAN = null; window.KR_SETPO_PESAN = null;
    const r = document.getElementById("kr-buat-ringkas"); r.innerHTML = kxOrderHtml({ idPurchaseOrder: idPO }); r.classList.remove("hidden");   // nomor ordernya dulu, angkanya menyusul
    document.getElementById("kr-buat-sukses").classList.add("hidden");   // kabar surat jalan order sebelumnya
    krHitungTotalKirim();   // isiannya sudah tidak ada: total 0, Simpan mati
  }
  // Daftar ordernya sedang tersembunyi, jadi yang gagal dimuat bisa dicoba lagi di sini.
  const gagal = function (t) {
    wadah.innerHTML = '<p class="kr-buat-galat">' + rjdEscapeHtml_(t) + '</p><button type="button" class="kx-btn" onclick="krPilihPO(KR_PO_DIPILIH, KR_IZIN_LEBIH)">Coba lagi</button>';
    krHitungTotalKirim();   // kotak jumlahnya hilang selama gagal: total lama dan Simpan tidak boleh tetap hidup
  };

  fetch(KR_API_URL, {
    method: "POST",
    body: JSON.stringify({
      idToken: KR_ID_TOKEN, action: "getPOUntukPengiriman", idPurchaseOrder: idPO,
      izinkanLebihDariOrder: !!izinkanLebih
    })
  })
  .then(function (r) { return r.json(); })
  .then(function (d) {
    if (urut !== KR_PO_URUT) return;
    if (!d || !d.success) { gagal((d && d.error) || "Gagal memuat rincian PO."); return; }
    window.KR_BUAT = d;
    krRenderFormKirim();
  })
  .catch(function () {
    if (urut !== KR_PO_URUT) return;
    gagal("Gagal menghubungi server.");
  });
}

/* ============================================================
 * RANTAI KUANTITAS DI FORM SURAT JALAN
 * ============================================================
 * Batas kirim diambil dari tingkat TERENDAH di rantai yang punya angka per
 * size (lihat buat-pengiriman.gs). Angka "sisa" saja tidak cukup diberikan ke
 * admin: 89 itu sisa dari apa? Dari order, dari hasil potong, atau dari QC?
 * Tanpa itu, selisih yang muncul cuma bisa dilaporkan, tidak bisa ditelusuri.
 *
 * Jadi tiap baris size membawa rantainya sendiri: di laptop tiap tahap satu kolom, di HP satu baris kecil di bawah size-nya.
 *
 * Tahap yang belum ada datanya SENGAJA ditulis "belum dicatat", bukan
 * dihilangkan atau ditulis 0. Kosong dan nol itu dua hal yang sangat berbeda
 * di sini: nol berarti tidak ada yang lolos, kosong berarti belum ada yang
 * memeriksa -- dan menampilkan 0 untuk yang kedua akan membuat admin mengira
 * barangnya bermasalah padahal cuma catatannya yang belum masuk.
 * ============================================================ */

/** Sumber batas kirim -> [kelas, kalimat]. Panel yang sudah dipotong belum tentu sudah dijahit, makanya tingkat "cutting" mengingatkan. */
var KR_SUMBER_BATAS_TEKS = {
  qc: ["ok", "Batasnya jumlah yang lolos QC Finishing."],
  cutting: ["awas", "Belum ada catatan QC, jadi batasnya hasil potong. Pastikan barangnya sudah selesai dijahit."],
  order: ["awas", "Belum ada catatan potong dan QC, jadi batasnya jumlah order."]
};

/** Baris rantai kecil di bawah tiap size (HP). null = belum ada catatan sama sekali; angka 0 tetap ditampilkan sebagai 0. */
function krRantaiBaris_(b) {
  const n = function (v) { return v === null || v === undefined ? '<i>belum dicatat</i>' : '<b>' + v + '</b>'; };
  return '<div class="kr-rantai">order <b>' + (b.qtyOrder || 0) + '</b> · potong ' + n(b.qtyPotong) + ' · QC ' + n(b.siapKirim) + ' · terkirim <b>' + (b.terkirim || 0) + '</b></div>';
}

/** Kartu order di atas form. Tanpa d.baris = rinciannya belum tiba: nomor dan kliennya saja. */
function kxOrderHtml(d) {
  const x = kxPisah(d.idPurchaseOrder), k = (Array.isArray(window.KR_DAFTAR) ? window.KR_DAFTAR : []).filter(function (p) { return p.idPurchaseOrder === d.idPurchaseOrder; })[0] || {};
  const b = KR_SUMBER_BATAS_TEKS[d.sumberBatas] || KR_SUMBER_BATAS_TEKS.order, klien = d.namaKlien || k.namaKlien || "";
  return '<div class="kx-order-atas"><div><b>' + kxE(x.nama || x.no) + '</b><span>' + (x.nama ? kxE(x.no) + ' · ' : '') + '<span class="kr-buat-klien">' + kxE(klien) + '</span></span></div><button type="button" class="kx-btn" onclick="kxGanti()">Ganti order</button></div>' +
    (!d.baris ? '' : '<div class="kx-tiga-angka"><div><span>Order</span><b>' + kxN(d.totalOrder) + '</b></div><div><span>Terkirim</span><b>' + kxN(d.totalTerkirim) + '</b></div><div class="utama"><span>Bisa dikirim</span><b>' + (d.batasTerbuka ? "bebas" : kxN(d.totalSisa)) + '</b></div></div>' +
      // Sumber batas ditampilkan terang-terangan: admin perlu tahu angka "bisa dikirim" itu berdasarkan qty lolos QC, hasil potong, atau baru qty order.
      // v407 (butuh gs >= @435): PO tanpa catatan produksi per size -- izin membuka batasnya sepenuhnya.
      '<p class="kx-batas ' + b[0] + '">' + (d.batasTerbuka ? "Belum ada catatan potong dan QC, jadi jumlahnya tidak dibatasi." : b[1]) +
        // PO punya sesi QC Finishing, tapi semuanya baris format lama yang belum mengenal size: server turun ke tingkat berikutnya, dan layar
        // mengatakannya, supaya "kok batasnya bukan QC padahal QC sudah diisi" tidak jadi teka-teki.
        (d.adaCatatanQC && !d.qcPerSizeDipakai ? ' Catatan QC-nya ada, tapi tanpa rincian size.' : '') +
        (d.jumlahDibatasiOrder ? ' ' + d.jumlahDibatasiOrder + ' baris ditahan di jumlah order karena produksinya lebih.' : '') +
        (d.izinkanLebihDariOrder ? ' <b>Boleh melebihi jumlah order.</b>' : '') + '</p>');
}

function krRenderFormKirim() {
  const d = window.KR_BUAT;
  if (!d) return;

  const ringkas = document.getElementById("kr-buat-ringkas");
  ringkas.innerHTML = kxOrderHtml(d); ringkas.classList.remove("hidden");

  // Dikelompokkan per Warna supaya sejalan dengan cara orang gudang menghitung
  // (per bundel warna), bukan daftar panjang warna-size bercampur.
  const grup = {}, urut = [];
  d.baris.forEach(function (b, i) {
    const k = [b.brand, b.artikel, b.style, b.warna].join("||");
    if (!grup[k]) { grup[k] = []; urut.push(k); }
    grup[k].push({ b: b, i: i });
  });

  const btj = krBtjKolom_(d);   // null = PO tanpa BTJ yang belum dikirim: kolomnya tidak ada
  const potong = d.baris.some(function (b) { return b.qtyPotong != null; }), qc = d.baris.some(function (b) { return b.siapKirim != null; });   // tahap tanpa catatan sama sekali: tanpa kolom
  const adaSet = !!(d.set && d.set.length), panelSet = krSetPOPanelHtml_(d);   // 30 Okt 2026 (set PO): kosong untuk gs < @427. Belum ada set = cukup di bawah
  const tanpaId = d.baris.filter(function (b) { return !b.idDetailOrder; }).length, kolom = 5 + (potong ? 1 : 0) + (qc ? 1 : 0) + (btj ? 1 : 0);
  const angka = function (v) { return '<td class="kan kx-lap">' + (v == null ? '<span class="kr-buat-kosong">belum</span>' : kxN(v)) + '</td>'; };
  document.getElementById("kr-buat-tabel").innerHTML =
    krPackingPanelHtml_(d) +   // D23 (butuh gs >= @487): PO yang sudah dipacking -- kosong untuk PO tanpa packing
    (adaSet ? panelSet : '') +
    '<table class="kx-isian"><thead><tr><th>Size</th><th class="kan">Order</th>' + (potong ? '<th class="kan">Potong</th>' : '') + (qc ? '<th class="kan">Lolos QC</th>' : '') +
      '<th class="kan">Terkirim</th><th class="kan">Bisa dikirim</th><th class="kan">Kirim</th>' + (btj ? '<th>Barang tidak jadi</th>' : '') + '</tr></thead>' +
    urut.map(function (k) {
      const bagian = k.split("||"), rows = grup[k];
      return '<tbody><tr class="kr-buat-grup"><td colspan="' + kolom + '"><div><span class="kx-warna"><b>' + kxE(bagian[3] || "-") + '</b><i>' + kxE([bagian[1], bagian[2]].filter(Boolean).join(" / ")) + '</i>' + krSetPOLencana_(d, rows[0].b) + '</span>' +
          '<span class="kx-sub" data-bisa="' + rows.reduce(function (s, x) { return s + Math.max(0, x.b.sisa); }, 0) + '"></span></div></td></tr>' +
        rows.map(function (x) {
          const b = x.b;
          // v407: baris BEBAS (izin + PO tanpa catatan produksi) tetap bisa diisi walau sisa terhadap PO-nya 0, tanpa max.
          const habis = b.sisa <= 0 && !b.bebas;
          return '<tr class="kx-b' + (habis ? ' kr-habis' : '') + '"><td class="kr-buat-size"><b>' + kxE(b.size || "-") + '</b>' +
              (b.idDetailOrder ? '' : ' <span class="kr-buat-tanda" title="tanpa ID Detail Order, harga di invoice perlu diisi manual">!</span>') + krRantaiBaris_(b) + '</td>' +
            angka(b.qtyOrder || 0) + (potong ? angka(b.qtyPotong) : '') + (qc ? angka(b.siapKirim) : '') + angka(b.terkirim || 0) +
            '<td class="kan kx-bisa">' + (habis ? '' : '<span class="kx-hp">sisa </span><b>' + (b.bebas ? "bebas" : kxN(b.sisa)) + '</b>') + '</td>' +
            '<td class="kan kx-kotak">' + (habis ? '<span class="kr-buat-kosong">' + ((b.terkirim || 0) >= (b.qtyOrder || 0) ? "sudah semua" : "belum ada") + '</span>'
              : '<input class="kr-kirim-qty" type="number" inputmode="numeric" min="0"' + (b.bebas ? ' data-bebas="1"' : ' max="' + b.sisa + '"') +
                ' data-i="' + x.i + '" oninput="krHitungTotalKirim()" placeholder="0" aria-label="Kirim ' + kxE([b.warna, b.size].filter(Boolean).join(" ")) + '"/>') + '</td>' +
            (btj ? '<td class="kr-btj-sel">' + krBtjSelHtml_(btj.per[x.i]) + '</td>' : '') + '</tr>';
        }).join("") + '</tbody>';
    }).join("") + '</table>' +
    (tanpaId ? '<p class="kx-catat"><b>!</b> ' + tanpaId + ' baris tanpa ID Detail Order: harganya diisi sendiri saat membuat invoice.</p>' : '') +
    '<p class="kr-buat-lebih-info hidden" id="kr-buat-lebih-info"></p>' +   // v407: kelebihan di atas PO, per ketikan
    '<div id="kx-btj-tempat"></div>' +
    // NISAN v407 (opsi 1 Femri, 3 Nov 2026): izin ini dulu hanya muncul kalau ada baris yang hasil produksinya MELEBIHI
    // order ("tombol yang jarang relevan rawan salah klik"). Terukur (sensusBatasKirim): 100 dari 121 PO terbuka tidak punya
    // catatan produksi per size, jadi izinnya TIDAK PERNAH muncul di sana dan satu-satunya jalan keluar yang dipakai orang
    // adalah mengubah qty PO (MANSL 288). Sekarang selalu ada; alasan & tanda surat jalan hanya diminta server kalau ada baris
    // yang BENAR-BENAR melewati qty PO, jadi centang yang tidak dipakai tidak meninggalkan jejak.
    '<div class="kx-izin"><label><input type="checkbox" id="kr-buat-izin-lebih"' + (d.izinkanLebihDariOrder ? ' checked' : '') + '/><span><b>Kirim melebihi jumlah order</b><i>Kalau klien minta kelebihan produksinya ikut. Tagihan mengikuti yang dikirim. ' +
        (d.sumberBatas === "order" ? "Order ini belum punya catatan produksi, jadi jumlahnya bebas." : "Batasnya tetap hasil produksi.") + '</i></span></label>' +
      (d.izinkanLebihDariOrder ? '<input type="text" id="kr-buat-alasan-lebih" class="kr-buat-alasan" placeholder="Alasan, wajib kalau melebihi order" aria-label="Alasan melebihi jumlah order" value="' + kxE(window.KR_ALASAN_LEBIH || "") + '"/>' : '') + '</div>' +
    (adaSet ? '' : panelSet);

  const alasanPk = document.getElementById("kr-buat-alasan-packing");
  if (alasanPk) alasanPk.addEventListener("input", function () { window.KR_ALASAN_PACKING = alasanPk.value; });

  // Mencentang = muat ulang rincian dengan plafon dimatikan, supaya kolom "Bisa dikirim"
  // langsung menunjukkan batas yang sebenarnya. Kalau cuma mengubah validasi
  // saat simpan, admin akan mengetik angka yang menurut layar melanggar batas
  // -- membingungkan, dan mengundang dugaan sistemnya rusak.
  const cbIzin = document.getElementById("kr-buat-izin-lebih"), alasanEl = document.getElementById("kr-buat-alasan-lebih");
  cbIzin.addEventListener("change", function () {
    window.KR_ALASAN_LEBIH = alasanEl ? alasanEl.value : "";
    krSetPOMuatUlang_(cbIzin.checked);   // dulu krPilihPO langsung: jumlah yang sudah diketik hilang
  });
  if (alasanEl) alasanEl.addEventListener("input", function () { window.KR_ALASAN_LEBIH = alasanEl.value; });

  const inp = document.getElementById("kr-buat-tanggal");
  if (inp && !inp.value) inp.value = krUmHariIni_();
  krSetPOPulihkan_(d);   // qty yang diketik sebelum set disimpan + pesan hasil simpan set
  krHitungTotalKirim();
}

/* ---- BTJ / BARANG TIDAK JADI (15 Des 2026, keputusan Femri "A, ikut saran"; butuh gs btj.js) ----
 * PT MAS mengenakan denda kalau yang dikirim kurang dari data cutting, jadi barang yang tidak jadi ikut surat jalan -- di kolomnya sendiri, dan
 * tidak masuk invoice. Jumlah & alasannya dicatat QC (Produksi > Finishing > BTJ); di sini gudang hanya mengisi berapa yang ikut dikirim, satu
 * kotak per catatan, KOSONG bawaannya. Surat jalan boleh berisi BTJ saja (menyusul). PO tanpa BTJ yang belum dikirim: kolom dan kotaknya tidak ada.
 * Jawaban server tanpa medan `btj` (gs lama) = form persis v525.
 */
function krBtjSisa_(d) { return ((d && d.btj && d.btj.catatan) || []).filter(function (c) { return c.aktif && c.sisa > 0; }); }
/** Catatan per baris tabel: lewat ID Detail Order, kalau tidak ada lewat warna + size. Yang tidak ketemu menumpang baris pertama, supaya tetap terlihat. */
function krBtjKolom_(d) {
  const sisa = krBtjSisa_(d), rapi = function (x) { return String(x || "").trim().toLowerCase(); }, per = {};
  if (!sisa.length) return null;
  sisa.forEach(function (c) {
    let i = c.idDetailOrder ? d.baris.findIndex(function (b) { return b.idDetailOrder === c.idDetailOrder; }) : -1;
    if (i < 0) i = d.baris.findIndex(function (b) { return rapi(b.style) === rapi(c.style) && rapi(b.warna) === rapi(c.warna) && rapi(b.size) === rapi(c.size); });
    (per[Math.max(0, i)] = per[Math.max(0, i)] || []).push(i < 0 ? Object.assign({ asing: true }, c) : c);
  });
  return { per: per };
}
function krBtjSelHtml_(daftar) {
  return (daftar || []).map(function (c) {
    return '<div class="kr-btj-isi"><div class="kr-btj-ket"><b>BTJ</b> ' + kxE(c.alasan || "-") + (c.asing ? ' (' + kxE([c.warna, c.size].filter(Boolean).join(" ")) + ')' : '') + '<br/>dari ' + c.sisa + (c.ditagih ? ', <b>tetap ditagih</b>' : ', tidak ditagih') + '</div>' +
      '<input class="kr-btj-qty" type="number" inputmode="numeric" min="0" max="' + c.sisa + '" data-btj="' + kxE(c.idBtj) + '" data-ditagih="' + (c.ditagih ? 1 : 0) +
      '" oninput="krHitungTotalKirim()" placeholder="0" aria-label="BTJ ' + kxE([c.warna, c.size, c.alasan].filter(Boolean).join(" ")) + '"/></div>';
  }).join("");
}
/** Yang sedang diketik: { pcs, ditagih, daftar: [{ idBtj, jumlah }], belum: pcs tercatat yang tidak diikutkan, salah: ada kotak merah }. */
function krBtjKetik_() {
  const h = { pcs: 0, ditagih: 0, daftar: [], belum: 0, salah: false };
  document.querySelectorAll(".kr-btj-qty").forEach(function (inp) {
    const v = Number(inp.value) || 0;
    const salah = v > Number(inp.max) || v < 0 || Math.floor(v) !== v;
    inp.classList.toggle("kr-lebih", salah); if (salah) h.salah = true;
    h.belum += Math.max(0, Number(inp.max) - v);
    if (v <= 0) return;
    h.pcs += v; if (inp.dataset.ditagih === "1") h.ditagih += v;
    h.daftar.push({ idBtj: inp.dataset.btj, jumlah: v });
  });
  return h;
}
function krBtjSemua_() {
  document.querySelectorAll(".kr-btj-qty").forEach(function (inp) { inp.value = inp.max; });
  krHitungTotalKirim();
}
/** Kotak di bawah tabel: barang jadi, BTJ, dan kurangnya terhadap hasil potong -- angka yang dipakai klien untuk denda. */
function krBtjRingkas_(jadi, k) {
  const d = window.KR_BUAT, w = document.getElementById("kx-btj-tempat"); if (!w) return;
  if (!krBtjSisa_(d).length) { w.innerHTML = ""; return; }
  const baris = function (label, n, kelas) { return '<div class="kr-btj-garis' + (kelas ? ' ' + kelas : '') + '"><span>' + label + '</span><b>' + n + '</b></div>'; };
  const potong = d.baris.reduce(function (a, b) { return a + (Number(b.qtyPotong) || 0); }, 0);
  const kurang = potong - (d.totalTerkirim || 0) - (d.btj.total.terkirim || 0) - jadi - k.pcs;
  w.innerHTML = '<div class="kr-btj-ringkas" id="kr-btj-ringkas">' + baris("Barang jadi, masuk invoice", jadi) + baris("Barang tidak jadi, tidak ditagih", k.pcs - k.ditagih) +
    (k.ditagih ? baris("Barang tidak jadi, tetap ditagih", k.ditagih) : "") +
    (potong > 0 ? baris(kurang > 0 ? "Masih kurang dari hasil potong " + potong : "Hasil potong " + potong + " sudah terkirim semua", kurang > 0 ? kurang : "&#10003;", kurang > 0 ? "kurang" : "pas") : "") +
    (k.belum > 0 ? '<button type="button" class="kx-btn kr-btj-semua" onclick="krBtjSemua_()">Ikutkan semua barang tidak jadi</button>' : '') + '</div>';
}

/* ---- PO YANG SUDAH DIPACKING (SPEC-PACKING D23, 30 Nov 2026; butuh gs >= @487) ----
 * 261029/MCONX A34: kiriman kedua dibuat dari form ini, barangnya seketika "terkirim", dan bagian packing tidak bisa lagi mencatat karung &
 * plastiknya. Sekarang server menolak surat jalan langsung untuk PO yang punya packing (bukan Batal), kecuali pemilik/admin dengan alasan
 * yang ikut tertulis di Catatan surat jalan. Form mengatakannya SEBELUM orang mengetik qty: yang tidak boleh melewati melihat tombol
 * Simpan mati beserta sebabnya; yang boleh mendapat kotak alasan. Payload gs lama (tanpa `packing`) = panel tidak ada, form persis v454.
 */
function krPackingAda_(d) { return !!(d && d.packing && Array.isArray(d.packing.daftar) && d.packing.daftar.length); }
function krPackingPanelHtml_(d) {
  if (!krPackingAda_(d)) return "";
  const sebut = d.packing.daftar.map(function (x) { return rjdEscapeHtml_(x.idPacking) + ' (T' + (x.kirimanKe || "?") + ', ' + rjdEscapeHtml_(x.status) + ')'; }).join(", ");
  return '<div class="kr-buat-bypass kr-buat-packing" id="kr-buat-packing"><label>PO ini dikirim lewat packing</label>' +
    '<div class="kr-buat-bypass-ket">' + sebut + '. Surat jalannya diterbitkan dari <b>Produksi &#8594; Packing &amp; Kirim &#8594; Packing</b>, supaya isi karung &amp; plastiknya tercatat. ' +
    (d.packing.bolehLewati
      ? 'Sebagai pemilik/admin Anda boleh membuat surat jalan langsung dari sini, dengan alasan yang ikut tertulis di catatan surat jalan.</div>' +
        '<input type="text" id="kr-buat-alasan-packing" class="kr-buat-alasan" maxlength="200" placeholder="Alasan surat jalan tanpa packing (wajib) &#8212; mis. barang susulan 3 pcs, tidak dikarungkan" ' +
        'value="' + rjdEscapeHtml_(window.KR_ALASAN_PACKING || "") + '"/>'
      : 'Surat jalan langsung untuk PO ini hanya bisa dibuat pemilik atau admin' + (krBtjSisa_(d).length ? ', kecuali yang isinya BTJ saja.' : '.') + '</div>') + '</div>';
}

/** v407: baris yang total kirimnya (terkirim + ketikan) melewati qty PO -> ["Butter S +5", ...]. Sama dengan hitungan server. */
function krLebihPO_() {
  const d = window.KR_BUAT, hasil = [];
  if (!d) return hasil;
  document.querySelectorAll(".kr-kirim-qty").forEach(function (inp) {
    const v = Number(inp.value) || 0; if (v <= 0) return;
    const b = d.baris[Number(inp.dataset.i)]; if (!b) return;
    const lebih = (b.terkirim || 0) + v - (b.qtyOrder || 0);
    if (lebih > 0) hasil.push((b.warna || "-") + " " + (b.size || "-") + " +" + lebih);
  });
  return hasil;
}

function krHitungTotalKirim() {
  let total = 0;
  document.querySelectorAll(".kr-kirim-qty").forEach(function (inp) {
    const v = Number(inp.value) || 0;
    // v407: kotak baris bebas tidak punya max -- ia tidak pernah "melebihi sisa" (Number("") = 0 akan menandai semuanya).
    inp.classList.toggle("kr-lebih", inp.hasAttribute("max") && v > (Number(inp.max) || 0));
    total += v;
  });
  const lebih = krLebihPO_(), info = document.getElementById("kr-buat-lebih-info");
  if (info) {
    info.textContent = lebih.length ? "Melebihi qty PO: " + lebih.join(", ") + " -- alasan wajib diisi, tercatat di surat jalan." : "";
    info.classList.toggle("hidden", !lebih.length);
  }
  const btj = krBtjKetik_();
  krBtjRingkas_(total, btj);
  const el = document.getElementById("kr-buat-total");
  if (el) el.textContent = total + btj.pcs;
  const btn = document.getElementById("kr-buat-simpan-btn");
  // D23: PO berpacking & bukan pemilik/admin -> Simpan mati dengan sebabnya (server juga menolak)
  // Surat jalan yang isinya hanya BTJ tidak lewat packing, jadi tidak dikunci (aturan yang sama di server).
  const terkunciPacking = krPackingAda_(window.KR_BUAT) && !window.KR_BUAT.packing.bolehLewati && !(total <= 0 && btj.pcs > 0);
  const judulKunci = "PO ini dikirim lewat packing -- surat jalannya diterbitkan dari tab Packing";
  if (btn) {
    btn.disabled = KR_MENYIMPAN || (total + btj.pcs <= 0) || terkunciPacking;
    // atribut title hanya disentuh untuk PO berpacking -- tombol PO lain tetap tanpa atribut itu (identik v454)
    if (terkunciPacking) btn.title = judulKunci; else if (btn.getAttribute("title") === judulKunci) btn.removeAttribute("title");
  }
  // subtotal per warna: "bisa 136" sebelum diisi, "108 dari 136" sesudahnya
  document.querySelectorAll(".kx-isian > tbody").forEach(function (t) {
    const s = t.querySelector(".kx-sub"), bisa = Number(s.dataset.bisa); let n = 0;
    t.querySelectorAll(".kr-kirim-qty").forEach(function (i) { n += Number(i.value) || 0; });
    s.textContent = n ? kxN(n) + (bisa ? " dari " + kxN(bisa) : "") : (bisa ? "bisa " + kxN(bisa) : ""); s.classList.toggle("ada", n > 0);
  });
  krSetPOCek_();   // 30 Okt 2026 (set PO): peringatan set tidak lengkap, mengikuti tiap ketikan
}

/** tanpaSisaBtj = true: orangnya sudah menjawab kartu "masih ada BTJ yang belum diikutkan". */
function krSimpanPengiriman(tanpaSisaBtj) {
  const d = window.KR_BUAT;
  if (!d || KR_MENYIMPAN) return;

  const baris = [];
  document.querySelectorAll(".kr-kirim-qty").forEach(function (inp) {
    const v = Number(inp.value) || 0;
    if (v <= 0) return;
    const b = d.baris[Number(inp.dataset.i)];
    baris.push({
      idDetailOrder: b.idDetailOrder, brand: b.brand, artikel: b.artikel,
      style: b.style, warna: b.warna, size: b.size, jumlah: v
    });
  });
  const btj = krBtjKetik_();
  if (!baris.length && !btj.daftar.length) { alert("Belum ada qty yang diisi."); return; }
  if (btj.salah) { alert("Jumlah BTJ di kotak merah tidak bisa dikirim: melebihi yang dicatat QC, atau bukan bilangan bulat."); return; }
  // 30 Okt 2026 (set PO): set yang tidak lengkap BOLEH dikirim (kiriman bertahap itu sah), tapi tidak boleh
  // terjadi tanpa sengaja -- kertasnya akan mencetak sisanya per potong, bukan per set.
  const awasSet = krSetPOCek_();
  if (awasSet && !confirm("Ada " + awasSet + " peringatan set (lihat kotak Set di atas tabel): qty anggota set tidak sama, " +
      "jadi sebagian akan tercetak per potong, bukan per set.\n\nTetap simpan surat jalan?")) return;

  // Diperiksa di sini JUGA, bukan cuma di backend -- supaya admin tidak
  // kehilangan isian yang sudah diketik gara-gara ditolak server.
  // v407: alasan hanya kalau ada baris yang BENAR-BENAR melewati qty PO (sama dengan server @435).
  const cbIzinSimpan = document.getElementById("kr-buat-izin-lebih"), lebihPO = krLebihPO_();
  if (cbIzinSimpan && cbIzinSimpan.checked && lebihPO.length) {
    const alasan = ((document.getElementById("kr-buat-alasan-lebih") || {}).value || "").trim();
    if (alasan.length < 5) {
      alert("Mengirim melebihi qty PO wajib disertai alasan (minimal 5 karakter): " + lebihPO.join(", ") + ".\n\n" +
        "Contoh: klien minta kelebihan ikut dikirim");
      return;
    }
  }

  // D23: PO berpacking -- alasan wajib (pemilik/admin); yang lain sudah dihentikan tombol mati, tapi diperiksa lagi di sini
  let alasanPacking = "";
  if (krPackingAda_(d) && baris.length) {
    if (!d.packing.bolehLewati) { alert("PO ini dikirim lewat packing. Surat jalannya diterbitkan dari Produksi > Packing & Kirim > Packing.\n\nSurat jalan langsung hanya bisa dibuat pemilik atau admin."); return; }
    alasanPacking = ((document.getElementById("kr-buat-alasan-packing") || {}).value || "").trim();
    if (alasanPacking.length < 5) { alert("PO ini dikirim lewat packing. Surat jalan langsung (tanpa packing) wajib disertai alasan (minimal 5 huruf).\n\nContoh: barang susulan 3 pcs, tidak dikarungkan"); return; }
  }

  // BTJ yang tercatat tapi tidak diikutkan: boleh menyusul, tapi tidak boleh terlewat tanpa sengaja (denda kekurangan kirim).
  if (btj.belum > 0 && tanpaSisaBtj !== true) {
    rjdKartu_({ id: "kr-btj-tanya", judul: "BTJ belum diikutkan semua", siapa: '<b>' + rjdEscapeHtml_(d.idPurchaseOrder) + '</b>',
      ket: btj.belum + " pcs barang tidak jadi sudah dicatat QC tapi tidak ikut surat jalan ini. Klien bisa menghitungnya sebagai kekurangan kirim. Masih bisa dikirim belakangan dengan surat jalan sendiri.",
      tombol: "Simpan tanpa " + btj.belum + " pcs itu", tidak: "Kembali",
      kirim: function () { krSimpanPengiriman(true); return Promise.resolve(true); } });
    return;
  }

  const btn = document.getElementById("kr-buat-simpan-btn");
  btn.disabled = true;
  btn.textContent = "Menyimpan...";

  const payloadSJ = {
        idPurchaseOrder: d.idPurchaseOrder,
        tanggal: (document.getElementById("kr-buat-tanggal") || {}).value || "",
        jenisPengiriman: (document.getElementById("kr-buat-jenis") || {}).value || "Produksi",
        metodePengiriman: (document.getElementById("kr-buat-metode") || {}).value || "",
        // v141: nama kurir -- opsional, SIAPA yang mengantar (bukan CARAnya;
        // itu "Metode kirim"). Backend yang menulis ID Klien: turunan dari PO,
        // tidak dikirim dari sini supaya layar tak bisa salah menulis klien.
        kurir: (document.getElementById("kr-buat-kurir") || {}).value || "",
        noResi: (document.getElementById("kr-buat-resi") || {}).value || "",
        catatan: (document.getElementById("kr-buat-catatan") || {}).value || "",
        izinkanLebihDariOrder: !!(document.getElementById("kr-buat-izin-lebih") || {}).checked,
        alasanLebihDariOrder: (document.getElementById("kr-buat-alasan-lebih") || {}).value || "",
        baris: baris
      };
  if (btj.daftar.length) payloadSJ.btj = btj.daftar;   // butuh gs btj.js; payload PO tanpa BTJ identik v525
  if (alasanPacking) payloadSJ.alasanTanpaPacking = alasanPacking;   // D23: hanya dikirim untuk PO berpacking -- payload PO lain identik v454
  // @P18-A (v373, butuh gs >= @397): kunci kiriman terikat isian. Dulu jawaban yang hilang + Simpan lagi =
  // SURAT JALAN KEDUA: stok siap kirim berkurang dua kali, detailnya dasar invoice ganda.
  payloadSJ.idPermintaan = rjdKunciIsian_("suratjalan", payloadSJ);
  let jawabanTiba = false;
  const isianKirim = krIsianLayar_();
  KR_MENYIMPAN = true;
  fetch(KR_API_URL, {
    method: "POST",
    body: JSON.stringify({
      idToken: KR_ID_TOKEN, action: "simpanPengiriman",
      payload: payloadSJ
    })
  })
  .then(function (r) { jawabanTiba = true; return r.json(); })
  .then(function (h) {
    rjdKunciLepas_("suratjalan");
    KR_MENYIMPAN = false;
    btn.textContent = "Simpan Surat Jalan";
    // Order lain bisa sudah dipilih selama menyimpan: kabarnya menyebut ordernya, dan tombol Simpan ikut isian yang ADA di form.
    const milik = kxFormTerbuka_(d.idPurchaseOrder), untuk = milik ? "" : " untuk " + d.idPurchaseOrder;
    if (!h || !h.success) {
      krHitungTotalKirim();
      alert((milik ? "" : "Surat jalan" + untuk + " TIDAK tersimpan.\n\n") + ((h && h.error) || "Gagal menyimpan surat jalan."));
      return;
    }

    document.getElementById("kr-buat-sukses").innerHTML =
      '<div class="kr-sukses-isi">' +
        (h.sudahTercatat
          ? '<b>' + rjdEscapeHtml_(h.idPengiriman) + '</b> SUDAH tersimpan sebelumnya' + rjdEscapeHtml_(untuk) + ' &#8212; kiriman tadi tidak membuat surat jalan kedua.'
          : '<b>' + rjdEscapeHtml_(h.idPengiriman) + '</b> tersimpan' + rjdEscapeHtml_(untuk) + ' &#183; ' +
            h.totalQty + ' pcs (' + h.jumlahBaris + ' baris)' + (h.totalBtj ? ' + ' + h.totalBtj + ' BTJ' : '') + '. Sisa kirim: <b>' + h.sisaSetelahIni + '</b>.') +
        (h.barisTanpaIdDetailOrder
          ? '<div class="kr-sukses-catat">' + h.barisTanpaIdDetailOrder +
            ' baris tidak punya ID Detail Order &#8212; harga di invoice nanti perlu diisi manual.</div>'
          : '') +
        '<a class="kr-cetak-btn" target="_blank" href="/p/cetak.html?jenis=suratjalan&amp;id=' +
          encodeURIComponent(h.idPengiriman) + '">Cetak Surat Jalan</a>' +
      '</div>';
    document.getElementById("kr-buat-sukses").classList.remove("hidden");
    if (milik && !document.getElementById("kr-panel-buat").classList.contains("hidden")) window.scrollTo({ top: 0, behavior: "smooth" });   // kabarnya di atas form, tombol Simpan di bawahnya
    // Daftar & rincian dua-duanya berubah: dimuat ulang. Order lain yang dipilih selama menyimpan tetap di form.
    krDaftarBerubah_();
    if (milik) {
      window.KR_ALASAN_PACKING = "";   // D23: alasan milik surat jalan yang baru tersimpan, bukan yang berikutnya
      window.KR_QTY_SIMPAN = null;     // isian yang dititipkan simpan set (krSetPOMuatUlang_) sudah terkirim: tidak boleh terisi lagi
      krPilihPO(d.idPurchaseOrder);
    } else if (krFormMilik_(d.idPurchaseOrder)) {
      KR_PO_DIPILIH = ""; window.KR_BUAT = null; window.KR_QTY_SIMPAN = null;   // formnya ditinggal lewat "Ganti order": jumlah yang sudah terkirim tidak boleh menunggu di sana
    }
    krHitungTotalKirim();
  })
  .catch(function () {
    KR_MENYIMPAN = false;
    btn.textContent = "Simpan Surat Jalan";
    krHitungTotalKirim();
    const milik = kxFormTerbuka_(d.idPurchaseOrder), sama = milik && krIsianLayar_() === isianKirim;
    // @P18-A: sebelum jawaban tiba keadaannya TIDAK DIKETAHUI -- permintaannya bisa sudah tercatat. Kuncinya
    // disimpan, jadi Simpan lagi dengan isian yang SAMA aman. Isian yang sudah lain (diubah, atau formnya dimuat ulang) mendapat
    // kunci baru = surat jalan kedua, jadi itu tidak disuruh. Jawaban yang tiba tapi rusak (bukan JSON) juga belum pasti.
    alert((jawabanTiba ? "Jawaban server tidak terbaca" : "Jawaban server tidak sampai") +
      " -- surat jalan " + (milik ? "" : "untuk " + d.idPurchaseOrder + " ") + "BELUM PASTI tersimpan.\n\n" +
      (sama ? "Tekan Simpan lagi tanpa mengubah isian: kiriman ulang dari isian yang sama tidak membuat surat jalan kedua."
            : "Periksa dulu ordernya di Status Kirim sebelum membuatnya lagi."));
    krDaftarBerubah_();   // mungkin sudah tersimpan: Status Kirim tidak boleh tetap memperlihatkan keadaan sebelumnya
  });
}

/* ============================================================
 * SET PO DI FORM SURAT JALAN (30 Okt 2026, butuh gs >= @427 -- set-po.js)
 * ============================================================
 * Order yang dijual per SET (261029/MCONX A33: Dress + Outer, harga per set) dicatat per potong. Panel ini:
 *   1. menampilkan & mengatur susunan set PO (rute simpanSetPO, bagian gudang -- yang membuat surat jalan); sejak v420 lewat
 *      komponen bersama rjdSetPO* di simpro-global.js -- pintu keduanya panel Set di modal Edit PO;
 *   2. memperingatkan kalau qty anggota satu set tidak sama -- kertasnya akan mencetak sisanya per potong.
 * Pasangan warna memakai rjdSetPasanganWarna_ (simpro-global.js), aturan yang SAMA dengan cetakan, jadi
 * peringatan di sini dan isi kertas tidak berbeda pendapat. Payload gs lama (tanpa `set`) = panel tidak ada.
 * Susunan baru dimuat ulang dari server (satu bentuk kunci anggota: server), dan qty yang sudah diketik
 * dipulihkan -- menyimpan set tidak boleh menghapus isian surat jalan.
 */
function krSetPOCari_(d, setId){
  return (d && Array.isArray(d.set) ? d.set : []).filter(function (s) { return s.id === setId; })[0] || null;
}
function krKunciBaris_(b){ return b.idDetailOrder || [b.brand, b.artikel, b.style, b.warna, b.size].join("||"); }

/** Lencana di kepala grup baris: style ini anggota set mana. */
function krSetPOLencana_(d, b){
  const s = b && b.setId ? krSetPOCari_(d, b.setId) : null;
  return s ? ' <span class="kr-setpo-lencana">' + rjdEscapeHtml_(s.nama) + '</span>' : '';
}

/** Style unik PO ini (urutan baris form) + nama set-nya sekarang. */
function krSetPOItem_(d){
  const hasil = [], ada = {};
  (d.baris || []).forEach(function (b) {
    const k = [b.brand, b.artikel, b.style].join("||");
    if (ada[k]) return;
    ada[k] = true;
    const s = b.setId ? krSetPOCari_(d, b.setId) : null;
    hasil.push({ brand: b.brand || "", artikel: b.artikel || "", style: b.style || "", setNama: s ? s.nama : "" });
  });
  return hasil;
}

// v420: panel, editor, susunan & simpan pindah ke simpro-global.js (rjdSetPO*) -- dipakai juga panel Set di modal Edit PO.
// Pembungkus di bawah mempertahankan nama lama (onclick markup & harness jalan135) dan menyambungkan API, token, serta
// sesudah-simpan milik form ini: muat ulang form sambil memulihkan qty yang sudah diketik.
function krSetPOPanelHtml_(d){
  if (!d || !Array.isArray(d.set)) return "";   // gs < @427: fiturnya belum ada di server
  return rjdSetPOPanelHtml_({ set: d.set, galat: d.setGalat, atur: "krSetPOBuka()", cek: true });
}

function krSetPOBuka(){
  const d = window.KR_BUAT;
  if (!d) return;
  rjdSetPOBuka_(krSetPOItem_(d), d.set, { simpan: "krSetPOSimpan()", batal: "krSetPOBatal()" });
}

function krSetPOBatal(){ rjdSetPOBatal_(); }

function krSetPOSimpan(){
  const d = window.KR_BUAT;
  if (!d) return;
  rjdSetPOSimpan_({ idPO: d.idPurchaseOrder, apiUrl: KR_API_URL, idToken: KR_ID_TOKEN, sesudah: function (h, teks) {
    if (!krFormMilik_(d.idPurchaseOrder)) return;   // order lain sudah dipilih selama menyimpan: form dan pesannya bukan milik set ini
    window.KR_SETPO_PESAN = teks;
    if (!kxFormTerbuka_(d.idPurchaseOrder)) return;   // "Ganti order" ditekan selagi menyimpan: susunannya dimuat saat ordernya dibuka lagi
    if (window.KR_BUAT) krSetPOMuatUlang_();
    else krPilihPO(d.idPurchaseOrder, window.KR_IZIN_LEBIH);   // ditinggal lalu dipilih lagi: muatannya bisa lebih tua daripada set ini
  }});
}

/** Muat ulang form dari server (setId per baris ditempel server), qty yang sudah diketik diingat. izin = centang "Kirim melebihi jumlah order"
 *  yang baru; tanpa itu, yang sedang berlaku. 13 Des 2026: dipakai centang itu juga. Batas tiap baris mengikuti jawaban server, jadi jumlah yang
 *  sekarang melewatinya tetap tampil dan ditandai merah; hanya baris yang jadi "selesai" yang tidak punya kotak lagi. jalan217. */
function krSetPOMuatUlang_(izin){
  const d = window.KR_BUAT;
  if (!d) return;
  const kotak = document.querySelectorAll(".kr-kirim-qty"), nilai = {};
  kotak.forEach(function (inp) {
    const b = d.baris[Number(inp.dataset.i)];
    if (b && inp.value !== "") nilai[krKunciBaris_(b)] = inp.value;
  });
  document.querySelectorAll(".kr-btj-qty").forEach(function (inp) { if (inp.value !== "") nilai["btj|" + inp.dataset.btj] = inp.value; });
  // Tabelnya sedang dimuat atau gagal dimuat (tidak ada kotak): titipan yang belum dikembalikan tidak ditimpa dengan yang kosong.
  if (kotak.length) window.KR_QTY_SIMPAN = { po: d.idPurchaseOrder, nilai: nilai };
  krPilihPO(d.idPurchaseOrder, izin === undefined ? window.KR_IZIN_LEBIH : izin);
}

/** Dipanggil krRenderFormKirim: pulihkan qty yang diketik sebelum set disimpan + tampilkan hasil simpan set. */
function krSetPOPulihkan_(d){
  const qs = window.KR_QTY_SIMPAN;
  window.KR_QTY_SIMPAN = null;
  if (qs && d && qs.po === d.idPurchaseOrder) {
    document.querySelectorAll(".kr-kirim-qty").forEach(function (inp) {
      const b = d.baris[Number(inp.dataset.i)];
      const v = b ? qs.nilai[krKunciBaris_(b)] : undefined;
      if (v !== undefined) inp.value = v;
    });
    document.querySelectorAll(".kr-btj-qty").forEach(function (inp) { const v = qs.nilai["btj|" + inp.dataset.btj]; if (v !== undefined) inp.value = v; });
  }
  const el = document.getElementById("kr-setpo-hasil");
  if (el && window.KR_SETPO_PESAN) el.textContent = window.KR_SETPO_PESAN;
  window.KR_SETPO_PESAN = null;
}

/**
 * Peringatan set tidak lengkap dari qty yang SEDANG diketik. Tidak memblokir: kiriman bertahap per potong itu
 * sah, tapi tidak boleh terjadi tanpa sengaja (krSimpanPengiriman meminta konfirmasi). Kembali: jumlah peringatan.
 */
function krSetPOCek_(){
  const d = window.KR_BUAT, el = document.getElementById("kr-setpo-cek");
  if (!el) return 0;
  if (!d || !Array.isArray(d.set) || !d.set.length) { el.innerHTML = ""; return 0; }
  const isi = {};
  document.querySelectorAll(".kr-kirim-qty").forEach(function (inp) {
    const b = d.baris[Number(inp.dataset.i)];
    const v = Number(inp.value) || 0;
    if (!b || !b.setId || v <= 0) return;
    const s = krSetPOCari_(d, b.setId);
    if (!s || !(b.setAnggota >= 0 && b.setAnggota < s.anggota.length)) return;
    const g = isi[s.id] || (isi[s.id] = s.anggota.map(function () { return []; }));
    g[b.setAnggota].push({ warna: String(b.warna || "").trim() || "-", size: String(b.size || "").trim() || "-", q: v });
  });
  const awas = [], ok = [];
  d.set.forEach(function (s) {
    const g = isi[s.id];
    if (!g) return;
    const nama = s.anggota.map(function (a) { return a.style || a.deskripsi || "-"; });
    const pasang = rjdSetPasanganWarna_(g.map(function (arr) { return arr.map(function (x) { return x.warna; }); }));
    if (!pasang) {
      const absen = nama.filter(function (n, i) { return !g[i].length; });
      awas.push(s.nama + ": " + (absen.length ? absen.join(", ") + " belum diisi" : "warna anggotanya tidak bisa dipasangkan") +
        ", jadi akan tercetak per potong, bukan per set.");
      return;
    }
    const sel = g.map(function () { return {}; });
    g.forEach(function (arr, i) {
      arr.forEach(function (x) {
        const baris = pasang(i, x.warna);
        if (baris === null) { awas.push(s.nama + ": " + nama[i] + " " + x.warna + " " + x.size + " " + x.q + " pcs tanpa pasangan warna."); return; }
        const kk = baris + "||" + x.size;
        sel[i][kk] = (sel[i][kk] || 0) + x.q;
      });
    });
    const semua = [];
    sel.forEach(function (m) { Object.keys(m).forEach(function (k) { if (semua.indexOf(k) === -1) semua.push(k); }); });
    let jumlahSet = 0;
    semua.forEach(function (kk) {
      const qs = sel.map(function (m) { return m[kk] || 0; });
      const q = Math.min.apply(null, qs);
      jumlahSet += q;
      if (Math.max.apply(null, qs) !== q) {
        const bagian = kk.split("||");
        awas.push(s.nama + " " + (bagian[0] !== "-" ? bagian[0] + " " : "") + bagian[1] + ": " +
          nama.map(function (n, i) { return n + " " + qs[i]; }).join(", ") + ", jadi " + q + " set dan sisanya tercetak per potong.");
      }
    });
    if (jumlahSet) ok.push(s.nama + ": " + jumlahSet + " set");
  });
  el.innerHTML =
    (ok.length ? '<div class="kr-setpo-ok">Akan tercetak per set &#8212; ' + ok.map(rjdEscapeHtml_).join(" &#183; ") + '</div>' : '') +
    (awas.length ? '<ul class="kr-setpo-awas">' + awas.map(function (t) { return '<li>' + rjdEscapeHtml_(t) + '</li>'; }).join("") + '</ul>' : '');
  return awas.length;
}

/* ============================================================
 * SURAT JALAN UMUM (15 Des 2026, butuh gs sj-umum.js -- keputusan Femri "A, ikut saran" butir 4)
 * ============================================================
 * Kertas pengantar untuk kiriman yang BUKAN barang jadi ke klien: kain, potongan, aksesoris, sampel ke konveksi lain, sablon, supplier, siapa pun.
 * Penerima dan isinya bebas, PO boleh kosong. Tidak masuk invoice, tidak mengubah stok, potongan, atau sisa kirim -- kalimat itu tertulis di tabnya,
 * supaya orang yang butuh angkanya berubah membuka tempat yang benar.
 *
 * Tab dan panelnya dipasang dari sini (krUmPasang_), bukan dari template Blogger: rilisnya cukup lewat berkas ini. Semua staf melihat & mencetak;
 * tombol yang menulis hanya tampil untuk bagian gudang (kelas rjd-bagian-gudang), gerbangnya tetap di server.
 *
 * Formnya kartu melayang di tengah (<dialog id="kr-um">, bentuk #rjd-ml). Ditutup lewat silang atau Esc = isiannya ditahan dan tombolnya berkata
 * "Lanjutkan"; "Tidak jadi" mengosongkannya. Daftarnya selalu dimuat ulang dari server sesudah menulis.
 * ============================================================ */
let KR_UM = { data: null, galat: "", urut: 0, semua: false, masuk: true, jalan: false, buka: {} }, KR_UM_KIRIM = false;
const KR_UM_TAMPIL = 30;
const KR_UM_BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
function krUmHariIni_() { return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10); }   // WIB, sama dengan server
function krUmTgl_(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? Number(m[3]) + " " + KR_UM_BULAN[Number(m[2]) - 1] + " " + m[1] : (iso || ""); }
function krUmQ_(n) { return Number(n || 0).toLocaleString("id-ID", { maximumFractionDigits: 3 }); }
function krUmPost_(aksi, payload) {
  return fetch(KR_API_URL, { method: "POST", body: JSON.stringify({ idToken: KR_ID_TOKEN, action: aksi, payload: payload || {} }) }).then(function (r) { return r.json(); });
}

function krUmPasang_() {
  const tab = document.querySelector("#kr-isi .kr-tabs"), daftar = document.getElementById("kr-panel-daftar");
  if (!tab || !daftar || document.getElementById("kr-panel-umum")) return;
  const b = document.createElement("button"), p = document.createElement("div");
  b.type = "button"; b.className = "kr-tab"; b.dataset.tab = "umum"; b.textContent = "Surat Jalan Umum";
  b.addEventListener("click", function () { krSwitchTab("umum"); });
  tab.appendChild(b);
  p.id = "kr-panel-umum"; p.className = "hidden";
  p.innerHTML = '<div class="kr-alat"><input id="kr-um-cari" type="text" autocomplete="off"/>' +
      '<select id="kr-um-status" aria-label="Saring surat jalan umum"><option value="">Semua</option><option value="belum">Belum kembali</option><option value="batal">Dibatalkan</option></select>' +
      '<button type="button" class="kr-um-baru rjd-bagian-gudang rjd-bagian-inline" id="kr-um-baru" aria-haspopup="dialog"></button></div>' +
    '<p class="kr-buat-info">Pengantar kain, potongan, aksesoris, atau sampel. Tidak masuk invoice dan tidak mengurangi stok.</p>' +
    '<div class="kr-um-kabar hidden" id="kr-um-kabar" role="status"></div><div id="kr-um-daftar"></div>';
  daftar.parentNode.insertBefore(p, daftar.nextSibling);
  document.getElementById("kr-um-baru").addEventListener("click", krUmForm_);
  document.getElementById("kr-um-cari").addEventListener("input", krUmRender_);
  document.getElementById("kr-um-status").addEventListener("change", krUmRender_);
  document.getElementById("kr-um-daftar").addEventListener("click", function (e) {
    const b = e.target.closest(".kr-um-buka"), t = e.target.closest("[data-um]");
    if (b) {
      const id = b.parentNode.dataset.sju, buka = KR_UM.buka[id] = !KR_UM.buka[id];
      b.setAttribute("aria-expanded", String(buka)); b.parentNode.classList.toggle("buka", buka);
    }
    if (!t) return;
    if (t.dataset.um === "lagi") krUmMuat_();
    else if (t.dataset.um === "semua") { KR_UM.semua = true; krUmRender_(); }
    else if (t.dataset.um === "kembali") krUmKembali_(t.dataset.id);
    else if (t.dataset.um === "urung") krUmUrung_(t.dataset.id);
    else if (t.dataset.um === "batal") krUmBatal_(t.dataset.id);
  });
  krUmLabel_();
}
/** Tab dibuka: data dimuat sekali; Refresh dan sesudah menulis memuat ulang. */
function krUmBuka_() { if (!KR_UM.data && !KR_UM.jalan) krUmMuat_(); if (!window.KR_DAFTAR_PO) krMuatDaftarPO(); }
/** Refresh halaman / masuk lagi: data lama dilepas; kalau tabnya sedang terbuka langsung dimuat lagi. */
function krUmSegarkan_() {
  const p = document.getElementById("kr-panel-umum"); KR_UM.urut++; KR_UM.jalan = false; KR_UM.data = null; KR_UM.galat = ""; krUmKabar_("");
  if (p && !p.classList.contains("hidden")) krUmMuat_();
}
function krUmMuat_() {
  const urut = ++KR_UM.urut; KR_UM.jalan = true; KR_UM.data = null; KR_UM.galat = ""; KR_UM.masuk = true; krUmRender_();
  const gagal = function (t) { if (urut !== KR_UM.urut) return; KR_UM.jalan = false; KR_UM.galat = t; krUmRender_(); };
  krUmPost_("getSJUmum").then(function (d) {
    if (urut !== KR_UM.urut) return;
    if (!d || !d.success) { gagal((d && d.error) || "Daftar surat jalan umum gagal dimuat."); return; }
    KR_UM.jalan = false; KR_UM.data = d;
  }, function () { gagal("Tidak sampai ke server, sambungan terputus."); })
    .then(function () { if (urut === KR_UM.urut && KR_UM.data) krUmRender_(); });   // cacat menggambar tidak menyamar jadi "tidak sampai ke server"
}
/** Cocok dengan saringan tab umum: "belum" = harus kembali dan belum dicatat kembali. */
function krUmCocok_(o, st) { return st === "belum" ? !o.batal && !!o.harusKembali && !o.tanggalKembali : st === "batal" ? !!o.batal : true; }
/** [kelas, tulisan pendek] untuk barisnya; tanggal rencananya ada di rincian. */
function krUmStatus_(o) {
  if (o.batal) return ["batal", "Dibatalkan"];
  if (!o.harusKembali) return null;
  if (o.tanggalKembali) return ["ok", "Kembali " + krUmTgl_(o.tanggalKembali).replace(/ \d{4}$/, "")];
  if (o.rencanaKembali && o.rencanaKembali < krUmHariIni_()) return ["telat", "Telat kembali"];
  return ["belum", "Belum kembali"];
}
/** Satu surat jalan = satu baris yang bisa dibuka; barang, keterangan, dan tombolnya di dalam. */
function krUmKartuHtml_(o) {
  const s = krUmStatus_(o), id = kxE(o.idSuratJalan), buka = !!KR_UM.buka[o.idSuratJalan], satu = o.items[0] || {};
  const tombol = function (um, t, bahaya) {
    return '<button type="button" class="kx-btn' + (bahaya ? ' bahaya' : '') + ' rjd-bagian-gudang rjd-bagian-inline" data-um="' + um + '" data-id="' + id + '">' + t + '</button>';
  };
  const f = function (l, v) { return v ? '<div><dt>' + l + '</dt><dd>' + kxE(v) + '</dd></div>' : ''; };
  return '<article class="kr-um-item' + (o.batal ? ' batal' : '') + (buka ? ' buka' : '') + '" data-sju="' + id + '">' +
    '<button type="button" class="kr-um-buka" aria-expanded="' + buka + '"><span class="kx-um-a"><b>' + kxE(o.penerima) + '</b><i>' + kxE(satu.nama) + ' ' + krUmQ_(satu.jumlah) + ' ' + kxE(satu.satuan) + (o.items.length > 1 ? ', dan ' + (o.items.length - 1) + ' barang lain' : '') + '</i></span>' +
      '<span class="kx-um-b"><b>' + kxE(krUmTgl_(o.tanggal).replace(/ \d{4}$/, "")) + '</b>' + (s ? '<i class="' + s[0] + '">' + kxE(s[1]) + '</i>' : '') + '</span>' + KX_IKON.bawah + '</button>' +
    '<div class="kx-um-rinci"><ul class="kr-um-isi">' + o.items.map(function (x) {
      return '<li><span>' + kxE(x.nama) + (x.keterangan ? ' <i>' + kxE(x.keterangan) + '</i>' : '') + '</span><b>' + krUmQ_(x.jumlah) + ' ' + kxE(x.satuan) + '</b></li>';
    }).join("") + '</ul><dl class="kx-fakta">' + f("Nomor", o.idSuratJalan) + f("Tanggal kirim", krUmTgl_(o.tanggal)) + f("Keperluan", o.keperluan === "Lainnya" ? o.keterangan : o.keperluan) + f("Untuk PO", o.idPurchaseOrder) +
      f("Rencana kembali", o.harusKembali ? krUmTgl_(o.rencanaKembali) : "") + f("Kembali", krUmTgl_(o.tanggalKembali)) + f("Kurir", o.kurir) + f("Dibuat", o.oleh) + f("Catatan", o.catatan) + f("Catatan kembali", o.catatanKembali) +
      (o.batal ? f("Dibatalkan", [o.dibatalkanOleh, o.alasanBatal].filter(Boolean).join(": ")) : "") + '</dl>' +
    '<div class="kx-um-aksi"><a class="kx-btn" target="_blank" href="/p/cetak.html?jenis=sjumum&amp;id=' + encodeURIComponent(o.idSuratJalan) + '">Cetak</a>' +
      (o.batal ? '' : (o.harusKembali && !o.tanggalKembali ? tombol("kembali", "Catat kembali") : '') + (o.tanggalKembali ? tombol("urung", "Urungkan kembali") : tombol("batal", "Batalkan", true))) +
    '</div></div></article>';
}
function krUmRender_() {
  const el = document.getElementById("kr-um-daftar"); if (!el) return;
  if (KX.label["kr-um-status"]) KX.label["kr-um-status"]();
  el.classList.remove("kx-kartu");
  if (KR_UM.galat) { el.innerHTML = '<div class="kr-buat-galat">' + rjdEscapeHtml_(KR_UM.galat) + '</div><button type="button" class="kx-btn" data-um="lagi">Coba lagi</button>'; return; }
  if (!KR_UM.data) { el.innerHTML = '<p class="kr-buat-info">Memuat surat jalan umum...</p>'; return; }
  const q = document.getElementById("kr-um-cari").value.trim().toLowerCase(), st = document.getElementById("kr-um-status").value, semua = KR_UM.data.daftar || [];
  const cocok = semua.filter(function (o) {
    return krUmCocok_(o, st) && (!q || [o.idSuratJalan, o.penerima, o.keperluan, o.keterangan, o.idPurchaseOrder, o.catatan].concat(o.items.map(function (x) { return x.nama + " " + x.keterangan; })).join(" ").toLowerCase().indexOf(q) !== -1);
  });
  if (!cocok.length) {
    el.innerHTML = '<div class="kx-kosong"><b>' + (semua.length ? "Tidak ada yang cocok" : "Belum ada surat jalan umum") + '</b><span>' +
      (semua.length ? "Coba kata lain atau ganti saringannya." : "Pakai ini untuk mengantar kain ke konveksi lain, potongan ke sablon, atau sampel ke klien. Yang harus kembali bisa dipantau di sini.") + '</span></div>';
    return;
  }
  const tampil = KR_UM.semua ? cocok : cocok.slice(0, KR_UM_TAMPIL);
  el.classList.add("kx-kartu");
  el.innerHTML = tampil.map(krUmKartuHtml_).join("") + (cocok.length > tampil.length ? '<button type="button" class="kx-lagi" data-um="semua">Tampilkan semua (' + cocok.length + ')</button>' : '');
  if (KR_UM.masuk && typeof rjdMasuk_ === "function") rjdMasuk_(el, { blok: ".kr-um-item" });
  KR_UM.masuk = false;
}
function krUmKabar_(html) { const k = document.getElementById("kr-um-kabar"); if (k) { k.innerHTML = html || ""; k.classList.toggle("hidden", !html); } }

/** Aksi pada satu surat jalan lewat kartu tanya. Server mengenali kiriman ulang, jadi jawaban yang hilang cukup dicoba lagi. */
function krUmAksi_(id, kartu, aksi, isi, kabar) {
  const o = ((KR_UM.data && KR_UM.data.daftar) || []).filter(function (x) { return x.idSuratJalan === id; })[0]; if (!o) return;
  rjdKartu_(Object.assign({ siapa: '<b>' + rjdEscapeHtml_(id) + '</b> &#183; ' + rjdEscapeHtml_(o.penerima), diLuar: function (t) { alert(id + ": " + t); },
    kirim: function (n) {
      return krUmPost_(aksi, Object.assign({ idSuratJalan: id }, isi(n))).then(function (h) {
        if (!h || !h.success) return (h && h.error) || "Belum tersimpan. Coba lagi.";
        krUmKabar_('<b>' + rjdEscapeHtml_(id) + '</b> ' + kabar); krUmMuat_(); return true;
      }, function () { return "Jawaban server tidak sampai, belum pasti tersimpan. Tekan lagi: yang sudah tercatat tidak dicatat dua kali."; });
    } }, kartu));
}
function krUmKembali_(id) {
  krUmAksi_(id, { id: "kr-um-kembali", judul: "Barang sudah kembali", tombol: "Simpan", utama: true, fokus: false,
    isian: [{ nama: "tanggal", label: "Tanggal kembali", jenis: "tanggal", awal: krUmHariIni_() }, { nama: "catatan", label: "Catatan (boleh kosong)", wajib: false, maks: 200, petunjuk: "mis. kurang 2 pcs" }] },
    "kembaliSJUmum", function (n) { return { tanggal: n.tanggal, catatan: n.catatan }; }, "dicatat sudah kembali.");
}
function krUmUrung_(id) {
  krUmAksi_(id, { id: "kr-um-urung", judul: "Urungkan catatan kembali", ket: "Surat jalan ini akan tercatat belum kembali lagi.", tombol: "Urungkan" },
    "kembaliSJUmum", function () { return { urungkan: true }; }, "tercatat belum kembali lagi.");
}
function krUmBatal_(id) {
  krUmAksi_(id, { id: "kr-um-batal", judul: "Batalkan surat jalan", ket: "Nomornya tidak dipakai ulang.", tombol: "Batalkan surat jalan", bahaya: true,
    isian: [{ nama: "alasan", label: "Alasan", min: 5, maks: 200, petunjuk: "mis. salah penerima" }] },
    "batalkanSJUmum", function (n) { return { alasan: n.alasan }; }, "dibatalkan.");
}

// ---------- form ----------
function krUmEl_(id) { return document.getElementById("kr-um-" + id); }
function krUmBarisHtml_() {
  const sat = (KR_UM.data && KR_UM.data.satuan) || ["pcs"];
  return '<div class="kr-um-baris"><input class="kr-um-nama" type="text" autocomplete="off" maxlength="120" placeholder="Nama barang" aria-label="Nama barang"/>' +
    '<input class="kr-um-jml" type="text" inputmode="decimal" autocomplete="off" maxlength="10" placeholder="Jumlah" aria-label="Jumlah"/>' +
    '<select class="kr-um-sat" aria-label="Satuan">' + sat.map(function (s) { return '<option>' + rjdEscapeHtml_(s) + '</option>'; }).join("") + '</select>' +
    '<input class="kr-um-kt" type="text" autocomplete="off" maxlength="200" placeholder="Keterangan (boleh kosong)" aria-label="Keterangan barang"/>' +
    '<button type="button" class="kr-um-hapus" aria-label="Hapus baris ini">&#215;</button></div>';
}
function krUmDialogHtml_() {
  const kotak = function (id, label, isi, kelas) { return '<div class="kr-um-f' + (kelas ? ' ' + kelas : '') + '"><label for="kr-um-' + id + '">' + label + '</label>' + isi + '</div>'; };
  const teks = function (id, maks, ph) { return '<input id="kr-um-' + id + '" type="text" autocomplete="off" maxlength="' + maks + '"' + (ph ? ' placeholder="' + ph + '"' : '') + '/>'; };
  const tgl = function (id) { return '<input id="kr-um-' + id + '" type="date"/>'; };
  return '<form class="rjd-ml-isi" novalidate><div class="rjd-ml-judul" id="kr-um-judul" tabindex="-1" autofocus>Surat jalan umum</div><div class="kr-um-grid">' +
      kotak("penerima", "Penerima", teks("penerima", 120, "Nama konveksi, toko, atau orang") + '<div class="kr-um-saran" id="kr-um-saran-penerima" hidden></div>', "penuh") +
      kotak("keperluan", "Keperluan", '<select id="kr-um-keperluan"></select>') + kotak("tanggal", "Tanggal kirim", tgl("tanggal")) +
      kotak("keterangan", "Keterangan keperluan", teks("keterangan", 200, "mis. tukar warna kain"), "penuh") +
      '<div class="kr-um-f penuh"><span class="kr-um-label">Barang yang dikirim</span><div id="kr-um-barang"></div><button type="button" class="kx-btn" id="kr-um-tambah">Tambah barang</button></div>' +
      '<div class="penuh kx-kembali"><label class="kr-um-centang"><input id="kr-um-harus" type="checkbox"/><span>Barang ini harus kembali ke RJD</span></label>' + kotak("rencana", "Rencana kembali (boleh kosong)", tgl("rencana")) + '</div>' +
      // Semua yang boleh kosong di satu lipatan. krUmPeriksa_ tidak pernah menunjuk kotak di dalamnya, jadi pesan galatnya selalu di tempat yang terlihat.
      '<details class="penuh" id="kr-um-lain"><summary><span><b>Tambahan</b><i>Alamat, kontak, PO, kurir, catatan. Boleh kosong.</i></span>' + KX_IKON.bawah + '</summary><div class="kr-um-grid">' +
        kotak("alamat", "Alamat", teks("alamat", 250), "penuh") + kotak("kontak", "Kontak", teks("kontak", 60)) + kotak("kurir", "Kurir", teks("kurir", 60)) +
        kotak("po", "Untuk PO", teks("po", 80, "Cari PO atau klien") + '<div class="kr-um-saran" id="kr-um-saran-po" hidden></div>', "penuh") + kotak("catatan", "Catatan", teks("catatan", 300), "penuh") + '</div></details>' +
    '</div><div class="rjd-ml-aksi"><button type="submit" class="rjd-ml-btn rjd-ml-btn-utama" id="kr-um-simpan">Simpan surat jalan</button>' +
      '<button type="button" class="rjd-ml-btn" id="kr-um-buang">Tidak jadi</button></div></form>' +
    '<div id="kr-um-pesan" role="alert" hidden></div><button type="button" class="rjd-ml-x" id="kr-um-x" aria-label="Tutup, isian tetap disimpan">&#215;</button>';
}
function krUmDialog_() {
  let el = document.getElementById("kr-um"); if (el) return el;
  el = document.createElement("dialog"); el.id = "kr-um"; el.setAttribute("aria-labelledby", "kr-um-judul"); el.innerHTML = krUmDialogHtml_();
  document.body.appendChild(el);
  const f = el.firstChild;
  f.addEventListener("submit", function (e) { e.preventDefault(); krUmSimpan_(); });
  f.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault(); });   // Enter di kotak barang bukan "simpan"
  f.addEventListener("input", function (e) { krUmPesan_(""); e.target.classList.remove("kr-um-salah"); });
  f.addEventListener("change", krUmSuai_);
  krUmEl_("tambah").addEventListener("click", function () { krUmEl_("barang").insertAdjacentHTML("beforeend", krUmBarisHtml_()); krUmEl_("barang").lastElementChild.firstChild.focus(); });
  krUmEl_("barang").addEventListener("click", function (e) {
    const t = e.target.closest ? e.target.closest(".kr-um-hapus") : null; if (!t) return;
    t.parentNode.remove(); if (!krUmEl_("barang").children.length) krUmEl_("barang").innerHTML = krUmBarisHtml_();
    krUmPesan_("");
  });
  krUmEl_("buang").addEventListener("click", function () { if (!KR_UM_KIRIM) krUmKosongkan_(); el.close(); });
  krUmEl_("x").addEventListener("click", function () { el.close(); });
  el.addEventListener("close", krUmLabel_);
  krUmSaranPasang_("penerima", function (q) {
    return ((KR_UM.data && KR_UM.data.penerima) || []).filter(function (x) { return !q || x.nama.toLowerCase().indexOf(q) !== -1; })
      .map(function (x) { return { nilai: x.nama, sub: [x.alamat, x.kontak].filter(Boolean).join(" · "), isi: { alamat: x.alamat, kontak: x.kontak } }; });
  });
  krUmSaranPasang_("po", function (q) {
    return !q ? [] : (window.KR_DAFTAR_PO || []).filter(function (p) { return String(p.status || "").toLowerCase() !== "selesai" && [p.idPurchaseOrder, p.noSO, p.namaKlien, (p.artikel || []).join(" ")].join(" ").toLowerCase().indexOf(q) !== -1; })
      .map(function (p) { return { nilai: p.idPurchaseOrder, sub: p.namaKlien || "" }; });
  });
  const v = window.visualViewport, ukur = function () { el.style.setProperty("--tinggi", Math.round(v.height) + "px"); };   // bagian layar yang tidak tertutup papan ketik
  if (v) { ukur(); v.addEventListener("resize", ukur); }
  krUmKosongkan_();
  return el;
}
/** Pilihan melayang di bawah satu kotak teks: saran, bukan syarat -- isinya tetap boleh diketik bebas. */
function krUmSaranPasang_(id, cari) {
  const inp = krUmEl_(id), kotak = krUmEl_("saran-" + id); let ada = [];
  const gambar = function () {
    const q = inp.value.trim().toLowerCase(); ada = cari(q).slice(0, 12);
    if (ada.length === 1 && ada[0].nilai.toLowerCase() === q) ada = [];
    kotak.innerHTML = ada.map(function (o, i) { return '<button type="button" tabindex="-1" data-i="' + i + '"><b>' + rjdEscapeHtml_(o.nilai) + '</b>' + (o.sub ? '<span>' + rjdEscapeHtml_(o.sub) + '</span>' : '') + '</button>'; }).join("");
    kotak.hidden = !ada.length; kotak.scrollTop = 0;
  };
  inp.addEventListener("focus", gambar); inp.addEventListener("input", gambar);
  inp.addEventListener("blur", function () { kotak.hidden = true; });
  inp.addEventListener("keydown", function (e) { if (e.key === "Escape" && !kotak.hidden) { e.preventDefault(); e.stopPropagation(); kotak.hidden = true; } });
  kotak.addEventListener("mousedown", function (e) { e.preventDefault(); });   // kotaknya tidak kehilangan fokus sebelum pilihannya terambil
  kotak.addEventListener("click", function (e) {
    const t = e.target.closest ? e.target.closest("[data-i]") : null, o = t && ada[Number(t.dataset.i)]; if (!o) return;
    inp.value = o.nilai; inp.classList.remove("kr-um-salah"); kotak.hidden = true; krUmPesan_("");
    Object.keys(o.isi || {}).forEach(function (k) { if (o.isi[k] && !krUmEl_(k).value.trim()) { krUmEl_(k).value = o.isi[k]; krUmEl_("lain").open = true; } });   // yang sudah diketik orang tidak ditimpa; yang terisi ikut tercetak, jadi lipatannya dibuka
  });
}
function krUmPesan_(teks, galat) { const p = krUmEl_("pesan"); if (!p) return; p.textContent = teks || ""; p.hidden = !teks; p.classList.toggle("rjd-ml-galat", !!galat); }
/** Kotak yang bergantung pilihan lain: keterangan hanya untuk "Lainnya", rencana kembali hanya kalau harus kembali. */
function krUmSuai_() {
  krUmEl_("keterangan").parentNode.hidden = krUmEl_("keperluan").value !== "Lainnya"; krUmEl_("rencana").parentNode.hidden = !krUmEl_("harus").checked;
}
function krUmKosongkan_() {
  ["penerima", "alamat", "kontak", "keterangan", "po", "kurir", "catatan", "rencana"].forEach(function (k) { krUmEl_(k).value = ""; });
  krUmEl_("tanggal").value = krUmHariIni_(); krUmEl_("harus").checked = false; krUmEl_("lain").open = false;
  krUmEl_("keperluan").innerHTML = '<option value="">Pilih keperluan</option>' + ((KR_UM.data && KR_UM.data.keperluan) || []).map(function (k) { return '<option>' + rjdEscapeHtml_(k) + '</option>'; }).join("");
  krUmEl_("barang").innerHTML = krUmBarisHtml_(); krUmPesan_(""); krUmSuai_();
  document.querySelectorAll("#kr-um .kr-um-salah").forEach(function (x) { x.classList.remove("kr-um-salah"); });
}
function krUmIsian_() {
  const v = function (k) { return krUmEl_(k).value.trim(); }, harus = krUmEl_("harus").checked, kep = v("keperluan");
  return { tanggal: v("tanggal"), penerima: v("penerima"), alamat: v("alamat"), kontak: v("kontak"), keperluan: kep, keterangan: kep === "Lainnya" ? v("keterangan") : "", idPurchaseOrder: v("po"),
    harusKembali: harus, rencanaKembali: harus ? v("rencana") : "", kurir: v("kurir"), catatan: v("catatan"),
    items: Array.from(document.querySelectorAll("#kr-um-barang .kr-um-baris")).map(function (b) {
      const n = function (k) { return b.querySelector(k).value.trim(); };
      return { nama: n(".kr-um-nama"), jumlah: n(".kr-um-jml"), satuan: n(".kr-um-sat"), keterangan: n(".kr-um-kt") };
    }) };
}
function krUmTerisi_() {
  if (!document.getElementById("kr-um")) return false;
  const d = krUmIsian_();
  return !!(d.penerima || d.alamat || d.kontak || d.keperluan || d.idPurchaseOrder || d.kurir || d.catatan || d.items.some(function (x) { return x.nama || x.jumlah || x.keterangan; }));
}
/** Isian yang ditahan membuat tombolnya berkata "Lanjutkan". */
function krUmLabel_() { const b = document.getElementById("kr-um-baru"); if (b) b.innerHTML = KX_IKON.tambah + "<span>" + (krUmTerisi_() ? "Lanjutkan" : "Buat surat jalan") + "</span>"; }
function krUmForm_() {
  // pilihan keperluan & satuan datang bersama daftarnya; form yang sudah pernah dibuka tidak membutuhkannya lagi
  if (!KR_UM.data && !document.getElementById("kr-um")) { if (!KR_UM.jalan) krUmMuat_(); krUmKabar_("Daftarnya masih dimuat. Tunggu sebentar, lalu tekan lagi."); return; }
  krUmKabar_("");
  const el = krUmDialog_(); if (KR_UM.data && !krUmTerisi_() && !KR_UM_KIRIM) krUmKosongkan_();
  if (!el.open) el.showModal();
  el.firstChild.scrollTop = 0;
}
/** "" = sah; selain itu sebabnya. Kotak yang salah ditandai. Server memeriksa ulang semuanya. */
function krUmPeriksa_(d) {
  let sebab = "", pertama = null;
  const salah = function (x, t) { x.classList.add("kr-um-salah"); if (!sebab) { sebab = t; pertama = x; } };
  if (d.penerima.length < 2) salah(krUmEl_("penerima"), "Penerima wajib diisi.");
  if (!d.tanggal) salah(krUmEl_("tanggal"), "Tanggal kirim belum lengkap.");
  if (!d.keperluan) salah(krUmEl_("keperluan"), "Pilih keperluannya.");
  if (d.keperluan === "Lainnya" && d.keterangan.length < 4) salah(krUmEl_("keterangan"), "Tulis keterangan keperluannya.");
  const baris = document.querySelectorAll("#kr-um-barang .kr-um-baris"); let isi = 0;
  d.items.forEach(function (x, i) {
    if (!x.nama && !x.jumlah && !x.keterangan) return;
    isi++;
    if (!x.nama) salah(baris[i].querySelector(".kr-um-nama"), "Nama barang baris " + (i + 1) + " belum diisi.");
    const q = baris[i].querySelector(".kr-um-jml");
    if (!x.jumlah) salah(q, "Jumlah " + (x.nama || "baris " + (i + 1)) + " belum diisi.");
    else if (/^\d{1,3}[.,]000$|^[1-9]\d{0,2}[.,]\d{3}$/.test(x.jumlah)) salah(q, "Jumlah " + x.jumlah + " bisa berarti dua hal. Untuk ribuan tulis " + x.jumlah.replace(/[.,]/, "") + " tanpa titik.");
    else if (!/^\d+([.,]\d+)?$/.test(x.jumlah) || !(Number(x.jumlah.replace(",", ".")) > 0)) salah(q, "Jumlah " + x.jumlah + " tidak terbaca. Contoh: 12 atau 12,5.");
  });
  if (!isi) salah(baris[0].querySelector(".kr-um-nama"), "Belum ada barang yang diisi.");
  if (d.rencanaKembali && d.rencanaKembali < d.tanggal) salah(krUmEl_("rencana"), "Rencana kembali lebih awal dari tanggal kirim.");
  if (pertama) { pertama.focus({ preventScroll: true }); pertama.scrollIntoView({ block: "center" }); }
  return sebab;
}
function krUmSimpan_() {
  if (KR_UM_KIRIM) return;
  const el = document.getElementById("kr-um"), btn = krUmEl_("simpan"), d = krUmIsian_(), sebab = krUmPeriksa_(d);
  if (sebab) { krUmPesan_(sebab, true); return; }
  const dikirim = JSON.stringify(d);
  d.idPermintaan = rjdKunciIsian_("sjumum", d);   // isian sama = kunci sama: kirim ulang tidak membuat surat jalan kedua
  KR_UM_KIRIM = true; btn.disabled = true; btn.textContent = "Menyimpan..."; krUmPesan_("");
  const selesai = function () { KR_UM_KIRIM = false; btn.disabled = false; btn.textContent = "Simpan surat jalan"; };
  const gagal = function (t) { selesai(); krUmPesan_(t, true); if (!el.open) alert("Surat jalan untuk " + d.penerima + ": " + t); };
  krUmPost_("simpanSJUmum", d).then(function (h) {
    rjdKunciLepas_("sjumum");
    if (!h || !h.success) { gagal((h && h.error) || "Belum tersimpan. Coba lagi."); return; }
    selesai();
    if (JSON.stringify(krUmIsian_()) === dikirim) { krUmKosongkan_(); if (el.open) el.close(); }   // isian yang diubah selagi menyimpan milik surat jalan berikutnya
    krUmLabel_();
    krUmKabar_('<b>' + rjdEscapeHtml_(h.idSuratJalan) + '</b> ' + (h.sudahTercatat ? 'sudah tersimpan sebelumnya, tidak dibuat dua kali.' : 'tersimpan.') +
      ' <a class="kx-btn" target="_blank" href="/p/cetak.html?jenis=sjumum&amp;id=' + encodeURIComponent(h.idSuratJalan) + '">Cetak</a>');
    krUmMuat_();
  }, function () { gagal("Jawaban server tidak sampai, belum pasti tersimpan. Tekan Simpan lagi tanpa mengubah isian: tidak akan jadi dua surat jalan."); });
}

function krSetupTombolGoogle(){
  if(typeof google === "undefined" || !google.accounts) return;
  google.accounts.id.initialize({
    client_id: KR_OAUTH_CLIENT_ID,
    callback: krHandleGoogleLogin
  });
  const wadah = document.getElementById("kr-google-btn");
  if(wadah) google.accounts.id.renderButton(wadah, { theme: "outline", size: "large", width: 260 });
}

window.onload = function(){
  krSetupTombolGoogle();
  const token = krBacaSesi_();
  if(token){
    KR_ID_TOKEN = token;
    krMulai();
  } else {
    krShow("kr-login-box");
  }
};
