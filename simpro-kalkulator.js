/**
 * ============================================================
 * SIMPRO -- simpro-kalkulator
 * ============================================================
 * DIMUAT DI : kalkulator-harga.html (STAFF ONLY, area keuangan)
 * URUTAN    : simpro-global.js WAJIB dimuat lebih dulu -- file ini memakai
 *             rjdJagaHalaman & kawan-kawan dari sana.
 *
 * Backend   : action "hitungHargaPenawaran" di simpro-tracking-api.gs,
 *             handler khHandleHitungHarga di kalkulator-harga.gs.
 *             Backend adalah SATU-SATUNYA tempat rumus hidup -- file ini
 *             cuma mengirim masukan dan menggambar jawaban, supaya tidak
 *             pernah ada dua versi rumus yang bisa saling berbeda.
 *
 * v222: sesi tersimpan (db_session) + tombol Keluar + hamburger.
 * JANGAN diunggah ke Apps Script. Ini kode BROWSER, bukan server.
 */

const KH_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const KH_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";

let KH_ID_TOKEN = null;
let KH_PAYLOAD_TERAKHIR = null;   // dipakai tombol Simpan -- payload yang SAMA
let KH_SEDANG_HITUNG = false;

/* ============================================================
 * KERANGKA HALAMAN
 * ============================================================ */

function khShow(id){
  ["kh-login-box","kh-loading","kh-error","kh-isi"].forEach(function(x){
    var el = document.getElementById(x);
    if (el) el.classList.add("hidden");
  });
  var t = document.getElementById(id);
  if (t) t.classList.remove("hidden");
}

// NISAN v243: khTampilkanError dihapus -- nol pemanggil di JS maupun template Blogger.


/* NAMA HALAMAN (27 Des 2026, keputusan Femri): "Kalkulator Harga" jadi "Harga & Penawaran" dan pindah ke kelompok Order di menu, karena kalkulator cuma satu
   bagiannya: di bawahnya ada Penawaran, Harga klien, dan Kredit klien. Judul kotak masuk, tulisan kecil di atas judul halaman, dan kalimat di bawahnya milik
   template Blogger, jadi diganti dari sini tanpa tempel template. Nama di menu: RJD_MENU_SUSUNAN; di kotak Cari: RJD_CARI_TUJUAN (simpro-global.js). */
function khNamai_() {
  document.querySelectorAll(".kh-login-title, #kh-isi > .kh-eyebrow").forEach(function (el) { el.textContent = "Harga & Penawaran"; });   // ">": kartu Penjualan punya .kh-eyebrow sendiri
  const p = document.querySelector("#kh-isi > .kh-subjudul");   // yang lama menjanjikan angka menang per tingkat harga; tampilannya belum ada
  if (p) p.textContent = "Isi data pekerjaannya, lalu tekan Hitung Harga. Penawaran yang disimpan bisa dilanjutkan di bagian Penjualan di bawah, sampai jadi order.";
}
khNamai_();
if (typeof rjdSaatDomSiap_ === "function") rjdSaatDomSiap_(khNamai_);

/* ============================================================
 * SESI & KELUAR (v222)
 * ============================================================
 * Dulu halaman ini satu-satunya halaman staff tanpa sesi tersimpan dan tanpa
 * tombol Keluar: tiap buka harus login lagi, dan hamburger tidak pernah
 * muncul karena digate ke tombol Keluar yang tidak ada. Sekarang memakai
 * "db_session" yang sama dengan dashboard/produksi/jadwal, jadi login di satu
 * halaman berlaku di semua. */
function khBacaSesi_(){
  try {
    var raw = localStorage.getItem("db_session");
    if (!raw) return null;
    var d = JSON.parse(raw);
    if (!d.exp || d.exp * 1000 <= Date.now()) return null;
    return d.token;
  } catch (e) { return null; }
}
function khSimpanSesi_(token){
  try {
    var p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    localStorage.setItem("db_session", JSON.stringify({ token: token, exp: p.exp }));
  } catch (e) { /* private mode */ }
}
function khLogout(){
  KH_ID_TOKEN = null;
  try { localStorage.removeItem("db_session"); } catch (e) { /* private mode */ }
  if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect();
  var b = document.getElementById("kh-nav-logout");
  if (b) b.classList.add("hidden");
  khShow("kh-login-box");
}

function khHandleLogin(response){
  KH_ID_TOKEN = response.credential;
  khSimpanSesi_(response.credential);
  khShow("kh-loading");
  // Satpam halaman -- pola yang sama dengan laporan omset. Dibungkus typeof:
  // kalau simpro-global.js gagal dimuat, halaman tetap jalan; backend
  // (pastikanBoleh_ + penjaga staff di rute) tetap menolak data untuk yang
  // tidak berhak, jadi tidak ada yang bocor.
  if (typeof rjdJagaHalaman === "function") {
    rjdJagaHalaman(KH_ID_TOKEN, KH_API_URL, khTampilkanForm_);
  } else {
    khTampilkanForm_();
  }
}

function khTampilkanForm_(){
  var b = document.getElementById("kh-nav-logout");
  if (b) b.classList.remove("hidden");   // v222: sekaligus membuka hamburger (gate CSS)
  khShow("kh-isi");
  khBangunForm_();
  pjPasang_();   // v388: kartu Penjualan di bawah kisi (Tahap 8B)
  khMasukHalaman_();   // v496
}



/* khPilihJenis & KH_JENIS dipensiunkan (v130): jenis order jadi dropdown
   biasa (#kh-jenis) atas permintaan Femri -- lebih ringkas di baris tiga
   kolom, dan nilainya ikut draf otomatis seperti field lain. */

/* ============================================================
 * AUTO-HITUNG BERJEDA + DRAF FORM (v130)
 * ============================================================
 * Rumus hidup di server (latensi 1-3 dtk) -- menghitung per ketukan =
 * hasil berkedip dan respons balapan. Aturannya:
 * - jeda 1 dtk setelah perubahan terakhir, baru hitung;
 * - kalau hitungan lain sedang jalan, coba lagi 700 md kemudian
 *   (khHitung sudah menjaga diri lewat KH_SEDANG_HITUNG, jadi respons
 *   tidak pernah saling salip);
 * - form belum layak (qty kosong dsb.) -> diam, tanpa error mengganggu;
 * - tiap perubahan juga menyimpan DRAF ke localStorage: buka halaman
 *   lagi, isian terakhir kembali.
 */
let KH_AUTO_TIMER = null;

function khOnUbah_(){
  khSimpanDraf_();
  if (KH_AUTO_TIMER) clearTimeout(KH_AUTO_TIMER);
  KH_AUTO_TIMER = setTimeout(khAutoHitung_, 1000);
}

function khAutoHitung_(){
  if (KH_SEDANG_HITUNG) {   // let se-scope, BUKAN window.* (perbaikan dlm v130)
    KH_AUTO_TIMER = setTimeout(khAutoHitung_, 700);
    return;
  }
  const p = khSusunPayload_();
  const smv3 = (p.smvCutting || 0) + (p.smvSewing || 0) + (p.smvFinishing || 0);
  if (KH_GALAT_ANGKA.length) { khFormError_("Angka tidak terbaca: " + KH_GALAT_ANGKA.join(", ")); return; }   // K21-A HG-3: jangan hitung diam-diam
  if (!(p.qty > 0) || (!(smv3 > 0) && !p.artikel)) return;   // belum layak: diam
  khHitung();
}

/* ============================================================
 * PEMBANDING SMV (v132) -- menutup celah menawar MODEL BARU
 * ============================================================ */
let KH_PEMBANDING = [];

function khMuatPembanding_(){
  fetch(KH_API_URL, { method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: "getDaftarSmvArtikel", idToken: KH_ID_TOKEN }) })
  .then(function(r){ return r.json(); })
  .then(function(d){
    const sel = document.getElementById("kh-pembanding");
    if (!sel) return;
    if (d.error || !(d.daftar || []).length) {
      sel.innerHTML = '<option value="">' + (d.error ? "gagal memuat" :
        "belum ada resep artikel di arsip") + '</option>';
      return;
    }
    KH_PEMBANDING = d.daftar;
    window.KH_RASIO = d.rasio || null;
    khTampilRasio_();
    sel.innerHTML = '<option value="">-- pilih artikel serupa --</option>' +
      d.daftar.map(function(x, i){
        return '<option value="' + i + '">' + khEsc_(
          [x.artikel, x.style].filter(Boolean).join(" \u00b7 ")) +
          ' \u2014 ' + x.totalMenit + ' mnt' +
          (x.cakupan < 100 ? ' (resep ' + x.cakupan + '%)' : '') + '</option>';
      }).join("");
  })
  .catch(function(){ /* biarkan; dropdown tetap berpesan */ });
}

function khPakaiPembanding_(){
  const sel = document.getElementById("kh-pembanding");
  const x = KH_PEMBANDING[Number(sel && sel.value)];
  if (!x) return;
  document.getElementById("kh-smv-cut").value = x.cutting || "";
  document.getElementById("kh-smv-sew").value = x.sewing || "";
  document.getElementById("kh-smv-fin").value = x.finishing || "";
  if (x.cakupan < 100) {
    khFormError_("Resep pembanding baru terisi " + x.cakupan +
      "% \u2014 menitnya kemungkinan TERLALU RENDAH. Naikkan Model baru % lebih tebal.");
  } else {
    khFormError_("");
  }
  khOnUbah_();   // simpan draf + auto-hitung
}

