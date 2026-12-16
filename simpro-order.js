/**
 * ============================================================
 * SIMPRO -- simpro-order
 * ============================================================
 * Diekstrak dari template Blogger supaya template tidak menembus batas 1 MB
 * dan supaya JavaScript-nya bisa di-cache browser antar halaman.
 *
 * DIMUAT DI : order.html
 * URUTAN    : simpro-global.js WAJIB dimuat lebih dulu -- file cabang memakai
 *             fungsi yang didefinisikan di sana.
 *
 * JANGAN diunggah ke Apps Script. Ini kode BROWSER, bukan server.
 */

const OF_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const OF_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";


let OF_JALUR = null; // "existing" | "baru"
let OF_ID_TOKEN = null;
// CATATAN: OF_ITEM_COUNTER SUDAH dideklarasikan di blok JS GLOBAL (bareng
// komponen form order yang dipakai juga oleh modal Edit di Portal Klien).
// JANGAN dideklarasikan ulang di sini -- dua `let` dengan nama sama di dua
// <script> bikin SELURUH JS halaman ini gagal parse.

/* Dua pilihan di kartu pemesan (web v537): klien baru mengisi datanya, klien lama masuk dengan Google. Tidak ada yang terpilih di awal,
   supaya klien lama yang langsung mengisi tidak tercatat sebagai klien baru. Pindah pilihan tidak menghapus isian ordernya.
   NISAN: ofKembaliPilih dihapus bersama tombol "Kembali" -- pilihannya sekarang selalu terlihat. */
/* Klien lama yang emailnya belum terdaftar (17 Des 2026, keputusan Femri: opsi B). Dulu baru ketahuan sesudah seluruh order diisi, dan ordernya tidak
   bisa dikirim. Sekarang cekStaffFormOrder menjawab terdaftar atau belum begitu ia masuk: yang belum cukup mengisi nama brand dan WhatsApp, ordernya
   dikirim sebagai pengajuan yang dicocokkan staf ("Klien ini siapa?" di Orderan Masuk). null = belum tahu (belum dijawab, atau gagal bertanya):
   form jalan seperti biasa, dan server yang memberi tahu saat dikirim. */
let OF_TERDAFTAR = null;
function ofBelumTerdaftar_(){ return OF_JALUR === "existing" && !!OF_ID_TOKEN && !OF_IS_STAFF && OF_TERDAFTAR === false; }
/** Nama brand dan WhatsApp dipakai dua pilihan. Isiannya simpul yang sama, dipindahkan, jadi ketikannya ikut. */
function ofTempatkanSiapa_(){
  const el = function(id){ return document.getElementById(id); }, belum = ofBelumTerdaftar_(), wadah = belum ? el("of-belum-daftar").lastElementChild : el("of-pic").closest(".of-r-dua");
  const f = ["of-nama-perusahaan", "of-wa"].map(function(id){ return el(id).closest("label"); });
  if(f[0].parentNode !== wadah) wadah.prepend(f[0], f[1]);
  el("of-belum-daftar").classList.toggle("hidden", !belum);
}
function ofPilihJalur(jalur){
  OF_JALUR = jalur;
  ofTampilkanJalur_();
}
function ofTampilkanJalur_(){
  const el = function(id){ return document.getElementById(id); };
  el("of-flow-existing").classList.toggle("hidden", OF_JALUR !== "existing");
  el("of-flow-baru").classList.toggle("hidden", OF_JALUR !== "baru");
  document.querySelectorAll("#of-step-pilih [data-jalur]").forEach(function(b){ b.setAttribute("aria-pressed", String(b.dataset.jalur === OF_JALUR)); });
  el("of-jalur-awal").classList.toggle("hidden", !!OF_JALUR);
  ofTempatkanSiapa_();
  if(OF_JALUR === "baru" || (OF_JALUR === "existing" && OF_ID_TOKEN)) ofTampilkanFormUtama();
  else el("of-form-utama").classList.add("hidden");
  ofrSegar_(el("of-app"));
}

