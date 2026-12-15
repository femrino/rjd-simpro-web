/**
 * ============================================================
 * SIMPRO -- simpro-dashboard
 * ============================================================
 * Diekstrak dari template Blogger supaya template tidak menembus batas 1 MB
 * dan supaya JavaScript-nya bisa di-cache browser antar halaman.
 *
 * DIMUAT DI : dashboard.html
 * URUTAN    : simpro-global.js WAJIB dimuat lebih dulu -- file cabang memakai
 *             fungsi yang didefinisikan di sana.
 *
 * JANGAN diunggah ke Apps Script. Ini kode BROWSER, bukan server.
 */

const DB_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const DB_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";

function dbShow(id){
  ["db-login-box","db-loading","db-error","db-results"].forEach(function(x){
    document.getElementById(x).classList.add("hidden");
  });
  document.getElementById(id).classList.remove("hidden");
}

let DB_ID_TOKEN = null;

function dbSaveToken(token){
  try{
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));
    localStorage.setItem("db_session", JSON.stringify({ token: token, exp: payload.exp }));
  }catch(e){}
}
function dbGetCachedToken(){
  try{
    const raw = localStorage.getItem("db_session");
    if(!raw) return null;
    const data = JSON.parse(raw);
    if(!data.exp || data.exp * 1000 <= Date.now()) return null;
    return data.token;
  }catch(e){ return null; }
}
// v404: diam = galat server pada rute utama, BUKAN keluar. removeItem("db_session") disadap simpro-global.js sebagai "keluar"
// (sesi perangkat semua kelas dicabut di server); galat biasa (server sibuk, sheet terkunci) tidak boleh mengeluarkan perangkat.
function dbClearCachedToken(diam){
  try{
    if(diam && typeof rjdSesiHapusDiam_ === "function") rjdSesiHapusDiam_("db_session");
    else localStorage.removeItem("db_session");
  }catch(e){}
}

function dbHandleGoogleLogin(response){
  dbShow("db-loading");
  DB_ID_TOKEN = response.credential;
  dbSaveToken(response.credential);
  dbFetch();
}

function dbLogout(){
  DB_ID_TOKEN = null;
  dbClearCachedToken();
  if(typeof google !== "undefined" && google.accounts){
    google.accounts.id.disableAutoSelect();
  }
  const hero = document.getElementById("db-hero");
  if(hero) hero.style.display = "";
  const navLogout = document.getElementById("db-nav-logout");
  if(navLogout) navLogout.classList.add("hidden");
  const navTracking = document.getElementById("db-nav-tracking");
  if(navTracking) navTracking.classList.add("hidden");
  dbShow("db-login-box");
}

/* v496 -- ANIMASI MASUK seluruh isi halaman (rjdMasuk_ di simpro-global.js; langkah 4 roadmap animasi sesudah v493 / v494 / v495).
 * KAPAN: halaman dibuka (render PERTAMA, dari snapshot atau dari server -- sekali saja), tab bagian DIGANTI lewat klik atau pintasan,
 *        dan sekali lagi saat jadwal produksi tiba kalau tab Jadwal dibuka sebelum datanya ada.
 * TIDAK: tombol Refresh (data diganti di tempat), data segar yang menyusul snapshot, saringan / dropdown / sub-tab di dalam panel,
 *        tab yang sama ditekan lagi.
 * Blok = anak langsung #db-results (sapaan, kartu empat angka, deret tab), panel tab dibuka satu tingkat. Batang grafik dan isi daftar di
 * laporan rinci sudah beranimasi sendiri dari CSS halaman ini, jadi tidak diberi atribut. Sejak rupa baru (15 Des 2026) empat angkanya satu
 * kartu, jadi ikut sebagai blok; dulu empat kartu lepas dengan animasinya sendiri (dbCardIn) dan wadahnya dilewati. */
var DB_MASUK_PERTAMA = true, DB_MASUK_JADWAL = false;
function dbMasukTampak_(el){ return el.nodeType === 1 && el.getClientRects().length > 0; }
function dbMasukPanel_(){
  if (typeof rjdMasuk_ !== "function") return;
  var p = Array.prototype.filter.call(document.querySelectorAll("#db-app .lp-section-panel"), dbMasukTampak_)[0];
  if (!p) return;
  DB_MASUK_JADWAL = p.dataset.panel === "jadwal" && !JP_DATA;   // jadwal dihitung server: bloknya masuk sekali lagi saat datanya tiba
  var blok = Array.prototype.filter.call(p.children, dbMasukTampak_);
  if (blok.length) rjdMasuk_(blok, { akar: "blok" });
}
function dbMasukHalaman_(){
  if (typeof rjdMasuk_ !== "function" || !DB_MASUK_PERTAMA) return;
  var r = document.getElementById("db-results"); if (!r || !dbMasukTampak_(r)) return;
  DB_MASUK_PERTAMA = false;
  var blok = [];
  Array.prototype.forEach.call(r.children, function(c){
    if (!dbMasukTampak_(c)) return;
    if (c.classList.contains("lp-section-panel")) Array.prototype.push.apply(blok, Array.prototype.filter.call(c.children, dbMasukTampak_));
    else blok.push(c);
  });
  if (blok.length) rjdMasuk_(blok, { akar: "blok" });
}
// Wiring buat sub-tab & toggle di dalam tab "Detail Klien" (Produksi/Status
// Pengiriman/Tagihan) -- fungsi-fungsinya SENDIRI dari script global (shared
// sama Portal Klien), di sini cuma nyambungin ke elemen yang ada di markup Dashboard.
setupToggleGroup("lp-shipment-toggles", function(filterVal){
  renderShipments(window.LP_SHIPMENTS || [], filterVal);
});
setupToggleGroup("lp-order-toggles", function(filterVal){
  renderOrderList(window.LP_ORDERS || [], filterVal);
});
setupToggleGroup("lp-invoice-toggles", function(filterVal){
  renderInvoices(window.LP_INVOICES || [], filterVal);
});

setupToggleGroup("lp-orderan-toggles", function(filterVal){
  renderOrderanList(window.LP_ORDERAN || [], filterVal);
});
document.querySelectorAll(".lp-detail-tab").forEach(function(tab){
  tab.addEventListener("click", function(){
    switchSectionTab(tab.dataset.section);
  });
});

/**
 * Buka detail 1 klien di PORTAL KLIEN (tab baru), bukan di dashboard.
 *
 * KENAPA: tab "Detail Klien" di dashboard dulu MENDUPLIKASI Portal Klien --
 * sub-tab yang sama (Profil/Orderan/Produksi/Pengiriman/Tagihan), data yang
 * sama, class yang sama. Dicek: NOL elemen yang cuma ada di dashboard, semuanya
 * juga ada di portal. Konsekuensi duplikat itu nyata: tiap perubahan tampilan
 * harus dikerjakan DUA KALI (CSS .lp-* sampai harus disalin ke cabang dashboard,
 * karena <b:if> mengisolasi CSS) -- dan itu sumber tampilan yang lama-lama
 * melenceng satu sama lain.
 *
 * Sekarang satu sumber saja: Portal Klien. Dibuka di TAB BARU biar konteks
 * dashboard (filter, posisi scroll, tab yang lagi dibuka) nggak hilang.
 * Portal membaca ?klien= dan langsung memilih klien itu -- lihat
 * renderInternalKlienPicker di blok Portal Klien.
 */
function dbOpenDetailKlien(klienId){
  if(!klienId) return;
  window.open("/p/tracking.html?klien=" + encodeURIComponent(klienId), "_blank", "noopener");
}