function khTampilRasio_(){
  const w = document.getElementById("kh-rasio-wrap");
  const inf = document.getElementById("kh-rasio-info");
  if (!w || !inf || !window.KH_RASIO) return;
  const r = window.KH_RASIO;
  w.style.display = "";
  inf.innerHTML = "Tidak ada pembanding serupa? <b>Estimasi dari jumlah proses</b>: " +
    "median arsipmu <b>" + r.menitPerProses + " mnt/proses</b> (rentang " + r.p25 +
    "\u2013" + r.p75 + ", dari " + r.artikelDipakai + " artikel bercakupan tinggi). " +
    "Ini anak tangga paling kasar \u2014 pakai <b>Model baru %</b> tebal (15\u201325).";
}

function khEstimasiDariProses_(){
  const r = window.KH_RASIO;
  const n = parseFloat(String((document.getElementById("kh-jml-proses") || {}).value || "").replace(",", "."));
  if (!r || !(n > 0)) { khFormError_("Isi jumlah proses dulu (dari pecah proses model barunya)."); return; }
  const total = n * r.menitPerProses;
  const b1 = function (x) { return Math.round(x * 10) / 10; };
  document.getElementById("kh-smv-cut").value = b1(total * r.shareCutting);
  document.getElementById("kh-smv-sew").value = b1(total * r.shareSewing);
  document.getElementById("kh-smv-fin").value = b1(total * r.shareFinishing);
  khFormError_("Estimasi kasar dari " + n + " proses \u00d7 " + r.menitPerProses +
    " mnt (rentang total " + b1(n * r.p25) + "\u2013" + b1(n * r.p75) +
    " mnt). Naikkan Model baru % 15\u201325, dan timbang ulang begitu sampel jadi.");
  khOnUbah_();
}

const KH_DRAF_KUNCI = "kh_draf_v3";

function khSimpanDraf_(){
  try {
    const d = { jenis: KH_JENIS, isi: {} };
    document.querySelectorAll(".kh-grid > div input[id], .kh-grid > div select[id]").forEach(function (el) {
      if (el.value) d.isi[el.id] = el.value;
    });
    localStorage.setItem(KH_DRAF_KUNCI, JSON.stringify(d));
  } catch (e) { /* mode privat: biarkan */ }
}

function khPulihkanDraf_(){
  try {
    const raw = localStorage.getItem(KH_DRAF_KUNCI);
    if (!raw) return;
    const d = JSON.parse(raw);
    Object.keys(d.isi || {}).forEach(function (id) {
      const el = document.getElementById(id);
      if (el) el.value = d.isi[id];
    });
    if (d.jenis) { const s = document.getElementById("kh-jenis"); if (s) s.value = d.jenis; }
  } catch (e) { /* draf rusak: mulai bersih */ }
}

/**
 * v128: form dibangun ulang mengikuti REFERENSI Femri (20 Agu 2026) --
 * markup pindah ke sini (pola cangkang v115: template cuma wadah, isi
 * milik JS supaya rilis form berikutnya cukup satu file). Perubahan inti:
 * - SMV pecah per divisi (Cutting/Sewing/Finishing) -- dijumlah backend;
 * - BIAYA SEKALI JALAN = 4 kotak Rupiah langsung, menggantikan kunci
 *   "jenis artikel setup" yang kemarin terisi angka 1000000;
 * - ASUMSI PABRIK terlihat & bisa disetel (kosong = bawaan backend);
 * - jenis order jadi dua tombol; rumus TETAP seluruhnya di backend.
 */
function khBangunForm_(){
  const kolom = document.querySelector(".kh-grid > div");
  if (!kolom || document.getElementById("kh-smv-sew")) return;
  const F = function(label, id, ph, sub){
    return '<div class="kh-field"><label>' + label + '</label>' +
      (sub ? '<p class="kh-sub">' + sub + '</p>' : '') +
      '<input id="' + id + '" type="text" inputmode="decimal" placeholder="' + (ph || "") + '"/></div>';
  };
  kolom.innerHTML =
    '<div class="kh-card"><h2>Pekerjaan yang ditawar</h2>' +
      '<div class="kh-row3">' + F("Brand","kh-brand","") + F("Artikel","kh-artikel","") + F("Style","kh-style","") + '</div>' +
      '<div class="kh-field"><label>Menit kerja per pcs (SMV)</label>' +
        '<p class="kh-sub">Skala menit resep RJD. Kosongkan ketiganya untuk menarik dari resep Archive_PecahProses.</p>' +
        '<div class="kh-row3 kh-smvbox">' +
          '<div><input id="kh-smv-cut" inputmode="decimal" type="text"/><span>Cutting</span></div>' +
          '<div><input id="kh-smv-sew" inputmode="decimal" type="text"/><span>Sewing</span></div>' +
          '<div><input id="kh-smv-fin" inputmode="decimal" type="text"/><span>Finishing</span></div>' +
        '</div></div>' +
      '<div class="kh-field"><label>Pembanding SMV (untuk model baru)</label>' +
        '<p class="kh-sub">Model baru belum punya jejak menit? Ambil dari artikel serupa yang pernah jalan, lalu naikkan <b>Model baru %</b> 10\u201315 sebagai bantalan.</p>' +
        '<div style="display:flex;gap:8px">' +
          '<select id="kh-pembanding" style="flex:1"><option value="">-- muat daftar dulu --</option></select>' +
          '<button class="kh-btn" id="kh-pembanding-pakai" onclick="khPakaiPembanding_()" style="width:auto;padding:0 18px" type="button">Pakai</button>' +
        '</div>' +
        '<div id="kh-rasio-wrap" style="display:none;margin-top:10px">' +
          '<p class="kh-sub" id="kh-rasio-info"></p>' +
          '<div style="display:flex;gap:8px">' +
            '<input id="kh-jml-proses" inputmode="numeric" placeholder="jumlah proses (dari pecah proses)" style="flex:1" type="text"/>' +
            '<button class="kh-btn" onclick="khEstimasiDariProses_()" style="width:auto;padding:0 18px" type="button">Estimasi</button>' +
          '</div>' +
        '</div></div>' +
      '<div class="kh-row3">' + F("Qty (pcs)","kh-qty","wajib \u2014 mis. 1000") +
        '<div class="kh-field"><label>Jenis order</label>' +
          '<select id="kh-jenis"><option value="CMT">CMT</option><option value="Maklon">Maklon</option></select></div>' +
        F("Margin target %","kh-margin","bawaan 20") + '</div>' +
    '</div>' +
    '<div class="kh-card"><h2>Bahan &amp; jasa luar (Rp per pcs)</h2>' +
      F("Kain","kh-kain","bawaan 0 \u2014 kain dari klien","konsumsi marker &#215; harga kain. Nol untuk CMT &#8212; kain dari klien.") +
      F("Aksesoris","kh-aks","mis. 3500","benang, kancing, label, hangtag, poly &#8212; PER PCS. Kosongkan untuk otomatis dari resep dan Harga aksesoris di Data Master.") +
      F("Jasa luar","kh-jasa","bawaan 0","bordir / sablon / printing / wash pihak ketiga, per pcs.") +
    '</div>' +
    '<div class="kh-card"><h2>Biaya sekali jalan (Rp)</h2>' +
      '<p class="kh-sub">Dikeluarkan sekali berapa pun jumlah ordernya, lalu dibagi ke seluruh pcs. Inilah sebabnya 50 pcs tidak boleh sama harganya dengan 5.000 pcs. Kosong semua = ambil dari SD Biaya Setup.</p>' +
      '<div class="kh-row2">' + F("Sample &amp; approval","kh-set-sample","mis. 450000") + F("Marker &amp; pola","kh-set-marker","mis. 250000") + '</div>' +
      '<div class="kh-row2">' + F("Setel lini / ganti model","kh-set-lini","mis. 600000") + F("Administrasi &amp; kirim","kh-set-admin","mis. 300000") + '</div>' +
    '</div>' +
    '<div class="kh-card"><h2>Risiko &amp; keadaan</h2>' +
      '<div class="kh-row2">' + F("Reject / rework %","kh-reject","bawaan 3") + F("Termin pembayaran (hari)","kh-termin","bawaan 0 \u2014 lunas di muka") + '</div>' +
      '<div class="kh-row2">' + F("Model baru %","kh-belajar","bawaan 0","kurva belajar; 0 untuk artikel rutin") + F("Kesulitan bahan %","kh-bahan","bawaan 0","licin / stretch / motif matching") + '</div>' +
    '</div>' +
    '<div class="kh-card"><h2>Asumsi pabrik</h2>' +
      '<p class="kh-sub">Kosong = bawaan sistem. Isi untuk simulasi &#8212; angka-angka ini menentukan seluruh harga di sebelah kanan.</p>' +
      '<div class="kh-row2">' + F("Upah borongan / bulan (Rp)","kh-upah-bulan","bawaan sistem") + F("Biaya tetap / bulan (Rp)","kh-tetap-bulan","bawaan sistem") + '</div>' +
      '<div class="kh-row3">' + F("Kapasitas menit / bulan","kh-kapasitas","mis. 472500") + F("Efisiensi lini %","kh-efisiensi","bawaan 50") + F("Bunga modal / bulan %","kh-bunga","bawaan 1,5") + '</div>' +
    '</div>' +
    '<button class="kh-btn" id="kh-btn-hitung" onclick="khHitung()" type="button">Hitung Harga</button>' +
    '<div class="kh-form-error" id="kh-form-error"></div>';

  // v130: draf terakhir dikembalikan, lalu SEMUA perubahan input memicu
  // auto-hitung berjeda (lihat khOnUbah_). Tombol tetap ada sebagai jangkar.
  khPulihkanDraf_();
  khMuatPembanding_();
  kolom.addEventListener("input", khOnUbah_);
  kolom.addEventListener("change", khOnUbah_);   // select tidak selalu memicu "input"
    // Perbaikan v129: tombol memakai kelas & id LAMA (kh-btn / kh-btn-hitung)
    // -- khHitung men-disable lewat id itu dan CSS-nya menempel di kelas itu;
    // versi v128 memakai nama baru: gaya hilang & khHitung mati di baris
    // pertama (null.disabled), klik terasa diam. Kotak error juga sempat
    // berkelas "hidden" global (!important) yang mengalahkan .tampil.
}