/** Pemesan untuk langkah Periksa: yang masih kurang (dengan isian yang dituju) dan ringkasannya. */
function ofSiapa_(){
  const el = function(id){ return document.getElementById(id); }, v = function(id){ return el(id).value.trim(); }, kurang = [], baris = [];
  if(OF_JALUR === "baru"){
    if(!v("of-nama-perusahaan")) kurang.push({ teks: "Nama perusahaan atau brand", el: el("of-nama-perusahaan") });
    if(!v("of-wa")) kurang.push({ teks: "Nomor WhatsApp", el: el("of-wa") });
    [["Brand", "of-nama-perusahaan"], ["WhatsApp", "of-wa"], ["Nama", "of-pic"], ["Email", "of-email-baru"]].forEach(function(x){ if(v(x[1])) baris.push([x[0], v(x[1])]); });
  } else {
    if(ofBelumTerdaftar_()){
      if(!v("of-nama-perusahaan")) kurang.push({ teks: "Nama perusahaan atau brand", el: el("of-nama-perusahaan") });
      if(!v("of-wa")) kurang.push({ teks: "Nomor WhatsApp", el: el("of-wa") });
      if(v("of-nama-perusahaan")) baris.push(["Brand", v("of-nama-perusahaan")]);
      if(v("of-wa")) baris.push(["WhatsApp", v("of-wa")]);
    }
    if(OF_ID_TOKEN) baris.push(["Masuk sebagai", el("of-login-email").textContent]);
    if(OF_IS_STAFF){
      const sel = el("of-staff-klien");
      if(!OF_ID_KLIEN_DIPILIH) kurang.push({ teks: "Klien yang diwakili", el: sel });
      else baris.push(["Atas nama", sel.options[sel.selectedIndex].textContent]);
    }
  }
  return { kurang: kurang, baris: baris };
}

