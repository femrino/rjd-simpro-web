/**
 * ============================================================
 * SIMPRO -- simpro-orderlist
 * ============================================================
 * Halaman DAFTAR ORDER (order-list.html).
 *
 * Sebelumnya ini tab di dalam Dashboard, berbagi ruang dengan delapan tab lain
 * -- tabelnya sempit dan modal editnya terasa berdesakan. Dipindah ke halaman
 * sendiri supaya punya lebar penuh untuk kolom, filter, dan form edit.
 *
 * SESI LOGIN DIPAKAI BERSAMA dengan Dashboard (localStorage "db_session"):
 * login sekali di salah satunya, halaman lain langsung masuk. Kalau dibuat
 * kunci sendiri, staff harus login dua kali tanpa alasan yang jelas.
 *
 * DIMUAT DI : order-list.html
 * URUTAN    : simpro-global.js WAJIB lebih dulu.
 *
 * JANGAN diunggah ke Apps Script. Ini kode BROWSER, bukan server.
 */

const OL_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const OL_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";

let OL_ID_TOKEN = null;

function olShow(id){
  ["ol-login-box", "ol-loading", "ol-error", "ol-isi"].forEach(function(x){
    const el = document.getElementById(x);
    if(el) el.classList.add("hidden");
  });
  const t = document.getElementById(id);
  if(t) t.classList.remove("hidden");
}

/** Sesi dibaca dari kunci yang SAMA dengan Dashboard -- lihat catatan di atas. */
function olBacaSesi_(){
  try{
    const raw = localStorage.getItem("db_session");
    if(!raw) return null;
    const data = JSON.parse(raw);
    if(!data.exp || data.exp * 1000 <= Date.now()) return null;
    return data.token;
  }catch(e){ return null; }
}

function olSimpanSesi_(token){
  try{
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    localStorage.setItem("db_session", JSON.stringify({ token: token, exp: payload.exp }));
  }catch(e){}
}

function olHandleGoogleLogin(response){
  OL_ID_TOKEN = response.credential;
  olSimpanSesi_(response.credential);
  olMulai();
}

function olLogout(){
  OL_ID_TOKEN = null;
  try{ localStorage.removeItem("db_session"); }catch(e){}
  if(typeof google !== "undefined" && google.accounts) google.accounts.id.disableAutoSelect();
  ["ol-nav-logout", "ol-nav-refresh"].forEach(function(id){
    const el = document.getElementById(id);
    if(el) el.classList.add("hidden");
  });
  olShow("ol-login-box");
}

/** Muat daftar setelah token tersedia. */
function olMulai() {
  // ---------- SATPAM HALAMAN (Lapis 2, 6 Agustus 2026) ----------
  // Isi lama fungsi ini dipindah UTUH ke olMulaiIsi_ di bawah; yang berubah cuma
  // ada gerbang di depannya. Login Google berhasil untuk email siapa pun --
  // itu bukti kepemilikan email, bukan bukti hak masuk. Tanpa gerbang ini,
  // klien yang tahu URL halaman ini melihat seluruh kerangkanya.
  //
  // Dibungkus `typeof`: kalau simpro-global.js gagal dimuat (jsDelivr mati),
  // halaman WAJIB tetap jalan. Kehilangan satpam jauh lebih ringan daripada
  // seluruh halaman staff mati serentak -- dan backend (pastikanBoleh_ di
  // akses-role.gs) tetap menolak datanya, jadi tidak ada yang bocor.
  if (typeof rjdJagaHalaman === "function") {
    rjdJagaHalaman(OL_ID_TOKEN, OL_API_URL, olMulaiIsi_);
  } else {
    olMulaiIsi_();
  }
}

function olMulaiIsi_() {
  olShow("ol-loading");
  ["ol-nav-logout", "ol-nav-refresh"].forEach(function(id){
    const el = document.getElementById(id);
    if(el) el.classList.remove("hidden");
  });
  // Paksa muat ulang -- halaman ini memang khusus daftar order.
  window.OL_DAFTAR_PO = null;
  dbMuatDaftarPO();
}

/** Muat ulang daftar dari server, dengan ikon berputar selama menunggu. */
function olRefresh(){
  const ikon = document.getElementById("ol-refresh-icon");
  if(ikon) ikon.classList.add("spinning");
  window.OL_DAFTAR_PO = null;
  olShow("ol-loading");
  dbMuatDaftarPO();
  // Ikon dihentikan setelah jeda pendek -- dbMuatDaftarPO tidak mengembalikan
  // promise, dan menambah callback ke sana berarti menyunting fungsi yang
  // dipakai bersama hanya demi animasi.
  setTimeout(function(){ if(ikon) ikon.classList.remove("spinning"); }, 1200);
}

