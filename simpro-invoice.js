/**
 * ============================================================
 * SIMPRO -- simpro-invoice
 * ============================================================
 * Halaman INVOICE & PIUTANG (invoice.html).
 *
 * Fokusnya: invoice mana yang belum lunas, sudah berapa lama menunggak, dan
 * berapa total piutang yang beredar. SD Invoice sudah punya kolom turunan
 * (Total Tagihan, Sisa Tagihan, Status Pembayaran) yang dihitung pelunasan.gs
 * -- halaman ini TIDAK menghitung ulang, hanya menyajikannya per bucket umur
 * piutang (aging), yang sebelumnya cuma terlihat gabungan di laporan omset.
 *
 * SESI LOGIN DIPAKAI BERSAMA dengan Dashboard, Daftar Order, & Pengiriman
 * (localStorage "db_session").
 *
 * DIMUAT DI : invoice.html
 * URUTAN    : simpro-global.js WAJIB lebih dulu.
 *
 * JANGAN diunggah ke Apps Script. Ini kode BROWSER, bukan server.
 */

const IV_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const IV_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";

let IV_ID_TOKEN = null;

function ivShow(id){
  ["iv-login-box", "iv-loading", "iv-isi"].forEach(function(x){
    const el = document.getElementById(x);
    if(el) el.classList.add("hidden");
  });
  const t = document.getElementById(id);
  if(t) t.classList.remove("hidden");
}

function ivBacaSesi_(){
  try{
    const raw = localStorage.getItem("db_session");
    if(!raw) return null;
    const data = JSON.parse(raw);
    if(!data.exp || data.exp * 1000 <= Date.now()) return null;
    return data.token;
  }catch(e){ return null; }
}

function ivSimpanSesi_(token){
  try{
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    localStorage.setItem("db_session", JSON.stringify({ token: token, exp: payload.exp }));
  }catch(e){}
}

function ivHandleGoogleLogin(response){
  IV_ID_TOKEN = response.credential;
  ivSimpanSesi_(response.credential);
  ivMulai();
}

var IV_KELUAR = false;   // Keluar ditekan: jawaban yang menyusul tidak memuat apa pun tanpa login; kembali false saat masuk lagi
function ivLogout(){
  IV_ID_TOKEN = null; IV_KELUAR = true;
  // Daftar yang masih dimuat tidak dipakai lagi: jawabannya akan membuka halaman yang baru ditinggalkan. Tabel dari data tersimpan milik orang ini
  // juga tidak bertahan: kalau muatan orang berikutnya gagal, yang tampil sebabnya.
  IV_MUAT_PAKAI = ++IV_MUAT_URUT; IV_SNAP_WAKTU = null;
  if(typeof rjdSnapshotBarHapus_ === "function") rjdSnapshotBarHapus_("iv-tabel");
  try{ localStorage.removeItem("db_session"); }catch(e){}
  if(typeof rjdSnapshotBersihkan_ === "function") rjdSnapshotBersihkan_(0);   // v308 (KF-6): snapshot piutang tidak bertahan sesudah logout
  if(typeof google !== "undefined" && google.accounts) google.accounts.id.disableAutoSelect();
  ["iv-nav-logout", "iv-nav-refresh"].forEach(function(id){
    const el = document.getElementById(id);
    if(el) el.classList.add("hidden");
  });
  ivShow("iv-login-box");
}

function ivMulai(){
  // v308 (AUDIT-KEUANGAN K8 KF-5): satpam halaman dipanggil seperti 11 halaman lain -- tanpa ini menu tidak
  // pernah dipasang pada login pertama (rjdTerapkanPeranKeMenu menunggu satpam yang tidak datang) dan
  // staf produksi melihat pesan penolakan mentah, bukan layar "Akses ditolak".
  const jalan = function(){
    ivShow("iv-loading");
    ["iv-nav-logout", "iv-nav-refresh"].forEach(function(id){
      const el = document.getElementById(id);
      if(el) el.classList.remove("hidden");
    });
    window.IV_DAFTAR = null;
    IV_KELUAR = false;
    ivPengirimanBerubah_(); ivTujuanBerubah_(); ivKabarInvoice_("");   // masuk lagi (sesi habis, orang lain): tab yang tertinggal terbuka tidak memakai daftar dan kabar yang lama
    ivMuat();
  };
  if(typeof rjdJagaHalaman === "function") rjdJagaHalaman(IV_ID_TOKEN, IV_API_URL, jalan); else jalan();
}

/* v228 -- SNAPSHOT LOKAL (Tipe B)
   Data terakhir yang berhasil dimuat digambar lebih dulu supaya halaman
   terpakai dalam < 1 detik, lalu diganti diam-diam oleh jawaban server.
   BENDERA di bawah adalah inti keamanannya: snapshot HANYA boleh tampil
   sebelum halaman ini pernah sekali pun menerima data segar. Sesudah itu --
   tombol Refresh, atau muat ulang sesudah menyimpan sesuatu -- menampilkan
   snapshot berarti memperlihatkan keadaan SEBELUM perubahan yang baru saja
   dibuat orang. Itu bukan lambat, itu salah. */
var IV_SUDAH_SEGAR = false;
/* v308 (AUDIT-KEUANGAN K8 KF-2): jaring kedua -- sekali halaman pernah menerima data segar, snapshot
   TIDAK PERNAH boleh tampil lagi di sesi ini, apa pun yang terjadi pada IV_SUDAH_SEGAR. Dulu tiga jalur
   (ubah, batal, bukti potong) mematikan bendera itu dan invoice yang baru dibatalkan muncul kembali
   sebagai aktif dari localStorage. */
var IV_PERNAH_SEGAR = false;
/* v305 (8 Sep 2026, AUDIT-KEUANGAN K2 KP-2) -- KUNCI IDEMPOTEN per pengisian form pembayaran (gs >= @338).
 * Dibuat saat Simpan pertama ditekan, dikirim di payload (kunciKirim), dan BARU diganti sesudah server
 * menjawab sukses. Jaringan putus sesudah server menulis ("Failed to fetch" khas Apps Script) -> staf
 * menekan Simpan lagi -> server mengenali kuncinya di Catatan ("#kirim:...") dan menjawab baris yang
 * sudah ada (sudahTercatat:true), bukan menulis pembayaran kedua. Satu kunci dipakai tunggal & split.
 * 13 Des 2026: kuncinya milik SATU PEMBAYARAN: tujuan + jumlah + tanggal bayar (alokasi = {"INV:...": jumlah, "PO:...": jumlah}). Dulu jawaban untuk
 * INV-A hilang, orangnya memeriksa riwayat lalu mencatat pembayaran berikutnya, dan kunci yang sama membuat server menjawab "sudah tercatat" --
 * pembayaran berikutnya itu tidak pernah ditulis. No. Referensi, metode, catatan, dan potongan TIDAK ikut: yang dilengkapi sesudah jawabannya
 * hilang tetap pembayaran yang sama, jadi tidak tercatat dua kali. jalan217. */