/** Menata ulang markup halaman (yang datang dari template Blogger) ke rupa baru. Tiap isian tetap simpul yang sama. */
function ofPasangRupa_(){
  const el = function(id){ return document.getElementById(id); }, app = el("of-app");
  if(!app || app.__ofr) return;
  const hero = el("of-hero"); if(hero) hero.remove();   // judulnya pindah ke atas form, supaya ikut berganti di langkah Periksa
  app.removeAttribute("style");
  const isi = ofrEl_('<div class="of-r-isi"><div class="of-r-judul"><h1>Order baru</h1><p>Cukup isi yang bertanda wajib.</p></div><section class="of-r-kartu of-r-siapa"></section></div>');
  const siapa = isi.lastElementChild, pilih = el("of-step-pilih"), masuk = el("of-flow-existing"), baru = el("of-flow-baru"), kotak = el("of-login-box"), akun = el("of-login-info"), google = el("of-google-signin-btn"), staf = el("of-staff-box");
  app.prepend(isi);
  pilih.className = "of-r-segmen"; pilih.setAttribute("role", "group"); pilih.setAttribute("aria-label", "Pernah order di RJD Apparel atau belum");
  pilih.innerHTML = '<button type="button" data-jalur="baru" aria-pressed="false" onclick="ofPilihJalur(\'baru\')">Baru pertama kali</button><button type="button" data-jalur="existing" aria-pressed="false" onclick="ofPilihJalur(\'existing\')">Sudah pernah order</button>';
  siapa.append(pilih, ofrEl_('<p class="of-r-ket" id="of-jalur-awal">Pilih salah satu, lalu isi ordernya.</p>'), masuk, baru);
  // klien lama: masuk dengan Google; staf memilih klien yang diwakili
  kotak.removeAttribute("style"); kotak.innerHTML = '<p class="of-r-ket">Masuk dengan email yang didaftarkan tim RJD Apparel.</p>'; kotak.appendChild(google);
  akun.removeAttribute("style"); akun.innerHTML = 'Masuk sebagai <b id="of-login-email"></b><button type="button" class="of-r-teks" onclick="ofLogoutRingan()">Ganti akun</button>';
  masuk.append(ofrEl_('<div id="of-belum-daftar" class="hidden"><p class="of-r-ket" role="status">Email ini belum terdaftar di data kami. Isi dua hal ini, ordernya tetap bisa dikirim.</p><div class="of-r-dua"></div></div>'), staf);
  const klien = el("of-staff-klien"), nama = ofrEl_('<p class="of-r-ket">Mode staf: <b id="of-staff-nama"></b></p>'), wakil = ofrEl_('<label class="of-r-medan"></label>');
  wakil.appendChild(klien); staf.innerHTML = ""; staf.append(nama, wakil); ofrLabel_(klien, "Isi order atas nama klien", true);
  // klien baru
  const dua = ofrEl_('<div class="of-r-dua"></div>');
  [["of-nama-perusahaan", "Nama perusahaan atau brand", true, "organization"], ["of-wa", "Nomor WhatsApp", true, "tel"], ["of-pic", "Nama Anda", false, "name"], ["of-email-baru", "Email", false, "email"]].forEach(function(x){
    const f = el(x[0]); ofrLabel_(f, x[1], x[2]); f.placeholder = x[2] ? "" : "opsional"; f.autocomplete = x[3]; dua.appendChild(f.closest("label")); if(x[2]) dua.lastElementChild.classList.add("of-r-penuh");
  });
  baru.innerHTML = ""; baru.appendChild(dua); el("of-wa").type = "tel"; el("of-wa").placeholder = "08xxxxxxxxxx";
  // form, bilah tombol, dan panel sesudah terkirim
  const form = el("of-form-utama"), bar = ofrEl_('<div class="of-r-bar"></div>'), tombol = el("of-submit-btn"), galat = el("of-submit-error"), sukses = el("of-sukses");
  isi.appendChild(form); form.querySelector(".of-add-item-btn").remove();
  tombol.removeAttribute("style"); tombol.className = ""; tombol.textContent = "Kirim order"; galat.removeAttribute("style"); galat.classList.add("of-r-galat"); galat.setAttribute("role", "alert");
  bar.append(galat, tombol); isi.after(bar);
  sukses.removeAttribute("style"); sukses.classList.add("of-r-terkirim");
  const wa = sukses.querySelector("a"), nomor = el("of-sukses-id"); nomor.removeAttribute("style"); nomor.className = "";
  wa.className = "of-r-biasa"; wa.textContent = "Chat WhatsApp kami";
  sukses.innerHTML = '<div class="of-sukses-check" aria-hidden="true">&#10003;</div><h1 tabindex="-1">Order terkirim</h1><p>Nomor pengajuan</p>';
  sukses.append(nomor, ofrEl_('<p>Tim kami meninjau order ini, lalu menghubungi Anda lewat WhatsApp.</p>'), wa);
  ofrPasang_(app, { items: "of-items-container", tanggal: "of-target-tanggal", jadwal: "of-jadwal", kaink: "of-kaink", catatan: "of-catatan", berkas: "of-file-lainnya", galat: "of-submit-error", tombol: "of-submit-btn",
    siapa: ofSiapa_, pernah: function(){ return OF_JALUR === "existing"; }, tampil: function(){ return !el("of-form-utama").classList.contains("hidden"); } });
}

function ofTampilkanFormUtama(){
  document.getElementById("of-form-utama").classList.remove("hidden");
  if(document.getElementById("of-items-container").children.length === 0){
    ofTambahItem();
    // Halaman Form Order: daftar artikel tersimpan dimuat setelah klien
    // teridentifikasi (idKlien diisi jalur klien terdaftar / mode staff).
    if(typeof ofMuatMasterArtikel_ === "function"){
      ofMuatMasterArtikel_(typeof OF_ID_KLIEN_DIPILIH !== "undefined" ? (OF_ID_KLIEN_DIPILIH || null) : null);
    }
  }
}