function olSetupTombolGoogle(){
  if(typeof google === "undefined" || !google.accounts) return;
  google.accounts.id.initialize({
    client_id: OL_OAUTH_CLIENT_ID,
    callback: olHandleGoogleLogin
  });
  const wadah = document.getElementById("ol-google-btn");
  if(wadah) google.accounts.id.renderButton(wadah, { theme: "outline", size: "large", width: 260 });
}

// v383: modal Edit Order kini komponen BERSAMA di simpro-global.js (dipakai juga tab Orderan Berjalan di
// halaman produksi). Halaman ini cuma memasang sambungannya: API & token miliknya, dan apa yang dimuat
// ulang sesudah Simpan. idToken dibaca lewat FUNGSI karena OL_ID_TOKEN `let` yang terisi belakangan.
if (typeof rjdEditPOPasang === "function") rjdEditPOPasang({
  apiUrl: OL_API_URL, idToken: function () { return OL_ID_TOKEN; },
  sesudahSimpan: function () { window.OL_DAFTAR_PO = null; dbMuatDaftarPO(); }
});

window.onload = function(){
  olSetupTombolGoogle();
  const token = olBacaSesi_();
  if(token){
    OL_ID_TOKEN = token;
    olMulai();
  } else {
    olShow("ol-login-box");
  }
};

/* v228 -- SNAPSHOT LOKAL (Tipe B)
   Data terakhir yang berhasil dimuat digambar lebih dulu supaya halaman
   terpakai dalam < 1 detik, lalu diganti diam-diam oleh jawaban server.
   BENDERA di bawah adalah inti keamanannya: snapshot HANYA boleh tampil
   sebelum halaman ini pernah sekali pun menerima data segar. Sesudah itu --
   tombol Refresh, atau muat ulang sesudah menyimpan sesuatu -- menampilkan
   snapshot berarti memperlihatkan keadaan SEBELUM perubahan yang baru saja
   dibuat orang. Itu bukan lambat, itu salah. */
var OL_SUDAH_SEGAR = false;

// v492: baris masuk beranimasi HANYA pada render pertama tiap pemuatan data (bukan tiap ketukan di kotak cari / ganti filter).
/* v494 -- ANIMASI MASUK seluruh isi halaman (perintah Femri 8 Des 2026; mekanisme di simpro-global.css blok v493). Dipanggil pemuat data
 * pada saat yang SAMA dengan penanda baris masuk v492 -- render pertama tiap pemuatan, bukan tiap ketukan di kotak cari. Baris tabel TIDAK
 * ada di peta: ia sudah beranimasi lewat kelas rjd-baris-masuk. Pemuatan PERTAMA ikut memasukkan bilah alat; Refresh hanya isinya. */
var OL_MASUK_PERTAMA = true;
function olMasuk_() {
  if (typeof rjdMasuk_ !== "function") return;
  var a = document.getElementById("ol-isi"); if (!a) return;
  rjdMasuk_(a, { blok: (OL_MASUK_PERTAMA ? ".ox-bar, " : "") + ".db-po-tabelwrap, .ox-kosong" }); OL_MASUK_PERTAMA = false;
}
var OL_BARIS_MASUK = false;
function dbMuatDaftarPO(){
  var masuk = true, tiba = false;
  if(window.OL_DAFTAR_PO && OL_SUDAH_SEGAR) { OL_BARIS_MASUK = masuk; dbRenderDaftarPO(); if (masuk) olMasuk_(); masuk = false; return; }
  if(!OL_SUDAH_SEGAR && typeof rjdSnapshotBaca_ === "function"){
    const snap = rjdSnapshotBaca_("orderlist_po", 3 * 24 * 60);
    if(snap && Array.isArray(snap.data)){
      window.OL_DAFTAR_PO = snap.data;
      olShow("ol-isi");
      OL_BARIS_MASUK = masuk; dbRenderDaftarPO(); if (masuk) olMasuk_(); masuk = false;
      if(typeof rjdSnapshotBar_ === "function") rjdSnapshotBar_("db-po-isi", snap.waktu);
    }
  }
  fetch(OL_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: OL_ID_TOKEN, action: "getDaftarPO" })
  })
  .then(function(r){ return r.json(); })
  .then(function(d){
    tiba = true;
    if(!d || !d.success){
      olShow("ol-isi");
      document.getElementById("db-po-isi").innerHTML =
        '<p style="font-size:12.5px;color:var(--thread)">' + rjdEscapeHtml_((d && d.error) || "Gagal memuat daftar PO.") + '</p>';
      return;
    }
    window.OL_DAFTAR_PO = d.daftar || [];
    OL_SUDAH_SEGAR = true;
    if(typeof rjdSnapshotSimpan_ === "function") rjdSnapshotSimpan_("orderlist_po", window.OL_DAFTAR_PO);
    // WAJIB: olShow("ol-loading") menyembunyikan #ol-isi, dan #db-po-isi ada
    // DI DALAMNYA. Tanpa baris ini datanya termuat ke elemen tersembunyi --
    // halaman terlihat menggantung di "Memuat..." padahal sudah selesai.
    olShow("ol-isi");
    OL_BARIS_MASUK = masuk; dbRenderDaftarPO(); if (masuk) olMasuk_(); masuk = false;
    if(typeof rjdSnapshotBarHapus_ === "function") rjdSnapshotBarHapus_("db-po-isi");
  })
  .catch(function(e){
    olShow("ol-isi");
    if (tiba && window.console) console.error(e);
    document.getElementById("db-po-isi").innerHTML =
      '<p style="font-size:12.5px;color:var(--thread)">' + (tiba ? "Daftar order gagal ditampilkan. Muat ulang halaman; kalau tetap begini, kabari admin." : "Gagal menghubungi server.") + '</p>';
  });
}

