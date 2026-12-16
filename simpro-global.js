/**
 * ============================================================
 * SIMPRO -- simpro-global
 * ============================================================
 * Diekstrak dari template Blogger supaya template tidak menembus batas 1 MB
 * dan supaya JavaScript-nya bisa di-cache browser antar halaman.
 *
 * DIMUAT DI : semua halaman
 * URUTAN    : simpro-global.js WAJIB dimuat lebih dulu -- file cabang memakai
 *             fungsi yang didefinisikan di sana.
 *
 * JANGAN diunggah ke Apps Script. Ini kode BROWSER, bukan server.
 */

/* ============================================================================
 * SESI SIMPRO PERANGKAT (v404, keputusan Femri 2 Nov 2026; butuh gs >= @433 sesi-login.js)
 *
 * Token Google berumur ~1 jam; staf lantai memakai HP/tablet bersama sepanjang shift. Sisi server (sesi-login.js) menukar login
 * Google SEKALI dengan sesi SIMPRO per KELAS: lantai (halaman produksi, 30 hari bergeser, tanpa keuangan/pajak/penggajian) dan
 * kantor (halaman yang memanggil aksi keuangan, 12 jam bergeser). Bagian perangkatnya ada DI SINI untuk semua halaman staf,
 * tanpa menyentuh kode login tiap halaman:
 *   - Semua halaman staf membaca login dari localStorage "db_session" {token, exp} lalu mengirim token itu sebagai idToken.
 *     Blok ini berjalan SEBELUM skrip halaman (global dimuat lebih dulu) dan menaruh sesi perangkat untuk KELAS halaman ini ke
 *     db_session dengan exp jauh -- halaman menganggap dirinya sudah masuk dan mengirim token sesi. Umur sebenarnya dijaga server.
 *   - Sesi kelas LAIN tidak pernah dipakai (halaman kantor tidak memakai sesi lantai): db_session dikembalikan ke login Google
 *     yang masih berlaku, atau dikosongkan sehingga halaman meminta login.
 *   - Login Google baru (ditulis halaman ke db_session) disimpan di "rjd_google" dan ditukar SEKALI per kelas oleh penjaga
 *     fetch (rjdSesiTukar_) pada panggilan API pertama; sesudahnya penjaga mengganti idToken setiap permintaan dengan sesi.
 *   - Kelas yang DIBERIKAN server bisa lebih luas dari yang diminta (gs @434: owner/admin/finance selalu kantor, karena
 *     halaman lantai memanggil Edit PO & Setujui Order yang berarea keuangan). Sesi disimpan menurut kelas yang diberikan;
 *     halaman lantai memakai sesi lantai ATAU kantor, halaman kantor hanya kantor.
 *   - Jawaban sesiHabis -> lapisan "Sesi perangkat berakhir"; sesiLuarLingkup -> dicoba ulang SEKALI dengan login Google.
 *   - Keluar di halaman mana pun = localStorage.removeItem("db_session") -> sesi perangkat ikut dibuang dan dicabut di server.
 * Halaman yang tidak terdaftar (beranda, portal klien, form order) tidak disentuh sama sekali.
 * ========================================================================== */
var RJD_SESI_HALAMAN = {
  "/p/produksi.html": "lantai", "/p/jadwal.html": "lantai", "/p/pengiriman.html": "lantai", "/p/cutting.html": "lantai", "/p/sop.html": "lantai",
  "/p/kas.html": "kantor", "/p/invoice.html": "kantor", "/p/dashboard.html": "kantor", "/p/kalkulator-harga.html": "kantor",
  "/p/laporan-omset.html": "kantor", "/p/upah.html": "kantor", "/p/order-list.html": "kantor"
};
// /p/cetak.html: kelas menurut jenis dokumennya -- invoice/proforma/konfirmasi order memanggil aksi keuangan (getInvoiceCetak dst.)
var RJD_SESI_CETAK_KANTOR = { invoice: 1, proforma: 1, konfirmasiorder: 1 };
var RJD_SESI_EXP_JAUH = 4102444800;   // 1 Jan 2100: bagi pembaca halaman "belum kedaluwarsa"; umur sebenarnya dijaga server
function rjdSesiKelas_() {
  try {
    var p = window.location.pathname;
    if (p === "/p/cetak.html") {
      var j = String(new URLSearchParams(window.location.search).get("jenis") || "").toLowerCase();
      return RJD_SESI_CETAK_KANTOR[j] ? "kantor" : "lantai";
    }
    return RJD_SESI_HALAMAN[p] || null;
  } catch (e) { return null; }
}
function rjdSesiAdalah_(t) { return /^sesi\.[0-9a-f]{64}$/.test(String(t || "")); }
function rjdSesiBaca_(kelas) {
  try { var o = JSON.parse(localStorage.getItem("rjd_sesi_" + kelas) || "null"); return o && rjdSesiAdalah_(o.token) ? o : null; } catch (e) { return null; }
}
/** Sesi yang boleh dipakai halaman berkelas ini -> { kelas, o } atau null. Kantor membuka semua area, jadi ia sah di halaman lantai. */
function rjdSesiUntukHalaman_(kelas) {
  var urut = kelas === "lantai" ? ["lantai", "kantor"] : [kelas];
  for (var i = 0; i < urut.length; i++) { var o = rjdSesiBaca_(urut[i]); if (o) return { kelas: urut[i], o: o }; }
  return null;
}
function rjdSesiSimpan_(kelas, o) { try { localStorage.setItem("rjd_sesi_" + kelas, JSON.stringify(o)); } catch (e) { /* private mode */ } }
/** db_session berisi sesi perangkat kelas ini (email ikut: token sesi tidak bisa dibongkar seperti JWT untuk kunci cache). */
function rjdSesiTulisDb_(kelas, o) {
  try { localStorage.setItem("db_session", JSON.stringify({ token: o.token, exp: RJD_SESI_EXP_JAUH, email: o.email || "", sesiSimpro: kelas })); } catch (e) { /* private mode */ }
}
function rjdSesiGoogle_() {
  try { var g = JSON.parse(localStorage.getItem("rjd_google") || "null"); return g && g.token && g.exp * 1000 > Date.now() ? g : null; } catch (e) { return null; }
}
// Hapus db_session TANPA dianggap "keluar" (pemasang di bawah memakai ini saat menukar sesi kelas lain).
var rjdSesiHapusDiam_ = function (k) { try { window.__rjdSesiDiam = true; localStorage.removeItem(k); } catch (e) { /* private mode */ } finally { window.__rjdSesiDiam = false; } };

(function rjdSesiPasang_() {
  var kelas = rjdSesiKelas_();
  if (!kelas) return;
  try {
    // Migrasi v403: sesi halaman cutting (cr_sesi_simpro, lingkup "cutting" = lantai di gs @433).
    var lama = localStorage.getItem("cr_sesi_simpro");
    if (rjdSesiAdalah_(lama) && !rjdSesiBaca_("lantai")) rjdSesiSimpan_("lantai", { token: lama, email: "" });
    if (lama !== null) localStorage.removeItem("cr_sesi_simpro");
    // Login Google yang masih dipegang db_session disimpan terpisah: ia yang ditukar, dan cadangan untuk aksi luar lingkup.
    var raw = null; try { raw = JSON.parse(localStorage.getItem("db_session") || "null"); } catch (e) { raw = null; }
    if (raw && raw.token && !rjdSesiAdalah_(raw.token) && raw.exp * 1000 > Date.now()) localStorage.setItem("rjd_google", JSON.stringify({ token: raw.token, exp: raw.exp }));
    var s = rjdSesiUntukHalaman_(kelas);
    if (s) { rjdSesiTulisDb_(s.kelas, s.o); return; }
    if (raw && rjdSesiAdalah_(raw.token)) {
      // db_session memegang sesi yang tidak sah di sini (sesi lantai di halaman kantor): jangan dipakai.
      var g = rjdSesiGoogle_();
      if (g) localStorage.setItem("db_session", JSON.stringify({ token: g.token, exp: g.exp })); else rjdSesiHapusDiam_("db_session");
    }
  } catch (e) { /* private mode / storage mati: halaman berjalan dengan login Google biasa */ }
})();

/** Keluar: buang sesi perangkat SEMUA kelas + login Google tersimpan, dan cabut sesinya di server (tidak ditunggu). */
function rjdSesiKeluar_() {
  var url = null; try { url = typeof rjdApiUrlMenu_ === "function" ? rjdApiUrlMenu_() : null; } catch (e) { url = null; }
  ["lantai", "kantor"].forEach(function (kelas) {
    var s = rjdSesiBaca_(kelas);
    if (!s) return;
    try { localStorage.removeItem("rjd_sesi_" + kelas); } catch (e) { /* private mode */ }
    if (url) { try { window.fetch(url, { method: "POST", keepalive: true, body: JSON.stringify({ idToken: s.token, action: "akhiriSesiLogin" }) }).catch(function () {}); } catch (e) { /* luring */ } }
  });
  try { localStorage.removeItem("rjd_google"); localStorage.removeItem("cr_sesi_simpro"); } catch (e) { /* private mode */ }
}
// Semua halaman staf keluar lewat localStorage.removeItem("db_session") (12 tempat, satu pola). Menyadapnya DI SINI lebih kecil
// risikonya daripada mengubah 12 fungsi logout: lupa satu = tombol Keluar yang tidak mengeluarkan perangkat bersama.
(function rjdSesiSadapKeluar_() {
  try {
    var asli = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (k) {
      try { if (k === "db_session" && this === window.localStorage && !window.__rjdSesiDiam) rjdSesiKeluar_(); } catch (e) { /* jangan menahan logout */ }
      return asli.apply(this, arguments);
    };
  } catch (e) { /* lingkungan tanpa Storage.prototype: logout tetap membuang db_session */ }
})();

function rjdSesiTokenBody_(opts) { try { return String(JSON.parse(opts && opts.body).idToken || ""); } catch (e) { return ""; } }
function rjdSesiGantiToken_(opts, token) {
  try { var b = JSON.parse(opts.body); b.idToken = token; return Object.assign({}, opts, { body: JSON.stringify(b) }); } catch (e) { return opts; }
}
/** Email pemilik login di db_session: dari JWT Google, atau dari catatan sesi perangkat (token sesi tidak bisa dibongkar). */
function rjdEmailLogin_() {
  try {
    var t = rjdBacaTokenStaff_(); if (!t) return "";
    if (rjdSesiAdalah_(t)) return String((JSON.parse(localStorage.getItem("db_session") || "null") || {}).email || "");
    return String(JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email || "");
  } catch (e) { return ""; }
}
/** Sesi ditolak server (dicabut / kedaluwarsa / tak dikenal): buang dari perangkat TANPA dianggap "keluar" (sesi kelas lain tetap). */
function rjdSesiBuangToken_(token) {
  ["lantai", "kantor"].forEach(function (k) { var o = rjdSesiBaca_(k); if (o && o.token === token) { try { localStorage.removeItem("rjd_sesi_" + k); } catch (e) { /* private mode */ } } });
  try { localStorage.removeItem("rjd_google"); var d = JSON.parse(localStorage.getItem("db_session") || "null"); if (d && d.token === token) rjdSesiHapusDiam_("db_session"); } catch (e) { /* private mode */ }
}

/** Login Google -> sesi kelas ini, SEKALI per pemuatan halaman (dipanggil penjaga fetch pada panggilan API pertama). */
var RJD_SESI_TUKAR = {};
function rjdSesiTukar_(kelas, tokenGoogle, url) {
  if (RJD_SESI_TUKAR[kelas] || !url) return;
  RJD_SESI_TUKAR[kelas] = true;
  try {
    window.fetch(url, { method: "POST", body: JSON.stringify({ idToken: tokenGoogle, action: "buatSesiLogin",
      payload: { lingkup: kelas, perangkat: String((navigator && navigator.userAgent) || "").slice(0, 120) } }) })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.success || !rjdSesiAdalah_(d.token)) return;   // server lama / ditolak: halaman tetap berjalan dengan login Google
        // Keluar (atau ganti akun) SELAGI penukaran berjalan: db_session tidak lagi memegang login yang ditukar. Sesi baru itu
        // tidak boleh disimpan -- perangkat yang sudah keluar akan masuk lagi pada muatan berikutnya -- jadi langsung dicabut.
        var kini = null; try { kini = JSON.parse(localStorage.getItem("db_session") || "null"); } catch (e) { kini = null; }
        if (!kini || kini.token !== tokenGoogle) {
          try { window.fetch(url, { method: "POST", keepalive: true, body: JSON.stringify({ idToken: d.token, action: "akhiriSesiLogin" }) }).catch(function () {}); } catch (e) { /* luring */ }
          return;
        }
        var diberi = d.lingkup === "kantor" || d.lingkup === "lantai" ? d.lingkup : kelas;   // server boleh menaikkan lantai -> kantor
        var o = { token: d.token, email: d.email || "", umur: d.umur || "" };
        rjdSesiSimpan_(diberi, o);
        try { localStorage.setItem("rjd_google", JSON.stringify({ token: kini.token, exp: kini.exp })); } catch (e) { /* private mode */ }
        var pakai = rjdSesiUntukHalaman_(kelas);
        if (pakai) rjdSesiTulisDb_(pakai.kelas, pakai.o);
      })
      .catch(function () { /* jaringan: dicoba lagi pada pemuatan halaman berikutnya */ });
  } catch (e) { /* abaikan */ }
}

/**
 * ============ FUNGSI BERSAMA: label pembayaran invoice ============
 * Aturan penamaan uang yang sudah diterima, dipakai di 2 tempat: kartu invoice
 * (Portal Klien / tab Detail Klien) & invoice cetak (halaman cetak.html).
 * Ditaruh global biar aturannya CUMA ADA 1 -- kalau cuma di-hardcode di
 * masing-masing tempat, gampang beda sendiri pas salah satunya diubah.
 *
 * Kenapa perlu: field "dp" dari backend itu sebenarnya TOTAL PEMBAYARAN DITERIMA
 * (sumbernya SD Pelunasan), bukan khusus uang muka. Jadi nggak boleh selalu
 * disebut "DP" -- kalau tagihannya udah lunas, itu pelunasan, bukan uang muka.
 *   masih ada sisa -> "DP diterima"        (memang uang muka)
 *   sisa nol       -> "Pembayaran diterima" (pelunasan penuh)
 */
function labelPembayaranDiterima_(outstanding){
  return (outstanding > 0) ? "DP diterima" : "Pembayaran diterima";
}

/**
 * ============ FUNGSI BERSAMA: thumbnail lampiran Drive ============
 * Dipakai di 2 tempat: tab "Order Masuk" (dashboard) & daftar Orderan (tracking +
 * tab Detail Klien). Ditaruh global (sebelum <b:if>) biar CUMA ADA 1 SALINAN.
 *
 * Ambil file ID dari URL Drive. Backend (simpanFileBase64KeDrive_ di order-request.gs)
 * nyimpen hasil file.getUrl() -> "https://drive.google.com/file/d/<ID>/view?usp=..."
 * Ditangani juga format "?id=<ID>" biar tahan kalau formatnya beda. Bukan URL Drive /
 * ID nggak ketemu -> balikin "" (nanti dirender jadi link teks biasa, bukan error).
 */
/**
 * Amankan teks dari klien sebelum masuk innerHTML. WAJIB dipakai untuk SEMUA
 * isi yang berasal dari form order (catatan, warna, artikel, dst) -- sebelum
 * ini teks itu disisipkan mentah, jadi karakter seperti &lt; atau &amp; bisa
 * merusak tampilan dokumen, dan tag HTML yang terlanjur diketik klien ikut
 * dieksekusi browser.
 *
 * Dipasangkan dengan CSS white-space:pre-wrap di elemen penampung supaya
 * ENTER & baris kosong yang diketik klien di form tetap terlihat sama persis
 * di dokumen cetak -- tanpa itu HTML meruntuhkan semuanya jadi satu paragraf.
 */
function rjdEscapeHtml_(s){
  return String(s === null || s === undefined ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
/* P18-B (WJ-5/WJ-7) -- nilai untuk ARGUMEN STRING JS di dalam handler atribut: onclick="f('<di sini>')".
   rjdEscapeHtml_ SAJA tidak cukup: parser HTML mengembalikan &#39; jadi ' SEBELUM JS berjalan, jadi warna
   x');alert(1);(' tetap memutus string (terukur probe audit: XSS jalan). Urutannya wajib: escape string-JS dulu
   (backslash, apostrof, pemisah baris), BARU escape HTML. Pola ini sudah benar di simpro-invoice.js (ivAttr_);
   sekarang satu implementasi bersama. Untuk data baru lebih baik lagi: data-* + this.dataset (tanpa string JS). */
function rjdAttrJs_(v){
  return rjdEscapeHtml_(String(v === null || v === undefined ? "" : v)
    .replace(/\\/g, "\\\\").replace(/'/g, "\\'")
    .replace(/\r?\n|\r|\u2028|\u2029/g, " "));
}

/** Atribut href untuk alamat yang disimpan dari kiriman klien: di-escape, dan hanya http(s) yang bisa diklik. */
function rjdHrefAman_(u){ return /^https?:[/][/]/i.test(u) ? ' href="' + rjdEscapeHtml_(u) + '"' : ""; }

function rjdDriveFileId_(url){
  if(!url) return "";
  const s = String(url);
  const m = s.match(/\/d\/([-\w]{20,})/) || s.match(/[?&]id=([-\w]{20,})/);
  return m ? m[1] : "";
}

/**
 * Bikin HTML thumbnail buat 1 slot lampiran yang isinya BISA banyak URL (digabung
 * 1 sel sheet, dipisah "; " -- lihat simpanBanyakFileKeDrive_ di backend).
 *
 * Kenapa aman: file di Drive udah di-set ANYONE_WITH_LINK/VIEW sama backend, jadi
 * thumbnail-nya bisa ke-load tanpa ubah apa pun di backend. Tetap dikasih DEGRADASI
 * ANGGUN -- kalau gambar gagal load (file bukan gambar, atau izin Drive diubah manual
 * suatu saat), img-nya disembunyiin & otomatis balik jadi link teks seperti perilaku
 * lama. Jadi nggak ada kondisi di mana tampilannya rusak/kosong.
 *
 * Klik thumbnail -> buka file asli di tab baru (sama kayak link lama).
 */
function rjdBuildThumbHtml_(urlGabungan, ikon, labelDasar){
  if(!urlGabungan) return "";
  const urls = String(urlGabungan).split(";").map(function(u){ return u.trim(); }).filter(Boolean);
  if(!urls.length) return "";
  return urls.map(function(u, i){
    const label = labelDasar + (urls.length > 1 ? " " + (i + 1) : "");
    const id = rjdDriveFileId_(u);
    if(!id){
      return '<a class="rjd-thumb-teks"' + rjdHrefAman_(u) + ' rel="noopener" target="_blank">' + ikon + ' ' + label + '</a>';
    }
    return '<a class="rjd-thumb"' + rjdHrefAman_(u) + ' rel="noopener" target="_blank" title="' + label + '">' +
      '<img alt="' + label + '" loading="lazy" src="https://drive.google.com/thumbnail?id=' + id + '&amp;sz=w200"' +
        ' onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'inline-block\'"/>' +
      '<span class="rjd-thumb-fallback">' + ikon + ' ' + label + '</span>' +
    '</a>';
  }).join("");
}

/**
 * ============ FUNGSI BERSAMA: render detail klien ============
 * Dipakai di 2 tempat: halaman Tracking (berdiri sendiri, prefix "lp-") dan tab
 * "Detail Klien" di Dashboard (embedded di dalam #db-app). SENGAJA ditaruh di sini
 * (global, sebelum <b:if>) biar CUMA ADA 1 SALINAN -- kalau ada bug/perbaikan di
 * cara nampilin progress produksi/pengiriman/tagihan, cukup diubah di 1 tempat,
 * otomatis kepake di kedua halaman. JANGAN diduplikasi lagi ke branch manapun.
 *
 * Markup yang dibutuhin fungsi-fungsi ini (HARUS ada, id/class harus persis sama,
 * di branch manapun dia dipanggil): #lp-nama-klien, #lp-tab-tagihan, .lp-detail-tab
 * + .lp-detail-panel (Produksi/Pengiriman/Tagihan), #lp-order-toggles +
 * #lp-order-list, #lp-shipment-toggles + #lp-shipment-list, #lp-invoice-toggles +
 * #lp-invoice-summary + #lp-invoice-list.
 */

function formatRupiah(n){
  return "Rp " + Number(n || 0).toLocaleString("id-ID");
}

function badgeClassFor(status){
  if(status === "Lunas") return "lp-badge-lunas";
  if(status === "DP Diterima") return "lp-badge-dp";
  if(status === "Dibatalkan") return "lp-badge-batal";
  return "lp-badge-belum"; // Belum Dibayar / default
}

/**
 * Urutan size yang dikenal (paling umum dipakai di apparel Indonesia). Kalau semua
 * size di 1 divisi cocok sama daftar ini, urutkan sesuai itu -- kalau nggak (misal
 * size numerik kayak 38/40/42 buat kemeja, atau ada yang typo), fallback ke numerik
 * ascending, atau alfabetis kalau numerik pun nggak cocok. Ini kosmetik doang (biar
 * kolom matrix nggak acak-acakan urutannya) -- backend TETAP sumber kebenaran datanya.
 * NOTASI 2XL/3XL/4XL/5XL (bukan XXL/XXXL) -- sesuai konvensi yang dipakai di data RJD.
 */
var LP_SIZE_ORDER_DIKENAL = ["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL"];
function sortSizeLabels(sizes){
  const semuaDikenal = sizes.every(function(s){ return LP_SIZE_ORDER_DIKENAL.indexOf(String(s).toUpperCase()) !== -1; });
  if(semuaDikenal){
    return sizes.slice().sort(function(a, b){
      return LP_SIZE_ORDER_DIKENAL.indexOf(String(a).toUpperCase()) - LP_SIZE_ORDER_DIKENAL.indexOf(String(b).toUpperCase());
    });
  }
  const semuaNumerik = sizes.every(function(s){ return s !== "" && !isNaN(parseFloat(s)); });
  if(semuaNumerik){
    return sizes.slice().sort(function(a, b){ return parseFloat(a) - parseFloat(b); });
  }
  return sizes.slice().sort(); // fallback alfabetis
}

/**
 * Urutan Divisi TETAP buat pill matrix Warna x Size: Cutting -> Sewing -> Finishing.
 * "Interlining" SENGAJA DIBUANG dari tampilan ini (permintaan Femri) -- kalau ada
 * Divisi lain yang nggak dikenal di daftar ini (bukan Interlining), tetap ditampilkan,
 * ditaruh di akhir (bukan ikut dibuang) -- cuma Interlining spesifik yang di-filter.
 */
var LP_DIVISI_ORDER_DIKENAL = ["cutting", "sewing", "finishing"];
function urutkanFilterDivisiGroups(groups){
  return groups
    .filter(function(g){ return String(g.divisi).trim().toLowerCase() !== "interlining"; })
    .slice()
    .sort(function(a, b){
      const ia = LP_DIVISI_ORDER_DIKENAL.indexOf(String(a.divisi).trim().toLowerCase());
      const ib = LP_DIVISI_ORDER_DIKENAL.indexOf(String(b.divisi).trim().toLowerCase());
      if(ia === -1 && ib === -1) return 0; // dua2nya nggak dikenal, biarin urutan asli
      if(ia === -1) return 1; // yang dikenal (ada di daftar) duluan
      if(ib === -1) return -1;
      return ia - ib;
    });
}

/** Warna sel matrix -- REUSE palette .lp-badge-* (hijau/amber/merah) yang sudah ada. */
function matrixCellClass(persen){
  if(persen === null || persen === undefined) return "lp-matrix-cell-notarget";
  if(persen >= 100) return "lp-matrix-cell-good";
  if(persen >= 50) return "lp-matrix-cell-medium";
  return "lp-matrix-cell-low";
}

/**
 * Susun HTML matrix Warna x Size per Divisi dari order.breakdownWarnaSize (lihat
 * attachBreakdownWarnaSizeForOrder_ di backend). Collapsed by default -- baru
 * kerender isinya beneran saat toggle di-klik (lihat wiring di renderOrderList),
 * jadi nggak nge-build DOM berat kalau kliennya nggak buka.
 * Kalau order belum punya data breakdown (misal belum ada produksi tercatat, atau
 * order belum sampai proses manapun), balikin string kosong -- nggak nampilin
 * apa-apa (bukan pesan error, karena ini kondisi normal buat order baru).
 */
function buildWarnaSizeSectionHtml(order){
  const groupsMentah = order.breakdownWarnaSize;
  if(!groupsMentah || !groupsMentah.length) return "";

  // Filter Interlining + urutkan Cutting->Sewing->Finishing (lihat urutkanFilterDivisiGroups)
  const groups = urutkanFilterDivisiGroups(groupsMentah);
  if(!groups.length) return ""; // abis di-filter Interlining, ternyata kosong semua

  const divisiList = groups.map(function(g){ return g.divisi; });
  const pillsHtml = divisiList.length > 1
    ? '<div class="lp-toggle-row lp-matrix-divisi-pills">' +
        divisiList.map(function(d, i){
          return '<button type="button" class="lp-toggle lp-matrix-divisi-btn' + (i === divisiList.length - 1 ? ' active' : '') + '" data-divisi-idx="' + i + '">' + rjdEscapeHtml_(d) + '</button>';
        }).join('') +
      '</div>'
    : '';

  const matricesHtml = groups.map(function(g, i){
    // ---- Kelompokkan per STYLE ----
    // Satu sel Warna+Size bisa berisi beberapa style dengan target dan progres
    // yang berbeda. Sebelumnya semuanya digabung jadi satu angka, sehingga style
    // yang tertinggal tersamarkan oleh style yang sudah tuntas -- padahal justru
    // itu yang menentukan tindakan.
    //
    // Sub-header style hanya muncul kalau order ini PUNYA lebih dari satu style.
    // Mayoritas order cuma satu; menampilkan header di situ cuma menambah baris
    // tanpa informasi baru.
    const perStyle = {};
    const urutanStyle = [];
    g.matrix.forEach(function(cell){
      const st = cell.style || "";
      if(!perStyle[st]){ perStyle[st] = []; urutanStyle.push(st); }
      perStyle[st].push(cell);
    });
    urutanStyle.sort();

    const tampilkanHeaderStyle = (g.jumlahStyle > 1) && urutanStyle.length > 1;

    // Kolom size DISAMAKAN untuk semua style dalam satu divisi, supaya tabelnya
    // tetap sejajar dan mudah dibandingkan antar style.
    const sizeSetSemua = {};
    g.matrix.forEach(function(cell){ sizeSetSemua[cell.size] = true; });
    const sizeList = sortSizeLabels(Object.keys(sizeSetSemua));
    const headRow = '<tr><th></th>' + sizeList.map(function(s){ return '<th>' + rjdEscapeHtml_(s) + '</th>'; }).join('') + '</tr>';

    const bodyRows = urutanStyle.map(function(st){
      const cellsStyle = perStyle[st];

      const warnaList = [];
      cellsStyle.forEach(function(cell){
        if(warnaList.indexOf(cell.warna) === -1) warnaList.push(cell.warna);
      });
      warnaList.sort(); // ascending alfabetis (permintaan Femri)

      const cellMap = {};
      cellsStyle.forEach(function(cell){ cellMap[cell.warna + "|" + cell.size] = cell; });

      const headerStyleHtml = tampilkanHeaderStyle
        ? '<tr class="lp-matrix-style-row"><th colspan="' + (sizeList.length + 1) + '">' + rjdEscapeHtml_(st) + '</th></tr>'
        : '';

      const barisWarna = warnaList.map(function(w){
        const cells = sizeList.map(function(s){
          const cell = cellMap[w + "|" + s];
          if(!cell) return '<td class="lp-matrix-cell-empty">&#8212;</td>';

          // Persen DIPLAFON 100 untuk klien. Angka mentah bisa melebihi 100%
          // karena rework (barang cacat dijahit ulang, tercatat sebagai output
          // baru) atau koreksi yang belum rapi. Buat klien, "progres 121%" tidak
          // memberi informasi apa pun -- cuma memancing pertanyaan yang jawabannya
          // urusan internal.
          //
          // Angka MENTAH tetap ditampilkan di kolom output ("17/14"), jadi tidak
          // ada yang disembunyikan -- yang diplafon cuma persennya. Dan di
          // diagnosa internal angkanya tetap apa adanya, supaya anomali tidak
          // hilang dari pandangan.
          const persenTampil = (cell.persen === null) ? null : Math.min(100, cell.persen);
          const persenHtml = (persenTampil === null) ? '' : '<div class="lp-matrix-persen">' + persenTampil + '%</div>';
          const judul = (st ? rjdEscapeHtml_(st) + ' &#183; ' : '') + rjdEscapeHtml_(w) + ' &#183; Size ' + rjdEscapeHtml_(s) +
            ((cell.persen !== null && cell.persen > 100) ? (' &#183; tercatat ' + cell.persen + '%') : '');
          return '<td class="' + matrixCellClass(persenTampil) + '" title="' + judul + '">' +
            '<div class="lp-matrix-out">' + cell.output + (cell.qtyTarget ? ('/' + cell.qtyTarget) : '') + '</div>' +
            persenHtml +
            '</td>';
        }).join('');
        return '<tr><th>' + rjdEscapeHtml_(w) + '</th>' + cells + '</tr>';
      }).join('');

      return headerStyleHtml + barisWarna;
    }).join('');

    return '<div class="lp-matrix-wrap" data-divisi-idx="' + i + '" style="' + (i === groups.length - 1 ? '' : 'display:none') + '">' +
      '<table class="lp-matrix"><thead>' + headRow + '</thead><tbody>' + bodyRows + '</tbody></table>' +
      '</div>';
  }).join('');

  return (
    '<div class="lp-matrix-toggle-row">' +
      '<button type="button" class="lp-matrix-toggle-btn">Lihat progress per warna &amp; ukuran &#9662;</button>' +
    '</div>' +
    '<div class="lp-matrix-section" style="display:none">' + pillsHtml + matricesHtml + '</div>'
  );
}

/**
 * Pasang event listener buat toggle buka/tutup matrix & switch pill Divisi.
 * DISKOP ke elemen `card` doang (querySelector/querySelectorAll dari card, BUKAN
 * document.getElementById) -- sengaja begini karena renderOrderList bikin banyak
 * card sekaligus dalam 1 list, kalau pakai id global bakal collision (cuma card
 * pertama yang kepencet). Dipanggil sekali per card, setelah card di-append ke DOM.
 */
function wireWarnaSizeSection(card){
  const toggleBtn = card.querySelector(".lp-matrix-toggle-btn");
  if(!toggleBtn) return; // order ini nggak punya data breakdown, nggak ada yang perlu di-wire

  toggleBtn.addEventListener("click", function(){
    const section = card.querySelector(".lp-matrix-section");
    const sedangTerbuka = section.style.display !== "none";
    section.style.display = sedangTerbuka ? "none" : "";
    toggleBtn.innerHTML = "Lihat progress per warna &amp; ukuran " + (sedangTerbuka ? "&#9662;" : "&#9652;");
  });

  card.querySelectorAll(".lp-matrix-divisi-btn").forEach(function(btn){
    btn.addEventListener("click", function(){
      card.querySelectorAll(".lp-matrix-divisi-btn").forEach(function(b){ b.classList.remove("active"); });
      btn.classList.add("active");
      const target = btn.dataset.divisiIdx;
      card.querySelectorAll(".lp-matrix-wrap").forEach(function(w){
        w.style.display = (w.dataset.divisiIdx === target) ? "" : "none";
      });
    });
  });
}

function renderOrderList(orders, filter){
  const list = document.getElementById("lp-order-list");
  list.innerHTML = "";

  const filtered = (filter === "semua" ? orders : orders.filter(function(o){ return !o.selesaiTuntas && !o.dibatalkan; }))
    .slice()
    .sort(function(a, b){ return String(b.kodeOrder).localeCompare(String(a.kodeOrder)); }); // terbaru di atas -- kodeOrder diawali tanggal (yyMMdd/...), jadi sortable langsung

  if(!filtered.length){
    const periode = lpDiPeriode_();
    const pesan = periode ? "Tidak ada order" + (filter === "aktif" ? " aktif" : "") + periode + "."
      : (filter === "aktif") ? "Tidak ada order aktif saat ini — semua order sudah selesai & lunas."
      : "Belum ada order tercatat.";
    list.innerHTML = '<p style="color:var(--ink-soft);font-size:14px">' + pesan + '</p>';
    return;
  }

  filtered.forEach(function(order){
    const card = document.createElement("div");
    card.className = "lp-order-card";

    const stepsHtml = buildStepperHtml(order);

    const badgeHtml = order.dibatalkan
      ? '<div class="lp-order-badge-wrap"><span class="lp-badge lp-badge-batal">Dibatalkan</span></div>'
      : order.menungguPelunasan
      ? '<div class="lp-order-badge-wrap"><span class="lp-badge lp-badge-belum">Menunggu Pelunasan</span></div>'
      : order.invoiceBelumDibuat
      ? '<div class="lp-order-badge-wrap"><span class="lp-badge lp-badge-dp">Menunggu Invoice</span></div>'
      : '';

    card.innerHTML =
      '<div class="lp-order-head">' +
        '<div><div class="lp-order-code">' + rjdEscapeHtml_(order.kodeOrder) + '</div>' +
        '<div class="lp-order-produk">' + rjdEscapeHtml_(order.produk) + ' &#183; ' + (order.set ? rjdSetQtyTeks_(order.set.order, order.qty, order.set.lepas) : order.qty + ' pcs') + '</div>' +
        badgeHtml +
        '</div>' +
        '<div class="lp-order-est">Estimasi selesai<br/><b>' + rjdEscapeHtml_(order.estimasi || '-') + '</b></div>' +
      '</div>' +
      '<div class="lp-stepper">' + stepsHtml + '</div>' +
      buildWarnaSizeSectionHtml(order);

    list.appendChild(card);
    wireWarnaSizeSection(card);
  });
}

/**
 * ============================================================
 * STEPPER PRODUKSI -- Portal Klien
 * ============================================================
 * DULU: semua tahap sebelum tahap saat ini otomatis ditandai SELESAI
 * (`idx < order.tahapIndex`). Itu tebakan posisi, bukan bukti -- dan tebakannya
 * salah. Contoh nyata (12 Agustus 2026): order ARUZA berlabel "Sampel", jadi
 * "Pola & Marker" tampil hitam-selesai di layar klien padahal TIDAK ADA satu
 * pun catatan pola untuk order itu. Kita mengklaim pekerjaan sudah beres
 * berdasarkan urutan nomor.
 *
 * SEKARANG: status tiap tahap dibaca dari `order.progresTahap`, yang ditulis
 * sinkron-tahap.gs dari bukti nyata (form produksi, cache, laporan harian).
 * Format: [{t: "Cutting", s: "Selesai", p: 100}, ...]
 *
 * Lima keadaan backend dipetakan jadi TIGA tampilan. Klien tidak perlu tahu
 * bedanya "Dilewati" (artikelnya memang tidak butuh tahap itu) dan "Tidak
 * Tercatat" (kami lupa mencatat) -- itu urusan internal, dan menampilkannya
 * cuma memancing pertanyaan yang tidak produktif. Yang penting: keduanya TIDAK
 * BOLEH diklaim selesai.
 *
 *   Selesai         -> hitam penuh, centang
 *   Berjalan        -> merah, + persen kalau ada
 *   Belum           -> abu polos
 *   Dilewati        -> abu, garis putus-putus
 *   Tidak Tercatat  -> abu, garis putus-putus (sama seperti Dilewati)
 *
 * JALUR CADANGAN: kalau `progresTahap` kosong (sync belum pernah jalan untuk
 * order itu), kembali ke cara lama supaya layar tidak pernah blank. Cara lama
 * tetap kurang akurat -- makanya cuma cadangan, bukan pilihan utama.
 */
function buildStepperHtml(order){
  const progres = order.progresTahap;

  // ---------- Jalur cadangan: cara lama ----------
  if(!progres || !progres.length){
    return (window.LP_TAHAP_PRODUKSI || []).map(function(tahap, idx){
      let cls = "lp-step";
      if(idx < order.tahapIndex) cls += " done";
      else if(idx === order.tahapIndex) cls += " current";
      return '<div class="' + cls + '"><div class="lp-step-dot">' + (idx+1) +
        '</div><div class="lp-step-label">' + tahap + '</div></div>';
    }).join("");
  }

  // ---------- Jalur utama: dari bukti ----------
  return progres.map(function(d, idx){
    const status = String(d.s || "");
    let cls = "lp-step";
    let isi = String(idx + 1);

    if(status === "Selesai"){
      cls += " done";
      isi = "&#10003;"; // centang -- lebih cepat dibaca daripada nomor
    } else if(status === "Berjalan"){
      cls += " current";
    } else if(status === "Dilewati" || status === "Tidak Tercatat"){
      cls += " skipped";
    }

    // Persen cuma ditampilkan untuk tahap yang SEDANG berjalan. Di tahap yang
    // sudah selesai angkanya cuma bising (sudah 100% atau mendekati), dan di
    // tahap yang belum jalan angkanya tidak ada.
    //
    // Math.floor + plafon 99, BUKAN Math.round. Dengan round, 99,5%-99,9%
    // dibulatkan jadi "100%" -- dan tahap itu tetap merah karena statusnya
    // masih "Berjalan" (sumbernya estimasi cache, belum ada pencatatan tegas).
    // Klien lalu melihat "100% tapi belum selesai": kontradiksi yang persis
    // sama dengan yang baru saja kita bereskan, cuma pindah tempat.
    //
    // Dengan floor + plafon 99, aturannya jadi bisa dibaca tanpa penjelasan:
    // ANGKA 100% SELALU BERARTI CENTANG, angka merah selalu di bawah 100%.
    // Pola yang sama sudah dipakai di matriks per warna & ukuran
    // (Math.floor(wip.outputWIP)) -- stepper tinggal menyusul.
    const persen = (status === "Berjalan" && d.p !== null && d.p !== undefined)
      ? '<div class="lp-step-pct">' + Math.min(99, Math.floor(d.p)) + '%</div>'
      : '';

    return '<div class="' + cls + '">' +
      '<div class="lp-step-dot">' + isi + '</div>' +
      '<div class="lp-step-label">' + (d.t || '') + '</div>' +
      persen +
    '</div>';
  }).join("");
}

function renderInvoices(invoices, filter){
  const summaryEl = document.getElementById("lp-invoice-summary");
  const listEl = document.getElementById("lp-invoice-list");
  listEl.innerHTML = "";

  if(!invoices.length){
    summaryEl.innerHTML = "";
    listEl.innerHTML = '<p style="color:var(--ink-soft);font-size:14px">' + (lpDiPeriode_() ? "Tidak ada invoice" + lpDiPeriode_() : "Belum ada invoice tercatat") + '.</p>';
    return;
  }

  const filtered = invoices.filter(function(inv){
    if(filter === "semua") return true;
    if(filter === "outstanding") return inv.outstanding > 0;
    return inv.status === filter; // "Lunas"
  }).sort(function(a, b){ return String(b.idInvoice).localeCompare(String(a.idInvoice)); }); // terbaru di atas -- format INV-{YYMM}.{counter}, sortable langsung

  if(!filtered.length){
    listEl.innerHTML = '<p style="color:var(--ink-soft);font-size:14px">Tidak ada invoice untuk filter ini.</p>';
  } else {
    filtered.forEach(function(inv){
      const card = document.createElement("div");
      card.className = "lp-invoice-card";
      card.innerHTML =
        '<div>' +
          '<div class="lp-invoice-code">' + rjdEscapeHtml_(inv.idInvoice) + ' &#183; ' + rjdEscapeHtml_(inv.tanggal) + '</div>' +
          '<div class="lp-invoice-order">Order: ' + rjdEscapeHtml_(inv.kodeOrder) + (inv.jumlah ? ' &#183; ' + (inv.set ? rjdSetQtyTeks_(inv.set.set, inv.jumlah, inv.set.lepas) : inv.jumlah + ' pcs') : '') + '</div>' +
          (inv.dp > 0 ? '<div style="font-size:12px;color:var(--ink-soft);margin-top:4px">' + labelPembayaranDiterima_(inv.outstanding) + ': ' + formatRupiah(inv.dp) + '</div>' : '') +
          '<a class="lp-cetak-link" href="/p/cetak.html?jenis=invoice&id=' + encodeURIComponent(inv.idInvoice) + '" target="_blank">&#128424; Cetak Invoice</a>' +
        '</div>' +
        '<div style="text-align:right">' +
          '<span class="lp-badge ' + badgeClassFor(inv.status) + '">' + rjdEscapeHtml_(inv.status) + '</span>' +
          '<div class="lp-invoice-amount">' + formatRupiah(inv.totalTagihan) + '</div>' +
          (inv.outstanding > 0 ? '<div class="lp-invoice-outstanding" style="color:var(--thread)">Outstanding: ' + formatRupiah(inv.outstanding) + '</div>' : '') +
        '</div>';
      listEl.appendChild(card);
    });
  }

  // Total Outstanding selalu dihitung dari SEMUA invoice (bukan hasil filter) — biar angka totalnya konsisten
  const totalOutstanding = invoices.reduce(function(sum, inv){ return sum + (inv.outstanding || 0); }, 0);
  summaryEl.className = "lp-invoice-summary";
  summaryEl.innerHTML =
    '<div><div class="lbl">Total Outstanding' + lpDiPeriode_() + '</div></div>' +
    '<div class="val ' + (totalOutstanding > 0 ? "owed" : "zero") + '">' + formatRupiah(totalOutstanding) + '</div>';
}

function renderShipments(shipments, filter){
  const listEl = document.getElementById("lp-shipment-list");
  listEl.innerHTML = "";

  const filtered = (filter === "semua" ? shipments : shipments.filter(function(s){ return s.jenisPengiriman === filter; }))
    .slice()
    .sort(function(a, b){ return String(b.idPengiriman).localeCompare(String(a.idPengiriman)); }); // terbaru di atas -- format SJ-{YYMM}.{counter}, sortable langsung

  if(!filtered.length){
    listEl.innerHTML = '<p style="color:var(--ink-soft);font-size:14px">' + (filter === "semua" && lpDiPeriode_() ? "Tidak ada pengiriman" + lpDiPeriode_() : "Tidak ada data pengiriman untuk filter ini") + '.</p>';
    return;
  }

  filtered.forEach(function(s){
    const card = document.createElement("div");
    card.className = "lp-shipment-card";
    card.innerHTML =
      '<div class="lp-shipment-head">' +
        '<span class="lp-shipment-code">' + rjdEscapeHtml_(s.idPengiriman) + ' &#183; ' + rjdEscapeHtml_(s.tanggal) + '</span>' +
        '<span class="lp-shipment-tag">' + rjdEscapeHtml_(s.jenisPengiriman) + '</span>' +
      '</div>' +
      '<div class="lp-shipment-meta">Order <b>' + rjdEscapeHtml_(s.kodeOrder) + '</b> &#183; ' + (s.set ? rjdSetQtyTeks_(s.set.set, s.jumlah, s.set.lepas) : s.jumlah + ' pcs') + (s.btj ? ' + ' + s.btj + ' pcs barang tidak jadi (BTJ)' : '') + '</div>' +
      '<div class="lp-shipment-meta">Metode: <b>' + rjdEscapeHtml_(s.metode) + '</b>' + (s.noResi ? ' &#183; Resi: ' + rjdEscapeHtml_(s.noResi) : '') + '</div>' +
      // 4C (butuh gs >= @454; keputusan Femri 12 Nov 2026): SJ dari packing -- isi karung/plastik + status terima. SJ lama: kartu identik.
      (s.idPacking ? '<div class="lp-shipment-meta">Isi: <b>' + (Number(s.totalKarung) || 0) + ' karung</b> &#183; ' + (Number(s.totalPlastik) || 0) + ' plastik</div>' +
        '<div class="lp-shipment-meta lp-shipment-terima' + (s.diterima ? ' lp-terima-ok' : '') + '">' + (s.diterima ? 'Diterima <b>' + rjdEscapeHtml_(s.diterima.tanggal) + '</b>' +
        (s.diterima.oleh ? ' oleh ' + rjdEscapeHtml_(s.diterima.oleh) : '') : 'Belum dikonfirmasi diterima') + '</div>' : '') +
      (s.catatan ? '<div class="lp-shipment-meta" style="margin-top:4px;font-style:italic">' + rjdEscapeHtml_(s.catatan) + '</div>' : '') +
      '<a class="lp-cetak-link" href="/p/cetak.html?jenis=suratjalan&id=' + encodeURIComponent(s.idPengiriman) + '" target="_blank">&#128424; Cetak Surat Jalan</a>';
    listEl.appendChild(card);
  });
}

function setupToggleGroup(containerId, onSelect){
  const container = document.getElementById(containerId);
  if(!container) return;
  container.querySelectorAll(".lp-toggle").forEach(function(btn){
    btn.addEventListener("click", function(){
      container.querySelectorAll(".lp-toggle").forEach(function(b){ b.classList.remove("active"); });
      btn.classList.add("active");
      onSelect(btn.dataset.filter);
    });
  });
}

/**
 * Switch sub-tab detail klien aktif (Produksi / Pengiriman / Tagihan).
 * Discoped ke class .lp-detail-tab/.lp-detail-panel (BUKAN .lp-section-tab
 * yang dipakai tab utama Dashboard) -- lihat komentar CSS-nya kenapa ini penting.
 */
/**
 * Gulung tombol tab aktif ke tengah pandangan -- untuk bar tab yang bisa
 * digulung menyamping (.lp-section-tabs & kerabatnya). Tanpa ini, pindah
 * ke tab yang sedang terpotong di tepi layar terasa "hilang". Lahir di
 * halaman produksi (v96), diadopsi lintas halaman di v102.
 */
function rjdGulungTabKeTengah(btn){
  try {
    if (btn && btn.scrollIntoView) {
      btn.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    }
  } catch (e) { /* browser tua: biarkan */ }
}

function switchSectionTab(sectionName){
  document.querySelectorAll(".lp-detail-tab").forEach(function(tab){
    tab.classList.toggle("active", tab.dataset.section === sectionName);
    if (tab.dataset.section === sectionName) rjdGulungTabKeTengah(tab);
  });
  document.querySelectorAll(".lp-detail-panel").forEach(function(panel){
    panel.style.display = (panel.dataset.panel === sectionName) ? "" : "none";
  });
  lpTampilkanPeriode_();
}

/**
 * Isi konten detail klien (nama, 3 sub-tab produksi/pengiriman/tagihan) dari response
 * backend. MURNI soal nge-render konten -- TIDAK ngurusin show/hide layar top-level
 * (lp-hero/lp-login-box/dst di Tracking, atau db-app/db-hero di Dashboard) atau
 * elemen yang spesifik ke satu halaman aja (internal-bar, nav buttons) -- itu jadi
 * tanggung jawab si pemanggil (renderOrders() di Tracking, dbRenderDetailKlien() di
 * Dashboard), karena beda konteks butuh perlakuan beda di bagian itu.
 */

/* ============ FILTER PERIODE (Tahun/Bulan) -- Portal Klien ============
   DIPINDAH dari tab "Detail Klien" Dashboard yang sudah dihapus. Logikanya sama
   persis: menyaring data MENTAH yang sudah ada di memori lalu me-render ulang
   lewat lpRenderKlienData() -- TANPA fetch ulang ke server, dan TANPA mengubah
   lpRenderKlienData itu sendiri. Jadi filter ini murni lapisan di atasnya. */
var RJD_BULAN_NAMA = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];

/**
 * Saringan periode: satu tombol di kartu tab, dan kartu pilihan yang melayang di bawahnya (Femri 13 Des 2026: "sejajar dengan tab", lalu
 * "ketika diklik nanti akan muncul pilihan melayang"). Menggantikan dua kotak Tahun dan Bulan. Yang dipilih ada di LP_PERIODE: "semua",
 * "2026", atau "2026-12".
 *
 * Dipanggil tiap data klien selesai dimuat, lalu sekali lagi saat Order Request (fetch terpisah) tiba. Pilihan yang aktif dipertahankan selama
 * datanya masih ada; staf yang berganti klien mulai lagi dari "Semua periode".
 */
function lpSetupFilterPeriode(data){
  var berganti = !!window.LP_KLIEN_DATA_RAW && lpKunciKlien_(window.LP_KLIEN_DATA_RAW) !== lpKunciKlien_(data);
  if(berganti) window.LP_ORDERAN = null;   // bulan milik klien sebelumnya tidak ikut ditawarkan
  window.LP_KLIEN_DATA_RAW = data;
  var ada = {};   // { 2026: { 12: true, 11: true } }
  function catat(x){
    var t = x ? Number(x.tahun) : 0;
    if(t) (ada[t] = ada[t] || {})[Number(x.bulan)] = true;
  }
  (data.orders || []).forEach(catat);
  (data.invoices || []).forEach(catat);
  (data.shipments || []).forEach(catat);
  (window.LP_ORDERAN || []).forEach(function(g){ catat(lpPeriodeOrderRequest_(g)); });
  window.LP_PERIODE_BERDATA = ada;

  var p = lpPeriodeAktif_();
  if(berganti || !ada[p.tahun] || (p.bulan && !ada[p.tahun][p.bulan])) window.LP_PERIODE = "semua";
  lpTampilkanPeriode_();
}

/** Penanda klien yang datanya sedang tampil. Nama ikut dipakai: klien biasa datang tanpa id, dan satu peramban bisa dipakai dua akun bergantian. */
function lpKunciKlien_(data){ return (data.klienIdAktif || "") + "|" + (data.klienNama || ""); }

/** Periode yang sedang dipilih, sebagai teks; kosong = tidak disaring. */
function lpPeriodeAktif_(){
  var p = (window.LP_PERIODE && window.LP_PERIODE !== "semua" ? window.LP_PERIODE : "").split("-");
  return { tahun: p[0] || "", bulan: p[1] || "" };
}
function lpCocokPeriode_(tahun, bulan){
  var p = lpPeriodeAktif_();
  return (!p.tahun || String(tahun) === p.tahun) && (!p.bulan || String(bulan) === p.bulan);
}
/** "Oktober 2026" / "2026"; kosong = tidak disaring. */
function lpNamaPeriode_(){
  var p = lpPeriodeAktif_();
  return (p.bulan ? RJD_BULAN_NAMA[p.bulan - 1] + " " : "") + p.tahun;
}
/** " di Oktober 2026". Dipakai daftar yang kosong dan jumlah tunggakan: keduanya hanya benar untuk periode itu. */
function lpDiPeriode_(){ var n = lpNamaPeriode_(); return n ? " di " + n : ""; }

/**
 * Samakan tombol dan kartu pilihannya dengan data dan periode yang sedang dipilih. Profil tidak bertanggal: di sana tombolnya DIMATIKAN di tempat,
 * bukan dihilangkan -- kalau hilang, kelima tab melebar dan bergeser dari bawah kursor tiap kali Profil dibuka. Klien tanpa data bertanggal tidak
 * melihat tombol ini sama sekali.
 */
function lpTampilkanPeriode_(){
  var wrap = document.getElementById("lp-filter-periode");
  if(!wrap) return;
  if(!document.getElementById("lp-periode-tombol")) lpPasangPeriode_(wrap);
  var tombol = document.getElementById("lp-periode-tombol"), kartu = document.getElementById("lp-periode-kartu");
  var tab = document.querySelector(".lp-detail-tab.active"), diProfil = !!tab && tab.dataset.section === "profil";
  var ada = window.LP_PERIODE_BERDATA || {}, tahunan = Object.keys(ada).sort().reverse(), p = lpPeriodeAktif_(), nama = lpNamaPeriode_() || "Semua periode";
  wrap.style.display = tahunan.length ? "" : "none";
  tombol.disabled = diProfil;
  tombol.title = diProfil ? "Periode tidak berlaku di tab Profil" : "";
  tombol.classList.toggle("aktif", !!p.tahun);
  tombol.setAttribute("aria-label", "Periode: " + nama);
  tombol.querySelector(".lp-periode-nama").textContent = nama;
  // di HP tombolnya bulat: gambar kalender, atau singkatan periodenya
  tombol.querySelector(".lp-periode-singkat").innerHTML = p.bulan ? "<b>" + RJD_BULAN_NAMA[p.bulan - 1].slice(0, 3) + "</b>" + p.tahun : "<b>" + p.tahun + "</b>";

  function opsi(nilai, teks, kosong, sebut){
    return '<button aria-pressed="' + ((window.LP_PERIODE || "semua") === nilai) + '" data-periode="' + nilai + '"' + (kosong ? " disabled" : "") +
      (sebut ? ' aria-label="' + sebut + '"' : "") + ' type="button">' + teks + "</button>";
  }
  kartu.innerHTML = opsi("semua", "Semua periode") + tahunan.map(function(t){
    // satu tahun saja: "Setahun" sama dengan "Semua periode", jadi tidak ditawarkan
    return '<div class="lp-periode-tahun"><span>' + t + "</span>" + (tahunan.length > 1 ? opsi(t, "Setahun", false, "Semua " + t) : "") + "</div>" +
      '<div class="lp-periode-bulan">' + RJD_BULAN_NAMA.map(function(n, i){ return opsi(t + "-" + (i + 1), n.slice(0, 3), !ada[t][i + 1], n + " " + t); }).join("") + "</div>";
  }).join("");
}

/** Sekali saja: isi #lp-filter-periode dari template (tulisan "Periode" dan dua kotak lama) diganti tombol + kartu pilihan. */
function lpPasangPeriode_(wrap){
  wrap.innerHTML =
    '<button aria-controls="lp-periode-kartu" aria-expanded="false" id="lp-periode-tombol" type="button">' +
      '<svg aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewBox="0 0 24 24">' +
        '<rect height="17" rx="2.5" width="18" x="3" y="4.5"></rect><path d="M3 10h18M8 2.5v4M16 2.5v4"></path></svg>' +
      '<span class="lp-periode-nama"></span><span aria-hidden="true" class="lp-periode-singkat"></span></button>' +
    '<div aria-label="Pilih periode" class="hidden" id="lp-periode-kartu" role="group"></div>';
  var tombol = wrap.firstChild, kartu = wrap.lastChild;
  function buka(ya){
    wrap.classList.toggle("buka", ya);
    kartu.classList.toggle("hidden", !ya);
    tombol.setAttribute("aria-expanded", String(ya));
  }
  wrap.onclick = function(e){
    var pilihan = e.target.closest("[data-periode]");
    if(tombol.contains(e.target)) buka(!wrap.classList.contains("buka"));
    else if(pilihan){
      window.LP_PERIODE = pilihan.dataset.periode;
      buka(false);
      tombol.focus({ preventScroll: true });
      lpApplyFilterPeriode();
      if(typeof lpKeAwalTab_ === "function") lpKeAwalTab_();   // kotaknya ikut melekat: periode bisa diganti dari tengah daftar yang lalu memendek
    }
    else if(e.target === wrap) buka(false);   // alas sehalaman di belakang kartu (CSS ::after): ketukan di luar hanya menutup, tidak ikut membuka order di bawahnya
  };
  wrap.addEventListener("focusout", function(e){ if(e.relatedTarget && !wrap.contains(e.relatedTarget)) buka(false); });
  wrap.addEventListener("keydown", function(e){
    if(e.key !== "Escape" || !wrap.classList.contains("buka")) return;
    buka(false);
    tombol.focus({ preventScroll: true });
  });
}

/**
 * Ambil {tahun, bulan} dari 1 order request. Backend nggak mengirim tahun/bulan
 * untuk data ini (beda dengan orders/invoices/shipments), jadi diturunkan di sini
 * dari "Waktu Diajukan" -- itu tanggal yang paling masuk akal buat menyaring
 * "order yang diajukan bulan X".
 */
function lpPeriodeOrderRequest_(g){
  var raw = g && g.waktuDiajukan;
  if(!raw) return { tahun: null, bulan: null };
  var d = new Date(raw);
  if(isNaN(d.getTime())) return { tahun: null, bulan: null };
  return { tahun: d.getFullYear(), bulan: d.getMonth() + 1 };
}

/** Salinan data klien yang order, tagihan, dan kirimannya tinggal yang cocok dengan periode yang sedang dipilih. */
function lpSaringPeriode_(data){
  function cocok(x){ return lpCocokPeriode_(x.tahun, x.bulan); }
  return Object.assign({}, data, {
    orders: (data.orders || []).filter(cocok),
    invoices: (data.invoices || []).filter(cocok),
    shipments: (data.shipments || []).filter(cocok)
  });
}

/** Terapkan periode ke SEMUA sub-tab sekaligus, dari data mentah di memori. */
function lpApplyFilterPeriode(){
  if(!window.LP_KLIEN_DATA_RAW) return;
  lpRenderKlienData(lpSaringPeriode_(window.LP_KLIEN_DATA_RAW), { tetap: true, tanpaAmbil: true });
  lpTampilkanOrderan_();
  lpTampilkanPeriode_();
}

/**
 * Daftar tab Orderan menurut tombol status DAN periode yang sedang dipilih. Satu-satunya jalan menggambarnya: dulu tiga pemanggil menyaring
 * sendiri-sendiri, jadi tombol status mengabaikan periode dan jawaban server yang tiba belakangan menampilkan semuanya lagi.
 */
function lpTampilkanOrderan_(){
  if(!window.LP_ORDERAN) return;   // masih dimuat, atau gagal: kabarnya dibiarkan, bukan ditimpa "tidak ada order"
  var tombol = document.querySelector("#lp-orderan-toggles .lp-toggle.active");
  renderOrderanList(window.LP_ORDERAN.filter(function(g){
    var p = lpPeriodeOrderRequest_(g);
    return lpCocokPeriode_(p.tahun, p.bulan);
  }), tombol ? tombol.dataset.filter : "semua");
}

/** Order yang baru diajukan harus langsung terlihat, bukan tersembunyi di balik bulan atau tombol status yang sedang menyaring. */
function lpLepasSaringanOrderan_(){
  var semua = document.querySelector("#lp-orderan-toggles .lp-toggle[data-filter='semua']");
  if(semua) semua.click();
  if(!lpPeriodeAktif_().tahun) return;
  window.LP_PERIODE = "semua";
  lpApplyFilterPeriode();
}

/** Tulisan "5 order" / "2 order pending" di kiri tombol Ajukan Order Baru (hanya tampil di HP). Kosong selama daftarnya belum ada. */
function lpJumlahOrder_(teks){
  var el = document.getElementById("lp-orderan-jumlah");
  if(el) el.textContent = teks;
}

function lpRenderKlienData(data, opsi){
  document.getElementById("lp-nama-klien").textContent = data.klienNama;

  // Sembunyikan TAB "Tagihan" kalau role tidak berhak lihat invoice.
  // Default true (tampil) supaya alur klien normal (yang tidak kirim field ini) tidak berubah.
  const bisaLihatInvoice = data.bisaLihatInvoice !== false;
  const tabTagihan = document.getElementById("lp-tab-tagihan");
  if(tabTagihan){
    tabTagihan.style.display = bisaLihatInvoice ? "" : "none";
  }

  // Klien yang baru dibuka mulai dari tab "Produksi" dan tombol saringan bawaan. opsi.tetap = klien yang sama digambar ulang (Refresh, periode
  // berganti): tab dan tombol saringan yang sedang dipakai dipertahankan. opsi.tanpaAmbil = hanya periode yang berganti: Profil & Orderan tidak
  // diambil ulang dari server -- dulu diambil, dan isian Profil yang belum disimpan tertimpa begitu orang mengganti bulan.
  const tetap = !!(opsi && opsi.tetap);
  if(!tetap || (!bisaLihatInvoice && tabTagihan && tabTagihan.classList.contains("active"))) switchSectionTab("produksi");
  const saringan = function(id, bawaan){
    const b = tetap && document.querySelector("#" + id + " .lp-toggle.active");
    return b ? b.dataset.filter : bawaan;
  };

  window.LP_ROLE = data.role || "klien";
  window.LP_ORDERS = data.orders || [];
  window.LP_TAHAP_PRODUKSI = data.tahapProduksi || [];
  renderOrderList(window.LP_ORDERS, saringan("lp-order-toggles", "aktif"));

  window.LP_INVOICES = data.invoices || [];
  renderInvoices(window.LP_INVOICES, saringan("lp-invoice-toggles", "semua"));
  window.LP_SHIPMENTS = data.shipments || [];
  renderShipments(window.LP_SHIPMENTS, saringan("lp-shipment-toggles", "semua"));
  if(opsi && opsi.tanpaAmbil) return;
  window.LP_KLIEN_KINI = lpKunciKlien_(data);

  // Profil & Orderan -- FETCH TERPISAH (bukan bagian dari payload dashboard/tracking
  // utama), sama pola kayak dbRenderOrderMasuk() di Dashboard. idKlien dikirim
  // cuma kalau role internal (staff milih klien lewat dropdown) -- klien biasa
  // nggak perlu kirim apa-apa, di-resolve otomatis dari email login-nya sendiri.
  lpFetchProfilDanOrderan(data.role === "internal" ? data.klienIdAktif : null);
  if(tetap) return;

  // Reset toggle visual ke pilihan default ("Aktif" utk order, "Semua" utk pengiriman/invoice)
  // -- perlu di-reset manual soalnya toggle sebelumnya (dari klien lain) bisa aja masih
  // ke-mark "active" di DOM walau datanya udah keganti.
  document.querySelectorAll("#lp-order-toggles .lp-toggle").forEach(function(b){
    b.classList.toggle("active", b.dataset.filter === "aktif");
  });
  document.querySelectorAll("#lp-shipment-toggles .lp-toggle, #lp-invoice-toggles .lp-toggle, #lp-orderan-toggles .lp-toggle").forEach(function(b){
    b.classList.toggle("active", b.dataset.filter === "semua");
  });
}

/**
 * Fetch data Profil Klien + riwayat Orderan (Order Request) -- TERPISAH dari
 * payload dashboard/tracking utama, sama pola kayak dbRenderOrderMasuk() di
 * Dashboard. idKlienUntukFetch cuma diisi kalau staff (mode internal) --
 * klien biasa cukup kirim idToken, backend resolve idKlien-nya sendiri.
 */
/**
 * Helper universal buat ambil API URL & token login yang benar, APAPUN
 * branch yang lagi aktif (Portal Klien pakai LP_API_URL/LP_ID_TOKEN, Dashboard
 * pakai DB_API_URL/DB_ID_TOKEN -- dua-duanya CUMA didefinisikan di dalam
 * <script> branch masing-masing, BUKAN di area global ini). Fungsi kayak
 * lpFetchProfilDanOrderan() dipanggil dari KEDUA branch (lewat lpRenderKlienData
 * yang shared), jadi WAJIB pakai helper ini, JANGAN pernah refer ke
 * LP_API_URL/DB_API_URL langsung dari fungsi di area global ini -- bakal
 * ReferenceError begitu jalan di branch yang variabelnya nggak ada.
 */
function lpApiUrlUniversal_(){
  if (typeof DB_API_URL !== "undefined") return DB_API_URL;
  if (typeof LP_API_URL !== "undefined") return LP_API_URL;
  if (typeof OF_API_URL !== "undefined") return OF_API_URL;
  return null;
}
function lpIdTokenUniversal_(){
  // Tiap cabang punya nama variabel token sendiri: DB_ (dashboard), LP_
  // (tracking/portal), OF_ (halaman Form Order). SEMUANYA harus dijaga
  // `typeof` -- versi lama mengakses LP_ID_TOKEN tanpa penjagaan, sehingga di
  // halaman Form Order (yang tidak punya LP_) fungsi ini melempar
  // ReferenceError sebelum sempat memanggil server. Akibatnya daftar artikel
  // tersimpan tidak pernah termuat & selektornya tetap tersembunyi.
  if (typeof DB_ID_TOKEN !== "undefined") return DB_ID_TOKEN;
  if (typeof LP_ID_TOKEN !== "undefined") return LP_ID_TOKEN;
  if (typeof OF_ID_TOKEN !== "undefined") return OF_ID_TOKEN;
  return null;
}

function lpFetchProfilDanOrderan(idKlienUntukFetch){
  const apiUrl = lpApiUrlUniversal_();
  const idToken = lpIdTokenUniversal_();
  const bodyIdKlien = idKlienUntukFetch ? { idKlien: idKlienUntukFetch } : {};
  const elProfil = document.getElementById("lp-profil-form"), elOrderan = document.getElementById("lp-orderan-list");
  const kabar = function(el, teks){
    el.innerHTML = '<p class="lp-kabar">' + rjdEscapeHtml_(teks) + '</p>';
    if(el === elOrderan) lpJumlahOrder_("");
  };

  // Pertama kali, atau staf berganti klien: isi klien sebelumnya tidak boleh tertinggal di layar selama jawaban barunya belum tiba.
  if(window.LP_KLIEN_DIMUAT !== window.LP_KLIEN_KINI){
    window.LP_KLIEN_DIMUAT = window.LP_KLIEN_KINI;
    window.LP_ORDERAN = null;   // belum diketahui, bukan "tidak ada"
    window.LP_PROFIL_KOTOR = window.LP_PROFIL_TERSIMPAN = false;
    // Di sini juga, bukan hanya saat profilnya tiba: order yang diajukan staf tercatat atas nama id ini, dan sebelum profil klien yang baru tiba
    // (atau kalau gagal dimuat) isinya masih klien sebelumnya.
    window.LP_PROFIL_ID_KLIEN_SAAT_INI = idKlienUntukFetch || "";
    kabar(elProfil, "Memuat profil...");
    kabar(elOrderan, "Memuat riwayat order...");
  }
  // Hanya jawaban permintaan TERAKHIR yang dipakai: yang lebih lama bisa milik klien yang sudah ditinggalkan, atau profil sebelum disimpan.
  const urut = window.LP_MUAT_KE = (window.LP_MUAT_KE || 0) + 1;
  const basi = function(){ return window.LP_MUAT_KE !== urut; };
  const profilGagal = function(sebab){
    kabar(elProfil, (window.LP_PROFIL_TERSIMPAN ? "Perubahan tersimpan, tapi profil" : "Profil") + " gagal dimuat. " + sebab);
    window.LP_PROFIL_TERSIMPAN = false;
  };

  fetch(apiUrl, {
    method: "POST",
    body: JSON.stringify(Object.assign({ idToken: idToken, action: "getProfilKlien" }, bodyIdKlien))
  })
  .then(function(r){ return r.json(); })
  .then(function(data){
    if(basi() || window.LP_PROFIL_KOTOR) return;   // Refresh tidak menimpa isian yang belum disimpan
    if(data.success) renderProfil(data.data);
    else profilGagal(data.error || "Tekan tombol Refresh di atas.");
  })
  .catch(function(){ if(!basi() && !window.LP_PROFIL_KOTOR) profilGagal("Periksa sambungan, lalu tekan tombol Refresh di atas."); });

  fetch(apiUrl, {
    method: "POST",
    body: JSON.stringify(Object.assign({ idToken: idToken, action: "getOrderRequestsForKlien" }, bodyIdKlien))
  })
  .then(function(r){ return r.json(); })
  .then(function(data){
    if(basi()) return;
    if(data.success){
      window.LP_ORDERAN = data.daftar || [];
      // Order Request baru saja tersedia -> bulan yang cuma ada di data ini ikut ditawarkan. Pilihan yang sedang aktif dipertahankan, kecuali
      // bulannya sudah tidak punya data sama sekali (order itu dihapus admin): kembali ke semua periode, di keempat daftar.
      const periode = window.LP_PERIODE;
      if(window.LP_KLIEN_DATA_RAW) lpSetupFilterPeriode(window.LP_KLIEN_DATA_RAW);
      if(window.LP_PERIODE === periode) lpTampilkanOrderan_();
      else lpApplyFilterPeriode();
    } else kabar(elOrderan, data.error || "Gagal memuat riwayat order.");
  })
  .catch(function(){ if(!basi()) kabar(elOrderan, "Gagal menghubungi server."); });
}

/**
 * Tab Profil (ditata ulang 13 Des 2026): satu lembar, kiri judul bagian dan gunanya, kanan isiannya. Namanya tampil sebagai label jahit -- bukan
 * kotak isian yang dimatikan -- karena memang bukan isian. ID elemennya tetap yang lama: dibaca lpSimpanProfil dan fungsi-fungsi di bawahnya.
 *
 * SEMUA nilai lewat rjdEscapeHtml_: alamat, kontak, telepon, dan email diketik klien lalu dibuka staf di mode internal. Dulu ditulis mentah,
 * jadi tanda kutip di alamat memotong isiannya, dan markup yang ditulis klien berjalan di sesi staf.
 */
function renderProfil(p){
  window.LP_PROFIL_ID_KLIEN_SAAT_INI = p.id;
  window.LP_PROFIL_KOTOR = false;
  const bagian = function(judul, ket, isi, kelas){
    return '<div class="lp-prf-bagian"><div class="lp-prf-judul"><h3>' + judul + '</h3><p>' + ket + '</p></div>' +
      '<div class="lp-prf-isi' + (kelas ? " " + kelas : "") + '">' + isi + '</div></div>';
  };
  const medan = function(id, label, nilai, atribut){
    return '<label class="lp-prf-medan">' + label + '<input id="' + id + '" value="' + rjdEscapeHtml_(nilai || "") + '" ' + atribut + '/></label>';
  };
  // Email 2 dan 3 tersembunyi sampai dibutuhkan; tombol tambahnya selalu milik slot berikutnya yang masih kosong.
  const ada2 = !!String(p.email2 || "").trim(), ada3 = !!String(p.email3 || "").trim();
  const slot = function(n, ada, nilai){
    return '<div id="lp-profil-email' + n + '-wrap" class="' + (ada ? "" : "hidden") + '">' + medan("lp-profil-email" + n, "Email " + n, nilai, 'type="email"') + '</div>';
  };
  const tambah = function(n, tampil){
    return '<button class="lp-prf-tambah' + (tampil ? "" : " hidden") + '" id="lp-profil-tambah-email' + n + '-btn" onclick="lpTampilkanEmailSlot(' + n + ')" type="button">+ Tambah email</button>';
  };

  const form = document.getElementById("lp-profil-form");
  form.innerHTML =
    '<div class="lp-prf">' +
      '<div class="lp-prf-kepala">' +
        '<div class="lp-prf-label">' + rjdEscapeHtml_(p.nama || "") + '</div>' +
        '<p>Nama ini tercantum di semua order, surat jalan, dan tagihan Anda. Kalau perlu diubah, hubungi admin RJD Apparel.</p>' +
      '</div>' +
      bagian("Kontak", "Orang dan alamat yang kami hubungi soal order dan kiriman.",
        '<label class="lp-prf-medan lp-prf-lebar">Alamat<textarea id="lp-profil-alamat" rows="2">' + rjdEscapeHtml_(p.alamat || "") + '</textarea></label>' +
        medan("lp-profil-kontak", "Nama kontak", p.kontakPerson, 'type="text"') +
        medan("lp-profil-telepon", "Telepon / WhatsApp", p.telepon, 'type="text" inputmode="tel"')) +
      bagian("Email untuk masuk", "Sampai tiga alamat, semuanya bisa dipakai masuk ke portal ini. Periksa ejaannya sebelum menyimpan.",
        medan("lp-profil-email", "Email 1", p.email, 'type="email"') + slot(2, ada2, p.email2) + slot(3, ada3, p.email3) +
        tambah(2, !ada2) + tambah(3, ada2 && !ada3)) +
      // Size chart DEFAULT klien: untuk klien yang ukurannya sama di semua artikel, jadi form order boleh dibiarkan kosong.
      bagian("Size chart default", "Ukuran yang berlaku untuk semua artikel Anda. Kalau ada artikel yang ukurannya berbeda, isi di form order artikel itu.",
        '<div class="of-matrix-wrap lp-prf-tabel"><table class="of-matrix of-sc-tabel">' +
          '<thead><tr><th class="of-th-warna">Bagian yang diukur</th>' +
            LP_SC_SIZE.map(function(sz){ return '<th class="of-th-size">' + sz + '</th>'; }).join("") +
            '<th></th></tr></thead>' +
          '<tbody id="lp-sc-daftar"></tbody>' +
        '</table></div>' +
        '<p class="lp-prf-kosong">Belum ada ukuran. Tambahkan satu baris untuk tiap bagian, misalnya lingkar dada atau panjang badan.</p>' +
        '<button class="lp-prf-tambah" onclick="lpTambahBarisSCKlien_()" type="button">+ Tambah ukuran</button>', "lp-prf-satu") +
      // Standar produksi: yang memegang dokumennya kliennya, jadi dia yang mengunggah -- sekali, lalu ikut di SPK setiap ordernya.
      bagian("Standar produksi", "Dokumen standar kerja, misalnya standar jahitan dan finishing. Cukup diunggah sekali, lalu ikut di surat perintah kerja setiap order.",
        '<div class="lp-prf-dokumen"><div id="lp-standar-daftar"></div>' +
          '<label class="lp-prf-medan"><span id="lp-standar-lbl-file"></span>' +
          '<input accept="image/*,application/pdf" id="lp-standar-file" multiple="multiple" type="file"/></label></div>' +
        '<label class="lp-prf-medan">Ringkasan singkat (opsional)' +
          '<textarea id="lp-standar-catatan" placeholder="Ikut tercetak di surat perintah kerja" rows="4">' + rjdEscapeHtml_(p.standarCatatan || "") + '</textarea></label>') +
      '<div class="lp-prf-simpan"><span id="lp-profil-status" role="status"></span>' +
        '<button id="lp-profil-simpan-btn" onclick="lpSimpanProfil()" type="button">Simpan perubahan</button></div>' +
    '</div>';
  lpRenderStandarDaftar_(p.standarUrl);
  lpRenderSCKlien_(p.sizeChartDefault);

  // Simpan menggambar ulang lembar ini, jadi kabar berhasilnya ditulis di lembar yang baru.
  if(window.LP_PROFIL_TERSIMPAN){
    window.LP_PROFIL_TERSIMPAN = false;
    lpStatusProfil_("Perubahan tersimpan.", "beres");
    lpFokusSimpan_();
    const kabar = document.getElementById("lp-profil-status");   // milik lembar ini: disimpan lagi dalam lima detik = lembar baru, kabarnya tidak ikut terhapus
    setTimeout(function(){ if(kabar.isConnected && !window.LP_PROFIL_KOTOR) lpStatusProfil_("", ""); }, 5000);
  }
  if(!form.dataset.pantau){
    form.dataset.pantau = "1";
    form.addEventListener("input", lpProfilBerubah_);
    form.addEventListener("change", lpProfilBerubah_);
    form.addEventListener("click", function(e){ if(e.target.closest(".of-warna-remove, .lp-standar-hapus")) lpProfilBerubah_(); });
  }
}

/** Baris kabar di sebelah tombol simpan, melekat di dasar layar selama ada isinya. jenis: "ubah", "gagal", "beres", atau kosong. */
function lpStatusProfil_(teks, jenis){
  const el = document.getElementById("lp-profil-status");
  if(!el) return;
  if(el.textContent !== teks) el.textContent = teks;   // dipanggil tiap ketikan: kalimat yang sama tidak dibacakan ulang oleh pembaca layar
  el.parentNode.className = "lp-prf-simpan" + (jenis ? " " + jenis : "");
}
function lpProfilBerubah_(){
  window.LP_PROFIL_KOTOR = true;
  lpStatusProfil_("Ada perubahan yang belum disimpan.", "ubah");
}
/** Tombol Simpan dimatikan, lalu lembarnya diganti, jadi fokus papan ketik jatuh ke halaman. Dikembalikan kalau orangnya belum pindah ke tempat lain. */
function lpFokusSimpan_(){
  const btn = document.getElementById("lp-profil-simpan-btn");
  if(btn && (!document.activeElement || document.activeElement === document.body)) btn.focus({ preventScroll: true });
}

/**
 * Editor size chart default klien. Kolom size-nya TETAP (XS..5XL) karena di
 * tingkat klien belum diketahui artikel mana yang akan dipakai -- beda dengan
 * di form order, yang kolomnya mengikuti size aktif item itu.
 */
const LP_SC_SIZE = ["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL"];

function lpTambahBarisSCKlien_(prefill){
  const wadah = document.getElementById("lp-sc-daftar");
  if(!wadah) return;
  const b = document.createElement("tr");
  b.className = "of-sc-baris";
  b.innerHTML =
    '<td class="of-td-sc-nama"><input aria-label="Bagian yang diukur" class="of-f-sc-nama" placeholder="Lingkar dada" type="text"/></td>' +
    LP_SC_SIZE.map(function(sz){
      return '<td class="of-td-sc-nilai"><input aria-label="Ukuran ' + sz + '" class="of-f-sc-nilai" data-size="' + sz + '" placeholder="-" type="text"/></td>';
    }).join("") +
    '<td class="of-td-aksi"><button aria-label="Hapus baris ini" class="of-warna-remove" onclick="this.closest(\'.of-sc-baris\').remove()" title="Hapus baris ini" type="button">&#10005;</button></td>';
  wadah.appendChild(b);
  if(!prefill) b.querySelector(".of-f-sc-nama").focus();
  else {
    b.querySelector(".of-f-sc-nama").value = prefill.nama || "";
    b.querySelectorAll(".of-f-sc-nilai").forEach(function(inp){
      const v = (prefill.perSize || {})[inp.dataset.size];
      if(v != null) inp.value = v;
    });
  }
}

function lpRenderSCKlien_(daftar){
  const w = document.getElementById("lp-sc-daftar");
  if(!w) return;
  w.innerHTML = "";
  (daftar || []).forEach(function(x){ lpTambahBarisSCKlien_(x); });
}

function lpBacaSCKlien_(){
  const w = document.getElementById("lp-sc-daftar");
  if(!w) return [];
  return Array.prototype.slice.call(w.querySelectorAll(".of-sc-baris"))
    .map(function(b){
      const perSize = {};
      b.querySelectorAll(".of-f-sc-nilai").forEach(function(inp){
        const v = (inp.value || "").trim();
        if(v) perSize[inp.dataset.size] = v;
      });
      return { nama: (b.querySelector(".of-f-sc-nama").value || "").trim(), perSize: perSize };
    })
    .filter(function(x){ return x.nama && Object.keys(x.perSize).length; });
}

/** Daftar dokumen standar tersimpan, tiap dokumen bisa dilepas satuan. Tautannya datang dari isian klien: hanya http(s) yang bisa diklik. */
function lpRenderStandarDaftar_(urlGabungan){
  const wadah = document.getElementById("lp-standar-daftar");
  if(!wadah) return;
  const urls = String(urlGabungan || "").split(";").map(function(u){ return u.trim(); }).filter(Boolean);
  if(!urls.length){ wadah.innerHTML = ""; lpPerbaruiLabelStandar_(); return; }
  wadah.innerHTML = '<div class="lp-prf-medan">Dokumen tersimpan</div>' +
    urls.map(function(u, i){
      const href = rjdHrefAman_(u), nama = "Dokumen " + (i + 1);
      return '<div class="lp-standar-item" data-url="' + rjdEscapeHtml_(u) + '">' +
        (href ? '<a' + href + ' rel="noopener" target="_blank">' + nama + '</a>' : '<span>' + nama + '</span>') +
        '<button class="lp-standar-hapus" onclick="lpHapusStandar(this)" type="button">Lepas</button>' +
      '</div>';
    }).join("");
  lpPerbaruiLabelStandar_();
}

/** Lepas 1 dokumen (file di Drive TIDAK dihapus -- cuma tautannya dilepas). */
function lpHapusStandar(btn){
  const item = btn.closest(".lp-standar-item");
  if(item) item.remove();
  const wadah = document.getElementById("lp-standar-daftar");
  if(wadah && !wadah.querySelectorAll(".lp-standar-item").length) wadah.innerHTML = "";
  lpPerbaruiLabelStandar_();
}

function lpPerbaruiLabelStandar_(){
  const lbl = document.getElementById("lp-standar-lbl-file");
  if(!lbl) return;
  const ada = document.querySelectorAll("#lp-standar-daftar .lp-standar-item").length;
  lbl.textContent = ada
    ? "Tambah dokumen (yang tersimpan tetap ada)"
    : "Unggah dokumen (PDF atau gambar, boleh lebih dari satu)";
}

function lpTampilkanEmailSlot(nomor){
  document.getElementById("lp-profil-email" + nomor + "-wrap").classList.remove("hidden");
  document.getElementById("lp-profil-tambah-email" + nomor + "-btn").classList.add("hidden");
  if(nomor === 2){
    const btn3 = document.getElementById("lp-profil-tambah-email3-btn");
    if(btn3) btn3.classList.remove("hidden");
  }
  document.getElementById("lp-profil-email" + nomor).focus();
}

async function lpSimpanProfil(){
  const btn = document.getElementById("lp-profil-simpan-btn");
  // Selama menyimpan isiannya terkunci: sesudah berhasil lembarnya digambar ulang dari server, dan ketikan di sela itu akan hilang.
  const kunci = function(ya){
    btn.disabled = ya;
    document.querySelectorAll("#lp-profil-form .lp-prf-bagian").forEach(function(b){ b.inert = ya; });
  };
  const gagal = function(teks){ if(btn.isConnected){ kunci(false); lpStatusProfil_(teks, "gagal"); lpFokusSimpan_(); } };   // tidak terpasang lagi = staf sudah pindah klien
  kunci(true);
  window.LP_PROFIL_KOTOR = true;   // Refresh di sela menyimpan tidak mengganti lembarnya
  lpStatusProfil_("Menyimpan...", "ubah");

  // Dokumen standar dibaca jadi base64 dulu -- makanya fungsi ini async.
  // Dikirim TERPISAH dari daftar yang dipertahankan supaya klien bisa
  // menghapus 1 dokumen tanpa mengunggah ulang sisanya.
  let standarFileList = [];
  try {
    const fEl = document.getElementById("lp-standar-file");
    standarFileList = await ofBacaBanyakFileSebagaiBase64_(fEl ? fEl.files : null);
  } catch(errFile) {
    gagal("Gagal membaca berkas: " + (errFile.message || errFile));
    return;
  }

  const payload = {
    alamat: document.getElementById("lp-profil-alamat").value.trim(),
    kontakPerson: document.getElementById("lp-profil-kontak").value.trim(),
    telepon: document.getElementById("lp-profil-telepon").value.trim(),
    email: document.getElementById("lp-profil-email").value.trim()
  };
  const email2El = document.getElementById("lp-profil-email2");
  if(email2El) payload.email2 = email2El.value.trim(); // cuma dikirim kalau field-nya lagi ditampilkan
  const email3El = document.getElementById("lp-profil-email3");
  if(email3El) payload.email3 = email3El.value.trim();

  const catStdEl = document.getElementById("lp-standar-catatan");
  if(catStdEl) payload.standarCatatan = catStdEl.value.trim();
  payload.standarFileList = standarFileList;
  payload.sizeChartDefault = lpBacaSCKlien_();
  payload.standarUrlDipertahankan = Array.prototype.slice
    .call(document.querySelectorAll("#lp-standar-daftar .lp-standar-item"))
    .map(function(el){ return el.dataset.url || ""; })
    .filter(Boolean)
    .join("; ");

  const body = { idToken: lpIdTokenUniversal_(), action: "updateProfilKlien", payload: payload };
  if(window.LP_ROLE === "internal" && window.LP_PROFIL_ID_KLIEN_SAAT_INI){
    body.idKlien = window.LP_PROFIL_ID_KLIEN_SAAT_INI;
  }

  fetch(lpApiUrlUniversal_(), { method: "POST", body: JSON.stringify(body) })
    .then(function(r){ return r.json(); })
    .then(function(data){
      if(!data.success){ gagal(data.error || "Gagal menyimpan."); return; }
      if(!btn.isConnected) return;
      // Muat ulang profil supaya dokumen yang baru diunggah langsung muncul di daftar & input file kembali kosong (kalau tidak, menekan
      // Simpan dua kali akan mengunggah file yang sama untuk kedua kalinya). Isiannya tetap terkunci sampai lembar yang baru tergambar.
      window.LP_PROFIL_KOTOR = false;
      window.LP_PROFIL_TERSIMPAN = true;
      lpFetchProfilDanOrderan(window.LP_PROFIL_ID_KLIEN_SAAT_INI || null);
    })
    .catch(function(){ gagal("Gagal menghubungi server. Coba simpan lagi."); });
}

const LP_ORDERAN_STATUS_BADGE_CLASS = {
  "Pending": "lp-badge-dp",
  "Menunggu Verifikasi Klien Baru": "lp-badge-dp",
  "Disetujui": "lp-badge-lunas",
  "Ditolak": "lp-badge-belum",
  "Revisi Diminta": "lp-badge-dp"
};

/** Read-only -- riwayat Order Request klien (Form Order), TANPA aksi edit/approve/reject (itu wewenang admin lewat Dashboard). */

/* ============ BACA FILE & KUMPUL ITEM (dipakai BERSAMA) ============
   Dipindah dari cabang order ke blok global supaya modal "Ajukan Order Baru"
   di Portal Klien bisa ikut meng-upload Foto Desain. Tanpa ini, modal cuma
   bisa kirim teks -- padahal buat order BARU, foto desain itu penting.
   (Beda dengan modal Edit, di mana fotonya sudah ada di Drive dan tinggal
   dibawa maju oleh backend lewat pencocokan ID Baris.) */

/**
 * Baca 1 File jadi base64 (dipakai buat upload gambar desain & file lainnya).
 * Batas 8MB per file -- di atas itu ditolak di sisi browser (biar nggak
 * bikin payload POST kegedean / lemot upload-nya di koneksi klien).
 */
function ofBacaFileSebagaiBase64_(file){
  return new Promise(function(resolve, reject){
    if(!file){ resolve(null); return; }
    if(file.size > 8 * 1024 * 1024){
      reject(new Error("Ukuran file '" + file.name + "' terlalu besar (maks 8MB)."));
      return;
    }
    const reader = new FileReader();
    reader.onload = function(){
      const base64 = String(reader.result).split(",")[1] || "";
      resolve({ base64: base64, namaFile: file.name, mimeType: file.type });
    };
    reader.onerror = function(){ reject(new Error("Gagal membaca file '" + file.name + "'.")); };
    reader.readAsDataURL(file);
  });
}

/**
 * Baca BANYAK file sekaligus (dari <input multiple>) jadi array base64.
 * Dipakai buat Foto Desain (per item) & File Lainnya (level pengajuan) --
 * keduanya boleh pilih lebih dari 1 file.
 */
async function ofBacaBanyakFileSebagaiBase64_(fileList){
  const hasil = [];
  if(!fileList) return hasil;
  for(let i = 0; i < fileList.length; i++){
    const data = await ofBacaFileSebagaiBase64_(fileList[i]);
    if(data) hasil.push(data);
  }
  return hasil;
}

/**
 * Cek kartu ITEM yang isinya SETENGAH JADI, SEBELUM dikirim.
 *
 * Kenapa perlu: ofKumpulkanItemsAsync membuang baris warna yang Artikel atau
 * Warna-nya kosong (`if(!artikel || !warna) continue`). Itu benar sebagai
 * aturan, TAPI dilakukan DIAM-DIAM -- pengguna mengisi ukuran untuk 1 item,
 * lupa mengisi nama warnanya, menekan Kirim, dan item itu HILANG tanpa satu
 * pun pesan. Kejadian nyata: order 2 item (Koko Lengan Panjang & Pendek) cuma
 * 1 yang tersimpan.
 *
 * Kartu yang BENAR-BENAR KOSONG (tidak ada artikel, warna, maupun qty)
 * sengaja dilewati tanpa keluhan -- itu kartu sisa yang belum diisi, wajar
 * ada dan tidak perlu memblokir pengiriman.
 *
 * @return array pesan masalah. Kosong = aman dikirim.
 */
function ofCekItemBelumLengkap_(containerId){
  const wadah = containerId ? document.getElementById(containerId) : document;
  if(!wadah) return [];
  const masalah = [];

  Array.prototype.slice.call(wadah.querySelectorAll(".of-item-card")).forEach(function(card, i){
    const artikel = (card.querySelector(".of-f-artikel").value || "").trim();
    const bloks = Array.prototype.slice.call(card.querySelectorAll(".of-warna-blok"));

    let adaWarna = false, adaQty = false;
    bloks.forEach(function(b){
      const wn = (b.querySelector(".of-f-warna").value || "").trim();
      if(wn) adaWarna = true;
      b.querySelectorAll(".of-f-size").forEach(function(inp){
        if(Number(inp.value) > 0) adaQty = true;
      });
    });

    // Kartu kosong total -> abaikan, bukan masalah.
    if(!artikel && !adaWarna && !adaQty) return;

    const label = "ITEM #" + (i + 1) + (artikel ? ' "' + artikel + '"' : "");
    if(!artikel){ masalah.push(label + ": Artikel belum diisi"); return; }
    if(!bloks.length){ masalah.push(label + ": belum ada baris warna"); return; }
    if(!adaWarna){ masalah.push(label + ": nama Warna belum diisi"); return; }
    if(!adaQty){ masalah.push(label + ": jumlah (qty) ukuran belum diisi"); return; }

    // Ada warna terisi TAPI ada juga baris warna yang kosong -> baris itu akan
    // dibuang. Diberi tahu, bukan didiamkan.
    const kosong = bloks.filter(function(b){ return !(b.querySelector(".of-f-warna").value || "").trim(); });
    if(kosong.length){
      masalah.push(label + ": ada " + kosong.length + " baris warna tanpa nama -- isi namanya atau hapus barisnya");
    }
  });

  return masalah;
}

async function ofKumpulkanItemsAsync(containerId){
  const items = [];
  // containerId opsional -- kalau kosong, ambil semua .of-item-card di halaman
  // (perilaku lama halaman /p/order.html). Kalau diisi, dibatasi ke container
  // itu saja -- dipakai modal "Ajukan Order Baru" di Portal Klien, biar nggak
  // ikut menyapu item milik modal/halaman lain yang kebetulan ada di DOM.
  const wadah = containerId ? document.getElementById(containerId) : document;
  if(!wadah) return items;
  const cards = Array.prototype.slice.call(wadah.querySelectorAll(".of-item-card"));
  for(let i = 0; i < cards.length; i++){
    const card = cards[i];
    const brand = card.querySelector(".of-f-brand").value.trim();
    const artikel = card.querySelector(".of-f-artikel").value.trim();
    const style = card.querySelector(".of-f-style").value.trim();
    // .of-f-preset kini menyimpan MODE saja ("" = huruf, "Anak 0-12" = angka).
    // Daftar ukuran aktif dibaca dari centang lewat ofSizeAktif_.
    const presetAngka = !!OF_PRESET_ANGKA[card.querySelector(".of-f-preset").value];

    // Catatan & Foto Desain sekarang milik ITEM (style), bukan per warna --
    // dibaca SEKALI di sini lalu dipakai untuk SEMUA baris warna item ini.
    // Kolom di sheet tetap per baris, jadi format kiriman ke backend TIDAK
    // berubah sama sekali (1 baris = 1 warna) -- nol perubahan skema.
    const catatanItemNilai = (function(){
      const el = card.querySelector(".of-f-catatanitem");
      return el ? el.value.trim() : "";
    })();
    const fileItem = card.querySelector(".of-f-gambar");
    const gambarListItem = await ofBacaBanyakFileSebagaiBase64_(fileItem ? fileItem.files : null);

    // Foto lama yang MASIH tersisa di layar (yang dihapus klien sudah lenyap
    // dari DOM). Backend menggabungkannya dengan hasil upload baru -- itu yang
    // bikin foto bisa ditambah & dikurangi satuan, bukan ganti-semua.
    // Komposisi kain berlaku untuk SELURUH item -- dibaca sekali, disalin ke
    // semua baris warna oleh backend.
    const komposisiItem = ofBacaKomposisi_(card);
    const aksesorisItem = ofBacaAksesoris_(card);
    const sizeChartItem = ofBacaSizeChart_(card);

    const gambarLamaDipertahankan = Array.prototype.slice
      .call(card.querySelectorAll(".of-f-fotolama .of-foto-item"))
      .map(function(el){ return el.dataset.url || ""; })
      .filter(Boolean)
      .join("; ");

    // Tiap WARNA dalam item ini jadi 1 entry (brand/artikel/style diulang) --
    // format baris yang sudah diterima backend (1 baris = 1 warna).
    const warnaBloks = Array.prototype.slice.call(card.querySelectorAll(".of-warna-blok"));
    for(let j = 0; j < warnaBloks.length; j++){
      const blok = warnaBloks[j];
      const warna = blok.querySelector(".of-f-warna").value.trim();
      if(!artikel || !warna) continue; // divalidasi terpisah di bawah
      // Kode kain per slot -> [{slot, kode}]. Yang kosong tidak dikirim.
      const bahanWarna = Array.prototype.slice.call(blok.querySelectorAll(".of-f-kain"))
        .map(function(inp){ return { slot: inp.dataset.slot || "", kode: (inp.value || "").trim() }; })
        .filter(function(b){ return b.slot && b.kode; });

      // Kumpulkan qty per size.
      const sizeQty = {};
      const angkaParts = [];
      blok.querySelectorAll(".of-f-size").forEach(function(inp){
        const val = Number(inp.value);
        if(!(val > 0)) return;
        if(presetAngka){
          // Ukuran angka (1..12) -> nggak ada kolom di sheet, serialisasi ke
          // Detail All Size: "1:5; 2:10; ...". Backend approve mecah ini otomatis.
          angkaParts.push(inp.dataset.size + ":" + val);
        } else {
          sizeQty[inp.dataset.size] = val;
        }
      });

      items.push({
        // idBaris WAJIB dibawa buat mode EDIT: backend rewriteOrderRequest_
        // memakainya untuk mengenali baris LAMA, lalu membawa maju HARGA (diisi
        // admin, nggak pernah dikirim klien) dan URL FOTO lama kalau nggak ada
        // upload baru. Kalau hilang, tiap klien edit, harga & foto ikut terhapus.
        // Untuk order BARU nilainya kosong, jadi aman dipakai bersama.
        idBaris: blok.dataset.idbaris || "",
        brand: brand,
        artikel: artikel,
        style: style,
        warna: warna,
        bahan: bahanWarna,
        komposisiKain: komposisiItem,
        aksesoris: aksesorisItem,
        sizeChart: sizeChartItem,
        sizeQty: sizeQty,
        // 1 Des 2026: di mode HURUF, label lain milik baris ini (bukan milik preset mana pun -- lihat rjdIsiFormDariOrder_)
        // dikirim kembali UTUH. Dulu selalu "" -> menyimpan ulang order ber-label bebas menghapus ukurannya.
        detailAllSize: presetAngka ? angkaParts.join("; ") : (blok.dataset.detaillain || ""),
        catatanItem: catatanItemNilai,
        // harga cuma ada di Modal Proofing (staff). Dikirim apa adanya; backend
        // yang memutuskan menerimanya atau tidak berdasarkan status pengirim.
        harga: (function(){ var h = blok.querySelector(".of-f-harga"); return h ? h.value : undefined; })(),
        gambarDesainList: gambarListItem,
        gambarLamaDipertahankan: gambarLamaDipertahankan
      });
    }
  }
  return items;
}

/**
 * Ambil Target Tanggal Kirim dalam format ISO ("2026-08-22") buat <input type="date">.
 *
 * KENAPA ADA FALLBACK: backend ngirim DUA bentuk -- targetTanggalKirim (teks
 * Indonesia "22 Agustus 2026", buat tampilan) dan targetTanggalKirimIso (buat
 * input date). Tapi field ISO itu BARU. Kalau template ini dipasang duluan
 * sebelum backend-nya ter-deploy, field ISO undefined -> input date jadi KOSONG
 * dan tanggal yang sudah diisi klien kelihatan hilang.
 * Jadi frontend nerjemahin sendiri teks Indonesianya kalau ISO nggak ada --
 * halaman tetap benar apa pun urutan deploy-nya.
 */
var RJD_BULAN_INDO = ["januari","februari","maret","april","mei","juni","juli","agustus","september","oktober","november","desember"];
function rjdTanggalKeIso_(g){
  if(!g) return "";
  if(g.targetTanggalKirimIso) return g.targetTanggalKirimIso;

  var teks = String(g.targetTanggalKirim || "").trim();
  if(!teks) return "";

  // sudah ISO?
  var m = teks.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if(m) return m[1] + "-" + ("0"+m[2]).slice(-2) + "-" + ("0"+m[3]).slice(-2);

  // "22 Agustus 2026" / "22 Agu 2026"
  m = teks.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if(m){
    var nama = m[2].toLowerCase();
    for(var i=0;i<RJD_BULAN_INDO.length;i++){
      var b = RJD_BULAN_INDO[i];
      if(b === nama || b.slice(0,3) === nama.slice(0,3)){
        return m[3] + "-" + ("0"+(i+1)).slice(-2) + "-" + ("0"+m[1]).slice(-2);
      }
    }
  }

  // "22/08/2026" atau "22-08-2026"
  m = teks.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if(m) return m[3] + "-" + ("0"+m[2]).slice(-2) + "-" + ("0"+m[1]).slice(-2);

  return "";
}

/* ============ AUTO-GROW TEXTAREA (dipakai BERSAMA) ============
   WAJIB di blok global, BUKAN di cabang order. Fungsi ini dipanggil dari
   ofTambahItem/ofTambahWarna yang sekarang global -- kalau definisinya
   ketinggalan di cabang order, halaman tracking bakal kena
   "ReferenceError: rjdBindAutoGrowAll is not defined" pas modal Edit dibuka,
   dan render item BERHENTI di tengah jalan (forEach batal) -- gejalanya:
   cuma ITEM pertama yang muncul. Ini pernah kejadian, jangan diulang. */
/* Auto-grow textarea: tinggi kontainer mengikuti tinggi teks supaya area baca
   leluasa (nggak sempit/kecil terus). Dipasang ke:
   - textarea statis di form (di-bind saat DOMContentLoaded / setup)
   - textarea item dinamis (di-bind tiap ofTambahItem)
   Caranya: reset height ke auto lalu set ke scrollHeight tiap input. Ada
   tinggi minimum lewat CSS (min-height) biar nggak terlalu pendek pas kosong. */
function rjdAutoGrow(el){
  if(!el) return;
  el.style.height = "auto";
  el.style.height = (el.scrollHeight + 2) + "px";
}
function rjdBindAutoGrow(el){
  if(!el || el.dataset.autogrowBound) return;
  el.dataset.autogrowBound = "1";
  el.style.overflowY = "hidden";
  el.addEventListener("input", function(){ rjdAutoGrow(el); });
  // ukur sekali di awal (kalau sudah ada isinya, misal saat edit)
  requestAnimationFrame(function(){ rjdAutoGrow(el); });
}
function rjdBindAutoGrowAll(root){
  (root || document).querySelectorAll("textarea.rjd-autogrow").forEach(rjdBindAutoGrow);
}

/* ============ KOMPONEN FORM ORDER (dipakai BERSAMA) ============
   Dulu blok ini ada DI DALAM cabang <b:if> halaman order, jadi cuma bisa
   dipakai di /p/order.html. Dipindah ke blok GLOBAL supaya modal "Edit Order"
   di Portal Klien (cabang tracking) bisa pakai KOMPONEN YANG SAMA PERSIS --
   bukan tiruannya. Ini yang bikin form edit nggak akan pernah melenceng dari
   form order: satu kode, satu perilaku.
   CATATAN: class CSS-nya (.of-item-card, .of-warna-blok, dst) TETAP harus
   diduplikasi ke tiap cabang yang memakainya -- <b:if> mengisolasi CSS,
   bukan JS. */

// Preset ukuran form order. Key = label di dropdown, value = daftar size.
// "Anak 0-12" -> ukuran ANGKA anak (0..12; 0 = newborn). Angka ini TIDAK punya
// kolom di sheet (kolom baku cuma XS..5XL + All Size), jadi qty-nya diserialisasi
// ke kolom "Detail All Size" dengan format "0:qty; 1:qty; ..." (lihat
// OF_PRESET_ANGKA & ofKumpulkanItemsAsync). Backend approveOrderRequest_ sudah
// bisa mecah format itu jadi baris Detail PO otomatis -- jadi NOL perubahan backend.
// Preset = PINTASAN, bukan kurungan. Sejak ukuran bisa dicentang satu-satu,
// preset cuma mengisi centangnya -- kombinasi apa pun tetap bisa dibuat manual.
// S-L & S-2XL dihapus (jarang dipakai); S-3XL ditambahkan.
// Order LAMA yang memakai S-L/S-2XL tetap terbaca: saat diedit, centangnya
// diisi dari size yang BENAR-BENAR dipakai, bukan dari nama presetnya.
const OF_SIZE_PRESET = {
  "All Size": ["All Size"],
  "S-XL": ["S", "M", "L", "XL"],
  "S-3XL": ["S", "M", "L", "XL", "2XL", "3XL"],
  "XS-5XL": ["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL"],
  "Anak 0-12": ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
  // 1 Des 2026 (Femri): baju anak ber-size RENTANG umur. Akhiran " th" disengaja -- "5-6" / "7-8" / "9-10" / "11-12" polos mirip
  // tanggal dan berisiko diubah Sheets saat ditulis ke kolom Size (kejadian serupa: "28:10" jadi jam, "2026 09" jadi tanggal).
  // Jalurnya sama dengan Anak 0-12: Detail All Size "5-6 th:40; 7-8 th:50; ...", dipecah server jadi baris Detail PO per label.
  "Anak 5-15+": ["5-6 th", "7-8 th", "9-10 th", "11-12 th", "13-14 th", "15+ th"]
};
// Ukuran huruf yang bisa dicentang satu-satu (punya kolom sendiri di sheet).
// Satuan dibatasi pilihan supaya penjumlahan lintas order tetap bisa dipercaya.
// Kalau ada satuan yang belum ada di sini, tambahkan di daftar ini saja --
// otomatis muncul di ketiga tempat (komposisi kain, aksesoris, kain dari klien).
const OF_SATUAN_KAIN = ["yds", "m", "cm", "roll", "kg", "pcs"];
const OF_SATUAN_AKSESORIS = ["pcs", "lusin", "gross", "m", "cm", "roll", "kg", "set"];

/**
 * Set nilai satuan pada <select>. Kalau nilai lamanya TIDAK ADA di daftar
 * (mis. order lama menyimpan "yard"), opsinya ditambahkan dulu -- kalau tidak,
 * setter-nya gagal diam-diam dan satuan lama berubah jadi default.
 */
function ofSetSatuan_(el, nilai){
  if(!el) return;
  const v = String(nilai || "").trim();
  if(!v) return;
  const ada = Array.prototype.slice.call(el.options).some(function(o){ return o.value === v; });
  if(!ada){
    const o = document.createElement("option");
    o.value = v; o.textContent = v;
    el.insertBefore(o, el.firstChild);
  }
  el.value = v;
}

/** Bangun <option> satuan; nilai lama yang tidak ada di daftar tetap dipertahankan. */
function ofOpsiSatuan_(terpilih, daftar){
  const list = daftar.slice();
  if(terpilih && list.indexOf(terpilih) === -1) list.unshift(terpilih);
  return list.map(function(u){
    return '<option value="' + u + '"' + (u === terpilih ? ' selected="selected"' : '') + '>' + u + '</option>';
  }).join("");
}

const OF_SIZE_CENTANG = ["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL", "All Size"];
// Preset yang size-nya ANGKA (nggak ada kolom di sheet -> lewat Detail All Size).
// 1 Des 2026: namanya tetap OF_PRESET_ANGKA, artinya kini "preset LABEL" -- ukurannya tidak punya kolom sendiri di sheet.
const OF_PRESET_ANGKA = { "Anak 0-12": true, "Anak 5-15+": true };
/** Kalimat mode label di bawah deret preset. "Anak 0-12" memakai kalimat lamanya PERSIS. */
function ofTeksModeLabel_(nama){
  return nama === "Anak 0-12" ? "Mode ukuran ANAK (0-12) aktif." : "Mode ukuran " + nama + " aktif.";
}

/**
 * 1 Des 2026: urai "Detail All Size" ("label:qty; label:qty") jadi [{label, qty}] -- hanya qty bilangan > 0, label tidak kosong.
 * lastIndexOf(":") seperti pembaca server (label boleh memuat ":"). Teks yang bukan string (sel yang sudah jadi tanggal) = [].
 */
function rjdDetailAllSizeUrai_(teks){
  if(typeof teks !== "string" || !teks.trim()) return [];
  const hasil = [];
  teks.split(";").forEach(function(b){
    b = b.trim();
    const k = b.lastIndexOf(":");
    if(k === -1) return;
    const label = b.slice(0, k).trim(), qty = Number(b.slice(k + 1).trim());
    if(!label || !(qty > 0)) return;
    hasil.push({ label: label, qty: qty });
  });
  return hasil;
}
/** Kebalikan rjdDetailAllSizeUrai_: bentuk yang dikirim ke server. */
function rjdDetailAllSizeTeks_(rinci){
  return (rinci || []).map(function(e){ return e.label + ":" + e.qty; }).join("; ");
}

let OF_ITEM_COUNTER = 0;
// ---------- Item (Brand+Artikel+Style) dinamis, dengan Warna bersarang ----------
// 1 ITEM = kombinasi Brand+Artikel+Style + 1 pilihan Ukuran (dipakai bersama
// semua warna di item ini). Di dalam item ada >=1 WARNA, tiap warna punya qty
// per size + catatan + foto sendiri. Saat submit, tiap warna diratakan jadi
// 1 entry (brand/artikel/style diulang) -- persis format baris yang sudah
// diterima backend (1 baris = 1 warna).

let OF_WARNA_COUNTER = 0;

function ofTambahItem(containerId, prefill, opsi){
  OF_ITEM_COUNTER++;
  const id = "of-item-" + OF_ITEM_COUNTER;
  const wadahId = containerId || "of-items-container";
  const wrap = document.createElement("div");
  wrap.className = "of-item-card";
  wrap.id = id;
  wrap.innerHTML =
    '<div class="of-item-head"><b>ITEM #' + OF_ITEM_COUNTER + '</b>' +
      '<button class="of-item-remove" onclick="ofHapusItem(\'' + id + '\')" title="Hapus item ini" type="button">&#10005;</button></div>' +
    // Selektor artikel ditaruh PALING ATAS: alurnya pilih dulu, baru sisanya
    // terisi. Kalau di bawah Brand/Artikel, orang terlanjur mengetik manual
    // lalu autofill-nya jadi mubazir.
    '<div class="of-pilihartikel-wrap hidden">' +
      '<label style="display:block;margin:0">Isi dari artikel tersimpan (opsional)' +
        '<select class="of-f-pilihartikel" onchange="ofTerapkanArtikel(this)"></select></label>' +
      '<div class="of-pilihartikel-status"></div>' +
    '</div>' +
    '<div class="of-item-grid">' +
      '<label>Brand<input class="of-f-brand" placeholder="Nama brand" type="text"/></label>' +
      '<label>Artikel *<input class="of-f-artikel" placeholder="Nama produk/artikel" type="text"/></label>' +
      '<label>Style<input class="of-f-style" placeholder="misal: Regular Fit" type="text"/></label>' +
    '</div>' +
    '<label style="display:block;font-size:12.5px;font-weight:600;color:var(--ink-soft);margin:14px 0 6px">Ukuran *</label>' +
    // Preset jadi PINTASAN (mengisi centang), bukan satu-satunya cara memilih.
    // Keuntungan yang sering terlewat: ukuran yang aktif jadi TERLIHAT langsung,
    // tidak perlu disimpulkan dari nama presetnya.
    '<div class="of-size-pilih">' +
      '<div class="of-size-preset">' +
        Object.keys(OF_SIZE_PRESET).map(function(p){
          return '<button class="of-size-preset-btn" data-preset="' + p + '" onclick="ofPakaiPreset(\'' + id + '\', \'' + p + '\')" type="button">' + p + '</button>';
        }).join("") +
      '</div>' +
      // Mode ANGKA (Anak 0-12) disembunyikan dari deretan centang: ukurannya
      // tidak punya kolom sendiri di sheet (lewat Detail All Size), jadi kalau
      // dicampur orang bisa mencentang "S" dan "5" sekaligus -- tidak berarti apa-apa.
      '<div class="of-size-cek of-f-sizecek-wrap">' +
        OF_SIZE_CENTANG.map(function(sz){
          return '<label class="of-size-cek-item"><input class="of-f-sizecek" onchange="ofGantiPreset(\'' + id + '\')" type="checkbox" value="' + sz + '"/><span>' + sz + '</span></label>';
        }).join("") +
      '</div>' +
      '<div class="of-size-mode-angka hidden"><span class="of-size-mode-nama">Mode ukuran ANAK (0-12) aktif.</span> ' +
        '<button class="of-size-kembali" onclick="ofPakaiPreset(\'' + id + '\', \'\')" type="button">kembali ke ukuran huruf</button></div>' +
      // Menyimpan MODE saja ("" = huruf, "Anak 0-12" = angka). Ukuran huruf yang
      // aktif dibaca dari centang, bukan dari sini.
      '<input class="of-f-preset" type="hidden" value=""/>' +
    '</div>' +
    '<div class="of-komposisi-wrap">' +
      '<div class="of-komposisi-lbl">Komposisi Kain (opsional -- kain penyusun style ini &amp; konsumsi per pcs)</div>' +
      '<div class="of-matrix-wrap"><table class="of-matrix of-kmp-tabel">' +
        '<thead class="of-f-kmp-head"></thead>' +
        '<tbody class="of-f-komposisi"></tbody>' +
      '</table></div>' +
      '<button class="of-jadwal-add" onclick="ofTambahBarisKomposisi_(\'' + id + '\')" type="button">+ Tambah Kain</button>' +
      '<div class="of-komposisi-hint">Tiap kain jadi kolom di tabel di bawah -- isi kode kainnya per warna.</div>' +
    '</div>' +
    // Tabel Warna diberi panel & label seperti Komposisi/Aksesoris/Size Chart.
    // Sebelumnya ia satu-satunya yang melayang tanpa panel -- jadi terlihat
    // lebih lebar dari tetangganya, dan satu-satunya bagian tanpa judul
    // (identitasnya cuma dari header kolom "Warna *").
    '<div class="of-aks-wrap of-warna-wrap">' +
      '<div class="of-warna-lbl-baris">' +
        '<div class="of-komposisi-lbl">Warna &amp; Jumlah Order *</div>' +
        // Tombol hanya muncul kalau item ini PUNYA kolom kain -- kalau tidak,
        // tombol "sembunyikan" untuk sesuatu yang tidak ada cuma membingungkan.
        '<button class="of-toggle-kain hidden" onclick="ofToggleKolomKain(\'' + id + '\')" type="button"></button>' +
      '</div>' +
      '<div class="of-matrix-wrap"><table class="of-matrix of-f-warnawrap">' +
        '<thead><tr class="of-f-matrixhead"></tr></thead>' +
      '</table></div>' +
      '<button class="of-add-warna-btn" onclick="ofTambahWarna(\'' + id + '\', null, ' + (opsi && opsi.harga ? '{harga:true}' : 'null') + ')" type="button">+ Tambah Warna</button>' +
    '</div>' +
    // Catatan & Foto Desain berlaku untuk SELURUH style (ITEM ini), bukan per
    // warna. Di lapangan detail model memang milik style-nya -- warna cuma
    // membedakan kain. Menaruhnya per warna memaksa mengetik hal yang sama
    // berulang kali (order 8 warna = 8 kotak catatan identik).
    '<div class="of-aks-wrap">' +
      '<div class="of-komposisi-lbl">Aksesoris (opsional -- kancing, resleting, label, dll)</div>' +
      '<div class="of-matrix-wrap"><table class="of-matrix of-aks-tabel">' +
        '<thead><tr>' +
          '<th class="of-th-warna">Aksesoris</th>' +
          '<th class="of-th-kmp-kons">Qty/pcs</th>' +
          '<th class="of-th-kmp-satuan">Satuan</th>' +
          '<th class="of-th-aks-ket">Keterangan</th>' +
          '<th></th>' +
        '</tr></thead>' +
        '<tbody class="of-f-aksesoris"></tbody>' +
      '</table></div>' +
      '<button class="of-jadwal-add" onclick="ofTambahBarisAksesoris_(\'' + id + '\')" type="button">+ Tambah Aksesoris</button>' +
    '</div>' +
    '<div class="of-aks-wrap">' +
      '<div class="of-komposisi-lbl">Size Chart (opsional -- kosongkan kalau memakai standar artikel/klien)</div>' +
      '<div class="of-matrix-wrap"><table class="of-matrix of-sc-tabel">' +
        '<thead class="of-f-sc-head"></thead>' +
        '<tbody class="of-f-sizechart"></tbody>' +
      '</table></div>' +
      '<button class="of-jadwal-add" onclick="ofTambahBarisSizeChart_(\'' + id + '\')" type="button">+ Tambah Ukuran</button>' +
      '<div class="of-komposisi-hint">Isi di sini otomatis jadi standar artikel setelah order disetujui.</div>' +
    '</div>' +
    '<div class="of-item-detail">' +
      // Urutan SENGAJA: Foto dulu, baru Catatan. Alur nyatanya klien mengunggah
      // foto acuan lebih dulu, lalu menuliskan keterangan tentang foto itu.
      '<div class="of-f-fotolama-wrap"></div>' +
      '<label style="display:block"><span class="of-f-gambar-lbl">Foto Desain (opsional, bisa pilih beberapa, maks 8MB/file)</span><input accept="image/*" class="of-f-gambar" multiple="multiple" type="file"/></label>' +
      '<label style="display:block;margin-top:12px">Catatan (opsional)<textarea class="of-f-catatanitem rjd-autogrow" placeholder="Detail model style ini -- jenis kain, ukuran non-standar, detail desain (kancing, resleting), dll" rows="2"></textarea></label>' +
    '</div>';
  document.getElementById(wadahId).appendChild(wrap);
  // Flag harga disimpan di dataset supaya ofRenderSizeRowUntukItem_ tahu perlu
  // membuat kolom Harga di header WALAU belum ada satu pun baris warna.
  if(opsi && opsi.harga) wrap.dataset.harga = "1";
  const selArtikel = wrap.querySelector(".of-f-pilihartikel");
  if(selArtikel) ofIsiPilihanArtikel_(selArtikel);
  // Total per warna dihitung ulang lewat DELEGASI (1 listener per ITEM), bukan
  // dipasang per input -- input size dibuat ulang tiap ganti preset, jadi
  // listener per input akan hilang/menumpuk.
  wrap.querySelector(".of-f-warnawrap").addEventListener("input", function(e){
    if(e.target && e.target.classList && e.target.classList.contains("of-f-size")){
      const b = e.target.closest(".of-warna-blok");
      if(b) ofHitungTotalWarna_(b);
    }
  });
  // Mode & centang ukuran: dari prefill kalau ada, kalau tidak biarkan kosong
  // sampai pengguna memilih.
  if(prefill && prefill.preset && OF_PRESET_ANGKA[prefill.preset]){
    ofPakaiPreset(id, prefill.preset);
  } else if(prefill && prefill.sizeDipakai && prefill.sizeDipakai.length){
    wrap.querySelectorAll(".of-f-sizecek").forEach(function(cb){
      cb.checked = prefill.sizeDipakai.indexOf(cb.value) !== -1;
    });
    ofTandaiPresetAktif_(wrap);
  }
  if(prefill){
    wrap.querySelector(".of-f-brand").value = prefill.brand || "";
    wrap.querySelector(".of-f-artikel").value = prefill.artikel || "";
    wrap.querySelector(".of-f-style").value = prefill.style || "";
    // Catatan & foto DULU tersimpan per warna -> digabung ke tingkat ITEM.
    // ofGabungCatatanWarna_ menjaga catatan yang berbeda antar warna supaya
    // tidak ada yang hilang saat order lama dibuka & disimpan ulang.
    wrap.querySelector(".of-f-catatanitem").value = ofGabungCatatanWarna_(prefill.warnaList);
    ofIsiFotoLama_(wrap, ofGabungFotoWarna_(prefill.warnaList));
    // Komposisi diisi DULU -- kolom kain di tabel matriks dibangun dari sini,
    // jadi harus ada sebelum baris warna dibuat.
    ofRenderKomposisi_(wrap, prefill.komposisiKain);
    ofRenderAksesoris_(wrap, prefill.aksesoris);
    ofRenderSizeChart_(wrap, prefill.sizeChart);
    (prefill.warnaList || [{}]).forEach(function(w){ ofTambahWarna(id, w, opsi); });
  } else {
    ofTambahWarna(id, null, opsi); // tiap item baru mulai dengan 1 warna
  }
  rjdBindAutoGrowAll(wrap);
  return id;
}

function ofHapusItem(id){
  const el = document.getElementById(id);
  if(el) el.remove();
}

// Tambah 1 blok Warna ke dalam item. Kotak size-nya ngikut Ukuran item (kalau
// belum dipilih, kosong -- muncul begitu Ukuran dipilih via ofGantiPreset).
function ofTambahWarna(itemId, prefill, opsi){
  OF_WARNA_COUNTER++;
  const wId = "of-warna-" + OF_WARNA_COUNTER;
  const card = document.getElementById(itemId);
  const wrap = card.querySelector(".of-f-warnawrap");
  // <tbody> (BUKAN div) supaya tiap warna jadi 1 baris tabel matriks TAPI
  // kontrak kelasnya (.of-warna-blok + .of-f-*) tetap SAMA PERSIS -- itu yang
  // bikin fungsi pengumpul data (ofKumpulkanItems) NGGAK PERLU DIUBAH sama
  // sekali. 1 <tbody> boleh berisi >1 <tr>, jadi baris detail (catatan & foto)
  // tetap berada DI DALAM blok warna yang sama.
  const blok = document.createElement("tbody");
  blok.className = "of-warna-blok of-f-warnablok";
  blok.id = wId;
  blok.innerHTML =
    '<tr class="of-wr-main">' +
      '<td class="of-td-warna"><input class="of-f-warna" placeholder="misal: Hitam" type="text"/></td>' +
      // kolom size disisipkan ofRenderSizeRowUntukItem_, mengikuti preset Ukuran
      '<td class="of-td-total of-f-totalwarna">0</td>' +
      // Harga HANYA muncul kalau diminta (opsi.harga) -- dipakai Modal Proofing
      // di Dashboard. Klien nggak pernah lihat/isi harga; itu wewenang admin,
      // dan backend juga cuma menghormati harga kalau pengirimnya staff.
      (opsi && opsi.harga
        ? '<td class="of-td-harga"><input class="of-f-harga" min="0" placeholder="0" type="number"/></td>'
        : '') +
      '<td class="of-td-aksi">' +
        '<button class="of-warna-remove" onclick="ofHapusWarna(\'' + wId + '\')" title="Hapus warna ini" type="button">&#10005;</button>' +
      '</td>' +
    '</tr>';
  wrap.appendChild(blok);
  if(prefill){
    // idBaris disimpan di dataset -- dipakai backend rewriteOrderRequest_ buat
    // ngenalin baris LAMA (biar Harga & Foto-nya dibawa maju). Warna BARU
    // hasil "+ Tambah Warna" nggak punya ini -> dianggap baris baru.
    if(prefill.idBaris) blok.dataset.idbaris = prefill.idBaris;
    // 1 Des 2026: ukuran berlabel yang BUKAN milik preset mana pun. Tidak bisa disunting di form ini (form hanya mengenal ukuran
    // huruf dan preset label), jadi dibawa utuh di dataset -- dibaca pengumpul -- dan DISEBUT supaya tidak terasa hilang.
    // Identitas datanya di dataset, bukan di teks yang tampil; labelnya dari data -> lewat rjdEscapeHtml_.
    if(prefill.detailLain && prefill.detailLain.length){
      blok.dataset.detaillain = rjdDetailAllSizeTeks_(prefill.detailLain);
      const pcsLain = prefill.detailLain.reduce(function(t, e){ return t + e.qty; }, 0);
      const trLain = document.createElement("tr");
      trLain.className = "of-wr-lain";
      trLain.innerHTML = '<td colspan="99"><div class="of-size-mode-angka of-size-lain">Ukuran lain di warna ini (tidak bisa diubah di form ini, tetap tersimpan): <b>' +
        prefill.detailLain.map(function(e){ return rjdEscapeHtml_(e.label) + " " + e.qty; }).join(", ") + '</b> = ' + pcsLain + ' pcs</div></td>';
      blok.appendChild(trLain);
    }
    blok.querySelector(".of-f-warna").value = prefill.warna || "";
    // Kode kain diisi SETELAH kolom dibuat ofRenderSizeRowUntukItem_ di bawah,
    // karena kolomnya bergantung pada komposisi item.
    blok.dataset.bahanprefill = JSON.stringify(prefill.bahan || []);
    var inpHarga = blok.querySelector(".of-f-harga");
    if(inpHarga) inpHarga.value = (prefill.harga != null ? prefill.harga : "");
  }
  ofRenderSizeRowUntukItem_(card); // isi kolom size warna sesuai ukuran item
  if(prefill && prefill.sizeQty){
    blok.querySelectorAll(".of-f-size").forEach(function(inp){
      const v = prefill.sizeQty[inp.dataset.size];
      if(v != null && v !== "") inp.value = v;
    });
    // WAJIB hitung ulang di sini: ofRenderSizeRowUntukItem_ di atas sudah
    // menghitung total SEBELUM nilai size diisi, jadi hasilnya 0. Baris warna
    // 1..n-1 kebetulan terkoreksi karena penambahan warna BERIKUTNYA memicu
    // render ulang seluruh kartu -- tapi warna TERAKHIR tidak pernah kebagian,
    // jadi totalnya nyangkut di 0 (kejadian nyata: 8 warna, cuma "Black" 0).
    ofHitungTotalWarna_(blok);
  }
  rjdBindAutoGrowAll(blok);
  return blok;
}

function ofHapusWarna(wId){
  const el = document.getElementById(wId);
  if(!el) return;
  const wrap = el.parentNode;
  el.remove();
  // Jangan biarkan item tanpa warna sama sekali -- minimal 1.
  if(wrap && wrap.querySelectorAll(".of-warna-blok").length === 0){
    const itemCard = wrap.closest(".of-item-card");
    if(itemCard) ofTambahWarna(itemCard.id);
  }
}

// Render ulang kotak size SEMUA warna dalam 1 item sesuai Ukuran yang dipilih.
// Nilai qty yang sudah diketik dipertahankan (biar ganti ukuran nggak ngosongin
// yang kebetulan size-nya masih sama).
/**
 * Gabungkan catatan yang DULU tersimpan per warna jadi 1 catatan per STYLE.
 *
 * Kolom "Catatan Item" di SD Order Request tetap per BARIS (per warna) -- yang
 * berubah cuma cara form mengisinya: 1 nilai dipakai untuk semua warna dalam
 * ITEM yang sama. Jadi TIDAK ada perubahan skema & data lama tetap terbaca.
 *
 * PENGAMAN DATA LAMA: kalau order lama ternyata punya catatan BERBEDA antar
 * warna, semuanya digabung dengan label warnanya -- BUKAN diambil salah satu.
 * Kalau cuma diambil yang pertama, catatan warna lain akan terhapus diam-diam
 * begitu order itu disimpan ulang.
 */
function ofGabungCatatanWarna_(warnaList){
  const unik = [];
  (warnaList || []).forEach(function(w){
    const t = (w.catatanItem || "").trim();
    if(!t) return;
    const f = unik.filter(function(u){ return u.teks === t; })[0];
    if(f) f.warna.push(w.warna || "-");
    else unik.push({ teks: t, warna: [w.warna || "-"] });
  });
  if(!unik.length) return "";
  if(unik.length === 1) return unik[0].teks;
  return unik.map(function(u){ return "[" + u.warna.join(", ") + "] " + u.teks; }).join("\n");
}

/** Kumpulkan URL foto dari semua warna jadi 1 daftar (dedup, format "a; b"). */
function ofGabungFotoWarna_(warnaList){
  const urls = [];
  (warnaList || []).forEach(function(w){
    String(w.urlGambarDesain || "").split(";").forEach(function(u){
      const t = u.trim();
      if(t && urls.indexOf(t) === -1) urls.push(t);
    });
  });
  return urls.join("; ");
}

/**
 * Tampilkan foto yang SUDAH tersimpan sebagai kartu yang bisa dihapus satuan.
 *
 * Sebelumnya foto lama cuma ditampilkan sebagai thumbnail, dan mengunggah file
 * baru MENGGANTI seluruhnya -- jadi menghapus 1 foto dari 3 berarti harus
 * mengunggah ulang 2 yang lain. Sekarang tiap foto punya tombol hapus sendiri,
 * dan upload baru DITAMBAHKAN, bukan mengganti.
 *
 * Yang dikirim ke backend: daftar URL yang MASIH tersisa di layar
 * (`gambarLamaDipertahankan`) + file yang baru diunggah. Foto yang dihapus
 * cukup tidak ikut terkirim.
 *
 * CATATAN: menghapus di sini TIDAK menghapus file dari Google Drive -- cuma
 * melepas tautannya dari order. File aslinya tetap ada di Drive, jadi salah
 * hapus masih bisa dipulihkan manual.
 */
function ofIsiFotoLama_(card, urlGabungan){
  const wadah = card.querySelector(".of-f-fotolama-wrap");
  if(!wadah) return;
  const urls = String(urlGabungan || "").split(";").map(function(u){ return u.trim(); }).filter(Boolean);
  if(!urls.length){ wadah.innerHTML = ""; ofPerbaruiLabelFoto_(card); return; }

  wadah.innerHTML = '<div class="of-foto-lama">' +
      '<div class="of-foto-lama-lbl">Foto tersimpan</div>' +
      '<div class="of-foto-grid of-f-fotolama">' +
        urls.map(function(u){
          const id = rjdDriveFileId_(u);
          const isi = id
            ? '<img alt="Foto Desain" loading="lazy" src="https://drive.google.com/thumbnail?id=' + id + '&amp;sz=w200"/>'
            : '<span class="of-foto-nolink">file</span>';
          return '<div class="of-foto-item" data-url="' + rjdEscapeHtml_(u) + '">' +
            '<a' + rjdHrefAman_(u) + ' rel="noopener" target="_blank" title="Buka foto">' + isi + '</a>' +
            '<button class="of-foto-hapus" onclick="ofHapusFotoLama(this)" title="Lepas foto ini dari order" type="button">&#10005;</button>' +
          '</div>';
        }).join("") +
      '</div>' +
    '</div>';
  ofPerbaruiLabelFoto_(card);
}

/** Lepas 1 foto lama dari order (tidak menghapus file di Drive). */
function ofHapusFotoLama(btn){
  const item = btn.closest(".of-foto-item");
  if(!item) return;
  const kartu = btn.closest(".of-item-card");
  const grid = item.parentNode;
  item.remove();
  // Kalau foto tersimpan habis semua, hilangkan seluruh kotaknya.
  if(grid && !grid.querySelectorAll(".of-foto-item").length){
    const kotak = grid.closest(".of-foto-lama");
    if(kotak) kotak.remove();
  }
  if(kartu) ofPerbaruiLabelFoto_(kartu);
}

/** Label input file menyesuaikan: "Tambah foto" kalau sudah ada foto tersimpan. */
function ofPerbaruiLabelFoto_(card){
  const lbl = card.querySelector(".of-f-gambar-lbl");
  if(!lbl) return;
  const masihAda = card.querySelectorAll(".of-f-fotolama .of-foto-item").length;
  lbl.textContent = masihAda
    ? "Tambah foto (opsional -- foto tersimpan di atas TETAP ada)"
    : "Foto Desain (opsional, bisa pilih beberapa, maks 8MB/file)";
}

/**
 * ============ JADWAL KIRIM BERTAHAP (komponen bersama) ============
 * Dipakai 4 tempat: halaman Form Order, Modal Order Baru, Modal Edit, Modal
 * Proofing. Satu salinan di blok global -- <b:if> mengisolasi CSS, bukan JS.
 *
 * Kenapa ada: dari worksheet klien, 1 order sering dikirim bertahap (Part 1
 * 15 Agustus 120 pcs, Part 2 20 Agustus 100 pcs, deadline akhir 24 Agustus).
 * Sebelumnya sistem cuma menyimpan SATU tanggal, jadi tahapannya cuma hidup di
 * chat dan penjadwalan produksi meleset.
 *
 * "Target Tanggal Kirim" TIDAK diganti -- dia tetap deadline AKHIR & acuan
 * semua fungsi lama. Ini tambahan, jadi order sederhana boleh mengosongkannya.
 */
function ofTambahBarisJadwal_(containerId, prefill){
  const wadah = document.getElementById(containerId);
  if(!wadah) return;
  const baris = document.createElement("div");
  baris.className = "of-jadwal-baris";
  baris.innerHTML =
    '<input class="of-f-jadwal-tgl" type="date"/>' +
    '<input class="of-f-jadwal-qty" min="0" placeholder="qty" type="number"/>' +
    '<input class="of-f-jadwal-ket" placeholder="keterangan (mis. Part 1)" type="text"/>' +
    '<button class="of-jadwal-hapus" onclick="ofHapusBarisJadwal(this)" title="Hapus tahap ini" type="button">&#10005;</button>';
  wadah.appendChild(baris);
  if(prefill){
    baris.querySelector(".of-f-jadwal-tgl").value = prefill.tanggal || "";
    baris.querySelector(".of-f-jadwal-qty").value = (prefill.qty ? prefill.qty : "");
    baris.querySelector(".of-f-jadwal-ket").value = prefill.keterangan || "";
  }
}

function ofHapusBarisJadwal(btn){
  const b = btn.closest(".of-jadwal-baris");
  if(b) b.remove();
}

/** Isi ulang daftar tahap dari data backend (array {tanggal,qty,keterangan}). */
function ofRenderJadwalKirim_(containerId, daftar){
  const wadah = document.getElementById(containerId);
  if(!wadah) return;
  wadah.innerHTML = "";
  (daftar || []).forEach(function(j){ ofTambahBarisJadwal_(containerId, j); });
}

/**
 * Baca tahap-tahap yang terisi. Baris yang KOSONG SEMUA diabaikan diam-diam
 * (orang sering menambah baris lalu batal mengisinya). Baris yang terisi
 * SEBAGIAN tetap dikirim -- lebih baik tersimpan apa adanya daripada hilang
 * tanpa pemberitahuan.
 */
function ofKumpulkanJadwalKirim_(containerId){
  const wadah = document.getElementById(containerId);
  if(!wadah) return [];
  return Array.prototype.slice.call(wadah.querySelectorAll(".of-jadwal-baris"))
    .map(function(b){
      return {
        tanggal: (b.querySelector(".of-f-jadwal-tgl").value || "").trim(),
        qty: Number(b.querySelector(".of-f-jadwal-qty").value) || 0,
        keterangan: (b.querySelector(".of-f-jadwal-ket").value || "").trim()
      };
    })
    .filter(function(j){ return j.tanggal || j.qty || j.keterangan; });
}

/**
 * ============ KOMPOSISI KAIN (per STYLE) ============
 * Dari worksheet klien: 1 style disusun beberapa SLOT kain (Brokat, Furing,
 * Lapis, Tile) dengan konsumsi per pcs yang SAMA untuk semua warna. Yang beda
 * antar warna cuma KODE kainnya.
 *
 * Jadi konsumsi diisi SEKALI di sini (level ITEM), dan tiap slot otomatis jadi
 * KOLOM di tabel matriks -- tiap warna tinggal mengisi kode kainnya. Kalau
 * semuanya per warna, konsumsi harus diketik ulang tiap warna & rawan beda.
 *
 * Ini yang bikin datanya bisa DIHITUNG (kebutuhan kain = konsumsi x qty),
 * bukan cuma dicatat.
 */
function ofTambahBarisKomposisi_(itemId, prefill){
  const card = document.getElementById(itemId);
  if(!card) return;
  const wadah = card.querySelector(".of-f-komposisi");
  if(!wadah) return;
  // <tr> di tabel, bukan <div> bertumpuk -- supaya kolom size-nya sejajar
  // dengan tabel Warna x Size dan terbaca sebagai satu sistem yang sama.
  const baris = document.createElement("tr");
  baris.className = "of-komposisi-baris";
  baris.innerHTML =
    '<td class="of-td-kmp-nama"><input class="of-f-kmp-nama" placeholder="nama kain (mis. Brokat)" type="text"/></td>' +
    '<td class="of-td-kmp-kons"><input class="of-f-kmp-kons" min="0" placeholder="0" step="0.01" type="number"/></td>' +
    // Satuan jadi PILIHAN, bukan teks bebas: dulu "yds"/"yard"/"Yds" bisa
    // masuk sebagai tiga satuan berbeda, dan itu merusak penjumlahan kebutuhan
    // kain begitu datanya mau direkap lintas order.
    '<td class="of-td-kmp-satuan"><select class="of-f-kmp-satuan">' + ofOpsiSatuan_("yds", OF_SATUAN_KAIN) + '</select></td>' +
    '<td class="of-td-aksi"><button class="of-warna-remove" onclick="ofHapusBarisKomposisi(this)" title="Hapus kain ini" type="button">&#10005;</button></td>';
  wadah.appendChild(baris);
  if(prefill){
    baris.querySelector(".of-f-kmp-nama").value = prefill.nama || "";
    baris.querySelector(".of-f-kmp-kons").value = (prefill.konsumsi ? prefill.konsumsi : "");
    ofSetSatuan_(baris.querySelector(".of-f-kmp-satuan"), prefill.satuan || "yds");
    baris.dataset.persizeprefill = JSON.stringify(prefill.perSize || {});
  }
  ofRenderKomposisiPerSize_(card);
  // Nama slot berubah -> kolom kain di tabel matriks ikut berubah.
  baris.querySelector(".of-f-kmp-nama").addEventListener("change", function(){
    ofRenderSizeRowUntukItem_(card);
  });
  ofRenderSizeRowUntukItem_(card);
}

/**
 * Kotak konsumsi PER SIZE di tiap baris komposisi, mengikuti preset Ukuran.
 * OPSIONAL -- konsumsi kain memang beda per size (XL lebih boros dari S), tapi
 * banyak order cukup memakai rata-rata. Kalau diisi, kebutuhan dihitung per
 * size; kalau kosong, rata-rata yang dipakai.
 */
function ofRenderKomposisiPerSize_(card){
  if(!card) return;
  const sizes = ofSizeAktif_(card);

  // Header tabel komposisi -- kolom size disisipkan antara Satuan dan Aksi.
  const head = card.querySelector(".of-f-kmp-head");
  if(head){
    head.innerHTML = '<th class="of-th-warna">Kain</th>' +
      '<th class="of-th-kmp-kons">Konsumsi/pcs</th>' +
      '<th class="of-th-kmp-satuan">Satuan</th>' +
      sizes.map(function(sz){ return '<th class="of-th-size">' + rjdEscapeHtml_(sz) + '</th>'; }).join("") +
      '<th></th>';
  }

  card.querySelectorAll(".of-komposisi-baris").forEach(function(b){
    // Nilai lama dipertahankan by NAMA SIZE, bukan posisi -- menghapus satu
    // size tidak boleh menggeser angka ke kolom yang salah.
    const lama = {};
    b.querySelectorAll(".of-f-kmp-sz").forEach(function(inp){
      if(inp.value) lama[inp.dataset.size] = inp.value;
    });
    let pf = {};
    if(b.dataset.persizeprefill){
      try { pf = JSON.parse(b.dataset.persizeprefill) || {}; } catch(e) { pf = {}; }
    }
    b.querySelectorAll(".of-td-kmp-sz").forEach(function(td){ td.remove(); });
    const anchor = b.querySelector(".of-td-aksi");
    sizes.forEach(function(sz){
      const v = lama[sz] != null ? lama[sz] : (pf[sz] != null ? pf[sz] : "");
      const td = document.createElement("td");
      td.className = "of-td-kmp-sz";
      td.innerHTML = '<input class="of-f-kmp-sz" data-size="' + rjdEscapeHtml_(sz) + '" min="0" placeholder="-" step="0.01" type="number" value="' + rjdEscapeHtml_(String(v)) + '"/>';
      b.insertBefore(td, anchor);
    });
  });
}

function ofHapusBarisKomposisi(btn){
  const card = btn.closest(".of-item-card");
  const b = btn.closest(".of-komposisi-baris");
  if(b) b.remove();
  if(card) ofRenderSizeRowUntukItem_(card);
}

/** Baca komposisi 1 ITEM -> [{nama, konsumsi, satuan}]. Baris tanpa nama diabaikan. */
function ofBacaKomposisi_(card){
  if(!card) return [];
  return Array.prototype.slice.call(card.querySelectorAll(".of-komposisi-baris"))
    .map(function(b){
      return {
        nama: (b.querySelector(".of-f-kmp-nama").value || "").trim(),
        konsumsi: Number(b.querySelector(".of-f-kmp-kons").value) || 0,
        satuan: (b.querySelector(".of-f-kmp-satuan").value || "yds").trim(),
        perSize: (function(){
          const o = {};
          b.querySelectorAll(".of-f-kmp-sz").forEach(function(inp){
            const v = Number(inp.value);
            if(v > 0) o[inp.dataset.size] = v;
          });
          return o;
        })()
      };
    })
    .filter(function(k){ return k.nama; });
}

function ofRenderKomposisi_(card, daftar){
  if(!card) return;
  const wadah = card.querySelector(".of-f-komposisi");
  if(!wadah) return;
  wadah.innerHTML = "";
  (daftar || []).forEach(function(k){ ofTambahBarisKomposisi_(card.id, k); });
}

/**
 * ============ AKSESORIS (per ITEM) & KAIN DARI KLIEN (per pengajuan) ============
 * Dua daftar berulang, pola sama dengan Jadwal Kirim & Komposisi Kain.
 *
 * Kain Dari Klien penting khusus untuk CMT/maklon: selama ini berapa kain yang
 * benar-benar dikirim klien cuma ada di chat & surat jalan mereka. Lantai
 * produksi tidak punya rujukan resmi, jadi selisih antara kain diterima vs
 * kebutuhan baru ketahuan saat kainnya kurang di tengah produksi.
 */
function ofTambahBarisAksesoris_(itemId, prefill){
  const card = document.getElementById(itemId);
  if(!card) return;
  const wadah = card.querySelector(".of-f-aksesoris");
  if(!wadah) return;
  // <tr>, sebahasa dengan Komposisi & Size Chart. Placeholder dipendekkan
  // karena kolomnya sudah punya header -- "nama aksesoris (mis. Kancing)"
  // jadi mubazir kalau judul kolomnya sudah "Aksesoris".
  const b = document.createElement("tr");
  b.className = "of-aks-baris";
  b.innerHTML =
    '<td class="of-td-kmp-nama"><input class="of-f-aks-nama" placeholder="mis. Kancing" type="text"/></td>' +
    '<td class="of-td-kmp-kons"><input class="of-f-aks-qty" min="0" placeholder="0" step="0.01" type="number"/></td>' +
    '<td class="of-td-kmp-satuan"><select class="of-f-aks-satuan">' + ofOpsiSatuan_("pcs", OF_SATUAN_AKSESORIS) + '</select></td>' +
    '<td class="of-td-aks-ket"><input class="of-f-aks-ket" placeholder="opsional" type="text"/></td>' +
    '<td class="of-td-aksi"><button class="of-warna-remove" onclick="ofHapusBarisAksesoris(this)" title="Hapus" type="button">&#10005;</button></td>';
  wadah.appendChild(b);
  if(prefill){
    b.querySelector(".of-f-aks-nama").value = prefill.nama || "";
    b.querySelector(".of-f-aks-qty").value = (prefill.qtyPerPcs ? prefill.qtyPerPcs : "");
    ofSetSatuan_(b.querySelector(".of-f-aks-satuan"), prefill.satuan || "pcs");
    b.querySelector(".of-f-aks-ket").value = prefill.keterangan || "";
  }
}

function ofHapusBarisAksesoris(btn){
  const b = btn.closest(".of-aks-baris");
  if(b) b.remove();
}

function ofBacaAksesoris_(card){
  if(!card) return [];
  return Array.prototype.slice.call(card.querySelectorAll(".of-aks-baris"))
    .map(function(b){
      return {
        nama: (b.querySelector(".of-f-aks-nama").value || "").trim(),
        qtyPerPcs: Number(b.querySelector(".of-f-aks-qty").value) || 0,
        satuan: (b.querySelector(".of-f-aks-satuan").value || "pcs").trim(),
        keterangan: (b.querySelector(".of-f-aks-ket").value || "").trim()
      };
    })
    .filter(function(a){ return a.nama; });
}

function ofRenderAksesoris_(card, daftar){
  if(!card) return;
  const w = card.querySelector(".of-f-aksesoris");
  if(!w) return;
  w.innerHTML = "";
  (daftar || []).forEach(function(a){ ofTambahBarisAksesoris_(card.id, a); });
}

/** ---- Kain Dari Klien (level pengajuan, bukan per item) ---- */
/**
 * Daftar saran nama kain, dipakai <datalist> di baris Kain Dari Klien.
 *
 * DATALIST, bukan dropdown: kain yang dikirim klien tidak selalu ada di
 * komposisi artikel (kain tambahan, furing, kain contoh). Mengunci pilihannya
 * berarti memaksa orang mengetik nama yang mirip-mirip di tempat lain, atau
 * membiarkan barisnya kosong -- dua-duanya lebih buruk daripada typo sesekali.
 *
 * Yang dicegah di sini adalah typo pada kain yang MEMANG sudah terdaftar:
 * "Chantily" vs "Chantilly" vs "chantily" akan tercatat sebagai tiga kain
 * berbeda di rekap, dan pemakaian kain jadi tidak bisa dibandingkan dengan
 * penerimaannya.
 */
function ofSetSaranKain_(daftar) {
  window.OF_SARAN_KAIN = (daftar || []).filter(function (x) { return x; });
  ofIsiDatalist_("of-datalist-kain", window.OF_SARAN_KAIN);
}

/**
 * Saran WARNA untuk baris Kain Dari Klien.
 *
 * Alasannya sama dengan saran kain: warna diketik ulang di beberapa tempat
 * (order, gelaran, roll), dan "Butter Motif 1" vs "butter motif 1" tercatat
 * sebagai dua warna berbeda di rekap kain. Yang dicegah bukan orang mengetik
 * warna baru -- itu tetap boleh -- tapi salah ketik pada warna yang MEMANG
 * sudah ada di order ini.
 */
function ofSetSaranWarna_(daftar) {
  window.OF_SARAN_WARNA = (daftar || []).filter(function (x) { return x; });
  ofIsiDatalist_("of-datalist-warna", window.OF_SARAN_WARNA);
}

/** Buat/isi satu datalist. Dipakai bersama saran kain & warna. */
function ofIsiDatalist_(id, daftar) {
  let dl = document.getElementById(id);
  if (!dl) {
    dl = document.createElement("datalist");
    dl.id = id;
    document.body.appendChild(dl);
  }
  dl.innerHTML = (daftar || []).map(function (n) {
    return '<option value="' + String(n).replace(/"/g, "&quot;") + '"></option>';
  }).join("");
}

function ofTambahBarisKainKlien_(containerId, prefill){
  const wadah = document.getElementById(containerId);
  if(!wadah) return;
  const b = document.createElement("div");
  b.className = "of-kaink-baris";
  // list= hanya disematkan kalau datalist-nya memang sudah dibuat. Menunjuk ke
  // datalist yang tidak ada tidak merusak apa pun, tapi juga tidak berguna --
  // dan atribut yang menggantung membingungkan orang yang membaca DOM nanti.
  const pakaiSaran = !!document.getElementById("of-datalist-kain");
  b.innerHTML =
    '<input class="of-f-kk-nama" placeholder="nama/kode kain" type="text"' +
      (pakaiSaran ? ' list="of-datalist-kain"' : '') + '/>' +
    // Warna: kain dari klien selalu datang PER WARNA. Tanpa kolom ini, "Brokat
    // Butter 100m" dan "Brokat Dusty 100m" tercatat sebagai satu "Brokat 200m",
    // dan sisa yang dikembalikan ke klien tidak bisa dipecah per warna.
    '<input class="of-f-kk-warna" placeholder="warna" type="text"' +
      (document.getElementById("of-datalist-warna") ? ' list="of-datalist-warna"' : '') + '/>' +
    '<input class="of-f-kk-jml" min="0" placeholder="jumlah" step="0.01" type="number"/>' +
    '<select class="of-f-kk-satuan">' + ofOpsiSatuan_("yds", OF_SATUAN_KAIN) + '</select>' +
    '<input class="of-f-kk-tgl" title="tanggal terima" type="date"/>' +
    '<input class="of-f-kk-ket" placeholder="keterangan (opsional)" type="text"/>' +
    '<button class="of-jadwal-hapus" onclick="ofHapusBarisKainKlien(this)" title="Hapus" type="button">&#10005;</button>';
  wadah.appendChild(b);
  if(prefill){
    b.querySelector(".of-f-kk-nama").value = prefill.nama || "";
    const elWarna = b.querySelector(".of-f-kk-warna");
    if (elWarna) elWarna.value = prefill.warna || "";
    b.querySelector(".of-f-kk-jml").value = (prefill.jumlah ? prefill.jumlah : "");
    ofSetSatuan_(b.querySelector(".of-f-kk-satuan"), prefill.satuan || "yds");
    b.querySelector(".of-f-kk-tgl").value = prefill.tanggal || "";
    b.querySelector(".of-f-kk-ket").value = prefill.keterangan || "";
  }
}

function ofHapusBarisKainKlien(btn){
  const b = btn.closest(".of-kaink-baris");
  if(b) b.remove();
}

function ofKumpulkanKainKlien_(containerId){
  const w = document.getElementById(containerId);
  if(!w) return [];
  return Array.prototype.slice.call(w.querySelectorAll(".of-kaink-baris"))
    .map(function(b){
      return {
        nama: (b.querySelector(".of-f-kk-nama").value || "").trim(),
        jumlah: Number(b.querySelector(".of-f-kk-jml").value) || 0,
        satuan: (b.querySelector(".of-f-kk-satuan").value || "yds").trim(),
        tanggal: (b.querySelector(".of-f-kk-tgl").value || "").trim(),
        keterangan: (b.querySelector(".of-f-kk-ket").value || "").trim(),
        warna: ((b.querySelector(".of-f-kk-warna") || {}).value || "").trim()
      };
    })
    .filter(function(k){ return k.nama; });
}

function ofRenderKainKlien_(containerId, daftar){
  const w = document.getElementById(containerId);
  if(!w) return;
  w.innerHTML = "";
  (daftar || []).forEach(function(k){ ofTambahBarisKainKlien_(containerId, k); });
}

/**
 * ============ AUTOFILL DARI MASTER ARTIKEL ============
 * Saat klien restock artikel yang pernah dipesan, komposisi kain, aksesoris,
 * dan catatan produksinya terisi sendiri -- dia cukup mengisi qty & deadline.
 * Worksheet 12 halaman menyusut jadi tabel qty.
 *
 * Daftarnya dimuat SEKALI per sesi form (window.RJD_MASTER_ARTIKEL), bukan tiap
 * ITEM ditambah -- kalau tidak, menambah 3 item = 3 kali panggil server.
 *
 * `sesi` = { api, token } dari pemanggil yang halamannya tidak dikenal lpIdTokenUniversal_ (form proofing di Produksi). Sejak form itu
 * pindah ke sana (v340) sampai v538 sesinya terbaca null: daftarnya tidak pernah diminta dan pilihannya tersembunyi tanpa galat.
 */
function ofMuatMasterArtikel_(idKlien, sesi){
  const token = sesi ? sesi.token : lpIdTokenUniversal_();
  const url = sesi ? sesi.api : lpApiUrlUniversal_();
  // Jawaban untuk klien sebelumnya yang tiba belakangan tidak boleh menimpa daftar klien yang sedang dibuka.
  const giliran = ofMuatMasterArtikel_.giliran = (ofMuatMasterArtikel_.giliran || 0) + 1;
  const basi = function(){ return giliran !== ofMuatMasterArtikel_.giliran; };
  // Belum login / cabang tanpa token -> jangan panggil server sama sekali.
  if(!token || !url){ window.RJD_MASTER_ARTIKEL = []; return Promise.resolve([]); }
  const body = { idToken: token, action: "getMasterArtikel" };
  if(idKlien) body.idKlien = idKlien;
  return fetch(url, { method: "POST", body: JSON.stringify(body) })
    .then(function(r){ return r.json(); })
    .then(function(d){
      if(basi()) return window.RJD_MASTER_ARTIKEL;
      window.RJD_MASTER_ARTIKEL = (d && d.success && d.daftar) ? d.daftar : [];
      window.RJD_MASTER_ARTIKEL_DIMUAT = true;
      // Jejak di konsol -- kalau selektornya kosong, ini yang membedakan
      // "server menolak", "klien salah", dan "klien ini memang belum punya artikel".
      if(d && !d.success) console.warn("Master Artikel ditolak server:", d.error || "(tanpa pesan)");
      console.log("Master Artikel dimuat:", (window.RJD_MASTER_ARTIKEL || []).length,
        "artikel | idKlien diminta:", idKlien || "(dari email login)");
      // Kartu ITEM yang sudah terlanjur dibuat sebelum daftar tiba ikut diisi.
      document.querySelectorAll(".of-f-pilihartikel").forEach(function(sel){
        ofIsiPilihanArtikel_(sel);
      });
      return window.RJD_MASTER_ARTIKEL;
    })
    .catch(function(err){
      if(basi()) return window.RJD_MASTER_ARTIKEL;
      window.RJD_MASTER_ARTIKEL = [];
      window.RJD_MASTER_ARTIKEL_DIMUAT = true;
      console.warn("Master Artikel gagal dimuat:", err && err.message ? err.message : err);
      document.querySelectorAll(".of-f-pilihartikel").forEach(function(sel){ ofIsiPilihanArtikel_(sel); });
      return [];
    });
}

function ofIsiPilihanArtikel_(sel){
  const wrap = sel.closest(".of-pilihartikel-wrap");
  const info = wrap ? wrap.querySelector(".of-pilihartikel-status") : null;
  const daftar = window.RJD_MASTER_ARTIKEL || [];

  if(!daftar.length){
    // BEDAKAN dua keadaan. Versi sebelumnya menyembunyikan keduanya, jadi
    // "belum termuat" dan "klien ini memang belum punya artikel" terlihat sama
    // persis -- tidak ada cara tahu mana yang sedang terjadi.
    if(window.RJD_MASTER_ARTIKEL_DIMUAT === true){
      wrap.classList.remove("hidden");
      sel.innerHTML = '<option value="">-- belum ada artikel tersimpan --</option>';
      sel.disabled = true;
      if(info) info.textContent = "Artikel tersimpan otomatis setelah order klien ini disetujui.";
    } else {
      wrap.classList.add("hidden"); // masih memuat -- jangan berkedip
    }
    return;
  }

  sel.disabled = false;
  if(info) info.textContent = "";
  wrap.classList.remove("hidden");
  sel.innerHTML = '<option value="">-- pilih artikel tersimpan --</option>' +
    daftar.map(function(a, i){
      const label = [a.brand, a.artikel, a.style].filter(Boolean).join(" \u00B7 ");
      return '<option value="' + i + '">' + rjdEscapeHtml_(label) +
        (a.jumlahOrder ? " (" + a.jumlahOrder + "x)" : "") + '</option>';
    }).join("");
}

/**
 * Terapkan spesifikasi artikel tersimpan ke 1 kartu ITEM.
 * Field yang SUDAH DIISI pengguna TIDAK ditimpa -- autofill itu bantuan,
 * bukan perintah; menimpa ketikan orang di tengah pengisian bikin frustrasi
 * dan mudah tidak disadari.
 */
function ofTerapkanArtikel(sel){
  const card = sel.closest(".of-item-card");
  if(!card) return;
  const st = card.querySelector(".of-pilihartikel-status");
  // Baris kosong = melepas pilihan, isian dibiarkan. Number("") = 0, jadi sampai v537
  // baris ini terbaca artikel PERTAMA dan spesifikasinya masuk ke item yang lain.
  if(sel.value === ""){ if(st) st.textContent = "Pilihan dilepas. Isian di bawah tidak diubah."; return; }
  const daftar = window.RJD_MASTER_ARTIKEL || [];
  const a = daftar[Number(sel.value)];
  if(!a) return;

  // ATURAN PENGISIAN: timpa kalau kolomnya KOSONG, atau kalau isinya berasal
  // dari autofill sebelumnya (ditandai data-autofill). Ketikan MANUAL pengguna
  // tidak pernah ditimpa.
  //
  // Kenapa perlu: sejak selektor pindah ke paling atas, berganti pilihan
  // artikel jadi hal yang wajar. Kalau aturannya cuma "isi bila kosong",
  // pilihan KEDUA tidak berpengaruh apa-apa karena kolomnya sudah terisi
  // pilihan pertama -- terlihat seperti tombolnya rusak.
  const isiOtomatis = function(kelas, nilai){
    const el = card.querySelector(kelas);
    if(!el) return;
    const bolehTimpa = !el.value.trim() || el.dataset.autofill === "1";
    if(!bolehTimpa) return;
    el.value = nilai || "";
    el.dataset.autofill = "1";
    if(!el.dataset.pantau){
      // Begitu pengguna mengetik sendiri, tandanya dilepas -> jadi milik dia.
      el.dataset.pantau = "1";
      el.addEventListener("input", function(){ delete el.dataset.autofill; });
    }
  };
  isiOtomatis(".of-f-brand", a.brand);
  isiOtomatis(".of-f-artikel", a.artikel);
  isiOtomatis(".of-f-style", a.style);
  isiOtomatis(".of-f-catatanitem", a.catatanProduksi);

  // Komposisi & aksesoris: diganti kalau masih kosong ATAU hasil autofill lama.
  // Barisan yang diisi/diubah sendiri oleh pengguna dibiarkan.
  const kmpWrap = card.querySelector(".of-f-komposisi");
  if(kmpWrap && (!card.querySelectorAll(".of-komposisi-baris").length || kmpWrap.dataset.autofill === "1")){
    ofRenderKomposisi_(card, a.komposisiKain || []);
    kmpWrap.dataset.autofill = "1";
  }
  const aksWrap = card.querySelector(".of-f-aksesoris");
  if(aksWrap && (!card.querySelectorAll(".of-aks-baris").length || aksWrap.dataset.autofill === "1")){
    ofRenderAksesoris_(card, a.aksesoris || []);
    aksWrap.dataset.autofill = "1";
  }

  if(st) st.textContent = "Terisi dari artikel tersimpan. Silakan periksa & sesuaikan.";
}

/**
 * ============ EDITOR SIZE CHART (per ITEM) ============
 * Baris = nama ukuran (Lingkar Dada, Lebar Bahu, ...), kolom = size yang AKTIF
 * di item ini. Polanya sama dengan Komposisi Kain per-size.
 *
 * Kenapa ada di form, bukan cuma di spreadsheet: mengetik format
 * "Lingkar Dada|S:94,M:98" manual itu rawan salah dan melelahkan untuk artikel
 * baru. Isi di sini otomatis naik jadi standar artikel saat order disetujui.
 *
 * Kosong = pakai standar artikel, lalu standar klien (lihat resolveSizeChart_).
 * Jadi klien yang ukurannya sama untuk semua artikel cukup mengisi sekali di
 * tab Profil, dan bagian ini boleh dibiarkan kosong terus.
 */
function ofTambahBarisSizeChart_(itemId, prefill){
  const card = document.getElementById(itemId);
  if(!card) return;
  const wadah = card.querySelector(".of-f-sizechart");
  if(!wadah) return;
  const b = document.createElement("tr");
  b.className = "of-sc-baris";
  b.innerHTML =
    '<td class="of-td-sc-nama"><input class="of-f-sc-nama" placeholder="nama ukuran (mis. Lingkar Dada)" type="text"/></td>' +
    '<td class="of-td-aksi"><button class="of-warna-remove" onclick="ofHapusBarisSizeChart(this)" title="Hapus" type="button">&#10005;</button></td>';
  wadah.appendChild(b);
  if(prefill){
    b.querySelector(".of-f-sc-nama").value = prefill.nama || "";
    b.dataset.scprefill = JSON.stringify(prefill.perSize || {});
  }
  ofRenderSizeChartKolom_(card);
}

function ofHapusBarisSizeChart(btn){
  const b = btn.closest(".of-sc-baris");
  if(b) b.remove();
}

/** Bangun ulang kotak per-size di tiap baris size chart, mengikuti size aktif. */
function ofRenderSizeChartKolom_(card){
  if(!card) return;
  const sizes = ofSizeAktif_(card);

  const head = card.querySelector(".of-f-sc-head");
  if(head){
    head.innerHTML = '<th class="of-th-warna">Ukuran</th>' +
      sizes.map(function(sz){ return '<th class="of-th-size">' + rjdEscapeHtml_(sz) + '</th>'; }).join("") +
      '<th></th>';
  }

  card.querySelectorAll(".of-sc-baris").forEach(function(b){
    // Nilai lama dipertahankan by NAMA SIZE, bukan posisi.
    const lama = {};
    b.querySelectorAll(".of-f-sc-nilai").forEach(function(inp){
      if(inp.value) lama[inp.dataset.size] = inp.value;
    });
    let pf = {};
    if(b.dataset.scprefill){
      try { pf = JSON.parse(b.dataset.scprefill) || {}; } catch(e) { pf = {}; }
    }
    b.querySelectorAll(".of-td-sc-nilai").forEach(function(td){ td.remove(); });
    const anchor = b.querySelector(".of-td-aksi");
    sizes.forEach(function(sz){
      const v = lama[sz] != null ? lama[sz] : (pf[sz] != null ? pf[sz] : "");
      const td = document.createElement("td");
      td.className = "of-td-sc-nilai";
      td.innerHTML = '<input class="of-f-sc-nilai" data-size="' + rjdEscapeHtml_(sz) + '" placeholder="-" type="text" value="' + rjdEscapeHtml_(String(v)) + '"/>';
      b.insertBefore(td, anchor);
    });
  });
}

/** Baca size chart 1 ITEM -> [{nama, perSize}]. Baris tanpa nama diabaikan. */
function ofBacaSizeChart_(card){
  if(!card) return [];
  return Array.prototype.slice.call(card.querySelectorAll(".of-sc-baris"))
    .map(function(b){
      const perSize = {};
      b.querySelectorAll(".of-f-sc-nilai").forEach(function(inp){
        const v = (inp.value || "").trim();
        if(v) perSize[inp.dataset.size] = v;
      });
      return { nama: (b.querySelector(".of-f-sc-nama").value || "").trim(), perSize: perSize };
    })
    .filter(function(x){ return x.nama && Object.keys(x.perSize).length; });
}

function ofRenderSizeChart_(card, daftar){
  if(!card) return;
  const w = card.querySelector(".of-f-sizechart");
  if(!w) return;
  w.innerHTML = "";
  (daftar || []).forEach(function(x){ ofTambahBarisSizeChart_(card.id, x); });
}

/**
 * Sembunyikan/tampilkan kolom KODE KAIN di tabel Warna x Size.
 *
 * Order dengan 4 slot kain (mis. Inara: Brokat, Furing, Lapis, Tile) membuat
 * tabelnya melebar sampai kolom size harus digeser. Padahal kode kain biasanya
 * diisi SEKALI di awal, lalu yang sering disunting cuma qty-nya.
 *
 * Disembunyikan lewat CSS, BUKAN dihapus dari DOM -- nilainya tetap terbaca
 * pengumpul data. Menyembunyikan kolom tidak boleh berarti kehilangan isinya.
 */
function ofToggleKolomKain(itemId){
  const card = document.getElementById(itemId);
  if(!card) return;
  const tabel = card.querySelector(".of-f-warnawrap");
  if(!tabel) return;
  tabel.classList.toggle("of-sembunyi-kain");
  ofPerbaruiTombolKain_(card);
}

/** Tampilkan tombol hanya kalau ada kolom kain, dan sesuaikan labelnya. */
function ofPerbaruiTombolKain_(card){
  if(!card) return;
  const btn = card.querySelector(".of-toggle-kain");
  const tabel = card.querySelector(".of-f-warnawrap");
  if(!btn || !tabel) return;
  const jumlahKain = card.querySelectorAll(".of-f-matrixhead .of-th-kain").length;
  if(!jumlahKain){
    btn.classList.add("hidden");
    tabel.classList.remove("of-sembunyi-kain");
    return;
  }
  btn.classList.remove("hidden");
  const tersembunyi = tabel.classList.contains("of-sembunyi-kain");
  btn.textContent = tersembunyi
    ? ("Tampilkan kolom kain (" + jumlahKain + ")")
    : ("Sembunyikan kolom kain (" + jumlahKain + ")");
}

/** Total pcs 1 warna (dijumlah dari kolom size di barisnya). */
function ofHitungTotalWarna_(blok){
  let t = 0;
  blok.querySelectorAll(".of-f-size").forEach(function(inp){
    const v = Number(inp.value);
    if(v > 0) t += v;
  });
  const el = blok.querySelector(".of-f-totalwarna");
  if(el) el.textContent = t;
}

/**
 * Bangun ulang kolom size tabel matriks -- header DAN sel di tiap baris warna,
 * mengikuti preset Ukuran yang dipilih. Dipanggil tiap kali preset berubah atau
 * ada warna baru ditambahkan.
 *
 * Nilai yang SUDAH DIKETIK dipertahankan selama size-nya masih ada di preset
 * baru (mis. S-L -> S-XL: angka S & L tetap). Kalau size-nya hilang dari preset,
 * angkanya memang ikut hilang -- itu konsekuensi wajar mengganti preset.
 */
function ofRenderSizeRowUntukItem_(card){
  const sizes = ofSizeAktif_(card);
  const adaHarga = card.dataset.harga === "1" || !!card.querySelector(".of-f-harga");

  // Tiap slot di Komposisi Kain jadi 1 kolom -- tiap warna mengisi KODE kainnya.
  // DIDEKLARASIKAN DI SINI (level fungsi), BUKAN di dalam if(head) -- loop baris
  // warna di bawah juga memakainya. Versi sebelumnya menaruhnya di dalam if,
  // jadi loop itu melempar ReferenceError dan sel size tidak pernah dibuat:
  // header tampil lengkap, barisnya kosong. node --check TIDAK bisa menangkap
  // ini (sintaksnya sah, salahnya scope saat runtime).
  const slotKain = ofBacaKomposisi_(card).map(function(k){ return k.nama; });

  const head = card.querySelector(".of-f-matrixhead");
  if(head){
    head.innerHTML = '<th class="of-th-warna">Warna *</th>' +
      slotKain.map(function(n){ return '<th class="of-th-kain">' + rjdEscapeHtml_(n) + '</th>'; }).join("") +
      sizes.map(function(s){ return '<th class="of-th-size">' + s + '</th>'; }).join("") +
      '<th class="of-th-total">Total</th>' +
      (adaHarga ? '<th class="of-th-harga">Harga/pcs</th>' : '') +
      '<th class="of-th-aksi"></th>';
  }

  ofRenderKomposisiPerSize_(card); // kotak konsumsi per size ikut preset
  ofRenderSizeChartKolom_(card);   // kolom size chart juga ikut
  ofPerbaruiTombolKain_(card);     // tombol sembunyi kain ikut jumlah slot

  card.querySelectorAll(".of-warna-blok").forEach(function(blok){
    const baris = blok.querySelector(".of-wr-main");
    if(!baris) return;
    const lama = {};
    baris.querySelectorAll(".of-f-size").forEach(function(inp){
      if(inp.value) lama[inp.dataset.size] = inp.value;
    });
    baris.querySelectorAll(".of-td-size").forEach(function(td){ td.remove(); });

    // Kode kain per slot -- dipertahankan berdasarkan NAMA SLOT, bukan posisi,
    // supaya mengubah urutan/menghapus slot tidak menggeser kode ke slot salah.
    const kainLama = {};
    baris.querySelectorAll(".of-f-kain").forEach(function(inp){
      if(inp.value) kainLama[inp.dataset.slot] = inp.value;
    });
    baris.querySelectorAll(".of-td-kain").forEach(function(td){ td.remove(); });
    const anchorKain = baris.querySelector(".of-td-total");
    slotKain.forEach(function(nama){
      const td = document.createElement("td");
      td.className = "of-td-kain";
      const v = kainLama[nama] != null ? kainLama[nama] : "";
      td.innerHTML = '<input class="of-f-kain" data-slot="' + rjdEscapeHtml_(nama) + '" placeholder="kode kain" type="text" value="' + rjdEscapeHtml_(v) + '"/>';
      baris.insertBefore(td, anchorKain);
    });
    // Terapkan prefill kode kain (disimpan ofTambahWarna sebelum kolom ada).
    if(blok.dataset.bahanprefill){
      let pf = [];
      try { pf = JSON.parse(blok.dataset.bahanprefill) || []; } catch(e) { pf = []; }
      pf.forEach(function(b){
        const inp = baris.querySelector('.of-f-kain[data-slot="' + (b.slot || "").replace(/"/g, "") + '"]');
        if(inp && !inp.value) inp.value = b.kode || "";
      });
    }

    const anchor = baris.querySelector(".of-td-total");
    sizes.forEach(function(s){
      const td = document.createElement("td");
      td.className = "of-td-size";
      const v = lama[s] != null ? lama[s] : "";
      td.innerHTML = '<input class="of-f-size" data-size="' + s + '" min="0" type="number" value="' + v + '"/>';
      baris.insertBefore(td, anchor);
    });
    ofHitungTotalWarna_(blok);
  });
}

/**
 * SUMBER KEBENARAN ukuran aktif 1 ITEM.
 * - Mode ANGKA (Anak 0-12): daftarnya tetap dari preset (0..12).
 * - Mode HURUF: dibaca dari kotak yang DICENTANG, bukan dari nama preset.
 *   Ini yang bikin kombinasi bebas (mis. hanya XL & 2XL) jadi mungkin, dan
 *   bikin order lama tetap terbaca walau nama presetnya sudah dihapus.
 */
function ofSizeAktif_(card){
  if(!card) return [];
  const modeEl = card.querySelector(".of-f-preset");
  const mode = modeEl ? modeEl.value : "";
  if(OF_PRESET_ANGKA[mode]) return OF_SIZE_PRESET[mode] || [];
  // Urutan mengikuti OF_SIZE_CENTANG, bukan urutan klik -- supaya kolom tabel
  // selalu urut XS->5XL apa pun urutan mencentangnya.
  return OF_SIZE_CENTANG.filter(function(sz){
    const el = card.querySelector('.of-f-sizecek[value="' + sz + '"]');
    return el && el.checked;
  });
}

/** Terapkan preset (mengisi centang), atau masuk/keluar mode ANGKA. */
function ofPakaiPreset(id, nama){
  const card = document.getElementById(id);
  if(!card) return;
  const modeEl = card.querySelector(".of-f-preset");
  const wrapCek = card.querySelector(".of-f-sizecek-wrap");
  const infoAngka = card.querySelector(".of-size-mode-angka");

  if(OF_PRESET_ANGKA[nama]){
    modeEl.value = nama;
    if(wrapCek) wrapCek.classList.add("hidden");
    if(infoAngka) infoAngka.classList.remove("hidden");
    const namaEl = infoAngka ? infoAngka.querySelector(".of-size-mode-nama") : null;
    if(namaEl) namaEl.textContent = ofTeksModeLabel_(nama);   // 1 Des 2026: dua preset label -> kalimatnya menyebut yang aktif
  } else {
    modeEl.value = "";
    if(wrapCek) wrapCek.classList.remove("hidden");
    if(infoAngka) infoAngka.classList.add("hidden");
    const daftar = OF_SIZE_PRESET[nama] || [];
    card.querySelectorAll(".of-f-sizecek").forEach(function(cb){
      cb.checked = daftar.indexOf(cb.value) !== -1;
    });
  }
  ofTandaiPresetAktif_(card);
  ofRenderSizeRowUntukItem_(card);
}

/** Sorot tombol preset yang PERSIS sama dengan centang sekarang (kalau ada). */
function ofTandaiPresetAktif_(card){
  const aktif = ofSizeAktif_(card);
  const modeEl = card.querySelector(".of-f-preset");
  const mode = modeEl ? modeEl.value : "";
  card.querySelectorAll(".of-size-preset-btn").forEach(function(btn){
    const nama = btn.dataset.preset;   // bukan tulisannya: form order (ofrSusunItem_) menamai tombolnya sendiri
    const daftar = OF_SIZE_PRESET[nama] || [];
    const sama = OF_PRESET_ANGKA[nama]
      ? (mode === nama)
      : (!OF_PRESET_ANGKA[mode] && daftar.length === aktif.length &&
         daftar.every(function(sz){ return aktif.indexOf(sz) !== -1; }));
    btn.className = "of-size-preset-btn" + (sama ? " aktif" : "");
  });
}

function ofGantiPreset(id){
  const card = document.getElementById(id);
  if(!card) return;
  ofTandaiPresetAktif_(card);
  ofRenderSizeRowUntukItem_(card);
}

/**
 * Isi container form order dari data order request yang SUDAH ADA.
 * items = daftar RATA dari backend (1 entry = 1 Warna) -> dikelompokkan dulu
 * jadi ITEM (Brand+Artikel+Style) pakai helper yang sama dengan tampilan lain.
 *
 * Preset ukuran ditebak dari size mana saja yang kepakai: dicari preset PALING
 * PAS yang menampung semua size terisi. Kalau nggak ada yang cocok (misal data
 * lama campur aduk), jatuh ke "XS-5XL" yang paling luas -- biar qty-nya tetap
 * kelihatan & bisa diedit, bukan hilang diam-diam.
 */
function rjdIsiFormDariOrder_(containerId, items, opsi){
  const wadah = document.getElementById(containerId);
  if(!wadah) return;
  wadah.innerHTML = "";
  rjdGroupOrderItems_(items).forEach(function(grup){
    const sizeKepakai = {};
    grup.warnaList.forEach(function(w){
      Object.keys(w.sizeQty || {}).forEach(function(sz){
        if(Number(w.sizeQty[sz]) > 0) sizeKepakai[sz] = true;
      });
    });
    const dipakai = Object.keys(sizeKepakai);
    // Mode ANGKA kalau ukurannya angka semua (preset Anak 0-12); selain itu
    // mode huruf, dan centangnya diisi dari ukuran yang BENAR-BENAR dipakai --
    // bukan dicocokkan ke nama preset. Jadi order lama yang dulu memakai
    // preset S-L / S-2XL (sudah dihapus) tetap terbaca apa adanya, dan tidak
    // ada kolom kosong ikut terbawa.
    const semuaAngka = dipakai.length > 0 && dipakai.every(function(sz){ return !isNaN(Number(sz)); });
    // 1 Des 2026: ukuran berlabel hidup di detailAllSize, BUKAN di sizeQty (server mengirim keduanya terpisah) -- dulu tidak
    // dibaca sama sekali di sini, jadi order ber-preset Anak dibuka tanpa satu pun ukuran dan menyimpannya mengirim Detail All
    // Size kosong. Sekarang: semua label milik SATU preset label dan tidak ada ukuran huruf yang dipakai -> preset itu, qty
    // diisi ke kotaknya. Selain itu (label bebas seperti "100/135/60", atau campuran huruf + label) form tetap mode huruf dan
    // labelnya dibawa utuh per baris warna (detailLain -> ofTambahWarna).
    const rinciWarna = grup.warnaList.map(function(w){ return rjdDetailAllSizeUrai_(w.detailAllSize); });
    const labelDipakai = [];
    rinciWarna.forEach(function(r){ r.forEach(function(e){ if(labelDipakai.indexOf(e.label) === -1) labelDipakai.push(e.label); }); });
    let presetLabel = "";
    if(labelDipakai.length && !dipakai.length){
      Object.keys(OF_PRESET_ANGKA).some(function(p){
        const daftarP = OF_SIZE_PRESET[p] || [];
        if(labelDipakai.every(function(l){ return daftarP.indexOf(l) !== -1; })){ presetLabel = p; return true; }
        return false;
      });
    }
    const presetTerpilih = presetLabel || (semuaAngka ? "Anak 0-12" : "");
    const warnaListForm = grup.warnaList.map(function(w, i){
      if(!rinciWarna[i].length) return w;
      const salin = Object.assign({}, w);   // salinan: objek dari server dipakai tampilan lain, jangan diubah
      if(presetLabel){
        salin.sizeQty = Object.assign({}, w.sizeQty || {});
        rinciWarna[i].forEach(function(e){ salin.sizeQty[e.label] = e.qty; });
      } else {
        salin.detailLain = rinciWarna[i];
      }
      return salin;
    });
    // Komposisi kain & aksesoris disimpan SAMA di tiap baris warna item ini
    // (lihat submitOrderRequest_), jadi baris pertama sudah mewakili. Tanpa
    // ini, membuka Edit Order menampilkan komposisi KOSONG padahal datanya ada
    // di sheet -- lalu menyimpan ulang akan menghapusnya.
    const w0 = (grup.warnaList && grup.warnaList[0]) ? grup.warnaList[0] : {};
    ofTambahItem(containerId, {
      brand: grup.brand, artikel: grup.artikel, style: grup.style,
      preset: presetTerpilih, sizeDipakai: dipakai, warnaList: warnaListForm,
      komposisiKain: w0.komposisiKain || [],
      aksesoris: w0.aksesoris || [],
      sizeChart: w0.sizeChart || []
    }, opsi);
  });
  if(!wadah.children.length) ofTambahItem(containerId, null, opsi);
}

/* CATATAN: fungsi rjdKumpulkanItemsForm_ (pengumpul versi SINKRON) SUDAH DIHAPUS.
   Dia dipakai modal Edit waktu fungsi pembaca file masih terkurung di cabang
   order -- konsekuensinya upload Foto Desain di modal Edit NGGAK BERFUNGSI.
   Sejak ofKumpulkanItemsAsync dipindah ke global & bisa dibatasi per container,
   SEMUA form (halaman order, modal order baru, modal edit) pakai pengumpul
   ASYNC yang sama. Dihapus biar nggak ada dua pengumpul dengan perilaku beda --
   yang satu diam-diam nggak baca file. */

/**
 * ============ PENGELOMPOKAN ITEM ORDER (dipakai BERSAMA) ============
 * Backend nyimpen order request dalam bentuk RATA: 1 baris = 1 Warna, dengan
 * Brand/Artikel/Style DIULANG di tiap baris. Itu benar buat penyimpanan, TAPI
 * kalau ditampilkan apa adanya, 1 artikel dengan 3 warna kelihatan kayak 3
 * barang beda -- persis yang bikin bingung sebelum ini.
 *
 * Fungsi ini ngelompokin balik jadi struktur yang sama dengan FORM ORDER:
 *   ITEM (Brand+Artikel+Style) -> daftar Warna
 * Dipakai SEMUA tampilan (Portal kartu, Portal edit, Dashboard proofing) biar
 * urutan & tata letaknya seragam di mana-mana.
 *
 * Urutan ITEM & urutan Warna di dalamnya MENGIKUTI URUTAN ASLI dari backend --
 * jangan disortir, biar cocok sama urutan baris di sheet (dan sama dengan
 * urutan nomor di ID Baris).
 *
 * Ditaruh di blok global (bukan di dalam <b:if>) supaya cabang tracking DAN
 * dashboard sama-sama bisa pakai -- ini satu-satunya cara berbagi kode JS
 * antar cabang, karena tiap <b:if> CSS/markup-nya terisolasi.
 */
function rjdGroupOrderItems_(items){
  const peta = {};
  const urutan = [];
  (items || []).forEach(function(it){
    const key = (it.brand || "") + "|" + (it.artikel || "") + "|" + (it.style || "");
    if(!peta[key]){
      peta[key] = { brand: it.brand || "", artikel: it.artikel || "", style: it.style || "", warnaList: [] };
      urutan.push(key);
    }
    peta[key].warnaList.push(it);
  });
  return urutan.map(function(k){ return peta[k]; });
}

/** Total pcs 1 baris warna (jumlahkan semua size). */
function rjdTotalQtyWarna_(it){
  let total = 0;
  const sq = it.sizeQty || {};
  Object.keys(sq).forEach(function(s){ total += Number(sq[s]) || 0; });
  // 1 Des 2026: ukuran berlabel (Detail All Size) ikut dihitung -- dulu order ber-preset Anak tampil 0 pcs di daftar. Aturannya
  // sama dengan pembaca server (qtyBarisRincianSO_): kolom "All Size" yang SUDAH memuat rinciannya (bentuk pivot) tidak dihitung
  // dua kali. Label yang sebenarnya ukuran huruf tidak dihitung (sudah ada di kolomnya).
  const baku = ["XS","S","M","L","XL","2XL","3XL","4XL","5XL","All Size"];
  let rinci = 0;
  rjdDetailAllSizeUrai_(it.detailAllSize).forEach(function(e){ if(baku.indexOf(e.label) === -1) rinci += e.qty; });
  return total + rinci - Math.min(Number(sq["All Size"]) || 0, rinci);
}

// NISAN v243: rjdRingkasSize_ dihapus -- nol pemanggil di JS maupun template Blogger.


function renderOrderanList(daftar, filter){
  const listEl = document.getElementById("lp-orderan-list");
  const filtered = (filter === "semua") ? daftar : daftar.filter(function(g){ return g.status === filter; });
  lpJumlahOrder_(filtered.length ? filtered.length + " order" + (filter === "semua" ? "" : " " + filter.toLowerCase()) : "");   // kosong: daftarnya sendiri sudah mengatakannya

  if(!filtered.length){
    listEl.innerHTML = '<p style="color:var(--ink-soft);font-size:14px">' + (filter === "semua" && lpDiPeriode_() ? "Tidak ada order yang diajukan" + lpDiPeriode_() : "Belum ada order request untuk filter ini") + '.</p>';
    return;
  }

  window.LP_ORDERAN_MAP = {};
  listEl.innerHTML = filtered.map(function(g){
    window.LP_ORDERAN_MAP[g.idOrderRequest] = g;
    const badgeClass = LP_ORDERAN_STATUS_BADGE_CLASS[g.status] || "lp-badge-dp";
    const totalQty = g.items.reduce(function(sum, it){ return sum + rjdTotalQtyWarna_(it); }, 0);   // 1 Des 2026: ikut Detail All Size

    // Dikelompokkan jadi ITEM (Brand+Artikel+Style) -> Warna, sama persis
    // dengan struktur Form Order. Sebelumnya tiap Warna tampil sebagai kartu
    // terpisah, jadi 1 artikel 3 warna kelihatan kayak 3 barang beda.
    // RINGKASAN saja: Artikel + Brand/Style + qty + harga. Rincian per warna,
    // ukuran, catatan & foto SENGAJA tidak ditampilkan di sini -- untuk order
    // 8 warna, semuanya terulang 8 kali dan kartunya jadi sepanjang layar.
    // Rinciannya dilihat lewat klik kartu (modal preview dokumen) atau tombol
    // Cetak Konfirmasi Order.
    const itemsHtml = rjdGroupOrderItems_(g.items).map(function(grup, gi){
      const qtyItem = grup.warnaList.reduce(function(sum, it){ return sum + rjdTotalQtyWarna_(it); }, 0);

      // Harga bisa beda antar warna dalam 1 item -> tampilkan rentang, jangan
      // ambil salah satu (menyesatkan). Kalau belum diisi admin, katakan apa
      // adanya daripada menampilkan Rp 0.
      const hargaUnik = [];
      grup.warnaList.forEach(function(it){
        const h = Number(it.harga);
        if(h > 0 && hargaUnik.indexOf(h) === -1) hargaUnik.push(h);
      });
      hargaUnik.sort(function(a, b){ return a - b; });
      let hargaTeks;
      if(!hargaUnik.length) hargaTeks = '<span class="lp-oi-harga-kosong">harga belum diisi</span>';
      else if(hargaUnik.length === 1) hargaTeks = formatRupiah(hargaUnik[0]) + '/pcs';
      else hargaTeks = formatRupiah(hargaUnik[0]) + ' - ' + formatRupiah(hargaUnik[hargaUnik.length - 1]) + '/pcs';

      const subJudul = [grup.brand, grup.style].filter(Boolean).map(rjdEscapeHtml_).join(" &#183; ");
      return '<div class="lp-orderan-item">' +
        '<div class="lp-oi-head">' +
          '<div>' +
            '<div class="lp-oi-nomor">ITEM #' + (gi + 1) + '</div>' +
            '<b class="lp-oi-artikel">' + rjdEscapeHtml_(grup.artikel || "-") + '</b>' +
            (subJudul ? '<div class="lp-oi-sub">' + subJudul + '</div>' : '') +
          '</div>' +
          '<span class="lp-oi-jml-warna">' + grup.warnaList.length + ' warna</span>' +
        '</div>' +
        '<div class="lp-oi-ringkas">' +
          '<span class="lp-oi-qty">' + qtyItem + ' pcs</span>' +
          '<span class="lp-oi-harga">' + hargaTeks + '</span>' +
        '</div>' +
      '</div>';
    }).join("");

    // Kartu bisa diklik -> modal preview dokumen Konfirmasi Order. Tombol Edit &
    // link Cetak di dalamnya dilindungi stopPropagation supaya tidak ikut
    // membuka modal preview.
    return '<div class="lp-orderan-card lp-orderan-klik" onclick="lpBukaPreviewOrder(\'' + rjdAttrJs_(g.idOrderRequest) + '\')" title="Klik untuk lihat rincian lengkap">' +
      '<div class="lp-order-head">' +
        '<div><div class="lp-order-code">' + rjdEscapeHtml_(g.idOrderRequest) + '</div>' +
        '<div class="lp-order-produk">' + totalQty + ' pcs &#183; Target kirim: ' + rjdEscapeHtml_(g.targetTanggalKirim || "-") + '</div></div>' +
        '<span class="lp-badge ' + badgeClass + '">' + rjdEscapeHtml_(g.status) + '</span>' +
      '</div>' +
      (g.status === "Disetujui" && g.idPurchaseOrderHasil ? '<p class="lp-orderan-note lp-orderan-note-ok">&#10003; Sudah jadi PO: <b>' + rjdEscapeHtml_(g.idPurchaseOrderHasil) + '</b></p>' : '') +
      (g.status === "Ditolak" && g.catatanAdmin ? '<p class="lp-orderan-note lp-orderan-note-tolak">Alasan ditolak: ' + rjdEscapeHtml_(g.catatanAdmin) + '</p>' : '') +
      '<div class="lp-orderan-items">' + itemsHtml + '</div>' +
      '<div style="margin-top:10px" onclick="event.stopPropagation()">' +
        '<a class="lp-cetak-link" href="/p/cetak.html?jenis=konfirmasiorder&id=' + encodeURIComponent(g.idOrderRequest) + '" target="_blank">&#128424; Cetak Konfirmasi Order</a>' +
        '<span class="lp-orderan-hint-klik">&#183; klik kartu untuk lihat rincian</span>' +
      '</div>' +
      (g.status === "Pending" ? '<div class="lp-orderan-actions" onclick="event.stopPropagation()"><button class="lp-edit-btn" onclick="lpBukaEditOrder(\'' + rjdAttrJs_(g.idOrderRequest) + '\')" type="button">&#9998; Edit Order</button><span class="lp-edit-hint">Bisa diedit selama masih Pending</span></div>' : '') +
    '</div>';
  }).join("");
}
/* ============ PREVIEW KONFIRMASI ORDER (modal) ============
   Isinya memuat halaman cetak.html?jenis=konfirmasiorder di dalam IFRAME --
   BUKAN menyalin ulang komponen dokumen ke cabang ini.

   Alasannya: dokumen itu dirender ckRenderKonfirmasiOrder + ckBuildItemGroupsHtml_
   yang berada di cabang cetak, dan <b:if> mengisolasi CSS -- menyalinnya ke sini
   berarti menduplikasi fungsi DAN belasan kelas CSS, lalu keduanya harus terus
   disamakan tiap ada perbaikan. Dengan iframe, tampilannya dijamin PERSIS sama
   karena memang halaman yang sama, dan perbaikan di dokumen cetak otomatis ikut.

   Otentikasi tetap jalan: iframe satu origin, jadi token sesi di localStorage
   terbaca ckCobaAutoLogin_ seperti saat halaman itu dibuka di tab sendiri.
   Backend tetap memverifikasi token & hak akses -- ini bukan bypass. */
function lpBukaPreviewOrder(idOrderRequest){
  lpTutupPreviewOrder();
  const src = "/p/cetak.html?jenis=konfirmasiorder&id=" + encodeURIComponent(idOrderRequest);
  const overlay = document.createElement("div");
  overlay.className = "lp-edit-overlay";
  overlay.id = "lp-preview-overlay";
  overlay.innerHTML =
    '<div class="lp-edit-modal lp-preview-modal">' +
      '<div class="lp-edit-modal-head">' +
        '<div><div class="lp-edit-modal-title">Rincian Order</div>' +
        '<div class="lp-edit-modal-sub">' + rjdEscapeHtml_(idOrderRequest) + '</div></div>' +
        '<button class="lp-edit-close" onclick="lpTutupPreviewOrder()" type="button">&#10005;</button>' +
      '</div>' +
      '<div class="lp-preview-body">' +
        '<iframe class="lp-preview-frame" src="' + src + '" title="Konfirmasi Order"></iframe>' +
      '</div>' +
      '<div class="lp-preview-kaki">' +
        '<a class="lp-cetak-link" href="' + src + '" target="_blank">&#128424; Buka di tab baru / Cetak</a>' +
      '</div>' +
    '</div>';
  // Klik area gelap di luar modal = tutup, pola sama dengan modal lain.
  overlay.addEventListener("click", function(e){
    if(e.target === overlay) lpTutupPreviewOrder();
  });
  document.body.appendChild(overlay);
  document.body.style.overflow = "hidden";
}

function lpTutupPreviewOrder(){
  const ov = document.getElementById("lp-preview-overlay");
  if(ov) ov.remove();
  // Jangan buka kunci scroll kalau modal Edit sedang terbuka di belakangnya.
  if(!document.getElementById("lp-edit-overlay")) document.body.style.overflow = "";
}

/* ============ EDIT ORDER PENDING (klien) ============
   Cuma order berstatus "Pending" yang bisa diedit klien. Izin sebenarnya
   ditegakkan di BACKEND (editOrderRequestDariPortal_ -> cekIzinEditOrderRequest_):
   frontend ini cuma kenyamanan UI. Kalau order sudah Disetujui/Ditolak, backend
   tetap nolak walau tombol somehow muncul. Klien TIDAK bisa ubah harga & warna
   (dibatasi backend + nggak disediakan di form ini). */

/* ============ MODAL "AJUKAN ORDER BARU" (Portal Klien) ============
   Memakai KOMPONEN FORM ORDER yang sama dengan /p/order.html dan modal Edit.
   Bedanya: langkah "pilih jalur (klien terdaftar / baru)" dan login Google
   DILEWATI, karena klien di portal sudah pasti terdaftar & sudah login --
   identitasnya diambil dari sesi portal (idToken), sama seperti fitur lain.
   Halaman /p/order.html TETAP ADA: dia melayani calon klien BARU (belum punya
   akun, belum bisa masuk portal) dan mode staff. Rupanya sama (ofrPasang_). */
function lpBukaFormOrderBaru(ev){
  if(ev && ev.preventDefault) ev.preventDefault();

  // STAFF (mode internal) mengajukan ATAS NAMA klien yang sedang dibuka di
  // portal. Kalau belum ada klien yang dipilih, dihentikan di sini -- lebih
  // baik ditolak jelas daripada order masuk atas nama yang salah.
  var staffMode = (window.LP_ROLE === "internal");
  var idKlienStaff = window.LP_PROFIL_ID_KLIEN_SAAT_INI || "";
  if(staffMode && !idKlienStaff){
    alert("Pilih dulu klien yang diwakili di pemilih klien atas, baru ajukan order.");
    return false;
  }
  var bannerStaff = staffMode
    ? '<div class="lp-order-staff-banner">MODE STAFF &#183; order diajukan atas nama <b>' + rjdEscapeHtml_(idKlienStaff) + '</b></div>'
    : '';

  var overlay = document.createElement("div");
  overlay.className = "lp-edit-overlay";
  overlay.id = "lp-order-overlay";
  overlay.innerHTML =
    '<div class="lp-edit-modal">' +
      '<div class="lp-edit-modal-head">' +
        '<div><div class="lp-edit-modal-title">Ajukan Order Baru</div>' +
        '<div class="lp-edit-modal-sub">Cukup isi yang bertanda wajib.</div></div>' +
        '<button class="lp-edit-close" onclick="ofrTutupTanya_(\'lp-order-overlay\', lpTutupFormOrderBaru)" type="button" aria-label="Tutup">&#10005;</button>' +
      '</div>' +
      '<div class="lp-edit-modal-body">' +
        bannerStaff +
        '<div class="of-r-isi">' +
          '<div id="lp-order-items"></div>' +
          '<div class="of-form-section"><input type="date" id="lp-order-target"/><div class="of-jadwal" id="lp-order-jadwal"></div><div id="lp-order-kaink"></div>' +
            '<textarea id="lp-order-catatan" class="rjd-autogrow" rows="2"></textarea><input type="file" id="lp-order-file-lainnya" multiple="multiple"/></div>' +
        '</div>' +
      '</div>' +
      '<div class="lp-edit-modal-foot of-r-bar">' +
        '<div class="hidden of-r-galat" id="lp-order-error" role="alert"></div>' +
        '<button class="lp-edit-cancel" onclick="ofrTutupTanya_(\'lp-order-overlay\', lpTutupFormOrderBaru)" type="button">Batal</button>' +
        '<button id="lp-order-submit-btn" onclick="lpKirimOrderBaru()" type="button">Kirim order</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(overlay);
  document.body.style.overflow = "hidden";
  ofTambahItem("lp-order-items"); // mulai dengan 1 ITEM kosong
  rjdBindAutoGrowAll(overlay);
  ofrPasang_(overlay, { items: "lp-order-items", tanggal: "lp-order-target", jadwal: "lp-order-jadwal", kaink: "lp-order-kaink", catatan: "lp-order-catatan", berkas: "lp-order-file-lainnya", galat: "lp-order-error", tombol: "lp-order-submit-btn" });
  // Muat daftar artikel tersimpan klien ini buat autofill kartu ITEM.
  // HARUS sebelum `return false` -- pernah keliru ditaruh sesudahnya, jadi
  // kode mati yang tidak pernah jalan & selektornya tidak pernah muncul.
  ofMuatMasterArtikel_(window.LP_PROFIL_ID_KLIEN_SAAT_INI || null);
  return false;
}

function lpTutupFormOrderBaru(){
  var ov = document.getElementById("lp-order-overlay");
  if(ov) ov.remove();
  document.body.style.overflow = "";
}

/* @P16-B OR-7 (web, butuh gs >= @394): KUNCI KIRIM order. Server (submitOrderRequest_) menjawab
   kiriman kedua berkunci SAMA dengan nomor pengajuan yang lama (sudahTercatat) tanpa menulis & tanpa
   mengunggah lagi, selama 10 menit. Dulu tombol Kirim yang ditekan ulang sesudah jaringan putus
   melahirkan dua REQ + dua set unggahan, dan admin bisa menyetujui keduanya jadi dua PO.
   Kuncinya SATU per isian form -- dipakai ulang di setiap percobaan, dibuang sesudah sukses. */
function rjdKunciKirimBaru_(){
  try{ if(window.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID(); }catch(e){}
  return "k" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
}
/* @P18-A (v373, butuh gs >= @397) -- kunci kiriman untuk form TULIS lantai produksi & surat jalan.
   Kuncinya terikat ke ISIAN: selama isian sama, kunci sama (kiriman ulang sesudah jawaban hilang
   dijawab server dengan catatan yang sudah ada, bukan catatan kedua); isian berubah = kunci baru
   (itu kejadian lain -- dua gelaran identik berjarak menit bisa sah, jadi penahannya bukan isi).
   Dilepas saat server MENJAWAB (berhasil atau menolak); disimpan hanya saat jawabannya tidak
   sampai -- satu-satunya keadaan yang tidak diketahui. Beda dengan form order v371, yang kuncinya
   bertahan walau isian diubah: di sana satu pengisian form = satu order, apa pun isinya. */
function rjdKunciIsian_(nama, isian){
  const peta = window.RJD_KUNCI_ISIAN || (window.RJD_KUNCI_ISIAN = {});
  let sidik = "";
  try{ sidik = JSON.stringify(isian); }catch(e){ sidik = String(Math.random()); }
  const ada = peta[nama];
  if(ada && ada.sidik === sidik) return ada.kunci;
  const kunci = rjdKunciKirimBaru_();
  peta[nama] = { sidik: sidik, kunci: kunci };
  return kunci;
}
function rjdKunciLepas_(nama){
  if(window.RJD_KUNCI_ISIAN) delete window.RJD_KUNCI_ISIAN[nama];
}
/* Kiriman ulang yang ternyata sudah tercatat. Kalimatnya jujur tentang satu hal: kalau isian
   sempat diubah sesudah kiriman pertama, perubahan itu TIDAK ikut -- server menjawab dengan
   pengajuan yang lama, bukan menyimpan yang baru. */
function rjdPesanOrderSudahTercatat_(id){
  return "Order ini SUDAH tercatat dengan nomor " + id + " -- kiriman sebelumnya ternyata sampai ke server " +
    "walau jawabannya tidak sampai ke layar. Tidak ada order kedua yang dibuat.\n\n" +
    "Kalau Anda sempat mengubah isian sesudah kiriman pertama, perubahan itu BELUM ikut tersimpan -- " +
    "ubah lewat daftar Orderan atau hubungi admin.";
}
/* Jaringan putus: pesan yang menyuruh KIRIM LAGI, bukan "periksa dulu" -- dengan kunci kirim,
   kiriman ulang dari form yang sama justru jalan yang aman (plafon kuncinya 10 menit di server). */
var RJD_PESAN_ORDER_TIDAK_SAMPAI = "Jawaban server tidak sampai ke layar -- order MUNGKIN sudah tercatat. " +
  "Tekan Kirim order lagi tanpa menutup halaman/form ini: kiriman ulang dari isian yang sama dalam 10 menit " +
  "tidak akan tercatat dua kali.";

function lpOrderBaruError_(pesan){
  var el = document.getElementById("lp-order-error");
  if(!el) return;
  el.textContent = pesan;
  el.classList.remove("hidden");
}

async function lpKirimOrderBaru(){
  var btn = document.getElementById("lp-order-submit-btn");
  var errEl = document.getElementById("lp-order-error");
  if(errEl) errEl.classList.add("hidden");
  btn.disabled = true;
  btn.textContent = "Memproses...";

  var items;
  try{
    // Pakai versi ASYNC (bukan rjdKumpulkanItemsForm_) karena order BARU perlu
    // membaca file foto desain jadi base64. Dibatasi ke container modal.
    const mslh = ofCekItemBelumLengkap_("lp-order-items");
    if(mslh.length){
      lpOrderBaruError_("Ada item yang belum lengkap dan TIDAK akan tersimpan:\n\n- " + mslh.join("\n- "));
      btn.disabled = false; btn.textContent = "Kirim order";
      return;
    }
    items = await ofKumpulkanItemsAsync("lp-order-items");
  }catch(errBaca){
    lpOrderBaruError_(errBaca.message || "Gagal membaca file.");
    btn.disabled = false; btn.textContent = "Kirim order";
    return;
  }

  if(!items.length){
    lpOrderBaruError_("Isi minimal 1 item (Artikel & Warna wajib diisi) dengan minimal 1 ukuran.");
    btn.disabled = false; btn.textContent = "Kirim order";
    return;
  }
  var adaQty = items.some(function(it){
    return Object.keys(it.sizeQty).length > 0 || (it.detailAllSize && it.detailAllSize.trim() !== "");
  });
  if(!adaQty){
    lpOrderBaruError_("Isi jumlah (qty) minimal untuk 1 ukuran di salah satu item.");
    btn.disabled = false; btn.textContent = "Kirim order";
    return;
  }

  var fileLainnyaList = [];
  try{
    var inp = document.getElementById("lp-order-file-lainnya");
    fileLainnyaList = await ofBacaBanyakFileSebagaiBase64_(inp ? inp.files : null);
  }catch(e2){
    lpOrderBaruError_(e2.message || "Gagal membaca file.");
    btn.disabled = false; btn.textContent = "Kirim order";
    return;
  }

  // tipeKlien "Existing" & idKlien diambil backend dari sesi login (idToken) --
  // frontend TIDAK mengirim idKlien, biar nggak bisa dipakai menyamar jadi
  // klien lain (gerbangnya sama dengan submit dari halaman order).
  var payload = {
    tipeKlien: "Existing",
    targetTanggalKirim: (document.getElementById("lp-order-target").value || "").trim(),
    jadwalKirim: ofKumpulkanJadwalKirim_("lp-order-jadwal"),
    kainDariKlien: ofKumpulkanKainKlien_("lp-order-kaink"),
    catatanKlien: (document.getElementById("lp-order-catatan").value || "").trim(),
    items: items,
    fileLainnyaList: fileLainnyaList
  };

  // Staff: kirim idKlienDipilih supaya order tercatat atas nama klien yang
  // sedang dibuka. Backend cuma menghormati field ini kalau pengirimnya
  // TERVERIFIKASI staff -- klien biasa nggak bisa menyamar (gerbangnya di
  // doPost submitOrderRequest, sama dengan mode staff di /p/order.html).
  // @P16-B: kunci diikat ke OVERLAY modal -- lahir saat modal dibuka pertama kali dikirim, ikut
  // lenyap saat modal ditutup. Tanpa variabel global yang bisa terbawa ke order berikutnya.
  var ovKunci = document.getElementById("lp-order-overlay");
  if(ovKunci && !ovKunci.dataset.kunciKirim) ovKunci.dataset.kunciKirim = rjdKunciKirimBaru_();
  if(ovKunci) payload.kunciKirim = ovKunci.dataset.kunciKirim;
  var bodyKirim = { idToken: lpIdTokenUniversal_(), action: "submitOrderRequest", payload: payload };
  if(window.LP_ROLE === "internal" && window.LP_PROFIL_ID_KLIEN_SAAT_INI){
    bodyKirim.idKlienDipilih = window.LP_PROFIL_ID_KLIEN_SAAT_INI;
  }

  fetch(lpApiUrlUniversal_(), {
    method: "POST",
    body: JSON.stringify(bodyKirim)
  })
  .then(function(r){ return r.json(); })
  .then(function(data){
    if(data.success){
      lpTutupFormOrderBaru();
      lpLepasSaringanOrderan_();
      alert(data.sudahTercatat ? rjdPesanOrderSudahTercatat_(data.idOrderRequest)
        : "Order berhasil dikirim.\nNomor pengajuan: " + data.idOrderRequest +
          "\n\nTim kami akan meninjau pengajuan ini dan menghubungi Anda lewat WhatsApp.");
      if(typeof lpFetchProfilDanOrderan === "function"){
        lpFetchProfilDanOrderan(window.LP_PROFIL_ID_KLIEN_SAAT_INI || null);
      }
    } else {
      lpOrderBaruError_(data.error || "Gagal mengirim order.");
      btn.disabled = false; btn.textContent = "Kirim order";
    }
  })
  .catch(function(){
    lpOrderBaruError_(RJD_PESAN_ORDER_TIDAK_SAMPAI);   // @P16-B: kirim ulang dari form yang sama aman
    btn.disabled = false; btn.textContent = "Kirim order";
  });
}

function lpBukaEditOrder(idOrderRequest){
  const g = (window.LP_ORDERAN_MAP || {})[idOrderRequest];
  if(!g){ alert("Data order tidak ditemukan, coba refresh."); return; }

  // Isi modal pakai KOMPONEN FORM ORDER YANG ASLI (ofTambahItem/ofTambahWarna
  // dari blok global) -- bukan tiruan. Jadi tata letak, urutan field, preset
  // ukuran, tombol "+ Tambah Warna"/"+ ITEM" semuanya identik dengan
  // /p/order.html, dan otomatis ikut kalau form order diperbarui.
  // File Lainnya yang sudah ada ditampilkan biar klien tahu lampirannya masih
  // tersimpan (pola sama dengan "Foto tersimpan" di tiap Warna).
  var thumbsFile = rjdBuildThumbHtml_(g.urlFileLainnya, "\uD83D\uDCCE", "File");
  var fileLamaHtml = thumbsFile
    ? '<div class="of-foto-lama"><div class="of-foto-lama-lbl">File tersimpan</div>' +
      '<div class="rjd-thumb-row">' + thumbsFile + '</div></div>'
    : '';

  const overlay = document.createElement("div");
  overlay.className = "lp-edit-overlay";
  overlay.id = "lp-edit-overlay";
  overlay.innerHTML =
    '<div class="lp-edit-modal">' +
      '<div class="lp-edit-modal-head">' +
        '<div><div class="lp-edit-modal-title">Edit Order</div>' +
        '<div class="lp-edit-modal-sub">' + rjdEscapeHtml_(g.idOrderRequest) + '</div></div>' +
        '<button class="lp-edit-close" onclick="ofrTutupTanya_(\'lp-edit-overlay\', lpTutupEditOrder)" type="button" aria-label="Tutup">&#10005;</button>' +
      '</div>' +
      '<div class="lp-edit-modal-body">' +
        '<div class="of-r-isi">' +
          '<div id="lp-edit-items"></div>' +
          '<div class="of-form-section">' +
            // WAJIB input type="date" (bukan teks). g.targetTanggalKirim itu sudah
            // diformat buat tampilan ("22 Agustus 2026") -- kalau dipakai di input
            // teks lalu disimpan balik, kolom tanggal di sheet keisi TEKS dan
            // Deadline Pengiriman di SD Purchase Order jadi "tidak valid".
            // Pakai versi ISO dari backend (targetTanggalKirimIso).
            '<input type="date" id="lp-edit-target" value="' + rjdEscapeHtml_(rjdTanggalKeIso_(g)) + '"/>' +
            '<div class="of-jadwal" id="lp-edit-jadwal"></div><div id="lp-edit-kaink"></div>' +
            '<textarea id="lp-edit-catatan-klien" class="rjd-autogrow" rows="2">' + rjdEscapeHtml_(g.catatanKlien || "") + '</textarea>' +
            '<input type="file" id="lp-edit-file-lainnya" multiple="multiple"/>' +
          '</div>' +
          '<div class="lp-edit-note-info">Harga ditentukan admin, tidak bisa diubah dari sini.</div>' +
        '</div>' +
      '</div>' +
      '<div class="lp-edit-modal-foot of-r-bar">' +
        '<div class="hidden of-r-galat" id="lp-edit-error" role="alert"></div>' +
        '<button class="lp-edit-cancel" onclick="ofrTutupTanya_(\'lp-edit-overlay\', lpTutupEditOrder)" type="button">Batal</button>' +
        '<button id="lp-edit-save-btn" onclick="lpSimpanEditOrder(\'' + rjdAttrJs_(g.idOrderRequest) + '\')" type="button">Simpan perubahan</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(overlay);
  document.body.style.overflow = "hidden";
  rjdIsiFormDariOrder_("lp-edit-items", g.items);
  ofMuatMasterArtikel_(g.idKlien || null);
  ofRenderJadwalKirim_("lp-edit-jadwal", g.jadwalKirim);
  ofRenderKainKlien_("lp-edit-kaink", g.kainDariKlien);
  rjdBindAutoGrowAll(overlay);
  ofrPasang_(overlay, { items: "lp-edit-items", tanggal: "lp-edit-target", jadwal: "lp-edit-jadwal", kaink: "lp-edit-kaink", catatan: "lp-edit-catatan-klien", berkas: "lp-edit-file-lainnya", galat: "lp-edit-error", tombol: "lp-edit-save-btn", simpan: true, berkasLama: fileLamaHtml });
}

function lpTutupEditOrder(){
  const ov = document.getElementById("lp-edit-overlay");
  if(ov) ov.remove();
  document.body.style.overflow = "";
}

/** Pesan gagal Edit Order di bilah tombolnya; teks kosong = disembunyikan. */
function lpGalatEdit_(teks){ const e = document.getElementById("lp-edit-error"); if(e){ e.textContent = teks; e.classList.toggle("hidden", !teks); } }

async function lpSimpanEditOrder(idOrderRequest){
  lpGalatEdit_("");
  const btn = document.getElementById("lp-edit-save-btn");
  if(btn){ btn.disabled = true; btn.textContent = "Menyimpan..."; }

  // Pakai pengumpul ASYNC (sama dengan form order & modal order baru) supaya
  // upload Foto Desain ikut terbaca. Versi sinkron yang lama nggak baca file --
  // itu sebabnya upload di modal edit sebelumnya nggak berfungsi.
  let items;
  try{
    const mslh = ofCekItemBelumLengkap_("lp-edit-items");
    if(mslh.length){
      lpGalatEdit_("Ada item yang belum lengkap dan TIDAK akan tersimpan:\n\n- " + mslh.join("\n- "));
      if(btn){ btn.disabled = false; btn.textContent = "Simpan perubahan"; }
      return;
    }
    items = await ofKumpulkanItemsAsync("lp-edit-items");
  }catch(errBaca){
    lpGalatEdit_(errBaca.message || "Gagal membaca file.");
    if(btn){ btn.disabled = false; btn.textContent = "Simpan perubahan"; }
    return;
  }

  if(!items.length){
    lpGalatEdit_("Isi minimal 1 item (Artikel & Warna wajib) dengan minimal 1 ukuran.");
    if(btn){ btn.disabled = false; btn.textContent = "Simpan perubahan"; }
    return;
  }
  const adaQty = items.some(function(it){
    return Object.keys(it.sizeQty).length > 0 || (it.detailAllSize && it.detailAllSize.trim() !== "");
  });
  if(!adaQty){
    lpGalatEdit_("Isi jumlah (qty) minimal untuk 1 ukuran.");
    if(btn){ btn.disabled = false; btn.textContent = "Simpan perubahan"; }
    return;
  }

  let fileLainnyaList = [];
  try{
    const inpFile = document.getElementById("lp-edit-file-lainnya");
    fileLainnyaList = await ofBacaBanyakFileSebagaiBase64_(inpFile ? inpFile.files : null);
  }catch(e2){
    lpGalatEdit_(e2.message || "Gagal membaca file.");
    if(btn){ btn.disabled = false; btn.textContent = "Simpan perubahan"; }
    return;
  }

  fetch(lpApiUrlUniversal_(), {
    method: "POST",
    body: JSON.stringify({
      idToken: lpIdTokenUniversal_(),
      action: "rewriteOrderRequest",
      idOrderRequest: idOrderRequest,
      payload: {
        targetTanggalKirim: (document.getElementById("lp-edit-target").value || "").trim(),
        jadwalKirim: ofKumpulkanJadwalKirim_("lp-edit-jadwal"),
        kainDariKlien: ofKumpulkanKainKlien_("lp-edit-kaink"),
        catatanKlien: (document.getElementById("lp-edit-catatan-klien").value || "").trim(),
        items: items,
        fileLainnyaList: fileLainnyaList
      }
    })
  })
  .then(function(r){ return r.json(); })
  .then(function(data){
    if(data.success){
      lpTutupEditOrder();
      if(typeof lpFetchProfilDanOrderan === "function"){
        lpFetchProfilDanOrderan(window.LP_PROFIL_ID_KLIEN_SAAT_INI || null);
      }
    } else {
      lpGalatEdit_(data.error || "Gagal menyimpan perubahan.");
      if(btn){ btn.disabled = false; btn.textContent = "Simpan perubahan"; }
    }
  })
  .catch(function(){
    lpGalatEdit_("Gagal menghubungi server. Coba lagi.");
    if(btn){ btn.disabled = false; btn.textContent = "Simpan perubahan"; }
  });
}

// Size yang ditampilkan di editor -- sama daftar dengan ORDER_REQUEST_SIZE_KOLOM
// backend (tanpa "All Size" yang jarang & bikin baris kepanjangan; kalau perlu
// All Size / ukuran non-standar, klien tulis di "Catatan item ini").
var LP_ORDER_EDIT_SIZES = ["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL"];

/* ============================================================
 * KOMPONEN ORDER MASUK -- proofing pengajuan order klien
 * ============================================================
 * PINDAH KE SINI dari simpro-dashboard.js di v339, waktu subtab "Orderan
 * Masuk" ditambahkan ke halaman Produksi. Dua halaman, SATU salinan --
 * kalau dibiarkan di dashboard.js, halaman produksi harus menyalinnya, dan
 * dua salinan satu barang adalah bagaimana bug "kan sudah diperbaiki"
 * lahir setengah tahun kemudian.
 *
 * KENAPA DI BERKAS INI, bukan di berkas sendiri. Komponen ini dibangun DI
 * ATAS komponen form order yang sudah tinggal di sini juga
 * (rjdIsiFormDariOrder_, rjdGroupOrderItems_, kelas of-* di
 * simpro-global.css) -- yang dipakai bersama /p/order.html, modal Ajukan,
 * dan modal Edit. Jadi rumahnya memang sudah di sini; yang pindah cuma
 * separuh ADMIN-nya. Berkas baru berarti menambah entri di VERSI.json DAN
 * HALAMAN_CADANGAN di loader -> loader berubah -> tempel template manual
 * sekali, dan gagalnya sunyi.
 *
 * HARGA yang dibayar, biar tercatat: +6,2 KB gzip di berkas yang dimuat
 * SEMUA halaman, Portal Klien termasuk. Kalau nanti global.js dipecah,
 * blok ini salah satu yang keluar pertama.
 *
 * PREFIX tetap `om`, bukan `rjd`. Sepuluh nama fungsi yang dipindah dirujuk dari
 * string onclick yang dihasilkan omRenderList/omBukaModalProofing sendiri;
 * menggantinya berarti menyunting string HTML, risiko tanpa imbalan.
 * Sudah dipastikan tidak bertabrakan: grep om[A-Z]/OM_ atas 15 berkas
 * frontend -> nol di luar blok ini.
 *
 * PINTU MASUK SATU-SATUNYA: omRender_(konf). Pemanggil menyebut alamat
 * API, token, dan id elemennya sendiri -- dashboard dan produksi punya id
 * yang berbeda. Sesudah render pertama, omRender_() tanpa argumen memuat
 * ulang dengan konfigurasi yang sama (dipakai semua aksi tulis di bawah).
 *
 * GERBANG: TIDAK ADA DI SINI, dan itu disengaja. Keenam rutenya berarea
 * "order" / "keuangan" di AREA_PER_AKSI (akses-role.gs) -- cuma peran full
 * & admin yang lolos, peran produksi & finance ditolak server. Menyembunyikan
 * tombol bukan pengaman; yang menolak tetap pastikanBoleh_.
 * ============================================================ */
var OM_KONF = null;

/* Elemen tujuan render. Kalau id-nya tidak ada di halaman ini, kembalikan div
   LEPAS supaya satu id yang hilang tidak melempar dan mematikan seluruh
   render. TAPI JANGAN SUNYI: dicatat sekali ke konsol per kunci, karena jalur
   yang tidak bisa memberi tahu kalau ia tidak aktif suatu hari mati tanpa ada
   yang sadar. */
var OM_EL_HILANG = {};
function omEl_(kunci) {
  var id = OM_KONF && OM_KONF[kunci];
  var el = id ? document.getElementById(id) : null;
  if (el) return el;
  if (!OM_EL_HILANG[kunci]) {
    OM_EL_HILANG[kunci] = true;
    try {
      console.warn("[order-masuk] elemen " + kunci + " (id " + (id || "TIDAK DISEBUT") +
        ") tidak ada di halaman ini -- hasil render dibuang.");
    } catch (e) { /* konsol tidak wajib ada */ }
  }
  return document.createElement("div");
}

/* NISAN: omSetLencana_ + opsi `idBadge` DIHAPUS di v340.
   Ia memasang angka ke SEBUAH ELEMEN, dan itu hanya benar kalau elemennya
   bertahan. Lencana dashboard hilang bersama tabnya; lencana halaman produksi
   ada di tombol FASE, yang dirender ulang tiap ganti tab -- elemen yang diisi
   sekali akan terhapus pada render berikutnya. Penggantinya window.OM_PERLU_AKSI
   (satu angka, satu definisi) yang dibaca spRenderFase_ tiap kali merender. */

const OM_STATUS_CLASS = {
  "Pending": "om-status-pending",
  "Menunggu Verifikasi Klien Baru": "om-status-menunggu-verifikasi",
  "Disetujui": "om-status-disetujui",
  "Ditolak": "om-status-ditolak",
  "Revisi Diminta": "om-status-pending"
};

// Label tampilan badge -- dipisah dari g.status (nilai data mentah yg dipakai buat logika).
// "Pending" ditampilkan "Menunggu Proofing" biar sejajar gayanya dgn "Menunggu Verifikasi
// Klien Baru" (dua-duanya status nunggu -> dua-duanya "Menunggu X"). Ganti label doang,
// status aslinya nggak disentuh, jadi filter/aksi yg baca g.status tetap jalan.
const OM_STATUS_LABEL = {
  "Pending": "Menunggu Proofing",
  "Menunggu Verifikasi Klien Baru": "Menunggu Verifikasi Klien Baru",
  "Disetujui": "Disetujui",
  "Ditolak": "Ditolak",
  "Revisi Diminta": "Revisi Diminta"
};

// NISAN 1 Des 2026: OM_SIZE_KOLOM dihapus -- satu-satunya pemakainya (total pcs di omRenderList) kini lewat rjdTotalQtyWarna_,
// yang juga menghitung ukuran berlabel (Detail All Size).

/**
 * Kail sesudah render, DIPANGGIL DI KETIGA JALUR -- sukses, server menolak, dan
 * jaringan putus -- dengan penanda `berhasil`.
 *
 * Kenapa ketiganya, bukan cuma sukses: pemanggil memakai kail ini untuk melepas
 * keadaan "sedang memuat". Kalau jalur gagal tidak memanggilnya, penanda itu
 * menempel selamanya dan pemuatan berikutnya diblokir oleh penjaganya sendiri --
 * panel tertahan di pesan galat sampai halaman dimuat ulang. Cacat itu ditemukan
 * saat merancang ujinya, bukan sesudah dipakai orang (v340).
 */
function omKail_(berhasil) {
  if (!OM_KONF || typeof OM_KONF.sesudahRender !== "function") return;
  try { OM_KONF.sesudahRender(window.OM_DAFTAR || [], !!berhasil); }
  catch (e) { try { console.warn("[order-masuk] sesudahRender gagal: " + e.message); } catch (e2) {} }
}

function omRender_(konf){
  if (konf) OM_KONF = konf;
  if (!OM_KONF) return;
  fetch(OM_KONF.api, {
    method: "POST",
    body: JSON.stringify({ idToken: OM_KONF.token, action: "getOrderRequests" })
  })
  .then(function(r){ return r.json(); })
  .then(function(data){
    if(!data.success){
      omEl_("idList").innerHTML =
        '<p style="color:var(--ink-soft);font-size:13px;padding:16px">' + rjdEscapeHtml_(data.error || "Gagal memuat order masuk.") + '</p>';
      omKail_(false);
      return;
    }
    window.OM_DAFTAR = data.daftar || [];
    omRenderSummary(window.OM_DAFTAR);
    omRenderList(window.OM_DAFTAR);
    const perluAksi = window.OM_DAFTAR.filter(function(g){
      return g.status === "Pending" || g.status === "Menunggu Verifikasi Klien Baru";
    }).length;
    // SATU definisi "perlu aksi", dibaca pemanggil. Sebelum v340 angka ini
    // dipasang ke elemen lencana lewat omSetLencana_(idBadge); lencana dashboard
    // ikut hilang bersama tabnya, dan lencana halaman produksi ditaruh di tombol
    // FASE yang dirender ulang tiap ganti tab -- elemen yang diisi sekali akan
    // terhapus. Jadi yang diekspor angkanya, dan yang merendernya spRenderFase_.
    window.OM_PERLU_AKSI = perluAksi;
    omKail_(true);
  })
  .catch(function(){
    omEl_("idList").innerHTML =
      '<p style="color:var(--ink-soft);font-size:13px;padding:16px">Gagal menghubungi server.</p>';
    omKail_(false);
  });
}

/* Tiga hitungan di atas daftar. Kelas om-stat-* dipasang BERSAMA db-stat-*,
   bukan menggantikannya -- lihat alasannya di blok CSS om-stat-* di
   simpro-global.css. Singkatnya: db-stat-* dipakai 14 kali oleh section
   dashboard lain dan tinggal di simpro-dashboard.css, jadi menggantinya
   berarti mempertaruhkan tampilan dashboard demi halaman lain. */
/* NISAN: omKlikKartu_ + opsi `bukaDi` DIHAPUS di v340.
   Keduanya hidup satu hari. Fungsinya menautkan kartu di halaman produksi ke
   halaman dashboard, karena modal proofing di sana tampil separuh bergaya --
   74 dari 77 kelasnya beda (terukur v339). v340 mengkonsolidasikan 105 aturan
   komponen form ke simpro-global.css, jadi modalnya kini terbuka DI TEMPAT dan
   penautannya tidak punya alasan lagi. Ikut dibuang: dbBukaOrderMasukDariHash_
   di simpro-dashboard.js (pembaca hash di ujung lain). */

function omRenderSummary(daftar){
  const jumlahPending = daftar.filter(function(g){ return g.status === "Pending"; }).length;
  const jumlahVerifikasi = daftar.filter(function(g){ return g.status === "Menunggu Verifikasi Klien Baru"; }).length;
  const jumlahDisetujui = daftar.filter(function(g){ return g.status === "Disetujui"; }).length;
  omEl_("idSummary").innerHTML =
    '<div class="db-stat-card om-stat-card" style="background:#FCF3E3;border:1px solid #EBCFA0"><div class="db-stat-num om-stat-num" style="color:#8A5D1F">' + jumlahPending + '</div><div class="db-stat-label om-stat-label" style="color:#8A5D1F">MENUNGGU PROOFING</div></div>' +
    '<div class="db-stat-card om-stat-card" style="background:#E6ECF5;border:1px solid #A9BEDD"><div class="db-stat-num om-stat-num" style="color:#1F3A66">' + jumlahVerifikasi + '</div><div class="db-stat-label om-stat-label" style="color:#1F3A66">KLIEN BARU PERLU VERIFIKASI</div></div>' +
    '<div class="db-stat-card om-stat-card" style="background:#E3EFE6;border:1px solid #B7D6BE"><div class="db-stat-num om-stat-num" style="color:#2C6B3F">' + jumlahDisetujui + '</div><div class="db-stat-label om-stat-label" style="color:#2C6B3F">SUDAH DISETUJUI</div></div>';
}

function omRenderList(daftar){
  const el = omEl_("idList");
  if(!daftar.length){
    el.innerHTML = '<p style="color:var(--ink-soft);font-size:13px;padding:16px">Belum ada order masuk.</p>';
    return;
  }
  el.innerHTML = daftar.map(function(g, idx){
    const statusClass = OM_STATUS_CLASS[g.status] || "om-status-pending";
    const totalQty = g.items.reduce(function(sum, it){ return sum + rjdTotalQtyWarna_(it); }, 0);   // 1 Des 2026: ikut Detail All Size
    const grupItem = rjdGroupOrderItems_(g.items);
    const jumlahItem = grupItem.length;
    const labelIsi = jumlahItem + ' item &#183; ' + g.items.length + ' warna &#183; ' + totalQty + ' pcs';
    // v382 (permintaan Femri 27 Sep 2026): nama item (artikel + style) DI KARTU. Sebelumnya kartu hanya
    // menyebut klien & qty, jadi mencari "Raissa" di 19 pengajuan berarti membuka satu per satu. Dipangkas
    // ke 3 item pertama + "+N lainnya" -- pola yang sama dengan kolom Artikel di Orderan Berjalan.
    const namaItem = grupItem.map(function(it){
      return [it.artikel, it.style].map(function(x){ return String(x || "").trim(); }).filter(Boolean).join(" / ");
    }).filter(Boolean);
    const labelItem = namaItem.length
      ? namaItem.slice(0, 3).map(rjdEscapeHtml_).join(' &#183; ') +
        (namaItem.length > 3 ? ' <span class="om-group-item-lebih">+' + (namaItem.length - 3) + ' lainnya</span>' : '')
      : '<span class="om-group-item-lebih">(item belum bernama)</span>';
    // Klik kartu -> MODAL PROOFING (dulu: buka-tutup detail inline). Modal
    // memakai komponen form yang sama dengan Form Order & Edit Order, jadi
    // tampilan proofing seragam dengan sisa sistem.
    return '<div class="om-group-card" id="om-group-' + idx + '">' +
      '<div class="om-group-head" onclick="omBukaModalProofing(' + idx + ')" title="Buka proofing order ini">' +
        '<div>' +
          // Semua medan pengajuan di daftar & modal ini tampil sebagai TEKS (rjdEscapeHtml_), medan baru juga wajib begitu -- dijaga jalan224 blok X.
          '<span class="om-group-nama">' + rjdEscapeHtml_(g.namaKlien || g.namaPerusahaanBaru || "(tanpa nama)") + '</span>' +
          '<div class="om-group-item">' + labelItem + '</div>' +
          '<div class="om-group-meta">' + labelIsi + ' &#183; Target kirim: ' + rjdEscapeHtml_(g.targetTanggalKirim || "-") + '</div>' +
          '<div class="om-group-meta">Diajukan: ' + rjdEscapeHtml_(g.diajukanOleh || "-") + '</div>' +
        '</div>' +
        '<span class="om-status-badge ' + statusClass + '">' + rjdEscapeHtml_(OM_STATUS_LABEL[g.status] || g.status) + '</span>' +
      '</div>' +
      '<div style="padding:0 16px 12px;display:flex;gap:16px;flex-wrap:wrap" onclick="event.stopPropagation()">' +
        '<a class="lp-cetak-link" href="/p/cetak.html?jenis=konfirmasiorder&id=' + encodeURIComponent(g.idOrderRequest) + '" target="_blank">&#128424; Cetak Konfirmasi Order</a>' +
        // SPK STAFF ONLY -- sengaja cuma di Dashboard, TIDAK di kartu Orderan
        // Portal Klien. Backend juga menolak kalau klien memaksa buka URL-nya.
        '<a class="lp-cetak-link" href="/p/cetak.html?jenis=spk&id=' + encodeURIComponent(g.idOrderRequest) + '" target="_blank">&#128736; Cetak SPK</a>' +
      '</div>' +
    '</div>';
  }).join("");
}

/**
 * Susun HTML buat 1 slot lampiran yang isinya BISA lebih dari 1 URL (digabung
 * 1 sel sheet, dipisah "; " -- lihat simpanBanyakFileKeDrive_ di backend).
 * Sekarang dirender jadi THUMBNAIL (bukan link teks lagi) biar admin bisa lihat
 * desainnya langsung tanpa buka tab satu-satu. Logikanya didelegasikan ke
 * rjdBuildThumbHtml_() di blok global -- 1 salinan, dipakai bareng sama daftar
 * Orderan di tracking/Detail Klien. Tiap file tetap dapet nomor urut sendiri
 * ("Foto Desain 1", "Foto Desain 2", dst) & tetap bisa diklik buka file aslinya.
 */
function omBuildLampiranLinksHtml_(urlGabungan, ikon, labelDasar){
  const html = rjdBuildThumbHtml_(urlGabungan, ikon, labelDasar);
  return html ? '<div class="rjd-thumb-row">' + html + '</div>' : "";
}


/* ============ MODAL PROOFING (Dashboard > Order Masuk) ============
   Memakai KOMPONEN FORM ORDER yang sama dengan /p/order.html, modal "Ajukan
   Order Baru", dan modal "Edit Order" -- jadi susunan & urutan fieldnya identik
   di seluruh sistem. Bedanya cuma dua, dan dua-duanya memang wewenang admin:
     1. Ada kolom HARGA per Warna (opsi {harga:true})
     2. Ada tombol aksi proofing: Setujui / Tolak / Hapus
   Simpan memakai rute rewriteOrderRequest -- SAMA dengan modal Edit. Staff lolos
   gerbang izin, dan cuma staff yang harganya dihormati backend. Satu jalur
   simpan buat semua form. */
function omBukaModalProofing(idx){
  // Sumbernya window.OM_DAFTAR -- array yang SAMA yang dipakai omRenderList,
  // jadi idx dari kartu pasti cocok (daftarnya nggak difilter sebelum di-render).
  var g = (window.OM_DAFTAR || [])[idx];
  if(!g){ alert("Data order tidak ditemukan, coba Refresh."); return; }

  var klienBaruBelumVerif = (g.tipeKlien === "Baru" && g.status === "Menunggu Verifikasi Klien Baru");

  // Blok verifikasi klien baru -- gerbang sebelum order boleh diproofing.
  var verifHtml = klienBaruBelumVerif
    ? '<div class="om-verif-box">' +
        '<div class="om-verif-judul">Klien Baru &#183; perlu diverifikasi dulu</div>' +
        '<div class="om-verify-fields">' +
          '<input id="om-verify-nama-' + idx + '" placeholder="Nama resmi" value="' + rjdEscapeHtml_(g.namaPerusahaanBaru || "") + '"/>' +
          '<input id="om-verify-kontak-' + idx + '" placeholder="Kontak Person" value="' + rjdEscapeHtml_(g.picBaru || "") + '"/>' +
          '<input id="om-verify-tlp-' + idx + '" placeholder="No Telepon/WA" value="' + rjdEscapeHtml_(g.noWaBaru || "") + '"/>' +
          '<input id="om-verify-email-' + idx + '" placeholder="Email" value="' + rjdEscapeHtml_(g.emailBaru || "") + '"/>' +
        '</div>' +
        '<p class="om-verif-catatan">Order baru bisa disetujui jadi PO setelah klien ini punya Client ID.</p>' +
      '</div>'
    : '';

  var lampiran = omBuildLampiranLinksHtml_(g.urlFileLainnya, "\uD83D\uDCCE", "File Lainnya");
  var lampiranHtml = lampiran
    ? '<div class="of-foto-lama" style="margin-top:14px"><div class="of-foto-lama-lbl">Lampiran pengajuan</div>' +
      '<div class="rjd-thumb-row">' + lampiran + '</div></div>'
    : '';
  // Admin juga perlu bisa MENAMBAH/MENGGANTI lampiran level pengajuan saat proofing
  // (misal nyusulin size pack dari klien). Sebelumnya lampiran cuma bisa dilihat,
  // nggak bisa diunggah dari sini.
  var lampiranUploadHtml =
    '<label style="display:block;margin-top:14px"><span id="om-proofing-file-lbl">' +
      (lampiran
        ? 'Ganti Lampiran Pengajuan (opsional -- kalau diisi, lampiran di atas akan DIGANTI)'
        : 'Lampiran Pengajuan (opsional, misal size pack, foto referensi umum)') +
    '</span><input type="file" id="om-proofing-file" multiple="multiple"/></label>';

  // Tombol aksi -- beda per status, sama persis aturannya dengan versi lama.
  var aksiHtml;
  if(klienBaruBelumVerif){
    aksiHtml =
      '<button class="om-btn om-btn-success" onclick="omVerifikasiKlien(\'' + rjdAttrJs_(g.idOrderRequest) + '\', ' + idx + ', true)" type="button">Terima &amp; Buat Client ID</button>' +
      '<button class="om-btn om-btn-danger" onclick="omVerifikasiKlien(\'' + rjdAttrJs_(g.idOrderRequest) + '\', ' + idx + ', false)" type="button">Tolak Pengajuan</button>' +
      '<button class="om-btn" onclick="omHapus(\'' + rjdAttrJs_(g.idOrderRequest) + '\')" style="color:#8f2c22" type="button">Hapus</button>';
  } else if(g.status === "Pending"){
    aksiHtml =
      '<button class="lp-edit-save" id="om-simpan-btn" onclick="omSimpanProofing(\'' + rjdAttrJs_(g.idOrderRequest) + '\')" type="button">Simpan Perubahan</button>' +
      '<button class="om-btn om-btn-success" onclick="omApprove(\'' + rjdAttrJs_(g.idOrderRequest) + '\')" type="button">Setujui Order</button>' +
      '<button class="om-btn om-btn-danger" onclick="omReject(\'' + rjdAttrJs_(g.idOrderRequest) + '\')" type="button">Tolak</button>' +
      '<button class="om-btn" onclick="omHapus(\'' + rjdAttrJs_(g.idOrderRequest) + '\')" style="color:#8f2c22" type="button">Hapus</button>';
  } else if(g.status === "Disetujui"){
    aksiHtml = '<span class="om-status-final">&#10003; Sudah jadi PO: <b>' + rjdEscapeHtml_(g.idPurchaseOrderHasil || "-") + '</b></span>';
  } else {
    aksiHtml = '<button class="om-btn" onclick="omHapus(\'' + rjdAttrJs_(g.idOrderRequest) + '\')" style="color:#8f2c22" type="button">Hapus</button>';
  }

  var overlay = document.createElement("div");
  overlay.className = "lp-edit-overlay";
  overlay.id = "om-proofing-overlay";
  overlay.innerHTML =
    '<div class="lp-edit-modal">' +
      '<div class="lp-edit-modal-head">' +
        '<div><div class="lp-edit-modal-title">Proofing Order</div>' +
        '<div class="lp-edit-modal-sub">' + rjdEscapeHtml_(g.namaKlien || g.namaPerusahaanBaru || "(tanpa nama)") + ' &#183; ' + rjdEscapeHtml_(g.idOrderRequest) + '</div></div>' +
        '<button class="lp-edit-close" onclick="omTutupModalProofing()" type="button">&#10005;</button>' +
      '</div>' +
      '<div class="lp-edit-modal-body">' +
        verifHtml +
        '<div id="om-proofing-items"></div>' +
        (klienBaruBelumVerif ? '' : '<button class="of-add-item-btn" onclick="ofTambahItem(\'om-proofing-items\', null, {harga:true})" type="button">+ ITEM</button>') +
        '<div class="of-form-section" style="margin-top:4px">' +
          '<h4>Detail Pengiriman</h4>' +
          '<label style="display:block">Target Tanggal Kirim <span class="of-hint-akhir">(deadline akhir)</span><input type="date" id="om-proofing-target" value="' + rjdTanggalKeIso_(g) + '"/></label>' +
          '<div class="of-jadwal-wrap">' +'<div class="of-jadwal-lbl">Jadwal Kirim Bertahap (opsional -- isi kalau pengiriman dipecah)</div>' +'<div class="of-jadwal" id="om-proofing-jadwal"></div>' +'<button class="of-jadwal-add" onclick="ofTambahBarisJadwal_(\'om-proofing-jadwal\')" type="button">+ Tambah Tahap</button>' +'</div>' +
          '<div class="of-jadwal-wrap">' +'<div class="of-jadwal-lbl">Estimasi Kain Dari Klien (opsional -- perkiraan kain yang akan dikirim klien)</div>' +'<div id="om-proofing-kaink"></div>' +'<button class="of-jadwal-add" onclick="ofTambahBarisKainKlien_(\'om-proofing-kaink\')" type="button">+ Tambah Kain</button>' +'</div>' +
          // Catatan klien ditaruh DI SINI supaya letaknya sama dengan modal Edit
          // Order (di bagian Detail Pengiriman, bukan menumpuk di atas sebelum
          // daftar ITEM). Di proofing sifatnya BACA SAJA -- ini catatan klien,
          // admin punya kolom sendiri. pre-wrap dipakai supaya ENTER & baris
          // kosong yang diketik klien tampil apa adanya.
          // Catatan klien BISA DIEDIT admin. Dulu tampil baca-saja, padahal saat
          // proofing admin sering perlu merapikan/menambah keterangan yang
          // disepakati lewat telepon -- kalau tidak, koreksinya cuma ada di
          // kepala admin dan tidak ikut tercetak di dokumen.
          '<label style="display:block;margin-top:14px">Catatan Klien' +
            '<textarea id="om-proofing-catatan-klien" class="rjd-autogrow" rows="3">' +
            rjdEscapeHtml_(g.catatanKlien || "") + '</textarea></label>' +
        '</div>' +
        lampiranHtml +
        (klienBaruBelumVerif ? '' : lampiranUploadHtml) +
      '</div>' +
      '<div class="lp-edit-modal-foot om-proofing-foot">' +
        '<button class="lp-edit-cancel" onclick="omTutupModalProofing()" type="button">Tutup</button>' +
        aksiHtml +
      '</div>' +
    '</div>';
  document.body.appendChild(overlay);
  document.body.style.overflow = "hidden";
  // Order yang dibuka sebelumnya bisa milik klien lain: daftarnya dikosongkan SEBELUM kartu itemnya dibuat, pilihannya muncul lagi saat jawaban tiba.
  window.RJD_MASTER_ARTIKEL = []; window.RJD_MASTER_ARTIKEL_DIMUAT = false;
  rjdIsiFormDariOrder_("om-proofing-items", g.items, { harga: true });

  // Saran kain & warna untuk baris Estimasi Kain Dari Klien. Diambil dari
  // pengajuan ini sendiri -- supaya nama yang sudah diketik di bagian item
  // tidak diketik ulang dengan ejaan berbeda di bagian kain.
  if (typeof ofSetSaranKain_ === "function") {
    const kain = [];
    (g.items || []).forEach(function (it) {
      (it.komposisiKain || []).forEach(function (k) {
        if (k.nama && kain.indexOf(k.nama) === -1) kain.push(k.nama);
      });
    });
    ofSetSaranKain_(kain);
  }
  if (typeof ofSetSaranWarna_ === "function") {
    const warna = [];
    (g.items || []).forEach(function (it) {
      (it.warnaList || []).forEach(function (w) {
        if (w.warna && warna.indexOf(w.warna) === -1) warna.push(w.warna);
      });
    });
    ofSetSaranWarna_(warna);
  }
  ofMuatMasterArtikel_(g.idKlien || null, OM_KONF);   // sesi yang sama dengan Setujui dan Tolak
  ofRenderJadwalKirim_("om-proofing-jadwal", g.jadwalKirim);
  ofRenderKainKlien_("om-proofing-kaink", g.kainDariKlien);
  rjdBindAutoGrowAll(overlay);
}

function omTutupModalProofing(){
  var ov = document.getElementById("om-proofing-overlay");
  if(ov) ov.remove();
  document.body.style.overflow = "";
}

/** Simpan perubahan proofing -- jalur SAMA dengan modal Edit (rewriteOrderRequest). */
async function omSimpanProofing(idOrderRequest){
  var btn = document.getElementById("om-simpan-btn");
  if(btn){ btn.disabled = true; btn.textContent = "Menyimpan..."; }

  var items;
  try{
    const mslh = ofCekItemBelumLengkap_("om-proofing-items");
    if(mslh.length){
      alert("Ada item yang belum lengkap dan TIDAK akan tersimpan:\n\n- " + mslh.join("\n- "));
      if(btn){ btn.disabled = false; btn.textContent = "Simpan Perubahan"; }
      return;
    }
    items = await ofKumpulkanItemsAsync("om-proofing-items");
  }catch(e){
    alert(e.message || "Gagal membaca file.");
    if(btn){ btn.disabled = false; btn.textContent = "Simpan Perubahan"; }
    return;
  }
  if(!items.length){
    alert("Isi minimal 1 item (Artikel & Warna wajib) dengan minimal 1 ukuran.");
    if(btn){ btn.disabled = false; btn.textContent = "Simpan Perubahan"; }
    return;
  }

  // Lampiran level pengajuan. Kalau admin nggak pilih file baru, array-nya kosong
  // dan backend MEMPERTAHANKAN lampiran lama (lihat rewriteOrderRequest_).
  var fileLainnyaList = [];
  try{
    var inpFile = document.getElementById("om-proofing-file");
    fileLainnyaList = await ofBacaBanyakFileSebagaiBase64_(inpFile ? inpFile.files : null);
  }catch(eFile){
    alert(eFile.message || "Gagal membaca file lampiran.");
    if(btn){ btn.disabled = false; btn.textContent = "Simpan Perubahan"; }
    return;
  }

  fetch(OM_KONF.api, {
    method: "POST",
    body: JSON.stringify({
      idToken: OM_KONF.token,
      action: "rewriteOrderRequest",
      idOrderRequest: idOrderRequest,
      payload: {
        targetTanggalKirim: (document.getElementById("om-proofing-target").value || "").trim(),
        jadwalKirim: ofKumpulkanJadwalKirim_("om-proofing-jadwal"),
        kainDariKlien: ofKumpulkanKainKlien_("om-proofing-kaink"),
        catatanKlien: (function(){
          const el = document.getElementById("om-proofing-catatan-klien");
          return el ? el.value.trim() : undefined; // undefined = jangan sentuh nilai lama
        })(),
        items: items,
        fileLainnyaList: fileLainnyaList
      }
    })
  })
  .then(function(r){ return r.json(); })
  .then(function(data){
    if(data.success){
      omTutupModalProofing();
      omRender_();
    } else {
      alert(data.error || "Gagal menyimpan perubahan.");
      if(btn){ btn.disabled = false; btn.textContent = "Simpan Perubahan"; }
    }
  })
  .catch(function(){
    alert("Gagal menghubungi server. Coba lagi.");
    if(btn){ btn.disabled = false; btn.textContent = "Simpan Perubahan"; }
  });
}

function omVerifikasiKlien(idOrderRequest, idx, disetujui){
  const body = { idToken: OM_KONF.token, action: "verifyKlienBaruRequest", idOrderRequest: idOrderRequest, disetujui: disetujui };
  if(disetujui){
    body.dataKlienFinal = {
      nama: document.getElementById("om-verify-nama-" + idx).value.trim(),
      kontakPerson: document.getElementById("om-verify-kontak-" + idx).value.trim(),
      nomorTelepon: document.getElementById("om-verify-tlp-" + idx).value.trim(),
      email1: document.getElementById("om-verify-email-" + idx).value.trim()
    };
  } else {
    // Kartu melayang sejak 15 Des 2026 (lihat omKartuTolak_). Dulu window.prompt, dan Batal di kotak itu TETAP menolak dengan alasan kosong.
    omKartuTolak_(idOrderRequest, "om-verif-tolak", "Tolak pengajuan klien baru", "Tolak pengajuan", function (alasan) {
      body.alasan = alasan; return omKirimTolak_(body, "Gagal memproses verifikasi.");
    });
    return;
  }
  fetch(OM_KONF.api, { method: "POST", body: JSON.stringify(body) })
    .then(function(r){ return r.json(); })
    .then(function(data){
      if(data.success){ omTutupModalProofing(); omRender_(); } else { alert(data.error || "Gagal memproses verifikasi."); }
    });
}

/** v387: teks janji lead time untuk alert approve; "" bila server tidak melampirkannya. Dipakai juga harness (jalan132). */
function omTeksJanji_(data) {
  const j = data && data.janji;
  if (!j) return data && data.janjiGalat ? "\n\n(Janji lead time tidak terhitung: " + data.janjiGalat + ")" : "";
  const b = j.bahan || {}, kurang = b.kurang || [];
  let t = "\n\nJANJI LEAD TIME" +
    "\n- Estimasi produksi: " + (j.estimasiProduksi || "-") + (j.akurasi ? " (" + j.akurasi + ")" : "") +
    "\n- Bahan: " + (b.lengkap ? "lengkap" : kurang.length + " kurang, tiba " + (b.tanggalBahanTiba || "?") + (b.geserHariKerja ? ", geser " + b.geserHariKerja + " hari kerja" : "")) +
    "\n- Janji selesai: " + (j.janjiSelesai || "-") +
    "\n- Deadline: " + (j.deadline || "-") + (j.sanggup === null || j.sanggup === undefined ? "" : (j.sanggup ? " -- SANGGUP" : " -- TIDAK SANGGUP"));
  if (kurang.length) t += "\n- Kurang: " + kurang.slice(0, 5).map(function (k) { return k.nama + " " + k.kekurangan + " " + (k.satuan || ""); }).join("; ") + (kurang.length > 5 ? "; +" + (kurang.length - 5) + " lagi" : "");
  (j.catatan || []).forEach(function (c) { t += "\n- " + c; });
  return t;
}

function omApprove(idOrderRequest){
  if(!confirm("Setujui order ini? Akan otomatis dibuat Purchase Order baru.")) return;
  omApproveKirim_(idOrderRequest, null);
}
/* ROADMAP-ERP Tahap 8B (v388, gs >= @424): batas kredit. Server menolak dengan awalan "KREDIT DITOLAK:" (piutang melebihi
   batas / invoice lewat hari maks, invoice-nya disebut). Layar menawarkan jalur ABAIKAN -- confirm + alasan wajib -- lalu
   mengirim ulang dengan abaikanKredit; server yang memutuskan siapa boleh (owner). Pengabaian yang berhasil disebut di alert.
   15 Des 2026: confirm + prompt itu jadi SATU kartu (omKartuKredit_). Kiriman kedua datang dari kartu, jadi jawabannya dikembalikan ke kartu
   (true = tersimpan, teks = sebab gagal yang tampil di kartu dengan alasannya utuh); kiriman pertama tetap ber-alert seperti dulu. */
function omApproveKirim_(idOrderRequest, opsi){
  var lewatKartu = !!(opsi && opsi.abaikanKredit);
  var lapor = function (t) { if (lewatKartu) return t; alert(t); return true; };
  var body = { idToken: OM_KONF.token, action: "approveOrderRequest", idOrderRequest: idOrderRequest };
  if (opsi && opsi.abaikanKredit) { body.abaikanKredit = true; body.alasanKredit = opsi.alasanKredit; }
  return fetch(OM_KONF.api, {
    method: "POST",
    body: JSON.stringify(body)
  })
  .then(function(r){ return r.json(); })
  .then(function(data){
    if(data.success){
      if (lewatKartu) rjdMlTutup_();
      alert("Order disetujui. PO baru: " + data.idPurchaseOrder + (data.kreditDiabaikan ? "\n\nBATAS KREDIT DIABAIKAN: " + data.kreditDiabaikan : "") + omTeksJanji_(data));
      omTutupModalProofing(); // aksi selesai -> modal ditutup biar nggak nampilin data basi
      omRender_();
      return true;
    }
    if (/^KREDIT DITOLAK:/.test(String(data.error || "")) && !lewatKartu) { omKartuKredit_(idOrderRequest, String(data.error)); return true; }
    return lapor(data.error || "Gagal approve order.");
  })
  .catch(function(e){ return lapor("Setujui order tidak sampai ke server -- sambungan terputus di tengah jalan. Muat ulang halaman Order Masuk sebelum mencoba lagi: pengajuan yang sudah jadi PO akan terlihat di sana. (" + String(e && e.message || e) + ")"); });
}

/* KARTU MELAYANG ORDER MASUK (Femri 15 Des 2026: "Ya, kerjakan persetujuan order sekarang"). Menggantikan tiga window.prompt: Tolak order dan
   Tolak pengajuan klien baru (alasan opsional), serta alasan mengabaikan batas kredit (wajib). Bedanya dengan kotak lama:
   - "Tidak jadi" = TIDAK ada kiriman. Dulu Batal di kotak alasan penolakan tetap mengirim penolakan dengan alasan kosong.
   - Penolakan server dan sambungan putus tampil DI KARTU, alasannya utuh. Dulu alert, dan kedua Tolak tidak punya .catch: putus = diam.
   - Abaikan batas kredit: satu kartu, bukan confirm lalu prompt. Alasan kosong ditolak di kartu; jawaban "hanya owner" juga tampil di sana.
   Sukses tetap seperti dulu: kartu dan modal proofing ditutup, daftar dimuat ulang. Setujui Order dan Hapus tetap window.confirm (ya/tidak). */
function omSiapaKartu_(idOrderRequest) {
  const g = (window.OM_DAFTAR || []).filter(function (x) { return x && x.idOrderRequest === idOrderRequest; })[0] || {};
  const nama = g.namaKlien || g.namaPerusahaanBaru || "";
  return (nama ? "<b>" + rjdEscapeHtml_(nama) + "</b> &#183; " : "") + rjdEscapeHtml_(idOrderRequest);
}
function omKartuTolak_(idOrderRequest, id, judul, tombol, kirim) {
  rjdKartu_({ id: id, judul: judul, siapa: omSiapaKartu_(idOrderRequest),
    isian: [{ nama: "alasan", label: "Alasan penolakan (opsional)", wajib: false }],
    tombol: tombol, bahaya: true, kirim: function (n) { return kirim(n.alasan); }, diLuar: function (t) { alert(t); } });
}
function omKirimTolak_(body, galatBawaan) {
  return fetch(OM_KONF.api, { method: "POST", body: JSON.stringify(body) })
    .then(function (r) { return r.json(); })
    .then(function (data) {
      if (!data.success) return data.error || galatBawaan;
      rjdMlTutup_(); omTutupModalProofing(); omRender_(); return true;
    }, function (e) {
      return "Penolakan belum tentu sampai ke server (" + String(e && e.message || e) + "). Muat ulang halaman sebelum mencoba lagi: pengajuan yang sudah ditolak terlihat di sana.";
    });
}
function omKartuKredit_(idOrderRequest, pesan) {
  rjdKartu_({ id: "om-kredit", judul: "Batas kredit terlampaui", siapa: omSiapaKartu_(idOrderRequest),
    ket: rjdEscapeHtml_(pesan.replace(/^KREDIT DITOLAK:\s*/, "").replace(/\s*--\s*kirim ulang dengan abaikanKredit.*$/, "")) +
      "<br>Setujui dengan mengabaikan batas kredit? Hanya owner yang bisa; alasannya dicatat di pengajuan.",
    isian: [{ nama: "alasan", label: "Alasan" }],
    tombol: "Abaikan batas & setujui", bahaya: true,
    kirim: function (n) { return omApproveKirim_(idOrderRequest, { abaikanKredit: true, alasanKredit: n.alasan }); },
    diLuar: function (t) { alert(t); } });
}

function omReject(idOrderRequest){
  omKartuTolak_(idOrderRequest, "om-tolak", "Tolak order", "Tolak order", function (alasan) {
    return omKirimTolak_({ idToken: OM_KONF.token, action: "rejectOrderRequest", idOrderRequest: idOrderRequest, alasan: alasan }, "Gagal menolak order.");
  });
}

function omHapus(idOrderRequest){
  if(!confirm("Hapus order request '" + idOrderRequest + "' secara permanen? Tindakan ini tidak bisa dibatalkan.")) return;
  fetch(OM_KONF.api, {
    method: "POST",
    body: JSON.stringify({ idToken: OM_KONF.token, action: "hapusOrderRequest", idOrderRequest: idOrderRequest })
  })
  .then(function(r){ return r.json(); })
  .then(function(data){
    // v500: server (gs >= @508) ikut menghapus lunak jadwal produksi milik request ini -- dikabarkan, supaya tidak terasa hilang diam-diam.
    if(data.success){ omTutupModalProofing(); omRender_(); if(Number(data.jadwalDihapus) > 0) alert(data.jadwalDihapus + " baris jadwal produksi milik order request ini ikut dihapus dari halaman Jadwal."); }
    else { alert(data.error || "Gagal menghapus order."); }
  });
}

/* ============================================================
 * [DIHAPUS 6 Agustus 2026] PENYESUAIAN MENU MENURUT PERAN -- versi lama
 * ============================================================
 * Yang dihapus dari sini: RJD_MENU_PER_AREA, rjdSesuaikanMenuPeran_(),
 * rjdMuatPeran(), dan IIFE rjdPantauSesiUntukMenu_().
 *
 * KENAPA. Kode itu TIDAK PERNAH BEKERJA SEKALI PUN sejak dipasang.
 * rjdSesuaikanMenuPeran_ dibuka dengan `if (!peran || !peran.staff) return;`,
 * padahal jawaban getPeranSaya yang benar-benar dikirim server tidak pernah
 * memuat field `staff` -- di akses-role.gs ada DUA deklarasi getPeranSaya_,
 * dan yang menang (deklarasi kedua, menimpa yang pertama secara diam-diam)
 * cuma mengembalikan { peran, area }. Jadi setiap panggilan berhenti di baris
 * pertama.
 *
 * Sialnya kegagalan itu tidak menimbulkan gejala apa pun: penyesuaian menu yang
 * SUNGGUHAN berjalan dilakukan rjdTerapkanPeranKeMenu() di bawah (memakai
 * RJD_AREA_HALAMAN), jadi menunya tetap benar dan tidak ada yang curiga.
 * Selama itu pula IIFE-nya tetap memukul server setiap halaman staff dimuat,
 * lalu membuang hasilnya.
 *
 * KENAPA DIHAPUS, BUKAN DIPERBAIKI. Sejak akses-role.gs dirapikan (Lapis 1),
 * getPeranSaya_ mengembalikan `staff` lagi -- artinya kode ini akan HIDUP
 * dengan sendirinya. Yang dikerjakannya (menyembunyikan /p/invoice.html dan
 * /p/laporan-omset.html) sudah dikerjakan rjdTerapkanPeranKeMenu dengan lebih
 * lengkap. Membiarkannya berarti dua sistem mengurus satu pekerjaan, dan yang
 * satu memakai tabel yang berbeda dari yang lain -- jenis kerapuhan yang baru
 * terasa setahun lagi, saat salah satunya diubah dan yang lain tidak.
 *
 * Efek samping yang hilang dan MEMANG TIDAK DIPERLUKAN: window.RJD_PERAN
 * (tidak dibaca siapa pun -- sudah diperiksa ke 11 berkas frontend) dan
 * penandaan body[data-peran] versi ini (rjdTerapkanPeranKeMenu menandainya
 * sendiri di SEMUA jalur keluar, termasuk gagal & timeout).
 *
 * Aturan yang tetap berlaku dan tidak boleh dilupakan hanya karena kodenya
 * pindah: menyembunyikan menu itu KENYAMANAN, bukan pengaman. Siapa pun yang
 * pernah melihat URL-nya tetap bisa mengetiknya langsung, dan datanya tetap
 * keluar kalau backend tidak menolak.
 * ============================================================ */
/* ============================================================
 * PERAN -> MENU (kenyamanan, BUKAN keamanan)
 * ============================================================
 * Menyembunyikan tautan menu yang memang akan ditolak server. Penolakan
 * sesungguhnya tetap di backend (pastikanBoleh_ di akses-role.gs) -- fungsi di
 * sini murni supaya orang tidak mengklik sesuatu yang pasti gagal.
 *
 * JANGAN PERNAH memindahkan pembatasan akses ke sini. Apa pun yang cuma
 * disembunyikan di layar tetap bisa dibuka lewat URL langsung, dan datanya
 * tetap keluar kalau backend-nya tidak menolak.
 *
 * Dijalankan OTOMATIS saat halaman dimuat, memakai token sesi staff yang
 * dipakai bersama (localStorage "db_session"). Kalau tidak ada token (belum
 * login / halaman klien), fungsi ini diam saja -- menu tetap apa adanya.
 * ============================================================ */

/** Halaman -> area yang dibutuhkan. Halaman tanpa entri = boleh semua. */
var RJD_AREA_HALAMAN = {
  // v405 (3 Nov 2026, permintaan Femri): tautan Cutting per roll disisipkan JS ke menu template (rjdSusunMenu_);
  // halamannya dijaga satpam berarea produksi, jadi peran tanpa produksi (finance) tidak ditawari tautan yang pasti menolaknya.
  "/p/cutting.html":       "produksi",
  // v172: Upah Borongan BELUM DIPUBLIKASIKAN ke tim. Sistem tarifnya masih
  // disetel (Master Operator belum dibuat, CT masih terangkat oleh magang),
  // dan halaman upah yang dibuka sebelum angkanya benar akan menimbulkan
  // pertanyaan yang tidak bisa dijawab -- lalu kepercayaan pada angkanya
  // hilang sebelum sempat dipakai.
  //
  // Areanya "penggajian" -- area TERSENDIRI, bukan menumpang "keuangan".
  // Upah per operator adalah data ORANG: peran admin/CS punya area keuangan
  // dan memang perlu (tagihan, harga), tapi upah rekan kerja hal berbeda.
  // Yang punya area ini cuma "full" dan "finance" (v172).
  //
  // GERBANG SESUNGGUHNYA ada di backend (PERAN_BOLEH_UPAH_PENUH di
  // penggajian-borongan.gs). Baris ini cuma menyembunyikan TAUTANNYA, supaya
  // tidak ada yang mengklik sesuatu yang pasti menolaknya.
  "/p/upah.html":          "penggajian",
  "/p/invoice.html":       "keuangan",
  "/p/kas.html":           "keuangan",   // v225
  "/p/kalkulator-harga.html": "keuangan",
  "/p/laporan-omset.html": "pajak",
  // Dashboard Operasional memang tertutup penuh untuk peran Produksi -- itu
  // penjaga LAMA di doPost (bukan dari sistem peran ini), dan masuk akal:
  // isinya omset, aging piutang, konsentrasi risiko. Tautannya ikut
  // disembunyikan supaya mereka tidak mengklik sesuatu yang pasti berakhir
  // di layar error.
  "/p/dashboard.html":     "keuangan",
  // Portal Klien (mode internal) membuka daftar SELURUH klien beserta order,
  // pengiriman & profil mereka. Form Order mode staff = mengajukan order ATAS
  // NAMA klien. Dua-duanya pekerjaan CS/admin, bukan lantai produksi.
  //
  // CATATAN: ini cuma menyembunyikan tautannya. Penolakan sesungguhnya ada di
  // backend -- blok internal Portal Klien di doPost, dan cekStaffFormOrder yang
  // masuk area "order".
  //
  // KLIEN tidak terkena: rjdTerapkanPeranKeMenu berhenti kalau peran kosong
  // (bukan staff), jadi menu ringkas di dua halaman itu tetap utuh buat mereka.
  "/p/tracking.html":      "order",
  "/p/order.html":         "order"
  // Dashboard, Orderan, Produksi, QC, Pengiriman, Jadwal Produksi (v214)
  // SENGAJA tidak didaftarkan (16 Des 2026: untuk menu, areanya dibaca dari RJD_JAGA_HALAMAN):
  // halaman-halaman itu tetap berguna untuk peran Produksi, yang tertutup cuma
  // sebagian tab di dalamnya (Order Masuk, Edit PO) -- dan itu ditangani JS
  // halaman masing-masing, bukan dari sini.
};

/* ============================================================
 * SUSUNAN MENU HAMBURGER (16 Des 2026; Femri: "Redesain menu ... agar user friendly" -> "Bangun opsi A")
 *
 * Dulu 16 nama berderet, satu baris 52 px: di HP isinya 1.052 px untuk layar 788 px, jadi Kalkulator Harga, Form Order, Portal Klien,
 * dan Keluar baru terlihat sesudah digulir. Sekarang dikelompokkan menurut pekerjaannya, muat satu layar, dan Keluar menempel di bawah.
 *
 * Menunya markup TEMPLATE (13 salinan, satu per cabang halaman), jadi disusun ulang dari sini supaya tidak perlu tempel template: tautan dan
 * tombol Keluar milik template DIPINDAHKAN, bukan dibuat ulang (halaman cutting memasang penangan Keluar pada elemennya). Yang gagal
 * disusun tetap berupa menu lama yang bekerja.
 *
 * MENAMBAH HALAMAN KE MENU = satu baris di sini (dan satu di RJD_CARI_TUJUAN). Namanya diambil dari sini, bukan dari template.
 * Menu staf yang tautannya kurang (Cutting per roll di semua halaman; Form Order, Portal Klien, dan Situs RJD di halaman SOP) dilengkapi.
 * Menu ringkas klien (Form Order, Portal Klien) tidak: cirinya tidak punya tautan Produksi.
 * Yang boleh dilihat siapa diputuskan rjdPasangMenuPeran_, bukan di sini.
 * ============================================================ */
var RJD_MENU_SUSUNAN = [
  ["Order", [["/p/dashboard.html", "Dashboard"], ["/p/order-list.html", "Orderan"], ["/p/order.html", "Form Order"], ["/p/tracking.html", "Portal Klien"]]],
  ["Produksi", [["/p/produksi.html", "Produksi"], ["/p/cutting.html", "Cutting per roll"], ["/p/jadwal.html", "Jadwal Produksi"], ["/p/pengiriman.html", "Pengiriman"]]],
  ["Keuangan", [["/p/invoice.html", "Invoice"], ["/p/kas.html", "Buku Kas"], ["/p/upah.html", "Upah Borongan"], ["/p/laporan-omset.html", "Laporan SPT"]]],
  ["Lainnya", [["/p/kalkulator-harga.html", "Kalkulator Harga"], ["/p/sop.html", "SOP Produksi"], ["/", "Beranda"], ["https://www.rjdapparel.id/", "Situs RJD"]]]
];
var RJD_MENU_PERAN = { full: "Owner", admin: "Admin", finance: "Finance", produksi: "Staf produksi" };
var RJD_MENU_IKON = {
  "/p/dashboard.html": '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  "/p/order-list.html": '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 4v1.5H9zM9 11h6M9 15.5h6"/>',
  "/p/order.html": '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M12 11.5v6M9 14.5h6"/>',
  "/p/tracking.html": '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.6c2.2.8 3.5 2.8 3.5 5.4"/>',
  "/p/produksi.html": '<path d="M8.5 3.5 3 6.5l1.8 4.7 2.7-.9V20.5h9V10.3l2.7.9L21 6.5l-5.5-3a3.6 3.6 0 0 1-7 0z"/>',
  "/p/cutting.html": '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.5 7.7 20.5 17M8.5 16.3 20.5 7"/>',
  "/p/jadwal.html": '<rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M3.5 10h17M8 2.8V7M16 2.8V7M8 14h3M8 17.5h7"/>',
  "/p/pengiriman.html": '<path d="M5 17H2.5V6H14v11H9M14 10h4l3.5 3.5V17h-2M14 17h1.5"/><circle cx="7" cy="18" r="2"/><circle cx="17.5" cy="18" r="2"/>',
  "/p/invoice.html": '<path d="M5 3v18l2.4-1.5L9.7 21l2.3-1.5L14.3 21l2.3-1.5L19 21V3l-2.4 1.5L14.3 3 12 4.5 9.7 3 7.4 4.5zM9 9.5h6M9 13.5h6"/>',
  "/p/kas.html": '<path d="M19 7V5a1.5 1.5 0 0 0-1.5-1.5H5.5a2 2 0 0 0 0 4H19a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5H5.5a2 2 0 0 1-2-2v-13"/><path d="M16.5 14h.01" stroke-width="3"/>',
  "/p/upah.html": '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.7"/><path d="M6 10v4M18 10v4"/>',
  "/p/laporan-omset.html": '<path d="M4 3.5v17h16.5M8.5 16v-4M12.8 16V8M17 16v-6"/>',
  "/p/kalkulator-harga.html": '<rect x="5" y="2.8" width="14" height="18.5" rx="2"/><path d="M8.5 7h7"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16.5h.01M12 16.5h.01M15.5 16.5h.01" stroke-width="2.4"/>',
  "/p/sop.html": '<path d="M12 6.5C10.3 5 7.5 4.3 3 4.5v13.5c4.5-.2 7.3.5 9 2 1.7-1.5 4.5-2.2 9-2V4.5c-4.5-.2-7.3.5-9 2zM12 6.5V20"/>',
  "/": '<path d="M3.5 11 12 3.8l8.5 7.2M5.8 9.3V20.5h4.4v-6h3.6v6h4.4V9.3"/>',
  "https://www.rjdapparel.id/": '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/>',
  lain: '<circle cx="12" cy="12" r="3"/>',
  cari: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
  tutup: '<path d="M6 6l12 12M18 6 6 18"/>',
  keluar: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9.5"/>'
};
function rjdMenuIkon_(kunci) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (RJD_MENU_IKON[kunci] || RJD_MENU_IKON.lain) + '</svg>'; }

/** Menyusun tiap menu di halaman ini. Idempoten; dipanggil saat DOM siap DAN di awal rjdPasangMenuPeran_ (urutannya berbeda per halaman). */
function rjdSusunMenu_() {
  try {
    document.querySelectorAll(".rjd-menu-panel:not(.rjd-menu-susun)").forEach(function (panel) {
      var laci = panel.closest("details.rjd-menu") || document.querySelector("details.rjd-menu");   // menu yang sedang terbuka dipindah template ke <body>
      var staf = !!panel.querySelector("a[href='/p/produksi.html']"), keluar = panel.querySelector(".rjd-menu-logout");
      var isi = rjdMenuElemen_("div", "rjd-menu-isi"), kartu;
      isi.setAttribute("role", "navigation"); isi.setAttribute("aria-label", "Daftar halaman");
      RJD_MENU_SUSUNAN.forEach(function (k) {
        var kelompok = rjdMenuElemen_("div", "rjd-menu-kelompok", isi);
        rjdMenuElemen_("div", "rjd-menu-nama", kelompok).textContent = k[0];
        kelompok.setAttribute("role", "group"); kelompok.setAttribute("aria-label", k[0]);
        kartu = rjdMenuElemen_("div", "rjd-menu-kartu", kelompok);
        k[1].forEach(function (h) {
          var a = panel.querySelector("a[href='" + h[0] + "']");
          if (!a) { if (!staf) return; a = document.createElement("a"); a.setAttribute("href", h[0]); }
          rjdMenuBaris_(a, h[0], h[1]); kartu.appendChild(a);
        });
      });
      kartu.classList.add("rjd-menu-dua");
      panel.querySelectorAll("a").forEach(function (a) { rjdMenuBaris_(a, "lain", a.textContent.trim()); kartu.appendChild(a); });   // tautan template yang belum dikenal susunan
      panel.querySelectorAll(".rjd-menu-divider").forEach(function (hr) { hr.remove(); });

      var kepala = rjdMenuElemen_("div", "rjd-menu-kepala");
      kepala.innerHTML = '<button class="rjd-menu-cari" type="button">' + rjdMenuIkon_("cari") + '<span>Cari halaman atau no. order</span></button><b class="rjd-menu-judul">Menu</b>' +
        '<button class="rjd-menu-tutup" type="button" aria-label="Tutup menu">' + rjdMenuIkon_("tutup") + '</button>';
      var kaki = rjdMenuElemen_("div", "rjd-menu-kaki");
      kaki.innerHTML = '<p><b></b><span></span></p>';
      if (keluar) { keluar.insertAdjacentHTML("afterbegin", rjdMenuIkon_("keluar")); kaki.appendChild(keluar); }
      panel.appendChild(kepala); panel.appendChild(isi); panel.appendChild(kaki);
      panel.classList.add("rjd-menu-susun");
      if (laci) rjdMenuLaci_(laci, panel);
    });
    rjdRapikanMenu_();
  } catch (e) { /* menu lama lebih ringan daripada halaman yang jatuh */ }
}
function rjdMenuElemen_(nama, kelas, induk) { var e = document.createElement(nama); e.className = kelas; if (induk) induk.appendChild(e); return e; }
function rjdMenuBaris_(a, ikon, nama) {
  a.innerHTML = rjdMenuIkon_(ikon) + "<span></span>"; a.lastChild.textContent = nama;
  if (a.classList.contains("rjd-active")) a.setAttribute("aria-current", "page");
}

/** Buka-tutup. Ketuk di luar dan Escape diurus skrip template; di sini: tombol X, kotak Cari, fokus, dan tirai. */
function rjdMenuLaci_(laci, panel) {
  var tombol = laci.querySelector("summary"), tirai = null, slot = null;
  function tutup() { laci.removeAttribute("open"); if (tombol) tombol.focus({ preventScroll: true }); }
  panel.querySelector(".rjd-menu-tutup").addEventListener("click", tutup);
  panel.querySelector(".rjd-menu-cari").addEventListener("click", function () { tutup(); rjdCariBuka(); });   // kotak Cari ditutup: fokus kembali ke hamburger
  // Yang dipilih menutup menu, juga Keluar: menu yang tetap terbuka meninggalkan tirainya di atas halaman masuk. Selain itu tidak: bagi skrip
  // template, panel yang sudah dipindah ke <body> terhitung "di luar", jadi ketukan di nama kelompok atau di email dulu ikut menutupnya.
  panel.addEventListener("click", function (e) { if (e.target.closest("a, button")) laci.removeAttribute("open"); else e.stopPropagation(); });
  laci.addEventListener("toggle", function () {
    if (laci.open) {
      rjdMenuAkun_(panel);
      setTimeout(function () {   // sesudah penangan template memindahkan panelnya
        if (!laci.open) return;
        // Halaman cutting menyusun kepalanya sendiri SESUDAH skrip template mencari menu, jadi di sana tidak ada yang memindahkan panel dan
        // memasang tirai: laci terkurung di kepala halaman.
        if (laci.contains(panel)) {
          slot = document.createComment("rjd-menu-susun"); panel.parentNode.insertBefore(slot, panel);
          tirai = rjdMenuElemen_("div", "rjd-menu-backdrop", document.body); tirai.addEventListener("click", tutup); document.body.appendChild(panel);
        }
        var awal = Array.prototype.filter.call(panel.querySelectorAll("button, a"), function (x) { return x.getClientRects().length; })[0];
        if (awal) awal.focus({ preventScroll: true });
      }, 0);
      return;
    }
    if (tirai) { tirai.remove(); tirai = null; slot.parentNode.insertBefore(panel, slot); slot.remove(); }
    var fokus = document.activeElement;
    if (tombol && (!fokus || fokus === document.body || panel.contains(fokus))) tombol.focus({ preventScroll: true });
  });
}

/** Kelompok yang habis disembunyikan, barisnya dilonggarkan kalau halamannya sedikit, dan nama akunnya diisi. Membaca keadaan akhir, jadi aman diulang. */
function rjdRapikanMenu_() {
  document.querySelectorAll(".rjd-menu-susun").forEach(function (panel) {
    var jumlah = 0;
    panel.querySelectorAll(".rjd-menu-kelompok").forEach(function (k) {
      var n = Array.prototype.filter.call(k.querySelectorAll("a"), function (a) { return a.style.display !== "none"; }).length;
      k.style.display = n ? "" : "none"; jumlah += n;
    });
    panel.classList.toggle("rjd-menu-sedikit", jumlah < 10);
    rjdMenuAkun_(panel);
  });
}

/** Kaki menu: akun yang akan dikeluarkan tombol Keluar di sebelahnya. Di Portal Klien itu sesi portal (lp_session), bukan sesi staf. */
function rjdMenuAkun_(panel) {
  var kaki = panel.querySelector(".rjd-menu-kaki"), staf = rjdEmailLogin_(), email = staf, nama = RJD_MENU_PERAN[document.body.getAttribute("data-peran")] || "";
  if (window.location.pathname === "/p/tracking.html") {
    email = "";
    try { email = String(JSON.parse(atob(JSON.parse(localStorage.getItem("lp_session")).token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email || ""); } catch (e) { /* belum masuk portal */ }
    if (!email || email.toLowerCase() !== staf.toLowerCase()) nama = email ? "Klien" : "";
  }
  kaki.querySelector("b").textContent = nama; kaki.querySelector("span").textContent = email;
  kaki.style.display = nama || email || kaki.querySelector("button") ? "" : "none";
}

/**
 * API URL untuk keperluan menu. SENGAJA tidak memakai lpApiUrlUniversal_():
 * helper itu cuma mengenal DB_/LP_/OF_ (tiga cabang yang ada saat ia dibuat),
 * sedangkan menu ada di SEMUA halaman staff -- Produksi pakai SP_, Pengiriman
 * KR_, Invoice IV_, Daftar Order OL_, QC QC_, Laporan Omset LO_.
 *
 * Akibat kelalaian ini pada versi pertama: di halaman-halaman itu fungsi
 * penerap peran berhenti diam-diam sebelum sempat memanggil server, sehingga
 * menu tetap tampil utuh untuk semua peran.
 *
 * lpApiUrlUniversal_ sendiri TIDAK diubah -- dia dipakai fungsi lain yang
 * memang cuma jalan di tiga cabang itu, dan memperluasnya menambah risiko
 * tanpa manfaat di sini.
 */
/**
 * SATU daftar pintu API untuk seluruh berkas ini. Halaman hanya mendefinisikan
 * konstanta miliknya sendiri; `typeof` menjaga sisanya tanpa ReferenceError.
 * Top-level const BUKAN properti window, jadi tidak bisa dienumerasi dinamis --
 * daftar ini satu-satunya cara, dan karena itu harus SATU.
 *
 * v245: dulu ada DUA daftar -- yang ini (untuk menu) dan rjdDaftarApi_ di
 * penjaga fetch (untuk sesi & pengulangan). Keduanya melewatkan halaman yang
 * berbeda: daftar menu tidak kenal JM/SOP/CK/KS/KH, daftar penjaga tidak kenal
 * UP. Akibat yang ketahuan 3 Sep 2026: di /p/sop.html rjdApiUrlMenu_ null ->
 * jalur "belum ada token" -> ditandai publik dengan SEMUA area -> menu penuh
 * (Invoice, Buku Kas, Laporan SPT) untuk peran mana pun. Jadwal/Kas/Kalkulator
 * punya lubang yang sama tapi selamat karena terdaftar di RJD_JAGA_HALAMAN --
 * satpamnya yang memasang menu.
 *
 * MENAMBAH HALAMAN BARU = menambah SATU baris di sini. Tidak ada tempat lain.
 */
function rjdDaftarApi_() {
  var u = [];
  if (typeof DB_API_URL !== "undefined") u.push(String(DB_API_URL));   // dashboard
  if (typeof SP_API_URL !== "undefined") u.push(String(SP_API_URL));   // spk/produksi
  if (typeof LP_API_URL !== "undefined") u.push(String(LP_API_URL));   // portal tracking
  if (typeof LO_API_URL !== "undefined") u.push(String(LO_API_URL));   // laporan omset
  if (typeof QC_API_URL !== "undefined") u.push(String(QC_API_URL));   // qc
  if (typeof IV_API_URL !== "undefined") u.push(String(IV_API_URL));   // invoice
  if (typeof KR_API_URL !== "undefined") u.push(String(KR_API_URL));   // pengiriman
  if (typeof OL_API_URL !== "undefined") u.push(String(OL_API_URL));   // order list
  if (typeof OF_API_URL !== "undefined") u.push(String(OF_API_URL));   // order form
  if (typeof KH_API_URL !== "undefined") u.push(String(KH_API_URL));   // kalkulator harga
  if (typeof JM_API_URL !== "undefined") u.push(String(JM_API_URL));   // jadwal produksi
  if (typeof SOP_API_URL !== "undefined") u.push(String(SOP_API_URL)); // sop
  if (typeof CK_API_URL !== "undefined") u.push(String(CK_API_URL));   // cetak
  if (typeof KS_API_URL !== "undefined") u.push(String(KS_API_URL));   // buku kas
  if (typeof UP_API_URL !== "undefined") u.push(String(UP_API_URL));   // upah borongan (v245: dulu tak terdaftar di mana pun)
  if (typeof CR_API_URL !== "undefined") u.push(String(CR_API_URL));   // cutting per roll (1 Nov 2026)
  return u;
}

function rjdApiUrlMenu_() {
  var u = rjdDaftarApi_();
  return u.length ? u[0] : null;
}

function rjdBacaTokenStaff_() {
  try {
    var raw = localStorage.getItem("db_session");
    if (!raw) return null;
    var d = JSON.parse(raw);
    if (!d || !d.token) return null;
    if (!d.exp || d.exp * 1000 <= Date.now()) return null;
    return d.token;
  } catch (e) { return null; }
}

/**
 * Ambil peran pemanggil, lalu sembunyikan tautan menu yang tidak berhak.
 * Gagal diam-diam kalau apa pun bermasalah -- menu yang tampil berlebih jauh
 * lebih ringan akibatnya daripada menu yang hilang seluruhnya karena satu
 * permintaan gagal.
 */
/**
 * Tandai <body> bahwa peran sudah diketahui (apa pun hasilnya).
 *
 * WAJIB dipanggil di SETIAP jalur keluar -- termasuk saat gagal & saat
 * pemanggilnya bukan staff. CSS menyembunyikan tautan berperan selama
 * body BELUM punya data-peran; kalau ada satu jalur yang lupa menandai,
 * menu itu hilang PERMANEN di situ. Klien di Portal/Form Order paling
 * berisiko: mereka tidak punya token staff sama sekali.
 */
function rjdTandaiPeranSelesai_(peran, area) {
  if (document.body.hasAttribute("data-peran")) return;  // sudah ditandai duluan
  document.body.setAttribute("data-peran", peran || "publik");
  document.body.setAttribute("data-area", (area || []).join(" "));
  // v175: jalur ini dipakai halaman publik/klien dan saat peran tidak diketahui.
  // Ditandai "lintas" supaya form tidak ikut tersembunyi di halaman yang memang
  // tidak punya sistem bagian sama sekali.
  document.body.setAttribute("data-bagian", "lintas");
}

function rjdTerapkanPeranKeMenu() {
  var api = rjdApiUrlMenu_();
  var token = rjdBacaTokenStaff_();
  // ---------- JS HALAMAN BELUM TIBA (12 Des 2026) ----------
  // Alamat API tinggal di JS halamannya, dan berkas ini bisa jalan lebih dulu: kalau ia sudah tersimpan di browser, DOMContentLoaded datang
  // saat JS halaman baru mulai diunduh (terukur di situs hidup: 3 dari 15 pemuatan). Dulu keadaan itu jatuh ke jalur "belum ada token" di
  // bawah, jadi staf yang SUDAH masuk ditandai "publik" (Upah, Form Order, Portal Klien) atau tidak ditandai sama sekali (Laporan SPT:
  // sebagian tautan menunya tetap tersembunyi sampai dimuat ulang). Sekarang ditunggu simpro:siap -- urutan yang sama dengan kalau berkas
  // ini tiba belakangan. JS halaman yang gagal diunduh tetap memancarkan simpro:siap, jadi ini tidak pernah menunggu selamanya.
  if (!api && token && window.SIMPRO_VERSI && !window.SIMPRO_VERSI.siap) {
    document.addEventListener("simpro:siap", rjdTerapkanPeranKeMenu, { once: true });
    return;
  }
  if (!api || !token) {
    // ---------- BELUM ADA TOKEN ----------
    // BUG YANG DIPERBAIKI 6 Agustus 2026 (dilaporkan dari lapangan): fungsi ini
    // berjalan di DOMContentLoaded, yaitu SEBELUM orang sempat mengklik tombol
    // Google. Di halaman staff, token belum ada saat itu, jalur ini dulu
    // menandai body "publik" DENGAN SEMUA AREA -- dan penandaan itulah yang
    // melepas penyembunyian CSS, jadi SELURUH menu staff muncul. Setelah login,
    // fungsi ini tidak pernah dipanggil lagi, sehingga menu penuh itu bertahan
    // sampai halaman diganti. Gejalanya: staff peran Produksi melihat menu
    // lengkap (Dashboard, Invoice, Laporan SPT) di login pertama, lalu menunya
    // "benar sendiri" begitu pindah halaman.
    //
    // Sekarang: di halaman staff yang dijaga, JANGAN ditandai sama sekali.
    // Biarkan CSS tetap menyembunyikan sampai satpam (rjdJagaHalaman) memanggil
    // rjdPasangMenuPeran_ dengan peran yang SUDAH diketahui, tepat setelah
    // login berhasil. Menu tersembunyi sebelum login memang yang benar --
    // hamburger-nya sendiri baru muncul setelah tombol Keluar di-unhide.
    if (RJD_JAGA_HALAMAN[window.location.pathname]) return;

    // Halaman klien (Portal, Form Order) & halaman tak terdaftar: menu mereka
    // memang versi ringkas tanpa tautan staff, jadi tidak ada yang perlu
    // disembunyikan -- lepaskan penyembunyian awal supaya menunya tidak hilang.
    rjdTandaiPeranSelesai_("publik", ["keuangan", "order", "produksi", "pajak"]);
    return;
  }

  // Jaring pengaman: kalau server tidak menjawab dalam 6 detik, tampilkan menu
  // apa adanya. Menu berlebih akibatnya jauh lebih ringan daripada menu yang
  // hilang seluruhnya -- dan penolakan sesungguhnya tetap ada di backend.
  //
  // CATATAN: jaring 6 detik di sini SENGAJA lebih pendek dari 8 detik milik
  // rjdJagaHalaman. Menyerah cepat di sini murahnya: paling-paling menu tampil
  // berlebih sebentar. Menyerah cepat di satpam mahal: seluruh halaman tertahan.
  var jaring = setTimeout(function () {
    rjdTandaiPeranSelesai_("tidak-diketahui", ["keuangan", "order", "produksi", "pajak"]);
  }, 6000);

  // Lewat rjdAmbilPeran_ supaya satu kali muat halaman cuma menembak
  // getPeranSaya SEKALI, dipakai bersama satpam halaman. Lihat catatannya di
  // definisi rjdAmbilPeran_.
  rjdAmbilPeran_(api, token)
  .then(function (d) {
    clearTimeout(jaring);
    rjdPasangMenuPeran_(d);
  })
  .catch(function () {
    clearTimeout(jaring);
    // Gagal (jaringan/server) -> tampilkan menu apa adanya. Lihat catatan
    // di jaring pengaman di atas.
    rjdTandaiPeranSelesai_("tidak-diketahui", ["keuangan", "order", "produksi", "pajak"]);
  });
}

// v228: pembersih snapshot kedaluwarsa. Dijalankan sekali per pemuatan halaman,
// sesudah muatan utama supaya tidak menunda gambar pertama.
/* v292 (loader): berkas ini kini dipasang simpro-loader.js secara dinamis (async=false),
   jadi bisa selesai dimuat SESUDAH DOMContentLoaded lewat -- listener yang didaftarkan
   sesudah itu tidak pernah jalan. Pembantu ini menjalankan fn segera kalau DOM sudah
   siap, atau menunggu kalau belum. Dipakai untuk kedua langkah di bawah. */
function rjdSaatDomSiap_(fn) {
  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", fn); return; }
  // DOM sudah siap. Kalau dipasang loader: tunggu SEMUA skrip halaman selesai
  // (event simpro:siap dari simpro-loader.js) -- setara DOMContentLoaded lama yang
  // datang sesudah semua <script> parser. Tanpa loader dan DOM sudah siap (harness
  // memuat berkas ini sesudah halaman jadi): perilaku lama = tidak dijalankan;
  // menjalankannya seketika membaca objek yang belum ada (63 harness merah, 6 Sep 2026).
  if (window.SIMPRO_VERSI) {
    if (window.SIMPRO_VERSI.siap) fn();
    else document.addEventListener("simpro:siap", fn);
  }
}

rjdSaatDomSiap_(function () {
  setTimeout(function () {
    try { rjdSnapshotBersihkan_(14); } catch (e) { /* jangan sampai menjatuhkan halaman */ }
  }, 3000);
});

rjdSaatDomSiap_(function () {
  // Dijalankan SEGERA. Versi pertama menundanya 1200ms dengan alasan menunggu
  // header tersisip, tapi itu justru bikin menu penuh sempat terlihat sekejap
  // sebelum berubah. Sekarang penyembunyian awal ditangani CSS
  // (body:not([data-peran])), jadi tidak ada lagi yang perlu ditunggu --
  // JS cukup melepasnya begitu peran diketahui.
  rjdSusunMenu_();
  rjdTerapkanPeranKeMenu();
});

/* ============================================================
 * SATPAM HALAMAN (Lapis 2) -- 6 Agustus 2026
 * ============================================================
 * MASALAH YANG DISELESAIKAN
 * ------------------------------------------------------------
 * Login Google berhasil untuk email SIAPA PUN di dunia. Itu bukti bahwa orang
 * ini benar pemilik emailnya -- BUKAN bukti dia berhak masuk. Sampai sebelum
 * ini, halaman staff memperlakukan keduanya sebagai hal yang sama:
 *
 *     function spMulai() {
 *       spShow("sp-isi");     // seluruh kerangka muncul, tanpa pernah
 *                             // bertanya "orang ini staff bukan?"
 *
 * Akibatnya klien yang tahu URL-nya melihat seluruh kerangka Lantai Produksi:
 * nama tab, struktur menu, nama fitur internal. DATANYA memang tidak keluar
 * (tiap rute punya findStaffByEmail, dan sejak Lapis 1 pastikanBoleh_ menolak
 * non-staff), tapi peta ruangannya terlihat. Ditemukan lewat uji coba login
 * dengan akun klien, bukan lewat laporan -- artinya sudah berapa lama begitu
 * tidak ada yang tahu.
 *
 * ============================================================
 * INI KENYAMANAN + KERAPIAN, TETAP BUKAN FONDASI
 * ============================================================
 * Yang benar-benar menjaga data ada di backend (pastikanBoleh_ di
 * akses-role.gs). Satpam ini menutup KEBOCORAN TAMPILAN, bukan kebocoran data.
 * Siapa pun yang mematikan JavaScript di browsernya bisa melewati seluruh
 * berkas ini -- dan tetap tidak akan mendapat satu baris data pun.
 *
 * JANGAN PERNAH memindahkan pembatasan akses ke sini.
 *
 * ============================================================
 * KENAPA DIPASANG DI xxMulai(), BUKAN DI TIAP JALUR LOGIN
 * ============================================================
 * Tiap halaman staff punya DUA jalur masuk: login Google baru, dan auto-login
 * dari sesi tersimpan (localStorage "db_session"). Dua-duanya bermuara di satu
 * fungsi -- spMulai / krMulai / qcMulai / ivMulai / olMulai / dbFetch /
 * loFetchData. Menyisipkan penjagaan di tiap jalur berarti cepat atau lambat
 * ada jalur baru yang terlewat, dan kelalaian itu tidak menimbulkan error --
 * cuma diam-diam membuka kerangka lagi. Satu titik cangkok per halaman.
 *
 * EFEK SAMPING YANG DISENGAJA: karena satpam menahan SEBELUM xxShow("xx-isi"),
 * kerangkanya tidak pernah sempat tampil -- bukan "tampil lalu ditutup".
 * Tombol Keluar juga tidak pernah di-unhide, dan hamburger menu digate ke
 * tombol itu lewat CSS (#sp-nav-logout:not(.hidden)~details.rjd-menu), jadi
 * menunya ikut tidak muncul tanpa perlu kode tambahan.
 *
 * ============================================================
 * HALAMAN YANG SENGAJA TIDAK DIJAGA
 * ============================================================
 * cetak.html  : menerima sesi KLIEN ("lp_session") -- klien mencetak invoice &
 *               surat jalan miliknya sendiri dari Portal. Memasang satpam
 *               staff di sana mematikan fitur yang dipakai puluhan klien.
 *               Penjaganya cekAksesDokumen_ di backend, per dokumen.
 * tracking.html, order.html : memang halaman klien.
 *
 * Halaman yang TIDAK terdaftar di RJD_JAGA_HALAMAN lolos tanpa diperiksa. Itu
 * disengaja: halaman baru tidak boleh mati hanya karena lupa didaftarkan.
 * Konsekuensinya harus disadari -- halaman staff BARU tidak terjaga sampai
 * ditambahkan ke peta di bawah.
 * ============================================================ */

/** Halaman -> area yang diwajibkan. Tidak terdaftar = tidak dijaga. */
var RJD_JAGA_HALAMAN = {
  "/p/produksi.html":     "produksi",
  "/p/spk.html":          "produksi",
  "/p/pengiriman.html":   "produksi",
  "/p/qc.html":           "produksi",
  // v214: matriks jadwal produksi manual. Rencana produksi adalah data
  // BARANG (tahap & tanggal, nol rupiah), jadi areanya "produksi" -- semua
  // staf internal boleh melihat, seperti halaman produksi.
  "/p/jadwal.html":       "produksi",
  // 1 Nov 2026: form cutting per roll (simpro-cutting.js; kerangkanya disusun JS, template tidak punya cabangnya).
  // Area produksi seperti halaman produksi; bagian "cutting" ditegakkan server per rute (simpanCuttingRoll).
  "/p/cutting.html":      "produksi",
  // v245: SOP Lantai Produksi. Dokumen internal (alur, aturan tahap, skenario)
  // -- nol rupiah, semua staf internal boleh baca, seperti jadwal. Halaman ini
  // sudah memanggil rjdJagaHalaman sejak awal tapi tidak pernah didaftarkan,
  // jadi satpamnya selalu lolos tanpa memeriksa siapa pun -- dan tanpa
  // memasang menu per peran. Finance (tanpa area produksi) ditolak satpam ini,
  // jadi tautannya ikut disembunyikan di menu (16 Des 2026, rjdPasangMenuPeran_).
  "/p/sop.html":          "produksi",
  // v225: buku kas & bank. Uang = area keuangan (finance, admin, owner).
  "/p/kas.html":          "keuangan",
  // Daftar PO boleh dilihat peran produksi; yang ditolak cuma tab Edit PO di
  // dalamnya (area keuangan), dan itu sudah ditegakkan backend per-action.
  "/p/order-list.html":   "produksi",
  "/p/invoice.html":      "keuangan",
  // Dashboard Operasional memuat omset, aging piutang & konsentrasi risiko --
  // tertutup untuk peran produksi. Ini penjaga LAMA di doPost, bukan hal baru.
  "/p/dashboard.html":    "keuangan",
  // Kalkulator Harga v2: angka upah, overhead, margin. Kelas kepekaannya
  // sama dengan dashboard/invoice. Peran produksi tidak perlu tahu harga.
  "/p/kalkulator-harga.html": "keuangan",
  // Laporan omset: peran "pajak", ATAU email yang terdaftar di
  // "SD Akses Laporan Omset" (konsultan pajak dsb). getPeranSaya_ sudah
  // menambahkan area "pajak" untuk mereka, jadi tidak perlu pengecualian di sini.
  "/p/laporan-omset.html": "pajak"
};

/**
 * Ambil peran SEKALI per halaman, hasilnya dipakai bersama.
 *
 * Tanpa ini, satu kali muat halaman staff menembak getPeranSaya DUA KALI:
 * sekali oleh rjdTerapkanPeranKeMenu (saat DOMContentLoaded) dan sekali oleh
 * satpam (saat login selesai) -- dua panggilan yang jawabannya pasti sama.
 * Yang disimpan adalah PROMISE-nya, bukan hasilnya, supaya pemanggil kedua yang
 * datang saat permintaan pertama masih terbang ikut menunggu jawaban yang sama
 * alih-alih memulai permintaan baru.
 *
 * Di-key ke token: kalau orangnya ganti akun, cache-nya tidak ikut terbawa.
 */
var RJD_PERAN_CACHE = { token: null, janji: null };

/* ============================================================
   v229 -- PERAN TERSIMPAN : gerbang tidak lagi menahan layar
   ============================================================
   Sampai v228, rjdJagaHalaman MENUNGGU jawaban getPeranSaya sebelum
   memanggil pemuat isi halaman. Akibatnya SEMUA halaman terjaga membayar
   satu bolak-balik penuh ke Apps Script sebelum menggambar apa pun --
   termasuk sebelum snapshot lokal v228 sempat tampil. Snapshot secepat
   apa pun tidak menolong kalau ia dipasang di BELAKANG gerbang.

   Sekarang: keputusan terakhir disimpan (umur 1 jam, mengikuti umur token
   Google), halaman LANGSUNG jalan kalau keputusan itu mengizinkan, dan
   verifikasi tetap dikirim ke server di latar. Jawaban segar yang menolak
   tetap memunculkan layar tolak.

   YANG MENJAGA INI TETAP AMAN, dan harus dipahami sebelum mengubahnya:
   1. Backend adalah penegak sebenarnya. pastikanBoleh_ (akses-role.gs)
      menolak per-action berdasarkan area -- getKas/getDaftarInvoice =
      keuangan, getDaftarPO = produksi. Peran palsu di localStorage TIDAK
      menarik satu baris data pun.
   2. Kunci memuat email. Yang bisa dilewatkan hanyalah keputusan untuk
      orang yang sama, bukan keputusan orang lain.
   3. Akses yang DICABUT adalah satu-satunya celah nyata: sekali, sebelum
      jawaban segar tiba. Ditutup dengan menghapus peran DAN seluruh
      snapshot begitu layar tolak muncul -- jadi tidak pernah terulang. */
var RJD_PERAN_UMUR_MENIT = 60;

function rjdPeranKunci_() {
  return "rjd_peran:" + rjdEmailLogin_();   // v404: token sesi perangkat membawa email di db_session, bukan di tokennya
}
function rjdPeranSimpan_(d) {
  try { localStorage.setItem(rjdPeranKunci_(), JSON.stringify({ t: Date.now(), d: d })); }
  catch (e) { /* kuota/private mode -> jalan seperti sebelum v229 */ }
}
function rjdPeranBaca_() {
  try {
    var raw = localStorage.getItem(rjdPeranKunci_()); if (!raw) return null;
    var o = JSON.parse(raw);
    if ((Date.now() - o.t) / 60000 > RJD_PERAN_UMUR_MENIT) return null;
    return o.d;
  } catch (e) { return null; }
}
/** Dipanggil saat akses ditolak: peran + SEMUA snapshot dibuang. */
function rjdLupakanAkses_() {
  try { localStorage.removeItem(rjdPeranKunci_()); } catch (e) { /* abaikan */ }
  try { if (typeof rjdSnapshotBersihkan_ === "function") rjdSnapshotBersihkan_(0); } catch (e) { /* abaikan */ }
}

function rjdAmbilPeran_(apiUrl, idToken) {
  if (!apiUrl || !idToken) return Promise.reject(new Error("apiUrl/idToken kosong"));
  if (RJD_PERAN_CACHE.token === idToken && RJD_PERAN_CACHE.janji) {
    return RJD_PERAN_CACHE.janji;
  }
  var janji = fetch(apiUrl, {
    method: "POST",
    body: JSON.stringify({ idToken: idToken, action: "getPeranSaya" })
  })
  .then(function (r) { return r.json(); })
  .then(function (d) {
    if (!d || !d.success) throw new Error((d && d.error) || "getPeranSaya gagal");
    rjdPeranSimpan_(d);   // v229: keputusan segar jadi dasar pelewatan cepat berikutnya
    return d;
  })
  .catch(function (e) {
    // Jangan simpan kegagalan. Kalau disimpan, satu hiccup jaringan mengunci
    // halaman itu sampai dimuat ulang -- padahal tombol "Coba lagi" seharusnya
    // benar-benar mencoba lagi, bukan mengulang jawaban gagal yang sama.
    if (RJD_PERAN_CACHE.token === idToken) RJD_PERAN_CACHE = { token: null, janji: null };
    throw e;
  });
  RJD_PERAN_CACHE = { token: idToken, janji: janji };
  return janji;
}

/**
 * Pasang penyesuaian menu dari jawaban getPeranSaya.
 *
 * DIPANGGIL DARI DUA TEMPAT dan itu memang perlu:
 *   1. rjdTerapkanPeranKeMenu() -- saat halaman dimuat DAN sesi sudah ada
 *      (orang membuka halaman kedua, ketiga, dst).
 *   2. rjdJagaHalaman() -- tepat setelah login berhasil, saat sesi BARU ada.
 *
 * Tanpa pemanggil kedua, menu di halaman pertama setelah login tidak pernah
 * tersesuaikan -- itu bug yang dilaporkan 6 Agustus 2026. Lihat catatan
 * lengkapnya di jalur "belum ada token" di rjdTerapkanPeranKeMenu.
 *
 * Aman dipanggil berkali-kali: menyembunyikan yang sudah tersembunyi tidak
 * berakibat apa-apa, dan setAttribute menimpa nilai lama alih-alih menumpuk.
 */
function rjdPasangMenuPeran_(d) {
  var area = (d && d.area) || [];
  rjdSusunMenu_();   // SEBELUM penyaring peran membaca tautannya: yang kurang dilengkapi di sana

  // Klien biasa: bukan staff DAN tanpa area khusus. Menu mereka memang versi
  // ringkas tanpa tautan staff, jadi tidak ada yang perlu disembunyikan.
  //
  // Syaratnya SENGAJA dua-duanya, bukan cuma `!d.peran`. Orang yang terdaftar
  // di "SD Akses Laporan Omset" (konsultan pajak) bukan staff -- peran kosong --
  // tapi punya area "pajak". Kalau diperiksa dengan `!d.peran` saja, mereka
  // jatuh ke cabang ini dan mendapat menu penuh, termasuk tautan ke halaman
  // yang pasti menolak mereka.
  if (!d.peran && !area.length) {
    rjdTandaiPeranSelesai_("publik", ["keuangan", "order", "produksi", "pajak"]);
    return;
  }

  // Aturannya sama dengan kotak Cari (rjdCariBoleh_): area menu, dan kalau tidak terdaftar di sana, area yang dituntut satpam halamannya.
  // Sampai 16 Des 2026 hanya yang pertama, jadi finance ditawari lima tautan yang pasti menolaknya (Orderan, Produksi, Jadwal, Pengiriman, SOP).
  // Yang boleh ditampilkan lagi: dulu ganti akun tanpa memuat ulang halaman meninggalkan menu akun sebelumnya.
  document.querySelectorAll(".rjd-menu-panel a").forEach(function (a) {
    var href = a.getAttribute("href"), perlu = RJD_AREA_HALAMAN[href] || RJD_JAGA_HALAMAN[href];
    a.style.display = perlu && area.indexOf(perlu) === -1 ? "none" : "";
  });

  // Ditandai di <body> supaya CSS/JS halaman bisa ikut menyesuaikan tanpa
  // memanggil server lagi (mis. menyembunyikan tab Order Masuk di Dashboard),
  // SEKALIGUS melepas penyembunyian awal tautan menu.
  //
  // setAttribute langsung, BUKAN rjdTandaiPeranSelesai_ -- fungsi itu menolak
  // menimpa penandaan yang sudah ada, dan di sini menimpa justru yang
  // diinginkan (nilai dari server lebih benar daripada nilai sementara).
  document.body.setAttribute("data-peran", d.peran || "publik");
  document.body.setAttribute("data-area", area.join(" "));

  // v175: BAGIAN ikut ditandai -- penanda ketiga, untuk menyembunyikan FORM
  // yang memang akan ditolak (bukan sekadar menu).
  //
  // Datanya sudah lama dikirim getPeranSaya_ (bagian + lintasBagian), tapi
  // belum pernah sampai ke CSS. Akibatnya form seperti "Buat Surat Jalan"
  // tetap terbuka lebar untuk bagian mana pun: orang mengisi tanggal, metode,
  // kurir, qty per warna -- lalu ditolak di detik terakhir. Penolakannya
  // benar; yang salah adalah membiarkannya sampai sejauh itu.
  //
  // "lintas" dipakai untuk peran full/admin yang memang menembus semua bagian.
  // Ditulis sebagai NILAI BAGIAN, bukan atribut terpisah, supaya satu selektor
  // CSS cukup: [data-bagian~="gudang"], [data-bagian~="lintas"].
  var bagian = (d && d.bagian) || [];
  var penanda = bagian.slice();
  if (d && d.lintasBagian) penanda.push("lintas");
  // Kolom Bagian KOSONG = semua bagian (fail-safe di backend, lihat
  // bagianStaff_). Ditandai "lintas" juga supaya frontend tidak lebih ketat
  // daripada servernya -- form yang disembunyikan padahal servernya menerima
  // adalah kebalikan dari yang kita mau.
  if (!bagian.length) penanda.push("lintas");
  document.body.setAttribute("data-bagian", penanda.join(" "));

  // Sesudah penyembunyian DAN penandaan: kelompok yang habis dibaca dari keadaan akhir, nama akunnya dari data-peran.
  rjdRapikanMenu_();
}

// rjdRapikanPemisahMenu_ (menyembunyikan garis <hr> yang jadi yatim) dihapus 16 Des 2026: menu tidak lagi bergaris pemisah,
// kelompok yang habis disembunyikan rjdRapikanMenu_.

/** Layar penolakan. Disuntik dari JS supaya markup Blogger tidak perlu disentuh. */
function rjdLayarTolak_(judul, pesan, tombol) {
  // v229: penolakan = buang peran tersimpan DAN seluruh snapshot. Inilah yang
  // menutup celah "akses baru dicabut": orang itu boleh melihat layar lamanya
  // sekali, tidak pernah lagi sesudahnya.
  try { rjdLupakanAkses_(); } catch (e) { /* jangan sampai menahan layar tolak */ }

  var lama = document.getElementById("rjd-jaga-layar");
  if (lama) lama.remove();

  var bungkus = document.createElement("div");
  bungkus.id = "rjd-jaga-layar";
  bungkus.setAttribute("role", "alert");
  bungkus.style.cssText = "position:fixed;inset:0;z-index:9999;display:flex;" +
    "align-items:center;justify-content:center;padding:24px;" +
    "background:var(--cream,#FAF7F2);overflow-y:auto;";

  var kartu = document.createElement("div");
  kartu.style.cssText = "max-width:420px;width:100%;background:var(--white,#fff);" +
    "border:1px solid var(--line-soft,#E5E0D8);border-radius:14px;padding:28px 24px;" +
    "text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.06);" +
    "font-family:'Inter',system-ui,sans-serif;";

  var h = document.createElement("div");
  h.style.cssText = "font-family:'Archivo',sans-serif;font-weight:800;font-size:17px;" +
    "color:var(--ink,#1C1B19);margin-bottom:8px;";
  h.textContent = judul;

  var p = document.createElement("p");
  p.style.cssText = "font-size:13px;line-height:1.55;color:var(--ink-soft,#6B6459);margin:0;";
  p.textContent = pesan;

  kartu.appendChild(h);
  kartu.appendChild(p);

  if (tombol) {
    var b = document.createElement(tombol.href ? "a" : "button");
    if (tombol.href) b.href = tombol.href; else b.type = "button";
    b.style.cssText = "display:inline-block;margin-top:18px;padding:11px 20px;" +
      "background:var(--ink,#1C1B19);color:var(--white,#fff);border:none;border-radius:9px;" +
      "font-size:13.5px;font-weight:700;cursor:pointer;text-decoration:none;" +
      "font-family:'Inter',system-ui,sans-serif;";
    b.textContent = tombol.teks;
    if (tombol.saatKlik) b.addEventListener("click", tombol.saatKlik);
    kartu.appendChild(b);
  }

  bungkus.appendChild(kartu);
  document.body.appendChild(bungkus);
}

/**
 * Penjaga halaman. Panggil sebagai baris PERTAMA di fungsi "mulai" tiap halaman
 * staff, dan JALANKAN SISA FUNGSINYA HANYA lewat callback saatLolos.
 *
 *   function spMulai() {
 *     rjdJagaHalaman(SP_ID_TOKEN, SP_API_URL, function () {
 *       ... isi lama spMulai ...
 *     });
 *   }
 *
 * Kalau berkas ini gagal dimuat (jsDelivr mati dsb), halaman WAJIB tetap
 * jalan -- itu sebabnya tiap pemanggil membungkusnya dengan
 * `typeof rjdJagaHalaman === "function"`. Kehilangan satpam jauh lebih ringan
 * akibatnya daripada seluruh halaman staff mati serentak, dan backend tetap
 * menolak datanya.
 */
function rjdJagaHalaman(idToken, apiUrl, saatLolos) {
  var jalan = typeof saatLolos === "function" ? saatLolos : function () {};
  var perlu = RJD_JAGA_HALAMAN[window.location.pathname];

  // Halaman tidak terdaftar -> tidak dijaga. Lihat catatan di kepala blok.
  if (!perlu) { jalan(); return; }

  if (!idToken) {
    rjdLayarTolak_("Belum masuk",
      "Sesi Anda tidak ditemukan atau sudah berakhir. Muat ulang halaman ini lalu masuk kembali.",
      { teks: "Muat ulang", saatKlik: function () { window.location.reload(); } });
    return;
  }

  // Jaring waktu. 8 detik dipilih lebih longgar dari 6 detik milik
  // rjdTerapkanPeranKeMenu: yang di sana boleh menyerah cepat (paling-paling
  // menu tampil berlebih), yang di sini menahan seluruh halaman -- menyerah
  // kecepatan bikin staff dengan sinyal jelek terpental padahal tidak salah apa-apa.
  // v229: PELEWATAN CEPAT. Kalau keputusan tersimpan (<= 1 jam) memberi area
  // yang dibutuhkan halaman ini, isi halaman digambar SEKARANG dan verifikasi
  // berjalan di latar. `jalan` dibungkus supaya tidak mungkin terpanggil dua
  // kali kalau jawaban segar juga mengizinkan.
  var sudahJalan = false;
  var jalanSekali = function () { if (sudahJalan) return; sudahJalan = true; jalan(); };
  var cepat = false;
  try {
    var tersimpan = rjdPeranBaca_();
    if (tersimpan && (tersimpan.area || []).indexOf(perlu) !== -1) {
      cepat = true;
      jalanSekali();
    }
  } catch (e) { /* apa pun yang salah di sini -> jatuh ke jalur lama */ }

  var selesai = false;
  var jaring = setTimeout(function () {
    if (selesai) return;
    selesai = true;
    // Sudah tergambar dari peran tersimpan -> jangan tutup layar yang berfungsi
    // hanya karena verifikasi latar lambat. Backend tetap menolak per-action,
    // jadi yang terlihat maksimal data lama milik orang itu sendiri.
    if (cepat) return;
    rjdLayarTolak_("Gagal memeriksa akses",
      "Sambungan ke server terlalu lama menjawab. Ini biasanya masalah jaringan sesaat, bukan soal hak akses Anda.",
      { teks: "Coba lagi", saatKlik: function () { window.location.reload(); } });
  }, 25000);   // v219: dulu 8000. Sekarang ada pengulangan otomatis di penjaga
               // fetch (dua ulang, jeda 1,5 s + 3 s) -- 8 detik akan memutus
               // pengulangan itu sebelum sempat menolong.

  rjdAmbilPeran_(apiUrl, idToken)
    .then(function (d) {
      if (selesai) return;
      selesai = true;
      clearTimeout(jaring);

      var area = d.area || [];

      // Pasang menu SEKARANG, sebelum bercabang. Di titik inilah peran pertama
      // kali diketahui pada login pertama -- rjdTerapkanPeranKeMenu sudah
      // berjalan dan menyerah lebih dulu karena waktu itu sesinya belum ada.
      // Tanpa baris ini, staff peran terbatas melihat menu penuh sampai dia
      // pindah halaman. Ditaruh sebelum percabangan supaya ikut terpasang juga
      // di jalur penolakan -- layarnya memang menutupi, tapi meninggalkan body
      // tanpa data-peran bikin keadaan halaman jadi tidak konsisten.
      //
      // DIBUNGKUS try/catch DENGAN SENGAJA. Penyesuaian menu itu KOSMETIK;
      // keputusan boleh-masuk di bawah ini BUKAN. Tanpa pagar ini, satu error
      // di urusan menu (markup berubah, konstanta hilang) akan dilempar ke
      // .catch di bawah dan menahan SELURUH halaman dengan pesan "gagal
      // memeriksa akses" -- padahal aksesnya baik-baik saja dan sudah diketahui.
      // Kegagalan kosmetik tidak boleh punya kuasa mengunci orang dari
      // pekerjaannya.
      try { rjdPasangMenuPeran_(d); }
      catch (eMenu) { /* menu tampil apa adanya -- keputusan akses di bawah tetap jalan */ }

      // ---------- PUNYA AREANYA -> JALAN ----------
      // Yang menentukan izin adalah AREA, bukan flag `staff`. Bedanya penting
      // dan pernah salah sekali: orang yang terdaftar di "SD Akses Laporan
      // Omset" (konsultan pajak, staf keuangan luar) BUKAN staff -- getPeranSaya_
      // mengembalikan staff:false untuk mereka -- tapi tetap diberi area "pajak".
      // Versi pertama satpam ini mensyaratkan `d.staff && area cocok`, dan
      // akibatnya mereka tertahan di layar "Akun belum terdaftar" padahal
      // backend mengizinkan (pengecualian pajak di pastikanBoleh_). Fitur yang
      // hidup jadi mati, dan cuma ketahuan lewat simulasi.
      //
      // Aturannya sekarang sejalan dengan backend: area yang berwenang, `staff`
      // cuma dipakai untuk memilih KATA-KATA di layar penolakan.
      if (area.indexOf(perlu) !== -1) { jalanSekali(); return; }

      // ---------- STAFF, tapi area tidak cocok ----------
      // Sengaja TIDAK menyebut nama peran atau daftar area di layar. Buat orang
      // yang kena, informasi itu tidak menolong; buat yang iseng, itu peta.
      if (d.staff) {
        rjdLayarTolak_("Halaman ini di luar akses Anda",
          "Akun Anda terdaftar sebagai staff RJD Apparel, tapi bagian ini bukan " +
          "bagian Anda. Hubungi admin kalau seharusnya bisa.",
          d.tujuan ? { teks: "Ke halaman Anda", href: d.tujuan } : null);
        return;
      }

      // ---------- KLIEN TERDAFTAR ----------
      if (d.klien) {
        rjdLayarTolak_("Sepertinya salah pintu",
          "Ini halaman kerja internal RJD Apparel. Untuk melacak order & produksi Anda, " +
          "masuk lewat Portal Klien.",
          { teks: "Buka Portal Klien", href: d.tujuan || "/p/tracking.html" });
        return;
      }

      // ---------- BUKAN SIAPA-SIAPA ----------
      // Tidak diberi tombol ke mana pun: tidak ada halaman yang jadi haknya,
      // dan tombol yang mengarah ke layar penolakan lain cuma memperpanjang
      // rasa bingung.
      rjdLayarTolak_("Akun belum terdaftar",
        "Email yang Anda gunakan belum terdaftar di sistem RJD Apparel, baik sebagai " +
        "staff maupun sebagai klien. Hubungi tim RJD Apparel untuk didaftarkan.", null);
    })
    .catch(function () {
      if (selesai) return;
      selesai = true;
      clearTimeout(jaring);
      // Gagal -> TAHAN, jangan diteruskan. Dulu pola di berkas ini adalah
      // "gagal -> tampilkan apa adanya", dan itu benar untuk penyembunyian menu.
      // Di sini tidak: kegagalan yang membuka kerangka mengembalikan persis bug
      // yang mau ditutup, dan kegagalan jaringan justru KEADAAN YANG PALING
      // MUNGKIN terjadi di lantai produksi dengan sinyal seadanya.
      // Tombolnya menolong staff (coba lagi -> masuk) dan tidak menolong yang
      // tidak berhak (coba lagi -> ditolak lagi).
      //
      // v229: KECUALI halaman sudah tergambar dari peran tersimpan. Menutupi
      // layar yang berfungsi karena verifikasi latar gagal jaringan justru
      // merusak hal yang paling ingin ditolong -- staf lantai dengan sinyal
      // seadanya. Yang terlihat maksimal data lama milik orang itu sendiri,
      // dan backend tetap menolak tiap permintaan baru. Sesi yang benar-benar
      // kedaluwarsa tetap tertangkap penjaga fetch global (rjdSesiHabis_).
      if (cepat) return;
      rjdLayarTolak_("Gagal memeriksa akses",
        "Tidak berhasil menghubungi server untuk memeriksa hak akses. Periksa " +
        "sambungan internet Anda lalu coba lagi.",
        { teks: "Coba lagi", saatKlik: function () { window.location.reload(); } });
    });
}

/* ============================================================
   SNAPSHOT LOKAL (v226) -- "tampilkan yang terakhir dulu, segarkan di latar"
   ============================================================
   Halaman menyimpan data terakhir yang berhasil dimuat ke localStorage.
   Saat dibuka lagi, data itu langsung digambar (< 1 detik) sementara server
   dipanggil di latar; begitu jawaban segar datang, tampilan diganti diam-
   diam. Ini yang membuat AppSheet terasa instan -- dan bisa ditiru tanpa
   service worker (Blogger tidak bisa menyimpan file di akar domain).
   Kunci dipisah per email supaya dua staf di satu HP tidak saling melihat. */
function rjdSnapshotKunci_(nama) {
  return "rjd_snap:" + nama + ":" + rjdEmailLogin_();
}
function rjdSnapshotSimpan_(nama, data) {
  var isi = null;
  try { isi = JSON.stringify({ t: Date.now(), d: data }); } catch (e) { return; }
  try { localStorage.setItem(rjdSnapshotKunci_(nama), isi); return; }
  catch (e) { /* kemungkinan besar kuota penuh -- ditangani di bawah */ }
  // v228: SEBELUM menyerah, buang snapshot kedaluwarsa lalu coba SEKALI lagi.
  // Sejak v228 ada 8 halaman yang menyimpan snapshot, semuanya berbagi kuota
  // localStorage +-5 MB milik satu domain. Tanpa ini, halaman yang kebetulan
  // memuat paling akhir adalah yang selamanya kehilangan snapshot -- dan
  // gejalanya (satu halaman terasa lambat, yang lain cepat) nyaris mustahil
  // ditebak sebabnya.
  try {
    rjdSnapshotBersihkan_(0);
    localStorage.setItem(rjdSnapshotKunci_(nama), isi);
  } catch (e2) { /* memang tidak muat / private mode -> halaman tetap jalan tanpa snapshot */ }
}

/**
 * v228: buang snapshot yang lebih tua dari `maksHari` (default 14).
 * maksHari 0 = buang SEMUA snapshot milik siapa pun -- dipakai sebagai jalan
 * terakhir saat kuota penuh. Aman: snapshot cuma salinan, bukan sumber data.
 */
function rjdSnapshotBersihkan_(maksHari) {
  var batas = (maksHari === 0) ? 0 : (Date.now() - (maksHari || 14) * 24 * 60 * 60 * 1000);
  var buang = [];
  try {
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (!k || k.indexOf("rjd_snap:") !== 0) continue;
      if (batas === 0) { buang.push(k); continue; }
      var t = 0;
      try { t = (JSON.parse(localStorage.getItem(k)) || {}).t || 0; } catch (e) { t = 0; }
      if (!t || t < batas) buang.push(k);   // tanpa stempel waktu = bentuk lama, buang
    }
    buang.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) { /* abaikan */ } });
  } catch (e) { /* localStorage tidak tersedia -> tidak ada yang perlu dibersihkan */ }
  return buang.length;
}

/**
 * v228: bilah kecil "data tersimpan pukul HH.MM" di atas sebuah wadah.
 * SATU implementasi untuk semua halaman -- kalau tiap halaman menulis
 * penandanya sendiri, cepat atau lambat ada halaman yang lupa membuangnya
 * saat data segar tiba, dan orang membaca angka lama tanpa tahu itu lama.
 *
 * `el` boleh elemen atau id. Aman dipanggil untuk wadah yang tidak ada.
 */
/**
 * v229: bilah dipasang sebagai SAUDARA di ATAS wadah, bukan anak pertamanya.
 *
 * Dua alasan, dua-duanya ketahuan saat memasang di halaman Kas:
 * 1. #ks-saldo adalah wadah flex. Bilah yang jadi anaknya berubah jadi item
 *    sejajar kartu saldo -- kotak sempit di samping angka, bukan garis
 *    keterangan di atasnya.
 * 2. Sebagai anak, bilah ikut terhapus setiap kali innerHTML wadahnya
 *    ditulis ulang -- termasuk oleh penangan galat, yaitu saat bilah justru
 *    paling perlu bertahan.
 * Konsekuensinya: bilah TIDAK lagi hilang sendiri. rjdSnapshotBarHapus_
 * WAJIB dipanggil saat data segar tiba -- semua halaman sudah melakukannya.
 */
function rjdSnapshotBarCari_(wadah) {
  var s = wadah.previousElementSibling;
  return (s && s.classList && s.classList.contains("rjd-snap-bar")) ? s : null;
}
function rjdSnapshotBarPasang_(wadah) {
  var bar = rjdSnapshotBarCari_(wadah);
  if (!bar) {
    bar = document.createElement("div");
    bar.className = "rjd-snap-bar";
    wadah.parentNode.insertBefore(bar, wadah);
  }
  return bar;
}
function rjdSnapshotBar_(el, waktu) {
  var wadah = (typeof el === "string") ? document.getElementById(el) : el;
  if (!wadah || !wadah.parentNode) return;
  var bar = rjdSnapshotBarPasang_(wadah);
  bar.textContent = "Data tersimpan pukul " + rjdJamPendek_(waktu) + " \u00b7 memperbarui dari server\u2026";
  bar.classList.remove("rjd-snap-bar-gagal");
}

/**
 * v229: bilah versi GAGAL. Dipakai saat penyegaran tidak berhasil.
 *
 * Ini menutup cacat v228: kalau permintaan segar gagal, penangan galat
 * menimpa wadah tabel -- termasuk bilahnya -- sementara angka ringkasan di
 * wadah LAIN tetap memajang data lama TANPA keterangan apa pun. Justru saat
 * jaringan gagal itulah label paling dibutuhkan; angka basi tanpa keterangan
 * adalah bentuk sistem berbohong. Karena itu bilah gagal ditaruh di wadah
 * yang TIDAK ditimpa penangan galat, dan ia MENETAP.
 */
function rjdSnapshotBarGagal_(el, waktu) {
  var wadah = (typeof el === "string") ? document.getElementById(el) : el;
  if (!wadah || !wadah.parentNode) return;
  var bar = rjdSnapshotBarPasang_(wadah);
  bar.classList.add("rjd-snap-bar-gagal");
  bar.textContent = waktu
    ? "Gagal memperbarui \u2014 angka ini tersimpan pukul " + rjdJamPendek_(waktu) + ", bukan yang terbaru."
    : "Gagal memperbarui dari server.";
}
function rjdSnapshotBarHapus_(el) {
  var wadah = (typeof el === "string") ? document.getElementById(el) : el;
  if (!wadah) return;
  var bar = rjdSnapshotBarCari_(wadah);
  if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
}
/** @return {{data:*, umurMenit:number, waktu:Date}|null} */
function rjdSnapshotBaca_(nama, maksUmurMenit) {
  try {
    var raw = localStorage.getItem(rjdSnapshotKunci_(nama)); if (!raw) return null;
    var o = JSON.parse(raw); var umur = (Date.now() - o.t) / 60000;
    if (maksUmurMenit && umur > maksUmurMenit) return null;
    return { data: o.d, umurMenit: umur, waktu: new Date(o.t) };
  } catch (e) { return null; }
}
function rjdJamPendek_(d) { return String(d.getHours()).padStart(2, "0") + "." + String(d.getMinutes()).padStart(2, "0"); }

/* ============================================================
   PENJAGA SESI KEDALUWARSA -- GLOBAL (v141, naik dari spk v123)
   ============================================================
   Token ID Google berumur +-1 jam. Begitu kedaluwarsa, SEMUA panggilan
   API menjawab "Login gagal diverifikasi. Coba login ulang." -- padahal
   form login hanya ada di keadaan belum-login, dan sesi tersimpan
   (localStorage "db_session") masih dianggap sah oleh halaman: muat
   ulang biasa kembali ke jebakan yang sama.

   v123 memasang penjaga ini HANYA di halaman SPK (SP_API_URL).
   Dashboard, portal, omset, QC, invoice, pengiriman tetap bisa terjebak.
   v141 memindahkannya ke sini -- simpro-global.js dimuat di SEMUA
   halaman sebelum skrip halaman mana pun -- dan menyadap SEMUA API
   SIMPRO yang dikenal. Daftar URL dibaca SAAT fetch terjadi, bukan saat
   penjaga dipasang: konstanta *_API_URL milik halaman baru terdefinisi
   setelah skrip halamannya dimuat.

   Blok kembar di simpro-spk.js DIHAPUS pada v141 (tombstone di sana). */
(function rjdPasangPenjagaSesi_() {
  if (window.__rjdPenjagaSesi) return;   // jangan sadap fetch dua kali
  window.__rjdPenjagaSesi = true;

  const fetchAsli = window.fetch.bind(window);
  let sudahTampil = false;

  // NISAN v245: daftar pintu API yang dulu ada di sini dipindah ke top-level
  // rjdDaftarApi_() dan dipakai bersama rjdApiUrlMenu_. Dua daftar untuk satu
  // hal sudah terbukti melewatkan halaman yang berbeda-beda.

  // v404: opsi { judul, teks } untuk sesi perangkat yang berakhir (teksnya dari server: dicabut / tidak dipakai sekian lama).
  // z-index 10000: lapisan ini muncul SEBELUM halaman memproses jawaban yang sama, jadi layar "Gagal memeriksa akses" milik
  // satpam (z 9999) yang dipasang sesudahnya tidak boleh menutupinya.
  window.rjdSesiHabis_ = function (opsi) {
    if (sudahTampil || document.getElementById("rjd-sesi-habis")) return;
    sudahTampil = true;
    const o = opsi || {}, esc = function (t) { return String(t).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
    const layar = document.createElement("div");
    layar.id = "rjd-sesi-habis";
    layar.style.cssText = "position:fixed;inset:0;z-index:10000;background:rgba(23,33,47,.55);" +
      "display:flex;align-items:center;justify-content:center;padding:20px";
    layar.innerHTML =
      '<div style="background:#fff;border-radius:16px;max-width:420px;padding:28px 24px;text-align:center;font-family:inherit">' +
      '<h3 style="margin:0 0 10px">' + esc(o.judul || "Sesi login berakhir") + '</h3>' +
      '<p style="color:#5F6B7A;margin:0 0 18px">' + (o.teks ? esc(o.teks) + " " : "Login Google berumur sekitar satu jam. ") +
      'Data yang belum disimpan tidak terkirim &#8212; login lagi lalu ulangi langkah terakhirmu.</p>' +
      '<button id="rjd-sesi-ulang" style="width:100%;padding:13px 0;background:#17212F;color:#fff;border:none;border-radius:10px;font-weight:700;cursor:pointer" type="button">Login ulang</button></div>';
    document.body.appendChild(layar);
    document.getElementById("rjd-sesi-ulang").onclick = function () {
      // Halaman yang bisa menerima login baru tanpa dimuat ulang (portal klien): isian yang belum terkirim tetap ada di layarnya.
      if (typeof window.rjdLoginUlangDiTempat_ === "function") { layar.remove(); sudahTampil = false; window.rjdLoginUlangDiTempat_(); return; }
      // Hapus DIAM (bukan "keluar"): login Google yang habis di satu halaman tidak boleh mencabut sesi perangkat kelas lain.
      rjdSesiHapusDiam_("db_session");
      window.location.reload();
    };
  };

  /* ------------------------------------------------------------
     v219: ULANG OTOMATIS UNTUK AKSI BACA.

     1 Sep 2026, terbukti lewat eksperimen di Console: server SIMPRO sehat,
     deployment sehat, kode sehat -- permintaan yang sama persis dijawab
     JSON benar saat dikirim sebagai navigasi -- tapi saat dikirim lewat
     fetch lintas-asal, Google KADANG membalas 200 tanpa header
     Access-Control-Allow-Origin. Browser lalu melempar "Failed to fetch"
     padahal server sudah mengerjakan permintaannya. Ini perilaku di
     infrastruktur Google, bukan sesuatu yang bisa diperbaiki di skrip.

     Yang bisa dilakukan: tidak menyerah pada percobaan pertama. Aksi BACA
     (get*, cek*, diagnosa*) aman diulang -- tidak mengubah apa pun -- jadi
     diulang sampai dua kali dengan jeda. Aksi TULIS tidak diulang di sini:
     halaman yang menulis punya cara sendiri memastikan hasilnya (jadwal:
     baca ulang sheet; distribusi: penjaga batch), dan mengulang tulis dari
     lapisan yang tidak tahu artinya adalah cara terbaik menggandakan data.
     ------------------------------------------------------------ */
  function rjdAksiDariBody_(opts) {
    try { return String(JSON.parse(opts && opts.body).action || ""); } catch (e) { return ""; }
  }
  function rjdTunggu_(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }

  window.fetch = function (url, opts) {
    const alamatAwal = (url && url.url) ? String(url.url) : String(url);
    const apiKita = rjdDaftarApi_().indexOf(alamatAwal) !== -1;
    const aksi = apiKita ? rjdAksiDariBody_(opts) : "";
    const bacaSaja = /^(get|cek|diagnosa|hitung|ambil|cari)/i.test(aksi);
    // Aksi tulis apa pun bisa mengubah daftar nomor kotak Cari (blok PENCARIAN DATA): ditandai saat dikirim dan saat dijawab.
    const tulis = aksi !== "" && !bacaSaja && aksi !== "buatSesiLogin" && aksi !== "akhiriSesiLogin";
    // opts.rjdDiam = permintaan latar yang tidak diminta orangnya (daftar nomor kotak Cari): sesi yang habis dijelaskan peminta sendiri,
    // bukan lewat lapisan penuh layar di atas isian yang belum disimpan. Permintaan halaman berikutnya tetap menampilkan lapisan itu.
    const diam = !!(opts && opts.rjdDiam);

    // v404 SESI PERANGKAT (kepala berkas): halaman yang memegang login Google sejak sebelum penukaran tetap mengirim token
    // Google -- diganti di sini dengan sesi kelas halaman ini; belum ada sesi -> ditukar sekali (tidak ditunggu). Aksi KOSONG
    // ikut: rute utama dashboard dikirim tanpa action ({ idToken, page: "dashboard" }).
    let optsKirim = opts, tokenSesi = "";
    const kelasSesi = apiKita && aksi !== "buatSesiLogin" && aksi !== "akhiriSesiLogin" ? rjdSesiKelas_() : null;
    if (kelasSesi) {
      const tok = rjdSesiTokenBody_(opts), sesi = rjdSesiUntukHalaman_(kelasSesi);
      if (rjdSesiAdalah_(tok)) tokenSesi = tok;
      else if (sesi && tok) { optsKirim = rjdSesiGantiToken_(opts, sesi.o.token); if (optsKirim !== opts) tokenSesi = sesi.o.token; }
      else if (tok && tok.split(".").length === 3) rjdSesiTukar_(kelasSesi, tok, alamatAwal);
    }
    const kirim = function () { return fetchAsli(url, optsKirim); };

    let p = kirim();
    if (tulis) { rjdCariTandaiBasi_(); p.then(rjdCariTandaiBasi_, rjdCariTandaiBasi_); }
    if (apiKita && bacaSaja) {
      // Hanya TypeError (jaringan/CORS) yang diulang. Jawaban HTTP apa pun,
      // termasuk error, sudah sampai -- tidak ada gunanya diulang.
      p = p.catch(function (e1) {
        if (!(e1 instanceof TypeError)) throw e1;
        return rjdTunggu_(1500).then(kirim);
      }).catch(function (e2) {
        if (!(e2 instanceof TypeError)) throw e2;
        return rjdTunggu_(3000).then(kirim);
      });
    }

    if (tokenSesi) {
      // Jawaban untuk token sesi diperiksa SEBELUM diserahkan ke halaman: sesiHabis -> sesi dibuang + lapisan login ulang;
      // sesiLuarLingkup -> dicoba ulang SEKALI dengan login Google yang masih berlaku (kalau tidak ada, jawabannya diteruskan).
      p = p.then(function (r) {
        if (!r || typeof r.clone !== "function") return r;
        return r.clone().json().then(function (d) {
          if (d && d.sesiHabis) {
            if (diam) return r;
            rjdSesiBuangToken_(tokenSesi);
            window.rjdSesiHabis_({ judul: "Sesi perangkat berakhir", teks: String(d.error || "Sesi perangkat ini tidak berlaku lagi.") });
            return r;
          }
          const g = d && d.sesiLuarLingkup ? rjdSesiGoogle_() : null;
          return g ? fetchAsli(url, rjdSesiGantiToken_(opts, g.token)) : r;
        }, function () { return r; });
      });
    }

    try {
      const alamat = alamatAwal;
      if (apiKita) {
        return p.then(function (r) {
          // v219: mengintip tidak boleh menjatuhkan permintaan. Kalau objeknya
          // bukan Response sungguhan (tanpa clone), lewati saja.
          try {
            if (r && typeof r.clone === "function") {
              r.clone().json().then(function (d) {
                if (!diam && d && d.error && /login gagal diverifikasi/i.test(String(d.error))) {
                  window.rjdSesiHabis_();
                }
              }).catch(function () { /* bukan json -- biarkan */ });
            }
          } catch (eIntip) { /* penjaga tidak boleh mematikan fetch */ }
          return r;
        });
      }
    } catch (e) { /* penjaga tidak boleh mematikan fetch */ }
    return p;
  };
})();

/* ============================================================================
 * ROADMAP-ERP Tahap 1 sub-rilis C (v379) -- LAYAR MASTER DATA BERKODE.
 *
 * Satu komponen untuk empat master (warna / size / kain di halaman produksi, supplier di halaman kas),
 * memakai rute yang dirilis gs @410: getMasterERP/simpanMasterERP (area produksi) dan
 * getMasterSupplier/simpanMasterSupplier (area keuangan). Sampai v378 master hanya bisa disunting di
 * Sheets -- sama seperti Master Harga Kain -- jadi kolom Alias (yang menentukan Kode Warna tiap baris
 * transaksi sejak gs @411) tidak pernah dilihat orang yang mengetik warnanya.
 *
 * Yang SENGAJA tidak ada di sini, karena servernya menolak: hapus baris (nonaktif saja) dan ganti
 * kode. Dua-duanya bukan kekurangan layar; kode yang sudah dirujuk 4.654 baris transaksi tidak boleh
 * bergeser dari layar mana pun.
 *
 * Siapa boleh mengubah ditentukan SERVER (erpBolehUbah_: warna/size/kain = full+admin, supplier =
 * full+finance). Halaman hanya mencerminkannya lewat cfg.bolehUbah supaya tombol yang pasti ditolak
 * tidak ditawarkan; null = peran belum diketahui, tombol tetap tampil dan server yang memutuskan.
 *
 * Handler tombol dipasang lewat addEventListener + dataset, bukan onclick berstring: nama warna
 * datang dari form order publik (P18-B), dan cara termurah supaya apostrof di dalamnya tidak pernah
 * jadi kode adalah tidak menaruhnya di atribut kode sama sekali.
 * ========================================================================== */
const RJD_MASTER_SKEMA = {
  warna: { judul: "Master Warna", aksiBaca: "getMasterERP", aksiSimpan: "simpanMasterERP", kunci: "Kode Warna", nama: "Nama",
    medan: [["Nama", "teks"], ["Alias", "alias"], ["Aktif", "aktif"], ["Catatan", "teks"]],
    info: "Nama kanonik + Alias (dipisah titik koma) menentukan Kode Warna tiap baris transaksi. Menggabungkan dua ejaan = isi Alias di satu baris, nonaktifkan yang lain." },
  size: { judul: "Master Size", aksiBaca: "getMasterERP", aksiSimpan: "simpanMasterERP", kunci: "Kode Size", nama: "Label",
    medan: [["Label", "teks"], ["Urutan", "angka"], ["Aktif", "aktif"], ["Catatan", "teks"]],
    info: "Urutan menentukan susunan kolom size di tabel per-size." },
  kain: { judul: "Master Kain", aksiBaca: "getMasterERP", aksiSimpan: "simpanMasterERP", kunci: "Kode Kain", nama: "Nama",
    medan: [["Nama", "teks"], ["Jenis", "teks"], ["Gramasi", "angka"], ["Lebar (cm)", "angka"], ["Satuan Beli", "pilih", ["m", "yd", "kg", "roll"]],
      ["Faktor ke Meter", "angka"], ["Supplier Utama", "teks"], ["Aktif", "aktif"], ["Catatan", "teks"]],
    info: "Satu baris = satu barang fisik (Kode Kain gelaran/roll). Jenis adalah slot penyusun style (Polos, Motif), bukan barangnya." },
  supplier: { judul: "Master Supplier", aksiBaca: "getMasterSupplier", aksiSimpan: "simpanMasterSupplier", kunci: "ID Supplier", nama: "Nama",
    medan: [["Nama", "teks"], ["Jenis", "pilih", ["kain", "aksesoris", "subkon", "jasa"]], ["Kontak", "teks"], ["Rekening", "teks"],
      ["Termin Bayar", "angka"], ["PKP", "yatidak"], ["Aktif", "aktif"], ["Catatan", "teks"]],
    info: "Dipakai Tahap 2 (pembelian & utang). Termin Bayar dalam hari; PKP menentukan PPN di faktur pembelian." }
};
const RJD_MASTER_ = {};   // keadaan per jenis: { wadah, cfg, baris, kolom, status, urut, cari, semua }

function rjdMasterAngka_(v) {
  const t = String(v === null || v === undefined ? "" : v).trim().replace(/\s/g, "");
  if (t === "") return 0;
  if (!/^-?\d+([.,]\d+)?$/.test(t)) return NaN;
  return Number(t.replace(",", "."));
}
function rjdMasterAktif_(v) { const t = String(v === null || v === undefined ? "" : v).trim().toLowerCase(); return t === "" || t === "ya" || t === "true" || t === "1" || t === "aktif"; }
function rjdMasterE_(s) { return rjdEscapeHtml_(s === null || s === undefined ? "" : String(s)); }

/**
 * Pasang komponen ke sebuah wadah. cfg = { apiUrl, idToken (nilai atau fungsi), bolehUbah: fn -> true/false/null }.
 * Idempoten per wadah+jenis: pemanggil yang merender ulang halamannya (ksRender tiap muat kas) tidak
 * memicu fetch kedua; yang memuat ulang hanya tombol Muat ulang dan sukses simpan.
 */
function rjdMasterPasang(wadah, jenis, cfg) {
  if (!wadah || !RJD_MASTER_SKEMA[jenis]) return;
  const ada = RJD_MASTER_[jenis];
  if (ada && ada.wadah === wadah && wadah.dataset.rjdMaster === jenis) { rjdMasterRender_(jenis); return; }
  wadah.dataset.rjdMaster = jenis;
  RJD_MASTER_[jenis] = { wadah: wadah, cfg: cfg || {}, baris: null, kolom: [], status: "", urut: 0, cari: "", semua: false };
  rjdMasterMuat_(jenis);
}

function rjdMasterMuat_(jenis) {
  const st = RJD_MASTER_[jenis]; if (!st) return;
  const sk = RJD_MASTER_SKEMA[jenis], urut = ++st.urut;
  st.status = "memuat"; rjdMasterRender_(jenis);
  const badan = { idToken: rjdMasterToken_(st), action: sk.aksiBaca };
  if (sk.aksiBaca === "getMasterERP") badan.jenis = jenis;   // rute membaca body.jenis di tingkat atas, bukan payload
  return fetch(st.cfg.apiUrl, { method: "POST", body: JSON.stringify(badan) })
    .then(function (r) { return r.text(); })
    .then(function (teks) {
      let d; try { d = JSON.parse(teks); } catch (e) { throw new Error("Jawaban server tidak terbaca: " + String(teks || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 60)); }
      if (!d || !d.success) throw new Error((d && d.error) || "Permintaan ditolak server.");
      // Jawaban yang disusul (orang sudah pindah tab lalu kembali) dibuang -- pola PF-3/v343.
      if (urut !== st.urut) return;
      st.baris = Array.isArray(d.baris) ? d.baris : []; st.kolom = Array.isArray(d.kolom) ? d.kolom : []; st.status = "";
      rjdMasterRender_(jenis);
    })
    .catch(function (e) {
      if (urut !== st.urut) return;
      st.status = (e && /Failed to fetch|NetworkError|jaringan/i.test(String(e.message || e)))
        ? "Master tidak sampai ke server -- sambungan terputus di tengah jalan. Coba lagi."
        : "Gagal memuat master: " + String((e && e.message) || e);
      rjdMasterRender_(jenis);
    });
}

/** Token dibaca SAAT fetch, bukan saat pasang: SP_ID_TOKEN/KS_ID_TOKEN adalah `let` halaman yang berganti
 *  sesudah login ulang, dan komponen ini hidup lebih lama dari satu sesi Google (~1 jam). */
function rjdMasterToken_(st) { const t = st.cfg.idToken; return typeof t === "function" ? t() : t; }
function rjdMasterBolehUbah_(st) {
  const b = typeof st.cfg.bolehUbah === "function" ? st.cfg.bolehUbah() : st.cfg.bolehUbah;
  return b === null || b === undefined ? null : !!b;
}

function rjdMasterRender_(jenis) {
  const st = RJD_MASTER_[jenis]; if (!st || !st.wadah) return;
  const sk = RJD_MASTER_SKEMA[jenis], W = st.wadah;
  const boleh = rjdMasterBolehUbah_(st);
  let h = '<div class="rjd-master" data-jenis="' + jenis + '">';
  h += '<p class="rjd-master-info">' + rjdMasterE_(sk.info) + (boleh === false ? ' <b>Peran Anda hanya membaca master ini.</b>' : '') + '</p>';
  if (st.status) {
    const memuat = st.status === "memuat";
    h += '<p class="rjd-master-status' + (memuat ? '' : ' rjd-master-galat') + '">' + rjdMasterE_(memuat ? "Memuat " + sk.judul.toLowerCase() + "..." : st.status) + '</p>';
    if (!memuat) h += '<div class="rjd-master-aksi"><button type="button" class="rjd-btn" data-aksi="muat">Coba lagi</button></div>';
    W.innerHTML = h + '</div>'; rjdMasterSambung_(jenis); return;
  }
  const baris = st.baris || [];
  const nonaktif = baris.filter(function (o) { return !rjdMasterAktif_(o.Aktif); }).length;
  h += '<div class="rjd-master-alat">' +
    '<input type="search" class="rjd-master-cari" placeholder="Cari kode / nama / alias" value="' + rjdMasterE_(st.cari) + '" aria-label="Cari">' +
    '<label class="rjd-master-sakelar"><input type="checkbox" data-aksi="semua"' + (st.semua ? ' checked' : '') + '> Tampilkan nonaktif (' + nonaktif + ')</label>' +
    (boleh !== false ? '<button type="button" class="rjd-btn rjd-btn-primary" data-aksi="tambah">+ Tambah</button>' : '') +
    '<button type="button" class="rjd-btn" data-aksi="muat" title="Muat ulang dari server">Muat ulang</button>' +
    '<span class="rjd-master-hitung"></span></div>';   // diisi rjdMasterRenderTabel_
  h += '<div class="rjd-master-tabelwrap"></div></div>';
  W.innerHTML = h; rjdMasterRenderTabel_(jenis); rjdMasterSambung_(jenis);
}

/** Hanya TABEL (+ hitungnya) yang digambar ulang tiap ketikan; bilah alat dan kotak cari tidak dibongkar
 *  (aturan v351: fokus & kursor tetap di tempatnya tanpa focus()/setSelectionRange). */
function rjdMasterRenderTabel_(jenis) {
  const st = RJD_MASTER_[jenis], sk = RJD_MASTER_SKEMA[jenis], W = st.wadah;
  const wrap = W.querySelector(".rjd-master-tabelwrap"); if (!wrap) return;
  const boleh = rjdMasterBolehUbah_(st);
  const baris = st.baris || [], q = st.cari.trim().toLowerCase();
  const tampil = baris.filter(function (o) {
    if (!st.semua && !rjdMasterAktif_(o.Aktif)) return false;
    if (!q) return true;
    return [o[sk.kunci], o[sk.nama], o.Alias, o.Jenis, o.Kontak].some(function (v) { return String(v || "").toLowerCase().indexOf(q) !== -1; });
  });
  const hitung = W.querySelector(".rjd-master-hitung");
  if (hitung) hitung.textContent = (q || !st.semua) ? "Tersaring " + tampil.length + " dari " + baris.length : baris.length + " baris";
  const kolomTabel = [sk.kunci].concat(sk.medan.map(function (m) { return m[0]; }));
  let h = '<table class="rjd-master-tabel"><thead><tr>' +
    kolomTabel.map(function (k) { return '<th>' + rjdMasterE_(k) + '</th>'; }).join("") + (boleh !== false ? '<th></th>' : '') + '</tr></thead><tbody>';
  if (!tampil.length) h += '<tr><td colspan="' + (kolomTabel.length + 1) + '" class="rjd-master-kosong">' + (baris.length ? "Tidak ada yang cocok." : "Master masih kosong.") + '</td></tr>';
  tampil.forEach(function (o) {
    const aktif = rjdMasterAktif_(o.Aktif);
    h += '<tr data-kode="' + rjdMasterE_(o[sk.kunci]) + '"' + (aktif ? '' : ' class="rjd-master-nonaktif"') + '>' +
      kolomTabel.map(function (k, i) {
        const v = k === "Aktif" ? (aktif ? "Ya" : "Tidak") : (o[k] === null || o[k] === undefined ? "" : o[k]);
        return '<td' + (i === 0 ? ' class="rjd-master-kode"' : (k === "Catatan" ? ' class="rjd-master-catatan"' : '')) + '>' + rjdMasterE_(v) + '</td>';
      }).join("") +
      (boleh !== false ? '<td><button type="button" class="rjd-btn rjd-master-ubah" data-aksi="ubah" data-kode="' + rjdMasterE_(o[sk.kunci]) + '">Ubah</button></td>' : '') + '</tr>';
  });
  wrap.innerHTML = h + '</tbody></table>';
  wrap.querySelectorAll('[data-aksi="ubah"]').forEach(function (b) { b.addEventListener("click", function () { rjdMasterBuka_(jenis, b.dataset.kode); }); });
}

function rjdMasterSambung_(jenis) {
  const st = RJD_MASTER_[jenis], W = st.wadah;
  W.querySelectorAll("[data-aksi]").forEach(function (el) {
    const aksi = el.dataset.aksi;
    if (aksi === "ubah") return;   // disambung rjdMasterRenderTabel_ (tabelnya digambar ulang tiap ketikan)
    if (aksi === "semua") { el.addEventListener("change", function () { st.semua = el.checked; rjdMasterRenderTabel_(jenis); }); return; }
    el.addEventListener("click", function () {
      if (aksi === "muat") rjdMasterMuat_(jenis);
      else if (aksi === "tambah") rjdMasterBuka_(jenis, "");
    });
  });
  const cari = W.querySelector(".rjd-master-cari");
  if (cari) cari.addEventListener("input", function () { st.cari = cari.value; rjdMasterRenderTabel_(jenis); });
}

/** Modal form: kode kosong = baris baru. Nilai lama diambil dari keadaan, bukan dari sel tabel. */
function rjdMasterBuka_(jenis, kode) {
  const st = RJD_MASTER_[jenis], sk = RJD_MASTER_SKEMA[jenis]; if (!st) return;
  rjdMasterTutup_();
  const lama = kode ? (st.baris || []).filter(function (o) { return String(o[sk.kunci]) === String(kode); })[0] : null;
  if (kode && !lama) { alert("Kode " + kode + " tidak ada di daftar -- muat ulang dulu."); return; }
  const ov = document.createElement("div"); ov.className = "rjd-modal-overlay rjd-master-overlay"; ov.id = "rjd-master-modal";
  let h = '<div class="rjd-modal rjd-master-modal" role="dialog" aria-modal="true"><div class="rjd-modal-head"><div>' +
    '<div class="rjd-modal-title">' + (lama ? "Ubah " : "Tambah ") + rjdMasterE_(sk.judul.replace("Master ", "").toLowerCase()) + '</div>' +
    '<div class="rjd-modal-sub">' + (lama ? rjdMasterE_(sk.kunci + " " + lama[sk.kunci]) + " -- kode tidak bisa diganti" : "Kode dibuat server saat disimpan") + '</div></div>' +
    '<button type="button" class="rjd-modal-close" data-aksi="tutup" aria-label="Tutup">&times;</button></div>' +
    '<div class="rjd-modal-body"><form class="rjd-master-form" id="rjd-master-form" novalidate>';
  sk.medan.forEach(function (m) {
    const k = m[0], tipe = m[1], id = "rjd-mf-" + k.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
    const v = lama ? (lama[k] === null || lama[k] === undefined ? "" : lama[k]) : "";
    h += '<label class="rjd-master-field' + (tipe === "teks" && k === "Catatan" ? ' rjd-master-field-lebar' : '') + '" for="' + id + '"><span>' + rjdMasterE_(k) + (k === sk.nama ? ' *' : '') + '</span>';
    if (tipe === "aktif" || tipe === "yatidak") {
      const ya = tipe === "aktif" ? (lama ? rjdMasterAktif_(v) : true) : /^(ya|true|1)$/i.test(String(v).trim());
      h += '<select id="' + id + '" data-kolom="' + rjdMasterE_(k) + '"><option value="Ya"' + (ya ? ' selected' : '') + '>Ya</option><option value="Tidak"' + (ya ? '' : ' selected') + '>Tidak</option></select>';
    } else if (tipe === "pilih") {
      const opsi = m[2].slice(); if (v && opsi.indexOf(String(v)) === -1) opsi.unshift(String(v));
      h += '<select id="' + id + '" data-kolom="' + rjdMasterE_(k) + '"><option value="">-- pilih --</option>' +
        opsi.map(function (o) { return '<option value="' + rjdMasterE_(o) + '"' + (String(v) === o ? ' selected' : '') + '>' + rjdMasterE_(o) + '</option>'; }).join("") + '</select>';
    } else if (tipe === "angka") {
      h += '<input id="' + id + '" type="text" inputmode="decimal" data-kolom="' + rjdMasterE_(k) + '" data-tipe="angka" value="' + rjdMasterE_(v) + '">';
    } else {
      h += '<input id="' + id + '" type="text" data-kolom="' + rjdMasterE_(k) + '" value="' + rjdMasterE_(v) + '"' + (tipe === "alias" ? ' placeholder="Black; Hitam Pekat"' : '') + '>';
    }
    h += '</label>';
  });
  h += '</form><p class="rjd-master-galat hidden" id="rjd-master-form-galat"></p></div>' +
    '<div class="rjd-modal-foot"><button type="button" class="rjd-btn rjd-btn-primary" id="rjd-master-simpan" data-aksi="simpan">Simpan</button>' +
    '<button type="button" class="rjd-btn" data-aksi="tutup">Batal</button></div></div>';
  ov.innerHTML = h; ov.dataset.jenis = jenis; ov.dataset.kode = kode || "";
  document.body.appendChild(ov);
  ov.querySelectorAll('[data-aksi="tutup"]').forEach(function (b) { b.addEventListener("click", rjdMasterTutup_); });
  ov.querySelector('[data-aksi="simpan"]').addEventListener("click", function () { rjdMasterSimpan_(jenis); });
  ov.addEventListener("click", function (e) { if (e.target === ov) rjdMasterTutup_(); });
  const pertama = ov.querySelector("input, select"); if (pertama) pertama.focus();
}
function rjdMasterTutup_() { const m = document.getElementById("rjd-master-modal"); if (m) m.remove(); }
function rjdMasterGalatForm_(pesan) {
  const el = document.getElementById("rjd-master-form-galat"); if (!el) return;
  el.textContent = pesan || ""; el.classList.toggle("hidden", !pesan);
}

function rjdMasterSimpan_(jenis) {
  const st = RJD_MASTER_[jenis], sk = RJD_MASTER_SKEMA[jenis], ov = document.getElementById("rjd-master-modal");
  if (!st || !ov) return;
  const kode = ov.dataset.kode || "", isi = {}; let galat = "";
  ov.querySelectorAll("[data-kolom]").forEach(function (el) {
    const k = el.dataset.kolom; let v = el.value;
    if (el.dataset.tipe === "angka") {
      if (String(v).trim() !== "") { const n = rjdMasterAngka_(v); if (isNaN(n)) { galat = galat || (k + " '" + v + "' bukan angka -- pakai titik atau koma sekali saja."); return; } v = n; }
      else v = "";
    }
    isi[k] = v;
  });
  if (!String(isi[sk.nama] || "").trim()) galat = galat || (sk.nama + " wajib diisi.");
  if (galat) { rjdMasterGalatForm_(galat); return; }
  rjdMasterGalatForm_("");
  const btn = document.getElementById("rjd-master-simpan"), teksAsli = btn.textContent;
  btn.disabled = true; btn.textContent = "Menyimpan...";
  const pulih = function () { const b = document.getElementById("rjd-master-simpan"); if (b) { b.disabled = false; b.textContent = teksAsli; } };
  return fetch(st.cfg.apiUrl, { method: "POST", body: JSON.stringify({ idToken: rjdMasterToken_(st), action: sk.aksiSimpan, payload: { jenis: jenis, kode: kode, isi: isi } }) })
    .then(function (r) { return r.text(); })
    .then(function (teks) {
      let d; try { d = JSON.parse(teks); } catch (e) { throw new Error("Jawaban server tidak terbaca: " + String(teks || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 60)); }
      if (!d || !d.success) { pulih(); rjdMasterGalatForm_((d && d.error) || "Ditolak server."); return; }
      rjdMasterTutup_(); rjdMasterMuat_(jenis);
    })
    .catch(function (e) {
      // Jawaban hilang di jalan: isian TETAP di layar (orang tidak mengetik ulang), daftar di belakang
      // dimuat ulang supaya baris yang mungkin sudah tertulis terlihat. Simpan ulang aman dua arah:
      // ubah = tulis ulang baris yang sama, tambah = server menolak nama kembar, bukan membuat kedua.
      pulih();
      rjdMasterGalatForm_("Tidak sampai ke server -- sambungan terputus di tengah jalan. Isian masih di layar; lihat daftar di belakang, lalu simpan lagi kalau belum ada. (" + String((e && e.message) || e).slice(0, 80) + ")");
      rjdMasterMuat_(jenis);
    });
}


/* ============================================================
 * EDIT ORDER (PO) -- MODAL BERSAMA (v383, 27 Sep 2026)
 * ============================================================
 * Dipindah UTUH dari simpro-orderlist.js (dbBukaEditPO .. dbSimpanEditPO) supaya tab Orderan Berjalan di
 * halaman produksi bisa membuka form yang SAMA -- permintaan Femri: 'persis seperti edit order di order-list,'
 * tanpa harus membuka halamannya. Yang berubah cuma SAMBUNGAN ke halaman -- API, token, dan apa yang dimuat
 * ulang sesudah Simpan -- lewat rjdEditPOPasang(cfg) yang dipanggil tiap halaman di tingkat atasnya.
 * Nama fungsi db* dan variabel window.OL_EDITPO_* SENGAJA dipertahankan: onclick di markup modal dan harness
 * jalan69 memanggilnya. Gerbang rilis-web.sh menolak deklarasi kembar lintas berkas, jadi salinan lamanya di
 * orderlist.js DIHAPUS, bukan dibiarkan. CSS-nya (.rjd-modal .dbep-*) ikut pindah dari simpro-orderlist.css ke
 * bawah blok dbep di simpro-global.css dengan selektor yang IDENTIK (spesifisitas tidak berubah, jadi di
 * order-list tidak ada seri yang berbalik). Gerbangnya uji/ukur-editpo.py: gaya terkomputasi modal di
 * order-list SEBELUM vs SESUDAH, dan order-list vs produksi -- keduanya 0 beda (jalan128 C menjaganya).
 * ============================================================ */
function rjdEditPOPasang(cfg) { window.RJD_EDITPO_CFG = cfg || null; }
function rjdEditPOCfg_() {
  const c = window.RJD_EDITPO_CFG;
  if (!c || !c.apiUrl || typeof c.idToken !== "function") {
    throw new Error("Edit Order belum disambungkan ke halaman ini (rjdEditPOPasang belum dipanggil).");
  }
  return c;
}
function rjdEditPOSesudahSimpan_() {
  const c = window.RJD_EDITPO_CFG;
  if (c && typeof c.sesudahSimpan === "function") { try { c.sesudahSimpan(); } catch (e) { console.warn("sesudahSimpan gagal:", e); } }
}

/* ============================================================
 * v536 -- SUSUNAN FORM EDIT ORDER (Femri 15 Des 2026: "Pakai versi 2, tab berjalan, bangun ke halaman aslinya")
 * ============================================================
 * dbRenderEditPO tetap membangun SEMUA isian seperti dulu; dbepSusun_ dipanggil di ujungnya dan hanya MENATA ULANG yang sudah
 * ada: satu bagian per tab (Umum | tiap item | + Item), panel order/artikel dilipat, jumlah per item, tanda perubahan yang
 * belum disimpan. Tidak ada isian yang dibuat, dihapus, atau diganti namanya di sini, jadi dbSimpanEditPO mengumpulkan
 * kiriman yang persis sama (bagian yang tersembunyi tetap di halaman; `hidden` bukan `disabled`).
 * Yang sengaja TIDAK ikut: form order Portal Klien dan modal proofing (kelas of-* yang sama, pembangun lain).
 * Gayanya .ox-form di simpro-global.css, supaya halaman Produksi membuka form yang sama rupanya (jalan128 C).
 * ============================================================ */
const DBEP_GARIS_ = function (d, kelas) { return '<svg class="' + kelas + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
const DBEP_IKON = { bawah: DBEP_GARIS_('<path d="M6 9l6 6 6-6"/>', "ox-panah"), gembok: DBEP_GARIS_('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', "ox-gembok") };
/** Selisih hari dari hari ini (WIB) ke tanggal yyyy-mm-dd; null kalau bukan tanggal. */
function rjdHariLagi_(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); if (!m) return null;
  const k = new Date(Date.now() + 7 * 3600000);
  return Math.round((Date.UTC(m[1], m[2] - 1, m[3]) - Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate())) / 86400000);
}
function dbepN_(n) { return Number(n || 0).toLocaleString("id-ID"); }
/** Hanya menulis kalau isinya berubah: pengamat di dbepSusun_ tidak boleh terpicu oleh tulisannya sendiri. */
function dbepIsi_(el, html) { if (el && el.__h !== html) { el.__h = html; el.innerHTML = html; } }
function dbepBanyak_(w, s, satuan) { const n = w.querySelectorAll(s).length; return n ? n + " " + satuan : ""; }
function dbepLipat_(w, judul, ket, ringkas) {
  if (!w) return;
  const h = w.querySelector("h4"), d = document.createElement("details"), s = document.createElement("summary"), isi = ringkas(w).filter(Boolean).join(", "), b = document.createElement("div");
  if (h) h.remove();
  d.className = "ox-lipat"; s.innerHTML = '<span><b>' + judul + '</b><small>' + ket + '</small></span><em>' + (isi || "belum diisi") + '</em>' + DBEP_IKON.bawah; d.appendChild(s);
  while (w.firstChild) b.appendChild(w.firstChild);
  d.appendChild(b); w.appendChild(d);
  if (w.querySelector(".dbep-belum-terdaftar")) d.open = true;   // petunjuk "artikel belum terdaftar, isi di panel ini" harus terbaca tanpa dibuka dulu (jalan157)
  d.addEventListener("toggle", function () { if (d.open && typeof rjdAutoGrow === "function") d.querySelectorAll("textarea.rjd-autogrow").forEach(rjdAutoGrow); });
}
/** Sidik isi tiap bagian: nilai semua isian, berurutan. Baris yang ditambah atau dihapus ikut mengubahnya. */
function dbepSidik_() {
  return [].map.call(document.querySelectorAll("#db-editpo-body > .ox-bagian"), function (el) {
    return [].map.call(el.querySelectorAll("input, select, textarea"), function (f) { return f.type === "checkbox" || f.type === "radio" ? (f.checked ? 1 : 0) : f.value; }).join("\u0001");
  });
}
/** Per bagian: berubah atau tidak sejak form digambar. Bagian "+ Item" tidak dihitung: ia punya tombol simpannya sendiri. */
function dbepBerubah_() { const kini = dbepSidik_(), n = kini.length - 1, awal = window.DBEP_AWAL || []; return kini.map(function (s, i) { return i < n && s !== awal[i]; }); }
function dbepHitung_() {
  const badan = document.getElementById("db-editpo-body"), ov = document.getElementById("db-editpo-overlay"); if (!badan || !ov || !ov.classList.contains("ox-form")) return;
  const deret = ov.querySelector(".ox-ft"), ubah = dbepBerubah_(), akhir = badan.children.length - 1; let total = 0;
  [].forEach.call(badan.children, function (el, n) {
    const t = deret.children[n]; if (!t) return;
    let q = null;
    if (n > 0 && n < akhir) {
      q = 0; el.querySelectorAll(".dbep-qty").forEach(function (f) { q += Number(f.value) || 0; }); total += q;
      dbepIsi_(el.querySelector(".ox-ring"), '<b>' + dbepN_(q) + ' pcs</b><span>' + el.querySelectorAll(".of-warna-wrap tbody tr").length + ' warna</span><span>' + el.querySelectorAll(".dbep-size-cb:checked").length + ' ukuran</span>');
    }
    dbepIsi_(t, rjdEscapeHtml_(t.dataset.nama) + (q === null ? '' : ' <span>' + dbepN_(q) + '</span>') + (ubah[n] ? '<i class="ox-titik"></i><span class="ox-sr-saja"> (ada perubahan)</span>' : ''));
  });
  dbepIsi_(document.getElementById("db-editpo-ringkas"), 'Total order <b>' + dbepN_(total) + ' pcs</b>' + (ubah.some(Boolean) ? '<span class="ubah">Ada perubahan belum disimpan</span>' : ''));
  const dl = document.getElementById("db-editpo-deadline"), ket = document.getElementById("db-editpo-dlket"), h = dl ? rjdHariLagi_(dl.value) : null;
  if (ket) { ket.className = h === null ? "" : h < 0 ? "telat" : h <= 7 ? "dekat" : ""; dbepIsi_(ket, h === null ? "" : h < 0 ? "sudah lewat " + -h + " hari" : h === 0 ? "hari ini" : h === 1 ? "besok" : h + " hari lagi"); }
}
/** Nama kolom disalin ke selnya (di HP satu baris tabel jadi satu kartu, tiap kotak membawa namanya sendiri); kunci jadi ikon. */
function dbepLabel_() {
  document.querySelectorAll("#db-editpo-overlay .ox-bagian .of-matrix").forEach(function (t) {
    const th = [].map.call(t.querySelectorAll("thead th"), function (h) { return h.textContent.trim(); });
    t.querySelectorAll("tbody tr").forEach(function (r) { [].forEach.call(r.children, function (c, i) { if (th[i] && c.dataset.nama !== th[i]) c.dataset.nama = th[i]; }); });
  });
  document.querySelectorAll("#db-editpo-overlay .dbep-kunci").forEach(function (k) { if (k.textContent !== "") k.innerHTML = /Menunggu/.test(k.title) ? '<i class="ox-muat"></i>' : DBEP_IKON.gembok; });
  dbepHitung_();
}
function dbepSusun_(d) {
  const badan = document.getElementById("db-editpo-body"), ov = document.getElementById("db-editpo-overlay"); if (!badan || !ov) return;
  const id = String(d.idPurchaseOrder || window.OL_EDITPO_ID || ""), g = id.indexOf("/"), no = g === -1 ? id : id.slice(0, g), nama = g === -1 ? "" : id.slice(g + 1).trim();
  const p = (window.OL_DAFTAR_PO || []).filter(function (y) { return y.idPurchaseOrder === id; })[0], klien = d.namaKlien || (p && p.namaKlien) || "";
  ov.classList.add("ox-form");
  ov.querySelector(".rjd-modal-title").textContent = "Edit " + (nama || no); ov.querySelector(".rjd-modal-sub").textContent = [nama ? no : "", klien].filter(Boolean).join(" · ");
  const anak = [].slice.call(badan.children), kartu = anak.filter(function (e) { return e.classList.contains("of-item-card"); }), baru = kartu.pop();
  const umum = anak.filter(function (e) { return kartu.indexOf(e) < 0 && e !== baru && e.tagName !== "P"; }), set = document.getElementById("db-editpo-setpo"), bagian = [["Umum", umum]];
  if (set && umum.indexOf(set) >= 0) umum.push(umum.splice(umum.indexOf(set), 1)[0]);   // pengiriman dulu, set paling bawah
  kartu.forEach(function (k, n) { const it = (d.itemGroups || [])[n] || {}; bagian.push([it.style || it.artikel || "Item " + (n + 1), [k]]); });
  if (baru) bagian.push(["+ Item", [baru]]);
  anak.forEach(function (e) { if (e.tagName === "P") e.remove(); });
  const deret = document.createElement("div"); deret.className = "rjd-tabkartu-deret ox-ft"; deret.setAttribute("role", "group"); deret.setAttribute("aria-label", "Bagian form");
  bagian.forEach(function (b, n) {
    const el = document.createElement("div"); el.className = "ox-bagian"; el.hidden = n > 0; b[1].forEach(function (e) { el.appendChild(e); }); badan.appendChild(el);
    if (n > 0 && n < bagian.length - 1) { const r = document.createElement("div"); r.className = "ox-ring"; el.prepend(r); }
    const t = document.createElement("button"); t.type = "button"; t.dataset.nama = b[0]; t.textContent = b[0]; t.className = n ? "" : "active"; t.setAttribute("aria-pressed", String(!n)); deret.appendChild(t);
    t.addEventListener("click", function () {
      [].forEach.call(badan.children, function (q, i) { q.hidden = i !== n; deret.children[i].classList.toggle("active", i === n); deret.children[i].setAttribute("aria-pressed", String(i === n)); });
      badan.scrollTop = 0; t.scrollIntoView({ block: "nearest", inline: "nearest" });
      if (typeof rjdAutoGrow === "function") el.querySelectorAll("textarea.rjd-autogrow").forEach(rjdAutoGrow);
    });
  });
  const lama = ov.querySelector(".ox-ft"); if (lama) lama.remove();
  badan.before(deret);
  kartu.forEach(function (k) {
    dbepLipat_(k.querySelector(".dbep-panel-order"), "Khusus order ini", "Catatan model dan size chart custom", function (w) { const c = w.querySelector(".dbep-catatan-item"); return [c && c.value.trim() ? "catatan terisi" : "", dbepBanyak_(w, ".dbep-sc-order tr", "ukuran")]; });
    dbepLipat_(k.querySelector(".dbep-panel-artikel"), "Data artikel", "Ikut berubah di semua order yang memakai artikel ini", function (w) { return [dbepBanyak_(w, ".dbep-kmp tr", "kain"), dbepBanyak_(w, ".dbep-aks tr", "aksesoris"), dbepBanyak_(w, ".dbep-sc tr", "ukuran")]; });
  });
  [].forEach.call(badan.querySelectorAll(".of-komposisi-lbl, .of-jadwal-lbl"), function (l) {   // "Judul (opsional -- keterangan)" jadi judul dan satu baris keterangan
    const m = /^(.+?) \(opsional(?: (?:--|—) (.+))?\)$/.exec(l.textContent.trim()); if (m) l.innerHTML = rjdEscapeHtml_(m[1]) + '<small>Opsional' + (m[2] ? ', ' + rjdEscapeHtml_(m[2]) : '') + '</small>';
  });
  const dl = document.getElementById("db-editpo-deadline"); if (dl && !document.getElementById("db-editpo-dlket")) { const s = document.createElement("span"); s.id = "db-editpo-dlket"; dl.after(s); }
  badan.querySelectorAll(".dbep-qty, .dbep-harga").forEach(function (f) { f.setAttribute("inputmode", "numeric"); });
  window.DBEP_AWAL = dbepSidik_(); dbepLabel_();
  if (!badan.__dbepPasang) {   // sekali per form: badan yang sama dipakai ulang kalau isinya digambar lagi
    badan.__dbepPasang = true;
    ["input", "change", "click"].forEach(function (ev) { badan.addEventListener(ev, function () { setTimeout(dbepHitung_, 0); }); });
    let jeda = null;   // baris warna/ukuran yang ditambah, dan kunci yang datang belakangan (dbMuatProgresWarna_), diberi nama kolomnya
    new MutationObserver(function () { clearTimeout(jeda); jeda = setTimeout(dbepLabel_, 30); }).observe(badan, { childList: true, subtree: true });
  }
}
/** Tombol Tutup dan silang: form yang isinya berubah ditanya dulu. dbTutupEditPO sendiri tetap menutup langsung (dipakai sesudah Simpan berhasil). */
function dbTutupEditPOTanya_() {
  if (!document.querySelector("#db-editpo-overlay.ox-form") || !dbepBerubah_().some(Boolean) || typeof rjdKartu_ !== "function") { dbTutupEditPO(); return; }
  rjdKartu_({ id: "db-editpo-tutup", judul: "Tutup tanpa menyimpan?", ket: "Perubahan di form ini belum disimpan dan akan hilang.", isian: [], tombol: "Tutup tanpa menyimpan", bahaya: true, tidak: "Kembali ke form",
    kirim: function () { dbTutupEditPO(); return Promise.resolve(true); } });
}

function dbBukaEditPO(idPO){
  // v383: pintu masuk satu-satunya -- halaman yang belum memasang sambungannya diberi tahu, bukan diam.
  try { rjdEditPOCfg_(); } catch (e) { alert(String(e && e.message || e)); return false; }
  const lama = document.getElementById("db-editpo-overlay");
  if(lama) lama.remove();

  // Kelas modal memakai komponen BERSAMA .rjd-modal-* yang didefinisikan di
  // simpro-global.css -- satu-satunya berkas CSS yang dimuat di SEMUA halaman.
  //
  // Sebelumnya dipakai .lp-edit-* dan .om-btn, mengikuti modal proofing di
  // Portal Klien. Kelasnya benar ada, tapi cuma di simpro-tracking.css dan
  // simpro-omset.css -- dua berkas yang TIDAK dimuat di order-list.html.
  // Cabang <b:if> Blogger terisolasi penuh secara CSS, jadi meminjam nama
  // kelas dari halaman lain berarti meminjam sesuatu yang tidak ada di sini.
  //
  // Akibatnya modal ini tetap dibuat dan ditempel ke <body>, tapi tanpa
  // position:fixed -- mendarat di bawah ratusan baris tabel, sementara
  // body.style.overflow = "hidden" di bawah bikin halamannya membeku. Dari
  // sisi pemakai: tombol Edit terlihat mati. Tidak ada error, tidak ada
  // gejala, jadi tidak ada yang melaporkannya sampai 6 Agustus 2026.
  const overlay = document.createElement("div");
  overlay.className = "rjd-modal-overlay";
  overlay.id = "db-editpo-overlay";
  overlay.innerHTML =
    '<div class="rjd-modal">' +
      '<div class="rjd-modal-head">' +
        '<div><div class="rjd-modal-title">Edit Order</div>' +
        '<div class="rjd-modal-sub">' + rjdEscapeHtml_(idPO) + '</div></div>' +
        '<button class="rjd-modal-close" onclick="dbTutupEditPOTanya_()" type="button">&#10005;</button>' +
      '</div>' +
      '<div class="rjd-modal-body" id="db-editpo-body">' +
        '<p style="font-size:12.5px;color:var(--ink-soft)">Memuat...</p>' +
      '</div>' +
      '<div class="rjd-modal-foot">' +
        '<div id="db-editpo-ringkas"></div>' +
        '<button class="rjd-btn" onclick="dbTutupEditPOTanya_()" type="button">Tutup</button>' +
        '<button class="rjd-btn rjd-btn-primary" id="db-editpo-simpan" onclick="dbSimpanEditPO()" type="button">Simpan Perubahan</button>' +
        '<span id="db-editpo-status" style="margin-left:10px;font-size:12.5px;color:var(--ink-soft)"></span>' +
      '</div>' +
    '</div>';
  document.body.appendChild(overlay);
  document.body.style.overflow = "hidden";
  window.OL_EDITPO_ID = idPO;
  // @P16-C OR-4 (butuh gs >= @396): SATU kunci kirim per pembukaan form -- dipakai ulang di setiap Simpan
  // sampai sukses. Server @395 menjawab kiriman kedua berkunci sama dengan hasil yang lama, tanpa menulis.
  window.OL_EDITPO_KUNCI = "";

  fetch(rjdEditPOCfg_().apiUrl, {
    method: "POST",
    body: JSON.stringify({ idToken: rjdEditPOCfg_().idToken(), action: "getPOUntukEdit", idPurchaseOrder: idPO })
  })
  .then(function(r){ return r.json(); })
  .then(function(d){
    if(!d || !d.success){
      document.getElementById("db-editpo-body").innerHTML =
        '<p style="font-size:12.5px;color:var(--thread)">' + rjdEscapeHtml_((d && d.error) || "Gagal memuat data PO.") + '</p>';
      return;
    }
    window.OL_EDITPO_DATA = d;
    dbRenderEditPO(d);
  })
  .catch(function(){
    document.getElementById("db-editpo-body").innerHTML =
      '<p style="font-size:12.5px;color:var(--thread)">Gagal menghubungi server.</p>';
  });
  return false;
}

/**
 * v409 (3 Nov 2026, keputusan Femri; butuh gs >= @436): izin "pesanan di bawah yang sudah dikirim/ditagih". Muncul HANYA
 * sesudah server menolak penurunan qty karena lantai terkirim/tertagih -- kasus MANSL 288: pesanan asli M 408, dikirim 455
 * atas permintaan klien, qty PO dulu dinaikkan tangan supaya surat jalan lolos. Tidak ditampilkan dari awal: penjaga lantai
 * tetap menahan salah ketik, dan izin baru ditawarkan saat orang memang sedang menurunkan ke angka pesanan.
 */
function dbEditPOIzinTampil_(){
  if(document.getElementById("db-editpo-izin")) return;
  const foot = document.querySelector("#db-editpo-overlay .rjd-modal-foot");
  if(!foot) return;
  const div = document.createElement("div");
  div.id = "db-editpo-izin"; div.className = "db-editpo-izin";
  div.innerHTML =
    '<label><input type="checkbox" id="db-editpo-izin-cek"/> Pesanan klien memang lebih kecil dari yang sudah dikirim/ditagih ' +
      '(kelebihan dikirim atas permintaan klien)</label>' +
    '<input type="text" id="db-editpo-izin-alasan" class="db-editpo-izin-alasan" placeholder="Alasan (wajib) &#8212; mis. klien minta kelebihan produksi ikut dikirim"/>' +
    '<div class="db-editpo-izin-ket">Qty PO turun ke angka pesanan; surat jalan &amp; invoice yang sudah terbit tidak berubah. ' +
      'Kelebihannya tercatat di Log Edit PO.</div>';
  foot.appendChild(div);
}

function dbTutupEditPO(){
  const ov = document.getElementById("db-editpo-overlay");
  if(ov) ov.remove();
  document.body.style.overflow = "";
}

/**
 * Panel data yang berlaku UNTUK ORDER INI SAJA.
 * Rumahnya SD Rincian Sales Order, per baris warna. Diisi per ITEM lalu
 * ditulis ke semua baris warna item itu -- di lapangan catatan model & size
 * chart memang milik style, bukan milik warna.
 */
function dbPanelOrderHtml_(it, n){
  var w0 = (it.warnaList || [])[0] || {};
  var sizes = it.sizeColumns || [];
  var thSize = sizes.map(function(sz){
    return '<th class="of-th-size">' + rjdEscapeHtml_(sz) + '</th>';
  }).join("");
  var scBaris = (w0.sizeChart || []).map(function(x){ return dbBarisSizeChartHtml_(x, sizes); }).join("");
  return '<div class="of-form-section dbep-panel dbep-panel-order" data-item="' + n + '">' +
    '<h4>Berlaku untuk ORDER INI saja</h4>' +
    '<label style="display:block">Catatan Item / Detail Model' +
      '<textarea class="rjd-autogrow dbep-catatan-item" rows="2" ' +
        'placeholder="hal yang KHUSUS order ini &#8212; mis. kali ini kancing diganti gelap">' +
        rjdEscapeHtml_(w0.catatanItem || "") + '</textarea></label>' +
    '<div class="of-komposisi-hint">Untuk instruksi yang SELALU berlaku tiap artikel ini dibuat, ' +
      'tulis di Catatan Produksi (panel bawah) &#8212; bukan di sini.</div>' +
    '<div class="of-komposisi-wrap" style="margin-top:14px">' +
      '<div class="of-komposisi-lbl">Size Chart Custom</div>' +
      '<div class="of-matrix-wrap"><table class="of-matrix of-sc-tabel">' +
        '<thead><tr><th class="of-th-kmp-nama">Ukuran</th>' + thSize + '<th></th></tr></thead>' +
        '<tbody class="dbep-sc-order">' + scBaris + '</tbody>' +
      '</table></div>' +
      '<button class="of-jadwal-add" onclick="dbTambahSizeChartOrder(this)" type="button">+ Tambah Ukuran</button>' +
      '<div class="of-komposisi-hint">Kosongkan kalau memakai standar artikel.</div>' +
    '</div>' +
    '<div class="of-komposisi-hint">Kode kain per warna diisi di tabel Warna di atas &#8212; itu juga milik order ini.</div>' +
  '</div>';
}

/** Baca tabel size chart -> [{nama, perSize:{S:"100",...}}] */
function dbBacaSizeChart_(panel, selektorTbody){
  const tb = panel.querySelector(selektorTbody);
  if(!tb) return [];
  return Array.prototype.slice.call(tb.querySelectorAll(".dbep-sc-baris"))
    .map(function(tr){
      const perSize = {};
      tr.querySelectorAll(".dbep-sc-nilai").forEach(function(inp){
        const v = (inp.value || "").trim();
        if(v) perSize[inp.dataset.size] = v;
      });
      return { nama: (tr.querySelector(".dbep-sc-nama").value || "").trim(), perSize: perSize };
    })
    .filter(function(x){ return x.nama; });
}

function dbTambahSizeChartOrder(btn){
  var wrap = btn.closest(".of-komposisi-wrap");
  var tb = wrap.querySelector(".dbep-sc-order");
  if(!tb) return;
  var sizes = Array.prototype.slice.call(wrap.querySelectorAll("thead th.of-th-size"))
    .map(function(th){ return th.textContent.trim(); });
  tb.insertAdjacentHTML("beforeend", dbBarisSizeChartHtml_({}, sizes));
}

/**
 * Panel data yang berlaku untuk ARTIKEL -- LINTAS ORDER.
 *
 * Dipisah secara visual dari panel di atasnya karena akibatnya berbeda:
 * mengubah aksesoris di sini ikut ke semua order yang memakai artikel yang
 * sama. Tanpa pemisahan, orang akan menyunting satu order dan tanpa sadar
 * mengubah artikel yang dipakai order lain.
 *
 * Peringatan HANYA muncul kalau artikel dipakai lebih dari satu order.
 * Mayoritas artikel cuma dipakai sekali -- memperingatkan di situ hanya
 * melatih orang mengabaikan peringatan.
 */
function dbPanelArtikelHtml_(it, n){
  var a = it.artikelData || {};
  var dipakai = Number(it.jumlahOrderPakaiArtikel) || 1;

  var peringatan = dipakai > 1
    ? '<div class="dbep-warn">Artikel ini dipakai <b>' + dipakai + ' order</b>. ' +
      'Perubahan di panel ini ikut ke semuanya, termasuk order yang sudah selesai.</div>'
    : '';

  // 20 Nov 2026 (butuh gs >= @473; Femri, MNVDL 54): server MENDAFTARKAN artikel yang belum terdaftar kalau panel ini berisi
  // (penanda bisaDaftar). Petunjuk lama menyuruh "setujui lewat Form Order" -- jalan buntu untuk order yang SUDAH disetujui. Tanpa
  // penanda (gs lama) petunjuk lama tetap dipakai apa adanya: di sana isiannya memang dilewati.
  var belumTerdaftar = !a.adaMaster
    ? (a.bisaDaftar
      ? '<div class="of-komposisi-hint dbep-belum-terdaftar">Artikel ini belum terdaftar di Master Artikel. Isi Komposisi Kain ' +
        '(atau data artikel lain) di panel ini lalu Simpan &#8212; artikelnya didaftarkan, dan kainnya jadi pilihan di halaman cutting.</div>'
      : '<div class="of-komposisi-hint">Artikel ini belum terdaftar di Master Artikel, ' +
        'jadi isian di sini belum bisa disimpan. Setujui order lewat Form Order untuk mendaftarkannya.</div>')
    : '';

  // Kolom size mengikuti size yang DIPAKAI item ini -- sama dengan tabel Warna
  // di atasnya, supaya keduanya terbaca sebagai satu sistem.
  var sizes = it.sizeColumns || [];
  var thSize = sizes.map(function(sz){
    return '<th class="of-th-size">' + rjdEscapeHtml_(sz) + '</th>';
  }).join("");

  var kmpBaris = (a.komposisiKain || []).map(function(k){ return dbBarisKomposisiHtml_(k, sizes); }).join("");
  var aksBaris = (a.aksesoris || []).map(function(x){ return dbBarisAksesorisHtml_(x); }).join("");
  var scBaris = (a.sizeChart || []).map(function(x){ return dbBarisSizeChartHtml_(x, sizes); }).join("");

  return '<div class="of-form-section dbep-panel dbep-panel-artikel" data-item="' + n + '" ' +
      'data-idartikel="' + rjdEscapeHtml_(it.idArtikel || "") + '">' +
    '<h4>Berlaku untuk ARTIKEL &#183; semua order</h4>' +
    peringatan + belumTerdaftar +
    '<div class="of-komposisi-wrap">' +
      '<div class="of-komposisi-lbl">Komposisi Kain</div>' +
      '<div class="of-matrix-wrap"><table class="of-matrix of-kmp-tabel">' +
        '<thead><tr><th class="of-th-kmp-nama">Kain</th><th class="of-th-kmp-kons">Konsumsi/pcs</th>' +
          '<th class="of-th-kmp-satuan">Satuan</th>' + thSize + '<th></th></tr></thead>' +
        '<tbody class="dbep-kmp">' + kmpBaris + '</tbody>' +
      '</table></div>' +
      '<button class="of-jadwal-add" onclick="dbTambahKomposisi(this)" type="button">+ Tambah Kain</button>' +
      '<div class="of-komposisi-hint">Kolom per ukuran opsional &#8212; isi kalau konsumsi kainnya ' +
        'beda tiap size. Kalau kosong, angka Konsumsi/pcs yang dipakai. ' +
        'Nama kain di sini jadi kolom kode kain di tabel Warna setelah modal dibuka ulang.</div>' +
    '</div>' +
    '<div class="of-aks-wrap" style="margin-top:14px">' +
      '<div class="of-komposisi-lbl">Aksesoris</div>' +
      '<div class="of-matrix-wrap"><table class="of-matrix">' +
        '<thead><tr><th class="of-th-kmp-nama">Nama</th><th class="of-th-kmp-kons">Qty/pcs</th>' +
          '<th class="of-th-kmp-satuan">Satuan</th><th class="of-th-kmp-nama">Keterangan</th><th></th></tr></thead>' +
        '<tbody class="dbep-aks">' + aksBaris + '</tbody>' +
      '</table></div>' +
      '<button class="of-jadwal-add" onclick="dbTambahAksesoris(this)" type="button">+ Tambah Aksesoris</button>' +
    '</div>' +
    '<div class="of-komposisi-wrap" style="margin-top:14px">' +
      '<div class="of-komposisi-lbl">Size Chart</div>' +
      '<div class="of-matrix-wrap"><table class="of-matrix of-sc-tabel">' +
        '<thead><tr><th class="of-th-kmp-nama">Ukuran</th>' + thSize + '<th></th></tr></thead>' +
        '<tbody class="dbep-sc">' + scBaris + '</tbody>' +
      '</table></div>' +
      '<button class="of-jadwal-add" onclick="dbTambahSizeChart(this)" type="button">+ Tambah Ukuran</button>' +
      '<div class="of-komposisi-hint">Ukuran jadi standar artikel ini. Kalau order ini butuh ukuran ' +
        'berbeda dari standar, isi di bagian Khusus order ini.</div>' +
    '</div>' +
    '<label style="display:block;margin-top:14px">Catatan Produksi' +
      '<textarea class="rjd-autogrow dbep-catatan-produksi" rows="2" ' +
        'placeholder="instruksi yang SELALU berlaku &#8212; mis. jahitan rantai, kampuh 1cm">' +
        rjdEscapeHtml_(a.catatanProduksi || "") + '</textarea></label>' +
    '<div class="of-komposisi-hint">Uji cepat: kalau order ini diulang tahun depan, ' +
      'catatan ini masih berlaku? Kalau tidak &#8212; tulis di Catatan Item (panel atas).</div>' +
    '<div class="of-jadwal-wrap" style="margin-top:14px">' +
      '<div class="of-jadwal-lbl">Gambar Desain</div>' +
      (a.urlGambarDesain
        ? '<div class="dbep-desain-grid">' +
            (String(a.urlGambarDesain).split(";").map(function(u){
              u = u.trim();
              if(!u) return "";
              return dbThumbDesainHtml_(u);
            }).filter(function(x){ return x; }).join("")) +
          '</div>'
        : '<div class="of-komposisi-hint">Belum ada gambar desain.</div>') +
      '<input accept="image/*" class="dbep-desain-file" multiple="multiple" type="file" style="margin-top:8px"/>' +
      '<div class="of-komposisi-hint">Pilih gambar untuk DITAMBAHKAN. Gambar lama tidak terhapus. ' +
        'Maksimal 8MB per file.</div>' +
      '<label style="display:block;margin-top:10px">atau tempel tautan' +
        '<input class="dbep-url-desain" placeholder="https://..." type="text" value="' +
          rjdEscapeHtml_(a.urlGambarDesain || "") + '"/></label>' +
    '</div>' +
  '</div>';
}

/** Satuan jadi PILIHAN, bukan teks bebas -- "yds"/"yard"/"Yds" pernah masuk
 *  sebagai tiga satuan berbeda dan merusak penjumlahan kebutuhan kain begitu
 *  direkap lintas order. Daftar diambil dari form order supaya sama persis. */
const DBEP_SATUAN_KAIN = ["yds", "m", "kg", "roll", "pcs"];
const DBEP_SATUAN_AKS = ["pcs", "set", "m", "yds", "gr", "pack"];

function dbOpsiSatuan_(terpilih, daftar){
  return daftar.map(function(x){
    return '<option' + (String(terpilih || "").toLowerCase() === x ? ' selected="selected"' : '') +
      ' value="' + x + '">' + x + '</option>';
  }).join("");
}

/**
 * Thumbnail 1 gambar desain.
 *
 * Tautan Drive biasa (".../file/d/ID/view") TIDAK bisa dipakai langsung di
 * <img> -- yang keluar halaman HTML, bukan gambar. Perlu bentuk thumbnail:
 * https://drive.google.com/thumbnail?id=ID&sz=w400
 *
 * Kalau URL-nya bukan Drive (mis. tautan gambar biasa), dipakai apa adanya.
 * Kalau gambarnya gagal dimuat -- file dihapus, atau izin berubah jadi
 * terbatas -- onerror menggantinya dengan tautan teks, bukan ikon rusak.
 */
function dbThumbDesainHtml_(url){
  var idDrive = "";
  var m = String(url).match(/\/file\/d\/([^/]+)/) || String(url).match(/[?&]id=([^&]+)/);
  if(m) idDrive = m[1];
  var src = idDrive
    ? ("https://drive.google.com/thumbnail?id=" + encodeURIComponent(idDrive) + "&sz=w400")
    : url;
  return '<a class="dbep-thumb" href="' + rjdEscapeHtml_(url) + '" rel="noopener" target="_blank" ' +
      'title="Buka gambar di tab baru">' +
    '<img alt="desain" loading="lazy" onerror="dbThumbGagal_(this)" src="' + rjdEscapeHtml_(src) + '"/>' +
  '</a>';
}

/** Gambar tidak bisa dimuat -> ganti jadi tautan teks supaya tetap bisa dibuka. */
function dbThumbGagal_(img){
  var a = img.closest(".dbep-thumb");
  if(!a) return;
  a.classList.add("dbep-thumb-gagal");
  a.innerHTML = '<span>Gambar tidak bisa ditampilkan &#183; buka tautan</span>';
}

function dbBarisKomposisiHtml_(k, sizes){
  k = k || {};
  sizes = sizes || [];
  // Konsumsi PER SIZE: kain memang beda per size (XL jelas lebih boros dari S).
  // Kalau diisi, kebutuhan kain dihitung per size, bukan qty total x rata-rata.
  // Kolom "Konsumsi/pcs" tetap ada sebagai rata-rata untuk yang tidak merinci.
  const selPerSize = sizes.map(function(sz){
    const v = (k.perSize || {})[sz];
    return '<td class="of-td-kmp-sz"><input class="dbep-kmp-sz" data-size="' + rjdEscapeHtml_(sz) +
      '" min="0" placeholder="-" step="0.01" type="number" value="' + (v ? v : "") + '"/></td>';
  }).join("");

  return '<tr class="dbep-kmp-baris">' +
    '<td class="of-td-kmp-nama"><input class="dbep-kmp-nama" placeholder="mis. Brokat" type="text" value="' +
      rjdEscapeHtml_(k.nama || "") + '"/></td>' +
    '<td class="of-td-kmp-kons"><input class="dbep-kmp-kons" min="0" placeholder="0" step="0.01" type="number" value="' +
      (k.konsumsi ? k.konsumsi : "") + '"/></td>' +
    '<td class="of-td-kmp-satuan"><select class="dbep-kmp-satuan">' +
      dbOpsiSatuan_(k.satuan || "yds", DBEP_SATUAN_KAIN) + '</select></td>' +
    selPerSize +
    '<td class="of-td-aksi"><button class="of-warna-remove" onclick="dbHapusBarisPanel(this)" type="button">&#10005;</button></td>' +
  '</tr>';
}

/**
 * Baris Size Chart: nama ukuran x nilai per size.
 * Strukturnya {nama, perSize} -- sama dengan serialisasiSizeChart_ di backend.
 * Versi sebelumnya memakai textarea "M = LD 100" yang bentuknya TIDAK cocok
 * dengan struktur itu, jadi datanya tidak akan pernah terbaca kembali dengan
 * benar.
 */
function dbBarisSizeChartHtml_(sc, sizes){
  sc = sc || {};
  sizes = sizes || [];
  const sel = sizes.map(function(sz){
    const v = (sc.perSize || {})[sz];
    return '<td class="of-td-sc-nilai"><input class="dbep-sc-nilai" data-size="' + rjdEscapeHtml_(sz) +
      '" placeholder="-" type="text" value="' + rjdEscapeHtml_(v || "") + '"/></td>';
  }).join("");
  return '<tr class="dbep-sc-baris">' +
    '<td class="of-td-sc-nama"><input class="dbep-sc-nama" placeholder="nama ukuran (mis. Lingkar Dada)" type="text" value="' +
      rjdEscapeHtml_(sc.nama || "") + '"/></td>' +
    sel +
    '<td class="of-td-aksi"><button class="of-warna-remove" onclick="dbHapusBarisPanel(this)" type="button">&#10005;</button></td>' +
  '</tr>';
}

function dbBarisAksesorisHtml_(a){
  a = a || {};
  return '<tr class="dbep-aks-baris">' +
    '<td class="of-td-kmp-nama"><input class="dbep-aks-nama" placeholder="mis. Kancing" type="text" value="' +
      rjdEscapeHtml_(a.nama || "") + '"/></td>' +
    '<td class="of-td-kmp-kons"><input class="dbep-aks-qty" min="0" placeholder="0" step="0.01" type="number" value="' +
      (a.qtyPerPcs ? a.qtyPerPcs : "") + '"/></td>' +
    '<td class="of-td-kmp-satuan"><select class="dbep-aks-satuan">' +
      dbOpsiSatuan_(a.satuan || "pcs", DBEP_SATUAN_AKS) + '</select></td>' +
    '<td class="of-td-kmp-nama"><input class="dbep-aks-ket" placeholder="opsional" type="text" value="' +
      rjdEscapeHtml_(a.keterangan || "") + '"/></td>' +
    '<td class="of-td-aksi"><button class="of-warna-remove" onclick="dbHapusBarisPanel(this)" type="button">&#10005;</button></td>' +
  '</tr>';
}

/**
 * Centang ukuran diubah -> tambah/hapus kolom size di tabel Warna item ini.
 *
 * Kolom ditambah dengan qty KOSONG, bukan langsung diisi: menambah ukuran
 * berarti "ukuran ini ada di order", bukan "ukuran ini sudah dipesan sekian".
 * Admin yang mengisi angkanya.
 *
 * Melepas centang MENGHAPUS kolomnya dari tabel -- qty-nya otomatis terkirim 0,
 * dan backend memeriksa keterikatan sebelum benar-benar menghapusnya.
 */
function dbUbahSize(cb){
  const kartu = cb.closest(".of-item-card");
  if(!kartu) return;
  const size = cb.dataset.size;
  const tabel = kartu.querySelector(".of-matrix");
  if(!tabel) return;

  if(cb.checked){
    // Sisipkan kolom BARU tepat sebelum kolom Total, mengikuti urutan
    // DBEP_SIZE_TERSEDIA supaya S/M/L/XL tetap berurutan.
    const urut = window.DBEP_SIZE_TERSEDIA || [];
    const posBaru = urut.indexOf(size);
    const thAda = Array.prototype.slice.call(
      tabel.querySelectorAll("thead th.of-th-size:not(.dbep-th-total)"));
    let sesudah = null;
    for(let i = 0; i < thAda.length; i++){
      if(urut.indexOf(thAda[i].textContent.trim()) > posBaru){ sesudah = thAda[i]; break; }
    }
    const th = document.createElement("th");
    th.className = "of-th-size";
    th.textContent = size;
    if(sesudah) sesudah.parentNode.insertBefore(th, sesudah);
    else {
      const thTotal = tabel.querySelector("thead th.dbep-th-total");
      if(thTotal) thTotal.parentNode.insertBefore(th, thTotal);
      else tabel.querySelector("thead tr").appendChild(th);
    }
    const idxKolom = Array.prototype.slice.call(tabel.querySelectorAll("thead th")).indexOf(th);
    tabel.querySelectorAll("tbody tr.dbep-baris").forEach(function(tr){
      const td = document.createElement("td");
      td.className = "of-td-size";
      td.innerHTML = '<input class="dbep-qty" data-size="' + size +
        '" min="0" oninput="dbHitungTotalBarisPO(this)" placeholder="0" type="number"/>';
      const anak = tr.children;
      if(idxKolom < anak.length) tr.insertBefore(td, anak[idxKolom]);
      else tr.appendChild(td);
    });
  } else {
    const thAda = Array.prototype.slice.call(tabel.querySelectorAll("thead th"));
    let idxKolom = -1;
    thAda.forEach(function(th, i){
      if(th.classList.contains("of-th-size") && !th.classList.contains("dbep-th-total") &&
         th.textContent.trim() === size) idxKolom = i;
    });
    if(idxKolom === -1) return;
    thAda[idxKolom].remove();
    tabel.querySelectorAll("tbody tr.dbep-baris").forEach(function(tr){
      if(tr.children[idxKolom]) tr.children[idxKolom].remove();
      const sisa = tr.querySelector(".dbep-qty");
      if(sisa) dbHitungTotalBarisPO(sisa);
    });
  }
}

function dbTambahKomposisi(btn){
  var wrap = btn.closest(".of-komposisi-wrap");
  var tb = wrap.querySelector(".dbep-kmp");
  if(!tb) return;
  var sizes = Array.prototype.slice.call(wrap.querySelectorAll("thead th.of-th-size"))
    .map(function(th){ return th.textContent.trim(); });
  tb.insertAdjacentHTML("beforeend", dbBarisKomposisiHtml_({}, sizes));
}

function dbTambahAksesoris(btn){
  var tb = btn.closest(".of-aks-wrap").querySelector(".dbep-aks");
  if(tb) tb.insertAdjacentHTML("beforeend", dbBarisAksesorisHtml_({}));
}

function dbTambahSizeChart(btn){
  var wrap = btn.closest(".of-komposisi-wrap");
  var tb = wrap.querySelector(".dbep-sc");
  if(!tb) return;
  // Kolom size dibaca dari header tabel supaya baris baru sejajar dengan
  // baris yang sudah ada -- jumlah kolomnya harus sama persis.
  var sizes = Array.prototype.slice.call(wrap.querySelectorAll("thead th.of-th-size"))
    .map(function(th){ return th.textContent.trim(); });
  tb.insertAdjacentHTML("beforeend", dbBarisSizeChartHtml_({}, sizes));
}

function dbHapusBarisPanel(btn){
  var tr = btn.closest("tr");
  if(tr) tr.remove();
}

/**
 * Daftar ukuran yang boleh dipilih. Diambil dari backend (RINCIAN_SO_SIZE_KOLOM)
 * supaya persis sama dengan kolom yang benar-benar ada di SD Rincian Sales
 * Order -- mengarang daftar sendiri di frontend akan menghasilkan ukuran yang
 * tidak punya kolom untuk ditulis.
 */
function dbRenderEditPO(d){
  window.DBEP_SIZE_TERSEDIA = d.sizeTersedia || [];
  const itemHtml = (d.itemGroups || []).map(function(it, n){
    const slot = it.slotKain || [];
    const sizeCols = it.sizeColumns || [];
    const kepala = '<tr><th class="of-th-warna">Warna</th>' +
      slot.map(function(sz){ return '<th class="of-th-kain">' + rjdEscapeHtml_(sz) + '</th>'; }).join("") +
      sizeCols.map(function(sz){ return '<th class="of-th-size">' + rjdEscapeHtml_(sz) + '</th>'; }).join("") +
      // Kelas dbep-th-total dipakai dbUbahSize untuk MEMBEDAKAN kolom Total dari
      // kolom ukuran -- keduanya memakai of-th-size, dan tanpa penanda ini
      // kolom Total ikut terhitung sebagai ukuran lalu tersisipi/terhapus.
      '<th class="of-th-size dbep-th-total">Total</th>' +
      '<th class="of-th-kmp-kons">Harga/pcs</th><th></th></tr>';
    const badan = (it.warnaList || []).map(function(w){
      const kain = slot.map(function(namaSlot){
        const b = (w.bahan || []).filter(function(x){ return x.slot === namaSlot; })[0];
        return '<td class="of-td-kain"><input class="dbep-kain" data-slot="' + rjdEscapeHtml_(namaSlot) +
          '" placeholder="kode kain" type="text" value="' + rjdEscapeHtml_(b && b.kode ? b.kode : "") + '"/></td>';
      }).join("");
      // Qty per size KINI BISA DIEDIT. Perubahannya memicu regenerasi Detail PO
      // yang TERSCOPE ke PO ini saja -- lihat catatan di edit-po.gs.
      const selSize = sizeCols.map(function(sz){
        const v = (w.sizeQty || {})[sz] || "";
        return '<td class="of-td-size"><input class="dbep-qty" data-size="' + rjdEscapeHtml_(sz) +
          '" min="0" oninput="dbHitungTotalBarisPO(this)" type="number" value="' + v + '"/></td>';
      }).join("");
      // @P16-C OR-4: No SO + warna ikut di baris -- identitas yang diverifikasi server; nomor baris saja bisa BASI.
      return '<tr class="dbep-baris" data-baris="' + w.nomorBaris + '" data-noso="' + rjdEscapeHtml_(w.noSO || "") +
        '" data-warna="' + rjdEscapeHtml_(w.warna || "") + '">' +
        '<th class="of-th-warna" style="text-align:left;font-weight:600">' + rjdEscapeHtml_(w.warna) + '</th>' +
        kain + selSize +
        '<td class="of-td-total dbep-total">' + (w.qty || 0) + '</td>' +
        '<td class="of-td-kmp-kons"><input class="dbep-harga" min="0" type="number" value="' + (w.harga || "") + '"/></td>' +
        // Tombol hapus DIKUNCI kalau warna itu sudah punya catatan progres
        // produksi -- menghapusnya membuat laporan produksi menunjuk data yang
        // tidak ada lagi. Alasannya ditulis di tooltip, bukan cuma disembunyikan.
        // Tombol hapus DIKUNCI sampai progres produksi selesai dibaca (rute
        // terpisah). Terkunci adalah keadaan AWAL yang aman -- kalau progres
        // gagal dimuat, tombolnya TETAP terkunci, bukan terbuka.
        '<td class="of-td-aksi dbep-aksi" data-warna="' + rjdEscapeHtml_(w.warna) + '">' +
          '<span class="dbep-kunci" title="Menunggu data progres produksi...">&#8987;</span>' +
        '</td>' +
      '</tr>';
    }).join("");
    // ---- Kartu ITEM: struktur SAMA PERSIS dengan ofTambahItem ----
    // Kelas of-item-card / of-item-head / of-item-grid / of-warna-wrap /
    // of-add-warna-btn semuanya sudah ada di simpro-global.css, jadi tersedia
    // di halaman ini tanpa menambah CSS. (Cabang <b:if> Blogger terisolasi
    // penuh secara CSS -- meminjam kelas dari file CSS halaman lain berarti
    // meminjam sesuatu yang tidak ada di sini. simpro-global.css aman karena
    // dimuat di semua cabang.)
    //
    // Brand/Artikel/Style BISA DIEDIT (sejak v31).
    //
    // Dulu dikunci karena dikira mengubahnya memutus tautan ID Detail Order.
    // Ternyata tidak: ID Detail Order = No SO + "-" + Size (lihat
    // generateDetailPurchaseOrderDariRincian_) -- tidak mengandung brand,
    // artikel, maupun style sama sekali. Detail PO punya kolom Brand/Artikel/
    // Style tersendiri yang tinggal diperbarui di baris yang sama, dan invoice
    // maupun surat jalan tetap menemukan barisnya.
    //
    // Yang MASIH dikunci: daftar ukuran. Menghapus size berarti menyatakan
    // barang yang mungkin sudah dijahit, ditagih, atau dikirim itu tidak pernah
    // dipesan -- dan itu perlu pengaman berlapis yang belum ada.
    // Ukuran: yang SUDAH dipakai bisa dilepas centangnya (= qty jadi 0), dan
    // ukuran lain bisa ditambahkan. Penguncian per (warna, size) menyusul lewat
    // dbMuatProgresWarna_ -- sampai datanya tiba, semua centang DIKUNCI. Aman
    // sebagai keadaan awal: lebih baik menolak perubahan yang sah daripada
    // mengizinkan yang berbahaya.
    const sizeAktifHtml =
      '<div class="of-size-cek dbep-size-cek" data-item="' + n + '">' +
        (window.DBEP_SIZE_TERSEDIA || []).map(function(sz){
          const dipakai = sizeCols.indexOf(sz) !== -1;
          return '<label class="of-size-cek-item"><input class="dbep-size-cb" ' +
            'data-size="' + rjdEscapeHtml_(sz) + '"' + (dipakai ? ' checked="checked"' : '') +
            ' disabled="disabled" onchange="dbUbahSize(this)" type="checkbox"/><span>' +
            rjdEscapeHtml_(sz) + '</span></label>';
        }).join("") +
      '</div>';

    return '<div class="of-item-card" style="margin-top:14px">' +
      '<div class="of-item-head"><b>ITEM #' + (n + 1) + '</b></div>' +
      '<div class="of-item-grid dbep-identitas" data-item="' + n + '" ' +
          'data-brand-awal="' + rjdEscapeHtml_(it.brand || "") + '" ' +
          'data-artikel-awal="' + rjdEscapeHtml_(it.artikel || "") + '" ' +
          'data-style-awal="' + rjdEscapeHtml_(it.style || "") + '">' +
        '<label>Brand<input class="dbep-brand" type="text" value="' + rjdEscapeHtml_(it.brand || "") + '"/></label>' +
        '<label>Artikel<input class="dbep-artikel" type="text" value="' + rjdEscapeHtml_(it.artikel || "") + '"/></label>' +
        '<label>Style<input class="dbep-style" type="text" value="' + rjdEscapeHtml_(it.style || "") + '"/></label>' +
      '</div>' +
      '<div class="of-komposisi-hint">Mengubah Brand/Artikel/Style memperbarui semua baris item ini, ' +
        'termasuk Detail PO. Nomor tagihan &amp; surat jalan tidak terpengaruh.</div>' +
      '<label style="display:block;font-size:12.5px;font-weight:600;color:var(--ink-soft);margin:14px 0 6px">Ukuran</label>' +
      sizeAktifHtml +
      '<div class="of-komposisi-hint dbep-size-hint">Memeriksa keterikatan ukuran...</div>' +
      '<div class="of-aks-wrap of-warna-wrap">' +
        '<div class="of-warna-lbl-baris">' +
          '<div class="of-komposisi-lbl">Warna &amp; Jumlah Order</div>' +
        '</div>' +
        '<div class="of-matrix-wrap"><table class="of-matrix"><thead>' + kepala + '</thead><tbody>' + badan + '</tbody></table></div>' +
        '<button class="of-add-warna-btn" onclick="dbTambahWarnaPO(this, ' + n + ')" type="button">+ Tambah Warna</button>' +
      '</div>' +
      (slot.length ? '' : '<div class="of-komposisi-hint">Artikel ini belum punya komposisi kain di Master Artikel, jadi kolom kode kain tidak muncul.</div>') +
      dbPanelOrderHtml_(it, n) +
      dbPanelArtikelHtml_(it, n) +
    '</div>';
  }).join("");

  // Saran nama kain untuk baris "Kain Dari Klien", diambil dari komposisi kain
  // semua item di order ini. Tanpa ini, nama kain diketik ulang dari nol di dua
  // tempat -- dan rekap kain membandingkan "Chantily" dengan "Chantilly"
  // sebagai dua kain berbeda.
  if (typeof ofSetSaranKain_ === "function") {
    const saran = [];
    (d.itemGroups || []).forEach(function (it) {
      ((it.artikelData || {}).komposisiKain || []).forEach(function (k) {
        if (k.nama && saran.indexOf(k.nama) === -1) saran.push(k.nama);
      });
    });
    ofSetSaranKain_(saran);
  }

  // Saran WARNA diambil dari warna yang benar-benar dipesan di order ini --
  // bukan daftar warna umum. Warna di luar itu tetap boleh diketik: klien
  // kadang mengirim kain contoh atau kain cadangan yang warnanya berbeda.
  if (typeof ofSetSaranWarna_ === "function") {
    const warna = [];
    (d.itemGroups || []).forEach(function (it) {
      (it.warnaList || []).forEach(function (w) {
        if (w.warna && warna.indexOf(w.warna) === -1) warna.push(w.warna);
      });
    });
    ofSetSaranWarna_(warna);
  }

  // URUTAN DISAMAKAN dengan modal Edit Order Request & Proofing: ITEM dulu,
  // Detail Pengiriman di bawahnya. Sebelumnya terbalik -- dan itu satu-satunya
  // form di sistem yang urutannya berbeda, jadi orang yang terbiasa dengan Form
  // Order harus menyesuaikan diri tiap kali membuka modal ini.
  //
  // Label & teks bantuan juga disamakan kata per kata ("Jadwal Kirim Bertahap
  // (opsional -- ...)", "Kain Dari Klien (opsional -- ...)") supaya tidak
  // terbaca sebagai form yang berbeda.
  document.getElementById("db-editpo-body").innerHTML =
    dbStatusPOHtml_(d) +   // v426 (butuh gs >= @459): bilah Status PO -- kosong untuk gs lama
    dbJasaPOHtml_(d) +   // 15 Des 2026 (butuh gs >= @517): Jenis Order & Lingkup Jasa -- kosong untuk gs lama
    itemHtml +
    dbSetPOHtml_(d) +   // v420 (butuh gs >= @448): panel Set -- kosong untuk gs lama
    '<div class="of-form-section" style="margin-top:4px">' +
      '<h4>Detail Pengiriman</h4>' +
      '<label style="display:block">Target Tanggal Kirim' +
        '<input id="db-editpo-deadline" type="date" value="' + rjdEscapeHtml_(d.deadlineIso || "") + '"/></label>' +
      '<div class="of-jadwal-wrap">' +
        '<div class="of-jadwal-lbl">Jadwal Kirim Bertahap (opsional -- isi kalau pengiriman dipecah)</div>' +
        '<div class="of-jadwal" id="db-editpo-jadwal"></div>' +
        '<button class="of-jadwal-add" onclick="ofTambahBarisJadwal_(\'db-editpo-jadwal\')" type="button">+ Tambah Tahap</button>' +
      '</div>' +
      '<div class="of-jadwal-wrap">' +
        // "ESTIMASI", bukan "dijanjikan": di tahap order angkanya memang belum
        // pasti -- order biasanya dibuat sebelum kainnya datang. "Dijanjikan"
        // terdengar seperti komitmen yang bisa ditagih, padahal yang dicatat
        // di sini cuma perkiraan.
        //
        // Angka yang SEBENARNYA diterima dicatat terpisah sebagai roll kain
        // di tab Gelaran, saat kainnya benar-benar sampai.
        '<div class="of-jadwal-lbl">Estimasi Kain Dari Klien ' +
          '(opsional &#8212; perkiraan kain yang akan dikirim klien)</div>' +
        '<div id="db-editpo-kaink"></div>' +
        '<button class="of-jadwal-add" onclick="ofTambahBarisKainKlien_(\'db-editpo-kaink\')" type="button">+ Tambah Kain</button>' +
      '</div>' +
      '<label style="display:block;margin-top:14px">Catatan Tambahan' +
        '<textarea class="rjd-autogrow" id="db-editpo-catatan" rows="2" ' +
          'placeholder="hal yang bukan soal jahit &#8212; mis. kirim ke gudang cabang">' +
          rjdEscapeHtml_(d.catatanKlien || "") + '</textarea></label>' +
      '<div class="of-komposisi-hint">Berlaku untuk seluruh order ini, lintas item.</div>' +
    '</div>' +
    '<p style="font-size:11.5px;color:var(--ink-soft);margin-top:14px">' +
      // v536: kalimat "Daftar ukuran belum bisa diubah dari sini" dibuang: sudah tidak benar sejak ukuran bisa dicentang.
      'Mengubah qty otomatis memperbarui Detail PO untuk order ini saja -- order lain tidak tersentuh.' +
    '</p>' +

    // ---- TAMBAH ITEM (v134) -- UI untuk backend tambahItemPO_ yang sudah ----
    // ---- ada (lahir dari kasus realokasi Pashmina Oval). Item baru = -------
    // ---- baris Rincian SO baru lewat jalur kelahiran resmi. ----------------
    '<div class="of-item-card" style="margin-top:18px;border-style:dashed">' +
      '<div class="of-item-head"><b>+ TAMBAH ITEM BARU</b></div>' +
      '<div class="of-komposisi-hint">Untuk item yang belum ada di order ini (mis. realokasi panel jadi style lain). ' +
        'Sepakati HARGA dengan klien dulu &#8212; item lahir langsung ikut proforma.</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-top:10px">' +
        '<label>Brand<input id="db-ti-brand" type="text"/></label>' +
        '<label>Artikel *<input id="db-ti-artikel" type="text"/></label>' +
        '<label>Style<input id="db-ti-style" type="text"/></label>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px">' +
        '<label>Warna *<input id="db-ti-warna" type="text"/></label>' +
        '<label>Harga/pcs<input id="db-ti-harga" inputmode="numeric" type="text"/></label>' +
      '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px" id="db-ti-size">' +
        (window.DBEP_SIZE_TERSEDIA || []).map(function(sz){
          return '<label style="display:flex;flex-direction:column;align-items:center;font-size:12px">' +
            rjdEscapeHtml_(sz) +
            '<input data-size="' + rjdEscapeHtml_(sz) + '" inputmode="numeric" ' +
              'style="width:56px;text-align:center" type="text"/></label>';
        }).join("") +
      '</div>' +
      '<label style="display:block;margin-top:8px">Catatan item' +
        '<input id="db-ti-catatan" placeholder="mis. realokasi 6 panel dari POB-01" type="text"/></label>' +
      '<div style="margin-top:10px">' +
        '<button class="rjd-btn" id="db-ti-btn" onclick="dbTambahItemPO_()" type="button">Tambah Item</button>' +
        '<span id="db-ti-status" style="margin-left:10px;font-size:12.5px;color:var(--ink-soft)"></span>' +
      '</div>' +
    '</div>';

  ofRenderJadwalKirim_("db-editpo-jadwal", d.jadwalKirim);
  ofRenderKainKlien_("db-editpo-kaink", d.kainDariKlien);
  dbMuatProgresWarna_(d.idPurchaseOrder);
  if(typeof rjdBindAutoGrowAll === "function") rjdBindAutoGrowAll(document.getElementById("db-editpo-body"));
  dbepSusun_(d);   // v536: menata yang sudah digambar jadi tab bagian; lihat blok SUSUNAN FORM EDIT ORDER
}

/**
 * Muat progres produksi per warna, lalu buka kunci tombol hapus untuk warna
 * yang BELUM dikerjakan.
 *
 * Dipisah dari pemuatan form karena Archive_DailyReport besar (~150.000 baris)
 * -- menunggunya membuat seluruh form menggantung, padahal sebagian besar
 * suntingan (harga, deadline, kode kain) tidak membutuhkan data ini.
 */
function dbMuatProgresWarna_(idPO){
  const kunciSemua = function(pesan){
    document.querySelectorAll(".dbep-aksi").forEach(function(td){
      td.innerHTML = '<span class="dbep-kunci" title="' + pesan + '">&#128274;</span>';
    });
  };
  fetch(rjdEditPOCfg_().apiUrl, {
    method: "POST",
    body: JSON.stringify({ idToken: rjdEditPOCfg_().idToken(), action: "getProgresWarnaPO", idPurchaseOrder: idPO })
  })
  .then(function(r){ return r.json(); })
  .then(function(d){
    if(!d || !d.success){
      kunciSemua("Progres produksi tidak bisa dipastikan, jadi warna tidak boleh dihapus.");
      dbProgresGagalHint_();   // v134
      return;
    }
    const progres = d.progres || {};
    const ikat = d.keterikatanSize || {};
    const rapikan = function(x){ return String(x || "").trim().toLowerCase().replace(/\s+/g, " "); };

    // ---- Buka kunci centang ukuran, per (warna, size) ----
    // Sebuah ukuran boleh dilepas hanya kalau TIDAK ADA satu warna pun yang
    // sudah terikat pada ukuran itu. Cukup satu warna terikat, ukurannya
    // dikunci -- melepasnya akan menghapus baris Detail PO untuk warna itu juga.
    if (ikat.__gagalBaca) {
      document.querySelectorAll(".dbep-size-hint").forEach(function(el){
        el.textContent = "Keterikatan ukuran tidak bisa dipastikan, jadi ukuran dikunci.";
      });
    } else {
      document.querySelectorAll(".dbep-size-cek").forEach(function(grup){
        const kartu = grup.closest(".of-item-card");
        const warnaItem = kartu
          ? Array.prototype.slice.call(kartu.querySelectorAll(".dbep-aksi"))
              .map(function(td){ return rapikan(td.dataset.warna || ""); })
              .filter(function(x){ return x; })
          : [];
        grup.querySelectorAll(".dbep-size-cb").forEach(function(cb){
          const sz = rapikan(cb.dataset.size);
          const alasan = [];
          warnaItem.forEach(function(w){
            const r = ikat[w + "|" + sz];
            if (r && r.terkunci) alasan.push(w + ": " + r.alasan);
          });
          if (cb.checked && alasan.length) {
            // Tetap disabled, tapi diberi tahu KENAPA -- "tidak bisa diklik"
            // tanpa alasan adalah cara tercepat membuat orang menduga sistemnya
            // rusak lalu mencari jalan pintas di spreadsheet.
            cb.title = "Tidak bisa dilepas: " + alasan.join("; ");
            cb.closest(".of-size-cek-item").classList.add("dbep-size-terkunci");
          } else {
            cb.disabled = false;
          }
        });
        const hint = kartu ? kartu.querySelector(".dbep-size-hint") : null;
        if (hint) {
          hint.textContent = "Ketuk untuk menambah ukuran, ketuk lagi untuk menghapusnya. " +
            "Ukuran yang sudah diproduksi, ditagih, atau dikirim tidak bisa dilepas.";
        }
      });
    }
    document.querySelectorAll(".dbep-aksi").forEach(function(td){
      if(td.dataset.warna === undefined) return; // baris baru -> lewati
      const p = progres[rapikan(td.dataset.warna)] || 0;
      td.innerHTML = (p > 0)
        ? '<span class="dbep-kunci" title="Tidak bisa dihapus: ' + p + ' pcs sudah dikerjakan produksi.">&#128274;</span>'
        : '<button class="of-warna-remove" onclick="dbHapusBarisPO(this)" title="Hapus warna ini" type="button">&#10005;</button>';
    });
  })
  .catch(function(){
    kunciSemua("Gagal memuat progres produksi -- warna tidak boleh dihapus.");
    dbProgresGagalHint_();   // v134: hint keterikatan jangan membeku
  });
}

function dbProgresGagalHint_(){
  document.querySelectorAll(".dbep-size-hint").forEach(function(el){
    el.textContent = "Keterikatan ukuran tidak bisa dimuat -- ukuran dikunci. " +
      "Suntingan lain (qty, harga, kain, catatan) tetap bisa disimpan.";
  });
}

/**
 * Tandai baris warna untuk DIHAPUS. Barisnya tidak langsung dibuang dari DOM
 * supaya keputusan ini bisa dibatalkan sebelum Simpan -- penghapusan data
 * produksi sebaiknya tidak terasa seperti klik biasa.
 */
function dbHapusBarisPO(btn){
  const tr = btn.closest(".dbep-baris");
  if(!tr) return;
  if(tr.dataset.baru === "1"){ tr.remove(); return; } // baris baru: buang saja
  const dihapus = tr.classList.toggle("dbep-dihapus");
  btn.innerHTML = dihapus ? "&#8634;" : "&#10005;";
  btn.title = dihapus ? "Batalkan penghapusan" : "Hapus warna ini";
  tr.querySelectorAll("input").forEach(function(i){ i.disabled = dihapus; });
}

/**
 * TAMBAH ITEM BARU ke PO berjalan (v134) -- memanggil rute catatTambahItemPO
 * (backend tambahItemPO_: No SO lanjutan, ID Artikel kunci tetap, tolak
 * item kembar). Sukses -> modal dimuat ulang supaya item baru langsung
 * kelihatan dan bisa diedit seperti item lain.
 */
function dbTambahItemPO_(){
  const v = function(id){ return (document.getElementById(id).value || "").trim(); };
  const btn = document.getElementById("db-ti-btn");
  const st = document.getElementById("db-ti-status");
  const artikel = v("db-ti-artikel"), warna = v("db-ti-warna");
  if(!artikel && !v("db-ti-style")){ st.textContent = "Artikel/Style wajib diisi."; return; }
  if(!warna){ st.textContent = "Warna wajib diisi."; return; }
  const sizeQty = {};
  let total = 0;
  document.querySelectorAll("#db-ti-size input").forEach(function(inp){
    const n = Number(inp.value) || 0;
    if(n > 0){ sizeQty[inp.dataset.size] = n; total += n; }
  });
  if(!total){ st.textContent = "Isi qty minimal satu ukuran."; return; }
  btn.disabled = true; st.textContent = "Menambahkan...";
  fetch(rjdEditPOCfg_().apiUrl, {
    method: "POST",
    body: JSON.stringify({
      idToken: rjdEditPOCfg_().idToken(), action: "catatTambahItemPO",
      idPurchaseOrder: window.OL_EDITPO_ID,
      brand: v("db-ti-brand"), artikel: artikel, style: v("db-ti-style"),
      harga: Number(v("db-ti-harga").replace(/[^0-9]/g, "")) || "",
      catatanItem: v("db-ti-catatan"),
      daftarWarna: [{ warna: warna, sizeQty: sizeQty }]
    })
  })
  .then(function(r){ return r.json(); })
  .then(function(d){
    btn.disabled = false;
    if(d && d.success){
      st.textContent = "Item ditambahkan.";
      rjdEditPOSesudahSimpan_();
      dbBukaEditPO(window.OL_EDITPO_ID);   // muat ulang: item baru langsung tampil
    } else {
      st.textContent = (d && d.error) || "Gagal menambah item.";
    }
  })
  .catch(function(){ btn.disabled = false; st.textContent = "Gagal menghubungi server."; });
}

/** Tambah baris warna BARU ke sebuah ITEM. */
function dbTambahWarnaPO(btn, idxItem){
  const wrap = btn.closest(".of-aks-wrap");
  const tbody = wrap.querySelector("tbody");
  const it = (window.OL_EDITPO_DATA.itemGroups || [])[idxItem];
  if(!it || !tbody) return;
  // Baris contoh dipakai backend untuk menyalin identitas ITEM (No SO, Brand,
  // Artikel, Style, ID Artikel) -- supaya warna baru masuk ke item yang SAMA,
  // bukan bikin item baru gara-gara beda satu huruf.
  const contoh = (it.warnaList && it.warnaList[0]) ? it.warnaList[0].nomorBaris : 0;
  const contohId = (it.warnaList && it.warnaList[0]) ? it.warnaList[0] : {};   // @P16-C OR-4: identitas baris contoh
  if(!contoh){ alert("Tidak bisa menambah warna: item ini belum punya baris acuan."); return; }

  const slot = it.slotKain || [];
  const sizeCols = it.sizeColumns || [];
  const tr = document.createElement("tr");
  tr.className = "dbep-baris dbep-baru";
  tr.dataset.baru = "1";
  tr.dataset.contoh = contoh;
  if(contohId.noSO){ tr.dataset.contohNoso = contohId.noSO; tr.dataset.contohWarna = contohId.warna || ""; }
  tr.innerHTML =
    '<th class="of-th-warna" style="text-align:left"><input class="dbep-warna" placeholder="nama warna" type="text"/></th>' +
    slot.map(function(nm){
      return '<td class="of-td-kain"><input class="dbep-kain" data-slot="' + rjdEscapeHtml_(nm) + '" placeholder="kode kain" type="text"/></td>';
    }).join("") +
    sizeCols.map(function(sz){
      return '<td class="of-td-size"><input class="dbep-qty" data-size="' + rjdEscapeHtml_(sz) + '" min="0" oninput="dbHitungTotalBarisPO(this)" type="number"/></td>';
    }).join("") +
    '<td class="of-td-total dbep-total">0</td>' +
    '<td class="of-td-kmp-kons"><input class="dbep-harga" min="0" type="number"/></td>' +
    '<td class="of-td-aksi"><button class="of-warna-remove" onclick="dbHapusBarisPO(this)" title="Batal" type="button">&#10005;</button></td>';
  tbody.appendChild(tr);
}

/** Total qty 1 baris warna di form edit PO. */
function dbHitungTotalBarisPO(inp){
  const tr = inp.closest(".dbep-baris");
  if(!tr) return;
  let t = 0;
  tr.querySelectorAll(".dbep-qty").forEach(function(x){ t += Number(x.value) || 0; });
  const sel = tr.querySelector(".dbep-total");
  if(sel) sel.textContent = t;
}

/**
 * 20 Nov 2026 (butuh gs >= @473; Femri, MNVDL 54): kabar data ARTIKEL dari jawaban simpanEditPO_. Label "Artikel / Style"
 * dari server -- dipakai sebagai TEKS (textContent & alert), tidak pernah innerHTML.
 *   artikelDisalin     nama item diganti, data artikel (kain, aksesoris, size chart) ikut ke nama baru
 *   artikelDidaftarkan artikel yang belum terdaftar didaftarkan dari isian panel
 *   artikelDilewati    isian panel TIDAK tersimpan (beserta sebab)            -> awas
 *   artikelTanpaMaster nama diganti, tapi tidak ada data artikel di nama lama -> awas (cutting tanpa kain)
 * gs lama tidak mengirim medannya: teks "" dan awas "", jadi status & jeda tutup identik dengan sebelumnya.
 */
function dbEditPOCatatanArtikel_(d){
  const daftar = function(x){
    return Array.isArray(x) ? x.map(function(v){ return String(v === null || v === undefined ? "" : v).trim(); }).filter(function(v){ return v; }) : [];
  };
  const disalin = daftar(d && d.artikelDisalin), didaftarkan = daftar(d && d.artikelDidaftarkan);
  const dilewati = daftar(d && d.artikelDilewati), tanpa = daftar(d && d.artikelTanpaMaster);
  let teks = "";
  if (disalin.length) teks += " Data artikel (kain, aksesoris, size chart) ikut ke nama baru: " + disalin.join(", ") + ".";
  if (didaftarkan.length) teks += " Artikel didaftarkan ke Master Artikel: " + didaftarkan.join(", ") + ".";
  const awas = [];
  if (dilewati.length) awas.push("Data artikel TIDAK tersimpan:\n- " + dilewati.join("\n- "));
  if (tanpa.length) awas.push("Item berikut belum punya data artikel (komposisi kain), jadi kainnya belum muncul di halaman cutting:\n- " +
    tanpa.join("\n- ") + "\nBuka Edit PO lagi dan isi Komposisi Kain di panel 'Berlaku untuk ARTIKEL'.");
  if (awas.length) teks += " PERHATIAN: ada data artikel yang belum tersimpan.";
  return { teks: teks, awas: awas.join("\n\n") };
}

async function dbSimpanEditPO(){
  const btn = document.getElementById("db-editpo-simpan");
  const statusEl = document.getElementById("db-editpo-status");

  // Tombol BARU dinonaktifkan setelah semua validasi lewat. Sebelumnya
  // dinonaktifkan di baris pertama -- setiap validasi yang `return` (artikel
  // kosong, konfirmasi dibatalkan) meninggalkan tombol terkunci selamanya, dan
  // satu-satunya jalan keluar adalah menutup modal lalu kehilangan semua isian.
  const kunciTombol = function () {
    btn.disabled = true;
    statusEl.textContent = "Menyimpan...";
  };
  const lepasTombol = function () {
    btn.disabled = false;
    statusEl.textContent = "";
  };

  // v420: tombol ini TIDAK menyimpan set. Editor set yang terbuka dengan isian belum disimpan -> berhenti di sini, bukan menutup
  // modal sesudah simpan lalu membuang ketikan nama set diam-diam.
  if (dbSetPOBelumDisimpan_()) {
    statusEl.textContent = "Isian Set belum disimpan: tekan Simpan set (atau Batal) di panel Set dulu -- tombol ini tidak menyimpan set.";
    return;
  }

  const bacaSize = function(tr){
    // SEMUA ukuran yang tersedia dikirim, bukan cuma kolom yang tampil.
    // Ukuran yang centangnya dilepas dikirim EKSPLISIT sebagai 0 supaya
    // maksudnya jelas: "ukuran ini dihapus", bukan "ukuran ini kebetulan tidak
    // terbaca". Kalau hanya kolom yang tampil yang dikirim, satu bug render
    // saja sudah cukup untuk menghapus ukuran tanpa ada yang menyadari.
    const o = {};
    (window.DBEP_SIZE_TERSEDIA || []).forEach(function(sz){ o[sz] = 0; });
    tr.querySelectorAll(".dbep-qty").forEach(function(inp){
      o[inp.dataset.size] = Number(inp.value) || 0;
    });
    return o;
  };
  const bacaKain = function(tr){
    return Array.prototype.slice.call(tr.querySelectorAll(".dbep-kain"))
      .map(function(inp){ return { slot: inp.dataset.slot || "", kode: (inp.value || "").trim() }; })
      .filter(function(b){ return b.slot && b.kode; });
  };

  // ---- Data panel per ITEM ----
  // Catatan Item & Size Chart diisi sekali per item, lalu ditempelkan ke SEMUA
  // baris warna item itu -- di sheet rumahnya memang per baris, tapi di
  // lapangan isinya milik style, bukan milik warna.
  const panelOrder = {};
  document.querySelectorAll(".dbep-panel-order").forEach(function(p){
    panelOrder[p.dataset.item] = {
      catatanItem: (p.querySelector(".dbep-catatan-item") || {}).value || "",
      sizeChart: dbBacaSizeChart_(p, ".dbep-sc-order")
    };
  });

  // ---- Identitas item (Brand/Artikel/Style) ----
  // Hanya dikirim kalau BERUBAH. Kalau semua item dikirim apa adanya, backend
  // akan menulis ulang ratusan sel dengan nilai yang sama persis -- lambat, dan
  // membuat "Diedit Oleh" tercatat padahal tidak ada yang berubah.
  const identitas = [];
  document.querySelectorAll(".dbep-identitas").forEach(function(g){
    const brand = (g.querySelector(".dbep-brand").value || "").trim();
    const artikel = (g.querySelector(".dbep-artikel").value || "").trim();
    const style = (g.querySelector(".dbep-style").value || "").trim();
    if(brand === (g.dataset.brandAwal || "") &&
       artikel === (g.dataset.artikelAwal || "") &&
       style === (g.dataset.styleAwal || "")) return;
    identitas.push({
      item: g.dataset.item,
      brandLama: g.dataset.brandAwal || "", artikelLama: g.dataset.artikelAwal || "",
      styleLama: g.dataset.styleAwal || "",
      brand: brand, artikel: artikel, style: style
    });
  });

  // Artikel kosong = baris kehilangan identitasnya. Ditolak di sini supaya
  // isian yang sudah diketik tidak hilang gara-gara ditolak server.
  for (let i = 0; i < identitas.length; i++) {
    if (!identitas[i].artikel) {
      alert("Artikel tidak boleh kosong.");
      return;
    }
  }

  // Konfirmasi HARUS di sini, sesudah `identitas` dibangun.
  // Versi sebelumnya menaruhnya di baris pertama fungsi -- padahal `const
  // identitas` baru dideklarasikan puluhan baris di bawah. `const` tidak
  // ter-hoist, jadi setiap kali tombol Simpan ditekan yang terjadi adalah
  // ReferenceError sebelum satu baris pun sempat jalan: tombolnya seolah tidak
  // berfungsi, tanpa pesan apa pun.
  if (identitas.length) {
    const rincian = identitas.map(function(x){
      return "  " + (x.artikelLama || "-") + " / " + (x.styleLama || "-") +
        "\n  menjadi: " + x.artikel + " / " + (x.style || "-");
    }).join("\n\n");
    if (!confirm("Identitas item akan diubah:\n\n" + rincian +
        "\n\nSemua baris item ini ikut berubah, termasuk Detail PO. Lanjutkan?")) {
      return;
    }
  }

  // v409 (butuh gs >= @436): izin pesanan di bawah terkirim/tertagih -- alasan diperiksa SEBELUM tombol dikunci.
  const izinBawah = document.getElementById("db-editpo-izin-cek");
  const alasanBawah = ((document.getElementById("db-editpo-izin-alasan") || {}).value || "").trim();
  if(izinBawah && izinBawah.checked && alasanBawah.length < 5){
    statusEl.textContent = "Isi alasan (minimal 5 huruf) untuk menurunkan pesanan di bawah yang sudah dikirim/ditagih.";
    return;
  }

  kunciTombol();

  // ---- Data ARTIKEL (lintas order) ----
  // Hanya dikirim untuk artikel yang SUDAH terdaftar di Master Artikel.
  // Backend memperlakukan field yang tidak dikirim sebagai "jangan disentuh".
  const artikel = [];
  document.querySelectorAll(".dbep-panel-artikel").forEach(function(p){
    const idArtikel = p.dataset.idartikel || "";
    if(!idArtikel) return;
    artikel.push({
      idArtikel: idArtikel,
      komposisiKain: Array.prototype.slice.call(p.querySelectorAll(".dbep-kmp-baris"))
        .map(function(tr){
          return {
            nama: (tr.querySelector(".dbep-kmp-nama").value || "").trim(),
            konsumsi: Number(tr.querySelector(".dbep-kmp-kons").value) || 0,
            satuan: (tr.querySelector(".dbep-kmp-satuan").value || "yds").trim(),
            perSize: (function(){
              const o = {};
              tr.querySelectorAll(".dbep-kmp-sz").forEach(function(inp){
                const v = Number(inp.value);
                if(v > 0) o[inp.dataset.size] = v;
              });
              return o;
            })()
          };
        })
        .filter(function(k){ return k.nama; }),
      sizeChart: dbBacaSizeChart_(p, ".dbep-sc"),
      aksesoris: Array.prototype.slice.call(p.querySelectorAll(".dbep-aks-baris"))
        .map(function(tr){
          return {
            nama: (tr.querySelector(".dbep-aks-nama").value || "").trim(),
            qtyPerPcs: Number(tr.querySelector(".dbep-aks-qty").value) || 0,
            satuan: (tr.querySelector(".dbep-aks-satuan").value || "pcs").trim(),
            keterangan: (tr.querySelector(".dbep-aks-ket").value || "").trim()
          };
        })
        .filter(function(a){ return a.nama; }),
      catatanProduksi: (p.querySelector(".dbep-catatan-produksi") || {}).value || "",
      urlGambarDesain: (p.querySelector(".dbep-url-desain") || {}).value || "",
      // Diisi setelah upload -- lihat blok di bawah.
      fileDesainBaru: []
    });
  });

  // ---- Upload gambar desain ----
  // Dibaca jadi base64 di browser lalu dikirim bersama payload, memakai jalur
  // yang SAMA dengan Form Order (ofBacaBanyakFileSebagaiBase64_ ->
  // simpanBanyakFileKeDrive_). Tidak membangun jalur upload baru: satu jalur
  // yang sudah terbukti lebih baik daripada dua yang mirip.
  //
  // Gagal baca file TIDAK boleh membatalkan penyimpanan -- data teks jauh
  // lebih penting daripada lampiran. Dilaporkan, lalu lanjut.
  try {
    const panelArtikel = Array.prototype.slice.call(document.querySelectorAll(".dbep-panel-artikel"));
    for (let i = 0; i < panelArtikel.length; i++) {
      const inp = panelArtikel[i].querySelector(".dbep-desain-file");
      if (!inp || !inp.files || !inp.files.length) continue;
      const idArtikel = panelArtikel[i].dataset.idartikel || "";
      const target = artikel.filter(function(a){ return a.idArtikel === idArtikel; })[0];
      if (!target) continue;
      target.fileDesainBaru = await ofBacaBanyakFileSebagaiBase64_(inp.files);
    }
  } catch (errUp) {
    alert("Gambar gagal dibaca: " + (errUp.message || errUp) + "\n\nData teks tetap akan disimpan.");
  }

  const semua = Array.prototype.slice.call(document.querySelectorAll(".dbep-baris"));
  // Baris yang DITANDAI hapus tidak ikut dikirim sebagai perubahan biasa --
  // kalau ikut, backend akan menulis nilainya dulu lalu menghapus barisnya.
  const baris = semua
    .filter(function(tr){ return tr.dataset.baru !== "1" && !tr.classList.contains("dbep-dihapus"); })
    .map(function(tr){
      // Panel item dicari dari kartu ITEM tempat baris ini berada.
      const kartu = tr.closest(".of-item-card");
      const pan = kartu ? panelOrder[(kartu.querySelector(".dbep-panel-order") || {}).dataset ?
        kartu.querySelector(".dbep-panel-order").dataset.item : ""] : null;
      // Identitas ditempelkan ke tiap baris warna item ini -- di sheet,
      // Brand/Artikel/Style memang tersimpan per baris.
      const gid = kartu ? (kartu.querySelector(".dbep-identitas") || {}).dataset : null;
      const idn = gid ? identitas.filter(function(x){ return x.item === gid.item; })[0] : null;
      return {
        nomorBaris: Number(tr.dataset.baris) || 0,
        // @P16-C OR-4: identitas (undefined kalau data form lama tanpa noSO -> server memakai nomor apa adanya)
        noSO: tr.dataset.noso ? tr.dataset.noso : undefined,
        warna: tr.dataset.noso ? tr.dataset.warna : undefined,
        brand: idn ? idn.brand : undefined,
        artikel: idn ? idn.artikel : undefined,
        style: idn ? idn.style : undefined,
        harga: Number(tr.querySelector(".dbep-harga").value) || 0,
        sizeQty: bacaSize(tr),
        bahan: bacaKain(tr),
        catatanItem: pan ? pan.catatanItem : undefined,
        sizeChart: pan ? pan.sizeChart : undefined
      };
    });
  const hapusBaris = semua
    .filter(function(tr){ return tr.classList.contains("dbep-dihapus") && tr.dataset.baru !== "1"; })
    // @P16-C OR-4: kirim identitas -- warna yang sudah terhapus (kirim ulang) DILEWATI server, bukan tetangganya.
    .map(function(tr){
      const n = Number(tr.dataset.baris) || 0;
      return tr.dataset.noso ? { nomorBaris: n, noSO: tr.dataset.noso, warna: tr.dataset.warna } : n;
    });
  const warnaBaru = semua
    .filter(function(tr){ return tr.dataset.baru === "1"; })
    .map(function(tr){
      return {
        warna: (tr.querySelector(".dbep-warna").value || "").trim(),
        contohBaris: Number(tr.dataset.contoh) || 0,
        contohNoSO: tr.dataset.contohNoso ? tr.dataset.contohNoso : undefined,
        contohWarna: tr.dataset.contohNoso ? tr.dataset.contohWarna : undefined,
        harga: Number(tr.querySelector(".dbep-harga").value) || 0,
        sizeQty: bacaSize(tr),
        bahan: bacaKain(tr)
      };
    })
    .filter(function(b){ return b.warna; });

  if(hapusBaris.length && !confirm(
      "Hapus " + hapusBaris.length + " warna dari order ini?\n\n" +
      "Baris yang dihapus tidak bisa dikembalikan dari sini.")){
    btn.disabled = false; statusEl.textContent = ""; return;
  }

  fetch(rjdEditPOCfg_().apiUrl, {
    method: "POST",
    body: JSON.stringify({
      idToken: rjdEditPOCfg_().idToken(),
      action: "simpanEditPO",
      payload: {
        idPurchaseOrder: window.OL_EDITPO_ID,
        deadline: (document.getElementById("db-editpo-deadline").value || "").trim(),
        catatanKlien: document.getElementById("db-editpo-catatan").value,
        kainDariKlien: ofKumpulkanKainKlien_("db-editpo-kaink"),
        jadwalKirim: ofKumpulkanJadwalKirim_("db-editpo-jadwal"),
        jenisOrder: dbJasaPOBerubah_("db-editpo-jenis"),
        lingkupJasa: dbJasaPOBerubah_("db-editpo-lingkup"),
        baris: baris,
        hapusBaris: hapusBaris,
        warnaBaru: warnaBaru,
        artikel: artikel,
        izinkanDiBawahTerkirim: !!(izinBawah && izinBawah.checked),
        alasanDiBawahTerkirim: izinBawah && izinBawah.checked ? alasanBawah : "",
        kunciKirim: window.OL_EDITPO_KUNCI || (window.OL_EDITPO_KUNCI = rjdKunciKirimBaru_())
      }
    })
  })
  .then(function(r){ return r.json(); })
  .then(function(d){
    btn.disabled = false;
    if(d && d.success){
      window.OL_EDITPO_KUNCI = "";
      // @P16-C OR-4: kiriman ulang yang ternyata sudah tersimpan -- katakan begitu, bukan "Tersimpan." polos.
      const lebih = (d.pesananDiBawahTerkirim || []);
      const artikelKabar = dbEditPOCatatanArtikel_(d);   // 20 Nov 2026 (gs >= @473); gs lama -> teks & awas kosong
      statusEl.textContent = (d.sudahTercatat
        ? "Sudah tersimpan sebelumnya (jawaban pertama tidak sampai ke layar). Tidak ada yang disimpan dua kali."
        : "Tersimpan." + (lebih.length ? " Tercatat dikirim/ditagih melebihi pesanan: " + lebih.join(", ") + "." : "")) + artikelKabar.teks;
      // Daftar halaman dimuat ulang (lewat sambungan halaman) supaya angka & deadline di tabel ikut segar.
      rjdEditPOSesudahSimpan_();
      // 20 Nov 2026: data artikel yang TIDAK tersimpan / item tanpa data artikel = peringatan yang harus terbaca, bukan kalimat yang
      // ikut hilang bersama modal 2,6 detik kemudian -> alert. Kabar biasa (disalin, didaftarkan) cukup di status, dengan jeda baca.
      if (artikelKabar.awas) alert(artikelKabar.awas);
      setTimeout(dbTutupEditPO, (lebih.length || artikelKabar.teks) ? 2600 : 700);   // v409: kalimat kelebihan perlu waktu dibaca
    } else {
      statusEl.textContent = (d && d.error) || "Gagal menyimpan.";
      // v409: penolakan lantai terkirim/tertagih -> tawarkan izin tercatat (gs @436). Teks pesan itu dari periksaQtyEditPO_.
      if(d && /tidak bisa diturunkan ke/.test(String(d.error || ""))) dbEditPOIzinTampil_();
    }
  })
  .catch(function(){
    btn.disabled = false;
    // @P16-C OR-4: kunci DIPERTAHANKAN -- tekan Simpan lagi aman (server mengenali kiriman yang sama).
    statusEl.textContent = "Jawaban server tidak sampai ke layar -- perubahan MUNGKIN sudah tersimpan. " +
      "Tekan Simpan lagi tanpa menutup form: kiriman ulang dari form yang sama tidak disimpan dua kali.";
  });
}

/* ============================================================
 * SET PO -- ATURAN PASANGAN WARNA ANGGOTA SET (30 Okt 2026, butuh gs >= @427)
 * ============================================================
 * SATU tempat untuk cetakan surat jalan & invoice (simpro-cetak.js) dan peringatan form surat jalan
 * (simpro-pengiriman.js) -- supaya yang diperingatkan form dan yang tercetak di kertas tidak pernah berbeda
 * pendapat. Masukan: warna yang ADA per anggota set, [[...], [...]].
 *   - tiap anggota cuma punya SATU warna -> satu baris set; labelnya warna-warna itu digabung " / "
 *     (Dress Hitam + Outer Motif = "Hitam / Motif") -- set yang potongannya beda warna
 *   - selain itu -> dipasangkan per NAMA warna yang dimiliki SEMUA anggota; warna yang tidak dimiliki
 *     semua anggota tidak berpasangan (dicetak per potong)
 *   - ada anggota tanpa warna sama sekali (absen dari dokumen/isian) -> null: tidak ada pasangan. Ini JATUH dari
 *     aturan kedua (warna yang dimiliki SEMUA anggota = kosong), bukan pemeriksaan sendiri -- NISAN 30 Okt 2026:
 *     pemeriksaan terpisah `w.some(kosong)` dicabut lewat sabotase dan tidak satu uji pun merah, karena hasilnya
 *     selalu sama; perilakunya dijaga jalan135 C3 & G5.
 * Kembali: fungsi (indeksAnggota, warna) -> label baris set atau null; atau null.  FUNGSI MURNI.
 */
function rjdSetPasanganWarna_(warnaPerAnggota){
  const w = (warnaPerAnggota || []).map(function(x){
    return (x || []).filter(function(v, i, a){ return a.indexOf(v) === i; });
  });
  if(w.length < 2) return null;
  if(w.every(function(x){ return x.length === 1; })){
    const nama = [];
    w.forEach(function(x){ if(nama.indexOf(x[0]) === -1) nama.push(x[0]); });
    const label = nama.join(" / ");
    return function(){ return label; };
  }
  const sama = w[0].filter(function(v){ return w.every(function(x){ return x.indexOf(v) !== -1; }); });
  if(!sama.length) return null;
  return function(i, warna){ return sama.indexOf(warna) !== -1 ? warna : null; };
}

/**
 * Qty PO ber-SET untuk Portal klien (12 Des 2026, butuh gs set-tampil.js): "23 set (46 pcs)"; kalau ada potong yang belum
 * berpasangan: "10 set (21 pcs, 1 tanpa pasangan)". Klien memesan & menerima SET -- pcs tetap disebut supaya cocok dengan
 * surat jalan. Server hanya mengirim medan `set` untuk PO yang SELURUH ordernya set; tanpa medan itu teks lama ("46 pcs").
 */
function rjdSetQtyTeks_(set, pcs, lepas){
  return (Number(set) || 0) + ' set (' + (Number(pcs) || 0) + ' pcs' + (Number(lepas) ? ', ' + Number(lepas) + ' tanpa pasangan' : '') + ')';
}

/* ============================================================
 * SET PO -- PANEL & EDITOR BERSAMA (6 Nov 2026, web v420)
 * ============================================================
 * Dipindah UTUH dari simpro-pengiriman.js (krSetPOPanelHtml_ / krSetPOBuka / krSetPOBatal / krSetPOSusun_ / krSetPOSimpan, 30 Okt
 * 2026) supaya pintu KEDUA -- panel Set di modal Edit PO (permintaan Femri 6 Nov 2026, butuh gs >= @448) -- memakai editor, aturan
 * nama, kunci kiriman, dan kalimat yang SAMA dengan form surat jalan. Dua salinan aturan "nama yang sama = satu set" adalah cara
 * keduanya berbeda pendapat diam-diam. Form surat jalan memanggilnya lewat pembungkus krSetPO* (nama lama dipertahankan: harness
 * jalan135 memanggilnya) dan HTML-nya IDENTIK byte dengan v419 (jalan145 B membandingkannya dengan git show v419). Yang beda per
 * pintu hanya SAMBUNGANNYA: onclick tombol, API & token, dan apa yang terjadi sesudah tersimpan (form surat jalan memuat ulang
 * dirinya sambil memulihkan qty; Edit PO menggambar ulang panelnya saja -- isian Edit PO yang belum disimpan TIDAK boleh hilang).
 * CSS .kr-setpo-* ikut pindah dari simpro-pengiriman.css ke simpro-global.css dengan selektor IDENTIK.
 * ============================================================ */

/** Panel ringkas set. o: { set, galat, atur (onclick tombol Atur set), cek (wadah peringatan form surat jalan), boleh, alasan, tambahan (HTML) } */
function rjdSetPOPanelHtml_(o){
  const set = o.set || [], boleh = o.boleh !== false;
  const daftar = set.length
    ? '<ul class="kr-setpo-daftar">' + set.map(function (s) {
        return '<li><b>' + rjdEscapeHtml_(s.nama) + '</b> = ' +
          rjdEscapeHtml_(s.anggota.map(function (a) { return a.style || a.deskripsi || "-"; }).join(" + ")) + '</li>';
      }).join("") + '</ul>'
    : '<p class="kr-setpo-info">Belum ada set. Kalau beberapa style di PO ini dijual sebagai satu set (mis. Dress + Outer), ' +
      'atur di sini supaya surat jalan dan invoice tercetak per set.</p>';
  return '<div class="kr-setpo" id="kr-setpo">' +
    '<div class="kr-setpo-kepala"><b>Set</b>' +
      '<button type="button" class="kr-setpo-atur" id="kr-setpo-atur" onclick="' + o.atur + '"' +
        (boleh ? '' : ' disabled="disabled" title="' + rjdEscapeHtml_(o.alasan || "Hanya bisa dilihat.") + '"') + '>Atur set</button></div>' +
    daftar +
    (o.tambahan || '') +
    (o.galat ? '<p class="kr-setpo-galat">' + rjdEscapeHtml_(o.galat) + '</p>' : '') +
    '<div class="kr-setpo-hasil" id="kr-setpo-hasil"></div>' +
    '<div class="hidden" id="kr-setpo-editor"></div>' +
    (o.cek ? '<div class="kr-setpo-cek" id="kr-setpo-cek"></div>' : '') +
  '</div>';
}

/** Buka editor. item: [{brand, artikel, style, setNama}] (urutan tampil), set: set aktif (saran nama), aksi: { simpan, batal } (onclick). */
function rjdSetPOBuka_(item, set, aksi){
  const ed = document.getElementById("kr-setpo-editor");
  if (!ed) return false;
  window.RJD_SETPO_ITEM = item;
  ed.innerHTML =
    '<p class="kr-setpo-info">Ketik <b>nama set yang sama</b> di style-style yang dijual sebagai satu set. ' +
      'Kosongkan style yang dijual sendiri. Data tetap per potong; yang berubah hanya cetakan surat jalan dan invoice.</p>' +
    '<datalist id="kr-setpo-nama">' + (set || []).map(function (s) {
      return '<option value="' + rjdEscapeHtml_(s.nama) + '"></option>'; }).join("") + '</datalist>' +
    '<table class="kr-setpo-tabel"><tbody>' + item.map(function (it, i) {
      return '<tr><td class="kr-setpo-style">' + rjdEscapeHtml_([it.artikel, it.style].filter(Boolean).join(" / ") || "-") + '</td>' +
        '<td class="kr-setpo-isian"><input type="text" class="kr-setpo-input" data-i="' + i + '" list="kr-setpo-nama" maxlength="60" ' +
          'placeholder="dijual sendiri" aria-label="Nama set" value="' + rjdEscapeHtml_(it.setNama) + '"/></td></tr>';
    }).join("") + '</tbody></table>' +
    '<div class="kr-setpo-tombol">' +
      '<button type="button" class="kr-setpo-simpan" id="kr-setpo-simpan" onclick="' + aksi.simpan + '">Simpan set</button>' +
      '<button type="button" class="kr-setpo-batal" onclick="' + aksi.batal + '">Batal</button></div>' +
    '<div class="kr-setpo-pesan" id="kr-setpo-pesan"></div>';
  ed.classList.remove("hidden");
  const atur = document.getElementById("kr-setpo-atur");
  if (atur) atur.classList.add("hidden");
  return true;
}

function rjdSetPOBatal_(){
  const ed = document.getElementById("kr-setpo-editor");
  if (ed) { ed.classList.add("hidden"); ed.innerHTML = ""; }
  const atur = document.getElementById("kr-setpo-atur");
  if (atur) atur.classList.remove("hidden");
}

/** Nama set seperti yang dibandingkan: spasi dirapatkan. Huruf besar/kecil diabaikan oleh pemanggil (kunci grup). */
function rjdSetPONama_(v){ return String(v || "").replace(/\s+/g, " ").trim(); }

/** Susunan dari isian editor: nama yang sama (abaikan huruf besar & spasi ganda) = satu set. */
function rjdSetPOSusun_(){
  const item = window.RJD_SETPO_ITEM || [], grup = {}, urut = [];
  document.querySelectorAll(".kr-setpo-input").forEach(function (inp) {
    const it = item[Number(inp.getAttribute("data-i"))];
    const nama = rjdSetPONama_(inp.value);
    if (!it || !nama) return;
    const k = nama.toLowerCase();
    if (!grup[k]) { grup[k] = { nama: nama, anggota: [] }; urut.push(k); }
    grup[k].anggota.push({ brand: it.brand, artikel: it.artikel, style: it.style });
  });
  return urut.map(function (k) { return grup[k]; });
}

/**
 * Kirim susunan (rute simpanSetPO). c: { idPO, apiUrl, idToken (string), sesudah(h, teks, set) } -- sesudah dipanggil HANYA saat
 * server menyimpan / mengenali kiriman; penolakan & jaringan ditulis di #kr-setpo-pesan dan editor tetap terbuka.
 */
function rjdSetPOSimpan_(c){
  const pesan = document.getElementById("kr-setpo-pesan");
  if (!c || !c.idPO || !pesan || window.RJD_SETPO_SIBUK) return;
  const set = rjdSetPOSusun_();
  const kurang = set.filter(function (s) { return s.anggota.length < 2; });
  if (kurang.length) {
    pesan.className = "kr-setpo-pesan galat";
    pesan.textContent = "Set " + kurang.map(function (s) { return '"' + s.nama + '"'; }).join(", ") +
      " baru berisi 1 style. Satu set butuh minimal 2 style: ketik nama yang sama di style pasangannya, atau kosongkan.";
    return;
  }
  const payload = { idPurchaseOrder: c.idPO, set: set };
  // Kunci terikat ISIAN (pola surat jalan, P18-A): jawaban hilang + Simpan lagi dengan isian sama = dikenali server.
  payload.idPermintaan = rjdKunciIsian_("setpo", { idPurchaseOrder: payload.idPurchaseOrder, set: set });
  window.RJD_SETPO_SIBUK = true;
  const btn = document.getElementById("kr-setpo-simpan");
  if (btn) btn.disabled = true;
  pesan.className = "kr-setpo-pesan";
  pesan.textContent = "Menyimpan...";
  let jawabanTiba = false;
  fetch(c.apiUrl, { method: "POST",
    body: JSON.stringify({ idToken: c.idToken, action: "simpanSetPO", payload: payload }) })
  .then(function (r) { jawabanTiba = true; return r.json(); })
  .then(function (h) {
    window.RJD_SETPO_SIBUK = false;
    rjdKunciLepas_("setpo");   // server MENJAWAB (berhasil atau menolak): kunci tidak lagi dibutuhkan
    if (!h || !h.success) {
      if (btn) btn.disabled = false;
      pesan.className = "kr-setpo-pesan galat";
      pesan.textContent = (h && h.error) || "Set gagal disimpan.";
      return;
    }
    const teks = h.tidakBerubah ? "Tidak ada perubahan: susunan set sama dengan yang tersimpan." :
      (h.sudahTercatat ? "Set ini SUDAH tersimpan sebelumnya; kiriman ulang tidak menyimpan dua kali." :
        (set.length ? "Set tersimpan. Surat jalan dan invoice PO ini kini tercetak per set." :
          "Semua set PO ini dihapus. Cetakan kembali per potong."));
    c.sesudah(h, teks, set);
  })
  .catch(function (e) {
    window.RJD_SETPO_SIBUK = false;
    if (btn) btn.disabled = false;
    pesan.className = "kr-setpo-pesan galat";
    // Sebelum jawaban tiba keadaannya TIDAK DIKETAHUI -- kuncinya sengaja disimpan, Simpan lagi itu aman.
    pesan.textContent = (jawabanTiba ? "Jawaban server tidak terbaca" : "Jawaban server tidak sampai") +
      " -- set BELUM PASTI tersimpan. Tekan Simpan set lagi tanpa mengubah isian: kiriman ulang dikenali, tidak tersimpan dua kali.";
  });
}

/* ============================================================
 * SET PO DI EDIT PO -- pintu kedua (6 Nov 2026, permintaan Femri; web v420, butuh gs >= @448)
 * ============================================================
 * Pintu pertama (form surat jalan) ada di ujung rantai, padahal laporan cutting (set lengkap, @445) sudah membutuhkan set jauh
 * sebelum pengiriman -- MCONX A34 tercetak per potong karena setnya belum pernah dinyatakan. Panel ini memakai komponen bersama
 * rjdSetPO* di atas; datanya setPO dari getPOUntukEdit_ (set-po.js setPoUntukEditPO_): item unik per kunci set + nama set tiap
 * item, set aktif, anggota yang HILANG dari PO, dan izin mengubah yang dihitung dari tabel penjaga rute simpanSetPO (finance
 * membuka Edit PO tapi tidak ber-area produksi -> baca saja, tombolnya mati beralasan, bukan ditolak sesudah diklik).
 * Set disimpan SENDIRI (tombol Simpan set), terpisah dari Simpan Perubahan: sesudah tersimpan hanya panel ini yang digambar ulang
 * -- isian Edit PO yang belum disimpan tidak tersentuh. Simpan Perubahan menolak jalan selagi editor set terbuka dengan isian yang
 * belum disimpan: tanpa itu ketikan nama set hilang diam-diam saat modal tertutup sesudah simpan.
 * gs lama (tanpa setPO): panel tidak ada sama sekali, modal lain utuh.
 * ============================================================ */
function dbSetPOHtml_(d){
  const s = d && d.setPO;
  if (!s || typeof s !== "object" || !Array.isArray(s.item)) return "";   // gs < @448
  const esc = rjdEscapeHtml_;
  const hilang = (s.hilang || []).length
    ? '<p class="kr-setpo-galat dbep-setpo-hilang">Anggota set yang TIDAK ADA LAGI di PO ini (nama style diubah sesudah set dinyatakan?): ' +
        s.hilang.map(function (h) { return esc(h.deskripsi) + ' (' + esc(h.nama) + ')'; }).join("; ") +
        '. Cetakan tidak menganggapnya anggota set &#8212; atur set ulang.</p>'
    : '';
  const ket = s.bolehUbah === false
    ? '<p class="kr-setpo-info">Hanya bisa dilihat: ' + esc(s.alasanTidakBoleh || "") + '</p>'
    : '<p class="kr-setpo-info">Set disimpan sendiri dengan tombol Simpan set &#8212; tidak ikut tombol Simpan Perubahan di bawah.</p>';
  return '<div class="dbep-setpo" id="db-editpo-setpo">' +
    rjdSetPOPanelHtml_({ set: s.set, galat: s.galat, atur: "dbSetPOBuka()", boleh: s.bolehUbah !== false, alasan: s.alasanTidakBoleh, tambahan: hilang + ket }) +
  '</div>';
}

function dbSetPOBuka(){
  const s = (window.OL_EDITPO_DATA || {}).setPO;
  if (!s || !Array.isArray(s.item) || s.bolehUbah === false) return;
  rjdSetPOBuka_(s.item, s.set || [], { simpan: "dbSetPOSimpan()", batal: "dbSetPOBatal()" });
}

function dbSetPOBatal(){ rjdSetPOBatal_(); }

function dbSetPOSimpan(){
  const d = window.OL_EDITPO_DATA, idPO = window.OL_EDITPO_ID;
  if (!d || !d.setPO || !idPO) return;
  let cfg;
  try { cfg = rjdEditPOCfg_(); } catch (e) { return; }
  const panel = document.getElementById("db-editpo-setpo");
  rjdSetPOSimpan_({ idPO: idPO, apiUrl: cfg.apiUrl, idToken: cfg.idToken(), sesudah: function (h, teks, set) {
    // Jawaban milik form yang sudah ditutup, atau PO lain yang dibuka sesudahnya: jangan menulis ke form yang tampil sekarang.
    // Dua syarat, bukan satu: identitas objek data saja TIDAK cukup (jalan145 M -- objek jawaban yang sama dipakai ulang membuat
    // jawaban basi lolos); panel yang mengirim harus masih terpasang -- modal yang ditutup/dibuka ulang membuat panel baru.
    if (window.OL_EDITPO_DATA !== d || !panel || !panel.isConnected) return;
    const s = d.setPO;
    s.set = Array.isArray(h.set) ? h.set : set;
    s.hilang = [];   // susunan baru dibangun dari item PO ini saja -- anggota lama yang hilang ikut terganti
    s.item.forEach(function (it) { it.setNama = ""; });
    set.forEach(function (g) {
      g.anggota.forEach(function (a) {
        s.item.forEach(function (it) { if (it.brand === a.brand && it.artikel === a.artikel && it.style === a.style) it.setNama = g.nama; });
      });
    });
    const w = document.getElementById("db-editpo-setpo");
    if (w) w.outerHTML = dbSetPOHtml_(d);
    const el = document.getElementById("kr-setpo-hasil");
    if (el) el.textContent = teks;
  }});
}

/** Editor set terbuka DAN isinya beda dari yang tersimpan? (nama dibandingkan seperti server: spasi dirapatkan, huruf besar diabaikan) */
function dbSetPOBelumDisimpan_(){
  const ed = document.querySelector("#db-editpo-overlay #kr-setpo-editor");
  if (!ed || ed.classList.contains("hidden")) return false;
  const item = window.RJD_SETPO_ITEM || [];
  return Array.prototype.some.call(ed.querySelectorAll(".kr-setpo-input"), function (inp) {
    const it = item[Number(inp.getAttribute("data-i"))];
    return !!it && rjdSetPONama_(inp.value).toLowerCase() !== rjdSetPONama_(it.setNama).toLowerCase();
  });
}

/* ============================================================
 * STATUS PO di Edit PO -- v426 (butuh gs >= @459; keputusan Femri 12 Nov 2026, opsi A)
 * ============================================================
 * Satu bilah di PUNCAK modal: status PO sekarang + satu tombol -- "Tandai Selesai" (PO jalan) atau "Buka kembali ke Produksi"
 * (PO Selesai). Tombol meminta PRATINJAU ke server (ubahStatusPO pratinjau:true = pemeriksaan yang sama dengan tulisannya, tanpa
 * menulis): ukuran kiriman SJ aktif, packing yang menahan, dan apakah alasan wajib. Baru Konfirmasi yang menulis.
 * Status disimpan SENDIRI, terpisah dari Simpan Perubahan, seperti panel Set: isian Edit PO yang belum disimpan tidak tersentuh,
 * dan yang digambar ulang sesudahnya hanya bilah ini.
 * Server mengenali kiriman ulang yang sama (status sheet sudah = yang diminta -> jawaban 'sudah', nol tulis), jadi jawaban yang
 * hilang aman dicoba lagi -- karena itu tombolnya hidup lagi sesudah jaringan putus, tidak dikunci. Status yang dilihat layar
 * (d.status) ikut terkirim: server menolak kalau sheet sudah diubah orang lain/AppSheet di sela pratinjau & konfirmasi.
 * gs lama (tanpa bolehUbahStatus): bilah tidak ada sama sekali, modal lain utuh. Selain pemilik/admin: status terlihat, tanpa tombol.
 * ============================================================ */
function dbStatusPOBatal_(st){ return /^(cancel|canceled|cancelled|batal|dibatalkan)$/i.test(String(st || "").trim()); }

function dbStatusPOHtml_(d){
  if (!d || typeof d.bolehUbahStatus !== "boolean") return "";   // gs < @459
  const esc = rjdEscapeHtml_, st = String(d.status || "").trim();
  const selesai = st.toLowerCase() === "selesai", batal = dbStatusPOBatal_(st);
  // Spasi di antara bagian bilah: tidak tampil (ruang putih di antara anak flex dibuang), tapi membuat teksnya terbaca utuh saat disalin
  // atau dibacakan -- tanpa itu textContent-nya 'Status POProduksiTandai Selesai'.
  const aksi = (d.bolehUbahStatus && !batal)
    ? ' <button class="dbep-stpo-btn" id="db-editpo-stpo-btn" type="button" onclick="dbStatusPOBuka(\'' + (selesai ? "Produksi" : "Selesai") + '\')">' +
        (selesai ? "Buka kembali ke Produksi" : "Tandai Selesai") + '</button>'
    : '';
  const ket = !d.bolehUbahStatus ? ' <span class="dbep-stpo-ket">Hanya pemilik/admin yang bisa menutup atau membuka PO.</span>'
    : (batal ? ' <span class="dbep-stpo-ket">PO dibatalkan &#8212; statusnya tidak diubah dari sini.</span>' : '');
  return '<div class="dbep-stpo" id="db-editpo-stpo">' +
    '<div class="dbep-stpo-bar"><span class="dbep-stpo-lbl">Status PO</span> <b class="dbep-stpo-nilai">' + esc(st || "(kosong)") + '</b>' + aksi + ket + '</div>' +
    '<div class="dbep-stpo-panel hidden" id="db-editpo-stpo-panel"></div>' +
  '</div>';
}

/* ============================================================
 * JENIS ORDER & LINGKUP JASA DI EDIT PO (15 Des 2026, butuh gs >= @517)
 * ============================================================
 * Sebelumnya kedua kolom ini hanya bisa diisi langsung di sheet. Tersimpan bersama tombol Simpan Perubahan, dan hanya dikirim
 * kalau DIGANTI: orang yang membuka form untuk mengubah deadline tidak ikut menulis ulang jasa yang mungkin baru diubah orang lain.
 * Daftar pilihannya dari server (d.jasa), bukan ditulis di sini, supaya pilihan baru di gs langsung ikut. d.jasa tidak ada (gs lama)
 * atau null (kolomnya belum ada di sheet) = bagian ini tidak digambar.
 */
function dbJasaPOHtml_(d){
  const j = d && d.jasa;
  if (!j) return "";
  const esc = rjdEscapeHtml_;
  const KET_JENIS = { "CMT": "CMT (kain dari klien)", "Maklon": "Maklon (RJD yang membeli kain)", "CMT Sebagian": "CMT Sebagian (sebagian kain dari klien)" };
  // Nilai di sheet yang tidak ada di daftar ditambahkan sebagai pilihan: <select> membuang nilai yang tidak dikenalnya tanpa kabar,
  // lalu yang tampil adalah pilihan pertama -- orang mengira jasanya kosong.
  const pilih = function (id, label, kini, daftar, kosong, ket) {
    const ada = !kini || daftar.indexOf(kini) !== -1;
    return '<label class="dbep-jasa-lbl" for="' + id + '">' + label +
      '<select class="dbep-jasa-pilih" id="' + id + '" data-awal="' + esc(kini) + '">' +
        '<option value=""' + (kini ? '' : ' selected="selected"') + '>' + esc(kosong) + '</option>' +
        (ada ? '' : '<option value="' + esc(kini) + '" selected="selected">' + esc(kini) + ' (tidak ada di daftar)</option>') +
        daftar.map(function (v) {
          return '<option value="' + esc(v) + '"' + (v === kini ? ' selected="selected"' : '') + '>' + esc((ket && ket[v]) || v) + '</option>';
        }).join("") +
      '</select></label>';
  };
  // Lengkap ditulis orang dengan dua cara: sel kosong atau teks lengkapnya. Artinya sama, jadi satu pilihan saja.
  const lengkap = String(j.lingkupLengkap || "");
  const lingkup = String(j.lingkupJasa || "") === lengkap ? "" : String(j.lingkupJasa || "");
  return '<div class="dbep-jasa" id="db-editpo-jasa">' +
    '<div class="dbep-jasa-grid">' +
      pilih("db-editpo-jenis", "Jenis Order", String(j.jenisOrder || ""), j.pilihanJenis || [], "Belum ditentukan", KET_JENIS) +
      pilih("db-editpo-lingkup", "Lingkup Jasa", lingkup, (j.pilihanLingkup || []).filter(function (v) { return v !== lengkap; }), "Lengkap (" + lengkap + ")", null) +
    '</div>' +
    '<p class="dbep-jasa-ket">Selama Jenis Order belum ditentukan, HPP tidak dihitung. Tahap di luar Lingkup Jasa tampil dilewati di portal klien, ' +
      'menyusul paling lama sekitar 4 jam sesudah disimpan.</p>' +
  '</div>';
}

/** Nilai pilihan kalau DIGANTI sejak form dibuka; undefined = tidak ikut terkirim (JSON.stringify membuangnya) = server tidak menyentuhnya. */
function dbJasaPOBerubah_(id){
  const s = document.getElementById(id);
  if (!s || s.value === (s.dataset.awal || "")) return undefined;
  return s.value;
}

/** Isi panel sesudah pratinjau. h = jawaban ubahStatusPO pratinjau:true. */
function dbStatusPOPanelHtml_(h){
  const esc = rjdEscapeHtml_, ke = h.statusBaru === "Produksi" ? "Buka kembali ke Produksi" : "Tandai Selesai";
  const angka = function (n) { return Number(n || 0).toLocaleString("id-ID"); };
  if (h.sudah) {
    return '<p class="dbep-stpo-info">Status PO ini sudah \'' + esc(h.statusKini) + '\' di server (mungkin baru diubah di AppSheet). Tutup dan buka lagi Edit Order untuk melihat keadaan terbaru.</p>' +
      '<div class="dbep-stpo-aksi"><button class="dbep-stpo-batal" type="button" onclick="dbStatusPOTutup()">Tutup</button></div>';
  }
  const k = h.kirim;
  const kirim = k ? '<p class="dbep-stpo-kirim">Terkirim (surat jalan aktif): <b>' + angka(k.qtyKirim) + ' / ' + angka(k.qtyOrder) + ' pcs</b>' +
      (k.persen === null || k.persen === undefined ? '' : ' (' + String(k.persen).replace(".", ",") + '%)') +
      (k.tuntas ? ' <span class="dbep-stpo-ok">tuntas</span>' : ' <span class="dbep-stpo-kurang">belum tuntas (di bawah ' + esc(h.ambangPersen || 90) + '%)</span>') + '</p>'
    : '';
  if (h.tolak) {
    return kirim + '<p class="dbep-stpo-galat">' + esc(h.tolak) + '</p>' +
      '<div class="dbep-stpo-aksi"><button class="dbep-stpo-batal" type="button" onclick="dbStatusPOTutup()">Tutup</button></div>';
  }
  const wajib = !!h.perluAlasan;
  return kirim +
    (wajib ? '<p class="dbep-stpo-awas">' + esc(h.sebabAlasan) + '</p>' : '') +
    '<label class="dbep-stpo-lbl-alasan">Alasan ' + (wajib ? '(wajib, minimal ' + esc(h.alasanMin || 5) + ' huruf)' : '(opsional)') +
      '<input class="dbep-stpo-alasan" id="db-editpo-stpo-alasan" type="text" maxlength="500" placeholder="' +
        (h.statusBaru === "Produksi" ? 'mis. klien menambah kiriman susulan' : (wajib ? 'mis. sisa dibatalkan klien' : 'catatan untuk Log Edit PO')) + '"/></label>' +
    '<div class="dbep-stpo-aksi">' +
      '<button class="dbep-stpo-ok-btn" id="db-editpo-stpo-ok" type="button" onclick="dbStatusPOKirim()">' + ke + '</button>' +
      '<button class="dbep-stpo-batal" type="button" onclick="dbStatusPOTutup()">Batal</button>' +
      '<span class="dbep-stpo-hasil" id="db-editpo-stpo-hasil"></span>' +
    '</div>' +
    '<p class="dbep-stpo-info">Tercatat di Log Edit PO. Status disimpan sendiri &#8212; tidak ikut tombol Simpan Perubahan.</p>';
}

function dbStatusPOTutup(){
  const panel = document.getElementById("db-editpo-stpo-panel");
  if (panel) { panel.classList.add("hidden"); panel.innerHTML = ""; }
  const btn = document.getElementById("db-editpo-stpo-btn");
  if (btn) btn.disabled = false;
  window.DBEP_STPO = null;
}

function dbStatusPOBuka(baru){
  const d = window.OL_EDITPO_DATA, idPO = window.OL_EDITPO_ID;
  const panel = document.getElementById("db-editpo-stpo-panel");
  if (!d || !idPO || !panel || d.bolehUbahStatus !== true) return;
  if (baru !== "Selesai" && baru !== "Produksi") return;
  let cfg;
  try { cfg = rjdEditPOCfg_(); } catch (e) { return; }
  const btn = document.getElementById("db-editpo-stpo-btn");
  if (btn) btn.disabled = true;
  const s = { baru: baru, d: d, cek: null, kirim: false };
  window.DBEP_STPO = s;
  panel.classList.remove("hidden");
  panel.innerHTML = '<p class="dbep-stpo-info">Memeriksa kiriman &amp; packing...</p>';
  // Jawaban milik form yang sudah ditutup, PO lain yang dibuka sesudahnya, atau pratinjau yang sudah diganti: abaikan.
  const basi = function () { return window.OL_EDITPO_DATA !== d || window.DBEP_STPO !== s || !panel.isConnected; };
  fetch(cfg.apiUrl, { method: "POST", body: JSON.stringify({ idToken: cfg.idToken(), action: "ubahStatusPO",
    payload: { idPurchaseOrder: idPO, statusBaru: baru, statusLama: d.status || "", pratinjau: true } }) })
  .then(function (r) { return r.json(); })
  .then(function (h) {
    if (basi()) return;
    if (!h || !h.success) {
      panel.innerHTML = '<p class="dbep-stpo-galat">' + rjdEscapeHtml_((h && h.error) || "Server menolak pemeriksaan status.") + '</p>' +
        '<div class="dbep-stpo-aksi"><button class="dbep-stpo-batal" type="button" onclick="dbStatusPOTutup()">Tutup</button></div>';
      return;
    }
    s.cek = h;
    panel.innerHTML = dbStatusPOPanelHtml_(h);
  })
  .catch(function (e) {
    if (basi()) return;
    // Tiga sebab, tiga kalimat (CLAUDE.md: .catch yang memayungi render jangan melabeli semuanya "jaringan"). Pratinjau tidak
    // menulis apa pun, jadi ketiganya berarti "belum ada yang diubah".
    const jaringan = e && e.name === "TypeError" && /fetch|network|load failed/i.test(String(e.message || ""));
    panel.innerHTML = '<p class="dbep-stpo-galat">' + (jaringan
        ? "Pemeriksaan tidak sampai ke server &#8212; sambungan terputus."
        : (e && e.name === "SyntaxError" ? "Jawaban server tidak bisa dibaca (bukan JSON)." : "Galat di layar: " + rjdEscapeHtml_(String(e && e.message || e)))) +
        ' Belum ada yang diubah.</p>' +
      '<div class="dbep-stpo-aksi"><button class="dbep-stpo-ok-btn" type="button" onclick="dbStatusPOBuka(\'' + baru + '\')">Coba lagi</button>' +
      '<button class="dbep-stpo-batal" type="button" onclick="dbStatusPOTutup()">Tutup</button></div>';
  });
}

function dbStatusPOKirim(){
  const s = window.DBEP_STPO, d = window.OL_EDITPO_DATA, idPO = window.OL_EDITPO_ID;
  if (!s || !s.cek || s.d !== d || !idPO || s.kirim) return;   // s.kirim: ketuk ganda selagi menunggu = satu kiriman
  let cfg;
  try { cfg = rjdEditPOCfg_(); } catch (e) { return; }
  const panel = document.getElementById("db-editpo-stpo-panel");
  const inp = document.getElementById("db-editpo-stpo-alasan"), ok = document.getElementById("db-editpo-stpo-ok"), hasil = document.getElementById("db-editpo-stpo-hasil");
  const alasan = inp ? inp.value.replace(/\s+/g, " ").trim() : "";
  const min = s.cek.alasanMin || 5;
  if (s.cek.perluAlasan && alasan.length < min) {
    if (hasil) { hasil.className = "dbep-stpo-hasil dbep-stpo-galat"; hasil.textContent = "Isi alasan minimal " + min + " huruf."; }
    if (inp) inp.focus();
    return;
  }
  s.kirim = true;
  if (ok) ok.disabled = true;
  if (hasil) { hasil.className = "dbep-stpo-hasil"; hasil.textContent = "Menyimpan..."; }
  const basi = function () { return window.OL_EDITPO_DATA !== d || window.DBEP_STPO !== s || !panel || !panel.isConnected; };
  fetch(cfg.apiUrl, { method: "POST", body: JSON.stringify({ idToken: cfg.idToken(), action: "ubahStatusPO",
    payload: { idPurchaseOrder: idPO, statusBaru: s.baru, statusLama: d.status || "", alasan: alasan } }) })
  .then(function (r) { return r.json(); })
  .then(function (h) {
    s.kirim = false;
    if (basi()) return;
    if (!h || !h.success) {
      if (ok) ok.disabled = false;
      if (hasil) { hasil.className = "dbep-stpo-hasil dbep-stpo-galat"; hasil.textContent = (h && h.error) || "Server menolak perubahan status."; }
      return;
    }
    d.status = h.status;
    window.DBEP_STPO = null;
    const w = document.getElementById("db-editpo-stpo");
    if (w) w.outerHTML = dbStatusPOHtml_(d);
    const bar = document.querySelector("#db-editpo-stpo .dbep-stpo-bar");
    if (bar) {
      const t = document.createElement("span");
      bar.appendChild(document.createTextNode(" "));
      t.className = "dbep-stpo-tersimpan";
      t.textContent = (h.sudah ? "Status PO memang sudah '" + h.status + "'." : "Tersimpan: status PO kini '" + h.status + "'.") +
        (h.logGagal ? " Catatan Log Edit PO GAGAL ditulis -- laporkan ke admin." : "");
      bar.appendChild(t);
    }
    rjdEditPOSesudahSimpan_();   // daftar PO di halaman dimuat ulang -- PO Selesai keluar dari Orderan Berjalan
  })
  .catch(function () {
    s.kirim = false;
    if (basi()) return;
    if (ok) ok.disabled = false;
    if (hasil) { hasil.className = "dbep-stpo-hasil dbep-stpo-galat"; hasil.textContent = "Jawaban server tidak sampai -- status BELUM PASTI tersimpan. Tekan lagi aman: kalau ternyata sudah tersimpan, server menjawab 'sudah' tanpa menulis ulang."; }
  });
}

/* ============================================================
 * LAPORAN PRODUKSI per PO -- v410 (butuh gs >= @437; keputusan Femri 3 Nov 2026)
 * ============================================================
 * SATU perender untuk DUA tempat: halaman cetak (cetak.html?jenis=laporanproduksi) dan halaman produksi (fase Laporan,
 * subtab "Laporan per PO"). Isi & susunannya mengikuti pratinjau MANSL 288 yang disetujui Femri. Semua angka datang dari
 * rute getLaporanProduksi (laporan-produksi.js) -- di sini tidak ada hitungan rantai, cuma penyajian.
 * Kelas rlp-* di simpro-global.css (lp-* sudah milik dashboard). Peringatan, BUKAN pemblokir: laporan menunjukkan selisih
 * dan tindak lanjutnya; tidak ada tombol di halaman mana pun yang dikunci karenanya.
 */
const RJD_LP_TAHAP = [
  ["order", "Order", "Detail PO"],
  ["potong", "Dipotong (gelaran)", "set lengkap, sama dengan laporan cutting"],
  ["hasilPotong", "Hasil potong dicatat", "SD Hasil Cutting, basis Bagi ke Line"],
  ["keluar", "Potongan keluar", "keluar dari pool sebelum dibagi"],
  ["dibagi", "Dibagi ke line", "neto, pengembalian sudah dikurangkan"],
  ["kembali", "Dikembalikan line", "keterangan, sudah termasuk di dibagi"],
  ["setor", "Disetor sewing", "jadi baju"],
  ["lolos", "Lolos QC finishing", "qty lolos per size"],
  ["packing", "Dipacking", "packing yang sudah ditutup"],   // 4C (butuh gs >= @454): hanya PO yang memakai packing
  ["kirim", "Terkirim", "surat jalan"],
  ["terima", "Diterima", "packing diterima klien, karung Hilang tidak dihitung"],
  ["tagih", "Ditagih", "invoice"]
];
/** Temuan -> baris tahap yang diberi tanda di tabel per size. */
const RJD_LP_TAHAP_TEMUAN = { dibagiLebih: "dibagi", potongTakTercatat: "dibagi", catatanPotongBeda: "hasilPotong", diTangan: "setor", setorLebih: "setor",
  belumQC: "lolos", lolosLebih: "lolos", belumKirim: "kirim", kirimLebih: "kirim", tagihLebih: "tagih",
  packingLebih: "packing", belumTerima: "terima", belumTerimaLama: "terima" };   // 4C
const RJD_LP_TINDAK = {
  dibagiLebih: "Salah satu catatan keliru: periksa Bagi ke Line dan hasil potong. Batalkan baris pembagian yang salah, atau catat potong yang kurang.",
  potongTakTercatat: "Potongnya belum dicatat lengkap (pembagian memakai qty order). Lengkapi gelaran / hasil potong supaya laporan cutting benar.",
  catatanPotongBeda: "Samakan SD Hasil Cutting dengan gelaran (lembar tim cutting): koreksi catatan yang salah.",
  diTangan: "Tanyakan line pemegangnya: setor, kembalikan, atau batalkan pembagiannya kalau barangnya memang tidak pernah ada.",
  setorLebih: "Setoran melebihi yang dibagi: periksa setoran dan pembagian yang terlewat dicatat.",
  belumQC: "Catat QC finishing untuk setoran ini (lolos, afkir, atau ditahan).",
  lolosLebih: "Lolos QC melebihi setoran: periksa sesi QC finishing.",
  belumKirim: "Hitung fisik di packing. Ada barangnya: kirim susulan atau simpan sebagai stok. Tidak ada (ikut terkirim): koreksi surat jalan.",
  kirimLebih: "Terkirim melebihi lolos QC: catat QC finishing yang terlewat, atau periksa surat jalan.",
  tagihLebih: "Ditagih melebihi terkirim: periksa invoice (keuangan).",
  // 4C (butuh gs >= @454): temuan packing
  packingLebih: "Dipacking melebihi lolos QC: catat QC finishing yang terlewat, atau batalkan plastik yang berlebih selagi packing masih Draft.",
  belumTerbitPacking: "Packing sudah ditutup: terbitkan surat jalannya di subtab Packing, atau buka kembali kalau isinya salah.",
  belumTerimaLama: "Minta Tanda Terima yang ditandatangani ke kurir atau klien, lalu catat penerimaan per karung di subtab Packing.",
  karungBukanBaik: "Tindak lanjuti karung yang terbuka, rusak, atau hilang dengan klien atau ekspedisi. Isi karung Hilang tidak dihitung diterima.",
  periksaPacking: "Buka subtab Packing PO ini: catatan packing, surat jalan, atau penerimaan yang tidak konsisten harus dibetulkan."
};
/** Arah selisih di sel tahap yang ditandai: tahap ini KURANG dari sebelumnya (-) atau LEBIH (+, bawaan). */
const RJD_LP_ARAH = { diTangan: -1, belumQC: -1, belumKirim: -1, belumTerima: -1, belumTerimaLama: -1 };
const RJD_LP_TINGKAT = { merah: "Harus diperbaiki", kuning: "Perlu ditelusuri", proses: "Masih berjalan", info: "Keterangan" };

function rjdLpAngka_(v) { return (Number(v) || 0).toLocaleString("id-ID"); }
function rjdLpTanda_(v) { const n = Number(v) || 0; return (n > 0 ? "+" : n < 0 ? "−" : "") + rjdLpAngka_(Math.abs(n)); }
function rjdLpTgl_(iso) {
  const B = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? (Number(m[3]) + " " + B[Number(m[2]) - 1] + " " + m[1]) : "&#8212;";
}
function rjdLpRentang_(r) {
  if (!r || !r.mulai) return "&#8212;";
  return r.mulai === r.selesai ? rjdLpTgl_(r.mulai) : rjdLpTgl_(r.mulai) + " &#8211; " + rjdLpTgl_(r.selesai);
}

/**
 * 4C (butuh gs >= @454): tabel Packing & penerimaan di bagian Pengiriman -- hanya kalau PO punya packing yang sudah ditutup (d.packing);
 * PO tanpa packing: string kosong, laporan identik dengan v423. Karung bukan Baik disebut per karung beserta catatannya.
 */
function rjdLpPackingHtml_(d) {
  const daftar = d.packing || []; if (!daftar.length) return "";
  const E = rjdEscapeHtml_, A = rjdLpAngka_, perSJ = {};
  (d.kirim || []).forEach(function (p) { if (p.packing) perSJ[p.idPengiriman] = p.packing; });
  const bukan = [];
  const baris = daftar.map(function (x) {
    const s = perSJ[x.idPengiriman] || {};
    (s.bukanBaik || []).forEach(function (b) { bukan.push(E(x.idPengiriman) + ' ' + E(b.kode) + ' <b>' + E(b.kondisi) + '</b> ' + A(b.pcs) + ' pcs' + (b.catatan ? ' (' + E(b.catatan) + ')' : '')); });
    const terima = x.status === "Diterima" ? rjdLpTgl_(x.tanggalDiterima) + (x.diterimaOleh ? ' oleh ' + E(x.diterimaOleh) : '') + (s.pcsHilang ? ' <span class="rlp-sel-kuning">hilang ' + A(s.pcsHilang) + ' pcs</span>' : '')
      : (x.status === "Terbit" ? 'belum' + (s.hariBelumDiterima === null || s.hariBelumDiterima === undefined ? '' : ' (' + A(s.hariBelumDiterima) + ' hari)') : '&#8212;');
    return '<tr><td><b>T' + A(x.kirimanKe) + '</b> ' + E(x.idPacking) + '</td><td>' + E(x.status) + '</td><td>' + (x.idPengiriman ? E(x.idPengiriman) : '&#8212;') + '</td>' +
      '<td class="num">' + A(x.pcs) + '</td><td class="num">' + A(x.karung) + '</td><td>' + terima + '</td></tr>';
  }).join("");
  return '<h3 class="rlp-sub">Packing &amp; penerimaan</h3><div class="rlp-gulir"><table class="rlp-tabel rlp-packing"><thead><tr><th>Packing</th><th>Status</th><th>Surat jalan</th>' +
    '<th class="num">Pcs</th><th class="num">Karung</th><th>Diterima</th></tr></thead><tbody>' + baris + '</tbody></table></div>' +
    (bukan.length ? '<p class="rlp-catatan">Karung bukan Baik: ' + bukan.join(" &#183; ") + '.</p>' : '');
}

/** Isi laporan (tanpa kepala dokumen). d = jawaban getLaporanProduksi; opsi.cetak = keterangan lain langsung terbuka (kertas tidak bisa diklik). */
function rjdLaporanProduksiHtml_(d, opsi) {
  const E = rjdEscapeHtml_, A = rjdLpAngka_;
  const sz = d.sizeKolom || [], baris = d.baris || [], temuan = d.temuan || [], ada = d.tahapAda || {}, tot = d.total || {};
  const URUT_TINGKAT = { merah: 0, kuning: 1, proses: 2, info: 3 };
  const hitung = d.hitung || {};
  const lencana = hitung.merah ? '<span class="rlp-lencana rlp-merah">' + hitung.merah + ' harus diperbaiki</span>' : '';
  const lencana2 = hitung.kuning ? '<span class="rlp-lencana rlp-kuning">' + hitung.kuning + ' perlu ditelusuri</span>' : '';
  const status = d.seimbang
    ? '<span class="rlp-lencana rlp-hijau">' + (d.tuntas ? 'Seimbang' : 'Berjalan, tanpa selisih') + '</span>'
    : lencana + lencana2;

  // ---------- kepala ----------
  const meta = '<div class="rlp-meta">' + [
    ["Klien", E(d.namaKlien || d.idKlien || "-")], ["Produk", E(d.produk || "-")], ["Artikel", E(d.artikel || "-")],
    ["No SO", E(d.noSO || "-")], ["Status PO", E(d.status || "-") + (d.tuntas ? ' <small>(terkirim penuh)</small>' : '')],
    ["Rantai", status]
  ].map(function (x) { return '<div><span>' + x[0] + '</span><b>' + x[1] + '</b></div>'; }).join("") + '</div>';

  // ---------- 1. rantai ----------
  const tandaTahap = {};   // tahap -> tingkat terburuk (bukan info)
  temuan.forEach(function (t) {
    const th = RJD_LP_TAHAP_TEMUAN[t.jenis];
    if (!th || t.tingkat === "info") return;
    if (!tandaTahap[th] || URUT_TINGKAT[t.tingkat] < URUT_TINGKAT[tandaTahap[th]]) tandaTahap[th] = t.tingkat;
  });
  const KARTU = ["order", "potong", "hasilPotong", "dibagi", "setor", "lolos", "packing", "kirim", "terima", "tagih"].filter(function (t) { return t === "order" || ada[t]; });
  // 12 Des 2026 (Femri, MCONX A32: "rantai kuantitas dibaca dalam set"; butuh gs set-tampil.js): d.set dari server -- set = jumlah
  // TERKECIL antaranggota per warna per size, pcs = set x anggota + "tanpa pasangan". Dipakai HANYA kalau SELURUH order PO ada di
  // dalam set (semuaDalamSet); PO yang sebagian set tetap pcs. Tanpa d.set (gs lama / PO tanpa set) = bentuk lama, byte demi byte.
  const st = d.set && d.set.semuaDalamSet ? d.set : null;
  const sT = st ? (st.total || {}) : null, sL = st ? (st.lepas || {}) : {};
  const setAda = function (t) { return !!st && sT[t] !== undefined && sT[t] !== null; };
  const namaTahap = {}; RJD_LP_TAHAP.forEach(function (x) { namaTahap[x[0]] = x; });
  const kartu = KARTU.map(function (t, i) {
    const sebelum = i ? KARTU[i - 1] : null;
    // selisih antartahap dalam SET hanya kalau KEDUA tahap punya angka set (packing / hasil potong tidak dihitung set oleh server)
    const pakaiSet = setAda(t) && (!sebelum || setAda(sebelum));
    const beda = sebelum ? (pakaiSet ? (sT[t] || 0) - (sT[sebelum] || 0) : (tot[t] || 0) - (tot[sebelum] || 0)) : null;
    const tk = tandaTahap[t];
    const ketSet = setAda(t) ? '<div class="rlp-set-pcs">' + A(tot[t]) + ' pcs' + (t === "order" && st.anggotaPerSet ? ' &#183; ' + st.anggotaPerSet + ' style per set' : '') + '</div>' +
      (sL[t] ? '<div class="rlp-set-lepas">' + A(sL[t]) + ' pcs tanpa pasangan</div>' : '') : '';
    return '<div class="rlp-kartu' + (tk ? ' rlp-' + tk : '') + '" data-tahap="' + t + '"><div class="lbl">' + E(namaTahap[t][1]) + '</div>' +
      '<div class="nilai">' + (setAda(t) ? A(sT[t]) + ' <small>set</small>' : A(tot[t]) + ' <small>pcs</small>') + '</div>' + ketSet + '<div class="sub">' + E(namaTahap[t][2]) + '</div>' +
      (beda === null ? '' : '<div class="rlp-beda">' + (beda ? rjdLpTanda_(beda) + (pakaiSet ? ' set' : '') + ' dari tahap sebelumnya' : 'sama dengan tahap sebelumnya') + '</div>') + '</div>';
  }).join("");
  const ketSetRantai = st ? '<p class="rlp-catatan rlp-set-ket"><b>Dihitung dalam set.</b> ' + (st.daftar || []).map(function (S) {
      return '1 set ' + E(S.nama || "") + ' = ' + (S.anggota || []).map(E).join(" + "); }).join("; ") +
    '. Set = jumlah terkecil antaranggota per size &#8212; satu style tanpa pasangannya bukan set. Angka pcs di bawahnya = semua style dijumlah.</p>'
    : (d.setGalat ? '<p class="rlp-catatan rlp-set-galat">' + E(d.setGalat) + ' &#8212; laporan ini ditampilkan per potong.</p>' : '');
  const rantai = '<div class="rlp-rantai">' + kartu + '</div>' + ketSetRantai +
    '<p class="rlp-catatan">Tiap tahap seharusnya sama dengan tahap sebelumnya, kecuali potong (allowance) dan yang tercatat keluar, afkir, atau masih berjalan. ' +
    'Kartu bertanda = ada temuan di tahap itu.</p>';

  // ---------- 2. per size ----------
  const tandaSel = {};   // "tahap|baris|size" -> {tingkat, n}
  temuan.forEach(function (t) {
    const th = RJD_LP_TAHAP_TEMUAN[t.jenis];
    if (!th || t.tingkat === "info") return;
    (t.sel || []).forEach(function (c) { tandaSel[th + "|" + c.baris + "|" + c.size] = { tingkat: t.tingkat, n: (RJD_LP_ARAH[t.jenis] || 1) * c.n }; });
  });
  const kepalaSz = '<tr><th>Tahap</th>' + sz.map(function (s) { return '<th class="num">' + E(s) + '</th>'; }).join("") + '<th class="num">Total</th></tr>';
  const jumlah = function (o) { return Object.keys(o || {}).reduce(function (a, k) { return a + (Number(o[k]) || 0); }, 0); };
  const tabelBaris = baris.map(function (b) {
    const n = b.nilai || {};
    const isiBaris = RJD_LP_TAHAP.filter(function (x) { return x[0] === "order" || (ada[x[0]] && n[x[0]]) || (ada[x[0]] && x[0] !== "keluar" && x[0] !== "kembali"); })
      .map(function (x) {
        const v = n[x[0]] || {};
        return '<tr class="' + (x[0] === "kembali" ? 'rlp-redup' : '') + '"><td><b>' + E(x[1]) + '</b><div class="rlp-kecil">' + E(x[2]) + '</div></td>' +
          sz.map(function (s) {
            const tn = tandaSel[x[0] + "|" + b.label + "|" + s];
            return '<td class="num' + (tn ? ' rlp-sel-' + tn.tingkat : (x[0] === "order" ? ' rlp-redup' : '')) + '"' + (tn ? ' title="' + E(RJD_LP_TINGKAT[tn.tingkat]) + '"' : '') + '>' +
              A(v[s]) + (tn ? '<span>' + rjdLpTanda_(tn.n) + '</span>' : '') + '</td>';
          }).join("") + '<td class="num"><b>' + A(jumlah(v)) + '</b></td></tr>';
      }).join("");
    const divisi = Object.keys(n).filter(function (k) { return k.indexOf("dr:") === 0; });
    const barisDr = divisi.length ? '<tr class="rlp-subkepala"><td colspan="' + (sz.length + 2) + '">Daily report: pencatatan operator di proses terakhir tiap divisi, bukan hitungan barang</td></tr>' +
      divisi.map(function (k) {
        const v = n[k] || {}, ref = n[k === "dr:Sewing" ? "setor" : "lolos"] || {};
        return '<tr class="rlp-baris-info"><td><b>Daily report ' + E(k.slice(3)) + '</b></td>' + sz.map(function (s) {
          return '<td class="num' + ((v[s] || 0) !== (ref[s] || 0) && (k === "dr:Sewing" || k === "dr:Finishing") ? ' rlp-sel-info' : '') + '">' + A(v[s]) + '</td>';
        }).join("") + '<td class="num">' + A(jumlah(v)) + '</td></tr>';
      }).join("") : '';
    return '<h3 class="rlp-sub">' + E(b.label) + '</h3><div class="rlp-gulir"><table class="rlp-tabel rlp-matriks"><thead>' + kepalaSz + '</thead><tbody>' + isiBaris + barisDr + '</tbody></table></div>';
  }).join("");
  // dalam SET: satu tabel per baris warna set di ATAS; tabel per style (pcs) dilipat di bawahnya -- terbuka sendiri kalau ada yang
  // tanpa pasangan (di situlah style mana yang kurang terlihat) dan di cetakan.
  const adaLepas = st && Object.keys(sL).some(function (t) { return sL[t]; });
  const tabelSet = !st ? '' : (st.daftar || []).map(function (S) {
    return (S.warna || []).map(function (W) {
      const anggota = baris.filter(function (b) { return (W.baris || []).indexOf(b.label) !== -1; });
      const isi = RJD_LP_TAHAP.filter(function (x) { return (st.tahap || []).indexOf(x[0]) !== -1 && (x[0] === "order" || ada[x[0]]); }).map(function (x) {
        const v = (W.nilai || {})[x[0]] || {};
        return '<tr><td><b>' + E(x[1]) + '</b><div class="rlp-kecil">' + E(x[2]) + '</div></td>' + sz.map(function (s) {
          // tanda sel: tingkat TERBURUK antaranggota, selisihnya yang terbesar (anggota seimbang = sama persis dengan tabel per style)
          let tn = null;
          anggota.forEach(function (b) { const c = tandaSel[x[0] + "|" + b.label + "|" + s];
            if (c && (!tn || URUT_TINGKAT[c.tingkat] < URUT_TINGKAT[tn.tingkat] || (c.tingkat === tn.tingkat && Math.abs(c.n) > Math.abs(tn.n)))) tn = c; });
          return '<td class="num' + (tn ? ' rlp-sel-' + tn.tingkat : (x[0] === "order" ? ' rlp-redup' : '')) + '"' + (tn ? ' title="' + E(RJD_LP_TINGKAT[tn.tingkat]) + '"' : '') + '>' +
            A(v[s]) + (tn ? '<span>' + rjdLpTanda_(tn.n) + '</span>' : '') + '</td>';
        }).join("") + '<td class="num"><b>' + A(jumlah(v)) + '</b></td></tr>';
      }).join("");
      return '<h3 class="rlp-sub rlp-set-judul">' + E(W.label || S.nama || "Set") + ' <small>= ' + (S.anggota || []).map(E).join(" + ") + '</small></h3>' +
        ((W.anggotaKurang || []).length ? '<p class="rlp-catatan rlp-set-lepas">Warna ini tidak dimiliki ' + W.anggotaKurang.map(E).join(", ") + ' &#8212; dihitung 0 set.</p>' : '') +
        '<div class="rlp-gulir"><table class="rlp-tabel rlp-matriks rlp-set-tabel"><thead>' + kepalaSz + '</thead><tbody>' + isi + '</tbody></table></div>';
    }).join("");
  }).join("");
  const tabelBarisSet = !st ? tabelBaris : tabelSet +
    '<details class="rlp-set-rinci"' + ((opsi && opsi.cetak) || adaLepas ? ' open' : '') + '><summary>Rincian per style (pcs): ' + baris.map(function (b) { return E(b.label); }).join(" &#183; ") + '</summary>' + tabelBaris + '</details>';
  const perSize = (tabelBarisSet || '<p class="rlp-kosong">Belum ada catatan produksi untuk PO ini.</p>') +
    '<p class="rlp-catatan"><span class="rlp-kotak rlp-sel-merah"></span> harus diperbaiki &#183; <span class="rlp-kotak rlp-sel-kuning"></span> perlu ditelusuri &#183; ' +
    '<span class="rlp-kotak rlp-sel-proses"></span> masih berjalan. Angka kecil = selisihnya terhadap tahap sebelumnya.</p>';

  // ---------- 3. temuan ----------
  const kartuTemuan = function (t, i) {
    const sel = (t.sel || []).map(function (c) { return E(c.baris) + ' ' + E(c.size) + ' <b>' + (t.jenis === "catatanPotongBeda" ? rjdLpTanda_(c.n) : A(c.n)) + '</b>' +
      (c.line && c.line.length ? ' (' + c.line.map(E).join(", ") + ')' : ''); }).join(" &#183; ");
    return '<div class="rlp-temuan rlp-' + t.tingkat + '" data-jenis="' + E(t.jenis) + '"><div class="rlp-temuan-judul"><span class="rlp-no">' + (i + 1) + '</span>' + E(t.judul) +
      ' <span class="rlp-temuan-n">' + A(t.total) + ' ' + E(t.satuan || "pcs") + '</span> <span class="rlp-tingkat">' + E(RJD_LP_TINGKAT[t.tingkat]) + '</span></div>' +
      '<div class="rlp-temuan-sel">' + sel + (t.catatan ? ' &#8212; ' + E(t.catatan) : '') + '</div>' +
      (RJD_LP_TINDAK[t.jenis] && t.tingkat !== "proses" ? '<div class="rlp-temuan-tindak"><b>Tindak lanjut:</b> ' + E(RJD_LP_TINDAK[t.jenis]) + '</div>' : '') + '</div>';
  };
  const pokok = temuan.filter(function (t) { return t.tingkat !== "info"; }), info = temuan.filter(function (t) { return t.tingkat === "info"; });
  const blokTemuan = (pokok.length ? pokok.map(kartuTemuan).join("") : '<p class="rlp-ok">Tidak ada selisih yang perlu ditindaklanjuti.</p>') +
    (info.length ? '<details class="rlp-info"' + (opsi && opsi.cetak ? ' open' : '') + '><summary>Keterangan lain (' + info.length + '): bukan selisih barang</summary>' +
      info.map(function (t, i) { return kartuTemuan(t, pokok.length + i); }).join("") + '</details>' : '') +
    '<p class="rlp-catatan">Peringatan, bukan pemblokir: pekerjaan dan PO tetap bisa berjalan; selisih tetap terlihat di laporan dan di Daftar Selisih sampai catatannya dibetulkan.</p>';

  // ---------- 4. sewing per line ----------
  const lines = d.line || [];
  const blokLine = lines.length ? '<div class="rlp-gulir"><table class="rlp-tabel"><thead><tr><th>Line</th><th>Dibagi per size</th><th class="num">Dibagi</th>' +
    '<th class="num">Disetor</th><th class="num">Dikembalikan</th><th class="num">Di tangan</th><th class="num">Lolos QC</th></tr></thead><tbody>' +
    lines.map(function (l) {
      const rinci = (l.perSize || []).filter(function (x) { return x.dibagi; }).map(function (x) { return (baris.length > 1 ? E(x.baris) + ' ' : '') + E(x.size) + ' ' + A(x.dibagi); }).join(" &#183; ");
      return '<tr><td><b>' + E(l.idLine) + '</b><div class="rlp-kecil">' + E(l.namaLine || "") + '</div></td><td>' + (rinci || "-") + '</td><td class="num">' + A(l.dibagi) + '</td>' +
        '<td class="num">' + A(l.setor) + '</td><td class="num">' + A(l.kembali) + '</td><td class="num' + (l.diTangan ? ' rlp-sel-' + (d.tuntas ? 'kuning' : 'proses') : '') + '">' + A(l.diTangan) + '</td>' +
        '<td class="num">' + A(l.lolosQC) + '</td></tr>';
    }).join("") + '</tbody></table></div><p class="rlp-catatan">Dibagi = neto (pengembalian sudah dikurangkan); di tangan = dibagi &#8722; disetor.</p>'
    : '<p class="rlp-kosong">Belum ada pembagian ke line.</p>';

  // ---------- 5. QC ----------
  const qc = d.qc || {};
  const blokQC = '<div class="rlp-gulir"><table class="rlp-tabel"><thead><tr><th>Tahap QC</th><th class="num">Sesi</th><th class="num">Diperiksa</th><th class="num">Lolos</th>' +
    '<th class="num">Diperbaiki</th><th class="num">Afkir</th><th class="num">Ditahan</th></tr></thead><tbody>' +
    ["Potong", "Jahit", "Finishing"].concat(Object.keys(qc).filter(function (t) { return ["Potong", "Jahit", "Finishing"].indexOf(t) === -1; })).map(function (t) {
      const q = qc[t];
      if (!q) return '<tr class="rlp-baris-info"><td><b>' + E(t) + '</b></td><td colspan="6" class="rlp-redup">tidak ada sesi QC tercatat</td></tr>';
      return '<tr><td><b>' + E(t) + '</b></td><td class="num">' + A(q.sesi) + '</td><td class="num">' + A(q.diperiksa) + '</td><td class="num">' + A(q.lolos) + '</td>' +
        '<td class="num">' + A(q.diperbaiki) + '</td><td class="num">' + A(q.afkir) + '</td><td class="num">' + A(q.ditahan) + '</td></tr>';
    }).join("") + '</tbody></table></div>';

  // ---------- 6. kirim & tagih ----------
  const kirim = d.kirim || [];
  // surat jalan / invoice dalam SET (st.kirim / st.invoice dari server): "N set" + pcs tanpa pasangan kalau ada
  const setDok = function (peta, id) { const x = (peta || {})[id]; return x ? '<div class="rlp-kecil rlp-set-sj">' + A(x.set) + ' set' + (x.lepas ? ' + ' + A(x.lepas) + ' pcs tanpa pasangan' : '') + '</div>' : ''; };
  const ambilSz = function (daftar, label, s) { return (daftar || []).filter(function (x) { return x.baris === label && x.size === s; }).reduce(function (a, x) { return a + x.n; }, 0); };
  const blokKirim = (kirim.length ? '<div class="rlp-gulir"><table class="rlp-tabel"><thead><tr><th>Surat jalan</th><th>Tanggal</th>' + (baris.length > 1 ? '<th>Warna</th>' : '') +
    sz.map(function (s) { return '<th class="num">' + E(s) + '</th>'; }).join("") + '<th class="num">Total</th></tr></thead><tbody>' +
    kirim.map(function (p) {
      return baris.filter(function (b) { return sz.some(function (s) { return ambilSz(p.perSize, b.label, s); }); }).map(function (b, j) {
        return '<tr><td>' + (j ? '' : '<b>' + E(p.idPengiriman) + '</b>' + setDok((st || {}).kirim, p.idPengiriman)) + '</td><td>' + (j ? '' : rjdLpTgl_(p.tanggal)) + '</td>' + (baris.length > 1 ? '<td>' + E(b.label) + '</td>' : '') +
          sz.map(function (s) { return '<td class="num">' + A(ambilSz(p.perSize, b.label, s)) + '</td>'; }).join("") +
          '<td class="num"><b>' + A(sz.reduce(function (a, s) { return a + ambilSz(p.perSize, b.label, s); }, 0)) + '</b></td></tr>';
      }).join("");
    }).join("") +
    baris.map(function (b) {
      const lol = (b.nilai || {}).lolos || {}, kir = (b.nilai || {}).kirim || {};
      if (!ada.lolos) return '';
      return '<tr class="rlp-kaki"><td>Sisa siap kirim</td><td class="rlp-kecil">lolos QC &#8722; terkirim</td>' + (baris.length > 1 ? '<td>' + E(b.label) + '</td>' : '') +
        sz.map(function (s) { const x = (lol[s] || 0) - (kir[s] || 0); return '<td class="num' + (x ? ' rlp-sel-' + (d.tuntas ? 'kuning' : 'proses') : '') + '">' + A(x) + '</td>'; }).join("") +
        '<td class="num">' + A(jumlah(lol) - jumlah(kir)) + '</td></tr>';
    }).join("") + '</tbody></table></div>' : '<p class="rlp-kosong">Belum ada surat jalan.</p>') +
    '<p class="rlp-catatan">Invoice: ' + ((d.invoice || []).length ? d.invoice.map(function (v) { const x = st && (st.invoice || {})[v.idInvoice];
      return E(v.idInvoice) + ' ' + (x ? A(x.set) + ' set (' + A(v.total) + ' pcs' + (x.lepas ? ', ' + A(x.lepas) + ' tanpa pasangan' : '') + ')' : A(v.total) + ' pcs'); }).join(" &#183; ") : 'belum ada') +
    '. Terkirim ' + (setAda("kirim") && setAda("order") ? A(sT.kirim) + ' dari order ' + A(sT.order) + ' set (' + A(tot.kirim) + ' dari ' + A(tot.order) + ' pcs)' : A(tot.kirim) + ' dari order ' + A(tot.order) + ' pcs') + '.</p>' + rjdLpPackingHtml_(d);

  // ---------- 7. daily report & waktu ----------
  const dr = d.dailyReport || [], w = d.waktu || {};
  const blokWaktu = '<div class="rlp-waktu">' + [
    ["Pesanan", rjdLpTgl_(d.tanggalPesanan)], ["Potong (gelaran)", rjdLpRentang_(w.potong)], ["Bagi ke line", rjdLpRentang_(w.dibagi)],
    ["Setor sewing", rjdLpRentang_(w.setor)], ["QC finishing", rjdLpRentang_(w.qc)], ["Kirim", rjdLpRentang_(w.kirim)]
  ].concat(w.terima ? [["Diterima", rjdLpRentang_(w.terima)]] : []).concat([["Deadline", rjdLpTgl_(d.deadline)]]).map(function (x) { return '<div><span>' + x[0] + '</span><b>' + x[1] + '</b></div>'; }).join("") + '</div>' +
    (dr.length ? '<p class="rlp-catatan">Daily report: ' + dr.map(function (x) { return E(x.divisi) + ' proses #' + x.nomor + ' ' + E(x.proses) + ' = ' + A(x.total) + ' pcs (' + rjdLpRentang_(x) + ')'; }).join(" &#183; ") + '.</p>' : '');

  const blok = function (no, judul, isi) { return '<div class="rlp-blok"><h2>' + no + '. ' + judul + '</h2>' + isi + '</div>'; };
  return '<div class="rlp">' + meta +
    blok(1, "Rantai kuantitas", rantai) + blok(2, "Per size, per tahap", perSize) + blok(3, "Selisih &amp; tindak lanjut", blokTemuan) +
    blok(4, "Sewing per line", blokLine) + blok(5, "Mutu (QC)", blokQC) + blok(6, "Pengiriman &amp; penagihan", blokKirim) + blok(7, "Waktu", blokWaktu) +
    '<p class="rlp-kaki-dok">Dihitung ' + E(d.dihitungPada || "") + ' oleh ' + E(d.dicetakOleh || "") +
    (d.ms ? ' dalam ' + (Math.round(d.ms / 100) / 10).toString().replace(".", ",") + ' detik' : '') + '.</p></div>';
}

/**
 * 1G (SPEC-PACKING v0.5 §5.7, butuh gs >= rilis 1F): plastik GABUNG set = SATU ID Plastik dengan beberapa baris isi (satu per anggota set,
 * bungkus "gabung"). Layar packing (simpro-spk.js) dan dokumen cetak (simpro-cetak.js) bekerja per PLASTIK: baris gabung ber-ID sama
 * dilipat jadi satu unit { ..baris pertama, gabung: true, anggota: [baris..], pcs, kunciIsi } dengan qty = jumlah SET di plastik itu.
 * Baris BUKAN gabung dikembalikan apa adanya (objek yang sama), jadi PO tanpa plastik gabung = keluaran identik dengan sebelum 1G.
 * Ringkasan per item/size/status SENGAJA tetap membaca baris (pcs per style), bukan unit.
 */
function rjdKmsUnitPlastik_(plastik) {
  const hasil = [], per = {};
  (plastik || []).forEach(function (x) {
    if (!x || x.bungkus !== "gabung") { hasil.push(x); return; }
    const u = per[x.idPlastik];
    if (u) { u.anggota.push(x); u.pcs += Number(x.qty) || 0; return; }
    const b = Object.assign({}, x, { gabung: true, anggota: [x], pcs: Number(x.qty) || 0 });
    per[x.idPlastik] = b; hasil.push(b);
  });
  hasil.forEach(function (u) { if (u && u.gabung) u.kunciIsi = u.anggota.map(function (a) { return a.idDetailOrder; }).join("+"); });
  return hasil;
}
/** Warna · size satu plastik gabung: satu nilai bila semua anggota sama, selain itu per anggota (dipisah " / "). */
function rjdKmsWarnaSizeGabung_(u) {
  const w = (u.anggota || []).map(function (a) { return [a.warna, a.size].filter(Boolean).join(" · "); });
  return w.every(function (x) { return x === w[0]; }) ? (w[0] || "") : w.join(" / ");
}


/* ============================================================================================================================
 * v493 -- ANIMASI MASUK BERSAMA (aturan & alasannya di simpro-global.css, blok v493).
 * rjdMasuk_(akar, peta): peta = { kartu, blok, baris } berisi selektor CSS. Tiap elemen yang cocok DI DALAM akar (dan akar sendiri bila
 * cocok) diberi atribut data-rjd-masuk + tunda bertahap, lalu atributnya dicabut sesudah selesai. Dipanggil halaman SESUDAH menggambar, hanya
 * pada saat halaman / tab dibuka atau data dimuat.
 *   - Tunda baris dihitung PER TABEL (urutan di dalam induknya), kartu & blok per panggilan; semuanya berplafon supaya tabel panjang
 *     tidak menunggu: baris ke-9 dst. masuk bersama (0,32 dtk), sama dengan tabel Laporan SPT.
 *   - Atribut WAJIB dicabut: elemen yang disembunyikan lalu ditampilkan lagi (ganti tab = display none) mengulang animasi CSS-nya
 *     sendiri, jadi atribut yang tertinggal membuat tab lama "masuk lagi" tanpa diminta, dan hanya separuh isinya (yang belum digambar ulang).
 *   - Panggilan kedua pada elemen yang sama (snapshot lalu data segar) memulai lagi dari awal; pencabutan milik panggilan lama dikenali
 *     dari nomor urutnya dan tidak menyentuh panggilan baru.
 * Mengembalikan jumlah elemen yang dianimasikan (0 = tidak ada yang cocok; dipakai harness).
 * ============================================================================================================================ */
var RJD_MASUK_URUT = 0;
var RJD_MASUK_JENIS = [["kartu", 0.07, 6], ["blok", 0.06, 5], ["baris", 0.04, 8]];
function rjdMasuk_(akar, peta) {
  // v494 -- akar boleh LARIK: tunda kartu & blok bertahap LINTAS akar (halaman yang bagiannya tersebar di beberapa wadah, mis. Kas).
  var akarSemua = (Array.isArray(akar) ? akar : [akar]).filter(function (a) { return a && typeof a.querySelectorAll === "function"; });
  if (!akarSemua.length || !peta) return 0;
  var urut = ++RJD_MASUK_URUT, kena = [];
  RJD_MASUK_JENIS.forEach(function (j) {
    var sel = peta[j[0]]; if (!sel && peta.akar !== j[0]) return;
    var daftar = [];
    // v495 -- peta.akar = "blok" | "kartu": tiap AKAR sendiri dianimasikan sebagai jenis itu (halaman yang bloknya tidak punya kelas bersama,
    // mis. Produksi: anak langsung panel). Selektor jenis yang sama tetap dicari di dalamnya.
    if (peta.akar === j[0]) Array.prototype.push.apply(daftar, akarSemua);
    if (!sel) { /* hanya akar */ } else
    akarSemua.forEach(function (a) {
      if (typeof a.matches === "function" && a.matches(sel)) daftar.push(a);
      Array.prototype.push.apply(daftar, Array.prototype.slice.call(a.querySelectorAll(sel)));
    });
    var hitung = new Map();
    daftar.forEach(function (el) {
      var induk = j[0] === "baris" ? el.parentNode : akarSemua, n = hitung.get(induk) || 0;
      hitung.set(induk, n + 1);
      kena.push([el, j[0], (Math.min(n, j[2]) * j[1]).toFixed(2) + "s"]);
    });
  });
  if (!kena.length) return 0;
  kena.forEach(function (k) { k[0].removeAttribute("data-rjd-masuk"); });
  void akarSemua[0].offsetWidth;   // satu kali hitung ulang: tanpa ini atribut yang dicabut lalu dipasang lagi tidak memulai animasinya dari awal
  kena.forEach(function (k) { k[0].setAttribute("data-rjd-masuk", k[1]); k[0].style.animationDelay = k[2]; k[0].__rjdMasuk = urut; });
  setTimeout(function () {
    kena.forEach(function (k) { if (k[0].__rjdMasuk !== urut) return; k[0].removeAttribute("data-rjd-masuk"); k[0].style.animationDelay = ""; if (!k[0].getAttribute("style")) k[0].removeAttribute("style"); });   // v495: style="" kosong tidak ditinggalkan
  }, 1600);
  return kena.length;
}

/* ============================================================
 * PENCARIAN TUJUAN -- tombol "Cari" di kepala halaman + Ctrl+K (permintaan Femri 12 Des 2026).
 *
 * SIMPRO sudah 16 halaman dengan tab, subtab dan kartu di dalamnya; orang harus MENGINGAT di halaman dan tab mana sebuah
 * pekerjaan tinggal. Kotak ini menjawab "di mana X?": ketik topik (kasbon, opname, slip gaji, surat jalan) -> daftar TUJUAN
 * (mis. "Upah Borongan > Slip gaji") -> pilih -> halaman itu terbuka LANGSUNG di tab/kartu yang dimaksud. Kotak kosong
 * menampilkan yang DISEMATKAN, lima yang TERAKHIR DIBUKA (lewat kotak ini maupun klik tab biasa), lalu daftar halaman.
 *
 * Daftar di bawah hanya mengenal TEMPAT. DATA (nomor PO, invoice, surat jalan, klien) dicari di kotak yang sama lewat blok PENCARIAN DATA.
 * Tempat yang baru berarti sesudah sebuah PO / klien dipilih tidak didaftarkan di sini -- membukanya tanpa PO = layar kosong -- melainkan di
 * RJD_CARI_TEMPAT, dan ditawarkan sesudah order atau kliennya dipilih.
 *
 * CARA KERJA
 *  - RJD_CARI_TUJUAN = daftar [id, path, label, kata kunci, langkah, syarat]. Langkah: ["f", namaFungsi, argumen...] memanggil
 *    fungsi GLOBAL halaman itu (pengganti tab yang sama dengan yang dipanggil tombolnya -- bukan tiruan), ["g", selektor]
 *    menggulir ke elemen, ["k", selektor] mengekliknya. "g" dan "k" MENUNGGU elemennya ada (kartu yang dimuat malas).
 *    ["t", namaFungsi, argumen...] = pembuka data: dipanggil berulang sampai mengembalikan true, teks = sebab tidak bisa dibuka.
 *  - Langkah baru dijalankan sesudah halaman SIAP (RJD_CARI_SIAP per path). Tanpa itu pendaratan halaman menimpa tab yang baru
 *    dibuka (produksi: SP_SUDAH_MENDARAT) atau pengganti tabnya diam-diam menolak (kas: ksTabBoleh_ membaca KS_DATA).
 *    KS_DATA dkk. adalah let tingkat atas -- BUKAN properti window; dibaca dengan nama polos di balik typeof.
 *  - Tujuan di halaman LAIN: id-nya dititipkan di sessionStorage, halaman dibuka, dan saat dimuat titipannya dijalankan.
 *    Titipan berumur pendek dan dihapus SEBELUM dijalankan (muat ulang tidak mengulanginya).
 *  - Menunggu selalu berbatas waktu, dan habisnya waktu DIKATAKAN (kabar di bawah layar), bukan diam.
 *  - Disaring peran dari penanda yang sudah dipasang rjdPasangMenuPeran_ di body (data-peran / data-area / data-bagian) --
 *    sumber yang sama dengan menu, jadi kotak ini tidak pernah menawarkan tujuan yang menunya sendiri sembunyikan. Klien dan
 *    pengunjung (data-peran "publik" atau belum ada) tidak mendapat tombol maupun pintasan. Sebelum server menjawab dipakai peran yang
 *    diingat browser (body[data-cari-awal]), supaya tombolnya muncul bersama halamannya; sesudah Keluar ia hilang (body[data-cari-keluar]).
 *  - Tombol disisipkan JS tepat sebelum details.rjd-menu (satu-satunya elemen yang seragam di semua kepala halaman), jadi
 *    TANPA tempel template. Tampilnya digerbangi penanda peran sendiri, BUKAN gerbang hamburger di skin template.
 *  - Escape ditelan (capture + stopPropagation) selama kotak terbuka, supaya tidak ikut menutup modal / mode fokus di bawahnya.
 *
 * PENJAGA: uji/jalan212.py membuka SETIAP tujuan di halaman berdata dan mencocokkan tab yang terbuka serta tulisan di tombolnya
 * dengan label di sini -- jadi tab yang dipindah atau diganti namanya memerahkan gerbang, bukan meninggalkan tautan mati.
 * Menambah tab/kartu baru = tambah satu baris di RJD_CARI_TUJUAN (tab utama halaman baru: juga RJD_CARI_SIAP dan RJD_CARI_KINI;
 * tab yang isinya per PO: juga RJD_CARI_TEMPAT).
 * ============================================================ */
var RJD_CARI_TUJUAN = [
  ["hal-beranda", "/", "Beranda", "home, awal", []],
  ["hal-dashboard", "/p/dashboard.html", "Dashboard", "operasional, ringkasan, kondisi hari ini", []],
  ["hal-orderlist", "/p/order-list.html", "Orderan", "daftar po, purchase order, edit po, proforma, ubah po, ubah order, po, harga po, status po, tandai selesai, cetak proforma, ubah deadline", []],
  ["hal-produksi", "/p/produksi.html", "Produksi", "lantai produksi, spk", []],
  ["hal-cutting", "/p/cutting.html", "Cutting per roll", "gelaran, neraca kain, sisa roll, koreksi cutting, sisa kain, isi per roll, ukur sisa, tempel excel", []],
  ["hal-jadwal", "/p/jadwal.html", "Jadwal Produksi", "matriks, kalender, rencana, kapasitas line, beban line", []],
  ["hal-pengiriman", "/p/pengiriman.html", "Pengiriman", "surat jalan, kirim, sj, packing list", []],
  ["hal-invoice", "/p/invoice.html", "Invoice", "tagihan, piutang, pembayaran, faktur", []],
  ["hal-kas", "/p/kas.html", "Buku Kas", "bank, saldo, transaksi, uang, keuangan", []],
  ["hal-omset", "/p/laporan-omset.html", "Laporan SPT", "omset, pajak, pph, spt tahunan", []],
  ["hal-sop", "/p/sop.html", "SOP Produksi", "panduan, alur kerja, aturan, bantuan", []],
  ["hal-upah", "/p/upah.html", "Upah Borongan", "gaji, gajian, slip, penggajian, payroll", []],
  ["hal-kalkulator", "/p/kalkulator-harga.html", "Kalkulator Harga", "harga jual, hpp, penawaran", []],
  ["hal-order", "/p/order.html", "Form Order", "order baru, ajukan order", []],
  ["hal-tracking", "/p/tracking.html", "Portal Klien", "tracking, lacak pesanan", []],
  ["produksi-kerja", "/p/produksi.html", "Produksi \u203A Pekerjaan", "antrean, menunggu dikerjakan, tugas, belum dikerjakan", [["f", "spSwitchTab", "pdkerja"]]],
  ["produksi-order", "/p/produksi.html", "Produksi \u203A Order", "perjalanan order, progres PO, sampai mana", [["f", "spSwitchTab", "pdorder"]]],
  ["produksi-menu", "/p/produksi.html", "Produksi \u203A Semua menu", "semua fase, semua subtab", [["f", "spSwitchTab", "pdmenu"]]],
  ["produksi-sop-tab", "/p/produksi.html", "Produksi \u203A SOP", "panduan kerja, alur, aturan tahap, skenario", [["f", "spSwitchTab", "sop"]]],
  ["produksi-orderan-ordermasuk", "/p/produksi.html", "Produksi \u203A Orderan \u203A Orderan Masuk", "order masuk, pengajuan klien, setujui order, approve, proofing, tolak order, po baru, buat po", [["f", "spSwitchTab", "ordermasuk"]], {"a": "order"}],
  ["produksi-orderan-tab", "/p/produksi.html", "Produksi \u203A Orderan \u203A Orderan Berjalan", "daftar po, po aktif, deadline, pilih po, po", [["f", "spSwitchTab", "orderan"]]],
  ["produksi-orderan-detailorder", "/p/produksi.html", "Produksi \u203A Orderan \u203A Detail Order", "spk, rincian po, size, warna, artikel, po", [["f", "spSwitchTab", "detailorder"]]],
  ["produksi-polamarker-pola", "/p/produksi.html", "Produksi \u203A Pola & Marker \u203A Pola", "pecah pola, durasi pola, layout marker", [["f", "spSwitchTab", "pola"]]],
  ["produksi-polamarker-marker", "/p/produksi.html", "Produksi \u203A Pola & Marker \u203A Marker", "panjang marker, kode marker, susunan size, plt", [["f", "spSwitchTab", "marker"]]],
  ["produksi-sampel-tab", "/p/produksi.html", "Produksi \u203A Sampel \u203A Sampel", "contoh, sample, durasi sampel", [["f", "spSwitchTab", "sampel"]]],
  ["produksi-sampel-approval", "/p/produksi.html", "Produksi \u203A Sampel \u203A Approval", "persetujuan sampel, acc klien", [["f", "spSwitchTab", "approval"]]],
  ["produksi-cutting-gelar", "/p/produksi.html", "Produksi \u203A Cutting \u203A Gelaran", "gelar kain, lapis, roll kain, re-cut, panel klien, rekap kain", [["f", "spSwitchTab", "gelar"]]],
  ["produksi-cutting-tab", "/p/produksi.html", "Produksi \u203A Cutting \u203A Hasil Potong", "overcut, catat hasil potong, hasil cutting", [["f", "spSwitchTab", "cutting"]]],
  ["produksi-cutting-qcpot", "/p/produksi.html", "Produksi \u203A Cutting \u203A QC Potong", "cacat potong, inspeksi potong", [["f", "spSwitchTab", "qcpot"]]],
  ["produksi-loading-bagi", "/p/produksi.html", "Produksi \u203A Loading \u203A Bagi ke Line", "distribusi, jatah line, pembagian", [["f", "spSwitchTab", "bagi"]]],
  ["produksi-loading-keluar", "/p/produksi.html", "Produksi \u203A Loading \u203A Potongan Keluar", "keluar ke klien, lepas potongan", [["f", "spSwitchTab", "keluar"]]],
  ["produksi-loading-siapkan", "/p/produksi.html", "Produksi \u203A Loading \u203A Siapkan Potongan", "tandai sudah disiapkan, batch loading", [["f", "spSwitchTab", "siapkan"]]],
  ["produksi-loading-spkrekap", "/p/produksi.html", "Produksi \u203A Loading \u203A SPK & Rekap", "rekap line, cetak spk", [["f", "spSwitchTab", "spkrekap"]]],
  ["produksi-sewing-konfpot", "/p/produksi.html", "Produksi \u203A Sewing \u203A Konfirmasi Potongan", "terima potongan, serah terima, selisih", [["f", "spSwitchTab", "konfpot"]]],
  ["produksi-sewing-qcjahit", "/p/produksi.html", "Produksi \u203A Sewing \u203A QC Jahit", "cacat jahit, inspeksi jahit", [["f", "spSwitchTab", "qcjahit"]]],
  ["produksi-sewing-setor", "/p/produksi.html", "Produksi \u203A Sewing \u203A Setoran ke Finishing", "setor ke finishing, hasil jahit, pengembalian, kembalikan potongan, dikembalikan", [["f", "spSwitchTab", "setor"]]],
  ["produksi-finishing-konfset", "/p/produksi.html", "Produksi \u203A Finishing \u203A Konfirmasi Setoran", "terima setoran, serah terima finishing", [["f", "spSwitchTab", "konfset"]]],
  ["produksi-finishing-qc", "/p/produksi.html", "Produksi \u203A Finishing \u203A QC Finishing", "inspeksi, lolos qc, ditahan, cacat, noda, reject, barang cacat", [["f", "spSwitchTab", "qc"]]],
  ["produksi-finishing-btj", "/p/produksi.html", "Produksi \u203A Finishing \u203A BTJ", "barang tidak jadi, barang gagal, afkir dikirim, reject dikirim, tidak ditagih", [["f", "spSwitchTab", "btj"]]],
  ["produksi-finishing-qcring", "/p/produksi.html", "Produksi \u203A Finishing \u203A Ringkasan QC", "dashboard qc, riwayat qc, operator cacat", [["f", "spSwitchTab", "qcring"]]],
  ["produksi-packing-stok", "/p/produksi.html", "Produksi \u203A Packing & Kirim \u203A Stok Siap Kirim", "barang jadi", [["f", "spSwitchTab", "stok"]]],
  ["produksi-packing-kemas", "/p/produksi.html", "Produksi \u203A Packing & Kirim \u203A Packing", "kemas, karung, plastik, packing list, koli, karton, dus", [["f", "spSwitchTab", "kemas"]]],
  ["produksi-packing-terkirim", "/p/produksi.html", "Produksi \u203A Packing & Kirim \u203A Terkirim", "sudah dikirim, riwayat kirim", [["f", "spSwitchTab", "terkirim"]]],
  ["produksi-laporan-lprpo", "/p/produksi.html", "Produksi \u203A Laporan \u203A Laporan per PO", "laporan produksi, rantai produksi, progres po, progress po, status po", [["f", "spSwitchTab", "lprpo"]]],
  ["produksi-laporan-lprselisih", "/p/produksi.html", "Produksi \u203A Laporan \u203A Daftar Selisih", "po tidak seimbang, selisih rantai", [["f", "spSwitchTab", "lprselisih"]]],
  ["produksi-riw-tab", "/p/produksi.html", "Produksi \u203A Riwayat", "catatan, batalkan catatan, koreksi", [["f", "spSwitchTab", "riw"]]],
  ["produksi-master-mwarna", "/p/produksi.html", "Produksi \u203A Master \u203A Warna", "master warna, kode warna, alias warna", [["f", "spSwitchTab", "mwarna"]]],
  ["produksi-master-msize", "/p/produksi.html", "Produksi \u203A Master \u203A Size", "master size, ukuran, ganti nama size", [["f", "spSwitchTab", "msize"]]],
  ["produksi-master-mkain", "/p/produksi.html", "Produksi \u203A Master \u203A Kain", "master kain, kode kain, jenis kain", [["f", "spSwitchTab", "mkain"]]],
  ["produksi-beli-pbeli", "/p/produksi.html", "Produksi \u203A Beli \u203A Permintaan Beli", "pb, minta beli, belanja bahan", [["f", "spSwitchTab", "pbeli"]]],
  ["produksi-beli-terima", "/p/produksi.html", "Produksi \u203A Beli \u203A Terima Barang", "gr, barang datang, penerimaan", [["f", "spSwitchTab", "terima"]]],
  ["produksi-beli-gudang", "/p/produksi.html", "Produksi \u203A Beli \u203A Stok & Opname", "saldo gudang, mutasi stok, gudang, persediaan, stok kain, stok aksesoris, accessories", [["f", "spSwitchTab", "gudang"]]],
  ["produksi-beli-mrp", "/p/produksi.html", "Produksi \u203A Beli \u203A Kebutuhan Bahan", "mrp, kurang bahan, saran beli, janji, kurang kain, kebutuhan kain", [["f", "spSwitchTab", "mrp"]]],
  ["produksi-riw-cutting", "/p/produksi.html", "Produksi \u203A Riwayat \u203A Hasil Cutting", "riwayat hasil cutting, batalkan cutting, koreksi cutting", [["f", "spSwitchTab", "riw"], ["f", "spSwitchRiwayat", "cutting"]]],
  ["produksi-riw-distribusi", "/p/produksi.html", "Produksi \u203A Riwayat \u203A Loading", "riwayat loading, batalkan distribusi", [["f", "spSwitchTab", "riw"], ["f", "spSwitchRiwayat", "distribusi"]]],
  ["produksi-riw-setoran", "/p/produksi.html", "Produksi \u203A Riwayat \u203A Setoran Hasil", "riwayat setoran hasil, batalkan setoran", [["f", "spSwitchTab", "riw"], ["f", "spSwitchRiwayat", "setoran"]]],
  ["kas-tab-buku", "/p/kas.html", "Buku Kas \u203A Buku kas", "transaksi, saldo, catat kas, uang masuk, uang keluar, kas kecil, kas tunai", [["f", "ksPilihTab", "buku"]]],
  ["kas-tab-kasbon", "/p/kas.html", "Buku Kas \u203A Kasbon", "pinjaman karyawan, potongan kasbon, titipan gaji, utang karyawan, pinjam", [["f", "ksPilihTab", "kasbon"]], {"p": "full|finance"}],
  ["kas-tab-tutup", "/p/kas.html", "Buku Kas \u203A Tutup bulan", "rekonsiliasi, jurnal, laporan keuangan, tutup periode, tutup buku", [["f", "ksPilihTab", "tutup"]], {"p": "full|finance"}],
  ["kas-tab-laporan", "/p/kas.html", "Buku Kas \u203A Laporan & KPI", "arus kas, margin, biaya po", [["f", "ksPilihTab", "laporan"]]],
  ["kas-tab-beli", "/p/kas.html", "Buku Kas \u203A Pembelian & stok", "supplier, utang, persediaan", [["f", "ksPilihTab", "beli"]], {"p": "full|finance"}],
  ["kas-saldo", "/p/kas.html", "Buku Kas \u203A Buku kas \u203A Saldo per akun", "saldo bank, saldo kas", [["f", "ksPilihTab", "buku"], ["g", "#ks-saldo"]]],
  ["kas-catat", "/p/kas.html", "Buku Kas \u203A Buku kas \u203A Catat transaksi", "uang masuk, uang keluar, pindah akun, kategori, foto bukti", [["f", "ksPilihTab", "buku"], ["f", "ksCatatBuka_"]]],
  ["kas-saring", "/p/kas.html", "Buku Kas \u203A Buku kas \u203A Saring buku kas", "cari transaksi, filter kas, kategori, rentang tanggal", [["f", "ksPilihTab", "buku"], ["g", "#ks-saring"]]],
  ["kas-tabel-buku", "/p/kas.html", "Buku Kas \u203A Buku kas \u203A Tabel buku kas", "daftar transaksi, koreksi, batalkan transaksi", [["f", "ksPilihTab", "buku"], ["g", "#ks-buku"]]],
  ["kas-kasbon-buku", "/p/kas.html", "Buku Kas \u203A Kasbon \u203A Buku kasbon karyawan", "sisa kasbon, catat kasbon baru, saldo awal kasbon", [["f", "ksPilihTab", "kasbon"], ["g", "#ks-kasbon"]], {"p": "full|finance"}],
  ["kas-kasbon-sub-orang", "/p/kas.html", "Buku Kas \u203A Kasbon \u203A Buku kasbon karyawan \u203A Per orang", "kasbon per orang", [["f", "ksPilihTab", "kasbon"], ["k", "#ks-kasbon [data-aksi=\"sub\"][data-sub=\"orang\"]"]], {"p": "full|finance"}],
  ["kas-kasbon-sub-pinjaman", "/p/kas.html", "Buku Kas \u203A Kasbon \u203A Buku kasbon karyawan \u203A Daftar pinjaman", "kasbon daftar pinjaman", [["f", "ksPilihTab", "kasbon"], ["k", "#ks-kasbon [data-aksi=\"sub\"][data-sub=\"pinjaman\"]"]], {"p": "full|finance"}],
  ["kas-kasbon-sub-usulan", "/p/kas.html", "Buku Kas \u203A Kasbon \u203A Buku kasbon karyawan \u203A Usulan potongan", "kasbon usulan potongan", [["f", "ksPilihTab", "kasbon"], ["k", "#ks-kasbon [data-aksi=\"sub\"][data-sub=\"usulan\"]"]], {"p": "full|finance"}],
  ["kas-titipan-gaji", "/p/kas.html", "Buku Kas \u203A Kasbon \u203A Titipan gaji", "gaji ditabung, tabungan karyawan", [["f", "ksPilihTab", "kasbon"], ["g", "#ks-tt-ringkas"]], {"p": "full|finance"}],
  ["kas-rekon", "/p/kas.html", "Buku Kas \u203A Tutup bulan \u203A Rekonsiliasi", "cocokkan saldo bank, selisih, mutasi bank", [["f", "ksPilihTab", "tutup"], ["g", "#ks-rekon"]], {"p": "full|finance"}],
  ["kas-jurnal", "/p/kas.html", "Buku Kas \u203A Tutup bulan \u203A Jurnal turunan", "neraca saldo, double entry, predikat", [["f", "ksPilihTab", "tutup"], ["f", "ksJurnalMuat"], ["g", "#ks-jurnal"]], {"p": "full|finance"}],
  ["kas-laporan-keuangan", "/p/kas.html", "Buku Kas \u203A Tutup bulan \u203A Laporan keuangan & tutup periode", "neraca, laba rugi, laporan bulanan", [["f", "ksPilihTab", "tutup"], ["f", "ksLapMuat"], ["g", "#ks-laporan"]], {"p": "full|finance"}],
  ["kas-laporan-keuangan-neraca", "/p/kas.html", "Buku Kas \u203A Tutup bulan \u203A Laporan keuangan & tutup periode \u203A Neraca", "aset, kewajiban", [["f", "ksPilihTab", "tutup"], ["f", "ksLapTab", "neraca"], ["f", "ksLapMuat"], ["g", "#ks-laporan"]], {"p": "full|finance"}],
  ["kas-laporan-keuangan-lr", "/p/kas.html", "Buku Kas \u203A Tutup bulan \u203A Laporan keuangan & tutup periode \u203A Laba rugi", "pendapatan, beban", [["f", "ksPilihTab", "tutup"], ["f", "ksLapTab", "lr"], ["f", "ksLapMuat"], ["g", "#ks-laporan"]], {"p": "full|finance"}],
  ["kas-laporan-keuangan-arus", "/p/kas.html", "Buku Kas \u203A Tutup bulan \u203A Laporan keuangan & tutup periode \u203A Arus kas", "laporan arus kas", [["f", "ksPilihTab", "tutup"], ["f", "ksLapTab", "arus"], ["f", "ksLapMuat"], ["g", "#ks-laporan"]], {"p": "full|finance"}],
  ["kas-laporan-keuangan-pph", "/p/kas.html", "Buku Kas \u203A Tutup bulan \u203A Laporan keuangan & tutup periode \u203A PPh Final", "pajak", [["f", "ksPilihTab", "tutup"], ["f", "ksLapTab", "pph"], ["f", "ksLapMuat"], ["g", "#ks-laporan"]], {"p": "full|finance"}],
  ["kas-laporan-keuangan-syarat", "/p/kas.html", "Buku Kas \u203A Tutup bulan \u203A Laporan keuangan & tutup periode \u203A Syarat tutup", "", [["f", "ksPilihTab", "tutup"], ["f", "ksLapTab", "syarat"], ["f", "ksLapMuat"], ["g", "#ks-laporan"]], {"p": "full|finance"}],
  ["kas-laporan-keuangan-aset", "/p/kas.html", "Buku Kas \u203A Tutup bulan \u203A Laporan keuangan & tutup periode \u203A Aset tetap", "penyusutan", [["f", "ksPilihTab", "tutup"], ["f", "ksLapTab", "aset"], ["f", "ksLapMuat"], ["g", "#ks-laporan"]], {"p": "full|finance"}],
  ["kas-kpi", "/p/kas.html", "Buku Kas \u203A Laporan & KPI \u203A KPI owner", "tepat waktu, lead time, piutang lewat tempo, target", [["f", "ksPilihTab", "laporan"], ["g", "#ks-kpi"]], {"p": "full|finance"}],
  ["kas-arus", "/p/kas.html", "Buku Kas \u203A Laporan & KPI \u203A Arus kas 6 bulan", "masuk keluar per bulan", [["f", "ksPilihTab", "laporan"], ["g", "#ks-arus-judul"]]],
  ["kas-biaya", "/p/kas.html", "Buku Kas \u203A Laporan & KPI \u203A Biaya & margin per PO", "biaya po, margin kontribusi, biaya aktual, rekap biaya", [["f", "ksPilihTab", "laporan"], ["f", "ksBiayaMuat"], ["g", "#ks-biaya"]], {"p": "full|finance"}],
  ["kas-biaya-po", "/p/kas.html", "Buku Kas \u203A Laporan & KPI \u203A Biaya & margin per PO \u203A Per PO", "", [["f", "ksPilihTab", "laporan"], ["f", "ksBiayaTab", "po"], ["f", "ksBiayaMuat"], ["g", "#ks-biaya"]], {"p": "full|finance"}],
  ["kas-biaya-klien", "/p/kas.html", "Buku Kas \u203A Laporan & KPI \u203A Biaya & margin per PO \u203A Per klien", "margin per klien", [["f", "ksPilihTab", "laporan"], ["f", "ksBiayaTab", "klien"], ["f", "ksBiayaMuat"], ["g", "#ks-biaya"]], {"p": "full|finance"}],
  ["kas-master-supplier", "/p/kas.html", "Buku Kas \u203A Pembelian & stok \u203A Master supplier", "pemasok, rekening supplier, termin bayar", [["f", "ksPilihTab", "beli"], ["f", "ksMasterSupplierBuka"], ["g", "#ks-master-supplier"]], {"p": "full|finance"}],
  ["kas-pembelian", "/p/kas.html", "Buku Kas \u203A Pembelian & stok \u203A Pembelian & utang supplier", "tagihan supplier, po supplier, jatuh tempo, hutang", [["f", "ksPilihTab", "beli"], ["f", "ksBeliMuat"], ["g", "#ks-beli"]], {"p": "full|finance"}],
  ["kas-pembelian-pb", "/p/kas.html", "Buku Kas \u203A Pembelian & stok \u203A Pembelian & utang supplier \u203A Permintaan", "permintaan pembelian", [["f", "ksPilihTab", "beli"], ["f", "ksBeliTab", "pb"], ["f", "ksBeliMuat"], ["g", "#ks-beli"]], {"p": "full|finance"}],
  ["kas-pembelian-pos", "/p/kas.html", "Buku Kas \u203A Pembelian & stok \u203A Pembelian & utang supplier \u203A PO supplier", "po supplier pembelian", [["f", "ksPilihTab", "beli"], ["f", "ksBeliTab", "pos"], ["f", "ksBeliMuat"], ["g", "#ks-beli"]], {"p": "full|finance"}],
  ["kas-pembelian-ts", "/p/kas.html", "Buku Kas \u203A Pembelian & stok \u203A Pembelian & utang supplier \u203A Tagihan", "tagihan pembelian", [["f", "ksPilihTab", "beli"], ["f", "ksBeliTab", "ts"], ["f", "ksBeliMuat"], ["g", "#ks-beli"]], {"p": "full|finance"}],
  ["kas-stok", "/p/kas.html", "Buku Kas \u203A Pembelian & stok \u203A Stok & persediaan", "opname, nilai stok, mutasi, gudang, stok kain, stok aksesoris, accessories", [["f", "ksPilihTab", "beli"], ["f", "ksStokMuat"], ["g", "#ks-stok"]], {"p": "full|finance"}],
  ["kas-stok-opname", "/p/kas.html", "Buku Kas \u203A Pembelian & stok \u203A Stok & persediaan \u203A Opname", "stok opname", [["f", "ksPilihTab", "beli"], ["f", "ksStokTab", "opname"], ["f", "ksStokMuat"], ["g", "#ks-stok"]], {"p": "full|finance"}],
  ["kas-stok-saldo", "/p/kas.html", "Buku Kas \u203A Pembelian & stok \u203A Stok & persediaan \u203A Saldo", "stok saldo", [["f", "ksPilihTab", "beli"], ["f", "ksStokTab", "saldo"], ["f", "ksStokMuat"], ["g", "#ks-stok"]], {"p": "full|finance"}],
  ["kas-stok-mutasi", "/p/kas.html", "Buku Kas \u203A Pembelian & stok \u203A Stok & persediaan \u203A Mutasi", "stok mutasi", [["f", "ksPilihTab", "beli"], ["f", "ksStokTab", "mutasi"], ["f", "ksStokMuat"], ["g", "#ks-stok"]], {"p": "full|finance"}],
  ["upah-tab-gajian", "/p/upah.html", "Upah Borongan \u203A Gajian HCM", "bayar gaji, release, kasbon gajian, penggajian, payroll, gaji tunai, transfer gaji", [["f", "upPilihTab", "gajian"]], {"p": "full|finance"}],
  ["upah-tab-komponen", "/p/upah.html", "Upah Borongan \u203A Komponen gaji", "tunjangan, potongan gaji, absensi, absen, premi, hadir penuh, skill, masa kerja, bonus tim, kalender kerja, hari libur", [["f", "upPilihTab", "komponen"]], {"p": "full|finance"}],
  ["upah-tab-slip", "/p/upah.html", "Upah Borongan \u203A Slip gaji", "buat draf slip, bayar slip, thr, payroll, unduh slip, cetak slip", [["f", "upPilihTab", "slip"]], {"p": "full|finance"}],
  ["upah-tab-upah", "/p/upah.html", "Upah Borongan \u203A Upah borongan", "tarif, per operator, periode upah, upah operator, upah jahit", [["f", "upPilihTab", "upah"]]],
  ["dashboard-perhatian", "/p/dashboard.html", "Dashboard \u203A Urusan", "perlu perhatian, terlambat, order telat, deadline, harus dibereskan", [["f", "dbGoToTab", "urusan"]]],
  ["dashboard-perjalanan", "/p/dashboard.html", "Dashboard \u203A Perjalanan order", "tahap produksi, posisi order, order di tahap mana, distribusi tahap, papan order", [["f", "dbGoToTab", "perjalanan"]]],
  ["dashboard-klien", "/p/dashboard.html", "Dashboard \u203A Laporan", "piutang per klien, ringkasan klien, outstanding, per klien", [["f", "dbGoToTab", "laporan"]]],
  ["dashboard-aging", "/p/dashboard.html", "Dashboard \u203A Laporan \u203A Daftar tagihan", "umur piutang, umur tagihan, aging piutang, belum lunas, piutang klien, invoice belum lunas, belum bayar", [["f", "dbGoToTab", "aging"]]],
  ["dashboard-omset", "/p/dashboard.html", "Dashboard \u203A Laporan \u203A Omset", "tren order, omset invoice, omset produksi", [["f", "dbGoToTab", "omset"]]],
  ["dashboard-kinerja", "/p/dashboard.html", "Dashboard \u203A Laporan \u203A Kinerja tim", "operator, divisi, output", [["f", "dbGoToTab", "kinerja"]]],
  ["dashboard-jadwal", "/p/dashboard.html", "Dashboard \u203A Laporan \u203A Estimasi selesai", "jadwal produksi, perkiraan selesai", [["f", "dbGoToTab", "jadwal"]]],
  ["dashboard-kontrol", "/p/dashboard.html", "Dashboard \u203A Laporan \u203A Kontrol data", "po tanpa pengiriman, po tanpa invoice, gap qty", [["f", "dbGoToTab", "kontrol"]]],
  ["dashboard-kontrol-semua", "/p/dashboard.html", "Dashboard \u203A Laporan \u203A Kontrol data \u203A Total PO", "kontrol total po", [["f", "dbGoToTab", "kontrol"], ["f", "dbSelectKontrolSubtab", "semua"]]],
  ["dashboard-kontrol-pengiriman", "/p/dashboard.html", "Dashboard \u203A Laporan \u203A Kontrol data \u203A PO Tanpa Pengiriman", "kontrol po tanpa pengiriman", [["f", "dbGoToTab", "kontrol"], ["f", "dbSelectKontrolSubtab", "pengiriman"]]],
  ["dashboard-kontrol-invoice", "/p/dashboard.html", "Dashboard \u203A Laporan \u203A Kontrol data \u203A PO Tanpa Invoice", "kontrol po tanpa invoice", [["f", "dbGoToTab", "kontrol"], ["f", "dbSelectKontrolSubtab", "invoice"]]],
  ["dashboard-kontrol-gap", "/p/dashboard.html", "Dashboard \u203A Laporan \u203A Kontrol data \u203A Gap Qty PO/Kirim/Invoice", "kontrol gap qty", [["f", "dbGoToTab", "kontrol"], ["f", "dbSelectKontrolSubtab", "gap"]]],
  ["invoice-daftar", "/p/invoice.html", "Invoice \u203A Daftar Invoice", "tagihan, piutang, status lunas, cetak invoice, invoice belum lunas, batalkan invoice, belum bayar", [["f", "ivSwitchTab", "daftar"]]],
  ["invoice-buat", "/p/invoice.html", "Invoice \u203A Buat Invoice", "terbitkan invoice, pengiriman belum ditagih, invoice baru, bikin invoice", [["f", "ivSwitchTab", "buat"]]],
  ["invoice-bayar", "/p/invoice.html", "Invoice \u203A Pembayaran", "catat pembayaran, pelunasan, dp, uang muka, potongan, lunas, denda klien, klaim, ongkir dipotong klien", [["f", "ivSwitchTab", "bayar"]]],
  ["invoice-bayar-invoice", "/p/invoice.html", "Invoice \u203A Pembayaran \u203A Bayar Invoice", "pelunasan", [["f", "ivSwitchTab", "bayar"], ["f", "ivGantiTujuanBayar", "invoice"]]],
  ["invoice-bayar-order", "/p/invoice.html", "Invoice \u203A Pembayaran \u203A Uang Muka Order", "dp, proforma", [["f", "ivSwitchTab", "bayar"], ["f", "ivGantiTujuanBayar", "order"]]],
  ["invoice-bayar-split", "/p/invoice.html", "Invoice \u203A Pembayaran \u203A Split Transfer", "satu transfer banyak invoice, bagi transfer", [["f", "ivSwitchTab", "bayar"], ["f", "ivGantiTujuanBayar", "split"]]],
  ["pengiriman-daftar", "/p/pengiriman.html", "Pengiriman \u203A Status Kirim", "daftar pengiriman, surat jalan, resi, sudah dikirim, sj, cetak surat jalan, batalkan surat jalan, sisa kirim, belum dikirim", [["f", "krSwitchTab", "daftar"]]],
  ["pengiriman-buat", "/p/pengiriman.html", "Pengiriman \u203A Buat Surat Jalan", "sj baru, kirim barang, kurir, sj", [["f", "krSwitchTab", "buat"]], {"b": "gudang"}],
  ["pengiriman-umum", "/p/pengiriman.html", "Pengiriman \u203A Surat Jalan Umum", "kirim kain, kirim potongan, kirim aksesoris, konveksi lain, sablon, bordir, retur supplier, barang kembali, tanpa invoice, sju", [["f", "krSwitchTab", "umum"]]],
  ["omset-spt", "/p/laporan-omset.html", "Laporan SPT \u203A Laporan SPT", "omset pajak, pph final, export csv, cetak laporan, excel, ekspor", [["f", "loGantiTab", "spt"]]],
  ["omset-hpp", "/p/laporan-omset.html", "Laporan SPT \u203A HPP & Harga", "harga pokok, harga minimum, margin artikel", [["f", "loGantiTab", "hpp"]]],
  ["omset-kalk", "/p/laporan-omset.html", "Laporan SPT \u203A Kalkulator Harga", "simulasi harga, biaya tetap, upah borongan bulanan", [["f", "loGantiTab", "kalk"]]],
  ["omset-oo", "/p/laporan-omset.html", "Laporan SPT \u203A Omset per Operasi", "omset per menit, smv, lokasi divisi, subkon", [["f", "loGantiTab", "oo"]]],
  ["omset-gv", "/p/laporan-omset.html", "Laporan SPT \u203A Simulasi gaji v3", "peta tarif, komponen v3", [["f", "loGantiTab", "gv"]]],
  ["omset-oo-lokasi", "/p/laporan-omset.html", "Laporan SPT \u203A Omset per Operasi \u203A Lokasi & divisi", "omset lokasi & divisi", [["f", "loGantiTab", "oo"], ["f", "loOoGantiSub", "lokasi"]]],
  ["omset-oo-orang", "/p/laporan-omset.html", "Laporan SPT \u203A Omset per Operasi \u203A Per orang", "omset per orang", [["f", "loGantiTab", "oo"], ["f", "loOoGantiSub", "orang"]]],
  ["omset-oo-style", "/p/laporan-omset.html", "Laporan SPT \u203A Omset per Operasi \u203A Per style", "omset per style", [["f", "loGantiTab", "oo"], ["f", "loOoGantiSub", "style"]]],
  ["omset-oo-mutu", "/p/laporan-omset.html", "Laporan SPT \u203A Omset per Operasi \u203A Mutu data", "omset mutu data", [["f", "loGantiTab", "oo"], ["f", "loOoGantiSub", "mutu"]]],
  ["omset-oo-subkon", "/p/laporan-omset.html", "Laporan SPT \u203A Omset per Operasi \u203A Subkon", "omset subkon", [["f", "loGantiTab", "oo"], ["f", "loOoGantiSub", "subkon"]]],
  ["omset-gv-ringkasan", "/p/laporan-omset.html", "Laporan SPT \u203A Simulasi gaji v3 \u203A Ringkasan", "simulasi gaji ringkasan", [["f", "loGantiTab", "gv"], ["f", "loGvGantiSub", "ringkasan"]]],
  ["omset-gv-komponen", "/p/laporan-omset.html", "Laporan SPT \u203A Simulasi gaji v3 \u203A Komponen v3", "simulasi gaji komponen v3", [["f", "loGantiTab", "gv"], ["f", "loGvGantiSub", "komponen"]]],
  ["omset-gv-sewing", "/p/laporan-omset.html", "Laporan SPT \u203A Simulasi gaji v3 \u203A Sewing per lokasi", "simulasi gaji sewing per lokasi", [["f", "loGantiTab", "gv"], ["f", "loGvGantiSub", "sewing"]]],
  ["omset-gv-orang", "/p/laporan-omset.html", "Laporan SPT \u203A Simulasi gaji v3 \u203A Per orang", "simulasi gaji per orang", [["f", "loGantiTab", "gv"], ["f", "loGvGantiSub", "orang"]]],
  ["omset-gv-peta", "/p/laporan-omset.html", "Laporan SPT \u203A Simulasi gaji v3 \u203A Peta Tarif", "simulasi gaji peta tarif", [["f", "loGantiTab", "gv"], ["f", "loGvGantiSub", "peta"]]],
  ["omset-gv-borongan", "/p/laporan-omset.html", "Laporan SPT \u203A Simulasi gaji v3 \u203A Dua cara borongan", "simulasi gaji dua cara borongan", [["f", "loGantiTab", "gv"], ["f", "loGvGantiSub", "borongan"]]],
  ["omset-gv-tren", "/p/laporan-omset.html", "Laporan SPT \u203A Simulasi gaji v3 \u203A Tren", "simulasi gaji tren", [["f", "loGantiTab", "gv"], ["f", "loGvGantiSub", "tren"]]],
  ["omset-gv-mutu", "/p/laporan-omset.html", "Laporan SPT \u203A Simulasi gaji v3 \u203A Mutu data", "simulasi gaji mutu data", [["f", "loGantiTab", "gv"], ["f", "loGvGantiSub", "mutu"]]],
  ["jadwal-artikel", "/p/jadwal.html", "Jadwal Produksi \u203A Per artikel", "jadwal per artikel, matriks, jadwal po", [["f", "jmGantiMode", "artikel"]]],
  ["jadwal-tahap", "/p/jadwal.html", "Jadwal Produksi \u203A Per tahap", "jadwal per tahap, tabrakan, beban tahap", [["f", "jmGantiMode", "tahap"]]],
  ["jadwal-bulan", "/p/jadwal.html", "Jadwal Produksi \u203A Bulan", "kalender bulan, bulanan", [["f", "jmGantiMode", "bulan"]]],
  ["jadwal-minggu", "/p/jadwal.html", "Jadwal Produksi \u203A Minggu", "kalender minggu, mingguan", [["f", "jmGantiMode", "minggu"]]],
  ["jadwal-harian", "/p/jadwal.html", "Jadwal Produksi \u203A Per hari", "jadwal hari ini, harian, pekerjaan hari ini", [["f", "jmGantiMode", "harian"]]],
  ["kalkulator-form", "/p/kalkulator-harga.html", "Kalkulator Harga \u203A Kalkulator", "hitung harga, harga jual, margin, overhead, upah", [["g", ".kh-grid"]]],
  ["kalkulator-penjualan-penawaran", "/p/kalkulator-harga.html", "Kalkulator Harga \u203A Penjualan \u203A Penawaran", "quote, qt, harga tawar, konversi order, quotation", [["f", "pjTab", "penawaran"], ["g", "#pj-wadah"]]],
  ["kalkulator-penjualan-harga", "/p/kalkulator-harga.html", "Kalkulator Harga \u203A Penjualan \u203A Harga klien", "harga khusus, berlaku sejak", [["f", "pjTab", "harga"], ["g", "#pj-wadah"]]],
  ["kalkulator-penjualan-kredit", "/p/kalkulator-harga.html", "Kalkulator Harga \u203A Penjualan \u203A Kredit klien", "batas kredit, piutang klien, cek kredit", [["f", "pjTab", "kredit"], ["g", "#pj-wadah"]]],
  ["sop-polamarker", "/p/sop.html", "SOP Produksi \u203A Per fase \u203A Pola & Marker", "sop pola & marker, aturan pola & marker", [["g", "section#sop-polamarker"]]],
  ["sop-sampel", "/p/sop.html", "SOP Produksi \u203A Per fase \u203A Sampel", "sop sampel, aturan sampel", [["g", "section#sop-sampel"]]],
  ["sop-cutting", "/p/sop.html", "SOP Produksi \u203A Per fase \u203A Cutting", "sop cutting, aturan cutting", [["g", "section#sop-cutting"]]],
  ["sop-loading", "/p/sop.html", "SOP Produksi \u203A Per fase \u203A Loading", "sop loading, aturan loading", [["g", "section#sop-loading"]]],
  ["sop-sewing", "/p/sop.html", "SOP Produksi \u203A Per fase \u203A Sewing", "sop sewing, aturan sewing", [["g", "section#sop-sewing"]]],
  ["sop-finishing", "/p/sop.html", "SOP Produksi \u203A Per fase \u203A Finishing", "sop finishing, aturan finishing", [["g", "section#sop-finishing"]]],
  ["sop-packing", "/p/sop.html", "SOP Produksi \u203A Per fase \u203A Packing & Kirim", "sop packing & kirim, aturan packing & kirim", [["g", "section#sop-packing"]]],
  ["sop-rantai-tab", "/p/sop.html", "SOP Produksi \u203A Rantai utama", "siapa mencatat apa, di tab mana", [["g", "#sop-rantai-tab"]]],
  ["sop-skenario-blok", "/p/sop.html", "SOP Produksi \u203A Skenario & penanganannya", "", [["g", "#sop-skenario-blok"]]],
  ["sop-cek-mingguan", "/p/sop.html", "SOP Produksi \u203A Tanda buku sehat (cek mingguan)", "", [["g", "#sop-cek-mingguan"]]]
];

/**
 * Kapan langkah sebuah halaman aman dijalankan. Halaman tanpa entri = cukup DOM-nya ada.
 *
 * Penanda HARUS sesuatu yang baru ada karena JS halaman itu sudah masuk dan memuat -- bukan yang sudah ada di markup template. Mesin ini
 * jalan begitu simpro-global.js termuat, SEBELUM JS halamannya (loader) dan sebelum window.onload membaca sesi login. #iv-isi dan #kr-isi
 * tampak sejak template, jadi penanda "isinya tampak" saja membuat tujuan Invoice / Pengiriman dijalankan terlalu dini: fungsinya belum ada
 * (kabar galat), atau pembayarannya diminta tanpa token. IV_DAFTAR / KR_DAFTAR baru terdefinisi (null lalu daftar) sesudah satpam lolos,
 * dan tetap null kalau daftarnya gagal dimuat -- tab lain halaman itu tetap bisa dituju.
 * Upah: halamannya tidak dijaga satpam, jadi bilah tabnya bisa ada SEBELUM perannya diketahui (peran tersimpan berumur 1 jam) -- dan
 * upPilihTab menolak tab selain "upah" tanpa kabar sampai upPenuh_ benar. Yang ditunggu perannya, bukan cuma bilahnya.
 */
var RJD_CARI_SIAP = {
  "/p/produksi.html":         function () { return window.SP_SUDAH_MENDARAT === true; },
  "/p/kas.html":              function () { return typeof KS_DATA !== "undefined" && !!KS_DATA && !!document.getElementById("ks-tabbilah"); },
  "/p/upah.html":             function () { return !!document.getElementById("up-tabbilah") && (upPenuh_() || !!window.UP_DATA); },
  "/p/dashboard.html":        function () { return rjdCariTampak_("#db-results"); },
  "/p/invoice.html":          function () { return window.IV_DAFTAR !== undefined && rjdCariTampak_("#iv-isi"); },
  "/p/pengiriman.html":       function () { return window.KR_DAFTAR !== undefined && rjdCariTampak_("#kr-isi"); },
  "/p/laporan-omset.html":    function () { return rjdCariTampak_("#lo-isi"); },
  "/p/jadwal.html":           function () { return !!document.getElementById("jm-sumbu"); },
  "/p/kalkulator-harga.html": function () { return !!document.getElementById("pj-wadah"); },
  "/p/sop.html":              function () { var e = document.getElementById("sop-isi"); return !!e && e.children.length > 0; }
};
/**
 * Tab yang SEDANG terbuka, ditulis seperti langkahnya: [fungsi, argumen]. Dipakai mencatat "Terakhir dibuka" untuk tab yang
 * dibuka dengan KLIK BIASA -- tanpa ini daftar itu hanya berisi yang dibuka lewat kotak Cari, dan judulnya berbohong.
 */
var RJD_CARI_KINI = {
  "/p/produksi.html":      function () { return ["spSwitchTab", window.SP_TAB]; },
  "/p/kas.html":           function () { return ["ksPilihTab", KS_TAB]; },
  "/p/upah.html":          function () { return ["upPilihTab", UP_TAB]; },
  "/p/jadwal.html":        function () { return ["jmGantiMode", JM_LIHAT.mode]; },
  "/p/dashboard.html":     function () { return ["dbGoToTab", dbTabAktif_()]; },
  "/p/invoice.html":       function () { return ["ivSwitchTab", document.querySelector(".iv-tab.active").dataset.tab]; },
  "/p/pengiriman.html":    function () { return ["krSwitchTab", document.querySelector(".kr-tab.active").dataset.tab]; },
  "/p/laporan-omset.html": function () { return ["loGantiTab", document.querySelector("[id^='lo-tab-'].aktif").id.replace("lo-tab-", "")]; }
};
var RJD_CARI_KUNCI_TERAKHIR = "rjd_cari_terakhir", RJD_CARI_KUNCI_SEMAT = "rjd_cari_semat", RJD_CARI_KUNCI_TITIP = "rjd_cari_titip";
var RJD_CARI_TUNGGU_SIAP_MS = 25000;   // halaman baru: login + data pertama dari Apps Script bisa belasan detik
var RJD_CARI_TUNGGU_ELEMEN_MS = 12000; // kartu yang dimuat malas
var RJD_CARI_UMUR_TITIP_MS = 90000;
var RJD_CARI_MAKS_HASIL = 14, RJD_CARI_MAKS_TERAKHIR = 5;
/**
 * kartu = order / klien yang sedang ditanya "mau dibuka di mana"; lebih = "Tampilkan N lainnya" per kelompok; pegang, cap = lihat rjdCariDataTampil_;
 * tunggu = langkah "t" yang sedang berjalan: sejak kapan, dan kapan halamannya diminta memuat ulang (0 = belum), lihat rjdCariSiapkan_.
 */
var RJD_CARI = { buka: false, hasil: [], pilih: 0, fokusLama: null, urutJalan: 0, kartu: null, lebih: {}, pegang: "", cap: "", tunggu: { mulai: 0, ulang: 0 } };

function rjdCariEsc_(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
/** Huruf kecil, tanpa tanda baca -- "Packing & Kirim" dan "packing kirim" harus bertemu. */
function rjdCariNorm_(s) {
  return String(s == null ? "" : s).toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
}
function rjdCariTampak_(sel) {
  var e = document.querySelector(sel);
  return !!e && e.getClientRects().length > 0;
}
function rjdCariObjek_(t) { return { id: t[0], path: t[1], label: t[2], kunci: t[3] || "", langkah: t[4] || [], syarat: t[5] || {} }; }
function rjdCariAmbil_(id) {
  for (var i = 0; i < RJD_CARI_TUJUAN.length; i++) if (RJD_CARI_TUJUAN[i][0] === id) return rjdCariObjek_(RJD_CARI_TUJUAN[i]);
  return null;
}
/** Siapa pemakainya. Sebelum server menjawab: peran yang diingat browser (<= 60 menit) -- keputusan yang sama yang dipakai satpam halaman. */
function rjdCariPeran_() {
  var b = document.body, kini = b.getAttribute("data-peran");
  if (!kini || kini === "tidak-diketahui") {   // "tidak-diketahui" = server belum menjawab dalam 6 detik (rjdTerapkanPeranKeMenu)
    var d = rjdPeranBaca_(), bagian = (d && d.bagian) || [];
    if (d && d.peran) return { peran: d.peran, area: d.area || [], bagian: d.lintasBagian || !bagian.length ? bagian.concat("lintas") : bagian };
  }
  var pisah = function (n) { return (b.getAttribute(n) || "").split(/\s+/).filter(function (x) { return x; }); };
  return { peran: b.getAttribute("data-peran") || "", area: pisah("data-area"), bagian: pisah("data-bagian") };
}
/** Staf yang perannya sudah disebut server atau masih diingat browser. Klien, pengunjung, dan yang perannya belum diketahui: tidak. */
function rjdCariStaf_() {
  var p = rjdCariPeran_().peran;
  return !!p && p !== "publik";
}
function rjdCariBolehPakai_() { return rjdCariStaf_() && !document.body.hasAttribute("data-cari-keluar"); }
/** Dijalankan sesudah tiap klik: tombol Keluar baru ditekan? (Keluar = db_session dihapus, satu pola di semua halaman staf.) Penanda peran di
 *  body baru hilang saat halaman dimuat ulang, jadi dicatat sendiri; server menjawab peran lagi (masuk kembali) -> dilepas, rjdCariPasang_.
 *  Kotak masuk halaman BUKAN patokan: Portal Klien, Form Order dan Laporan SPT menampilkannya juga untuk staf yang sesinya masih hidup. */
function rjdCariPantauSesi_() {
  var ada; try { ada = localStorage.getItem("db_session") !== null; } catch (e) { return; }
  if (RJD_CARI.sesi && !ada) { document.body.setAttribute("data-cari-keluar", ""); rjdCariTutup_(); }
  RJD_CARI.sesi = ada;
}
/** Syarat satu tujuan: area halamannya (sumber yang sama dengan menu & satpam) + syarat tambahan a / p / b. */
function rjdCariBoleh_(t, siapa) {
  var s = t.syarat || {}, area = RJD_AREA_HALAMAN[t.path] || RJD_JAGA_HALAMAN[t.path] || "";
  if (area && siapa.area.indexOf(area) === -1) return false;
  if (s.a && siapa.area.indexOf(s.a) === -1) return false;
  if (s.p && s.p.split("|").indexOf(siapa.peran) === -1) return false;
  if (s.b && siapa.bagian.indexOf(s.b) === -1 && siapa.bagian.indexOf("lintas") === -1) return false;
  return true;
}
function rjdCariDaftarBoleh_() {
  var siapa = rjdCariPeran_(), out = [];
  for (var i = 0; i < RJD_CARI_TUJUAN.length; i++) { var t = rjdCariObjek_(RJD_CARI_TUJUAN[i]); if (rjdCariBoleh_(t, siapa)) out.push(t); }
  return out;
}
function rjdCariBacaDaftar_(kunci) {
  try { var a = JSON.parse(localStorage.getItem(kunci) || "[]"); return Array.isArray(a) ? a.filter(function (x) { return typeof x === "string"; }) : []; }
  catch (e) { return []; }
}
function rjdCariTulisDaftar_(kunci, a) {
  try { localStorage.setItem(kunci, JSON.stringify(a)); } catch (e) { /* penyimpanan diblokir: tidak diingat, pencarian tetap jalan */ }
}
function rjdCariCatatTerakhir_(id) {
  var a = rjdCariBacaDaftar_(RJD_CARI_KUNCI_TERAKHIR).filter(function (x) { return x !== id; });
  a.unshift(id);
  rjdCariTulisDaftar_(RJD_CARI_KUNCI_TERAKHIR, a.slice(0, 12));
}
/** id tujuan untuk tab yang sedang terbuka; "" kalau halaman ini tidak bertab atau tabnya bukan tujuan. */
function rjdCariKini_() {
  var baca = RJD_CARI_KINI[rjdCariPathIni_()], kini = null;
  if (!baca) return "";
  try { kini = baca(); } catch (e) { return ""; }   // tab belum dirender / variabel halamannya belum ada
  for (var i = 0; i < RJD_CARI_TUJUAN.length; i++) {
    var t = rjdCariObjek_(RJD_CARI_TUJUAN[i]), l = t.langkah[0];
    if (t.langkah.length === 1 && t.path === rjdCariPathIni_() && l[0] === "f" && l[1] === kini[0] && l[2] === kini[1]) return t.id;
  }
  return "";
}
/**
 * Klik SUNGGUHAN di halaman yang memindah tab: dicatat, dan tujuan Cari yang masih menunggu dibatalkan (orangnya sudah pergi
 * ke tempat lain -- tanpa ini 12 detik kemudian muncul kabar galat untuk kartu yang tidak lagi ia cari). Yang dibandingkan
 * keadaan sebelum vs sesudah klik itu, jadi tab tempat halaman mendarat sendiri tidak pernah tercatat. Klik di dalam kotak
 * Cari dilewati: rjdCariPilih_ mencatatnya dengan tujuan yang lebih tepat (sub-kartu, bukan cuma tabnya).
 */
function rjdCariPantauKlik_(e) {
  if (!e.isTrusted || !rjdCariBolehPakai_()) return;
  if (e.target && e.target.closest && e.target.closest("#rjd-cari")) return;
  var sebelum = rjdCariKini_();
  setTimeout(function () {   // sesudah penangan klik halaman selesai; pengganti tabnya semua sinkron
    var kini = rjdCariKini_();
    if (kini === sebelum) return;
    RJD_CARI.urutJalan++; rjdCariKabar_("");
    if (kini) rjdCariCatatTerakhir_(kini);
  }, 0);
}
function rjdCariTersemat_(id) { return rjdCariBacaDaftar_(RJD_CARI_KUNCI_SEMAT).indexOf(id) !== -1; }
function rjdCariGantiSemat_(id) {
  var a = rjdCariBacaDaftar_(RJD_CARI_KUNCI_SEMAT);
  if (a.indexOf(id) === -1) a.push(id); else a = a.filter(function (x) { return x !== id; });
  rjdCariTulisDaftar_(RJD_CARI_KUNCI_SEMAT, a);
}

/**
 * Cocokkan ketikan dengan daftar -> { isi, mendekati }. SEMUA kata harus ketemu (di label atau kata kunci); urutannya: kata yang
 * mengawali NAMA tujuan itu sendiri > ada di tengah namanya > mengawali kata di jalurnya > mengawali kata kuncinya > potongan kata di
 * jalur / kata kunci ("jual" di dalam "Penjualan"). Seri diputus kedalaman (halaman dulu, lalu tab).
 * Kekecualian: SINGKATAN satu-dua huruf (po, dp, sj) yang persis sebuah kata kunci didahulukan -- tanpa itu "po" menaruh Portal Klien
 * dan Pola di atas Orderan. SENGAJA tidak untuk kata panjang: dicoba, 67 dari 499 kata berpindah dan kebanyakan memburuk ("margin",
 * "spk", "upah" jatuh ke tujuan yang cuma menyebutnya sebagai kata kunci, bukan yang bernama itu).
 * Kalau tidak ada yang memuat semua kata ("lihat sisa kasbon karyawan", "input hasil potong"), yang dikembalikan tujuan dengan
 * kata cocok TERBANYAK dan mendekati = true -- orang mengetik kalimat, bukan nama menu. Di jalur itu hanya kata berhuruf >= 3
 * yang mengawali sebuah kata yang dihitung, supaya "di" / "ke" tidak mencocokkan apa saja.
 */
function rjdCariSaring_(ketik, daftar) {
  var frasa = rjdCariNorm_(ketik), kata = frasa.split(" ").filter(function (x) { return x; }), lengkap = [], sebagian = [];
  daftar.forEach(function (t, urut) {
    var ruas = t.label.split(" \u203A "), daun = " " + rjdCariNorm_(ruas[ruas.length - 1]), jalur = " " + rjdCariNorm_(t.label), kunci = " " + rjdCariNorm_(t.kunci);
    var nilai = 0, kena = 0, awal = 0, persis = frasa.length < 3 && t.kunci.split(",").some(function (k) { return rjdCariNorm_(k) === frasa; });
    kata.forEach(function (k) {
      var n = daun.indexOf(" " + k) !== -1 ? 0 : daun.indexOf(k) !== -1 ? 1 : jalur.indexOf(" " + k) !== -1 ? 2 : kunci.indexOf(" " + k) !== -1 ? 3 :
        jalur.indexOf(k) !== -1 ? 4 : kunci.indexOf(k) !== -1 ? 5 : -1;
      if (n === -1) return;
      kena++; nilai += n;
      if (n !== 1 && n < 4 && k.length >= 3) awal++;
    });
    var x = { t: t, awal: awal, nilai: (persis ? 0 : 10000) + nilai * 100 + ruas.length * 10, urut: urut };
    if (kata.length && kena === kata.length) lengkap.push(x); else if (awal) sebagian.push(x);
  });
  var banyak = 0;
  if (!lengkap.length) { sebagian.forEach(function (x) { banyak = Math.max(banyak, x.awal); }); sebagian = sebagian.filter(function (x) { return x.awal === banyak; }); }
  var out = lengkap.length ? lengkap : sebagian;
  out.sort(function (a, b) { return a.nilai - b.nilai || a.urut - b.urut; });
  return { isi: out.slice(0, RJD_CARI_MAKS_HASIL).map(function (x) { return x.t; }), mendekati: !lengkap.length && out.length > 0 };
}

/** Isi kotak kosong: disematkan, terakhir dibuka, lalu halaman. Tiap tujuan muncul sekali. */
function rjdCariAwal_(daftar) {
  var peta = {}, sudah = {}, kelompok = [];
  daftar.forEach(function (t) { peta[t.id] = t; });
  var ambil = function (ids, batas) {
    var a = [];
    ids.forEach(function (id) { if (peta[id] && !sudah[id] && a.length < batas) { sudah[id] = 1; a.push(peta[id]); } });
    return a;
  };
  var semat = ambil(rjdCariBacaDaftar_(RJD_CARI_KUNCI_SEMAT), 99);
  if (semat.length) kelompok.push({ judul: "Disematkan", isi: semat });
  var kini = rjdCariKini_();   // tab yang sedang terbuka tidak ditawarkan: baris pertama = tempat SEBELUM ini
  var akhir = ambil(rjdCariBacaDaftar_(RJD_CARI_KUNCI_TERAKHIR).filter(function (id) { return id !== kini; }), RJD_CARI_MAKS_TERAKHIR);
  if (akhir.length) kelompok.push({ judul: "Terakhir dibuka", isi: akhir });
  var hal = ambil(daftar.filter(function (t) { return !t.langkah.length; }).map(function (t) { return t.id; }), 99);
  if (hal.length) kelompok.push({ judul: "Halaman", isi: hal });
  return kelompok;
}

function rjdCariBarisHtml_(t, indeks) {
  var ruas = t.label.split(" \u203A "), daun = ruas.pop(), semat = rjdCariTersemat_(t.id);
  return '<div class="rjd-cari-baris' + (indeks === RJD_CARI.pilih ? " rjd-cari-pilih" : "") + '" role="option" data-indeks="' + indeks + '" data-id="' + rjdCariEsc_(t.id) + '"' +
    (indeks === RJD_CARI.pilih ? ' aria-selected="true"' : "") + ">" +
    '<span class="rjd-cari-label">' + (ruas.length ? '<span class="rjd-cari-jalur">' + ruas.map(rjdCariEsc_).join("&nbsp;\u203A ") + "&nbsp;\u203A </span>" : "") +   // &nbsp;: di HP tanda \u203A tidak jatuh ke awal baris berikutnya
    '<b class="rjd-cari-daun">' + rjdCariEsc_(daun) + "</b></span>" +
    '<button type="button" class="rjd-cari-semat' + (semat ? " rjd-cari-semat-aktif" : "") + '" data-semat="' + rjdCariEsc_(t.id) + '" aria-pressed="' + (semat ? "true" : "false") +
    '" aria-label="' + (semat ? "Lepas sematan " : "Sematkan ") + rjdCariEsc_(daun) + '" title="' + (semat ? "Lepas sematan" : "Sematkan di kotak Cari") + '">' +
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17.1 6.6 20l1.1-6.1-4.5-4.3 6.1-.8z"/></svg></button></div>';
}
function rjdCariRender_() {
  var wadah = document.getElementById("rjd-cari-daftar"), isian = document.getElementById("rjd-cari-isian");
  if (!wadah || !isian) return;
  var daftar = rjdCariDaftarBoleh_(), ketik = isian.value, html = "";
  RJD_CARI.hasil = [];
  if (rjdCariDataRender_(wadah, ketik, daftar)) return;   // ada nomor / klien yang cocok, atau kartu "mau dibuka di mana" terbuka
  if (rjdCariNorm_(ketik)) {
    var ketemu = rjdCariSaring_(ketik, daftar);
    RJD_CARI.hasil = ketemu.isi;
    if (RJD_CARI.pilih >= RJD_CARI.hasil.length) RJD_CARI.pilih = 0;
    html = RJD_CARI.hasil.length
      ? (ketemu.mendekati ? '<div class="rjd-cari-judul">Tidak ada yang persis \u2014 yang mendekati</div>' : "") + RJD_CARI.hasil.map(function (t, i) { return rjdCariBarisHtml_(t, i); }).join("")
      : rjdCariKosongHtml_(ketik);
  } else {
    var kelompok = rjdCariAwal_(daftar);
    kelompok.forEach(function (k) { k.isi.forEach(function (t) { RJD_CARI.hasil.push(t); }); });
    if (RJD_CARI.pilih >= RJD_CARI.hasil.length) RJD_CARI.pilih = 0;
    var n = 0;
    html = kelompok.map(function (k) {
      return '<div class="rjd-cari-judul">' + rjdCariEsc_(k.judul) + "</div>" + k.isi.map(function (t) { return rjdCariBarisHtml_(t, n++); }).join("");
    }).join("");
  }
  wadah.innerHTML = html;
  var terpilih = wadah.querySelector(".rjd-cari-pilih");
  if (terpilih && terpilih.scrollIntoView) terpilih.scrollIntoView({ block: "nearest" });
}

function rjdCariBangun_() {
  var el = document.getElementById("rjd-cari");
  if (el) return el;
  el = document.createElement("div");
  el.id = "rjd-cari"; el.className = "rjd-cari hidden";
  el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Cari tujuan");
  el.innerHTML = '<div class="rjd-cari-kotak">' +
    '<div class="rjd-cari-kepala"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg>' +
    '<input id="rjd-cari-isian" class="rjd-cari-isian" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" aria-controls="rjd-cari-daftar"/>' +   // petunjuknya: rjdCariPetunjukIsian_
    '<button type="button" class="rjd-cari-tutup" id="rjd-cari-tutup" aria-label="Tutup pencarian">Tutup</button></div>' +
    '<div id="rjd-cari-kartu" class="rjd-cari-kartu hidden"></div>' +
    '<div id="rjd-cari-daftar" class="rjd-cari-daftar" role="listbox" aria-label="Hasil"></div>' +
    '<div class="rjd-cari-kaki"><span>\u2191 \u2193 pilih</span><span>Enter buka</span><span>Esc tutup</span><span class="rjd-cari-kaki-kanan" id="rjd-cari-kaki-kanan"></span></div></div>';
  document.body.appendChild(el);
  if (window.visualViewport) ["resize", "scroll"].forEach(function (n) { window.visualViewport.addEventListener(n, rjdCariUkurLayar_); });
  el.addEventListener("mousedown", function (e) { if (e.target === el) rjdCariTutup_(); });
  document.getElementById("rjd-cari-tutup").addEventListener("click", function () { rjdCariTutup_(); });
  document.getElementById("rjd-cari-isian").addEventListener("input", function () { RJD_CARI.pilih = 0; RJD_CARI.lebih = {}; rjdCariRender_(); });
  el.addEventListener("click", function (e) {   // dua tombol yang digambar ulang: kembali dari kartu, dan perbarui daftar nomor
    var b = e.target.closest ? e.target.closest(".rjd-cari-balik, .rjd-cari-perbarui") : null;
    if (!b) return;
    if (b.classList.contains("rjd-cari-balik")) rjdCariKartuTutup_(); else { rjdCariDataAmbil_(true); rjdCariFokusIsian_(); }
  });
  // Kembali dari tab browser lain selagi kotak ini terbuka: yang disimpan atau diambil di sana ikut diperhitungkan.
  document.addEventListener("visibilitychange", function () { if (!document.hidden && RJD_CARI.buka) { rjdCariDataBuka_(); rjdCariDataTampil_(); } });
  document.getElementById("rjd-cari-daftar").addEventListener("click", function (e) {
    var semat = e.target.closest ? e.target.closest("[data-semat]") : null;
    if (semat) {
      e.stopPropagation();
      rjdCariGantiSemat_(semat.getAttribute("data-semat"));
      rjdCariRender_();
      var isian = document.getElementById("rjd-cari-isian"); if (isian) isian.focus();
      return;
    }
    var baris = e.target.closest ? e.target.closest(".rjd-cari-baris") : null;
    if (baris) rjdCariPilih_(Number(baris.getAttribute("data-indeks")));
  });
  return el;
}
/**
 * Papan ketik HP menutup bagian bawah layar TANPA mengubah tinggi halaman: tanpa ini separuh daftar hasil ada di baliknya dan tidak bisa
 * digulir ke atas. Kotaknya mengikuti bagian layar yang benar-benar terlihat; browser tanpa visualViewport memakai cadangan di CSS.
 */
function rjdCariUkurLayar_() {
  var v = window.visualViewport, el = document.getElementById("rjd-cari");
  if (!v || !el || !RJD_CARI.buka) return;
  el.style.setProperty("--rjd-cari-t", Math.round(v.height) + "px");
  el.style.top = Math.round(v.offsetTop) + "px";
}
function rjdCariBuka() {
  if (!rjdCariBolehPakai_()) return;
  var el = rjdCariBangun_(), isian = document.getElementById("rjd-cari-isian");
  RJD_CARI.fokusLama = document.activeElement;
  RJD_CARI.buka = true; RJD_CARI.pilih = 0; RJD_CARI.kartu = null; RJD_CARI.lebih = {};
  isian.value = "";
  rjdCariDataBuka_(); rjdCariPetunjukIsian_(); rjdCariKakiNomor_();
  el.classList.remove("hidden");
  rjdCariUkurLayar_();
  rjdCariRender_();
  isian.focus();
}
function rjdCariTutup_() {
  var el = document.getElementById("rjd-cari");
  RJD_CARI.buka = false;
  if (el) el.classList.add("hidden");
  clearTimeout(RJD_CARI_DATA.tunda);
  var lama = RJD_CARI.fokusLama; RJD_CARI.fokusLama = null;
  try { if (lama && lama.focus && document.body.contains(lama)) lama.focus(); } catch (e) { /* elemen lama sudah tidak bisa difokus */ }
}
function rjdCariTombolKetik_(e) {
  var k = e.key || "";
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (k === "k" || k === "K")) {
    if (!rjdCariBolehPakai_()) return;   // klien / pengunjung: Ctrl+K tetap milik browser
    e.preventDefault(); e.stopPropagation();
    if (document.querySelector("dialog[open]")) return;   // kartu melayang (tab Kasbon) menahan halaman di belakangnya: kotak cari akan terbuka tanpa terlihat
    if (RJD_CARI.buka) rjdCariTutup_(); else rjdCariBuka();
    return;
  }
  if (!RJD_CARI.buka) return;
  if (rjdCariKartuTombol_(e, k)) return;   // kartu "mau dibuka di mana": Esc mundur ke hasil dulu, belum menutup kotak
  if (k === "Escape" || k === "Esc") { e.preventDefault(); e.stopPropagation(); rjdCariTutup_(); return; }
  if (k === "ArrowDown" || k === "ArrowUp") {
    e.preventDefault(); e.stopPropagation();
    var n = RJD_CARI.hasil.length; if (!n) return;
    RJD_CARI.pilih = (RJD_CARI.pilih + (k === "ArrowDown" ? 1 : n - 1)) % n;
    rjdCariRender_();
    return;
  }
  if (k === "Tab") {   // aria-modal: fokus berputar di dalam kotak, tidak lari ke halaman di belakangnya
    var isi = document.querySelectorAll("#rjd-cari input, #rjd-cari button"), awal = isi[0], akhir = isi[isi.length - 1], kini = document.activeElement;
    var diLuar = !kini || !kini.closest || !kini.closest("#rjd-cari");
    if (diLuar || (e.shiftKey && kini === awal) || (!e.shiftKey && kini === akhir)) { e.preventDefault(); (e.shiftKey && !diLuar ? akhir : awal).focus(); }
    return;
  }
  if (k === "Enter") {
    if (e.target && e.target.closest && e.target.closest(".rjd-cari-semat, .rjd-cari-tutup, .rjd-cari-balik, .rjd-cari-perbarui")) return;   // Enter pada tombolnya sendiri = klik tombol itu
    e.preventDefault(); e.stopPropagation();
    rjdCariPilih_(RJD_CARI.pilih);
  }
}
function rjdCariPilih_(indeks) {
  var t = RJD_CARI.hasil[indeks];
  if (!t) return;
  if (t.aksi) { rjdCariDataPilih_(t); return; }   // order, klien, invoice, surat jalan, tempat di kartu
  rjdCariCatatTerakhir_(t.id);
  RJD_CARI.fokusLama = null;   // fokus tidak dikembalikan ke tombol Cari: tujuannya yang sekarang penting
  rjdCariTutup_();
  rjdCariKe_(t);
}
function rjdCariPathIni_() { return (location.pathname || "/").replace(/\/+$/, "") || "/"; }
/** Buka tujuan: di halaman ini langsung dijalankan, di halaman lain dititipkan lalu halamannya dibuka. */
function rjdCariKe_(t) {
  // Halaman yang membaca nomornya dari alamat -- kecuali halamannya sendiri yang sedang terbuka dan punya pembuka (t.disini): memuatnya ulang membuang isiannya.
  if (t.url && !(t.disini && rjdCariPathIni_() === t.path)) { if (t.baru) rjdCariTabBaru_(t.url); else rjdCariPindah_(t.url); return; }
  if (rjdCariPathIni_() === t.path) { rjdCariJalankan_(t, RJD_CARI_TUNGGU_ELEMEN_MS); return; }
  if (t.langkah.length) {
    try { sessionStorage.setItem(RJD_CARI_KUNCI_TITIP, JSON.stringify(Object.assign({ t: Date.now() }, t.titip || { id: t.id }))); }
    catch (e) { /* tanpa sessionStorage: halamannya tetap dibuka, hanya tabnya yang tidak dipilihkan */ }
  }
  rjdCariPindah_(t.path);
}
/** Dipisah supaya bisa dicegat uji; di produksi = pindah halaman biasa. */
function rjdCariPindah_(path) { location.href = path; }

function rjdCariKabar_(teks, galat, lamaMs) {
  var el = document.getElementById("rjd-cari-kabar");
  if (!el) {
    el = document.createElement("div"); el.id = "rjd-cari-kabar"; el.className = "rjd-cari-kabar hidden";
    el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
    document.body.appendChild(el);
  }
  clearTimeout(el.__rjdTutup);
  if (!teks) { el.classList.add("hidden"); return; }
  el.textContent = teks;
  el.classList.toggle("rjd-cari-kabar-galat", !!galat);
  el.classList.remove("hidden");
  if (galat || lamaMs) el.__rjdTutup = setTimeout(function () { el.classList.add("hidden"); }, lamaMs || 9000);
}
/** Tunggu sampai uji() benar, paling lama batasMs. selesai(true|false). */
function rjdCariTunggu_(uji, batasMs, selesai) {
  var mulai = Date.now();
  (function putar() {
    var ya = false;
    try { ya = !!uji(); } catch (e) { ya = false; }
    if (ya) { selesai(true); return; }
    if (Date.now() - mulai >= (typeof batasMs === "function" ? batasMs() : batasMs)) { selesai(false); return; }
    setTimeout(putar, 150);
  })();
}
/**
 * Berapa px puncak el tertutup bilah yang melekat di ATAS layar (kepala halaman, bilah tab); 0 = terlihat. Dibaca dari layar, bukan dari
 * daftar nama bilah. Yang melekat di bawah (kabar "Membuka ...") tidak dihitung: digulir demi dia, kartu terakhir halaman justru keluar layar.
 */
function rjdCariTertutup_(el) {
  var r = el.getBoundingClientRect(), atas = document.elementFromPoint(r.left + Math.min(r.width / 2, 200), Math.max(0, r.top + 4));
  if (!atas || el.contains(atas) || atas.contains(el)) return 0;
  for (; atas && atas !== document.body; atas = atas.parentElement) {
    var p = getComputedStyle(atas).position;
    if (p === "sticky" || p === "fixed") { var b = atas.getBoundingClientRect().bottom; return b < window.innerHeight / 2 ? Math.max(0, b - r.top) : 0; }
  }
  return 0;
}
function rjdCariGulir_(el) {
  var ke = function (y) { y = Math.max(0, y); try { window.scrollTo({ top: y, left: 0, behavior: "instant" }); } catch (e) { window.scrollTo(0, y); } };
  var taruh = function () {
    ke(el.getBoundingClientRect().top + (window.scrollY || 0) - 12);
    for (var i = 0; i < 4; i++) { var t = rjdCariTertutup_(el); if (!t) break; ke((window.scrollY || 0) - t - 12); }
  };
  taruh();
  // Kartu di atasnya dimuat malas dan tumbuh SESUDAH digulir: ditaruh ulang sebentar, berhenti begitu orangnya menyentuh halaman atau memilih tujuan lain.
  var urut = RJD_CARI.urutJalan, henti = false;
  ["wheel", "touchstart", "mousedown", "keydown"].forEach(function (n) { window.addEventListener(n, function () { henti = true; }, { passive: true, once: true }); });
  [250, 700, 1500].forEach(function (ms) { setTimeout(function () { if (!henti && urut === RJD_CARI.urutJalan && document.body.contains(el)) taruh(); }, ms); });
  el.classList.add("rjd-cari-sorot");
  setTimeout(function () { el.classList.remove("rjd-cari-sorot"); }, 1800);
}
/**
 * Jalankan langkah tujuan sesudah halamannya siap. Tiap kegagalan DIKATAKAN: halaman tidak siap dalam batas waktu (belum
 * login, server lambat), fungsi tabnya tidak ada lagi, atau kartu yang dituju tidak muncul.
 */
function rjdCariJalankan_(t, batasSiapMs) {
  var urut = ++RJD_CARI.urutJalan, nama = t.label;
  var siap = RJD_CARI_SIAP[t.path] || function () { return true; };
  if (!t.langkah.length) { try { window.scrollTo({ top: 0, left: 0, behavior: "instant" }); } catch (e) { window.scrollTo(0, 0); } return; }
  var sudahSiap = false;
  try { sudahSiap = !!siap(); } catch (e) { sudahSiap = false; }
  if (!sudahSiap) rjdCariKabar_("Membuka " + nama + " \u2026");
  rjdCariTunggu_(siap, batasSiapMs, function (ya) {
    if (urut !== RJD_CARI.urutJalan) return;   // tujuan lain dipilih sementara ini menunggu
    if (!ya) { rjdCariKabar_("Halaman ini belum siap, jadi \u201C" + nama + "\u201D belum bisa dibuka. Masuk dulu atau tunggu datanya tampil, lalu pilih lagi lewat Cari.", true); return; }
    var i = 0;
    (function lanjut() {
      if (urut !== RJD_CARI.urutJalan) return;
      if (i >= t.langkah.length) { rjdCariKabar_(""); return; }
      var l = t.langkah[i++];
      if (l[0] === "f") {
        var fn = window[l[1]];
        if (typeof fn !== "function") { rjdCariKabar_("Tujuan \u201C" + nama + "\u201D tidak dikenali halaman ini (" + l[1] + "). Laporkan ke admin SIMPRO.", true); return; }
        try { fn.apply(window, l.slice(2)); }
        catch (e) { rjdCariKabar_("Gagal membuka \u201C" + nama + "\u201D: " + (e && e.message || e), true); return; }
        lanjut();
        return;
      }
      if (l[0] === "t") {   // pembuka data: dicoba lagi sampai barangnya ada di daftar halaman ini
        var buka = window[l[1]], jawab = false, kabar = false, ketik = false, w = RJD_CARI.tunggu = { mulai: Date.now(), ulang: 0 };
        // Orangnya mulai mengetik di halaman ini selagi ditunggu: pembukanya mengisi kotak saring halaman, jadi ketikannya yang menang.
        var dengar = function (e) { if (e.isTrusted && !(e.target.closest && e.target.closest("#rjd-cari"))) ketik = true; };
        document.addEventListener("input", dengar, true);
        rjdCariTunggu_(function () {
          if (urut !== RJD_CARI.urutJalan || ketik) return true;
          try { jawab = buka.apply(window, l.slice(2)); } catch (e) { jawab = "Gagal membuka \u201C" + nama + "\u201D: " + (e && e.message || e); }
          if (!jawab && !kabar) { kabar = true; rjdCariKabar_("Membuka " + nama + " \u2026"); }
          return jawab;
        }, function () { return (w.ulang ? w.ulang - w.mulai : 0) + RJD_CARI_TUNGGU_SIAP_MS; }, function () {   // dimuat ulang = dihitung dari sana lagi
          document.removeEventListener("input", dengar, true);
          if (urut !== RJD_CARI.urutJalan) return;
          if (ketik) { rjdCariKabar_("Anda mulai mengetik di halaman ini, jadi \u201C" + nama + "\u201D tidak dibuka. Pilih lagi lewat Cari kalau masih perlu.", false, 7000); return; }
          if (jawab !== true) { rjdCariKabar_(jawab || "\u201C" + nama + "\u201D belum bisa ditampilkan: data halaman ini belum selesai dimuat. Tunggu sebentar, lalu pilih lagi lewat Cari.", true); return; }
          lanjut();
        });
        return;
      }
      rjdCariTunggu_(function () { return rjdCariTampak_(l[1]); }, RJD_CARI_TUNGGU_ELEMEN_MS, function (ada) {
        if (urut !== RJD_CARI.urutJalan) return;
        var el = ada ? document.querySelector(l[1]) : null;
        if (!el) { rjdCariKabar_("Tabnya sudah terbuka, tapi bagian \u201C" + nama.split(" \u203A ").pop() + "\u201D tidak tampil \u2014 datanya belum ada atau akun ini tidak melihatnya.", true); return; }
        if (l[0] === "k") el.click(); else rjdCariGulir_(el);
        lanjut();
      });
    })();
  });
}
/** Saat halaman dimuat: jalankan tujuan yang dititipkan halaman sebelumnya (sekali, dan hanya kalau masih segar). */
function rjdCariAmbilTitipan_() {
  var raw = null;
  try { raw = sessionStorage.getItem(RJD_CARI_KUNCI_TITIP); if (raw) sessionStorage.removeItem(RJD_CARI_KUNCI_TITIP); } catch (e) { return; }
  if (!raw) return;
  var o = null;
  try { o = JSON.parse(raw); } catch (e) { return; }
  if (!o || (typeof o.id !== "string" && typeof o.n !== "string") || !(Date.now() - Number(o.t) < RJD_CARI_UMUR_TITIP_MS)) return;
  var t = typeof o.id === "string" ? rjdCariAmbil_(o.id) : rjdCariDataTujuan_(o);   // barang: langkahnya disusun ulang dari nomornya
  if (!t || t.path !== rjdCariPathIni_()) return;
  rjdCariJalankan_(t, RJD_CARI_TUNGGU_SIAP_MS);
}
/* ============================================================
 * PENCARIAN DATA -- tahap 2 kotak Cari (permintaan Femri 12 Des 2026): nomor order / PO, invoice, surat jalan, nama klien.
 *
 * Ketik nomor, artikel, atau klien -> barangnya tampil, dikelompokkan, order yang masih berjalan paling atas. Order atau klien dipilih ->
 * kartu "mau dibuka di mana", tempat yang terakhir dipakai terpilih lebih dulu. "inara packing" langsung menawarkan order itu di
 * Packing. Invoice dan surat jalan langsung terbuka.
 *
 * CARA KERJA
 *  - Daftar nomornya SATU jawaban server (getIndeksCari, butuh gs indeks-cari.js): tanpa rupiah, dan hanya jenis yang halamannya boleh
 *    dibuka peran ini. Disimpan di snapshot browser per email, dicari di sini tiap ketukan. Kotak dibuka = daftar tersimpan dipakai
 *    seketika, yang baru diambil di latar. Server gagal / belum punya rutenya / peran tanpa satu jenis pun = kotak bekerja seperti tahap 1.
 *  - Daftar yang mungkin BASI tidak pernah dipakai untuk berkata "tidak ada": diambil ulang dulu (paling sering sekali semenit).
 *    Sesudah ada yang disimpan dari SIMPRO di browser ini (ditandai penjaga fetch) atau Perbarui ditekan, STATUS disembunyikan sampai
 *    data segar tiba: nomornya tetap bisa dibuka, statusnya belum tentu benar. Jenis yang gagal dibaca server tetap tanpa status.
 *    "Belum ada invoice", "order sudah Selesai", dan sejenisnya lebih ketat lagi (rjdCariPasti_): hanya dari daftar yang baru tiba dan utuh.
 *  - Beberapa tab browser berbagi satu simpanan: kotak dibuka atau tabnya dilihat lagi = simpanan yang lebih baru dipakai, dan jawaban
 *    server yang lebih TUA daripada yang dipegang tidak menggantikannya.
 *  - RJD_CARI_TEMPAT = ke mana sebuah order / klien bisa dibuka. Nama, kata kunci, dan IZIN tiap tempat diambil dari tujuan padanannya di
 *    RJD_CARI_TUJUAN: tab yang ganti nama atau ganti area tidak perlu diubah di dua tempat.
 *  - Pindah halaman: yang dititipkan hanya jenis, id tempat, dan nomornya; langkahnya disusun ulang dari tabel di sini. Langkah "t"
 *    memanggil pembuka (rjdCariBuka...) berulang sampai barangnya ada di daftar halaman itu, dan MENGATAKAN kalau tidak ketemu.
 *  - Daftar di halaman yang lama terbuka bisa lebih tua daripada daftar di sini, dan sesudah menyimpan ia dikosongkan tanpa dimuat lagi:
 *    pembukanya menjalankan Refresh halaman itu sendiri, sekali per pilihan, sebelum berkata "tidak ada" (rjdCariSiapkan_).
 *
 * PENJAGA: uji/jalan214.py membuka tiap tempat di halaman berdata dan mencocokkan barang yang benar-benar tampil.
 * ============================================================ */

/** hal = tujuan halaman asalnya; salah satu boleh dibuka = jenisnya boleh dicari (sama dengan INDEKS_CARI_RUTE di server, penjaga sebenarnya). */
var RJD_CARI_JENIS = {
  po:    { judul: "Order",       batas: 5, sebut: "nomor order", kata: "order orderan po pesanan",   hal: ["hal-orderlist", "hal-produksi", "hal-invoice"] },
  klien: { judul: "Klien",       batas: 3, sebut: "klien",       kata: "klien pelanggan customer",   hal: ["hal-orderlist", "hal-produksi", "hal-invoice"] },
  inv:   { judul: "Invoice",     batas: 4, sebut: "invoice",     kata: "invoice inv tagihan faktur", hal: ["hal-invoice"] },
  sj:    { judul: "Surat jalan", batas: 4, sebut: "surat jalan", kata: "surat jalan sj",             hal: ["hal-pengiriman"] }
};
var RJD_CARI_URUT_JENIS = ["po", "klien", "inv", "sj"];
var RJD_CARI_KATA_SAMBUNG = " di ke dari untuk yang dan no nomor nomer ";
/**
 * "Mau dibuka di mana": [id, tujuan padanan, kelompok, keterangan, kata kunci tambahan, nama kalau bukan nama tujuannya].
 * Kelompok kosong = tidak ditampilkan sampai diketik (kartunya jadi daftar 26 baris kalau semuanya tampil).
 * Yang tidak ada di sini memang tidak per order: Riwayat, SOP, Orderan Masuk, Master, Beli, Daftar Selisih.
 */
var RJD_CARI_TEMPAT = {
  po: [
    ["jalan", "produksi-order", "Produksi", "dari pola sampai kirim", "progres PO, sampai mana", "Perjalanan order"],
    ["lprpo", "produksi-laporan-lprpo", "Produksi", "potong, line, setor, QC, kirim"],
    ["detail", "produksi-orderan-detailorder", "Produksi", "rincian warna & size"],
    ["marker", "produksi-polamarker-marker", "Produksi"],
    ["cutting", "hal-cutting", "Produksi"],
    ["bagi", "produksi-loading-bagi", "Produksi"],
    ["qc", "produksi-finishing-qc", "Produksi"],
    ["kemas", "produksi-packing-kemas", "Produksi"],
    ["kirim", "pengiriman-daftar", "Kirim & tagih"],
    ["sjbaru", "pengiriman-buat", "Kirim & tagih", "", "surat jalan baru"],
    ["invoice", "invoice-daftar", "Kirim & tagih", "", "tagihan, faktur, piutang, pembayaran, lunas, cetak invoice", "Invoice PO ini"],
    ["spk", "hal-produksi", "Cetak", "", "cetak spk, print", "SPK"],
    ["orderan", "hal-orderlist", "", "edit PO, proforma"],
    ["pola", "produksi-polamarker-pola", ""],
    ["sampel", "produksi-sampel-tab", ""],
    ["approval", "produksi-sampel-approval", ""],
    ["gelar", "produksi-cutting-gelar", ""],
    ["potong", "produksi-cutting-tab", ""],
    ["qcpotong", "produksi-cutting-qcpot", ""],
    ["siapkan", "produksi-loading-siapkan", ""],
    ["keluar", "produksi-loading-keluar", ""],
    ["rekap", "produksi-loading-spkrekap", ""],
    ["konfpot", "produksi-sewing-konfpot", ""],
    ["qcjahit", "produksi-sewing-qcjahit", ""],
    ["setor", "produksi-sewing-setor", ""],
    ["konfset", "produksi-finishing-konfset", ""],
    ["btj", "produksi-finishing-btj", ""],
    ["qcring", "produksi-finishing-qcring", ""],
    ["stok", "produksi-packing-stok", ""],
    ["terkirim", "produksi-packing-terkirim", ""],
    ["biaya", "kas-biaya", ""]
  ],
  klien: [
    ["orderan", "hal-orderlist", "Buka untuk klien ini"],
    ["invoice", "invoice-daftar", "Buka untuk klien ini", "", "tagihan, faktur, piutang, pembayaran, lunas", "Invoice"],
    ["kirim", "pengiriman-daftar", "Buka untuk klien ini"],
    ["portal", "hal-tracking", "Buka untuk klien ini", "yang dilihat klien"]
  ]
};
var RJD_CARI_KUNCI_BASI = "rjd_cari_basi", RJD_CARI_KUNCI_TEMPAT = "rjd_cari_tempat", RJD_CARI_NAMA_SNAP = "cari_nomor";
var RJD_CARI_JEDA_AMBIL_MS = 60000;      // kotak dibuka berulang: daftar semuda ini tidak diminta lagi
var RJD_CARI_PERIKSA_TUNDA_MS = 600;     // "tidak ketemu" diperiksa ke server sesudah orangnya berhenti mengetik
var RJD_CARI_PERIKSA_LAGI_MS = 60000;
var RJD_CARI_PASTI_MS = 300000;          // "belum ada ..." hanya dari daftar yang tiba kurang dari lima menit lalu
var RJD_CARI_ULANG_MS = 12000;           // daftar halaman tujuan belum juga tiba: diminta sekali lagi
/** keadaan: "" hidup | "mati" (belum login, peran tanpa jenis, atau server belum punya rutenya). isi = jawaban server, indeks = olahannya. */
var RJD_CARI_DATA = { keadaan: "mati", email: "", isi: null, indeks: null, mentah: "", versi: 0, waktu: 0, galat: null, tiba: 0, periksa: 0, jalan: false, segar: false, pesan: "", sesiHabis: false, urut: 0, tunda: 0 };

/* ---------- daftar nomor: ambil, simpan, tandai basi ---------- */

/** Jenis yang boleh dicari peran ini, urut tampil. */
function rjdCariDataJenis_() {
  var siapa = rjdCariPeran_(), tahu = {};
  var boleh = function (id) { if (!(id in tahu)) { var t = rjdCariAmbil_(id); tahu[id] = !!t && rjdCariBoleh_(t, siapa); } return tahu[id]; };
  return RJD_CARI_URUT_JENIS.filter(function (j) { return RJD_CARI_JENIS[j].hal.some(boleh); });
}
/**
 * Dipanggil penjaga fetch untuk SETIAP aksi tulis: saat dikirim (halamannya bisa ditutup sebelum jawabannya tiba) dan sekali lagi saat
 * dijawab (daftar yang diambil di antaranya belum memuatnya). Tanpa daftar nama aksi -- daftar seperti itu selalu kurang satu.
 */
function rjdCariTandaiBasi_() {
  try { localStorage.setItem(RJD_CARI_KUNCI_BASI, String(Date.now())); } catch (e) { /* private mode: "tidak ada" tetap diperiksa ulang ke server */ }
}
function rjdCariBasi_() { try { return localStorage.getItem(RJD_CARI_KUNCI_BASI) || ""; } catch (e) { return ""; } }
/**
 * Status (berjalan / selesai / lunas) jenis ini di daftar yang tampil belum tentu benar: ada yang baru disimpan, Perbarui sedang berjalan, atau server
 * gagal membaca jenisnya (yang tampil = daftar sebelumnya).
 */
function rjdCariStatusRagu_(j) { var D = RJD_CARI_DATA; return rjdCariBasi_() !== "" || (D.jalan && D.segar) || !!(D.galat && D.galat[j]); }
/** Boleh berkata "belum ada ..." atau "order sudah Selesai": daftar jenis ini baru tiba, utuh, dan tidak ada yang menggantikannya. Selain itu diam. */
function rjdCariPasti_(j) {
  var D = RJD_CARI_DATA;
  return !!D.isi && !!D.isi[j] && !rjdCariStatusRagu_(j) && !D.jalan && !D.pesan && Math.abs(Date.now() - D.tiba) < RJD_CARI_PASTI_MS;
}

/** Kotak dibuka: pakai yang tersimpan, ambil yang baru di latar. */
function rjdCariDataBuka_() {
  var D = RJD_CARI_DATA, email = rjdEmailLogin_();
  if (D.email !== email) { D.email = email; D.isi = D.indeks = D.galat = null; D.mentah = ""; D.waktu = D.tiba = D.periksa = 0; D.pesan = ""; D.sesiHabis = false; D.tanpaRute = false; D.urut++; D.jalan = false; }
  D.keadaan = !D.tanpaRute && email && rjdApiUrlMenu_() && rjdCariDataJenis_().length ? "" : "mati";
  if (D.keadaan === "mati") return;
  // Simpanan browser dilihat tiap kali: tab lain bisa sudah mengambil yang lebih baru (dan menghapus tanda basinya).
  var s = rjdSnapshotBaca_(RJD_CARI_NAMA_SNAP, 14 * 24 * 60);
  try { if (s && s.data && (!D.indeks || Number(s.data.waktu) > D.waktu) && rjdCariDataTerima_(s.data)) D.tiba = s.waktu.getTime(); }
  catch (e) { /* simpanan rusak / bentuk rilis lama: yang dipegang tetap dipakai, atau diambil di bawah; kotaknya tetap terbuka */ }
  var basi = rjdCariBasi_() !== "";
  if (D.jalan && (D.segar || !basi)) return;
  if (basi || !D.indeks || !(Math.abs(Date.now() - D.tiba) < RJD_CARI_JEDA_AMBIL_MS)) rjdCariDataAmbil_(basi);
}
/** segar = server membuang simpanannya dulu (5 menit). Permintaan yang lebih baru membatalkan jawaban yang lebih lama. */
function rjdCariDataAmbil_(segar) {
  var D = RJD_CARI_DATA, urut = ++D.urut, tanda = rjdCariBasi_();
  clearTimeout(D.tunda);
  D.jalan = true; D.segar = segar; D.pesan = ""; D.sesiHabis = false;
  rjdCariDataTampil_();
  // rjdDiam: permintaan latar. Sesi yang habis dikatakan di kaki kotak ini, bukan lapisan penuh layar di atas isian yang belum disimpan.
  fetch(rjdApiUrlMenu_(), { method: "POST", rjdDiam: true, body: JSON.stringify({ idToken: rjdBacaTokenStaff_(), action: "getIndeksCari", payload: { segar: segar } }) })
    .then(function (r) { return r.json(); })
    .then(function (d) { return { d: d || {} }; }, function (e) { return { e: e }; })   // hanya galat jaringan / jawaban bukan JSON; galat tampilan di bawah tidak ikut tertangkap
    .then(function (h) {
      if (urut !== D.urut) return;
      D.jalan = false;
      if (segar) D.periksa = Date.now();
      var d = h.d, galat = d ? String(d.error || "") : "";
      if (d && d.success && rjdCariDataTerima_(d, segar)) {
        D.tiba = Date.now();
        rjdSnapshotSimpan_(RJD_CARI_NAMA_SNAP, { po: D.isi.po, klien: D.isi.klien, inv: D.isi.inv, sj: D.isi.sj, waktu: D.waktu, galat: D.galat });
        // tanda yang dibaca SEBELUM mengambil sudah terpenuhi; yang lebih baru (ada yang menyimpan lagi sementara itu) dibiarkan
        if (segar && rjdCariBasi_() === tanda) { try { localStorage.removeItem(RJD_CARI_KUNCI_BASI); } catch (e) { /* private mode */ } }
      } else if (d && d.success) { D.tanpaRute = true; D.keadaan = "mati"; D.isi = D.indeks = null; }   // server lama: aksinya dijawab rute lain
      else if (d && (d.sesiHabis || /login gagal diverifikasi|belum login/i.test(galat))) { D.sesiHabis = true; D.pesan = "Sesi login berakhir — muat ulang halaman, lalu masuk lagi"; }
      else D.pesan = "Daftar nomor gagal " + (D.indeks ? "diperbarui" : "diambil") + (d ? ": " + (galat || "jawaban server kosong").slice(0, 140) : h.e instanceof SyntaxError ? " — jawaban server tidak terbaca" : " — sambungan ke server terputus");
      rjdCariDataTampil_();
    });
}
/** Jawaban server (atau snapshot) -> indeks. false = bentuknya bukan daftar nomor. Jenis yang gagal dibaca server memakai yang lama. */
function rjdCariDataTerima_(d, segar) {
  var D = RJD_CARI_DATA, isi = {}, ada = false;
  if (!(Number(d.waktu) > 0)) return false;
  RJD_CARI_URUT_JENIS.forEach(function (j) {
    if (Array.isArray(d[j])) { isi[j] = d[j]; ada = true; }
    else if (d.galat && d.galat[j] && D.isi && D.isi[j]) isi[j] = D.isi[j];
  });
  if (!ada) return false;
  // Simpanan bersama di server bisa lebih TUA daripada yang dipegang (dibaca untuk orang lain lebih dulu, tersimpan belakangan): yang baru dipertahankan.
  // Yang diminta segar selalu dipakai -- itu juga jalan keluar kalau jam di simpanan browser ternyata ngawur.
  if (!segar && D.indeks && Number(d.waktu) < D.waktu && RJD_CARI_URUT_JENIS.every(function (j) { return !D.isi[j] === !isi[j]; })) return true;
  var mentah = JSON.stringify(isi), indeks = D.indeks && mentah === D.mentah ? D.indeks : rjdCariIndeksOlah_(isi);   // bentuk yang rusak melempar DI SINI, sebelum satu pun dipakai
  if (indeks !== D.indeks) D.versi++;
  D.waktu = Number(d.waktu); D.galat = d.galat || null; D.isi = isi; D.mentah = mentah; D.indeks = indeks;
  return true;
}
/** Sesudah daftar berubah / mulai diambil: kaki selalu, hasil hanya kalau isinya memang lain (gulir dan sorot orangnya tidak diganggu). */
function rjdCariDataTampil_() {
  rjdCariKakiNomor_(); rjdCariPetunjukIsian_();
  var isian = document.getElementById("rjd-cari-isian"), wadah = document.getElementById("rjd-cari-daftar");
  if (!RJD_CARI.buka || !isian || RJD_CARI.cap === rjdCariCap_()) return;
  if (!RJD_CARI.kartu && rjdCariNorm_(isian.value).length < 2) return;   // daftar awal tidak memuat nomor
  var b = RJD_CARI.hasil[RJD_CARI.pilih], gulir = wadah.scrollTop;
  RJD_CARI.pegang = RJD_CARI.pilih > 0 && b ? rjdCariKunciBaris_(b) : "";   // sudah digeser: tetap di baris itu; belum: yang teratas
  rjdCariRender_();
  wadah.scrollTop = gulir;
}
function rjdCariCap_() {
  var D = RJD_CARI_DATA;
  return [D.keadaan, D.versi, D.indeks ? 1 : 0, RJD_CARI_URUT_JENIS.map(function (j) { return rjdCariStatusRagu_(j) ? 1 : 0; }).join(""), D.jalan ? 1 : 0, D.pesan ? 1 : 0].join("|");
}

/* ---------- indeks dan pencocokan ---------- */

function rjdCariTeks_(s) { return String(s == null ? "" : s).trim(); }
/** Satu medan yang dicari. nomor = INV-2609.011 juga ketemu lewat "2609011", "inv2609011", dan "11". label = disebut di baris kalau cocoknya hanya di sini. */
function rjdCariMedan_(s, nomor, label) {
  var t = rjdCariNorm_(s), inti = nomor ? t.replace(/^(inv|sj|po) /, "") : t;
  var tanpaNol = nomor ? inti.split(" ").filter(function (k) { return /^0+[1-9]/.test(k); }).map(function (k) { return k.replace(/^0+/, ""); }) : [];
  return { teks: " " + [inti].concat(tanpaNol).join(" ") + " ", rapat: nomor ? [t.replace(/ /g, ""), inti.replace(/ /g, "")] : [], label: label || "" };
}
/**
 * Jawaban server -> barang yang siap dicari. petaPO berkunci ID apa adanya (kartu), petaNomor berkunci nomor terpangkas (invoice & surat jalan menyebut
 * ordernya begitu). poAkhir, sjAkhir = baris terakhir milik satu klien di sheet: bukti yang dicari pembuka di halaman tujuan (rjdCariSiapkan_).
 */
function rjdCariIndeksOlah_(isi) {
  var o = { po: [], klien: [], inv: [], sj: [], petaPO: Object.create(null), petaNomor: Object.create(null), petaKlien: Object.create(null) }, teks = rjdCariTeks_;
  (isi.klien || []).forEach(function (r, i) {
    var nama = teks(r[1]) || teks(r[0]);
    var x = { j: "klien", id: teks(r[0]), nomor: nama, urut: i, tgl: "", peringkat: 0, tanda: " ", order: 0, berjalan: 0, inv: 0, belum: 0, poAkhir: "", sjAkhir: "", medan: [rjdCariMedan_(nama), rjdCariMedan_(r[0], false, "ID " + teks(r[0]))] };
    o.klien.push(x); o.petaKlien[x.id] = x;
  });
  var namaKlien = function (id) { return o.petaKlien[id] ? o.petaKlien[id].nomor : id; };
  (isi.po || []).forEach(function (r, i) {
    var status = teks(r[4]), batal = /cancel|batal/i.test(status), tutup = batal || /selesai/i.test(status), klien = teks(r[2]), nk = namaKlien(klien);
    // id = APA ADANYA dari sheet (halaman tujuan mengirimnya balik ke server); nomor = yang ditampilkan
    var x = { j: "po", id: String(r[0]), nomor: teks(r[0]), klien: klien, nk: nk, artikel: teks(r[3]), status: status, tutup: tutup, tgl: teks(r[5]), urut: i, peringkat: batal ? 2 : tutup ? 1 : 0,
      tanda: " " + rjdCariNorm_(status) + (batal ? " batal cancel dibatalkan " : tutup ? " " : " berjalan aktif "), inv: [], invLain: [], invBatal: 0, sj: 0, sjs: [],
      medan: [rjdCariMedan_(r[0], true), rjdCariMedan_(r[3]), Object.assign(rjdCariMedan_(nk), { klien: true }), rjdCariMedan_(r[1], true, "No Pesanan " + teks(r[1]))] };
    o.po.push(x); o.petaPO[x.id] = x;
    if (!o.petaNomor[x.nomor] || x.id === x.nomor) o.petaNomor[x.nomor] = x;   // dua ID yang cuma beda spasi: yang ditulis persis menang
    var k = o.petaKlien[klien]; if (k) { k.order++; k.poAkhir = x.nomor; if (!tutup) k.berjalan++; }
  });
  (isi.inv || []).forEach(function (r, i) {
    var id = teks(r[0]), po = teks(r[1]), klien = teks(r[2]), s = r[4], artikel = teks(r[3]), nk = namaKlien(klien), p = o.petaNomor[po], k = o.petaKlien[klien];
    var lain = (Array.isArray(r[6]) ? r[6] : []).map(teks);   // order lain yang ikut ditagih: halaman Invoice hanya menampilkan order kepalanya
    o.inv.push({ j: "inv", id: id, nomor: id, po: po, lain: lain, klien: klien, nk: nk, status: s, tgl: teks(r[5]), urut: i, peringkat: s === "X" ? 2 : s === "L" ? 1 : 0,
      medan: [rjdCariMedan_(r[0], true), rjdCariMedan_(po, true), rjdCariMedan_(nk), rjdCariMedan_(artikel, false, artikel.slice(0, 60))].concat(lain.map(function (q) { return rjdCariMedan_(q, true, "juga menagih " + q); })) });
    if (p) { if (s === "X") p.invBatal++; else p.inv.push(id); }
    if (s === "X") return;
    lain.forEach(function (q) { if (o.petaNomor[q]) o.petaNomor[q].invLain.push(id); });
    if (k) { k.inv++; if (s !== "L") k.belum++; }
  });
  (isi.sj || []).forEach(function (r, i) {
    var po = teks(r[1]), p = o.petaNomor[po], batal = !!r[3];
    o.sj.push({ j: "sj", id: teks(r[0]), nomor: teks(r[0]), po: po, adaPO: !!p, status: batal ? "X" : "", tgl: teks(r[2]), urut: i, peringkat: batal ? 1 : 0,
      medan: [rjdCariMedan_(r[0], true), rjdCariMedan_(po, true)].concat(p ? [rjdCariMedan_(p.nk, false, p.nk), rjdCariMedan_(p.artikel, false, p.artikel.slice(0, 60))] : []) });
    if (!p) return;
    p.sjs.push(teks(r[0])); if (!batal) p.sj++;
    if (o.petaKlien[p.klien]) o.petaKlien[p.klien].sjAkhir = teks(r[0]);
  });
  return o;
}
/** Satu kata terhadap teks " a b c ": 0 kata utuh, 1 awal kata, 2 potongan di tengah (>= 3 huruf), -1 tidak ada. */
function rjdCariMutu_(teks, k) {
  if (teks.indexOf(" " + k + " ") !== -1) return 0;
  if (teks.indexOf(" " + k) !== -1) return 1;
  return k.length >= 3 && teks.indexOf(k) !== -1 ? 2 : -1;
}
/** Kata status yang dikenali satu barang. "lunas" tanpa "belum" = hanya yang lunas. */
function rjdCariTanda_(x, kata) {
  if (x.j === "po" || x.j === "klien") return x.tanda;
  if (x.status === "X") return " batal dibatalkan ";
  if (x.j === "sj") return " ";
  var belum = kata.some(function (k) { return k.length >= 3 && "belum".indexOf(k) === 0; });
  return x.status === "L" ? (belum ? " " : " lunas dibayar ") : (belum ? " belum lunas dibayar bayar " : " ");
}
/**
 * Nilai satu barang terhadap kata-kata ketikan. Kata IDENTITAS (nomor, No Pesanan, artikel, klien) yang menentukan barangnya; kata jenis
 * ("invoice", "sj"), kata status ("lunas", "selesai"), dan kata sambung cuma pelengkap -- sendirian tidak menghasilkan apa-apa (null).
 * mutu = yang terburuk dari kata identitasnya (inti); sisa = kata yang tidak dikenali barang ini; kena = kata berarti yang cocok; lewat = medan tak
 * terlihat yang membuatnya cocok (disebut di barisnya, supaya alasan sebuah hasil selalu terbaca); sendiri = semua katanya cocok dengan
 * barangnya sendiri, tidak ada yang cuma cocok dengan nama kliennya.
 */
function rjdCariNilai_(x, kata) {
  var h = { mutu: 0, inti: [], sisa: [], kena: 0, lewat: "", jenis: false, sendiri: true }, panjang = false, tanda = rjdCariTanda_(x, kata), jenis = " " + RJD_CARI_JENIS[x.j].kata + " ";
  var pelengkap = function (teks, k) { var m = rjdCariMutu_(teks, k); return m === 0 || (m === 1 && k.length >= 3); };
  kata.forEach(function (k) {
    var angka = /[0-9]/.test(k), terbaik = -1, label = "", lewatKlien = false;
    x.medan.forEach(function (md) {
      var m = rjdCariMutu_(md.teks, k);
      if (m !== 0 && angka && k.length >= 4) md.rapat.forEach(function (r) { var n = r === k ? 0 : r.indexOf(k) === 0 ? 1 : -1; if (n !== -1 && (m === -1 || n < m)) m = n; });
      if (m === -1) return;
      if (terbaik === -1 || m < terbaik || (label && !md.label && m === terbaik)) { terbaik = m; label = md.label; lewatKlien = !!md.klien; }
    });
    if (terbaik !== -1) {
      h.inti.push(k); h.mutu = Math.max(h.mutu, terbaik); if (k.length >= 2) panjang = true;
      if (label && !h.lewat) h.lewat = label;
      if (lewatKlien) h.sendiri = false;
      if (terbaik < 2 && (angka || k.length >= 3)) h.kena++;
      return;
    }
    if (pelengkap(jenis, k)) { h.jenis = true; h.kena++; return; }
    if (pelengkap(tanda, k)) { h.kena++; return; }
    if (RJD_CARI_KATA_SAMBUNG.indexOf(" " + k + " ") !== -1) return;
    h.sisa.push(k);
  });
  return h.inti.length && (panjang || h.jenis) ? h : null;
}
/** Kata identitasnya, dan hanya itu, menyebut nomor atau nama barang ini dengan lengkap: "261204/Inara packing" persis untuk 261204/Inara, bukan untuk 261204/Inara (2). */
function rjdCariPersis_(h) {
  var inti = " " + h.inti.join(" ") + " ", rapat = h.inti.join("");
  return h.x.medan.some(function (m) { return (m.rapat.length > 0 || h.x.j === "klien") && (m.teks === inti || (rapat.length >= 4 && m.rapat.indexOf(rapat) !== -1)); });
}
/** Persis dulu, lalu yang masih berjalan / belum lunas, lalu kata utuh sebelum awal kata, lalu yang terbaru. Klien: abjad. */
function rjdCariUrutData_(a, b) {
  var awal = (b.persis - a.persis) || (a.x.peringkat - b.x.peringkat) || (a.mutu - b.mutu);
  if (awal) return awal;
  if (a.x.j === "klien") return (a.x.nomor.toLowerCase() < b.x.nomor.toLowerCase() ? -1 : 1);
  return (a.x.tgl < b.x.tgl ? 1 : a.x.tgl > b.x.tgl ? -1 : 0) || b.x.urut - a.x.urut;
}

/* ---------- tempat sebuah order / klien bisa dibuka ---------- */

/** Tempat yang boleh dibuka peran ini. Bentuknya sama dengan tujuan (label, kunci), jadi rjdCariSaring_ bisa menyaringnya. */
function rjdCariTempatBoleh_(jenis) {
  var siapa = rjdCariPeran_(), out = [];
  RJD_CARI_TEMPAT[jenis].forEach(function (b) {
    var t = rjdCariAmbil_(b[1]); if (!t || !rjdCariBoleh_(t, siapa)) return;
    out.push({ id: b[0], nama: b[5] || t.label.split(" › ").pop(), label: b[5] || t.label, kelompok: b[2], ket: b[3] || "", kunci: (b[5] ? "" : t.kunci + ", ") + (b[4] || "") });
  });
  return out;
}
/**
 * Keterangan satu tempat untuk satu barang; mati = alasan kenapa tidak bisa dibuka (barisnya tampil redup, tidak hilang diam-diam); tiada = keterangannya
 * "belum ada ...": tempatnya tetap bisa dibuka. Keduanya hanya dari daftar yang pasti (rjdCariPasti_) -- kalau tidak, barisnya tanpa keterangan.
 */
function rjdCariTempatKet_(x, id) {
  var punya = function (j) { return !!RJD_CARI_DATA.isi[j]; };
  if (x.j === "klien") {
    if (id === "orderan") return { ket: rjdCariOrderKlien_(x) };
    if (id === "invoice" && punya("inv") && (x.inv || rjdCariPasti_("inv"))) return { ket: x.inv ? x.inv + " invoice" + (x.belum && !rjdCariStatusRagu_("inv") ? ", " + x.belum + " belum lunas" : "") : "belum ada invoice" };
    return {};
  }
  if ((id === "sjbaru" || id === "cutting") && x.tutup && rjdCariPasti_("po")) return { mati: "order sudah " + x.status };
  if (id === "kirim" && punya("sj")) return x.sj ? { ket: x.sj + " surat jalan" } : rjdCariPasti_("sj") ? { ket: "belum ada surat jalan", tiada: true } : {};
  if (id === "invoice" && punya("inv")) {
    var lain = x.invLain.length ? "di " + x.invLain.join(", ") + " bersama order lain" : "";
    if (x.inv.length || lain) return { ket: (x.inv.length ? x.inv.length + " invoice" + (lain ? ", dan " : "") : "") + lain };
    return rjdCariPasti_("inv") ? { ket: "belum ada invoice" + (x.invBatal ? " (" + x.invBatal + " dibatalkan)" : ""), tiada: true } : {};
  }
  return {};
}
function rjdCariOrderKlien_(x) {
  return !x.order ? (rjdCariPasti_("po") ? "belum ada order" : "") : x.order + " order" + (rjdCariStatusRagu_("po") || !x.berjalan ? "" : x.berjalan === x.order ? ", masih berjalan" : ", " + x.berjalan + " masih berjalan");
}
/** Tempat yang memuat SEMUA kata sisa. Yang cocok di NAMA-nya mengalahkan yang cuma cocok di jalur atau kata kuncinya. */
function rjdCariTempatCocok_(semua, sisa) {
  var terbaik = 9;
  var nilai = semua.map(function (t) {
    var nama = " " + rjdCariNorm_(t.nama) + " ", teks = " " + rjdCariNorm_(t.label + " " + t.kunci) + " ", n = 0;
    sisa.forEach(function (k) {
      var a = rjdCariMutu_(nama, k), b = rjdCariMutu_(teks, k);
      if (a !== 0 && a !== 1) n = Math.max(n, b === 0 || b === 1 ? 1 : 9);
    });
    terbaik = Math.min(terbaik, n);
    return n;
  });
  return terbaik === 9 ? [] : semua.filter(function (t, i) { return nilai[i] === terbaik; });
}
/** Tempat terakhir yang dipakai orang di browser ini, per jenis barang. */
function rjdCariTempatAkhir_(jenis, simpan) {
  var o = {};
  try { o = JSON.parse(localStorage.getItem(RJD_CARI_KUNCI_TEMPAT) || "{}") || {}; } catch (e) { o = {}; }
  if (simpan) { o[jenis] = simpan; try { localStorage.setItem(RJD_CARI_KUNCI_TEMPAT, JSON.stringify(o)); } catch (e) { /* private mode: tidak diingat */ } }
  return typeof o[jenis] === "string" ? o[jenis] : "";
}
/**
 * Tujuan yang bisa dijalankan rjdCariKe_ untuk satu barang. o = { d: jenis, x: id tempat, n: nomor / id apa adanya, m: teks pendamping, b: bukti }. Hanya
 * dari teks, karena di halaman berikutnya daftar nomornya belum tentu ada. m: klien = namanya; invoice order = satu-satunya invoice; sj = PO-nya.
 * b = nomor yang diketahui kotak ini dan semestinya sudah termuat di sana (kalau belum, daftar halamannya lebih tua: rjdCariSiapkan_).
 * Tabnya dibuka dengan langkah tujuan padanannya sendiri; yang ditambahkan di sini hanya pembuka barangnya.
 */
function rjdCariDataTujuan_(o) {
  if (RJD_CARI_URUT_JENIS.indexOf(o.d) === -1) return null;
  var id = String(o.n == null ? "" : o.n), nomor = id.trim(), lain = rjdCariTeks_(o.m), bukti = (Array.isArray(o.b) ? o.b : []).map(rjdCariTeks_).filter(Boolean), b = { inv: ["", "invoice-daftar"], sj: ["", "pengiriman-daftar"] }[o.d] || null;
  (RJD_CARI_TEMPAT[o.d] || []).forEach(function (r) { if (r[0] === o.x) b = r; });
  var t = b && nomor ? rjdCariAmbil_(b[1]) : null;
  if (!t) return null;
  var kunci = o.d + ":" + b[0], url = {   // halaman yang membaca nomornya dari alamat
    "po:cutting": "/p/cutting.html?po=" + encodeURIComponent(nomor),
    "po:spk": "/p/cetak.html?jenis=spk&id=" + encodeURIComponent(id),
    "klien:portal": "/p/tracking.html?klien=" + encodeURIComponent(nomor),
    "sj:": lain ? "" : "/p/cetak.html?jenis=suratjalan&id=" + encodeURIComponent(nomor)   // order-nya sudah tidak ada: Status Kirim tidak memuatnya, cetakannya masih
  }[kunci] || "";
  var pembuka = {
    "inv:": [["t", "rjdCariBukaInvoice_", nomor, nomor]],
    "sj:": [["t", "rjdCariBukaKirim_", lain, lain, nomor]],
    "po:orderan": [["t", "rjdCariBukaOrderan_", nomor, nomor]],
    "po:invoice": [["t", "rjdCariBukaInvoice_", nomor, lain, bukti]],
    "po:kirim": [["t", "rjdCariBukaKirim_", nomor, nomor, "", bukti]],
    "po:jalan": [["t", "pdBukaPO_", id]],
    "po:cutting": [["t", "rjdCariBukaCutting_", id]],
    "po:sjbaru": [["f", "krPilihPO", id]],
    "po:biaya": [["t", "rjdCariBukaBiaya_", id], ["g", "#ks-biaya-rinci"]],
    "klien:orderan": [["t", "rjdCariBukaOrderan_", lain, "", bukti]],
    "klien:invoice": [["t", "rjdCariBukaInvoice_", lain, "", bukti]],
    "klien:kirim": [["t", "rjdCariBukaKirim_", lain, "", "", bukti]]
  }[kunci];
  var tab = t.langkah.filter(function (l) { return l[0] === "f"; }), langkah = tab.concat(pembuka || []);
  if (!pembuka && tab.length === 1 && tab[0][1] === "spSwitchTab") langkah = [["f", "spPilihPO", id, tab[0][2]]];   // tab Produksi: order dipilih dan tabnya dibuka sekaligus
  return { id: t.id, path: t.path, label: b[0] ? (o.d === "klien" ? lain || nomor : nomor) + " › " + rjdCariNamaTempat_(b[5] || t.label.split(" › ").pop()) : nomor,
    langkah: langkah, url: url, baru: url.indexOf("/p/cetak.html") === 0, disini: kunci === "po:cutting", titip: { d: o.d, x: b[0], n: id, m: lain, b: bukti } };
}
function rjdCariNamaTempat_(nama) { return nama.replace(/ PO ini$/, ""); }   // "Invoice PO ini" di kartu; di belakang nomor ordernya cukup "Invoice"

/* ---------- menyusun baris ---------- */

var RJD_CARI_BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
function rjdCariTgl_(iso) { var p = String(iso || "").split("-"); return p.length === 3 && RJD_CARI_BULAN[p[1] - 1] ? Number(p[2]) + " " + RJD_CARI_BULAN[p[1] - 1] + " " + p[0] : ""; }
function rjdCariChip_(x) {
  if (rjdCariStatusRagu_(x.j)) return null;
  if (x.j === "po") return x.status ? { teks: x.status, kelas: x.tutup ? "" : " rjd-cari-chip-jalan" } : null;
  if (x.j === "inv") return x.status === "X" ? { teks: "Batal", kelas: "" } : x.status === "L" ? { teks: "Lunas", kelas: "" } : { teks: "Belum lunas", kelas: " rjd-cari-chip-belum" };
  return x.j === "sj" && x.status === "X" ? { teks: "Batal", kelas: "" } : null;
}
/** Order dengan banyak artikel: yang cocok dengan ketikannya didahulukan, selebihnya dihitung saja -- nama kliennya tidak boleh terdorong keluar. */
function rjdCariArtikel_(artikel, kata) {
  var isi = artikel.split(", "); if (artikel.length <= 60 || isi.length < 2) return artikel;
  var cocok = function (s) { var teks = " " + rjdCariNorm_(s) + " "; return (kata || []).some(function (k) { return rjdCariMutu_(teks, k) !== -1; }); };
  isi = isi.filter(cocok).concat(isi.filter(function (s) { return !cocok(s); }));
  for (var n = 1; n < isi.length && isi.slice(0, n + 1).join(", ").length <= 44; n++);
  return isi.slice(0, n).join(", ") + (n < isi.length ? ", +" + (isi.length - n) + " artikel" : "");
}
function rjdCariBawah_(x, lewat, kata) {
  var lain = x.j === "inv" ? x.lain.filter(function (q) { return lewat !== "juga menagih " + q; }).length : 0;   // order lain yang belum disebut di depan
  var isi = x.j === "po" ? [rjdCariArtikel_(x.artikel, kata), x.nk] : x.j === "klien" ? [rjdCariOrderKlien_(x)] : x.j === "inv" ? [x.po + (lain ? " + " + lain + " order lain" : ""), x.nk] : [x.po || "tanpa order", rjdCariTgl_(x.tgl)];
  return [lewat].concat(isi).filter(Boolean).join(" · ");
}
function rjdCariBaris_(b) {
  var x = b.x, o = { kunci: x.j + ":" + x.id, atas: x.nomor, bawah: rjdCariBawah_(x, b.lewat, b.kata), chip: rjdCariChip_(x), aksi: "kartu", j: x.j, id: x.id };
  if (x.j === "inv" || x.j === "sj") { o.aksi = "buka"; o.ke = rjdCariDataTujuan_({ d: x.j, n: x.id, m: x.j === "sj" ? (x.adaPO ? x.po : "") : "" }); }
  return o;
}
/** Nomor invoice terbaru yang memenuhi syarat (daftarnya sendiri urut menurut lunas / belum, bukan tanggal). */
function rjdCariInvTerbaru_(syarat) {
  return RJD_CARI_DATA.indeks.inv.filter(syarat).sort(function (a, b) { return a.tgl + a.id < b.tgl + b.id ? 1 : -1; }).map(function (x) { return x.id; })[0] || "";
}
/**
 * Barang + tempatnya. Teks pendamping yang ikut dititipkan: nama klien, atau nomor invoice kalau order itu hanya punya satu (atau hanya ditagih bersama order
 * lain: halaman Invoice tidak mengenalnya lewat nomor order ini, jadi invoicenya yang dibuka). Bukti: lihat rjdCariDataTujuan_.
 */
function rjdCariBarisTempat_(x, t) {
  var k = rjdCariTempatKet_(x, t.id), m = "", b = [];
  if (x.j === "klien") { m = x.nomor; b = t.id === "orderan" ? [x.poAkhir] : t.id === "kirim" ? [x.sjAkhir] : t.id === "invoice" ? [rjdCariInvTerbaru_(function (i) { return i.klien === x.id && i.status !== "X"; })] : []; }
  else if (t.id === "invoice") { m = x.inv.length ? (x.inv.length + x.invLain.length === 1 ? x.inv[0] : "") : rjdCariInvTerbaru_(function (i) { return x.invLain.indexOf(i.id) !== -1; }); b = x.inv; }
  else if (t.id === "kirim") b = x.sjs;
  return { kunci: x.j + ":" + x.id + "|" + t.id, aksi: "buka", j: x.j, tempat: t.id, nama: t.nama, ket: k.ket || t.ket, tiada: k.tiada ? k.ket : "", mati: k.mati || "",
    ke: rjdCariDataTujuan_({ d: x.j, x: t.id, n: x.id, m: m, b: b }) };
}
/** jadi = perakit baris: dipanggil sesudah dipotong, jadi ketikan yang cocok dengan ratusan barang hanya merakit yang tampil. */
function rjdCariPotong_(isi, kunci, batas, jadi) {
  batas += RJD_CARI.lebih[kunci] || 0;
  var semua = isi.length <= batas + 1;   // "Tampilkan 1 lainnya" memakan tempat yang sama dengan baris itu sendiri
  var baris = (semua ? isi : isi.slice(0, batas)).map(function (x) { return jadi ? jadi(x) : x; });
  return semua ? baris : baris.concat({ aksi: "lebih", kunci: "lebih:" + kunci, lebih: kunci, nama: "Tampilkan " + (isi.length - batas) + " lainnya" });
}
/** Berapa kata berarti yang mengawali kata di tujuan ini -- pembanding "yang mendekati" antara tujuan dan barang. */
function rjdCariKenaTempat_(t, kata) {
  var teks = " " + rjdCariNorm_(t.label + " " + t.kunci) + " ";
  return kata.filter(function (k) { var m = rjdCariMutu_(teks, k); return k.length >= 3 && (m === 0 || m === 1); }).length;
}

/**
 * Susunan hasil satu ketikan: [{ judul, baris, kaki }]; null = biarkan tampilan tahap 1 (tidak ada barang, atau daftarnya belum / tidak ada).
 *
 * Urutan: gabungan ("inara packing") > barang per jenis > halaman. Order mendahului klien, kecuali yang diketik memang nama atau ID kliennya dan
 * tidak ada order yang cocok sebaik itu dengan dirinya sendiri: "nusa raya" = PT Nusa Raya, lalu order-ordernya, yang berjalan lebih dulu. Nomor
 * atau ID yang cocok persis tidak ditafsirkan sebagai barang + tempat ("KL-NUS" bukan "order Nusa di Approval Klien").
 * Gabungan langsung terbuka dengan Enter, jadi pilihannya sempit: kalau ada yang nomornya diketik lengkap, hanya itu yang ditawarkan ("261029/Daster Ayu
 * packing" tidak pernah membuka 261029/Daster Ayu (2), juga kalau yang diketik sudah selesai); selain itu hanya yang kecocokannya terbaik ("a3" bukan A33).
 * Tujuan halaman didahulukan hanya kalau kecocokannya sama baik atau lebih baik
 * daripada barangnya: "kasbon" + Enter tetap membuka Kasbon walau suatu hari ada artikel bernama itu, sedangkan "mas" menaruh klien yang
 * namanya memuat kata MAS di atas Orderan Masuk (kata utuh mengalahkan awal kata).
 */
function rjdCariSusun_(ketik, daftar) {
  var D = RJD_CARI_DATA, kata = rjdCariNorm_(ketik).split(" ");
  var tempat = rjdCariSaring_(ketik, daftar), penuh = tempat.isi.length > 0 && !tempat.mendekati;
  if (!D.indeks) {
    if (!D.jalan || penuh) return null;
    return [{ judul: "Mengambil daftar nomor …", baris: tempat.isi, kaki: tempat.isi.length ? "" : '<p class="rjd-cari-kosong" id="rjd-cari-kosong">Sebentar, “' + rjdCariEsc_(ketik.trim()) + '” dicari di daftar nomor PO, invoice, surat jalan, dan klien.</p>' }];
  }
  var data = {}, calon = { po: [], klien: [] }, dekat = [], langsungJenis = false, mutuData = 9, persis = false;
  var jenis = rjdCariDataJenis_().filter(function (j) { return D.isi[j]; });
  jenis.forEach(function (j) {
    data[j] = [];
    D.indeks[j].forEach(function (x) {
      var h = rjdCariNilai_(x, kata); if (!h) return;
      h.x = x; h.kata = kata; h.persis = rjdCariPersis_(h);
      if (h.sisa.length) { if (calon[j]) calon[j].push(h); if (h.kena) dekat.push(h); return; }
      data[j].push(h); mutuData = Math.min(mutuData, h.mutu);
      if (h.jenis) langsungJenis = true;
      if (h.persis) persis = true;
    });
    data[j].sort(rjdCariUrutData_);
  });

  // Gabungan: kata yang tidak dikenali barangnya = tempatnya. "inara invoice" yang sudah menghasilkan invoice-nya tidak mengulanginya lewat order,
  // kecuali Buat Surat Jalan: itu membuat yang baru, jadi ditaruh SESUDAH yang sudah ada ("sj 2612" + Enter membuka surat jalannya).
  var gabung = [], buatBaru = [], sisaPakai = "";
  ["klien", "po"].forEach(function (j) {
    if (!data[j] || (persis && !langsungJenis)) return;
    var semua = rjdCariTempatBoleh_(j).filter(function (t) { return !(j === "po" && langsungJenis) || t.id === "sjbaru"; }), tahu = Object.create(null), kuat = calon[j].some(function (h) { return h.mutu < 2; });
    var pas = calon[j].filter(function (h) {
      if (kuat && h.mutu > 1) return false;
      var s = h.sisa.join(" "); if (!tahu[s]) tahu[s] = rjdCariTempatCocok_(semua, h.sisa);
      h.tempat = tahu[s];
      return h.tempat.length > 0;
    });
    var tepat = pas.some(function (h) { return h.persis; }), mutu = Math.min.apply(null, pas.map(function (h) { return h.mutu; }));
    pas = pas.filter(function (h) { return tepat ? h.persis : h.mutu === mutu; }).sort(rjdCariUrutData_).slice(0, j === "po" ? 3 : 2);
    pas.forEach(function (h) {
      mutuData = Math.min(mutuData, h.mutu); sisaPakai = sisaPakai || h.sisa.join(" ");
      h.tempat.slice(0, pas.length === 1 ? 5 : pas.length === 2 ? 3 : 2).forEach(function (t) {
        var b = rjdCariBarisTempat_(h.x, t); b.asal = h;
        b.atas = h.x.nomor; b.ekor = rjdCariNamaTempat_(t.nama); b.chip = rjdCariChip_(h.x);
        b.bawah = b.mati ? b.mati.charAt(0).toUpperCase() + b.mati.slice(1) : j === "klien" && b.ket ? [h.lewat, b.ket].filter(Boolean).join(" · ")   // "melati invoice": jumlah invoicenya, bukan jumlah ordernya
          : rjdCariBawah_(h.x, [b.tiada, h.lewat].filter(Boolean).join(" · "), kata);
        if (j !== "po" || !langsungJenis) gabung.push(b); else if (!b.mati) buatBaru.push(b);
      });
    });
  });

  var ada = jenis.filter(function (j) { return data[j].length; });
  if (!gabung.length && !ada.length) {   // buatBaru hanya ada kalau ada data
    if (penuh) return null;
    var periksa = rjdCariPeriksa_();   // daftar terbaru dilihat dulu sebelum berkata "tidak ada"
    var kenaT = tempat.isi.length ? rjdCariKenaTempat_(tempat.isi[0], kata) : 0, kenaD = 0;
    dekat.forEach(function (h) { kenaD = Math.max(kenaD, h.kena); });
    var barisDekat = kenaD >= kenaT ? rjdCariPotong_(dekat.filter(function (h) { return h.kena === kenaD; }).sort(function (a, b) {   // "inara navy": order-ordernya dulu, invoice dan surat jalannya di belakang
      return RJD_CARI_URUT_JENIS.indexOf(a.x.j) - RJD_CARI_URUT_JENIS.indexOf(b.x.j) || rjdCariUrutData_(a, b);
    }), "dekat", 5, rjdCariBaris_) : [];
    var semuaDekat = (kenaT >= kenaD ? tempat.isi : []).concat(barisDekat);
    if (!periksa && !semuaDekat.length) return null;   // rjdCariKosongHtml_
    if (!semuaDekat.length) return [{ judul: "", baris: [], kaki: '<p class="rjd-cari-kosong" id="rjd-cari-kosong">“' + rjdCariEsc_(ketik.trim()) + "” belum ketemu — memeriksa daftar nomor terbaru …</p>" }];
    return [{ judul: periksa ? "Belum ketemu — memeriksa daftar terbaru …" : "Tidak ada yang persis — yang mendekati", baris: semuaDekat }];
  }

  var kelompok = gabung.length ? [{ judul: "", baris: gabung }] : [];
  // Tempat yang diketik tidak bisa dibuka untuk barangnya: yang ditawarkan barangnya sendiri (kartunya), bukan halaman itu tanpa nomor -- Cutting
  // tanpa nomor membuka order TERAKHIR, dan itu terbaca seperti order yang diketik.
  var buntu = gabung.length > 0 && !ada.length && gabung.every(function (b) { return b.mati; });
  if (buntu) kelompok.push({ judul: RJD_CARI_JENIS.po.judul, baris: gabung.map(function (b) { return b.asal; }).filter(function (h, i, semua) { return semua.indexOf(h) === i; }).map(rjdCariBaris_) });
  var mutuPO = Math.min.apply(null, [2].concat((data.po || []).filter(function (h) { return h.sendiri; }).map(function (h) { return h.mutu; })));
  var dulu = data.klien && data.klien.length && data.klien[0].mutu < mutuPO ? "klien" : "";
  ada.sort(function (a, b) { return (b === dulu) - (a === dulu) || (data[a][0].mutu > 1) - (data[b][0].mutu > 1) || RJD_CARI_URUT_JENIS.indexOf(a) - RJD_CARI_URUT_JENIS.indexOf(b); });
  ada.forEach(function (j) { kelompok.push({ judul: RJD_CARI_JENIS[j].judul, baris: rjdCariPotong_(data[j], j, RJD_CARI_JENIS[j].batas, rjdCariBaris_) }); });
  if (buatBaru.length) kelompok.push({ judul: "Buat yang baru", baris: buatBaru });
  var isiHal = penuh ? rjdCariPotong_(tempat.isi, "tempat", 5) : [];
  if (!penuh && sisaPakai && !buntu) { var s = rjdCariSaring_(sisaPakai, daftar); if (!s.mendekati) isiHal = s.isi.slice(0, 3); }
  if (isiHal.length) {
    var mutuHal = penuh ? Math.min.apply(null, tempat.isi.map(function (t) { return rjdCariMutuTujuan_(t, kata); })) : 9;
    kelompok[mutuHal < 2 && mutuHal <= mutuData ? "unshift" : "push"]({ judul: "Halaman", baris: isiHal });
  }
  return kelompok;
}
function rjdCariMutuTujuan_(t, kata) {
  var teks = " " + rjdCariNorm_(t.label + " " + t.kunci) + " ", n = 0;
  kata.forEach(function (k) { var m = rjdCariMutu_(teks, k); n = Math.max(n, m === -1 ? 2 : m); });
  return n;
}
/** true = jawabannya masih ditunggu. Permintaannya ditunda sebentar supaya orang yang masih mengetik tidak memicu satu per huruf. */
function rjdCariPeriksa_() {
  var D = RJD_CARI_DATA;
  if (D.sesiHabis) return false;
  if (D.jalan && D.segar) return true;
  if (D.periksa && Math.abs(Date.now() - D.periksa) < RJD_CARI_PERIKSA_LAGI_MS) return false;
  D.tunda = setTimeout(function () { if (RJD_CARI.buka) rjdCariDataAmbil_(true); }, RJD_CARI_PERIKSA_TUNDA_MS);
  return true;
}
/** Kalimat "tidak ada" -- dipakai tampilan tahap 1 juga. Selalu menyebut apa yang TIDAK ikut dicari. */
function rjdCariKosongHtml_(ketik) {
  var D = RJD_CARI_DATA, q = "“" + rjdCariEsc_(ketik.trim()) + "”", teks;
  if (D.keadaan === "mati") teks = "Tidak ada tujuan yang cocok dengan " + q + ". Coba kata lain — yang dicari di sini halaman dan tab, bukan nomor PO atau invoice.";
  else if (rjdCariNorm_(ketik).length < 2) teks = "Ketik satu huruf atau angka lagi untuk mencari nomor dan klien.";   // nomor belum dicari: "tidak ada" di sini bohong
  else {
    var sebut = function (j) { return RJD_CARI_JENIS[j].sebut + (j === "po" ? " (PO)" : ""); }, rusak = function (j) { return !!(D.galat && D.galat[j]); };
    var ikut = rjdCariDataJenis_().filter(function (j) { return (!D.isi || D.isi[j]) && !rusak(j); }).map(sebut).join(", "), luput = rjdCariDataJenis_().filter(rusak).map(sebut).join(", ");
    teks = D.indeks ? "Tidak ada yang cocok dengan " + q + " — sudah dicari di halaman, " + ikut + (D.pesan ? ", tapi daftar nomornya gagal diperbarui." : ".") + (luput ? " Daftar " + luput + " gagal dibaca server, jadi di sana belum tentu tidak ada." : "")
      : "Tidak ada tujuan yang cocok dengan " + q + ". Yang dicari baru halaman dan tab, karena daftar " + ikut + " belum bisa diambil.";
  }
  return '<p class="rjd-cari-kosong" id="rjd-cari-kosong">' + teks + "</p>";
}

/* ---------- menggambar ---------- */

/** Dipanggil rjdCariRender_ lebih dulu. true = sudah digambar di sini. */
function rjdCariDataRender_(wadah, ketik, daftar) {
  var D = RJD_CARI_DATA, kelompok = null;
  clearTimeout(D.tunda);
  rjdCariKartuKepala_();
  if (RJD_CARI.kartu) kelompok = rjdCariKartuSusun_(ketik);
  else if (D.keadaan !== "mati" && rjdCariNorm_(ketik).length >= 2) kelompok = rjdCariSusun_(ketik, daftar);
  RJD_CARI.cap = rjdCariCap_();
  if (!kelompok) { RJD_CARI.pegang = ""; return false; }
  var hasil = [], n = 0;
  kelompok.forEach(function (g) { g.baris.forEach(function (b) { if (!b.mati) hasil.push(b); }); });
  RJD_CARI.hasil = hasil;
  if (RJD_CARI.pegang) { var i = hasil.map(rjdCariKunciBaris_).indexOf(RJD_CARI.pegang); RJD_CARI.pilih = i === -1 ? 0 : i; RJD_CARI.pegang = ""; }
  if (RJD_CARI.pilih >= hasil.length) RJD_CARI.pilih = 0;
  wadah.innerHTML = kelompok.map(function (g) {
    return (g.judul ? '<div class="rjd-cari-judul">' + rjdCariEsc_(g.judul) + "</div>" : "") + g.baris.map(function (b) { return rjdCariDataBarisHtml_(b, b.mati ? -1 : n++); }).join("") + (g.kaki || "");
  }).join("");
  var terpilih = wadah.querySelector(".rjd-cari-pilih");
  if (terpilih) terpilih.scrollIntoView({ block: "nearest" });
  if (RJD_CARI.pilih === 0) wadah.scrollTop = 0;   // judul kelompok pertama ikut terlihat
  return true;
}
function rjdCariKunciBaris_(b) { return b.kunci && b.aksi ? b.kunci : "t:" + b.id; }
/** Satu baris hasil. Yang mati TIDAK memakai kelas rjd-cari-baris: tidak bisa diklik dan dilewati panah. */
function rjdCariDataBarisHtml_(b, i) {
  if (!b.aksi) return rjdCariBarisHtml_(b, i);   // tujuan tahap 1
  var pilih = i === RJD_CARI.pilih, isi;
  if (b.atas) isi = '<span class="rjd-cari-label"><span class="rjd-cari-atas">' + rjdCariEsc_(b.atas) + (b.ekor ? "<span>&nbsp;› " + rjdCariEsc_(b.ekor) + "</span>" : "") + "</span>" +
    (b.bawah ? '<span class="rjd-cari-bawah">' + rjdCariEsc_(b.bawah) + "</span>" : "") + "</span>" + (b.chip ? '<span class="rjd-cari-chip' + b.chip.kelas + '">' + rjdCariEsc_(b.chip.teks) + "</span>" : "");
  else isi = '<span class="rjd-cari-label"><b class="rjd-cari-daun">' + rjdCariEsc_(b.nama) + "</b>" + (b.mati || b.ket ? ' <span class="rjd-cari-ket">' + rjdCariEsc_(b.mati || b.ket) + "</span>" : "") + "</span>";
  var kelas = b.atas ? "rjd-cari-barang" : b.aksi === "lebih" ? "rjd-cari-lagi" : "rjd-cari-tempat";
  if (b.mati) return '<div class="' + kelas + ' rjd-cari-mati" role="option" aria-disabled="true">' + isi + "</div>";
  return '<div class="rjd-cari-baris ' + kelas + (pilih ? " rjd-cari-pilih" : "") + '" role="option" data-indeks="' + i + '" data-kunci="' + rjdCariEsc_(b.kunci) + '"' + (pilih ? ' aria-selected="true"' : "") + ">" + isi + "</div>";
}

/* ---------- kartu "mau dibuka di mana" ---------- */

/** Sesudah memilih: isian siap diketik lagi -- kecuali di layar sentuh, karena papan ketiknya menutup separuh daftar yang baru saja dibuka. */
function rjdCariFokusIsian_() {
  var isian = document.getElementById("rjd-cari-isian"), sentuh = window.matchMedia && window.matchMedia("(hover: none) and (pointer: coarse)").matches;
  if (sentuh) isian.blur(); else isian.focus();
}
function rjdCariKartuBuka_(jenis, id) {
  var isian = document.getElementById("rjd-cari-isian");
  RJD_CARI.kartu = { j: jenis, id: id, ketik: isian.value, lebih: RJD_CARI.lebih };
  RJD_CARI.pilih = 0; isian.value = "";
  rjdCariPetunjukIsian_(); rjdCariRender_(); rjdCariFokusIsian_();
}
/** Kembali ke hasil semula: ketikannya pulih, dan yang terpilih barang tadi -- barangnya, bukan urutannya: daftar baru bisa tiba selagi kartu terbuka. */
function rjdCariKartuTutup_() {
  var k = RJD_CARI.kartu, isian = document.getElementById("rjd-cari-isian");
  if (!k) return;
  RJD_CARI.kartu = null; RJD_CARI.pilih = 0; RJD_CARI.pegang = k.j + ":" + k.id; RJD_CARI.lebih = k.lebih; isian.value = k.ketik;
  rjdCariPetunjukIsian_(); rjdCariRender_(); rjdCariFokusIsian_();
}
/** Esc, atau Backspace selagi isiannya kosong = mundur satu langkah. true = sudah ditangani. */
function rjdCariKartuTombol_(e, k) {
  if (!RJD_CARI.kartu) return false;
  var isian = document.getElementById("rjd-cari-isian");
  if (k !== "Escape" && k !== "Esc" && !(k === "Backspace" && e.target === isian && isian.value === "")) return false;
  e.preventDefault(); e.stopPropagation();
  rjdCariKartuTutup_();
  return true;
}
function rjdCariKartuBarang_() {
  var k = RJD_CARI.kartu, I = RJD_CARI_DATA.indeks;
  return k && I ? (k.j === "po" ? I.petaPO : I.petaKlien)[k.id] || null : null;
}
/** Kepala kartu di luar daftar yang bergulir: nomornya tetap terlihat. Tanpa kartu = kosong (tidak ada tombol tersembunyi di putaran Tab). */
function rjdCariKartuKepala_() {
  var el = document.getElementById("rjd-cari-kartu"); if (!el) return;
  var x = rjdCariKartuBarang_();
  el.classList.toggle("hidden", !RJD_CARI.kartu);
  if (!RJD_CARI.kartu) { el.innerHTML = ""; return; }
  var chip = x ? rjdCariChip_(x) : null;
  el.innerHTML = '<button type="button" class="rjd-cari-balik" id="rjd-cari-balik" aria-label="Kembali ke hasil pencarian"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>' +
    '<span class="rjd-cari-label"><span class="rjd-cari-atas">' + rjdCariEsc_(x ? x.nomor : RJD_CARI.kartu.id) + "</span>" + (x ? '<span class="rjd-cari-bawah">' + rjdCariEsc_(rjdCariBawah_(x, "")) + "</span>" : "") + "</span>" +
    (chip ? '<span class="rjd-cari-chip' + chip.kelas + '">' + rjdCariEsc_(chip.teks) + "</span>" : "");
}
function rjdCariKartuSusun_(ketik) {
  var x = rjdCariKartuBarang_(), kosong = function (t) { return [{ judul: "", baris: [], kaki: '<p class="rjd-cari-kosong" id="rjd-cari-kosong">' + t + "</p>" }]; };
  if (!x) return kosong("Nomor ini tidak ada lagi di daftar terbaru. Kembali, lalu cari lagi.");
  var semua = rjdCariTempatBoleh_(x.j), jadi = function (t) { return rjdCariBarisTempat_(x, t); };
  if (rjdCariNorm_(ketik)) {
    var s = rjdCariSaring_(ketik, semua);
    if (!s.isi.length) return kosong("Tidak ada tempat yang cocok dengan “" + rjdCariEsc_(ketik.trim()) + "” untuk " + (x.j === "po" ? "order" : "klien") + " ini.");
    return [{ judul: s.mendekati ? "Tidak ada yang persis — yang mendekati" : "", baris: s.isi.map(jadi) }];
  }
  var kelompok = [], akhir = rjdCariTempatAkhir_(x.j), hilang = [];
  var terakhir = semua.filter(function (t) { return t.id === akhir; }).map(jadi).filter(function (b) { return !b.mati; });
  if (terakhir.length) kelompok.push({ judul: "Terakhir Anda pakai", baris: terakhir });
  semua.forEach(function (t) {
    if (terakhir.length && t.id === akhir) return;
    if (!t.kelompok) { hilang.push(t.nama); return; }
    var g = kelompok.filter(function (k) { return k.judul === t.kelompok; })[0];
    if (!g) { g = { judul: t.kelompok, baris: [] }; kelompok.push(g); }
    g.baris.push(jadi(t));
  });
  if (!kelompok.length) return kosong("Peran Anda tidak punya halaman yang membuka " + (x.j === "po" ? "order" : "klien") + " ini.");
  if (hilang.length) kelompok[kelompok.length - 1].kaki = '<p class="rjd-cari-petunjuk">Ketik untuk tempat lain: ' + rjdCariEsc_(hilang.slice(0, 3).join(", ")) + (hilang.length > 3 ? ", dan " + (hilang.length - 3) + " lainnya" : "") + ".</p>";
  return kelompok;
}

/* ---------- memilih ---------- */

function rjdCariDataPilih_(b) {
  if (b.aksi === "lebih") { RJD_CARI.lebih[b.lebih] = (RJD_CARI.lebih[b.lebih] || 0) + 20; rjdCariRender_(); rjdCariFokusIsian_(); return; }
  if (b.aksi === "kartu") { rjdCariKartuBuka_(b.j, b.id); return; }
  if (!b.ke) return;
  if (b.tempat) rjdCariTempatAkhir_(b.j, b.tempat);
  if (!b.ke.url) rjdCariCatatTerakhir_(b.ke.id);
  if (!b.ke.baru) RJD_CARI.fokusLama = null;
  rjdCariTutup_();
  rjdCariKe_(b.ke);
}
/** Dokumen cetak di tab baru, seperti tautan cetak di halaman lain. Dipisah supaya bisa dicegat uji. */
function rjdCariTabBaru_(url) {
  var a = document.createElement("a");
  a.href = url; a.target = "_blank"; a.rel = "noopener"; a.style.display = "none";
  document.body.appendChild(a); a.click(); a.remove();
}
/** Isian: petunjuk sesuai keadaan -- tujuan saja, tujuan + nomor yang boleh dicari peran ini, atau penyaring tempat. */
function rjdCariPetunjukIsian_() {
  var isian = document.getElementById("rjd-cari-isian"); if (!isian) return;
  var jenis = RJD_CARI_DATA.keadaan === "mati" ? [] : rjdCariDataJenis_(), sempit = window.innerWidth <= 640, teks;
  if (RJD_CARI.kartu) teks = "Mau dibuka di mana?" + (sempit ? "" : " Ketik untuk menyaring");
  else if (!jenis.length) teks = "Cari halaman atau tab" + (sempit ? "" : " — mis. kasbon, opname, slip gaji");
  else teks = "Cari halaman, " + (sempit ? "PO, klien" : ["po", "inv", "sj", "klien"].filter(function (j) { return jenis.indexOf(j) !== -1 && !(j === "sj" && jenis.indexOf("inv") !== -1); }).map(function (j) { return RJD_CARI_JENIS[j].sebut; }).join(", "));
  isian.placeholder = teks; isian.setAttribute("aria-label", RJD_CARI.kartu ? "Saring tempat" : teks.split(" — ")[0]);
}
/** Kaki kotak: umur daftar nomor + Perbarui. Satu-satunya bagian kaki yang tampil di HP. */
function rjdCariKakiNomor_() {
  var el = document.getElementById("rjd-cari-kaki-kanan"), D = RJD_CARI_DATA; if (!el) return;
  var tombol = function (t) { return ' · <button type="button" class="rjd-cari-perbarui" id="rjd-cari-perbarui">' + t + "</button>"; }, html;
  if (D.keadaan === "mati") html = "Bintang = sematkan";
  else if (D.jalan) html = D.indeks ? "Daftar nomor " + rjdCariJam_(D.waktu) + " · memperbarui …" : "Mengambil daftar nomor …";
  else if (D.pesan) html = rjdCariEsc_(D.pesan) + (D.indeks ? " (yang tampil: " + rjdCariJam_(D.waktu) + ")" : "") + (D.sesiHabis ? "" : tombol("Coba lagi"));
  else if (!D.indeks) html = "Daftar nomor belum diambil" + tombol("Ambil");
  else html = "Daftar nomor diperbarui " + rjdCariJam_(D.waktu) + (D.galat ? ", kecuali " + rjdCariEsc_(Object.keys(D.galat).map(function (j) { return RJD_CARI_JENIS[j] ? RJD_CARI_JENIS[j].sebut : j; }).join(", ")) : "") + tombol("Perbarui");
  el.innerHTML = html;
}
function rjdCariJam_(ms) {
  var d = new Date(ms), kini = new Date();
  return (d.toDateString() === kini.toDateString() ? "" : d.getDate() + " " + RJD_CARI_BULAN[d.getMonth()] + " ") + rjdJamPendek_(d);
}

/* ---------- pembuka di halaman tujuan (langkah "t") ----------
 * true = sudah terbuka, false = datanya belum ada (dipanggil lagi), teks = sebab kenapa tidak bisa. Kotak saring halamannya yang DIISI, bukan
 * daftar tersendiri: orangnya melihat kenapa yang tampil hanya itu, dan mengosongkannya sendiri untuk kembali ke daftar penuh. Nomor yang
 * belum ada di data tersimpan halaman itu ditunggu sampai data segarnya tiba sebelum dinyatakan tidak ada. */
/**
 * Daftar halaman tujuan sudah bisa dipakai? "" = ya, "tunggu", atau "tidak ada" = sudah dilihat di daftar TERBARU halaman itu.
 *
 * daftar = isinya: undefined = belum masuk (jangan minta apa pun), null = belum tiba ATAU dikosongkan sesudah menyimpan -- halamannya baru memuatnya lagi
 * kalau Refresh ditekan. segar = pernah tiba dari server; itu bisa berjam-jam lalu. wajib(daftar) = barangnya ada. lengkap(daftar) = yang diketahui kotak
 * Cari juga sudah termuat; kalau belum, daftarnya lebih tua daripada kotak ini. Untuk semua keadaan itu obatnya sama: Refresh milik halaman itu sendiri,
 * paling banyak SEKALI per pilihan. Sesudah itu yang tampil dipakai apa adanya.
 */
function rjdCariSiapkan_(daftar, segar, refresh, wajib, lengkap) {
  var w = RJD_CARI.tunggu, lama = Date.now() - w.mulai > RJD_CARI_ULANG_MS;
  var ulang = function () { if (w.ulang || typeof refresh !== "function") return false; w.ulang = Date.now(); refresh(); return true; };
  if (daftar === undefined) return "tunggu";
  if (!Array.isArray(daftar)) { if (segar || lama) ulang(); return "tunggu"; }
  if (wajib(daftar)) return segar && !lengkap(daftar) && ulang() ? "tunggu" : "";
  if (!segar) { if (lama) ulang(); return "tunggu"; }
  return ulang() ? "tunggu" : "tidak ada";
}
function rjdCariIsiSaring_(nilai) { Object.keys(nilai).forEach(function (id) { var e = document.getElementById(id); if (e) e.value = nilai[id]; }); }
function rjdCariPunyaPO_(daftar, idPO) { return daftar.filter(function (p) { return rjdCariTeks_(p.idPurchaseOrder) === idPO; })[0] || null; }
/** Baris tabel yang nomornya (nomor di atas, nama di bawahnya) = id. */
function rjdCariBarisTabel_(wadah, nomor, nama, id) {
  var cari = rjdCariNorm_(id);
  return Array.prototype.slice.call(document.querySelectorAll(wadah + " " + nomor)).map(function (e) { return e.closest("tr"); }).filter(function (tr) {
    var b = tr && tr.querySelector(nama);
    return !!tr && rjdCariNorm_(tr.querySelector(nomor).textContent + " " + (b ? b.textContent : "")) === cari;
  })[0] || null;
}
function rjdCariBukaOrderan_(teks, idPO, bukti) {
  if (typeof dbRenderDaftarPO !== "function" || !document.getElementById("db-po-cari")) return false;
  var k = rjdCariSiapkan_(window.OL_DAFTAR_PO, window.OL_SUDAH_SEGAR === true, window.olRefresh, function (d) { return !idPO || !!rjdCariPunyaPO_(d, idPO); },
    function (d) { return (bukti || []).every(function (id) { return !!rjdCariPunyaPO_(d, id); }); });
  if (k) return k === "tunggu" ? false : "Order " + idPO + " tidak ada di daftar Orderan.";
  rjdCariIsiSaring_({ "db-po-cari": teks, "db-po-status": "", "db-po-sumber": "" });
  if (typeof olTabSemua_ === "function") olTabSemua_();   // v536: daftar dibuka di tab Berjalan; pencarian mencakup semua status
  dbRenderDaftarPO();
  var el = idPO ? rjdCariBarisTabel_("#db-po-isi", ".db-po-nomor", ".db-po-nama", idPO) : document.getElementById("db-po-isi");
  if (el) rjdCariGulir_(el);
  return true;
}
function rjdCariBukaInvoice_(teks, idInv, bukti) {
  if (typeof ivRender !== "function") return false;
  var k = rjdCariSiapkan_(window.IV_DAFTAR, window.IV_SUDAH_SEGAR === true, window.ivRefresh, function () { return !idInv || !!ivInvoiceDariId_(idInv); },
    function () { return (bukti || []).every(function (id) { return !!ivInvoiceDariId_(id); }); });
  if (k) return k === "tunggu" ? false : "Invoice " + idInv + " tidak ada di daftar Invoice.";
  var inv = idInv ? ivInvoiceDariId_(idInv) : null;
  // order ini ditagih bersama order lain: daftar Invoice hanya mengenal order kepalanya, jadi yang disaring nomor invoicenya
  if (inv && [inv.idInvoice, inv.idPurchaseOrder, inv.namaKlien].join(" ").toLowerCase().indexOf(teks.toLowerCase()) === -1) teks = rjdCariTeks_(inv.idInvoice);
  ivRender();   // pilihan "Dibatalkan" di saring status baru ada sesudah render pertama
  rjdCariIsiSaring_({ "iv-cari": teks, "iv-status": inv && inv.batal ? "batal" : "" });
  ivRender();
  if (inv) ivLihatInvoice(inv.idInvoice); else rjdCariGulir_(document.getElementById("iv-tabel"));
  return true;
}
function rjdCariBukaKirim_(teks, idPO, idSJ, bukti) {
  if (typeof krRender !== "function") return false;
  var punya = function (p, id) { return !!p && (p.rincian || []).some(function (r) { return rjdCariTeks_(r.idPengiriman) === id; }); };
  var k = rjdCariSiapkan_(window.KR_DAFTAR, window.KR_SUDAH_SEGAR === true, window.krRefresh, function (d) { var p = rjdCariPunyaPO_(d, idPO); return !idPO || (!!p && (!idSJ || punya(p, idSJ))); },
    function (d) { return (bukti || []).every(function (id) { return d.some(function (p) { return punya(p, id); }); }); });
  if (k) return k === "tunggu" ? false : rjdCariPunyaPO_(window.KR_DAFTAR, idPO) ? "Surat jalan " + idSJ + " tidak ada di order " + idPO + "." : "Order " + idPO + " tidak ada di Status Kirim.";
  rjdCariIsiSaring_({ "kr-cari": teks, "kr-status": "" });
  krRender();
  if (!idPO) { rjdCariGulir_(document.getElementById("kr-tabel")); return true; }
  // daftar yang tiba belakangan menggambar ulang tabelnya dan menutup rinciannya: dibuka lagi
  var baris = rjdCariBukaRincianKirim_(idPO, idSJ);
  if (baris) rjdCariSusul_(function () { return !baris.isConnected; }, function () { rjdCariBukaRincianKirim_(idPO, idSJ); });
  return true;
}
/** Halaman tujuan akan menggambar ulang bagiannya begitu datanya tiba: ulangi sekali, kecuali orangnya sudah menyentuh halaman atau memilih tujuan lain. */
function rjdCariSusul_(tiba, ulangi) {
  var henti = false, urut = RJD_CARI.urutJalan;
  ["wheel", "touchstart", "mousedown", "keydown"].forEach(function (n) { window.addEventListener(n, function () { henti = true; }, { passive: true, once: true }); });
  rjdCariTunggu_(function () { return henti || tiba(); }, 60000, function (ya) { if (ya && !henti && urut === RJD_CARI.urutJalan) ulangi(); });
}
function rjdCariBukaRincianKirim_(idPO, idSJ) {
  var tr = rjdCariBarisTabel_("#kr-tabel", ".kr-nomor", ".kr-nama", idPO), r = tr ? tr.nextElementSibling : null; if (!tr) return null;
  if (r && r.classList.contains("kr-rincian")) r.classList.remove("hidden");
  var sj = idSJ && r ? Array.prototype.slice.call(r.querySelectorAll(".kr-sj-nomor")).filter(function (b) { return rjdCariTeks_(b.textContent) === idSJ; })[0] : null;
  rjdCariGulir_(sj ? sj.closest("tr") : tr);
  return tr;
}
/**
 * Halaman Cutting sedang terbuka: order dipilih lewat pemilihnya sendiri, yang bertanya dulu kalau isian roll utuh belum disimpan -- membuka alamatnya lagi
 * memuat ulang halaman dan membuang isian itu tanpa bertanya. Order yang belum ada di pemilihnya (halamannya dibuka sebelum order itu dibuat) memang perlu
 * dimuat ulang: pertanyaan yang sama diajukan dulu.
 */
function rjdCariBukaCutting_(id) {
  if (typeof crPoPilih_ !== "function" || typeof CR === "undefined" || !Array.isArray(CR.daftarPO)) return false;
  if (crSibuk_()) return "Halaman ini sedang menyimpan. Tunggu sampai selesai, lalu pilih lagi lewat Cari.";
  var p = rjdCariPunyaPO_(CR.daftarPO, rjdCariTeks_(id));
  if (p) crPoPilih_(p.idPurchaseOrder);
  else if (crPindahAman_()) rjdCariPindah_("/p/cutting.html?po=" + encodeURIComponent(rjdCariTeks_(id)));
  return true;
}
function rjdCariBukaBiaya_(id) {
  if (typeof ksBiayaRinci !== "function" || KS_BIAYA_STATUS === "memuat") return false;
  if (KS_BIAYA_STATUS) return String(KS_BIAYA_STATUS);
  if (!KS_BIAYA) return false;
  if (!KS_BIAYA.adaCache) return "Rekap biaya belum pernah dihitung. Tekan “Hitung sekarang” di kartu Biaya & margin per PO, lalu pilih lagi lewat Cari.";
  ksBiayaRinci(id);
  // kartunya digambar dua kali: "Menghitung rincian ...", lalu isinya (server menghitungnya segar, bisa belasan detik)
  var rinci = function () { return KS_BIAYA_RINCI && KS_BIAYA_RINCI.id === id ? KS_BIAYA_RINCI : null; };
  rjdCariSusul_(function () { return !rinci() || rinci().status !== "memuat"; }, function () { if (rinci()) rjdCariGulir_(document.getElementById("ks-biaya-rinci")); });
  return true;
}

/** Tombol di kepala halaman, tepat sebelum hamburger. Idempoten; kepala yang disusun belakangan (cutting) dikejar ulang. */
function rjdCariPasangTombol_() {
  var ada = 0;
  try {
    document.querySelectorAll("details.rjd-menu").forEach(function (menu) {
      ada++;
      var sebelum = menu.previousElementSibling;
      if (sebelum && sebelum.classList && sebelum.classList.contains("rjd-cari-tombol")) return;
      var b = document.createElement("button");
      b.type = "button"; b.className = "rjd-cari-tombol";
      b.setAttribute("aria-label", "Cari halaman atau nomor order"); b.title = "Cari halaman atau nomor order (Ctrl+K)";
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg><span class="rjd-cari-tombol-teks">Cari</span>';
      b.addEventListener("click", function () { rjdCariBuka(); });
      menu.parentNode.insertBefore(b, menu);
    });
  } catch (e) { /* kepala tanpa tombol Cari lebih ringan daripada halaman yang jatuh; Ctrl+K tetap ada */ }
  return ada;
}
function rjdCariPasang_() {
  if (window.__rjdCariTerpasang) { rjdCariPasangTombol_(); return; }
  window.__rjdCariTerpasang = true;
  document.addEventListener("keydown", rjdCariTombolKetik_, true);
  document.addEventListener("click", rjdCariPantauKlik_, true);
  document.addEventListener("click", function () { setTimeout(rjdCariPantauSesi_, 0); }, true); rjdCariPantauSesi_();
  new MutationObserver(function () { document.body.removeAttribute("data-cari-keluar"); }).observe(document.body, { attributes: true, attributeFilter: ["data-peran"] });
  // Server butuh 1-3 detik untuk menjawab peran; sampai itu tombolnya digerbangi peran yang diingat, lalu data-peran mengambil alih (CSS).
  if (!document.body.hasAttribute("data-peran") && rjdCariStaf_()) document.body.setAttribute("data-cari-awal", "");
  var coba = 0;
  (function kejar() { if (!rjdCariPasangTombol_() && ++coba < 20) setTimeout(kejar, 500); })();
  rjdCariAmbilTitipan_();
}
rjdSaatDomSiap_(rjdCariPasang_);

/**
 * v509 -- KARTU TAB BERSAMA (.rjd-tabkartu-deret, halaman Kas & Upah): kalau deretnya lebih lebar daripada kartunya, tab aktif
 * dibawa ke TENGAH deret -- sama dengan Produksi (inline: "center"), supaya tab di kiri dan kanannya ikut terlihat.
 * Yang digeser deretnya saja (scrollTo pada elemennya), BUKAN scrollIntoView: yang terakhir ikut menggulir HALAMAN, dan fungsi ini
 * dipanggil tiap halaman digambar ulang (simpan, ganti bulan) di posisi gulir mana pun.
 * Sekali per tab aktif (data-geser): sesudah itu deretnya milik orang yang menggesernya, gambar ulang tidak menariknya kembali.
 * Deret yang belum terlihat (lebar nol) tidak ditandai, jadi ia tetap dibawa ke tengah saat nanti terlihat.
 */
function rjdTabKartuGeser_(deret) {
  rjdTabKartuRoda_(deret);
  const akt = deret && deret.querySelector(".active"); if (!akt || !deret.clientWidth) return;
  const kunci = (akt.getAttribute("data-tab") || "") + "|" + deret.clientWidth;
  if (deret.dataset.geser === kunci) return;
  deret.dataset.geser = kunci;
  if (deret.scrollWidth <= deret.clientWidth) return;
  const rd = deret.getBoundingClientRect(), ra = akt.getBoundingClientRect();
  const tuju = deret.scrollLeft + (ra.left + ra.width / 2) - (rd.left + rd.width / 2);
  try { deret.scrollTo({ left: tuju, behavior: "smooth" }); } catch (e) { deret.scrollLeft = tuju; }
}
/**
 * v509: roda mouse di atas deret tab menggesernya ke samping. Garis gulirnya disembunyikan (Femri: "supaya terlihat bersih"), jadi tanpa ini
 * orang dengan mouse biasa di jendela sempit tidak bisa mencapai tab di luar layar. Layar sentuh, geseran mendatar trackpad dan Shift + roda
 * dibiarkan ke browser; Ctrl + roda = perbesar halaman. Di ujung deret (atau kalau deretnya muat) roda kembali menggulir halaman.
 *
 * v510 (Produksi ikut memakainya): selama mouse belum DIGERAKKAN, roda tetap milik halaman (a) sesudah sebuah tab diklik dan (b) sesudah roda
 * menggulir halaman. Tiga belas tab Produksi lebih lebar daripada jendela laptop, jadi tanpa (a) orang yang mengklik tab lalu menggulir untuk
 * membaca isinya mendapati 3-5 putaran pertama menggeser deretnya dulu; tanpa (b) hal yang sama terjadi saat kartu yang melekat lewat di
 * bawah mouse yang diam. Jarak 8 px = goyangan tangan di atas roda.
 */
function rjdTabKartuRoda_(deret) {
  if (!deret || deret.dataset.roda) return;
  deret.dataset.roda = "1";
  let titik = null;   // letak mouse terakhir kali roda menjadi urusan halaman
  const catat = function (e) { titik = [e.clientX, e.clientY]; };
  deret.addEventListener("click", catat);
  document.addEventListener("wheel", function (e) { if (!deret.contains(e.target)) catat(e); }, { passive: true, capture: true });
  deret.addEventListener("wheel", function (e) {
    const sisa = deret.scrollWidth - deret.clientWidth;
    if (sisa <= 0 || e.ctrlKey || !e.cancelable || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;   // !cancelable: lanjutan guliran halaman, tidak bisa ditahan lagi; ikut menggeser deret = keduanya bergerak (jalan213 A5)
    if (titik && Math.abs(e.clientX - titik[0]) <= 8 && Math.abs(e.clientY - titik[1]) <= 8) { catat(e); return; }
    titik = null;
    const d = e.deltaY * (e.deltaMode ? 30 : 1);   // Firefox bisa menghitung per baris, bukan per piksel
    if (d < 0 ? deret.scrollLeft <= 0 : deret.scrollLeft >= sisa - 1) return;
    e.preventDefault(); deret.scrollLeft += d;
  }, { passive: false });
}


/* ============================================================
 * RUPA FORM ORDER (web v537, keputusan Femri 16 Des 2026: "B ditambah langkah Periksa, Portal Klien ikut berubah")
 * ============================================================
 * Dipakai tiga tempat: halaman Form Order (simpro-order.js), modal Ajukan Order Baru, dan modal Edit Order di Portal Klien.
 * ofTambahItem dan kawan-kawannya tetap MEMBUAT semua isian; di sini isian itu hanya DITATA: satu tab per produk, ukuran per jenis, satu
 * kartu per warna, tambahan dilipat, pengiriman satu kartu, lalu langkah Periksa sebelum tombol kirim. Tidak ada isian yang dibuat,
 * dihapus, atau diganti namanya, jadi ofKumpulkanItemsAsync, ofKumpulkanJadwalKirim_, dan ofKumpulkanKainKlien_ mengirim data yang sama
 * (jalan237 A membandingkannya utuh dengan rekaman v536). Yang tersembunyi tetap di halaman, jadi tetap terkirim.
 * Tiap tempat memasang dirinya lewat ofrPasang_(akar, o):
 *   o.items, tanggal, jadwal, kaink, catatan, berkas, galat, tombol = id elemen yang sudah ada (tombol = tombol kirimnya sendiri)
 *   o.siapa() -> { kurang: [{ teks, el }], baris: [[label, isi], ...] }   pemesan; boleh tidak ada (portal: sudah masuk)
 *   o.tampil() -> formnya sedang dipakai atau belum; o.pernah() -> boleh menawarkan "pernah dipesan"; o.simpan = true untuk Edit Order; o.berkasLama = HTML berkas tersimpan
 * Yang sengaja TIDAK ikut: modal proofing staf (#om-proofing-items, ada kolom harga) dan form Edit PO (dbepSusun_). Keduanya di luar
 * .of-rupa, jadi gaya dan susunannya tidak tersentuh. Gayanya: "RUPA FORM ORDER" di simpro-global.css.
 * ============================================================ */
const OFR_PANAH = DBEP_GARIS_('<path d="M6 9l6 6 6-6"/>', "of-r-panah");
const OFR_PRESET = { "S-XL": "S–XL", "S-3XL": "S–3XL", "XS-5XL": "Semua", "Anak 0-12": "0 sampai 12", "Anak 5-15+": "5 sampai 15+" };   // nama di layar; kuncinya tetap di data-preset
const OFR_BARIS = { tahap: ".of-jadwal-baris", titip: ".of-kaink-baris", kain: ".of-komposisi-baris", aksesoris: ".of-aks-baris", chart: ".of-sc-baris" };
const OFR_KOLOM = {
  kain: { ".of-td-kmp-nama": ["Nama kain", "mis. Brokat"], ".of-td-kmp-kons": ["Pemakaian per pcs", "mis. 1,2"], ".of-td-kmp-satuan": ["Satuan"] },
  aksesoris: { ".of-td-kmp-nama": ["Nama aksesoris", "mis. Kancing"], ".of-td-kmp-kons": ["Jumlah per pcs", "mis. 6"], ".of-td-kmp-satuan": ["Satuan"], ".of-td-aks-ket": ["Keterangan", "opsional"] },
  chart: { ".of-td-sc-nama": ["Bagian yang diukur", "mis. Lingkar dada"] }
};
const OFR_MEDAN = {
  tahap: { ".of-f-jadwal-tgl": "Tanggal kirim", ".of-f-jadwal-qty": "Jumlah pcs", ".of-f-jadwal-ket": "Keterangan" },
  titip: { ".of-f-kk-nama": "Nama kain", ".of-f-kk-warna": "Warna", ".of-f-kk-jml": "Jumlah", ".of-f-kk-satuan": "Satuan", ".of-f-kk-tgl": "Perkiraan tiba", ".of-f-kk-ket": "Keterangan" }
};
function ofrEl_(html) { const d = document.createElement("div"); d.innerHTML = html; return d.firstElementChild; }
function ofrNilai_(w, s) { const f = w.querySelector(s); return f ? f.value.trim() : ""; }
function ofrSemua_(w, s) { return [].map.call(w.querySelectorAll(s), function (f) { return f.value.trim(); }).filter(Boolean); }
function ofrTanggal_(iso) { const p = String(iso || "").split("-"), b = RJD_BULAN_INDO[p[1] - 1]; return p.length === 3 && b ? Number(p[2]) + " " + b.charAt(0).toUpperCase() + b.slice(1) + " " + p[0] : ""; }
function ofrKartu_(akar) { return [].slice.call(document.getElementById(akar.__ofr.items).querySelectorAll(".of-item-card")); }
/** Tulisan label diganti, isiannya simpul yang sama. */
function ofrLabel_(f, teks, wajib) {
  const l = f.closest("label"); if (!l) return;
  [].slice.call(l.childNodes).forEach(function (n) { if (n !== f) n.remove(); });
  l.className = "of-r-medan"; l.removeAttribute("style"); l.prepend(ofrEl_("<span>" + teks + (wajib ? " <em>wajib</em>" : "") + "</span>"));
}
function ofrLipat_(kunci, judul, isi) {
  const d = ofrEl_('<details class="of-r-lipat" data-lipat="' + kunci + '"><summary><span>' + judul + '</span><em></em>' + OFR_PANAH + '</summary><div></div></details>');
  isi.forEach(function (e) { if (e) d.lastElementChild.appendChild(e); });
  return d;
}
function ofrBarisBaru_(akar, kunci, kartu) {
  const o = akar.__ofr;
  if (kunci === "tahap") ofTambahBarisJadwal_(o.jadwal); else if (kunci === "titip") ofTambahBarisKainKlien_(o.kaink);
  else if (kunci === "kain") ofTambahBarisKomposisi_(kartu.id); else if (kunci === "aksesoris") ofTambahBarisAksesoris_(kartu.id);
  else if (kunci === "chart") ofTambahBarisSizeChart_(kartu.id);
}

/** Satu kartu produk, sekali saja sesudah ofTambahItem membuatnya. */
function ofrSusunItem_(k) {
  if (k.dataset.rupa) return; k.dataset.rupa = "1";
  const q = function (s) { return k.querySelector(s); }, bungkus = function (s) { return q(s).closest(".of-komposisi-wrap, .of-aks-wrap"); };
  q(".of-item-head").remove();
  if (!ofrNilai_(k, ".of-f-artikel")) q(".of-pilihartikel-wrap").after(ofrEl_('<div class="of-r-pernah"></div>'));   // produk yang sudah terisi tidak ditawari isian lagi
  [[".of-f-brand", "Brand", "Nama brand"], [".of-f-artikel", "Artikel", "mis. CTH 01", true], [".of-f-style", "Style", "mis. Tunik Lengan Panjang"]].forEach(function (a) { ofrLabel_(q(a[0]), a[1], a[3]); q(a[0]).placeholder = a[2]; });
  // ukuran
  const pilih = q(".of-size-pilih"), preset = q(".of-size-preset"), ukuran = ofrEl_('<div class="of-r-bagian"><h3>Ukuran <em>wajib</em></h3><div class="of-r-segmen" role="group" aria-label="Jenis ukuran">' +
    [["dewasa", "Dewasa"], ["anak", "Anak"], ["all", "All size"]].map(function (j) { return '<button type="button" data-ofr="jenis" data-jenis="' + j[0] + '">' + j[1] + '</button>'; }).join("") + '</div></div>');
  pilih.previousElementSibling.remove(); pilih.before(ukuran); ukuran.appendChild(pilih);
  q(".of-size-cek").after(preset); preset.prepend(ofrEl_("<span>Pilih sekaligus:</span>"));
  preset.querySelectorAll("button").forEach(function (b) { b.textContent = OFR_PRESET[b.dataset.preset] || b.dataset.preset; });
  // warna dan jumlah
  const warna = q(".of-warna-wrap"); warna.className = "of-warna-wrap of-r-bagian";
  q(".of-warna-lbl-baris").replaceWith(ofrEl_('<div class="of-r-lebur"><h3>Warna dan jumlah <em>wajib</em></h3><span class="of-r-jumlah"></span></div>'), ofrEl_('<p class="of-r-ket of-r-belum">Pilih ukurannya dulu, kotak jumlahnya muncul di sini.</p>'));
  q(".of-add-warna-btn").textContent = "+ Tambah warna";
  // tambahan: dilipat, urutannya yang paling sering diisi dulu
  const kain = bungkus(".of-kmp-tabel"), aks = bungkus(".of-aks-tabel"), chart = bungkus(".of-sc-tabel"), detail = q(".of-item-detail"), foto = q(".of-f-gambar"), catatan = q(".of-f-catatanitem");
  [kain, aks, chart].forEach(function (w) { w.className = "of-r-tabel"; w.querySelectorAll(".of-komposisi-lbl, .of-komposisi-hint").forEach(function (x) { x.remove(); }); });
  kain.querySelector(".of-jadwal-add").textContent = "+ Tambah kain"; aks.querySelector(".of-jadwal-add").textContent = "+ Tambah aksesoris"; chart.querySelector(".of-jadwal-add").textContent = "+ Tambah bagian";
  kain.prepend(ofrEl_('<p class="of-r-ket">Kode kain tiap warna diisi di kartu warnanya.</p>')); chart.prepend(ofrEl_('<p class="of-r-ket">Kosongkan kalau memakai ukuran standar.</p>'));
  ofrLabel_(foto, "Boleh beberapa foto, paling besar 8 MB per foto"); ofrLabel_(catatan, "Detail yang perlu kami tahu"); catatan.placeholder = "mis. kancing kayu, resleting belakang";
  const lipatan = ofrEl_('<div class="of-r-lipatan"></div>'), bagian = ofrEl_('<div class="of-r-bagian"><h3>Tambahan, boleh menyusul</h3></div>'); bagian.appendChild(lipatan);
  [["foto", "Foto desain", [q(".of-f-fotolama-wrap"), foto.closest("label")]], ["catatan", "Catatan model", [catatan.closest("label")]], ["kain", "Kain dan pemakaiannya", [kain]], ["aksesoris", "Aksesoris", [aks]], ["chart", "Size chart", [chart]]]
    .forEach(function (l) { lipatan.appendChild(ofrLipat_(l[0], l[1], l[2])); });
  detail.replaceWith(bagian); k.appendChild(ofrEl_('<button type="button" class="of-r-teks of-r-merah" data-ofr="hapus">Hapus produk ini</button>'));
}
function ofrJenis_(k) {
  const c = [].filter.call(k.querySelectorAll(".of-f-sizecek"), function (f) { return f.checked; }).map(function (f) { return f.value; });
  if (OF_PRESET_ANGKA[k.querySelector(".of-f-preset").value]) return "anak";
  return c.length ? (c.length === 1 && c[0] === "All Size" ? "all" : "dewasa") : k.dataset.jenis || "dewasa";   // "Anak" yang baru diketuk belum punya ukuran
}
/** Pindah jenis ukuran. Pilihan jenis yang ditinggalkan diingat: salah ketuk lalu kembali tidak menghapus apa pun (jumlahnya: ofrWarna_). */
function ofrPilihJenis_(k, j) {
  const kini = ofrJenis_(k), ingat = k.__jenis || (k.__jenis = {}); if (kini === j) return;
  ingat[kini] = { mode: k.querySelector(".of-f-preset").value, cek: ofSizeAktif_(k) };
  const lalu = ingat[j] || {}; k.dataset.jenis = j;
  ofPakaiPreset(k.id, j === "all" ? "All Size" : lalu.mode || "");
  if (j === "dewasa" && lalu.cek) { k.querySelectorAll(".of-f-sizecek").forEach(function (f) { f.checked = lalu.cek.indexOf(f.value) >= 0; }); ofGantiPreset(k.id); }
}
function ofrWarna_(k) {
  const blok = k.querySelectorAll(".of-warna-blok"), tabel = k.querySelector(".of-f-warnawrap"), n = ofSizeAktif_(k).length, kain = tabel.querySelectorAll(".of-th-kain").length;
  tabel.style.setProperty("--baris", Math.max(1, Math.ceil(n / 6) + Math.ceil(kain / 2))); k.querySelector(".of-r-belum").hidden = n > 0;
  const jumlah = function (b) { return [].reduce.call(b.querySelectorAll(".of-f-size"), function (t, f) { return t + Math.max(0, Number(f.value) || 0); }, 0); };
  blok.forEach(function (b) {
    const kk = b.querySelectorAll(".of-td-kain"), akhir = b.querySelector(".of-td-total");   // kode kain sesudah jumlah per ukuran, juga untuk tombol Tab
    if (kk.length && kk[kk.length - 1].nextElementSibling !== akhir) kk.forEach(function (td) { akhir.before(td); });
    const ingat = b.__ingat || (b.__ingat = {}); let pulih = false;   // jumlah per ukuran: ukuran yang dilepas lalu dipilih lagi kembali dengan isinya
    b.querySelector(".of-f-warna").placeholder = "mis. Hitam"; b.querySelector(".of-f-warna").setAttribute("aria-label", "Nama warna");
    b.querySelectorAll(".of-f-size").forEach(function (f) {
      const s = f.dataset.size;
      if (!f.__ofr) { f.__ofr = true; if (f.value === "" && ingat[s]) { f.value = ingat[s]; pulih = true; } f.inputMode = "numeric"; f.placeholder = "0"; f.setAttribute("aria-label", "Jumlah ukuran " + s); f.parentNode.dataset.nama = s; }
      ingat[s] = f.value;
    });
    b.querySelectorAll(".of-f-kain").forEach(function (f) { if (!f.__ofr) { f.__ofr = true; f.setAttribute("aria-label", "Kode kain " + f.dataset.slot); f.parentNode.dataset.nama = f.dataset.slot; } });
    if (pulih) ofHitungTotalWarna_(b);
  });
  blok.forEach(function (b, i) {
    let s = b.querySelector(".of-r-samakan");
    if (!s) { s = document.createElement("tr"); s.className = "of-r-samakan"; s.innerHTML = '<td><button type="button" class="of-r-teks" data-ofr="samakan"></button></td>'; b.appendChild(s); }
    s.hidden = !i || !n || !jumlah(blok[0]) || !!jumlah(b);
    dbepIsi_(s.querySelector("button"), "Samakan jumlahnya dengan " + rjdEscapeHtml_(ofrNilai_(blok[0], ".of-f-warna") || "warna pertama"));
  });
}
/** Nama kolom ditaruh di selnya: satu baris tabel jadi satu kelompok isian, tiap kotak membawa namanya sendiri. */
function ofrTabel_(k) {
  Object.keys(OFR_KOLOM).forEach(function (j) {
    k.querySelectorAll('[data-lipat="' + j + '"] tbody tr').forEach(function (r) {
      Object.keys(OFR_KOLOM[j]).forEach(function (s) {
        const td = r.querySelector(s), x = OFR_KOLOM[j][s]; if (!td || td.dataset.nama) return;
        td.dataset.nama = x[0]; const f = td.querySelector("input, select"); f.setAttribute("aria-label", x[0]); if (x[1]) f.placeholder = x[1];
      });
      const sz = r.querySelectorAll(".of-f-kmp-sz, .of-f-sc-nilai");
      sz.forEach(function (f) { if (!f.parentNode.dataset.nama) { f.parentNode.dataset.nama = f.dataset.size; f.setAttribute("aria-label", "Ukuran " + f.dataset.size); if (j === "chart") f.placeholder = "cm"; } });
      if (j !== "kain") return;
      let b = r.querySelector(".of-r-beda"); if (!b) { b = document.createElement("td"); b.className = "of-r-beda"; b.innerHTML = '<button type="button" class="of-r-teks" data-ofr="beda">Pemakaiannya beda tiap ukuran</button>'; r.appendChild(b); }
      if ([].some.call(sz, function (f) { return f.value; })) r.dataset.beda = "1";
      b.hidden = !!r.dataset.beda || !sz.length;
    });
  });
}
/** Chip "pernah dipesan". Pilihannya tetap lewat <select> artikel dan ofTerapkanArtikel, jadi aturan "ketikan orang tidak ditimpa" ikut. */
function ofrPernah_(k, boleh) {
  const w = k.querySelector(".of-r-pernah"), asal = window.RJD_MASTER_ARTIKEL, d = (boleh && asal) || []; if (!w) return;
  if (k.__asal !== asal) { k.__asal = asal; delete k.dataset.pernah; delete k.dataset.kabar; }   // daftar klien lain: nomornya bukan artikel yang sama
  const nama = function (a) { return a.style || a.artikel || a.brand || ""; }, kembar = {}; d.forEach(function (a) { kembar[nama(a)] = (kembar[nama(a)] || 0) + 1; });
  const tampil = d.length <= 7 || k.dataset.semua ? d.length : 6;
  dbepIsi_(w, !d.length ? "" : '<span>Pernah dipesan, ketuk untuk mengisi</span><div class="of-r-pil">' + d.slice(0, tampil).map(function (a, i) {
    return '<button type="button" data-ofr="pernah" data-n="' + i + '" aria-pressed="' + (k.dataset.pernah === String(i)) + '">' + rjdEscapeHtml_(kembar[nama(a)] > 1 ? [a.artikel, a.style].filter(Boolean).join(" · ") : nama(a)) + '</button>';
  }).join("") + (tampil < d.length ? '<button type="button" data-ofr="semua">' + (d.length - tampil) + ' lainnya</button>' : "") + '</div>' + (k.dataset.kabar ? '<p class="of-r-ket" role="status">' + k.dataset.kabar + '</p>' : ""));
}
function ofrPakaiPernah_(k, n) {
  const sel = k.querySelector(".of-f-pilihartikel"), a = (window.RJD_MASTER_ARTIKEL || [])[n]; if (!a) return;
  k.querySelectorAll(".of-komposisi-baris, .of-aks-baris").forEach(function (r) { if (!ofrSemua_(r, "input").length) r.remove(); });   // baris kosong dari lipatan yang sempat dibuka bukan isian orang
  sel.value = String(n); if (sel.value !== String(n)) { ofIsiPilihanArtikel_(sel); sel.value = String(n); }   // pilihan yang belum ada di <select> hilang diam-diam dan terbaca baris kosong
  ofTerapkanArtikel(sel); k.dataset.pernah = String(n);
  const sama = [[".of-f-brand", a.brand], [".of-f-artikel", a.artikel], [".of-f-style", a.style]].every(function (x) { return ofrNilai_(k, x[0]) === String(x[1] || "").trim(); });
  k.dataset.kabar = sama ? "Terisi dari order sebelumnya. Tinggal ukuran, warna, dan jumlahnya." : "Yang sudah Anda ketik tidak diganti.";
}

/** Isi satu produk seperti yang akan dikirim (aturan jumlahnya sama dengan ofKumpulkanItemsAsync + rjdTotalQtyWarna_). */
function ofrBaca_(k, n) {
  const label = !!OF_PRESET_ANGKA[k.querySelector(".of-f-preset").value], brand = ofrNilai_(k, ".of-f-brand"), artikel = ofrNilai_(k, ".of-f-artikel"), style = ofrNilai_(k, ".of-f-style");
  const warna = [].map.call(k.querySelectorAll(".of-warna-blok"), function (b) {
    const qty = {}, rinci = []; let t = 0;
    b.querySelectorAll(".of-f-size").forEach(function (f) { const q = Number(f.value); if (q > 0) { qty[f.dataset.size] = q; t += q; rinci.push(f.dataset.size + (label ? ": " : " ") + dbepN_(q)); } });
    const lain = label ? "" : b.dataset.detaillain || ""; rjdDetailAllSizeUrai_(lain).forEach(function (e) { rinci.push(e.label + ": " + dbepN_(e.qty)); });
    return { blok: b, nama: ofrNilai_(b, ".of-f-warna"), jumlah: label ? t : rjdTotalQtyWarna_({ sizeQty: qty, detailAllSize: lain }), rinci: rinci, kode: [].map.call(b.querySelectorAll(".of-f-kain"), function (f) { return f.value.trim() ? f.dataset.slot + " " + f.value.trim() : ""; }).filter(Boolean) };
  });
  const status = { foto: k.querySelectorAll(".of-foto-item").length + k.querySelector(".of-f-gambar").files.length, catatan: ofrNilai_(k, ".of-f-catatanitem"), kain: ofrSemua_(k, ".of-f-kmp-nama").join(", "), aksesoris: ofrSemua_(k, ".of-f-aks-nama").join(", "), chart: ofBacaSizeChart_(k).length };
  status.foto = status.foto ? status.foto + " foto" : ""; status.chart = status.chart ? status.chart + " bagian" : "";
  return { kartu: k, nama: style || artikel || "Produk " + (n + 1), brand: brand, artikel: artikel, style: style, warna: warna, status: status, jumlah: warna.reduce(function (t, w) { return t + w.jumlah; }, 0),
    terisi: !!(brand || artikel || style || status.foto || status.catatan || warna.some(function (w) { return w.nama || w.jumlah; })) };
}
function ofrBacaKirim_(akar) {
  const o = akar.__ofr, id = function (x) { return document.getElementById(x); }, baru = id(o.berkas).files.length;
  return { tanggal: ofrTanggal_(id(o.tanggal).value), tahap: ofKumpulkanJadwalKirim_(o.jadwal), titip: ofKumpulkanKainKlien_(o.kaink), pesan: id(o.catatan).value.trim(), berkas: baru ? baru + " file" : o.berkasLama ? "tersimpan" : "" };
}
/** Semua yang DITAMPILKAN dihitung ulang dari isian. Dipanggil sesudah tiap isian, ketukan, dan perubahan susunan. */
function ofrSegar_(akar) {
  const o = akar.__ofr; if (!o || !document.getElementById(o.items)) return;
  const kartu = ofrKartu_(akar); kartu.forEach(ofrSusunItem_);
  if (kartu.indexOf(o.aktif) < 0) o.aktif = kartu[Math.min(o.urut || 0, kartu.length - 1)] || null;
  o.urut = Math.max(0, kartu.indexOf(o.aktif));
  kartu.forEach(function (k) {
    k.hidden = k !== o.aktif; k.lastElementChild.hidden = kartu.length < 2; ofrWarna_(k); ofrTabel_(k); ofrPernah_(k, !o.pernah || o.pernah());
    const j = ofrJenis_(k), all = k.querySelector('.of-f-sizecek[value="All Size"]'); k.querySelector(".of-size-pilih").dataset.jenis = j;
    k.querySelectorAll(".of-r-segmen button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.jenis === j)); });
    k.querySelectorAll(".of-size-preset-btn").forEach(function (b) { b.setAttribute("aria-pressed", String(b.classList.contains("aktif"))); });
    all.closest("label").hidden = !(j === "dewasa" && all.checked);   // order lama yang mencampur All Size dengan ukuran huruf: tetap terlihat dan bisa dilepas
  });
  const d = kartu.map(ofrBaca_), total = d.reduce(function (t, x) { return t + x.jumlah; }, 0), isi = d.filter(function (x) { return x.terisi; }), kirim = ofrBacaKirim_(akar);
  d.forEach(function (x) {
    x.warna.forEach(function (w) { const t = w.blok.querySelector(".of-f-totalwarna"), n = dbepN_(w.jumlah); if (t.textContent !== n) t.textContent = n; });   // termasuk ukuran lain yang tidak bisa diubah di sini
    dbepIsi_(x.kartu.querySelector(".of-r-jumlah"), x.jumlah ? dbepN_(x.jumlah) + " pcs" : "");
    Object.keys(x.status).forEach(function (s) { const l = x.kartu.querySelector('[data-lipat="' + s + '"] > summary > em'); dbepIsi_(l, s === "catatan" && x.status[s] ? "terisi" : rjdEscapeHtml_(x.status[s]) || "belum diisi"); });
  });
  const st = { tahap: kirim.tahap.length ? kirim.tahap.length + " tahap" : "", titip: kirim.titip.map(function (x) { return x.nama; }).join(", "), pesan: kirim.pesan ? "terisi" : "", berkas: kirim.berkas };
  Object.keys(st).forEach(function (s) { dbepIsi_(akar.querySelector('.of-r-kirim [data-lipat="' + s + '"] > summary > em'), rjdEscapeHtml_(st[s]) || "belum diisi"); });
  ["tahap", "titip"].forEach(function (j) { akar.querySelectorAll(OFR_BARIS[j]).forEach(function (r) { Object.keys(OFR_MEDAN[j]).forEach(function (s) { const f = r.querySelector(s); if (f.parentNode === r) { const l = ofrEl_('<label class="of-r-medan"><span>' + OFR_MEDAN[j][s] + '</span></label>'); f.before(l); l.appendChild(f); f.placeholder = s === ".of-f-kk-nama" ? "mis. Brokat" : s === ".of-f-kk-warna" ? "mis. Hitam" : s === ".of-f-jadwal-ket" ? "mis. Part 1" : /-ket$/.test(s) ? "opsional" : "0"; } }); }); });
  dbepIsi_(akar.querySelector(".of-r-tab"), d.map(function (x, n) { return '<button type="button" data-ofr="tab" data-n="' + n + '" aria-pressed="' + (x.kartu === o.aktif) + '"><span>' + rjdEscapeHtml_(x.nama) + '</span>' + (x.jumlah ? ' <i>' + dbepN_(x.jumlah) + '</i>' : "") + '</button>'; }).join("") + '<button type="button" class="of-r-baru" data-ofr="produk">+ Produk</button>');
  dbepIsi_(akar.querySelector(".of-r-total"), '<b>' + dbepN_(total) + ' pcs</b><small>' + rjdEscapeHtml_(isi.length > 1 ? isi.length + " produk" : isi.length ? isi[0].nama : "Belum ada produk") + '</small>');
  dbepIsi_(akar.querySelector(".of-r-ringkas"), '<h2>Ringkasan</h2>' + isi.map(function (x) { return ofrPasangan_(x.nama, dbepN_(x.jumlah) + " pcs"); }).join("") + ofrPasangan_("Target kirim", kirim.tanggal || "belum diisi"));
  akar.querySelector(".of-r-bar").hidden = !!o.tampil && !o.tampil();
  if (o.menagih) { const kurang = ofrKurang_(akar); o.menagih = kurang.length > 0; ofrTagih_(akar, kurang); }
  if (o.amati) o.amati.takeRecords();   // tulisan fungsi ini sendiri bukan perubahan susunan
}
function ofrPasangan_(a, b) { return '<div class="of-r-brs"><span>' + rjdEscapeHtml_(a) + '</span><b>' + rjdEscapeHtml_(b) + '</b></div>'; }

/** Yang masih kurang, dengan isian yang dituju. Aturannya memuat semua isi ofCekItemBelumLengkap_, jadi yang lolos di sini tidak ditolak lagi di sana. */
function ofrKurang_(akar) {
  const o = akar.__ofr, h = o.siapa ? o.siapa().kurang.slice() : [], d = ofrKartu_(akar).map(ofrBaca_), isi = d.filter(function (x) { return x.terisi; });
  (isi.length ? isi : d.slice(0, 1)).forEach(function (x) {
    const k = x.kartu, awal = isi.length > 1 ? x.nama + ": " : "", tambah = function (teks, el) { h.push({ teks: awal + (awal ? teks.charAt(0).toLowerCase() + teks.slice(1) : teks), el: el }); };
    if (!x.artikel) tambah("Artikel", k.querySelector(".of-f-artikel"));
    const bernama = x.warna.filter(function (w) { return w.nama; });
    if (!bernama.length && !x.jumlah) tambah("Nama warna", x.warna[0].blok.querySelector(".of-f-warna"));
    x.warna.forEach(function (w) { if (!w.nama && w.jumlah) tambah("Nama warna untuk " + dbepN_(w.jumlah) + " pcs", w.blok.querySelector(".of-f-warna")); });
    if (!x.jumlah) { if (!ofSizeAktif_(k).length) tambah("Ukuran", k.querySelector(".of-r-segmen")); else tambah("Jumlah per ukuran", (bernama[0] || x.warna[0]).blok.querySelector(".of-f-size")); }
  });
  akar.querySelectorAll(".of-r-isi input[type=file]").forEach(function (f) { [].forEach.call(f.files, function (b) { if (b.size > 8 * 1024 * 1024) h.push({ teks: "File " + b.name + " lebih besar dari 8 MB", el: f }); }); });
  return h;
}
function ofrTagih_(akar, kurang) {
  const w = akar.querySelector(".of-r-kurang"); akar.__ofr.kurang = kurang; w.hidden = !kurang.length;
  akar.querySelectorAll(".of-r-salah").forEach(function (e) { e.classList.remove("of-r-salah"); }); kurang.forEach(function (x) { if (x.el) x.el.classList.add("of-r-salah"); });
  dbepIsi_(w, '<b>' + (akar.__ofr.simpan ? "Belum bisa disimpan." : "Belum bisa dikirim.") + '</b> Lengkapi dulu:' + kurang.map(function (x, n) { return '<button type="button" data-ofr="kurang" data-n="' + n + '">' + rjdEscapeHtml_(x.teks) + '</button>'; }).join(""));
}
function ofrTinjau_(akar) {
  const o = akar.__ofr, d = ofrKartu_(akar).map(ofrBaca_), siapa = o.siapa ? o.siapa().baris : [], kirim = ofrBacaKirim_(akar), teks = rjdEscapeHtml_;
  const kepala = function (nama, ket, ke) { return '<div class="of-r-lebur"><div><h2>' + teks(nama) + '</h2>' + (ket ? '<p class="of-r-ket">' + teks(ket) + '</p>' : "") + '</div><button type="button" class="of-r-teks" data-ofr="ubah" data-ke="' + ke + '">Ubah<span class="of-r-sr"> ' + teks(nama) + '</span></button></div>'; };
  const panjang = function (a, b) { return b ? '<div class="of-r-brs of-r-panjang"><span>' + teks(a) + '</span><b>' + teks(b) + '</b></div>' : ""; };
  akar.querySelector(".of-r-periksa").innerHTML = '<div class="of-r-judul"><h1 tabindex="-1">Periksa dulu</h1><p>' + (o.simpan ? "Perubahan belum tersimpan sampai tombol Simpan perubahan ditekan." : "Order belum tercatat sampai tombol Kirim order ditekan.") + '</p></div>' +
    d.map(function (x, n) {
      if (!x.terisi) return "";
      return '<section class="of-r-kartu">' + kepala(x.nama, [x.brand, x.style ? x.artikel : "", dbepN_(x.jumlah) + " pcs"].filter(Boolean).join(" · "), n) + '<div>' +
        x.warna.filter(function (w) { return w.nama; }).map(function (w) { return '<div class="of-r-wrn"><b>' + teks(w.nama) + '</b><b>' + dbepN_(w.jumlah) + '</b><span' + (w.jumlah ? "" : ' class="of-r-merah"') + '>' + (teks(w.rinci.join(" · ")) || "belum ada jumlahnya") + '</span>' + (w.kode.length ? '<span>Kain: ' + teks(w.kode.join(", ")) + '</span>' : "") + '</div>'; }).join("") +
        panjang("Catatan model", x.status.catatan) + panjang("Foto desain", x.status.foto) + panjang("Kain", x.status.kain) + panjang("Aksesoris", x.status.aksesoris) + panjang("Size chart", x.status.chart) + '</div></section>';
    }).join("") + '<button type="button" class="of-r-biasa of-r-lagi" data-ofr="produk">+ Tambah produk lain</button>' +
    '<section class="of-r-kartu">' + kepala("Pengiriman", "", "kirim") + '<div>' + ofrPasangan_("Target kirim", kirim.tanggal || "belum diisi") +
      panjang("Kirim bertahap", kirim.tahap.map(function (t) { return [ofrTanggal_(t.tanggal), t.qty ? dbepN_(t.qty) + " pcs" : "", t.keterangan].filter(Boolean).join(", "); }).join("; ")) +
      panjang("Kain dari Anda", kirim.titip.map(function (t) { return [t.nama, t.warna, t.jumlah ? t.jumlah.toLocaleString("id-ID") + " " + t.satuan : ""].filter(Boolean).join(" "); }).join("; ")) + panjang("Catatan order", kirim.pesan) + panjang("File lain", kirim.berkas) + '</div></section>' +
    (siapa.length ? '<section class="of-r-kartu">' + kepala("Data Anda", "", "siapa") + '<div>' + siapa.map(function (x) { return ofrPasangan_(x[0], x[1]); }).join("") + '</div></section>' : "");
}
function ofrLangkah_(akar, langkah) {
  const o = akar.__ofr, p = langkah === "periksa", q = function (s) { return akar.querySelector(s); }, badan = q(".lp-edit-modal-body");
  if (p && o.langkah !== "periksa") o.gulir = badan ? badan.scrollTop : window.scrollY;
  o.langkah = langkah; q(".of-r-isi").hidden = p; q(".of-r-periksa").hidden = !p; q(".of-r-maju").hidden = p; q(".of-r-mundur").hidden = !p; document.getElementById(o.tombol).hidden = !p;
  const batal = q(".lp-edit-cancel"); if (batal) batal.hidden = p;
  document.getElementById(o.galat).classList.add("hidden"); akar.dataset.langkah = langkah;
  const ke = p ? 0 : o.gulir || 0; if (badan) badan.scrollTop = ke; else window.scrollTo({ top: ke, behavior: "instant" });
  if (p) q(".of-r-periksa h1").focus({ preventScroll: true });
}
function ofrPeriksa_(akar) {
  const o = akar.__ofr;
  ofrKartu_(akar).forEach(function (k) {   // baris warna yang benar-benar kosong dilepas; yang berisi tanpa nama ditagih di bawah
    const b = [].slice.call(k.querySelectorAll(".of-warna-blok")), kosong = b.filter(function (x) { return !x.dataset.detaillain && !ofrSemua_(x, "input").length; });
    kosong.slice(kosong.length === b.length ? 1 : 0).forEach(function (x) { x.remove(); });
  });
  const kurang = ofrKurang_(akar); o.menagih = kurang.length > 0; ofrTagih_(akar, kurang); ofrSegar_(akar);
  if (kurang.length) { akar.querySelector(".of-r-kurang").scrollIntoView({ block: "center" }); return false; }
  ofrTinjau_(akar); ofrLangkah_(akar, "periksa"); return true;
}
/** Ke satu isian, di mana pun ia berada: kembali dari Periksa, tab produknya dibuka, lipatannya dibuka. */
function ofrTuju_(akar, el, atas) {
  const o = akar.__ofr, k = el.closest(".of-item-card"), l = el.closest("details");
  if (o.langkah === "periksa") ofrLangkah_(akar, "isi");
  if (k) { o.aktif = k; ofrSegar_(akar); } if (l) l.open = true;
  el.scrollIntoView({ block: atas ? "start" : "center" }); const f = el.matches("input, select, textarea") ? el : atas ? null : el.querySelector("button, input"); if (f) f.focus({ preventScroll: true });
}
function ofrProdukBaru_(akar) {
  const o = akar.__ofr, kosong = ofrKartu_(akar).map(ofrBaca_).filter(function (x) { return !x.terisi; })[0];   // satu produk kosong cukup
  if (!kosong) ofTambahItem(o.items);
  o.aktif = kosong ? kosong.kartu : ofrKartu_(akar).pop(); ofrSegar_(akar); ofrTuju_(akar, akar.querySelector(".of-r-produk"), true);
}
function ofrHapusProduk_(akar, k) {
  const x = ofrBaca_(k, ofrKartu_(akar).indexOf(k)), hapus = function () { ofHapusItem(k.id); ofrSegar_(akar); ofrTuju_(akar, akar.querySelector(".of-r-produk"), true); };
  if (!x.terisi || typeof rjdKartu_ !== "function") { hapus(); return; }
  rjdKartu_({ id: "of-r-hapus", judul: "Hapus " + x.nama + "?", ket: "Isian produk ini" + (x.jumlah ? ", " + dbepN_(x.jumlah) + " pcs," : "") + " akan hilang dari form.", isian: [], tombol: "Hapus produk", bahaya: true, tidak: "Batal", kirim: function () { hapus(); return Promise.resolve(true); } });
}
function ofrKetuk_(akar, e) {
  const o = akar.__ofr, t = e.target.closest("[data-ofr], .of-jadwal-add, .of-add-warna-btn"); if (!t) return;
  const a = t.dataset.ofr, k = t.closest(".of-item-card"), n = Number(t.dataset.n);
  if (o.langkah === "periksa" && document.getElementById(o.tombol).disabled) return;   // selagi mengirim, form tidak dibuka lagi
  if (!a || a === "baris") {   // baris baru: langsung bisa diketik (tombol lama menambahkannya sendiri lewat onclick)
    const l = t.closest("details"), j = l ? l.dataset.lipat : ""; if (a) ofrBarisBaru_(akar, j, k); ofrSegar_(akar);
    const r = [].slice.call((l || k).querySelectorAll(l ? OFR_BARIS[j] : ".of-warna-blok")).pop(), f = r && r.querySelector("input"); if (f) f.focus(); return;
  }
  if (a === "tab") o.aktif = ofrKartu_(akar)[n]; else if (a === "produk") ofrProdukBaru_(akar); else if (a === "hapus") ofrHapusProduk_(akar, k);
  else if (a === "jenis") ofrPilihJenis_(k, t.dataset.jenis); else if (a === "pernah") ofrPakaiPernah_(k, n); else if (a === "semua") k.dataset.semua = "1"; else if (a === "beda") t.closest("tr").dataset.beda = "1";
  else if (a === "samakan") { const b = t.closest(".of-warna-blok"), asal = k.querySelector(".of-warna-blok"); b.querySelectorAll(".of-f-size").forEach(function (f, i) { f.value = asal.querySelectorAll(".of-f-size")[i].value; }); ofHitungTotalWarna_(b); }
  else if (a === "periksa") ofrPeriksa_(akar); else if (a === "mundur") ofrLangkah_(akar, "isi");
  else if (a === "kurang") { if (o.kurang[n]) ofrTuju_(akar, o.kurang[n].el); }
  else if (a === "ubah") { const ke = t.dataset.ke; ofrTuju_(akar, ke === "kirim" ? akar.querySelector(".of-r-kirim") : ke === "siapa" ? akar.querySelector(".of-r-siapa") : ofrKartu_(akar)[ke], true); }
  ofrSegar_(akar);
}
function ofrPasang_(akar, o) {
  if (!akar || akar.__ofr) return;
  const id = function (x) { return document.getElementById(x); }, items = id(o.items), tambah = function (t) { return ofrEl_('<button type="button" class="of-jadwal-add" data-ofr="baris">+ ' + t + '</button>'); };
  akar.__ofr = o; o.langkah = akar.dataset.langkah = "isi"; akar.classList.add("of-rupa");
  const produk = ofrEl_('<section class="of-r-kartu of-r-produk"><div class="of-r-tab" role="group" aria-label="Produk di order ini"></div></section>'), kirim = ofrEl_('<section class="of-r-kartu of-r-kirim"><h2>Pengiriman</h2><label class="of-r-medan of-r-tanggal"><span>Target tanggal kirim</span></label><div class="of-r-lipatan"></div></section>');
  items.before(produk); produk.appendChild(items); produk.after(kirim);
  const lama = id(o.tanggal).closest(".of-form-section"), catatan = ofrEl_('<label class="of-r-medan"><span>Pesan untuk tim kami</span></label>'), berkas = ofrEl_('<label class="of-r-medan"><span>' + (o.berkasLama ? "File tersimpan di atas diganti kalau Anda memilih file baru" : "Mis. size pack, paling besar 8 MB per file") + '</span></label>');
  kirim.querySelector(".of-r-tanggal").appendChild(id(o.tanggal)); id(o.catatan).placeholder = "mis. desain menyusul, warna bisa disesuaikan"; catatan.appendChild(id(o.catatan)); berkas.appendChild(id(o.berkas));
  [["tahap", "Kirim bertahap", [id(o.jadwal), tambah("Tambah tahap")]], ["titip", "Kain dari Anda", [id(o.kaink), tambah("Tambah kain")]], ["pesan", "Catatan order", [catatan]], ["berkas", "File lain", [o.berkasLama ? ofrEl_(o.berkasLama) : null, berkas]]]
    .forEach(function (l) { kirim.lastElementChild.appendChild(ofrLipat_(l[0], l[1], l[2])); });
  if (lama) lama.remove();   // wadah lama di template halaman order; isiannya sudah pindah
  const bar = akar.querySelector(".of-r-bar"), tombol = id(o.tombol), isi = akar.querySelector(".of-r-isi");
  isi.after(ofrEl_('<div class="of-r-periksa" hidden></div>')); isi.appendChild(ofrEl_('<div class="of-r-kurang" role="alert" hidden></div>'));
  bar.prepend(id(o.galat), ofrEl_('<div class="of-r-ringkas"></div>'), ofrEl_('<div class="of-r-total"></div>'));
  tombol.before(ofrEl_('<button type="button" class="of-r-biasa of-r-mundur" data-ofr="mundur" hidden>Kembali</button>'), ofrEl_('<button type="button" class="of-r-utama of-r-maju" data-ofr="periksa">Periksa order</button>')); tombol.classList.add("of-r-utama"); tombol.hidden = true;
  akar.addEventListener("click", function (e) { ofrKetuk_(akar, e); });
  ["input", "change"].forEach(function (ev) { akar.addEventListener(ev, function (e) { const t = e.target.closest ? e.target.closest(".of-f-komposisi, .of-f-aksesoris") : null; if (t) delete t.dataset.autofill; ofrSegar_(akar); }); });   // daftar kain/aksesoris yang diubah orang tidak diganti lagi oleh chip
  akar.addEventListener("toggle", function (e) {   // toggle tidak menggelembung, jadi ditangkap di jalan turun
    const d = e.target; if (!d.open || !d.dataset || !d.dataset.lipat) return;
    if (OFR_BARIS[d.dataset.lipat] && !d.querySelector(OFR_BARIS[d.dataset.lipat])) ofrBarisBaru_(akar, d.dataset.lipat, d.closest(".of-item-card"));   // lipatan kosong dibuka = satu baris siap diisi; baris kosong tidak ikut terkirim
    d.querySelectorAll("textarea.rjd-autogrow").forEach(rjdAutoGrow);
  }, true);
  o.amati = new MutationObserver(function () { ofrSegar_(akar); }); o.amati.observe(items, { childList: true, subtree: true });   // kartu, warna, ukuran, dan daftar artikel yang datang belakangan
  [o.jadwal, o.kaink].forEach(function (x) { o.amati.observe(id(x), { childList: true }); });
  ofrSegar_(akar); o.awal = ofrSidik_(akar);
}
/** Sidik isian: untuk bertanya sebelum form yang sudah diisi ditutup. Baris kosong dan satuannya tidak dihitung. */
function ofrSidik_(akar) {
  return [].map.call(akar.querySelectorAll(".of-r-isi :is(input, select, textarea)"), function (f) {
    if (f.type === "file") return f.files.length || ""; if (f.type === "checkbox") return f.checked ? f.value : "";
    if (f.tagName === "SELECT") { const r = f.closest("tr, .of-kaink-baris"); return r && ofrSemua_(r, "input").length ? f.value : ""; }
    return f.value;
  }).filter(Boolean).join("\u0001") + "|" + akar.querySelectorAll(".of-foto-item").length;
}
/** Silang dan Batal. Fungsi tutupnya sendiri tetap menutup langsung (dipakai sesudah kiriman berhasil). */
function ofrTutupTanya_(idLapis, tutup) {
  const akar = document.getElementById(idLapis), o = akar && akar.__ofr;
  if (!o || ofrSidik_(akar) === o.awal || typeof rjdKartu_ !== "function") { tutup(); return; }
  rjdKartu_({ id: "of-r-tutup", judul: o.simpan ? "Tutup tanpa menyimpan?" : "Tutup tanpa mengirim?", ket: "Isian di form ini belum " + (o.simpan ? "disimpan" : "dikirim") + " dan akan hilang.", isian: [], tombol: o.simpan ? "Tutup tanpa menyimpan" : "Tutup tanpa mengirim", bahaya: true, tidak: "Kembali ke form",
    kirim: function () { tutup(); return Promise.resolve(true); } });
}


/* ============================================================================
 * KARTU MELAYANG BERSAMA -- rjdKartu_ (Femri 15 Des 2026: "Buat form di halaman lain melayang juga", lalu memilih kotak tanya + Upah).
 * Menggantikan kotak tanya bawaan peramban (window.prompt) di Upah, Kalkulator, Produksi (termasuk Order Masuk: Tolak, Tolak pengajuan
 * klien baru, abaikan batas kredit -- omKartuTolak_ / omKartuKredit_), Invoice, dan Pengiriman, dan menjadi wadah form
 * Ubah slip draf dan Catat nominasi di Upah. Bentuknya kembaran kartu tab Kasbon (v517, #ks-kb-ml di simpro-kas.js): satu <dialog> di badan
 * halaman, menempel di atas layar HP (--tinggi = bagian layar yang tidak tertutup papan ketik), tombolnya menempel di bawah isinya.
 * Halaman Kas tetap memakai kartunya sendiri.
 *   o.id (id form), o.judul, o.siapa dan o.ket (HTML: datanya sudah di-escape pemanggil), o.isian = [{ nama, label, jenis: teks|tanggal|angka|pilih,
 *   awal, petunjuk, maks, min, hurufSaja, wajib (bawaan true), separuh, id, pilihan: [[nilai, teks], ...] }], o.periksa(nilai) -> "" | sebab,
 *   o.tombol, o.utama (tombol biru tua) | o.bahaya (tulisan merah), o.idTombol, o.tidak, o.kirim(nilai) -> Promise, o.diLuar(teks).
 * o.kirim menjawab true = tersimpan (kartu ditutup) atau teks sebab gagal (tampil di kartu, isiannya utuh). Penjaga sibuk halaman tetap di
 * fungsi kirim halamannya; jawabannya ("masih diproses") ikut tampil di kartu.
 * Kartu boleh ditutup selagi menyimpan: kirimannya jalan terus. Jawaban GAGAL yang tiba sesudah kartunya ditutup / diganti dibawa ke o.diLuar(teks)
 * -- wajib diisi halaman yang tidak menulis kegagalannya sendiri ke pesan halaman (Pengiriman, Invoice: alert seperti dulu); tanpa itu sebabnya
 * hilang tanpa jejak. Jawaban kiriman lama tidak menyentuh kartu yang dibuka sesudahnya (RJD_ML). Ketukan di luar kartu menutupnya hanya kalau belum ada isian yang diubah.
 * Beda dari window.prompt yang digantinya: alasan yang kurang huruf ditolak DI KARTU (isiannya utuh), bukan sesudah kotaknya tertutup.
 * ========================================================================== */
let RJD_ML = null;
function rjdMl_() {
  let el = document.getElementById("rjd-ml"); if (el) return el;
  el = document.createElement("dialog"); el.id = "rjd-ml"; el.setAttribute("aria-labelledby", "rjd-ml-judul");
  el.innerHTML = '<form class="rjd-ml-isi" novalidate></form><div id="rjd-ml-pesan" role="alert" hidden></div><button type="button" class="rjd-ml-x" data-ml-tutup="1" aria-label="Tutup">&#215;</button>';
  document.body.appendChild(el);
  el.addEventListener("submit", function (e) { e.preventDefault(); rjdMlKirim_(); });
  el.addEventListener("input", function () { rjdMlPesan_(""); });
  let luar = false; el.addEventListener("mousedown", function (e) { luar = e.target === el; });
  el.addEventListener("click", function (e) {
    if (e.target === el) { if (luar && !rjdMlTerisi_()) el.close(); return; }   // ketukan di luar kartu menutupnya, kecuali sudah ada isian
    const t = e.target.closest ? e.target.closest("[data-ml-tutup]") : null; if (t) el.close();
  });
  el.addEventListener("close", function () { if (!el.open) el.firstChild.innerHTML = ""; });
  const v = window.visualViewport, ukur = function () { el.style.setProperty("--tinggi", Math.round(v.height) + "px"); };   // bagian layar yang tidak tertutup papan ketik
  if (v) { ukur(); v.addEventListener("resize", ukur); }
  return el;
}
function rjdMlIdIsian_(f) { return f.id || "rjd-ml-" + f.nama; }
function rjdKartu_(o) {
  const e = rjdEscapeHtml_, el = rjdMl_(), isi = el.firstChild;
  const kotak = function (f) {
    const id = e(rjdMlIdIsian_(f)), ph = f.petunjuk ? ' placeholder="' + e(f.petunjuk) + '"' : '', awal = f.awal === undefined || f.awal === null ? "" : String(f.awal);
    let k;
    if (f.jenis === "pilih") k = '<select id="' + id + '" name="' + e(f.nama) + '">' + (f.pilihan || []).map(function (p) {
      return '<option value="' + e(p[0]) + '"' + (String(p[0]) === awal ? ' selected' : '') + '>' + e(p[1]) + '</option>'; }).join("") + '</select>';
    else k = '<input id="' + id + '" name="' + e(f.nama) + '" type="' + (f.jenis === "tanggal" ? "date" : "text") + '"' + (f.jenis === "angka" ? ' inputmode="numeric"' : '') +
      ' autocomplete="off"' + (f.maks ? ' maxlength="' + Number(f.maks) + '"' : '') + ph + ' value="' + e(awal) + '">';
    return '<div class="rjd-beli-field' + (f.separuh ? ' rjd-ml-separuh' : '') + '"><label for="' + id + '">' + e(f.label) + '</label>' + k + '</div>';
  };
  isi.id = o.id || "";
  isi.innerHTML = '<div class="rjd-ml-judul" id="rjd-ml-judul">' + e(o.judul) + '</div>' + (o.siapa ? '<p class="rjd-ml-siapa">' + o.siapa + '</p>' : '') +
    (o.ket ? '<p class="rjd-ml-ket">' + o.ket + '</p>' : '') + ((o.isian || []).length ? '<div class="rjd-beli-form">' + o.isian.map(kotak).join("") + '</div>' : '') +
    '<div class="rjd-ml-aksi"><button type="submit" class="rjd-ml-btn' + (o.bahaya ? ' rjd-ml-btn-bahaya' : (o.utama ? ' rjd-ml-btn-utama' : '')) + '"' + (o.idTombol ? ' id="' + e(o.idTombol) + '"' : '') + '>' + e(o.tombol || "Simpan") + '</button>' +
    '<button type="button" class="rjd-ml-btn" data-ml-tutup="1">' + e(o.tidak || "Tidak jadi") + '</button></div>';
  RJD_ML = { o: o, sibuk: false };
  rjdMlPesan_("");
  if (!el.open) el.showModal();
  isi.scrollTop = 0;
  Array.prototype.forEach.call(isi.querySelectorAll("input, select"), function (x) { x.dataset.awal = x.value; });
  const pertama = isi.querySelector("input, select"); if (pertama && o.fokus !== false) pertama.focus();
  return el;
}
function rjdMlTerisi_() {
  return Array.prototype.some.call(document.querySelectorAll("#rjd-ml .rjd-ml-isi :is(input, select)"), function (x) { return x.dataset.awal !== undefined && x.dataset.awal !== x.value; });
}
/** Menulis ke bilah pesan kartu. true = kartunya terbuka, jadi pesannya terlihat. */
function rjdMlPesan_(teks, galat) {
  const el = document.getElementById("rjd-ml"), p = document.getElementById("rjd-ml-pesan"); if (!el || !p) return false;
  p.textContent = teks || ""; p.hidden = !teks; p.classList.toggle("rjd-ml-galat", !!galat); return el.open;
}
/** Isian kartu: nilai yang sudah dipangkas, per nama. */
function rjdMlNilai_() {
  const n = {}; ((RJD_ML && RJD_ML.o.isian) || []).forEach(function (f) { const x = document.getElementById(rjdMlIdIsian_(f)); n[f.nama] = x ? String(x.value || "").trim() : ""; });
  return n;
}
function rjdMlSebab_(f, v) {
  if (!v) return f.wajib === false ? "" : (f.jenis === "pilih" ? "Pilih " + String(f.label).toLowerCase() + " dulu." : f.label + " wajib diisi.");
  const huruf = f.hurufSaja ? v.replace(/[^A-Za-z]/g, "").length : v.length;
  if (f.min && huruf < f.min) return f.label + " minimal " + f.min + " huruf.";
  if (f.jenis === "tanggal" && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return f.label + " belum berisi tanggal yang lengkap.";
  return "";
}
function rjdMlKirim_() {
  const el = document.getElementById("rjd-ml"), st = RJD_ML; if (!el || !el.open || !st || st.sibuk) return;
  const nilai = rjdMlNilai_(), tombol = el.querySelector('.rjd-ml-aksi [type="submit"]');
  let sebab = "";
  (st.o.isian || []).some(function (f) { sebab = rjdMlSebab_(f, nilai[f.nama]); if (sebab) { const x = document.getElementById(rjdMlIdIsian_(f)); if (x) x.focus(); } return !!sebab; });
  if (!sebab && st.o.periksa) sebab = st.o.periksa(nilai) || "";
  if (sebab) { rjdMlPesan_(sebab, true); return; }
  const label = tombol.textContent;
  st.sibuk = true; tombol.disabled = true; tombol.textContent = "Menyimpan..."; rjdMlPesan_("");
  const selesai = function (h) {
    st.sibuk = false;
    const gagal = h === true ? "" : (typeof h === "string" && h ? h : "Belum tersimpan. Coba lagi.");
    if (RJD_ML !== st || !el.open) { if (gagal && st.o.diLuar) st.o.diLuar(gagal); return; }   // kartu sudah ditutup atau diganti
    if (h === true) { el.close(); return; }
    tombol.disabled = false; tombol.textContent = label;
    rjdMlPesan_(gagal, true);
  };
  Promise.resolve().then(function () { return st.o.kirim(nilai); }).then(selesai, function (e) { selesai(String((e && e.message) || e || "")); });
}
function rjdMlTutup_() { const el = document.getElementById("rjd-ml"); if (el && el.open) el.close(); }
