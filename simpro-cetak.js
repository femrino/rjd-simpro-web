/**
 * ============================================================
 * SIMPRO -- simpro-cetak
 * ============================================================
 * Diekstrak dari template Blogger supaya template tidak menembus batas 1 MB
 * dan supaya JavaScript-nya bisa di-cache browser antar halaman.
 *
 * DIMUAT DI : cetak.html
 * URUTAN    : simpro-global.js WAJIB dimuat lebih dulu -- file cabang memakai
 *             fungsi yang didefinisikan di sana.
 *
 * JANGAN diunggah ke Apps Script. Ini kode BROWSER, bukan server.
 */

const CK_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const CK_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";

/**
 * ============================================================
 * REKENING PEMBAYARAN
 * ============================================================
 * Ditaruh sebagai SATU konstanta bernama, bukan disebar sebagai teks di dalam
 * fungsi render. Kalau nanti ganti bank atau tambah rekening kedua, yang
 * diubah cuma satu tempat yang jelas -- bukan berburu string di tengah HTML
 * dokumen tagihan, tempat salah ketik paling mahal akibatnya.
 *
 * JALUR NAIK KELAS kalau nanti perlu: dikirim backend bersama data dokumen
 * (cetak-dokumen.gs), supaya ganti rekening tidak perlu unggah ulang berkas
 * ini + tag baru + pasang template. Untuk satu rekening yang jarang berubah,
 * konstanta di sini sudah proporsional.
 * ============================================================
 */
const CK_REKENING = {
  bank: "BCA",
  nomor: "8465068988",
  atasNama: "Femri Noviawan"
};

/**
 * Blok rekening pembayaran, ditaruh di ruang kosong KIRI kotak ringkasan.
 *
 * Urutan bacanya disengaja: mata turun ke angka tagihan di kanan, lalu
 * bergeser ke kiri dan menemukan ke mana uangnya dikirim. Ditaruh di footer
 * dekat tanda tangan, orang harus mencarinya.
 *
 * SENGAJA TIDAK MENYEBUT NOMINAL. Invoice bisa punya "Sisa Tagihan" DAN
 * "Nilai Transfer" (Total Tagihan dikurangi PPh) yang nilainya berbeda.
 * Mengulang salah satunya di sini berarti suatu saat dokumen ini akan
 * menyebut dua angka berbeda untuk hal yang sama, dan yang membaca tidak
 * tahu mana yang benar. Angka tetap satu sumber: kotak ringkasan.
 */
function ckRekeningHtml_(){
  return '<div class="ck-rekening">' +
      '<div class="ck-rekening-lbl">Pembayaran Transfer</div>' +
      '<div class="ck-rekening-bank">' + rjdEscapeHtml_(CK_REKENING.bank) + '</div>' +
      '<div class="ck-rekening-no">' + rjdEscapeHtml_(CK_REKENING.nomor) + '</div>' +
      '<div class="ck-rekening-an">a.n. ' + rjdEscapeHtml_(CK_REKENING.atasNama) + '</div>' +
      '<div class="ck-rekening-nb">Rekening resmi RJD Apparel. ' +
        'Mohon konfirmasi bukti transfer ke WA 0856-292-1464.</div>' +
    '</div>';
}


function ckGetQueryParam(nama){
  const params = new URLSearchParams(window.location.search);
  return params.get(nama);
}
const CK_JENIS = ckGetQueryParam("jenis"); // "invoice" | "proforma" | "suratjalan" | "konfirmasiorder" | "spk"
// Khusus SPK: ?item=N (0-based) -> cetak CUMA ITEM ke-N. Tanpa parameter ini
// SPK memuat semua item dalam 1 dokumen. Pemilihannya juga bisa diganti lewat
// tombol di layar (ckSPKPilihItem) tanpa reload.
let CK_SPK_ITEM_AKTIF = (function(){
  const v = ckGetQueryParam("item");
  if(v === null || v === "") return "semua";
  const n = parseInt(v, 10);
  return isNaN(n) ? "semua" : n;
})();
let CK_SPK_DATA = null; // disimpan biar ganti pilihan item nggak perlu fetch ulang
const CK_ID = ckGetQueryParam("id");
// Khusus SPK: ?line={ID Line} -> qty disaring jadi JATAH LINE ITU SAJA, dibaca
// dari SD Distribusi Potongan. Tanpa parameter ini, dokumennya SPK PO penuh
// seperti sebelumnya -- tautan cetak lama tidak berubah perilakunya.
const CK_LINE = ckGetQueryParam("line");
const CK_BATCH = ckGetQueryParam("batch");   // v186: SPK per serahan (prefix ID Distribusi)
/* 16 Des 2026: ?semua=idLine~idBatch,idLine~idBatch -> satu SPK per line, berurutan dalam satu halaman, masing-masing mulai di lembar baru.
   Dipakai "Cetak semua SPK" di kartu Bagi ke Line. Rutenya tetap getSPKCetak, sekali per line. Tanpa parameter ini tidak ada yang berubah. */
const CK_SPK_BANYAK = (ckGetQueryParam("semua") || "").split(",").map(function(x){ const i = x.indexOf("~"); return i > 0 ? { line: x.slice(0, i), batch: x.slice(i + 1) } : null; }).filter(Boolean).slice(0, 40);
let CK_ID_TOKEN = null;
let CK_AUTO_LOGIN = false; // true kalau token dipakai berasal dari sesi tersimpan, bukan login barusan

function ckShow(id){
  ["ck-login-box","ck-loading","ck-error","ck-isi"].forEach(function(x){
    document.getElementById(x).classList.add("hidden");
  });
  document.getElementById(id).classList.remove("hidden");
}

function ckTampilkanError(pesan){
  document.getElementById("ck-error-message").textContent = pesan;
  ckShow("ck-error");
}

/**
 * Dipakai buat kegagalan SAAT MUAT DOKUMEN. Kalau tokennya barusan dari login manual ->
 * tampilkan error apa adanya. Tapi kalau tokennya dari sesi tersimpan (auto-login) dan
 * ditolak -- misal sesi udah basi di sisi server, atau user ini memang nggak berhak lihat
 * dokumen ini -- JANGAN kasih layar error buntu tanpa jalan keluar. Balikin ke layar login
 * biar user bisa masuk pakai akun yang benar. Ini yang bikin auto-login nggak pernah
 * bikin keadaan lebih buruk dari sebelumnya.
 */
function ckGagalMuat_(pesan){
  if(CK_AUTO_LOGIN){
    CK_AUTO_LOGIN = false;
    CK_ID_TOKEN = null;
    ckShow("ck-login-box");
    return;
  }
  ckTampilkanError(pesan);
}

function ckHandleLogin(response){
  CK_ID_TOKEN = response.credential;
  CK_AUTO_LOGIN = false; // login manual -> kalau gagal, tampilkan error apa adanya (jangan loop balik ke login)
  ckShow("ck-loading");
  ckFetchData();
}

function ckFetchData(){
  const jenisValid = ["invoice", "proforma", "suratjalan", "konfirmasiorder", "spk", "rekapline",
    // v153: surat jalan POTONGAN (bukan baju jadi). ?id= boleh dua bentuk:
    // "SJK..." (dari SD Potongan Keluar) atau ID gelaran Panel Klien --
    // backend yang membedakannya dari bentuk ID, jadi tautannya satu bentuk.
    "sjpotongan",
    // surat jalan umum (15 Des 2026, butuh gs sj-umum.js): kain/potongan/aksesoris ke siapa pun, tanpa invoice. ?id= SJU-...
    "sjumum",
    // v210: laporan cutting per PO -- ringkasan potong, konsumsi kain, sisa
    // roll, rincian gelaran, mutu potong. ?id= = ID Purchase Order.
    "laporancutting",
    // v410: laporan produksi per PO (rantai potong -> line -> setor -> QC -> kirim -> tagih), butuh gs >= @437.
    "laporanproduksi",
    // v422 (SPEC-PACKING 2B, butuh gs >= @450): dokumen packing -- ?id= = ID Packing, ?dok= list|labelplastik|labelkarung|slip|terima.
    "packing",
    // slip gaji (butuh gs >= @493): identitasnya ?periode= (+ &gajian= / &slip=), bukan ?id= -- lihat blok SLIP GAJI di akhir berkas.
    "slipgaji",
    // nota pembayaran subkon (21 Des 2026, butuh gs >= @535): ?id= nomor NSK-... atau ID draf.
    "notasubkon",
    // lembar gelar (26 Des 2026): marker mana digelar berapa lapis per warna, untuk meja cutting. ?id= = ID Purchase Order, ?kw= kain|warna yang dipilih dulu.
    "rencanagelar",
    // kartu absen ber-QR (31 Des 2026): tanpa ?id=, daftar orangnya dari getKartuAbsen; ?lokasi= boleh kosong.
    "kartuabsen",
    // contoh gaji skema baru (1 Jan 2027): ?periode= seperti slip gaji, datanya dari getGajiSkemaBaru.
    "contohgaji",
    // rekap gaji satu periode (1 Jan 2027): ?periode= seperti slip gaji; tabel untuk dicetak, Excel, dan berkas payroll BCA.
    "rekapgaji"];
  // "rekapline" identitasnya di ?line=, BUKAN ?id= -- dokumennya milik LINE,
  // bukan milik satu order. Jadi syarat CK_ID sengaja dilonggarkan khusus dia.
  const punyaIdentitas = CK_JENIS === "kartuabsen" ? true : CK_JENIS === "rekapline" ? !!CK_LINE : (CK_JENIS === "slipgaji" || CK_JENIS === "contohgaji" || CK_JENIS === "rekapgaji" ? /^\d{4} \d{2}$/.test(CK_SG_PERIODE) : !!CK_ID);
  if(!CK_JENIS || !punyaIdentitas || jenisValid.indexOf(CK_JENIS) === -1){
    ckTampilkanError("Link tidak lengkap/valid -- buka halaman ini lewat tombol Cetak di Portal Klien atau Dashboard, bukan diketik manual.");
    return;
  }
  const CK_ACTION_MAP = { rekapgaji: "getSlipGajiCetak", contohgaji: "getGajiSkemaBaru", kartuabsen: "getKartuAbsen", rencanagelar: "getMarkerPO", sjumum: "getSJUmumCetak", invoice: "getInvoiceCetak", proforma: "getProformaCetak", suratjalan: "getSuratJalanCetak", konfirmasiorder: "getKonfirmasiOrderCetak", spk: "getSPKCetak", rekapline: "getRekapLineCetak", sjpotongan: "getSuratJalanPotonganCetak", laporancutting: "getLaporanCuttingCetak", laporanproduksi: "getLaporanProduksi", packing: "getPackingCetak", slipgaji: "getSlipGajiCetak", notasubkon: "getNotaSubkonCetak" };
  const action = CK_ACTION_MAP[CK_JENIS];
  if(CK_JENIS === "spk" && CK_SPK_BANYAK.length){ ckFetchSPKBanyak_(); return; }
  fetch(CK_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: CK_ID_TOKEN, action: action, id: CK_ID, line: CK_LINE || "", batch: CK_BATCH || "", idPurchaseOrder: CK_JENIS === "rencanagelar" ? CK_ID : undefined,
      payload: CK_JENIS === "slipgaji" ? { periode: CK_SG_PERIODE, idGajian: CK_SG_GAJIAN, idSlip: CK_SG_SLIP, belum: ckGetQueryParam("dibayar") !== "1" } : CK_JENIS === "rekapgaji" ? { periode: CK_SG_PERIODE, belum: true } : CK_JENIS === "contohgaji" ? { periode: CK_SG_PERIODE, aturan: ckCgCoba_() } : undefined })
  })
  .then(function(r){ return r.json(); })
  .then(function(data){
    if(!data.success){
      ckGagalMuat_(data.error || "Gagal memuat dokumen.");
      return;
    }
    // RENDER dibungkus try/catch SENDIRI, terpisah dari catch jaringan di bawah.
    // Sebelumnya keduanya jatuh ke .catch() yang sama, jadi error saat MENGGAMBAR
    // dokumen (mis. menulis ke elemen yang tidak ada) muncul sebagai "Gagal
    // menghubungi server" -- padahal servernya sudah menjawab dengan benar.
    // Pesan yang menyesatkan itu bikin bug rekapline lama tidak ketemu:
    // pencarian terus mengarah ke backend & deployment, bukan ke frontend.
    try{
      if(CK_JENIS === "invoice") ckRenderInvoice(data.data);
      else if(CK_JENIS === "proforma") ckRenderProforma(data.data);
      else if(CK_JENIS === "suratjalan") ckRenderSuratJalan(data.data);
      else if(CK_JENIS === "konfirmasiorder") ckRenderKonfirmasiOrder(data.data);
      else if(CK_JENIS === "rekapline") ckRenderRekapLine(data.data);
      else if(CK_JENIS === "sjpotongan") ckRenderSuratJalanPotongan(data.data);
      else if(CK_JENIS === "sjumum") ckRenderSuratJalanUmum(data.data);
      else if(CK_JENIS === "laporancutting") ckRenderLaporanCutting(data.data);
      else if(CK_JENIS === "laporanproduksi") ckRenderLaporanProduksi(data.data);
      else if(CK_JENIS === "packing") ckRenderPacking(data.data);
      else if(CK_JENIS === "slipgaji") ckRenderSlipGaji(data);   // rute ini menjawab medannya di tingkat atas, bukan di data.data
      else if(CK_JENIS === "notasubkon") ckRenderNotaSubkon(data.nota);
      else if(CK_JENIS === "kartuabsen") ckRenderKartuAbsen(data);
      else if(CK_JENIS === "contohgaji") ckRenderContohGaji(data);
      else if(CK_JENIS === "rekapgaji") ckRenderRekapGaji(data);
      else if(CK_JENIS === "rencanagelar") ckRenderRencanaGelar(data);   // getMarkerPO: medannya di tingkat atas
      else { CK_SPK_DATA = data.data; ckRenderSPK(); }
    }catch(errRender){
      console.error("Gagal menggambar dokumen:", errRender);
      ckGagalMuat_("Data dokumen berhasil diambil, tapi gagal ditampilkan: " +
        (errRender && errRender.message ? errRender.message : errRender) +
        " -- buka Console (F12) untuk rinciannya.");
      return;
    }
    document.getElementById("ck-print-btn").classList.remove("hidden");
    ckShow("ck-isi");
  })
  .catch(function(errJaringan){
    console.error("Gagal menghubungi server:", errJaringan);
    ckGagalMuat_("Gagal menghubungi server. Coba beberapa saat lagi.");
  });
}

/** "Cetak semua SPK": tiga permintaan berjalan bersamaan. Satu yang gagal = dokumennya tidak ditampilkan, supaya tidak ada line yang SPK-nya tertinggal diam-diam. */
function ckFetchSPKBanyak_(){
  const hasil = [], a = CK_SPK_BANYAK; let maju = 0, gagal = "";
  const satu = function(){
    const i = maju++;
    if(gagal || i >= a.length) return Promise.resolve();
    return fetch(CK_API_URL, { method: "POST", body: JSON.stringify({ idToken: CK_ID_TOKEN, action: "getSPKCetak", id: CK_ID, line: a[i].line, batch: a[i].batch }) })
      .then(function(r){ return r.json(); })
      .then(function(d){ if(!d.success) gagal = gagal || d.error || "Gagal memuat dokumen."; else hasil[i] = d.data; return satu(); });
  };
  Promise.all([satu(), satu(), satu()]).then(function(){
    if(gagal){ ckGagalMuat_(gagal); return; }
    try{
      CK_SPK_ITEM_AKTIF = "semua";
      const html = hasil.map(function(d){ CK_SPK_DATA = d; return ckSPKHtml_(); });   // CK_SPK_DATA dibaca juga oleh kartu item, jadi diganti per dokumen
      document.getElementById("ck-isi").innerHTML = '<div class="ck-spk-banyak">' + html.map(function(h){ return h.isi; }).join("") + '</div>';
      document.title = html[0].judul.split(" - ")[0] + " - " + hasil.length + " line -- RJD Apparel";
    }catch(errRender){
      console.error("Gagal menggambar dokumen:", errRender);
      ckGagalMuat_("Data dokumen berhasil diambil, tapi gagal ditampilkan: " + (errRender && errRender.message ? errRender.message : errRender));
      return;
    }
    document.getElementById("ck-print-btn").classList.remove("hidden");
    ckShow("ck-isi");
  }, function(errJaringan){
    console.error("Gagal menghubungi server:", errJaringan);
    ckGagalMuat_("Gagal menghubungi server. Coba beberapa saat lagi.");
  });
}

function ckHeaderHtml(judul, nomor, tanggal){
  return '<div class="ck-dok-header">' +
    '<div>' +
      '<div class="ck-dok-brand">RJD<span>.</span>APPAREL</div>' +
      // v411 (keputusan Femri 3 Nov 2026): alamat LENGKAP (invoice = dokumen tagihan, surat jalan dipegang kurir) dan situs, bukan
      // order@rjdapparel.id -- domain itu tidak punya MX (terukur dns.google), jadi surel ke sana ditolak. app.rjdapparel.id
      // SENGAJA tidak dipakai: itu aplikasi kerja (halaman login), bukan informasi perusahaan.
      '<div class="ck-dok-brand-info">Jl. Wonosari KM 12,5, Payak Tengah, Srimulyo, Piyungan<br/>Bantul, D.I. Yogyakarta 55792<br/>' +
        'WA 0856-292-1464 &#183; www.rjdapparel.id</div>' +
    '</div>' +
    '<div class="ck-dok-title">' +
      '<h1>' + judul + '</h1>' +
      '<div class="no">' + nomor + '</div>' +
      '<div class="tgl">' + tanggal + '</div>' +
    '</div>' +
  '</div>';
}

function ckPihakHtml(d, labelKananJudul, labelKananIsi){
  return '<div class="ck-dok-pihak">' +
    '<div>' +
      '<div class="lbl">Kepada</div>' +
      '<div class="nama">' + rjdEscapeHtml_(d.klien.nama) + '</div>' +
      '<div class="detail">' +
        (d.klien.alamat ? rjdEscapeHtml_(d.klien.alamat) + '<br/>' : '') +
        (d.klien.kontakPerson ? 'PIC: ' + rjdEscapeHtml_(d.klien.kontakPerson) + '<br/>' : '') +
        (d.klien.telepon ? rjdEscapeHtml_(d.klien.telepon) : '') +
      '</div>' +
    '</div>' +
    '<div>' +
      '<div class="lbl">' + labelKananJudul + '</div>' +
      '<div class="detail">' + labelKananIsi + '</div>' +
    '</div>' +
  '</div>';
}

/**
 * Susun item invoice jadi MATRIKS warna x size, dikelompokkan per
 * (produk, HARGA SATUAN).
 *
 * Harga ikut jadi kunci, bukan diabaikan. Satu warna+size bisa punya beberapa
 * harga -- mis. Col A Rose S: 14 pcs @39.000 dan 1 pcs @50.000 (ukuran khusus,
 * tambahan bahan). Menggabungkannya jadi satu sel akan menyembunyikan selisih
 * harga yang justru perlu diperiksa bagian keuangan klien.
 *
 * Baris NON-PRODUK (Ongkir, potongan) tidak punya warna/size. Dipisah jadi
 * baris biasa, bukan dipaksa masuk matriks -- kolom size untuk ongkir tidak
 * berarti apa-apa.
 *
 * Subtotal per warna dijumlah dari subtotal ASLI tiap item, bukan dihitung
 * ulang qty x harga: kalau backend punya pembulatan atau potongan sendiri,
 * menghitung ulang di sini akan menghasilkan angka yang berbeda dari total
 * invoice -- dan itu jenis selisih yang paling sulit dijelaskan.
 *
 * FUNGSI MURNI -- bisa diuji tanpa DOM.
 */
function ckMatriksInvoice_(items){
  const urutSize = ["XS","S","M","L","XL","2XL","3XL","4XL","5XL","All Size"];
  const grup = {};
  const urut = [];
  const lain = [];

  (items || []).forEach(function(it){
    const w = String(it.warna || "").trim();
    const sz = String(it.size || "").trim();
    // Tanpa warna DAN size = bukan baris produk.
    if((!w || w === "-") && (!sz || sz === "-")){ lain.push(it); return; }

    const nama = String(it.deskripsi || "").trim() || "-";
    const harga = Number(it.hargaSatuan) || 0;
    const kunci = nama + "||" + harga;
    if(!grup[kunci]){
      grup[kunci] = { nama: nama, harga: harga, sel: {}, sub: {},
                      warna: [], size: {}, totalQty: 0, totalSub: 0 };
      urut.push(kunci);
    }
    const g = grup[kunci];
    const kw = w || "-", ks = sz || "-";
    if(g.warna.indexOf(kw) === -1) g.warna.push(kw);
    g.size[ks] = true;
    const kk = kw + "||" + ks;
    g.sel[kk] = (g.sel[kk] || 0) + (Number(it.jumlah) || 0);
    g.sub[kw] = (g.sub[kw] || 0) + (Number(it.subtotal) || 0);
    g.totalQty += Number(it.jumlah) || 0;
    g.totalSub += Number(it.subtotal) || 0;
  });

  const blok = urut.map(function(k){
    const g = grup[k];
    const adaSize = Object.keys(g.size);
    g.sizeUrut = urutSize.filter(function(x){ return g.size[x]; })
      .concat(adaSize.filter(function(x){ return urutSize.indexOf(x) === -1; }));
    g.warna.sort();
    return g;
  });

  return { blok: blok, lain: lain };
}

/* ============================================================
 * SET PO DI CETAKAN (30 Okt 2026, butuh gs >= @427 -- set-po.js)
 * ============================================================
 * Order yang dijual per SET (261029/MCONX A33: Dress Relarm 15 + Outer Relarm 15, Rp 37.000/set) tetap
 * dicatat per potong: produksinya memang terpisah, dan harga set dipecah ke tiap style di Edit PO. Di kertas,
 * anggota satu set digabung jadi SATU blok -- qty dalam set, harga per set (= jumlah harga anggota), dan
 * komposisinya ("1 set = CNX / MCONX A33: Dress Relarm 15 + Outer Relarm 15") di bawah judul.
 * HARGA ANGGOTA TIDAK DICETAK (keputusan Femri 31 Okt 2026, v392): klien membeli per set; pecahan harga per
 * style hanya angka internal supaya data per potong punya harga. Konsekuensinya blok invoice dikelompokkan per
 * HARGA SET, bukan per pecahan -- dua pecahan berbeda dengan harga set sama (22.000 + 15.000 dan 20.000 +
 * 17.000) akan tampil sebagai dua blok kembar yang tidak bisa dibedakan pembacanya.
 *
 * Per (warna, size): qty set = MIN qty anggota. Kelebihan anggota (set belum lengkap) TETAP tercetak per
 * potong dan disebut di "Catatan set" -- jadi total dokumen tidak berubah sesen pun. Subtotal set dihitung
 * qty set x harga anggota, sisanya = subtotal ASLI dikurangi bagian set (pola ckMatriksInvoice_: subtotal
 * dijumlah dari subtotal asli, bukan dihitung ulang). Sel yang anggotanya punya lebih dari satu harga tidak
 * dipasangkan: harga set-nya tidak tunggal. Pasangan warna: rjdSetPasanganWarna_ (simpro-global.js), aturan
 * yang SAMA dengan peringatan form surat jalan.
 *
 * Payload lama (tanpa `set`) dan item tanpa setId = perilaku lama persis: semuanya lewat `sisa`.
 */
function ckSetTeks_(v){ return String(v === null || v === undefined ? "" : v).trim(); }

/** { idSet: set } untuk set yang bisa dipakai (berID, minimal dua anggota). */
function ckSetPeta_(daftarSet){
  const peta = {};
  (Array.isArray(daftarSet) ? daftarSet : []).forEach(function(s){
    if(s && s.id && Array.isArray(s.anggota) && s.anggota.length >= 2) peta[s.id] = s;
  });
  return peta;
}
/** Item ini anggota ke berapa dari set-nya; -1 = bukan anggota set yang dikenal. */
function ckSetAnggotaKe_(it, petaSet){
  const s = it && it.setId ? petaSet[it.setId] : null, ai = it ? Number(it.setAnggota) : NaN;
  return s && ai >= 0 && ai < s.anggota.length && Math.floor(ai) === ai ? ai : -1;
}

/** FUNGSI MURNI. pakaiHarga: invoice & proforma (true) / surat jalan (false). Kembali { blok, sisa, catatan }. */
function ckSetGabung_(items, daftarSet, pakaiHarga){
  const urutSize = ["XS","S","M","L","XL","2XL","3XL","4XL","5XL","All Size"];
  const petaSet = ckSetPeta_(daftarSet);
  const sisa = [], perSet = {}, urutSet = [], blok = [], catatan = [];
  (items || []).forEach(function(it){
    const ai = ckSetAnggotaKe_(it, petaSet);
    if(ai === -1){ sisa.push(it); return; }
    const s = petaSet[it.setId];
    if(!perSet[s.id]){ perSet[s.id] = s.anggota.map(function(){ return []; }); urutSet.push(s.id); }
    perSet[s.id][ai].push(it);
  });

  urutSet.forEach(function(id){
    const s = petaSet[id], grup = perSet[id];
    const namaAng = s.anggota.map(function(a){ return ckSetTeks_(a.style) || ckSetTeks_(a.deskripsi) || "-"; });
    const pasang = rjdSetPasanganWarna_(grup.map(function(arr){
      return arr.map(function(it){ return ckSetTeks_(it.warna) || "-"; });
    }));
    if(!pasang){
      grup.forEach(function(arr){ arr.forEach(function(it){ sisa.push(it); }); });
      const absen = namaAng.filter(function(n, i){ return !grup[i].length; });
      catatan.push(s.nama + ": " + (absen.length ? absen.join(", ") + " tidak ada di dokumen ini" :
        "warna anggotanya tidak bisa dipasangkan") + ", jadi dicetak per potong.");
      return;
    }
    const sel = grup.map(function(){ return {}; });
    grup.forEach(function(arr, i){
      arr.forEach(function(it){
        const baris = pasang(i, ckSetTeks_(it.warna) || "-");
        if(baris === null){   // warna yang tidak dimiliki semua anggota -- disebut, sama dengan peringatan form
          sisa.push(it);
          catatan.push(s.nama + ": " + namaAng[i] + " " + (ckSetTeks_(it.warna) || "-") + " " + (ckSetTeks_(it.size) || "-") + " " +
            (Number(it.jumlah) || 0) + " pcs tidak berpasangan warna, dicetak per potong.");
          return;
        }
        const kk = baris + "||" + (ckSetTeks_(it.size) || "-");
        const c = sel[i][kk] || (sel[i][kk] = { qty: 0, sub: 0, harga: [], item: [] });
        c.qty += Number(it.jumlah) || 0;
        c.sub += Number(it.subtotal) || 0;
        const h = Number(it.hargaSatuan) || 0;
        if(c.harga.indexOf(h) === -1) c.harga.push(h);
        c.item.push(it);
      });
    });
    const semua = [];
    sel.forEach(function(m){ Object.keys(m).forEach(function(kk){ if(semua.indexOf(kk) === -1) semua.push(kk); }); });
    const perHarga = {}, urutHarga = [];
    semua.forEach(function(kk){
      const cs = sel.map(function(m){ return m[kk] || null; });
      const bagian = kk.split("||"), baris = bagian[0], sz = bagian[1];
      const lengkap = cs.every(function(c){ return c && c.qty > 0; });
      const satuHarga = !pakaiHarga || cs.every(function(c){ return c && c.harga.length === 1; });
      const q = (lengkap && satuHarga) ? Math.min.apply(null, cs.map(function(c){ return c.qty; })) : 0;
      if(q > 0){
        const hargaAng = pakaiHarga ? cs.map(function(c){ return c.harga[0]; }) : [];
        const hargaSet = hargaAng.reduce(function(x, y){ return x + y; }, 0);
        const kunci = String(hargaSet);   // per HARGA SET, bukan pecahan -- pecahannya tidak dicetak (v392)
        if(!perHarga[kunci]){
          perHarga[kunci] = { id: s.id, nama: s.nama, anggota: s.anggota,
            harga: hargaSet, baris: [], size: {}, sel: {}, sub: {},
            totalSet: 0, totalSub: 0, jumlahAnggota: s.anggota.length, catatan: [] };
          urutHarga.push(kunci);
        }
        const b = perHarga[kunci];
        if(b.baris.indexOf(baris) === -1) b.baris.push(baris);
        b.size[sz] = true;
        b.sel[kk] = (b.sel[kk] || 0) + q;
        const subSet = pakaiHarga ? hargaAng.reduce(function(x, h){ return x + q * h; }, 0) : 0;
        b.sub[baris] = (b.sub[baris] || 0) + subSet;
        b.totalSet += q;
        b.totalSub += subSet;
        cs.forEach(function(c){ c.item.forEach(function(it){
          if(it.catatan && b.catatan.indexOf(it.catatan) === -1) b.catatan.push(it.catatan);
        }); });
      }
      // Kelebihan per anggota tetap tercetak per potong -- total dokumen tidak boleh bergeser.
      const lebih = [];
      cs.forEach(function(c, i){
        if(!c) return;
        const n = c.qty - q;
        if(n <= 0) return;
        if(q === 0){ c.item.forEach(function(it){ sisa.push(it); }); }
        else {
          sisa.push(Object.assign({}, c.item[0], { jumlah: n,
            subtotal: pakaiHarga ? c.sub - q * c.harga[0] : c.item[0].subtotal }));
        }
        lebih.push(namaAng[i] + " " + n + " pcs");
      });
      if(lebih.length){
        const tempat = s.nama + " " + (baris !== "-" ? baris + " " : "") + sz + ": ";
        const absen = namaAng.filter(function(n, i){ return !cs[i] || !(cs[i].qty > 0); });
        catatan.push(tempat + (q ? q + " set, " : "") +
          (!lengkap ? lebih.join(", ") + " tanpa pasangan (" + absen.join(", ") + " tidak ada)" :
            (!satuHarga ? "harga anggota tidak tunggal, " + lebih.join(", ") :
              "lebih " + lebih.join(", "))) + " dicetak per potong.");
      }
    });
    urutHarga.forEach(function(k){
      const b = perHarga[k];
      const ada = Object.keys(b.size);
      b.size = urutSize.filter(function(x){ return b.size[x]; })
        .concat(ada.filter(function(x){ return urutSize.indexOf(x) === -1; }));
      blok.push(b);
    });
  });
  return { blok: blok, sisa: sisa, catatan: catatan };
}

/** Nama tiap anggota (teks polos): style saja kalau brand & artikelnya sama semua, selain itu nama lengkapnya. */
function ckSetNamaAnggota_(a){
  const induk = a.length > 0 && a.every(function(x){
    return ckSetTeks_(x.brand) === ckSetTeks_(a[0].brand) && ckSetTeks_(x.artikel) === ckSetTeks_(a[0].artikel);
  });
  return { induk: induk, nama: a.map(function(x){
    return induk ? (ckSetTeks_(x.style) || "-")
      : (ckSetTeks_(x.deskripsi) || [x.brand, x.artikel, x.style].map(ckSetTeks_).filter(Boolean).join(" / "));
  }) };
}

/** "1 set = CNX / MCONX A33: Dress Relarm 15 + Outer Relarm 15" (HTML, sudah di-escape). Tanpa harga anggota (v392).
 *  tanpaInduk: brand & artikelnya tidak diulang (surat jalan yang judul bloknya sudah artikel itu). */
function ckSetIsi_(b, tanpaInduk){
  const a = b.anggota || [], n = ckSetNamaAnggota_(a);
  const bagian = n.nama.map(rjdEscapeHtml_);   // harga anggota sengaja tidak dicetak (v392)
  const kepala = n.induk && !tanpaInduk ? [a[0].brand, a[0].artikel].map(ckSetTeks_).filter(Boolean).join(" / ") : "";
  return "1 set = " + (kepala ? rjdEscapeHtml_(kepala) + ": " : "") + bagian.join(" + ");
}

/** Satu blok set di INVOICE -- kerangka yang sama dengan blok produk (ck-sj-blok / ck-sj-matriks), kolom jumlahnya "Set".
 *  Surat jalan memakainya juga sampai v595 (tanpa harga); sejak itu isinya satu tabel: ckSjSetHtml_. */
function ckSetBlokHtml_(b){
  const kepala = '<tr><th class="ck-sj-warna">Warna</th>' +
    b.size.map(function(sz){ return '<th class="num">' + rjdEscapeHtml_(sz) + '</th>'; }).join("") +
    '<th class="num ck-sj-total">Set</th><th class="num ck-inv-sub">Subtotal</th></tr>';
  const baris = b.baris.map(function(w){
    let qw = 0;
    const sel = b.size.map(function(sz){
      const q = b.sel[w + "||" + sz] || 0;
      qw += q;
      return '<td class="num">' + (q ? q : '<span class="ck-sj-nol">&#8212;</span>') + '</td>';
    }).join("");
    return '<tr><td class="ck-sj-warna">' + rjdEscapeHtml_(w) + '</td>' + sel +
      '<td class="num ck-sj-total">' + qw + '</td>' +
      '<td class="num ck-inv-sub">' + formatRupiah(b.sub[w] || 0) + '</td></tr>';
  }).join("");
  const kaki = '<tr class="ck-sj-kaki"><td class="ck-sj-warna">Total</td>' +
    b.size.map(function(sz){
      let t = 0;
      b.baris.forEach(function(w){ t += b.sel[w + "||" + sz] || 0; });
      return '<td class="num">' + t + '</td>';
    }).join("") +
    '<td class="num ck-sj-total">' + b.totalSet + '</td>' +
    '<td class="num ck-inv-sub">' + formatRupiah(b.totalSub) + '</td></tr>';
  return '<div class="ck-sj-blok ck-set-blok">' +
    '<div class="ck-sj-judul">' + rjdEscapeHtml_(b.nama) +
      '<span>' + formatRupiah(b.harga) + ' / set</span></div>' +
    '<div class="ck-set-isi">' + ckSetIsi_(b) + '</div>' +
    // @PF-25: pembungkus penggulir .ck-sj-gulir (lihat simpro-cetak.css) -- tanpa itu angka terbelah di HP.
    '<div class="ck-sj-gulir"><table class="ck-dok-tabel ck-sj-matriks">' +
      '<thead>' + kepala + '</thead><tbody>' + baris + kaki + '</tbody></table></div>' +
  '</div>';
}

/* ---------- SURAT JALAN BER-SET: SATU TABEL (28 Des 2026, keputusan Femri "Ya, bangun seperti ini") ----------
 * Dulu blok set di atas, sisanya di blok per produk: Tunic M 130 pcs tertulis 72 di satu tabel dan 58 di tabel lain, dan penerima harus
 * menjumlahkannya sendiri (SJ-2612.367). Kesembilan surat jalan 261120/MCONX A31 berisi barang yang tidak berpasangan, karena Tunic dan
 * Celana dikirim di hari berbeda. Kini isi satu set = SATU tabel, dalam salah satu dari dua bentuk:
 *   "pcs"  tiap barang apa adanya (yang dihitung di karung); jumlah set disebut satu kalimat di bawahnya
 *   "set"  baris "Set lengkap", lalu "<anggota> saja" untuk yang tidak berpasangan di kiriman ini
 * Bawaannya "set" hanya kalau SEMUA barang ber-set berpasangan, selain itu "pcs". Sakelarnya tidak tercetak; ?bentuk=pcs|set mengunci pilihan.
 * Tanpa satu pun set lengkap: tidak ada sakelar, tabelnya "pcs". Pasangannya tetap dari ckSetGabung_, aturan yang sama dengan invoice.
 * NISAN: ckSetTotalSJ_ (ekor "termasuk N set (M pcs)") dan kotak "Catatan set" di surat jalan dihapus; kalimat di bawah tabel menggantikannya. */
let CK_SJ_BENTUK = (function(){ const v = ckGetQueryParam("bentuk"); return v === "pcs" || v === "set" ? v : ""; })();   // "" = otomatis
let CK_SJ_DATA = null;
function ckSjPilihBentuk(v){
  CK_SJ_BENTUK = v === "set" ? "set" : "pcs";
  try { const u = new URL(window.location.href); u.searchParams.set("bentuk", CK_SJ_BENTUK); history.replaceState(null, "", u.toString()); } catch (e) { /* alamat tetap */ }
  if (CK_SJ_DATA) ckRenderSuratJalan(CK_SJ_DATA);
}
function ckSjPilihBentukHtml_(bentuk){
  const t = function(v, label){ return '<button type="button" class="' + (bentuk === v ? "aktif" : "") + '" aria-pressed="' + (bentuk === v) + '" onclick="ckSjPilihBentuk(\'' + v + '\')">' + label + '</button>'; };
  return '<div class="ck-spk-pilih ck-no-print ck-sj-pilih"><span class="lbl">Tampilkan</span>' + t("pcs", "Per pcs") + t("set", "Per set") + '</div>';
}

/** FUNGSI MURNI. Isi surat jalan yang ber-set, per set menurut urutan munculnya: { set: [{ id, nama, anggota, isi, lepas, blok, ... }], lain: [item bukan set] }.
 *  isi & lepas = [per anggota: { warna: [], sel: { "warna||size": qty }, total }]; lepas = yang tidak berpasangan. */
function ckSjSusunSet_(items, daftarSet, gab){
  const peta = ckSetPeta_(daftarSet), per = {}, urut = [], lain = [];
  const kosong = function(s){ return s.anggota.map(function(){ return { warna: [], sel: {}, total: 0 }; }); };
  const tambah = function(x, it){
    const w = ckSetTeks_(it.warna) || "-", k = w + "||" + (ckSetTeks_(it.size) || "-"), q = Number(it.jumlah) || 0;
    if (x.warna.indexOf(w) === -1) x.warna.push(w);
    x.sel[k] = (x.sel[k] || 0) + q; x.total += q;
  };
  (items || []).forEach(function(it){
    const ai = ckSetAnggotaKe_(it, peta);
    if (ai === -1) { lain.push(it); return; }
    const s = peta[it.setId];
    if (!per[s.id]) { per[s.id] = { id: s.id, nama: s.nama, anggota: s.anggota, isi: kosong(s), lepas: kosong(s), blok: null, size: {}, total: 0, catatan: [] }; urut.push(s.id); }
    const p = per[s.id];
    tambah(p.isi[ai], it);
    p.size[ckSetTeks_(it.size) || "-"] = true; p.total += Number(it.jumlah) || 0;
    if (it.catatan && p.catatan.indexOf(it.catatan) === -1) p.catatan.push(it.catatan);
  });
  gab.sisa.forEach(function(it){ const ai = ckSetAnggotaKe_(it, peta); if (ai !== -1) tambah(per[it.setId].lepas[ai], it); });
  gab.blok.forEach(function(b){ per[b.id].blok = b; });   // tanpa harga: satu set = paling banyak satu blok
  const baku = ["XS","S","M","L","XL","2XL","3XL","4XL","5XL","All Size"];
  return { lain: lain, set: urut.map(function(id){
    const p = per[id];
    p.size = baku.filter(function(z){ return p.size[z]; }).concat(Object.keys(p.size).filter(function(z){ return baku.indexOf(z) === -1; }));
    p.isi.concat(p.lepas).forEach(function(x){ x.warna.sort(); });
    return p;
  }) };
}

/** Baris-baris satu barang: namanya di baris sendiri, lalu satu baris per warna. Jumlahnya ikut di baris nama kalau warnanya lebih dari satu. */
function ckSjBarisBarang_(nama, x, size, satuan, kelas){
  if (!x.total) return "";
  const k = kelas ? ' ' + kelas : '';
  return '<tr class="ck-sj-kel' + k + '"><td colspan="' + (size.length + 1) + '">' + nama + '</td><td class="num">' + (x.warna.length > 1 ? x.total + satuan : '') + '</td></tr>' +
    x.warna.map(function(w){
      let t = 0;
      const sel = size.map(function(z){ const q = x.sel[w + "||" + z] || 0; t += q; return '<td class="num">' + (q || '<span class="ck-sj-nol">&#8212;</span>') + '</td>'; }).join("");
      return '<tr class="ck-sj-rinci' + k + '"><td class="ck-sj-warna">' + rjdEscapeHtml_(w) + '</td>' + sel + '<td class="num ck-sj-total">' + t + satuan + '</td></tr>';
    }).join("");
}

/** Satu set di surat jalan = satu blok, satu tabel. Tanpa set lengkap, bentuk "set" jatuh ke "pcs": tidak ada yang bisa ditulis sebagai set. */
function ckSjSetHtml_(p, bentuk){
  const nama = ckSetNamaAnggota_(p.anggota).nama.map(rjdEscapeHtml_), b = p.blok, set = b ? b.totalSet : 0;
  const lepas = p.lepas.map(function(x, i){ return { nama: nama[i], n: x.total }; }).filter(function(x){ return x.n > 0; });
  const nLepas = lepas.reduce(function(a, x){ return a + x.n; }, 0), perSet = bentuk === "set" && set > 0;
  let badan, ket;
  if (perSet) {
    badan = ckSjBarisBarang_("Set lengkap", { warna: b.baris.slice().sort(), sel: b.sel, total: set }, p.size, " set", "ck-sj-lengkap") +
      p.lepas.map(function(x, i){ return ckSjBarisBarang_(nama[i] + " saja", x, p.size, " pcs", ""); }).join("");
    ket = set + ' set &#215; ' + p.anggota.length + ' = ' + (set * p.anggota.length) + ' pcs' +
      (nLepas ? ', ditambah ' + lepas.map(function(x){ return x.n; }).join(" + ") + ' pcs = ' + p.total + ' pcs' : '') + '.';
  } else {
    badan = p.isi.map(function(x, i){ return ckSjBarisBarang_(nama[i], x, p.size, "", ""); }).join("") +
      '<tr class="ck-sj-kaki"><td class="ck-sj-warna">Total</td>' + p.size.map(function(z){
        return '<td class="num">' + p.isi.reduce(function(a, x){ return a + x.warna.reduce(function(c, w){ return c + (x.sel[w + "||" + z] || 0); }, 0); }, 0) + '</td>';
      }).join("") + '<td class="num ck-sj-total">' + p.total + '</td></tr>';
    ket = !set ? 'Belum ada set lengkap di kiriman ini.' : 'Jadi <b>' + set + ' set lengkap</b>' +
      (nLepas ? ', ditambah ' + lepas.map(function(x, i){ return (i ? (i === lepas.length - 1 ? (i > 1 ? ', dan ' : ' dan ') : ', ') : '') + x.n + ' pcs ' + x.nama; }).join("") + ' yang pasangannya tidak ada di kiriman ini' : '') + '.';
  }
  return '<div class="ck-sj-blok ck-sj-set">' +
    '<div class="ck-sj-judul">' + rjdEscapeHtml_(p.nama) + '<span>' + (perSet ? set + ' set' + (nLepas ? ' + ' + nLepas + ' pcs' : '') : p.total + ' pcs') + '</span></div>' +
    '<div class="ck-set-isi">' + ckSetIsi_(p, ckSetTeks_(p.nama).toLowerCase() === ckSetTeks_(p.anggota[0].artikel).toLowerCase()) + '</div>' +
    // @PF-25: pembungkus penggulir .ck-sj-gulir (lihat simpro-cetak.css) -- tanpa itu angka terbelah di HP.
    '<div class="ck-sj-gulir"><table class="ck-dok-tabel ck-sj-matriks"><thead><tr><th class="ck-sj-warna">' + (perSet ? 'Isi kiriman' : 'Barang') + '</th>' +
      p.size.map(function(z){ return '<th class="num">' + rjdEscapeHtml_(z) + '</th>'; }).join("") + '<th class="num ck-sj-total">' + (perSet ? 'Jumlah' : 'Pcs') + '</th></tr></thead>' +
      '<tbody>' + badan + '</tbody></table></div>' +
    '<div class="ck-sj-ket">' + ket + '</div>' +
    (p.catatan.length ? '<div class="ck-sj-catatan">' + p.catatan.map(rjdEscapeHtml_).join(" &#183; ") + '</div>' : '') +
  '</div>';
}

/** Catatan set (tercetak) + galat baca set (layar saja). */
function ckSetCatatanHtml_(gab, setGalat){
  return (gab.catatan.length
      ? '<div class="ck-set-catatan"><b>Catatan set:</b> ' + gab.catatan.map(rjdEscapeHtml_).join(" ") + '</div>' : '') +
    (setGalat
      ? '<div class="ck-set-galat ck-no-print">' + rjdEscapeHtml_(setGalat) + ' &#8212; dokumen ini dicetak per potong.</div>' : '');
}

function ckRenderInvoice(d){
  const statusClass = d.status === "Lunas" ? "lp-badge-lunas" : (d.status === "DP Diterima" ? "lp-badge-dp" : "lp-badge-belum");

  // 30 Okt 2026 (set PO, butuh gs >= @427): anggota set digabung jadi blok per set; sisanya per produk seperti biasa.
  const gabSet = ckSetGabung_(d.items, d.set, true);
  const m = ckMatriksInvoice_(gabSet.sisa);

  const blokItem = m.blok.map(function(g){
    const kepala = '<tr><th class="ck-sj-warna">Warna</th>' +
      g.sizeUrut.map(function(sz){ return '<th class="num">' + rjdEscapeHtml_(sz) + '</th>'; }).join("") +
      '<th class="num ck-sj-total">Qty</th><th class="num ck-inv-sub">Subtotal</th></tr>';

    const baris = g.warna.map(function(w){
      let qw = 0;
      const sel = g.sizeUrut.map(function(sz){
        const q = g.sel[w + "||" + sz] || 0;
        qw += q;
        return '<td class="num">' + (q ? q : '<span class="ck-sj-nol">&#8212;</span>') + '</td>';
      }).join("");
      return '<tr><td class="ck-sj-warna">' + rjdEscapeHtml_(w) + '</td>' + sel +
        '<td class="num ck-sj-total">' + qw + '</td>' +
        '<td class="num ck-inv-sub">' + formatRupiah(g.sub[w] || 0) + '</td></tr>';
    }).join("");

    const kaki = '<tr class="ck-sj-kaki"><td class="ck-sj-warna">Total</td>' +
      g.sizeUrut.map(function(sz){
        let t = 0;
        g.warna.forEach(function(w){ t += g.sel[w + "||" + sz] || 0; });
        return '<td class="num">' + t + '</td>';
      }).join("") +
      '<td class="num ck-sj-total">' + g.totalQty + '</td>' +
      '<td class="num ck-inv-sub">' + formatRupiah(g.totalSub) + '</td></tr>';

    return '<div class="ck-sj-blok">' +
      '<div class="ck-sj-judul">' + rjdEscapeHtml_(g.nama) +
        '<span>' + formatRupiah(g.harga) + ' / pcs</span></div>' +
      // @PF-25: pembungkus penggulir .ck-sj-gulir (lihat simpro-cetak.css) -- tanpa itu angka terbelah di HP.
      '<div class="ck-sj-gulir"><table class="ck-dok-tabel ck-sj-matriks">' +
        '<thead>' + kepala + '</thead><tbody>' + baris + kaki + '</tbody></table></div>' +
    '</div>';
  }).join("");

  // Baris non-produk (ongkir, potongan) tetap sebagai tabel biasa -- ikut dibungkus (@PF-25): di 360 px
  // header "Deskri/psi" dan "Ongki/r" ikut pecah. ck-inv-lain membawa margin 20 px milik .ck-dok-tabel.
  const blokLain = m.lain.length
    ? '<div class="ck-sj-gulir ck-inv-lain"><table class="ck-dok-tabel"><thead><tr><th>Deskripsi</th>' +
        '<th class="num">Qty</th><th class="num">Harga Satuan</th><th class="num">Subtotal</th>' +
      '</tr></thead><tbody>' +
      m.lain.map(function(it){
        return '<tr><td>' + rjdEscapeHtml_(it.deskripsi) + '</td>' +
          '<td class="num">' + it.jumlah + '</td>' +
          '<td class="num">' + formatRupiah(it.hargaSatuan) + '</td>' +
          '<td class="num">' + formatRupiah(it.subtotal) + '</td></tr>';
      }).join("") +
      '</tbody></table></div>'
    : '';

  const barisItem = gabSet.blok.map(function(b){ return ckSetBlokHtml_(b); }).join("") +
    blokItem + blokLain + ckSetCatatanHtml_(gabSet, d.setGalat);

  // Urutan baris ringkasan SENGAJA: Subtotal -> Total Tagihan -> Pembayaran -> Sisa Tagihan.
  //
  // Sebelumnya baris pembayaran ditaruh DI ANTARA Subtotal & Total Tagihan, jadi kebacanya
  // seolah "Total Tagihan = Subtotal - pembayaran" -- padahal totalAkhir dari backend itu
  // NILAI YANG DITAGIHKAN (nggak dikurangi pembayaran). Akibatnya di invoice yang udah Lunas
  // kelihatan janggal: 7.266.000 - 7.266.000 tapi Total Tagihan tetap 7.266.000.
  // Prinsip akuntansi yang benar: Total Tagihan itu nilai barang/jasa yang ditagih & TIDAK
  // berubah karena pembayaran. Yang berkurang itu SISA tagihannya.
  //
  // Label pembayaran adaptif: kalau masih ada sisa -> memang "DP" (uang muka). Kalau sisanya
  // 0 -> itu pelunasan penuh, bukan DP, jadi disebut "Pembayaran Diterima". Ini yang bikin
  // nilai dari SD Pelunasan nggak lagi salah label sebagai "DP Diterima".
  //
  // Sisa Tagihan pakai d.outstanding DARI BACKEND, sengaja TIDAK dihitung ulang di frontend
  // (totalAkhir - dp) -- biar nggak ada kemungkinan angka di invoice beda sama angka di
  // Portal/Dashboard kalau backend punya logika potongan/pembulatan sendiri.
  // Label pembayaran pakai aturan BERSAMA (labelPembayaranDiterima_ di blok global) --
  // aturan yang sama persis dipakai kartu invoice di Portal/Detail Klien, biar dokumen
  // cetak & tampilan portal nggak pernah beda istilah. Huruf depannya dibesarkan karena
  // di sini posisinya sebagai label baris ringkasan.
  const adaPembayaran = d.dp > 0;
  const lunas = !(d.outstanding > 0);
  const labelDasar = labelPembayaranDiterima_(d.outstanding);
  const labelBayar = labelDasar.charAt(0).toUpperCase() + labelDasar.slice(1).replace(" diterima", " Diterima");

  // Backend (cetak-dokumen.gs) sekarang ngirim field baru: subtotal, totalTagihan,
  // potonganPajak, nilaiTransfer. Field lama (totalKotor/totalAkhir) masih dikirim
  // sebagai alias biar nggak putus, tapi di sini dipakai cuma sebagai cadangan.
  const nilaiSubtotal = (d.subtotal !== undefined) ? d.subtotal : d.totalKotor;
  const nilaiTotalTagihan = (d.totalTagihan !== undefined) ? d.totalTagihan : d.totalAkhir;
  const nilaiPPh = Number(d.potonganPajak) || 0;
  const nilaiTransfer = (d.nilaiTransfer !== undefined) ? d.nilaiTransfer : (nilaiTotalTagihan - nilaiPPh);

  const ringkasanBaris = [];
  ringkasanBaris.push('<div class="ck-dok-ringkasan-row"><span>Subtotal</span><span>' + formatRupiah(nilaiSubtotal) + '</span></div>');

  // Rincian komponen antara Subtotal & Total Tagihan. Cuma yang nilainya ADA yang
  // ditampilkan, jadi invoice sederhana tetap ringkas. Ini WAJIB buat dokumen tagihan:
  // tanpa rincian ini, klien lihat angka loncat (mis. subtotal 3.120.000 -> tagihan
  // 3.320.000) tanpa tau itu biaya kirim 200.000 -- gampang jadi pertanyaan/sengketa.
  [
    { nilai: d.biayaTambahan,    label: "Biaya Tambahan",     tanda: "+" },
    { nilai: d.biayaKirim,       label: "Biaya Kirim",        tanda: "+" },
    { nilai: d.biayaLainLain,    label: "Biaya Lain-lain",    tanda: "+" },
    { nilai: d.potonganLainLain, label: "Potongan Lain-lain", tanda: "-" }
  ].forEach(function(k){
    const v = Number(k.nilai) || 0;
    if (v > 0) {
      ringkasanBaris.push('<div class="ck-dok-ringkasan-row"><span>' + k.label + '</span><span>' +
        (k.tanda === "-" ? "-" : "") + formatRupiah(v) + '</span></div>');
    }
  });

  ringkasanBaris.push('<div class="ck-dok-ringkasan-row total"><span>Total Tagihan</span><span>' + formatRupiah(nilaiTotalTagihan) + '</span></div>');

  // PPh cuma ditampilkan kalau memang ada -- invoice tanpa potongan pajak tetap
  // ringkas kayak sebelumnya. "Nilai Transfer" nyusul biar klien jelas berapa yang
  // harus ditransfer (Total Tagihan dikurangi PPh yang mereka setor sendiri).
  if (nilaiPPh > 0) {
    ringkasanBaris.push('<div class="ck-dok-ringkasan-row"><span>Potongan Pajak (PPh)</span><span>-' + formatRupiah(nilaiPPh) + '</span></div>');
    ringkasanBaris.push('<div class="ck-dok-ringkasan-row"><span>Nilai Transfer</span><span>' + formatRupiah(nilaiTransfer) + '</span></div>');
  }
  if(adaPembayaran){
    ringkasanBaris.push('<div class="ck-dok-ringkasan-row"><span>' + labelBayar + '</span><span>-' + formatRupiah(d.dp) + '</span></div>');
  }
  // Baris penutup: ditampilkan kalau ada pembayaran (biar hitungannya nutup sampai nol) ATAU
  // masih ada sisa tagihan. Invoice tanpa pembayaran & tanpa sisa nggak perlu baris ini.
  if(adaPembayaran || d.outstanding > 0){
    const kelasSisa = lunas ? "ck-dok-ringkasan-row lunas" : "ck-dok-ringkasan-row outstanding";
    ringkasanBaris.push('<div class="' + kelasSisa + '"><span>Sisa Tagihan</span><span>' + formatRupiah(d.outstanding || 0) + '</span></div>');
  }

  const html =
    '<div class="ck-dok">' +
      ckHeaderHtml("INVOICE", d.idInvoice, d.tanggal) +
      ckPihakHtml(d, "Referensi Order", "Kode Order: " + rjdEscapeHtml_(d.kodeOrder) + '<br/>Produk: ' + rjdEscapeHtml_(d.namaProduk) +
        '<br/>Status: <span class="ck-badge-status ' + statusClass + '">' + rjdEscapeHtml_(d.status) + '</span>') +
      // barisItem SUDAH berisi tabel lengkap (satu per kelompok harga), jadi
      // tidak dibungkus <table> lagi -- membungkusnya menghasilkan tabel
      // bersarang yang rusak di sebagian browser dan berantakan saat dicetak.
      barisItem +
      '<div class="ck-dok-ringkasan">' +
        // Rekening HANYA muncul kalau masih ada yang harus dibayar.
        //
        // Invoice yang sudah Lunas tapi tetap memajang "silakan transfer ke
        // rekening ini" mengundang PEMBAYARAN DOBEL -- dokumen tagihan sering
        // disimpan lalu dibuka lagi berbulan-bulan kemudian, kadang oleh staf
        // keuangan klien yang berbeda dari yang membayar pertama kali. Waktu
        // itu terjadi, yang repot bukan cuma klien: RJD harus mengembalikan
        // uang dan menjelaskan.
        //
        // `lunas` di atas didefinisikan sebagai !(d.outstanding > 0), jadi
        // invoice DP Diterima yang masih bersisa TETAP menampilkannya.
        (lunas ? '' : ckRekeningHtml_()) +
        '<div class="ck-dok-ringkasan-box">' + ringkasanBaris.join("") + '</div>' +
      '</div>' +
      '<div class="ck-dok-ttd">' +
        '<div class="kolom">Hormat kami,<div class="garis"></div><div class="nama-ttd">RJD Apparel</div></div>' +
        '<div class="kolom">Diterima oleh,<div class="garis"></div><div class="nama-ttd">' + rjdEscapeHtml_(d.klien.nama) + '</div></div>' +
      '</div>' +
    '</div>';

  document.getElementById("ck-isi").innerHTML = html;
  document.title = "Invoice " + d.idInvoice + " -- RJD Apparel";
}

/**
 * Susun item pengiriman jadi MATRIKS warna x size, dikelompokkan per produk.
 *
 * Bentuk lama satu baris per (produk, warna, size) menghasilkan 14 baris untuk
 * satu artikel 4 warna x 4 size -- dan nama produknya diulang 14 kali. Petugas
 * gudang yang mencocokkan barang harus menyusuri seluruh halaman untuk
 * menjawab satu pertanyaan: "Beige L berapa?"
 *
 * Matriks menjawab itu dalam satu pandangan, dan muat di satu halaman.
 *
 * FUNGSI MURNI -- bisa diuji tanpa DOM.
 */
function ckMatriksPengiriman_(items){
  const urutSize = ["XS","S","M","L","XL","2XL","3XL","4XL","5XL","All Size"];
  const perProduk = {};
  const urutProduk = [];

  (items || []).forEach(function(it){
    const nama = String(it.deskripsi || "").trim() || "-";
    if(!perProduk[nama]){
      perProduk[nama] = { nama: nama, sel: {}, warna: [], size: {}, total: 0, catatan: [] };
      urutProduk.push(nama);
    }
    const p = perProduk[nama];
    const w = String(it.warna || "").trim() || "-";
    const sz = String(it.size || "").trim() || "-";
    if(p.warna.indexOf(w) === -1) p.warna.push(w);
    p.size[sz] = true;
    p.sel[w + "||" + sz] = (p.sel[w + "||" + sz] || 0) + (Number(it.jumlah) || 0);
    p.total += Number(it.jumlah) || 0;
    if(it.catatan && p.catatan.indexOf(it.catatan) === -1) p.catatan.push(it.catatan);
  });

  return urutProduk.map(function(nama){
    const p = perProduk[nama];
    // Size diurutkan mengikuti urutan baku, sisanya (ukuran custom seperti
    // "115*115") ditaruh di belakang menurut kemunculan -- bukan dibuang.
    const adaSize = Object.keys(p.size);
    const size = urutSize.filter(function(x){ return p.size[x]; })
      .concat(adaSize.filter(function(x){ return urutSize.indexOf(x) === -1; }));
    p.warna.sort();
    return { nama: nama, warna: p.warna, size: size, sel: p.sel,
             total: p.total, catatan: p.catatan };
  });
}

function ckRenderSuratJalan(d){
  // Set PO (butuh gs >= @427): tiap set satu tabel (ckSjSetHtml_), lalu produk yang bukan anggota set.
  CK_SJ_DATA = d;
  const gabSet = ckSetGabung_(d.items, d.set, false), isiSet = ckSjSusunSet_(d.items, d.set, gabSet);
  const bentuk = CK_SJ_BENTUK || (isiSet.set.every(function(p){ return p.blok && p.lepas.every(function(x){ return !x.total; }); }) ? "set" : "pcs");
  const blokProduk = isiSet.set.map(function(p){ return ckSjSetHtml_(p, bentuk); }).join("") +
    ckMatriksPengiriman_(isiSet.lain).map(function(p){
    const kepala = '<tr><th class="ck-sj-warna">Warna</th>' +
      p.size.map(function(sz){ return '<th class="num">' + rjdEscapeHtml_(sz) + '</th>'; }).join("") +
      '<th class="num ck-sj-total">Total</th></tr>';

    const baris = p.warna.map(function(w){
      let totalW = 0;
      const sel = p.size.map(function(sz){
        const q = p.sel[w + "||" + sz] || 0;
        totalW += q;
        // Sel kosong diberi tanda strip, bukan angka 0: petugas gudang perlu
        // membedakan "tidak dikirim" dari "dikirim nol" saat mencocokkan.
        return '<td class="num">' + (q ? q : '<span class="ck-sj-nol">&#8212;</span>') + '</td>';
      }).join("");
      return '<tr><td class="ck-sj-warna">' + rjdEscapeHtml_(w) + '</td>' + sel +
        '<td class="num ck-sj-total">' + totalW + '</td></tr>';
    }).join("");

    // Baris total per size di kaki tabel -- itu yang dipakai saat menghitung
    // barang per ukuran sebelum dimasukkan ke kardus.
    const kaki = '<tr class="ck-sj-kaki"><td class="ck-sj-warna">Total</td>' +
      p.size.map(function(sz){
        let t = 0;
        p.warna.forEach(function(w){ t += p.sel[w + "||" + sz] || 0; });
        return '<td class="num">' + t + '</td>';
      }).join("") +
      '<td class="num ck-sj-total">' + p.total + '</td></tr>';

    return '<div class="ck-sj-blok">' +
      '<div class="ck-sj-judul">' + rjdEscapeHtml_(p.nama) +
        '<span>' + p.total + ' pcs</span></div>' +
      // @PF-25: pembungkus penggulir .ck-sj-gulir (lihat simpro-cetak.css) -- tanpa itu angka terbelah di HP.
      '<div class="ck-sj-gulir"><table class="ck-dok-tabel ck-sj-matriks">' +
        '<thead>' + kepala + '</thead><tbody>' + baris + kaki + '</tbody></table></div>' +
      (p.catatan.length
        ? '<div class="ck-sj-catatan">' + p.catatan.map(rjdEscapeHtml_).join(" &#183; ") + '</div>'
        : '') +
    '</div>';
  }).join("");

  // 3C (v423, butuh gs >= @452): SJ dari packing membawa no. packing + total karung/plastik; status barang selain Normal dirinci (angkanya
  // SUDAH termasuk di tabel per warna x size); SJ batal tetap bisa dicetak staf, dengan tanda DIBATALKAN yang ikut tercetak.
  const esc = rjdEscapeHtml_;
  const batal = d.batal ? '<div class="ck-sj-batal"><b>DIBATALKAN</b>' + (d.waktuDibatalkan ? ' ' + esc(d.waktuDibatalkan) : '') +
    (d.dibatalkanOleh ? ' oleh ' + esc(d.dibatalkanOleh) : '') + (d.alasanBatal ? '<br/>Alasan: ' + esc(d.alasanBatal) : '') +
    '<br/>Surat jalan ini tidak berlaku; nomornya tidak dipakai ulang.</div>' : '';
  const perStatus = {};
  (d.items || []).forEach(function(it){
    const s = String(it.statusBarang || "").trim(); if (!s || s === "Normal") return;
    (perStatus[s] = perStatus[s] || []).push([it.warna, it.size].filter(Boolean).join(" ") + " " + (Number(it.jumlah) || 0));
  });
  const rincianStatus = Object.keys(perStatus).length ? '<div class="ck-sj-status"><b>Rincian status barang</b> (sudah termasuk di tabel di atas): ' +
    Object.keys(perStatus).map(function(s){ return '<b>' + esc(s) + '</b>: ' + perStatus[s].map(esc).join(", "); }).join(" &#183; ") + '</div>' : '';
  // BTJ (15 Des 2026, keputusan Femri; butuh gs btj.js): blok sendiri di bawah barang jadi, beralasan per baris. Surat jalan tanpa BTJ: kertasnya
  // persis seperti dulu. Surat jalan yang isinya hanya BTJ tidak punya tabel barang jadi.
  const btj = d.btj || [], nBtj = btj.reduce(function(a, b){ return a + (Number(b.jumlah) || 0); }, 0);
  const adaTagih = btj.some(function(b){ return b.ditagih; }), semuaTagih = btj.length > 0 && btj.every(function(b){ return b.ditagih; });
  const blokBtj = btj.length ? '<div class="ck-sj-blok ck-sj-btj"><div class="ck-sj-judul">Barang Tidak Jadi (BTJ)' + (semuaTagih ? '' : adaTagih ? '' : ' &#8212; tidak ditagih') +
    '<span>' + nBtj + ' pcs</span></div><div class="ck-sj-gulir"><table class="ck-dok-tabel"><thead><tr><th>Produk</th><th>Warna</th><th>Size</th><th>Alasan</th><th class="num">Qty</th></tr></thead><tbody>' +
    btj.map(function(b){
      return '<tr><td>' + esc(b.style || b.artikel || "-") + '</td><td>' + esc(b.warna || "-") + '</td><td>' + esc(b.size || "-") + '</td><td>' + esc(b.alasan || "-") +
        (adaTagih ? (b.ditagih ? ' <b>(ditagih)</b>' : ' (tidak ditagih)') : '') + '</td><td class="num">' + (Number(b.jumlah) || 0) + '</td></tr>';
    }).join("") + '</tbody></table></div></div>' : '';
  const barisTotal = btj.length
    ? 'Total Dikirim: ' + ((Number(d.jumlah) || 0) + nBtj) + ' pcs<div class="ck-sj-btj-pecah">barang jadi ' + (Number(d.jumlah) || 0) + ' pcs &#183; BTJ ' + nBtj + ' pcs</div>'
    : 'Total Dikirim: ' + d.jumlah + ' pcs';
  const html = (gabSet.blok.length ? ckSjPilihBentukHtml_(bentuk) : '') +
    '<div class="ck-dok">' +
      ckHeaderHtml("SURAT JALAN", d.idPengiriman, d.tanggal) + batal +
      ckPihakHtml(d, "Detail Pengiriman", "Kode Order: " + rjdEscapeHtml_(d.kodeOrder) + '<br/>Produk: ' + rjdEscapeHtml_(d.namaProduk) +
        '<br/>Jenis: ' + rjdEscapeHtml_(d.jenisPengiriman) + '<br/>Metode: ' + rjdEscapeHtml_(d.metode) +
        (d.noResi ? '<br/>No. Resi: ' + rjdEscapeHtml_(d.noResi) : '') +
        (d.idPacking ? '<br/>No. Packing: ' + esc(d.idPacking) + '<br/>Isi: ' + (Number(d.totalKarung) || 0) + ' karung &#183; ' + (Number(d.totalPlastik) || 0) + ' plastik' : '')) +
      blokProduk + rincianStatus + blokBtj +
      '<div style="text-align:right;font-weight:700;font-size:14px;margin-bottom:20px">' + barisTotal + '</div>' +
      ckSetCatatanHtml_({ catatan: [] }, d.setGalat) +
      (d.catatan ? '<div class="ck-dok-catatan"><b>Catatan:</b> ' + rjdEscapeHtml_(d.catatan) + '</div>' : '') +
      '<div class="ck-dok-ttd">' +
        '<div class="kolom">Dikirim oleh,<div class="garis"></div><div class="nama-ttd">RJD Apparel</div></div>' +
        '<div class="kolom">Diterima oleh,<div class="garis"></div><div class="nama-ttd">' + rjdEscapeHtml_(d.klien.nama) + '</div></div>' +
      '</div>' +
    '</div>';

  document.getElementById("ck-isi").innerHTML = html;
  document.title = (d.batal ? "BATAL -- " : "") + "Surat Jalan " + d.idPengiriman + " -- RJD Apparel";
}

/**
 * SURAT JALAN POTONGAN (v153) -- potongan yang keluar pabrik, BUKAN baju jadi.
 *
 * Dua sumber bermuara ke dokumen yang sama: potongan yang diambil dari stok
 * (SD Potongan Keluar) dan panel yang dipotong khusus (gelaran Panel Klien).
 * Backend yang menyatukan bentuk datanya; di sini tinggal digambar.
 *
 * Dibedakan TEGAS dari surat jalan biasa lewat judul dan satu kalimat
 * peringatan: yang diserahkan ini POTONGAN, bukan barang jadi. Petugas gudang
 * dan penerima harus langsung tahu bedanya tanpa membaca rinciannya -- salah
 * baca di sini berarti klien mengira menerima baju siap pakai.
 */
/**
 * ============================================================
 * v210 -- LAPORAN CUTTING per PO
 * ============================================================
 * Satu dokumen untuk tiga pembaca: klien (kain yang dititipkan ke mana
 * saja), kepala produksi (potong vs order, mutu), dan arsip. Bagian yang
 * datanya belum ada TETAP dicetak dengan keterangan "belum ada" -- laporan
 * yang diam-diam menghilangkan bagian membuat pembaca mengira bagian itu
 * tidak pernah ada.
 */
function ckTglIndo_(iso){
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso || "-";
  const b = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
  return Number(m[3]) + " " + b[Number(m[2]) - 1] + " " + m[1];
}
function ckAngka_(v, desimal){
  if (v === null || v === undefined || v === "") return "&#8212;";
  const n = Number(v); if (isNaN(n)) return rjdEscapeHtml_(v);
  return n.toLocaleString("id-ID", { minimumFractionDigits: 0, maximumFractionDigits: desimal === undefined ? 2 : desimal });
}
function ckTanda_(v){ if (v === null || v === undefined) return "&#8212;"; const n = Number(v); return (n > 0 ? "+" : "") + ckAngka_(n); }

/* ---------- LAPORAN CUTTING PER ROLL (opsi A, keputusan Femri 1 Nov 2026; butuh gs >= @430) ----------
 * PO yang dicatat lewat form cutting per roll (d.perRoll ada) dicetak berbentuk lembar tim "CUTTING MANSL288":
 * order vs cutting per size (3 baris), neraca kain dalam SATUAN KIRIM roll, lalu satu baris per roll dikelompokkan
 * per rasio dengan subtotal, roll di luar ambang ditandai, dan kalimat sorotan "N roll = X% short".
 * v400 (permintaan Femri): hasil tiap baris dipecah PER SIZE dalam kolom (size yang ada hasilnya di kelompok itu + Total),
 * menggantikan kolom Pcs dan teks "S 220 . 2XL 220" di sel subtotal/End cut/Total. Terukur di PDF A4: tetap tegak,
 * tidak dikecilkan (huruf label 9,375 pt), jumlah halaman MANSL 288 tetap 4.
 * Bagian lama "Konsumsi kain" (meter), "Sisa kain per roll" dan "Rincian gelaran" DIGANTI untuk kain berdata per roll
 * -- keduanya separuh cerita yang sama -- dan tetap dicetak untuk kain LAIN di PO yang sama yang belum per roll.
 * PO tanpa data per roll: bentuk lama, tidak tersentuh.
 * Semua angka dari server (laporan-cutting.js susunLaporanCuttingPerRoll_); di sini hanya disusun. */
function ckNorm_(s){ return String(s === null || s === undefined ? "" : s).trim().toLowerCase().replace(/\s+/g, " "); }
function ckKunciKw_(kain, warna){ return ckNorm_(String(kain || "").trim() || "(tanpa kain)") + "||" + ckNorm_(warna); }
const CK_NBSP = String.fromCharCode(160);
function ckSatuanTeks_(s){ return s === "m" ? "m" : (s === "kg" ? "kg" : "yd"); }   // v445: kelompok kg (dulu jatuh ke "yd" diam-diam)
/** Ukur asli di sel sisa kalau satuannya beda dari satuan kelompok ("12 (10,97 m)"). */
function ckUkurAsli_(x, satuan){
  if (x.sisaUkur === null || x.sisaUkur === undefined || !x.satuanUkur) return "";
  const su = x.satuanUkur === "m" ? "m" : "yd";
  return su === satuan ? "" : ' <span class="ck-lc-kecil ck-lc-ukur">(' + ckAngka_(x.sisaUkur) + CK_NBSP + su + ')</span>';
}
/** Size yang ADA hasilnya, urut kolom size PO lalu size di luar daftar. v400: menggantikan ckUrutSize_ (teks "S 220 . 2XL 220"
 *  di satu sel) -- rinciannya sekarang kolom tabel per roll. */
function ckSizeAda_(perSize, sz){
  return (sz || []).filter(function(s){ return perSize && perSize[s]; }).concat(Object.keys(perSize || {}).filter(function(s){ return (sz || []).indexOf(s) === -1 && perSize[s]; }));
}

/** 1. Order vs cutting per size -- tiga baris per warna (Order / Cutting / Balance), kolom = size. */
function ckLcOrderSize_(d){
  const sz = d.sizeKolom || [];
  const baris = (d.hasilPotong || []).map(function(h){
    const sel = function(v, tanda){ return '<td class="num' + (tanda && v < 0 ? ' ck-lc-merah' : '') + '">' + (tanda ? (v ? ckTanda_(v) : '0') : ckAngka_(v, 0)) + '</td>'; };
    const per = {}; (h.perSize || []).forEach(function(p){ per[p.size] = p; });
    const label = rjdEscapeHtml_(h.warna || "-") + (h.style ? '<div class="ck-lc-kecil">' + rjdEscapeHtml_(h.style) + '</div>' : '') +
      (h.tidakDiOrder ? '<div class="ck-lc-kecil ck-lc-merah">tidak ada di order</div>' : '');
    return '<tr class="ck-lc-os-awal"><td rowspan="3">' + label + '</td><th>Order</th>' + sz.map(function(s){ return sel((per[s] || {}).order || 0); }).join("") + sel(h.totalOrder || 0) + '</tr>' +
      '<tr><th>Cutting</th>' + sz.map(function(s){ return '<td class="num"><b>' + ckAngka_((per[s] || {}).potong || 0, 0) + '</b></td>'; }).join("") + '<td class="num"><b>' + ckAngka_(h.totalPotong || 0, 0) + '</b></td></tr>' +
      '<tr class="ck-lc-os-akhir"><th>Balance</th>' + sz.map(function(s){ return sel((per[s] || {}).selisih || 0, true); }).join("") + sel(h.selisih || 0, true) + '</tr>';
  }).join("");
  return '<div class="ck-lc-blok"><h2>1. Order vs cutting per size</h2>' + (baris
    ? '<div class="ck-lc-wrap"><table class="ck-dok-tabel ck-lc-tabel ck-lc-os"><thead><tr><th>Warna</th><th></th>' +
      sz.map(function(s){ return '<th class="num">' + rjdEscapeHtml_(s) + '</th>'; }).join("") + '<th class="num">Total</th></tr></thead><tbody>' + baris + ckLcSetBaris_(d, sz) + '</tbody></table></div>' +
      // 5 Nov 2026: 'set lengkap' di sini dulu berarti komponen satu style -- istilahnya kini milik SET PO (Dress + Outer), jadi kalimatnya diganti.
      '<p class="ck-lc-catatan">Cutting = potong lengkap per style (semua komponen style itu sudah ada pasangannya). ' +
      ((d.setPO || []).length ? 'Set lengkap = jumlah TERKECIL antaranggota set per size &#8212; satu style tanpa pasangannya bukan set. ' : '') +
      'Balance positif = kelebihan potong, negatif = kurang potong.</p>'
    : '<p class="ck-lc-kosong">Belum ada gelaran tercatat untuk PO ini.</p>') + '</div>';
}

/** Opsi 1 Femri (5 Nov 2026): kartu "Sisa akhir" terbaca sebagai stok kain UTUH -- klien MANSL 288 menuntut 98,52 yd dikembalikan,
 *  padahal angkanya HITUNGAN (sisa roll yang sudah Selesai - End cut yang memakai lagi potongan itu) dan wujudnya potongan pendek.
 *  Roll yang belum selesai tidak termasuk (server: sisaRollYd hanya dari roll Selesai), jadi disebut terpisah kalau ada. */
function ckLcSisaKartuSub_(s){ return 'potongan pendek dari ' + (s.rollSelesai || 0) + ' roll &#8212; <b>bukan kain utuh</b>'; }
function ckLcSisaCatatan_(s, u, diukur){
  const ec = Number(s.endCut) || 0, n = s.rollSelesai || 0;
  const awal = '<b>Sisa potongan</b> = sisa ' + n + ' roll saat selesai digelar (' + ckAngka_(s.sisaRoll) + CK_NBSP + u + ')';
  const isi = ec > 0
    ? awal + ' dikurangi End cut yang memakai lagi potongan itu (' + ckAngka_(ec) + CK_NBSP + u + '). Yang tertinggal berupa potongan-potongan pendek ' +
      'yang tersebar di roll-roll tersebut, bukan kain utuh; angkanya hasil hitungan' + (diukur ? '. Wujud fisiknya diukur sesudah End cut: lihat tabel Sisa akhir terukur di atas.' : ', belum diukur ulang.')
    : awal + ', diukur per roll. Wujudnya potongan sisa tiap roll, bukan kain utuh.';
  const belum = s.rollBelumSelesai ? ' ' + s.rollBelumSelesai + ' roll yang belum selesai tidak termasuk.' : '';
  return '<p class="ck-lc-catatan ck-lc-sisa-ket">' + isi + belum + '</p>';
}

/* ---------- 5 Nov 2026 (permintaan Femri): sisa akhir TERUKUR (opsi 2), set lengkap, masih di roll, versi untuk klien (opsi 3) ----------
 * Butuh gs >= @445 (setPO, ringkasan.set, ringkasan.masihDiRoll; ukurSisa sejak @444). Data gs lama tanpa medan itu = bentuk lama. */

/* ---- sisa akhir terukur (opsi 2). g.ukurSisa = pengukuran terbaru per kelompok: { idUkur, tanggal, oleh, catatan, baris: [{ wujud, potong,
 * panjang (SATUAN KELOMPOK), berat (kg), tujuan }] }. Hitungan TIDAK diganti: kartu tetap "Sisa potongan" hitungan, sub-nya menyebut angka
 * ukur, tabel di bawah kartu merinci per wujud & tujuan, dan kalimat banding menyebut selisihnya. */
function ckLcUkurAda_(v){ return v !== null && v !== undefined && v !== "" && !isNaN(Number(v)); }
function ckLcUkurSisaJumlah_(baris){
  const j = { panjang: 0, berat: 0, potong: 0, adaPj: false, adaKg: false };
  (baris || []).forEach(function(b){
    if (ckLcUkurAda_(b.panjang)) { j.panjang += Number(b.panjang); j.adaPj = true; }
    if (ckLcUkurAda_(b.berat)) { j.berat += Number(b.berat); j.adaKg = true; }
    if (ckLcUkurAda_(b.potong)) j.potong += Number(b.potong);
  });
  j.panjang = Math.round(j.panjang * 100) / 100; j.berat = Math.round(j.berat * 100) / 100;
  return j;
}
function ckLcUkurTeks_(x, u){ return [ckLcUkurAda_(x.potong) ? ckAngka_(x.potong, 0) + CK_NBSP + 'potong' : '', ckLcUkurAda_(x.panjang) ? ckAngka_(x.panjang) + CK_NBSP + u : '',
  ckLcUkurAda_(x.berat) ? ckAngka_(x.berat) + CK_NBSP + 'kg' : ''].filter(Boolean).join(', ') || '&#8212;'; }
function ckLcUkurSisaSub_(g, u){
  const j = ckLcUkurSisaJumlah_(g.ukurSisa.baris);
  return 'hitungan &#8212; <b>terukur ' + [j.adaPj ? ckAngka_(j.panjang) + CK_NBSP + u : '', j.adaKg ? ckAngka_(j.berat) + CK_NBSP + 'kg' : ''].filter(Boolean).join(' + ') + '</b>';
}
/** Tabel "Sisa akhir terukur" -- TIGA kolom, bukan lima (Potong/Panjang/Berat terpisah): tiap wujud cuma punya satu-dua angka, dan lima kolom
 *  terpotong di HP 390 px (terukur di pratinjau). */
/** Bagian sisa yang TERBUANG saat End cut (19 Nov 2026, Femri): selisih sisa potongan hitungan - panjang terukur BUKAN "tidak diukur" -- itu
 *  kain yang habis karena potongan sisa roll dipotong per panel saat End cut (tidak bisa digelar utuh seperti marker). Hanya kalau panjang
 *  sisa DIUKUR dan tidak melebihi hitungan; selain itu null (tanpa ukur panjang = memang tidak diukur; terukur > hitungan = periksa). */
function ckLcTerbuangEc_(g){
  const su = g && g.ukurSisa; if (!su) return null;
  const j = ckLcUkurSisaJumlah_(su.baris); if (!j.adaPj) return null;
  const t = Math.round(((Number((g.ringkasan || {}).sisaAkhir) || 0) - j.panjang) * 100) / 100;
  return t < -0.005 ? null : { terukur: j.panjang, terbuang: t };
}
/** K2 (Femri 3 Des 2026): panjang terukur LEBIH dari sisa potongan hitungan sampai ringkasan.toleransiLebihUkurPersen = selisih UKUR, bukan
 *  kesalahan -- kalimatnya "sesuai hitungan", bukan "periksa". null = tidak lebih, di luar toleransi, atau server lama (medan absen = 0 =
 *  kalimat lama). NERACA TIDAK DIUBAH: ckLcTerbuangEc_ tetap null untuk terukur > hitungan, jadi baris neraca tetap satu "Sisa kain" =
 *  hitungan dan jumlahnya tetap = kain diterima; yang berubah hanya kalimatnya. */
function ckLcLebihWajar_(g){
  const su = g && g.ukurSisa, s = (g && g.ringkasan) || {}, tol = Number(s.toleransiLebihUkurPersen) || 0; if (!su || !(tol > 0)) return null;
  const j = ckLcUkurSisaJumlah_(su.baris), h = Number(s.sisaAkhir) || 0; if (!j.adaPj || !(h > 0)) return null;
  const lebih = Math.round((j.panjang - h) * 100) / 100;
  return lebih > 0.005 && lebih <= h * tol / 100 + 0.005 ? { lebih: lebih, persen: Math.round(lebih / h * 1000) / 10, terukur: j.panjang, tol: tol } : null;
}
/** K1 (3 Des 2026): potongan kecil yang DIUKUR panjangnya sudah terhitung di panjang terukur -- yang boleh disebut "termasuk ... yang
 *  ditimbang" di dalam selisih hanya berat yang TIDAK berpanjang. Data lama (potongan kecil berat saja) = angka yang sama dengan j.berat. */
function ckLcBeratTanpaPanjang_(baris){
  let kg = 0, ada = false;
  (baris || []).forEach(function(b){ if (ckLcUkurAda_(b.berat) && !ckLcUkurAda_(b.panjang)) { kg += Number(b.berat); ada = true; } });
  return ada ? Math.round(kg * 100) / 100 : null;
}
/** opsi.tanpaBanding (Format klien): tanpa kalimat pembanding -- angkanya sudah di KET lembar itu (Terbuang End cut / Sisa terukur). */
function ckLcUkurSisa_(g, u, opsi){
  const su = g.ukurSisa; if (!su) return '';
  const s = g.ringkasan || {}, j = ckLcUkurSisaJumlah_(su.baris), NB = CK_NBSP;
  const isi = (su.baris || []).map(function(x){
    return '<tr><td>' + rjdEscapeHtml_(x.wujud) + '</td><td class="num">' + ckLcUkurTeks_(x, u) + '</td><td>' + rjdEscapeHtml_(x.tujuan || '') + '</td></tr>';
  }).join('');
  const tot = '<tr class="ck-lc-total"><td>Total</td><td class="num">' + [j.adaPj ? ckAngka_(j.panjang) + NB + u : '', j.adaKg ? ckAngka_(j.berat) + NB + 'kg' : ''].filter(Boolean).join(' + ') +
    '</td><td></td></tr>';
  const sisa = Math.round(((Number(s.sisaAkhir) || 0) - j.panjang) * 100) / 100;
  const W = ckLcLebihWajar_(g), kgTp = ckLcBeratTanpaPanjang_(su.baris);
  const banding = W
    ? 'Panjang terukur ' + ckAngka_(j.panjang) + NB + u + ' <b>sesuai</b> sisa potongan hitungan ' + ckAngka_(s.sisaAkhir) + NB + u + ' &#8212; lebih ' + ckAngka_(W.lebih) + NB + u +
      ' (' + ckAngka_(W.persen) + '%), dalam batas selisih ukur ' + ckAngka_(W.tol) + '%.'
    : sisa < -0.005
    ? 'Panjang terukur ' + ckAngka_(j.panjang) + NB + u + ' <b>lebih</b> dari sisa potongan hitungan ' + ckAngka_(s.sisaAkhir) + NB + u + ' &#8212; periksa sisa per roll atau gelaran End cut.'
    : (j.adaPj
      ? 'Sisa potongan hitungan ' + ckAngka_(s.sisaAkhir) + NB + u + ' &#8722; panjang terukur ' + ckAngka_(j.panjang) + NB + u + ' = <b>' + ckAngka_(sisa) + NB + u + '</b> terbuang saat End cut ' +
        '(potongan sisa dipotong per panel' + (kgTp !== null ? ', termasuk potongan kecil &amp; perca yang ditimbang ' + ckAngka_(kgTp) + NB + 'kg' : '') + ').'
      : 'Sisa potongan hitungan ' + ckAngka_(s.sisaAkhir) + NB + u + ' &#8722; panjang terukur ' + ckAngka_(j.panjang) + NB + u + ' = <b>' + ckAngka_(sisa) + NB + u + '</b> tidak diukur panjangnya' +
        (j.adaKg ? '; wujudnya potongan kecil &amp; perca yang ditimbang ' + ckAngka_(j.berat) + NB + 'kg.' : '.'));
  return '<div class="ck-lc-us"><div class="ck-lc-us-judul"><b>Sisa akhir terukur</b> &#183; diukur ' + ckTglIndo_(su.tanggal) + ' oleh ' + rjdEscapeHtml_(su.oleh || '-') + '</div>' +
    '<div class="ck-lc-wrap"><table class="ck-dok-tabel ck-lc-tabel ck-lc-us-tabel"><thead><tr><th>Wujud</th><th class="num">Hasil ukur</th><th>Tujuan</th></tr></thead>' +
    '<tbody>' + isi + tot + '</tbody></table></div>' +
    (opsi && opsi.tanpaBanding && !W ? (su.catatan ? '<p class="ck-lc-catatan">Catatan: ' + rjdEscapeHtml_(su.catatan) + '.</p>' : '')
      : '<p class="ck-lc-catatan">' + banding + (su.catatan ? ' Catatan: ' + rjdEscapeHtml_(su.catatan) + '.' : '') + '</p>') + '</div>';
}

/* ---- masih di roll (MCONX A34: 3 roll belum selesai = 424 yd tidak muncul di kartu mana pun). s.masihDiRoll dari gs >= @445:
 * { total, utuhRoll, utuh, sedangRoll, sedang, lainRoll, lain } -- utuh = belum dipotong, sedang = kirim - yang sudah tergelar (perkiraan). */
function ckLcMasihAda_(s){ return !!(s && s.masihDiRoll && (s.rollBelumSelesai || 0) > 0); }
function ckLcMasihSub_(m){ return [m.utuhRoll ? m.utuhRoll + ' roll utuh' : '', m.sedangRoll ? m.sedangRoll + ' sedang dipotong' : '', m.lainRoll ? m.lainRoll + ' lain' : ''].filter(Boolean).join(' &#183; '); }
function ckLcMasihCatatan_(s, u){
  if (!ckLcMasihAda_(s)) return '';
  const m = s.masihDiRoll, NB = CK_NBSP, bagian = [];
  if (m.utuhRoll) bagian.push(m.utuhRoll + ' roll utuh belum dipotong (' + ckAngka_(m.utuh) + NB + u + ')');
  if (m.sedangRoll) bagian.push(m.sedangRoll + ' roll sedang dipotong (&#177;' + ckAngka_(m.sedang) + NB + u + ', panjang roll dikurangi yang sudah tergelar)');
  if (m.lainRoll) bagian.push(m.lainRoll + ' roll diukur tanpa gelaran (' + ckAngka_(m.lain) + NB + u + ')');
  return '<p class="ck-lc-catatan ck-lc-masih-ket"><b>Masih di roll</b> = ' + bagian.join(', ') + '. Dengan itu material = konsumsi + short + sisa potongan + masih di roll.</p>';
}

/* ---- set lengkap (MCONX A34: "order 2400 pcs itu seharusnya 1200 set"). d.setPO dari gs >= @445: per set & warna, order set dan set lengkap =
 * angka TERKECIL antaranggota per size (Dress tanpa Outer bukan set). Baris per style tetap ditampilkan; set ditambahkan sesudahnya. */
function ckLcSetBaris_(d, sz){
  const sel = function(v, tanda){ return '<td class="num' + (tanda && v < 0 ? ' ck-lc-merah' : '') + '">' + (tanda ? (v ? ckTanda_(v) : '0') : ckAngka_(v, 0)) + '</td>'; };
  return (d.setPO || []).map(function(S){
    return (S.warna || []).map(function(W){
      const per = {}; (W.perSize || []).forEach(function(p){ per[p.size] = p; });
      const label = rjdEscapeHtml_(W.warna || '-') + '<div class="ck-lc-kecil"><b>Set ' + rjdEscapeHtml_(S.nama || '') + '</b>: ' + rjdEscapeHtml_((S.anggota || []).join(' + ')) + '</div>' +
        ((W.anggotaKurang || []).length ? '<div class="ck-lc-kecil ck-lc-merah">tanpa ' + rjdEscapeHtml_(W.anggotaKurang.join(', ')) + ' &#8212; belum ada set</div>' : '') +
        (W.orderBeda ? '<div class="ck-lc-kecil ck-lc-merah">order anggota tidak sama &#8212; dipakai yang terkecil</div>' : '');
      return '<tr class="ck-lc-os-awal ck-lc-os-set"><td rowspan="3">' + label + '</td><th>Order (set)</th>' + sz.map(function(s){ return sel((per[s] || {}).order || 0); }).join('') + sel(W.totalOrder || 0) + '</tr>' +
        '<tr class="ck-lc-os-set"><th>Set lengkap</th>' + sz.map(function(s){ return '<td class="num"><b>' + ckAngka_((per[s] || {}).potong || 0, 0) + '</b></td>'; }).join('') +
          '<td class="num"><b>' + ckAngka_(W.totalPotong || 0, 0) + '</b></td></tr>' +
        '<tr class="ck-lc-os-akhir ck-lc-os-set"><th>Balance</th>' + sz.map(function(s){ return sel((per[s] || {}).selisih || 0, true); }).join('') + sel(W.selisih || 0, true) + '</tr>';
    }).join('');
  }).join('');
}
/** Kartu Order & Hasil cutting. SELURUH order di dalam set (semuaDalamSet) -> dihitung dalam SET, pcs di keterangannya; sebagian -> tetap pcs
 *  dan jumlah set disebut. Tanpa set = bentuk lama. */
function ckLcKartuOrder_(d, kartu, labelHasil){
  const r = d.ringkasan || {}, st = r.set;
  const pcs = function(v){ return ckAngka_(v, 0) + ' <small>pcs</small>'; };
  const subPcs = r.persenSelisihPotong === null || r.persenSelisihPotong === undefined ? '' : (ckTanda_(r.selisihPotong) + ' pcs (' + ckTanda_(r.persenSelisihPotong) + '%) dari order');
  if (st && st.semuaDalamSet) {
    const sel = st.lengkap - st.order, persen = st.order ? Math.round(sel / st.order * 1000) / 10 : null;
    const style = (d.setPO || []).length === 1 ? (d.setPO[0].anggota || []).length + ' style per set' : st.jumlah + ' set';
    return kartu("Order", ckAngka_(st.order, 0) + ' <small>set</small>', ckAngka_(r.totalOrder, 0) + ' pcs &#183; ' + style) +
      kartu(labelHasil, ckAngka_(st.lengkap, 0) + ' <small>set</small>', (persen === null ? '' : ckTanda_(sel) + ' set (' + ckTanda_(persen) + '%) dari order &#183; ') +
        ckAngka_(r.totalPotong, 0) + ' pcs dipotong', sel < 0 ? 'kurang' : '');
  }
  return kartu("Order", pcs(r.totalOrder), st ? 'termasuk ' + ckAngka_(st.order, 0) + ' set' : '') +
    kartu(labelHasil, pcs(r.totalPotong), subPcs + (st ? (subPcs ? ' &#183; ' : '') + ckAngka_(st.lengkap, 0) + ' set lengkap' : ''), r.selisihPotong < 0 ? 'kurang' : '');
}

/* ---- versi untuk klien (opsi 3) ---- data SAMA dengan laporan internal, bentuk lain. Klien MANSL 288 menerima laporan internal dan membaca
 * "sisa 98,52 yd" sebagai kain utuh; laporan internal juga memuat hal yang bukan urusan klien (rasio, marker, short per roll, mutu, nama staf).
 * Isinya: (1) order vs cutting per size + set, (2) pemakaian kain sebagai NERACA yang menjumlah ke kain diterima (terpakai + sisa + selisih
 * panjang roll + masih di roll), (3) sisa kain dalam wujud fisiknya + tanda terima kalau ada yang dikembalikan. Hanya untuk PO per roll.
 * Dipilih lewat sakelar di layar (ck-no-print) atau ?versi=klien. Server tetap mengirim data lengkap -- halaman ini dibuka staf lalu dikirim
 * sebagai PDF; kalau suatu hari klien membukanya sendiri, server harus menyaring. */
// 18 Nov 2026: versi ketiga "format" = lembar per style+warna berbentuk lembar cutting klien (ckRenderLaporanCuttingFormatKlien_).
let CK_LC_VERSI = ckGetQueryParam("versi") === "klien" ? "klien" : (ckGetQueryParam("versi") === "format" ? "format" : "internal");
let CK_LC_DATA = null;
function ckLcPilihVersiHtml_(){
  return '<div class="ck-spk-pilih ck-no-print ck-lc-versi"><span class="lbl">Versi</span>' +
    '<button type="button" class="' + (CK_LC_VERSI === "internal" ? "aktif" : "") + '" onclick="ckLcPilihVersi(\'internal\')">Internal</button>' +
    '<button type="button" class="' + (CK_LC_VERSI === "klien" ? "aktif" : "") + '" onclick="ckLcPilihVersi(\'klien\')">Untuk klien</button>' +
    '<button type="button" class="' + (CK_LC_VERSI === "format" ? "aktif" : "") + '" onclick="ckLcPilihVersi(\'format\')">Format klien</button></div>';
}
function ckLcPilihVersi(v){
  CK_LC_VERSI = v === "klien" || v === "format" ? v : "internal";
  try { const u = new URL(window.location.href); if (CK_LC_VERSI !== "internal") u.searchParams.set("versi", CK_LC_VERSI); else u.searchParams.delete("versi"); history.replaceState(null, "", u.toString()); } catch (e) { /* alamat tetap */ }
  if (CK_LC_DATA) ckRenderLaporanCutting(CK_LC_DATA);
}
function ckLckPersen_(v, total){ return total ? ckAngka_(v / total * 100, 1) + '%' : ''; }
function ckLckNeraca_(g){
  const s = g.ringkasan || {}, u = ckSatuanTeks_(g.satuan), mat = Number(s.material) || 0, sh = Number(s.short) || 0;
  const baris = function(label, ket, v, kelas){ return '<tr' + (kelas ? ' class="' + kelas + '"' : '') + '><td>' + label + (ket ? '<div class="ck-lc-kecil">' + ket + '</div>' : '') + '</td>' +
    '<td class="num">' + ckAngka_(v) + '</td><td class="num">' + ckLckPersen_(v, mat) + '</td></tr>'; };
  const m = ckLcMasihAda_(s) ? s.masihDiRoll : null, T = ckLcTerbuangEc_(g);   // 19 Nov 2026: sisa terukur -> terbuang saat End cut + sisa kain terukur
  return '<div class="ck-lc-kel"><div class="ck-lc-kel-judul"><b>' + rjdEscapeHtml_(g.jenisKain) + ' &#183; ' + rjdEscapeHtml_(g.warna) + '</b></div>' +
    '<div class="ck-lc-wrap"><table class="ck-dok-tabel ck-lc-tabel ck-lck-neraca"><thead><tr><th>Uraian</th><th class="num">' + (u === 'yd' ? 'Yard' : 'Meter') + '</th><th class="num">%</th></tr></thead><tbody>' +
    baris('Terpakai untuk cutting', ckAngka_(s.pcs, 0) + ' pcs' + (s.perPcs === null || s.perPcs === undefined ? '' : ' &#183; rata-rata ' + ckAngka_(s.perPcs, 3) + CK_NBSP + u + '/pcs'), s.konsumsi) +
    (T ? baris('Terbuang saat End cut', 'kain sisa yang habis karena potongan sisa dipotong per panel', T.terbuang) +
         baris('Sisa kain terukur', 'potongan, diukur ' + ckTglIndo_(g.ukurSisa.tanggal) + ' &#8212; lihat bagian 3', T.terukur)
      : baris('Sisa kain', 'potongan pendek, bukan kain utuh' + (g.ukurSisa ? ' &#8212; diukur, lihat bagian 3' : ''), s.sisaAkhir)) +
    (sh >= 0 ? baris('Selisih panjang roll', 'kain yang tergelar ditambah sisanya lebih pendek dari panjang di label roll', sh)
      : baris('Kelebihan panjang roll', 'kain yang tergelar ditambah sisanya lebih panjang dari label roll', sh)) +
    (m ? baris('Masih di roll', ckLcMasihSub_(m) + ' &#8212; belum selesai dipotong', m.total) : '') +
    baris('<b>Kain diterima</b>', ((s.rollSelesai || 0) + (s.rollBelumSelesai || 0)) + ' roll', mat, 'ck-lc-total') +
    '</tbody></table></div></div>';
}
function ckLckSisa_(g, klien){
  const s = g.ringkasan || {}, u = ckSatuanTeks_(g.satuan), su = g.ukurSisa, NB = CK_NBSP;
  const judul = '<div class="ck-lc-kel-judul"><b>' + rjdEscapeHtml_(g.jenisKain) + ' &#183; ' + rjdEscapeHtml_(g.warna) + '</b></div>';
  if (!su) return '<div class="ck-lc-kel">' + judul + '<p class="ck-lc-catatan">Sisa kain &#177;' + ckAngka_(s.sisaAkhir) + NB + u + ' berupa potongan-potongan pendek ' +
    'dari ' + (s.rollSelesai || 0) + ' roll, bukan kain utuh. Wujud fisiknya belum diukur.</p></div>';
  const j = ckLcUkurSisaJumlah_(su.baris);
  const pulang = (su.baris || []).filter(function(x){ return /klien/i.test(x.tujuan || ''); });
  const tabel = '<div class="ck-lc-wrap"><table class="ck-dok-tabel ck-lc-tabel ck-lck-sisa"><thead><tr><th>Wujud</th><th class="num">Hasil ukur</th><th>Tujuan</th></tr></thead><tbody>' +
    (su.baris || []).map(function(x){ return '<tr><td>' + rjdEscapeHtml_(x.wujud) + '</td><td class="num">' + ckLcUkurTeks_(x, u) + '</td><td>' + rjdEscapeHtml_(x.tujuan || '') + '</td></tr>'; }).join('') +
    '</tbody></table></div>';
  // 19 Nov 2026 (Femri): selisih hitungan - terukur habis saat End cut (potongan sisa dipotong per panel) -- bukan 'sisanya'.
  const T = ckLcTerbuangEc_(g);
  const ket = T ? '<p class="ck-lc-catatan">Diukur ' + ckTglIndo_(su.tanggal) + ' sesudah cutting: ' + ckAngka_(T.terukur) + NB + u + ' potongan' + (j.potong ? ' (' + ckAngka_(j.potong, 0) + ' potong)' : '') +
      '. Dari sisa hitungan ' + ckAngka_(s.sisaAkhir) + NB + u + ', ' + ckAngka_(T.terbuang) + NB + u + ' terbuang saat End cut karena potongan sisa dipotong per panel' +
      (ckLcBeratTanpaPanjang_(su.baris) !== null ? ' (termasuk potongan kecil &amp; perca yang ditimbang ' + ckAngka_(ckLcBeratTanpaPanjang_(su.baris)) + NB + 'kg)' : '') + '.' + (su.catatan ? ' Catatan: ' + rjdEscapeHtml_(su.catatan) + '.' : '') + '</p>'
    : '<p class="ck-lc-catatan">Diukur ' + ckTglIndo_(su.tanggal) + ' sesudah cutting. Sisa kain ' + ckAngka_(s.sisaAkhir) + NB + u + ' di bagian 2 adalah hitungan; ' +
    (j.adaPj ? ckAngka_(j.panjang) + NB + u + ' di antaranya terukur sebagai potongan' + (j.potong ? ' (' + ckAngka_(j.potong, 0) + ' potong)' : '') : 'panjangnya tidak diukur') +
    (j.adaKg ? ', sisanya potongan kecil &amp; perca seberat ' + ckAngka_(j.berat) + NB + 'kg' : '') + '.' + (su.catatan ? ' Catatan: ' + rjdEscapeHtml_(su.catatan) + '.' : '') + '</p>';
  // 3 Des 2026 (K2): terukur lebih dari hitungan dalam batas selisih ukur -> "sesuai", menggantikan kalimat "di antaranya terukur".
  const W = ckLcLebihWajar_(g);
  const ketW = W ? '<p class="ck-lc-catatan">Diukur ' + ckTglIndo_(su.tanggal) + ' sesudah cutting: ' + ckAngka_(W.terukur) + NB + u + ' potongan' + (j.potong ? ' (' + ckAngka_(j.potong, 0) + ' potong)' : '') +
      ' &#8212; sesuai sisa kain hitungan ' + ckAngka_(s.sisaAkhir) + NB + u + ' di bagian 2 (selisih ukur ' + ckAngka_(W.lebih) + NB + u + ', ' + ckAngka_(W.persen) + '%).' +
      (j.adaKg ? ' Potongan kecil &amp; perca ditimbang ' + ckAngka_(j.berat) + NB + 'kg.' : '') + (su.catatan ? ' Catatan: ' + rjdEscapeHtml_(su.catatan) + '.' : '') + '</p>' : '';
  const terima = pulang.length ? '<div class="ck-lck-terima"><div class="ck-lck-terima-judul"><b>Tanda terima sisa kain</b></div>' +
    '<p>Sisa kain berikut diserahkan kepada ' + rjdEscapeHtml_(klien) + ':</p><ul>' +
    pulang.map(function(x){ return '<li>' + rjdEscapeHtml_(x.wujud) + ' &#8212; ' + ckLcUkurTeks_(x, u) + '</li>'; }).join('') + '</ul>' +
    '<div class="ck-lck-isian"><span>Tanggal serah terima</span><span class="ck-lck-titik"></span></div>' +
    '<div class="ck-dok-ttd ck-lck-ttd"><div class="kolom">Diserahkan,<div class="garis"></div><div class="nama-ttd">RJD Apparel</div></div>' +
    '<div class="kolom">Diterima,<div class="garis"></div><div class="nama-ttd">' + rjdEscapeHtml_(klien) + '</div></div></div></div>' : '';
  return '<div class="ck-lc-kel">' + judul + tabel + (ketW || ket) + terima + '</div>';
}
function ckLckSatuan_(PR){ const u = (PR.kelompok || []).map(function(g){ return ckSatuanTeks_(g.satuan); }); return u.every(function(x){ return x === u[0]; }) ? u[0] : null; }
function ckRenderLaporanCuttingKlien_(d, PR){
  const kartu = function (lbl, nilai, sub, kelas) {
    return '<div class="ck-lc-kartu' + (kelas ? ' ' + kelas : '') + '"><div class="lbl">' + lbl + '</div><div class="nilai">' + nilai + '</div>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div>'; };
  const u = ckLckSatuan_(PR), jumlah = function(k){ return PR.kelompok.reduce(function(a, g){ return a + (Number((g.ringkasan || {})[k]) || 0); }, 0); };
  const uh = u ? ' <small>' + u + '</small>' : '', klien = d.namaKlien || 'Klien';
  const meta = '<div class="ck-lc-meta">' +
    '<div><span>Klien</span><b>' + rjdEscapeHtml_(d.namaKlien || '-') + '</b></div>' +
    '<div><span>Artikel</span><b>' + rjdEscapeHtml_(d.artikel || '-') + '</b></div>' +
    (d.noSO ? '<div><span>No. SO</span><b>' + rjdEscapeHtml_(d.noSO) + '</b></div>' : '') +
    '<div><span>Periode cutting</span><b>' + (d.periode ? ckTglIndo_(d.periode.mulai) + ' &#8211; ' + ckTglIndo_(d.periode.selesai) : '&#8212;') + '</b></div>' + '</div>';
  const ringkas = '<div class="ck-lc-ringkasan">' + ckLcKartuOrder_(d, kartu, "Hasil cutting") +
    kartu("Kain diterima", u ? ckAngka_(Math.round(jumlah('material') * 100) / 100) + uh : 'lihat bagian 2', u ? (jumlah('rollSelesai') + jumlah('rollBelumSelesai')) + ' roll' : '') +
    kartu("Terpakai", u ? ckAngka_(Math.round(jumlah('konsumsi') * 100) / 100) + uh : 'lihat bagian 2') +
    // 19 Nov 2026: SEMUA kelompok sudah diukur & terpecah -> kartu = sisa kain TERUKUR, terbuang saat End cut di keterangannya; selain itu bentuk lama.
    (function(){ const TT = PR.kelompok.map(ckLcTerbuangEc_); if (!u || !TT.length || TT.some(function(t){ return !t; }))
        return kartu("Sisa kain", u ? ckAngka_(Math.round(jumlah('sisaAkhir') * 100) / 100) + uh : 'lihat bagian 3', 'potongan pendek');
      const tk = TT.reduce(function(a, t){ return a + t.terukur; }, 0), tb = TT.reduce(function(a, t){ return a + t.terbuang; }, 0);
      return kartu("Sisa kain", ckAngka_(Math.round(tk * 100) / 100) + uh, 'terukur &#183; ' + ckAngka_(Math.round(tb * 100) / 100) + CK_NBSP + u + ' terbuang saat End cut'); })() + '</div>';
  const html = ckLcPilihVersiHtml_() + '<div class="ck-dok ck-lc ck-lck">' +
    ckHeaderHtml("LAPORAN CUTTING", rjdEscapeHtml_(d.idPurchaseOrder || ''), 'Dicetak ' + ckTglIndo_(d.tanggalCetak)) +
    meta + ringkas + ckLcOrderSize_(d) +
    '<div class="ck-lc-blok"><h2>2. Pemakaian kain</h2>' + PR.kelompok.map(ckLckNeraca_).join('') +
      '<p class="ck-lc-catatan">Terpakai = kain yang tergelar untuk cutting, termasuk potongan-potongan sisa yang dipakai lagi untuk melengkapi hasil. ' +
      'Selisih panjang roll dihitung per roll: panjang di label dikurangi kain yang tergelar dan sisanya.</p></div>' +
    '<div class="ck-lc-blok"><h2>3. Sisa kain</h2>' + PR.kelompok.map(function(g){ return ckLckSisa_(g, klien); }).join('') + '</div>' +
    '<div class="ck-dok-ttd ck-lck-ttd-akhir">' +
      '<div class="kolom">Dibuat,<div class="garis"></div><div class="nama-ttd">Kepala Cutting</div></div>' +
      '<div class="kolom">Diterima,<div class="garis"></div><div class="nama-ttd">' + rjdEscapeHtml_(klien) + '</div></div>' +
    '</div></div>';
  document.getElementById("ck-isi").innerHTML = html;
  document.title = "Laporan Cutting " + (d.idPurchaseOrder || "") + " -- RJD Apparel";
}

/* ---------- LAPORAN CUTTING: FORMAT KLIEN (18 Nov 2026, permintaan klien lewat Femri; versi ketiga di samping Internal & Untuk klien) ----------
 * Lembar per STYLE + WARNA berbentuk lembar cutting klien: kotak kepala (Style, Color, Qty order, Actual cutting, Balance), tabel rasio size
 * (Order / Cutting / Balance per size), lalu satu baris per roll dikelompokkan per RASIO dengan kolom Marker (panjang gelaran, pemakaian per pc,
 * qty per layer), Cutting per roll (layer, total qty, sisa bahan), Hasil cutting per size, Bahan actual, Selisih bahan per roll, dan KET berisi
 * neraca kain. Baris End cut ditaruh DI RASIO marker yang dipakainya (seperti lembar klien), dan baris TOTAL QTY HASIL CUTTING menjumlah
 * semuanya KECUALI Jumlah layer, Total quantity dan Sisa bahan (Femri 19 Nov 2026). Baris subtotal per rasio dihapus 18 Nov 2026.
 * SEMUA angka dari server (laporan-cutting.js susunLaporanCuttingPerRoll_) -- di sini hanya disusun ulang; tidak ada hitungan baru selain
 * (a) jumlah baris per rasio (supaya kertas menjumlah lurus) dan (b) panjang gelaran & qty per layer per pemakaian = aktual / layer dan
 * pcs / layer (identik dengan panjang marker + allowance x layer di server, dan tetap ada untuk End cut yang tidak membawa data marker).
 * Pemakaian bahan per pc = panjang gelaran / qty per layer (konsumsi marker), BUKAN konsumsi rata-rata kelompok.
 * 2 Des 2026 (Femri, MCONX A31): lembar yang memotong SATU SET utuh (Tunic + Celana dari satu kain) menulis kotak kepala & tabel Rasio size
 * dalam SET dari d.setPO (ckLcfSet_), bukan pcs kedua style dijumlah; kolom Rasio berisi NAMA marker, bukan nomor urut.
 * 2 Des 2026 (Femri, cetak A31 dilihat di layar): nama rasio di SETIAP baris, tanggal 'dd/mm/yy', kepala 'Bahan per-pc' / 'Qty per layer' /
 * 'Total qty', angka desimal tepat 2 angka di belakang koma (ckLcfDes_), dan lembar di layar selebar kertas (simpro-cetak.css). */
/* Sel KET merentang paling banyak sekian baris (18 Nov 2026, cetak Femri: halaman 1 hanya kotak kepala, tabel lompat ke halaman 2).
 * Dulu KET merentang SELURUH badan; rentang rowspan yang barisnya break-inside: avoid tidak dipotong Chrome, jadi seluruh badan jadi
 * satu blok yang didorong ke halaman berikutnya (terukur uji/ukur-lcf-halaman.py, 6 rasio x 8 roll). Isi KET +-196 px = 9 baris cetak
 * 24 px; 10 = tidak ada baris yang melar (6 baris terukur melar jadi 35 px). Sisa kolomnya sel kosong ck-lcf-ket-lanjut. */
const CK_LCF_KET_BARIS = 10;
/** Halaman cetak A4 MENDATAR hanya selama Format klien tampil (18 Nov 2026). Dulu lewat halaman BERNAMA (.ck-lcf { page: ck-lcf }):
 *  pergantian nama halaman MEMAKSA ganti halaman, dan halaman live punya div kosong Blogger SESUDAH dokumen (#unused-required-section,
 *  halaman 'auto') -> satu halaman KOSONG di ujung tiap cetak, dan dialog cetak tetap menawarkan Tegak. @page polos tanpa nama tidak
 *  memaksa ganti halaman dan membuat dialog langsung mendatar. Dipasang/dilepas di sini supaya dokumen lain di cetak.html tetap tegak. */
function ckLcfHalaman_(pasang){
  let st = document.getElementById("ck-lcf-halaman");
  if (!pasang) { if (st) st.remove(); return; }
  if (!st) { st = document.createElement("style"); st.id = "ck-lcf-halaman"; document.head.appendChild(st); }
  st.textContent = "@page { size: A4 landscape; margin: 8mm; }";
}
function ckLcfNum_(v){ const n = Number(v); return v === null || v === undefined || v === "" || isNaN(n) ? null : n; }
function ckLcfSel_(v, desimal){ return v === null || v === undefined ? '' : ckAngka_(v, desimal); }
/** Tanggal ringkas 'dd/mm/yy' (2 Des 2026, Femri: 'ringkas penulisan tanggalnya agar menghemat lebar kolom'): '24/11/26', bukan '24 Nov 2026'.
 *  Versi Internal & Untuk klien tetap ckTglIndo_. Tanpa tanggal (data gs lama) = sel kosong. */
function ckLcfTgl_(iso){
  if (!iso) return '';
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[3] + '/' + m[2] + '/' + m[1].slice(2) : rjdEscapeHtml_(iso);
}
/** Angka DESIMAL: tepat 2 angka di belakang koma (2 Des 2026, Femri: 'angka desimal cukup 2 angka dibelakang koma'). Selalu dua, bukan
 *  'paling banyak dua', supaya koma sekolom lurus: '91,60' di bawah '106,87', bukan '91,6' (cetak A31: Bahan actual & Selisih campur 1-2
 *  angka). Untuk kolom ukuran kain (panjang gelaran, bahan per-pc, sisa, actual, selisih) dan KET; kolom bilangan bulat (yd kirim, qty per
 *  layer, layer, qty, size) tetap ckAngka_. Nilai yang membulat ke nol ditulis '0,00' tanpa tanda (bukan '-0,00'). */
function ckLcfDes_(v){
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v); if (isNaN(n)) return rjdEscapeHtml_(v);
  const r = Math.round(n * 100) / 100;
  return (r === 0 ? 0 : r).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function ckLcfDesTanda_(v){
  if (v === null || v === undefined || v === '') return '&#8212;';
  const r = Math.round(Number(v) * 100) / 100;
  return (r > 0 ? '+' : '') + ckLcfDes_(r);
}
/** Order per size untuk lembar ini.
 *  19 Nov 2026 (Femri, MCONX A33: "setiap tabel sesuai style yang dipotong"): server menyebut style yang DIPOTONG di kain+warna ini (g.style,
 *  dari kolom Style gelaran; gs >= @469) -> order = baris hasilPotong warna itu yang style-nya ada di daftar. Dulu SEMUA style berwarna sama
 *  dijumlah (Dress 1.540 + Outer 1.540 = 3.080) padahal lembar Polo Linen hanya memotong Dress (1.578): balance -1.502 palsu, kini +38.
 *  Tanpa daftar (data lama, gelaran tanpa Style) atau daftar yang tidak cocok dengan satu baris order pun: semua style berwarna sama, seperti
 *  dulu -- lebih baik lembar lama daripada order 0 karena ejaan style gelaran beda dari order. Kain yang memotong dua style: keduanya dijumlah,
 *  sama seperti hasil cutting kain itu. */
function ckLcfOrder_(d, g){
  const w = ckNorm_(g.warna), perSize = {}, style = [];
  const pilih = (g.style || []).map(function(s){ return { ar: ckNorm_(s.artikel), st: ckNorm_(s.style) }; });
  const cocok = function(h){ return pilih.some(function(s){ return s.st === ckNorm_(h.style) && (!s.ar || !h.artikel || s.ar === ckNorm_(h.artikel)); }); };
  const warnaIni = (d.hasilPotong || []).filter(function(h){ return ckNorm_(h.warna) === w && !h.tidakDiOrder; });
  const perStyle = pilih.length ? warnaIni.filter(cocok) : [];
  const baris = perStyle.length ? perStyle : warnaIni;
  let total = 0;
  baris.forEach(function(h){
    const st = [h.artikel, h.style].filter(Boolean).join(" / ");
    if (st && style.indexOf(st) === -1) style.push(st);
    (h.perSize || []).forEach(function(x){ if (x.order) perSize[x.size] = (perSize[x.size] || 0) + x.order; });
    total += Number(h.totalOrder) || 0;
  });
  return { perSize: perSize, total: total, style: style, perStyle: perStyle.length > 0, baris: baris };
}
/** SET yang dipotong di lembar ini, atau null (2 Des 2026, Femri pada MCONX A31: "rasio order vs cutting per size terhitung dua kali padahal
 *  set tunik dan celana"). Tunic & Celana dipotong dari SATU kain + warna, jadi lembarnya menjumlah order kedua style (2.640 + 2.640 = 5.280)
 *  dan hasil kelompok (5.280 pcs), padahal klien memesan 2.640 SET. Angka set diambil dari d.setPO (server setLengkapLaporan_, gs >= @445:
 *  order set & set lengkap = angka TERKECIL antaranggota per size). Sejak gs @495 pemakaian per roll membawa style (dipakai mengelompokkan
 *  baris, ckLcfPerStyle_), tetapi angka set TETAP dari server: set lengkap dihitung atas SEMUA kain, bukan atas lembar ini saja.
 *  Dipakai HANYA kalau tidak ambigu, selain itu null = pcs seperti dulu:
 *  (1) baris order lembar = TEPAT anggota satu set (tanpa style lepas di sampingnya);
 *  (2) set itu punya warna lembar dengan semua anggotanya, dan order antaranggota sama (orderBeda = dipakai yang terkecil -- di sini tidak);
 *  (3) tidak ada lembar LAIN berwarna sama yang (mungkin) memotong anggotanya: set lengkap server dihitung atas SEMUA kain, jadi ia hanya
 *      sama dengan hasil lembar ini kalau seluruh set dipotong dari kain lembar ini. Lembar lain tanpa daftar style (data lama) = mungkin. */
function ckLcfSet_(d, g, ord, PR){
  const w = ckNorm_(g.warna), kunci = function(daftar){ return daftar.slice().sort().join("||"); };
  const st = (ord.baris || []).map(function(h){ return ckNorm_(h.style); });
  if (!st.length || st.some(function(x){ return !x; })) return null;
  const S = (d.setPO || []).filter(function(s){ return kunci((s.anggota || []).map(ckNorm_)) === kunci(st); })[0];
  if (!S) return null;
  const W = (S.warna || []).filter(function(x){ return ckNorm_(x.warna) === w; })[0];
  if (!W || W.orderBeda || (W.anggotaKurang || []).length) return null;
  const lain = ((PR || {}).kelompok || []).some(function(g2){
    if (g2 === g || ckNorm_(g2.warna) !== w) return false;
    return !(g2.style || []).length || g2.style.some(function(x){ return st.indexOf(ckNorm_(x.style)) !== -1; });
  });
  if (lain) return null;
  const per = {}; (W.perSize || []).forEach(function(p){ per[p.size] = p; });
  return { S: S, W: W, per: per };
}
/** Kunci style lembar (dari server) untuk mengurutkan & menghitung kain per style; '' = tanpa daftar style (data lama). */
function ckLcfKunciStyle_(g){ return (g.style || []).map(function(s){ return ckNorm_([s.artikel, s.style].filter(Boolean).join(" / ")); }).join("; "); }
/** Baris pemakaian: satu per (roll, pemakaian) + End cut, URUT TANGGAL lalu NOMOR ROLL -- urutan kerja di halaman cutting per roll.
 *  3 Des 2026 (Femri, cetak MCONX A31): "diurutkan seperti urutan input data di halaman cutting per roll ... roll yang digelar belum selesai
 *  dan sisa rollnya tidak perlu dikelompokkan tapi barisnya sesuai waktu input/tanggal". Dulu (sampai v468) baris DIKELOMPOKKAN per rasio urut
 *  abjad kode marker (Celana Rasio 1, 2, 3, 4, Tunik Rasio 1, ...): tanggal melompat mundur di tengah lembar (25/11, 26/11, 30/11, 21/11,
 *  20/11) dan roll yang dipakai dua rasio terpisah jauh. Nama marker sudah tertulis di SETIAP baris (v467), jadi kelompoknya tidak membawa apa-apa.
 *  Urutan: (1) tanggal pemakaian; (2) dalam satu tanggal, baris roll dulu lalu End cut (End cut memakai kumpulan sisa roll); (3) nomor roll
 *  secara angka (9 sebelum 10) -- urutan Neraca per roll di halaman cutting; (4) urutan pemakaian dari server (penutup terakhir). Jam input
 *  SENGAJA tidak dipakai: payload tidak membawanya, dan koreksi gelaran menulis gelaran BARU (jamnya pindah ke saat koreksi, tanggalnya tetap).
 *  Roll belum dipakai (tanpa pemakaian) paling akhir, urut nomor roll; baris tanpa tanggal (payload gs lama) sesudah yang bertanggal.
 *  ANGKA MILIK ROLL pada roll yang digelar lebih dari sekali (Femri, roll 59 A31: "gelaran tanggal 25 data kainnya 127 dan sisa kosong, tanggal
 *  26 data kainnya kosong dan sisa kainnya 6,01"): panjang KIRIM di baris PERTAMA roll itu (urutan tampil), SISA & SELISIH di baris PENUTUP
 *  (pemakaian terakhir dari server). Jadi sisa kosong = roll belum habis di gelaran itu; kirim kosong tapi sisa terisi = gelaran penutup.
 *  Dulu kirim ikut di baris penutup, sehingga gelaran pertama tampak tanpa kain. Jumlah kolom kirim / sisa / selisih lembar tidak berubah. */
function ckLcfBaris_(g){
  const baris = [];
  (g.rasio || []).forEach(function(R){
    (R.roll || []).forEach(function(x){
      const pk = (x.pakai || []).length ? x.pakai : [null];
      pk.forEach(function(p, i){
        const akhir = i === pk.length - 1;
        baris.push({ jenis: 'roll', artikel: p ? p.artikel || '' : '', style: p ? p.style || '' : '', gaya: p ? ckLcfGaya_(p.artikel, p.style) : '',
          kode: p ? p.kode : R.kode, tanggal: p && p.tanggal, noRoll: x.noRoll, roll: x, belumDipakai: !p, penutup: akhir, kirim: null,
          lapis: p ? p.lapis : null, pcs: p ? p.pcs : null, aktual: p ? (pk.length > 1 ? p.aktual : x.aktual) : null, perSize: p ? (pk.length > 1 ? p.perSize : x.perSize) : {},
          sisa: akhir ? x.sisa : null, selisih: akhir ? x.selisih : null, status: x.status, sisaUkur: x.sisaUkur, satuanUkur: x.satuanUkur });
      });
    });
  });
  ((g.endCut || {}).gelaran || []).forEach(function(e){
    baris.push({ jenis: 'endcut', artikel: e.artikel || '', style: e.style || '', gaya: ckLcfGaya_(e.artikel, e.style), kode: e.kode, tanggal: e.tanggal, noRoll: 'END CUT', penutup: true, kirim: null, lapis: e.lapis, pcs: e.pcs, aktual: e.aktual, perSize: e.perSize || {}, sisa: null, selisih: null });
  });
  baris.forEach(function(b, i){ b.asal = i; });   // urutan server = penentu terakhir (sort stabil yang tidak bergantung pada mesin JS)
  const angka = function(v){ return v ? 1 : 0; };
  baris.sort(function(a, b){
    return (angka(a.belumDipakai) - angka(b.belumDipakai)) || (angka(!a.tanggal) - angka(!b.tanggal)) ||
      (a.tanggal && a.tanggal !== b.tanggal ? (a.tanggal < b.tanggal ? -1 : 1) : 0) ||
      (angka(a.jenis === 'endcut') - angka(b.jenis === 'endcut')) ||
      String(a.noRoll || '').localeCompare(String(b.noRoll || ''), 'id', { numeric: true }) || (a.asal - b.asal);
  });
  // Kirim di baris PERTAMA tiap roll menurut urutan TAMPIL (bukan urutan server): yang dibaca orang adalah urutan di kertas.
  const sudah = [];
  baris.forEach(function(b){ if (b.jenis !== 'roll' || sudah.indexOf(b.roll) !== -1) return; sudah.push(b.roll); b.kirim = b.roll.kirim; });
  // Nisan 19 Nov 2026: subtotal per rasio dibuang (baris subtotal dihapus 18 Nov 2026, jumlah layer di baris TOTAL dicabut 19 Nov 2026).
  // Nisan 3 Des 2026: ckLcfRasio_ (kelompok per rasio urut kode, End cut di akhir rasionya) diganti daftar rata ini.
  return baris;
}
/** Kunci style satu baris ('artikel||style', ternormalkan) -- '' = gelaran tanpa Style (data lama) atau payload gs < @495 yang tidak
 *  membawa artikel/style per pemakaian. Bentuk kuncinya sama dengan catatStyle di server (laporan-cutting.js): artikel + style. */
function ckLcfGaya_(artikel, style){ return ckNorm_(style) ? ckNorm_(artikel) + '||' + ckNorm_(style) : ''; }
/** Baris lembar DIKELOMPOKKAN PER STYLE (3 Des 2026, Femri pada MCONX A31: Tunic Relarm 9 & Celana Relarm 9 dipotong dari SATU kain + warna,
 *  jadi keduanya satu lembar dan barisnya bercampur). Kembalian: [{ judul, baris, tanpaTotal }] urut seperti kotak Style di kepala (urutan
 *  order), lalu style yang tidak di order; di dalam kelompok urutan ckLcfBaris_ (tanggal, nomor roll). null = satu daftar seperti dulu.
 *  Dikelompokkan HANYA kalau tidak ambigu: (1) SETIAP baris terpakai membawa style gelarannya (satu baris tanpa style -- data lama atau gs
 *  < @495 -- membuat seluruh lembar tetap satu daftar: kelompok yang memuat baris tak bertuan akan menyesatkan jumlahnya); (2) baris terpakai
 *  memotong LEBIH dari satu style. Roll belum dipakai (tanpa gelaran, tanpa style) = kelompok 'Belum dipakai' paling akhir, tanpa TOTAL. */
function ckLcfPerStyle_(baris, g, ord){
  const pakai = baris.filter(function(b){ return !b.belumDipakai; });
  if (!pakai.length || pakai.some(function(b){ return !b.gaya; })) return null;
  const urut = [], nama = {};
  const catat = function(ar, st){ const k = ckLcfGaya_(ar, st); if (!k || nama[k]) return; nama[k] = { artikel: String(ar || '').trim(), style: String(st || '').trim() }; urut.push(k); };
  (ord.baris || []).forEach(function(h){ catat(h.artikel, h.style); });
  (g.style || []).forEach(function(x){ catat(x.artikel, x.style); });
  pakai.forEach(function(b){ catat(b.artikel, b.style); });
  const kel = urut.map(function(k){ return { kunci: k, baris: pakai.filter(function(b){ return b.gaya === k; }) }; }).filter(function(x){ return x.baris.length; });
  if (kel.length < 2) return null;
  // Judul = nama style saja kalau semua kelompok satu artikel (artikelnya sudah di kotak Style); selain itu 'artikel / style'.
  const satuArtikel = kel.every(function(x){ return ckNorm_(nama[x.kunci].artikel) === ckNorm_(nama[kel[0].kunci].artikel); });
  const hasil = kel.map(function(x){ const n = nama[x.kunci];
    return { judul: satuArtikel ? n.style : [n.artikel, n.style].filter(Boolean).join(' / '), baris: x.baris, tanpaTotal: false }; });
  const belum = baris.filter(function(b){ return b.belumDipakai; });
  if (belum.length) hasil.push({ judul: 'Belum dipakai', baris: belum, tanpaTotal: true });
  // Kirim di baris PERTAMA tiap roll menurut urutan TAMPIL (aturan ckLcfBaris_) -- sesudah dikelompokkan urutan tampil bisa berbeda dari
  // daftar rata: roll yang dipakai Celana dulu lalu ditutup Tunic tampil PERTAMA di kelompok Tunic (kelompok pertama). Sisa & selisih tetap
  // di baris penutup, jadi baris itu memegang keduanya (seperti penutup bertanggal lebih awal, jalan154 F23b). Jumlah kolom kirim tetap.
  const sudah = [];
  hasil.forEach(function(K){ K.baris.forEach(function(b){
    if (b.jenis !== 'roll') return;
    if (sudah.indexOf(b.roll) !== -1) { b.kirim = null; return; }
    sudah.push(b.roll); b.kirim = b.roll.kirim;
  }); });
  return hasil;
}
/** Isi kotak Style di kepala lembar. Beberapa style SATU artikel -> 'MCONX A31 (Tunic Relarm 9 & Celana Relarm 9)' (3 Des 2026, Femri; dulu
 *  'MCONX A31 / Tunic Relarm 9; MCONX A31 / Celana Relarm 9'). Satu style, artikel berbeda, atau baris order tanpa style: seperti dulu. */
function ckLcfJudulStyle_(ord){
  const b = ord.baris || [];
  if (b.length < 2 || !String(b[0].artikel || '').trim() || b.some(function(h){ return !String(h.style || '').trim() || ckNorm_(h.artikel) !== ckNorm_(b[0].artikel); })) return ord.style.join('; ');
  const st = [], ada = {};
  b.forEach(function(h){ const t = String(h.style).trim(); if (!ada[ckNorm_(t)]) { ada[ckNorm_(t)] = 1; st.push(t); } });
  if (st.length < 2) return ord.style.join('; ');
  return String(b[0].artikel).trim() + ' (' + st.slice(0, -1).join(', ') + ' & ' + st[st.length - 1] + ')';
}
function ckLcfLembar_(d, g, nomorLembar, tampilKain, PR){
  const u = ckSatuanTeks_(g.satuan), s = g.ringkasan || {}, ord = ckLcfOrder_(d, g), set = ckLcfSet_(d, g, ord, PR);
  // Kolom size = size yang ada di order ATAU hasil kelompok ini (ATAU di set lembar ini), urut kolom size PO.
  const gabung = {}; Object.keys(ord.perSize).forEach(function(z){ gabung[z] = 1; }); Object.keys(s.perSize || {}).forEach(function(z){ if (s.perSize[z]) gabung[z] = 1; });
  if (set) Object.keys(set.per).forEach(function(z){ if (set.per[z].order || set.per[z].potong) gabung[z] = 1; });
  const szK = ckSizeAda_(gabung, d.sizeKolom || []);
  const cutTotal = Number(s.pcs) || 0;
  // Kotak kepala & tabel Rasio size: dalam SET kalau lembar memotong satu set utuh (ckLcfSet_), selain itu pcs seperti dulu. Badan per roll
  // dan baris TOTAL tetap pcs -- tiap roll digelar dengan marker satu style.
  const A = set ? { order: function(z){ return (set.per[z] || {}).order || 0; }, potong: function(z){ return (set.per[z] || {}).potong || 0; },
                    totalOrder: Number(set.W.totalOrder) || 0, totalPotong: Number(set.W.totalPotong) || 0, satuan: ' <small>set</small>' }
                : { order: function(z){ return ord.perSize[z] || 0; }, potong: function(z){ return (s.perSize || {})[z] || 0; },
                    totalOrder: ord.total, totalPotong: cutTotal, satuan: '' };
  const balance = A.totalPotong - A.totalOrder;
  const kotak = function(lbl, nilai, kelas){ return '<tr><th>' + lbl + '</th><td class="' + (kelas || '') + '">' + nilai + '</td></tr>'; };
  const kiri = '<table class="ck-lcf-kotak"><tbody>' +
    kotak('Style', rjdEscapeHtml_(ckLcfJudulStyle_(ord) || d.artikel || '-')) +
    kotak('Color', rjdEscapeHtml_(g.warna || '-')) +
    (tampilKain ? kotak('Kain', rjdEscapeHtml_(g.jenisKain || '-')) : '') +
    kotak('Qty order', ckAngka_(A.totalOrder, 0) + A.satuan, 'num') +   // 19 Nov 2026 (Femri): 'Qty order', bukan Q'ty
    kotak('Actual cutting', ckAngka_(A.totalPotong, 0) + A.satuan, 'num') +
    kotak('Balance', ckTanda_(balance) + A.satuan, 'num' + (balance < 0 ? ' ck-lc-merah' : '')) + '</tbody></table>';
  const selBal = function(z){ const b = (Number(A.potong(z)) || 0) - A.order(z); return '<td class="num' + (b < 0 ? ' ck-lc-merah' : '') + '">' + ckTanda_(b) + '</td>'; };
  const kanan = '<table class="ck-lcf-rasiosize"><thead><tr><th>Rasio size' + (set ? ' (set)' : '') + '</th>' + szK.map(function(z){ return '<th class="num">' + rjdEscapeHtml_(z) + '</th>'; }).join('') + '<th class="num">Total</th></tr></thead><tbody>' +
    '<tr><th>Quantity order</th>' + szK.map(function(z){ return '<td class="num">' + ckAngka_(A.order(z), 0) + '</td>'; }).join('') + '<td class="num"><b>' + ckAngka_(A.totalOrder, 0) + '</b></td></tr>' +
    '<tr><th>Quantity cutting</th>' + szK.map(function(z){ return '<td class="num">' + ckAngka_(A.potong(z), 0) + '</td>'; }).join('') + '<td class="num"><b>' + ckAngka_(A.totalPotong, 0) + '</b></td></tr>' +
    '<tr><th>Balance</th>' + szK.map(selBal).join('') + '<td class="num' + (balance < 0 ? ' ck-lc-merah' : '') + '"><b>' + ckTanda_(balance) + '</b></td></tr></tbody></table>';

  const baris = ckLcfBaris_(g);
  const nUtama = 10 + szK.length + 1 + 2;   // kolom sebelum KET
  // Lebar kolom Rasio menurut nama TERPANJANG lembar ini (2 Des 2026, nama di setiap baris): nama yang membungkus membuat SEMUA barisnya dua
  // tingkat. Terukur 4,6-5,4 px per huruf untuk nama hidup pada 10,5 px tebal (5,6 = cadangan), 1% kertas = 10,62 px. Paling kecil 9%
  // ('Tunik Rasio 1' 63 px -- sisanya untuk kolom angka), paling besar 22% (nama hidup terpanjang 35 huruf = 175 px). Kolom persen mendapat
  // ruang LEBIH DULU daripada kolom otomatis; kertas yang sesak (7 size) menyempitkannya sampai min-width 72 px, lalu namanya membungkus.
  const hurufNama = baris.reduce(function(m, b){ return Math.max(m, String(b.kode || '').length); }, 0);
  const persenRasio = Math.min(22, Math.max(9, Math.ceil((hurufNama * 5.6 + 7) / 10.62)));
  // Kolom size SAMA LEBAR (3 Des 2026, Femri): lebarnya dari teks terpanjang kolom size lembar ini -- nama size di kepala atau angka terbesar
  // (jumlah per size kelompok >= angka baris mana pun). Terukur 6,4 px per huruf untuk angka 10,5 px + padding 2 x 3 px + garis; paling
  // kecil 2 huruf. Dulu tiap kolom selebar isinya sendiri, jadi 'S' sempit dan '2XL' lebar di lembar yang sama.
  const hurufSz = szK.reduce(function(m, z){ return Math.max(m, String(z).length, ckAngka_((s.perSize || {})[z] || 0, 0).length); }, 2);
  const lebarSz = Math.ceil(hurufSz * 6.4 + 8);
  const selSz = function(ps, pcs){ return szK.map(function(z){ return '<td class="num ck-lcf-sz">' + (ps && ps[z] ? ckAngka_(ps[z], 0) : '') + '</td>'; }).join('') +
    '<td class="num ck-lcf-sztot">' + (pcs === null || pcs === undefined ? '' : '<b>' + ckAngka_(pcs, 0) + '</b>') + '</td>'; };
  const barisHtml = [];
  const perStyle = ckLcfPerStyle_(baris, g, ord);
  // Baris TOTAL = HASIL CUTTING SAJA (3 Des 2026, Femri): jumlah bahan kirim / actual / selisih di baris itu dihapus (A31: 6.779 / 6.578,03 /
  // +44,61) -- angkanya sudah di KET (Bahan, Act, Short/Lebih). Lembar per style: satu baris TOTAL di ujung TIAP kelompok, dijumlah dari
  // baris kelompok itu (pcs per size + total), di dalam badan tabel; lembar satu daftar: satu baris TOTAL di tfoot seperti dulu.
  const jumlahHc = function(rows){ const ps = {}; let pcs = 0;
    rows.forEach(function(b){ Object.keys(b.perSize || {}).forEach(function(z){ ps[z] = (ps[z] || 0) + (Number(b.perSize[z]) || 0); }); pcs += Number(b.pcs) || 0; });
    return { ps: ps, pcs: pcs }; };
  const kakiHc = function(judul, ps, pcs){ return '<tr class="ck-lcf-kaki"><td colspan="10">TOTAL QTY HASIL CUTTING' + (judul ? ' ' + rjdEscapeHtml_(String(judul).toUpperCase()) : '') +
    (set ? ' (PCS)' : '') + '</td>' + selSz(ps, pcs) + '<td></td><td></td></tr>'; };
  const barisSatu = function(b){
    // 2 Des 2026 (Femri, MCONX A31): kolom Rasio = NAMA marker (Kode Marker SD Marker, mis. 'Tunik Rasio 1'). Dulu nomor urut grup -- urut
    // abjad kode, jadi '5' = Tunik Rasio 1 dan tidak bisa dicocokkan dengan marker mana pun. Roll belum dipakai (tanpa marker) = tanda pisah.
    // Sore harinya (Femri, cetak A31): nama di SETIAP baris, bukan hanya baris pertama rasionya -- tiap baris terbaca sendiri seperti lembar
    // klien. Lebar kolomnya diatur simpro-cetak.css supaya nama hidup yang wajar tetap satu baris (baris tabel tidak jadi dua tingkat).
    const label = b.kode ? '<b class="ck-lcf-rasio-nama">' + rjdEscapeHtml_(b.kode) + '</b>' : '<b>&#8212;</b>';
    const pj = b.lapis ? b.aktual / b.lapis : null, ql = b.lapis ? b.pcs / b.lapis : null, perPc = pj && ql ? pj / ql : null;
    // Sisa bahan: angka satuan kelompok SAJA (Femri 18 Nov 2026: 'tampilkan angka dalam yard saja') -- ukur asli '(1,52 m)' hanya di
    // versi Internal & Untuk klien.
    const sisa = b.jenis === 'endcut' ? '&#8212;' : ckLcfDes_(b.sisa);
    // Roll belum selesai: statusnya ('dipakai', 'belum dipakai') di baris PENUTUP -- tempat selisihnya akan tertulis (3 Des 2026; dulu di baris
    // ber-kirim, yang waktu itu baris yang sama).
    const sel = b.jenis === 'endcut' ? '&#8212;' : (b.selisih === null || b.selisih === undefined ? (b.penutup && b.status && b.status !== 'Selesai' ? '<span class="ck-lc-kecil">' + rjdEscapeHtml_(String(b.status).toLowerCase()) + '</span>' : '') : ckLcfDesTanda_(b.selisih));
    // Nisan 3 Des 2026 (Femri): tanda kecil 'sebagian' di bawah nomor roll (gelaran yang BELUM menghabiskan rollnya) DIBUANG -- ia membuat
    // baris itu dua tingkat. Artinya tetap terbaca dari kolomnya: kirim terisi + sisa kosong = roll belum habis, kirim kosong + sisa terisi =
    // gelaran penutup. Kelas tr ck-lcf-lanjut tetap (penanda untuk uji, tanpa gaya).
    // Rata TENGAH (3 Des 2026, Femri): Roll, kirim, Panjang gelaran, Bahan per-pc, Qty per layer, Jumlah layer, Total qty, size & Total (CSS
    // ck-lcf-c / ck-lcf-sz / ck-lcf-sztot). Sisa bahan, Bahan actual, Selisih tetap rata KANAN: angka berdesimal yang dibandingkan antarbaris.
    barisHtml.push('<tr class="' + (b.jenis === 'endcut' ? 'ck-lcf-ec' : '') + (b.penutup ? '' : ' ck-lcf-lanjut') + '">' +
      '<td class="ck-lcf-tgl">' + ckLcfTgl_(b.tanggal) + '</td>' +
      '<td class="ck-lcf-rasio">' + label + '</td>' +
      '<td class="ck-lcf-roll">' + rjdEscapeHtml_(b.noRoll || '-') + '</td><td class="num ck-lcf-c">' + ckLcfSel_(b.kirim) + '</td>' +
      '<td class="num ck-lcf-c">' + ckLcfDes_(pj) + '</td><td class="num ck-lcf-c">' + ckLcfDes_(perPc) + '</td>' +
      '<td class="num ck-lcf-c">' + ckLcfSel_(ql === null ? null : Math.round(ql * 100) / 100) + '</td>' +
      '<td class="num ck-lcf-c">' + ckLcfSel_(b.lapis, 0) + '</td><td class="num ck-lcf-c">' + ckLcfSel_(b.pcs, 0) + '</td><td class="num">' + sisa + '</td>' +
      selSz(b.perSize, b.pcs) +
      '<td class="num">' + ckLcfDes_(b.aktual) + '</td><td class="num' + (b.selisih < 0 ? ' ck-lc-merah' : '') + '">' + sel + '</td></tr>');
    // Nisan 18 Nov 2026: baris 'Subtotal <kode marker>' per rasio DIHAPUS atas permintaan Femri (revisi sesudah cetak pertama). Akibatnya
    // kode marker tidak lagi tercetak -- kolom Rasio hanya nomornya. Sejak 2 Des 2026 kode itu kembali, sebagai NAMA di kolom Rasio (di atas).
  };
  if (!perStyle) baris.forEach(barisSatu);
  else perStyle.forEach(function(K){
    // Kepala kelompok: nama style selebar kolom utama (KET tetap satu sel di kanan -- baris ini ikut mekanisme rentang KET di bawah).
    barisHtml.push('<tr class="ck-lcf-style"><td class="ck-lcf-style-judul" colspan="' + nUtama + '">' + rjdEscapeHtml_(K.judul) + '</td></tr>');
    K.baris.forEach(barisSatu);
    if (!K.tanpaTotal) { const J = jumlahHc(K.baris); barisHtml.push(kakiHc(K.judul, J.ps, J.pcs)); }
  });
  // KET = neraca kain kelompok (BAHAN = ACT + SHORT + SISA + MASIH DI ROLL), satu sel di sisi kanan sepanjang badan tabel.
  const m = ckLcMasihAda_(s) ? s.masihDiRoll : null, NB = CK_NBSP;
  // 20 Nov 2026 (Femri): selisih roll di KET bertanda SAMA dengan kolom Selisih bahan per-roll (ckTanda_(-short)): kurang = 'Short -x'
  // (merah), lebih = 'Lebih +x'. Dulu 'Short' + s.short (positif = kurang) -> roll yang LEBIH panjang tercetak 'SHORT -25,35 yd' di samping
  // TOTAL +25,35. Sejak 3 Des 2026 baris TOTAL tidak lagi memuat selisih -- KET satu-satunya tempat jumlah kain lembar. Garis jumlah tetap =
  // Bahan (Act - selisih + sisa + masih di roll).
  const selRoll = Math.round(-(Number(s.short) || 0) * 100) / 100;
  const ketSelisih = '<div class="ck-lcf-ket-baris"><span>' + (selRoll > 0 ? 'Lebih' : 'Short') + '</span><b' + (selRoll < 0 ? ' class="ck-lc-merah"' : '') + '>' +
    ckLcfDesTanda_(selRoll) + NB + u + '</b></div>';
  // Angka KET tepat 2 desimal (2 Des 2026): kolomnya rata kanan, jadi koma lurus hanya kalau jumlah angka di belakangnya sama.
  const ketBaris = function(lbl, v, kelas){ return '<div class="ck-lcf-ket-baris' + (kelas ? ' ' + kelas : '') + '"><span>' + lbl + '</span><b>' + (ckLcfDes_(v) || '&#8212;') + NB + u + '</b></div>'; };
  // 19 Nov 2026 (Femri): sesudah sisa diukur, 'Sisa' dipecah jadi Terbuang End cut + Sisa terukur (jumlahnya = sisa hitungan, jadi garis
  // jumlah tetap = Bahan). Belum diukur / tanpa ukur panjang / terukur > hitungan: satu angka Sisa seperti dulu.
  const T = ckLcTerbuangEc_(g);
  const ket = ketBaris('Bahan', s.material) + ketBaris('Act', s.konsumsi) + ketSelisih +
    (T ? ketBaris('Terbuang End cut', T.terbuang) + ketBaris('Sisa terukur', T.terukur) : ketBaris('Sisa', s.sisaAkhir)) + (m ? ketBaris('Masih di roll', m.total) : '') +
    '<div class="ck-lcf-ket-garis"></div>' + ketBaris('', Math.round(((Number(s.konsumsi) || 0) + (Number(s.short) || 0) + (Number(s.sisaAkhir) || 0) + (m ? Number(m.total) || 0 : 0)) * 100) / 100, 'ck-lcf-ket-jumlah') +
    (T ? '<div class="ck-lc-kecil">Terbuang End cut = kain sisa yang habis saat End cut dipotong per panel; sisa terukur ' + ckTglIndo_(g.ukurSisa.tanggal) + ' dirinci di bawah tabel.</div>'
      : '<div class="ck-lc-kecil">Sisa = potongan pendek sesudah End cut, bukan kain utuh' + (g.ukurSisa ? '; hasil ukur ' + ckTglIndo_(g.ukurSisa.tanggal) + ' di bawah tabel' : '') + '.</div>');
  // 19 Nov 2026: KET terpecah (Terbuang End cut + Sisa terukur) satu baris & catatan lebih panjang -> +2 baris rentang; terukur di data panjang
  // (jalan154 F19e): dengan 10 baris, baris tabel melar 24 -> 26 px. KET tanpa pecahan tetap 10 (v432).
  const nKet = Math.min(barisHtml.length, CK_LCF_KET_BARIS + (T ? 2 : 0)), sambung = nKet < barisHtml.length;
  const tubuh = barisHtml.map(function(h, i){
    if (i === 0) return h.replace(/<\/tr>$/, '<td class="ck-lcf-ket' + (sambung ? ' ck-lcf-ket-sambung' : '') + '" rowspan="' + nKet + '">' + ket + '</td></tr>');
    return i >= nKet ? h.replace(/<\/tr>$/, '<td class="ck-lcf-ket-lanjut"></td></tr>') : h;
  }).join('');
  // 19 Nov 2026 (Femri): label 'TOTAL QTY HASIL CUTTING'; Jumlah layer, Total quantity dan Sisa bahan TIDAK dijumlah (sel kosong) --
  // total pcs tetap di kolom Total hasil cutting per size. Lembar SET (2 Des 2026): '(PCS)' -- kotak & Rasio size di atasnya dalam set.
  // 3 Des 2026: hasil cutting SAJA (lihat kakiHc); sel terakhir = kolom KET (tfoot di luar rentang KET). Lembar per style: tanpa tfoot.
  const kaki = perStyle ? '' : kakiHc('', s.perSize, cutTotal).replace(/<\/tr>$/, '<td></td></tr>');
  // Kepala kolom diringkas 2 Des 2026 (Femri): 'Bahan per-pc' (dulu 'Pemakaian bahan per-pc'), 'Qty per layer' ('Quantity per layer'),
  // 'Total qty' ('Total quantity') -- kata terpanjang kepala menentukan lebar minimum kolomnya.
  const kepala = '<thead><tr><th rowspan="2">Date</th><th rowspan="2">Rasio</th><th colspan="2" class="ck-lcf-grup">Bahan kirim per-roll</th><th colspan="3" class="ck-lcf-grup">Marker</th>' +
    '<th colspan="3" class="ck-lcf-grup">Cutting (per-roll)</th><th colspan="' + (szK.length + 1) + '" class="ck-lcf-grup ck-lcf-hc">Hasil cutting (per-size)</th>' +
    '<th rowspan="2" class="num">Bahan actual</th><th rowspan="2" class="num">Selisih bahan per-roll</th><th rowspan="2">Ket</th></tr><tr>' +
    '<th>Roll</th><th class="num">' + u + '</th><th class="num">Panjang gelaran</th><th class="num">Bahan per-pc</th><th class="num">Qty per layer</th>' +
    '<th class="num">Jumlah layer</th><th class="num">Total qty</th><th class="num">Sisa bahan</th>' +
    szK.map(function(z){ return '<th class="num ck-lcf-sz">' + rjdEscapeHtml_(z) + '</th>'; }).join('') + '<th class="num ck-lcf-sztot">Total</th></tr></thead>';
  // div, BUKAN section: simpro-global.css memberi section padding 88 px (aturan "hindari tag generik", terukur di pratinjau).
  return '<div class="ck-lcf-lembar' + (nomorLembar ? ' ck-lcf-lembar-baru' : '') + '">' +
    '<div class="ck-lcf-atas">' + kiri + kanan + '</div>' +
    '<div class="ck-lc-wrap"><table class="ck-lcf-tabel" data-kolom="' + nUtama + '" style="--ck-lcf-rasio: ' + persenRasio + '%; --ck-lcf-sz: ' + lebarSz + 'px">' + kepala + '<tbody>' + tubuh + '</tbody>' + (kaki ? '<tfoot>' + kaki + '</tfoot>' : '') + '</table></div>' +
    // 19 Nov 2026 (Femri: 'data sisa akhir terukur belum ada di format yang baru'): tabel Sisa akhir terukur di bawah tabel utama -- perender
    // YANG SAMA dengan versi Internal (ckLcUkurSisa_), tanpa kalimat pembanding (angkanya di KET).
    (g.ukurSisa ? '<div class="ck-lcf-us">' + ckLcUkurSisa_(g, u, { tanpaBanding: true }) + '</div>' : '') + '</div>';
}
/* Keputusan Femri 18 Nov 2026 ("ringkas dan persis seperti contoh asli"): TANPA kepala RJD, baris klien/periode, tanda tangan dan catatan
 * kaki -- lembar langsung dimulai dari kotak Style dan tabel rasio size, seperti lembar klien. Identitas PO tetap di judul tab/berkas. */
function ckRenderLaporanCuttingFormatKlien_(d, PR){
  // Baris Kain hanya kalau satu STYLE+warna dipotong dari LEBIH dari satu kain (lembar klien tidak punya baris itu; tanpa pembeda, dua lembar
  // style+warna yang sama tidak bisa dibedakan). 19 Nov 2026: dulu per warna -- MCONX A33 Dress (Polo Linen) & Outer (Salur) sama-sama BW,
  // jadi keduanya berbaris Kain padahal Style-nya sudah membedakan. Tanpa daftar style (data lama) kuncinya '' = per warna seperti dulu.
  // Lembar diurut STYLE (stabil: kain dalam style yang sama tetap urutan server), supaya lembar satu style berdampingan.
  const kunci = function(g){ return ckLcfKunciStyle_(g) + "||" + ckNorm_(g.warna); };
  const perKunci = {}; PR.kelompok.forEach(function(g){ perKunci[kunci(g)] = (perKunci[kunci(g)] || 0) + 1; });
  const urut = PR.kelompok.slice().sort(function(a, b){ const x = ckLcfKunciStyle_(a), y = ckLcfKunciStyle_(b); return x < y ? -1 : (x > y ? 1 : 0); });
  const html = ckLcPilihVersiHtml_() + '<div class="ck-dok ck-lc ck-lcf">' +
    urut.map(function(g, i){ return ckLcfLembar_(d, g, i, perKunci[kunci(g)] > 1, PR); }).join('') + '</div>';
  document.getElementById("ck-isi").innerHTML = html;
  document.body.classList.add("ck-lcf-aktif");   // wadah layar dilebarkan (lc-format-klien.css); versi lain melepasnya di ckRenderLaporanCutting
  ckLcfHalaman_(true);   // kertas A4 mendatar; dilepas ckRenderLaporanCutting saat versi lain digambar
  document.title = "Laporan Cutting " + (d.idPurchaseOrder || "") + " -- RJD Apparel";
}

/** 2. Neraca kain per kelompok (satuan kirim roll). */
function ckLcNeraca_(PR){
  const kartu = function (lbl, nilai, sub, kelas) {
    return '<div class="ck-lc-kartu' + (kelas ? ' ' + kelas : '') + '"><div class="lbl">' + lbl + '</div><div class="nilai">' + nilai + '</div>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div>';
  };
  return '<div class="ck-lc-blok"><h2>2. Neraca kain</h2>' + PR.kelompok.map(function(g){
    const s = g.ringkasan || {}, u = ckSatuanTeks_(g.satuan), uh = ' <small>' + u + '</small>';
    const kurang = (s.short || 0) > 0;
    return '<div class="ck-lc-kel"><div class="ck-lc-kel-judul"><b>' + rjdEscapeHtml_(g.jenisKain) + ' &#183; ' + rjdEscapeHtml_(g.warna) + '</b> <span>(' + (u === "yd" ? "yard" : "meter") + ')</span></div>' +
      '<div class="ck-lc-ringkasan' + (ckLcMasihAda_(s) ? ' ck-lc-ringkasan-6' : '') + '">' +
      kartu("Material", ckAngka_(s.material) + uh, (s.rollSelesai + s.rollBelumSelesai) + ' roll' + (s.rollBelumSelesai ? ' &#183; <span class="ck-lc-merah">' + s.rollBelumSelesai + ' belum selesai</span>' : '')) +
      kartu("Konsumsi", ckAngka_(s.konsumsi) + uh, 'roll ' + ckAngka_(s.konsumsiRoll) + ' + end cut ' + ckAngka_(s.endCut)) +
      kartu(kurang ? "Short" : "Lebih", ckAngka_(Math.abs(s.short || 0)) + uh, s.shortPersen === null || s.shortPersen === undefined ? '' : ckAngka_(Math.abs(s.shortPersen), 1) + '% dari kirim roll selesai', kurang ? 'kurang' : '') +
      kartu("Sisa potongan", ckAngka_(s.sisaAkhir) + uh, g.ukurSisa ? ckLcUkurSisaSub_(g, u) : ckLcSisaKartuSub_(s)) +
      (ckLcMasihAda_(s) ? kartu("Masih di roll", ckAngka_(s.masihDiRoll.total) + uh, ckLcMasihSub_(s.masihDiRoll)) : '') +
      kartu("Hasil", ckAngka_(s.pcs, 0) + ' <small>pcs</small>', s.perPcs === null || s.perPcs === undefined ? '' : ckAngka_(s.perPcs, 3) + ' ' + u + '/pcs') +
      '</div>' + ckLcUkurSisa_(g, u) + ckLcSisaCatatan_(s, u, !!g.ukurSisa) + ckLcMasihCatatan_(s, u) + '</div>';
  }).join("") + '</div>';
}

/** v482: sel Tanggal tabel per roll -- tanggal potong PEMAKAIAN (pakai[].tanggal / endCut.gelaran[].tanggal, dikirim gs sejak 18 Nov 2026),
 *  dd/mm/yy lewat ckLcfTgl_ (sama dengan kolom Date format klien; teks bukan ISO di-escape di sana). Kosong untuk roll belum dipakai &
 *  data tanpa tanggal. Marker dan Lapis dua sel: kode boleh membungkus di spasinya (kertas tidak bisa digeser), lapis rata kanan. */
function ckLcTglSel_(p){ return '<td class="ck-lc-tgl">' + (p && p.tanggal ? ckLcfTgl_(p.tanggal) : '') + '</td>'; }
function ckLcMkLapis_(p){ return '<td>' + rjdEscapeHtml_(p.kode) + '</td><td class="num">' + rjdEscapeHtml_(p.lapis) + '</td>'; }

/** 3. Rincian per roll -- ringkasan per rasio, lalu roll dikelompokkan per rasio, kolom hasil per size, End cut, total, sorotan.
 *  v412 (pilihan 1 Femri, 4 Nov 2026): SUBTOTAL per rasio KELUAR dari tabel per roll dan jadi tabel "Ringkasan per rasio" di atasnya.
 *  Alasannya data, bukan cuma kerapian: size tumpang tindih antar rasio (MANSL 288: S di Rasio 1 & 3, M di Rasio 2/3/4/End cut),
 *  jadi hasil per rasio tidak terbaca dari bab 1; dan yang berguna dibandingkan adalah % SHORT per rasio (MANSL 288: Rasio 3 2,1%
 *  vs Rasio 1 1,1%) -- sementara subtotal lama hanya memberi JUMLAH, tersebar di beberapa halaman, kolom % kosong. Ringkasan
 *  menjumlah ke Total yang sama (rasio + End cut = Total), jadi lembar tim cutting tetap bisa dicocokkan per rasio.
 *  v482 (pilihan A Femri dari pratinjau cetak 5 Des 2026): kolom tabel per roll = neraca layar v481 -- Tanggal | Roll | Panjang | Marker |
 *  Lapis | Aktual | Sisa | Selisih | % | size. "Kirim" jadi "Panjang" (kelompok kg: "Berat") di kedua tabel & catatan kakinya.
 *  Ongkos lebar DITERIMA dari pratinjau (PDF A4 sungguhan): MANSL 288 tetap tidak dikecilkan; MNVDCG 370 (6 size anak) kode marker
 *  jadi 3 baris & 5 halaman (dulu 2 baris, 4 halaman); kode panjang 6 size dikecilkan 13,3% (dulu 5,2%). Tanggal dd/mm yang dicoba
 *  cuma hemat 20 px dan tidak mengubah hasil itu, jadi bentuknya tetap dd/mm/yy seperti layar & format klien. */
function ckLcPerRoll_(d, PR){
  const sz = d.sizeKolom || [];
  const isi = PR.kelompok.map(function(g){
    const u = ckSatuanTeks_(g.satuan), kolPj = g.satuan === "kg" ? "Berat" : "Panjang";   // v482: judul kolom = layar v481
    // Kolom size = size yang ada hasilnya di KELOMPOK ini (kain lain di PO yang sama bisa berbeda). v482: 9 kolom tetap (Tanggal, Roll,
    // Panjang, Marker, Lapis, Aktual, Sisa, Selisih, %) + size + Total.
    const szK = ckSizeAda_((g.ringkasan || {}).perSize, sz), nk = 10 + szK.length;
    const selSz = function(ps, pcs){ return szK.map(function(z){ return '<td class="num ck-lc-sz">' + (ps && ps[z] ? ckAngka_(ps[z], 0) : '') + '</td>'; }).join('') +
      '<td class="num ck-lc-sz-total"><b>' + ckAngka_(pcs || 0, 0) + '</b></td>'; };
    // Urut KODE rasio (1, 2, 3 ...), bukan kemunculan roll pertama: roll dua marker bisa membuat Rasio 3 muncul sebelum Rasio 2.
    const rasioUrut = (g.rasio || []).slice().sort(function(a, b){ if (!a.idMarker !== !b.idMarker) return a.idMarker ? -1 : 1;
      return String(a.kode || '').localeCompare(String(b.kode || ''), 'id', { numeric: true }); });
    // Ringkasan per rasio: satu baris per rasio ber-marker + End cut + Total. % short = -selisih / panjang (bandingkan antar rasio).
    const persenShort = function(sel, kirim){ return kirim ? ckAngka_(Math.abs(sel || 0) / kirim * 100, 1) + '%' : ''; };
    // Roll belum dipakai (kelompok tanpa marker) IKUT sebagai baris sendiri: kirim & jumlah rollnya masuk Total, jadi tanpa baris ini
    // kolom Panjang/Roll tidak menjumlah (jalan139 P3d). Aktual/sisa/short "--": roll itu belum digelar atau diukur.
    const adaRasio = rasioUrut.some(function(R){ return R.kode; });
    const ringkas = rasioUrut.map(function(R){
      const t = R.subtotal || {};
      if (!R.kode) return '<tr class="ck-lc-rr-belum"><td><b>Roll belum dipakai</b><div class="ck-lc-kecil">belum digelar / diukur</div></td>' +
        '<td class="num">' + ckAngka_(t.roll || (R.roll || []).length, 0) + '</td><td class="num">' + ckAngka_(t.kirim) + '</td>' +
        '<td class="num">&#8212;</td><td class="num">&#8212;</td><td class="num">&#8212;</td><td></td>' + selSz({}, 0) + '</tr>';
      // 5 Nov 2026: rasio yang HANYA dipotong di roll yang ditutup rasio lain (MCONX A34 Outer Rasio 3: roll 10 Ceruty) -- roll 0, kirim/sisa/short
      // milik rasio penutup, jadi '--' di sini; aktual & hasilnya tetap dihitung ke rasio ini.
      if (!(R.roll || []).length) return '<tr class="ck-lc-rr-numpang"><td><b>' + rjdEscapeHtml_(R.kode) + '</b><div class="ck-lc-kecil">' +
        (R.panjang ? ckAngka_(R.panjang) + CK_NBSP + (g.satuanPanjangMarker || u) + (R.pcsPerLapis ? ' &#183; ' + R.pcsPerLapis + ' pcs/lapis' : '') + ' &#183; ' : '') + 'hanya di roll rasio lain</div></td>' +
        '<td class="num">0</td><td class="num">&#8212;</td><td class="num">' + ckAngka_(t.aktual) + '</td><td class="num">&#8212;</td><td class="num">&#8212;</td><td></td>' + selSz(t.perSize, t.pcs) + '</tr>';
      return '<tr><td><b>' + rjdEscapeHtml_(R.kode) + '</b>' + (R.panjang ? '<div class="ck-lc-kecil">' + ckAngka_(R.panjang) + CK_NBSP + (g.satuanPanjangMarker || u) + (R.pcsPerLapis ? ' &#183; ' + R.pcsPerLapis + ' pcs/lapis' : '') + '</div>' : '') + '</td>' +
        '<td class="num">' + ckAngka_(t.roll || (R.roll || []).length, 0) + '</td><td class="num">' + ckAngka_(t.kirim) + '</td><td class="num">' + ckAngka_(t.aktual) + '</td>' +
        '<td class="num">' + ckAngka_(t.sisa) + '</td><td class="num' + (t.selisih < 0 ? ' ck-lc-merah' : '') + '">' + ckTanda_(t.selisih) + '</td>' +
        '<td class="num ck-lc-rr-persen">' + persenShort(t.selisih, t.kirim) + '</td>' + selSz(t.perSize, t.pcs) + '</tr>';
    }).join("");
    const ecR = g.endCut || {}, sR = g.ringkasan || {};
    const ringkasEc = (ecR.gelaran || []).length ? '<tr class="ck-lc-ec"><td><b>End cut</b><div class="ck-lc-kecil">memakai lagi potongan sisa roll</div></td><td class="num">&#8212;</td><td class="num">&#8212;</td>' +
      '<td class="num">' + ckAngka_(ecR.aktual) + '</td><td class="num">' + ckTanda_(-(ecR.aktual || 0)) + '</td><td class="num">&#8212;</td><td></td>' + selSz(ecR.perSize, ecR.pcs) + '</tr>' : '';
    const ringkasTotal = '<tr class="ck-lc-kaki ck-lc-total"><td>Total</td><td class="num">' + ckAngka_(sR.rollSelesai !== undefined ? (sR.rollSelesai || 0) + (sR.rollBelumSelesai || 0) : '', 0) + '</td>' +
      '<td class="num">' + ckAngka_(sR.material) + '</td><td class="num">' + ckAngka_(sR.konsumsi) + '</td><td class="num">' + ckAngka_(sR.sisaAkhir) + '</td>' +
      '<td class="num">' + ckTanda_(-(sR.short || 0)) + '</td><td class="num ck-lc-rr-persen">' + (sR.shortPersen === null || sR.shortPersen === undefined ? '' : ckAngka_(Math.abs(sR.shortPersen), 1) + '%') + '</td>' + selSz(sR.perSize, sR.pcs) + '</tr>';
    const tabelRingkas = adaRasio ? '<div class="ck-lc-rr-judul">Ringkasan per rasio</div><div class="ck-lc-wrap"><table class="ck-dok-tabel ck-lc-tabel ck-lc-rr"><thead><tr><th rowspan="2">Rasio</th><th class="num" rowspan="2">Roll</th>' +
      '<th class="num" rowspan="2">' + kolPj + ' (' + u + ')</th><th class="num" rowspan="2">Aktual</th><th class="num" rowspan="2">Sisa</th><th class="num" rowspan="2">Short</th><th class="num" rowspan="2">% short</th>' +
      '<th colspan="' + (szK.length + 1) + '" class="ck-lc-sz-kepala">Hasil cutting (pcs)</th></tr><tr>' +
      szK.map(function(z){ return '<th class="num ck-lc-sz">' + rjdEscapeHtml_(z) + '</th>'; }).join('') + '<th class="num ck-lc-sz-total">Total</th></tr></thead>' +
      '<tbody>' + ringkas + ringkasEc + ringkasTotal + '</tbody></table></div>' +
      '<p class="ck-lc-catatan">% short = short &#247; ' + kolPj.toLowerCase() + ' per rasio -- bandingkan antar rasio: yang jauh di atas Total patut diperiksa panjang gelaran atau batch rollnya. ' +
      'Tiap kolom: rasio + End cut = Total (End cut dipotong dari sisa roll, jadi sisanya tercatat negatif). ' +
      '<b>Sisa di baris Total = sisa potongan</b> (potongan pendek, bukan kain utuh -- lihat Neraca kain).</p>' : '';
    const baris = rasioUrut.map(function(R){
      if (!(R.roll || []).length) return '';   // 5 Nov 2026: rasio tanpa roll sendiri (dipotong di roll rasio lain) -- barisnya ada di roll itu
      const kepala = '<tr class="ck-lc-rasio"><td colspan="' + nk + '"><b>' + (R.kode ? rjdEscapeHtml_(R.kode) : 'Roll belum dipakai') + '</b>' +
        (R.panjang ? ' &#183; panjang gelaran ' + ckAngka_(R.panjang) + CK_NBSP + (g.satuanPanjangMarker || u) : '') + (R.pcsPerLapis ? ' &#183; ' + R.pcsPerLapis + ' pcs/lapis' : '') +
        ' &#183; ' + (R.roll || []).length + ' roll</td></tr>';
      const rows = (R.roll || []).map(function(x){
        const kelas = x.tanda === "periksa" ? ' class="ck-lc-periksa"' : (x.tanda === "perhatikan" ? ' class="ck-lc-perhatikan"' : '');
        // v482: marker, lapis & tanggal tiga sel; data server lama (pakai tanpa aktual) tetap SATU baris, tiap pemakaian satu baris teks di ketiganya.
        const pakai = (x.pakai || []).length ? x.pakai.map(function(p){ return rjdEscapeHtml_(p.kode); }).join('<br>') : '&#8212;';
        const lapisT = (x.pakai || []).map(function(p){ return rjdEscapeHtml_(p.lapis); }).join('<br>');
        const tglT = (x.pakai || []).map(function(p){ return p.tanggal ? ckLcfTgl_(p.tanggal) : ''; }).join('<br>');
        const pct = x.selisih === null || x.selisih === undefined ? '<span class="ck-lc-kecil">' + rjdEscapeHtml_(String(x.status || '').toLowerCase()) + '</span>'
          : ckAngka_(x.persen, 1) + '%' + (x.tanda === "periksa" || x.tanda === "perhatikan" ? '<div class="ck-lc-kecil">' + x.tanda + '</div>' : '');
        // 5 Nov 2026 (permintaan Femri, roll 10 MCONX A34): roll beberapa marker/rasio = SATU BARIS PER PEMAKAIAN; hanya Roll & Panjang
        // digabung (rowspan); tanggal (v482), marker, lapis, aktual & hasil per size milik pemakaiannya; Sisa / Selisih / % milik roll -> di baris penutup (terakhir,
        // server sudah mengurutkannya). Butuh gs >= @441 (pakai[].aktual); tanpa itu tetap satu baris seperti dulu.
        const pk = x.pakai || [];
        if (pk.length > 1 && pk.every(function(p){ return p.aktual !== undefined && p.aktual !== null; })) {
          const n = pk.length, tanda = x.tanda === "periksa" ? "ck-lc-periksa" : (x.tanda === "perhatikan" ? "ck-lc-perhatikan" : "");
          return pk.map(function(p, i){
            const akhir = i === n - 1, kls = [tanda, akhir ? '' : 'ck-lc-roll-dalam'].filter(function(c){ return c; }).join(' ');
            return '<tr' + (kls ? ' class="' + kls + '"' : '') + '>' + ckLcTglSel_(p) + (i === 0 ? '<td class="ck-lc-no" rowspan="' + n + '">' + rjdEscapeHtml_(x.noRoll || '-') + '</td>' +
              '<td class="num" rowspan="' + n + '">' + ckAngka_(x.kirim) + '</td>' : '') + ckLcMkLapis_(p) + '<td class="num">' + ckAngka_(p.aktual) + '</td>' +
              (akhir ? '<td class="num">' + (x.sisa === null || x.sisa === undefined ? '&#8212;' : ckAngka_(x.sisa) + ckUkurAsli_(x, u)) + '</td>' +
                '<td class="num' + (x.selisih < 0 ? ' ck-lc-merah' : '') + '">' + (x.selisih === null || x.selisih === undefined ? '&#8212;' : ckTanda_(x.selisih)) + '</td>' +
                '<td class="num">' + pct + '</td>' : '<td class="num"></td><td class="num"></td><td class="num"></td>') + selSz(p.perSize, p.pcs) + '</tr>';
          }).join("");
        }
        return '<tr' + kelas + '><td class="ck-lc-tgl">' + tglT + '</td><td class="ck-lc-no">' + rjdEscapeHtml_(x.noRoll || '-') + '</td>' +
          '<td class="num">' + ckAngka_(x.kirim) + '</td><td>' + pakai + '</td><td class="num">' + lapisT + '</td><td class="num">' + ckAngka_(x.aktual) + '</td>' +
          '<td class="num">' + (x.sisa === null || x.sisa === undefined ? '&#8212;' : ckAngka_(x.sisa) + ckUkurAsli_(x, u)) + '</td>' +
          '<td class="num' + (x.selisih < 0 ? ' ck-lc-merah' : '') + '">' + (x.selisih === null || x.selisih === undefined ? '&#8212;' : ckTanda_(x.selisih)) + '</td>' +
          '<td class="num">' + pct + '</td>' + selSz(x.perSize, x.pcs) + '</tr>';
      }).join("");
      return kepala + rows;   // v412: subtotal pindah ke Ringkasan per rasio (lihat kepala fungsi)
    }).join("");
    const ec = g.endCut || { gelaran: [] };
    const endCut = (ec.gelaran || []).length ? '<tr class="ck-lc-rasio"><td colspan="' + nk + '"><b>End cut</b> &#183; memakai lagi potongan sisa roll</td></tr>' +
      ec.gelaran.map(function(x){
        return '<tr class="ck-lc-ec">' + ckLcTglSel_(x) + '<td></td><td class="num">&#8212;</td>' + ckLcMkLapis_(x) +
          '<td class="num">' + ckAngka_(x.aktual) + '</td><td class="num">&#8212;</td><td class="num">&#8212;</td><td></td>' + selSz(x.perSize, x.pcs) + '</tr>';
      }).join("") : '';
    const s = g.ringkasan || {};
    // v482: "Total" merentang Tanggal + Roll; sel Marker & Lapis kosong (lapis marker berbeda tidak dijumlah) -- bentuk kaki neraca layar.
    const total = '<tr class="ck-lc-kaki ck-lc-total"><td colspan="2">Total</td>' +
      '<td class="num">' + ckAngka_(s.material) + '</td><td></td><td></td><td class="num">' + ckAngka_(s.konsumsi) + '</td><td class="num">' + ckAngka_(s.sisaAkhir) + '</td>' +
      '<td class="num">' + ckTanda_(-(s.short || 0)) + '</td><td class="num">' + (s.shortPersen === null || s.shortPersen === undefined ? '' : ckAngka_(Math.abs(s.shortPersen), 1) + '%') + '</td>' + selSz(s.perSize, s.pcs) + '</tr>';
    const so = g.sorotan || {};
    const sorot = so.roll ? '<p class="ck-lc-sorot"><b>' + so.roll + ' roll di luar batas wajar</b> (' + so.periksa + ' periksa, ' + so.perhatikan + ' perhatikan) menyumbang ' +
      ckAngka_(Math.abs(so.selisih)) + ' ' + u + (so.persenDariShort === null || so.persenDariShort === undefined ? '' : ' = ' + ckAngka_(so.persenDariShort, 1) + '% dari short') + '.</p>' : '';
    // v445 SPEC-CUTTING-KG §7.3: kelompok kg -- aktual dihitung dari gramasi lot; catatan kakinya menyebut tiap lot.
    const gramasiKet = g.satuan === "kg" && (g.gramasi || []).length ? '<p class="ck-lc-catatan ck-lc-gramasi">Aktual = marker &#215; lapis &#215; gramasi lot: ' +
      g.gramasi.map(function(x){ return rjdEscapeHtml_(x.lot || 'lot') + ' ' + ckAngka_(x.gpm) + CK_NBSP + 'g/m' + (x.tanggal ? ' (' + ckTglIndo_(x.tanggal) + ')' : ''); }).join(', ') +
      (g.gramasiKolam && g.gramasiKolam.gpm ? '; End cut memakai gramasi kumpulan sisa ' + ckAngka_(g.gramasiKolam.gpm) + CK_NBSP + 'g/m' : '') + '.</p>' : '';
    const tanpa = (g.tanpaRoll || []).length ? '<p class="ck-lc-catatan">Tanpa roll (form gelaran lama, tidak masuk neraca roll): ' +
      g.tanpaRoll.map(function(t){ return t.gelaran + ' gelaran ' + rjdEscapeHtml_(t.jenis) + ' ' + ckAngka_(t.panjang) + ' ' + u + ', ' + t.pcs + ' pcs'; }).join('; ') + '.</p>' : '';
    return '<div class="ck-lc-kel"><div class="ck-lc-kel-judul"><b>' + rjdEscapeHtml_(g.jenisKain) + ' &#183; ' + rjdEscapeHtml_(g.warna) + '</b></div>' + sorot + tabelRingkas +
      '<div class="ck-lc-rr-judul">Per roll</div><div class="ck-lc-wrap"><table class="ck-dok-tabel ck-lc-tabel ck-lc-pr"><thead><tr><th rowspan="2">Tanggal</th><th rowspan="2">Roll</th><th class="num" rowspan="2">' + kolPj + ' (' + u + ')</th>' +
      '<th rowspan="2">Marker</th><th class="num" rowspan="2">Lapis</th>' +
      '<th class="num" rowspan="2">Aktual</th><th class="num" rowspan="2">Sisa</th><th class="num" rowspan="2">Selisih</th><th class="num" rowspan="2">%</th>' +
      '<th colspan="' + (szK.length + 1) + '" class="ck-lc-sz-kepala">Hasil cutting (pcs)</th></tr><tr>' +
      szK.map(function(z){ return '<th class="num ck-lc-sz">' + rjdEscapeHtml_(z) + '</th>'; }).join('') + '<th class="num ck-lc-sz-total">Total</th></tr></thead>' +
      '<tbody>' + baris + endCut + total + '</tbody></table></div>' + gramasiKet + tanpa + '</div>';
  }).join("");
  const a = PR.ambang || {};
  return '<div class="ck-lc-blok"><h2>3. Rincian per roll</h2>' + isi +
    '<p class="ck-lc-catatan">Aktual = panjang gelaran &#215; lapis. Panjang = panjang roll yang dikirim (kain kg: berat). Selisih = aktual + sisa &#8722; panjang (negatif = kurang dari bahan kiriman). ' +
    '% = selisih &#247; panjang: wajar sampai ' + (a.wajar || 3) + '%, di atas ' + (a.periksa || 7) + '% periksa. Total: panjang = material, aktual = konsumsi (roll + end cut), sisa = sisa potongan. ' +
    'Roll yang digelar beberapa rasio: satu baris per rasio (roll &amp; panjang digabung; sisa, selisih &amp; % di baris penutup), tampil di kelompok rasio ' +
    'tempat roll itu ditutup; di Ringkasan per rasio hasil tiap pemakaian dihitung ke rasionya sendiri. ' +
    // "n pemakaian roll tidak dihitung" (PR.gugur) sengaja tidak dicetak lagi, sebabnya di crTeksYatim_ (simpro-cutting.js).
    'Sisa per roll = potongan yang tersisa saat roll itu selesai digelar; sebagian besar lalu dipakai lagi oleh End cut.</p></div>';
}

/**
 * v410: LAPORAN PRODUKSI per PO (butuh gs >= @437). Isinya dirender rjdLaporanProduksiHtml_ (simpro-global.js) -- SATU perender
 * dengan halaman produksi, supaya kertas dan layar tidak bisa bercerita berbeda. Di sini cuma kepala dokumen & tanda tangan.
 */
function ckRenderLaporanProduksi(d){
  const html =
    '<div class="ck-dok">' +
      ckHeaderHtml("LAPORAN PRODUKSI", rjdEscapeHtml_(d.idPurchaseOrder || ""), "Dicetak " + rjdLpTgl_(String(d.dihitungPada || "").slice(0, 10))) +
      rjdLaporanProduksiHtml_(d, { cetak: true }) +
      '<div class="ck-dok-ttd ck-lc-ttd">' +
        '<div class="kolom">Kepala Produksi,<div class="garis"></div><div class="nama-ttd">&nbsp;</div></div>' +
        '<div class="kolom">Packing / Gudang,<div class="garis"></div><div class="nama-ttd">&nbsp;</div></div>' +
        '<div class="kolom">Diperiksa,<div class="garis"></div><div class="nama-ttd">Owner</div></div>' +
      '</div>' +
    '</div>';
  document.getElementById("ck-isi").innerHTML = html;
  document.title = "Laporan Produksi " + (d.idPurchaseOrder || "") + " -- RJD Apparel";
}

function ckRenderLaporanCutting(d){
  CK_LC_DATA = d;   // 5 Nov 2026: sakelar versi menggambar ulang tanpa memuat ulang
  document.body.classList.remove("ck-lcf-aktif");   // 18 Nov 2026: wadah lebar hanya untuk Format klien
  ckLcfHalaman_(false);   // 18 Nov 2026: @page mendatar hanya untuk Format klien
  if (CK_LC_VERSI === "format" && d.perRoll && (d.perRoll.kelompok || []).length) { ckRenderLaporanCuttingFormatKlien_(d, d.perRoll); return; }
  if (CK_LC_VERSI === "klien" && d.perRoll && (d.perRoll.kelompok || []).length) { ckRenderLaporanCuttingKlien_(d, d.perRoll); return; }
  const r = d.ringkasan || {};
  const sz = d.sizeKolom || [];
  // Opsi A (gs >= @430): kain berdata per roll dicetak di bagian per roll; tabel lama (konsumsi, sisa per roll, gelaran) hanya
  // untuk kain LAIN. PR null -> bukanPR selalu true -> bentuk lama byte demi byte (jalan139 P6).
  const PR = d.perRoll && (d.perRoll.kelompok || []).length ? d.perRoll : null;
  const kunciPR = {};
  if (PR) PR.kelompok.forEach(function(g){ kunciPR[ckKunciKw_(g.jenisKain, g.warna)] = true; });
  const bukanPR = function(kain, warna){ return !PR || !kunciPR[ckKunciKw_(kain, warna)]; };

  // ---------- 1. Ringkasan ----------
  const kartu = function (lbl, nilai, sub, kelas) {
    return '<div class="ck-lc-kartu' + (kelas ? ' ' + kelas : '') + '"><div class="lbl">' + lbl + '</div>' +
      '<div class="nilai">' + nilai + '</div>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div>';
  };
  const ringkasan = '<div class="ck-lc-ringkasan">' +
    ckLcKartuOrder_(d, kartu, "Hasil potong") +   // 5 Nov 2026: set lengkap (tanpa set = keluaran sama dengan dulu)
    kartu("Kain diterima", ckAngka_(r.totalDiterima) + ' <small>m</small>', (r.jumlahGelaran || 0) + ' gelaran') +
    kartu("Kain terpakai", ckAngka_(r.totalTerpakai) + ' <small>m</small>',
      (r.meterPerPcs === null ? '' : ('rata-rata ' + ckAngka_(r.meterPerPcs, 3) + ' m/pcs')) +
      // v306 (PK-5, gs >= @340): total termasuk re-cut & panel klien, supaya diterima - terpakai = sisa hitung tanpa "lubang"
      (r.totalTerpakaiSemua && r.totalTerpakaiSemua !== r.totalTerpakai
        ? (r.meterPerPcs === null ? '' : ' &#183; ') + ckAngka_(r.totalTerpakaiSemua) + ' m termasuk re-cut & panel klien' : '')) +
    kartu("Sisa hitung", ckAngka_(r.totalSisaHitung) + ' <small>m</small>',
      r.totalSisaUkur === null ? 'belum diukur' : ('terukur ' + ckAngka_(r.totalSisaUkur) + ' m')) +
    '</div>';

  // ---------- 2. Hasil potong vs order ----------
  const hpHead = '<tr><th>Warna</th>' + sz.map(function (s) { return '<th class="num" colspan="2">' + rjdEscapeHtml_(s) + '</th>'; }).join("") +
    '<th class="num" colspan="2">Total</th><th class="num">Selisih</th></tr>' +
    '<tr class="ck-lc-sub"><th></th>' + sz.map(function () { return '<th class="num">order</th><th class="num">potong</th>'; }).join("") +
    '<th class="num">order</th><th class="num">potong</th><th></th></tr>';
  const hpRows = (d.hasilPotong || []).map(function (h) {
    return '<tr' + (h.tidakDiOrder ? ' class="ck-lc-asing"' : '') + '>' +
      '<td>' + rjdEscapeHtml_(h.warna || "-") +
        (h.style ? '<div class="ck-lc-kecil">' + rjdEscapeHtml_(h.style) + '</div>' : '') +
        (h.tidakDiOrder ? '<div class="ck-lc-kecil ck-lc-merah">tidak ada di order</div>' : '') +
        (h.tertahan > 0 ? '<div class="ck-lc-kecil">' + h.tertahan + ' panel menunggu pasangan</div>' : '') + '</td>' +
      h.perSize.map(function (p) {
        return '<td class="num ck-lc-redup">' + (p.order || '') + '</td>' +
          '<td class="num' + (p.selisih < 0 ? ' ck-lc-merah' : '') + '">' + (p.potong || '') + '</td>';
      }).join("") +
      '<td class="num ck-lc-redup">' + ckAngka_(h.totalOrder, 0) + '</td>' +
      '<td class="num"><b>' + ckAngka_(h.totalPotong, 0) + '</b></td>' +
      '<td class="num' + (h.selisih < 0 ? ' ck-lc-merah' : '') + '">' + ckTanda_(h.selisih) +
        (h.persenSelisih === null ? '' : '<div class="ck-lc-kecil">' + ckTanda_(h.persenSelisih) + '%</div>') + '</td>' +
    '</tr>';
  }).join("");
  const hasilPotong = '<div class="ck-lc-blok"><h2>1. Hasil potong vs order</h2>' +
    (hpRows
      ? '<div class="ck-lc-wrap"><table class="ck-dok-tabel ck-lc-tabel"><thead>' + hpHead + '</thead><tbody>' + hpRows +
        '<tr class="ck-lc-kaki"><td>Total</td>' + sz.map(function () { return '<td></td><td></td>'; }).join("") +
        '<td class="num">' + ckAngka_(r.totalOrder, 0) + '</td><td class="num">' + ckAngka_(r.totalPotong, 0) + '</td>' +
        '<td class="num">' + ckTanda_(r.selisihPotong) + '</td></tr></tbody></table></div>' +
        '<p class="ck-lc-catatan">Potong = set lengkap (semua komponen sudah ada pasangannya). Selisih positif = kelebihan potong (allowance), negatif = kurang potong.</p>'
      : '<p class="ck-lc-kosong">Belum ada gelaran tercatat untuk PO ini.</p>') + '</div>';

  // ---------- 3. Konsumsi kain ----------
  const kainRows = (d.kain || []).filter(function (k) { return bukanPR(k.jenis, k.warna); }).map(function (k) {
    const subKode = (k.perKode || []).length > 1
      ? k.perKode.map(function (pk) {
          return '<tr class="ck-lc-kode"><td></td><td>' + (pk.kode ? '<span class="ck-lc-tag">' + rjdEscapeHtml_(pk.kode) + '</span>' : '<i>tanpa kode</i>') +
            (pk.jumlahRoll ? ' <small>' + pk.jumlahRoll + ' roll</small>' : '') + '</td>' +
            '<td class="num">' + ckAngka_(pk.diterima) + '</td><td class="num">' + ckAngka_(pk.terpakai) + '</td>' +
            '<td></td><td></td><td class="num">' + ckAngka_(pk.sisaHitung) + '</td><td></td><td></td><td></td></tr>';
        }).join("")
      : '';
    const satuKode = (k.perKode || []).length === 1 && k.perKode[0].kode ? k.perKode[0].kode : '';
    return '<tr' + (k.tanda === "periksa" ? ' class="ck-lc-periksa"' : '') + '>' +
      '<td><b>' + rjdEscapeHtml_(k.jenis) + '</b></td>' +
      '<td>' + rjdEscapeHtml_(k.warna) + (satuKode ? ' <span class="ck-lc-tag">' + rjdEscapeHtml_(satuKode) + '</span>' : '') + '</td>' +
      '<td class="num">' + ckAngka_(k.diterima) +
        (k.diterimaAsli && k.satuanAsli && k.satuanAsli !== "m" ? '<div class="ck-lc-kecil">' + ckAngka_(k.diterimaAsli) + ' ' + rjdEscapeHtml_(k.satuanAsli) + '</div>' : '') +
        (k.jumlahRoll ? '<div class="ck-lc-kecil">' + k.jumlahRoll + ' roll</div>' : '') + '</td>' +
      '<td class="num">' + ckAngka_(k.terpakai) + (k.hanyaPerkiraan ? '<div class="ck-lc-kecil">perkiraan</div>' : '') + '</td>' +
      '<td class="num">' + (k.terpakaiRecut ? ckAngka_(k.terpakaiRecut) + '<div class="ck-lc-kecil">' + k.qtyRecut + ' pcs</div>' : '&#8212;') + '</td>' +
      // v306 (PK-2, gs >= @340): panel klien = kain tanpa baju yang dibawa klien; kolom sendiri, bukan disatukan ke re-cut
      '<td class="num">' + (k.terpakaiPanelKlien ? ckAngka_(k.terpakaiPanelKlien) + '<div class="ck-lc-kecil">' + k.qtyPanelKlien + ' pcs</div>' : '&#8212;') + '</td>' +
      '<td class="num">' + ckAngka_(k.sisaHitung) + '</td>' +
      '<td class="num">' + (k.sisaTerukur === null || k.sisaTerukur === undefined ? '&#8212;'
        : ckAngka_(k.sisaTerukur) + (k.sisaDariRoll ? '<div class="ck-lc-kecil">' + (k.rollLengkap ? k.rollDiukur + ' roll' : k.rollDiukur + '/' + k.jumlahRoll + ' roll, belum lengkap') + '</div>' : '')) + '</td>' +
      '<td class="num">' + (k.selisih === null || k.selisih === undefined ? '&#8212;'
        : ckTanda_(k.selisih) + '<div class="ck-lc-kecil">' + ckAngka_(k.persenSelisih, 1) + '% ' + rjdEscapeHtml_(k.tanda || '') + '</div>') + '</td>' +
      '<td class="num">' + (k.meterPerPcs === null ? '&#8212;' : ckAngka_(k.meterPerPcs, 3)) + '</td>' +
    '</tr>' + subKode;
  }).join("");
  const konsumsi = '<div class="ck-lc-blok"><h2>2. Konsumsi kain</h2>' +
    (kainRows
      ? '<div class="ck-lc-wrap"><table class="ck-dok-tabel ck-lc-tabel"><thead><tr>' +
        '<th>Kain</th><th>Warna</th><th class="num">Diterima (m)</th><th class="num">Terpakai (m)</th><th class="num">Re-cut (m)</th><th class="num">Panel klien (m)</th>' +
        '<th class="num">Sisa hitung</th><th class="num">Sisa ukur</th><th class="num">Selisih</th><th class="num">m/pcs</th></tr></thead>' +
        '<tbody>' + kainRows + '</tbody></table></div>' +
        '<p class="ck-lc-catatan">Sisa hitung = diterima &#8722; terpakai &#8722; re-cut &#8722; panel klien. Selisih = sisa ukur &#8722; sisa hitung' +
          (r.ambang && r.ambang.wajar ? '; wajar sampai ' + r.ambang.wajar + '%, di atas ' + r.ambang.periksa + '% perlu diperiksa' : '') +
          '. m/pcs = kain gelaran normal &#247; pcs set lengkap warna itu (re-cut tidak dihitung).</p>'
      : '<p class="ck-lc-kosong">Belum ada data kain.</p>') + '</div>';

  // ---------- 4. Sisa per roll ----------
  const rollBlok = (d.rollPerKain || []).filter(function (g) { return bukanPR(g.jenis, g.warna); }).map(function (g) {
    const baris = (g.roll || []).map(function (x) {
      const diukur = x.sisaTerukur !== null && x.sisaTerukur !== undefined;
      return '<tr>' +
        '<td>' + rjdEscapeHtml_(x.noRoll || '-') + (x.kodeKain ? ' <span class="ck-lc-tag">' + rjdEscapeHtml_(x.kodeKain) + '</span>' : '') + '</td>' +
        '<td class="num">' + ckAngka_(x.panjangAwal) + ' ' + rjdEscapeHtml_(x.satuan || 'm') +
          (x.satuan !== 'm' ? '<div class="ck-lc-kecil">' + ckAngka_(x.panjangAwalMeter) + ' m</div>' : '') + '</td>' +
        '<td class="num">' + (diukur ? ckAngka_(x.sisaTerukur) + ' ' + rjdEscapeHtml_(x.satuanSisa || x.satuan || 'm') +
          ((x.satuanSisa || x.satuan) !== 'm' ? '<div class="ck-lc-kecil">' + ckAngka_(x.sisaMeter) + ' m</div>' : '') : '<span class="ck-lc-redup">belum diukur</span>') + '</td>' +
        '<td>' + (diukur ? rjdEscapeHtml_(x.kondisiSisa || '-') : '') + '</td>' +
      '</tr>';
    }).join("");
    return '<div class="ck-lc-roll"><div class="ck-lc-roll-judul"><b>' + rjdEscapeHtml_(g.jenis) + ' &#183; ' + rjdEscapeHtml_(g.warna) + '</b>' +
      '<span>' + g.jumlahRoll + ' roll &#183; ' + ckAngka_(g.totalPanjangAwal) + ' m' +
        (g.sudahDiukur ? ' &#183; sisa ' + ckAngka_(g.totalSisa) + ' m (utuh ' + ckAngka_(g.sisaUtuh) + ', potongan ' + ckAngka_(g.sisaPotongan) + ')' : '') +
        (g.belumDiukur ? ' &#183; <span class="ck-lc-merah">' + g.belumDiukur + ' belum diukur</span>' : '') + '</span></div>' +
      '<table class="ck-dok-tabel ck-lc-tabel ck-lc-tabel-roll"><thead><tr><th>No roll</th><th class="num">Panjang awal</th><th class="num">Sisa</th><th>Kondisi</th></tr></thead>' +
      '<tbody>' + baris + '</tbody></table></div>';
  }).join("");
  const roll = '<div class="ck-lc-blok"><h2>3. Sisa kain per roll</h2>' +
    (rollBlok || '<p class="ck-lc-kosong">Roll belum dicatat untuk PO ini.</p>') + '</div>';

  // ---------- 5. Rincian gelaran ----------
  const gelRows = (d.gelaran || []).filter(function (g) { return bukanPR(g.jenisKain, g.warna); }).map(function (g) {
    const per = Object.keys(g.sizeQty || {}).filter(function (s) { return g.sizeQty[s] > 0; })
      .map(function (s) { return s + ' ' + g.sizeQty[s]; }).join('  ');
    return '<tr' + (g.jenis !== 'normal' ? ' class="ck-lc-recut"' : '') + '>' +
      '<td>' + ckTglIndo_(g.tanggal) + '</td>' +
      '<td>' + rjdEscapeHtml_(g.warna || '-') + '</td>' +
      '<td>' + rjdEscapeHtml_(g.jenisKain || '-') + (g.kodeKain ? ' <span class="ck-lc-tag">' + rjdEscapeHtml_(g.kodeKain) + '</span>' : '') +
        (g.komponen && g.komponen !== 'Semua panel' ? '<div class="ck-lc-kecil">' + rjdEscapeHtml_(g.komponen) + '</div>' : '') + '</td>' +
      '<td>' + (g.jenis === 'normal' ? 'Normal' : rjdEscapeHtml_(g.jenis)) + '</td>' +
      '<td class="num">' + g.jumlahLapis + '</td>' +
      '<td class="num">' + (g.jenis === 'normal' ? '<b>' + g.total + '</b>' + (per ? '<div class="ck-lc-kecil">' + rjdEscapeHtml_(per) + '</div>' : '') : '&#8212;') + '</td>' +
      '<td class="num">' + ckAngka_(g.kainTerpakai) + '</td>' +
      '<td class="ck-lc-kecil">' + rjdEscapeHtml_(g.catatan || '') + '</td>' +
    '</tr>';
  }).join("");
  const gelaran = '<div class="ck-lc-blok"><h2>4. Rincian gelaran</h2>' +
    (gelRows
      ? '<div class="ck-lc-wrap"><table class="ck-dok-tabel ck-lc-tabel"><thead><tr><th>Tanggal</th><th>Warna</th><th>Kain</th><th>Jenis</th>' +
        '<th class="num">Lapis</th><th class="num">Output (pcs)</th><th class="num">Kain (m)</th><th>Catatan</th></tr></thead><tbody>' + gelRows + '</tbody></table></div>'
      : '<p class="ck-lc-kosong">Belum ada gelaran.</p>') + '</div>';

  // ---------- 6. Mutu potong ----------
  const m = d.mutu || {};
  const adaLain = !!(kainRows || rollBlok || gelRows);
  const mutu = '<div class="ck-lc-blok"><h2>' + (PR && !adaLain ? 4 : 5) + '. Mutu potong</h2>' +
    (m.sesi
      ? '<div class="ck-lc-ringkasan ck-lc-ringkasan-kecil">' +
        kartu("Sesi QC", ckAngka_(m.sesi, 0)) + kartu("Diperiksa", ckAngka_(m.diperiksa, 0) + ' <small>pcs</small>') +
        kartu("Afkir", ckAngka_(m.afkir, 0) + ' <small>pcs</small>', m.afkirRate === null ? '' : ckAngka_(m.afkirRate, 1) + '%', m.afkirRate > 10 ? 'kurang' : '') +
        kartu("Re-cut", ckAngka_(r.recutPcs, 0) + ' <small>pcs</small>', r.recutKain ? ckAngka_(r.recutKain) + ' m kain' : '') +
        '</div>' +
        ((m.jenisCacat || []).length
          ? '<table class="ck-dok-tabel ck-lc-tabel ck-lc-tabel-cacat"><thead><tr><th>Jenis cacat</th><th class="num">Qty</th></tr></thead><tbody>' +
            m.jenisCacat.map(function (j) { return '<tr><td>' + rjdEscapeHtml_(j.jenis) + '</td><td class="num">' + j.qty + '</td></tr>'; }).join("") +
            '</tbody></table>' : '')
      : '<p class="ck-lc-kosong">Belum ada sesi QC Potong untuk PO ini.</p>') + '</div>';

  // ---------- Kepala & tanda tangan ----------
  const meta = '<div class="ck-lc-meta">' +
    '<div><span>Klien</span><b>' + rjdEscapeHtml_(d.namaKlien || '-') + '</b></div>' +
    '<div><span>Artikel</span><b>' + rjdEscapeHtml_(d.artikel || '-') + '</b></div>' +
    (d.noSO ? '<div><span>No. SO</span><b>' + rjdEscapeHtml_(d.noSO) + '</b></div>' : '') +
    '<div><span>Periode potong</span><b>' + (d.periode ? ckTglIndo_(d.periode.mulai) + ' &#8211; ' + ckTglIndo_(d.periode.selesai) : '&#8212;') + '</b></div>' +
    (d.targetKirim ? '<div><span>Target kirim</span><b>' + rjdEscapeHtml_(d.targetKirim) + '</b></div>' : '') +
    '</div>';

  const html = (PR ? ckLcPilihVersiHtml_() : '') + '<div class="ck-dok ck-lc">' +
    ckHeaderHtml("LAPORAN CUTTING", rjdEscapeHtml_(d.idPurchaseOrder || ''), 'Dicetak ' + ckTglIndo_(d.tanggalCetak) + ' oleh ' + rjdEscapeHtml_(d.dicetakOleh || '')) +
    meta + (PR
      ? '<div class="ck-lc-ringkasan ck-lc-ringkasan-kecil">' + ckLcKartuOrder_(d, kartu, "Hasil potong") + '</div>' +
        ckLcOrderSize_(d) + ckLcNeraca_(PR) + ckLcPerRoll_(d, PR) +
        (adaLain ? '<div class="ck-lc-blok"><h2>4. Kain lain (belum dicatat per roll)</h2>' +
          (kainRows ? konsumsi.replace('<div class="ck-lc-blok"><h2>2. Konsumsi kain</h2>', '<div class="ck-lc-sub-blok"><h3>Konsumsi kain</h3>') : '') +
          (rollBlok ? roll.replace('<div class="ck-lc-blok"><h2>3. Sisa kain per roll</h2>', '<div class="ck-lc-sub-blok"><h3>Sisa kain per roll</h3>') : '') +
          (gelRows ? gelaran.replace('<div class="ck-lc-blok"><h2>4. Rincian gelaran</h2>', '<div class="ck-lc-sub-blok"><h3>Rincian gelaran</h3>') : '') + '</div>' : '')
      : ringkasan + hasilPotong + konsumsi + roll + gelaran) + mutu +
    '<div class="ck-dok-ttd ck-lc-ttd">' +
      '<div class="kolom">Kepala Cutting,<div class="garis"></div><div class="nama-ttd">&nbsp;</div></div>' +
      '<div class="kolom">Diperiksa,<div class="garis"></div><div class="nama-ttd">Kepala Produksi</div></div>' +
      '<div class="kolom">Diterima,<div class="garis"></div><div class="nama-ttd">' + rjdEscapeHtml_(d.namaKlien || 'Klien') + '</div></div>' +
    '</div>' +
  '</div>';

  document.getElementById("ck-isi").innerHTML = html;
  document.title = "Laporan Cutting " + (d.idPurchaseOrder || "") + " -- RJD Apparel";
}

/* ---------- LEMBAR GELAR (26 Des 2026) ----------
 * Pegangan meja cutting: satu blok per barang, kain, dan warna. Angkanya dari simpro-gelar.js, sama dengan kartu "Rencana gelar" di Cutting per roll. Yang
 * dicetak rencananya, bukan sisanya: lembarnya dipakai dari awal sampai habis, dan yang sudah digelar disebut di kolomnya sendiri. */
let CK_RG_DATA = null, CK_RG_PILIH = null;
function ckRgPilih(i){ CK_RG_PILIH = i; ckRenderRencanaGelar(CK_RG_DATA); }
function ckRgUrut_(o){
  const a = ((CK_RG_DATA && CK_RG_DATA.sizeTersedia) || []).concat(typeof LP_SIZE_ORDER_DIKENAL === "undefined" ? [] : LP_SIZE_ORDER_DIKENAL), p = function(z){ const i = a.indexOf(z); return i < 0 ? 999 : i; };
  return Object.keys(o).filter(function(z){ return Number(o[z]); }).sort(function(x, y){ return p(x) - p(y) || x.localeCompare(y, "id", { numeric: true }); });
}
function ckRgSusun_(q){ return ckRgUrut_(q || {}).map(function(z){ return rjdEscapeHtml_(z) + (Number(q[z]) > 1 ? "&#215;" + q[z] : ""); }).join(" "); }
function ckRgNama_(m){ return rjdEscapeHtml_(String(m.kodeMarker || m.idMarker || "").split(" - ")[0]); }
/** Tumpukan dilihat dari samping, yang paling panjang di bawah. Rasio bertangga: tiap size mendapat ruasnya. Selain itu satu batang bertuliskan susunannya. */
function ckRgTumpuk_(baris){
  const a = baris.filter(function(b){ return b.rencana > 0; }).slice().reverse(), T = grTangga_(a.map(function(b){ return b.m; })), maks = Math.max.apply(null, a.map(function(b){ return grPerLapis_(b.m); }));
  if(!a.length || !(maks > 0)) return "";
  const persen = function(x){ return (x / maks * 100).toFixed(2) + "%"; };
  return '<div class="ck-rg-tmp">' + a.map(function(b){
    return '<div class="ck-rg-lap"><span><b>' + ckRgNama_(b.m) + '</b> ' + ckAngka_(b.rencana) + ' lapis</span><div>' + (T ? T.potong.slice(0, T.isi[b.m.idMarker]).map(function(x){ return '<i style="width:' + persen(x.p) + '">' + rjdEscapeHtml_(x.z) + (x.n > 1 ? "&#215;" + x.n : "") + '</i>'; }).join("")
      : '<i style="width:' + persen(grPerLapis_(b.m)) + '">' + ckRgSusun_(b.m.susunanSize) + '</i>') + '</div></div>';
  }).join("") + '</div><p class="ck-lc-catatan">Dilihat dari samping, yang paling panjang di bawah. Letak size hanya gambaran, ikuti markernya.</p>';
}
function ckRgBlokHtml_(r){
  const semua = Object.assign({}, r.order, r.jadi); r.baris.forEach(function(b){ ckRgUrut_(b.m.susunanSize || {}).forEach(function(z){ if(!semua[z]) semua[z] = 1; }); });
  const Z = ckRgUrut_(semua), adaSudah = r.baris.some(function(b){ return b.sudah; }), yd = function(m){ return ckAngka_(grSen_(m / 0.9144), 1); }, sz = function(o){ return Z.map(function(z){ return '<td class="num">' + (o[z] ? ckAngka_(o[z]) : "") + '</td>'; }).join(""); };
  const beda = grBedaTeks_(r.beda, Z), kepala = '<h2>' + rjdEscapeHtml_(r.nama + (r.panel ? ", panel " + r.panel : "")) + '<span>' + rjdEscapeHtml_(r.kain + " " + r.warna) + '</span></h2>';
  return '<div class="ck-rg">' + kepala + '<div class="ck-lc-wrap"><table class="ck-dok-tabel ck-lc-tabel ck-rg-tbl"><thead><tr><th>Marker</th>' + Z.map(function(z){ return '<th class="num ck-rg-sz">' + rjdEscapeHtml_(z) + '</th>'; }).join("") +
    '<th class="num">Lapis</th>' + (adaSudah ? '<th class="num">Sudah</th>' : "") + '<th class="num">Panjang</th><th class="num">Kain</th><th class="ck-rg-tls">No roll dan lapisnya</th></tr></thead><tbody>' +
    r.baris.map(function(b){ return '<tr><td><b>' + ckRgNama_(b.m) + '</b></td>' + sz(b.m.susunanSize || {}) + '<td class="num ck-rg-lp">' + (b.rencana === null ? "&#8212;" : ckAngka_(b.rencana)) + '</td>' + (adaSudah ? '<td class="num">' + (b.sudah ? ckAngka_(b.sudah) : "") + '</td>' : "") + '<td class="num">' + ckAngka_(grPerLapis_(b.m)) + ' m</td><td class="num">' + (b.rencana ? yd(grPerLapis_(b.m) * b.rencana) + ' yd' : "") + '</td><td></td></tr>'; }).join("") +
    '</tbody><tfoot><tr class="ck-lc-kaki"><td>Jadi ' + ckAngka_(r.pcs) + ' pcs</td>' + sz(r.jadi) + '<td class="num">' + ckAngka_(r.lapis) + '</td>' + (adaSudah ? '<td class="num">' + ckAngka_(r.baris.reduce(function(t, b){ return t + b.sudah; }, 0)) + '</td>' : "") + '<td></td><td class="num">' + yd(r.meter) + ' yd</td><td></td></tr><tr><td>Order ' + ckAngka_(r.pcsOrder) + ' pcs</td>' + sz(r.order) + '<td colspan="' + (adaSudah ? 5 : 4) + '">' +
    (r.tanpa ? r.tanpa + " marker belum punya rencana lapis" : beda ? rjdEscapeHtml_(beda) : "pas dengan order") + '</td></tr></tfoot></table></div>' + ckRgTumpuk_(r.baris) + '</div>';
}
function ckRenderRencanaGelar(d){
  CK_RG_DATA = d; const kw = {}, urut = [], ada = typeof grRencana_ === "function" && grAda_(d);
  if(ada) d.daftarItem.forEach(function(it){ grKelompok_(d, it).forEach(function(g){ (it.warna || []).forEach(function(w){
    const r = grSatu_(d, it, g, w), k = grN_(g.kain) + "|" + grN_(w); if(!r || !r.lapis) return; if(!kw[k]) { kw[k] = { k: k, kain: g.kain, warna: w, r: [] }; urut.push(kw[k]); } kw[k].r.push(r); }); }); });
  if(CK_RG_PILIH === null){ const m = (new URLSearchParams(location.search).get("kw") || "").split("|").map(function(x){ return typeof grN_ === "function" ? grN_(x) : x; }).join("|"); CK_RG_PILIH = urut.map(function(x){ return x.k; }).indexOf(m); }
  const pilih = urut[CK_RG_PILIH] ? [urut[CK_RG_PILIH]] : urut, banyakKain = urut.some(function(x){ return grN_(x.kain) !== grN_(urut[0].kain); }), t = new Date(), dua = function(n){ return ("0" + n).slice(-2); };
  const tombol = function(i, teks){ return '<button type="button" class="' + ((urut[CK_RG_PILIH] ? CK_RG_PILIH : -1) === i ? "aktif" : "") + '" onclick="ckRgPilih(' + i + ')">' + teks + '</button>'; };
  const artikel = (d.daftarItem || []).map(function(x){ return String(x.artikel || "").trim(); }).filter(function(x, i, a){ return x && a.indexOf(x) === i; }).join(", ");
  document.getElementById("ck-isi").innerHTML = (urut.length > 1 ? '<div class="ck-spk-pilih ck-no-print"><span class="lbl">Cetak</span>' + tombol(-1, "Semua warna") + urut.map(function(x, i){ return tombol(i, rjdEscapeHtml_((banyakKain ? x.kain + " " : "") + x.warna)); }).join("") + '</div>' : "") +
    '<div class="ck-dok ck-rg-dok">' + ckHeaderHtml("LEMBAR GELAR", rjdEscapeHtml_(CK_ID), "Dicetak " + ckTglIndo_(t.getFullYear() + "-" + dua(t.getMonth() + 1) + "-" + dua(t.getDate())) + ", " + dua(t.getHours()) + "." + dua(t.getMinutes())) +
    (artikel ? '<div class="ck-lc-meta"><div><span>Artikel</span><b>' + rjdEscapeHtml_(artikel) + '</b></div></div>' : "") +
    (urut.length ? pilih.map(function(x){ return x.r.map(ckRgBlokHtml_).join(""); }).join("") : '<p class="ck-lc-kosong">' + (ada ? "Marker order ini belum punya rencana lapis. Isi dulu di halaman Produksi, bagian Marker, lalu buka lembar ini lagi." : "Rencana gelarnya belum bisa dihitung. Muat ulang halaman ini.") + '</p>') + '</div>';
  document.title = "Lembar Gelar " + CK_ID + " -- RJD Apparel";
}

function ckRenderSuratJalanPotongan(d){
  const rows = (d.items || []).map(function(it){
    return '<tr>' +
      '<td>' + rjdEscapeHtml_(it.artikel || "-") + '</td>' +
      '<td>' + rjdEscapeHtml_(it.warna || "-") + '</td>' +
      '<td>' + rjdEscapeHtml_(it.rincianSize || "") + '</td>' +
      '<td class="num">' + (it.qty || 0) + '</td>' +
    '</tr>';
  }).join("");

  const detail = "Kode Order: " + rjdEscapeHtml_(d.kodeOrder || "-") +
    '<br/>Produk: ' + rjdEscapeHtml_(d.namaProduk || "-") +
    '<br/>Jenis: ' + rjdEscapeHtml_(d.jenisKeluar || "-") +
    (d.komponen ? '<br/>Panel: ' + rjdEscapeHtml_(d.komponen) : '') +
    (d.keperluan ? '<br/>Keperluan: ' + rjdEscapeHtml_(d.keperluan) : '');

  const html =
    '<div class="ck-dok">' +
      ckHeaderHtml("SURAT JALAN POTONGAN", d.noSuratJalan, d.tanggal) +
      ckPihakHtml(d, "Detail Serah-Terima", detail) +
      '<div class="ck-dok-catatan" style="border-color:#EBCFA0;background:#FCF3E3">' +
        '<b>Perhatian:</b> yang diserahkan adalah <b>potongan kain</b>, bukan barang jadi. ' +
        'Penjahitan dan penyelesaiannya di luar tanggung jawab RJD Apparel.' +
      '</div>' +
      // @PF-26: pembungkus penggulir .ck-sj-gulir (lihat simpro-cetak.css) -- tanpa itu qty terbelah di HP, dan
      // rincian 10 size memeras kolom Qty bahkan di desktop & kertas A4.
      '<div class="ck-sj-gulir ck-gulir-lepas"><table class="ck-dok-tabel">' +
        '<thead><tr><th>Artikel</th><th>Warna</th><th>Rincian Size</th><th class="num">Qty</th></tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
      '</table></div>' +
      '<div style="text-align:right;font-weight:700;font-size:14px;margin-bottom:20px">Total: ' +
        (d.totalQty || 0) + ' pcs</div>' +
      (d.catatan ? '<div class="ck-dok-catatan"><b>Catatan:</b> ' + rjdEscapeHtml_(d.catatan) + '</div>' : '') +
      '<div class="ck-dok-ttd">' +
        '<div class="kolom">Diserahkan oleh,<div class="garis"></div><div class="nama-ttd">RJD Apparel</div></div>' +
        '<div class="kolom">Diterima oleh,<div class="garis"></div><div class="nama-ttd">' +
          rjdEscapeHtml_(d.diambilOleh || (d.klien && d.klien.nama) || "") + '</div></div>' +
      '</div>' +
    '</div>';

  document.getElementById("ck-isi").innerHTML = html;
  document.title = "Surat Jalan Potongan " + (d.noSuratJalan || "") + " -- RJD Apparel";
}

/**
 * SURAT JALAN UMUM (15 Des 2026) -- kertas pengantar kain/potongan/aksesoris ke konveksi lain, sablon, supplier, siapa pun. Tidak terhubung ke
 * invoice. Satuannya boleh campur, jadi totalnya per satuan (60 pcs + 12,5 yard tidak dijumlah). Yang batal tetap bisa dicetak staf, bertanda.
 */
function ckRenderSuratJalanUmum(d){
  const e = rjdEscapeHtml_, q = function(n){ return Number(n || 0).toLocaleString("id-ID", { maximumFractionDigits: 3 }); }, total = {}, urut = [];
  const rows = (d.items || []).map(function(it, i){
    if(!(it.satuan in total)){ total[it.satuan] = 0; urut.push(it.satuan); }
    total[it.satuan] += Number(it.jumlah) || 0;
    return '<tr><td class="num">' + (i + 1) + '</td><td>' + e(it.nama) + '</td><td>' + e(it.keterangan || "") + '</td><td class="num">' + q(it.jumlah) + ' ' + e(it.satuan) + '</td></tr>';
  }).join("");
  const detail = [["Keperluan", d.keperluan === "Lainnya" ? d.keterangan : d.keperluan], ["Kode Order", d.idPurchaseOrder], ["Metode", d.metode], ["Kurir", d.kurir]]
    .filter(function(x){ return x[1]; }).map(function(x){ return x[0] + ": " + e(x[1]); }).join("<br/>");
  const batal = d.batal ? '<div class="ck-sj-batal"><b>DIBATALKAN</b>' + (d.waktuDibatalkan ? ' ' + e(d.waktuDibatalkan) : '') + (d.dibatalkanOleh ? ' oleh ' + e(d.dibatalkanOleh) : '') +
    (d.alasanBatal ? '<br/>Alasan: ' + e(d.alasanBatal) : '') + '</div>' : '';
  document.getElementById("ck-isi").innerHTML = '<div class="ck-dok">' + ckHeaderHtml("SURAT JALAN", e(d.idSuratJalan), e(d.tanggal)) + batal +
      ckPihakHtml({ klien: { nama: d.penerima, alamat: d.alamat, telepon: d.kontak } }, "Detail Pengiriman", detail) +
      '<div class="ck-sj-gulir ck-gulir-lepas"><table class="ck-dok-tabel"><thead><tr><th class="num">No</th><th>Nama Barang</th><th>Keterangan</th><th class="num">Jumlah</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div style="text-align:right;font-weight:700;font-size:14px;margin-bottom:20px">Total: ' + urut.map(function(s){ return q(total[s]) + " " + e(s); }).join(" + ") + '</div>' +
      (d.harusKembali ? '<div class="ck-dok-catatan"><b>Harus kembali:</b> barang di surat jalan ini dikembalikan ke RJD Apparel' + (d.rencanaKembali ? ', paling lambat ' + e(d.rencanaKembali) : '') + '.</div>' : '') +
      (d.catatan ? '<div class="ck-dok-catatan"><b>Catatan:</b> ' + e(d.catatan) + '</div>' : '') +
      '<div class="ck-dok-ttd"><div class="kolom">Dikirim oleh,<div class="garis"></div><div class="nama-ttd">RJD Apparel</div></div>' +
        '<div class="kolom">Diterima oleh,<div class="garis"></div><div class="nama-ttd">' + e(d.penerima) + '</div></div></div>' +
    '</div>';
  document.title = (d.batal ? "BATAL -- " : "") + "Surat Jalan " + d.idSuratJalan + " -- RJD Apparel";
}

/**
 * NOTA SUBKON (21 Des 2026) -- kertas pembayaran ongkos jahit ke konveksi luar, setengah A4 mendatar (A5). Angkanya semua dari server, tidak dihitung lagi
 * di sini. Tidak memuat nomor rekening siapa pun. Kolom Disetujui hanya kalau notanya memang perlu persetujuan.
 */
function ckRenderNotaSubkon(n){
  const e = rjdEscapeHtml_, q = function(x){ return Number(x || 0).toLocaleString("id-ID"); }, t = function(x){ return x ? ckTglIndo_(x) : ""; }, order = function(x){ return e(String(x || "").replace("/", " ")); };
  const urut = []; n.baris.forEach(function(b){ if(urut.indexOf(b.po) === -1) urut.push(b.po); });
  const isi = urut.map(function(po){
    const b = n.baris.filter(function(x){ return x.po === po; }), p = n.potongan.filter(function(x){ return x.po === po; }), jumlah = function(a, k){ return a.reduce(function(s, x){ return s + Number(x[k] || 0); }, 0); };
    return '<tr class="po"><td colspan="7">' + order(po) + '</td></tr>' +
      b.map(function(x){ return '<tr><td>' + t(x.tanggal) + '</td><td class="kode">' + e(x.id) + '</td><td>' + e(x.style || x.artikel) + '</td><td>' + e(x.warna) + '</td><td class="num">' + q(x.qty) + '</td><td class="num">' + q(x.tarif) + '</td><td class="num">' + q(x.jumlah) + '</td></tr>'; }).join("") +
      p.map(function(x){ return '<tr class="potong"><td colspan="6">' + (x.alasan === "Uang muka" ? "Potong DP " + e(x.ref) : "Koreksi: " + e(x.keterangan)) + '</td><td class="num">-' + q(x.jumlah) + '</td></tr>'; }).join("") +
      '<tr class="sub"><td colspan="4">Subtotal ' + order(po) + '</td><td class="num">' + q(jumlah(b, "qty")) + '</td><td></td><td class="num">' + q(jumlah(b, "jumlah") - jumlah(p, "jumlah")) + '</td></tr>';
  }).join("");
  const bayar = n.bayar.filter(function(x){ return x.status !== "Dibatalkan"; }), baris = function(a, b, k){ return '<div class="ck-dok-ringkasan-row' + (k ? " " + k : "") + '"><span>' + a + '</span><span>' + b + '</span></div>'; };
  const cap = { "Draf": "DRAF", "Menunggu Persetujuan": "BELUM DISETUJUI", "Lunas": "LUNAS", "Batal": "BATAL" }[n.status];
  const ttd = function(judul, nama){ return '<div class="kolom">' + judul + '<div class="garis"></div><div class="nama-ttd">' + (e(nama) || "&#160;") + '</div></div>'; };
  document.getElementById("ck-isi").innerHTML = '<div class="ck-dok ck-nsk">' + ckHeaderHtml("NOTA PEMBAYARAN SUBKON", e(n.no || "Belum bernomor"), t(n.tanggal)) + (cap ? '<div class="ck-nsk-cap ' + (n.status === "Lunas" ? "lunas" : "") + '">' + cap + '</div>' : "") +
    '<div class="ck-nsk-atas"><div>Kepada <b>' + e(n.nama) + '</b>' + [n.kepala, n.lokasi === n.nama ? "" : n.lokasi].filter(Boolean).map(function(x){ return ", " + e(x); }).join("") + '</div><div>Setoran ' + t(n.dari) + (n.sampai !== n.dari ? " sampai " + t(n.sampai) : "") + ', ' + q(n.pcs) + ' pcs</div></div>' +
    '<div class="ck-sj-gulir ck-gulir-lepas"><table class="ck-dok-tabel"><thead><tr><th>Tgl setor</th><th>ID setoran</th><th>Style</th><th>Warna</th><th class="num">Qty</th><th class="num">Tarif</th><th class="num">Jumlah</th></tr></thead><tbody>' + isi + '</tbody></table></div>' +
    '<div class="ck-nsk-bawah"><div>' + (bayar.length ? '<b>Pembayaran</b>' + bayar.map(function(x){ return '<p>' + t(x.tanggal) + ', ' + e(x.akun) + ', ' + e(x.id) + '<span>Rp ' + q(x.jumlah) + '</span></p>' +
        (x.potongKasbon ? '<p class="ck-nsk-ptg">Potong kasbon ' + e(x.namaKasbon) + '<span>-Rp ' + q(x.potongKasbon) + '</span></p><p class="ck-nsk-ptg">Diserahkan<span>Rp ' + q(x.jumlah - x.potongKasbon) + '</span></p>' : ""); }).join("") : "") + (n.status === "Batal" ? '<p>Dibatalkan: ' + e(n.alasanBatal) + '</p>' : n.catatan ? '<p>' + e(n.catatan) + '</p>' : "") + '</div>' +
      '<div class="ck-dok-ringkasan-box">' + (n.potong ? baris("Ongkos jahit", "Rp " + q(n.subtotal)) + baris("Potongan", "-Rp " + q(n.potong)) : "") + baris("Total", "Rp " + q(n.total), "total") + (n.dibayar && n.status !== "Lunas" ? baris("Sudah dibayar", "Rp " + q(n.dibayar)) + baris("Sisa", "Rp " + q(n.sisa), "outstanding") : "") + '</div></div>' +
    '<div class="ck-dok-ttd">' + ttd("Dibuat,", n.dibuat) + (n.perlu ? ttd("Disetujui,", n.disetujui) : "") + ttd("Diterima,", n.kepala || n.nama) + '</div></div>';
  let st = document.getElementById("ck-nsk-halaman"); if(!st){ st = document.createElement("style"); st.id = "ck-nsk-halaman"; document.head.appendChild(st); }   // @page polos, bukan halaman bernama: alasannya di ckLcfHalaman_
  st.textContent = "@page { size: A5 landscape; margin: 8mm 9mm; }";
  document.title = (n.status === "Batal" ? "BATAL " : "") + "Nota " + (n.no || "draf") + " " + n.nama;
}

/**
 * Dokumen Konfirmasi Order -- dari SD Order Request (backend:
 * cetak-konfirmasi-order.gs). Beda dari Invoice/Surat Jalan: bisa dicetak DI
 * STATUS APA PUN (bahkan sebelum admin proofing/isi harga), jadi kolom
 * harga & subtotal per item BISA "belum diisi" -- ditandai jelas, dan Grand
 * Total diberi label "(sementara)" kalau ada item yang harganya belum final,
 * biar nggak disalahartikan sebagai angka pasti.
 */
function ckRenderKonfirmasiOrder(d){
  // Warna badge status disusun LOKAL (inline style, bukan gantung ke kelas
  // lp-badge-* dari cabang lain) -- <b:if> mengisolasi CSS per cabang, dan
  // kelas warna lp-badge-lunas/dp/belum yang dipakai ckRenderInvoice TERNYATA
  // nggak ikut disalin ke cabang cetak (celah lama, di luar cakupan
  // perubahan ini) -- supaya nggak menambah kasus serupa, badge ini sengaja
  // dibikin nggak bergantung sama sekali ke kelas warna cabang lain.
  const CK_STATUS_WARNA = {
    "Pending": "#8A5D1F", "Menunggu Verifikasi Klien Baru": "#1F3A66",
    "Disetujui": "#2C6B3F", "Ditolak": "#8A2A2A", "Revisi Diminta": "#8A5D1F"
  };
  const warnaStatus = CK_STATUS_WARNA[d.status] || "#555555";
  const statusBadgeHtml = '<span class="ck-badge-status" style="background:' + warnaStatus + '1A;color:' + warnaStatus + '">' + d.status + '</span>';

  // Kartu ITEM -> Warna: KOMPONEN BERSAMA dengan SPK (ckBuildItemGroupsHtml_).
  // Bedanya cuma tampilHarga -- SPK false, dokumen klien ini true.
  const itemsHtml = ckBuildItemGroupsHtml_(d.itemGroups || [], { tampilHarga: true });

  const catatanHtml = [
    d.catatanKlien ? '<div class="ck-dok-catatan"><b>Catatan Klien:</b><div class="isi">' + rjdEscapeHtml_(d.catatanKlien) + '</div></div>' : '',
    d.catatanAdmin ? '<div class="ck-dok-catatan"><b>Catatan Admin:</b><div class="isi">' + rjdEscapeHtml_(d.catatanAdmin) + '</div></div>' : '',
    d.adaHargaKosong ? '<div class="ck-dok-catatan" style="border-color:#EBCFA0;background:#FCF3E3"><b>Catatan:</b> Sebagian/semua harga item belum diisi admin -- Grand Total di bawah ini SEMENTARA, belum final.</div>' : '',
    d.urlFileLainnya ? '<div class="ck-dok-catatan"><b>Lampiran:</b> <a href="' + d.urlFileLainnya.split(";")[0].trim() + '" rel="noopener" target="_blank">Lihat file</a> (size chart / referensi)</div>' : ''
  ].filter(Boolean).join("");

  const html =
    '<div class="ck-dok">' +
      ckHeaderHtml("KONFIRMASI ORDER", d.idOrderRequest, d.tanggal) +
      ckPihakHtml(d, "Detail Pesanan", "Status: " + statusBadgeHtml + '<br/>Target Kirim: ' + (d.targetTanggalKirim || "-")) +
      itemsHtml +
      ckKainKlienHtml_(d.kainDariKlien) +
      ckJadwalKirimHtml_(d.jadwalKirim) +
      '<div class="ck-dok-ringkasan">' +
        // Di Konfirmasi Order rekening SELALU tampil -- beda dari invoice.
        // Dokumen ini belum punya konsep "lunas": justru di titik inilah DP
        // diminta, dan klien butuh nomor rekening tepat saat membacanya.
        //
        // Tetap tampil juga waktu d.adaHargaKosong (Grand Total masih
        // sementara), karena blok ini tidak menyebut nominal sama sekali --
        // cuma ke mana uangnya dikirim. Nominalnya urusan kotak di kanan.
        ckRekeningHtml_() +
        '<div class="ck-dok-ringkasan-box">' +
        '<div class="ck-dok-ringkasan-row"><span>Total Qty</span><span>' + d.totalQtyKeseluruhan + ' pcs</span></div>' +
        '<div class="ck-dok-ringkasan-row total"><span>Grand Total' + (d.adaHargaKosong ? ' (sementara)' : '') + '</span><span>' + formatRupiah(d.grandTotal) + '</span></div>' +
      '</div></div>' +
      catatanHtml +
      '<div class="ck-dok-ttd">' +
        '<div class="kolom">Dikonfirmasi oleh,<div class="garis"></div><div class="nama-ttd">RJD Apparel</div></div>' +
        '<div class="kolom">Disetujui oleh,<div class="garis"></div><div class="nama-ttd">' + rjdEscapeHtml_(d.klien.nama) + '</div></div>' +
      '</div>' +
    '</div>';

  document.getElementById("ck-isi").innerHTML = html;
  document.title = "Konfirmasi Order " + d.idOrderRequest + " -- RJD Apparel";
}

/**
 * ============ SPK (Surat Perintah Kerja) ============
 * Dokumen INTERNAL lantai produksi. Backend: cetak-spk.gs (STAFF ONLY, dan
 * payload-nya memang NOL data harga -- bukan disembunyikan di sini).
 *
 * Dua hal yang membedakan dari dokumen cetak lain:
 * 1. GAMBAR DESAIN ikut tercetak. Thumbnail Drive dipakai dengan sz=w400
 *    (bukan w200 seperti rjdBuildThumbHtml_ di tampilan layar) supaya detail
 *    model masih terbaca di kertas, dan loading="eager" -- gambar lazy-load
 *    yang belum ke-scroll TIDAK IKUT TERCETAK sama sekali, itu jebakan yang
 *    gampang kelewat.
 * 2. WATERMARK DRAFT kalau order belum berstatus "Disetujui" -- supaya SPK
 *    yang terlanjur beredar di lantai produksi nggak dikira perintah final.
 */
/**
 * Kebutuhan kain PER WARNA. Baris = warna, kolom = kain, ditutup baris TOTAL.
 *
 * Kenapa per warna, bukan cuma total: kode kain BEDA tiap warna (Brown pakai
 * BRW, Cream pakai CRM). Angka total 640 yds tidak bisa dipakai membeli --
 * bagian pembelian butuh tahu berapa yard untuk MASING-MASING kode kain.
 *
 * Konsumsi per pcs ditaruh di header kolom supaya dasar hitungnya kelihatan
 * tanpa perlu tabel kedua.
 */
function ckKomposisiHtml_(daftar, warnaList, qtyDi){
  if(!daftar || !daftar.length) return "";
  const adaDasar = daftar.some(function(k){
    return Number(k.konsumsi) > 0 || Object.keys(k.perSize || {}).length > 0;
  });
  if(!adaDasar) return "";

  // Kebutuhan 1 kain untuk 1 warna. Kalau konsumsi PER SIZE diisi, dihitung
  // size demi size (XL memang lebih boros dari S); kalau tidak, pakai rata-rata.
  function butuh(k, w){
    const ps = k.perSize || {};
    const kons = Number(k.konsumsi) || 0;
    let t = 0;
    if(Object.keys(ps).length && typeof qtyDi === "function"){
      Object.keys(w.sizeQty || {}).forEach(function(sz){
        t += (Number(ps[sz]) || kons) * (Number(w.sizeQty[sz]) || 0);
      });
      (w.detailAllSizeParsed || []).forEach(function(d){
        t += (Number(ps[d.label]) || kons) * (Number(d.qty) || 0);
      });
    } else {
      t = kons * (Number(w.totalQtyWarna) || 0);
    }
    return Math.round(t * 100) / 100;
  }

  const kepala = '<thead><tr><th class="warna">Warna</th><th class="num">Qty</th>' +
    daftar.map(function(k){
      const kons = Number(k.konsumsi) > 0
        ? (k.konsumsi + " " + rjdEscapeHtml_(k.satuan || "yds") + "/pcs")
        : (Object.keys(k.perSize || {}).length ? "per size" : "-");
      return '<th class="num">' + rjdEscapeHtml_(k.nama) +
        '<div class="ck-kons-kecil">' + kons + '</div></th>';
    }).join("") +
  '</tr></thead>';

  const badan = '<tbody>' + (warnaList || []).map(function(w){
    return '<tr><th class="warna">' + rjdEscapeHtml_(w.warna || "-") + '</th>' +
      '<td class="num">' + (w.totalQtyWarna || 0) + '</td>' +
      daftar.map(function(k){
        const v = butuh(k, w);
        // KODE kain warna ini untuk slot ini -- dipindah ke sini dari matriks
        // size. Kode & kebutuhan bersebelahan justru yang dibutuhkan bagian
        // pembelian: "Butter butuh Col 2 sebanyak 560 yds".
        const b = (w.bahan || []).filter(function(x){ return x.slot === k.nama; })[0];
        const kode = (b && b.kode) ? rjdEscapeHtml_(b.kode) : "";
        const jml = v > 0 ? (v + " " + rjdEscapeHtml_(k.satuan || "yds")) : "";
        if(!kode && !jml) return '<td class="num">-</td>';
        return '<td class="num">' +
          (kode ? '<span class="ck-kode-kain">' + kode + '</span>' : '') +
          (kode && jml ? '<span class="ck-kain-pisah">&#183;</span>' : '') +
          (jml ? jml : '') +
        '</td>';
      }).join("") +
    '</tr>';
  }).join("") + '</tbody>';

  const totalQty = (warnaList || []).reduce(function(sum, w){ return sum + (Number(w.totalQtyWarna) || 0); }, 0);
  const kaki = '<tfoot><tr><th class="warna">TOTAL</th>' +
    '<td class="num">' + totalQty + '</td>' +
    daftar.map(function(k){
      let t = 0;
      (warnaList || []).forEach(function(w){ t += butuh(k, w); });
      t = Math.round(t * 100) / 100;
      return '<td class="num">' + (t > 0 ? t + " " + rjdEscapeHtml_(k.satuan || "yds") : "-") + '</td>';
    }).join("") +
  '</tr></tfoot>';

  return '<div class="ck-jadwal">' +
    '<div class="ck-jadwal-lbl">Kebutuhan Kain per Warna</div>' +
    '<table class="ck-spk-matrix">' + kepala + badan + kaki + '</table>' +
  '</div>';
}

/**
 * Standar produksi klien di SPK. Kosong -> tidak menampilkan apa pun, jadi
 * klien yang tidak punya dokumen standar SPK-nya tetap bersih.
 *
 * Ditaruh DI ATAS daftar ITEM, bukan di bawah: ini aturan yang harus dibaca
 * SEBELUM kain dipotong, bukan catatan kaki.
 */
function ckStandarKlienHtml_(std, namaKlien){
  if(!std) return "";
  const url = String(std.url || "").trim();
  const catatan = String(std.catatan || "").trim();
  if(!url && !catatan) return "";

  const tautan = url.split(";").map(function(u){ return u.trim(); }).filter(Boolean)
    .map(function(u, i, arr){
      const label = arr.length > 1 ? ("Dokumen " + (i + 1)) : "Buka dokumen standar";
      return '<a href="' + u + '" rel="noopener" target="_blank">' + label + '</a>';
    }).join(" &#183; ");

  return '<div class="ck-standar">' +
    '<div class="ck-standar-lbl">Standar Produksi &#183; ' + rjdEscapeHtml_(namaKlien || "Klien") + '</div>' +
    (catatan ? '<div class="ck-standar-isi">' + rjdEscapeHtml_(catatan) + '</div>' : '') +
    (tautan ? '<div class="ck-standar-link">' + tautan + '</div>' : '') +
  '</div>';
}

/**
 * Size chart per artikel (dari SD Master Artikel). Baris = nama ukuran,
 * kolom = size. Kosong -> tidak tampil.
 *
 * Ini sumber sengketa nomor satu di CMT: salah ukur = barang ditolak. Sebelum
 * ini ukurannya cuma ada di worksheet klien yang harus dibuka terpisah.
 */
function ckSizeChartHtml_(daftar, kolomSize, sumber){
  if(!daftar || !daftar.length) return "";
  // Kolom diambil dari size yang BENAR-BENAR dipesan (kolomSize), lalu
  // ditambah size lain yang ada di chart tapi tidak dipesan -- supaya tidak
  // ada angka yang hilang, tapi urutannya tetap mengikuti order.
  const kol = (kolomSize || []).slice();
  daftar.forEach(function(b){
    Object.keys(b.perSize || {}).forEach(function(sz){
      if(kol.indexOf(sz) === -1) kol.push(sz);
    });
  });
  if(!kol.length) return "";

  const baris = daftar.map(function(b){
    return '<tr><th class="warna">' + rjdEscapeHtml_(b.nama) + '</th>' +
      kol.map(function(sz){
        const v = (b.perSize || {})[sz];
        return '<td>' + (v ? rjdEscapeHtml_(String(v)) : '-') + '</td>';
      }).join("") +
    '</tr>';
  }).join("");

  return '<div class="ck-jadwal">' +
    '<div class="ck-jadwal-lbl">Size Chart' +
      // Asal chart disebutkan supaya jelas ini ukuran khusus order ini atau
      // standar yang berlaku umum -- tanpa itu orang tidak bisa membedakannya.
      (sumber ? ' <span class="ck-kons-kecil" style="display:inline;text-transform:none;letter-spacing:0">(' + rjdEscapeHtml_(sumber) + ')</span>' : '') +
    '</div>' +
    '<table class="ck-spk-matrix"><thead><tr><th class="warna">Ukuran</th>' +
      kol.map(function(sz){ return '<th>' + rjdEscapeHtml_(sz) + '</th>'; }).join("") +
    '</tr></thead><tbody>' + baris + '</tbody></table>' +
  '</div>';
}

/**
 * Kain dari klien (CMT). Kosong -> tidak tampil.
 *
 * Judulnya SENGAJA netral ("Kain Dari Klien"), bukan "Kain Diterima" -- versi
 * sebelumnya menyatakan kainnya SUDAH diterima padahal kolom tanggal terima
 * kosong dan keterangannya bisa saja "data kain perkiraan". Dokumen yang
 * menyatakan sesuatu sudah masuk padahal belum itu berbahaya kalau dijadikan
 * rujukan saat kain kurang.
 *
 * Kolom Status menyimpulkan sendiri dari ada/tidaknya tanggal terima, dan baris
 * TOTAL memisahkan yang sudah diterima dari yang baru rencana -- jadi terlihat
 * berapa yang benar-benar sudah ada di tangan.
 */
function ckKainKlienHtml_(daftar){
  if(!daftar || !daftar.length) return "";
  let adaTanggal = false;
  daftar.forEach(function(k){ if((k.tanggal || "").trim()) adaTanggal = true; });

  const baris = daftar.map(function(k){
    const diterima = (k.tanggal || "").trim() !== "";
    return '<tr>' +
      '<td>' + rjdEscapeHtml_(k.nama) + '</td>' +
      '<td class="num">' + (k.jumlah ? k.jumlah + ' ' + rjdEscapeHtml_(k.satuan || "yds") : '-') + '</td>' +
      '<td>' + (diterima ? rjdEscapeHtml_(k.tanggal) : '-') + '</td>' +
      '<td><span class="ck-status-kain' + (diterima ? ' ok' : '') + '">' +
        (diterima ? 'Diterima' : 'Belum diterima') + '</span></td>' +
      '<td>' + rjdEscapeHtml_(k.keterangan || "") + '</td>' +
    '</tr>';
  }).join("");

  // Total dipisah supaya angka "sudah di tangan" tidak tercampur dengan rencana.
  const rekap = {};
  daftar.forEach(function(k){
    const sat = k.satuan || "yds";
    if(!rekap[sat]) rekap[sat] = { diterima: 0, belum: 0 };
    const j = Number(k.jumlah) || 0;
    if((k.tanggal || "").trim()) rekap[sat].diterima += j;
    else rekap[sat].belum += j;
  });
  const ringkas = Object.keys(rekap).map(function(sat){
    const r = rekap[sat];
    const bagian = [];
    if(r.diterima) bagian.push('diterima ' + (Math.round(r.diterima * 100) / 100) + ' ' + sat);
    if(r.belum) bagian.push('belum diterima ' + (Math.round(r.belum * 100) / 100) + ' ' + sat);
    return bagian.join(' &#183; ');
  }).filter(Boolean).join(' &#183; ');

  return '<div class="ck-jadwal">' +
    '<div class="ck-jadwal-lbl">Kain Dari Klien</div>' +
    '<table class="ck-jadwal-tabel"><thead><tr>' +
      '<th>Kain</th><th class="num">Jumlah</th><th>Tgl Terima</th><th>Status</th><th>Keterangan</th>' +
    '</tr></thead><tbody>' + baris + '</tbody></table>' +
    (ringkas ? '<div class="ck-kain-rekap">' + ringkas + '</div>' : '') +
    (!adaTanggal ? '<div class="ck-kain-rekap">Belum ada tanggal terima yang dicatat -- angka di atas masih rencana/perkiraan.</div>' : '') +
  '</div>';
}

/** Aksesoris 1 ITEM + perkiraan kebutuhan (qty/pcs x total pcs item). */
function ckAksesorisHtml_(daftar, totalQty){
  if(!daftar || !daftar.length) return "";
  const baris = daftar.map(function(a){
    const q = Number(a.qtyPerPcs) || 0;
    const butuh = q > 0 ? Math.round(q * (Number(totalQty) || 0) * 100) / 100 : null;
    return '<tr>' +
      '<td>' + rjdEscapeHtml_(a.nama) + '</td>' +
      '<td class="num">' + (q > 0 ? q + ' ' + rjdEscapeHtml_(a.satuan || "pcs") : '-') + '</td>' +
      '<td class="num">' + (butuh !== null ? butuh + ' ' + rjdEscapeHtml_(a.satuan || "pcs") : '-') + '</td>' +
      '<td>' + rjdEscapeHtml_(a.keterangan || "") + '</td>' +
    '</tr>';
  }).join("");
  return '<div class="ck-jadwal">' +
    '<div class="ck-jadwal-lbl">Aksesoris</div>' +
    '<table class="ck-jadwal-tabel"><thead><tr>' +
      '<th>Aksesoris</th><th class="num">Per pcs</th><th class="num">Perkiraan kebutuhan</th><th>Keterangan</th>' +
    '</tr></thead><tbody>' + baris + '</tbody></table>' +
  '</div>';
}

/**
 * Checklist QC -- kotak kosong untuk dicentang petugas. Dicetak di setiap SPK.
 * Sebelum ini QC tidak punya jejak tertulis sama sekali: hasil periksa cuma
 * diingat, jadi perbaikan kualitas tidak punya dasar.
 */
function ckChecklistQCHtml_(daftar){
  if(!daftar || !daftar.length) return "";
  const isi = daftar.map(function(g){
    return '<div class="ck-qc-grup">' +
      '<div class="ck-qc-judul">' + rjdEscapeHtml_(g.grup) + '</div>' +
      g.poin.map(function(p){
        return '<div class="ck-qc-poin"><span class="kotak"></span>' + rjdEscapeHtml_(p) + '</div>';
      }).join("") +
    '</div>';
  }).join("");
  return '<div class="ck-qc">' +
    '<div class="ck-jadwal-lbl">Checklist Quality Control</div>' +
    '<div class="ck-qc-isi">' + isi + '</div>' +
    '<div class="ck-qc-ttd">Diperiksa oleh: ______________________ &#183; Tanggal: ____________ &#183; Jumlah reject: ________</div>' +
  '</div>';
}

/**
 * Bandingkan dua teks catatan tanpa peduli spasi/kapital. Dipakai untuk
 * menghindari menampilkan "Standar produksi artikel" yang isinya sama persis
 * dengan "Detail model" -- redundansi yang muncul karena catatan order naik
 * jadi standar artikel saat order disetujui.
 */
function ckTeksSama_(a, b){
  const rapikan = function(x){
    return String(x || "").replace(/\s+/g, " ").trim().toLowerCase();
  };
  const ra = rapikan(a), rb = rapikan(b);
  return !!ra && ra === rb;
}

/** Gabungan catatan item dari semua warna (biasanya identik -> 1 nilai). */
function ckCatatanItemGabung_(warnaList){
  const unik = [];
  (warnaList || []).forEach(function(w){
    const c = String(w.catatanItem || "").trim();
    if(c && unik.indexOf(c) === -1) unik.push(c);
  });
  return unik.join("\n");
}

/** Tabel jadwal kirim bertahap di dokumen. Kosong -> tidak menampilkan apa pun. */
function ckJadwalKirimHtml_(daftar){
  if(!daftar || !daftar.length) return "";
  const baris = daftar.map(function(j){
    return '<tr>' +
      '<td>' + rjdEscapeHtml_(j.tanggal || "-") + '</td>' +
      '<td class="num">' + (j.qty ? j.qty + ' pcs' : '-') + '</td>' +
      '<td>' + rjdEscapeHtml_(j.keterangan || "") + '</td>' +
    '</tr>';
  }).join("");
  return '<div class="ck-jadwal">' +
    '<div class="ck-jadwal-lbl">Jadwal Kirim Bertahap</div>' +
    '<table class="ck-jadwal-tabel"><thead><tr><th>Tanggal</th><th class="num">Qty</th><th>Keterangan</th></tr></thead>' +
    '<tbody>' + baris + '</tbody></table>' +
  '</div>';
}

/** 1 sel gambar di galeri. Dipakai ckBuildItemGroupsHtml_. */
function ckGambarSelHtml_(url, label){
  const id = rjdDriveFileId_(url); // helper global -- 1 salinan, dipakai bareng
  const cap = rjdEscapeHtml_(label);
  if(!id){
    return '<div class="sel"><div class="cap"><a href="' + url + '" rel="noopener" target="_blank">' + cap + '</a></div></div>';
  }
  // loading="eager" WAJIB: gambar lazy-load yang belum ke-scroll TIDAK IKUT
  // TERCETAK sama sekali. sz=w400 (bukan w200 seperti tampilan layar) supaya
  // detail model masih terbaca di kertas.
  return '<div class="sel">' +
    '<img alt="' + cap + '" loading="eager" src="https://drive.google.com/thumbnail?id=' + id + '&amp;sz=w400"' +
      ' onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'block\'"/>' +
    '<div class="cap" style="display:none">(gambar gagal dimuat)</div>' +
    '<div class="cap">' + cap + '</div>' +
  '</div>';
}

/**
 * ============ KARTU ITEM -> WARNA: KOMPONEN BERSAMA ============
 * Dipakai DUA dokumen: SPK (ckRenderSPK) & Konfirmasi Order
 * (ckRenderKonfirmasiOrder). SENGAJA 1 salinan -- kalau tampilan diperbaiki,
 * kedua dokumen ikut membaik bersamaan & nggak mungkin beda bentuk.
 *
 * BENTUK: 1 ITEM (Brand+Artikel+Style) = 1 TABEL MATRIKS. Warna jadi BARIS,
 * size jadi KOLOM, ditutup baris TOTAL. Sebelumnya tiap warna dapat blok +
 * tabel sendiri -- order 8 warna menghasilkan 8 blok berulang yang isinya
 * nyaris sama & sulit dibandingkan. Kolom size-nya GABUNGAN semua warna
 * (dihitung backend, field `sizeColumns`) supaya warna dengan set size berbeda
 * tetap sejajar di kolom yang benar.
 *
 * Gambar desain & catatan model TETAP per-warna di data, tapi ditampilkan
 * SETELAH tabel: gambar sebagai galeri berlabel warna, catatan digabung kalau
 * isinya sama untuk semua warna (kasus paling umum) atau dirinci per warna
 * kalau memang beda -- supaya nggak ada informasi yang hilang.
 *
 * @param opsi.tampilHarga  true = tambah kolom Harga & Subtotal. SPK memakai
 *   FALSE (backend-nya pun nggak mengirim data harga sama sekali).
 * @param opsi.semuaItem    daftar lengkap item -- buat penomoran ITEM yang
 *   konsisten saat SPK dicetak per-item ("ITEM 3" tetap "ITEM 3").
 */
function ckBuildItemGroupsHtml_(daftarItem, opsi){
  const tampilHarga = !!(opsi && opsi.tampilHarga);
  const semuaItem = (opsi && opsi.semuaItem) ? opsi.semuaItem : daftarItem;

  return daftarItem.map(function(it, i){
    const posisi = semuaItem.indexOf(it);
    const nomor = (posisi === -1 ? i : posisi) + 1;
    const sub = [it.brand, it.style].filter(Boolean).map(rjdEscapeHtml_).join(" &#183; ");
    const warnaList = it.warnaList || [];
    const kolom = it.sizeColumns || [];

    // qty 1 warna pada 1 size -- size standar ada di sizeQty, size custom
    // (preset "Anak 0-12" dsb) ada di detailAllSizeParsed. Dicek dua-duanya.
    function qtyDi(w, size){
      if(w.sizeQty && w.sizeQty[size] !== undefined && w.sizeQty[size] !== null) return Number(w.sizeQty[size]) || 0;
      const c = (w.detailAllSizeParsed || []).filter(function(d){ return d.label === size; })[0];
      return c ? (Number(c.qty) || 0) : 0;
    }

    // Kolom Bahan hanya muncul kalau ADA warna yang mengisinya -- order tanpa
    // data bahan tidak perlu kolom kosong yang menyempitkan kolom size.
    // KODE KAIN TIDAK LAGI DI MATRIKS SIZE. Satu tabel dipaksa memuat dua hal
    // yang sama-sama butuh lebar (jumlah order per size + peta kain per warna);
    // di kertas A4 yang kalah justru angka qty -- sampai menumpuk vertikal.
    // Kode kain dipindah ke tabel "Kebutuhan Kain per Warna" yang bentuknya
    // memang sudah warna x kain, dan di sana kode berdampingan dengan jumlah
    // kebutuhannya -- justru lebih berguna buat bagian pembelian.
    const kepala = '<thead><tr><th class="warna">Warna</th>' +
      kolom.map(function(s){ return '<th>' + rjdEscapeHtml_(s) + '</th>'; }).join("") +
      '<th class="tot">TOTAL</th>' +
      (tampilHarga ? '<th>Harga</th><th>Subtotal</th>' : '') +
    '</tr></thead>';

    const badan = '<tbody>' + warnaList.map(function(w){
      const selSize = kolom.map(function(s){
        const q = qtyDi(w, s);
        // @360 (P11): `!== 0`, bukan `> 0`. Sel bernilai negatif (koreksi "-KOR") dulu
        // disembunyikan jadi "-" TAPI tetap termasuk di kolom TOTAL baris itu, sehingga baris
        // tabel TIDAK MENJUMLAH dan penjahit yang menghitung sendiri mendapat angka lain.
        // Menyembunyikan angka yang ikut dijumlah lebih buruk daripada mencetak angka minus.
        return q !== 0 ? '<td' + (q < 0 ? ' class="min"' : '') + '>' + q + '</td>' : '<td class="nol">-</td>';
      }).join("");
      let selHarga = "";
      if(tampilHarga){
        selHarga = w.hargaKosong
          ? '<td class="num belum">belum diisi</td><td class="num belum">-</td>'
          : '<td class="num">' + formatRupiah(w.harga) + '</td><td class="num">' + formatRupiah(w.subtotal) + '</td>';
      }
      return '<tr><th class="warna">' + rjdEscapeHtml_(w.warna || "-") + '</th>' +
        selSize + '<td class="tot">' + w.totalQtyWarna + '</td>' + selHarga + '</tr>';
    }).join("") + '</tbody>';

    const totalSize = kolom.map(function(s){
      let t = 0;
      warnaList.forEach(function(w){ t += qtyDi(w, s); });
      return '<td>' + t + '</td>';
    }).join("");
    const kaki = '<tfoot><tr><th class="warna">TOTAL</th>' +
      totalSize +
      '<td>' + it.totalQtyItem + '</td>' +
      (tampilHarga ? '<td></td><td class="num">' + formatRupiah(it.subtotalItem || 0) + '</td>' : '') +
    '</tr></tfoot>';

    // ---- catatan model: gabung kalau sama untuk semua warna ----
    const catatanUnik = [];
    warnaList.forEach(function(w){
      const t = (w.catatanItem || "").trim();
      if(!t) return;
      const found = catatanUnik.filter(function(c){ return c.teks === t; })[0];
      if(found) found.warna.push(w.warna || "-");
      else catatanUnik.push({ teks: t, warna: [w.warna || "-"] });
    });
    const semuaPunyaCatatan = warnaList.length > 0 &&
      warnaList.every(function(w){ return (w.catatanItem || "").trim() !== ""; });
    const catatanHtml = catatanUnik.map(function(c){
      // Label warna disembunyikan kalau catatannya memang berlaku untuk SEMUA
      // warna -- menuliskan daftar 8 warna di situ cuma jadi kebisingan.
      const seragam = (catatanUnik.length === 1 && semuaPunyaCatatan);
      const label = seragam ? "Detail model:" : "Detail model (" + rjdEscapeHtml_(c.warna.join(", ")) + "):";
      return '<div class="ck-spk-catatan"><b>' + label + '</b><div class="isi">' + rjdEscapeHtml_(c.teks) + '</div></div>';
    }).join("");

    // ---- galeri gambar: kumpulkan dari semua warna, diberi label warna ----
    // Foto desain sekarang milik STYLE, bukan per warna -- backend menyimpannya
    // sama di tiap baris warna. Tanpa dedup, order 8 warna menampilkan 8 gambar
    // IDENTIK berlabel nama warna, seolah tiap warna punya desain sendiri.
    const urlUnik = [];
    warnaList.forEach(function(w){
      String(w.urlGambarDesain || "").split(";").forEach(function(u){
        const t = u.trim();
        if(t && urlUnik.indexOf(t) === -1) urlUnik.push(t);
      });
    });
    const selGambar = urlUnik.map(function(u, i){
      return ckGambarSelHtml_(u, urlUnik.length > 1 ? ("Desain " + (i + 1)) : "Desain");
    });
    const galeriHtml = selGambar.length
      ? '<div class="ck-spk-galeri">' + selGambar.join("") + '</div>'
      : '<div class="ck-spk-galeri"><div class="kosong">Tidak ada gambar desain untuk item ini</div></div>';

    const subtotalItemHtml = (tampilHarga && it.subtotalItem !== undefined)
      ? '<div class="subtotal">' + formatRupiah(it.subtotalItem) + '</div>' : '';

    return '<div class="ck-spk-item">' +
      '<div class="ck-spk-item-head">' +
        '<div>' +
          '<div class="judul">ITEM ' + nomor + ': ' + rjdEscapeHtml_(it.artikel || "-") + '</div>' +
          (sub ? '<div class="sub">' + sub + '</div>' : '') +
        '</div>' +
        '<div style="text-align:right">' +
          '<div class="qty">' + it.totalQtyItem + ' pcs</div>' +
          subtotalItemHtml +
        '</div>' +
      '</div>' +
      '<div class="ck-spk-body">' +
        // 3 Des 2026 (size anak tahap 1, jalan182): pembungkus penggulir tabel size -- KHUSUS LAYAR (aturannya di simpro-cetak.css
        // @media screen). Kolom size anak membuat tabel dress 8 kolom & Konfirmasi Order 10; di layar sempit tabel memecah angka di
        // tengah ("210/8") alih-alih menggulir. Di kertas pembungkus ini tidak berbuat apa pun.
        '<div class="ck-spk-gulir"><table class="ck-spk-matrix">' + kepala + badan + kaki + '</table></div>' +
        // Gambar DULU, catatan di bawahnya -- sama dengan urutan di form order:
        // klien mengunggah foto acuan lebih dulu, keterangannya menyusul.
        // Kebutuhan kain per warna DILEWATI di SPK per line: yang memotong kain
        // adalah cutting, dan potongan sudah jadi saat SPK ini sampai ke tim
        // sewing. Menampilkannya cuma menambah halaman yang tidak dipakai.
        (CK_SPK_DATA && CK_SPK_DATA.line ? "" : ckKomposisiHtml_(it.komposisiKain, warnaList, qtyDi)) +
        ckAksesorisHtml_(it.aksesoris, it.totalQtyItem) +
        galeriHtml +
        // Size chart ditaruh SETELAH gambar desain: keduanya sama-sama
        // menjawab "seperti apa hasilnya" -- gambar untuk bentuknya, size
        // chart untuk ukurannya. Sebelumnya size chart membuka kartu ITEM,
        // padahal yang dicari pertama biasanya qty & bahan.
        ckSizeChartHtml_(it.sizeChart, kolom, it.sizeChartSumber) +
        catatanHtml +
        // Standar artikel HANYA ditampilkan kalau ISINYA BEDA dari catatan
        // order. Catatan order naik jadi standar artikel saat approve, jadi
        // keduanya sering identik -- menampilkan dua kali bikin dokumen
        // panjang tanpa menambah informasi apa pun.
        ((it.catatanProduksiBaku && !ckTeksSama_(it.catatanProduksiBaku, ckCatatanItemGabung_(warnaList)))
          ? '<div class="ck-spk-catatan"><b>Standar produksi artikel ini:</b><div class="isi">' +
            rjdEscapeHtml_(it.catatanProduksiBaku) + '</div></div>'
          : '') +
        (it.urlLampiranArtikel
          ? '<div class="ck-dok-catatan" style="margin-top:10px"><b>Lampiran artikel:</b> ' +
            '<a href="' + String(it.urlLampiranArtikel).split(";")[0].trim() + '" rel="noopener" target="_blank">Buka dokumen</a></div>'
          : '') +
      '</div>' +
    '</div>';
  }).join("");
}

function ckSPKPilihItem(nilai){
  CK_SPK_ITEM_AKTIF = (nilai === "semua") ? "semua" : parseInt(nilai, 10);
  ckRenderSPK();
}

/**
 * Panel identitas LINE di SPK per line. WAJIB tercetak: tanpa ini penjahit
 * mengira PO ini memang cuma sebanyak jatahnya, dan tidak tahu dia mengerjakan
 * sebagian dari order yang lebih besar. Pembagian ke line lain ikut ditampilkan
 * supaya kepala line tahu sisanya di siapa.
 */
function ckSPKLineHtml_(line, ringkasan){
  if(!line) return "";
  const lain = (ringkasan || []).filter(function(r){ return !r.ini; });
  return '<div class="ck-spk-line">' +
    '<div class="ck-spk-line-head">' +
      '<div>' +
        '<div class="ck-spk-line-lbl">Surat Perintah Kerja untuk</div>' +
        '<div class="ck-spk-line-nama">' + rjdEscapeHtml_(line.namaLine) +
          (line.lokasi ? ' <span class="lok">' + rjdEscapeHtml_(line.lokasi) + '</span>' : '') + '</div>' +
        (line.kepalaLine ? '<div class="ck-spk-line-sub">Kepala line: ' + rjdEscapeHtml_(line.kepalaLine) + '</div>' : '') +
      '</div>' +
      '<div class="ck-spk-line-qty">' +
        '<div class="angka">' + line.totalQtyLine + '</div>' +
        '<div class="ket">' + (line.batch ? 'pcs serahan ini' : 'pcs jatah line ini') + '</div>' +
      '</div>' +
    '</div>' +
    '<div class="ck-spk-line-bagi">' +
      // v186: mode batch -- kertas ini untuk SATU serahan. Total jatah line dari
      // semua serahan tetap ditulis supaya kepala line tahu ini bagian ke berapa.
      (line.batch
        ? '<b>Serahan ' + line.batch.urutan + ' dari ' + line.batch.dariBatch + '</b>' +
          (line.batch.tanggalSerah ? ' &#183; ' + rjdEscapeHtml_(line.batch.tanggalSerah) : '') +
          ' &#183; ' + rjdEscapeHtml_(line.batch.idBatch) +
          ' &#183; total jatah ' + rjdEscapeHtml_(line.namaLine) + ' di PO ini ' + line.totalQtyLineSeluruh + ' pcs' +
          ' (' + line.persenDariPO + '% dari PO ' + line.totalQtyPO + ' pcs untuk serahan ini)' +
          // @360 (P11): berapa dari batch ini yang datang dari KOREKSI, bukan dari serahan.
          // Baris "-KOR" ikut ke batch induknya (disengaja), jadi kertas yang dicetak sebelum
          // kepala line mengonfirmasi "Ada Selisih" dan yang dicetak sesudahnya BERBEDA ISI
          // dengan nomor, tanggal, dan idBatch yang identik. Sekarang kertasnya mengaku.
          ((line.batch.koreksi || []).length
            ? ' &#183; <b>termasuk ' + line.batch.koreksi.length + ' koreksi</b> (' +
              line.batch.koreksi.map(function (k) {
                return (k.qty > 0 ? '+' : '') + k.qty + ' pcs' +
                  (k.tanggalSerah ? ' ' + rjdEscapeHtml_(k.tanggalSerah) : '');
              }).join(", ") + ')'
            : '') +
          ((line.batch.jumlahPengembalian || 0)
            ? ' &#183; line ini juga punya ' + line.batch.jumlahPengembalian + ' pengembalian di PO ini'
            : '') + (line.batch.jumlahPindah ? ' &#183; ' + line.batch.jumlahPindah + ' kali dipindahkan ke line lain' : '')
        : 'Jatah ini <b>' + line.persenDariPO + '%</b> dari total PO ' + line.totalQtyPO + ' pcs' +
          (line.serahTerakhir ? ' &#183; serah terakhir ' + rjdEscapeHtml_(line.serahTerakhir) : '')) +
      (lain.length
        ? '. Sisanya di ' + lain.map(function(r){
            return rjdEscapeHtml_(r.namaLine) + ' (' + r.qty + ')';
          }).join(", ")
        : '') +
    '</div>' +
    // @360 (P11): SEJARAH-nya, dan hanya kalau memang ada pengembalian. Kalimatnya PERSIS sama
    // dengan kartu di layar (simpro-spk.js) supaya kertas dan layar tidak melahirkan dua istilah
    // untuk hal yang sama. Kata "jatah" SENGAJA tidak diganti -- sejak v315 itu kata resmi proyek
    // untuk angka NETO, dan menggantinya di kertas justru memutus kertas dari layar. Yang selama
    // ini hilang dari kertas bukan labelnya, melainkan angka 220 dan 90-nya.
    ((line.totalDikembalikanDistribusi || 0) > 0 && (line.totalPernahDiserahkan || 0) > 0
      ? '<div class="ck-spk-line-asal">pernah diserahkan <b>' + line.totalPernahDiserahkan +
        '</b> pcs' + (line.totalDikembalikanDistribusi !== (line.totalDipindahkan || 0) ? ' &#183; dikembalikan <b>' + (line.totalDikembalikanDistribusi - (line.totalDipindahkan || 0)) + '</b> pcs' : '') +
        (line.totalDipindahkan ? ' &#183; dipindahkan ke line lain <b>' + line.totalDipindahkan + '</b> pcs' : '') + ' &#183; jatah sekarang <b>' +
        (line.totalPernahDiserahkan - line.totalDikembalikanDistribusi) + '</b> pcs</div>'
      : '') +
    // 21 Des 2026: potongan yang datang dari line lain. Line penerima perlu tahu dari siapa, dan bagian mana yang sudah dijahit.
    (line.pindahan || []).map(function (x) {
      return '<div class="ck-spk-line-asal">pindahan dari ' + rjdEscapeHtml_(x.dari) + ' <b>' + x.qty + '</b> pcs' + (x.sudah ? ' &#183; <b>sudah dijahit ' + rjdEscapeHtml_(x.sudah) + '</b>' : '') + '</div>';
    }).join("") +
    // @360 (P11): kalau ada jatah yang TIDAK tercetak di kertas ini, kertasnya mengaku alih-alih
    // diam-diam mencetak angka lebih kecil. Nol pada seluruh data hidup 10 Sep 2026 (28 pasangan
    // PO x line) -- ini penjaga, dan yang paling sering memicunya adalah artikel/warna yang
    // di-rename di Rincian SO SESUDAH potongan dibagi.
    ((line.qtyTidakTercetak || 0) > 0
      ? '<div class="ck-spk-line-kurang"><b>&#9888; ' + line.qtyTidakTercetak + ' pcs jatah line ini ' +
        'TIDAK tercetak di kertas ini</b> &#8212; barisnya tidak cocok dengan rincian SO PO ini' +
        ((line.yangDijatuhkan || []).length
          ? ': ' + line.yangDijatuhkan.map(function (x) {
              return rjdEscapeHtml_(x.item + " / " + x.warna) + ' (' + x.qty + ' pcs)';
            }).join(", ")
          : '') +
        '. Samakan namanya di Rincian SO, lalu cetak ulang.</div>'
      : '') +
  '</div>';
}

/**
 * ============ REKAP KERJA LINE ============
 * Papan PANTAU kepala line: semua PO yang sedang dipegang line ini, deadline
 * terdekat di atas.
 *
 * SENGAJA TIDAK memuat spesifikasi (size chart, komposisi kain, checklist QC)
 * -- itu wilayah SPK per order. Dokumen ini menjawab pertanyaan lain:
 * "hari ini kita pegang apa saja, mana yang paling mepet." Kalau keduanya
 * digabung, dua-duanya jadi sulit dipakai.
 *
 * Nol data harga, sama seperti SPK -- dokumen lantai produksi.
 */
/* v300 (8 Sep 2026): sel "Setor · QC" di Rekap Kerja Line -- rantai setor -> QC per PO
   untuk line ini (gs >= @332). null = payload lama / tidak terbaca -> "-". Angka negatif
   (QC atas nama line yang tidak menyetor) tidak disembunyikan. */
function ckRantaiSelHtml_(r){
  if(!r) return '<span class="ck-rl-sub">-</span>';
  const belum = r.belumQC > 0 ? '<div class="ck-rl-ket mepet">belum QC ' + r.belumQC + '</div>'
    : (r.belumQC < 0 ? '<div class="ck-rl-ket telat">QC melebihi setoran ' + Math.abs(r.belumQC) + '</div>' : '<div class="ck-rl-ket beres">QC tuntas</div>');
  return '<div class="ck-rl-item">setor <b>' + r.setor + '</b>' + (r.setorMenunggu ? ' <span class="wr">+' + r.setorMenunggu + ' menunggu</span>' : '') + (r.kembali ? ' <span class="wr">' + r.kembali + ' dikembalikan (sudah dikurangi dari jatah)</span>' : '') + '</div>' +
    '<div class="ck-rl-item">QC <b>' + r.diperiksa + '</b> &#183; lolos <b>' + r.lolos + '</b>' + (r.afkir ? ' &#183; afkir ' + r.afkir : '') + (r.ditahan ? ' &#183; ditahan ' + r.ditahan : '') + '</div>' +
    (r.setor || r.diperiksa ? belum : '');
}

function ckRenderRekapLine(d){
  const line = d.line || {};

  const kartu =
    '<div class="ck-rl-ringkas">' +
      '<div class="ck-rl-kartu"><div class="ck-rl-angka">' + d.jumlahPO + '</div>' +
        '<div class="ck-rl-lbl">order berjalan</div></div>' +
      // @361 (P14): "dipegang" adalah kata BRUTO untuk angka NETO, dan ia berdiri PERSIS di
      // sebelah kartu "pcs masih di line" -- dua kartu yang sama-sama mengklaim menjawab
      // "berapa yang ada di tangan line", dengan angka berbeda. Kepala line yang menjumlahkan
      // sendiri (130 dipegang - 130 setor - 90 dikembalikan) mendapat -90 sementara kertas
      // menulis 0. Kata yang diganti, bukan bilangannya; "jatah aktif" sejajar dengan "jatah"
      // yang sudah dipakai kedua kartu di layar sejak v315.
      '<div class="ck-rl-kartu"><div class="ck-rl-angka">' + d.totalQty + '</div>' +
        '<div class="ck-rl-lbl">pcs jatah aktif</div></div>' +
      '<div class="ck-rl-kartu' + (d.jumlahTerlambat ? ' bahaya' : '') + '">' +
        '<div class="ck-rl-angka">' + d.jumlahTerlambat + '</div>' +
        '<div class="ck-rl-lbl">lewat deadline</div></div>' +
      // v300 (gs >= @332): rantai setor -> QC. Payload lama / tidak terbaca -> kartu "-".
      (d.totalRantai
        ? '<div class="ck-rl-kartu"><div class="ck-rl-angka">' + d.totalRantai.diLine + '</div><div class="ck-rl-lbl">pcs masih di line</div></div>' +
          '<div class="ck-rl-kartu' + (d.totalRantai.belumQC > 0 ? ' perhatian' : '') + '"><div class="ck-rl-angka">' + d.totalRantai.belumQC + '</div><div class="ck-rl-lbl">pcs belum di-QC</div></div>'
        : '<div class="ck-rl-kartu"><div class="ck-rl-angka">-</div><div class="ck-rl-lbl">setor / QC tidak terbaca</div></div>') +
    '</div>';

  let isi;
  if(!d.daftar.length){
    isi = '<p class="ck-rl-kosong">Line ini belum memegang order apa pun.</p>';
  } else {
    // @PF-23: pembungkus penggulir untuk LAYAR sempit -- header nowrap membuat lebar minimum
    // tabel 451 px, dan tanpa ini ia TERPOTONG (bukan tergeser) di bawah lebar itu.
    // Di @media print pembungkusnya dikembalikan `overflow: visible`.
    isi = '<div class="ck-rl-gulir"><table class="ck-rl-tabel"><thead><tr>' +
        '<th>Purchase Order</th><th>Artikel &#183; Warna</th>' +
        '<th class="num">Jatah</th><th>Setor &#183; QC</th><th>Deadline</th>' +
      '</tr></thead><tbody>' +
      d.daftar.map(function(p){
        // Sisa hari dihitung backend; ditampilkan sebagai kata karena "H-3"
        // langsung terbaca, sedangkan tanggal saja masih perlu dihitung sendiri.
        let ket = "", kelas = "";
        if(p.sisaHari !== null && p.sisaHari !== undefined){
          if(p.sisaHari < 0){ ket = "telat " + Math.abs(p.sisaHari) + " hari"; kelas = "telat"; }
          else if(p.sisaHari === 0){ ket = "HARI INI"; kelas = "telat"; }
          else if(p.sisaHari <= 3){ ket = "H-" + p.sisaHari; kelas = "mepet"; }
          else ket = "H-" + p.sisaHari;
        }
        return '<tr class="' + kelas + '">' +
          '<td><b class="ck-rl-po">' + rjdEscapeHtml_(p.idPurchaseOrder) + '</b>' +
            '<div class="ck-rl-sub">' + rjdEscapeHtml_(p.namaKlien) +
              (p.status ? ' &#183; ' + rjdEscapeHtml_(p.status) : '') + '</div></td>' +
          '<td>' + p.item.map(function(it){
              return '<div class="ck-rl-item">' + rjdEscapeHtml_(it.label) +
                (it.warna ? ' <span class="wr">' + rjdEscapeHtml_(it.warna) + '</span>' : '') +
                ' <b>' + it.qty + '</b></div>';
            }).join("") + '</td>' +
          '<td class="num"><b>' + p.qtyLine + '</b>' +
            (p.qtyPO ? '<div class="ck-rl-sub">dari ' + p.qtyPO + ' pcs PO</div>' : '') +
            // @361 (P14): SEJARAH per PO, dan hanya kalau memang ada pengembalian. Kalimatnya
            // sejajar dengan kartu layar (v315) dan kertas SPK (v316) -- satu kamus untuk tiga
            // dokumen. `qtyLineBruto`/`qtyDikembalikan` datang dari ledger yang sama dengan
            // `qtyLine`, jadi ketiganya selalu rekonsiliasi. Payload gs lama -> baris ini absen.
            ((p.qtyDikembalikan || 0) > 0 && (p.qtyLineBruto || 0) > 0
              ? '<div class="ck-rl-sub ck-rl-asal">pernah diserahkan <b>' + p.qtyLineBruto +
                '</b>' + (p.qtyDikembalikan !== (p.qtyDipindahkan || 0) ? ' &#183; dikembalikan <b>' + (p.qtyDikembalikan - (p.qtyDipindahkan || 0)) + '</b>' : '') +
                (p.qtyDipindahkan ? ' &#183; dipindahkan <b>' + p.qtyDipindahkan + '</b>' : '') + '</div>'
              : '') +
            (p.rantai ? '<div class="ck-rl-sub ck-rl-diline">masih di line <b>' + p.rantai.diLine + '</b></div>' : '') + '</td>' +
          '<td class="ck-rl-rantai">' + ckRantaiSelHtml_(p.rantai) + '</td>' +
          '<td>' + rjdEscapeHtml_(p.deadline || "-") +
            (ket ? '<div class="ck-rl-ket ' + kelas + '">' + ket + '</div>' : '') + '</td>' +
        '</tr>';
      }).join("") +
      '</tbody></table></div>';
  }

  document.getElementById("ck-isi").innerHTML =
    ckHeaderHtml("REKAP KERJA LINE", rjdEscapeHtml_(line.namaLine || line.idLine || "-"), d.tanggalCetak) +
    '<div class="ck-rl-line">' +
      '<div>' +
        '<div class="ck-rl-line-nama">' + rjdEscapeHtml_(line.namaLine || "-") + '</div>' +
        '<div class="ck-rl-sub">' +
          (line.lokasi ? rjdEscapeHtml_(line.lokasi) : "") +
          (line.kepalaLine ? ' &#183; kepala line: ' + rjdEscapeHtml_(line.kepalaLine) : "") +
          (line.jumlahOperator ? ' &#183; ' + line.jumlahOperator + ' operator' : "") +
        '</div>' +
      '</div>' +
    '</div>' +
    kartu + isi +
    '<div class="ck-rl-catatan">Dokumen pantau, bukan perintah kerja. Spesifikasi lengkap tiap order ada di SPK masing-masing. Dicetak oleh ' +
      rjdEscapeHtml_(d.dicetakOleh || "-") + '.</div>';

  document.title = "Rekap Kerja " + (line.namaLine || "") + " -- RJD Apparel";
}

function ckRenderSPK(){
  if(!CK_SPK_DATA) return;
  const h = ckSPKHtml_();
  document.getElementById("ck-isi").innerHTML = h.pilih + h.isi;
  document.title = h.judul + " -- RJD Apparel";
}
/** Satu dokumen SPK dari CK_SPK_DATA -> { pilih (tombol pemilih item, tidak tercetak), isi, judul } */
function ckSPKHtml_(){
  const d = CK_SPK_DATA;

  const semuaItem = d.itemGroups || [];
  const pilihSemua = (CK_SPK_ITEM_AKTIF === "semua");
  // Indeks di luar jangkauan (mis. ?item=9 padahal cuma 3 item) -> jatuh balik
  // ke "semua" daripada menampilkan dokumen kosong tanpa penjelasan.
  const idxAktif = pilihSemua ? -1 : CK_SPK_ITEM_AKTIF;
  const itemDitampilkan = (!pilihSemua && semuaItem[idxAktif]) ? [semuaItem[idxAktif]] : semuaItem;
  const modePerItem = itemDitampilkan.length === 1 && semuaItem.length > 1 && !pilihSemua;

  // ---- kontrol pemilih item (TIDAK ikut tercetak: .ck-no-print) ----
  let pilihHtml = "";
  if(semuaItem.length > 1){
    pilihHtml = '<div class="ck-spk-pilih ck-no-print"><span class="lbl">Cetak</span>' +
      '<button type="button" class="' + (pilihSemua ? "aktif" : "") + '" onclick="ckSPKPilihItem(\'semua\')">Semua item (' + semuaItem.length + ')</button>' +
      semuaItem.map(function(it, i){
        const nama = it.artikel || ("Item " + (i + 1));
        return '<button type="button" class="' + (idxAktif === i ? "aktif" : "") + '" onclick="ckSPKPilihItem(' + i + ')">' + (i + 1) + '. ' + nama + '</button>';
      }).join("") +
    '</div>';
  }

  const totalDitampilkan = itemDitampilkan.reduce(function(s, it){ return s + (it.totalQtyItem || 0); }, 0);

  // Kartu ITEM -> Warna: KOMPONEN BERSAMA dengan Konfirmasi Order.
  // tampilHarga FALSE -- lapis kedua pengaman; backend SPK sendiri memang
  // nggak pernah mengirim data harga (lihat cetak-spk.gs).
  // semuaItem dikirim supaya penomoran tetap konsisten waktu cetak per-item:
  // item ke-3 tetap tertulis "ITEM 3", bukan "ITEM 1".
  const itemsHtml = ckBuildItemGroupsHtml_(itemDitampilkan, { tampilHarga: false, semuaItem: semuaItem });

  const catatanHtml = [
    d.catatanKlien ? '<div class="ck-dok-catatan"><b>Catatan Klien:</b><div class="isi">' + rjdEscapeHtml_(d.catatanKlien) + '</div></div>' : '',
    d.catatanAdmin ? '<div class="ck-dok-catatan"><b>Catatan Admin:</b><div class="isi">' + rjdEscapeHtml_(d.catatanAdmin) + '</div></div>' : '',
    d.urlFileLainnya ? '<div class="ck-dok-catatan"><b>Lampiran tambahan:</b> <a href="' + d.urlFileLainnya.split(";")[0].trim() + '" rel="noopener" target="_blank">Lihat file</a> (size chart / referensi)</div>' : ''
  ].filter(Boolean).join("");

  const nomorSPK = d.idPurchaseOrderHasil || d.idOrderRequest;

  const html =
    '<div class="ck-dok">' +
      (d.isDraft ? '<div class="ck-spk-wm">DRAFT</div>' : '') +
      // @360 (P11): slot tanggal di kepala diisi WAKTU CETAK, bukan tanggal pesanan PO.
      // Isi kertas ini bisa berubah sesudah dicetak (koreksi "-KOR" ikut ke batchnya, alokasi
      // jadi neto begitu ada pengembalian), dan sampai v315 dua kertas berbeda isi TIDAK BISA
      // dibedakan sama sekali. Dua dokumen tetangga di berkas ini sudah memakai pola yang sama
      // (Rekap Kerja Line, Bukti Kas); SPK yang tertinggal. Tanggal pesanan TIDAK dibuang --
      // ia pindah ke ck-spk-meta di bawah, supaya tidak ada informasi yang hilang.
      ckHeaderHtml(d.line ? ("SPK " + String(d.line.namaLine).toUpperCase()) : "SURAT PERINTAH KERJA",
        nomorSPK,
        d.tanggalCetak
          ? ('Dicetak ' + rjdEscapeHtml_(d.tanggalCetak) +
             (d.dicetakOleh ? ' oleh ' + rjdEscapeHtml_(d.dicetakOleh) : ''))
          : d.tanggalDiajukan) +
      (d.isDraft ? '<div class="ck-dok-catatan" style="background:#FCF3E3;border-left:3px solid #EBCFA0">' +
        '<b>DRAFT &#183; status "' + d.status + '".</b> Order ini BELUM disetujui jadi PO. Jangan dijadikan dasar memulai produksi atau memotong kain.</div>' : '') +
      (d.itemTanpaKain && d.itemTanpaKain.length ?
        '<div class="ck-dok-catatan" style="background:#FBE9E7;border-left:3px solid #D98177">' +
        '<b>&#9888; KAIN BELUM TERDEFINISI</b> untuk: <b>' +
        d.itemTanpaKain.map(function (x) { return rjdEscapeHtml_(x); }).join("</b>, <b>") +
        '</b>. Belum ada Komposisi Kain di artikelnya dan tidak ada catatan Kain Dari Klien. ' +
        'Isi lewat Edit Order (panel ARTIKEL) sebelum PO ini digelar &#8212; tanpa itu, nama kain ' +
        'akan lahir dari ketikan bebas di lantai potong dan rekap kainnya pecah.</div>' : '') +
      ckSPKLineHtml_(d.line, d.ringkasanLine) +
      ckStandarKlienHtml_(d.standarKlien, d.namaKlien) +
      '<div class="ck-spk-meta">' +
        '<div class="sel"><div class="lbl">Klien</div><div class="val">' + rjdEscapeHtml_(d.namaKlien) + '</div></div>' +
        // MODE PER LINE: yang berlaku di lantai adalah target INTERNAL line,
        // bukan deadline kirim ke klien (backend memang tidak mengirimnya --
        // lihat getSPKPerLine_). Kalau belum ditentukan, ditulis terang-terangan
        // supaya jadi dorongan mengisinya, bukan diisi deadline klien diam-diam.
        (d.line
          ? '<div class="sel"><div class="lbl">Target Selesai</div><div class="val">' +
              (d.line.targetSelesai
                ? rjdEscapeHtml_(d.line.targetSelesai)
                : '<span style="color:#8A5D1F">belum ditentukan</span>') + '</div></div>'
          : '<div class="sel"><div class="lbl">Target Kirim</div><div class="val">' + (d.targetTanggalKirim || "-") + '</div></div>') +
        '<div class="sel"><div class="lbl">' + (modePerItem ? "Qty Item Ini" : "Total Qty") + '</div><div class="val">' + totalDitampilkan + ' pcs</div></div>' +
        '<div class="sel"><div class="lbl">No. SO</div><div class="val">' + (d.noSOHasil || "-") + '</div></div>' +
        // @360 (P11): tanggal pesanan PO pindah ke sini dari slot tanggal di kepala, yang kini
        // dipakai waktu cetak. Dipindah, bukan dibuang.
        (d.tanggalCetak && d.tanggalDiajukan
          ? '<div class="sel"><div class="lbl">Tanggal Pesanan</div><div class="val">' +
            rjdEscapeHtml_(d.tanggalDiajukan) + '</div></div>'
          : '') +
      '</div>' +
      itemsHtml +
      // SPK dari PO: sebagian bagian bisa kosong karena artikelnya belum
      // terdaftar di Master Artikel. Diberitahukan terang-terangan -- bukan
      // dibiarkan seolah artikel itu memang tidak punya spesifikasi.
      ((d.artikelBelumDiMaster && d.artikelBelumDiMaster.length)
        ? '<div class="ck-standar" style="border-color:#EBCFA0">' +
            '<div class="ck-standar-lbl">Spesifikasi belum lengkap</div>' +
            '<div class="ck-standar-isi">Artikel berikut belum terdaftar di Master Artikel, ' +
            'jadi komposisi kain, aksesoris, dan size chart-nya belum bisa ditampilkan: ' +
            rjdEscapeHtml_(d.artikelBelumDiMaster.join("; ")) + '.</div>' +
          '</div>'
        : '') +
      // v382 (permintaan Femri 27 Sep 2026): tabel KAIN DARI KLIEN hanya di SPK PRODUKSI (PO penuh, tanpa
      // ?line=) dan Konfirmasi Order. SPK per LINE (Sewing/Cutting -- "seluruh jatah line di PO ini") tidak
      // memuatnya: kepala line tidak menerima kain, dan daftar roll klien di kertasnya cuma memanjangkan
      // dokumen yang dibaca di mesin jahit. d.line adalah penanda mode per-line yang sama dengan kepala
      // dokumen & Target Selesai di atas -- satu penanda, bukan parameter baru.
      (d.line ? '' : ckKainKlienHtml_(d.kainDariKlien)) +
      ckJadwalKirimHtml_(d.jadwalKirim) +
      catatanHtml +
      ckChecklistQCHtml_(d.checklistQC) +
      '<div class="ck-dok-ttd">' +
        '<div class="kolom">Dibuat oleh,<div class="garis"></div><div class="nama-ttd">' + rjdEscapeHtml_(d.dicetakOleh) + '</div></div>' +
        '<div class="kolom">Diterima Produksi,<div class="garis"></div><div class="nama-ttd">(&#183;&#183;&#183;&#183;&#183;&#183;&#183;&#183;&#183;&#183;)</div></div>' +
      '</div>' +
    '</div>';

  return { pilih: pilihHtml, isi: html, judul: "SPK " + nomorSPK + (d.line ? " - " + d.line.namaLine : "") +
    (d.line && d.line.batch ? " - serahan " + d.line.batch.urutan : "") +
    (modePerItem ? " - Item " + (idxAktif + 1) : "") };
}

/**
 * Baca token sesi yang udah ada di browser -- halaman cetak dipakai DUA jenis user:
 * staff (dari Dashboard, key "db_session") & klien (dari Portal Klien, key "lp_session").
 * Semua halaman se-origin www.rjdapparel.id, jadi localStorage-nya dibagi. Token TIDAK
 * dilempar lewat URL (token di query string bocor ke log/history/referrer) -- cukup baca
 * dari localStorage.
 *
 * Urutan cek: db_session DULU, baru lp_session. Alasannya kalau 1 browser kebetulan punya
 * dua-duanya (misal owner login dashboard sekaligus pernah tes portal), token staff yang
 * dipakai -- aksesnya lebih luas, jadi nggak salah kena "tidak punya akses" pas staff buka
 * dokumen milik klien lain.
 *
 * Return null kalau nggak ada / udah expired -> jatuh ke layar login biasa. Buffer 60 detik
 * biar token nggak mati pas di tengah request.
 */
function ckBacaTokenSesi_(){
  const keys = ["db_session", "lp_session"];
  for(let i = 0; i < keys.length; i++){
    try{
      const raw = localStorage.getItem(keys[i]);
      if(!raw) continue;
      const data = JSON.parse(raw);
      if(!data || !data.token) continue;
      if(!data.exp || (data.exp * 1000) <= (Date.now() + 60000)) continue;
      return data.token;
    }catch(e){ /* localStorage rusak -> lanjut ke key berikutnya */ }
  }
  return null;
}

/**
 * Fast-path: kalau user udah punya sesi aktif (staff dari Dashboard / klien dari Portal),
 * langsung muat dokumennya -- lewati layar login. Yang buka link mentah dari URL tanpa
 * sesi (sesuai permintaan) tetap kena layar login seperti biasa.
 *
 * MURNI pintasan UX, bukan bypass keamanan: backend tetap verifikasi idToken DAN ngecek
 * hak akses dokumennya (getInvoiceCetak/getSuratJalanCetak). Token expired/palsu, atau
 * klien yang nyoba buka dokumen milik klien lain, tetap ditolak server.
 */
function ckCobaAutoLogin_(){
  const token = ckBacaTokenSesi_();
  if(!token) return false;
  CK_ID_TOKEN = token;
  CK_AUTO_LOGIN = true;
  ckShow("ck-loading");
  ckFetchData();
  return true;
}

window.onload = function(){
  if(typeof google !== "undefined" && google.accounts){
    google.accounts.id.initialize({
      client_id: CK_OAUTH_CLIENT_ID,
      callback: ckHandleLogin
    });
    google.accounts.id.renderButton(
      document.getElementById("ck-google-signin-btn"),
      { theme: "outline", size: "large", text: "signin_with" }
    );
  }
  // Dijalankan SETELAH tombol Google disiapin, biar tombolnya tetap siap dipakai kalau
  // auto-login gagal / tokennya ditolak server.
  ckCobaAutoLogin_();
};

/**
 * ============================================================
 * PROFORMA INVOICE
 * ============================================================
 * Dokumen TAGIHAN SEMENTARA, terbit saat order jadi PO -- jauh sebelum ada
 * barang yang dikirim. Klien memakainya untuk mencairkan DP atau membuat PO
 * internal. Backend: cetak-proforma.gs.
 *
 * ============================================================
 * KENAPA PUNYA RENDERER SENDIRI, BUKAN MEMAKAI ULANG ckRenderInvoice
 * ============================================================
 * Rencana awal memang memecah ckRenderInvoice jadi satu fungsi bersama.
 * Setelah dibaca ulang, seam-nya ternyata bukan di situ: yang benar-benar
 * sama cuma header, blok pihak, tabel item, rekening, dan tanda tangan --
 * dan kelimanya SUDAH berupa fungsi terpisah yang dipakai ulang di bawah.
 *
 * Yang berbeda justru bagian terpentingnya: kotak ringkasan invoice bercerita
 * tentang PEMBAYARAN YANG SUDAH MASUK (dp, outstanding, status lunas),
 * sementara proforma bercerita tentang PEMBAYARAN YANG DIMINTA (termin, DP,
 * jatuh tempo). Memaksa keduanya ke satu fungsi berarti fungsi itu penuh
 * percabangan `if (proforma)` -- dan fungsi semacam itu selalu berakhir
 * dengan salah satu dokumen rusak diam-diam saat yang lain diperbaiki.
 *
 * BEDA TEGAS DARI INVOICE, dan semuanya disengaja:
 *   - TIDAK ada badge status pembayaran (belum ada apa pun untuk dibayar)
 *   - TIDAK ada baris "Sisa Tagihan" (itu milik invoice)
 *   - ADA masa berlaku, termin, dan DP yang diminta
 *   - ADA watermark + kalimat penyangkal: ini BUKAN invoice final
 */
/**
 * PROFORMA PER SET (12 Des 2026, permintaan Femri "ikutkan portal klien dan proforma"; butuh gs set-tampil.js: item membawa
 * setId/setAnggota + perSize [{size, qty}], payload membawa `set`). Klien membeli per set -- baris anggota set digabung jadi baris
 * "N set x harga per set" dengan aturan yang SAMA dengan cetakan invoice: item dipecah per size lalu masuk ckSetGabung_ (set =
 * TERKECIL antaranggota per warna per size; blok per HARGA SET; kelebihan tetap per potong dan disebut di Catatan set).
 * PRESENTASI SAJA, dan dijaga dua INVARIAN: jumlah pcs (set x anggota + sisa) dan jumlah subtotal harus sama dengan baris aslinya.
 * Kalau tidak sama -- atau item tidak membawa perSize yang menjumlah ke qty & subtotalnya -- kembali null = proforma dicetak
 * seperti biasa. Nilai Order, DP dan termin TIDAK disentuh.
 * Kembali null atau { gab, baris: [item yang tetap per potong], set, pcsSet, pcsLain }.  FUNGSI MURNI.
 */
function ckProformaSet_(d){
  const items = (d && d.items) || [];
  if(!d || !Array.isArray(d.set) || !d.set.length) return null;
  const semu = [], pakai = {};
  items.forEach(function(it, i){
    if(!it || !it.setId || !Array.isArray(it.perSize) || !it.perSize.length) return;
    const h = Number(it.hargaSatuan) || 0;
    let q = 0;
    it.perSize.forEach(function(e){ q += Number(e && e.qty) || 0; });
    if(q !== (Number(it.jumlah) || 0) || Math.abs(q * h - (Number(it.subtotal) || 0)) > 0.5) return;
    pakai[i] = true;
    it.perSize.forEach(function(e){
      const n = Number(e && e.qty) || 0;
      if(n > 0) semu.push({ setId: it.setId, setAnggota: it.setAnggota, warna: it.warna, size: e.size, jumlah: n,
        hargaSatuan: h, subtotal: n * h, _asal: i });
    });
  });
  if(!semu.length) return null;
  const gab = ckSetGabung_(semu, d.set, true);
  if(!gab.blok.length) return null;
  const sisa = {};
  gab.sisa.forEach(function(x){
    const s = sisa[x._asal] || (sisa[x._asal] = { jumlah: 0, subtotal: 0, size: [] });
    s.jumlah += Number(x.jumlah) || 0;
    s.subtotal += Number(x.subtotal) || 0;
    s.size.push(ckSetTeks_(x.size) + " " + (Number(x.jumlah) || 0));
  });
  let set = 0, pcsSet = 0, subSet = 0, pcsLain = 0, subLain = 0, pcsAsli = 0, subAsli = 0;
  gab.blok.forEach(function(b){ set += b.totalSet; pcsSet += b.totalSet * b.jumlahAnggota; subSet += b.totalSub; });
  const baris = [];
  items.forEach(function(it, i){
    pcsAsli += Number(it && it.jumlah) || 0; subAsli += Number(it && it.subtotal) || 0;
    if(!pakai[i]){ baris.push(it); pcsLain += Number(it && it.jumlah) || 0; subLain += Number(it && it.subtotal) || 0; return; }
    const s = sisa[i];
    if(!s || !s.jumlah) return;
    // sisa = seluruh baris -> baris ASLI apa adanya; sebagian -> qty, subtotal & rincian size sisanya saja
    baris.push(s.jumlah === (Number(it.jumlah) || 0) ? it
      : Object.assign({}, it, { jumlah: s.jumlah, subtotal: s.subtotal, rincianSize: s.size.join(" " + String.fromCharCode(183) + " ") }));
    pcsLain += s.jumlah; subLain += s.subtotal;
  });
  if(pcsSet + pcsLain !== pcsAsli || Math.abs(subSet + subLain - subAsli) > 0.5) return null;
  return { gab: gab, baris: baris, set: set, pcsSet: pcsSet, pcsLain: pcsLain };
}

/** Baris tabel proforma untuk satu blok set: satu baris per warna -- "N set", harga per set, subtotal. Komposisi di baris pertama. */
function ckProformaSetBaris_(b){
  return b.baris.map(function(w, j){
    let qw = 0;
    const rinci = b.size.map(function(sz){
      const q = b.sel[w + "||" + sz] || 0;
      qw += q;
      return q ? rjdEscapeHtml_(sz) + ' ' + q : '';
    }).filter(Boolean).join(' &#183; ');
    return '<tr class="ck-pro-set">' +
      '<td>' + rjdEscapeHtml_(b.nama) + (j ? '' : '<div class="ck-set-isi">' + ckSetIsi_(b) + '</div>') +
        '<div class="ck-pro-rincian">' + (w && w !== "-" ? '<b>' + rjdEscapeHtml_(w) + '</b> &#8212; ' : '') + rinci + '</div></td>' +
      '<td class="num">' + qw + ' set</td>' +
      '<td class="num">' + formatRupiah(b.harga) + ' / set</td>' +
      '<td class="num">' + formatRupiah(b.sub[w] || 0) + '</td>' +
    '</tr>';
  }).join("");
}

function ckRenderProforma(d){
  const t = d.termin || {};

  const barisBiasa = function(it){
    // Rincian size ditaruh sebagai baris kecil di bawah deskripsi, BUKAN kolom
    // sendiri. Bagian keuangan klien membaca dokumen ini untuk menyetujui
    // nominal, bukan memeriksa kurva ukuran -- tapi menghilangkannya sama
    // sekali membuat qty tidak bisa diverifikasi.
    // BUG yang diperbaiki: sebelumnya "&#183;" disisipkan DULU lalu seluruh
    // gabungannya di-escape -- "&" berubah jadi "&amp;" dan entitasnya tampil
    // mentah di dokumen: "Sand &#183; S 28". Escape harus per BAGIAN, lalu
    // digabung dengan entitasnya.
    //
    // Warna dipisahkan dari rincian size, bukan disambung sejajar. Format lama
    // "Sand · S 28 · M 81" membuat warna terbaca setara dengan size -- dan
    // begitu warnanya lebih dari satu, tidak jelas angka mana milik warna mana.
    const warnaTeks = (it.warna && it.warna !== "-") ? rjdEscapeHtml_(it.warna) : "";
    const sizeTeks = (it.rincianSize && it.rincianSize !== "-")
      ? rjdEscapeHtml_(it.rincianSize) : "";
    const sub = warnaTeks
      ? ('<b>' + warnaTeks + '</b>' + (sizeTeks ? ' &#8212; ' + sizeTeks : ''))
      : sizeTeks;
    return '<tr>' +
      '<td>' + rjdEscapeHtml_(it.deskripsi) +
        (sub ? '<div class="ck-pro-rincian">' + sub + '</div>' : '') + '</td>' +
      '<td class="num">' + it.jumlah + '</td>' +
      '<td class="num">' + formatRupiah(it.hargaSatuan) + '</td>' +
      '<td class="num">' + formatRupiah(it.subtotal) + '</td>' +
    '</tr>';
  };
  // 12 Des 2026: PO ber-set -> baris set di atas, sisanya (bukan anggota / tanpa pasangan) tetap per potong. pset null = cetakan lama.
  const pset = ckProformaSet_(d);
  const barisItem = pset ? pset.gab.blok.map(ckProformaSetBaris_).join("") + pset.baris.map(barisBiasa).join("")
    : d.items.map(barisBiasa).join("");

  // ---------- Kotak ringkasan ----------
  const ringkasan = [];
  ringkasan.push('<div class="ck-dok-ringkasan-row"><span>Total Qty</span><span>' +
    (pset ? pset.set + ' set' + (pset.pcsLain ? ' + ' + pset.pcsLain + ' pcs' : '') + ' (' + d.jumlah + ' pcs)' : d.jumlah + ' pcs') + '</span></div>');
  ringkasan.push('<div class="ck-dok-ringkasan-row"><span>Subtotal</span><span>' + formatRupiah(d.subtotal) + '</span></div>');
  ringkasan.push('<div class="ck-dok-ringkasan-row total"><span>Nilai Order</span><span>' + formatRupiah(d.totalTagihan) + '</span></div>');
  if(t.nilaiDP > 0){
    ringkasan.push('<div class="ck-dok-ringkasan-row dp"><span>DP Dibayar Sekarang' +
      (t.persenDPTampil ? ' (' + t.persenDPTampil + '%)' : '') +
      '</span><span>' + formatRupiah(t.nilaiDP) + '</span></div>');
    ringkasan.push('<div class="ck-dok-ringkasan-row"><span>Sisa (dibayar kemudian)</span><span>' +
      formatRupiah(t.sisaSetelahDP) + '</span></div>');
  }

  // ---------- Blok termin ----------
  // Ditaruh MENONJOL, bukan di catatan kaki: inilah alasan dokumen ini ada.
  // Klien membukanya untuk menjawab satu pertanyaan -- "berapa yang harus
  // saya transfer, dan kapan".
  const jatuhTempo = t.jatuhTempoDP ? ckTanggalPendek_(t.jatuhTempoDP) : "";
  const terminHtml =
    '<div class="ck-pro-termin">' +
      '<div class="ck-pro-termin-lbl">Syarat Pembayaran</div>' +
      '<div class="ck-pro-termin-nama">' + rjdEscapeHtml_(t.nama || "-") + '</div>' +
      (t.teks ? '<div class="ck-pro-termin-teks">' + rjdEscapeHtml_(t.teks) + '</div>' : '') +
      '<div class="ck-pro-termin-grid">' +
        (t.nilaiDP > 0
          ? '<div><span>DP yang diminta</span><b>' + formatRupiah(t.nilaiDP) + '</b></div>'
          : '') +
        (jatuhTempo
          ? '<div><span>Jatuh tempo DP</span><b>' + rjdEscapeHtml_(jatuhTempo) + '</b></div>'
          : '') +
        (d.estimasiKirim
          ? '<div><span>Estimasi kirim</span><b>' + rjdEscapeHtml_(d.estimasiKirim) + '</b></div>'
          : '') +
      '</div>' +
    '</div>';

  // ---------- Peringatan ----------
  // Tiga keadaan yang HARUS terlihat, bukan didiamkan. Ketiganya memakai gaya
  // yang sama supaya mata menangkapnya sebagai satu jenis informasi: "ada yang
  // perlu Anda ketahui sebelum membayar".
  const peringatan = [];
  if(d.nilaiBerubah){
    peringatan.push('<div class="ck-pro-warn"><b>Nilai order berubah sejak proforma ini diterbitkan.</b> ' +
      'Saat terbit: ' + formatRupiah(d.nilaiSaatTerbit) + ' &#183; sekarang: ' + formatRupiah(d.nilaiSekarang) + '. ' +
      'Mohon konfirmasi ke RJD Apparel sebelum melakukan pembayaran.</div>');
  }
  if(d.kedaluwarsa){
    peringatan.push('<div class="ck-pro-warn"><b>Masa berlaku proforma ini sudah lewat</b> (' +
      rjdEscapeHtml_(d.berlakuSampai) + '). Harga perlu dikonfirmasi ulang sebelum order diproses.</div>');
  }
  if(d.catatan){
    peringatan.push('<div class="ck-dok-catatan"><b>Catatan:</b><div class="isi">' +
      rjdEscapeHtml_(d.catatan) + '</div></div>');
  }

  const html =
    '<div class="ck-dok ck-pro">' +
      '<div class="ck-pro-wm">PROFORMA</div>' +
      ckHeaderHtml("PROFORMA INVOICE", rjdEscapeHtml_(d.idProforma) +
        (d.versi > 1 ? ' <span class="ck-pro-versi">revisi ' + d.versi + '</span>' : ''), d.tanggal) +
      ckPihakHtml(d, "Referensi Order",
        "Kode Order: " + rjdEscapeHtml_(d.kodeOrder) +
        '<br/>Produk: ' + rjdEscapeHtml_(d.namaProduk || "-") +
        '<br/>Berlaku sampai: <b>' + rjdEscapeHtml_(d.berlakuSampai || "-") + '</b>') +
      // @PF-26: pembungkus penggulir .ck-sj-gulir (lihat simpro-cetak.css) -- tanpa itu angka terbelah di HP, dan
      // rincian 10 size memeras kolom Qty bahkan di desktop & kertas A4.
      '<div class="ck-sj-gulir ck-gulir-lepas"><table class="ck-dok-tabel"><thead><tr>' +
        '<th>Deskripsi</th><th class="num">Qty</th><th class="num">Harga Satuan</th><th class="num">Subtotal</th>' +
      '</tr></thead><tbody>' + barisItem + '</tbody></table></div>' +
      ((pset && pset.gab.catatan.length) || d.setGalat ? ckSetCatatanHtml_(pset ? pset.gab : { catatan: [] }, d.setGalat) : '') +
      '<div class="ck-dok-ringkasan">' +
        // Rekening SELALU tampil di proforma -- sama seperti Konfirmasi Order,
        // beda dari invoice. Dokumen ini justru diterbitkan UNTUK meminta DP;
        // klien butuh nomor rekening tepat saat membacanya.
        ckRekeningHtml_() +
        '<div class="ck-dok-ringkasan-box">' + ringkasan.join("") + '</div>' +
      '</div>' +
      terminHtml +
      peringatan.join("") +
      // Penyangkal WAJIB, dan sengaja tidak dibuat samar. Tanpa kalimat ini
      // sebuah dokumen bernomor & bernilai bisa diperlakukan sebagai faktur
      // final oleh bagian keuangan klien -- lalu dibukukan dua kali ketika
      // invoice yang sesungguhnya menyusul saat pengiriman.
      '<div class="ck-pro-disclaimer">' +
        'Dokumen ini adalah <b>proforma invoice</b> dan <b>bukan</b> invoice/faktur final. ' +
        'Invoice resmi diterbitkan bersamaan dengan pengiriman barang, dan nilainya ' +
        'menyesuaikan jumlah yang benar-benar dikirim. Potongan pajak (PPh), bila ada, ' +
        'diperhitungkan pada invoice final.' +
      '</div>' +
      '<div class="ck-dok-ttd">' +
        '<div class="kolom">Hormat kami,<div class="garis"></div><div class="nama-ttd">RJD Apparel</div></div>' +
        // "Disetujui oleh", BUKAN "Diterima oleh": belum ada barang yang
        // diterima. Yang diminta di titik ini adalah persetujuan atas nilai
        // dan syarat pembayarannya.
        '<div class="kolom">Disetujui oleh,<div class="garis"></div><div class="nama-ttd">' +
          rjdEscapeHtml_(d.klien.nama) + '</div></div>' +
      '</div>' +
    '</div>';

  document.getElementById("ck-isi").innerHTML = html;
  document.title = "Proforma " + d.idProforma + " -- RJD Apparel";
}

/**
 * Tanggal dari backend jadi "12 Agu 2026".
 *
 * Backend mengirim jatuh tempo sebagai nilai tanggal mentah (bukan hasil
 * formatTanggal), karena angka itu juga dipakai untuk perbandingan di sisi
 * server. Kalau nilainya ternyata sudah berupa teks -- misalnya dari baris
 * lama yang tersimpan sebagai string -- dikembalikan apa adanya, bukan
 * dipaksa jadi "Invalid Date".
 */
function ckTanggalPendek_(nilai){
  if(!nilai) return "";
  const d = new Date(nilai);
  if(isNaN(d.getTime())) return String(nilai);
  const bulan = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
  return d.getDate() + " " + bulan[d.getMonth()] + " " + d.getFullYear();
}

/* ============================================================
 * DOKUMEN PACKING (SPEC-PACKING §10 rilis 2B, 11 Nov 2026; butuh gs >= @450 getPackingCetak)
 * ============================================================
 * Satu jenis cetak (?jenis=packing&id=<ID Packing>) untuk lima dokumen, dipilih lewat ?dok= atau sakelar di layar (tanpa memuat ulang):
 *   list          Packing List (A4)         kepala kiriman, baris per RENTANG plastik, rekap per item·size x status, rekap set, tanda tangan
 *   labelplastik  Label plastik (8 per A4)  kode T1-P041 + order, style, warna·size, qty, status, packer/pemeriksa; set = "Set X · style"
 *   labelkarung   Label karung (2 per A4)   kode T1-K06/09, order, TUJUAN, no. SJ, isi per rentang, set + peringatan, berat, tanggal
 *   slip          Slip isi karung (4 per A4) rincian satu karung, untuk dimasukkan ke dalam karung
 *   terima        Tanda Terima (A4)         baris per karung (plastik, pcs, set, berat, kondisi & paraf diisi tangan), tanda tangan
 * Kode untuk manusia (T1-P041, T1-K06/09) selalu bersama no. order; ID Plastik/Karung tercetak kecil untuk penelusuran data.
 * Rentang = plastik berurutan dengan karung, item, status, qty, DAN set yang sama -- aturan yang sama dengan layar (spKmsRentang_).
 * Lembar label berukuran mm dan cukup kecil untuk margin halaman bawaan browser (10 mm) maupun halaman bernama kmslabel (8 mm):
 * 8/A4 = 2 x 4 sel 95 x 68 mm, 4/A4 = 2 x 2 sel 95 x 136 mm, 2/A4 = 1 x 2 sel 190 x 136 mm. Satu lembar = satu halaman kertas
 * (jalan147 menghitung halaman PDF-nya). Packing yang belum Ditutup dicetak bertanda DRAFT -- isinya masih bisa berubah.
 */
const CK_PK_DOKUMEN = [["list", "Packing List"], ["labelplastik", "Label plastik"], ["labelkarung", "Label karung"], ["slip", "Slip isi karung"], ["terima", "Tanda Terima"]];
let CK_PK_DOK = (function(){ const v = ckGetQueryParam("dok"); return CK_PK_DOKUMEN.some(function(x){ return x[0] === v; }) ? v : "list"; })();
let CK_PK_DATA = null;
let CK_PK_RENTANG_NO = { dari: parseInt(ckGetQueryParam("dari"), 10) || 0, sampai: parseInt(ckGetQueryParam("sampai"), 10) || 0 };

function ckPkPilih(dok){
  if (!CK_PK_DOKUMEN.some(function(x){ return x[0] === dok; })) return;
  CK_PK_DOK = dok;
  try { const u = new URL(window.location.href); u.searchParams.set("dok", dok); history.replaceState(null, "", u.toString()); } catch (e) { /* alamat tetap */ }
  if (CK_PK_DATA) ckRenderPacking(CK_PK_DATA);
}
function ckPkSaringNomor(){
  const a = parseInt((document.getElementById("ck-pk-dari") || {}).value, 10), b = parseInt((document.getElementById("ck-pk-sampai") || {}).value, 10);
  CK_PK_RENTANG_NO = { dari: a > 0 ? a : 0, sampai: b > 0 ? b : 0 };
  if (CK_PK_DATA) ckRenderPacking(CK_PK_DATA);
}
function ckPkPilihHtml_(){
  return '<div class="ck-spk-pilih ck-no-print ck-pk-pilih"><span class="lbl">Dokumen</span>' + CK_PK_DOKUMEN.map(function(x){
    return '<button type="button" class="' + (CK_PK_DOK === x[0] ? "aktif" : "") + '" data-dok="' + x[0] + '" onclick="ckPkPilih(\'' + x[0] + '\')">' + x[1] + '</button>'; }).join("") + '</div>';
}
function ckPkT_(d){ return "T" + (d.packing.kirimanKe || "?"); }
function ckPkNoP_(n){ return "P" + String(n).padStart(3, "0"); }
function ckPkKarungAktif_(d){ return (d.karung || []).filter(function(k){ return k.status !== "Batal"; }); }
function ckPkKodeKarung_(d, k){ return ckPkT_(d) + "-K" + String(k.no).padStart(2, "0") + "/" + String(ckPkKarungAktif_(d).length).padStart(2, "0"); }
function ckPkItem_(x){ return [x.style || x.artikel, x.warna, x.size].filter(Boolean).join(" · "); }
function ckPkNamaSet_(d, id){
  const s = (((d.set || {}).info) || []).filter(function(x){ return x.id === id; })[0];
  return s && s.nama ? s.nama : id + " (tidak dikenal)";
}
function ckPkKg_(v){ return String(Math.round((Number(v) || 0) * 100) / 100).replace(".", ","); }
function ckPkSelesai_(d){ return ["Ditutup", "Terbit", "Diterima"].indexOf(d.packing.status) !== -1; }
/** Plastik AKTIF berurutan dengan karung, item, status, qty, dan set yang sama = satu rentang.
 *  1G: per PLASTIK (rjdKmsUnitPlastik_) -- plastik gabung satu nomor, qty = SET, pcs = jumlah baris isinya (r.pcs = n x qty untuk yang lain). */
function ckPkRentang_(plastik){
  const hasil = [];
  rjdKmsUnitPlastik_(plastik).filter(function(x){ return x.status === "Aktif"; }).forEach(function(x){
    const r = hasil[hasil.length - 1], pcs = x.gabung ? x.pcs : x.qty;
    if (r && r.akhir === x.no - 1 && r.idDetailOrder === x.idDetailOrder && r.statusBarang === x.statusBarang && r.qty === x.qty && r.idKarung === x.idKarung && r.idSetPO === (x.idSetPO || "") &&
        r.gabung === !!x.gabung && r.kunciIsi === (x.kunciIsi || "")) {
      r.akhir = x.no; r.n++; r.pcs += pcs; return; }
    hasil.push({ awal: x.no, akhir: x.no, n: 1, idDetailOrder: x.idDetailOrder, item: x.gabung ? rjdKmsWarnaSizeGabung_(x) : ckPkItem_(x), style: x.style || x.artikel, statusBarang: x.statusBarang,
      qty: x.qty, idKarung: x.idKarung, idSetPO: x.idSetPO || "", gabung: !!x.gabung, kunciIsi: x.kunciIsi || "", pcs: pcs,
      gaya: x.gabung ? x.anggota.map(function(a){ return a.style || a.artikel; }) : null });
  });
  return hasil;
}
function ckPkNomor_(r){ return ckPkNoP_(r.awal) + (r.akhir > r.awal ? "–" + ckPkNoP_(r.akhir) : ""); }
function ckPkIsiTeks_(r){ return (r.n > 1 ? r.n + " × " + r.qty : "1 × " + r.qty) + (r.gabung ? " set" : ""); }
/** Sel item satu rentang: plastik gabung = nama set · warna·size + anggotanya (1G); selain itu item apa adanya. */
function ckPkItemRentang_(d, r, sub){
  const esc = rjdEscapeHtml_;
  if (!r.gabung) return esc(r.item);
  return '<b>' + esc(ckPkNamaSet_(d, r.idSetPO)) + '</b> &#183; ' + esc(r.item) + (sub ? '<div class="ck-pk-kecil">satu plastik: ' + esc(r.gaya.join(" + ")) + '</div>'
    : ' <span class="ck-pk-kecil">(' + esc(r.gaya.join(" + ")) + ')</span>');
}
/** Satu kelompok set dari server: "Set X · M: 72 set (144 pcs)", tidak seimbang menyebut qty tiap anggota (§5.6 aturan 3-4). */
function ckPkSetBaris_(d, r){
  const esc = rjdEscapeHtml_;
  return '<div class="ck-pk-set' + (r.seimbang ? '' : ' ck-pk-set-awas') + '"><b>' + esc(r.nama || ckPkNamaSet_(d, r.idSet)) + '</b>' +
    (r.warna || r.size ? ' · ' + esc([r.warna, r.size].filter(Boolean).join(" ")) : '') + ': <b>' + r.jumlahSet + ' set</b> (' + r.pcs + ' pcs)' +
    (r.seimbang ? '' : ' &#8212; TIDAK SEIMBANG: ' + r.anggota.map(function(a){ return esc(a.style) + ' ' + a.qty + (a.bukanAnggota ? ' (bukan anggota)' : ''); }).join(", ")) + '</div>';
}
function ckPkDraftHtml_(d){
  return ckPkSelesai_(d) ? '' : '<div class="ck-pk-draft">DRAFT &#8212; packing ' + rjdEscapeHtml_(d.packing.status) + ', belum ditutup. Isinya masih bisa berubah.</div>';
}
/* Dokumen LABEL: kotak DRAFT hanya di LAYAR. Di kertas ia blok sendiri di atas lembar label 272 mm yang tidak muat lagi di halaman yang
 * sama -- halaman pertama berisi kotak DRAFT saja dan setiap lembar bergeser satu halaman (jalan147 H: 15 label = 3 halaman, bukan 2).
 * Tanda DRAFT di kertas ditempel di tiap label / karung / slip. */
function ckPkDraftLayar_(d){ const h = ckPkDraftHtml_(d); return h ? '<div class="ck-no-print">' + h + '</div>' : ''; }
function ckPkTandaDraft_(d){ return ckPkSelesai_(d) ? '' : '<b class="ck-pk-tanda-draft">DRAFT</b> '; }
function ckPkKlien_(d){
  const k = d.klien || {};
  return { klien: { nama: k.nama || "(tujuan tidak terbaca)", alamat: k.alamat || "", kontakPerson: k.kontakPerson || "", telepon: k.telepon || "" } };
}
/** Rentang plastik satu karung, dikelompokkan per item (urutan nomor). */
function ckPkIsiKarungHtml_(d, k){
  const esc = rjdEscapeHtml_;
  const rt = ckPkRentang_((d.plastik || []).filter(function(x){ return x.idKarung === k.idKarung; }));
  if (!rt.length) return '<div class="ck-pk-kecil">(karung kosong)</div>';
  return '<table class="ck-pk-isi"><tbody>' + rt.map(function(r){
    return '<tr><td class="ck-pk-mono">' + ckPkNomor_(r) + '</td><td>' + ckPkItemRentang_(d, r, false) + (r.statusBarang !== "Normal" ? ' <b class="ck-pk-status">' + esc(r.statusBarang) + '</b>' : '') +
      '</td><td class="num">' + ckPkIsiTeks_(r) + ' = <b>' + r.pcs + '</b></td></tr>'; }).join("") + '</tbody></table>';
}
function ckPkSetKarungHtml_(d, k){ return (k.set || []).length ? '<div class="ck-pk-setwrap">' + k.set.map(function(r){ return ckPkSetBaris_(d, r); }).join("") + '</div>' : ''; }

/* ---------- Packing List ---------- */
function ckPkListHtml_(d){
  const esc = rjdEscapeHtml_, pk = d.packing, kodeK = {};
  (d.karung || []).forEach(function(k){ kodeK[k.idKarung] = ckPkKodeKarung_(d, k); });
  const rt = ckPkRentang_(d.plastik);
  const baris = rt.map(function(r){
    return '<tr><td class="ck-pk-mono">' + (r.idKarung ? esc(kodeK[r.idKarung] || r.idKarung) : '<span class="ck-pk-merah">belum berkarung</span>') + '</td>' +
      '<td class="ck-pk-mono">' + ckPkNomor_(r) + '</td><td>' + ckPkItemRentang_(d, r, true) + (r.idSetPO && !r.gabung ? '<div class="ck-pk-kecil">set ' + esc(ckPkNamaSet_(d, r.idSetPO)) + '</div>' : '') + '</td>' +
      '<td>' + esc(r.statusBarang) + '</td><td class="num">' + ckPkIsiTeks_(r) + '</td><td class="num"><b>' + r.pcs + '</b></td></tr>'; }).join("");
  // rekap per item·size x status barang (plastik aktif)
  const baku = ["Normal", "Noda", "Tanpa Label"], ada = [], rek = {}, urut = [], kol = {};
  (d.plastik || []).filter(function(x){ return x.status === "Aktif"; }).forEach(function(x){
    const s = x.statusBarang || "Normal", it = ckPkItem_(x);
    if (ada.indexOf(s) === -1) ada.push(s);
    if (!rek[it]) { rek[it] = {}; urut.push(it); }
    rek[it][s] = (rek[it][s] || 0) + x.qty; kol[s] = (kol[s] || 0) + x.qty;
  });
  const st = baku.filter(function(s){ return ada.indexOf(s) !== -1; }).concat(ada.filter(function(s){ return baku.indexOf(s) === -1; }));
  const jml = function(o){ return st.reduce(function(a, s){ return a + (o[s] || 0); }, 0); };
  const rekap = urut.length ? '<h3 class="ck-pk-h3">Rekap per item, warna &amp; size</h3><div class="ck-pk-gulir"><table class="ck-dok-tabel ck-pk-rekap"><thead><tr><th>Item &#183; warna &#183; size</th>' +
    st.map(function(s){ return '<th class="num">' + esc(s) + '</th>'; }).join("") + '<th class="num">Total</th></tr></thead><tbody>' +
    urut.map(function(it){ return '<tr><td>' + esc(it) + '</td>' + st.map(function(s){ return '<td class="num">' + (rek[it][s] || '&#8211;') + '</td>'; }).join("") + '<td class="num"><b>' + jml(rek[it]) + '</b></td></tr>'; }).join("") +
    '<tr class="ck-pk-total"><td><b>Total</b></td>' + st.map(function(s){ return '<td class="num"><b>' + kol[s] + '</b></td>'; }).join("") + '<td class="num"><b>' + jml(kol) + '</b></td></tr></tbody></table></div>' : '';
  const ring = ((d.set || {}).ringkasan) || [];
  const rekapSet = ring.length ? '<h3 class="ck-pk-h3">Rekap set</h3><div class="ck-pk-kecil">Set lengkap = qty anggota terkecil. Pcs tetap satuan surat jalan &amp; invoice.</div>' +
    ring.map(function(r){ return ckPkSetBaris_(d, r); }).join("") : '';
  const awas = (((d.set || {}).peringatan) || []).length ? '<div class="ck-pk-awas"><b>Karung tidak seimbang:</b> ' + d.set.peringatan.map(function(x){ return esc(x); }).join("; ") + '</div>' : '';
  return '<div class="ck-dok ck-pk-dok">' +
    ckHeaderHtml("PACKING LIST", esc(pk.idPacking) + " &#183; " + ckPkT_(d), esc(d.dicetakPada || "")) +
    ckPihakHtml(ckPkKlien_(d), "Detail Kiriman", "Kode Order: " + esc(d.kodeOrder) + "<br/>Produk: " + esc(d.namaProduk) + "<br/>Kiriman ke-" + (pk.kirimanKe || "?") +
      "<br/>Surat jalan: " + (pk.idPengiriman ? esc(pk.idPengiriman) : "belum terbit") + "<br/>Status packing: " + esc(pk.status)) +
    ckPkDraftHtml_(d) + (d.klienGalat ? '<div class="ck-pk-awas">' + esc(d.klienGalat) + '</div>' : '') +
    '<div class="ck-pk-ringkas"><b>' + pk.plastik + '</b> plastik &#183; <b>' + ckPkKarungAktif_(d).length + '</b> karung &#183; <b>' + pk.pcs + ' pcs</b>' +
      (pk.beratKg ? ' &#183; ' + ckPkKg_(pk.beratKg) + ' kg' : '') + (pk.plastikTanpaKarung ? ' &#183; <span class="ck-pk-merah">' + pk.plastikTanpaKarung + ' plastik belum berkarung</span>' : '') + '</div>' +
    awas +
    '<div class="ck-pk-gulir"><table class="ck-dok-tabel ck-pk-tabel"><thead><tr><th>Karung</th><th>Plastik</th><th>Item &#183; warna &#183; size</th><th>Status</th><th class="num">Isi</th><th class="num">Pcs</th></tr></thead>' +
      '<tbody>' + (baris || '<tr><td colspan="6">Belum ada plastik.</td></tr>') + '</tbody></table></div>' +
    rekap + rekapSet +
    '<div class="ck-dok-ttd ck-pk-ttd3">' +
      '<div class="kolom">Dipacking oleh,<div class="garis"></div><div class="nama-ttd">RJD Apparel</div></div>' +
      '<div class="kolom">Diperiksa oleh,<div class="garis"></div><div class="nama-ttd">' + (pk.diperiksaOleh ? esc(pk.diperiksaOleh) : '&#160;') + '</div></div>' +
      '<div class="kolom">Diterima oleh,<div class="garis"></div><div class="nama-ttd">' + esc(ckPkKlien_(d).klien.nama) + '</div></div>' +
    '</div></div>';
}

/* ---------- lembar label (8 / 4 / 2 per A4) ---------- */
function ckPkLembar_(sel, perLembar, kelas){
  const lembar = [];
  for (let i = 0; i < sel.length; i += perLembar) lembar.push('<div class="ck-pk-lembar ' + kelas + '">' + sel.slice(i, i + perLembar).join("") + '</div>');
  return lembar.length ? '<div class="ck-pk-gulir ck-pk-lembar-wrap">' + lembar.join("") + '</div>' : '<p class="ck-pk-kecil">Tidak ada yang dicetak.</p>';
}
function ckPkLabelPlastikHtml_(d){
  const esc = rjdEscapeHtml_, t = ckPkT_(d), R = CK_PK_RENTANG_NO;
  const pl = rjdKmsUnitPlastik_(d.plastik).filter(function(x){ return x.status === "Aktif" && (!R.dari || x.no >= R.dari) && (!R.sampai || x.no <= R.sampai); });   // 1G: satu label per PLASTIK
  const sel = pl.map(function(x){
    if (x.gabung) return ckPkLabelGabungHtml_(d, x, t);
    return '<div class="ck-pk-lbl">' +
      '<div class="ck-pk-lbl-atas"><span class="ck-pk-kode">' + t + '-' + ckPkNoP_(x.no) + '</span><span class="ck-pk-order">' + ckPkTandaDraft_(d) + esc(d.kodeOrder) + '</span></div>' +
      (x.idSetPO ? '<div class="ck-pk-lbl-set">' + esc(ckPkNamaSet_(d, x.idSetPO)) + ' &#183; ' + esc(x.style || x.artikel) + '</div>' : '<div class="ck-pk-lbl-item">' + esc(x.style || x.artikel) + '</div>') +
      '<div class="ck-pk-lbl-wz">' + esc(x.warna || '') + (x.warna ? ' &#183; ' : '') + '<b>' + esc(x.size || '') + '</b></div>' +
      '<div class="ck-pk-lbl-qty"><b>' + x.qty + '</b> pcs' + (x.statusBarang !== "Normal" ? ' <span class="ck-pk-status">' + esc(x.statusBarang) + '</span>' : '') + '</div>' +
      '<div class="ck-pk-lbl-bawah">Packer: ' + esc(x.packer || '-') + ' &#183; Periksa: ' + esc(x.pemeriksa || '-') + '<br/>' + esc(x.idPlastik) + '</div>' +
    '</div>'; });
  return '<div class="ck-no-print ck-pk-saring">Nomor plastik <input id="ck-pk-dari" type="text" inputmode="numeric" value="' + (R.dari || '') + '" placeholder="dari"/> sampai ' +
      '<input id="ck-pk-sampai" type="text" inputmode="numeric" value="' + (R.sampai || '') + '" placeholder="sampai"/> <button type="button" onclick="ckPkSaringNomor()">Terapkan</button>' +
      ' <span class="ck-pk-kecil">' + pl.length + ' label, ' + Math.ceil(pl.length / 8) + ' lembar A4</span></div>' +
    ckPkDraftLayar_(d) + ckPkLembar_(sel, 8, "l8");
}
/** 1G (K26): label plastik GABUNG -- nama set, warna·size (sekali bila semua anggota sama), jumlah set + total pcs, qty tiap anggota. */
function ckPkLabelGabungHtml_(d, x, t){
  const esc = rjdEscapeHtml_, sama = x.anggota.every(function(a){ return a.warna === x.warna && a.size === x.size; });
  return '<div class="ck-pk-lbl ck-pk-lbl-gabung">' +
    '<div class="ck-pk-lbl-atas"><span class="ck-pk-kode">' + t + '-' + ckPkNoP_(x.no) + '</span><span class="ck-pk-order">' + ckPkTandaDraft_(d) + esc(d.kodeOrder) + '</span></div>' +
    '<div class="ck-pk-lbl-set">' + esc(ckPkNamaSet_(d, x.idSetPO)) + ' &#183; satu plastik</div>' +
    (sama ? '<div class="ck-pk-lbl-wz">' + esc(x.warna || '') + (x.warna ? ' &#183; ' : '') + '<b>' + esc(x.size || '') + '</b></div>' : '') +
    '<div class="ck-pk-lbl-qty"><b>' + x.qty + '</b> set &#183; ' + x.pcs + ' pcs' + (x.statusBarang !== "Normal" ? ' <span class="ck-pk-status">' + esc(x.statusBarang) + '</span>' : '') + '</div>' +
    '<div class="ck-pk-lbl-anggota">' + x.anggota.map(function(a){ return '<div>' + esc(a.style || a.artikel) + (sama ? '' : ' &#183; ' + esc([a.warna, a.size].filter(Boolean).join(" "))) + ' <b>' + a.qty + '</b></div>'; }).join("") + '</div>' +
    '<div class="ck-pk-lbl-bawah">Packer: ' + esc(x.packer || '-') + ' &#183; Periksa: ' + esc(x.pemeriksa || '-') + '<br/>' + esc(x.idPlastik) + '</div>' +
  '</div>';
}
function ckPkLabelKarungHtml_(d){
  const esc = rjdEscapeHtml_, k0 = ckPkKlien_(d).klien, sj = d.packing.idPengiriman;
  const sel = ckPkKarungAktif_(d).map(function(k){
    return '<div class="ck-pk-krl">' +
      '<div class="ck-pk-lbl-atas"><span class="ck-pk-kode ck-pk-kode-besar">' + ckPkKodeKarung_(d, k) + '</span><span class="ck-pk-order">' + ckPkTandaDraft_(d) + esc(d.kodeOrder) + '<br/>' + esc(d.namaProduk) + '</span></div>' +
      '<div class="ck-pk-krl-tujuan"><span class="ck-pk-lbl-k">Tujuan</span><b>' + esc(k0.nama) + '</b>' + (k0.alamat ? '<br/>' + esc(k0.alamat) : '') +
        (k0.kontakPerson || k0.telepon ? '<br/>' + esc([k0.kontakPerson, k0.telepon].filter(Boolean).join(" · ")) : '') + '</div>' +
      '<div class="ck-pk-krl-meta">No. SJ: <b>' + (sj ? esc(sj) : '____________') + '</b> &#183; Tanggal: ' + esc(d.dicetakPada || '') +
        ' &#183; Berat: <b>' + (k.status === "Tertutup" && k.beratKg ? ckPkKg_(k.beratKg) + ' kg' : '______ kg') + '</b>' +
        (k.status !== "Tertutup" ? ' &#183; <span class="ck-pk-merah">KARUNG BELUM DITUTUP</span>' : '') + '</div>' +
      ckPkSetKarungHtml_(d, k) + ckPkIsiKarungHtml_(d, k) +
      '<div class="ck-pk-krl-total"><b>' + k.plastik + '</b> plastik &#183; <b>' + k.pcs + ' pcs</b> &#183; <span class="ck-pk-kecil">' + esc(k.idKarung) + '</span></div>' +
    '</div>'; });
  return ckPkDraftLayar_(d) + ckPkLembar_(sel, 2, "l2");
}
function ckPkSlipHtml_(d){
  const esc = rjdEscapeHtml_;
  const sel = ckPkKarungAktif_(d).map(function(k){
    return '<div class="ck-pk-krl ck-pk-slip">' +
      '<div class="ck-pk-lbl-atas"><span class="ck-pk-kode">' + ckPkKodeKarung_(d, k) + '</span><span class="ck-pk-order">' + ckPkTandaDraft_(d) + esc(d.kodeOrder) + '</span></div>' +
      '<div class="ck-pk-kecil">Slip isi karung &#8212; simpan di dalam karung</div>' +
      ckPkSetKarungHtml_(d, k) + ckPkIsiKarungHtml_(d, k) +
      '<div class="ck-pk-krl-total"><b>' + k.plastik + '</b> plastik &#183; <b>' + k.pcs + ' pcs</b></div>' +
    '</div>'; });
  return ckPkDraftLayar_(d) + ckPkLembar_(sel, 4, "l4");
}
function ckPkTerimaHtml_(d){
  const esc = rjdEscapeHtml_, pk = d.packing, kr = ckPkKarungAktif_(d);
  const adaSet = kr.some(function(k){ return (k.set || []).length; });
  const setTeks = function(k){ return (k.set || []).map(function(r){ return esc(r.nama || ckPkNamaSet_(d, r.idSet)) + ' ' + esc(r.size || '') + ': ' + r.jumlahSet + ' set'; }).join("<br/>"); };
  const tot = kr.reduce(function(a, k){ a.pl += k.plastik; a.pcs += k.pcs; a.kg += Number(k.beratKg) || 0; return a; }, { pl: 0, pcs: 0, kg: 0 });
  return '<div class="ck-dok ck-pk-dok">' +
    ckHeaderHtml("TANDA TERIMA BARANG", esc(pk.idPacking) + " &#183; " + ckPkT_(d), esc(d.dicetakPada || "")) +
    ckPihakHtml(ckPkKlien_(d), "Detail Kiriman", "Kode Order: " + esc(d.kodeOrder) + "<br/>Produk: " + esc(d.namaProduk) + "<br/>Kiriman ke-" + (pk.kirimanKe || "?") +
      "<br/>Surat jalan: " + (pk.idPengiriman ? esc(pk.idPengiriman) : "belum terbit")) +
    ckPkDraftHtml_(d) +
    '<div class="ck-pk-gulir"><table class="ck-dok-tabel ck-pk-tabel ck-pk-terima"><thead><tr><th>Karung</th><th class="num">Plastik</th><th class="num">Pcs</th>' + (adaSet ? '<th>Set</th>' : '') +
      '<th class="num">Berat</th><th>Kondisi</th><th>Paraf</th></tr></thead><tbody>' +
      kr.map(function(k){ return '<tr><td class="ck-pk-mono">' + ckPkKodeKarung_(d, k) + '</td><td class="num">' + k.plastik + '</td><td class="num">' + k.pcs + '</td>' +
        (adaSet ? '<td>' + setTeks(k) + '</td>' : '') + '<td class="num">' + (k.beratKg ? ckPkKg_(k.beratKg) + ' kg' : '') + '</td><td class="ck-pk-isian"></td><td class="ck-pk-isian"></td></tr>'; }).join("") +
      '<tr class="ck-pk-total"><td><b>Total ' + kr.length + ' karung</b></td><td class="num"><b>' + tot.pl + '</b></td><td class="num"><b>' + tot.pcs + '</b></td>' + (adaSet ? '<td></td>' : '') +
      '<td class="num"><b>' + (tot.kg ? ckPkKg_(tot.kg) + ' kg' : '') + '</b></td><td></td><td></td></tr></tbody></table></div>' +
    '<div class="ck-pk-kecil">Kondisi diisi penerima saat barang diterima: Baik / Rusak / Basah / Kurang. Karung yang tidak Baik ditulis keterangannya.</div>' +
    '<div class="ck-dok-ttd">' +
      '<div class="kolom">Diserahkan oleh,<div class="garis"></div><div class="nama-ttd">RJD Apparel</div></div>' +
      '<div class="kolom">Diterima oleh,<div class="garis"></div><div class="nama-ttd">' + esc(ckPkKlien_(d).klien.nama) + '</div><div class="ck-pk-kecil">Nama &amp; tanggal terima</div></div>' +
    '</div></div>';
}

function ckRenderPacking(d){
  CK_PK_DATA = d;
  const isi = { list: ckPkListHtml_, labelplastik: ckPkLabelPlastikHtml_, labelkarung: ckPkLabelKarungHtml_, slip: ckPkSlipHtml_, terima: ckPkTerimaHtml_ }[CK_PK_DOK] || ckPkListHtml_;
  document.getElementById("ck-isi").innerHTML = ckPkPilihHtml_() + '<div class="ck-pk-isi" data-dok="' + CK_PK_DOK + '">' + isi(d) + '</div>';
  const nama = (CK_PK_DOKUMEN.filter(function(x){ return x[0] === CK_PK_DOK; })[0] || ["", "Packing"])[1];
  document.title = nama + " " + d.packing.idPacking + " -- RJD Apparel";
}

/* ============================================================
 * SLIP GAJI -- ?jenis=slipgaji&periode=2026%2011 [&gajian=<ID Gajian>] [&slip=<ID Slip>] [&dibayar=1] [#orang=<nama>]   (Femri 1 Des 2026, butuh gs >= @493)
 * ============================================================
 * Dua keluaran dari SATU model baris (ckSgModel_), supaya kertas dan gambar tidak pernah berbeda angka:
 *   (A) slip rinci di halaman ini -- dicetak / disimpan sebagai PDF lewat dialog cetak peramban (dua slip per lembar A4);
 *   (C) gambar PNG per orang (tombol di tiap slip) untuk dikirim ke HP -- digambar langsung di <canvas>, tanpa pustaka.
 * Identitasnya ?periode=, BUKAN ?id= (pola rekapline). Server hanya mengirim slip berstatus Dibayar; yang belum dibayar disebut
 * jumlahnya di bilah atas. Slip tanpa rincian (HCM diubah sesudah gajian) dicetak dengan totalnya saja dan sebabnya.
 * Slip dari skema baru (o.skema, gaji-resmi.js): barisnya dari ckCgBaris_, rumus yang sama dengan lembar contoh gaji, dan rinciannya milik slipnya sendiri. Slip yang hanya berisi kekurangan
 * menulis yang sudah dibayar sebelumnya sebagai pengurang, jadi jumlahnya tetap bruto slip ini.
 * Slip skema baru tercetak begitu dibuat (Femri 1 Jan 2027, butuh gs >= @605): yang belum dibayar bertanda `belum` dan menulis "Menunggu pembayaran" di tempat tanggal dan cara bayarnya, tidak pernah
 * tanggal yang belum terjadi. &dibayar=1 = hanya yang sudah dibayar. Yang dicetak, diunduh, dan dibagikan = yang tampil sesudah disaring lokasi dan nama (CK_SG_DATA.slip).
 * "Gaji diterima" = Release (uang yang benar-benar dibayarkan); selisihnya dari netto (pembulatan transfer) disebut bila ada.
 */
const CK_SG_PERIODE = ckGetQueryParam("periode") || "";
const CK_SG_GAJIAN = ckGetQueryParam("gajian") || "";
const CK_SG_SLIP = ckGetQueryParam("slip") || "";
let CK_SG_DATA = null;
const CK_SG_TUNGGU = "Menunggu pembayaran";
const CK_SG_SARING = { asal: null, lokasi: "", cari: "" };

function ckSgRp_(v){ return (Number(v) || 0).toLocaleString("id-ID"); }
function ckSgPeriodeTeks_(o){ return (o.mulai && o.sampai) ? ckTglIndo_(o.mulai) + " - " + ckTglIndo_(o.sampai) : String(o.periode || ""); }

/**
 * MODEL satu slip: semua teks & angka yang tampil, dipakai perender HTML dan perender gambar. Baris pendapatan bernilai nol tidak
 * ditampilkan (HCM punya tujuh kolom, kebanyakan orang memakai tiga); Penyesuaian boleh negatif dan tetap tampil.
 */
function ckSgModel_(o){
  const r = o.rinci, pendapatan = [];
  if (r) {
    [["Upah kehadiran", r.upahKehadiran], ["Upah produktivitas", r.upahProduktivitas], ["Upah harian", r.upahHarian], ["Tunjangan", r.upahTunjangan],
     ["Penyesuaian", r.penyesuaian], ["Tambahan", r.tambahan], ["Fee leader", r.feeSubkon]].forEach(function(x){ if (Number(x[1])) pendapatan.push({ label: x[0], nilai: Number(x[1]) }); });
    // Rincian Tambahan (butir penetapan komponen; server hanya mengirimnya kalau jumlahnya PERSIS angka Tambahan): satu baris keterangan
    // di bawah "Tambahan", bukan baris angka sendiri -- supaya tidak terbaca sebagai pendapatan tambahan di luar jumlahnya.
    const rt = o.rinciTambahan || [];
    if (rt.length) pendapatan.forEach(function(x){ if (x.label === "Tambahan") x.sub = rt.map(function(y){ return String(y.label).charAt(0).toLowerCase() + String(y.label).slice(1) + " " + ckSgRp_(y.nilai); }).join(" - "); });
  }
  if (o.skema) {
    ckCgBaris_(o.skema.aturan, o.skema.x, o.skema.bonusPersen, true).forEach(function(b){ pendapatan.push({ label: b.label, nilai: b.nilai, sub: b.sub }); });
    if (Number(o.skema.dulu)) pendapatan.push({ label: "Sudah dibayar sebelumnya", nilai: -Number(o.skema.dulu), sub: "slip ini hanya berisi kekurangannya" });
  }
  const diterima = Number(o.release) || 0, bulat = Math.round((diterima - (Number(o.netto) || 0)) * 100) / 100;
  const tgl = o.belum ? CK_SG_TUNGGU : ckTglIndo_(o.tanggalBayar);
  let cara = "Transfer bank", judul = o.belum ? "Gaji yang akan diterima" : "Gaji diterima";
  if (o.cara === "tunai") cara = "Tunai dari kas";
  else if (o.cara === "ditabung") { cara = "Ditabung (titipan gaji), tidak ditransfer"; judul = "Gaji ditabung"; }
  else if (o.cara === "sebagian") cara = "Ditransfer Rp " + ckSgRp_(diterima - o.titipan) + ", ditabung Rp " + ckSgRp_(o.titipan);
  return {
    idSlip: o.idSlip, idGaji: o.idGaji, idGajian: o.idGajian, nama: o.nama, bagian: o.skema ? ckCgBagian_(o.skema.x, o.bagian) : o.bagian, periode: ckSgPeriodeTeks_(o),
    hadir: o.hadir === null || o.hadir === undefined ? "-" : o.hadir + " hari", tanggalBayar: tgl,
    pendapatan: pendapatan, tanpaRinci: r || o.skema ? "" : (o.rinciSebab || "rincian tidak tersedia"), bruto: Number(o.bruto) || 0,
    potongan: Number(o.potongan) || 0, kasbon: o.kasbon || null,
    judulDiterima: judul, diterima: diterima, cara: o.belum ? CK_SG_TUNGGU : cara + " - " + tgl, pembulatan: bulat,
    titipanSaldo: o.titipanSaldo === null || o.titipanSaldo === undefined ? null : Number(o.titipanSaldo)
  };
}

function ckSgSlipHtml_(o, i){
  const m = ckSgModel_(o), e = rjdEscapeHtml_;
  const brs = function(label, nilai, kelas){ return '<tr' + (kelas ? ' class="' + kelas + '"' : '') + '><td>' + label + '</td><td class="num">' + nilai + '</td></tr>'; };
  const minus = function(n){ return n < 0 ? '&minus;' + ckSgRp_(-n) : ckSgRp_(n); };
  const pendapatan = m.pendapatan.length
    ? m.pendapatan.map(function(x){ return brs(e(x.label), minus(x.nilai)) + (x.sub ? '<tr class="sg-sub"><td colspan="2">' + e(x.sub) + '</td></tr>' : ''); }).join("")
    : '<tr class="sg-tanpa-rinci"><td colspan="2">Rincian tidak dicetak: ' + e(m.tanpaRinci) + '.</td></tr>';
  const kasbon = m.kasbon ? '<h4>Kasbon</h4><table class="sg-tabel" data-blok="kasbon">' + brs('Sisa sebelum gajian ini', ckSgRp_(m.kasbon.sebelum)) +
    brs('Dipotong gajian ini', minus(-m.kasbon.dipotong)) + brs('Sisa kasbon', ckSgRp_(m.kasbon.sisa), 'sg-jumlah') + '</table>' : '';
  return '<section class="sg-slip' + (m.pendapatan.length > 5 ? ' sg-padat' : '') + '" data-slip="' + e(m.idSlip) + '" data-i="' + i + '">' +
    '<div class="sg-aksi ck-no-print"><button type="button" class="sg-btn" data-aksi="cetak" onclick="ckSgCetakSatu(' + i + ')">Cetak slip ini</button>' +
      '<button type="button" class="sg-btn" data-aksi="gambar" onclick="ckSgUnduhGambar(' + i + ')">Unduh gambar</button>' +
      '<button type="button" class="sg-btn sg-btn-bagi" data-aksi="bagi" onclick="ckSgBagikan(' + i + ')">Bagikan</button><span class="sg-aksi-ket" id="sg-ket-' + i + '"></span></div>' +
    '<div class="sg-kepala"><div><div class="ck-dok-brand">RJD <span>APPAREL</span></div><small>Slip gaji karyawan &mdash; rahasia, hanya untuk yang bersangkutan</small></div>' +
      '<div class="sg-judul">SLIP GAJI<small>' + e(m.idSlip) + '</small></div></div>' +
    '<div class="sg-identitas"><div><span>Nama</span><b class="sg-nama">' + e(m.nama) + '</b></div><div><span>Periode gaji</span><b>' + e(m.periode) + '</b></div>' +
      '<div><span>ID gaji</span><b>' + e(m.idGaji) + '</b></div><div><span>Hari hadir</span><b>' + e(m.hadir) + '</b></div>' +
      '<div><span>Bagian</span><b>' + e(m.bagian || "-") + '</b></div><div><span>Tanggal bayar</span><b>' + e(m.tanggalBayar) + '</b></div></div>' +
    '<div class="sg-dua"><div><h4>Pendapatan</h4><table class="sg-tabel" data-blok="pendapatan">' + pendapatan + brs('Jumlah pendapatan', ckSgRp_(m.bruto), 'sg-jumlah') + '</table></div>' +
      '<div><h4>Potongan</h4><table class="sg-tabel" data-blok="potongan">' + (m.potongan ? brs('Cicilan kasbon', ckSgRp_(m.potongan)) : '<tr class="sg-tanpa-rinci"><td colspan="2">Tidak ada potongan.</td></tr>') +
        brs('Jumlah potongan', ckSgRp_(m.potongan), 'sg-jumlah') + '</table>' + kasbon + '</div></div>' +
    '<div class="sg-terima" data-cara="' + e(o.cara) + '"><div><b>' + e(m.judulDiterima) + '</b><small>' + e(m.cara) +
      (m.titipanSaldo !== null ? ' &middot; saldo titipan Rp ' + ckSgRp_(m.titipanSaldo) : '') + (m.pembulatan ? ' &middot; pembulatan Rp ' + minus(m.pembulatan) : '') + '</small></div>' +
      '<div class="sg-angka">Rp ' + ckSgRp_(m.diterima) + '</div></div>' +
    '<div class="sg-kaki"><div>Dicetak dari SIMPRO ' + e(ckTglIndo_((CK_SG_DATA && CK_SG_DATA.dicetak) || "")) + (m.idGajian ? ' &middot; ' + e(m.idGajian) : '') +
      '<br>Kalau ada angka yang tidak sesuai, sampaikan ke bagian keuangan.</div><div class="sg-ttd"><i></i>Penerima</div></div></section>';
}

/** Slip yang tampil menurut lokasi dan nama yang dipilih; aturan namanya sama dengan lembar pembanding (ckCgCocok_). */
function ckSgIsi_(){
  const P = CK_SG_SARING, semua = P.asal.slip || [], nama = ckCgCocok_(semua, P.cari), ada = nama.filter(function(o){ return !P.lokasi || o.lokasi === P.lokasi; }), n = ada.length;
  CK_SG_DATA = Object.assign({}, P.asal, { slip: ada, lokasi: P.lokasi });
  document.getElementById("sg-lembar").innerHTML = n ? ada.map(ckSgSlipHtml_).join("") : '<div class="ck-ka-kosong" id="sg-tanpa">Tidak ada slip yang cocok. Ganti lokasinya atau kosongkan pencariannya.</div>';
  const hitung = document.getElementById("sg-hitung"); if (hitung) hitung.textContent = n + " slip";
  Array.prototype.forEach.call(document.querySelectorAll("#sg-lokasi button"), function(b){ b.setAttribute("aria-pressed", b.getAttribute("data-lokasi") === P.lokasi ? "true" : "false"); });
  const zip = document.getElementById("sg-zip-btn"); if (zip) { zip.textContent = "Unduh semua gambar (ZIP, " + n + " slip)"; zip.classList.toggle("hidden", n < 2); ckSgZipKet_("", false); }
  const cetak = document.getElementById("ck-print-btn"); if (cetak) cetak.disabled = !n;
  // Bagikan hanya ditawarkan kalau peramban memang bisa membagikan BERKAS (HP); di komputer tombolnya disembunyikan, bukan dibiarkan gagal.
  if (!ckSgBisaBagi_()) Array.prototype.forEach.call(document.querySelectorAll(".sg-btn-bagi"), function(b){ b.classList.add("hidden"); });
}
function ckSgPilihLokasi(l){ if (CK_SG_ZIP_JALAN) return; CK_SG_SARING.lokasi = l; ckSgIsi_(); }
function ckSgCariNama(v){ if (CK_SG_ZIP_JALAN) { document.getElementById("sg-cari").value = CK_SG_SARING.cari; return; } CK_SG_SARING.cari = v; ckSgIsi_(); }
function ckRenderSlipGaji(d){
  CK_SG_DATA = d; CK_SG_SARING.asal = d; CK_SG_SARING.lokasi = ""; CK_SG_SARING.cari = CK_CG.cari;
  const slip = d.slip || [], e = rjdEscapeHtml_, belum = Number(d.belumTampil) || 0, L = {}; slip.forEach(function(o){ if (o.lokasi) L[o.lokasi] = (L[o.lokasi] || 0) + 1; });
  const lokasi = Object.keys(L).sort(), saring = slip.length < 2 && !CK_SG_SARING.cari ? "" : (lokasi.length > 1 ? '<div class="ck-ka-lokasi" id="sg-lokasi" role="group" aria-label="Lokasi">' + [["", slip.length]].concat(lokasi.map(function(l){ return [l, L[l]]; })).map(function(x){
    return '<button type="button" data-lokasi="' + e(x[0]) + '" onclick="ckSgPilihLokasi(this.getAttribute(\'data-lokasi\'))">' + (x[0] ? e(x[0]) : "Semua lokasi") + ' <span>' + x[1] + '</span></button>'; }).join("") + '</div>' : '') +
    '<div class="ck-ka-baris"><input id="sg-cari" type="search" placeholder="Nama, pisahkan dengan koma" aria-label="Cari nama" value="' + e(CK_SG_SARING.cari) + '" oninput="ckSgCariNama(this.value)"/><b id="sg-hitung" role="status"></b></div>';
  const lingkup = d.idSlip ? 'satu slip' : (d.idGajian ? 'gajian ' + e(d.idGajian) : 'semua gajian');
  const awas = (d.peringatan || []).map(function(x){ return '<div class="sg-awas">' + e(x) + '</div>'; }).join("");
  const kepala = '<div class="sg-bilah ck-no-print" id="sg-bilah"><b>Slip gaji periode ' + e(d.periode) + '</b> &mdash; ' + slip.length + ' slip (' + lingkup + ').' +
    (d.belumDibayar ? ' <span class="sg-belum">' + d.belumDibayar + ' slip periode ini BELUM dibayar dan tidak dicetak.</span>' : '') +
    (belum ? ' <span id="sg-tunggu">' + (belum === slip.length ? (belum > 1 ? 'Semuanya' : 'Slip ini') : belum + ' di antaranya') + ' menunggu pembayaran. Sesudah pembayarannya dicatat di halaman Gaji, tanggal dan cara bayarnya ikut tertulis di slip.</span>' : '') +
    (slip.length ? ' Tombol Cetak di atas mencetak ' + (saring ? 'yang tampil' : 'semuanya') + ' (dua slip per lembar A4); pilih "Simpan sebagai PDF" di dialog cetak untuk berkas PDF.' : '') + saring +
    // lebih dari satu slip: semua gambarnya sekaligus dalam satu ZIP (satu slip = tombol Unduh gambar di slipnya sudah cukup)
    (slip.length > 1 ? '<div class="sg-bilah-aksi"><button type="button" class="sg-btn" id="sg-zip-btn" onclick="ckSgUnduhSemua()">Unduh semua gambar (ZIP, ' + slip.length + ' slip)</button>' +
      '<span class="sg-aksi-ket" id="sg-zip-ket"></span></div>' : '') + awas + '</div>';
  document.getElementById("ck-isi").innerHTML = kepala + (slip.length
    ? '<div class="sg-lembar" id="sg-lembar"></div>'
    : '<div class="ck-dok sg-kosong" id="sg-kosong">Belum ada slip gaji yang sudah DIBAYAR untuk ' + lingkup + ' periode ' + e(d.periode) + '. Slip baru bisa dicetak sesudah gajiannya dibayar. Mulai periode Desember 2026 slipnya bisa dicetak begitu dibuat di halaman Gaji.</div>');
  if (slip.length) ckSgIsi_();
  document.title = "Slip gaji " + d.periode + " -- RJD Apparel";
}

function ckSgBisaBagi_(){ try { return !!(navigator.canShare && typeof File === "function" && navigator.canShare({ files: [new File([new Blob(["x"], { type: "image/png" })], "x.png", { type: "image/png" })] })); } catch (err) { return false; } }

/** Cetak SATU slip: slip lain disembunyikan hanya selama dialog cetak (kelas di wadah, dilepas saat afterprint -- dan oleh pengaman waktu). */
function ckSgCetakSatu(i){
  const w = document.getElementById("sg-lembar"); if (!w) return;
  const lepas = function(){ w.classList.remove("sg-satu"); Array.prototype.forEach.call(w.querySelectorAll(".sg-terpilih"), function(x){ x.classList.remove("sg-terpilih"); }); window.removeEventListener("afterprint", lepas); };
  lepas();
  const s = w.querySelector('.sg-slip[data-i="' + i + '"]'); if (!s) return;
  w.classList.add("sg-satu"); s.classList.add("sg-terpilih");
  window.addEventListener("afterprint", lepas);
  try { window.print(); } catch (err) { lepas(); }
}

const CK_SG_UKUR = { L: 540, PX: 24, F: '"Public Sans", "Segoe UI", Arial, sans-serif' };
/** Pengukur teks SEBELUM canvas dibuat: teks dibungkus per kata, dan jumlah barisnya menentukan tinggi gambar. */
function ckSgBungkus_(teks, huruf, lebar){
  const ukur = document.createElement("canvas").getContext("2d"), hasil = []; ukur.font = huruf; let kini = "";
  String(teks).split(" ").forEach(function(k){ const coba = kini ? kini + " " + k : k; if (kini && ukur.measureText(coba).width > lebar) { hasil.push(kini); kini = k; } else kini = coba; });
  if (kini) hasil.push(kini);
  return hasil;
}
/**
 * GAMBAR satu slip (540 x tinggi-menurut-isi, digambar 2x supaya tajam di HP). Digambar tangan di canvas dari ckSgModel_: tanpa pustaka,
 * tanpa memotret DOM (foreignObject menodai canvas di sebagian peramban). Teks yang lebih lebar dari ruangnya DIKECILKAN hurufnya
 * (sampai 9 px), dan baru dipangkas kalau di ukuran itu pun belum muat. Mengembalikan canvas; pemanggil yang memutuskan unduh atau bagikan.
 */
function ckSgGambar_(o){
  if (o.contoh) return ckCgGambar_(o);   // lembar contoh gaji skema baru: barisnya lain, pelukisnya sama
  const m = ckSgModel_(o), L = CK_SG_UKUR.L, PX = CK_SG_UKUR.PX, F = CK_SG_UKUR.F, baris = [];
  baris.push({ t: "judul", label: m.hadir === "-" ? "PENDAPATAN" : "PENDAPATAN - " + String(m.hadir).toUpperCase() + " HADIR" });
  if (m.pendapatan.length) m.pendapatan.forEach(function(x){
    baris.push({ t: "baris", label: x.label, nilai: (x.nilai < 0 ? "-" : "") + ckSgRp_(Math.abs(x.nilai)), garis: !x.sub });
    if (x.sub) { const l = ckSgBungkus_(x.sub, "400 12px " + F, L - 2 * PX - 14); l.forEach(function(t, n){ baris.push({ t: "sub", label: t, akhir: n === l.length - 1 }); }); }
  });
  else baris.push({ t: "catatan", label: "Rincian tidak dicetak: " + m.tanpaRinci + "." });
  baris.push({ t: "jumlah", label: "Jumlah pendapatan", nilai: ckSgRp_(m.bruto) });
  baris.push({ t: "judul", label: "POTONGAN" });
  if (m.potongan) baris.push({ t: "baris", label: "Cicilan kasbon", nilai: ckSgRp_(m.potongan) }); else baris.push({ t: "catatan", label: "Tidak ada potongan." });
  if (m.kasbon) { baris.push({ t: "judul", label: "KASBON" }); baris.push({ t: "baris", label: "Sisa sebelum gajian ini", nilai: ckSgRp_(m.kasbon.sebelum) });
    baris.push({ t: "baris", label: "Dipotong gajian ini", nilai: "-" + ckSgRp_(m.kasbon.dipotong) }); baris.push({ t: "jumlah", label: "Sisa kasbon", nilai: ckSgRp_(m.kasbon.sisa) }); }
  return ckSgLukis_({ judul: "Slip gaji", sub: [m.nama, m.bagian, m.periode].filter(String).join(" - "), kotak: [m.judulDiterima, "Rp " + ckSgRp_(m.diterima), m.cara + (m.titipanSaldo !== null ? " - saldo titipan Rp " + ckSgRp_(m.titipanSaldo) : "")], baris: baris,
    kaki: [m.idSlip + " - dicetak dari SIMPRO " + ckTglIndo_((CK_SG_DATA && CK_SG_DATA.dicetak) || ""), "Kalau ada angka yang tidak sesuai, sampaikan ke bagian keuangan."] });
}
/** isi = { judul, sub, tanda (pita kecil di kanan atas), kotak [judul, angka, keterangan], baris [{ t, label, nilai, kiri }], kaki [dua baris] } -> canvas. `kiri` = kolom kedua di sebelah kiri nilainya. */
function ckSgLukis_(isi){
  const L = CK_SG_UKUR.L, S = 2, PX = CK_SG_UKUR.PX, F = CK_SG_UKUR.F, baris = isi.baris;
  const T = { judul: 34, baris: 30, jumlah: 34, catatan: 30, sub: 19 };
  const tinggiBaris = baris.reduce(function(t, b){ return t + T[b.t]; }, 0);
  const H = 118 + 118 + tinggiBaris + 84;
  const c = document.createElement("canvas"); c.width = L * S; c.height = H * S;
  const x = c.getContext("2d"); x.scale(S, S); x.textBaseline = "alphabetic";
  const muat = function(teks, berat, ukuran, lebar){ let u = ukuran; x.font = berat + " " + u + "px " + F; while (u > 9 && x.measureText(teks).width > lebar) { u -= 0.5; x.font = berat + " " + u + "px " + F; } return u; };
  // Teks yang di ukuran terkecil pun masih lebih lebar dari ruangnya DIPANGKAS berakhiran "..." -- tidak pernah digambar melewati tepi.
  const tulis = function(teks, px, py, berat, ukuran, warna, rata, lebar){
    const ruang = lebar || (L - 2 * PX); let t = String(teks);
    muat(t, berat, ukuran, ruang);
    if (x.measureText(t).width > ruang) { while (t.length > 1 && x.measureText(t + "...").width > ruang) t = t.slice(0, -1); t = t.replace(/ +$/, "") + "..."; }
    x.fillStyle = warna; x.textAlign = rata || "left"; x.fillText(t, px, py);
  };
  x.fillStyle = "#FFFFFF"; x.fillRect(0, 0, L, H);
  x.fillStyle = "#17212F"; x.fillRect(0, 0, L, 118);
  tulis("RJD", PX, 34, "800", 15, "#FFFFFF"); tulis("APPAREL", PX + 36, 34, "800", 15, "#F0997B");
  if (isi.tanda) { x.font = "700 11px " + F; const w = x.measureText(isi.tanda).width + 20; x.fillStyle = "#FCF3E3"; x.fillRect(L - PX - w, 19, w, 22); tulis(isi.tanda, L - PX - 10, 34, "700", 11, "#7A4F14", "right", w - 18); }
  tulis(isi.judul, PX, 68, "700", 22, "#FFFFFF");
  tulis(isi.sub, PX, 96, "400", 13.5, "#D5DAE2");
  x.fillStyle = "#FBF8F2"; x.fillRect(PX, 136, L - 2 * PX, 86); x.strokeStyle = "#D9D4C9"; x.lineWidth = 1; x.strokeRect(PX + 0.5, 136.5, L - 2 * PX - 1, 85);
  tulis(isi.kotak[0], L / 2, 158, "400", 12.5, "#5F6B7A", "center");
  tulis(isi.kotak[1], L / 2, 192, "800", 30, "#17212F", "center", L - 2 * PX - 24);
  tulis(isi.kotak[2], L / 2, 212, "400", 12, "#5F6B7A", "center", L - 2 * PX - 24);
  let y = 236;
  baris.forEach(function(b){
    const bawah = y + T[b.t];
    if (b.t === "judul") { tulis(b.label, PX, bawah - 8, "700", 11.5, "#5F6B7A", "left", b.kiri ? L - 2 * PX - 260 : 0); if (b.kiri) { tulis(b.kanan, L - PX, bawah - 8, "400", 11.5, "#5F6B7A", "right", 110); tulis(b.kiri, L - PX - 120, bawah - 8, "400", 11.5, "#5F6B7A", "right", 130); } }
    else if (b.t === "catatan") tulis(b.label, PX, bawah - 10, "400", 12.5, "#5F6B7A");
    else if (b.t === "sub") { tulis(b.label, PX + 14, bawah - 7, "400", 12, "#5F6B7A", "left", L - 2 * PX - 14); if (b.akhir) { x.fillStyle = "#EFEBE2"; x.fillRect(PX, bawah - 1, L - 2 * PX, 1); } }
    else {
      const tebal = b.t === "jumlah" ? "700" : "400";
      if (b.t === "jumlah") { x.fillStyle = "#17212F"; x.fillRect(PX, y + 2, L - 2 * PX, 1); } else if (b.garis !== false) { x.fillStyle = "#EFEBE2"; x.fillRect(PX, bawah - 1, L - 2 * PX, 1); }
      tulis(b.nilai, L - PX, bawah - 10, tebal, 14, "#17212F", "right", b.kiri === undefined ? 170 : 110);
      if (b.kiri !== undefined) tulis(b.kiri, L - PX - 120, bawah - 10, tebal, 14, "#17212F", "right", 110);
      tulis(b.label, PX, bawah - 10, tebal, 14, "#17212F", "left", L - 2 * PX - (b.kiri === undefined ? 180 : 240));
    }
    y = bawah;
  });
  tulis(isi.kaki[0], PX, y + 30, "400", 11.5, "#5F6B7A"); tulis(isi.kaki[1], PX, y + 48, "400", 11.5, "#5F6B7A");
  c.setAttribute("data-baris", String(baris.length)); c.setAttribute("data-tinggi", String(H));
  return c;
}
function ckSgNamaBerkas_(o){
  const aman = function(s){ return String(s || "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); };
  return (o.contoh || "slip-gaji-") + aman(o.periode) + "-" + (aman(o.nama) || "tanpa-nama") + (o.contoh ? "" : "-" + aman(o.idGaji)) + ".png";
}
function ckSgKet_(i, teks, galat){ const k = document.getElementById("sg-ket-" + i); if (k) { k.textContent = teks; k.className = "sg-aksi-ket" + (galat ? " sg-galat" : ""); } }
function ckSgBlob_(i, lanjut){
  const o = CK_SG_DATA && (CK_SG_DATA.slip || [])[i];
  if (!o) return;
  const jalan = function(){
    let c;
    try { c = ckSgGambar_(o); } catch (err) { ckSgKet_(i, "Gambar gagal dibuat: " + (err && err.message ? err.message : err), true); return; }
    if (!c.toBlob) { ckSgKet_(i, "Peramban ini tidak bisa membuat gambar -- pakai Cetak slip ini.", true); return; }
    c.toBlob(function(b){ if (!b) { ckSgKet_(i, "Gambar gagal dibuat -- pakai Cetak slip ini.", true); return; } lanjut(b, ckSgNamaBerkas_(o)); }, "image/png");
  };
  // huruf halaman dimuat dulu: canvas yang digambar sebelum hurufnya siap memakai huruf cadangan (lebar teksnya lain)
  try { if (document.fonts && document.fonts.ready && document.fonts.ready.then) { document.fonts.ready.then(jalan, jalan); return; } } catch (err) {}
  jalan();
}
function ckSgUnduhGambar(i){
  ckSgKet_(i, "Membuat gambar...", false);
  ckSgBlob_(i, function(b, nama){
    const u = URL.createObjectURL(b), a = document.createElement("a");
    a.href = u; a.download = nama; a.className = "hidden"; document.body.appendChild(a); a.click();
    setTimeout(function(){ a.remove(); URL.revokeObjectURL(u); }, 1500);
    ckSgKet_(i, "Gambar diunduh: " + nama, false);
  });
}
function ckSgBagikan(i){
  ckSgKet_(i, "Membuat gambar...", false);
  ckSgBlob_(i, function(b, nama){
    let berkas;
    try { berkas = new File([b], nama, { type: "image/png" }); } catch (err) { ckSgKet_(i, "Peramban ini tidak bisa membagikan berkas -- pakai Unduh gambar.", true); return; }
    if (!navigator.share || !navigator.canShare || !navigator.canShare({ files: [berkas] })) { ckSgKet_(i, "Peramban ini tidak bisa membagikan berkas -- pakai Unduh gambar.", true); return; }
    navigator.share({ files: [berkas], title: !CK_SG_DATA.contoh ? "Slip gaji" : ckCgResmi_() ? "Perbandingan gaji" : "Contoh gaji" }).then(function(){ ckSgKet_(i, "Dibagikan.", false); }, function(err){
      ckSgKet_(i, err && err.name === "AbortError" ? "Batal dibagikan." : "Gagal membagikan -- pakai Unduh gambar.", !(err && err.name === "AbortError")); });
  });
}

/* ---- UNDUH SEMUA GAMBAR SLIP SEKALIGUS (Femri 2 Des 2026) ----
 * Satu berkas ZIP berisi gambar PNG tiap slip yang sedang tampil (nama berkas di dalamnya = nama berkas "Unduh gambar" per orang).
 * ZIP-nya ditulis tangan, TANPA pustaka dan TANPA kompresi (metode STORE): PNG sudah terkompresi, jadi memampatkannya lagi tidak
 * mengecilkan apa pun. Gambar dibuat SATU per SATU (bukan serentak) supaya 80-an canvas tidak hidup bersamaan di memori HP.
 * SEMUA atau TIDAK SAMA SEKALI: satu gambar gagal = ZIP tidak dibuat dan orangnya disebut -- ZIP yang diam-diam kurang satu orang
 * lebih buruk daripada tidak ada ZIP. Selama berjalan tombolnya dikunci (CK_SG_ZIP_JALAN), dan penjaganya di FUNGSINYA, bukan cuma
 * di atribut disabled.
 */
let CK_SG_ZIP_JALAN = false;
let CK_SG_CRC_TABEL = null;

/** CRC-32 (polinomial ZIP 0xEDB88320) atas Uint8Array. */
function ckSgCrc32_(u8){
  if (!CK_SG_CRC_TABEL) {
    CK_SG_CRC_TABEL = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); CK_SG_CRC_TABEL[n] = c >>> 0; }
  }
  let c = 0xFFFFFFFF;
  for (let i = 0; i < u8.length; i++) c = CK_SG_CRC_TABEL[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

/** berkas = [{ nama, data: Uint8Array }] -> Blob ZIP (STORE). Nama dikodekan UTF-8 (bendera 0x0800). */
function ckSgZip_(berkas, kini){
  const w = kini || new Date();
  const jam = ((w.getHours() << 11) | (w.getMinutes() << 5) | (w.getSeconds() >> 1)) & 0xFFFF;
  const tgl = ((Math.max(0, w.getFullYear() - 1980) << 9) | ((w.getMonth() + 1) << 5) | w.getDate()) & 0xFFFF;
  const enk = new TextEncoder(), bagian = [], pusat = [];
  let letak = 0, ukuranPusat = 0;
  berkas.forEach(function(f){
    const nama = enk.encode(f.nama), crc = ckSgCrc32_(f.data), n = f.data.length;
    const lokal = new DataView(new ArrayBuffer(30));
    lokal.setUint32(0, 0x04034b50, true); lokal.setUint16(4, 20, true); lokal.setUint16(6, 0x0800, true); lokal.setUint16(8, 0, true);
    lokal.setUint16(10, jam, true); lokal.setUint16(12, tgl, true); lokal.setUint32(14, crc, true); lokal.setUint32(18, n, true); lokal.setUint32(22, n, true);
    lokal.setUint16(26, nama.length, true); lokal.setUint16(28, 0, true);
    const p = new DataView(new ArrayBuffer(46));
    p.setUint32(0, 0x02014b50, true); p.setUint16(4, 20, true); p.setUint16(6, 20, true); p.setUint16(8, 0x0800, true); p.setUint16(10, 0, true);
    p.setUint16(12, jam, true); p.setUint16(14, tgl, true); p.setUint32(16, crc, true); p.setUint32(20, n, true); p.setUint32(24, n, true);
    p.setUint16(28, nama.length, true); p.setUint32(42, letak, true);
    bagian.push(lokal.buffer, nama, f.data);
    pusat.push(p.buffer, nama);
    letak += 30 + nama.length + n; ukuranPusat += 46 + nama.length;
  });
  const akhir = new DataView(new ArrayBuffer(22));
  akhir.setUint32(0, 0x06054b50, true); akhir.setUint16(8, berkas.length, true); akhir.setUint16(10, berkas.length, true);
  akhir.setUint32(12, ukuranPusat, true); akhir.setUint32(16, letak, true);
  return new Blob(bagian.concat(pusat, [akhir.buffer]), { type: "application/zip" });
}

function ckSgNamaZip_(d){
  const aman = function(s){ return String(s || "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); };
  return (d.contoh || "slip-gaji-") + aman(d.periode) + (d.idGajian ? "-" + aman(d.idGajian) : "") + (d.lokasi ? "-" + aman(d.lokasi) : "") + ".zip";
}
function ckSgZipKet_(teks, galat){ const k = document.getElementById("sg-zip-ket"); if (k) { k.textContent = teks; k.className = "sg-aksi-ket" + (galat ? " sg-galat" : ""); } }
function ckSgUkuranTeks_(n){ return n >= 1048576 ? (n / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }

function ckSgUnduhSemua(){
  if (CK_SG_ZIP_JALAN) return;
  const d = CK_SG_DATA, slip = (d && d.slip) || [];
  if (!slip.length) return;
  CK_SG_ZIP_JALAN = true;
  const btn = document.getElementById("sg-zip-btn"); if (btn) btn.disabled = true;
  const selesai = function(teks, galat){ CK_SG_ZIP_JALAN = false; if (btn) btn.disabled = false; ckSgZipKet_(teks, galat); };
  const berkas = [], terpakai = {};
  const satu = function(i){
    if (i >= slip.length) {
      let zip;
      try { zip = ckSgZip_(berkas); } catch (err) { selesai("ZIP gagal dibuat: " + (err && err.message ? err.message : err), true); return; }
      const nama = ckSgNamaZip_(d), u = URL.createObjectURL(zip), a = document.createElement("a");
      a.href = u; a.download = nama; a.className = "hidden"; document.body.appendChild(a); a.click();
      setTimeout(function(){ a.remove(); URL.revokeObjectURL(u); }, 4000);
      selesai(berkas.length + " gambar diunduh dalam satu berkas: " + nama + " (" + ckSgUkuranTeks_(zip.size) + ")", false);
      return;
    }
    const o = slip[i], siapa = String(o.nama || o.idGaji || ("slip ke-" + (i + 1)));
    const gagal = function(sebab){ selesai("Gambar slip " + siapa + " gagal dibuat" + (sebab ? " (" + sebab + ")" : "") + " -- ZIP TIDAK dibuat, tidak ada yang diunduh.", true); };
    ckSgZipKet_("Membuat gambar " + (i + 1) + " dari " + slip.length + "...", false);
    let c;
    try { c = ckSgGambar_(o); } catch (err) { gagal(err && err.message ? err.message : String(err)); return; }
    if (!c.toBlob) { gagal("peramban ini tidak bisa membuat gambar"); return; }
    c.toBlob(function(b){
      if (!b) { gagal(""); return; }
      const fr = new FileReader();
      fr.onerror = function(){ gagal("gambar tidak terbaca"); };
      fr.onload = function(){
        // dua slip yang kebetulan bernama berkas sama (nama & ID gaji sama) tidak boleh saling menimpa di dalam ZIP
        let nama = ckSgNamaBerkas_(o);
        if (terpakai[nama]) { terpakai[nama]++; nama = nama.replace(/\.png$/, "-" + terpakai[nama] + ".png"); } else terpakai[nama] = 1;
        berkas.push({ nama: nama, data: new Uint8Array(fr.result) });
        setTimeout(function(){ satu(i + 1); }, 0);   // beri peramban kesempatan menggambar keterangan kemajuan
      };
      fr.readAsArrayBuffer(b);
    }, "image/png");
  };
  ckSgZipKet_("Menyiapkan " + slip.length + " gambar...", false);
  const mulai = function(){ satu(0); };
  // huruf halaman dimuat dulu (alasan yang sama dengan ckSgBlob_)
  try { if (document.fonts && document.fonts.ready && document.fonts.ready.then) { document.fonts.ready.then(mulai, mulai); return; } } catch (err) {}
  mulai();
}

/**
 * ============================================================
 * KARTU ABSEN -- ?jenis=kartuabsen [&lokasi=Piyungan]   (Femri 31 Des 2026, butuh gs dengan kartu-absen.js)
 * ============================================================
 * Sepuluh kartu per lembar A4, ukuran kartu bank (85,6 x 54 mm) supaya pas di kantong laminasi dan gantungan yang dijual umum. Tiap lokasi mulai di lembar baru dan
 * namanya hanya di tepi lembar, bukan di kartu: orang yang pindah lokasi tidak perlu kartu baru.
 * QR-nya digambar di sini, tidak lewat layanan luar: nomor karyawan tidak dikirim ke mana pun. Isinya nomor saja ("RJD.031").
 */
const CK_KA = { data: null, lokasi: ckGetQueryParam("lokasi") || "", cari: "" };

/**
 * QR versi 1 (21 x 21), koreksi H (tetap terbaca walau sekitar sepertiganya kotor atau tergores), huruf besar dan angka, paling banyak 10 huruf. Mengembalikan 21 baris berisi 0/1.
 * Hanya bentuk ini yang didukung, karena nomor karyawan selalu muat; yang tidak muat atau berhuruf lain = galat, bukan QR yang salah.
 */
function ckQr_(teks){
  const ABJAD = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:", n = 21, t = String(teks);
  if (!t || t.length > 10 || t.split("").some(function(c){ return ABJAD.indexOf(c) === -1; })) throw new Error("Nomor " + t + " tidak bisa dibuat QR.");
  let bit = "0010"; const tulis = function(v, p){ bit += ("00000000000" + v.toString(2)).slice(-p); };
  tulis(t.length, 9);
  for (let i = 0; i < t.length; i += 2) { const a = ABJAD.indexOf(t[i]); if (i + 1 < t.length) tulis(a * 45 + ABJAD.indexOf(t[i + 1]), 11); else tulis(a, 6); }
  bit += "0000".slice(0, 72 - bit.length); while (bit.length % 8) bit += "0";
  const data = []; for (let i = 0; i < bit.length; i += 8) data.push(parseInt(bit.slice(i, i + 8), 2));
  for (let i = 0; data.length < 9; i++) data.push(i % 2 ? 17 : 236);
  // Reed-Solomon: 17 huruf koreksi di atas GF(256), polinom 0x11D
  const kali = function(a, b){ let h = 0; for (; b; b >>= 1) { if (b & 1) h ^= a; a = a & 128 ? (a << 1) ^ 285 : a << 1; } return h; };
  let g = [1], akar = 1; for (let i = 0; i < 17; i++) { const b = g.concat([0]); g.forEach(function(x, j){ b[j + 1] ^= kali(x, akar); }); g = b; akar = kali(akar, 2); }
  const sisa = data.concat(Array(17).fill(0)); for (let i = 0; i < 9; i++) { const f = sisa[i]; if (f) g.forEach(function(x, j){ sisa[i + j] ^= kali(x, f); }); }
  const aliran = data.concat(sisa.slice(9)).map(function(x){ return ("0000000" + x.toString(2)).slice(-8); }).join("");
  // pola tetap: tiga kotak sudut, garis titik, satu titik gelap; tetap[][] = tidak boleh ditimpa data
  const m = [], tetap = []; for (let i = 0; i < n; i++) { m.push(Array(n).fill(0)); tetap.push(Array(n).fill(false)); }
  const pasang = function(b, k, v){ if (b < 0 || k < 0 || b >= n || k >= n) return; m[b][k] = v ? 1 : 0; tetap[b][k] = true; };
  [[0, 0], [0, 14], [14, 0]].forEach(function(s){ for (let b = -1; b < 8; b++) for (let k = -1; k < 8; k++) { const j = Math.max(Math.abs(b - 3), Math.abs(k - 3)); pasang(s[0] + b, s[1] + k, j !== 2 && j !== 4); } });
  for (let i = 8; i < 13; i++) { pasang(6, i, i % 2 === 0); pasang(i, 6, i % 2 === 0); }
  const format = function(topeng){   // tingkat H = 10, lalu nomor topeng, BCH(15,5), dibalik dengan 101010000010010
    let v = (2 << 3 | topeng) << 10; for (let i = 14; i >= 10; i--) if (v >> i & 1) v ^= 1335 << (i - 10);
    v = ((2 << 3 | topeng) << 10 | v) ^ 21522;
    for (let i = 0; i < 15; i++) { const b = v >> i & 1; pasang(i < 6 ? i : i < 8 ? i + 1 : 6 + i, 8, b); pasang(8, i < 8 ? n - 1 - i : i === 8 ? 7 : 14 - i, b); }
    pasang(13, 8, 1);
  };
  format(0);
  let ke = 0; const isi = [];
  for (let k = n - 1, naik = true; k > 0; k -= 2, naik = !naik) { if (k === 6) k--; for (let i = 0; i < n; i++) { const b = naik ? n - 1 - i : i; for (let c = k; c > k - 2; c--) if (!tetap[b][c]) isi.push([b, c, Number(aliran[ke++] || 0)]); } }
  const TOPENG = [function(b, k){ return (b + k) % 2; }, function(b){ return b % 2; }, function(b, k){ return k % 3; }, function(b, k){ return (b + k) % 3; }, function(b, k){ return (Math.floor(b / 2) + Math.floor(k / 3)) % 2; },
    function(b, k){ return b * k % 2 + b * k % 3; }, function(b, k){ return (b * k % 2 + b * k % 3) % 2; }, function(b, k){ return ((b + k) % 2 + b * k % 3) % 2; }];
  const pakai = function(i){ format(i); isi.forEach(function(x){ m[x[0]][x[1]] = x[2] ^ (TOPENG[i](x[0], x[1]) ? 0 : 1); }); };
  const nilai = function(){   // makin kecil makin mudah dibaca pemindai
    let v = 0, gelap = 0; const garis = [];
    for (let i = 0; i < n; i++) { garis.push(m[i].join(""), m.map(function(b){ return b[i]; }).join("")); m[i].forEach(function(x){ gelap += x; }); }
    garis.forEach(function(s){ (s.match(/0{5,}|1{5,}/g) || []).forEach(function(x){ v += x.length - 2; }); for (let i = 0; i <= n - 11; i++) { const x = s.slice(i, i + 11); if (x === "10111010000" || x === "00001011101") v += 40; } });
    for (let b = 1; b < n; b++) for (let k = 1; k < n; k++) if (m[b][k] === m[b - 1][k] && m[b][k] === m[b][k - 1] && m[b][k] === m[b - 1][k - 1]) v += 3;
    return v + Math.floor(Math.abs(gelap / (n * n) * 20 - 10)) * 10;
  };
  let pilih = 0, kecil = Infinity; for (let i = 0; i < 8; i++) { pakai(i); const v = nilai(); if (v < kecil) { kecil = v; pilih = i; } }
  pakai(pilih); return m;
}
/** Tepi putih empat kotak ikut digambar: tanpa itu banyak pemindai menolak membaca. */
function ckQrSvg_(teks){
  const m = ckQr_(teks); let d = "";
  m.forEach(function(b, y){ for (let x = 0; x < b.length; x++) { if (!b[x]) continue; let p = 1; while (b[x + p]) p++; d += "M" + (x + 4) + " " + (y + 4) + "h" + p + "v1h-" + p + "z"; x += p; } });
  return '<svg class="ck-ka-qr" viewBox="0 0 29 29" shape-rendering="crispEdges" role="img" aria-label="QR ' + rjdEscapeHtml_(teks) + '"><path fill="#fff" d="M0 0h29v29H0z"/><path fill="#000" d="' + d + '"/></svg>';
}

function ckKaRapi_(s){ return String(s || "").toLowerCase().replace(/\s+/g, " ").trim(); }
/** Yang dicetak = yang tampil. Kotak cari boleh berisi beberapa nama atau nomor dipisah koma: "ratna, RJD.014". Nomor berbentuk baru (RJD-0014-x) tetap ketemu dari yang lama. */
function ckKaTampil_(){
  const kata = CK_KA.cari.split(",").map(ckKaRapi_).filter(Boolean);
  return ckKaOrang_().filter(function(x){ return (!CK_KA.lokasi || ckKaRapi_(x.l) === ckKaRapi_(CK_KA.lokasi)) && (!kata.length || kata.some(function(k){ return ckKaRapi_(x.n + " " + x.id + " " + x.id.replace(/^RJD-0?(\d{3,4})-\d$/, "RJD.$1")).indexOf(k) !== -1; })); });
}
/** Yang tidak absen lama disisihkan sampai diminta (x.a dari gs >= @602; jawaban lama tanpa itu = semuanya tampil). */
function ckKaOrang_(){ return CK_KA.semua ? CK_KA.data.orang : CK_KA.data.orang.filter(function(x){ return x.a !== 0; }); }
function ckKaSemua(v){ CK_KA.semua = !!v; ckRenderKartuAbsen(CK_KA.data); const c = document.getElementById("ck-ka-semua"); if (c) c.focus(); }
function ckKaLokasi_(){ const o = {}; ckKaOrang_().forEach(function(x){ o[x.l] = (o[x.l] || 0) + 1; }); return Object.keys(o).map(function(l){ return [l, o[l]]; }); }
function ckKaKartuHtml_(x){
  const e = rjdEscapeHtml_, p = x.n.length;
  return '<div class="ck-ka-kartu" data-id="' + e(x.id) + '"><div class="ck-ka-pita"><b>RJD APPAREL</b><span>Kartu absen</span></div><div class="ck-ka-isi"><div class="ck-ka-orang"><b class="ck-ka-nama' + (p > 30 ? ' ck-ka-kecil' : p > 20 ? ' ck-ka-sedang' : '') + '">' + e(x.n) +
    '</b><span class="ck-ka-no">' + e(x.id) + '</span></div>' + ckQrSvg_(x.id) + '</div></div>';
}
function ckKaIsi_(){
  const e = rjdEscapeHtml_, ada = ckKaTampil_(), per = {}; ada.forEach(function(x){ (per[x.l] = per[x.l] || []).push(x); });
  let lembar = []; Object.keys(per).forEach(function(l){ const a = per[l], n = Math.ceil(a.length / 10); for (let i = 0; i < n; i++) lembar.push('<div class="ck-ka-lembar"><div class="ck-ka-tepi">' + e(l || "Tanpa lokasi") + ', lembar ' + (i + 1) + ' dari ' + n + '</div>' + a.slice(i * 10, i * 10 + 10).map(ckKaKartuHtml_).join("") + '</div>'); });
  const hit = document.getElementById("ck-ka-hitung"); if (hit) hit.textContent = ada.length + " kartu, " + lembar.length + " lembar A4";
  Array.prototype.forEach.call(document.querySelectorAll("#ck-ka-lokasi button"), function(b){ b.setAttribute("aria-pressed", ckKaRapi_(b.getAttribute("data-lokasi")) === ckKaRapi_(CK_KA.lokasi) ? "true" : "false"); });
  document.getElementById("ck-ka-lembar").innerHTML = lembar.length ? lembar.join("") : '<div class="ck-ka-kosong">Tidak ada kartu yang cocok. Ganti lokasinya atau kosongkan pencariannya.' + (ckKaOrang_().length < CK_KA.data.orang.length ? ' Orang yang sudah lama tidak absen baru ikut dicari kalau kotaknya dicentang.' : '') + '</div>';
  const cetak = document.getElementById("ck-print-btn"); if (cetak) cetak.disabled = !ada.length;
}
function ckKaPilih(l){ CK_KA.lokasi = l; ckKaIsi_(); }
function ckKaCari(v){ CK_KA.cari = v; ckKaIsi_(); }
function ckRenderKartuAbsen(d){
  const e = rjdEscapeHtml_, L = (CK_KA.data = d, ckKaLokasi_()), lama = d.orang.filter(function(x){ return x.a === 0; }).length, awas = [], sebut = function(a){ return a.map(e).join(", "); };
  if (CK_KA.lokasi && !L.some(function(x){ return ckKaRapi_(x[0]) === ckKaRapi_(CK_KA.lokasi); })) CK_KA.lokasi = "";
  if (d.kembar.length) awas.push(["kembar", "Satu nomor dipakai lebih dari satu orang, jadi kartunya tidak dibuat: " + d.kembar.map(function(k){ return e(k[0]) + " (" + sebut(k[1]) + ")"; }).join("; ") + "."]);
  if (d.tanpaNomor.length) awas.push(["nomor", d.tanpaNomor.length + " orang belum punya nomor karyawan, jadi kartunya belum bisa dibuat: " + sebut(d.tanpaNomor) + "."]);
  if (d.belumAda.length) awas.push(["belum", d.belumAda.length + " nama absen dalam " + d.absenHari + " hari terakhir tetapi tidak ada di daftar orang aktif: " + sebut(d.belumAda) + ". Bisa orang baru, bisa siswa PKL."]);
  if (d.absenGalat) awas.push(["absen", "Absensi tidak terbaca, jadi orang baru yang belum ada di daftar tidak bisa disebut di sini."]);
  document.getElementById("ck-isi").innerHTML = '<div class="ck-ka-alat ck-no-print"><h2>Kartu absen</h2><div class="ck-ka-lokasi" id="ck-ka-lokasi" role="group" aria-label="Lokasi">' +
    [["", ckKaOrang_().length]].concat(L.filter(function(x){ return x[0]; })).map(function(x){ return '<button type="button" data-lokasi="' + e(x[0]) + '" onclick="ckKaPilih(this.getAttribute(\'data-lokasi\'))">' + (x[0] ? e(x[0]) : "Semua lokasi") + ' <span>' + x[1] + '</span></button>'; }).join("") + '</div>' +
    '<div class="ck-ka-baris"><input id="ck-ka-cari" type="search" placeholder="Nama atau nomor, pisahkan dengan koma" aria-label="Cari nama atau nomor" value="' + e(CK_KA.cari) + '" oninput="ckKaCari(this.value)"/><b id="ck-ka-hitung" role="status"></b></div>' +
    (lama ? '<label class="ck-ka-lama"><input id="ck-ka-semua" type="checkbox"' + (CK_KA.semua ? ' checked' : '') + ' onchange="ckKaSemua(this.checked)"/> Ikutkan ' + lama + ' orang yang tidak absen ' + d.masukHari + ' hari terakhir</label>' : '') +
    '<p>Yang dicetak hanya kartu yang tampil di bawah. Di dialog cetak pilih kertas A4 dan skala 100%. Isi QR-nya hanya nomor karyawan.</p>' + awas.map(function(a){ return '<div class="ck-ka-awas" data-awas="' + a[0] + '">' + a[1] + '</div>'; }).join("") + '</div><div class="ck-ka-wadah" id="ck-ka-lembar"></div>';
  document.title = "Kartu absen -- RJD Apparel"; ckKaIsi_();
}

/**
 * ============================================================
 * CONTOH GAJI SKEMA BARU -- ?jenis=contohgaji&periode=2026%2012 [&coba=tarifJahit:110000,dasar1:55000] [#orang=<nama>]   (Femri 1 Jan 2027, "Ya, buatkan")
 * ============================================================
 * Satu lembar per orang untuk dijelaskan sebelum skema baru dipakai: isi gajinya menurut skema baru, di samping yang ia terima sekarang. BUKAN slip gaji: tidak bernomor, tanpa tanda tangan, dan
 * tiap lembar serta gambarnya mengatakannya. Datanya jawaban getGajiSkemaBaru (rute tab Skema baru), jadi angkanya selalu sama dengan tab itu, termasuk angka yang sedang dicoba (`coba`).
 * Nama orang dibawa di belakang tanda #, bukan di kueri: bagian itu tidak pernah dikirim ke server mana pun.
 * Cetak, gambar, bagikan, dan ZIP memakai mesin slip gaji (ckSg...): CK_SG_DATA diisi lembar yang sedang TAMPIL, dan tiap barisnya bertanda `contoh`.
 * Periode yang gajinya memakai skema baru: lembarnya bernama PERBANDINGAN GAJI, bukan contoh (Femri 1 Jan 2027: "slip gaji di skema baru masih bertulis contoh"), dan menunjuk ke slip gajinya.
 */
const CK_CG = { data: null, lokasi: "", cari: (function(){ const m = /[#&]orang=([^&]*)/.exec(window.location.hash || ""); try { return m ? decodeURIComponent(m[1]) : ""; } catch (err) { return ""; } })() };
const CK_CG_NAMA = { tarifJahit: ["tarif jahit", "rp"], jaminan: ["jaminan", "rp"], hariMin: ["syarat jaminan", "hari"], dasar1: ["upah dasar tangga 1", "rp"], dasar2: ["upah dasar tangga 2", "rp"], dasar3: ["upah dasar tangga 3", "rp"], dasarMin: ["syarat upah dasar", "%"],
  feeDasar: ["fee biasa", "%"], feeTinggi: ["fee tinggi", "%"], ambangLine: ["syarat line", "%"], batasPermak: ["syarat permak", "%"], porsiHarian: ["bagian tetap", "%"], bagianOmset: ["bagian omset", "%"], tepat: ["uang tepat waktu", "rp"], jamHadir: ["jam hadir", "jam"],
  tepatLonggar: ["kelonggaran", "menit"], batas: ["batas gaji dan subkon", "%"], bonusMaks: ["bonus paling banyak", "%"] };

/** "tarifJahit:110000,batasPermak:" -> { tarifJahit: 110000, batasPermak: null }. Yang bukan angka dikirim apa adanya supaya server MENOLAKNYA; membuangnya di sini = lembar memakai angka lain tanpa ada yang tahu. */
function ckCgCoba_(){
  const o = {};
  (ckGetQueryParam("coba") || "").split(",").forEach(function(x){ const i = x.indexOf(":"); if (i < 1) return; const v = x.slice(i + 1); o[x.slice(0, i)] = v === "" ? null : isNaN(Number(v)) ? v : Number(v); });
  return o;
}
function ckCgAngka_(n){ return (Number(n) || 0).toLocaleString("id-ID", { maximumFractionDigits: 2 }); }
function ckCgRp_(n){ return (n < 0 ? "-" : "") + "Rp " + ckSgRp_(Math.abs(n)); }
function ckCgJam_(m){ return ("0" + Math.floor(m / 60)).slice(-2) + "." + ("0" + m % 60).slice(-2); }
function ckCgDicoba_(D){
  return (D.dicoba || []).map(function(k){ const a = CK_CG_NAMA[k] || [k, ""], v = D.aturan[k]; return a[0] + " " + (v === null ? "kosong" : a[1] === "rp" ? ckCgRp_(v) : a[1] === "jam" ? ckCgJam_(v) : ckCgAngka_(v) + (a[1] === "%" ? "%" : " " + a[1])); });
}

/** Baris isi gaji skema baru satu orang, dipakai lembar contoh dan slip gajinya. A = aturan, x = baris hitungan server, persen = bonus bersama. Jumlahnya SELALU x.total (lihat ckCgModel_). */
function ckCgBaris_(A, x, persen, slip){   // slip = dicetak di slip gaji: yang belum punya jabatan cukup disebut upah hariannya
  const rp = ckCgRp_, n = ckCgAngka_, b = [], hari = x.hadir - (x.pendek || 0), porsi = x.kel === "dk" && A.porsiHarian !== 100 ? " x " + n(A.porsiHarian) + "%" : "", jam = ckCgJam_(A.jamHadir + (A.tepatLonggar || 0));
  const taruh = function(k, label, nilai, sub){ if (nilai) b.push({ k: k, label: label, nilai: nilai, sub: sub || "" }); };
  taruh("hasil", "Upah jahit", x.hasil, "hasil senilai " + n(x.menit) + " menit kerja, " + rp(A.tarifJahit) + " tiap 7 jam");
  taruh("lain", "Upah harian tugas lain", x.lain, "");
  taruh("jaminan", "Tambahan jaminan", x.jaminan, "supaya menjadi " + rp(A.jaminan) + " x " + n(hari) + " hari");
  taruh("lantai", "Tambahan sampai upah dasar", x.lantai, x.dasarOp ? "hasilnya " + n(x.capai) + "% target; upah dasar " + rp(x.dasarOp[1]) + " x " + n(hari) + " hari" : "");
  taruh("fee", "Fee kepala line", x.fee, n(Math.round((x.feePersen || 0) * 100) / 100) + "% dari upah jahit seluruh line");
  taruh("harian", "Upah harian", x.harian, (x.gol ? "upah tangga " + x.gol[1] + " " : slip ? "upah harian " : "jabatan belum ditentukan, memakai upah " + (ckCgResmi_() ? "harian menurut HCM " : "sekarang ")) + rp(x.upah) + porsi + " x " + n(x.hadir) + " hari");
  taruh("jaga", "Tunjangan penyesuaian", x.jaga, "upah lama " + rp(x.tarif) + ": selisih " + rp(x.tarif - x.upah) + porsi + " x " + n(x.hadir) + " hari" + (x.potong ? ", sesudah potongan jam" : ""));
  taruh("potong", "Potongan jam", -x.potong, "terlambat atau pulang cepat " + n(x.menitKurang) + " menit di " + n(x.hariKurang) + " hari");
  taruh("bagian", "Bagian omset", x.bagian, n(A.bagianOmset) + "% omset, dibagi menurut hari masuk");
  if (x.tepat || (x.pagi && A.tepat)) b.push({ k: "tepat", label: "Uang tepat waktu", nilai: x.tepat || 0, sub: x.pagi ? n(x.pagi[0]) + " dari " + n(x.pagi[1]) + " hari absen sampai " + jam + ", " + rp(A.tepat) + " per hari" : "" });
  taruh("lembur", "Lembur", x.lembur, n(x.menitLembur) + " menit yang sudah disetujui");
  taruh("cuti", "Cuti", x.cuti, n(x.hariCuti) + " hari, dibayar dari rata-rata hasilnya");
  taruh("bonus", "Bonus bersama", x.bonus, n(persen) + "% dari gaji, sama persennya untuk semua");
  (x.sesuai || []).forEach(function(s){ taruh("sesuai", "Penyesuaian", Number(s[1]) || 0, s[2]); });   // penyesuaian-gaji.js: [id, rupiah bertanda, alasan]
  taruh("lainnya", "Lainnya", x.total - b.reduce(function(s, y){ return s + y.nilai; }, 0));
  return b;
}
/**
 * MODEL satu lembar, dipakai kertas dan gambar. Jumlah barisnya SELALU gaji skema baru orang itu: bagian yang belum dikenal halaman ini (server lebih baru) muncul sebagai "Lainnya", tidak hilang diam-diam.
 * Uang tepat waktu tetap ditulis walau nol selama paginya dinilai: itulah bagian yang bisa ia tambah sendiri.
 */
function ckCgModel_(D, x){
  const A = D.aturan, n = ckCgAngka_, jam = ckCgJam_(A.jamHadir + (A.tepatLonggar || 0)), b = ckCgBaris_(A, x, D.ringkas.bonusPersen);
  const kb = x.kasbon || 0, beda = x.total - x.kini, dicoba = ckCgDicoba_(D), catatan = [];
  if (D.berjalan) catatan.push("Periode ini belum selesai: baru dihitung sampai " + ckTglIndo_(D.dihitungSampai) + ".");
  if (x.periksa) catatan.push(n(x.periksa.length) + " hari absennya belum jelas, dihitung penuh dulu.");
  if (x.menitKurang && !x.potong) catatan.push("Terlambat atau pulang cepat " + n(x.menitKurang) + " menit di " + n(x.hariKurang) + " hari, belum dipotong di periode ini.");
  if (x.pendek) catatan.push(n(x.pendek) + " hari kerjanya di bawah 3,5 jam, tidak ikut dihitung untuk jaminan dan upah dasar.");
  if (dicoba.length) catatan.push("Memakai angka percobaan: " + dicoba.join(", ") + ".");
  const lama = D.resmi && D.resmi.berlaku ? "cara lama" : "yang sekarang";
  return { nama: x.nama, periode: ckSgPeriodeTeks_(D), bagian: ckCgBagian_(x), lokasi: x.lokasi || "-", hadir: n(x.hadir) + " hari",
    tepat: x.pagi ? n(x.pagi[0]) + " dari " + n(x.pagi[1]) + " hari" : "belum dinilai", jam: jam, baris: b, total: x.total, kini: x.kini, kasbon: kb, terima: x.total - kb, terimaKini: x.kini - kb, sumber: D.resmi && D.resmi.berlaku ? "Cara lama" : D.sumber === "hcm" ? "Sekarang" : "Sekarang (perkiraan)",
    beda: Math.abs(beda) <= 1000 ? "sama dengan " + lama : ckCgRp_(Math.abs(beda)) + (beda > 0 ? " lebih banyak daripada " : " lebih sedikit daripada ") + lama.replace("yang ", ""), arah: Math.abs(beda) <= 1000 ? "tetap" : beda > 0 ? "naik" : "turun", catatan: catatan };
}
const CK_CG_KAKI = "Lembur dan cuti yang sudah disetujui ikut dihitung.";
function ckCgResmi_(){ const D = CK_CG.data; return !!(D && D.resmi && D.resmi.berlaku); }
/** Sebutan di lembar: periode yang dibayar menurut SIMPRO tidak menyebut "skema baru" lagi (Femri 1 Jan 2027). */
function ckCgSebut_(){ return ckCgResmi_() ? { isi: "Isi gaji", jumlah: "Gaji", kolom: "Berlaku", terima: "Yang diterima" } : { isi: "Isi gaji skema baru", jumlah: "Gaji skema baru", kolom: "Skema baru", terima: "Yang diterima dengan skema baru" }; }
function ckCgTanda_(){ return ckCgResmi_() ? "Lembar pembanding, bukan slip gaji. Slip gajinya dicetak terpisah." : "Contoh hitungan, bukan slip gaji. Angkanya masih bisa berubah sebelum skema baru dipakai."; }
/** Jabatan dan tangganya, dipakai lembar pembanding dan slip gaji. */
function ckCgBagian_(x, lain){ return x.kel === "op" ? "Operator jahit" : x.kel === "kl" ? "Kepala line" : x.gol ? x.gol[0] + ", tangga " + x.gol[1] : x.divisi || lain || "belum ditentukan"; }
/** Kotak cari boleh berisi beberapa nama dipisah koma; nama lengkap yang persis sama mengalahkan yang hanya memuatnya ("Siti" tidak membawa "Siti Aminah"). */
function ckCgCocok_(semua, cari){
  const kata = cari.split(",").map(ckKaRapi_).filter(Boolean), persis = {}; kata.forEach(function(k){ persis[k] = semua.some(function(x){ return ckKaRapi_(x.nama) === k; }); });
  return !kata.length ? semua : semua.filter(function(x){ const n = ckKaRapi_(x.nama); return kata.some(function(k){ return persis[k] ? n === k : n.indexOf(k) !== -1; }); });
}

function ckCgLembarHtml_(o, i){
  const m = ckCgModel_(CK_CG.data, o.x), e = rjdEscapeHtml_, N = ckCgSebut_(), minus = function(v){ return (v < 0 ? "&minus;" : "") + ckSgRp_(Math.abs(v)); };
  const isi = m.baris.map(function(b){ return '<tr data-bagian="' + b.k + '"><td>' + e(b.label) + '</td><td class="num">' + minus(b.nilai) + '</td></tr>' + (b.sub ? '<tr class="sg-sub"><td colspan="2">' + e(b.sub) + '</td></tr>' : ''); }).join("");
  const dua = function(label, a, b, kelas){ return '<tr' + (kelas ? ' class="' + kelas + '"' : '') + '><td>' + label + '</td><td class="num">' + minus(a) + '</td><td class="num">' + minus(b) + '</td></tr>'; };
  return '<section class="sg-slip cg-lembar' + (m.baris.length > 7 ? ' sg-padat' : '') + '" data-i="' + i + '" data-orang="' + e(m.nama) + '">' +
    '<div class="sg-aksi ck-no-print"><button type="button" class="sg-btn" data-aksi="cetak" onclick="ckSgCetakSatu(' + i + ')">Cetak lembar ini</button>' +
      '<button type="button" class="sg-btn" data-aksi="gambar" onclick="ckSgUnduhGambar(' + i + ')">Unduh gambar</button>' +
      '<button type="button" class="sg-btn sg-btn-bagi" data-aksi="bagi" onclick="ckSgBagikan(' + i + ')">Bagikan</button><span class="sg-aksi-ket" id="sg-ket-' + i + '" role="status"></span></div>' +
    '<div class="sg-kepala"><div><div class="ck-dok-brand">RJD <span>APPAREL</span></div><small>Hanya untuk yang bersangkutan</small></div><div class="sg-judul">' + (ckCgResmi_() ? 'PERBANDINGAN GAJI<small>cara lama dan yang berlaku</small>' : 'CONTOH GAJI<small>skema baru</small>') + '</div></div>' +
    '<div class="cg-tanda">' + e(ckCgTanda_()) + '</div>' +
    '<div class="sg-identitas"><div><span>Nama</span><b class="sg-nama">' + e(m.nama) + '</b></div><div><span>Dihitung dari periode</span><b>' + e(m.periode) + '</b></div><div><span>Bagian</span><b>' + e(m.bagian) + '</b></div><div><span>Hari masuk</span><b>' + e(m.hadir) + '</b></div>' +
      '<div><span>Lokasi</span><b>' + e(m.lokasi) + '</b></div><div><span>Absen sampai ' + e(m.jam) + '</span><b>' + e(m.tepat) + '</b></div></div>' +
    '<div class="sg-dua"><div><h4>' + N.isi + '</h4><table class="sg-tabel" data-blok="isi">' + isi + '<tr class="sg-jumlah"><td>' + N.jumlah + '</td><td class="num">' + minus(m.total) + '</td></tr></table></div>' +
      '<div><h4>Dibanding ' + (CK_CG.data.resmi && CK_CG.data.resmi.berlaku ? 'cara lama' : 'sekarang') + '</h4><table class="sg-tabel cg-banding" data-blok="banding"><thead><tr><th scope="col"><span class="cg-sr">Hal</span></th><th scope="col">' + e(m.sumber) + '</th><th scope="col">' + N.kolom + '</th></tr></thead><tbody>' + dua("Gaji", m.kini, m.total) +
        dua("Potongan kasbon", m.kasbon ? -m.kasbon : 0, m.kasbon ? -m.kasbon : 0) + dua("Diterima", m.terimaKini, m.terima, "sg-jumlah") + '</tbody></table>' +
        (m.catatan.length ? '<h4>Catatan</h4><ul class="cg-catatan">' + m.catatan.map(function(c){ return '<li>' + e(c) + '</li>'; }).join("") + '</ul>' : '') + '</div></div>' +
    '<div class="sg-terima" data-arah="' + m.arah + '"><div><b>' + N.terima + '</b><small>' + e(m.beda) + '</small></div><div class="sg-angka">' + e(ckCgRp_(m.terima)) + '</div></div>' +
    '<div class="sg-kaki"><div>' + e(CK_CG_KAKI) + '</div><div>Dihitung SIMPRO ' + e(ckTglIndo_(CK_CG.data.dihitung)) + '</div></div></section>';
}
/** Gambar untuk HP: pelukis yang sama dengan slip gaji, dengan tanda "bukan slip gaji" di pitanya. */
function ckCgGambar_(o){
  const m = ckCgModel_(CK_CG.data, o.x), b = [], N = ckCgSebut_(), rp = function(v){ return (v < 0 ? "-" : "") + ckSgRp_(Math.abs(v)); }, ruang = CK_SG_UKUR.L - 2 * CK_SG_UKUR.PX - 14;
  const sub = function(teks){ const l = ckSgBungkus_(teks, "400 12px " + CK_SG_UKUR.F, ruang); l.forEach(function(t, i){ b.push({ t: "sub", label: t, akhir: i === l.length - 1 }); }); };
  b.push({ t: "judul", label: N.isi.toUpperCase() + " - " + m.hadir.toUpperCase() + " MASUK" });
  m.baris.forEach(function(x){ b.push({ t: "baris", label: x.label, nilai: rp(x.nilai), garis: !x.sub }); if (x.sub) sub(x.sub); });
  b.push({ t: "jumlah", label: N.jumlah, nilai: rp(m.total) });
  b.push({ t: "judul", label: ckCgResmi_() ? "DIBANDING CARA LAMA" : "DIBANDING SEKARANG", kiri: m.sumber, kanan: N.kolom });
  b.push({ t: "baris", label: "Gaji", kiri: rp(m.kini), nilai: rp(m.total) }, { t: "baris", label: "Potongan kasbon", kiri: rp(m.kasbon ? -m.kasbon : 0), nilai: rp(m.kasbon ? -m.kasbon : 0) }, { t: "jumlah", label: "Diterima", kiri: rp(m.terimaKini), nilai: rp(m.terima) });
  if (m.catatan.length) { b.push({ t: "judul", label: "CATATAN" }); m.catatan.forEach(sub); }
  return ckSgLukis_({ judul: ckCgResmi_() ? "Perbandingan gaji" : "Contoh gaji skema baru", sub: [m.nama, m.bagian, m.periode].join(" - "), tanda: "BUKAN SLIP GAJI", kotak: [N.terima, ckCgRp_(m.terima), m.beda], baris: b,
    kaki: [ckCgTanda_(), CK_CG_KAKI] });
}

/** Yang dicetak, diunduh, dan dibagikan = yang tampil. */
function ckCgTampil_(){ return ckCgCocok_(CK_CG.data.baris, CK_CG.cari).filter(function(x){ return !CK_CG.lokasi || x.lokasi === CK_CG.lokasi; }); }
function ckCgIsi_(){
  const e = rjdEscapeHtml_, ada = ckCgTampil_(), D = CK_CG.data, jenis = ckCgResmi_() ? "perbandingan-gaji-" : "contoh-gaji-";
  CK_SG_DATA = { periode: D.periode, lokasi: CK_CG.lokasi, contoh: jenis, slip: ada.map(function(x){ return { contoh: jenis, nama: x.nama, periode: D.periode, x: x }; }) };
  const n = CK_SG_DATA.slip.length, turun = ada.filter(function(x){ return x.selisih < -1000; }).length, tg = ada.filter(function(x){ return x.tarif !== undefined && !x.gol && (x.kel === "ad" || x.kel === "dk"); }).length;
  document.getElementById("ck-cg-hitung").textContent = n + " lembar" + (turun ? ", " + turun + " orang menerima lebih sedikit daripada " + (ckCgResmi_() ? "cara lama" : "sekarang") : "") + (tg ? ", " + tg + " belum punya jabatan" : "");
  Array.prototype.forEach.call(document.querySelectorAll("#ck-cg-lokasi button"), function(b){ b.setAttribute("aria-pressed", b.getAttribute("data-lokasi") === CK_CG.lokasi ? "true" : "false"); });
  document.getElementById("sg-lembar").innerHTML = n ? CK_SG_DATA.slip.map(ckCgLembarHtml_).join("") : '<div class="ck-ka-kosong" id="ck-cg-kosong">Tidak ada orang yang cocok. Ganti lokasinya atau kosongkan pencariannya.</div>';
  const zip = document.getElementById("sg-zip-btn"); zip.textContent = "Unduh semua gambar (ZIP, " + n + " lembar)"; zip.classList.toggle("hidden", n < 2); ckSgZipKet_("", false);
  const cetak = document.getElementById("ck-print-btn"); if (cetak) cetak.disabled = !n;
  if (!ckSgBisaBagi_()) Array.prototype.forEach.call(document.querySelectorAll(".sg-btn-bagi"), function(b){ b.classList.add("hidden"); });
}
function ckCgPilih(l){ if (CK_SG_ZIP_JALAN) return; CK_CG.lokasi = l; ckCgIsi_(); }
function ckCgCari(v){ if (CK_SG_ZIP_JALAN) { document.getElementById("ck-cg-cari").value = CK_CG.cari; return; } CK_CG.cari = v; ckCgIsi_(); }
function ckRenderContohGaji(D){
  const e = rjdEscapeHtml_, L = {}; CK_CG.data = D; (D.baris || []).forEach(function(x){ L[x.lokasi] = (L[x.lokasi] || 0) + 1; });
  if (D.kosong || !(D.baris || []).length) { document.getElementById("ck-isi").innerHTML = '<div class="ck-dok sg-kosong" id="sg-kosong">Belum ada yang bisa dihitung untuk periode ' + e(D.periode) + (D.kosong ? ": " + e(D.kosong) : ".") + '</div>'; return; }
  const dicoba = ckCgDicoba_(D), awas = [], resmi = ckCgResmi_(), judul = resmi ? "Perbandingan gaji cara lama dan yang berlaku" : "Contoh gaji skema baru";
  if (resmi && !dicoba.length && D.resmi.ada && D.resmi.ada.slip) awas.push(["slip", 'Ini lembar pembanding. Slip gajinya sudah jadi: <a href="/p/cetak.html?jenis=slipgaji&amp;periode=' + encodeURIComponent(D.periode) + '">buka slip gaji</a>.']);
  if (D.luar) awas.push(["luar", "Periode " + e(CK_SG_PERIODE) + " tidak bisa dihitung, jadi yang tampil periode " + e(D.periode) + "."]);
  if (D.berjalan) awas.push(["berjalan", "Periode ini belum selesai. Angkanya baru sampai " + e(ckTglIndo_(D.dihitungSampai)) + ", jadi belum cocok untuk dibagikan."]);
  if (dicoba.length) awas.push(["dicoba", "Memakai angka percobaan: " + e(dicoba.join(", ")) + ". Angka itu ikut ditulis di tiap lembar."]);
  document.getElementById("ck-isi").innerHTML = '<div class="ck-ka-alat ck-no-print" id="ck-cg-alat"><h2>' + judul + ', periode ' + e(D.periode) + '</h2><div class="ck-ka-lokasi" id="ck-cg-lokasi" role="group" aria-label="Lokasi">' +
    [["", D.baris.length]].concat(Object.keys(L).filter(Boolean).sort().map(function(l){ return [l, L[l]]; })).map(function(x){ return '<button type="button" data-lokasi="' + e(x[0]) + '" onclick="ckCgPilih(this.getAttribute(\'data-lokasi\'))">' + (x[0] ? e(x[0]) : "Semua lokasi") + ' <span>' + x[1] + '</span></button>'; }).join("") + '</div>' +
    '<div class="ck-ka-baris"><input id="ck-cg-cari" type="search" placeholder="Nama, pisahkan dengan koma" aria-label="Cari nama" value="' + e(CK_CG.cari) + '" oninput="ckCgCari(this.value)"/><b id="ck-cg-hitung" role="status"></b></div>' +
    '<div class="sg-bilah-aksi"><button type="button" class="sg-btn" id="sg-zip-btn" onclick="ckSgUnduhSemua()"></button><span class="sg-aksi-ket" id="sg-zip-ket" role="status"></span></div>' +
    '<p>Yang dicetak dan diunduh hanya lembar yang tampil di bawah, dua lembar per kertas A4.</p>' + awas.map(function(a){ return '<div class="ck-ka-awas" data-awas="' + a[0] + '">' + a[1] + '</div>'; }).join("") + '</div>' +
    '<div class="sg-lembar" id="sg-lembar"></div>';
  document.title = judul + " " + D.periode + " -- RJD Apparel"; ckCgIsi_();
}

/**
 * ============================================================
 * REKAP GAJI -- ?jenis=rekapgaji&periode=2026%2012   (Femri 1 Jan 2027: "supaya bisa di-download ke Excel atau PDF", lalu "supaya nanti bisa di-upload ke payroll BCA"; butuh gs cara-bayar-gaji.js)
 * ============================================================
 * Satu tabel per periode, satu baris per slip: isi gajinya, potongan kasbon, yang diterima, dan cara bayarnya. Kolomnya dari model baris yang sama dengan slip gaji (ckSgModel_), jadi rekap dan
 * slipnya tidak pernah berbeda angka; baris yang rinciannya tidak berjumlah bruto mendapat kolom "Lainnya", tidak hilang diam-diam.
 * Dikelompokkan per lokasi, per divisi, atau per divisi yang dirinci lagi per lokasi (Femri 2 Jan 2027): dari pilihan di atas rekapnya atau ?kelompok=divisi yang dibawa halaman Gaji. Pilihannya menentukan baris kelompok dan urutan
 * barisnya, di kertas dan di Excel; angkanya tidak ikut berubah.
 *   PDF    = dialog cetak peramban, kertas mendatar.
 *   Excel  = .xlsx yang ditulis di sini (pembungkus ZIP milik gambar slip, tanpa pustaka). Jumlahnya rumus, nilainya ikut disimpan.
 *   Payroll BCA (getPayrollGaji): disiapkan dulu dan disebut siapa yang TIDAK ikut, baru bisa diunduh. Nomor rekening lengkap hanya ada di berkasnya, tidak pernah digambar di halaman. Yang
 *            belum dan yang sudah dibayar tidak pernah satu berkas. Yang ditransfer sebagian masuk sebesar yang ditransfer.
 *   Lewat rekening orang lain (Femri 2 Jan 2027, "gabung dengan Lestari"): ditandai server (b.lewat, cbgLewat_). Keterangan transfernya nama karyawannya, bukan periodenya, supaya pemilik rekening tahu uang siapa
 *            yang masuk; dan ada tanda terima untuk dicetak: satu daftar untuk pemilik rekening, lalu satu potongan per orang. Potongannya terpisah karena jumlah gaji seseorang tidak untuk dibaca yang lain.
 *            Kolomnya yang diminta aplikasi konverter BCA; urutannya dicocokkan di aplikasi itu. Nomor transaksinya dari nomor slip (ckRkgNomorTrx_).
 */
const CK_RKG_URUT = ["Upah jahit", "Upah harian tugas lain", "Tambahan jaminan", "Tambahan sampai upah dasar", "Fee kepala line", "Upah harian", "Tunjangan penyesuaian", "Potongan jam", "Bagian omset", "Uang tepat waktu", "Lembur", "Cuti", "Bonus bersama",
  "Upah kehadiran", "Upah produktivitas", "Tunjangan", "Penyesuaian", "Tambahan", "Fee leader"];
const CK_RKG_AKHIR = ["Lainnya", "Tanpa rincian", "Sudah dibayar sebelumnya"];
const CK_RKG_SEBAGIAN = "Transfer sebagian";
const CK_RKG_CARA = ["Transfer", CK_RKG_SEBAGIAN, "Tunai", "Ditabung"];
const CK_RKG_KET_MAKS = 18;   // batas kolom Remark di petunjuk aplikasi konverter BCA
/** Divisi tiap jabatan, urut seperti tampilnya. Sama dengan UP_DIVISI di halaman Gaji dan GM_DIVISI di server (gaji-mandiri.js): ketiganya diubah bersama; jalan311 dan jalan312 membandingkannya. */
const CK_RKG_DIVISI = {
  "Sewing": ["Operator jahit", "Kepala line", "Kepala line harian", "Asisten kepala line"], "Cutting": ["Potong", "Gelar kain, loading", "Pola dan sampel", "Kepala cutting"],
  "Finishing": ["QC", "Steaming, lubang dan pasang kancing", "Trimming, lipat, packing", "Koordinator finishing"], "Helper": ["Helper"],
  "Admin & Manajemen": ["Admin produksi", "Finance", "PPIC", "Gudang", "Penjahit sampel", "Staf perencanaan", "Kepala produksi"]
};
const CK_RKG_TANPA = "Belum diketahui";
/** Pilihan kelompok: [kunci, tulisan, tingkatnya dari luar ke dalam]. Yang pertama bawaannya. */
const CK_RKG_KELOMPOK = [["lokasi", "Per lokasi", ["lokasi"]], ["divisi", "Per divisi", ["divisi"]], ["divisi-lokasi", "Per divisi dan lokasi", ["divisi", "lokasi"]]];
let CK_RKG = null;   // { d, baris, kolom, kelompok: kunci CK_RKG_KELOMPOK, tingkat: ["divisi", "lokasi"], payroll, sibuk }

/** Divisi satu slip: dari jabatannya; yang belum berjabatan, dan slip dari hitungan lama, memakai divisi yang tertulis di slipnya. Aturannya sama dengan upDivisi_ di halaman Gaji. */
function ckRkgDivisi_(o){
  const x = o.skema && o.skema.x, jabatan = !x ? "" : x.gol ? x.gol[0] : x.kel === "op" || x.kel === "kl" ? "Operator jahit" : "", tertulis = String((x && x.divisi) || o.bagian || "").trim(), D = Object.keys(CK_RKG_DIVISI);
  return D.filter(function(d){ return CK_RKG_DIVISI[d].indexOf(jabatan) !== -1; })[0] || D.filter(function(d){ return d.toLowerCase() === tertulis.toLowerCase(); })[0] || tertulis || CK_RKG_TANPA;
}
/** Isi tiap kelompok, urut seperti tampilnya: divisi menurut daftarnya, lokasi menurut abjad, yang belum diketahui paling bawah. */
function ckRkgGrup_(baris, apa){
  const D = apa === "divisi" ? Object.keys(CK_RKG_DIVISI) : [], letak = function(g){ const i = D.indexOf(g); return g === CK_RKG_TANPA ? D.length + 1 : i === -1 ? D.length : i; };
  return baris.map(function(b){ return b[apa]; }).filter(function(g, i, a){ return a.indexOf(g) === i; }).sort(function(a, b){ return letak(a) - letak(b) || a.localeCompare(b, "id"); })
    .map(function(g){ return { nama: g, isi: baris.filter(function(b){ return b[apa] === g; }) }; });
}
/** Baris diurutkan menurut kelompoknya, lalu nama: urutan ini juga yang dipakai Excel. */
function ckRkgUrut_(R, apa){
  const p = CK_RKG_KELOMPOK.filter(function(x){ return x[0] === apa; })[0] || CK_RKG_KELOMPOK[0]; R.kelompok = p[0]; R.tingkat = p[2]; R.baris.sort(function(a, b){ return a.nama.localeCompare(b.nama, "id", { sensitivity: "base" }); });
  R.tingkat.slice().reverse().forEach(function(t){ R.baris = ckRkgGrup_(R.baris, t).reduce(function(s, g){ return s.concat(g.isi); }, []); }); return R;
}

function ckRkgCara_(o){ return o.belum ? (o.rencana || "belum dipilih") : o.cara === "tunai" ? "Tunai" : o.cara === "ditabung" ? "Ditabung" : o.cara === "sebagian" ? CK_RKG_SEBAGIAN : "Transfer"; }
/** Bagian dari yang diterima yang ditabung, jadi tidak keluar dari bank. */
function ckRkgTabung_(o, cara, terima){ return cara === "Ditabung" ? terima : cara === CK_RKG_SEBAGIAN ? Number(o.belum ? o.rencanaTabung : o.titipan) || 0 : 0; }
function ckRkgBulat_(n){ return Math.round(n * 100) / 100; }
function ckRkgSusun_(d){
  const ada = {}, letak = function(k){ const i = CK_RKG_URUT.indexOf(k), j = CK_RKG_AKHIR.indexOf(k); return i !== -1 ? i : j !== -1 ? 1000 + j : 500; };
  const baris = (d.slip || []).map(function(o){
    const m = ckSgModel_(o), isi = {}; let jml = 0;
    m.pendapatan.forEach(function(x){ if (!x.nilai) return; isi[x.label] = ckRkgBulat_((isi[x.label] || 0) + x.nilai); jml += x.nilai; });
    const sisa = ckRkgBulat_(m.bruto - jml); if (sisa) { const k = m.pendapatan.length ? "Lainnya" : "Tanpa rincian"; isi[k] = ckRkgBulat_((isi[k] || 0) + sisa); }
    Object.keys(isi).forEach(function(k){ ada[k] = true; });
    return { idSlip: o.idSlip, idGajian: o.idGajian || "", nama: String(o.nama || ""), bagian: String(m.bagian || ""), divisi: ckRkgDivisi_(o), lokasi: String(o.lokasi || "").trim() || CK_RKG_TANPA, hadir: Number(o.hadir) || 0, isi: isi, bruto: m.bruto, potongan: m.potongan, bulat: m.pembulatan, terima: m.diterima, cara: ckRkgCara_(o), tabung: ckRkgTabung_(o, ckRkgCara_(o), m.diterima), belum: !!o.belum, tanggal: o.belum ? "" : String(o.tanggalBayar || "") };
  });
  return { d: d, baris: baris, kolom: Object.keys(ada).sort(function(a, b){ return letak(a) - letak(b) || a.localeCompare(b, "id"); }), payroll: null, sibuk: false };
}
function ckRkgJumlah_(daftar, kolom){
  const j = { orang: daftar.length, hadir: 0, isi: {}, bruto: 0, potongan: 0, bulat: 0, terima: 0, tabung: 0 }; kolom.forEach(function(k){ j.isi[k] = 0; });
  daftar.forEach(function(b){ kolom.forEach(function(k){ j.isi[k] = ckRkgBulat_(j.isi[k] + (b.isi[k] || 0)); }); ["hadir", "bruto", "potongan", "bulat", "terima", "tabung"].forEach(function(k){ j[k] = ckRkgBulat_(j[k] + b[k]); }); }); return j;
}
/** Kolom tabel dan Excel: [judul, jenis, ambil(baris), kunci]. jenis: teks | angka. */
function ckRkgKolom_(R){
  return [["Nama", "teks", function(b){ return b.nama; }], ["Bagian", "teks", function(b){ return b.bagian; }], ["Divisi", "teks", function(b){ return b.divisi; }], ["Lokasi", "teks", function(b){ return b.lokasi; }], ["Hari", "angka", function(b){ return b.hadir; }, "hadir"]]
    .concat(R.kolom.map(function(k){ return [k, "angka", function(b){ return b.isi[k] || 0; }, "isi:" + k]; }), [["Gaji", "angka", function(b){ return b.bruto; }, "bruto"], ["Potongan kasbon", "angka", function(b){ return -b.potongan; }, "potongan"]],
      R.baris.some(function(b){ return b.bulat; }) ? [["Pembulatan", "angka", function(b){ return b.bulat; }, "bulat"]] : [], [["Diterima", "angka", function(b){ return b.terima; }, "terima"]],
      R.baris.some(function(b){ return b.cara === CK_RKG_SEBAGIAN; }) ? [["Ditabung", "angka", function(b){ return b.tabung; }, "tabung"]] : [], [["Cara bayar", "teks", function(b){ return b.cara; }], ["Tanggal bayar", "teks", function(b){ return b.belum ? "belum dibayar" : ckTglIndo_(b.tanggal); }]]);
}
function ckRkgNilai_(j, k){ return k.slice(0, 4) === "isi:" ? j.isi[k.slice(4)] : k === "potongan" ? -j.potongan : j[k]; }
function ckRkgTabelHtml_(R){
  const e = rjdEscapeHtml_, tampil = R.tingkat.filter(function(t){ return ckRkgGrup_(R.baris, t).length > 1; }), ada = function(t){ return tampil.indexOf(t) !== -1; };   // yang isinya hanya satu tidak diberi baris kelompok, tetapi jadi kolom
  // yang sama di semua baris tidak diulang per baris: lokasi atau divisinya sudah di baris kelompok, "belum dibayar" sudah di kepala dokumen. Excel-nya tetap lengkap.
  const K = ckRkgKolom_(R).filter(function(k){ return !(k[0] === "Lokasi" && ada("lokasi")) && !(k[0] === "Divisi" && (ada("divisi") || R.tingkat.indexOf("divisi") === -1)) && !(k[0] === "Tanggal bayar" && R.baris.every(function(b){ return b.belum; })); }), depan = K.findIndex(function(k){ return k[0] === "Hari"; }), ang = function(v){ return v ? (v < 0 ? "&minus;" : "") + ckSgRp_(Math.abs(v)) : "&ndash;"; }, tebal = { Gaji: 1, Diterima: 1 };
  const jumlah = function(kelas, judul, j){ return '<tr class="' + kelas + '">' + K.map(function(k, i){ return i === 0 ? '<th scope="row" colspan="' + depan + '">' + judul + '</th>' : i < depan ? '' : k[1] === "angka" ? '<td class="num">' + ang(ckRkgNilai_(j, k[3])) + '</td>' : '<td></td>'; }).join("") + '</tr>'; };
  return '<div class="rkg-gulir"><table class="rkg-tabel" id="rkg-tabel"><thead><tr>' + K.map(function(k){ return '<th scope="col"' + (k[1] === "angka" ? ' class="num"' : '') + '>' + e(k[0]) + '</th>'; }).join("") + '</tr></thead>' + (tampil.length ? ckRkgGrup_(R.baris, tampil[0]) : [{ isi: R.baris }]).map(function(g){
    const kepala = function(i, x){ return tampil[i] ? jumlah(i ? "rkg-sub" : "rkg-grup", e(x.nama === CK_RKG_TANPA ? (tampil[i] === "divisi" ? "Divisi" : "Lokasi") + " belum diketahui" : x.nama) + ' <span>' + x.isi.length + ' orang</span>', ckRkgJumlah_(x.isi, R.kolom)) : ''; };
    return '<tbody>' + kepala(0, g) + (tampil[1] ? ckRkgGrup_(g.isi, tampil[1]) : [g]).map(function(s){ return (tampil[1] ? kepala(1, s) : '') + s.isi.map(function(b){ return '<tr data-slip="' + e(b.idSlip) + '">' + K.map(function(k){ const v = k[2](b); return k[1] === "angka" ? '<td class="num' + (tebal[k[0]] ? ' rkg-tebal' : '') + '">' + ang(v) + '</td>' : '<td>' + e(v) + '</td>'; }).join("") + '</tr>'; }).join(""); }).join("") + '</tbody>';
  }).join("") + '<tbody>' + jumlah("rkg-total", 'Jumlah <span>' + R.baris.length + ' orang</span>', ckRkgJumlah_(R.baris, R.kolom)) + '</tbody></table></div>';
}
/** Jumlah per cara bayar: yang dicocokkan dengan uang keluar. */
function ckRkgPerCara_(R){
  const cara = CK_RKG_CARA.concat(R.baris.map(function(b){ return b.cara; }).filter(function(c, i, a){ return CK_RKG_CARA.indexOf(c) === -1 && a.indexOf(c) === i; }));
  return cara.map(function(c){ const isi = R.baris.filter(function(b){ return b.cara === c; }); return { cara: c, orang: isi.length, terima: ckRkgBulat_(isi.reduce(function(s, b){ return s + b.terima; }, 0)), tabung: ckRkgBulat_(isi.reduce(function(s, b){ return s + b.tabung; }, 0)) }; }).filter(function(x){ return x.orang; });
}
function ckRkgPilihan_(R){
  const p = [], id = {}, bank = function(b){ return b.cara === "Transfer" || b.cara === CK_RKG_SEBAGIAN; }; if (R.baris.some(function(b){ return b.belum && bank(b); })) p.push(["", "Yang belum dibayar"]);
  R.baris.forEach(function(b){ if (!b.belum && bank(b) && b.idGajian && !id[b.idGajian]) { id[b.idGajian] = true; p.push([b.idGajian, "Sudah dibayar " + ckTglIndo_(b.tanggal) + " (" + b.idGajian + ")"]); } });
  return p;
}
function ckRenderRekapGaji(d){
  const e = rjdEscapeHtml_, R = CK_RKG = ckRkgUrut_(ckRkgSusun_(d), ckGetQueryParam("kelompok")), J = ckRkgJumlah_(R.baris, R.kolom), belum = R.baris.filter(function(b){ return b.belum; }).length, periode = R.baris.length ? ckSgPeriodeTeks_(d.slip[0]) : d.periode;
  ckLcfHalaman_(R.baris.length > 0); document.title = "Rekap gaji " + d.periode + " -- RJD Apparel";
  if (!R.baris.length) { document.getElementById("ck-isi").innerHTML = '<div class="ck-dok sg-kosong" id="sg-kosong">Belum ada slip gaji untuk periode ' + e(d.periode) + '. Slipnya dibuat di halaman Gaji.</div>'; return; }
  const P = ckRkgPilihan_(R), cara = ckRkgPerCara_(R), kotak = function(k, l, v, s){ return '<div data-kotak="' + k + '"><span>' + l + '</span><b>' + v + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</div>'; };
  document.getElementById("ck-isi").innerHTML = '<div class="ck-ka-alat ck-no-print" id="rkg-alat"><h2>Rekap gaji, periode ' + e(d.periode) + '</h2><p>' + (belum ? (belum === R.baris.length ? 'Semuanya belum dibayar.' : belum + ' dari ' + R.baris.length + ' orang belum dibayar.') : 'Semuanya sudah dibayar.') + ' Untuk PDF: tombol Cetak di atas, lalu pilih Simpan sebagai PDF. Kertasnya sudah mendatar.</p>' +
    '<div class="sg-bilah-aksi"><button type="button" class="sg-btn" id="rkg-excel" onclick="ckRkgExcel()">Unduh Excel</button><label class="rkg-pilih">Kelompok <select id="rkg-kelompok" onchange="ckRkgKelompok(this.value)">' + CK_RKG_KELOMPOK.map(function(x){ return '<option value="' + x[0] + '"' + (R.kelompok === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join("") + '</select></label>' + (P.length > 1 ? '<label class="rkg-pilih">Berkas payroll untuk <select id="rkg-untuk" onchange="ckRkgGanti()">' + P.map(function(x){ return '<option value="' + e(x[0]) + '">' + e(x[1]) + '</option>'; }).join("") + '</select></label>' : '') +
      (P.length ? '<button type="button" class="sg-btn" id="rkg-bca" onclick="ckRkgSiapkan()">Siapkan berkas payroll BCA</button>' : '') + '<span class="sg-aksi-ket" id="rkg-ket" role="status"></span></div><div id="rkg-payroll"></div>' +
    (d.peringatan || []).map(function(x){ return '<div class="ck-ka-awas">' + e(x) + '</div>'; }).join("") + '</div>' +
    '<div class="ck-dok rkg-dok" id="rkg-dok">' + ckHeaderHtml("REKAP GAJI", "Periode " + e(periode), "Dicetak " + e(ckTglIndo_(d.dicetak || "")) + (belum === R.baris.length ? ", belum dibayar" : "")) +
    '<div class="rkg-ringkas" id="rkg-ringkas">' + kotak("gaji", "Gaji", ckCgRp_(J.bruto), J.orang + " orang") + kotak("potongan", "Potongan kasbon", ckCgRp_(-J.potongan)) + kotak("terima", "Diterima", ckCgRp_(J.terima)) + cara.map(function(c){ const s = c.cara === CK_RKG_SEBAGIAN; return kotak("cara-" + c.cara, e(c.cara), ckCgRp_(s ? c.terima - c.tabung : c.terima), c.orang + " orang" + (s ? ", " + ckCgRp_(c.tabung) + " lagi ditabung" : "")); }).join("") + '</div>' +
    ckRkgTabelHtml_(R) + '<div class="ck-dok-ttd rkg-ttd"><div class="kolom">Disiapkan oleh,<div class="garis"></div><div class="nama-ttd">Keuangan</div></div><div class="kolom">Disetujui oleh,<div class="garis"></div><div class="nama-ttd">Pemilik</div></div></div></div>';
}
/** Hanya tabelnya yang digambar lagi: berkas payroll yang sudah disiapkan tetap di tempatnya. Alamatnya ikut, supaya pilihannya bertahan waktu halamannya dimuat ulang. */
function ckRkgKelompok(apa){
  if (!CK_RKG) return; ckRkgUrut_(CK_RKG, apa); document.querySelector("#rkg-dok .rkg-gulir").outerHTML = ckRkgTabelHtml_(CK_RKG); ckRkgKet_("");
  try { const u = new URL(location.href); if (CK_RKG.kelompok !== CK_RKG_KELOMPOK[0][0]) u.searchParams.set("kelompok", CK_RKG.kelompok); else u.searchParams.delete("kelompok"); history.replaceState(history.state, "", u); } catch (err) { console.warn("Alamat rekap tidak bisa diperbarui:", err); }
}
function ckRkgKet_(teks, galat){ const k = document.getElementById("rkg-ket"); if (k) { k.textContent = teks || ""; k.className = "sg-aksi-ket" + (galat ? " sg-galat" : ""); } }
function ckRkgUnduh_(blob, nama){ const u = URL.createObjectURL(blob), a = document.createElement("a"); a.href = u; a.download = nama; a.className = "hidden"; document.body.appendChild(a); a.click(); setTimeout(function(){ a.remove(); URL.revokeObjectURL(u); }, 4000); }

// ---------------------------------------------------------------- Excel
const CK_RKG_GAYA = { biasa: 0, judul: 1, kepala: 2, angka: 3, angkaTebal: 4, tebal: 5, teks: 6 };
function ckRkgHuruf_(n){ let s = ""; for (let i = n + 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; }
function ckRkgXml_(s){ return rjdEscapeHtml_(String(s === null || s === undefined ? "" : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")); }
/** Satu sel: teks, angka, atau { f: rumus, v: nilainya }. Nomor rekening dikirim sebagai teks, jadi nol di depannya tetap ada. */
function ckRkgSel_(v, kolom, baris, gaya){
  const r = ' r="' + ckRkgHuruf_(kolom) + baris + '"' + (gaya ? ' s="' + gaya + '"' : '');
  if (v === null || v === undefined || v === "") return gaya ? '<c' + r + '/>' : '';
  if (typeof v === "object") return '<c' + r + '><f>' + ckRkgXml_(v.f) + '</f><v>' + v.v + '</v></c>';
  return typeof v === "number" ? '<c' + r + '><v>' + v + '</v></c>' : '<c' + r + ' t="inlineStr"><is><t xml:space="preserve">' + ckRkgXml_(v) + '</t></is></c>';
}
/** lembar = [{ nama, lebar: [..], beku: [kolom, baris], saring: "A4:S75", baris: [[nilai, gaya], ...] per baris }] -> Blob .xlsx */
function ckRkgXlsx_(lembar, kini){
  const enk = new TextEncoder(), kepala = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/', berkas = [], tambah = function(nama, isi){ berkas.push({ nama: nama, data: enk.encode(kepala + isi) }); };
  tambah("[Content_Types].xml", '<Types xmlns="' + NS + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    lembar.map(function(l, i){ return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join("") + '</Types>');
  tambah("_rels/.rels", '<Relationships xmlns="' + NS + 'package/2006/relationships"><Relationship Id="rId1" Type="' + NS + 'officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  tambah("xl/workbook.xml", '<workbook xmlns="' + NS + 'spreadsheetml/2006/main" xmlns:r="' + NS + 'officeDocument/2006/relationships"><sheets>' + lembar.map(function(l, i){ return '<sheet name="' + ckRkgXml_(l.nama) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join("") + '</sheets>' +
    (lembar.some(function(l){ return l.saring; }) ? '<definedNames>' + lembar.map(function(l, i){ return l.saring ? '<definedName name="_xlnm._FilterDatabase" localSheetId="' + i + '" hidden="1">\'' + ckRkgXml_(l.nama) + '\'!' + l.saring.replace(/([A-Z]+)(\d+)/g, "$$$1$$$2") + '</definedName>' : ''; }).join("") + '</definedNames>' : '') + '</workbook>');
  tambah("xl/_rels/workbook.xml.rels", '<Relationships xmlns="' + NS + 'package/2006/relationships">' + lembar.map(function(l, i){ return '<Relationship Id="rId' + (i + 1) + '" Type="' + NS + 'officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join("") +
    '<Relationship Id="rId' + (lembar.length + 1) + '" Type="' + NS + 'officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
  tambah("xl/styles.xml", '<styleSheet xmlns="' + NS + 'spreadsheetml/2006/main"><fonts count="3"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font><font><b/><sz val="13"/><name val="Arial"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF0EBE0"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="3" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>');
  lembar.forEach(function(l, i){
    const B = l.beku;
    tambah("xl/worksheets/sheet" + (i + 1) + ".xml", '<worksheet xmlns="' + NS + 'spreadsheetml/2006/main">' + (l.mendatar ? '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' : '') + '<sheetViews><sheetView workbookViewId="0">' + (B ? '<pane' + (B[0] ? ' xSplit="' + B[0] + '"' : '') + ' ySplit="' + B[1] + '" topLeftCell="' + ckRkgHuruf_(B[0]) + (B[1] + 1) + '" activePane="' + (B[0] ? "bottomRight" : "bottomLeft") + '" state="frozen"/>' : '') + '</sheetView></sheetViews>' +
      '<cols>' + l.lebar.map(function(w, n){ return '<col min="' + (n + 1) + '" max="' + (n + 1) + '" width="' + w + '" customWidth="1"/>'; }).join("") + '</cols><sheetData>' + l.baris.map(function(b, n){ return '<row r="' + (n + 1) + '">' + b.map(function(s, k){ return s ? ckRkgSel_(s[0], k, n + 1, s[1]) : ''; }).join("") + '</row>'; }).join("") + '</sheetData>' +
      (l.saring ? '<autoFilter ref="' + l.saring + '"/>' : '') + (l.mendatar ? '<pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>' : '') + '</worksheet>');
  });
  return new Blob([ckSgZip_(berkas, kini)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
function ckRkgExcelIsi_(R){
  const G = CK_RKG_GAYA, K = ckRkgKolom_(R), J = ckRkgJumlah_(R.baris, R.kolom), awal = 5, akhir = awal + R.baris.length - 1, h = ckRkgHuruf_, letak = function(nama){ return K.findIndex(function(k){ return k[0] === nama; }); }, iGaji = letak("Gaji"), iTerima = letak("Diterima"), iCara = letak("Cara bayar"), iHari = letak("Hari"), iTabung = letak("Ditabung");
  const isi = R.baris.map(function(b, n){ const r = awal + n; return K.map(function(k, i){ const v = k[2](b); return i === iGaji && iGaji > iHari + 1 ? [{ f: "SUM(" + h(iHari + 1) + r + ":" + h(iGaji - 1) + r + ")", v: v }, G.angka] : i === iTerima ? [{ f: "SUM(" + h(iGaji) + r + ":" + h(iTerima - 1) + r + ")", v: v }, G.angkaTebal] : [v, k[1] === "angka" ? G.angka : G.biasa]; }); });
  const total = K.map(function(k, i){ return i === 0 ? ["Jumlah", G.tebal] : k[1] === "angka" ? [{ f: "SUM(" + h(i) + awal + ":" + h(i) + akhir + ")", v: ckRkgNilai_(J, k[3]) }, G.angkaTebal] : null; });
  const rekap = { nama: "Rekap gaji", mendatar: true, beku: [1, awal - 1], saring: "A" + (awal - 1) + ":" + h(K.length - 1) + akhir, lebar: K.map(function(k, i){ return i === 0 ? 26 : i === 1 ? 24 : k[0] === "Divisi" ? 18 : k[1] === "angka" ? (i === iHari ? 7 : 13) : 14; }),
    baris: [[["Rekap gaji RJD Apparel, periode " + ckSgPeriodeTeks_(R.d.slip[0]), G.judul]], [["Dari SIMPRO " + ckTglIndo_(R.d.dicetak || "") + ". Jumlah dalam rupiah.", G.biasa]], [], K.map(function(k){ return [k[0], G.kepala]; })].concat(isi, [total]) };
  const rentang = function(i){ return "'Rekap gaji'!$" + h(i) + "$" + awal + ":$" + h(i) + "$" + akhir; }, kelompok = function(judul, kolom, daftar){
    return [[[judul, G.kepala], ["Orang", G.kepala], ["Gaji", G.kepala], ["Potongan kasbon", G.kepala], ["Diterima", G.kepala]].concat(iTabung === -1 ? [] : [["Ditabung", G.kepala]])].concat(daftar.map(function(x, n){ return [[x.nama, G.biasa], [{ f: "COUNTIF(" + rentang(kolom) + ",A" + x.baris + ")", v: x.orang }, G.angka]].concat([["bruto", iGaji], ["potongan", letak("Potongan kasbon")], ["terima", iTerima]].concat(iTabung === -1 ? [] : [["tabung", iTabung]]).map(function(k){ return [{ f: "SUMIF(" + rentang(kolom) + ",A" + x.baris + "," + rentang(k[1]) + ")", v: ckRkgNilai_(x.jumlah, k[0]) }, G.angka]; })); }));
  };
  const satu = function(nama, isi, baris){ const j = ckRkgJumlah_(isi, []); return { nama: nama, orang: j.orang, jumlah: j, baris: baris }; };
  const perCara = ckRkgPerCara_(R).map(function(c, n){ return satu(c.cara, R.baris.filter(function(b){ return b.cara === c.cara; }), 4 + n); }), mulaiDivisi = 4 + perCara.length + 2, perDivisi = ckRkgGrup_(R.baris, "divisi").map(function(g, n){ return satu(g.nama, g.isi, mulaiDivisi + n); });
  const mulai = mulaiDivisi + perDivisi.length + 2, perLokasi = ckRkgGrup_(R.baris, "lokasi").map(function(g, n){ return satu(g.nama, g.isi, mulai + n); });
  // lembar ketiga: satu baris per pasangan divisi dan lokasi, bisa disaring; jumlahnya rumus dua syarat
  const kunci = [letak("Divisi"), letak("Lokasi")], pasang = []; ckRkgGrup_(R.baris, "divisi").forEach(function(g){ ckRkgGrup_(g.isi, "lokasi").forEach(function(s){ pasang.push({ divisi: g.nama, lokasi: s.nama, jumlah: ckRkgJumlah_(s.isi, []) }); }); });
  const syarat = function(r){ return kunci.map(function(k, i){ return rentang(k) + "," + h(i) + r; }).join(","); }, NILAI = [["Gaji", "bruto", iGaji], ["Potongan kasbon", "potongan", letak("Potongan kasbon")], ["Diterima", "terima", iTerima]], ujung = 3 + pasang.length;
  const gabung = { nama: "Divisi dan lokasi", beku: [0, 3], saring: "A3:F" + ujung, lebar: [22, 18, 10, 18, 18, 18], baris: [[["Gaji per divisi dan lokasi, periode " + R.d.periode, G.judul]], [], ["Divisi", "Lokasi", "Orang"].concat(NILAI.map(function(x){ return x[0]; })).map(function(x){ return [x, G.kepala]; })]
    .concat(pasang.map(function(x, n){ const r = 4 + n; return [[x.divisi, G.biasa], [x.lokasi, G.biasa], [{ f: "COUNTIFS(" + syarat(r) + ")", v: x.jumlah.orang }, G.angka]].concat(NILAI.map(function(k){ return [{ f: "SUMIFS(" + rentang(k[2]) + "," + syarat(r) + ")", v: ckRkgNilai_(x.jumlah, k[1]) }, G.angka]; })); }),
      [[["Jumlah", G.tebal], null].concat([J.orang].concat(NILAI.map(function(k){ return ckRkgNilai_(J, k[1]); })).map(function(v, i){ return [{ f: "SUM(" + h(i + 2) + "4:" + h(i + 2) + ujung + ")", v: v }, G.angkaTebal]; }))]) };
  return [rekap, { nama: "Ringkasan", lebar: [26, 10, 18, 18, 18, 18], baris: [[["Ringkasan gaji, periode " + R.d.periode, G.judul]], []].concat(kelompok("Cara bayar", iCara, perCara), [[]], kelompok("Divisi", letak("Divisi"), perDivisi), [[]], kelompok("Lokasi", letak("Lokasi"), perLokasi)) }, gabung];
}
function ckRkgNama_(awalan, ujung){ const aman = function(s){ return String(s || "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); }; return awalan + aman(CK_RKG.d.periode) + (ujung ? "-" + aman(ujung) : "") + ".xlsx"; }
function ckRkgExcel(){
  if (!CK_RKG || !CK_RKG.baris.length) return;
  try { const nama = ckRkgNama_("rekap-gaji-"); ckRkgUnduh_(ckRkgXlsx_(ckRkgExcelIsi_(CK_RKG)), nama); ckRkgKet_("Diunduh: " + nama, false); } catch (err) { console.error("Excel gagal dibuat:", err); ckRkgKet_("Excel gagal dibuat: " + (err && err.message ? err.message : err), true); }
}

// ---------------------------------------------------------------- payroll BCA
function ckRkgPayrollHtml_(p){
  const e = rjdEscapeHtml_, siapa = function(d){ return d.map(function(x){ return e(x); }).join(", "); }, awas = [];
  if (p.tanpa.length) awas.push(["tanpa", '<b>' + p.tanpa.length + ' orang belum punya nomor rekening</b>, jadi tidak ikut: ' + siapa(p.tanpa.map(function(x){ return x[0] + " (" + ckCgRp_(x[1]) + ")"; })) + '. Isi di halaman Gaji, Pengaturan gaji, Rekening.']);
  if (p.lain.length) awas.push(["lain", '<b>' + p.lain.length + ' orang rekeningnya bukan BCA</b>, jadi ditransfer terpisah: ' + siapa(p.lain.map(function(x){ return x.nama + " (" + x.bank + ", " + ckCgRp_(x.jumlah) + ")"; })) + '.']);
  (p.bentrok || []).forEach(function(x){ awas.push(["bentrok", '<b>Nomor rekening berakhiran ' + e(x[1]) + ' dipakai ' + siapa(x[0]) + ', tetapi nama pemiliknya ditulis berbeda</b>. Salah satunya keliru. Di halaman Gaji ketuk nama orangnya, tekan Ubah rekening, lalu tulis nama pemilik yang sebenarnya.']); });
  if (p.ditolak) awas.push(["ditolak", '<b>' + p.ditolak + ' slip belum bisa dibayar</b>, jadi tidak ikut. Sebabnya ada di halaman Gaji.']);
  return '<div class="rkg-payroll" data-dibayar="' + (p.dibayar ? 1 : 0) + '"><p><b id="rkg-pay-jumlah">' + p.baris.length + ' orang, ' + ckCgRp_(p.jumlah) + '</b> ' + (p.baris.length ? 'masuk berkas payroll' + (p.dibayar ? ', untuk gajian yang sudah dicatat dibayar' : '') + '.' : 'yang bisa masuk berkas payroll.') + '</p>' +
    (p.baris.length ? '<div class="sg-bilah-aksi"><button type="button" class="sg-btn sg-btn-utama" id="rkg-pay-unduh" onclick="ckRkgPayrollUnduh()">Unduh berkas (' + p.baris.length + ' orang)</button></div><p>Isinya Excel berisi nomor rekening lengkap. Buka lewat aplikasi konverter BCA untuk dijadikan berkas unggahan KlikBCA Bisnis, dan cocokkan jumlahnya sebelum disetujui. Nomor transaksinya dari nomor slip, jadi tetap sama walau diunduh lagi. Kalau BCA menolak karena nomornya sudah dipakai, slip itu sudah pernah dikirim. Slip yang dibuat ulang bernomor baru dan tidak akan ditolak, jadi periksa dulu Status Transaksi KlikBCA sebelum mengunggah lagi.</p>' : '') +
    awas.map(function(a){ return '<div class="ck-ka-awas" data-awas="' + a[0] + '">' + a[1] + '</div>'; }).join("") + ckRkgLewatHtml_(p) + '</div>';
}
/**
 * Keterangan transfer tiap baris berkas, paling panjang 18 huruf: periodenya, atau nama karyawannya kalau uangnya masuk ke rekening orang lain. Dua nama yang sesudah dipotong jadi sama di satu rekening dibedakan
 * dengan nomor; tanda terimanya menyebut keterangan yang sama.
 */
function ckRkgKetTrx_(p){
  const ada = {}; return p.baris.map(function(b){
    if (!b.lewat) return ("Gaji " + p.periode).slice(0, CK_RKG_KET_MAKS);
    const t = ("Gaji " + String(b.nama).replace(/[^A-Za-z0-9 ]+/g, " ").replace(/ +/g, " ").trim()).slice(0, CK_RKG_KET_MAKS).trim(), k = b.no + "|" + t.toLowerCase(); ada[k] = (ada[k] || 0) + 1; return ada[k] === 1 ? t : t.slice(0, CK_RKG_KET_MAKS - 2).trim() + " " + ada[k];
  });
}
/** Rekening yang menerima gaji orang lain: [{ bank, ujung, atasNama, isi: [{ nama, jumlah, ket }], jumlah, sendiri }]. sendiri = gaji pemiliknya yang masuk ke rekening yang sama. Yang pemiliknya belum pasti tidak ikut. */
function ckRkgLewat_(p){
  const ket = ckRkgKetTrx_(p), g = {}, urut = [], semua = p.baris.map(function(b, n){ return [b, ket[n]]; }).concat(p.lain.map(function(b){ return [b, ""]; })).filter(function(x){ return !x[0].ragu; });
  semua.forEach(function(x){ const b = x[0], k = b.bank + "|" + b.no; if (!b.lewat) return; if (!g[k]) { g[k] = { bank: b.bank, ujung: String(b.no).slice(-4), atasNama: b.atasNama, isi: [], jumlah: 0, sendiri: 0 }; urut.push(k); } g[k].isi.push({ nama: b.nama, jumlah: b.jumlah, ket: x[1] }); g[k].jumlah = ckRkgBulat_(g[k].jumlah + b.jumlah); });
  semua.forEach(function(x){ const b = x[0], k = b.bank + "|" + b.no; if (!b.lewat && g[k]) g[k].sendiri = ckRkgBulat_(g[k].sendiri + b.jumlah); }); return urut.map(function(k){ return g[k]; });
}
function ckRkgLewatHtml_(p){
  const e = rjdEscapeHtml_, L = ckRkgLewat_(p); if (!L.length) return '';
  return '<div class="rkg-lewat" id="rkg-lewat"><h3>Lewat rekening orang lain</h3><ul>' + L.map(function(x){
    return '<li><b>' + e(x.bank) + ' berakhiran ' + e(x.ujung) + ', a.n. ' + e(x.atasNama) + '</b>: ' + ckCgRp_(x.jumlah) + ' milik ' + x.isi.map(function(i){ return e(i.nama) + (x.isi.length > 1 ? ' (' + ckCgRp_(i.jumlah) + ')' : ''); }).join(", ") + (x.sendiri ? '. Gaji pemiliknya sendiri ' + ckCgRp_(x.sendiri) + ' masuk terpisah' : '') + '.</li>'; }).join("") +
    '</ul><p>Keterangan transfernya berisi nama karyawannya. Cetak tanda terimanya: satu daftar untuk pemilik rekening, dan satu potongan untuk ditandatangani tiap orang.</p><div class="sg-bilah-aksi"><button type="button" class="sg-btn" id="rkg-tanda-cetak" onclick="ckRkgTandaCetak()">Cetak tanda terima</button></div></div>';
}
/** Tanda terima satu rekening: daftar untuk pemiliknya, lalu satu potongan per orang. Potongannya tidak memuat nama atau jumlah orang lain. */
function ckRkgTandaHtml_(p){
  const e = rjdEscapeHtml_, per = "Periode " + e(CK_RKG && CK_RKG.d.slip[0] ? ckSgPeriodeTeks_(CK_RKG.d.slip[0]) : p.periode), tgl = "Dicetak " + e(ckTglIndo_((CK_RKG && CK_RKG.d.dicetak) || ""));
  return ckRkgLewat_(p).map(function(x){
    const rek = e(x.bank) + ' berakhiran ' + e(x.ujung) + ' atas nama ' + e(x.atasNama), garis = function(teks){ return '<div><span>' + teks + '</span><i></i></div>'; };
    return '<section class="ck-dok rkg-tanda">' + ckHeaderHtml("TITIPAN GAJI", per, tgl) + '<p>Gaji karyawan di bawah ini ditransfer ke rekening ' + rek + ', untuk diserahkan kepada orangnya.</p>' +
      '<table class="rkg-tabel"><thead><tr><th scope="col">Nama</th><th scope="col">Keterangan transfer</th><th scope="col" class="num">Jumlah</th></tr></thead><tbody>' + x.isi.map(function(i){ return '<tr><td>' + e(i.nama) + '</td><td>' + (i.ket ? e(i.ket) : 'ditransfer terpisah') + '</td><td class="num rkg-tebal">' + ckSgRp_(i.jumlah) + '</td></tr>'; }).join("") +
      '<tr class="rkg-total"><th scope="row" colspan="2">Jumlah <span>' + x.isi.length + ' orang</span></th><td class="num">' + ckSgRp_(x.jumlah) + '</td></tr></tbody></table><p class="rkg-tanda-serah">Serahkan uangnya utuh, lalu minta potongan di bawah ini ditandatangani. Potongan yang sudah ditandatangani dikembalikan ke bagian keuangan.</p>' +
      x.isi.map(function(i){ return '<div class="rkg-potongan"><div><b>Tanda terima gaji, ' + per.replace("P", "p") + '</b><p>Saya, <b>' + e(i.nama) + '</b>, sudah menerima uang gaji sebesar <b>Rp ' + ckSgRp_(i.jumlah) + '</b> dari ' + e(x.atasNama) + '.</p></div><div class="rkg-potongan-ttd">' + garis("Tanggal") + garis("Tanda tangan") + '</div></div>'; }).join("") + '</section>';
  }).join("");
}
/** Hanya tanda terimanya yang keluar di kertas, tegak; sesudahnya halamannya kembali seperti semula. */
function ckRkgTandaCetak(){
  const p = CK_RKG && CK_RKG.payroll; if (!p || !ckRkgLewat_(p).length) return; let w = document.getElementById("rkg-tanda"); if (w) w.remove();
  w = document.createElement("div"); w.id = "rkg-tanda"; w.innerHTML = ckRkgTandaHtml_(p); document.getElementById("ck-isi").appendChild(w); ckLcfHalaman_(false);
  const lepas = function(){ w.remove(); ckLcfHalaman_(true); window.removeEventListener("afterprint", lepas); }; window.addEventListener("afterprint", lepas); try { window.print(); } catch (err) { lepas(); }
}
/** Pilihannya diganti: hasil yang lama milik pilihan lain, jadi dibuang. */
function ckRkgGanti(){ CK_RKG.payroll = null; document.getElementById("rkg-payroll").innerHTML = ""; ckRkgKet_(""); }
function ckRkgSiapkan(){
  const R = CK_RKG; if (!R || R.sibuk) return; const s = document.getElementById("rkg-untuk"), b = document.getElementById("rkg-bca"), untuk = s ? s.value : (ckRkgPilihan_(R)[0] || [""])[0], isian = { periode: R.d.periode }; if (untuk) isian.idGajian = untuk;
  R.sibuk = true; b.disabled = true; if (s) s.disabled = true; ckRkgGanti(); ckRkgKet_("Menyiapkan...");
  const usai = function(teks, galat){ R.sibuk = false; b.disabled = false; if (s) s.disabled = false; ckRkgKet_(teks, galat); };
  return fetch(CK_API_URL, { method: "POST", body: JSON.stringify({ idToken: CK_ID_TOKEN, action: "getPayrollGaji", payload: isian }) }).then(function(r){ return r.json(); }).then(function(d){
    if (!d.success) { usai(d.error || "Berkasnya belum bisa disiapkan.", true); return; }
    R.payroll = d; document.getElementById("rkg-payroll").innerHTML = ckRkgPayrollHtml_(d); usai("");
  }, function(){ usai("Tidak sampai ke server. Coba lagi.", true); });
}
/**
 * Transaction ID satu slip: angka nomor slipnya ("SLP27010118300542-001" jadi "27010118300542001"). Aturan BCA: paling panjang 18, tidak boleh dipakai lagi dalam 3 bulan. Sampai v625 isinya nomor urut per berkas
 * ("202612-001"): tiap unduhan mulai lagi dari 001, jadi berkas kedua memakai nomor orang lain dan slip yang terkirim dua kali tidak dikenali. "" = nomor slipnya tidak bisa dipakai.
 * Slip yang dibatalkan lalu dibuat ulang bernomor baru, jadi yang itu tidak dikenali BCA; layarnya menyebutkannya.
 * Selnya harus teks: 17 angka sebagai bilangan dibulatkan Excel, dan beberapa orang jadi bernomor sama.
 */
function ckRkgNomorTrx_(idSlip){ const a = String(idSlip || "").replace(/\D/g, ""); return /^\d{14,18}$/.test(a) ? a : ""; }
function ckRkgPayrollIsi_(p){
  const G = CK_RKG_GAYA, ket = ckRkgKetTrx_(p), milik = {};
  const nomor = p.baris.map(function(b){
    const t = ckRkgNomorTrx_(b.idSlip); if (!t) throw new Error("nomor slip " + b.nama + " (" + (b.idSlip || "kosong") + ") tidak bisa dijadikan nomor transaksi BCA.");
    if (milik[t]) throw new Error("nomor slip " + b.nama + " sama dengan nomor slip " + milik[t] + "."); milik[t] = b.nama; return t;
  });
  return [{ nama: "Payroll", beku: [0, 1], lebar: [21, 13, 19, 30, 15, 18], baris: [["Transaction ID", "Transfer Type", "Credited Account", "Receiver Name", "Amount", "Remark"].map(function(k){ return [k, G.kepala]; })].concat(p.baris.map(function(b, n){ return [[nomor[n], G.teks], ["BCA", G.teks], [b.no, G.teks], [b.atasNama, G.teks], [b.jumlah, G.angka], [ket[n], G.teks]]; })) }];
}
function ckRkgPayrollUnduh(){
  const p = CK_RKG && CK_RKG.payroll; if (!p || !p.baris.length || CK_RKG.sibuk) return;
  try { const nama = ckRkgNama_("payroll-bca-", p.idGajian); ckRkgUnduh_(ckRkgXlsx_(ckRkgPayrollIsi_(p)), nama); ckRkgKet_("Diunduh: " + nama, false); } catch (err) { console.error("Berkas payroll gagal dibuat:", err); ckRkgKet_("Berkasnya gagal dibuat: " + (err && err.message ? err.message : err), true); }
}
