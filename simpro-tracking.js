/**
 * ============================================================
 * SIMPRO -- simpro-tracking
 * ============================================================
 * Diekstrak dari template Blogger supaya template tidak menembus batas 1 MB
 * dan supaya JavaScript-nya bisa di-cache browser antar halaman.
 *
 * DIMUAT DI : tracking.html
 * URUTAN    : simpro-global.js WAJIB dimuat lebih dulu -- file cabang memakai
 *             fungsi yang didefinisikan di sana.
 *
 * JANGAN diunggah ke Apps Script. Ini kode BROWSER, bukan server.
 */

const LP_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const LP_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";

function lpShow(id){
  ["lp-login-box","lp-loading","lp-error","lp-results"].forEach(function(x){
    document.getElementById(x).classList.add("hidden");
  });
  document.getElementById(id).classList.remove("hidden");
}

let LP_ID_TOKEN = null; // disimpan supaya bisa re-fetch saat staff ganti pilihan klien di dropdown
let LP_DATA_KE = 0; // nomor urut permintaan data utama. Jawaban dan kegagalan yang lebih lama dibuang: klien yang sudah diganti, atau orangnya sudah keluar

/**
 * Cache token login ke localStorage biar refresh browser nggak perlu ngulang proses
 * Google Sign-In sama sekali (langsung reuse token yang masih berlaku, ~1 jam).
 * Ini SATU-SATUNYA mekanisme "tetap masuk pas refresh" — silent sign-in Google
 * (auto_select/prompt) udah dibuang, karena nggak reliable kalau ada 2+ akun Google
 * aktif di browser & berisiko tumpang tindih sama cache ini (2 lapis proses login bareng).
 */
function lpSaveToken(token){
  try{
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));
    localStorage.setItem("lp_session", JSON.stringify({ token: token, exp: payload.exp }));
  }catch(e){ /* kalau gagal parse, ya udah, nggak di-cache, nggak fatal */ }
}

function lpGetCachedToken(){
  try{
    const raw = localStorage.getItem("lp_session");
    if(!raw) return null;
    const data = JSON.parse(raw);
    if(!data.exp || data.exp * 1000 <= Date.now()) return null; // udah expired
    return data.token;
  }catch(e){ return null; }
}

function lpClearCachedToken(){
  try{ localStorage.removeItem("lp_session"); }catch(e){}
}

function handleGoogleLogin(response){
  lpShow("lp-loading");
  LP_ID_TOKEN = response.credential;
  lpSaveToken(response.credential);
  fetchDashboard(document.getElementById("lp-klien-selector").value || null);   // terisi = staf yang sesinya habis: kembali ke klien yang sedang dibukanya
}

/**
 * Keluar dari Portal Klien. Hapus token cache + matiin auto sign-in Google
 * (biar refresh berikutnya BENERAN balik ke layar login, bukan langsung masuk lagi)
 * — penting buat kasus ganti akun di komputer/HP yang dipakai bareng.
 */
function lpLogout(){
  if(typeof google !== "undefined" && google.accounts){
    google.accounts.id.disableAutoSelect();
  }
  const hero = document.getElementById("lp-hero");
  if(hero) hero.style.display = "";
  // Yang masuk berikutnya mulai dari awal, klien yang sama sekalipun: isian, periode, dan klien pilihan staf tidak terbawa.
  window.LP_KLIEN_KINI = window.LP_KLIEN_DIMUAT = null;
  window.LP_PERIODE = "semua";
  document.getElementById("lp-klien-selector").innerHTML = "";
  lpTutupProfil_();
  lpKeLayarMasuk_();
}

/** Token dibuang, layar masuk ditampilkan. Isi halamannya tetap ada di baliknya. */
function lpKeLayarMasuk_(){
  LP_ID_TOKEN = null;
  LP_DATA_KE++;
  lpClearCachedToken();
  ["lp-nav-logout", "lp-nav-refresh", "lp-nav-dashboard"].forEach(function(id){
    const el = document.getElementById(id);
    if(el) el.classList.add("hidden");
  });
  lpShow("lp-login-box");
}

/**
 * Login Google hanya berlaku sekitar satu jam. Kalau habis di tengah mengisi Profil atau form order, orangnya masuk lagi TANPA memuat ulang halaman,
 * jadi isian yang belum terkirim masih ada sesudahnya. Dipanggil tombol di lapisan "Sesi login berakhir" (simpro-global.js). Form order yang sedang
 * terbuka disembunyikan selama itu (kelas lp-masuk-lagi), karena lapisannya menutupi layar masuk; renderOrders menampilkannya lagi.
 */
window.rjdLoginUlangDiTempat_ = function(){
  if(!document.getElementById("google-signin-btn").firstChild){ location.reload(); return; }   // tombol Google tidak sempat terpasang
  document.body.classList.add("lp-masuk-lagi");
  lpKeLayarMasuk_();
};

function fetchDashboard(filterKlienId){
  const urut = ++LP_DATA_KE;
  fetch(LP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: LP_ID_TOKEN, filterKlienId: filterKlienId })
  })
  .then(function(r){ return r.json(); })
  .then(function(data){
    if(urut !== LP_DATA_KE) return;
    if(data.error){
      lpClearCachedToken(); // token ditolak backend (bukan cuma expired) -> jangan dipakai lagi pas refresh berikutnya
      document.getElementById("lp-error-message").textContent = data.error;
      const navLogoutErr = document.getElementById("lp-nav-logout");
      if(navLogoutErr) navLogoutErr.classList.add("hidden");
      const navRefreshErr = document.getElementById("lp-nav-refresh");
      if(navRefreshErr) navRefreshErr.classList.add("hidden");
      const navDashErr = document.getElementById("lp-nav-dashboard");
      if(navDashErr) navDashErr.classList.add("hidden");
      lpShow("lp-error");
      return;
    }
    if(data.role === "internal" && !data.klienNama){
      renderInternalKlienPicker(data);
      return;
    }
    renderOrders(data);
  })
  .catch(function(){
    if(urut !== LP_DATA_KE) return;
    document.getElementById("lp-error-message").textContent = "Gagal menghubungi server. Coba beberapa saat lagi.";
    lpShow("lp-error");
  });
}

var LP_REFRESHING = false; // cegah klik dobel numpuk request bareng

/**
 * Refresh data TANPA reload browser -- dipanggil dari tombol ikon di nav bar
 * (sebelah tombol Keluar). Tab, tombol saringan, periode, letak gulungan, dan isian yang sedang diketik
 * tetap di tempatnya: renderOrders mempertahankannya selama kliennya sama. Dulu keadaannya dibaca saat
 * tombolnya ditekan lalu "dipulihkan" saat jawabannya tiba, jadi yang diganti di sela itu dikembalikan ke
 * yang lama (13 Des 2026).
 * Kalau gagal (jaringan error dll), gagal diam-diam -- data lama yang udah kebuka
 * TETAP ditampilkan (nggak dilempar ke layar error penuh), cuma ikon tombol kasih
 * tanda merah sebentar, biar user nggak kehilangan konteks yang lagi dilihat.
 */
function lpRefreshData(){
  // Klien baru sedang dimuat: jawabannya sudah di jalan, dan Refresh yang gagal akan meninggalkan layar "memuat" selamanya.
  if(LP_REFRESHING || !document.getElementById("lp-loading").classList.contains("hidden")) return;
  LP_REFRESHING = true;
  const urut = ++LP_DATA_KE;

  const btn = document.getElementById("lp-nav-refresh");
  const icon = document.getElementById("lp-refresh-icon");
  if(btn) btn.disabled = true;
  if(icon) icon.classList.add("spinning");

  const selector = document.getElementById("lp-klien-selector");
  const currentKlienId = (selector && selector.value) ? selector.value : null;

  fetch(LP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: LP_ID_TOKEN, filterKlienId: currentKlienId })
  })
  .then(function(r){ return r.json(); })
  .then(function(data){
    if(urut !== LP_DATA_KE) return;
    if(data.error){
      // Token beneran ditolak backend (misal akses dicabut) -- ini kasus yang wajar
      // dilempar ke layar error penuh, sama kayak fetchDashboard biasa.
      lpClearCachedToken();
      document.getElementById("lp-error-message").textContent = data.error;
      const navLogoutErr = document.getElementById("lp-nav-logout");
      if(navLogoutErr) navLogoutErr.classList.add("hidden");
      const navDashErr = document.getElementById("lp-nav-dashboard");
      if(navDashErr) navDashErr.classList.add("hidden");
      if(btn) btn.classList.add("hidden");
      lpShow("lp-error");
      return;
    }
    if(data.role === "internal" && !data.klienNama){
      renderInternalKlienPicker(data);
      return;
    }
    renderOrders(data);
  })
  .catch(function(){
    if(urut !== LP_DATA_KE) return;
    // Gagal diam-diam -- kasih tanda merah sebentar di ikon, bukan nutup data yang lagi kebuka.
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
    LP_REFRESHING = false;
    if(btn) btn.disabled = false;
    if(icon) icon.classList.remove("spinning");
  });
}

function lpUpdateLastRefreshed(){
  const el = document.getElementById("lp-last-updated");
  if(!el) return;
  const now = new Date();
  const jam = String(now.getHours()).padStart(2, "0") + "." + String(now.getMinutes()).padStart(2, "0");
  el.textContent = "Diperbarui " + jam;
}

/**
 * Staff internal baru login, belum pilih klien -> tampilkan dropdown pemilih
 * memakai area lp-results (sembunyikan section dashboard sampai klien dipilih).
 */
function renderInternalKlienPicker(data){
  const muat = document.getElementById("lp-loading");   // dulu tidak disembunyikan: tulisan "MEMUAT DATA..." tertinggal di atas pemilihnya
  if(muat) muat.classList.add("hidden");
  const bar = document.getElementById("lp-internal-bar");
  bar.classList.remove("hidden");
  const navDash = document.getElementById("lp-nav-dashboard");
  if(navDash) navDash.classList.remove("hidden");
  document.getElementById("lp-staff-nama").textContent = data.staffNama;

  const selector = document.getElementById("lp-klien-selector");
  selector.innerHTML = "<option value=''>— Pilih klien untuk dilihat —</option>" +
    data.daftarKlien.map(function(k){
      return "<option value='" + rjdEscapeHtml_(k.id) + "'>" + rjdEscapeHtml_(k.nama) + "</option>";   // P18-B PA-3
    }).join("");

  selector.onchange = function(){
    if(!selector.value) return;
    lpShow("lp-loading");
    fetchDashboard(selector.value);
  };

  // Dukungan tautan langsung: /p/tracking.html?klien=Nooha
  // Dipakai tombol "Buka Detail" di Dashboard, supaya staff tetap bisa lompat
  // ke satu klien dalam 1 klik setelah tab "Detail Klien" di dashboard dihapus
  // (tab itu duplikat murni dari portal ini).
  // Dicocokkan case-insensitive & di-trim biar nama dari URL yang beda kapital
  // atau kena spasi tetap ketemu. Kalau nggak ketemu, dropdown dibiarkan
  // kosong seperti biasa -- staff tinggal pilih manual, bukan error.
  try{
    var klienDariUrl = new URLSearchParams(window.location.search).get("klien");
    if(klienDariUrl){
      var target = String(klienDariUrl).trim().toLowerCase();
      var cocok = data.daftarKlien.filter(function(k){
        return String(k.id).trim().toLowerCase() === target;
      })[0];
      if(cocok){
        selector.value = cocok.id;
        lpShow("lp-loading");
        fetchDashboard(cocok.id);
      }
    }
  }catch(e){ /* URL aneh -- abaikan, jangan sampai nge-block halaman */ }

  // tampilkan bar dropdown, tapi sembunyikan dulu section dashboard sampai klien dipilih
  document.getElementById("lp-results").classList.remove("hidden");
  document.querySelectorAll("#lp-results > *:not(#lp-internal-bar)").forEach(function(el){
    el.style.display = "none";
  });
}