window.onload = function(){
  // v222: sesi tersimpan dari halaman lain -> langsung masuk tanpa tombol Google.
  var sesi = khBacaSesi_();
  if (sesi) {
    KH_ID_TOKEN = sesi;
    khShow("kh-loading");
    if (typeof rjdJagaHalaman === "function") rjdJagaHalaman(KH_ID_TOKEN, KH_API_URL, khTampilkanForm_);
    else khTampilkanForm_();
    return;
  }
  if (window.google && google.accounts && google.accounts.id) {
    google.accounts.id.initialize({
      client_id: KH_OAUTH_CLIENT_ID,
      callback: khHandleLogin
    });
    google.accounts.id.renderButton(
      document.getElementById("kh-google-signin-btn"),
      { theme: "outline", size: "large", text: "signin_with" }
    );
  }
};

/* ============================================================
 * MASUKAN
 * ============================================================ */

function khNilai_(id){
  var el = document.getElementById(id);
  return el ? String(el.value || "").trim() : "";
}

/* K21-A HG-3: medan RUPIAH (dan qty/kapasitas) dibaca dengan tata bahasa buku kas (ksParseRp_, v361): titik = ribuan,
   koma = sen. Dulu parseFloat membaca '25.000' sebagai 25 -- harga kain Rp 25.000/pcs jadi Rp 25 TANPA peringatan,
   harga tawar turun Rp 36.985/pcs (probe audit: Rp 18,5 jt per order 500 pcs). Ketikan yang tidak terbaca DITOLAK
   dengan nama medannya, bukan dianggap nol. Medan menit & persen tetap desimal biasa (12,5 = 12.5). */
var KH_GALAT_ANGKA = [];
function khParseRp_(v){
  var t = String(v === null || v === undefined ? "" : v).trim().replace(/^Rp\s*/i, "").replace(/\s+/g, "");
  if (t === "") return 0;
  if (/^\d+\.\d{1,2}$/.test(t)) return Math.round(Number(t) * 100) / 100;
  if (!/^(\d{1,3}(\.\d{3})*|\d+)(,\d{1,2})?$/.test(t)) return NaN;
  var bagian = t.split(","), utuh = bagian[0].replace(/\./g, ""), sen = (bagian[1] || "");
  while (sen.length < 2) sen += "0";
  return Math.round((Number(utuh) + Number(sen) / 100) * 100) / 100;
}
function khRp_(id, label){
  var mentah = khNilai_(id), n = khParseRp_(mentah);
  if (!isFinite(n)) { KH_GALAT_ANGKA.push((label || id) + " '" + mentah + "'"); return 0; }
  return n > 0 ? n : 0;
}

function khAngka_(id){
  var n = parseFloat(String(khNilai_(id)).replace(",", "."));
  return isFinite(n) && n > 0 ? n : 0;
}

function khJenisGanti(){
  var maklon = khNilai_("kh-jenis") === "Maklon";
  document.getElementById("kh-field-kain").style.display = maklon ? "" : "none";
}

function khFormError_(pesan){
  var el = document.getElementById("kh-form-error");
  el.textContent = pesan || "";
  el.classList.toggle("tampil", !!pesan);
}

function khSusunPayload_(){
  KH_GALAT_ANGKA = [];
  return {
    action: "hitungHargaPenawaran",
    idToken: KH_ID_TOKEN,
    brand: khNilai_("kh-brand"),
    artikel: khNilai_("kh-artikel"),
    style: khNilai_("kh-style"),
    qty: khRp_("kh-qty", "Qty"),
    jenisOrder: khNilai_("kh-jenis") || "CMT",
    smvCutting: khAngka_("kh-smv-cut"),
    smvSewing: khAngka_("kh-smv-sew"),
    smvFinishing: khAngka_("kh-smv-fin"),
    kainPerPcs: khRp_("kh-kain", "Kain"),
    aksesorisManualPerPcs: khRp_("kh-aks", "Aksesoris"),
    jasaLuarPerPcs: khRp_("kh-jasa", "Jasa luar"),
    setupSample: khRp_("kh-set-sample", "Setup sample"),
    setupMarker: khRp_("kh-set-marker", "Setup marker"),
    setupLini: khRp_("kh-set-lini", "Setup lini"),
    setupAdmin: khRp_("kh-set-admin", "Setup admin"),
    asumsiUpahBulanan: khRp_("kh-upah-bulan", "Upah bulanan"),
    asumsiBiayaTetapBulanan: khRp_("kh-tetap-bulan", "Biaya tetap bulanan"),
    asumsiKapasitasMenit: khRp_("kh-kapasitas", "Kapasitas menit"),
    asumsiEfisiensiPersen: khAngka_("kh-efisiensi"),
    asumsiBungaPersen: khAngka_("kh-bunga"),
    marginPersen: khAngka_("kh-margin"),
    rejectPersen: khAngka_("kh-reject"),
    belajarPersen: khAngka_("kh-belajar"),
    bahanPersen: khAngka_("kh-bahan"),
    terminHari: khAngka_("kh-termin")
  };
}

/* ============================================================
 * HITUNG
 * ============================================================ */

function khHitung(){
  if (KH_SEDANG_HITUNG) return;
  khFormError_("");

  var p = khSusunPayload_();
  if (KH_GALAT_ANGKA.length) { khFormError_("Angka tidak terbaca: " + KH_GALAT_ANGKA.join(", ") +
    ". Titik untuk ribuan, koma untuk sen -- 25.000 atau 25000 (bukan 25.00.0)."); return; }   // K21-A HG-3
  if (!(p.qty > 0)) { khFormError_("Qty wajib diisi."); return; }
  // v129: payload v3 mengirim SMV per divisi, bukan smvManual tunggal.
  var smv3 = (p.smvCutting || 0) + (p.smvSewing || 0) + (p.smvFinishing || 0);
  if (!(smv3 > 0) && !p.artikel) {
    khFormError_("Isi menit SMV (Cutting/Sewing/Finishing), atau isi nama Artikel supaya menitnya ditarik dari resep.");
    return;
  }

  KH_SEDANG_HITUNG = true;
  var btn = document.getElementById("kh-btn-hitung");
  btn.disabled = true; btn.textContent = "Menghitung...";
  document.getElementById("kh-simpan-ok").classList.remove("tampil");

  fetch(KH_API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(p)
  })
  .then(function(r){ return r.json(); })
  .then(function(d){
    if (d.error) { khFormError_(d.error); return; }
    KH_PAYLOAD_TERAKHIR = p;
    KH_HASIL_TERAKHIR = d.hasil; KH_ID_QUOTE_TERAKHIR = "";   // v388: hasil untuk penawaran; idQuote baru sesudah Simpan
    khRender_(d.hasil);
    if (document.getElementById("pj-wadah") && PJ_TAB === "penawaran") pjRender_();
  })
  .catch(function(e){
    khFormError_("Gagal menghubungi server: " + String(e && e.message ? e.message : e));
  })
  .finally(function(){
    KH_SEDANG_HITUNG = false;
    btn.disabled = false; btn.textContent = "Hitung Harga";
  });
}

/* ============================================================
 * GAMBAR HASIL
 * ============================================================ */