/* ============================================================
 * v536 -- DAFTAR ORDER versi 2 (Femri 15 Des 2026: "Pakai versi 2, tab berjalan, bangun ke halaman aslinya")
 * ============================================================
 * Acuannya daftar Buku Kas (v520): dua baris per order di layar sempit, ketuk baris = rincian + tindakan; tab status
 * (dibuka di Berjalan), satu tombol Saring. Order berjalan diurutkan dan dikelompokkan menurut deadline.
 * Yang DIPERTAHANKAN dari tabel lama, beserta alasannya:
 * - Edit hanya untuk area "edit-order" (kelas ox-edit; 26 Des 2026: finance tidak lagi mengubah PO).
 * - Proforma dan semua tombol (Edit, cetak, terbitkan) hanya untuk area "keuangan" (kelas ox-uang): halaman ini bagi
 *   staf produksi tempat MELIHAT; SPK tetap ada di Detail Order dan tab SPK & Rekap (v174).
 * - Tiga keadaan proforma: rincian belum ada = tanpa tombol; belum terbit = Terbitkan; sudah terbit = cetak + Revisi.
 * - Tidak ada penanda "nilai berubah" di sini: nilai order dihitung di satu tempat (bacaItemProformaDariRincianSO_).
 * - #db-po-cari, #db-po-status, #db-po-sumber dan kelas .db-po-nomor / .db-po-nama tetap: kotak Cari global memakainya
 *   (rjdCariBukaOrderan_). Dua <select> lama disembunyikan; #db-po-sumber masih jadi penyimpan pilihan Asal.
 * NISAN: olIsiStatusPO_ (pengisi pilihan status) dihapus, penggantinya tab status; .db-po-jumlah ("N dari N PO") diganti
 * hitungan di tiap tab. Awalan ox = bagian baru halaman ini.
 * ============================================================ */
