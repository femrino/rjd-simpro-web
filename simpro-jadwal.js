/**
 * ============================================================
 * SIMPRO -- simpro-jadwal  (v214, form v215, pesan galat jujur v217, periksa-sendiri v217.1,
 *                           pesan tenang v219, header kiri sticky tanpa rowspan v221,
 *                           Sub Tahap (Sampel/Pengiriman) v224,
 *                           muat paralel + snapshot lokal + kotak keluar v226)
 * ============================================================
 * MATRIKS JADWAL PRODUKSI (jadwal.html).
 *
 * Meniru matriks Gantt yang dulu dipelihara di spreadsheet: baris = artikel
 * x tahap (Sewing dipecah per line), kolom = hari kerja Senin-Sabtu, sel
 * diwarnai menurut tahap. Bedanya: datanya dibaca dari "SD Jadwal Produksi"
 * lewat backend (jadwal-manual.gs), jadi satu sumber untuk semua orang.
 *
 * HALAMAN INI TIDAK MENGHITUNG APA PUN. Ia hanya menggambar apa yang diisi
 * manusia di sheet. Kalau ada baris yang tidak bisa digambar (PO tidak
 * ditemukan, tanggal terbalik), baris itu ditampilkan sebagai peringatan di
 * atas matriks -- bukan dihilangkan diam-diam.
 *
 * Satu-satunya data otomatis: GARIS DEADLINE PO (dari SD Purchase Order) dan
 * penanda HARI INI. Keduanya konteks, bukan rencana.
 *
 * FORM (v215): menambah/mengubah/menghapus bar tanpa membuka sheet. Menulis
 * ke sheet yang SAMA lewat simpanJadwalManual/hapusJadwalManual. Klik sel
 * bar = edit. Form hanya tampil untuk yang boleh menulis (bagian ppic /
 * produksi / peran lintas bagian) -- itu kenyamanan; penolakan sebenarnya
 * di backend (BAGIAN_PER_AKSI). Setelah simpan, item tetap terpilih dan
 * Tanggal Mulai loncat ke hari setelah bar terakhir item itu, supaya
 * mengisi rantai Cutting -> Sewing -> Finishing cukup ganti tahap.
 *
 * DIMUAT DI : jadwal.html
 * URUTAN    : simpro-global.js WAJIB lebih dulu.
 *
 * JANGAN diunggah ke Apps Script. Ini kode BROWSER, bukan server.
 */

const JM_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const JM_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";

let JM_ID_TOKEN = null;
let JM_DATA = null;
let JM_BOLEH_TULIS = false;   // v215: diisi dari getPeranSaya
let JM_EDIT_ID = "";          // v215: ID bar yang sedang diedit ("" = tambah baru)
let JM_JANJI_DATA = null;     // v226: permintaan data yang dimulai SEBELUM gerbang peran selesai
let JM_SUDAH_GULIR_AWAL = false;   // v289 (AUDIT FE-7): gulir ke "hari ini" hanya sekali per muat data / navigasi
let JM_GULIR_TERAKHIR = null;      // v289 (AUDIT FE-7): scrollLeft matriks sebelum innerHTML diganti
let JM_GEN_DATA = 0;               // v289 (AUDIT FE-11): generasi permintaan data; jawaban yang lebih tua dibuang
let JM_DARI_SNAPSHOT = false; // v226: tampilan saat ini berasal dari snapshot lokal
let JM_CATATAN_BUKA = null;   // v413: blok catatan dibuka/ditutup orang (null = bawaan); bertahan melewati render ulang tiap filter
const JM_ANTREAN_KUNCI = "jm_antrean";   // v226: kotak keluar (localStorage)
let JM_PENGIRIM_ANTREAN = null;

// Keadaan tampilan. Disimpan di sessionStorage supaya tidak kembali ke minggu
// ini setiap kali halaman dimuat ulang -- kepala produksi biasanya sedang
// melihat 2-3 minggu ke depan, dan kehilangan posisi itu menyebalkan.
const JM_LIHAT = {
  mulai: null,        // Date (Senin) kolom pertama
  minggu: 8,          // jumlah minggu yang digambar (v248: 6 -> 8, permintaan 3 Sep 2026 -- deadline PO lazim 5-7 minggu ke depan, 6 minggu sering memotongnya)
  klien: [],          // filter ID klien; v255: DAFTAR ([] = semua)
  line: [],           // filter ID line;  v255: DAFTAR ([] = semua)
  sembunyiLewat: true, // v272: sembunyikan item yang sudah TUNTAS -- semua bar-nya lewat DAN tidak
                       // ada deviasi laporan yang terbuka (lihat jmGrupTerbuka_). Nama kunci
                       // dipertahankan (sessionStorage lama tetap terbaca).
  keadaan: [],         // v256: filter keadaan item (aktif/rencana/batal/selesai); DAFTAR, [] = semua
  tahap: [],           // v233: filter tahap; v254: DAFTAR nama ([] = semua). SARINGAN TINGKAT-BARIS,
                       // beda dengan line yang tingkat-item -- lihat catatan di
                       // jmRenderLaci_. Nilainya utama saat dipadukan mode tahap:
                       // "Per tahap + Cutting" = daftar kerja harian kepala cutting.
  mode: "artikel",     // v231: "artikel" (grup = item, baris = tahap) | "tahap" (dibalik);
                       // v278: "harian"; v341: "bulan" | "minggu" (kalender)
  bulan: null,         // v341: ISO tanggal 1 bulan yang dilihat mode Bulan -- jangkar SENDIRI,
                       // lihat jmBulanLihat_
  sembunyi: {}         // v246: {kunci item: true} -- disembunyikan MANUAL, di localStorage (lihat jmBacaSembunyi_)
};

/* v231 -- DUA SUMBU, SATU DATA
   "artikel" menjawab "order ini sudah sampai mana?" (PPIC, owner, CS).
   "tahap"   menjawab "beban tahap ini minggu ini seberapa?" (kepala cutting,
             kepala line, kepala finishing).
   Yang kedua memperlihatkan hal yang pertama menyembunyikannya: TABRAKAN.
   Lima PO yang semuanya Cutting di tanggal yang sama tersebar di lima grup
   pada tampilan artikel -- tidak ada yang terlihat aneh. Pada tampilan tahap
   kelimanya bertumpuk di satu grup dan overload terlihat sekali pandang.
   Mode disimpan di localStorage (bukan sessionStorage seperti filter lain):
   ini preferensi peran, kepala cutting tidak perlu mengganti tiap pagi. */
const JM_MODE_KUNCI = "jm_mode";
/* v341: satu daftar mode yang sah, dipakai jmBacaMode_ DAN jmGantiMode. Dua
   daftar terpisah adalah bagaimana mode baru bisa dipilih tapi tidak pernah
   pulih sesudah muat ulang -- salah satunya pasti ketinggalan. */
const JM_MODE_SAH = ["artikel", "tahap", "harian", "bulan", "minggu"];
function jmBacaMode_() {
  try { const m = localStorage.getItem(JM_MODE_KUNCI); if (JM_MODE_SAH.indexOf(m) !== -1) JM_LIHAT.mode = m; }
  catch (e) { /* abaikan */ }
}
/* v497 -- ANIMASI MASUK (rjdMasuk_ di simpro-global.js; langkah 4 roadmap animasi sesudah v493-v496).
   Yang masuk beranimasi HANYA bilah & kartu: anak langsung #jm-isi yang terlihat selain #jm-matriks (bilah alat, legenda, peringatan,
   antrean, status data) SEKALI saat data pertama digambar, dan kartu mode Harian / Bulan / Minggu saat halaman dibuka di mode itu atau
   saat modenya DIGANTI. MATRIKS (.jm-gulir) TIDAK PERNAH dianimasikan, dan itu bukan soal selera:
     - kepala kolom & kolom kiri matriks position:sticky, dan tinggi matriks dihitung dari getBoundingClientRect().top .jm-gulir
       (jmPasTinggi_) -- transform pada matriks atau LELUHURNYA menggeser angka itu selama animasi; karena itu #jm-isi dan #jm-matriks
       sendiri juga tidak pernah diberi atribut, hanya SAUDARA matriks dan ANAK #jm-matriks yang bukan .jm-gulir;
     - matriks digambar ulang oleh tiap centang filter, geser minggu, sembunyikan item dan flush antrean 60 detik.
   Tidak beranimasi: geser / Hari ini, filter, sembunyikan item, simpan / hapus, data segar yang menggantikan snapshot, dan mode yang
   sama ditekan lagi. Global lama tanpa rjdMasuk_ = halaman tampil seperti sebelum v497. */
let JM_MASUK_PERTAMA = false;
function jmMasukTampak_(el) { return !!el && el.getClientRects().length > 0; }
function jmMasukKartu_() {
  if (typeof rjdMasuk_ !== "function") return 0;
  const w = document.getElementById("jm-matriks");
  if (!w) return 0;
  const kartu = Array.prototype.filter.call(w.children, function (c) {
    return jmMasukTampak_(c) && !(c.classList && c.classList.contains("jm-gulir")) && !c.querySelector(".jm-gulir");
  });
  return kartu.length ? rjdMasuk_(kartu, { akar: "blok" }) : 0;
}
function jmMasukHalaman_() {
  if (JM_MASUK_PERTAMA) return 0;
  JM_MASUK_PERTAMA = true;
  if (typeof rjdMasuk_ !== "function") return 0;
  const isi = document.getElementById("jm-isi");
  if (!isi) return 0;
  const blok = Array.prototype.filter.call(isi.children, function (c) { return c.id !== "jm-matriks" && jmMasukTampak_(c); });
  const w = document.getElementById("jm-matriks");
  if (w) Array.prototype.forEach.call(w.children, function (c) {
    if (jmMasukTampak_(c) && !(c.classList && c.classList.contains("jm-gulir")) && !c.querySelector(".jm-gulir")) blok.push(c);
  });
  return blok.length ? rjdMasuk_(blok, { akar: "blok" }) : 0;
}

/** 16 Des 2026: rupa baru (simpro-jadwal-papan.js) aktif? Tanpa berkas itu, atau kalau orangnya memilih "tampilan lama", semua di berkas ini berjalan seperti semula. */
function jmRupaBaru_() { return typeof jdAktif_ === "function" && jdAktif_(); }
function jmGantiMode(mode) {
  if (jmRupaBaru_()) { jdGantiTab_(mode); return; }   // kotak Cari dan tautan lama memakai nama mode lama; pilihan mode tampilan lama tidak disentuh
  const modeLama = JM_LIHAT.mode;   // v497
  JM_LIHAT.mode = JM_MODE_SAH.indexOf(mode) !== -1 ? mode : "artikel";   // v278: + harian; v341: + bulan/minggu
  try { localStorage.setItem(JM_MODE_KUNCI, JM_LIHAT.mode); } catch (e) { /* abaikan */ }
  jmRenderTombolMode_();
  jmRender();
  if (JM_LIHAT.mode !== modeLama && JM_DATA) jmMasukKartu_();   // v497: kartu Harian / Bulan / Minggu; matriks tidak
}

/* v246 -- SEMBUNYIKAN / FOKUS ITEM
   Filter (klien, line, tahap, lewat) menjawab "apa yang ADA". Ini menjawab
   "apa yang mau saya LIHAT sekarang": kepala produksi yang sedang mengurus
   dua order tidak perlu 19 order lain di layar yang sama.

   Bentuknya satu set kunci item di JM_LIHAT.sembunyi, diterapkan SESUDAH
   semua filter, di kedua mode. Disimpan di localStorage seperti mode -- fokus
   itu dipasang lalu dipakai berhari-hari; kalau hilang tiap tab ditutup,
   fiturnya menyebalkan. Syaratnya, dan ini bukan hiasan: penanda "N
   disembunyikan" SELALU tampil selama ada yang disembunyikan -- pil di baris
   info (v247; v246 memakai bilah chip di atas matriks, yang pada 23 item jadi
   lima baris) -- dan membuka panel berisi nama tiap item serta "Tampilkan
   semua". Item yang hilang tanpa penanda yang terlihat adalah bug jenis
   "diam-diam" -- kali ini disengaja, tapi tetap harus terlihat.

   Kunci basi (item selesai, hilang dari data) DIBIARKAN di set: tidak dihitung,
   tidak ditampilkan, dan kalau item itu kembali ia tetap tersembunyi -- itu
   yang diharapkan orang yang pernah menyembunyikannya. */
const JM_SEMBUNYI_KUNCI = "jm_sembunyi";
let JM_SEMBUNYI_TERAKHIR = [];   // item yang lolos filter TAPI disembunyikan (untuk bilah & angka)
let JM_TAMPIL_TERAKHIR = [];     // kunci item yang sedang tampil (untuk "hanya ini")

function jmBacaSembunyi_() {
  try {
    const d = JSON.parse(localStorage.getItem(JM_SEMBUNYI_KUNCI) || "{}");
    JM_LIHAT.sembunyi = (d && typeof d === "object" && !Array.isArray(d)) ? d : {};
  } catch (e) { JM_LIHAT.sembunyi = {}; }
}
function jmSimpanSembunyi_() {
  try { localStorage.setItem(JM_SEMBUNYI_KUNCI, JSON.stringify(JM_LIHAT.sembunyi)); } catch (e) { /* abaikan */ }
}

/** Pisahkan daftar (yang SUDAH lolos filter) jadi tampil vs disembunyikan.
 *  Dipanggil kedua fungsi pengelompokan supaya definisinya satu. */
function jmPisahSembunyi_(daftar, ambilItem) {
  const tampil = [], sembunyi = [];
  daftar.forEach(function (x) {
    const it = ambilItem(x);
    (it && JM_LIHAT.sembunyi[it.kunci] ? sembunyi : tampil).push(x);
  });
  JM_SEMBUNYI_TERAKHIR = sembunyi.map(ambilItem);
  JM_TAMPIL_TERAKHIR = tampil.map(function (x) { return ambilItem(x).kunci; });
  return tampil;
}

function jmSembunyikanItem(kunci) {
  if (!kunci) return;
  JM_LIHAT.sembunyi[kunci] = true;
  jmSimpanSembunyi_(); jmTutupMenuItem_(); jmRender();
}
/** "Hanya tampilkan ini": semua item lain yang SEDANG tampil disembunyikan. */
function jmHanyaItem(kunci) {
  if (!kunci) return;
  JM_TAMPIL_TERAKHIR.forEach(function (k) { if (k !== kunci) JM_LIHAT.sembunyi[k] = true; });
  delete JM_LIHAT.sembunyi[kunci];
  jmSimpanSembunyi_(); jmTutupMenuItem_(); jmRender();
}
function jmTampilkanItem(kunci) {
  delete JM_LIHAT.sembunyi[kunci];
  jmSimpanSembunyi_(); jmRender();
}
function jmTampilkanSemua() {
  JM_LIHAT.sembunyi = {};
  jmSimpanSembunyi_(); jmRender();
}