function khRp(n){
  if (!isFinite(n)) return "-";
  return "Rp " + Math.round(n).toLocaleString("id-ID");
}
function khRentang_(a, b){
  return khRp(a) + " - " + Math.round(b).toLocaleString("id-ID");
}
function khEsc_(s){
  return String(s || "").replace(/[&<>"']/g, function(c){
    return { "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c];
  });
}

function khRender_(h){
  var wadah = document.getElementById("kh-hasil");
  var html = "";

  /* ---------- hero ---------- */
  html += "<div class='kh-hero'>";
  html += "<div class='kh-lbl'>Harga tawar per pcs (margin " +
    Math.round(h.harga.marginPersen) + "%)</div>";
  html += "<div class='kh-big'>" + khRentang_(h.harga.tawarMin, h.harga.tawarMax) +
    " <small>/ pcs</small></div>";
  html += "<div class='kh-lbl'>Harga lantai " +
    khRentang_(h.harga.lantaiMin, h.harga.lantaiMax) +
    " &middot; di bawah ini rugi</div>";
  html += "<div class='kh-hero-row'>";
  html += "<div><div class='kh-lbl'>Nilai order</div><div class='kh-v'>" +
    khRentang_(h.keputusan.nilaiOrderMin, h.keputusan.nilaiOrderMax) + "</div></div>";
  html += "<div><div class='kh-lbl'>Laba order</div><div class='kh-v'>" +
    khRentang_(h.keputusan.labaOrderMin, h.keputusan.labaOrderMax) + "</div></div>";
  html += "<div><div class='kh-lbl'>Kontribusi / menit</div><div class='kh-v'>" +
    khRp(h.keputusan.kontribusiPerMenit) + "</div></div>";
  html += "</div></div>";

  /* ---------- susunan biaya, dengan bar proporsi (gaya prototipe) ---------- */
  var dasar = h.harga.lantaiMax > 0 ? h.harga.lantaiMax : 1;
  var smvKet = h.smv.sumber === "resep"
    ? (Math.round(h.smv.efektif * 10) / 10) + " mnt dari resep" +
      (h.smv.prosesTotal ? ", " + h.smv.prosesTerisi + "/" + h.smv.prosesTotal + " proses" : "")
    : (Math.round(h.smv.efektif * 10) / 10) + " mnt (manual) x " + khRp(h.tarif.upahPerMenit) + "/mnt";

  var baris = [
    ["Upah borongan", h.perPcs.upah, h.perPcs.upah, "var(--terra)", smvKet],
    ["Overhead pabrik", h.perPcs.overheadMin, h.perPcs.overheadMax, "var(--navy-soft)",
      (Math.round(h.smv.efektif / h.tarif.efisiensi * 10) / 10) + " mnt kapasitas @ efisiensi " +
      Math.round(h.tarif.efisiensi * 100) + "%"],
    ["Kain", h.perPcs.kain, h.perPcs.kain, "var(--gold)", "Maklon"],
    ["Aksesoris", h.perPcs.aksesoris, h.perPcs.aksesoris, "var(--sky)",
      "sumber: " + h.perPcs.sumberAksesoris],
    ["Jasa luar", h.perPcs.jasaLuar, h.perPcs.jasaLuar, "var(--emerald)", "bordir / sablon / wash"],
    ["Biaya sekali jalan", h.perPcs.setup, h.perPcs.setup, "var(--amber)",
      khRp(h.perPcs.setupTotal) + " : " + h.identitas.qty.toLocaleString("id-ID") + " pcs"]
  ];

  html += "<div class='kh-card'><h2>Susunan biaya per pcs</h2><table class='kh-tabel'>";
  baris.forEach(function(b){
    if (!(b[2] > 0.5)) return;
    var f = Math.min(1, b[2] / dasar);
    html += "<tr><td><b>" + khEsc_(b[0]) + "</b>" +
      "<div class='kh-bar'><i style='width:" + (f * 100).toFixed(1) + "%;background:" + b[3] + "'></i></div>" +
      "<span class='kh-sub'>" + khEsc_(b[4]) + "</span></td>" +
      "<td>" + (b[1] === b[2] ? khRp(b[1]) : khRentang_(b[1], b[2])) +
      "<div class='kh-sub' style='text-align:right'>" + Math.round(b[2] / dasar * 100) + "%</div></td></tr>";
  });
  html += khBaris_("Cadangan reject", h.perPcs.rejectPersen + "% dari output", "(pembagi)");
  html += khBaris_("Modal kerja", "termin pembayaran",
    khRentang_(h.perPcs.modalKerjaMin, h.perPcs.modalKerjaMax));
  html += "<tr class='kh-tot'><td>Harga lantai</td><td>" +
    khRentang_(h.harga.lantaiMin, h.harga.lantaiMax) + "</td></tr>";
  html += "<tr class='kh-tot' style='border-top:1px dashed var(--line,#E5E0D6)'><td>Harga tawar @ " +
    Math.round(h.harga.marginPersen) + "%</td><td>" +
    khRentang_(h.harga.tawarMin, h.harga.tawarMax) + "</td></tr>";
  html += "</table>";

  if (h.peringatan && h.peringatan.length) {
    html += "<div class='kh-warn'><b>Periksa sebelum menawar:</b><ul>";
    h.peringatan.forEach(function(p){ html += "<li>" + khEsc_(p) + "</li>"; });
    html += "</ul></div>";
  }
  html += "</div>";

  /* ---------- kurva harga menurut jumlah ---------- */
  if (h.kurva && h.kurva.length > 2) {
    html += "<div class='kh-card'><h2>Harga menurut jumlah order</h2>" +
      khGambarKurva_(h.kurva, h.identitas.qty) +
      "<div class='kh-legend'><span><i style='background:var(--terra)'></i>harga tawar (batas atas)</span>" +
      "<span><i style='background:var(--navy-soft)'></i>jumlah yang sedang dihitung</span></div>" +
      "<div class='kh-note'>" + khKurvaCatatan_(h.kurva) + "</div></div>";
  }

  /* ---------- beban kapasitas ---------- */
  var kapHari = h.tarif.kapasitasMenitBulan / 25;
  var hariPenuh = kapHari > 0 ? h.keputusan.menitOrderTotal / kapHari : 0;
  html += "<div class='kh-card'><h2>Beban kapasitas &amp; waktu</h2>";
  html += khKv_("Menit kapasitas yang dimakan order ini",
    Math.round(h.keputusan.menitOrderTotal).toLocaleString("id-ID") + " mnt");
  html += khKv_("Porsi kapasitas sebulan",
    (Math.round(h.keputusan.bebanKapasitasBulan * 1000) / 10) + "%");
  html += khKv_("Kalau seluruh pabrik dikerahkan",
    (Math.round(hariPenuh * 10) / 10) + " hari kerja");
  html += khKv_("Kalau berbagi dengan 2 order lain",
    Math.ceil(hariPenuh * 3) + " hari kerja");
  html += "<div class='kh-note'><b>Kontribusi " + khRp(h.keputusan.kontribusiPerMenit) +
    " per menit</b> adalah pembanding antar order yang sebenarnya, bukan margin persen. " +
    "Saat kapasitas penuh (Januari sd Maret) yang langka bukan uang tapi menit; " +
    "di musim sepi, terima yang kontribusinya masih di atas tarif overhead (" +
    khRp(h.tarif.ohMaxPerMenit) + "/mnt), karena biaya tetap jalan terus entah ada order atau tidak.</div>";
  html += "</div>";

  wadah.innerHTML = html;
  document.getElementById("kh-btn-simpan").classList.remove("hidden");
}

/* SVG kurva -- data dari backend, di sini murni menggambar. */
function khGambarKurva_(kurva, qtyAktif){
  var W = 620, H = 210, PL = 56, PR = 14, PT = 14, PB = 26;
  var vals = kurva.map(function(p){ return p.tawarMax; });
  var maks = Math.max.apply(null, vals) * 1.06;
  var min = Math.min.apply(null, vals) * 0.92;
  function lx(i){ return PL + (W - PL - PR) * (i / (kurva.length - 1)); }
  function ly(v){ return PT + (H - PT - PB) * (1 - (v - min) / Math.max(1, maks - min)); }

  var s = "<svg viewBox='0 0 " + W + " " + H + "' width='100%' role='img' " +
    "aria-label='Harga per pcs menurun seiring jumlah order membesar'>";
  [0, .5, 1].forEach(function(f){
    var v = min + (maks - min) * f, y = ly(v);
    s += "<line x1='" + PL + "' y1='" + y.toFixed(1) + "' x2='" + (W - PR) +
      "' y2='" + y.toFixed(1) + "' stroke='#EFEAE0' stroke-width='1'/>" +
      "<text x='" + (PL - 6) + "' y='" + (y + 3).toFixed(1) +
      "' text-anchor='end' class='kh-svg-t'>" + Math.round(v / 1000) + "rb</text>";
  });
  var d = kurva.map(function(p, i){
    return (i ? "L" : "M") + lx(i).toFixed(1) + " " + ly(p.tawarMax).toFixed(1);
  }).join(" ");
  s += "<path d='" + d + "' fill='none' stroke='#BD4335' stroke-width='2.5' stroke-linejoin='round'/>";
  kurva.forEach(function(p, i){
    var tanda = p.qty === qtyAktif;
    var tampilLabel = tanda || p.qty === 50 || p.qty === 500 || p.qty === 5000;
    if (tanda || tampilLabel) {
      s += "<circle cx='" + lx(i).toFixed(1) + "' cy='" + ly(p.tawarMax).toFixed(1) +
        "' r='" + (tanda ? 5 : 3.2) + "' fill='" + (tanda ? "#2A3754" : "#BD4335") + "'/>";
    }
    if (tampilLabel) {
      s += "<text x='" + lx(i).toFixed(1) + "' y='" + (H - 8) +
        "' text-anchor='middle' class='kh-svg-t'>" +
        p.qty.toLocaleString("id-ID") + "</text>";
    }
  });
  s += "</svg>";
  return s;
}

function khKurvaCatatan_(kurva){
  var kecil = kurva[0], besar = kurva[kurva.length - 1];
  var selisih = kecil.tawarMax > 0 ? (kecil.tawarMax - besar.tawarMax) / kecil.tawarMax : 0;
  return "Order " + kecil.qty + " pcs berongkos " + khRp(kecil.tawarMax) +
    " per pcs; " + besar.qty.toLocaleString("id-ID") + " pcs cukup " +
    khRp(besar.tawarMax) + " -- selisih " + Math.round(selisih * 100) +
    "%, seluruhnya dari biaya sekali jalan yang dibagi lebih sedikit kepala. " +
    "Kalkulator lama memberi angka datar berapa pun jumlahnya; itu sebabnya " +
    "order kecil selalu terasa capek tapi tidak terasa untungnya.";
}

function khKv_(label, nilai){
  return "<div class='kh-kv'><span>" + khEsc_(label) + "</span><b>" + nilai + "</b></div>";
}

function khBaris_(judul, sub, nilai){
  return "<tr><td>" + khEsc_(judul) +
    (sub ? "<div class='kh-sub'>" + khEsc_(sub) + "</div>" : "") +
    "</td><td>" + nilai + "</td></tr>";
}

/* ============================================================
 * SIMPAN QUOTE
 * ============================================================ */

function khSimpan(){
  if (!KH_PAYLOAD_TERAKHIR) return;
  var btn = document.getElementById("kh-btn-simpan");
  btn.disabled = true; btn.textContent = "Menyimpan...";

  // Payload PERSIS yang tadi dihitung + tanda simpan. Kalau input diubah
  // setelah hitung, yang tersimpan tetap yang terakhir DIHITUNG -- angka di
  // layar dan angka di SD Quote tidak boleh bisa berbeda.
  var p = Object.assign({}, KH_PAYLOAD_TERAKHIR, { simpan: true });

  fetch(KH_API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(p)
  })
  .then(function(r){ return r.json(); })
  .then(function(d){
    if (d.error) { khFormError_(d.error); return; }
    var ok = document.getElementById("kh-simpan-ok");
    KH_ID_QUOTE_TERAKHIR = d.idQuote || "";   // v388: penawaran berikutnya MENGANGKAT baris ini (kolom diisi di tempat)
    ok.textContent = "Tersimpan ke SD Quote: " + (d.idQuote || "(tanpa ID)") +
      ". Jadikan penawaran bernomor di kartu Penjualan di bawah.";
    ok.classList.add("tampil");
  })
  .catch(function(e){ khFormError_("Gagal menyimpan: " + String(e && e.message ? e.message : e)); })
  .finally(function(){ btn.disabled = false; btn.textContent = "Simpan sebagai Penawaran"; });
}