const DB_BULAN_NAMA = ["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];

/**
 * Isi dropdown Tahun (dinamis, ngikutin data yang beneran ada) dan Bulan (statis 1-12),
 * pasang listener biar re-render pas filter diganti. Cuma perlu dipanggil sekali per load.
 */
function dbSetupKontrolFilter(){
  const tahunSet = {};
  (window.DB_PO_AUDIT || []).forEach(function(o){ if(o.tahun) tahunSet[o.tahun] = true; });
  const tahunList = Object.keys(tahunSet).map(Number).sort(function(a,b){ return b - a; });

  const tahunEl = document.getElementById("db-kontrol-tahun");
  tahunEl.innerHTML = '<option value="semua">Semua Tahun</option>' +
    tahunList.map(function(t){ return '<option value="' + t + '">' + t + '</option>'; }).join("");
  // Default: tahun berjalan -- fallback ke "semua" kalau ternyata nggak ada PO
  // sama sekali di tahun ini (jaga-jaga biar nggak nampilin list kosong nyasar).
  const tahunSekarang = new Date().getFullYear();
  tahunEl.value = tahunList.indexOf(tahunSekarang) !== -1 ? String(tahunSekarang) : "semua";
  tahunEl.onchange = dbRenderKontrolData;

  const bulanEl = document.getElementById("db-kontrol-bulan");
  bulanEl.innerHTML = '<option value="semua">Semua Bulan</option>' +
    DB_BULAN_NAMA.map(function(nama, idx){ return '<option value="' + (idx+1) + '">' + nama + '</option>'; }).join("");
  bulanEl.value = "semua";
  bulanEl.onchange = dbRenderKontrolData;

  // Isi otomatis dari status yang BENERAN ada di data -- bukan hardcode, biar nggak
  // meleset kalau ternyata nilai enum di sheet beda dari dugaan.
  const statusSet = {};
  (window.DB_PO_AUDIT || []).forEach(function(o){ if(o.status) statusSet[o.status] = true; });
  const statusList = Object.keys(statusSet).sort();

  const statusEl = document.getElementById("db-kontrol-status");
  statusEl.innerHTML = '<option value="semua">Semua Status</option>' +
    statusList.map(function(s){ return '<option value="' + s + '">' + s + '</option>'; }).join("");
  // Default: "Selesai" -- fallback ke "semua" kalau nilai itu ternyata nggak ada
  // di data (jaga-jaga kalau enum status di sheet berubah/beda nama suatu saat).
  statusEl.value = statusList.indexOf("Selesai") !== -1 ? "Selesai" : "semua";
  statusEl.onchange = dbRenderKontrolData;
}

/**
 * Update angka badge kecil di menu Laporan (Kontrol data) -- disembunyikan otomatis kalau angkanya 0, biar nggak keliatan
 * badge kosong yang nggak ada gunanya.
 */
/**
 * ============ DAFTAR PURCHASE ORDER ============
 * Menampilkan SEMUA order yang tercatat, bukan cuma yang lewat Form Order.
 * Sebelumnya order yang dibuat langsung di AppSheet tidak muncul di mana pun
 * di dashboard -- untuk mencetak SPK-nya harus mencari ID PO manual di sheet.
 *
 * Dimuat SEKALI saat tab pertama dibuka, lalu disaring di sisi klien. Daftar
 * PO bisa ratusan baris; memanggil server tiap kali mengetik di kotak cari
 * akan lambat dan boros kuota.
 */










function dbSetTabBadge(elId, count){
  const el = document.getElementById(elId);
  if(!el) return;
  if(count > 0){
    el.textContent = count;
    el.style.display = "inline-flex";
  } else {
    el.style.display = "none";
  }
}

function dbRenderKontrolData(){
  const filterTahun = document.getElementById("db-kontrol-tahun").value;
  const filterBulan = document.getElementById("db-kontrol-bulan").value;
  const filterStatus = document.getElementById("db-kontrol-status").value;

  const filtered = (window.DB_PO_AUDIT || []).filter(function(o){
    if(filterTahun !== "semua" && String(o.tahun) !== filterTahun) return false;
    if(filterBulan !== "semua" && String(o.bulan) !== filterBulan) return false;
    if(filterStatus !== "semua" && o.status !== filterStatus) return false;
    return true;
  });

  const tanpaPengiriman = filtered.filter(function(o){ return !o.adaPengiriman; });
  const tanpaInvoice = filtered.filter(function(o){ return !o.adaInvoice; });
  const adaGapQty = filtered.filter(function(o){ return o.adaGapQty; });

  // Badge tab -- jumlah PO yang punya MINIMAL 1 masalah data. Sengaja STABIL (nggak ikut
  // dropdown Tahun/Bulan/Status) biar jadi sinyal "berapa PO bolong yang perlu dibenerin"
  // yang tetap keliatan. Scope dibatasi biar angkanya actionable & nggak nakut-nakutin:
  //   - TAHUN BERJALAN aja (PO tahun-tahun lampau bukan prioritas kerja sekarang)
  //   - KECUALI order batal (batal ya wajar nggak ada pengiriman/invoice, bukan "bolong")
  // Cek batal-nya defensif (case-insensitive, nangkap "Cancel"/"Dibatalkan"/"Batal") karena
  // enum status diisi dinamis dari sheet -- nggak mau diam-diam gagal kalau ejaannya beda.
  // 1 PO kena 2 masalah tetap dihitung 1 (MINIMAL 1 masalah, bukan jumlah masalah).
  const thnBerjalan = new Date().getFullYear();
  const bermasalahTotal = (window.DB_PO_AUDIT || []).filter(function(o){
    if(Number(o.tahun) !== thnBerjalan) return false;
    const st = String(o.status || "").toLowerCase();
    if(st === "cancel" || st.indexOf("batal") !== -1) return false;
    return !o.adaPengiriman || !o.adaInvoice || o.adaGapQty;
  });
  dbSetTabBadge("db-tab-badge-kontrol", bermasalahTotal.length);

  const summaryEl = document.getElementById("db-kontrol-summary");
  summaryEl.innerHTML =
    '<div class="db-stat-card db-card-btn' + (dbKontrolActiveSubtab === "semua" ? " active" : "") + '" onclick="dbSelectKontrolSubtab(\'semua\')" style="background:var(--white);border:1px solid var(--line)">' +
      '<div class="db-stat-num" style="color:var(--ink)">' + filtered.length + '</div>' +
      '<div class="db-stat-label" style="color:var(--ink-soft)">TOTAL PO (periode ini)</div>' +
    '</div>' +
    '<div class="db-stat-card db-card-btn' + (dbKontrolActiveSubtab === "pengiriman" ? " active" : "") + '" onclick="dbSelectKontrolSubtab(\'pengiriman\')" style="background:' + (tanpaPengiriman.length ? '#FDECEA' : '#E3EFE6') + ';border:1px solid ' + (tanpaPengiriman.length ? '#E8A49C' : '#B7D6BE') + '">' +
      '<div class="db-stat-num" style="color:' + (tanpaPengiriman.length ? '#8f2c22' : '#2C6B3F') + '">' + tanpaPengiriman.length + '</div>' +
      '<div class="db-stat-label" style="color:' + (tanpaPengiriman.length ? '#8f2c22' : '#2C6B3F') + '">PO TANPA PENGIRIMAN</div>' +
    '</div>' +
    '<div class="db-stat-card db-card-btn' + (dbKontrolActiveSubtab === "invoice" ? " active" : "") + '" onclick="dbSelectKontrolSubtab(\'invoice\')" style="background:' + (tanpaInvoice.length ? '#FDECEA' : '#E3EFE6') + ';border:1px solid ' + (tanpaInvoice.length ? '#E8A49C' : '#B7D6BE') + '">' +
      '<div class="db-stat-num" style="color:' + (tanpaInvoice.length ? '#8f2c22' : '#2C6B3F') + '">' + tanpaInvoice.length + '</div>' +
      '<div class="db-stat-label" style="color:' + (tanpaInvoice.length ? '#8f2c22' : '#2C6B3F') + '">PO TANPA INVOICE</div>' +
    '</div>' +
    '<div class="db-stat-card db-card-btn' + (dbKontrolActiveSubtab === "gap" ? " active" : "") + '" onclick="dbSelectKontrolSubtab(\'gap\')" style="background:' + (adaGapQty.length ? '#FCF3E3' : '#E3EFE6') + ';border:1px solid ' + (adaGapQty.length ? '#E3C388' : '#B7D6BE') + '">' +
      '<div class="db-stat-num" style="color:' + (adaGapQty.length ? '#8A5D1F' : '#2C6B3F') + '">' + adaGapQty.length + '</div>' +
      '<div class="db-stat-label" style="color:' + (adaGapQty.length ? '#8A5D1F' : '#2C6B3F') + '">GAP QTY PO/KIRIM/INVOICE</div>' +
    '</div>';

  function renderList(elId, list, showBadge){
    const el = document.getElementById(elId);
    if(!list.length){
      el.innerHTML = '<p style="color:var(--ink-soft);font-size:13px;padding:16px">Tidak ada -- datanya lengkap semua untuk periode ini. \u2705</p>';
      return;
    }
    el.innerHTML = list.map(function(o){
      let badges = "";
      if(showBadge){
        if(!o.adaPengiriman) badges += '<span class="db-attention-badge menunggu_pengiriman">Belum Kirim</span>';
        if(!o.adaInvoice) badges += '<span class="db-attention-badge menunggu_invoice">Belum Invoice</span>';
      }
      return '<div class="db-attention-card">' +
        '<div>' +
          '<span style="font-family:monospace;font-size:11px;color:var(--thread)">' + rjdEscapeHtml_(o.kodeOrder) + '</span>' +
          (o.jumlah ? '<span style="font-size:10px;color:var(--ink-soft);margin-left:8px">' + o.jumlah + ' pcs</span>' : '') +
          '<div style="font-size:11px;color:var(--ink-soft);margin-top:2px">' + rjdEscapeHtml_(o.tanggalPesanan) + ' &#183; Status: ' + rjdEscapeHtml_(o.status || "-") + ' &#183; Tahap: ' + rjdEscapeHtml_(o.tahap) + '</div>' +
        '</div>' +
        (badges ? '<div style="display:flex;gap:4px;flex-wrap:wrap">' + badges + '</div>' : '') +
      '</div>';
    }).join("");
  }
  renderList("db-kontrol-pengiriman-list", tanpaPengiriman);
  renderList("db-kontrol-invoice-list", tanpaInvoice);

  // Gap Qty -- format beda dari renderList biasa (3 angka dibandingin, bukan badge
  // ya/tidak), jadi dirender terpisah. SENGAJA nggak pakai warna merah (itu kesannya
  // "pasti salah") -- angka yang beda cukup ditebalin + warna netral (amber), biar
  // yang mana perlu ditindaklanjuti itu keputusan yang baca, bukan sistem.
  function renderGapList(list){
    const el = document.getElementById("db-kontrol-gap-list");
    if(!list.length){
      el.innerHTML = '<p style="color:var(--ink-soft);font-size:13px;padding:16px">Tidak ada gap qty untuk periode ini. \u2705</p>';
      return;
    }
    // RANTAI KUANTITAS LIMA TITIK: order -> potong -> siap kirim -> kirim -> tagih.
    // Sebelumnya cuma tiga (PO/Kirim/Invoice), jadi kalau ada selisih tidak ada
    // yang bisa menjawab DI TITIK MANA selisih itu lahir -- kain kurang saat
    // potong? reject QC? atau memang belum dikirim? Dua titik tengah itu yang
    // sekarang tercatat (hasil-cutting.gs & qc-inspeksi.gs).
    //
    // Titik yang BELUM PUNYA CATATAN ditampilkan sebagai "-" abu-abu, BUKAN 0.
    // Nol berarti "diukur, hasilnya nol"; strip berarti "belum diukur". Dua hal
    // yang sangat berbeda, dan menyamakannya bikin orang mengira ada masalah
    // produksi padahal cuma pencatatannya yang belum jalan.
    el.innerHTML = list.map(function(o){
      function selisih_(nilai, tampil){
        if(!tampil || nilai === 0) return '';
        return ' <span style="color:#8A5D1F;font-weight:700">(' +
          (nilai > 0 ? '+' : '') + nilai + ')</span>';
      }
      function titik_(label, nilai, ada, delta, tampilDelta){
        if(!ada) return '<span style="opacity:.45">' + label + ': <b>&#183;</b></span>';
        return '<span>' + label + ': <b>' + nilai + '</b>' + selisih_(delta, tampilDelta) + '</span>';
      }
      // Delta dihitung terhadap titik SEBELUMNYA yang benar-benar terukur,
      // bukan selalu terhadap qty PO -- kalau tidak, order yang potongnya
      // memang bertahap terus tampil "kurang" tanpa alasan.
      const dPotong = o.adaCatatanPotong ? (o.qtyPotong - o.qtyPO) : 0;
      const dasarKirim = o.adaCatatanQC ? o.qtySiapKirim
        : (o.adaCatatanPotong ? o.qtyPotong : o.qtyPO);
      const dSiap = o.adaCatatanQC ? (o.qtySiapKirim - (o.adaCatatanPotong ? o.qtyPotong : o.qtyPO)) : 0;
      const dKirim = o.qtyDikirim - dasarKirim;
      const dInv = o.qtyInvoice - o.qtyDikirim;

      // Kirim melebihi yang lolos QC = barang keluar gudang tanpa lolos
      // pemeriksaan. Ini satu-satunya kondisi di daftar ini yang ditandai
      // merah, karena bukan sekadar selisih angka.
      const bahaya = o.adaCatatanQC && o.qtyDikirim > o.qtySiapKirim;

      return '<div class="db-attention-card"' +
          (bahaya ? ' style="border-left:3px solid var(--thread)"' : '') + '>' +
        '<div>' +
          '<span style="font-family:monospace;font-size:11px;color:var(--thread)">' + rjdEscapeHtml_(o.kodeOrder) + '</span>' +
          '<div style="font-size:11px;color:var(--ink-soft);margin-top:2px">' + rjdEscapeHtml_(o.tanggalPesanan) + ' &#183; Status: ' + rjdEscapeHtml_(o.status || "-") + '</div>' +
          (bahaya ? '<div style="font-size:11px;color:var(--thread);font-weight:700;margin-top:3px">Dikirim ' +
            (o.qtyDikirim - o.qtySiapKirim) + ' pcs lebih banyak dari yang lolos QC</div>' : '') +
        '</div>' +
        '<div style="display:flex;gap:14px;font-family:monospace;font-size:12px;white-space:nowrap;flex-wrap:wrap">' +
          '<span>PO: <b>' + o.qtyPO + '</b></span>' +
          titik_('Potong', o.qtyPotong, o.adaCatatanPotong, dPotong, true) +
          titik_('Siap', o.qtySiapKirim, o.adaCatatanQC, dSiap, true) +
          '<span>Kirim: <b>' + o.qtyDikirim + '</b>' + selisih_(dKirim, true) + '</span>' +
          '<span>Invoice: <b>' + o.qtyInvoice + '</b>' + selisih_(dInv, true) + '</span>' +
        '</div>' +
      '</div>';
    }).join("");
  }
  // Urutin gap paling gede (PO vs Kirim, ATAU Kirim vs Invoice, dipilih yang lebih besar) duluan
  const gapSorted = adaGapQty.slice().sort(function(a, b){
    // "Dikirim melebihi yang lolos QC" naik paling atas -- itu bukan sekadar
    // selisih angka, tapi barang keluar gudang tanpa lolos pemeriksaan.
    const bahayaA = (a.adaCatatanQC && a.qtyDikirim > a.qtySiapKirim) ? 1 : 0;
    const bahayaB = (b.adaCatatanQC && b.qtyDikirim > b.qtySiapKirim) ? 1 : 0;
    if(bahayaA !== bahayaB) return bahayaB - bahayaA;
    const gapA = Math.max(Math.abs(a.gapPengiriman), Math.abs(a.gapInvoice));
    const gapB = Math.max(Math.abs(b.gapPengiriman), Math.abs(b.gapInvoice));
    return gapB - gapA;
  });
  renderGapList(gapSorted);

  // "Semua PO" -- urut terbaru dulu, pakai prefix 6-digit (YYMMDD) di kodeOrder karena
  // tanggal mentah nggak dikirim dari backend, cuma tahun/bulan/string yang udah diformat.
  const semuaSorted = filtered.slice().sort(function(a, b){
    return dbKodeOrderSortKey(b.kodeOrder) - dbKodeOrderSortKey(a.kodeOrder);
  });
  renderList("db-kontrol-semua-list", semuaSorted, true);
}

function dbKodeOrderSortKey(kode){
  const m = /^(\d{6})/.exec(kode || "");
  return m ? parseInt(m[1], 10) : -1;
}

// State sub-tab aktif buat Kontrol Data -- disimpan di luar fungsi render karena
// summaryEl.innerHTML digenerate ulang tiap filter ganti, jadi butuh diingat manual.
var dbKontrolActiveSubtab = "pengiriman";

/**
 * Diklik dari card "TOTAL PO" / "PO Tanpa Pengiriman" / "PO Tanpa Invoice" / "Gap Qty".
 * - "semua" -> tampilan full-width list semua PO.
 * - "pengiriman" / "invoice" -> balik ke grid 2 kolom audit; di mobile, kolom yang nggak
 *   dipilih disembunyikan lewat CSS .db-kontrol-col (lihat media query).
 * - "gap" -> tampilan full-width list Gap Qty PO/Kirim/Invoice.
 * Cuma salah satu dari 3 wrap (audit-wrap / semua-wrap / gap-wrap) yang ditampilin sekaligus.
 */
function dbSelectKontrolSubtab(target){
  dbKontrolActiveSubtab = target;
  // Scope ke #db-kontrol-summary aja -- kalau pakai ".db-card-btn" polos tanpa scope,
  // ini ikut nyala-in card "Semua" di Daftar tagihan (sama-sama pakai class .db-card-btn
  // dan sama-sama punya target "semua"), padahal beda laporan & beda state.
  document.querySelectorAll("#db-kontrol-summary .db-card-btn").forEach(function(card){
    card.classList.toggle("active", card.getAttribute("onclick").indexOf("'" + target + "'") !== -1);
  });

  const auditWrap = document.getElementById("db-kontrol-audit-wrap");
  const semuaWrap = document.getElementById("db-kontrol-semua-wrap");
  const gapWrap = document.getElementById("db-kontrol-gap-wrap");
  auditWrap.style.display = "none";
  semuaWrap.style.display = "none";
  gapWrap.style.display = "none";

  if(target === "semua"){
    semuaWrap.style.display = "block";
  } else if(target === "gap"){
    gapWrap.style.display = "block";
  } else {
    auditWrap.style.display = "";
    document.querySelectorAll(".db-kontrol-col").forEach(function(col){
      col.classList.toggle("active", col.getAttribute("data-subtab-col") === target);
    });
  }
}

/**
 * Render chart batang "Tren Order Masuk" (laporan Omset), kelas .db-chart-*. Warna biru netral tunggal (bukan gradasi/multi-warna) -- ini murni angka
 * tren, bukan indikator status.
 */
function dbRenderTrenOrder(trenOrder){
  const chartEl = document.getElementById("db-tren-chart");
  if(!trenOrder.length){
    chartEl.innerHTML = '<p style="color:var(--ink-soft);font-size:13px;padding:16px">Belum ada data order.</p>';
    return;
  }
  const maxJumlah = Math.max.apply(null, trenOrder.map(function(t){ return t.jumlahOrder; }).concat([1]));
  chartEl.innerHTML = trenOrder.map(function(t){
    const heightPx = Math.max(3, Math.round((t.jumlahOrder / maxJumlah) * 130));
    return '<div class="db-chart-col" title="' + t.jumlahOrder + ' order &#183; ' + t.totalQty + ' pcs">' +
      '<div class="db-chart-num">' + t.jumlahOrder + '</div>' +
      '<div class="db-chart-bar" style="height:' + heightPx + 'px;background:#E6ECF5;border:1.5px solid #A9BEDD;box-sizing:border-box"></div>' +
      '<div class="db-chart-label">' + t.label + '</div>' +
    '</div>';
  }).join("");
}


// Ember umur yang sedang disaring di laporan Daftar tagihan; bertahan saat data diperbarui.
var dbAgingActiveFilter = "semua";

// Warna makin "mendesak" seiring makin lama umurnya -- 0-14 netral, 60+ paling merah. Ini SATU-SATUNYA tempat gradasi warna aging didefinisikan.
const DB_AGING_WARNA = {
  "0-14": { bg: "#EFECE4", border: "#D8D3C7", teks: "#3D4A63" },
  "15-30": { bg: "#FCF3E3", border: "#EBCFA0", teks: "#8A5D1F" },
  "31-60": { bg: "#F6E0D8", border: "#E8B7A4", teks: "#A8442F" },
  "60+": { bg: "#FDECEA", border: "#E8A49C", teks: "#8f2c22" }
};

/**
 * Laporan Daftar tagihan. Dipanggil dari dbRender(data) tiap data
 * dashboard baru dimuat/di-refresh. window.DB_AGING disimpan biar dbSelectAgingFilter
 * bisa render ulang list-nya tanpa perlu fetch ulang ke server.
 */
function dbRenderAgingPiutang(data){
  window.DB_AGING = data.agingPiutang || { ringkasanBucket: [], daftarPiutang: [], totalOutstanding: 0 };
  dbRenderAgingSummary(window.DB_AGING.ringkasanBucket);
  dbRenderAgingList(window.DB_AGING.daftarPiutang, dbAgingActiveFilter);
}

/* ============ TAB JADWAL PRODUKSI ============
   Menampilkan hasil penjadwalan-produksi.gs: papan beban divisi + estimasi
   selesai per order dengan timeline tiap tahap.
   Data diambil SEKALI per pembukaan tab (bukan tiap render dashboard), karena
   perhitungannya berat -- lihat dbSwitchTab. */
var JP_DATA = null;
var JP_FILTER = "semua";

function jpMuatData(paksa){
  if(JP_DATA && !paksa){ jpRender(); return; }
  document.getElementById("jp-beban").innerHTML = '<p class="jp-loading">Menghitung jadwal produksi...</p>';
  document.getElementById("jp-daftar").innerHTML = "";

  fetch(DB_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: DB_ID_TOKEN, action: "getPenjadwalanProduksi" })
  })
  .then(function(r){ return r.json(); })
  .then(function(data){
    if(data.error){
      document.getElementById("jp-beban").innerHTML =
        '<p class="jp-loading" style="color:#8f2c22">' + data.error + '</p>';
      return;
    }
    JP_DATA = data;
    jpRender();
    if (DB_MASUK_JADWAL) { DB_MASUK_JADWAL = false; dbMasukPanel_(); }   // v496
  })
  .catch(function(){
    document.getElementById("jp-beban").innerHTML =
      '<p class="jp-loading" style="color:#8f2c22">Gagal memuat jadwal produksi.</p>';
  });
}

