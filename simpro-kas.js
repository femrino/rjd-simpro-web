/**
 * ============================================================
 * SIMPRO -- simpro-kas  (v225)
 * ============================================================
 * BUKU KAS & BANK (kas.html) -- tahap 1 sistem keuangan.
 *
 * Halaman ini hanya MENCATAT dan MENAMPILKAN; semua aturan (kategori sah,
 * bulan tertutup, siapa boleh apa) ada di keuangan-kas.gs. Kas masuk dari
 * klien tidak diketik di sini -- dibaca backend dari SD Pelunasan.
 *
 * Bagian: saldo per akun -> form catat -> buku kas bulan -> arus kas 6 bulan
 * -> rekonsiliasi & tutup bulan (finance).
 *
 * DIMUAT DI : kas.html. URUTAN: simpro-global.js WAJIB lebih dulu.
 * JANGAN diunggah ke Apps Script. Ini kode BROWSER, bukan server.
 */

const KS_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const KS_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";

let KS_ID_TOKEN = null;
let KS_DATA = null;
let KS_BULAN = null;          // "yyyy-MM" yang sedang dilihat
let KS_BUKTI = null;          // { base64, mime, nama } foto yang siap dikirim
let KS_SIBUK = false;
// @K14: mode koreksi. Berisi {id, bukti, tanggal} baris yang sedang dikoreksi; null = form
// biasa. `let` tingkat atas, BUKAN window.* -- lihat aturan PF-1b di CLAUDE.md.
let KS_KOREKSI = null;
// @K14b: foto yang dipilih di panel pensil (sudah diperkecil). Direset tiap panel dibuka.
let KS_UBAH_FOTO = null;
// @K15: keadaan filter buku kas. `bulan` mencatat bulan yang rentang tanggalnya dipasang,
// supaya rentang itu dibuang saat bulan berganti (ia terikat bulan yang dibuka).
let KS_SARING = { q: "", arah: "", akun: "", kat: "", dari: "", sampai: "", sembunyi: false, bulan: null };

const KS_BULAN_NAMA = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const KS_BULAN_PENDEK = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

// ---------- util ----------
function ksEsc_(s) {
  return (typeof rjdEscapeHtml_ === "function") ? rjdEscapeHtml_(s)
    : String(s === null || s === undefined ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
/**
 * @K16 (v360): rupiah DENGAN sen. Sampai v359 tiga lapis membulatkan ke rupiah utuh, dan
 * parsernya membuang koma -- "12,34" terkirim sebagai 1234 tanpa peringatan. Sen dibutuhkan
 * karena saldo rekening bank bersen; tanpa itu selisih rekonsiliasi tidak pernah 0.
 * Server @385 menyimpan 2 desimal (ksRp_ / ksBulat2_).
 *
 * Tiga fungsi, satu format: ksRp untuk TAMPILAN ("1.234,56"; bilangan bulat tanpa ",00"),
 * ksParseRp_ untuk MEMBACA ketikan format Indonesia (titik = ribuan, koma = desimal),
 * ksRpIsian_ untuk MENGISI kotak dari angka ("1234,56" -- tanpa titik ribuan, karena
 * parser membuang titik). Menaruh String(12.34) ke kotak = "12.34" = terbaca 1234.
 */
function ksRp(n) {
  n = Math.round((Number(n) || 0) * 100) / 100;
  const sen = Math.abs(n) % 1 !== 0;
  return (n < 0 ? "\u2212" : "") + Math.abs(n).toLocaleString("id-ID", { minimumFractionDigits: sen ? 2 : 0, maximumFractionDigits: 2 });
}
/** v449: rupiah BULAT untuk angka RINGKASAN (kartu saldo, ubin KPI) -- dibulatkan ke rupiah terdekat, tanpa sen. Tabel & isian tetap ksRp. */
function ksRpBulat_(n) { return ksRp(Math.round(Number(n) || 0)); }
/**
 * @K17 WK-1/2/6 (v361): tata bahasa KETAT -- bentuk yang tidak dikenal DITOLAK (NaN), bukan
 * ditebak. Parser v360 membuang titik selalu dan membulatkan sen berlebih, jadi tiga ketikan
 * wajar berubah nilai TANPA pesan: "12.50" (keypad HP ber-locale English cuma punya titik)
 * -> Rp 1.250; "12,345" (keypad locale Indonesia cuma punya koma) -> Rp 12,35; dan "\u2212500"
 * -- tanda minus yang dihasilkan ksRp SENDIRI -- -> +500. Yang diterima sekarang:
 *   a. desimal-titik yang tidak mungkin ribuan: satu titik, 1-2 digit di akhir  ("12.5", "1234.56")
 *   b. bentuk Indonesia: ribuan bertitik (opsional), sen koma 1-2 digit, atau ",-"  ("2.769.500,50")
 * Pemanggil WAJIB memeriksa isNaN dan menampilkan ksGalatRp_ -- NaN yang diteruskan ke JSON
 * menjadi null dan server membacanya 0.
 */
function ksParseRp_(v) {
  let t = String(v === null || v === undefined ? "" : v).trim().replace(/\u2212/g, "-").replace(/^Rp\s*/i, "").replace(/\s+/g, "");
  if (t === "") return 0;
  if (/^-?\d+\.\d{1,2}$/.test(t)) return Math.round(Number(t) * 100) / 100;
  if (!/^-?(\d{1,3}(\.\d{3})*|\d+)(,\d{1,2}|,-)?$/.test(t)) return NaN;
  const neg = t.charAt(0) === "-"; if (neg) t = t.slice(1);
  const bagian = t.replace(/,-$/, "").split(","), utuh = bagian[0].replace(/\./g, ""), sen = (bagian[1] || "").padEnd(2, "0");
  const n = Number(utuh) + Number(sen) / 100;
  return Math.round((neg ? -n : n) * 100) / 100;
}
/** Pesan untuk ketikan yang ditolak ksParseRp_ -- menyebut ketikannya dan bentuk yang benar. */
function ksGalatRp_(ketikan) {
  const k = String(ketikan === null || ketikan === undefined ? "" : ketikan).trim();
  if (/,\d{3,}$/.test(k)) return "Sen hanya 2 digit. Untuk ribuan pakai titik: 12.345 (yang diketik: '" + k + "').";
  return "Jumlah '" + k + "' tidak terbaca. Titik untuk ribuan, koma untuk sen: 2.769.500,50";
}
function ksRpIsian_(n) { n = Math.round((Number(n) || 0) * 100) / 100; return String(n).replace(".", ","); }
/** Akhir bulan "yyyy-MM" -> "yyyy-MM-dd". Hari 0 bulan berikutnya = hari terakhir bulan ini. */
function ksAkhirBulan_(b) {
  const y = Number(b.slice(0, 4)), m = Number(b.slice(5, 7));
  const d = new Date(y, m, 0);
  return b + "-" + String(d.getDate()).padStart(2, "0");
}
function ksTgl(iso) { if (!iso) return ""; const p = iso.split("-"); return Number(p[2]) + " " + KS_BULAN_PENDEK[Number(p[1]) - 1]; }
function ksNamaBulan(b) { const p = b.split("-"); return KS_BULAN_NAMA[Number(p[1]) - 1] + " " + p[0]; }
function ksGeserBulan(b, n) { const y = Number(b.slice(0, 4)), m = Number(b.slice(5, 7)) - 1 + n; const d = new Date(y, m, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); }
/**
 * @K19 SEGMEN ARSIP (gs >= @391). Buku kas punya DUA segmen yang berdiri sendiri:
 *   [tanggalArsip .. tanggalMulai)  = ARSIP  -- Jun-Agu 2026, diisi ulang dari rekening koran
 *   [tanggalMulai .. seterusnya)    = HIDUP  -- yang berjalan tiap hari
 * Saldonya TIDAK menyambung sampai lihatSambunganArsipKas() menyatakan sama. Halaman harus mengatakan itu:
 * tanpa penjelasan, orang melihat Agustus Rp 47 jt dan September Rp 7 jt lalu menyimpulkan sistemnya rusak.
 * Server tetap penjaga sebenarnya (batas arsip, finance-only, bulan tertutup); yang di sini mencegah salah ketik.
 */
function ksArsip_() { return !!(KS_DATA && KS_DATA.arsip); }
/** Saldo yang BENAR untuk bulan yang sedang dibuka: di segmen arsip = saldo akhir bulan itu (dari arusKas), bukan saldo hari ini. */
function ksSaldoBulan_() {
  if (!ksArsip_()) return KS_DATA.saldo || {};
  const b = (KS_DATA.arusKas || []).filter(function (x) { return x.bulan === KS_BULAN; })[0];
  return (b && b.perAkunAkhir) || {};
}

function ksShow(id) {
  ["ks-login-box", "ks-loading", "ks-isi"].forEach(function (x) { const el = document.getElementById(x); if (el) el.classList.add("hidden"); });
  const t = document.getElementById(id); if (t) t.classList.remove("hidden");
  if (id !== "ks-isi") { ksCatatTutup_(); ksFotoTutup_(); }   // form melayang dan foto bukti ada di luar #ks-isi: sesudah Keluar keduanya tidak boleh tertinggal di atas layar masuk
}
function ksNamaAkun(kode) {
  const a = (KS_DATA && KS_DATA.akun || []).filter(function (x) { return x.kode === kode; })[0];
  return a ? a.nama : kode;
}

// ---------- sesi (pola sama dengan jadwal/upah) ----------
function ksBacaSesi_() {
  try { const raw = localStorage.getItem("db_session"); if (!raw) return null; const d = JSON.parse(raw); if (!d.exp || d.exp * 1000 <= Date.now()) return null; return d.token; } catch (e) { return null; }
}
function ksSimpanSesi_(token) {
  try { const p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); localStorage.setItem("db_session", JSON.stringify({ token: token, exp: p.exp })); } catch (e) { /* private mode */ }
}
function ksHandleGoogleLogin(response) { KS_ID_TOKEN = response.credential; ksSimpanSesi_(response.credential); ksMulai(); }
function ksLogout() {
  KS_ID_TOKEN = null; KS_MUAT_URUT++; try { localStorage.removeItem("db_session"); } catch (e) { /* private mode */ }   // urut naik: jawaban getKas yang masih di jalan dibuang, tidak membuka buku kas lagi di layar masuk
  if (typeof google !== "undefined" && google.accounts) google.accounts.id.disableAutoSelect();
  const b = document.getElementById("ks-nav-logout"); if (b) b.classList.add("hidden");
  ksShow("ks-login-box");
}
function ksMulai() { if (typeof rjdJagaHalaman === "function") rjdJagaHalaman(KS_ID_TOKEN, KS_API_URL, ksMulaiIsi_); else ksMulaiIsi_(); }
function ksMulaiIsi_() {
  const b = document.getElementById("ks-nav-logout"); if (b) b.classList.remove("hidden");
  ksShow("ks-loading"); ksMuatPertama_();
}

// ---------- API ----------
function ksKirim_(action, muatan) {
  // v406: aksi apa pun selain get* bisa mengubah buku -> ingatan per bulan dibuang SEBELUM dikirim (lihat KS_INGATAN).
  if (!/^get/.test(String(action || ""))) { KS_INGATAN = {}; KS_INGATAN_GEN++; }
  return fetch(KS_API_URL, { method: "POST", body: JSON.stringify(Object.assign({ idToken: KS_ID_TOKEN, action: action }, muatan || {})) })
    .then(function (r) { return r.text(); })
    .then(function (teks) {
      let d; try { d = JSON.parse(teks); } catch (e) { throw new Error("jawaban server tidak terbaca: " + String(teks).replace(/<[^>]*>/g, " ").trim().slice(0, 80)); }
      // v443: penolakan server DITANDAI (.server) -- dibedakan dari jaringan putus & jawaban tak terbaca, yang keadaannya tidak
      // diketahui. Pemakainya ksBeliKirim_: hanya yang bertanda ini yang boleh melepas kunci kiriman (pola crKirim_).
      if (!d || !d.success) { const g = new Error((d && d.error) || "Permintaan ditolak server."); g.server = true; if (d && d.tanya) g.tanya = true; throw g; }   // tanya: boleh diteruskan kalau orangnya menjawab ya
      return d;
    });
}
/* v228 -- SNAPSHOT LOKAL (Tipe B), khusus buku kas.
   Uang menuntut kehati-hatian lebih daripada daftar produksi: snapshot di sini
   HANYA dipakai oleh pemuatan pertama halaman (ksMulaiIsi_), TIDAK PERNAH oleh
   ksMuat() yang dipanggil ulang sesudah menyimpan transaksi, membatalkan, atau
   menutup bulan. Menampilkan saldo lama sesaat sesudah orang mencatat uang
   keluar adalah cara tercepat membuat orang mencatatnya dua kali.
   Kuncinya memuat BULAN supaya bulan berbeda tidak saling menimpa. */
var KS_SUDAH_SEGAR = false;
/* v229: umur snapshot halaman uang dipendekkan dari 3 hari jadi 1 hari.
   Daftar produksi yang basi cuma bikin orang menyegarkan; saldo kas yang basi
   bisa jadi dasar keputusan. Ubah angka ini ke 8 * 60 kalau ingin snapshot
   selalu mati semalam. */
var KS_SNAP_UMUR_MENIT = 24 * 60;
/* Waktu snapshot yang SEDANG ditampilkan -- dipakai bilah versi gagal. */
var KS_SNAP_WAKTU = null;

function ksMuatPertama_() {
  // v229r2: bulan yang DIMINTA dicatat SEBELUM snapshot menyentuh KS_BULAN.
  // Tanpa ini, membuka halaman tanggal 1 sesudah terakhir dipakai bulan lalu
  // akan meminta BULAN LALU ke server -- diam-diam, di halaman uang. `null`
  // berarti "biar server yang pilih bulan berjalan" (lihat ksMuat).
  var bulanDiminta = KS_BULAN || null;

  if (!KS_SUDAH_SEGAR && typeof rjdSnapshotBaca_ === "function") {
    // v229r2: KUNCINYA TETAP, bukan per bulan.
    //
    // v228 menyimpan dengan kunci "kas_<bulan>" (mis. kas_2026-09) tapi
    // MEMBACANYA dengan "kas_" + (KS_BULAN || "kini") -- dan pada pemuatan
    // pertama KS_BULAN masih null, karena bulan berjalan baru diketahui dari
    // jawaban server. Jadi yang dicari selalu "kas_kini", yang tidak pernah
    // ditulis. Snapshot kas TIDAK PERNAH kena sejak v228; halaman ini selalu
    // menunggu satu bolak-balik penuh, dan itulah "Memuat buku kas..." yang
    // tidak kunjung hilang.
    //
    // Kunci per bulan juga tidak ada gunanya: satu-satunya pembaca snapshot
    // adalah pemuatan pertama, dan ksGeser() sengaja tidak memakai snapshot.
    var snap = rjdSnapshotBaca_("kas_terakhir", KS_SNAP_UMUR_MENIT);
    if (snap && snap.data && snap.data.akun) {
      KS_DATA = snap.data; KS_BULAN = snap.data.bulan; KS_SNAP_WAKTU = snap.waktu;
      ksShow("ks-isi"); ksRender(); ksMasukPertama_();
      // v229: bilah ditaruh di #ks-saldo, BUKAN #ks-buku. Penangan galat
      // ksMuat menimpa seluruh isi #ks-buku -- dulu bilahnya ikut terhapus
      // justru saat paling dibutuhkan, sementara kartu saldo di #ks-saldo
      // tetap memajang angka lama tanpa keterangan apa pun.
      if (typeof rjdSnapshotBar_ === "function") rjdSnapshotBar_("ks-saldo", snap.waktu);
    }
  }
  return ksMuat(bulanDiminta);
}

/* @K17 WK-5 (v362) -- DUA cacat di jalur baca-ulang SESUDAH tulis:
   (1) dua transaksi berurutan cepat = dua getKas berlomba, dan jawaban PERTAMA bisa datang
       TERAKHIR lalu menimpa KS_DATA dengan keadaan yang lebih tua. Tiap permintaan diberi nomor
       urut; jawaban yang bukan milik permintaan terbaru DIBUANG (sukses maupun gagal).
   (2) tulis sukses lalu getKas gagal 3x: kartu saldo, arus kas dan rekonsiliasi tetap memajang
       angka SEBELUM transaksi tanpa tanda apa pun (bilah snapshot tidak dipasang karena
       KS_SNAP_WAKTU sudah null sejak pemuatan segar pertama). KS_PRA_TULIS menyala begitu ada
       baca-ulang sesudah tulis dan baru padam oleh pemuatan yang BERHASIL -- bulan mana pun,
       karena jawaban segar mana pun sudah memuat transaksinya.
   Keduanya `let` tingkat atas: BUKAN properti window (lihat PF-1b), dibaca dengan nama polos. */
let KS_MUAT_URUT = 0;
let KS_PRA_TULIS = false;

/* v406 (3 Nov 2026, permintaan Femri, opsi 2): PINDAH PERIODE LEBIH CEPAT.
   Dulu: tombol < > menggeser SATU bulan dan tiap geser mengosongkan seluruh halaman ("Memuat buku kas...") sampai server
   menjawab -- Oktober ke Agustus = 2 kali menunggu, lalu ke November 3 kali lagi, dan selama menunggu tombolnya ikut hilang.
   Sekarang:
   (1) tombol bulan membuka KARTU PILIHAN (ksPasangPilihBulan_; sampai v514 <select> transparan di atas judul): langsung lompat ke
       bulan mana pun, satu kali tunggu;
   (2) saat memuat halaman TIDAK dikosongkan: data lama tetap tampil REDUP (pointer mati) dengan judul bulan tujuan + "Memuat...",
       dan tombol/pemilih tetap hidup -- lompatan berikutnya dihitung dari bulan TUJUAN (KS_BULAN_TUJU), jawaban yang disusul
       dibuang KS_MUAT_URUT seperti biasa;
   (3) INGATAN per bulan (KS_INGATAN): bulan yang pernah dimuat di halaman ini tampil SEKETIKA saat dibuka lagi (paling tua
       KS_INGATAN_MS), bertanda "Memperbarui...", lalu disegarkan dari server di latar. Ingatan DIBUANG SELURUHNYA setiap ada
       aksi selain get* yang dikirim (ksKirim_: catat, koreksi, batal, tutup bulan, rekonsiliasi, opname, ...) -- satu tempat,
       bukan daftar pemanggil -- dan jawaban getKas yang diminta SEBELUM pembuangan tidak boleh mengisinya lagi
       (KS_INGATAN_GEN). Aturannya sama dengan snapshot halaman ini: angka lama tidak pernah tampil sesudah tulis. */
let KS_BULAN_TUJU = null;      // bulan yang sedang dimuat lewat geser/pemilih; null = tidak ada
let KS_INGATAN = {};           // "yyyy-MM" -> { d: jawaban getKas, t: ms diterima, urut: KS_MUAT_URUT permintaannya }
let KS_INGATAN_GEN = 0;        // naik tiap ingatan dibuang; jawaban milik generasi lama tidak disimpan
let KS_DARI_INGATAN = 0;       // > 0 = yang tampil berasal dari ingatan (ms umurnya) dan sedang disegarkan
const KS_INGATAN_MS = 15 * 60000;

function ksBilahPraTulis_(pasang) {
  let bar = document.getElementById("ks-pra-tulis");
  if (!pasang) { if (bar) bar.remove(); return; }
  // Di LUAR #ks-saldo: ksRenderSaldo_ menulis ulang isinya, bilah ini tidak boleh ikut hilang.
  const saldo = document.getElementById("ks-saldo"); if (!saldo || !saldo.parentNode) return;
  if (!bar) { bar = document.createElement("div"); bar.id = "ks-pra-tulis"; bar.className = "ks-pra-tulis"; saldo.parentNode.insertBefore(bar, saldo); }
  // Kalimatnya sengaja TIDAK berkata "sudah tercatat": jalur jawaban-hilang juga lewat sini, dan di
  // sana belum diketahui apakah servernya menulis. Yang pasti cuma: angka di bawah belum disegarkan.
  bar.innerHTML = '<b>Daftar gagal dimuat ulang sesudah perubahan terakhir.</b> Saldo, arus kas dan rekonsiliasi di bawah ini angka dari SEBELUM-nya -- jangan mencatat ulang sebelum memuat ulang. ' +
    '<button id="ks-pra-tulis-muat" class="ks-btn ks-btn-kecil-netral" type="button" onclick="ksMuat(KS_BULAN, { sesudahTulis: true })">Muat ulang</button>';
}

function ksMuat(bulan, opsi) {
  if (!KS_ID_TOKEN) return Promise.resolve();   // Keluar ditekan selagi catatannya dikirim: baca-ulang sesudahnya tidak dijalankan
  const urut = ++KS_MUAT_URUT;
  if (opsi && opsi.sesudahTulis) KS_PRA_TULIS = true;
  // v229r2: `null` EKSPLISIT = jangan pakai KS_BULAN, biar server memilih bulan
  // berjalan. Dibutuhkan karena snapshot sudah mengisi KS_BULAN dengan bulan
  // terakhir yang dilihat, dan itu belum tentu bulan sekarang. Pemanggil lama
  // (ksMuat(), ksMuat(KS_BULAN), ksMuat(ksGeserBulan(...))) tidak berubah.
  const gen = KS_INGATAN_GEN;
  return ksKirim_("getKas", { bulan: (bulan === null ? undefined : (bulan || KS_BULAN || undefined)) })
    .then(function (d) {
      d.diterima = Date.now();   // ikut ke salinan halaman dan ke ingatan per bulan; dipakai ksHariIni_
      // v406: disimpan juga kalau sudah disusul -- jawabannya tetap benar untuk bulannya -- KECUALI ingatan dibuang sesudah dikirim.
      // Jawaban yang lebih TUA (nomor urut lebih kecil) tidak boleh menimpa yang lebih baru untuk bulan yang sama (@K17 WK-5 lomba).
      if (gen === KS_INGATAN_GEN && d && d.bulan && !(KS_INGATAN[d.bulan] && KS_INGATAN[d.bulan].urut > urut)) KS_INGATAN[d.bulan] = { d: d, t: Date.now(), urut: urut };
      if (urut !== KS_MUAT_URUT) return;   // @K17 WK-5: jawaban permintaan yang sudah disusul
      KS_DARI_INGATAN = 0;
      // Buku Kasbon diturunkan dari baris kas: sesudah TULIS ia dibuang SEBELUM ksRender, yang memuatnya lagi kalau tabnya terbuka.
      // Dibuang SESUDAH ksRender = dua getBukuKasbon tiap muatan (terukur jalan165 A3); ganti bulan tidak menyentuhnya (kasbon tak berbulan).
      if (KS_PRA_TULIS) { KS_KB = null; KS_KB_STATUS = ""; KS_KB_URUT++; if (typeof ksEsBasi_ === "function") ksEsBasi_(); }
      // Halaman yang sedang tepat di awal daftar tetap di sana. Bilah arsip dan bilah kabar muncul / hilang di ATAS daftar bersama datanya; Chrome
      // menahan posisi gulirnya sendiri, Safari tidak -- di sana baris pertama bulan barunya tertutup kartu tab.
      const yLama = ksYAwalIsi_(), diAwal = yLama >= 0 && Math.abs((window.scrollY || 0) - yLama) <= 2;
      KS_DATA = d; KS_BULAN = d.bulan; ksShow("ks-isi"); ksRender(); ksMasukPertama_();
      if (typeof ksEsSegar_ === "function") ksEsSegar_();   // sesudah halamannya tampil: buku kas tidak menunggu e-statement
      KS_SUDAH_SEGAR = true; KS_SNAP_WAKTU = null;
      KS_PRA_TULIS = false; ksBilahPraTulis_(false);
      // @K18: tiap pemuatan buku kas yang BERHASIL membuang jurnal yang sedang tampil -- ia diturunkan dari data
      // yang baru saja (mungkin) berubah. Jurnal basi di sebelah saldo segar adalah dua angka yang saling membantah.
      // STATUS ikut dikosongkan: permintaan jurnal yang masih terbang dibuang lewat KS_JURNAL_URUT, dan tanpa ini
      // tombolnya tertinggal "Menyusun jurnal..." + mati SELAMANYA (jawabannya tidak akan pernah diterima). Ketemu jalan112 F.
      KS_JURNAL = null; KS_JURNAL_STATUS = ""; KS_JURNAL_URUT++; ksRenderJurnal_();
      if (typeof rjdSnapshotSimpan_ === "function") rjdSnapshotSimpan_("kas_terakhir", d);
      if (typeof rjdSnapshotBarHapus_ === "function") rjdSnapshotBarHapus_("ks-saldo");
      if (diAwal) window.scrollTo(0, ksYAwalIsi_());   // sesudah SEMUA bilahnya dipasang / dicabut
    })
    .catch(function (e) {
      if (urut !== KS_MUAT_URUT) return;   // @K17 WK-5
      ksShow("ks-isi");
      if (KS_PRA_TULIS) { ksBilahPraTulis_(true); if (typeof ksEsBasi_ === "function") { ksEsBasi_(); if (KS_DATA) ksEsGambar_(); } }
      if (KS_DATA) ksRenderBulan_();   // v406: lepas tanda "Memuat..."/redup; judul kembali ke bulan yang datanya tampil
      if (KS_DARI_INGATAN) {
        // v406: yang tampil isi ingatan bulan ITU -- dipertahankan, dan dikatakan bahwa ia bukan yang terbaru.
        const umur = KS_DARI_INGATAN; KS_DARI_INGATAN = 0;
        if (typeof rjdSnapshotBarGagal_ === "function") rjdSnapshotBarGagal_("ks-saldo", new Date(umur));   // ia menuntut Date (rjdJamPendek_)
        return;
      }
      // v448: galat JARINGAN diterjemahkan (pola kartu stok/biaya/KPI di berkas ini). Dulu "Failed to fetch" mentah tampil ke operator;
      // jalur_gagal Z3 tidak pernah melihatnya karena sengaja menolak dengan Error berpesan Indonesia, jalan163 Z3 memakai TypeError asli.
      const pesanMuat = /Failed to fetch|NetworkError|Load failed/i.test(String((e && e.message) || e))
        ? "Buku kas gagal dimuat: sambungan ke server terputus di tengah jalan. Coba muat ulang halaman."
        : ((e && e.message) || "Gagal memuat.");
      document.getElementById("ks-buku").innerHTML = '<div class="ks-kartu"><p class="ks-galat">' + ksEsc_(pesanMuat) + '</p></div>';
      // v229: kalau yang tampil di atas adalah SALDO TERSIMPAN, katakan begitu.
      // ksRender menulis ulang #ks-saldo, jadi bilahnya dipasang SESUDAH ini.
      if (KS_SNAP_WAKTU && typeof rjdSnapshotBarGagal_ === "function") {
        rjdSnapshotBarGagal_("ks-saldo", KS_SNAP_WAKTU);
      }
    });
}

// ---------- render ----------
function ksRender() {
  if (!KS_TAB) KS_TAB = ksTabAwal_();   // v448: SEBELUM ksRenderKpi_ -- KPI baru dimuat kalau tabnya yang dibuka
  ksRenderSaldo_(); ksRenderForm_(); ksRenderBulan_(); ksPasangSaring_(); ksRenderBuku_(); ksRenderArus_(); ksRenderRekon_(); ksRenderJurnal_(); ksRenderMasterSupplier_(); ksRenderBeli_(); ksRenderStok_(); ksRenderBiaya_(); ksRenderLaporan_(); ksRenderKpi_(); ksRenderKasbon_(); ksRenderPeringatan_();   // v389: KPI owner (Tahap 9B)
  if (typeof ksEsRender_ === "function") ksEsRender_();   // tab E-statement (simpro-e-statement.js)
  ksTerapkanTab_();   // v448: SESUDAH semua wadah suntikan lahir -- kelas tab dipasang pada elemen yang sudah ada
}

/* ============================================================================
 * v448 -- TAB HALAMAN KAS (Femri 28 Nov 2026: "halaman kas ini cukup panjang, bagaimana kalau dibuat tab seperti halaman
 * produksi"). Terukur sebelum (ukur-panjang-kas.py, data bulan sibuk 70 transaksi): 9.258 px di 1400 px = 10 layar, 12.457 px di
 * 390 px = 14 layar; tabel buku 47%, arus kas 6 bulan 18%, dan Laporan keuangan baru tercapai sesudah menggulir ~8.500 px.
 *
 * DISUNTIK JS, bukan markup template: bagian halaman TIDAK dibungkus ulang (template tidak ditempel), tiap bagian cukup diberi
 * kelas .ks-tab-luar kalau tabnya bukan yang aktif. Akibatnya urutan DOM tidak berubah dan semua fungsi yang mencari jangkar
 * (ksJurnalWadah_, ksKpiWadah_, rjdSnapshotBar*, ksBilahArsip_, ksBilahPraTulis_) tetap benar tanpa disentuh.
 *
 * Yang TIDAK terdaftar di peta tetap tampil di SEMUA tab, dan itu disengaja: #ks-peringatan, bilah pra-tulis, bilah arsip dan
 * bilah snapshot adalah kabar tentang ANGKA di semua tab ("angka di bawah dari sebelum perubahan terakhir"), bukan isi satu tab.
 * Pemilih bulan (.ks-bulan) dipindah ke bilah tab: ia mengatur buku, rekonsiliasi, jurnal, laporan dan KPI sekaligus, jadi ia
 * milik halaman, bukan milik tab Buku. Di tab Kasbon dan Pembelian & stok (tidak berbulan) tombolnya DIMATIKAN di tempat: kalau
 * dihilangkan, deret tabnya melebar dan tab berikutnya lari dari bawah jari.
 *
 * Tab yang tampil ditentukan PERAN, bukan isi: non-finance hanya punya Buku kas (+ Laporan kalau arus kasnya terisi), dan bilah
 * tombolnya hilang kalau cuma satu tab yang tersisa. Isi tidak dipakai sebagai penentu karena KPI sengaja KOSONG selama tabnya
 * belum dibuka (dimuat malas, lihat ksRenderKpi_) -- tab yang muncul-hilang karena itu akan terbaca seperti fitur yang rusak.
 *
 * Tab yang dibuka diingat per perangkat (localStorage, dibungkus try/catch: mode privat / penyimpanan diblokir = mulai dari
 * Buku kas, halaman tetap jalan) dan ditulis ke alamat (#tutup-bulan dst., lewat replaceState supaya tombol Kembali tidak
 * menelusuri tiap klik tab). Alamat menang atas ingatan: tautan yang dikirim orang harus membuka tab yang disebutnya.
 * ========================================================================== */
const KS_TAB_PETA = [
  ["buku", "Buku kas", ["ks-saldo", "ks-saldo-info", "ks-catat-tombol", "ks-saring", "ks-buku"]],   // formnya sendiri melayang (#ks-catat), ditutup ksPilihTab
  ["es", "E-statement", ["ks-es"]],   // simpro-e-statement.js; tanpa berkas itu tabnya tidak ada (ksTabBoleh_)
  ["kasbon", "Kasbon", ["ks-kasbon"]],   // Buku Kasbon (RANCANGAN-GAJI-KASBON 6, Femri 28 Nov 2026)
  ["tutup", "Tutup bulan", ["ks-rekon", "ks-jurnal", "ks-laporan"]],
  ["laporan", "Laporan & KPI", ["ks-kpi", "ks-arus-judul", "ks-arus", "ks-biaya"]],
  ["beli", "Pembelian & stok", ["ks-master-supplier", "ks-beli", "ks-stok"]]
];
const KS_TAB_ALAMAT = { buku: "buku-kas", es: "e-statement", kasbon: "kasbon", tutup: "tutup-bulan", laporan: "laporan-kpi", beli: "pembelian-stok" };
/* Nama tab di layar sempit: keenamnya dan tombol bulan muat sebaris tanpa digeser sampai HP 360 px (terukur jalan218 B). Kasbon sudah pendek. */
const KS_TAB_PENDEK = { buku: "Buku", es: "Bank", tutup: "Tutup", laporan: "Laporan", beli: "Beli" };
const KS_TAB_SIMPAN = "ks-tab";
let KS_TAB = null;   // null = belum ditentukan; ksTabAwal_ mengisinya pada render pertama

function ksTabDariAlamat_() {
  const h = String((typeof location !== "undefined" && location.hash) || "").replace(/^#/, "");
  const k = Object.keys(KS_TAB_ALAMAT).filter(function (t) { return KS_TAB_ALAMAT[t] === h; })[0];
  return k || null;
}
function ksTabAwal_() {
  const dariAlamat = ksTabDariAlamat_(); if (dariAlamat) return dariAlamat;
  try { const s = localStorage.getItem(KS_TAB_SIMPAN); if (s && KS_TAB_ALAMAT[s]) return s; } catch (e) { /* penyimpanan diblokir */ }
  return "buku";
}
/** Tab yang boleh tampil untuk peran ini (lihat kepala blok: ditentukan peran, bukan isi). */
function ksTabBoleh_(t) {
  if (t === "buku") return true;
  const fin = !!(KS_DATA && KS_DATA.bisaFinance);
  if (t === "laporan") return fin || !!(KS_DATA && (KS_DATA.arusKas || []).length);
  if (t === "es") return fin && typeof ksEsRender_ === "function";
  return fin;
}
function ksTabPasangBilah_() {
  const isi = document.getElementById("ks-isi"); if (!isi) return null;
  let bilah = document.getElementById("ks-tabbilah");
  if (!bilah) {
    // Penanda posisi ALAMI bilah: bilah melekat (sticky), jadi getBoundingClientRect-nya sendiri melaporkan posisi menempel,
    // bukan tempat ia berada di aliran -- ksPilihTab memakai penanda ini untuk tahu apakah halaman perlu digulir balik.
    const jangkar = document.createElement("div"); jangkar.id = "ks-tabjangkar";
    bilah = document.createElement("div"); bilah.id = "ks-tabbilah"; bilah.className = "ks-tabbilah rjd-tabkartu";   // rupa: simpro-global.css (v509)
    bilah.innerHTML = '<div class="ks-tabs rjd-tabkartu-deret" id="ks-tabs" role="tablist" aria-label="Bagian halaman kas"></div>';
    const per = document.getElementById("ks-peringatan");
    const sesudah = (per && per.parentNode === isi) ? per.nextSibling : isi.firstChild;
    isi.insertBefore(jangkar, sesudah); isi.insertBefore(bilah, sesudah);
    if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("hashchange", function () { const t = ksTabDariAlamat_() || (location.hash ? null : "buku"); if (t && t !== KS_TAB) ksPilihTab(t); });   // tanpa nama tab: mundur ke entri form melayang, yang hanya dibuka di Buku kas
  }
  // .ks-bulan (template) pindah SEKALI ke bilah; ksPasangPilihBulan_ mencari judulnya lewat id, jadi tempatnya bebas.
  const bulan = isi.querySelector(":scope > .ks-bulan"); if (bulan) bilah.appendChild(bulan);
  // judul "Arus kas 6 bulan" (template) tidak ber-id; diberi id supaya bisa masuk peta.
  const judulArus = isi.querySelector(":scope > .ks-bagian"); if (judulArus && !judulArus.id) judulArus.id = "ks-arus-judul";
  return bilah;
}
function ksTerapkanTab_() {
  const bilah = ksTabPasangBilah_(); if (!bilah) return;
  const boleh = KS_TAB_PETA.filter(function (t) { return ksTabBoleh_(t[0]); });
  if (!boleh.some(function (t) { return t[0] === KS_TAB; })) KS_TAB = "buku";
  const deret = document.getElementById("ks-tabs");
  const kunci = boleh.map(function (t) { return t[0]; }).join(",") + "|" + KS_TAB;
  if (deret.dataset.kunci !== kunci) {
    deret.innerHTML = boleh.map(function (t) {
      const aktif = t[0] === KS_TAB;
      return '<button type="button" role="tab" class="ks-tab' + (aktif ? ' active' : '') + '" data-tab="' + t[0] + '" data-pendek="' + ksEsc_(KS_TAB_PENDEK[t[0]] || t[1]) + '" aria-label="' + ksEsc_(t[1]) + '" aria-selected="' + aktif + '" onclick="ksPilihTab(\'' + t[0] + '\')"><span>' + ksEsc_(t[1]) + '</span></button>';
    }).join("");
    deret.dataset.kunci = kunci;
  }
  deret.classList.toggle("hidden", boleh.length < 2);
  if (typeof rjdTabKartuGeser_ === "function") rjdTabKartuGeser_(deret);   // layar sempit: deretnya digeser, tab aktif dibawa ke tengah (v509, bersama halaman Upah)
  KS_TAB_PETA.forEach(function (t) {
    t[2].forEach(function (id) { const el = document.getElementById(id); if (el) el.classList.toggle("ks-tab-luar", t[0] !== KS_TAB); });
  });
  const tanpaBulan = KS_TAB === "beli" || KS_TAB === "kasbon", bulan = bilah.querySelector(".ks-bulan");   // kasbon: rekap per hari ini, tidak berbulan
  if (bulan) { bulan.classList.toggle("ks-bulan-mati", tanpaBulan); bulan.querySelectorAll(":scope > .ks-btn, #ks-periode-tombol").forEach(function (b) { b.disabled = tanpaBulan; }); }
}
/** Pindah tab. Dipanggil juga oleh yang membuka form kas dari tab lain (Bayar tagihan, kasbon tunai, pencairan titipan). */
function ksPilihTab(t) {
  if (!KS_TAB_ALAMAT[t] || !ksTabBoleh_(t)) return;
  const ganti = t !== KS_TAB; KS_TAB = t;
  ksCatatTutup_(t !== "buku");   // sebelum alamatnya ditulis (ksCatatJejakLepas_). Formnya menutupi halaman yang dituju kotak Cari; sampai v524 kartu laptop tetap terbuka di tab Buku kas
  try { localStorage.setItem(KS_TAB_SIMPAN, t); } catch (e) { /* penyimpanan diblokir: tab tidak diingat, halaman tetap jalan */ }
  try { if (history.replaceState) history.replaceState(null, "", "#" + KS_TAB_ALAMAT[t]); } catch (e) { /* file:// atau sandbox */ }
  ksTerapkanTab_();
  if (t === "laporan") ksRenderKpi_();   // dimuat malas: pertama kali tab ini dibuka (atau bulan berganti sejak itu)
  if (t === "kasbon") ksRenderKasbon_();   // Buku Kasbon dimuat malas, pola KPI
  if (t === "es") ksEsRender_();
  if (ganti) ksSaringBuka_(false);
  if (ganti) ksMasuk_();   // v494
  if (!ganti) return;
  // Halaman sudah digulir jauh ke bawah (mis. di ujung tabel buku): tab baru dimulai dari atas isinya, bukan dari posisi gulir
  // tab lama -- yang terakhir mendarat di tengah tab yang lebih pendek, atau di ruang kosong.
  const jangkar = document.getElementById("ks-tabjangkar"), kepala = document.querySelector(".db-header");
  if (!jangkar || typeof window.scrollTo !== "function") return;
  const y = jangkar.getBoundingClientRect().top + (window.scrollY || 0) - (kepala ? kepala.offsetHeight : 0);
  if ((window.scrollY || 0) > y) window.scrollTo(0, Math.max(0, y));
}

/* v494 -- ANIMASI MASUK seluruh isi tab (perintah Femri 8 Des 2026; mekanisme & alasannya di simpro-global.css blok v493).
 * Dipanggil HANYA: (1) SEKALI saat isi halaman pertama tampil (snapshot atau data segar, bukan keduanya), (2) saat pindah tab,
 * (3) saat KPI / Buku Kasbon yang dimuat malas TIBA untuk tab yang baru saja dibuka. TIDAK dari ksRender: ia berjalan tiap simpan,
 * batal, koreksi dan ganti bulan -- animasi di sana = kedip tiap aksi. Ganti bulan SENGAJA tidak beranimasi: ia sudah punya tandanya
 * sendiri (redup .ks-memuat, v406). Baris tabel tidak ada di peta: tabel Kas beranimasi lewat CSS-nya sendiri sejak v489, dan buku kas
 * sengaja tidak (keputusan Femri). ":scope >" pada kartu: kotak .ks-kartu DI DALAM kartu tidak ikut bergerak sendiri. */
const KS_MASUK_PETA = { kartu: ".ks-saldo-kartu, .ks-kpi-ubin", blok: ":scope > .ks-kartu, #ks-catat-tombol, .ks-saring, .ks-bagian" };
let KS_MASUK_SUDAH = false, KS_MASUK_TUNGGU = "";
function ksMasuk_(hanyaId) {
  if (typeof rjdMasuk_ !== "function" || !KS_TAB) return;
  const t = KS_TAB_PETA.filter(function (x) { return x[0] === KS_TAB; })[0]; if (!t) return;
  const akar = t[2].filter(function (id) { return !hanyaId || id === hanyaId; }).map(function (id) { return document.getElementById(id); }).filter(Boolean);
  if (akar.length) rjdMasuk_(akar, KS_MASUK_PETA);
  if (hanyaId) return;
  // isi yang dimuat malas dan BELUM tiba: masuk sekali lagi saat tiba (ubin KPI, rekap kasbon) -- hanya untuk pembukaan tab ini
  KS_MASUK_TUNGGU = (KS_TAB === "laporan" && KS_KPI_STATUS === "memuat") ? "ks-kpi" : (KS_TAB === "kasbon" && KS_KB_STATUS === "memuat") ? "ks-kasbon" : (KS_TAB === "es" && typeof ksEsMemuat_ === "function" && ksEsMemuat_()) ? "ks-es" : "";
}
function ksMasukPertama_() { if (KS_MASUK_SUDAH) return; KS_MASUK_SUDAH = true; ksMasuk_(); }
function ksMasukTiba_(id) { if (KS_MASUK_TUNGGU !== id) return; KS_MASUK_TUNGGU = ""; ksMasuk_(id); }

/**
 * Kartu saldo: SATU kartu, totalnya paling besar, lalu satu kotak per akun (Femri 14 Des 2026, dipilih dari pratinjau satu kartu / kartu terpisah:
 * "Pilih A"). Kotak akun adalah tombol: ditekan = daftar di bawahnya hanya menampilkan akun itu, ditekan lagi = semua akun. Yang bekerja tetap
 * saringan Akun di kartu Saring (ksSaldoPilih_), jadi labelnya muncul dan bisa dilepas dari sana juga.
 * v449 (Femri 28 Nov 2026: "bagaimana kalau dibulatkan saja"): RINGKASAN ini dibulatkan ke rupiah (ksRpBulat_), nilai persisnya di title. Tabel
 * buku, rekonsiliasi, jurnal & laporan TETAP bersen (keputusan K16: rekonsiliasi dengan rekening koran butuh sen). Total dijumlahkan dari angka
 * PERSIS lalu dibulatkan, jadi bisa beda Rp 1 dari jumlah kotaknya.
 */
function ksRenderSaldo_() {
  const el = document.getElementById("ks-saldo"); if (!el) return;
  const d = KS_DATA, arsip = ksArsip_(), saldo = ksSaldoBulan_();   // @K19: di bulan arsip = saldo akhir bulan itu
  const akun = (d.akun || []).filter(function (a) { return a.aktif; });
  const total = akun.reduce(function (n, a) { return n + (saldo[a.kode] || 0); }, 0);
  const angka = function (n, rp) { return (n < 0 ? "−" : "") + rp + ksRpBulat_(Math.abs(n)); };
  const nilai = function (n, rp, kelas) { return '<b class="' + kelas + (n < 0 ? " ks-minus" : "") + '"' + (ksRp(n) !== ksRpBulat_(n) ? ' title="Rp ' + ksEsc_(ksRp(n)) + '"' : "") + '>' + angka(n, rp) + '</b>'; };
  el.innerHTML = '<div class="ks-saldo-kartu"><div class="ks-sl-total"><span class="ks-sl-lbl">Total uang usaha</span>' + nilai(total, "Rp ", "ks-sl-angka") +
    '<span class="ks-sl-per">' + (arsip ? "akhir " + ksEsc_(ksNamaBulan(KS_BULAN)) : "per " + ksEsc_(ksTgl(d.hariIni)) + " " + d.hariIni.slice(0, 4)) + '</span></div>' +
    '<div class="ks-sl-akun">' + akun.map(function (a) {
      return '<button type="button" data-akun="' + ksEsc_(a.kode) + '" onclick="ksSaldoPilih_(this)"><span>' + ksEsc_(a.nama) + '</span>' + nilai(saldo[a.kode] || 0, "", "ks-sl-nilai") + '</button>';
    }).join("") + '</div></div>';
  ksSaldoTandai_();
  const info = document.getElementById("ks-saldo-info"); if (!info) return;   // tanggal saldonya sudah di kartu: baris ini hanya berisi kalau ada yang perlu dikatakan
  // Angka di atas milik AKHIR BULAN ARSIP, bukan hari ini -- dan itu harus tertulis, bukan disimpulkan.
  info.innerHTML = arsip ? 'Saldo <b>akhir ' + ksEsc_(ksNamaBulan(KS_BULAN)) + '</b> menurut buku <b>arsip</b> &mdash; buku ini berdiri sendiri dan belum menyambung ke buku berjalan.'
    : d.adaSaldoAwal ? '' : '<b>Saldo awal belum diisi.</b> Catat saldo tiap akun per ' + ksEsc_(ksTgl(d.tanggalMulai)) + ' ' + d.tanggalMulai.slice(0, 4) + ' lewat tombol Catat transaksi (pilih Saldo awal, hanya owner/finance).';
}
/** Kotak akun ditekan. Pilihan Akun di kartu Saring, labelnya, dan kotak ini sendiri mengikuti KS_SARING saat daftarnya digambar. */
function ksSaldoPilih_(btn) {
  KS_SARING.akun = KS_SARING.akun === btn.dataset.akun ? "" : btn.dataset.akun;
  ksRenderBuku_();
}
/** Dipanggil tiap daftarnya digambar: saringan Akun bisa berganti dari kartu Saring, dari labelnya, dan dari "Hapus semua". */
function ksSaldoTandai_() {
  document.querySelectorAll("#ks-saldo [data-akun]").forEach(function (b) {
    const ya = b.dataset.akun === KS_SARING.akun; b.setAttribute("aria-pressed", String(ya));
    b.title = ya ? "Tampilkan lagi semua akun" : "Tampilkan hanya transaksi " + b.firstChild.textContent;
  });
}

function ksRenderForm_() {
  // @K16: keyboard HP "numeric" tidak punya tombol koma; atributnya hidup di template, jadi
  // propertinya yang disetel dari sini (pola oninput #sp-riw-cari, CLAUDE.md).
  const kJumlah = document.getElementById("ks-in-jumlah"); if (kJumlah) kJumlah.inputMode = "decimal";
  const d = KS_DATA;
  const selAkun = document.getElementById("ks-in-akun"), selTujuan = document.getElementById("ks-in-tujuan");
  const opsiAkun = (d.akun || []).filter(function (a) { return a.aktif; }).map(function (a) { return '<option value="' + ksEsc_(a.kode) + '">' + ksEsc_(a.nama) + '</option>'; }).join("");
  if (selAkun && !selAkun.options.length) selAkun.innerHTML = opsiAkun;
  if (selTujuan && !selTujuan.options.length) selTujuan.innerHTML = '<option value="">-- akun tujuan --</option>' + opsiAkun;
  const saldoAwal = document.getElementById("ks-arah-saldoawal-wrap"); if (saldoAwal) saldoAwal.classList.toggle("hidden", !d.bisaFinance);
  ksRapikanForm_();
  ksRapikanArah_();
  ksCatatPasang_();
  ksFormArahBerubah();   // juga tanggal bawaannya
}
/** Hari ini menurut server, dimajukan sebanyak hari yang lewat di perangkat ini sejak jawabannya diterima: halaman yang dibuka dari salinan kemarin, atau
 *  dibiarkan terbuka semalam, masih memegang tanggal yang lama. */
function ksHariIni_() {
  const d = KS_DATA, hari = function (t) { const x = new Date(t); return Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 864e5; };
  const lewat = d.diterima ? hari(Date.now()) - hari(d.diterima) : 0;
  return lewat > 0 && d.hariIni ? new Date(Date.parse(d.hariIni) + lewat * 864e5).toISOString().slice(0, 10) : d.hariIni;
}
/**
 * Tanggal bawaan form = hari ini. @K19: di bulan ARSIP tanggal 1 bulan yang DIBUKA, dan kotaknya dibatasi ke bulan itu. Kalau dibiarkan "hari ini",
 * mencatat pengeluaran Juli dari layar Juli akan tersimpan bertanggal September -- diterima server (bulan hidup memang terbuka) dan salah bulan
 * diam-diam. Salah tanggal DI DALAM bulan yang benar jauh lebih murah: ia terlihat saat rekonsiliasi bulan itu. Saldo awal = tanggal mulai bukunya.
 * Yang dipasang di sini diingat (dataset.bawaan), dan hanya itu yang boleh diganti: tanggal yang dipilih orang tetap. Sampai v517 kotak yang sudah berisi
 * tidak pernah diganti -- halaman yang dibuka pagi hari dari salinan kemarin mencatat transaksi hari ini bertanggal kemarin.
 */
function ksTanggalBawaan_() {
  const tgl = document.getElementById("ks-in-tanggal"), d = KS_DATA; if (!tgl || !d) return;
  const saldoAwal = (document.querySelector('input[name="ks-arah"]:checked') || {}).value === "Saldo Awal";
  if (KS_KOREKSI && !saldoAwal) return;   // tanggal barisnya
  const arsip = ksArsip_(), dariArsip = !!tgl.min, awal = KS_BULAN + "-01", akhir = ksAkhirBulan_(KS_BULAN);
  if (arsip) { tgl.min = awal; tgl.max = akhir; } else { tgl.removeAttribute("min"); tgl.removeAttribute("max"); }
  const luar = arsip ? tgl.value < awal || tgl.value > akhir : dariArsip;   // tanggal milik buku yang baru saja ditinggalkan
  if (!saldoAwal && tgl.value && !luar && tgl.value !== tgl.dataset.bawaan) return;   // dipilih orang
  // @K19: "Saldo Awal" di bulan arsip = saldo pembuka BUKU ARSIP (1 Jun, dari neraca 31 Mei), bukan 1 Sep.
  tgl.value = tgl.dataset.bawaan = saldoAwal ? (arsip && d.tanggalArsip || d.tanggalMulai) : arsip ? awal : ksHariIni_();
}
/**
 * Baris kedua form (Femri 13 Des 2026, pratinjau "B": Ref jadi tombol). Markupnya template, jadi disusun ulang dari sini, sekali:
 * Keterangan, Pihak, Ref, lalu deret "+ Ref" | "Foto bukti". Nama isian satu baris; yang dulu di dalam kurung ("supplier / penerima / klien")
 * jadi contoh di dalam kotaknya -- di HP nama yang panjang turun dua baris dan kotak sebelahnya tidak sejajar lagi.
 * Ref dilipat karena jarang dipakai (7 dari ~550 baris buku kas diisi tangan, dihitung 13 Des 2026). Yang BERISI tidak pernah terlipat: lihat ksRefSinkron_.
 */
const KS_IKON_KAMERA = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.5h3.2L9 6h6l1.8 2.5H20v10.5H4z"/><circle cx="12" cy="13.2" r="3.2"/></svg>';
const KS_IKON_TAMBAH = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5.5v13M5.5 12h13"/></svg>';
function ksRapikanForm_() {
  const foto = document.getElementById("ks-in-bukti"), info = document.getElementById("ks-bukti-info");
  if (!foto || !info || document.getElementById("ks-form-opsi")) return;
  const isian = function (id, nama, contoh) {
    const inp = document.getElementById(id), l = inp.closest("label");
    const teks = Array.from(l.childNodes).filter(function (n) { return n.nodeType === 3 && n.textContent.trim(); })[0];
    if (teks) teks.textContent = nama;
    inp.placeholder = contoh; return l;
  };
  const ket = isian("ks-in-ket", "Keterangan", "Untuk apa"), pihak = isian("ks-in-pihak", "Pihak", "Supplier, penerima, klien");
  const ref = isian("ks-in-ref", "Ref", "ID PO, invoice, atau periode upah"), baris = ref.parentNode, lFoto = foto.closest("label");
  const opsi = document.createElement("div"); opsi.id = "ks-form-opsi"; opsi.className = "ks-form-opsi";
  opsi.innerHTML = '<button type="button" class="ks-tambah" id="ks-ref-buka">' + KS_IKON_TAMBAH + 'Ref</button>';
  [ket, pihak, ref, opsi].forEach(function (x) { baris.appendChild(x); });
  ksPoFormPasang_(ket);
  // Input berkasnya tetap yang asli (onchange, accept, capture dari template) dan tetap di dalam <label>: ketukan di mana pun membukanya.
  Array.from(lFoto.childNodes).forEach(function (n) { if (n.nodeType === 3) n.remove(); });
  foto.setAttribute("aria-label", "Foto bukti");
  const muka = document.createElement("span"); muka.className = "ks-tambah"; muka.innerHTML = KS_IKON_KAMERA;
  const nama = document.createElement("span"); nama.className = "ks-bukti-nama"; nama.textContent = "Foto bukti";
  muka.appendChild(info); muka.appendChild(nama); lFoto.appendChild(muka); opsi.appendChild(lFoto);
  document.getElementById("ks-ref-buka").addEventListener("click", function () { KS_REF_BUKA = true; ksRefSinkron_(); document.getElementById("ks-in-ref").focus(); });
  document.getElementById("ks-in-ref").addEventListener("input", ksRefSinkron_);
  ksRefSinkron_();
}
/** Kotak Ref tampil kalau dibuka orang, berisi (Koreksi, Bayar tagihan supplier: nilai yang ikut tersimpan tidak boleh tersembunyi), ATAU diminta
 *  petunjuk kategorinya. Yang dibuka orang tetap terbuka sesudah Simpan, supaya mencatat beberapa transaksi ber-Ref berturut-turut tidak mengetuk tombolnya
 *  tiap kali. Kategori biaya PO memakai pemilih PO (#ks-po) sebagai gantinya; kotaknya sendiri baru muncul kalau daftar PO gagal dimuat. */
let KS_REF_BUKA = false, KS_REF_DIMINTA = false;
function ksRefSinkron_() {
  const inp = document.getElementById("ks-in-ref"), tombol = document.getElementById("ks-ref-buka"); if (!inp || !tombol) return;
  if (document.activeElement === inp) KS_REF_BUKA = true;   // dikosongkan sambil diketik: kotaknya tidak boleh hilang dari bawah jari
  const po = !!(KS_PO_FORM && KS_PO_FORM.kategori && KS_PO_FORM.bentuk !== "gagal"), tampak = !po && (KS_REF_BUKA || KS_REF_DIMINTA || !!inp.value.trim());
  inp.closest("label").classList.toggle("hidden", !tampak); tombol.classList.toggle("hidden", tampak || po);
  document.getElementById("ks-form-opsi").classList.toggle("foto-saja", tampak);   // Foto bukti mengisi kolom di sebelah Ref
}
/** Tulisan tombol foto: kosong = "Foto bukti" (CSS yang memilih), selain itu keadaan fotonya. */
function ksBuktiInfo_(teks, keadaan) {
  const info = document.getElementById("ks-bukti-info"); if (!info) return;
  info.textContent = teks || "";
  const muka = info.closest(".ks-tambah"); if (muka) { muka.classList.toggle("siap", keadaan === "siap"); muka.classList.toggle("galat", keadaan === "galat"); }
}
/** Isian yang milik SATU transaksi dikosongkan (sesudah Simpan, Simpan koreksi, Batalkan koreksi). Fotonya ikut: foto yang tertinggal akan
 *  menempel diam-diam di transaksi berikutnya. Tanggal, akun, dan kategori tetap. */
function ksFormKosongkan_() {
  KS_CATAT_GAGAL = ""; if (typeof ksEsAsalLepas_ === "function") ksEsAsalLepas_();
  ["ks-in-jumlah", "ks-in-ref", "ks-in-pihak", "ks-in-ket"].forEach(function (id) { const el = document.getElementById(id); if (el) el.value = ""; });
  const foto = document.getElementById("ks-in-bukti"); if (foto) foto.value = ""; KS_BUKTI_JALAN = false;
  KS_BUKTI = null; KS_BUKTI_URUT++; ksBuktiInfo_("");
  ksPoKosong_(KS_PO_FORM);
  ksRefSinkron_(); ksCatatLabel_();
}
/** Form akan dipakai untuk transaksi LAIN: Koreksi, Bayar tagihan supplier, kasbon tunai, pencairan titipan. Yang masih ada di dalamnya dilepas dulu beserta
 *  FOTONYA -- sampai v517 foto catatan yang belum disimpan ikut terkirim sebagai bukti transaksi yang lain itu. Catatan biasa ditanyakan dulu; koreksi tidak,
 *  barisnya masih ada di daftar. false = jangan diisi. */
function ksFormLepas_() {
  if (KS_SIBUK) { if (typeof rjdCariKabar_ === "function") rjdCariKabar_("Catatan sebelumnya masih dikirim. Tunggu sebentar, lalu coba lagi.", false, 5000); return false; }
  if (!KS_KOREKSI && ksCatatAda_() && !window.confirm("Form masih berisi catatan yang belum disimpan. Buang catatan itu dan lanjutkan?")) return false;
  ksKoreksiLepas_(); ksTandaiKoreksi_(); return true;
}
/** Jenis transaksi satu baris (Femri 13 Des 2026). Tulisan pilihannya markup template, jadi dibungkus dari sini: "antar-akun" disembunyikan CSS,
 *  dan teks yang dibaca kode lain tetap utuh. */
function ksRapikanArah_() {
  document.querySelectorAll(".ks-form .ks-arah label").forEach(function (l) {
    if (l.querySelector("span")) return;
    const teks = l.textContent.trim(), n = document.createElement("span"), m = /^(Transfer)( antar-akun)$/.exec(teks);
    Array.from(l.childNodes).forEach(function (x) { if (x.nodeType === 3) x.remove(); });
    n.innerHTML = m ? m[1] + '<span class="ks-arah-sisa">' + m[2] + '</span>' : ksEsc_(teks);
    l.appendChild(n);
  });
}

/* ============================================================================
 * FORM CATAT TRANSAKSI MELAYANG (Femri 14 Des 2026, di atas pratinjau: "Ya, bangun untuk HP dan laptop"; di tengah sejak web v525).
 * Sampai v517 formnya selalu terbuka di atas daftar, jadi transaksi pertama baru terbaca di y 1.188 di HP (412 x 832) dan y 747 di laptop
 * (1366 x 650): selalu di layar kedua. Sekarang ia dibuka tombol #ks-catat-tombol.
 *
 * Formnya TETAP <details id="ks-form-wrap"> milik template dengan isian yang sama; ia hanya dipindah, sekali, ke #ks-catat, anak <body> (di atas kepala
 * halaman). Bentuknya satu di semua lebar: KARTU DI TENGAH yang terlihat (Femri 15 Des 2026, di atas pratinjau: "ya, bangun lalu rilis"). Latarnya
 * redup, halaman di belakangnya diam (inert, tidak menggulir), tombol Kembali menutupnya.
 * Sampai v524 ada dua bentuk: LEMBAR dari dasar layar di bawah 1250 px ("menempel dibawah agak kurang nyaman"), dan KARTU di kanan bawah di atasnya,
 * dengan daftar yang menyempit di kirinya dan halaman yang tetap bisa dipakai. Yang terakhir itu sengaja dilepas: Koreksi baris lain atau ganti
 * bulan di laptop kini menutup formnya dulu -- isiannya tetap, tombolnya berkata "Lanjutkan".
 *
 * Sesudah Simpan formnya tetap terbuka: 20 hari pencatatan terakhir berisi 2 - 28 catatan (median 7,5). Ditutup sebelum disimpan = isiannya
 * ditahan dan tombolnya bertuliskan "Lanjutkan" -- form yang tertutup tidak memperlihatkan catatan yang terlupa. Ditutup saat Koreksi = koreksinya
 * batal: keadaan koreksi yang tertinggal di form yang tidak terlihat akan membalik baris itu pada Simpan berikutnya. Yang sedang dikirim tidak batal.
 * ========================================================================== */
const KS_IKON_PENSIL = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 19.5l1-4.5L16 4.5l3.5 3.5L9 18.5z"/></svg>';
const KS_CATAT_TAHAN = 400;   // ms sesudah form dibuka, klik di dalamnya belum diterima
let KS_CATAT_SEJAK = 0, KS_CATAT_GAGAL = "";   // kapan terakhir dibuka; sebab kiriman terakhir ditolak, sampai formnya dikosongkan
function ksCatatTerbuka_() { return document.body.classList.contains("ks-catat-buka"); }
function ksCatatPasang_() {
  const form = document.getElementById("ks-form-wrap"), buku = document.getElementById("ks-buku");
  if (!form || !buku || document.getElementById("ks-catat")) return;
  const judul = form.querySelector("summary"), wadah = document.createElement("div"), silang = document.createElement("button"), tombol = document.createElement("button");
  form.open = true; judul.id = "ks-catat-judul"; judul.tabIndex = -1;
  judul.addEventListener("click", function (e) { e.preventDefault(); });   // <details>-nya tidak melipat lagi: yang menutup form silangnya
  silang.type = "button"; silang.id = "ks-catat-silang"; silang.setAttribute("aria-label", "Tutup form"); silang.innerHTML = KS_IKON_SILANG;
  silang.addEventListener("click", function () { ksCatatTutup_(); });
  form.insertBefore(silang, judul.nextSibling);
  wadah.id = "ks-catat"; wadah.tabIndex = -1; wadah.setAttribute("role", "dialog"); wadah.setAttribute("aria-labelledby", "ks-catat-judul");
  wadah.appendChild(form); document.body.appendChild(wadah);
  tombol.type = "button"; tombol.id = "ks-catat-tombol"; tombol.setAttribute("aria-haspopup", "dialog");
  tombol.addEventListener("click", function () { ksCatatBuka_(); });
  buku.parentNode.insertBefore(tombol, document.getElementById("ks-saring") || buku);
  ksCatatLabel_();
  // Ketukan kedua dari ketukan ganda yang membuka formnya jatuh di atas form yang baru datang: di kartunya, atau di latar redup yang ketukannya
  // menutup form lagi (sampai v524 di HP tepat di tombol Simpan lembarnya). detail 0 = papan tik.
  ["mousedown", "click"].forEach(function (n) {
    wadah.addEventListener(n, function (e) { if (e.detail && Date.now() - KS_CATAT_SEJAK < KS_CATAT_TAHAN) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  });
  // Ketukan di latar redup menutup; jari yang turun di dalam form lalu lepas di latarnya (menyorot tulisan) tidak.
  let turun = null;
  wadah.addEventListener("pointerdown", function (e) { turun = e.target; });
  wadah.addEventListener("click", function (e) { if (e.target === wadah && turun === wadah) ksCatatTutup_(); });
  wadah.addEventListener("keydown", function (e) { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); ksCatatTutup_(); } });   // daftar kategori yang terbuka menutup dirinya lebih dulu
  window.addEventListener("popstate", ksCatatMundur_);
  let gulirY = window.scrollY;   // HP dan tablet (CSS): digulir ke bawah = tombolnya menyingkir dari angka yang sedang dibaca, ke atas sedikit = muncul lagi sebagai bulatan
  window.addEventListener("scroll", function () {
    const y = Math.max(0, window.scrollY), k = document.body.classList; if (ksCatatTerbuka_()) { gulirY = y; return; }
    k.toggle("ks-catat-susut", y > 120); if (y <= 120) k.remove("ks-catat-singkir"); else if (Math.abs(y - gulirY) < 12) return; else k.toggle("ks-catat-singkir", y > gulirY);
    gulirY = y;
  }, { passive: true });
  if (window.visualViewport) ["resize", "scroll"].forEach(function (n) { window.visualViewport.addEventListener(n, ksCatatUkur_); });
}
/** Membuka form. Juga dipanggil kotak Cari (simpro-global.js, "kas-catat"). */
function ksCatatBuka_() {
  const wadah = document.getElementById("ks-catat"); if (!wadah) return;
  ksSaringBuka_(false); ksAksiTutup_();
  if (typeof rjdCariKabar_ === "function") rjdCariKabar_("");   // di HP ia di atas tombol Simpan
  if (!ksCatatTerbuka_()) ksCatatAlih_(true);
  KS_CATAT_SEJAK = Date.now(); wadah.scrollTop = 0; if (!KS_KOREKSI) ksTanggalBawaan_();
  ksPoMuat_();   // daftar PO sudah ada saat kategorinya dipilih
  if (!KS_SIBUK) ksPesan_(KS_CATAT_GAGAL, !!KS_CATAT_GAGAL);   // "Tercatat ..." milik catatan sebelumnya terbaca seperti jawaban untuk yang ini; sebab gagalnya tidak boleh hilang
  wadah.focus({ preventScroll: true });   // wadahnya, bukan isiannya: di HP papan ketik tidak muncul sebelum diminta
}
/** Menutup form; isiannya tetap. pindahTab: lihat ksCatatJejakLepas_. */
function ksCatatTutup_(pindahTab) {
  const wadah = document.getElementById("ks-catat"); if (!wadah || !ksCatatTerbuka_()) return;
  if (pindahTab) ksCatatJejakLepas_();
  // Koreksinya dibatalkan (yang itu memanggil ini lagi), kecuali sedang dikirim: kalau server menolak, ketikannya masih ada di "Lanjutkan".
  if (KS_KOREKSI && !KS_SIBUK) { ksBatalKoreksi(); return; }
  const diDalam = wadah.contains(document.activeElement);
  ksKatTutup_(); ksCatatAlih_(false); ksCatatLabel_();
  if (diDalam) document.getElementById("ks-catat-tombol").focus({ preventScroll: true });
}
/** Membuka / menutup. Sampai v524 di sini ada penahan baris: di laptop daftarnya menyempit di samping kartu dan berganti susunan, jadi baris yang
 *  dikoreksi (atau baris teratas yang terbaca) dikembalikan ke tempatnya di layar. Kartu di tengah tidak menyempitkan apa pun, jadi penahannya dibuang;
 *  yang menjaga halamannya diam tinggal scrollbar-gutter di ksCatatSuai_ (jalan221 G1, K). */
function ksCatatAlih_(ya) { document.body.classList.toggle("ks-catat-buka", ya); ksCatatSuai_(); }
/** Halaman di belakang kartu melayang diam (form ini, foto bukti). Bilah gulir yang hilang bersama kuncinya dicadangkan: halamannya tidak bergeser. */
function ksKunciHalaman_(ya) {
  const akar = document.documentElement;
  akar.style.scrollbarGutter = ya && window.innerWidth > akar.clientWidth ? "stable" : "";   // dibaca sebelum dikunci
  akar.classList.toggle("ks-catat-kunci", ya);
}
/** Menyamakan halaman dengan formnya. Dipanggil saat dibuka dan ditutup. */
function ksCatatSuai_() {
  const wadah = document.getElementById("ks-catat"), buka = ksCatatTerbuka_();
  wadah.setAttribute("aria-modal", String(buka)); ksKunciHalaman_(buka);
  Array.from(document.body.children).forEach(function (x) { if (x !== wadah && x.tagName !== "SCRIPT" && !/^rjd-(cari|ml$)/.test(x.id)) x.inert = buka; });   // kotak Cari (Ctrl+K) dan kartu Simpan koreksi (#rjd-ml) tetap bisa dipakai di atasnya
  ksCatatUkur_(); ksCatatJejak_(buka);
}
/** Papan ketik HP menutup bagian bawah layar TANPA mengecilkan halaman (pola rjdCariUkurLayar_): kartunya berdiri di ruang di atas papan ketik, dan kotak yang
 *  sedang diisi dibawa ke bagian yang terlihat. */
function ksCatatUkur_() {
  const v = window.visualViewport, wadah = document.getElementById("ks-catat"); if (!v || !ksCatatTerbuka_() || v.scale > 1.01) return;   // dibesarkan dua jari: bukan papan ketik
  const t = Math.round(v.height) + "px", lama = wadah.style.getPropertyValue("--ks-catat-t"), isian = document.activeElement;
  wadah.style.setProperty("--ks-catat-t", t); wadah.style.setProperty("--ks-catat-y", Math.round(v.offsetTop) + "px");
  if (lama === t || isian === wadah || !wadah.contains(isian)) return;
  isian.scrollIntoView({ block: "center" }); ksKatRuang_();
}
/**
 * Form yang terbuka punya satu entri riwayat, supaya tombol Kembali (HP, juga laptop) menutup formnya dan bukan meninggalkan halaman beserta isiannya.
 * Ditutup lewat jalan lain = entrinya dibuang lagi dengan history.back(). Sampai v524 kartu di laptop tidak punya: halamannya masih bisa dipakai.
 * Foto bukti memakai entri yang sama (v527); keduanya tidak pernah terbuka bersamaan, masing-masing menutupi tombol pembuka yang lain.
 */
let KS_CATAT_JEJAK = false, KS_CATAT_MUNDUR = false;   // entrinya ada di puncak; history.back() sudah diminta tetapi popstate-nya belum tiba
function ksCatatJejak_(ya) {
  if (ya === KS_CATAT_JEJAK || KS_CATAT_MUNDUR) return;
  try {
    // manual: saat mundur peramban mengembalikan posisi gulir yang lama, padahal sesudah Simpan daftarnya sudah berganti.
    if (ya) { history.scrollRestoration = "manual"; history.pushState({ ksCatat: 1 }, ""); } else { KS_CATAT_MUNDUR = true; history.back(); }
    KS_CATAT_JEJAK = ya;
  } catch (e) { KS_CATAT_MUNDUR = false; }   // sandbox: Kembali meninggalkan halaman, seperti sebelum formnya melayang
}
/** Pindah tab menulis alamatnya ke entri yang di puncak. history.back() sesudah itu membawa alamat LAMA kembali, dan tabnya ikut: entrinya ditinggal. */
function ksCatatJejakLepas_() { if (KS_CATAT_JEJAK) { KS_CATAT_JEJAK = false; history.scrollRestoration = "auto"; } }
function ksCatatMundur_() {
  if (!KS_CATAT_JEJAK && !KS_CATAT_MUNDUR) return;
  const olehKode = KS_CATAT_MUNDUR; KS_CATAT_JEJAK = KS_CATAT_MUNDUR = false; history.scrollRestoration = "auto";
  if (olehKode) ksCatatJejak_(ksCatatTerbuka_() || !!KS_FOTO);   // sudah dibuka lagi sebelum jawabannya tiba
  else { ksFotoTutup_(); rjdMlTutup_(); ksCatatTutup_(); }   // kartu Simpan koreksi di atas formnya ikut: tanpa formnya ia tidak mengoreksi apa pun
}
function ksCatatAda_() { return !!KS_BUKTI || KS_BUKTI_JALAN || ["ks-in-jumlah", "ks-in-ref", "ks-in-pihak", "ks-in-ket"].some(function (id) { return !!document.getElementById(id).value.trim(); }); }
function ksCatatLabel_() {
  const b = document.getElementById("ks-catat-tombol"); if (!b) return;
  b.classList.toggle("lanjut", ksCatatAda_());
  b.innerHTML = (ksCatatAda_() ? KS_IKON_PENSIL + '<span>Lanjutkan<span class="ks-catat-sisa">' + (KS_KOREKSI ? " koreksi" : " catatan") + '</span>' : KS_IKON_TAMBAH + '<span>Catat<span class="ks-catat-sisa"> transaksi</span>') + '</span>';
}
/** Baris yang sedang dikoreksi ditandai di daftarnya, dan judul formnya mengatakannya. Dipanggil juga tiap daftarnya digambar ulang. */
function ksTandaiKoreksi_() {
  const id = KS_KOREKSI ? KS_KOREKSI.id : "", judul = document.getElementById("ks-catat-judul");
  if (judul) judul.textContent = id ? "Koreksi transaksi" : "Catat transaksi";
  document.querySelectorAll("#ks-buku tr.ks-r").forEach(function (r) { r.classList.toggle("ks-r-koreksi", !!id && r.dataset.id === id); });
}

/** Kategori mengikuti arah. Transfer: tanpa kategori, tampilkan akun tujuan. */
function ksFormArahBerubah() {
  const arah = (document.querySelector('input[name="ks-arah"]:checked') || {}).value || "Keluar";
  const wKat = document.getElementById("ks-in-kategori-wrap"), wTujuan = document.getElementById("ks-in-tujuan-wrap");
  const sel = document.getElementById("ks-in-kategori");
  const punyaKategori = arah === "Masuk" || arah === "Keluar";
  if (wKat) wKat.classList.toggle("hidden", !punyaKategori);
  if (wTujuan) wTujuan.classList.toggle("hidden", arah !== "Transfer");
  if (sel && KS_DATA) {
    ksPasangPanduanKategori_();
    ksPasangCariKategori_();   // v441: kotak ketik di atas <select> (yang tetap sumber nilai)
    const lama = sel.value;
    // @K13 KN-6: SEARAH, aktif saja, lalu URUT kolom Urutan (bukan urutan baris sheet).
    //
    // `k.aktif !== false` adalah lapis KEDUA, bukan penjaga utama: getKas_ sudah
    // menyaring (keuangan-kas.js) dan ksValidasi_ MENOLAK kategori nonaktif saat
    // simpan. Ia ditulis !== false, bukan === true, supaya server lama yang belum
    // mengirim medannya tidak diam-diam mengosongkan dropdown.
    //
    // Pembanding kedua (nama) bukan hiasan: 43 kategori memakai Urutan kelipatan 10
    // supaya ada ruang menyisipkan, dan dua baris berurutan sama adalah kesalahan
    // ketik yang WAJAR. Tanpa pembanding kedua, urutannya jadi milik urutan baris
    // sheet -- persis hal yang perubahan ini hapus.
    const daftar = (KS_DATA.kategori || []).filter(function (k) {
      // @K17 OM-8 (v362, gs >= @389): server MENANDAI kategori virtual (`virtual: true`); dulu cuma
      // "Pelunasan klien" yang disaring lewat nama hafalan, jadi "Uang muka order (DP)" (@382)
      // ditawarkan lalu ditolak server. Nama lama dipertahankan sebagai lapis kedua untuk server
      // yang belum mengirim medannya.
      return k.arah === arah && k.virtual !== true && k.kategori !== "Pelunasan klien" && k.aktif !== false;
    }).sort(function (a, b) {
      return (Number(a.urutan) || 0) - (Number(b.urutan) || 0) ||
        String(a.kategori).localeCompare(String(b.kategori), "id");
    });
    sel.innerHTML = '<option value="">-- kategori --</option>' + daftar.map(function (k) { return '<option value="' + ksEsc_(k.kategori) + '">' + ksEsc_(k.kategori) + '</option>'; }).join("");
    if (daftar.some(function (k) { return k.kategori === lama; })) sel.value = lama;
    ksPanduanKategori_();
  }
  const lblAkun = document.getElementById("ks-in-akun-label");
  if (lblAkun) lblAkun.textContent = arah === "Transfer" ? "Dari akun" : (arah === "Masuk" ? "Masuk ke akun" : (arah === "Saldo Awal" ? "Akun" : "Dibayar dari akun"));
  ksTanggalBawaan_();
}

/**
 * Panduan kategori (@K13 KN-9) -- teks Keterangan dari SD Kategori Kas.
 *
 * DISUNTIK DARI JS, mengikuti pola KP-8 (`ivPasangKotakRef_`, v305) dan dengan
 * alasan yang sama: markup form hidup di template Blogger, dan template TIDAK
 * ditempel tiap rilis. Kotak baru yang ditaruh di template menuntut satu langkah
 * manual; yang disuntik dari sini tidak. Brief K13 berbunyi "markup di template,
 * bukan disuntik JS -- ikuti pola KP-8", dua bagian yang saling bertentangan;
 * AUDIT-KEUANGAN.md sudah meluruskannya sekali di K12 dan itu yang dipakai.
 *
 * Kenapa dua belas Keterangan itu harus sampai ke layar: keputusan "aksesoris ke
 * 712, bukan 1301" dan "pencairan pinjaman BUKAN pendapatan" hidup di sana.
 * Panduan yang cuma ada di sheet adalah panduan yang tidak dibaca siapa pun saat
 * orang sedang mengisi form.
 */
function ksPasangPanduanKategori_() {
  if (document.getElementById("ks-kat-panduan")) return;   // idempoten, seperti KP-8
  const sel = document.getElementById("ks-in-kategori"); if (!sel || !sel.parentNode) return;
  const d = document.createElement("div");
  d.id = "ks-kat-panduan"; d.className = "ks-kat-panduan hidden";
  sel.parentNode.insertBefore(d, sel.nextSibling);
  sel.addEventListener("change", ksPanduanKategori_);
}

function ksPanduanKategori_() {
  const d = document.getElementById("ks-kat-panduan"); if (!d) return;
  const sel = document.getElementById("ks-in-kategori");
  const arah = (document.querySelector('input[name="ks-arah"]:checked') || {}).value || "Keluar";
  const nama = sel ? sel.value : "";
  const k = nama ? (KS_DATA && KS_DATA.kategori || []).filter(function (x) {
    return x.arah === arah && x.kategori === nama; })[0] : null;
  const teks = k ? String(k.keterangan || "").trim() : "";
  d.textContent = teks;
  d.classList.toggle("hidden", !teks);
  ksPoFormSinkron_();
  KS_REF_DIMINTA = /(^|[^A-Za-z])Ref([^A-Za-z]|$)/.test(teks); ksRefSinkron_();   // kata "Ref" utuh: "Refund" bukan permintaan. Ref yang diisi kode (Koreksi, Bayar tagihan) juga tampil lewat sini
  ksKatSinkron_();   // v441: semua jalur yang mengubah <select> kategori lewat sini (pengisian arah, Koreksi, Bayar tagihan)
}

/* v441 (26 Nov 2026, Femri): kategori dicari dengan MENGETIK, bukan menggulir dropdown. Pemicunya mesin jahit 24,7 jt:
 * "Pembelian aktiva tetap" ada di dasar daftar (sesudah "Lain-lain") dan NAMANYA tidak memuat kata "mesin" -- yang memuatnya
 * PENJELASANNYA ("Mesin, motor, komputer, meja"). Jadi pencarian mencocokkan nama + Keterangan + kode akun, dan tiap pilihan
 * menampilkan penjelasannya. Urutan hasil: nama berawalan kata yang diketik, lalu nama yang memuat semua kata, lalu yang cocok
 * lewat penjelasan/kode; di dalam tiap tingkat tetap urutan kolom Urutan.
 *
 * <select id="ks-in-kategori"> TETAP sumber nilai: pengisian per arah (ksFormArahBerubah), Koreksi, Bayar tagihan supplier,
 * Simpan dan harness membaca/menulis .value-nya, dan DAFTAR yang dicari diambil dari OPSI-nya (bukan dari KS_DATA lagi), jadi
 * penyaring aktif/virtual/searah hanya ada di satu tempat. Ia disembunyikan secara VISUAL (1 px, tembus pandang -- BUKAN
 * display:none: select_option Playwright tetap bisa memakainya). Kotak ketik disinkronkan dari sana lewat ksPanduanKategori_,
 * satu-satunya titik yang dilewati semua jalur yang mengubahnya.
 *
 * v449 (Femri 28 Nov 2026): daftar kini MELAYANG (absolut di bawah kotak, seperti pemilih PO halaman produksi). Dulu ia ikut ALIRAN
 * karena .ks-form-wrap ber-overflow:hidden memotong daftar absolut di dasar form -- akibatnya membuka daftar mendorong seluruh baris
 * form ke bawah dan meninggalkan ruang kosong ~400 px di bawah Tanggal & Akun. overflow:hidden itu peninggalan unggahan pertama tanpa
 * alasan tertulis (anak-anaknya tidak berlatar), jadi DICABUT; jalan160 L kini menuntut daftar utuh terlihat & form tidak bertambah tinggi.
 * Teks bebas TIDAK pernah jadi kategori: keluar dari kotak dengan teks yang bukan nama kategori = kembali ke pilihan terakhir;
 * kotak dikosongkan = kategori dikosongkan. jalan160.
 */
let KS_KAT_AKTIF = 0;
function ksPasangCariKategori_() {
  if (document.getElementById("ks-kat-cari")) return;   // idempoten
  const sel = document.getElementById("ks-in-kategori"); if (!sel || !sel.parentNode) return;
  const w = document.createElement("div"); w.id = "ks-kat-cari-wrap"; w.className = "ks-kat-cari-wrap";
  w.innerHTML = '<input id="ks-kat-cari" type="text" autocomplete="off" spellcheck="false" role="combobox" aria-autocomplete="list"' +
    ' aria-expanded="false" aria-controls="ks-kat-daftar" placeholder="Ketik untuk mencari kategori"/>' +
    '<div id="ks-kat-daftar" class="ks-kat-daftar hidden" role="listbox"></div>';
  sel.parentNode.insertBefore(w, sel);
  sel.classList.add("ks-kat-asli"); sel.tabIndex = -1; sel.setAttribute("aria-hidden", "true");
  const inp = document.getElementById("ks-kat-cari");
  inp.addEventListener("focus", function () { try { inp.select(); } catch (e) { /* browser tua */ } ksKatRender_(""); });
  inp.addEventListener("input", function () { ksKatRender_(inp.value); });
  inp.addEventListener("keydown", ksKatTombol_);
  inp.addEventListener("blur", function () { setTimeout(ksKatLepas_, 0); });
  // mousedown, bukan click: blur kotak ketik (yang menutup daftar) terjadi SEBELUM click; preventDefault menahan fokusnya.
  document.getElementById("ks-kat-daftar").addEventListener("mousedown", function (e) {
    e.preventDefault();
    const o = e.target && e.target.closest ? e.target.closest(".ks-kat-opsi") : null;
    if (o) ksKatPilih_(o.getAttribute("data-nilai"));
  });
  ksKatSinkron_(true);
}

/** Kategori yang bisa dipilih = OPSI <select> saat ini (sudah searah, aktif, tanpa virtual), dilengkapi Keterangan & kode akun. */
function ksKatDaftar_() {
  const sel = document.getElementById("ks-in-kategori"); if (!sel) return [];
  const arah = (document.querySelector('input[name="ks-arah"]:checked') || {}).value || "Keluar";
  const meta = {};
  ((KS_DATA && KS_DATA.kategori) || []).forEach(function (k) { if (k.arah === arah) meta[k.kategori] = k; });
  return Array.prototype.filter.call(sel.options, function (o) { return !!o.value; }).map(function (o, i) {
    const k = meta[o.value] || {};
    return { nilai: o.value, ket: String(k.keterangan || "").trim(), akun: String(k.akunBuku || "").trim(), urut: i };
  });
}
function ksKatNorm_(s) { return String(s === null || s === undefined ? "" : s).toLowerCase().replace(/\s+/g, " ").trim(); }
function ksKatCocok_(q) {
  const daftar = ksKatDaftar_(), kata = ksKatNorm_(q).split(" ").filter(String), utuh = kata.join(" ");
  if (!kata.length) return daftar;
  const tingkat = function (x) {
    const nm = ksKatNorm_(x.nilai), semua = nm + " " + ksKatNorm_(x.ket) + " " + ksKatNorm_(x.akun);
    if (!kata.every(function (k) { return semua.indexOf(k) !== -1; })) return -1;
    if (nm.indexOf(utuh) === 0) return 0;
    if (kata.every(function (k) { return nm.indexOf(k) !== -1; })) return 1;
    return 2;
  };
  return daftar.map(function (x) { return { x: x, t: tingkat(x) }; }).filter(function (o) { return o.t >= 0; })
    .sort(function (a, b) { return a.t - b.t || a.x.urut - b.x.urut; }).map(function (o) { return o.x; });
}
function ksKatRender_(q) {
  const box = document.getElementById("ks-kat-daftar"), inp = document.getElementById("ks-kat-cari"); if (!box || !inp) return;
  const hasil = ksKatCocok_(q);
  KS_KAT_AKTIF = 0;
  box.innerHTML = hasil.length ? hasil.map(function (x, i) {
    return '<div class="ks-kat-opsi' + (i === 0 ? ' aktif' : '') + '" role="option" id="ks-kat-opsi-' + i + '" data-nilai="' + ksEsc_(x.nilai) + '">' +
      '<span class="ks-kat-nama">' + ksEsc_(x.nilai) + '</span>' + (x.akun ? '<span class="ks-kat-akun">' + ksEsc_(x.akun) + '</span>' : '') +
      (x.ket ? '<span class="ks-kat-ket">' + ksEsc_(x.ket) + '</span>' : '') + '</div>';
  }).join("") : '<div class="ks-kat-kosong">Tidak ada kategori yang cocok dengan "' + ksEsc_(String(q).trim()) + '".</div>';
  box.classList.remove("hidden"); inp.setAttribute("aria-expanded", "true"); ksKatRuang_();
  if (hasil.length) inp.setAttribute("aria-activedescendant", "ks-kat-opsi-0"); else inp.removeAttribute("aria-activedescendant");
}
/** Daftar yang terbuka di form (kategori atau PO) berhenti di dasar form yang terlihat: di HP itu tepi atas papan ketik, di laptop tepi layarnya. Di kartu
 *  Pilih PO (#rjd-ml) daftarnya lepas dari kartunya (fixed), jadi letak dan lebarnya ikut ditulis di sini. */
function ksKatRuang_() {
  const kartu = document.querySelector("#rjd-ml .ks-po .ks-kombo-daftar:not(.hidden)"), v = window.visualViewport;
  if (kartu) {
    const r = kartu.closest(".ks-po-baris").getBoundingClientRect(), y = r.bottom + 4, bawah = v ? v.offsetTop + v.height : window.innerHeight;
    Object.assign(kartu.style, { left: r.left - 2 + "px", top: y + "px", width: r.width + 4 + "px", maxHeight: Math.max(150, Math.min(320, Math.floor(bawah - y - 12))) + "px" }); return;
  }
  const wadah = document.getElementById("ks-catat"), box = wadah && wadah.querySelector(":is(.ks-kat-daftar, .ks-kombo-daftar):not(.hidden)"); if (!box) return;
  const ruang = wadah.getBoundingClientRect().bottom - box.getBoundingClientRect().top - 12;
  box.style.maxHeight = Math.max(150, Math.min(320, Math.floor(ruang))) + "px";
}
function ksKatTombol_(e) {
  const box = document.getElementById("ks-kat-daftar"), inp = document.getElementById("ks-kat-cari"); if (!box || !inp) return;
  const opsi = box.querySelectorAll(".ks-kat-opsi"), buka = !box.classList.contains("hidden");
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    if (!buka) { ksKatRender_(inp.value); return; }
    if (!opsi.length) return;
    KS_KAT_AKTIF = (KS_KAT_AKTIF + (e.key === "ArrowDown" ? 1 : opsi.length - 1)) % opsi.length;
    for (let i = 0; i < opsi.length; i++) opsi[i].classList.toggle("aktif", i === KS_KAT_AKTIF);
    inp.setAttribute("aria-activedescendant", opsi[KS_KAT_AKTIF].id);
    if (opsi[KS_KAT_AKTIF].scrollIntoView) opsi[KS_KAT_AKTIF].scrollIntoView({ block: "nearest" });
  } else if (e.key === "Enter") {
    if (buka && opsi.length) { e.preventDefault(); ksKatPilih_(opsi[KS_KAT_AKTIF].getAttribute("data-nilai")); }
  } else if (e.key === "Escape") {
    if (buka) { e.preventDefault(); ksKatTutup_(); ksKatSinkron_(true); }
  }
}
function ksKatTutup_() {
  const box = document.getElementById("ks-kat-daftar"), inp = document.getElementById("ks-kat-cari");
  if (box) { box.classList.add("hidden"); box.innerHTML = ""; }
  if (inp) { inp.setAttribute("aria-expanded", "false"); inp.removeAttribute("aria-activedescendant"); }
}
function ksKatPilih_(nilai) {
  const sel = document.getElementById("ks-in-kategori"); if (!sel) return;
  sel.value = nilai;
  ksKatTutup_();
  sel.dispatchEvent(new Event("change", { bubbles: true }));   // -> ksPanduanKategori_ (pendengar KN-9) -> panduan + sinkron
  ksKatSinkron_(true);
}
/** Keluar dari kotak: teks = nama kategori (besar/kecil huruf bebas) -> dipilih; kosong -> kategori dikosongkan; selain itu
 *  kembali ke pilihan terakhir. */
function ksKatLepas_() {
  const inp = document.getElementById("ks-kat-cari"), sel = document.getElementById("ks-in-kategori");
  if (!inp || !sel || document.activeElement === inp) return;
  ksKatTutup_();
  const teks = ksKatNorm_(inp.value);
  if (!teks) {
    if (sel.value) { sel.value = ""; sel.dispatchEvent(new Event("change", { bubbles: true })); }
    ksKatSinkron_(true); return;
  }
  const sama = ksKatDaftar_().filter(function (x) { return ksKatNorm_(x.nilai) === teks; })[0];
  if (sama && sama.nilai !== sel.value) { ksKatPilih_(sama.nilai); return; }
  ksKatSinkron_(true);
}
/** Kotak ketik mengikuti <select>. Tanpa `paksa`, teks yang SEDANG diketik tidak ditimpa. */
function ksKatSinkron_(paksa) {
  const inp = document.getElementById("ks-kat-cari"), sel = document.getElementById("ks-in-kategori");
  if (!inp || !sel) return;
  if (!paksa && document.activeElement === inp) return;
  inp.value = sel.value;
}

/* ============================================================================
 * REF PO: PO-nya DIPILIH dari daftar, bukan diketik (15 Des 2026, butuh gs >= @516). Keputusan Femri hari itu: "Setuju memakai A" (daftar yang bisa dicari,
 * satu nota boleh dipecah), "Pilihan Bersama" untuk belanja yang dipakai semua line, dan "Aksesoris lama jadi Bersama".
 * Berlaku untuk kategori yang ditandai server `wajibPO` (subkon, sablon & bordir, kain, aksesoris, refund belanja produksi); `bolehBersama` = aksesoris dan
 * refundnya. Kategori tanpa tanda itu, dan server lama, memakai kotak Ref biasa seperti sebelumnya.
 *
 * Kotak Ref yang asli TETAP penyimpan nilainya (#ks-in-ref, #ks-ub-ref, #rjd-ml-ref): Simpan, Koreksi, dan kode lain membaca dan menulis ke sana. Bentuk
 * teksnya milik server (kas-po.js): "261029/Nama", "Bersama", atau "261029/Nama=1500000; Bersama=250000". Pemilihnya satu, ksPoBuat_, dipasang di tiga
 * tempat: form Catat transaksi, panel Ubah catatan (finance), dan kartu "Pilih PO" untuk transaksi lama yang belum menyebut PO.
 * Isian yang belum lengkap ditulis berakhiran "belum lengkap": server pasti menolaknya, jadi ia tidak bisa tersimpan sebagai alokasi yang salah.
 * Daftar PO yang gagal dimuat tidak menghalangi pencatatan: kotak Ref biasa muncul lagi, ID-nya ditulis tangan, dan server yang memeriksa. jalan226.
 * ========================================================================== */
const KS_PO = { daftar: null, peta: {}, opsi: "", bersama: "Bersama", sejak: 0, memuat: false, gagal: "" };
const KS_PO_SEGAR_MS = 5 * 60 * 1000;   // daftar yang lebih tua dimuat ulang saat formnya dibuka
let KS_PO_FORM = null, KS_PO_UBAH = null, KS_PO_KARTU = null;

function ksPoPerlu_() { return ((KS_DATA && KS_DATA.kategori) || []).some(function (k) { return k.wajibPO === true; }); }
function ksPoKategori_(arah, nama) { return ((KS_DATA && KS_DATA.kategori) || []).filter(function (k) { return k.wajibPO === true && k.arah === arah && k.kategori === nama; })[0] || null; }

/** Daftar PO dari server. Dimuat begitu form dibuka, supaya sudah ada saat kategorinya dipilih. Pemuatan ulang yang gagal membiarkan daftar lama dipakai. */
function ksPoMuat_(paksa) {
  if (KS_PO.memuat || !ksPoPerlu_() || (!paksa && KS_PO.daftar && Date.now() - KS_PO.sejak < KS_PO_SEGAR_MS)) return;
  KS_PO.memuat = true; KS_PO.gagal = "";
  ksKirim_("getPilihanPOKas").then(ksPoTerima_, function (e) { KS_PO.gagal = e instanceof TypeError ? "sambungan ke server terputus" : String((e && e.message) || e); })
    .then(function () { KS_PO.memuat = false; ksPoSegarkan_(); });   // galat menggambar sengaja tidak ditangkap: ia bukan kegagalan memuat
}
/** PO yang berjalan dulu, lalu Selesai, lalu Cancel; di dalamnya urutan server: terbaru di atas. */
function ksPoTerima_(d) {
  const tingkat = function (x) { const s = String(x.status || "").toLowerCase(); return s === "cancel" ? 2 : s === "selesai" ? 1 : 0; };
  KS_PO.daftar = (d.po || []).map(function (x, i) { return { x: x, i: i }; }).sort(function (a, b) { return tingkat(a.x) - tingkat(b.x) || a.i - b.i; }).map(function (y) { return y.x; });
  KS_PO.peta = Object.create(null); KS_PO.daftar.forEach(function (x) { KS_PO.peta[x.id] = x; });
  KS_PO.opsi = KS_PO.daftar.map(function (x) { return '<option value="' + ksEsc_(x.id) + '">' + ksEsc_(x.id) + '</option>'; }).join("");
  KS_PO.bersama = d.bersama || "Bersama"; KS_PO.sejak = Date.now(); KS_PO.gagal = "";
}
/** Daftarnya baru tiba, atau gagal. Tidak memuat lagi dari sini: daftar yang gagal akan diminta ulang tanpa henti. */
function ksPoSegarkan_() {
  if (KS_PO_FORM && KS_PO_FORM.kategori) { ksPoSamakan_(KS_PO_FORM); ksPoTulis_(KS_PO_FORM); ksRefSinkron_(); }
  [KS_PO_UBAH, KS_PO_KARTU].forEach(function (st) { if (st && st.wadah.isConnected) ksPoSamakan_(st); });
}
/** Status dan klien satu pilihan: ditulis di daftarnya, ikut dicari, dan diulang di bawah kotaknya. Nama pesanan hanya kalau belum ada di ID-nya. */
function ksPoMeta_(v) {
  if (v === KS_PO.bersama) return { akun: "", ket: "Dipakai semua line, dibagi ke semua PO" };
  const x = KS_PO.peta[v]; if (!x) return null;
  return { akun: x.status, ket: [x.klien, v.indexOf(x.pesanan || "") === -1 ? x.pesanan : ""].filter(Boolean).join(" · ") };
}
/** Teks Ref -> baris pemilih; null kalau ada bagiannya yang bukan PO di daftar (atau Bersama di kategori yang tidak membolehkannya). */
function ksPoBaca_(teks, bolehBersama) {
  const pecah = /[=;]/.test(teks), baris = (pecah ? teks.split(";").map(function (s) { return s.trim(); }).filter(Boolean) : [teks]).map(function (s) {
    const m = pecah ? /^(.+?)\s*=\s*(\d+(?:\.\d{1,2})?)$/.exec(s) : [s, s, ""]; if (!m) return null;
    const bersama = m[1].toLowerCase() === KS_PO.bersama.toLowerCase();
    return (bersama ? bolehBersama : KS_PO.peta[m[1]]) ? { po: bersama ? KS_PO.bersama : m[1], jml: m[2] ? ksRp(Number(m[2])) : "" } : null;
  });
  if (!baris.length || !baris.every(Boolean)) return null;
  if (baris.length === 1) baris[0].jml = "";
  return baris;
}

/** Isian pemilih dihitung -> { teks untuk kotak Ref, sebab ("" = siap disimpan), galat: sebabnya kesalahan dan bukan petunjuk, sisa: bagian kotak jumlah yang
 *  dikosongkan }. Satu kotak jumlah boleh kosong: ia mendapat sisa notanya, dan ikut berubah kalau Jumlah-nya diganti. */
function ksPoHitung_(st) {
  const b = st.baris, total = Number(st.o.jumlah()) || 0, bulat = function (n) { return Math.round(n * 100) / 100; };
  if (b.length === 1) return { teks: b[0].po || st.mentah, galat: false, sisa: 0, sebab: b[0].po ? "" : !KS_PO.daftar ? "Daftar PO masih dimuat, tunggu sebentar."
    : "Pilih PO-nya" + (st.o.bersama() ? ", atau Bersama kalau dipakai semua line." : ".") };
  const n = b.map(function (x) { return x.jml.trim() ? ksParseRp_(x.jml) : null; }), kosong = n.filter(function (x) { return x === null; }).length;
  const sisa = bulat(total - n.reduce(function (t, x) { return t + (x || 0); }, 0)), salah = b.filter(function (x, i) { return n[i] !== null && isNaN(n[i]); })[0];
  let sebab = "", galat = true;
  if (salah) sebab = ksGalatRp_(salah.jml);
  else if (n.some(function (x) { return x !== null && x <= 0; })) sebab = "Jumlah tiap PO harus lebih dari 0.";
  else if (b.some(function (x, i) { return x.po && b.some(function (y, j) { return j < i && y.po === x.po; }); })) sebab = "PO yang sama dipilih dua kali.";
  else if (total <= 0) { sebab = "Isi Jumlah notanya dulu."; galat = false; }
  else if (sisa < 0) sebab = "Lebih Rp\u00a0" + ksRp(-sisa) + " dari Jumlah.";
  else if (kosong > 1) { sebab = "Isi jumlahnya, satu boleh kosong untuk sisanya."; galat = false; }
  else if (kosong && !sisa) sebab = "Jumlahnya sudah habis terbagi, satu baris belum kebagian.";
  else if (!kosong && sisa) sebab = "Kurang Rp\u00a0" + ksRp(sisa) + " dari Jumlah.";
  else if (!b.every(function (x) { return x.po; })) { sebab = "Pilih PO di tiap baris."; galat = false; }
  const bagian = b.map(function (x, i) { const v = n[i] === null ? (kosong === 1 && sisa > 0 ? sisa : 0) : n[i]; return x.po + (v > 0 ? "=" + v : ""); }).filter(Boolean);
  return { teks: b.some(function (x) { return x.po || x.jml.trim(); }) ? bagian.join("; ") + (sebab ? "; belum lengkap" : "") : st.mentah, sebab: sebab, galat: galat && !!sebab, sisa: kosong === 1 && sisa > 0 ? sisa : 0 };
}
/** Pilihan -> kotak Ref, dan kalimat di bawahnya. Menjawab sebab belum lengkap ("" = boleh disimpan). */
function ksPoTulis_(st) {
  if (st.bentuk === "gagal") return st.o.ref.value.trim() ? "" : "Tulis ID PO-nya di kotak Ref" + (st.o.bersama() ? ", atau Bersama kalau dipakai semua line." : ".");
  const h = ksPoHitung_(st); st.o.ref.value = st.tulis = h.teks; ksPoKet_(st, h); return h.sebab;
}
function ksPoKet_(st, h) {
  const ket = st.wadah.querySelector(".ks-po-ket"), satu = st.baris.length === 1, po = st.baris[0].po, m = satu && po ? ksPoMeta_(po) : null; if (!ket) return;
  ket.textContent = !satu ? h.sebab || (h.sisa ? "Kotak yang kosong mendapat sisanya, Rp\u00a0" + ksRp(h.sisa) + "." : "Pas dengan Jumlah.") : m ? [m.ket, m.akun].filter(Boolean).join(" · ") : !KS_PO.daftar ? "Memuat daftar PO..." : st.mentah ? 'Ref lama "' + st.mentah + '" bukan ID PO.' : "";
  ket.classList.toggle("galat", h.galat || (satu && !m && !!KS_PO.daftar && !!st.mentah));
  st.wadah.querySelectorAll(".ks-po-jml").forEach(function (x) { x.placeholder = h.sisa ? ksRp(h.sisa) : "Jumlah"; });
  // Kotak yang sempit memotong ujung ID-nya, padahal ujung itulah yang membedakan dua PO seorder (A33 / A34): yang terpotong ditulis utuh di bawahnya.
  st.wadah.querySelectorAll(".ks-po-baris").forEach(function (x, i) {
    const c = x.querySelector(".ks-kombo-input"); x.querySelector(".ks-po-utuh").textContent = st.baris[i].po && c.scrollWidth > c.clientWidth + 1 ? st.baris[i].po : "";
  });
}

/** Satu pemilih PO. o = { id: awalan ID-nya, ref: kotak Ref yang menyimpan nilainya, jumlah(): angka notanya, bersama(): Bersama boleh dipilih,
 *  kotak(tampak): kotak Ref-nya sendiri perlu terlihat (daftar PO gagal dimuat), lepas(): tempat fokus sesudah PO dipilih dengan ketukan (boleh kosong) }.
 *  `mentah` = isi Ref yang bukan PO (nomor transfer di baris lama): ia tetap isinya sampai orang memilih PO. */
function ksPoBuat_(wadah, o) {
  const st = { wadah: wadah, o: o, kategori: null, baris: [{ po: "", jml: "" }], mentah: "", tulis: null, baca: false, bentuk: "" };
  wadah.classList.add("ks-po"); wadah.setAttribute("role", "group"); wadah.setAttribute("aria-label", "Ref PO");
  wadah.addEventListener("change", function (e) { const i = e.target.getAttribute("data-po-ke"); if (i === null) return; st.baris[i].po = e.target.value; ksKomboSinkron_(e.target, true); ksPoTulis_(st); });
  wadah.addEventListener("input", function (e) { const i = e.target.getAttribute("data-jml-ke"); if (i === null) return; st.baris[i].jml = e.target.value; ksPoTulis_(st); });
  wadah.addEventListener("click", function (e) {
    const t = e.target.closest("[data-po-aksi]"), aksi = t && t.getAttribute("data-po-aksi"); if (!t) return;
    if (aksi === "ulang") { ksPoMuat_(true); ksPoSegarkan_(); return; }
    if (aksi === "tambah") st.baris.push({ po: "", jml: "" }); else st.baris.splice(Number(t.getAttribute("data-ke")), 1);
    if (st.baris.length === 1) st.baris[0].jml = "";   // kembali satu PO: seluruh notanya
    ksPoGambar_(st); ksPoTulis_(st);
    // Barisnya digambar ulang, jadi fokusnya hilang. Laptop: langsung ke kotak PO yang baru. Layar sentuh: ke tombolnya, papan ketik tidak muncul sebelum diminta.
    const baru = aksi === "tambah" && !(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    const tuju = baru ? document.getElementById(o.id + "-" + (st.baris.length - 1) + "-cari") : wadah.querySelector('[data-po-aksi="tambah"]'); if (tuju) tuju.focus();
  });
  return st;
}
/** Kotak Ref yang diisi kode lain (Koreksi, baris lama) atau diketik orang di kategori lain dibaca jadi pilihan. Pilihan yang tidak berlaku lagi dilepas:
 *  PO yang hilang dari daftar, dan Bersama sesudah kategorinya jadi kain. */
function ksPoSamakan_(st) {
  const v = st.o.ref.value.trim();
  if (v !== st.tulis) { st.mentah = st.tulis = v; st.baca = !!v; }
  if (KS_PO.daftar) {
    if (st.baca) { const b = ksPoBaca_(st.mentah, st.o.bersama()); st.baca = false; if (b) { st.baris = b; st.mentah = ""; } }
    st.baris.forEach(function (x) { if (x.po && !(x.po === KS_PO.bersama ? st.o.bersama() : KS_PO.peta[x.po])) x.po = ""; });
  }
  ksPoGambar_(st);
}
/** Markupnya ditulis ulang hanya kalau jumlah barisnya berganti: daftar PO yang tiba selagi orang mengetik tidak boleh menghapus ketikannya. */
function ksPoGambar_(st) {
  const gagal = !KS_PO.daftar && !KS_PO.memuat && !!KS_PO.gagal, bentuk = gagal ? "gagal" : String(st.baris.length), w = st.wadah, id = st.o.id, pecah = st.baris.length > 1;
  if (st.bentuk !== bentuk) {
    st.bentuk = bentuk; w.classList.toggle("ks-po-pecahan", pecah && !gagal);
    w.innerHTML = '<span class="ks-po-label">Ref PO</span>' + (gagal ? '<p class="ks-po-gagal"><span></span> <button type="button" class="ks-po-tautan" data-po-aksi="ulang">Coba lagi</button></p>'
      : st.baris.map(function (x, i) {
        return '<div class="ks-po-baris"><select id="' + id + '-' + i + '" data-po-ke="' + i + '" aria-label="' + (pecah ? 'PO ke-' + (i + 1) : 'PO untuk nota ini') + '"></select>' + (pecah ?
          '<input class="ks-po-jml" type="text" inputmode="numeric" autocomplete="off" data-jml-ke="' + i + '" aria-label="Jumlah untuk PO ke-' + (i + 1) + '" value="' + ksEsc_(x.jml) + '">' +
          '<button type="button" class="ks-po-hapus" data-po-aksi="hapus" data-ke="' + i + '" aria-label="Hapus PO ke-' + (i + 1) + '">' + KS_IKON_SILANG + '</button>' : "") + '<span class="ks-po-utuh"></span></div>';
      }).join("") + '<div class="ks-po-kaki"><span class="ks-po-ket" role="status"></span><button type="button" class="ks-po-tautan" data-po-aksi="tambah">' + (pecah ? "Tambah PO" : "Pecah ke beberapa PO") + '</button></div>');
    if (!gagal) st.baris.forEach(function (x, i) {
      ksKomboPasang_(document.getElementById(id + "-" + i), { meta: ksPoMeta_, contoh: "Cari PO atau klien", ketik: true, lepas: st.o.lepas,
        boleh: function (v) { return !st.baris.some(function (y, j) { return j !== i && y.po === v; }); },   // PO yang sudah dipakai baris lain tidak ditawarkan lagi
        kosong: function () { return !KS_PO.daftar ? "Memuat daftar PO..." : "Tidak ada PO yang cocok."; } });
    });
    st.o.kotak(gagal);
  }
  if (gagal) { w.querySelector(".ks-po-gagal > span").textContent = "Daftar PO tidak termuat: " + KS_PO.gagal.replace(/\.$/, "") + ". Tulis ID PO-nya di kotak Ref, atau"; return; }
  const versi = KS_PO.sejak + (st.o.bersama() ? "b" : "");
  st.baris.forEach(function (x, i) {
    const sel = document.getElementById(id + "-" + i);
    if (sel.dataset.versi !== versi) { sel.innerHTML = (KS_PO.daftar && st.o.bersama() ? '<option value="' + ksEsc_(KS_PO.bersama) + '">' + ksEsc_(KS_PO.bersama) + '</option>' : "") + KS_PO.opsi; sel.dataset.versi = versi; }
    sel.value = x.po; sel.dispatchEvent(new Event("ks-segar"));
  });
  ksPoKet_(st, ksPoHitung_(st));
}

/** Form Catat transaksi: bloknya dipasang sekali (ksRapikanForm_), di antara Jumlah dan Keterangan. */
function ksPoFormPasang_(sebelum) {
  const el = document.createElement("div"), jml = document.getElementById("ks-in-jumlah"); el.id = "ks-po"; el.className = "hidden"; sebelum.parentNode.insertBefore(el, sebelum);
  KS_PO_FORM = ksPoBuat_(el, { id: "ks-po", ref: document.getElementById("ks-in-ref"), jumlah: function () { return ksParseRp_(jml.value); }, kotak: ksRefSinkron_,
    bersama: function () { return !!(KS_PO_FORM.kategori && KS_PO_FORM.kategori.bolehBersama); },
    lepas: function () { document.getElementById("ks-catat").focus({ preventScroll: true }); } });   // fokus yang jatuh ke halaman membuat Esc tidak sampai lagi ke form
  jml.addEventListener("input", function () { if (KS_PO_FORM.kategori) ksPoTulis_(KS_PO_FORM); });
}
/** Dipanggil tiap kategorinya berganti (ksPanduanKategori_). Pilihan PO ditahan selagi orang melihat kategori lain, dan kotak Ref kembali ke isinya sendiri. */
function ksPoFormSinkron_() {
  const st = KS_PO_FORM; if (!st) return;
  const dulu = st.kategori, arah = (document.querySelector('input[name="ks-arah"]:checked') || {}).value || "Keluar";
  st.kategori = ksPoKategori_(arah, document.getElementById("ks-in-kategori").value); st.wadah.classList.toggle("hidden", !st.kategori);
  if (st.kategori) { ksPoMuat_(); ksPoSamakan_(st); ksPoTulis_(st); }
  else if (dulu && st.o.ref.value.trim() === st.tulis) st.o.ref.value = st.tulis = st.mentah;
}
/** Sesudah Simpan, batal koreksi, atau form dipakai transaksi lain. */
function ksPoKosong_(st) {
  if (!st) return; st.baris = [{ po: "", jml: "" }]; st.mentah = st.tulis = ""; st.baca = false;
  if (st.kategori) ksPoGambar_(st); else st.bentuk = "";
}

/** Isi baris Ref di rincian buku kas: nota yang dipecah ditulis satu PO per baris, dan belanja yang seharusnya ber-PO tetapi belum disebut begitu. */
function ksPoRincian_(t, berlaku) {
  const k = ksPoKategori_(t.arah, t.kategori), ref = String(t.ref || "").trim(); if (!k) return ref ? ["Ref", ksEsc_(ref)] : null;
  if (!ref) return berlaku && !k.bolehBersama ? ["Ref PO", '<span class="ks-awas">belum dipilih</span>'] : null;
  const bagian = ref.split(";").map(function (s) { return /^\s*(.+?)\s*=\s*(\d+(?:\.\d{1,2})?)\s*$/.exec(s); });
  if (bagian.every(Boolean)) return ["Ref PO", bagian.map(function (m) { return '<span class="ks-rd-po">' + ksEsc_(m[1]) + ' <b>' + ksRp(Number(m[2])) + '</b></span>'; }).join("")];
  return [/^\d{6}\/|^bersama$/i.test(ref) ? "Ref PO" : "Ref", ksEsc_(ref)];   // nomor transfer di baris lama bukan PO
}

/* ---------- Transaksi lama yang belum menyebut PO: daftar di kartu Biaya & margin per PO, untuk finance ----------
 * `perluPO` (kain, sablon & bordir, subkon) tidak masuk biaya PO mana pun sampai PO-nya dipilih; `bersamaOtomatis` (aksesoris) sementara itu dihitung Bersama.
 * Dimuat bersama rekapnya. Yang dipilih di sini disimpan lewat Ubah catatan: baris kasnya tidak bergerak, dan alasannya tercatat di Log Ubah Kas. */
let KS_PO_SISA = null, KS_PO_SISA_URUT = 0;
const KS_PO_SISA_BUKA = {};
function ksPoSisaMuat_() {
  const urut = ++KS_PO_SISA_URUT; if (!ksPoPerlu_() || !KS_DATA.bisaFinance) { KS_PO_SISA = null; return; }
  ksKirim_("getPilihanPOKas", { baris: true }).then(function (d) { ksPoTerima_(d); return { perluPO: d.perluPO || [], bersamaOtomatis: d.bersamaOtomatis || [] }; },
    function (e) { return { gagal: e instanceof TypeError ? "sambungan ke server terputus" : String((e && e.message) || e) }; })
    .then(function (x) { if (urut === KS_PO_SISA_URUT) { KS_PO_SISA = x; ksPoSisaGambar_(); } });
}
function ksPoSisaGambar_() {
  const el = document.getElementById("ks-po-sisa"), s = KS_PO_SISA; if (!el) return;
  if (!s) { el.innerHTML = ""; return; }
  if (s.gagal) { el.innerHTML = '<p class="ks-info">Daftar transaksi kas tanpa PO tidak termuat: ' + ksEsc_(s.gagal.replace(/\.$/, "")) + '. <button type="button" class="ks-po-tautan" onclick="ksPoSisaMuat_()">Coba lagi</button></p>'; return; }
  const kel = function (kunci, judul, ket) {
    const b = s[kunci]; if (!b.length) return "";
    const rp = b.reduce(function (t, x) { return t + (x.arah === "Masuk" ? -1 : 1) * x.jumlah; }, 0);
    return '<details class="ks-po-sisa-kel ks-po-sisa-' + kunci + '"' + (KS_PO_SISA_BUKA[kunci] ? ' open' : '') + ' ontoggle="KS_PO_SISA_BUKA.' + kunci + '=this.open"><summary><b>' + b.length + ' ' + judul + '</b> <span>Rp ' + ksRp(rp) + ' ' + ket + '</span></summary><ul>' +
      b.map(function (x) {
        return '<li data-id="' + ksEsc_(x.id) + '"><div class="ks-po-sisa-isi"><b>' + ksEsc_(x.kategori) + '</b><span>' + [ksEsc_(ksPoTgl_(x.tanggal)), ksEsc_(x.pihak), ksEsc_(x.keterangan)].filter(Boolean).join(" · ") + '</span>' +
          (x.ref ? '<span>Ref sekarang: ' + ksEsc_(x.ref) + '</span>' : '') + '</div><b class="ks-po-sisa-rp">' + (x.arah === "Masuk" ? "+" : "") + ksRp(x.jumlah) + '</b>' +
          '<button type="button" class="ks-btn" onclick="ksPoPilih(\'' + rjdAttrJs_(x.id) + '\')">Pilih PO</button></li>';
      }).join("") + '</ul></details>';
  };
  el.innerHTML = kel("perluPO", "transaksi kas belum menyebut PO", "belum masuk ke biaya PO mana pun") + kel("bersamaOtomatis", "belanja aksesoris dihitung Bersama", "dibagi ke semua PO selama PO-nya belum dipilih");
}
function ksPoTgl_(iso) { return iso ? ksTgl(iso) + " " + iso.slice(0, 4) : ""; }
/** Kartu "Pilih PO" satu transaksi lama. Yang berubah hanya Ref-nya. */
function ksPoPilih(id) {
  const x = KS_PO_SISA && (KS_PO_SISA.perluPO || []).concat(KS_PO_SISA.bersamaOtomatis || []).filter(function (y) { return y.id === id; })[0]; if (!x) return;
  const k = ksPoKategori_(x.arah, x.kategori) || {}, kabar = function (teks) { if (typeof rjdCariKabar_ === "function") rjdCariKabar_(teks, true, 9000); };
  const el = rjdKartu_({ id: "ks-po-kartu", judul: "Pilih PO", siapa: "<b>" + ksEsc_(x.kategori) + " · Rp " + ksRp(x.jumlah) + "</b><br>" + [ksEsc_(ksPoTgl_(x.tanggal)), ksEsc_(x.pihak), ksEsc_(x.keterangan)].filter(Boolean).join(" · "),
    isian: [{ nama: "ref", label: "Ref", wajib: false, awal: x.ref }, { nama: "alasan", label: "Alasan", awal: "Melengkapi PO", min: KS_ALASAN_UBAH_MIN }], fokus: false, utama: true, tombol: "Simpan", diLuar: kabar,
    periksa: function (n) { const sebab = ksPoTulis_(KS_PO_KARTU); n.ref = ref.value.trim(); return sebab || (n.ref === String(x.ref || "").trim() ? "Pilih PO-nya dulu." : ""); },
    kirim: function (n) {
      return ksKirim_("ubahCatatanKas", { id: x.id, perubahan: { ref: n.ref, alasan: n.alasan } }).then(function () {
        ["perluPO", "bersamaOtomatis"].forEach(function (g) { if (KS_PO_SISA && KS_PO_SISA[g]) KS_PO_SISA[g] = KS_PO_SISA[g].filter(function (y) { return y.id !== x.id; }); });
        ksPoSisaGambar_(); ksBiayaPesan_(x.kategori + " Rp " + ksRp(x.jumlah) + " sekarang ber-Ref " + n.ref + ". Rekapnya ikut berubah sesudah Hitung ulang.", false);
        if ((KS_DATA.transaksi || []).some(function (t) { return t.id === x.id; })) ksMuat(KS_BULAN, { sesudahTulis: true });   // barisnya sedang tampil di buku kas
        return true;
      }, function (e) {
        if (!(e instanceof TypeError)) return e.message;
        ksPoSisaMuat_(); return "Jawaban server tidak sampai. Daftarnya dimuat ulang. Tutup kartu ini, lalu lihat apakah transaksinya masih ada di sana.";
      });
    } });
  const ref = document.getElementById("rjd-ml-ref"), medan = ref.parentNode, wadah = document.createElement("div"); wadah.id = "ks-po-k"; wadah.className = "rjd-beli-field";
  medan.parentNode.insertBefore(wadah, medan); medan.classList.add("hidden");
  wadah.addEventListener("change", function () { rjdMlPesan_(""); });
  el.firstChild.onscroll = ksKatRuang_; if (window.visualViewport) window.visualViewport.onresize = ksKatRuang_;   // daftarnya lepas dari kartu: ikut kotaknya, dan berhenti di atas papan ketik
  KS_PO_KARTU = ksPoBuat_(wadah, { id: "ks-po-k", ref: ref, jumlah: function () { return x.jumlah; }, bersama: function () { return !!k.bolehBersama; }, kotak: function (tampak) { medan.classList.toggle("hidden", !tampak); } });
  ksPoMuat_(); ksPoSamakan_(KS_PO_KARTU);
  if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) { if (document.activeElement && el.contains(document.activeElement)) document.activeElement.blur(); }
  else { const c = document.getElementById("ks-po-k-0-cari"); if (c) c.focus(); }
}

/**
 * Memperkecil satu File gambar di browser (maks 1280 px, JPEG 0,75) supaya unggahan ringan
 * dari HP. Mengembalikan Promise {base64, mime, nama}; ditolak kalau berkasnya bukan gambar.
 * @K14b: dipisah dari ksBuktiDipilih supaya panel pensil memakai JALUR YANG SAMA -- dua
 * implementasi pengecilan foto adalah cara salah satunya diam-diam mengirim 8 MB.
 */
function ksKecilkanFoto_(f) {
  return new Promise(function (ok, gagal) {
    const img = new Image(); const url = URL.createObjectURL(f);
    img.onload = function () {
      // @K17 WK-D1 (v362): galat di dalam onload TIDAK menolak promise-nya -- kanvas yang gagal
      // (gambar raksasa, memori HP habis) dulu berarti "Memperkecil foto..." selamanya.
      try {
        const maks = 1280; let w = img.width, h = img.height;
        if (w > maks || h > maks) { const r = Math.min(maks / w, maks / h); w = Math.round(w * r); h = Math.round(h * r); }
        const c = document.createElement("canvas"); c.width = w; c.height = h;
        c.getContext("2d").drawImage(img, 0, 0, w, h);
        const dataUrl = c.toDataURL("image/jpeg", 0.75);
        const base64 = dataUrl.split(",")[1];
        if (!base64) throw new Error("kanvas kosong");
        URL.revokeObjectURL(url);
        ok({ base64: base64, mime: "image/jpeg", nama: f.name, kb: Math.round(dataUrl.length * 0.75 / 1024) });
      } catch (eK) {
        URL.revokeObjectURL(url);
        gagal(new Error("Foto tidak bisa diperkecil di perangkat ini -- coba foto lain atau ukuran lebih kecil."));
      }
    };
    img.onerror = function () { URL.revokeObjectURL(url); gagal(new Error("File bukan gambar -- lewati atau pilih foto.")); };
    img.src = url;
  });
}

/** Foto bukti form utama. */
let KS_BUKTI_JALAN = false;   // fotonya masih diperkecil: ksSimpan menolak dulu, kalau tidak transaksinya tercatat tanpa foto
let KS_BUKTI_URUT = 0;   // foto yang selesai diperkecil SESUDAH form dikosongkan atau fotonya diganti = milik transaksi lain, dibuang
function ksBuktiDipilih(input) {
  const f = input.files && input.files[0], urut = ++KS_BUKTI_URUT;
  KS_BUKTI = null; KS_BUKTI_JALAN = !!f;
  if (!f) { ksBuktiInfo_(""); return; }
  ksBuktiInfo_("Memperkecil foto...");
  ksKecilkanFoto_(f)
    .then(function (b) { if (urut !== KS_BUKTI_URUT) return; KS_BUKTI_JALAN = false; KS_BUKTI = { base64: b.base64, mime: b.mime, nama: b.nama }; ksBuktiInfo_("Foto siap (" + b.kb + " KB)", "siap"); })
    .catch(function (e) { if (urut !== KS_BUKTI_URUT) return; KS_BUKTI_JALAN = false; ksBuktiInfo_(e.message, "galat"); });
}

/** @K14b: foto bukti dari panel pensil. */
function ksUbahFotoDipilih(input) {
  const f = input.files && input.files[0]; const info = document.getElementById("ks-ub-bukti-info");
  KS_UBAH_FOTO = null;
  if (!f) { if (info) info.textContent = ""; return; }
  if (info) info.textContent = "Memperkecil foto...";
  ksKecilkanFoto_(f)
    .then(function (b) { KS_UBAH_FOTO = { base64: b.base64, mime: b.mime }; if (info) info.textContent = "Foto siap (" + b.kb + " KB) -- tekan Simpan."; })
    .catch(function (e) { if (info) info.textContent = e.message; });
}

function ksPesan_(teks, galat) {
  const el = document.getElementById("ks-form-pesan"); if (!el) return;
  el.textContent = teks || ""; el.classList.toggle("ks-form-galat", !!galat); el.classList.toggle("hidden", !teks);
  if (KS_SIBUK && galat) KS_CATAT_GAGAL = teks;   // selagi mengirim, yang merah adalah penolakannya
  if (!teks) return;
  if (ksCatatTerbuka_()) el.scrollIntoView({ block: "nearest" });   // layar pendek: pesannya di bawah Simpan, di luar yang terlihat
  else if (typeof rjdCariKabar_ === "function") rjdCariKabar_(teks, galat, 9000);   // koreksi yang baru tersimpan, jawaban yang tiba sesudah formnya ditutup, batas buku dari panah bulan
}
/** @K17 WK-8 (v362): kategori dinonaktifkan di sheet sementara tab ini masih terbuka -- server
 *  menolak, tapi dropdown tetap menawarkannya sampai halaman dimuat ulang. Galat keluarga ini =
 *  daftar kategori di tab BASI, jadi dimuat ulang (ksRenderForm_ tidak mengosongkan isian). */
function ksGalatKategori_(e) { return /nonaktif|tidak ada untuk arah/i.test(String((e && e.message) || "")); }
function ksSibuk_(v) {
  KS_SIBUK = v; const b = document.getElementById("ks-btn-simpan"); if (!b) return;
  if (v && document.activeElement === b) document.getElementById("ks-catat").focus({ preventScroll: true });   // tombol yang mati selagi berfokus melempar fokusnya ke <body>: Esc tidak sampai lagi ke form
  b.disabled = v;
}

function ksSimpan() {
  if (KS_SIBUK) return;
  const arah = (document.querySelector('input[name="ks-arah"]:checked') || {}).value || "";
  const sebabPO = KS_PO_FORM && KS_PO_FORM.kategori ? ksPoTulis_(KS_PO_FORM) : "";   // menulis #ks-in-ref: dibaca di bawahnya
  const data = {
    tanggal: document.getElementById("ks-in-tanggal").value, arah: arah,
    akun: document.getElementById("ks-in-akun").value, akunTujuan: document.getElementById("ks-in-tujuan").value,
    kategori: document.getElementById("ks-in-kategori").value,
    jumlah: ksParseRp_(document.getElementById("ks-in-jumlah").value),   // @K16: "12,34" = 12.34, bukan 1234
    ref: document.getElementById("ks-in-ref").value.trim(), pihak: document.getElementById("ks-in-pihak").value.trim(),
    keterangan: document.getElementById("ks-in-ket").value.trim(),
    buktiBase64: KS_BUKTI ? KS_BUKTI.base64 : "", buktiMime: KS_BUKTI ? KS_BUKTI.mime : ""
  };
  if (!data.tanggal) { ksPesan_("Isi tanggal.", true); return; }
  // @K17 WK-1/2: ketikan yang tidak terbaca DITOLAK di sini, dengan pesan -- sebelum "Isi jumlah",
  // karena NaN juga falsy dan pesannya akan menyesatkan ("isi" padahal sudah diisi).
  if (isNaN(data.jumlah)) { ksPesan_(ksGalatRp_(document.getElementById("ks-in-jumlah").value), true); return; }
  if (!data.jumlah) { ksPesan_("Isi jumlah.", true); return; }
  if ((arah === "Masuk" || arah === "Keluar") && !data.kategori) { ksPesan_("Pilih kategori.", true); return; }
  if (sebabPO) { ksPesan_("Ref PO belum lengkap. " + sebabPO, true); return; }
  if (arah === "Transfer" && !data.akunTujuan) { ksPesan_("Pilih akun tujuan.", true); return; }
  if (KS_BUKTI_JALAN) { ksPesan_("Fotonya masih diperkecil. Tunggu sampai tombolnya bertuliskan Foto siap, lalu tekan Simpan lagi.", true); return; }
  // @K14: saat mengoreksi baris yang SUDAH berfoto, fotonya diwariskan server -- jangan tanya lagi.
  if (arah === "Keluar" && !KS_BUKTI && !(KS_KOREKSI && KS_KOREKSI.bukti) && !window.confirm("Tanpa foto bukti? Struk/nota sebaiknya difoto.")) return;
  if (KS_KOREKSI) { ksKirimKoreksi_(data); return; }
  ksSibuk_(true); ksPesan_("Menyimpan...");
  ksKirim_("simpanKas", { data: data })
    .then(function (res) {
      // @K17 WK-9: foto DIKIRIM tapi jawaban tidak membawa tautannya. gs >= @387 menolak sebelum
      // menulis, jadi ini lapis kedua -- tapi dulu bedanya cuma tiga kata yang hilang dari pesan sukses.
      const fotoHilang = !!data.buktiBase64 && !res.bukti && !res.kembar;
      if (typeof ksEsTercatat_ === "function" && ksEsTercatat_(res)) ksCatatTutup_();   // dibuka dari tab E-statement: kembali ke sana, pesannya melayang
      ksPesan_(fotoHilang ? "Tercatat, TAPI foto bukti GAGAL tersimpan -- unggah ulang lewat Ubah catatan di barisnya."
        : (res.kembar ? "Transaksi yang sama persis baru saja dicatat -- tidak digandakan." : "Tercatat: " + arah + " Rp " + ksRp(data.jumlah) + (data.kategori ? " (" + data.kategori + ")" : "") + (res.bukti ? " · bukti tersimpan" : "")), fotoHilang);
      ksFormKosongkan_();
      const bulanTrx = data.tanggal.slice(0, 7);
      // @K17 WK-5: tombol Simpan baru hidup SESUDAH baca-ulang selesai (ksMuat tidak pernah menolak).
      return ksMuat(bulanTrx, { sesudahTulis: true }).then(function () { ksSibuk_(false); });
    })
    .catch(function (e) {
      const jaringan = e instanceof TypeError;
      ksPesan_(jaringan ? "Jawaban server tidak sampai. Daftar dimuat ulang -- periksa apakah transaksinya sudah ada sebelum mencatat lagi." : e.message, true);
      if (jaringan) { ksMuat(data.tanggal.slice(0, 7), { sesudahTulis: true }).then(function () { ksSibuk_(false); }); return; }
      ksSibuk_(false);
      if (ksGalatKategori_(e)) ksMuat(KS_BULAN);   // @K17 WK-8
    });
}

/**
 * @K14 lapis A -- ubah keterangan / pihak / ref DI TEMPAT, lewat panel kecil di bawah
 * barisnya. Disuntik dari JS (pola KP-8): markup tabel memang dibangun JS. Hanya kolom
 * yang BERUBAH yang dikirim, dan kalau tidak ada yang berubah tidak ada permintaan sama
 * sekali -- servernya idempoten, tapi permintaan kosong tetap permintaan.
 *
 * @K17 BK-3 (v425, butuh gs >= @457): Pihak & Ref hanya finance/owner + ALASAN. Pihak menentukan saldo kasbon per
 * orang, Ref menentukan biaya per PO -- keduanya memindahkan rupiah antar sub-buku walau saldonya tidak bergerak.
 * Untuk peran lain kedua kotaknya tampil TERKUNCI (bukan disembunyikan: isinya tetap informasi), Keterangan & foto
 * tetap bisa diubah. Server menjaganya lagi, termasuk Ref yang mengikat tagihan supplier / slip gaji.
 */
const KS_ALASAN_UBAH_MIN = 5;
function ksUbahCatatan(btn) {
  const id = btn.getAttribute("data-id");
  const t = (KS_DATA.transaksi || []).filter(function (x) { return x.id === id; })[0];
  if (!t) return;
  const lama = document.querySelector("tr.ks-r-ubah"); if (lama) lama.remove();
  ksAksiTutup_();   // v364
  const rinci = btn.closest("tr.ks-r-rinci"); if (rinci) ksRinciBuka(rinci);   // isinya sekarang ada di kotak-kotak di bawahnya
  KS_UBAH_FOTO = null;   // foto milik panel sebelumnya tidak boleh ikut terkirim
  const tr = btn.closest("tr"); if (!tr) return;
  const kolom = tr.children.length;
  const fin = !!(KS_DATA && KS_DATA.bisaFinance);
  const kunci = fin ? '' : ' disabled title="Pihak &amp; Ref hanya bisa diubah finance/owner"';
  const kpo = fin ? ksPoKategori_(t.arah, t.kategori) : null;   // kategori biaya PO: Ref-nya dipilih dari daftar
  tr.insertAdjacentHTML("afterend",
    '<tr class="ks-r-ubah" data-id="' + ksEsc_(id) + '"><td colspan="' + kolom + '"><div class="ks-ubah-panel">' +
    '<label>Pihak<input id="ks-ub-pihak" type="text" value="' + ksEsc_(t.pihak) + '"' + kunci + '></label>' +
    '<label' + (kpo ? ' class="hidden"' : '') + '>Ref<input id="ks-ub-ref" type="text" value="' + ksEsc_(t.ref) + '"' + kunci + '></label>' + (kpo ? '<div id="ks-ub-po"></div>' : '') +
    '<label class="ks-ubah-ket">Keterangan<input id="ks-ub-ket" type="text" value="' + ksEsc_(t.keterangan) + '"></label>' +
    // @K14b: foto. Kalau baris sudah berfoto, tautannya ditampilkan dan foto baru MENGGANTINYA.
    '<label class="ks-ubah-foto">' + (t.bukti ? 'Ganti foto (<a href="' + ksEsc_(t.bukti) + '" target="_blank" rel="noopener" data-foto="' + ksEsc_(id) + '">lihat yang ada</a>)' : 'Tambah foto bukti') +
      '<input id="ks-ub-bukti" type="file" accept="image/*" onchange="ksUbahFotoDipilih(this)"><span id="ks-ub-bukti-info" class="ks-sub"></span></label>' +
    (fin ? '<label class="ks-ubah-alasan">Alasan (wajib kalau Pihak/Ref berubah)<input id="ks-ub-alasan" type="text" placeholder="mis. salah nama penerima kasbon"></label>'
         : '<span class="ks-ubah-catatan ks-sub">Pihak &amp; Ref hanya bisa diubah finance/owner.</span>') +
    '<span class="ks-ubah-aksi"><button id="ks-ub-simpan" class="ks-btn ks-btn-utama" type="button" onclick="ksUbahCatatanSimpan(\'' + ksEsc_(id) + '\')">Simpan</button> ' +
    '<button id="ks-ub-batal" class="ks-btn" type="button" onclick="document.querySelector(\'tr.ks-r-ubah\').remove()">Batal</button></span>' +
    '<div id="ks-ub-pesan" class="ks-sub"></div></div></td></tr>');
  const k = document.getElementById("ks-ub-ket"); if (k) k.focus();
  const ref = document.getElementById("ks-ub-ref");
  KS_PO_UBAH = !kpo ? null : ksPoBuat_(document.getElementById("ks-ub-po"), { id: "ks-ub-po", ref: ref, jumlah: function () { return t.jumlah; }, bersama: function () { return !!kpo.bolehBersama; },
    kotak: function (tampak) { ref.closest("label").classList.toggle("hidden", !tampak); } });
  if (kpo) { ksPoMuat_(); ksPoSamakan_(KS_PO_UBAH); }
}

function ksUbahCatatanSimpan(id) {
  const t = (KS_DATA.transaksi || []).filter(function (x) { return x.id === id; })[0];
  const pesan = document.getElementById("ks-ub-pesan");
  if (!t) return;
  const perubahan = {};
  [["pihak", "ks-ub-pihak"], ["ref", "ks-ub-ref"], ["keterangan", "ks-ub-ket"]].forEach(function (p) {
    const el = document.getElementById(p[1]);
    if (!el || el.disabled) return;   // @K17 BK-3: kotak terkunci (bukan finance) tidak pernah dikirim
    const v = String(el.value || "").trim();
    if (v !== String(t[p[0]] || "").trim()) perubahan[p[0]] = v;
  });
  if (perubahan.ref !== undefined && KS_PO_UBAH) {
    const sebab = ksPoTulis_(KS_PO_UBAH); if (sebab) { if (pesan) pesan.textContent = "Ref PO belum lengkap. " + sebab; return; }
    perubahan.ref = document.getElementById("ks-ub-ref").value.trim();
  }
  // @K14b: foto dihitung sebagai perubahan walau tidak ada teks yang berganti.
  if (KS_UBAH_FOTO) { perubahan.buktiBase64 = KS_UBAH_FOTO.base64; perubahan.buktiMime = KS_UBAH_FOTO.mime; }
  if (!Object.keys(perubahan).length) { if (pesan) pesan.textContent = "Tidak ada yang berubah."; return; }
  // @K17 BK-3: alasan dituntut di sini juga supaya penolakan server tidak jadi satu putaran jaringan. Alasan yang diisi
  // untuk perubahan Keterangan/foto saja ikut terkirim -- tercatat di Log Ubah Kas, tidak dituntut.
  const elAlasan = document.getElementById("ks-ub-alasan"), alasan = elAlasan ? String(elAlasan.value || "").trim() : "";
  if ((perubahan.pihak !== undefined || perubahan.ref !== undefined) && alasan.length < KS_ALASAN_UBAH_MIN) {
    if (pesan) pesan.textContent = "Alasan wajib (minimal " + KS_ALASAN_UBAH_MIN + " huruf) untuk mengubah Pihak/Ref.";
    if (elAlasan) elAlasan.focus();
    return;
  }
  if (alasan) perubahan.alasan = alasan;
  const btn = document.getElementById("ks-ub-simpan"); if (btn) btn.disabled = true;
  if (pesan) pesan.textContent = "Menyimpan...";
  ksKirim_("ubahCatatanKas", { id: id, perubahan: perubahan })
    .then(function (res) {
      const fotoHilang = !!perubahan.buktiBase64 && !(res && res.bukti);   // @K17 WK-9
      KS_UBAH_FOTO = null;
      return ksMuat(KS_BULAN, { sesudahTulis: true }).then(function () {
        if (fotoHilang) window.alert("Catatan tersimpan, TAPI foto TIDAK tersimpan -- coba unggah lagi lewat Ubah catatan.");
      });
    })
    .catch(function (e) {
      // @K17 WK-4 (v362): jawaban hilang (TypeError) = server MUNGKIN sudah menulis. Dulu tombolnya
      // dinyalakan lagi dengan pesan mentah "Failed to fetch"; klik ulang dengan foto = berkas Drive
      // kedua + baris Log Bukti kedua. Sekarang sama dengan ksSimpan: beri tahu, lalu BACA ULANG.
      // Tombolnya sengaja TIDAK dihidupkan -- panelnya hilang bersama render ulang tabel.
      if (e instanceof TypeError) {
        window.alert("Jawaban server tidak sampai. Daftar dimuat ulang -- periksa barisnya dulu sebelum menyimpan lagi.");
        ksMuat(KS_BULAN, { sesudahTulis: true }); return;
      }
      if (btn) btn.disabled = false; if (pesan) pesan.textContent = e.message;
    });
}

/**
 * @K14 lapis B -- KOREKSI: form catat diisi nilai baris lama, orang mengubah yang salah,
 * lalu Simpan mengirim koreksiKas (pembalik + pengganti di server). Rasanya seperti edit;
 * baris lama tidak pernah disentuh. Kalau bulannya sudah ditutup, tanggal diisi HARI INI:
 * server menolak pengganti bertanggal di bulan tertutup (@342), jadi jangan menawarkan
 * nilai yang pasti ditolak.
 */
function ksKoreksi(btn) {
  const id = btn.getAttribute("data-id");
  const t = (KS_DATA.transaksi || []).filter(function (x) { return x.id === id; })[0];
  // @K17 WK-D4 (v362): selama kirim berjalan form TIDAK boleh ditimpa -- `.then` koreksi yang
  // sedang berjalan memanggil ksBatalKoreksi() dan akan menghapus keadaan koreksi yang baru.
  if (!t || !ksFormLepas_()) return;
  ksAksiTutup_();   // v364
  const radio = document.querySelector('input[name="ks-arah"][value="' + t.arah + '"]');
  if (radio) { radio.checked = true; ksFormArahBerubah(); }
  const isi = function (elId, v) { const el = document.getElementById(elId); if (el) el.value = v; };
  isi("ks-in-tanggal", KS_DATA.tertutup ? ksHariIni_() : t.tanggal);
  isi("ks-in-akun", t.akun); isi("ks-in-tujuan", t.akunTujuan || "");
  isi("ks-in-kategori", t.kategori); isi("ks-in-jumlah", ksRpIsian_(t.jumlah));   // @K16: koma desimal
  isi("ks-in-ref", t.ref); isi("ks-in-pihak", t.pihak); isi("ks-in-ket", t.keterangan);
  ksPanduanKategori_();
  // @K17 WK-8: nilai yang dipasang ke <select> yang tidak memuatnya hilang DIAM-DIAM (select
  // kosong terbaca "belum diisi"). Kategori lama yang sudah nonaktif disebut namanya.
  const selKat = document.getElementById("ks-in-kategori");
  const katHilang = !!t.kategori && (t.arah === "Masuk" || t.arah === "Keluar") && !!selKat && selKat.value !== t.kategori;
  KS_KOREKSI = { id: id, bukti: t.bukti || "", tanggal: t.tanggal };
  let bar = document.getElementById("ks-koreksi-bar");
  if (!bar) {
    const wrap = document.getElementById("ks-form-wrap");
    if (!wrap) return;
    bar = document.createElement("div"); bar.id = "ks-koreksi-bar"; bar.className = "ks-koreksi-bar";
    wrap.insertBefore(bar, wrap.querySelector(".ks-form"));
  }
  bar.innerHTML = 'Mengoreksi <b class="ks-mono">' + ksEsc_(id) + '</b> -- ubah yang salah, lalu Simpan koreksi. Baris lama dibalik otomatis, tidak dihapus.' +
    (KS_DATA.tertutup ? " Bulan ini sudah ditutup: koreksinya bertanggal hari ini." : "") +
    (katHilang ? ' <b id="ks-koreksi-kat-hilang">Kategori lama "' + ksEsc_(t.kategori) + '" sudah tidak aktif -- pilih penggantinya.</b>' : "") +
    ' <button id="ks-koreksi-batal" class="ks-btn ks-btn-kecil-netral" type="button" onclick="ksBatalKoreksi()">Batalkan koreksi</button>';
  const simpan = document.getElementById("ks-btn-simpan"); if (simpan) simpan.textContent = "Simpan koreksi";
  ksTandaiKoreksi_(); ksCatatBuka_();   // formnya melayang di atas daftar; dulu halamannya yang digulir ke form di atas
}

/** Form kosong yang siap untuk transaksi baru: koreksinya dilupakan, isiannya dikosongkan. */
function ksKoreksiLepas_() {
  const tadi = KS_KOREKSI; KS_KOREKSI = null;
  const bar = document.getElementById("ks-koreksi-bar"); if (bar) bar.remove();
  const simpan = document.getElementById("ks-btn-simpan"); if (simpan) simpan.textContent = "Simpan";
  ksFormKosongkan_();
  // Tanggal ikut dikembalikan: terlihat di potret, sesudah koreksi dibatalkan form masih
  // memegang tanggal baris lama, dan entri manual berikutnya akan diam-diam bertanggal itu.
  if (tadi) { document.getElementById("ks-in-tanggal").value = ""; ksTanggalBawaan_(); }
}
function ksBatalKoreksi() {
  ksKoreksiLepas_();
  ksPesan_(""); ksCatatTutup_(); ksTandaiKoreksi_();   // tandanya dilepas sesudah formnya menutup (sampai v524 ksCatatAlih_ memakainya sebagai jangkar)
}

/* 15 Des 2026 (Femri: "Ya, kerjakan 8 kotak tanya di halaman Kas"): delapan kotak tanya peramban di halaman ini memakai kartu melayang bersama
 * (rjdKartu_, simpro-global.js). Sebab gagal tampil di kartunya dengan isian utuh DAN di pesan halamannya seperti dulu, jadi masih terbaca sesudah
 * kartunya ditutup. Yang dikirim ke server tidak berubah. */
/** Baris "siapa" di kepala kartu: yang utama tebal, sisanya dipisah titik tengah. */
function ksSiapa_(utama, lain) { return [ksEsc_(utama)].map(function (x) { return "<b>" + x + "</b>"; }).concat((lain || []).filter(Boolean).map(ksEsc_)).join(" &#183; "); }
/** Kartu berkotak satu: alasan menolak / membatalkan. o.kirim(alasan) menjawab true atau sebab gagalnya. */
function ksAlasanKartu_(o) {
  return rjdKartu_({ id: o.id, judul: o.judul, siapa: o.siapa, ket: o.ket, isian: [{ nama: "alasan", label: o.label || "Alasan", petunjuk: o.petunjuk, min: o.min, maks: o.maks }],
    bahaya: true, tombol: o.tombol || o.judul, diLuar: o.diLuar, kirim: function (n) { return o.kirim(n.alasan); } });
}
/** Sambungan putus, dibaca dari TULISAN galatnya ("Load failed" = Safari): di ujung rantai kiriman, TypeError bisa juga cacat tampilan. */
function ksJaringan_(e) { return !(e && e.server) && /Failed to fetch|Load failed|NetworkError|jaringan/i.test(String(e && e.message || e)); }

function ksKirimKoreksi_(data) {
  const asal = KS_KOREKSI.id, bulanTrx = data.tanggal.slice(0, 7), rp = "Rp " + ksRp(data.jumlah);
  const lama = ((KS_DATA && KS_DATA.transaksi) || []).filter(function (x) { return x.id === asal; })[0];
  document.getElementById("ks-catat").focus({ preventScroll: true });   // ke sinilah fokus pulang saat kartunya ditutup; tombol Simpan yang mati selagi mengirim melemparnya ke <body>, dan Esc tidak sampai lagi ke form
  rjdKartu_({ id: "ks-koreksi-kartu", judul: "Simpan koreksi", siapa: ksSiapa_(lama && lama.jumlah !== data.jumlah ? "Rp " + ksRp(lama.jumlah) + " jadi " + rp : rp, [data.kategori, asal]),
    isian: [{ nama: "alasan", label: "Alasan koreksi", petunjuk: "mis. salah ketik nominal", min: 5, awal: KS_KOREKSI.alasan }], utama: true, tombol: "Simpan koreksi",
    kirim: function (n) {
      if (!KS_KOREKSI || KS_KOREKSI.id !== asal) return "Koreksi ini sudah dibatalkan. Tutup kartu ini, lalu mulai lagi dari barisnya.";
      if (KS_SIBUK) return "Daftarnya masih dimuat ulang. Tunggu sebentar, lalu coba lagi.";
      KS_KOREKSI.alasan = n.alasan;   // yang perlu dibetulkan bisa saja isian formnya: kartu yang dibuka lagi tidak meminta alasannya dua kali
      ksSibuk_(true); ksPesan_("Mengoreksi...");
      return ksKirim_("koreksiKas", { id: asal, data: data, alasan: n.alasan }).then(function (res) {
        if (document.getElementById("ks-koreksi-kartu")) rjdMlTutup_();   // kartunya dulu, baru formnya: fokusnya pulang lewat form ke tombol Catat. Kartu lain yang dibuka sesudahnya tidak disentuh
        ksBatalKoreksi();
        ksPesan_("Dikoreksi: " + asal + " -> " + res.id + " (pembalik " + res.pembalik + ")");
        ksMuat(bulanTrx, { sesudahTulis: true }).then(function () { ksSibuk_(false); });   // @K17 WK-5
        return true;
      }, function (e) {
        const jaringan = e instanceof TypeError;
        const teks = jaringan ? "Jawaban server tidak sampai. Daftar dimuat ulang -- periksa apakah koreksinya sudah tercatat sebelum mengulang." : e.message;
        ksPesan_(teks, true);
        if (jaringan) ksMuat(bulanTrx, { sesudahTulis: true }).then(function () { ksSibuk_(false); });
        else { ksSibuk_(false); if (ksGalatKategori_(e)) ksMuat(KS_BULAN); }   // @K17 WK-8
        return teks;
      });
    } });
}

/** Judul bulan di tombol bulan. Nama utuhnya dibaca kode lain; #ks-periode-singkat ("Des" / "2026") dipakai tombol bulat di HP. */
function ksTulisJudulBulan_(b) {
  const el = document.getElementById("ks-bulan-judul"), singkat = document.getElementById("ks-periode-singkat"), p = b.split("-");
  if (el) el.textContent = ksNamaBulan(b);
  if (singkat) singkat.innerHTML = "<b>" + ksEsc_(KS_BULAN_PENDEK[Number(p[1]) - 1]) + "</b>" + ksEsc_(p[0]);
}

function ksRenderBulan_() {
  KS_BULAN_TUJU = null;
  KS_MEMUAT_WADAH.forEach(function (id) { const x = document.getElementById(id); if (x) x.classList.remove("ks-memuat"); });
  ksTulisJudulBulan_(KS_BULAN);
  const badge = document.getElementById("ks-bulan-status");
  if (badge) { badge.textContent = KS_DATA.tertutup ? "Ditutup" : "Terbuka"; badge.classList.toggle("ks-badge-tutup", !!KS_DATA.tertutup); badge.classList.remove("ks-badge-muat"); }
  ksPasangPilihBulan_();
  const tb = document.getElementById("ks-periode-tombol"); if (tb) tb.classList.remove("muat");
  ksBilahArsip_();
}

/* v406: wadah yang diredupkan selama bulan lain dimuat (data bulan lama). Form & bilah bulan TIDAK -- tetap bisa dipakai. */
const KS_MEMUAT_WADAH = ["ks-saldo", "ks-buku", "ks-arus", "ks-rekon", "ks-es"];

/** v406: daftar bulan pemilih = batas buku (awal arsip / awal buku) s.d. bulan berjalan, terbaru di atas. */
function ksDaftarBulan_() {
  const d = KS_DATA || {}, pola = /^\d{4}-\d{2}$/;
  const awal = String(d.tanggalArsip || d.tanggalMulai || "").slice(0, 7), kini = String(d.hariIni || "").slice(0, 7);
  const daftar = [];
  if (pola.test(awal) && pola.test(kini)) for (let b = kini; b >= awal && daftar.length < 120; b = ksGeserBulan(b, -1)) daftar.push(b);
  [KS_BULAN_TUJU, KS_BULAN].forEach(function (b) { if (b && pola.test(b) && daftar.indexOf(b) === -1) daftar.push(b); });   // bulan di luar rentang yang sedang dibuka
  return daftar.sort().reverse();
}
/**
 * Pemilih bulan: satu tombol dan kartu pilihan yang melayang di bawahnya, sama dengan saringan periode Portal Klien (Femri 13 Des 2026:
 * "filter bulannya juga dijadikan satu baris dengan tab"). Sejak v406 berupa <select> transparan di atas judul; yang ditambah kartu ini:
 * bulan yang sudah ditutup bergembok, bulan arsip bergaris putus, dan bulan tanpa buku redup di tempatnya.
 * #ks-bulan-judul (template) dipindah ke dalam tombol, jadi textContent-nya tetap nama bulan yang sedang dibuka.
 * Dipasang sekali; isi kartunya ditulis ulang hanya kalau daftarnya berubah.
 */
const KS_GEMBOK = '<svg class="ks-gembok" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"></rect><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"></path></svg>';
function ksPasangPilihBulan_() {
  const judul = document.getElementById("ks-bulan-judul"); if (!judul || !judul.parentNode || !KS_DATA) return;
  if (!document.getElementById("ks-periode")) {
    const wrap = document.createElement("span"); wrap.className = "ks-periode"; wrap.id = "ks-periode";
    judul.parentNode.insertBefore(wrap, judul);
    wrap.innerHTML = '<button type="button" id="ks-periode-tombol" aria-expanded="false" aria-controls="ks-periode-kartu">' +
      '<span id="ks-periode-singkat" aria-hidden="true"></span>' + KS_GEMBOK + '</button>' +
      '<div class="hidden" id="ks-periode-kartu" role="group" aria-label="Pilih bulan buku kas"></div>';
    const tombol = wrap.firstChild, kartu = wrap.lastChild;
    tombol.insertBefore(judul, tombol.firstChild);
    const buka = function (ya) {
      if (tombol.disabled) ya = false;   // tab tanpa bulan. Dijaga di sini, bukan di tombolnya: ada peramban yang tetap mengirim klik ke tulisan di dalam tombol mati
      if (ya) ksSaringBuka_(false);   // Safari tidak memindahkan fokus ke tombol yang diketuk, jadi kartu saringannya tidak menutup sendiri
      wrap.classList.toggle("buka", ya); kartu.classList.toggle("hidden", !ya); tombol.setAttribute("aria-expanded", String(ya));
      const p = ya && kartu.querySelector('.ks-periode-bulan [aria-pressed="true"]');   // daftar bertahun-tahun menggulir di dalam kartunya: bulan yang dibuka terlihat
      if (p) kartu.scrollTop = Math.max(0, p.offsetTop + p.offsetHeight - kartu.clientHeight + 48);
    };
    wrap.addEventListener("click", function (e) {
      const p = e.target.closest("[data-bulan]");
      if (tombol.contains(e.target)) buka(!wrap.classList.contains("buka"));
      else if (p) { buka(false); tombol.focus({ preventScroll: true }); if (p.dataset.bulan !== (KS_BULAN_TUJU || KS_BULAN)) ksBukaBulan_(p.dataset.bulan); }
      else if (e.target === wrap) buka(false);   // alas di luar kartu (.ks-periode.buka::after)
    });
    wrap.addEventListener("focusout", function (e) { if (e.relatedTarget && !wrap.contains(e.relatedTarget)) buka(false); });
    wrap.addEventListener("keydown", function (e) { if (e.key === "Escape" && wrap.classList.contains("buka")) { buka(false); tombol.focus({ preventScroll: true }); } });
    ksTulisJudulBulan_(KS_BULAN_TUJU || KS_BULAN);
  }
  ksIsiPilihBulan_();
}
function ksIsiPilihBulan_() {
  const kini = KS_BULAN_TUJU || KS_BULAN, daftar = ksDaftarBulan_(), mulai = String(KS_DATA.tanggalMulai || "").slice(0, 7), bulanIni = String(KS_DATA.hariIni || "").slice(0, 7);
  const tutup = {}; (KS_DATA.bulanTertutup || []).forEach(function (b) { tutup[b] = true; });
  if (KS_DATA.tertutup) tutup[KS_BULAN] = true;
  const tombol = document.getElementById("ks-periode-tombol"), kartu = document.getElementById("ks-periode-kartu");
  tombol.classList.toggle("lampau", !!bulanIni && kini !== bulanIni);   // bulan selain bulan berjalan: angka yang "aneh" ada sebabnya
  tombol.classList.toggle("tutup", !!tutup[kini]);
  tombol.setAttribute("aria-label", "Bulan buku kas: " + ksNamaBulan(kini) + (tutup[kini] ? ", sudah ditutup" : ""));
  const kunci = [kini, bulanIni, mulai, daftar.join(), Object.keys(tutup).sort().join()].join("|");
  if (kartu.dataset.kunci === kunci) return;
  kartu.dataset.kunci = kunci;
  const fokus = kartu.contains(document.activeElement) ? document.activeElement.getAttribute("data-bulan") : "";
  const tahun = []; daftar.forEach(function (b) { if (tahun.indexOf(b.slice(0, 4)) === -1) tahun.push(b.slice(0, 4)); });
  let adaTutup = false, adaArsip = false;
  kartu.innerHTML = (kini === bulanIni || !bulanIni ? '' : '<button type="button" data-bulan="' + ksEsc_(bulanIni) + '">Kembali ke ' + ksEsc_(ksNamaBulan(bulanIni)) + '</button>') + tahun.map(function (t) {
    return '<div class="ks-periode-tahun">' + ksEsc_(t) + '</div><div class="ks-periode-bulan">' + KS_BULAN_PENDEK.map(function (n, i) {
      const b = t + "-" + ("0" + (i + 1)).slice(-2), ada = daftar.indexOf(b) !== -1, arsip = ada && !!KS_DATA.tanggalArsip && !!mulai && b < mulai;
      if (ada && tutup[b]) adaTutup = true;
      if (arsip) adaArsip = true;
      return '<button type="button" data-bulan="' + ksEsc_(b) + '" aria-pressed="' + (b === kini) + '"' + (ada ? '' : ' disabled') + (arsip ? ' class="arsip"' : '') +
        ' aria-label="' + ksEsc_(ksNamaBulan(b)) + (arsip ? ', buku arsip' : '') + (ada && tutup[b] ? ', sudah ditutup' : '') + '">' + ksEsc_(n) + (ada && tutup[b] ? KS_GEMBOK : '') + '</button>';
    }).join("") + '</div>';
  }).join("") + (adaTutup || adaArsip ? '<div class="ks-periode-ket">' + (adaTutup ? '<span>' + KS_GEMBOK + 'Sudah ditutup</span>' : '') + (adaArsip ? '<span><i></i>Buku arsip</span>' : '') + '</div>' : '');
  if (fokus) (kartu.querySelector('[data-bulan="' + fokus + '"]:enabled') || tombol).focus({ preventScroll: true });
}
/** Posisi gulir tempat isi tab dibaca dari awal: di tab Buku kas saringan di atas daftar transaksi, di tab lain kartu pertamanya. -1 = belum ada. */
function ksYAwalIsi_() {
  const kepala = document.querySelector(".db-header"), bilah = document.getElementById("ks-tabbilah"), buku = KS_TAB === "buku";
  const awal = document.getElementById(buku ? "ks-saring" : "ks-tabjangkar");
  if (!bilah || !awal || typeof window.scrollTo !== "function") return -1;
  return Math.max(0, awal.getBoundingClientRect().top + (window.scrollY || 0) - (kepala ? kepala.offsetHeight : 0) - (buku ? bilah.offsetHeight + 12 : 0));
}
/** Bulan diganti dari tengah halaman (kartu tabnya melekat, di HP juga): isi bulan barunya dibaca dari awal. Yang sedang di atasnya (saldo)
 *  tidak digeser. */
function ksKeAwalIsi_() {
  const y = ksYAwalIsi_();
  if (y >= 0 && (window.scrollY || 0) > y) window.scrollTo(0, y);
}
/** v406: tanda "bulan ini sedang dimuat". segar=true: isi bulan itu sudah tampil dari ingatan, hanya disegarkan (tanpa redup). */
function ksTandaMemuat_(bulan, segar) {
  KS_BULAN_TUJU = bulan;
  ksTulisJudulBulan_(bulan);
  ksPasangPilihBulan_();
  const badge = document.getElementById("ks-bulan-status");
  if (badge) { badge.textContent = segar ? "Memperbarui..." : "Memuat..."; badge.classList.remove("ks-badge-tutup"); badge.classList.add("ks-badge-muat"); }
  const tb = document.getElementById("ks-periode-tombol"); if (tb) tb.classList.add("muat");   // di HP lencananya tidak tampil: tombol bulannya yang berdenyut
  KS_MEMUAT_WADAH.forEach(function (id) { const x = document.getElementById(id); if (x) x.classList.toggle("ks-memuat", !segar); });
}
/** v406: buka bulan (geser atau pemilih): dari ingatan kalau ada & belum basi, lalu SELALU disegarkan dari server. */
function ksBukaBulan_(tujuan) {
  if (!tujuan) return null;
  ksPesan_("");
  const c = KS_INGATAN[tujuan];
  if (c && Date.now() - c.t < KS_INGATAN_MS) {
    KS_DATA = c.d; KS_BULAN = tujuan; KS_DARI_INGATAN = c.t;
    // jurnal milik bulan lain dibuang -- pola ksMuat (@K18): jurnal basi di sebelah buku bulan lain = dua angka yang saling membantah
    KS_JURNAL = null; KS_JURNAL_STATUS = ""; KS_JURNAL_URUT++;
    ksShow("ks-isi"); ksRender();
    ksTandaMemuat_(tujuan, true);
  } else {
    ksTandaMemuat_(tujuan, false);
  }
  ksKeAwalIsi_();
  return ksMuat(tujuan);
}

/**
 * @K19: bilah penjelas segmen arsip. Disuntik JS di ATAS #ks-saldo (pola bilah pra-tulis WK-5) -- markup
 * halaman hidup di template dan template tidak ditempel tiap rilis. Dicabut begitu kembali ke bulan hidup.
 */
function ksBilahArsip_() {
  const lama = document.getElementById("ks-arsip-bilah"); if (lama) lama.remove();
  if (!ksArsip_()) return;
  const saldo = document.getElementById("ks-saldo"); if (!saldo || !saldo.parentNode) return;
  const bar = document.createElement("div"); bar.id = "ks-arsip-bilah"; bar.className = "ks-arsip-bilah";
  bar.innerHTML = '<b>Buku ARSIP &mdash; ' + ksEsc_(ksNamaBulan(KS_BULAN)) + '.</b> Bulan ' + ksEsc_(ksTgl(KS_DATA.tanggalArsip)) +
    ' sampai sebelum ' + ksEsc_(ksTgl(KS_DATA.tanggalMulai)) + ' diisi ulang dari rekening koran, dan <b>berdiri sendiri</b>: ' +
    'saldonya tidak dijumlahkan ke buku berjalan sampai keduanya terbukti bertemu. ' +
    'Pelunasan klien bulan ini sudah masuk sendiri dari SD Pelunasan &mdash; yang perlu diketik hanya uang keluar dan uang masuk non-invoice.';
  saldo.parentNode.insertBefore(bar, saldo);
}
function ksGeser(n) {
  // v406: dihitung dari bulan TUJUAN yang sedang dimuat -- dua ketukan cepat = dua bulan, bukan dua kali bulan yang sama.
  const tujuan = ksGeserBulan(KS_BULAN_TUJU || KS_BULAN, n);
  // @K19: mundur berhenti di batas arsip. Bulan sebelum itu selalu kosong (pelunasan pun tidak dibaca), dan layar
  // kosong tanpa sebab terbaca seperti data hilang.
  const batas = (KS_DATA && KS_DATA.tanggalArsip) ? KS_DATA.tanggalArsip.slice(0, 7) : "";
  if (batas && tujuan < batas) { ksPesan_("Buku kas dimulai " + ksTgl(KS_DATA.tanggalArsip) + " " + KS_DATA.tanggalArsip.slice(0, 4) + " -- tidak ada bulan sebelum itu.", true); return; }
  // Geser yang BERHASIL mengosongkan pesan form. Ditemukan jalan114 G2: menekan '<' di bulan pertama (ditolak, pesan
  // merah) lalu '>' memindahkan layar ke bulan berikutnya sementara pesan batasnya tetap menempel -- terbaca seperti
  // bulan baru itu yang bermasalah. Berlaku untuk pesan apa pun: ganti bulan = layar baru, dan konfirmasi "Tercatat"
  // milik bulan sebelumnya tidak menerangkan apa yang sedang dilihat.
  ksBukaBulan_(tujuan);   // v406: TIDAK lagi ksShow("ks-loading") -- halaman tidak dikosongkan selama menunggu
}

/**
 * Filter buku kas (@K15, v359): cari bebas, arah, akun, kategori, rentang tanggal,
 * sembunyikan yang dibatalkan.
 *
 * DISUNTIK DARI JS (pola KP-8, sama dengan panduan kategori di atas) dan DI LUAR
 * #ks-buku: tabelnya dirender ulang tiap ketukan, dan kotak yang ikut dibongkar
 * kehilangan fokus & isinya. Keadaannya di KS_SARING (`let` tingkat atas, bukan
 * window.* -- PF-1b), jadi ia bertahan saat daftar dimuat ulang sesudah
 * simpan / koreksi / ganti bulan. Yang SENGAJA tidak bertahan lintas bulan cuma
 * rentang tanggal, karena ia terikat bulan yang sedang dibuka.
 *
 * Data bulan di KS_DATA tidak disentuh; yang berubah hanya yang TAMPIL, dan tfoot
 * menyebutnya ("Tersaring N dari M") supaya total yang tersaring tidak terbaca
 * sebagai total bulan.
 */
function ksPasangSaring_() {
  if (document.getElementById("ks-saring")) return;   // idempoten, seperti KP-8
  const buku = document.getElementById("ks-buku"); if (!buku || !buku.parentNode) return;
  const d = document.createElement("div");
  d.id = "ks-saring"; d.className = "ks-saring";
  const arah = [["", "Semua"], ["Masuk", "Masuk"], ["Keluar", "Keluar"], ["Transfer", "Transfer"], ["Saldo Awal", "Saldo awal"]];
  d.innerHTML =
    '<div class="ks-sr-baris"><div class="ks-sr-cari">' + KS_IKON_CARI +
      '<input type="search" id="ks-sr-q" class="ks-sr-q" placeholder="Cari pihak, keterangan, ref, ID, atau jumlah" oninput="ksSaringUbah()" autocomplete="off" aria-label="Cari transaksi"></div>' +
      '<button type="button" id="ks-sr-tombol" aria-expanded="false" aria-controls="ks-sr-kartu">' + KS_IKON_SARING + 'Saring<b id="ks-sr-jumlah" class="hidden"></b></button></div>' +
    '<div class="hidden" id="ks-sr-kartu" role="group" aria-label="Saring buku kas">' +
      '<div class="ks-sr-isi ks-sr-penuh"><span id="ks-sr-arah-nama">Arah</span><div class="ks-sr-pil" role="group" aria-labelledby="ks-sr-arah-nama">' +
        arah.map(function (a) { return '<button type="button" data-arah="' + a[0] + '" aria-pressed="' + !a[0] + '">' + a[1] + '</button>'; }).join("") + '</div>' +
        '<select id="ks-sr-arah" class="ks-kombo-asli" tabindex="-1" aria-hidden="true" onchange="ksSaringUbah()">' + arah.map(function (a) { return '<option value="' + a[0] + '">' + a[1] + '</option>'; }).join("") + '</select></div>' +
      '<div class="ks-sr-isi"><span>Akun</span><select id="ks-sr-akun" onchange="ksSaringUbah()" aria-label="Akun"><option value="">Semua akun</option></select></div>' +
      '<div class="ks-sr-isi"><span>Kategori</span><select id="ks-sr-kat" onchange="ksSaringUbah()" aria-label="Kategori"><option value="">Semua kategori</option></select></div>' +
      '<label class="ks-sr-isi"><span>Dari tanggal</span><input type="date" id="ks-sr-dari" onchange="ksSaringUbah()"></label>' +
      '<label class="ks-sr-isi"><span>Sampai</span><input type="date" id="ks-sr-sampai" onchange="ksSaringUbah()"></label>' +
      '<label class="ks-sr-sakelar ks-sr-penuh">Sembunyikan yang dibatalkan<input type="checkbox" id="ks-sr-sembunyi" onchange="ksSaringUbah()"></label>' +
      '<div class="ks-sr-aksi ks-sr-penuh"><button type="button" id="ks-sr-kartu-hapus" class="ks-btn hidden" onclick="ksSaringHapus()">Hapus semua</button>' +
        '<button type="button" id="ks-sr-tampil" class="ks-btn ks-btn-utama"></button></div></div>' +
    '<div id="ks-sr-aktif" class="ks-sr-aktif hidden"><span id="ks-sr-label"></span>' +
      '<button type="button" id="ks-sr-hapus" class="ks-sr-hapus hidden" onclick="ksSaringHapus()">Hapus semua</button><span id="ks-sr-info" class="ks-sr-info" role="status"></span></div>';
  buku.parentNode.insertBefore(d, buku);
  KS_SR_KOMBO.forEach(function (id) { ksKomboPasang_(document.getElementById(id), id === "ks-sr-kat" ? { meta: ksSaringMetaKat_ } : null); });   // v449: akun & kategori dicari dengan mengetik
  d.addEventListener("click", function (e) {
    const tombol = document.getElementById("ks-sr-tombol"), pil = e.target.closest("[data-arah]"), lepas = e.target.closest("[data-lepas]");
    if (tombol.contains(e.target)) ksSaringBuka_(!d.classList.contains("buka"));
    else if (pil) ksSaringPilihArah_(pil.dataset.arah);
    else if (lepas) { ksSaringLepas_(lepas.dataset.lepas); tombol.focus({ preventScroll: true }); }   // label yang diketuk sudah tidak ada
    else if (e.target.id === "ks-sr-tampil") { ksSaringBuka_(false); tombol.focus({ preventScroll: true }); }
    else if (e.target.closest("#ks-sr-hapus, #ks-sr-kartu-hapus")) tombol.focus({ preventScroll: true });   // onclick-nya sudah jalan, tombolnya sendiri sudah tersembunyi
    else if (e.target === d) ksSaringBuka_(false);   // alas di luar kartu (#ks-saring.buka::before)
  });
  d.addEventListener("focusout", function (e) { if (e.relatedTarget && !d.contains(e.relatedTarget)) ksSaringBuka_(false); });
  // Daftar kombo yang terbuka menutup dirinya sendiri lebih dulu (preventDefault): Esc kedua yang menutup kartunya.
  d.addEventListener("keydown", function (e) { if (e.key === "Escape" && !e.defaultPrevented && d.classList.contains("buka")) { e.preventDefault(); ksSaringBuka_(false); document.getElementById("ks-sr-tombol").focus({ preventScroll: true }); } });
}
const KS_IKON_CARI = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';
const KS_IKON_SARING = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg>';
const KS_IKON_SILANG = '<svg aria-hidden="true" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg>';

/** Kartu saringan: satu tombol, kartunya melayang di bawahnya seperti pilihan bulan (Femri 13 Des 2026: "bisa disembunyikan (default)"). */
function ksSaringBuka_(ya) {
  const d = document.getElementById("ks-saring"), buku = document.getElementById("ks-buku"); if (!d || d.classList.contains("buka") === ya) return;
  const kartu = document.getElementById("ks-sr-kartu");
  d.classList.toggle("buka", ya); kartu.classList.toggle("hidden", !ya); document.getElementById("ks-sr-tombol").setAttribute("aria-expanded", String(ya));
  // Tinggi daftar ditahan selama kartu terbuka: hasil yang tinggal dua baris memendekkan halaman, dan kartunya lari dari bawah jari.
  // Paling sedikit setinggi kartunya: di awal bulan halamannya pendek, dan guliran di bawah ini berhenti sebelum kartunya masuk utuh.
  buku.style.minHeight = ya ? Math.max(buku.offsetHeight, kartu.offsetHeight + 12) + "px" : "";
  if (!ya) return;
  // offset*, bukan getBoundingClientRect kartunya: animasi bukanya sedang mengecilkan dan menaikkannya beberapa piksel.
  const lebih = d.getBoundingClientRect().top + kartu.offsetTop + kartu.offsetHeight + 12 - window.innerHeight, y = window.scrollY || 0, batas = ksYAwalIsi_();
  if (lebih > 0 && batas > y) window.scrollTo(0, Math.min(y + lebih, batas));   // dibuka dari dasar layar: kartunya dibawa masuk
}
function ksSaringPilihArah_(arah) { const sel = document.getElementById("ks-sr-arah"); sel.value = arah; sel.dispatchEvent(new Event("change", { bubbles: true })); }

/** Saringan yang sedang berlaku, satu label per saringan: [kunci, tulisannya]. Kotak cari tidak ikut -- isinya selalu terlihat. */
function ksSaringLabel_() {
  const s = KS_SARING, daftar = [], sebulan = s.dari.slice(0, 7) === s.sampai.slice(0, 7);
  if (s.arah) daftar.push(["arah", s.arah === "Saldo Awal" ? "Saldo awal" : s.arah]);
  if (s.akun) daftar.push(["akun", ksNamaAkun(s.akun)]);
  if (s.kat) daftar.push(["kat", s.kat]);
  if (s.dari && s.sampai) daftar.push(["tanggal", s.dari === s.sampai ? ksTgl(s.dari) : (sebulan ? Number(s.dari.slice(8)) : ksTgl(s.dari)) + "\u2013" + ksTgl(s.sampai)]);
  else if (s.dari) daftar.push(["tanggal", "sejak " + ksTgl(s.dari)]);
  else if (s.sampai) daftar.push(["tanggal", "sampai " + ksTgl(s.sampai)]);
  if (s.sembunyi) daftar.push(["sembunyi", "tanpa yang batal"]);
  return daftar;
}
/** Satu saringan dilepas dari labelnya; yang lain tetap. */
function ksSaringLepas_(kunci) {
  const kosong = function (id) { document.getElementById(id).value = ""; };
  if (kunci === "tanggal") { kosong("ks-sr-dari"); kosong("ks-sr-sampai"); }
  else if (kunci === "sembunyi") document.getElementById("ks-sr-sembunyi").checked = false;
  else kosong("ks-sr-" + kunci);
  ksSaringUbah();
}

function ksSaringUbah() {
  const v = function (id) { const e = document.getElementById(id); return e ? e.value : ""; };
  KS_SARING.q = v("ks-sr-q").trim(); KS_SARING.arah = v("ks-sr-arah"); KS_SARING.akun = v("ks-sr-akun"); KS_SARING.kat = v("ks-sr-kat");
  KS_SARING.dari = v("ks-sr-dari"); KS_SARING.sampai = v("ks-sr-sampai");
  const c = document.getElementById("ks-sr-sembunyi"); KS_SARING.sembunyi = !!(c && c.checked);
  ksRenderBuku_();
}

function ksSaringHapus() {
  KS_SARING = { q: "", arah: "", akun: "", kat: "", dari: "", sampai: "", sembunyi: false, bulan: KS_SARING.bulan };
  ["ks-sr-q", "ks-sr-arah", "ks-sr-akun", "ks-sr-kat", "ks-sr-dari", "ks-sr-sampai"].forEach(function (id) { const e = document.getElementById(id); if (e) e.value = ""; });
  const c = document.getElementById("ks-sr-sembunyi"); if (c) c.checked = false;
  ksRenderBuku_();
  KS_SR_KOMBO.forEach(function (id) { ksKomboSinkron_(document.getElementById(id), true); });   // paksa: kotak yang masih terfokus (Safari) akan memilih isinya kembali saat dilepas
}

function ksSaringAktif_() {
  const s = KS_SARING; return !!(s.q || s.arah || s.akun || s.kat || s.dari || s.sampai || s.sembunyi);
}

function ksSaringCocok_(t) {
  const s = KS_SARING;
  if (s.arah && t.arah !== s.arah) return false;
  // Transfer KE akun X ikut muncul saat menyaring akun X -- uangnya sampai ke sana.
  if (s.akun && t.akun !== s.akun && t.akunTujuan !== s.akun) return false;
  if (s.kat && t.kategori !== s.kat) return false;
  if (s.dari && String(t.tanggal) < s.dari) return false;       // ISO yyyy-MM-dd: urutan teks = urutan tanggal
  if (s.sampai && String(t.tanggal) > s.sampai) return false;
  if (s.sembunyi && (t.dibatalkanOleh || t.status === "Pembalik")) return false;
  if (s.q) {
    const q = s.q.toLowerCase();
    const tumpukan = [t.pihak, t.keterangan, t.ref, t.id, t.kategori, ksNamaAkun(t.akun), t.akunTujuan ? ksNamaAkun(t.akunTujuan) : ""]
      .map(function (x) { return String(x === null || x === undefined ? "" : x).toLowerCase(); }).join("\n");
    let kena = tumpukan.indexOf(q) !== -1;
    // Angka (boleh dengan titik/koma ribuan) juga dicocokkan ke jumlah, digit lawan digit --
    // "655.500" dan "655500" sama-sama menemukan Rp 655.500. Teks tetap ikut dicari, supaya
    // ref yang kebetulan angka saja tidak hilang.
    // @K17 WK-7 (v362): ketikan BERKOMA = orang menyebut jumlah sampai sen-nya, jadi dicocokkan
    // PERSIS dalam sen lewat parser yang sama dengan form. Dulu digit-lawan-digit: "12,34" ikut
    // menemukan Rp 1.212,34 / 12.340 / 1.234, dan "1234,00" TIDAK menemukan Rp 1.234 (ksRp tidak
    // mencetak ",00"). Tanpa koma tetap substring -- "655" menemukan 655.500 memang berguna.
    if (!kena && /^[\d.,]+$/.test(q)) {
      if (q.indexOf(",") !== -1) { const n = ksParseRp_(q); kena = !isNaN(n) && Math.round(n * 100) === Math.round(Math.abs(Number(t.jumlah) || 0) * 100); }
      else kena = ksRp(t.jumlah).replace(/[^0-9]/g, "").indexOf(q.replace(/[.,]/g, "")) !== -1;
    }
    if (!kena) return false;
  }
  return true;
}

function ksSaringIsiOpsi_(trx) {
  // Bulan berganti: rentang tanggal milik bulan lama dibuang, min/max mengikuti bulan baru.
  if (KS_SARING.bulan !== KS_BULAN) {
    KS_SARING.bulan = KS_BULAN; KS_SARING.dari = ""; KS_SARING.sampai = "";
    ["ks-sr-dari", "ks-sr-sampai"].forEach(function (id) { const e = document.getElementById(id); if (e) e.value = ""; });
  }
  const y = Number(KS_BULAN.slice(0, 4)), m = Number(KS_BULAN.slice(5, 7));
  const akhir = KS_BULAN + "-" + ("0" + new Date(y, m, 0).getDate()).slice(-2);
  ["ks-sr-dari", "ks-sr-sampai"].forEach(function (id) { const e = document.getElementById(id); if (e) { e.min = KS_BULAN + "-01"; e.max = akhir; } });
  const dipakai = {}; trx.forEach(function (t) { dipakai[t.akun] = 1; if (t.akunTujuan) dipakai[t.akunTujuan] = 1; });
  const akun = (KS_DATA.akun || []).filter(function (a) { return a.aktif || dipakai[a.kode]; })
    .map(function (a) { return { v: a.kode, t: a.nama }; });
  const kat = {}; trx.forEach(function (t) { if (t.kategori) kat[t.kategori] = 1; });
  const daftarKat = Object.keys(kat).sort(function (a, b) { return a.localeCompare(b, "id"); }).map(function (k) { return { v: k, t: k }; });
  ksSaringIsiSelect_("ks-sr-akun", "Semua akun", akun, KS_SARING.akun);
  ksSaringIsiSelect_("ks-sr-kat", "Semua kategori", daftarKat, KS_SARING.kat);
}

function ksSaringIsiSelect_(id, semua, daftar, terpilih) {
  const sel = document.getElementById(id); if (!sel) return;
  // Nilai terpilih yang tidak ada di daftar bulan ini TETAP dipasang sebagai opsi: <select>
  // yang tidak memuat nilainya menampilkannya kosong, sementara filternya terus bekerja
  // diam-diam -- daftar kosong yang tidak bisa dijelaskan.
  if (terpilih && !daftar.some(function (o) { return o.v === terpilih; })) daftar = daftar.concat([{ v: terpilih, t: terpilih + " (tidak ada bulan ini)" }]);
  sel.innerHTML = '<option value="">' + ksEsc_(semua) + '</option>' +
    daftar.map(function (o) { return '<option value="' + ksEsc_(o.v) + '">' + ksEsc_(o.t) + '</option>'; }).join("");
  sel.value = terpilih || "";
  ksKomboSinkron_(sel);   // v449: kotak ketik mengikuti opsi & nilai yang baru dibangun (kecuali sedang diketik)
}

function ksSaringInfo_(n, m, aktif) {
  const el = function (id) { return document.getElementById(id); }; if (!el("ks-saring")) return;
  const label = ksSaringLabel_(), sembunyi = function (id, ya) { el(id).classList.toggle("hidden", ya); };
  el("ks-sr-info").textContent = aktif ? "tersaring " + n + " dari " + m : "";
  ["ks-sr-hapus", "ks-sr-kartu-hapus", "ks-sr-aktif"].forEach(function (id) { sembunyi(id, !aktif); });
  el("ks-sr-label").innerHTML = label.map(function (l) {
    return '<button type="button" data-lepas="' + l[0] + '" aria-label="Lepas saringan ' + ksEsc_(l[1]) + '">' + ksEsc_(l[1]) + KS_IKON_SILANG + '</button>'; }).join("");
  el("ks-sr-aktif").classList.toggle("berlabel", label.length > 0);
  el("ks-sr-jumlah").textContent = label.length || ""; sembunyi("ks-sr-jumlah", !label.length);
  el("ks-sr-tombol").classList.toggle("ada", label.length > 0);
  el("ks-sr-tombol").setAttribute("aria-label", "Saring" + (label.length ? ", " + label.length + " aktif" : ""));
  el("ks-sr-tampil").textContent = n ? "Tampilkan " + n + " transaksi" : "Tidak ada yang cocok";
  el("ks-saring").querySelectorAll("[data-arah]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.arah === KS_SARING.arah)); });
}

/* ============================================================================
 * v449 -- FILTER BUKU KAS DICARI DENGAN MENGETIK (Femri 28 Nov 2026: "bagian filter (arah, akun, dan kategori) juga dijadikan ketik
 * untuk mencari (bukan dropdown biasa)"). KOMBO kecil di atas <select> filter yang SUDAH ADA -- <select> TETAP sumber nilai (pola
 * kategori form v441): ksSaringUbah, ksSaringHapus, ksSaringIsiSelect_ dan harness membaca/menulis .value-nya, jadi logika penyaringnya
 * tidak berubah sebaris pun. Select disembunyikan VISUAL di dalam pembungkusnya (bukan display:none -- select_option tetap jalan).
 *
 * Fokus = SEMUA pilihan tampil (tanpa mengetik pun ia bekerja seperti dropdown, pilihan yang berlaku tersorot); mengetik menyaring
 * (teks berawalan kata pertama dulu, lalu yang memuat semua kata). Daftar MELAYANG dan dibalik rata kanan kalau akan keluar layar.
 * Teks bebas TIDAK pernah jadi nilai: keluar dari kotak = kembali ke pilihan terakhir, kecuali teksnya PERSIS sebuah pilihan; kotak
 * dikosongkan = "Semua ...". Pilihan memicu 'change' pada select-nya, jadi onchange="ksSaringUbah()" yang menyaring -- satu jalur.
 * Di layar SENTUH daftar pendek (<= 7 pilihan: arah, akun) tidak memunculkan keyboard (inputmode none): mengetuk satu dari lima
 * pilihan lebih cepat daripada mengetik, dan keyboard menutupi separuh daftarnya. Kategori (puluhan) tetap memunculkan keyboard.
 * Filter yang aktif (bukan "Semua") bertepi & berlatar biru -- dulu satu-satunya tandanya "tersaring N dari M" di ujung bilah.
 * ========================================================================== */
const KS_SR_KOMBO = ["ks-sr-akun", "ks-sr-kat"];   // arah: lima pil di kartu saringan (Des 2026), <select>-nya tetap sumber nilai
function ksKomboOpsi_(sel) { return Array.prototype.map.call(sel.options, function (o) { return { v: o.value, t: o.textContent }; }); }
/** Teks kotak = teks pilihan yang berlaku. paksa=false: kotak yang SEDANG diketik tidak ditimpa (ksRenderBuku_ memanggil tiap ketukan). */
function ksKomboSinkron_(sel, paksa) {
  if (!sel) return;
  const inp = document.getElementById(sel.id + "-cari"); if (!inp) return;
  const o = sel.options[sel.selectedIndex];
  if (paksa || document.activeElement !== inp) inp.value = o ? o.textContent : "";
  // Layar sentuh: keyboard disembunyikan hanya untuk daftar PENDEK -- dihitung di SINI (tiap opsi dibangun ulang), bukan saat dipasang:
  // select kategori lahir berisi "Semua kategori" saja dan opsinya baru diisi ksSaringIsiSelect_ (jalan164 C menemukannya).
  if (inp.dataset.sentuh === "1") inp.inputMode = sel.options.length <= 7 ? "none" : "";
  const w = document.getElementById(sel.id + "-kombo"); if (w) w.classList.toggle("ks-kombo-aktif", !!sel.value);
}
/** Keterangan & kode akun kategori untuk daftar filter (SD Kategori Kas lewat KS_DATA.kategori). Nama yang ada di DUA arah (mis.
 *  "Lain-lain" masuk & keluar) memakai arah yang sedang disaring; tanpa saringan arah keduanya disebut berawalan arahnya. */
function ksSaringMetaKat_(nama) {
  let ada = ((KS_DATA && KS_DATA.kategori) || []).filter(function (k) { return k.kategori === nama; });
  if (ada.length > 1 && KS_SARING.arah) { const searah = ada.filter(function (k) { return k.arah === KS_SARING.arah; }); if (searah.length) ada = searah; }
  if (!ada.length) return null;
  if (ada.length === 1) return { akun: String(ada[0].akunBuku || "").trim(), ket: String(ada[0].keterangan || "").trim() };
  return { akun: ada.map(function (k) { return String(k.akunBuku || "").trim(); }).filter(String).join(" / "),
           ket: ada.map(function (k) { const t = String(k.keterangan || "").trim(); return t ? k.arah + ": " + t : ""; }).filter(String).join(" · ") };
}
function ksKomboPasang_(sel, opsiKombo) {
  if (!sel || !sel.parentNode || sel.dataset.kombo) return;   // idempoten
  // contoh = tulisan di kotak kosong; ketik = papan ketik selalu muncul; boleh(v) = pilihan yang ditawarkan; kosong() = tulisan daftar tanpa hasil; lepas() = tempat fokus sesudah pilihan diketuk
  const atur = Object.assign({ meta: function () { return null; }, contoh: "", ketik: false, boleh: function () { return true; }, kosong: function () { return "Tidak ada yang cocok."; } }, opsiKombo);
  const meta = atur.meta, pilihan = function () { return ksKomboOpsi_(sel).filter(function (o) { return atur.boleh(o.v); }); };
  sel.dataset.kombo = "1";
  const id = sel.id, w = document.createElement("span");
  w.className = "ks-kombo"; w.id = id + "-kombo";
  w.innerHTML = '<input id="' + id + '-cari" class="ks-kombo-input" type="text" autocomplete="off" spellcheck="false" role="combobox"' +
    ' aria-autocomplete="list" aria-expanded="false" aria-controls="' + id + '-daftar" aria-label="' + ksEsc_(sel.getAttribute("aria-label") || "") + '"' +
    (atur.contoh ? ' placeholder="' + ksEsc_(atur.contoh) + '"' : '') + '/><div id="' + id + '-daftar" class="ks-kombo-daftar hidden" role="listbox"></div>';
  sel.parentNode.insertBefore(w, sel); w.appendChild(sel);
  sel.classList.add("ks-kombo-asli"); sel.tabIndex = -1; sel.setAttribute("aria-hidden", "true");
  const inp = w.querySelector(".ks-kombo-input"), box = w.querySelector(".ks-kombo-daftar");
  let aktif = 0, hasil = [], ketikan = "";   // ketikan = teks yang daftarnya sedang tampil
  try { if (!atur.ketik && window.matchMedia && window.matchMedia("(pointer: coarse)").matches) inp.dataset.sentuh = "1"; } catch (e) { /* browser tua */ }   // inputMode diputuskan ksKomboSinkron_
  const tutup = function () { box.classList.add("hidden"); box.innerHTML = ""; inp.setAttribute("aria-expanded", "false"); };
  const render = function (q) {
    ketikan = q;
    // Tingkat SAMA dengan ksKatCocok_ (kategori form): 0 nama berawalan teks utuh, 1 nama memuat semua kata, 2 cocok lewat
    // penjelasan/kode akun (hanya pilihan bermeta -- filter kategori). Di dalam tingkat: urutan pilihan aslinya.
    const kata = ksKatNorm_(q).split(" ").filter(String), utuh = kata.join(" ");
    const semua = pilihan().map(function (o, i) { const m = o.v ? meta(o.v) : null; return { v: o.v, t: o.t, m: m, i: i }; });
    if (!kata.length) { hasil = semua; aktif = semua.map(function (o) { return o.v; }).indexOf(sel.value); }   // -1 = belum ada pilihan: Enter tidak memilih apa pun
    else {
      const tingkat = function (o) {
        const nm = ksKatNorm_(o.t), lain = o.m ? " " + ksKatNorm_(o.m.ket) + " " + ksKatNorm_(o.m.akun) : "";
        if (!kata.every(function (k) { return (nm + lain).indexOf(k) !== -1; })) return -1;
        if (nm.indexOf(utuh) === 0) return 0;
        return kata.every(function (k) { return nm.indexOf(k) !== -1; }) ? 1 : 2;
      };
      hasil = semua.map(function (o) { o.tk = tingkat(o); return o; }).filter(function (o) { return o.tk >= 0; })
        .sort(function (a, b) { return a.tk - b.tk || a.i - b.i; });
      aktif = 0;
    }
    box.innerHTML = hasil.length ? hasil.map(function (o, i) {
      const isi = o.m ? '<span class="ks-kat-nama">' + ksEsc_(o.t) + '</span>' + (o.m.akun ? '<span class="ks-kat-akun">' + ksEsc_(o.m.akun) + '</span>' : '') +
        (o.m.ket ? '<span class="ks-kat-ket">' + ksEsc_(o.m.ket) + '</span>' : '') : ksEsc_(o.t);
      return '<div class="ks-kombo-opsi' + (o.m ? ' ks-kombo-opsi-kaya' : '') + (i === aktif ? ' aktif' : '') + (o.v === sel.value ? ' terpilih' : '') +
        '" role="option" aria-selected="' + (o.v === sel.value) + '" data-nilai="' + ksEsc_(o.v) + '">' + isi + '</div>';
    }).join("") : '<div class="ks-kombo-kosong">' + ksEsc_(atur.kosong()) + '</div>';
    box.classList.remove("hidden", "ks-kombo-kanan"); inp.setAttribute("aria-expanded", "true");
    ksKatRuang_();
    const lebar = window.innerWidth || document.documentElement.clientWidth;
    if (box.getBoundingClientRect().right > lebar - 4) box.classList.add("ks-kombo-kanan");   // jangan sampai halaman meluber
  };
  const pilih = function (v) {
    tutup();
    if (sel.value !== v) { sel.value = v; sel.dispatchEvent(new Event("change", { bubbles: true })); }
    ksKomboSinkron_(sel, true);
  };
  inp.addEventListener("focus", function () { try { inp.select(); } catch (e) { /* browser tua */ } render(""); });
  inp.addEventListener("input", function () { render(inp.value); });
  sel.addEventListener("ks-segar", function () { ksKomboSinkron_(sel); if (!box.classList.contains("hidden")) render(ketikan); });   // pilihannya baru tiba selagi daftarnya terbuka
  inp.addEventListener("keydown", function (e) {
    const buka = !box.classList.contains("hidden");
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!buka) { render(""); return; }
      const opsi = box.querySelectorAll(".ks-kombo-opsi"); if (!opsi.length) return;
      aktif = (Math.max(aktif, e.key === "ArrowDown" ? -1 : 0) + (e.key === "ArrowDown" ? 1 : -1) + opsi.length) % opsi.length;
      Array.prototype.forEach.call(opsi, function (o, i) { o.classList.toggle("aktif", i === aktif); });
      if (opsi[aktif].scrollIntoView) opsi[aktif].scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      if (buka && hasil[aktif]) { e.preventDefault(); pilih(hasil[aktif].v); }
    } else if (e.key === "Escape") {
      if (buka) { e.preventDefault(); tutup(); ksKomboSinkron_(sel, true); }
    }
  });
  inp.addEventListener("blur", function () {
    setTimeout(function () {
      if (document.activeElement === inp) return;
      if (box.classList.contains("hidden")) { ksKomboSinkron_(sel, true); return; }
      const n = ksKatNorm_(inp.value);
      const persis = n ? pilihan().filter(function (o) { return ksKatNorm_(o.t) === n; })[0] : null;
      if (!n) pilih("");                       // dikosongkan = "Semua ..."
      else if (persis) pilih(persis.v);        // diketik persis nama pilihan
      else { tutup(); ksKomboSinkron_(sel, true); }   // teks bebas: kembali ke pilihan terakhir
    }, 0);
  });
  // mousedown, bukan click: blur kotak (yang menutup daftar) terjadi SEBELUM click; preventDefault menahan fokusnya (pola v441).
  box.addEventListener("mousedown", function (e) {
    e.preventDefault();
    const o = e.target && e.target.closest ? e.target.closest(".ks-kombo-opsi") : null;
    if (o) { pilih(o.getAttribute("data-nilai")); inp.blur(); }
    if (o && atur.lepas) atur.lepas();
  });
  ksKomboSinkron_(sel, true);
}

const KS_IKON_KLIP = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8"/></svg>';
const KS_IKON_TITIK = '<svg class="ks-i-titik" aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><circle cx="5.5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="18.5" cy="12" r="1.9"/></svg>';
const KS_IKON_TUTUP = '<svg class="ks-i-silang" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>';
const KS_IKON_SAMPAH = '<svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2.6 4.3h10.8"/><path d="M6.4 4.3V3.1a1 1 0 0 1 1-1h1.2a1 1 0 0 1 1 1v1.2"/><path d="M4.1 4.3l.6 8.3a1.3 1.3 0 0 0 1.3 1.2h4a1.3 1.3 0 0 0 1.3-1.2l.6-8.3"/><path d="M6.7 6.9v4.6M9.3 6.9v4.6"/></svg>';
const KS_HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
function ksHariNama_(iso) { const p = String(iso || "").split("-"); return KS_HARI[new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2])).getDay()] || ""; }

/**
 * DAFTAR BUKU KAS. Satu markup, tiga susunan, dipilih CSS menurut lebar daftarnya sendiri (@container kasbuku), bukan lebar layar (sampai v524
 * daftar ini juga menyempit di laptop selama form Catat transaksi terbuka):
 *   > 1100 px  satu baris berkolom.   <= 1100 px  dua baris, tanggalnya di kiri.   <= 600 px (HP)  tanggalnya jadi judul hari.
 * Di barisnya hanya kategori, jumlah, dan satu baris "pihak · keterangan" (Femri 15 Des 2026: "kelihatan penuh", lalu "Pilih versi 3"); akun
 * masih punya tempat di tablet dan laptop, di HP ia ikut ke RINCIAN (.ks-td-ref). Rincian dan titik tiganya terbuka saat barisnya diketuk
 * ("ketuk baris memunculkan detail dan titik tiga"); titik tiga itu yang membuka Ubah catatan, Koreksi, dan Batalkan. Di kertas rinciannya
 * jadi kolom Ref & bukti.
 * Arah tidak punya kolom: tandanya + dan - di depan angka, namanya di title angka itu. Merah hanya untuk yang perlu
 * diperhatikan (saldo minus, Batalkan, baris yang dibatalkan), bukan untuk tiap pengeluaran. Masuk / Keluar / Bersih di ATAS daftarnya dan
 * mengikuti saringan; jumlah barisnya ditulis "N dari M" selama tersaring, supaya tidak terbaca sebagai total bulan.
 */
function ksRenderBuku_() {
  const el = document.getElementById("ks-buku"); if (!el) return;
  const semua = KS_DATA.transaksi || [];
  ksSaringIsiOpsi_(semua);
  // @K15: saringan dihitung di sini, bukan di ksMuat -- KS_DATA tetap utuh, yang berubah hanya yang TAMPIL.
  const trx = semua.filter(ksSaringCocok_), aktif = ksSaringAktif_(), bulan = ksEsc_(ksNamaBulan(KS_BULAN));
  ksSaringInfo_(trx.length, semua.length, aktif); ksSaldoTandai_();
  let masuk = 0, keluar = 0, tglLalu = "";
  // Jawaban server menyusul salinan yang lebih dulu tampil, dan saringan menggambar ulang tiap ketikan: baris yang sedang dibaca tetap terbuka.
  const terbuka = Array.prototype.map.call(el.querySelectorAll("tr.ks-r-rinci"), function (r) { return r.dataset.id; });
  // @K14: baris asli yang DIKOREKSI menunjuk penggantinya, supaya labelnya 'dikoreksi' bukan 'dibatalkan' -- dua kejadian berbeda. Dicari di
  // SEMUA baris, bukan yang tersaring: penggantinya yang sedang tersembunyi tidak mengubah koreksi menjadi pembatalan.
  const penggantiDari = {};
  semua.forEach(function (t) { if (t.koreksiDari) penggantiDari[t.koreksiDari] = t.id; });
  const baris = trx.slice().reverse().map(function (t) {
    const batal = !!t.dibatalkanOleh, pembalik = t.status === "Pembalik", menambah = t.arah === "Masuk" || t.arah === "Saldo Awal", pindah = t.arah === "Transfer";
    if (!batal && !pembalik) { if (t.arah === "Masuk") masuk += t.jumlah; else if (t.arah === "Keluar") keluar += t.jumlah; }
    const hariBaru = t.tanggal !== tglLalu; tglLalu = t.tanggal;
    const id = ksEsc_(t.id), bisa = !batal && !pembalik && t.sumber === "kas", hari = ksHariNama_(t.tanggal), pengganti = penggantiDari[t.id], dibaca = terbuka.indexOf(t.id) >= 0;
    const rinci = function (label, isi, kelas) { return '<div class="ks-rd' + (kelas || "") + '"><span>' + label + '</span> <div>' + isi + '</div></div>'; };
    const akun = ksEsc_(ksNamaAkun(t.akun)) + (pindah ? " → " + ksEsc_(ksNamaAkun(t.akunTujuan)) : "");
    const ket = [t.pihak, t.keterangan].filter(Boolean).join(" · ");   // kosong keduanya: di HP akunnya yang ditulis, supaya barisnya tidak tinggal kategori
    const refPO = ksPoRincian_(t, !batal && !pembalik);
    const rincian = rinci("Akun", akun, " ks-rd-akun ks-rd-layar") +
      (refPO ? rinci(refPO[0], refPO[1], " ks-rd-ref") : "") +
      (t.sumber === "pelunasan" ? rinci("Asal", '<span title="Tercatat sendiri dari pembayaran invoice (SD Pelunasan)">otomatis dari pembayaran invoice</span>') : "") +
      (t.koreksiDari ? rinci("Koreksi dari", ksEsc_(t.koreksiDari)) : "") +
      (pembalik && t.membatalkan ? rinci("Pembalik dari", ksEsc_(t.membatalkan)) : "") +
      (pengganti ? rinci("Diganti", ksEsc_(pengganti)) : "") +
      rinci("Nomor", id, " ks-rd-layar") +
      (t.bukti ? rinci("Bukti", '<a class="ks-bukti-link" href="' + ksEsc_(t.bukti) + '" target="_blank" rel="noopener" aria-label="Lihat foto bukti ' + id + '" data-foto="' + id + '">' + KS_IKON_KLIP + 'Foto</a>') : "");
    const tanda = batal ? (pengganti ? "dikoreksi" : "dibatalkan") : pembalik ? "pembalik" : "";
    // Hanya pemilik (Femri 24 Des 2026). Baris biasa: di balik titik tiga, sesudah Batalkan. Yang dibatalkan dan pembaliknya tidak punya tindakan lain, jadi ikonnya langsung menempati pojok titik tiga.
    const hapus = KS_DATA.bisaHapus && t.sumber === "kas" ? '<button class="ks-btn-hapus" data-id="' + id + '" onclick="ksHapus(this)" type="button" aria-label="Hapus baris ' + id + '" title="Hapus baris">' + KS_IKON_SAMPAH + '</button>' : "";
    return '<tr class="ks-r' + (hariBaru ? " ks-r-hari" : "") + (batal ? " ks-r-batal" : "") + (pembalik ? " ks-r-pembalik" : "") + (dibaca ? " ks-r-rinci" : "") + '" data-id="' + id + '">' +
      '<td class="ks-td-tgl"><b>' + ksEsc_(ksTgl(t.tanggal)) + '</b> <span data-pendek="' + hari.slice(0, 3) + '">' + hari + '</span></td>' +
      '<td class="ks-td-kat"><button class="ks-rinci-buka" type="button" onclick="ksRinciBuka(this)" aria-expanded="' + dibaca + '">' + ksEsc_(t.kategori || t.arah) + '</button></td>' +
      '<td class="ks-td-rinci">' + (ket ? '<span class="ks-rk">' + ksEsc_(ket) + '</span>' : '<span class="ks-rk ks-rk-akun">' + akun + '</span>') +
        (tanda ? '<span class="ks-tanda">' + tanda + '</span>' : "") + (t.bukti ? '<span class="ks-ada-foto" role="img" aria-label="ada foto bukti" title="Ada foto bukti, ketuk barisnya">' + KS_IKON_KLIP + '</span>' : "") + '</td>' +
      '<td class="ks-td-ref">' + rincian + '</td>' +
      '<td class="ks-td-akun"><span>' + ksEsc_(ksNamaAkun(t.akun)) + '</span>' + (pindah ? ' <span>→ ' + ksEsc_(ksNamaAkun(t.akunTujuan)) + '</span>' : "") + '</td>' +
      '<td class="ks-td-rp ' + (menambah ? "ks-jml-masuk" : pindah ? "ks-jml-pindah" : "ks-jml-keluar") + '" title="' + ksEsc_(t.arah) + '">' + (menambah ? "+" : pindah ? "" : "−") + ksRp(t.jumlah) + '</td>' +
      // Satu tombol membuka dan menutup tindakannya. Tindakannya TETAP di DOM & di sel yang sama: hak akses per peran tidak berubah.
      // @K14: Ubah catatan untuk SIAPA PUN yang boleh menyimpan kas; Koreksi dan Batalkan hanya finance -- keduanya memindahkan uang. Kelasnya
      // sengaja berbeda: .ks-btn-kecil milik Batalkan, dan harness menghitungnya lewat kelas itu.
      '<td class="ks-td-aksi">' + (bisa ? '<button class="ks-aksi-buka" type="button" onclick="ksAksiBuka(this)" aria-expanded="false" aria-label="Tindakan untuk ' + id + '">' + KS_IKON_TITIK + KS_IKON_TUTUP + '</button>' +
        '<span class="ks-aksi-isi"><button class="ks-btn-ubah" data-id="' + id + '" onclick="ksUbahCatatan(this)" type="button" title="Ubah keterangan, pihak, ref, atau foto">Ubah catatan</button>' +
        (KS_DATA.bisaFinance ? '<button class="ks-btn-koreksi" data-id="' + id + '" onclick="ksKoreksi(this)" type="button">Koreksi</button>' +
          '<button class="ks-btn-kecil ks-btn-bahaya" data-id="' + id + '" onclick="ksBatalkan(this)" type="button">Batalkan</button>' : "") + hapus + '</span>' : hapus) + '</td></tr>';
  }).join("");
  const bersih = masuk - keluar, rp = function (n, t) { return (n ? t : "") + ksRp(Math.abs(n)); };
  // Layar yang lencana Terbuka / Ditutup-nya tidak muat di kartu tab membaca statusnya di sini (.ks-info-status, CSS yang memilih salah satu).
  const kepala = '<div class="ks-bk-ringkas"><p><b>' + bulan + '</b><span class="ks-bk-jumlah"><span class="ks-info-status"><span class="ks-bk-status' + (KS_DATA.tertutup ? ' tutup">Ditutup' : '">Terbuka') + '</span> · </span>' +
    (aktif ? '<b>' + trx.length + '</b> dari ' + semua.length : trx.length) + ' transaksi</span></p>' +
    '<div><span>Masuk</span><b class="ks-jml-masuk">' + rp(masuk, "+") + '</b></div><div><span>Keluar</span><b>' + rp(keluar, "−") + '</b></div>' +
    '<div><span>Bersih</span><b>' + rp(bersih, bersih < 0 ? "−" : "+") + '</b></div></div>';
  const isi = trx.length ? '<table class="ks-tabel ks-bk-tabel"><thead><tr><th>Tanggal</th><th>Kategori</th><th>Pihak / keterangan</th><th class="ks-th-ref">Ref &amp; bukti</th><th>Akun</th><th class="ks-td-rp">Jumlah</th>' +
      '<th aria-label="Tindakan"></th></tr></thead><tbody>' + baris + '</tbody></table>'
    : '<p class="ks-info">' + (!semua.length ? 'Belum ada transaksi di ' + bulan + '.' : 'Tidak ada transaksi di ' + bulan + ' yang cocok dengan saringan (' + semua.length +
      ' disembunyikan). <button type="button" class="ks-sr-hapus" onclick="ksSaringHapus()">Hapus saringan</button>') + '</p>';
  el.innerHTML = '<div class="ks-kartu ks-bk">' + kepala + isi + '</div>'; el.onclick = ksBukuKlik_;
  if (typeof ksEsTandaBuku_ === "function") ksEsTandaBuku_();   // ada tidaknya di e-statement
  ksTandaiKoreksi_();
}

/** v364: buka/tutup tindakan satu baris. Hanya SATU baris terbuka pada satu waktu. */
function ksAksiBuka(btn) {
  const tr = btn.closest("tr"); if (!tr) return;
  const buka = !tr.classList.contains("ks-r-buka");
  ksAksiTutup_(); if (!buka) return;
  tr.classList.add("ks-r-buka"); btn.setAttribute("aria-expanded", "true");
  ksNaikkan_(tr.querySelector(".ks-aksi-isi"));
}
/** Yang baru terbuka di bawah barisnya dinaikkan secukupnya kalau ia keluar layar atau tertindih tombol Catat di dasar layar HP dan tablet (juga selagi tombol
 *  itu menyingkir: ia muncul lagi begitu layarnya digulir naik sedikit). */
function ksNaikkan_(isi) {
  const catat = document.getElementById("ks-catat-tombol"), q = isi.getBoundingClientRect();
  const k = catat && getComputedStyle(catat).position === "fixed" ? catat.getBoundingClientRect() : null;
  const lebih = q.bottom + 10 - (k && k.height && q.right > k.left ? Math.min(k.top, window.innerHeight - k.height - 16) : window.innerHeight);
  if (lebih > 0) window.scrollBy(0, lebih);
}
/** Rincian satu baris. Baris lain dibiarkan seperti adanya: menutupnya akan menggeser baris yang sedang diketuk. */
function ksRinciBuka(di) {
  const tr = di.closest("tr.ks-r"), buka = tr.classList.toggle("ks-r-rinci");
  if (!buka && tr.classList.contains("ks-r-buka")) ksAksiTutup_();   // tindakannya ada di dalam rinciannya
  tr.querySelector(".ks-rinci-buka").setAttribute("aria-expanded", String(buka));
  if (buka) ksNaikkan_(tr.querySelector(".ks-td-ref"));
}
/** Seluruh baris membuka rinciannya, kecuali tombol dan tautan di dalamnya, judul hari di HP, isi rinciannya sendiri (nomornya disalin orang), dan
 *  klik yang mengakhiri sorotan teks. */
function ksBukuKlik_(e) {
  const foto = e.target.closest("a[data-foto]");
  if (foto && !e.ctrlKey && !e.metaKey && !e.shiftKey && ksFotoBuka_(foto)) { e.preventDefault(); return; }   // Ctrl / Shift + klik: orangnya memang minta tab atau jendela baru
  const tr = e.target.closest("tr.ks-r"), tgl = e.target.closest(".ks-td-tgl");
  if (!tr || e.target.closest("button, a, .ks-td-ref, .ks-aksi-isi") || (tgl && tgl.offsetWidth >= tr.offsetWidth - 8)) return;
  if (String(window.getSelection ? window.getSelection() : "")) return;
  ksRinciBuka(tr);
}
function ksAksiTutup_() {
  Array.prototype.forEach.call(document.querySelectorAll("#ks-buku tr.ks-r-buka"), function (tr) {
    tr.classList.remove("ks-r-buka"); const b = tr.querySelector(".ks-aksi-buka"); if (b) b.setAttribute("aria-expanded", "false");
  });
}

/* ============================================================================
 * FOTO BUKTI MELAYANG (Femri 15 Des 2026: "sebaiknya lampiran juga ditampilkan melayang, saat ini terbuka sebagai tab baru"; web v527).
 * Tautannya tetap tautan ke Drive: Ctrl + klik, klik tengah, dan "salin alamat" jalan seperti biasa. Klik biasa dicegat ksBukuKlik_ dan fotonya tampil
 * di kartu di tengah layar, bersama jumlah dan tanggal transaksinya supaya bisa langsung dicocokkan dengan notanya.
 * Gambarnya thumbnail Drive selebar 1600. Foto yang disimpan halaman ini paling besar 1280 px (ksKecilkanFoto_), jadi itu ukuran penuhnya.
 * BERGANTUNG PADA IZIN BERKASNYA: "siapa pun dengan tautan". Kalau folder Bukti Kas kelak dinyalakan privat (drive-privat.js; KH-2 di TUNGGU-FEMRI),
 * peramban yang memblokir cookie pihak ketiga tidak bisa memuatnya di sini -- kartunya mengatakan itu, dan "Buka di Drive" tetap jalan.
 * <dialog>: Esc, fokus yang terkurung, dan latar yang tidak bisa disentuh datang dari peramban. Jejak riwayatnya dari form Catat (ksCatatJejak_): di tab
 * baru orang keluar dari fotonya lewat Kembali, jadi di sini Kembali juga hanya menutup fotonya.
 * ========================================================================== */
let KS_FOTO = null, KS_FOTO_SEJAK = 0;   // gambar yang sedang ditunggu atau tampil (null = kartunya tertutup): jawaban foto yang sudah ditutup atau diganti tidak menyentuh kartunya
function ksFotoKartu_() {
  let el = document.getElementById("ks-foto"); if (el) return el;
  el = document.createElement("dialog"); el.id = "ks-foto"; el.setAttribute("aria-labelledby", "ks-foto-judul");
  el.innerHTML = '<div class="ks-foto-kepala"><b id="ks-foto-judul">Foto bukti</b><span></span></div><div class="ks-foto-bidang"><p role="status"></p></div>' +
    '<div class="ks-foto-kaki"><button class="ks-btn" type="button" aria-pressed="false">Perbesar</button><a class="ks-btn" target="_blank" rel="noopener">Buka di Drive</a></div>' +
    '<button class="ks-ml-x" type="button" aria-label="Tutup" autofocus>' + KS_IKON_SILANG + '</button>';
  document.body.appendChild(el);
  let turun = [0, 0];
  el.addEventListener("pointerdown", function (e) { turun = [e.clientX, e.clientY]; });
  el.addEventListener("click", function (e) {
    if (e.detail && Date.now() - KS_FOTO_SEJAK < KS_CATAT_TAHAN) { e.preventDefault(); return; }   // klik ganda di "Foto": ketukan keduanya jatuh di latar (menutup lagi) atau di fotonya
    if (e.target.closest(".ks-ml-x")) el.close();
    else if (e.target.closest("button")) ksFotoUkur_(e);
    else if (Math.hypot(e.clientX - turun[0], e.clientY - turun[1]) > 6) return;   // diseret, bukan diketuk
    else if (e.target === el) el.close();   // latar redupnya
    else if (e.target === KS_FOTO) ksFotoUkur_(e);
  });
  el.addEventListener("close", function () { if (el.open) return; if (KS_FOTO) KS_FOTO.remove(); KS_FOTO = null; ksKunciHalaman_(false); ksCatatJejak_(false); });
  return el;
}
/** Membuka foto dari tautannya. false = bukan berkas Drive, atau peramban tanpa <dialog>: tautannya dibiarkan bekerja seperti biasa. */
function ksFotoBuka_(tautan) {
  const berkas = rjdDriveFileId_(tautan.href); if (!berkas || typeof HTMLDialogElement !== "function") return false;
  const t = ((KS_DATA && KS_DATA.transaksi) || []).filter(function (x) { return x.id === tautan.dataset.foto; })[0], el = ksFotoKartu_(), siapa = el.querySelector(".ks-foto-kepala > span");
  const bidang = el.querySelector(".ks-foto-bidang"), kabar = bidang.querySelector("p"), img = new Image();
  siapa.innerHTML = t ? "<b>Rp " + ksRp(t.jumlah) + "</b>" + [ksTgl(t.tanggal), t.kategori || t.arah, t.pihak].filter(Boolean).map(function (x) { return " · " + ksEsc_(x); }).join("") : "";
  siapa.title = siapa.textContent;   // di kartu yang sempit ujungnya terpotong titik-titik
  el.querySelector(".ks-foto-kaki > a").href = tautan.href;
  if (KS_FOTO) KS_FOTO.remove();
  KS_FOTO = img; el.className = "ks-foto-tunggu"; kabar.textContent = "Memuat foto..."; ksFotoTombol_(false);
  img.alt = "Foto bukti " + tautan.dataset.foto; img.draggable = false;
  img.onload = function () {
    if (img !== KS_FOTO) return;
    bidang.appendChild(img); el.className = "";
    if (img.naturalWidth < img.offsetWidth * 1.15) el.className = "ks-foto-pas";   // sudah tampil seukuran aslinya: tidak ada yang bisa diperbesar
  };
  img.onerror = function () { if (img !== KS_FOTO) return; el.className = "ks-foto-gagal"; kabar.textContent = "Fotonya tidak bisa ditampilkan di sini. Coba buka di Drive."; };
  img.src = "https://drive.google.com/thumbnail?id=" + encodeURIComponent(berkas) + "&sz=w1600";
  KS_FOTO_SEJAK = Date.now(); ksKunciHalaman_(true); if (!el.open) el.showModal(); ksCatatJejak_(true);
  return true;
}
function ksFotoTutup_() { const el = document.getElementById("ks-foto"); if (el && el.open) el.close(); }
function ksFotoTombol_(penuh) { const b = document.querySelector(".ks-foto-kaki > button"); b.textContent = penuh ? "Kecilkan" : "Perbesar"; b.setAttribute("aria-pressed", String(penuh)); }
/** Pas di layar <-> ukuran aslinya. Bagian yang diketuk tetap di bawah jarinya; lewat tombolnya bagian tengah fotonya. */
function ksFotoUkur_(e) {
  const el = document.getElementById("ks-foto"), bidang = el.querySelector(".ks-foto-bidang"), img = KS_FOTO;
  if (!img || !img.isConnected || el.className === "ks-foto-pas") return;
  const r = img.getBoundingClientRect(), diFoto = e.target === img, x = diFoto ? e.clientX : r.left + r.width / 2, y = diFoto ? e.clientY : r.top + r.height / 2;
  const penuh = el.classList.toggle("ks-foto-penuh"); ksFotoTombol_(penuh); if (!penuh) return;
  const b = bidang.getBoundingClientRect();
  bidang.scrollLeft = (x - r.left) / r.width * img.offsetWidth - (x - b.left); bidang.scrollTop = (y - r.top) / r.height * img.offsetHeight - (y - b.top);
}

function ksBatalkan(btn) {
  const id = btn.getAttribute("data-id");
  // v364: kotak alasan MENYEBUT barisnya. Di layar sempit bilah tindakan menimpa kolom Jumlah baris itu, jadi
  // tanpa ini orang membatalkan tanpa melihat angkanya; di desktop pun ini yang membedakan dua baris bertetangga.
  const tB = ((KS_DATA && KS_DATA.transaksi) || []).filter(function (x) { return x.id === id; })[0];
  ksAlasanKartu_({ id: "ks-batal-kartu", judul: "Batalkan transaksi", siapa: tB ? ksSiapa_(tB.arah + " Rp " + ksRp(tB.jumlah), [tB.kategori, ksPoTgl_(tB.tanggal), id]) : ksSiapa_(id),
    ket: "Yang ditambahkan adalah baris pembalik; baris aslinya tetap ada.", petunjuk: "mis. tercatat dua kali", min: 5,
    diLuar: function (teks) { window.alert(teks); },   // kartunya sudah ditutup: halaman ini tidak punya tempat pesan untuk pembatalan
    kirim: function (alasan) {
      btn.disabled = true;
      return ksKirim_("batalkanKas", { id: id, alasan: alasan }).then(function () { ksMuat(KS_BULAN, { sesudahTulis: true }); return true; }, function (e) {
        // @K17 WK-4 (v362): lihat ksUbahCatatanSimpan. Dulu klik ulang ditolak server ("sudah
        // dibatalkan") sementara tabel masih menampilkan barisnya aktif.
        if (e instanceof TypeError) { ksMuat(KS_BULAN, { sesudahTulis: true }); return "Jawaban server tidak sampai. Daftar dimuat ulang -- periksa apakah " + id + " sudah dibatalkan sebelum mengulang."; }
        btn.disabled = false; return e.message;
      });
    } });
}

/**
 * Menghapus baris: pemilik saja, dan server memeriksanya sendiri (hapusKas_). Yang dibatalkan atau dikoreksi hilang berdua dengan pembaliknya, jadi
 * saldonya tidak bergerak; baris biasa mengubah saldo, dan kartunya menyebut rekening mana yang naik atau turun. Bulan arsip punya bukunya sendiri,
 * saldonya tidak tampil di kartu saldo, jadi tidak disebut.
 */
function ksHapus(btn) {
  const id = btn.getAttribute("data-id"), semua = (KS_DATA && KS_DATA.transaksi) || [], t = semua.filter(function (x) { return x.id === id; })[0]; if (!t) return;
  const berdua = !!(t.membatalkan || t.dibatalkanOleh), pengganti = semua.filter(function (x) { return x.koreksiDari && x.koreksiDari === (t.membatalkan || id); })[0];
  const akun = function (k) { return ksEsc_(ksNamaAkun(k)); }, rp = " Rp " + ksRp(t.jumlah), es = typeof KS_ES === "object" && KS_ES[KS_BULAN] && !KS_ES[KS_BULAN].basi ? KS_ES[KS_BULAN].d.tanda || {} : {};
  const saldo = t.tanggal < KS_DATA.tanggalMulai ? "" : "Saldo " + akun(t.akun) + (t.arah === "Transfer" ? " naik" + rp + ", saldo " + akun(t.akunTujuan) + " turun" : t.arah === "Keluar" ? " naik" : " turun") + rp + ". ";
  const ket = berdua ? (pengganti ? "Baris lama dan pembaliknya dihapus sekaligus. Penggantinya, " + ksEsc_(pengganti.id) + ", tetap ada. " : "Baris yang dibatalkan dan pembaliknya dihapus sekaligus. ") + "Saldo tidak berubah."
    : "Hilang dari Buku Kas dan laporan. " + saldo + (es[id] === 1 ? "Baris ini ada di e-statement bank." : "");
  rjdKartu_({ id: "ks-hapus-kartu", judul: berdua ? "Hapus dua baris" : "Hapus baris", siapa: ksSiapa_(t.arah + rp, [t.kategori, ksPoTgl_(t.tanggal), id]), ket: ket.trim(), isian: [], bahaya: true, tombol: "Hapus",
    diLuar: function (teks) { window.alert(teks); },
    kirim: function () {
      btn.disabled = true;
      return ksKirim_("hapusKas", { id: id }).then(function () { ksMuat(KS_BULAN, { sesudahTulis: true }); return true; }, function (e) {
        if (e instanceof TypeError) { ksMuat(KS_BULAN, { sesudahTulis: true }); return "Jawaban server tidak sampai. Daftarnya dimuat ulang: kalau barisnya masih ada, hapus lagi."; }
        btn.disabled = false; return e.message;
      });
    } });
}

function ksRenderArus_() {
  const el = document.getElementById("ks-arus"); if (!el) return;
  const arus = KS_DATA.arusKas || []; if (!arus.length) { el.innerHTML = ""; return; }
  const kMasuk = {}, kKeluar = {};
  arus.forEach(function (b) { Object.keys(b.masuk).forEach(function (k) { kMasuk[k] = 1; }); Object.keys(b.keluar).forEach(function (k) { kKeluar[k] = 1; }); });
  const kolom = arus.map(function (b) { return '<th class="ks-td-rp">' + ksEsc_(KS_BULAN_PENDEK[Number(b.bulan.slice(5, 7)) - 1] + " " + b.bulan.slice(2, 4)) + '</th>'; }).join("");
  const barisK = function (nama, ambil, kelas) { return '<tr class="' + (kelas || "") + '"><td>' + ksEsc_(nama) + '</td>' + arus.map(function (b) { const v = ambil(b); return '<td class="ks-td-rp">' + (v ? ksRp(v) : '<span class="ks-nol">–</span>') + '</td>'; }).join("") + '</tr>'; };
  let html = '<tr class="ks-r-judul"><td>Saldo awal</td>' + arus.map(function (b) { return '<td class="ks-td-rp">' + ksRp(b.saldoAwal) + '</td>'; }).join("") + '</tr>';
  html += '<tr class="ks-r-grup"><td colspan="' + (arus.length + 1) + '">Masuk</td></tr>';
  Object.keys(kMasuk).sort().forEach(function (k) { html += barisK(k, function (b) { return b.masuk[k]; }); });
  html += barisK("Total masuk", function (b) { return b.totalMasuk; }, "ks-r-total");
  html += '<tr class="ks-r-grup"><td colspan="' + (arus.length + 1) + '">Keluar</td></tr>';
  Object.keys(kKeluar).sort().forEach(function (k) { html += barisK(k, function (b) { return b.keluar[k]; }); });
  html += barisK("Total keluar", function (b) { return b.totalKeluar; }, "ks-r-total");
  html += ksBarisKlasifikasi_(arus);
  html += barisK("Bersih (masuk − keluar)", function (b) { return b.totalMasuk - b.totalKeluar; }, "ks-r-total");
  html += '<tr class="ks-r-judul"><td>Saldo akhir</td>' + arus.map(function (b) { return '<td class="ks-td-rp">' + ksRp(b.saldoAkhir) + '</td>'; }).join("") + '</tr>';
  el.innerHTML = '<div class="ks-kartu ks-kartu-tabel"><table class="ks-tabel ks-tabel-arus"><thead><tr><th>Rp</th>' + kolom + '</tr></thead><tbody>' + html + '</tbody></table></div>';
}

/**
 * Dua baris kesehatan klasifikasi di bawah Total keluar (@K13 KN-6).
 *
 * Mengembalikan STRING KOSONG kalau server belum mengirim medannya (gs < @375).
 * Itu disengaja dan bukan kehati-hatian berlebih: menggambar "belum diklasifikasi
 * Rp 0" untuk server yang sama sekali tidak menghitungnya adalah angka yang
 * BERBOHONG, dan jalur yang tidak bisa memberi tahu kalau ia tidak aktif adalah
 * jalur yang suatu hari mati tanpa ada yang sadar.
 *
 * Ambang 5% menyalin `diagnosaKas` supaya layar dan terminal tidak pernah berbeda
 * pendapat; kalau salah satunya diubah, ubah keduanya.
 */
function ksBarisKlasifikasi_(arus) {
  if (!arus.some(function (b) { return typeof b.porsiLainLain === "number"; })) return "";
  const belum = '<tr class="ks-r-klas"><td>· belum diklasifikasi</td>' + arus.map(function (b) {
    const v = (b.belumDiklasifikasi && b.belumDiklasifikasi.keluar) || 0;
    return '<td class="ks-td-rp' + (v ? ' ks-awas' : '') + '">' + (v ? ksRp(v) : '<span class="ks-nol">–</span>') + '</td>';
  }).join("") + '</tr>';
  const porsi = '<tr class="ks-r-klas"><td>· porsi "Lain-lain"</td>' + arus.map(function (b) {
    if (!b.totalKeluar) return '<td class="ks-td-rp"><span class="ks-nol">–</span></td>';
    const p = Number(b.porsiLainLain) || 0;
    return '<td class="ks-td-rp' + (p > 5 ? ' ks-awas' : '') + '">' + String(p).replace(".", ",") + '%</td>';
  }).join("") + '</tr>';
  return belum + porsi;
}

function ksRenderRekon_() {
  const el = document.getElementById("ks-rekon"); if (!el) return;
  if (!KS_DATA.bisaFinance) { el.innerHTML = ""; return; }
  const b = KS_BULAN, rekon = KS_DATA.rekonsiliasi || {}, tutup = KS_DATA.tertutup;
  const arusBulan = (KS_DATA.arusKas || []).filter(function (x) { return x.bulan === b; })[0];
  const perAkun = arusBulan ? arusBulan.perAkunAkhir : {};
  let semuaCocok = true;
  const baris = (KS_DATA.akun || []).filter(function (a) { return a.aktif; }).map(function (a) {
    const r = rekon[a.kode]; const buku = perAkun[a.kode] || 0;
    const cocok = r && r.selisih === 0; if (!cocok) semuaCocok = false;
    return '<tr><td>' + ksEsc_(a.nama) + '</td><td class="ks-td-rp">' + ksRp(buku) + '</td>' +
      '<td>' + (tutup ? '<span class="ks-td-rp">' + (r ? ksRp(r.saldoBank) : "–") + '</span>' : '<input class="ks-in-rp" data-akun="' + ksEsc_(a.kode) + '" inputmode="decimal" placeholder="saldo menurut ' + ksEsc_(a.jenis === "Bank" ? "rekening" : "hitungan laci") + '" type="text" value="' + (r ? ksRpIsian_(r.saldoBank) : "") + '" data-awal="' + (r ? r.saldoBank : "") + '"/>') + '</td>' +
      '<td class="ks-td-rp ' + (r ? (cocok ? "ks-plus" : "ks-min") : "") + '">' + (r ? ksRp(r.selisih) : "–") + '</td>' +
      '<td>' + (r ? '<span class="ks-sub">' + ksEsc_(r.oleh.split("@")[0]) + '</span>' : (tutup ? '' : '<span class="ks-sub">belum</span>')) + '</td></tr>';
  }).join("");
  const bolehTutup = !tutup && semuaCocok && b < KS_DATA.hariIni.slice(0, 7);
  el.innerHTML = '<div class="ks-kartu"><div class="ks-kartu-judul">Rekonsiliasi ' + ksEsc_(ksNamaBulan(b)) + '</div>' +
    '<p class="ks-info">Isi saldo tiap akun per akhir bulan menurut rekening/laci. Selisih 0 = buku cocok. Bulan hanya bisa ditutup kalau semua akun cocok.</p>' +
    '<div class="ks-gulir"><table class="ks-tabel"><thead><tr><th>Akun</th><th class="ks-td-rp">Saldo buku</th><th>Saldo bank/laci</th><th class="ks-td-rp">Selisih</th><th></th></tr></thead><tbody>' + baris + '</tbody></table></div>' +
    '<div class="ks-aksi">' + (tutup ? '<span class="ks-badge ks-badge-tutup">Bulan ini sudah ditutup</span>' :
      '<button class="ks-btn" onclick="ksRekonSimpan()" type="button">Simpan rekonsiliasi</button>' +
      '<button class="ks-btn ks-btn-utama" ' + (bolehTutup ? '' : 'disabled="disabled" title="Semua akun harus cocok dan bulan sudah lewat"') + ' onclick="ksTutupBulan()" type="button">Tutup bulan</button>') +
    '<span class="ks-form-pesan hidden" id="ks-rekon-pesan"></span></div></div>';
  if (typeof ksEsTutup_ === "function") ksEsTutup_();   // saldo rekening dari e-statement
}

function ksRekonSimpan() {
  const inputs = Array.prototype.slice.call(document.querySelectorAll("#ks-rekon input[data-akun]"));
  // Hanya yang diisi DAN berubah dari nilai tersimpan -- rekonsiliasi yang
  // sama tidak ditulis ulang.
  // @K17 WK-3 (v361): predikat ini dulu membuang koma ("2769500,5" -> 27695005), jadi SETIAP saldo
  // bersen dianggap berubah dan dikirim ulang tiap klik -- baris kembar di SD Rekonsiliasi Kas, regresi
  // K16 (parser pengirimnya diganti, predikat ini terlewat). Kini dibandingkan dalam SEN, dengan
  // parser yang sama. data-awal KOSONG = belum pernah direkonsiliasi, BUKAN nol -- Number("") = 0
  // akan menelan rekonsiliasi pertama bersaldo 0.
  const pesan = document.getElementById("ks-rekon-pesan");
  const takTerbaca = inputs.filter(function (i) { return String(i.value).trim() !== "" && isNaN(ksParseRp_(i.value)); });
  if (takTerbaca.length) {
    pesan.classList.remove("hidden"); pesan.classList.add("ks-form-galat");
    pesan.textContent = ksNamaAkun(takTerbaca[0].getAttribute("data-akun")) + ": " + ksGalatRp_(takTerbaca[0].value);
    return;
  }
  const isi = inputs.filter(function (i) {
    const v = String(i.value).trim(); if (v === "") return false;
    const a = i.getAttribute("data-awal"), awal = (a === null || a === "") ? NaN : Number(a);
    return isNaN(awal) || Math.round(ksParseRp_(v) * 100) !== Math.round(awal * 100);
  });
  if (!isi.length) { window.alert("Tidak ada saldo baru/berubah untuk disimpan."); return; }
  pesan.classList.remove("hidden"); pesan.classList.remove("ks-form-galat"); pesan.textContent = "Menyimpan...";
  ksTombolRekon_(true);   // v308 (KF-6): klik ganda = baris rekonsiliasi kembar
  let rantai = Promise.resolve(), terkirim = 0;
  isi.forEach(function (i) {
    rantai = rantai.then(function () { return ksKirim_("rekonsiliasiKas", { data: { bulan: KS_BULAN, akun: i.getAttribute("data-akun"), saldoBank: ksParseRp_(i.value) } }); })
      .then(function () { terkirim++; });
  });
  rantai.then(function () { return ksMuat(KS_BULAN, { sesudahTulis: true }); }).catch(function (e) {
    // @K17 WK-D6 (v362): akun ke-1 tertulis, ke-2 gagal -> dulu TANPA baca-ulang, jadi data-awal
    // akun ke-1 basi dan Simpan berikutnya mengirimnya LAGI (baris rekonsiliasi kembar). Baca
    // ulang begitu ada yang sudah tertulis ATAU jawabannya hilang. Kalau belum ada satu pun yang
    // tertulis dan server menolak dengan alasan, ketikan di kotak lain JANGAN dibuang.
    const jaringan = e instanceof TypeError;
    const teks = jaringan ? "Jawaban server tidak sampai -- tabel dimuat ulang, periksa akun mana yang sudah tersimpan sebelum menyimpan lagi."
      : (terkirim ? terkirim + " akun tersimpan, lalu: " : "") + e.message;
    const tampil = function () {
      const p = document.getElementById("ks-rekon-pesan");
      if (p) { p.classList.remove("hidden"); p.classList.add("ks-form-galat"); p.textContent = teks; }
      ksTombolRekon_(false);   // tombol hasil render ulang tidak punya penanda sibuk -> tidak tersentuh
    };
    if (terkirim || jaringan) ksMuat(KS_BULAN, { sesudahTulis: true }).then(tampil); else tampil();
  });
}
/** v308 (KF-6): matikan/hidupkan tombol rekonsiliasi & tutup bulan selama permintaan berjalan. */
function ksTombolRekon_(sibuk) {
  Array.prototype.forEach.call(document.querySelectorAll("#ks-rekon button"), function (b) {
    if (sibuk) { b.dataset.sebelumSibuk = b.disabled ? "1" : "0"; b.disabled = true; }
    else if (b.dataset.sebelumSibuk !== undefined) { b.disabled = b.dataset.sebelumSibuk === "1"; delete b.dataset.sebelumSibuk; }   // tombol Tutup yang memang mati tetap mati
  });
}
function ksTutupBulan() {
  const bulan = KS_BULAN;   // jawabannya bisa belasan detik; bulan yang dibuka bisa sudah diganti orang sebelum ia datang
  if (!window.confirm("Tutup " + ksNamaBulan(bulan) + "? Setelah ditutup, transaksi bertanggal di bulan ini tidak bisa ditambah; koreksi dicatat di bulan berjalan. Pastikan gaji periode yang berakhir di bulan ini sudah dibayar semua: slipnya tidak bisa dibuat atau diperbarui lagi sesudahnya.")) return;
  ksTombolRekon_(true);   // v308 (KF-6)
  const kirim = function (tambah) { return ksKirim_("tutupBulanKas", Object.assign({ bulan: bulan }, tambah)); };
  // masih ada yang belum digaji: servernya menyebut siapa, dan bukunya baru ditutup sesudah dijawab ya
  kirim().catch(function (e) { if (!e.tanya) throw e; return window.confirm(e.message + " Tetap tutup " + ksNamaBulan(bulan) + "?") ? kirim({ tanpaGaji: true }) : null; })
    .then(function (d) { if (d) ksMuat(KS_BULAN); else ksTombolRekon_(false); }).catch(function (e) { window.alert(e.message); ksTombolRekon_(false); });
}

/* ============================================================
 * @K18 tahap 1b -- JURNAL TURUNAN (butuh gs >= @390, action getJurnalTurunan)
 * ============================================================
 * Double-entry yang DITURUNKAN server dari buku pembantu (jurnal-turunan.gs); halaman ini hanya MENAMPILKAN.
 * Tidak ada form jurnal, dan itu disengaja.
 *
 * - Wadahnya disuntik JS sesudah #ks-rekon (pola KP-8: markup halaman hidup di template, tidak ditempel tiap rilis).
 * - Finance/owner saja (KS_DATA.bisaFinance) -- server menjaganya lagi.
 * - DIMUAT ATAS PERMINTAAN, bukan bersama getKas: ia membaca SD Invoice + SD Pelunasan utuh (~5 detik),
 *   dan kasir yang membuka halaman untuk mencatat nota tidak perlu menunggunya.
 * - Urutan tampil DISENGAJA: yang belum terpetakan dan predikat yang BEDA di ATAS, bukan sesudah tabel.
 * - `let` tingkat atas BUKAN properti window (PF-1b): dibaca dengan nama polos.
 */
let KS_JURNAL = null;        // jawaban getJurnalTurunan untuk KS_BULAN; null = belum dimuat / sudah dibuang
let KS_JURNAL_URUT = 0;      // jawaban permintaan yang sudah disusul (bulan berganti, buku kas dimuat ulang) dibuang
let KS_JURNAL_STATUS = "";   // "" | "memuat" | pesan galat
let KS_JURNAL_ENTRI = false; // sakelar "tampilkan entri"

function ksJurnalWadah_() {
  let el = document.getElementById("ks-jurnal");
  if (el) return el;
  const rekon = document.getElementById("ks-rekon"); if (!rekon || !rekon.parentNode) return null;
  el = document.createElement("div"); el.id = "ks-jurnal";
  rekon.parentNode.insertBefore(el, rekon.nextSibling);
  return el;
}

/* v379 (ROADMAP-ERP Tahap 1 sub-rilis C) -- MASTER SUPPLIER, finance/owner saja (getMasterSupplier
   area keuangan; ubah = full/finance di server). Dimuat MALAS lewat tombol, seperti jurnal: kas
   dibuka tiap hari, master supplier disunting sesekali -- satu fetch per kunjungan untuk daftar yang
   jarang dilihat adalah kuota yang terbuang. Komponennya rjdMasterPasang (simpro-global.js). */
function ksMasterSupplierWadah_() {
  let el = document.getElementById("ks-master-supplier");
  if (el) return el;
  const jangkar = document.getElementById("ks-jurnal") || document.getElementById("ks-rekon"); if (!jangkar || !jangkar.parentNode) return null;
  el = document.createElement("div"); el.id = "ks-master-supplier";
  jangkar.parentNode.insertBefore(el, jangkar.nextSibling);
  return el;
}
function ksRenderMasterSupplier_() {
  const el = ksMasterSupplierWadah_(); if (!el) return;
  if (!KS_DATA || !KS_DATA.bisaFinance) { el.innerHTML = ""; delete el.dataset.rjdMaster; return; }
  if (el.dataset.rjdMaster) return;   // sudah terpasang: ksRender() dipanggil tiap muat kas, jangan memuat ulang master
  el.innerHTML = '<div class="ks-kartu"><div class="ks-kartu-judul">Master supplier</div>' +
    '<p class="ks-info">Daftar pemasok kain, aksesoris, subkon dan jasa -- rekening & termin bayar dipakai pembelian (Tahap 2). Hanya finance/owner.</p>' +
    '<div class="ks-aksi"><button id="ks-ms-buka" class="ks-btn" type="button" onclick="ksMasterSupplierBuka()">Buka master supplier</button></div></div>';
}
function ksMasterSupplierBuka() {
  const el = ksMasterSupplierWadah_(); if (!el || typeof rjdMasterPasang !== "function") return;
  el.innerHTML = '<div class="ks-kartu"><div class="ks-kartu-judul">Master supplier</div><div id="ks-ms-isi"></div></div>';
  rjdMasterPasang(document.getElementById("ks-ms-isi"), "supplier", { apiUrl: KS_API_URL, idToken: function () { return KS_ID_TOKEN; }, bolehUbah: function () { return !!(KS_DATA && KS_DATA.bisaFinance); } });
  el.dataset.rjdMaster = "supplier";
}
function ksJurnalMuat() {
  if (!KS_DATA || !KS_DATA.bisaFinance) return;
  const urut = ++KS_JURNAL_URUT, bulan = KS_BULAN;
  KS_JURNAL = null; KS_JURNAL_STATUS = "memuat"; ksRenderJurnal_();
  ksKirim_("getJurnalTurunan", { bulan: bulan })
    .then(function (j) {
      if (urut !== KS_JURNAL_URUT) return;
      KS_JURNAL = j; KS_JURNAL_STATUS = ""; ksRenderJurnal_();
    })
    .catch(function (e) {
      if (urut !== KS_JURNAL_URUT) return;
      // TypeError = jawaban tidak sampai (CORS Google / sambungan); selain itu pesan server apa adanya.
      KS_JURNAL = null;
      KS_JURNAL_STATUS = (e instanceof TypeError) ? "Jawaban server tidak sampai -- jurnal belum termuat. Tidak ada yang berubah; coba lagi." : String((e && e.message) || "Gagal memuat jurnal.");
      ksRenderJurnal_();
    });
}
function ksJurnalSakelarEntri() { KS_JURNAL_ENTRI = !KS_JURNAL_ENTRI; ksRenderJurnal_(); }

function ksRenderJurnal_() {
  const el = ksJurnalWadah_(); if (!el) return;
  if (!KS_DATA || !KS_DATA.bisaFinance) { el.innerHTML = ""; return; }
  const judul = '<div class="ks-kartu-judul">Jurnal turunan ' + ksEsc_(ksNamaBulan(KS_BULAN)) + '</div>';
  const info = '<p class="ks-info">Double-entry yang <b>diturunkan</b> dari buku kas, invoice dan pelunasan -- tidak ada yang diketik di sini, dan tidak ada yang ditulis. Tiap baris di bawah membandingkan buku besar dengan buku pembantunya; yang BEDA berarti ada kejadian yang belum punya aturan.</p>';
  if (!KS_JURNAL) {
    const memuat = KS_JURNAL_STATUS === "memuat";
    el.innerHTML = '<div class="ks-kartu">' + judul + info +
      (KS_JURNAL_STATUS && !memuat ? '<p class="ks-galat" id="ks-jt-galat">' + ksEsc_(KS_JURNAL_STATUS) + '</p>' : '') +
      '<div class="ks-aksi"><button id="ks-jt-muat" class="ks-btn" type="button" onclick="ksJurnalMuat()"' + (memuat ? ' disabled="disabled"' : '') + '>' +
      (memuat ? "Menyusun jurnal..." : (KS_JURNAL_STATUS ? "Coba lagi" : "Susun jurnal " + ksEsc_(ksNamaBulan(KS_BULAN)))) + '</button></div></div>';
    return;
  }
  const j = KS_JURNAL, p = j.predikat || {}, nama = j.namaAkun || {};
  const lencana = function (cocok, beda) { return cocok ? '<span class="ks-jt-cocok">COCOK</span>' : '<span class="ks-jt-beda">BEDA ' + ksRp(beda) + '</span>'; };

  // --- 1. yang belum terpetakan: PALING ATAS ---
  const belum = (j.belumTerpetakan || []);
  const htmlBelum = belum.length ? '<div class="ks-jt-awas" id="ks-jt-belum"><b>' + belum.length + ' kunci belum terpetakan -- masuk akun 999:</b><ul>' +
    belum.map(function (b) { return '<li><span class="ks-mono">' + ksEsc_(b.kunci) + '</span> -- ' + b.baris + ' baris, Rp ' + ksRp(b.jumlah) + '</li>'; }).join("") +
    '</ul>Pilih akun bukunya di <a href="/p/master.html">Data Master</a>, kelompok Kas; riwayatnya ikut terbetulkan.</div>' : '';

  // --- 2. predikat GL == buku pembantu ---
  const baris = [];
  baris.push(['Dr = Cr (seluruh entri)', '', '', lencana(!!p.seimbang, j.selisih)]);
  Object.keys(p.kas || {}).forEach(function (kode) { const x = p.kas[kode]; baris.push(['Kas &amp; bank: ' + ksEsc_(ksNamaAkun(kode)), ksRp(x.gl), ksRp(x.buku), lencana(x.beda === 0, x.beda)]); });
  const rinci = function (x) {
    const r = (x && x.rinci) || []; if (!r.length) return "";
    return '<div class="ks-jt-rinci">' + r.slice(0, 20).map(function (b) { return '<div><span class="ks-mono">' + ksEsc_(b.id) + '</span> buku besar ' + ksRp(b.gl) + ' · buku pembantu ' + ksRp(b.buku) + ' · beda ' + ksRp(b.beda) + '</div>'; }).join("") +
      (r.length > 20 ? '<div class="ks-sub">+' + (r.length - 20) + ' identitas lagi -- lihat lengkapnya lewat lihatJurnalTurunan</div>' : '') + '</div>';
  };
  if (p.piutang) baris.push(['Piutang usaha (121), bruto per invoice' + rinci(p.piutang), ksRp(p.piutang.gl), ksRp(p.piutang.buku), lencana(p.piutang.beda === 0 && !(p.piutang.rinci || []).length, p.piutang.beda)]);
  if (p.uangMuka) baris.push(['Uang muka order (219), per PO' + rinci(p.uangMuka), ksRp(p.uangMuka.gl), ksRp(p.uangMuka.buku), lencana(p.uangMuka.beda === 0 && !(p.uangMuka.rinci || []).length, p.uangMuka.beda)]);
  if (p.kasbon) baris.push(['Kasbon karyawan (' + ksEsc_(p.kasbon.akun) + ')', ksRp(p.kasbon.gl), ksRp(p.kasbon.buku), lencana(p.kasbon.beda === 0, p.kasbon.beda)]);
  // v452 (gs >= @485): titipan gaji 213 -- hanya digambar kalau ada isinya (kebanyakan bulan: nol vs nol)
  if (p.titipan && (p.titipan.gl || p.titipan.buku)) baris.push(['Titipan gaji karyawan (' + ksEsc_(p.titipan.akun) + ')', ksRp(p.titipan.gl), ksRp(p.titipan.buku), lencana(p.titipan.beda === 0, p.titipan.beda)]);
  // Tahap 2B (gs @413): utang usaha per tagihan supplier. Server lama tanpa medan -> baris tidak dirender (bukan Rp 0 palsu).
  if (p.utang) baris.push(['Utang usaha (211), per tagihan supplier' + rinci(p.utang), ksRp(p.utang.gl), ksRp(p.utang.buku), lencana(p.utang.beda === 0 && !(p.utang.rinci || []).length, p.utang.beda)]);
  // Tahap 3B (gs @416): persediaan 131+133 vs SD Stok RJD x rata-rata. null (mode beban langsung) / tanpa medan (server lama) -> baris tidak ada.
  if (p.persediaan) baris.push(['Persediaan bahan (131+133) vs SD Stok RJD', ksRp(p.persediaan.gl), ksRp(p.persediaan.buku), lencana(p.persediaan.beda === 0, p.persediaan.beda)]);
  // Tahap 5B (gs @420): utang gaji 212 per slip (akrual JP-16 dikurangi kas ber-Ref slip) dan slip Dibayar vs kas bulan ini. Server lama tanpa medan -> tidak dirender.
  if (p.utangGaji) baris.push(['Utang gaji (212), per slip' + rinci(p.utangGaji), ksRp(p.utangGaji.gl), ksRp(p.utangGaji.buku), lencana(p.utangGaji.beda === 0 && !(p.utangGaji.rinci || []).length, p.utangGaji.beda)]);
  if (p.gaji) baris.push(['Gaji bulan ini: kas ber-Ref slip vs netto slip Dibayar' + rinci(p.gaji) + (p.gaji.kasTanpaSlipBaris ? '<div class="ks-sub" id="ks-jt-gaji-tanpa-slip">' + p.gaji.kasTanpaSlipBaris + ' baris kas kategori gaji TANPA slip: ' + ksRp(p.gaji.kasTanpaSlip) + '</div>' : ''), ksRp(p.gaji.gl), ksRp(p.gaji.buku), lencana(p.gaji.beda === 0 && !(p.gaji.rinci || []).length, p.gaji.beda)]);
  // Tahap 6A (gs @421): akumulasi penyusutan per akun akumulasi vs SD Penyusutan. null / tanpa medan (belum ada aset, server lama) -> baris tidak ada.
  if (p.penyusutan) baris.push(['Akumulasi penyusutan (15x) vs SD Penyusutan' + rinci(p.penyusutan), ksRp(p.penyusutan.gl), ksRp(p.penyusutan.buku), lencana(p.penyusutan.beda === 0 && !(p.penyusutan.rinci || []).length, p.penyusutan.beda)]);
  // v442 (gs @475, 27 Nov 2026 -- mesin jahit): akun aset 15x vs daftar SD Aset Tetap AKTIF. Saat BEDA, kedua sisi disebut jumlahnya dan
  // ke mana membetulkannya; aset bertanggal SEBELUM buku kas (tidak dibandingkan) disebut terpisah -- di sana salah ketik tahun
  // mendarat. null / tanpa medan (belum ada aset, server lama) -> baris tidak ada.
  if (p.asetTetap) {
    const a = p.asetTetap, beres = a.beda === 0 && !(a.rinci || []).length, luar = a.diLuarJendela || [];
    const sisi = beres ? '' : '<div class="ks-sub" id="ks-jt-aset-sisi">kas ber-akun aset ' + (a.kas || []).length + ' baris · daftar aset ' + (a.aset || []).length +
      ' aset -- daftarkan yang belum di kartu Laporan keuangan &gt; Aset tetap</div>';
    const diLuar = luar.length ? '<div class="ks-sub" id="ks-jt-aset-luar">' + luar.map(function (x) {
      return ksEsc_(x.id) + ' ' + ksEsc_(x.nama) + ' bertanggal ' + ksEsc_(x.tanggal) + ' (sebelum buku kas, tidak dibandingkan) -- salah ketik tahun?'; }).join('<br>') + '</div>' : '';
    baris.push(['Aset tetap (152/154/156) vs daftar aset' + rinci(a) + sisi + diLuar, ksRp(a.gl), ksRp(a.buku), lencana(beres, a.beda)]);
  }
  const htmlPredikat = '<div class="ks-gulir"><table class="ks-tabel" id="ks-jt-predikat"><thead><tr><th>Pemeriksaan</th><th class="ks-td-rp">Buku besar</th><th class="ks-td-rp">Buku pembantu</th><th></th></tr></thead><tbody>' +
    baris.map(function (b) { return '<tr><td>' + b[0] + '</td><td class="ks-td-rp">' + b[1] + '</td><td class="ks-td-rp">' + b[2] + '</td><td>' + b[3] + '</td></tr>'; }).join("") + '</tbody></table></div>';

  // --- 3. neraca saldo, dikelompokkan per blok (digit pertama kode akun) ---
  const BLOK = { "1": "Aktiva", "2": "Kewajiban", "3": "Ekuitas", "4": "Pendapatan", "5": "HPP", "6": "Penyusutan", "7": "Biaya operasional", "8": "Pendapatan lain", "9": "Lain-lain / belum terpetakan" };
  const ns = j.neracaSaldo || {}; let blokKini = "", tDr = 0, tCr = 0;
  const saldo = function (v) { return v === 0 ? '<span class="ks-sub">0</span>' : (v > 0 ? ksRp(v) : ksRp(-v) + ' K'); };
  const htmlNs = Object.keys(ns).sort().map(function (kode) {
    const s = ns[kode], b = String(kode).charAt(0); let kepala = "";
    if (b !== blokKini) { blokKini = b; kepala = '<tr class="ks-jt-blok"><td colspan="5">' + ksEsc_(b + "xx " + (BLOK[b] || "")) + '</td></tr>'; }
    tDr += s.dr; tCr += s.cr;
    return kepala + '<tr' + (kode === "999" ? ' class="ks-jt-999"' : '') + ' data-akun="' + ksEsc_(kode) + '"><td><span class="ks-mono">' + ksEsc_(kode) + '</span> ' + ksEsc_(nama[kode] || "") + '</td>' +
      '<td class="ks-td-rp">' + saldo(s.awal) + '</td><td class="ks-td-rp">' + (s.dr ? ksRp(s.dr) : "") + '</td><td class="ks-td-rp">' + (s.cr ? ksRp(s.cr) : "") + '</td><td class="ks-td-rp">' + saldo(s.akhir) + '</td></tr>';
  }).join("");
  const htmlNeraca = '<div class="ks-kartu-judul ks-jt-subjudul">Neraca saldo</div><div class="ks-gulir"><table class="ks-tabel" id="ks-jt-neraca"><thead><tr><th>Akun</th><th class="ks-td-rp">Saldo awal</th><th class="ks-td-rp">Debit</th><th class="ks-td-rp">Kredit</th><th class="ks-td-rp">Saldo akhir</th></tr></thead><tbody>' +
    htmlNs + '</tbody><tfoot><tr><td>Mutasi ' + ksEsc_(ksNamaBulan(j.bulan)) + '</td><td></td><td class="ks-td-rp">' + ksRp(tDr) + '</td><td class="ks-td-rp">' + ksRp(tCr) + '</td><td></td></tr></tfoot></table></div>' +
    '<p class="ks-sub">Saldo tanpa tanda = debit; bertanda <b>K</b> = kredit.</p>';

  // --- 4. entri (sakelar) ---
  const entri = j.entri || [];
  const htmlEntri = '<div class="ks-aksi"><button id="ks-jt-sakelar" class="ks-btn ks-btn-kecil-netral" type="button" onclick="ksJurnalSakelarEntri()">' + (KS_JURNAL_ENTRI ? "Sembunyikan" : "Tampilkan") + ' ' + entri.length + ' entri</button>' +
    '<button id="ks-jt-ulang" class="ks-btn ks-btn-kecil-netral" type="button" onclick="ksJurnalMuat()">Susun ulang</button></div>' +
    (KS_JURNAL_ENTRI ? '<div class="ks-gulir"><table class="ks-tabel" id="ks-jt-entri"><thead><tr><th>Tanggal</th><th>Akun</th><th class="ks-td-rp">Debit</th><th class="ks-td-rp">Kredit</th><th>Keterangan</th></tr></thead><tbody>' +
      entri.map(function (e) {
        return e.baris.map(function (l, i) {
          return '<tr' + (i === 0 ? ' class="ks-jt-entri-awal"' : '') + '><td>' + (i === 0 ? ksEsc_(ksTgl(e.tanggal)) : "") + '</td><td' + (l.cr ? ' class="ks-jt-kredit"' : '') + '><span class="ks-mono">' + ksEsc_(l.akun) + '</span> ' + ksEsc_(nama[l.akun] || "") + '</td>' +
            '<td class="ks-td-rp">' + (l.dr ? ksRp(l.dr) : "") + '</td><td class="ks-td-rp">' + (l.cr ? ksRp(l.cr) : "") + '</td><td>' + (i === 0 ? ksEsc_(e.keterangan) + ' <span class="ks-sub ks-mono">' + ksEsc_(e.id) + '</span>' : "") + '</td></tr>';
        }).join("");
      }).join("") + '</tbody></table></div>' : '');

  const htmlAsumsi = '<div class="ks-jt-asumsi"><b>Asumsi &amp; batas</b><ul>' + (j.asumsi || []).map(function (a) { return '<li>' + ksEsc_(a) + '</li>'; }).join("") + '</ul></div>';
  const htmlPeringatan = (j.peringatan || []).length ? '<div class="ks-jt-asumsi"><b>' + j.peringatan.length + ' peringatan</b><ul>' + j.peringatan.slice(0, 10).map(function (x) { return '<li><span class="ks-mono">' + ksEsc_(x.id) + '</span>: ' + ksEsc_(x.pesan) + '</li>'; }).join("") + '</ul></div>' : '';
  el.innerHTML = '<div class="ks-kartu">' + judul + info + (j.catatan ? '<div class="ks-jt-awas" id="ks-jt-catatan">' + ksEsc_(j.catatan) + '</div>' : '') +
    htmlBelum + htmlPredikat + htmlNeraca + htmlEntri + htmlAsumsi + htmlPeringatan + '</div>';
}

function ksRenderPeringatan_() {
  const el = document.getElementById("ks-peringatan"); if (!el) return;
  const p = KS_DATA.peringatan || [];
  if (!KS_DATA.sheetAda) { el.classList.remove("hidden"); el.innerHTML = '<b>Sheet "SD Kas" belum ada.</b> Jalankan <code>buatSheetKas()</code> di Apps Script.'; return; }
  if (!p.length) { el.classList.add("hidden"); el.innerHTML = ""; return; }
  el.classList.remove("hidden");
  el.innerHTML = '<b>' + p.length + ' baris di SD Kas tidak bisa dihitung</b> -- perbaiki di sheet:<ul>' + p.map(function (x) { return '<li>Baris ' + x.baris + ' <span class="ks-mono">' + ksEsc_(x.id) + '</span>: ' + ksEsc_(x.pesan) + '</li>'; }).join("") + '</ul>';
}

// ---------- mulai ----------
window.addEventListener("load", function () {
  const sesi = ksBacaSesi_();
  if (sesi) { KS_ID_TOKEN = sesi; ksMulai(); return; }
  if (typeof google === "undefined" || !google.accounts) { ksShow("ks-login-box"); return; }
  google.accounts.id.initialize({ client_id: KS_OAUTH_CLIENT_ID, callback: ksHandleGoogleLogin });
  const t = document.getElementById("ks-google-btn"); if (t) google.accounts.id.renderButton(t, { theme: "outline", size: "large", width: 260 });
  ksShow("ks-login-box");
});

/* ============================================================================
 * ROADMAP-ERP Tahap 2 sub-rilis C (v380) -- KARTU "PEMBELIAN" DI HALAMAN KAS (finance/owner; admin lewat area
 * keuangan). Tiga tab: Permintaan (setujui/tolak PB), PO supplier (terbitkan/batalkan), Tagihan (catat/batalkan,
 * sisa & status dari kas, tombol BAYAR mengisi form kas: kategori `Bayar tagihan supplier`, Ref = ID TS).
 * Dimuat MALAS lewat tombol (pola jurnal & master supplier): daftar ini dilihat sesekali, buku kas tiap hari.
 * Rupiah diketik tanpa titik ribuan; koma = desimal (ksParseRp_, K16).
 * ========================================================================== */
let KS_BELI = null, KS_BELI_URUT = 0, KS_BELI_STATUS = "", KS_BELI_TAB = "ts", KS_BELI_PESAN = null;   // pesan bertahan melewati muat ulang

function ksBeliWadah_() {
  let el = document.getElementById("ks-beli");
  if (el) return el;
  const jangkar = document.getElementById("ks-master-supplier") || document.getElementById("ks-jurnal") || document.getElementById("ks-rekon"); if (!jangkar || !jangkar.parentNode) return null;
  el = document.createElement("div"); el.id = "ks-beli";
  jangkar.parentNode.insertBefore(el, jangkar.nextSibling);
  return el;
}
function ksRenderBeli_() {
  const el = ksBeliWadah_(); if (!el) return;
  if (!KS_DATA || !KS_DATA.bisaFinance) { el.innerHTML = ""; KS_BELI = null; return; }
  if (KS_BELI || KS_BELI_STATUS) { ksBeliRender_(); return; }   // sudah dibuka: ksRender() tiap muat kas tidak memuat ulang
  el.innerHTML = '<div class="ks-kartu"><div class="ks-kartu-judul">Pembelian &amp; utang supplier</div>' +
    '<p class="ks-info">Permintaan beli dari lantai, PO ke supplier, tagihan yang masuk, dan sisa utangnya. Pembayaran tetap dicatat di buku kas di atas (kategori <b>Bayar tagihan supplier</b>, Ref = ID tagihan) -- tombol Bayar di daftar tagihan mengisikannya.</p>' +
    '<div class="ks-aksi"><button id="ks-beli-buka" class="ks-btn" type="button" onclick="ksBeliMuat()">Buka pembelian</button></div></div>';
}
function ksBeliMuat() {
  const urut = ++KS_BELI_URUT;
  KS_BELI_STATUS = "memuat"; ksBeliRender_();
  ksKirim_("getPembelian").then(function (d) {
    if (urut !== KS_BELI_URUT) return;
    KS_BELI = d; KS_BELI_STATUS = ""; ksBeliRender_();
  }).catch(function (e) {
    if (urut !== KS_BELI_URUT) return;
    KS_BELI_STATUS = /Failed to fetch|NetworkError|jaringan/i.test(String(e && e.message || e)) ? "Data pembelian tidak sampai ke server -- sambungan terputus di tengah jalan. Coba lagi." : "Gagal memuat: " + String((e && e.message) || e);
    ksBeliRender_();
  });
}
function ksBeliTab(t) { KS_BELI_TAB = t; ksBeliRender_(); }
function ksBeliRender_() {
  const el = ksBeliWadah_(); if (!el) return;
  const judul = '<div class="ks-kartu-judul">Pembelian &amp; utang supplier</div>';
  if (KS_BELI_STATUS) {
    const memuat = KS_BELI_STATUS === "memuat";
    el.innerHTML = '<div class="ks-kartu">' + judul + '<p class="' + (memuat ? 'ks-info' : 'ks-galat') + '" id="ks-beli-status">' + ksEsc_(memuat ? "Memuat pembelian..." : KS_BELI_STATUS) + '</p>' +
      (memuat ? '' : '<div class="ks-aksi"><button class="ks-btn" type="button" onclick="ksBeliMuat()">Coba lagi</button></div>') + '</div>';
    return;
  }
  if (!KS_BELI) return;
  const r = KS_BELI.ringkas || {};
  const tab = function (k, label, n) { return '<button type="button" class="rjd-beli-tab' + (KS_BELI_TAB === k ? ' active' : '') + '" data-tab="' + k + '" onclick="ksBeliTab(\'' + k + '\')">' + label + (n ? ' <span class="rjd-beli-lencana">' + n + '</span>' : '') + '</button>'; };
  const pbDiajukan = (KS_BELI.pb || []).filter(function (o) { return o.Status === "Diajukan"; }).map(function (o) { return o["ID PB"]; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).length;
  el.innerHTML = '<div class="ks-kartu">' + judul +
    '<div class="rjd-beli-ringkas"><div><span>Utang terbuka</span><b>' + ksRp(r.utangTerbuka || 0) + '</b></div><div><span>Tagihan terbuka</span><b>' + (r.tagihanTerbuka || 0) + '</b></div><div' + (r.lewatTempo ? ' class="rjd-beli-awas"' : '') + '><span>Lewat jatuh tempo</span><b>' + (r.lewatTempo || 0) + '</b></div>' +
    '<div><button class="ks-btn-kecil" type="button" onclick="ksBeliMuat()">Muat ulang</button></div></div>' +
    '<div class="rjd-beli-tabs">' + tab("pb", "Permintaan", pbDiajukan) + tab("pos", "PO supplier") + tab("ts", "Tagihan", r.tagihanTerbuka) + '</div>' +
    '<div id="ks-beli-isi">' + (KS_BELI_TAB === "pb" ? ksBeliHtmlPB_() : KS_BELI_TAB === "pos" ? ksBeliHtmlPOS_() : ksBeliHtmlTS_()) + '</div></div>';
  if (KS_BELI_TAB === "pos") ksBeliHitungPOS_();
  if (KS_BELI_PESAN) { const el = document.getElementById("ks-beli-pesan"); if (el) { el.textContent = KS_BELI_PESAN.teks; el.className = KS_BELI_PESAN.kelas; } }   // sukses memuat ulang kartu; pesannya tidak boleh ikut hilang
}
function ksBeliPesan_(teks, galat) {
  const kelas = "rjd-beli-pesan" + (galat ? " rjd-beli-galat" : (teks ? " rjd-beli-ok" : ""));
  KS_BELI_PESAN = teks ? { teks: teks, kelas: kelas } : null;
  const el = document.getElementById("ks-beli-pesan"); if (!el) return; el.textContent = teks || ""; el.className = kelas;
}
/** Kirim aksi tulis pembelian: tombol dimatikan selama kirim; success:false -> pesan, jaringan putus -> pesan + muat ulang.
 *  v443 -- `kunci` (opsional) = nama kunci rjdKunciIsian_ milik form itu. Polanya gelaran/surat jalan/cutting (P18-A):
 *  DILEPAS begitu server MENJAWAB (berhasil maupun ditolak -- keadaannya diketahui), DITAHAN kalau jawabannya tidak sampai
 *  atau tidak terbaca (satu-satunya keadaan yang tidak diketahui). Dulu kunci form PO supplier & tagihan tidak pernah
 *  dilepas: isian yang sama sesudah BERHASIL dijawab "SUDAH terbit/tercatat sebagai ..." -- cacat yang sama dengan
 *  BROTHER ke-3 di form Catat aset (v442).
 *  Jaringan putus + kunci: kartu TIDAK dimuat ulang. Muat ulang menggambar form KOSONG (pesan lama "Isian masih di layar"
 *  tidak benar), dan isian yang diketik ulang dengan satu beda saja = kunci BARU = PO kedua kalau kiriman pertama ternyata
 *  sampai. Isiannya dibiarkan, jadi menekan tombolnya lagi mengirim kunci yang sama. Tanpa kunci (batal, setujui):
 *  perilaku lama -- daftar dimuat ulang supaya keadaannya terlihat.
 *  Menjawab true atau sebab gagalnya: dibaca kartu alasannya (ksAlasanKartu_). */
function ksBeliKirim_(btn, action, payload, sukses, kunci) {
  const teksAsli = btn ? btn.textContent : ""; if (btn) { btn.disabled = true; btn.textContent = "Mengirim..."; }
  const pulih = function () { if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = teksAsli; } };
  const lepas = function () { if (kunci && typeof rjdKunciLepas_ === "function") rjdKunciLepas_(kunci); };
  return ksKirim_(action, { payload: payload }).then(function (d) { lepas(); pulih(); ksBeliPesan_(sukses ? sukses(d) : "Tersimpan."); ksBeliMuat(); return true; })
    .catch(function (e) {
      pulih();
      if (e && e.server) lepas();   // ditolak server: isian ini tidak tercatat, kunci tidak dibutuhkan lagi
      const jaringan = ksJaringan_(e);
      if (jaringan && kunci) { ksBeliPesan_("Jawaban server tidak sampai -- BELUM PASTI tercatat. Isian masih di layar: tekan tombolnya lagi TANPA mengubah isian -- server mengenali kiriman yang sama dan tidak mencatatnya dua kali.", true); return; }
      const teks = jaringan ? "Tidak sampai ke server -- sambungan terputus di tengah jalan. Daftar dimuat ulang; lihat apakah sudah tercatat sebelum mengirim lagi." : String((e && e.message) || e);
      ksBeliPesan_(teks, true);
      if (jaringan) ksBeliMuat();
      return teks;
    });
}

// ---------------------------------------------------------------- Permintaan beli
function ksBeliHtmlPB_() {
  const perPB = {}; (KS_BELI.pb || []).forEach(function (o) { (perPB[o["ID PB"]] = perPB[o["ID PB"]] || []).push(o); });
  const ids = Object.keys(perPB).reverse();
  const baris = ids.map(function (id) {
    const b = perPB[id], s = b[0], est = b.reduce(function (a, o) { return a + (Number(o["Estimasi Rp"]) || 0); }, 0);
    const besar = est > (KS_BELI.batasOwnerRp || 0), boleh = s.Status === "Diajukan" && (!besar || KS_BELI.bolehSetujuiBesar);
    return '<tr data-id="' + ksEsc_(id) + '"><td class="ks-mono">' + ksEsc_(id) + '</td><td>' + ksEsc_(s.Tanggal) + '<br><small>' + ksEsc_(s.Pemohon) + '</small></td>' +
      '<td>' + b.map(function (o) { return ksEsc_(o["Nama Item"] + " " + o.Qty + " " + o.Satuan) + (o["ID Purchase Order"] ? ' <small>(' + ksEsc_(o["ID Purchase Order"]) + ')</small>' : ''); }).join("<br>") + '</td>' +
      '<td class="ks-td-rp">' + (est ? ksRp(est) : '-') + (besar ? '<br><small class="rjd-beli-awas">> batas, hanya owner</small>' : '') + '</td>' +
      '<td>' + ksEsc_(s.Status) + (s["ID PO Supplier"] ? '<br><span class="ks-mono">' + ksEsc_(s["ID PO Supplier"]) + '</span>' : '') + (s.Alasan ? '<br><small>' + ksEsc_(s.Alasan) + '</small>' : '') + '</td>' +
      '<td>' + (s.Status === "Diajukan" ? '<button type="button" class="ks-btn-kecil ks-btn-maju" data-aksi="setuju" data-id="' + ksEsc_(id) + '" onclick="ksBeliPutusPB_(this, \'Disetujui\')"' + (boleh ? '' : ' disabled title="Estimasi melebihi batas -- hanya owner"') + '>Setujui</button> ' +
        '<button type="button" class="ks-btn-kecil ks-btn-bahaya" data-aksi="tolak" data-id="' + ksEsc_(id) + '" onclick="ksBeliPutusPB_(this, \'Ditolak\')">Tolak</button>' : '') + '</td></tr>';
  }).join("");
  return '<p class="ks-info">Permintaan dari lantai. Yang disetujui bisa dipilih saat menerbitkan PO supplier. Estimasi di atas ' + ksRp(KS_BELI.batasOwnerRp || 0) + ' hanya bisa disetujui owner.</p><span id="ks-beli-pesan" class="rjd-beli-pesan"></span>' +
    '<div class="ks-gulir"><table class="ks-tabel rjd-beli-tabel" id="ks-beli-pb"><thead><tr><th>ID PB</th><th>Tanggal / pemohon</th><th>Item</th><th class="ks-td-rp">Estimasi</th><th>Status</th><th></th></tr></thead><tbody>' +
    (baris || '<tr><td colspan="6" class="rjd-beli-kosong">Belum ada permintaan beli.</td></tr>') + '</tbody></table></div>';
}
function ksBeliPutusPB_(btn, keputusan) {
  const id = btn.dataset.id, kirim = function (alasan) {
    return ksBeliKirim_(btn, "setujuiPermintaanBeli", { idPB: id, keputusan: keputusan, alasan: alasan }, function (d) { return id + " -> " + (d.status || keputusan) + (d.sudahDiputuskan ? " (sudah diputuskan sebelumnya)" : "") + "."; });
  };
  if (keputusan !== "Ditolak") { kirim(""); return; }
  const b = (KS_BELI.pb || []).filter(function (o) { return o["ID PB"] === id; });
  ksAlasanKartu_({ id: "ks-pb-tolak", judul: "Tolak permintaan beli", siapa: ksSiapa_(id, [b[0] && b[0].Pemohon, b.length > 3 ? b.length + " item" : b.map(function (o) { return o["Nama Item"] + " " + o.Qty + " " + o.Satuan; }).join(", ")]),
    petunjuk: "mis. stoknya masih ada", maks: 200, tombol: "Tolak permintaan", kirim: kirim });
}

// ---------------------------------------------------------------- PO supplier
function ksBeliSupplierOpsi_(terpilih) {
  return '<option value="">-- pilih supplier --</option>' + (KS_BELI.supplier || []).map(function (s) { return '<option value="' + ksEsc_(s.id) + '" data-termin="' + (s.termin || 0) + '"' + (s.id === terpilih ? ' selected' : '') + '>' + ksEsc_(s.id + " " + s.nama + (s.pkp ? " (PKP)" : "")) + '</option>'; }).join("");
}
function ksBeliBarisPOSHtml_(i) {
  const kain = (KS_BELI.kain || []).map(function (k) { return '<option value="' + ksEsc_(k.kode) + '">' + ksEsc_(k.nama) + '</option>'; }).join("");
  return '<tr class="rjd-beli-item"><td><input type="text" class="rjd-beli-nama" placeholder="nama item" maxlength="80"></td><td><input type="text" class="rjd-beli-kode" list="ks-beli-kain" placeholder="KN-.." maxlength="40"></td>' +
    '<td><input type="text" class="rjd-beli-qty" inputmode="decimal" placeholder="0" oninput="ksBeliHitungPOS_()"></td><td><input type="text" class="rjd-beli-satuan" value="m" maxlength="10"></td>' +
    '<td><input type="text" class="rjd-beli-harga" inputmode="decimal" placeholder="harga satuan" oninput="ksBeliHitungPOS_()"></td><td><input type="text" class="rjd-beli-ppn" inputmode="decimal" value="0" oninput="ksBeliHitungPOS_()"></td>' +
    '<td class="ks-td-rp rjd-beli-subtotal">-</td><td><button type="button" class="ks-btn-kecil ks-btn-bahaya" aria-label="Hapus baris" onclick="var t=this.closest(\'tbody\'); if (t.querySelectorAll(\'tr\').length > 1) { this.closest(\'tr\').remove(); ksBeliHitungPOS_(); }">&times;</button></td></tr>' +
    (i === 0 ? '<datalist id="ks-beli-kain">' + kain + '</datalist>' : '');
}
function ksBeliHtmlPOS_() {
  const pbOpsi = '<option value="">-- tanpa PB --</option>' + (function () { const seen = {}; return (KS_BELI.pb || []).filter(function (o) { if (o.Status !== "Disetujui" || seen[o["ID PB"]]) return false; seen[o["ID PB"]] = 1; return true; }).map(function (o) { return '<option value="' + ksEsc_(o["ID PB"]) + '">' + ksEsc_(o["ID PB"] + " " + o.Pemohon) + '</option>'; }).join(""); })();
  const pos = (KS_BELI.pos || []).slice().reverse();
  const baris = pos.map(function (o) {
    const bisaBatal = o.Status !== "Batal" && !(o.detail || []).some(function (d) { return (Number(d.qtyTerima) || 0) > 0; }) && !(o.tagihan || []).length;
    return '<tr data-id="' + ksEsc_(o["ID PO Supplier"]) + '"' + (o.Status === "Batal" ? ' class="rjd-beli-pembalik"' : '') + '><td class="ks-mono">' + ksEsc_(o["ID PO Supplier"]) + '<br><small>' + ksEsc_(o.Tanggal) + '</small></td><td>' + ksEsc_(o["Nama Supplier"]) + '<br><small>termin ' + ksEsc_(o["Termin Hari"]) + ' hari' + (o["ID PB"] ? ', ' + ksEsc_(o["ID PB"]) : '') + '</small></td>' +
      '<td>' + (o.detail || []).map(function (d) { return ksEsc_(d["Nama Item"] + " " + d["Qty Pesan"] + " " + d.Satuan + " @ " + ksRp(d["Harga Satuan"]) + (Number(d["PPN Persen"]) ? " +PPN " + d["PPN Persen"] + "%" : "") + " -- diterima " + (d.qtyTerima || 0)); }).join("<br>") + '</td>' +
      '<td class="ks-td-rp">' + ksRp(o.Total) + '</td><td>' + ksEsc_(o.Status) + (o.tagihan && o.tagihan.length ? '<br><small>' + ksEsc_(o.tagihan.join(", ")) + '</small>' : '') + (o["Alasan Batal"] ? '<br><small>' + ksEsc_(o["Alasan Batal"]) + '</small>' : '') + '</td>' +
      '<td>' + (bisaBatal ? '<button type="button" class="ks-btn-kecil ks-btn-bahaya" data-aksi="batal-pos" data-id="' + ksEsc_(o["ID PO Supplier"]) + '" onclick="ksBeliBatalPOS_(this)">Batalkan</button>' : '') + '</td></tr>';
  }).join("");
  return '<form class="rjd-beli-form" id="ks-pos-form" onsubmit="return false"><h4 class="rjd-beli-sub rjd-beli-lebar">Terbitkan PO supplier</h4>' +
    '<div class="rjd-beli-field"><label for="ks-pos-supplier">Supplier *</label><select id="ks-pos-supplier" onchange="ksBeliGantiSupplier_()">' + ksBeliSupplierOpsi_("") + '</select></div>' +
    '<div class="rjd-beli-field"><label for="ks-pos-tanggal">Tanggal</label><input id="ks-pos-tanggal" type="date" value="' + ksEsc_(KS_DATA.hariIni || "") + '"></div>' +
    '<div class="rjd-beli-field"><label for="ks-pos-termin">Termin (hari)</label><input id="ks-pos-termin" type="text" inputmode="numeric" placeholder="dari master"></div>' +
    '<div class="rjd-beli-field"><label for="ks-pos-pb">Dari permintaan beli</label><select id="ks-pos-pb">' + pbOpsi + '</select></div>' +
    '<div class="rjd-beli-field rjd-beli-lebar"><label for="ks-pos-catatan">Catatan</label><input id="ks-pos-catatan" type="text" maxlength="200"></div>' +
    '<div class="ks-gulir rjd-beli-lebar"><table class="ks-tabel rjd-beli-tabel" id="ks-pos-item"><thead><tr><th>Item *</th><th>Kode kain</th><th>Qty *</th><th>Satuan</th><th>Harga satuan *</th><th>PPN %</th><th class="ks-td-rp">Subtotal</th><th></th></tr></thead><tbody>' + ksBeliBarisPOSHtml_(0) + '</tbody></table></div>' +
    '<div class="rjd-beli-aksi rjd-beli-lebar"><button type="button" class="ks-btn-kecil" onclick="document.querySelector(\'#ks-pos-item tbody\').insertAdjacentHTML(\'beforeend\', ksBeliBarisPOSHtml_(1))">+ Baris</button>' +
    '<span class="rjd-beli-total">Total <b id="ks-pos-total">Rp 0</b></span><button type="button" class="ks-btn" id="ks-pos-kirim" onclick="ksBeliTerbitPOS_(this)">Terbitkan PO</button><span id="ks-beli-pesan" class="rjd-beli-pesan"></span></div></form>' +
    '<h4 class="rjd-beli-sub">PO supplier (' + pos.length + ')</h4><div class="ks-gulir"><table class="ks-tabel rjd-beli-tabel" id="ks-beli-pos"><thead><tr><th>ID</th><th>Supplier</th><th>Item</th><th class="ks-td-rp">Total</th><th>Status</th><th></th></tr></thead><tbody>' +
    (baris || '<tr><td colspan="6" class="rjd-beli-kosong">Belum ada PO supplier.</td></tr>') + '</tbody></table></div>';
}
function ksBeliGantiSupplier_() { const sel = document.getElementById("ks-pos-supplier"), t = document.getElementById("ks-pos-termin"); if (!sel || !t) return; const o = sel.options[sel.selectedIndex]; if (o && o.dataset.termin !== undefined) t.value = o.dataset.termin; }
function ksBeliItemPOS_() {
  const item = [], galat = [];
  document.querySelectorAll("#ks-pos-item tr.rjd-beli-item").forEach(function (tr, i) {
    const nama = (tr.querySelector(".rjd-beli-nama").value || "").trim(), qT = tr.querySelector(".rjd-beli-qty").value, hT = tr.querySelector(".rjd-beli-harga").value, pT = tr.querySelector(".rjd-beli-ppn").value;
    if (!nama && !String(qT).trim() && !String(hT).trim()) return;
    const qty = ksParseRp_(qT), harga = ksParseRp_(hT), ppn = String(pT).trim() === "" ? 0 : ksParseRp_(pT);
    if (!nama) { galat.push("Baris " + (i + 1) + ": nama item kosong."); return; }
    if (isNaN(qty) || qty <= 0) { galat.push("Baris " + (i + 1) + ": qty '" + qT + "' harus lebih dari 0 (koma = desimal, tanpa titik ribuan)."); return; }
    if (isNaN(harga) || harga < 0) { galat.push("Baris " + (i + 1) + ": harga '" + hT + "' bukan angka."); return; }
    if (isNaN(ppn) || ppn < 0 || ppn > 100) { galat.push("Baris " + (i + 1) + ": PPN % '" + pT + "' tidak masuk akal."); return; }
    const subtotal = Math.round(qty * harga * 100) / 100, total = Math.round(subtotal * (1 + ppn / 100) * 100) / 100;
    tr.querySelector(".rjd-beli-subtotal").textContent = ksRp(total);
    item.push({ nama: nama, kodeItem: (tr.querySelector(".rjd-beli-kode").value || "").trim(), qty: qty, satuan: (tr.querySelector(".rjd-beli-satuan").value || "pcs").trim() || "pcs", hargaSatuan: harga, ppnPersen: ppn, _total: total });
  });
  return { item: item, galat: galat };
}
function ksBeliHitungPOS_() { const k = ksBeliItemPOS_(); const el = document.getElementById("ks-pos-total"); if (el) el.textContent = ksRp(k.item.reduce(function (a, x) { return a + x._total; }, 0)); }
function ksBeliTerbitPOS_(btn) {
  const k = ksBeliItemPOS_(); if (k.galat.length) { ksBeliPesan_(k.galat[0], true); return; }
  if (!k.item.length) { ksBeliPesan_("Isi minimal satu item.", true); return; }
  const idSupplier = document.getElementById("ks-pos-supplier").value; if (!idSupplier) { ksBeliPesan_("Pilih supplier.", true); return; }
  const termin = document.getElementById("ks-pos-termin").value;
  const payload = { idSupplier: idSupplier, tanggal: document.getElementById("ks-pos-tanggal").value, idPB: document.getElementById("ks-pos-pb").value, catatan: (document.getElementById("ks-pos-catatan").value || "").trim(),
    item: k.item.map(function (x) { const y = Object.assign({}, x); delete y._total; return y; }) };
  if (String(termin).trim() !== "") payload.terminHari = ksParseRp_(termin);
  // v443 KEPUTUSAN: isian yang sama sesudah BERHASIL = PO BARU (pesanan kedua barang yang sama ke supplier yang sama), bukan
  // kiriman ulang -- kunci dilepas begitu server menjawab. Form digambar kosong sesudah berhasil dan PO-nya langsung tampil di
  // daftar, jadi isian kembar hanya lahir dari mengetik ulang semuanya dengan sengaja. Yang salah ditolak SERVER, bukan kunci:
  // PO dari PB yang sama -> "PB ... berstatus Jadi PO" (terbitkanPOSupplier_ memeriksa status PB sesudah kunci).
  payload.idPermintaan = rjdKunciIsian_("ks-pos", payload);
  ksBeliKirim_(btn, "terbitkanPOSupplier", payload, function (d) { return d.sudahTercatat ? "PO ini SUDAH terbit sebagai " + d.idPOS + " -- tidak diterbitkan dua kali." : "Terbit " + d.idPOS + " total " + ksRp(d.total) + "."; }, "ks-pos");
}
function ksBeliBatalPOS_(btn) {
  const id = btn.dataset.id, o = (KS_BELI.pos || []).filter(function (x) { return x["ID PO Supplier"] === id; })[0] || {};
  ksAlasanKartu_({ id: "ks-pos-batal", judul: "Batalkan PO supplier", siapa: ksSiapa_(id, [o["Nama Supplier"], o.Total && "Rp " + ksRp(o.Total)]), ket: o["ID PB"] ? ksEsc_(o["ID PB"]) + " kembali bisa dipilih untuk PO lain." : "",
    petunjuk: "mis. barangnya kosong", maks: 200, kirim: function (alasan) { return ksBeliKirim_(btn, "batalkanPOSupplier", { idPOS: id, alasan: alasan }, function (d) { return id + " dibatalkan."; }); } });
}

// ---------------------------------------------------------------- Tagihan supplier
function ksBeliHtmlTS_() {
  const posOpsi = '<option value="">-- tanpa PO --</option>' + (KS_BELI.pos || []).filter(function (o) { return o.Status !== "Batal"; }).map(function (o) { return '<option value="' + ksEsc_(o["ID PO Supplier"]) + '" data-supplier="' + ksEsc_(o["ID Supplier"]) + '">' + ksEsc_(o["ID PO Supplier"] + " " + o["Nama Supplier"] + " " + ksRp(o.Total) + " (" + o.Status + ")") + '</option>'; }).join("");
  const ts = (KS_BELI.ts || []).slice().reverse();
  const baris = ts.map(function (t) {
    return '<tr data-id="' + ksEsc_(t["ID TS"]) + '"' + (t.lewatTempo ? ' class="rjd-beli-awas-baris"' : '') + '><td class="ks-mono">' + ksEsc_(t["ID TS"]) + '<br><small>' + ksEsc_(t.Tanggal) + '</small></td><td>' + ksEsc_(t["Nama Supplier"]) + '<br><small>faktur ' + ksEsc_(t["No Faktur"]) + (t["ID PO Supplier"] ? ', ' + ksEsc_(t["ID PO Supplier"]) : '') + '</small>' + (t["Catatan Selisih"] ? '<br><small class="rjd-beli-awas">' + ksEsc_(t["Catatan Selisih"]) + '</small>' : '') + '</td>' +
      '<td>' + ksEsc_(t["Jatuh Tempo"]) + (t.lewatTempo ? '<br><small class="rjd-beli-awas">LEWAT</small>' : '') + '</td><td class="ks-td-rp">' + ksRp(t.Total) + '</td><td class="ks-td-rp">' + ksRp(t.dibayar) + '</td><td class="ks-td-rp"><b>' + ksRp(t.sisa) + '</b></td><td>' + ksEsc_(t.status) + '</td>' +
      '<td>' + (t.sisa > 0 ? '<button type="button" class="ks-btn-kecil ks-btn-maju" data-aksi="bayar" data-id="' + ksEsc_(t["ID TS"]) + '" onclick="ksBeliBayar_(this)">Bayar</button> ' : '') +
      (!t.dibayar ? '<button type="button" class="ks-btn-kecil ks-btn-bahaya" data-aksi="batal-ts" data-id="' + ksEsc_(t["ID TS"]) + '" onclick="ksBeliBatalTS_(this)">Batalkan</button>' : '') + '</td></tr>';
  }).join("");
  return '<form class="rjd-beli-form" id="ks-ts-form" onsubmit="return false"><h4 class="rjd-beli-sub rjd-beli-lebar">Catat tagihan supplier</h4>' +
    '<div class="rjd-beli-field"><label for="ks-ts-supplier">Supplier *</label><select id="ks-ts-supplier">' + ksBeliSupplierOpsi_("") + '</select></div>' +
    '<div class="rjd-beli-field"><label for="ks-ts-faktur">No faktur *</label><input id="ks-ts-faktur" type="text" maxlength="60"></div>' +
    '<div class="rjd-beli-field"><label for="ks-ts-tanggal">Tanggal</label><input id="ks-ts-tanggal" type="date" value="' + ksEsc_(KS_DATA.hariIni || "") + '"></div>' +
    '<div class="rjd-beli-field"><label for="ks-ts-tempo">Jatuh tempo</label><input id="ks-ts-tempo" type="date" placeholder="dari termin"></div>' +
    '<div class="rjd-beli-field"><label for="ks-ts-pos">PO supplier</label><select id="ks-ts-pos" onchange="var o=this.options[this.selectedIndex]; if (o && o.dataset.supplier) document.getElementById(\'ks-ts-supplier\').value = o.dataset.supplier;">' + posOpsi + '</select></div>' +
    '<div class="rjd-beli-field"><label for="ks-ts-dpp">DPP *</label><input id="ks-ts-dpp" type="text" inputmode="decimal" placeholder="tanpa titik ribuan" oninput="ksBeliHitungTS_()"></div>' +
    '<div class="rjd-beli-field"><label for="ks-ts-ppn">PPN (Rp)</label><input id="ks-ts-ppn" type="text" inputmode="decimal" value="0" oninput="ksBeliHitungTS_()"></div>' +
    '<div class="rjd-beli-field"><label>Total</label><b id="ks-ts-total" class="rjd-beli-total">Rp 0</b></div>' +
    '<div class="rjd-beli-field rjd-beli-lebar"><label for="ks-ts-catatan">Catatan</label><input id="ks-ts-catatan" type="text" maxlength="200"></div>' +
    '<div class="rjd-beli-aksi rjd-beli-lebar"><button type="button" class="ks-btn" id="ks-ts-kirim" onclick="ksBeliCatatTS_(this)">Catat tagihan</button><span id="ks-beli-pesan" class="rjd-beli-pesan"></span></div></form>' +
    '<h4 class="rjd-beli-sub">Tagihan (' + ts.length + ')</h4><div class="ks-gulir"><table class="ks-tabel rjd-beli-tabel" id="ks-beli-ts"><thead><tr><th>ID TS</th><th>Supplier</th><th>Jatuh tempo</th><th class="ks-td-rp">Total</th><th class="ks-td-rp">Dibayar</th><th class="ks-td-rp">Sisa</th><th>Status</th><th></th></tr></thead><tbody>' +
    (baris || '<tr><td colspan="8" class="rjd-beli-kosong">Belum ada tagihan.</td></tr>') + '</tbody></table></div>';
}
function ksBeliHitungTS_() { const d = ksParseRp_(document.getElementById("ks-ts-dpp").value), p = ksParseRp_(document.getElementById("ks-ts-ppn").value || "0"); const el = document.getElementById("ks-ts-total"); if (el) el.textContent = isNaN(d) || isNaN(p) ? "?" : ksRp(Math.round((d + p) * 100) / 100); }
function ksBeliCatatTS_(btn) {
  const idSupplier = document.getElementById("ks-ts-supplier").value, faktur = (document.getElementById("ks-ts-faktur").value || "").trim();
  const dpp = ksParseRp_(document.getElementById("ks-ts-dpp").value), ppnT = document.getElementById("ks-ts-ppn").value, ppn = String(ppnT).trim() === "" ? 0 : ksParseRp_(ppnT);
  if (!idSupplier) { ksBeliPesan_("Pilih supplier.", true); return; }
  if (!faktur) { ksBeliPesan_("No faktur wajib.", true); return; }
  if (isNaN(dpp) || dpp <= 0) { ksBeliPesan_("DPP harus angka lebih dari 0 (koma = desimal, tanpa titik ribuan).", true); return; }
  if (isNaN(ppn) || ppn < 0) { ksBeliPesan_("PPN bukan angka.", true); return; }
  const payload = { idSupplier: idSupplier, noFaktur: faktur, tanggal: document.getElementById("ks-ts-tanggal").value, jatuhTempo: document.getElementById("ks-ts-tempo").value, idPOS: document.getElementById("ks-ts-pos").value, dpp: dpp, ppn: ppn, catatan: (document.getElementById("ks-ts-catatan").value || "").trim() };
  // v443 KEPUTUSAN: isian yang sama sesudah BERHASIL = TANDA SALAH (No Faktur yang sama dari supplier yang sama = utang dicatat
  // dua kali). Penjaganya SERVER, bukan kunci: catatTagihanSupplier_ menolak faktur kembar di antara tagihan HIDUP ("Faktur ...
  // sudah dicatat sebagai TS-..."), permanen dan lintas perangkat -- kunci di layar hilang saat halaman dimuat ulang. Jadi kunci
  // tetap DILEPAS begitu server menjawab: menahannya justru salah sesudah tagihannya DIBATALKAN -- isian yang sama dijawab
  // "SUDAH tercatat sebagai TS-x" padahal TS-x sudah dibalik, dan faktur yang benar tidak bisa dicatat ulang.
  payload.idPermintaan = rjdKunciIsian_("ks-ts", payload);
  ksBeliKirim_(btn, "catatTagihanSupplier", payload, function (d) {
    if (d.sudahTercatat) return "Tagihan ini SUDAH tercatat sebagai " + d.idTS + " -- tidak dicatat dua kali.";
    const s = d.selisih || {}; return "Tercatat " + d.idTS + " " + ksRp(d.total) + ", jatuh tempo " + d.jatuhTempo + (s.catatan ? ". SELISIH: " + s.catatan : ".");
  }, "ks-ts");
}
function ksBeliBatalTS_(btn) {
  const id = btn.dataset.id, t = (KS_BELI.ts || []).filter(function (x) { return x["ID TS"] === id; })[0] || {};
  ksAlasanKartu_({ id: "ks-ts-batal", judul: "Batalkan tagihan", siapa: ksSiapa_(id, [t["Nama Supplier"], t["No Faktur"] && "faktur " + t["No Faktur"], t.Total && "Rp " + ksRp(t.Total)]), ket: "Yang ditambahkan adalah baris pembalik; tagihan aslinya tetap ada.",
    petunjuk: "mis. faktur salah supplier", maks: 200, kirim: function (alasan) { return ksBeliKirim_(btn, "batalkanTagihanSupplier", { idTS: id, alasan: alasan }, function (d) { return id + " dibalik oleh " + d.idPembalik + "."; }); } });
}
/** Tombol Bayar: mengisi FORM KAS (bukan mengirim) -- arah Keluar, kategori Bayar tagihan supplier, Ref = ID TS, jumlah = sisa,
 *  pihak = supplier. Orang tinggal memilih akun & menekan Simpan; servernya (pbPeriksaBayarTagihan_) menjaga Ref & sisa. */
function ksBeliBayar_(btn) {
  const id = btn.dataset.id, t = (KS_BELI.ts || []).filter(function (x) { return x["ID TS"] === id; })[0]; if (!t || !ksFormLepas_()) return;
  if (typeof ksAksiTutup_ === "function") ksAksiTutup_();
  // v448: daftar tagihan di tab "Pembelian & stok", form kas di tab "Buku kas" -- pindah DULU: di belakang formnya yang terlihat harus buku
  // kasnya, tempat pembayaran itu muncul sesudah Simpan. Form melayangnya dibuka ksCatatBuka_ di bawah.
  if (typeof ksPilihTab === "function") ksPilihTab("buku");
  const radio = document.querySelector('input[name="ks-arah"][value="Keluar"]'); if (radio) { radio.checked = true; if (typeof ksFormArahBerubah === "function") ksFormArahBerubah(); }
  const isi = function (elId, v) { const el = document.getElementById(elId); if (el) el.value = v; };
  isi("ks-in-kategori", KS_BELI.kategoriBayar || "Bayar tagihan supplier"); isi("ks-in-jumlah", ksRpIsian_(t.sisa)); isi("ks-in-ref", id); isi("ks-in-pihak", t["Nama Supplier"] || ""); isi("ks-in-ket", "Bayar faktur " + (t["No Faktur"] || "") + " " + (t["Nama Supplier"] || ""));
  if (typeof ksPanduanKategori_ === "function") ksPanduanKategori_();
  ksCatatBuka_();   // sebelum pesannya: dibuka = pesan lama dikosongkan
  const selKat = document.getElementById("ks-in-kategori");
  if (selKat && selKat.value !== (KS_BELI.kategoriBayar || "Bayar tagihan supplier")) { ksPesan_("Kategori 'Bayar tagihan supplier' belum ada di SD Kategori Kas -- jalankan siapkanPembelian() di editor dulu.", true); return; }
  ksPesan_("Form kas terisi untuk " + id + " (sisa " + ksRp(t.sisa) + "). Pilih akun, periksa jumlah, lalu Simpan.", false);
  const f = document.getElementById("ks-in-akun"); if (f) f.focus();
}

/* ============================================================================
 * ROADMAP-ERP Tahap 3 sub-rilis C (v381) -- KARTU "STOK & PERSEDIAAN" DI HALAMAN KAS (finance/owner): nilai
 * persediaan RJD (rata-rata bergerak), opname yang menunggu persetujuan (Setujui/Tolak; item baru minta nilai satuan),
 * mutasi terakhir. Dimuat MALAS (pola jurnal/pembelian). Rute getStok/setujuiOpname (gs @415).
 * ========================================================================== */
let KS_STOK = null, KS_STOK_URUT = 0, KS_STOK_STATUS = "", KS_STOK_TAB = "opname", KS_STOK_PESAN = null;

function ksStokWadah_() {
  let el = document.getElementById("ks-stok");
  if (el) return el;
  const jangkar = document.getElementById("ks-beli") || document.getElementById("ks-master-supplier") || document.getElementById("ks-jurnal") || document.getElementById("ks-rekon"); if (!jangkar || !jangkar.parentNode) return null;
  el = document.createElement("div"); el.id = "ks-stok";
  jangkar.parentNode.insertBefore(el, jangkar.nextSibling);
  return el;
}
function ksRenderStok_() {
  const el = ksStokWadah_(); if (!el) return;
  if (!KS_DATA || !KS_DATA.bisaFinance) { el.innerHTML = ""; KS_STOK = null; return; }
  if (KS_STOK || KS_STOK_STATUS) { ksStokRender_(); return; }
  el.innerHTML = '<div class="ks-kartu"><div class="ks-kartu-judul">Stok &amp; persediaan</div>' +
    '<p class="ks-info">Saldo gudang dari ledger SD Stok (nilai rata-rata bergerak, hanya barang milik RJD yang bernilai), opname dari lantai yang menunggu persetujuan, dan mutasi terakhir. Selisih opname yang disetujui menjadi penyesuaian persediaan (jurnal 791).</p>' +
    '<div class="ks-aksi"><button id="ks-stok-buka" class="ks-btn" type="button" onclick="ksStokMuat()">Buka stok</button></div></div>';
}
function ksStokMuat() {
  const urut = ++KS_STOK_URUT;
  KS_STOK_STATUS = "memuat"; ksStokRender_();
  ksKirim_("getStok").then(function (d) { if (urut !== KS_STOK_URUT) return; KS_STOK = d; KS_STOK_STATUS = ""; ksStokRender_(); })
    .catch(function (e) { if (urut !== KS_STOK_URUT) return; KS_STOK_STATUS = /Failed to fetch|NetworkError|jaringan/i.test(String(e && e.message || e)) ? "Data stok tidak sampai ke server -- sambungan terputus di tengah jalan. Coba lagi." : "Gagal memuat: " + String((e && e.message) || e); ksStokRender_(); });
}
function ksStokTab(t) { KS_STOK_TAB = t; ksStokRender_(); }
function ksStokPesan_(teks, galat) { const kelas = "rjd-beli-pesan" + (galat ? " rjd-beli-galat" : (teks ? " rjd-beli-ok" : "")); KS_STOK_PESAN = teks ? { teks: teks, kelas: kelas } : null; const el = document.getElementById("ks-stok-pesan"); if (el) { el.textContent = teks || ""; el.className = kelas; } }
function ksStokRender_() {
  const el = ksStokWadah_(); if (!el) return;
  const judul = '<div class="ks-kartu-judul">Stok &amp; persediaan</div>';
  if (KS_STOK_STATUS) {
    const memuat = KS_STOK_STATUS === "memuat";
    el.innerHTML = '<div class="ks-kartu">' + judul + '<p class="' + (memuat ? 'ks-info' : 'ks-galat') + '" id="ks-stok-status">' + ksEsc_(memuat ? "Memuat stok..." : KS_STOK_STATUS) + '</p>' + (memuat ? '' : '<div class="ks-aksi"><button class="ks-btn" type="button" onclick="ksStokMuat()">Coba lagi</button></div>') + '</div>';
    return;
  }
  if (!KS_STOK) return;
  const opname = KS_STOK.opname || [], perOp = {}; opname.forEach(function (o) { (perOp[o["ID Opname"]] = perOp[o["ID Opname"]] || []).push(o); });
  const menunggu = Object.keys(perOp).filter(function (id) { return perOp[id][0].Status === "Diajukan"; }).length;
  const tab = function (k, label, n) { return '<button type="button" class="rjd-beli-tab' + (KS_STOK_TAB === k ? ' active' : '') + '" data-tab="' + k + '" onclick="ksStokTab(\'' + k + '\')">' + label + (n ? ' <span class="rjd-beli-lencana">' + n + '</span>' : '') + '</button>'; };
  let isi = "";
  if (KS_STOK_TAB === "saldo") {
    isi = '<div class="ks-gulir"><table class="ks-tabel rjd-beli-tabel" id="ks-stok-saldo"><thead><tr><th>Kode</th><th>Item</th><th>Pemilik</th><th class="ks-td-rp">Qty</th><th class="ks-td-rp">Rata-rata</th><th class="ks-td-rp">Nilai</th></tr></thead><tbody>' +
      ((KS_STOK.saldo || []).map(function (s) { return '<tr data-kode="' + ksEsc_(s.kode) + '"><td class="ks-mono">' + ksEsc_(s.kode.indexOf("NAMA:") === 0 ? "(tanpa kode)" : s.kode) + '</td><td>' + ksEsc_(s.nama) + '</td><td>' + ksEsc_(s.pemilik + (s.idKlien ? " " + s.idKlien : "")) + '</td><td class="ks-td-rp">' + ksEsc_(s.qty + " " + s.satuan) + '</td><td class="ks-td-rp">' + (s.pemilik === "RJD" ? ksRp(s.rata || 0) : "-") + '</td><td class="ks-td-rp">' + (s.pemilik === "RJD" ? ksRp(s.nilai || 0) : "-") + '</td></tr>'; }).join("") || '<tr><td colspan="6" class="rjd-beli-kosong">Belum ada saldo.</td></tr>') + '</tbody></table></div>';
  } else if (KS_STOK_TAB === "mutasi") {
    isi = '<div class="ks-gulir"><table class="ks-tabel rjd-beli-tabel" id="ks-stok-mutasi"><thead><tr><th>Tanggal</th><th>ID</th><th>Item</th><th>Pemilik</th><th class="ks-td-rp">Qty</th><th class="ks-td-rp">Nilai</th><th>Sumber</th></tr></thead><tbody>' +
      ((KS_STOK.mutasi || []).slice().reverse().slice(0, 60).map(function (m) { return '<tr><td>' + ksEsc_(m.Tanggal) + '</td><td class="ks-mono">' + ksEsc_(m["ID Mutasi"]) + '</td><td>' + ksEsc_(m["Nama Item"]) + '</td><td>' + ksEsc_(m.Pemilik) + '</td><td class="ks-td-rp">' + ksEsc_(m.Qty + " " + m.Satuan) + '</td><td class="ks-td-rp">' + ksRp(m.Nilai || 0) + '</td><td>' + ksEsc_(m.Sumber + (m.Ref ? " " + m.Ref : "")) + '</td></tr>'; }).join("") || '<tr><td colspan="7" class="rjd-beli-kosong">Belum ada mutasi.</td></tr>') + '</tbody></table></div>';
  } else {
    const baris = Object.keys(perOp).reverse().map(function (id) {
      const b = perOp[id], s = b[0], diajukan = s.Status === "Diajukan";
      return '<tr data-id="' + ksEsc_(id) + '"><td class="ks-mono">' + ksEsc_(id) + '<br><small>' + ksEsc_(s.Tanggal) + ' ' + ksEsc_(s["Dicatat Oleh"]) + '</small></td>' +
        '<td>' + b.map(function (o) { return ksEsc_(o["Nama Item"] + " (" + o.Pemilik + "): sistem " + o["Qty Sistem"] + ", hitung " + o["Qty Hitung"] + " -> " + (Number(o.Selisih) > 0 ? "+" : "") + o.Selisih + " " + o.Satuan) + (o.Alasan ? ' <small>' + ksEsc_(o.Alasan) + '</small>' : ''); }).join("<br>") + '</td>' +
        '<td>' + ksEsc_(s.Status) + (s.Catatan ? '<br><small>' + ksEsc_(s.Catatan) + '</small>' : '') + '</td>' +
        '<td>' + (diajukan ? '<button type="button" class="ks-btn-kecil ks-btn-maju" data-aksi="setuju" data-id="' + ksEsc_(id) + '" onclick="ksStokPutus_(this, \'Disetujui\')">Setujui</button> <button type="button" class="ks-btn-kecil ks-btn-bahaya" data-aksi="tolak" data-id="' + ksEsc_(id) + '" onclick="ksStokPutus_(this, \'Ditolak\')">Tolak</button>' : '') + '</td></tr>';
    }).join("");
    isi = '<p class="ks-info">Opname dari gudang. Item RJD yang BARU (sistem 0) butuh nilai satuan saat disetujui -- ditanyakan sesudah Setujui ditekan; tanpa itu nilainya 0 dan persediaan kurang dicatat.</p>' +
      '<div class="ks-gulir"><table class="ks-tabel rjd-beli-tabel" id="ks-stok-opname"><thead><tr><th>ID</th><th>Item</th><th>Status</th><th></th></tr></thead><tbody>' + (baris || '<tr><td colspan="4" class="rjd-beli-kosong">Belum ada opname.</td></tr>') + '</tbody></table></div>';
  }
  el.innerHTML = '<div class="ks-kartu">' + judul +
    '<div class="rjd-beli-ringkas"><div><span>Nilai persediaan RJD</span><b>' + ksRp(KS_STOK.nilaiRJD || 0) + '</b></div><div><span>Item bersaldo</span><b>' + (KS_STOK.saldo || []).length + '</b></div><div' + (KS_STOK.tanpaKode ? ' class="rjd-beli-awas"' : '') + '><span>Mutasi tanpa kode</span><b>' + (KS_STOK.tanpaKode || 0) + '</b></div><div><button class="ks-btn-kecil" type="button" onclick="ksStokMuat()">Muat ulang</button></div></div>' +
    '<div class="rjd-beli-tabs">' + tab("opname", "Opname", menunggu) + tab("saldo", "Saldo") + tab("mutasi", "Mutasi") + '</div><span id="ks-stok-pesan" class="rjd-beli-pesan"></span><div id="ks-stok-isi">' + isi + '</div></div>';
  if (KS_STOK_PESAN) { const p = document.getElementById("ks-stok-pesan"); if (p) { p.textContent = KS_STOK_PESAN.teks; p.className = KS_STOK_PESAN.kelas; } }
}
function ksStokPutus_(btn, keputusan) {
  const id = btn.dataset.id, b = ((KS_STOK && KS_STOK.opname) || []).filter(function (o) { return o["ID Opname"] === id; }), s = b[0] || {}, siapa = ksSiapa_(id, [s.Tanggal && ksPoTgl_(s.Tanggal), s["Dicatat Oleh"], b.length + " item"]);
  const kirim = function (lain) {
    const payload = Object.assign({ idOpname: id, keputusan: keputusan }, lain), teksAsli = btn.textContent; btn.disabled = true; btn.textContent = "Mengirim...";
    const pulih = function () { if (btn.isConnected) { btn.disabled = false; btn.textContent = teksAsli; } };
    return ksKirim_("setujuiOpname", { payload: payload }).then(function (d) { pulih(); ksStokPesan_(id + " -> " + (d.status || keputusan) + (d.sudahDiputuskan ? " (sudah diputuskan sebelumnya)" : "") + (d.penyesuaian ? ", " + d.penyesuaian + " penyesuaian" : "") + (d.tanpaNilai && d.tanpaNilai.length ? " -- TANPA NILAI: " + d.tanpaNilai.join(", ") : "") + "."); ksStokMuat(); if (KS_JURNAL) ksJurnalMuat(); return true; })   // jurnal yang sedang tampil ikut disegarkan: penyesuaian = entri baru
      .catch(function (e) {
        pulih(); const jaringan = ksJaringan_(e);
        const teks = jaringan ? "Tidak sampai ke server -- sambungan terputus di tengah jalan. Daftar dimuat ulang; lihat statusnya sebelum mengirim lagi." : String((e && e.message) || e);
        ksStokPesan_(teks, true); if (jaringan) ksStokMuat(); return teks;
      });
  };
  if (keputusan === "Ditolak") { ksAlasanKartu_({ id: "ks-stok-tolak", judul: "Tolak opname", siapa: siapa, petunjuk: "mis. hitungannya perlu diulang", maks: 200, kirim: function (alasan) { return kirim({ alasan: alasan }); } }); return; }
  const ada = {}, baru = b.filter(function (o) { const k = o["Kode Item"], ya = Number(o["Qty Sistem"]) === 0 && Number(o.Selisih) > 0 && o.Pemilik !== "Klien" && !ada[k]; if (ya) ada[k] = 1; return ya; });   // servernya membaca nilai per KODE
  if (!baru.length) { kirim({}); return; }
  rjdKartu_({ id: "ks-stok-nilai", judul: "Setujui opname", siapa: siapa, ket: (baru.length > 1 ? baru.length + " item ini baru" : "Item ini baru") + " di gudang, jadi nilainya belum diketahui. Yang dikosongkan dicatat Rp 0, dan nilai persediaan jadi kurang.",
    isian: baru.map(function (o, i) { return { nama: "n" + i, label: o["Nama Item"] + " (Rp per " + (o.Satuan || "satuan") + ")", jenis: "angka", petunjuk: "mis. 1.500", wajib: false }; }), utama: true, tombol: "Setujui opname",
    periksa: function (n) {
      let sebab = "";
      baru.some(function (o, i) { const t = n["n" + i], v = ksParseRp_(t); if (!isNaN(v) && v >= 0) return false; sebab = o["Nama Item"] + ": " + (v < 0 ? "nilainya tidak boleh kurang dari 0." : ksGalatRp_(t)); const k = document.getElementById("rjd-ml-n" + i); if (k) k.focus(); return true; });
      return sebab;
    },
    kirim: function (n) { const nilai = {}; baru.forEach(function (o, i) { nilai[o["Kode Item"]] = ksParseRp_(n["n" + i]); }); return kirim({ nilaiSatuan: nilai }); } });
}


/* ============================================================================
 * ROADMAP-ERP Tahap 4 sub-rilis B (v384) -- KARTU "BIAYA & MARGIN PER PO" DI HALAMAN KAS (owner/finance; admin ditolak
 * server lewat bpoBolehLihat_). Rekap dari cache SD Rekap Biaya PO (gs @418 getBiayaPO), tombol Hitung ulang
 * (hitungUlangBiayaPO, 2-3 menit), tab per PO (saring cari / klien / hanya lengkap -- hanya TABELNYA yang ditulis ulang,
 * kotak cari tidak dibongkar, pola v348) & per klien, rincian satu PO dihitung SEGAR saat barisnya diklik. Dimuat MALAS
 * (pola stok). Angka per PO = MARGIN KONTRIBUSI. PO yang belum lengkap TETAP tampil beserta sebabnya (kolom Catatan) --
 * margin yang komponennya belum terisi lebih berbahaya disembunyikan daripada ditandai.
 * ========================================================================== */
let KS_BIAYA = null, KS_BIAYA_URUT = 0, KS_BIAYA_STATUS = "", KS_BIAYA_TAB = "po", KS_BIAYA_PESAN = null, KS_BIAYA_RINCI = null, KS_BIAYA_SIBUK = false;
const KS_BIAYA_SARING = { q: "", klien: "", lengkap: false };

function ksBiayaWadah_() {
  let el = document.getElementById("ks-biaya");
  if (el) return el;
  const jangkar = document.getElementById("ks-stok") || document.getElementById("ks-beli") || document.getElementById("ks-jurnal") || document.getElementById("ks-rekon"); if (!jangkar || !jangkar.parentNode) return null;
  el = document.createElement("div"); el.id = "ks-biaya";
  jangkar.parentNode.insertBefore(el, jangkar.nextSibling);
  return el;
}
function ksRenderBiaya_() {
  const el = ksBiayaWadah_(); if (!el) return;
  if (!KS_DATA || !KS_DATA.bisaFinance) { el.innerHTML = ""; KS_BIAYA = null; return; }
  if (KS_BIAYA || KS_BIAYA_STATUS) { ksBiayaRender_(); return; }
  el.innerHTML = '<div class="ks-kartu"><div class="ks-kartu-judul">Biaya &amp; margin per PO</div>' +
    '<p class="ks-info">Margin kontribusi per PO: pendapatan invoice dikurangi kain, aksesoris, dan sablon (buku kas menurut Ref PO, dan stok), upah (gaji yang dibayar, dibagi menurut menit kerja), subkon (setoran x tarif), dan biaya bersama. Dihitung tiap malam; Hitung ulang memperbaruinya sekarang.</p>' +
    '<div class="ks-aksi"><button id="ks-biaya-buka" class="ks-btn" type="button" onclick="ksBiayaMuat()">Buka rekap</button></div></div>';
}
function ksBiayaMuat() {
  const urut = ++KS_BIAYA_URUT;
  KS_BIAYA_STATUS = "memuat"; KS_BIAYA_RINCI = null; ksBiayaRender_(); ksPoSisaMuat_();
  ksKirim_("getBiayaPO").then(function (d) { if (urut !== KS_BIAYA_URUT) return; KS_BIAYA = d; KS_BIAYA_STATUS = ""; ksBiayaRender_(); })
    .catch(function (e) { if (urut !== KS_BIAYA_URUT) return; KS_BIAYA_STATUS = /Failed to fetch|NetworkError|jaringan/i.test(String(e && e.message || e)) ? "Rekap biaya tidak sampai ke server -- sambungan terputus di tengah jalan. Coba lagi." : String(e && e.message || e); ksBiayaRender_(); });
}
function ksBiayaHitung() {
  if (KS_BIAYA_SIBUK) return;
  KS_BIAYA_SIBUK = true; ksBiayaPesan_("Menghitung ulang dari semua ledger (bisa 2-3 menit)...", false); ksBiayaRender_();
  ksKirim_("hitungUlangBiayaPO").then(function (d) {
    KS_BIAYA_SIBUK = false;
    ksBiayaPesan_("Rekap diperbarui: " + d.jumlahPO + " PO, " + d.lengkap + " lengkap" + (d.tanpaPO ? ", " + d.tanpaPO + " baris kas biaya PO tanpa Ref PO yang dikenal" : "") + ".", false);
    ksBiayaMuat();
  }).catch(function (e) { KS_BIAYA_SIBUK = false; ksBiayaPesan_(String(e && e.message || e), true); ksBiayaRender_(); });
}
function ksBiayaTab(t) { KS_BIAYA_TAB = t; ksBiayaRender_(); }
function ksBiayaPesan_(teks, galat) {
  const kelas = "rjd-beli-pesan" + (galat ? " rjd-beli-galat" : (teks ? " rjd-beli-ok" : ""));
  KS_BIAYA_PESAN = teks ? { teks: teks, kelas: kelas } : null;
  const el = document.getElementById("ks-biaya-pesan"); if (el) { el.textContent = teks || ""; el.className = kelas; }
}
function ksBiayaSaring_() {
  const q = document.getElementById("ks-biaya-cari"), k = document.getElementById("ks-biaya-klien"), l = document.getElementById("ks-biaya-lengkap");
  KS_BIAYA_SARING.q = q ? q.value.trim().toLowerCase() : ""; KS_BIAYA_SARING.klien = k ? k.value : ""; KS_BIAYA_SARING.lengkap = !!(l && l.checked);
  ksKomboSinkron_(k);   // v449: select diubah lewat jalur mana pun -> kotak ketiknya ikut (kecuali sedang diketik)
  const w = document.getElementById("ks-biaya-tabel"); if (w) w.innerHTML = ksBiayaTabelHtml_();
}
function ksBiayaTersaring_() {
  return (KS_BIAYA && KS_BIAYA.rekap || []).filter(function (r) {
    if (KS_BIAYA_SARING.klien && String(r["ID Klien"]) !== KS_BIAYA_SARING.klien) return false;
    if (KS_BIAYA_SARING.lengkap && r.Lengkap !== "Ya") return false;
    if (KS_BIAYA_SARING.q && [r["ID Purchase Order"], r["ID Klien"], r["Status PO"], r.Catatan].join(" ").toLowerCase().indexOf(KS_BIAYA_SARING.q) === -1) return false;
    return true;
  });
}
function ksBiayaRp_(v) { return v === "" || v === null || v === undefined ? "-" : ksRp(v); }
function ksBiayaTabelHtml_() {
  const baris = ksBiayaTersaring_(), semua = (KS_BIAYA && KS_BIAYA.rekap || []).length;
  if (!baris.length) return '<p class="ks-info" id="ks-biaya-kosong">' + (semua ? "Tidak ada PO yang cocok dengan saringan." : "Belum ada PO di rekap.") + '</p>';
  return '<p class="ks-info">' + (baris.length === semua ? semua + " PO" : "Tersaring " + baris.length + " dari " + semua + " PO") + ' &#183; klik baris untuk rincian per komponen</p>' +
    '<div class="ks-gulir"><table class="ks-tabel rjd-beli-tabel" id="ks-biaya-po"><thead><tr><th>PO</th><th>Klien</th><th>Status</th><th class="ks-td-rp">Pendapatan</th>' +
    '<th class="ks-td-rp">Kain</th><th class="ks-td-rp">Aksesoris</th><th class="ks-td-rp">Upah</th><th class="ks-td-rp">Subkon + sablon</th><th class="ks-td-rp">Overhead</th>' +
    '<th class="ks-td-rp">Margin</th><th class="ks-td-rp">%</th><th>Lengkap</th></tr></thead><tbody>' +
    baris.map(function (r) {
      const m = Number(r["Margin Kontribusi"]) || 0, belum = r.Lengkap !== "Ya";
      return '<tr class="ks-biaya-baris' + (belum ? ' ks-biaya-belum' : '') + '" data-po="' + ksEsc_(r["ID Purchase Order"]) + '" onclick="ksBiayaRinci(\'' + rjdAttrJs_(r["ID Purchase Order"]) + '\')">' +
        '<td class="ks-mono">' + ksEsc_(r["ID Purchase Order"]) + '</td><td>' + ksEsc_(r["ID Klien"]) + '</td><td>' + ksEsc_(r["Status PO"]) + (r["Status Biaya"] === "Ditutup" ? ' <small>(biaya ditutup)</small>' : '') + '</td>' +
        '<td class="ks-td-rp">' + ksBiayaRp_(r.Pendapatan) + '</td><td class="ks-td-rp">' + ksBiayaRp_(r.Kain) + '</td><td class="ks-td-rp">' + ksBiayaRp_(r.Aksesoris) + '</td>' +
        '<td class="ks-td-rp">' + ksBiayaRp_(r.Upah) + '</td><td class="ks-td-rp">' + ksBiayaRp_((Number(r.Subkon) || 0) + (Number(r.Sablon) || 0)) + '</td>' +
        '<td class="ks-td-rp">' + ksBiayaRp_(r.Overhead) + (r["Overhead Sementara"] === "Ya" ? ' <small>sementara</small>' : '') + '</td>' +
        '<td class="ks-td-rp' + (m < 0 ? ' ks-biaya-rugi' : '') + '">' + ksRp(m) + '</td><td class="ks-td-rp">' + (r["Margin %"] === "" ? "-" : ksEsc_(String(r["Margin %"]).replace(".", ",")) + "%") + '</td>' +
        '<td>' + (belum ? '<span class="ks-biaya-catatan" title="' + ksEsc_(r.Catatan) + '">Belum &#183; ' + ksEsc_(r.Catatan) + '</span>' : 'Ya') + '</td></tr>';
    }).join("") + '</tbody></table></div>';
}
function ksBiayaKlienHtml_() {
  const k = (KS_BIAYA && KS_BIAYA.perKlien) || [];
  if (!k.length) return '<p class="ks-info">Belum ada data per klien.</p>';
  return '<div class="ks-gulir"><table class="ks-tabel rjd-beli-tabel" id="ks-biaya-klien-tabel"><thead><tr><th>Klien</th><th class="ks-td-rp">PO</th><th class="ks-td-rp">Pendapatan</th><th class="ks-td-rp">Total biaya</th><th class="ks-td-rp">Margin</th><th class="ks-td-rp">%</th><th class="ks-td-rp">Lengkap</th></tr></thead><tbody>' +
    k.map(function (x) {
      return '<tr data-klien="' + ksEsc_(x.idKlien) + '"><td>' + ksEsc_(x.idKlien) + '</td><td class="ks-td-rp">' + x.po + '</td><td class="ks-td-rp">' + ksRp(x.pendapatan) + '</td><td class="ks-td-rp">' + ksRp(x.biaya) + '</td>' +
        '<td class="ks-td-rp' + (x.margin < 0 ? ' ks-biaya-rugi' : '') + '">' + ksRp(x.margin) + '</td><td class="ks-td-rp">' + (x.marginPersen === null ? "-" : String(x.marginPersen).replace(".", ",") + "%") + '</td>' +
        '<td class="ks-td-rp">' + x.lengkap + ' / ' + x.po + '</td></tr>';
    }).join("") + '</tbody></table></div>' +
    '<p class="ks-info">Margin per klien hanya seutuh PO yang LENGKAP -- kolom terakhir menyebut berapa dari berapa.</p>';
}
function ksBiayaRinci(id) {
  KS_BIAYA_RINCI = { id: id, status: "memuat" }; ksBiayaRender_();
  ksKirim_("getBiayaPO", { payload: { idPurchaseOrder: id } })
    .then(function (d) { if (!KS_BIAYA_RINCI || KS_BIAYA_RINCI.id !== id) return; KS_BIAYA_RINCI = { id: id, data: d }; ksBiayaRender_(); })
    .catch(function (e) { if (!KS_BIAYA_RINCI || KS_BIAYA_RINCI.id !== id) return; KS_BIAYA_RINCI = { id: id, status: String(e && e.message || e) }; ksBiayaRender_(); });
}
function ksBiayaRinciHtml_() {
  const r = KS_BIAYA_RINCI; if (!r) return "";
  if (r.status === "memuat") return '<div class="ks-biaya-rinci" id="ks-biaya-rinci"><p class="ks-info">Menghitung rincian ' + ksEsc_(r.id) + ' dari sumbernya...</p></div>';
  if (r.status) return '<div class="ks-biaya-rinci" id="ks-biaya-rinci"><p class="ks-galat">' + ksEsc_(r.status) + '</p></div>';
  const d = r.data, k = d.rekap || {}, rows = d.rincian || [];
  return '<div class="ks-biaya-rinci" id="ks-biaya-rinci"><div class="ks-kartu-judul">Rincian ' + ksEsc_(r.id) + ' <small>(dihitung segar dari sumber)</small></div>' +
    '<div class="rjd-beli-ringkas"><div>Pendapatan<b>' + ksRp(k.Pendapatan) + '</b></div><div>Total biaya<b>' + ksRp(k["Total Biaya"]) + '</b></div><div>Margin<b class="' + ((Number(k["Margin Kontribusi"]) || 0) < 0 ? 'ks-biaya-rugi' : '') + '">' + ksRp(k["Margin Kontribusi"]) + '</b></div>' +
    '<div>Status biaya<b>' + ksEsc_(k["Status Biaya"] || "-") + (k["Tanggal Tutup"] ? ' (tutup ' + ksEsc_(k["Tanggal Tutup"]) + ')' : '') + '</b></div>' +
    (k["Varian Biaya"] !== "" && k["Varian Biaya"] !== undefined ? '<div>Varian vs estimasi<b>' + ksRp(k["Varian Biaya"]) + '</b></div>' : '') +
    (Number(k["Biaya Sesudah Tutup"]) ? '<div class="rjd-beli-awas">Biaya sesudah tutup<b>' + ksRp(k["Biaya Sesudah Tutup"]) + '</b></div>' : '') + '</div>' +
    (k.Catatan ? '<p class="ks-info">Catatan: ' + ksEsc_(k.Catatan) + '</p>' : '') +
    '<div class="ks-gulir"><table class="ks-tabel rjd-beli-tabel" id="ks-biaya-rinci-tabel"><thead><tr><th>Tanggal</th><th>Komponen</th><th class="ks-td-rp">Nilai</th><th>Sumber</th><th>Ref</th></tr></thead><tbody>' +
    rows.map(function (x) { return '<tr><td>' + ksEsc_(x.tanggal) + '</td><td>' + ksEsc_(x.komponen) + '</td><td class="ks-td-rp">' + ksRp(x.nilai) + '</td><td>' + ksEsc_(x.sumber) + '</td><td class="ks-mono">' + ksEsc_(x.ref) + '</td></tr>'; }).join("") +
    '</tbody></table></div><div class="ks-aksi"><button class="ks-btn" type="button" onclick="KS_BIAYA_RINCI=null;ksBiayaRender_()">Tutup rincian</button></div></div>';
}
function ksBiayaRender_() {
  const el = ksBiayaWadah_(); if (!el) return;
  const judul = '<div class="ks-kartu-judul">Biaya &amp; margin per PO</div>';
  if (KS_BIAYA_STATUS) {
    const memuat = KS_BIAYA_STATUS === "memuat";
    el.innerHTML = '<div class="ks-kartu">' + judul + '<p class="' + (memuat ? 'ks-info' : 'ks-galat') + '" id="ks-biaya-status">' + ksEsc_(memuat ? "Memuat rekap biaya..." : KS_BIAYA_STATUS) + '</p>' +
      (memuat ? '' : '<div class="ks-aksi"><button class="ks-btn" type="button" onclick="ksBiayaMuat()">Coba lagi</button></div>') + '</div>';
    return;
  }
  if (!KS_BIAYA) return;
  const pesan = '<div id="ks-biaya-pesan" class="' + (KS_BIAYA_PESAN ? KS_BIAYA_PESAN.kelas : 'rjd-beli-pesan') + '">' + (KS_BIAYA_PESAN ? ksEsc_(KS_BIAYA_PESAN.teks) : '') + '</div>';
  const tombolHitung = '<button id="ks-biaya-hitung" class="ks-btn" type="button" onclick="ksBiayaHitung()"' + (KS_BIAYA_SIBUK ? ' disabled' : '') + '>' + (KS_BIAYA_SIBUK ? 'Menghitung...' : 'Hitung ulang') + '</button>';
  if (!KS_BIAYA.adaCache) {
    el.innerHTML = '<div class="ks-kartu">' + judul + '<p class="ks-info" id="ks-biaya-belum">Rekap belum pernah dihitung. Hitung sekarang: invoice, stok, buku kas, slip gaji, dan setoran subkon dibaca ulang; 2-3 menit.</p><div id="ks-po-sisa"></div>' +
      pesan + '<div class="ks-aksi">' + tombolHitung + '</div></div>';
    ksPoSisaGambar_(); return;
  }
  const rekap = KS_BIAYA.rekap || [], lengkap = rekap.filter(function (r) { return r.Lengkap === "Ya"; }).length;
  const klien = []; rekap.forEach(function (r) { const k = String(r["ID Klien"] || ""); if (k && klien.indexOf(k) === -1) klien.push(k); }); klien.sort();
  const tab = function (k, label) { return '<button type="button" class="rjd-beli-tab' + (KS_BIAYA_TAB === k ? ' active' : '') + '" data-tab="' + k + '" onclick="ksBiayaTab(\'' + k + '\')">' + label + '</button>'; };
  let isi = "";
  if (KS_BIAYA_TAB === "klien") isi = ksBiayaKlienHtml_();
  else isi = '<div class="ks-saring ks-biaya-saring"><input id="ks-biaya-cari" type="search" placeholder="cari PO / klien / catatan" value="' + ksEsc_(KS_BIAYA_SARING.q) + '" oninput="ksBiayaSaring_()">' +
    '<select id="ks-biaya-klien" onchange="ksBiayaSaring_()"><option value="">semua klien</option>' + klien.map(function (k) { return '<option value="' + ksEsc_(k) + '"' + (KS_BIAYA_SARING.klien === k ? ' selected' : '') + '>' + ksEsc_(k) + '</option>'; }).join("") + '</select>' +
    '<label><input id="ks-biaya-lengkap" type="checkbox" onchange="ksBiayaSaring_()"' + (KS_BIAYA_SARING.lengkap ? ' checked' : '') + '> hanya yang lengkap</label></div>' +
    '<div id="ks-biaya-tabel">' + ksBiayaTabelHtml_() + '</div>';
  el.innerHTML = '<div class="ks-kartu">' + judul +
    '<div class="rjd-beli-ringkas"><div>PO di rekap<b>' + rekap.length + '</b></div><div>Lengkap<b>' + lengkap + ' dari ' + rekap.length + '</b></div>' +
    '<div>Diperbarui<b>' + ksEsc_(KS_BIAYA.diperbarui || "-") + '</b></div><div>Tutup biaya<b>kirim terakhir + ' + ksEsc_(String(KS_BIAYA.tutupHari || 30)) + ' hari</b></div></div>' +
    '<div id="ks-po-sisa"></div><div class="rjd-beli-tabs">' + tab("po", "Per PO") + tab("klien", "Per klien") + '</div>' + pesan + isi + ksBiayaRinciHtml_() +
    '<div class="ks-aksi">' + tombolHitung + '<button class="ks-btn" type="button" onclick="ksBiayaMuat()">Muat ulang</button></div></div>';
  // v449 (Femri 28 Nov 2026): filter klien dicari dengan mengetik, sama dengan filter buku kas. Kartu ini digambar ulang lewat
  // innerHTML, jadi kombonya dipasang ulang tiap render (idempoten per ELEMEN -- select yang baru lahir belum bertanda).
  ksKomboPasang_(document.getElementById("ks-biaya-klien"));
  ksPoSisaGambar_();
}


/* ============================================================================
 * ROADMAP-ERP Tahap 6 sub-rilis B (v386, butuh gs >= @421) -- KARTU "LAPORAN KEUANGAN & TUTUP PERIODE" di halaman Kas
 * (owner/finance). Semua angka dari getLaporanKeuangan {bulan: KS_BULAN} -- diturunkan server dari jurnal, tidak dihitung di
 * sini. Dimuat MALAS; bulan berganti = laporan lama dibuang (laporan bulan lain bukan jawaban). Enam tab: Neraca (aset =
 * kewajiban + ekuitas + laba kumulatif, lencana SEIMBANG dari angka server), Laba rugi (bulan & kumulatif), Arus kas, PPh
 * (dua basis DISANDINGKAN -- layar tidak memilih), Syarat tutup (daftar syarat + tombol Tutup periode yang hanya hidup
 * kalau SEMUA syarat OK, bulan sudah lewat, dan belum ditutup), Aset tetap (daftar + catat + nonaktifkan + jalankan
 * penyusutan bulan). Aksi tulis lewat satu jalur (ksLapAksi_): dikunci selama sibuk, idPermintaan dari rjdKunciIsian_
 * untuk catat aset, pesan server apa adanya saat gagal, laporan dimuat ulang sesudah sukses.
 * ========================================================================== */
let KS_LAP = null, KS_LAP_URUT = 0, KS_LAP_STATUS = "", KS_LAP_TAB = "neraca", KS_LAP_PESAN = null, KS_LAP_SIBUK = false;
const KS_LAP_TAB_NAMA = { neraca: "Neraca", lr: "Laba rugi", arus: "Arus kas", pph: "PPh Final", syarat: "Syarat tutup", aset: "Aset tetap" };
const KS_ASET_KELOMPOK = ["inventaris", "kendaraan", "bangunan"];

function ksLapWadah_() {
  let el = document.getElementById("ks-laporan");
  if (el) return el;
  const jangkar = document.getElementById("ks-biaya") || document.getElementById("ks-stok") || document.getElementById("ks-jurnal") || document.getElementById("ks-rekon"); if (!jangkar || !jangkar.parentNode) return null;
  el = document.createElement("div"); el.id = "ks-laporan";
  jangkar.parentNode.insertBefore(el, jangkar.nextSibling);
  return el;
}
function ksRenderLaporan_() {
  const el = ksLapWadah_(); if (!el) return;
  if (!KS_DATA || !KS_DATA.bisaFinance) { el.innerHTML = ""; KS_LAP = null; KS_LAP_STATUS = ""; return; }
  if (KS_LAP && KS_LAP.bulan !== KS_BULAN) { KS_LAP = null; KS_LAP_STATUS = ""; KS_LAP_PESAN = null; }   // bulan berganti: laporan lama bukan jawaban
  ksLapRender_();
}
function ksLapMuat() {
  const urut = ++KS_LAP_URUT, bulan = KS_BULAN;
  KS_LAP_STATUS = "memuat"; ksLapRender_();
  ksKirim_("getLaporanKeuangan", { payload: { bulan: bulan } })
    .then(function (d) { if (urut !== KS_LAP_URUT) return; KS_LAP = d; KS_LAP_STATUS = ""; ksLapRender_(); })
    .catch(function (e) { if (urut !== KS_LAP_URUT) return; KS_LAP_STATUS = /Failed to fetch|NetworkError|jaringan/i.test(String(e && e.message || e)) ? "Laporan keuangan tidak sampai ke server -- sambungan terputus di tengah jalan. Coba lagi." : String(e && e.message || e); ksLapRender_(); });
}
function ksLapTab(t) { KS_LAP_TAB = t; ksLapRender_(); }
function ksLapPesan_(teks, galat) {
  const kelas = "rjd-beli-pesan" + (galat ? " rjd-beli-galat" : (teks ? " rjd-beli-ok" : ""));
  KS_LAP_PESAN = teks ? { teks: teks, kelas: kelas } : null;
  const el = document.getElementById("ks-lap-pesan"); if (el) { el.textContent = teks || ""; el.className = kelas; }
}
function ksLapAksi_(action, payload, sesudah) {
  if (KS_LAP_SIBUK) return;
  KS_LAP_SIBUK = true; ksLapPesan_("Mengirim...", false); ksLapRender_();
  return ksKirim_(action, { payload: payload }).then(function (d) { KS_LAP_SIBUK = false; KS_LAP_PESAN = { teks: sesudah(d), kelas: "rjd-beli-pesan rjd-beli-ok" }; ksLapMuat(); return true; })
    .catch(function (e) {   // jawabannya (true / sebab gagal) dibaca kartu Nonaktifkan aset
      const teks = ksJaringan_(e) ? "Jawaban server tidak sampai. Tekan Muat ulang, lalu periksa apakah sudah tercatat sebelum mengulang." : String(e && e.message || e);
      KS_LAP_SIBUK = false; ksLapPesan_(teks, true); ksLapRender_(); return teks;
    });
}
function ksLapTutup() {
  if (!KS_LAP || KS_LAP.tertutup) return;
  const gagal = (KS_LAP.syarat || []).filter(function (s) { return !s.ok; });
  if (gagal.length) { ksLapPesan_("Belum bisa ditutup: " + gagal.map(function (s) { return s.nama; }).join("; "), true); return; }
  if (!window.confirm("Tutup periode " + ksNamaBulan(KS_LAP.bulan) + "? Sesudah ditutup, SEMUA modul menolak tulisan bertanggal bulan ini (kas, pelunasan, pembelian, stok, gaji, penyusutan). Penyusutan bulan ini & alokasi overhead ditulis otomatis.")) return;
  ksLapAksi_("tutupPeriode", { bulan: KS_LAP.bulan }, function (d) { return d.sudahTercatat ? "Periode " + d.bulan + " sudah ditutup sebelumnya." : "Periode " + d.bulan + " DITUTUP: laba bersih " + ksRp(d.labaBersih) + ", total aset " + ksRp(d.totalAset) + ", " + d.entri + " entri jurnal" + (d.penyusutan && d.penyusutan.jumlah ? ", penyusutan " + d.penyusutan.jumlah + " aset" : "") + (d.alokasiOverhead && d.alokasiOverhead.jumlah ? ", alokasi overhead " + d.alokasiOverhead.jumlah + " PO" : "") + "."; });
}
function ksAsetCatat() {
  const v = function (id) { const e = document.getElementById(id); return e ? e.value : ""; };
  const isian = { nama: v("ks-aset-nama").trim(), kelompok: v("ks-aset-kelompok"), tanggalPerolehan: v("ks-aset-tanggal"), nilaiPerolehan: ksParseRp_(v("ks-aset-nilai")), nilaiResidu: ksParseRp_(v("ks-aset-residu")), umurBulan: Number(String(v("ks-aset-umur")).replace(/[^0-9]/g, "")) || 0, catatan: v("ks-aset-catatan").trim() };
  if (!isian.nama || !isian.tanggalPerolehan || !(isian.nilaiPerolehan > 0) || !(isian.umurBulan > 0)) { ksLapPesan_("Nama, tanggal perolehan, nilai perolehan (> 0) dan umur (bulan, > 0) wajib diisi.", true); return; }
  isian.idPermintaan = typeof rjdKunciIsian_ === "function" ? rjdKunciIsian_("ks-aset", isian) : "";
  ksLapAksi_("catatAsetTetap", isian, function (d) {
    // v442 (laporan Femri 27 Nov 2026): kunci DILEPAS begitu server menjawab berhasil. Unit kembar -- BROTHER ke-3 yang isiannya
    // persis sama dengan ke-2 -- adalah aset BARU, bukan kiriman ulang; dulu kuncinya tidak pernah dilepas, jadi server menjawab
    // "AST... sudah tercatat sebelumnya" untuk unit kedua dst. Kunci tetap DITAHAN kalau jawaban tidak sampai (jaringan) atau
    // ditolak: kiriman ulang isian yang sama sesudah jaringan putus tetap aman. Pola sama dengan gelaran/surat jalan (P18-A). jalan131 D.
    if (typeof rjdKunciLepas_ === "function") rjdKunciLepas_("ks-aset");
    return d.sudahTercatat ? "Aset " + d.idAset + " sudah tercatat sebelumnya (tidak dicatat dua kali)." : "Aset " + d.idAset + " dicatat -- penyusutan " + ksRp(d.perBulan) + " per bulan.";
  });
}
function ksAsetNonaktif(id) {
  const a = ((KS_LAP && KS_LAP.aset && KS_LAP.aset.aset) || []).filter(function (x) { return x.idAset === id; })[0];
  ksAlasanKartu_({ id: "ks-aset-kartu", judul: "Nonaktifkan aset", siapa: a ? ksSiapa_(a.nama, [id, "nilai buku Rp " + ksLapRp_(a.nilaiBuku)]) : ksSiapa_(id), ket: "Untuk aset yang dijual atau dihapus-bukukan. Asetnya tidak disusutkan lagi.",
    label: "Keterangan", petunjuk: "mis. dijual 12 Des", maks: 200,
    kirim: function (catatan) { return ksLapAksi_("ubahStatusAsetTetap", { idAset: id, aktif: false, catatan: catatan }, function (d) { return "Aset " + d.idAset + " dinonaktifkan -- tidak disusutkan lagi."; }); } });
}
function ksAsetPenyusutan() {
  if (!KS_LAP) return;
  ksLapAksi_("jalankanPenyusutanBulan", { bulan: KS_LAP.bulan }, function (d) { return "Penyusutan " + d.bulan + ": " + d.jumlah + " aset, " + ksRp(d.total) + (d.dilewati && d.dilewati.length ? " (dilewati: " + d.dilewati.slice(0, 5).join(", ") + ")" : "") + "."; });
}
function ksLapRp_(v) { return ksRp(Number(v) || 0); }
function ksLapTabelSaldo_(id, judul, baris, total) {
  return '<table class="ks-tabel rjd-beli-tabel" id="' + id + '"><thead><tr><th>' + judul + '</th><th class="ks-td-rp">Saldo</th></tr></thead><tbody>' +
    (baris || []).map(function (b) { return '<tr data-akun="' + ksEsc_(b.akun) + '"><td><span class="ks-mono">' + ksEsc_(b.akun) + '</span> ' + ksEsc_(b.nama) + '</td><td class="ks-td-rp">' + ksLapRp_(b.saldo) + '</td></tr>'; }).join("") +
    '</tbody><tfoot><tr><th>Total</th><th class="ks-td-rp">' + ksLapRp_(total) + '</th></tr></tfoot></table>';
}
function ksLapRender_() {
  const el = ksLapWadah_(); if (!el) return;
  const judul = '<div class="ks-kartu-judul">Laporan keuangan &amp; tutup periode ' + ksEsc_(ksNamaBulan(KS_BULAN)) + '</div>';
  if (KS_LAP_STATUS) {
    const memuat = KS_LAP_STATUS === "memuat";
    el.innerHTML = '<div class="ks-kartu">' + judul + '<p class="' + (memuat ? 'ks-info' : 'ks-galat') + '" id="ks-lap-status">' + ksEsc_(memuat ? "Menyusun laporan dari jurnal..." : KS_LAP_STATUS) + '</p>' +
      (memuat ? '' : '<div class="ks-aksi"><button class="ks-btn" type="button" onclick="ksLapMuat()">Coba lagi</button></div>') + '</div>';
    return;
  }
  if (!KS_LAP) {
    el.innerHTML = '<div class="ks-kartu">' + judul + '<p class="ks-info">Neraca, laba rugi, arus kas, dan rekap PPh Final bulan ini -- semuanya diturunkan dari jurnal turunan, tidak ada yang diketik. Tab <b>Syarat tutup</b> menyebut apa yang belum beres sebelum periode bisa ditutup untuk semua modul.</p>' +
      '<div class="ks-aksi"><button id="ks-lap-buka" class="ks-btn" type="button" onclick="ksLapMuat()">Muat laporan</button></div></div>';
    return;
  }
  const d = KS_LAP, n = d.neraca || {}, lr = d.labaRugi || { bulan: {}, kumulatif: {} }, pph = d.pph || {}, ar = d.arusKas;
  const pesan = '<div id="ks-lap-pesan" class="' + (KS_LAP_PESAN ? KS_LAP_PESAN.kelas : 'rjd-beli-pesan') + '">' + (KS_LAP_PESAN ? ksEsc_(KS_LAP_PESAN.teks) : '') + '</div>';
  const lencana = function (ok, teksOk, teksBeda) { return ok ? '<span class="ks-jt-cocok">' + teksOk + '</span>' : '<span class="ks-jt-beda">' + teksBeda + '</span>'; };
  const ringkas = '<div class="rjd-beli-ringkas" id="ks-lap-ringkas"><div>Laba bersih bulan<b class="' + ((lr.bulan.labaBersih || 0) < 0 ? 'ks-biaya-rugi' : '') + '">' + ksLapRp_(lr.bulan.labaBersih) + '</b></div><div>Total aset<b>' + ksLapRp_(n.totalAset) + '</b></div>' +
    '<div>Kewajiban<b>' + ksLapRp_(n.totalKewajiban) + '</b></div><div>Ekuitas + laba kumulatif<b>' + ksLapRp_(n.totalEkuitas) + '</b></div><div>Neraca<b>' + lencana(n.seimbang, "SEIMBANG", "SELISIH " + ksLapRp_(n.selisih)) + '</b></div>' +
    '<div>Periode<b>' + (d.tertutup ? '<span class="ks-badge ks-badge-tutup">DITUTUP ' + ksEsc_((d.tutup || {}).waktu || "") + '</span>' : 'terbuka') + '</b></div></div>';
  const tab = function (k) { return '<button type="button" class="rjd-beli-tab' + (KS_LAP_TAB === k ? ' active' : '') + '" data-tab="' + k + '" onclick="ksLapTab(\'' + k + '\')">' + KS_LAP_TAB_NAMA[k] + '</button>'; };
  let isi = "";
  if (KS_LAP_TAB === "neraca") {
    isi = '<div class="ks-lap-dua"><div class="ks-gulir">' + ksLapTabelSaldo_("ks-lap-aset", "Aset", n.aset, n.totalAset) + '</div><div class="ks-gulir">' + ksLapTabelSaldo_("ks-lap-kewajiban", "Kewajiban", n.kewajiban, n.totalKewajiban) +
      ksLapTabelSaldo_("ks-lap-ekuitas", "Ekuitas", (n.ekuitas || []).concat([{ akun: "", nama: "Laba (rugi) kumulatif -- dari 4xx..9xx", saldo: n.labaKumulatif }]), n.totalEkuitas) + '</div></div>' +
      '<p class="ks-info" id="ks-lap-neraca-cek">Aset ' + ksLapRp_(n.totalAset) + ' &#8722; kewajiban ' + ksLapRp_(n.totalKewajiban) + ' &#8722; ekuitas ' + ksLapRp_(n.totalEkuitas) + ' = ' + ksLapRp_(n.selisih) + ' &#8594; ' + lencana(n.seimbang, "SEIMBANG", "TIDAK SEIMBANG") + ' (dihitung, bukan diasumsikan).</p>';
  } else if (KS_LAP_TAB === "lr") {
    const kel = [["pendapatanUsaha", "Pendapatan usaha (4xx)"], ["hpp", "HPP (5xx)"], ["labaKotor", "= Laba kotor"], ["penyusutan", "Penyusutan (76x)"], ["operasional", "Biaya operasional (7xx)"], ["labaUsaha", "= Laba usaha"], ["pendapatanLain", "Pendapatan lain (8xx)"], ["lainLain", "Di luar operasional (9xx)"], ["labaBersih", "= LABA BERSIH"]];
    const nilai = function (p, k) { const x = p[k]; return x && typeof x === "object" ? x.total : x; };
    isi = '<div class="ks-gulir"><table class="ks-tabel rjd-beli-tabel" id="ks-lap-lr"><thead><tr><th>Pos</th><th class="ks-td-rp">Bulan ini</th><th class="ks-td-rp">Kumulatif</th></tr></thead><tbody>' +
      kel.map(function (x) { const sub = x[0].indexOf("laba") === 0; return '<tr data-pos="' + x[0] + '"' + (sub ? ' class="ks-lap-sub"' : '') + '><td>' + x[1] + '</td><td class="ks-td-rp">' + ksLapRp_(nilai(lr.bulan, x[0])) + '</td><td class="ks-td-rp">' + ksLapRp_(nilai(lr.kumulatif, x[0])) + '</td></tr>' +
        (!sub && lr.bulan[x[0]] && (lr.bulan[x[0]].rinci || []).length ? lr.bulan[x[0]].rinci.map(function (r) { return '<tr class="ks-lap-rinci"><td><span class="ks-mono">' + ksEsc_(r.akun) + '</span> ' + ksEsc_(r.nama) + '</td><td class="ks-td-rp">' + ksLapRp_(r.saldo) + '</td><td class="ks-td-rp"></td></tr>'; }).join("") : ''); }).join("") +
      '</tbody></table></div>';
  } else if (KS_LAP_TAB === "arus") {
    isi = ar ? '<div class="rjd-beli-ringkas"><div>Saldo awal<b>' + ksLapRp_(ar.saldoAwal) + '</b></div><div>Masuk<b>' + ksLapRp_(ar.totalMasuk) + '</b></div><div>Keluar<b>' + ksLapRp_(ar.totalKeluar) + '</b></div><div>Saldo akhir<b>' + ksLapRp_(ar.saldoAkhir) + '</b></div></div>' +
      '<div class="ks-gulir"><table class="ks-tabel rjd-beli-tabel" id="ks-lap-arus"><thead><tr><th>Tipe</th><th class="ks-td-rp">Masuk</th><th class="ks-td-rp">Keluar</th><th class="ks-td-rp">Baris</th></tr></thead><tbody>' +
      Object.keys(ar.perTipe || {}).map(function (t) { const x = ar.perTipe[t]; return '<tr><td>' + ksEsc_(t) + '</td><td class="ks-td-rp">' + ksLapRp_(x.masuk) + '</td><td class="ks-td-rp">' + ksLapRp_(x.keluar) + '</td><td class="ks-td-rp">' + x.baris + '</td></tr>'; }).join("") + '</tbody></table></div>' : '<p class="ks-info">Arus kas bulan ini belum ada.</p>';
  } else if (KS_LAP_TAB === "pph") {
    isi = '<div class="ks-gulir"><table class="ks-tabel rjd-beli-tabel" id="ks-lap-pph"><thead><tr><th>Basis</th><th class="ks-td-rp">Omset</th><th class="ks-td-rp">PPh Final 0,5%</th></tr></thead><tbody>' +
      '<tr data-basis="akrual"><td>Akrual -- invoice terbit bulan ini (4xx)</td><td class="ks-td-rp">' + ksLapRp_(pph.basisAkrual) + '</td><td class="ks-td-rp">' + ksLapRp_(pph.pphAkrual) + '</td></tr>' +
      '<tr data-basis="kas"><td>Kas -- uang klien yang masuk bulan ini</td><td class="ks-td-rp">' + ksLapRp_(pph.basisKas) + '</td><td class="ks-td-rp">' + ksLapRp_(pph.pphKas) + '</td></tr>' +
      '<tr><td>PPh dipotong klien bulan ini (124)</td><td></td><td class="ks-td-rp">' + ksLapRp_(pph.dipotongKlien) + '</td></tr><tr><td>Setoran PPh Final bulan ini (217)</td><td></td><td class="ks-td-rp">' + ksLapRp_(pph.setoran) + '</td></tr></tbody></table></div>' +
      '<p class="ks-info">' + ksEsc_(pph.catatan || "") + '</p>';
  } else if (KS_LAP_TAB === "syarat") {
    const semuaOk = (d.syarat || []).every(function (s) { return s.ok; }), bolehTutup = !d.tertutup && semuaOk && d.bulan < String(KS_DATA.hariIni || "").slice(0, 7);
    isi = '<ul class="ks-lap-syarat" id="ks-lap-syarat">' + (d.syarat || []).map(function (s) { return '<li data-syarat="' + ksEsc_(s.kode) + '" class="' + (s.ok ? 'ks-lap-ok' : 'ks-lap-belum') + '"><b>' + (s.ok ? 'OK' : 'BELUM') + '</b> ' + ksEsc_(s.nama) + (s.keterangan ? ' <span class="ks-sub">' + ksEsc_(s.keterangan) + '</span>' : '') + '</li>'; }).join("") + '</ul>' +
      '<div class="ks-aksi">' + (d.tertutup ? '<span class="ks-badge ks-badge-tutup">Periode sudah ditutup' + (d.tutup ? ' oleh ' + ksEsc_(String(d.tutup.oleh || "").split("@")[0]) : '') + '</span>' :
        '<button id="ks-lap-tutup" class="ks-btn ks-btn-utama" type="button" onclick="ksLapTutup()"' + (bolehTutup && !KS_LAP_SIBUK ? '' : ' disabled="disabled" title="Semua syarat harus OK dan bulan sudah lewat"') + '>' + (KS_LAP_SIBUK ? 'Mengirim...' : 'Tutup periode ' + ksEsc_(ksNamaBulan(d.bulan))) + '</button>') + '</div>' +
      (d.alokasiOverhead && d.alokasiOverhead.baris ? '<p class="ks-info">Alokasi overhead bulan ini: ' + d.alokasiOverhead.baris + ' PO, ' + ksLapRp_(d.alokasiOverhead.total) + '.</p>' : '');
  } else if (KS_LAP_TAB === "aset") {
    const as = d.aset || { aset: [] };
    isi = '<div class="ks-gulir"><table class="ks-tabel rjd-beli-tabel" id="ks-lap-aset-tabel"><thead><tr><th>Aset</th><th>Kelompok</th><th>Perolehan</th><th class="ks-td-rp">Nilai</th><th class="ks-td-rp">Akumulasi</th><th class="ks-td-rp">Nilai buku</th><th></th></tr></thead><tbody>' +
      (as.aset || []).map(function (a) { return '<tr data-aset="' + ksEsc_(a.idAset) + '"' + (a.aktif ? '' : ' class="ks-lap-nonaktif"') + '><td><b>' + ksEsc_(a.nama) + '</b><div class="ks-sub ks-mono">' + ksEsc_(a.idAset) + '</div></td><td>' + ksEsc_(a.kelompok) + (a.aktif ? '' : ' <span class="ks-sub">nonaktif</span>') + '</td><td>' + ksEsc_(a.tanggalPerolehan) + ' &#183; ' + a.umurBulan + ' bln</td>' +
        '<td class="ks-td-rp">' + ksLapRp_(a.perolehan) + '</td><td class="ks-td-rp">' + ksLapRp_(a.akumulasi) + '</td><td class="ks-td-rp">' + ksLapRp_(a.nilaiBuku) + '</td><td>' + (a.aktif ? '<button class="ks-btn ks-btn-kecil ks-btn-bahaya" type="button" onclick="ksAsetNonaktif(\'' + (typeof rjdAttrJs_ === "function" ? rjdAttrJs_(a.idAset) : ksEsc_(a.idAset)) + '\')"' + (KS_LAP_SIBUK ? ' disabled' : '') + '>Nonaktifkan</button>' : '') + '</td></tr>'; }).join("") +
      '</tbody></table></div>' + (!(as.aset || []).length ? '<p class="ks-info" id="ks-lap-aset-kosong">Belum ada aset tetap. Catat mesin, kendaraan, atau bangunan di bawah; penyusutannya dihitung garis lurus per bulan dan masuk jurnal otomatis.</p>' : '') +
      '<div class="ks-saring ks-lap-form" id="ks-aset-form"><input id="ks-aset-nama" placeholder="nama aset"><select id="ks-aset-kelompok">' + KS_ASET_KELOMPOK.map(function (k) { return '<option value="' + k + '">' + k + '</option>'; }).join("") + '</select>' +
      '<input id="ks-aset-tanggal" type="date" title="tanggal perolehan"><input id="ks-aset-nilai" inputmode="decimal" placeholder="nilai perolehan"><input id="ks-aset-residu" inputmode="decimal" placeholder="nilai residu (opsional)"><input id="ks-aset-umur" inputmode="numeric" placeholder="umur (bulan)"><input id="ks-aset-catatan" placeholder="catatan">' +
      '<button id="ks-aset-simpan" class="ks-btn ks-btn-kecil" type="button" onclick="ksAsetCatat()"' + (KS_LAP_SIBUK ? ' disabled' : '') + '>Catat aset</button></div>' +
      '<div class="ks-aksi"><button id="ks-aset-penyusutan" class="ks-btn ks-btn-kecil" type="button" onclick="ksAsetPenyusutan()"' + (KS_LAP_SIBUK || d.tertutup ? ' disabled' : '') + '>Jalankan penyusutan ' + ksEsc_(ksNamaBulan(d.bulan)) + '</button><span class="ks-sub">Idempoten: aset yang sudah disusutkan bulan ini dilewati. Tutup periode menjalankannya otomatis.</span></div>';
  }
  el.innerHTML = '<div class="ks-kartu">' + judul + ringkas + '<div class="rjd-beli-tabs">' + Object.keys(KS_LAP_TAB_NAMA).map(tab).join("") + '</div>' + pesan + isi +
    '<div class="ks-aksi"><button class="ks-btn" type="button" onclick="ksLapMuat()">Muat ulang</button></div></div>';
}


/* ============================================================================
 * ROADMAP-ERP Tahap 9 sub-rilis B (v389, butuh gs >= @425) -- KARTU KPI OWNER di puncak halaman Kas (di atas saldo),
 * owner (Full) & finance. Sebelas ubin dari cache `SD KPI Owner` untuk bulan yang sedang dilihat (KS_BULAN): nilai, target,
 * status OK/BELUM/INFO sebagai LENCANA BERTEKS (warna bukan satu-satunya penanda), ubin diklik = rincian (PO telat, PO macet,
 * per klien, per akun, ...). Dimuat OTOMATIS saat halaman terbuka (cache murah, dan owner membuka halaman ini justru untuk
 * angka ini) -- menyimpang dari pola kartu lain yang malas, sengaja. Hitung ulang (mahal, arsip dibaca utuh) dikunci selama
 * berjalan; bulan berganti = cache lama dibuang; jawaban yang disusul dibuang.
 * ========================================================================== */
let KS_KPI = null, KS_KPI_URUT = 0, KS_KPI_STATUS = "", KS_KPI_PESAN = null, KS_KPI_SIBUK = false, KS_KPI_BUKA = "", KS_KPI_BULAN_MUAT = "";
const KS_KPI_STATUS_NAMA = { OK: "OK", BELUM: "BELUM", INFO: "INFO" };

function ksKpiWadah_() {
  let el = document.getElementById("ks-kpi");
  if (el) return el;
  const jangkar = document.getElementById("ks-saldo"); if (!jangkar || !jangkar.parentNode) return null;
  el = document.createElement("div"); el.id = "ks-kpi";
  jangkar.parentNode.insertBefore(el, jangkar);
  return el;
}
function ksRenderKpi_() {
  const el = ksKpiWadah_(); if (!el) return;
  if (!KS_DATA || !KS_DATA.bisaFinance) { el.innerHTML = ""; KS_KPI = null; KS_KPI_STATUS = ""; return; }
  if (KS_KPI && KS_KPI.bulan !== KS_BULAN) { KS_KPI = null; KS_KPI_STATUS = ""; KS_KPI_PESAN = null; KS_KPI_BUKA = ""; }   // bulan berganti: angka lama bukan jawaban
  // v448: dimuat MALAS -- KPI tinggal di tab "Laporan & KPI"; selama tab lain yang dibuka, getKpiOwner tidak dikirim (staf yang
  // cuma mencatat kas tidak lagi memicunya tiap membuka halaman). ksPilihTab("laporan") memanggil fungsi ini lagi.
  if (KS_TAB && KS_TAB !== "laporan" && !KS_KPI && KS_KPI_STATUS !== "memuat") { el.innerHTML = ""; return; }
  // bulan berganti SAAT permintaan masih terbang: minta lagi (urut naik, jawaban lama dibuang) -- tanpa ini jawaban bulan lama
  // mendarat di bawah judul bulan baru (ditemukan jalan134 D2).
  if (KS_KPI_STATUS === "memuat" && KS_KPI_BULAN_MUAT !== KS_BULAN) { ksKpiMuat(); return; }
  if (!KS_KPI && !KS_KPI_STATUS) { ksKpiMuat(); return; }
  ksKpiRender_();
}
function ksKpiMuat() {
  const urut = ++KS_KPI_URUT, bulan = KS_BULAN; KS_KPI_BULAN_MUAT = bulan;
  KS_KPI_STATUS = "memuat"; ksKpiRender_();
  ksKirim_("getKpiOwner", { payload: { bulan: bulan } })
    .then(function (d) { if (urut !== KS_KPI_URUT) return; KS_KPI = d; KS_KPI_STATUS = ""; ksKpiRender_(); ksMasukTiba_("ks-kpi"); })
    .catch(function (e) { if (urut !== KS_KPI_URUT) return; KS_KPI_STATUS = /Failed to fetch|NetworkError|jaringan/i.test(String(e && e.message || e)) ? "KPI tidak sampai ke server -- sambungan terputus di tengah jalan. Coba lagi." : "Gagal memuat: " + String(e && e.message || e); ksKpiRender_(); });
}
function ksKpiPesan_(teks, galat) {
  KS_KPI_PESAN = teks ? { teks: teks, galat: !!galat } : null;
  const el = document.getElementById("ks-kpi-pesan"); if (el) { el.textContent = teks || ""; el.className = "rjd-beli-pesan" + (galat ? " rjd-beli-galat" : (teks ? " rjd-beli-ok" : "")); }
}
function ksKpiHitung() {
  if (KS_KPI_SIBUK) return;
  KS_KPI_SIBUK = true; ksKpiPesan_("Menghitung ulang dari semua modul (arsip produksi 150 ribu baris dibaca utuh, terukur ~3 menit)...", false); ksKpiRender_();
  ksKirim_("hitungUlangKpiOwner", { payload: { bulan: KS_BULAN } }).then(function (d) {
    KS_KPI_SIBUK = false;
    KS_KPI_PESAN = { teks: "KPI " + d.bulan + " dihitung per " + d.dihitungPer + ": OK " + d.ringkas.ok + ", BELUM " + d.ringkas.belum + ", INFO " + d.ringkas.info + ".", galat: false };
    KS_KPI = null; ksKpiMuat();
  }).catch(function (e) { KS_KPI_SIBUK = false; ksKpiPesan_(String(e && e.message || e), true); ksKpiRender_(); });
}
function ksKpiBuka(kpi) { KS_KPI_BUKA = KS_KPI_BUKA === kpi ? "" : kpi; ksKpiRender_(); }
function ksKpiNilai_(k) {
  if (k.nilai === null || k.nilai === undefined || k.nilai === "") return "-";
  const n = Number(k.nilai);
  if (k.satuan === "Rp") return "Rp " + ksRpBulat_(n);   // ksRp kas tanpa awalan; di ubin satuannya harus terbaca. v449: ubin = ringkasan, dibulatkan ke rupiah
  if (k.satuan === "%") return n.toLocaleString("id-ID") + "%";
  return n.toLocaleString("id-ID") + " " + k.satuan;
}
function ksKpiTarget_(k) {
  if (k.target === "" || k.target === null || k.target === undefined) return "tanpa target (INFO)";
  const t = Number(k.target), teks = k.satuan === "Rp" ? "Rp " + ksRp(t) : t.toLocaleString("id-ID") + (k.satuan === "%" ? "%" : " " + k.satuan);
  return "target " + (k.arah === "turun" ? "≤ " : "≥ ") + teks;
}
function ksKpiTabel_(id, kolom, baris) {
  const E = ksEsc_;
  return '<div class="ks-gulir"><table class="ks-tabel ks-kpi-tabel" id="' + id + '"><thead><tr>' + kolom.map(function (c) { return '<th>' + E(c[0]) + '</th>'; }).join("") + '</tr></thead><tbody>' +
    (baris.length ? baris.map(function (b) { return '<tr>' + kolom.map(function (c) { const v = typeof c[1] === "function" ? c[1](b) : b[c[1]]; return '<td' + (c[2] ? ' class="ks-td-rp"' : '') + '>' + E(v === null || v === undefined ? "-" : v) + '</td>'; }).join("") + '</tr>'; }).join("") : '<tr><td colspan="' + kolom.length + '" class="ks-info">tidak ada</td></tr>') + '</tbody></table></div>';
}
function ksKpiRinci_(k) {
  const r = k.rinci || {}, E = ksEsc_, rp = function (v) { return ksRp(Number(v) || 0); };
  switch (k.kpi) {
    case "ontime": return '<p class="ks-info">' + E(r.poSelesai) + ' PO Selesai kirim bulan ini: ' + E(r.tepat) + ' tepat, ' + E(r.telat) + ' telat.</p>' + ksKpiTabel_("ks-kpi-rinci-ontime", [["PO", "po"], ["Klien", "klien"], ["Deadline", "deadline"], ["Kirim terakhir", "kirim"], ["Telat (hari)", "telatHari", true]], r.daftarTelat || []);
    case "leadTotal": return '<p class="ks-info">' + E(r.n) + ' PO. Terlama:</p>' + ksKpiTabel_("ks-kpi-rinci-lead", [["PO", "po"], ["Hari", "hari", true]], (r.terlama || []).concat(r.tercepat || []));
    case "leadTahap": return ksKpiTabel_("ks-kpi-rinci-tahap", [["Divisi", "divisi"], ["PO selesai", "n", true], ["Median hari", "median", true], ["Terlama", function (d) { return (d.terlama || []).map(function (x) { return x.po + " " + x.hari + " hr"; }).join(", "); }]], r.divisi || []) + (r.catatan ? '<p class="ks-info">' + E(r.catatan) + '</p>' : '');
    case "wipMacet": return '<p class="ks-info">' + E(r.poAktif) + ' PO aktif; macet = tanpa arsip harian/pengiriman > ' + E(r.ambangHari) + ' hari.</p>' + ksKpiTabel_("ks-kpi-rinci-macet", [["PO", "po"], ["Klien", "klien"], ["Status", "status"], ["Aktivitas terakhir", "terakhir"], ["Diam (hari)", "diamHari", true], ["Deadline", "deadline"]], r.daftar || []);
    case "efisiensi": return '<div class="rjd-beli-ringkas"><div>Proses-pcs<b>' + E((Number(r.prosesPcs) || 0).toLocaleString("id-ID")) + '</b></div><div>Hari kerja<b>' + E(r.hariKerja) + '</b></div><div>Hari ada arsip<b>' + E(r.hariAktif) + '</b></div><div>Operator aktif<b>' + E(r.operatorAktif) + '</b></div><div>Pcs/operator<b>' + E(r.pcsPerOperator === null ? "-" : r.pcsPerOperator) + '</b></div><div>Bulan lalu<b>' + E(r.bulanLalu === null ? "-" : r.bulanLalu + " pcs/hari") + '</b></div><div>Standar kalibrasi<b>' + E(r.standarKalibrasi === null ? "-" : r.standarKalibrasi + " pcs/hari") + '</b></div></div>';
    case "margin": return '<p class="ks-info">' + E(r.poLengkap) + ' PO Lengkap (pendapatan ' + rp(r.pendapatan) + ', margin ' + rp(r.marginRp) + ')' + (r.belumLengkap ? '; ' + E(r.belumLengkap) + ' PO kirim bulan ini belum lengkap biayanya' : '') + '.</p>' +
      ksKpiTabel_("ks-kpi-rinci-margin", [["Klien", "klien"], ["PO", "po", true], ["Pendapatan", function (x) { return rp(x.pendapatan); }, true], ["Margin", function (x) { return rp(x.margin); }, true], ["%", function (x) { return x.persen === null ? "-" : x.persen + "%"; }, true]], r.perKlien || []) +
      ((r.negatif || []).length ? '<p class="ks-info ks-biaya-rugi">Margin negatif: ' + E(r.negatif.map(function (x) { return x.po + " " + rp(x.margin); }).join("; ")) + '</p>' : '');
    case "piutangTelat": return '<p class="ks-info">Piutang total ' + rp(r.piutangTotal) + ' (' + E(r.invoiceBersisa) + ' invoice bersisa); telat = lebih tua dari ' + E(r.hariMaks) + ' hari.</p>' + ksKpiTabel_("ks-kpi-rinci-piutang", [["Klien", "klien"], ["Invoice", "invoice", true], ["Terlama (hari)", "terlama", true], ["Sisa", function (x) { return rp(x.sisa); }, true]], r.perKlien || []);
    case "utangTelat": return '<p class="ks-info">Utang terbuka ' + rp(r.utangTerbuka) + ' (' + E(r.tagihanTerbuka) + ' tagihan).</p>' + ksKpiTabel_("ks-kpi-rinci-utang", [["Tagihan", "idTS"], ["Supplier", "supplier"], ["Jatuh tempo", "jatuhTempo"], ["Telat (hari)", "telatHari", true], ["Sisa", function (x) { return rp(x.sisa); }, true]], r.daftar || []);
    case "kas": return ksKpiTabel_("ks-kpi-rinci-kas", [["Akun", "kode"], ["Nama", "nama"], ["Jenis", "jenis"], ["Saldo", function (x) { return rp(x.saldo); }, true]], r.perAkun || []) + '<p class="ks-info">Segmen hidup sejak ' + E(r.mulaiKas) + '.</p>';
    case "stokKain": return '<p class="ks-info">' + E(r.item) + ' item milik RJD. Terbesar:</p>' + ksKpiTabel_("ks-kpi-rinci-stok", [["Kode", "kode"], ["Item", "nama"], ["Qty", function (x) { return (Number(x.qty) || 0).toLocaleString("id-ID") + " " + (x.satuan || ""); }, true], ["Nilai", function (x) { return rp(x.nilai); }, true]], r.terbesar || []);
    case "omset": return '<p class="ks-info">' + E(r.invoice) + ' invoice.</p>' + ksKpiTabel_("ks-kpi-rinci-omset", [["Klien", "klien"], ["Total", function (x) { return rp(x.total); }, true]], r.perKlien || []);
    default: return '<pre class="ks-info">' + E(JSON.stringify(r)) + '</pre>';
  }
}
function ksKpiRender_() {
  const el = document.getElementById("ks-kpi"); if (!el) return;
  const E = ksEsc_;
  const kepala = '<div class="ks-kartu-judul">KPI owner ' + E(ksNamaBulan(KS_BULAN)) + '</div>' +
    '<div class="ks-aksi ks-kpi-aksi"><button id="ks-kpi-hitung" class="ks-btn" type="button" onclick="ksKpiHitung()"' + (KS_KPI_SIBUK || KS_KPI_STATUS === "memuat" ? ' disabled' : '') + '>' + (KS_KPI_SIBUK ? 'Menghitung...' : 'Hitung ulang') + '</button>' +
    '<button class="ks-btn-kecil" type="button" onclick="ksKpiMuat()"' + (KS_KPI_SIBUK ? ' disabled' : '') + '>Muat ulang</button>' +
    '<span id="ks-kpi-pesan" class="rjd-beli-pesan' + (KS_KPI_PESAN ? (KS_KPI_PESAN.galat ? ' rjd-beli-galat' : ' rjd-beli-ok') : '') + '">' + (KS_KPI_PESAN ? E(KS_KPI_PESAN.teks) : '') + '</span></div>';
  if (KS_KPI_STATUS) {
    const memuat = KS_KPI_STATUS === "memuat";
    el.innerHTML = '<div class="ks-kartu">' + kepala + '<p class="ks-info' + (memuat ? '' : ' rjd-beli-galat') + '" id="ks-kpi-status">' + E(memuat ? "Memuat KPI..." : KS_KPI_STATUS) + '</p>' + (memuat ? '' : '<button class="ks-btn-kecil" type="button" onclick="ksKpiMuat()">Coba lagi</button>') + '</div>';
    return;
  }
  if (!KS_KPI) { el.innerHTML = '<div class="ks-kartu">' + kepala + '</div>'; return; }
  const d = KS_KPI;
  if (!d.adaCache) {
    el.innerHTML = '<div class="ks-kartu">' + kepala + '<p class="ks-info" id="ks-kpi-kosong">Belum pernah dihitung untuk ' + E(ksNamaBulan(d.bulan)) + '. Tekan <b>Hitung ulang</b>' + ((d.bulanTersedia || []).length ? ' -- bulan yang sudah ada: ' + E(d.bulanTersedia.join(", ")) : '') + '.</p></div>';
    return;
  }
  const r = d.ringkas || {};
  const ubin = (d.kpi || []).map(function (k) {
    const st = KS_KPI_STATUS_NAMA[k.status] || "INFO", buka = KS_KPI_BUKA === k.kpi;
    // v448: jumlah huruf KATA TERPANJANG nilai -> --kpi-huruf; CSS mengecilkan HANYA nilai yang tidak muat di lebar ubinnya
    // (Posisi kas "Rp 275.765.631,06" dulu terpecah "275.765.631,0" / "6" di 1024-1400 px dan di HP).
    const nilai = String(ksKpiNilai_(k)), huruf = Math.max.apply(null, nilai.split(/\s+/).map(function (s) { return s.length; }).concat([1]));
    return '<button type="button" class="ks-kpi-ubin ks-kpi-' + st.toLowerCase() + (buka ? ' ks-kpi-terbuka' : '') + '" data-kpi="' + E(k.kpi) + '" onclick="ksKpiBuka(\'' + E(k.kpi) + '\')" aria-expanded="' + (buka ? 'true' : 'false') + '">' +
      '<span class="ks-kpi-nama">' + E(k.nama) + '</span><span class="ks-kpi-nilai" style="--kpi-huruf:' + huruf + '">' + E(nilai) + '</span><span class="ks-kpi-target">' + E(ksKpiTarget_(k)) + '</span><span class="ks-kpi-badge">' + E(st) + '</span></button>';
  }).join("");
  const terbuka = (d.kpi || []).filter(function (k) { return k.kpi === KS_KPI_BUKA; })[0];
  el.innerHTML = '<div class="ks-kartu">' + kepala +
    '<div class="rjd-beli-ringkas" id="ks-kpi-ringkas"><div class="ks-kpi-ok">OK<b>' + E(r.ok || 0) + '</b></div><div class="' + ((r.belum || 0) ? 'rjd-beli-awas' : '') + '">BELUM<b>' + E(r.belum || 0) + '</b></div><div>INFO<b>' + E(r.info || 0) + '</b></div><div>Dihitung per<b>' + E(d.dihitungPer || "-") + '</b></div></div>' +
    '<div class="ks-kpi-grid" id="ks-kpi-grid">' + ubin + '</div>' +
    (terbuka ? '<div class="ks-kpi-rinci" id="ks-kpi-rinci"><div class="ks-kartu-judul">' + E(terbuka.nama) + ' <small>' + E(terbuka.keterangan) + '</small></div>' + ksKpiRinci_(terbuka) + '</div>' : '') +
    '<p class="ks-info ks-kpi-kaki">Angka keadaan (PO macet, piutang, utang, kas, stok) berlaku per tanggal hitung, bukan akhir bulan. Target diubah di sheet SD Target KPI (kosong = INFO).' + (d.diperbarui ? ' Cache diperbarui ' + E(d.diperbarui) + '.' : '') + '</p></div>';
}

/* ============================================================================
 * TAB "KASBON" -- BUKU KASBON KARYAWAN (RANCANGAN-GAJI-KASBON.md bagian 6; keputusan Femri 28 Nov 2026).
 *
 * Register SD Kasbon (satu baris per pinjaman, nomor KSB-yyMM.NNN; saldo awal per orang KSB-AWAL.NNN per 31 Agu 2026) + mutasi yang
 * DITURUNKAN server: pinjaman & bayar tunai dari Buku Kas, potongan gaji dari Buku Gaji (impor HCM). Potongan & bayar tunai
 * dialokasikan ke pinjaman TERTUA dulu (KB2). Layar TIDAK menghitung saldo, sisa, alokasi, maupun usulan -- semuanya jawaban
 * getBukuKasbon; layar hanya menyaring, menyusun form, dan mengirim.
 *
 * Dimuat MALAS saat tabnya dibuka (pola KPI v448), dan DIBUANG tiap buku kas dimuat ulang sesudah tulis (pola jurnal @K18): buku
 * kasbon diturunkan dari baris kas yang baru saja (mungkin) berubah -- angka lama di sebelah buku kas segar saling membantah.
 * Aksi tombol lewat atribut data-aksi + SATU pendengar klik pada wadah (kartu digambar ulang lewat innerHTML; pendengar di wadah
 * tidak ikut hilang). Kotak cari & centang "lunas" menulis ulang TABELNYA saja, bukan kartu, supaya fokus kotak cari tetap.
 * ========================================================================== */
let KS_KB = null, KS_KB_STATUS = "", KS_KB_URUT = 0, KS_KB_SUB = "orang", KS_KB_BUKA = "", KS_KB_CARI = "", KS_KB_LUNAS = false;
let KS_KB_PESAN = null, KS_KB_SIBUK = false, KS_KB_CIC = null, KS_KB_TUNGGU = 0;

function ksKasbonWadah_() {
  let el = document.getElementById("ks-kasbon"); if (el) return el;
  const isi = document.getElementById("ks-isi"); if (!isi) return null;
  el = document.createElement("div"); el.id = "ks-kasbon"; isi.appendChild(el);
  el.addEventListener("click", ksKbKlik_);
  el.addEventListener("input", ksKbKetik_);
  el.addEventListener("change", ksKbUbah_);
  return el;
}
function ksRenderKasbon_() {
  const el = ksKasbonWadah_(); if (!el) return;
  if (!KS_DATA || !KS_DATA.bisaFinance) { el.innerHTML = ""; KS_KB = null; KS_KB_STATUS = ""; return; }
  if (KS_TAB !== "kasbon" && !KS_KB && KS_KB_STATUS !== "memuat") { el.innerHTML = ""; return; }   // malas: belum pernah dibuka
  if (!KS_KB && !KS_KB_STATUS) { ksKasbonMuat(); return; }
  ksKasbonRender_();
}
function ksKasbonMuat() {
  const urut = ++KS_KB_URUT; KS_KB_STATUS = "memuat"; ksKasbonRender_();
  ksKirim_("getBukuKasbon").then(function (d) { if (urut !== KS_KB_URUT) return; KS_KB = d; KS_KB_STATUS = ""; ksKasbonRender_(); ksMasukTiba_("ks-kasbon"); })
    .catch(function (e) {
      if (urut !== KS_KB_URUT) return;
      KS_KB_STATUS = /Failed to fetch|NetworkError|Load failed|jaringan/i.test(String((e && e.message) || e))
        ? "Buku kasbon tidak sampai ke server -- sambungan terputus di tengah jalan. Coba lagi." : "Gagal memuat: " + String((e && e.message) || e);
      ksKasbonRender_();
    });
}
/** "2026 11" -> "gajian Nov 2026" (periode HCM 26 Okt - 25 Nov, dibayar sekitar 1 Des). */
function ksKbPeriode_(p) {
  const m = /^(\d{4}) (\d{1,2})$/.exec(String(p || "")); if (!m) return String(p || "");
  return "gajian " + KS_BULAN_PENDEK[Number(m[2]) - 1] + " " + m[1];
}
function ksKbTgl_(iso) { return iso ? ksTgl(iso) + " " + String(iso).slice(0, 4) : ""; }
function ksKbPesan_(teks, galat) {
  if (ksKbMlPesan_(teks, galat)) return;
  KS_KB_PESAN = teks ? { teks: teks, galat: !!galat } : null;
  const el = document.getElementById("ks-kb-pesan");
  if (el) { el.textContent = teks || ""; el.className = "rjd-beli-pesan" + (teks ? (galat ? " rjd-beli-galat" : " rjd-beli-ok") : ""); }
  ksKbPesanTampak_();
}
function ksKasbonRender_() {
  const el = ksKasbonWadah_(); if (!el) return;
  ksKbRedup_();
  const judul = '<div class="ks-kartu-judul">Buku kasbon karyawan</div>';
  if (KS_KB_STATUS) {
    const memuat = KS_KB_STATUS === "memuat";
    el.innerHTML = '<div class="ks-kartu">' + judul + '<p class="' + (memuat ? 'ks-info' : 'ks-galat') + '" id="ks-kb-status">' +
      ksEsc_(memuat ? "Memuat buku kasbon..." : KS_KB_STATUS) + '</p>' +
      (memuat ? '' : '<div class="ks-aksi"><button class="ks-btn" type="button" data-aksi="muat">Coba lagi</button></div>') + '</div>';
    return;
  }
  if (!KS_KB) return;
  const d = KS_KB, r = d.ringkas || {};
  const awas = (d.peringatan || []).length ? '<div class="ks-jt-awas" id="ks-kb-awas"><b>Perlu dirapikan:</b><ul>' +
    d.peringatan.map(function (p) { return '<li>' + ksEsc_(p.pesan) + '</li>'; }).join("") + '</ul></div>' : '';
  const pesan = '<div id="ks-kb-pesan" class="rjd-beli-pesan' + (KS_KB_PESAN ? (KS_KB_PESAN.galat ? ' rjd-beli-galat' : ' rjd-beli-ok') : '') + '">' + (KS_KB_PESAN ? ksEsc_(KS_KB_PESAN.teks) : '') + '</div>';
  if (!d.aktif) {   // BELUM AKTIF: angka per orang belum bisa dipercaya tanpa saldo awal -- yang tampil hanya panel migrasi
    el.innerHTML = '<div class="ks-kartu" id="ks-kb-kartu">' + judul + '<p class="ks-info" id="ks-kb-belum">Buku kasbon belum aktif: saldo awal kasbon per orang belum diisi. ' +
      'Sesudah disimpan, sisa kasbon tiap orang dihitung dari saldo awal itu, kasbon buku kas, dan potongan gajian.</p>' + pesan + ksKbAwalHtml_() + '</div>' + ksTtHtml_();
    return;
  }
  // Urutan kartunya (Femri 14 Des 2026): judul + tombol catat, ringkasan, sub-tab, isi, lalu penjelasan & tombol yang jarang dipakai di kaki.
  // Penjelasan panjang tidak lagi berdiri di atas angkanya; semua formnya di kartu melayang.
  const ring = ksKbRingkas_([
    { label: 'Sisa kasbon <small>per ' + ksEsc_(ksKbTgl_(d.hariIni)) + '</small>', nilai: 'Rp ' + ksRp(r.sisa || 0), ket: (r.orang || 0) + ' orang &#183; ' + (r.pinjamanAktif || 0) + ' pinjaman aktif' },
    { label: 'Potongan ' + ksEsc_(ksKbPeriode_(d.periodeBerikut)), nilai: 'Rp ' + ksRp(r.usulan || 0) },
    { label: 'Dibanding buku kas <small>akun 122</small>', nilai: ksKbCocok_(d.predikat) }
  ], "");
  const isi = KS_KB_SUB === "pinjaman" ? ksKbPinjamanHtml_() : KS_KB_SUB === "usulan" ? ksKbUsulanHtml_() : ksKbOrangHtml_();
  el.innerHTML = '<div class="ks-kartu ks-kb-baru" id="ks-kb-kartu"><div class="ks-kb-atas">' + judul +
    '<button type="button" class="ks-btn ks-btn-utama" data-aksi="form" id="ks-kb-tambah">+ Catat kasbon</button></div>' + ring + awas + ksKbSegmen_() + pesan + isi +
    '<div class="ks-kb-kaki"><details class="ks-kb-jelas"><summary>Cara hitung</summary><p>Saldo awal per ' + ksEsc_(ksKbTgl_(d.cutoff)) +
    '; sesudahnya pinjaman &amp; bayar tunai dari buku kas, potongan gaji dari Buku Gaji (HCM). Potongan dan bayar masuk ke pinjaman <b>tertua</b> dulu.</p>' +
    '<p>Potongan yang diusulkan = cicilan per gaji pinjaman aktif, paling banyak sebesar sisanya. Saat impor gajian, potongan yang berbeda dari usulan ditandai dan yang melebihi sisa ditolak.</p></details>' +
    '<div class="ks-kb-kaki-aksi"><button type="button" class="ks-btn" data-aksi="awal-buka" id="ks-kb-awal-buka">Saldo awal &amp; pendaftaran</button>' +
    '<button class="ks-btn" type="button" data-aksi="muat">Muat ulang</button></div></div></div>' + ksTtHtml_();   // v452: kartu kedua, titipan gaji
  ksKbPesanTampak_();
}
/** Ringkasan kartu Kasbon & Titipan: satu angka besar (yang dicari), lalu baris-baris pendampingnya. */
function ksKbRingkas_(sel, id) {
  return '<div class="ks-kb-ringkas"' + (id ? ' id="' + id + '"' : '') + '>' + sel.map(function (s, i) {
    return '<div' + (i ? '' : ' class="ks-kb-besar"') + '><span>' + s.label + '</span><b>' + s.nilai + '</b>' + (s.ket ? '<em>' + s.ket + '</em>' : '') + '</div>';
  }).join("") + '</div>';
}
function ksKbCocok_(pr) { return pr ? (pr.cocok ? '<span class="ks-jt-cocok">COCOK</span>' : '<span class="ks-jt-beda">BEDA ' + ksRp(pr.beda) + '</span>') : '-'; }
/** Tiga sub-tab selalu satu baris: label panjang di layar lega, pendek di HP. */
function ksKbSegmen_() {
  const r = KS_KB.ringkas || {}, potong = (KS_KB.usulan || []).filter(function (x) { return Number(x.usulan) > 0; }).length;
  const t = function (k, pendek, panjang, n) {
    return '<button type="button" class="ks-kb-seg' + (KS_KB_SUB === k ? ' active' : '') + '" data-aksi="sub" data-sub="' + k + '" aria-pressed="' + (KS_KB_SUB === k) + '">' +
      '<span class="ks-kb-lega">' + panjang + '</span><span class="ks-kb-hp">' + pendek + '</span> <i>' + n + '</i></button>';
  };
  return '<div class="ks-kb-segmen">' + t("orang", "Orang", "Per orang", r.orang || 0) + t("pinjaman", "Pinjaman", "Daftar pinjaman", r.pinjamanAktif || 0) + t("usulan", "Potongan", "Usulan potongan", potong) + '</div>';
}

// ---------- per orang ----------
function ksKbSaring_(id, labelCentang) {
  return '<div class="ks-saring ks-kb-saring"><input id="' + id + '" type="search" placeholder="Cari nama" autocomplete="off" aria-label="Cari nama" value="' + ksEsc_(KS_KB_CARI) + '">' +
    '<label class="ks-sr-cek"><input id="ks-kb-lunas" type="checkbox"' + (KS_KB_LUNAS ? ' checked' : '') + '> ' + labelCentang + '</label></div>';
}
function ksKbOrangHtml_() { return ksKbSaring_("ks-kb-cari", "Tampilkan yang lunas") + '<div id="ks-kb-orang-tabel">' + ksKbOrangTabel_() + '</div>'; }
function ksKbCocokNama_(nama) { const q = KS_KB_CARI.trim().toLowerCase(); return !q || String(nama).toLowerCase().indexOf(q) !== -1; }
function ksKbOrangTersaring_() {
  return (KS_KB.orang || []).filter(function (o) { return (KS_KB_LUNAS || o.sisa > 0) && ksKbCocokNama_(o.nama); });
}
/** "gajian Mei 2027 (6x lagi)" dari server -> bulan dan sisa kalinya terpisah. Bentuk lain ditampilkan apa adanya. */
function ksKbLunas_(teks) {
  const m = /^gajian (.+?) \((\d+x) lagi\)$/.exec(String(teks || ""));
  return !teks ? '' : m ? '<b>' + ksEsc_(m[1]) + '</b> <span>' + m[2] + ' lagi</span>' : ksEsc_(teks);
}
/** Cicilan per gaji satu orang; yang tidak dipotong gajian berikut menyebut SEBABNYA (catatan usulan server), bukan tanda strip. */
function ksKbCicilan_(o) {
  if (o.cicilan) return ksRp(o.cicilan) + '<small> / gaji</small>';
  if (!(o.sisa > 0)) return '-';
  const c = String(((KS_KB.usulan || []).filter(function (x) { return x.nama === o.nama; })[0] || {}).catatan || "");
  if (!c || /belum ada/.test(c)) return '<span class="ks-kb-lencana ks-kb-kuning">belum ada cicilan</span>';
  return '<span class="ks-kb-sebab">' + ksEsc_(c.replace(/^mulai dipotong gajian /, "mulai ")) + '</span>';
}
function ksKbTandaHtml_(o) {
  const t = (o.tanda || []).filter(function (x) { return o.cicilan || !/tanpa rencana cicilan/.test(x); });   // tanpa cicilan sama sekali sudah tertulis di kolom cicilannya
  return t.length ? '<span class="ks-kb-tanda">' + t.map(function (x) { return '<span class="ks-kb-lencana' + (/tidak berkurang/.test(x) ? '' : ' ks-kb-kuning') + '">' + ksEsc_(x.replace("tanpa rencana cicilan", "belum punya cicilan")) + '</span>'; }).join("") + '</span>' : '';
}
function ksKbOrangTabel_() {
  const baris = ksKbOrangTersaring_(), semua = (KS_KB.orang || []).length;
  if (!baris.length) return '<p class="ks-info" id="ks-kb-kosong">' + (semua ? "Tidak ada nama yang cocok." : "Belum ada kasbon.") + '</p>';
  return '<table class="ks-tabel rjd-beli-tabel ks-kb-tabel" id="ks-kb-orang"><thead><tr><th>Nama</th><th class="ks-td-rp">Sisa</th><th class="ks-td-rp">Cicilan</th>' +
    '<th>Perkiraan lunas</th><th>Kejadian terakhir</th><th></th></tr></thead><tbody>' +
    baris.map(function (o) {
      const buka = KS_KB_BUKA === o.nama;
      return '<tr class="ks-kb-baris' + (buka ? ' ks-kb-terbuka' : '') + (o.sisa > 0 ? '' : ' ks-kb-lunas') + '" data-aksi="buka" data-nama="' + ksEsc_(o.nama) + '">' +
        '<td class="ks-kb-c-nama"><button type="button" class="ks-kb-nama" aria-expanded="' + buka + '">' + ksEsc_(o.nama) + '</button>' + ksKbTandaHtml_(o) + '</td>' +
        '<td class="ks-td-rp ks-kb-c-sisa"><b>' + (o.sisa > 0 ? ksRp(o.sisa) : 'Lunas') + '</b></td>' +
        '<td class="ks-td-rp ks-kb-c-cic">' + ksKbCicilan_(o) + '</td><td class="ks-kb-c-lunas">' + (ksKbLunas_(o.perkiraanLunas) || '<span class="ks-kb-lega">-</span>') + '</td>' +
        '<td class="ks-kb-c-akhir">' + (o.terakhir ? ksEsc_(ksKbTgl_(o.terakhir.tanggal)) + ' <span>' + ksEsc_(o.terakhir.jenis) + ' ' + ksRp(o.terakhir.jumlah) + '</span>' : '-') + '</td>' +
        '<td class="ks-kb-c-panah">' + KS_KB_PANAH + '</td></tr>' +
        (buka ? '<tr class="ks-kb-rinci-baris"><td colspan="6">' + ksKbRinciHtml_(o) + '</td></tr>' : '');
    }).join("") + '</tbody></table>';
}
const KS_KB_PANAH = '<svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1.5 1.5L6 6l4.5-4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function ksKbBesar_(t) { t = String(t || ""); return t.charAt(0).toUpperCase() + t.slice(1); }
/** Kalimat server dipendekkan jadi judul yang muat satu baris di HP; sisanya jadi baris kecil di bawahnya. */
function ksKbKejadian_(x) {
  const t = String(x.keterangan || ""), g = /^Potongan gaji \(gajian (.+)\)$/.exec(t), a = x.jenis === "awal" ? /^(.+?) \((.+)\)$/.exec(t) : null;
  return g ? { judul: "Potongan gajian " + g[1], kecil: "" } : a ? { judul: a[1], kecil: a[2] } : { judul: t.replace(" -- ", ": "), kecil: "" };
}
/** Rincian satu orang: tombolnya, pinjamannya, lalu riwayat TERBARU DI ATAS (urutan yang sama dengan tabel buku kas). */
function ksKbRinciHtml_(o) {
  const m = ((KS_KB.mutasi || {})[o.nama] || []).slice().reverse();
  const pj = (KS_KB.pinjaman || []).filter(function (p) { return p.nama === o.nama && p.status !== "Dibatalkan"; });
  return '<div class="ks-kb-rinci" id="ks-kb-rinci">' +
    '<div class="ks-kb-rinci-kepala"><div class="ks-kb-cetak-saja"><b>' + ksEsc_(o.nama) + '</b> &#183; sisa kasbon <b>Rp ' + ksRp(o.sisa || 0) + '</b>' +
      (o.cicilan ? ' &#183; cicilan Rp ' + ksRp(o.cicilan) + ' per gaji' : '') + (o.perkiraanLunas ? ' &#183; lunas ' + ksEsc_(o.perkiraanLunas) : '') + '</div>' +
      '<div class="ks-kb-rinci-aksi"><button type="button" class="ks-btn" data-aksi="tunai" data-nama="' + ksEsc_(o.nama) + '">Catat bayar tunai</button>' +
      '<button type="button" class="ks-btn" data-aksi="cetak" data-cetak="ks-kb-rinci">Cetak</button></div></div>' +
    '<div class="ks-kb-subjudul">Pinjaman</div>' + ksKbPinjamanTabel_(pj, true) +
    '<div class="ks-kb-subjudul">Riwayat <small>terbaru di atas</small></div>' +
    '<table class="ks-tabel rjd-beli-tabel ks-kb-mutasi"><thead><tr><th>Tanggal</th><th>Kejadian</th>' +
      '<th class="ks-td-rp">Pinjam</th><th class="ks-td-rp">Kembali</th><th class="ks-td-rp">Saldo</th></tr></thead><tbody>' +
      m.map(function (x) {
        const k = ksKbKejadian_(x), kecil = [k.kecil, x.alokasi ? "ke " + x.alokasi : "", x.ref || ""].filter(Boolean);
        return '<tr><td class="ks-kb-m-tgl">' + ksEsc_(ksKbTgl_(x.tanggal)) + '</td><td class="ks-kb-m-ket">' + ksEsc_(k.judul) +
          (kecil.length ? '<small class="ks-kb-m-ref">' + kecil.map(ksEsc_).join(" &#183; ") + '</small>' : '') + '</td>' +
          '<td class="ks-td-rp ks-kb-m-jml ks-kb-m-pinjam">' + (x.pinjam ? ksRp(x.pinjam) : '') + '</td><td class="ks-td-rp ks-kb-m-jml ks-kb-m-kembali">' + (x.kembali ? ksRp(x.kembali) : '') + '</td>' +
          '<td class="ks-td-rp ks-kb-m-saldo"><b>' + ksRp(x.saldo) + '</b></td></tr>';
      }).join("") + '</tbody></table></div>';
}

// ---------- daftar pinjaman ----------
function ksKbPinjamanHtml_() { return ksKbSaring_("ks-kb-cari", "Tampilkan yang lunas &amp; batal") + '<div id="ks-kb-pinjaman-tabel">' + ksKbPinjamanIsi_() + '</div>'; }
/** Terbaru di atas: pinjaman yang baru dicatat langsung terlihat, saldo awal berkumpul di bawah. */
function ksKbPinjamanIsi_() {
  const daftar = (KS_KB.pinjaman || []).filter(function (p) { return (KS_KB_LUNAS || p.status === "Aktif") && ksKbCocokNama_(p.nama); });
  daftar.sort(function (a, b) { return a.tanggal === b.tanggal ? 0 : a.tanggal < b.tanggal ? 1 : -1; });
  return ksKbPinjamanTabel_(daftar, false);
}
function ksKbPinjamanTabel_(daftar, satuOrang) {
  if (!daftar.length) return '<p class="ks-info">Tidak ada pinjaman.</p>';
  return '<table class="ks-tabel rjd-beli-tabel ks-kb-pinjaman' + (satuOrang ? ' ks-kb-satu' : '') + '"><thead><tr><th>' + (satuOrang ? 'Pinjaman' : 'Nama') + '</th>' + (satuOrang ? '' : '<th>Keperluan</th>') +
    '<th>Terbayar</th><th class="ks-td-rp">Sisa</th><th class="ks-td-rp">Cicilan</th><th></th></tr></thead><tbody>' +
    daftar.map(function (p) {
      const awal = p.jenis === "Saldo awal", aktif = p.status === "Aktif", E = ksEsc_, tunai = p.caraBayar === "Tunai";
      const persen = p.jumlah > 0 ? Math.max(0, Math.min(100, Math.round((p.terbayar || 0) / p.jumlah * 100))) : 0;
      const judul = satuOrang ? ksKbBesar_(p.keperluan || (awal ? "Saldo awal" : "Pinjaman")) : p.nama;
      const sub = '<small class="ks-kb-p-sub"><span class="ks-kb-p-no">' + E(p.no || "belum bernomor") + '</span><i> &#183; </i><span class="ks-kb-p-tgl">' + E(ksKbTgl_(p.tanggal)) + '</span></small>';
      const nanti = p.mulai && KS_KB.periodeBerikut && ksKbUrutPeriode_(p.mulai) > ksKbUrutPeriode_(KS_KB.periodeBerikut) ? ksKbPeriode_(p.mulai).replace("gajian ", "mulai ") : "";
      const cic = !aktif ? '<span class="ks-kb-lencana">' + E(p.status) + '</span>' : p.cicilan ? ksRp(p.cicilan) + '<small> / gaji</small>' + (nanti ? '<small class="ks-kb-nanti">' + E(nanti) + '</small>' : '') :
        tunai ? '<span class="ks-kb-sebab">dibayar tunai</span>' : '<span class="ks-kb-lencana ks-kb-kuning">belum ada cicilan</span>';
      return '<tr data-no="' + E(p.no) + '"' + (aktif ? '' : ' class="ks-kb-selesai"') + '><td class="ks-kb-p-nama"><b>' + E(judul) + '</b>' + sub + '</td>' +
        (satuOrang ? '' : '<td class="ks-kb-p-kep' + (p.keperluan && !awal ? '' : ' ks-kb-kosong') + '">' + E(p.keperluan || (awal ? "saldo awal" : "-")) + '</td>') +
        '<td class="ks-kb-p-byr' + (p.terbayar > 0 ? '' : ' ks-kb-kosong') + '">' + (p.terbayar > 0 ? '<span class="ks-kb-bar" style="--p:' + persen + '%"></span><small>' + ksRp(p.terbayar) + ' dari ' + ksRp(p.jumlah) + '</small>' : '<small>belum ada</small>') + '</td>' +
        '<td class="ks-td-rp ks-kb-p-sisa"><b>' + ksRp(p.sisa || 0) + '</b></td><td class="ks-td-rp ks-kb-p-cic">' + cic + '</td>' +
        '<td class="ks-kb-aksi-sel">' + (aktif && p.no ? (!awal && !(p.terbayar > 0) ? '<button type="button" class="ks-btn-kecil ks-btn-bahaya ks-kb-batal" data-aksi="batal" data-no="' + E(p.no) + '">Batalkan</button>' : '') +
          '<button type="button" class="ks-btn-kecil" data-aksi="rencana" data-no="' + E(p.no) + '" aria-haspopup="dialog">' + (p.cicilan || tunai ? 'Ubah cicilan' : 'Isi cicilan') + '</button>' : '') + '</td></tr>';
    }).join("") + '</tbody></table>';
}
function ksKbUrutPeriode_(p) { const m = /^(\d{4}) (\d{1,2})$/.exec(String(p || "")); return m ? Number(m[1]) * 12 + Number(m[2]) : 0; }

// ---------- usulan potongan ----------
/* Tiga kelompok, bukan satu daftar bercampur: yang DIPOTONG (beserta totalnya), pinjaman yang BELUM PUNYA CICILAN (perlu diisi, tombolnya di barisnya),
   dan orang yang memang tidak dipotong bulan ini (mulai nanti, dibayar tunai). Sebelum ini ketiganya dihitung 'belum punya rencana cicilan'. */
function ksKbUsulanHtml_() {
  const u = KS_KB.usulan || [], E = ksEsc_, total = u.reduce(function (t, x) { return t + (Number(x.usulan) || 0); }, 0);
  if (!u.length) return '<p class="ks-info">Tidak ada potongan yang diusulkan.</p>';
  const ada = u.filter(function (x) { return Number(x.usulan) > 0; });
  const tanpa = (KS_KB.pinjaman || []).filter(function (p) { return p.status === "Aktif" && !(p.cicilan > 0) && p.caraBayar !== "Tunai"; }).sort(function (a, b) { return a.nama < b.nama ? -1 : a.nama > b.nama ? 1 : 0; });
  const orangTanpa = tanpa.map(function (p) { return p.nama; }).filter(function (n, i, a) { return a.indexOf(n) === i; });
  const tidak = u.filter(function (x) { return !(Number(x.usulan) > 0) && orangTanpa.indexOf(x.nama) < 0; });
  const periode = ksKbPeriode_(KS_KB.periodeBerikut).replace("gajian ", "");
  const catatan = function (x) {   // yang belum punya cicilan sudah punya kelompoknya sendiri
    const c = /belum punya cicilan/.test(x.catatan || "") ? "" : x.catatan || "";
    return c || (x.cicilan && Number(x.cicilan) !== Number(x.usulan) ? "cicilan " + ksRp(x.cicilan) : "");
  };
  const samping = (tanpa.length ? '<div class="ks-kb-kel ks-kb-kel-awas" id="ks-kb-tanpa"><h4>Belum punya cicilan <i>' + tanpa.length + '</i></h4><p>Pinjaman ini belum ikut dipotong sampai cicilannya diisi.</p><ul>' +
      tanpa.map(function (p) {
        return '<li data-no="' + E(p.no) + '"><div><b>' + E(p.nama) + '</b><small>sisa ' + ksRp(p.sisa) + ' &#183; ' + E(p.no || "belum bernomor") + '</small></div>' +
          (p.no ? '<button type="button" class="ks-btn-kecil" data-aksi="rencana" data-no="' + E(p.no) + '" aria-haspopup="dialog">Isi cicilan</button>' : '<span>daftarkan dulu</span>') + '</li>';
      }).join("") + '</ul></div>' : '') +
    (tidak.length ? '<div class="ks-kb-kel" id="ks-kb-tidak"><h4>Tidak dipotong bulan ini <i>' + tidak.length + '</i></h4><ul>' +
      tidak.map(function (x) { return '<li><div><b>' + E(x.nama) + '</b><small>sisa ' + ksRp(x.sisa) + '</small></div><span>' + E(String(x.catatan || "").replace("dipotong ", "")) + '</span></li>'; }).join("") + '</ul></div>' : '');
  return '<div class="ks-kb-usulan-bungkus" id="ks-kb-usulan-bungkus"><div class="ks-kb-usul-kepala"><div><b>Gajian ' + E(periode) + '</b><span>' + ada.length + ' orang dipotong</span></div>' +
      '<div class="ks-kb-rinci-aksi"><button type="button" class="ks-btn ks-btn-utama" data-aksi="salin" id="ks-kb-salin"' + (ada.length ? '' : ' disabled') + '>Salin untuk HCM</button>' +
      '<button type="button" class="ks-btn" data-aksi="cetak" data-cetak="ks-kb-usulan-bungkus">Cetak</button></div></div>' +
    (tanpa.length ? '<button type="button" class="ks-kb-lihat" data-aksi="lihat-tanpa"><span><b>' + tanpa.length + ' pinjaman</b> (' + orangTanpa.length + ' orang) belum punya cicilan</span><u>Lihat</u></button>' : '') +
    '<div class="ks-kb-dua' + (samping ? '' : ' ks-kb-satu-kolom') + '"><div>' + (ada.length ? '<table class="ks-tabel rjd-beli-tabel ks-kb-usulan" id="ks-kb-usulan"><thead><tr><th>Nama</th>' +
      '<th class="ks-td-rp">Sisa kasbon</th><th class="ks-td-rp">Potongan</th></tr></thead><tbody>' +
      ada.map(function (x) {
        const c = catatan(x);
        return '<tr><td class="ks-kb-u-nama"><b>' + E(x.nama) + '</b>' + (c ? '<small>' + E(c) + '</small>' : '') + '</td><td class="ks-td-rp ks-kb-u-sisa">' + ksRp(x.sisa) + '</td><td class="ks-td-rp ks-kb-u-usul"><b>' + ksRp(x.usulan) + '</b></td></tr>';
      }).join("") + '</tbody><tfoot><tr><td class="ks-kb-u-nama"><b>Total</b></td><td class="ks-kb-u-sisa"></td><td class="ks-td-rp ks-kb-u-usul"><b>' + ksRp(total) + '</b></td></tr></tfoot></table>'
      : '<p class="ks-info">Belum ada yang dipotong.</p>') + '</div>' + (samping ? '<div>' + samping + '</div>' : '') + '</div></div>';
}
function ksKbSalin_() {
  const TAB = String.fromCharCode(9), BRS = String.fromCharCode(10);
  const ada = (KS_KB.usulan || []).filter(function (x) { return Number(x.usulan) > 0; });
  const teks = ["Nama" + TAB + "Potongan"].concat(ada.map(function (x) { return x.nama + TAB + Math.round(Number(x.usulan) || 0); })).join(BRS);
  const selesai = function (ok) { ksKbPesan_(ok ? "Usulan " + ada.length + " orang tersalin -- tempel di sheet HCM (kolom Nama & Potongan)." : "Tidak bisa menyalin otomatis di perangkat ini -- pilih tabelnya lalu salin manual.", !ok); };
  try { navigator.clipboard.writeText(teks).then(function () { selesai(true); }, function () { selesai(false); }); } catch (e) { selesai(false); }
}

// ---------- kartu melayang: satu <dialog> untuk semua form tab Kasbon ----------
/* Femri 14 Des 2026: "Bagaimana kalau semua form dibuat melayang". Catat kasbon, cicilan, Batalkan, saldo awal kasbon, dan saldo awal titipan
 * memakai kartu yang sama, satu form sekali waktu. Letaknya di badan halaman, di luar wadah kasbon: daftar di belakangnya boleh digambar ulang tanpa membuang isian.
 * Klik & ketikan di dalamnya ditangani pendengar yang SAMA dengan wadah (data-aksi, id), dan selama ia terbuka ksKbPesan_ / ksTtPesan_ menulis ke
 * bilah pesannya -- pesan di kartu tertutup alas. Menutupnya selalu boleh, juga selagi menyimpan: jawabannya lalu tampil di kartu. */
function ksKbMl_() {
  let el = document.getElementById("ks-kb-ml"); if (el) return el;
  el = document.createElement("dialog"); el.id = "ks-kb-ml"; el.setAttribute("aria-labelledby", "ks-kb-ml-judul");
  el.innerHTML = '<div class="ks-ml-isi"></div><div id="ks-kb-ml-pesan" class="hidden" role="alert"></div><button type="button" class="ks-ml-x" data-aksi="ml-tutup" aria-label="Tutup">&#215;</button>';
  document.body.appendChild(el);
  el.addEventListener("change", ksKbUbah_);
  el.addEventListener("input", function (e) { ksKbMlPesan_(""); ksKbKetik_(e); });
  el.addEventListener("submit", function (e) { e.preventDefault(); if (e.target.id === "ks-kb-batalkan") ksKbBatalKirim_(); else ksKbCicSimpan_(); });
  let luar = false; el.addEventListener("mousedown", function (e) { luar = e.target === el; });
  el.addEventListener("click", function (e) { if (e.target !== el) ksKbKlik_(e); else if (luar && !ksKbMlTerisi_()) el.close(); });   // ketukan di luar kartu menutupnya, kecuali sudah ada isian
  el.addEventListener("close", function () { if (!el.open) el.firstChild.innerHTML = ""; });
  const v = window.visualViewport, ukur = function () { el.style.setProperty("--tinggi", Math.round(v.height) + "px"); };   // bagian layar yang tidak tertutup papan ketik
  if (v) { ukur(); v.addEventListener("resize", ukur); }
  return el;
}
/** Kartu ditutup selagi formnya masih menyimpan: form berikutnya menunggu, supaya jawaban yang terlambat tidak muncul di form yang salah. */
function ksKbSibuk_() {
  if (!KS_KB_SIBUK && !KS_TT_AWAL.sibuk && !KS_KB_AWAL.sibuk) return false;
  ksKbPesan_("Yang tadi masih diproses, tunggu sebentar.", false); return true;
}
/** Membuka kartu berisi form ini. Pemanggilnya sudah lewat ksKbSibuk_, jadi kartu yang ditutup jawaban server selalu kartu pengirimnya. */
function ksKbMlBuka_(html, lebar) {
  ksKbPesan_("", false); ksTtPesan_("", false);
  const el = ksKbMl_(), isi = el.firstChild; el.classList.toggle("ks-ml-lebar", !!lebar); isi.innerHTML = html;
  if (!el.open) el.showModal(); isi.scrollTop = 0; ksKbMlPesan_("");
  Array.prototype.forEach.call(isi.querySelectorAll("input, select, textarea"), function (x) { x.dataset.awal = ksKbMlNilai_(x); });
}
function ksKbMlTutup_() { const el = document.getElementById("ks-kb-ml"); if (el && el.open) el.close(); }
function ksKbMlNilai_(x) { return x.type === "checkbox" ? String(x.checked) : x.value; }
function ksKbMlTerisi_() {
  return Array.prototype.some.call(document.querySelectorAll("#ks-kb-ml .ks-ml-isi :is(input, select, textarea)"), function (x) { return x.dataset.awal !== undefined && x.dataset.awal !== ksKbMlNilai_(x); });
}
/** Menulis ke bilah pesan kartu. true = kartunya terbuka, jadi pesannya sudah terlihat di sana. */
function ksKbMlPesan_(teks, galat) {
  const el = document.getElementById("ks-kb-ml"), p = document.getElementById("ks-kb-ml-pesan"); if (!el || !el.open) return false;
  p.textContent = teks || ""; p.classList.toggle("hidden", !teks); p.classList.toggle("ks-ml-galat", !!galat); return true;
}

// ---------- form catat kasbon baru ----------
function ksKbFormHtml_() {
  const akun = (KS_DATA.akun || []).filter(function (a) { return a.aktif; }), nama = KS_KB.namaBaku || [], per = KS_KB.periodeDaftar || [];
  const fld = function (label, kontrol, lebar) { return '<div class="rjd-beli-field' + (lebar ? ' rjd-beli-lebar' : '') + '"><label>' + label + '</label>' + kontrol + '</div>'; };
  return '<div class="ks-kb-form" id="ks-kb-form"><div class="ks-kb-form-judul" id="ks-kb-ml-judul">Catat kasbon baru</div><div class="rjd-beli-form">' +
    fld("Nama karyawan", '<select id="ks-kb-nama" aria-label="Nama karyawan"><option value="">-- pilih nama --</option>' +
      nama.map(function (n) { return '<option value="' + ksEsc_(n) + '">' + ksEsc_(n) + '</option>'; }).join("") + '</select>') +
    fld("Tanggal diberikan", '<input id="ks-kb-tanggal" type="date" value="' + ksEsc_(KS_KB.hariIni || "") + '">') +
    fld("Jumlah (Rp)", '<input id="ks-kb-jumlah" type="text" inputmode="decimal" placeholder="0" autocomplete="off">') +
    fld("Dibayar dari akun", '<select id="ks-kb-akun">' + akun.map(function (a) { return '<option value="' + ksEsc_(a.kode) + '">' + ksEsc_(a.nama) + '</option>'; }).join("") + '</select>') +
    fld("Cara bayar", '<select id="ks-kb-cara"><option value="Potong gaji">Potong gaji</option><option value="Tunai">Dibayar tunai</option></select>') +
    fld("Cicilan per gaji (Rp)", '<input id="ks-kb-cicilan" type="text" inputmode="decimal" placeholder="mis. 200.000" autocomplete="off">') +
    fld("Mulai dipotong", '<select id="ks-kb-mulai">' + per.map(function (p) { return '<option value="' + ksEsc_(p) + '">' + ksEsc_(ksKbPeriode_(p)) + '</option>'; }).join("") + '</select>') +
    fld("Keperluan", '<input id="ks-kb-keperluan" type="text" placeholder="opsional, mis. berobat" autocomplete="off">', true) +
    '</div><div id="ks-kb-form-ringkas" class="ks-kb-form-ringkas"></div>' +
    '<div class="rjd-beli-aksi"><button type="button" class="ks-btn ks-btn-utama" data-aksi="simpan" id="ks-kb-simpan">Simpan kasbon</button><button type="button" class="ks-btn" data-aksi="ml-tutup">Batal</button></div></div>';
}
function ksKbFormBuka_() {
  if (ksKbSibuk_()) return;
  ksKbMlBuka_(ksKbFormHtml_()); ksKbFormPasang_();
  const c = document.getElementById("ks-kb-nama-cari") || document.getElementById("ks-kb-nama"); if (c) c.focus();
}
function ksKbFormPasang_() {
  const sel = document.getElementById("ks-kb-nama");
  if (sel && typeof ksKomboPasang_ === "function") ksKomboPasang_(sel);   // nama dicari dengan mengetik (kombo v449), select tetap sumber nilai
  const jml = document.getElementById("ks-kb-jumlah"); if (jml) jml.inputMode = "decimal";
  ksKbFormRingkas_();
}
function ksKbIsian_() {
  const v = function (id) { const e = document.getElementById(id); return e ? String(e.value || "").trim() : ""; };
  // KASBON DIBAYAR TUNAI (Femri 3 Des 2026): dikembalikan karyawan sendiri, TIDAK lewat potong gaji -- cicilan per gaji dan periode
  // mulai dipotong tidak berlaku (server pun menulisnya 0 dan kosong). Kotaknya disembunyikan ksKbFormCara_; penjaganya DI SINI, di
  // pengumpul: kotak yang tersembunyi masih punya nilai (yang diketik sebelum cara bayar diganti), dan nilai itu tidak boleh ikut
  // dikirim maupun divalidasi. Isinya sengaja TIDAK dibuang: kembali ke Potong gaji = angka yang sudah diketik muncul lagi.
  const tunai = v("ks-kb-cara") === "Tunai";
  return { nama: v("ks-kb-nama"), tanggal: v("ks-kb-tanggal"), jumlah: ksParseRp_(v("ks-kb-jumlah")), akun: v("ks-kb-akun"), caraBayar: v("ks-kb-cara"),
    cicilan: tunai ? 0 : (v("ks-kb-cicilan") ? ksParseRp_(v("ks-kb-cicilan")) : 0), mulaiPotong: tunai ? "" : v("ks-kb-mulai"), keperluan: v("ks-kb-keperluan") };
}
/** Menyembunyikan / menampilkan kotak yang hanya berlaku untuk Potong gaji. Yang disembunyikan PEMBUNGKUSnya (label ikut), lewat kelas
 *  .hidden (display:none !important di simpro-global.css). Dipanggil ksKbFormRingkas_, yang berjalan saat form dipasang dan tiap isian berubah. */
function ksKbFormCara_() {
  const cara = document.getElementById("ks-kb-cara"), tunai = !!cara && cara.value === "Tunai";
  ["ks-kb-cicilan", "ks-kb-mulai"].forEach(function (id) {
    const e = document.getElementById(id), f = e ? e.closest(".rjd-beli-field") : null;
    if (f) f.classList.toggle("hidden", tunai);
  });
}
function ksKbFormSalah_(x) {
  if (!x.nama) return "Pilih nama karyawan dari daftar.";
  if (!x.tanggal) return "Isi tanggal kasbon diberikan.";
  if (isNaN(x.jumlah) || !(x.jumlah > 0)) return "Jumlah kasbon belum terbaca.";
  if (!x.akun) return "Pilih akun kas yang mengeluarkan uangnya.";
  if (x.caraBayar === "Potong gaji") {
    if (isNaN(x.cicilan) || !(x.cicilan > 0)) return "Isi cicilan per gaji (yang dipotong tiap gajian).";
    if (x.cicilan > x.jumlah) return "Cicilan per gaji lebih besar dari jumlah kasbonnya.";
  }
  return "";
}
/** Ringkasan HIDUP di atas tombol Simpan: apa yang akan ditulis dan kapan lunasnya -- dihitung dari isian form, bukan dari buku. */
function ksKbFormRingkas_() {
  ksKbFormCara_();
  const el = document.getElementById("ks-kb-form-ringkas"); if (!el) return;
  const x = ksKbIsian_(), salah = ksKbFormSalah_(x);
  if (salah) { el.innerHTML = x.nama || x.jumlah ? '<span class="rjd-beli-galat">' + ksEsc_(salah) + '</span>' : ''; return; }
  const akun = ((KS_DATA.akun || []).filter(function (a) { return a.kode === x.akun; })[0] || {}).nama || x.akun;
  let lunas = "";
  if (x.caraBayar === "Potong gaji") {
    const n = Math.ceil(x.jumlah / x.cicilan), m = /^(\d{4}) (\d{1,2})$/.exec(x.mulaiPotong);
    if (m) { const akhir = new Date(Number(m[1]), Number(m[2]) - 1 + n - 1, 1); lunas = " &#183; dipotong <b>" + n + "x</b>, lunas " + ksEsc_(ksKbPeriode_(akhir.getFullYear() + " " + (akhir.getMonth() + 1))); }
  } else if (x.caraBayar === "Tunai") lunas = " &#183; <b>dibayar tunai</b> oleh karyawan, tidak dipotong dari gaji";
  el.innerHTML = 'Akan dicatat: kasbon <b>' + ksEsc_(x.nama) + ' Rp ' + ksRp(x.jumlah) + '</b> (nomor KSB dibuat server) &#183; buku kas: <b>Keluar "Kasbon karyawan"</b> dari ' +
    ksEsc_(akun) + ' tanggal ' + ksEsc_(ksKbTgl_(x.tanggal)) + lunas + '.';
}
function ksKbSimpan_() {
  if (KS_KB_SIBUK) return;
  const x = ksKbIsian_(), salah = ksKbFormSalah_(x);
  if (salah) { ksKbPesan_(salah, true); return; }
  const payload = Object.assign({}, x); payload.idPermintaan = typeof rjdKunciIsian_ === "function" ? rjdKunciIsian_("ks-kb", x) : "";
  KS_KB_SIBUK = true; const b = document.getElementById("ks-kb-simpan"); if (b) { b.disabled = true; b.textContent = "Menyimpan..."; }
  ksKirim_("catatKasbon", { payload: payload }).then(function (d) {
    KS_KB_SIBUK = false; if (typeof rjdKunciLepas_ === "function") rjdKunciLepas_("ks-kb");
    ksKbMlTutup_();
    KS_KB_PESAN = { teks: "Kasbon " + (d.no || "") + (d.sudahTercatat ? " sudah tercatat sebelumnya" : d.dipulihkan ? " dipulihkan (baris buku kasnya baru ditulis)" : " tercatat") + (d.idKas ? " -- buku kas " + d.idKas : "") + ".", galat: false };
    ksKbSegarkan_();
  }).catch(function (e) {
    KS_KB_SIBUK = false;
    if (e && e.server && typeof rjdKunciLepas_ === "function") rjdKunciLepas_("ks-kb");   // ditolak server = jawaban pasti; putus = kunci dipertahankan
    const b2 = document.getElementById("ks-kb-simpan"); if (b2) { b2.disabled = false; b2.textContent = "Simpan kasbon"; }
    ksKbPesan_(e && e.server ? String(e.message) : "Kasbon tidak sampai ke server -- sambungan terputus. Tekan Simpan lagi (aman: tidak tercatat dua kali).", true);
  });
}

// ---------- saldo awal & pendaftaran (migrasi: getSaldoAwalKasbon -> simpanSaldoAwalKasbon) ----------
/* Selama Buku Kasbon BELUM AKTIF (belum ada saldo awal Aktif di SD Kasbon) panel inilah isi tab: tempel daftar saldo kasbon per 31 Agu
   (posisi sebelum potongan gajian Agustus), Pratinjau, Simpan. Sesudah aktif ia dibuka lewat tombol "Saldo awal & pendaftaran" -- untuk
   mendaftarkan kasbon buku kas yang tertinggal (mis. sesudah Pihak-nya diisi) atau mengganti saldo awal satu orang (centang Ganti).
   Server menghitung ULANG rencananya di dalam lock dan hanya menulis yang "baru" (dan "beda" bila Ganti), jadi pratinjau di layar bukan
   sumber kebenaran dan Simpan dua kali aman. Teks/tanggal yang diubah sesudah pratinjau MEMBUANG pratinjaunya (tombol Simpan hilang):
   yang disimpan selalu yang terakhir dilihat. */
let KS_KB_AWAL = { teks: "", tanggal: "", hasil: null, sibuk: "", ganti: false };
function ksKbAwalHtml_() {
  const a = KS_KB_AWAL, d = KS_KB || {}, tgl = a.tanggal || d.cutoff || "2026-08-31";
  return '<div class="ks-kb-form ks-kb-awal-panel" id="ks-kb-awal"><div class="ks-kb-form-judul" id="ks-kb-ml-judul">Saldo awal kasbon &amp; pendaftaran</div>' +
    '<p class="ks-info">Tempel daftar saldo kasbon per tanggal di bawah (posisi <b>sebelum</b> potongan gajian Agustus), satu orang per baris: <b>nama</b> lalu <b>saldo</b>, ' +
    'boleh ditambah <b>cicilan per gaji</b> -- mis. <span class="ks-mono">Karyawan A 2.000.000 500.000</span>. Tanpa cicilan dipakai potongan HCM terakhir orangnya. ' +
    'Kasbon di buku kas sejak ' + ksEsc_(ksKbTgl_(d.mulaiKas || "2026-09-01")) + ' ikut didaftarkan bernomor KSB.</p>' +
    '<div class="rjd-beli-form"><div class="rjd-beli-field rjd-beli-lebar"><label for="ks-kb-awal-teks">Daftar saldo awal</label>' +
    '<textarea id="ks-kb-awal-teks" rows="7" spellcheck="false" placeholder="Karyawan A 2.000.000&#10;Karyawan B 1.500.000 250.000">' + ksEsc_(a.teks) + '</textarea></div>' +
    '<div class="rjd-beli-field"><label for="ks-kb-awal-tanggal">Saldo per tanggal</label><input id="ks-kb-awal-tanggal" type="date" value="' + ksEsc_(tgl) + '"></div></div>' +
    '<div class="rjd-beli-aksi"><button type="button" class="ks-btn ks-btn-utama" data-aksi="awal-pratinjau" id="ks-kb-awal-pratinjau"' + (a.sibuk ? ' disabled' : '') + '>' +
    (a.sibuk === "pratinjau" ? 'Memeriksa...' : 'Pratinjau') + '</button>' + (d.aktif ? '<button type="button" class="ks-btn" data-aksi="ml-tutup">Tutup</button>' : '') + '</div>' +
    '<div id="ks-kb-awal-hasil">' + ksKbAwalHasilHtml_() + '</div></div>';
}
function ksKbAwalSt_(st) {
  const kelas = { baru: "ks-kb-st-baru", sudah: "ks-kb-st-sudah", nol: "ks-kb-st-sudah", beda: "ks-kb-st-beda", ditolak: "ks-kb-st-tolak", "tanpa nama": "ks-kb-st-tolak" };
  return '<span class="ks-kb-st ' + (kelas[st] || "") + '">' + ksEsc_(st || "-") + '</span>';
}
function ksKbAwalHasilHtml_() {
  const a = KS_KB_AWAL, h = a.hasil; if (!h) return '';
  const R = h.ringkas || {}, sebab = function (x) { return (x.sebab || []).length ? '<div class="ks-kb-alokasi">' + ksEsc_(x.sebab.join("; ")) + '</div>' : ''; };
  const tabelAwal = (h.awal || []).length ? '<div class="ks-gulir"><table class="ks-tabel rjd-beli-tabel ks-kb-awal-tabel" id="ks-kb-awal-tabel"><thead><tr><th>Ditulis</th><th>Nama baku</th>' +
    '<th class="ks-td-rp">Saldo</th><th class="ks-td-rp">Cicilan / gaji</th><th>Sumber cicilan</th><th>Status</th></tr></thead><tbody>' +
    h.awal.map(function (x) {
      return '<tr class="ks-kb-awal-' + ksEsc_(String(x.status || "").replace(/\s+/g, "-")) + '"><td>' + ksEsc_(x.nama) + '</td><td>' + ksEsc_(x.namaBaku || "-") +
        (x.namaBaku && x.cara && x.cara !== "sama" ? ' <small class="ks-kb-cara">(' + ksEsc_(x.cara) + ')</small>' : '') + '</td>' +
        '<td class="ks-td-rp">' + (x.jumlah === null || x.jumlah === undefined ? '-' : ksRp(x.jumlah)) + '</td><td class="ks-td-rp">' + (x.cicilan ? ksRp(x.cicilan) : '-') + '</td>' +
        '<td>' + ksEsc_(x.cicilanSumber || "") + '</td><td>' + ksKbAwalSt_(x.status) + sebab(x) + '</td></tr>';
    }).join("") + '</tbody></table></div>' : '<p class="ks-info">Tidak ada baris saldo awal yang terbaca.</p>';
  const tabelKas = (h.kas || []).length ? '<div class="ks-kb-subjudul">Kasbon di buku kas yang belum terdaftar</div><div class="ks-gulir"><table class="ks-tabel rjd-beli-tabel ks-kb-awal-tabel" id="ks-kb-awal-kas">' +
    '<thead><tr><th>Tanggal</th><th>Pihak di buku kas</th><th>Nama baku</th><th class="ks-td-rp">Jumlah</th><th>Keperluan</th><th>Status</th></tr></thead><tbody>' +
    h.kas.map(function (x) {
      return '<tr><td class="ks-td-tgl">' + ksEsc_(ksKbTgl_(x.tanggal)) + '</td><td>' + ksEsc_(x.pihak || "(kosong)") + '</td><td>' + ksEsc_(x.namaBaku || "-") + '</td>' +
        '<td class="ks-td-rp">' + ksRp(x.jumlah) + '</td><td>' + ksEsc_(x.keperluan || x.keterangan || "-") + (x.surat ? ' <small>(' + ksEsc_(x.surat) + ')</small>' : '') + '</td>' +
        '<td>' + ksKbAwalSt_(x.status) + sebab(x) + '</td></tr>';
    }).join("") + '</tbody></table></div>' : '';
  const masuk = (h.masuk || []).length ? '<div class="ks-jt-awas"><b>Pengembalian kasbon yang namanya tidak dikenal</b> (tetap dibaca buku kasbon sebagai lebih bayar orang tak dikenal):<ul>' +
    h.masuk.map(function (x) { return '<li>' + ksEsc_(ksKbTgl_(x.tanggal) + " Rp " + ksRp(x.jumlah) + " -- " + x.sebab) + '</li>'; }).join("") + '</ul></div>' : '';
  const takTerbaca = (h.takTerbaca || []).length ? '<div class="ks-jt-awas"><b>Baris yang tidak terbaca</b> (tidak ikut):<ul>' +
    h.takTerbaca.map(function (x) { return '<li>' + ksEsc_(x) + '</li>'; }).join("") + '</ul></div>' : '';
  const n = (R.awalBaru || 0) + (a.ganti ? (R.awalBeda || 0) : 0) + (R.kasBaru || 0);
  const ringkas = '<p class="ks-kb-form-ringkas" id="ks-kb-awal-ringkas">Akan ditulis: <b>' + (R.awalBaru || 0) + ' saldo awal</b> (Rp ' + ksRp(R.sigmaBaru || 0) + ')' +
    (R.awalBeda ? ' + <b>' + (a.ganti ? R.awalBeda + ' diganti' : '0 diganti') + '</b> dari ' + R.awalBeda + ' yang beda' : '') + ' + <b>' + (R.kasBaru || 0) + ' kasbon buku kas</b> didaftarkan. ' +
    'Sudah ada: ' + (R.awalSudah || 0) + ' &#183; ditolak: ' + ((R.awalDitolak || 0) + (R.kasDitolak || 0) + (R.kasTanpaNama || 0)) + ' &#183; saldo 0 dilewati: ' + (R.awalNol || 0) + '.</p>';
  const ganti = R.awalBeda ? '<label class="ks-sr-cek"><input type="checkbox" id="ks-kb-awal-ganti"' + (a.ganti ? ' checked' : '') + '> ganti saldo awal yang beda (yang lama dibatalkan)</label>' : '';
  return '<div class="ks-kb-subjudul">Pratinjau -- belum ada yang disimpan</div>' + tabelAwal + tabelKas + masuk + takTerbaca + ringkas + ganti +
    '<div class="rjd-beli-aksi"><button type="button" class="ks-btn ks-btn-utama" data-aksi="awal-simpan" id="ks-kb-awal-simpan"' + (a.sibuk || !n ? ' disabled' : '') + '>' +
    (a.sibuk === "simpan" ? 'Menyimpan...' : 'Simpan ' + n + ' baris') + '</button></div>';
}
function ksKbAwalBaca_() {
  const t = document.getElementById("ks-kb-awal-teks"), g = document.getElementById("ks-kb-awal-tanggal");
  if (t) KS_KB_AWAL.teks = t.value; if (g) KS_KB_AWAL.tanggal = g.value;
}
/** Panelnya digambar ulang di tempatnya: kartu melayang, atau kartu kasbon selama bukunya belum aktif (di sana panel ini satu-satunya isi). */
function ksKbAwalGambar_() {
  const w = document.querySelector("#ks-kb-ml[open] .ks-ml-isi");
  if (!w || !w.querySelector("#ks-kb-awal")) { if (!KS_KB || !KS_KB.aktif) ksKasbonRender_(); return; }
  const y = w.scrollTop; w.innerHTML = ksKbAwalHtml_(); w.scrollTop = y;
}
function ksKbAwalPratinjau_() {
  const a = KS_KB_AWAL; if (a.sibuk) return;
  ksKbAwalBaca_();
  if (!String(a.teks || "").trim()) { ksKbPesan_("Tempel daftar saldo awal dulu.", true); return; }
  a.sibuk = "pratinjau"; a.hasil = null; ksKbPesan_("", false); ksKbAwalGambar_();
  ksKirim_("getSaldoAwalKasbon", { payload: { teks: a.teks, tanggal: a.tanggal } }).then(function (d) {
    a.sibuk = ""; a.hasil = d; a.ganti = false; ksKbAwalGambar_();
  }).catch(function (e) {
    a.sibuk = ""; ksKbPesan_(e && e.server ? String(e.message) : "Pratinjau tidak sampai ke server -- sambungan terputus. Coba lagi.", true); ksKbAwalGambar_();
  });
}
function ksKbAwalSimpan_() {
  const a = KS_KB_AWAL; if (a.sibuk || !a.hasil) return;
  const R = a.hasil.ringkas || {}, n = (R.awalBaru || 0) + (a.ganti ? (R.awalBeda || 0) : 0) + (R.kasBaru || 0);
  if (!n) return;
  if (!window.confirm("Simpan " + n + " baris ke Buku Kasbon?" + (a.ganti && R.awalBeda ? " " + R.awalBeda + " saldo awal lama DIBATALKAN dan diganti." : "") + " Sesudah ini kasbon baru dicatat lewat tab Kasbon.")) return;
  const payload = { teks: a.teks, tanggal: a.tanggal || a.hasil.tanggal, ganti: !!a.ganti };
  payload.idPermintaan = typeof rjdKunciIsian_ === "function" ? rjdKunciIsian_("ks-kb-awal", payload) : "";
  a.sibuk = "simpan"; ksKbAwalGambar_();
  ksKirim_("simpanSaldoAwalKasbon", { payload: payload }).then(function (d) {
    if (typeof rjdKunciLepas_ === "function") rjdKunciLepas_("ks-kb-awal");
    KS_KB_AWAL = { teks: "", tanggal: "", hasil: null, sibuk: "", ganti: false };
    ksKbMlTutup_(); KS_KB = null; KS_KB_PESAN = { teks: "Tersimpan " + (d.ditulis || 0) + " baris di Buku Kasbon" + (d.dibatalkan ? " (" + d.dibatalkan + " saldo awal lama diganti)" : "") + ".", galat: false };
    ksKasbonMuat();
  }).catch(function (e) {
    a.sibuk = ""; if (e && e.server && typeof rjdKunciLepas_ === "function") rjdKunciLepas_("ks-kb-awal");
    ksKbPesan_(e && e.server ? String(e.message) : "Tidak sampai ke server -- tekan Simpan lagi (aman: yang sudah tersimpan dilewati).", true); ksKbAwalGambar_();
  });
}

// ---------- aksi per pinjaman & per orang ----------
/* ISI / UBAH CICILAN (Femri 14 Des 2026), dari ketiga tempat tombolnya: daftar pinjaman, rincian orang, kelompok "Belum punya cicilan". Menggantikan dua
 * window.prompt. Cara bayar ikut di sini: server menolkan cicilan pinjaman "Tunai" TANPA galat, jadi mengisi cicilannya saja dulu dijawab "diubah"
 * padahal tidak ada yang tertulis. Yang dikirim hanya yang berubah (+ cicilan dan alasan, yang diwajibkan server). */
const KS_KB_ALASAN_MIN = 5;   // = KASBON_ALASAN_MIN di buku-kasbon.js
function ksKbCicBuka_(no) {
  const p = no ? (KS_KB.pinjaman || []).filter(function (x) { return x.no === no; })[0] : null; if (!p || ksKbMenunggu_()) return;
  if (ksKbSibuk_()) return;
  const kini = KS_KB.periodeBerikut || "", tunai = p.caraBayar === "Tunai";
  KS_KB_CIC = { p: p, cara: tunai ? "Tunai" : "Potong gaji", mulai: p.mulai && ksKbUrutPeriode_(p.mulai) > ksKbUrutPeriode_(kini) ? p.mulai : kini };
  ksKbMlBuka_(ksKbCicHtml_(p, KS_KB_CIC)); ksKbCicKetik_();
  const k = document.getElementById(tunai ? "ks-kb-cic-cara" : "ks-kb-cic-jumlah"); if (k) { k.focus(); if (k.select) k.select(); }
}
function ksKbCicHtml_(p, awal) {
  const E = ksEsc_, per = (KS_KB.periodeDaftar || []).slice(); if (awal.mulai && per.indexOf(awal.mulai) < 0) per.push(awal.mulai);
  const fld = function (id, label, kontrol) { return '<div class="rjd-beli-field"><label for="' + id + '">' + label + '</label>' + kontrol + '</div>'; };
  const pilih = function (id, daftar, nilai) { return '<select id="' + id + '">' + daftar.map(function (x) { return '<option value="' + E(x[0]) + '"' + (x[0] === nilai ? ' selected' : '') + '>' + E(x[1]) + '</option>'; }).join("") + '</select>'; };
  return '<form class="ks-kb-form" id="ks-kb-cic" novalidate><div class="ks-kb-form-judul" id="ks-kb-ml-judul">' + (p.cicilan || awal.cara === "Tunai" ? "Ubah cicilan" : "Isi cicilan") + '</div>' +
    '<p class="ks-kb-cic-siapa"><b>' + E(p.nama) + '</b> &#183; ' + E(p.no) + ' &#183; sisa Rp ' + ksRp(p.sisa) + '</p><div class="rjd-beli-form">' +
    fld("ks-kb-cic-jumlah", "Cicilan per gaji (Rp)", '<input id="ks-kb-cic-jumlah" type="text" inputmode="decimal" autocomplete="off" placeholder="mis. 200.000" value="' + (p.cicilan ? E(ksRp(p.cicilan)) : '') + '">') +
    fld("ks-kb-cic-mulai", "Mulai gajian", pilih("ks-kb-cic-mulai", per.map(function (x) { return [x, ksKbPeriode_(x).replace("gajian ", "")]; }), awal.mulai)) +
    fld("ks-kb-cic-cara", "Cara bayar", pilih("ks-kb-cic-cara", [["Potong gaji", "Potong gaji"], ["Tunai", "Dibayar tunai"]], awal.cara)) +
    fld("ks-kb-cic-alasan", "Alasan", '<input id="ks-kb-cic-alasan" type="text" autocomplete="off" maxlength="300" placeholder="mis. disepakati bersama" value="' + (p.cicilan || awal.cara === "Tunai" ? '' : 'Cicilan baru diisi') + '">') +
    '</div><div class="ks-kb-form-ringkas" id="ks-kb-cic-ringkas"></div><div class="rjd-beli-aksi">' +
    '<button type="submit" class="ks-btn ks-btn-utama" id="ks-kb-cic-simpan">Simpan cicilan</button><button type="button" class="ks-btn" data-aksi="ml-tutup">Batal</button></div></form>';
}
function ksKbCicIsi_() {
  const v = function (id) { const e = document.getElementById(id); return e ? String(e.value).trim() : ""; };
  return { cicilan: v("ks-kb-cic-jumlah"), mulai: v("ks-kb-cic-mulai"), cara: v("ks-kb-cic-cara"), alasan: v("ks-kb-cic-alasan") };
}
/** Isiannya sama dengan yang sudah tercatat? (alasan tidak dihitung) */
function ksKbCicSama_(x) {
  const c = KS_KB_CIC; if (!c || x.cara !== c.cara) return !c;
  return x.cara === "Tunai" || ((x.cicilan ? ksParseRp_(x.cicilan) : 0) === (c.p.cicilan || 0) && x.mulai === c.mulai);
}
/** Akibat isiannya dalam satu kalimat. "Nx, lunas ..." hanya untuk yang pinjamannya satu: potongan masuk ke pinjaman tertua orangnya dulu. */
function ksKbCicRingkas_(p, x) {
  const n = ksParseRp_(x.cicilan), bulan = function (b) { return ksEsc_(ksKbPeriode_(b).replace("gajian ", "")); };
  if (x.cara === "Tunai") return "Dibayar tunai oleh karyawan, tidak dipotong dari gaji.";
  if (!x.cicilan || isNaN(n) || n < 0) return "";
  if (n === 0) return p.cicilan ? "Tidak dipotong dari gaji sampai cicilannya diisi lagi." : "";
  const teks = "Dipotong <b>Rp " + ksRp(n) + "</b> tiap gajian mulai " + bulan(x.mulai), m = /^(\d{4}) (\d{1,2})$/.exec(x.mulai);
  if ((KS_KB.pinjaman || []).filter(function (y) { return y.nama === p.nama && y.status === "Aktif"; }).length > 1) return teks + ". Potongan masuk ke pinjaman tertua dulu.";
  if (!m) return teks + ".";
  const kali = Math.ceil(p.sisa / n), akhir = new Date(Number(m[1]), Number(m[2]) - 1 + kali - 1, 1);
  return teks + ": <b>" + kali + "x</b>, lunas " + bulan(akhir.getFullYear() + " " + (akhir.getMonth() + 1)) + ".";
}
function ksKbCicKetik_() {
  const x = ksKbCicIsi_(), r = document.getElementById("ks-kb-cic-ringkas"); if (!KS_KB || !KS_KB_CIC || !r) return;
  ["ks-kb-cic-jumlah", "ks-kb-cic-mulai"].forEach(function (id) { document.getElementById(id).closest(".rjd-beli-field").classList.toggle("hidden", x.cara === "Tunai"); });
  r.innerHTML = ksKbCicRingkas_(KS_KB_CIC.p, x);
}
function ksKbCicSimpan_() {
  const c = KS_KB_CIC; if (!c || !document.getElementById("ks-kb-cic") || KS_KB_SIBUK) return;
  const p = c.p, x = ksKbCicIsi_(), tunai = x.cara === "Tunai", n = tunai || !x.cicilan ? 0 : ksParseRp_(x.cicilan);
  const salah = !tunai && (!x.cicilan || (n === 0 && !p.cicilan)) ? "Isi cicilan per gajinya." : isNaN(n) || n < 0 ? ksGalatRp_(x.cicilan) :
    n > p.jumlah ? "Cicilan lebih besar dari jumlah pinjamannya (Rp " + ksRp(p.jumlah) + ")." : ksKbCicSama_(x) ? "Belum ada yang diubah." :
    x.alasan.length < KS_KB_ALASAN_MIN ? "Tulis alasannya (minimal " + KS_KB_ALASAN_MIN + " huruf)." : "";
  if (salah) { ksKbPesan_(salah, true); return; }
  const payload = { no: p.no, alasan: x.alasan };
  if (!tunai) payload.cicilan = n;
  if (x.cara !== c.cara) payload.caraBayar = x.cara;
  if (!tunai && (x.mulai !== c.mulai || c.cara === "Tunai")) payload.mulaiPotong = x.mulai;
  ksKbAksi_("ubahRencanaKasbon", payload, document.getElementById("ks-kb-cic-simpan"), "Cicilan " + p.nama + " (" + p.no + ") belum tersimpan", function () {
    ksKbPesan_("Cicilan " + p.nama + " (" + p.no + ") tersimpan: " + (tunai ? "dibayar tunai" : n ? "Rp " + ksRp(n) + " per gaji" : "tidak dipotong") + ".", false);
    ksKbMuatDiTempat_();
  });
}
/** Muat ulang buku kasbon TANPA membongkar kartunya: yang tampil diredupkan dan tidak bisa diklik sampai jawaban baru tiba, jadi gulirannya tetap dan
 *  angka lama tidak terbaca sebagai yang berlaku. Buku kas tidak ikut dimuat: rencana cicilan tidak menyentuhnya. Gagal = angka lamanya dibuang. */
function ksKbMuatDiTempat_() {
  const urut = ++KS_KB_URUT; KS_KB_TUNGGU = urut; ksKbRedup_();
  ksKirim_("getBukuKasbon").then(function (d) {
    if (urut !== KS_KB_URUT) return;
    KS_KB_TUNGGU = 0; KS_KB = d; KS_KB_STATUS = ""; ksKasbonRender_();
  }).catch(function () {
    if (urut !== KS_KB_URUT) return;
    const sudah = KS_KB_PESAN && !KS_KB_PESAN.galat ? KS_KB_PESAN.teks + " " : "";
    KS_KB_TUNGGU = 0; KS_KB = null; KS_KB_PESAN = null; KS_KB_STATUS = sudah + "Daftarnya gagal dimuat ulang. Tekan Coba lagi."; ksKasbonRender_();
  });
}
function ksKbMenunggu_() { return !!KS_KB && !!KS_KB_TUNGGU && KS_KB_TUNGGU === KS_KB_URUT; }
function ksKbRedup_() {
  const el = document.getElementById("ks-kasbon"), k = ksKbMenunggu_(); if (!el) return;
  el.classList.toggle("ks-memuat", k); if (k) el.setAttribute("aria-busy", "true"); else el.removeAttribute("aria-busy");
}
/** Pesan hasil simpan ada di kartunya; kalau bagian itu tidak sedang terlihat, ia juga tampil sebagai kabar melayang di bawah layar. Sekali per pesan. */
function ksKbPesanTampak_() {
  [["ks-kb-pesan", KS_KB_PESAN], ["ks-tt-pesan", KS_TT_PESAN]].forEach(function (x) {
    const el = document.getElementById(x[0]), p = x[1]; if (!el || !p || p.dilihat) return;
    p.dilihat = true; const r = el.getBoundingClientRect();
    if (r.width && (r.top < 110 || r.bottom > window.innerHeight) && typeof rjdCariKabar_ === "function") rjdCariKabar_(p.teks, p.galat, 6000);
  });
}
/** Batalkan kasbon: satu isian (alasan) di kartu yang sama, menggantikan kotak tanya + kotak isian browser. */
function ksKbBatal_(no) {
  const p = no ? (KS_KB.pinjaman || []).filter(function (x) { return x.no === no; })[0] : null; if (!p || ksKbMenunggu_() || ksKbSibuk_()) return;
  KS_KB_CIC = { p: p };
  ksKbMlBuka_('<form class="ks-kb-form" id="ks-kb-batalkan" novalidate><div class="ks-kb-form-judul" id="ks-kb-ml-judul">Batalkan kasbon</div>' +
    '<p class="ks-kb-cic-siapa"><b>' + ksEsc_(p.nama) + '</b> &#183; ' + ksEsc_(p.no) + ' &#183; Rp ' + ksRp(p.jumlah) + '</p>' +
    '<p class="ks-info">Pinjamannya dibatalkan dan baris buku kasnya ikut dibalik.</p><div class="rjd-beli-form"><div class="rjd-beli-field rjd-beli-lebar">' +
    '<label for="ks-kb-batal-alasan">Alasan</label><input id="ks-kb-batal-alasan" type="text" autocomplete="off" maxlength="300" placeholder="mis. salah catat nama"></div></div>' +
    '<div class="rjd-beli-aksi"><button type="submit" class="ks-btn ks-btn-bahaya" id="ks-kb-batal-kirim">Batalkan kasbon</button><button type="button" class="ks-btn" data-aksi="ml-tutup">Tidak jadi</button></div></form>');
  document.getElementById("ks-kb-batal-alasan").focus();
}
function ksKbBatalKirim_() {
  const p = (KS_KB_CIC || {}).p, x = document.getElementById("ks-kb-batal-alasan"); if (!p || !x || KS_KB_SIBUK) return;
  const alasan = x.value.trim(); if (alasan.length < KS_KB_ALASAN_MIN) { ksKbPesan_("Tulis alasannya (minimal " + KS_KB_ALASAN_MIN + " huruf).", true); return; }
  ksKbAksi_("batalkanKasbon", { no: p.no, alasan: alasan }, document.getElementById("ks-kb-batal-kirim"), "Kasbon " + p.no + " belum dibatalkan", function () {
    KS_KB_PESAN = { teks: "Kasbon " + p.nama + " (" + p.no + ") dibatalkan.", galat: false }; ksKbSegarkan_();
  });
}
/** Kirim dari kartu melayang: tombolnya terkunci, berhasil = kartu ditutup lalu `berhasil`, gagal = sebabnya tampil dan isiannya utuh. */
function ksKbAksi_(aksi, payload, tombol, gagal, berhasil) {
  const label = tombol.textContent;
  KS_KB_SIBUK = true; ksKbPesan_("", false); tombol.disabled = true; tombol.textContent = "Menyimpan...";
  ksKirim_(aksi, { payload: payload }).then(function () { KS_KB_SIBUK = false; ksKbMlTutup_(); berhasil(); }, function (e) {
    KS_KB_SIBUK = false; tombol.disabled = false; tombol.textContent = label;
    // Yang ditanya KARTUNYA, bukan tombolnya: isinya baru dikosongkan sesaat SESUDAH kartu ditutup, dan jawaban yang tiba di sela itu kehilangan nama orangnya
    ksKbPesan_((tombol.closest("dialog[open]") ? "" : gagal + ": ") + (e && e.server ? String(e.message) : "Tidak sampai ke server, sambungan terputus. Coba lagi."), true);
  });
}
function ksKbSegarkan_() {
  KS_KB = null; KS_KB_STATUS = ""; KS_KB_URUT++;
  const lanjut = function () { if (!KS_KB && KS_KB_STATUS !== "memuat") ksKasbonMuat(); };
  const pr = typeof ksMuat === "function" ? ksMuat(KS_BULAN, { sesudahTulis: true }) : null;
  if (pr && typeof pr.then === "function") pr.then(lanjut, lanjut); else lanjut();
}
/** Bayar tunai = baris buku kas Masuk "Pengembalian kasbon" (pola Bayar tagihan supplier v448): pindah ke tab Buku kas, isi form. */
function ksKbBayarTunai_(nama) {
  if (!ksFormLepas_()) return;
  if (typeof ksPilihTab === "function") ksPilihTab("buku");
  const radio = document.querySelector('input[name="ks-arah"][value="Masuk"]'); if (radio) { radio.checked = true; if (typeof ksFormArahBerubah === "function") ksFormArahBerubah(); }
  const isi = function (id, v) { const el = document.getElementById(id); if (el) el.value = v; };
  isi("ks-in-kategori", "Pengembalian kasbon"); isi("ks-in-pihak", nama); isi("ks-in-ket", "Bayar tunai kasbon " + nama); isi("ks-in-jumlah", "");
  if (typeof ksPanduanKategori_ === "function") ksPanduanKategori_();
  ksCatatBuka_();
  ksPesan_("Form kas terisi untuk pengembalian kasbon " + nama + ". Isi jumlah & akun, lalu Simpan -- buku kasbon mengalokasikannya ke pinjaman tertua.", false);
  const f = document.getElementById("ks-in-jumlah"); if (f) f.focus();
}
function ksKbCetak_(id) {
  const el = document.getElementById(id); if (!el) return;
  el.classList.add("ks-kb-dicetak"); document.body.classList.add("ks-kb-cetak");
  const lepas = function () { el.classList.remove("ks-kb-dicetak"); document.body.classList.remove("ks-kb-cetak"); window.removeEventListener("afterprint", lepas); };
  window.addEventListener("afterprint", lepas);
  try { window.print(); } catch (e) { lepas(); }
}

// ---------- TITIPAN GAJI (v452, butuh gs >= @485): bagian kedua tab Kasbon ----------
/* Gaji yang DITABUNG karyawan = utang RJD kepada mereka (akun 213), kebalikan kasbon. Server (titipan-gaji.js) menurunkan saldonya:
   saldo awal (register) + Release slip berketerangan "Ditabung" di HCM saat gajian dibayar - pencairan di buku kas. Layar TIDAK
   menghitung apa pun: semuanya medan `titipan` jawaban getBukuKasbon. Bagian ini berdiri sendiri -- tampil juga selama Buku Kasbon belum
   aktif -- dan tidak digambar sama sekali kalau server belum mengirim medannya (gs < @485).
   Cairkan = baris buku kas Keluar "Pencairan titipan gaji" (pola Catat bayar tunai kasbon): pindah ke tab Buku kas, form terisi; server
   menolak yang melebihi saldo. Saldo awal: satu per orang; angka lain hanya dengan centang Ganti. */
let KS_TT_BUKA = "", KS_TT_AWAL = { sibuk: false }, KS_TT_PESAN = null;   // pesan kartu ini DISIMPAN: kartunya digambar ulang sesudah tiap tulisan
function ksTtHtml_() {
  const t = KS_KB && KS_KB.titipan; if (!t) return "";
  const orang = t.orang || [], E = ksEsc_;
  const awasKat = t.kategoriAda === false ? '<div class="ks-jt-awas" id="ks-tt-kategori"><b>Kategori kas titipan belum ada di SD Kategori Kas.</b> Bayar gajian yang memuat gaji ditabung dan pencairan akan ditolak sampai ' +
    '<b>jalankanMigrasiKategoriKas()</b> (berkas migrasi-kategori-kas.js) dijalankan dari editor Apps Script.</div>' : '';
  const ring = ksKbRingkas_([
    { label: 'Saldo titipan', nilai: 'Rp ' + ksRp((t.ringkas || {}).saldo || 0), ket: ((t.ringkas || {}).orang || 0) + ' orang menabung' },
    { label: 'Dibanding buku kas <small>akun ' + E(t.akun || "213") + '</small>', nilai: ksKbCocok_(t.predikat) }
  ], "ks-tt-ringkas");
  const awas = (t.peringatan || []).length ? '<div class="ks-jt-awas" id="ks-tt-awas"><b>Perlu dirapikan:</b><ul>' + t.peringatan.map(function (p) { return '<li>' + E(p.pesan) + '</li>'; }).join("") + '</ul></div>' : '';
  const tabel = !orang.length ? '<p class="ks-info" id="ks-tt-kosong">Belum ada titipan gaji.</p>' :
    '<table class="ks-tabel rjd-beli-tabel ks-tt-tabel" id="ks-tt-orang"><thead><tr><th>Nama</th><th class="ks-td-rp">Saldo</th><th class="ks-td-rp">Saldo awal</th><th class="ks-td-rp">Ditabung</th>' +
    '<th class="ks-td-rp">Dicairkan</th><th></th><th></th></tr></thead><tbody>' +
    orang.map(function (o) {
      const buka = KS_TT_BUKA === o.nama;
      return '<tr class="ks-tt-baris' + (buka ? ' ks-kb-terbuka' : '') + '" data-aksi="tt-buka" data-nama="' + E(o.nama) + '">' +
        '<td class="ks-tt-nama"><button type="button" class="ks-kb-nama" aria-expanded="' + buka + '">' + E(o.nama) + '</button>' + (o.dikenal === false ? '<span class="ks-kb-tanda"><span class="ks-kb-lencana ks-kb-kuning">nama tidak dikenal, tambah padanan</span></span>' : '') + '</td>' +
        '<td class="ks-td-rp ks-tt-saldo' + (o.saldo < 0 ? ' ks-minus' : '') + '"><b>' + ksRp(o.saldo || 0) + '</b></td>' +
        '<td class="ks-td-rp ks-tt-sub" data-label="saldo awal">' + (o.saldoAwal ? ksRp(o.saldoAwal) : '-') + '</td><td class="ks-td-rp ks-tt-sub" data-label="ditabung">' + (o.ditabung ? ksRp(o.ditabung) : '-') + '</td>' +
        '<td class="ks-td-rp ks-tt-sub" data-label="dicairkan">' + (o.dicairkan ? ksRp(o.dicairkan) : '-') + '</td>' +
        '<td class="ks-tt-aksi">' + (o.saldo > 0 ? '<button type="button" class="ks-btn" data-aksi="tt-cair" data-nama="' + E(o.nama) + '">Cairkan</button>' : '') + '</td><td class="ks-kb-c-panah">' + KS_KB_PANAH + '</td></tr>' +
        (buka ? '<tr class="ks-kb-rinci-baris"><td colspan="7">' + ksTtRinciHtml_(o) + '</td></tr>' : '');
    }).join("") + '</tbody></table>';
  const terdaftar = (t.awal || []).length ? '<p id="ks-tt-terdaftar">Saldo awal tercatat: ' + t.awal.map(function (x) { return E(x.nama) + ' Rp ' + ksRp(x.jumlah) + ' (' + E(x.no) + ')'; }).join("; ") + '.</p>' : '';
  return '<div class="ks-kartu ks-tt-kartu ks-kb-baru" id="ks-tt-kartu"><div class="ks-kb-atas"><div><div class="ks-kartu-judul">Titipan gaji</div><p class="ks-kb-anak">Gaji yang ditabung karyawan, utang RJD kepada mereka</p></div></div>' + awasKat + ring + awas +
    '<div id="ks-tt-pesan" class="rjd-beli-pesan' + (KS_TT_PESAN ? (KS_TT_PESAN.galat ? ' rjd-beli-galat' : ' rjd-beli-ok') : '') + '">' + (KS_TT_PESAN ? E(KS_TT_PESAN.teks) : '') + '</div>' + tabel +
    '<div class="ks-kb-kaki"><details class="ks-kb-jelas" id="ks-tt-info"><summary>Cara kerja</summary><p>Baris HCM berketerangan <b>' + E(t.keteranganHCM || "Ditabung") + '</b> tidak keluar dari bank saat Bayar gajian: jumlah Release-nya masuk ke sini. ' +
    'Saat karyawan mengambilnya, tekan <b>Cairkan</b> (buku kas, kategori ' + E(t.kategoriKeluar || "") + ').</p>' + terdaftar + '</details>' +
    '<div class="ks-kb-kaki-aksi"><button type="button" class="ks-btn" data-aksi="tt-awal-buka" id="ks-tt-awal-buka">Saldo awal titipan</button></div></div></div>';
}
function ksTtRinciHtml_(o) {
  const m = (((KS_KB.titipan || {}).mutasi || {})[o.nama] || []).slice().reverse();
  return '<div class="ks-kb-rinci" id="ks-tt-rinci"><div class="ks-kb-rinci-kepala"><div class="ks-kb-cetak-saja"><b>' + ksEsc_(o.nama) + '</b> &#183; saldo titipan <b>Rp ' + ksRp(o.saldo || 0) + '</b></div>' +
    '<div class="ks-kb-subjudul">Riwayat <small>terbaru di atas</small></div><div class="ks-kb-rinci-aksi"><button type="button" class="ks-btn" data-aksi="cetak" data-cetak="ks-tt-rinci">Cetak</button></div></div>' +
    '<table class="ks-tabel rjd-beli-tabel ks-kb-mutasi ks-tt-mutasi"><thead><tr><th>Tanggal</th><th>Kejadian</th><th class="ks-td-rp">Ditabung</th><th class="ks-td-rp">Dicairkan</th><th class="ks-td-rp">Saldo</th></tr></thead><tbody>' +
    m.map(function (x) {
      const ket = String(x.keterangan || ""), g = / \(gajian (GJN\d+)\)$/.exec(ket), kecil = [x.ref || "", g ? g[1] : ""].filter(Boolean);
      const judul = (g ? ket.slice(0, g.index) : ket).replace(/(\d{4}) (\d{2})$/, function (s, th, bl) { return ksKbPeriode_(th + " " + bl).replace("gajian ", ""); });
      return '<tr><td class="ks-kb-m-tgl">' + ksEsc_(ksKbTgl_(x.tanggal)) + '</td><td class="ks-kb-m-ket ks-tt-ket">' + ksEsc_(ksKbBesar_(judul)) +
        (kecil.length ? '<small class="ks-kb-m-ref">' + kecil.map(ksEsc_).join(" &#183; ") + '</small>' : '') + '</td>' +
        '<td class="ks-td-rp ks-kb-m-jml ks-kb-m-pinjam">' + (x.masuk ? ksRp(x.masuk) : '') + '</td><td class="ks-td-rp ks-kb-m-jml ks-kb-m-kembali">' + (x.keluar ? ksRp(x.keluar) : '') + '</td><td class="ks-td-rp ks-kb-m-saldo"><b>' + ksRp(x.saldo) + '</b></td></tr>';
    }).join("") + '</tbody></table></div>';
}
function ksTtPesan_(teks, galat) {
  if (ksKbMlPesan_(teks, galat)) return;
  KS_TT_PESAN = teks ? { teks: teks, galat: !!galat } : null;
  const el = document.getElementById("ks-tt-pesan");
  if (el) { el.textContent = teks || ""; el.className = "rjd-beli-pesan" + (teks ? (galat ? " rjd-beli-galat" : " rjd-beli-ok") : ""); }
  ksKbPesanTampak_();
}
/** Cairkan = form buku kas terisi (Keluar, kategori pencairan, Pihak = orangnya). Jumlah & akun diisi orang; server menolak > saldo. */
function ksTtCairkan_(nama) {
  const t = (KS_KB && KS_KB.titipan) || {}, o = (t.orang || []).filter(function (x) { return x.nama === nama; })[0] || {};
  const kat = t.kategoriKeluar || "Pencairan titipan gaji";
  // Nilai yang dipasang ke <select> yang tidak memuatnya hilang DIAM-DIAM (form terbaca "kategori belum dipilih", atau lebih buruk: orang
  // memilih kategori lain). Kategori ini baru ada sesudah jalankanMigrasiKategoriKas() -- kalau belum, katakan itu DI SINI, jangan pindah tab.
  const adaKat = !!(KS_DATA && (KS_DATA.kategori || []).some(function (k) { return k.arah === "Keluar" && k.kategori === kat && k.aktif !== false; }));
  if (!adaKat) { ksTtPesan_('Kategori kas "' + kat + '" belum ada di buku kas -- jalankan jalankanMigrasiKategoriKas() (berkas migrasi-kategori-kas.js) dari editor Apps Script, lalu muat ulang halaman ini.', true); return; }
  if (!ksFormLepas_()) return;
  if (typeof ksPilihTab === "function") ksPilihTab("buku");
  const radio = document.querySelector('input[name="ks-arah"][value="Keluar"]'); if (radio) { radio.checked = true; if (typeof ksFormArahBerubah === "function") ksFormArahBerubah(); }
  const isi = function (id, v) { const el = document.getElementById(id); if (el) el.value = v; };
  isi("ks-in-kategori", kat); isi("ks-in-pihak", nama); isi("ks-in-ket", "Pencairan titipan gaji " + nama); isi("ks-in-jumlah", "");
  if (typeof ksPanduanKategori_ === "function") ksPanduanKategori_();
  ksCatatBuka_();
  ksPesan_("Form kas terisi untuk pencairan titipan gaji " + nama + " (saldo Rp " + ksRp(o.saldo || 0) + "). Isi jumlah & akun, lalu Simpan -- server menolak yang melebihi saldonya.", false);
  const f = document.getElementById("ks-in-jumlah"); if (f) f.focus();
}
function ksTtAwalHtml_() {
  const t = KS_KB.titipan || {}, E = ksEsc_, nama = KS_KB.namaBaku || [];
  return '<div class="ks-kb-form" id="ks-tt-awal"><div class="ks-kb-form-judul" id="ks-kb-ml-judul">Saldo awal titipan gaji</div>' +
    '<p class="ks-info">Gaji yang sudah ditabung <b>sebelum</b> ' + E(ksKbTgl_(KS_KB.mulaiKas || "")) + ' (di luar buku SIMPRO), per ' + E(ksKbTgl_(t.tanggalAwal || "")) + '. Satu angka per orang; yang sesudah itu dicatat otomatis saat Bayar gajian.</p>' +
    '<div class="rjd-beli-form"><div class="rjd-beli-field"><label for="ks-tt-nama">Nama karyawan</label><select id="ks-tt-nama"><option value="">-- pilih nama --</option>' +
    nama.map(function (n) { return '<option value="' + E(n) + '">' + E(n) + '</option>'; }).join("") + '</select></div>' +
    '<div class="rjd-beli-field"><label for="ks-tt-jumlah">Saldo awal (Rp)</label><input id="ks-tt-jumlah" type="text" inputmode="decimal" placeholder="0" autocomplete="off"></div></div>' +
    '<label class="ks-sr-cek ks-tt-cek"><input id="ks-tt-ganti" type="checkbox"> ganti saldo awal yang sudah ada (yang lama dibatalkan; isi 0 untuk menghapusnya)</label>' +
    '<div class="rjd-beli-aksi"><button type="button" class="ks-btn ks-btn-utama" data-aksi="tt-awal-simpan" id="ks-tt-simpan">Simpan saldo awal</button>' +
    '<button type="button" class="ks-btn" data-aksi="ml-tutup">Batal</button></div></div>';
}
function ksTtAwalSimpan_() {
  if (KS_TT_AWAL.sibuk) return;
  const v = function (id) { const e = document.getElementById(id); return e ? String(e.value || "").trim() : ""; };
  const x = { nama: v("ks-tt-nama"), jumlah: ksParseRp_(v("ks-tt-jumlah")), ganti: !!(document.getElementById("ks-tt-ganti") || {}).checked };
  if (!x.nama) { ksTtPesan_("Pilih nama karyawan dari daftar.", true); return; }
  if (v("ks-tt-jumlah") === "" || isNaN(x.jumlah) || x.jumlah < 0 || (!x.ganti && !(x.jumlah > 0))) { ksTtPesan_("Saldo awal belum terbaca.", true); return; }
  const payload = Object.assign({}, x); payload.idPermintaan = typeof rjdKunciIsian_ === "function" ? rjdKunciIsian_("ks-tt-awal", x) : "";
  KS_TT_AWAL.sibuk = true; const b = document.getElementById("ks-tt-simpan"); if (b) { b.disabled = true; b.textContent = "Menyimpan..."; }
  ksKirim_("simpanSaldoAwalTitipan", { payload: payload }).then(function (d) {
    if (typeof rjdKunciLepas_ === "function") rjdKunciLepas_("ks-tt-awal");
    KS_TT_AWAL.sibuk = false; ksKbMlTutup_();
    KS_TT_PESAN = { teks: d.sudahTercatat ? "Saldo awal titipan " + (d.nama || x.nama) + " sudah tercatat (" + (d.no || "") + ")." :
      (d.jumlah ? "Saldo awal titipan " + (d.nama || x.nama) + " Rp " + ksRp(d.jumlah) + " tercatat (" + (d.no || "") + ")" + (d.dibatalkan ? ", menggantikan yang lama" : "") + "." : "Saldo awal titipan " + (d.nama || x.nama) + " dihapus."), galat: false };
    ksKbSegarkan_();
  }).catch(function (e) {
    KS_TT_AWAL.sibuk = false;
    if (e && e.server && typeof rjdKunciLepas_ === "function") rjdKunciLepas_("ks-tt-awal");   // ditolak server = jawaban pasti; putus = kunci dipertahankan
    const b2 = document.getElementById("ks-tt-simpan"); if (b2) { b2.disabled = false; b2.textContent = "Simpan saldo awal"; }
    ksTtPesan_(e && e.server ? String(e.message) : "Saldo awal tidak sampai ke server -- sambungan terputus. Tekan Simpan lagi (aman: tidak tercatat dua kali).", true);
  });
}
/** Menggambar ulang KARTU TITIPAN saja: kartu kasbon di atasnya (baris yang terbuka, kotak cari) tidak ikut dibongkar. */
function ksTtGambar_() { const k = document.getElementById("ks-tt-kartu"); if (k) k.outerHTML = ksTtHtml_(); else ksKasbonRender_(); }
/** Klik di bagian titipan (dipanggil ksKbKlik_). true = sudah ditangani. */
function ksTtKlik_(a, t) {
  if (a === "tt-buka") { const n = t.getAttribute("data-nama"); const fokus = t.contains(document.activeElement); KS_TT_BUKA = KS_TT_BUKA === n ? "" : n; ksTtGambar_(); if (fokus) ksKbFokusNama_("ks-tt-orang", n); return true; }
  if (a === "tt-cair") { ksTtCairkan_(t.getAttribute("data-nama")); return true; }
  if (a === "tt-awal-buka") {
    if (ksKbSibuk_()) return true;
    ksKbMlBuka_(ksTtAwalHtml_());
    const s = document.getElementById("ks-tt-nama"); if (typeof ksKomboPasang_ === "function") ksKomboPasang_(s);   // nama dicari dengan mengetik (kombo v449)
    const c = document.getElementById("ks-tt-nama-cari") || s; c.focus(); return true;
  }
  if (a === "tt-awal-simpan") { ksTtAwalSimpan_(); return true; }
  return false;
}

// ---------- pendengar (satu per wadah) ----------
/** Barisnya digambar ulang saat dibuka / ditutup: fokus papan tik dikembalikan ke nama yang sama. */
function ksKbFokusNama_(id, nama) {
  const b = Array.prototype.filter.call(document.querySelectorAll("#" + id + " > tbody > tr[data-nama]"), function (x) { return x.getAttribute("data-nama") === nama; })[0];
  const t = b && b.querySelector(".ks-kb-nama"); if (t) t.focus({ preventScroll: true });
}
function ksKbKlik_(e) {
  const t = e.target && e.target.closest ? e.target.closest("[data-aksi]") : null; if (!t) return;
  const a = t.getAttribute("data-aksi");
  if (ksTtKlik_(a, t)) return;   // v452: aksi kartu titipan gaji (awalan tt-)
  if (a === "muat") { KS_KB = null; KS_KB_STATUS = ""; KS_KB_PESAN = null; ksKasbonMuat(); }
  else if (a === "sub") { KS_KB_SUB = t.getAttribute("data-sub"); ksKasbonRender_(); }
  else if (a === "buka") {
    const n = t.getAttribute("data-nama"), fokus = t.contains(document.activeElement); KS_KB_BUKA = KS_KB_BUKA === n ? "" : n;
    const w = document.getElementById("ks-kb-orang-tabel"); if (w) w.innerHTML = ksKbOrangTabel_();
    if (fokus) ksKbFokusNama_("ks-kb-orang", n);
  }
  else if (a === "lihat-tanpa") { const k = document.getElementById("ks-kb-tanpa"); if (k) k.scrollIntoView({ block: "center", behavior: "smooth" }); }
  else if (a === "form") ksKbFormBuka_();
  else if (a === "ml-tutup") ksKbMlTutup_();
  else if (a === "simpan") ksKbSimpan_();
  else if (a === "tunai") ksKbBayarTunai_(t.getAttribute("data-nama"));
  else if (a === "cetak") ksKbCetak_(t.getAttribute("data-cetak"));
  else if (a === "salin") ksKbSalin_();
  else if (a === "rencana") ksKbCicBuka_(t.getAttribute("data-no"));
  else if (a === "batal") ksKbBatal_(t.getAttribute("data-no"));
  else if (a === "awal-buka") {
    if (ksKbSibuk_()) return;
    KS_KB_AWAL.hasil = null; ksKbMlBuka_(ksKbAwalHtml_(), true); document.getElementById("ks-kb-awal-teks").focus();
  }
  else if (a === "awal-pratinjau") ksKbAwalPratinjau_();
  else if (a === "awal-simpan") ksKbAwalSimpan_();
}
/** Kotak cari & centang lunas menulis ulang TABELNYA saja, jadi fokus kotak carinya tetap. */
function ksKbTabelUlang_() {
  const o = document.getElementById("ks-kb-orang-tabel"), p = document.getElementById("ks-kb-pinjaman-tabel");
  if (o) o.innerHTML = ksKbOrangTabel_(); if (p) p.innerHTML = ksKbPinjamanIsi_();
}
function ksKbKetik_(e) {
  const id = e.target && e.target.id;
  if (id === "ks-kb-cari") { KS_KB_CARI = e.target.value; ksKbTabelUlang_(); return; }
  if (id === "ks-kb-awal-teks" || id === "ks-kb-awal-tanggal") {   // isian berubah sesudah pratinjau = pratinjaunya dibuang (Simpan ikut hilang)
    ksKbAwalBaca_();
    if (KS_KB_AWAL.hasil) { KS_KB_AWAL.hasil = null; const w = document.getElementById("ks-kb-awal-hasil"); if (w) w.innerHTML = '<p class="ks-info" id="ks-kb-awal-basi">Daftar berubah -- tekan Pratinjau lagi.</p>'; }
    return;
  }
  if (id && id.indexOf("ks-kb-cic-") === 0) ksKbCicKetik_();
  else if (id && id.indexOf("ks-kb-") === 0 && document.getElementById("ks-kb-form")) ksKbFormRingkas_();
}
function ksKbUbah_(e) {
  const id = e.target && e.target.id;
  if (id === "ks-kb-awal-ganti") { KS_KB_AWAL.ganti = !!e.target.checked; const w = document.getElementById("ks-kb-awal-hasil"); if (w) w.innerHTML = ksKbAwalHasilHtml_(); return; }
  if (id === "ks-kb-awal-tanggal") { ksKbAwalBaca_(); if (KS_KB_AWAL.hasil) { KS_KB_AWAL.hasil = null; const w = document.getElementById("ks-kb-awal-hasil"); if (w) w.innerHTML = '<p class="ks-info" id="ks-kb-awal-basi">Daftar berubah -- tekan Pratinjau lagi.</p>'; } return; }
  if (id === "ks-kb-lunas") {
    KS_KB_LUNAS = !!e.target.checked; ksKbTabelUlang_(); return;
  }
  if (id && id.indexOf("ks-kb-cic-") === 0) ksKbCicKetik_();
  else if (id && id.indexOf("ks-kb-") === 0 && document.getElementById("ks-kb-form")) ksKbFormRingkas_();
}