var oxE = function (t) { return rjdEscapeHtml_(t == null ? "" : String(t)); };
var oxN = function (n) { return Number(n || 0).toLocaleString("id-ID"); };
var oxGaris = function (d, kelas) { return '<svg' + (kelas ? ' class="' + kelas + '"' : '') + ' viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
var OX_IKON = { cari: oxGaris('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.8-3.8"/>'), saring: oxGaris('<path d="M4 7h16M7 12h10M10 17h4"/>'), bawah: oxGaris('<path d="M6 9l6 6 6-6"/>', "ox-panah"),
  silang: oxGaris('<path d="M6 6l12 12M18 6L6 18"/>'), gembok: oxGaris('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', "ox-gembok") };
var OX_BLN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
var OX_BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
var OX_TAB = [["jalan", "Berjalan"], ["selesai", "Selesai"], ["batal", "Dibatalkan"], ["", "Semua"]];
var OX = { tab: "jalan", urut: "deadline", buka: {}, cari: "", tampil: [] };

/* ---------- membaca satu order ---------- */
function oxKelompok(p) { var s = String(p.status || "").trim().toLowerCase(); return s === "selesai" ? "selesai" : (s === "cancel" || s === "batal" ? "batal" : "jalan"); }
function oxPisah(id) { id = String(id || ""); var g = id.indexOf("/"); return g === -1 ? { no: id, nama: "" } : { no: id.slice(0, g), nama: id.slice(g + 1).trim() }; }
/** Isi order tanpa mengulang nama pesanannya: "CBS 370 / Midi Dress" di order CBS 370 cukup ditulis "Midi Dress". */
function oxIsi(p, nama) {
  return (p.artikel || []).map(function (a) { a = String(a); var x = nama + " / "; return nama && a.indexOf(x) === 0 ? a.slice(x.length) : (a === nama ? "" : a); }).filter(Boolean).join(", ");
}
function oxTgl(iso, tahun) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? Number(m[3]) + " " + OX_BLN[m[2] - 1] + (tahun ? " " + m[1] : "") : ""; }
/** { utama, kecil, kelas }: hitungan hari hanya untuk order yang masih berjalan; yang sudah ditutup cukup tanggalnya. */
function oxTenggat(p) {
  var h = rjdHariLagi_(p.deadlineIso), tgl = oxTgl(p.deadlineIso, true);
  if (h === null) return { utama: "belum ada", kecil: "", hp: "tanpa deadline", kelas: "redup" };
  if (oxKelompok(p) !== "jalan") return { utama: tgl, kecil: "", hp: "deadline " + oxTgl(p.deadlineIso, p.deadlineIso.slice(0, 4) !== String(new Date().getFullYear())), kelas: "redup" };
  if (h < 0) return { utama: "telat " + -h + " hari", kecil: tgl, hp: "telat " + -h + " hari", kelas: "telat" };
  return { utama: h === 0 ? "hari ini" : h === 1 ? "besok" : h + " hari lagi", kecil: tgl, hp: h <= 1 ? (h ? "besok" : "hari ini") : h <= 7 ? h + " hari lagi" : oxTgl(p.deadlineIso), kelas: h <= 7 ? "dekat" : "" };
}
function oxGrup(p) {
  if (OX.urut === "deadline" && OX.tab === "jalan") {
    var h = rjdHariLagi_(p.deadlineIso); return h === null ? "Belum ada deadline" : h < 0 ? "Lewat deadline" : h <= 7 ? "7 hari ke depan" : "Sesudah itu";
  }
  var m = /^(\d{4})-(\d{2})/.exec(p.tanggalPesananIso || ""); return m ? OX_BULAN[m[2] - 1] + " " + m[1] : "Tanpa tanggal pesan";
}