function jpRender(){
  if(!JP_DATA) return;
  jpRenderPeringatan();
  jpRenderBeban();
  jpRenderDaftar();
  jpRenderAsumsi();
}

/* Peringatan kesiapan data. Ditampilkan JELAS di atas -- selama kapasitas
   belum diisi, semua angka di halaman ini masih turunan data historis yang
   sudah terbukti meleset. Lebih baik terang-terangan daripada dipercaya
   mentah-mentah lalu dijanjikan ke klien. */
function jpRenderPeringatan(){
  var el = document.getElementById("jp-warning");
  var kap = JP_DATA.kapasitas || {};
  var jumlahManual = Object.keys(kap).length;
  if(jumlahManual > 0){ el.classList.add("hidden"); return; }
  el.innerHTML = '<b>Kapasitas divisi belum diisi.</b> Angka di halaman ini masih diturunkan ' +
    'dari data historis dan bisa meleset jauh. Isi sheet <b>SD Kapasitas Divisi</b> ' +
    '(jalankan <code>buatSheetKapasitasDivisi()</code> di Apps Script), lalu muat ulang.';
  el.classList.remove("hidden");
}

function jpRenderBeban(){
  var beban = JP_DATA.beban || {};
  var luar = JP_DATA.bebanLuarHorizon || {};   // v290 (AUDIT BE-8, butuh gs >= @324)
  var html = "";
  Object.keys(beban).forEach(function(divisi){
    var minggu = beban[divisi];
    var lh = luar[divisi];
    html += '<div class="jp-divisi">' +
      '<div class="jp-divisi-nama">' + divisi + '</div>' +
      '<div class="jp-minggu-row">' +
        minggu.map(function(m){
          var kelas = m.status === "kelebihan" ? "jp-lebih" : (m.status === "padat" ? "jp-padat" : "jp-lega");
          var tinggi = Math.min(100, m.utilisasi);
          // v290 (AUDIT BE-8): penyebut = hari kerja x slot paralel (kapasitasHari dari gs >= @324);
          // payload lama tanpa kapasitasHari tetap memakai hariKerjaTersedia.
          var penyebut = (m.kapasitasHari > 0) ? (m.kapasitasHari + ' hari-slot (' + m.hariKerjaTersedia + ' hk × ' + m.maksParalel + ' paralel)') : (m.hariKerjaTersedia + ' hari kerja');
          return '<div class="jp-minggu" title="Minggu ' + m.mingguKe + ' (' + m.mulai + ')&#10;' +
                 m.hariKerjaTerpakai + ' dari ' + penyebut + '&#10;' +
                 m.jumlahOrder + ' order">' +
            '<div class="jp-bar-wrap"><div class="jp-bar ' + kelas + '" style="height:' + tinggi + '%"></div></div>' +
            '<div class="jp-minggu-pct">' + m.utilisasi + '%</div>' +
            '<div class="jp-minggu-lbl">M' + m.mingguKe + '</div>' +
          '</div>';
        }).join("") +
      '</div>' +
      // v290 (AUDIT BE-8): beban yang selesai sesudah horizon dulu hilang tanpa jejak.
      (lh && lh.hariKerja > 0 ? '<div class="jp-luar-horizon">+ ' + lh.hariKerja + ' hari kerja sesudah minggu ' + (lh.sesudahMinggu || minggu.length) +
        ' (' + lh.jumlahOrder + ' order' + (lh.order && lh.order.length ? ': ' + lh.order.map(function(o){ return o.po; }).join(', ') : '') + ')</div>' : '') +
    '</div>';
  });
  // v290 (AUDIT BE-8b): PO yang laporan selesainya melebihi qty -- dulu dihaluskan jadi "selesai".
  var kelebihan = JP_DATA.kelebihan || [];
  if(kelebihan.length){
    html += '<div class="jp-kelebihan"><b>' + kelebihan.length + ' PO × divisi dengan laporan selesai MELEBIHI qty</b> (baris hantu / perbaikan dicatat sebagai output baru?): ' +
      kelebihan.map(function(k){ return k.idPurchaseOrder + ' ' + k.divisi + ' +' + k.kelebihan + ' pcs'; }).join('; ') + '</div>';
  }
  document.getElementById("jp-beban").innerHTML = html ||
    '<p class="jp-loading">Belum ada data beban.</p>';
}

function jpSetFilter(f){
  JP_FILTER = f;
  document.querySelectorAll("#jp-filter .lp-toggle").forEach(function(b){
    b.classList.toggle("active", b.dataset.filter === f);
  });
  jpRenderDaftar();
}

function jpRenderDaftar(){
  var list = (JP_DATA.estimasi || []).filter(function(r){
    if(JP_FILTER === "semua") return true;
    return r.status === JP_FILTER;
  });
  if(!list.length){
    document.getElementById("jp-daftar").innerHTML = '<p class="jp-loading">Tidak ada order pada filter ini.</p>';
    return;
  }
  document.getElementById("jp-daftar").innerHTML = list.map(function(r, i){
    var kelasStatus = "jp-st-" + r.status;
    var labelAkurasi = r.akurasi === "presisi" ? "" :
      '<span class="jp-akurasi" title="Sebagian divisi memakai perkiraan historis, bukan cycle time">&#8776; perkiraan</span>';
    var timeline = (r.timeline || []).map(function(t){
      if(t.status === "selesai") return '<div class="jp-tl-item jp-tl-done">' + t.divisi + ' &#183; selesai</div>';
      return '<div class="jp-tl-item"><b>' + t.divisi + '</b><span>' + t.tanggalSelesai + '</span>' +
        '<small>' + t.sisaPcs + ' pcs &#183; ' + t.hariKerja + ' hari</small></div>';
    }).join("");
    return '<div class="jp-order ' + kelasStatus + '">' +
      '<div class="jp-order-head" onclick="jpToggleDetail(' + i + ')">' +
        '<div>' +
          '<span class="jp-order-po">' + r.idPurchaseOrder + '</span>' +
          (r.prioritas ? '<span class="jp-prioritas">prioritas ' + r.prioritas + '</span>' : '') +
          '<div class="jp-order-meta">' + r.qty + ' pcs &#183; ' + (r.idKlien || "-") +
            (r.tahapSaatIni ? ' &#183; tahap: ' + r.tahapSaatIni : '') + '</div>' +
        '</div>' +
        '<div class="jp-order-tgl">' +
          '<div class="jp-est">' + r.tanggalEstimasi + ' ' + labelAkurasi + '</div>' +
          '<div class="jp-deadline">deadline: ' + (r.deadline || "-") + '</div>' +
          '<span class="jp-badge ' + kelasStatus + '">' + r.status + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="jp-timeline hidden" id="jp-tl-' + i + '">' + timeline + '</div>' +
    '</div>';
  }).join("");
}

function jpToggleDetail(i){
  var el = document.getElementById("jp-tl-" + i);
  if(el) el.classList.toggle("hidden");
}

function jpRenderAsumsi(){
  var kap = JP_DATA.kapasitas || {};
  var baris = Object.keys(kap).map(function(dv){
    var k = kap[dv];
    var isi = k.kapasitasManualPcs > 0
      ? k.kapasitasManualPcs + " pcs/hari (manual)"
      : k.jumlahOperator + " orang";
    return dv + ": " + isi + ", maks " + k.maksParalel + " order paralel";
  });
  document.getElementById("jp-asumsi").innerHTML =
    '<b>Dasar perhitungan</b><br/>Hari kerja Senin&#8211;Sabtu &#183; urutan antrian: prioritas manual, lalu deadline terdekat.' +
    (baris.length ? '<br/>' + baris.join('<br/>') : '');
}

/* ============================================================
 * NISAN: section Order Masuk DIHAPUS dari dashboard (v340)
 * ============================================================
 * Pindah TUNTAS ke halaman Produksi, fase Orderan, subtab "Orderan Masuk".
 * Keputusan Femri 14 Sep 2026, sesudah v339 menaruhnya di sana sebagai pintu
 * KEDUA dan v340 membuat modal proofingnya bisa dibuka di tempat.
 *
 * Yang dihapus dari berkas ini: dbRenderOrderMasuk() (shim pemetaan id) dan
 * dbBukaOrderMasukDariHash_() (pembaca tautan dalam /p/dashboard.html#ordermasuk=ID,
 * yang ujung lainnya -- omKlikKartu_ -- juga sudah dibuang di simpro-global.js).
 * Komponennya sendiri TETAP di simpro-global.js: di sanalah komponen form order
 * yang dipakainya tinggal.
 *
 * Markup tab & panelnya dihapus dari TEMPLATE Blogger di rilis yang sama
 * (template-blogger-rjd-simpro-web-v340.xml, dua blok: tombol data-section
 * ordermasuk dan div data-panel ordermasuk). Kalau template itu belum ditempel,
 * tab "Order Masuk" masih terlihat di dashboard dan panelnya KOSONG -- bukan
 * error, tapi juga bukan keadaan yang boleh dibiarkan lama.
 * ============================================================ */

/**
 * Section BARU Dashboard -- Omset (Fase 1: Order & Invoice). Data mentah (SEMUA
 * bulan yang ada datanya dari server, bukan cuma 12 bulan terakhir -- lihat
 * getDashboardOmsetOrderTren_/getDashboardOmsetInvoiceTren_ di backend) disimpan
 * di window.DB_OMSET_ORDER / window.DB_OMSET_INVOICE. Filter Tahun/Bulan
 * beroperasi di atas data itu tanpa fetch ulang -- pola sama kayak
 * dbRenderKontrolData (dan lpApplyFilterPeriode di Portal Klien).
 *
 * Kartu ringkas ngikutin filter Bulan+Tahun yang lagi dipilih (kalau
 * Bulan="Semua Bulan", kartu nunjukin total 1 tahun penuh). Grafik tren di
 * bawahnya SELALU nunjukin 12 bulan (Jan-Des) dari Tahun yang dipilih --
 * nggak kepengaruh filter Bulan, karena fungsinya emang buat liat pola
 * sepanjang tahun, bukan angka 1 bulan doang.
 */
function dbSetupOmsetFilter(){
  const tahunSet = {};
  (window.DB_OMSET_ORDER || []).forEach(function(o){ if(o.tahun) tahunSet[o.tahun] = true; });
  (window.DB_OMSET_INVOICE || []).forEach(function(o){ if(o.tahun) tahunSet[o.tahun] = true; });
  (window.DB_OMSET_PRODUKSI || []).forEach(function(o){ if(o.tahun) tahunSet[o.tahun] = true; });
  const tahunList = Object.keys(tahunSet).map(Number).sort(function(a,b){ return b - a; });

  const tahunEl = document.getElementById("db-omset-tahun");
  const currentTahun = tahunEl.value; // biar nggak reset kalau dipanggil ulang (mis. abis Refresh)
  tahunEl.innerHTML = tahunList.map(function(t){ return '<option value="' + t + '">' + t + '</option>'; }).join("");
  const tahunSekarang = new Date().getFullYear();
  if(currentTahun && tahunList.indexOf(Number(currentTahun)) !== -1){
    tahunEl.value = currentTahun;
  } else {
    tahunEl.value = tahunList.indexOf(tahunSekarang) !== -1 ? String(tahunSekarang) : String(tahunList[0] || "");
  }
  tahunEl.onchange = dbRenderOmset;

  const bulanEl = document.getElementById("db-omset-bulan");
  const currentBulan = bulanEl.value;
  bulanEl.innerHTML = '<option value="semua">Semua Bulan</option>' +
    DB_BULAN_NAMA.map(function(nama, idx){ return '<option value="' + (idx+1) + '">' + nama + '</option>'; }).join("");
  bulanEl.value = currentBulan || "semua";
  bulanEl.onchange = dbRenderOmset;
}

// Warna & urutan Divisi buat Omset Produksi -- di scope GLOBAL (bukan di dalam
// dbRenderOmset) biar dipakai bareng sama kartu ringkas DAN chart gabungan/legend,
// warnanya selalu konsisten di semua tempat.
const DIVISI_OMSET_WARNA = {
  cutting: { bg: "#F3E9F0", border: "#DBAECB", teks: "#7A2F5C" },
  sewing: { bg: "#F6E9EE", border: "#E3AFC3", teks: "#8A2F52" },
  finishing: { bg: "#EBEDE8", border: "#C4CABD", teks: "#4A5240" }
};
const DIVISI_OMSET_LIST = [
  { key: "cutting", label: "Cutting" },
  { key: "sewing", label: "Sewing" },
  { key: "finishing", label: "Finishing" }
];

// Sama pola-nya kayak DIVISI_OMSET_* di atas, buat chart gabungan Order vs Invoice.
const ORDER_INVOICE_WARNA = {
  order: { bg: "#E6ECF5", border: "#A9BEDD", teks: "var(--ink)" },
  invoice: { bg: "#F6E0D8", border: "#E8A49C", teks: "var(--thread)" }
};
const ORDER_INVOICE_LIST = [
  { key: "order", label: "Order Masuk" },
  { key: "invoice", label: "Invoice" }
];