function ofHandleGoogleLogin(response){
  OF_ID_TOKEN = response.credential; OF_TERDAFTAR = null;
  // Daftar artikel tersimpan butuh token -- saat halaman pertama dimuat token
  // belum ada, jadi dimuat ULANG di sini. Tanpa ini selektor "Isi dari artikel
  // tersimpan" tidak akan pernah muncul di halaman Form Order.
  setTimeout(function(){
    if(typeof ofMuatMasterArtikel_ === "function"){
      ofMuatMasterArtikel_(typeof OF_ID_KLIEN_DIPILIH !== "undefined" ? (OF_ID_KLIEN_DIPILIH || null) : null);
    }
  }, 0);
  try{
    const payload = JSON.parse(atob(response.credential.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));
    document.getElementById("of-login-email").textContent = payload.email || "";
  }catch(e){}
  document.getElementById("of-login-box").classList.add("hidden");
  document.getElementById("of-login-info").classList.remove("hidden");
  ofTampilkanJalur_();
  // Cek apakah yang login STAFF -> kalau iya, munculkan mode "isi atas nama klien".
  ofCekStaff_();
}

// Kalau pengaju staff, tampilkan banner MODE STAFF + dropdown pilih klien.
// Klien biasa: nggak terjadi apa-apa (dropdown tetap tersembunyi).
// @P16-B OR-7 (butuh gs >= @394): satu kunci kirim per isian form -- dipakai ulang di setiap percobaan
// Kirim, dibuang sesudah sukses. Server menjawab kiriman kedua berkunci sama dengan pengajuan yang lama.
// Halaman ini tidak punya jalan ke order kedua tanpa muat ulang, jadi satu kunci per muatan halaman.
// Pembuatnya bersama: rjdKunciKirimBaru_ di simpro-global.js.
var OF_KUNCI_KIRIM = "";
var OF_IS_STAFF = false;
var OF_ID_KLIEN_DIPILIH = "";
function ofCekStaff_(){
  if(!OF_ID_TOKEN) return;
  const untuk = OF_ID_TOKEN;   // jawaban untuk akun yang sudah diganti tidak berlaku bagi akun yang sekarang
  fetch(OF_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: OF_ID_TOKEN, action: "cekStaffFormOrder" })
  })
  .then(function(r){ return r.json(); })
  .then(function(data){
    if(untuk !== OF_ID_TOKEN) return;
    if(data && data.staff === false && typeof data.terdaftar === "boolean"){ OF_TERDAFTAR = data.terdaftar; ofTampilkanJalur_(); return; }
    if(!data || !data.staff) return;
    OF_IS_STAFF = true;
    const box = document.getElementById("of-staff-box");
    if(!box) return;
    const sel = document.getElementById("of-staff-klien");
    sel.innerHTML = '<option value="">Pilih klien</option>' +
      (data.daftarKlien || []).map(function(k){
        return '<option value="' + rjdEscapeHtml_(k.id) + '">' + rjdEscapeHtml_(k.nama || k.id) + '</option>';   // nama klien baru diketik orang luar
      }).join("");
    document.getElementById("of-staff-nama").textContent = data.staffNama || "Staff";
    box.classList.remove("hidden");
  })
  .catch(function(){ /* diamkan -- kalau gagal, form jalan normal sebagai klien */ });
}
function ofStaffPilihKlien(){
  OF_ID_KLIEN_DIPILIH = document.getElementById("of-staff-klien").value || "";
  // Daftar artikel tersimpan MILIK KLIEN -- begitu staff berganti klien,
  // daftarnya harus ikut berganti. Tanpa ini, artikel klien sebelumnya masih
  // terpajang dan bisa ter-autofill ke order klien yang salah.
  if(typeof ofMuatMasterArtikel_ === "function"){
    ofMuatMasterArtikel_(OF_ID_KLIEN_DIPILIH || null);
  }
}