/* ============================================================================
 * ROADMAP-ERP Tahap 8 sub-rilis B (v388, butuh gs >= @424) -- PENJUALAN di halaman kalkulator: kartu di bawah kisi
 * (dibuat JS, template tidak disentuh) dengan tiga tab. PENAWARAN: buat dari pekerjaan yang sedang dihitung (brand/
 * artikel/style/jenis dari form; harga tawar diusulkan dari harga klien berlaku, lalu harga tawar hasil terakhir --
 * usulan, bukan paksaan) + warna & qty per size; daftar penawaran dengan aksi Terkirim / Disetujui (alasan wajib bila
 * di bawah minimum, server yang memutuskan siapa boleh) / Batal / Perpanjang / Jadikan order. HARGA KLIEN: master harga
 * khusus ber-Berlaku Sejak. KREDIT KLIEN: piutang vs batas & hari, invoice yang telat. Semua aksi tulis: satu kunci
 * isian (rjdKunciIsian_), tombol dikunci selama menunggu, jawaban yang disusul dibuang, jalur gagal berbicara.
 * ========================================================================== */
let PJ_DATA = null, PJ_URUT = 0, PJ_STATUS = "", PJ_TAB = "penawaran", PJ_SIBUK = false, PJ_PESAN = null, PJ_HARGA = null, PJ_KREDIT = null, PJ_KLIEN_FILTER = "";
let KH_HASIL_TERAKHIR = null, KH_ID_QUOTE_TERAKHIR = "";
const PJ_SIZE = ["XS", "S", "M", "L", "XL", "2XL", "3XL"];

function pjE_(s) { return rjdEscapeHtml_(s === null || s === undefined ? "" : String(s)); }
function pjRp_(n) { return "Rp " + Math.round(Number(n) || 0).toLocaleString("id-ID"); }
function pjKirim_(action, payload) {
  return fetch(KH_API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ idToken: KH_ID_TOKEN, action: action, payload: payload || {} }) })
    .then(function (r) { return r.text(); })
    .then(function (teks) {
      let d; try { d = JSON.parse(teks); } catch (e) { throw new Error("Jawaban server tidak terbaca: " + String(teks || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 60)); }
      if (!d || !d.success) throw new Error((d && d.error) || "Permintaan ditolak server.");
      return d;
    });
}
function pjPesanGagal_(e, apa) {
  const t = String(e && e.message || e);
  return /Failed to fetch|NetworkError|jaringan/i.test(t) ? apa + " tidak sampai ke server -- sambungan terputus di tengah jalan. Coba lagi." : t;
}
/** Dipanggil sesudah login (khTampilkanForm_): memasang kartu di bawah kisi kalkulator. Idempoten. */
/* v496 -- ANIMASI MASUK (rjdMasuk_): kartu Penjualan saat halaman dibuka (kisi form + hasil SUDAH masuk sendiri lewat .kh-grid { animation:
 * khMasuk } di CSS halaman ini -- tidak diberi atribut, supaya tidak dua animasi pada isi yang sama); isi kartu Penjualan saat TAB-nya
 * DIGANTI -- kalau tab itu masih memuat, isinya masuk SEKALI saat datanya tiba (pjRender_ menulis ulang seluruh kartu, jadi animasi yang
 * dimulai lebih awal terpotong). TIDAK: hasil hitung (dihitung otomatis 1 detik sesudah mengetik), muat ulang sesudah aksi / saringan
 * klien, cek kredit, tab yang sama ditekan lagi. */
let PJ_MASUK_TUNGGU = false;
function khMasukTampak_(el) { return el.nodeType === 1 && el.getClientRects().length > 0; }
function khMasukHalaman_() {
  if (typeof rjdMasuk_ !== "function") return;
  const kartu = Array.prototype.filter.call(document.querySelectorAll("#pj-wadah"), khMasukTampak_);
  if (kartu.length) rjdMasuk_(kartu, { akar: "blok" });
}
function pjMasuk_() {
  PJ_MASUK_TUNGGU = false;
  const W = document.getElementById("pj-wadah"); if (typeof rjdMasuk_ !== "function" || !W) return;
  const blok = Array.prototype.filter.call(W.children, function (c) { return khMasukTampak_(c) && !c.classList.contains("pj-tabs"); });
  if (blok.length) rjdMasuk_(blok, { akar: "blok", baris: "tbody > tr" });
}
function pjMasukTiba_() { if (PJ_MASUK_TUNGGU) pjMasuk_(); }
function pjPasang_() {
  if (document.getElementById("pj-wadah")) return;
  const grid = document.querySelector(".kh-grid"); if (!grid || !grid.parentNode) return;
  const el = document.createElement("div"); el.id = "pj-wadah"; el.className = "kh-card pj-wadah";
  grid.parentNode.insertBefore(el, grid.nextSibling);
  pjRender_(); pjMuat_();   // daftar klien untuk form penawaran datang dari getPenawaran -- tanpa ini select klien kosong (ditemukan jalan133 A1)
}
function pjTab(tab) {
  const ganti_ = tab !== PJ_TAB;
  PJ_TAB = tab; pjRender_(); if (tab === "penawaran" && !PJ_DATA) pjMuat_(); if (tab === "harga" && !PJ_HARGA) pjMuatHarga_();
  if (ganti_) { if (PJ_STATUS === "memuat") PJ_MASUK_TUNGGU = true; else pjMasuk_(); }   // v496
}
function pjPesan_(teks, galat) {
  PJ_PESAN = teks ? { teks: teks, galat: !!galat } : null;
  const el = document.getElementById("pj-pesan"); if (el) { el.textContent = teks || ""; el.className = "pj-pesan" + (galat ? " pj-galat" : (teks ? " pj-ok" : "")); }
}
function pjMuat_() {
  const urut = ++PJ_URUT; PJ_STATUS = "memuat"; pjRender_();
  pjKirim_("getPenawaran", PJ_KLIEN_FILTER ? { idKlien: PJ_KLIEN_FILTER } : {})
    .then(function (d) { if (urut !== PJ_URUT) return; PJ_DATA = d; PJ_STATUS = ""; pjRender_(); pjMasukTiba_(); })
    .catch(function (e) { if (urut !== PJ_URUT) return; PJ_STATUS = pjPesanGagal_(e, "Daftar penawaran"); pjRender_(); pjMasukTiba_(); });
}
function pjMuatHarga_() {
  const urut = ++PJ_URUT; PJ_STATUS = "memuat"; pjRender_();
  pjKirim_("getHargaKlien", {}).then(function (d) { if (urut !== PJ_URUT) return; PJ_HARGA = d; PJ_STATUS = ""; pjRender_(); pjMasukTiba_(); })
    .catch(function (e) { if (urut !== PJ_URUT) return; PJ_STATUS = pjPesanGagal_(e, "Harga klien"); pjRender_(); pjMasukTiba_(); });
}
function pjFilterKlien(id) { PJ_KLIEN_FILTER = String(id || ""); PJ_DATA = null; pjMuat_(); }
/** Satu jalur untuk semua aksi tulis: kunci sibuk, pesan, muat ulang. `sesudah(d)` -> teks pesan. */
/** Jawabannya untuk kartu melayang (rjdKartu_, 15 Des 2026): true = tersimpan, teks = sebab gagal yang tampil di kartu. */
function pjAksi_(action, payload, sesudah, muatUlang) {
  if (PJ_SIBUK) return Promise.resolve("Yang tadi masih diproses, tunggu sebentar.");
  PJ_SIBUK = true; pjPesan_("Mengirim...", false); pjRender_();
  return pjKirim_(action, payload).then(function (d) {
    PJ_SIBUK = false; PJ_PESAN = { teks: sesudah(d), galat: false };
    if (muatUlang === "harga") { PJ_HARGA = null; pjMuatHarga_(); } else { PJ_DATA = null; pjMuat_(); }
    return true;
  }).catch(function (e) { PJ_SIBUK = false; pjPesan_(pjPesanGagal_(e, "Permintaan"), true); pjRender_(); return pjPesanGagal_(e, "Permintaan"); });
}
function pjV_(id) { const el = document.getElementById(id); return el ? String(el.value || "").trim() : ""; }
function pjAngka_(v) { return khParseRp_(v); }
/** Isian form penawaran -> payload buatPenawaran (identitas pekerjaan dari form kalkulator). */
function pjKumpulPenawaran_() {
  const warna = [];
  document.querySelectorAll("#pj-warna tr.pj-warna-baris").forEach(function (tr) {
    const nama = String(tr.querySelector(".pj-warna-nama").value || "").trim(), sizeQty = {};
    tr.querySelectorAll("input[data-size]").forEach(function (i) { const q = Number(String(i.value || "").replace(/\./g, "").replace(",", ".")); if (q > 0) sizeQty[i.dataset.size] = q; });
    if (nama || Object.keys(sizeQty).length) warna.push({ warna: nama, sizeQty: sizeQty });
  });
  return { idKlien: pjV_("pj-klien"), brand: khNilai_("kh-brand"), artikel: khNilai_("kh-artikel"), style: khNilai_("kh-style"), jenisOrder: khNilai_("kh-jenis") || "CMT",
    hargaTawar: pjAngka_(pjV_("pj-harga")), warna: warna, berlakuSampai: pjV_("pj-berlaku"), targetKirim: pjV_("pj-target"), catatan: pjV_("pj-catatan"),
    idQuote: KH_ID_QUOTE_TERAKHIR || "", lantaiMinKalkulator: KH_HASIL_TERAKHIR && KH_HASIL_TERAKHIR.harga ? Math.round(KH_HASIL_TERAKHIR.harga.lantaiMin) : 0 };
}
function pjBuatPenawaran() {
  const p = pjKumpulPenawaran_();
  if (!p.idKlien) { pjPesan_("Pilih klien dulu.", true); return; }
  if (!p.artikel) { pjPesan_("Artikel kosong -- isi form kalkulator (Brand/Artikel/Style) di atas.", true); return; }
  if (!(p.hargaTawar > 0)) { pjPesan_("Harga tawar wajib angka positif.", true); return; }
  const qty = p.warna.reduce(function (t, w) { return t + Object.keys(w.sizeQty).reduce(function (u, s) { return u + w.sizeQty[s]; }, 0); }, 0);
  if (!qty) { pjPesan_("Qty per size wajib diisi minimal satu warna.", true); return; }
  p.idPermintaan = rjdKunciIsian_("pj-penawaran", p);
  pjAksi_("buatPenawaran", p, function (d) {
    rjdKunciLepas_("pj-penawaran");
    if (d.sudahTercatat) return "Penawaran " + d.noPenawaran + " SUDAH tercatat sebelumnya (kiriman ulang).";
    return "Penawaran " + d.noPenawaran + " dibuat (Draf, " + d.qty + " pcs, tawar " + pjRp_(d.hargaTawar) + ", berlaku sampai " + d.berlakuSampai + "). " +
      (d.hargaMinimum ? "Harga minimum " + pjRp_(d.hargaMinimum) + " (" + d.sumberMinimum + ")" + (d.perluApprover ? " -- DI BAWAH MINIMUM, butuh persetujuan owner sebelum bisa Disetujui." : " -- di atas minimum.") : "Tanpa pembanding harga minimum (belum ada PO aktual lengkap maupun hasil kalkulator).");
  });
}
function pjTambahWarna() { const tb = document.querySelector("#pj-warna tbody"); if (tb) tb.insertAdjacentHTML("beforeend", pjBarisWarna_()); }
function pjBarisWarna_(nama, sizeQty) {
  return '<tr class="pj-warna-baris"><td><input class="pj-warna-nama" placeholder="Warna" value="' + pjE_(nama || "") + '"></td>' +
    PJ_SIZE.map(function (s) { return '<td><input data-size="' + s + '" inputmode="numeric" placeholder="' + s + '" value="' + pjE_(sizeQty && sizeQty[s] ? sizeQty[s] : "") + '"></td>'; }).join("") +
    '<td><button type="button" class="pj-kecil pj-bahaya" aria-label="Hapus warna" onclick="this.closest(\'tr\').remove()">&times;</button></td></tr>';
}
/* Batal, Setujui di bawah minimum, Perpanjang, dan Jadikan order memakai kartu melayang (rjdKartu_, 15 Des 2026). Sampai v521 tiga kotak tanya
 * peramban meminta alasan dan tanggal yyyy-mm-dd yang diketik tangan, dan Jadikan order menambah satu kotak konfirmasi. */