/** Render legend warna kecil (kotak warna + label) di atas chart gabungan -- dipakai bareng buat Order/Invoice & Produksi, biar nggak duplikat kode. */
function dbRenderChartLegend(elId, list, warnaMap){
  document.getElementById(elId).innerHTML = list.map(function(d){
    const w = warnaMap[d.key];
    return '<span style="display:flex;align-items:center;gap:5px;color:var(--ink-soft)">' +
      '<span style="width:10px;height:10px;border-radius:2px;background:' + w.bg + ';border:1.5px solid ' + w.border + ';display:inline-block"></span>' +
      d.label + '</span>';
  }).join("");
}

function dbRenderOmset(){
  const filterTahun = document.getElementById("db-omset-tahun").value;
  const filterBulan = document.getElementById("db-omset-bulan").value;
  const gridEl = document.getElementById("db-omset-summary");
  const produksiGridEl = document.getElementById("db-omset-produksi-summary");
  const produksiWarnEl = document.getElementById("db-omset-produksi-warning");
  if(!filterTahun){
    gridEl.innerHTML = '<p style="color:var(--ink-soft);font-size:13px">Belum ada data omset.</p>';
    produksiGridEl.innerHTML = "";
    produksiWarnEl.style.display = "none";
    document.getElementById("db-omset-produksi-legend").innerHTML = "";
    document.getElementById("db-omset-order-invoice-legend").innerHTML = "";
    ["db-omset-order-invoice-chart","db-omset-produksi-chart"].forEach(function(id){
      document.getElementById(id).innerHTML = "";
    });
    return;
  }

  const orderData = window.DB_OMSET_ORDER || [];
  const invoiceData = window.DB_OMSET_INVOICE || [];
  const produksiData = window.DB_OMSET_PRODUKSI || [];

  // ---------- Kartu ringkas: ngikutin filter Bulan+Tahun ----------
  function cocok(item){
    if(String(item.tahun) !== filterTahun) return false;
    if(filterBulan !== "semua" && String(item.bulan) !== filterBulan) return false;
    return true;
  }
  const orderCocok = orderData.filter(cocok);
  const invoiceCocok = invoiceData.filter(cocok);
  const omsetOrderTotal = orderCocok.reduce(function(sum, o){ return sum + o.totalOmset; }, 0);
  const jumlahOrderTotal = orderCocok.reduce(function(sum, o){ return sum + o.jumlahOrder; }, 0);
  const omsetInvoiceTotal = invoiceCocok.reduce(function(sum, o){ return sum + o.totalOmset; }, 0);
  const jumlahInvoiceTotal = invoiceCocok.reduce(function(sum, o){ return sum + o.jumlahInvoice; }, 0);

  gridEl.innerHTML =
    '<div class="db-stat-card" style="background:var(--white);border:1px solid var(--line)">' +
      '<div class="db-stat-num" style="color:var(--ink)">' + dbFormatRupiahRingkas(omsetOrderTotal) + '</div>' +
      '<div class="db-stat-label" style="color:var(--ink-soft)">OMSET ORDER MASUK &#183; ' + jumlahOrderTotal + ' PO</div>' +
    '</div>' +
    '<div class="db-stat-card" style="background:var(--white);border:1px solid var(--line)">' +
      '<div class="db-stat-num" style="color:var(--thread)">' + dbFormatRupiahRingkas(omsetInvoiceTotal) + '</div>' +
      '<div class="db-stat-label" style="color:var(--ink-soft)">OMSET INVOICE &#183; ' + jumlahInvoiceTotal + ' INVOICE</div>' +
    '</div>';

  // ---------- Grafik tren gabungan Order vs Invoice: SELALU 12 bulan (Jan-Des) dari Tahun terpilih ----------
  dbRenderChartLegend("db-omset-order-invoice-legend", ORDER_INVOICE_LIST, ORDER_INVOICE_WARNA);
  dbRenderGroupedBarChart("db-omset-order-invoice-chart", ORDER_INVOICE_LIST, ORDER_INVOICE_WARNA, {
    order: orderData, invoice: invoiceData
  }, filterTahun);

  // ---------- Fase 2: Omset Produksi per Divisi ----------
  const produksiCocok = produksiData.filter(cocok);
  // Hitung dulu berapa baris yang belum kehitung -- kalau ada, angka per divisi ditandai
  // "\u2248" (kira-kira) + kartunya diredupkan, biar jelas ini understate & nggak dipakai
  // ngambil keputusan sebelum resep produk / Harga Satuan PO lengkap.
  const totalTidakLengkap = produksiCocok.reduce(function(sum, r){ return sum + (r.jumlahBarisTidakLengkap || 0); }, 0);
  const produksiUnderstate = totalTidakLengkap > 0;
  produksiGridEl.classList.toggle("db-omset-understate", produksiUnderstate);
  produksiGridEl.innerHTML = DIVISI_OMSET_LIST.map(function(d){
    const rows = produksiCocok.filter(function(p){ return String(p.divisi).toLowerCase() === d.key; });
    const total = rows.reduce(function(sum, r){ return sum + r.totalOmset; }, 0);
    const w = DIVISI_OMSET_WARNA[d.key];
    const angka = (produksiUnderstate ? "\u2248 " : "") + dbFormatRupiahRingkas(total);
    return '<div class="db-stat-card" style="background:' + w.bg + ';border:1px solid ' + w.border + '">' +
      '<div class="db-stat-num" style="color:' + w.teks + '">' + angka + '</div>' +
      '<div class="db-stat-label" style="color:' + w.teks + '">OMSET ' + d.label.toUpperCase() + '</div>' +
    '</div>';
  }).join("");

  if(produksiUnderstate){
    produksiWarnEl.style.display = "block";
    produksiWarnEl.innerHTML = "&#9888; " + totalTidakLengkap + " baris data produksi periode ini belum kehitung ke omset -- resep produk atau Harga Satuan PO belum lengkap. Angka di atas ditandai \u2248 (understate) &#183; jangan dipakai buat keputusan sampai datanya lengkap.";
  } else {
    produksiWarnEl.style.display = "none";
  }

  dbRenderChartLegend("db-omset-produksi-legend", DIVISI_OMSET_LIST, DIVISI_OMSET_WARNA);
  // produksiData punya field "divisi" langsung (bukan dikelompokkan per-key kayak
  // orderData/invoiceData terpisah) -- jadi dipecah per key dulu biar bentuknya
  // sama kayak yang dibutuhin dbRenderGroupedBarChart ({order:[...], invoice:[...]}).
  const produksiPerDivisi = {};
  DIVISI_OMSET_LIST.forEach(function(d){
    produksiPerDivisi[d.key] = produksiData.filter(function(p){ return String(p.divisi).toLowerCase() === d.key; });
  });
  dbRenderGroupedBarChart("db-omset-produksi-chart", DIVISI_OMSET_LIST, DIVISI_OMSET_WARNA, produksiPerDivisi, filterTahun);
}

/**
 * Render 1 grafik batang 12 bulan (Jan-Des) buat Tahun yang dipilih. Bulan yang
 * nggak ada datanya (nggak ada baris dari server buat bulan itu) TETAP muncul
 * sebagai batang kosong (0) -- biar polanya kebaca urut Jan-Des, bukan cuma
 * bulan yang ada transaksi doang yang ditampilin (nanti Feb-Apr bisa keliatan
 * "berurutan" padahal aslinya Maret kosong di antaranya).
 *
 * filterDivisi (opsional, dipakai buat 3 chart Omset Produksi) -- kalau diisi,
 * cuma baris dengan divisi itu yang ke-hitung (dibandingin lowercase, biar nggak
 * kepengaruh kapitalisasi "Cutting" vs "cutting" dari data mentah).
 *
 * Angka Rupiah SENGAJA nggak dicetak di atas tiap batang (beda dari chart Tren
 * Order Masuk yang nyetak angka count) -- 12 batang + teks "Rp X.Xjt" bakal
 * kepepet/tabrakan di layar sempit. Nilai pastinya ada di tooltip (hover/tap
 * lama) &amp; di kartu ringkas di atas buat bulan yang lagi difilter.
 */
/**
 * Grafik batang GABUNGAN generik -- N seri warna beda berdampingan per bulan
 * (BUKAN ditumpuk/stacked). Dipakai buat Order vs Invoice (2 seri) DAN Omset
 * Produksi per Divisi (3 seri) -- satu fungsi, dua pemakaian, biar konsisten.
 *
 * Kenapa BUKAN stacked: seri-serinya nggak selalu berarti kalau dijumlah jadi
 * 1 angka (khususnya Omset Produksi -- Cutting/Sewing/Finishing dihitung
 * INDEPENDEN, jumlahnya bisa lebih besar dari nilai PO asli, numpuk jadi 1
 * batang bisa nyesatin kesannya "total gabungan").
 *
 * seriesList: [{key, label}, ...] -- urutan & label tiap seri
 * warnaMap: {key: {bg, border}, ...}
 * dataByKey: {key: [{tahun, bulan, totalOmset}, ...], ...} -- data mentah per seri
 *
 * CATATAN TINGGI BATANG (biar nggak overflow keluar frame): .db-chart-frame
 * pakai box-sizing:border-box (aturan global *{box-sizing:border-box}), jadi
 * height:170px itu SUDAH TERMASUK padding 20px atas+bawah & border 1px --
 * ruang bersih buat isi cuma ~128px (170 - 40 - 2). Dikurangi gap(6px) +
 * label(min-height 24px) = sisa ~98px buat batang. Dipakai 90px (bukan 130px
 * kayak sebelumnya) biar ada margin aman, nggak mepet ke batas.
 */
function dbRenderGroupedBarChart(elId, seriesList, warnaMap, dataByKey, filterTahun){
  const chartEl = document.getElementById(elId);
  const MAKS_TINGGI_BATANG = 90;

  // Kalau tahun terpilih = tahun berjalan, potong di bulan sekarang -- nggak usah nampilin
  // bulan yang belum kejadian (batang nol Agu-Des cuma bikin noise & ngecilin skala batang
  // yang beneran ada datanya). Tahun lampau tetap full Jan-Des.
  const skrg = new Date();
  const bulanAkhir = (Number(filterTahun) === skrg.getFullYear()) ? (skrg.getMonth() + 1) : 12;

  // perBulan[bulan][seriesKey] = totalOmset
  const perBulan = {};
  for(let b = 1; b <= 12; b++){
    perBulan[b] = {};
    seriesList.forEach(function(s){ perBulan[b][s.key] = 0; });
  }
  seriesList.forEach(function(s){
    (dataByKey[s.key] || []).forEach(function(t){
      if(String(t.tahun) !== filterTahun) return;
      if(!perBulan[t.bulan]) return;
      perBulan[t.bulan][s.key] += t.totalOmset;
    });
  });

  let maxNilai = 1;
  for(let b = 1; b <= bulanAkhir; b++){
    seriesList.forEach(function(s){ maxNilai = Math.max(maxNilai, perBulan[b][s.key]); });
  }

  const html = [];
  for(let b = 1; b <= bulanAkhir; b++){
    const barsHtml = seriesList.map(function(s){
      const nilai = perBulan[b][s.key];
      const heightPx = Math.max(nilai > 0 ? 2 : 0, Math.round((nilai / maxNilai) * MAKS_TINGGI_BATANG));
      const w = warnaMap[s.key];
      // flex:1 + max-width (BUKAN width fixed px) -- batang ikut nyusut kalau
      // layar sempit, nggak maksa lebar sendiri yang bisa dorong chart overflow
      // ke samping. max-width cuma nahan biar nggak kelewat lebar di layar gede.
      return '<div title="' + s.label + ': ' + dbFormatRupiah(nilai) + '" style="flex:1;min-width:0;max-width:14px;height:' + heightPx +
        'px;background:' + w.bg + ';border:1.5px solid ' + w.border + ';border-radius:2px 2px 0 0;box-sizing:border-box"></div>';
    }).join("");
    html.push(
      '<div class="db-chart-col">' +
        '<div style="display:flex;align-items:flex-end;justify-content:center;gap:2px;height:' + MAKS_TINGGI_BATANG + 'px;width:100%;min-width:0">' + barsHtml + '</div>' +
        '<div class="db-chart-label">' + DB_BULAN_NAMA[b-1].slice(0,3) + '</div>' +
      '</div>'
    );
  }
  chartEl.innerHTML = html.join("");
}

function dbRenderAgingSummary(ringkasanBucket){
  const gridEl = document.getElementById("db-aging-summary");
  const totalInvoice = ringkasanBucket.reduce(function(sum, b){ return sum + b.jumlahInvoice; }, 0);
  const cardSemua = '<div class="db-stat-card db-card-btn' + (dbAgingActiveFilter === "semua" ? " active" : "") + '" onclick="dbSelectAgingFilter(\'semua\')" style="background:var(--white);border:1px solid var(--line)">' +
      '<div class="db-stat-num" style="color:var(--ink)">' + totalInvoice + '</div>' +
      '<div class="db-stat-label" style="color:var(--ink-soft)">SEMUA BELUM LUNAS</div>' +
    '</div>';
  const cardsBucket = ringkasanBucket.map(function(b){
    const warna = DB_AGING_WARNA[b.key];
    const active = (dbAgingActiveFilter === b.key) ? " active" : "";
    return '<div class="db-stat-card db-card-btn db-aging-card' + active + '" onclick="dbSelectAgingFilter(\'' + b.key + '\')" style="background:' + warna.bg + ';border:1px solid ' + warna.border + '">' +
      '<div class="db-aging-label-row">' +
        '<span class="db-aging-dot" style="background:' + warna.teks + '"></span>' +
        '<span class="db-stat-label" style="color:' + warna.teks + '">' + b.label.toUpperCase() + '</span>' +
      '</div>' +
      '<div class="db-stat-num" style="color:' + warna.teks + ';margin-top:4px">' + b.jumlahInvoice + '</div>' +
      '<div style="font-size:10px;color:' + warna.teks + ';margin-top:2px;font-family:monospace">' + dbFormatRupiahRingkas(b.totalOutstanding) + '</div>' +
    '</div>';
  }).join("");
  gridEl.innerHTML = cardSemua + cardsBucket;
}

function dbSelectAgingFilter(filterKey){
  dbAgingActiveFilter = filterKey;
  document.querySelectorAll("#db-aging-summary .db-card-btn").forEach(function(card){
    card.classList.toggle("active", card.getAttribute("onclick").indexOf("'" + filterKey + "'") !== -1);
  });
  dbRenderAgingList((window.DB_AGING || {}).daftarPiutang || [], filterKey);
}