var IV_KUNCI_KIRIM = "", IV_KUNCI_ISI = "";
function ivKunciKirim_(alokasi, tanggal){
  const isi = Object.keys(alokasi).sort().map(function(k){ return k + "=" + alokasi[k]; }).concat(tanggal).join("|");
  if(!IV_KUNCI_KIRIM || IV_KUNCI_ISI !== isi){
    IV_KUNCI_ISI = isi;
    IV_KUNCI_KIRIM = (window.crypto && typeof crypto.randomUUID === "function")
      ? crypto.randomUUID()
      : "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  return IV_KUNCI_KIRIM;
}
/** v305: "jawaban tidak sampai" != "permintaan gagal" (simpro-global.js v219). */
function ivGalatJaringan_(e){
  return (e instanceof TypeError) || /Failed to fetch|NetworkError|Load failed/i.test(String(e && e.message || e));
}
/* v305 (KP-8): kotak No. Referensi untuk pembayaran TUNGGAL. Markup form ada di template Blogger (tidak
 * ditempel tiap rilis), jadi kotaknya disuntik dari sini, sesudah kolom Jumlah. Tanpa kolom ini tiap
 * pembayaran tunggal lahir tanpa penyambung ke rekening koran (pelunasan.js). */
function ivPasangKotakRef_(){
  if(document.getElementById("iv-bayar-ref")) return;
  const jumlah = document.getElementById("iv-bayar-jumlah");
  const wadah = jumlah && jumlah.parentNode;
  if(!wadah || !wadah.parentNode) return;
  const div = document.createElement("div");
  div.className = "iv-biaya-field";
  div.innerHTML = '<label for="iv-bayar-ref">No. referensi transfer</label>' +
    '<input id="iv-bayar-ref" type="text" placeholder="mis. TRF-2609-017 / no. mutasi bank" maxlength="60">';
  wadah.parentNode.insertBefore(div, wadah.nextSibling);
}
/* @KP-9 (AUDIT-KEUANGAN K12): kotak Potongan untuk pembayaran TUNGGAL.
 *
 * Klien memotong biaya transfer dari nominal kiriman: INV-2609.099 bernilai
 * 2.772.000, yang masuk rekening 2.769.500 (BI-FAST Rp 2.500). Sebelum kolom ini
 * tidak ada jalan yang benar -- mengetik nilai invoice membuat buku kas
 * menunjukkan uang yang tidak pernah masuk, mengetik yang benar-benar masuk
 * meninggalkan invoice yang TIDAK PERNAH bisa lunas.
 *
 * Disuntik dari JS, sesudah kotak No. Referensi -- pola yang sama dengan
 * ivPasangKotakRef_ (KP-8) dan alasannya sama: markup form ada di template
 * Blogger yang TIDAK ditempel tiap rilis. Idempoten lewat penjaga id.
 *
 * gs >= versi KP-9 (backend menolak potongan > 25.000, potongan tanpa jenis, dan
 * jenis di luar daftar). Kalau halaman ini hidup LEBIH DULU dari gs-nya, server
 * akan menelan potongannya tanpa galat -- itu sebabnya urutan rilisnya gs dulu.
 */
var IV_JENIS_POTONGAN = ["Biaya transfer bank", "Pembulatan", "Ongkir dipotong klien", "Kurang terima barang", "Denda/penalti klien"];
var IV_POTONGAN_MAKS = 25000;
/* 26 Nov 2026 (Femri, PT MAS / MANSL 288; butuh gs >= rilis ongkir): klien MEMOTONG ongkos kirim dari transfer -- beban
 * RJD (733 Biaya Ekspedisi), bukan biaya bank. Plafon 25.000 TIDAK berlaku untuk jenis ini; penggantinya (sama dengan server,
 * input-pembayaran.js): hanya ke INVOICE, <= IV_ONGKIR_PERSEN_MAKS % nilai transfer invoicenya, <= sisa (server). Satu
 * pemeriksa untuk mode tunggal & split: ivPotonganSalah_. Server tetap penjaga terakhir. */
var IV_JENIS_ONGKIR = "Ongkir dipotong klien";
var IV_ONGKIR_PERSEN_MAKS = 10;
/* 27 Nov 2026 (Femri, INV-2611.129; butuh gs >= @479): klien menerima LEBIH SEDIKIT dari yang ditagih (1.578 dikirim, 1.576 diterima)
 * dan memotong nilainya dari transfer. Server: 404 Potongan Penjualan (mengurangi omset), bukan beban; pagarnya sama dengan ongkir --
 * invoice saja, <= IV_KURANG_TERIMA_PERSEN_MAKS % nilai invoice, <= sisa. IV_JENIS_BESAR = jenis tanpa plafon 25.000, masing-masing
 * dengan persennya (sama dengan JENIS_POTONGAN_BESAR di pelunasan.js). */
var IV_JENIS_KURANG_TERIMA = "Kurang terima barang";
var IV_KURANG_TERIMA_PERSEN_MAKS = 10;
var IV_JENIS_BESAR = {};
IV_JENIS_BESAR[IV_JENIS_ONGKIR] = IV_ONGKIR_PERSEN_MAKS;
IV_JENIS_BESAR[IV_JENIS_KURANG_TERIMA] = IV_KURANG_TERIMA_PERSEN_MAKS;
/* 1 Des 2026 (Femri, INV-2611.129 58.386.000 dibayar 56.885.000: ongkir 1.277.000 + kurang terima 74.000 + DENDA 150.000 karena
 * kiriman kurang 2 pcs; butuh gs >= @489): klien mengenakan denda/penalti dan memotongnya dari transfer. Server: akun BARU 792 Biaya
 * Denda dan Penalti Klien -- beban, TIDAK mengurangi omset (barangnya terkirim & ditagih; yang kurang punya jenisnya sendiri).
 * Pagarnya sama dengan dua jenis besar lain: invoice saja, <= IV_DENDA_PERSEN_MAKS % nilai invoice, <= sisa (server). */
var IV_JENIS_DENDA = "Denda/penalti klien";
var IV_DENDA_PERSEN_MAKS = 10;
IV_JENIS_BESAR[IV_JENIS_DENDA] = IV_DENDA_PERSEN_MAKS;

/* v438 (26 Nov 2026, laporan Femri, INV-2610.120): ringkasan potongan menyebut JUMLAH, jadi
 * mengubah jumlah harus menyegarkannya juga. Sebelumnya hanya kotak potongan, jenis, dan
 * pergantian tujuan yang memicunya: potongan diketik DULU lalu jumlah diubah = ringkasan
 * memakai jumlah LAMA ("Dibayar Rp 30.000 + potongan Rp 1 = menutup Rp 30.001" untuk
 * jumlah 50.334.000), sementara yang dikirim jumlah baru -- layar dan payload tidak sepakat.
 * Kotak Jumlah ada di template Blogger tanpa oninput, jadi pendengarnya dipasang dari sini
 * (tanpa tempel template). addEventListener, bukan .oninput, supaya tidak menimpa handler
 * lain; penanda dataset supaya tidak menumpuk walau fungsi ini dipanggil tiap tab Bayar
 * dibuka. Dipanggil SEBELUM penjaga id di bawah: urutan pemasangan tidak bergantung pada
 * apakah kotak potongan sudah ada. jalan104 blok I. */
function ivSambungJumlahPotongan_(){
  const jumlah = document.getElementById("iv-bayar-jumlah");
  if(!jumlah || jumlah.dataset.dengarPotongan) return;
  jumlah.dataset.dengarPotongan = "1";
  jumlah.addEventListener("input", function(){ ivPotonganUbah_(); });
}

function ivPasangKotakPotongan_(){
  ivSambungJumlahPotongan_();
  if(document.getElementById("iv-bayar-potongan")) return;
  const jumlah = document.getElementById("iv-bayar-jumlah");
  // v449 (Femri 28 Nov 2026: "bagaimana solusi agar lebih rapi bagian form potongan"): BLOK SELEBAR FORM tepat sesudah grid isian,
  // bukan sel grid. Dulu kotak ini satu sel .iv-biaya-grid (~1/6 lebar form) yang menampung kotak jumlah, dropdown jenis, baris jenis
  // tambahan, qty x harga dan ringkasan BERTUMPUK -- kolomnya memanjang ~950 px sementara sel lain setinggi satu kotak. Sekarang tiap
  // jenis potongan satu BARIS berkolom sama (jumlah | jenis | qty x harga kurang terima | hapus), ringkasan satu pita selebar blok
  // tepat di atas tombol Catat. Id & perilakunya TIDAK berubah (ivPotonganUbah_, payload, IV_POT_LAIN), dan urutan pemasangan dengan
  // kotak ref (KP-8, tetap sel grid) tidak lagi penting.
  const grid = jumlah && jumlah.closest ? jumlah.closest(".iv-biaya-grid") : null;
  if(!grid || !grid.parentNode) return;
  const div = document.createElement("div");
  div.id = "iv-bayar-potongan-blok"; div.className = "iv-pot-blok";
  div.innerHTML =
    '<div class="iv-pot-kepala"><span class="iv-pot-judul">Potongan dari klien</span>' +
      '<span class="iv-pot-sub">opsional &middot; biaya transfer / ongkir / kurang terima barang / denda</span></div>' +
    '<div class="iv-pot-baris iv-pot-baris-utama">' +
      '<div class="iv-pot-sel"><label for="iv-bayar-potongan">Jumlah (Rp)</label>' +
        '<input id="iv-bayar-potongan" class="iv-pot-angka" type="number" min="0" step="1" value="0" oninput="ivPotonganUbah_()"/></div>' +
      '<div id="iv-bayar-jenispotongan-wrap" class="iv-pot-sel" style="display:none">' +
        '<label for="iv-bayar-jenispotongan">Jenis potongan</label>' +
        '<select id="iv-bayar-jenispotongan" onchange="ivPotonganUbah_()">' +
          '<option value="">-- pilih --</option>' +
          IV_JENIS_POTONGAN.map(function(j){
            return '<option value="' + rjdEscapeHtml_(j) + '">' + rjdEscapeHtml_(j) + '</option>';
          }).join("") +
        '</select></div>' +
      ivPotKtHtml_("iv-bayar-kt", "", "") +
    '</div>' +
    '<div id="iv-bayar-potongan-lain"></div>' +
    '<button id="iv-bayar-potongan-tambah" type="button" class="iv-pot-tambah" style="display:none"' +
      ' onclick="ivPotLainTambah_(\'tunggal\')">+ Jenis potongan lain</button>' +
    '<div id="iv-bayar-potongan-ringkas" class="iv-bayar-info-kecil iv-pot-ringkas"></div>';
  grid.parentNode.insertBefore(div, grid.nextSibling);
  ivPotonganUbah_();
}

/** @KP-9: dropdown jenis hanya muncul saat potongan > 0, dan ringkasan HIDUP
 *  di bawah kotaknya -- staf harus melihat "menutup berapa" SEBELUM menekan
 *  Simpan, bukan menebaknya dari dua angka terpisah. */
function ivPotonganUbah_(){
  const elPot = document.getElementById("iv-bayar-potongan");
  const wrap = document.getElementById("iv-bayar-jenispotongan-wrap");
  const ringkas = document.getElementById("iv-bayar-potongan-ringkas");
  if(!elPot) return;
  const pot1 = Math.round(Number(elPot.value) || 0);
  if(wrap) wrap.style.display = pot1 > 0 ? "" : "none";
  const jenis = ((document.getElementById("iv-bayar-jenispotongan") || {}).value || "").trim();
  // 27 Nov 2026: bantu hitung kurang terima di baris pertama, tombol jenis tambahan, dan daftar jenis tambahan (dropdown-nya
  // menonaktifkan jenis yang sudah dipakai baris pertama -- digambar ulang HANYA kalau jenis itu berubah, supaya kotak jumlah
  // jenis tambahan yang sedang diketik tidak kehilangan fokus).
  const kt = document.getElementById("iv-bayar-kt");
  if(kt) kt.style.display = (pot1 > 0 && jenis === IV_JENIS_KURANG_TERIMA) ? "" : "none";
  if(window.IV_POT_JENIS1 !== jenis){ window.IV_POT_JENIS1 = jenis; ivRenderPotLainTunggal_(); }
  ivPotTombolTambah_("tunggal", document.getElementById("iv-bayar-potongan-tambah"));
  if(!ringkas) return;

  const bagian = ivPotBagian_("tunggal").filter(function(b){ return b.jumlah !== 0; });
  const pot = bagian.reduce(function(s, b){ return s + b.jumlah; }, 0);
  const salah = ivRinciSalah_(bagian, window.IV_MODE_BAYAR || "invoice", ivNilaiTujuanTerpilih_(), {});
  if(salah){
    ringkas.innerHTML = '<span class="iv-bayar-galat">' + rjdEscapeHtml_(salah) + '</span>';
    return;
  }
  const dibayar = Math.round(Number((document.getElementById("iv-bayar-jumlah") || {}).value) || 0);
  if(!pot){ ringkas.innerHTML = ""; return; }
  const menutup = dibayar + pot;
  // Sisa dihitung dari tujuan yang SEDANG dipilih, bukan dari angka yang diketik
  // -- kalau tujuannya belum dipilih, kalimatnya berhenti di "menutup", bukan
  // menebak sisa yang tidak diketahuinya.
  const sisaKini = ivSisaTujuanTerpilih_();
  const ada = function(j){ return bagian.some(function(b){ return b.jenis === j && b.jumlah > 0; }); };
  ringkas.innerHTML = 'Dibayar <b>' + formatRupiah(dibayar) + '</b> + potongan <b>' +
    formatRupiah(pot) + '</b> = menutup <b>' + formatRupiah(menutup) + '</b>' +
    (sisaKini === null ? "" : ' &#8594; sisa <b>' + formatRupiah(Math.max(0, sisaKini - menutup)) + '</b>') +
    (bagian.length > 1 ? '<br>Rincian potongan: ' + ivPotRincianTeks_(bagian) : '') +
    (ada(IV_JENIS_ONGKIR) ? '<br>Ongkir dibukukan sebagai beban ongkir (733), bukan biaya bank. Buku kas tetap mencatat jumlah dibayar saja.' : '') +
    (ada(IV_JENIS_KURANG_TERIMA) ? '<br>Kurang terima barang dibukukan sebagai potongan penjualan (404): mengurangi omset, bukan beban. Invoice yang dipegang klien tidak berubah.' : '') +
    (ada(IV_JENIS_DENDA) ? '<br>Denda/penalti klien dibukukan sebagai beban denda (792): tidak mengurangi omset. Buku kas tetap mencatat jumlah dibayar saja.' : '');
}

/** 26 Nov 2026: SATU pemeriksa potongan untuk mode tunggal, split, dan tombol Simpan -- pesan "" = boleh.
 *  nilai = nilai transfer invoice tujuan (null = tidak diketahui; pagar 10% lalu diserahkan ke server). */
function ivPotonganSalah_(pot, jenis, mode, nilai){
  if(pot < 0) return "Potongan tidak boleh negatif.";
  const persen = IV_JENIS_BESAR[jenis];
  if(persen !== undefined){
    if(mode !== "invoice") return "Potongan '" + jenis + "' hanya untuk pelunasan invoice, bukan uang muka order.";
    if(nilai !== null && nilai !== undefined){
      const batas = Math.floor(Number(nilai) * persen) / 100;
      const ongkir = jenis === IV_JENIS_ONGKIR;
      if(pot > batas) return "Potongan " + (ongkir ? "ongkir " : "'" + jenis + "' ") + formatRupiah(pot) + " melebihi " + persen +
        "% nilai invoice (maks " + formatRupiah(batas) + "). Kalau memang sebesar itu, " + (ongkir ? "itu bukan ongkir lagi" : jenis === IV_JENIS_DENDA ? "itu bukan denda kecil lagi" : "itu bukan selisih kecil lagi") +
        ": pakai koreksi invoice.";
    }
    return "";
  }
  if(pot > IV_POTONGAN_MAKS) return "Potongan di atas " + formatRupiah(IV_POTONGAN_MAKS) +
    " bukan biaya transfer. Pakai koreksi invoice / nota kredit, bukan potongan pembayaran. Kalau klien memotong ongkos kirim, pilih jenis '" +
    IV_JENIS_ONGKIR + "'; kalau barang yang diterima klien kurang, pilih '" + IV_JENIS_KURANG_TERIMA +
    "'; kalau klien mengenakan denda atau penalti, pilih '" + IV_JENIS_DENDA + "'.";
  return "";
}

/** 27 Nov 2026: pemeriksa SEMUA bagian potongan satu tujuan (sama dengan potonganAlokasi_ di server, kecuali pagar sisa yang
 *  diserahkan ke server): jenis besar diperiksa satu per satu dengan persennya, jenis kecil DIJUMLAHKAN lalu kena plafon 25.000,
 *  jenis tidak boleh dua kali, qty kurang terima bilangan bulat. opsi.wajibJenis: tombol Simpan menuntut jenis tiap bagian;
 *  ringkasan tidak (baris pertama tanpa jenis tetap menampilkan "menutup", sama seperti sebelum fitur ini). "" = boleh. */
function ivRinciSalah_(bagian, mode, nilai, opsi){
  opsi = opsi || {};
  const dipakai = {};
  let kecil = 0;
  for(let i = 0; i < bagian.length; i++){
    const b = bagian[i], j = Number(b.jumlah) || 0;
    if(j < 0) return "Potongan tidak boleh negatif.";
    if(!j) continue;
    if(!b.jenis){ if(opsi.wajibJenis) return "Pilih jenis untuk potongan " + formatRupiah(j) + "."; kecil += j; continue; }
    if(dipakai[b.jenis]) return "Jenis potongan '" + b.jenis + "' dipilih dua kali. Gabungkan jadi satu jumlah.";
    dipakai[b.jenis] = true;
    if(IV_JENIS_BESAR[b.jenis] !== undefined){ const m = ivPotonganSalah_(j, b.jenis, mode, nilai); if(m) return m; }
    else kecil += j;
    if(b.jenis === IV_JENIS_KURANG_TERIMA && String(b.qty || "").trim() !== ""){
      const q = Number(b.qty);
      if(!(q > 0) || Math.floor(q) !== q) return "Qty kurang terima harus bilangan bulat pcs (mis. 2).";
    }
  }
  if(kecil > IV_POTONGAN_MAKS) return ivPotonganSalah_(kecil, "", mode, nilai);
  return "";
}

/* 27 Nov 2026: BEBERAPA jenis potongan per tujuan. Baris pertama tetap kotak lama (tunggal: #iv-bayar-potongan +
 * #iv-bayar-jenispotongan; split: kotak .iv-split-pot + dropdown jenis split), jadi pembayaran SATU jenis mengirim payload yang
 * sama persis dengan sebelumnya. Jenis tambahan per tujuan ada di IV_POT_LAIN[kunci] -- kunci "tunggal" atau kunci split
 * "INV:<id>" -- dan kalau ada isinya, payload membawa potonganRinci (server potonganAlokasi_). Kurang terima punya bantu hitung
 * qty x harga per pcs: jumlahnya hanya ditimpa kalau kotaknya kosong atau masih berisi hasil hitungan sebelumnya (data-otomatis),
 * jadi angka yang diketik dari bukti transfer tidak pernah ditimpa diam-diam. */
window.IV_POT_LAIN = window.IV_POT_LAIN || {};
function ivPotLain_(kunci){
  if(!window.IV_POT_LAIN) window.IV_POT_LAIN = {};
  if(!window.IV_POT_LAIN[kunci]) window.IV_POT_LAIN[kunci] = [];
  return window.IV_POT_LAIN[kunci];
}
function ivPotJenisUtama_(kunci){
  const el = document.getElementById(kunci === "tunggal" ? "iv-bayar-jenispotongan" : "iv-split-jenispotongan");
  return ((el || {}).value || "").trim();
}
function ivPotJumlahUtama_(kunci){
  if(kunci === "tunggal") return Math.round(Number((document.getElementById("iv-bayar-potongan") || {}).value) || 0);
  return Math.round(Number((window.IV_POTONGAN || {})[kunci]) || 0);
}
/** Semua bagian potongan satu tujuan: baris pertama (kalau > 0) lalu jenis tambahan. {jenis, jumlah, qty}. */
function ivPotBagian_(kunci){
  const out = [], u = ivPotJumlahUtama_(kunci), j1 = ivPotJenisUtama_(kunci);
  if(u) out.push({ jenis: j1, jumlah: u,
    qty: (kunci === "tunggal" && j1 === IV_JENIS_KURANG_TERIMA) ? ((document.getElementById("iv-bayar-ktqty") || {}).value || "") : "" });
  ivPotLain_(kunci).forEach(function(x){
    out.push({ jenis: x.jenis || "", jumlah: Math.round(Number(x.jumlah) || 0), qty: x.jenis === IV_JENIS_KURANG_TERIMA ? (x.qty || "") : "" });
  });
  return out;
}
function ivPotRincianTeks_(bagian){
  return bagian.filter(function(b){ return b.jumlah; }).map(function(b){
    return rjdEscapeHtml_(b.jenis || "(tanpa jenis)") + ' ' + formatRupiah(b.jumlah) +
      (b.jenis === IV_JENIS_KURANG_TERIMA && b.qty ? ' (' + rjdEscapeHtml_(String(b.qty)) + ' pcs)' : '');
  }).join(" + ");
}
/** Isian payload satu alokasi dari bagian-bagiannya. Tanpa jenis tambahan = bentuk LAMA persis. */
function ivPotPayload_(kunci, a){
  const lain = ivPotLain_(kunci).filter(function(x){ return Math.round(Number(x.jumlah) || 0) > 0; });
  const bagian = ivPotBagian_(kunci).filter(function(b){ return b.jumlah > 0; });
  const kt = bagian.filter(function(b){ return b.jenis === IV_JENIS_KURANG_TERIMA && String(b.qty || "").trim() !== ""; })[0];
  if(kt) a.kurangTerimaQty = Number(kt.qty);
  if(!lain.length) return a;
  a.potonganRinci = bagian.map(function(b){ return { jenis: b.jenis, jumlah: b.jumlah }; });
  a.potongan = bagian.reduce(function(s, b){ return s + b.jumlah; }, 0);
  a.jenisPotongan = "";
  return a;
}
function ivPotKtHtml_(id, qty, harga, kunci, i){
  const lain = kunci !== undefined;
  const h = function(medan){ return lain ? ' oninput="ivPotLainUbah_(\'' + ivAttr_(kunci) + '\', ' + i + ', \'' + medan + '\', this)"' : ' oninput="ivPotKtTunggal_()"'; };
  return '<div' + (id ? ' id="' + id + '"' : '') + ' class="iv-pot-kt"' + (lain ? '' : ' style="display:none"') + '>' +
    '<label>Qty kurang diterima (pcs)<input' + (lain ? '' : ' id="iv-bayar-ktqty"') + ' class="iv-pot-angka iv-pot-ktqty" type="number" min="1" step="1"' +
      ' placeholder="pcs" value="' + rjdEscapeHtml_(String(qty || "")) + '"' + h("qty") + '/></label>' +
    '<span class="iv-pot-x" aria-hidden="true">&#215;</span>' +
    '<label>Harga per pcs<input' + (lain ? '' : ' id="iv-bayar-ktharga"') + ' class="iv-pot-angka iv-pot-ktharga" type="number" min="0" step="1"' +
      ' placeholder="opsional" value="' + rjdEscapeHtml_(String(harga || "")) + '"' + h("harga") + '/></label>' +
  '</div>';
}
/** qty x harga, atau 0 kalau salah satunya kosong. */
function ivKtHitung_(qty, harga){
  const q = Number(qty) || 0, h = Number(harga) || 0;
  return q > 0 && h > 0 ? Math.round(q * h) : 0;
}
/** Bantu hitung: timpa kotak jumlah hanya kalau kosong/0 atau masih berisi hasil hitungan sebelumnya. */
function ivKtIsi_(kotak, hasil){
  if(!kotak || !(hasil > 0)) return false;
  const v = String(kotak.value || "").trim();
  if(v && Number(v) !== 0 && kotak.dataset.otomatis !== v) return false;
  kotak.value = String(hasil); kotak.dataset.otomatis = String(hasil);
  return true;
}
function ivPotKtTunggal_(){
  ivKtIsi_(document.getElementById("iv-bayar-potongan"),
    ivKtHitung_((document.getElementById("iv-bayar-ktqty") || {}).value, (document.getElementById("iv-bayar-ktharga") || {}).value));
  ivPotonganUbah_();
}
function ivPotHtmlLain_(kunci){
  const lain = ivPotLain_(kunci), utama = ivPotJumlahUtama_(kunci) ? ivPotJenisUtama_(kunci) : "";
  return lain.map(function(x, i){
    const dipakai = [utama].concat(lain.filter(function(y, k){ return k !== i; }).map(function(y){ return y.jenis; }));
    const arg = "'" + ivAttr_(kunci) + "', " + i;
    return '<div class="iv-pot-baris">' +
      '<input class="iv-pot-angka iv-pot-jumlah" type="number" min="0" step="1" placeholder="jumlah" aria-label="Jumlah potongan tambahan"' +
        ' value="' + rjdEscapeHtml_(String(x.jumlah || "")) + '"' + (x.otomatis ? ' data-otomatis="' + rjdEscapeHtml_(String(x.otomatis)) + '"' : '') +
        ' oninput="ivPotLainUbah_(' + arg + ', \'jumlah\', this)"/>' +
      '<select class="iv-pot-jenis" aria-label="Jenis potongan tambahan" onchange="ivPotLainUbah_(' + arg + ', \'jenis\', this)">' +
        '<option value="">-- pilih jenis --</option>' +
        IV_JENIS_POTONGAN.map(function(j){
          return '<option value="' + rjdEscapeHtml_(j) + '"' + (j === x.jenis ? ' selected' : '') +
            (j !== x.jenis && dipakai.indexOf(j) !== -1 ? ' disabled' : '') + '>' + rjdEscapeHtml_(j) + '</option>';
        }).join("") +
      '</select>' +
      (x.jenis === IV_JENIS_KURANG_TERIMA ? ivPotKtHtml_("", x.qty, x.harga, kunci, i) : '') +
      '<button type="button" class="iv-pot-hapus" onclick="ivPotLainHapus_(' + arg + ')">Hapus</button>' +
    '</div>';
  }).join("");
}
/** Tombol "+ Jenis potongan lain": hanya kalau baris pertama sudah berjumlah DAN berjenis, dan masih ada jenis yang belum dipakai. */
function ivPotTombolTambah_(kunci, tombol){
  if(!tombol) return;
  const boleh = ivPotJumlahUtama_(kunci) > 0 && !!ivPotJenisUtama_(kunci) && (1 + ivPotLain_(kunci).length) < IV_JENIS_POTONGAN.length;
  tombol.style.display = boleh ? "" : "none";
}
function ivRenderPotLainTunggal_(){
  const w = document.getElementById("iv-bayar-potongan-lain");
  if(w) w.innerHTML = ivPotHtmlLain_("tunggal");
}
/** Perubahan bentuk (tambah/hapus/ganti jenis) menggambar ulang; ketikan angka TIDAK (fokus tetap di kotaknya). */
function ivPotSegarkan_(kunci, bentuk){
  if(kunci === "tunggal"){ if(bentuk) ivRenderPotLainTunggal_(); ivPotonganUbah_(); return; }
  if(bentuk) ivRenderSplit();
}
function ivPotLainTambah_(kunci){
  ivPotLain_(kunci).push({ jenis: "", jumlah: "", qty: "", harga: "", otomatis: "" });
  ivPotSegarkan_(kunci, true);
  const sel = document.querySelectorAll(kunci === "tunggal" ? "#iv-bayar-potongan-lain .iv-pot-jenis" : ".iv-split-potlain .iv-pot-jenis");
  const cocok = [].filter.call(sel, function(s){ const w = s.closest(".iv-split-potlain"); return kunci === "tunggal" || (w && w.dataset.kunci === kunci); });
  if(cocok.length) cocok[cocok.length - 1].focus();
}
function ivPotLainHapus_(kunci, i){
  ivPotLain_(kunci).splice(i, 1);
  ivPotSegarkan_(kunci, true);
}
function ivPotLainUbah_(kunci, i, medan, el){
  const x = ivPotLain_(kunci)[i];
  if(!x || !el) return;
  if(medan === "jenis"){
    x.jenis = el.value;
    if(x.jenis !== IV_JENIS_KURANG_TERIMA){ x.qty = ""; x.harga = ""; }
    ivPotSegarkan_(kunci, true);
    return;
  }
  if(medan === "jumlah"){ x.jumlah = el.value; if(el.dataset.otomatis !== el.value){ el.dataset.otomatis = ""; x.otomatis = ""; } }
  if(medan === "qty" || medan === "harga"){
    x[medan] = el.value;
    const baris = el.closest(".iv-pot-baris"), kotak = baris && baris.querySelector(".iv-pot-jumlah");
    if(ivKtIsi_(kotak, ivKtHitung_(x.qty, x.harga))){ x.jumlah = kotak.value; x.otomatis = kotak.value; }
  }
  ivPotSegarkan_(kunci, false);
}

/** Nilai transfer invoice tujuan yang sedang dipilih (mode invoice), atau null -- "tidak tahu", bukan nol. */
function ivNilaiTujuanTerpilih_(){
  const pilih = window.IV_PILIH_BAYAR;
  if(!pilih || !window.IV_TUJUAN || (window.IV_MODE_BAYAR || "invoice") !== "invoice") return null;
  const v = (window.IV_TUJUAN.invoice || []).filter(function(x){ return x.id === pilih; })[0];
  return v && v.nilaiTransfer !== undefined ? (Number(v.nilaiTransfer) || 0) : null;
}

/** @KP-9: sisa tagihan tujuan yang sedang dipilih, atau null kalau tidak bisa
 *  dinilai (tujuan belum dipilih / daftar tujuan belum dimuat). null berarti
 *  "tidak tahu", BUKAN nol -- ringkasan yang menampilkan "sisa Rp 0" padahal
 *  tujuannya belum dipilih adalah ringkasan yang berbohong. */
function ivSisaTujuanTerpilih_(){
  const pilih = window.IV_PILIH_BAYAR;
  if(!pilih || !window.IV_TUJUAN) return null;
  const mode = window.IV_MODE_BAYAR || "invoice";
  if(mode === "invoice"){
    const v = (window.IV_TUJUAN.invoice || []).filter(function(x){ return x.id === pilih; })[0];
    return v ? (Number(v.sisa) || 0) : null;
  }
  const v = (window.IV_TUJUAN.order || []).filter(function(x){ return x.idPurchaseOrder === pilih; })[0];
  return v ? (Number(v.kurangDP) || 0) : null;
}

var IV_SNAP_WAKTU = null;   // v243: jam snapshot yang sedang TAMPIL; null = yang tampil data segar

// v492: baris masuk beranimasi HANYA pada render pertama tiap pemuatan data (bukan tiap ketukan di kotak cari / ganti filter).
/* v494 -- ANIMASI MASUK seluruh isi halaman (perintah Femri 8 Des 2026; mekanisme di simpro-global.css blok v493). Dipanggil pemuat data
 * pada saat yang SAMA dengan penanda baris masuk v492 -- render pertama tiap pemuatan, bukan tiap ketukan di kotak cari. Baris tabel TIDAK
 * ada di peta: ia sudah beranimasi lewat kelas rjd-baris-masuk. Pemuatan PERTAMA ikut memasukkan bilah alat dan deret tab; Refresh hanya isinya. */
var IV_MASUK_PERTAMA = true;
function ivMasuk_() {
  if (typeof rjdMasuk_ !== "function") return;
  var a = document.getElementById("iv-isi"); if (!a) return;
  // Tabel #iv-tabel saja: daftar juga dimuat ulang di latar sesudah menyimpan, dan tabel draf yang sedang diisi tidak boleh ikut bergerak.
  rjdMasuk_(a, { kartu: "#iv-ringkas > .iv-kartu", blok: (IV_MASUK_PERTAMA ? ".iv-tabs, .iv-alat, " : "") + "#iv-tabel .iv-jumlah, #iv-tabel .iv-tabelwrap" }); IV_MASUK_PERTAMA = false;
}
/* pindah tab: isi tab yang DIBUKA masuk. Hanya kalau tabnya memang berganti. */
function ivMasukTab_(tab) {
  if (typeof rjdMasuk_ !== "function") return;
  var p = document.getElementById("iv-panel-" + tab); if (!p) return;
  rjdMasuk_(p, { kartu: "#iv-ringkas > .iv-kartu", blok: ".iv-alat, .iv-jumlah, .iv-tabelwrap, .iv-buat-card", baris: ".iv-tabelwrap > table > tbody > tr" });
}
var IV_BARIS_MASUK = false;
/* 13 Des 2026 -- DAFTAR SESUDAH MENYIMPAN. Dulu jalur simpan hanya mengosongkan IV_DAFTAR "supaya dimuat ulang", dan tidak ada yang
 * memuatnya: tab Daftar menampilkan tabel lama tanpa invoice barunya, lalu "Tidak ada invoice yang cocok" begitu orang mengetik, sampai
 * Refresh ditekan. Sejak itu:
 *   - menyimpan (atau MUNGKIN menyimpan) memanggil ivDaftarBerubah_(), yang memuat daftarnya saat itu juga, di tab mana pun orangnya;
 *   - IV_DAFTAR yang bukan larik = BELUM ADA, bukan daftar kosong: ivRender mengatakannya (ivBelumAdaHtml_), tidak menyaringnya;
 *   - jawaban yang diminta SEBELUM menyimpan, atau lebih tua daripada yang sudah tampil, tidak dipakai; sebab gagal hanya ditulis permintaan
 *     TERAKHIR. Bukan "hanya yang terakhir yang dipakai": jawaban sebelumnya tetap sah selama yang terakhir belum tiba. jalan215. */
var IV_MUAT_URUT = 0;     // nomor permintaan daftar yang terakhir (Keluar juga menaikkannya)
var IV_MUAT_PAKAI = 0;    // jawaban bernomor di bawah ini kedaluwarsa
var IV_MUAT_GALAT = "";   // sebab muatan terakhir gagal; "" = sedang dimuat
function ivDaftarBerubah_(){
  IV_MUAT_PAKAI = IV_MUAT_URUT + 1;
  window.IV_DAFTAR = null;
  // Snapshot = keadaan SEBELUM menyimpan: tidak boleh tampil lagi, juga tidak sebagai pengganti kalau muatan ini gagal.
  IV_PERNAH_SEGAR = true; IV_SNAP_WAKTU = null;
  if(typeof rjdSnapshotBarHapus_ === "function") rjdSnapshotBarHapus_("iv-tabel");
  if(!IV_ID_TOKEN) return;   // Keluar ditekan selagi menyimpan: daftarnya dimuat saat masuk lagi
  ivMuat();
  ivRender();
}
function ivBelumAdaHtml_(){
  if(!IV_MUAT_GALAT) return '<p class="iv-buat-info">Memuat ulang daftar invoice...</p>';
  return '<p style="font-size:12.5px;color:var(--thread)">' + rjdEscapeHtml_(IV_MUAT_GALAT) +
    (document.querySelector("#iv-ringkas .iv-kartu") ? '<br/>Angka ringkasan di atas belum diperbarui.' : '') + '</p>' +
    '<button type="button" class="rjd-btn" onclick="ivRefresh()">Coba lagi</button>';
}
function ivMuatGagal_(urut, sebab){
  if(urut !== IV_MUAT_URUT) return;
  ivShow("iv-isi");
  IV_MUAT_GALAT = sebab;
  if(ivGagalDenganSnapshot_()) return;
  document.getElementById("iv-tabel").innerHTML = ivBelumAdaHtml_();
}
function ivMuat(){
  var masuk = true;
  if(window.IV_DAFTAR && IV_SUDAH_SEGAR){ IV_BARIS_MASUK = masuk; ivRender(); if (masuk) ivMasuk_(); masuk = false; return; }
  if(!IV_SUDAH_SEGAR && !IV_PERNAH_SEGAR && typeof rjdSnapshotBaca_ === "function"){   // v308 (KF-2)
    const snap = rjdSnapshotBaca_("invoice_daftar", 3 * 24 * 60);
    if(snap && snap.data && Array.isArray(snap.data.daftar)){
      window.IV_DAFTAR = snap.data.daftar;
      window.IV_RINGKASAN = snap.data.ringkasan || {};
      ivShow("iv-isi");
      IV_BARIS_MASUK = masuk; ivRender(); if (masuk) ivMasuk_(); masuk = false;
      if(typeof rjdSnapshotBar_ === "function") rjdSnapshotBar_("iv-tabel", snap.waktu);
      IV_SNAP_WAKTU = snap.waktu;
    }
  }
  const urut = ++IV_MUAT_URUT;
  IV_MUAT_GALAT = "";
  fetch(IV_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: IV_ID_TOKEN, action: "getDaftarInvoice" })
  })
  .then(function(r){ return r.json(); })
  .then(function(d){
    if(!d || !d.success){ ivMuatGagal_(urut, (d && d.error) || "Gagal memuat data."); return; }
    if(urut < IV_MUAT_PAKAI) return;
    IV_MUAT_PAKAI = urut;
    ivShow("iv-isi");
    window.IV_DAFTAR = d.daftar || [];
    window.IV_RINGKASAN = d.ringkasan || {};
    IV_SUDAH_SEGAR = true;
    IV_PERNAH_SEGAR = true;   // v308 (KF-2)
    IV_SNAP_WAKTU = null;
    if(typeof rjdSnapshotSimpan_ === "function")
      rjdSnapshotSimpan_("invoice_daftar", { daftar: window.IV_DAFTAR, ringkasan: window.IV_RINGKASAN });
    IV_BARIS_MASUK = masuk; ivRender(); if (masuk) ivMasuk_(); masuk = false;
    if(typeof rjdSnapshotBarHapus_ === "function") rjdSnapshotBarHapus_("iv-tabel");
  })
  .catch(function(){ ivMuatGagal_(urut, "Gagal menghubungi server."); });
}

/* v243: jalur GAGAL saat yang sedang tampil adalah SNAPSHOT. Pola Dashboard
   v229: jangan timpa tabel tersimpan dengan layar galat -- itu membuang data
   yang masih berguna -- dan jangan biarkan bilah "memperbarui dari server..."
   menetap, karena itu menyiratkan sesuatu masih berjalan padahal sudah
   menyerah. Ganti bilahnya dengan versi gagal yang menyebut jam snapshot-nya.
   Bilah adalah SAUDARA #iv-tabel (v229), jadi ia bertahan walau innerHTML tabel
   ditulis ulang -- itulah kenapa dulu ia menetap dengan kalimat yang salah.
   Ditemukan jalan27 (v230), tertimbun 23 merah palsu sampai 2 Sep 2026.
   @return {boolean} true = sudah ditangani di sini, pemanggil harus berhenti. */
function ivGagalDenganSnapshot_(){
  if(!IV_SNAP_WAKTU || typeof rjdSnapshotBarGagal_ !== "function") return false;
  rjdSnapshotBarGagal_("iv-tabel", IV_SNAP_WAKTU);
  return true;
}

function ivRefresh(){
  const ikon = document.getElementById("iv-refresh-icon");
  if(ikon) ikon.classList.add("spinning");
  window.IV_DAFTAR = null;
  ivPengirimanBerubah_(); ivTujuanBerubah_();   // dulu hanya tab Daftar yang segar: tab Buat Invoice dan Pembayaran tetap memakai daftar lama
  ivShow("iv-loading");
  ivMuat();
  setTimeout(function(){ if(ikon) ikon.classList.remove("spinning"); }, 1200);
}

function ivFormatRupiah_(n){
  return "Rp " + Math.round(Number(n) || 0).toLocaleString("id-ID");
}