/* ---------- bilah: tab status, kotak cari, tombol Saring ---------- */
function oxBilah() {
  var alat = document.querySelector("#ol-isi .db-po-alat"), inp = document.getElementById("db-po-cari"), st = document.getElementById("db-po-status"), su = document.getElementById("db-po-sumber");
  if (!alat || document.getElementById("ox-tab")) return;
  var t = document.createElement("div"); t.className = "rjd-tabkartu ox-tabkartu"; t.innerHTML = '<div class="rjd-tabkartu-deret" id="ox-tab" role="group" aria-label="Status order"></div>'; alat.before(t);
  t.addEventListener("click", function (e) { var b = e.target.closest("[data-t]"); if (b) oxPilihTab(b.dataset.t); });
  alat.classList.add("ox-alat"); st.hidden = su.hidden = true;
  var c = document.createElement("div"); c.className = "ox-cari"; c.innerHTML = OX_IKON.cari; alat.prepend(c); c.appendChild(inp);
  inp.type = "search"; inp.placeholder = "Cari order, klien, atau artikel"; inp.setAttribute("aria-label", inp.placeholder); inp.autocomplete = "off";
  var b = document.createElement("button"); b.type = "button"; b.id = "ox-sr"; b.setAttribute("aria-expanded", "false"); c.after(b);
  var k = document.createElement("div"); k.id = "ox-sr-kartu"; k.hidden = true; k.setAttribute("role", "group"); k.setAttribute("aria-label", "Saring dan urutkan"); b.after(k);
  b.addEventListener("click", function () { oxKartu(k.hidden); });
  k.addEventListener("click", function (e) {
    var x = e.target.closest("button"); if (!x) return;
    if (x.dataset.asal !== undefined) su.value = x.dataset.asal; else if (x.dataset.urut) OX.urut = x.dataset.urut; else { oxKartu(false); return; }
    dbRenderDaftarPO(); oxKartu(true, x);
  });
  document.addEventListener("click", function (e) { if (!k.hidden && e.target.isConnected && !alat.contains(e.target)) oxKartu(false); });
  alat.addEventListener("keydown", function (e) { if (e.key === "Escape" && !k.hidden) { oxKartu(false); b.focus(); } });
  var bar = document.createElement("div"); bar.className = "ox-bar"; t.before(bar); bar.appendChild(t); bar.appendChild(alat);
  document.getElementById("db-po-isi").addEventListener("click", function (e) {
    var r = e.target.closest("tr.ox-r"); if (!r || e.target.closest(".ox-btn") || String(window.getSelection())) return;
    var i = Number(r.dataset.i), p = OX.tampil[i], d = document.getElementById("ox-d-" + i), buka = d.hidden, x = oxPisah(p.idPurchaseOrder);
    if (buka) { OX.buka[p.idPurchaseOrder] = 1; d.firstChild.innerHTML = oxRinci(p, x, oxIsi(p, x.nama)); } else delete OX.buka[p.idPurchaseOrder];
    d.hidden = !buka; r.classList.toggle("buka", buka); r.querySelector(".ox-nama").setAttribute("aria-expanded", String(buka));
  });
}
/** Kotak Cari di kepala halaman mencari di semua status, bukan hanya yang berjalan. */
function olTabSemua_() { OX.tab = ""; OX.buka = {}; }
function oxPilihTab(t) { OX.tab = t; OX.buka = {}; dbRenderDaftarPO(); }
function oxKartu(buka, dari) {
  var k = document.getElementById("ox-sr-kartu"), b = document.getElementById("ox-sr"), su = document.getElementById("db-po-sumber").value;
  b.setAttribute("aria-expanded", String(!!buka)); k.hidden = !buka; if (!buka) return;
  var pil = function (kunci, v, kini, teks) { return '<button type="button" data-' + kunci + '="' + v + '" aria-pressed="' + (v === kini) + '">' + teks + '</button>'; };
  k.innerHTML = '<p>Urutkan</p><div class="ox-pil">' + pil("urut", "deadline", OX.urut, "Deadline terdekat") + pil("urut", "baru", OX.urut, "Order terbaru") + '</div>' +
    '<p>Asal order</p><div class="ox-pil">' + pil("asal", "", su, "Semua") + pil("asal", "form", su, "Form Order") + pil("asal", "langsung", su, "Langsung") + '</div>' +
    '<button type="button" class="ox-btn ox-utama">Selesai</button>';
  if (dari) { var s = dari.dataset.urut ? '[data-urut="' + dari.dataset.urut + '"]' : '[data-asal="' + dari.dataset.asal + '"]', f = k.querySelector(s); if (f) f.focus(); }
}

