/* simpro-cutting.js -- halaman /p/cutting.html: FORM CUTTING PER ROLL (langkah 2, 1 Nov 2026; butuh gs >= @428)
 *
 * Satu kiriman = satu marker x lapis dari SATU roll (atau dari kumpulan sisa = End cut). Server (cutting-roll.js,
 * simpanCuttingRoll) menulis gelaran + roll baru + sisa saat roll selesai + penghubung dalam satu lock; halaman ini
 * mengumpulkan isian dan menampilkan neraca per roll (getLaporanCuttingRoll): kirim, aktual, sisa, selisih.
 * Keputusan Femri 1 Nov 2026: input YARD, nomor roll wajib untuk roll baru, roll yang dipakai dua marker = dua baris
 * dengan nomor roll sama (sisa hanya di yang terakhir), End cut dari kumpulan sisa per kain/warna.
 * v395 (permintaan Femri sesudah mencoba MANSL 288): form satu-entri DIGANTI tabel isian banyak baris + tempel dari
 * Excel, satu tombol Simpan semua -- baris dikirim berurutan ke rute yang SAMA (lihat kepala bagian tabel isian).
 * v397 (permintaan Femri): SISA diketik dalam METER (hasil meteran di lantai) dan dikirim apa adanya ber-satuanSisa "m" --
 * server menyimpannya di kolom Satuan Sisa (v204), bukan angka yard hasil konversi layar. Panjang roll tetap yard (label).
 * Semua perbandingan antar-satuan di layar memakai CR_YD; neraca tetap yard, dengan angka ukur asli "(12,5 m)" di sel sisa.
 * v400 (permintaan Femri, bentuk lembar tim "HASIL CUTTING (PER-SIZE)"): neraca memecah hasil tiap roll PER SIZE -- kolom
 * size yang ada hasilnya di kelompok itu + Total, menggantikan kolom Pcs -- dan mendapat baris Total (jumlah kolom).
 * Data per size sudah dikirim server sejak @428 (perSize per roll / End cut / ringkasan); tidak butuh gs baru.
 * v401 (permintaan Femri: satu tempelan memuat beberapa hari kerja): TANGGAL PER BARIS -- kosong = ikut baris di atasnya, tempel
 * mengenali kolom DATE/TANGGAL (lihat crTanggal_ di kepala bagian tabel isian). Server tidak berubah: tiap baris kiriman sendiri.
 * v402 (permintaan Femri): PO dipilih dengan MENGETIK (pola cari PO halaman Produksi) -- lihat kepala bagian kotak PO.
 * v403 (keputusan Femri, butuh gs >= @432): SESI SIMPRO -- login Google sekali, lalu HP ini tetap masuk 30 hari sejak terakhir
 * dipakai; tidak ada lagi "Sesi login berakhir" tiap jam.
 * v404 (perluasan ke semua halaman staf, butuh gs >= @434): mekanisme sesinya PINDAH ke simpro-global.js (kepala berkas, "SESI
 * SIMPRO PERANGKAT") -- halaman ini kembali ke alur login standar; lihat nisan di bagian sesi.
 *
 * KERANGKA HALAMAN DISUSUN BERKAS INI, BUKAN TEMPLATE. Template Blogger v340 tidak punya cabang untuk /p/cutting.html,
 * jadi body-nya kosong; menambah cabang = tempel template (langkah manual). Header, menu, hero, kotak login dan wadah
 * isi dibuat crPasangKerangka_ dengan kelas yang SAMA dengan halaman lain (simpro-global.css), dan pustaka login
 * Google dimuat dari sini. Akibat yang diterima: kalau VERSI.json gagal dibaca, loader jatuh ke HALAMAN_CADANGAN yang
 * belum mengenal rute ini dan halamannya kosong (halaman lain tetap hidup). Menambahkannya ke cadangan menyentuh
 * simpro-loader.js = tempel template -- ditunda sampai ada alasan lain untuk menempel.
 *
 * v445 (SPEC-CUTTING-KG F3, butuh gs >= @478): KAIN TIMBANGAN (kg) -- kain kaos/rajut dikirim klien per kg. Satuan kelompok kain . warna
 * dipilih sekali (Yard / Kg) selama kelompok belum punya roll, lalu terkunci. Kelompok kg: kartu UJI GRAMASI per lot di atas tabel
 * (wajib sebelum roll kg pertama; Koreksi = uji pengganti, + Lot baru, Batalkan hanya kalau tidak dipakai roll), tabel memakai Berat (kg)
 * & Sisa (kg) ditimbang, kolom Lot muncul kalau ada > 1 lot (kosong, wajib dipilih), hasil per baris dalam kg (+ meter), neraca kg dari
 * server (crKelompokKg_), koreksi berat/sisa/lot, ukur sisa akhir semua ditimbang, tempel Excel mengenali BERAT / LOT. Kelompok yard tidak berubah.
 *
 * v472 (permintaan Femri 3 Des 2026): ROLL UTUH -- kartu di antara tabel isian dan neraca untuk mendaftarkan roll yang belum pernah
 * digelar (rute produksi simpanRollKain, yds; lihat kepala bagian roll utuh), dan tombol CETAK LAPORAN CUTTING di judul neraca (tab
 * baru, dokumen yang sama dengan tombol di Produksi > Rekap Kain). Tanpa rilis gs.
 *
 * v474 (opsi A Femri 3 Des 2026): tombol BUAT / UBAH MARKER membuka Produksi di tab baru, langsung di tab Marker untuk PO yang sama;
 * kembali ke tab ini = daftar marker dimuat ulang tanpa membuang isian (lihat kepala bagian marker dari Produksi). Tanpa rilis gs.
 *
 * Kunci kiriman (idPermintaan) TERIKAT ISIAN (rjdKunciIsian_, pola P18-A): jawaban yang hilang di jalan -> simpan
 * ulang isian yang sama -> server menjawab dengan catatan yang sudah ada atau MELANJUTKAN langkah yang belum, tidak
 * menggandakan. Kunci dilepas saat server menjawab (berhasil atau menolak), dipertahankan saat jawaban tidak sampai.
 */
const CR_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const CR_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";
const CR_YD = 0.9144;
const CR_KUNCI = "cutting-roll";
let CR_ID_TOKEN = null;
const CR = { daftarPO: [], po: "", konteks: null, lap: null, kw: "", urut: 0, menyimpan: false, pesan: null, baris: [], uid: 0, tempel: null, satuanPilih: {}, ujiForm: null,
  markerTunggu: "", markerMemuat: "", markerPesan: "" };
const CR_BERAT_AWAS_KG = 40, CR_BERAT_MAKS_KG = 100;   // sama dengan BATAS_BERAT_ROLL_KG server; > 40 kg biasanya plastik/kertas ikut tertimbang

// ---------- util ----------
function crEsc_(s) { return typeof rjdEscapeHtml_ === "function" ? rjdEscapeHtml_(s) : String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function crNorm_(s) { return String(s === null || s === undefined ? "" : s).trim().toLowerCase().replace(/\s+/g, " "); }
function crKunciKw_(kain, warna) { return crNorm_(String(kain || "").trim() || "(tanpa kain)") + "||" + crNorm_(warna); }
function crAngka_(v) { const n = Number(v); return isNaN(n) ? "-" : n.toLocaleString("id-ID", { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
/** "12,5" / "12.5" -> 12.5; kosong -> NaN. Satu tanda desimal saja; ribuan tidak diketik untuk yard. */
function crParse_(s) {
  const t = String(s === null || s === undefined ? "" : s).trim().replace(/\s+/g, "");
  if (!t) return NaN;
  if ((t.match(/[.,]/g) || []).length > 1) return NaN;
  return Number(t.replace(",", "."));
}
function crEl_(id) { return document.getElementById(id); }
function crHariIni_() { const d = new Date(); const p = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); }

// ---------- rupa baru (16 Des 2026) ----------
/** Rupa baru "satu kartu per roll" (simpro-cutting-kartu.js) aktif? Tanpa berkas itu, atau kalau orangnya memilih "tampilan lama (tabel)", semua di
 *  berkas ini berjalan seperti semula. Yang diganti HANYA gambarnya: hitungan, pemeriksaan, pengiriman, dan draf tetap di berkas ini. */
function crRupaBaru_() { return typeof cuAktif_ === "function" && cuAktif_(); }

// ---------- kerangka ----------
function crPasangKerangka_() {
  if (crEl_("cr-wrap")) return;
  // v405: isi & urutan = menu template halaman lain (+ Cutting per roll di bawah Produksi, seperti yang disisipkan simpro-global.js
  // di sana); tautan yang tidak berhak disembunyikan penyaring peran global (rjdPasangMenuPeran_, dipanggil satpam).
  const menu = [["/", "Beranda"], null, ["https://www.rjdapparel.id/", "Profil"], ["/p/dashboard.html", "Dashboard"], ["/p/order-list.html", "Orderan"],
    ["/p/produksi.html", "Produksi"], ["/p/cutting.html", "Cutting per roll", true], ["/p/jadwal.html", "Jadwal Produksi"], ["/p/pengiriman.html", "Pengiriman"],
    ["/p/invoice.html", "Invoice"], ["/p/kas.html", "Buku Kas"], null, ["/p/laporan-omset.html", "Laporan SPT"], ["/p/sop.html", "SOP Produksi"],
    ["/p/upah.html", "Upah Borongan"], ["/p/kalkulator-harga.html", "Kalkulator Harga"], null, ["/p/order.html", "Form Order"], ["/p/tracking.html", "Portal Klien"]];
  const div = document.createElement("div");
  div.innerHTML =
    '<div class="bg-canvas"><div class="bg-gradient"></div><div class="float-shape s1"></div><div class="float-shape s2"></div></div>' +
    '<div class="db-header"><a class="logo" href="/"><span class="navy">RJD</span><span class="terra">APPAREL</span><span class="dot"></span><span class="rjd-nama-sistem">SIMPRO</span></a>' +
    '<div class="db-nav-actions"><button class="db-nav-cta hidden" id="cr-nav-logout" type="button">Keluar</button>' +
    '<details class="rjd-menu"><summary aria-label="Menu halaman" class="db-nav-icon-btn rjd-menu-btn" title="Menu halaman">' +
    '<svg fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M3 12h18"/><path d="M3 18h18"/></svg></summary>' +
    '<div class="rjd-menu-panel">' + menu.map(function (m) { return m ? '<a href="' + m[0] + '"' + (m[2] ? ' class="rjd-active"' : "") + '>' + m[1] + '</a>' : '<hr class="rjd-menu-divider"/>'; }).join("") +
    '<hr class="rjd-menu-divider"/><button class="rjd-menu-logout" id="cr-menu-logout" type="button">Keluar</button></div></details></div></div>' +
    '<header class="hero cr-hero"><div class="cr-hero-isi"><div class="eyebrow">Produksi</div><h1>Cutting <em>per roll</em>.</h1>' +
    '<p class="lead">Catat tiap gelaran dari roll yang dipakai. Sisa dicatat saat roll habis; selisih per roll terhitung sendiri.</p></div></header>' +
    '<div class="cr-wrap" id="cr-wrap">' +
    '<div class="cr-kotak-login hidden" id="cr-login-box"><h2>Masuk dulu</h2><p>Halaman ini untuk staf produksi RJD Apparel. Cukup sekali: perangkat ini tetap masuk selama dipakai ' +
    '(berakhir kalau 30 hari tidak dipakai -- 12 jam untuk akun yang membuka keuangan -- atau dicabut admin).</p><p class="cr-galat hidden" id="cr-login-pesan"></p><div id="cr-google-btn"></div></div>' +
    '<div class="hidden" id="cr-loading"><p class="cr-info">Memuat...</p></div>' +
    '<div class="hidden" id="cr-isi">' +
    '<div class="cr-kartu cr-pilih"><div class="cr-f cr-f-po"><label for="cr-po">Purchase Order</label><div class="cr-po-kotak">' +
    '<input id="cr-po" type="search" autocomplete="off" spellcheck="false" placeholder="Memuat daftar PO..." disabled role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="cr-po-daftar"/>' +
    '<div class="cr-po-daftar hidden" id="cr-po-daftar" role="listbox"></div></div></div>' +
    '<label class="cr-f cr-f-kw">Kain &#183; warna<select id="cr-kw" disabled><option value="">Pilih PO dulu</option></select></label></div>' +
    '<div class="cr-pesan hidden" id="cr-pesan-muat"></div>' +
    '<div id="cr-form"></div><div id="cr-utuh"></div><div id="cr-laporan"></div></div></div>';
  const frag = document.createDocumentFragment();
  while (div.firstChild) frag.appendChild(div.firstChild);
  document.body.insertBefore(frag, document.body.firstChild);
  crEl_("cr-nav-logout").addEventListener("click", crLogout);
  crEl_("cr-menu-logout").addEventListener("click", crLogout);
  crPoPasang_();
  crEl_("cr-kw").addEventListener("change", function () { if (crSibuk_() || !crPindahAman_()) { this.value = CR.kw; return; } CR.kw = this.value; CR.baris = []; CR.pesan = null; CR.ujiForm = null; CR.utuh = null; CR.drafLain = false; crKepalaLepas_(); crRenderForm_(); crRenderLaporan_(); crMasuk_(["cr-form", "cr-utuh", "cr-laporan"]); });
  // v474: tombol marker (tab baru) + muat ulang marker saat tab ini aktif lagi. auxclick = klik tengah, contextmenu = klik kanan /
  // tekan lama di HP ("Buka di tab baru") -- ketiganya membuka Produksi tanpa event click.
  crEl_("cr-form").addEventListener("click", crMarkerKlik_);
  crEl_("cr-form").addEventListener("auxclick", crMarkerKlik_);
  crEl_("cr-form").addEventListener("contextmenu", crMarkerKlik_);
  document.addEventListener("visibilitychange", crMarkerSaatKembali_);
  window.addEventListener("focus", crMarkerSaatKembali_);
  window.addEventListener("storage", crDrafDariTabLain_);   // Des 2026: draf yang sama dibuka di dua tab
  if (typeof cuPasang_ === "function") cuPasang_();   // 16 Des 2026: juga saat tampilan lama dipilih (bilah "Pakai tampilan baru")
}
// Isian tabel milik SATU PO + kain . warna: berganti = tabelnya dibuang, jadi ditanya dulu kalau ada yang belum disimpan.
function crBuangIsian_() { return !crAdaIsian_() || window.confirm("Isian tabel yang BELUM disimpan akan dibuang. Lanjut?"); }

/* ---------- kotak PO yang bisa DIKETIK (v402, permintaan Femri: daftar PO panjang) ----------
 * Pola halaman Produksi (spCariPO): ketik -> daftar PO yang cocok -> pilih. Bedanya: kotak yang diklik tanpa ketikan langsung
 * menampilkan SEMUA PO aktif (pengganti daftar <select> lama), ketikan dipecah per kata dan SEMUA kata harus ada (urutan bebas:
 * "guru nooha"), dan bisa dipilih dengan panah + Enter. PO Selesai / Dibatalkan tetap tidak ditawarkan (sama dengan v394).
 * Isi kotak sesudah memilih = nomor PO; ketikan yang tidak dipilih dikembalikan ke PO terpilih saat kotak ditinggalkan.
 * Nomor PO yang diketik UTUH lalu Enter / ditinggalkan juga memilihnya (event change). */
function crPoSaring_(q) {
  const kata = crNorm_(q).split(" ").filter(function (x) { return x; });
  return (CR.daftarPO || []).filter(function (p) {
    const teks = crNorm_([p.idPurchaseOrder, p.noSO, p.namaKlien, (p.artikel || []).join(" ")].join(" "));
    return kata.every(function (k) { return teks.indexOf(k) !== -1; });
  });
}
function crPoBuka_(q) {
  const dd = crEl_("cr-po-daftar"), inp = crEl_("cr-po"); if (!dd || !inp) return;
  CR.poHasil = crPoSaring_(q).slice(0, 50); CR.poSorot = CR.poHasil.length ? 0 : -1;
  dd.innerHTML = CR.poHasil.length ? CR.poHasil.map(function (p, i) {
    const sub = [p.namaKlien, (p.artikel || []).join(", ")].filter(function (x) { return x; }).join(" · ");
    return '<div class="cr-po-opsi' + (i === CR.poSorot ? " aktif" : "") + '" role="option" data-id="' + crEsc_(p.idPurchaseOrder) + '"><b>' + crEsc_(p.idPurchaseOrder) + '</b>' +
      (sub ? '<span class="cr-po-sub">' + crEsc_(sub) + '</span>' : "") + '</div>';
  }).join("") : '<div class="cr-po-kosong">Tidak ada PO aktif yang cocok. PO Selesai / Dibatalkan tidak ditampilkan.</div>';
  dd.classList.remove("hidden"); inp.setAttribute("aria-expanded", "true");
}
function crPoTutup_() {
  const dd = crEl_("cr-po-daftar"), inp = crEl_("cr-po");
  if (dd) dd.classList.add("hidden"); if (inp) inp.setAttribute("aria-expanded", "false");
}
function crPoSorot_(n) {
  const dd = crEl_("cr-po-daftar"); if (!dd || !CR.poHasil || !CR.poHasil.length) return;
  CR.poSorot = (n + CR.poHasil.length) % CR.poHasil.length;
  Array.prototype.forEach.call(dd.querySelectorAll(".cr-po-opsi"), function (el, i) { el.classList.toggle("aktif", i === CR.poSorot); if (i === CR.poSorot && el.scrollIntoView) el.scrollIntoView({ block: "nearest" }); });
}
function crPoPilih_(id) {
  const inp = crEl_("cr-po"); crPoTutup_();
  if (!id || id === CR.po) { if (inp) inp.value = CR.po; return; }
  if (crSibuk_() || !crPindahAman_()) { if (inp) inp.value = CR.po; return; }
  if (inp) inp.value = id;
  CR.baris = []; crPilihPO_(id);
}
function crPoPasang_() {
  const inp = crEl_("cr-po"), dd = crEl_("cr-po-daftar");
  inp.addEventListener("focus", function () { if (inp.disabled) return; inp.select(); crPoBuka_(""); });
  inp.addEventListener("input", function () { crPoBuka_(inp.value); });
  inp.addEventListener("keydown", function (ev) {
    const buka = !dd.classList.contains("hidden");
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); if (!buka) crPoBuka_(inp.value); else crPoSorot_(CR.poSorot + (ev.key === "ArrowDown" ? 1 : -1)); }
    else if (ev.key === "Enter" && buka) { ev.preventDefault(); const p = (CR.poHasil || [])[CR.poSorot]; if (p) crPoPilih_(p.idPurchaseOrder); }
    else if (ev.key === "Escape") { ev.preventDefault(); crPoTutup_(); inp.value = CR.po; }   // bawaan type=search: Escape MENGOSONGKAN kotak
  });
  // Sesudah memilih, kotak masih terfokus -- klik berikutnya tidak memicu focus, jadi daftar dibuka dari sini.
  inp.addEventListener("click", function () { if (!inp.disabled && dd.classList.contains("hidden")) { inp.select(); crPoBuka_(""); } });
  // mousedown, bukan click: click datang SESUDAH blur, saat daftarnya sudah ditutup.
  dd.addEventListener("mousedown", function (ev) {
    const o = ev.target.closest ? ev.target.closest(".cr-po-opsi") : null; if (!o) return;
    ev.preventDefault(); crPoPilih_(o.getAttribute("data-id"));
  });
  inp.addEventListener("change", function () {
    const t = crNorm_(inp.value), p = (CR.daftarPO || []).filter(function (x) { return crNorm_(x.idPurchaseOrder) === t; })[0];
    if (p) crPoPilih_(p.idPurchaseOrder);
  });
  inp.addEventListener("blur", function () { setTimeout(function () { if (document.activeElement === inp) return; crPoTutup_(); inp.value = CR.po; }, 150); });
}
function crShow(id) {
  ["cr-login-box", "cr-loading", "cr-isi"].forEach(function (x) { const el = crEl_(x); if (el) el.classList.add("hidden"); });
  const t = crEl_(id); if (t) t.classList.remove("hidden");
}

// ---------- sesi (pola kas/jadwal/upah) ----------
function crBacaSesi_() {
  try { const raw = localStorage.getItem("db_session"); if (!raw) return null; const d = JSON.parse(raw); if (!d.exp || d.exp * 1000 <= Date.now()) return null; return d.token; } catch (e) { return null; }
}
function crSimpanSesi_(token) {
  try { const p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); localStorage.setItem("db_session", JSON.stringify({ token: token, exp: p.exp })); } catch (e) { /* private mode */ }
}
/* NISAN v404: sesi SIMPRO v403 milik halaman ini (CR_KUNCI_SESI "cr_sesi_simpro", crTukarSesi_, crSesiHabis_, pemeriksaan
 * getPeranSaya sebelum satpam) DIPINDAH ke simpro-global.js supaya berlaku di semua halaman staf tanpa menyalin kode ke tiap
 * halaman: global menaruh sesi perangkat ke db_session SEBELUM skrip ini berjalan (crBacaSesi_ membacanya seperti login
 * Google), menukar login Google baru pada panggilan API pertama, dan menangani sesiHabis dengan lapisan "Sesi perangkat
 * berakhir" (z-index di atas layar satpam -- jadi pemeriksaan-dulu v403 tidak dibutuhkan lagi). Sesi lama di
 * "cr_sesi_simpro" dipindah global ke kelas lantai sekali jalan. Keluar = removeItem("db_session"), yang disadap global
 * untuk mencabut sesi perangkat di server. */
/** Kotak login (+ pesan sebabnya kalau ada); tombol Google dipasang, pustakanya dimuat sekali. */
function crTampilLogin_(pesan) {
  crShow("cr-login-box");
  const p = crEl_("cr-login-pesan"); if (p) { p.textContent = pesan || ""; p.classList.toggle("hidden", !pesan); }
  const b = crEl_("cr-nav-logout"); if (b) b.classList.add("hidden");
  if (crPasangTombolGoogle_() || document.getElementById("cr-gsi")) return;
  const s = document.createElement("script");
  s.id = "cr-gsi"; s.src = "https://accounts.google.com/gsi/client"; s.async = true;
  s.onload = function () { if (!CR_ID_TOKEN) crPasangTombolGoogle_(); };
  document.head.appendChild(s);
}
function crHandleGoogleLogin(response) { CR_ID_TOKEN = response.credential; crSimpanSesi_(response.credential); crMulai(); }
function crLogout() {
  CR_ID_TOKEN = null; try { localStorage.removeItem("db_session"); } catch (e) { /* private mode */ }
  if (typeof google !== "undefined" && google.accounts) google.accounts.id.disableAutoSelect();
  crTampilLogin_("");
}
function crPasangTombolGoogle_() {
  if (typeof google === "undefined" || !google.accounts) return false;
  google.accounts.id.initialize({ client_id: CR_OAUTH_CLIENT_ID, callback: crHandleGoogleLogin });
  const t = crEl_("cr-google-btn"); if (t && !t.childNodes.length) google.accounts.id.renderButton(t, { theme: "outline", size: "large", width: 260 });
  return true;
}
function crMulai() {
  if (typeof rjdJagaHalaman === "function") rjdJagaHalaman(CR_ID_TOKEN, CR_API_URL, crMulaiIsi_); else crMulaiIsi_();
}
/* v495 -- ANIMASI MASUK isi halaman (rjdMasuk_): kartu Pilih PO saat halaman dibuka; form + roll utuh + neraca saat PO DIBUKA dan saat
 * kain . warna DIGANTI. TIDAK saat muat ulang sesudah Simpan / koreksi (crMuatPO_(false)) dan tidak saat mengetik (crRenderForm_).
 * Blok = anak langsung ketiga wadah (tidak berkelas bersama). Baris neraca tetap animasi CSS v487 (.cr-grup .cr-tabel tbody tr). */
function crMasuk_(wadah) {
  if (typeof rjdMasuk_ !== "function") return;
  if (crRupaBaru_()) wadah = ["cu-app"];
  const blok = [];
  wadah.forEach(function (w) {
    const el = typeof w === "string" ? crEl_(w) : w; if (!el) return;
    if (typeof w !== "string") { blok.push(el); return; }
    Array.prototype.forEach.call(el.children, function (c) { if (!c.classList.contains("hidden") && c.getClientRects().length) blok.push(c); });
  });
  if (blok.length) rjdMasuk_(blok, { akar: "blok" });
}
function crMulaiIsi_() {
  const b = crEl_("cr-nav-logout"); if (b) b.classList.remove("hidden");
  crShow("cr-isi"); crMasuk_([document.querySelector("#cr-isi > .cr-pilih")]); crMuatDaftarPO_();
}

// ---------- API ----------
/** Galat jaringan DIBEDAKAN dari galat render/server: hanya yang pertama yang boleh mempertahankan kunci kiriman. */
function crKirim_(action, muatan) {
  return fetch(CR_API_URL, { method: "POST", body: JSON.stringify(Object.assign({ idToken: CR_ID_TOKEN, action: action }, muatan || {})) })
    .then(function (r) { return r.text(); }, function () { const g = new Error("Jawaban server tidak sampai -- sambungan terputus di tengah jalan."); g.jaringan = true; throw g; })
    .then(function (teks) {
      let d; try { d = JSON.parse(teks); } catch (e) { throw new Error("Jawaban server tidak terbaca: " + String(teks).replace(/<[^>]*>/g, " ").trim().slice(0, 80)); }
      if (!d || !d.success) {
        const g = new Error((d && d.error) || "Permintaan ditolak server."); g.server = true;
        if (d && d.sesiHabis) g.sesiHabis = true;   // lapisan "Sesi perangkat berakhir" dipasang penjaga fetch global
        throw g;
      }
      return d;
    });
}
function crPesanMuat_(teks) {
  if (crRupaBaru_()) cuMuat_(teks);   // kotak lama tetap diisi: crMuatUlangMarker_ membandingkan isinya
  const el = crEl_("cr-pesan-muat"); if (!el) return;
  if (!teks) { el.classList.add("hidden"); el.textContent = ""; return; }
  el.classList.remove("hidden"); el.className = "cr-pesan cr-pesan-galat"; el.textContent = teks;
}

// ---------- daftar PO ----------
function crMuatDaftarPO_() {
  const inp = crEl_("cr-po");
  crKirim_("getDaftarPO").then(function (d) {
    CR.daftarPO = (d.daftar || []).filter(function (p) { return !/batal|cancel|selesai/i.test(String(p.status || "")); });
    let simpan = ""; try { simpan = localStorage.getItem("cr_po") || ""; } catch (e) { /* private mode */ }
    // Tautan ber-?po= didahulukan dari PO yang terakhir dibuka di perangkat ini. PO tautan yang TIDAK ada di daftar aktif tidak
    // boleh diam-diam diganti PO terakhir: orang datang untuk PO itu, dan layar yang membuka PO lain terbaca seperti PO yang diminta.
    const poTaut = crPoDariTautan_();
    let pesanTaut = "";
    if (poTaut) {
      if (CR.daftarPO.some(function (p) { return p.idPurchaseOrder === poTaut; })) simpan = poTaut;
      else { simpan = ""; pesanTaut = "PO " + poTaut + " dari tautan tidak ada di daftar PO aktif (Selesai / Dibatalkan tidak ditampilkan). Pilih PO di kotak di atas."; }
    }
    inp.disabled = false; inp.placeholder = "Ketik nomor PO, klien, atau artikel";
    if (crRupaBaru_()) cuDaftar_();
    crPesanMuat_(pesanTaut);
    if (simpan && CR.daftarPO.some(function (p) { return p.idPurchaseOrder === simpan; })) { inp.value = simpan; crPilihPO_(simpan); }
  }).catch(function (e) {
    inp.placeholder = "Daftar PO gagal dimuat";
    crPesanMuat_("Daftar PO gagal dimuat: " + e.message + " Muat ulang halaman untuk mencoba lagi.");
  });
}