/* v440 (26 Nov 2026, Femri): "Sembunyikan yang dibatalkan" di Daftar Invoice. Invoice batal TETAP ada di sheet -- ia dokumen
 * bernomor: menghapus barisnya mengunci pengirimannya (detail invoice tanpa kepala batal = "sudah ditagih"), bisa memakai ulang
 * nomornya (generateIdInvoiceBaru_ = terbesar + 1), dan menggeser jurnal bulan terbitnya. Yang disembunyikan hanya BARISNYA di
 * tampilan. "Belum lunas", "Lunas" dan filter umur sudah tidak memuat yang batal (lunas = batal || ...; v281), jadi centang ini
 * hanya TAMPAK di "Semua invoice" -- di tampilan lain ia tidak mengubah apa pun. "Dibatalkan" tetap menampilkan semuanya.
 * Bawaan: tersembunyi. Pilihan diingat per penampil (localStorage); penyimpanan yang ditolak (mode privat) = bawaan, pilihan
 * tetap berlaku selama halaman terbuka lewat IV_SEMBUNYI_BATAL. jalan159. */
var IV_KUNCI_SEMBUNYI_BATAL = "iv_sembunyi_batal";
function ivSembunyiBatal_(){
  if(typeof window.IV_SEMBUNYI_BATAL === "boolean") return window.IV_SEMBUNYI_BATAL;
  let v = null;
  try { v = localStorage.getItem(IV_KUNCI_SEMBUNYI_BATAL); } catch(e) { v = null; }
  window.IV_SEMBUNYI_BATAL = v === null ? true : v === "1";
  return window.IV_SEMBUNYI_BATAL;
}
function ivSembunyiBatalUbah_(nilai){
  window.IV_SEMBUNYI_BATAL = !!nilai;
  try { localStorage.setItem(IV_KUNCI_SEMBUNYI_BATAL, nilai ? "1" : "0"); } catch(e) {}
  ivRender();
}

/**
 * Saring + render. Default filter "Belum lunas" -- halaman ini dibuka untuk
 * menagih, bukan untuk melihat riwayat semua invoice.
 */
function ivRender(){
  const wadah = document.getElementById("iv-tabel");
  if(!wadah) return;
  const barisMasuk = IV_BARIS_MASUK; IV_BARIS_MASUK = false;
  const semua = window.IV_DAFTAR || [];
  const r = window.IV_RINGKASAN || {};
  const cari = (document.getElementById("iv-cari").value || "").trim().toLowerCase();
  // v281: opsi "Dibatalkan" disuntik lewat JS (template tidak berubah), seperti kontrol lain.
  const selStatus = document.getElementById("iv-status");
  if (selStatus && !selStatus.querySelector('option[value="batal"]')) {
    const o = document.createElement("option"); o.value = "batal"; o.textContent = "Dibatalkan"; selStatus.appendChild(o);
  }
  const fStatus = selStatus.value;
  // v440: centang disuntik SEKALI di sebelah <select> status (template tidak berubah), tampak hanya di "Semua invoice".
  let kotakBatal = document.getElementById("iv-sembunyi-batal-wrap");
  if(selStatus && !kotakBatal && selStatus.parentNode){
    kotakBatal = document.createElement("label");
    kotakBatal.id = "iv-sembunyi-batal-wrap"; kotakBatal.className = "iv-sembunyi-batal";
    kotakBatal.innerHTML = '<input type="checkbox" id="iv-sembunyi-batal" onchange="ivSembunyiBatalUbah_(this.checked)"/>' +
      '<span>Sembunyikan yang dibatalkan</span>';
    selStatus.parentNode.insertBefore(kotakBatal, selStatus.nextSibling);
  }
  if(kotakBatal){
    kotakBatal.style.display = fStatus === "" ? "" : "none";
    const cb = document.getElementById("iv-sembunyi-batal"); if(cb) cb.checked = ivSembunyiBatal_();
  }
  if(!Array.isArray(window.IV_DAFTAR)){ wadah.innerHTML = ivBelumAdaHtml_(); return; }
  const sembunyiBatal = fStatus === "" && ivSembunyiBatal_();
  const cocokCari = function(p){ return !cari || [p.idInvoice, p.idPurchaseOrder, p.namaKlien].join(" ").toLowerCase().indexOf(cari) !== -1; };
  // Yang disembunyikan DIHITUNG (yang juga cocok dengan pencarian) dan disebut di bawah -- baris yang hilang tanpa kabar
  // terbaca "tidak ada", bukan "disembunyikan".
  const tersembunyi = sembunyiBatal ? semua.filter(function(p){ return p.batal && cocokCari(p); }).length : 0;

  const hasil = semua.filter(function(p){
    if(sembunyiBatal && p.batal) return false;
    if(fStatus === "belum" && p.lunas) return false;
    if(fStatus === "lunas" && (!p.lunas || p.batal)) return false;   // v281: batal bukan lunas
    if(fStatus === "batal" && !p.batal) return false;
    if(fStatus && fStatus.indexOf("bucket:") === 0 && p.bucket !== fStatus.slice(7)) return false;
    return cocokCari(p);
  });
  const kabarSembunyi = tersembunyi ? tersembunyi + ' dibatalkan disembunyikan' : '';

  // Ringkasan aging -- angka yang paling sering ditanyakan sebelum tabelnya dibaca.
  const bucket = r.bucket || {};
  document.getElementById("iv-ringkas").innerHTML =
    '<div class="iv-kartu iv-kartu-utama"><div class="iv-kartu-angka">' + ivFormatRupiah_(r.totalPiutang || 0) + '</div>' +
      '<div class="iv-kartu-label">total piutang &#183; ' + (r.jumlahBelumLunas || 0) + ' invoice</div></div>' +
    // v309 (K5 KT-2 web): kelebihan bayar dijumlahkan server TERPISAH dari piutang; kartu hanya tampil kalau ada.
    ((r.totalKelebihanBayar || 0) > 0
      ? '<div class="iv-kartu iv-kartu-lebih" title="Dibayar melebihi nilai transfer -- kewajiban RJD ke klien"><div class="iv-kartu-angka">' + ivFormatRupiah_(r.totalKelebihanBayar) + '</div>' +
        '<div class="iv-kartu-label">kelebihan bayar &#183; ' + (r.jumlahKelebihanBayar || 0) + ' invoice</div></div>'
      : '') +
    ["0-30", "31-60", "61-90", "90+"].map(function(b){
      const bahaya = (b === "61-90" || b === "90+") && bucket[b] > 0;
      // data-bucket, bukan interpolasi ke atribut onclick -- lihat catatan di
      // ivRenderPengiriman. Pola lama di sini SUDAH RUSAK sejak awal (kutip
      // ganda dari JSON.stringify memutus atribut), jadi kartu bucket ini
      // sebenarnya tidak pernah bisa diklik. Ikut diperbaiki di sini.
      return '<div class="iv-kartu iv-bucket' + (bahaya ? ' bahaya' : '') + '"' +
        ' data-bucket="' + rjdEscapeHtml_(b) + '" onclick="ivFilterBucket(this.dataset.bucket)">' +
        '<div class="iv-kartu-angka">' + ivFormatRupiah_(bucket[b] || 0) + '</div>' +
        '<div class="iv-kartu-label">umur ' + b + ' hari</div></div>';
    }).join("");

  if(!hasil.length){
    wadah.innerHTML = '<p style="font-size:12.5px;color:var(--ink-soft)">Tidak ada invoice yang cocok dengan filter.' +
      (kabarSembunyi ? ' (' + kabarSembunyi + ')' : '') + '</p>';
    return;
  }

  wadah.innerHTML =
    '<div class="iv-jumlah">' + hasil.length + ' dari ' + semua.length + ' invoice' +
      (kabarSembunyi ? ' &#183; ' + kabarSembunyi : '') + '</div>' +
    '<div class="iv-tabelwrap' + (barisMasuk ? ' rjd-baris-masuk' : '') + '"><table class="iv-tabel"><thead><tr>' +
      '<th>Invoice</th><th>Klien</th><th>PO</th><th class="num">Total</th>' +
      '<th class="num">Dibayar</th><th class="num">Sisa</th><th>Tanggal</th><th>Umur</th><th>Status</th>' +
    '</tr></thead><tbody>' +
    hasil.map(function(p){
      const kelas = p.batal ? "batal" : p.lunas ? "lunas" : (p.bucket === "61-90" || p.bucket === "90+" ? "bahaya" : "belum");
      const idInv = String(p.idInvoice || "").trim();
      return '<tr' + (p.batal ? ' class="iv-baris-batal"' : '') + '>' +
        // Tautan cetak DITARUH DI DALAM sel nomor, bukan jadi kolom ke-10.
        // Tabel ini sudah kehabisan ruang: sembilan kolom, dan tujuh di
        // antaranya nowrap, sehingga kolom Klien yang jadi korban -- nama
        // panjang terpenggal di tengah kata ("PT Baha / gia / Bervi / si").
        // Menambah kolom akan memperparah persis masalah itu. Portal Klien
        // menempatkannya di dalam kartu dengan alasan yang sama.
        '<td><b class="iv-nomor">' + rjdEscapeHtml_(p.idInvoice) + '</b>' +
          (p.artikel ? '<div class="iv-sub">' + rjdEscapeHtml_(p.artikel) + '</div>' : '') +
          // v284: "Lihat" membuka dokumen di MODAL (iframe /p/cetak.html); Cetak &
          // Buka tab baru ada di kaki modal. Tab baru per invoice tidak lagi perlu.
          (idInv
            ? '<a href="#" class="iv-cetak-link" data-id="' + rjdEscapeHtml_(idInv) + '" onclick="ivLihatInvoice(this.dataset.id); return false;">&#128196; Lihat</a>'
            : '') +
          // v281: KOREKSI TANPA HAPUS. Ubah = kolom input (dibatasi sesudah ada
          // pembayaran); Batalkan = status + alasan, pengganti dibuat lewat tab
          // Buat Invoice. Invoice batal tidak punya keduanya. data-id, bukan
          // interpolasi ke onclick (lihat catatan kartu bucket).
          (idInv && !p.batal
            ? ' <a href="#" class="iv-aksi-link" data-id="' + rjdEscapeHtml_(idInv) + '" onclick="ivBukaUbah(this.dataset.id); return false;">Ubah</a>' +
              ' <a href="#" class="iv-aksi-link iv-aksi-batal" data-id="' + rjdEscapeHtml_(idInv) + '" onclick="ivBukaBatal(this.dataset.id); return false;">Batalkan</a>'
            : '') +
          // v285: bukti potong PPh -- tautan Drive kalau sudah ada, tombol unggah kalau belum
          // (hanya invoice yang PPh-nya terisi atau klien pemotong; invoice batal tidak).
          (idInv && !p.batal
            ? (p.buktiPotongUrl
                ? ' <a class="iv-aksi-link iv-aksi-bukti" target="_blank" rel="noopener" href="' + rjdEscapeHtml_(p.buktiPotongUrl) + '" title="Buka berkas bukti potong di Drive">&#128206; Bukti potong</a>'
                : ((Number(p.potonganPajak) || 0) > 0
                    ? ' <a href="#" class="iv-aksi-link iv-aksi-bukti" data-id="' + rjdEscapeHtml_(idInv) + '" onclick="ivUnggahBuktiPotong(this.dataset.id); return false;" title="Unggah PDF/JPG bukti potong PPh">+ Bukti potong</a>'
                    : ''))
            : '') +
          (p.batal
            ? '<div class="iv-sub iv-batal-info">Dibatalkan' + (p.alasanBatal ? ': ' + rjdEscapeHtml_(p.alasanBatal) : '') +
              (p.digantiOleh ? ' &#183; diganti oleh <b>' + rjdEscapeHtml_(p.digantiOleh) + '</b>' : ' &#183; belum ada pengganti') + '</div>'
            : '') +
          (p.menggantikan ? '<div class="iv-sub iv-pengganti-sub">menggantikan ' + rjdEscapeHtml_(p.menggantikan) + '</div>' : '') +
          '</td>' +
        '<td class="iv-klien">' + rjdEscapeHtml_(p.namaKlien) + '</td>' +
        '<td class="iv-sub">' + rjdEscapeHtml_(p.idPurchaseOrder || "-") + '</td>' +
        '<td class="num">' + ivFormatRupiah_(p.total) + '</td>' +
        '<td class="num">' + ivFormatRupiah_(p.dibayar) + '</td>' +
        // v309 (AUDIT-KEUANGAN K5 KT-2 web, gs >= @343): kelebihan bayar = kewajiban RJD ke klien, TERPISAH dari
        // piutang. Dulu tampil "-" persis seperti invoice yang pas lunas.
        '<td class="num ' + (p.sisa > 0 ? "kurang" : (p.kelebihanBayar > 0 ? "iv-lebih" : "")) + '">' +
          (p.sisa > 0 ? ivFormatRupiah_(p.sisa)
            : (p.kelebihanBayar > 0 ? '<span class="iv-lebih-ket" title="Dibayar melebihi nilai transfer -- kewajiban RJD ke klien">lebih ' + ivFormatRupiah_(p.kelebihanBayar) + '</span>' : "-")) + '</td>' +
        '<td class="iv-tgl">' + rjdEscapeHtml_(p.tanggalInvoice || "-") + '</td>' +
        '<td class="iv-tgl">' + (p.lunas ? '-' : (p.umurHari + ' hari')) + '</td>' +
        '<td><span class="iv-status ' + kelas + '">' + rjdEscapeHtml_(p.status) + '</span>' +
          // v309 (K5 KT-1 web): `lunas`/warna dari ANGKA pelunasan, teks dari sheet. Kalau keduanya bertentangan
          // (sheet "Lunas" tapi angka belum, atau sebaliknya) itu status turunan yang basi -- sebut, jangan sembunyikan.
          (!p.batal && p.statusTurunan && ((p.lunas && p.statusTurunan !== "Lunas") || (!p.lunas && p.statusTurunan === "Lunas"))
            ? '<div class="iv-sub iv-status-beda" title="Status di sheet tidak sama dengan hitungan dari SD Pelunasan">angka: ' + (p.lunas ? "lunas" : "belum lunas") + '</div>'
            : '') +
        '</td>' +
      '</tr>';
    }).join("") +
    '</tbody></table></div>';
}

/* ============================================================
 * v281 -- KOREKSI INVOICE TANPA HAPUS (gs >= @316)
 * ============================================================
 * Invoice adalah dokumen keluar: sudah dipegang klien, bernomor urut, memotong
 * PPh. Karena itu tidak ada tombol hapus. Tiga jalan koreksi:
 *   Ubah      : kolom INPUT header. Sebelum ada pembayaran: tanggal + biaya/
 *               potongan + DPP/PPh/bukti potong. Sesudah ada pembayaran: hanya
 *               DPP, PPh, bukti potong (angka PPh baru pasti saat klien bayar).
 *               Klien, PO, pcs, subtotal TIDAK bisa diubah -- itu isi dokumen.
 *   Batalkan  : status Dibatalkan + alasan (wajib). Pengirimannya bebas ditagih
 *               lagi lewat tab Buat Invoice; invoice baru itu PENGGANTI, dan
 *               pembayaran yang sudah masuk dipindah otomatis saat disimpan.
 *   Koreksi pembayaran (tab Pembayaran): baris pembalik bernilai negatif.
 * Semua dicatat di sheet Log_Invoice oleh server.
 * ============================================================ */
function ivModal_(judul, isiHtml, tombol) {
  let m = document.getElementById("iv-modal");
  if (!m) {
    m = document.createElement("div");
    m.id = "iv-modal"; m.className = "iv-modal hidden";
    m.innerHTML = '<div class="iv-modal-kotak"><div class="iv-modal-judul"></div><div class="iv-modal-isi"></div><div class="iv-modal-kaki"></div></div>';
    document.body.appendChild(m);
    m.addEventListener("click", function (ev) { if (ev.target === m) ivTutupModal_(); });
    document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && !m.classList.contains("hidden")) ivTutupModal_(); });
  }
  m.querySelector(".iv-modal-judul").textContent = judul;
  m.querySelector(".iv-modal-isi").innerHTML = isiHtml;
  const kaki = m.querySelector(".iv-modal-kaki");
  kaki.innerHTML = "";
  (tombol || []).forEach(function (t) {
    const b = document.createElement("button");
    b.type = "button"; b.id = t.id || ""; b.className = "iv-btn" + (t.utama ? " iv-btn-utama" : "") + (t.bahaya ? " iv-btn-bahaya" : "");
    b.textContent = t.label; b.onclick = t.klik;
    kaki.appendChild(b);
  });
  m.classList.remove("hidden");
  return m;
}
function ivTutupModal_() { const m = document.getElementById("iv-modal"); if (m) m.classList.add("hidden"); }
function ivModalPesan_(teks, galat) {
  let p = document.getElementById("iv-modal-pesan");
  if (!p) { p = document.createElement("div"); p.id = "iv-modal-pesan"; const isi = document.querySelector("#iv-modal .iv-modal-isi"); if (isi) isi.appendChild(p); }
  p.className = "iv-modal-pesan" + (galat ? " galat" : "");
  p.textContent = teks || "";
}
function ivInvoiceDariId_(id) {
  return (window.IV_DAFTAR || []).filter(function (p) { return String(p.idInvoice || "").trim() === String(id || "").trim(); })[0] || null;
}
/* v308 (AUDIT-KEUANGAN K8 KF-3): SATU pengirim tulis untuk halaman invoice (padanan jmKirim_ / ksKirim_).
   Jawaban dibaca sebagai TEKS lalu di-parse: jawaban HTML Google (sesi habis, "Sign in") terbaca apa
   adanya, bukan "Unexpected token <". TypeError (jaringan putus / Apps Script tanpa header CORS) diteruskan
   supaya pemanggil membedakan "tidak sampai" dari "ditolak" -- dan membaca ulang keadaan sebenarnya. */
function ivKirimTulis_(badan) {
  return fetch(IV_API_URL, { method: "POST", body: JSON.stringify(Object.assign({ idToken: IV_ID_TOKEN }, badan || {})) })
    .then(function (r) { return r.text(); })
    .then(function (teks) {
      let d;
      try { d = JSON.parse(teks); }
      catch (e) { throw new Error("Jawaban server bukan data (" + String(teks).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) + "). Muat ulang halaman / masuk lagi."); }
      if (!d || !d.success) throw new Error((d && d.error) || "Permintaan ditolak server.");
      return d;
    });
}
function ivKirimKoreksi_(action, payload) {
  return ivKirimTulis_({ action: action, payload: payload });
}
/** v308 (KF-3): sesudah TypeError pada rute tulis -- jawaban tidak sampai != gagal. Daftar dibaca ulang. */
function ivSesudahPutus_(apa) {
  window.IV_DAFTAR = null;
  ivPengirimanBerubah_(); ivTujuanBerubah_();
  ivMuat();
  return "Jawaban server tidak sampai \u2014 " + apa + " MUNGKIN sudah tersimpan. Daftar dimuat ulang; periksa dulu sebelum mengulang.";
}

// Kolom yang bisa diubah, urutan tampil di form. kunci = kunci payload gs.
const IV_KOLOM_UBAH = [
  { k: "tanggalInvoice", label: "Tanggal invoice", tipe: "date", nominal: true },
  { k: "biayaTambahan", label: "Biaya tambahan", tipe: "number", nominal: true },
  { k: "biayaKirim", label: "Biaya kirim", tipe: "number", nominal: true },
  { k: "biayaLainLain", label: "Biaya lain-lain", tipe: "number", nominal: true },
  { k: "potonganLainLain", label: "Potongan lain-lain", tipe: "number", nominal: true },
  { k: "dasarPPh", label: "Dasar PPh (DPP)", tipe: "number", nominal: false },
  { k: "potonganPajak", label: "Potongan pajak (PPh)", tipe: "number", nominal: false },
  { k: "statusBuktiPotong", label: "Status bukti potong", tipe: "text", nominal: false }
];
function ivNilaiAwal_(p, k) { return k === "tanggalInvoice" ? (p.tanggalInvoiceIso || "") : k === "statusBuktiPotong" ? (p.statusBuktiPotong || "") : (Number(p[k]) || 0); }

function ivBukaUbah(id) {
  const p = ivInvoiceDariId_(id);
  if (!p) { alert("Invoice " + id + " tidak ada di daftar. Muat ulang halaman."); return; }
  if (p.batal) return;
  const sudahBayar = (Number(p.dibayar) || 0) > 0 || !!p.lunas;
  const html =
    '<div class="iv-ub-tetap"><b>' + rjdEscapeHtml_(p.idInvoice) + '</b> &#183; ' + rjdEscapeHtml_(p.namaKlien || "-") + ' &#183; ' + rjdEscapeHtml_(p.idPurchaseOrder || "-") +
      ' &#183; ' + (p.jumlahPcs || 0) + ' pcs &#183; subtotal ' + ivFormatRupiah_((Number(p.total) || 0) - (Number(p.biayaTambahan) || 0) - (Number(p.biayaKirim) || 0) - (Number(p.biayaLainLain) || 0) + (Number(p.potonganLainLain) || 0)) +
      '<div class="iv-sub">Klien, PO, jumlah pcs, dan subtotal adalah isi dokumen -- kalau salah, <b>Batalkan</b> lalu buat pengganti dari tab Buat Invoice.</div></div>' +
    (sudahBayar ? '<div class="iv-ub-catatan">Invoice ini sudah menerima pembayaran ' + ivFormatRupiah_(p.dibayar) + ', jadi tanggal dan biaya/potongan dikunci. Yang masih boleh: DPP, PPh, dan status bukti potong.</div>' : '') +
    '<div class="iv-ub-grid">' + IV_KOLOM_UBAH.map(function (c) {
      const kunci = sudahBayar && c.nominal;
      const v = ivNilaiAwal_(p, c.k);
      return '<label class="iv-ub-lbl' + (kunci ? ' terkunci' : '') + '"><span>' + c.label + '</span>' +
        '<input id="iv-ub-' + c.k + '" data-kunci="' + c.k + '" type="' + c.tipe + '"' + (c.tipe === "number" ? ' min="0" step="1"' : '') +
        ' value="' + rjdEscapeHtml_(String(v)) + '"' + (kunci ? ' disabled' : '') + '></label>';
    }).join("") + '</div>';
  ivModal_("Ubah invoice", html, [
    { label: "Batal", klik: ivTutupModal_ },
    { id: "iv-ub-simpan", label: "Simpan perubahan", utama: true, klik: function () { ivSimpanUbah_(p); } }
  ]);
}
function ivSimpanUbah_(p) {
  const perubahan = {};
  IV_KOLOM_UBAH.forEach(function (c) {
    const el = document.getElementById("iv-ub-" + c.k);
    if (!el || el.disabled) return;
    const baru = c.tipe === "number" ? (Number(el.value) || 0) : String(el.value || "").trim();
    const lama = ivNilaiAwal_(p, c.k);
    if (String(baru) !== String(lama)) perubahan[c.k] = baru;
  });
  if (!Object.keys(perubahan).length) { ivModalPesan_("Tidak ada yang berubah.", false); return; }
  const btn = document.getElementById("iv-ub-simpan"); if (btn) { btn.disabled = true; btn.textContent = "Menyimpan..."; }
  ivKirimKoreksi_("ubahInvoice", { idInvoice: p.idInvoice, perubahan: perubahan })
    .then(function (d) {
      ivTutupModal_();
      window.IV_DAFTAR = null;   // v308 (KF-2): IV_SUDAH_SEGAR TIDAK dimatikan -- itu membuka lagi snapshot 3 hari
      ivTujuanBerubah_();
      ivMuat();
      alert("Tersimpan: " + (d.diubah || []).map(function (x) { return x.kolom + " " + x.lama + " \u2192 " + x.baru; }).join("; ") +
        (d.status ? "\nStatus sekarang: " + d.status : ""));
    })
    .catch(function (e) {
      if (ivGalatJaringan_(e)) { ivTutupModal_(); alert(ivSesudahPutus_("perubahan " + p.idInvoice)); return; }   // v308 (KF-3)
      ivModalPesan_(e.message || "Gagal menyimpan.", true); if (btn) { btn.disabled = false; btn.textContent = "Simpan perubahan"; }
    });
}