/* ---------- daftar ---------- */
function oxTanda(t) {   // teks yang cocok dengan pencarian diberi tanda
  t = t == null ? "" : String(t); var c = OX.cari; if (!c) return oxE(t);
  var k = t.toLowerCase(), h = "", i = 0, j; while ((j = k.indexOf(c, i)) !== -1) { h += oxE(t.slice(i, j)) + "<mark>" + oxE(t.slice(j, j + c.length)) + "</mark>"; i = j + c.length; }
  return h + oxE(t.slice(i));
}
function oxTombol(p, letak) {
  var id = rjdAttrJs_(p.idPurchaseOrder), cetak = function (jenis, dok, teks) { return '<a class="ox-btn" href="/p/cetak.html?jenis=' + jenis + '&amp;id=' + encodeURIComponent(dok) + '" rel="noopener" target="_blank">' + teks + '</a>'; };
  if (!p.siapCetakSPK) return letak === "baris" ? '' : '<p class="ox-kurang">Rincian warna dan size belum diisi, jadi order ini belum bisa diubah atau dicetak dari sini.</p>';
  var edit = '<button type="button" class="ox-btn ox-edit' + (letak === "baris" ? '' : ' ox-utama') + '" onclick="dbBukaEditPO(\'' + id + '\')">' + (letak === "baris" ? 'Edit' : 'Edit order') + '</button>';
  if (letak === "baris") return cetak("spk", p.idPurchaseOrder, "SPK") + edit;
  return edit + cetak("spk", p.idPurchaseOrder, "Cetak SPK") + (p.idProforma ? cetak("proforma", p.idProforma, "Cetak proforma") : '') + (p.idOrderRequest ? cetak("konfirmasiorder", p.idOrderRequest, "Cetak konfirmasi") : '') +
    (p.siapCetakProforma ? '<button type="button" class="ox-btn" onclick="olTerbitkanProforma(\'' + id + '\', ' + !!p.idProforma + ')">' + (p.idProforma ? 'Revisi proforma' : 'Terbitkan proforma') + '</button>' : '');
}
function oxRinci(p, x, isi) {
  var t = oxTenggat(p), b = function (l, v, k) { return v ? '<div' + (k ? ' class="' + k + '"' : '') + '><dt>' + l + '</dt><dd>' + v + '</dd></div>' : ''; };
  return '<div class="ox-rinci"><dl class="ox-dl">' + b("No SO", oxE(p.noSO)) + b("Tanggal pesan", oxTgl(p.tanggalPesananIso, true)) +
    b("Deadline", oxTgl(p.deadlineIso, true) ? oxTgl(p.deadlineIso, true) + (t.kecil ? ' (' + t.utama + ')' : '') : 'belum ada', "ox-hanya-hp") + b("Status", oxE(p.status)) + (oxKelompok(p) === "jalan" ? b("Tahap", oxE(p.tahap), "ox-hanya-hp") : '') +
    b("Asal", p.sumber === "form" ? "Form Order" : "Dibuat langsung") + b("Proforma", p.idProforma ? oxE(p.idProforma) + (p.versiProforma > 1 ? ', versi ' + p.versiProforma : '') + (p.kodeTerminProforma ? ', termin ' + oxE(p.kodeTerminProforma) : '') : 'belum terbit', "ox-uang ox-hanya-hp") +
    '</dl><div class="ox-aksi ox-uang">' + oxTombol(p, "rinci") + '</div></div>';
}
function oxBaris(p, i) {
  var x = oxPisah(p.idPurchaseOrder), nama = x.nama || x.no, isi = oxIsi(p, x.nama), t = oxTenggat(p), buka = !!OX.buka[p.idPurchaseOrder], kel = oxKelompok(p), T = oxTanda;
  var thp = kel === "jalan" && p.tahap ? '<span class="ox-thp">' + oxE(p.tahap === "Packing & Kirim" ? "Packing" : p.tahap) + '</span>' : '';
  return '<tr class="ox-r' + (buka ? ' buka' : '') + '" data-i="' + i + '">' +
      '<td class="ox-td-order"><button type="button" class="ox-nama" aria-expanded="' + buka + '" aria-controls="ox-d-' + i + '"><b class="' + (x.nama ? 'db-po-nama' : 'db-po-nomor') + '">' + T(nama) + '</b>' + (isi ? '<span class="ox-isi-hp">' + T(isi) + '</span>' : '') + '</button>' +
        (x.nama ? '<span class="ox-no db-po-nomor">' + T(x.no) + '</span>' : '') + '</td>' +
      '<td class="ox-td-klien"><span class="ox-no-hp">' + (x.nama ? T(x.no) + ' · ' : '') + '</span>' + T(p.namaKlien) + '</td>' +
      '<td class="ox-td-isi">' + (isi ? T(isi) : (p.siapCetakSPK ? '' : '<span class="ox-redup">belum ada rincian</span>')) + '</td>' +
      '<td class="ox-td-jml">' + (p.jumlah ? oxN(p.jumlah) + ' <small>pcs</small>' : '<span class="ox-redup">-</span>') + '</td>' +
      '<td class="ox-td-dl ' + t.kelas + '"><b>' + t.utama + '</b>' + (t.kecil ? '<span>' + t.kecil + '</span>' : '') + '<i>' + thp + t.hp + '</i></td>' +
      '<td class="ox-td-tahap">' + (kel === "jalan" ? oxE(p.tahap || p.status) : oxE(kel === "batal" ? "Dibatalkan" : p.status)) + '</td>' +
      '<td class="ox-td-pro ox-uang">' + (p.idProforma ? oxE(p.idProforma) + (p.versiProforma > 1 ? ' <small>v' + p.versiProforma + '</small>' : '') : '<span class="ox-redup">' + (p.siapCetakProforma && kel !== "batal" ? 'belum terbit' : '-') + '</span>') + '</td>' +
      '<td class="ox-td-aksi"><div><span class="ox-cepat ox-uang">' + oxTombol(p, "baris") + '</span>' + OX_IKON.bawah + '</div></td>' +
    '</tr>' + '<tr class="ox-d" id="ox-d-' + i + '"' + (buka ? '' : ' hidden') + '><td colspan="8">' + (buka ? oxRinci(p, x, isi) : '') + '</td></tr>';
}
function dbRenderDaftarPO() {
  oxBilah();
  var wadah = document.getElementById("db-po-isi"); if (!wadah) return;
  var masuk = OL_BARIS_MASUK; OL_BARIS_MASUK = false;
  var cari = (document.getElementById("db-po-cari").value || "").trim().toLowerCase(), asal = document.getElementById("db-po-sumber").value || "", semua = window.OL_DAFTAR_PO || [];
  OX.cari = cari;
  var cocok = semua.filter(function (p) {
    if (asal && p.sumber !== asal) return false;
    return !cari || [p.idPurchaseOrder, p.idPesanan, p.noSO, p.namaKlien, (p.artikel || []).join(" ")].join(" ").toLowerCase().indexOf(cari) !== -1;
  });
  var jml = { "": cocok.length }; cocok.forEach(function (p) { var k = oxKelompok(p); jml[k] = (jml[k] || 0) + 1; });
  document.getElementById("ox-tab").innerHTML = OX_TAB.map(function (t) { return '<button type="button" data-t="' + t[0] + '" class="' + (OX.tab === t[0] ? 'active' : '') + '" aria-pressed="' + (OX.tab === t[0]) + '">' + t[1] + ' <span>' + oxN(jml[t[0]]) + '</span></button>'; }).join("");
  var sr = document.getElementById("ox-sr"), nSr = (asal ? 1 : 0) + (OX.urut !== "deadline" ? 1 : 0);
  sr.classList.toggle("ada", nSr > 0); sr.innerHTML = OX_IKON.saring + '<span>Saring</span>' + (nSr ? '<b>' + nSr + '</b>' : '');

  var hasil = cocok.filter(function (p) { return !OX.tab || oxKelompok(p) === OX.tab; });
  if (!hasil.length) {
    var lain = OX_TAB.filter(function (t) { return t[0] && t[0] !== OX.tab && jml[t[0]]; }), nama = OX_TAB.filter(function (t) { return t[0] === OX.tab; })[0][1].toLowerCase();
    wadah.innerHTML = '<div class="ox-kosong"><b>' + (!semua.length ? 'Belum ada order' : cari ? 'Tidak ada order ' + (OX.tab ? nama + ' ' : '') + 'yang cocok dengan “' + oxE(cari) + '”' : 'Tidak ada order ' + (OX.tab ? nama : '') + '') + '</b>' +
      (lain.length ? '<div>' + lain.map(function (t) { return '<button type="button" class="ox-btn" onclick="oxPilihTab(\'' + t[0] + '\')">Lihat ' + oxN(jml[t[0]]) + ' di ' + t[1] + '</button>'; }).join("") + '</div>' : (cari || asal ? '<div><button type="button" class="ox-btn" onclick="oxBersih()">Hapus pencarian</button></div>' : '')) + '</div>';
    return;
  }
  var kunci = OX.tab === "jalan" && OX.urut === "deadline" ? function (p) { return p.deadlineIso || "9999"; } : null;
  if (kunci) hasil = hasil.slice().sort(function (a, b) { return kunci(a).localeCompare(kunci(b)); });
  OX.tampil = hasil;
  var isiGrup = {}; hasil.forEach(function (p) { var g = oxGrup(p), x = isiGrup[g] = isiGrup[g] || { n: 0, q: 0 }; x.n++; x.q += Number(p.jumlah) || 0; });
  var grup = null, tab = OX.tab;
  wadah.innerHTML = '<div class="db-po-tabelwrap ox-bingkai' + (masuk ? ' rjd-baris-masuk' : '') + '"><table class="db-po-tabel ox-tabel" data-tab="' + tab + '"><thead><tr><th>Order</th><th>Klien</th><th>Isi</th><th class="kan">Jumlah</th><th>Deadline</th><th>' + (tab === "jalan" ? 'Tahap' : 'Status') + '</th><th class="ox-uang">Proforma</th><th><span class="ox-sr-saja">Tindakan</span></th></tr></thead><tbody>' +
    hasil.map(function (p, i) {
      var g = oxGrup(p), kepala = g === grup ? '' : '<tr class="ox-g' + (g === "Lewat deadline" ? ' telat' : '') + '"><th colspan="8" scope="rowgroup"><b>' + g + '</b><span>' + oxN(isiGrup[g].n) + ' order, ' + oxN(isiGrup[g].q) + ' pcs</span></th></tr>';
      grup = g; return kepala + oxBaris(p, i);
    }).join("") + '</tbody></table></div>';
}
function oxBersih() { document.getElementById("db-po-cari").value = ""; document.getElementById("db-po-sumber").value = ""; dbRenderDaftarPO(); }