function ofLogoutRingan(){
  OF_ID_TOKEN = null; OF_TERDAFTAR = null;
  OF_IS_STAFF = false;
  OF_ID_KLIEN_DIPILIH = "";
  var sb = document.getElementById("of-staff-box");
  if(sb) sb.classList.add("hidden");
  document.getElementById("of-login-info").classList.add("hidden");
  document.getElementById("of-login-box").classList.remove("hidden");
  window.RJD_MASTER_ARTIKEL = [];   // daftar "pernah dipesan" milik akun yang ditinggalkan
  ofTampilkanJalur_();
}


// ---------- Submit ----------


function ofTampilkanError(pesan){
  const el = document.getElementById("of-submit-error");
  el.textContent = pesan;
  el.classList.remove("hidden");
}

async function ofSubmitOrder(){
  document.getElementById("of-submit-error").classList.add("hidden");
  const btn = document.getElementById("of-submit-btn");
  btn.disabled = true;
  btn.textContent = "Memproses...";

  // Cek kelengkapan SEBELUM mengumpulkan -- item setengah jadi dulu dibuang
  // diam-diam di sini dan hilang tanpa pesan.
  const masalahItem = ofCekItemBelumLengkap_();
  if(masalahItem.length){
    ofTampilkanError("Ada item yang belum lengkap dan TIDAK akan tersimpan:\n\n- " + masalahItem.join("\n- "));
    btn.disabled = false;
    btn.textContent = "Kirim order";
    return;
  }

  let items;
  try{
    items = await ofKumpulkanItemsAsync();
  }catch(errBaca){
    ofTampilkanError(errBaca.message || "Gagal membaca file.");
    btn.disabled = false;
    btn.textContent = "Kirim order";
    return;
  }

  if(!items.length){
    ofTampilkanError("Isi minimal 1 item (Artikel & Warna wajib diisi) dengan minimal 1 ukuran.");
    btn.disabled = false;
    btn.textContent = "Kirim order";
    return;
  }
  const adaQty = items.some(function(it){ return Object.keys(it.sizeQty).length > 0 || (it.detailAllSize && it.detailAllSize.trim() !== ""); });
  if(!adaQty){
    ofTampilkanError("Isi jumlah (qty) minimal untuk 1 ukuran di salah satu item.");
    btn.disabled = false;
    btn.textContent = "Kirim order";
    return;
  }

  let fileLainnyaList = [];
  try{
    const fileLainnyaInput = document.getElementById("of-file-lainnya");
    fileLainnyaList = await ofBacaBanyakFileSebagaiBase64_(fileLainnyaInput ? fileLainnyaInput.files : null);
  }catch(errBaca2){
    ofTampilkanError(errBaca2.message || "Gagal membaca file.");
    btn.disabled = false;
    btn.textContent = "Kirim order";
    return;
  }

  const belumTerdaftar = ofBelumTerdaftar_();
  const payload = {
    tipeKlien: OF_JALUR === "existing" && !belumTerdaftar ? "Existing" : "Baru",
    targetTanggalKirim: document.getElementById("of-target-tanggal").value,
    jadwalKirim: ofKumpulkanJadwalKirim_("of-jadwal"),
    kainDariKlien: ofKumpulkanKainKlien_("of-kaink"),
    catatanKlien: document.getElementById("of-catatan").value.trim(),
    items: items,
    fileLainnyaList: fileLainnyaList
  };

  if(OF_JALUR === "existing"){
    if(!OF_ID_TOKEN){
      ofTampilkanError("Silakan login dengan Google terlebih dahulu.");
      btn.disabled = false;
      btn.textContent = "Kirim order";
      return;
    }
    // Kalau yang login STAFF, dia WAJIB pilih klien yang diwakili dulu.
    if(OF_IS_STAFF && !OF_ID_KLIEN_DIPILIH){
      ofTampilkanError("Pilih dulu klien yang diwakili.");
      btn.disabled = false;
      btn.textContent = "Kirim order";
      return;
    }
  }
  if(OF_JALUR !== "existing" || belumTerdaftar){
    payload.namaPerusahaanBaru = document.getElementById("of-nama-perusahaan").value.trim();
    payload.picBaru = belumTerdaftar ? "" : document.getElementById("of-pic").value.trim();   // isian pilihan sebelah yang tidak terlihat tidak ikut terkirim
    payload.noWaBaru = document.getElementById("of-wa").value.trim();
    payload.emailBaru = belumTerdaftar ? "" : document.getElementById("of-email-baru").value.trim();   // server memakai email akun Google-nya
    if(!payload.namaPerusahaanBaru || !payload.noWaBaru){
      ofTampilkanError("Nama Perusahaan/Brand dan No WhatsApp wajib diisi.");
      btn.disabled = false;
      btn.textContent = "Kirim order";
      return;
    }
  }

  btn.textContent = "Mengirim...";
  if(!OF_KUNCI_KIRIM) OF_KUNCI_KIRIM = rjdKunciKirimBaru_();
  payload.kunciKirim = OF_KUNCI_KIRIM;

  fetch(OF_API_URL, {
    method: "POST",
    // Klien baru dikirim tanpa akun, juga kalau sebelum pindah pilihan ia sempat masuk dengan Google
    body: JSON.stringify({ idToken: (OF_JALUR === "existing" ? OF_ID_TOKEN : null), action: "submitOrderRequest", payload: payload, idKlienDipilih: (OF_JALUR === "existing" && OF_IS_STAFF ? OF_ID_KLIEN_DIPILIH : "") })
  })
  .then(function(r){ return r.json(); })
  .then(function(data){
    if(!data.success){
      // Belum sempat ketahuan di awal (pertanyaannya gagal, atau emailnya baru saja dicabut): isiannya dimunculkan sekarang, ordernya tetap utuh.
      if(data.belumTerdaftar && OF_JALUR === "existing" && !OF_IS_STAFF){ OF_TERDAFTAR = false; ofTampilkanJalur_(); btn.disabled = false; btn.textContent = "Kirim order"; ofrLangkah_(document.getElementById("of-app"), "isi"); ofrPeriksa_(document.getElementById("of-app")); return; }
      ofTampilkanError(data.error || "Gagal mengirim order. Coba lagi.");
      btn.disabled = false;
      btn.textContent = "Kirim order";
      return;
    }
    OF_KUNCI_KIRIM = "";
    document.getElementById("of-sukses-id").textContent = data.idOrderRequest;
    if(data.sudahTercatat){
      // Kiriman ulang yang ternyata sudah sampai: katakan begitu, termasuk bahwa perubahan isian
      // sesudah kiriman pertama TIDAK ikut. Satu elemen saja walau tombolnya ditekan lagi.
      let cat = document.getElementById("of-sukses-sudah-tercatat");
      if(!cat){
        cat = document.createElement("p");
        cat.id = "of-sukses-sudah-tercatat";
        cat.style.whiteSpace = "pre-line";
        document.getElementById("of-sukses").appendChild(cat);
      }
      cat.textContent = rjdPesanOrderSudahTercatat_(data.idOrderRequest);
    }
    document.getElementById("of-app").querySelectorAll(":scope > div:not(#of-sukses)").forEach(function(el){
      el.classList.add("hidden");
    });
    document.getElementById("of-sukses").classList.remove("hidden");
    window.scrollTo(0, 0);
    document.querySelector("#of-sukses h1").focus({ preventScroll: true });
  })
  .catch(function(){
    ofTampilkanError(RJD_PESAN_ORDER_TIDAK_SAMPAI);   // @P16-B: kirim ulang dari form yang sama aman
    btn.disabled = false;
    btn.textContent = "Kirim order";
  });
}