function ivBukaBatal(id) {
  const p = ivInvoiceDariId_(id);
  if (!p) { alert("Invoice " + id + " tidak ada di daftar. Muat ulang halaman."); return; }
  if (p.batal) return;
  const adaBayar = (Number(p.dibayar) || 0) > 0;
  const html =
    '<div class="iv-ub-tetap"><b>' + rjdEscapeHtml_(p.idInvoice) + '</b> &#183; ' + rjdEscapeHtml_(p.namaKlien || "-") + ' &#183; ' + ivFormatRupiah_(p.total) + '</div>' +
    '<p class="iv-sub">Nomor ini tetap ada dengan status <b>Dibatalkan</b> dan tidak dipakai ulang. Pengirimannya bisa ditagih lagi lewat tab <b>Buat Invoice</b>; invoice baru itu menjadi penggantinya.</p>' +
    (adaBayar ? '<div class="iv-ub-catatan">Pembayaran ' + ivFormatRupiah_(p.dibayar) + ' yang sudah masuk tetap menempel di sini dan <b>dipindah otomatis</b> ke pengganti saat pengganti itu disimpan.</div>' : '') +
    '<label class="iv-ub-lbl"><span>Alasan pembatalan (wajib)</span><textarea id="iv-bt-alasan" rows="3" placeholder="mis. salah klien / salah jumlah pcs / harga keliru"></textarea></label>';
  ivModal_("Batalkan invoice", html, [
    { label: "Kembali", klik: ivTutupModal_ },
    { id: "iv-bt-simpan", label: "Batalkan invoice ini", bahaya: true, klik: function () { ivSimpanBatal_(p); } }
  ]);
}
function ivSimpanBatal_(p) {
  const alasan = String((document.getElementById("iv-bt-alasan") || {}).value || "").trim();
  if (alasan.length < 5) { ivModalPesan_("Tulis alasannya dulu (minimal 5 huruf).", true); return; }
  const btn = document.getElementById("iv-bt-simpan"); if (btn) { btn.disabled = true; btn.textContent = "Membatalkan..."; }
  ivKirimKoreksi_("batalkanInvoice", { idInvoice: p.idInvoice, alasan: alasan })
    .then(function (d) {
      ivTutupModal_();
      window.IV_DAFTAR = null;   // v308 (KF-2): bendera snapshot tidak dimatikan
      ivPengirimanBerubah_(); ivTujuanBerubah_();
      ivMuat();
      alert(d.sudah ? p.idInvoice + " sudah dibatalkan sebelumnya." :
        p.idInvoice + " dibatalkan." + (d.totalDibayar ? "\nPembayaran " + ivFormatRupiah_(d.totalDibayar) + " akan dipindah saat pengganti dibuat." : ""));
    })
    .catch(function (e) {
      if (ivGalatJaringan_(e)) { ivTutupModal_(); alert(ivSesudahPutus_("pembatalan " + p.idInvoice)); return; }   // v308 (KF-3): server idempoten (sudah:true)
      ivModalPesan_(e.message || "Gagal membatalkan.", true); if (btn) { btn.disabled = false; btn.textContent = "Batalkan invoice ini"; }
    });
}

/* v285 -- UNGGAH BUKTI POTONG PPh (gs >= @320). Berkas PDF/JPG dibaca jadi
   base64 (ofBacaFileSebagaiBase64_, simpro-global.js, maks 8 MB), dikirim ke
   unggahBuktiPotong, disimpan server ke Drive; tautannya tampil di baris
   sebagai "Bukti potong". Dokumen tidak lagi tercecer di WhatsApp/email. */
function ivUnggahBuktiPotong(id) {
  if (!id) return;
  let inp = document.getElementById("iv-bukti-file");
  if (!inp) {
    inp = document.createElement("input");
    inp.type = "file"; inp.id = "iv-bukti-file"; inp.accept = ".pdf,application/pdf,image/jpeg,image/png"; inp.hidden = true;
    document.body.appendChild(inp);
    inp.addEventListener("change", function () {
      const file = inp.files && inp.files[0];
      const untuk = inp.dataset.id;
      inp.value = "";
      if (!file || !untuk) return;
      ivKirimBuktiPotong_(untuk, file);
    });
  }
  inp.dataset.id = id;
  inp.click();
}
function ivKirimBuktiPotong_(id, file) {
  if (typeof ofBacaFileSebagaiBase64_ !== "function") { alert("Pembaca berkas tidak tersedia -- muat ulang halaman."); return; }
  const mime = file.type || (/\.pdf$/i.test(file.name) ? "application/pdf" : "");
  if (!/^(application\/pdf|image\/jpeg|image\/png)$/.test(mime)) { alert("Berkas harus PDF, JPG, atau PNG."); return; }
  ofBacaFileSebagaiBase64_(file)
    .then(function (b) { return ivKirimKoreksi_("unggahBuktiPotong", { idInvoice: id, base64: b.base64, namaFile: b.namaFile, mimeType: mime }); })
    .then(function (d) {
      window.IV_DAFTAR = null;   // v308 (KF-2): IV_SUDAH_SEGAR TIDAK dimatikan -- itu membuka lagi snapshot 3 hari
      ivMuat();
      alert("Bukti potong " + id + " tersimpan" + (d.diganti ? " (menggantikan berkas sebelumnya)" : "") + ".\n" + (d.namaFile || "") +
        (d.statusBuktiPotong ? "\nStatus bukti potong: " + d.statusBuktiPotong : ""));
    })
    .catch(function (e) {
      if (ivGalatJaringan_(e)) { alert(ivSesudahPutus_("bukti potong " + id)); return; }   // v308 (KF-3)
      alert(e && e.message ? e.message : "Gagal mengunggah bukti potong.");
    });
}

/* v284 -- LIHAT INVOICE: dokumen cetak dibenamkan di modal (pola spPratinjauDok_
   di halaman SPK; kelas .rjd-modal-* dari simpro-global.css). /p/cetak.html tidak
   mencetak otomatis saat dimuat, jadi aman dibenamkan; Cetak memanggil print()
   iframe-nya (satu origin). */
function ivUrlCetak_(id) { return "/p/cetak.html?jenis=invoice&id=" + encodeURIComponent(String(id || "").trim()); }
function ivLihatInvoice(id) {
  if (!id) return;
  ivTutupDok_();
  const url = ivUrlCetak_(id);
  const p = ivInvoiceDariId_(id);
  const ov = document.createElement("div");
  ov.className = "rjd-modal-overlay"; ov.id = "iv-dok-ov";
  ov.innerHTML =
    '<div class="rjd-modal iv-dok">' +
      '<div class="rjd-modal-head"><div><div class="rjd-modal-title">' + rjdEscapeHtml_(id) + '</div>' +
        '<div class="rjd-modal-sub">' + rjdEscapeHtml_(p ? [p.namaKlien, p.idPurchaseOrder, ivFormatRupiah_(p.total), p.status].filter(Boolean).join(" \u00B7 ") : "Invoice") + '</div></div>' +
        '<button class="rjd-modal-close" onclick="ivTutupDok_()" type="button" aria-label="Tutup">&#10005;</button></div>' +
      '<div class="rjd-modal-body iv-dok-body"><div class="iv-dok-muat" id="iv-dok-muat">Memuat dokumen...</div>' +
        '<iframe id="iv-dok-frame" title="Invoice ' + rjdEscapeHtml_(id) + '" src="' + rjdEscapeHtml_(url) + '"></iframe></div>' +
      '<div class="rjd-modal-foot">' +
        (p && !p.batal ? '<button class="iv-btn" type="button" data-id="' + rjdEscapeHtml_(id) + '" onclick="ivTutupDok_(); ivBukaUbah(this.dataset.id)">Ubah</button>' : '') +
        '<a class="iv-btn" href="' + rjdEscapeHtml_(url) + '" rel="noopener" target="_blank">Buka tab baru</a>' +
        '<button class="iv-btn iv-btn-utama" id="iv-dok-cetak" onclick="ivCetakDok_()" type="button">Cetak</button>' +
      '</div></div>';
  ov.addEventListener("click", function (e) { if (e.target === ov) ivTutupDok_(); });
  document.body.appendChild(ov);
  document.body.style.overflow = "hidden";
  document.addEventListener("keydown", ivEscDok_);
  const f = document.getElementById("iv-dok-frame");
  const lepas = function () { const m = document.getElementById("iv-dok-muat"); if (m) m.remove(); };
  if (f) {
    f.addEventListener("load", lepas);
    try { const d = f.contentDocument; if (d && d.readyState === "complete") lepas(); } catch (e) { /* beda origin */ }
  }
}
function ivEscDok_(e) { if (e.key === "Escape") ivTutupDok_(); }
function ivTutupDok_() {
  const ov = document.getElementById("iv-dok-ov");
  if (!ov) return;
  ov.remove();
  document.body.style.overflow = "";
  document.removeEventListener("keydown", ivEscDok_);
}
function ivCetakDok_() {
  const f = document.getElementById("iv-dok-frame");
  if (!f || !f.contentWindow) { alert("Dokumen belum selesai dimuat."); return; }
  try { f.contentWindow.focus(); f.contentWindow.print(); }
  catch (e) { alert("Tidak bisa mencetak dari sini -- pakai \u201cBuka tab baru\u201d lalu Ctrl+P."); }
}

/** Klik kartu bucket aging -> saring tabel ke bucket itu. */
function ivFilterBucket(b){
  document.getElementById("iv-status").value = "bucket:" + b;
  ivRender();
}

function ivSetupTombolGoogle(){
  if(typeof google === "undefined" || !google.accounts) return;
  google.accounts.id.initialize({
    client_id: IV_OAUTH_CLIENT_ID,
    callback: ivHandleGoogleLogin
  });
  const wadah = document.getElementById("iv-google-btn");
  if(wadah) google.accounts.id.renderButton(wadah, { theme: "outline", size: "large", width: 260 });
}


/* ============================================================
 * TAB "BUAT INVOICE" -- invoice dirakit DARI PENGIRIMAN
 * ============================================================
 * MASALAH YANG DISELESAIKAN (lihat juga buat-invoice.gs):
 * Sebelum ini invoice dibuat di AppSheet dengan qty DIKETIK ULANG dari PO --
 * yaitu dari RENCANA, bukan dari yang benar-benar keluar gudang. Hasilnya
 * (audit Agustus 2026): dari 197 PO yang punya aktivitas, 87 di antaranya
 * angka kirim & tagihnya tidak cocok.
 *
 * Di sini qty TIDAK PERNAH BISA DIKETIK. Field qty sengaja read-only dan
 * nilainya diturunkan dari SD Detail Pengiriman. Yang boleh diubah admin cuma
 * HARGA (kadang ada penyesuaian saat menagih) dan biaya/potongan tingkat
 * invoice. Itu yang bikin angka tagihan tidak mungkin lagi berbeda dari surat
 * jalan -- secara struktural, bukan karena orangnya lebih teliti.
 * ============================================================ */

/** Pindah tab. Daftar pengiriman dimuat MALAS -- baru diambil saat tabnya
 *  dibuka pertama kali, bukan saat halaman dimuat (halaman ini paling sering
 *  dibuka untuk melihat piutang, bukan untuk membuat invoice). */
function ivSwitchTab(tab) {
  var panelTuju_ = document.getElementById("iv-panel-" + tab), ganti_ = !!(panelTuju_ && panelTuju_.classList.contains("hidden"));   // v494
  document.querySelectorAll(".iv-tab").forEach(function (b) {
    b.classList.toggle("active", b.dataset.tab === tab);
  });
  document.getElementById("iv-panel-daftar").classList.toggle("hidden", tab !== "daftar");
  document.getElementById("iv-panel-buat").classList.toggle("hidden", tab !== "buat");
  document.getElementById("iv-panel-bayar").classList.toggle("hidden", tab !== "bayar");
  if (ganti_) ivMasukTab_(tab);   // v494
  if (tab === "buat" && !window.IV_PENGIRIMAN) ivMuatPengiriman();
  if (tab === "bayar") ivPasangKotakRef_();   // v305 (KP-8): tab dibuka = kotak ref ada, apa pun keadaan IV_TUJUAN
  if (tab === "bayar") ivPasangKotakPotongan_();   // @KP-9: idem untuk kotak potongan
  if (tab === "bayar" && !window.IV_TUJUAN) ivMuatPembayaran();
}

function ivMuatPengiriman() {
  if (IV_KELUAR) return;
  const urut = ++IV_KIRIM_URUT;
  const wadah = document.getElementById("iv-kirim-daftar");
  if (wadah) wadah.innerHTML = '<p class="iv-buat-info">Memuat daftar pengiriman...</p>';
  fetch(IV_API_URL, {
    method: "POST",
    body: JSON.stringify({
      idToken: IV_ID_TOKEN,
      action: "getPengirimanBelumDitagih",
      opsi: { hanyaBelumDitagih: true }
    })
  })
  .then(function (r) { return r.json(); })
  .then(function (d) {
    if (!d || !d.success) {
      if (urut === IV_KIRIM_URUT) wadah.innerHTML = '<p class="iv-buat-galat">' +
        rjdEscapeHtml_((d && d.error) || "Gagal memuat daftar pengiriman.") + '</p>';
      return;
    }
    if (urut < IV_KIRIM_PAKAI) return;
    IV_KIRIM_PAKAI = urut;
    window.IV_PENGIRIMAN = d.daftar || [];
    // Centangnya tetap, selama pengirimannya masih ada: daftar ini juga dimuat ulang selagi orangnya memilih (Refresh, atau simpan yang jawabannya hilang).
    const dulu = window.IV_DIPILIH || {};
    window.IV_DIPILIH = {};
    window.IV_PENGIRIMAN.forEach(function (p) { if (dulu[p.idPengiriman]) window.IV_DIPILIH[p.idPengiriman] = true; });
    ivRenderPengiriman();
  })
  .catch(function () {
    if (urut === IV_KIRIM_URUT) wadah.innerHTML = '<p class="iv-buat-galat">Gagal menghubungi server.</p>';
  });
}

/**
 * Daftar pengiriman yang belum ditagih. Dikelompokkan per KLIEN karena satu
 * invoice cuma boleh untuk satu klien (ditegakkan juga di backend) -- kalau
 * ditampilkan bercampur, admin baru tahu salah setelah ditolak server.
 */
function ivRenderPengiriman() {
  const wadah = document.getElementById("iv-kirim-daftar");
  if (!wadah || !window.IV_PENGIRIMAN) return;   // sedang dimuat, atau gagal dimuat: keterangannya tetap, bukan "semua sudah ditagih"
  // Yang sedang disimpan sebagai invoice tidak ditawarkan lagi; kembali kalau ditolak server.
  const disimpan = (IV_MENYIMPAN && IV_MENYIMPAN.daftarPengiriman) || [], lengkap = window.IV_PENGIRIMAN;
  const semua = lengkap.filter(function (p) { return disimpan.indexOf(p.idPengiriman) === -1; }), sembunyi = lengkap.length - semua.length;
  const ket = sembunyi ? '<p class="iv-buat-info">' + sembunyi + ' pengiriman sedang disimpan sebagai invoice.</p>' : '';
  const cari = (document.getElementById("iv-kirim-cari").value || "").trim().toLowerCase();

  const hasil = semua.filter(function (p) {
    if (!cari) return true;
    return [p.idPengiriman, p.idPurchaseOrder, p.namaKlien].join(" ").toLowerCase().indexOf(cari) !== -1;
  });

  if (!hasil.length) {
    wadah.innerHTML = ket + '<p class="iv-buat-info">' +
      (semua.length ? "Tidak ada yang cocok dengan pencarian."
        : sembunyi ? "Tidak ada pengiriman lain yang perlu dibuatkan invoice."
        : "Semua pengiriman sudah ditagih. Tidak ada yang perlu dibuatkan invoice.") + '</p>';
    ivUpdateTombolLanjut();
    return;
  }

  const perKlien = {};
  const urutan = [];
  hasil.forEach(function (p) {
    const k = p.namaKlien || "(tanpa klien)";
    if (!perKlien[k]) { perKlien[k] = []; urutan.push(k); }
    perKlien[k].push(p);
  });

  // v284: di dalam tiap klien, pengiriman dikelompokkan per PO dengan kotak
  // centang PO (centang/lepas semua pengirimannya sekaligus). Satu invoice
  // lazimnya satu PO, jadi inilah satuan pilih yang sebenarnya.
  wadah.innerHTML = ket + urutan.map(function (k) {
    const perPo = {}, urutPo = [];
    perKlien[k].forEach(function (p) {
      const po = p.idPurchaseOrder || "(tanpa PO)";
      if (!perPo[po]) { perPo[po] = []; urutPo.push(po); }
      perPo[po].push(p);
    });
    return '<div class="iv-kirim-grup"><div class="iv-kirim-klien">' + rjdEscapeHtml_(k) + '</div>' +
      urutPo.map(function (po) {
        const daftar = perPo[po];
        const ids = daftar.map(function (p) { return p.idPengiriman; });
        const nPilih = ids.filter(function (id) { return !!(window.IV_DIPILIH || {})[id]; }).length;
        const pcs = daftar.reduce(function (a, p) { return a + (Number(p.jumlah) || 0); }, 0);
        const artikel = daftar.map(function (p) { return p.artikel; }).filter(Boolean).filter(function (x, i, arr) { return arr.indexOf(x) === i; }).join(", ");
        return '<div class="iv-kirim-po-grup">' +
          '<label class="iv-kirim-po' + (nPilih === ids.length ? ' dipilih' : '') + '">' +
            '<input type="checkbox" class="iv-po-cek" data-ids="' + rjdEscapeHtml_(ids.join(",")) + '"' + (nPilih === ids.length ? ' checked="checked"' : '') +
              (nPilih && nPilih < ids.length ? ' data-sebagian="1"' : '') + ' onchange="ivTogglePO(this)"/>' +
            '<div class="iv-kirim-po-isi"><b>PO ' + rjdEscapeHtml_(po) + '</b>' + (artikel ? ' <span class="iv-kirim-sub">' + rjdEscapeHtml_(artikel) + '</span>' : '') +
              '<div class="iv-kirim-sub">' + ids.length + ' pengiriman &#183; ' + pcs + ' pcs' + (nPilih ? ' &#183; ' + nPilih + ' dipilih' : '') + '</div></div>' +
          '</label>' +
          daftar.map(function (p) {
        const dipilih = !!(window.IV_DIPILIH || {})[p.idPengiriman];
        return '<label class="iv-kirim-baris' + (dipilih ? ' dipilih' : '') + '">' +
          // Nilai dinamis lewat data-id, BUKAN diinterpolasi ke dalam atribut
          // onchange. JSON.stringify menghasilkan string BERKUTIP GANDA; kalau
          // ditaruh di atribut yang juga berkutip ganda, HTML parser memutus
          // atributnya di kutip kedua dan handler-nya tidak pernah jalan --
          // gejalanya checkbox tercentang (perilaku bawaan browser) tapi tombol
          // lanjut tetap mati. Pola data-* ini kebal terhadap isi nilainya.
          '<input type="checkbox" data-id="' + rjdEscapeHtml_(p.idPengiriman) + '"' +
            (dipilih ? ' checked="checked"' : '') +
            ' onchange="ivTogglePilih(this.dataset.id)"/>' +
          '<div class="iv-kirim-isi">' +
            '<div class="iv-kirim-id">' + rjdEscapeHtml_(p.idPengiriman) + '</div>' +
            '<div class="iv-kirim-sub">' + rjdEscapeHtml_(p.tanggal || "-") +
              ' &#183; PO ' + rjdEscapeHtml_(p.idPurchaseOrder || "-") + '</div>' +
          '</div>' +
          '<div class="iv-kirim-qty">' + (p.jumlah || 0) + ' pcs' + (p.btj ? '<div class="iv-kirim-sub">+ BTJ ' + p.btj + (p.btjDitagih ? ', ditagih ' + p.btjDitagih : ', tidak ditagih') + '</div>' : '') + '</div>' +
        '</label>';
          }).join("") +
        '</div>';
      }).join("") +
    '</div>';
  }).join("");
  // kotak PO yang sebagian terpilih: keadaan indeterminate hanya bisa lewat properti
  Array.prototype.forEach.call(wadah.querySelectorAll('.iv-po-cek[data-sebagian="1"]'), function (c) { c.indeterminate = true; });

  ivUpdateTombolLanjut();
}

/** v284: centang/lepas semua pengiriman satu PO. Aturan satu-klien tetap dijaga sekali untuk seluruh kelompok. */
function ivTogglePO(el) {
  const ids = String(el.dataset.ids || "").split(",").filter(Boolean);
  if (!window.IV_DIPILIH) window.IV_DIPILIH = {};
  const semua = window.IV_PENGIRIMAN || [];
  if (el.checked) {
    const ini = semua.filter(function (p) { return p.idPengiriman === ids[0]; })[0];
    const terpilih = Object.keys(window.IV_DIPILIH);
    const klienLain = ini ? semua.filter(function (p) { return terpilih.indexOf(p.idPengiriman) !== -1 && p.idKlien !== ini.idKlien; }) : [];
    if (klienLain.length) {
      alert("Satu invoice hanya boleh untuk satu klien.\n\nHapus dulu centang pengiriman klien lain kalau mau menagih " + ((ini && (ini.namaKlien || ini.idKlien)) || "klien ini") + ".");
      ivRenderPengiriman();
      return;
    }
    ids.forEach(function (id) { window.IV_DIPILIH[id] = true; });
  } else {
    ids.forEach(function (id) { delete window.IV_DIPILIH[id]; });
  }
  ivRenderPengiriman();
}

/**
 * Centang/hapus centang 1 pengiriman. Pencampuran klien DICEGAH DI SINI --
 * begitu satu klien dipilih, pengiriman klien lain tidak bisa ikut dicentang.
 * Backend tetap menolaknya juga (pengaman berlapis), tapi mencegah di layar
 * jauh lebih baik daripada memberi tahu setelah gagal.
 */
function ivTogglePilih(id) {
  if (!window.IV_DIPILIH) window.IV_DIPILIH = {};
  const semua = window.IV_PENGIRIMAN || [];
  const ini = semua.filter(function (p) { return p.idPengiriman === id; })[0];
  if (!ini) return;

  if (window.IV_DIPILIH[id]) {
    delete window.IV_DIPILIH[id];
  } else {
    const terpilih = Object.keys(window.IV_DIPILIH);
    if (terpilih.length) {
      const klienLain = semua.filter(function (p) {
        return terpilih.indexOf(p.idPengiriman) !== -1 && p.idKlien !== ini.idKlien;
      });
      if (klienLain.length) {
        alert("Satu invoice hanya boleh untuk satu klien.\n\nHapus dulu centang pengiriman klien lain kalau mau menagih " +
          (ini.namaKlien || ini.idKlien) + ".");
        ivRenderPengiriman();
        return;
      }
    }
    window.IV_DIPILIH[id] = true;
  }
  ivRenderPengiriman();
}

function ivUpdateTombolLanjut() {
  const btn = document.getElementById("iv-lanjut-btn");
  if (!btn) return;
  const n = Object.keys(window.IV_DIPILIH || {}).length;
  btn.disabled = IV_MENYUSUN || (n === 0);
  btn.textContent = IV_MENYUSUN ? "Menyusun..." : n ? ("Susun Invoice dari " + n + " pengiriman") : "Pilih pengiriman dulu";
}