function dbRenderAgingList(list, filter){
  const el = document.getElementById("db-aging-list");
  const filtered = (filter === "semua") ? list : list.filter(function(p){ return p.bucket === filter; });
  if(!filtered.length){
    el.innerHTML = '<p style="color:var(--ink-soft);font-size:13px;padding:16px">Tidak ada piutang untuk filter ini. \u2705</p>';
    return;
  }
  el.innerHTML = filtered.map(function(p){
    const warna = DB_AGING_WARNA[p.bucket];
    return '<div class="db-attention-card">' +
      '<div>' +
        '<span style="font-family:monospace;font-size:11px;color:var(--thread)">' + rjdEscapeHtml_(p.idInvoice) + '</span>' +
        '<span style="font-size:10px;color:var(--ink-soft);margin-left:8px">' + rjdEscapeHtml_(p.kodeOrder) + '</span>' +
        '<div style="font-size:11px;color:var(--ink-soft);margin-top:2px">' + rjdEscapeHtml_(p.namaKlien) + ' &#183; ' + rjdEscapeHtml_(p.tanggal) + '</div>' +
      '</div>' +
      '<div style="text-align:right">' +
        '<span class="db-attention-badge" style="background:' + warna.bg + ';color:' + warna.teks + '">' + p.hari + ' HARI</span>' +
        '<div style="font-weight:700;font-size:14px;margin-top:4px">' + dbFormatRupiah(p.outstanding) + '</div>' +
      '</div>' +
    '</div>';
  }).join("");
}

function dbFetch() {
  // ---------- SATPAM HALAMAN (Lapis 2, 6 Agustus 2026) ----------
  // Isi lama fungsi ini dipindah UTUH ke dbFetchIsi_ di bawah; yang berubah cuma
  // ada gerbang di depannya. Login Google berhasil untuk email siapa pun --
  // itu bukti kepemilikan email, bukan bukti hak masuk. Tanpa gerbang ini,
  // klien yang tahu URL halaman ini melihat seluruh kerangkanya.
  //
  // Dibungkus `typeof`: kalau simpro-global.js gagal dimuat (jsDelivr mati),
  // halaman WAJIB tetap jalan. Kehilangan satpam jauh lebih ringan daripada
  // seluruh halaman staff mati serentak -- dan backend (pastikanBoleh_ di
  // akses-role.gs) tetap menolak datanya, jadi tidak ada yang bocor.
  if (typeof rjdJagaHalaman === "function") {
    rjdJagaHalaman(DB_ID_TOKEN, DB_API_URL, dbFetchIsi_);
  } else {
    dbFetchIsi_();
  }
}

/* v229 -- SNAPSHOT LOKAL. Dashboard tertinggal di v228 (berkas ini tidak ikut
   dalam paket itu), padahal ia justru halaman pembuka bagi peran keuangan.
   Umurnya 1 hari, sama dengan Kas: isinya omset & umur piutang, angka yang
   dipakai mengambil keputusan -- bukan daftar yang tinggal disegarkan. */
var DB_SUDAH_SEGAR = false;
var DB_SNAP_UMUR_MENIT = 24 * 60;
var DB_SNAP_WAKTU = null;

function dbFetchIsi_() {
  if (!DB_SUDAH_SEGAR && typeof rjdSnapshotBaca_ === "function") {
    var snap = rjdSnapshotBaca_("dashboard", DB_SNAP_UMUR_MENIT);
    if (snap && snap.data) {
      try {
        DB_SNAP_WAKTU = snap.waktu;
        dbRender(snap.data, snap.waktu);
        dbMasukHalaman_();   // v496
        if (typeof rjdSnapshotBar_ === "function") rjdSnapshotBar_("db-results", snap.waktu);
      } catch (e) {
        // Bentuk data lama yang tidak lagi cocok dengan dbRender tidak boleh
        // menjatuhkan halaman -- buang snapshotnya, lanjut ke permintaan segar.
        DB_SNAP_WAKTU = null;
      }
    }
  }
  let tiba = false;
  fetch(DB_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: DB_ID_TOKEN, page: "dashboard" })
  })
  .then(function(r){ return r.json(); })
  .then(function(data){
    tiba = true;
    if(data.error){
      dbClearCachedToken(true);
      document.getElementById("db-error-message").textContent = data.error;
      const navLogoutErr = document.getElementById("db-nav-logout");
      if(navLogoutErr) navLogoutErr.classList.add("hidden");
      const navTrackingErr = document.getElementById("db-nav-tracking");
      if(navTrackingErr) navTrackingErr.classList.add("hidden");
      const navRefreshErr = document.getElementById("db-nav-refresh");
      if(navRefreshErr) navRefreshErr.classList.add("hidden");
      dbShow("db-error");
      return;
    }
    dbRender(data);
    dbMasukHalaman_();   // v496: sekali saja -- kalau snapshot sudah tampil, data segar menggantinya di tempat
    DB_SUDAH_SEGAR = true; DB_SNAP_WAKTU = null;
    if (typeof rjdSnapshotSimpan_ === "function") rjdSnapshotSimpan_("dashboard", data);
    if (typeof rjdSnapshotBarHapus_ === "function") rjdSnapshotBarHapus_("db-results");
  })
  .catch(function(galat){
    // Datanya sudah tiba, jadi yang gagal adalah tampilannya. Jangan dilaporkan sebagai jaringan: orang akan mencoba lagi berkali-kali.
    if (tiba) {
      console.error(galat);
      document.getElementById("db-error-message").textContent = "Data sudah diterima tetapi gagal ditampilkan (" + String(galat && galat.message || galat) + "). Ini cacat tampilan, bukan gangguan jaringan.";
      dbShow("db-error");
      return;
    }
    // v229: kalau angka yang sedang tampil berasal dari snapshot, JANGAN
    // tutup dengan layar galat penuh -- itu membuang data yang masih berguna.
    // Katakan apa adanya bahwa angkanya bukan yang terbaru.
    if (DB_SNAP_WAKTU && typeof rjdSnapshotBarGagal_ === "function") {
      rjdSnapshotBarGagal_("db-results", DB_SNAP_WAKTU);
      return;
    }
    document.getElementById("db-error-message").textContent = "Gagal menghubungi server. Coba beberapa saat lagi.";
    dbShow("db-error");
  });
}

var DB_REFRESHING = false; // cegah klik dobel numpuk request bareng

/**
 * Refresh data TANPA reload browser -- dipanggil dari tombol ikon di nav bar
 * (sebelah tombol Keluar). Pola sama kayak lpRefreshData() di Portal Klien: gagal
 * diam-diam (data lama TETAP ditampilkan, ikon kasih tanda merah sebentar), bukan
 * dilempar ke layar error penuh -- itu cuma buat kasus token beneran ditolak backend.
 *
 * Tab, laporan rinci, lipatan, dan "Lihat N lagi" yang sedang terbuka tetap: keadaannya disimpan di luar render (DB_TAB, DB_BUKA, DB_SEMUA,
 * dbKontrolActiveSubtab, dbAgingActiveFilter). dbSwitchTab dipanggil lagi supaya Estimasi selesai dihitung ulang kalau sedang dibuka.
 */
function dbRefreshData(){
  if(DB_REFRESHING) return;
  DB_REFRESHING = true;
  JP_DATA = null; // paksa hitung ulang jadwal produksi setelah Refresh

  const btn = document.getElementById("db-nav-refresh");
  const icon = document.getElementById("db-refresh-icon");
  if(btn) btn.disabled = true;
  if(icon) icon.classList.add("spinning");

  fetch(DB_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: DB_ID_TOKEN, page: "dashboard" })
  })
  .then(function(r){ return r.json(); })
  .then(function(data){
    if(data.error){
      dbClearCachedToken(true);
      document.getElementById("db-error-message").textContent = data.error;
      const navLogoutErr = document.getElementById("db-nav-logout");
      if(navLogoutErr) navLogoutErr.classList.add("hidden");
      const navTrackingErr = document.getElementById("db-nav-tracking");
      if(navTrackingErr) navTrackingErr.classList.add("hidden");
      if(btn) btn.classList.add("hidden");
      dbShow("db-error");
      return;
    }
    dbRender(data);
    dbSwitchTab(dbTabAktif_()); // Estimasi selesai ikut dihitung ulang (JP_DATA dikosongkan di atas)
    // Tanpa dua baris ini bilah "data tersimpan" tetap terpasang di atas angka yang sudah baru.
    if (typeof rjdSnapshotSimpan_ === "function") rjdSnapshotSimpan_("dashboard", data);
    if (typeof rjdSnapshotBarHapus_ === "function") rjdSnapshotBarHapus_("db-results");
  })
  .catch(function(){
    // Gagal diam-diam -- kasih tanda merah sebentar di ikon, data lama tetap kebuka.
    if(btn){
      btn.classList.add("nav-icon-btn--error");
      btn.title = "Gagal refresh, coba lagi";
      setTimeout(function(){
        btn.classList.remove("nav-icon-btn--error");
        btn.title = "Refresh data";
      }, 3000);
    }
  })
  .finally(function(){
    DB_REFRESHING = false;
    if(btn) btn.disabled = false;
    if(icon) icon.classList.remove("spinning");
  });
}

// waktu = saat datanya diambil; kosong = baru saja. Snapshot menyebut jam SNAPSHOT-nya, dan tanggalnya kalau bukan hari ini.
function dbUpdateLastRefreshed(waktu){
  const el = document.getElementById("db-last-updated"); if(!el) return;
  const w = waktu || new Date(), jam = String(w.getHours()).padStart(2, "0") + "." + String(w.getMinutes()).padStart(2, "0");
  el.textContent = "Diperbarui " + (w.toDateString() === new Date().toDateString() ? "" : w.getDate() + " " + DB_BULAN_NAMA[w.getMonth()].slice(0, 3) + ", ") + jam;
}

function dbFormatRupiah(n){
  return "Rp " + Math.round(n).toLocaleString("id-ID");
}

// Versi ringkas khusus buat kartu statistik (ruang sempit) — >=1jt disingkat "Rp X,Xjt"
/**
 * Kumpulan nilai unik dari array, dibuang yang kosong/null, diurutkan alfabetis.
 * Dipakai buat isi dropdown filter Lokasi/Divisi di tab Kinerja Tim dari data
 * yang udah ada (bukan query terpisah ke backend).
 */
function dbUniqueSorted(arr){
  const seen = {};
  const out = [];
  arr.forEach(function(v){
    if(v && !seen[v]){ seen[v] = true; out.push(v); }
  });
  return out.sort();
}

/** Format Date jadi "yyyy-MM-dd" pakai JS biasa -- INI JALAN DI BROWSER, bukan
 * Apps Script, jadi Utilities.formatDate() nggak tersedia di sini. */
function dbFormatYmd(d){
  const mm = d.getMonth() + 1;
  const dd = d.getDate();
  return d.getFullYear() + "-" + (mm < 10 ? "0" : "") + mm + "-" + (dd < 10 ? "0" : "") + dd;
}

/**
 * Isi dropdown Lokasi & Divisi dari data window.DB_LEADERBOARD_OPERATOR yang
 * udah dikirim backend (bukan dari sheet -- itu udah kepake buat men-generate
 * leaderboardOperator-nya sendiri). Dipanggil sekali per dbRender(), value
 * yang lagi dipilih dipertahankan (biar nggak ke-reset kalau Refresh).
 */
function dbSetupKinerjaFilter(){
  const data = window.DB_LEADERBOARD_OPERATOR || [];
  const lokasiSel = document.getElementById("db-kinerja-lokasi");
  const divisiSel = document.getElementById("db-kinerja-divisi");
  if(!lokasiSel || !divisiSel) return;

  const lokasiList = dbUniqueSorted(data.map(function(d){ return d.lokasi; }));
  const divisiList = dbUniqueSorted(data.map(function(d){ return d.divisi; }));

  const curLokasi = lokasiSel.value;
  lokasiSel.innerHTML = '<option value="">Semua Lokasi</option>' +
    lokasiList.map(function(l){ return '<option value="' + l + '">' + l + '</option>'; }).join("");
  lokasiSel.value = curLokasi;

  const curDivisi = divisiSel.value;
  divisiSel.innerHTML = '<option value="">Semua Divisi</option>' +
    divisiList.map(function(d){ return '<option value="' + d + '">' + d + '</option>'; }).join("");
  divisiSel.value = curDivisi;

  lokasiSel.onchange = dbRenderKinerja;
  divisiSel.onchange = dbRenderKinerja;
  const periodeSel = document.getElementById("db-kinerja-periode");
  if(periodeSel) periodeSel.onchange = dbRenderKinerja;
}

/**
 * Render leaderboard operator, sesuai filter Lokasi/Divisi/Periode aktif.
 *
 * CATATAN PENTING soal "rata-rata ter-bobot/hari": ini SUM(weightedOutput
 * harian) / jumlah HARI KERJA TERCATAT -- bukan hitung ulang weighted-average
 * yang presisi lintas beberapa hari dari nol (backend cuma ngirim
 * weightedOutput per hari, bukan sumOutputXCycle/sumCycleTime mentahnya per
 * hari). Ini pola SAMA PERSIS kayak yang dulu dipakai tab Produktivitas per
 * Lokasi (rataRata = sumWeighted/jumlahHari) -- sengaja konsisten.
 *
 * Konsekuensinya: operator yang cuma kerja 1-2 hari tercatat dalam periode
 * filter bisa keliatan ranking tinggi walau sample-nya kecil (1 hari bagus
 * bisa nge-dominasi rata-rata). Makanya "jumlah hari kerja" SENGAJA
 * ditampilkan bareng di tiap baris -- bukan disembunyikan -- biar Femri bisa
 * nilai sendiri mana ranking yang representatif vs kebetulan.
 */
