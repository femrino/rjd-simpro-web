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
  const jam = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
  el.textContent = "Terakhir diperbarui " + jam;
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
    if(!tetap){ lpTutupFormOrderBaru(); lpTutupEditOrder(); lpTutupPreviewOrder(); }   // yang masuk orang lain: form order yang ditinggalkan bukan miliknya
    else {
      const sebab = document.getElementById("lp-order-error");   // "Login gagal diverifikasi" sudah tidak berlaku, di form order maupun di Profil
      if(sebab) sebab.classList.add("hidden");
      if(window.LP_PROFIL_KOTOR) lpProfilBerubah_();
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

  // Isi konten (nama klien, 3 sub-tab) -- FUNGSI BERSAMA, sama persis yang dipakai
  // tab "Detail Klien" di Dashboard. Lihat komentar di definisinya (bagian script global).
  lpSetupFilterPeriode(data); // pilihan periode + data mentah buat filter; lebih dulu, supaya periode klien sebelumnya sudah dilepas saat daftar digambar
  lpRenderKlienData(lpSaringPeriode_(data), { tetap: tetap });

  lpShow("lp-results");
}

setupToggleGroup("lp-shipment-toggles", function(filterVal){
  renderShipments(window.LP_SHIPMENTS || [], filterVal);
});

setupToggleGroup("lp-order-toggles", function(filterVal){
  renderOrderList(window.LP_ORDERS || [], filterVal);
});

setupToggleGroup("lp-invoice-toggles", function(filterVal){
  renderInvoices(window.LP_INVOICES || [], filterVal);
});

setupToggleGroup("lp-orderan-toggles", lpTampilkanOrderan_);

/**
 * Susunan atas portal (Femri 13 Des 2026). Markup-nya milik template Blogger; dua bagian dipindah dari sini supaya tidak perlu tempel template:
 * saringan periode menumpang di kartu tab, dan tombol Ajukan Order Baru duduk di ujung baris saringan tab Orderan.
 */
(function lpSusunAtas_(){
  const deret = document.getElementById("lp-section-tabs"), periode = document.getElementById("lp-filter-periode");
  if(deret && periode){
    const kartu = document.createElement("div");
    kartu.id = "lp-tabkartu";
    kartu.className = "lp-tabkartu";
    deret.parentNode.insertBefore(kartu, deret);
    kartu.appendChild(deret);
    kartu.appendChild(periode);
  }
  const ajukan = document.querySelector(".lp-cta-ajukan-order"), saringan = document.getElementById("lp-orderan-toggles");
  if(ajukan && saringan){
    const jumlah = document.createElement("span");   // diisi lpJumlahOrder_; hanya tampil di HP, di kiri tombolnya
    jumlah.id = "lp-orderan-jumlah";
    jumlah.setAttribute("role", "status");
    saringan.appendChild(jumlah);
    saringan.appendChild(ajukan);
  }
})();

document.querySelectorAll(".lp-detail-tab").forEach(function(tab){
  tab.addEventListener("click", function(){
    switchSectionTab(tab.dataset.section);
    lpKeAwalTab_();
  });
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