function crPilihPO_(po) {
  CR.po = po || ""; CR.konteks = null; CR.lap = null; CR.kw = ""; CR.pesan = null; CR.baris = []; CR.drafKepala = null; CR.kepalaDraf = false; CR.drafLain = false; CR.ukurSisa = null; CR.ujiForm = null; CR.satuanPilih = {}; CR.utuh = null;
  // v474: CR.markerTunggu SENGAJA tidak dikosongkan -- ia menyebut PO-nya sendiri, jadi PO lain tidak terpengaruh; kembali ke PO
  // yang tombolnya pernah dipakai = tab Produksi untuk PO itu mungkin masih terbuka, dan markernya tetap dimuat ulang saat kembali.
  try { if (CR.po) localStorage.setItem("cr_po", CR.po); } catch (e) { /* private mode */ }
  const kw = crEl_("cr-kw");
  kw.disabled = true; kw.innerHTML = '<option value="">' + (CR.po ? "Memuat..." : "Pilih PO dulu") + '</option>';
  crEl_("cr-form").innerHTML = ""; crEl_("cr-laporan").innerHTML = ""; if (crEl_("cr-utuh")) crEl_("cr-utuh").innerHTML = "";
  if (crRupaBaru_()) cuPo_();
  if (!CR.po) return;
  crMuatPO_(true);
}
/** Marker + laporan per roll, paralel. Jawaban untuk PO yang sudah ditinggalkan dibuang (urut). */
function crMuatPO_(pertama) {
  const urut = ++CR.urut, po = CR.po;
  if (!pertama) crEl_("cr-laporan").insertAdjacentHTML("afterbegin", '<p class="cr-info" id="cr-segarkan">Memperbarui neraca...</p>');
  else crEl_("cr-laporan").innerHTML = '<p class="cr-info">Memuat marker &amp; roll...</p>';
  return Promise.all([crKirim_("getMarkerPO", { idPurchaseOrder: po }), crKirim_("getLaporanCuttingRoll", { idPurchaseOrder: po })])
    .then(function (h) {
      if (urut !== CR.urut || po !== CR.po) return;
      CR.konteks = h[0]; CR.lap = h[1];
      crPesanMuat_("");
      crRenderPilihKw_(); crRenderForm_(); crRenderLaporan_();
      if (pertama) crMasuk_(["cr-form", "cr-utuh", "cr-laporan"]);   // v495
    })
    .catch(function (e) {
      if (urut !== CR.urut || po !== CR.po) return;
      const s = crEl_("cr-segarkan"); if (s) s.remove();
      if (pertama) crEl_("cr-laporan").innerHTML = "";
      crPesanMuat_("Data PO " + po + " gagal dimuat: " + e.message + (e.jaringan ? " Pilih PO-nya lagi untuk mencoba." : ""));
    });
}

/** Pilihan kain x warna: dari rencana PO (jenis kain & warna per item) DITAMBAH kelompok yang sudah punya roll/gelaran. */
function crRenderPilihKw_() {
  const kw = crEl_("cr-kw"), daftar = [], ada = {};
  const tambah = function (kain, warna, asal) { const k = crKunciKw_(kain, warna); if (ada[k]) return; ada[k] = true; daftar.push({ k: k, kain: kain, warna: warna, asal: asal }); };
  ((CR.konteks && CR.konteks.daftarItem) || []).forEach(function (it) {
    const kain = (it.jenisKain && it.jenisKain.length) ? it.jenisKain : (CR.konteks.jenisKain || []);
    const warna = (it.warna && it.warna.length) ? it.warna : (CR.konteks.warna || []);
    kain.forEach(function (k) { warna.forEach(function (w) { tambah(k, w, "rencana"); }); });
  });
  ((CR.lap && CR.lap.kain) || []).forEach(function (g) { tambah(g.jenisKain, g.warna, "tercatat"); });
  if (!daftar.length) { kw.innerHTML = '<option value="">PO ini belum punya rencana kain/warna</option>'; kw.disabled = true; return; }
  const lama = CR.kw;
  kw.innerHTML = '<option value="">-- pilih kain &#183; warna --</option>' + daftar.map(function (x) {
    return '<option value="' + crEsc_(x.k) + '">' + crEsc_(x.kain + " · " + x.warna + crDrafLabel_(x.k)) + '</option>';
  }).join("");
  kw.disabled = false;
  CR.kwDaftar = daftar;
  if (lama && ada[lama]) kw.value = lama; else if (daftar.length === 1) { kw.value = daftar[0].k; CR.kw = daftar[0].k; } else CR.kw = "";
  if (!CR.kw && typeof cuWarna_ === "function") { const w = cuWarna_(); if (ada[w]) { kw.value = w; CR.kw = w; } }   // rupa baru: warna yang terakhir dibuka untuk PO ini
}
/** Neraca memakai KODE marker (yang dikenal operator, mis. "MK-01"), bukan ID (MRK261101-034); ID jadi cadangan kalau
 *  marker itu tidak ada lagi di daftar PO (dibatalkan/digantikan sesudah digelar). */
function crNamaMarker_(id) {
  const m = ((CR.konteks && CR.konteks.marker) || []).filter(function (x) { return x.idMarker === id; })[0];
  return (m && String(m.kodeMarker || "").trim()) || id || "-";
}
/* ---------- Pembeda kode marker kembar (Des 2026, keputusan Femri: opsi 1) ----------
 * Kode marker TIDAK unik per PO: server (markerKembar_) hanya menahan kiriman yang sama persis dalam 300 detik, dan nomor urut form
 * marker dihitung per ITEM & kain -- item kedua di PO yang sama juga lahir "Rasio 1". Terukur 10 Des 2026 (lihatDesimalMencurigakan):
 * 8 kelompok kode aktif kembar per PO. Daftar marker halaman ini LINTAS item (satu roll kain . warna boleh dipotong untuk item mana
 * pun), jadi dua "Rasio 1" berdampingan dan dulu dibedakan hanya oleh panjangnya; salah pilih = potongan tercatat di item yang salah.
 * Aturannya: kode yang muncul LEBIH DARI SEKALI di daftar yang sedang ditampilkan diberi pembeda -- artikel / style / komponen yang
 * memang BERBEDA di antara kembarannya; kembaran yang ketiganya sama (dua marker sekode dalam satu item, mis. LQ 4.0) dibedakan ID
 * markernya. Kode yang tidak kembar tampil PERSIS seperti dulu. Yang SENGAJA tidak ikut: crCocokRasio_ (tempel dari Excel) -- ia
 * sudah mengosongkan marker kalau cocoknya lebih dari satu, dan kosong terlihat. */
const CR_MARKER_BEDA = ["artikel", "style", "komponen"];
/** Marker aktif yang bisa tampil sedaftar dengan m (kain sama, atau salah satunya tanpa kain) -- untuk neraca, yang tidak memegang daftar. */
function crMarkerSedaftar_(m) {
  const kain = crNorm_(m.jenisKain);
  const d = ((CR.konteks && CR.konteks.marker) || []).filter(function (x) {
    const st = crNorm_(x.status);
    if (st === "batal" || st === "digantikan" || !(x.pcsPerLapis > 0)) return false;
    return !kain || !x.jenisKain || crNorm_(x.jenisKain) === kain;
  });
  return d.indexOf(m) === -1 ? d.concat([m]) : d;
}
/** Pembeda m di antara marker SEKODE di daftar; "" kalau kodenya tidak kembar di daftar itu. */
function crMarkerBeda_(m, daftar) {
  const k = crNorm_(m && m.kodeMarker); if (!k) return "";
  const sama = (daftar || crMarkerSedaftar_(m)).filter(function (x) { return crNorm_(x.kodeMarker) === k; });
  if (sama.length < 2) return "";
  const kunci = function (x) { return CR_MARKER_BEDA.map(function (f) { return crNorm_(x[f]); }).join("||"); };
  const bagian = CR_MARKER_BEDA.filter(function (f) { return sama.some(function (x) { return crNorm_(x[f]) !== crNorm_(sama[0][f]); }); })
    .map(function (f) { return String(m[f] || "").trim(); }).filter(Boolean);
  if (!bagian.length || sama.filter(function (x) { return kunci(x) === kunci(m); }).length > 1) bagian.push(String(m.idMarker || ""));
  return bagian.join(" / ");
}
function crMarkerNama_(m, daftar) { const b = crMarkerBeda_(m, daftar); return String(m.kodeMarker || m.idMarker || "") + (b ? " (" + b + ")" : ""); }
function crPakaiBeda_(id) {
  const m = ((CR.konteks && CR.konteks.marker) || []).filter(function (x) { return x.idMarker === id; })[0];
  return m ? crMarkerBeda_(m) : "";
}
/** "kode x lapis" satu kesatuan: spasi TAK-PUTUS (chr 160) supaya lapisnya tidak jatuh ke baris sendiri di HP. */
const CR_NBSP = String.fromCharCode(160);
function crTeksPakai_(x) { const b = crPakaiBeda_(x.idMarker); return crEsc_(crNamaMarker_(x.idMarker) + (b ? " (" + b + ")" : "")) + CR_NBSP + "×" + CR_NBSP + crEsc_(x.lapis); }
/**
 * 5 Nov 2026 (permintaan Femri): baris neraca untuk roll / End cut dengan BEBERAPA pemakaian -- satu <tr> per pemakaian.
 * `kepala` = sel yang digabung (rowspan: Roll & Panjang/Berat), hanya di baris pertama. `ekor` (Sisa + Selisih) dan `status` hanya di
 * baris TERAKHIR; baris lain sel kosong. Pemakaian penutup roll (rollSelesai) SELALU terakhir, urutan lain dipertahankan.
 * Baris yang bukan terakhir bergaris putus-putus supaya satu roll tetap terbaca satu kelompok.
 * 5 Des 2026: tiap baris membawa Tanggal SENDIRI (kolom pertama, sebelum sel yang digabung -- grid tabel menaruhnya di kolom 0 walau
 * Roll & Panjang ber-rowspan) dan pensil koreksi SENDIRI (kolom terakhir).
 */
function crPakaiBaris_(pakai, kepala, ekor, status, sel, selSz, kelas, fAkt) {
  fAkt = fAkt || function (x) { return x.aktualYd; };
  const urut = pakai.map(function (x, i) { return { x: x, i: i }; })
    .sort(function (a, b) { return ((a.x.rollSelesai ? 1 : 0) - (b.x.rollSelesai ? 1 : 0)) || (a.i - b.i); }).map(function (o) { return o.x; });
  return urut.map(function (x, i) {
    const akhir = i === urut.length - 1;
    const k = [kelas, akhir ? "" : "cr-roll-dalam"].filter(function (c) { return c; }).join(" ");
    return '<tr' + (k ? ' class="' + k + '"' : '') + '>' + crSelTgl_(x) + (i === 0 ? kepala : '') + crSelPakai_(x) +
      '<td class="num">' + sel(fAkt(x)) + '</td>' + (akhir ? ekor : '<td class="num"></td><td class="num"></td>') +
      selSz(x.perSize, x.pcs) + (akhir ? status : '<td></td>') + crSelKoreksi_(x) + '</tr>';
  }).join("");
}
/* ============================================================
 * KOREKSI BARIS NERACA (5 Nov 2026, permintaan Femri: "perlu solusi untuk edit jika ada kesalahan input"; butuh gs >= @442)
 * Tombol pensil tiap pemakaian (roll & End cut; sejak 5 Des 2026 di kolom TERAKHIR, dulu di sel Marker x lapis) membuka panel berisi nilai LAMA. Yang dikirim ke
 * koreksiCuttingRoll HANYA medan yang diubah: server mengganti gelaran (pengganti ditulis dulu, lama dibatalkan) atau menimpa
 * sisa / data roll dengan jejak, dan mencatat Log Koreksi Cutting. Sisa hanya di baris PENUTUP roll; End cut tanpa sisa/roll;
 * panjang roll (yd) hanya untuk roll yang dicatat dalam yard. Alasan wajib (server juga menolak). Kunci kiriman terikat isian
 * (rjdKunciIsian_) dan tombol dikunci selama mengirim: jawaban yang hilang -> Simpan lagi TANPA mengubah = kiriman yang sama.
 * Ikon SVG (bukan teks): textContent sel tidak berubah, jadi pencocokan teks marker di tempat lain tetap utuh.
 * ============================================================ */
const CR_KOREKSI_IKON = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" focusable="false"><path d="M11.3 1.9a1.5 1.5 0 0 1 2.1 0l.7.7a1.5 1.5 0 0 1 0 2.1L5.6 13.2 2 14l.8-3.6 8.5-8.5zM10.6 3.7l1.7 1.7" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
function crTombolKoreksi_(x) {
  if (!x || !x.idPemakaian) return "";
  return '<button class="cr-koreksi-btn" type="button" data-koreksi="' + crEsc_(x.idPemakaian) + '" aria-label="Koreksi ' + crEsc_(crNamaMarker_(x.idMarker)) +
    ' &#215; ' + crEsc_(x.lapis) + '" title="Koreksi baris ini">' + CR_KOREKSI_IKON + '</button>';
}
/* NISAN 5 Des 2026: crTeksPakaiKoreksi_ (teks marker + pensil dalam satu kotak tak terputus, 5 Nov 2026) DIHAPUS -- permintaan Femri
 * "pensil disamakan dengan tombol hapus baris (dipinggir) agar seragam dan rapi". Pensil yang menempel di teks marker ikut panjang
 * kodenya: terukur ~20 posisi mendatar berbeda di 54 baris MANSL 288. Sekarang kolom sendiri di pinggir kanan (crSelKoreksi_), seperti
 * x di tabel isian; sel marker cuma teks (crSelPakai_). Konsekuensi yang disetujui Femri dari pratinjau: di layar yang tabelnya menggeser
 * (<= ~900 px) pensil baru terlihat sesudah digeser ke kanan -- sama seperti x tabel isian di lebar itu. Kolom pensil MENEMPEL
 * (sticky) sengaja tidak dipakai: kolom menempel pernah dicoba 2 Nov 2026 dan dicabut (lihat nisan di simpro-cutting.css). */
/** Sel Marker + sel Lapis (5 Des 2026, usul tambahan Femri: "kolom MARKER x LAPIS dipisah menjadi kolom MARKER dan kolom LAPIS" --
 *  seperti kolom RASIO & JUMLAH LAYER di lembar tim). Span cr-pakai = nowrap: kode marker bisa berspasi ("Rasio 1 - S 2XL"). Lapis rata
 *  kanan seperti angka lain. crTeksPakai_ (kode x lapis berspasi tak-putus) tetap dipakai judul panel koreksi. */
function crSelPakai_(x) {
  const b = crPakaiBeda_(x.idMarker);   // kode kembar di neraca: tanpa pembeda, pilihan yang baru dibuat tidak bisa dicocokkan lagi
  return '<td><span class="cr-pakai">' + crEsc_(crNamaMarker_(x.idMarker)) + '</span>' + (b ? ' <span class="cr-pakai-beda">' + crEsc_(b) + '</span>' : '') +
    '</td><td class="num">' + crEsc_(x.lapis) + '</td>';
}
/** Pensil koreksi di kolom TERAKHIR. Sel tetap ditulis (kosong) untuk pemakaian tanpa ID supaya jumlah kolom tiap baris sama. */
function crSelKoreksi_(x) { return '<td class="cr-aksi-koreksi">' + crTombolKoreksi_(x) + '</td>'; }
/** 5 Des 2026 (permintaan Femri): tanggal potong per pemakaian, ringkas dd/mm/yy -- bentuk yang sama dengan kolom Date laporan cetak
 *  format klien (keputusan Femri 2 Des 2026: hemat lebar kolom). Server mengirim yyyy-mm-dd (isoTanggal_ / teks sel); bentuk lain
 *  ditampilkan apa adanya. SELURUH hasilnya di-escape: tanggal yang diketik tangan di sheet ikut sampai ke sini. */
function crTglPendek_(iso) {
  const s = String(iso || ""), a = s.split("-");
  return crEsc_(a.length === 3 && a[0].length === 4 && a[2].length >= 2 ? a[2].slice(0, 2) + "/" + a[1] + "/" + a[0].slice(2) : s);
}
/** Sel Tanggal (kolom PERTAMA neraca, seperti kolom Tanggal di tabel isian). Kosong untuk roll yang belum dipakai. */
function crSelTgl_(x) { return '<td class="cr-tgl">' + (x && x.tanggal ? crTglPendek_(x.tanggal) : "") + '</td>'; }
function crCariPakai_(id) {
  let hasil = null;
  ((CR.lap && CR.lap.kain) || []).forEach(function (g) {
    (g.roll || []).forEach(function (r) { (r.pemakaian || []).forEach(function (x) { if (x.idPemakaian === id) hasil = { g: g, r: r, x: x, endCut: false }; }); });
    ((g.endCut && g.endCut.gelaran) || []).forEach(function (x) { if (x.idPemakaian === id) hasil = { g: g, r: null, x: x, endCut: true }; });
  });
  return hasil;
}
function crDesimalTeks_(v) { return v === null || v === undefined || v === "" ? "" : String(v).replace(".", ","); }
function crKoreksiKlik_(ev) {
  const t = ev.target.closest ? ev.target.closest("[data-koreksi]") : null;
  if (!t) return;
  crKoreksiBuka_(t.getAttribute("data-koreksi"));
}
function crKoreksiTutup_() { const el = crEl_("cr-koreksi-latar"); if (el && !(CR.koreksi && CR.koreksi.mengirim)) { el.remove(); CR.koreksi = null; } }
function crKoreksiBuka_(id) {
  const k = crCariPakai_(id); if (!k) return;
  const lama = crEl_("cr-koreksi-latar"); if (lama) lama.remove();
  const x = k.x, r = k.r, g = k.g, penutup = !!(r && x.rollSelesai), kirimYd = !!(r && (!r.satuanAsli || /^y/i.test(r.satuanAsli)));
  const rollKg = !!(r && r.satuanAsli === "kg");   // v445: roll kg -- berat (kg), sisa ditimbang (kg), lot
  const sisaAwal = penutup ? (rollKg ? crDesimalTeks_(r.sisaKg) : (r.satuanUkur === "m" ? crDesimalTeks_(r.sisaUkur) : crDesimalTeks_(r.sisaYd))) : "",
    satuanAwal = penutup ? (rollKg ? "kg" : (r.satuanUkur === "m" ? "m" : "yds")) : "";
  const lotKoreksi = rollKg ? crUjiKw_(crKunciKw_(g.jenisKain, g.warna)).filter(function (u) { return u.aktif; }) : [];
  // Marker: kain kelompok ini (atau marker tanpa kain), bukan Batal / Digantikan -- pagar yang sama dengan form (crMarkerCocok_).
  const marker = ((CR.konteks && CR.konteks.marker) || []).filter(function (m) {
    const st = crNorm_(m.status);
    return !(st === "batal" || st === "digantikan" || !(m.pcsPerLapis > 0)) && (!m.jenisKain || crNorm_(m.jenisKain) === crNorm_(g.jenisKain));
  });
  if (!marker.some(function (m) { return m.idMarker === x.idMarker; })) marker.unshift({ idMarker: x.idMarker, kodeMarker: crNamaMarker_(x.idMarker) + " (marker sekarang)" });
  CR.koreksi = { id: id, awal: { tanggal: x.tanggal || "", idMarker: x.idMarker || "", lapis: String(x.lapis), sisa: sisaAwal, satuan: satuanAwal, noRoll: r ? String(r.noRoll || "") : "",
    kirim: r ? crDesimalTeks_(rollKg ? r.kirimKg : r.kirimYd) : "", lot: rollKg ? String(r.idUji || "") : "" }, penutup: penutup, roll: !!r, kirimYd: kirimYd, kg: rollKg, mengirim: false };
  const judul = (k.endCut ? "End cut" : "Roll " + crEsc_(r.noRoll || "-")) + " &#183; " + crTeksPakai_(x);
  const el = document.createElement("div");
  el.id = "cr-koreksi-latar"; el.className = "cr-koreksi-latar";
  el.innerHTML = '<div class="cr-koreksi" role="dialog" aria-modal="true" aria-labelledby="crk-judul">' +
    '<h3 id="crk-judul">Koreksi &#8212; ' + judul + '</h3>' +
    '<p class="cr-koreksi-ket">Catatan lama tidak dihapus: gelaran lama dibatalkan dan diganti, sisa &amp; data roll lama tersimpan di catatannya. Yang dikirim hanya isian yang kamu ubah.</p>' +
    // 12 Des 2026 (Femri: "susunannya disamakan dengan form input", susunan B): urutan kotak = kepala tabel isian per roll --
    // Tanggal, No roll, Panjang / Berat, (Lot), Marker, Lapis, Sisa. Dulu Marker-Lapis-Sisa di atas dan data roll di bawah. Marker
    // membuka baris kedua (cr-koreksi-mulai) HANYA kalau ada roll: End cut cuma punya Tanggal-Marker-Lapis dan tetap satu baris.
    // Urutan Tab ikut berubah (urutan DOM); fokus awal tetap di Lapis.
    '<div class="cr-koreksi-isian' + (rollKg ? ' cr-koreksi-4' : '') + '">' +
    '<label class="cr-f cr-kf-tgl">Tanggal potong<input id="crk-tanggal" type="date" value="' + crEsc_(CR.koreksi.awal.tanggal) + '"/></label>' +
    (r ? '<label class="cr-f cr-kf-noroll">No roll<input id="crk-noroll" type="text" value="' + crEsc_(r.noRoll || "") + '"/></label>' +
      // 5 Des 2026: "Kirim (yd)" -> "Panjang roll (yd)" -- satu nama dengan kolom Panjang neraca (usul Femri) dan kotak isiannya;
      // kembaran "Berat roll (kg)" di bawah. id crk-kirim & medan awal.kirim tetap (nama internal, tidak tampil).
      (kirimYd ? '<label class="cr-f cr-kf-pj">Panjang roll (yd)<input id="crk-kirim" type="text" inputmode="decimal" value="' + crEsc_(CR.koreksi.awal.kirim) + '"/></label>' : '') +
      (rollKg ? '<label class="cr-f cr-kf-pj">Berat roll (kg)<input id="crk-kirim" type="text" inputmode="decimal" value="' + crEsc_(CR.koreksi.awal.kirim) + '"/></label>' +
        '<label class="cr-f cr-kf-lot">Lot (uji gramasi)<select id="crk-lot">' + (lotKoreksi.some(function (u) { return u.idUji === r.idUji; }) ? '' : '<option value="' + crEsc_(r.idUji || "") + '">' + crEsc_((r.lot || r.idUji || "-") + " (lot sekarang)") + '</option>') +
        lotKoreksi.map(function (u) { return '<option value="' + crEsc_(u.idUji) + '"' + (u.idUji === r.idUji ? " selected" : "") + '>' + crEsc_(crUjiLabel_(u)) + '</option>'; }).join("") + '</select></label>' : '') : '') +
    '<label class="cr-f cr-kf-marker' + (r ? ' cr-koreksi-mulai' : '') + '">Marker<select id="crk-marker">' + marker.map(function (m) { return '<option value="' + crEsc_(m.idMarker) + '"' + (m.idMarker === x.idMarker ? " selected" : "") + '>' +
      crEsc_(crMarkerNama_(m, marker)) + '</option>'; }).join("") + '</select></label>' +
    '<label class="cr-f cr-kf-lapis">Lapis<input id="crk-lapis" type="text" inputmode="numeric" value="' + crEsc_(x.lapis) + '"/></label>' +
    (penutup ? (rollKg ? '<label class="cr-f cr-kf-sisa">Sisa roll (kg, ditimbang)<input id="crk-sisa" type="text" inputmode="decimal" value="' + crEsc_(sisaAwal) + '"/></label>'
      : '<label class="cr-f cr-kf-sisa">Sisa roll<span class="cr-koreksi-sisa"><input id="crk-sisa" type="text" inputmode="decimal" value="' + crEsc_(sisaAwal) + '"/>' +
      '<select id="crk-satuan"><option value="m"' + (satuanAwal === "m" ? " selected" : "") + '>m</option><option value="yds"' + (satuanAwal === "yds" ? " selected" : "") + '>yd</option></select></span></label>') : '') +
    '<label class="cr-f cr-koreksi-alasan">Alasan koreksi<input id="crk-alasan" type="text" maxlength="200" placeholder="mis. salah ketik lapis 18 jadi 16"/></label>' +
    '</div><p class="cr-pesan hidden" id="crk-pesan" role="status"></p>' +
    '<div class="cr-aksi"><button class="cr-btn" id="crk-batal" type="button">Batal</button><button class="cr-btn cr-btn-utama" id="crk-simpan" type="button">Simpan koreksi</button></div></div>';
  document.body.appendChild(el);
  el.addEventListener("click", function (ev) { if (ev.target === el) crKoreksiTutup_(); });
  el.addEventListener("keydown", function (ev) { if (ev.key === "Escape") crKoreksiTutup_(); });
  crEl_("crk-batal").addEventListener("click", crKoreksiTutup_);
  crEl_("crk-simpan").addEventListener("click", crKoreksiSimpan_);
  const fokus = crEl_("crk-lapis"); if (fokus) fokus.focus();
}
function crKoreksiPesan_(teks, ok) {
  const el = crEl_("crk-pesan"); if (!el) return;
  el.className = "cr-pesan " + (ok ? "cr-pesan-ok" : "cr-pesan-galat"); el.textContent = teks;
}
function crKoreksiPayload_() {
  const K = CR.koreksi, a = K.awal, nilai = function (id) { const e = crEl_(id); return e ? String(e.value || "").trim() : null; };
  const p = { idPemakaian: K.id, alasan: nilai("crk-alasan") || "" };
  const tgl = nilai("crk-tanggal"), mk = nilai("crk-marker"), lapis = nilai("crk-lapis");
  if (tgl !== null && tgl !== a.tanggal) p.tanggalPotong = tgl;
  if (mk !== null && mk !== a.idMarker) p.idMarker = mk;
  if (lapis !== null && lapis !== a.lapis) p.jumlahLapis = lapis;
  if (K.penutup) {
    const sisa = nilai("crk-sisa"), sat = K.kg ? "kg" : nilai("crk-satuan");
    if (sisa !== a.sisa || sat !== a.satuan) { p.sisa = sisa; p.satuanSisa = sat; }
  }
  if (K.roll) {
    const no = nilai("crk-noroll"), kirim = nilai("crk-kirim");
    if (no !== null && no !== a.noRoll) p.noRoll = no;
    if (K.kirimYd && kirim !== null && kirim !== a.kirim) p.panjangYd = kirim;
    if (K.kg && kirim !== null && kirim !== a.kirim) p.beratKg = kirim;
    const lot = nilai("crk-lot");
    if (K.kg && lot !== null && lot !== a.lot) p.idUji = lot;
  }
  return p;
}
async function crKoreksiSimpan_() {
  const K = CR.koreksi; if (!K || K.mengirim) return;
  const p = crKoreksiPayload_();
  const berubah = Object.keys(p).filter(function (k) { return k !== "idPemakaian" && k !== "alasan"; });
  if (!berubah.length) { crKoreksiPesan_("Belum ada yang diubah -- ganti isian yang salah dulu.", false); return; }
  if (String(p.alasan).length < 5) { crKoreksiPesan_("Isi alasan koreksi (minimal 5 huruf), mis. 'salah ketik lapis 18 jadi 16'.", false); crEl_("crk-alasan").focus(); return; }
  const nama = "koreksi-cr:" + K.id;
  p.idPermintaan = typeof rjdKunciIsian_ === "function" ? rjdKunciIsian_(nama, p) : String(Date.now()) + "-" + K.id;
  const tombol = crEl_("crk-simpan"); K.mengirim = true; tombol.disabled = true; tombol.textContent = "Menyimpan...";
  crKoreksiPesan_("Menyimpan koreksi...", true);
  try {
    const d = await crKirim_("koreksiCuttingRoll", { payload: p });
    if (typeof rjdKunciLepas_ === "function") rjdKunciLepas_(nama);
    K.mengirim = false; crKoreksiTutup_();
    // CR.pesan supaya pesannya bertahan: crMuatPO_ menggambar ulang form (crRenderForm_ menampilkan CR.pesan) -- pola crSimpanSemua.
    CR.pesan = { teks: "Koreksi tersimpan" + (d.sudahTercatat ? " (sudah tercatat sebelumnya)" : "") + ((d.perubahan || []).length ? ": " + d.perubahan.join("; ") : "") + ".", ok: true };
    crTampilPesan_("Koreksi tersimpan" + (d.sudahTercatat ? " (sudah tercatat sebelumnya)" : "") + ((d.perubahan || []).length ? ": " + d.perubahan.join("; ") : "") + ".", true);
    crMuatPO_(false);
  } catch (e) {
    if (!e.jaringan && typeof rjdKunciLepas_ === "function") rjdKunciLepas_(nama);
    K.mengirim = false; tombol.disabled = false; tombol.textContent = "Simpan koreksi";
    crKoreksiPesan_(e.jaringan ? "Jawaban server tidak sampai -- koreksi MUNGKIN sudah tersimpan. Simpan lagi TANPA mengubah isian: server mengenali kiriman yang sama."
      : "Tidak tersimpan: " + e.message, false);
  }
}
function crKwAktif_() { return (CR.kwDaftar || []).filter(function (x) { return x.k === CR.kw; })[0] || null; }
/* ---------- v445 KAIN TIMBANGAN (kg) -- SPEC-CUTTING-KG F3, butuh gs >= @478 ----------
 * Satuan kelompok: kelompok yang sudah punya roll membawa satuannya (server: g.satuan "kg" atau roll yard); selama belum ada roll,
 * orang memilih Yard / Kg (bawaan: ada uji gramasi aktif -> kg; saranSatuan dari Kain Dari Klien kg -> kg; selain itu yard).
 * Uji gramasi (L.ujiGramasi[kunci], semua uji termasuk yang dibatalkan) per LOT; roll kg menunjuk ujinya. */