/**
 * ============ EDIT PO & RINCIAN SO DARI WEB (Tahap 1) ============
 * Supaya perubahan rutin tidak perlu membuka AppSheet.
 *
 * Yang bisa diubah SENGAJA dibatasi ke field yang TIDAK mengubah struktur
 * Detail PO: deadline, catatan klien, kain dari klien, jadwal bertahap, harga
 * per warna, dan kode kain per warna. Qty & tambah/hapus warna belum dibuka --
 * keduanya butuh regenerasi Detail PO dan pemeriksaan progres produksi dulu.
 */
/* NISAN v383 (27 Sep 2026): dbBukaEditPO .. dbSimpanEditPO (+ DBEP_SATUAN_*) PINDAH ke simpro-global.js
   supaya tab Orderan Berjalan di halaman produksi membuka modal yang SAMA. Halaman ini tinggal memasang
   sambungannya (rjdEditPOPasang di atas, dekat window.onload). Gerbang deklarasi kembar rilis-web.sh
   menolak salinan ganda lintas berkas, jadi blok lamanya dihapus, bukan dibiarkan. */

/**
 * ============================================================
 * TERBITKAN / REVISI PROFORMA
 * ============================================================
 * Satu-satunya tempat di frontend yang MEMBUAT nomor dokumen. Karena itu
 * dua hal ditegakkan di sini:
 *
 * 1. KONFIRMASI DULU. Nomor proforma tidak bisa ditarik kembali begitu
 *    dokumennya dikirim ke klien -- berbeda dari tombol lain di halaman ini
 *    yang efeknya bisa diperbaiki dengan mengedit ulang.
 *
 * 2. REVISI diberi peringatan yang BERBEDA & lebih tegas: dia menonaktifkan
 *    proforma lama. Kalau klien sudah memakai nomor lama untuk pencairan
 *    internal, itu perlu dikabari -- dan yang menekan tombol harus tahu itu
 *    sebelum menekannya, bukan sesudah.
 *
 * Backend (terbitkanProforma_) tetap punya penjaganya sendiri: staff-only,
 * LockService, dan penolakan kalau masih ada harga kosong. Konfirmasi di sini
 * murni supaya orang tidak menerbitkan karena salah klik.
 */