function pjBaris_(no) { return (PJ_DATA && PJ_DATA.baris || []).filter(function (x) { return x.noPenawaran === no; })[0] || {}; }
function pjSiapa_(b, no) { return '<b>' + rjdEscapeHtml_(b.namaKlien || b.idKlien || "") + '</b> &#183; ' + rjdEscapeHtml_(no) + (b.hargaTawar ? ' &#183; ' + pjRp_(b.hargaTawar) + '/pcs' : ''); }
function pjStatusUbah(no, status) {
  const b = pjBaris_(no);
  const kirim = function (alasan) { return pjAksi_("ubahStatusPenawaran", { noPenawaran: no, status: status, alasan: alasan }, function (d) { return "Penawaran " + d.noPenawaran + " -> " + d.status + (d.disetujuiOleh ? " (disetujui " + d.disetujuiOleh + ")" : "") + "."; }); };
  const alasan = function (contoh) { return [{ nama: "alasan", label: "Alasan", maks: 300, petunjuk: contoh }]; };
  if (status === "Batal") {
    rjdKartu_({ id: "pj-batal", judul: "Batalkan penawaran", siapa: pjSiapa_(b, no), isian: alasan("mis. klien memilih vendor lain"), tombol: "Batalkan penawaran", bahaya: true,
      kirim: function (n) { return kirim(n.alasan); } });
    return;
  }
  if (status === "Disetujui" && b.perluApprover && !b.disetujuiOleh) {
    rjdKartu_({ id: "pj-setuju", judul: "Setujui di bawah harga minimum", siapa: pjSiapa_(b, no),
      ket: "Harga tawar <b>" + pjRp_(b.hargaTawar) + "</b> di bawah minimum <b>" + pjRp_(b.hargaMinimum) + "</b>" + (b.sumberMinimum ? " (" + rjdEscapeHtml_(b.sumberMinimum) + ")" : "") + ". Hanya owner yang bisa menyetujui.",
      isian: alasan("mis. order besar, pelanggan tetap"), tombol: "Setujui", utama: true, kirim: function (n) { return kirim(n.alasan); } });
    return;
  }
  kirim("");
}
function pjPerpanjang(no) {
  rjdKartu_({ id: "pj-perpanjang", judul: "Perpanjang penawaran", siapa: pjSiapa_(pjBaris_(no), no), ket: "Statusnya kembali Terkirim sampai tanggal ini.",
    isian: [{ nama: "berlakuSampai", label: "Berlaku sampai", jenis: "tanggal" }], tombol: "Perpanjang", utama: true,
    kirim: function (n) { return pjAksi_("ubahStatusPenawaran", { noPenawaran: no, status: "Terkirim", berlakuSampai: n.berlakuSampai }, function (d) { return "Penawaran " + d.noPenawaran + " diperpanjang, status " + d.status + "."; }); } });
}
/** Target kirim dari penawarannya tidak ditanya lagi (sama dengan dulu); yang belum punya wajib mengisinya di kartu. */
function pjKonversi(no) {
  const b = pjBaris_(no), ada = String(b.targetKirim || "").trim();
  rjdKartu_({ id: "pj-konversi", judul: "Jadikan order request", siapa: pjSiapa_(b, no),
    ket: "Order request berstatus Pending. Setujui Order tetap lewat halaman Order Masuk." + (ada ? " Target kirim <b>" + rjdEscapeHtml_(ada) + "</b>, dari penawarannya." : ""),
    isian: ada ? [] : [{ nama: "target", label: "Target tanggal kirim", jenis: "tanggal" }], tombol: "Jadikan order", utama: true,
    kirim: function (n) { return pjKonversiKirim_(no, ada || n.target); } });
}
function pjKonversiKirim_(no, target) {
  return pjAksi_("konversiPenawaran", { noPenawaran: no, targetTanggalKirim: target }, function (d) {
    return d.sudahTercatat ? "Penawaran " + d.noPenawaran + " SUDAH jadi order " + d.idOrderRequest + " sebelumnya." : "Order request " + d.idOrderRequest + " dibuat dari " + d.noPenawaran + " (" + d.baris + " warna, harga " + pjRp_(d.harga) + "). Setujui di halaman Order Masuk.";
  });
}
function pjSimpanHarga() {
  const p = { idHarga: pjV_("pj-hk-id"), idKlien: pjV_("pj-hk-klien"), brand: pjV_("pj-hk-brand"), artikel: pjV_("pj-hk-artikel"), style: pjV_("pj-hk-style"), jenisOrder: pjV_("pj-hk-jenis"),
    harga: pjAngka_(pjV_("pj-hk-harga")), berlakuSejak: pjV_("pj-hk-sejak"), berlakuSampai: pjV_("pj-hk-sampai"), catatan: pjV_("pj-hk-catatan") };
  if (!p.idKlien || !p.artikel || !(p.harga > 0)) { pjPesan_("Klien, artikel, dan harga (angka positif) wajib diisi.", true); return; }
  pjAksi_("simpanHargaKlien", p, function (d) { return "Harga klien " + d.idHarga + (d.diubah ? " diubah." : " disimpan."); }, "harga");
}
function pjNonaktifHarga(id) {
  const r = (PJ_HARGA && PJ_HARGA.baris || []).filter(function (x) { return x["ID Harga"] === id; })[0]; if (!r) return;
  if (!window.confirm("Nonaktifkan harga " + id + " (" + r.Artikel + " " + pjRp_(r.Harga) + ")?")) return;
  pjAksi_("simpanHargaKlien", { idHarga: id, idKlien: r["ID Klien"], brand: r.Brand, artikel: r.Artikel, style: r.Style, jenisOrder: r["Jenis Order"], harga: r.Harga, berlakuSejak: r["Berlaku Sejak"], berlakuSampai: r["Berlaku Sampai"], aktif: false, catatan: r.Catatan },
    function (d) { return "Harga " + d.idHarga + " dinonaktifkan."; }, "harga");
}
function pjIsiFormHarga(id) {
  const r = (PJ_HARGA && PJ_HARGA.baris || []).filter(function (x) { return x["ID Harga"] === id; })[0]; if (!r) return;
  [["pj-hk-id", r["ID Harga"]], ["pj-hk-klien", r["ID Klien"]], ["pj-hk-brand", r.Brand], ["pj-hk-artikel", r.Artikel], ["pj-hk-style", r.Style], ["pj-hk-jenis", r["Jenis Order"]], ["pj-hk-harga", r.Harga], ["pj-hk-sejak", String(r["Berlaku Sejak"] || "").slice(0, 10)], ["pj-hk-sampai", String(r["Berlaku Sampai"] || "").slice(0, 10)], ["pj-hk-catatan", r.Catatan]]
    .forEach(function (x) { const el = document.getElementById(x[0]); if (el) el.value = x[1] === null || x[1] === undefined ? "" : x[1]; });
}
function pjCekKredit() {
  const id = pjV_("pj-kr-klien"); if (!id) { pjPesan_("Pilih klien dulu.", true); return; }
  const urut = ++PJ_URUT; PJ_STATUS = "memuat"; pjRender_();
  pjKirim_("getKreditKlien", { idKlien: id }).then(function (d) { if (urut !== PJ_URUT) return; PJ_KREDIT = d; PJ_STATUS = ""; pjRender_(); })
    .catch(function (e) { if (urut !== PJ_URUT) return; PJ_STATUS = pjPesanGagal_(e, "Kredit klien"); pjRender_(); });
}
function pjOpsiKlien_(daftar, terpilih) {
  return '<option value="">-- pilih klien --</option>' + (daftar || []).map(function (k) { return '<option value="' + pjE_(k.id) + '"' + (String(k.id) === String(terpilih) ? ' selected' : '') + '>' + pjE_(k.nama + " (" + k.id + ")") + '</option>'; }).join("");
}
function pjRender_() {
  const W = document.getElementById("pj-wadah"); if (!W) return;
  const E = pjE_, klien = (PJ_DATA && PJ_DATA.klien) || (PJ_HARGA && PJ_HARGA.klien) || [];
  const tabs = '<div class="pj-tabs">' + [["penawaran", "Penawaran"], ["harga", "Harga klien"], ["kredit", "Kredit klien"]].map(function (t) {
    return '<button type="button" class="pj-tab' + (PJ_TAB === t[0] ? ' aktif' : '') + '" data-tab="' + t[0] + '" onclick="pjTab(\'' + t[0] + '\')">' + t[1] + '</button>'; }).join("") + '</div>';
  const pesan = '<div id="pj-pesan" class="pj-pesan' + (PJ_PESAN ? (PJ_PESAN.galat ? ' pj-galat' : ' pj-ok') : '') + '">' + (PJ_PESAN ? E(PJ_PESAN.teks) : '') + '</div>';
  let isi = "";
  const status = PJ_STATUS ? '<p class="kh-sub pj-status' + (PJ_STATUS === "memuat" ? '' : ' pj-galat') + '" id="pj-status">' + E(PJ_STATUS === "memuat" ? "Memuat..." : PJ_STATUS) + '</p>' + (PJ_STATUS === "memuat" ? '' : '<button type="button" class="kh-btn kh-btn-navy pj-btn" onclick="' + (PJ_TAB === "harga" ? "pjMuatHarga_()" : PJ_TAB === "kredit" ? "pjCekKredit()" : "pjMuat_()") + '">Coba lagi</button>') : "";
  if (PJ_TAB === "penawaran") {
    const bacaWarna = document.querySelectorAll("#pj-warna tr.pj-warna-baris").length ? Array.from(document.querySelectorAll("#pj-warna tr.pj-warna-baris")).map(function (tr) {
      const sq = {}; tr.querySelectorAll("input[data-size]").forEach(function (i) { if (i.value) sq[i.dataset.size] = i.value; }); return { warna: tr.querySelector(".pj-warna-nama").value, sizeQty: sq }; }) : [{ warna: "", sizeQty: {} }];
    const isian = { klien: pjV_("pj-klien"), harga: pjV_("pj-harga"), berlaku: pjV_("pj-berlaku"), target: pjV_("pj-target"), catatan: pjV_("pj-catatan") };
    const usul = !isian.harga && KH_HASIL_TERAKHIR && KH_HASIL_TERAKHIR.harga ? Math.round(KH_HASIL_TERAKHIR.harga.tawarMin) : "";
    isi += '<h2>Buat penawaran dari pekerjaan di atas</h2><p class="kh-sub">Brand/Artikel/Style/Jenis diambil dari form kalkulator: <b id="pj-identitas">' + E([khNilai_("kh-brand"), khNilai_("kh-artikel"), khNilai_("kh-style")].filter(Boolean).join(" / ") || "(belum diisi)") + '</b>' +
      (KH_HASIL_TERAKHIR ? ' -- hasil terakhir tawar ' + E(khRentang_(KH_HASIL_TERAKHIR.harga.tawarMin, KH_HASIL_TERAKHIR.harga.tawarMax)) + ', lantai ' + E(khRentang_(KH_HASIL_TERAKHIR.harga.lantaiMin, KH_HASIL_TERAKHIR.harga.lantaiMax)) : ' -- belum ada hasil hitung (harga minimum akan memakai biaya aktual saja)') + '.</p>' +
      '<div class="kh-row3"><div class="kh-field"><label>Klien</label><select id="pj-klien">' + pjOpsiKlien_(klien, isian.klien) + '</select></div>' +
      '<div class="kh-field"><label>Harga tawar / pcs</label><input id="pj-harga" inputmode="decimal" placeholder="' + (usul ? "usulan " + usul.toLocaleString("id-ID") : "") + '" value="' + E(isian.harga || (usul ? String(usul) : "")) + '"></div>' +
      '<div class="kh-field"><label>Berlaku sampai</label><input id="pj-berlaku" type="date" value="' + E(isian.berlaku) + '"><span class="kh-sub">kosong = 14 hari</span></div></div>' +
      '<div class="kh-row3"><div class="kh-field"><label>Target kirim</label><input id="pj-target" type="date" value="' + E(isian.target) + '"></div>' +
      '<div class="kh-field pj-lebar2"><label>Catatan</label><input id="pj-catatan" value="' + E(isian.catatan) + '"></div></div>' +
      '<div class="pj-tabelwrap"><table class="kh-tabel pj-tabel" id="pj-warna"><thead><tr><th>Warna</th>' + PJ_SIZE.map(function (s) { return '<th>' + s + '</th>'; }).join("") + '<th></th></tr></thead><tbody>' +
      bacaWarna.map(function (w) { return pjBarisWarna_(w.warna, w.sizeQty); }).join("") + '</tbody></table></div>' +
      '<div class="pj-aksi"><button type="button" class="kh-btn kh-btn-navy pj-btn" onclick="pjTambahWarna()">+ Warna</button>' +
      '<button type="button" class="kh-btn pj-btn" id="pj-btn-buat" onclick="pjBuatPenawaran()"' + (PJ_SIBUK ? ' disabled' : '') + '>' + (PJ_SIBUK ? 'Mengirim...' : 'Buat penawaran (Draf)') + '</button></div>' + pesan;
    isi += '<h2 class="pj-judul2">Daftar penawaran</h2>';
    if (PJ_STATUS) isi += status;
    else if (PJ_DATA) {
      const r = PJ_DATA.ringkas || {};
      isi += '<div class="pj-ringkas" id="pj-ringkas">' + Object.keys(r).map(function (k) { return '<span class="pj-badge pj-st-' + k.toLowerCase().replace(/\s+/g, "-") + '">' + E(k) + ' <b>' + r[k] + '</b></span>'; }).join("") +
        '<label class="pj-filter">Saring klien <select id="pj-filter-klien" onchange="pjFilterKlien(this.value)"><option value="">semua</option>' + (PJ_DATA.klien || []).map(function (k) { return '<option value="' + E(k.id) + '"' + (k.id === PJ_KLIEN_FILTER ? ' selected' : '') + '>' + E(k.nama) + '</option>'; }).join("") + '</select></label>' +
        '<button type="button" class="pj-kecil" onclick="pjMuat_()">Muat ulang</button></div>';
      const baris = PJ_DATA.baris || [];
      isi += baris.length ? '<div class="pj-tabelwrap"><table class="kh-tabel pj-tabel pj-daftar" id="pj-daftar"><thead><tr><th>No</th><th>Klien</th><th>Pekerjaan</th><th>Qty</th><th>Tawar</th><th>Minimum</th><th>Berlaku</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
        baris.map(function (b) {
          const st = b.status, aksi = [];
          if (st === "Draf") aksi.push(['Terkirim', "pjStatusUbah('" + E(b.noPenawaran) + "','Terkirim')"]);
          if (st === "Draf" || st === "Terkirim") aksi.push(['Disetujui', "pjStatusUbah('" + E(b.noPenawaran) + "','Disetujui')"]);
          if (st === "Disetujui") aksi.push(['Jadikan order', "pjKonversi('" + E(b.noPenawaran) + "')"]);
          if (st === "Kedaluwarsa") aksi.push(['Perpanjang', "pjPerpanjang('" + E(b.noPenawaran) + "')"]);
          if (st !== "Jadi Order" && st !== "Batal") aksi.push(['Batal', "pjStatusUbah('" + E(b.noPenawaran) + "','Batal')"]);
          return '<tr data-no="' + E(b.noPenawaran) + '" class="pj-st-' + E(st.toLowerCase().replace(/\s+/g, "-")) + '"><td class="pj-mono">' + E(b.noPenawaran) + '<div class="kh-sub">' + E(String(b.tanggal || "").slice(0, 10)) + '</div></td><td>' + E(b.namaKlien || b.idKlien) + '</td>' +
            '<td>' + E([b.brand, b.artikel, b.style].filter(Boolean).join(" / ")) + '<div class="kh-sub">' + E(b.jenisOrder) + ' &middot; ' + E((b.warna || []).map(function (w) { return w.warna; }).join(", ")) + '</div></td><td>' + E(b.qty) + '</td>' +
            '<td class="pj-angka">' + E(pjRp_(b.hargaTawar)) + '</td><td class="pj-angka' + (b.perluApprover ? ' pj-awas' : '') + '">' + (b.hargaMinimum ? E(pjRp_(b.hargaMinimum)) + (b.perluApprover ? '<div class="kh-sub">di bawah minimum' + (b.disetujuiOleh ? ' -- disetujui ' + E(b.disetujuiOleh) : '') + '</div>' : '') : '<span class="kh-sub">tanpa pembanding</span>') + '</td>' +
            '<td>' + E(b.berlakuSampai || "-") + '</td><td><span class="pj-badge pj-st-' + E(st.toLowerCase().replace(/\s+/g, "-")) + '">' + E(st) + '</span>' + (b.idOrderRequestHasil ? '<div class="kh-sub pj-mono">' + E(b.idOrderRequestHasil) + '</div>' : '') + '</td>' +
            '<td class="pj-aksi-sel">' + aksi.map(function (a) { return '<button type="button" class="pj-kecil' + (a[0] === "Batal" ? " pj-bahaya" : (a[0] === "Disetujui" || a[0] === "Jadikan order" ? " pj-maju" : "")) + '" data-aksi="' + E(a[0]) + '" onclick="' + a[1] + '"' + (PJ_SIBUK ? ' disabled' : '') + '>' + a[0] + '</button>'; }).join("") + '</td></tr>';
        }).join("") + '</tbody></table></div>' : '<p class="kh-sub" id="pj-kosong">Belum ada penawaran bernomor' + (PJ_KLIEN_FILTER ? ' untuk klien ini' : '') + '.</p>';
    }
  } else if (PJ_TAB === "harga") {
    const v = function (id) { return pjV_(id); };
    isi += '<h2>Harga khusus per klien-artikel</h2><p class="kh-sub">Berlaku Sejak menentukan harga mana yang dipakai pada tanggal penawaran; kenaikan harga = baris BARU ber-tanggal, bukan menimpa. Dipakai sebagai USULAN harga tawar.</p>' +
      '<input type="hidden" id="pj-hk-id" value="' + E(v("pj-hk-id")) + '">' +
      '<div class="kh-row3"><div class="kh-field"><label>Klien</label><select id="pj-hk-klien">' + pjOpsiKlien_(klien, v("pj-hk-klien")) + '</select></div>' +
      '<div class="kh-field"><label>Brand</label><input id="pj-hk-brand" value="' + E(v("pj-hk-brand")) + '"></div><div class="kh-field"><label>Artikel</label><input id="pj-hk-artikel" value="' + E(v("pj-hk-artikel")) + '"></div></div>' +
      '<div class="kh-row3"><div class="kh-field"><label>Style <span class="kh-hint">kosong = semua</span></label><input id="pj-hk-style" value="' + E(v("pj-hk-style")) + '"></div>' +
      '<div class="kh-field"><label>Jenis order</label><select id="pj-hk-jenis"><option value=""' + (v("pj-hk-jenis") ? '' : ' selected') + '>semua</option><option' + (v("pj-hk-jenis") === "Maklon" ? ' selected' : '') + '>Maklon</option><option' + (v("pj-hk-jenis") === "CMT" ? ' selected' : '') + '>CMT</option></select></div>' +
      '<div class="kh-field"><label>Harga / pcs</label><input id="pj-hk-harga" inputmode="decimal" value="' + E(v("pj-hk-harga")) + '"></div></div>' +
      '<div class="kh-row3"><div class="kh-field"><label>Berlaku sejak</label><input id="pj-hk-sejak" type="date" value="' + E(v("pj-hk-sejak")) + '"></div><div class="kh-field"><label>Berlaku sampai</label><input id="pj-hk-sampai" type="date" value="' + E(v("pj-hk-sampai")) + '"></div>' +
      '<div class="kh-field"><label>Catatan</label><input id="pj-hk-catatan" value="' + E(v("pj-hk-catatan")) + '"></div></div>' +
      '<div class="pj-aksi"><button type="button" class="kh-btn pj-btn" id="pj-btn-harga" onclick="pjSimpanHarga()"' + (PJ_SIBUK ? ' disabled' : '') + '>' + (PJ_SIBUK ? 'Mengirim...' : 'Simpan harga klien') + '</button>' +
      '<button type="button" class="pj-kecil" onclick="document.getElementById(\'pj-hk-id\').value=\'\'; pjRender_()">Form baru</button></div>' + pesan;
    if (PJ_STATUS) isi += status;
    else if (PJ_HARGA) {
      const baris = PJ_HARGA.baris || [];
      isi += baris.length ? '<div class="pj-tabelwrap"><table class="kh-tabel pj-tabel" id="pj-harga-daftar"><thead><tr><th>Klien</th><th>Pekerjaan</th><th>Harga</th><th>Sejak</th><th>Sampai</th><th>Aktif</th><th></th></tr></thead><tbody>' +
        baris.map(function (r) { return '<tr data-id="' + E(r["ID Harga"]) + '"' + (String(r.Aktif).toLowerCase() === "tidak" ? ' class="pj-nonaktif"' : '') + '><td>' + E(r.namaKlien || r["ID Klien"]) + '</td><td>' + E([r.Brand, r.Artikel, r.Style].filter(Boolean).join(" / ")) + (r["Jenis Order"] ? '<div class="kh-sub">' + E(r["Jenis Order"]) + '</div>' : '') + '</td><td class="pj-angka">' + E(pjRp_(r.Harga)) + '</td><td>' + E(String(r["Berlaku Sejak"] || "").slice(0, 10)) + '</td><td>' + E(String(r["Berlaku Sampai"] || "").slice(0, 10) || "-") + '</td><td>' + E(r.Aktif) + '</td>' +
          '<td class="pj-aksi-sel"><button type="button" class="pj-kecil" onclick="pjIsiFormHarga(\'' + E(r["ID Harga"]) + '\')">Ubah</button>' + (String(r.Aktif).toLowerCase() === "tidak" ? '' : '<button type="button" class="pj-kecil pj-bahaya" data-aksi="nonaktif" onclick="pjNonaktifHarga(\'' + E(r["ID Harga"]) + '\')"' + (PJ_SIBUK ? ' disabled' : '') + '>Nonaktifkan</button>') + '</td></tr>'; }).join("") +
        '</tbody></table></div>' : '<p class="kh-sub" id="pj-harga-kosong">Belum ada harga khusus.</p>';
    }
  } else {
    isi += '<h2>Kredit klien</h2><p class="kh-sub">Setujui Order ditolak bila piutang melebihi Batas Kredit atau ada invoice bersisa lebih tua dari Kredit Hari Maks (SD Master Klien; kosong = tanpa batas nominal, 60 hari). Owner bisa mengabaikannya dengan alasan.</p>' +
      '<div class="kh-row3"><div class="kh-field pj-lebar2"><label>Klien</label><select id="pj-kr-klien">' + pjOpsiKlien_(klien, pjV_("pj-kr-klien") || (PJ_KREDIT && PJ_KREDIT.idKlien)) + '</select></div><div class="kh-field"><label>&nbsp;</label><button type="button" class="kh-btn kh-btn-navy pj-btn" onclick="pjCekKredit()">Periksa</button></div></div>' + pesan;
    if (PJ_STATUS) isi += status;
    else if (PJ_KREDIT) {
      const k = PJ_KREDIT;
      isi += '<div class="pj-ringkas" id="pj-kredit"><span class="pj-badge ' + (k.ditolak ? 'pj-st-batal' : 'pj-st-disetujui') + '" id="pj-kredit-putusan">' + (k.ditolak ? 'APPROVE AKAN DITOLAK' : 'Boleh order') + '</span>' +
        '<span>Piutang <b>' + E(pjRp_(k.piutang)) + '</b></span><span>Batas <b>' + E(k.batas ? pjRp_(k.batas) : "tanpa batas") + '</b></span><span>Hari maks <b>' + E(k.hariMaks) + '</b></span></div>' +
        (k.sebab && k.sebab.length ? '<ul class="pj-sebab">' + k.sebab.map(function (s) { return '<li>' + E(s) + '</li>'; }).join("") + '</ul>' : '') +
        ((k.invoice || []).length ? '<div class="pj-tabelwrap"><table class="kh-tabel pj-tabel" id="pj-kredit-invoice"><thead><tr><th>Invoice</th><th>PO</th><th>Tanggal</th><th>Umur</th><th>Sisa</th></tr></thead><tbody>' +
          k.invoice.map(function (i) { return '<tr' + (i.hari > k.hariMaks ? ' class="pj-telat"' : '') + '><td class="pj-mono">' + E(i.idInvoice) + '</td><td>' + E(i.idPurchaseOrder) + '</td><td>' + E(i.tanggal) + '</td><td>' + E(i.hari) + ' hari</td><td class="pj-angka">' + E(pjRp_(i.sisa)) + '</td></tr>'; }).join("") + '</tbody></table></div>' : '<p class="kh-sub">Tidak ada invoice bersisa.</p>');
    }
  }
  W.innerHTML = '<div class="kh-eyebrow">Penjualan</div>' + tabs + isi;
}