/** v259: nama item = BRAND + artikel + style (identitas item produksi). Kosong -> nomor PO. */
function jmBagianNama_(it) {
  const b = String(it.brand || "").trim(), a = String(it.artikel || "").trim(), st = String(it.style || "").trim();
  // v267: data sering mengulang artikel di dalam style ("Inara" + "Inara Dress",
  // "Denara" + "Koko Denara Long Sleeve") -> artikel tidak diulang kalau style
  // sudah memuatnya sebagai kata utuh.
  const ulang = a && st && new RegExp("(^|\\s)" + a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(\\s|$)", "i").test(st);
  return { brand: b, artikel: ulang ? "" : a, style: st };
}
function jmNamaItem_(it) {
  const p = jmBagianNama_(it);
  return [p.brand, p.artikel, p.style].filter(String).join(" ") || it.po;
}
/** Nama tanpa brand -- untuk daftar yang sudah dikelompokkan per klien. */
function jmNamaItemPendek_(it) {
  const p = jmBagianNama_(it);
  return [p.artikel, p.style].filter(String).join(" ") || it.po;
}
function jmLabelItem_(it) {
  return jmNamaItem_(it) + " \u00b7 " + it.po;
}

/* v247: pemulih = PANEL MELAYANG yang dipicu pil "N disembunyikan" di baris
   info, bukan bilah di atas matriks. v246 memakai bilah berisi chip semua item
   yang disembunyikan; begitu "Hanya tampilkan ini" dipakai pada 23 item, bilah
   itu jadi lima baris chip dan memakan layar -- kebalikan dari maksud fitur.
   Penanda tetap SELALU terlihat (pil di baris info yang memang selalu dibaca),
   tapi daftarnya baru muncul saat diminta, dan tidak menggeser matriks.
   NISAN: #jm-sembunyi-bar tidak lagi dibuat sejak v247; pembersih sisanya
   dicabut v291 (AUDIT FE-17) -- getElementById tiap render untuk elemen yang
   tidak pernah ada. */
function jmPanelSembunyi_() {
  let p = document.getElementById("jm-panel-sembunyi");
  if (!p) {
    p = document.createElement("div");
    p.id = "jm-panel-sembunyi"; p.className = "jm-panel-sembunyi hidden";
    document.body.appendChild(p);
  }
  return p;
}
function jmRenderSembunyi_() {
  const p = document.getElementById("jm-panel-sembunyi");
  if (!p || p.classList.contains("hidden")) return;      // panel tertutup: cukup pil di baris info
  if (!JM_SEMBUNYI_TERAKHIR.length) { jmTutupPanelSembunyi_(); return; }
  jmIsiPanelSembunyi_(p);                                 // panel terbuka: isinya ikut keadaan baru
}
function jmIsiPanelSembunyi_(p) {
  const daftar = JM_SEMBUNYI_TERAKHIR;
  p.innerHTML = '<div class="jm-panel-kepala"><b>' + daftar.length + ' item disembunyikan</b>' +
    '<button type="button" class="jm-sembunyi-semua" onclick="jmTampilkanSemua()">Tampilkan semua</button></div>' +
    '<div class="jm-panel-daftar">' + daftar.map(function (it) {
      return '<div class="jm-panel-baris"><span>' + jmEsc_(jmLabelItem_(it)) + '</span>' +
        '<button type="button" class="jm-sembunyi-chip" data-kunci="' + jmEsc_(it.kunci) + '" title="Tampilkan lagi" aria-label="Tampilkan lagi">\u00d7</button></div>';
    }).join("") + '</div>';
}
function jmBukaPanelSembunyi_(ev) {
  if (!JM_SEMBUNYI_TERAKHIR.length) return;
  const p = jmPanelSembunyi_();
  jmTutupMenuItem_();
  jmIsiPanelSembunyi_(p);
  p.classList.remove("hidden");
  // Dijangkarkan ke pil-nya, dijaga tetap di layar (di HP pil bisa di tepi kanan).
  const pil = (ev && ev.currentTarget) || document.querySelector(".jm-rentang-sembunyi");
  const r = pil ? pil.getBoundingClientRect() : { left: 8, bottom: 8 };
  const lebar = p.offsetWidth || 300, tinggi = p.offsetHeight || 200;
  const x = Math.max(8, Math.min(r.left, window.innerWidth - lebar - 8));
  const y = Math.max(8, Math.min(r.bottom + 6, window.innerHeight - tinggi - 8));
  p.style.left = x + "px"; p.style.top = y + "px";
}
function jmTutupPanelSembunyi_() {
  const p = document.getElementById("jm-panel-sembunyi");
  if (p) p.classList.add("hidden");
}

/** Menu kecil di sel nama item: Sembunyikan / Hanya tampilkan ini. */
function jmBukaMenuItem_(kunci, ev) {
  let m = document.getElementById("jm-menu-item");
  if (!m) {
    m = document.createElement("div");
    m.id = "jm-menu-item"; m.className = "jm-menu-item hidden";
    document.body.appendChild(m);
  }
  const it = (JM_DATA && (JM_DATA.itemAktif || []).concat(JM_DATA.items || []).filter(function (x) { return x.kunci === kunci; })[0]) || null;
  // v253: info lengkap ada DI SINI, karena baris mode tahap kini hanya memuat nama.
  const rinci = it ? [it.namaKlien || it.idKlien, (it.jenis === "rencana" ? "Rencana \u00b7 " : "") + it.po, it.qtyPo ? Number(it.qtyPo).toLocaleString("id-ID") + " pcs" : "",
    it.deadline ? "deadline " + jmTanggalPendek_(it.deadline) : ""].filter(String).join(" \u00b7 ") : "";
  m.innerHTML = '<div class="jm-menu-judul"><b>' + jmEsc_(it ? jmNamaItem_(it) : kunci) + '</b>' +
    (rinci ? '<br>' + jmEsc_(rinci) : '') + '</div>' +
    '<button type="button" onclick="jmSembunyikanItem(' + JSON.stringify(kunci).replace(/"/g, "&quot;") + ')">Sembunyikan item ini</button>' +
    '<button type="button" onclick="jmHanyaItem(' + JSON.stringify(kunci).replace(/"/g, "&quot;") + ')">Hanya tampilkan item ini</button>';
  m.classList.remove("hidden");
  // Diposisikan sesudah tampil supaya ukurannya terukur; dijaga tetap di layar.
  const lebar = m.offsetWidth || 240, tinggi = m.offsetHeight || 110;
  const x = Math.max(8, Math.min((ev && ev.clientX) || 8, window.innerWidth - lebar - 8));
  const y = Math.max(8, Math.min((ev && ev.clientY) || 8, window.innerHeight - tinggi - 8));
  m.style.left = x + "px"; m.style.top = y + "px";
}
function jmTutupMenuItem_() {
  const m = document.getElementById("jm-menu-item");
  if (m) m.classList.add("hidden");
}
/* v232 -- LAYAR SEMPIT
   Di ~390 px, toolbar yang menumpuk vertikal memakan satu layar penuh sebelum
   data pertama terlihat, dan legenda 4 baris lagi. Solusinya laci: kontrol
   filter DIPINDAH (bukan disalin) ke #jm-laci lewat JS. Di desktop laci diberi
   display:contents -- anak-anaknya mengalir seolah tidak pernah pindah, jadi
   desktop piksel-identik. Di layar sempit laci tertutup untuk semua orang
   (keputusan 2 Sep 2026) dan dibuka tombol Filter.

   Tombol Filter WAJIB berlencana jumlah filter aktif. Filter tersembunyi yang
   menyala tanpa penanda adalah jebakan klasik: "kok PO-nya hilang?" padahal
   filter klien menyala di laci yang tertutup. Lencana hanya menghitung filter
   yang MENYEMBUNYIKAN data (klien, line) -- lebar minggu dan centang bawaan
   bukan jebakan. */
var JM_LACI_BUKA = false;   // sengaja tidak dipersistensi: selalu tertutup saat halaman dibuka

/* v268 -- FILTER = MODAL, bukan laci. Laci terbuka mendorong matriks 600 px ke
   bawah di tablet, padahal filter bekerja seketika dan tidak perlu menetap di
   layar. Elemen #jm-laci (dan semua kontrol ber-id di dalamnya) DIPINDAH utuh
   ke dalam modal, jadi jmIsiFilter_/jmUbahFilter/harness tidak berubah.
   Berlaku di semua lebar layar: satu jalur kode, satu perilaku. */
function jmModalFilter_() {
  let m = document.getElementById("jm-modal-filter");
  if (m) return m;
  const laci = document.getElementById("jm-laci");
  if (!laci) return null;
  m = document.createElement("div");
  m.id = "jm-modal-filter"; m.className = "jm-modal jm-modal-filter hidden";
  m.innerHTML = '<div class="jm-modal-kotak jm-modal-kotak-filter" role="dialog" aria-modal="true">' +
    '<div class="jm-modal-kepala"><span class="jm-modal-judul">Filter tampilan</span>' +
    '<button type="button" class="jm-modal-tutup" onclick="jmToggleLaci(false)" aria-label="Tutup" title="Tutup (Esc)">\u00d7</button></div>' +
    '<div class="jm-modal-isi"></div>' +
    '<div class="jm-modal-kaki"><span class="jm-modal-kaki-ket">Perubahan langsung diterapkan ke matriks.</span>' +
    '<button type="button" class="jm-btn jm-btn-utama" id="jm-filter-selesai" onclick="jmToggleLaci(false)">Selesai</button></div></div>';
  document.body.appendChild(m);
  m.querySelector(".jm-modal-isi").appendChild(laci);   // dipindah, bukan disalin
  laci.classList.add("jm-laci-buka");                    // di dalam modal laci selalu tergelar; modal-lah yang disembunyikan
  // v269: legenda ikut ke modal, selalu tergelar di bawah filter.
  const leg = document.getElementById("jm-legenda");
  if (leg) {
    const bag = document.createElement("div");
    bag.className = "jm-modal-legenda";
    bag.innerHTML = '<div class="jm-modal-legenda-judul">Keterangan warna</div>';
    bag.appendChild(leg);
    leg.classList.add("jm-legenda-buka");
    m.querySelector(".jm-modal-isi").appendChild(bag);
  }
  m.addEventListener("click", function (ev) { if (ev.target === m) jmToggleLaci(false); });
  return m;
}
function jmToggleLaci(paksa) {
  const m = jmModalFilter_();
  if (!m) return;
  JM_LACI_BUKA = typeof paksa === "boolean" ? paksa : !JM_LACI_BUKA;
  m.classList.toggle("hidden", !JM_LACI_BUKA);
  document.body.classList.toggle("jm-modal-terbuka", JM_LACI_BUKA || !!(document.getElementById("jm-modal") && !document.getElementById("jm-modal").classList.contains("hidden")));
  if (!JM_LACI_BUKA) jmTutupPanelPilih_();
  const btn = document.getElementById("jm-btn-laci");
  if (btn) btn.classList.toggle("jm-sumbu-aktif", JM_LACI_BUKA);
}
// NISAN v291 (AUDIT FE-17): jmToggleLegenda() dihapus -- tombolnya dicabut v269 (legenda di modal Filter).

/* v250 -- MEMAKSIMALKAN LAYAR UNTUK MATRIKS
   Diukur 3 Sep 2026 di 1440x900: 312 px (35% layar) habis sebelum matriks --
   header 68, baris form 58, kartu toolbar dua baris 132, legenda 32, jarak 22.
   Dan max-height matriks dipatok calc(100vh - 220px): kotaknya 92 px lebih
   panjang dari layar, halaman ikut bergulir, bilah gulir mendatarnya
   tersembunyi -- "dua gulir".

   Tiga perubahan, semuanya di halaman ini saja (header situs dipakai 18
   halaman, tidak disentuh):
   1. Toolbar SATU baris di semua lebar: laci filter v232 (tertutup + lencana
      jumlah filter aktif) sekarang berlaku di desktop juga -- satu baris utuh
      dengan empat select + centang tidak muat di 1400 px (~1.800 px).
      Legenda di balik tombol "Keterangan" di toolbar.
   2. Form jadi MODAL: elemen form dipindah utuh (id tetap, jadi seluruh kode
      form tidak tahu bedanya) ke kotak melayang; dibuka tombol "+ Jadwal"
      atau klik bar. Klik bar tidak lagi harus menggulir ke atas ke form.
   3. Tinggi matriks dihitung dari posisi atasnya yang SEBENARNYA
      (jmPasTinggi_), lewat variabel CSS supaya aturan @media print tetap
      menang. Dihitung ulang saat resize dan saat laci/legenda dibuka. */
function jmPasTinggi_() {
  const gulir = document.querySelector("#jm-matriks .jm-gulir");
  if (!gulir) return;
  const atasDokumen = gulir.getBoundingClientRect().top + window.scrollY;
  const tinggi = Math.max(240, window.innerHeight - atasDokumen - 16);
  gulir.style.setProperty("--jm-tinggi", Math.round(tinggi) + "px");
}
let JM_RESIZE_TUNGGU = null;
function jmPasTinggiNanti_() {
  clearTimeout(JM_RESIZE_TUNGGU);
  JM_RESIZE_TUNGGU = setTimeout(jmPasTinggi_, 120);
}
window.addEventListener("resize", jmPasTinggiNanti_);

/* v252. Diukur 3 Sep 2026 di produksi: sisa 61 px di bawah matriks, jadi 16
   sesudah resize. Tingginya dihitung saat bilah "Data tersimpan pukul ...
   memperbarui dari server" masih ada di atas matriks; bilah itu disembunyikan
   SESUDAH render terakhir, dan tidak ada yang menghitung ulang. Memanggil
   jmPasTinggi_ di tiap tempat yang mengubah tinggi di atas matriks akan
   selalu tertinggal satu tempat -- yang benar: amati ukurannya. ResizeObserver
   pada semua elemen di atas matriks memicu hitung ulang apa pun sebabnya
   (bilah status, peringatan, antrean, laci, legenda, toolbar yang membungkus). */
let JM_PENGAMAT_TINGGI = null;
function jmPasangPengamatTinggi_() {
  if (JM_PENGAMAT_TINGGI || typeof ResizeObserver === "undefined") return;
  JM_PENGAMAT_TINGGI = new ResizeObserver(jmPasTinggiNanti_);
  ["jm-status-data", "jm-peringatan", "jm-antrean", "jm-laci", "jm-legenda", "jm-form-wrap"]
    .forEach(function (id) { const el = document.getElementById(id); if (el) JM_PENGAMAT_TINGGI.observe(el); });
  const alat = document.querySelector(".jm-alat"); if (alat) JM_PENGAMAT_TINGGI.observe(alat);
  const head = document.querySelector(".db-header"); if (head) JM_PENGAMAT_TINGGI.observe(head);
}

/* v251 -- MODE FOKUS
   Untuk layar besar (rapat pagi, monitor lantai): header situs dan latar
   dekoratif disembunyikan, tinggal toolbar satu baris + matriks. Tidak
   dipersistenkan -- seperti laci -- supaya orang yang tak sengaja menekannya
   lalu memuat ulang halaman kembali ke tampilan biasa. Keluar: tombol yang
   sama, atau Esc (bertingkat: modal/menu/panel yang terbuka ditutup dulu).
   requestFullscreen dicoba sebagai bonus (klik tombol = gestur pengguna);
   kalau browser keluar fullscreen sendiri, mode fokus ikut keluar. */
let JM_FOKUS = false;
function jmFokus(aktif) {
  JM_FOKUS = (aktif === undefined) ? !JM_FOKUS : !!aktif;
  document.body.classList.toggle("jm-fokus", JM_FOKUS);
  const b = document.getElementById("jm-btn-fokus");
  if (b) {
    b.classList.toggle("jm-sumbu-aktif", JM_FOKUS);
    b.innerHTML = JM_FOKUS
      ? '<span class="jm-lbl-panjang">Keluar fokus</span><span class="jm-lbl-pendek">\u2716</span>'
      : '<span class="jm-lbl-panjang">Fokus</span><span class="jm-lbl-pendek">\u2922</span>';
    b.title = JM_FOKUS ? "Keluar mode fokus (Esc)" : "Mode fokus: sembunyikan header, matriks selebar layar";
  }
  try {
    if (JM_FOKUS && document.documentElement.requestFullscreen && !document.fullscreenElement) {
      const p = document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(function () {});
    } else if (!JM_FOKUS && document.fullscreenElement && document.exitFullscreen) {
      const q = document.exitFullscreen(); if (q && q.catch) q.catch(function () {});
    }
  } catch (e) { /* fullscreen hanya bonus */ }
  // Header hilang/muncul menggeser matriks; tunggu satu frame supaya layout selesai.
  requestAnimationFrame(jmPasTinggi_);
  setTimeout(jmPasTinggi_, 150);
}
document.addEventListener("fullscreenchange", function () {
  if (!document.fullscreenElement && JM_FOKUS) jmFokus(false);
});

function jmModal_() {
  let m = document.getElementById("jm-modal");
  if (m) return m;
  const wrap = document.getElementById("jm-form-wrap");
  const form = wrap ? wrap.querySelector(".jm-form") : null;
  const judul = document.getElementById("jm-form-judul");
  if (!wrap || !form) return null;
  m = document.createElement("div");
  m.id = "jm-modal"; m.className = "jm-modal hidden";
  m.innerHTML = '<div class="jm-modal-kotak" role="dialog" aria-modal="true">' +
    '<div class="jm-modal-kepala"><span class="jm-modal-judul"></span>' +
    '<button type="button" class="jm-modal-tutup" onclick="jmTutupForm()" aria-label="Tutup" title="Tutup (Esc)">\u00d7</button></div>' +
    '<div class="jm-modal-isi"></div></div>';
  document.body.appendChild(m);
  // Judul & form DIPINDAH, bukan disalin: id-nya tetap, kode form tidak berubah.
  const kepala = m.querySelector(".jm-modal-judul");
  if (judul) kepala.appendChild(judul);
  m.querySelector(".jm-modal-isi").appendChild(form);
  wrap.classList.add("jm-form-wrap-kosong");   // sisa <details> disembunyikan CSS
  m.addEventListener("click", function (ev) { if (ev.target === m) jmTutupForm(); });
  return m;
}
function jmBukaForm() {
  if (!JM_BOLEH_TULIS) return;
  const m = jmModal_();
  if (!m) return;
  m.classList.remove("hidden");
  document.body.classList.add("jm-modal-terbuka");
  const k = m.querySelector(".jm-modal-kotak");
  if (k) k.classList.toggle("jm-mode-edit", !!JM_EDIT_ID);
  const pertama = document.getElementById("jm-in-item");
  if (pertama && pertama.focus && !JM_EDIT_ID) pertama.focus();
}
function jmTutupForm() {
  const m = document.getElementById("jm-modal");
  if (m) m.classList.add("hidden");
  document.body.classList.remove("jm-modal-terbuka");
  if (JM_EDIT_ID) jmFormBatal();   // keluar dari mode ubah: form kembali ke tambah
}
/** Tombol "+ Jadwal": buka form tambah baru untuk item apa pun. */
function jmTambahJadwal() {
  if (JM_EDIT_ID) jmFormBatal();
  jmFormPesan_("");
  jmFormItemBerubah();
  jmBukaForm();
}

/* v254 -- FILTER MULTI-PILIH (tahap); v255 -- juga KLIEN dan LINE, satu
   mekanisme. Tiap filter: tombol #jm-f-<jenis> (id sama dengan <select> lama,
   jadi harness pengukur toolbar tidak berubah) yang membuka panel kotak
   centang #jm-panel-<jenis>. Nilai disimpan sebagai DAFTAR di JM_LIHAT;
   kosong = semua. Sesi lama yang menyimpan string diterima (jmDaftarDari_).

   Opsi klien & line diturunkan dari DATA YANG ADA (items + lines + line yang
   muncul di bar), bukan dari <option> di template: line yang dipakai bar tapi
   belum ada di master tetap bisa dipilih -- kalau tidak, bar-nya ada tapi
   tidak bisa disaring, jebakan diam-diam. */
const JM_FILTER_PILIH = {
  tahap: { judul: "Tahap yang ditampilkan", semua: "Semua tahap", satuan: "tahap",
    opsi: function () { return ((JM_DATA && JM_DATA.tahap) || []).map(function (t) { return { v: t, l: t }; }); } },
  klien: { judul: "Klien yang ditampilkan", semua: "Semua klien", satuan: "klien",
    opsi: function () {
      const peta = {};
      ((JM_DATA && JM_DATA.items) || []).forEach(function (it) { if (it.idKlien) peta[it.idKlien] = it.namaKlien || it.idKlien; });
      return Object.keys(peta).sort(function (a, b) { return String(peta[a]).localeCompare(String(peta[b])); })
        .map(function (id) { return { v: id, l: peta[id] }; });
    } },
  line: { judul: "Line yang ditampilkan", semua: "Semua line", satuan: "line",
    opsi: function () {
      const peta = {}, urut = [];
      ((JM_DATA && JM_DATA.lines) || []).forEach(function (l) { if (l.idLine && !peta[l.idLine]) { peta[l.idLine] = l.namaLine || l.idLine; urut.push(l.idLine); } });
      ((JM_DATA && JM_DATA.bar) || []).forEach(function (b) { if (b.line && !peta[b.line]) { peta[b.line] = b.namaLine || b.line; urut.push(b.line); } });
      return urut.map(function (id) { return { v: id, l: peta[id] }; });
    } },
  // v256: nasib item. Nilai yang disimpan = hasil jmKeadaan_(item).
  keadaan: { judul: "Keadaan item yang ditampilkan", semua: "Semua keadaan", satuan: "keadaan",
    opsi: function () { return JM_DAFTAR_KEADAAN.slice(); } }
};
const JM_DAFTAR_KEADAAN = [
  { v: "aktif", l: "Aktif (PO berjalan)" }, { v: "rencana", l: "Rencana (order request)" },
  { v: "batal", l: "Batal (request ditolak / PO cancel)" }, { v: "selesai", l: "Selesai" }
];
function jmDaftarDari_(x) {
  if (Array.isArray(x)) return x.filter(function (v) { return typeof v === "string" && v; });
  if (typeof x === "string" && x) return [x];
  return [];
}
/** true kalau nilai ini lolos filter jenis tsb (daftar kosong = semua). */
function jmPilihAktif_(jenis, v) {
  const d = JM_LIHAT[jenis];
  return !d.length || d.indexOf(v) !== -1;
}
function jmTahapAktif_(t) { return jmPilihAktif_("tahap", t); }
function jmLabelPilih_(jenis) {
  const k = JM_FILTER_PILIH[jenis], d = JM_LIHAT[jenis];
  if (!d.length) return k.semua;
  if (d.length === 1) {
    const o = k.opsi().filter(function (x) { return x.v === d[0]; })[0];
    return o ? o.l : d[0];
  }
  return d.length + " " + k.satuan;
}
/** Tombol filter: <select> dari template diganti tombol ber-id sama; label & title disegarkan. */
function jmTombolPilih_(jenis, laci) {
  let el = document.getElementById("jm-f-" + jenis);
  if (el && el.tagName === "SELECT") {
    const b = document.createElement("button");
    b.id = el.id; b.type = "button"; b.className = "jm-btn jm-f-pilih jm-f-" + jenis;
    el.parentNode.replaceChild(b, el);
    el = b;
  } else if (!el) {
    el = document.createElement("button");
    el.id = "jm-f-" + jenis; el.type = "button"; el.className = "jm-btn jm-f-pilih jm-f-" + jenis;
    (laci || document.querySelector(".jm-alat")).appendChild(el);
  }
  el.onclick = function (ev) { jmBukaPanelPilih_(jenis, ev); };
  el.textContent = jmLabelPilih_(jenis);
  const d = JM_LIHAT[jenis];
  el.title = d.length ? JM_FILTER_PILIH[jenis].judul + ": " + d.join(", ") : "Pilih " + JM_FILTER_PILIH[jenis].satuan + " yang ditampilkan (boleh lebih dari satu)";
  return el;
}
function jmSegarkanTombolPilih_() {
  ["tahap", "klien", "line", "keadaan"].forEach(function (j) { if (document.getElementById("jm-f-" + j)) jmTombolPilih_(j); });
}
function jmPanelPilih_(jenis) {
  let p = document.getElementById("jm-panel-" + jenis);
  if (!p) {
    p = document.createElement("div");
    p.id = "jm-panel-" + jenis; p.className = "jm-panel-sembunyi jm-panel-pilih hidden";
    document.body.appendChild(p);
    p.addEventListener("change", function (ev) {
      const cb = ev.target;
      if (!cb || cb.tagName !== "INPUT") return;
      if (cb.hasAttribute("data-semua")) {
        JM_LIHAT[jenis] = [];
      } else {
        const v = cb.getAttribute("data-nilai");
        const d = JM_LIHAT[jenis], ada = d.indexOf(v);
        if (cb.checked && ada === -1) d.push(v);
        if (!cb.checked && ada !== -1) d.splice(ada, 1);
        const urut = JM_FILTER_PILIH[jenis].opsi().map(function (o) { return o.v; });
        d.sort(function (a, b) { return urut.indexOf(a) - urut.indexOf(b); });   // stabil untuk label & sessionStorage
      }
      jmSimpanLihat_(); jmRender();   // jmRender -> jmRenderLaci_ -> label & lencana
      jmIsiPanelPilih_(jenis, p);      // panel tetap terbuka, centang ikut keadaan baru
    });
  }
  return p;
}
function jmIsiPanelPilih_(jenis, p) {
  const k = JM_FILTER_PILIH[jenis], d = JM_LIHAT[jenis], opsi = k.opsi();
  const adaDiOpsi = {}; opsi.forEach(function (o) { adaDiOpsi[o.v] = true; });
  // Nilai yang sedang aktif tapi tidak ada di data hari ini tetap ditampilkan
  // (bertanda), supaya bisa dilepas -- bukan hilang diam-diam.
  const yatim = d.filter(function (v) { return !adaDiOpsi[v]; }).map(function (v) { return { v: v, l: v + " (tidak ada di data)" }; });
  p.innerHTML = '<div class="jm-panel-kepala"><b>' + jmEsc_(k.judul) + '</b></div>' +
    '<div class="jm-panel-daftar">' +
    '<label class="jm-panel-baris"><input type="checkbox" data-semua="1"' + (d.length ? '' : ' checked') + '> <span>' + jmEsc_(k.semua) + '</span></label>' +
    opsi.concat(yatim).map(function (o) {
      return '<label class="jm-panel-baris"><input type="checkbox" data-nilai="' + jmEsc_(o.v) + '"' +
        (d.indexOf(o.v) !== -1 ? ' checked' : '') + '> <span>' + jmEsc_(o.l) + '</span></label>';
    }).join("") + '</div>';
}
function jmBukaPanelPilih_(jenis, ev) {
  const p = jmPanelPilih_(jenis);
  if (!p.classList.contains("hidden")) { jmTutupPanelPilih_(); return; }
  jmTutupMenuItem_(); jmTutupPanelSembunyi_(); jmTutupPanelPilih_();
  jmIsiPanelPilih_(jenis, p);
  p.classList.remove("hidden");
  const btn = (ev && ev.currentTarget) || document.getElementById("jm-f-" + jenis);
  const r = btn ? btn.getBoundingClientRect() : { left: 8, bottom: 8 };
  const lebar = p.offsetWidth || 260, tinggi = p.offsetHeight || 200;
  p.style.left = Math.max(8, Math.min(r.left, window.innerWidth - lebar - 8)) + "px";
  p.style.top = Math.max(8, Math.min(r.bottom + 6, window.innerHeight - tinggi - 8)) + "px";
}
/** Menutup panel pilih mana pun yang terbuka. */
function jmTutupPanelPilih_() {
  ["tahap", "klien", "line", "keadaan"].forEach(function (j) {
    const p = document.getElementById("jm-panel-" + j);
    if (p) p.classList.add("hidden");
  });
}
/** @deprecated sejak v255 (6 Sep 2026 ditandai, AUDIT FE-17): nama lama v254, hanya dipanggil harness -- kode produksi memakai jmTutupPanelPilih_. */
function jmTutupPanelTahap_() { jmTutupPanelPilih_(); }

function jmRenderLaci_() {
  const alat = document.querySelector(".jm-alat");
  if (!alat) return;

  let laci = document.getElementById("jm-laci");
  if (!laci) {
    laci = document.createElement("div");
    laci.id = "jm-laci"; laci.className = "jm-laci";
    // Elemen DIPINDAH utuh -- id, value, dan onchange ikut, jadi
    // jmIsiFilter_/jmUbahFilter tidak perlu tahu apa-apa soal laci.
    const pindah = [document.getElementById("jm-f-minggu"),
      document.getElementById("jm-f-klien"), document.getElementById("jm-f-line"),
      alat.querySelector("label.jm-cek")];
    Array.prototype.forEach.call(alat.querySelectorAll("button"), function (b) {
      if (b.textContent.trim() === "Muat ulang") pindah.push(b);
    });
    alat.appendChild(laci);
    pindah.forEach(function (el) { if (el) laci.appendChild(el); });
  }

  // v233: dropdown tahap. SEMANTIK YANG DIPUTUSKAN SADAR (2 Sep 2026):
  // filter line tetap tingkat-ITEM -- "item yang dijahit di line ini",
  // dihitung dari SEMUA bar item -- sedangkan tahap tingkat-BARIS. Dengan
  // begitu "Cutting + line Bu Tini" berarti "baris Cutting milik item yang
  // dijahit di line Bu Tini". Kalau keduanya di-AND-kan di tingkat bar,
  // hasilnya SELALU kosong (bar Cutting tidak punya line) -- jebakan.
  // v254: filter tahap MULTI-PILIH. Dulu <select> satu nilai -- "Sewing DAN
  // Finishing bersamaan" tidak mungkin, padahal itu pasangan yang lazim
  // dipantau bersama. Sekarang tombol (id tetap #jm-f-tahap supaya harness
  // pengukur baris tidak berubah) yang membuka panel kotak centang.
  if (!document.getElementById("jm-f-tahap")) {
    const selT = jmTombolPilih_("tahap", laci);
    const selM2 = document.getElementById("jm-f-minggu");
    if (selM2 && selM2.parentNode === laci) laci.insertBefore(selT, selM2.nextSibling);
    else laci.insertBefore(selT, laci.firstChild);
  }
  // v256: tombol keadaan, tepat sesudah tahap.
  if (!document.getElementById("jm-f-keadaan")) {
    const selK = jmTombolPilih_("keadaan", laci);
    const selT2 = document.getElementById("jm-f-tahap");
    if (selT2 && selT2.parentNode === laci) laci.insertBefore(selK, selT2.nextSibling);
  }
  // v255: <select> klien & line dari template diganti tombol ber-id sama (di tempatnya).
  jmSegarkanTombolPilih_();

  let btn = document.getElementById("jm-btn-laci");
  if (!btn) {
    btn = document.createElement("button");
    btn.id = "jm-btn-laci"; btn.type = "button"; btn.className = "jm-btn jm-btn-laci";
    btn.onclick = jmToggleLaci;
    laci.parentNode.insertBefore(btn, laci);
  }
  const n = (JM_LIHAT.klien.length ? 1 : 0) + (JM_LIHAT.line.length ? 1 : 0) + (JM_LIHAT.tahap.length ? 1 : 0) +
    (JM_LIHAT.keadaan.length ? 1 : 0);
  btn.innerHTML = "Filter" + (n ? ' <span class="jm-laci-lencana">' + n + "</span>" : "");

  // NISAN v269: tombol "Keterangan" di toolbar (v250) dan tautan "Keterangan
  // warna" di laci (v266) dihapus -- legenda kini SELALU tergelar di bagian
  // bawah modal Filter (jmModalFilter_), semua lebar layar. Satu tempat, satu
  // perilaku, satu kapsul lebih sedikit di toolbar.
  // v250: "+ Jadwal" membuka form (modal). Mengikuti gerbang tulis yang sama
  // dengan form: peran tanpa hak tulis tidak melihatnya.
  let bj = document.getElementById("jm-btn-jadwal");
  if (!bj) {
    bj = document.createElement("button");
    bj.id = "jm-btn-jadwal"; bj.type = "button"; bj.className = "jm-btn jm-btn-utama jm-btn-jadwal";
    bj.innerHTML = '<span class="jm-lbl-panjang">+ Jadwal</span><span class="jm-lbl-pendek">+</span>';
    bj.title = "Tambah jadwal";
    bj.onclick = jmTambahJadwal;
    alat.appendChild(bj);
  }
  bj.classList.toggle("hidden", !JM_BOLEH_TULIS);
  // Modal dibuat SEKARANG, bukan saat pertama dibuka: selama form masih di
  // <details>, baris "Tambah jadwal" tetap memakan 58 px di atas matriks --
  // persis yang mau dihilangkan. jmModal_ idempoten.
  jmModal_();
  // v266 (HP): pemutus baris memaksa bilah alat jadi dua baris rapat:
  //   [nav] ........ [sumbu] [+]   |   [rentang · item · baris · deviasi] [Filter]
  // Di desktop elemen ini display:none (tanpa efek). Legenda: tombol "Ket."
  // disembunyikan di HP, penggantinya tautan di dalam laci Filter.
  if (!document.getElementById("jm-alat-putus")) {
    const pt = document.createElement("div");
    pt.id = "jm-alat-putus"; pt.className = "jm-alat-putus"; pt.setAttribute("aria-hidden", "true");
    alat.appendChild(pt);
  }
  // v251: tombol mode fokus, untuk semua peran (hanya tampilan).
  if (!document.getElementById("jm-btn-fokus")) {
    const bf = document.createElement("button");
    bf.id = "jm-btn-fokus"; bf.type = "button"; bf.className = "jm-btn jm-btn-fokus";
    bf.onclick = function () { jmFokus(); };
    alat.appendChild(bf);
    jmFokus(false);   // isi label awal
  }
  jmModalFilter_();   // v268: laci pindah ke modal SEKARANG (idempoten), bukan saat pertama dibuka
}

/** Tombol disuntik ke toolbar dari JS supaya template Blogger hanya naik tag. */
function jmRenderTombolMode_() {
  const jangkar = document.getElementById("jm-f-minggu");
  if (!jangkar || !jangkar.parentNode) return;
  let w = document.getElementById("jm-sumbu");
  if (!w) {
    w = document.createElement("div");
    w.id = "jm-sumbu"; w.className = "jm-sumbu";
    // v234: dua versi label. Di 390 px, "Per artikel | Per tahap" + nav +
    // Filter = +-430 px -- meluber. Label pendek + padding rapat membuat
    // ketiganya muat SEJAJAR di satu baris. CSS yang memilih versi mana yang
    // tampil; JS-nya selalu menggambar keduanya.
    w.innerHTML = '<button type="button" data-mode="artikel" onclick="jmGantiMode(\'artikel\')">' +
                    '<span class="jm-lbl-panjang">Per artikel</span><span class="jm-lbl-pendek">Artikel</span></button>' +
                  '<button type="button" data-mode="tahap" onclick="jmGantiMode(\'tahap\')">' +
                    '<span class="jm-lbl-panjang">Per tahap</span><span class="jm-lbl-pendek">Tahap</span></button>' +
                  // v341: kalender. Ditaruh di antara Tahap dan Hari supaya lima tombolnya
                  // membentuk satu runtun perbesaran dari kiri ke kanan:
                  // matriks (artikel, tahap) -> Bulan -> Minggu -> Hari, arah yang sama
                  // dengan klik turun tingkat (sel bulan -> minggu -> hari).
                  // Sengaja TANPA pasangan label panjang/pendek: di layar sempit sumbu
                  // kini punya baris sendiri (lihat @media 640 di CSS), jadi "Bulan" dan
                  // "Minggu" muat utuh. Dua label yang isinya sama cuma menipu pembaca.
                  '<button type="button" data-mode="bulan" onclick="jmGantiMode(\'bulan\')">Bulan</button>' +
                  '<button type="button" data-mode="minggu" onclick="jmGantiMode(\'minggu\')">Minggu</button>' +
                  // v278: mode ketiga -- daftar pekerjaan satu hari (bawaan tetap matriks)
                  '<button type="button" data-mode="harian" onclick="jmGantiMode(\'harian\')">' +
                    '<span class="jm-lbl-panjang">Per hari</span><span class="jm-lbl-pendek">Hari</span></button>';
    jangkar.parentNode.insertBefore(w, jangkar);
  }
  Array.prototype.forEach.call(w.querySelectorAll("button"), function (b) {
    b.classList.toggle("jm-sumbu-aktif", b.getAttribute("data-mode") === JM_LIHAT.mode);
  });
  jmRenderNavJudul_();
}

/* v341 -- TOMBOL NAV TIDAK BOLEH BERBOHONG.
   Judulnya dipatok di template ("Mundur seminggu") sementara jmGeser sudah
   memindahkan SEHARI di mode harian sejak v278, dan sekarang SEBULAN di mode
   bulan. Judul itu diperbaiki dari sini, bukan dengan menempel template ulang:
   satu-satunya yang tahu modenya adalah JS.
   Lebar jendela (#jm-f-minggu) hanya berarti untuk matriks. Di tiga mode lain
   ia di-disable, bukan disembunyikan -- ia memegang satu sel grid di laci
   filter layar sempit, dan menghilangkannya menggeser pasangan sel di
   sebelahnya. Nilainya tetap terbaca jmUbahFilter, jadi lebar jendela matriks
   tidak berubah saat kembali. */
function jmRenderNavJudul_() {
  const satuan = JM_LIHAT.mode === "harian" ? "sehari" : JM_LIHAT.mode === "bulan" ? "sebulan" : "seminggu";
  Array.prototype.forEach.call(document.querySelectorAll(".jm-nav button"), function (b) {
    const aksi = b.getAttribute("onclick") || "";
    if (aksi.indexOf("jmGeser(-1)") !== -1) b.title = "Mundur " + satuan;
    else if (aksi.indexOf("jmGeser(1)") !== -1) b.title = "Maju " + satuan;
  });
  const selM = document.getElementById("jm-f-minggu");
  if (selM) {
    const matriks = JM_LIHAT.mode === "artikel" || JM_LIHAT.mode === "tahap";
    selM.disabled = !matriks;
    selM.title = matriks ? "Lebar jendela" : "Lebar jendela hanya berlaku di mode Per artikel & Per tahap";
  }
}

const JM_HARI = ["S", "S", "R", "K", "J", "S"]; // Senin..Sabtu
const JM_BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
// v341: judul mode Bulan ("September 2026"); baris info punya ruang untuk itu.
const JM_BULAN_PANJANG = ["Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

// Kelas warna per tahap. Nama tahap datang dari backend (TAHAP_JADWAL); kalau
// backend menambah tahap baru yang belum ada di sini, jatuh ke kelas "lain".
const JM_KELAS_TAHAP = {
  "Pola & Marker": "pola",
  "Pola & Konsumsi": "pola",   // nama lama (v214-v223), masih bisa datang dari sheet
  "Sampel": "sampel",          // v224
  "Pengadaan Bahan": "bahan",
  "Cutting": "cutting",
  "Interlining": "interlining",
  "Sewing": "sewing",
  "Finishing": "finishing",
  "Pengiriman": "kirim"
};

// ---------- util ----------

function jmEsc_(s) {
  return (typeof rjdEscapeHtml_ === "function")
    ? rjdEscapeHtml_(s)
    : String(s === null || s === undefined ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");   // v291 (AUDIT FE-16): ' ikut, samakan dengan rjdEscapeHtml_
}

function jmIso_(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
    "-" + String(d.getDate()).padStart(2, "0");
}

function jmDariIso_(s) {
  // "yyyy-MM-dd" -> Date lokal tengah malam. Sengaja tidak new Date(s) --
  // itu ditafsirkan UTC dan mundur sehari di WIB.
  const p = String(s || "").split("-");
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
}

function jmSenin_(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const geser = (x.getDay() + 6) % 7; // Senin=0 ... Minggu=6
  x.setDate(x.getDate() - geser);
  return x;
}

function jmTambahHari_(d, n) {
  const x = new Date(d.getTime());
  x.setDate(x.getDate() + n);
  return x;
}

function jmShow(id) {
  ["jm-login-box", "jm-loading", "jm-isi"].forEach(function (x) {
    const el = document.getElementById(x);
    if (el) el.classList.add("hidden");
  });
  const t = document.getElementById(id);
  if (t) t.classList.remove("hidden");
}

// ---------- sesi (pola sama dengan halaman upah) ----------

function jmBacaSesi_() {
  try {
    const raw = localStorage.getItem("db_session");
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!d.exp || d.exp * 1000 <= Date.now()) return null;
    return d.token;
  } catch (e) { return null; }
}

function jmSimpanSesi_(token) {
  try {
    const p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    localStorage.setItem("db_session", JSON.stringify({ token: token, exp: p.exp }));
  } catch (e) { /* private mode */ }
}

function jmHandleGoogleLogin(response) {
  JM_ID_TOKEN = response.credential;
  jmSimpanSesi_(response.credential);
  jmMulai();
}

function jmLogout() {
  JM_ID_TOKEN = null;
  try { localStorage.removeItem("db_session"); } catch (e) { /* private mode */ }
  if (typeof google !== "undefined" && google.accounts) google.accounts.id.disableAutoSelect();
  const b = document.getElementById("jm-nav-logout");
  if (b) b.classList.add("hidden");
  jmShow("jm-login-box");
}

function jmMulai() {
  // v226: data diminta SEKARANG, sejajar dengan pemeriksaan peran -- bukan
  // sesudahnya. Dulu dua permintaan berurutan (peran 3-4 dtk, lalu data 4-6
  // dtk); sekarang waktu tunggunya = yang terlama, bukan jumlah keduanya.
  // Aman: server tetap menolak data untuk yang tidak berhak; gerbang di
  // sini hanya menentukan APA yang digambar.
  JM_JANJI_DATA = jmAmbilData_();
  JM_JANJI_DATA.catch(function () { /* ditangani di jmMuat */ });
  if (typeof rjdJagaHalaman === "function") {
    rjdJagaHalaman(JM_ID_TOKEN, JM_API_URL, jmMulaiIsi_);
  } else {
    jmMulaiIsi_();
  }
}

function jmMulaiIsi_() {
  const b = document.getElementById("jm-nav-logout");
  if (b) b.classList.remove("hidden");
  jmBacaLihat_();
  // v226: snapshot lokal digambar lebih dulu (kalau ada, maks 3 hari), sambil
  // menunggu jawaban server. Ditandai jelas supaya orang tahu angkanya lama.
  const snap = (typeof rjdSnapshotBaca_ === "function") ? rjdSnapshotBaca_("jadwal", 3 * 24 * 60) : null;
  if (snap && snap.data && snap.data.bar) {
    JM_DARI_SNAPSHOT = true;
    jmShow("jm-isi");
    jmTerapkanData_(snap.data);
    jmStatusData_("Data tersimpan pukul " + rjdJamPendek_(snap.waktu) + " \u00b7 memperbarui dari server\u2026");
  } else {
    jmShow("jm-loading");
  }
  // v215: peran sudah di-cache oleh satpam -- tidak menambah permintaan.
  if (typeof rjdAmbilPeran_ === "function") {
    rjdAmbilPeran_(JM_API_URL, JM_ID_TOKEN)
      .then(function (d) { jmTerapkanBagian_(d); })
      .catch(function () { jmTerapkanBagian_(null); });
  }
  jmMuat();
}

/** Boleh menulis? Cermin BAGIAN_PER_AKSI["simpanJadwalManual"] = "ppic". */
function jmTerapkanBagian_(d) {
  const bagian = (d && d.bagian) ? d.bagian : [];
  const lintas = !!(d && d.lintasBagian);
  JM_BOLEH_TULIS = lintas || !bagian.length ||
    bagian.some(function (b) { return b === "ppic" || b === "produksi" || b === "semua" || b === "all"; });
  const f = document.getElementById("jm-form-wrap");
  if (f) f.classList.toggle("hidden", !JM_BOLEH_TULIS);
  document.body.classList.toggle("jm-bisa-tulis", JM_BOLEH_TULIS);
  // Peran dan data datang lewat dua permintaan yang urutannya tidak pasti;
  // kalau data lebih dulu, matriks (dan pesan kosongnya) sudah digambar
  // dengan asumsi belum boleh menulis -- gambar ulang dengan peran yang benar.
  if (JM_DATA) { jmIsiFormPilihan_(); jmRender(); }
}

// ---------- keadaan tampilan ----------

function jmBacaLihat_() {
  jmBacaMode_();
  jmBacaSembunyi_();   // v246
  try {
    const raw = sessionStorage.getItem("jm_lihat");
    if (!raw) return;
    const d = JSON.parse(raw);
    if (d.mulai) JM_LIHAT.mulai = jmDariIso_(d.mulai);
    if (d.minggu) JM_LIHAT.minggu = Number(d.minggu) || 8;
    if (typeof d.hari === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.hari)) JM_LIHAT.hari = d.hari;   // v278
    if (typeof d.bulan === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.bulan)) JM_LIHAT.bulan = d.bulan;   // v341
    // v255: dulu string tunggal; sesi lama diterima dan diubah jadi daftar.
    JM_LIHAT.klien = jmDaftarDari_(d.klien);
    JM_LIHAT.line = jmDaftarDari_(d.line);
    JM_LIHAT.keadaan = jmDaftarDari_(d.keadaan);
    if (typeof d.sembunyiLewat === "boolean") JM_LIHAT.sembunyiLewat = d.sembunyiLewat;
    // v254: dulu string tunggal; sesi lama yang masih menyimpan string diterima.
    if (Array.isArray(d.tahap)) JM_LIHAT.tahap = d.tahap.filter(function (x) { return typeof x === "string" && x; });
    else if (typeof d.tahap === "string") JM_LIHAT.tahap = d.tahap ? [d.tahap] : [];
  } catch (e) { /* abaikan */ }
}

function jmSimpanLihat_() {
  try {
    sessionStorage.setItem("jm_lihat", JSON.stringify({
      mulai: JM_LIHAT.mulai ? jmIso_(JM_LIHAT.mulai) : null,
      minggu: JM_LIHAT.minggu, klien: JM_LIHAT.klien, line: JM_LIHAT.line,
      sembunyiLewat: JM_LIHAT.sembunyiLewat, tahap: JM_LIHAT.tahap, keadaan: JM_LIHAT.keadaan,
      hari: JM_LIHAT.hari || null,   // v278
      bulan: JM_LIHAT.bulan || null   // v341
    }));
  } catch (e) { /* abaikan */ }
}

// ---------- muat data ----------

/**
 * Ambil data jadwal dari server. Mengembalikan Promise berisi data mentah;
 * tidak menyentuh layar. jmMuat() memakainya untuk memuat halaman, jmKirim_()
 * memakainya untuk MEMERIKSA hasil saat jawaban simpan/hapus tidak sampai.
 */
function jmAmbilData_() {
  return fetch(JM_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: JM_ID_TOKEN, action: "getJadwalManual" })
  })
  .then(function (r) { return r.text(); })
  .then(function (teks) {
    let data;
    try { data = JSON.parse(teks); }
    catch (e) { throw new Error("jawaban server tidak terbaca: " + String(teks).replace(/<[^>]*>/g, " ").trim().slice(0, 90)); }
    if (!data || !data.success) throw new Error((data && data.error) || "Gagal memuat jadwal.");
    return data;
  });
}