function olTerbitkanProforma(idPO, revisi){
  if(!idPO) return;
  var p = (window.OL_DAFTAR_PO || []).filter(function (x) { return x.idPurchaseOrder === idPO; })[0] || {}, x = oxPisah(idPO);
  // v536: window.confirm / alert jadi kartu melayang bersama. Penolakan server tampil DI KARTU apa adanya (penyebab tersering,
  // "sebagian item belum punya harga", sudah menyebut langkah perbaikannya); sambungan putus dibedakan dari penolakan.
  rjdKartu_({ id: "ol-proforma", judul: revisi ? "Terbitkan revisi proforma?" : "Terbitkan proforma?", siapa: '<b>' + oxE(x.nama || x.no) + '</b><br>' + oxE(p.namaKlien) + ', ' + oxN(p.jumlah) + ' pcs',
    ket: revisi ? 'Proforma ' + oxE(p.idProforma) + ' ditandai \u201CDigantikan\u201D dan tidak bisa dicetak lagi. Kalau klien sudah memakai nomor itu untuk pencairan, kabari nomor barunya.' : 'Nomor dokumennya dibuat sekarang dan tidak bisa dibatalkan.',
    isian: [], tombol: revisi ? "Terbitkan revisi" : "Terbitkan", utama: true,
    diLuar: function (teks) { window.alert(teks); },   // kartu ditutup selagi mengirim lalu gagal: sebabnya tetap sampai ke orangnya
    kirim: function () {
      return fetch(OL_API_URL, { method: "POST", body: JSON.stringify({ idToken: OL_ID_TOKEN, action: "terbitkanProforma", idPurchaseOrder: idPO, revisi: !!revisi }) })
        .then(function (r) { return r.json(); }, function () { return { putus: true }; })
        .then(function (d) {
          if (d && d.putus) return "Gagal menghubungi server. Periksa sambungan, lalu coba lagi.";
          if (!d || !d.success) return (d && d.error) || "Gagal menerbitkan proforma.";
          var hasil = d.data || {};
          // Daftar dimuat ulang supaya nomornya langsung terlihat.
          window.OL_DAFTAR_PO = null; dbMuatDaftarPO();
          if (hasil.baru === false) return "Order ini sudah punya proforma " + hasil.idProforma + ". Cetak dari daftar, atau pakai Revisi kalau nilainya berubah.";
          return true;
        });
    } });
}