/** Minta draf ke server. TIDAK menulis apa pun -- cuma menyusun angka. */
var IV_MENYUSUN = false;   // drafnya sedang disusun: daftar yang digambar ulang (invoice sebelumnya baru dijawab) tidak menghidupkan tombolnya
function ivLanjutSusunDraft() {
  const daftar = Object.keys(window.IV_DIPILIH || {});
  if (!daftar.length) return;

  IV_MENYUSUN = true;
  ivUpdateTombolLanjut();

  fetch(IV_API_URL, {
    method: "POST",
    body: JSON.stringify({
      idToken: IV_ID_TOKEN,
      action: "siapkanDraftInvoice",
      daftarIdPengiriman: daftar
    })
  })
  .then(function (r) { return r.json(); })
  .then(function (d) {
    IV_MENYUSUN = false;
    if (!d || !d.success) {
      alert((d && d.error) || "Gagal menyusun draf invoice.");
      ivUpdateTombolLanjut();
      return;
    }
    window.IV_DRAFT = d;
    document.getElementById("iv-langkah-pilih").classList.add("hidden");
    document.getElementById("iv-langkah-draft").classList.remove("hidden");
    ivRenderDraft();
  })
  .catch(function () {
    IV_MENYUSUN = false;
    alert("Gagal menghubungi server.");
    ivUpdateTombolLanjut();
  });
}

function ivKembaliPilih() {
  document.getElementById("iv-langkah-draft").classList.add("hidden");
  document.getElementById("iv-langkah-pilih").classList.remove("hidden");
  if (IV_MENYIMPAN && IV_MENYIMPAN === window.IV_DRAFT) {
    // Drafnya sedang disimpan: yang disusun sesudah ini invoice LAIN, jadi centang dan biayanya tidak terbawa.
    window.IV_DRAFT = null;
    window.IV_DIPILIH = {};
    ivKosongkanBiaya_();
    if (window.IV_PENGIRIMAN) ivRenderPengiriman();
  }
  ivUpdateTombolLanjut();
}

/* 13 Des 2026 -- INVOICE DISIMPAN SATU PER SATU, dan yang berikutnya boleh disusun sambil menunggu (tombol Kembali tetap hidup). Dulu jawaban invoice
 * pertama menutup draf kedua beserta harga dan biaya yang sudah diketik di sana. Sejak itu jawaban simpan bertanya dulu apakah draf yang terbuka
 * masih draf yang disimpan itu (ivSimpanDijawab_). Kalau bukan: langkah, draf, centang, dan isiannya tidak disentuh, kabarnya menyebut PO-nya
 * (tersimpan = kotak di atas tab, selain itu = kotak pesan). Pola surat jalan, krFormMilik_ di simpro-pengiriman.js. jalan217. */
var IV_MENYIMPAN = null;   // draf yang sedang disimpan; null = tidak ada
function ivTombolSimpan_() {
  const btn = document.getElementById("iv-simpan-btn");
  if (!btn) return;
  btn.disabled = !!IV_MENYIMPAN;
  btn.textContent = !IV_MENYIMPAN ? "Simpan Invoice" : IV_MENYIMPAN === window.IV_DRAFT ? "Menyimpan..." : "Menunggu invoice sebelumnya...";
}
function ivSimpanDijawab_(d) {
  IV_MENYIMPAN = null;
  ivTombolSimpan_();
  return window.IV_DRAFT === d;
}
/** Kabar di atas tab Buat Invoice untuk invoice yang tersimpan selagi yang berikutnya disusun; tinggal sampai Simpan ditekan lagi ("" = dibuang). */
function ivKabarInvoice_(teks) {
  const panel = document.getElementById("iv-panel-buat");
  let el = document.getElementById("iv-buat-kabar");
  if (!el && teks && panel) {
    el = document.createElement("div"); el.id = el.className = "iv-buat-kabar";
    panel.insertBefore(el, panel.firstChild);
  }
  if (!el) return;
  el.textContent = teks;
  el.classList.toggle("hidden", !teks);
}
function ivKosongkanBiaya_() {
  ["iv-draft-biaya-tambahan", "iv-draft-biaya-kirim", "iv-draft-biaya-lain",
   "iv-draft-potongan-lain", "iv-draft-pph"].forEach(function (id) {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });
}

/**
 * Tabel draf. Kolom Qty SENGAJA teks biasa, bukan input -- itu inti seluruh
 * perbaikan ini. Kalau qty bisa diketik, masalah lama cuma pindah tempat.
 */
function ivRenderDraft() {
  const d = window.IV_DRAFT;
  if (!d) return;
  ivTombolSimpan_();   // invoice sebelumnya bisa masih disimpan

  const hariIni = new Date();
  const tglDefault = hariIni.getFullYear() + "-" +
    String(hariIni.getMonth() + 1).padStart(2, "0") + "-" +
    String(hariIni.getDate()).padStart(2, "0");
  const inputTgl = document.getElementById("iv-draft-tanggal");
  if (inputTgl && !inputTgl.value) inputTgl.value = tglDefault;
  // v283: draf baru = PPh otomatis lagi (angka tangan dari draf sebelumnya tidak terbawa)
  const pphAwal = document.getElementById("iv-draft-pph");
  if (pphAwal) { pphAwal.value = ""; delete pphAwal.dataset.auto; }

  document.getElementById("iv-draft-kepala").innerHTML =
    '<div><span class="iv-draft-label">Klien</span>' +
      '<span class="iv-draft-nilai">' + rjdEscapeHtml_(d.idKlien || "-") + '</span></div>' +
    '<div><span class="iv-draft-label">Purchase Order</span>' +
      '<span class="iv-draft-nilai">' + rjdEscapeHtml_((d.daftarPurchaseOrder || []).join(", ") || "-") + '</span></div>' +
    '<div><span class="iv-draft-label">Pengiriman ditagih</span>' +
      '<span class="iv-draft-nilai">' + rjdEscapeHtml_((d.daftarPengiriman || []).join(", ")) + '</span></div>' +
    // v281: pengiriman ini pernah ditagih di invoice yang DIBATALKAN -> invoice
    // baru adalah PENGGANTI; pembayarannya dipindah otomatis saat disimpan.
    // v282: tiap calon punya kotak centang (bawaan tercentang) -- gs @318 juga
    // mencocokkan lewat PO (invoice lama tanpa tautan pengiriman), dan satu PO
    // bisa punya lebih dari satu invoice batal; admin yang memutuskan.
    ((d.menggantikan || []).length
      ? '<div class="iv-pengganti-info" id="iv-pengganti-info"><b>Invoice ini menggantikan invoice yang dibatalkan:</b>' +
          d.menggantikan.map(function (m) {
            // v307 (AUDIT-KEUANGAN K6 KI-1, gs >= @344): kandidat "cocok lewat PO" hanyalah TEBAKAN
            // (invoice batal mana pun ber-PO sama) -- tidak pernah dicentang otomatis; admin yang memutuskan.
            // Yang cocok lewat pengiriman (pasti) tetap tercentang.
            return '<label class="iv-pengganti-pilih"><input type="checkbox" class="iv-pengganti-cek" data-id="' + rjdEscapeHtml_(m.idInvoice) + '"' + (m.cocok === "po" ? '' : ' checked') + '> <b>' + rjdEscapeHtml_(m.idInvoice) + '</b>' +
              (m.alasanBatal ? ' -- dibatalkan: ' + rjdEscapeHtml_(m.alasanBatal) : '') +
              (m.totalDibayar ? ' -- pembayaran ' + ivFormatRupiah_(m.totalDibayar) + ' (' + m.jumlahPelunasan + ' baris) akan dipindah ke sini' : ' -- tanpa pembayaran') +
              (m.cocok === "po" ? ' <span class="iv-sub">(dicocokkan lewat PO, bukan pengiriman &#8212; centang hanya kalau yakin ini penggantinya)</span>' : '') + '</label>';
          }).join("") + '</div>'
      : '');

  document.getElementById("iv-draft-item").innerHTML =
    '<div class="iv-tabelwrap"><table class="iv-tabel iv-draft-tabel"><thead><tr>' +
      '<th>Artikel</th><th>Warna</th><th>Size</th><th class="num">Qty</th>' +
      '<th class="num">Harga Satuan</th><th class="num">Subtotal</th><th>Dari SJ</th>' +
    '</tr></thead><tbody>' +
    d.items.map(function (it, i) {
      return '<tr' + (it.hargaKosong ? ' class="iv-baris-perhatian"' : '') + '>' +
        '<td>' + rjdEscapeHtml_([it.brand, it.artikel, it.style].filter(Boolean).join(" / ") || it.deskripsi || "-") +
          // 3C (v423, butuh gs >= @452): Status Barang selain Normal (Noda / Tanpa Label) dari surat jalan packing -- ikut sebagai KETERANGAN
          // baris invoice (item draf dikirim apa adanya ke simpanInvoiceDariPengiriman); harganya tetap harga baris.
          (it.keterangan ? ' <span class="iv-status-brg">' + rjdEscapeHtml_(it.keterangan) + '</span>' : '') + '</td>' +
        '<td>' + rjdEscapeHtml_(it.warna || "-") + '</td>' +
        '<td>' + rjdEscapeHtml_(it.size || "-") + '</td>' +
        // Qty: teks, BUKAN input. Diturunkan dari surat jalan.
        '<td class="num">' + it.jumlah + '</td>' +
        '<td class="num"><input class="iv-harga-input" type="number" min="0" step="1"' +
          ' value="' + (it.hargaSatuan || 0) + '"' +
          ' oninput="ivUbahHarga(' + i + ', this.value)"/></td>' +
        '<td class="num" id="iv-sub-' + i + '">' + ivFormatRupiah_(it.subtotal) + '</td>' +
        '<td class="iv-sub">' + rjdEscapeHtml_(it.idPengiriman) + '</td>' +
      '</tr>';
    }).join("") +
    '</tbody></table></div>' +
    (d.adaHargaKosong
      ? '<p class="iv-buat-galat">Ada baris yang harga satuannya belum ketemu di Detail PO (ditandai). ' +
        'Isi manual dulu sebelum disimpan supaya tidak menagih Rp 0.</p>'
      : '') +
    // 15 Des 2026 (butuh gs btj.js): barang tidak jadi di surat jalan ini sengaja tidak ditagih -- disebut supaya selisih dengan kertasnya terjelaskan
    ((d.btjTidakDitagih || []).length
      ? '<p class="iv-sub" id="iv-draft-btj">Tidak ditagih: ' + d.btjTidakDitagih.reduce(function (a, b) { return a + b.jumlah; }, 0) + ' pcs barang tidak jadi (BTJ) &#8212; ' +
        d.btjTidakDitagih.map(function (b) { return rjdEscapeHtml_([b.warna, b.size].filter(Boolean).join(" ") + " " + b.jumlah + " (" + b.alasan + ")"); }).join(", ") + '.</p>'
      : '');

  ivHitungTotal();
}

function ivUbahHarga(i, nilai) {
  const d = window.IV_DRAFT;
  if (!d || !d.items[i]) return;
  d.items[i].hargaSatuan = Number(nilai) || 0;
  d.items[i].subtotal = d.items[i].jumlah * d.items[i].hargaSatuan;
  const sel = document.getElementById("iv-sub-" + i);
  if (sel) sel.textContent = ivFormatRupiah_(d.items[i].subtotal);
  ivHitungTotal();
}

/**
 * Total dihitung ULANG di layar tiap ada perubahan. Rumusnya SAMA dengan
 * hitungNilaiInvoice_ di backend: Total Tagihan = subtotal + biaya - potongan,
 * lalu Nilai Transfer = Total Tagihan - PPh. Angka yang tersimpan tetap
 * dihitung backend dari kolom input; yang di sini murni untuk dilihat admin
 * sebelum menyimpan.
 */
function ivHitungTotal() {
  const d = window.IV_DRAFT;
  if (!d) return;

  let subtotal = 0, pcs = 0;
  d.items.forEach(function (it) {
    subtotal += (Number(it.jumlah) || 0) * (Number(it.hargaSatuan) || 0);
    pcs += Number(it.jumlah) || 0;
  });

  function ambil_(id) { return Number((document.getElementById(id) || {}).value) || 0; }
  const biayaTambahan = ambil_("iv-draft-biaya-tambahan");
  const biayaKirim = ambil_("iv-draft-biaya-kirim");
  const biayaLain = ambil_("iv-draft-biaya-lain");
  const potonganLain = ambil_("iv-draft-potongan-lain");
  const totalTagihan = subtotal + biayaTambahan + biayaKirim + biayaLain - potonganLain;

  // v283: PPh OTOMATIS dari profil klien (gs >= @319: draf membawa pphKlien
  // {persen, dasar}). Selama kotak PPh belum disentuh tangan (data-auto="1"),
  // nilainya dihitung ulang setiap total berubah; begitu diketik, otomatis
  // berhenti dan angka tangan yang berlaku. Kotak yang sedang difokus tidak
  // pernah ditimpa (oninput inline berjalan sebelum penanda manual terpasang).
  const pphEl = document.getElementById("iv-draft-pph");
  const pk = d.pphKlien || {};
  const dasarPPh = pk.dasar === "subtotal" ? subtotal : totalTagihan;
  const pphOtomatis = pk.persen > 0 ? Math.round(dasarPPh * pk.persen / 100) : 0;
  if (pphEl && pk.persen > 0 && pphEl.dataset.auto !== "0" && document.activeElement !== pphEl) {
    pphEl.value = pphOtomatis; pphEl.dataset.auto = "1";
  }
  const pph = ambil_("iv-draft-pph");
  const nilaiTransfer = totalTagihan - pph;
  const catatanPph = pk.persen > 0
    ? (pphEl && pphEl.dataset.auto === "1"
        ? 'PPh ' + pk.persen + '% dari ' + (pk.dasar === "subtotal" ? 'subtotal' : 'total tagihan') + ' \u00B7 otomatis dari profil klien' + (pk.nama ? ' ' + rjdEscapeHtml_(pk.nama) : '')
        : 'PPh diubah tangan (profil klien: ' + pk.persen + '%)')
    : '';

  document.getElementById("iv-draft-total").innerHTML =
    '<div class="iv-total-baris"><span>Subtotal (' + pcs + ' pcs)</span><span>' + ivFormatRupiah_(subtotal) + '</span></div>' +
    (biayaTambahan ? '<div class="iv-total-baris"><span>Biaya tambahan</span><span>' + ivFormatRupiah_(biayaTambahan) + '</span></div>' : '') +
    (biayaKirim ? '<div class="iv-total-baris"><span>Biaya kirim</span><span>' + ivFormatRupiah_(biayaKirim) + '</span></div>' : '') +
    (biayaLain ? '<div class="iv-total-baris"><span>Biaya lain-lain</span><span>' + ivFormatRupiah_(biayaLain) + '</span></div>' : '') +
    (potonganLain ? '<div class="iv-total-baris"><span>Potongan</span><span>-' + ivFormatRupiah_(potonganLain) + '</span></div>' : '') +
    '<div class="iv-total-baris iv-total-tebal"><span>Total Tagihan</span><span>' + ivFormatRupiah_(totalTagihan) + '</span></div>' +
    (pph ? '<div class="iv-total-baris"><span>PPh dipotong klien' + (catatanPph ? ' <small class="iv-pph-catatan" id="iv-pph-catatan">' + catatanPph + '</small>' : '') + '</span><span>-' + ivFormatRupiah_(pph) + '</span></div>' +
      '<div class="iv-total-baris iv-total-tebal"><span>Nilai Transfer</span><span>' + ivFormatRupiah_(nilaiTransfer) + '</span></div>' : '');
  // penanda manual: terpasang sekali; input oleh tangan mematikan otomatis
  if (pphEl && !pphEl.dataset.hook) { pphEl.dataset.hook = "1"; pphEl.addEventListener("input", function () { pphEl.dataset.auto = "0"; ivHitungTotal(); }); }
}

/** v283: basis PPh yang sedang berlaku di draf, mengikuti profil klien (total | subtotal). */
function ivDasarPPh_() {
  const d = window.IV_DRAFT; if (!d) return 0;
  let subtotal = 0;
  d.items.forEach(function (it) { subtotal += (Number(it.jumlah) || 0) * (Number(it.hargaSatuan) || 0); });
  const n = function (id) { return Number((document.getElementById(id) || {}).value) || 0; };
  const total = subtotal + n("iv-draft-biaya-tambahan") + n("iv-draft-biaya-kirim") + n("iv-draft-biaya-lain") - n("iv-draft-potongan-lain");
  return ((d.pphKlien || {}).dasar === "subtotal") ? subtotal : total;
}

function ivSimpanInvoice() {
  const d = window.IV_DRAFT;
  if (!d || IV_MENYIMPAN) return;

  const kosong = d.items.filter(function (it) { return !(Number(it.hargaSatuan) > 0); });
  if (kosong.length) {
    alert("Masih ada " + kosong.length + " baris dengan harga satuan 0.\n\nIsi dulu harganya, atau hapus pengiriman itu dari pilihan.");
    return;
  }

  const untuk = "PO " + ((d.daftarPurchaseOrder || []).join(", ") || d.idPurchaseOrder || "-");
  const payload = {
    daftarIdPengiriman: d.daftarPengiriman,
    idKlien: d.idKlien,
    idPurchaseOrder: d.idPurchaseOrder,
    tanggalInvoice: (document.getElementById("iv-draft-tanggal") || {}).value || "",
    items: d.items,
    biayaTambahan: Number((document.getElementById("iv-draft-biaya-tambahan") || {}).value) || 0,
    biayaKirim: Number((document.getElementById("iv-draft-biaya-kirim") || {}).value) || 0,
    biayaLainLain: Number((document.getElementById("iv-draft-biaya-lain") || {}).value) || 0,
    potonganLainLain: Number((document.getElementById("iv-draft-potongan-lain") || {}).value) || 0,
    potonganPajak: Number((document.getElementById("iv-draft-pph") || {}).value) || 0,
    // v283: DPP dicatat bersama PPh (basis dari profil klien; total tagihan kalau profil kosong)
    dasarPPh: (Number((document.getElementById("iv-draft-pph") || {}).value) || 0) > 0 ? ivDasarPPh_() : "",
    // v281: id invoice batal yang digantikan (gs >= @316 memindahkan pembayarannya)
    menggantikan: [].slice.call(document.querySelectorAll("#iv-pengganti-info .iv-pengganti-cek:checked")).map(function (c) { return c.dataset.id; })
  };

  IV_MENYIMPAN = d;
  ivTombolSimpan_();
  ivKabarInvoice_("");
  fetch(IV_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: IV_ID_TOKEN, action: "simpanInvoiceDariPengiriman", payload: payload })
  })
  .then(function (r) { return r.json(); })
  .then(function (h) {
    const milik = ivSimpanDijawab_(d);
    if (!h || !h.success) {
      const sebab = (h && h.error) || "Gagal menyimpan invoice.";
      if (!milik && window.IV_PENGIRIMAN) ivRenderPengiriman();   // pengirimannya ditawarkan lagi
      alert(milik ? sebab : "Invoice untuk " + untuk + " TIDAK tersimpan.\n\n" + sebab + "\n\nPengirimannya kembali ke daftar; susun lagi dari sana.");
      return;
    }
    // textContent, jadi pakai karakter titik-tengah LANGSUNG -- entity HTML
    // (&#183;) di textContent tampil mentah sebagai teks, bukan sebagai titik.
    const rincian =
      h.jumlahBaris + " baris item \u00B7 " + h.jumlahPcs + " pcs \u00B7 " + ivFormatRupiah_(h.subtotal) +
      // v281: pengganti -- sebut yang digantikan & pembayaran yang dipindah, atau galatnya (jujur)
      (h.pengganti && (h.pengganti.menggantikan || []).length
        ? " \u00B7 menggantikan " + h.pengganti.menggantikan.join(", ") +
          (h.pengganti.dipindah ? ", " + h.pengganti.dipindah + " pembayaran (" + ivFormatRupiah_(h.pengganti.totalDipindah) + ") dipindah" : "")
        : (h.pengganti && h.pengganti.galat ? " \u00B7 PENGGANTI GAGAL DITAUTKAN: " + h.pengganti.galat : "")) +
      // v307 (KI-1, gs >= @344): pemindahan yang MELEBIHI nilai invoice baru tidak ditolak server, tapi
      // wajib terbaca di sini -- kelebihannya kewajiban RJD ke klien.
      (h.pengganti && (h.pengganti.peringatan || []).length ? " \u00B7 PERHATIAN: " + h.pengganti.peringatan.join(" ") : "") +
      // v309 (AUDIT-KEUANGAN K9 KH-1, gs >= @345): DPP & tarif PPh diputuskan SERVER dari profil klien. Kalau ia
      // mengganti angka halaman atau tarifnya tak cocok profil, itu bukan galat -- tapi wajib terbaca di sini.
      ((h.peringatan || []).length ? " \u00B7 PPh: " + h.peringatan.join(" ") : "");
    if (milik) {
      document.getElementById("iv-langkah-draft").classList.add("hidden");
      document.getElementById("iv-langkah-sukses").classList.remove("hidden");
      document.getElementById("iv-sukses-id").textContent = h.idInvoice;
      document.getElementById("iv-sukses-rincian").textContent = rincian;
    } else ivKabarInvoice_(h.idInvoice + " tersimpan untuk " + untuk + " \u00B7 " + rincian);
    if (h.pengganti && (h.pengganti.peringatan || []).length) alert("PERHATIAN pengganti " + h.idInvoice + ":\n" + h.pengganti.peringatan.join("\n"));
    if ((h.peringatan || []).length) alert("PERHATIAN PPh " + h.idInvoice + ":\n" + h.peringatan.join("\n"));
    // Daftar pengiriman & daftar invoice dua-duanya berubah setelah ini. Daftar pengiriman dikosongkan: dimuat lagi saat orangnya kembali ke
    // langkah pilih (ivBuatLagi / ivSwitchTab). Daftar invoice tidak punya pemuat seperti itu, jadi dimuat ulang di sini.
    if (milik) {
      ivPengirimanBerubah_(true);
      window.IV_DIPILIH = {};
      window.IV_DRAFT = null;
    } else {
      // Daftarnya sedang dipakai memilih: yang baru ditagih dibuang dari sana, tanpa memuat ulang.
      if (window.IV_PENGIRIMAN) {
        window.IV_PENGIRIMAN = window.IV_PENGIRIMAN.filter(function (p) { return (d.daftarPengiriman || []).indexOf(p.idPengiriman) === -1; });
        ivRenderPengiriman();
      } else ivPengirimanBerubah_();
    }
    ivDaftarBerubah_();
    ivTujuanBerubah_();
  })
  .catch(function (e) {
    if (!ivSimpanDijawab_(d)) {
      alert("Jawaban server tidak " + (ivGalatJaringan_(e) ? "sampai" : "terbaca") + " -- invoice untuk " + untuk + " MUNGKIN sudah tersimpan.\n\n" +
        "Periksa di tab Daftar sebelum menyusunnya lagi.");
      ivPengirimanBerubah_();
      ivDaftarBerubah_();
      ivTujuanBerubah_();
      return;
    }
    // v305 (KP-4): jawaban tidak sampai -> invoice MUNGKIN sudah terbit. Kembali ke langkah pilih
    // dengan daftar pengiriman SEGAR: pengiriman yang sudah ditagih hilang dari daftar, jadi tidak
    // bisa ditagih dua kali; kalau masih ada, memang belum tersimpan.
    if (ivGalatJaringan_(e)) {
      alert("Jawaban server tidak sampai -- invoice ini MUNGKIN sudah tersimpan.\n\n" +
        "Daftar pengiriman dimuat ulang. Kalau pengirimannya sudah hilang dari daftar, invoicenya sudah terbit: periksa di tab Daftar.");
      ivPengirimanBerubah_(true);   // ivBuatLagi di bawah yang memuatnya
      window.IV_DIPILIH = {};
      ivDaftarBerubah_();
      ivTujuanBerubah_();
      const draf = document.getElementById("iv-langkah-draft"); if (draf) draf.classList.add("hidden");
      ivBuatLagi();
      return;
    }
    alert((e && e.message) || "Gagal menghubungi server.");
    ivDaftarBerubah_();   // jawaban yang tidak terbaca pun bisa datang sesudah server menulis
    ivTujuanBerubah_();
  });
}