function jmTerapkanData_(data) {
  JM_DATA = data;
  JM_SUDAH_GULIR_AWAL = false;   // v289 (AUDIT FE-7): data baru dari server = gulir awal lagi
  // Jendela default: seminggu ke belakang dari hari ini, supaya bar yang
  // sedang berjalan kelihatan awalnya.
  if (!JM_LIHAT.mulai) JM_LIHAT.mulai = jmSenin_(jmTambahHari_(jmDariIso_(data.hariIni), -7));
  jmIsiFilter_();
  jmIsiFormPilihan_();
  jmRender();
  jmMasukHalaman_();   // v497: sekali per halaman dibuka (snapshot ATAU data segar, mana yang digambar lebih dulu)
}

function jmStatusData_(teks) {
  const el = document.getElementById("jm-status-data");
  if (!el) return;
  el.textContent = teks || "";
  el.classList.toggle("hidden", !teks);
  jmPasTinggiNanti_();   // v252: bilah ini yang membuat sisa 61 px (lihat jmPasangPengamatTinggi_)
}

/**
 * v289 (AUDIT FE-11): semua pembacaan yang MENGGAMBAR lewat sini. Tanpa penanda
 * generasi, Muat ulang yang lambat (penjaga fetch mengulang 2x, 5+ dtk) bisa
 * resolve SESUDAH flush antrean 60 dtk yang cepat -> jmTerapkanData_(data lama)
 * menghapus perubahan yang barusan terkirim dari layar dan snapshot ditulis basi.
 * Jawaban yang generasinya sudah lewat dibuang (resolve null).
 */
function jmMuatData_(pakai) {
  const gen = ++JM_GEN_DATA;
  return jmAmbilData_().then(function (d) { if (gen !== JM_GEN_DATA) return null; pakai(d); return d; });
}

function jmMuat() {
  const janji = JM_JANJI_DATA || jmAmbilData_();
  JM_JANJI_DATA = null;
  const gen = ++JM_GEN_DATA;   // v289 (AUDIT FE-11)
  janji
    .then(function (data) {
      if (gen !== JM_GEN_DATA) return;   // v289: sudah ada jawaban yang lebih baru
      jmShow("jm-isi");
      JM_DARI_SNAPSHOT = false;
      jmTerapkanData_(data);
      if (typeof rjdSnapshotSimpan_ === "function") rjdSnapshotSimpan_("jadwal", data);
      jmStatusData_("");
      jmKirimAntrean_();
    })
    .catch(function (e) {
      if (JM_DARI_SNAPSHOT) {
        // Snapshot tetap tampil; cukup beri tahu bahwa yang segar gagal.
        jmStatusData_("Tidak bisa memperbarui dari server (" + ((e && e.message) || "sambungan") + "). Menampilkan data tersimpan.");
        return;
      }
      jmShow("jm-isi");
      if (jmRupaBaru_() && jdGalatMuat_((e && e.message) || "Gagal menghubungi server. Periksa jaringan lalu muat ulang.")) return;
      document.getElementById("jm-matriks").innerHTML =
        '<div class="jm-kartu"><p class="jm-galat">' + jmEsc_((e && e.message) || "Gagal menghubungi server. Periksa jaringan lalu muat ulang.") + '</p></div>';
    });
}

// ---------- kotak keluar (v226) ----------
// Simpan/hapus yang gagal terkirim DAN gagal diverifikasi (= benar-benar
// tanpa sambungan) masuk antrean di localStorage, digambar sebagai bar
// "menunggu", dan dikirim ulang saat sambungan kembali / halaman dibuka lagi.
// Server punya anti-kembar, jadi pengiriman ulang selalu aman.
function jmAntreanBaca_() { try { return JSON.parse(localStorage.getItem(JM_ANTREAN_KUNCI) || "[]"); } catch (e) { return []; } }
function jmAntreanTulis_(q) { try { localStorage.setItem(JM_ANTREAN_KUNCI, JSON.stringify(q)); } catch (e) { /* kuota */ } }
function jmAntreanTambah_(action, muatan, label) {
  const q = jmAntreanBaca_();
  const id = "ANTRE:" + Date.now() + Math.floor(Math.random() * 100);
  q.push({ id: id, action: action, muatan: muatan, label: label, dibuat: Date.now(), status: "antre", percobaan: 0 });   // v287
  jmAntreanTulis_(q);
  // gambar optimistis
  if (action === "simpanJadwalManual" && JM_DATA) {
    const d = muatan.data;
    if (d.id) { JM_DATA.bar = (JM_DATA.bar || []).filter(function (b) { return b.id !== d.id; }); }
    JM_DATA.bar.push({ id: id, item: d.item, tahap: d.tahap, line: d.line || "", sub: d.sub || "",
      namaLine: d.line ? ((JM_DATA.lines || []).filter(function (l) { return l.idLine === d.line; })[0] || {}).namaLine || d.line : "",
      mulai: d.mulai, selesai: d.selesai, qty: d.qty || 0, keterangan: d.keterangan || "", menunggu: true });
    jmSinkronItems_(); jmRender();
  } else if (action === "hapusJadwalManual" && JM_DATA) {
    JM_DATA.bar = (JM_DATA.bar || []).filter(function (b) { return b.id !== muatan.id; });
    jmSinkronItems_(); jmRender();
  }
  jmRenderAntrean_();
  return id;
}
/* v287 (AUDIT Sesi 2) -- ANTREAN TIDAK PERNAH MENGHILANGKAN PEKERJAAN.
   Tiap entri: {id, action, muatan, label, dibuat, status: "antre"|"gagal",
   percobaan, alasan}. Tiga aturan:
   FE-1  localStorage adalah sumber kebenaran; entri dihapus SATU-SATU by id,
         tidak pernah menulis snapshot memori (jmAntreanTambah_ bisa menyisipkan
         entri baru di tengah pengiriman -- dulu tertimpa jmAntreanTulis_([])).
   FE-2  ditolak server = status "gagal" + alasan, TETAP di daftar (terlihat di
         atas matriks) dengan Buka di form / Coba lagi / Buang -- bukan dibuang
         ke pesan di modal yang tertutup.
   FE-2b jawaban bukan JSON (halaman HTML Google) = gagal seketika, bukan
         "masih offline" yang dicoba ulang tiap menit selamanya; kegagalan
         jaringan dihitung (percobaan), 5x -> gagal. */
const JM_ANTREAN_MAKS_PERCOBAAN = 5;
function jmAntreanUbah_(id, ubah) {
  const q = jmAntreanBaca_().map(function (x) { return x.id === id ? Object.assign({}, x, ubah) : x; });
  jmAntreanTulis_(q); return q;
}
function jmAntreanHapus_(id) {
  const q = jmAntreanBaca_().filter(function (x) { return x.id !== id; });
  jmAntreanTulis_(q); return q;
}
function jmAntreanAntre_() { return jmAntreanBaca_().filter(function (x) { return x.status !== "gagal"; }); }
function jmRenderAntrean_() {
  const q = jmAntreanBaca_();
  const el = document.getElementById("jm-antrean");
  if (!el) return;
  const antre = q.filter(function (x) { return x.status !== "gagal"; });
  const gagal = q.filter(function (x) { return x.status === "gagal"; });
  el.classList.toggle("hidden", !q.length);
  if (!q.length) { el.innerHTML = ""; return; }
  let html = antre.length
    ? '<div><b>' + antre.length + ' perubahan menunggu dikirim</b> \u2014 akan terkirim otomatis saat sambungan kembali. ' +
      '<button class="jm-btn" onclick="jmKirimAntrean_(true)" type="button">Kirim sekarang</button></div>'
    : '';
  if (gagal.length) {
    html += '<div class="jm-antrean-gagal"><b>' + gagal.length + ' perubahan GAGAL terkirim</b> \u2014 tidak tersimpan di sheet; putuskan satu per satu:' +
      '<ul>' + gagal.map(function (x) {
        return '<li><span class="jm-antrean-label">' + jmEsc_(x.label || x.action) + '</span> \u2014 ' + jmEsc_(x.alasan || "?") +
          ' <button class="jm-btn jm-btn-kecil" data-id="' + jmEsc_(x.id) + '" onclick="jmAntreanBukaForm_(this.dataset.id)" type="button">Buka di form</button>' +
          ' <button class="jm-btn jm-btn-kecil" data-id="' + jmEsc_(x.id) + '" onclick="jmAntreanCobaLagi_(this.dataset.id)" type="button">Coba lagi</button>' +
          ' <button class="jm-btn jm-btn-kecil jm-btn-bahaya" data-id="' + jmEsc_(x.id) + '" onclick="jmAntreanBuang_(this.dataset.id)" type="button">Buang</button></li>';
      }).join("") + '</ul></div>';
  }
  el.innerHTML = html;
}
function jmAntreanBuang_(id) {
  const x = jmAntreanBaca_().filter(function (y) { return y.id === id; })[0];
  if (x && !window.confirm("Buang perubahan \"" + (x.label || x.action) + "\"? Ia tidak tersimpan di sheet dan tidak bisa dikembalikan.")) return;
  jmAntreanHapus_(id); jmRenderAntrean_();
}
function jmAntreanCobaLagi_(id) {
  jmAntreanUbah_(id, { status: "antre", percobaan: 0, alasan: "" }); jmRenderAntrean_(); jmKirimAntrean_(true);
}
/** Muat isian entri gagal ke form (baris baru), supaya orang memperbaiki lalu menyimpan lagi. Entrinya tetap sampai dibuang. */
function jmAntreanBukaForm_(id) {
  const x = jmAntreanBaca_().filter(function (y) { return y.id === id; })[0];
  if (!x) return;
  if (x.action !== "simpanJadwalManual" || !x.muatan || !x.muatan.data) {
    alert("Perubahan ini penghapusan bar " + ((x.muatan || {}).id || "") + " -- ulangi lewat klik bar itu di matriks, lalu buang entri ini."); return;
  }
  const d = x.muatan.data;
  JM_EDIT_ID = d.id || "";
  const set = function (idEl, v) { const el = document.getElementById(idEl); if (el) el.value = v == null ? "" : v; };
  set("jm-in-item", d.item); set("jm-in-tahap", d.tahap); set("jm-in-line", d.line || "");
  if (typeof jmFormTahapBerubah === "function") jmFormTahapBerubah();
  set("jm-in-sub", d.sub || ""); set("jm-in-mulai", d.mulai); set("jm-in-selesai", d.selesai); set("jm-in-qty", d.qty || ""); set("jm-in-ket", d.keterangan || "");
  if (typeof jmSegarkanTombolItem_ === "function") jmSegarkanTombolItem_();
  jmFormModeTampil_(); jmBukaForm();
  jmFormPesan_("Dari antrean gagal (" + (x.alasan || "?") + "). Perbaiki lalu Simpan; sesudah tersimpan, buang entrinya di daftar atas.", true);
}
function JmJawabanTidakTerbaca_(pesan) { this.name = "JmJawabanTidakTerbaca"; this.message = pesan; }
function jmKirimAntrean_(manual) {
  if (!jmAntreanAntre_().length) { jmRenderAntrean_(); return; }
  if (JM_PENGIRIM_ANTREAN) return;
  if (!navigator.onLine && !manual) { jmRenderAntrean_(); return; }
  const satu = function () {
    const sisa = jmAntreanAntre_();   // dibaca ULANG dari localStorage tiap langkah (FE-1)
    if (!sisa.length) {
      JM_PENGIRIM_ANTREAN = null; jmRenderAntrean_();
      // v289 (AUDIT FE-11): lewat generasi. Sengaja TIDAK lewat jmTerapkanData_ supaya posisi gulir bertahan (FE-7).
      jmMuatData_(function (d) { JM_DATA = d; jmIsiFilter_(); jmIsiFormPilihan_(); jmRender(); if (typeof rjdSnapshotSimpan_ === "function") rjdSnapshotSimpan_("jadwal", d); }).catch(function () {});
      return;
    }
    const item = sisa[0];
    fetch(JM_API_URL, { method: "POST", body: JSON.stringify(Object.assign({ idToken: JM_ID_TOKEN, action: item.action }, item.muatan)) })
      .then(function (r) { return r.text(); })
      .then(function (teks) {
        let res; try { res = JSON.parse(teks); } catch (e) { throw new JmJawabanTidakTerbaca_("jawaban server tidak terbaca (halaman HTML? deployment/sesi Google)"); }
        if (!res || !res.success) {
          // FE-2: ditolak server = GAGAL yang terlihat, bukan dibuang
          jmAntreanUbah_(item.id, { status: "gagal", alasan: (res && res.error) || "ditolak server tanpa pesan" });
        } else {
          jmAntreanHapus_(item.id);
        }
        jmRenderAntrean_(); satu();
      })
      .catch(function (e) {
        if (e && e.name === "JmJawabanTidakTerbaca") {
          // FE-2b: bukan soal sambungan -> gagal seketika, lanjut ke entri berikutnya
          jmAntreanUbah_(item.id, { status: "gagal", alasan: e.message }); jmRenderAntrean_(); satu(); return;
        }
        // jaringan: hitung percobaan; 5x saat "online" = ada yang salah, bukan sinyal
        const n = (Number(item.percobaan) || 0) + 1;
        if (n >= JM_ANTREAN_MAKS_PERCOBAAN) jmAntreanUbah_(item.id, { status: "gagal", percobaan: n, alasan: n + " kali gagal terkirim saat sambungan tampak ada" });
        else jmAntreanUbah_(item.id, { percobaan: n });
        JM_PENGIRIM_ANTREAN = null; jmRenderAntrean_();
      });
  };
  JM_PENGIRIM_ANTREAN = true; satu();
}
window.addEventListener("online", function () { jmKirimAntrean_(); });
setInterval(function () { if (JM_ID_TOKEN && jmAntreanBaca_().length) jmKirimAntrean_(); }, 60000);

function jmIsiFilter_() {
  // v255: klien & line kini tombol + panel (lihat JM_FILTER_PILIH). Nilai yang
  // tidak ada lagi di data dibuang diam-diam? TIDAK -- dipertahankan: PO yang
  // hilang dari data hari ini bisa kembali besok, dan filter yang diam-diam
  // kosong adalah jebakan yang lebih buruk daripada filter yang tampak menyala.
  jmSegarkanTombolPilih_();
  const cb = document.getElementById("jm-f-lewat");
  if (cb) cb.checked = JM_LIHAT.sembunyiLewat;
  // v272: arti checkbox berubah (tuntas, bukan lewat) -- dijelaskan di tooltip
  // label supaya tidak perlu menebak dari teksnya yang pendek.
  if (cb && cb.parentNode && cb.parentNode.tagName === "LABEL")
    cb.parentNode.title = "Menyembunyikan item yang rencananya sudah lewat DAN tidak punya deviasi laporan. " +
      "Yang lewat tapi belum ada laporan atau masih dilaporkan tetap tampil. Tanpa data laporan harian, semua yang lewat disembunyikan.";
  const selM = document.getElementById("jm-f-minggu");
  if (selM) selM.value = String(JM_LIHAT.minggu);
}

// ---------- kendali ----------

function jmGeser(n) {
  if (JM_LIHAT.mode === "harian") {   // v278: sehari, Minggu dilompati
    let h = jmTambahHari_(jmDariIso_(jmHariLihat_()), n);
    if (h.getDay() === 0) h = jmTambahHari_(h, n);
    JM_LIHAT.hari = jmIso_(h);
  } else if (JM_LIHAT.mode === "bulan") {   // v341: sebulan
    jmKalGeserBulan_(n);
  } else if (JM_LIHAT.mode === "minggu") {   // v341: seminggu, jangkar hari (lihat jmKalMinggu_)
    JM_LIHAT.hari = jmIso_(jmTambahHari_(jmDariIso_(jmHariLihat_()), n * 7));
  } else {
    JM_LIHAT.mulai = jmTambahHari_(JM_LIHAT.mulai, n * 7);
  }
  JM_SUDAH_GULIR_AWAL = false;   // v289 (AUDIT FE-7): navigasi = posisi gulir dihitung ulang
  jmSimpanLihat_(); jmRender();
}
function jmKeHariIni() {
  JM_LIHAT.mulai = jmSenin_(jmTambahHari_(jmDariIso_(JM_DATA.hariIni), -7));
  JM_LIHAT.hari = JM_DATA.hariIni;   // v278
  JM_LIHAT.bulan = null;   // v341: null = bulan hari ini (jmBulanLihat_)
  JM_SUDAH_GULIR_AWAL = false;   // v289 (AUDIT FE-7)
  jmSimpanLihat_(); jmRender();
}
/** v278: tanggal yang dilihat mode harian (ISO); bawaan hari ini. */
function jmHariLihat_() { return JM_LIHAT.hari || (JM_DATA && JM_DATA.hariIni) || jmIso_(new Date()); }
function jmUbahFilter() {
  // v255: klien, tahap, line diubah langsung oleh panel kotak centang masing-masing.
  // v254: JM_LIHAT.tahap diubah langsung oleh kotak centang di panel tahap, bukan dibaca dari sini.
  JM_LIHAT.minggu = Number((document.getElementById("jm-f-minggu") || {}).value) || 8;
  JM_LIHAT.sembunyiLewat = !!((document.getElementById("jm-f-lewat") || {}).checked);
  jmSimpanLihat_(); jmRender();
}

// ---------- render ----------

function jmRender() {
  if (!JM_DATA) return;
  if (jmRupaBaru_()) { jmRenderPeringatan_(); jdGambar_(); return; }
  if (typeof jdBalik_ === "function") jdBalik_();
  jmRenderTombolMode_();   // v231: idempoten -- menggambar sekali, sesudahnya cuma menyetel yang aktif
  jmRenderLaci_();         // v232: idem; juga memperbarui lencana jumlah filter aktif
  jmRenderPeringatan_();
  jmRenderMatriks_();
  jmRenderSembunyi_();     // v246: butuh JM_SEMBUNYI_TERAKHIR dari pengelompokan di atas
}