function dbRenderKinerja(){
  const data = window.DB_LEADERBOARD_OPERATOR || [];
  const listEl = document.getElementById("db-kinerja-list");
  if(!listEl) return;

  const lokasiFilter = (document.getElementById("db-kinerja-lokasi") || {}).value || "";
  const divisiFilter = (document.getElementById("db-kinerja-divisi") || {}).value || "";
  const periodeHari = Number((document.getElementById("db-kinerja-periode") || {}).value || 30);

  const batas = new Date();
  batas.setDate(batas.getDate() - periodeHari);
  const batasKey = dbFormatYmd(batas);

  const filtered = data.filter(function(d){
    if(d.tanggal < batasKey) return false;
    if(lokasiFilter && d.lokasi !== lokasiFilter) return false;
    if(divisiFilter && d.divisi !== divisiFilter) return false;
    return true;
  });

  // Agregasi lintas hari per Nama
  const perNama = {};
  filtered.forEach(function(d){
    if(!perNama[d.nama]){
      perNama[d.nama] = { nama: d.nama, sumWeighted: 0, rawOutput: 0, hariSet: {}, lokasiSet: {}, divisiSet: {} };
    }
    const p = perNama[d.nama];
    p.sumWeighted += d.weightedOutput;
    p.rawOutput += d.rawOutput;
    p.hariSet[d.tanggal] = true;
    p.lokasiSet[d.lokasi] = true;
    p.divisiSet[d.divisi] = true;
  });

  const ranking = Object.keys(perNama).map(function(k){
    const p = perNama[k];
    const jumlahHari = Object.keys(p.hariSet).length;
    return {
      nama: p.nama,
      rataRataTerbobot: jumlahHari ? Math.round((p.sumWeighted / jumlahHari) * 100) / 100 : 0,
      rawOutput: p.rawOutput,
      jumlahHari: jumlahHari,
      lokasiLabel: Object.keys(p.lokasiSet).join(", "),
      divisiLabel: Object.keys(p.divisiSet).join(", ")
    };
  });

  ranking.sort(function(a, b){ return b.rataRataTerbobot - a.rataRataTerbobot; });

  if(!ranking.length){
    listEl.innerHTML = '<p style="color:var(--ink-soft);font-size:13px">Tidak ada data produktivitas operator untuk filter/periode ini.</p>';
    return;
  }

  // Ambang sampel: operator dgn hari kerja tercatat < AMBANG_HARI dipisah dari ranking
  // utama. Alasan: rata-rata ter-bobot/hari jadi liar kalau sampelnya kecil -- 1-2 hari
  // yang kebetulan bagus bisa nge-dominasi & nangkring di #1 padahal bukan yang paling
  // produktif beneran. Mereka TETAP ditampilkan (transparan, bukan disembunyikan), tapi
  // nggak diperingkat. Ambang diturunin ke 3 buat periode pendek (7 hari) biar ranking
  // utama nggak kosong; selain itu 7 hari kerja sebagai lantai statistik.
  const AMBANG_HARI = (periodeHari <= 7) ? 3 : 7;
  const utama = ranking.filter(function(r){ return r.jumlahHari >= AMBANG_HARI; });
  const belumCukup = ranking.filter(function(r){ return r.jumlahHari < AMBANG_HARI; });

  function barisKinerja(row, peringkat){
    // Lencana peringkat (adopsi prioritas 5 dari mockup redesign): #1 emas, #2 perak,
    // #3 perunggu, sisanya abu -- biar "siapa juara" kebaca sekejap, bukan deretan
    // #angka datar. Peringkat 0 = sampel belum cukup, nggak dikasih lencana.
    var rankHtml = "";
    if(peringkat){
      var tier = peringkat === 1 ? "gold" : (peringkat === 2 ? "silver" : (peringkat === 3 ? "bronze" : "plain"));
      rankHtml = '<span class="db-rank-badge db-rank-' + tier + '">' + peringkat + '</span>';
    }
    return '<div class="db-client-row' + (peringkat ? '' : ' db-kinerja-muted') + '">' +
      '<div class="db-kinerja-nama">' + rankHtml + '<span>' + row.nama +
        '<div style="font-size:11px;color:var(--ink-soft);margin-top:2px">' + row.divisiLabel + ' &#183; ' + row.lokasiLabel + '</div></span></div>' +
      '<div style="text-align:center;font-weight:700">' + row.rataRataTerbobot + '</div>' +
      '<div style="text-align:right">' + row.rawOutput + ' pcs' +
        '<div style="font-size:11px;color:var(--ink-soft)">' + row.jumlahHari + ' hari kerja</div></div>' +
    '</div>';
  }

  const kepala = '<div class="db-client-head"><div>OPERATOR</div><div style="text-align:center">RATA&#8211;RATA TER-BOBOT/HARI</div><div style="text-align:right">OUTPUT MENTAH</div></div>';

  let html = "";
  if(utama.length){
    html += '<div class="db-client-table">' + kepala +
      utama.map(function(row, idx){ return barisKinerja(row, idx + 1); }).join("") +
    '</div>';
  } else {
    html += '<p style="color:var(--ink-soft);font-size:13px;margin:0 0 12px">Belum ada operator dengan sampel cukup (&#8805; ' + AMBANG_HARI + ' hari kerja) di periode ini &#8212; semua di bawah masih sampel kecil, jadi nggak diperingkat.</p>';
  }

  if(belumCukup.length){
    html += '<div class="db-kinerja-subhead">Sampel belum cukup <span>&#183; &lt; ' + AMBANG_HARI + ' hari kerja &#183; nggak ikut diperingkat</span></div>' +
      '<div class="db-client-table">' + (utama.length ? '' : kepala) +
        belumCukup.map(function(row){ return barisKinerja(row, 0); }).join("") +
      '</div>';
  }

  listEl.innerHTML = html;
}

function dbFormatRupiahRingkas(n){
  if(n >= 1000000){
    return "Rp " + (n/1000000).toLocaleString("id-ID", {maximumFractionDigits:1}) + "jt";
  }
  return dbFormatRupiah(n);
}

/* ============================================================================
 * RUPA BARU (Femri 15 Des 2026, versi gabungan: "lanjut bangun yang gabungan")
 * ============================================================================
 * Empat angka selalu di atas, lalu TIGA tab: Urusan (apa yang harus dibereskan), Perjalanan order (order ada di mana), Laporan (umur tagihan,
 * piutang per klien, dan pintu ke lima laporan rinci: Daftar tagihan, Omset, Kinerja tim, Estimasi selesai, Kontrol data).
 *
 * Kerangkanya disusun dari sini, bukan dari template Blogger: template v408 tetap dipakai, jadi rilisnya tanpa tempel template. dbSusunRupa_
 * mengganti isi #db-results SEKALI dan memindahkan panel laporan rinci (elemennya, bukan salinannya) ke kerangka baru. Panel lama yang
 * digantikan (distribusi tahap, Perlu Perhatian, Ringkasan Klien, tiga paling mendesak, kotak konsentrasi piutang) ikut terbuang.
 *
 * SUMBER ANGKANYA, supaya yang tampil bersamaan selalu klop:
 *   - Di produksi = detailProduksi: aktif dan belum (selesai + dikirim). Telat dihitung dari tenggat order di daftar itu. Angka lama
 *     (ringkasan.orderTerlambat) ikut menghitung order yang sudah dikirim dan tinggal tagihan; badge "terlambat" milik perluPerhatian justru
 *     melewatkan order telat yang baru terkirim sebagian.
 *   - Sudah dikirim = sudahDikirimMenungguAdmin. Dijumlah dengan Di produksi = order aktif.
 *   - Belum dibayar, Tagih, umur tagihan = agingPiutang, per INVOICE. Invoice order yang masih di produksi (dikirim sebagian) ikut, dan barisnya
 *     menyebut "masih diproduksi".
 *   - Order telat yang sudah selesai tampil di dua kelompok Urusan (telat dan kirim); baris telatnya menyebut "siap dikirim". Angka di tab =
 *     jumlah angka kelompoknya.
 *
 * HP dan laptop memakai susunan yang berbeda (lipatan / dua kolom, alur / papan), jadi digambar ulang saat lebarnya melewati DB_LEBAR. */
const DB_LEBAR = window.matchMedia("(min-width: 1000px)");
const DB_TAB_UTAMA = { urusan: "Urusan", perjalanan: "Perjalanan order", laporan: "Laporan" };
const DB_SUB = { aging: "Daftar tagihan", omset: "Omset", kinerja: "Kinerja tim", jadwal: "Estimasi selesai", kontrol: "Kontrol data" };
const DB_SUB_KET = { omset: "Order, invoice, dan produksi per bulan", kinerja: "Hasil kerja per operator", jadwal: "Perkiraan tanggal tiap order", kontrol: "Order yang catatannya bolong" };
const DB_UMUR = [["0-14", "Sampai 14 hari"], ["15-30", "15 sampai 30 hari"], ["31-60", "31 sampai 60 hari"], ["60+", "Lebih dari 60 hari"]];
const DB_HARI_TAGIH = 14;       // masa tunggu yang wajar; sama dengan THRESHOLD_HARI_PELUNASAN dan ember pertama AGING_BUCKETS di server
const DB_MAKS_BARIS = 8;        // sisanya di balik "Lihat N lagi"
var DB_TAB = "urusan";          // tab atau laporan rinci yang sedang terbuka
var DB_OLAH = null;             // hasil dbOlah_ dari data terakhir
var DB_BUKA = { urusan: "telat", alur: null };   // lipatan yang terbuka di HP; alur null = belum dipilih orang, dibuka tahap yang ordernya paling banyak
var DB_SEMUA = {};              // daftar yang "Lihat N lagi"-nya sudah ditekan

function dbSusunRupa_(){
  const r = document.getElementById("db-results");
  if(!r || document.getElementById("db-tabkartu")) return;
  const sub = Object.keys(DB_SUB).map(function(k){ return r.querySelector('.lp-section-panel[data-panel="' + k + '"]'); }).filter(Boolean);
  const tab = function(k){ return '<button type="button" class="lp-section-tab' + (k === DB_TAB ? ' active' : '') + '" data-section="' + k + '" aria-pressed="' + (k === DB_TAB) + '" onclick="dbKlikTab_(\'' + k + '\')">' + DB_TAB_UTAMA[k] + (k === "urusan" ? '<span id="db-tab-urusan"></span>' : '') + '</button>'; };
  r.innerHTML =
    '<div class="dbu-sapa"><h1>Halo, <span id="db-staff-nama"></span></h1><span id="db-last-updated"></span></div>' +
    '<div class="dbu-kartu dbu-angka" id="db-ringkasan"></div>' +
    '<div class="rjd-tabkartu" id="db-tabkartu"><div class="rjd-tabkartu-deret" id="db-section-tabs" role="group" aria-label="Bagian Dashboard">' + Object.keys(DB_TAB_UTAMA).map(tab).join("") + '</div></div>' +
    Object.keys(DB_TAB_UTAMA).map(function(k){ return '<div class="lp-section-panel dbu-panel" data-panel="' + k + '" id="db-panel-' + k + '"' + (k === DB_TAB ? '' : ' style="display:none"') + '></div>'; }).join("") +
    '<div class="dbu-sub-kepala hidden" id="db-sub-kepala"><button type="button" class="dbu-kembali" onclick="dbGoToTab(\'laporan\')">' + dbIkon_("kiri") + 'Laporan</button><h2 id="db-sub-judul"></h2></div>';
  sub.forEach(function(p){ p.style.display = "none"; r.appendChild(p); });
  if(typeof rjdTabKartuRoda_ === "function") rjdTabKartuRoda_(document.getElementById("db-section-tabs"));
}

/* ---------- data server -> bentuk yang digambar ---------- */
// "261014/Kemeja Kerja" -> nomor dan nama artikelnya. Tanpa garis miring: seluruhnya dipakai sebagai nama.
function dbKode_(kode){
  const s = String(kode == null ? "" : kode), i = s.indexOf("/");
  return i > 0 ? { id: s.slice(0, i).trim(), nama: s.slice(i + 1).trim() || s } : { id: "", nama: s };
}
// Tenggat dari formatTanggal server ("27 November 2026") -> selisih hari dari hari ini; minus = lewat. null = kosong atau tidak terbaca.
function dbSisaHari_(teks){
  const m = /^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/.exec(String(teks || "").trim()), b = m ? DB_BULAN_NAMA.indexOf(m[2]) : -1;
  if(b < 0) return null;
  const kini = new Date(); kini.setHours(0, 0, 0, 0);
  return Math.round((new Date(Number(m[3]), b, Number(m[1])) - kini) / 86400000);
}
function dbOlah_(data){
  const perlu = data.perluPerhatian || [], aging = data.agingPiutang || {}, siap = {};
  perlu.forEach(function(p){ if((p.jenisList || []).indexOf("menunggu_pengiriman") !== -1) siap[p.kodeOrder] = true; });
  const order = function(o){
    const k = dbKode_(o.kodeOrder);
    return { kode: o.kodeOrder, id: k.id, nama: k.nama, klien: o.namaKlien || "", pcs: Number(o.jumlah) || 0, tahap: o.tahap && o.tahap !== "-" ? o.tahap : "", tenggat: o.deadline || "", hari: dbSisaHari_(o.deadline), siap: !!siap[o.kodeOrder] };
  };
  const urut = function(o){ return o.hari === null ? 1e6 : o.hari; };   // paling telat dulu, yang tanpa tenggat terakhir
  const produksi = (data.detailProduksi || []).map(order).sort(function(a, b){ return urut(a) - urut(b); }), diProduksi = {};
  produksi.forEach(function(o){ diProduksi[o.kode] = true; });
  const invoice = (aging.daftarPiutang || []).map(function(p){
    return { inv: p.idInvoice, nama: dbKode_(p.kodeOrder).nama, klien: p.namaKlien || "", hari: Number(p.hari) || 0, sisa: Number(p.outstanding) || 0, ember: p.bucket, jalan: !!diProduksi[p.kodeOrder] };
  }).sort(function(a, b){ return b.hari - a.hari; });
  const tahap = (data.distribusiTahap || []).map(function(t){ return { nama: t.tahap, order: produksi.filter(function(o){ return o.tahap === t.tahap; }) }; });
  const dikenal = tahap.map(function(t){ return t.nama; }), lain = produksi.filter(function(o){ return dikenal.indexOf(o.tahap) === -1; });
  if(lain.length) tahap.unshift({ nama: "Tahap belum dicatat", order: lain });   // tanpa ini jumlah papan kurang dari angka "Di produksi"
  return {
    produksi: produksi, tahap: tahap,
    telat: produksi.filter(function(o){ return o.hari !== null && o.hari < 0; }),
    siap: produksi.filter(function(o){ return o.siap; }),
    // Yang belum dikirim ada di "siap": invoicenya menyusul surat jalannya.
    tanpaInvoice: perlu.filter(function(p){ return p.sudahDikirim && (p.jenisList || []).indexOf("menunggu_invoice") !== -1; }).map(order),
    invoice: invoice,
    lewat: invoice.filter(function(p){ return p.hari > DB_HARI_TAGIH; }),
    baru: invoice.filter(function(p){ return p.hari <= DB_HARI_TAGIH; }),
    totalTagihan: dbJumlah_(invoice, "sisa"),
    dikirim: data.sudahDikirimMenungguAdmin || 0,
    ember: aging.ringkasanBucket || [],
    klien: (data.ringkasanKlien || []).slice().sort(function(a, b){ return (b.outstanding || 0) - (a.outstanding || 0); })
  };
}
function dbJumlah_(daftar, kunci){ return daftar.reduce(function(s, x){ return s + x[kunci]; }, 0); }
function dbRibu_(n){ return Number(n || 0).toLocaleString("id-ID"); }