function renderOrders(data){
  // Klien yang sama dimuat lagi (Refresh, atau masuk lagi sesudah sesi habis): orangnya tidak dipindahkan ke mana pun.
  const tetap = window.LP_KLIEN_KINI === lpKunciKlien_(data);
  if(document.body.classList.contains("lp-masuk-lagi")){
    document.body.classList.remove("lp-masuk-lagi");
    if(!tetap){ lpTutupFormOrderBaru(); lpTutupEditOrder(); lpTutupPreviewOrder(); lpTutupProfil_(); }   // yang masuk orang lain: form yang ditinggalkan bukan miliknya
    else {
      const sebab = document.getElementById("lp-order-error");   // "Login gagal diverifikasi" sudah tidak berlaku, di form order maupun di Profil
      if(sebab) sebab.classList.add("hidden");
      lpStatusProfil_("");
    }
  }
  lpUpdateLastRefreshed();
  const hero = document.getElementById("lp-hero");
  if(hero) hero.style.display = "none";

  // Munculkan lagi semua section dashboard (kalau sebelumnya disembunyikan oleh renderInternalKlienPicker)
  const tab = document.querySelector(".lp-detail-tab.active");
  document.querySelectorAll("#lp-results > *").forEach(function(el){
    el.style.display = el.dataset.panel && tab && el.dataset.panel !== tab.dataset.section ? "none" : "";   // panel tab lain tidak ikut muncul
  });

  // Bar staf mengikuti siapa yang masuk SEKARANG: sesudah staf keluar, klien yang masuk di peramban yang sama tidak melihatnya.
  const internal = data.role === "internal";
  document.getElementById("lp-internal-bar").classList.toggle("hidden", !internal);
  const navDash = document.getElementById("lp-nav-dashboard");
  if(navDash) navDash.classList.toggle("hidden", !internal);
  if(internal){
    document.getElementById("lp-staff-nama").textContent = data.staffNama;

    const selector = document.getElementById("lp-klien-selector");
    selector.innerHTML = data.daftarKlien.map(function(k){
      return "<option value='" + rjdEscapeHtml_(k.id) + "'" + (k.id === data.klienIdAktif ? " selected" : "") + ">" + rjdEscapeHtml_(k.nama) + "</option>";   // P18-B PA-3
    }).join("");
    selector.onchange = function(){
      if(!selector.value) return;
      lpShow("lp-loading");
      fetchDashboard(selector.value);
    };
  }

  // Tombol Keluar & Refresh di nav bar — 1 lokasi konsisten buat mode internal maupun klien biasa.
  const navLogout = document.getElementById("lp-nav-logout");
  if(navLogout) navLogout.classList.remove("hidden");
  const navRefresh = document.getElementById("lp-nav-refresh");
  if(navRefresh) navRefresh.classList.remove("hidden");

  lpSetupFilterPeriode(data);   // lebih dulu: periode klien sebelumnya sudah dilepas saat daftarnya digambar
  lpRenderKlienData(data, { tetap: tetap });

  lpShow("lp-results");
}

/* ============================================================================
 * PORTAL PER ORDER (Femri 16 Des 2026: "Redesain halaman portal agar user friendly", lalu dari dua pratinjau: "Pilih B")
 * Empat tab: Order, Kiriman, Tagihan, Profil. Tab Order menggantikan tab Orderan (pengajuan) dan Produksi: satu order dibuka = tahap, warna dan
 * ukuran, kiriman, tagihan, dan pengajuannya di satu tempat. Semuanya data yang memang sudah dikirim server, disambung lewat kode order.
 *
 * lpModel_() menyusun sambungannya; yang menggambar hanya membaca model itu. Periode menyaring DAFTAR (order menurut tanggal pesanan, kiriman dan
 * tagihan menurut tanggalnya sendiri), sedangkan rincian satu order selalu utuh: order November yang dikirim Desember tidak tampak belum dikirim.
 *
 * Dipindah ke sini dari simpro-global.js (tidak ada halaman lain yang memakainya): pengambil data Profil dan pengajuan, dan seluruh tab Profil.
 * Penggambar lamanya (renderOrderList, buildStepperHtml, renderInvoices, renderShipments, renderOrderanList) dihapus; nisannya di simpro-global.js.
 * ========================================================================== */
const LP_LIHAT = { pil: "ada", buka: "", dari: "", gulung: 0, kirim: "semua", tagih: "semua", divisi: {} };
const LP_LEBAR = window.matchMedia("(min-width: 1000px)");   // pita yang sama dengan simpro-tracking.css: daftar di kiri, rincian di kanan
let LP_KABAR_AJUAN = "";    // pengajuan diambil terpisah: sedang dimuat, atau sebab gagalnya. Kosong = daftarnya sudah lengkap
let LP_JEJAK = false;       // entri riwayat milik rincian order ada di puncak (tombol Kembali HP menutup rinciannya, bukan meninggalkan portal)
let LP_PROFIL = null, LP_KABAR_PROFIL = "";

/* Keadaan order: [warna lencana, tulisan lencana, judul kelompok]. Urutannya = urutan kelompok di daftar. */
const LP_KEADAAN = {
  tunggu:   ["kuning", "Menunggu persetujuan", "Menunggu persetujuan RJD"],
  setuju:   ["kuning", "Disetujui", "Disetujui, menunggu masuk produksi"],
  produksi: ["biru", "Sedang diproduksi", "Sedang diproduksi"],
  kirim:    ["biru", "Sedang dikirim", "Sedang dikirim"],
  invoice:  ["kuning", "Menunggu tagihan", "Selesai, menunggu tagihan"],
  bayar:    ["merah", "Belum lunas", "Menunggu pembayaran"],
  selesai:  ["hijau", "Selesai", "Selesai dan lunas"],
  tolak:    ["merah", "Ditolak", "Ditolak"],
  batal:    ["abu", "Dibatalkan", "Dibatalkan"]
};
const LP_RIWAYAT = ["selesai", "tolak", "batal"];