function jmRenderPeringatan_() {
  const el = document.getElementById("jm-peringatan");
  if (!el) return;
  const p = JM_DATA.peringatan || [];
  if (!JM_DATA.sheetAda) {
    el.classList.remove("hidden");
    el.innerHTML = '<b>Sheet "SD Jadwal Produksi" belum ada.</b> Jalankan <code>buatSheetJadwalProduksi()</code> ' +
      'lalu <code>segarkanPilihanJadwal()</code> di Apps Script, isi jadwalnya, dan muat ulang halaman ini.';
    return;
  }
  // v256: selain baris rusak, panel ini memuat CATATAN dari server (request
  // diam, kunci belum pindah, sumber tidak terbaca) dan tombol bersih-bersih
  // bar batal. Semua terlihat, tidak ada yang diam-diam.
  const c = (JM_DATA.catatan || []).slice();
  // v262: jalur realisasi wajib memberi tahu kalau tidak aktif
  const ri = JM_DATA.realisasi && JM_DATA.realisasi.info;
  if (ri && !ri.aktif) c.push({ jenis: "realisasi", pesan: "Realisasi dari laporan harian TIDAK AKTIF: " + (ri.alasan || "tanpa alasan") + "." });
  const batal = jmBarBatal_();
  // v289 (AUDIT FE-10): bar tanpa satu pun hari kerja tidak punya sel untuk digambar
  // dan tidak masuk peringatan server -- header berkas menjanjikan "yang tidak bisa
  // digambar tampil sebagai peringatan", ini menepatinya.
  // 16 Des 2026: di rupa baru Minggu punya kolom sendiri, jadi barnya tergambar dan tidak perlu diperingatkan.
  const minggu = jmRupaBaru_() ? [] : (JM_DATA.bar || []).filter(function (b) { return !jmAdaHariKerja_(b.mulai, b.selesai); });
  // v265: deviasi tidak lagi di sini (memakan sepertiga layar) -- pil di baris info + panel melayang.
  if (!p.length && !c.length && !batal.length && !minggu.length) { el.classList.add("hidden"); el.innerHTML = ""; return; }
  el.classList.remove("hidden");
  let html = "";
  if (p.length) {
    // v500 (Femri 10 Des 2026): baris yang tidak bisa digambar bisa DIHAPUS dari sini. Tombol Ubah / Hapus hanya ada pada bar yang
    // tergambar, jadi dulu peringatan ini tinggal selamanya kecuali kolom Dihapus diisi tangan di sheet (10 baris milik request yang
    // sudah dihapus). Tombolnya hanya untuk yang boleh menulis dan hanya pada baris ber-ID (butuh gs >= @508; server lama tidak
    // mengirim id -> tombol tidak ditawarkan, bukan tombol yang pasti ditolak).
    const bisaHapus = JM_BOLEH_TULIS ? p.filter(function (x) { return x.id; }) : [];
    html += '<div class="jm-peringatan-blok jm-tak-tergambar"><b>' + p.length + ' baris di sheet tidak bisa digambar</b> -- perbaiki di "SD Jadwal Produksi"' +
      (bisaHapus.length ? ', atau hapus dari sini' : '') + ':' +
      (bisaHapus.length > 1 ? ' <button type="button" class="jm-btn jm-btn-kecil jm-btn-hapus-tak" id="jm-btn-hapus-tak-semua" onclick="jmHapusTakTergambar_(null)">Hapus semua (' + bisaHapus.length + ')</button>' : '') +
      '<ul>' + p.map(function (x) {
        return '<li>Baris ' + jmEsc_(x.baris) + (x.item ? ' <span class="jm-mono">' + jmEsc_(x.item) + '</span>' : '') +
          (x.tahap ? ' (' + jmEsc_(x.tahap) + ')' : '') + ': ' + jmEsc_(x.pesan) +
          (JM_BOLEH_TULIS && x.id ? ' <button type="button" class="jm-btn jm-btn-kecil jm-btn-hapus-tak" data-id="' + jmEsc_(x.id) + '" onclick="jmHapusTakTergambar_(this.dataset.id)">Hapus</button>' : '') + '</li>';
      }).join("") + '</ul></div>';
  }
  // v413 (permintaan Femri 4 Nov 2026): catatan server DILIPAT jadi satu baris ringkasan -- enam pengingat "request N hari tanpa
  // keputusan" memakan ~260 px di atas matriks (kasus v265 deviasi, keluarga yang sama). Isinya tetap satu klik di bawah, dan
  // jenis yang berarti DATANYA tidak terbaca (sumber, realisasi, dihapus) membuat blok TERBUKA sendiri -- peringatan semacam itu
  // tidak boleh terlipat. Blok baris rusak / bar Minggu / bar batal TIDAK dilipat: bertombol tindakan dan jarang muncul.
  if (c.length) {
    const ringkas = jmRingkasCatatan_(c);
    const buka = JM_CATATAN_BUKA === null ? ringkas.penting : JM_CATATAN_BUKA;
    // Pilihan orang dicatat dari KLIK ringkasan (Enter/Spasi juga memicu klik), bukan `ontoggle`: toggle ikut berbunyi saat blok
    // dirender TERBUKA oleh bawaan, dan bawaan tidak boleh terbaca sebagai pilihan.
    html += '<details class="jm-peringatan-blok jm-catatan"' + (buka ? ' open' : '') + '>' +
      '<summary onclick="JM_CATATAN_BUKA=!this.parentNode.open"><b>' + c.length + ' catatan</b><span class="jm-catatan-ringkas"> · ' + jmEsc_(ringkas.teks) + '</span>' +
      '<span class="jm-catatan-lihat"></span></summary><ul>' + c.map(function (x) {
      return '<li class="jm-catatan-' + jmEsc_(x.jenis || "") + '">' + jmEsc_(x.pesan) + '</li>';
    }).join("") + '</ul></details>';
  }
  if (minggu.length) {
    html += '<div class="jm-peringatan-blok jm-catatan-minggu"><b>' + minggu.length + ' bar hanya jatuh pada hari Minggu</b> -- tidak punya kolom untuk digambar:' +
      '<ul>' + minggu.map(function (b) {
        const it = (JM_DATA.items || []).concat(JM_DATA.itemAktif || []).filter(function (x) { return x && x.kunci === b.item; })[0];
        return '<li>' + jmEsc_(it ? jmNamaItem_(it) : b.item) + ' \u00b7 ' + jmEsc_(b.tahap) + (b.namaLine ? ' ' + jmEsc_(b.namaLine) : '') +
          ' \u00b7 ' + jmEsc_(jmTanggalPendek_(b.mulai)) +
          (JM_BOLEH_TULIS && b.id ? ' <button type="button" class="jm-btn jm-btn-kecil" onclick="jmEdit(' + JSON.stringify(b.id).replace(/"/g, "&quot;") + ')">Ubah</button>' : '') + '</li>';
      }).join("") + '</ul></div>';
  }
  if (batal.length) {
    html += '<div class="jm-peringatan-blok jm-catatan-batal"><b>' + batal.length + (jmRupaBaru_() ? ' jadwal milik order yang dibatalkan</b> masih tersimpan. ' : ' bar milik item batal</b> (tergambar redup dan dicoret). ') +
      'Tidak dihapus otomatis. <button type="button" class="jm-btn jm-btn-kecil" id="jm-btn-bersih-batal" onclick="jmBersihkanBatal_()">' + (jmRupaBaru_() ? 'Hapus jadwalnya' : 'Bersihkan bar batal') + '</button></div>';
  }
  el.innerHTML = html;
}

/**
 * v413: ringkasan satu baris untuk blok catatan yang dilipat -- per JENIS, bukan per baris -- dan apakah ada jenis yang
 * berarti data TIDAK terbaca (blok dibuka sendiri). Jenis dari server: getJadwalManual_ (jadwal-manual.js); realisasi dari
 * jmRenderPeringatan_. Jenis yang belum dikenal tetap terhitung ("N lainnya"), tidak hilang dari ringkasan.
 */
function jmRingkasCatatan_(c) {
  const per = {};
  c.forEach(function (x) { const j = x.jenis || "lain"; (per[j] = per[j] || []).push(x); });
  const bagian = [], dikenal = {};
  const tambah = function (j, teks) { if (per[j]) { bagian.push(teks(per[j])); dikenal[j] = true; } };
  tambah("sumber", function () { return "SD Order Request tidak terbaca"; });
  tambah("realisasi", function () { return "realisasi laporan harian TIDAK AKTIF"; });
  tambah("dihapus", function () { return "kolom Dihapus perlu diperiksa"; });
  tambah("rencana-diam", function (a) {
    const h = a.map(function (x) { return Number(x.hari) || 0; }), lo = Math.min.apply(null, h), hi = Math.max.apply(null, h);
    return a.length + " request belum diputuskan (" + (lo === hi ? lo : lo + "–" + hi) + " hari)";
  });
  tambah("kunci-belum-pindah", function (a) { return a.length + " request disetujui, bar belum pindah ke PO"; });
  tambah("kunci-lama", function (a) { return "kunci lama " + ((a[0] && a[0].jumlah) || a.length) + " baris"; });
  const lain = Object.keys(per).filter(function (j) { return !dikenal[j]; }).reduce(function (s, j) { return s + per[j].length; }, 0);
  if (lain) bagian.push(lain + " lainnya");
  return { teks: bagian.join(" · "), penting: !!(per.sumber || per.realisasi || per.dihapus) };
}

/** Susun kolom hari kerja (Senin-Sabtu) untuk jendela yang dilihat. */
function jmKolom_() {
  const kolom = [];
  for (let m = 0; m < JM_LIHAT.minggu; m++) {
    for (let h = 0; h < 6; h++) {
      const d = jmTambahHari_(JM_LIHAT.mulai, m * 7 + h);
      kolom.push({ tgl: d, iso: jmIso_(d), minggu: m, hari: h });
    }
  }
  return kolom;
}

/** Kelompokkan bar per item, terapkan filter, urutkan menurut bar paling awal. */
function jmKelompok_() {
  const hariIni = JM_DATA.hariIni;
  const petaItem = {};
  (JM_DATA.items || []).forEach(function (it) { petaItem[it.kunci] = it; });

  const grup = {};
  (JM_DATA.bar || []).forEach(function (b) {
    // v256: item tak dikenal dulu dibuang diam-diam (return). Sekarang diberi
    // item pengganti bertanda supaya barnya TAMPAK -- kunci yang salah pindah
    // atau request yang hilang dari data harus kelihatan, bukan lenyap.
    const it = petaItem[b.item] || (petaItem[b.item] = jmItemTakDikenal_(b.item));
    if (!jmPilihAktif_("klien", it.idKlien)) return;
    if (!jmKeadaanLolos_(it)) return;
    if (!grup[b.item]) grup[b.item] = { item: it, bar: [], mulaiMin: b.mulai, selesaiMax: b.selesai };
    grup[b.item].bar.push(b);
    if (b.mulai < grup[b.item].mulaiMin) grup[b.item].mulaiMin = b.mulai;
    if (b.selesai > grup[b.item].selesaiMax) grup[b.item].selesaiMax = b.selesai;
  });

  const lolos = Object.keys(grup).map(function (k) { return grup[k]; })
    .filter(function (g) {
      // v272: "sembunyikan yang sudah TUNTAS", dulu "yang sudah lewat". Item yang
      // rencananya lewat tetap tampil selama masih punya deviasi laporan terbuka
      // (belum ada laporan / melewati rencana) -- pekerjaan lewat-tapi-belum-beres
      // justru yang wajib paling kelihatan; checkbox lama menyembunyikannya.
      // Tanpa realisasi aktif tidak ada dasar membedakan: perilaku lama.
      if (JM_LIHAT.sembunyiLewat && g.selesaiMax < hariIni && !jmGrupTerbuka_(g, hariIni)) return false;
      // Filter line: tampilkan item yang punya bar Sewing di line itu.
      if (JM_LIHAT.line.length && !g.bar.some(function (b) { return jmPilihAktif_("line", b.line); })) return false;
      // v233: filter tahap -- item tanpa satu pun bar tahap itu ikut hilang,
      // supaya tidak ada judul item yang menggantung tanpa baris.
      if (JM_LIHAT.tahap.length && !g.bar.some(function (b) { return jmTahapAktif_(b.tahap); })) return false;
      return true;
    });
  // v246: sembunyi manual SESUDAH filter -- yang dihitung "disembunyikan"
  // hanya yang memang akan tampil kalau tidak disembunyikan.
  return jmPisahSembunyi_(lolos, function (g) { return g.item; })
    .sort(function (a, b) {
      if (a.mulaiMin !== b.mulaiMin) return a.mulaiMin < b.mulaiMin ? -1 : 1;
      return String(a.item.artikel).localeCompare(String(b.item.artikel));
    });
}

/**
 * v231: PIVOT -- grup = tahap (Sewing: tahap x line), baris = item.
 * Mengembalikan bentuk umum yang dimengerti jmRenderMatriks_ mode "tahap":
 *   { judul, sub, keterangan, tahap, baris: [ { item, label, sub, tahap, bar, mulaiMin } ] }
 *
 * Filter mengikuti semantik mode artikel supaya mengganti mode tidak mengubah
 * "siapa yang tampil": klien menyaring item; line menyaring item yang punya
 * bar Sewing di line itu (semua tahapnya tetap tampil) DAN di dalam Sewing
 * hanya sub-grup line itu. Satu pengecualian sadar: "sembunyikan yang tuntas"
 * berlaku PER BARIS, bukan per item -- pada antrean cutting, cutting yang
 * sudah selesai memang harus hilang walau sewing-nya masih jalan. (v272: baris
 * lewat yang masih berdeviasi laporan tetap tampil, sama seperti mode artikel.)
 */
function jmKelompokTahap_() {
  const hariIni = JM_DATA.hariIni;
  const petaItem = {};
  (JM_DATA.items || []).forEach(function (it) { petaItem[it.kunci] = it; });

  // item yang lolos filter klien/line (semantik sama dengan jmKelompok_)
  const barPerItem = {};
  (JM_DATA.bar || []).forEach(function (b) {
    const it = petaItem[b.item] || (petaItem[b.item] = jmItemTakDikenal_(b.item));   // v256: lihat jmKelompok_
    if (!jmPilihAktif_("klien", it.idKlien)) return;
    if (!jmKeadaanLolos_(it)) return;
    (barPerItem[b.item] = barPerItem[b.item] || []).push(b);
  });
  const itemLolos = {};
  Object.keys(barPerItem).forEach(function (k) {
    if (JM_LIHAT.line.length && !barPerItem[k].some(function (b) { return jmPilihAktif_("line", b.line); })) return;
    itemLolos[k] = true;
  });
  // v246: sembunyi manual, semantik sama dengan mode artikel (per item).
  // Nilai baliknya tidak dipakai di sini; yang dibutuhkan efek sampingnya
  // (JM_SEMBUNYI_TERAKHIR / JM_TAMPIL_TERAKHIR untuk bilah & "hanya ini").
  jmPisahSembunyi_(Object.keys(itemLolos).map(function (k) { return petaItem[k]; }), function (it) { return it; });
  Object.keys(itemLolos).forEach(function (k) { if (JM_LIHAT.sembunyi[k]) delete itemLolos[k]; });

  // kunci grup: tahap | tahap+line (Sewing) -- disusun dalam urutan tahap resmi
  const grupPeta = {}, urutanGrup = [];
  function ambilGrup(kunci, judul, sub, tahap) {
    if (!grupPeta[kunci]) { grupPeta[kunci] = { judul: judul, sub: sub, tahap: tahap, barisPeta: {} }; urutanGrup.push(kunci); }
    return grupPeta[kunci];
  }
  const urutanTahap = JM_DATA.tahap || Object.keys(JM_KELAS_TAHAP);
  urutanTahap.forEach(function (tahap) {
    Object.keys(itemLolos).forEach(function (kItem) {
      barPerItem[kItem].filter(function (b) { return b.tahap === tahap; }).forEach(function (b) {
        let g, kunciBaris;
        if (tahap === "Sewing") {
          if (!jmPilihAktif_("line", b.line)) return;
          g = ambilGrup(tahap + "|" + b.line, tahap, b.namaLine || b.line, tahap);
          kunciBaris = kItem;
        } else {
          g = ambilGrup(tahap, tahap, "", tahap);
          kunciBaris = kItem + "|" + (b.sub || "");
        }
        if (!g.barisPeta[kunciBaris]) {
          const it = petaItem[kItem];
          g.barisPeta[kunciBaris] = { item: it, label: jmNamaItem_(it),
            sub: (tahap === "Sewing") ? "" : (b.sub || ""), tahap: tahap, bar: [], mulaiMin: b.mulai, selesaiMax: b.selesai };
        }
        const r = g.barisPeta[kunciBaris];
        r.bar.push(b);
        if (b.mulai < r.mulaiMin) r.mulaiMin = b.mulai;
        if (b.selesai > r.selesaiMax) r.selesaiMax = b.selesai;
      });
    });
  });

  // urut Sewing per line (line id), susun baris, hitung header
  return urutanGrup.map(function (k) { return grupPeta[k]; }).map(function (g) {
    const baris = Object.keys(g.barisPeta).map(function (k) { return g.barisPeta[k]; })
      // v272: per baris -- baris yang lewat tapi masih berdeviasi tetap tampil.
      .filter(function (r) { return !(JM_LIHAT.sembunyiLewat && r.selesaiMax < hariIni && !jmDeviasiBaris_(r, hariIni)); })
      // ANTREAN: yang mulai paling awal dulu; seri dipecah oleh deadline PO
      // terdekat (kosong paling belakang), lalu nama.
      .sort(function (a, b) {
        if (a.mulaiMin !== b.mulaiMin) return a.mulaiMin < b.mulaiMin ? -1 : 1;
        const da = a.item.deadline || "9999", db = b.item.deadline || "9999";
        if (da !== db) return da < db ? -1 : 1;
        return a.label.localeCompare(b.label);
      });
    // Total pcs hanya di tempat ia JUJUR: pada sub-grup Sewing per line satu
    // item bisa terbagi ke dua line, dan qtyPo penuh akan terhitung dua kali.
    // Di sana cukup jumlah item.
    let pcs = 0;
    const itemUnik = {};
    baris.forEach(function (r) { if (!itemUnik[r.item.kunci]) { itemUnik[r.item.kunci] = true; pcs += Number(r.item.qtyPo) || 0; } });
    const nItem = Object.keys(itemUnik).length;
    g.keterangan = nItem + " item" + ((g.tahap !== "Sewing" && pcs) ? " \u00b7 " + pcs.toLocaleString("id-ID") + " pcs" : "");
    g.baris = baris;
    return g;
  }).filter(function (g) { return g.baris.length; })
    .filter(function (g) { return jmTahapAktif_(g.tahap); });   // v233, v254: daftar
}

/**
 * v272. true kalau item (grup) yang rencananya sudah lewat masih punya deviasi
 * laporan terbuka pada salah satu barisnya -- "belum ada laporan" atau
 * "melewati rencana" -- sehingga tidak boleh disembunyikan sebagai tuntas.
 * Memakai baris yang memang akan digambar (filter tahap & line dihormati):
 * kalau baris berdeviasinya disaring, itemnya pun boleh hilang.
 */
function jmGrupTerbuka_(g, hariIni) {
  return jmBarisGrup_(g).some(function (r) { return !!jmDeviasiBaris_(r, hariIni); });
}

/** Baris-baris matriks untuk satu grup: satu per tahap; Sewing satu per line. */
function jmBarisGrup_(g) {
  // v291 (AUDIT FE-13): grup dibuat baru tiap render (jmKelompok_), jadi hasil per grup
  // boleh di-cache di objeknya: dulu dipanggil 3x per grup (jmGrupTerbuka_, matriks,
  // jmDaftarDeviasi_) dan tiap panggilan mengulang penyaringan + jmKeadaan_.
  if (g.__baris) return g.__baris;
  const urutan = JM_DATA.tahap || Object.keys(JM_KELAS_TAHAP);
  const baris = [];
  urutan.forEach(function (tahap) {
    if (!jmTahapAktif_(tahap)) return;   // v233, v254: daftar
    const bars = g.bar.filter(function (b) { return b.tahap === tahap; });
    if (!bars.length) return;
    if (tahap === "Sewing") {
      const perLine = {};
      bars.forEach(function (b) { (perLine[b.line] = perLine[b.line] || []).push(b); });
      Object.keys(perLine).sort().forEach(function (idLine) {
        if (!jmPilihAktif_("line", idLine)) return;
        baris.push({ label: "Sewing", sub: perLine[idLine][0].namaLine || idLine, tahap: tahap, bar: perLine[idLine] });
      });
    } else if (JM_DATA.subTahap && JM_DATA.subTahap[tahap]) {
      // v224: tahap berjenis (Sampel, Pengiriman) -> satu baris per jenis,
      // urut sesuai daftar jenisnya; bar tanpa jenis (Pengiriman lama) di
      // baris "polos" paling atas.
      const perSub = {};
      bars.forEach(function (b) { (perSub[b.sub || ""] = perSub[b.sub || ""] || []).push(b); });
      [""].concat(JM_DATA.subTahap[tahap]).forEach(function (sub) {
        if (!perSub[sub]) return;
        baris.push({ label: tahap, sub: sub, tahap: tahap, bar: perSub[sub] });
      });
    } else {
      baris.push({ label: tahap, sub: "", tahap: tahap, bar: bars });
    }
  });
  baris.forEach(function (b) { b.keadaan = jmKeadaan_(g.item); b.kunci = g.item.kunci; });   // v256 rupa; v262 realisasi
  g.__baris = baris;
  return baris;
}

/* v256 -- KEADAAN ITEM: nasib item diturunkan backend dari sumbernya (PO atau
   order request); halaman hanya menampilkannya. aktif | rencana | batal |
   selesai | takdikenal. "disetujui" (request sudah jadi PO tapi kunci bar belum
   pindah) ditampilkan sebagai rencana + catatan. */
function jmKeadaan_(it) {
  const k = (it && it.keadaan) || "aktif";
  if (k === "disetujui") return "rencana";
  return k;
}
function jmKeadaanLolos_(it) {
  const k = jmKeadaan_(it);
  if (k === "takdikenal") return true;   // selalu tampil, apa pun filternya
  return jmPilihAktif_("keadaan", k);
}
function jmKelasKeadaan_(it) {
  const k = jmKeadaan_(it);
  // v291 (AUDIT FE-16): nilai masuk atribut class -- hanya kelas yang dikenal (whitelist di klien).
  return k === "aktif" ? "" : " jm-k-" + (JM_LABEL_KEADAAN.hasOwnProperty(k) ? k : "takdikenal");
}
const JM_LABEL_KEADAAN = { rencana: "Rencana", batal: "Batal", selesai: "Selesai", takdikenal: "Item tidak dikenal" };
function jmLencanaKeadaan_(it, kecil) {
  const k = jmKeadaan_(it);
  if (k === "aktif") return "";
  const tip = k === "rencana" ? "Order request " + (it.idOr || it.po) + (it.keadaan === "disetujui" ? " sudah disetujui -- kunci bar belum pindah ke PO" : " belum disetujui") :
    k === "batal" ? (it.jenis === "rencana" ? "Order request ditolak" : "PO " + (it.status || "dibatalkan")) :
    k === "selesai" ? "PO sudah selesai" : "Kunci item ini tidak ada di data PO maupun order request";
  return '<span class="jm-lencana jm-lencana-' + k + (kecil ? ' jm-lencana-kecil' : '') + '" title="' + jmEsc_(tip) + '">' + JM_LABEL_KEADAAN[k] + '</span>';
}
function jmItemTakDikenal_(kunci) {
  const bagian = String(kunci).split(" | ");
  // v259: kunci 4 bagian (PO | brand | artikel | style); kunci lama 3 bagian tetap terbaca
  const empat = bagian.length >= 4;
  return { kunci: kunci, po: bagian[0] || kunci, brand: empat ? bagian[1] : "", artikel: (empat ? bagian[2] : bagian[1]) || "", style: (empat ? bagian[3] : bagian[2]) || "",
    idKlien: "", namaKlien: "(tidak dikenal)", produk: "", deadline: "", tahapSaatIni: "",
    aktif: false, status: "", dibatalkan: false, qtyPo: 0, jenis: "takdikenal", keadaan: "takdikenal" };
}
/** Bar yang itemnya batal -- untuk tombol bersih-bersih. */
function jmBarBatal_() {
  const peta = {};
  (JM_DATA.items || []).forEach(function (it) { peta[it.kunci] = it; });
  return (JM_DATA.bar || []).filter(function (b) { return jmKeadaan_(peta[b.item]) === "batal"; });
}
/** fetch sederhana ke API, hasilnya promise JSON. Bukan jalur form (jmKirim_) -- tidak menyentuh pesan form. */
function jmPanggil_(action, muatan) {
  return fetch(JM_API_URL, { method: "POST", body: JSON.stringify(Object.assign({ idToken: JM_ID_TOKEN, action: action }, muatan || {})) })
    .then(function (r) { return r.text(); })
    .then(function (t) {
      let j; try { j = JSON.parse(t); } catch (e) { throw new Error("jawaban server tidak terbaca: " + String(t).replace(/<[^>]*>/g, " ").trim().slice(0, 90)); }
      if (!j || !j.success) throw new Error((j && j.error) || "Permintaan ditolak server.");
      return j;
    });
}
/* v257 -- ITEM RENCANA = REQUEST CEPAT. Rencana order dicatat sebagai order
   request (Pending) dari form jadwal, empat isian, klien existing saja. Sesudah
   tersimpan, data dimuat ulang dari server dan item barunya terpilih di form.
   Warna/kain/harga dilengkapi admin saat proofing seperti biasa. */
let JM_PILIH_ITEM_NANTI = "";   // kunci item yang harus terpilih di form sesudah muat ulang
/* v267 -- PEMILIH ITEM: dropdown bawaan (terutama Android) membungkus tiap opsi
   2-3 baris dan tidak bisa dicari. <select id=jm-in-item> TETAP sumber nilai
   (form, harness, edit, rencana tidak berubah); yang tampak adalah tombol +
   panel melayang: kotak cari, kelompok per klien, baris dua tingkat. */
function jmPasangTombolItem_(selItem) {
  if (!selItem) return;
  let b = document.getElementById("jm-in-item-pilih");
  if (!b) {
    b = document.createElement("button");
    b.id = "jm-in-item-pilih"; b.type = "button"; b.className = "jm-pilih-item";
    b.onclick = function (ev) { jmBukaPanelItem_(ev); };
    selItem.parentNode.insertBefore(b, selItem);
    selItem.classList.add("jm-select-tersembunyi");
  }
  jmSegarkanTombolItem_();
}
function jmSegarkanTombolItem_() {
  const b = document.getElementById("jm-in-item-pilih"), sel = document.getElementById("jm-in-item");
  if (!b || !sel) return;
  const it = sel.value ? ((JM_DATA && (JM_DATA.itemAktif || []).concat(JM_DATA.items || []).filter(function (x) { return x.kunci === sel.value; })[0]) || null) : null;
  if (!it) { b.innerHTML = '<span class="jm-pilih-item-kosong">-- pilih item --</span>'; b.classList.remove("jm-pilih-item-terisi"); return; }
  b.innerHTML = '<span class="jm-pilih-item-nama">' + jmEsc_(jmNamaItem_(it)) + (it.jenis === "rencana" ? ' <span class="jm-lencana jm-lencana-rencana">Rencana</span>' : '') + '</span>' +
    '<span class="jm-pilih-item-sub">' + jmEsc_(it.namaKlien || it.idKlien) + ' \u00b7 ' + jmEsc_(it.po) + (it.qtyPo ? ' \u00b7 ' + Number(it.qtyPo).toLocaleString("id-ID") + ' pcs' : '') + '</span>';
  b.classList.add("jm-pilih-item-terisi");
}
function jmPanelItem_() {
  let p = document.getElementById("jm-panel-item");
  if (p) return p;
  p = document.createElement("div");
  p.id = "jm-panel-item"; p.className = "jm-panel-sembunyi jm-panel-item hidden";
  p.innerHTML = '<div class="jm-panel-kepala"><input type="search" id="jm-cari-item" class="jm-cari-item" placeholder="Cari nama, PO, atau klien\u2026" autocomplete="off"></div>' +
    '<div class="jm-panel-daftar" id="jm-daftar-item"></div>';
  document.body.appendChild(p);
  p.querySelector("#jm-cari-item").addEventListener("input", function () { jmIsiPanelItem_(this.value); });
  p.addEventListener("click", function (ev) {
    const b = ev.target.closest && ev.target.closest("[data-kunci-item]");
    if (b) jmPilihItem_(b.getAttribute("data-kunci-item"));
  });
  document.addEventListener("click", function (ev) {
    if (p.classList.contains("hidden")) return;
    if (p.contains(ev.target) || (ev.target.closest && ev.target.closest("#jm-in-item-pilih"))) return;
    jmTutupPanelItem_();
  });
  return p;
}
function jmIsiPanelItem_(cari) {
  const wadah = document.getElementById("jm-daftar-item");
  if (!wadah) return;
  const frasa = String(cari || "").trim().toLowerCase().replace(/\s+/g, " ");
  const q = frasa.split(" ").filter(String);
  const sel = document.getElementById("jm-in-item");
  const terpilih = sel ? sel.value : "";
  // Dua tahap: FRASA utuh dulu ("inara 2" -> hanya "260624/Inara 2"); kalau tidak
  // ada yang cocok, baru per kata ("beshe dress"). Per kata saja membuat "2"
  // cocok dengan angka di semua nomor PO.
  const semua = ((JM_DATA && JM_DATA.itemAktif) || []).map(function (it) {
    return { it: it, teks: [jmNamaItem_(it), it.po, it.namaKlien || it.idKlien, it.jenis === "rencana" ? "rencana" : ""].join(" ").toLowerCase() };
  });
  let lolos = semua;
  if (frasa) {
    lolos = semua.filter(function (x) { return x.teks.indexOf(frasa) !== -1; });
    if (!lolos.length) lolos = semua.filter(function (x) { return q.every(function (k) { return x.teks.indexOf(k) !== -1; }); });
  }
  const perKlien = {}, urut = [];
  lolos.forEach(function (x) {
    const it = x.it;
    const k = it.namaKlien || it.idKlien;
    if (!perKlien[k]) { perKlien[k] = []; urut.push(k); }
    perKlien[k].push(it);
  });
  urut.sort();
  if (!urut.length) { wadah.innerHTML = '<div class="jm-item-kosong">Tidak ada item yang cocok.</div>'; return; }
  wadah.innerHTML = urut.map(function (k) {
    return '<div class="jm-item-klien">' + jmEsc_(k) + '</div>' + perKlien[k].map(function (it) {
      return '<button type="button" class="jm-panel-baris jm-item-baris' + (it.kunci === terpilih ? ' jm-item-terpilih' : '') + '" data-kunci-item="' + jmEsc_(it.kunci) + '">' +
        '<span class="jm-item-b-nama">' + jmEsc_(jmNamaItem_(it)) + (it.jenis === "rencana" ? ' <span class="jm-lencana jm-lencana-rencana">Rencana</span>' : '') + '</span>' +
        '<span class="jm-item-b-sub">' + jmEsc_(it.po) + (it.qtyPo ? ' \u00b7 ' + Number(it.qtyPo).toLocaleString("id-ID") + ' pcs' : '') + (it.deadline ? ' \u00b7 ' + jmTanggalPendek_(it.deadline) : '') + '</span></button>';
    }).join("");
  }).join("");
}
function jmBukaPanelItem_(ev) {
  const p = jmPanelItem_();
  if (!p.classList.contains("hidden")) { jmTutupPanelItem_(); return; }
  const cari = p.querySelector("#jm-cari-item");
  cari.value = "";
  jmIsiPanelItem_("");
  p.classList.remove("hidden");
  const btn = (ev && ev.currentTarget) || document.getElementById("jm-in-item-pilih");
  const r = btn ? btn.getBoundingClientRect() : { left: 8, bottom: 8, width: 320 };
  const lebar = Math.min(Math.max(r.width, 320), window.innerWidth - 16);
  p.style.width = lebar + "px";
  const tinggi = p.offsetHeight || 300;
  p.style.left = Math.max(8, Math.min(r.left, window.innerWidth - lebar - 8)) + "px";
  p.style.top = Math.max(8, Math.min(r.bottom + 4, window.innerHeight - tinggi - 8)) + "px";
  if (cari.focus) cari.focus();
}
function jmTutupPanelItem_() {
  const p = document.getElementById("jm-panel-item");
  if (p) p.classList.add("hidden");
}
function jmPilihItem_(kunci) {
  const sel = document.getElementById("jm-in-item");
  if (!sel) return;
  sel.value = kunci;
  jmTutupPanelItem_();
  jmFormItemBerubah();   // jalur yang sama dengan onchange <select>
}
function jmPasangTautanRencana_(selItem) {
  if (!JM_BOLEH_TULIS || !selItem || document.getElementById("jm-tautan-rencana")) return;
  const a = document.createElement("a");
  a.href = "#"; a.id = "jm-tautan-rencana"; a.className = "jm-tautan-rencana";
  a.textContent = "+ Item rencana (belum ada PO)";
  a.title = "Catat rencana order sebagai order request Pending, lalu jadwalkan";
  a.onclick = function (ev) { ev.preventDefault(); jmBukaRencana_(); };
  selItem.parentNode.insertBefore(a, selItem.nextSibling);
}
function jmModalRencana_() {
  let m = document.getElementById("jm-modal-rencana");
  if (m) return m;
  m = document.createElement("div");
  m.id = "jm-modal-rencana"; m.className = "jm-modal jm-modal-atas hidden";
  // v261: satu request = klien + brand + artikel + target, dengan BEBERAPA
  // baris style + qty. Satu PO bisa memuat Dress dan Kemeja; form lama membuat
  // satu request per style, jadi satu PO per style.
  m.innerHTML = '<div class="jm-modal-kotak jm-modal-kotak-rencana" role="dialog" aria-modal="true">' +
    '<div class="jm-modal-kepala"><span class="jm-modal-judul">Item rencana (order request)</span>' +
    '<button type="button" class="jm-modal-tutup" onclick="jmTutupRencana_()" aria-label="Tutup" title="Tutup (Esc)">\u00d7</button></div>' +
    '<div class="jm-modal-isi"><div class="jm-form jm-form-rencana">' +
      '<p class="jm-rencana-ket">Dicatat sebagai <b>satu order request Pending</b> atas nama klien yang sudah ada; tiap baris style jadi satu item di request itu. ' +
      'Warna, kain, dan harga dilengkapi admin saat proofing. Begitu request disetujui menjadi PO, jadwalnya pindah sendiri.</p>' +
      '<div class="jm-form-baris"><label>Klien<select id="jm-rc-klien"><option value="">-- pilih klien --</option></select></label>' +
      '<label>Target kirim<input id="jm-rc-target" type="date"></label></div>' +
      '<div class="jm-form-baris"><label>Brand<input id="jm-rc-brand" type="text" maxlength="80" placeholder="mis. BESHE"></label>' +
      '<label>Artikel<input id="jm-rc-artikel" type="text" maxlength="80" placeholder="mis. Aurora"></label></div>' +
      '<div class="jm-rc-daftar-judul">Style dan qty rencana (satu baris per style)</div>' +
      '<div id="jm-rc-daftar"></div>' +
      '<div><button type="button" class="jm-btn jm-btn-kecil" id="jm-rc-tambah" onclick="jmTambahBarisRencana_()">+ Style</button></div>' +
      '<div class="jm-form-aksi"><button type="button" class="jm-btn jm-btn-utama" id="jm-rc-simpan" onclick="jmSimpanRencana_()">Simpan rencana</button>' +
      '<button type="button" class="jm-btn" onclick="jmTutupRencana_()">Batal</button>' +
      '<span class="jm-form-pesan hidden" id="jm-rc-pesan"></span></div>' +
    '</div></div></div>';
  document.body.appendChild(m);
  m.addEventListener("click", function (ev) { if (ev.target === m) jmTutupRencana_(); });
  jmTambahBarisRencana_();
  return m;
}
function jmTambahBarisRencana_() {
  const wadah = document.getElementById("jm-rc-daftar");
  if (!wadah) return;
  const baris = document.createElement("div");
  baris.className = "jm-form-baris jm-rc-baris";
  baris.innerHTML = '<label>Style<input type="text" class="jm-rc-style" maxlength="80" placeholder="mis. Dress / Kemeja"></label>' +
    '<label>Qty rencana (pcs)<input type="number" class="jm-rc-qty" min="1" step="1"></label>' +
    '<button type="button" class="jm-btn jm-btn-kecil jm-rc-hapus" title="Hapus baris ini">\u00d7</button>';
  baris.querySelector(".jm-rc-hapus").onclick = function () {
    if (wadah.querySelectorAll(".jm-rc-baris").length <= 1) { jmPesanRencana_("Minimal satu baris style.", true); return; }
    baris.remove();
  };
  wadah.appendChild(baris);
  const st = baris.querySelector(".jm-rc-style");
  if (st && st.focus && wadah.querySelectorAll(".jm-rc-baris").length > 1) st.focus();
}
function jmBarisRencana_() {
  return Array.prototype.map.call(document.querySelectorAll("#jm-rc-daftar .jm-rc-baris"), function (b) {
    return { style: (b.querySelector(".jm-rc-style") || {}).value || "", qty: Number((b.querySelector(".jm-rc-qty") || {}).value) || 0 };
  }).map(function (x) { return { style: x.style.trim(), qty: x.qty }; });
}
function jmIsiKlienRencana_() {
  const sel = document.getElementById("jm-rc-klien");
  if (!sel) return;
  const nilai = sel.value;
  const daftar = (JM_DATA && JM_DATA.klien) || [];
  sel.innerHTML = '<option value="">-- pilih klien --</option>' + daftar.map(function (k) {
    return '<option value="' + jmEsc_(k.id) + '">' + jmEsc_(k.nama || k.id) + '</option>';
  }).join("");
  if (nilai) sel.value = nilai;
}
function jmBukaRencana_() {
  if (!JM_BOLEH_TULIS) return;
  const m = jmModalRencana_();
  jmIsiKlienRencana_();
  jmPesanRencana_(((JM_DATA && JM_DATA.klien) || []).length ? "" : "Daftar klien kosong -- SD Master Klien tidak terbaca. Muat ulang halaman.", true);
  m.classList.remove("hidden");
  const k = document.getElementById("jm-rc-klien");
  if (k && k.focus) k.focus();
}
function jmTutupRencana_() {
  const m = document.getElementById("jm-modal-rencana");
  if (m) m.classList.add("hidden");
}
function jmPesanRencana_(teks, galat) {
  const el = document.getElementById("jm-rc-pesan");
  if (!el) return;
  el.textContent = teks || "";
  el.classList.toggle("jm-form-galat", !!galat);
  el.classList.toggle("hidden", !teks);
}
function jmSimpanRencana_() {
  const v = function (id) { return (document.getElementById(id) || {}).value || ""; };
  const data = { idKlien: v("jm-rc-klien").trim(), brand: v("jm-rc-brand").trim(), artikel: v("jm-rc-artikel").trim(),
    target: v("jm-rc-target"), items: jmBarisRencana_() };
  const masalah = [];
  if (!data.idKlien) masalah.push("klien belum dipilih");
  if (!data.brand) masalah.push("brand kosong");
  if (!data.artikel) masalah.push("artikel kosong");
  if (!data.target) masalah.push("target kirim kosong");
  if (data.brand.indexOf("|") !== -1 || data.artikel.indexOf("|") !== -1) masalah.push("brand/artikel tidak boleh memuat '|'");
  const terlihat = {};
  data.items.forEach(function (x, i) {
    if (!x.style) masalah.push("style baris " + (i + 1) + " kosong");
    else if (terlihat[x.style]) masalah.push("style '" + x.style + "' ditulis dua kali");
    terlihat[x.style] = true;
    if (!(x.qty > 0)) masalah.push("qty baris " + (i + 1) + " harus lebih dari 0");
    if (x.style.indexOf("|") !== -1) masalah.push("style tidak boleh memuat '|'");
  });
  if (masalah.length) { jmPesanRencana_("Belum bisa disimpan: " + masalah.join(", ") + ".", true); return; }
  const btn = document.getElementById("jm-rc-simpan");
  if (btn) btn.disabled = true;
  jmPesanRencana_("Menyimpan\u2026");
  jmPanggil_("buatRequestRencana", { data: data })
    .then(function (res) {
      if (btn) btn.disabled = false;
      jmTutupRencana_();
      const daftarKunci = Array.isArray(res.kunci) ? res.kunci : (res.kunci ? [res.kunci] : []);
      JM_PILIH_ITEM_NANTI = daftarKunci[0] || "";
      const styles = data.items.map(function (x) { return x.style; }).join(", ");
      jmFormPesan_((res.semuaSudahAda ? "Rencana ini sudah ada sebagai request " : "Rencana tersimpan sebagai request ") +
        (res.idOrderRequest || "") + " (" + data.items.length + " item: " + styles + ")" +
        (res.sudahAda && !res.semuaSudahAda ? ", " + res.sudahAda + " style sudah ada sebelumnya" : "") +
        ". Item pertama terpilih -- pilih tahap dan tanggalnya, lalu Simpan; item lainnya ada di dropdown.");
      if (jmRupaBaru_()) jdPesan_(res.semuaSudahAda ? "Rencana ini sudah ada, " + (res.idOrderRequest || "") + "." : "Rencana tersimpan. Jadwalkan lewat daftar order yang belum dijadwalkan.");
      jmMuat();   // data segar dari server: item baru masuk dropdown, lalu terpilih (JM_PILIH_ITEM_NANTI)
    })
    .catch(function (e) {
      if (btn) btn.disabled = false;
      jmPesanRencana_("Gagal: " + (e && e.message || e), true);
    });
}
/**
 * v500: hapus baris jadwal yang TIDAK BISA DIGAMBAR dari kotak peringatan. idSatu = satu baris; null = semua yang ber-ID.
 * Daftarnya diambil dari JM_DATA.peringatan (data), bukan dari teks yang tampil. Server menghapus LUNAK dan hanya id yang MASIH tak
 * tergambar saat ia membaca ulang -- baris yang sementara itu diperbaiki di sheet dilewati, dan itu dilaporkan, bukan didiamkan.
 * Selama berjalan semua tombol hapus di blok itu terkunci (klik kedua tidak mengirim apa pun); sesudahnya data dimuat ulang.
 */
function jmHapusTakTergambar_(idSatu) {
  if (!JM_BOLEH_TULIS || !JM_DATA) return;
  const semua = (JM_DATA.peringatan || []).filter(function (x) { return x.id; });
  const pilih = idSatu ? semua.filter(function (x) { return x.id === idSatu; }) : semua;
  if (!pilih.length) { alert("Baris itu sudah tidak ada di daftar. Muat ulang halaman."); return; }
  const tombol = Array.prototype.slice.call(document.querySelectorAll(".jm-btn-hapus-tak"));
  if (tombol.some(function (t) { return t.disabled; })) return;
  const daftar = pilih.slice(0, 12).map(function (x) { return "\u2022 Baris " + x.baris + " \u2014 " + (x.item || "(tanpa item)") + (x.tahap ? " \u2014 " + x.tahap : ""); }).join("\n") +
    (pilih.length > 12 ? "\n\u2026 dan " + (pilih.length - 12) + " baris lain" : "");
  if (!confirm("Hapus " + pilih.length + " baris ini dari jadwal?\n\n" + daftar + "\n\nBarisnya tetap di sheet bertanda Dihapus (bisa dipulihkan dengan mengosongkan kolom itu).")) return;
  tombol.forEach(function (t) { t.disabled = true; });
  jmPanggil_("hapusJadwalTakTergambar", { ids: pilih.map(function (x) { return x.id; }) })
    .then(function (res) {
      const n = Number(res && res.dihapus) || 0;
      if (n !== pilih.length) alert(n + " dari " + pilih.length + " baris dihapus. Sisanya sudah berubah keadaan (diperbaiki atau sudah dihapus) dan dilewati.");
      jmMuat();   // data segar dari server, bukan snapshot
    })
    .catch(function (e) {
      tombol.forEach(function (t) { t.disabled = false; });
      alert("Hapus gagal, tidak ada yang berubah: " + (e && e.message || e));
    });
}
/**
 * v256: bersih-bersih bar batal. Dua langkah, tidak pernah otomatis:
 *   1. minta PRATINJAU ke server (daftar id yang batal SAAT INI)
 *   2. tampilkan daftarnya, minta persetujuan, lalu COMMIT dengan id yang
 *      persis sama -- server hanya menghapus id yang diminta DAN masih batal.
 */
function jmBersihkanBatal_() {
  const tombol = document.getElementById("jm-btn-bersih-batal");
  if (tombol) { tombol.disabled = true; tombol.textContent = "Memeriksa…"; }
  jmPanggil_("bersihkanBarBatalJadwal", { commit: false })
    .then(function (res) {
      const calon = res.calon || [];
      if (!calon.length) { alert("Tidak ada bar batal di server saat ini."); return null; }
      const daftar = calon.map(function (c) {
        return "• " + c.item + " — " + c.tahap + (c.line ? " " + c.line : "") + " " + jmTanggalPendek_(c.mulai) + "–" + jmTanggalPendek_(c.selesai) + " (" + c.alasan + ")";
      }).join("\n");
      if (!confirm("Hapus " + calon.length + " bar batal dari SD Jadwal Produksi?\n\n" + daftar + "\n\nBaris di sheet akan dihapus. Ini tidak bisa dibatalkan.")) return null;
      return jmPanggil_("bersihkanBarBatalJadwal", { commit: true, ids: calon.map(function (c) { return c.id; }) });
    })
    .then(function (res) {
      if (res) alert(res.dihapus + " bar dihapus." + (res.masihBatal !== res.diminta ? " (" + (res.diminta - res.masihBatal) + " sudah berubah keadaan, dilewati)" : ""));
      if (tombol) { tombol.disabled = false; tombol.textContent = "Bersihkan bar batal"; }
      if (res) jmMuat();   // data segar dari server, bukan snapshot
    })
    .catch(function (e) {
      if (tombol) { tombol.disabled = false; tombol.textContent = "Bersihkan bar batal"; }
      alert("Bersih-bersih gagal: " + (e && e.message || e));
    });
}

/* ============================================================
   v235 -- POSISI GULIR HORIZONTAL
   ============================================================
   Sampai v234 matriks selalu terbuka di kolom PALING KIRI. Dengan jendela 6
   minggu (36 kolom) di layar HP yang cuma memuat ~9, "hari ini" dan hampir
   semua bar ada di luar layar sejak detik pertama -- tangkapan layar 2 Sep
   2026 memperlihatkan matriks terbuka di Sep 19-28 dengan SELURUH sel kosong.
   Orang harus menggulir mencari-cari sebelum melihat data apa pun.

   Tiga lapisan, sengaja saling melengkapi:
     1. gulir awal ke "hari ini" (atau bar paling awal kalau hari ini di luar
        jendela) -- menolong SEMUA orang tanpa satu klik pun
     2. penanda arah per baris untuk bar di luar layar -- PASIF, jadi orang
        tahu ke mana melihat tanpa mengklik dulu
     3. klik label kolom kiri -> gulir ke bar PERTAMA baris itu

   Yang SENGAJA TIDAK dilakukan: menggulir otomatis saat filter berubah atau
   saat baris lain diklik. Gulir yang bergerak sendiri tanpa diminta membuat
   orang kehilangan tempatnya -- lebih buruk daripada menggulir manual.
   Gerakan hanya saat digambar ulang total dan saat diklik. */

/** Sel <td>/<th> pertama pada kolom ke-i (0-based) di dalam wadah gulir. */
function jmKolomKiri_(gulir, i) {
  const th = gulir.querySelectorAll(".jm-h-hari .jm-th-hari")[i];
  return th ? th.offsetLeft : null;
}

/** Lebar kolom kiri yang menempel -- area yang TIDAK boleh dipakai menaruh bar. */
function jmLebarSticky_(gulir) {
  const s = gulir.querySelector(".jm-th-kiri");
  return s ? s.getBoundingClientRect().width : 0;
}

/**
 * Menggulir supaya kolom index `i` terlihat, dengan sedikit konteks di kirinya.
 * `mulus` false saat gambar pertama -- animasi ke posisi awal terlihat seperti
 * kegagalan, bukan fitur.
 */
function jmGulirKeKolom_(i, mulus) {
  const gulir = document.querySelector("#jm-matriks .jm-gulir");
  if (!gulir || i == null || i < 0) return;
  const kiri = jmKolomKiri_(gulir, i);
  if (kiri == null) return;
  const konteks = jmLebarSticky_(gulir) + 48;   // sedikit hari sebelumnya tetap terlihat
  const target = Math.max(0, kiri - konteks);
  if (mulus && gulir.scrollTo) gulir.scrollTo({ left: target, behavior: "smooth" });
  else gulir.scrollLeft = target;
}

/**
 * v289 (AUDIT FE-10): apakah rentang ISO [mulai, selesai] memuat setidaknya satu
 * hari kerja (Senin-Sabtu). Matriks hanya membangun kolom Senin-Sabtu dan mode
 * harian melompati Minggu, jadi bar yang seluruhnya di hari Minggu tidak bisa
 * digambar DAN tidak bisa dicapai dari mana pun. Rentang >= 2 hari selalu
 * memuat hari kerja; tanggal tidak valid dibiarkan untuk pemeriksaan lain.
 */
function jmAdaHariKerja_(mulai, selesai) {
  if (!mulai || !selesai || mulai !== selesai) return true;
  const d = jmDariIso_(mulai);
  return !d || isNaN(d.getTime()) || d.getDay() !== 0;
}
function jmPeringatanHariKerja_(data) {
  if (jmAdaHariKerja_(data.mulai, data.selesai)) return [];
  return ["Tanggal " + jmTanggalPendek_(data.mulai) + " jatuh pada hari Minggu: matriks tidak punya kolomnya, jadi bar ini tidak akan tergambar."];
}

/** Index kolom untuk sebuah tanggal ISO; -1 kalau di luar jendela. */
function jmIndexKolom_(iso, kolom) {
  for (let i = 0; i < kolom.length; i++) if (kolom[i].iso === iso) return i;
  return -1;
}

/** Lapisan 1: posisi awal = hari ini; kalau di luar jendela, bar paling awal. */
function jmGulirAwal_(kolom) {
  let i = jmIndexKolom_(JM_DATA.hariIni, kolom);
  if (i === -1) {
    let paling = null;
    (JM_DATA.bar || []).forEach(function (b) { if (!paling || b.mulai < paling) paling = b.mulai; });
    if (paling) {
      i = jmIndexKolom_(paling, kolom);
      // Bar mulai sebelum jendela -> kolom pertama sudah benar.
      if (i === -1) i = 0;
    }
  }
  if (i >= 0) jmGulirKeKolom_(i, false);
}

/**
 * Lapisan 2: penanda arah untuk baris yang SELURUH bar-nya di luar layar.
 * Dihitung dari posisi gulir NYATA, jadi ikut berubah saat orang menggulir.
 */
function jmPerbaruiPenanda_() {
  const gulir = document.querySelector("#jm-matriks .jm-gulir");
  if (!gulir) return;
  // v291 (AUDIT FE-14): offsetLeft sel TIDAK berubah saat menggulir -- hanya scrollLeft.
  // Dulu ~900 pembacaan offsetLeft/offsetWidth (layout sinkron) + hapus/buat <span>
  // per baris TIAP FRAME gulir. Kini batas tiap baris dibaca sekali per render
  // (cache di gulir.__baris, dibuang saat resize), penanda dibuat sekali lalu
  // hanya textContent + hidden yang diubah.
  if (!gulir.__baris) {
    gulir.__lebarSticky = jmLebarSticky_(gulir);
    gulir.__baris = Array.prototype.map.call(gulir.querySelectorAll("tr.jm-r-tahap"), function (tr) {
      const label = tr.querySelector("td.jm-sticky");
      return { label: label, sel: Array.prototype.map.call(tr.querySelectorAll("td.jm-bar"), function (td) { return [td.offsetLeft, td.offsetLeft + td.offsetWidth]; }) };
    });
  }
  const batasKiri = gulir.scrollLeft + gulir.__lebarSticky;
  const batasKanan = gulir.scrollLeft + gulir.clientWidth;
  gulir.__baris.forEach(function (r) {
    if (!r.label) return;
    let adaTerlihat = false, kiri = 0, kanan = 0;
    r.sel.forEach(function (az) {
      if (az[1] > batasKiri && az[0] < batasKanan) adaTerlihat = true;
      else if (az[1] <= batasKiri) kiri++; else kanan++;
    });
    let p = r.label.querySelector(".jm-penanda");
    // style.display, bukan atribut hidden: aturan display .jm-penanda di CSS mengalahkan [hidden]
    if (!r.sel.length || adaTerlihat) { if (p) p.style.display = "none"; return; }
    if (!p) { p = document.createElement("span"); p.className = "jm-penanda"; r.label.appendChild(p); }
    p.style.display = "";
    p.textContent = kiri ? "\u25C0" : "\u25B6";
    p.title = kiri ? "Jadwal baris ini ada di sebelah kiri" : "Jadwal baris ini ada di sebelah kanan";
  });
}
if (typeof window !== "undefined") window.addEventListener("resize", function () {
  const gulir = document.querySelector("#jm-matriks .jm-gulir");
  if (gulir) { gulir.__baris = null; jmPerbaruiPenanda_(); }   // v291 (AUDIT FE-14): lebar sel berubah -> ukur ulang
});

/** Lapisan 3: klik label kolom kiri -> gulir ke bar PERTAMA baris itu. */
function jmKlikLabel_(tr) {
  const gulir = document.querySelector("#jm-matriks .jm-gulir");
  if (!gulir) return;
  const sel = tr.querySelectorAll("td.jm-bar");
  if (!sel.length) return;
  let paling = null;
  Array.prototype.forEach.call(sel, function (td) { if (paling === null || td.offsetLeft < paling) paling = td.offsetLeft; });
  const konteks = jmLebarSticky_(gulir) + 48;
  gulir.scrollTo
    ? gulir.scrollTo({ left: Math.max(0, paling - konteks), behavior: "smooth" })
    : (gulir.scrollLeft = Math.max(0, paling - konteks));
}

/** Dipasang sesudah matriks digambar. Idempoten -- wadahnya selalu baru. */
function jmPasangGulir_(kolom) {
  const gulir = document.querySelector("#jm-matriks .jm-gulir");
  if (!gulir) return;
  gulir.addEventListener("scroll", function () {
    if (gulir.__jmTunggu) return;
    gulir.__jmTunggu = true;
    // Penanda dihitung ulang saat menggulir, tapi lewat rAF: menghitung tiap
    // event scroll pada tabel 89 baris membuat gulirannya tersendat.
    requestAnimationFrame(function () { gulir.__jmTunggu = false; jmPerbaruiPenanda_(); });
  });
  gulir.addEventListener("click", function (ev) {
    const td = ev.target.closest && ev.target.closest("td.jm-sticky");
    if (!td) return;
    const tr = td.parentNode;
    // v289 (AUDIT FE-8): di mode Per tahap sel kiri baris item membawa data-kunci
    // (menu sembunyikan/fokus, listener #jm-matriks). Sejak v253 sel itu juga
    // baris jm-r-tahap, jadi satu klik = menu terbuka + matriks bergulir menjauh.
    if (tr && tr.classList.contains("jm-r-tahap") && !td.hasAttribute("data-kunci")) jmKlikLabel_(tr);
  });
  // v289 (AUDIT FE-7): gulir awal ("hari ini") hanya sekali sesudah muat data /
  // navigasi (jmTerapkanData_, jmGeser, jmKeHariIni, jmGulirKeBar_ mereset
  // penandanya); render lain memulihkan posisi yang disimpan jmRenderMatriks_.
  // Tanpa posisi tersimpan (baru pindah dari mode harian) -> gulir awal juga.
  if (!JM_SUDAH_GULIR_AWAL || JM_GULIR_TERAKHIR == null) { jmGulirAwal_(kolom); JM_SUDAH_GULIR_AWAL = true; }
  else gulir.scrollLeft = JM_GULIR_TERAKHIR;
  jmPerbaruiPenanda_();
  jmPasTinggi_();               // v250
  jmPasangPengamatTinggi_();    // v252: sekali; idempoten
}

/** v231: sel-sel tanggal untuk SATU baris bar. Dipakai kedua mode. */
/* v249 -- JEDA. Satu tahap boleh punya beberapa ruas (baris data) di baris
   tampilan yang sama: jahit 1-10 Agu, berhenti karena kain kurang, lanjut
   8-15 Sep. Modelnya sudah menerimanya sejak v217 ("kembar" hanya kalau kedua
   tanggalnya sama). Yang belum ada: sel kosong DI ANTARA dua ruas tampak sama
   dengan sel kosong biasa, jadi jeda tidak terbaca sebagai jeda. Sekarang sel
   itu diberi garis putus-putus dan tooltip berisi keterangan ruas berikutnya
   (tempat alasan jedanya lazim ditulis). Sel sebelum ruas pertama dan sesudah
   ruas terakhir TIDAK ditandai -- itu bukan jeda. */
function jmSelBaris_(b, kolom, hariIni, deadline) {
  let html = "";
  const namaBaris = b.label + (b.sub ? " " + b.sub : "");
  if (!b.keadaan && b.item && typeof b.item === "object") b.keadaan = jmKeadaan_(b.item);   // v256: mode tahap
  const real = jmRealisasiBaris_(b);   // v262: laporan harian untuk baris tahap ini (null = tidak ada)
  kolom.forEach(function (k) {
    let kelas = jmKelasSel_(k, hariIni, deadline);
    let tipReal = "";
    if (real) {
      // v263: hanya HARI yang ada laporannya. Garis rentang pertama..terakhir
      // (v262) menyamarkan hari kosong sebagai kerja berkelanjutan -- dibuang.
      if (real.hari[k.iso] !== undefined) {
        kelas += " jm-real-hari";
        // v288 (AUDIT BE-3a): angka ini = jumlah Total Output SEMUA proses divisi
        // (satu baris DailyReport = satu operator x satu proses x satu hari), bukan
        // baju jadi -- artikel 18 proses jahit tampil ~18x. Jangan disebut "pcs".
        tipReal = "\nLaporan " + jmTanggalPendek_(k.iso) + (real.hari[k.iso] ? ": " + Number(real.hari[k.iso]).toLocaleString("id-ID") + " output laporan" : "") +
          (real.lokasi && real.lokasi.length ? " \u00b7 " + real.lokasi.join(", ") : "");
      }
    }
    const bar = b.bar.filter(function (x) { return x.mulai <= k.iso && k.iso <= x.selesai; });
    if (!bar.length) {
      let sebelum = null, sesudah = null;
      b.bar.forEach(function (x) {
        if (x.selesai < k.iso && (!sebelum || x.selesai > sebelum.selesai)) sebelum = x;
        if (x.mulai > k.iso && (!sesudah || x.mulai < sesudah.mulai)) sesudah = x;
      });
      if (sebelum && sesudah) {
        const tipJeda = "Jeda " + namaBaris + ": " + jmTanggalPendek_(jmIso_(jmTambahHari_(jmDariIso_(sebelum.selesai), 1))) +
          " - " + jmTanggalPendek_(jmIso_(jmTambahHari_(jmDariIso_(sesudah.mulai), -1))) +
          (sesudah.keterangan ? "\n" + sesudah.keterangan : "");
        html += '<td class="' + kelas + ' jm-jeda" title="' + jmEsc_(tipJeda + tipReal) + '"></td>';
      } else {
        html += '<td class="' + kelas + '"' + (tipReal ? ' title="' + jmEsc_(tipReal.slice(1)) + '"' : '') + '></td>';
      }
      return;
    }
    const x = bar[0];
    const tepi = (x.mulai === k.iso ? " jm-bar-awal" : "") + (x.selesai === k.iso ? " jm-bar-akhir" : "");
    const tip = b.label + (b.sub ? " " + b.sub : "") + ": " + jmTanggalPendek_(x.mulai) + " - " + jmTanggalPendek_(x.selesai) +
      (x.qty ? " \u00b7 " + x.qty + " pcs" : "") + (x.keterangan ? "\n" + x.keterangan : "");
    html += '<td class="' + kelas + ' jm-bar jm-t-' + (JM_KELAS_TAHAP[b.tahap] || "lain") + tepi + (x.menunggu ? " jm-bar-menunggu" : "") +
      (b.keadaan && b.keadaan !== "aktif" ? " jm-bar-" + b.keadaan : "") +
      // v287 (FE-9): bar yang masih di antrean tidak punya data-id -- klik tidak membuka
      // form edit yang berujung "baris tidak ditemukan" untuk bar yang barusan dibuat sendiri.
      (x.menunggu ? '" data-antre="' + jmEsc_(x.id || "") + '" title="' + jmEsc_(tip + tipReal) + '\nMenunggu terkirim, belum bisa diubah"></td>'
                  : '" data-id="' + jmEsc_(x.id || "") + '" title="' + jmEsc_(tip + tipReal) + (x.id ? "\n(klik untuk mengubah)" : "") + '"></td>');
  });
  return html;
}

/* v262 -- REALISASI dari laporan harian (tahap A). Server mengirim
   JM_DATA.realisasi = { info, per: {kunci -> {tahap -> {mulai, selesai, hari, line, lokasi}}}, tahapSumber }.
   Cocokan item PERSIS (4 bagian); baris Sewing hanya menerima realisasi yang
   lokasinya menunjuk line baris itu (ambigu = semua line di lokasi itu). */
const JM_TAHAP_SUMBER_DR_BAWAAN = ["Cutting", "Interlining", "Sewing", "Finishing"];
function jmNormLokasi_(v) { return String(v || "").trim().toLowerCase().replace(/\s+/g, " "); }
function jmLineInfo_(idLine) {
  return ((JM_DATA && JM_DATA.lines) || []).filter(function (l) { return l.idLine === idLine; })[0] || null;
}
function jmLineSampel_(idLine) {
  const l = jmLineInfo_(idLine);
  return !!l && (jmNormLokasi_(l.jenis).indexOf("sampel") !== -1 || jmNormLokasi_(l.namaLine).indexOf("sampel") !== -1);
}
function jmTahapSumberDr_() { return (JM_DATA && JM_DATA.realisasi && JM_DATA.realisasi.tahapSumber) || JM_TAHAP_SUMBER_DR_BAWAAN; }
function jmRealisasiBaris_(b) {
  const kunci = b.kunci || (b.item && typeof b.item === "object" ? b.item.kunci : "");
  const per = (JM_DATA && JM_DATA.realisasi && JM_DATA.realisasi.per) || {};
  const t = kunci && per[kunci] ? per[kunci][b.tahap] : null;
  if (!t) return null;
  if (b.tahap === "Sewing") {
    // v263: baris Sewing hanya menerima hari laporan dari LOKASI line-nya.
    // Dua line di satu lokasi (Piyungan: Payak & Tim Sampel) berbagi hari yang
    // sama -- laporan memang tidak membedakannya. Line tanpa lokasi: semua hari.
    const lineBaris = (b.bar && b.bar[0] && b.bar[0].line) || "";
    const info = lineBaris ? jmLineInfo_(lineBaris) : null;
    const lk = info ? jmNormLokasi_(info.lokasi) : "";
    // v295 (butuh gs >= @327): PER LINE lewat nama operator (SD Master Operator "ID Line").
    // Server membuat entri untuk SETIAP line di lokasi yang melapor (kosong = {}), jadi
    // "ada kuncinya tapi kosong" = line ini memang tidak melapor -> tanpa garis, BUKAN
    // jatuh ke hari lokasi (itu yang membuat Sewing Sampel meniru Sewing Payak).
    // Tanpa kunci = payload lama / line tidak dikenal server -> jalur lokasi di bawah.
    if (lineBaris && t.perLine && Object.prototype.hasOwnProperty.call(t.perLine, lineBaris)) {
      const hariLine = t.perLine[lineBaris];
      if (!hariLine || !Object.keys(hariLine).length) return null;
      return { hari: hariLine, lokasi: [lk || lineBaris], perLine: true };
    }
    if (lk && t.perLokasi) {
      const hari = t.perLokasi[lk];
      if (!hari || !Object.keys(hari).length) return null;
      return { hari: hari, lokasi: [lk] };
    }
  }
  return t;
}
/* v264 -- DEVIASI rencana vs laporan (tahap B). Tiga sinyal per baris tahap,
   semua dalam HARI KERJA (Senin-Sabtu, sama dengan kolom matriks), tanpa persen
   qty -- output laporan harian bukan qty barang (aturan 1 sinkron-tahap):
     belum  : rencana sudah lewat mulai, laporan nihil            -> "belum ada laporan · N hari"
     mandek : pernah ada laporan, rencana masih berjalan, laporan
              terakhir >= JM_AMBANG_MANDEK_HARI hari kerja lalu   -> "tanpa laporan N hari"
     lewat  : masih ada laporan sesudah tanggal selesai rencana   -> "melewati rencana +N hari"
   Tahap tanpa sumber laporan, item bukan aktif, dan line sampel: tidak dinilai. */
const JM_AMBANG_MANDEK_HARI = 4;
function jmHariKerja_(iso) { return jmDariIso_(iso).getDay() !== 0; }
/** hari kerja di [a, b) */
function jmHariKerjaAntara_(a, b) {
  if (!a || !b || a >= b) return 0;
  // v291 (AUDIT FE-13): rumus tertutup, bukan iterasi hari demi hari. Hari kerja
  // Senin-Sabtu dalam [a, b) = jumlah hari - jumlah Minggu di dalamnya.
  // k = jarak dari a ke Minggu pertama (0 kalau a sendiri Minggu).
  const da = jmDariIso_(a), db = jmDariIso_(b);
  const D = Math.round((db - da) / 86400000);
  if (D <= 0) return 0;
  const k = (7 - da.getDay()) % 7;
  const minggu = D > k ? Math.floor((D - k - 1) / 7) + 1 : 0;
  return D - minggu;
}
function jmDeviasiBaris_(b, hariIni) {
  // v291 (AUDIT FE-13): dihitung 3-4x per baris per render (jmGrupTerbuka_, filter mode
  // tahap, lencana, daftar deviasi). Objek baris dibuat ulang tiap render (jmBarisGrup_
  // di-cache per grup di bawah), jadi memo di objeknya sah selama satu render.
  if (b && b.__devHari === hariIni && b.__dev !== undefined) return b.__dev;
  const d = jmDeviasiBarisHitung_(b, hariIni);
  if (b) { b.__dev = d; b.__devHari = hariIni; }
  return d;
}
function jmDeviasiBarisHitung_(b, hariIni) {
  if (!JM_DATA || !JM_DATA.realisasi || !JM_DATA.realisasi.info || !JM_DATA.realisasi.info.aktif) return null;
  if (jmTahapSumberDr_().indexOf(b.tahap) === -1) return null;
  if (b.tahap === "Sewing" && b.bar && b.bar[0] && jmLineSampel_(b.bar[0].line)) return null;   // tim sampel tidak melapor harian
  const k = b.keadaan || (b.item && typeof b.item === "object" ? jmKeadaan_(b.item) : "aktif");
  if (k !== "aktif") return null;
  const bars = b.bar || [];
  if (!bars.length || !hariIni) return null;
  const mulaiMin = bars.reduce(function (m, x) { return (!m || x.mulai < m) ? x.mulai : m; }, "");
  const selesaiMax = bars.reduce(function (m, x) { return (!m || x.selesai > m) ? x.selesai : m; }, "");
  const real = jmRealisasiBaris_(b);
  if (!real) {
    if (mulaiMin >= hariIni) return null;
    const n = jmHariKerjaAntara_(mulaiMin, hariIni);
    return { jenis: "belum", hari: n, teks: "belum ada laporan" + (n ? " \u00b7 " + n + " hari" : ""),
      tip: "Rencana mulai " + jmTanggalPendek_(mulaiMin) + ", sudah " + n + " hari kerja tanpa satu pun laporan harian untuk item dan tahap ini" + (b.tahap === "Sewing" ? " untuk line ini" : "") };
  }
  const tgl = Object.keys(real.hari).sort();
  const terakhir = tgl[tgl.length - 1];
  if (terakhir > selesaiMax) {
    const n = jmHariKerjaAntara_(selesaiMax, terakhir) - (jmHariKerja_(selesaiMax) ? 1 : 0) + (jmHariKerja_(terakhir) ? 1 : 0);
    return { jenis: "lewat", hari: n, teks: "melewati rencana +" + n + " hari",
      tip: "Rencana selesai " + jmTanggalPendek_(selesaiMax) + ", tetapi laporan masih masuk sampai " + jmTanggalPendek_(terakhir) };
  }
  if (selesaiMax >= hariIni) {
    const n = jmHariKerjaAntara_(terakhir, hariIni) - (jmHariKerja_(terakhir) ? 1 : 0);
    if (n >= JM_AMBANG_MANDEK_HARI) return { jenis: "mandek", hari: n, teks: "tanpa laporan " + n + " hari",
      tip: "Laporan terakhir " + jmTanggalPendek_(terakhir) + ", rencana masih berjalan sampai " + jmTanggalPendek_(selesaiMax) };
  }
  return null;
}
function jmLencanaLaporan_(b, hariIni) {
  const d = jmDeviasiBaris_(b, hariIni);
  if (!d) return "";
  const kelas = d.jenis === "belum" ? "jm-lencana-laporan" : d.jenis === "mandek" ? "jm-lencana-mandek" : "jm-lencana-lewat";
  return '<span class="jm-lencana ' + kelas + ' jm-lencana-kecil" title="' + jmEsc_(d.tip) + '">' + jmEsc_(d.teks) + '</span>';
}
/** Semua deviasi pada item yang ditampilkan (filter & sembunyi dihormati), untuk panel ringkasan. */
let JM_DEVIASI_TERAKHIR = [];   // v265: diisi jmRenderInfo_ sesudah matriks tergambar
let JM_GRUP_TERAKHIR = null;    // v291 (AUDIT FE-13): grup artikel dari render terakhir, dioper ke jmDaftarDeviasi_ (bukan dihitung ulang)
function jmDaftarDeviasi_(hariIni, grupSiap) {
  const keluar = [];
  if (!JM_DATA || !JM_DATA.realisasi || !JM_DATA.realisasi.info || !JM_DATA.realisasi.info.aktif) return keluar;
  let grup = grupSiap;
  if (!grup) {
    // jmKelompok_ mengisi JM_SEMBUNYI_TERAKHIR/JM_TAMPIL_TERAKHIR (efek samping untuk
    // bilah sembunyi). Dipanggil sesudah matriks tergambar -> nilainya disimpan
    // dan dipulihkan supaya tidak berganda. (Mode tahap: grup matriks bentuknya lain.)
    const s1 = JM_SEMBUNYI_TERAKHIR, s2 = JM_TAMPIL_TERAKHIR;
    JM_SEMBUNYI_TERAKHIR = []; JM_TAMPIL_TERAKHIR = [];
    grup = jmKelompok_();
    JM_SEMBUNYI_TERAKHIR = s1; JM_TAMPIL_TERAKHIR = s2;
  }
  grup.forEach(function (g) {
    jmBarisGrup_(g).forEach(function (b) {
      const d = jmDeviasiBaris_(b, hariIni);
      if (d) keluar.push({ item: g.item, baris: b, dev: d });
    });
  });
  return keluar;
}

/* v278 -- MODE HARIAN: daftar pekerjaan SATU hari, tanpa matriks. Untuk HP dan
   pagi hari di laptop: "hari ini di line saya ada apa". Bawaan tetap matriks
   (keputusan Femri 5 Sep 2026); dievaluasi sesudah dipakai. Data & filter sama
   dengan matriks (jmKelompok_ + jmBarisGrup_), jadi sembunyi, keadaan, klien,
   line, tahap semuanya berlaku. Baris = bar yang aktif di tanggal itu,
   dikelompokkan per tahap (Sewing per line) mengikuti urutan tahap. Klik nama
   = menu item (sama dengan matriks); "Ubah" = form edit (kalau boleh tulis). */
const JM_NAMA_HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
function jmRenderHarian_(wadah) {
  const hari = jmHariLihat_(), hariIni = JM_DATA.hariIni;
  const tgl = jmDariIso_(hari);
  const judul = JM_NAMA_HARI[tgl.getDay()] + " " + jmTanggalPendek_(hari) + " " + tgl.getFullYear() +
    (hari === hariIni ? " (hari ini)" : "");
  const grup = jmKelompok_();
  JM_GRUP_TERAKHIR = grup;   // v291 (AUDIT FE-13)
  const seksi = {}, urutSeksi = [];
  let jumlahItem = 0, jumlahKerja = 0;
  grup.forEach(function (g) {
    let adaItem = false;
    jmBarisGrup_(g).forEach(function (b) {
      const aktif = b.bar.filter(function (x) { return x.mulai <= hari && hari <= x.selesai; });
      if (!aktif.length) return;
      const kunciSeksi = b.label + (b.sub ? " " + b.sub : "");
      if (!seksi[kunciSeksi]) { seksi[kunciSeksi] = { label: b.label, sub: b.sub, tahap: b.tahap, baris: [] }; urutSeksi.push(kunciSeksi); }
      aktif.forEach(function (x) {
        seksi[kunciSeksi].baris.push({ g: g, b: b, x: x });
        jumlahKerja++;
      });
      adaItem = true;
    });
    if (adaItem) jumlahItem++;
  });
  // seksi urut TAHAP (bukan urutan item ditemui), Sewing per line urut nama line
  const urutTahap = JM_DATA.tahap || Object.keys(JM_KELAS_TAHAP);
  urutSeksi.sort(function (a, b) {
    const ia = urutTahap.indexOf(seksi[a].tahap), ib = urutTahap.indexOf(seksi[b].tahap);
    if (ia !== ib) return ia - ib;
    return String(seksi[a].sub).localeCompare(String(seksi[b].sub));
  });
  if (!urutSeksi.length) {
    wadah.innerHTML = '<div class="jm-kartu jm-harian"><p class="jm-info">Tidak ada pekerjaan terjadwal pada ' + jmEsc_(judul) + '.' +
      ((JM_DATA.bar || []).length ? '' : ' Belum ada jadwal.') + '</p></div>';
    jmRenderInfo_(0, 0, judul, "pekerjaan");
    return;
  }
  const real = function (b) { const r = jmRealisasiBaris_(b); return r && r.hari && r.hari[hari] !== undefined ? r.hari[hari] : null; };
  const hariKe = function (x) {
    const total = jmHariKerjaAntara_(x.mulai, jmIso_(jmTambahHari_(jmDariIso_(x.selesai), 1)));
    const ke = jmHariKerjaAntara_(x.mulai, jmIso_(jmTambahHari_(tgl, 1)));
    return total ? "hari ke-" + Math.max(1, Math.min(ke, total)) + " dari " + total : "";
  };
  let html = '<div class="jm-kartu jm-harian" id="jm-harian">';
  urutSeksi.forEach(function (k) {
    const sx = seksi[k];
    // v279: kelas warna SENDIRI (jm-harian-t-*), bukan jm-t-* milik bar matriks yang membawa latar penuh
    html += '<div class="jm-harian-seksi jm-harian-t-' + (JM_KELAS_TAHAP[sx.tahap] || "lain") + '"><div class="jm-harian-judul"><b>' + jmEsc_(sx.label) + '</b>' +
      (sx.sub ? ' <span class="jm-harian-sub">' + jmEsc_(sx.sub) + '</span>' : '') + '<span class="jm-harian-n">' + sx.baris.length + '</span></div>';
    sx.baris.forEach(function (r) {
      const it = r.g.item, x = r.x;
      const lap = real(r.b);
      const kunciJs = JSON.stringify(it.kunci).replace(/"/g, "&quot;");
      html += '<div class="jm-harian-baris' + (r.b.keadaan && r.b.keadaan !== "aktif" ? ' jm-k-' + (JM_LABEL_KEADAAN.hasOwnProperty(r.b.keadaan) ? r.b.keadaan : "takdikenal") : '') + '" data-id="' + jmEsc_(x.id || "") + '">' +
        '<button type="button" class="jm-harian-nama" onclick="jmBukaMenuItem_(' + kunciJs + ', event)" title="' + jmEsc_(it.namaKlien || it.idKlien || "") + ' \u00b7 ' + jmEsc_(it.po || "") + '">' +
          jmEsc_(jmNamaItem_(it)) + jmLencanaKeadaan_(it, true) + '</button>' +
        '<span class="jm-harian-meta">' + jmEsc_((it.namaKlien || it.idKlien || "") + " \u00b7 " + jmTanggalPendek_(x.mulai) + "\u2013" + jmTanggalPendek_(x.selesai)) +
          (x.qty ? ' \u00b7 ' + Number(x.qty).toLocaleString("id-ID") + ' pcs' : '') + (hariKe(x) ? ' \u00b7 ' + jmEsc_(hariKe(x)) : '') +
          (x.keterangan ? ' \u00b7 <i>' + jmEsc_(x.keterangan) + '</i>' : '') + '</span>' +
        '<span class="jm-harian-lencana">' + jmLencanaLaporan_(r.b, hariIni) +
          (lap !== null ? '<span class="jm-lencana jm-lencana-real jm-lencana-kecil" title="Laporan harian tanggal ini (jumlah output semua proses, bukan baju jadi)">laporan' + (lap ? ' ' + Number(lap).toLocaleString("id-ID") + ' output' : '') + '</span>' : '') + '</span>' +
        // v341: bar antrean tidak menawarkan Ubah -- sama dengan sel matriks
        // (nisan v287) dan kartu kalender. Dulu ditawarkan dan jmEdit-nya
        // membuka form untuk id "ANTRE:..." yang tidak ada di sheet.
        (x.menunggu ? '<span class="jm-harian-antre">menunggu terkirim</span>' : '') +
        (JM_BOLEH_TULIS && x.id && !x.menunggu ? '<button type="button" class="jm-btn jm-btn-kecil jm-harian-ubah" onclick="jmEdit(' + JSON.stringify(x.id).replace(/"/g, "&quot;") + ')">Ubah</button>' : '') +
        '</div>';
    });
    html += '</div>';
  });
  wadah.innerHTML = html + '</div>';
  jmRenderInfo_(jumlahItem, jumlahKerja, judul, "pekerjaan");
}

/* v341 -- MODE KALENDER: Bulan & Minggu.
   Femri 14 Sep 2026, sesudah melihat contoh visualnya: "bentuknya sudah oke".
   Tiga keputusannya: Minggu DITAMPILKAN, chip per LINE, deviasi cukup TITIK
   MERAH (bukan teks "belum ada laporan" seperti matriks -- di sel 140 px teks
   itu menelan chipnya).

   Data & filter SAMA dengan mode artikel dan harian (jmKelompok_ +
   jmBarisGrup_), jadi klien, line, tahap, keadaan, sembunyi manual dan
   "sembunyikan yang tuntas" semuanya berlaku tanpa satu baris penyaringan
   disalin ulang. Salinan penyaringan adalah bagaimana dua tampilan atas satu
   data mulai berbeda diam-diam.

   Empat hal yang DIUKUR, bukan ditebak:

   1. MINGGU DITAMPILKAN, SENGAJA KOSONG. jmKolom_ menggambar 6 hari
      (Senin-Sabtu): jadwalnya tidak merencanakan kerja Minggu, jadi kalender
      pun tidak mengisinya. Tapi SELNYA ADA dan ditandai "libur" -- kalau
      suatu hari ada lembur Minggu, ia punya tempat untuk terlihat, dan
      sebelum ini kolomnya tidak ada sama sekali. Bar yang jatuh HANYA di
      Minggu tetap disebut jmRenderPeringatan_; itu satu-satunya jalur yang
      bisa memberitahunya, dan panel itu ikut tampil di mode ini.

   2. CHIP PER LINE, TAPI HANYA UNTUK SEWING. jmBarisGrup_ memecah Sewing per
      line (b.sub = namaLine) dan mendorong enam tahap lain dengan sub kosong
      atau jenis. Kalau chip dipaksa per line seragam, lima dari tujuh tahap
      jatuh ke satu keranjang tanpa nama. Jadi: nama LINE untuk Sewing, nama
      TAHAP untuk sisanya. Warnanya tetap warna tahap, supaya dua line Sewing
      terbaca bersaudara.

   3. PENGIRIMAN TIDAK PERNAH DIPOTONG. Pemecahan per line menambah jumlah
      chip; pada render pertama contoh visualnya, chip Kirim terdorong ke balik
      "+1 lagi". Hari pengiriman adalah hal paling berkonsekuensi dalam satu
      sel -- batas chip yang menyensor justru itu lebih buruk daripada tidak
      ada batas. Jadi: JM_KAL_BATAS_CHIP chip pertama + SEMUA chip kirim, dan
      kirim tidak ikut dihitung di "+N lagi".

   4. WARNA TAHAP TIDAK DISALIN. Chip memakai kelas .jm-t-* yang sudah dipakai
      swatch dan bar matriks, jadi warna tahap tetap punya SATU definisi. Kalau
      suatu hari #5B4A9E diganti, kalender ikut tanpa disentuh. Yang ditambah
      hanya lapisan di atasnya (rencana, batal) dengan spesifisitas lebih
      tinggi -- lihat nisan v286 di simpro-jadwal.css soal shorthand background.
*/
const JM_KAL_BATAS_CHIP = 3;
/* Nama pendek chip. Tahap yang tidak ada di sini memakai namanya sendiri --
   tahap baru dari backend harus TAMPIL, bukan jadi chip tanpa label. */
const JM_KAL_PENDEK = {
  "Pengadaan Bahan": "Bahan",
  "Pola & Marker": "Pola",
  "Pola & Konsumsi": "Pola",   // nama lama, masih bisa datang dari sheet
  "Pengiriman": "Kirim"
};
function jmKalPendek_(tahap) { return JM_KAL_PENDEK[tahap] || tahap; }
function jmKalKelas_(tahap) { return "jm-t-" + (JM_KELAS_TAHAP[tahap] || "lain"); }

/* Bulan yang sedang dilihat (ISO tanggal 1). Punya jangkar SENDIRI, tidak
   diturunkan dari JM_LIHAT.mulai: mulai adalah kolom PERTAMA dari jendela 8
   minggu, jadi bulannya sering bukan bulan yang sedang dibaca orang. Menekan
   "Bulan" harus membuka bulan ini, bukan menebak. */
function jmBulanLihat_() {
  if (JM_LIHAT.bulan) return JM_LIHAT.bulan;
  const d = jmDariIso_((JM_DATA && JM_DATA.hariIni) || jmIso_(new Date()));
  return jmIso_(new Date(d.getFullYear(), d.getMonth(), 1));
}
function jmKalGeserBulan_(n) {
  const d = jmDariIso_(jmBulanLihat_());
  JM_LIHAT.bulan = jmIso_(new Date(d.getFullYear(), d.getMonth() + n, 1));
}

/* Identitas satu pekerjaan untuk penghitungan. Bar antrean (kotak keluar
   v226) punya id "ANTRE:...", bar server punya id sheet; yang tanpa id sama
   sekali dibedakan dari bentuknya, supaya "12 pekerjaan" tidak berarti "12
   hari-bar" saat satu bar melintasi dua minggu. */
function jmKalKunciKerja_(x) {
  return x.id || (x.item + "|" + x.tahap + "|" + (x.line || "") + "|" + (x.sub || "") + "|" + x.mulai);
}

/**
 * Peta tanggal ISO -> daftar {g, b, x, dev} untuk semua grup yang lolos filter.
 * Satu bar mengisi setiap hari kerja yang dilintasinya; Minggu dilewati
 * (lihat catatan 1 di kepala blok ini).
 */
function jmKalPeta_(grup, hariIni) {
  const peta = {};
  grup.forEach(function (g) {
    jmBarisGrup_(g).forEach(function (b) {
      const dev = !!jmDeviasiBaris_(b, hariIni);
      b.bar.forEach(function (x) {
        // selesai < mulai tidak mungkin lolos server (cekBaris), tapi render
        // yang berputar tanpa henti membekukan halaman -- jadi dijaga di sini.
        if (!x.mulai || !x.selesai || x.selesai < x.mulai) return;
        const akhir = jmDariIso_(x.selesai);
        for (let d = jmDariIso_(x.mulai); d <= akhir; d = jmTambahHari_(d, 1)) {
          if (d.getDay() === 0) continue;
          const iso = jmIso_(d);
          (peta[iso] = peta[iso] || []).push({ g: g, b: b, x: x, dev: dev });
        }
      });
    });
  });
  return peta;
}

/** Peta tanggal ISO -> item yang deadline PO-nya jatuh di tanggal itu. */
function jmKalTenggat_(grup) {
  const peta = {};
  grup.forEach(function (g) {
    const it = g.item;
    if (!it || !it.deadline) return;
    (peta[it.deadline] = peta[it.deadline] || []).push(it);
  });
  return peta;
}

/**
 * Ringkas isi satu sel jadi chip: per LINE untuk Sewing, per TAHAP untuk
 * sisanya. rencana/batal hanya menempel kalau SELURUH isi chip begitu --
 * chip campuran digambar polos, dan kebenarannya ada di sel harian yang
 * dibuka dari situ.
 */
function jmKalRingkas_(isi) {
  const peta = {}, urut = [];
  isi.forEach(function (e) {
    const pakaiLine = e.b.tahap === "Sewing" && e.b.sub;
    const kunci = pakaiLine ? "L:" + e.b.sub : "T:" + e.b.tahap;
    if (!peta[kunci]) {
      peta[kunci] = { tahap: e.b.tahap, n: 0, rencana: true, batal: true, dev: false, antre: false, nAntre: 0,
        label: pakaiLine ? e.b.sub : jmKalPendek_(e.b.tahap) };
      urut.push(kunci);
    }
    const c = peta[kunci];
    const k = e.b.keadaan || jmKeadaan_(e.g.item);
    c.n++;
    if (k !== "rencana") c.rencana = false;
    if (k !== "batal") c.batal = false;
    if (e.dev) c.dev = true;
    // SENGAJA "ada satu saja", bukan "semuanya" seperti rencana/batal di atas:
    // rencana & batal adalah KEADAAN barangnya (boleh diringkas jadi polos kalau
    // campuran), sedangkan antrean adalah PERINGATAN -- "ada isi sel ini yang
    // belum sampai ke server". Peringatan yang hilang karena bertetangga dengan
    // bar yang sudah tersimpan adalah peringatan yang salah.
    if (e.x.menunggu) { c.antre = true; c.nAntre++; }
  });
  const urutTahap = JM_DATA.tahap || Object.keys(JM_KELAS_TAHAP);
  return urut.map(function (k) { return peta[k]; }).sort(function (a, b) {
    const ia = urutTahap.indexOf(a.tahap), ib = urutTahap.indexOf(b.tahap);
    if (ia !== ib) return ia - ib;
    return String(a.label).localeCompare(String(b.label));
  });
}
function jmKalChip_(c) {
  // Penanda antrean CINCIN KOSONG, bukan garis miring: garis miring sudah berarti
  // "rencana" di chip ini (dan 45 derajat vs 90 derajat tidak terbaca pada kotak
  // 17 px). Cincin kosong = "belum padat, belum sampai" -- bentuk, bukan cuma
  // warna, dan ia menempati slot yang sama dengan titik deviasi.
  return '<span class="jm-kal-chip ' + jmKalKelas_(c.tahap) +
    (c.rencana ? " jm-kal-rencana" : "") + (c.batal ? " jm-kal-batal" : "") +
    (c.antre ? " jm-kal-menunggu" : "") +
    '" title="' + jmEsc_(c.label + " \u00b7 " + c.n + " pekerjaan" + (c.dev ? " \u00b7 ada deviasi laporan" : "") +
      (c.antre ? " \u00b7 " + c.nAntre + " menunggu terkirim, belum bisa diubah" : "")) + '">' +
    (c.antre ? '<i class="jm-kal-antre" aria-hidden="true"></i>' : "") +
    (c.dev ? '<i class="jm-kal-titik" aria-hidden="true"></i>' : "") +
    '<b>' + jmEsc_(c.label) + '</b><span class="jm-kal-n">' + c.n + '</span></span>';
}

/** Penanda deadline PO. Nama dipotong CSS (ellipsis), bukan JS -- title penuh. */
function jmKalFlagTenggat_(items, hariIni, blok) {
  return (items || []).map(function (it) {
    const nama = jmNamaItem_(it);
    return '<' + (blok ? "div" : "span") + ' class="jm-kal-tenggat' + (it.deadline < hariIni ? " jm-kal-lewat" : "") +
      '" title="' + jmEsc_("Deadline PO " + (it.po || "") + " \u00b7 " + nama + " \u00b7 " + (it.namaKlien || it.idKlien || "")) + '">' +
      '&#9873; <b>' + jmEsc_(nama) + '</b> <span>tenggat</span></' + (blok ? "div" : "span") + '>';
  }).join("");
}

function jmRenderKalender_(wadah) {
  const hariIni = JM_DATA.hariIni;
  const grup = jmKelompok_();
  JM_GRUP_TERAKHIR = grup;   // v291 (AUDIT FE-13): dipakai jmRenderInfo_ -> jmDaftarDeviasi_
  const peta = jmKalPeta_(grup, hariIni);
  const tenggat = jmKalTenggat_(grup);
  if (JM_LIHAT.mode === "minggu") jmKalMinggu_(wadah, peta, tenggat, hariIni);
  else jmKalBulan_(wadah, peta, tenggat, hariIni);
}

const JM_KAL_KEPALA = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];

function jmKalBulan_(wadah, peta, tenggat, hariIni) {
  const acuan = jmDariIso_(jmBulanLihat_());
  const awal = new Date(acuan.getFullYear(), acuan.getMonth(), 1);
  const jumlahHari = new Date(acuan.getFullYear(), acuan.getMonth() + 1, 0).getDate();
  const geser = (awal.getDay() + 6) % 7;                       // Senin=0
  // DIHITUNG, bukan dipatok 5: Februari yang mulai Senin butuh 4 baris,
  // bulan 31 hari yang mulai Sabtu butuh 6. Contoh visualnya memakai 5 karena
  // September 2026 kebetulan pas -- itu cacat yang tidak akan terlihat sampai
  // bulan berikutnya.
  const nBaris = Math.ceil((geser + jumlahHari) / 7);
  const itemSet = {}, kerjaSet = {};

  let html = '<div class="jm-kal jm-kal-bulan" id="jm-kal"><div class="jm-kal-kepala">' +
    JM_KAL_KEPALA.map(function (h) { return '<div>' + h + '</div>'; }).join("") +
    '</div><div class="jm-kal-kisi">';
  let d = jmSenin_(awal);
  for (let i = 0; i < nBaris * 7; i++, d = jmTambahHari_(d, 1)) {
    const iso = jmIso_(d);
    const luar = d.getMonth() !== acuan.getMonth();
    const libur = d.getDay() === 0;
    const isi = peta[iso] || [];
    // Hitungan di baris info mengikuti JUDULNYA: hari limpahan bulan
    // sebelah tergambar tapi tidak ikut dihitung sebagai "September".
    if (!luar) isi.forEach(function (e) { itemSet[e.g.item.kunci] = true; kerjaSet[jmKalKunciKerja_(e.x)] = true; });

    const ringkas = jmKalRingkas_(isi);
    const kirim = ringkas.filter(function (c) { return c.tahap === "Pengiriman"; });
    const biasa = ringkas.filter(function (c) { return c.tahap !== "Pengiriman"; });
    const tampil = biasa.slice(0, JM_KAL_BATAS_CHIP), sisa = biasa.length - tampil.length;

    html += '<button type="button" class="jm-kal-sel' + (luar ? " jm-kal-luar" : "") +
      (libur ? " jm-kal-libur" : "") + (iso === hariIni ? " jm-hari-ini" : "") +
      '" data-iso="' + iso + '" onclick="jmKalKeMinggu(' + JSON.stringify(iso).replace(/"/g, "&quot;") + ')"' +
      ' aria-label="' + jmEsc_(JM_NAMA_HARI[d.getDay()] + " " + d.getDate() + " " + JM_BULAN[d.getMonth()] +
        ", " + isi.length + " pekerjaan -- buka minggunya") + '">' +
      '<span class="jm-kal-baris-tgl"><span class="jm-kal-tgl">' + d.getDate() +
        (d.getDate() === 1 ? " " + JM_BULAN[d.getMonth()] : "") + '</span>' +
        (isi.length ? '<span class="jm-kal-beban">' + isi.length + '</span>' : '') + '</span>' +
      jmKalFlagTenggat_(tenggat[iso], hariIni, false) +
      tampil.concat(kirim).map(jmKalChip_).join("") +
      (libur ? '<span class="jm-kal-libur-tanda">libur</span>' : '') +
      (sisa > 0 ? '<span class="jm-kal-lebih">+' + sisa + ' lagi</span>' : '') +
      '</button>';
  }
  wadah.innerHTML = html + '</div></div>';
  jmRenderInfo_(Object.keys(itemSet).length, Object.keys(kerjaSet).length,
    JM_BULAN_PANJANG[acuan.getMonth()] + " " + acuan.getFullYear(), "pekerjaan");
}

function jmKalMinggu_(wadah, peta, tenggat, hariIni) {
  // Berjangkar pada JM_LIHAT.hari (jangkar mode harian), BUKAN JM_LIHAT.mulai:
  // mulai adalah kolom pertama jendela matriks dan jmKeHariIni menyetelnya
  // seminggu KE BELAKANG dengan sengaja -- dipakai di sini, "Hari ini" akan
  // membuka minggu lalu. Berbagi jangkar dengan mode harian juga membuat
  // rantai Bulan > Minggu > Hari memegang tanggal yang sama, dan navigasi
  // kalender tidak menggeser posisi jendela matriks.
  const mulai = jmSenin_(jmDariIso_(jmHariLihat_()));
  const urutTahap = JM_DATA.tahap || Object.keys(JM_KELAS_TAHAP);
  const itemSet = {}, kerjaSet = {};
  let html = '<div class="jm-kal jm-kal-pekan" id="jm-kal">';
  let d = mulai;
  for (let i = 0; i < 7; i++, d = jmTambahHari_(d, 1)) {
    const iso = jmIso_(d);
    const libur = d.getDay() === 0;
    const isi = (peta[iso] || []).slice().sort(function (a, b) {
      const ia = urutTahap.indexOf(a.b.tahap), ib = urutTahap.indexOf(b.b.tahap);
      if (ia !== ib) return ia - ib;
      const sa = String(a.b.sub || ""), sb = String(b.b.sub || "");
      if (sa !== sb) return sa.localeCompare(sb);
      return jmNamaItem_(a.g.item).localeCompare(jmNamaItem_(b.g.item));
    });
    isi.forEach(function (e) { itemSet[e.g.item.kunci] = true; kerjaSet[jmKalKunciKerja_(e.x)] = true; });

    html += '<div class="jm-kal-kol' + (libur ? " jm-kal-libur" : "") + (iso === hariIni ? " jm-hari-ini" : "") + '">' +
      '<button type="button" class="jm-kal-kol-kepala" data-iso="' + iso + '"' +
        ' onclick="jmKalKeHari(' + JSON.stringify(iso).replace(/"/g, "&quot;") + ')"' +
        ' title="Buka daftar pekerjaan hari ini (mode Per hari)">' +
        '<span class="jm-kal-hr">' + jmEsc_(JM_NAMA_HARI[d.getDay()]) + '</span>' +
        '<span class="jm-kal-no">' + d.getDate() + " " + JM_BULAN[d.getMonth()] + '</span></button>' +
      '<div class="jm-kal-kol-isi">' + jmKalFlagTenggat_(tenggat[iso], hariIni, true) +
      (isi.length ? isi.map(function (e) { return jmKalKartu_(e, iso); }).join("")
        : '<div class="jm-kal-kosong">' + (libur ? "Libur. Lembur Minggu akan muncul di sini."
            : "Tidak ada pekerjaan terjadwal.") + '</div>') +
      '</div></div>';
  }
  const akhir = jmTambahHari_(mulai, 6);
  wadah.innerHTML = html + '</div>';
  jmRenderInfo_(Object.keys(itemSet).length, Object.keys(kerjaSet).length,
    jmTanggalPendek_(jmIso_(mulai)) + " \u2013 " + jmTanggalPendek_(jmIso_(akhir)) + " " + akhir.getFullYear(), "pekerjaan");
}

/** Satu kartu pekerjaan di mode Minggu. */
function jmKalKartu_(e, iso) {
  const it = e.g.item, x = e.x, b = e.b;
  const k = b.keadaan || jmKeadaan_(it);
  const total = jmHariKerjaAntara_(x.mulai, jmIso_(jmTambahHari_(jmDariIso_(x.selesai), 1)));
  const ke = jmHariKerjaAntara_(x.mulai, jmIso_(jmTambahHari_(jmDariIso_(iso), 1)));
  const kunciJs = JSON.stringify(it.kunci).replace(/"/g, "&quot;");
  // Warna tahap dibawa STRIP di tepi kiri, bukan latar kartunya: .jm-t-* memberi
  // background PENUH (satu definisi warna, lihat catatan 4 di kepala blok) dan
  // teks 12 px di atas #5B4A9E tidak terbaca. Strip menjaga keduanya.
  return '<div class="jm-kal-kartu' + (k === "rencana" ? " jm-kal-rencana" : "") +
      (k === "batal" ? " jm-kal-batal" : "") + (x.menunggu ? " jm-kal-menunggu" : "") +
      // Bar antrean TIDAK diberi data-id, sama dengan sel matriks (nisan v287):
      // pemilih "[data-id=...]" mana pun tidak boleh menemukannya.
      (x.menunggu ? '" data-antre="' + jmEsc_(x.id || "") + '">' : '" data-id="' + jmEsc_(x.id || "") + '">') +
    '<i class="jm-kal-strip ' + jmKalKelas_(b.tahap) + '" aria-hidden="true"></i>' +
    '<div class="jm-kal-kartu-tahap">' + jmEsc_(jmKalPendek_(b.tahap)) + (b.sub ? " \u00b7 " + jmEsc_(b.sub) : "") + '</div>' +
    '<button type="button" class="jm-kal-kartu-nama" onclick="jmBukaMenuItem_(' + kunciJs + ', event)"' +
      ' title="' + jmEsc_((it.namaKlien || it.idKlien || "") + " \u00b7 " + (it.po || "")) + '">' +
      jmEsc_(jmNamaItem_(it)) + '</button>' +
    '<div class="jm-kal-kartu-meta">' + (e.dev ? '<i class="jm-kal-titik" aria-hidden="true"></i>' : '') +
      (x.qty ? '<span>' + Number(x.qty).toLocaleString("id-ID") + ' pcs</span>' : '') +
      '<span>' + (total > 1 ? "hari ke-" + Math.max(1, Math.min(ke, total)) + "/" + total : "1 hari") + '</span>' +
      (k !== "aktif" ? '<span>' + jmEsc_(JM_LABEL_KEADAAN[k] || k) + '</span>' : '') +
      // Kartu punya ruang untuk KATA-KATA, tidak seperti chip -- jadi keadaannya
      // ditulis, bukan cuma dipola. Tombol Ubah sengaja TIDAK ditawarkan:
      // jmEdit menolaknya (penjaga v341), dan tombol yang pasti ditolak lebih
      // buruk daripada tombol yang tidak ada.
      (x.menunggu ? '<span class="jm-kal-antre-teks"><i class="jm-kal-antre" aria-hidden="true"></i>menunggu terkirim</span>' : '') +
      (JM_BOLEH_TULIS && x.id && !x.menunggu ? '<button type="button" class="jm-kal-ubah" onclick="jmEdit(' +
        JSON.stringify(x.id).replace(/"/g, "&quot;") + ')">Ubah</button>' : '') +
      '</div></div>';
}

/* Turun tingkat: sel bulan -> minggunya, kepala kolom minggu -> harinya.
   Rantai Bulan > Minggu > Hari, arah yang sama dengan tombol modenya. */
function jmKalKeMinggu(iso) {
  JM_LIHAT.hari = iso;
  jmSimpanLihat_();   // jmGantiMode hanya menyimpan jm_mode, bukan jangkar tanggalnya
  jmGantiMode("minggu");
}
function jmKalKeHari(iso) {
  JM_LIHAT.hari = iso;
  jmSimpanLihat_();
  jmGantiMode("harian");
}

function jmRenderMatriks_() {
  const wadah = document.getElementById("jm-matriks");
  // v289 (AUDIT FE-7): posisi gulir DISIMPAN sebelum innerHTML diganti, dipulihkan
  // di jmPasangGulir_. Dulu tiap render (centang filter, sembunyikan item, ganti
  // mode, flush antrean 60 dtk) melompat balik ke "hari ini" -- persis yang
  // dilarang komentar v235: gulir yang bergerak sendiri membuat orang kehilangan tempat.
  const gulirLama = wadah.querySelector(".jm-gulir");
  JM_GULIR_TERAKHIR = gulirLama ? gulirLama.scrollLeft : null;
  JM_SEMBUNYI_TERAKHIR = []; JM_TAMPIL_TERAKHIR = [];   // v246: diisi ulang oleh pengelompokan
  if (!JM_DATA.sheetAda) { wadah.innerHTML = ""; jmRenderInfo_(0, 0); return; }

  if (JM_LIHAT.mode === "harian") { jmRenderHarian_(wadah); return; }   // v278
  if (JM_LIHAT.mode === "bulan" || JM_LIHAT.mode === "minggu") { jmRenderKalender_(wadah); return; }   // v341
  const kolom = jmKolom_();
  const modeTahap = JM_LIHAT.mode === "tahap";
  const grup = modeTahap ? jmKelompokTahap_() : jmKelompok_();
  JM_GRUP_TERAKHIR = modeTahap ? null : grup;   // v291 (AUDIT FE-13)
  const hariIni = JM_DATA.hariIni;

  if (!grup.length) {
    wadah.innerHTML = '<div class="jm-kartu"><p class="jm-info">' +
      ((JM_DATA.bar || []).length
        ? (JM_SEMBUNYI_TERAKHIR.length
            ? 'Semua item yang cocok sedang disembunyikan. Klik <b>disembunyikan</b> di baris info di atas, lalu <b>Tampilkan semua</b>.'
            : 'Tidak ada item yang cocok dengan filter ini.')
        : (JM_BOLEH_TULIS
            ? 'Belum ada jadwal. Buka <b>Tambah jadwal</b> di atas untuk mulai mengisi.'
            : 'Belum ada baris jadwal. Isi lewat form (bagian PPIC/produksi) atau di sheet "SD Jadwal Produksi", lalu muat ulang.')) +
      '</p></div>';
    jmRenderInfo_(0, 0);
    return;
  }

  // ---- header: baris 1 = minggu (bulan + rentang), baris 2 = hari + tanggal
  // v221: TANPA rowspan. Sel kiri header dulu memakai rowspan="2" dan di
  // Chrome (terlihat di tablet, 31 Agu 2026) sel ber-rowspan yang sticky ke
  // atas kehilangan sticky ke kirinya: judul "Artikel & Tahap" ikut tergulir
  // sementara kolom kiri badan tabel tetap menempel, sehingga header tanggal
  // tampak menabrak kolom kiri. Sekarang tiap baris header punya sel kirinya
  // sendiri (baris kedua kosong), keduanya sticky kiri+atas.
  let thead = '<tr class="jm-h-minggu"><th class="jm-sticky jm-th-kiri">' +
    '<span>' + (modeTahap ? 'Tahap &amp; Artikel' : 'Artikel &amp; Tahap') + '</span></th>';
  for (let m = 0; m < JM_LIHAT.minggu; m++) {
    const a = kolom[m * 6].tgl, z = kolom[m * 6 + 5].tgl;
    const label = (a.getMonth() === z.getMonth())
      ? JM_BULAN[a.getMonth()] + " " + a.getFullYear()
      : JM_BULAN[a.getMonth()] + "\u2013" + JM_BULAN[z.getMonth()] + " " + z.getFullYear();
    thead += '<th class="jm-th-minggu" colspan="6">' + label + '</th>';
  }
  thead += '</tr><tr class="jm-h-hari"><th class="jm-sticky jm-th-kiri jm-th-kiri-2"></th>';
  kolom.forEach(function (k) {
    const kelas = ["jm-th-hari"];
    if (k.hari === 0) kelas.push("jm-awal-minggu");
    if (k.iso === hariIni) kelas.push("jm-hari-ini");
    thead += '<th class="' + kelas.join(" ") + '"><span class="jm-h-inisial">' + JM_HARI[k.hari] +
      '</span><span class="jm-h-tgl">' + k.tgl.getDate() + '</span></th>';
  });
  thead += '</tr>';

  // ---- badan
  let tbody = "";
  let jumlahBaris = 0;

  if (modeTahap) {
    const itemUnik = {};
    grup.forEach(function (g, gi) {
      tbody += '<tr class="jm-r-item jm-r-grup-tahap"><td class="jm-sticky jm-td-item">' +
        '<div class="jm-item-nama"><span class="jm-swatch jm-t-' + (JM_KELAS_TAHAP[g.tahap] || "lain") + '"></span>' +
          jmEsc_(g.judul) + (g.sub ? ' <span class="jm-tahap-sub">' + jmEsc_(g.sub) + '</span>' : '') + '</div>' +
        '<div class="jm-item-meta">' + jmEsc_(g.keterangan) + '</div></td>';
      kolom.forEach(function (k) { tbody += '<td class="' + jmKelasSel_(k, hariIni, null) + '"></td>'; });
      tbody += '</tr>';
      g.baris.forEach(function (b) {
        jumlahBaris++; itemUnik[b.item.kunci] = true;
        const it = b.item, dlLewat = it.deadline && it.deadline < hariIni;
        tbody += '<tr class="jm-r-tahap' + jmKelasKeadaan_(it) + '"><td class="jm-sticky jm-td-tahap jm-td-tahap-item" data-kunci="' + jmEsc_(it.kunci) + '" title="Klik: sembunyikan / fokus item ini">' +
          // v253: SATU baris -- nama item + deadline. Klien, PO, dan qty pindah ke
          // menu (klik nama). Alasannya dua: baris mode tahap jadi setinggi baris
          // mode artikel (30 px, bukan 44), dan kolom kiri bersih. Yang dijaga dari
          // v236 tetap dijaga: nama boleh menyusut (ellipsis), DEADLINE tidak pernah.
          '<div class="jm-item-baris-kecil"><span class="jm-item-nama-kecil">' + jmEsc_(b.label) +
            (b.sub ? ' <span class="jm-tahap-sub">' + jmEsc_(b.sub) + '</span>' : '') + '</span>' + jmLencanaKeadaan_(it, true) + jmLencanaLaporan_(b, hariIni) +
            (it.deadline ? '<span class="jm-dl' + (dlLewat ? ' jm-dl-lewat' : '') + '">' + jmTanggalPendek_(it.deadline) + '</span>' : '') +
          '</div></td>' + jmSelBaris_(b, kolom, hariIni, it.deadline) + '</tr>';
      });
      if (gi < grup.length - 1) tbody += '<tr class="jm-r-pisah"><td colspan="' + (kolom.length + 1) + '"></td></tr>';
    });
    wadah.innerHTML = '<div class="jm-gulir"><table class="jm-tabel"><thead>' + thead + '</thead><tbody>' + tbody + '</tbody></table></div>';
    jmRenderInfo_(Object.keys(itemUnik).length, jumlahBaris);
    jmPasangGulir_(kolom);   // v235
    return;
  }

  grup.forEach(function (g, gi) {
    const it = g.item;
    const baris = jmBarisGrup_(g);
    const deadlineLewat = it.deadline && it.deadline < hariIni;

    // Baris judul item
    const judul = jmNamaItem_(it);   // v259: brand + artikel + style
    tbody += '<tr class="jm-r-item' + jmKelasKeadaan_(it) + '">' +
      '<td class="jm-sticky jm-td-item" data-kunci="' + jmEsc_(it.kunci) + '" title="Klik: sembunyikan / fokus item ini">' +
        '<div class="jm-item-nama">' + jmEsc_(judul || it.po) + jmLencanaKeadaan_(it) + '</div>' +
        // v236: klien & PO boleh menyusut, qty dan deadline tidak.
        // v239: di >=641px PO ikut dikunci (flex:0 0 auto), jadi hanya nama
        // klien yang menyusut. (v253: mode tahap tidak lagi menampilkan klien/PO
        // di baris -- hanya nama + deadline; rinciannya di menu klik.)
        '<div class="jm-item-meta"><span class="jm-klien">' + jmEsc_(it.namaKlien || it.idKlien) + '</span>' +
          '<span class="jm-mono">' + jmEsc_(it.po) + '</span>' +
          (it.qtyPo ? '<span class="jm-qty">&#183; ' + Number(it.qtyPo).toLocaleString("id-ID") + ' pcs</span>' : '') +
          (it.deadline ? '<span class="jm-dl' + (deadlineLewat ? ' jm-dl-lewat' : '') + '">&#183; ' +
            jmTanggalPendek_(it.deadline) + '</span>' : '') +
        '</div>' +
      '</td>';
    kolom.forEach(function (k) {
      tbody += '<td class="' + jmKelasSel_(k, hariIni, it.deadline) + '"></td>';
    });
    tbody += '</tr>';

    // Baris tahap
    baris.forEach(function (b) {
      jumlahBaris++;
      tbody += '<tr class="jm-r-tahap">' +
        '<td class="jm-sticky jm-td-tahap"><span class="jm-swatch jm-t-' + (JM_KELAS_TAHAP[b.tahap] || "lain") + '"></span>' +
          jmEsc_(b.label) + (b.sub ? ' <span class="jm-tahap-sub">' + jmEsc_(b.sub) + '</span>' : '') + jmLencanaLaporan_(b, hariIni) +
        '</td>';
      tbody += jmSelBaris_(b, kolom, hariIni, it.deadline) + '</tr>';
    });
    if (gi < grup.length - 1) tbody += '<tr class="jm-r-pisah"><td colspan="' + (kolom.length + 1) + '"></td></tr>';
  });

  wadah.innerHTML = '<div class="jm-gulir"><table class="jm-tabel"><thead>' + thead + '</thead><tbody>' + tbody + '</tbody></table></div>';
  jmRenderInfo_(grup.length, jumlahBaris);
  jmPasangGulir_(kolom);   // v235
}

// ---------- form (v215) ----------

function jmBarDariId_(id) {
  return (JM_DATA && JM_DATA.bar || []).filter(function (b) { return b.id === id; })[0] || null;
}

function jmIsiFormPilihan_() {
  if (!JM_DATA) return;
  const selItem = document.getElementById("jm-in-item");
  const selTahap = document.getElementById("jm-in-tahap");
  const selLine = document.getElementById("jm-in-line");
  if (!selItem || !selTahap || !selLine) return;
  const nilaiItem = selItem.value;

  // item dikelompokkan per klien
  const perKlien = {};
  (JM_DATA.itemAktif || []).forEach(function (it) {
    (perKlien[it.namaKlien || it.idKlien] = perKlien[it.namaKlien || it.idKlien] || []).push(it);
  });
  selItem.innerHTML = '<option value="">-- pilih item --</option>' +
    Object.keys(perKlien).sort().map(function (k) {
      return '<optgroup label="' + jmEsc_(k) + '">' + perKlien[k].map(function (it) {
        // v267: PO di depan (pembeda di dalam satu klien), nama tanpa brand, qty di belakang.
        return '<option value="' + jmEsc_(it.kunci) + '">' + (it.jenis === "rencana" ? 'Rencana \u00b7 ' : '') + jmEsc_(it.po) +
          ' \u00b7 ' + jmEsc_(jmNamaItemPendek_(it)) + (it.qtyPo ? ' \u00b7 ' + Number(it.qtyPo).toLocaleString("id-ID") + ' pcs' : '') + '</option>';
      }).join("") + '</optgroup>';
    }).join("");
  if (nilaiItem) selItem.value = nilaiItem;
  // v257: sesudah request cepat tersimpan, data dimuat ulang dan item barunya
  // langsung terpilih di sini (bukan dipilih dari respons -- daftar item yang
  // sah hanya datang dari server).
  if (JM_PILIH_ITEM_NANTI) {
    // v289 (AUDIT FE-12): SEKALI PAKAI. Dulu kunci yang belum ada di <option>
    // membuat select.value jadi "" dan variabelnya tidak pernah dibersihkan --
    // tiap penyegaran sesudahnya menghapus pilihan item pengguna sampai tab ditutup.
    const nanti = JM_PILIH_ITEM_NANTI;
    JM_PILIH_ITEM_NANTI = "";
    selItem.value = nanti;
    if (selItem.value === nanti) jmFormItemBerubah();
    else {
      selItem.value = nilaiItem;   // pulihkan pilihan pengguna
      jmFormPesan_("Item rencana belum muncul di daftar -- klik Muat ulang.", true);
    }
  }
  jmPasangTombolItem_(selItem);   // v267
  jmPasangTautanRencana_(selItem);

  const nilaiTahap = selTahap.value;
  selTahap.innerHTML = '<option value="">-- tahap --</option>' +
    (JM_DATA.tahap || []).map(function (t) { return '<option value="' + jmEsc_(t) + '">' + jmEsc_(t) + '</option>'; }).join("");
  if (nilaiTahap) selTahap.value = nilaiTahap;
  selLine.innerHTML = '<option value="">-- line --</option>' +
    (JM_DATA.lines || []).filter(function (l) { return l.aktif !== false; }).map(function (l) {
      return '<option value="' + jmEsc_(l.idLine) + '">' + jmEsc_(l.namaLine) + '</option>';
    }).join("");
  jmFormTahapBerubah();
}

/** Line hanya relevan untuk Sewing; Jenis hanya untuk tahap berjenis (v224). Keduanya
 *  disembunyikan di tahap lain, bukan sekadar dinonaktifkan. */
function jmFormTahapBerubah() {
  const tahap = (document.getElementById("jm-in-tahap") || {}).value || "";
  const w = document.getElementById("jm-in-line-wrap");
  if (w) w.classList.toggle("hidden", tahap !== "Sewing");
  const ws = document.getElementById("jm-in-sub-wrap");
  const sel = document.getElementById("jm-in-sub");
  const daftar = (JM_DATA && JM_DATA.subTahap && JM_DATA.subTahap[tahap]) || null;
  if (ws) ws.classList.toggle("hidden", !daftar);
  if (sel) {
    const lama = sel.value;
    const wajib = !!(JM_DATA && JM_DATA.subWajib && JM_DATA.subWajib[tahap]);
    sel.innerHTML = (daftar ? '<option value="">' + (wajib ? "-- pilih jenis --" : "(tanpa jenis)") + '</option>' +
      daftar.map(function (x) { return '<option value="' + jmEsc_(x) + '">' + jmEsc_(x) + '</option>'; }).join("") : "");
    if (daftar && daftar.indexOf(lama) !== -1) sel.value = lama;
    const lbl = document.getElementById("jm-in-sub-label");
    if (lbl) lbl.textContent = "Jenis" + (wajib ? "" : " (opsional)");
  }
  jmIsiQtyOtomatis_();   // v274: Sewing -> sisa qty PO; tahap lain -> isian otomatis dikosongkan
}

/**
 * Saat item dipilih (dan bukan sedang edit): Tanggal Mulai = hari kerja
 * setelah bar terakhir item itu. Mengisi rantai tahap jadi tinggal ganti
 * tahap + geser tanggal selesai.
 */
function jmFormItemBerubah() {
  jmSegarkanTombolItem_();   // v267: label tombol pemilih ikut nilai <select>
  if (JM_EDIT_ID) return;
  const kunci = (document.getElementById("jm-in-item") || {}).value || "";
  const inMulai = document.getElementById("jm-in-mulai");
  const inSelesai = document.getElementById("jm-in-selesai");
  if (!inMulai || !inSelesai) return;
  let akhir = "";
  (JM_DATA.bar || []).forEach(function (b) { if (b.item === kunci && b.selesai > akhir) akhir = b.selesai; });
  let awal = akhir ? jmTambahHari_(jmDariIso_(akhir), 1) : jmDariIso_(JM_DATA.hariIni);
  if (awal.getDay() === 0) awal = jmTambahHari_(awal, 1); // Minggu -> Senin
  inMulai.value = jmIso_(awal);
  if (!inSelesai.value || inSelesai.value < inMulai.value) inSelesai.value = inMulai.value;
  jmIsiQtyOtomatis_();   // v274
}

function jmFormMulaiBerubah() {
  const a = document.getElementById("jm-in-mulai"), z = document.getElementById("jm-in-selesai");
  if (a && z && (!z.value || z.value < a.value)) z.value = a.value;
}

function jmFormPesan_(teks, galat, peringatan) {
  const el = document.getElementById("jm-form-pesan");
  if (!el) return;
  el.textContent = teks || "";
  el.classList.toggle("jm-form-galat", !!galat);
  el.classList.toggle("jm-form-peringatan", !!peringatan);   // v273
  el.classList.toggle("hidden", !teks);
  // v273: pesan apa pun selain peringatan dependensi mengembalikan tombol
  // Simpan ke bentuk biasa (simpan sukses, batal, edit, galat validasi).
  if (!peringatan) jmTombolSimpanNormal_();
}

/* v273 -- DEPENDENSI ANTAR TAHAP: PERINGATAN, BUKAN LARANGAN.
   Alur maklon berurutan; tanpa ini cepat atau lambat ada Sewing yang
   dijadwalkan mulai sebelum Cutting selesai tanpa disadari. Tapi tumpang
   tindih SENGAJA itu lazim (jahit mulai saat potong 40%), jadi simpan tidak
   ditolak: klik Simpan pertama menampilkan peringatan dan tombol jadi
   "Tetap simpan"; klik kedua dengan isian yang SAMA mengirim. Isian berubah =
   dinilai ulang. Hanya bar item yang sama yang dibandingkan; bar yang sedang
   diedit dikecualikan. Interlining dan Sampel sengaja tanpa aturan: keduanya
   lazim berjalan sejajar tahap lain. */
const JM_TAHAP_SEBELUM = {
  "Cutting": ["Pengadaan Bahan", "Pola & Marker", "Pola & Konsumsi"],   // nama lama ikut (alias backend)
  "Sewing": ["Cutting"],
  "Finishing": ["Sewing"],
  "Pengiriman": ["Finishing"]
};
let JM_DEP_DIABAIKAN = "";   // tanda isian yang peringatannya sudah dilihat & dilewati
function jmPeringatanDependensi_(data) {
  const keluar = [];
  if (!JM_DATA || !data.item || !data.mulai || !data.selesai) return keluar;
  const bars = (JM_DATA.bar || []).filter(function (b) { return b.item === data.item && b.id !== data.id && !b.menunggu; });
  const nama = function (t) { return t === "Pola & Konsumsi" ? "Pola & Marker" : t; };
  // 1. tahap SEBELUM ini belum selesai saat ini mulai
  (JM_TAHAP_SEBELUM[data.tahap] || []).forEach(function (p) {
    let akhir = "";
    bars.forEach(function (b) { if (b.tahap === p && b.selesai > akhir) akhir = b.selesai; });
    if (akhir && data.mulai < akhir) {
      const n = jmHariKerjaAntara_(data.mulai, akhir);
      keluar.push(nama(p) + " item ini direncanakan sampai " + jmTanggalPendek_(akhir) + ", " + data.tahap + " mulai " +
        jmTanggalPendek_(data.mulai) + " (" + n + " hari kerja sebelum " + nama(p).toLowerCase() + " selesai).");
    }
  });
  // 2. tahap SESUDAH ini sudah mulai sebelum ini selesai
  Object.keys(JM_TAHAP_SEBELUM).forEach(function (q) {
    if (JM_TAHAP_SEBELUM[q].indexOf(data.tahap) === -1) return;
    let awal = "";
    bars.forEach(function (b) { if (b.tahap === q && (!awal || b.mulai < awal)) awal = b.mulai; });
    if (awal && data.selesai > awal) {
      const n = jmHariKerjaAntara_(awal, data.selesai);
      keluar.push(q + " item ini sudah direncanakan mulai " + jmTanggalPendek_(awal) + ", " + nama(data.tahap) + " ini selesai " +
        jmTanggalPendek_(data.selesai) + " (" + n + " hari kerja sesudahnya).");
    }
  });
  return keluar;
}
function jmTombolSimpanNormal_() {
  const bs = document.getElementById("jm-btn-simpan");
  if (bs && bs.textContent !== "Simpan") bs.textContent = "Simpan";
  JM_DEP_DIABAIKAN = "";
}

/* v274 -- QTY RENCANA OTOMATIS untuk bar Sewing.
   Diagnosa 5 Sep 2026: 0 dari 45 bar Sewing punya Qty Rencana, jadi beban
   line per minggu tidak punya pembilang. Isi otomatis = SISA qty PO item yang
   belum dibagi ke bar Sewing lain (item lazim terbagi ke beberapa line).
   Hanya saat kolom kosong atau isinya masih hasil otomatis (data-auto), dan
   bukan sedang edit. Pindah tahap ke selain Sewing mengosongkan isian
   otomatis; angka yang diketik tangan tidak pernah disentuh. Simpan Sewing
   tanpa qty = peringatan lunak lewat mekanisme v273 (klik kedua tetap
   simpan), bukan larangan. */
function jmQtyItem_(kunci) {
  const it = ((JM_DATA && JM_DATA.items) || []).concat((JM_DATA && JM_DATA.itemAktif) || [])
    .filter(function (x) { return x && x.kunci === kunci; })[0];
  return it ? (Number(it.qtyPo) || 0) : 0;
}
function jmSisaQtySewing_(kunci, kecualiId) {
  let terbagi = 0;
  ((JM_DATA && JM_DATA.bar) || []).forEach(function (b) {
    if (b.item === kunci && b.tahap === "Sewing" && b.id !== kecualiId) terbagi += Number(b.qty) || 0;
  });
  return jmQtyItem_(kunci) - terbagi;
}
function jmIsiQtyOtomatis_() {
  const q = document.getElementById("jm-in-qty");
  if (!q) return;
  if (!q.dataset.hook) {   // ketikan tangan mencabut tanda otomatis
    q.dataset.hook = "1";
    q.addEventListener("input", function () { delete q.dataset.auto; });
  }
  if (JM_EDIT_ID) return;
  const tahap = (document.getElementById("jm-in-tahap") || {}).value || "";
  const otomatis = q.dataset.auto === "1";
  if (tahap !== "Sewing") { if (otomatis) { q.value = ""; delete q.dataset.auto; } return; }
  if (q.value && !otomatis) return;
  const kunci = (document.getElementById("jm-in-item") || {}).value || "";
  const sisa = kunci ? jmSisaQtySewing_(kunci, "") : 0;
  if (sisa > 0) { q.value = sisa; q.dataset.auto = "1"; }
  else if (otomatis) { q.value = ""; delete q.dataset.auto; }
}
function jmPeringatanQty_(data) {
  if (data.tahap !== "Sewing" || data.qty > 0) return [];
  const total = jmQtyItem_(data.item);
  return ["Bar Sewing tanpa Qty Rencana tidak terhitung dalam beban line" +
    (total ? " (qty PO " + total.toLocaleString("id-ID") + " pcs, sudah dibagi ke bar Sewing lain " +
      (total - jmSisaQtySewing_(data.item, data.id)).toLocaleString("id-ID") + " pcs)" : "") + "."];
}

function jmFormSibuk_(sibuk) {
  ["jm-btn-simpan", "jm-btn-hapus", "jm-btn-batal"].forEach(function (id) {
    const b = document.getElementById(id);
    if (b) b.disabled = !!sibuk;
  });
}

/** Buka form dalam mode edit untuk bar ber-ID. Dipanggil dari klik sel bar. */
function jmEdit(id) {
  if (!JM_BOLEH_TULIS) return;
  const b = jmBarDariId_(id);
  if (!b) { jmFormPesan_("Baris ini tidak punya ID -- muat ulang halaman, ID akan diberikan otomatis.", true); return; }
  /* v341 -- PENJAGA ANTREAN PINDAH KE SINI.
     Nisan v287 (FE-9) di jmSelBaris_ memasang penjaganya di MARKUP matriks: bar
     yang masih di antrean tidak diberi data-id, jadi kliknya tidak membuka form
     yang berujung "baris tidak ditemukan" untuk bar yang barusan dibuat sendiri.
     Tapi penjaga yang hidup di markup satu tampilan harus DIINGAT ULANG oleh tiap
     tampilan baru -- dan mode harian (v278, lebih tua dari v287) tidak
     mengingatnya: tombol Ubah-nya memanggil jmEdit apa adanya. Di sini penjaganya
     jadi satu, dan tampilan mana pun yang ditambah nanti ikut terlindungi. */
  if (b.menunggu) {
    jmFormPesan_("Perubahan ini masih menunggu terkirim, jadi belum bisa diubah. " +
      "Tunggu ia terkirim (otomatis saat sambungan kembali), lalu ubah dari sana.", true);
    return;
  }
  JM_EDIT_ID = id;
  document.getElementById("jm-in-item").value = b.item;
  // v294 (7 Sep 2026): label tombol pemilih item (v267) HARUS disegarkan di sini. Dulu hanya
  // jmFormItemBerubah (saat form ditutup) yang menyegarkannya, jadi klik bar menampilkan item
  // dari klik SEBELUMNYA: klik pertama "-- pilih item --", klik bar item lain masih nama lama.
  jmSegarkanTombolItem_();
  document.getElementById("jm-in-tahap").value = b.tahap;
  document.getElementById("jm-in-line").value = b.line || "";
  jmFormTahapBerubah();                                         // isi daftar jenis dulu
  document.getElementById("jm-in-sub").value = b.sub || "";
  document.getElementById("jm-in-mulai").value = b.mulai;
  document.getElementById("jm-in-selesai").value = b.selesai;
  document.getElementById("jm-in-qty").value = b.qty || "";
  delete document.getElementById("jm-in-qty").dataset.auto;   // v274: isian edit bukan otomatis
  document.getElementById("jm-in-ket").value = b.keterangan || "";
  jmFormPesan_("");
  jmFormModeTampil_();
  jmBukaForm();   // v250: modal, tidak perlu menggulir ke atas
}

function jmFormModeTampil_() {
  const edit = !!JM_EDIT_ID;
  const j = document.getElementById("jm-form-judul");
  if (j) j.textContent = edit ? "Ubah jadwal" : "Tambah jadwal";
  const h = document.getElementById("jm-btn-hapus");
  if (h) h.classList.toggle("hidden", !edit);
  const c = document.getElementById("jm-btn-batal");
  if (c) c.classList.toggle("hidden", !edit);
  // v249: "Lanjutkan tahap ini" -- dibuat lewat JS (template tidak berubah),
  // diselipkan sesudah tombol Batal, hanya tampil saat mengedit sebuah ruas.
  let l = document.getElementById("jm-btn-lanjut");
  if (!l && c && c.parentNode) {
    l = document.createElement("button");
    l.id = "jm-btn-lanjut"; l.type = "button"; l.className = "jm-btn hidden";
    l.textContent = "Lanjutkan tahap ini";
    l.title = "Buat ruas baru untuk tahap & line yang sama -- untuk jahit/potong yang terjeda lalu lanjut";
    l.onclick = jmFormLanjutkan;
    c.parentNode.insertBefore(l, c.nextSibling);
  }
  if (l) l.classList.toggle("hidden", !edit);
  const w = document.getElementById("jm-form-wrap");
  if (w) w.classList.toggle("jm-mode-edit", edit);
  const k = document.querySelector("#jm-modal .jm-modal-kotak");
  if (k) k.classList.toggle("jm-mode-edit", edit);
}

/* v249. Dari ruas yang sedang diedit, siapkan RUAS BARU untuk item, tahap,
   line, dan jenis yang sama: tanggal mulai = hari kerja pertama sesudah ruas
   itu selesai, keterangan diawali "Lanjutan" supaya alasan jedanya ditulis di
   situ (dan tampil di tooltip sel jeda). Ruas lama tidak disentuh -- kalau
   tanggal selesainya perlu dipendekkan ke hari berhentinya, ubah dulu lalu
   simpan, baru klik ini. */
function jmFormLanjutkan() {
  if (!JM_BOLEH_TULIS || !JM_EDIT_ID) return;
  const b = jmBarDariId_(JM_EDIT_ID);
  if (!b) return;
  JM_EDIT_ID = "";
  document.getElementById("jm-in-item").value = b.item;
  jmSegarkanTombolItem_();   // v294: sama seperti jmEdit
  document.getElementById("jm-in-tahap").value = b.tahap;
  document.getElementById("jm-in-line").value = b.line || "";
  jmFormTahapBerubah();
  document.getElementById("jm-in-sub").value = b.sub || "";
  let awal = jmTambahHari_(jmDariIso_(b.selesai), 1);
  if (awal.getDay() === 0) awal = jmTambahHari_(awal, 1);   // Minggu -> Senin
  document.getElementById("jm-in-mulai").value = jmIso_(awal);
  document.getElementById("jm-in-selesai").value = jmIso_(awal);
  document.getElementById("jm-in-qty").value = "";
  delete document.getElementById("jm-in-qty").dataset.auto;
  jmIsiQtyOtomatis_();   // v274: ruas lanjutan Sewing mendapat sisa qty
  document.getElementById("jm-in-ket").value = "Lanjutan";
  jmFormModeTampil_();
  const j = document.getElementById("jm-form-judul");
  if (j) j.textContent = "Tambah jadwal (lanjutan)";
  jmFormPesan_("Ruas lanjutan " + b.tahap + (b.namaLine ? " " + b.namaLine : "") +
    " -- isi tanggalnya, dan tulis alasan jedanya di keterangan.");
  const m = document.getElementById("jm-in-mulai");
  if (m && m.focus) m.focus();
}

function jmFormBatal() {
  JM_EDIT_ID = "";
  ["jm-in-qty", "jm-in-ket"].forEach(function (id) { const el = document.getElementById(id); if (el) el.value = ""; });
  jmFormPesan_("");
  jmFormModeTampil_();
  jmFormItemBerubah();
}

function jmFormSimpan() {
  if (!JM_BOLEH_TULIS) return;
  const data = {
    id: JM_EDIT_ID,
    item: document.getElementById("jm-in-item").value,
    tahap: document.getElementById("jm-in-tahap").value,
    line: document.getElementById("jm-in-line").value,
    sub: (document.getElementById("jm-in-sub") || {}).value || "",
    mulai: document.getElementById("jm-in-mulai").value,
    selesai: document.getElementById("jm-in-selesai").value,
    qty: Number(document.getElementById("jm-in-qty").value) || 0,
    keterangan: document.getElementById("jm-in-ket").value
  };
  // Validasi ringan di sini cuma untuk pesan yang cepat; aturan lengkap di backend.
  if (!data.item) { jmFormPesan_("Pilih item produksi dulu.", true); return; }
  if (!data.tahap) { jmFormPesan_("Pilih tahap.", true); return; }
  if (data.tahap === "Sewing" && !data.line) { jmFormPesan_("Tahap Sewing wajib pilih line.", true); return; }
  if (JM_DATA.subWajib && JM_DATA.subWajib[data.tahap] && !data.sub) { jmFormPesan_("Tahap " + data.tahap + " wajib pilih jenis.", true); return; }
  if (!data.mulai || !data.selesai) { jmFormPesan_("Isi tanggal mulai dan selesai.", true); return; }
  if (data.selesai < data.mulai) { jmFormPesan_("Tanggal selesai lebih awal dari mulai.", true); return; }
  // v273: dependensi antar tahap -- peringatan yang bisa dilewati dengan klik kedua.
  const dep = jmPeringatanDependensi_(data).concat(jmPeringatanQty_(data), jmPeringatanHariKerja_(data));   // v274: + qty Sewing kosong; v289: + hari Minggu
  const tandaDep = JSON.stringify(data);
  if (dep.length && JM_DEP_DIABAIKAN !== tandaDep) {
    jmFormPesan_(dep.join(" ") + " Klik \u201cTetap simpan\u201d untuk melanjutkan.", false, true);
    JM_DEP_DIABAIKAN = tandaDep;
    const bs = document.getElementById("jm-btn-simpan");
    if (bs) bs.textContent = "Tetap simpan";
    return;
  }

  jmFormSibuk_(true);
  jmFormPesan_("Menyimpan...");
  const cocok = function (b) {
    return b.item === data.item && b.tahap === data.tahap && (b.line || "") === (data.line || "") &&
      (b.sub || "") === (data.sub || "") && b.mulai === data.mulai && b.selesai === data.selesai;
  };
  const periksaSimpan = function (baru) {
    const ada = (baru.bar || []).filter(cocok)[0];
    if (!ada) return "";
    // kalau ini edit, bar lama (ID sama) harus sudah berubah -- cocok() memastikan itu
    return (JM_EDIT_ID ? "Perubahan tersimpan: " : "Tersimpan: ") + ada.tahap + (ada.namaLine ? " " + ada.namaLine : "") + (ada.sub ? " " + ada.sub : "") +
      " " + jmTanggalPendek_(ada.mulai) + "\u2013" + jmTanggalPendek_(ada.selesai) + ".";
  };
  const labelAntrean = data.tahap + (data.sub ? " " + data.sub : "") + " " + jmTanggalPendek_(data.mulai) + "\u2013" + jmTanggalPendek_(data.selesai);
  jmKirim_("simpanJadwalManual", { data: data }, function (res) {
    const bar = res.bar;
    if (!bar || !bar.id) throw new Error("jawaban server tanpa data baris");
    // Perbarui data lokal tanpa memuat ulang seluruh halaman: cepat, dan
    // posisi jendela/filter tidak berubah.
    const idx = (JM_DATA.bar || []).map(function (b) { return b.id; }).indexOf(bar.id);
    if (idx === -1) JM_DATA.bar.push(bar); else JM_DATA.bar[idx] = bar;
    jmSinkronItems_();
    const wasEdit = !!JM_EDIT_ID;
    JM_EDIT_ID = "";
    jmFormModeTampil_();
    jmIsiFilter_();
    jmRender();
    jmFormPesan_(
      (res.kembar
        ? "Sudah ada baris yang sama persis, jadi tidak ditambah lagi: "
        : (wasEdit ? "Perubahan tersimpan: " : "Tersimpan: ")) +
      bar.tahap + (bar.namaLine ? " " + bar.namaLine : "") + (bar.sub ? " " + bar.sub : "") +
      " " + jmTanggalPendek_(bar.mulai) + "\u2013" + jmTanggalPendek_(bar.selesai) + ".");
    // siap untuk tahap berikutnya dari item yang sama
    document.getElementById("jm-in-qty").value = "";
    document.getElementById("jm-in-ket").value = "";
    jmFormItemBerubah();
    jmGulirKeBar_(bar);
  }, periksaSimpan, labelAntrean);
}

function jmFormHapus() {
  if (!JM_BOLEH_TULIS || !JM_EDIT_ID) return;
  const b = jmBarDariId_(JM_EDIT_ID);
  const label = b ? (b.tahap + (b.namaLine ? " " + b.namaLine : "") + " " + jmTanggalPendek_(b.mulai) + "\u2013" + jmTanggalPendek_(b.selesai)) : JM_EDIT_ID;
  if (!window.confirm("Hapus jadwal " + label + "?")) return;
  jmFormSibuk_(true);
  jmFormPesan_("Menghapus...");
  const id = JM_EDIT_ID;
  const periksaHapus = function (baru) {
    return (baru.bar || []).some(function (b) { return b.id === id; }) ? "" : "Jadwal dihapus.";
  };
  jmKirim_("hapusJadwalManual", { id: id }, function () {
    JM_DATA.bar = (JM_DATA.bar || []).filter(function (x) { return x.id !== id; });
    jmSinkronItems_();
    JM_EDIT_ID = "";
    jmFormModeTampil_();
    jmIsiFilter_();
    jmRender();
    jmFormPesan_("Jadwal dihapus.");
    jmFormItemBerubah();
  }, periksaHapus, "hapus " + label);
}

/**
 * v217. Satu pintu untuk semua permintaan yang MENGUBAH data, supaya pesan
 * kegagalannya jujur.
 *
 * Versi sebelumnya memakai satu `.catch()` di ujung rantai. Masalahnya,
 * `.catch()` juga menangkap error yang terjadi SESUDAH server berhasil
 * menyimpan (saat memperbarui tampilan) -- dan pesannya berbunyi "Gagal
 * menghubungi server". Orang lalu menekan Simpan lagi, dan barisnya
 * bertambah. Persis itu yang terjadi 1 Sep 2026: tiga klik, tiga baris.
 *
 * Sekarang dibedakan tiga keadaan:
 *   1. Server menjawab "tidak boleh/tidak sah"  -> tampilkan alasannya
 *   2. Server berhasil, tampilan gagal diperbarui -> katakan SUDAH tersimpan,
 *      lalu muat ulang datanya
 *   3. Jawaban tidak sampai / tidak terbaca      -> katakan hasilnya TIDAK
 *      DIKETAHUI dan minta Muat ulang, JANGAN menyuruh mencoba lagi
 */
function jmKirim_(action, muatan, saatBerhasil, periksa, label) {
  const badan = Object.assign({ idToken: JM_ID_TOKEN, action: action }, muatan || {});
  fetch(JM_API_URL, { method: "POST", body: JSON.stringify(badan) })
    .then(function (r) { return r.text(); })
    .then(function (teks) {
      let res;
      try {
        res = JSON.parse(teks);
      } catch (eParse) {
        // Bukan JSON -> hampir selalu halaman HTML dari Google (sesi habis,
        // izin, atau deployment lama). Potongan awalnya ikut ditampilkan
        // supaya bisa dikenali tanpa membuka alat pengembang.
        throw new Error("jawaban server tidak terbaca: " + String(teks).replace(/<[^>]*>/g, " ").trim().slice(0, 90));
      }
      jmFormSibuk_(false);
      if (!res || !res.success) {
        jmFormPesan_((res && res.error) || "Permintaan ditolak server.", true);
        return;
      }
      // ---- server SUDAH mengerjakan. Kegagalan di bawah ini bukan soal server.
      try {
        saatBerhasil(res);
      } catch (eUi) {
        jmFormPesan_("Tersimpan di server, tapi tampilan gagal diperbarui. Memuat ulang...", false);
        JM_EDIT_ID = "";
        jmFormModeTampil_();
        jmMuatData_(jmTerapkanData_).catch(function () {});   // v289 (AUDIT FE-11)
      }
    })
    .catch(function (e) {
      // v217.1: JAWABAN TIDAK SAMPAI -> JANGAN MENYERAH, PERIKSA.
      //
      // "Failed to fetch" dari Apps Script hampir selalu berarti permintaan
      // SUDAH dikerjakan tapi jawabannya hilang di jalan (1 Sep 2026: tiga
      // klik, tiga baris, tiga kali "gagal"). Kalau halaman cuma bilang
      // "tidak diketahui", orang tetap harus menebak. Jadi halaman membaca
      // ulang data dari server -- jalur baca terbukti sampai -- lalu melihat
      // sendiri apakah perubahannya sudah ada. Yang dilaporkan ke orang
      // adalah KENYATAAN di sheet, bukan nasib satu paket HTTP.
      const sebab = (e && e.message) ? e.message : "sambungan terputus";
      if (typeof periksa !== "function") {
        jmFormSibuk_(false);
        jmFormPesan_("Hasilnya TIDAK DIKETAHUI (" + sebab + "). Klik Muat ulang untuk memeriksa.", true);
        return;
      }
      // v219: tidak lagi "jawaban tidak sampai" dengan huruf besar. Ini
      // kejadian biasa (lihat catatan v219 di simpro-global.js), dan orang
      // tidak perlu tahu mekanismenya -- cukup tahu hasil akhirnya benar.
      jmFormPesan_("Menyimpan... memastikan ke sheet.");
      if (window.console && console.info) console.info("[jadwal] jawaban simpan tidak terbaca (" + sebab + "); memastikan lewat baca ulang.");
      const genPeriksa = ++JM_GEN_DATA;   // v289 (AUDIT FE-11)
      jmAmbilData_()
        .then(function (data) {
          jmFormSibuk_(false);
          // jawaban yang lebih baru sudah digambar -> jangan ditimpa; periksa memakai yang terbaru
          if (genPeriksa === JM_GEN_DATA) jmTerapkanData_(data); else data = JM_DATA || data;
          const hasil = periksa(data);
          if (hasil) {
            JM_EDIT_ID = "";
            jmFormModeTampil_();
            jmFormPesan_(hasil);
            document.getElementById("jm-in-qty").value = "";
            document.getElementById("jm-in-ket").value = "";
            jmFormItemBerubah();
          } else {
            jmFormPesan_("TIDAK tersimpan (dipastikan dengan membaca ulang sheet). Sebab: " + sebab +
              ". Coba Simpan sekali lagi; kalau berulang, kirim pesan ini ke admin.", true);
          }
        })
        .catch(function () {
          // v226: benar-benar tanpa sambungan -> masuk kotak keluar.
          jmFormSibuk_(false);
          JM_EDIT_ID = ""; jmFormModeTampil_();
          jmAntreanTambah_(action, muatan, label);
          jmFormPesan_("Tidak ada sambungan. Disimpan di antrean HP ini dan akan dikirim otomatis saat sinyal kembali.");
          document.getElementById("jm-in-qty").value = ""; document.getElementById("jm-in-ket").value = "";
          jmFormItemBerubah();
        });
    });
}

/** items (yang punya bar) diturunkan dari bar + itemAktif -- sama dengan cara backend menyusunnya. */
function jmSinkronItems_() {
  const peta = {};
  (JM_DATA.itemAktif || []).concat(JM_DATA.items || []).forEach(function (it) { peta[it.kunci] = it; });
  const dipakai = {};
  (JM_DATA.bar || []).forEach(function (b) { dipakai[b.item] = true; });
  JM_DATA.items = Object.keys(dipakai).map(function (k) { return peta[k]; }).filter(Boolean);
}

/** Geser jendela kalau bar yang baru disimpan berada di luar tampilan. */
function jmGulirKeBar_(bar) {
  const kolom = jmKolom_();
  const awal = kolom[0].iso, akhir = kolom[kolom.length - 1].iso;
  if (bar.mulai >= awal && bar.mulai <= akhir) return;
  JM_LIHAT.mulai = jmSenin_(jmTambahHari_(jmDariIso_(bar.mulai), -7));
  JM_SUDAH_GULIR_AWAL = false;   // v289 (AUDIT FE-7): jendela pindah ke bar baru -> gulir awal
  jmSimpanLihat_();
  jmRender();
}

function jmKelasSel_(k, hariIni, deadline) {
  const kelas = ["jm-sel"];
  if (k.hari === 0) kelas.push("jm-awal-minggu");
  if (k.iso === hariIni) kelas.push("jm-hari-ini");
  if (deadline && k.iso === deadline) kelas.push("jm-deadline");
  return kelas.join(" ");
}

function jmTanggalPendek_(iso) {
  const d = jmDariIso_(iso);
  return d.getDate() + " " + JM_BULAN[d.getMonth()];
}

function jmRenderInfo_(jumlahItem, jumlahBaris, judul, satuan) {
  const el = document.getElementById("jm-rentang");
  if (!el || !JM_LIHAT.mulai) return;
  JM_DEVIASI_TERAKHIR = jumlahItem ? jmDaftarDeviasi_(JM_DATA.hariIni, JM_GRUP_TERAKHIR) : [];   // v265; v291: grup dioper
  const a = JM_LIHAT.mulai, z = jmTambahHari_(a, JM_LIHAT.minggu * 7 - 2);
  // v278: mode harian mengirim judulnya sendiri (nama hari + tanggal) dan satuan "pekerjaan"
  el.innerHTML = (judul || (jmTanggalPendek_(jmIso_(a)) + " \u2013 " + jmTanggalPendek_(jmIso_(z)) + " " + z.getFullYear())) +
    (jumlahItem || JM_SEMBUNYI_TERAKHIR.length
      ? ' <span class="jm-rentang-sub">' + jumlahItem + ' item &#183; ' + jumlahBaris + ' ' + (satuan || 'baris') +
        (JM_SEMBUNYI_TERAKHIR.length
          ? ' &#183; <button type="button" class="jm-rentang-sembunyi" onclick="jmBukaPanelSembunyi_(event)" title="Lihat & pulihkan item yang disembunyikan">' +
            JM_SEMBUNYI_TERAKHIR.length + ' disembunyikan</button>'
          : '') +
        (JM_DEVIASI_TERAKHIR.length
          ? ' &#183; <button type="button" class="jm-rentang-deviasi" id="jm-pil-deviasi" onclick="jmBukaPanelDeviasi_(event)" title="Rencana yang menyimpang dari laporan harian -- klik untuk daftarnya">' +
            JM_DEVIASI_TERAKHIR.length + ' deviasi</button>'
          : '') + '</span>'
      : '');
  const pd = document.getElementById("jm-panel-deviasi");
  if (pd && !pd.classList.contains("hidden")) jmIsiPanelDeviasi_(pd);   // panel terbuka ikut segar
  // v276: pil beban line -- dipasang sesudah innerHTML supaya tidak mengganggu
  // susunan pil yang ada; hanya tampil kalau ada line berkapasitas.
  JM_BEBAN_TERAKHIR = jmBebanLine_();
  if (JM_BEBAN_TERAKHIR) {
    let sub = el.querySelector(".jm-rentang-sub");
    if (!sub) { sub = document.createElement("span"); sub.className = "jm-rentang-sub"; el.appendChild(sub); }
    const n = JM_BEBAN_TERAKHIR.lebih;
    sub.insertAdjacentHTML("beforeend", (sub.innerHTML.trim() ? ' &#183; ' : '') +
      '<button type="button" class="jm-rentang-beban' + (n ? ' jm-rentang-beban-lebih' : '') + '" id="jm-pil-beban" onclick="jmBukaPanelBeban_(event)" ' +
      'title="Beban Sewing per line per minggu dibanding kapasitas -- klik untuk tabelnya">' +
      (n ? n + ' kelebihan beban' : 'beban line') + '</button>');
    const pb = document.getElementById("jm-panel-beban");
    if (pb && !pb.classList.contains("hidden")) jmIsiPanelBeban_(pb);
  }
}

/* v276 -- BEBAN LINE per minggu vs KAPASITAS.
   Diagnosa 5 Sep 2026: Total Output laporan harian menghitung PROSES, bukan
   baju jadi (Kalasan 544 pcs/orang/hari), jadi kapasitas TIDAK diturunkan
   dari laporan. Sumbernya kolom "Kapasitas (pcs/hari)" di SD Master Line
   (baju jadi/hari kerja, diisi tangan; v275 gs), dikirim sebagai
   lines[].kapasitas -- 0/kosong = line itu tidak dibandingkan, dan kalau
   tidak ada satu pun line berkapasitas, fitur ini diam (tanpa pil).
   Beban = qty bar Sewing tersebar rata per hari kerja (Senin-Sabtu) yang
   jatuh di minggu itu. Qty Rencana kosong -> cadangan qty PO item dibagi
   jumlah bar Sewing item itu, ditandai *. Kapasitas seminggu = pcs/hari x 6.
   Semua bar dihitung (bukan hanya yang lolos filter) kecuali item batal:
   beban line adalah fakta fisik, bukan tampilan. */
let JM_BEBAN_TERAKHIR = null;
function jmBebanLine_() {
  if (!JM_DATA || !JM_LIHAT.mulai) return null;
  const lines = (JM_DATA.lines || []).filter(function (l) { return Number(l.kapasitas) > 0; });
  if (!lines.length) return null;
  const itemPeta = {};
  (JM_DATA.items || []).forEach(function (it) { itemPeta[it.kunci] = it; });
  const sew = (JM_DATA.bar || []).filter(function (b) {
    return b.tahap === "Sewing" && b.line && b.mulai && b.selesai && jmKeadaan_(itemPeta[b.item] || {}) !== "batal";
  });
  // v288 (AUDIT FE-3): cadangan qty = SISA qty PO (qtyPo - jumlah qty bar Sewing
  // yang sudah terisi, rumus jmSisaQtySewing_ yang dipakai form) dibagi rata ke
  // bar yang qty-nya kosong. Dulu qtyPo / SEMUA bar: PO 1.000, Line 1 diisi 800,
  // Line 2 kosong -> Line 2 dapat 500, total beban 1.300 untuk PO 1.000.
  const nKosong = {};
  sew.forEach(function (b) { if (!(Number(b.qty) || 0)) nKosong[b.item] = (nKosong[b.item] || 0) + 1; });
  const minggu = [];
  const senin = jmSenin_(JM_LIHAT.mulai);
  for (let m = 0; m < JM_LIHAT.minggu; m++) minggu.push(jmIso_(jmTambahHari_(senin, 7 * m)));
  const hk = function (a, z) { return a > z ? 0 : jmHariKerjaAntara_(a, jmIso_(jmTambahHari_(jmDariIso_(z), 1))); };   // inklusif
  const per = {};   // idLine -> minggu -> {pcs, cad, rinci:[]}
  sew.forEach(function (b) {
    let qty = Number(b.qty) || 0, cad = false;
    if (!qty) { const sisa = jmSisaQtySewing_(b.item); if (sisa > 0 && nKosong[b.item]) { qty = sisa / nKosong[b.item]; cad = true; } }
    const total = hk(b.mulai, b.selesai);
    if (!qty || !total) return;
    minggu.forEach(function (mg) {
      const z = jmIso_(jmTambahHari_(jmDariIso_(mg), 5));
      const n = hk(b.mulai > mg ? b.mulai : mg, b.selesai < z ? b.selesai : z);
      if (!n) return;
      const pl = (per[b.line] = per[b.line] || {});
      const c = (pl[mg] = pl[mg] || { pcs: 0, cad: false, rinci: [] });
      const pcs = qty / total * n;
      c.pcs += pcs; if (cad) c.cad = true;
      c.rinci.push((itemPeta[b.item] ? jmNamaItem_(itemPeta[b.item]) : b.item) + ": " + Math.round(pcs) + (cad ? "*" : ""));
    });
  });
  let lebih = 0;
  const baris = (JM_DATA.lines || []).filter(function (l) { return Number(l.kapasitas) > 0 || per[l.idLine]; }).map(function (l) {
    const kap = Number(l.kapasitas) > 0 ? Number(l.kapasitas) * 6 : 0;
    const sel = minggu.map(function (mg) {
      const c = per[l.idLine] && per[l.idLine][mg];
      const pcs = c ? Math.round(c.pcs) : 0;
      const over = !!(kap && pcs > kap);
      if (over) lebih++;
      return { pcs: pcs, kap: kap, lebih: over, cad: !!(c && c.cad), rinci: c ? c.rinci : [] };
    });
    return { idLine: l.idLine, namaLine: l.namaLine || l.idLine, kap: kap, sel: sel };
  });
  return { minggu: minggu, baris: baris, lebih: lebih };
}
function jmPanelBeban_() {
  let p = document.getElementById("jm-panel-beban");
  if (p) return p;
  p = document.createElement("div");
  p.id = "jm-panel-beban"; p.className = "jm-panel-sembunyi jm-panel-beban hidden";
  document.body.appendChild(p);
  document.addEventListener("click", function (ev) {
    if (p.classList.contains("hidden")) return;
    if (p.contains(ev.target) || (ev.target.closest && ev.target.closest("#jm-pil-beban"))) return;
    jmTutupPanelBeban_();
  });
  return p;
}
function jmIsiPanelBeban_(p) {
  const d = JM_BEBAN_TERAKHIR || jmBebanLine_();
  if (!d) { p.innerHTML = ""; return; }
  let html = '<div class="jm-panel-kepala"><b>Beban Sewing per line per minggu</b>' +
    '<span class="jm-panel-sub">rencana / kapasitas (baju jadi \u00d7 6 hari)</span></div>' +
    '<div class="jm-panel-daftar jm-beban-gulir"><table class="jm-beban"><thead><tr><th>Line</th>' +
    d.minggu.map(function (mg) { return '<th>' + jmEsc_(jmTanggalPendek_(mg)) + '</th>'; }).join("") + '</tr></thead><tbody>';
  d.baris.forEach(function (r) {
    html += '<tr><th>' + jmEsc_(r.namaLine) + '</th>' + r.sel.map(function (c) {
      if (!c.pcs) return '<td class="jm-beban-kosong">' + (c.kap ? '\u2013/' + c.kap : '\u2013') + '</td>';
      return '<td class="' + (c.lebih ? 'jm-beban-lebih' : '') + '" title="' + jmEsc_(c.rinci.join("\n")) + '">' +
        c.pcs + '/' + (c.kap || '\u2013') + (c.cad ? '<span class="jm-beban-cad">*</span>' : '') + '</td>';
    }).join("") + '</tr>';
  });
  html += '</tbody></table></div><div class="jm-beban-kaki">' + (d.lebih ? d.lebih + ' minggu-line melebihi kapasitas. ' : '') +
    '* qty cadangan = sisa qty PO (dikurangi bar Sewing yang sudah ber-qty) dibagi rata ke bar yang Qty Rencana-nya kosong. Line tanpa kapasitas ditampilkan tanpa pembanding.</div>';
  p.innerHTML = html;
}
function jmBukaPanelBeban_(ev) {
  const p = jmPanelBeban_();
  if (!p.classList.contains("hidden")) { jmTutupPanelBeban_(); return; }
  jmTutupMenuItem_(); jmTutupPanelSembunyi_(); jmTutupPanelPilih_(); jmTutupPanelDeviasi_();
  jmIsiPanelBeban_(p);
  p.classList.remove("hidden");
  const pil = (ev && ev.currentTarget) || document.getElementById("jm-pil-beban");
  const r = pil ? pil.getBoundingClientRect() : { left: 8, bottom: 8 };
  const lebar = p.offsetWidth || 360, tinggi = p.offsetHeight || 240;
  p.style.left = Math.max(8, Math.min(r.left, window.innerWidth - lebar - 8)) + "px";
  p.style.top = Math.max(8, Math.min(r.bottom + 6, window.innerHeight - tinggi - 8)) + "px";
}
function jmTutupPanelBeban_() {
  const p = document.getElementById("jm-panel-beban");
  if (p) p.classList.add("hidden");
}

/* v291 (AUDIT FE-15) -- PANEL RINCIAN BAR untuk peran baca-saya / layar sentuh.
   Isinya = apa yang selama ini hanya ada di title= sel (rentang, qty, keterangan,
   laporan harian, jeda) + identitas item. Kerangka panel yang sama dengan
   panel beban; tertutup oleh klik di luar / Escape. */
function jmPanelBar_() {
  let p = document.getElementById("jm-panel-bar");
  if (p) return p;
  p = document.createElement("div");
  p.id = "jm-panel-bar"; p.className = "jm-panel-sembunyi jm-panel-bar hidden";
  document.body.appendChild(p);
  document.addEventListener("click", function (ev) {
    if (p.classList.contains("hidden")) return;
    if (p.contains(ev.target) || (ev.target.closest && ev.target.closest("td.jm-bar"))) return;
    jmTutupPanelBar_();
  });
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") jmTutupPanelBar_(); });
  return p;
}
function jmBukaPanelBar_(id, td, ev) {
  const b = jmBarDariId_(id);
  if (!b) return;
  const p = jmPanelBar_();
  const it = (JM_DATA.items || []).concat(JM_DATA.itemAktif || []).filter(function (x) { return x && x.kunci === b.item; })[0];
  const judul = (it ? jmNamaItem_(it) : b.item) + " \u00b7 " + b.tahap + (b.namaLine ? " " + b.namaLine : "") + (b.sub ? " " + b.sub : "");
  const baris = [
    jmTanggalPendek_(b.mulai) + " \u2013 " + jmTanggalPendek_(b.selesai) + " (" + jmHariKerjaAntara_(b.mulai, jmIso_(jmTambahHari_(jmDariIso_(b.selesai), 1))) + " hari kerja)",
    it ? (it.namaKlien || it.idKlien || "") + " \u00b7 " + it.po + (it.qtyPo ? " \u00b7 " + Number(it.qtyPo).toLocaleString("id-ID") + " pcs" : "") + (it.deadline ? " \u00b7 deadline " + jmTanggalPendek_(it.deadline) : "") : "",
    b.qty ? "Qty rencana " + Number(b.qty).toLocaleString("id-ID") + " pcs" : "",
    b.keterangan ? "Keterangan: " + b.keterangan : ""
  ].filter(Boolean);
  const tip = td && td.getAttribute ? String(td.getAttribute("title") || "") : "";
  // baris pertama title = nama baris + rentang (sudah di atas); "(klik untuk mengubah)" tidak berlaku untuk peran baca-saja
  const tambahan = tip.split("\n").filter(function (t) { return t && t.indexOf(b.tahap) !== 0 && t.indexOf("klik untuk mengubah") === -1; });
  p.innerHTML = '<div class="jm-panel-kepala"><b>' + jmEsc_(judul) + '</b>' +
    '<button type="button" class="jm-btn jm-btn-kecil jm-panel-tutup" onclick="jmTutupPanelBar_()" aria-label="Tutup">\u00d7</button></div>' +
    '<div class="jm-panel-daftar">' + baris.concat(tambahan).map(function (t) { return '<div class="jm-panel-baris">' + jmEsc_(t) + '</div>'; }).join("") + '</div>';
  p.classList.remove("hidden");
  const r = td && td.getBoundingClientRect ? td.getBoundingClientRect() : { left: 8, bottom: 8 };
  const lebar = p.offsetWidth || 300, tinggi = p.offsetHeight || 160;
  p.style.left = Math.max(8, Math.min(r.left, window.innerWidth - lebar - 8)) + "px";
  p.style.top = Math.max(8, Math.min(r.bottom + 6, window.innerHeight - tinggi - 8)) + "px";
  if (ev && ev.stopPropagation) ev.stopPropagation();
}
function jmTutupPanelBar_() {
  const p = document.getElementById("jm-panel-bar");
  if (p) p.classList.add("hidden");
}

/* v265 -- PANEL DEVIASI melayang (menggantikan blok kuning v264 yang memakan
   sepertiga layar). Dikelompokkan per jenis lalu per item; klik satu baris
   menggulir matriks ke item itu dan menyorotnya. */
const JM_JENIS_DEVIASI = [
  { k: "belum", judul: "belum ada laporan" }, { k: "mandek", judul: "tanpa laporan (mandek)" }, { k: "lewat", judul: "melewati rencana" }
];
function jmPanelDeviasi_() {
  let p = document.getElementById("jm-panel-deviasi");
  if (p) return p;
  p = document.createElement("div");
  p.id = "jm-panel-deviasi"; p.className = "jm-panel-sembunyi jm-panel-deviasi hidden";
  document.body.appendChild(p);
  p.addEventListener("click", function (ev) {
    const b = ev.target.closest && ev.target.closest("[data-lompat]");
    if (b) jmLompatKeItem_(b.getAttribute("data-lompat"));
  });
  document.addEventListener("click", function (ev) {
    if (p.classList.contains("hidden")) return;
    if (p.contains(ev.target) || (ev.target.closest && ev.target.closest("#jm-pil-deviasi"))) return;
    jmTutupPanelDeviasi_();
  });
  return p;
}
function jmIsiPanelDeviasi_(p) {
  const semua = JM_DEVIASI_TERAKHIR || [];
  let html = '<div class="jm-panel-kepala"><b>' + semua.length + ' deviasi rencana vs laporan harian</b>' +
    '<span class="jm-panel-sub">laporan bisa tertinggal sampai 4 jam</span></div><div class="jm-panel-daftar">';
  JM_JENIS_DEVIASI.forEach(function (j) {
    const daftar = semua.filter(function (x) { return x.dev.jenis === j.k; }).sort(function (x, y) { return y.dev.hari - x.dev.hari; });
    if (!daftar.length) return;
    html += '<div class="jm-dev-judul jm-dev-' + j.k + '">' + daftar.length + ' ' + jmEsc_(j.judul) + '</div>';
    const perItem = {}, urut = [];
    daftar.forEach(function (x) {
      if (!perItem[x.item.kunci]) { perItem[x.item.kunci] = { item: x.item, baris: [] }; urut.push(x.item.kunci); }
      perItem[x.item.kunci].baris.push(x);
    });
    urut.forEach(function (k) {
      const it = perItem[k];
      // v286: kelas jenis dipasang pada ITEM, bukan hanya judul -- lihat nisan
      // di simpro-jadwal.css pada .jm-dev-item.jm-dev-*. j.k = belum|mandek|lewat.
      html += '<div class="jm-dev-item jm-dev-' + j.k + '"><div class="jm-dev-nama">' + jmEsc_(jmNamaItem_(it.item)) + '</div>' +
        it.baris.map(function (x) {
          return '<button type="button" class="jm-panel-baris jm-dev-baris" data-lompat="' + jmEsc_(k) + '" title="' + jmEsc_(x.dev.tip) + '">' +
            '<span>' + jmEsc_(x.baris.label + (x.baris.sub ? " " + x.baris.sub : "")) + '</span><b>' + jmEsc_(x.dev.teks) + '</b></button>';
        }).join("") + '</div>';
    });
  });
  p.innerHTML = html + '</div>';
}
function jmBukaPanelDeviasi_(ev) {
  const p = jmPanelDeviasi_();
  if (!p.classList.contains("hidden")) { jmTutupPanelDeviasi_(); return; }
  jmTutupMenuItem_(); jmTutupPanelSembunyi_(); jmTutupPanelPilih_(); jmTutupPanelBeban_();   // v276
  jmIsiPanelDeviasi_(p);
  p.classList.remove("hidden");
  const pil = (ev && ev.currentTarget) || document.getElementById("jm-pil-deviasi");
  const r = pil ? pil.getBoundingClientRect() : { left: 8, bottom: 8 };
  const lebar = p.offsetWidth || 360, tinggi = p.offsetHeight || 240;
  p.style.left = Math.max(8, Math.min(r.left, window.innerWidth - lebar - 8)) + "px";
  p.style.top = Math.max(8, Math.min(r.bottom + 6, window.innerHeight - tinggi - 8)) + "px";
}
function jmTutupPanelDeviasi_() {
  const p = document.getElementById("jm-panel-deviasi");
  if (p) p.classList.add("hidden");
}
/** Gulir matriks ke item dan sorot barisnya sebentar. */
function jmLompatKeItem_(kunci) {
  jmTutupPanelDeviasi_();
  const td = document.querySelector('#jm-matriks td[data-kunci="' + String(kunci).replace(/"/g, '\\"') + '"]');
  if (!td) return;
  const tr = td.parentNode;
  if (td.scrollIntoView) td.scrollIntoView({ block: "center", behavior: "smooth" });
  tr.classList.add("jm-sorot");
  setTimeout(function () { tr.classList.remove("jm-sorot"); }, 2200);
}

// ---------- legenda ----------

function jmRenderLegenda_() {
  const el = document.getElementById("jm-legenda");
  if (!el) return;
  el.innerHTML = Object.keys(JM_KELAS_TAHAP).filter(function (t) { return t !== "Pola & Konsumsi"; }).map(function (t) {
    return '<span class="jm-leg"><span class="jm-swatch jm-t-' + JM_KELAS_TAHAP[t] + '"></span>' + jmEsc_(t) + '</span>';
  }).join("") +
  '<span class="jm-leg"><span class="jm-swatch jm-swatch-dl"></span>deadline PO</span>' +
  '<span class="jm-leg"><span class="jm-swatch jm-swatch-ini"></span>hari ini</span>' +
  // v256: rupa keadaan
  '<span class="jm-leg"><span class="jm-swatch jm-t-sewing jm-bar-rencana"></span>rencana (order request)</span>' +
  '<span class="jm-leg"><span class="jm-swatch jm-t-sewing jm-bar-batal"></span>batal</span>' +
  // v262: realisasi
  '<span class="jm-leg"><span class="jm-swatch jm-swatch-real"></span>hari ada laporan harian (realisasi)</span>' +
  '<span class="jm-leg"><span class="jm-lencana jm-lencana-laporan jm-lencana-kecil">belum ada laporan</span> rencana lewat, laporan nihil</span>';
}

// ---------- mulai ----------

window.addEventListener("load", function () {
  jmRenderLegenda_();
  jmRenderAntrean_();
  // v215: klik sel bar = edit. Delegasi di wadah, bukan onclick per sel --
  // matriks bisa ribuan sel dan dirender ulang tiap geser.
  const wadah = document.getElementById("jm-matriks");
  if (wadah) wadah.addEventListener("click", function (ev) {
    // v246: sel NAMA item (bukan sel bar) membuka menu sembunyikan/fokus.
    const sel = ev.target.closest && ev.target.closest("td[data-kunci]");
    if (sel) { jmBukaMenuItem_(sel.getAttribute("data-kunci"), ev); return; }
    const td = ev.target.closest && ev.target.closest("td.jm-bar[data-id]");
    if (td && td.getAttribute("data-id")) {
      // v291 (AUDIT FE-15): peran baca-saja (dan perangkat sentuh, yang tidak punya
      // title=) tetap bisa melihat isi bar: panel rincian, bukan form edit.
      if (JM_BOLEH_TULIS) jmEdit(td.getAttribute("data-id"));
      else jmBukaPanelBar_(td.getAttribute("data-id"), td, ev);
    }
  });
  // v246: menu tertutup oleh klik di luar / Escape; chip di bilah memulihkan satu item.
  document.addEventListener("click", function (ev) {
    const m = document.getElementById("jm-menu-item");
    if (m && !m.classList.contains("hidden") && !m.contains(ev.target) &&
        !(ev.target.closest && ev.target.closest("td[data-kunci]"))) jmTutupMenuItem_();
    // v247: panel pemulih tertutup oleh klik di luar dirinya dan di luar pil-nya.
    const p = document.getElementById("jm-panel-sembunyi");
    if (p && !p.classList.contains("hidden") && !p.contains(ev.target) &&
        !(ev.target.closest && ev.target.closest(".jm-rentang-sembunyi"))) jmTutupPanelSembunyi_();
    // v254/v255: panel pilih (tahap, klien, line)
    ["tahap", "klien", "line", "keadaan"].forEach(function (j) {
      const pt = document.getElementById("jm-panel-" + j);
      if (pt && !pt.classList.contains("hidden") && !pt.contains(ev.target) &&
          !(ev.target.closest && ev.target.closest("#jm-f-" + j))) pt.classList.add("hidden");
    });
    const chip = ev.target.closest && ev.target.closest(".jm-sembunyi-chip[data-kunci]");
    if (chip) jmTampilkanItem(chip.getAttribute("data-kunci"));
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key !== "Escape") return;
    // v251: bertingkat. Esc pertama menutup apa pun yang melayang (menu item,
    // panel pemulih, modal); kalau tidak ada yang melayang, Esc keluar fokus.
    const mi = document.getElementById("jm-menu-item");
    const ps = document.getElementById("jm-panel-sembunyi");
    const pt = ["tahap", "klien", "line", "keadaan"].map(function (j) { return document.getElementById("jm-panel-" + j); })
      .filter(function (p) { return p && !p.classList.contains("hidden"); })[0];
    const pit = document.getElementById("jm-panel-item");   // v267: paling atas
    if (pit && !pit.classList.contains("hidden")) { jmTutupPanelItem_(); return; }
    const mr = document.getElementById("jm-modal-rencana");   // v257
    if (mr && !mr.classList.contains("hidden")) { jmTutupRencana_(); return; }
    const pdv = document.getElementById("jm-panel-deviasi");   // v265
    if (pdv && !pdv.classList.contains("hidden")) { jmTutupPanelDeviasi_(); return; }
    const pbb = document.getElementById("jm-panel-beban");   // v276
    if (pbb && !pbb.classList.contains("hidden")) { jmTutupPanelBeban_(); return; }
    const mf = document.getElementById("jm-modal-filter");   // v268: panel centang dulu, lalu modalnya
    if (mf && !mf.classList.contains("hidden")) { if (pt) jmTutupPanelPilih_(); else jmToggleLaci(false); return; }
    const m = document.getElementById("jm-modal");
    const adaMelayang = (mi && !mi.classList.contains("hidden")) ||
      (ps && !ps.classList.contains("hidden")) || !!pt || (m && !m.classList.contains("hidden"));
    jmTutupMenuItem_(); jmTutupPanelSembunyi_(); jmTutupPanelPilih_();
    if (m && !m.classList.contains("hidden")) jmTutupForm();
    if (!adaMelayang && JM_FOKUS) jmFokus(false);
  });
  const sesi = jmBacaSesi_();
  if (sesi) { JM_ID_TOKEN = sesi; jmMulai(); return; }
  if (typeof google === "undefined" || !google.accounts) { jmShow("jm-login-box"); return; }
  google.accounts.id.initialize({ client_id: JM_OAUTH_CLIENT_ID, callback: jmHandleGoogleLogin });
  const t = document.getElementById("jm-google-btn");
  if (t) google.accounts.id.renderButton(t, { theme: "outline", size: "large", width: 260 });
  jmShow("jm-login-box");
});