/* ---------- potongan bersama ---------- */
function dbIkon_(n){
  const d = { bawah: "M6 9l6 6l6-6", kanan: "M9 6l6 6l-6 6", kiri: "M15 6l-6 6l6 6" }[n];
  return '<svg class="dbu-ikon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"></path></svg>';
}
// [teks, warna] keadaan tenggat satu order.
function dbTenggat_(o){
  if(o.hari === null) return [o.tenggat || "tanpa tenggat", ""];
  if(o.hari < 0) return ["telat " + dbRibu_(-o.hari) + " hari", "merah"];
  if(o.hari < 2) return [o.hari === 0 ? "hari ini" : "besok", "kuning"];
  return [dbRibu_(o.hari) + " hari lagi", o.hari <= 3 ? "kuning" : ""];
}
function dbWarnaUmur_(hari){ return hari > 60 ? "merah" : hari > DB_HARI_TAGIH ? "kuning" : ""; }
function dbKet_(a, b){ return [a, b].filter(Boolean).join(" · "); }
function dbPcs_(n){ return dbRibu_(n) + ' <small>pcs</small>'; }
// Satu baris: nama dan jumlah di atas, keterangan dan keadaan di bawah. awalan = teks pudar di depan keadaan. kanan = HTML, yang lain teks.
function dbBaris_(nama, ket, kanan, keadaan, warna, awalan){
  return '<div class="dbu-baris"><span class="dbu-baris-nama">' + rjdEscapeHtml_(nama) + '</span><span class="dbu-baris-nilai">' + kanan + '</span>' +
    '<span class="dbu-baris-ket">' + rjdEscapeHtml_(ket) + '</span><span class="dbu-baris-keadaan">' + (awalan ? rjdEscapeHtml_(awalan) + ', ' : '') + '<span class="' + (warna || "") + '">' + rjdEscapeHtml_(keadaan) + '</span></span></div>';
}
function dbBarisOrder_(o, sebutTahap){
  const t = dbTenggat_(o);
  return dbBaris_(o.nama, dbKet_(o.id, o.klien), dbPcs_(o.pcs), t[0], t[1], sebutTahap ? (o.siap ? "siap dikirim" : o.tahap.replace("Packing & Kirim", "Packing")) : "");
}
function dbBarisKirim_(o){ return dbBaris_(o.nama, dbKet_(o.id, o.klien), dbPcs_(o.pcs), "sudah dikirim"); }
function dbBarisInvoice_(p){ return dbBaris_(p.nama, dbKet_(p.klien, p.inv), dbFormatRupiahRingkas(p.sisa), dbRibu_(p.hari) + " hari", dbWarnaUmur_(p.hari), p.jalan ? "masih diproduksi" : ""); }
// Daftar panjang dipotong; sisanya sudah digambar tapi tersembunyi, dibuka di tempat. Yang sudah dibuka tetap terbuka sesudah Refresh.
function dbDaftar_(kunci, baris, maks){
  const n = baris.length - maks;
  if(n <= 0 || DB_SEMUA[kunci]) return baris.join("");
  return baris.slice(0, maks).join("") + '<div class="dbu-sisa" hidden>' + baris.slice(maks).join("") + '</div>' +
    '<button type="button" class="dbu-lagi" data-k="' + rjdEscapeHtml_(kunci) + '" onclick="dbLihatLagi_(this)">Lihat ' + n + ' lagi</button>';
}
function dbLihatLagi_(tombol){
  DB_SEMUA[tombol.dataset.k] = true;
  const sisa = tombol.previousElementSibling;
  if(sisa) sisa.hidden = false;
  tombol.remove();
}
/** Buka halaman lain tepat di tabnya, lewat mesin kotak Cari (nama tujuannya di RJD_CARI_TUJUAN). Tujuan yang tidak boleh dibuka peran ini = halamannya saja. */
function dbBuka_(id, path){
  const t = typeof rjdCariAmbil_ === "function" ? rjdCariAmbil_(id) : null;
  if(t && rjdCariBoleh_(t, rjdCariPeran_())) rjdCariKe_(t);
  else location.href = path;
}
function dbTombolBuka_(g, kelas){ return '<button type="button" class="' + kelas + '" onclick="dbBuka_(\'' + g.ke[0] + '\', \'' + g.ke[1] + '\')">' + g.tombol + '</button>'; }
/** Lipatan HP: satu terbuka per grup, ketukan kedua menutup. Kepala yang diketuk tetap di tempatnya walau lipatan di atasnya menutup. */
function dbLipat_(tombol){
  const el = tombol.closest(".dbu-lipat"), g = el.dataset.grup, y = tombol.getBoundingClientRect().top;
  DB_BUKA[g] = el.classList.contains("buka") ? "" : el.dataset.k;
  dbLipatTampil_(g);
  const geser = tombol.getBoundingClientRect().top - y;
  if(Math.abs(geser) > 1) window.scrollBy({ top: geser, left: 0, behavior: "instant" });
}
function dbLipatTampil_(g){
  document.querySelectorAll('#db-results .dbu-lipat[data-grup="' + g + '"]').forEach(function(el){
    const buka = el.dataset.k === DB_BUKA[g];
    el.classList.toggle("buka", buka);
    el.querySelector("[aria-expanded]").setAttribute("aria-expanded", String(buka));
    el.querySelector(".dbu-lipat-isi").hidden = !buka;
  });
}

/* ---------- empat angka ---------- */
function dbRenderAngka_(d){
  const n = d.produksi.length;
  const kotak = [
    ["perjalanan", "Di produksi", n + " order", dbRibu_(dbJumlah_(d.produksi, "pcs")) + " pcs", ""],
    ["telat", "Telat", d.telat.length + " order", "dari " + n + " di produksi", d.telat.length ? "merah" : ""],
    ["dikirim", "Sudah dikirim", d.dikirim + " order", "tinggal tagihan", ""],
    ["laporan", "Belum dibayar", dbFormatRupiahRingkas(d.totalTagihan), d.invoice.length + " invoice", ""]
  ];
  document.getElementById("db-ringkasan").innerHTML = kotak.map(function(k){
    return '<button type="button" class="dbu-angka-kotak" onclick="dbAngkaKe_(\'' + k[0] + '\')"><span class="dbu-angka-label">' + k[1] + '</span><span class="dbu-angka-nilai ' + k[4] + '">' + k[2] + '</span><span class="dbu-angka-ket">' + k[3] + '</span></button>';
  }).join("");
}
function dbAngkaKe_(k){
  if(k === "telat"){ DB_BUKA.urusan = "telat"; dbLipatTampil_("urusan"); }
  dbGoToTab(k === "telat" ? "urusan" : k === "dikirim" ? "perjalanan" : k);
  if(k === "dikirim" && !DB_LEBAR.matches) dbGulirKe_(document.getElementById("db-alur-dikirim"));   // di laptop papannya sudah berdampingan
}

/* ---------- tab Urusan ---------- */
function dbKelompokUrusan_(d){
  const pcs = function(a){ return dbRibu_(dbJumlah_(a, "pcs")) + " pcs"; };
  return [
    { k: "telat", daftar: d.telat, baris: function(o){ return dbBarisOrder_(o, true); }, judul: "Kejar yang telat", tombol: "Buka Produksi", ke: ["hal-produksi", "/p/produksi.html"], warna: "merah",
      ket: function(a){ return "Terlama " + dbRibu_(-a[0].hari) + " hari" + (a[0].tahap ? ", di " + a[0].tahap : ""); } },
    { k: "kirim", daftar: d.siap, baris: function(o){ return dbBarisOrder_(o, false); }, judul: "Kirim yang sudah selesai", tombol: "Buat surat jalan", ke: ["pengiriman-buat", "/p/pengiriman.html"],
      ket: function(a){ return pcs(a) + " menunggu surat jalan"; } },
    { k: "invoice", daftar: d.tanpaInvoice, baris: dbBarisKirim_, judul: "Buatkan invoice", tombol: "Buat invoice", ke: ["invoice-buat", "/p/invoice.html"],
      ket: function(a){ return pcs(a) + " sudah dikirim"; } },
    { k: "tagih", daftar: d.lewat, baris: dbBarisInvoice_, judul: "Tagih yang lewat " + DB_HARI_TAGIH + " hari", tombol: "Buka Invoice", ke: ["invoice-daftar", "/p/invoice.html"],
      ket: function(a){ return dbFormatRupiahRingkas(dbJumlah_(a, "sisa")) + " dari " + dbFormatRupiahRingkas(d.totalTagihan); } }
  ].filter(function(g){ return g.daftar.length; });
}
function dbRenderUrusan_(d){
  const el = document.getElementById("db-panel-urusan"), grup = dbKelompokUrusan_(d);
  const jumlah = grup.reduce(function(s, g){ return s + g.daftar.length; }, 0);
  document.getElementById("db-tab-urusan").textContent = jumlah ? " " + jumlah : "";
  el.classList.remove("dua");
  if(!grup.length){
    el.innerHTML = '<div class="dbu-kartu dbu-beres"><b>Tidak ada urusan yang tertunda.</b><span>Tidak ada order telat, barang yang menunggu dikirim, order tanpa invoice, atau tagihan lewat ' + DB_HARI_TAGIH + ' hari.</span></div>';
    return;
  }
  const kepala = function(g){ return '<span class="dbu-n ' + (g.warna || "") + '">' + g.daftar.length + '</span><span class="dbu-judul"><b>' + g.judul + '</b><small>' + rjdEscapeHtml_(g.ket(g.daftar)) + '</small></span>'; };
  const isi = function(g){ return dbDaftar_("urusan-" + g.k, g.daftar.map(g.baris), DB_MAKS_BARIS); };
  if(!DB_LEBAR.matches){
    if(DB_BUKA.urusan && !grup.some(function(g){ return g.k === DB_BUKA.urusan; })) DB_BUKA.urusan = grup[0].k;   // kelompok yang terbuka sudah beres: yang berikutnya
    el.innerHTML = '<div class="dbu-kartu">' + grup.map(function(g){
      return '<div class="dbu-lipat" data-grup="urusan" data-k="' + g.k + '"><button type="button" class="dbu-lipat-kepala" aria-expanded="false" onclick="dbLipat_(this)">' + kepala(g) + dbIkon_("bawah") + '</button>' +
        '<div class="dbu-lipat-isi" hidden>' + isi(g) + '<div class="dbu-aksi">' + dbTombolBuka_(g, "dbu-tombol") + '</div></div></div>';
    }).join("") + '</div>';
    dbLipatTampil_("urusan");
    return;
  }
  const kartu = function(a){ return '<div class="dbu-kartu">' + a.map(function(g){ return '<div class="dbu-grup" data-k="' + g.k + '"><div class="dbu-grup-kepala">' + kepala(g) + dbTombolBuka_(g, "dbu-tombol tipis") + '</div>' + isi(g) + '</div>'; }).join("") + '</div>'; };
  const kanan = grup.filter(function(g){ return g.k === "tagih"; }), kiri = grup.filter(function(g){ return g.k !== "tagih"; });
  el.classList.toggle("dua", !!(kiri.length && kanan.length));
  el.innerHTML = (kiri.length ? kartu(kiri) : "") + (kanan.length ? kartu(kanan) : "");
}