function crUjiKw_(k) { return (((CR.lap && CR.lap.ujiGramasi) || {})[k || CR.kw]) || []; }
function crUjiAktif_() { return crUjiKw_().filter(function (u) { return u.aktif; }); }
function crUjiById_(id) { return crUjiKw_().filter(function (u) { return u.idUji === id; })[0] || null; }
function crUjiLabel_(u) { return (u.lot || ("Lot " + crTglTeks_(u.tanggal))) + " · " + crAngka_(u.gpm) + " g/m"; }
function crSatuanTerkunci_() { const g = crGrupAktif_(); return !!(g && (g.satuan === "kg" || (g.roll || []).length)); }
function crSatuanKw_() {
  const g = crGrupAktif_();
  if (g && g.satuan === "kg") return "kg";
  if (g && (g.roll || []).length) return "yd";
  if (CR.satuanPilih[CR.kw]) return CR.satuanPilih[CR.kw];
  if (crUjiAktif_().length) return "kg";
  return (((CR.lap && CR.lap.saranSatuan) || {})[CR.kw] === "kg") ? "kg" : "yd";
}
function crKg_() { return crSatuanKw_() === "kg"; }
function crR2_(v) { return Math.round(Number(v) * 100) / 100; }
/** Kartu uji gramasi (kelompok kg) di atas tabel isian. */
function crUjiKartu_() {
  const semua = crUjiKw_(), aktif = semua.filter(function (u) { return u.aktif; }), mati = semua.filter(function (u) { return !u.aktif; }), st = CR.ujiForm;
  let h = '<div class="cr-uji" id="cr-uji"><div class="cr-uji-kepala"><b>Uji gramasi</b> <span>sekali per lot kiriman &#183; potong 50 cm selebar penuh dari ujung roll, ' +
    'kain tubular tetap 2 lapis, timbang dengan timbangan yang terbaca 1 g</span></div>';
  if (!aktif.length && !st) h += '<p class="cr-info cr-uji-belum">Kelompok ini belum punya uji gramasi. Tabel isian terbuka sesudah uji pertama tersimpan.</p>';
  h += aktif.map(function (u) {
    const dipakai = (u.roll || []).length;
    return '<div class="cr-uji-baris" data-uji="' + crEsc_(u.idUji) + '"><span class="cr-uji-isi"><b>' + crEsc_(u.lot || ("Lot " + crTglTeks_(u.tanggal))) + '</b> &#183; <b>' + crAngka_(u.gpm) + ' g/m</b>' +
      '<small> uji ' + crEsc_(crTglTeks_(u.tanggal)) + ', ' + crAngka_(u.panjangCm) + ' cm = ' + crAngka_(u.beratG) + ' g' + (u.oleh ? ', oleh ' + crEsc_(u.oleh) : '') +
      (dipakai ? ' &#183; dipakai ' + crEsc_(u.roll.join(", ")) : '') + '</small></span>' +
      '<span class="cr-uji-aksi"><button class="cr-btn" type="button" data-uji-koreksi="' + crEsc_(u.idUji) + '">Koreksi</button>' +
      '<button class="cr-btn cr-btn-bahaya" type="button" data-uji-batal="' + crEsc_(u.idUji) + '"' + (dipakai ? ' disabled title="Dipakai ' + dipakai + ' roll -- pakai Koreksi"' : '') + '>Batalkan</button></span>' +
      (dipakai ? '<small class="cr-uji-kunci">Tidak bisa dibatalkan: dipakai ' + dipakai + ' roll. Kalau ukurannya salah, pakai Koreksi.</small>' : '') + '</div>';
  }).join("");
  h += st ? crUjiFormHtml_(st) : '<div class="cr-aksi"><button class="cr-btn' + (aktif.length ? '' : ' cr-btn-utama') + '" type="button" data-uji-baru="1">' + (aktif.length ? '+ Lot baru' : 'Isi uji gramasi') + '</button></div>';
  if (mati.length) h += '<details class="cr-uji-riwayat"><summary>Riwayat uji (' + mati.length + ' dibatalkan / dikoreksi)</summary><ul>' + mati.map(function (u) {
    return '<li>' + crEsc_(crUjiLabel_(u)) + ' &#8212; ' + crEsc_(u.alasanBatal || "dibatalkan") + '</li>'; }).join("") + '</ul></details>';
  if (!aktif.length) h += '<div class="cr-pesan hidden" id="cr-pesan"></div>';
  return h + '</div>';
}
function crUjiHasilTeks_(v) {
  const pj = crParse_(String(v.panjang === undefined ? "50" : v.panjang) || "50"), br = crParse_(v.berat);
  if (!(pj > 0) || !(br > 0)) return "Isi panjang & berat sampel -- gramasinya dihitung langsung.";
  const gpm = br / (pj / 100);
  return "= " + crAngka_(Math.round(gpm * 10) / 10) + " g/m (" + crAngka_(Math.round(1000 / gpm * 100) / 100) + " m/kg)";
}
function crUjiFormHtml_(st) {
  const v = st.nilai || {}, kotak = function (f, lbl, mode, ph) { return '<label class="cr-f">' + lbl + '<input type="text" inputmode="' + mode + '" data-ug="' + f + '" value="' + crEsc_(v[f] === undefined ? "" : v[f]) + '"' + (ph ? ' placeholder="' + ph + '"' : '') + '/></label>'; };
  const u = st.idUji ? crUjiById_(st.idUji) : null;
  if (st.mode === "batal") return '<div class="cr-uji-form" data-uji-form="batal"><p><b>Batalkan uji ' + crEsc_(u ? crUjiLabel_(u) : st.idUji) + '</b></p>' +
    kotak("alasan", "Alasan pembatalan", "text", "mis. salah kain") + '<p class="cr-pesan hidden" data-ug-pesan="1" role="status"></p>' +
    '<div class="cr-aksi"><button class="cr-btn" type="button" data-uji-tutup="1">Batal</button><button class="cr-btn cr-btn-utama" type="button" data-uji-simpan="1">Batalkan uji</button></div></div>';
  return '<div class="cr-uji-form" data-uji-form="' + st.mode + '"><p><b>' + (st.mode === "koreksi" ? "Koreksi uji " + crEsc_(u ? crUjiLabel_(u) : st.idUji) + " (salah ukur, lot yang sama)" : "Uji lot baru") + '</b></p>' +
    '<div class="cr-uji-isian">' + kotak("lot", "Lot (no surat jalan)", "text", "opsional") + kotak("panjang", "Panjang sampel (cm)", "decimal", "50") + kotak("berat", "Berat sampel (g)", "decimal", "timbang") +
    (st.mode === "koreksi" ? kotak("alasan", "Alasan koreksi", "text", "mis. timbangan belum di-nol-kan") : '') + '</div>' +
    '<p class="cr-uji-hasil" data-ug-hasil="1">' + crEsc_(crUjiHasilTeks_(v)) + '</p><p class="cr-pesan hidden" data-ug-pesan="1" role="status"></p>' +
    '<div class="cr-aksi"><button class="cr-btn" type="button" data-uji-tutup="1">Batal</button><button class="cr-btn cr-btn-utama" type="button" data-uji-simpan="1">Simpan uji</button></div></div>';
}
function crUjiPesan_(teks, ok) { const p = document.querySelector("#cr-uji [data-ug-pesan]"); if (!p) return; p.className = "cr-pesan " + (ok ? "cr-pesan-ok" : "cr-pesan-galat"); p.textContent = teks; }
async function crUjiSimpan_(tombol) {
  const st = CR.ujiForm; if (!st || st.mengirim) return;
  const kw = crKwAktif_(), v = st.nilai || {}; if (!kw) return;
  let aksi = "simpanUjiGramasi", p;
  if (st.mode === "batal") {
    if (String(v.alasan || "").trim().length < 5) { crUjiPesan_("Isi alasan pembatalan (minimal 5 huruf).", false); return; }
    aksi = "batalkanUjiGramasi"; p = { idUji: st.idUji, alasan: String(v.alasan).trim() };
  } else {
    const pj = String(v.panjang === undefined || String(v.panjang).trim() === "" ? "50" : v.panjang).trim(), br = String(v.berat || "").trim();
    if (!(crParse_(pj) >= 20 && crParse_(pj) <= 200)) { crUjiPesan_("Panjang sampel harus 20-200 cm (bawaan 50).", false); return; }
    if (!(crParse_(br) > 0)) { crUjiPesan_("Isi berat sampel (gram) hasil timbang.", false); return; }
    if (st.mode === "koreksi" && String(v.alasan || "").trim().length < 5) { crUjiPesan_("Isi alasan koreksi (minimal 5 huruf).", false); return; }
    p = { idPurchaseOrder: CR.po, jenisKain: kw.kain, warna: kw.warna, lot: String(v.lot || "").trim(), panjangSampelCm: pj, beratSampelG: br, tanggal: crHariIni_() };
    if (st.mode === "koreksi") { p.menggantikan = st.idUji; p.alasan = String(v.alasan).trim(); }
  }
  const nama = "uji-gramasi:" + CR.po + ":" + CR.kw + ":" + st.mode + ":" + (st.idUji || "");
  p.idPermintaan = typeof rjdKunciIsian_ === "function" ? rjdKunciIsian_(nama, p) : String(Date.now()) + "-ug";
  st.mengirim = true; tombol.disabled = true; tombol.textContent = "Menyimpan...";
  crUjiPesan_("Menyimpan...", true);
  try {
    const d = await crKirim_(aksi, { payload: p });
    if (typeof rjdKunciLepas_ === "function") rjdKunciLepas_(nama);
    CR.ujiForm = null;
    const teks = st.mode === "batal" ? "Uji " + (d.sudahDibatalkan ? "sudah dibatalkan sebelumnya." : "dibatalkan.") :
      "Uji gramasi tersimpan: " + crAngka_(d.gpm) + " g/m" + (d.sudahTercatat ? " (sudah tercatat sebelumnya)" : "") + "." + (d.peringatan ? " PERHATIAN: " + d.peringatan : "");
    CR.pesan = { teks: teks, ok: !d.peringatan };
    crMuatPO_(false);
  } catch (e) {
    if (!e.jaringan && typeof rjdKunciLepas_ === "function") rjdKunciLepas_(nama);
    st.mengirim = false; tombol.disabled = false; tombol.textContent = st.mode === "batal" ? "Batalkan uji" : "Simpan uji";
    crUjiPesan_(e.jaringan ? "Jawaban server tidak sampai -- uji MUNGKIN sudah tersimpan. Simpan lagi TANPA mengubah isian: server mengenali kiriman yang sama." : "Tidak tersimpan: " + e.message, false);
  }
}
/** Klik di #cr-form (satuan, uji). Dipasang SEKALI pada wadah form (isinya diganti tiap render). */
function crFormKlik_(ev) {
  const t = ev.target && ev.target.closest ? ev.target.closest("[data-satuan],[data-uji-baru],[data-uji-koreksi],[data-uji-batal],[data-uji-simpan],[data-uji-tutup]") : null; if (!t || crSibuk_()) return;
  if (t.hasAttribute("data-satuan")) {
    const v = t.getAttribute("data-satuan"); if (v === crSatuanKw_()) return;
    if (CR.drafLain) return;   // ganti satuan menghapus draf -- dan draf itu sekarang milik tab lain
    if (!crBuangIsian_()) return;
    crDrafHapus_();   // ganti satuan = isian lama tidak berlaku (yard vs kg): drafnya ikut dibuang
    CR.satuanPilih[CR.kw] = v; CR.baris = []; CR.ujiForm = null; CR.utuh = null; crRenderForm_(); return;
  }
  if (t.hasAttribute("data-uji-simpan")) { crUjiSimpan_(t); return; }
  if (CR.ujiForm && CR.ujiForm.mengirim) return;
  if (t.hasAttribute("data-uji-tutup")) { CR.ujiForm = null; crRenderForm_(); return; }
  if (t.hasAttribute("data-uji-baru")) CR.ujiForm = { mode: "baru", idUji: "", nilai: { panjang: "50" }, mengirim: false };
  else if (t.hasAttribute("data-uji-koreksi")) { const u = crUjiById_(t.getAttribute("data-uji-koreksi")); CR.ujiForm = { mode: "koreksi", idUji: u ? u.idUji : "", nilai: { lot: u ? u.lot : "", panjang: u ? String(u.panjangCm).replace(".", ",") : "50" }, mengirim: false }; }
  else if (t.hasAttribute("data-uji-batal")) CR.ujiForm = { mode: "batal", idUji: t.getAttribute("data-uji-batal"), nilai: {}, mengirim: false };
  crRenderForm_();
  const f = document.querySelector("#cr-uji [data-ug]"); if (f) f.focus();
}
/** Ketikan isian uji TIDAK merender ulang (pola ukur sisa): nilai ke CR.ujiForm, kalimat hasil diganti. */
function crFormKetik_(ev) {
  const f = ev.target && ev.target.getAttribute ? ev.target.getAttribute("data-ug") : null; if (!f || !CR.ujiForm) return;
  CR.ujiForm.nilai[f] = ev.target.value;
  const h = document.querySelector("#cr-uji [data-ug-hasil]"); if (h) h.textContent = crUjiHasilTeks_(CR.ujiForm.nilai);
}
function crGrupAktif_() { return ((CR.lap && CR.lap.kain) || []).filter(function (g) { return crKunciKw_(g.jenisKain, g.warna) === CR.kw; })[0] || null; }
function crMarkerCocok_() {
  const kw = crKwAktif_(); if (!kw) return [];
  return ((CR.konteks && CR.konteks.marker) || []).filter(function (m) {
    const st = crNorm_(m.status);
    if (st === "batal" || st === "digantikan" || !(m.pcsPerLapis > 0)) return false;
    return !m.jenisKain || crNorm_(m.jenisKain) === crNorm_(kw.kain);
  });
}
function crRollTerbuka_() {
  const g = crGrupAktif_(); if (!g) return [];
  return g.roll.filter(function (r) { return r.status === "Belum dipakai" || r.status === "Dipakai"; });
}

// ---------- tabel isian (v395, 1 Nov 2026: permintaan Femri "jangan simpan satu per satu per roll") ----------
/* Satu BARIS = satu marker x lapis dari satu roll -- persis satu kiriman simpanCuttingRoll. Tabelnya cuma mengumpulkan
 * banyak baris lalu mengirimnya BERURUTAN ke rute yang sama (pola daftar bentangan spGbSimpan, v335-v337): baris yang
 * tersimpan dikunci hijau, yang gagal tetap merah beserta sebabnya, Simpan berikutnya hanya mengirim yang belum.
 * Aturan yang dipegang tabel (diperiksa SEMUA sebelum satu baris pun dikirim):
 *   - No roll yang sama di beberapa baris = satu roll; panjang hanya di baris PERTAMA roll baru (roll yang sudah tercatat
 *     memakai panjang neraca); baris lanjutan memakai idRoll yang dijawab server untuk baris pertamanya.
 *   - Sisa diisi = roll SELESAI, dan hanya boleh di baris TERAKHIR roll itu (server juga menolak roll yang sudah ditutup).
 *   - "End cut" di kolom No roll = gelaran dari kumpulan sisa, tanpa panjang & tanpa sisa.
 * Baris lanjutan yang baris pertamanya GAGAL ditunda, bukan dikirim sebagai roll tanpa identitas.
 * Kunci kiriman per BARIS (rjdKunciIsian_ "cutting-roll:<uid>"): kiriman ulang baris yang jawabannya hilang = kunci sama. */
function crBarisBaru_(isi) {
  return Object.assign({ uid: ++CR.uid, tanggal: "", tglMentah: "", noRoll: "", panjang: "", idMarker: "", lapis: "", sisa: "", lot: "", status: "", pesan: "", hasil: "" }, isi || {});
}
/* Tanggal PER BARIS (v401, permintaan Femri: satu tabel/tempelan bisa memuat beberapa hari kerja). b.tanggal kosong = IKUT
 * baris di atasnya (baris pertama ikut kotak "Tanggal potong") -- bentuk sel DATE yang digabung per hari di lembar tim, yang
 * saat disalin hanya membawa tanggal di baris pertama harinya. Server tidak berubah: tiap baris memang kiriman sendiri. */
const CR_BULAN = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };
/** Teks tanggal tempelan -> "yyyy-mm-dd"; "" kalau kosong; null kalau tidak terbaca. Angka dibaca HARI/BULAN (lembar Indonesia);
 *  tanpa tahun = tahun kotak Tanggal potong; nama bulan Indonesia/Inggris; jam di belakang dibuang; serial Excel 5 digit. */