/** Selesai: kembali ke langkah pilih dengan data segar. */
function ivBuatLagi() {
  document.getElementById("iv-langkah-sukses").classList.add("hidden");
  document.getElementById("iv-langkah-pilih").classList.remove("hidden");
  ivTombolSimpan_();
  ivKosongkanBiaya_();
  ivMuatPengiriman();
}

window.onload = function(){
  ivSetupTombolGoogle();
  const token = ivBacaSesi_();
  if(token){
    IV_ID_TOKEN = token;
    ivMulai();
  } else {
    ivShow("iv-login-box");
  }
};

/* ============================================================
 * TAB PEMBAYARAN -- catat uang masuk dari klien
 * ============================================================
 * Menggantikan pencatatan lewat AppSheet. Backend: input-pembayaran.gs.
 *
 * DUA TUJUAN, satu formulir:
 *   Invoice     -> pembayaran atas tagihan yang sudah terbit (perilaku lama)
 *   Order (DP)  -> uang muka atas proforma, SEBELUM invoice ada
 *
 * Kenapa satu formulir dan bukan dua halaman: dari sudut pandang staf yang
 * memegang bukti transfer, keduanya adalah pekerjaan yang sama persis --
 * "ada uang masuk, catat". Yang berbeda cuma ke mana uang itu ditempelkan,
 * dan itu satu pilihan, bukan alur kerja terpisah.
 *
 * TIDAK ADA input "Total Dibayar" di mana pun di layar ini. Angka itu SELALU
 * hasil penjumlahan SD Pelunasan oleh backend; kalau bisa diketik, dua sumber
 * kebenaran lahir seketika dan salah satunya pasti salah.
 * ============================================================ */

/* 13 Des 2026 -- DAFTAR TUJUAN PEMBAYARAN sesudah ada yang berubah. Dulu hanya jalur pembayaran yang mengosongkannya: sesudah menyimpan, mengubah,
 * atau membatalkan invoice, dan juga sesudah Refresh, tab Pembayaran tetap memakai daftar yang lama, jadi invoice yang baru terbit belum bisa
 * dipilih sampai halamannya dimuat ulang dari browser. Sejak itu semuanya memanggil ivTujuanBerubah_():
 *   - tab yang sedang terbuka memuat ulang saat itu juga; yang tertutup memuat begitu dibuka (ivSwitchTab);
 *   - jawaban yang diminta SEBELUM perubahan itu tidak dipakai, dan sebab gagal hanya ditulis permintaan terakhir (pola ivDaftarBerubah_);
 *   - isian pembayaran yang sedang diketik tidak disentuh (ivTujuanTiba_). jalan217. */
var IV_TUJUAN_URUT = 0;     // nomor permintaan tujuan yang terakhir
var IV_TUJUAN_PAKAI = 0;    // jawaban bernomor di bawah ini kedaluwarsa
var IV_TUJUAN_GALAT = "";   // sebab muatan terakhir gagal; "" = sedang dimuat
function ivPanelTerbuka_(tab){
  const p = document.getElementById("iv-panel-" + tab);
  return !!p && !p.classList.contains("hidden");
}
function ivTujuanBerubah_(){
  IV_TUJUAN_PAKAI = IV_TUJUAN_URUT + 1;
  window.IV_TUJUAN = null;
  if(ivPanelTerbuka_("bayar")) ivMuatPembayaran();
}
/** Daftar pengiriman yang belum ditagih (tab Buat Invoice) sudah lain: pasangan ivTujuanBerubah_. nanti = belum perlu dimuat walau tabnya terbuka. */
var IV_KIRIM_URUT = 0, IV_KIRIM_PAKAI = 0;   // artinya sama dengan IV_TUJUAN_URUT dan IV_TUJUAN_PAKAI
function ivPengirimanBerubah_(nanti){
  IV_KIRIM_PAKAI = IV_KIRIM_URUT + 1;
  window.IV_PENGIRIMAN = null;
  if(!nanti && ivPanelTerbuka_("buat")) ivMuatPengiriman();
}
function ivTujuanGagal_(urut, sebab){
  if(urut !== IV_TUJUAN_URUT) return;
  IV_TUJUAN_GALAT = '<div class="iv-buat-galat">' + rjdEscapeHtml_(sebab) + '</div>';
  const wadah = document.getElementById("iv-bayar-tujuan");
  if(wadah) wadah.innerHTML = IV_TUJUAN_GALAT;
  ivGalatSplit_(IV_TUJUAN_GALAT);
}
/** Mode split: sebab gagal ("" = sedang dimuat ulang) di atas baris yang sudah ada, supaya yang sudah diisi tetap terlihat. Dulu kegagalan di mode ini tidak terlihat. */
function ivGalatSplit_(html){
  const split = document.getElementById("iv-split-daftar");
  if(!split) return;
  [].slice.call(split.children).forEach(function(el){ if(el.classList.contains("iv-buat-galat")) el.remove(); });
  if(split.querySelector(".iv-split-baris")) split.insertAdjacentHTML("afterbegin", html);
  else split.innerHTML = html || '<p class="iv-buat-info">Memuat...</p>';
}
/** Daftar tujuan yang baru sudah tiba. Yang dipilih mengikuti daftar itu; jumlah yang diketik, dan tombol yang sedang menyimpan, tidak disentuh. */
function ivTujuanTiba_(){
  if(window.IV_MODE_BAYAR === "split"){ ivSplitTetapFokus_(ivRenderSplit); return; }
  const pilih = window.IV_PILIH_BAYAR, order = window.IV_MODE_BAYAR === "order";
  const ada = !pilih || ((order ? window.IV_TUJUAN.order : window.IV_TUJUAN.invoice) || []).some(function(v){ return (order ? v.idPurchaseOrder : v.id) === pilih; });
  if(ada) ivHitungUlangBayar(true);
  else {
    // Pilihan yang tidak terlihat di daftar masih bisa disimpan: dilepas, dan sebabnya dikatakan.
    window.IV_PILIH_BAYAR = null;
    ivHitungUlangBayar();
    const info = document.getElementById("iv-bayar-info");
    if(info) info.innerHTML = '<b>' + rjdEscapeHtml_(pilih) + '</b> sudah tidak ada di daftar tagihan (lunas atau dibatalkan).';
  }
  ivRenderTujuan();
}

function ivMuatPembayaran(){
  if(IV_KELUAR) return;
  ivPasangKotakRef_();   // v305 (KP-8)
  ivPasangKotakPotongan_();   // @KP-9
  const urut = ++IV_TUJUAN_URUT;
  IV_TUJUAN_GALAT = "";
  ivGalatSplit_("");
  const wadah = document.getElementById("iv-bayar-tujuan");
  if(wadah) wadah.innerHTML = '<p class="iv-buat-info">Memuat daftar tagihan...</p>';
  fetch(IV_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: IV_ID_TOKEN, action: "getTujuanPembayaran" })
  })
  .then(function(r){ return r.json(); })
  .then(function(d){
    if(!d || !d.success){ ivTujuanGagal_(urut, (d && d.error) || "Gagal memuat daftar tagihan."); return; }
    if(urut < IV_TUJUAN_PAKAI) return;
    IV_TUJUAN_PAKAI = urut;
    window.IV_TUJUAN = d.data;
    // Layar split ikut digambar ulang kalau dia yang sedang terbuka -- kalau
    // tidak, sesudah menyimpan daftar tujuannya kosong sampai tab dipindah
    // bolak-balik.
    ivTujuanTiba_();
    ivMuatRiwayat();
  })
  .catch(function(){ ivTujuanGagal_(urut, "Gagal menghubungi server."); });
}

/** Ganti mode tujuan. Pilihan sebelumnya SENGAJA dikosongkan -- membiarkan
 *  pilihan lama tersimpan diam-diam adalah cara paling mudah mencatat uang ke
 *  tujuan yang salah. */
function ivGantiTujuanBayar(mode){
  window.IV_MODE_BAYAR = mode;
  window.IV_PILIH_BAYAR = null;
  document.querySelectorAll(".iv-bayar-mode").forEach(function(b){
    b.classList.toggle("active", b.dataset.mode === mode);
  });
  // Mode "split" punya bentuk formulir yang berbeda: bukan MEMILIH satu tujuan,
  // melainkan MEMBAGI satu jumlah ke banyak tujuan. Dipisah jadi dua panel
  // alih-alih dipaksa ke satu -- formulir yang separuh fieldnya berganti arti
  // tergantung mode adalah formulir yang salah diisi.
  const split = (mode === "split");
  document.getElementById("iv-bayar-tunggal").classList.toggle("hidden", split);
  document.getElementById("iv-bayar-split").classList.toggle("hidden", !split);
  if(split){
    if(!window.IV_ALOKASI) window.IV_ALOKASI = {};
    ivRenderSplit();
    return;
  }
  document.getElementById("iv-bayar-cari").value = "";
  ivRenderTujuan();
  ivHitungUlangBayar();
}

function ivRenderTujuan(){
  ivPasangKotakRef_();   // v305 (KP-8): tab bisa dibuka tanpa memuat ulang dari server
  ivPasangKotakPotongan_();   // @KP-9
  const wadah = document.getElementById("iv-bayar-tujuan");
  if(!wadah || !window.IV_TUJUAN) return;
  const mode = window.IV_MODE_BAYAR || "invoice";
  const cari = (document.getElementById("iv-bayar-cari").value || "").toLowerCase().trim();

  let baris;
  if(mode === "invoice"){
    // v285: pencarian & tampilan memuat PO dan ARTIKEL -- bukti transfer klien
    // menyebut artikel/PO, bukan nomor invoice (gs >= @320 mengirim artikel).
    const daftar = (window.IV_TUJUAN.invoice || []).filter(function(v){
      if(!cari) return true;
      return (v.id + " " + v.idPurchaseOrder + " " + v.namaKlien + " " + (v.artikel || "")).toLowerCase().indexOf(cari) !== -1;
    });
    if(!daftar.length){
      wadah.innerHTML = '<p class="iv-buat-info">' +
        (cari ? "Tidak ada invoice yang cocok." : "Semua invoice sudah lunas.") + '</p>';
      return;
    }
    baris = daftar.map(function(v){
      const dipilih = window.IV_PILIH_BAYAR === v.id;
      return '<label class="iv-kirim-baris' + (dipilih ? " dipilih" : "") + '">' +
        '<input type="radio" name="iv-bayar-tujuan-r" value="' + rjdEscapeHtml_(v.id) + '"' +
          (dipilih ? " checked" : "") + ' onchange="ivPilihTujuan(this.value)"/>' +
        '<span class="iv-kirim-isi">' +
          '<span class="iv-kirim-id">' + rjdEscapeHtml_(v.id) + '</span>' +
          '<span class="iv-kirim-sub">' + rjdEscapeHtml_(v.namaKlien) + ' &#183; ' +
            rjdEscapeHtml_(v.tanggal) + '</span>' +
          '<span class="iv-kirim-sub iv-tujuan-artikel">' + rjdEscapeHtml_(v.idPurchaseOrder || "-") +
            (v.artikel ? ' &#183; ' + rjdEscapeHtml_(v.artikel) : '') + (v.jumlahPcs ? ' &#183; ' + v.jumlahPcs + ' pcs' : '') +
            (v.totalTagihan ? ' &#183; tagihan ' + formatRupiah(v.totalTagihan) : '') + '</span>' +
        '</span>' +
        '<span class="iv-kirim-qty">' + formatRupiah(v.sisa) +
          '<span class="iv-bayar-ket">sisa</span></span>' +
      '</label>';
    }).join("");
  } else {
    const daftar = (window.IV_TUJUAN.order || []).filter(function(v){
      if(!cari) return true;
      return (v.idPurchaseOrder + " " + v.idProforma + " " + v.namaKlien).toLowerCase().indexOf(cari) !== -1;
    });
    if(!daftar.length){
      wadah.innerHTML = '<p class="iv-buat-info">' +
        (cari ? "Tidak ada order yang cocok."
              : "Belum ada order dengan proforma aktif. Terbitkan proforma dulu di halaman Daftar Order.") +
        '</p>';
      return;
    }
    baris = daftar.map(function(v){
      const dipilih = window.IV_PILIH_BAYAR === v.idPurchaseOrder;
      // Yang ditonjolkan adalah KURANG DP, bukan nilai order: itu angka yang
      // sedang ditunggu masuk. Nilai order lengkap ada di dokumen proformanya.
      const kurang = v.kurangDP > 0
        ? formatRupiah(v.kurangDP) + '<span class="iv-bayar-ket">kurang DP</span>'
        : '<span class="iv-bayar-ok">DP lengkap</span>';
      return '<label class="iv-kirim-baris' + (dipilih ? " dipilih" : "") + '">' +
        '<input type="radio" name="iv-bayar-tujuan-r" value="' + rjdEscapeHtml_(v.idPurchaseOrder) + '"' +
          (dipilih ? " checked" : "") + ' onchange="ivPilihTujuan(this.value)"/>' +
        '<span class="iv-kirim-isi">' +
          '<span class="iv-kirim-id">' + rjdEscapeHtml_(v.idProforma) +
            (v.versi > 1 ? ' v' + v.versi : '') + '</span>' +
          '<span class="iv-kirim-sub">' + rjdEscapeHtml_(v.namaKlien) + ' &#183; ' +
            rjdEscapeHtml_(v.idPurchaseOrder) +
            (v.kodeTermin ? ' &#183; ' + rjdEscapeHtml_(v.kodeTermin) : '') + '</span>' +
        '</span>' +
        '<span class="iv-kirim-qty">' + kurang + '</span>' +
      '</label>';
    }).join("");
  }
  wadah.innerHTML = baris;
}

function ivPilihTujuan(nilai){
  window.IV_PILIH_BAYAR = nilai;
  ivRenderTujuan();
  ivHitungUlangBayar();
}

/** Isi otomatis jumlah dengan angka yang PALING MUNGKIN benar, lalu tampilkan
 *  konteksnya. Tetap bisa diubah -- bukti transfer selalu lebih benar daripada
 *  tebakan sistem. */
function ivHitungUlangBayar(hanyaInfo){   // hanyaInfo: daftarnya yang baru, bukan pilihannya -- kotak jumlah dan tombol tidak disentuh
  const mode = window.IV_MODE_BAYAR || "invoice";
  const pilih = window.IV_PILIH_BAYAR;
  const info = document.getElementById("iv-bayar-info");
  const input = document.getElementById("iv-bayar-jumlah");
  const btn = document.getElementById("iv-bayar-simpan");

  if(!pilih || !window.IV_TUJUAN){
    if(info) info.innerHTML = "";
    if(btn){ btn.disabled = true; btn.textContent = "Pilih tujuan pembayaran dulu"; }
    return;
  }
  if(btn && !hanyaInfo){ btn.disabled = false; btn.textContent = "Catat Pembayaran"; }

  let saran = 0, teks = "";
  if(mode === "invoice"){
    const v = (window.IV_TUJUAN.invoice || []).filter(function(x){ return x.id === pilih; })[0];
    if(!v) return;
    saran = v.sisa;
    teks = '<b>' + rjdEscapeHtml_(v.id) + '</b> &#183; ' + rjdEscapeHtml_(v.namaKlien) +
      '<br/>Nilai transfer ' + formatRupiah(v.nilaiTransfer) +
      ' &#183; sudah dibayar ' + formatRupiah(v.sudahDibayar) +
      ' &#183; <b>sisa ' + formatRupiah(v.sisa) + '</b>';
  } else {
    const v = (window.IV_TUJUAN.order || []).filter(function(x){ return x.idPurchaseOrder === pilih; })[0];
    if(!v) return;
    saran = v.kurangDP;
    teks = '<b>' + rjdEscapeHtml_(v.idProforma) + '</b> &#183; ' + rjdEscapeHtml_(v.namaKlien) +
      '<br/>Nilai order ' + formatRupiah(v.nilaiProforma) +
      ' &#183; DP diminta ' + formatRupiah(v.nilaiDPDiminta) +
      ' &#183; sudah masuk ' + formatRupiah(v.uangMukaMasuk) +
      (v.kurangDP > 0 ? ' &#183; <b>kurang ' + formatRupiah(v.kurangDP) + '</b>' : '') +
      (v.jatuhTempoDP ? '<br/>Jatuh tempo DP: ' + rjdEscapeHtml_(v.jatuhTempoDP) : '');
  }
  if(info) info.innerHTML = teks;
  // Hanya diisikan kalau kolomnya masih kosong -- kalau staf sudah mengetik
  // angka dari bukti transfer, menimpanya adalah cara cepat mencatat angka
  // yang salah.
  if(input && !hanyaInfo && !input.value && saran > 0) input.value = saran;
  // @KP-9: ringkasan potongan menyebut SISA tujuan terpilih, jadi ia harus
  // disegarkan setiap tujuan berubah -- bukan hanya saat kotak potongan diketik.
  if(typeof ivPotonganUbah_ === "function") ivPotonganUbah_();
}

function ivSimpanPembayaran(){
  const mode = window.IV_MODE_BAYAR || "invoice";
  const pilih = window.IV_PILIH_BAYAR;
  const status = document.getElementById("iv-bayar-status");
  const btn = document.getElementById("iv-bayar-simpan");
  if(!pilih){ status.textContent = "Pilih tujuan pembayaran dulu."; return; }

  // @K17 PB-5 (v362): dibulatkan ke SEN di sini juga -- server (gs >= @386) membulatkan sebelum
  // membandingkan dengan sisa tagihan, dan layar tidak boleh mengirim 0,1+0,2.
  const jumlah = Math.round((Number(document.getElementById("iv-bayar-jumlah").value) || 0) * 100) / 100;
  const tanggal = document.getElementById("iv-bayar-tanggal").value;
  if(jumlah <= 0){ status.textContent = "Jumlah dibayar harus lebih besar dari nol."; return; }
  if(!tanggal){ status.textContent = "Tanggal bayar wajib diisi."; return; }
  // 26 Nov 2026: potongan yang ditolak ringkasan juga ditolak tombolnya -- dulu mode tunggal mengirim apa saja dan
  // menunggu server (ongkir > 10% / ke uang muka / biaya transfer > 25.000).
  // 27 Nov 2026: semua bagian potongan (baris pertama + jenis tambahan), pemeriksa yang sama dengan ringkasan (ivRinciSalah_).
  const bagianTunggal = ivPotBagian_("tunggal");
  const salahPot = ivRinciSalah_(bagianTunggal, mode, ivNilaiTujuanTerpilih_(),
    { wajibJenis: ivPotLain_("tunggal").some(function(x){ return Math.round(Number(x.jumlah) || 0) > 0; }) });
  if(salahPot){ status.innerHTML = '<span class="iv-bayar-galat">' + rjdEscapeHtml_(salahPot) + '</span>'; return; }

  const alokasi = {};
  alokasi[(mode === "invoice" ? "INV:" : "PO:") + pilih] = jumlah;
  const payload = {
    tujuan: mode,
    jumlahDibayar: jumlah,
    tanggalBayar: tanggal,
    metodeBayar: document.getElementById("iv-bayar-metode").value || "",
    noReferensi: ((document.getElementById("iv-bayar-ref") || {}).value || "").trim(),   // v305 (KP-8)
    catatan: document.getElementById("iv-bayar-catatan").value || "",
    // @KP-9: potongan biaya transfer. Backend menutup tagihan dengan
    // (Jumlah Dibayar + Potongan) tapi memasukkan HANYA Jumlah Dibayar ke buku kas.
    potongan: Math.round(Number((document.getElementById("iv-bayar-potongan") || {}).value) || 0),
    jenisPotongan: ((document.getElementById("iv-bayar-jenispotongan") || {}).value || "").trim(),
    kunciKirim: ivKunciKirim_(alokasi, tanggal)   // v305 (KP-2), gs >= @338
  };
  if(mode === "invoice") payload.idInvoice = pilih; else payload.idPurchaseOrder = pilih;
  ivPotPayload_("tunggal", payload);   // 27 Nov 2026: potonganRinci + kurangTerimaQty kalau ada; tanpa itu payload lama persis

  btn.disabled = true;
  status.textContent = "Menyimpan...";

  fetch(IV_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: IV_ID_TOKEN, action: "simpanPembayaran", payload: payload })
  })
  .then(function(r){ return r.json(); })
  .then(function(d){
    btn.disabled = false;
    if(!d || !d.success){
      status.innerHTML = '<span class="iv-bayar-galat">' +
        rjdEscapeHtml_((d && d.error) || "Gagal menyimpan pembayaran.") + '</span>';
      return;
    }
    const h = d.data || {};
    IV_KUNCI_KIRIM = "";   // v305: form berikutnya = kunci baru
    let pesan = (h.sudahTercatat ? "Sudah tercatat sebelumnya sebagai " : "Tersimpan sebagai ") + h.idPelunasan + ".";
    if(h.statusInvoice) pesan += " Status invoice sekarang: " + h.statusInvoice +
      " (sisa " + formatRupiah(h.sisaInvoice || 0) + ").";
    if(h.saldoUangMuka !== undefined) pesan += " Uang muka order: " + formatRupiah(h.uangMukaTotal || 0) +
      ", belum tertagih " + formatRupiah(h.saldoUangMuka || 0) + ".";
    // Peringatan backend ditampilkan UTUH, tidak diringkas: isinya justru hal
    // yang perlu diperiksa manusia (kelebihan bayar, proforma belum terbit).
    const warn = (h.peringatan || []).map(function(w){
      return '<div class="iv-bayar-warn">' + rjdEscapeHtml_(w) + '</div>';
    }).join("");
    status.innerHTML = '<span class="iv-bayar-ok">' + rjdEscapeHtml_(pesan) + '</span>' + warn;

    document.getElementById("iv-bayar-jumlah").value = "";
    document.getElementById("iv-bayar-catatan").value = "";
    const refEl = document.getElementById("iv-bayar-ref"); if(refEl) refEl.value = "";
    // @KP-9: potongan & jenisnya ikut dikosongkan. Potongan yang tertinggal di
    // kotak akan menempel diam-diam ke pembayaran BERIKUTNYA -- dan pembayaran
    // berikutnya biasanya tidak kena biaya transfer.
    const potEl = document.getElementById("iv-bayar-potongan"); if(potEl) potEl.value = "0";
    const jenEl = document.getElementById("iv-bayar-jenispotongan"); if(jenEl) jenEl.value = "";
    // 27 Nov 2026: jenis tambahan & bantu hitung kurang terima ikut dikosongkan -- alasannya sama dengan kotak potongannya.
    window.IV_POT_LAIN = {};
    ["iv-bayar-ktqty", "iv-bayar-ktharga"].forEach(function(id){ const el = document.getElementById(id); if(el) el.value = ""; });
    if(potEl) potEl.dataset.otomatis = "";
    window.IV_POT_JENIS1 = null;
    if(typeof ivPotonganUbah_ === "function") ivPotonganUbah_();
    window.IV_PILIH_BAYAR = null;
    // Daftar tujuan & daftar piutang sama-sama dimuat ulang: angka sisa di
    // keduanya baru saja berubah, dan daftar yang basi di layar keuangan lebih
    // berbahaya daripada layar yang berkedip sebentar.
    window.IV_DAFTAR = null;   // v308 (AUDIT-KEUANGAN K8 KF-1): dulu IV_DATA -- variabel hantu (ditulis 3x, tidak pernah dibaca); daftar piutang tidak pernah dimuat ulang sesudah bayar
    ivTujuanBerubah_();
    ivMuat();
  })
  .catch(function(e){
    // v305 (AUDIT-KEUANGAN K2 KP-4): JAWABAN TIDAK SAMPAI != PERMINTAAN GAGAL. "Failed to fetch"
    // dari Apps Script hampir selalu berarti servernya SUDAH menulis. Dulu: tombol hidup lagi,
    // tulisan "gagal", formulir masih terisi -- undangan mencatat uang dua kali. Kini tombol tetap
    // hidup, tapi kunci kirimnya SAMA: Simpan lagi = server menjawab baris yang sudah ada (gs @338),
    // dan daftar dimuat ulang supaya barisnya terlihat dulu.
    btn.disabled = false;
    if(ivGalatJaringan_(e)){
      status.innerHTML = '<span class="iv-bayar-warn">Jawaban server tidak sampai &#8212; pembayarannya MUNGKIN sudah tercatat. ' +
        'Riwayat di bawah dimuat ulang: periksa dulu apakah barisnya sudah ada. Kalau belum, tekan Simpan lagi &#8212; ' +
        'permintaan ulang dengan formulir yang sama tidak dicatat dua kali.</span>';
      ivTujuanBerubah_();
      return;
    }
    status.innerHTML = '<span class="iv-bayar-galat">' + rjdEscapeHtml_((e && e.message) || "Gagal menyimpan pembayaran.") + '</span>';
  });
}