/**
 * Baca token sesi Portal Klien (key localStorage "lp_session", di-set saat klien login di
 * Portal). Portal & halaman Order sama-sama di origin www.rjdapparel.id, jadi localStorage-
 * nya dibagi -- token bisa dibaca lintas halaman TANPA lewat URL (sengaja nggak lewat query
 * string: token di URL bocor ke log/history/referrer). Return null kalau nggak ada / udah
 * expired -> jatuh ke alur pilih jalur + login manual seperti biasa. Logika exp niru
 * lpGetCachedToken() di Portal, ditambah buffer 60 detik biar nggak mepet pas ngisi form.
 */
function ofBacaTokenPortal_(){
  try{
    const raw = localStorage.getItem("lp_session");
    if(!raw) return null;
    const data = JSON.parse(raw);
    if(!data || !data.token) return null;
    if(!data.exp || (data.exp * 1000) <= (Date.now() + 60000)) return null;
    return data.token;
  }catch(e){ return null; }
}

/**
 * Fast-path: kalau ada sesi Portal Klien yang masih valid, langsung masuk form sebagai
 * klien terdaftar -- lewati layar "pilih jalur" & login Google ulang (persis kondisi di
 * mana user udah login: form + banner "Login sebagai X / Ganti akun"). Ini MURNI pintasan
 * UX; backend tetap validasi idToken pas submit (submitOrderRequest), jadi nggak ada celah
 * keamanan -- token expired/palsu tetap ditolak server. Klien yang belum login / datang
 * dari luar (token null) tetap lihat layar pilih jalur seperti biasa. Tombol "Ganti akun"
 * (ofLogoutRingan) tetap jadi jalan keluar kalau mau pakai akun lain.
 */