/* ---------- tab Perjalanan order ---------- */
function dbRenderPerjalanan_(d){
  const el = document.getElementById("db-panel-perjalanan"), laptop = DB_LEBAR.matches;
  el.classList.toggle("papan", laptop);
  if(laptop) dbPapan_(el, d); else dbAlur_(el, d);
}
function dbTelatDi_(daftar){ return daftar.filter(function(o){ return o.hari !== null && o.hari < 0; }).length; }
function dbPapan_(el, d){
  const isi = d.tahap.filter(function(t){ return t.order.length; }), pcs = function(a){ return dbRibu_(dbJumlah_(a, "pcs")) + " pcs"; };
  const kepala = function(a, b){ return '<div class="dbu-blok-kepala"><h2>' + a + '</h2><span>' + b + '</span></div>'; };
  const kolom = function(judul, n, ket, kartu, maks){ return '<div class="dbu-kolom"><div class="dbu-kolom-kepala"><b>' + rjdEscapeHtml_(judul) + '</b><span>' + n + '</span><small>' + ket + '</small></div>' + dbDaftar_("papan-" + judul, kartu, maks) + '</div>'; };
  const kartu = function(kode, nama, klien, kiri, kanan, warna, siap, telat){
    return '<div class="dbu-kk' + (telat ? ' telat' : '') + '" title="' + rjdEscapeHtml_(kode) + '"><b>' + rjdEscapeHtml_(nama) + '</b><small>' + rjdEscapeHtml_(klien) + '</small>' +
      '<span class="dbu-kk-bawah"><span>' + kiri + '</span><span class="' + (warna || "") + '">' + rjdEscapeHtml_(kanan) + '</span></span>' + (siap ? '<span class="dbu-kk-siap">siap dikirim</span>' : '') + '</div>';
  };
  const tahap = isi.map(function(t){
    return kolom(t.nama, t.order.length, pcs(t.order), t.order.map(function(o){ const w = dbTenggat_(o); return kartu(o.kode, o.nama, o.klien, dbRibu_(o.pcs) + " pcs", w[0], w[1], o.siap, w[1] === "merah"); }), 6);
  });
  const kirim = d.tanpaInvoice.map(function(o){ return kartu(o.kode, o.nama, o.klien, dbRibu_(o.pcs) + " pcs", "dikirim"); });
  const bayar = d.invoice.map(function(p){ return kartu(p.inv, p.nama, p.klien, dbFormatRupiahRingkas(p.sisa), dbRibu_(p.hari) + " hari", dbWarnaUmur_(p.hari)); });
  const sepi = d.tahap.filter(function(t){ return !t.order.length; }).map(function(t){ return rjdEscapeHtml_(t.nama); });
  el.innerHTML =
    '<div>' + kepala("Di produksi", d.produksi.length + " order, " + pcs(d.produksi) + (d.telat.length ? ", " + d.telat.length + " telat" : "")) +
      (isi.length ? '<div class="dbu-papan">' + tahap.join("") + '</div>' + (sepi.length ? '<p class="dbu-kosong-teks">Sedang kosong: ' + sepi.join(", ") + '.</p>' : '') : '<p class="dbu-kosong-teks">Tidak ada order di produksi.</p>') + '</div>' +
    '<div>' + kepala("Sudah dikirim", d.dikirim + " order") + '<div class="dbu-papan">' +
      kolom("Belum ada invoice", kirim.length, pcs(d.tanpaInvoice), kirim, 6) + kolom("Belum dibayar", bayar.length, dbFormatRupiahRingkas(d.totalTagihan), bayar, 4) + '</div></div>';
}
function dbAlur_(el, d){
  const isi = d.tahap.filter(function(t){ return t.order.length; }), pcs = function(a){ return dbRibu_(dbJumlah_(a, "pcs")) + " pcs"; }, rp = function(a){ return dbFormatRupiahRingkas(dbJumlah_(a, "sisa")); };
  if(DB_BUKA.alur === null && isi.length) DB_BUKA.alur = "tahap:" + isi.slice().sort(function(a, b){ return b.order.length - a.order.length; })[0].nama;
  const simpul = function(k, nama, ket, merah, baris){
    return '<div class="dbu-simpul dbu-lipat' + (merah ? ' telat' : '') + '" data-grup="alur" data-k="' + rjdEscapeHtml_(k) + '"><button type="button" class="dbu-simpul-kepala" aria-expanded="false" onclick="dbLipat_(this)"><span class="dbu-bulat">' + baris.length + '</span>' +
      '<span class="dbu-judul"><b>' + rjdEscapeHtml_(nama) + '</b><small>' + ket + '</small></span>' + (merah ? '<span class="dbu-simpul-tanda merah">' + merah + '</span>' : '') + dbIkon_("bawah") + '</button>' +
      '<div class="dbu-lipat-isi" hidden><div class="dbu-simpul-isi">' + dbDaftar_("alur-" + k, baris, DB_MAKS_BARIS) + '</div></div></div>';
  };
  let alur = "", sepi = [];
  const tulisSepi = function(){ if(sepi.length) alur += '<div class="dbu-simpul sepi"><span class="dbu-bulat"></span>' + sepi.map(rjdEscapeHtml_).join(", ") + ' kosong</div>'; sepi = []; };
  d.tahap.forEach(function(t){
    if(!t.order.length){ sepi.push(t.nama); return; }
    tulisSepi();
    const telat = dbTelatDi_(t.order);
    alur += simpul("tahap:" + t.nama, t.nama, pcs(t.order), telat ? telat + " telat" : "", t.order.map(function(o){ return dbBarisOrder_(o, false); }));
  });
  tulisSepi();
  const tagih =
    (d.tanpaInvoice.length ? simpul("tagih:tanpa", "Belum ada invoice", pcs(d.tanpaInvoice), "", d.tanpaInvoice.map(dbBarisKirim_)) : "") +
    (d.baru.length ? simpul("tagih:baru", "Menunggu dibayar", rp(d.baru) + ", belum " + DB_HARI_TAGIH + " hari", "", d.baru.map(dbBarisInvoice_)) : "") +
    (d.lewat.length ? simpul("tagih:lewat", "Perlu ditagih", rp(d.lewat) + ", lewat " + DB_HARI_TAGIH + " hari", "terlama " + dbRibu_(d.lewat[0].hari) + " hari", d.lewat.map(dbBarisInvoice_)) : "");
  const judul = function(a, b){ return '<div class="dbu-blok-kepala"><h2>' + a + '</h2><span>' + b + '</span></div>'; };
  el.innerHTML =
    '<div class="dbu-kartu dbu-blok">' + judul("Di produksi", d.produksi.length + " order, " + pcs(d.produksi)) + (isi.length ? alur : '<p class="dbu-kosong-teks">Tidak ada order di produksi.</p>') + '</div>' +
    '<div class="dbu-kartu dbu-blok" id="db-alur-dikirim">' + judul("Sudah dikirim", d.dikirim + " order, " + dbFormatRupiahRingkas(d.totalTagihan)) + (tagih || '<p class="dbu-kosong-teks">Semua sudah ditagih dan dibayar.</p>') + '</div>';
  dbLipatTampil_("alur");
}

/* ---------- tab Laporan ---------- */
// Separuh lebih tagihan di satu klien patut disebut. Bagian yang lewat 60 hari dicocokkan lewat nama klien: aging tidak membawa idKlien.
function dbPusatHtml_(d){
  const atas = d.klien[0], total = d.totalTagihan;
  if(!atas || total <= 0 || (atas.outstanding || 0) / total < 0.5) return "";
  const macet = dbJumlah_(d.invoice.filter(function(p){ return p.klien === atas.namaKlien && p.ember === "60+"; }), "sisa");
  return '<p class="dbu-pusat" id="db-konsentrasi"><b>' + Math.min(100, Math.round(atas.outstanding * 100 / total)) + '%</b> dari tagihan ini ada di ' + rjdEscapeHtml_(atas.namaKlien) + ' (' + dbFormatRupiahRingkas(atas.outstanding) + ')' +
    (macet > 0 ? ', ' + dbFormatRupiahRingkas(macet) + ' di antaranya lewat 60 hari' : '') + '.</p>';
}
function dbMenu_(k, judul, ket, klik){
  return '<button type="button" class="dbu-menu-baris" data-ke="' + k + '" onclick="' + klik + '"><span class="dbu-judul"><b>' + judul + '</b><small>' + ket + '</small></span>' + dbIkon_("kanan") + '</button>';
}
function dbRenderLaporan_(d){
  const ember = DB_UMUR.map(function(u, i){ const b = d.ember.filter(function(x){ return x.key === u[0]; })[0] || {}; return { key: u[0], nama: u[1], i: i, n: b.jumlahInvoice || 0, rp: b.totalOutstanding || 0 }; });
  const ada = ember.filter(function(b){ return b.rp > 0; });
  const umur = '<div class="dbu-kartu" id="db-umur"><div class="dbu-blok"><div class="dbu-blok-kepala"><h2>Umur tagihan</h2><span>' + dbFormatRupiahRingkas(d.totalTagihan) + '</span></div>' +
    (ada.length ? '<div class="dbu-batang" aria-hidden="true">' + ada.map(function(b){ return '<span class="dbu-u' + b.i + '" style="flex-grow:' + b.rp + '"></span>'; }).join("") + '</div>' : '') +
    ember.map(function(b){ return '<button type="button" class="dbu-umur-baris" data-ember="' + b.key + '" onclick="dbUmurKe_(\'' + b.key + '\')"><i class="dbu-u' + b.i + '"></i><span>' + b.nama + '</span><small>' + b.n + ' invoice</small><b>' + dbFormatRupiahRingkas(b.rp) + '</b></button>'; }).join("") +
    dbPusatHtml_(d) + '</div>' + dbMenu_("aging", DB_SUB.aging, "Semua invoice yang belum lunas", "dbUmurKe_(\'semua\')") + '</div>';
  const baris = d.klien.map(function(k){
    return '<button type="button" class="dbu-klien" title="Buka klien ini di Portal Klien (tab baru)" onclick="dbOpenDetailKlien(\'' + rjdAttrJs_(k.idKlien) + '\')"><span class="dbu-klien-nama">' + rjdEscapeHtml_(k.namaKlien) + '</span><b>' + (k.outstanding > 0 ? dbFormatRupiahRingkas(k.outstanding) : 'lunas') + '</b>' +
      '<span class="dbu-klien-rel"><span style="width:' + (d.totalTagihan > 0 ? Math.min(100, Math.round((k.outstanding || 0) * 100 / d.totalTagihan)) : 0) + '%"></span></span><small>' + (k.orderAktif || 0) + ' order aktif</small></button>';
  });
  const klien = '<div class="dbu-kartu dbu-blok" id="db-klien"><div class="dbu-blok-kepala"><h2>Piutang per klien</h2><span>' + d.klien.length + ' klien aktif</span></div>' + (baris.length ? dbDaftar_("klien", baris, DB_MAKS_BARIS) : '<p class="dbu-kosong-teks">Belum ada klien aktif.</p>') + '</div>';
  const menu = '<div class="dbu-kartu" id="db-menu">' + Object.keys(DB_SUB_KET).map(function(k){
    return dbMenu_(k, DB_SUB[k] + (k === "kontrol" ? '<span class="db-tab-badge" id="db-tab-badge-kontrol" style="display:none"></span>' : ''), DB_SUB_KET[k], "dbGoToTab(\'" + k + "\')");
  }).join("") + '</div>';
  document.getElementById("db-panel-laporan").innerHTML = umur + klien + menu;
}
function dbUmurKe_(ember){ dbSelectAgingFilter(ember); dbGoToTab("aging"); }

function dbRenderRupa_(){
  if(!DB_OLAH) return;
  dbRenderAngka_(DB_OLAH); dbRenderUrusan_(DB_OLAH); dbRenderPerjalanan_(DB_OLAH); dbRenderLaporan_(DB_OLAH);
}
// Lebar melewati batas (HP diputar, jendela dilebarkan): susunannya ganti, isinya sama. Badge Kontrol data ada di dalam menunya, jadi diisi ulang.
if(DB_LEBAR.addEventListener) DB_LEBAR.addEventListener("change", function(){ if(!DB_OLAH) return; dbRenderRupa_(); dbRenderKontrolData(); });

/* ---------- pindah tab ---------- */
function dbTabAktif_(){ return DB_TAB; }
function dbSwitchTab(nama){
  if(!DB_TAB_UTAMA[nama] && !DB_SUB[nama]) return;
  DB_TAB = nama;
  const induk = DB_SUB[nama] ? "laporan" : nama;
  document.querySelectorAll("#db-section-tabs .lp-section-tab").forEach(function(tab){
    const aktif = tab.dataset.section === induk;
    tab.classList.toggle("active", aktif); tab.setAttribute("aria-pressed", String(aktif));
    if(aktif && typeof rjdGulungTabKeTengah === "function") rjdGulungTabKeTengah(tab);   // v102
  });
  document.querySelectorAll("#db-app .lp-section-panel").forEach(function(panel){ panel.style.display = panel.dataset.panel === nama ? "" : "none"; });
  const kepala = document.getElementById("db-sub-kepala");
  if(kepala){ kepala.classList.toggle("hidden", !DB_SUB[nama]); document.getElementById("db-sub-judul").textContent = DB_SUB[nama] || ""; }
  // Estimasi selesai berat dihitung di server: dimuat SAAT DIBUKA saja, lalu disimpan di JP_DATA sampai Refresh.
  if(nama === "jadwal" && typeof jpMuatData === "function") jpMuatData(false);
}
function dbKlikTab_(nama){
  const lama_ = dbTabAktif_();
  dbSwitchTab(nama);
  if(lama_ === nama) return;
  dbKeAwalIsi_(false);
  dbMasukPanel_();   // v496
}
/** Pintasan: buka tab atau laporan rinci, lalu naik ke awal isinya. Dipakai empat angka, menu Laporan, dan kotak Cari. */
function dbGoToTab(nama){
  const lama_ = dbTabAktif_();
  dbSwitchTab(nama);
  dbKeAwalIsi_(true);
  if(lama_ !== dbTabAktif_()) dbMasukPanel_();   // v496
}
/** Letak kartu tab sebelum ia melekat = tepat di bawah #db-ringkasan; kartunya sendiri tidak bisa dipakai, sebab selama melekat letaknya ikut layar.
 *  paksa = false: hanya kalau awal isinya sudah tergulung ke atas (pindah tab dari tengah daftar panjang). */
const DB_TINGGI_KEPALA = 67;   // kepala halaman yang melekat; sama dengan top .rjd-tabkartu di simpro-global.css
function dbKeAwalIsi_(paksa){
  const a = document.getElementById("db-ringkasan"); if(!a) return;
  const bawah = a.getBoundingClientRect().bottom - DB_TINGGI_KEPALA;
  if(paksa || bawah < 0) window.scrollBy({ top: bawah, left: 0, behavior: "instant" });
}
function dbGulirKe_(el){
  const kartu = document.getElementById("db-tabkartu"); if(!el || !kartu) return;
  window.scrollBy({ top: el.getBoundingClientRect().top - DB_TINGGI_KEPALA - kartu.offsetHeight - 12, left: 0, behavior: "instant" });
}

function dbRender(data, waktu){
  dbSusunRupa_();
  dbUpdateLastRefreshed(waktu);
  const hero = document.getElementById("db-hero");
  if(hero) hero.style.display = "none";

  const navLogout = document.getElementById("db-nav-logout");
  if(navLogout) navLogout.classList.remove("hidden");
  const navTracking = document.getElementById("db-nav-tracking");
  if(navTracking) navTracking.classList.remove("hidden");
  const navRefresh = document.getElementById("db-nav-refresh");
  if(navRefresh) navRefresh.classList.remove("hidden");

  document.getElementById("db-staff-nama").textContent = data.staffNama;

  DB_OLAH = dbOlah_(data);
  dbRenderRupa_();

  // Laporan rinci. Sesudah dbRenderRupa_: badge Kontrol data duduk di dalam menu Laporan.
  dbRenderTrenOrder(data.trenOrder || []);

  // Kontrol data
  window.DB_PO_AUDIT = data.poAudit || [];
  dbSetupKontrolFilter();
  dbRenderKontrolData();

  // Daftar tagihan
  dbRenderAgingPiutang(data);

  // Omset (Fase 1 -- Order & Invoice; Fase 2 -- Produksi per Divisi), per bulan+tahun
  window.DB_OMSET_ORDER = data.omsetOrderTren || [];
  window.DB_OMSET_INVOICE = data.omsetInvoiceTren || [];
  window.DB_OMSET_PRODUKSI = data.omsetProduksiTren || [];
  dbSetupOmsetFilter();
  dbRenderOmset();

  // Kinerja tim (leaderboard operator ter-bobot Cycle Time)
  window.DB_LEADERBOARD_OPERATOR = data.leaderboardOperator || [];
  dbSetupKinerjaFilter();
  dbRenderKinerja();

  dbShow("db-results");
}

window.onload = function(){
  if(typeof google !== "undefined" && google.accounts){
    google.accounts.id.initialize({
      client_id: DB_OAUTH_CLIENT_ID,
      callback: dbHandleGoogleLogin
    });
    google.accounts.id.renderButton(
      document.getElementById("db-google-signin-btn"),
      { theme: "outline", size: "large", text: "signin_with" }
    );
  }

  const cachedToken = dbGetCachedToken();
  if(cachedToken){
    DB_ID_TOKEN = cachedToken;
    dbShow("db-loading");
    dbFetch();
  }
};