function ivMuatRiwayat(){
  const wadah = document.getElementById("iv-bayar-riwayat");
  if(!wadah) return;
  wadah.innerHTML = '<p class="iv-buat-info">Memuat riwayat...</p>';
  fetch(IV_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: IV_ID_TOKEN, action: "getRiwayatPembayaran", batas: 30 })
  })
  .then(function(r){ return r.json(); })
  .then(function(d){
    if(!d || !d.success){
      wadah.innerHTML = '<div class="iv-buat-galat">' +
        rjdEscapeHtml_((d && d.error) || "Gagal memuat riwayat.") + '</div>';
      return;
    }
    const daftar = (d.data && d.data.daftar) || [];
    if(!daftar.length){ wadah.innerHTML = '<p class="iv-buat-info">Belum ada pembayaran tercatat.</p>'; return; }
    wadah.innerHTML =
      '<div class="iv-tabelwrap"><table class="iv-tabel iv-riwayat-tabel"><thead><tr>' +
        '<th>ID</th><th>Tanggal</th><th>Tujuan</th><th class="num">Jumlah</th><th>Metode</th><th/>' +
      '</tr></thead><tbody>' +
      daftar.map(function(v){
        const tujuan = v.tujuan === "order"
          ? '<span class="iv-status bahaya">Uang Muka</span><div class="iv-sub">' + rjdEscapeHtml_(v.idPurchaseOrder) + '</div>'
          : '<span class="iv-status belum">Invoice</span><div class="iv-sub">' + rjdEscapeHtml_(v.idInvoice) + '</div>';
        return '<tr>' +
          '<td class="iv-nomor">' + rjdEscapeHtml_(v.idPelunasan || "-") + '</td>' +
          '<td class="iv-tgl">' + rjdEscapeHtml_(v.tanggal || "-") + '</td>' +
          '<td>' + tujuan + '</td>' +
          // @K17 PB-8 (v362, gs >= @389): potongan (biaya transfer) ikut tampil. Dulu Rp 9.947.500
          // untuk tagihan Rp 9.950.000 tampil tanpa penjelasan, dan invoice-nya "Lunas".
          '<td class="num' + (v.jumlah < 0 ? ' iv-negatif' : '') + '">' + formatRupiah(v.jumlah) +
            (Number(v.potongan) ? '<div class="iv-sub iv-riw-potongan">' + (Number(v.potongan) < 0 ? '&#8722; ' : '+ ') + 'potongan ' + formatRupiah(Math.abs(Number(v.potongan))) +
              // 27 Nov 2026 (gs >= @479): baris berpotongan beberapa jenis membawa rincianPotongan -- ditampilkan per jenis, bukan teks mentah.
              (Array.isArray(v.rincianPotongan) && v.rincianPotongan.length > 1
                ? ' (' + v.rincianPotongan.map(function(b){ return rjdEscapeHtml_(b.jenis) + ' ' + formatRupiah(Math.abs(Number(b.jumlah) || 0)); }).join(' + ') + ')'
                : (v.jenisPotongan ? ' (' + rjdEscapeHtml_(v.jenisPotongan) + ')' : '')) + '</div>' : '') + '</td>' +
          '<td>' + rjdEscapeHtml_(v.metode || "-") +
          (v.noReferensi ? '<div class="iv-sub">' + rjdEscapeHtml_(v.noReferensi) + '</div>' : '') +
          (v.pembalik ? '<div class="iv-sub">' + rjdEscapeHtml_(v.catatan || "pembalik") + '</div>' : '') + '</td>' +
          // v281: "Hapus" -> "Koreksi" (baris pembalik, bukan deleteRow). Baris
          // pembalik dan baris yang sudah dikoreksi tidak punya tautan.
          '<td>' + (v.pembalik
            ? '<span class="iv-status batal">pembalik</span>'
            : v.dibalikOleh
              ? '<span class="iv-sub">dikoreksi: ' + rjdEscapeHtml_(v.dibalikOleh) + '</span>'
              : (v.bisaDihapus
                ? '<a href="#" class="iv-hapus-link" data-id="' + rjdEscapeHtml_(v.idPelunasan) + '" data-sebut="' + rjdEscapeHtml_([v.tanggal, formatRupiah(v.jumlah), v.idInvoice || v.idPurchaseOrder].filter(Boolean).join(" \u00b7 ")) + '" onclick="ivHapusPembayaran(this.dataset.id, this.dataset.sebut); return false;">Koreksi</a>'
                : '')) + '</td>' +
        '</tr>';
      }).join("") +
      '</tbody></table></div>';
  })
  .catch(function(){ wadah.innerHTML = '<div class="iv-buat-galat">Gagal menghubungi server.</div>'; });
}

/** Penghapusan diberi peringatan yang menyebut AKIBATNYA, bukan sekadar
 *  "yakin?". Menghapus baris menurunkan Total Dibayar dan bisa mengembalikan
 *  invoice yang sudah Lunas jadi piutang -- itu yang perlu diketahui sebelum
 *  menekan, bukan sesudah. */
/* 15 Des 2026: satu kartu melayang (rjdKartu_) menggantikan kotak konfirmasi + kotak alasan + kotak pesan peramban. Alasannya tidak lagi
 * berisi "salah input" sejak awal: kotak kosong lebih aman daripada isian otomatis yang dibiarkan. Batal / tutup kartu = tidak ada yang berubah
 * (@K17 RA-7 v362). Penolakan server dan jawaban yang tidak sampai tampil di kartu, alasannya utuh. */
function ivHapusPembayaran(id, sebut){
  if(!id) return;
  // v281: KOREKSI = baris pembalik bernilai negatif (gs >= @316). Baris asli
  // tetap ada sebagai jejak; nama fungsi & aksi dipertahankan untuk kompatibilitas.
  rjdKartu_({ id: "iv-koreksi-bayar", judul: "Koreksi pembayaran", siapa: '<b>' + rjdEscapeHtml_(id) + '</b>' + (sebut ? ' &#183; ' + rjdEscapeHtml_(sebut) : ''),
    ket: "Baris <b>pembalik</b> bernilai negatif dicatat; baris aslinya tetap ada sebagai jejak. Total Dibayar turun sebesar jumlah ini, dan invoice yang Lunas " +
      "bisa kembali belum lunas. Lakukan hanya untuk memperbaiki salah input.",
    isian: [{ nama: "alasan", label: "Alasan koreksi", min: 5, maks: 300, petunjuk: "mis. salah input nominal" }], tombol: "Koreksi pembayaran", bahaya: true,
    kirim: function (n) { return ivKoreksiKirim_(id, n.alasan); }, diLuar: function (t) { alert(t); } });
}
function ivKoreksiKirim_(id, alasan){
  return ivKirimTulis_({ action: "hapusPembayaran", idPelunasan: id, alasan: alasan })   // v308 (KF-3)
  .then(function(d){
    window.IV_DAFTAR = null;   // v308 (AUDIT-KEUANGAN K8 KF-1): dulu IV_DATA -- variabel hantu (ditulis 3x, tidak pernah dibaca); daftar piutang tidak pernah dimuat ulang sesudah bayar
    ivTujuanBerubah_();
    ivMuat();
    return true;
  })
  .catch(function(e){
    // v308 (KF-3): koreksiPembayaran_ idempoten & terkunci di server -- kalau jawaban tidak sampai, cukup baca ulang.
    if (ivGalatJaringan_(e)) return ivSesudahPutus_("koreksi " + id);
    return (e && e.message) || "Gagal menghapus.";
  });
}

/* ============================================================
 * MODE SPLIT -- satu transfer, banyak tujuan
 * ============================================================
 * Kasus nyata yang melahirkannya: PT Bahagia Bervisi Mulia mentransfer
 * Rp 27.600.000 sekaligus, sementara ada tujuh invoice terbuka dan kolom
 * Berita di bukti transfernya kosong. Tidak ada kombinasi invoice yang
 * berjumlah persis segitu -- artinya itu pembayaran sebagian yang nilainya
 * ditentukan klien, dan RJD yang harus memutuskan alokasinya.
 *
 * ============================================================
 * ATURAN YANG DITEGAKKAN DI LAYAR INI
 * ============================================================
 * Tombol simpan TIDAK AKTIF sampai sisa yang belum dialokasikan PERSIS NOL.
 * Bukan sekadar galak: kalau sebagian dana boleh dibiarkan menggantung, uang
 * itu ada di rekening tapi tidak ada di sistem mana pun -- dan uang yang tidak
 * bisa ditunjukkan ada di mana adalah masalah yang jauh lebih besar daripada
 * satu formulir yang rewel.
 *
 * Kalau memang ada sisa yang belum ada tagihannya, sisa itu dialokasikan
 * sebagai UANG MUKA ke ordernya -- daftar di layar ini memuat invoice DAN
 * order, justru supaya jalan keluar itu selalu tersedia.
 * ============================================================ */

/** Isi otomatis FIFO: invoice TERTUA lebih dulu, sampai dana habis.
 *  Aturan yang sama dengan alokasi uang muka di backend & dengan urutan aging
 *  piutang -- supaya "kenapa invoice ini yang dibayar duluan" selalu punya
 *  jawaban yang sama di seluruh sistem. Hasilnya tetap bisa diubah tangan. */
function ivSplitOtomatis(){
  const total = Math.round(Number(document.getElementById("iv-split-total").value) || 0);   // v308 (KF-4)
  const status = document.getElementById("iv-split-status");
  if(total <= 0){ status.textContent = "Isi total transfer dulu."; return; }
  // Daftarnya belum ada = belum tahu, bukan "seluruh invoice klien ini sudah tertutup".
  if(!window.IV_TUJUAN){ status.textContent = "Daftar tagihan belum selesai dimuat. Coba lagi sebentar."; return; }

  // KLIEN WAJIB DIPILIH sebelum isi otomatis boleh jalan.
  //
  // Versi pertama fitur ini mengisi dari invoice tertua LINTAS SEMUA KLIEN --
  // dan itu lubang serius: transfer dari klien A bisa terisi otomatis ke
  // invoice klien B hanya karena invoice B kebetulan lebih tua. Uangnya
  // menutup piutang yang salah, dan tidak ada gejala apa pun sampai salah satu
  // klien menagih rekap.
  //
  // Menolak jalan (bukan diam-diam memakai klien pertama) disengaja: menebak
  // di tempat yang menentukan ke mana uang jatuh adalah persis kesalahan yang
  // sedang ditutup.
  const klien = document.getElementById("iv-split-klien").value;
  if(!klien){
    status.innerHTML = '<span class="iv-bayar-galat">Pilih klien dulu. ' +
      'Isi otomatis mengurutkan invoice dari yang tertua, dan tanpa klien ' +
      'urutan itu bisa mencampur invoice milik klien lain.</span>';
    return;
  }

  window.IV_ALOKASI = {};
  window.IV_POTONGAN = {};   // @KP-9: dikosongkan BERSAMA alokasinya -- potongan yang tertinggal akan menempel ke transfer berikutnya
  window.IV_POT_LAIN = {};   // 27 Nov 2026: jenis potongan tambahan ikut, alasannya sama
  let sisa = total;
  ((window.IV_TUJUAN && window.IV_TUJUAN.invoice) || []).forEach(function(v){
    if(sisa <= 0) return;
    if(v.idKlien !== klien) return;
    const pakai = Math.min(v.sisa, sisa);
    if(pakai > 0){ window.IV_ALOKASI["INV:" + v.id] = pakai; sisa -= pakai; }
  });

  ivRenderSplit();
  if(sisa > 0){
    // Sisa BUKAN kegagalan -- itu keadaan yang harus dilihat: dana klien ini
    // melebihi seluruh tagihannya yang terbuka. Jalan keluarnya mengalokasikan
    // sisa itu sebagai uang muka ke ordernya, dan kalimat ini yang menunjukkan
    // jalan itu.
    status.innerHTML = '<span class="iv-bayar-warn">Sisa ' + formatRupiah(sisa) +
      ' belum teralokasi &#8212; seluruh invoice terbuka klien ini sudah tertutup. ' +
      'Alokasikan sisanya sebagai uang muka order di bawah.</span>';
  } else {
    status.textContent = "";
  }
}

/** Daftar klien untuk penyaring, dari invoice DAN order sekaligus. Pilihan
 *  yang sedang aktif dipertahankan supaya penyaring tidak lompat balik ke
 *  "semua" tiap kali daftarnya digambar ulang. */
function ivIsiPilihanKlienSplit(){
  const sel = document.getElementById("iv-split-klien");
  if(!sel || !window.IV_TUJUAN) return;
  const peta = {};
  (window.IV_TUJUAN.invoice || []).forEach(function(v){ if(v.idKlien) peta[v.idKlien] = v.namaKlien || v.idKlien; });
  (window.IV_TUJUAN.order || []).forEach(function(v){ if(v.idKlien) peta[v.idKlien] = v.namaKlien || v.idKlien; });

  const terpilih = sel.value;
  const kunci = Object.keys(peta).sort(function(a, b){
    return String(peta[a]).localeCompare(String(peta[b]));
  });
  sel.innerHTML = '<option value="">Semua klien (isi manual)</option>' +
    kunci.map(function(k){
      return '<option value="' + rjdEscapeHtml_(k) + '"' + (k === terpilih ? " selected" : "") +
        '>' + rjdEscapeHtml_(peta[k]) + '</option>';
    }).join("");
}

/** Ganti klien MENGOSONGKAN alokasi yang sudah diisi. Alokasi milik klien
 *  sebelumnya yang tertinggal di layar baru adalah cara paling halus membuat
 *  transfer lintas klien tanpa sadar -- backend akan menolaknya, tapi jauh
 *  lebih baik tidak sampai terbentuk. */
function ivGantiKlienSplit(){
  const adaIsi = Object.keys(window.IV_ALOKASI || {}).length > 0;
  if(adaIsi && !window.confirm("Ganti klien akan mengosongkan alokasi yang sudah diisi. Lanjutkan?")){
    ivIsiPilihanKlienSplit(); // kembalikan tampilan penyaring ke pilihan lama
    return;
  }
  window.IV_ALOKASI = {};
  window.IV_POTONGAN = {};   // @KP-9: dikosongkan BERSAMA alokasinya -- potongan yang tertinggal akan menempel ke transfer berikutnya
  window.IV_POT_LAIN = {};   // 27 Nov 2026: jenis potongan tambahan ikut, alasannya sama
  document.getElementById("iv-split-status").textContent = "";
  ivRenderSplit();
}

function ivSplitKosongkan(){
  window.IV_ALOKASI = {};
  window.IV_POTONGAN = {};   // @KP-9: dikosongkan BERSAMA alokasinya -- potongan yang tertinggal akan menempel ke transfer berikutnya
  window.IV_POT_LAIN = {};   // 27 Nov 2026: jenis potongan tambahan ikut, alasannya sama
  ivRenderSplit();
}

function ivSetAlokasi(kunci, nilai){
  // v308 (AUDIT-KEUANGAN K8 KF-4): rupiah dibulatkan -- 12500000.5 dari tempel/roda mouse membuat sisa -0,5,
  // tampil "Kelebihan alokasi Rp 0" dan tombol mati permanen karena `sisa === 0` pada pecahan.
  const n = Math.round(Number(nilai) || 0);
  if(!window.IV_ALOKASI) window.IV_ALOKASI = {};
  if(n > 0) window.IV_ALOKASI[kunci] = n; else delete window.IV_ALOKASI[kunci];
  ivSplitSelaraskanBaris_(kunci);   // 27 Nov 2026: kotak potongan baris ini muncul/hilang tanpa menggambar ulang daftar
  ivHitungSisaSplit();
}

/** 27 Nov 2026: baris split mengikuti alokasinya TANPA menggambar ulang daftar. ivRenderSplit hanya menggambar kotak potongan
 *  (.iv-split-pot) dan wadah jenis tambahan (.iv-split-potlain) untuk baris yang SUDAH beralokasi saat digambar, sementara kotak
 *  alokasi memanggil ivSetAlokasi -- yang sengaja tidak menggambar ulang (komentar ivHitungSisaSplit). Akibatnya alokasi yang
 *  DIKETIK tangan tidak memunculkan kotak potongannya sampai sesuatu kebetulan memanggil ivRenderSplit (tombol Sisa, isi otomatis,
 *  ganti klien, cari). Di sini elemennya disisipkan / dicabut di baris itu saja: kotak alokasi yang sedang diketik tidak disentuh,
 *  jadi fokusnya tetap. IDEMPOTEN (menyamakan DOM dengan IV_ALOKASI, bukan membandingkan sebelum-sesudah): delapan ketukan
 *  "39350000" tetap satu kotak. Markup-nya dari fungsi yang SAMA dengan ivRenderSplit (ivSplitPotKotakHtml_, ivPotSplitHtml_).
 *  Sengaja TIDAK menyentuh IV_POTONGAN / IV_POT_LAIN saat alokasi dikosongkan -- sama dengan ivRenderSplit, yang juga menyembunyikan
 *  kotaknya tanpa menghapus isinya; ivSimpanSplit hanya mengirim baris beralokasi. Baris yang tersaring (cari / klien) tidak ada
 *  di DOM: render berikutnya menggambarnya dari IV_ALOKASI. */
function ivSplitSelaraskanBaris_(kunci){
  const wadah = document.getElementById("iv-split-daftar");
  if(!wadah) return;
  const milik = function(sel){ return [].filter.call(wadah.querySelectorAll(sel), function(el){ return el.dataset.kunci === kunci; })[0]; };
  const baris = milik(".iv-split-baris");
  if(!baris) return;
  const terisi = !!(window.IV_ALOKASI || {})[kunci];
  baris.classList.toggle("terisi", terisi);
  if(kunci.indexOf("INV:") !== 0) return;   // uang muka order tidak punya kotak potongan -- sama dengan ivRenderSplit
  const pot = baris.querySelector(".iv-split-pot"), lain = milik(".iv-split-potlain"), alok = baris.querySelector(".iv-split-input");
  if(terisi){
    if(!pot && alok) alok.insertAdjacentHTML("afterend", ivSplitPotKotakHtml_(kunci));
    if(!lain) baris.insertAdjacentHTML("afterend", ivPotSplitHtml_(kunci, kunci.slice(4)));
  } else {
    if(pot) pot.remove();
    if(lain) lain.remove();
  }
}

/** Hitung ulang sisa TANPA menggambar ulang daftar. Dipisah dari ivRenderSplit
 *  karena menggambar ulang saat orang sedang mengetik akan merebut fokus dari
 *  kolom yang sedang diisi -- angka jadi terpotong di tengah pengetikan. */
function ivHitungSisaSplit(){
  const total = Math.round(Number(document.getElementById("iv-split-total").value) || 0);   // v308 (KF-4)
  const alokasi = window.IV_ALOKASI || {};
  let dipakai = 0;
  Object.keys(alokasi).forEach(function(k){ dipakai += Number(alokasi[k]) || 0; });
  const sisa = total - dipakai;

  const el = document.getElementById("iv-split-sisa");
  const btn = document.getElementById("iv-split-simpan");
  const jml = Object.keys(alokasi).length;

  let kelas = "iv-split-sisa", teks;
  if(total <= 0){
    teks = "Isi total transfer, lalu bagikan ke tujuan di bawah.";
  } else if(sisa === 0 && jml > 0){
    kelas += " pas";
    teks = "Pas. " + jml + " tujuan, total " + formatRupiah(total) + ".";
  } else if(sisa > 0){
    kelas += " kurang";
    teks = "Belum teralokasi: " + formatRupiah(sisa) + " dari " + formatRupiah(total) + ".";
  } else {
    kelas += " lebih";
    teks = "Kelebihan alokasi " + formatRupiah(Math.abs(sisa)) + " dari total transfer.";
  }
  el.className = kelas;
  el.textContent = teks;

  const boleh = (total > 0 && sisa === 0 && jml > 0);
  btn.disabled = !boleh;
  btn.textContent = boleh
    ? "Catat " + jml + " Pembayaran (" + formatRupiah(total) + ")"
    : "Alokasi harus pas dulu";
}

/** v308 (KF-6): escape untuk literal string JS di dalam atribut HTML (onclick/oninput) -- sisa terakhir pola
 *  yang di tempat lain sudah diganti data-*. ID dibuat generator, tapi pola ini dua kali jadi sebab bug di berkas ini. */