function ofCobaAutoLoginPortal_(){
  const token = ofBacaTokenPortal_();
  if(!token) return false;
  OF_JALUR = "existing";
  OF_ID_TOKEN = token;
  // Login otomatis dari sesi tersimpan -- sama alasannya dengan di
  // ofHandleGoogleLogin: token baru tersedia di titik ini.
  setTimeout(function(){
    if(typeof ofMuatMasterArtikel_ === "function"){
      ofMuatMasterArtikel_(typeof OF_ID_KLIEN_DIPILIH !== "undefined" ? (OF_ID_KLIEN_DIPILIH || null) : null);
    }
  }, 0);
  try{
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));
    document.getElementById("of-login-email").textContent = payload.email || "";
  }catch(e){}
  document.getElementById("of-login-box").classList.add("hidden");
  document.getElementById("of-login-info").classList.remove("hidden");
  ofTampilkanJalur_();
  ofCekStaff_();   // sesi portal bisa milik staf, atau email yang belum terdaftar
  return true;
}
/** Sesi Google habis saat dikirim: tombol "Login ulang" di lapisan sesi (simpro-global.js) masuk lagi di tempat, halaman tidak dimuat ulang, isian ordernya tetap. */
window.rjdLoginUlangDiTempat_ = function(){
  ofrLangkah_(document.getElementById("of-app"), "isi"); ofLogoutRingan();
  document.getElementById("of-login-box").scrollIntoView({ block: "center" });
};

window.onload = function(){
  if(typeof google !== "undefined" && google.accounts){
    google.accounts.id.initialize({
      client_id: OF_OAUTH_CLIENT_ID,
      callback: ofHandleGoogleLogin
    });
    google.accounts.id.renderButton(
      document.getElementById("of-google-signin-btn"),
      { theme: "outline", size: "large", text: "signin_with" }
    );
  }
  // Kalau user datang dari Portal Klien yang masih login (sesi lp_session valid), skip layar
  // pilih jalur + login ulang -> langsung ke form sebagai klien terdaftar. Dijalankan
  // SETELAH init tombol Google, biar tombolnya tetap siap kalau auto-login gagal / user
  // klik "Ganti akun".
  ofCobaAutoLoginPortal_();
  // Pasang auto-grow ke semua textarea .rjd-autogrow yang sudah ada di markup awal
  // (mis. Catatan Tambahan). Yang dinamis di-bind di dalam ofTambahItem.
  rjdBindAutoGrowAll(document);
};

// Berkas ini dipasang loader sesudah markup halamannya siap, jadi rupanya dipasang di sini juga: sebelum window.onload, yang menggambar
// tombol Google dan membuka form kalau sesi Portal Klien masih berlaku.
ofPasangRupa_();