function lpIkon_(isi, ukuran){
  return '<svg aria-hidden="true" height="' + (ukuran || 16) + '" viewBox="0 0 24 24" width="' + (ukuran || 16) + '">' + isi + "</svg>";
}
const LP_IKON = {
  kanan: lpIkon_('<path d="m9 5 7 7-7 7"/>'),
  kiri: lpIkon_('<path d="m15 5-7 7 7 7"/>', 18),
  centang: lpIkon_('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 10),
  tambah: lpIkon_('<path d="M12 5v14M5 12h14"/>', 15),
  pensil: lpIkon_('<path d="M4 20h4L19 9l-4-4L4 16z"/>', 14),
  cetak: lpIkon_('<path d="M7 9V3.5h10V9M7 17H4.5A1.5 1.5 0 0 1 3 15.5v-5A1.5 1.5 0 0 1 4.500 9h15a1.500 1.500 0 0 1 1.500 1.500v5a1.500 1.500 0 0 1-1.500 1.500H17M7 14h10v6.500H7z"/>', 15),
  tagihan: lpIkon_('<path d="M5 3v18l2.400-1.500L9.700 21l2.300-1.500L14.300 21l2.300-1.500L19 21V3l-2.400 1.500L14.300 3 12 4.500 9.700 3 7.400 4.500zM9 9.500h6M9 13.500h6"/>', 19),
  orang: lpIkon_('<circle cx="12" cy="8" r="4"/><path d="M4 20.500c0-4 3.500-6.500 8-6.500s8 2.500 8 6.500"/>', 19)
};

/* ---------- penolong teks ---------- */
function lpAngka_(n){ return (Number(n) || 0).toLocaleString("id-ID"); }
/** "18 Desember 2026" -> "18 Des"; tahun lain tetap disebut. Teks yang bukan tanggal dibiarkan. */
function lpTglPendek_(teks){
  const m = /^(\d{1,2}) (\S+) (\d{4})$/.exec(String(teks || "").trim());
  if(!m || RJD_BULAN_NAMA.indexOf(m[2]) === -1) return String(teks || "");
  return m[1] + " " + m[2].slice(0, 3) + (Number(m[3]) === new Date().getFullYear() ? "" : " " + m[3]);
}
/** Waktu dari server (ISO) -> "16 Desember 2026". Kosong kalau tidak terbaca. */
function lpTglDari_(waktu){
  const d = waktu ? new Date(waktu) : null;
  return d && !isNaN(d.getTime()) ? d.getDate() + " " + RJD_BULAN_NAMA[d.getMonth()] + " " + d.getFullYear() : "";
}
/** Nama-nama yang berbeda dalam satu baris: "BJR 54", "BJR 54, BJR 55", "BJR 54 dan 3 lainnya". */
function lpSebut_(daftar){
  const beda = [];
  daftar.forEach(function(x){ const t = String(x || "").trim(); if(t && beda.indexOf(t) === -1) beda.push(t); });
  return beda.length > 2 ? beda[0] + " dan " + (beda.length - 1) + " lainnya" : beda.join(", ");
}
/** Klien memesan dan menerima SET: set yang disebut, pcs-nya di dalam kurung (rjdSetQtyTeks_). pendek = baris daftar. */
function lpJumlah_(set, pcs, lepas, pendek){
  if(set === null || set === undefined) return lpAngka_(pcs) + " pcs";
  return pendek ? lpAngka_(set) + " set" : rjdSetQtyTeks_(set, pcs, lepas);
}
function lpTotal_(daftar, medan){ return daftar.reduce(function(a, x){ return a + (Number(x[medan]) || 0); }, 0); }

/* ---------- model: satu order = PO + pengajuan + kiriman + tagihan ---------- */
function lpModel_(){
  const data = window.LP_KLIEN_DATA_RAW || {}, perKode = new Map(), order = [], ajuan = [];
  const baru = function(medan){ return function(a, b){ return String(b[medan]).localeCompare(String(a[medan])); }; };   // kode order, surat jalan, dan invoice diawali tanggal: terbaru di atas
  (data.orders || []).slice().sort(baru("kodeOrder")).forEach(function(o){
    const x = { id: "po:" + o.kodeOrder, o: o, nama: String(o.produk || o.kodeOrder || "-"), ajuan: [], kirim: [], tagih: [], cocok: lpCocokPeriode_(o.tahun, o.bulan) };
    perKode.set(o.kodeOrder, x);
    order.push(x);
  });
  const kirim = (data.shipments || []).slice().sort(baru("idPengiriman")), tagih = (data.invoices || []).slice().sort(baru("idInvoice"));
  kirim.forEach(function(s){ const x = perKode.get(s.kodeOrder); if(x) x.kirim.push(s); });
  tagih.forEach(function(i){ const x = perKode.get(i.kodeOrder); if(x) x.tagih.push(i); });

  window.LP_ORDERAN_MAP = {};   // dibaca lpBukaEditOrder
  (window.LP_ORDERAN || []).forEach(function(g){
    window.LP_ORDERAN_MAP[g.idOrderRequest] = g;
    const x = g.status === "Ditolak" ? null : perKode.get(String(g.idPurchaseOrderHasil || "").trim());
    if(x){ x.ajuan.push(g); return; }   // sudah jadi PO: tampil sebagai ordernya, bukan dua baris
    const isi = rjdGroupOrderItems_(g.items), p = lpPeriodeOrderRequest_(g);
    ajuan.push({
      id: "aj:" + g.idOrderRequest, g: g, isi: isi, cocok: lpCocokPeriode_(p.tahun, p.bulan),
      nama: lpSebut_(isi.map(function(i){ return i.artikel; })) || String(g.idOrderRequest), gaya: lpSebut_(isi.map(function(i){ return i.style; })),
      pcs: (g.items || []).reduce(function(a, it){ return a + rjdTotalQtyWarna_(it); }, 0),
      st: g.status === "Ditolak" ? "tolak" : g.status === "Disetujui" ? "setuju" : "tunggu"
    });
  });

  order.forEach(function(x){
    const o = x.o, barang = x.kirim.filter(function(s){ return s.jenisPengiriman !== "Sampel"; });   // sampel bukan bagian dari jumlah yang dipesan
    const set = !!o.set && barang.every(function(s){ return s.set; });
    x.gaya = lpSebut_(x.ajuan.reduce(function(a, g){ return a.concat((g.items || []).map(function(i){ return i.style; })); }, []));
    x.terkirim = set ? barang.reduce(function(a, s){ return a + (Number(s.set.set) || 0); }, 0) : lpTotal_(barang, "jumlah");
    x.dipesan = Number(set ? o.set.order : o.qty) || 0;
    x.satuan = set ? " set" : " pcs";
    x.adaKirim = barang.length > 0;
    x.penuh = x.dipesan > 0 && x.terkirim >= x.dipesan;
    x.sisa = lpTotal_(x.tagih, "outstanding");
    x.st = o.dibatalkan ? "batal" : o.selesaiTuntas ? "selesai" : o.menungguPelunasan ? "bayar" : o.invoiceBelumDibuat ? "invoice" : x.adaKirim ? "kirim" : "produksi";
  });
  return { order: order, ajuan: ajuan, kirim: kirim, tagih: tagih, perKode: perKode, bisaTagihan: data.bisaLihatInvoice !== false };
}
/** "1.145 dari 1.180 pcs" */
function lpDari_(x){ return lpAngka_(x.terkirim) + (x.dipesan ? " dari " + lpAngka_(x.dipesan) : "") + x.satuan; }
function lpSudahKirim_(x){ return !x.adaKirim ? "Belum ada yang dikirim" : x.penuh ? "Semua sudah dikirim" : lpDari_(x) + " terkirim"; }

/* ---------- tahap produksi ----------
   Keadaan tiap tahap datang dari BUKTI (o.progresTahap, ditulis sinkron-tahap.gs), bukan dari urutan nomornya: 12 Agustus 2026 order ARUZA berlabel
   "Sampel" tampil "Pola & Marker selesai" padahal tidak ada satu pun catatan pola. "Dilewati" dan "Tidak Tercatat" sengaja SATU rupa (garis putus):
   klien tidak perlu tahu bedanya, dan keduanya tidak boleh tampak selesai. Order yang belum punya bukti sama sekali jatuh ke cara lama (tahapIndex). */
const LP_RUPA_TAHAP = { "Selesai": "selesai", "Berjalan": "jalan", "Dilewati": "lewat", "Tidak Tercatat": "lewat" };
function lpTahap_(o){
  if(o.progresTahap && o.progresTahap.length) return o.progresTahap;
  return ((window.LP_KLIEN_DATA_RAW || {}).tahapProduksi || []).map(function(t, i){
    return { t: t, s: i < o.tahapIndex ? "Selesai" : i === o.tahapIndex ? "Berjalan" : "Belum", p: null };
  });
}
/** Persen hanya untuk tahap yang berjalan, dibulatkan ke bawah dan dibatasi 99: angka 100% selalu berarti centang. */
function lpPersen_(d){ return d.s === "Berjalan" && d.p !== null && d.p !== undefined ? Math.min(99, Math.floor(d.p)) + "%" : ""; }
function lpHtmlGaris_(o){
  const T = lpTahap_(o);
  if(!T.length) return "";
  return '<div class="lp-garis" role="img" aria-label="' + T.filter(function(d){ return d.s === "Selesai"; }).length + " dari " + T.length + ' tahap selesai">' +
    T.map(function(d){ return '<i class="' + (LP_RUPA_TAHAP[d.s] || "") + '" style="--p:' + (parseInt(lpPersen_(d), 10) || 0) + '%"></i>'; }).join("") + "</div>";
}
function lpHtmlJalan_(o){
  return '<ol class="lp-jalan">' + lpTahap_(o).map(function(d){
    const p = lpPersen_(d), rupa = LP_RUPA_TAHAP[d.s] || "";
    return '<li class="' + rupa + '"><u>' + LP_IKON.centang + "</u>" + rjdEscapeHtml_(d.t) + (p ? " <span>" + p + "</span>" : "") +
      (rupa === "selesai" ? '<span class="lp-sr"> selesai</span>' : rupa === "jalan" ? '<span class="lp-sr"> sedang berjalan</span>' : "") + "</li>";
  }).join("") + "</ol>";
}
/** "Loading 62%, Sewing 18%", atau kalimat yang sama jujurnya kalau tidak ada tahap yang sedang berjalan. */
function lpKini_(o){
  const T = lpTahap_(o), jalan = T.filter(function(d){ return d.s === "Berjalan"; }), beres = T.filter(function(d){ return d.s === "Selesai"; });
  if(jalan.length) return jalan.map(function(d){ return d.t + (lpPersen_(d) ? " " + lpPersen_(d) : ""); }).join(", ");
  return beres.length ? beres[beres.length - 1].t + " selesai" : "Belum mulai produksi";
}

/* ---------- potongan yang dipakai bersama ---------- */
function lpCip_(x){
  const k = LP_KEADAAN[x.st];
  const teks = x.st !== "tunggu" || !x.g || x.g.status === "Pending" ? k[1] : x.g.status === "Menunggu Verifikasi Klien Baru" ? "Menunggu verifikasi" : String(x.g.status || k[1]);
  return '<span class="lp-cip ' + k[0] + '">' + rjdEscapeHtml_(teks) + "</span>";
}
function lpTombol_(aksi, nilai, isi, kelas){
  return '<button class="lp-tb' + (kelas ? " " + kelas : "") + '" data-lp="' + aksi + '" data-v="' + rjdEscapeHtml_(nilai) + '" type="button">' + isi + "</button>";
}
function lpCetak_(jenis, id, nama){
  return '<a class="lp-tb" href="/p/cetak.html?jenis=' + jenis + "&amp;id=" + encodeURIComponent(id) + '" target="_blank">' + LP_IKON.cetak + nama + "</a>";
}
function lpSaringan_(nama, pilihan, kini){
  return '<div class="lp-saring">' + pilihan.map(function(q){
    return '<button aria-pressed="' + (kini === q[0]) + '" data-lp="' + nama + '" data-v="' + q[0] + '" type="button">' + q[1] + "</button>";
  }).join("") + "</div>";
}
function lpKosong_(teks){ return '<p class="lp-kotak lp-kosong">' + rjdEscapeHtml_(teks) + "</p>"; }
function lpBatang_(persen, beres){ return '<div class="lp-batang' + (beres ? " beres" : "") + '" style="--p:' + Math.max(0, Math.min(100, persen || 0)) + '%"><i></i></div>'; }
/** Nama order di tab Kiriman dan Tagihan: diketuk = membuka ordernya. Tagihan yang PO-nya sudah tidak ada tetap bernama. */
function lpNamaOrder_(m, kode){
  const x = m.perKode.get(kode);
  if(!x) return '<b class="lp-nama">' + rjdEscapeHtml_(kode || "-") + "</b>";
  return '<button class="lp-nama" data-lp="buka" data-v="' + rjdEscapeHtml_(x.id) + '" type="button">' + rjdEscapeHtml_(x.nama) + LP_IKON.kanan + "</button>";
}

function lpHtmlKiriman_(s){
  const isi = [];
  // isi karung/plastik dan status terima hanya ada di surat jalan yang lahir dari packing (gs @454); yang lama tidak mengaku apa pun
  if(s.idPacking) isi.push((Number(s.totalKarung) || 0) + " karung, " + (Number(s.totalPlastik) || 0) + " plastik");
  if(s.noResi) isi.push("Resi " + s.noResi);
  if(s.catatan) isi.push(s.catatan);
  return '<div class="lp-isi"><div><b>' + lpJumlah_(s.set ? s.set.set : null, s.jumlah, s.set && s.set.lepas) + (s.jenisPengiriman === "Sampel" ? " sampel" : "") + "</b>" +
    (s.btj ? " + " + lpAngka_(s.btj) + " pcs barang tidak jadi (BTJ)" : "") + ", " + rjdEscapeHtml_(lpTglPendek_(s.tanggal)) + (s.metode ? ", " + rjdEscapeHtml_(s.metode) : "") +
    '<p class="mono">' + rjdEscapeHtml_(s.idPengiriman) + "</p>" + isi.map(function(t){ return "<p>" + rjdEscapeHtml_(t) + "</p>"; }).join("") +
    (!s.idPacking ? "" : s.diterima ? '<p class="lp-hijau">Diterima ' + rjdEscapeHtml_(s.diterima.tanggal) + (s.diterima.oleh ? " oleh " + rjdEscapeHtml_(s.diterima.oleh) : "") + "</p>" : "<p>Belum dikonfirmasi diterima</p>") +
    "</div>" + lpCetak_("suratjalan", s.idPengiriman, "Surat jalan") + "</div>";
}
/** Satu invoice. nama (HTML) hanya di tab Tagihan; di rincian order ordernya sudah disebut di atas. */
function lpHtmlTagihan_(i, nama){
  const tanggal = rjdEscapeHtml_(i.tanggal) + (i.jumlah ? ", " + lpJumlah_(i.set ? i.set.set : null, i.jumlah, i.set && i.set.lepas) : "");
  const kiri = "<div>" + (nama || "") + '<p class="mono">' + rjdEscapeHtml_(i.idInvoice) + "</p><p>" + tanggal + "</p>", tombol = lpCetak_("invoice", i.idInvoice, "Invoice");
  if(!(i.outstanding > 0)) return '<div class="lp-isi lunas">' + kiri + '<p><b>' + formatRupiah(i.totalTagihan) + '</b> <span class="lp-hijau">Lunas</span></p></div>' + tombol + "</div>";
  return '<div class="lp-isi">' + kiri + '</div><div class="lp-kanan"><b class="lp-nama">' + formatRupiah(i.totalTagihan) + '</b><p class="lp-merah">' + (i.dp > 0 ? "Sisa " + formatRupiah(i.outstanding) : "Belum dibayar") + "</p></div>" +
    (i.dp > 0 ? '<div class="lp-penuh">' + lpBatang_(i.dp / (i.dp + i.outstanding) * 100) + "<p>Sudah dibayar " + formatRupiah(i.dp) + "</p></div>" : "") +   // dp + sisa, bukan total: invoice berpotongan PPh totalnya lebih besar
    '<div class="lp-penuh">' + tombol + "</div></div>";
}

/**
 * Warna x ukuran per divisi (Cutting, Sewing, Finishing; Interlining tidak ditampilkan). Order dengan lebih dari satu style dipisah per style: digabung,
 * style yang tertinggal tersamarkan oleh yang sudah tuntas. Persennya diplafon 100 untuk klien (rework membuat angka mentahnya bisa lebih); output
 * mentahnya tetap tertulis ("17/14") dan persen aslinya ada di keterangan selnya.
 */
function lpHtmlWarna_(x){
  const G = urutkanFilterDivisiGroups(x.o.breakdownWarnaSize || []);
  if(!G.length) return "";
  const pilih = G.find(function(g){ return g.divisi === LP_LIHAT.divisi[x.o.kodeOrder]; }) || G[G.length - 1], sel = {}, style = [], ukuran = [];
  pilih.matrix.forEach(function(c){
    const st = c.style || "";
    if(style.indexOf(st) === -1){ style.push(st); sel[st] = { warna: [], isi: {} }; }
    if(ukuran.indexOf(c.size) === -1) ukuran.push(c.size);
    if(sel[st].warna.indexOf(c.warna) === -1) sel[st].warna.push(c.warna);
    sel[st].isi[c.warna + "|" + c.size] = c;
  });
  const urut = sortSizeLabels(ukuran), berjudul = pilih.jumlahStyle > 1 && style.length > 1;
  return '<section class="lp-bagian"><h3>Per warna dan ukuran</h3>' +
    (G.length > 1 ? '<div class="lp-divisi">' + G.map(function(g){
      return '<button aria-pressed="' + (g === pilih) + '" data-kode="' + rjdEscapeHtml_(x.o.kodeOrder) + '" data-lp="divisi" data-v="' + rjdEscapeHtml_(g.divisi) + '" type="button">' + rjdEscapeHtml_(g.divisi) + "</button>";
    }).join("") + "</div>" : "") +
    '<div class="lp-wu-wadah"><table class="lp-wu"><thead><tr><td></td>' + urut.map(function(u){ return '<th scope="col">' + rjdEscapeHtml_(u) + "</th>"; }).join("") + "</tr></thead><tbody>" +
    style.sort().map(function(st){
      return (berjudul ? '<tr><th class="lp-wu-style" colspan="' + (urut.length + 1) + '" scope="rowgroup">' + rjdEscapeHtml_(st || "Tanpa style") + "</th></tr>" : "") +
        sel[st].warna.sort().map(function(w){
          return '<tr><th scope="row">' + rjdEscapeHtml_(w) + "</th>" + urut.map(function(u){
            const c = sel[st].isi[w + "|" + u];
            if(!c) return '<td class="tanpa">&#8212;</td>';
            const p = c.persen === null || c.persen === undefined ? null : Math.min(100, c.persen);
            return '<td class="' + (p === null ? "" : p >= 100 ? "penuh" : p > 0 ? "sebagian" : "") + '" style="--p:' + (p || 0) + '%" title="' +
              rjdEscapeHtml_((st ? st + ", " : "") + w + ", " + u + (p === null ? "" : ", " + p + "%") + (c.persen > 100 ? " (tercatat " + c.persen + "%)" : "")) + '"><b>' + lpAngka_(c.output) + "</b>" + (c.qtyTarget ? "/" + lpAngka_(c.qtyTarget) : "") + "</td>";
          }).join("") + "</tr>";
        }).join("");
    }).join("") + "</tbody></table></div></section>";
}

/* ---------- tab Order ---------- */
function lpHtmlBaris_(x, dibuka){
  const o = x.o, estimasi = o && o.estimasi ? "<span>Estimasi " + rjdEscapeHtml_(lpTglPendek_(o.estimasi)) + "</span>" : "", tebal = function(t, kelas){ return "<b" + (kelas ? ' class="' + kelas + '"' : "") + ">" + rjdEscapeHtml_(t) + "</b>"; };
  const kirim = o ? "<span>" + lpSudahKirim_(x) + "</span>" : "";
  const isi = {
    tunggu: function(){ return "<span>Diajukan " + lpTglPendek_(lpTglDari_(x.g.waktuDiajukan)) + "</span>" + (x.g.status === "Pending" ? "<span>Masih bisa diedit</span>" : ""); },
    setuju: function(){ return "<span>Disetujui, belum masuk produksi</span>"; },
    tolak: function(){ return tebal("Ditolak", "lp-merah") + (x.g.catatanAdmin ? "<span>Lihat alasannya</span>" : ""); },
    produksi: function(){ return tebal(lpKini_(o)) + estimasi; },
    kirim: function(){ return tebal(lpDari_(x) + " terkirim") + estimasi; },
    invoice: function(){ return kirim; },
    bayar: function(){ return tebal(x.sisa > 0 ? "Sisa " + formatRupiah(x.sisa) : "Menunggu pelunasan", "lp-merah") + kirim; },
    selesai: function(){ return "<span>" + (x.penuh ? "Semua terkirim, lunas" : x.adaKirim ? lpDari_(x) + " terkirim, lunas" : "Selesai, lunas") + "</span>"; },
    batal: function(){ return "<span>Order ini dibatalkan</span>"; }
  }[x.st]();
  return '<button aria-current="' + dibuka + '" class="lp-baris" data-lp="buka" data-v="' + rjdEscapeHtml_(x.id) + '" type="button"><span class="lp-baris-isi"><span class="lp-baris-atas"><b>' + rjdEscapeHtml_(x.nama) + "</b><i>" + rjdEscapeHtml_(x.gaya) + "</i><span>" +
    (o ? lpJumlah_(o.set ? o.set.order : null, o.qty, 0, true) : lpAngka_(x.pcs) + " pcs") + "</span></span>" +
    (x.st === "produksi" || x.st === "kirim" ? lpHtmlGaris_(o) : "") + '<span class="lp-baris-bawah">' + isi + "</span></span>" + LP_IKON.kanan + "</button>";
}
function lpFakta_(daftar){
  return '<dl class="lp-fakta">' + daftar.map(function(f){ return "<div><dt>" + f[0] + "</dt><dd" + (f[2] ? ' class="' + f[2] + '"' : "") + ">" + rjdEscapeHtml_(f[1]) + "</dd></div>"; }).join("") + "</dl>";
}
/** Harga bisa beda antar warna dalam satu artikel: rentangnya yang ditulis, bukan salah satu. Belum diisi admin = dikatakan apa adanya. */
function lpHarga_(warnaList){
  const h = [];
  warnaList.forEach(function(it){ const n = Number(it.harga); if(n > 0 && h.indexOf(n) === -1) h.push(n); });
  h.sort(function(a, b){ return a - b; });
  return !h.length ? "Harga belum ditetapkan" : formatRupiah(h[0]) + (h.length > 1 ? " - " + formatRupiah(h[h.length - 1]) : "") + "/pcs";
}
function lpHtmlRinci_(m, x){
  if(!x) return "";
  const o = x.o, atas = '<button class="lp-balik" data-lp="tutup" type="button">' + LP_IKON.kiri + ({ pengiriman: "Kiriman", tagihan: "Tagihan" }[LP_LIHAT.dari] || "Semua order") + '</button><article class="lp-kotak"><div class="lp-kepala"><div class="lp-judul"><div><h2>' + rjdEscapeHtml_(x.nama) + "</h2><p>" +
    (x.gaya ? rjdEscapeHtml_(x.gaya) + ", " : "") + (o ? lpJumlah_(o.set ? o.set.order : null, o.qty, o.set && o.set.lepas) : lpAngka_(x.pcs) + " pcs") + "</p></div>" + lpCip_(x) + '</div><p class="mono">' + rjdEscapeHtml_(o ? o.kodeOrder : x.g.idOrderRequest) + "</p>";

  if(!o){
    const g = x.g;
    return atas + lpFakta_([["Diajukan", lpTglDari_(g.waktuDiajukan) || "-"], ["Target kirim", g.targetTanggalKirim || "Belum diisi"]]) +
      (g.status === "Ditolak" && g.catatanAdmin ? '<p class="lp-alasan">Alasan ditolak: ' + rjdEscapeHtml_(g.catatanAdmin) + "</p>" : "") +
      (g.status === "Disetujui" && g.idPurchaseOrderHasil ? "<p>Sudah jadi PO " + rjdEscapeHtml_(g.idPurchaseOrderHasil) + "</p>" : "") +
      '<div class="lp-aksi">' + (g.status === "Pending" ? lpTombol_("edit", g.idOrderRequest, LP_IKON.pensil + "Edit order", "utama") : "") + lpTombol_("konfirmasi", g.idOrderRequest, "Konfirmasi order") + "</div></div>" +
      '<section class="lp-bagian"><h3>Isi pengajuan</h3>' + x.isi.map(function(i){
        return '<div class="lp-isi"><div><b>' + rjdEscapeHtml_(i.artikel || "-") + "</b><p>" + [i.brand, i.style].filter(Boolean).map(rjdEscapeHtml_).join(", ") + "</p><p>" + i.warnaList.length + " warna: " + rjdEscapeHtml_(i.warnaList.map(function(w){ return w.warna; }).filter(Boolean).join(", ")) + "</p></div>" +
          '<div class="lp-kanan"><b>' + lpAngka_(i.warnaList.reduce(function(a, w){ return a + rjdTotalQtyWarna_(w); }, 0)) + " pcs</b><p>" + lpHarga_(i.warnaList) + "</p></div></div>";
      }).join("") + "</section></article>";
  }

  const fakta = [];
  if(x.st === "produksi" || x.st === "kirim") fakta.push(["Estimasi selesai", o.estimasi || "Belum ada"]);
  fakta.push(["Terkirim", x.adaKirim ? lpDari_(x) : "Belum ada"]);
  if(m.bisaTagihan && x.tagih.length) fakta.push(["Tagihan", formatRupiah(lpTotal_(x.tagih, "totalTagihan"))], ["Sisa", x.sisa > 0 ? formatRupiah(x.sisa) : "Lunas", x.sisa > 0 ? "lp-merah" : "lp-hijau"]);
  const ganda = x.ajuan.length > 1;
  return atas + lpFakta_(fakta) + "</div>" +
    (lpTahap_(o).length ? '<section class="lp-bagian"><h3>Perjalanan order</h3>' + lpHtmlJalan_(o) + "</section>" : "") + lpHtmlWarna_(x) +
    '<section class="lp-bagian"><h3>Kiriman' + (x.kirim.length ? "<span>" + x.kirim.length + " surat jalan</span>" : "") + "</h3>" + (x.kirim.map(lpHtmlKiriman_).join("") || "<p>Belum ada yang dikirim.</p>") + "</section>" +
    (m.bisaTagihan ? '<section class="lp-bagian"><h3>Tagihan</h3>' + (x.tagih.map(function(i){ return lpHtmlTagihan_(i); }).join("") || "<p>Belum ada tagihan.</p>") + "</section>" : "") +
    (x.ajuan.length ? '<section class="lp-bagian"><h3>Pengajuan' + (ganda ? "<span>" + x.ajuan.length + " pengajuan</span>" : "") + "</h3>" + x.ajuan.map(function(g){
      return '<div class="lp-isi"><div>' + lpTglDari_(g.waktuDiajukan) + '<p class="mono">' + rjdEscapeHtml_(g.idOrderRequest) + "</p></div>" + lpTombol_("konfirmasi", g.idOrderRequest, "Konfirmasi order") + "</div>";
    }).join("") + "</section>" : "") + "</article>";
}
/** Dua hal yang perlu dikerjakan kliennya. Jumlah tagihannya dari SEMUA periode; membukanya melepas saringan periode, jadi angkanya ketemu di sana. */
function lpHtmlIngat_(m){
  const belum = m.bisaTagihan ? m.tagih.filter(function(i){ return i.outstanding > 0; }) : [];
  const kurang = LP_PROFIL ? [!String(LP_PROFIL.kontakPerson || "").trim() && "nama kontak", !String(LP_PROFIL.telepon || "").trim() && "telepon"].filter(Boolean).join(" dan ") : "";
  const isi = (belum.length ? '<button data-lp="tunggakan" type="button">' + LP_IKON.tagihan + "<span>" + belum.length + " tagihan belum lunas</span><b>" + formatRupiah(lpTotal_(belum, "outstanding")) + "</b>" + LP_IKON.kanan + "</button>" : "") +
    (kurang ? '<button data-lp="lengkapi" type="button">' + LP_IKON.orang + "<span>Lengkapi " + kurang + "</span>" + LP_IKON.kanan + "</button>" : "");
  return isi ? '<div class="lp-kotak lp-ingat">' + isi + "</div>" : "";
}
function lpHtmlOrder_(m){
  const cocok = m.ajuan.concat(m.order).filter(function(x){ return x.cocok; }), lama = function(x){ return LP_RIWAYAT.indexOf(x.st) !== -1; };
  const jalan = cocok.filter(function(x){ return !lama(x); }), riwayat = cocok.filter(lama), isi = LP_LIHAT.pil === "ada" ? jalan : riwayat;
  const kelompok = Object.keys(LP_KEADAAN).map(function(st){ return [st, isi.filter(function(x){ return x.st === st; })]; }).filter(function(k){ return k[1].length; });
  const urut = kelompok.reduce(function(a, k){ return a.concat(k[1]); }, []), dibuka = isi.find(function(x){ return x.id === LP_LIHAT.buka; });
  const tampil = dibuka || (LP_LEBAR.matches ? urut.find(function(x){ return x.o; }) || urut[0] : null);   // laptop: sisi kanan tidak pernah kosong
  const kosong = cocok.length && LP_LIHAT.pil === "ada" ? "Tidak ada order yang sedang berjalan" + lpDiPeriode_() + "." : cocok.length ? "Belum ada order yang selesai" + lpDiPeriode_() + "."
    : lpDiPeriode_() ? "Tidak ada order" + lpDiPeriode_() + "." : "Belum ada order. Order yang Anda ajukan akan tampil di sini.";
  return '<div class="lp-dua' + (dibuka ? " buka" : "") + '"><div class="lp-daftar">' + lpHtmlIngat_(m) +
    '<div class="lp-saring">' + [["ada", "Berjalan", jalan.length], ["lama", "Riwayat", riwayat.length]].map(function(q){
      return '<button aria-pressed="' + (LP_LIHAT.pil === q[0]) + '" data-lp="pil" data-v="' + q[0] + '" type="button">' + q[1] + " <small>" + q[2] + "</small></button>";
    }).join("") + '<a class="lp-cta-ajukan-order" href="/p/order.html" onclick="return lpBukaFormOrderBaru(event)">' + LP_IKON.tambah + "Ajukan order</a></div>" +
    (LP_KABAR_AJUAN ? '<p class="lp-kabar" role="status">' + rjdEscapeHtml_(LP_KABAR_AJUAN) + "</p>" : "") +
    (kelompok.map(function(k){
      return '<section><h2 class="lp-kelompok">' + LP_KEADAAN[k[0]][2] + "<span>" + k[1].length + '</span></h2><div class="lp-kotak">' + k[1].map(function(x){ return lpHtmlBaris_(x, x === tampil); }).join("") + "</div></section>";
    }).join("") || (LP_KABAR_AJUAN ? "" : lpKosong_(kosong))) + '</div><div class="lp-rinci">' + lpHtmlRinci_(m, tampil) + "</div></div>";
}

/* ---------- tab Kiriman dan Tagihan ---------- */
function lpHtmlTabKirim_(m){
  const cocok = m.kirim.filter(function(s){ return lpCocokPeriode_(s.tahun, s.bulan); }), R = cocok.filter(function(s){ return LP_LIHAT.kirim === "semua" || s.jenisPengiriman === LP_LIHAT.kirim; }), kode = [];
  R.forEach(function(s){ if(kode.indexOf(s.kodeOrder) === -1) kode.push(s.kodeOrder); });
  return lpSaringan_("kirim", [["semua", "Semua"], ["Produksi", "Produksi"], ["Sampel", "Sampel"]], LP_LIHAT.kirim) + (kode.length ? '<div class="lp-kisi">' + kode.map(function(k){
    const x = m.perKode.get(k);
    return '<article class="lp-kotak lp-kiriman"><header><div>' + lpNamaOrder_(m, k) + (!x || !x.adaKirim ? "" : x.penuh ? '<span class="lp-hijau">Lengkap, ' + lpAngka_(x.terkirim) + x.satuan + "</span>" : "<span>" + lpDari_(x) + "</span>") + "</div>" +
      (x && x.adaKirim && x.dipesan ? lpBatang_(x.terkirim / x.dipesan * 100, x.penuh) : "") + "</header>" + R.filter(function(s){ return s.kodeOrder === k; }).map(lpHtmlKiriman_).join("") + "</article>";
  }).join("") + "</div>" : lpKosong_(cocok.length ? "Tidak ada kiriman untuk pilihan ini." : lpDiPeriode_() ? "Tidak ada kiriman" + lpDiPeriode_() + "." : "Belum ada kiriman."));
}
function lpHtmlTabTagih_(m){
  const R = m.tagih.filter(function(i){ return lpCocokPeriode_(i.tahun, i.bulan); }), belum = R.filter(function(i){ return i.outstanding > 0; }), lunas = R.filter(function(i){ return !(i.outstanding > 0); });
  const kelompok = function(judul, daftar){
    return daftar.length ? '<section><h2 class="lp-kelompok">' + judul + "<span>" + daftar.length + '</span></h2><div class="lp-kotak lp-tagihan">' + daftar.map(function(i){ return lpHtmlTagihan_(i, lpNamaOrder_(m, i.kodeOrder)); }).join("") + "</div></section>" : "";
  };
  const isi = (LP_LIHAT.tagih !== "lunas" ? kelompok("Belum lunas", belum) : "") + (LP_LIHAT.tagih !== "belum" ? kelompok("Lunas", lunas) : "");
  return (!R.length ? "" : '<div class="lp-kotak lp-jumlah' + (belum.length ? "" : " beres") + '"><span>' + (belum.length ? "Belum dibayar" : "Semua tagihan") + lpDiPeriode_() + "</span><b>" + (belum.length ? formatRupiah(lpTotal_(belum, "outstanding")) : "Lunas") + "</b></div>") +
    lpSaringan_("tagih", [["semua", "Semua"], ["belum", "Belum lunas"], ["lunas", "Lunas"]], LP_LIHAT.tagih) +
    (isi ? '<div class="lp-kisi">' + isi + "</div>" : lpKosong_(R.length ? "Tidak ada tagihan untuk pilihan ini." : lpDiPeriode_() ? "Tidak ada tagihan" + lpDiPeriode_() + "." : "Belum ada tagihan."));
}

/* ---------- menggambar ---------- */
/** Isi yang sama tidak digambar ulang (Refresh tanpa perubahan tidak mengedipkan apa pun); yang berganti mengembalikan fokus dan gulungan rinciannya. */
function lpIsi_(id, html){
  const el = document.getElementById(id);
  if(!el || el.__lpIsi === html) return;
  const f = document.activeElement, fokus = f && el.contains(f) && f.dataset.lp ? f.dataset : null, rinci = el.querySelector(".lp-rinci"), y = rinci ? rinci.scrollTop : 0, lama = el.__lpBuka;
  el.innerHTML = el.__lpIsi = html;
  el.__lpBuka = LP_LIHAT.buka;
  if(y && lama === LP_LIHAT.buka) el.querySelector(".lp-rinci").scrollTop = y;
  if(fokus){
    const t = Array.prototype.find.call(el.querySelectorAll("[data-lp]"), function(b){ return b.dataset.lp === fokus.lp && b.dataset.v === fokus.v; });
    if(t) t.focus({ preventScroll: true });
  }
}
function lpGambar_(){
  if(!window.LP_KLIEN_DATA_RAW) return;
  const m = lpModel_();
  // Order yang sedang dibuka diikuti, bukan dilepas: pengajuan yang baru disetujui jadi ordernya, order yang baru lunas pindah ke Riwayat.
  if(LP_LIHAT.buka){
    const id = LP_LIHAT.buka, x = m.ajuan.concat(m.order).find(function(q){ return q.id === id; }) || m.order.find(function(q){ return q.ajuan.some(function(g){ return "aj:" + g.idOrderRequest === id; }); });
    LP_LIHAT.buka = x && x.cocok ? x.id : "";
    if(LP_LIHAT.buka) LP_LIHAT.pil = LP_RIWAYAT.indexOf(x.st) === -1 ? "ada" : "lama";
  }
  lpIsi_("lp-order", lpHtmlOrder_(m));
  lpIsi_("lp-kirim", lpHtmlTabKirim_(m));
  lpIsi_("lp-tagih", lpHtmlTabTagih_(m));
}
LP_LEBAR.addEventListener("change", lpGambar_);

/** Isi portal untuk satu klien. opsi.tetap = klien yang sama dimuat lagi (Refresh): tab, saringan, dan order yang sedang dibuka dipertahankan. */
function lpRenderKlienData(data, opsi){
  document.getElementById("lp-nama-klien").textContent = data.klienNama;
  // Tab Tagihan disembunyikan kalau role-nya tidak berhak lihat invoice. Tanpa medannya (alur klien biasa) = tampil.
  const bisa = data.bisaLihatInvoice !== false, tabTagihan = document.getElementById("lp-tab-tagihan"), tetap = !!(opsi && opsi.tetap);
  if(tabTagihan) tabTagihan.style.display = bisa ? "" : "none";
  if(!tetap) Object.assign(LP_LIHAT, { pil: "ada", buka: "", dari: "", kirim: "semua", tagih: "semua", divisi: {} });
  if(!tetap || (!bisa && tabTagihan && tabTagihan.classList.contains("active"))) switchSectionTab("orderan");
  window.LP_ROLE = data.role || "klien";
  window.LP_KLIEN_KINI = lpKunciKlien_(data);
  lpFetchProfilDanOrderan(data.role === "internal" ? data.klienIdAktif : null);   // klien biasa dikenali server dari login-nya sendiri
  lpGambar_();
}
/** Periode berganti: daftarnya disaring dari data yang sudah ada, tanpa bertanya lagi ke server. */
function lpApplyFilterPeriode(){
  LP_LIHAT.buka = "";
  lpGambar_();
  lpTampilkanPeriode_();
}
/** Order yang baru diajukan harus langsung terlihat, bukan tersembunyi di balik periode, Riwayat, atau order lain yang sedang dibuka. */
function lpLepasSaringanOrderan_(){
  window.LP_PERIODE = "semua";
  LP_LIHAT.pil = "ada";
  lpApplyFilterPeriode();
  lpKeAwalTab_();
}

/* ---------- membuka dan menutup satu order ---------- */
function lpTabKini_(){ const t = document.querySelector(".lp-detail-tab.active"); return t ? t.dataset.section : ""; }
function lpBukaOrder_(id){
  const dari = lpTabKini_(), x = lpModel_(), o = x.ajuan.concat(x.order).find(function(q){ return q.id === id; });
  if(!o) return;
  if(!LP_LIHAT.buka || dari !== "orderan"){ LP_LIHAT.dari = dari === "orderan" ? "" : dari; LP_LIHAT.gulung = window.scrollY; }
  if(!o.cocok) window.LP_PERIODE = "semua";   // kiriman Desember milik order November: ordernya tetap terbuka
  LP_LIHAT.buka = id;
  if(dari !== "orderan") switchSectionTab("orderan"); else lpTampilkanPeriode_();
  lpGambar_();
  const rinci = document.querySelector("#lp-order .lp-rinci");
  if(rinci) rinci.scrollTop = 0;
  if(!LP_LEBAR.matches || dari !== "orderan") lpKeAwalTab_();
  if(LP_LEBAR.matches) return;
  if(!LP_JEJAK) try { history.scrollRestoration = "manual"; history.pushState({ lpOrder: 1 }, ""); LP_JEJAK = true; } catch(e){ /* sandbox: Kembali meninggalkan halaman, seperti dulu */ }
  const balik = document.querySelector("#lp-order .lp-balik");
  if(balik) balik.focus({ preventScroll: true });   // barisnya baru saja hilang dari layar
}
/** Kembali ke tempat order itu dibuka: daftarnya, atau tab Kiriman / Tagihan, pada gulungan yang sama. */
function lpOrderDitutup_(){
  const id = LP_LIHAT.buka, dari = LP_LIHAT.dari;
  if(!id) return;
  LP_LIHAT.buka = LP_LIHAT.dari = "";
  if(dari) switchSectionTab(dari);
  lpGambar_();
  window.scrollTo({ top: LP_LIHAT.gulung, behavior: "instant" });
  const baris = Array.prototype.find.call(document.querySelectorAll('#lp-results [data-lp="buka"]'), function(b){ return b.dataset.v === id && b.offsetHeight > 0; });
  if(baris) baris.focus({ preventScroll: true });
}
window.addEventListener("popstate", function(){
  if(!LP_JEJAK) return;
  const lapis = document.querySelector(".lp-edit-overlay");
  if(lapis){   // form atau pratinjau di atas rinciannya: yang ditutup lapisan itu (lewat tombolnya sendiri, jadi isian yang belum dikirim tetap ditanyakan)
    try { history.pushState({ lpOrder: 1 }, ""); } catch(e){ /* lihat lpBukaOrder_ */ }
    lapis.querySelector(".lp-edit-close").click();
    return;
  }
  LP_JEJAK = false;
  history.scrollRestoration = "auto";
  if(!LP_LIHAT.buka){ history.back(); return; }   // rinciannya sudah ditutup lewat tab, periode, atau Riwayat: Kembali tidak boleh terasa mati
  lpOrderDitutup_();
});

const LP_AKSI = {
  pil: function(v){ LP_LIHAT.pil = v; LP_LIHAT.buka = ""; lpGambar_(); },
  kirim: function(v){ LP_LIHAT.kirim = v; lpGambar_(); },
  tagih: function(v){ LP_LIHAT.tagih = v; lpGambar_(); },
  divisi: function(v, b){ LP_LIHAT.divisi[b.dataset.kode] = v; lpGambar_(); },
  buka: lpBukaOrder_,
  tutup: function(){ if(LP_JEJAK) history.back(); else lpOrderDitutup_(); },
  tunggakan: function(){ window.LP_PERIODE = "semua"; LP_LIHAT.tagih = "semua"; lpPindahTab_("tagihan"); },
  lengkapi: function(){ lpPindahTab_("profil"); },
  edit: function(v){ lpBukaEditOrder(v); },
  konfirmasi: function(v){ lpBukaPreviewOrder(v); },
  ubah: function(v){ lpBukaProfil_(v); }
};
document.addEventListener("click", function(e){
  const b = e.target.closest ? e.target.closest("[data-lp]") : null;
  if(b && LP_AKSI[b.dataset.lp]) LP_AKSI[b.dataset.lp](b.dataset.v, b);
});
/** Pindah tab. Di HP order yang sedang dibuka ditutup (mengetuk tab Order = kembali ke daftarnya); di laptop pilihannya tinggal di sisi kanan. */
function lpPindahTab_(nama){
  if(!LP_LEBAR.matches) LP_LIHAT.buka = LP_LIHAT.dari = "";
  switchSectionTab(nama);
  lpGambar_();
  lpKeAwalTab_();
}

/* ---------- Profil dan pengajuan: diambil terpisah dari data utama ---------- */
function lpFetchProfilDanOrderan(idKlienUntukFetch){
  const minta = function(action, terima, putus){
    fetch(lpApiUrlUniversal_(), { method: "POST", body: JSON.stringify(Object.assign({ idToken: lpIdTokenUniversal_(), action: action }, idKlienUntukFetch ? { idKlien: idKlienUntukFetch } : {})) })
      .then(function(r){ return r.json(); }).then(terima, putus);   // dua lengan, bukan .catch: cacat saat menggambar tidak dilaporkan sebagai sambungan putus
  };
  // Pertama kali, atau staf berganti klien: isi klien sebelumnya tidak boleh tertinggal di layar selama jawaban barunya belum tiba.
  if(window.LP_KLIEN_DIMUAT !== window.LP_KLIEN_KINI){
    window.LP_KLIEN_DIMUAT = window.LP_KLIEN_KINI;
    window.LP_ORDERAN = LP_PROFIL = null;   // belum diketahui, bukan "tidak ada"
    LP_KABAR_AJUAN = "Memuat pengajuan order...";
    LP_KABAR_PROFIL = "Memuat profil...";
    // Di sini juga, bukan hanya saat profilnya tiba: order yang diajukan staf tercatat atas nama id ini, dan sebelum profil klien yang baru tiba
    // (atau kalau gagal dimuat) isinya masih klien sebelumnya.
    window.LP_PROFIL_ID_KLIEN_SAAT_INI = idKlienUntukFetch || "";
    lpTutupProfil_();
    lpGambarProfil_();
  }
  // Hanya jawaban permintaan TERAKHIR yang dipakai: yang lebih lama bisa milik klien yang sudah ditinggalkan, atau profil sebelum disimpan.
  const urut = window.LP_MUAT_KE = (window.LP_MUAT_KE || 0) + 1, basi = function(){ return window.LP_MUAT_KE !== urut; };
  const profilGagal = function(sebab){
    if(basi()) return;
    LP_KABAR_PROFIL = (LP_KABAR_PROFIL === LP_TERSIMPAN ? "Perubahan tersimpan, tapi profil" : "Profil") + " gagal dimuat. " + sebab;
    lpGambarProfil_();
  };
  minta("getProfilKlien", function(data){
    if(basi()) return;
    if(!data.success){ profilGagal(data.error || "Tekan tombol Refresh di atas."); return; }
    renderProfil(data.data);
  }, function(){ profilGagal("Periksa sambungan, lalu tekan tombol Refresh di atas."); });

  const ajuanGagal = function(sebab){ if(!basi()){ LP_KABAR_AJUAN = "Pengajuan order gagal dimuat. " + sebab; lpGambar_(); } };
  minta("getOrderRequestsForKlien", function(data){
    if(basi()) return;
    if(!data.success){ ajuanGagal(data.error || "Tekan tombol Refresh di atas."); return; }
    window.LP_ORDERAN = data.daftar || [];
    LP_KABAR_AJUAN = "";
    // Bulan yang cuma ada di data ini ikut ditawarkan. Pilihan yang aktif dipertahankan, kecuali bulannya sudah tidak punya data sama sekali.
    if(window.LP_KLIEN_DATA_RAW) lpSetupFilterPeriode(window.LP_KLIEN_DATA_RAW);
    lpGambar_();
  }, function(){ ajuanGagal("Periksa sambungan, lalu tekan tombol Refresh di atas."); });
}

/* ---------- tab Profil ----------
   Dibaca dulu, diubah per bagian di kartu melayang (pratinjau 16 Des 2026; sampai v539 satu lembar isian panjang). Yang dikirim hanya medan bagian itu:
   updateProfilKlien_ (profil-klien.gs) tidak menyentuh kolom yang tidak dikirim, jadi dua orang yang mengubah bagian berbeda tidak saling menimpa.
   SEMUA nilai lewat rjdEscapeHtml_: alamat, kontak, dan email diketik klien lalu dibuka staf di mode internal. */
const LP_TERSIMPAN = "Perubahan tersimpan.";
function renderProfil(p){
  LP_PROFIL = p;
  window.LP_PROFIL_ID_KLIEN_SAAT_INI = p.id;
  if(LP_KABAR_PROFIL !== LP_TERSIMPAN) LP_KABAR_PROFIL = "";
  lpGambarProfil_();
  lpGambar_();   // pengingat "Lengkapi nama kontak" di tab Order
}
function lpDokumen_(gabungan){ return String(gabungan || "").split(";").map(function(u){ return u.trim(); }).filter(Boolean); }
function lpGambarProfil_(){
  const p = LP_PROFIL, kabar = LP_KABAR_PROFIL ? '<p class="lp-kabar' + (LP_KABAR_PROFIL === LP_TERSIMPAN ? " lp-hijau" : "") + '" id="lp-profil-kabar" role="status">' + rjdEscapeHtml_(LP_KABAR_PROFIL) + "</p>" : "";
  if(!p){ lpIsi_("lp-profil-form", kabar); return; }
  const isi = function(label, nilai){ return "<div><dt>" + label + "</dt><dd>" + (String(nilai || "").trim() ? rjdEscapeHtml_(nilai).replace(/@/g, "@<wbr>") :   // alamat email yang panjang patah sesudah @, bukan di tengah nama
     '<span class="lp-merah">Belum diisi</span>') + "</dd></div>"; };
  const kartu = function(judul, bagian, tombol, html){ return '<section class="lp-kotak lp-prf-kartu"><header><h3>' + judul + "</h3>" + lpTombol_("ubah", bagian, tombol) + "</header>" + html + "</section>"; };
  const email = [p.email, p.email2, p.email3].filter(function(e){ return String(e || "").trim(); }), ukuran = p.sizeChartDefault || [], dok = lpDokumen_(p.standarUrl);
  const dipakai = LP_SC_SIZE.filter(function(sz){ return ukuran.some(function(u){ return (u.perSize || {})[sz]; }); });
  lpIsi_("lp-profil-form", '<div class="lp-prf-label">' + rjdEscapeHtml_(p.nama || "") + "</div>" + kabar + '<div class="lp-kisi">' +
    kartu("Kontak", "kontak", "Ubah", "<dl>" + isi("Alamat", p.alamat) + isi("Nama kontak", p.kontakPerson) + isi("Telepon / WhatsApp", p.telepon) + "</dl>") +
    kartu("Email untuk masuk", "email", "Ubah", "<dl>" + (email.length ? email : [""]).map(function(e, i){ return isi("Email " + (i + 1), e); }).join("") + "</dl><p>Sampai tiga alamat, semuanya bisa dipakai masuk ke portal ini.</p>") +
    kartu("Ukuran standar", "ukuran", ukuran.length ? "Ubah" : "Tambah", ukuran.length ?
      '<div class="lp-wu-wadah"><table class="lp-wu"><thead><tr><td></td>' + dipakai.map(function(s){ return '<th scope="col">' + s + "</th>"; }).join("") + "</tr></thead><tbody>" + ukuran.map(function(u){
        return '<tr><th scope="row">' + rjdEscapeHtml_(u.nama) + "</th>" + dipakai.map(function(s){ const v = (u.perSize || {})[s]; return v ? "<td><b>" + rjdEscapeHtml_(v) + "</b></td>" : '<td class="tanpa">&#8212;</td>'; }).join("") + "</tr>";
      }).join("") + "</tbody></table></div><p>Berlaku untuk semua artikel, kecuali yang ukurannya diisi sendiri di form order.</p>"
      : "<p>Belum ada. Isi kalau ukuran Anda sama di semua artikel, jadi tidak perlu ditulis ulang di tiap order.</p>") +
    kartu("Standar produksi", "standar", dok.length || p.standarCatatan ? "Ubah" : "Unggah", dok.length || p.standarCatatan ?
      (dok.length ? "<ul>" + dok.map(function(u, i){ const href = rjdHrefAman_(u); return "<li>" + (href ? "<a" + href + ' rel="noopener" target="_blank">' : "") + "Dokumen " + (i + 1) + (href ? "</a>" : "") + "</li>"; }).join("") + "</ul>" : "") +
        (p.standarCatatan ? '<p class="lp-prf-teks">' + rjdEscapeHtml_(p.standarCatatan) + "</p>" : "")
      : "<p>Belum ada dokumen. Cukup diunggah sekali, lalu ikut di surat perintah kerja setiap order.</p>") +
    '</div><p class="lp-catatan">Nama perusahaan hanya bisa diubah admin RJD Apparel.</p>');
}

/** Isian tiap bagian: [judul, keterangan, HTML isian, pengumpul payload, sebab belum boleh disimpan ("" = boleh)]. */
const LP_PRF_BAGIAN = {
  kontak: function(p){ return { judul: "Ubah kontak", ket: "Orang dan alamat yang kami hubungi soal order dan kiriman.",
    isi: '<label class="lp-prf-medan">Alamat<textarea id="lp-profil-alamat" rows="3">' + rjdEscapeHtml_(p.alamat || "") + "</textarea></label>" +
      lpMedan_("lp-profil-kontak", "Nama kontak", p.kontakPerson, 'autocomplete="name" type="text"') + lpMedan_("lp-profil-telepon", "Telepon / WhatsApp", p.telepon, 'inputmode="tel" type="text"'),
    baca: function(){ return { alamat: lpNilai_("lp-profil-alamat"), kontakPerson: lpNilai_("lp-profil-kontak"), telepon: lpNilai_("lp-profil-telepon") }; } }; },
  email: function(p){ return { judul: "Email untuk masuk", ket: "Sampai tiga alamat, semuanya bisa dipakai masuk ke portal ini. Periksa ejaannya sebelum menyimpan.",
    isi: [p.email, p.email2, p.email3].map(function(e, i){ return lpMedan_("lp-profil-email" + (i ? i + 1 : ""), "Email " + (i + 1), e, 'autocapitalize="none" spellcheck="false" type="email"'); }).join(""),
    baca: function(){ return { email: lpNilai_("lp-profil-email"), email2: lpNilai_("lp-profil-email2"), email3: lpNilai_("lp-profil-email3") }; },
    periksa: function(v){
      const isi = [v.email, v.email2, v.email3].filter(Boolean), salah = isi.find(function(e){ return !/^\S+@\S+\.\S+$/.test(e); });
      return !isi.length ? "Isi minimal satu email, supaya Anda tetap bisa masuk." : salah ? "Email \"" + salah + "\" belum lengkap." : "";
    } }; },
  ukuran: function(){ return { judul: "Ukuran standar", ket: "Berlaku untuk semua artikel Anda. Kalau ada artikel yang ukurannya berbeda, isi di form order artikel itu.", lebar: true,
    isi: '<div class="of-matrix-wrap lp-prf-tabel"><table class="of-matrix of-sc-tabel"><thead><tr><th class="of-th-warna">Bagian yang diukur</th>' + LP_SC_SIZE.map(function(sz){ return '<th class="of-th-size">' + sz + "</th>"; }).join("") +
      '<th></th></tr></thead><tbody id="lp-sc-daftar"></tbody></table></div><p class="lp-prf-kosong">Belum ada ukuran. Tambahkan satu baris untuk tiap bagian, misalnya lingkar dada atau panjang badan.</p>' +
      '<button class="lp-prf-tambah" onclick="lpTambahBarisSCKlien_()" type="button">+ Tambah ukuran</button>',
    pasang: function(q){ lpRenderSCKlien_(q.sizeChartDefault); },
    baca: function(){ return { sizeChartDefault: lpBacaSCKlien_() }; } }; },
  standar: function(p){ return { judul: "Standar produksi", ket: "Dokumen standar kerja, misalnya standar jahitan dan finishing. Cukup diunggah sekali, lalu ikut di surat perintah kerja setiap order.",
    isi: '<div id="lp-standar-daftar"></div><label class="lp-prf-medan"><span id="lp-standar-lbl-file"></span><input accept="image/*,application/pdf" id="lp-standar-file" multiple="multiple" type="file"/></label>' +
      '<label class="lp-prf-medan">Ringkasan singkat (opsional)<textarea id="lp-standar-catatan" placeholder="Ikut tercetak di surat perintah kerja" rows="4">' + rjdEscapeHtml_(p.standarCatatan || "") + "</textarea></label>",
    pasang: function(q){ lpRenderStandarDaftar_(q.standarUrl); },
    // Yang dipertahankan dikirim terpisah dari unggahan baru: satu dokumen bisa dilepas tanpa mengunggah ulang sisanya.
    baca: function(){ return { standarCatatan: lpNilai_("lp-standar-catatan"), standarUrlDipertahankan: Array.prototype.map.call(document.querySelectorAll("#lp-standar-daftar .lp-standar-item"), function(el){ return el.dataset.url || ""; }).filter(Boolean).join("; ") }; },
    berkas: function(){ return ofBacaBanyakFileSebagaiBase64_(document.getElementById("lp-standar-file").files); } }; }
};
function lpNilai_(id){ return document.getElementById(id).value.trim(); }
function lpMedan_(id, label, nilai, atribut){ return '<label class="lp-prf-medan">' + label + '<input id="' + id + '" value="' + rjdEscapeHtml_(nilai || "") + '" ' + atribut + "/></label>"; }

let LP_PRF_FORM = null;   // { bagian, atur, awal, sibuk, idKlien } milik kartu yang sedang terbuka
/** Sidik isian, untuk tahu ada yang berubah atau belum. */
function lpSidikProfil_(){
  const f = document.getElementById("lp-standar-file");
  return JSON.stringify(LP_PRF_FORM.atur.baca()) + (f ? f.files.length : "") + Array.prototype.map.call(document.querySelectorAll("#lp-sc-daftar input"), function(i){ return i.value; }).join("|");
}
function lpBukaProfil_(bagian){
  if(!LP_PROFIL || LP_PRF_FORM || !LP_PRF_BAGIAN[bagian]) return;
  const atur = LP_PRF_BAGIAN[bagian](LP_PROFIL), lapis = document.createElement("div");
  LP_PRF_FORM = { bagian: bagian, atur: atur, sibuk: false, idKlien: LP_PROFIL.id };   // id-nya diambil saat dibuka: simpanan tidak pernah mendarat di klien lain
  lapis.className = "lp-edit-overlay";
  lapis.id = "lp-prf-overlay";
  lapis.innerHTML = '<form aria-labelledby="lp-prf-judul" aria-modal="true" class="lp-edit-modal lp-prf-form' + (atur.lebar ? " lebar" : "") + '" novalidate="novalidate" role="dialog">' +
    '<div class="lp-edit-modal-head"><div class="lp-edit-modal-title" id="lp-prf-judul">' + atur.judul + '</div><button aria-label="Tutup" class="lp-edit-close" type="button">&#10005;</button></div>' +
    '<div class="lp-edit-modal-body"><p class="lp-prf-ket">' + atur.ket + "</p>" + atur.isi + "</div>" +
    '<div class="lp-edit-modal-foot"><span id="lp-profil-status" role="status"></span><button class="lp-tb" id="lp-profil-batal-btn" type="button">Batal</button><button class="lp-tb utama" id="lp-profil-simpan-btn" type="submit">Simpan</button></div></form>';
  document.body.appendChild(lapis);
  document.body.style.overflow = "hidden";
  if(atur.pasang) atur.pasang(LP_PROFIL);
  LP_PRF_FORM.awal = lpSidikProfil_();
  let turun = null;
  lapis.addEventListener("pointerdown", function(e){ turun = e.target; });
  lapis.addEventListener("click", function(e){ if((e.target === lapis && turun === lapis) || e.target.closest(".lp-edit-close, #lp-profil-batal-btn")) lpTutupProfilTanya_(); });
  lapis.addEventListener("keydown", function(e){ if(e.key === "Escape"){ e.preventDefault(); lpTutupProfilTanya_(); } });
  lapis.addEventListener("input", function(){ lpStatusProfil_(""); });
  lapis.firstChild.addEventListener("submit", function(e){ e.preventDefault(); lpSimpanProfil(); });
  const awal = lapis.querySelector(".lp-edit-modal-body :is(input:not([type=file]), textarea)");
  if(awal && window.matchMedia("(hover: hover)").matches) awal.focus(); else lapis.querySelector(".lp-edit-close").focus();   // di HP papan ketik tidak muncul sebelum diminta
}
function lpTutupProfil_(){
  const lapis = document.getElementById("lp-prf-overlay"), bagian = LP_PRF_FORM && LP_PRF_FORM.bagian;
  LP_PRF_FORM = null;
  if(!lapis) return;
  lapis.remove();
  document.body.style.overflow = "";
  const b = document.querySelector('#lp-profil-form [data-lp="ubah"][data-v="' + bagian + '"]');
  if(b) b.focus({ preventScroll: true });
}
/** Tombol tutup, Batal, Escape, dan ketukan di luar kartu: isian yang belum disimpan ditanyakan dulu. Selama menyimpan kartunya tidak ditutup. */
function lpTutupProfilTanya_(){
  if(!LP_PRF_FORM || LP_PRF_FORM.sibuk) return;
  if(lpSidikProfil_() === LP_PRF_FORM.awal){ lpTutupProfil_(); return; }
  rjdKartu_({ id: "lp-prf-tutup", judul: "Tutup tanpa menyimpan?", ket: "Perubahan di bagian ini belum disimpan dan akan hilang.", isian: [], tombol: "Tutup tanpa menyimpan", bahaya: true, tidak: "Kembali ke form",
    kirim: function(){ lpTutupProfil_(); return Promise.resolve(true); } });
}
/** Kabar di bilah tombol kartu. gagal = merah. */
function lpStatusProfil_(teks, gagal){
  const el = document.getElementById("lp-profil-status");
  if(!el) return;
  if(el.textContent !== teks) el.textContent = teks;
  el.className = gagal ? "lp-merah" : "";
}
async function lpSimpanProfil(){
  const form = LP_PRF_FORM;
  if(!form || form.sibuk) return;
  const payload = form.atur.baca(), sebab = form.atur.periksa ? form.atur.periksa(payload) : "", btn = document.getElementById("lp-profil-simpan-btn"), badan = document.querySelector("#lp-prf-overlay .lp-edit-modal-body");
  if(sebab){ lpStatusProfil_(sebab, true); return; }
  // Selama menyimpan isiannya terkunci: sesudah berhasil kartunya ditutup, dan ketikan di sela itu akan hilang.
  const kunci = function(ya){ form.sibuk = btn.disabled = badan.inert = ya; document.getElementById("lp-profil-batal-btn").disabled = ya; };
  const gagal = function(teks){ if(form === LP_PRF_FORM){ kunci(false); lpStatusProfil_(teks, true); btn.focus({ preventScroll: true }); } };
  kunci(true);
  lpStatusProfil_("Menyimpan...");
  if(form.atur.berkas){
    try { payload.standarFileList = await form.atur.berkas(); }
    catch(errFile){ gagal("Gagal membaca berkas: " + (errFile.message || errFile)); return; }
  }
  const body = { idToken: lpIdTokenUniversal_(), action: "updateProfilKlien", payload: payload };
  if(window.LP_ROLE === "internal" && form.idKlien) body.idKlien = form.idKlien;
  fetch(lpApiUrlUniversal_(), { method: "POST", body: JSON.stringify(body) }).then(function(r){ return r.json(); }).then(function(data){
    if(!data.success){ gagal(data.error || "Gagal menyimpan."); return; }
    if(form !== LP_PRF_FORM) return;   // orangnya sudah keluar, atau klien lain yang masuk
    ["alamat", "kontakPerson", "telepon", "email", "email2", "email3", "sizeChartDefault", "standarCatatan"].forEach(function(k){ if(k in payload) LP_PROFIL[k] = payload[k]; });
    LP_KABAR_PROFIL = LP_TERSIMPAN;
    lpGambarProfil_();
    lpTutupProfil_();
    const ke = window.LP_SIMPAN_KE = (window.LP_SIMPAN_KE || 0) + 1;   // simpanan berikutnya punya hitungan mundurnya sendiri
    setTimeout(function(){ if(ke === window.LP_SIMPAN_KE && LP_KABAR_PROFIL === LP_TERSIMPAN){ LP_KABAR_PROFIL = ""; lpGambarProfil_(); } }, 5000);
    lpFetchProfilDanOrderan(window.LP_PROFIL_ID_KLIEN_SAAT_INI || null);   // dokumen yang baru diunggah baru punya tautan sesudah dimuat ulang
  }, function(){ gagal("Gagal menghubungi server. Coba simpan lagi."); });
}

/* ---------- isian ukuran standar dan dokumen ---------- */
/** Kolom ukurannya TETAP: di tingkat klien belum diketahui artikel mana yang akan dipakai, beda dengan form order yang kolomnya mengikuti itemnya. */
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

/**
 * Susunan portal. Markup-nya milik template Blogger; yang berubah disusun dari sini supaya tidak perlu tempel template: saringan periode menumpang di
 * kartu tab (13 Des 2026), tab Orderan dan Produksi menjadi satu tab Order, dan tiap panel tinggal satu wadah yang diisi lpGambar_ (16 Des 2026).
 */
(function lpSusunAtas_(){
  const deret = document.getElementById("lp-section-tabs"), periode = document.getElementById("lp-filter-periode");
  if(!deret) return;
  if(periode){
    const kartu = document.createElement("div");
    kartu.id = "lp-tabkartu";
    kartu.className = "lp-tabkartu";
    deret.parentNode.insertBefore(kartu, deret);
    kartu.appendChild(deret);
    kartu.appendChild(periode);
  }
  const bagian = function(medan, nama){ return document.querySelector((medan === "section" ? ".lp-detail-tab" : ".lp-detail-panel") + "[data-" + medan + '="' + nama + '"]'); };
  [bagian("section", "produksi"), bagian("panel", "produksi")].forEach(function(el){ if(el) el.remove(); });
  [["orderan", "Order", "lp-order"], ["pengiriman", "Kiriman", "lp-kirim"], ["tagihan", "Tagihan", "lp-tagih"], ["profil", "Profil", ""]].forEach(function(t){
    const tab = bagian("section", t[0]), panel = bagian("panel", t[0]);
    if(tab){ tab.textContent = t[1]; deret.appendChild(tab); }
    if(panel && t[2]) panel.innerHTML = '<div id="' + t[2] + '"></div>';
  });
  // "Halo, ... berikut status order Anda" dan tombol Ajukan Order Baru: tinggal nama kliennya. Tombolnya sekarang di baris saringan tab Order.
  const nama = document.getElementById("lp-nama-klien"), baris = nama && nama.closest(".lp-hero-row");
  if(baris) baris.replaceWith(nama);
  switchSectionTab("orderan");   // yang aktif di markup tab Produksi, dan itu baru saja dilepas
})();

document.querySelectorAll(".lp-detail-tab").forEach(function(tab){
  tab.addEventListener("click", function(){ lpPindahTab_(tab.dataset.section); });
});

/**
 * Semua tab berbagi satu gulungan halaman (daftarnya tidak lagi di kontainer sendiri), jadi pindah tab atau mengganti periode dari tengah
 * daftar panjang akan mendarat di tengah -- atau di bawah -- isi berikutnya. Sesudahnya halaman digulung ke awal isi tab itu, hanya kalau
 * awalnya sudah lewat di balik deret tab; halaman tidak pernah digulung turun.
 */
function lpKeAwalTab_(){
  const kartu = document.getElementById("lp-tabkartu");
  const isi = Array.prototype.find.call(document.querySelectorAll(".lp-detail-panel"), function(p){ return p.offsetHeight > 0; });
  if(!kartu || !isi || !isi.offsetParent) return;
  const atas = isi.offsetParent.getBoundingClientRect().top + isi.offsetTop;   // bukan rect-nya: panel sedang beranimasi masuk
  const lewat = kartu.getBoundingClientRect().bottom + 12 - atas;
  if(lewat > 0) window.scrollBy({ top: -lewat, behavior: "instant" });
}
// Garis gulir deret tab disembunyikan (simpro-tracking.css). Tanpa baris ini, mouse biasa di jendela sempit tidak bisa mencapai tab terakhir.
if (typeof rjdTabKartuRoda_ === "function") rjdTabKartuRoda_(document.getElementById("lp-section-tabs"));

window.onload = function(){
  // Selalu siapkan tombol Google Sign-In DULUAN, apapun kondisinya — biar tombolnya selalu
  // ada & siap dipakai kapan pun layar login ditampilkan (termasuk nanti abis klik Keluar).
  // Sebelumnya ini di-skip kalau ada cache, akibatnya kotak login jadi kosong tanpa tombol
  // begitu user logout, karena tombolnya emang belum pernah di-render sama sekali.
  if(typeof google !== "undefined" && google.accounts){
    google.accounts.id.initialize({
      client_id: LP_OAUTH_CLIENT_ID,
      callback: handleGoogleLogin
    });
    google.accounts.id.renderButton(
      document.getElementById("google-signin-btn"),
      { theme: "outline", size: "large", text: "signin_with" }
    );
  }

  const cachedToken = lpGetCachedToken();
  if(cachedToken){
    // Ada token masih berlaku di cache -> langsung masuk tanpa perlu klik tombol.
    // Ini satu-satunya mekanisme "tetap masuk pas refresh" yang dipakai sekarang —
    // auto_select/prompt() Google udah dibuang karena berisiko tumpang tindih (2 lapis UI
    // Google nongol bareng), dan nggak reliable juga kalau ada 2+ akun Google aktif di browser.
    LP_ID_TOKEN = cachedToken;
    lpShow("lp-loading");
    fetchDashboard(null);
  }
  // Nggak ada cache (login pertama kali, atau abis Keluar, atau cache udah expired)
  // -> biarin default state (lp-login-box udah kelihatan dari markup), tombol udah siap dipakai.
};