function ivAttr_(v){
  return String(v == null ? "" : v).replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
/** Daftar split digambar ulang karena daftarnya yang baru tiba, bukan karena orangnya: kotak yang sedang diketik tetap terfokus. */
function ivSplitTetapFokus_(gambar){
  const wadah = document.getElementById("iv-split-daftar"), el = document.activeElement;
  const grup = wadah && el && wadah.contains(el) ? el.closest("[data-kunci]") : null;
  const isian = function(g){ return [].slice.call(g.querySelectorAll("input, select, button")); };
  const kunci = grup && grup.dataset.kunci, kelas = grup && grup.classList[0], ke = grup ? isian(grup).indexOf(el) : -1;
  gambar();
  if(ke < 0) return;
  const baru = [].filter.call(wadah.querySelectorAll("." + kelas), function(g){ return g.dataset.kunci === kunci; })[0], kotak = baru && isian(baru)[ke];
  if(!kotak) return;
  kotak.focus({ preventScroll: true });
  if(kotak.tagName === "INPUT"){ const v = kotak.value; kotak.value = ""; kotak.value = v; }   // kursornya di belakang angka, bukan di depannya
}
function ivRenderSplit(){
  const wadah = document.getElementById("iv-split-daftar");
  if(!wadah) return;
  const totalEl = document.getElementById("iv-split-total");
  if(totalEl && !totalEl.step) totalEl.step = "1";   // v308 (KF-4): markup total ada di template, step dipasang dari sini
  if(!window.IV_TUJUAN){ wadah.innerHTML = IV_TUJUAN_GALAT || '<p class="iv-buat-info">Memuat...</p>'; return; }

  ivIsiPilihanKlienSplit();

  const alokasi = window.IV_ALOKASI || {};
  const cari = (document.getElementById("iv-split-cari").value || "").toLowerCase().trim();
  const klien = document.getElementById("iv-split-klien").value;
  const cocok = function(teks){ return !cari || teks.toLowerCase().indexOf(cari) !== -1; };
  // Penyaring klien berlaku ke SELURUH daftar, bukan cuma ke isi otomatis.
  // Menyembunyikan baris milik klien lain menutup lubangnya sejak di mata,
  // bukan cuma di tombol -- pengisian manual sama rawannya.
  const klienCocok = function(v){ return !klien || v.idKlien === klien; };

  const barisInvoice = (window.IV_TUJUAN.invoice || [])
    .filter(klienCocok)
    .filter(function(v){ return cocok(v.id + " " + v.idPurchaseOrder + " " + v.namaKlien + " " + (v.artikel || "")); })
    .map(function(v){
      const kunci = "INV:" + v.id;
      const nilai = alokasi[kunci] || "";
      // data-kunci: ivSplitSelaraskanBaris_ menemukan barisnya saat alokasi diketik (27 Nov 2026)
      return '<div class="iv-split-baris' + (nilai ? " terisi" : "") + '" data-kunci="' + rjdEscapeHtml_(kunci) + '">' +
        '<div class="iv-split-isi">' +
          '<span class="iv-kirim-id">' + rjdEscapeHtml_(v.id) + '</span>' +
          '<span class="iv-kirim-sub">' + rjdEscapeHtml_(v.namaKlien) + ' &#183; ' +
            rjdEscapeHtml_(v.tanggal) + ' &#183; sisa ' + formatRupiah(v.sisa) + '</span>' +
          '<span class="iv-kirim-sub iv-tujuan-artikel">' + rjdEscapeHtml_(v.idPurchaseOrder || "-") +   // v285
            (v.artikel ? ' &#183; ' + rjdEscapeHtml_(v.artikel) : '') + '</span>' +
        '</div>' +
        '<input class="iv-split-input" type="number" min="0" step="1" placeholder="0" value="' + nilai + '"' +
          ' oninput="ivSetAlokasi(\'' + ivAttr_(kunci) + '\', this.value)"/>' +
        // @KP-9: kotak potongan per baris, muncul HANYA setelah barisnya terisi --
        // kotak potongan pada baris yang belum dialokasikan cuma derau, dan derau
        // di form uang membuat orang berhenti membaca.
        (nilai ? ivSplitPotKotakHtml_(kunci) : '') +
        '<button class="iv-split-penuh" type="button" title="Isi sebesar sisa tagihan"' +
          ' onclick="ivIsiPenuh(\'' + ivAttr_(kunci) + '\', ' + (Number(v.sisa) || 0) + ')">Sisa</button>' +
      '</div>' +
      // 27 Nov 2026: jenis potongan tambahan baris ini (mis. ongkir DAN kurang terima dari satu transfer) -- di BAWAH barisnya,
      // bukan di dalam deret flex-nya; hanya untuk baris yang sudah dialokasikan, sama dengan kotak potongannya.
      (nilai ? ivPotSplitHtml_(kunci, v.id) : '');
    }).join("");

  const barisOrder = (window.IV_TUJUAN.order || [])
    .filter(klienCocok)
    .filter(function(v){ return cocok(v.idPurchaseOrder + " " + v.idProforma + " " + v.namaKlien); })
    .map(function(v){
      const kunci = "PO:" + v.idPurchaseOrder;
      const nilai = alokasi[kunci] || "";
      return '<div class="iv-split-baris' + (nilai ? " terisi" : "") + '" data-kunci="' + rjdEscapeHtml_(kunci) + '">' +
        '<div class="iv-split-isi">' +
          '<span class="iv-kirim-id">' + rjdEscapeHtml_(v.idProforma) + '</span>' +
          '<span class="iv-kirim-sub">' + rjdEscapeHtml_(v.namaKlien) + ' &#183; ' +
            rjdEscapeHtml_(v.idPurchaseOrder) +
            (v.kurangDP > 0 ? ' &#183; kurang DP ' + formatRupiah(v.kurangDP) : ' &#183; DP lengkap') +
          '</span>' +
        '</div>' +
        '<input class="iv-split-input" type="number" min="0" step="1" placeholder="0" value="' + nilai + '"' +
          ' oninput="ivSetAlokasi(\'' + ivAttr_(kunci) + '\', this.value)"/>' +
        '<button class="iv-split-penuh" type="button" title="Isi sebesar kekurangan DP"' +
          ' onclick="ivIsiPenuh(\'' + ivAttr_(kunci) + '\', ' + (Number(v.kurangDP) || 0) + ')">DP</button>' +
      '</div>';
    }).join("");

  // 13 Des 2026: daftarnya kini dimuat ulang juga selagi orangnya mengisi. Alokasi yang tujuannya sudah tidak ada di sana tetap dihitung dan tetap
  // dikirim (Simpan lagi sesudah jawabannya hilang bergantung pada itu), jadi barisnya tetap terlihat dan bisa dikosongkan, saringan apa pun.
  const ada = {};
  (window.IV_TUJUAN.invoice || []).forEach(function(v){ ada["INV:" + v.id] = true; });
  (window.IV_TUJUAN.order || []).forEach(function(v){ ada["PO:" + v.idPurchaseOrder] = true; });
  const barisHilang = Object.keys(alokasi).filter(function(k){ return !ada[k]; }).map(function(k){
    const inv = k.indexOf("INV:") === 0, id = k.slice(inv ? 4 : 3);
    return '<div class="iv-split-baris terisi" data-kunci="' + rjdEscapeHtml_(k) + '">' +
        '<div class="iv-split-isi"><span class="iv-kirim-id">' + rjdEscapeHtml_(id) + '</span></div>' +
        '<input class="iv-split-input" type="number" min="0" step="1" placeholder="0" value="' + alokasi[k] + '"' +
          ' oninput="ivSetAlokasi(\'' + ivAttr_(k) + '\', this.value)"/>' +
        (inv ? ivSplitPotKotakHtml_(k) : '') +
      '</div>' + (inv ? ivPotSplitHtml_(k, id) : '');
  }).join("");

  wadah.innerHTML =
    (barisHilang ? '<div class="iv-split-grup">Sudah tidak ada di daftar tagihan (lunas atau dibatalkan)</div>' + barisHilang : '') +
    (barisInvoice ? '<div class="iv-split-grup">Invoice belum lunas</div>' + barisInvoice : '') +
    (barisOrder ? '<div class="iv-split-grup">Uang muka order (proforma)</div>' + barisOrder : '') +
    ((!barisInvoice && !barisOrder) ? '<p class="iv-buat-info">Tidak ada tujuan yang cocok.</p>' : '');

  ivHitungSisaSplit();
  ivSegarkanJenisPotonganSplit_();   // @KP-9: dropdown jenis ikut tiap peta potongan berubah
}

function ivIsiPenuh(kunci, nilai){
  if(!nilai || nilai <= 0) return;
  if(!window.IV_ALOKASI) window.IV_ALOKASI = {};
  window.IV_ALOKASI[kunci] = nilai;
  ivRenderSplit();
}

/* @KP-9: potongan per alokasi split disimpan di peta PARALEL, bukan dengan
 * mengubah bentuk IV_ALOKASI.
 *
 * IV_ALOKASI adalah peta kunci -> ANGKA dan dibaca di 12 tempat (isi-otomatis
 * proporsional, rekonsiliasi total, render baris, tombol "Sisa"). Mengubahnya
 * jadi objek {jumlah, potongan} berarti menyentuh kedua belas pembaca itu di
 * satu form yang memegang uang. Peta terpisah memberi hasil yang sama tanpa
 * satu pun pembaca lama berubah.
 *
 * Total transfer TETAP direkonsiliasi terhadap Σ jumlah SAJA -- sama dengan
 * pagar KP-6 di backend, karena yang keluar dari bank pengirim adalah jumlah
 * dibayarnya; potongan tidak pernah lewat sana.
 */
/** @KP-9: dropdown "Jenis potongan" untuk mode SPLIT. Field split lain
 *  (#iv-split-ref dkk) ada di template Blogger, jadi yang ini pun disuntik --
 *  pola KP-8. Satu dropdown untuk seluruh transfer: satu mutasi bank, satu sebab.
 *  Idempoten lewat penjaga id. */
function ivPasangJenisPotonganSplit_(){
  if(document.getElementById("iv-split-jenispotongan")) return;
  const ref = document.getElementById("iv-split-ref");
  const acuan = ref && ref.parentNode;
  if(!acuan || !acuan.parentNode) return;
  const div = document.createElement("div");
  div.className = "iv-biaya-field";
  div.id = "iv-split-jenispotongan-wrap";
  div.style.display = "none";
  div.innerHTML =
    '<label for="iv-split-jenispotongan">Jenis potongan (untuk baris berpotongan)</label>' +
    '<select id="iv-split-jenispotongan" onchange="ivRenderSplit()">' +
      '<option value="">-- pilih --</option>' +
      IV_JENIS_POTONGAN.map(function(j){
        return '<option value="' + rjdEscapeHtml_(j) + '">' + rjdEscapeHtml_(j) + '</option>';
      }).join("") +
    '</select>';
  acuan.parentNode.insertBefore(div, acuan.nextSibling);
}

/** @KP-9: dropdown split tampil HANYA kalau ada baris berpotongan. Dipanggil
 *  dari ivRenderSplit, jadi ia ikut setiap kali peta potongan berubah. */
function ivSegarkanJenisPotonganSplit_(){
  ivPasangJenisPotonganSplit_();
  const wrap = document.getElementById("iv-split-jenispotongan-wrap");
  if(!wrap) return;
  const ada = Object.keys(window.IV_POTONGAN || {}).some(function(k){
    return (Number(window.IV_POTONGAN[k]) || 0) > 0;
  });
  wrap.style.display = ada ? "" : "none";
}

function ivSetPotongan(kunci, nilai){
  const n = Math.round(Number(nilai) || 0);
  if(!window.IV_POTONGAN) window.IV_POTONGAN = {};
  if(n > 0) window.IV_POTONGAN[kunci] = n; else delete window.IV_POTONGAN[kunci];
  // 27 Nov 2026: TIDAK menggambar ulang daftar lagi. Dulu ivRenderSplit() di sini mengganti seluruh baris tiap ketukan, jadi
  // kotak potongan kehilangan fokus sesudah digit PERTAMA ("2.076.000" harus diklik ulang tiap angka) -- persis yang dilarang
  // komentar ivHitungSisaSplit. Yang memang bergantung pada angka ini cuma dropdown jenis split & tombol jenis tambahan baris ini.
  ivSegarkanJenisPotonganSplit_();
  [].forEach.call(document.querySelectorAll(".iv-split-potlain"), function(w){
    if(w.dataset.kunci === kunci) ivPotTombolTambah_(kunci, w.querySelector(".iv-pot-tambah"));
  });
}

/** @KP-9: kotak potongan satu baris invoice split. SATU sumber markup untuk ivRenderSplit dan ivSplitSelaraskanBaris_ (27 Nov 2026)
 *  -- dua salinan akan berbeda diam-diam (title plafon, handler). Nilainya dari IV_POTONGAN, jadi kotak yang dicabut saat alokasi
 *  dikosongkan lalu disisipkan lagi menampilkan isi yang sama dengan yang digambar ivRenderSplit. */
function ivSplitPotKotakHtml_(kunci){
  return '<input class="iv-split-pot" type="number" min="0" step="1" placeholder="pot."' +
    ' title="Potongan untuk baris ini: biaya transfer maks ' + IV_POTONGAN_MAKS + ', ongkir dipotong klien maks ' + IV_ONGKIR_PERSEN_MAKS + '% nilai invoice"' +
    ' value="' + ((window.IV_POTONGAN || {})[kunci] || "") + '"' +
    ' oninput="ivSetPotongan(\'' + ivAttr_(kunci) + '\', this.value)"/>';
}

/** 27 Nov 2026: wadah jenis potongan tambahan satu baris split + tombolnya (tersembunyi sampai baris pertamanya berjumlah & berjenis). */
function ivPotSplitHtml_(kunci, idInvoice){
  return '<div class="iv-split-potlain" data-kunci="' + rjdEscapeHtml_(kunci) + '">' + ivPotHtmlLain_(kunci) +
    '<button type="button" class="iv-pot-tambah" style="display:' +
      ((ivPotJumlahUtama_(kunci) > 0 && ivPotJenisUtama_(kunci) && (1 + ivPotLain_(kunci).length) < IV_JENIS_POTONGAN.length) ? '' : 'none') + '"' +
      ' onclick="ivPotLainTambah_(\'' + ivAttr_(kunci) + '\')">+ Jenis potongan lain untuk ' + rjdEscapeHtml_(idInvoice) + '</button>' +
  '</div>';
}

function ivSimpanSplit(){
  const status = document.getElementById("iv-split-status");
  const btn = document.getElementById("iv-split-simpan");
  const total = Math.round(Number(document.getElementById("iv-split-total").value) || 0);   // v308 (KF-4)
  const tanggal = document.getElementById("iv-split-tanggal").value;
  const alokasi = window.IV_ALOKASI || {};

  if(!tanggal){ status.textContent = "Tanggal bayar wajib diisi."; return; }

  const daftar = Object.keys(alokasi).map(function(k){
    const isInv = k.indexOf("INV:") === 0;
    return {
      tujuan: isInv ? "invoice" : "order",
      idInvoice: isInv ? k.slice(4) : "",
      idPurchaseOrder: isInv ? "" : k.slice(3),
      jumlah: Number(alokasi[k]) || 0,
      // @KP-9: potongan PER ALOKASI -- satu transfer bisa menutup beberapa
      // invoice dan hanya sebagian yang kena biaya. Jenisnya sama untuk semua
      // baris dalam satu transfer (satu mutasi bank, satu sebab).
      potongan: Number((window.IV_POTONGAN || {})[k]) || 0,
      jenisPotongan: (Number((window.IV_POTONGAN || {})[k]) || 0) > 0
        ? (document.getElementById("iv-split-jenispotongan") || {}).value || "" : ""
    };
  }).map(function(a){
    // 27 Nov 2026: baris invoice dengan jenis potongan tambahan membawa potonganRinci (+ qty kurang terima); tanpa itu bentuk lama.
    return a.idInvoice ? ivPotPayload_("INV:" + a.idInvoice, a) : a;
  });
  if(!daftar.length){ status.textContent = "Belum ada alokasi."; return; }
  // @KP-9: dijaga di layar SEBELUM dikirim -- backend tetap penjaga terakhirnya,
  // tapi kalau satu-satunya penolakan datang dari sana, staf sudah menekan
  // Simpan dan baru melihat kegagalan tanpa tahu baris mana yang menyimpang.
  const adaPot = daftar.some(function(a){ return (a.potongan || 0) > 0; });
  if(adaPot && !daftar.every(function(a){ return !(a.potongan > 0) || a.jenisPotongan || a.potonganRinci; })){
    status.innerHTML = '<span class="iv-bayar-galat">Ada baris berpotongan tapi jenis potongannya ' +
      'belum dipilih.</span>';
    return;
  }
  // 26 Nov 2026: pemeriksa yang SAMA dengan mode tunggal (ivPotonganSalah_), per baris berpotongan -- ongkir hanya ke invoice
  // dan <= 10% nilai invoice BARIS itu; jenis lain plafon 25.000. Pesan pertama yang menyimpang, dengan ID tujuannya.
  const nilaiInv = {};
  ((window.IV_TUJUAN && window.IV_TUJUAN.invoice) || []).forEach(function(v){ nilaiInv[v.id] = Number(v.nilaiTransfer) || 0; });
  const potSalah = daftar.map(function(a){
    if(!((a.potongan || 0) > 0)) return "";
    const nilaiA = a.tujuan === "invoice" && Object.prototype.hasOwnProperty.call(nilaiInv, a.idInvoice) ? nilaiInv[a.idInvoice] : null;
    const m = a.potonganRinci
      ? ivRinciSalah_(ivPotBagian_("INV:" + a.idInvoice), a.tujuan, nilaiA, { wajibJenis: true })
      : ivPotonganSalah_(a.potongan, a.jenisPotongan, a.tujuan, nilaiA);
    return m ? (a.idInvoice || a.idPurchaseOrder) + ": " + m : "";
  }).filter(String);
  if(potSalah.length){
    status.innerHTML = '<span class="iv-bayar-galat">' + rjdEscapeHtml_(potSalah[0]) + '</span>';
    return;
  }

  // Deteksi lintas klien DI SINI juga, bukan cuma di backend. Backend tetap
  // penjaga terakhirnya -- tapi kalau satu-satunya penolakan datang dari sana,
  // staf sudah menekan Simpan dan baru melihat kegagalan, tanpa tahu baris
  // mana yang menyimpang. Konfirmasi di layar menyebut nama kliennya.
  const klienSet = {};
  daftar.forEach(function(a){
    const k = ivKlienDariAlokasi_(a);
    if(k) klienSet[k] = true;
  });
  const namaKlien = Object.keys(klienSet);
  let izinkanLintasKlien = false;
  if(namaKlien.length > 1){
    if(!window.confirm("Alokasi ini menyentuh " + namaKlien.length + " klien berbeda:\n\n  " +
      namaKlien.join("\n  ") +
      "\n\nSatu transfer bank berasal dari satu rekening. Kalau ini bukan kasus " +
      "satu pembayar yang menanggung tagihan beberapa klien, batalkan dan periksa " +
      "lagi pilihannya.\n\nLanjutkan?")) return;
    izinkanLintasKlien = true;
  }

  btn.disabled = true;
  status.textContent = "Menyimpan " + daftar.length + " baris...";

  fetch(IV_API_URL, {
    method: "POST",
    body: JSON.stringify({
      idToken: IV_ID_TOKEN,
      action: "simpanPembayaranSplit",
      payload: {
        tanggalBayar: tanggal,
        metodeBayar: document.getElementById("iv-split-metode").value || "",
        noReferensi: document.getElementById("iv-split-ref").value || "",
        catatan: document.getElementById("iv-split-catatan").value || "",
        totalTransfer: total,
        alokasi: daftar,
        // Hanya bernilai true kalau pengguna menyetujui konfirmasi di atas.
        // Backend menolak alokasi lintas klien tanpa bendera ini (ditegakkan gs @338, KU-6).
        izinkanLintasKlien: izinkanLintasKlien,
        kunciKirim: ivKunciKirim_(alokasi, tanggal)   // v305 (KP-2), gs >= @338
      }
    })
  })
  .then(function(r){ return r.json(); })
  .then(function(d){
    btn.disabled = false;
    if(!d || !d.success){
      status.innerHTML = '<span class="iv-bayar-galat">' +
        rjdEscapeHtml_((d && d.error) || "Gagal menyimpan pembayaran.") + '</span>';
      return;
    }
    const h = d.data || {};
    IV_KUNCI_KIRIM = "";   // v305: form berikutnya = kunci baru
    // Hasil per tujuan ditampilkan SATU-SATU, bukan diringkas jadi "tersimpan".
    // Inilah momen staf bisa memastikan alokasinya jatuh seperti yang dimaksud;
    // sesudah layar ini tertutup, memeriksanya berarti membuka SD Pelunasan.
    const rincian = (h.rincian || []).map(function(r){
      const hasil = r.tujuan === "invoice"
        ? (r.status || "-") + (r.sisa !== undefined ? ", sisa " + formatRupiah(r.sisa) : "")
        : "uang muka " + formatRupiah(r.uangMukaTotal || 0) +
          ", belum tertagih " + formatRupiah(r.saldoUangMuka || 0);
      return '<div class="iv-split-hasil"><b>' + rjdEscapeHtml_(r.id) + '</b> &#183; ' +
        formatRupiah(r.jumlah) + ' &#8594; ' + rjdEscapeHtml_(hasil) + '</div>';
    }).join("");
    const warn = (h.peringatan || []).map(function(w){
      return '<div class="iv-bayar-warn">' + rjdEscapeHtml_(w) + '</div>';
    }).join("");
    status.innerHTML = '<span class="iv-bayar-ok">' + h.jumlahBaris +
      (h.sudahTercatat ? ' baris SUDAH tercatat sebelumnya (' + rjdEscapeHtml_((h.idPelunasan || []).join(", ")) + '), tidak ditulis ulang; total ' : ' baris tersimpan, total ') + formatRupiah(h.totalDicatat) +
      (h.noReferensi ? ' (ref ' + rjdEscapeHtml_(h.noReferensi) + ')' : '') + '.</span>' +
      rincian + warn;

    window.IV_ALOKASI = {};
    window.IV_POT_LAIN = {};   // 27 Nov 2026: jenis potongan tambahan ikut dikosongkan
    window.IV_POTONGAN = {};   // @KP-9: dikosongkan BERSAMA alokasinya -- potongan yang tertinggal akan menempel ke transfer BERIKUTNYA, dan transfer berikutnya biasanya tidak kena biaya
    document.getElementById("iv-split-total").value = "";
    document.getElementById("iv-split-ref").value = "";
    document.getElementById("iv-split-catatan").value = "";
    window.IV_DAFTAR = null;   // v308 (AUDIT-KEUANGAN K8 KF-1): dulu IV_DATA -- variabel hantu (ditulis 3x, tidak pernah dibaca); daftar piutang tidak pernah dimuat ulang sesudah bayar
    ivTujuanBerubah_();
    ivMuat();
  })
  .catch(function(e){
    // v305 (KP-4): lihat catatan di ivSimpanPembayaran -- kunci kirim tetap, alokasi tetap.
    btn.disabled = false;
    if(ivGalatJaringan_(e)){
      status.innerHTML = '<span class="iv-bayar-warn">Jawaban server tidak sampai &#8212; pembayarannya MUNGKIN sudah tercatat. ' +
        'Daftar dimuat ulang: periksa riwayat dulu. Kalau belum ada, tekan Simpan lagi &#8212; alokasi yang sama tidak dicatat dua kali.</span>';
      ivTujuanBerubah_();
      return;
    }
    status.innerHTML = '<span class="iv-bayar-galat">' + rjdEscapeHtml_((e && e.message) || "Gagal menyimpan pembayaran.") + '</span>';
  });
}

/** Nama klien pemilik satu alokasi, dicari dari data yang sudah ada di layar.
 *  Dipakai konfirmasi lintas klien sebelum permintaan dikirim. */
function ivKlienDariAlokasi_(a){
  if(!window.IV_TUJUAN) return "";
  if(a.tujuan === "invoice"){
    const v = (window.IV_TUJUAN.invoice || []).filter(function(x){ return x.id === a.idInvoice; })[0];
    return v ? (v.namaKlien || v.idKlien || "") : "";
  }
  const v = (window.IV_TUJUAN.order || []).filter(function(x){
    return x.idPurchaseOrder === a.idPurchaseOrder;
  })[0];
  return v ? (v.namaKlien || v.idKlien || "") : "";
}