function crTanggal_(teks, tahunBawaan) {
  const t = String(teks === null || teks === undefined ? "" : teks).trim().toLowerCase().replace(/\s+\d{1,2}[:.]\d{2}([:.]\d{2})?$/, "");
  if (!t) return "";
  const jadi = function (y, m, d) {
    y = Number(y); m = Number(m); d = Number(d); if (y < 100) y += 2000;
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (!y || dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
    return y + "-" + (m < 10 ? "0" : "") + m + "-" + (d < 10 ? "0" : "") + d;
  };
  let a;
  if ((a = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) return jadi(a[1], a[2], a[3]);
  if ((a = t.match(/^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{2}|\d{4}))?$/))) return jadi(a[3] || tahunBawaan, a[2], a[1]);
  if ((a = t.match(/^(?:[a-z]+,?\s+)?(\d{1,2})[\s\-/.]+([a-z]+)\.?(?:[\s\-/.,]+(\d{2}|\d{4}))?$/))) {
    const m = CR_BULAN[a[2].slice(0, 3)]; return m ? jadi(a[3] || tahunBawaan, m, a[1]) : null;
  }
  if (/^\d{5}$/.test(t) && Number(t) > 36526 && Number(t) < 73051) {
    const dt = new Date(Date.UTC(1899, 11, 30) + Number(t) * 864e5); return jadi(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }
  return null;
}
function crTglTeks_(iso) { const a = String(iso || "").split("-"); return a.length === 3 ? a[2] + "/" + a[1] + "/" + a[0] : String(iso || ""); }
function crTglBawaan_() { return (crEl_("cr-tanggal") && crEl_("cr-tanggal").value) || crHariIni_(); }
function crBarisKosong_(b) { return !String(b.noRoll).trim() && !String(b.panjang).trim() && !String(b.lapis).trim() && !String(b.sisa).trim(); }
function crAdaIsian_() { return (CR.baris || []).some(function (b) { return b.status !== "ok" && !crBarisKosong_(b); }) || crUtuhAdaIsian_(); }
function crTambahBaris_(n) {
  const marker = crMarkerCocok_();
  // v474: marker baris di atas diwarisi HANYA kalau masih siap pakai -- daftar marker kini bisa berubah sementara tabel terisi
  // (dimuat ulang saat kembali dari Produksi), dan id yang sudah dibatalkan akan melahirkan baris baru yang langsung salah.
  const siap = function (id) { return !!id && marker.some(function (m) { return m.idMarker === id; }); };
  for (let i = 0; i < n; i++) {
    const atas = CR.baris[CR.baris.length - 1];
    CR.baris.push(crBarisBaru_({ idMarker: (atas && siap(atas.idMarker) ? atas.idMarker : "") || (marker[0] ? marker[0].idMarker : "") }));
  }
}
function crEndCut_(teks) { return /^(end ?cut|ec)$/i.test(String(teks || "").trim()); }

/** Hitung & periksa seluruh tabel. Satu fungsi untuk tampilan DAN pengiriman -- yang dikirim persis yang dilihat. */
function crResolusi_() {
  const g = crGrupAktif_(), marker = crMarkerCocok_(), perRoll = {}, hariIni = crHariIni_(), kg = crKg_(), ujiAktif = kg ? crUjiAktif_() : [];
  let kolam = g && g.ringkasan ? Number(kg ? g.ringkasan.sisaAkhirKg : g.ringkasan.sisaAkhirYd) || 0 : 0, tglAtas = crTglBawaan_();
  // v445: End cut kelompok kg memakai gramasi KOLAM (server: rata-rata tertimbang sisa roll selesai), cadangan uji aktif terbaru.
  const gpmKolam = kg ? ((g && g.ringkasan && g.ringkasan.gramasiKolam && g.ringkasan.gramasiKolam.gpm) || (ujiAktif[0] && ujiAktif[0].gpm) || null) : null;
  return (CR.baris || []).map(function (b, i) {
    const r = { b: b, i: i, galat: [], awas: [] };
    // Rantai tanggal berjalan lewat SEMUA baris (yang tersimpan memegang tanggal kirimannya, baris kosong boleh jadi pemisah hari).
    if (b.tanggal) tglAtas = b.tanggal;
    r.tanggal = b.tglMentah ? "" : tglAtas; r.ikut = !b.tanggal && !b.tglMentah;
    if (b.status === "ok") { r.ok = true; return r; }
    if (crBarisKosong_(b)) { r.kosong = true; return r; }
    if (b.tglMentah) r.galat.push("Tanggal \"" + b.tglMentah + "\" tidak terbaca -- pilih di kotak Tanggal.");
    else if (r.tanggal > hariIni) r.galat.push("Tanggal " + crTglTeks_(r.tanggal) + " belum terjadi.");
    const no = String(b.noRoll).trim();
    r.endCut = crEndCut_(no);
    r.m = marker.filter(function (m) { return m.idMarker === b.idMarker; })[0] || null;
    // v474: marker yang tadinya dipilih bisa hilang dari daftar sesudah dimuat ulang (dibatalkan / digantikan di Produksi) --
    // kotak pilihnya kembali ke "-- marker --", jadi sebabnya disebut, bukan cuma "Pilih marker." Tanda pisah "—" (bukan "--"):
    // pada huruf 12 px "--" tampil rapat dengan kata sesudahnya (pratinjau v472 & v473).
    if (!r.m) r.galat.push(b.idMarker ? "Marker yang dipilih tidak siap pakai lagi (dibatalkan / digantikan di Produksi) — pilih marker lain." : "Pilih marker.");
    const lapisT = String(b.lapis).trim();
    if (!/^\d+$/.test(lapisT) || Number(lapisT) <= 0) r.galat.push("Lapis harus bilangan bulat > 0.");
    else r.lapis = Number(lapisT);
    if (r.m && r.lapis) { const meter = (Number(r.m.panjangMarker) + Number(r.m.allowancePerLapis || 0)) * r.lapis; r.meter = meter; r.yd = Math.round(meter / CR_YD * 100) / 100; r.pcs = r.m.pcsPerLapis * r.lapis; }
    if (r.endCut) {
      if (String(b.sisa).trim()) r.galat.push("End cut tidak punya sisa -- kosongkan kolom Sisa.");
      if (kg) {
        if (r.meter && gpmKolam) { r.kg = crR2_(r.meter * gpmKolam / 1000); if (r.kg > kolam + 0.01) r.awas.push("lebih dari kumpulan sisa (" + crAngka_(crR2_(kolam)) + " kg)"); kolam -= r.kg; }
      } else if (r.yd) { if (r.yd > kolam + 0.01) r.awas.push("lebih dari kumpulan sisa (" + crAngka_(Math.round(kolam * 100) / 100) + " yd)"); kolam -= r.yd; }
      return r;
    }
    if (!no) { r.galat.push("No roll wajib (tulisan di label roll), atau ketik End cut."); return r; }
    r.kunci = crNorm_(no);
    const ada = g ? g.roll.filter(function (x) { return crNorm_(x.noRoll) === r.kunci; })[0] : null;
    const st = perRoll[r.kunci] || (perRoll[r.kunci] = { ada: ada, pertama: null, panjang: ada ? Number(kg ? ada.kirimKg : ada.kirimYd) : null, akum: ada ? Number(kg ? ada.aktualKg : ada.aktualYd) || 0 : 0,
      gpm: ada && kg ? Number(ada.gpm) || null : null, idUji: ada && kg ? ada.idUji : "", selesaiDi: null, tgl: "" });
    r.ada = ada || null;
    // Satu roll dipotong MAJU: sisa dicatat di baris terakhirnya, jadi tanggal baris berikutnya tidak boleh lebih awal.
    if (r.tanggal) {
      if (st.tgl && r.tanggal < st.tgl) r.galat.push("Tanggal mundur: baris sebelumnya roll " + no + " bertanggal " + crTglTeks_(st.tgl) + ".");
      else st.tgl = r.tanggal;
    }
    if (ada && ada.status !== "Belum dipakai" && ada.status !== "Dipakai") {
      r.galat.push("Roll " + no + " sudah selesai di neraca -- sisa yang dipakai lagi dicatat sebagai End cut.");
    }
    if (!ada) {
      if (st.pertama === null) {
        st.pertama = i; r.pertamaBaru = true;
        const pj = crParse_(b.panjang);
        if (kg) {
          if (!(pj > 0)) r.galat.push("Berat roll (kg) wajib di baris pertama roll " + no + ".");
          else if (pj > CR_BERAT_MAKS_KG) r.galat.push("Berat " + crAngka_(pj) + " kg di luar batas wajar (maks " + CR_BERAT_MAKS_KG + " kg) -- periksa angkanya.");
          else { st.panjang = pj; if (pj > CR_BERAT_AWAS_KG) r.awas.push("berat > " + CR_BERAT_AWAS_KG + " kg -- termasuk plastik?"); }
          // Lot: satu uji aktif = otomatis; lebih dari satu = WAJIB dipilih (kosong, tidak ditebak -- lot yang salah menggeser aktual).
          if (ujiAktif.length === 1) { st.idUji = ujiAktif[0].idUji; st.gpm = ujiAktif[0].gpm; }
          else if (!b.lot) r.galat.push("Pilih lot roll " + no + " -- kelompok ini punya " + ujiAktif.length + " lot.");
          else { const u = ujiAktif.filter(function (x) { return x.idUji === b.lot; })[0]; if (!u) r.galat.push("Lot yang dipilih tidak aktif lagi -- pilih ulang."); else { st.idUji = u.idUji; st.gpm = u.gpm; } }
        } else if (!(pj > 0)) r.galat.push("Panjang roll (yd) wajib di baris pertama roll " + no + ".");
        else st.panjang = pj;
      } else r.lanjutan = st.pertama;
    }
    if (st.selesaiDi !== null) r.galat.push("Roll " + no + " sudah ditandai selesai di baris " + (st.selesaiDi + 1) + " -- sisa hanya di baris terakhir roll itu.");
    if (String(b.sisa).trim() && kg) {
      const s = crParse_(b.sisa);
      if (isNaN(s) || s < 0) r.galat.push("Sisa harus angka KG hasil timbang (0 kalau habis).");
      else {
        r.sisa = s; st.selesaiDi = i;
        if (st.panjang !== null && s > st.panjang + 0.01) r.galat.push("Sisa " + crAngka_(s) + " kg lebih berat dari roll (" + crAngka_(st.panjang) + " kg).");
        else kolam += s;
      }
    } else if (String(b.sisa).trim()) {
      const s = crParse_(b.sisa);
      if (isNaN(s) || s < 0) r.galat.push("Sisa harus angka METER hasil meteran (0 kalau habis).");
      else {
        const sYd = s / CR_YD;   // sisa diukur meter, roll & kumpulan sisa dalam yard
        r.sisa = s; st.selesaiDi = i;
        if (st.panjang !== null && sYd > st.panjang + 0.01) r.galat.push("Sisa " + crAngka_(s) + " m lebih panjang dari roll (" + crAngka_(st.panjang) + " yd = " + crAngka_(Math.round(st.panjang * CR_YD * 100) / 100) + " m).");
        else kolam += sYd;
      }
    }
    r.panjangRoll = st.panjang;
    if (kg) {
      r.idUji = st.idUji; r.gpm = st.gpm;
      if (r.meter && st.gpm) {
        r.kg = crR2_(r.meter * st.gpm / 1000); st.akum += r.kg;
        if (st.panjang !== null) {
          r.perkiraanSisa = crR2_(st.panjang - st.akum);
          if (r.perkiraanSisa < -0.01) r.awas.push("melebihi berat roll");
          else if (r.m) r.cukupLapis = Math.floor(r.perkiraanSisa * 1000 / st.gpm / (Number(r.m.panjangMarker) + Number(r.m.allowancePerLapis || 0)) + 1e-9);
        }
      }
      return r;
    }
    if (r.yd) {
      st.akum += r.yd;
      if (st.panjang !== null) { r.perkiraanSisa = Math.round((st.panjang - st.akum) * 100) / 100; if (r.perkiraanSisa < -0.01) r.awas.push("melebihi panjang roll"); }
    }
    return r;
  });
}

function crRenderForm_() {
  crRenderUtuh_();   // v472: kartu roll utuh ikut kain . warna, satuan, dan muat ulang yang sama
  if (crRupaBaru_()) { cuForm_(); return; }
  const el = crEl_("cr-form"); if (!el) return;
  const kw = crKwAktif_();
  if (!kw) { el.innerHTML = CR.po && CR.konteks ? '<p class="cr-info">Pilih kain &#183; warna untuk mulai mencatat.</p>' : ""; return; }
  const marker = crMarkerCocok_();
  if (!marker.length) {
    el.innerHTML = '<div class="cr-kartu cr-marker-kosong"><p class="cr-info">Belum ada marker siap pakai untuk ' + crEsc_(kw.kain) +
      '. Buat marker-nya di halaman Produksi (terbuka di tab baru); begitu kembali ke tab ini, daftar marker dimuat ulang sendiri.</p>' +
      crTombolMarker_("Buat marker di Produksi") + '</div>';
    return;
  }
  if (!el.dataset.ujiPasang) { el.addEventListener("click", crFormKlik_); el.addEventListener("input", crFormKetik_); el.dataset.ujiPasang = "1"; }   // v445
  if (!CR.baris.length) crDrafPulih_();   // Des 2026: isian yang belum disimpan untuk PO . kain . warna ini
  crKwLabelSegarkan_();   // pilihan kain . warna LAIN yang masih punya isian diberi keterangan
  const kg = crKg_(), terkunci = crSatuanTerkunci_(), aktifUji = kg ? crUjiAktif_() : [];
  CR.kolomLot = kg && aktifUji.length > 1;
  const pilihSatuan = '<div class="cr-satuan-pilih">' + (terkunci ? '<span>Satuan roll: <b>' + (kg ? "Kg (ditimbang)" : "Yard") + '</b> <small>terkunci: kelompok ini sudah punya roll</small></span>'
    : '<span>Satuan roll:</span>' + [["yd", "Yard"], ["kg", "Kg"]].map(function (x) { return '<button type="button" class="cr-btn cr-satuan-btn' + (crSatuanKw_() === x[0] ? ' cr-satuan-aktif' : '') + '" data-satuan="' + x[0] + '" aria-pressed="' + (crSatuanKw_() === x[0]) + '">' + x[1] + '</button>'; }).join("") +
      '<small>' + (kg ? "kain timbangan: berat roll &amp; sisa dalam kg" : "panjang roll dari label (yd), sisa diukur meteran") + '</small>') + '</div>';
  if (kg && !aktifUji.length) {
    el.innerHTML = '<div class="cr-kartu cr-form">' + crJudulForm_(kw) + pilihSatuan + crUjiKartu_() + '</div>';
    if (CR.pesan) crTampilPesan_(CR.pesan.teks, CR.pesan.ok);
    return;
  }
  if (!CR.baris.length) crTambahBaris_(5);
  const kp = CR.drafKepala; CR.drafKepala = null;   // kepala draf dipakai SEKALI, saat kotaknya benar-benar digambar
  if (kp) CR.kepalaDraf = !kp.kosong;   // kepala yang sekarang tampil datang dari draf (atau baru saja dikosongkan)
  const tglLama = kp ? kp.tanggal : (crEl_("cr-tanggal") ? crEl_("cr-tanggal").value : ""), kodeLama = kp ? kp.kode : (crEl_("cr-kode") ? crEl_("cr-kode").value : "");
  const catLama = kp ? kp.catatan : (crEl_("cr-catatan") ? crEl_("cr-catatan").value : "");
  el.innerHTML = '<div class="cr-kartu cr-form">' + crJudulForm_(kw) + pilihSatuan + (kg ? crUjiKartu_() : '') +
    '<div class="cr-baris"><label class="cr-f cr-f-tgl">Tanggal potong<input id="cr-tanggal" type="date"/></label>' +
    '<label class="cr-f cr-f-kode">Kode kain (semua baris)<input id="cr-kode" type="text" autocomplete="off" placeholder="opsional"/></label>' +
    '<label class="cr-f cr-f-catatan">Catatan (semua baris)<input id="cr-catatan" type="text" autocomplete="off" maxlength="200" placeholder="opsional"/></label></div>' +
    crDrafBilahHtml_() + crCaraHtml_(kg) +
    '<datalist id="cr-daftar-roll">' + crRollTerbuka_().map(function (r) { return '<option value="' + crEsc_(r.noRoll) + '"></option>'; }).join("") + '<option value="End cut"></option></datalist>' +
    '<div class="cr-gulir"><table class="cr-tabel cr-isian"><thead><tr><th class="num">#</th><th>Tanggal</th><th>No roll</th><th>' + (kg ? "Berat (kg)" : "Panjang (yd)") + '</th>' + (CR.kolomLot ? '<th>Lot</th>' : '') +
      '<th>Marker</th><th>Lapis</th><th>' + (kg ? "Sisa (kg)" : "Sisa (m)") + '</th><th>Hasil</th><th></th></tr></thead>' +
    '<tbody id="cr-isian-body">' + CR.baris.map(function (b, i) { return crBarisHtml_(b, i, marker); }).join("") + '</tbody></table></div>' +
    '<div class="cr-ringkas" id="cr-ringkas" role="status"></div>' +
    '<div class="cr-aksi"><button class="cr-btn" id="cr-tambah" type="button">+ 5 baris</button>' +
    '<button class="cr-btn" id="cr-tempel-buka" type="button">Tempel dari Excel</button>' +
    '<button class="cr-btn cr-btn-utama" id="cr-simpan" type="button">Simpan semua</button>' +
    '<div class="cr-pesan hidden" id="cr-pesan"></div></div>' +
    '<div class="cr-tempel hidden" id="cr-tempel"></div>' + crLanjutHtml_() + '</div>';
  crEl_("cr-tanggal").value = tglLama || crHariIni_();
  crEl_("cr-tanggal").addEventListener("input", function () { crDrafSimpan_(crPerbaruiTabel_()); });   // baris yang ikut berganti tanggal
  crEl_("cr-kode").value = kodeLama;
  crEl_("cr-catatan").value = catLama;
  ["cr-kode", "cr-catatan"].forEach(function (id) { crEl_(id).addEventListener("input", function () { crDrafSimpan_(); }); });
  const cara = el.querySelector(".cr-cara"); if (cara) cara.addEventListener("toggle", function () { CR.caraBuka = cara.open; });
  const buang = crEl_("cr-draf-buang"); if (buang) buang.addEventListener("click", crDrafBuang_);
  const segar = crEl_("cr-draf-segar"); if (segar) segar.addEventListener("click", crDrafSegarkan_);
  const body = crEl_("cr-isian-body");
  body.addEventListener("input", crUbahSel_);
  body.addEventListener("change", crUbahSel_);
  body.addEventListener("keydown", crEnterTurun_);
  body.addEventListener("click", function (ev) {
    const t = ev.target.closest ? ev.target.closest("[data-hapus]") : null; if (!t || CR.menyimpan) return;
    CR.baris = CR.baris.filter(function (b) { return String(b.uid) !== t.getAttribute("data-hapus"); });
    if (!CR.baris.length) crTambahBaris_(1);
    crRenderForm_(); crDrafSimpan_();
  });
  crEl_("cr-tambah").addEventListener("click", function () { if (CR.menyimpan) return; crTambahBaris_(5); crRenderForm_(); });
  crEl_("cr-tempel-buka").addEventListener("click", crTempelBuka_);
  crEl_("cr-simpan").addEventListener("click", crSimpanSemua);
  if (CR.pesan) crTampilPesan_(CR.pesan.teks, CR.pesan.ok);
  crPerbaruiTabel_();
  // Tab terkunci (CR.drafLain): semua isian & tombol tabel MATI -- lihat crDrafDariTabLain_. Sesudah crPerbaruiTabel_, yang menyetel tombol.
  if (CR.drafLain) el.querySelectorAll("#cr-isian-body input, #cr-isian-body select, #cr-isian-body button, #cr-tambah, #cr-tempel-buka, #cr-simpan, #cr-tanggal, #cr-kode, #cr-catatan, .cr-satuan-btn")
    .forEach(function (x) { x.disabled = true; });
}
function crBarisHtml_(b, i, marker) {
  const kunci = b.status === "ok" ? " disabled" : "";
  return '<tr data-uid="' + b.uid + '"><td class="num cr-nomor">' + (i + 1) + '</td>' +
    '<td><input class="cr-in cr-in-tgl" data-f="tanggal" type="date" value="' + crEsc_(b.tanggal) + '"' + kunci + '/></td>' +
    '<td><input class="cr-in cr-in-no" data-f="noRoll" list="cr-daftar-roll" type="text" autocomplete="off" value="' + crEsc_(b.noRoll) + '"' + kunci + '/></td>' +
    '<td><input class="cr-in cr-in-yd" data-f="panjang" type="text" inputmode="decimal" autocomplete="off" value="' + crEsc_(b.panjang) + '"' + kunci + '/></td>' +
    (CR.kolomLot ? '<td><select class="cr-in cr-in-lot" data-f="lot"' + kunci + '><option value="">-- lot --</option>' + crUjiAktif_().map(function (u) {
      return '<option value="' + crEsc_(u.idUji) + '"' + (u.idUji === b.lot ? " selected" : "") + '>' + crEsc_(crUjiLabel_(u)) + '</option>'; }).join("") + '</select></td>' : '') +
    '<td><select class="cr-in cr-in-marker" data-f="idMarker"' + kunci + '><option value="">-- marker --</option>' + marker.map(function (m) {
      return '<option value="' + crEsc_(m.idMarker) + '"' + (m.idMarker === b.idMarker ? " selected" : "") + '>' + crEsc_([crMarkerNama_(m, marker), crAngka_(m.panjangMarker) + " " + (m.satuanPanjang || "m"), m.pcsPerLapis + " pcs/lapis"].join(" · ")) + '</option>';
    }).join("") + '</select></td>' +
    '<td><input class="cr-in cr-in-lapis" data-f="lapis" type="text" inputmode="numeric" autocomplete="off" value="' + crEsc_(b.lapis) + '"' + kunci + '/></td>' +
    '<td><input class="cr-in cr-in-yd" data-f="sisa" type="text" inputmode="decimal" autocomplete="off" value="' + crEsc_(b.sisa) + '"' + kunci + '/></td>' +
    '<td class="cr-hasil"></td>' +
    '<td>' + (b.status === "ok" ? "" : '<button class="cr-hapus" data-hapus="' + b.uid + '" type="button" aria-label="Hapus baris ' + (i + 1) + '" title="Hapus baris">' + CR_IKON_HAPUS + '</button>') + '</td></tr>';
}
function crUbahSel_(ev) {
  const el = ev.target, f = el.getAttribute && el.getAttribute("data-f"); if (!f) return;
  const tr = el.closest("tr"), uid = tr ? tr.getAttribute("data-uid") : "";
  const b = CR.baris.filter(function (x) { return String(x.uid) === uid; })[0]; if (!b || b.status === "ok") return;
  if (CR.drafLain) { el.value = b[f]; return; }   // tab terkunci: ketikan TIDAK diterima (tidak akan masuk draf maupun terkirim)
  b[f] = el.value;
  if (f === "tanggal") b.tglMentah = "";   // dipilih orang: tempelan yang tak terbaca tidak berlaku lagi; kosong = ikut atas
  if (b.status === "gagal" || b.status === "tunda") { b.status = ""; b.pesan = ""; }   // isian berubah: sebab lama kedaluwarsa
  crDrafSimpan_(crPerbaruiTabel_());
}
/** Perbarui sel turunan (panjang terkunci, hasil, sebab, warna baris) TANPA membangun ulang kotak isian -- fokus & kursor tetap. */
function crPerbaruiTabel_() {
  const R = crResolusi_(), body = crEl_("cr-isian-body"); if (!body) return R;
  const markerSedaftar = crMarkerCocok_();
  R.forEach(function (r) {
    const tr = body.querySelector('tr[data-uid="' + r.b.uid + '"]'); if (!tr) return;
    const pj = tr.querySelector('[data-f="panjang"]'), sisa = tr.querySelector('[data-f="sisa"]'), hasil = tr.querySelector(".cr-hasil"), tg = tr.querySelector('[data-f="tanggal"]');
    // Kotak tanggal menampilkan tanggal YANG DIPAKAI (milik sendiri atau ikut atas, abu-abu); kotak yang sedang diketik tidak ditimpa.
    if (tg && !r.ok) {
      if (tg !== document.activeElement) tg.value = r.b.tglMentah ? "" : (r.b.tanggal || r.tanggal || "");
      tg.classList.toggle("cr-tgl-ikut", !!r.ikut);
    }
    const pjTerkunci = !r.ok && !r.kosong && (r.endCut || !!r.ada || r.lanjutan !== undefined);
    const kgT = crKg_();
    if (pj && !r.ok) { pj.disabled = pjTerkunci; pj.placeholder = pjTerkunci ? (r.endCut ? "-" : crAngka_(r.panjangRoll)) : (kgT ? "timbang netto" : "roll baru"); }
    const lotSel = tr.querySelector('[data-f="lot"]');
    if (lotSel && !r.ok) lotSel.disabled = !r.kosong && !r.pertamaBaru;
    if (sisa && !r.ok) { sisa.disabled = !!r.endCut; sisa.placeholder = r.endCut ? "-" : "jika habis"; }
    tr.className = r.ok ? "cr-baris-ok" : (r.b.status === "gagal" ? "cr-baris-gagal" : (r.b.status === "tunda" ? "cr-baris-tunda" : (!r.kosong && r.galat.length ? "cr-baris-salah" : "")));
    let h = "";
    if (r.ok) h = '<span class="cr-ok">' + crEsc_(r.b.hasil) + '</span>';
    else if (!r.kosong) {
      // Kode marker kembar: kotak pilih yang tertutup bisa memotong pembedanya (210 px di layar sempit) -- disebut utuh di sini.
      const bedaM = r.m ? crMarkerBeda_(r.m, markerSedaftar) : "";
      if (bedaM) h += '<span class="cr-hasil-beda">' + crEsc_(bedaM) + '</span> &#183; ';
      if (kgT && r.meter) h += '<b>' + r.pcs + ' pcs</b> &#183; ' + (r.kg !== undefined ? crAngka_(r.kg) + ' kg (' + crAngka_(crR2_(r.meter)) + ' m)' : crAngka_(crR2_(r.meter)) + ' m') +
        (r.perkiraanSisa !== undefined ? ' &#183; sisa &#8776; ' + crAngka_(r.perkiraanSisa) + ' kg' + (r.cukupLapis !== undefined ? ' (cukup &#177;' + r.cukupLapis + ' lapis lagi)' : '') : "") + (r.sisa !== undefined ? ' &#183; <b>SELESAI</b>' : "");
      else if (r.yd) h += '<b>' + r.pcs + ' pcs</b> &#183; ' + crAngka_(r.yd) + ' yd' + (r.perkiraanSisa !== undefined ? ' &#183; sisa &#8776; ' + crAngka_(r.perkiraanSisa) + ' yd (' + crAngka_(Math.round(r.perkiraanSisa * CR_YD * 100) / 100) + ' m)' : "") + (r.sisa !== undefined ? ' &#183; <b>SELESAI</b>' : "");
      if (r.awas.length) h += ' <span class="cr-awas">' + crEsc_(r.awas.join("; ")) + '</span>';
      const sebab = r.b.pesan ? [r.b.pesan] : r.galat;
      if (sebab.length) h += '<div class="cr-galat">' + crEsc_(sebab.join(" ")) + '</div>';
    }
    if (hasil) hasil.innerHTML = h;
  });
  crRingkasTulis_(R);
  if (CR.utuh && CR.utuh.buka) crUtuhPerbarui_();   // v472: roll utuh menolak nomor yang sedang diisi di tabel ini
  return R;
}
function crTampilPesan_(teks, ok) {
  if (crRupaBaru_()) { cuPesan_(teks, ok); return; }
  const el = crEl_("cr-pesan"); if (!el) return;
  el.className = "cr-pesan " + (ok ? "cr-pesan-ok" : "cr-pesan-galat"); el.textContent = teks;
}

/** Payload satu baris -- bentuknya sama dengan kiriman form satu-entri v394 (rute simpanCuttingRoll tidak berubah). */
function crPayload_(r, idRollBaru) {
  const kw = crKwAktif_(), m = r.m;
  const item = ((CR.konteks && CR.konteks.daftarItem) || []).filter(function (it) { return !m.style || crNorm_(it.style) === crNorm_(m.style); })[0] || {};
  const p = { idPurchaseOrder: CR.po, jenisKain: kw.kain, warna: kw.warna, idMarker: m.idMarker, jumlahLapis: r.lapis,
    tanggalPotong: r.tanggal || crTglBawaan_(), kodeKain: String((crEl_("cr-kode") && crEl_("cr-kode").value) || "").trim(), catatan: String((crEl_("cr-catatan") && crEl_("cr-catatan").value) || "").trim(),
    brand: m.brand || item.brand || "", artikel: m.artikel || item.artikel || "", style: m.style || item.style || "", sumber: r.endCut ? "End cut" : "Roll" };
  if (!r.endCut) {
    if (r.ada) p.idRoll = r.ada.idRoll;
    else if (r.pertamaBaru) p.rollBaru = crKg_() ? { noRoll: String(r.b.noRoll).trim(), beratKg: r.panjangRoll, idUji: r.idUji || "" } : { noRoll: String(r.b.noRoll).trim(), panjangYd: r.panjangRoll };
    else p.idRoll = idRollBaru[r.kunci];
    if (r.sisa !== undefined) { p.rollSelesai = true; p.sisa = r.sisa; p.satuanSisa = crKg_() ? "kg" : "m"; }
  }
  return p;
}

async function crSimpanSemua() {
  if (CR.menyimpan) return;
  if (CR.drafLain) { CR.pesan = { teks: CR_PESAN_TAB_LAIN, ok: false }; crTampilPesan_(CR_PESAN_TAB_LAIN, false); return; }
  if (CR.utuh && CR.utuh.menyimpan) { crTampilPesan_("Roll utuh sedang disimpan -- tunggu sampai selesai, lalu tekan Simpan semua lagi.", false); return; }   // v472: satu kiriman pada satu waktu
  const R = crPerbaruiTabel_(), kirim = R.filter(function (r) { return !r.ok && !r.kosong; });
  if (!kirim.length) { crTampilPesan_("Belum ada baris yang diisi.", false); return; }
  const salah = kirim.filter(function (r) { return r.galat.length; });
  if (salah.length) {
    crTampilPesan_(salah.length + " baris belum benar (baris " + salah.map(function (r) { return r.i + 1; }).join(", ") + ") -- lihat tulisan merah di barisnya. Belum ada yang dikirim.", false);
    return;
  }
  CR.menyimpan = true; CR.pesan = null;
  const tombol = crEl_("cr-simpan"); tombol.disabled = true; tombol.textContent = "Menyimpan...";
  const idRollBaru = {};
  let ok = 0, gagal = 0, tunda = 0;
  for (let n = 0; n < kirim.length; n++) {
    const r = kirim[n], b = r.b;
    if (!r.endCut && !r.ada && !r.pertamaBaru && !idRollBaru[r.kunci]) {
      b.status = "tunda"; b.pesan = "Ditunda: baris pertama roll " + String(b.noRoll).trim() + " belum tersimpan."; tunda++; crPerbaruiTabel_(); continue;
    }
    let p = crPayload_(r, idRollBaru); const nama = CR_KUNCI + ":" + b.uid;
    // Kiriman ULANG baris yang isinya tidak diubah memakai payload ASLI-nya, bukan yang dibangun ulang dari neraca: baris pertama
    // roll baru berubah dari rollBaru menjadi idRoll begitu roll itu lahir, dan sidik yang berubah = kunci kiriman BARU = gelaran
    // kedua di roll yang sama. Yang dibandingkan sidik ISIAN (yang diketik orang), bukan payloadnya.
    const isian = crSidikIsian_(b, p), lama = (window.RJD_KUNCI_ISIAN || {})[nama];
    if (lama && lama.isian === isian && lama.sidik) { try { p = JSON.parse(lama.sidik); } catch (e) { /* sidik rusak: payload baru, kunci baru */ } }
    p.idPermintaan = typeof rjdKunciIsian_ === "function" ? rjdKunciIsian_(nama, p) : String(Date.now()) + "-" + b.uid;
    if (window.RJD_KUNCI_ISIAN && window.RJD_KUNCI_ISIAN[nama]) window.RJD_KUNCI_ISIAN[nama].isian = isian;
    // Draf ditulis SEBELUM kiriman berangkat, bersama kuncinya: halaman yang mati di tengah kiriman memulihkan baris ini sebagai
    // "mungkin sudah tercatat" dengan kunci yang sama -- bukan sebagai baris baru.
    // Sekaligus mengeluarkan baris yang BARU tersimpan dari draf (satu-satunya await di loop ini ada di bawah).
    b.mengirim = true; crDrafSimpan_();
    crTampilPesan_("Menyimpan " + (n + 1) + " dari " + kirim.length + ": " + (r.endCut ? "End cut" : "roll " + String(b.noRoll).trim()) + " ...", true);
    try {
      const d = await crKirim_("simpanCuttingRoll", { payload: p });
      b.mengirim = false;
      if (typeof rjdKunciLepas_ === "function") rjdKunciLepas_(nama);
      if (r.pertamaBaru && d.idRoll) idRollBaru[r.kunci] = d.idRoll;
      b.status = "ok"; b.pesan = ""; b.tanggal = p.tanggalPotong;   // tersimpan: tanggalnya beku, tidak ikut perubahan di atasnya
      b.hasil = (d.sudahTercatat ? "sudah tercatat sebelumnya " : "") + (d.idGelaran || "") + (d.totalPotongan !== undefined ? " · " + d.totalPotongan + " pcs" : "") +
        (d.kainTerpakaiKg !== undefined ? " · " + crAngka_(d.kainTerpakaiKg) + " kg" : (d.kainTerpakaiYd !== undefined ? " · " + crAngka_(d.kainTerpakaiYd) + " yd" : "")) + (d.rollSelesai ? " · roll selesai" + (d.sisa !== undefined && d.sisa !== null ? ", sisa " + crAngka_(d.sisa) + " " + (d.satuanSisa || "m") : "") : "") + (d.peringatan ? " -- PERHATIAN: " + d.peringatan : "");
      ok++;
    } catch (e) {
      b.mengirim = false;
      if (!e.jaringan && typeof rjdKunciLepas_ === "function") rjdKunciLepas_(nama);
      b.status = "gagal";
      b.pesan = e.jaringan ? "Jawaban server tidak sampai -- baris ini MUNGKIN sudah tercatat. Simpan lagi TANPA mengubahnya: server mengenali kiriman yang sama." : "Tidak tersimpan: " + e.message;
      gagal++;
    }
    crPerbaruiTabel_();
  }
  CR.menyimpan = false; tombol.disabled = false; tombol.textContent = "Simpan semua";
  if (!gagal && !tunda) {
    CR.baris = []; CR.pesan = { teks: ok + " baris tersimpan.", ok: true };
    const ct = crEl_("cr-catatan"); if (ct) ct.value = "";   // catatan milik simpanan yang baru selesai
  } else {
    CR.pesan = { teks: ok + " tersimpan, " + gagal + " gagal" + (tunda ? ", " + tunda + " ditunda" : "") + ". Baris yang tersimpan dikunci hijau; tekan Simpan semua lagi untuk mengirim sisanya saja.", ok: false };
  }
  crTampilPesan_(CR.pesan.teks, CR.pesan.ok);
  crDrafSimpan_();   // yang tersimpan keluar dari draf; yang gagal / ditunda tetap di sana
  if (ok) crMuatPO_(false); else crRenderForm_();
}

// ---------- Tabel isian (Des 2026): ringkasan, Enter, draf, cara mencatat, tautan Produksi ----------
/* Tong sampah, bukan silang: di dalam tabel silang lebih sering dibaca "tutup" daripada "hapus" (nisan SP_IKON_HAPUS di
 * simpro-spk.js). aria-label tetap di tombolnya. */
const CR_IKON_HAPUS = '<svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M2.6 4.3h10.8"/><path d="M6.4 4.3V3.1a1 1 0 0 1 1-1h1.2a1 1 0 0 1 1 1v1.2"/><path d="M4.1 4.3l.6 8.3a1.3 1.3 0 0 0 1.3 1.2h4a1.3 1.3 0 0 0 1.3-1.2l.6-8.3"/><path d="M6.7 6.9v4.6M9.3 6.9v4.6"/></svg>';

/** Ringkasan SEBELUM simpan: apa yang akan dikirim tombol Simpan semua. Dihitung dari crResolusi_ yang sama dengan pengirimnya,
 *  jadi angka di sini = yang benar-benar dikirim. Baris yang belum benar TIDAK ikut dijumlah, dan disebut nomornya. */
function crRingkasTulis_(R) {
  const el = crEl_("cr-ringkas"); if (!el) return;
  const kg = crKg_(), isi = R.filter(function (r) { return !r.ok && !r.kosong; });
  if (!isi.length) { el.innerHTML = '<span class="cr-ringkas-sepi">Belum ada baris yang diisi.</span>'; return; }
  const salah = isi.filter(function (r) { return r.galat.length; }), siap = isi.filter(function (r) { return !r.galat.length; });
  const roll = {}, selesai = {}, perSize = {};
  let pcs = 0, pakai = 0, meter = 0, endCut = 0;
  siap.forEach(function (r) {
    pcs += r.pcs || 0; pakai += (kg ? r.kg : r.yd) || 0; meter += r.meter || 0;
    if (r.endCut) endCut++; else { roll[r.kunci] = true; if (r.sisa !== undefined) selesai[r.kunci] = true; }
    const ss = (r.m && r.m.susunanSize) || {};
    Object.keys(ss).forEach(function (z) { const n = (Number(ss[z]) || 0) * (r.lapis || 0); if (n) perSize[z] = (perSize[z] || 0) + n; });
  });
  const nRoll = Object.keys(roll).length, nSelesai = Object.keys(selesai).length, sz = crSizeKolom_(perSize);
  let h = "";
  if (siap.length) {
    h += '<div class="cr-ringkas-baris"><span><b>' + siap.length + ' baris</b> siap disimpan</span>' +
      (nRoll ? '<span>' + nRoll + ' roll' + (nSelesai ? ' (' + nSelesai + ' selesai)' : '') + '</span>' : '') +
      (endCut ? '<span>' + endCut + ' End cut</span>' : '') +
      '<span><b>' + pcs + ' pcs</b></span>' +
      '<span>' + crAngka_(crR2_(pakai)) + (kg ? ' kg' : ' yd') + ' <small>(' + crAngka_(crR2_(meter)) + ' m)</small></span></div>';
    if (sz.length > 1) h += '<div class="cr-ringkas-size">' + sz.map(function (z) { return crEsc_(z) + ' <b>' + perSize[z] + '</b>'; }).join(' &#183; ') + '</div>';
  }
  if (salah.length) h += '<div class="cr-ringkas-salah">' + salah.length + ' baris belum benar (baris ' + salah.map(function (r) { return r.i + 1; }).join(", ") +
    ') &#8212; Simpan semua tidak mengirim apa pun sampai dibetulkan.</div>';
  h += '<div class="cr-ringkas-ket">' + (CR.drafGagal ? 'Belum dikirim ke server.' : 'Belum dikirim ke server. Isian ini diingat di perangkat ini sampai tersimpan.') + '</div>';
  el.innerHTML = h;
}

/** Enter di Panjang / Lapis / Sisa = baris ini selesai, lanjut ke No roll baris berikutnya (baris terakhir: tambah satu baris,
 *  marker ikut baris ini). No roll sendiri tidak ikut: kotaknya punya daftar pilihan, dan Enter di sana memilih dari daftar itu. */
function crEnterTurun_(ev) {
  if (ev.key !== "Enter" || ev.isComposing || CR.menyimpan) return;
  const el = ev.target, f = el && el.getAttribute ? el.getAttribute("data-f") : null;
  if (["panjang", "lapis", "sisa"].indexOf(f) === -1) return;
  ev.preventDefault();
  const tr = el.closest("tr"), uid = tr ? tr.getAttribute("data-uid") : "";
  const i = CR.baris.map(function (b) { return String(b.uid); }).indexOf(uid); if (i === -1) return;
  if (i === CR.baris.length - 1) { crTambahBaris_(1); crRenderForm_(); }
  const tuju = document.querySelector('#cr-isian-body tr[data-uid="' + CR.baris[i + 1].uid + '"] [data-f="noRoll"]');
  if (tuju && !tuju.disabled) { tuju.focus(); if (tuju.select) tuju.select(); }
}

/* ---------- draf isian ----------
 * Isian tabel yang BELUM disimpan diingat di perangkat (localStorage) per PO . kain . warna: tab tertutup, halaman dimuat ulang,
 * atau pindah ke kain . warna lain tidak lagi membuangnya. Yang diingat hanya baris yang belum tersimpan dan tidak kosong, plus
 * Tanggal potong, Kode kain, Catatan. Tidak ada yang dikirim ke server sebelum Simpan semua. Draf dibuang sendiri sesudah 14 hari.
 * Tanggal baris yang "ikut atas" disimpan sebagai tanggal JADINYA kalau rantainya putus oleh baris yang tidak ikut draf (baris
 * tersimpan / baris kosong pemisah hari) -- kalau tidak, baris itu pindah hari saat dipulihkan.
 * Baris yang jawabannya tidak sampai ("mungkin sudah tercatat") dipulihkan DENGAN peringatannya DAN kunci kirimannya
 * (crDrafKunciBaris_): dikirim ulang tanpa diubah, server mengenalinya sebagai kiriman yang sama. */
const CR_DRAF_KUNCI = "cr_draf_v1", CR_DRAF_UMUR_HARI = 14;
function crDrafBaca_() { try { const d = JSON.parse(localStorage.getItem(CR_DRAF_KUNCI) || "{}"); return d && typeof d === "object" ? d : {}; } catch (e) { return {}; } }
function crDrafTulis_(d) { try { localStorage.setItem(CR_DRAF_KUNCI, JSON.stringify(d)); return true; } catch (e) { return false; } }
function crDrafId_(kw) { return CR.po + "||" + (kw || CR.kw); }
/** Tanggal / Kode / Catatan yang dipulihkan dari DRAF adalah milik draf itu. Tanpa ini kepala dibaca dari kotak yang masih
 *  tampil: tanggal lima hari lalu dan catatan kain A ikut ke kain . warna B yang tidak punya draf, atau ke tabel kosong
 *  sesudah "Buang isian ini". Kepala yang DIKETIK orang di sesi ini tetap terbawa seperti sebelumnya. */
function crKepalaLepas_() {
  if (CR.kepalaDraf || CR.drafKepala) CR.drafKepala = { tanggal: "", kode: "", catatan: "", kosong: true };
  CR.kepalaDraf = false;
}
function crDrafHapus_() { const d = crDrafBaca_(); delete d[crDrafId_()]; crDrafTulis_(d); CR.drafInfo = null; CR.drafKepala = null; crKwLabelSegarkan_(); }
function crDrafRagu_(b) { return !!b.mengirim || (b.status === "gagal" && String(b.pesan || "").indexOf("MUNGKIN") !== -1); }
/** Sidik ISIAN baris: hanya yang diketik orang (dan PO . kain . warna-nya). TIDAK memuat apa pun yang diturunkan dari neraca --
 *  idRoll vs rollBaru berganti sendiri begitu roll lahir, dan itu bukan perubahan isian. */
function crSidikIsian_(b, p) {
  const t = function (v) { return String(v === undefined || v === null ? "" : v).trim(); };
  return JSON.stringify([CR.po, CR.kw, p.tanggalPotong, t(b.noRoll), t(b.panjang), t(b.idMarker), t(b.lapis), t(b.sisa), t(b.lot), p.kodeKain, p.catatan, p.sumber]);
}
/** Kunci kiriman baris yang jawabannya tidak sampai hidup di memori halaman (rjdKunciIsian_). Tanpa ikut disimpan di draf, baris
 *  yang dipulihkan sesudah halaman dimuat ulang dikirim dengan kunci BARU -- dan kalau kiriman pertamanya ternyata sampai, server
 *  mencatat gelaran itu DUA KALI. Dengan kunci (dan sidik isian) yang sama, server menjawab "sudah tercatat". */
function crDrafKunciBaris_(b) {
  const k = (window.RJD_KUNCI_ISIAN || {})[CR_KUNCI + ":" + b.uid];
  return k && k.kunci ? { sidik: k.sidik, kunci: k.kunci, isian: k.isian || "" } : null;
}
/** Dua tab Cutting pada PO . kain . warna yang SAMA berbagi satu draf (tautan "Lanjut di Produksi" dan "Buka Cutting per roll"
 *  masing-masing membuka tab baru, jadi putarannya nyata). Tab kedua memulihkan baris yang sama; yang satu menyimpan, yang lain
 *  masih menampilkannya "belum disimpan" dan mencatatnya LAGI dengan kunci lain. Peristiwa storage hanya sampai ke tab LAIN:
 *  begitu draf PO . kain . warna yang sedang dibuka berubah di luar tab ini, tab ini TERKUNCI (CR.drafLain): berhenti menulis draf,
 *  berhenti menyimpan, isiannya dimatikan (ketikan di tab terkunci tidak masuk draf dan tidak terkirim -- menerimanya = membuangnya
 *  diam-diam), ganti satuan ditolak (ia MENGHAPUS draf, yang sekarang milik tab lain). Jalan keluarnya satu dan terlihat: bilah di
 *  atas tabel bertombol "Muat keadaan terakhir" (crDrafSegarkan_); pindah kain . warna / PO dan muat ulang halaman juga membukanya. */
const CR_PESAN_TAB_LAIN = "Isian PO ini (kain \u00b7 warna yang sama) baru saja diubah atau disimpan di TAB LAIN. Supaya tidak tercatat dua kali, " +
  "tab ini berhenti menyimpan -- tekan Muat keadaan terakhir di atas tabel.";
function crDrafSegarkan_() {
  if (CR.menyimpan) return;
  CR.drafLain = false; CR.drafGagal = false; CR.baris = []; CR.pesan = null; crKepalaLepas_(); crRenderForm_();   // tabel kosong -> crDrafPulih_ membaca draf terakhirnya
}
function crDrafDariTabLain_(ev) {
  if (!ev || ev.key !== CR_DRAF_KUNCI || !CR.po || !CR.kw || CR.drafLain) return;
  let lama = {}, baru = {};
  try { lama = JSON.parse(ev.oldValue || "{}") || {}; baru = JSON.parse(ev.newValue || "{}") || {}; } catch (e) { return; }
  const id = crDrafId_();
  if (JSON.stringify(lama[id] || null) === JSON.stringify(baru[id] || null)) return;   // tab lain mengubah PO / kain . warna LAIN
  CR.drafLain = true; CR.drafGagal = true; CR.pesan = { teks: CR_PESAN_TAB_LAIN, ok: false };
  // Digambar ulang: bilah kunci tampil di atas tabel, isian mati, ringkasan berhenti menjanjikan "diingat di perangkat ini".
  // Di tengah Simpan semua tidak digambar -- ujung simpan menggambarnya sendiri.
  if (!CR.menyimpan && crEl_("cr-isian-body")) crRenderForm_();
}
function crDrafSimpan_(R) {
  if (!CR.po || !CR.kw || !crEl_("cr-isian-body")) return;
  if (CR.drafLain) return;   // draf ini sekarang milik tab lain -- menulisnya dari sini menghidupkan lagi baris yang sudah disimpan di sana
  R = R || crResolusi_();
  const baris = []; let rantai = crTglBawaan_();
  R.forEach(function (r) {
    const b = r.b; if (b.status === "ok" || crBarisKosong_(b)) return;
    let tgl = b.tanggal || "";
    if (!b.tglMentah) { if (!tgl && r.tanggal && r.tanggal !== rantai) tgl = r.tanggal; rantai = r.tanggal || rantai; }
    baris.push({ tanggal: tgl, tglMentah: b.tglMentah || "", noRoll: b.noRoll, panjang: b.panjang, idMarker: b.idMarker, lapis: b.lapis, sisa: b.sisa, lot: b.lot,
      ragu: crDrafRagu_(b), k: crDrafRagu_(b) ? crDrafKunciBaris_(b) : null });
  });
  const d = crDrafBaca_(), id = crDrafId_();
  if (baris.length) d[id] = { t: Date.now(), satuan: crSatuanKw_(), tanggal: crTglBawaan_(), kode: String((crEl_("cr-kode") && crEl_("cr-kode").value) || ""),
    catatan: String((crEl_("cr-catatan") && crEl_("cr-catatan").value) || ""), baris: baris };
  else delete d[id];
  CR.drafGagal = !crDrafTulis_(d);
  crKwLabelSegarkan_();
}
/** Dipanggil crRenderForm_ saat tabel kosong. Mengisi CR.baris dari draf PO . kain . warna ini (kalau ada) dan menaruh kepala
 *  drafnya di CR.drafKepala untuk dipakai saat kotak Tanggal / Kode / Catatan digambar. */
function crDrafPulih_() {
  CR.drafInfo = null;
  if (!CR.po || !CR.kw) return;
  const d = crDrafBaca_(), id = crDrafId_(), x = d[id];
  if (!x || !x.baris || !x.baris.length) return;
  if (x.satuan && x.satuan !== crSatuanKw_() && !crSatuanTerkunci_()) CR.satuanPilih[CR.kw] = x.satuan;
  if (Date.now() - Number(x.t || 0) > CR_DRAF_UMUR_HARI * 864e5 || (x.satuan && x.satuan !== crSatuanKw_())) { delete d[id]; crDrafTulis_(d); return; }
  CR.baris = x.baris.map(function (b) {
    const baru = crBarisBaru_({ tanggal: b.tanggal || "", tglMentah: b.tglMentah || "", noRoll: b.noRoll || "", panjang: b.panjang || "", idMarker: b.idMarker || "", lapis: b.lapis || "",
      sisa: b.sisa || "", lot: b.lot || "", status: b.ragu ? "gagal" : "",
      pesan: b.ragu ? "Kiriman sebelumnya tidak terjawab -- baris ini MUNGKIN sudah tercatat. Cocokkan dengan neraca di bawah; kalau belum ada, Simpan lagi TANPA mengubahnya." : "" });
    if (b.ragu && b.k && b.k.kunci) (window.RJD_KUNCI_ISIAN || (window.RJD_KUNCI_ISIAN = {}))[CR_KUNCI + ":" + baru.uid] = { sidik: b.k.sidik, kunci: b.k.kunci, isian: b.k.isian || "" };
    return baru;
  });
  CR.drafInfo = { n: x.baris.length, t: Number(x.t) || 0 };
  CR.drafKepala = { tanggal: x.tanggal || "", kode: x.kode || "", catatan: x.catatan || "" };
}
function crDrafWaktu_(t) {
  const d = new Date(t), p = function (n) { return (n < 10 ? "0" : "") + n; };
  return p(d.getDate()) + "/" + p(d.getMonth() + 1) + " pukul " + p(d.getHours()) + "." + p(d.getMinutes());
}
function crDrafBilahHtml_() {
  if (CR.drafLain) return '<div class="cr-draf cr-draf-lain" role="alert"><span><b>Tab ini berhenti menyimpan.</b> ' + crEsc_(CR_PESAN_TAB_LAIN) + '</span>' +
    '<button class="cr-btn" id="cr-draf-segar" type="button">Muat keadaan terakhir</button></div>';
  if (!CR.drafInfo) return "";
  return '<div class="cr-draf" role="status"><span><b>Isian dipulihkan:</b> ' + CR.drafInfo.n + ' baris yang belum disimpan' +
    (CR.drafInfo.t ? ' (terakhir diubah ' + crDrafWaktu_(CR.drafInfo.t) + ')' : '') + '. Periksa, lalu Simpan semua.</span>' +
    '<button class="cr-btn cr-btn-bahaya cr-draf-buang" id="cr-draf-buang" type="button">Buang isian ini</button></div>';
}
function crDrafBuang_() {
  if (CR.menyimpan || CR.drafLain || !window.confirm("Buang semua baris yang belum disimpan di tabel ini?")) return;   // terkunci: draf itu milik tab lain
  crDrafHapus_(); crKepalaLepas_(); CR.baris = []; CR.pesan = null; crRenderForm_();
}
/** Pilihan kain . warna LAIN yang masih punya isian belum disimpan diberi keterangan -- supaya tidak terlupa sesudah pindah. */
function crDrafLabel_(k) {
  if (k === CR.kw) return "";
  const x = crDrafBaca_()[crDrafId_(k)];
  return x && x.baris && x.baris.length ? " — " + x.baris.length + " baris belum disimpan" : "";
}
function crKwLabelSegarkan_() {
  const s = crEl_("cr-kw"); if (!s) return;
  (CR.kwDaftar || []).forEach(function (x) {
    const o = Array.prototype.filter.call(s.options, function (o) { return o.value === x.k; })[0];
    if (o) o.textContent = x.kain + " · " + x.warna + crDrafLabel_(x.k);
  });
}
/** Pindah PO / kain . warna: isian tabel gelaran aman (draf). Yang masih bisa hilang hanya isian kartu roll utuh -- itu yang ditanya. */
function crPindahAman_() {
  return !crUtuhAdaIsian_() || window.confirm("Isian ROLL UTUH yang belum disimpan akan dibuang (isian tabel gelaran tetap diingat di perangkat ini). Lanjut?");
}

/** Petunjuk dilipat (pola "Cara mencatat Gelaran" di Produksi): tabelnya naik ke atas layar, petunjuknya satu ketukan. */
function crCaraHtml_(kg) {
  const butir = kg ? [
    "<b>Satu baris</b> = satu marker &#215; lapis dari satu roll.",
    "<b>Roll dipakai lebih dari satu marker?</b> Tulis beberapa baris dengan No roll yang sama. Berat netto (kg, tanpa plastik / kertas) cukup di baris pertamanya.",
    "<b>Sisa ditimbang (kg)</b> diisi di baris terakhir roll itu, saat rollnya habis. Tulis 0 kalau tidak bersisa.",
    "<b>Gelaran dari kumpulan sisa:</b> ketik <b>End cut</b> di No roll.",
    "<b>Pemakaian</b> dihitung dari marker &#215; lapis &#215; gramasi lot" + (CR.kolomLot ? "; kelompok ini punya beberapa lot, jadi pilih lot di baris pertama tiap roll baru." : "."),
    "<b>Tanggal abu-abu</b> = ikut baris di atasnya. Ganti di baris pertama tiap hari; kosongkan untuk kembali ikut.",
    "<b>Enter</b> di Berat, Lapis, atau Sisa = lanjut ke baris berikutnya."
  ] : [
    "<b>Satu baris</b> = satu marker &#215; lapis dari satu roll.",
    "<b>Roll dipakai lebih dari satu marker?</b> Tulis beberapa baris dengan No roll yang sama. Panjang roll cukup di baris pertamanya.",
    "<b>Sisa dalam METER</b> (hasil meteran) diisi di baris terakhir roll itu, saat rollnya habis. Tulis 0 kalau tidak bersisa.",
    "<b>Gelaran dari kumpulan sisa:</b> ketik <b>End cut</b> di No roll.",
    "<b>Tanggal abu-abu</b> = ikut baris di atasnya. Ganti di baris pertama tiap hari; kosongkan untuk kembali ikut.",
    "<b>Enter</b> di Panjang, Lapis, atau Sisa = lanjut ke baris berikutnya."
  ];
  return '<details class="cr-cara"' + (CR.caraBuka ? ' open' : '') + '><summary>Cara mencatat</summary><ul>' +
    butir.map(function (t) { return '<li>' + t + '</li>'; }).join("") + '</ul></details>';
}

/** Yang TIDAK dicatat di halaman ini tetap satu ketukan: Hasil Potong (langkah sesudah menggelar) dan Re-cut / Panel klien
 *  (gelaran yang tidak terhubung roll). Tab baru, PO yang sama -- pola tombol "Buat / ubah marker" (v474).
 *  Ketiga tab (marker, cutting, gelar) ada di daftar putih SP_TAUTAN_TAB simpro-spk.js -- tab lain mendarat biasa di Orderan. */
function crTautanProduksi_(tab) { return "/p/produksi.html?po=" + encodeURIComponent(CR.po) + "&tab=" + tab; }
function crLanjutHtml_() {
  return '<p class="cr-lanjut"><span>Lanjut di Produksi (tab baru):</span>' +
    '<a href="' + crEsc_(crTautanProduksi_("cutting")) + '" target="_blank" rel="noopener">Hasil Potong &#8599;</a>' +
    '<a href="' + crEsc_(crTautanProduksi_("gelar")) + '" target="_blank" rel="noopener">Re-cut / Panel klien &#8599;</a></p>';
}

/** PO yang dibawa tautan (?po=...), mis. dari tombol "Buka Cutting per roll" di tab Gelaran halaman Produksi. Kosong = tidak ada. */
function crPoDariTautan_() {
  try { return String(new URLSearchParams(window.location.search).get("po") || "").trim(); } catch (e) { return ""; }
}

// ---------- tempel dari Excel ----------
/* Kolom ditebak dari baris JUDUL kalau ada (lembar tim: "RASIO", "BAHAN KIRIM PER-ROLL", "JUMLAH LAYER", "SISA BAHAN"),
 * kalau tidak dari urutan; tebakannya selalu bisa diubah sebelum dimasukkan. Nomor roll TIDAK dikarang kalau kolomnya
 * tidak ada: keputusan Femri, nomor = tulisan di label roll -- barisnya merah sampai diketik. Rasio dicocokkan ke kode
 * marker ("1" -> "Rasio 1 - ..."); yang tidak cocok TEPAT SATU marker dibiarkan kosong (dipilih orang), tidak ditebak. */
const CR_PETA_KOLOM = [["", "(abaikan)"], ["tanggal", "Tanggal"], ["noRoll", "No roll"], ["panjang", "Panjang (yd)"], ["rasio", "Rasio / marker"], ["lapis", "Lapis"], ["sisa", "Sisa (m)"], ["sisaYd", "Sisa (yd, dikonversi ke m)"],
  ["berat", "Berat (kg)"], ["sisaKg", "Sisa (kg)"], ["lot", "Lot"]];
/** v445: kolom yang ditawarkan per satuan kelompok -- yard tidak menawarkan berat/lot, kg tidak menawarkan panjang/sisa meter. */
function crPetaKolom_() { const kg = crKg_(); return CR_PETA_KOLOM.filter(function (k) { return kg ? ["panjang", "sisa", "sisaYd"].indexOf(k[0]) === -1 : ["berat", "sisaKg", "lot"].indexOf(k[0]) === -1; }); }
function crTempelBuka_() {
  const el = crEl_("cr-tempel"); if (!el) return;
  el.classList.remove("hidden");
  el.innerHTML = '<p class="cr-info">Salin baris dari Excel / Google Sheets (boleh beserta baris judulnya), tempel di sini, lalu tekan Baca.</p>' +
    '<textarea id="cr-tempel-teks" rows="6" spellcheck="false"></textarea>' +
    '<div class="cr-aksi"><button class="cr-btn" id="cr-tempel-baca" type="button">Baca</button><button class="cr-btn" id="cr-tempel-tutup" type="button">Tutup</button></div>' +
    '<div id="cr-tempel-peta"></div>';
  crEl_("cr-tempel-baca").addEventListener("click", crTempelBaca_);
  crEl_("cr-tempel-tutup").addEventListener("click", function () { el.classList.add("hidden"); el.innerHTML = ""; });
  crEl_("cr-tempel-teks").focus();
}
function crTempelUrai_(teks) {
  const baris = String(teks || "").split(/\r?\n/).map(function (l) { return l.indexOf("\t") !== -1 ? l.split("\t") : l.split(";"); })
    .map(function (c) { return c.map(function (x) { return String(x).trim(); }); })
    .filter(function (c) { return c.some(function (x) { return x; }) && !/^total/i.test(c.filter(function (x) { return x; })[0] || ""); });
  if (!baris.length) return { judul: null, data: [], kolom: 0 };
  const huruf = function (x) { return /[a-z]{3,}/i.test(x) && !crEndCut_(x) && isNaN(crParse_(x)); };
  const judul = baris[0].filter(huruf).length >= Math.max(1, Math.ceil(baris[0].filter(function (x) { return x; }).length / 2)) ? baris[0] : null;
  const data = judul ? baris.slice(1) : baris;
  return { judul: judul, data: data, kolom: Math.max.apply(null, baris.map(function (c) { return c.length; })) };
}
/** Kolom berisi TANGGAL menurut isinya (v401): tiap sel terisi terbaca tanggal DAN bertanda "/" "-" atau nama bulan --
 *  "6.10" (panjang gelaran) juga terbaca tanggal, jadi titik saja tidak dihitung. */
function crKolomTanggal_(data, i) {
  const isi = (data || []).map(function (c) { return String(c[i] || "").trim(); }).filter(function (x) { return x; });
  return isi.length > 0 && isi.every(function (x) { return /[-/]|[a-z]{3}/i.test(x) && !!crTanggal_(x, "2000"); });
}
function crTebakKolom_(judul, i, kolom, data) {
  if (judul) {
    const t = crNorm_(judul[i]);
    if (/^(date|tanggal|tgl)\b/.test(t)) return "tanggal";
    if (/no\.? ?roll|nomor roll|^roll$/.test(t)) return "noRoll";
    if (crKg_()) {   // v445 kelompok kg: lembar tim kaos -- "BERAT", "BAHAN KIRIM PER-ROLL" (kg), "SISA", "LOT"/"SJ"
      if (/berat|\bkg\b|kirim|panjang roll/.test(t)) return "berat";
      if (/^lot\b|\bsj\b|surat jalan/.test(t)) return "lot";
      if (/rasio|marker/.test(t)) return "rasio";
      if (/(layer|lapis)/.test(t) && !/qty|per ?layer|per ?lapis/.test(t)) return "lapis";
      if (/sisa/.test(t) && !/akhir/.test(t)) return "sisaKg";
      return crKolomTanggal_(data, i) ? "tanggal" : "";
    }
    const meter = /\(m\)|meter/.test(t);   // lembar MANSL: "BAHAN KIRIM (m)", "SISA BAHAN (m)" = kolom input meteran
    if (/kirim|panjang roll/.test(t)) return meter ? "" : "panjang";
    if (/rasio|marker/.test(t)) return "rasio";
    if (/(layer|lapis)/.test(t) && !/qty|per ?layer|per ?lapis/.test(t)) return "lapis";
    if (/sisa/.test(t) && !/akhir/.test(t)) return meter ? "sisa" : "sisaYd";
    return crKolomTanggal_(data, i) ? "tanggal" : "";
  }
  // Tanpa judul: kolom tanggal (dikenali dari isinya) dilewati, sisanya urutan bawaan.
  let tgl = -1;
  for (let k = 0; k < kolom; k++) if (crKolomTanggal_(data, k)) { tgl = k; break; }
  if (i === tgl) return "tanggal";
  const j = tgl !== -1 && i > tgl ? i - 1 : i, n = tgl !== -1 ? kolom - 1 : kolom;
  const urut = crKg_() ? (n === 4 ? ["noRoll", "berat", "lapis", "sisaKg"] : ["noRoll", "berat", "rasio", "lapis", "sisaKg"]) : (n === 4 ? ["noRoll", "panjang", "lapis", "sisa"] : ["noRoll", "panjang", "rasio", "lapis", "sisa"]);
  return urut[j] || "";
}
function crTempelBaca_() {
  const u = crTempelUrai_(crEl_("cr-tempel-teks").value), el = crEl_("cr-tempel-peta");
  CR.tempel = u;
  if (!u.data.length) { el.innerHTML = '<p class="cr-galat">Tidak ada baris data yang terbaca.</p>'; return; }
  const marker = crMarkerCocok_();
  let h = '<p class="cr-info">' + u.data.length + ' baris terbaca' + (u.judul ? " (baris judul dilewati)" : "") + '. Periksa arti tiap kolom:</p><div class="cr-tempel-kolom">';
  for (let i = 0; i < u.kolom; i++) {
    const tebak = crTebakKolom_(u.judul, i, u.kolom, u.data);
    h += '<label class="cr-f">' + crEsc_(u.judul ? (u.judul[i] || "Kolom " + (i + 1)) : "Kolom " + (i + 1)) +
      '<select data-kolom="' + i + '">' + crPetaKolom_().map(function (k) { return '<option value="' + k[0] + '"' + (k[0] === tebak ? " selected" : "") + '>' + k[1] + '</option>'; }).join("") + '</select>' +
      '<small>' + crEsc_(u.data.slice(0, 3).map(function (c) { return c[i] || "-"; }).join(" · ")) + '</small></label>';
  }
  h += '</div><label class="cr-f cr-f-marker">Marker untuk baris tanpa rasio<select id="cr-tempel-marker">' +
    marker.map(function (m) { return '<option value="' + crEsc_(m.idMarker) + '">' + crEsc_(crMarkerNama_(m, marker)) + '</option>'; }).join("") + '</select></label>' +
    '<div class="cr-aksi"><button class="cr-btn cr-btn-utama" id="cr-tempel-masuk" type="button">Masukkan ' + u.data.length + ' baris ke tabel</button></div>';
  el.innerHTML = h;
  crEl_("cr-tempel-masuk").addEventListener("click", crTempelMasukkan_);
}
function crCocokRasio_(teks, marker) {
  const t = crNorm_(teks); if (!t) return "";
  const cocok = marker.filter(function (m) {
    const k = crNorm_(m.kodeMarker || "");
    if (k === t) return true;
    if (/^\d+$/.test(t)) return new RegExp("^rasio\\s*" + t + "(\\D|$)").test(k);
    return k.indexOf(t + " ") === 0;
  });
  return cocok.length === 1 ? cocok[0].idMarker : "";
}
function crTempelMasukkan_() {
  const u = CR.tempel; if (!u || !u.data.length) return;
  const peta = {};
  Array.prototype.forEach.call(document.querySelectorAll("#cr-tempel-peta select[data-kolom]"), function (s) { if (s.value) peta[s.value] = Number(s.getAttribute("data-kolom")); });
  const marker = crMarkerCocok_(), bawaan = crEl_("cr-tempel-marker") ? crEl_("cr-tempel-marker").value : "";
  const ambil = function (c, k) { return peta[k] === undefined ? "" : (c[peta[k]] || ""); };
  const tahun = crTglBawaan_().slice(0, 4);
  let tglBawa = "";   // baris yang isinya CUMA tanggal (pemisah hari di lembar) menurunkan tanggalnya ke baris data berikutnya
  const baru = u.data.map(function (c) {
    const mentah = String(ambil(c, "tanggal")).trim(), iso = crTanggal_(mentah, tahun);
    // Sisa: kolom meter dipakai apa adanya; hanya kalau yang ada cuma kolom yard, ia dikonversi (2 desimal, koma).
    let sisa = ambil(c, "sisa");
    if (peta.sisa === undefined && peta.sisaYd !== undefined) {
      const v = crParse_(ambil(c, "sisaYd"));
      sisa = isNaN(v) ? ambil(c, "sisaYd") : String(Math.round(v * CR_YD * 100) / 100).replace(".", ",");
    }
    if (crKg_()) {   // v445: kolom berat & sisa kg masuk ke medan baris yang sama (panjang/sisa dibaca kg di kelompok kg); lot dicocokkan ke teks Lot uji
      const lotT = crNorm_(ambil(c, "lot")), u = lotT ? crUjiAktif_().filter(function (x) { return crNorm_(x.lot) === lotT; })[0] : null;
      return crBarisBaru_({ noRoll: ambil(c, "noRoll"), panjang: ambil(c, "berat"), lapis: ambil(c, "lapis"), sisa: ambil(c, "sisaKg"), lot: u ? u.idUji : "",
        tanggal: iso || "", tglMentah: iso === null ? mentah : "", idMarker: peta.rasio === undefined ? bawaan : crCocokRasio_(ambil(c, "rasio"), marker) });
    }
    return crBarisBaru_({ noRoll: ambil(c, "noRoll"), panjang: ambil(c, "panjang"), lapis: ambil(c, "lapis"), sisa: sisa,
      tanggal: iso || "", tglMentah: iso === null ? mentah : "",
      idMarker: peta.rasio === undefined ? bawaan : crCocokRasio_(ambil(c, "rasio"), marker) });
  }).filter(function (b) {
    if (crBarisKosong_(b)) { if (b.tanggal) tglBawa = b.tanggal; return false; }
    if (!b.tanggal && !b.tglMentah && tglBawa) b.tanggal = tglBawa;
    tglBawa = "";
    return true;
  });
  CR.baris = CR.baris.filter(function (b) { return b.status === "ok" || !crBarisKosong_(b); }).concat(baru);
  CR.tempel = null;
  CR.pesan = { teks: baru.length + " baris dari Excel masuk tabel -- periksa (baris merah belum lengkap), lalu Simpan semua.", ok: true };
  crRenderForm_(); crDrafSimpan_();
}

// ---------- laporan per roll ----------
/** Kolom size neraca (v400): hanya size yang ADA hasilnya di kelompok itu, urut size PO (getMarkerPO) lalu urutan baku. */
function crSizeKolom_(perSize) {
  const urut = ((CR.konteks && CR.konteks.sizeTersedia) || []).concat(LP_SIZE_ORDER_DIKENAL, ["All Size"]);
  const pos = function (z) { const i = urut.indexOf(z); return i === -1 ? 999 : i; };
  return Object.keys(perSize || {}).filter(function (z) { return perSize[z]; }).sort(function (a, b) { return pos(a) - pos(b) || a.localeCompare(b); });
}
/* ---------- UKUR SISA AKHIR sesudah End cut (opsi 2 Femri, 5 Nov 2026; butuh gs >= @444) ----------
 * "Sisa potongan" di ringkasan adalah HITUNGAN (sisa roll selesai - End cut); klien MANSL 288 membacanya sebagai kain utuh. Di sini
 * yang benar-benar tersisa diukur per WUJUD -- potongan >= 1 yd dihitung & diukur panjangnya, potongan kecil & perca ditimbang --
 * beserta tujuannya, lewat rute simpanUkurSisaCutting (cutting-roll.js, SD Ukur Sisa Kain). Angka hitungan TIDAK diganti: keduanya
 * tampil berdampingan dan selisihnya disebut, supaya ukuran yang meleset (lebih panjang dari hitungan) langsung terlihat.
 * g.ukurSisa (server, pengukuran TERBARU per kain . warna): { idUkur, tanggal, oleh, catatan, baris: [{ wujud, potong, panjang, berat, tujuan }] }
 * panjang dalam yard (neraca halaman ini yard), berat kg. Daftar wujud & tujuan SAMA PERSIS dengan WUJUD_UKUR_SISA / TUJUAN_UKUR_SISA
 * di server -- wujud lain ditolak di sana. Blok ditaruh di bawah kotak ringkasan, bukan di bawah tabel roll (MANSL 288: 48 roll). */
const CR_UKUR_WUJUD = [
  { wujud: "Potongan ≥ 1 yd", ukur: "panjang", ket: "hitung jumlahnya, ukur panjang totalnya" },
  { wujud: "Potongan kecil & perca", ukur: "berat", ket: "timbang semuanya" }
];
const CR_UKUR_TUJUAN = ["Dikembalikan ke klien", "Disimpan di gudang", "Dibuang", "Belum ditentukan"];
/** v445: kelompok kg -> SEMUA wujud ditimbang (spec D10; server menolak panjang di kelompok kg). */
function crUkurWujud_(kg) { return kg ? CR_UKUR_WUJUD.map(function (w) { return { wujud: w.wujud, ukur: "berat", ket: "timbang semuanya" }; }) : CR_UKUR_WUJUD; }
function crUkurKgKunci_(k) { const g = crUkurSisaGrup_(k); return !!(g && g.satuan === "kg"); }
function crUkurSisaAda_(v) { return v !== null && v !== undefined && v !== "" && !isNaN(Number(v)); }
function crUkurSisaJumlah_(baris) {
  const j = { panjang: 0, berat: 0, potong: 0, adaPj: false, adaKg: false };
  (baris || []).forEach(function (b) {
    if (crUkurSisaAda_(b.panjang)) { j.panjang += Number(b.panjang); j.adaPj = true; }
    if (crUkurSisaAda_(b.berat)) { j.berat += Number(b.berat); j.adaKg = true; }
    if (crUkurSisaAda_(b.potong)) j.potong += Number(b.potong);
  });
  j.panjang = Math.round(j.panjang * 100) / 100; j.berat = Math.round(j.berat * 100) / 100;
  return j;
}
/** Kalimat banding hitungan vs ukur -- satu sumber untuk isian (berubah saat mengetik) dan ringkasan sesudah disimpan. */
function crUkurSisaBanding_(hitung, j, kg) {
  if (kg) {
    if (!j.adaKg) return { kelas: "", teks: "Isi hasil timbang. Sisa potongan hitungan: " + crAngka_(hitung) + " kg." };
    const sk = crR2_(hitung - j.berat);
    if (sk < -0.005) return { kelas: "cr-us-awas", teks: "Berat terukur " + crAngka_(j.berat) + " kg LEBIH dari hitungan " + crAngka_(hitung) + " kg (+" + crAngka_(-sk) + " kg). Periksa sisa per roll atau gelaran End cut sebelum menyimpan." };
    return { kelas: "", teks: "Hitungan " + crAngka_(hitung) + " kg − berat terukur " + crAngka_(j.berat) + " kg = " + crAngka_(sk) + " kg." };
  }
  if (!j.adaPj && !j.adaKg) return { kelas: "", teks: "Isi hasil ukur. Sisa potongan hitungan: " + crAngka_(hitung) + " yd." };
  const sisa = Math.round((hitung - j.panjang) * 100) / 100;
  if (sisa < -0.005) return { kelas: "cr-us-awas", teks: "Panjang terukur " + crAngka_(j.panjang) + " yd LEBIH dari hitungan " + crAngka_(hitung) +
    " yd (+" + crAngka_(-sisa) + " yd). Periksa sisa per roll atau gelaran End cut sebelum menyimpan." };
  return { kelas: "", teks: "Hitungan " + crAngka_(hitung) + " yd − panjang terukur " + crAngka_(j.panjang) + " yd = " + crAngka_(sisa) + " yd tidak diukur panjangnya" +
    (j.adaKg ? " — wujudnya potongan kecil & perca yang ditimbang " + crAngka_(j.berat) + " kg." : " — isi berat potongan kecil & perca (0 kalau memang tidak ada).") };
}
function crUkurSisaRing_(g) {
  const u = g.ukurSisa; if (!u) return "";
  const j = crUkurSisaJumlah_(u.baris);
  return '<small class="cr-us-ring">terukur ' + [j.adaPj ? crAngka_(j.panjang) + " yd" : "", j.adaKg ? crAngka_(j.berat) + " kg" : ""].filter(Boolean).join(" + ") + '</small>';
}
/** Isian -> baris angka (null = kosong, NaN = tidak terbaca). Hanya untuk banding di layar; yang dikirim teks ketikan apa adanya. */
function crUkurSisaBaca_(v, kg) {
  const angka = function (t) { return String(t || "").trim() === "" ? null : crParse_(t); };
  return crUkurWujud_(kg).map(function (w, i) {
    return { wujud: w.wujud, potong: w.ukur === "panjang" ? angka(v["potong" + i]) : null, panjang: w.ukur === "panjang" ? angka(v["panjang" + i]) : null,
      berat: w.ukur === "berat" ? angka(v["berat" + i]) : null, tujuan: v["tujuan" + i] || CR_UKUR_TUJUAN[0] };
  });
}
function crUkurSisaIsian_(g, st) {
  const kg = g.satuan === "kg", s = g.ringkasan || {}, hitung = Number(kg ? s.sisaAkhirKg : s.sisaAkhirYd) || 0, v = st.nilai || {};
  const tujuan = function (i) { return '<select data-us="tujuan" data-i="' + i + '">' + CR_UKUR_TUJUAN.map(function (t) {
    return '<option' + ((v["tujuan" + i] || CR_UKUR_TUJUAN[0]) === t ? ' selected' : '') + '>' + crEsc_(t) + '</option>'; }).join("") + '</select>'; };
  const kotak = function (f, i, lbl, mode, kelas) { return '<label class="cr-f ' + kelas + '">' + lbl + '<input type="text" inputmode="' + mode + '" data-us="' + f + '" data-i="' + i +
    '" value="' + crEsc_(v[f + i] || "") + '"/></label>'; };
  const baris = crUkurWujud_(kg).map(function (w, i) {
    return '<div class="cr-us-wujud"><div class="cr-us-nama"><b>' + crEsc_(w.wujud) + '</b><small>' + crEsc_(w.ket) + '</small></div>' +
      (w.ukur === "panjang" ? kotak("potong", i, "Potong", "numeric", "cr-us-f-potong") + kotak("panjang", i, "Panjang total (yd)", "decimal", "cr-us-f-angka")
        : kotak("berat", i, "Berat (kg)", "decimal", "cr-us-f-angka")) +
      '<label class="cr-f cr-us-f-tujuan">Tujuan' + tujuan(i) + '</label></div>';
  }).join("");
  const b = crUkurSisaBanding_(hitung, crUkurSisaJumlah_(crUkurSisaBaca_(v, kg)), kg);
  const belum = s.rollBelumSelesai ? '<p class="cr-us-ket">' + s.rollBelumSelesai + ' roll belum selesai digelar &#8212; sisanya belum termasuk.</p>' : "";
  return '<div class="cr-us cr-us-isian" data-kw="' + crEsc_(st.k) + '"><div class="cr-us-kepala"><b>Ukur sisa akhir</b> <span>semua yang tersisa sesudah End cut</span></div>' + belum +
    '<label class="cr-f cr-us-f-tgl">Tanggal ukur<input type="date" data-us="tanggal" max="' + crHariIni_() + '" value="' + crEsc_(v.tanggal || crHariIni_()) + '"/></label>' +
    baris +
    '<p class="cr-us-banding ' + b.kelas + '" data-us-banding="1">' + crEsc_(b.teks) + '</p>' +
    '<label class="cr-f cr-us-f-catatan">Catatan<input type="text" maxlength="200" data-us="catatan" placeholder="mis. perca dibuang atas persetujuan klien" value="' + crEsc_(v.catatan || "") + '"/></label>' +
    '<p class="cr-pesan hidden" data-us-pesan="1" role="status"></p>' +
    '<div class="cr-aksi"><button class="cr-btn" type="button" data-ukur-batal="1">Batal</button><button class="cr-btn cr-btn-utama" type="button" data-ukur-simpan="1">Simpan ukur sisa</button></div></div>';
}
function crUkurSisaBlok_(g) {
  const s = g.ringkasan || {}, k = crKunciKw_(g.jenisKain, g.warna);
  if (!(s.rollSelesai > 0)) return "";
  if (CR.ukurSisa && CR.ukurSisa.k === k) return crUsdBaru_(g) ? crUsdIsian_(g, CR.ukurSisa) : crUkurSisaIsian_(g, CR.ukurSisa);
  const kgU = g.satuan === "kg", hitung = Number(kgU ? s.sisaAkhirKg : s.sisaAkhirYd) || 0, u = g.ukurSisa;
  const belum = s.rollBelumSelesai ? ' <span class="cr-us-ket">' + s.rollBelumSelesai + ' roll belum selesai digelar &#8212; ukur sesudah semuanya selesai.</span>' : "";
  if (!u) return '<div class="cr-us cr-us-belum"><p><b>Sisa akhir belum diukur.</b> Sisa potongan ' + crAngka_(hitung) + (kgU ? ' kg' : ' yd') + ' di atas adalah hitungan. ' +
    'Sesudah End cut selesai, ukur yang benar-benar tersisa supaya laporan memakai angka ukur.' + belum + '</p>' +
    '<button class="cr-btn" type="button" data-ukur-sisa="' + crEsc_(k) + '">Ukur sisa akhir</button></div>';
  const j = crUkurSisaJumlah_(u.baris), b = crUsdBaru_(g) ? crUsdBanding_(hitung, j, crUsdTol_(g)) : crUkurSisaBanding_(hitung, j, kgU);
  return '<div class="cr-us cr-us-sudah"><div class="cr-us-kepala"><b>Sisa akhir terukur</b> <span>' + crEsc_(crTglTeks_(u.tanggal)) + ' &#183; ' + crEsc_(u.oleh || "-") + '</span></div>' +
    '<ul class="cr-us-daftar">' + (u.baris || []).map(function (x) {
      const ukur = [crUkurSisaAda_(x.potong) ? crAngka_(x.potong) + ' potong' : '', crUkurSisaAda_(x.panjang) ? crAngka_(x.panjang) + ' yd' : '',
        crUkurSisaAda_(x.berat) ? crAngka_(x.berat) + ' kg' : ''].filter(Boolean).join(', ');
      return '<li><b>' + crEsc_(x.wujud) + '</b>: ' + ukur + ' <span class="cr-us-tujuan">&#8594; ' + crEsc_(x.tujuan) + '</span></li>';
    }).join("") + '</ul>' +
    crUsdAsalHtml_(u) + (u.catatan ? '<p class="cr-us-ket">Catatan: ' + crEsc_(u.catatan) + '</p>' : '') +
    '<p class="cr-us-banding ' + b.kelas + '">' + crEsc_(b.teks) + '</p>' +
    '<div class="cr-aksi"><button class="cr-btn" type="button" data-ukur-sisa="' + crEsc_(k) + '">Ukur ulang</button></div></div>';
}
function crUkurSisaGrup_(k) { return ((CR.lap && CR.lap.kain) || []).filter(function (x) { return crKunciKw_(x.jenisKain, x.warna) === k; })[0] || null; }
function crUkurSisaPesan_(teks, ok) {
  const p = document.querySelector(".cr-us-isian [data-us-pesan]"); if (!p) return;
  p.className = "cr-pesan " + (ok ? "cr-pesan-ok" : "cr-pesan-galat"); p.textContent = teks;   // pola crKoreksiPesan_
}
/** Pemeriksaan layar SEBELUM kirim (server memeriksa ulang semuanya): angka terbaca, potong bulat & berpanjang, ada yang diisi, tanggal sudah lewat. */
function crUkurSisaPeriksa_(v, kg) {
  const salah = [];
  crUkurWujud_(kg).forEach(function (w, i) {
    (w.ukur === "panjang" ? ["potong", "panjang"] : ["berat"]).forEach(function (f) {
      const t = String(v[f + i] || "").trim();
      if (t && !(crParse_(t) >= 0)) salah.push(w.wujud + ": '" + t + "' bukan angka");
    });
    if (w.ukur === "panjang") {
      const pt = String(v["potong" + i] || "").trim(), pj = String(v["panjang" + i] || "").trim();
      if (pt && crParse_(pt) >= 0 && Math.floor(crParse_(pt)) !== crParse_(pt)) salah.push("jumlah potong harus bilangan bulat");
      if (pt && !pj) salah.push("panjang total " + w.wujud + " belum diisi");
    }
  });
  if (salah.length) return "Periksa isian: " + salah.join("; ") + ".";
  if (!crUkurSisaBaca_(v, kg).some(function (b) { return b.panjang !== null || b.berat !== null; })) return "Isi hasil ukur dulu -- panjang potongan atau berat perca (0 kalau memang tidak ada).";
  if ((v.tanggal || crHariIni_()) > crHariIni_()) return "Tanggal ukur belum terjadi.";
  return "";
}
async function crUkurSisaSimpan_(tombol) {
  const st = CR.ukurSisa; if (!st || st.mengirim) return;
  const g = crUkurSisaGrup_(st.k); if (!g) return;
  const kgS = g.satuan === "kg", v = st.nilai, baruS = crUsdBaru_(g), galat = baruS ? crUsdPeriksa_(v) : crUkurSisaPeriksa_(v, kgS);
  if (galat) { crUkurSisaPesan_(galat, false); return; }
  // Teks ketikan dikirim APA ADANYA ("5,5"): server membacanya dengan pembaca desimal yang sama untuk semua form (desimalWajib_).
  const p = { idPurchaseOrder: CR.po, jenisKain: g.jenisKain, warna: g.warna, tanggal: v.tanggal || crHariIni_(), catatan: String(v.catatan || "").trim(),
    baris: crUkurWujud_(kgS).map(function (w, i) {
      const t = function (f) { return String(v[f + i] || "").trim(); };
      return w.ukur === "panjang" ? { wujud: w.wujud, potong: t("potong"), panjang: t("panjang"), tujuan: v["tujuan" + i] || CR_UKUR_TUJUAN[0] }
        : { wujud: w.wujud, berat: t("berat"), tujuan: v["tujuan" + i] || CR_UKUR_TUJUAN[0] };
    }) };
  if (baruS) crUsdPayload_(p, v);   // 3 Des 2026: daftar + satuan (server memilah & menghitung) atau potong + panjang per wujud
  const nama = "ukur-sisa:" + CR.po + ":" + st.k;
  p.idPermintaan = typeof rjdKunciIsian_ === "function" ? rjdKunciIsian_(nama, p) : String(Date.now()) + "-us";
  st.mengirim = true; tombol.disabled = true; tombol.textContent = "Menyimpan...";
  crUkurSisaPesan_("Menyimpan hasil ukur...", true);
  try {
    const d = await crKirim_("simpanUkurSisaCutting", { payload: p });
    if (typeof rjdKunciLepas_ === "function") rjdKunciLepas_(nama);
    CR.ukurSisa = null;
    const teks = "Sisa akhir terukur tersimpan" + (d.sudahTercatat ? " (sudah tercatat sebelumnya)" : "") + ".";
    CR.pesan = { teks: teks, ok: true }; crTampilPesan_(teks, true);   // bertahan sesudah crMuatPO_ menggambar ulang (pola koreksi)
    crMuatPO_(false);
  } catch (e) {
    if (!e.jaringan && typeof rjdKunciLepas_ === "function") rjdKunciLepas_(nama);
    st.mengirim = false; tombol.disabled = false; tombol.textContent = "Simpan ukur sisa";
    crUkurSisaPesan_(e.jaringan ? "Jawaban server tidak sampai -- hasil ukur MUNGKIN sudah tersimpan. Simpan lagi TANPA mengubah isian: server mengenali kiriman yang sama."
      : "Tidak tersimpan: " + e.message, false);
  }
}
function crUkurSisaKlik_(e) {
  if (crUsdKlik_(e)) return;   // 3 Des 2026: tombol satuan ukur & putusan "total atau potongan"
  const t = e.target && e.target.closest ? e.target.closest("[data-ukur-sisa],[data-ukur-batal],[data-ukur-simpan]") : null; if (!t) return;
  if (t.hasAttribute("data-ukur-simpan")) { crUkurSisaSimpan_(t); return; }
  if (CR.ukurSisa && CR.ukurSisa.mengirim) return;
  if (t.hasAttribute("data-ukur-sisa")) { CR.ukurSisa = { k: t.getAttribute("data-ukur-sisa"), nilai: {}, mengirim: false }; crRenderLaporan_(); return; }
  CR.ukurSisa = null; crRenderLaporan_();
}
/** Ketikan TIDAK merender ulang (kotak yang sedang diketik tidak boleh dibongkar): nilai disimpan di CR.ukurSisa, kalimat banding diganti. */
function crUkurSisaKetik_(e) {
  const f = e.target && e.target.getAttribute ? e.target.getAttribute("data-us") : null; if (!f || !CR.ukurSisa) return;
  CR.ukurSisa.nilai[f + (e.target.getAttribute("data-i") || "")] = e.target.value;
  if (crUsdKetik_(e)) return;   // 3 Des 2026: bentuk baru (daftar potongan) punya banding & gambar ulang sendiri
  const g = crUkurSisaGrup_(CR.ukurSisa.k), wadah = e.target.closest(".cr-us-isian"), p = wadah && wadah.querySelector("[data-us-banding]"); if (!g || !p) return;
  const kgK = g.satuan === "kg", b = crUkurSisaBanding_(Number((g.ringkasan || {})[kgK ? "sisaAkhirKg" : "sisaAkhirYd"]) || 0, crUkurSisaJumlah_(crUkurSisaBaca_(CR.ukurSisa.nilai, kgK)), kgK);
  p.textContent = b.teks; p.className = "cr-us-banding " + b.kelas;
}

/* ---------- UKUR SISA dari DAFTAR POTONGAN (Femri 3 Des 2026, keputusan K1-K4) ----------
 * Asal: tabel ukur PO 261120 / MCONX A31 = 135 panjang potongan dalam METER (total 230 m). Form lama hanya menerima "berapa potong + total
 * yard" untuk potongan >= 1 yd dan BERAT saja untuk potongan kecil -- orangnya harus memilah, menjumlah dan membagi 0,9144 dengan tangan,
 * dan panjang potongan kecil tidak punya tempat (laporan klien lalu menyebut kain yang ADA sebagai terbuang saat End cut).
 * Bentuk baru: satuan ukur DIPILIH orangnya (tanpa bawaan -- salah satuan = salah 9% tanpa tanda), daftar ditempel apa adanya, layar
 * memperlihatkan hasil pilah, dan SERVER yang memilah & menghitung ulang (simpanUkurSisaCutting_: p.daftar + p.satuan). Layar hanya pratinjau.
 * HANYA dipakai bila server sudah membawa ringkasan.toleransiLebihUkurPersen (server lama mengabaikan p.satuan dan akan membaca meter sebagai
 * yard) dan kelompoknya bukan kg (kelompok kg: semua ditimbang, form lama). Selain itu form LAMA di atas dipakai tanpa perubahan.
 * Keadaan di CR.ukurSisa.nilai: satuan ("m" / "yd" / kosong), daftar (teks kotak tempel), putus ({ kunci: "total" | "potong" }), dan
 * potong0 / panjang0 / potong1 / panjang1 / berat1 / tujuan0 / tujuan1 untuk yang diketik tangan. */
const CR_USD_YD = 0.9144;   // 1 yd dalam meter = METER_PER_YARD di server; batas pilah K4 tetap 1 yd
const CR_USD_SATUAN = [{ kode: "m", nama: "meter" }, { kode: "yd", nama: "yard" }];
const CR_USD_KUNCI_SATUAN = "rjd-usd-satuan";
function crUsdTol_(g) { return Number(((g && g.ringkasan) || {}).toleransiLebihUkurPersen) || 0; }
function crUsdBaru_(g) { const t = ((g && g.ringkasan) || {}).toleransiLebihUkurPersen; return !!g && g.satuan !== "kg" && t !== undefined && t !== null; }
/** Satuan terakhir dipakai di perangkat ini -- hanya SOROTAN di tombolnya, tidak pernah jadi isian. */
function crUsdTerakhir_() { try { const t = window.localStorage.getItem(CR_USD_KUNCI_SATUAN); return t === "m" || t === "yd" ? t : ""; } catch (e) { return ""; } }
function crUsdIngat_(t) { try { window.localStorage.setItem(CR_USD_KUNCI_SATUAN, t); } catch (e) { /* penyimpanan ditolak: sorotan saja yang hilang */ } }
/** Pecah satu baris tempelan di tab / spasi / titik koma (sel spreadsheet tersalin berpemisah tab). */
function crUsdKata_(baris) {
  const k = []; let t = "";
  for (let i = 0; i <= baris.length; i++) {
    const c = i < baris.length ? baris.charCodeAt(i) : 32;
    if (c <= 32 || c === 59 || c === 160) { if (t) k.push(t); t = ""; } else t += baris.charAt(i);
  }
  return k;
}
/** Satu angka = satu potongan. Teks tanpa digit = label (dilewati, disebut). Teks berdigit yang bukan angka bersih = GAGAL (menahan Simpan).
 *  Angka yang persis = jumlah angka lain di barisnya, atau = jumlah SELURUH angka lain, DIDUGA total: ditanyakan, tidak dibuang sendiri. */
function crUsdBaca_(teks) {
  const nilai = [], gagal = [], label = []; let nol = 0, no = 0;
  String(teks || "").split(String.fromCharCode(10)).forEach(function (l, bi) {
    const a = [];
    crUsdKata_(l).forEach(function (t) {
      if (!/[0-9]/.test(t)) { label.push(t); return; }
      if (!/^[0-9]+([.,][0-9]+)?$/.test(t)) { gagal.push({ baris: bi + 1, teks: t }); return; }
      const x = Number(t.replace(",", "."));
      if (!(x > 0)) { nol++; return; }
      a.push({ x: x, baris: bi + 1, teks: t, kunci: (no++) + ":" + t, duga: "" });
    });
    if (a.length >= 3) {
      const akhir = a[a.length - 1], jml = a.slice(0, -1).reduce(function (s, v) { return s + v.x; }, 0);
      if (Math.abs(jml - akhir.x) < 0.006) akhir.duga = "jumlah baris " + akhir.baris;
    }
    a.forEach(function (v) { nilai.push(v); });
  });
  const polos = nilai.filter(function (v) { return !v.duga; }), S = polos.reduce(function (s, v) { return s + v.x; }, 0);
  if (polos.length >= 3) polos.forEach(function (v) { if (Math.abs(S - 2 * v.x) < 0.006) v.duga = "jumlah seluruh daftar"; });
  return { nilai: nilai, gagal: gagal, label: label, nol: nol };
}
/** Pilah untuk LAYAR (server memilah ulang dari daftar yang sama): pakai = yang dihitung, gantung = diduga total & belum diputuskan.
 *  Yard tiap wujud = jumlah satuan asli dibagi 0,9144 lalu dibulatkan SEKALI -- urutan yang sama dengan server, supaya angkanya sama. */
function crUsdHitung_(v) {
  const h = crUsdBaca_(v.daftar), putus = v.putus || {}, sat = v.satuan || "";
  const duga = h.nilai.filter(function (x) { return x.duga; });
  const pakai = h.nilai.filter(function (x) { return !x.duga || putus[x.kunci] === "potong"; });
  const batas = sat === "m" ? CR_USD_YD : 1, keYd = function (x) { return sat === "m" ? x / CR_USD_YD : x; };
  const jml = function (a) { return a.reduce(function (s, x) { return s + x.x; }, 0); };
  const besar = pakai.filter(function (x) { return x.x >= batas - 1e-9; }), kecil = pakai.filter(function (x) { return x.x < batas - 1e-9; });
  return { h: h, pakai: pakai, gantung: duga.filter(function (x) { return !putus[x.kunci]; }), dibuang: duga.filter(function (x) { return putus[x.kunci] === "total"; }),
    besar: besar, kecil: kecil, sBesar: jml(besar), sKecil: jml(kecil), ydBesar: crR2_(keYd(jml(besar))), ydKecil: crR2_(keYd(jml(kecil))) };
}
function crUsdAdaDaftar_(v) { return String((v || {}).daftar || "").trim() !== ""; }
/** Jumlah terukur (yard & kg) dari isian bentuk baru -- bentuk yang sama dengan crUkurSisaJumlah_, untuk kalimat banding di layar. */
function crUsdJumlah_(v) {
  const sat = v.satuan || "", j = { panjang: 0, berat: 0, potong: 0, adaPj: false, adaKg: false };
  const angka = function (t) { return String(t || "").trim() === "" ? null : crParse_(t); };
  if (crUsdAdaDaftar_(v)) {
    const r = crUsdHitung_(v);
    if (sat && r.pakai.length) { j.panjang = r.ydBesar + r.ydKecil; j.potong = r.pakai.length; j.adaPj = true; }
  } else [0, 1].forEach(function (i) {
    const pj = angka(v["panjang" + i]), pt = angka(v["potong" + i]);
    if (sat && pj !== null && pj >= 0) { j.panjang += crR2_(sat === "m" ? pj / CR_USD_YD : pj); j.adaPj = true; }
    if (pt !== null && pt >= 0) j.potong += pt;
  });
  const kgIsi = angka(v.berat1);
  if (kgIsi !== null && kgIsi >= 0) { j.berat = kgIsi; j.adaKg = true; }
  j.panjang = crR2_(j.panjang); j.berat = crR2_(j.berat);
  return j;
}
/** Kalimat banding bentuk baru (K2): terukur LEBIH dari hitungan sampai tol% = selisih ukur, dilaporkan sesuai hitungan; di atasnya peringatan.
 *  Arah KURANG tidak berubah artinya (keputusan 19 Nov 2026): selisihnya dilaporkan terbuang saat End cut -- kalimatnya kini berkata begitu,
 *  sama dengan laporan cetak. */
function crUsdBanding_(hitung, j, tol) {
  const H = crAngka_(hitung) + " yd";
  if (!j.adaPj && !j.adaKg) return { kelas: "", teks: "Isi hasil ukur. Sisa potongan hitungan: " + H + "." };
  if (!j.adaPj) return { kelas: "", teks: "Panjang tidak diukur — potongan kecil & perca ditimbang " + crAngka_(j.berat) + " kg. Laporan memakai sisa potongan hitungan " + H + "." };
  const sel = crR2_(hitung - j.panjang), P = crAngka_(j.panjang) + " yd";
  if (sel >= -0.005) return { kelas: "", teks: "Terukur " + P + " dari hitungan " + H + " — selisih " + crAngka_(sel) + " yd dilaporkan terbuang saat End cut." };
  const lebih = -sel, persen = hitung > 0 ? " (" + crAngka_(Math.round(lebih / hitung * 1000) / 10) + "%)" : "";
  if (hitung > 0 && tol > 0 && lebih <= hitung * tol / 100 + 0.005) return { kelas: "cr-usd-wajar", teks: "Terukur " + P + ", lebih " + crAngka_(lebih) + " yd" + persen +
    " dari hitungan " + H + " — dalam batas selisih ukur " + crAngka_(tol) + "%, dilaporkan sesuai hitungan." };
  return { kelas: "cr-us-awas", teks: "Terukur " + P + " LEBIH " + crAngka_(lebih) + " yd" + persen + " dari hitungan " + H + (tol > 0 ? " — di luar batas selisih ukur " + crAngka_(tol) + "%" : "") +
    ". Periksa sisa per roll, gelaran End cut, atau satuan ukurnya sebelum menyimpan." };
}
/** Pembanding di FORM. Selagi daftar masih memuat angka yang belum diputuskan (diduga total) atau tak terbaca, jumlah di layar SEMENTARA --
 *  kalimat "sesuai hitungan" / "lebih" atas angka sementara menyesatkan, jadi pembanding menunggu dan berkata begitu. */
function crUsdBandingForm_(g, v) {
  const r = crUsdAdaDaftar_(v) ? crUsdHitung_(v) : null, tunda = r ? r.gantung.length + r.h.gagal.length : 0;
  if (tunda) return { kelas: "", teks: "Pembanding menunggu — " + tunda + " angka di daftar belum diputuskan atau tidak terbaca. Jumlah di atas masih sementara." };
  return crUsdBanding_(Number((g.ringkasan || {}).sisaAkhirYd) || 0, crUsdJumlah_(v), crUsdTol_(g));
}
function crUsdSatuanHtml_(v) {
  const sat = v.satuan || "", akhir = sat ? "" : crUsdTerakhir_();
  return '<span class="cr-usd-lbl">Satuan ukur</span>' + CR_USD_SATUAN.map(function (x) {
    return '<button class="cr-btn cr-usd-sat' + (sat === x.kode ? ' cr-usd-aktif' : '') + (akhir === x.kode ? ' cr-usd-akhir' : '') + '" type="button" data-us-satuan="' + x.kode +
      '" aria-pressed="' + (sat === x.kode ? 'true' : 'false') + '">' + x.nama + (akhir === x.kode ? ' <small>terakhir dipakai</small>' : '') + '</button>';
  }).join("") + '<small class="cr-usd-ket">' + (sat === "m" ? 'Panjang dibaca dalam meter, disimpan dalam yard (1 yd = 0,9144 m).' : (sat === "yd" ? 'Panjang dibaca dalam yard.'
    : 'Pilih sesuai meteran yang dipakai &#8212; sistem tidak menebak.')) + '</small>';
}
function crUsdSebut_(a, n, f) { return a.slice(0, n).map(f).join(", ") + (a.length > n ? " dan " + (a.length - n) + " lagi" : ""); }
/** Pesan pembacaan daftar: yang tidak terbaca, yang diduga total (ditanyakan), yang dilewati, lalu pemeriksaan silang jumlah & rentang. */
function crUsdPilahHtml_(v) {
  if (!crUsdAdaDaftar_(v)) return "";
  const r = crUsdHitung_(v), h = r.h, sat = v.satuan || "", out = [];
  if (h.gagal.length) out.push('<p class="cr-usd-pesan cr-usd-awas" data-us-gagal="' + h.gagal.length + '"><b>' + h.gagal.length + ' isian tidak terbaca sebagai angka</b> &#8212; betulkan dulu: ' +
    crUsdSebut_(h.gagal, 8, function (x) { return '<code>' + crEsc_(x.teks) + '</code> (baris ' + x.baris + ')'; }) + '.</p>');
  if (r.gantung.length > 1) out.push('<div class="cr-usd-pesan cr-usd-tanya"><b>' + r.gantung.length + ' angka diduga total</b>, bukan potongan. Putuskan satu per satu di bawah, atau sekaligus:' +
    '<span class="cr-usd-putus"><button class="cr-btn" type="button" data-us-putus="total" data-k="*">Semuanya total &#8212; jangan dihitung</button></span></div>');
  r.gantung.slice(0, 6).forEach(function (x) {
    out.push('<div class="cr-usd-pesan cr-usd-tanya">Angka <b>' + crEsc_(x.teks) + '</b> di baris ' + x.baris + ' persis sama dengan <b>' + x.duga + '</b>. Itu total, atau memang satu potongan?' +
      '<span class="cr-usd-putus"><button class="cr-btn" type="button" data-us-putus="total" data-k="' + crEsc_(x.kunci) + '">Itu total &#8212; jangan dihitung</button>' +
      '<button class="cr-btn" type="button" data-us-putus="potong" data-k="' + crEsc_(x.kunci) + '">Itu potongan &#8212; hitung</button></span></div>');
  });
  if (r.gantung.length > 6) out.push('<p class="cr-usd-pesan cr-usd-tanya">' + (r.gantung.length - 6) + ' angka diduga total lainnya muncul sesudah yang di atas diputuskan.</p>');
  if (r.dibuang.length) out.push('<p class="cr-usd-pesan" data-us-dibuang="' + r.dibuang.length + '">' + r.dibuang.length + ' angka total tidak dihitung: ' + crUsdSebut_(r.dibuang, 8, function (x) { return crEsc_(x.teks); }) + '.</p>');
  if (h.label.length) out.push('<p class="cr-usd-pesan">Teks dilewati (bukan angka): ' + crUsdSebut_(h.label, 6, crEsc_) + '.</p>');
  if (h.nol) out.push('<p class="cr-usd-pesan">' + h.nol + ' angka nol dilewati.</p>');
  if (!r.pakai.length) { if (!h.gagal.length && !r.gantung.length) out.push('<p class="cr-usd-pesan cr-usd-tanya">Daftar belum memuat panjang potongan.</p>'); }
  else if (!sat) out.push('<p class="cr-usd-pesan cr-usd-tanya" data-us-terbaca="' + r.pakai.length + '">Terbaca <b>' + r.pakai.length + ' angka</b>. Pilih dulu satuan ukurnya (meter atau yard) &#8212; sistem tidak menebak.</p>');
  else {
    const xs = r.pakai.map(function (x) { return x.x; });
    out.push('<p class="cr-usd-pesan" data-us-terbaca="' + r.pakai.length + '">Terbaca <b>' + r.pakai.length + ' potongan</b>, jumlah <b>' + crAngka_(crR2_(r.sBesar + r.sKecil)) + ' ' + sat +
      '</b> &#8212; cocokkan dengan total di catatan ukur Anda. Terpanjang ' + crAngka_(Math.max.apply(null, xs)) + ' ' + sat + ', terpendek ' + crAngka_(Math.min.apply(null, xs)) + ' ' + sat + '.' +
      (sat === "m" ? ' Batas pilah 1 yd = 0,9144 m.' : '') + '</p>');
  }
  return out.join("");
}
/** Baris per wujud. Ada daftar: hasil pilah (potong, jumlah satuan asli, yard) + berat potongan kecil. Tanpa daftar: potong + panjang total
 *  diketik untuk KEDUA wujud (K1: potongan kecil yang diukur boleh berpanjang) + berat potongan kecil. Tujuan selalu dipilih orangnya. */
function crUsdWujudHtml_(v) {
  const sat = v.satuan || "", r = crUsdAdaDaftar_(v) ? crUsdHitung_(v) : null;
  const tujuan = function (i) { return '<select data-us="tujuan" data-i="' + i + '">' + CR_UKUR_TUJUAN.map(function (t) {
    return '<option' + ((v["tujuan" + i] || CR_UKUR_TUJUAN[0]) === t ? ' selected' : '') + '>' + crEsc_(t) + '</option>'; }).join("") + '</select>'; };
  const kotak = function (f, i, lbl, mode, kelas) { return '<label class="cr-f ' + kelas + '">' + lbl + '<input type="text" inputmode="' + mode + '" data-us="' + f + '" data-i="' + i +
    '" value="' + crEsc_(v[f + i] || "") + '"/></label>'; };
  return CR_UKUR_WUJUD.map(function (w, i) {
    const kecil = i === 1; let isi, ket;
    if (r) {
      const a = kecil ? r.kecil : r.besar, sm = kecil ? r.sKecil : r.sBesar, yd = kecil ? r.ydKecil : r.ydBesar;
      ket = kecil ? "dari daftar: di bawah 1 yd — beratnya boleh diisi juga" : "dari daftar: 1 yd ke atas";
      isi = '<div class="cr-usd-hasil" data-us-hasil="' + i + '">' + (!r.pakai.length ? '&#8212;' : (!sat ? 'pilih satuan dulu' : (a.length
        ? '<b>' + a.length + ' potong</b> &#183; ' + (sat === "m" ? crAngka_(crR2_(sm)) + ' m = ' : '') + '<b>' + crAngka_(yd) + ' yd</b>' : 'tidak ada di daftar'))) + '</div>';
    } else {
      ket = kecil ? "diukur (potong + panjang) dan/atau ditimbang" : "hitung jumlahnya, ukur panjang totalnya";
      isi = kotak("potong", i, "Potong", "numeric", "cr-us-f-potong") + kotak("panjang", i, "Panjang total (" + (sat || "pilih satuan") + ")", "decimal", "cr-us-f-angka");
    }
    return '<div class="cr-us-wujud"><div class="cr-us-nama"><b>' + crEsc_(w.wujud) + '</b><small>' + crEsc_(ket) + '</small></div>' + isi +
      (kecil ? kotak("berat", i, "Berat (kg)", "decimal", "cr-us-f-angka") : "") + '<label class="cr-f cr-us-f-tujuan">Tujuan' + tujuan(i) + '</label></div>';
  }).join("");
}
function crUsdIsian_(g, st) {
  const s = g.ringkasan || {}, v = st.nilai || {};
  const b = crUsdBandingForm_(g, v);
  const belum = s.rollBelumSelesai ? '<p class="cr-us-ket">' + s.rollBelumSelesai + ' roll belum selesai digelar &#8212; sisanya belum termasuk.</p>' : "";
  return '<div class="cr-us cr-us-isian cr-usd" data-kw="' + crEsc_(st.k) + '"><div class="cr-us-kepala"><b>Ukur sisa akhir</b> <span>semua yang tersisa sesudah End cut</span></div>' + belum +
    '<label class="cr-f cr-us-f-tgl">Tanggal ukur<input type="date" data-us="tanggal" max="' + crHariIni_() + '" value="' + crEsc_(v.tanggal || crHariIni_()) + '"/></label>' +
    '<div class="cr-usd-satuan" role="group" aria-label="Satuan ukur" data-us-satuanblok="1">' + crUsdSatuanHtml_(v) + '</div>' +
    '<label class="cr-f cr-usd-f-daftar">Daftar panjang potongan <small>tempel dari spreadsheet atau ketik &#8212; satu angka = satu potongan. Kosongkan kalau hanya punya jumlah potong &amp; totalnya.</small>' +
    '<textarea data-us="daftar" rows="5" spellcheck="false" placeholder="mis. 0,98  1,9  1,3  0,75">' + crEsc_(v.daftar || "") + '</textarea></label>' +
    '<div class="cr-usd-pilah" data-us-pilah="1">' + crUsdPilahHtml_(v) + '</div>' +
    '<div data-us-wujud="1">' + crUsdWujudHtml_(v) + '</div>' +
    '<p class="cr-us-banding ' + b.kelas + '" data-us-banding="1">' + crEsc_(b.teks) + '</p>' +
    '<label class="cr-f cr-us-f-catatan">Catatan<input type="text" maxlength="200" data-us="catatan" placeholder="mis. perca dibuang atas persetujuan klien" value="' + crEsc_(v.catatan || "") + '"/></label>' +
    '<p class="cr-pesan hidden" data-us-pesan="1" role="status"></p>' +
    '<div class="cr-aksi"><button class="cr-btn" type="button" data-ukur-batal="1">Batal</button><button class="cr-btn cr-btn-utama" type="button" data-ukur-simpan="1">Simpan ukur sisa</button></div></div>';
}
/** Pemeriksaan layar bentuk baru SEBELUM kirim (server memeriksa ulang semuanya). Yang menahan Simpan: isian tak terbaca, angka diduga total
 *  yang belum diputuskan, panjang tanpa satuan. */
function crUsdPeriksa_(v) {
  const sat = v.satuan || "", salah = [], tk = function (f) { return String(v[f] || "").trim(); }, W = CR_UKUR_WUJUD;
  if (tk("berat1") && !(crParse_(tk("berat1")) >= 0)) salah.push(W[1].wujud + ": berat '" + tk("berat1") + "' bukan angka");
  let adaPj = false;
  if (crUsdAdaDaftar_(v)) {
    const r = crUsdHitung_(v);
    if (r.h.gagal.length) return "Daftar potongan: " + r.h.gagal.length + " isian tidak terbaca sebagai angka (" + crUsdSebut_(r.h.gagal, 4, function (x) { return "'" + x.teks + "' baris " + x.baris; }) +
      "). Betulkan dulu -- tidak ada yang disimpan.";
    if (r.gantung.length) return r.gantung.length + " angka di daftar diduga total dan belum diputuskan -- jawab dulu: total atau potongan.";
    adaPj = r.pakai.length > 0;
    if (adaPj && !sat) return "Pilih satuan ukur daftar -- meter atau yard. Sistem tidak menebak.";
  } else {
    W.forEach(function (w, i) {
      ["potong", "panjang"].forEach(function (f) { const t = tk(f + i); if (t && !(crParse_(t) >= 0)) salah.push(w.wujud + ": '" + t + "' bukan angka"); });
      const pt = tk("potong" + i), pj = tk("panjang" + i);
      if (pt && crParse_(pt) >= 0 && Math.floor(crParse_(pt)) !== crParse_(pt)) salah.push("jumlah potong harus bilangan bulat");
      if (pt && !pj) salah.push("panjang total " + w.wujud + " belum diisi");
      if (pj) adaPj = true;
    });
    if (!salah.length && adaPj && !sat) return "Pilih satuan ukur panjangnya -- meter atau yard. Sistem tidak menebak.";
  }
  if (salah.length) return "Periksa isian: " + salah.join("; ") + ".";
  if (!adaPj && !tk("berat1")) return "Isi hasil ukur dulu -- tempel daftar potongan, isi potong + panjang, atau berat perca (0 kalau memang tidak ada).";
  return (v.tanggal || crHariIni_()) > crHariIni_() ? "Tanggal ukur belum terjadi." : "";   // "" = lolos
}
/** Payload bentuk baru. Ada daftar: daftar = teks angka APA ADANYA (yang dihitung saja) + satuan; baris hanya membawa tujuan (+ berat potongan
 *  kecil) -- potong & panjang dihitung SERVER dari daftar itu. Tanpa daftar: potong + panjang ketikan per wujud, satuan ikut bila ada panjang. */
function crUsdPayload_(p, v) {
  const tk = function (f) { return String(v[f] || "").trim(); }, tj = function (i) { return v["tujuan" + i] || CR_UKUR_TUJUAN[0]; }, W = CR_UKUR_WUJUD;
  const r = crUsdAdaDaftar_(v) ? crUsdHitung_(v) : null;
  delete p.satuan; delete p.daftar;
  if (r) {
    p.baris = [];
    if (r.pakai.length) { p.satuan = v.satuan || ""; p.daftar = r.pakai.map(function (x) { return x.teks; }); }
    if (r.besar.length) p.baris.push({ wujud: W[0].wujud, tujuan: tj(0) });
    if (r.kecil.length || tk("berat1")) p.baris.push({ wujud: W[1].wujud, berat: tk("berat1"), tujuan: tj(1) });
    return p;
  }
  p.baris = W.map(function (w, i) { return { wujud: w.wujud, potong: tk("potong" + i), panjang: tk("panjang" + i), berat: i === 1 ? tk("berat1") : "", tujuan: tj(i) }; });
  if (tk("panjang0") || tk("panjang1")) p.satuan = v.satuan || "";
  return p;
}
/** Bagian yang bergantung pada daftar / satuan / putusan digambar ulang DI TEMPAT -- kotak tempel sendiri tidak pernah dibongkar. */
function crUsdSegarkan_(wadah, st, g) {
  const v = st.nilai, sb = wadah.querySelector("[data-us-satuanblok]"), a = wadah.querySelector("[data-us-pilah]"), w = wadah.querySelector("[data-us-wujud]");
  if (sb) sb.innerHTML = crUsdSatuanHtml_(v);
  if (a) a.innerHTML = crUsdPilahHtml_(v);
  if (w) w.innerHTML = crUsdWujudHtml_(v);
  crUsdBandingTulis_(wadah, st, g);
}
function crUsdBandingTulis_(wadah, st, g) {
  const p = wadah.querySelector("[data-us-banding]"); if (!p) return;
  const b = crUsdBandingForm_(g, st.nilai || {});
  p.className = "cr-us-banding " + b.kelas; p.textContent = b.teks;   // urutan SENGAJA beda dari ujung crUkurSisaKetik_ (jangkar sabotase lama)
}
/** Ketikan bentuk baru. Kotak tempel: pilah & baris wujud digambar ulang, putusan total dibuang -- HANYA kalau isinya memang berubah
 *  (event change datang lagi saat kotak ditinggalkan; menggambar ulang di situ membongkar tombol putusan yang sedang diklik). */
function crUsdKetik_(e) {
  const st = CR.ukurSisa, g = st ? crUkurSisaGrup_(st.k) : null; if (!g || !crUsdBaru_(g)) return false;
  const wadah = e.target.closest ? e.target.closest(".cr-us-isian") : null; if (!wadah) return true;
  if (e.target.getAttribute("data-us") !== "daftar") crUsdBandingTulis_(wadah, st, g);
  else if (st.daftarTerakhir !== e.target.value) { st.daftarTerakhir = e.target.value; st.nilai.putus = {}; crUsdSegarkan_(wadah, st, g); }
  return true;   // sudah ditangani: crUkurSisaKetik_ berhenti
}
/** Klik tombol satuan / putusan total. true = sudah ditangani (crUkurSisaKlik_ berhenti). */
function crUsdKlik_(e) {
  const t = e.target && e.target.closest ? e.target.closest("[data-us-satuan],[data-us-putus]") : null; if (!t) return false;
  const st = CR.ukurSisa, g = st ? crUkurSisaGrup_(st.k) : null, wadah = t.closest(".cr-us-isian"); if (!g || !wadah || st.mengirim) return true;
  if (t.hasAttribute("data-us-satuan")) { st.nilai.satuan = t.getAttribute("data-us-satuan"); crUsdIngat_(st.nilai.satuan); }
  else {
    const k = t.getAttribute("data-k"), jawab = t.getAttribute("data-us-putus"), p = st.nilai.putus || (st.nilai.putus = {});
    if (k === "*") crUsdHitung_(st.nilai).gantung.forEach(function (x) { p[x.kunci] = jawab; }); else p[k] = jawab;
  }
  crUsdSegarkan_(wadah, st, g);
  return true;   // sudah ditangani: crUkurSisaKlik_ berhenti
}
/** Blok "sudah diukur": menyebut kalau panjangnya diukur dalam meter (yang tampil sudah yard). */
function crUsdAsalHtml_(u) {
  return ((u && u.baris) || []).some(function (x) { return x.satuanUkur === "m"; })
    ? '<p class="cr-us-ket" data-us-asal="m">Diukur dalam meter &#8212; panjang di atas sudah dikonversi ke yard (1 yd = 0,9144 m).</p>' : "";
}

/** Keterangan kotak 'Masih di roll': jumlah roll utuh / sedang dipotong / lain (gs >= @445, susunLaporanCuttingRoll_). */
function crMasihSub_(s) { return [s.rollUtuh ? s.rollUtuh + " utuh" : "", s.rollSedang ? s.rollSedang + " sedang" : "", s.rollLain ? s.rollLain + " lain" : ""].filter(Boolean).join(" · "); }

/**
 * Potongan AKTIF yang rollnya dibatalkan atau tidak ada ("yatim" di getLaporanCuttingRoll): kainnya hilang dari neraca, jadi disebut.
 * Yang "gugur" (potongannya sendiri sudah dibatalkan) sengaja TIDAK disebut lagi sejak 17 Des 2026: tiap koreksi meninggalkan satu
 * baris gugur, jadi order yang dirapikan justru paling penuh tulisan (pernah 17 baris, semuanya sudah punya pengganti). Jejaknya ada di
 * sheet Log Koreksi Cutting; kalau potongan hilang tanpa pengganti, rollnya sendiri yang menunjukkannya lewat selisih atau statusnya.
 */
function crTeksYatim_(L) {
  const a = (L && L.yatim) || [];
  return a.length ? a.length + " potongan tidak masuk neraca ini karena rollnya dibatalkan atau tidak ditemukan. Perlu diperiksa: " +
    a.map(function (x) { return String(x).split(" ")[0]; }).join(", ") + "." : "";
}

function crRenderLaporan_() {
  const el = crEl_("cr-laporan"); if (!el) return;
  if (crRupaBaru_()) { cuLaporan_(); return; }
  if (el && !el.dataset.koreksiPasang) { el.addEventListener("click", crKoreksiKlik_); el.dataset.koreksiPasang = "1"; }   // 5 Nov 2026: tombol koreksi
  if (!el.dataset.ukurSisaPasang) { el.addEventListener("click", crUkurSisaKlik_); el.addEventListener("input", crUkurSisaKetik_); el.addEventListener("change", crUkurSisaKetik_); el.dataset.ukurSisaPasang = "1"; }   // 5 Nov 2026: ukur sisa akhir
  const L = CR.lap; if (!L) { el.innerHTML = ""; return; }
  const grup = (L.kain || []).slice().sort(function (a, b) { return (crKunciKw_(b.jenisKain, b.warna) === CR.kw) - (crKunciKw_(a.jenisKain, a.warna) === CR.kw); });
  if (!grup.length) { el.innerHTML = '<div class="cr-kartu"><p class="cr-info">Belum ada roll maupun gelaran tercatat untuk PO ini.</p></div>'; return; }
  const sel = function (v) { return v === null || v === undefined ? "-" : crAngka_(v); };
  const kelasSel = function (v) { return v === null || v === undefined ? "" : (v < -0.005 ? " cr-minus" : (v > 0.005 ? " cr-plus" : "")); };
  const adaKg = grup.some(function (g) { return g.satuan === "kg"; });
  el.innerHTML = '<div class="cr-lap-kepala"><h2 class="cr-judul cr-judul-lap">Neraca per roll &#8212; ' + crEsc_(L.idPurchaseOrder) + (adaKg ? '' : ' <span class="cr-satuan">(yard)</span>') + '</h2>' + crTombolCetak_(L.idPurchaseOrder) + '</div>' +
    grup.map(function (g) {
      const s = g.ringkasan || {}, aktif = crKunciKw_(g.jenisKain, g.warna) === CR.kw;
      // v445: kelompok kg -- semua angka dari bidang *Kg server (kirim & sisa timbang, aktual = meter x gramasi lot), bukan konversi.
      const kg = g.satuan === "kg", F = function (b) { return s[b + (kg ? "Kg" : "Yd")]; }, akt = function (x) { return kg ? x.aktualKg : x.aktualYd; };
      const sz = crSizeKolom_(s.perSize);
      // sel kosong untuk size tanpa hasil (seperti lembar tim) -- angka 0 di 5 kolom x 50 roll menenggelamkan yang terisi
      const selSz = function (ps, pcs) {
        return sz.map(function (z) { return '<td class="num cr-sz">' + (ps && ps[z] ? ps[z] : "") + '</td>'; }).join("") + '<td class="num cr-sz-total"><b>' + (pcs || 0) + '</b></td>';
      };
      // Baris Total = JUMLAH KOLOM (sisa = sisa roll 353,24, bukan sisa potongan): sisa potongan sudah di kotak ringkasan. Laporan
      // cetak memakai sisa potongan di barisnya dan menerangkannya di catatan kaki -- perbedaan yang disetujui Femri 2 Nov 2026.
      // 5 Des 2026: "Total" merentang kolom Tanggal + Roll (colspan 2); Marker & Lapis kosong (lapis dari marker berbeda tidak
      // dijumlah -- pcs per lapisnya beda); sel terakhir = kolom pensil (kosong).
      const kaki = '<tfoot><tr class="cr-total"><td class="cr-no" colspan="2">Total</td><td class="num">' + sel(F("material")) + '</td><td></td><td class="num"></td><td class="num">' +
        sel(Math.round(((F("konsumsiRoll") || 0) + (F("endCut") || 0)) * 100) / 100) + '</td><td class="num">' + sel(F("sisaRoll")) + '</td><td class="num' + kelasSel(F("short")) + '">' +
        sel(F("short")) + '</td>' + selSz(s.perSize, s.pcs) + '<td></td><td class="cr-aksi-koreksi"></td></tr></tfoot>';
      const tanpa = Object.keys(g.tanpaRoll || {}).map(function (j) { const t = g.tanpaRoll[j]; return t.gelaran + " gelaran " + j + " (" + (kg ? crAngka_(t.m) + " m ≈ " + crAngka_(t.kg) + " kg" : crAngka_(t.yd) + " yd") + ", " + t.pcs + " pcs)"; });
      const gramasi = kg ? '<p class="cr-gramasi">Gramasi: ' + (g.gramasi || []).map(function (u) { return '<b>' + crEsc_(u.lot || u.idUji) + '</b> ' + crAngka_(u.gpm) + ' g/m' + ((u.roll || []).length ? ' (' + crEsc_(u.roll.join(", ")) + ')' : ''); }).join(" &#183; ") +
        (s.gramasiKolam && s.gramasiKolam.gpm ? ' &#183; kumpulan sisa ' + crAngka_(s.gramasiKolam.gpm) + ' g/m' + (s.gramasiKolam.perkiraan ? ' (perkiraan)' : '') : '') + '</p>' : '';
      return '<div class="cr-kartu cr-grup' + (aktif ? " cr-grup-aktif" : "") + '" data-kw="' + crEsc_(crKunciKw_(g.jenisKain, g.warna)) + '">' +
        '<h3 class="cr-grup-judul">' + crEsc_(g.jenisKain + " · " + g.warna) + (kg ? ' <span class="cr-satuan">(kg)</span>' : (adaKg ? ' <span class="cr-satuan">(yard)</span>' : '')) + '</h3>' + gramasi +
        '<div class="cr-ring">' +
        '<span><small>Material</small><b>' + sel(F("material")) + '</b></span>' +
        '<span><small>Konsumsi roll</small><b>' + sel(F("konsumsiRoll")) + '</b></span>' +
        '<span><small>Sisa roll</small><b>' + sel(F("sisaRoll")) + '</b></span>' +
        '<span class="cr-ring-short' + kelasSel(F("short")) + '"><small>Selisih (' + s.rollSelesai + ' roll selesai)</small><b>' + sel(F("short")) + (s.shortPersen === null || s.shortPersen === undefined ? "" : " (" + crAngka_(s.shortPersen) + "%)") + '</b></span>' +
        '<span><small>End cut</small><b>' + sel(F("endCut")) + (s.endCutPcs ? " &#183; " + s.endCutPcs + " pcs" : "") + '</b></span>' +
        // 5 Nov 2026 (opsi 1 Femri): "Sisa akhir" -> "Sisa potongan" -- satu istilah dengan laporan cetak; klien MANSL 288 membaca
        // "sisa akhir 98,52 yd" sebagai kain utuh, padahal itu potongan pendek (sisa roll selesai - End cut), hasil hitungan.
        '<span class="' + kelasSel(F("sisaAkhir") < 0 ? F("sisaAkhir") : 0) + '" title="Potongan pendek sisa roll selesai dikurangi End cut -- bukan kain utuh, hasil hitungan"><small>Sisa potongan</small><b>' + sel(F("sisaAkhir")) + '</b>' + crUkurSisaRing_(g) + '</span>' +
        // 5 Nov 2026 (MCONX A34): roll belum selesai -- utuh + sedang dipotong -- dulu tidak muncul di kotak mana pun (butuh gs >= @445).
        (s.rollBelumSelesai && F("masihDiRoll") !== undefined ? '<span class="cr-ring-masih" title="Roll yang belum selesai digelar: utuh + sedang dipotong (panjang roll dikurangi yang sudah tergelar)"><small>Masih di roll</small><b>' +
          sel(F("masihDiRoll")) + '</b><small class="cr-ring-sub">' + crEsc_(crMasihSub_(s)) + '</small></span>' : '') +
        '<span><small>Hasil</small><b>' + (s.pcs || 0) + ' pcs</b></span></div>' +
        crUkurSisaBlok_(g) +
        // 5 Des 2026 (permintaan Femri): kolom Tanggal PERTAMA (urutan tabel isian & laporan cetak format klien) dan kolom pensil
        // TERAKHIR berkepala kosong (seperti kolom x tabel isian). Usul tambahan hari yang sama: "Kirim" -> "Panjang" (judul yang sama
        // dengan kotak isiannya; kelompok kg = "Berat", angkanya berat timbang) dan "Marker x lapis" -> kolom Marker + kolom Lapis.
        '<div class="cr-gulir"><table class="cr-tabel"><thead><tr><th rowspan="2">Tanggal</th><th rowspan="2">Roll</th><th rowspan="2" class="num">' + (kg ? "Berat" : "Panjang") + '</th><th rowspan="2">Marker</th><th rowspan="2" class="num">Lapis</th><th rowspan="2" class="num">Aktual</th><th rowspan="2" class="num">Sisa</th><th rowspan="2" class="num">Selisih</th>' +
        '<th colspan="' + (sz.length + 1) + '" class="cr-sz-kepala">Hasil cutting per size (pcs)</th><th rowspan="2">Status</th><th rowspan="2" class="cr-aksi-koreksi"></th></tr><tr>' +
        sz.map(function (z) { return '<th class="num cr-sz">' + crEsc_(z) + '</th>'; }).join("") + '<th class="num cr-sz-total">Total</th></tr></thead><tbody>' +
        g.roll.map(function (r) {
          const sisaSel = kg ? '<td class="num">' + sel(r.sisaKg) + '</td><td class="num' + kelasSel(r.selisihKg) + '">' + sel(r.selisihKg) + '</td>'
            : '<td class="num">' + sel(r.sisaYd) + (r.satuanUkur === "m" ? ' <small class="cr-ukur">(' + crAngka_(r.sisaUkur) + ' m)</small>' : "") + '</td><td class="num' + kelasSel(r.selisihYd) + '">' + sel(r.selisihYd) + '</td>';
          const noSel = crEsc_(r.noRoll || "-") + (kg && r.lot ? '<small class="cr-lot">' + crEsc_(r.lot) + '</small>' : '');
          const statusSel = '<td><span class="cr-st cr-st-' + crNorm_(r.status).replace(/[^a-z]+/g, "-") + '">' + crEsc_(r.status) + '</span></td>';
          if (r.pemakaian.length <= 1) {
            const x1 = r.pemakaian[0] || null;   // roll belum dipakai: tanggal, lapis & pensil kosong, marker "-"
            return '<tr>' + crSelTgl_(x1) + '<td class="cr-no">' + noSel + '</td><td class="num">' + sel(kg ? r.kirimKg : r.kirimYd) + '</td>' +
              (x1 ? crSelPakai_(x1) : '<td>-</td><td class="num"></td>') +
              '<td class="num">' + sel(kg ? r.aktualKg : r.aktualYd) + '</td>' + sisaSel + selSz(r.perSize, r.pcs) + statusSel + crSelKoreksi_(x1) + '</tr>';
          }
          // 5 Nov 2026 (permintaan Femri): roll yang digelar beberapa marker/rasio = SATU BARIS PER PEMAKAIAN. Yang digabung
          // (rowspan) HANYA Roll & Panjang/Berat (dulu "Kirim"); Tanggal, Aktual & hasil per size milik pemakaiannya; Sisa, Selisih & Status milik ROLL -> di
          // baris terakhir (baris penutup roll, seperti lembar tim). Dulu satu baris dengan marker ber-<br> dan angka dijumlah:
          // roll 10 MCONX A34 'Inner Rasio 1 x 4 + Inner Rasio 2 x 8' terbaca 100,61 yd / S 20 tanpa bisa dipisah per rasio.
          return crPakaiBaris_(r.pemakaian, '<td class="cr-no"' + ' rowspan="' + r.pemakaian.length + '">' + noSel + '</td><td class="num" rowspan="' +
            r.pemakaian.length + '">' + sel(kg ? r.kirimKg : r.kirimYd) + '</td>', sisaSel, statusSel, sel, selSz, "", akt);
        }).join("") +
        (g.endCut && g.endCut.gelaran && g.endCut.gelaran.length === 1 ? '<tr class="cr-endcut">' + crSelTgl_(g.endCut.gelaran[0]) + '<td class="cr-no">End cut</td><td class="num">-</td>' + crSelPakai_(g.endCut.gelaran[0]) +
          '<td class="num">' + sel(kg ? g.endCut.kg : g.endCut.yd) + '</td><td class="num">-</td><td class="num">-</td>' + selSz(g.endCut.perSize, g.endCut.pcs) + '<td><span class="cr-st">dari kumpulan sisa</span></td>' + crSelKoreksi_(g.endCut.gelaran[0]) + '</tr>' : "") +
        // End cut beberapa gelaran: pola yang sama (satu baris per gelaran, label & panjang digabung, keterangan di baris terakhir).
        (g.endCut && g.endCut.gelaran && g.endCut.gelaran.length > 1 ? crPakaiBaris_(g.endCut.gelaran, '<td class="cr-no" rowspan="' + g.endCut.gelaran.length +
          '">End cut</td><td class="num" rowspan="' + g.endCut.gelaran.length + '">-</td>', '<td class="num">-</td><td class="num">-</td>',
          '<td><span class="cr-st">dari kumpulan sisa</span></td>', sel, selSz, "cr-endcut", akt) : "") +
        '</tbody>' + kaki + '</table></div>' +
        (tanpa.length ? '<p class="cr-catatan">Tanpa roll (dicatat lewat form gelaran lama, tidak masuk neraca roll): ' + crEsc_(tanpa.join("; ")) + '.</p>' : "") +
        '</div>';
    }).join("") +
    (crTeksYatim_(L) ? '<p class="cr-catatan">' + crEsc_(crTeksYatim_(L)) + '</p>' : "") +
    ((L.satuanTakTerbaca || []).length ? '<p class="cr-catatan">Tidak masuk neraca (satuan / lot tidak terbaca): ' + crEsc_(L.satuanTakTerbaca.join("; ")) + '.</p>' : "");
}

// ---------- roll utuh (v472, permintaan Femri 3 Des 2026) ----------
/* Roll yang BELUM PERNAH DIGELAR dulu hanya bisa didaftarkan lewat Produksi > Cutting > Gelaran > Tambah roll: di halaman ini roll baru
 * masuk neraca saat baris gelaran pertamanya disimpan. Kartu ini mendaftarkannya untuk kain . warna yang dipilih lewat rute yang SAMA
 * dengan form produksi (simpanRollKain, satuan yds -- tanpa rilis gs). Hasilnya di neraca: status Belum dipakai, ikut "Masih di roll"
 * (utuh); saat nanti dipotong, nomornya diketik di tabel gelaran dan panjangnya terkunci (crResolusi_ menemukan roll itu).
 * Nomor roll DIPERIKSA DI LAYAR terhadap roll kelompok ini (status apa pun), baris lain kartu ini, dan baris gelaran yang belum
 * disimpan: simpanRollKain_ TIDAK menolak nomor kembar (simpanCuttingRoll_ menolaknya), sementara halaman ini mencocokkan roll lewat
 * nomornya -- dua roll bernomor sama membuat gelaran tercatat ke roll yang salah. Awalan = + - @ ' ditolak: rute itu menulis nomor apa
 * adanya (rute cutting membuangnya lewat namaAman_), jadi "=..." jadi rumus dan "+12" jadi angka. Kelompok kg: rute itu menolak roll kg
 * (berat netto + lot belum punya jalur), jadi kartunya hanya memberi tahu. Satu kiriman = semua baris, satu idPermintaan terikat isian
 * (P18-A): jawaban hilang -> Simpan lagi tanpa mengubah isian -> server menjawab "sudah tercatat", tidak menggandakan. */
const CR_PANJANG_MAKS_YD = 1000;   // = BATAS_PANJANG_ROLL server (konstanta-bersama.js), dalam satuan roll (yds)
function crUtuh_() { return CR.utuh || (CR.utuh = { buka: false, baris: [], kode: "", pesan: null, menyimpan: false }); }
/** Ada kiriman yang sedang berjalan (gelaran ATAU roll utuh): ganti PO / kain . warna / satuan ditahan sampai selesai. */
function crSibuk_() { return !!(CR.menyimpan || (CR.utuh && CR.utuh.menyimpan)); }
function crUtuhTambah_(n) { const u = crUtuh_(); for (let i = 0; i < n; i++) u.baris.push({ uid: "u" + (++CR.uid), noRoll: "", panjang: "" }); }
function crUtuhKosong_(b) { return !String(b.noRoll || "").trim() && !String(b.panjang || "").trim(); }
function crUtuhAdaIsian_() { return !!(CR.utuh && CR.utuh.baris.some(function (b) { return !crUtuhKosong_(b); })); }
/** Sebab per baris, tanpa kiriman. Baris kosong diabaikan; isian satu sisi saja = merah. */
function crUtuhResolusi_() {
  const g = crGrupAktif_(), tercatat = {}, gelar = {}, dipakai = {};
  ((g && g.roll) || []).forEach(function (r) { const k = crNorm_(r.noRoll); if (k && !tercatat[k]) tercatat[k] = r; });
  (CR.baris || []).forEach(function (b, i) {
    const k = crNorm_(b.noRoll);
    if (b.status !== "ok" && !crBarisKosong_(b) && k && !crEndCut_(b.noRoll) && !(k in gelar)) gelar[k] = i;
  });
  return crUtuh_().baris.map(function (b, i) {
    const r = { b: b, i: i, galat: [] };
    if (crUtuhKosong_(b)) { r.kosong = true; return r; }
    const no = String(b.noRoll || "").trim(), k = crNorm_(no);
    r.no = no;
    if (!no) r.galat.push("No roll wajib (tulisan di label roll).");
    else if (crEndCut_(no)) r.galat.push("End cut bukan nomor roll.");
    else if (/^[=+\-@']/.test(no)) r.galat.push("No roll tidak boleh diawali = + - @ '.");
    else if (no.length > 30) r.galat.push("No roll paling panjang 30 huruf.");
    else if (tercatat[k]) r.galat.push("Roll " + no + " sudah tercatat di kain · warna ini (" + tercatat[k].status + ").");
    else if (k in dipakai) r.galat.push("No roll " + no + " sama dengan baris " + (dipakai[k] + 1) + ".");
    else if (k in gelar) r.galat.push("Roll " + no + " ada di tabel gelaran (baris " + (gelar[k] + 1) + ") -- roll yang digelar bukan roll utuh.");
    if (no && !(k in dipakai)) dipakai[k] = i;
    const pt = String(b.panjang || "").trim(), pj = crParse_(pt);
    if (!pt) r.galat.push("Panjang roll (yd) wajib.");
    else if (isNaN(pj)) r.galat.push("Panjang " + pt + " bukan angka -- tulis seperti 54,5.");
    else if (!(pj > 0)) r.galat.push("Panjang harus lebih dari 0 yd.");
    else if (pj > CR_PANJANG_MAKS_YD) r.galat.push("Panjang " + crAngka_(pj) + " yd di luar batas wajar (maks " + crAngka_(CR_PANJANG_MAKS_YD) + " yd) -- periksa angkanya.");
    else r.pj = pj;
    return r;
  });
}
function crUtuhBarisHtml_(b, i, mati) {
  const m = mati ? " disabled" : "";
  return '<div class="cr-utuh-baris" data-uid="' + crEsc_(b.uid) + '"><span class="cr-utuh-n cr-nomor">' + (i + 1) + '</span>' +
    '<input class="cr-in cr-utuh-no" data-u="noRoll" type="text" autocomplete="off" spellcheck="false" aria-label="No roll baris ' + (i + 1) + '" value="' + crEsc_(b.noRoll) + '"' + m + '/>' +
    '<input class="cr-in cr-utuh-pj" data-u="panjang" type="text" inputmode="decimal" autocomplete="off" aria-label="Panjang (yd) baris ' + (i + 1) + '" value="' + crEsc_(b.panjang) + '"' + m + '/>' +
    '<button class="cr-hapus" type="button" data-utuh-hapus="' + crEsc_(b.uid) + '" aria-label="Hapus baris ' + (i + 1) + '" title="Hapus baris"' + m + '>' + CR_IKON_HAPUS + '</button>' +
    '<div class="cr-galat cr-utuh-galat"></div></div>';
}
/** Kartu roll utuh untuk kain . warna terpilih. Dipanggil dari crRenderForm_ (ganti kain . warna, satuan, muat ulang PO). Terlipat
 *  bawaan: pekerjaannya sesekali (biasanya sekali di akhir PO), tabel gelaran tetap yang pertama terlihat. */
function crRenderUtuh_() {
  const el = crEl_("cr-utuh"); if (!el) return;
  if (crRupaBaru_() && !cuUtuh_()) { el.innerHTML = ""; return; }   // rupa baru: hanya digambar selagi dipinjam kartu "Daftarkan roll utuh"
  const kw = crKwAktif_();
  if (!kw || !CR.lap) { el.innerHTML = ""; return; }
  if (!el.dataset.pasang) { el.addEventListener("click", crUtuhKlik_); el.addEventListener("input", crUtuhKetik_); el.dataset.pasang = "1"; }
  const u = crUtuh_(), judul = '<h2 class="cr-judul">Roll utuh &#8212; ' + crEsc_(kw.kain + " · " + kw.warna) + '</h2>';
  if (crKg_()) {
    el.innerHTML = '<div class="cr-kartu cr-utuh"><div class="cr-utuh-kepala">' + judul + '</div><p class="cr-info cr-utuh-ket">Kain timbangan (kg): roll yang belum pernah digelar belum bisa didaftarkan di halaman ini.</p></div>';
    return;
  }
  const mati = u.menyimpan ? " disabled" : "";
  const tertunda = u.buka ? 0 : u.baris.filter(function (b) { return !crUtuhKosong_(b); }).length;
  const kepala = '<div class="cr-utuh-kepala">' + judul + (tertunda ? '<small class="cr-utuh-tertunda">' + tertunda + ' baris belum disimpan</small>' : '') +
    '<button class="cr-btn" type="button" data-utuh="buka" aria-expanded="' + u.buka + '"' + mati + '>' + (u.buka ? "Tutup" : "+ Daftarkan roll utuh") + '</button></div>';
  const pesan = '<div class="cr-pesan hidden" id="cr-utuh-pesan"></div>';
  if (!u.buka) {
    el.innerHTML = '<div class="cr-kartu cr-utuh">' + kepala + '<p class="cr-info cr-utuh-ket">Roll yang belum pernah digelar (masih utuh) &#8212; didaftarkan supaya ikut neraca dan laporan cutting.</p>' + pesan + '</div>';
    crUtuhPesanTampil_(); return;
  }
  if (!u.baris.length) crUtuhTambah_(3);
  el.innerHTML = '<div class="cr-kartu cr-utuh">' + kepala +
    '<p class="cr-info cr-utuh-ket">Roll yang belum pernah digelar. Sesudah tersimpan, roll tampil di neraca sebagai <b>Belum dipakai</b> dan ikut dihitung di <b>Masih di roll</b>. ' +
    'Kalau nanti dipotong, ketik nomornya di tabel gelaran &#8212; panjangnya diambil dari sini.</p>' +
    '<div class="cr-baris"><label class="cr-f cr-f-kode">Kode kain (semua roll)<input id="cr-utuh-kode" type="text" autocomplete="off" placeholder="opsional" value="' + crEsc_(u.kode) + '"' + mati + '/></label></div>' +
    '<div class="cr-utuh-daftar" id="cr-utuh-daftar"><div class="cr-utuh-kolom" aria-hidden="true"><span>#</span><span>No roll</span><span>Panjang (yd)</span><span></span></div>' +
    u.baris.map(function (b, i) { return crUtuhBarisHtml_(b, i, u.menyimpan); }).join("") + '</div>' +
    '<div class="cr-aksi"><button class="cr-btn" type="button" data-utuh="tambah"' + mati + '>+ 3 baris</button>' +
    '<button class="cr-btn cr-btn-utama" type="button" data-utuh="simpan"' + mati + '>' + (u.menyimpan ? "Menyimpan..." : "Simpan roll utuh") + '</button>' + pesan + '</div></div>';
  crUtuhPesanTampil_();
  crUtuhPerbarui_();
}
/** Sebab merah per baris TANPA membangun ulang isian -- fokus & kursor tetap (pola crPerbaruiTabel_). */
function crUtuhPerbarui_() {
  const R = crUtuhResolusi_(), w = crEl_("cr-utuh-daftar"); if (!w) return R;
  R.forEach(function (r) {
    const d = w.querySelector('.cr-utuh-baris[data-uid="' + r.b.uid + '"]'); if (!d) return;
    const sebab = r.kosong ? "" : r.galat.join(" ");
    d.classList.toggle("cr-utuh-salah", !!sebab);
    const gl = d.querySelector(".cr-utuh-galat"); if (gl) gl.textContent = sebab;
  });
  return R;
}
function crUtuhPesan_(teks, ok) { crUtuh_().pesan = teks ? { teks: teks, ok: !!ok } : null; crUtuhPesanTampil_(); }
function crUtuhPesanTampil_() {
  const el = crEl_("cr-utuh-pesan"), p = CR.utuh && CR.utuh.pesan; if (!el) return;
  if (!p) { el.className = "cr-pesan hidden"; el.textContent = ""; return; }
  el.className = "cr-pesan " + (p.ok ? "cr-pesan-ok" : "cr-pesan-galat"); el.textContent = p.teks;
}
function crUtuhKlik_(ev) {
  const t = ev.target && ev.target.closest ? ev.target.closest("[data-utuh],[data-utuh-hapus]") : null; if (!t) return;
  const u = crUtuh_(); if (u.menyimpan) return;
  if (t.hasAttribute("data-utuh-hapus")) {
    const id = t.getAttribute("data-utuh-hapus");
    u.baris = u.baris.filter(function (b) { return String(b.uid) !== id; });
    if (!u.baris.length) crUtuhTambah_(1);
    crRenderUtuh_(); return;
  }
  const a = t.getAttribute("data-utuh");
  if (a === "buka") { u.buka = !u.buka; crRenderUtuh_(); }
  else if (a === "tambah") { crUtuhTambah_(3); crRenderUtuh_(); }
  else if (a === "simpan") crUtuhSimpan_();
}
function crUtuhKetik_(ev) {
  const el = ev.target; if (!el || !el.getAttribute) return;
  const u = crUtuh_(); if (u.menyimpan) return;
  if (el.id === "cr-utuh-kode") { u.kode = el.value; return; }
  const f = el.getAttribute("data-u"); if (!f) return;
  const d = el.closest(".cr-utuh-baris"), uid = d ? d.getAttribute("data-uid") : "";
  const b = u.baris.filter(function (x) { return String(x.uid) === uid; })[0]; if (!b) return;
  b[f] = el.value;
  crUtuhPerbarui_();
}
/** Satu kiriman untuk semua baris (rute menerima daftar roll). Kunci isian dilepas saat server menjawab, DITAHAN saat jawaban hilang. */
async function crUtuhSimpan_() {
  const u = crUtuh_(), kw = crKwAktif_(); if (u.menyimpan || !kw || crKg_()) return;
  // Satu kiriman pada satu waktu: dua-duanya memuat ulang neraca sesudah selesai, dan muat ulang di TENGAH kiriman tabel gelaran
  // menggambar ulang tabelnya sementara crSimpanSemua masih memegang tombol lama (pasangannya ada di crSimpanSemua).
  if (CR.menyimpan) { crUtuhPesan_("Tabel gelaran sedang disimpan -- tunggu sampai selesai, lalu tekan Simpan roll utuh lagi.", false); return; }
  const R = crUtuhPerbarui_(), isi = R.filter(function (r) { return !r.kosong; });
  if (!isi.length) { crUtuhPesan_("Belum ada roll yang diisi.", false); return; }
  const salah = isi.filter(function (r) { return r.galat.length; });
  if (salah.length) { crUtuhPesan_(salah.length + " baris belum benar (baris " + salah.map(function (r) { return r.i + 1; }).join(", ") + ") -- lihat tulisan merah di barisnya. Belum ada yang dikirim.", false); return; }
  if (!String(kw.kain || "").trim()) { crUtuhPesan_("Kelompok ini tanpa jenis kain -- roll tidak bisa didaftarkan.", false); return; }
  const kode = String(u.kode || "").trim(), po = CR.po;
  const p = { idPurchaseOrder: po, roll: isi.map(function (r) { return { jenisKain: kw.kain, warna: kw.warna, noRoll: r.no, kodeKain: kode, panjangAwal: r.pj, satuan: "yds" }; }) };
  const nama = CR_KUNCI + ":utuh";
  p.idPermintaan = typeof rjdKunciIsian_ === "function" ? rjdKunciIsian_(nama, p) : String(Date.now()) + "-utuh";
  const daftar = isi.map(function (r) { return r.no; }).join(", ");
  u.menyimpan = true; u.pesan = { teks: "Menyimpan " + isi.length + " roll utuh ...", ok: true }; crRenderUtuh_();
  try {
    const d = await crKirim_("simpanRollKain", { payload: p });
    if (typeof rjdKunciLepas_ === "function") rjdKunciLepas_(nama);
    u.menyimpan = false; u.baris = [];
    u.pesan = { teks: d.sudahTercatat ? "Roll " + daftar + " SUDAH tersimpan sebelumnya -- kiriman tadi tidak dicatat dua kali." : (Number(d.tersimpan) || isi.length) + " roll utuh tersimpan: " + daftar + ".", ok: true };
    crRenderUtuh_();
    if (po === CR.po) crMuatPO_(false);
  } catch (e) {
    if (!e.jaringan && typeof rjdKunciLepas_ === "function") rjdKunciLepas_(nama);
    u.menyimpan = false;
    u.pesan = { teks: e.jaringan ? "Jawaban server tidak sampai -- roll MUNGKIN sudah tercatat. Tekan Simpan roll utuh lagi TANPA mengubah isian: server mengenali kiriman yang sama." : "Tidak tersimpan: " + e.message, ok: false };
    crRenderUtuh_();
  }
}
/** v472 (permintaan Femri 3 Des 2026): laporan cutting cetak = dokumen yang SAMA dengan tombol di Produksi > Rekap Kain
 *  (cetak.html?jenis=laporancutting; pilihan Internal / Untuk klien / Format klien ada di halaman itu), dibuka di TAB BARU. */
function crTombolCetak_(po) {
  return '<a class="cr-btn cr-cetak" href="/p/cetak.html?jenis=laporancutting&amp;id=' + encodeURIComponent(po || CR.po) + '" target="_blank" rel="noopener">&#128438; Cetak laporan cutting</a>';
}

// ---------- marker dari Produksi (v474, opsi A Femri 3 Des 2026) ----------
/* Halaman ini TIDAK membuat marker: form marker hidup di Produksi > Pola & Marker > Marker (berkas layout, susunan size, status,
 * pengganti), dan menyalinnya ke sini = dua form yang harus dijaga sama. Tombol "Buat / ubah marker" membuka Produksi di TAB BARU,
 * langsung di tab Marker untuk PO yang sama (?po=&tab=marker, dibaca spBukaTautan_ di simpro-spk.js; siapa yang boleh MENGISI tetap
 * aturan Produksi -- bagian pola). Saat tab ini aktif lagi, daftar marker dimuat ulang (getMarkerPO saja, bukan neraca), HANYA kalau
 * tombol itu pernah dipakai untuk PO ini (klik, klik tengah, klik kanan / tekan lama "Buka di tab baru") ATAU kain . warna terpilih
 * belum punya marker: tiap ganti aplikasi di HP memicu event yang sama, dan tanpa syarat itu tiap kali menembak server.
 * Isian tidak dibuang: tabel, roll utuh, tanggal & kode hidup di state dan dibawa crRenderForm_. Layar digambar ulang HANYA kalau
 * marker yang dipakai form BERUBAH (crSidikMarker_ -- dipakaiGelaran sengaja tidak ikut: gelaran operator lain bukan alasan
 * mengganggu yang sedang mengetik), tidak selama kiriman berjalan, dan tidak selama panel Tempel dari Excel terbuka (isinya hanya
 * di DOM) -- dua yang terakhir menunda, bukan membuang: kembali ke tab ini lagi mengulangnya. Fokus & kursor dipulihkan. */
function crTautanMarker_(po) { return "/p/produksi.html?po=" + encodeURIComponent(po || CR.po) + "&tab=marker"; }
function crTombolMarker_(teks) {
  return '<a class="cr-btn cr-marker-btn" href="' + crEsc_(crTautanMarker_()) + '" target="_blank" rel="noopener" title="Buka Produksi &gt; Marker untuk PO ini di tab baru">' +
    crEsc_(teks) + ' &#8599;</a>';
}
/** Judul tabel gelaran + tombol marker satu baris (flex-wrap: di HP tombolnya turun ke baris sendiri, pola kepala neraca). */
function crJudulForm_(kw) {
  return '<div class="cr-form-kepala"><h2 class="cr-judul">Catat gelaran &#8212; ' + crEsc_(kw.kain + " · " + kw.warna) + '</h2>' + crTombolMarker_("Buat / ubah marker") + '</div>';
}
function crMarkerKlik_(ev) {
  const t = ev.target && ev.target.closest ? ev.target.closest(".cr-marker-btn") : null;
  if (t && CR.po) CR.markerTunggu = CR.po;
}
function crMarkerSaatKembali_() {
  if (document.visibilityState === "hidden" || !CR.po || !CR.konteks) return;
  const kosong = !!crKwAktif_() && !crMarkerCocok_().length;
  if (CR.markerTunggu === CR.po || kosong) crMuatUlangMarker_();
}
/** Yang dipakai form & pilihan kain . warna dari jawaban getMarkerPO -- bukan seluruh jawaban (dipakaiGelaran, URL berkas). */
function crSidikMarker_(k) {
  if (!k) return "";
  return JSON.stringify([(k.marker || []).map(function (m) {
    return [m.idMarker, m.kodeMarker, m.status, m.pcsPerLapis, m.jenisKain, m.panjangMarker, m.allowancePerLapis, m.satuanPanjang, m.brand, m.artikel, m.style, m.komponen];
  }), k.daftarItem || [], k.jenisKain || [], k.warna || []]);
}
function crTempelTerbuka_() { const t = crEl_("cr-tempel"); return !!(t && !t.classList.contains("hidden")); }
/** Fokus & kursor sebelum digambar ulang -- marker dimuat ulang tepat saat orang kembali ke tab, yaitu saat ia mulai mengetik. */
function crFokusSimpan_() {
  const a = document.activeElement; if (!a || !a.closest || !a.closest("#cr-form, #cr-utuh")) return null;
  const baris = a.closest("[data-uid]");
  let s = null, e = null; try { s = a.selectionStart; e = a.selectionEnd; } catch (x) { /* jenis isian tanpa seleksi */ }
  return { id: a.id || "", f: a.getAttribute("data-f") || "", u: a.getAttribute("data-u") || "", uid: baris ? baris.getAttribute("data-uid") : "", s: s, e: e,
    marker: a.classList.contains("cr-marker-btn") };   // fokus tertinggal di tombol marker sesudah diklik -- tombol barunya yang difokus
}
function crFokusPulih_(k) {
  if (!k) return;
  let el = k.id ? crEl_(k.id) : null;
  if (!el && k.marker) el = document.querySelector("#cr-form .cr-marker-btn");
  if (!el && k.uid && (k.f || k.u)) el = document.querySelector('[data-uid="' + k.uid + '"] ' + (k.f ? '[data-f="' + k.f + '"]' : '[data-u="' + k.u + '"]'));
  if (!el || el.disabled || !el.focus) return;
  el.focus();
  if (k.s !== null && k.s !== undefined && el.setSelectionRange) { try { el.setSelectionRange(k.s, k.e); } catch (x) { /* date / select */ } }
}
/** getMarkerPO untuk PO terpilih; jawaban untuk PO yang sudah ditinggalkan, atau yang didahului muat ulang PO penuh, dibuang. */
function crMuatUlangMarker_() {
  const po = CR.po, urut = CR.urut;
  if (!po || !CR.konteks || CR.markerMemuat === po || crSibuk_()) return null;
  CR.markerMemuat = po;
  return crKirim_("getMarkerPO", { idPurchaseOrder: po }).then(function (d) {
    if (CR.markerMemuat === po) CR.markerMemuat = "";
    if (po !== CR.po || urut !== CR.urut || !CR.konteks) return;
    // Pesan galat milik muat ulang SEBELUMNYA dihapus hanya kalau masih pesan itu yang tampil (bukan galat muat PO).
    const pm = crEl_("cr-pesan-muat");
    if (CR.markerPesan && pm && pm.textContent === CR.markerPesan) crPesanMuat_("");
    CR.markerPesan = "";
    if (crSidikMarker_(d) === crSidikMarker_(CR.konteks)) return;
    if (crSibuk_() || crTempelTerbuka_()) return;
    const fokus = crFokusSimpan_();
    CR.konteks = d;
    crRenderPilihKw_(); crRenderForm_();
    crFokusPulih_(fokus);
  }, function (e) {
    if (CR.markerMemuat === po) CR.markerMemuat = "";
    if (po !== CR.po || urut !== CR.urut) return;
    CR.markerPesan = "Marker terbaru gagal dimuat: " + e.message + " Daftar marker yang tampil mungkin belum yang terbaru — kembali ke tab ini lagi untuk mencoba.";
    crPesanMuat_(CR.markerPesan);
  });
}

// ---------- mulai ----------
function crMulaiHalaman_() {
  crPasangKerangka_();
  const t = crBacaSesi_();   // sesi perangkat (ditaruh simpro-global.js) atau login Google yang masih berlaku
  if (t) { CR_ID_TOKEN = t; crMulai(); return; }
  crTampilLogin_("");
}
if (typeof rjdSaatDomSiap_ === "function") rjdSaatDomSiap_(crMulaiHalaman_);
else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", crMulaiHalaman_);
else crMulaiHalaman_();
