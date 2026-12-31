/**
 * ============================================================
 * SIMPRO -- simpro-upah  (v171)
 * ============================================================
 * UPAH BORONGAN (upah.html).
 *
 * KENAPA HALAMAN SENDIRI, BUKAN TAB DI PRODUKSI
 * Sejak v156 halaman produksi membuka SEMUA tab untuk semua staf -- yang
 * dibatasi cuma kemampuan mengisi. Aturan itu benar untuk data BARANG (qty,
 * lokasi, tanggal): orang yang pekerjaannya dicatat berhak memeriksa
 * catatannya.
 *
 * Upah bukan data barang. Ia data ORANG, dan upah yang saling terlihat
 * mengubah hubungan kerja -- sekali terlihat, tidak bisa ditarik kembali.
 * Karena itu halaman ini berdiri sendiri dengan gerbang PERAN, mengikuti pola
 * Invoice dan Laporan, bukan pola halaman produksi.
 *
 * TIGA TINGKAT (ditegakkan BACKEND, bukan di sini)
 *   Akses penuh -> semua operator, semua lokasi
 *   Kepala line -> hanya upah yang dihasilkan DI LOKASINYA, per operator
 *   Selain itu  -> ditolak dengan pesan yang menjelaskan sebabnya
 *
 * Halaman ini TIDAK pernah menyaring sendiri. Yang tiba di layar sudah hasil
 * saringan server; kalau penyaringan ditaruh di sini, siapa pun yang membuka
 * alat pengembang bisa melihat data yang seharusnya tidak sampai padanya.
 *
 * DIMUAT DI : upah.html
 * URUTAN    : simpro-global.js WAJIB lebih dulu.
 *
 * JANGAN diunggah ke Apps Script. Ini kode BROWSER, bukan server.
 */

const UP_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const UP_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";

let UP_ID_TOKEN = null;

function upEsc_(s) {
  return (typeof rjdEscapeHtml_ === "function")
    ? rjdEscapeHtml_(s)
    : String(s === null || s === undefined ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function upRp_(n) {
  return "Rp " + (Number(n) || 0).toLocaleString("id-ID");
}

function upShow(id) {
  ["up-login-box", "up-loading", "up-isi"].forEach(function (x) {
    const el = document.getElementById(x);
    if (el) el.classList.add("hidden");
  });
  const t = document.getElementById(id);
  if (t) t.classList.remove("hidden");
}

function upBacaSesi_() {
  try {
    const raw = localStorage.getItem("db_session");
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!d.exp || d.exp * 1000 <= Date.now()) return null;
    return d.token;
  } catch (e) { return null; }
}

function upSimpanSesi_(token) {
  try {
    const p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    localStorage.setItem("db_session", JSON.stringify({ token: token, exp: p.exp }));
  } catch (e) { /* private mode */ }
}

function upHandleGoogleLogin(response) {
  UP_ID_TOKEN = response.credential;
  upSimpanSesi_(response.credential);
  upMulai();
}

function upLogout() {
  UP_ID_TOKEN = null; UP_MULAI_URUT++; UP_RG = { ada: {}, janji: {}, gagal: {}, terbaru: "" };
  try { localStorage.removeItem("db_session"); } catch (e) { /* private mode */ }
  if (typeof google !== "undefined" && google.accounts) google.accounts.id.disableAutoSelect();
  const b = document.getElementById("up-nav-logout");
  if (b) b.classList.add("hidden");
  upShow("up-login-box");
}

function upMulai() {
  if (typeof rjdJagaHalaman === "function") {
    rjdJagaHalaman(UP_ID_TOKEN, UP_API_URL, upMulaiPeran_);
  } else {
    upMulaiIsi_();
  }
}

/**
 * Peran ditanyakan DULU kalau peramban ini belum mengingatnya (login pertama, atau ingatannya lewat 60 menit). Halaman ini sengaja tidak dijaga
 * rjdJagaHalaman (kepala line harus tetap bisa masuk), jadi dulu tidak ada yang menanyakannya: pemilik diperlakukan seperti kepala line, mendarat
 * di Upah Borongan bulan lalu tanpa tab, dan menunggu hitungan semenit lebih (31 Des 2026).
 * Tidak terjawab dalam 20 detik, atau gagal: isinya tetap dibuka seperti sebelumnya, dan lingkupnya ditentukan jawaban getUpahBorongan.
 */
let UP_MULAI_URUT = 0;
function upMulaiPeran_() {
  const tanda = document.body.getAttribute("data-peran") || "", tahu = (typeof rjdPeranBaca_ === "function" && rjdPeranBaca_()) || (tanda && tanda !== "publik");
  if (tahu || !UP_ID_TOKEN || typeof rjdAmbilPeran_ !== "function") { upMulaiIsi_(); return; }
  const urut = ++UP_MULAI_URUT; let sudah = false, jaring = null;
  const jalan = function () { if (sudah || urut !== UP_MULAI_URUT) return; sudah = true; clearTimeout(jaring); upMulaiIsi_(); };   // keluar atau masuk lagi selagi ditanyakan: yang lama dibuang
  upShow("up-loading");
  jaring = setTimeout(jalan, 20000);
  rjdAmbilPeran_(UP_API_URL, UP_ID_TOKEN).then(function (d) {
    if (urut !== UP_MULAI_URUT) return;
    try { if (typeof rjdPasangMenuPeran_ === "function") rjdPasangMenuPeran_(d); } catch (e) { /* menu tidak tersusun: isi halaman tetap dibuka */ }
    jalan();
  }, jalan);
}

function upMulaiIsi_() {
  const b = document.getElementById("up-nav-logout");
  if (b) b.classList.remove("hidden");
  if (upPenuh_()) upUpahIsiKotak_(upUpahRentang_()); else upIsiPeriodeDefault_();
  upShow("up-isi");
  upTabMulai_();   // v451: yang dimuat hanya isi tab yang terbuka (dulu: upMuat() -- hitungan upah belasan detik tiap halaman dibuka)
}

/**
 * Periode default KEPALA LINE: BULAN LALU, bukan bulan berjalan. (Lingkup penuh memakai periode gaji dari kartu tab: PERIODE GAJI.)
 *
 * Penggajian borongan dihitung atas periode yang sudah selesai; membuka
 * halaman langsung ke bulan berjalan menampilkan angka setengah jadi yang
 * tidak pernah dipakai membayar siapa pun -- dan angka setengah jadi yang
 * terlihat seperti angka final adalah cara termudah membuat orang salah
 * mentransfer.
 */
function upIsiPeriodeDefault_() {
  const kini = new Date();
  const awalBulanLalu = new Date(kini.getFullYear(), kini.getMonth() - 1, 1);
  const akhirBulanLalu = new Date(kini.getFullYear(), kini.getMonth(), 0);
  const a = document.getElementById("up-dari");
  const b = document.getElementById("up-sampai");
  if (a && !a.value) a.value = upIso_(awalBulanLalu);
  if (b && !b.value) b.value = upIso_(akhirBulanLalu);
}

let UP_UPAH_URUT = 0;
function upMuat() {
  const dari = (document.getElementById("up-dari") || {}).value || "";
  const sampai = (document.getElementById("up-sampai") || {}).value || "";
  if (!dari || !sampai) return;
  if (dari > sampai) {
    document.getElementById("up-hasil").innerHTML =
      '<div class="up-kartu"><p class="up-galat">Tanggal mulai lebih baru daripada ' +
      'tanggal akhir.</p></div>';
    return;
  }
  UP_UPAH_DIMINTA = dari + "|" + sampai;   // tab ini menghitung saat pertama dibuka dan saat periodenya berganti; selain itu lewat tombol Hitung
  if (upPenuh_()) {
    const pr = upPeriodeRentang_(UP_PERIODE || upPeriodeSelesai_());
    UP_UPAH_RENTANG = pr && pr.dari === dari && pr.sampai === sampai ? null : { dari: dari, sampai: sampai };
    upAlatUpah_(true); upPeriodeTampil_();
  }
  const urut = ++UP_UPAH_URUT;   // hitungan belasan detik: jawaban periode yang sudah ditinggalkan tidak boleh tampil di bawah periode yang baru

  document.getElementById("up-hasil").innerHTML =
    '<div class="up-kartu">' +
      // Setikan jahit dari simpro-global.css (v166). Markup ditulis langsung,
      // bukan lewat helper: helper-nya (spMuatHtml_) tinggal di simpro-spk.js
      // dan halaman ini tidak memuat berkas itu. Kalau kelak ada tiga halaman
      // yang menyalin markup ini, barulah ia layak naik ke global.
      '<div class="rjd-muat">' +
        '<span class="rjd-muat-teks">Menghitung upah...</span>' +
        '<span class="rjd-muat-jahit"></span>' +
      '</div>' +
      '<p class="up-info">Perhitungan membaca seluruh arsip harian pada periode ini ' +
      '&#8212; untuk periode sebulan biasanya belasan detik.</p>' +
    '</div>';

  /* v228 -- SNAPSHOT LOKAL (Tipe B).
     Halaman ini yang paling panjang menunggunya: perhitungan membaca seluruh
     arsip harian, belasan detik untuk sebulan. Kunci snapshot memuat PERIODE,
     karena hasil periode lain sama sekali bukan jawaban untuk periode ini --
     kesalahan yang di halaman upah berarti salah bayar orang.
     Bendera segar tidak dipakai di sini: setiap penekanan Hitung adalah
     permintaan eksplisit atas periode tertentu, jadi snapshot boleh tampil
     lagi saat orang berpindah periode -- selama labelnya ikut tampil. */
  var masuk = true;   // v493: animasi masuk SEKALI per pemuatan -- render pertama (snapshot atau data segar), bukan keduanya
  const kunciSnap = "upah_" + dari + "_" + sampai;
  if (typeof rjdSnapshotBaca_ === "function") {
    const snap = rjdSnapshotBaca_(kunciSnap, 7 * 24 * 60);
    if (snap && snap.data) {
      window.UP_DATA = snap.data;
      upRender_(); upMasuk_("upah", true); masuk = false;
      if (typeof rjdSnapshotBar_ === "function") rjdSnapshotBar_("up-hasil", snap.waktu);
    }
  }

  fetch(UP_API_URL, {
    method: "POST",
    body: JSON.stringify({ idToken: UP_ID_TOKEN, action: "getUpahBorongan",
      dari: dari, sampai: sampai })
  })
  .then(function (r) { return r.json(); })
  .then(function (d) {
    if (urut !== UP_UPAH_URUT) return;
    if (!d || !d.success) {
      document.getElementById("up-hasil").innerHTML =
        '<div class="up-kartu"><p class="up-galat">' +
        upEsc_((d && d.error) || "Gagal menghitung upah.") + '</p></div>';
      return;
    }
    window.UP_DATA = d;
    if (typeof rjdSnapshotSimpan_ === "function") rjdSnapshotSimpan_(kunciSnap, d);
    upRender_(); if (masuk) upMasuk_("upah", true);
    if (typeof rjdSnapshotBarHapus_ === "function") rjdSnapshotBarHapus_("up-hasil");
    upTabSesudahUpah_(d);   // v451: lingkup kini pasti dari server -> tab ditata; bukan lingkup penuh = slip & gajian dikosongkan
  })
  .catch(function () {
    if (urut !== UP_UPAH_URUT) return;
    document.getElementById("up-hasil").innerHTML =
      '<div class="up-kartu"><p class="up-galat">Gagal menghubungi server.</p></div>';
  });
}

function upToggleRincian_(i) {
  const el = document.getElementById("up-rinci-" + i);
  if (el) el.classList.toggle("hidden");
}

function upRender_() {
  const d = window.UP_DATA;
  if (!d) return;
  const lingkupPenuh = !(d.lingkup && d.lingkup.penuh === false);
  const daftarLokasi = (d.lingkup && d.lingkup.lokasi) || [];

  const q = String((document.getElementById("up-cari") || {}).value || "")
    .trim().toLowerCase();
  const semua = d.operator || [];
  const baris = q
    ? semua.filter(function (o) { return String(o.nama || "").toLowerCase().indexOf(q) !== -1; })
    : semua;

  // ---- Peringatan dulu, sebelum angka ----
  // Angka upah yang belum lengkap tarifnya HARUS diberi tahu sebelum orang
  // membacanya sebagai jumlah final. Ditaruh di bawah tabel, ia akan dibaca
  // sesudah keputusan transfer terlanjur diambil.
  const p = d.peringatan || {};
  let peringatan = "";
  if ((p.prosesTanpaTarif || []).length) {
    const total = p.prosesTanpaTarif.reduce(function (a, x) { return a + (x.pcs || 0); }, 0);
    // v451: KALIMAT peringatannya tetap terlihat penuh di atas tabel (alasan di atas tidak berubah); yang dilipat hanya
    // DAFTAR prosesnya -- 8 baris contoh dari 237 memakan 313 px dan tidak bisa ditindaklanjuti dari layar ini (isinya di sheet).
    peringatan +=
      '<details class="up-waspada up-lipat up-lipat-tarif" id="up-tarif-awas">' +
        '<summary><b>' + p.prosesTanpaTarif.length + ' proses belum punya tarif</b> ' +
        '(' + total.toLocaleString("id-ID") + ' pcs). Pekerjaan itu TIDAK ikut ' +
        'terhitung di angka bawah &#8212; upah yang tampil lebih kecil dari yang ' +
        'seharusnya dibayar. Lengkapi di sheet <b>SD Tarif Borongan</b>. <span class="up-lipat-buka">Lihat daftarnya</span></summary>' +
        '<ul>' + p.prosesTanpaTarif.slice(0, 40).map(function (x) {
          return '<li>' + upEsc_(x.divisi) + ' &#183; ' + upEsc_(x.proses) +
            ' <span>' + (x.pcs || 0).toLocaleString("id-ID") + ' pcs</span></li>';
        }).join("") + '</ul>' +
        (p.prosesTanpaTarif.length > 40
          ? '<p class="up-info">dan ' + (p.prosesTanpaTarif.length - 40) + ' lainnya (urut pcs terbanyak).</p>' : '') +
      '</details>';
  }
  if ((p.operatorBelumTerdaftar || []).length) {
    peringatan +=
      '<div class="up-waspada up-waspada-lembut">' +
        '<b>' + p.operatorBelumTerdaftar.length + ' nama belum ada di SD Master Operator.</b> ' +
        'Upahnya tetap dihitung, tapi status dan nomor rekeningnya kosong: ' +
        upEsc_(p.operatorBelumTerdaftar.slice(0, 10).join(", ")) +
        (p.operatorBelumTerdaftar.length > 10 ? ", ..." : "") +
      '</div>';
  }

  const r = d.ringkasan || {};
  const html =
    (lingkupPenuh ? '' :
      '<div class="up-lingkup">Kamu melihat <b>upah yang dihasilkan di ' +
        upEsc_(daftarLokasi.join(", ") || "lokasimu") + '</b> saja. ' +
        'Operator yang juga bekerja di tempat lain hanya ditampilkan bagian ' +
        'yang dikerjakan di sini.</div>') +

    '<div class="up-ringkas">' +
      '<div class="up-kotak"><span>Periode</span><b>' +
        upEsc_(upRentangTeks_(d.periode) || "-") + '</b></div>' +
      '<div class="up-kotak"><span>Operator</span><b>' + (r.jumlahOperator || 0) + '</b></div>' +
      '<div class="up-kotak"><span>Total pcs</span><b>' +
        (r.totalPcs || 0).toLocaleString("id-ID") + '</b></div>' +
      '<div class="up-kotak up-kotak-utama"><span>Total upah</span><b>' +
        upRp_(r.totalUpah) + '</b></div>' +
    '</div>' +

    (UP_UPAH_DIMINTA.split("|")[1] >= upIso_(new Date()) ? '<div class="up-waspada up-waspada-lembut" id="up-upah-berjalan"><b>Rentang ini belum selesai</b> (sampai ' + upEsc_(upTglPendek_(UP_UPAH_DIMINTA.split("|")[1])) + '): angkanya masih akan bertambah.</div>' : '') +
    peringatan +

    (baris.length
      ? '<div class="up-tabelwrap"><table class="up-tabel"><thead><tr>' +
          '<th>Operator</th><th class="num up-o-jenis">Pekerjaan</th><th class="num">Pcs</th><th class="num">Upah</th>' +
          (lingkupPenuh ? '<th>Rekening</th>' : '<th>Lokasi</th>') +
        '</tr></thead><tbody>' +
        baris.map(function (o, i) {
          const bolehRinci = !o.rincianDisembunyikan && (o.rincian || []).length;
          const lok = (o.lokasi || []).map(function (x) { return upEsc_(x.lokasi); }).join(", ");
          return '<tr class="up-baris' + (bolehRinci ? ' up-baris-klik' : '') + '"' +
              (bolehRinci ? ' onclick="upToggleRincian_(' + i + ')" title="Klik untuk rincian pekerjaan"' : '') + '>' +
              '<td><b>' + upEsc_(o.nama || "-") + '</b>' +
                (o.terdaftar ? '' : ' <span class="up-tag">belum terdaftar</span>') +
                (o.adaProsesTanpaTarif
                  ? ' <span class="up-tag up-tag-warn">' + o.pcsTanpaTarif +
                    ' pcs tanpa tarif</span>' : '') +
                // < 900 px kolom Pekerjaan tidak digambar (lihat CSS): yang tersisa PANAH kecil penanda barisnya bisa dibuka. Teks
                // "N jenis" di sini memperlebar sel nama dan memakan margin kolom angka (jalan117: 13,7 -> 7,7 px di <= 620 px).
                (bolehRinci ? ' <span class="up-o-jenis-sempit" aria-hidden="true">&#9662;</span>' : '') +
              '</td>' +
              // v451: "N jenis pekerjaan - klik untuk rincian" pindah dari baris kedua sel nama ke kolom sendiri
              // (baris 63 -> satu baris); panah kecil = bisa dibuka.
              '<td class="num up-o-jenis">' + (bolehRinci ? o.rincian.length + ' jenis <span class="up-o-panah" aria-hidden="true">&#9662;</span>' : '') + '</td>' +
              '<td class="num">' + (o.totalPcs || 0).toLocaleString("id-ID") + '</td>' +
              '<td class="num"><b>' + upRp_(o.totalUpah) + '</b></td>' +
              (lingkupPenuh
                ? '<td class="up-rek">' + upEsc_(o.noRekening || "-") + '</td>'
                : '<td>' + (lok || "-") + '</td>') +
            '</tr>' +
            (bolehRinci
              ? '<tr class="hidden up-rinci" id="up-rinci-' + i + '"><td colspan="5">' +
                  '<table class="up-tabel-rinci"><tbody>' +
                  o.rincian.map(function (x) {
                    return '<tr>' +
                      '<td>' + [x.divisi, x.proses].filter(String).map(upEsc_).join(" &#183; ") +   // v308 (KF-6): escape per bagian, entity titik tengah tidak ikut ter-escape
                        '<div class="up-sub">' +
                        upEsc_([x.brand, x.artikel, x.style].filter(String).join(" / ")) +
                        '</div></td>' +
                      '<td class="num">' + (x.pcs || 0).toLocaleString("id-ID") + '</td>' +
                      '<td class="num">' + (x.adaTarif ? upRp_(x.tarif)
                        : '<span class="up-tag up-tag-warn">tarif kosong</span>') + '</td>' +
                      '<td class="num"><b>' + upRp_(x.subtotal) + '</b></td>' +
                    '</tr>';
                  }).join("") +
                  '</tbody></table>' +
                '</td></tr>'
              : '');
        }).join("") +
        '</tbody></table></div>'
      : '<p class="up-info">' + (q ? 'Tidak ada operator yang cocok dengan pencarian.'
          : 'Tidak ada output pada periode ini.') + '</p>');

  document.getElementById("up-hasil").innerHTML = '<div class="up-kartu">' + html + '</div>';
}

function upCari_() { if (window.UP_DATA) upRender_(); }

window.addEventListener("load", function () {
  const sesi = upBacaSesi_();
  if (sesi) { UP_ID_TOKEN = sesi; upMulai(); return; }
  if (typeof google === "undefined" || !google.accounts) { upShow("up-login-box"); return; }
  google.accounts.id.initialize({ client_id: UP_OAUTH_CLIENT_ID, callback: upHandleGoogleLogin });
  const t = document.getElementById("up-google-btn");
  if (t) google.accounts.id.renderButton(t, { theme: "outline", size: "large", width: 260 });
  upShow("up-login-box");
});


/* ============================================================================
 * v451 (Femri 29 Nov 2026: "halaman upah ini cukup panjang, bisakah ditata ulang seperti halaman kas?")
 * TAB HALAMAN UPAH: Gajian HCM | Slip gaji | Upah borongan -- urut menurut seberapa sering dipakai, bukan urutan dibangun.
 * Terukur sebelum (uji/ukur-panjang-upah.py, data seukuran data hidup, 1440x1050): halaman 13.891 px = 13,2 layar; kartu Gajian HCM
 * (pekerjaan bulanan) mulai di layar ke-13 DAN baru muncul sesudah hitungan upah borongan selesai (belasan detik tiap halaman dibuka).
 * Bahasa visual & mesin = tab halaman Kas (v448): satu kartu melekat di bawah header 68 px, tab diingat (localStorage) + alamat (#).
 * Tab ditentukan PERAN: lingkup penuh (owner/finance) = tiga tab; selain itu hanya Upah borongan dan deret tab disembunyikan --
 * persis halaman lama. Lingkup diketahui dari peran tersimpan satpam (rjdPeranBaca_) sebelum server menjawab; server tetap penegaknya.
 * Isi tab dimuat MALAS saat pertama dibuka: hitungan upah tidak lagi jalan tiap halaman dibuka.
 * ========================================================================== */
/* 24 Des 2026 (pilihan Femri, opsi B): empat tab. Komponen gaji bukan tab lagi, ia satu langkah di tab Gajian (lihat LANGKAH GAJIAN), dan
   Simulasi gaji v3 pindah ke sini dari Laporan SPT. Satu pemilih periode di ujung kartu tab mengatur keempatnya (lihat PERIODE GAJI). */
/* 29 Des 2026: tab kelima, Perkiraan (lihat PERKIRAAN GAJI di ujung berkas). */
const UP_TAB_DAFTAR = [["gajian", "Gajian"], ["slip", "Slip gaji"], ["upah", "Upah borongan"], ["kira", "Perkiraan"], ["v3", "Simulasi v3"], ["skema", "Skema baru"]];   // Skema baru: 31 Des 2026, lihat SKEMA GAJI BARU di ujung berkas
const UP_TAB_PENDEK = { slip: "Slip", upah: "Borongan", kira: "Kira", v3: "v3", skema: "Baru" };   // layar sempit: nama pendek, supaya deret tab dan tombol periode muat
const UP_TAB_ALIAS = { komponen: "gajian" };   // tautan #komponen, hasil Cari, dan ingatan perangkat dari sebelum 24 Des 2026 tetap mendarat
const UP_TAB_SIMPAN = "up-tab";
let UP_TAB = null, UP_UPAH_DIMINTA = "", UP_GJ_BASI = false;   // UP_UPAH_DIMINTA: rentang "dari|sampai" hitungan upah terakhir

function upPenuh_() {
  if (window.UP_DATA && window.UP_DATA.lingkup) return window.UP_DATA.lingkup.penuh !== false;
  const p = typeof rjdPeranBaca_ === "function" ? rjdPeranBaca_() : null;
  // Ingatan peran browser berumur 60 menit. Halaman yang dibiarkan terbuka lebih lama memakai penanda yang dipasang saat halaman ini dimuat:
  // dulu sesudah sejam klik tab Slip gaji / Komponen gaji diabaikan tanpa kabar (terukur 12 Des 2026). Server tetap penegaknya.
  const peran = p ? p.peran : (document.body.getAttribute("data-peran") || "");
  return peran === "full" || peran === "finance";
}
function upTabAda_(t) { return UP_TAB_DAFTAR.some(function (x) { return x[0] === t; }); }
function upTabBoleh_(t) { return t === "upah" || (upTabAda_(t) && upPenuh_()); }
/** Tab dari alamat (#...): nama tab atau aliasnya apa adanya; pemanggil yang menerjemahkan alias. */
function upTabDariAlamat_() {
  const h = String((typeof location !== "undefined" && location.hash) || "").replace(/^#/, "");
  return upTabAda_(h) || UP_TAB_ALIAS[h] ? h : null;
}
function upTabAwal_() {
  const a = upTabDariAlamat_();
  if (a && upTabBoleh_(UP_TAB_ALIAS[a] || a)) { if (a === "komponen") upLkMinta_("komponen"); return UP_TAB_ALIAS[a] || a; }
  try { let s = localStorage.getItem(UP_TAB_SIMPAN); s = UP_TAB_ALIAS[s] || s; if (s && upTabBoleh_(s)) return s; } catch (e) { /* penyimpanan diblokir */ }
  return upPenuh_() ? "gajian" : "upah";
}
function upTabPasang_() {
  const isi = document.getElementById("up-isi"); if (!isi) return null;
  let bilah = document.getElementById("up-tabbilah");
  if (!bilah) {
    const jangkar = document.createElement("div"); jangkar.id = "up-tabjangkar";   // posisi ALAMI bilah (bilahnya sendiri melekat)
    bilah = document.createElement("div"); bilah.id = "up-tabbilah"; bilah.className = "up-tabbilah rjd-tabkartu";   // rupa: simpro-global.css (v509)
    bilah.innerHTML = '<div class="up-tabs rjd-tabkartu-deret" id="up-tabs" role="tablist" aria-label="Bagian halaman upah"></div>';
    isi.insertBefore(bilah, isi.firstChild); isi.insertBefore(jangkar, bilah);
    if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("hashchange", function () { const t = upTabDariAlamat_(); if (t && t !== UP_TAB) upPilihTab(t); });
  }
  return bilah;
}
/** Judul halaman ada di template ("Upah Borongan."): untuk lingkup penuh ia menaungi empat pekerjaan, jadi teksnya diganti dari sini. */
function upJudul_(bertab) {
  const h = document.querySelector("header.hero h1"), p = document.querySelector("header.hero .lead");
  if (!h || !p) return;
  if (!h.dataset.asli) { h.dataset.asli = h.innerHTML; p.dataset.asli = p.innerHTML; }
  h.innerHTML = bertab ? "Upah <em>&amp; Gaji</em>." : h.dataset.asli;
  p.innerHTML = bertab ? "Gajian dari HCM langkah demi langkah, slip gaji, upah borongan, perkiraan gaji, simulasi gaji v3, dan usulan skema baru." : p.dataset.asli;
}
function upTerapkanTab_() {
  const bilah = upTabPasang_(); if (!bilah) return;
  const boleh = UP_TAB_DAFTAR.filter(function (t) { return upTabBoleh_(t[0]); });
  if (!boleh.some(function (t) { return t[0] === UP_TAB; })) UP_TAB = boleh.length > 1 ? "gajian" : "upah";
  const deret = document.getElementById("up-tabs"), kunci = boleh.map(function (t) { return t[0]; }).join(",") + "|" + UP_TAB;
  if (deret.dataset.kunci !== kunci) {
    deret.innerHTML = boleh.map(function (t) {
      const aktif = t[0] === UP_TAB;
      return '<button type="button" role="tab" class="up-tab' + (aktif ? ' active' : '') + '" data-tab="' + t[0] + '" data-pendek="' + upEsc_(UP_TAB_PENDEK[t[0]] || t[1]) + '" aria-label="' + upEsc_(t[1]) + '" aria-selected="' + aktif + '" onclick="upPilihTab(\'' + t[0] + '\')"><span>' + upEsc_(t[1]) + '</span></button>';
    }).join("");
    deret.dataset.kunci = kunci;
  }
  const penuh = boleh.length > 1;
  bilah.classList.toggle("hidden", !penuh);
  if (penuh) upPeriodePasang_(bilah);
  if (typeof rjdTabKartuGeser_ === "function") rjdTabKartuGeser_(deret);   // layar sempit: tab aktif dibawa ke tengah deret (v509)
  const peta = { gajian: [penuh ? upGjWadah_() : document.getElementById("up-gajian")], slip: [penuh ? upSlipWadah_() : document.getElementById("up-slip")],
    v3: [penuh ? upGvWadah_() : document.getElementById("up-v3")], kira: [penuh ? upPgWadah_() : document.getElementById("up-kira")], skema: [penuh ? upSkWadah_() : document.getElementById("up-skema")], upah: [document.querySelector("#up-isi > .up-alat"), document.getElementById("up-hasil")] };
  Object.keys(peta).forEach(function (t) { peta[t].forEach(function (el) { if (el) el.classList.toggle("up-tab-luar", t !== UP_TAB); }); });
  upAlatUpah_(penuh);
  upJudul_(penuh);
  upPeriodeTampil_();
}
/** Isi tab dimuat saat PERTAMA dibuka, atau saat periodenya bukan lagi yang terakhir dimuat tab itu; selain itu hanya digambar ulang. */
function upTabIsi_(t) {
  // Halaman dibuka langsung di Slip / Borongan: periodenya tebakan. Begitu Gajian dibuka, periode terbaru di HCM (jawaban server) yang berlaku.
  if ((t === "slip" || t === "upah") && !UP_PERIODE && upPenuh_()) { UP_PERIODE = upPeriodeSelesai_(); UP_PERIODE_TEBAK = true; }
  if (t === "gajian" && UP_PERIODE_TEBAK) { UP_PERIODE = UP_GJ ? UP_GJ.periode : ""; UP_PERIODE_TEBAK = false; }
  if (t === "upah") {
    const r = upUpahRentang_();
    if (UP_UPAH_DIMINTA !== r.dari + "|" + r.sampai) { upUpahIsiKotak_(r); upMuat(); }
  }
  else if (t === "slip") {
    const r = upSlipMinta_(), p = UP_SLIP_PERIODE, sama = p && p.dari === r.dari && p.sampai === r.sampai && p.periodeHCM === r.periodeHCM;
    if (!sama || (!UP_SLIP && !UP_SLIP_STATUS)) upSlipMuat(); else upSlipRender_();
  }
  else if (t === "v3") upGvIsi_();
  else if (t === "kira") upPgIsi_();
  else if (t === "skema") upSkIsi_();
  else if (t === "gajian") {
    const p = UP_PERIODE, kini = UP_GJ_STATUS ? UP_GJ_TUJU : (UP_GJ ? UP_GJ.periode : null);
    if (kini === null || (p && kini !== p)) upGjMuat(p);
    else if (UP_GJ && UP_GJ_BASI && !UP_GJ_STATUS) { UP_GJ_BASI = false; upGjMuat(UP_GJ.periode); }   // slip berubah lewat tab Slip sejak terakhir dimuat
    else upGjRender_();
  }
  upPeriodeTampil_();
}
function upTabMulai_() { UP_TAB = upTabAwal_(); upTerapkanTab_(); upTabIsi_(UP_TAB); upMasuk_(UP_TAB); }
/* v493 -- ANIMASI MASUK seluruh isi tab (perintah Femri 8 Des 2026; aturan & alasannya di simpro-global.css blok v493).
 * Dipanggil HANYA saat halaman / tab dibuka dan saat data tab itu selesai dimuat -- TIDAK dari fungsi render: kartu tiap tab digambar
 * ulang tiap aksi (ketik cari, saring, pilih akun, pesan kirim), dan animasi di sana = kedip tiap klik.
 * hanyaIsi (tab upah): data selesai dimuat -> bilah periode di atasnya tidak ikut masuk lagi. Data yang datang untuk tab yang sedang
 * TIDAK dibuka dilewati: isinya tersembunyi, dan tab itu beranimasi sendiri saat dibuka.
 * "komponen" = isi langkah Tetapkan komponen saja (di dalam tab Gajian): langkah lain tidak ikut masuk lagi saat hitungannya selesai. */
const UP_MASUK_PETA = { kartu: ".up-kotak", blok: ".up-alat, .up-kartu, .up-maju, .up-lk",
  baris: "table.up-tabel > tbody > tr:not(.up-rinci):not(.up-s-rinci), table.up-gj-kbt > tbody > tr" };
function upMasuk_(t, hanyaIsi) {
  if (typeof rjdMasuk_ !== "function" || (UP_TAB_ALIAS[t] || t) !== UP_TAB) return;
  const w = t === "upah" ? [hanyaIsi ? null : document.querySelector("#up-isi > .up-alat"), document.getElementById("up-hasil")]
    : [t === "slip" ? upSlipWadah_() : t === "gajian" ? upGjWadah_() : t === "v3" ? upGvWadah_() : t === "kira" ? upPgWadah_() : t === "skema" ? upSkWadah_() : document.getElementById("up-komponen")];
  w.forEach(function (el) { if (el) rjdMasuk_(el, UP_MASUK_PETA); });
}
/** Pindah tab. opsi.tanpaGulir: pemanggil menggulir sendiri. "komponen" = tab Gajian dengan langkah Tetapkan komponen terbuka dan dimuat. */
function upPilihTab(t, opsi) {
  const langkah = UP_TAB_ALIAS[t] ? t : ""; t = UP_TAB_ALIAS[t] || t;
  if (!upTabBoleh_(t)) return;
  const ganti = t !== UP_TAB; UP_TAB = t;
  try { localStorage.setItem(UP_TAB_SIMPAN, t); } catch (e) { /* penyimpanan diblokir: tab tidak diingat, halaman tetap jalan */ }
  try { if (history.replaceState) history.replaceState(null, "", "#" + t); } catch (e) { /* file:// atau sandbox */ }
  if (langkah) upLkMinta_(langkah);
  upTerapkanTab_();
  upTabIsi_(t);
  if (ganti) upMasuk_(t);
  if (!ganti || (opsi && opsi.tanpaGulir)) return;
  upKeAwalIsi_();
}
/** Halaman sudah digulir jauh (ujung tabel slip): tab atau periode baru dibaca dari atas isinya, bukan dari posisi gulir yang lama. */
function upKeAwalIsi_() {
  const jangkar = document.getElementById("up-tabjangkar"), kepala = document.querySelector(".db-header");
  if (!jangkar || typeof window.scrollTo !== "function") return;
  const y = jangkar.getBoundingClientRect().top + (window.scrollY || 0) - (kepala ? kepala.offsetHeight : 0);
  if ((window.scrollY || 0) > y) window.scrollTo(0, Math.max(0, y));
}
/** Sesudah getUpahBorongan menjawab: lingkup pasti. Bukan lingkup penuh -> isi tab lain dikosongkan, dan jawabannya yang masih di jalan dibuang. */
function upTabSesudahUpah_(d) {
  if (d && d.lingkup && d.lingkup.penuh === false) {
    ["up-slip", "up-gajian", "up-v3", "up-kira", "up-skema"].forEach(function (id) { const el = document.getElementById(id); if (el) el.innerHTML = ""; });
    UP_SLIP = null; UP_SLIP_STATUS = ""; UP_GJ = null; UP_GJ_STATUS = ""; UP_KG = null; UP_KG_STATUS = ""; UP_KG_TUNGGU = false; UP_LK = { kunci: "", buka: {} };
    UP_GV.data = null; UP_GV.memuat = false; UP_GV.galat = "";
    UP_PG.data = null; UP_PG.memuat = false; UP_PG.galat = ""; UP_PG.buka = {};
    UP_SK = { data: null, periode: "", ingin: "", sub: "ringkasan", memuat: false, minta: UP_SK.minta + 1, galat: "", buka: {}, cari: "", ketik: {}, isi: {}, simpan: false, pesan: null };
    UP_SLIP_URUT++; UP_GJ_URUT++; UP_KG_URUT++; UP_GV.minta++; UP_PG.minta++; UP_RG = { ada: {}, janji: {}, gagal: {}, terbaru: "" };
  }
  upTerapkanTab_();
}

/* ============================================================================
 * PERIODE GAJI -- satu pemilih untuk semua tab, di ujung kartu tab (Femri 24 Des 2026, opsi B). Sebelumnya tiap tab punya pemilihnya
 * sendiri: periode HCM di Gajian dan Komponen, kotak tanggal di Slip dan Borongan, pilihan ketiga di Simulasi. Orang yang memeriksa satu
 * periode harus menyetelnya empat kali, dan dua tab bisa diam-diam menampilkan periode berbeda.
 *   UP_PERIODE = "2026 12" (penulisan HCM). Kosong = belum ada pilihan; Gajian lalu menerima periode terbaru menurut server.
 *   Rentangnya = tanggal di baris HCM kalau periode itu sedang terbuka di Gajian, kalau tidak 26 bulan sebelumnya sampai tanggal 25.
 *   Slip dan Borongan masih bisa memakai "Rentang lain" (UP_SLIP_RENTANG / UP_UPAH_RENTANG); tombolnya lalu menyebut rentang itu, dan
 *   memilih periode mana pun membatalkannya. Tombol mati selama satu aksi tulis sedang dikirim.
 * Rupa = tombol bulan halaman Kas. Kepala line tidak punya deret tab maupun pemilih ini: ia tetap memakai Dari / Sampai.
 * ========================================================================== */
let UP_PERIODE = "", UP_PERIODE_TEBAK = false, UP_PERIODE_ADA = [], UP_UPAH_RENTANG = null, UP_UPAH_LAIN = false;
function upIso_(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
/** "2026 12" -> "Des 2026"; akhiran yang dikenal HCM ("2026 11B") ikut ditulis. Yang tidak terbaca ditulis apa adanya. */
function upNamaPeriode_(p) {
  const m = /^(\d{4}) (0[1-9]|1[0-2])(.*)$/.exec(String(p || ""));
  return m ? UP_BULAN_PENDEK[Number(m[2]) - 1] + " " + m[1] + (m[3] ? " " + m[3].trim() : "") : String(p || "");
}
function upPeriodeBulan_(th, bl) { const d = new Date(th, bl - 1, 1); return d.getFullYear() + " " + String(d.getMonth() + 1).padStart(2, "0"); }
/** Periode terakhir yang SUDAH selesai. Bukan yang berjalan: angka setengah jadi yang tampak final adalah cara termudah salah mentransfer. */
function upPeriodeSelesai_() { const h = new Date(); return upPeriodeBulan_(h.getFullYear(), h.getMonth() + (h.getDate() > 25 ? 1 : 0)); }
function upPeriodeRentang_(p) {
  if (UP_GJ && UP_GJ.periode === p) { const g = upGjRentang_(); if (g) return g; }
  const m = /^(\d{4}) (\d{2})/.exec(String(p || "")); if (!m) return null;
  return { dari: upIso_(new Date(Number(m[1]), Number(m[2]) - 2, 26)), sampai: upIso_(new Date(Number(m[1]), Number(m[2]) - 1, 25)) };
}
function upRentangTeks_(r) { return r && r.dari && r.sampai ? upTglPendek_(r.dari) + " – " + upTglPendek_(r.sampai) : ""; }
function upSibuk_() { return UP_GJ_SIBUK || UP_SLIP_SIBUK || UP_KG_SIBUK || (UP_TAB === "v3" && UP_GV.hitung) || UP_SK.simpan; }
/** Yang sedang TAMPIL di tab yang terbuka: { periode, rentang, lain }. Simulasi bisa menampilkan periode lain dari yang dipilih (periode itu
 *  tidak punya simulasi), dan tombolnya harus menyebut yang di layar. */
function upPeriodeTampilan_() {
  const lain = UP_TAB === "slip" ? UP_SLIP_RENTANG : UP_TAB === "upah" ? UP_UPAH_RENTANG : null;
  if (lain) return { periode: "", rentang: lain, lain: true };
  const p = (UP_TAB === "v3" && UP_GV.data && !UP_GV.memuat && UP_GV.data.periode) || (UP_TAB === "v3" && UP_GV.periode) ||
    (UP_TAB === "kira" && UP_PG.data && !UP_PG.memuat && UP_PG.data.periode) || (UP_TAB === "kira" && UP_PG.periode) ||
    (UP_TAB === "skema" && UP_SK.data && !UP_SK.memuat && UP_SK.data.periode) || (UP_TAB === "skema" && UP_SK.periode) || UP_PERIODE;
  return { periode: p, rentang: upPeriodeRentang_(p), lain: false };
}
function upPeriodeDaftar_() {
  if (UP_TAB === "v3" && UP_GV.data) return (UP_GV.data.daftarPeriode || []).map(function (x) { return { periode: x.periode, ket: x.uji ? "periode uji" : (x.dihitung ? "" : "belum dihitung") }; });
  if (UP_TAB === "kira" && UP_PG.data) return (UP_PG.data.daftarPeriode || []).map(function (x) { return { periode: x.periode, ket: x.berjalan ? "masih berjalan" : "" }; });
  if (UP_TAB === "skema" && UP_SK.data) return (UP_SK.data.daftarPeriode || []).map(function (x) { return { periode: x.periode, ket: x.berjalan ? "masih berjalan" : "" }; });
  let a = UP_PERIODE_ADA.slice();
  if (!a.length) { const h = new Date(); for (let i = 1; i > -6; i--) a.push(upPeriodeBulan_(h.getFullYear(), h.getMonth() + (h.getDate() > 25 ? 1 : 0) + i)); }   // Gajian belum dimuat: yang berjalan + enam sebelumnya
  if (UP_PERIODE && a.indexOf(UP_PERIODE) === -1) a.push(UP_PERIODE);
  return a.sort().reverse().map(function (p) { return { periode: p, ket: "" }; });
}
function upPeriodePasang_(bilah) {
  if (document.getElementById("up-periode")) return;
  const wrap = document.createElement("div"); wrap.className = "up-periode"; wrap.id = "up-periode";
  wrap.innerHTML = '<button type="button" id="up-periode-tombol" aria-expanded="false" aria-controls="up-periode-kartu"><span id="up-periode-nama"></span><small id="up-periode-rentang"></small><span id="up-periode-singkat" aria-hidden="true"></span></button>' +
    '<div class="hidden" id="up-periode-kartu" role="group" aria-label="Pilih periode gaji"></div>';
  bilah.appendChild(wrap);
  const tombol = wrap.firstChild, kartu = wrap.lastChild;
  const buka = function (ya) {
    if (tombol.disabled) ya = false;   // dijaga di sini, bukan di tombolnya: ada peramban yang tetap mengirim klik ke tulisan di dalam tombol mati
    wrap.classList.toggle("buka", ya); kartu.classList.toggle("hidden", !ya); tombol.setAttribute("aria-expanded", String(ya));
    const p = ya && kartu.querySelector('[aria-pressed="true"]');
    if (p) kartu.scrollTop = Math.max(0, p.offsetTop + p.offsetHeight - kartu.clientHeight + 48);
  };
  wrap.addEventListener("click", function (e) {
    const p = e.target.closest("[data-periode]");
    if (tombol.contains(e.target)) buka(!wrap.classList.contains("buka"));
    else if (p) { buka(false); tombol.focus({ preventScroll: true }); upPilihPeriode(p.dataset.periode); }
    else if (e.target === wrap) buka(false);   // alas di luar kartu (.up-periode.buka::after)
  });
  wrap.addEventListener("focusout", function (e) { if (e.relatedTarget && !wrap.contains(e.relatedTarget)) buka(false); });
  wrap.addEventListener("keydown", function (e) { if (e.key === "Escape" && wrap.classList.contains("buka")) { buka(false); tombol.focus({ preventScroll: true }); } });
}
/* ============================================================================
 * RINGKASAN GAJIAN (31 Des 2026, gs >= @593 getRingkasGajian): satu baris yang SAMA di kelima tab untuk periode yang sedang tampil -- orang, bruto,
 * potongan kasbon, dibayar, menurut lembar gaji HCM. Dulu gajian yang sama punya empat angka: Gajian menulis netto, Simulasi v3 bruto, dan Slip
 * menjumlah slip yang lahir sejauh ini; tidak satu pun menyebut dasarnya.
 * Angkanya dihitung server dengan kode yang sama seperti pratinjau impor, jadi begitu Gajian dimuat isinya diganti dari sana (upRgDariImpor_).
 * "Rentang lain" bukan periode gaji: barisnya disembunyikan. Kepala line tidak punya baris ini.
 * ========================================================================== */
let UP_RG = { ada: {}, janji: {}, gagal: {}, terbaru: "" };   // berkunci periode; "" = terbaru menurut server
/** Jawabannya periode yang dibaca ("" = gagal). Permintaan periode yang sama tidak dikirim dua kali. segar: menggantikan yang berasal dari pratinjau impor. */
function upRgMuat_(p, segar) {
  p = String(p || ""); if (UP_RG.janji[p]) return UP_RG.janji[p];
  delete UP_RG.gagal[p];
  const j = UP_RG.janji[p] = upSlipKirim_("getRingkasGajian", p ? { periode: p } : {}).then(function (d) {
    if (typeof d.dibayar !== "number" || !d.periode) throw new Error("jawaban ringkasan gajian tidak lengkap");
    delete UP_RG.janji[p]; if (segar || !UP_RG.ada[d.periode] || !UP_RG.ada[d.periode].impor) UP_RG.ada[d.periode] = d;
    if (!p) UP_RG.terbaru = d.periode;
    // periode terbaru sudah diketahui sebelum pratinjau impor selesai: tombol periode dan kalimat "Memuat gajian" langsung menyebutnya
    if (!p && !UP_PERIODE && UP_GJ_STATUS === "memuat" && !UP_GJ_TUJU) { UP_PERIODE = UP_GJ_TUJU = d.periode; if ((d.periodeAda || []).length) UP_PERIODE_ADA = d.periodeAda.slice(); upGjRender_(); }
    return d.periode;
  }).catch(function () { delete UP_RG.janji[p]; UP_RG.gagal[p] = true; return ""; });
  j.then(upPeriodeTampil_);
  return j;
}
function upRgDariImpor_(im) {
  const R = im.ringkas || {}; if (typeof R.bruto !== "number" || typeof R.netto !== "number") return;
  const n = function (v) { return Number(v) || 0; };
  UP_RG.ada[im.periode] = { periode: im.periode, impor: true, orang: R.orang === undefined ? n(R.baru) + n(R.sudah) + n(R.berubah) : R.orang, bruto: R.bruto, potongan: n(R.potongan), dibayar: R.netto, baris: n(R.baris), nol: n(R.nol) };
}
function upRgUlang() { const p = upPeriodeTampilan_().periode || ""; delete UP_RG.gagal[p]; upPeriodeTampil_(); }
/** Dipanggil dari upPeriodeTampil_, yang dijalankan tiap render: ditulis ulang hanya kalau isinya berubah. */
function upRgTampil_() {
  const bilah = document.getElementById("up-tabbilah"); if (!bilah || !bilah.parentNode) return;
  let el = document.getElementById("up-rg");
  if (!el) { el = document.createElement("div"); el.id = "up-rg"; el.className = "up-rg hidden"; bilah.parentNode.insertBefore(el, bilah.nextSibling); }
  const t = upPeriodeTampilan_(), p = t.periode || UP_RG.terbaru || "", tampil = upPenuh_() && !t.lain && !bilah.classList.contains("hidden");
  el.classList.toggle("hidden", !tampil); if (!tampil) return;
  const d = UP_RG.ada[p]; if (!d && !UP_RG.gagal[p] && !UP_RG.janji[p]) upRgMuat_(p);
  const nama = p ? "Gajian " + upEsc_(upNamaPeriode_(p)) : "Gajian", butir = function (k, l, v) { return '<span class="up-rg-butir' + (k === "dibayar" ? ' up-rg-utama' : '') + '" data-rg="' + k + '">' + l + ' <b>' + v + '</b></span>'; };
  const isi = !d ? '<b class="up-rg-nama">' + nama + '</b><span class="up-rg-ket">' + (UP_RG.gagal[p] ? 'Jumlahnya belum bisa dimuat. <button type="button" class="up-btn up-btn-kecil up-btn-putih" onclick="upRgUlang()">Coba lagi</button>' : 'Membaca jumlahnya di lembar gaji HCM...') + '</span>'
    : !Number(d.orang) ? '<b class="up-rg-nama">' + nama + '</b><span class="up-rg-ket">' + (Number(d.baris) ? upEsc_(d.baris) + ' baris di lembar gaji HCM, semuanya masih nol' : 'Belum ada di lembar gaji HCM') + '</span>'
    : '<b class="up-rg-nama">' + nama + '</b>' + butir("orang", "", Number(d.orang).toLocaleString("id-ID") + " orang") + butir("bruto", "Bruto", upRp_(d.bruto)) + butir("potongan", "Potongan kasbon", upRp_(d.potongan)) + butir("dibayar", "Dibayar", upRp_(d.dibayar)) +
      '<span class="up-rg-ket">menurut lembar gaji HCM</span>';
  if (el.dataset.isi !== isi) { el.dataset.isi = isi; el.innerHTML = isi; }
}
/** Tombol dan isi kartunya ditulis menurut tab yang terbuka. Murah dan aman dipanggil dari tiap render: ditulis ulang hanya kalau berubah. */
function upPeriodeTampil_() {
  const tombol = document.getElementById("up-periode-tombol"), kartu = document.getElementById("up-periode-kartu"); if (!tombol || !kartu) return;
  upRgTampil_();
  const t = upPeriodeTampilan_(), nama = t.lain ? "Rentang lain" : (upNamaPeriode_(t.periode) || "Periode"), rentang = upRentangTeks_(t.rentang), b = nama.split(" ");
  tombol.disabled = upSibuk_();
  if (tombol.disabled && document.getElementById("up-periode").classList.contains("buka")) { document.getElementById("up-periode").classList.remove("buka"); kartu.classList.add("hidden"); tombol.setAttribute("aria-expanded", "false"); }
  tombol.classList.toggle("lain", t.lain);
  const daftar = upPeriodeDaftar_(), kunci = [nama, rentang, t.periode, daftar.map(function (x) { return x.periode + x.ket; }).join()].join("|");
  if (kartu.dataset.kunci === kunci) return;
  kartu.dataset.kunci = kunci;
  document.getElementById("up-periode-nama").textContent = nama;
  document.getElementById("up-periode-rentang").textContent = rentang;
  document.getElementById("up-periode-singkat").innerHTML = t.lain ? '<b>Tgl</b>lain' : '<b>' + upEsc_(b[0].slice(0, 4)) + '</b>' + upEsc_(b[1] || "");
  tombol.setAttribute("aria-label", "Periode gaji: " + nama + (rentang ? ", " + rentang : ""));
  kartu.innerHTML = daftar.map(function (x) {
    return '<button type="button" data-periode="' + upEsc_(x.periode) + '" aria-pressed="' + (!t.lain && x.periode === t.periode) + '"><b>' + upEsc_(upNamaPeriode_(x.periode)) + '</b><span>' + upEsc_(x.ket || upRentangTeks_(upPeriodeRentang_(x.periode))) + '</span></button>';
  }).join("");
}
function upPilihPeriode(p) {
  p = String(p || ""); if (!p || upSibuk_()) return;
  // Periode yang hanya dikenal simulasi (mis. 2027 02) tidak menyeret tab lain ke periode yang belum ada di HCM.
  if (UP_TAB === "v3" && UP_PERIODE_ADA.length && UP_PERIODE_ADA.indexOf(p) === -1) { upGvMuat(p, UP_PERIODE); upPeriodeTampil_(); return; }
  // Begitu juga perkiraan: periode yang belum ada di HCM (justru itu gunanya) tidak dibawa ke Gajian dan Slip.
  if (UP_TAB === "kira" && UP_PERIODE_ADA.length && UP_PERIODE_ADA.indexOf(p) === -1) { upPgMuat(p, UP_PERIODE); upPeriodeTampil_(); return; }
  if (UP_TAB === "skema" && UP_PERIODE_ADA.length && UP_PERIODE_ADA.indexOf(p) === -1) { upSkMuat(p, UP_PERIODE); upPeriodeTampil_(); return; }
  if (p !== UP_PERIODE) { UP_GJ_PESAN = null; UP_SLIP_PESAN = null; UP_KG_PESAN = null; UP_SLIP_BUKA = ""; UP_SLIP_GRUP = {}; }
  UP_PERIODE = p; UP_PERIODE_TEBAK = false; UP_SLIP_RENTANG = null; UP_UPAH_RENTANG = null; UP_UPAH_LAIN = false;
  // komponen gaji periode lain dilepas, juga yang masih dihitung: angkanya tidak boleh tampil di bawah nama periode ini
  if ((UP_KG && UP_KG.periode !== p) || (UP_KG_STATUS && UP_KG_DIMINTA !== p)) {
    UP_KG_TUNGGU = UP_TAB === "gajian" && !!UP_LK.buka.komponen;   // langkahnya sedang dilihat: periode baru langsung dihitung
    UP_KG_URUT++; UP_KG = null; UP_KG_STATUS = ""; UP_KG_BASI = false;
  }
  upTerapkanTab_(); upTabIsi_(UP_TAB); upKgRender_(); upKeAwalIsi_();
}
/** Rentang hitungan upah borongan: lingkup penuh = periode gaji atau "Rentang lain"; kepala line = dua kotak tanggalnya sendiri. */
function upUpahRentang_() {
  if (upPenuh_()) { const r = UP_UPAH_RENTANG || upPeriodeRentang_(UP_PERIODE || upPeriodeSelesai_()); if (r) return r; }
  return { dari: (document.getElementById("up-dari") || {}).value || "", sampai: (document.getElementById("up-sampai") || {}).value || "" };
}
function upUpahIsiKotak_(r) {
  const a = document.getElementById("up-dari"), b = document.getElementById("up-sampai");
  if (a) a.value = r.dari; if (b) b.value = r.sampai;
}
/** Bilah alat tab Borongan: Dari / Sampai dilipat di balik tombol "Rentang lain" (hanya lingkup penuh; markupnya milik template). */
function upAlatUpah_(penuh) {
  const alat = document.querySelector("#up-isi > .up-alat"); if (!alat) return;
  let t = document.getElementById("up-upah-lain");
  if (!t && penuh) {
    t = document.createElement("button"); t.type = "button"; t.id = "up-upah-lain"; t.className = "up-btn up-btn-putih"; t.textContent = "Rentang lain";
    t.addEventListener("click", function () { UP_UPAH_LAIN = !(UP_UPAH_LAIN || UP_UPAH_RENTANG); if (!UP_UPAH_LAIN && UP_UPAH_RENTANG) upPilihPeriode(UP_PERIODE); else upAlatUpah_(upPenuh_()); });
    alat.insertBefore(t, alat.querySelector("button"));
  }
  const buka = UP_UPAH_LAIN || !!UP_UPAH_RENTANG;
  if (t) { t.classList.toggle("hidden", !penuh); t.setAttribute("aria-expanded", String(buka)); t.textContent = UP_UPAH_RENTANG ? "Kembali ke periode" : "Rentang lain"; }
  alat.classList.toggle("up-alat-ringkas", penuh && !buka);
  const hitung = alat.querySelector("button:not(#up-upah-lain)"); if (hitung) hitung.textContent = penuh && !buka ? "Hitung ulang" : "Hitung";   // periode dihitung sendiri saat dibuka
}


/* ============================================================================
 * ROADMAP-ERP Tahap 5 sub-rilis C (v385, butuh gs >= @420) -- KARTU SLIP GAJI di bawah hasil upah.
 * Hanya untuk lingkup PENUH (owner/finance): kepala line melihat upah lokasinya, bukan slip (server juga menolak lewat
 * area "penggajian"). Alur: Muat slip (getPenggajian, malas) -> Buat draf periode ini (buatDrafSlip) -> Ubah per baris Draf
 * (ubahSlipDraf: tunjangan/THR/potongan) -> centang Draf, pilih akun & tanggal, Bayar (bayarSlip; kunci kiriman terikat
 * ISIAN lewat rjdKunciIsian_, tombol dikunci selama sibuk) -> Batal (batalkanSlip, alasan wajib). Slip lama tidak dihitung
 * ulang: yang tampil apa adanya dari SD Slip Gaji. Periode berganti = slip lama dibuang (jawaban periode lain bukan jawaban).
 * Jawaban getPenggajian yang disusul dibuang (UP_SLIP_URUT). Semua teks lewat upEsc_, ID di handler lewat rjdAttrJs_.
 * ========================================================================== */
let UP_SLIP = null, UP_SLIP_URUT = 0, UP_SLIP_STATUS = "", UP_SLIP_PESAN = null, UP_SLIP_SIBUK = false, UP_SLIP_PERIODE = null;
/* Jawaban kiriman untuk kartu melayang (rjdKartu_, simpro-global.js): true = tersimpan, teks = sebab gagal yang tampil di kartu. */
const UP_MASIH_PROSES = "Yang tadi masih diproses, tunggu sebentar.";

function upSlipWadah_() {
  let el = document.getElementById("up-slip");
  if (el) return el;
  const j = document.getElementById("up-hasil"); if (!j || !j.parentNode) return null;
  el = document.createElement("div"); el.id = "up-slip";
  j.parentNode.insertBefore(el, j.nextSibling);
  return el;
}
/* Rentang tab Slip = periode gaji di kartu tab; UP_SLIP_RENTANG hanya terisi lewat "Rentang lain" (slip draf borongan yang rentangnya
   bukan periode gaji). Sampai v450 tab ini membaca kotak tanggal hitungan upah, v451 sampai v567 rentangnya sendiri. */
let UP_SLIP_RENTANG = null, UP_SLIP_SARING = "aktif", UP_SLIP_CARI = "", UP_SLIP_BUKA = "", UP_SLIP_GRUP = {};
function upGjRentang_() {
  const b = ((UP_GJ && UP_GJ.impor && UP_GJ.impor.baris) || []).filter(function (o) { return /^\d{4}-\d{2}-\d{2}$/.test(String(o.mulai || "")) && /^\d{4}-\d{2}-\d{2}$/.test(String(o.sampai || "")); });
  if (!b.length) return null;
  return { dari: b.map(function (o) { return o.mulai; }).sort()[0], sampai: b.map(function (o) { return o.sampai; }).sort().pop() };
}
function upSlipPeriode_() {
  return UP_SLIP_RENTANG || upPeriodeRentang_(UP_PERIODE || upPeriodeSelesai_()) || { dari: "", sampai: "" };
}
/** Yang diminta tab Slip. periodeHCM (gs >= @593): slip dari HCM dipilih menurut periodenya; rentang gaji tiap lokasi berbeda, jadi irisan tanggal
 *  menarik slip November Dlingo (sampai 29 Nov) ke Desember. "Rentang lain" tetap murni tanggal. */
function upSlipMinta_() {
  const r = upSlipPeriode_();
  return UP_SLIP_RENTANG ? { dari: r.dari, sampai: r.sampai } : { dari: r.dari, sampai: r.sampai, periodeHCM: UP_PERIODE || upPeriodeSelesai_() };
}
/** Tombol "Muat slip" di lipatan Rentang lain. Rentang yang persis sama dengan periodenya = kembali ke periode. */
function upSlipGantiRentang() {
  const a = (document.getElementById("up-slip-dari") || {}).value || "", b = (document.getElementById("up-slip-sampai") || {}).value || "";
  if (!a || !b) { upSlipPesan_("Isi tanggal Dari dan Sampai dulu.", true); return; }
  if (a > b) { upSlipPesan_("Tanggal Dari lebih baru daripada Sampai.", true); return; }
  const p = upPeriodeRentang_(UP_PERIODE || upPeriodeSelesai_());
  UP_SLIP_RENTANG = p && p.dari === a && p.sampai === b ? null : { dari: a, sampai: b }; UP_SLIP = null; UP_SLIP_PESAN = null; UP_SLIP_BUKA = ""; UP_SLIP_GRUP = {};
  upSlipMuat();
}
/** Saring, cari, dan buka rincian hanya mengganti TABEL: kotak cari tidak digambar ulang (fokus & kursor bertahan), dan centang slip
 *  yang sudah dipilih untuk dibayar DIPERTAHANKAN -- menggambar ulang seluruh kartu membuang keduanya. */
function upSlipGambarTabel_() {
  const w = document.getElementById("up-slip-tabelwadah"); if (!w || !UP_SLIP) return;
  const centang = {}; Array.prototype.forEach.call(w.querySelectorAll("input.up-slip-pilih:checked"), function (c) { centang[c.value] = true; });
  w.innerHTML = upSlipTabel_();
  Array.prototype.forEach.call(w.querySelectorAll("input.up-slip-pilih"), function (c) { if (centang[c.value]) c.checked = true; });
}
function upSlipSaring(k) {
  UP_SLIP_SARING = k; UP_SLIP_BUKA = "";
  Array.prototype.forEach.call(document.querySelectorAll("#up-slip-saring .up-chip"), function (b) { const a = b.dataset.saring === k; b.classList.toggle("active", a); b.setAttribute("aria-pressed", String(a)); });
  upSlipGambarTabel_();
}
function upSlipCari_(v) { UP_SLIP_CARI = String(v || ""); UP_SLIP_BUKA = ""; upSlipGambarTabel_(); }
/** Klik baris = buka/tutup rincian. (Sampai 15 Des 2026 klik diabaikan selama satu baris diubah di tabel, karena menggambar ulang membuang
 *  isiannya. Sekarang Ubah membuka kartu melayang di luar tabel, jadi penjaganya ikut dihapus.) */
function upSlipBuka(id) {
  UP_SLIP_BUKA = UP_SLIP_BUKA === id ? "" : id;
  upSlipGambarTabel_();
}
/** Klik kepala bagian = buka / tutup barisnya; "" = buka semua, null = tutup semua. */
function upSlipGrup(b) {
  if (b === "" || b === null) { UP_SLIP_GRUP = {}; if (b === "") ((UP_SLIP && UP_SLIP.slip) || []).forEach(function (s) { UP_SLIP_GRUP[String(s.Bagian || "-")] = true; }); }
  else UP_SLIP_GRUP[b] = !UP_SLIP_GRUP[b];
  upSlipGambarTabel_();
}
const UP_BULAN_PENDEK = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
function upTglPendek_(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "")); if (!m) return String(iso || "");
  return Number(m[3]) + " " + UP_BULAN_PENDEK[Number(m[2]) - 1] + (m[1] === String(new Date().getFullYear()) ? "" : " " + m[1]);
}
function upSlipKirim_(action, payload) {
  return fetch(UP_API_URL, { method: "POST", body: JSON.stringify({ idToken: UP_ID_TOKEN, action: action, payload: payload || {} }) })
    .then(function (r) { return r.text(); })
    .then(function (teks) {
      let d; try { d = JSON.parse(teks); } catch (e) { throw new Error("jawaban server tidak terbaca: " + String(teks).replace(/<[^>]*>/g, " ").trim().slice(0, 80)); }
      // v443: penolakan server DITANDAI (.server) -- hanya ini, bukan jaringan putus / jawaban tak terbaca, yang boleh melepas
      // kunci kiriman di upSlipAksi_ / upGjAksi_ (pola crKirim_).
      if (!d || !d.success) { const g = new Error((d && d.error) || "Permintaan ditolak server."); g.server = true; throw g; }
      return d;
    });
}
/** v443: kunci kiriman (rjdKunciIsian_) dilepas begitu server MENJAWAB -- berhasil, atau ditolak (e.server) -- dan ditahan kalau
 *  jawabannya tidak sampai / tidak terbaca. Pola gelaran/surat jalan (P18-A). */
function upKunciLepas_(kunci, e) { if (kunci && (!e || e.server) && typeof rjdKunciLepas_ === "function") rjdKunciLepas_(kunci); }
function upSlipPesanGagal_(e) {
  const m = String(e && e.message || e);
  return /Failed to fetch|NetworkError|jaringan/i.test(m) ? "Slip gaji tidak sampai ke server -- sambungan terputus di tengah jalan. Coba lagi." : m;
}
function upSlipMuat() {
  const per = upSlipMinta_(); if (!per.dari || !per.sampai) return;
  const urut = ++UP_SLIP_URUT;
  UP_SLIP_PERIODE = per; UP_SLIP_STATUS = "memuat"; upSlipRender_();
  upSlipKirim_("getPenggajian", per)
    .then(function (d) { if (urut !== UP_SLIP_URUT) return; UP_SLIP = d; UP_SLIP_STATUS = ""; upSlipRender_(); upMasuk_("slip"); })
    .catch(function (e) { if (urut !== UP_SLIP_URUT) return; UP_SLIP_STATUS = upSlipPesanGagal_(e); upSlipRender_(); });
}
function upSlipPesan_(teks, galat) {
  UP_SLIP_PESAN = teks ? { teks: teks, galat: !!galat } : null;
  const el = document.getElementById("up-slip-pesan");
  if (el) { el.textContent = teks || ""; el.className = "up-slip-pesan" + (galat ? " up-galat" : (teks ? " up-slip-ok" : "")); }
}
/** Satu jalur untuk semua aksi tulis: dikunci selama sibuk, sukses -> pesan + muat ulang, gagal -> pesan server apa adanya.
 *  `kunci` (opsional, v443): nama kunci rjdKunciIsian_ form itu -- lihat upKunciLepas_. Jawabannya untuk kartu melayang: true / sebab gagal. */
function upSlipAksi_(action, payload, sesudah, kunci) {
  if (UP_SLIP_SIBUK) return Promise.resolve(UP_MASIH_PROSES);
  UP_SLIP_SIBUK = true; upSlipPesan_("Mengirim...", false); upSlipRender_();
  return upSlipKirim_(action, payload)
    .then(function (d) { upKunciLepas_(kunci); UP_SLIP_SIBUK = false; UP_SLIP_PESAN = { teks: sesudah(d), galat: false }; UP_GJ_BASI = true; upSlipMuat(); return true; })   // tab Gajian dimuat ulang saat dibuka lagi
    .catch(function (e) { upKunciLepas_(kunci, e); UP_SLIP_SIBUK = false; upSlipPesan_(upSlipPesanGagal_(e), true); upSlipRender_(); return upSlipPesanGagal_(e); });
}
function upSlipBuatDraf() {
  const per = upSlipPeriode_(); if (!per.dari || !per.sampai) return;
  const isian = { dari: per.dari, sampai: per.sampai };
  // v443 KEPUTUSAN: periode yang sama sesudah BERHASIL = MENJALANKAN LAGI (karyawan baru didaftarkan, slip yang dibatalkan dibuat
  // ulang) -- kunci dilepas begitu server menjawab. Penjaganya struktur di SERVER: buatDrafSlip_ melewati karyawan yang sudah punya
  // slip beririsan (Draf/Dibayar) dan tidak memeriksa idPermintaan sama sekali.
  isian.idPermintaan = typeof rjdKunciIsian_ === "function" ? rjdKunciIsian_("up-slip-draf", isian) : "";
  upSlipAksi_("buatDrafSlip", isian, function (d) {
    return "Draf dibuat: " + d.jumlah + " slip" + ((d.dilewati || []).length ? "; dilewati " + d.dilewati.length + " (" + d.dilewati.slice(0, 5).join(", ") + (d.dilewati.length > 5 ? ", ..." : "") + ")" : "") +
      ((d.belumTerdaftar || []).length ? "; BELUM TERDAFTAR di master (tidak dibuat): " + d.belumTerdaftar.join(", ") : "") +
      ((d.peringatan && d.peringatan.prosesTanpaTarif || []).length ? "; " + d.peringatan.prosesTanpaTarif.length + " proses tanpa tarif (upahnya belum terhitung)" : "") + ".";
  }, "up-slip-draf");
}
function upSlipBayar() {
  const ids = Array.prototype.map.call(document.querySelectorAll("#up-slip-tabel input.up-slip-pilih:checked"), function (c) { return c.value; });
  if (!ids.length) { upSlipPesan_("Centang slip Draf yang mau dibayar dulu.", true); return; }
  const akun = (document.getElementById("up-slip-akun") || {}).value || "", tgl = (document.getElementById("up-slip-tanggal") || {}).value || "";
  if (!akun || !tgl) { upSlipPesan_("Akun kas dan tanggal bayar wajib diisi.", true); return; }
  const isian = { idSlip: ids, akun: akun, tanggal: tgl };
  // v443 KEPUTUSAN: slip yang sama sesudah BERHASIL = TANDA SALAH (membayar slip yang sudah dibayar). Penjaganya SERVER: bayarSlip_
  // membaca status slip DI DALAM lock dan menolak slip Dibayar ("sudah Dibayar <tanggal>") / bukan Draf; kas ber-Ref slip yang sudah
  // ada ditambal, tidak ditulis lagi. Jadi kunci dilepas begitu server menjawab, seperti form lain.
  isian.idPermintaan = typeof rjdKunciIsian_ === "function" ? rjdKunciIsian_("up-slip-bayar", isian) : "";
  upSlipAksi_("bayarSlip", isian, function (d) {
    const ulang = (d.slip || []).filter(function (x) { return x.sudahTercatat; }).length;
    return "Dibayar " + d.jumlahSlip + " slip, " + d.barisKas + " baris kas, netto " + upRp_(d.totalNetto) + (ulang ? " (" + ulang + " slip sudah tercatat sebelumnya, tidak dibayar dua kali)" : "") + ".";
  }, "up-slip-bayar");
}
function upSlipDariId_(id) { return ((UP_SLIP && UP_SLIP.slip) || []).filter(function (s) { return String(s["ID Slip"] || "") === id; })[0] || null; }
function upSlipSiapa_(s, id) { return (s ? '<b>' + upEsc_(s.Nama) + '</b> &#183; ' : '') + upEsc_(id) + (s ? ' &#183; netto ' + upSlipRp_(s.Netto) : ''); }
/** Ubah slip draf (bukan HCM) di kartu melayang (Femri 15 Des 2026). Sampai v521 kotak isiannya muncul di baris tabel (UP_SLIP_EDIT); kolom
 *  Tunjangan, THR, dan Pot. lain dipaksa tampil selama itu, dan klik baris diabaikan. Kotak kosong = 0, seperti dulu. */
function upSlipEdit(id) {
  const s = upSlipDariId_(id); if (!s) return;
  const angka = function (v) { const t = String(v).replace(/[^0-9]/g, ""); return t === "" ? 0 : Number(t); };
  const bruto = (Number(s["Upah Borongan"]) || 0) + (Number(s["Gaji Pokok"]) || 0), sk = ((UP_SLIP.kasbon || {}).saldo || {})[String(s["ID Karyawan"] || "")];
  const rp = function (nama, label, kolom) { return { nama: nama, label: label, jenis: "angka", awal: Number(s[kolom]) || 0, separuh: true, wajib: false }; };
  rjdKartu_({ id: "up-slip-ubah", judul: "Ubah slip draf", siapa: upSlipSiapa_(s, id),
    ket: "Bruto " + upSlipRp_(bruto) + (sk !== undefined ? " &#183; sisa kasbon " + upSlipRp_(sk) : "") + ". Kotak kosong dihitung nol.",
    isian: [rp("tunjangan", "Tunjangan (Rp)", "Tunjangan"), rp("thr", "THR (Rp)", "THR"), rp("potonganKasbon", "Potongan kasbon (Rp)", "Potongan Kasbon"),
      rp("potonganLain", "Potongan lain (Rp)", "Potongan Lain"), { nama: "keteranganPotongan", label: "Keterangan potongan", awal: s["Keterangan Potongan"] || "", maks: 200, wajib: false }],
    tombol: "Simpan", utama: true,
    kirim: function (n) {
      return upSlipAksi_("ubahSlipDraf", { idSlip: id, tunjangan: angka(n.tunjangan), thr: angka(n.thr), potonganKasbon: angka(n.potonganKasbon), potonganLain: angka(n.potonganLain), keteranganPotongan: n.keteranganPotongan },
        function (d) { return "Slip " + d.idSlip + " diubah: netto " + upRp_(d.netto) + "."; });
    } });
}
function upSlipBatal(id) {
  const s = upSlipDariId_(id), dibayar = !!s && String(s.Status || "") === "Dibayar";
  rjdKartu_({ id: "up-slip-batal", judul: "Batalkan slip", siapa: upSlipSiapa_(s, id),
    ket: dibayar ? "Slip ini sudah <b>Dibayar</b>: baris buku kasnya ikut dibalik." : "Slip draf ini tidak dibayar; slipnya tetap tercatat, berstatus Dibatalkan.",
    isian: [{ nama: "alasan", label: "Alasan", min: 5, maks: 300, petunjuk: "mis. salah hitung THR" }], tombol: "Batalkan slip", bahaya: true,
    kirim: function (n) {
      return upSlipAksi_("batalkanSlip", { idSlip: id, alasan: n.alasan }, function (d) { return "Slip " + d.idSlip + " dibatalkan" + ((d.pembalik || []).length ? " -- " + d.pembalik.length + " baris kas dibalik" : "") + "."; });
    } });
}
function upSlipRp_(v) { return upRp_(Number(v) || 0); }
function upSlipSaringCocok_(s) {
  const st = String(s.Status || "");
  if (UP_SLIP_SARING === "aktif") { if (st === "Dibatalkan") return false; }
  else if (UP_SLIP_SARING !== "semua" && st !== UP_SLIP_SARING) return false;
  const q = UP_SLIP_CARI.trim().toLowerCase();
  return !q || String(s.Nama || "").toLowerCase().indexOf(q) !== -1 || String(s["ID Slip"] || "").toLowerCase().indexOf(q) !== -1;
}
/**
 * v451: TABEL SLIP RINGKAS. Dulu 12 kolom tetap (lantai 980 px, menggulir mendatar di kartu 958 px) dengan nama + keterangan
 * terbungkus di kolom sempit: median 103 px per baris, 74 slip = 7.924 px (57% panjang halaman). Sekarang:
 *   - satu baris per slip; keterangan (ID slip, periode, ID gajian, alasan batal, ...) pindah ke RINCIAN yang dibuka dengan klik baris;
 *   - kolom yang seluruhnya nol di daftar yang tampil (Pcs, Tunjangan, THR, Pot. lain -- selalu nol untuk slip HCM) TIDAK digambar,
 *     kecuali ada baris yang sedang diubah (kotak isiannya ada di kolom itu);
 *   - saringan status (bawaan: Aktif = tanpa Dibatalkan) + cari nama.
 * 24 Des 2026: daftar lebih dari 12 slip dikelompokkan per BAGIAN dan terlipat (kepala bagian = jumlah slip + netto). Saat mencari, atau kalau
 * ada kotak centang bayar, daftarnya rata seperti semula: baris yang dicari atau yang harus dicentang tidak boleh tersembunyi di lipatan.
 * Baris terlipat tetap di DOM dan ikut tercetak.
 */
function upSlipTabel_() {
  const d = UP_SLIP, semua = d.slip || [], saldo = (d.kasbon && d.kasbon.saldo) || {};
  if (!semua.length) return '<p class="up-info" id="up-slip-kosong">Belum ada slip pada rentang ini. Slip HCM dibuat lewat <b>Impor</b> di tab Gajian.</p>';
  const tampil = semua.filter(upSlipSaringCocok_);
  if (!tampil.length) return '<p class="up-info" id="up-slip-tanpa-hasil">Tidak ada slip yang cocok dengan saringan ini.</p>';
  const drafBiasa = function (s) { return String(s.Status || "") === "Draf" && String(s.Jenis || "") !== "HCM"; };
  const ada = function (k) { return tampil.some(function (s) { return Number(s[k]) > 0; }); };
  const kol = { pilih: tampil.some(drafBiasa), hadir: tampil.some(function (s) { return s["Hari Hadir"] !== "" && s["Hari Hadir"] !== undefined; }), pcs: ada("Pcs"),
    tunj: ada("Tunjangan"), thr: ada("THR"), lain: ada("Potongan Lain") };
  const nKol = 7 + Object.keys(kol).filter(function (k) { return kol[k]; }).length;   // 7 tetap: nama, bagian, bruto, pot. kasbon, netto, status, aksi
  const bagian = []; tampil.forEach(function (s) { const b = String(s.Bagian || "-"); if (bagian.indexOf(b) === -1) bagian.push(b); });
  const berkelompok = tampil.length > 12 && bagian.length > 1 && !kol.pilih && !UP_SLIP_CARI.trim();
  const satu = function (s) {
    const id = String(s["ID Slip"] || ""), st = String(s.Status || ""), buka = UP_SLIP_BUKA === id, tutup = berkelompok && !UP_SLIP_GRUP[String(s.Bagian || "-")] ? ' up-s-tutup' : '';
    // v431: slip HCM dibayar & dibatalkan per GAJIAN di tab Gajian HCM -- server menolak bayar/ubah per slip dan batal slip Dibayar,
    // jadi tombolnya tidak ditawarkan (tombol yang pasti ditolak lebih buruk daripada tidak ada tombol).
    const hcm = String(s.Jenis || "") === "HCM", isDraf = st === "Draf" && !hcm;
    const kelas = st === "Dibatalkan" ? "up-slip-batal" : (st === "Dibayar" ? "up-slip-dibayar" : "");
    const idJs = typeof rjdAttrJs_ === "function" ? rjdAttrJs_(id) : upEsc_(id);
    const sk = saldo[String(s["ID Karyawan"] || "")];
    const tabung = Number(s["Titipan Gaji"]) > 0;   // v452: Release-nya ditabung (titipan gaji), tidak ditransfer
    const stTeks = st === "Dibayar" ? 'Dibayar <span class="up-s-ket">' + upEsc_(upTglPendek_(s["Tanggal Bayar"])) + ' &#183; ' + upEsc_(s["Akun Kas"]) + '</span>' + (tabung ? ' <span class="up-tag up-tag-tabung">ditabung</span>' : '')
      : (hcm && st === "Draf" ? 'Draf <span class="up-s-ket up-slip-hcm">bayar di tab Gajian</span>' : upEsc_(st));
    const rinci = !buka ? '' : '<tr class="up-s-rinci' + tutup + '" data-rinci="' + upEsc_(id) + '"><td colspan="' + nKol + '"><dl>' + [
      ["ID slip", id], ["ID gaji HCM", s["ID Gaji HCM"]], ["Periode", upTglPendek_(s["Periode Dari"]) + " \u2013 " + upTglPendek_(s["Periode Sampai"])], ["Bulan gaji", s["Bulan Gaji"]],
      ["Jenis", s.Jenis], ["Hari hadir", s["Hari Hadir"]], ["Pcs", Number(s.Pcs) > 0 ? Number(s.Pcs).toLocaleString("id-ID") : ""],
      ["Tunjangan", Number(s.Tunjangan) > 0 ? upSlipRp_(s.Tunjangan) : ""], ["THR", Number(s.THR) > 0 ? upSlipRp_(s.THR) : ""],
      ["Potongan lain", Number(s["Potongan Lain"]) > 0 ? upSlipRp_(s["Potongan Lain"]) : ""], ["Keterangan potongan", s["Keterangan Potongan"]],
      ["Dibayar", st === "Dibayar" ? s["Tanggal Bayar"] + " dari " + s["Akun Kas"] : ""], ["Ditabung (titipan gaji, tidak ditransfer)", tabung ? upSlipRp_(s["Titipan Gaji"]) : ""], ["ID gajian", s["ID Gajian"]], ["Alasan batal", s["Alasan Batal"]]
    ].filter(function (x) { return x[1] !== "" && x[1] !== undefined && x[1] !== null; }).map(function (x) { return '<div><dt>' + upEsc_(x[0]) + '</dt><dd>' + upEsc_(x[1]) + '</dd></div>'; }).join("") + '</dl></td></tr>';
    return '<tr data-slip="' + upEsc_(id) + '" class="up-s-baris ' + kelas + (buka ? ' up-s-terbuka' : '') + tutup + '" onclick="upSlipBuka(\'' + idJs + '\')" title="Klik untuk rincian slip">' +
      (kol.pilih ? '<td class="up-s-pilih">' + (isDraf ? '<input type="checkbox" class="up-slip-pilih" value="' + upEsc_(id) + '" onclick="event.stopPropagation()">' : '') + '</td>' : '') +
      '<td class="up-s-nama"><b>' + upEsc_(s.Nama) + '</b>' + (hcm ? '' : ' <span class="up-tag">' + upEsc_(s.Jenis) + '</span>') + '</td>' +
      '<td class="up-s-bagian">' + upEsc_(s.Bagian || "-") + '</td>' +
      (kol.hadir ? '<td class="num up-s-hadir">' + upEsc_(s["Hari Hadir"] === undefined ? "" : s["Hari Hadir"]) + '</td>' : '') +
      (kol.pcs ? '<td class="num">' + (Number(s.Pcs) || 0).toLocaleString("id-ID") + '</td>' : '') +
      '<td class="num up-s-bruto">' + upSlipRp_((Number(s["Upah Borongan"]) || 0) + (Number(s["Gaji Pokok"]) || 0)) + '</td>' +
      (kol.tunj ? '<td class="num">' + upSlipRp_(s.Tunjangan) + '</td>' : '') +
      (kol.thr ? '<td class="num">' + upSlipRp_(s.THR) + '</td>' : '') +
      '<td class="num up-s-pot">' + (Number(s["Potongan Kasbon"]) > 0 ? upSlipRp_(s["Potongan Kasbon"]) : '<span class="up-s-nol">&#8211;</span>') +
        (sk !== undefined ? '<div class="up-sub">saldo ' + upSlipRp_(sk) + '</div>' : '') + '</td>' +
      (kol.lain ? '<td class="num">' + upSlipRp_(s["Potongan Lain"]) + '</td>' : '') +
      '<td class="num up-s-netto"><b>' + upSlipRp_(s.Netto) + '</b></td>' +
      '<td class="up-slip-st up-s-st">' + stTeks + '</td>' +
      '<td class="up-slip-aksi">' + (isDraf ? '<button class="up-btn up-btn-kecil up-btn-putih" type="button" onclick="event.stopPropagation(); upSlipEdit(\'' + idJs + '\')">Ubah</button> ' : '') +
          (st !== "Dibatalkan" && !(hcm && st === "Dibayar") ? '<button class="up-btn up-btn-kecil up-btn-putih up-btn-bahaya" type="button" onclick="event.stopPropagation(); upSlipBatal(\'' + idJs + '\')"' + (UP_SLIP_SIBUK ? ' disabled' : '') + '>Batal</button>' : '') + '</td></tr>' + rinci;
  };
  const baris = !berkelompok ? tampil.map(satu).join("") : bagian.sort(function (a, b) { return a.localeCompare(b, "id"); }).map(function (b) {
    const isi = tampil.filter(function (s) { return String(s.Bagian || "-") === b; }), buka = !!UP_SLIP_GRUP[b], hitung = isi.filter(function (s) { return s.Status !== "Dibatalkan"; });
    return '<tr class="up-s-grup' + (buka ? ' buka' : '') + '" data-bagian="' + upEsc_(b) + '" onclick="upSlipGrup(\'' + upGjJs_(b) + '\')"><td colspan="' + nKol + '"><button type="button" class="up-s-grup-kepala" aria-expanded="' + buka + '"><b>' + upEsc_(b) + '</b><span>' +
      isi.length + ' slip</span><span class="up-s-grup-netto">' + upSlipRp_(hitung.reduce(function (t, s) { return t + (Number(s.Netto) || 0); }, 0)) + '</span></button></td></tr>' + isi.map(satu).join("");
  }).join("");
  // mode kartu HP (CSS .up-s-kartu) hanya untuk tabel TANPA kolom tambahan: kolom itu tidak punya tempat di kartu dua kolom
  const kartu = !kol.pilih && !kol.pcs && !kol.tunj && !kol.thr && !kol.lain;
  return '<div class="up-tabelwrap"><table class="up-tabel up-slip-tabel' + (kartu ? ' up-s-kartu' : '') + '" id="up-slip-tabel"><thead><tr>' + (kol.pilih ? '<th></th>' : '') + '<th>Karyawan</th><th>Bagian</th>' +
    (kol.hadir ? '<th class="num">Hadir</th>' : '') + (kol.pcs ? '<th class="num">Pcs</th>' : '') + '<th class="num">Bruto</th>' + (kol.tunj ? '<th class="num">Tunjangan</th>' : '') +
    (kol.thr ? '<th class="num">THR</th>' : '') + '<th class="num">Pot. kasbon</th>' + (kol.lain ? '<th class="num">Pot. lain</th>' : '') + '<th class="num">Netto</th><th>Status</th><th></th></tr></thead><tbody>' + baris + '</tbody></table></div>' +
    '<p class="up-info up-s-jumlah" id="up-slip-jumlah">Menampilkan ' + tampil.length + ' dari ' + semua.length + ' slip' + (UP_SLIP_SARING === "aktif" && semua.length > tampil.length && !UP_SLIP_CARI.trim() ? ' (yang Dibatalkan disembunyikan)' : '') + '. Klik baris untuk rincian.' +
      (berkelompok ? ' <button type="button" class="up-tautan" id="up-slip-grup-semua" onclick="upSlipGrup(' + (bagian.every(function (b) { return UP_SLIP_GRUP[b]; }) ? 'null)">Tutup semua bagian' : '\'\')">Buka semua bagian') + '</button>' : '') + '</p>';
}
function upSlipRender_() {
  const el = upSlipWadah_(); if (!el) return;
  upPeriodeTampil_();
  const per = UP_SLIP_PERIODE || upSlipPeriode_();
  const judul = '<div class="up-slip-judul">Slip gaji ' + (UP_SLIP_RENTANG ? upEsc_(upRentangTeks_(per)) : upEsc_(upNamaPeriode_(UP_PERIODE))) + '</div>';
  const rentang = '<label>Dari<input id="up-slip-dari" type="date" value="' + upEsc_(per.dari) + '"></label><label>Sampai<input id="up-slip-sampai" type="date" value="' + upEsc_(per.sampai) + '"></label>' +
    '<button id="up-slip-muat" class="up-btn up-btn-kecil up-btn-putih" type="button" onclick="upSlipGantiRentang()"' + (UP_SLIP_SIBUK ? ' disabled' : '') + '>Muat slip</button>';
  if (UP_SLIP_STATUS) {
    const memuat = UP_SLIP_STATUS === "memuat";
    el.innerHTML = '<div class="up-kartu">' + judul + '<p class="' + (memuat ? 'up-info' : 'up-galat') + '" id="up-slip-status">' + upEsc_(memuat ? "Memuat slip gaji " + upTglPendek_(per.dari) + " \u2013 " + upTglPendek_(per.sampai) + "..." : UP_SLIP_STATUS) + '</p>' +
      (memuat ? '' : '<button class="up-btn up-btn-kecil up-btn-putih" type="button" onclick="upSlipMuat()">Coba lagi</button>') + '</div>';
    return;
  }
  if (!UP_SLIP) {
    el.innerHTML = '<div class="up-kartu">' + judul + '<p class="up-info">Buku Gaji: semua slip pada satu rentang tanggal -- slip HCM (dibuat lewat Impor di tab Gajian) dan slip draf dari upah borongan / gaji pokok.</p>' +
      '<div class="up-slip-bilah">' + rentang + '</div><div id="up-slip-pesan" class="up-slip-pesan' + (UP_SLIP_PESAN ? (UP_SLIP_PESAN.galat ? ' up-galat' : ' up-slip-ok') : '') + '">' + (UP_SLIP_PESAN ? upEsc_(UP_SLIP_PESAN.teks) : '') + '</div></div>';
    return;
  }
  const d = UP_SLIP, slip = d.slip || [];
  const jum = function (st) { return slip.filter(function (s) { return s.Status === st; }); };
  const draf = jum("Draf"), dibayar = jum("Dibayar"), batal = jum("Dibatalkan");
  const drafBiasa = draf.filter(function (s) { return String(s.Jenis || "") !== "HCM"; });
  const jumlah = function (arr, k) { return arr.reduce(function (t, s) { return t + (Number(s[k]) || 0); }, 0); };
  const pesan = '<div id="up-slip-pesan" class="up-slip-pesan' + (UP_SLIP_PESAN ? (UP_SLIP_PESAN.galat ? ' up-galat' : ' up-slip-ok') : '') + '">' + (UP_SLIP_PESAN ? upEsc_(UP_SLIP_PESAN.teks) : '') + '</div>';
  let peringatan = "";
  // Peringatan yang PANJANG dilipat jadi satu baris (isi utuh di dalamnya): ia menjelaskan keadaan, bukan pekerjaan hari ini.
  const tanpaPadanan = (d.kasbon && d.kasbon.tanpaPadanan) || [];
  if (tanpaPadanan.length) peringatan += '<details class="up-waspada up-lipat" id="up-slip-kasbon-awas"><summary><b>' + tanpaPadanan.length + ' baris kasbon tidak bertemu siapa pun di master</b> (Pihak kosong/tidak dikenal) -- lihat</summary>' +
    '<p>Tidak bisa diusulkan sebagai potongan slip draf: ' + tanpaPadanan.map(function (x) { return upEsc_(x.id) + ' ' + upEsc_(x.tanggal) + ' ' + upEsc_(x.pihak || "(tanpa Pihak)") + ' ' + upSlipRp_(x.jumlah); }).join("; ") +
    '. Isi kolom Pihak di Buku Kas. Sisa kasbon per orang yang berlaku ada di <a href="/p/kas.html#kasbon">tab Kasbon halaman Kas</a>.</p></details>';
  const tetapKosong = (d.karyawan || []).filter(function (k) { return String(k.status).toLowerCase() === "tetap" && k.aktif !== false && !(k.gajiPokok > 0); });
  if (tetapKosong.length) peringatan += '<div class="up-waspada up-waspada-lembut" id="up-slip-tetap-awas"><b>' + tetapKosong.length + ' karyawan Tetap tanpa Gaji Pokok</b> di SD Master Operator (dilewati saat draf): ' + upEsc_(tetapKosong.map(function (k) { return k.nama; }).join(", ")) + '</div>';
  if (d.bulanTertutup) peringatan += '<div class="up-waspada" id="up-slip-tutup-awas">Bulan gaji periode ini SUDAH DITUTUP di buku kas -- draf baru & pembayaran bertanggal bulan itu ditolak server.</div>';
  const hariIni = new Date(), isoHariIni = hariIni.getFullYear() + "-" + String(hariIni.getMonth() + 1).padStart(2, "0") + "-" + String(hariIni.getDate()).padStart(2, "0");
  const tglBayar = (document.getElementById("up-slip-tanggal") || {}).value || isoHariIni, akunPilih = (document.getElementById("up-slip-akun") || {}).value || "";
  // Bayar per slip hanya untuk slip draf NON-HCM (borongan / gaji pokok): kalau tidak ada satu pun, kontrolnya tidak digambar --
  // di periode yang seluruhnya HCM (semua periode sejak 2026 08) tiga kontrol itu hanya mengundang klik yang pasti ditolak.
  const bayarSlip = !drafBiasa.length ? '' :
    '<label>Akun kas<select id="up-slip-akun">' + (d.akun || []).map(function (a) { return '<option value="' + upEsc_(a.kode) + '"' + (a.kode === akunPilih ? ' selected' : '') + '>' + upEsc_(a.kode + " - " + a.nama) + '</option>'; }).join("") + '</select></label>' +
    '<label>Tanggal bayar<input id="up-slip-tanggal" type="date" value="' + upEsc_(tglBayar) + '"></label>' +
    '<button id="up-slip-bayar" class="up-btn up-btn-kecil" type="button" onclick="upSlipBayar()"' + (UP_SLIP_SIBUK ? ' disabled' : '') + '>' + (UP_SLIP_SIBUK ? 'Mengirim...' : 'Bayar slip yang dicentang') + '</button>';
  const bilah = (bayarSlip ? '<div class="up-slip-bilah">' + bayarSlip + '</div>' : '') +
    '<details class="up-sisa" id="up-slip-lain"' + (UP_SLIP_RENTANG ? ' open' : '') + '><summary>Rentang lain dan draf dari upah borongan</summary><div class="up-slip-bilah">' + rentang + '<span class="up-bilah-sela"></span><button id="up-slip-draf" class="up-btn up-btn-kecil up-btn-putih" type="button" onclick="upSlipBuatDraf()"' + (UP_SLIP_SIBUK || d.bulanTertutup ? ' disabled' : '') + ' title="Slip draf per karyawan dari upah borongan rentang ini dan Gaji Pokok di master (bukan dari HCM)">Buat draf dari upah borongan</button></div></details>';
  const chip = function (k, teks, n) { return '<button type="button" class="up-chip' + (UP_SLIP_SARING === k ? ' active' : '') + '" data-saring="' + k + '" aria-pressed="' + (UP_SLIP_SARING === k) + '" onclick="upSlipSaring(\'' + k + '\')">' + teks + ' <b>' + n + '</b></button>'; };
  const saring = '<div class="up-saring" id="up-slip-saring"><div class="up-chip-deret" role="group" aria-label="Saring status slip">' + chip("aktif", "Aktif", draf.length + dibayar.length) + chip("Draf", "Draf", draf.length) +
    chip("Dibayar", "Dibayar", dibayar.length) + chip("Dibatalkan", "Dibatalkan", batal.length) + chip("semua", "Semua", slip.length) + '</div>' +
    '<input id="up-slip-cari" class="up-saring-cari" type="search" placeholder="Cari nama / ID slip..." aria-label="Cari slip" oninput="upSlipCari_(this.value)" value="' + upEsc_(UP_SLIP_CARI) + '"></div>';
  const ringkas = upAngka_("up-slip-ringkas", [["Dibayar", dibayar.length + ' slip']].concat(draf.length ? [["Draf menunggu", draf.length + ' slip', "", upSlipRp_(jumlah(draf, "Netto"))]] : [], [["Netto dibayar", upSlipRp_(jumlah(dibayar, "Netto")), "up-kotak-utama"]]),
    [["Bruto", upSlipRp_(jumlah(dibayar, "Gaji Pokok") + jumlah(dibayar, "Upah Borongan") + jumlah(dibayar, "Tunjangan") + jumlah(dibayar, "THR"))], ["Potongan kasbon", upSlipRp_(jumlah(dibayar, "Potongan Kasbon"))]]);
  el.innerHTML = '<div class="up-kartu">' + judul + '<div class="up-sub">Rentang ' + upEsc_(upTglPendek_((d.periode || {}).dari || per.dari)) + ' &#8212; ' + upEsc_(upTglPendek_((d.periode || {}).sampai || per.sampai)) + (d.drafLain ? ' &#183; ' + d.drafLain + ' draf periode lain masih menggantung' : '') + '</div>' +
    pesan + peringatan + ringkas + bilah + saring + '<div id="up-slip-tabelwadah">' + upSlipTabel_() + '</div></div>';
}


/* ============================================================================
 * v431 (butuh gs >= @467) -- KARTU GAJIAN HCM di bawah kartu slip (RANCANGAN-GAJI-KASBON bagian 5 langkah 3, "tiga buku").
 * Gaji DIHITUNG di sheet HCM; kartu ini MEMBUKUKANNYA, tiga langkah:
 *   Impor  -- getImporGajiHCM (pratinjau) -> imporGajiHCM: satu slip Draf Jenis HCM per baris HCM (Buku Gaji).
 *   Bayar  -- getBayarGajian -> bayarGajian per TANGGAL BAYAR HCM dari satu akun: Buku Kas per kategori + satu Masuk pengembalian
 *             kasbon, Ref = ID Gajian. Baris kas gaji tanpa slip di tanggal yang sama (baris global) DITOLAK server; layar
 *             menampilkannya dan mengirim konfirmasi HANYA kalau kotaknya dicentang orang.
 *   Batal  -- batalkanGajian (alasan wajib): pembalik kas + slip Dibatalkan; membayar lagi = impor ulang lalu bayar.
 * v450 (butuh gs >= @484): sesudah Buku Kasbon aktif, pratinjau impor membawa kasbon{melebihi, bedaUsulan, baris} -- ditampilkan
 * di blok Impor (#up-gj-kasbon-awas); Bayar menolak potongan > sisa dan sebabnya tampil di tabel slip tertinggal yang sudah ada.
 * Hanya lingkup PENUH (sama dengan kartu slip; server menolak lewat area "penggajian"). Periode HCM (mis. 2026 10 = 26 Sep - 25 Okt)
 * BERDIRI SENDIRI, tidak mengikuti rentang tanggal upah di atas. Tulis: rjdKunciIsian_ (kiriman ulang = server menjawab
 * sudahTercatat) + tombol dikunci selama sibuk. Jawaban yang disusul dibuang (UP_GJ_URUT). Teks lewat upEsc_, ID di handler lewat rjdAttrJs_.
 * ========================================================================== */
let UP_GJ = null, UP_GJ_URUT = 0, UP_GJ_TUJU = "", UP_GJ_STATUS = "", UP_GJ_PESAN = null, UP_GJ_SIBUK = false;
/* v451 -- AKUN KAS TIDAK LAGI PUNYA BAWAAN DIAM-DIAM. Dulu <select> akun jatuh ke pilihan PERTAMA (KAS - Kas Tunai) tiap
   kartu digambar sesudah halaman dimuat ulang, dan Bayar langsung mengirim: 29 Nov 2026 gajian 2 Sep (6 slip, Rp 5,8 jt) terbayar dari
   KAS padahal gajian 1 Sep periode yang sama dari BANK1 -- harus dibatalkan, slipnya diimpor ulang. Sekarang, berurutan:
     1. pilihan orang untuk periode yang sedang terbuka (UP_GJ_AKUN) bertahan melewati gambar ulang;
     2. akun gajian Dibayar TERAKHIR periode itu;
     3. akun Bayar terakhir yang berhasil di perangkat ini (localStorage);
     4. kosong ("-- pilih akun --") dan tombol Bayar menolak di layar.
   Tombolnya menyebut akunnya ("Bayar dari BANK1"), dan akun yang BEDA dari gajian lain periode itu diberi peringatan di tempat. */
let UP_GJ_AKUN = null;
const UP_GJ_AKUN_SIMPAN = "up-gj-akun";
/* v454 (gs >= @486) -- CARA BAYAR dari Keterangan HCM. Kelompok bayar = tanggal + cara: "bank" (transfer; akun dipilih di sini) atau
   "tunai" (Keterangan persis Tunai/Cash; keluar dari akun kas tunai `by.akunTunai`, tidak bisa dipilih). Server menolak kelompok
   transfer dari akun berjenis Tunai, jadi akun tunai TIDAK ditawarkan di <select> (dan tidak pernah jadi bawaan dari gajian tunai
   sebelumnya). gs lama tidak mengirim `jenis` -> semua akun ditawarkan, persis v453. */
function upGjAkunBank_(by) {
  const a = (by && by.akun) || [];
  return a.some(function (x) { return x.jenis !== undefined; }) ? a.filter(function (x) { return x.jenis !== "Tunai"; }) : a;
}
function upGjAkunGajianLain_(by) {
  const bank = upGjAkunBank_(by).map(function (a) { return a.kode; });
  const g = ((by && by.gajian) || []).filter(function (x) { return x.status === "Dibayar" && x.akun && bank.indexOf(x.akun) !== -1; })
    .sort(function (a, b) { return String(a.tanggal) < String(b.tanggal) ? -1 : String(a.tanggal) > String(b.tanggal) ? 1 : 0; });
  return g.length ? g[g.length - 1] : null;
}
function upGjAkunAwal_(by) {
  const ada = function (k) { return upGjAkunBank_(by).some(function (a) { return a.kode === k; }); };
  if (UP_GJ_AKUN && UP_GJ && UP_GJ_AKUN.periode === UP_GJ.periode && (UP_GJ_AKUN.kode === "" || ada(UP_GJ_AKUN.kode))) return UP_GJ_AKUN.kode;
  const g = upGjAkunGajianLain_(by); if (g && ada(g.akun)) return g.akun;
  try { const s = localStorage.getItem(UP_GJ_AKUN_SIMPAN); if (s && ada(s)) return s; } catch (e) { /* penyimpanan diblokir */ }
  return "";
}
function upGjPilihAkun(kode) { UP_GJ_AKUN = { periode: UP_GJ ? UP_GJ.periode : "", kode: String(kode || "") }; upGjRender_(); }
/** Tombol "Lihat slip periode ini": tab Slip gaji pada periode yang sama, tanpa saringan lama. */
function upGjLihatSlip() {
  UP_SLIP_RENTANG = null; UP_SLIP = null; UP_SLIP_STATUS = ""; UP_SLIP_PESAN = null; UP_SLIP_SARING = "aktif"; UP_SLIP_CARI = ""; UP_SLIP_BUKA = ""; UP_SLIP_GRUP = {};
  upPilihTab("slip");
}
/** Batalkan SATU slip Draf dari tab Gajian (baris "berubah" / "ditolak"): dulu orang harus pindah ke kartu Slip gaji, menyetel
 *  tanggalnya, mencari namanya di 60-an baris, lalu kembali ke sini untuk Impor. Jalurnya sama: batalkanSlip (alasan wajib). */
function upGjBatalSlip(idSlip, nama, kembar) {
  rjdKartu_({ id: "up-gj-batal-slip", judul: "Batalkan slip", siapa: (nama ? '<b>' + upEsc_(nama) + '</b> &#183; ' : '') + upEsc_(idSlip),
    ket: kembar ? "Gaji ini punya lebih dari satu slip. Yang dibatalkan slip ini saja; slip satunya tetap berlaku, jadi <b>tidak perlu Impor lagi</b>." : "Sesudah dibatalkan, tekan <b>Impor</b> untuk membuat slip barunya dari HCM.",
    isian: [{ nama: "alasan", label: "Alasan", min: 5, maks: 300, petunjuk: kembar ? "mis. slip kembar dari impor" : "mis. angka HCM berubah" }], tombol: "Batalkan slip", bahaya: true,
    kirim: function (n) {
      return upGjAksi_("batalkanSlip", { idSlip: idSlip, alasan: n.alasan }, function (d) { return "Slip " + d.idSlip + (nama ? " (" + nama + ")" : "") + " dibatalkan." + (kembar ? "" : " Tekan Impor untuk membuat slip barunya dari HCM."); });
    } });
}

function upGjWadah_() {
  let el = document.getElementById("up-gajian");
  if (el) return el;
  const j = document.getElementById("up-slip") || document.getElementById("up-hasil"); if (!j || !j.parentNode) return null;
  el = document.createElement("div"); el.id = "up-gajian";
  j.parentNode.insertBefore(el, j.nextSibling);
  return el;
}
/* (upGjPasang_ dicabut bersama tab: kartu ini tidak lagi menunggu getUpahBorongan -- lihat upTabIsi_ / upTabSesudahUpah_.) */
function upGjPesanGagal_(e) {
  const m = String(e && e.message || e);
  return /Failed to fetch|NetworkError|jaringan/i.test(m) ? "Gajian HCM tidak sampai ke server -- sambungan terputus di tengah jalan. Coba lagi." : m;
}
/**
 * Pratinjau impor dan pratinjau bayar untuk satu periode HCM (kosong = periode terbaru menurut server), diminta BERSAMAAN dan ditampilkan
 * sendiri-sendiri: dulu yang kedua menunggu yang pertama, dan layar kosong sampai keduanya selesai (semenit lebih, 31 Des 2026).
 * Begitu impor terjawab langkah Impor tampil; UP_GJ.bayar masih null, dan langkah Bayar dan Cetak menulis "memuat" tanpa satu pun tombol
 * (upGjRender_, upLkKeadaan_). Periodenya belum diketahui: bayar diminta begitu ringkasan gajian menyebutnya (RINGKASAN GAJIAN).
 */
function upGjMuat(periode) {
  const urut = ++UP_GJ_URUT; let impor = null, bayar = null, tampilSekali = false;
  UP_GJ_TUJU = String(periode || ""); UP_GJ_STATUS = "memuat"; UP_LK.sela = {}; upGjRender_();
  const gagal = function (e) { if (urut !== UP_GJ_URUT) return; UP_GJ_URUT++; UP_GJ_STATUS = upGjPesanGagal_(e); upGjRender_(); };   // satu gagal = jawaban yang lain ikut dibuang
  const tampil = function () {
    if (!impor) return;
    const b = bayar && bayar.untuk === impor.periode ? bayar.isi : null; if (tampilSekali && !b) return;
    UP_GJ = { periode: impor.periode, impor: impor, bayar: b }; UP_GJ_STATUS = ""; UP_GJ_TUJU = impor.periode;
    if ((impor.periodeAda || []).length) UP_PERIODE_ADA = impor.periodeAda.slice();
    if (!UP_PERIODE) UP_PERIODE = impor.periode;   // belum ada yang memilih: periode terbaru menurut server
    upRgDariImpor_(impor); upGjRender_(); if (!tampilSekali) upMasuk_("gajian"); tampilSekali = true;
  };
  let diminta = "";
  const mintaBayar = function (p) {
    if (!p || p === diminta || urut !== UP_GJ_URUT) return; diminta = p;
    upSlipKirim_("getBayarGajian", { periode: p }).then(function (b) { if (urut !== UP_GJ_URUT || p !== diminta) return; bayar = { untuk: p, isi: b }; tampil(); }).catch(gagal);
  };
  upSlipKirim_("getImporGajiHCM", periode ? { periode: periode } : {})
    .then(function (d) { if (urut !== UP_GJ_URUT) return; impor = d; mintaBayar(d.periode); tampil(); }).catch(gagal);
  if (periode) mintaBayar(periode); else upRgMuat_("").then(function (p) { if (!impor) mintaBayar(p); });   // impor sudah menjawab: periodenya yang berlaku
}
function upGjPesan_(teks, galat) {
  UP_GJ_PESAN = teks ? { teks: teks, galat: !!galat } : null;
  const el = document.getElementById("up-gj-pesan");
  if (el) { el.textContent = teks || ""; el.className = "up-slip-pesan" + (galat ? " up-galat" : (teks ? " up-slip-ok" : "")); }
}
/** Satu jalur untuk semua aksi tulis kartu ini: dikunci selama sibuk; sukses -> pesan + muat ulang (kartu slip ikut kalau terbuka).
 *  Jawabannya untuk kartu melayang: true / sebab gagal. */
function upGjAksi_(action, payload, sesudah, kunci) {
  if (UP_GJ_SIBUK) return Promise.resolve(UP_MASIH_PROSES);
  UP_GJ_SIBUK = true; upGjPesan_("Mengirim...", false); upGjRender_();
  return upSlipKirim_(action, payload)
    .then(function (d) {
      upKunciLepas_(kunci);   // v443
      const ps = sesudah(d);
      UP_GJ_SIBUK = false; UP_GJ_PESAN = (ps && typeof ps === "object") ? { teks: String(ps.teks || ""), galat: !!ps.galat } : { teks: ps, galat: false };
      upGjMuat(UP_GJ && UP_GJ.periode);
      // v451: tab Slip tidak terlihat dari sini -- daftar slipnya DIBUANG (bukan dimuat ulang diam-diam) dan dimuat lagi
      // saat tabnya dibuka; keadaan sebelum tulisan tidak boleh tampil sesudah tulisan.
      UP_SLIP = null; UP_SLIP_STATUS = ""; UP_SLIP_BUKA = "";
      return true;
    })
    .catch(function (e) { upKunciLepas_(kunci, e); UP_GJ_SIBUK = false; upGjPesan_(upGjPesanGagal_(e), true); upGjRender_(); return upGjPesanGagal_(e); });
}
function upGjKunci_(nama, isian) { return typeof rjdKunciIsian_ === "function" ? rjdKunciIsian_(nama, isian) : ""; }
function upGjImpor() {
  if (!UP_GJ || UP_GJ_SIBUK) return;
  // v458: baris yang AKAN diimpor tetapi komponen gajinya (sudah ditetapkan) belum ada di HCM -> ditanya dulu. Mengimpornya sekarang
  // berarti slipnya ditolak Bayar gajian, lalu harus dibatalkan & diimpor ulang sesudah HCM diisi. Boleh, tapi harus sadar.
  const km = (UP_GJ.impor || {}).komponen;
  if (km && km.ditetapkan && km.kosongBaru > 0 && !window.confirm(km.kosongBaru + " baris yang akan diimpor BELUM memuat komponen gaji " + km.idPenetapan + " di HCM.\n\n" +
    "Kalau diimpor sekarang, Bayar gajian menolak slipnya -- dan sesudah HCM diisi, slip itu harus dibatalkan lalu diimpor ulang.\n\nTetap impor sekarang?")) return;
  const isian = { periode: UP_GJ.periode };
  // v443 KEPUTUSAN: periode yang sama sesudah BERHASIL = IMPOR LAGI (baris HCM yang baru ditambah / sudah dibetulkan, dan jalur
  // resmi sesudah Batalkan gajian: "impor ulang lalu bayar") -- kunci dilepas begitu server menjawab. Penjaganya SERVER:
  // imporGajiHCM_ melewati ID Gaji HCM yang sudah punya slip tidak-batal dan tidak memeriksa idPermintaan sama sekali.
  isian.idPermintaan = upGjKunci_("up-gj-impor", isian);
  upGjAksi_("imporGajiHCM", isian, function (d) {
    return "Diimpor " + d.jumlah + " slip Draf periode " + d.periode + ((d.ditolak || []).length ? "; " + d.ditolak.length + " baris ditolak/berubah tidak diimpor" : "") +
      ((d.dikecualikan || []).length ? "; dikecualikan: " + d.dikecualikan.join(", ") : "") + ".";
  }, "up-gj-impor");
}
function upGjAkun_() { return (document.getElementById("up-gj-akun") || {}).value || ""; }
function upGjBayar(tanggal, cara) {
  if (!UP_GJ) return;
  const tunai = cara === "tunai", akun = upGjAkun_(), akunTunai = String(((UP_GJ.bayar || {}).akunTunai) || "");
  if (tunai && !akunTunai) { upGjPesan_("Akun kas tunai belum bisa ditentukan (tidak ada, atau lebih dari satu rekening kas tunai di Data Master).", true); return; }
  if (!tunai && !akun) { upGjPesan_("Pilih akun kas dulu.", true); return; }
  const kotak = Array.prototype.filter.call(document.querySelectorAll("#up-gajian input.up-gj-konfirmasi"), function (c) { return c.dataset.tanggal === tanggal; })[0];
  const isian = { periode: UP_GJ.periode, tanggal: tanggal, akun: akun };
  if (tunai) { isian.cara = "tunai"; isian.akunTunai = akunTunai; }
  if (kotak && kotak.checked) isian.konfirmasiBarisGajiLain = true;
  // v443 KEPUTUSAN: periode + tanggal + akun yang sama sesudah BERHASIL bisa berarti gajian BARU: slip yang "belum ikut" (tertinggal)
  // lalu diimpor/dibetulkan dan siap bertanggal sama. Dengan kunci ditahan, bayarGajian_ menemukan slip Dibayar ber-idPermintaan itu
  // dan menjawab "sudah tercatat sebelumnya" -- slip yang baru siap TIDAK dibayar. Kunci dilepas begitu server menjawab; penjaga
  // bayar dua kali ada di SERVER: hanya slip berstatus siap (Draf) yang dibayar, plus pemeriksaan kas gaji tanpa slip per tanggal.
  isian.idPermintaan = upGjKunci_("up-gj-bayar", isian);
  upGjAksi_("bayarGajian", isian, function (d) {
    if (d.sudahTercatat) return "Gajian " + d.idGajian + " sudah tercatat sebelumnya (" + d.jumlahSlip + " slip) -- tidak dibayar dua kali.";
    if (d.dipulihkan) return d.jumlahSlip + " slip ditambal (kas gajiannya sudah tertulis sebelumnya, tidak ditulis lagi).";
    if (!tunai) { try { localStorage.setItem(UP_GJ_AKUN_SIMPAN, String(d.akun || akun)); } catch (e) { /* penyimpanan diblokir: akun tidak diingat */ } }
    return "Gajian " + d.idGajian + " dibayar " + (tunai ? "TUNAI " : "") + d.tanggal + " dari " + d.akun + ": " + d.jumlahSlip + " slip, keluar dari " + (tunai ? "kas tunai " : "bank ") + upRp_(d.titipan ? d.bank : d.release) +
      (d.titipan ? " (Release " + upRp_(d.release) + "; " + upRp_(d.titipan) + " DITABUNG, tidak keluar -- masuk titipan gaji)" : "") +
      " (potongan kasbon " + upRp_(d.potongan) + "), " + (d.kas || []).length + " baris kas" + ((d.tertinggal || []).length ? "; " + d.tertinggal.length + " slip belum ikut" : "") + ".";
  }, "up-gj-bayar");
}
/** v454 (gs >= @486): yang akan dibayar "Bayar semua" -- kelompok siap, akun tiap kelompok, total per akun. Dipakai tombol & konfirmasinya. */
function upGjRingkasSemua_(by, akun) {
  const g = (by && by.grup) || [], akunTunai = String((by && by.akunTunai) || "");
  const o = { kelompok: g, bank: 0, tunai: 0, titipan: 0, slip: 0, adaBank: false, adaTunai: false, akun: akun, akunTunai: akunTunai };
  g.forEach(function (x) {
    const keluar = (Number(x.release) || 0) - (Number(x.titipan) || 0);
    o.slip += Number(x.jumlah) || 0; o.titipan += Number(x.titipan) || 0;
    if (x.cara === "tunai") { o.adaTunai = true; o.tunai += keluar; } else { o.adaBank = true; o.bank += keluar; }
  });
  return o;
}
/** Bayar SEMUA kelompok siap dalam satu permintaan (server: tiap kelompok tetap gajian sendiri; semua diperiksa dulu). */
function upGjBayarSemua() {
  if (!UP_GJ || UP_GJ_SIBUK) return;
  const by = UP_GJ.bayar || {}, akun = upGjAkun_(), r = upGjRingkasSemua_(by, akun);
  if (!r.kelompok.length) return;
  if (r.adaBank && !akun) { upGjPesan_("Pilih akun kas dulu.", true); return; }
  if (r.adaTunai && !r.akunTunai) { upGjPesan_("Akun kas tunai belum bisa ditentukan (tidak ada, atau lebih dari satu rekening kas tunai di Data Master).", true); return; }
  // tanggal yang sudah punya kas gaji tanpa slip: SEMUA kotak konfirmasinya harus dicentang -- kalau tidak, layar menolak di sini
  const kotak = Array.prototype.slice.call(document.querySelectorAll("#up-gajian input.up-gj-konfirmasi"));
  const belum = kotak.filter(function (c) { return !c.checked; }).map(function (c) { return c.dataset.tanggal; });
  if (belum.length) { upGjPesan_("Tanggal " + belum.join(", ") + " sudah punya baris kas gaji tanpa slip -- centang konfirmasinya dulu (atau batalkan baris itu di Buku Kas), baru Bayar semua.", true); return; }
  const baris = r.kelompok.map(function (x) {
    const t = x.cara === "tunai";
    return "- " + x.tanggal + (t ? " TUNAI" : "") + ": " + x.jumlah + " slip, " + upRp_((Number(x.release) || 0) - (Number(x.titipan) || 0)) + " dari " + (t ? r.akunTunai : akun) + (x.titipan ? " (ditabung " + upRp_(x.titipan) + ")" : "");
  });
  const tanya = "Bayar SEMUA gajian periode " + UP_GJ.periode + " (" + r.kelompok.length + " kelompok, " + r.slip + " slip)?\n\n" + baris.join("\n") + "\n\n" +
    (r.adaBank ? "Dari " + akun + ": " + upRp_(r.bank) + "\n" : "") + (r.adaTunai ? "Dari kas tunai " + r.akunTunai + ": " + upRp_(r.tunai) + "\n" : "") + (r.titipan ? "Ditabung (tidak keluar): " + upRp_(r.titipan) + "\n" : "");
  if (!window.confirm(tanya)) return;
  const isian = { periode: UP_GJ.periode, semua: true, akun: akun };
  if (r.adaTunai) isian.akunTunai = r.akunTunai;
  if (kotak.length) isian.konfirmasiBarisGajiLain = true;
  isian.idPermintaan = upGjKunci_("up-gj-semua", isian);
  upGjAksi_("bayarGajian", isian, function (d) {
    if (d.sudahTercatat) return "Semua gajian periode ini sudah tercatat sebelumnya (" + d.jumlahSlip + " slip) -- tidak dibayar dua kali.";
    if (d.dipulihkan) return d.jumlahSlip + " slip ditambal (kas gajiannya sudah tertulis sebelumnya, tidak ditulis lagi). Tekan Bayar semua lagi untuk sisanya.";
    if (akun) { try { localStorage.setItem(UP_GJ_AKUN_SIMPAN, String(akun)); } catch (e) { /* penyimpanan diblokir: akun tidak diingat */ } }
    const gj = d.gajian || [];
    const teks = gj.length + " gajian dibayar (" + d.jumlahSlip + " slip): " + gj.map(function (x) { return x.tanggal + (x.cara === "tunai" ? " tunai" : "") + " " + upRp_(x.bank) + " dari " + x.akun; }).join("; ") + ". " +
      "Keluar dari bank " + upRp_(d.bank) + (d.tunai ? "; dari kas tunai " + upRp_(d.tunai) : "") + (d.titipan ? "; " + upRp_(d.titipan) + " DITABUNG (tidak keluar -- masuk titipan gaji)" : "") + ".";
    if (d.gagal) return { galat: true, teks: teks + " BERHENTI di " + d.gagal.tanggal + (d.gagal.cara === "tunai" ? " (tunai)" : "") + ": " + d.gagal.error + " -- BELUM terbayar: " + (d.gagal.belum || []).join(", ") +
      ". Yang sudah terbayar di atas TIDAK perlu diulang; tekan Bayar semua lagi sesudah sebabnya dibereskan." };
    return teks;
  }, "up-gj-semua");
}
/** Slip Draf yang SUDAH punya kas gajian (pembayaran sebelumnya terputus sebelum slipnya ditandai): server menambal, kas tidak ditulis lagi. */
function upGjPulihkan() {
  if (!UP_GJ) return;
  const akun = upGjAkun_(); if (!akun) { upGjPesan_("Pilih akun kas dulu.", true); return; }
  const h = new Date(), iso = h.getFullYear() + "-" + String(h.getMonth() + 1).padStart(2, "0") + "-" + String(h.getDate()).padStart(2, "0");
  const isian = { periode: UP_GJ.periode, tanggal: iso, akun: akun, pulihkan: true };
  // v443 KEPUTUSAN: isian yang sama sesudah BERHASIL = MENAMBAL LAGI (pembayaran lain yang terputus sesudahnya) -- kunci dilepas
  // begitu server menjawab. Penjaganya SERVER: bayarGajian_ hanya menambal slip Draf yang sudah punya kas gajian ("ditahan").
  isian.idPermintaan = upGjKunci_("up-gj-pulihkan", isian);
  upGjAksi_("bayarGajian", isian, function (d) { return d.dipulihkan ? d.jumlahSlip + " slip ditambal (kas gajiannya sudah tertulis sebelumnya)." : "Tidak ada yang perlu ditambal."; }, "up-gj-pulihkan");
}
function upGjBatal(idGajian) {
  const x = ((UP_GJ && UP_GJ.bayar && UP_GJ.bayar.gajian) || []).filter(function (y) { return y.idGajian === idGajian; })[0];
  rjdKartu_({ id: "up-gj-batal", judul: "Batalkan gajian", siapa: '<b>' + upEsc_(idGajian) + '</b>' + (x ? ' &#183; ' + upEsc_(x.tanggal) + ' &#183; ' + upEsc_(x.akun) + ' &#183; ' + upEsc_(x.jumlah) + ' slip' : ''),
    ket: "Semua baris kasnya dibalik dan slipnya dibatalkan. Untuk membayar lagi: impor ulang, lalu bayar.",
    isian: [{ nama: "alasan", label: "Alasan", min: 5, maks: 300, petunjuk: "mis. salah akun bank" }], tombol: "Batalkan gajian", bahaya: true,
    kirim: function (n) { return upGjBatalKirim_(idGajian, n.alasan); } });
}
function upGjBatalKirim_(idGajian, alasan) {
  return upGjAksi_("batalkanGajian", { idGajian: idGajian, alasan: alasan }, function (d) {
    return d.sudahTercatat ? "Gajian " + d.idGajian + " sudah dibatalkan sebelumnya." : "Gajian " + d.idGajian + " dibatalkan: " + d.jumlahSlip + " slip, " + (d.pembalik || []).length + " baris kas dibalik. Impor ulang periode ini untuk membayar lagi.";
  });
}
function upGjJs_(s) { return typeof rjdAttrJs_ === "function" ? rjdAttrJs_(s) : upEsc_(s); }
/**
 * Tanda Buku Kasbon di blok Impor sebagai TABEL BERKELOMPOK (Femri 1 Des 2026). Sampai v459 tiap orang satu kalimat ("potongan HCM
 * Rp 0, sisa kasbon Rp 200.000, usulan Rp 100.000 -- ada usulan potongan ... tapi orangnya tidak ada ..."): sebabnya diulang di tiap
 * baris, angkanya tidak sejajar, dan ARAH bedanya (kurang / lebih) harus dihitung sendiri. Sebelas orang = sebelas kalimat untuk tiga
 * keadaan saja.
 *
 * Kelompok DITURUNKAN dari angka (server mengirim potongan, sisa, usulan per orang; tidak mengirim penanda kelompok) dengan aturan
 * yang sama dengan kbTandaiImporGajian_: melebihi = potongan > sisa + 0,005. Urutan kelompok = urutan bahayanya: yang MELEBIHI
 * (Bayar akan menolak slipnya) paling atas dan tidak tercampur dengan yang sekadar beda.
 * Kalimat catatan server tidak lagi dicetak per baris -- judul kelompok dan kolom Selisih menggantikannya. TAPI catatan yang BUKAN
 * salah satu dari tiga kalimat yang dikenal tetap dicetak di bawah nama: catatan jenis baru dari server tidak boleh hilang diam-diam
 * hanya karena tabel ini tidak mengenalnya (kelompok "lain" mencetak semua catatannya).
 */
const UP_GJ_KB_GRUP = [
  { kunci: "melebihi", judul: "Potongan MELEBIHI sisa kasbon -- Bayar gajian akan menolak slipnya" },
  { kunci: "tanpa", judul: "Ada usulan, tidak dipotong di HCM" },
  { kunci: "kurang", judul: "Dipotong lebih kecil dari usulan" },
  { kunci: "lebih", judul: "Dipotong lebih besar dari usulan" },
  { kunci: "lain", judul: "Catatan lain" }
];
const UP_GJ_KB_CATATAN_KENAL = /melebihi sisa kasbon|beda dari usulan|ada usulan potongan/;

function upGjKasbonKelompok_(x) {
  const pot = Number(x.potongan) || 0, sisa = Number(x.sisa) || 0, usulan = Number(x.usulan) || 0;
  if (pot > sisa + 0.005) return "melebihi";
  if (pot < usulan) return pot === 0 ? "tanpa" : "kurang";
  return pot > usulan ? "lebih" : "lain";
}

function upGjKasbonTabelHtml_(baris) {
  const angka = function (v) { return (Number(v) || 0).toLocaleString("id-ID"); };
  const bulat = function (v) { return Math.round((Number(v) || 0) * 100) / 100; };
  const selisihHtml = function (d) { return d < 0 ? '&minus;' + angka(-d) : (d > 0 ? '+' + angka(d) : '0'); };
  const kelasSelisih = function (d) { return d < 0 ? ' up-gj-kbt-min' : (d > 0 ? ' up-gj-kbt-plus' : ''); };
  const perGrup = {};
  (baris || []).forEach(function (x) { const g = upGjKasbonKelompok_(x); (perGrup[g] = perGrup[g] || []).push(x); });
  let jPot = 0, jUsulan = 0, jSisa = 0, n = 0;
  const isi = UP_GJ_KB_GRUP.map(function (g) {
    const daftar = perGrup[g.kunci] || [];
    if (!daftar.length) return '';
    return '<tr class="up-gj-kbt-grup" data-grup="' + g.kunci + '"><td colspan="5">' + upEsc_(g.judul) + ' (' + daftar.length + ' orang)</td></tr>' +
      daftar.map(function (x) {
        const pot = Number(x.potongan) || 0, usulan = Number(x.usulan) || 0, sisa = Number(x.sisa) || 0, d = bulat(pot - usulan);
        jPot += pot; jUsulan += usulan; jSisa += sisa; n++;
        const catatan = (x.catatan || []).filter(function (c) { return g.kunci === "lain" || !UP_GJ_KB_CATATAN_KENAL.test(String(c)); });
        return '<tr class="up-gj-kbt-baris" data-grup="' + g.kunci + '" data-gaji="' + upEsc_(x.idGaji || "") + '"><td data-label="Nama"><b>' + upEsc_(x.nama) + '</b> ' +
          (x.idGaji ? '<span class="up-rek">' + upEsc_(x.idGaji) + '</span>' : '<span class="up-gj-kbt-tanpa">tanpa baris gaji di HCM</span>') +
          (catatan.length ? '<span class="up-gj-kbt-catatan">' + upEsc_(catatan.join("; ")) + '</span>' : '') + '</td>' +
          '<td class="num" data-label="Potongan HCM">' + angka(pot) + '</td><td class="num" data-label="Usulan">' + angka(usulan) + '</td>' +
          '<td class="num' + kelasSelisih(d) + '" data-label="Selisih">' + selisihHtml(d) + '</td><td class="num" data-label="Sisa kasbon">' + angka(sisa) + '</td></tr>';
      }).join("");
  }).join("");
  const dJ = bulat(jPot - jUsulan);
  return '<div class="up-sub up-gj-kbt-ket">Angka dalam rupiah. Selisih = potongan HCM dikurangi usulan Buku Kasbon.</div>' +
    '<div class="up-tabelwrap up-gj-kbt-wrap"><table class="up-gj-kbt" id="up-gj-kasbon-tabel"><thead><tr><th>Nama</th><th class="num">Potongan HCM</th><th class="num">Usulan</th>' +
    '<th class="num">Selisih</th><th class="num">Sisa kasbon</th></tr></thead><tbody>' + isi +
    '<tr class="up-gj-kbt-jumlah"><td data-label="Nama">Jumlah ' + n + ' orang</td><td class="num" data-label="Potongan HCM">' + angka(bulat(jPot)) + '</td>' +
    '<td class="num" data-label="Usulan">' + angka(bulat(jUsulan)) + '</td><td class="num' + kelasSelisih(dJ) + '" data-label="Selisih">' + selisihHtml(dJ) + '</td>' +
    '<td class="num" data-label="Sisa kasbon">' + angka(bulat(jSisa)) + '</td></tr></tbody></table></div>' + upGjKasbonSalinHtml_(baris);
}

/**
 * "Salin usulan potongan untuk HCM" (Femri 1 Des 2026): tabel di atas hanya MEMPERLIHATKAN bedanya; membereskannya berarti mengetik
 * usulan Buku Kasbon satu per satu ke kolom Potongan di sheet HCM. Tombol ini menyalin daftar itu (pola upKgSalin di tab Komponen
 * gaji): ID Gaji, Nama, Potongan usulan -- dipisah TAB, tempel ke sheet = tiga kolom.
 * Yang ikut: orang yang potongannya BEDA dari usulan dan punya tepat SATU baris gaji di HCM. Yang tidak ikut DISEBUT jumlahnya, bukan
 * dilewati diam-diam: tanpa baris gaji (tidak ada tempat menaruh angkanya) dan yang ID Gaji-nya lebih dari satu (server menggabung
 * potongan beberapa baris milik satu orang; usulan itu milik orangnya, bukan milik salah satu barisnya).
 * Menyalin TIDAK mengubah apa pun di SIMPRO -- sesudah HCM dibetulkan, Muat ulang; kalau slipnya sudah diimpor: batalkan, impor ulang.
 */
function upGjKasbonTeksSalin_(baris) {
  const ikut = [];
  let lewat = 0;
  (baris || []).forEach(function (x) {
    const pot = Number(x.potongan) || 0, usulan = Number(x.usulan) || 0;
    if (Math.round((pot - usulan) * 100) === 0) return;
    const id = String(x.idGaji || "").trim();
    if (!id || id.indexOf(",") !== -1) { lewat++; return; }
    ikut.push([id, String(x.nama || "").replace(/\s+/g, " ").trim(), usulan].join("\t"));
  });
  return { jumlah: ikut.length, lewat: lewat, teks: ["ID Gaji\tNama\tPotongan kasbon (usulan)"].concat(ikut).join("\n") };
}
function upGjKasbonSalinHtml_(baris) {
  const s = upGjKasbonTeksSalin_(baris);
  if (!s.jumlah) return '';
  return '<div class="up-slip-bilah up-gj-kbt-bilah"><button id="up-gj-kb-salin" class="up-btn up-btn-kecil up-btn-putih" type="button" onclick="upGjKasbonSalin()">Salin usulan potongan untuk HCM</button>' +
    '<span class="up-sub" id="up-gj-kb-salin-ket">' + s.jumlah + ' baris: ID Gaji, Nama, Potongan usulan.' +
    (s.lewat ? ' ' + s.lewat + ' orang tidak ikut (tanpa baris gaji di HCM, atau barisnya lebih dari satu).' : '') + '</span></div>';
}
function upGjKasbonSalin() {
  const kb = UP_GJ && UP_GJ.impor && UP_GJ.impor.kasbon;
  if (!kb || !kb.aktif) return;
  const s = upGjKasbonTeksSalin_(kb.baris), ket = document.getElementById("up-gj-kb-salin-ket");
  if (!s.jumlah) return;
  const tulis = function (teks, galat) { if (ket) { ket.textContent = teks; ket.className = "up-sub" + (galat ? " up-galat" : " up-slip-ok"); } };
  const beres = function () { tulis("Disalin " + s.jumlah + " baris (ID Gaji, Nama, Potongan usulan) -- tempel ke sheet atau ketik ke kolom Potongan di HCM, lalu Muat ulang.", false); };
  const gagal = function () { tulis("Tidak bisa menyalin otomatis di peramban ini -- blok tabel di atas lalu salin.", true); };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s.teks).then(beres, gagal);
    else gagal();
  } catch (e) { gagal(); }
}

/**
 * Tanda KOMPONEN GAJI sebagai tabel berkelompok (Femri 1 Des 2026) -- bentuk yang sama dengan tabel Buku Kasbon di atas. Sampai
 * v461 tiap baris satu kalimat ("di HCM Rp 0 / Rp 168.750, ditetapkan Rp -15.000 / Rp 168.750 -- kolom Penyesuaian di HCM masih
 * kosong ..."): dua pasang angka dipisah garis miring dan harus dicocokkan sendiri kolom mana yang kosong atau beda.
 * Kelompok = keadaan yang SUDAH dikirim server per baris (kosong[] / keadaan), bukan diturunkan ulang; urutannya urutan bahaya
 * (yang KOSONG = Bayar menolak, paling atas, judul merah). Sel HCM yang kosong ditulis "kosong", bukan 0 -- 0 terbaca seperti angka.
 * Catatan server tidak lagi dicetak per baris; dua hal darinya tetap terlihat: slip yang SUDAH diimpor disebut di bawah namanya
 * (jalan keluarnya lain: batalkan slip, impor ulang), dan catatan yang bukan salah satu dari tiga kalimat yang dikenal tetap dicetak.
 */
const UP_GJ_KM_GRUP = [
  { kunci: "kosong", judul: "Kolom di HCM masih KOSONG -- Bayar gajian akan menolak slipnya; isi di HCM dulu, baru impor" },
  { kunci: "beda", judul: "Angka di HCM beda dari yang ditetapkan -- tidak ditolak, periksa" },
  { kunci: "tidak ditetapkan", judul: "Baris HCM tidak ada di penetapan -- tidak ditolak" },
  { kunci: "hilang", judul: "Baris penetapan tidak ada lagi di HCM periode ini" },
  { kunci: "lain", judul: "Catatan lain" }
];
const UP_GJ_KM_CATATAN_KENAL = /masih kosong|beda dari yang ditetapkan|tidak ada di penetapan/;

function upGjKomponenTabelHtml_(baris, hilang) {
  const angka = function (v) { return (Number(v) || 0).toLocaleString("id-ID"); };
  const ada = function (v) { return v !== null && v !== undefined; };
  const kenal = {}; UP_GJ_KM_GRUP.forEach(function (g) { kenal[g.kunci] = true; });
  const perGrup = {};
  const masuk = function (g, x) { (perGrup[g] = perGrup[g] || []).push(x); };
  (baris || []).forEach(function (x) { const k = (x.kosong || []).length ? "kosong" : String(x.keadaan || ""); masuk(kenal[k] && k !== "hilang" ? k : "lain", x); });
  (hilang || []).forEach(function (x) { masuk("hilang", x); });
  const isi = UP_GJ_KM_GRUP.map(function (g) {
    const daftar = perGrup[g.kunci] || [];
    if (!daftar.length) return '';
    return '<tr class="up-gj-kbt-grup" data-grup="' + upEsc_(g.kunci) + '"><td colspan="5">' + upEsc_(g.judul) + ' (' + daftar.length + ' baris)</td></tr>' +
      daftar.map(function (x) {
        const hilangIni = g.kunci === "hilang", kosong = x.kosong || [];
        const selHCM = function (nama, nilai, acuan) {
          if (hilangIni) return '<td class="num" data-label="' + nama + ' HCM">&ndash;</td>';
          if (kosong.indexOf(nama) !== -1) return '<td class="num up-gj-kmt-kosong" data-label="' + nama + ' HCM">kosong</td>';
          return '<td class="num' + (ada(acuan) && (Number(nilai) || 0) !== (Number(acuan) || 0) ? ' up-gj-kmt-beda' : '') + '" data-label="' + nama + ' HCM">' + angka(nilai) + '</td>';
        };
        const selTetap = function (nama, acuan) { return '<td class="num" data-label="' + nama + ' ditetapkan">' + (ada(acuan) ? angka(acuan) : '&ndash;') + '</td>'; };
        const ket = [];
        if (g.kunci === "kosong" && x.idSlip) ket.push("slip " + x.idSlip + " sudah diimpor: sesudah HCM diisi, batalkan slip itu lalu impor ulang");
        if (x.catatan && (g.kunci === "lain" || !UP_GJ_KM_CATATAN_KENAL.test(String(x.catatan)))) ket.push(String(x.catatan));
        return '<tr class="up-gj-km-baris" data-gaji="' + upEsc_(x.idGaji) + '" data-keadaan="' + upEsc_(hilangIni ? "hilang" : (kosong.length ? "kosong" : x.keadaan)) + '">' +
          '<td data-label="Nama"><b>' + upEsc_(x.nama) + '</b> <span class="up-rek">' + upEsc_(x.idGaji) + '</span>' + (ket.length ? '<span class="up-gj-kbt-catatan">' + upEsc_(ket.join("; ")) + '</span>' : '') + '</td>' +
          selHCM("Penyesuaian", x.hcmPenyesuaian, x.penyesuaian) + selTetap("Penyesuaian", x.penyesuaian) + selHCM("Tambahan", x.hcmTambahan, x.tambahan) + selTetap("Tambahan", x.tambahan) + '</tr>';
      }).join("");
  }).join("");
  if (!isi) return '';
  return '<div class="up-tabelwrap up-gj-kbt-wrap"><table class="up-gj-kbt up-gj-kmt" id="up-gj-komponen-tabel"><thead><tr><th>Nama</th><th class="num">Penyesuaian HCM</th><th class="num">Penyesuaian ditetapkan</th>' +
    '<th class="num">Tambahan HCM</th><th class="num">Tambahan ditetapkan</th></tr></thead><tbody>' + isi + '</tbody></table></div>';
}

/**
 * v458 (butuh gs >= @490): KOMPONEN GAJI yang ditetapkan vs isi sheet HCM, di blok Impor (pola tanda Buku Kasbon v450: ditaruh
 * SEBELUM tombol Impor, karena mengisi HCM sesudah impor mengubah hitungan slip -- slipnya harus dibatalkan lalu diimpor ulang).
 *   server lama / belum pernah ada penetapan  -> tidak ada apa-apa (fitur belum dipakai: layar tidak berubah)
 *   periode ditetapkan, ada kolom KOSONG      -> peringatan KUAT: Bayar gajian menolak slipnya (kgPeriksaBayarGajian_)
 *   periode ditetapkan, hanya beda / lainnya  -> peringatan lembut: tidak ditolak, periksa
 *   periode ditetapkan, semua cocok           -> satu baris keterangan (penjaganya terlihat AKTIF, bukan diam tanpa jejak)
 *   periode BELUM ditetapkan padahal periode sebelumnya ditetapkan, dan masih ada yang akan diimpor / dibayar -> pengingat lembut
 * Baris yang slipnya sudah Dibayar tidak didaftar server (riwayat, bukan pekerjaan): hanya jumlahnya.
 */
function upGjKomponenHtml_(km, R, B) {
  if (!km) return "";   // server lama. "Belum pernah ada penetapan" tidak perlu cabang sendiri: ditetapkan=false & sebelumnya kosong -> kosong juga
  const galat = (km.galat || []).length ? '<div class="up-gj-kb-baris up-gj-km-galat"><b>Data penetapan bermasalah</b>: ' + upEsc_(km.galat.join("; ")) + '</div>' : '';
  if (!km.ditetapkan) {
    const kerja = (Number((R || {}).baru) || 0) + (Number((B || {}).draf) || 0);
    if (!km.sebelumnya || !kerja) return galat ? '<div class="up-waspada" id="up-gj-komponen-awas">' + galat + '</div>' : '';
    return '<div class="up-waspada up-waspada-lembut" id="up-gj-komponen-belum"><b>Komponen gaji periode ini BELUM ditetapkan</b>, padahal periode ' + upEsc_(km.sebelumnya) + ' ditetapkan. ' +
      'Kalau komponen (premi, hadir penuh, skill, masa kerja, bonus tim) berlaku untuk periode ini: tetapkan dulu di <b>langkah 2</b> dan masukkan angkanya ke HCM <b>sebelum</b> impor. ' +
      'Tidak ditolak -- tanpa penetapan, gajian dibayar menurut HCM apa adanya.' + galat + '</div>';
  }
  const baris = km.baris || [], hilang = km.hilang || [], kepala = 'Komponen gaji ' + upEsc_(km.idPenetapan);
  const sisi = (km.cocok || 0) + ' baris cocok' + (km.nol ? ', ' + km.nol + ' memang tanpa komponen' : '') + (km.dibayarBeda ? '; ' + km.dibayarBeda + ' slip yang sudah Dibayar tidak cocok dengan penetapan (tidak diubah)' : '');
  if (!baris.length && !hilang.length && !galat) return '<div class="up-info up-gj-komponen-ok" id="up-gj-komponen-ok">' + kepala + ' ditetapkan untuk periode ini -- di HCM: ' + sisi + '.</div>';
  const judul = [km.kosong ? km.kosong + ' baris BELUM memuat angkanya di HCM' : '', km.beda ? km.beda + ' baris berangka beda' : '', km.tanpaPenetapan ? km.tanpaPenetapan + ' baris tidak ada di penetapan' : '',
    hilang.length ? hilang.length + ' baris penetapan tidak ada lagi di HCM' : ''].filter(String).join(', ');
  return '<div class="up-waspada' + (km.kosong || galat ? '' : ' up-waspada-lembut') + '" id="up-gj-komponen-awas"><b>' + kepala + (judul ? ': ' + upEsc_(judul) : '') + '</b>' +
    (km.kosong ? ' -- Bayar gajian akan MENOLAK slipnya. Isi kolom Penyesuaian / Tambahan di sheet HCM (angkanya di <b>langkah 2</b>, tombol Salin angka untuk HCM) <b>sebelum</b> impor; kalau slipnya sudah diimpor: batalkan slip itu, lalu impor ulang.'
      : (judul ? ' -- tidak ditolak; periksa apakah memang disengaja.' : '')) +
    '<div class="up-sub up-gj-km-sisi">Lainnya: ' + sisi + '. Angka dalam rupiah.</div>' +
    upGjKomponenTabelHtml_(baris, hilang) + galat + '</div>';
}
/**
 * Daftar orang + rupiah di dalam info blok Bayar (slip TUNAI, slip DITABUNG) -- Femri 1 Des 2026. Sampai v462 satu paragraf
 * "Nama Rp x; Nama Rp y; ..." (36 slip tunai = tujuh baris teks bersambung): mencari satu nama berarti membaca semuanya, dan angkanya
 * tidak bisa dicocokkan sekilas dengan daftar di tangan. Sekarang daftar BERKOLOM (CSS columns: dibaca ke bawah lalu ke kolom
 * berikutnya), urut ABJAD supaya nama bisa dicari, rupiah rata kanan, dan baris jumlah -- jumlah tunai di sini sama dengan angka
 * "tunai Rp ..." di samping tombol Bayar semua, jadi keduanya bisa saling dicocokkan.
 * `medan` = nama medan rupiahnya di slip ("release" untuk tunai, "titipan" untuk ditabung). Daftar server TIDAK diubah (disalin dulu).
 */
function upGjDaftarOrangHtml_(daftar, medan, id) {
  const urut = (daftar || []).slice().sort(function (a, b) { return String(a.nama || "").localeCompare(String(b.nama || ""), "id", { sensitivity: "base" }); });
  let jumlah = 0;
  const butir = urut.map(function (o) {
    const v = Number(o[medan]) || 0; jumlah += v;
    return '<div class="up-gj-daftar-butir"><span class="up-gj-daftar-nama">' + upEsc_(o.nama) + '</span><span class="up-gj-daftar-rp">' + upRp_(v) + '</span></div>';
  }).join("");
  return '<div class="up-gj-daftar" id="' + id + '">' + butir + '</div>' +
    '<div class="up-gj-daftar-jumlah">Jumlah ' + urut.length + ' slip <b>' + upRp_(Math.round(jumlah * 100) / 100) + '</b></div>';
}

/**
 * Tautan ke halaman cetak slip gaji (Femri 1 Des 2026, butuh gs >= @493): satu gajian (idGajian) atau seluruh periode (idGajian kosong).
 * Tab baru -- halaman cetak punya sesi & login sendiri, dan gajian yang sedang dikerjakan di tab ini tidak boleh hilang.
 */
function upGjTautSlip_(idGajian, label) {
  const per = UP_GJ ? UP_GJ.periode : "";
  return '<a class="up-btn up-btn-kecil up-btn-putih up-gj-cetak-slip" target="_blank" rel="noopener" data-gajian="' + upEsc_(idGajian || "") + '" href="/p/cetak.html?jenis=slipgaji&amp;periode=' +
    encodeURIComponent(per) + (idGajian ? '&amp;gajian=' + encodeURIComponent(idGajian) : '') + '">' + upEsc_(label) + '</a>';
}

/* ============================================================================
 * LANGKAH GAJIAN -- tab Gajian sebagai langkah berurutan (Femri 24 Des 2026, opsi B): 1 Periksa laporan harian (28 Des 2026, lihat PERIKSA
 * LAPORAN), 2 Tetapkan komponen gaji, 3 Impor dari HCM, 4 Bayar gajian, 5 Cetak slip. Sebelumnya semua blok terbentang bersamaan (sekitar empat layar di laptop) dan komponen gaji ada di tab lain,
 * jadi urutan kerjanya harus dihafal.
 *   Keadaan tiap langkah DITURUNKAN dari jawaban server yang sama (upLkKeadaan_); tidak ada keadaan baru yang disimpan.
 *   Langkah berikutnya terbuka sendiri. Yang dibuka atau ditutup orang diingat sampai langkah berikutnya berganti.
 *   Isi langkah yang tertutup tetap ada di DOM (display none), jadi pengumpulan isian dan centang konfirmasi tidak bergantung pada bukaan.
 *   Kerangkanya TETAP: hanya isi langkah 3 sampai 5 yang ditulis ulang upGjRender_. #up-komponen hidup di langkah 2 dan milik upKgRender_, #up-periksa di langkah 1;
 *   menulis ulang seluruh tab akan membuang hitungan 45 detik di dalamnya.
 *   Langkah 2 yang terbuka SENDIRI hanya menampilkan tombol Hitung; yang diklik orang langsung menghitung.
 * ========================================================================== */
const UP_LANGKAH = [["periksa", "Periksa laporan harian"], ["komponen", "Tetapkan komponen gaji"], ["impor", "Impor dari HCM"], ["bayar", "Bayar gajian"], ["cetak", "Cetak slip"]];
let UP_LK = { kunci: "", buka: {} }, UP_KG_TUNGGU = false;   // UP_KG_TUNGGU: komponen diminta sebelum periodenya diketahui (Gajian masih dimuat)

function upLkKerangka_() {
  const el = upGjWadah_(); if (!el) return null;
  if (!document.getElementById("up-langkah")) {
    el.innerHTML = '<div id="up-gj-kepala"></div><div id="up-langkah">' + UP_LANGKAH.map(function (l, i) {
      return '<div class="up-lk" id="up-lk-' + l[0] + '"><button type="button" class="up-lk-kepala" aria-expanded="false" aria-controls="up-lk-isi-' + l[0] + '" onclick="upLkKlik(\'' + l[0] + '\')">' +
        '<span class="up-lk-no">' + (i + 1) + '</span><span class="up-lk-teks"><b>' + l[1] + '</b><span class="up-lk-ket"></span></span><span class="up-lk-tanda"></span></button>' +
        '<div class="up-lk-isi hidden" id="up-lk-isi-' + l[0] + '">' + (l[0] === "komponen" || l[0] === "periksa" ? '<div id="up-' + l[0] + '"></div>' : '') + '</div></div>';
    }).join("") + '</div>';
    upKgRender_();
  }
  return el;
}
/* ---- PERIKSA LAPORAN (Femri 28 Des 2026, "Ya, bangun A lalu B"; butuh gs yang mengenal getKurangLapor) ----------------------------------
 * Upah borongan dihitung dari laporan harian. Yang sudah disetor tetapi prosesnya belum dilaporkan tidak ikut dihitung, dan itu harus terlihat
 * SEBELUM gajinya dihitung. Angkanya milik server yang sama dengan tab Kurang lapor di Laporan Harian; rinciannya dibaca di sana.
 *   Periodenya periode yang sedang dihitung gajinya, bukan selalu yang tampil: akhir bulan periode yang baru ditutup belum punya baris di HCM,
 *   jadi halaman ini masih menampilkan bulan sebelumnya. Namanya selalu ditulis.
 *   Memperingatkan, tidak menahan: proses yang memang tidak dikerjakan juga tampil sebagai kurang.
 *   Dimuat sendiri sesudah Gajian tampil, kecuali gajian periodenya sudah ada yang dibayar (baru dimuat kalau langkahnya dibuka).
 *   Gagal memuatnya tidak mengganggu langkah lain. */
let UP_PR = { per: "", data: null, status: "", urut: 0 };
function upPrPeriode_() {
  if (!UP_GJ) return "";
  const p = String(UP_GJ.periode || "").slice(0, 7), s = upPeriodeSelesai_();
  return p < s && !UP_PERIODE_ADA.some(function (x) { return String(x).slice(0, 7) > p; }) ? s : p;
}
function upPrBeda_() { return upPrPeriode_() !== String(UP_GJ.periode || "").slice(0, 7); }
function upPrJumlah_() {
  const j = { proses: 0, pcs: 0, detik: 0, line: [] };
  ((UP_PR.data || {}).line || []).forEach(function (l) {
    const n = (l.barang || []).reduce(function (t, b) { return t + b.pr.length; }, 0); if (!n) return;
    j.proses += n; j.pcs += Number(l.kurang) || 0; j.detik += Number(l.detik) || 0; j.line.push({ nama: l.n, proses: n, pcs: Number(l.kurang) || 0, detik: Number(l.detik) || 0 });
  });
  return j;
}
function upPrRp_(detik) { const t = Number((UP_PR.data || {}).tarif) || 0; return t && detik ? "Rp " + (Math.round(detik * t / 1000) * 1000).toLocaleString("id-ID") : ""; }
function upPrJam_(d) { const m = Math.max(1, Math.round(d / 60)); return m < 60 ? m + " menit" : (m < 600 ? Number((m / 60).toFixed(1)) : Math.round(m / 60)).toLocaleString("id-ID") + " jam"; }
function upPrMuat(segar) {
  const per = upPrPeriode_(); if (!per) return;
  const urut = ++UP_PR.urut; UP_PR.per = per; UP_PR.data = null; UP_PR.status = "memuat"; upPrRender_(); upLkTampil_();
  const usai = function (d, s) { if (urut !== UP_PR.urut) return; UP_PR.data = d; UP_PR.status = s; upPrRender_(); upLkTampil_(); };
  upSlipKirim_("getKurangLapor", segar ? { periode: per, segar: true } : { periode: per })
    .then(function (d) { if (!d.line) throw new Error("Server belum mengenal pemeriksaan ini."); usai(d, ""); })
    .catch(function (e) { const m = String(e && e.message || e); usai(null, /Failed to fetch|NetworkError/i.test(m) ? "Tidak sampai ke server, sambungannya terputus." : m); });
}
/** Dipanggil tiap kali langkahnya digambar: memuat hanya kalau periodenya berganti, dan yang sudah dibayar menunggu dibuka orang. */
function upPrPerlu_() {
  const per = upPrPeriode_(); if (!per || UP_PR.per === per) return;
  if (!upPrBeda_() && upLkDibayar_(UP_GJ.bayar).gajian && !UP_LK.buka.periksa) { UP_PR.urut++; UP_PR.per = ""; UP_PR.data = null; UP_PR.status = ""; return; }
  upPrMuat();
}
function upPrBuka(id) { const t = typeof rjdCariAmbil_ === "function" && rjdCariAmbil_(id || "laporan-kurang"); if (t) rjdCariKe_(t); else location.href = "/p/laporan-harian.html"; }
function upPrRender_() {
  const el = document.getElementById("up-periksa"); if (!el) return;
  const D = UP_PR.data, lagi = '<button class="up-btn up-btn-kecil up-btn-putih" type="button" id="up-pr-lagi" onclick="upPrMuat(true)">' + (D ? "Periksa ulang" : "Coba lagi") + '</button>';
  if (!D) { el.innerHTML = UP_PR.status === "memuat" ? '<p class="up-info" id="up-pr-status">Mencocokkan setoran dengan laporan harian...</p>' : UP_PR.status ? '<p class="up-galat" id="up-pr-status">' + upEsc_(UP_PR.status) + '</p>' + lagi : ''; return; }
  const j = upPrJumlah_(), rp = upPrRp_(j.detik), tak = (D.takDinilai || []).length, angka = function (v) { return Number(v).toLocaleString("id-ID"); };
  const baris = j.line.map(function (l) { return '<tr><td><b>' + upEsc_(l.nama) + '</b></td><td class="num">' + angka(l.proses) + '</td><td class="num">' + angka(l.pcs) + '</td><td class="num">' + (l.detik ? upPrJam_(l.detik) : "belum diukur") + '</td>' + (rp ? '<td class="num">' + (upPrRp_(l.detik) || "-") + '</td>' : '') + '</tr>'; }).join("");
  el.innerHTML = '<p class="up-info" id="up-pr-ket">Setoran ' + upEsc_(upRentangTeks_({ dari: D.dari, sampai: D.sampai })) + ' dicocokkan dengan laporan harian sampai ' + upEsc_(upTglPendek_(D.akhir)) + '. ' +
      (j.proses ? 'Yang belum dilaporkan belum terhitung sebagai upah borongan' + (rp ? ', kira-kira <b>' + rp + '</b>' : '') + '. Proses yang memang tidak dikerjakan, atau dikerjakan orang harian, ikut tampil. Yang dikerjakan siswa PKL dicatat pemilik atau admin di Laporan Harian, tab Kurang lapor.' : 'Semua proses yang disetor sudah dilaporkan.') +
      (tak ? ' ' + tak + ' barang belum bisa diperiksa.' : '') + '</p>' +
    (baris ? '<div class="up-tabelwrap"><table class="up-tabel up-gj-tabel" id="up-pr-tabel"><thead><tr><th>Line</th><th class="num">Proses</th><th class="num">Pcs</th><th class="num">Waktu kerja</th>' + (rp ? '<th class="num">Kira-kira upah</th>' : '') + '</tr></thead><tbody>' + baris + '</tbody></table></div>' : '') +
    '<div class="up-slip-bilah">' + (j.proses || tak ? '<button class="up-btn up-btn-kecil" type="button" id="up-pr-buka" onclick="upPrBuka()">Lihat yang kurang</button>' : '') + lagi + '</div>';
}
/** Yang sudah dibayar di periode ini: { gajian, slip }. */
function upLkDibayar_(by) {
  const g = ((by || {}).gajian || []).filter(function (x) { return x.status === "Dibayar"; });
  return { gajian: g.length, slip: g.reduce(function (t, x) { return t + (Number(x.jumlah) || 0); }, 0) };
}
/**
 * Keadaan tiap langkah: { <langkah>: { rupa: "kini" | "ok" | "cek" | "diam", tanda, ket }, berikut, kalimat }.
 * kini = bisa dikerjakan sekarang; cek = ada yang harus dilihat orang; ok = selesai; diam = belum waktunya atau tidak wajib.
 */
function upLkKeadaan_() {
  const im = UP_GJ.impor || {}, by = UP_GJ.bayar || {}, R = im.ringkas || {}, B = by.ringkas || {}, km = im.komponen, kb = im.kasbon || {}, tunggu = !UP_GJ.bayar;
  const n = function (v) { return Number(v) || 0; }, b = upLkDibayar_(by), nama = upNamaPeriode_(UP_GJ.periode), K = {};
  const dan = function (a) { return a.filter(String).join(", "); }, uang = function (v) { return upRp_(v).replace(/ /g, String.fromCharCode(160)); };   // "Rp" tidak ditinggal di ujung baris

  // 1. periksa laporan harian (PERIKSA LAPORAN). Tidak pernah jadi langkah "Berikutnya": ia memperingatkan, bukan menahan.
  const pj = upPrJumlah_(), pp = upNamaPeriode_(upPrPeriode_()), prp = upPrRp_(pj.detik), sudahBayar = b.gajian && !upPrBeda_();
  K.periksa = UP_PR.status === "memuat" ? { rupa: "diam", tanda: "Memeriksa", ket: "Mencocokkan setoran " + pp + " dengan laporan harian" }
    : UP_PR.status ? { rupa: "diam", tanda: "Belum bisa", ket: "Laporan harian " + pp + " belum bisa diperiksa" }
    : !UP_PR.data ? { rupa: "diam", tanda: "", ket: sudahBayar ? "Gajian " + pp + " sudah dibayar" : "Setoran dicocokkan dengan laporan harian" }
    : pj.proses ? { rupa: sudahBayar ? "diam" : "cek", tanda: "Perlu dicek", ket: pp + ": " + pj.proses.toLocaleString("id-ID") + " proses belum lengkap" + (prp ? ", kira-kira " + prp.replace(/ /g, String.fromCharCode(160)) : "") }
    : { rupa: "ok", tanda: "Lengkap", ket: "Laporan harian " + pp + " lengkap" };

  // Angka yang ditetapkan tetapi belum ada di HCM diperiksa di langkah Impor (di sanalah daftar orangnya). Yang membuat Bayar menolak slip
  // (kotak kuat upGjKomponen_) membuka langkah itu sendiri: dulu kotaknya selalu tampak, dan tidak boleh hilang di balik langkah "Selesai".
  const galatKm = km ? (km.galat || []).length : 0, belumIsi = km && km.ditetapkan ? n(km.kosong) : 0, bedaIsi = km && km.ditetapkan ? n(km.beda) : 0;
  K.awas = !!(galatKm || belumIsi);

  // 2. komponen gaji. Hitungan yang sudah dimuat lebih baru daripada ringkasan di jawaban impor.
  const kg = UP_KG && UP_KG.periode === UP_GJ.periode ? UP_KG : null, pn = kg ? (kg.penetapan || {}).id : (km && km.ditetapkan ? km.idPenetapan : "");
  if (pn) {
    K.komponen = galatKm ? { rupa: "cek", tanda: "Perlu dicek", ket: "Data penetapan bermasalah, lihat langkah 3" } : { rupa: "ok", tanda: "Selesai", ket: "Ditetapkan " + pn };
  } else if (!tunggu && km && km.sebelumnya && n(R.baru) + n(B.draf) > 0) {
    K.komponen = b.gajian ? { rupa: "cek", tanda: "Perlu dicek", ket: "Belum ditetapkan, padahal sebagian gajian sudah dibayar" }
      : { rupa: "kini", tanda: "Siap", ket: "Belum ditetapkan untuk " + nama + "; periode " + upNamaPeriode_(km.sebelumnya) + " ditetapkan" };
  } else K.komponen = { rupa: "diam", tanda: "Tidak wajib", ket: "Premi, hadir penuh, skill, masa kerja, bonus tim" };

  // 3. impor
  const terkunci = !im.padananAda || (im.padananGalat || []).length;
  const sela = dan([(im.kembar || []).length ? im.kembar.length + " orang berslip ganda" : "", n(R.berubah) ? R.berubah + " baris berubah di HCM" : "", n(R.ditolak) ? R.ditolak + " baris ditolak" : "", n(kb.aktif && kb.melebihi) ? kb.melebihi + " potongan melebihi sisa kasbon" : "",
    belumIsi ? belumIsi + " baris belum memuat komponen gaji di HCM" : "", bedaIsi ? bedaIsi + " baris berangka beda dari penetapan" : "", galatKm ? "data penetapan bermasalah" : ""]);
  if (terkunci) K.impor = { rupa: "cek", tanda: "Tertahan", ket: "Padanan nama belum beres, impor ditolak" };
  else if (n(R.baru)) K.impor = { rupa: "kini", tanda: "Siap", ket: R.baru + " slip baru siap diimpor" + (sela ? "; " + sela : "") };
  else if (sela) K.impor = { rupa: "cek", tanda: "Perlu dicek", ket: sela };
  else if (n(R.sudah)) K.impor = { rupa: "ok", tanda: "Selesai", ket: R.sudah + " slip sudah diimpor" };
  else K.impor = { rupa: "diam", tanda: "Belum ada", ket: "Belum ada gaji terhitung di HCM untuk " + nama };

  // 4. bayar
  const rs = upGjRingkasSemua_(by, "");
  if (tunggu) K.bayar = { rupa: "diam", tanda: "Memuat", ket: "Memeriksa slip yang siap dibayar" };
  else if (n(B.ditahan)) K.bayar = { rupa: "kini", tanda: "Siap", ket: B.ditahan + " slip menunggu tambal: kasnya sudah tercatat, slipnya belum ditandai" };
  else if (n(B.siap)) K.bayar = { rupa: "kini", tanda: "Siap", ket: B.siap + " slip siap dibayar, " + uang(rs.bank + rs.tunai) };
  else if (n(B.draf)) K.bayar = { rupa: "cek", tanda: "Perlu dicek", ket: B.draf + " slip belum bisa dibayar" };
  else if (b.gajian && !n(R.baru)) K.bayar = { rupa: "ok", tanda: "Selesai", ket: b.slip + " slip dibayar dalam " + b.gajian + " gajian" };
  else K.bayar = { rupa: "diam", tanda: "Menunggu", ket: b.gajian ? b.slip + " slip sudah dibayar; sisanya menunggu impor" : "Sesudah impor" };

  const urut = ["komponen", "impor", "bayar"]; K.berikut = tunggu ? "" : urut.filter(function (k) { return K[k].rupa === "kini"; })[0] || "";   // belum lengkap diketahui: jangan mengajak ke langkah yang salah
  // 5. cetak
  if (tunggu) K.cetak = { rupa: "diam", tanda: "Memuat", ket: "Slip bisa dicetak sesudah dibayar" };
  else if (!b.gajian) K.cetak = { rupa: "diam", tanda: "Menunggu", ket: "Slip bisa dicetak sesudah dibayar" };
  else { K.cetak = { rupa: "kini", tanda: "Siap", ket: b.slip + " slip bisa dicetak" }; if (!K.berikut) K.berikut = "cetak"; }

  const nomor = function (k) { return UP_LANGKAH.findIndex(function (l) { return l[0] === k; }) + 1; };
  const cek = urut.filter(function (k) { return K[k].rupa === "cek"; }), sebut = (K.periksa.rupa === "cek" && !upPrBeda_() ? ["periksa"] : []).concat(cek), ajak = { komponen: "tetapkan komponen gaji", impor: "impor " + n(R.baru) + " slip dari HCM",
    bayar: n(B.ditahan) ? "tambal " + B.ditahan + " slip yang pembayarannya terputus" : "bayar " + n(B.siap) + " slip, " + uang(rs.bank + rs.tunai), cetak: "cetak slip" };
  if (K.berikut) K[K.berikut].tanda = "Berikutnya";
  K.kalimat = (K.berikut ? "Berikutnya: " + ajak[K.berikut] : cek.length ? "" : K.impor.ket) +
    (sebut.length ? (K.berikut || !cek.length ? ". " : "") + "Perlu dicek: langkah " + sebut.map(nomor).join(", ").replace(/, (\d+)$/, " dan $1") : "") +
    (K.periksa.rupa === "cek" && upPrBeda_() ? ". Sebelum menghitung " + pp + ": langkah 1" : "");
  if (tunggu) K.kalimat = K.impor.ket + ". Memeriksa slip yang siap dibayar...";
  K.tunggu = tunggu; K.buka = K.berikut || cek[0] || "impor";
  return K;
}
/** Kepala, tanda, dan bukaan tiap langkah. Selama Gajian dimuat atau gagal, selain komponen semuanya tertutup dan tidak bisa dibuka. */
function upLkTampil_() {
  if (!document.getElementById("up-langkah")) return;
  const K = UP_GJ && !UP_GJ_STATUS ? upLkKeadaan_() : null;
  if (K && !K.tunggu) {   // langkah berikutnya baru dibuka sesudah pratinjau bayar datang; yang sedang terbuka tidak ditutup selagi menunggu
    const kunci = UP_GJ.periode + "|" + K.berikut + "|" + K.awas;
    if (UP_LK.kunci !== kunci) {
      // komponen gaji yang sedang dikerjakan tidak ditutup: sesudah Tetapkan, angkanya masih harus disalin ke HCM
      const tetap = !!UP_LK.buka.komponen && !!(UP_KG || UP_KG_STATUS || UP_KG_TUNGGU), periksa = !!UP_LK.buka.periksa, sela = UP_LK.sela || {};
      UP_LK = { kunci: kunci, buka: {} }; UP_LK.buka[K.buka] = true; if (K.awas) UP_LK.buka.impor = true; if (tetap) UP_LK.buka.komponen = true; if (periksa) UP_LK.buka.periksa = true;
      Object.keys(sela).forEach(function (k) { UP_LK.buka[k] = sela[k]; });   // dibuka atau ditutup orang selagi pratinjau bayar dimuat
    }
  }
  UP_LANGKAH.forEach(function (l) {
    const k = l[0], x = K ? K[k] : { rupa: "diam", tanda: "", ket: k === "komponen" ? "Premi, hadir penuh, skill, masa kerja, bonus tim" : "" }, buka = !!UP_LK.buka[k] && (!!K || k === "komponen");
    const el = document.getElementById("up-lk-" + k), kepala = el.firstChild, tanda = el.querySelector(".up-lk-tanda");
    el.className = "up-lk up-lk-r-" + x.rupa + (K && K.berikut === k ? " up-lk-berikut" : "") + (buka ? " buka" : "");
    el.querySelector(".up-lk-ket").textContent = x.ket;
    tanda.textContent = x.tanda; tanda.classList.toggle("hidden", !x.tanda);
    kepala.disabled = !K && k !== "komponen"; kepala.setAttribute("aria-expanded", String(buka));
    el.lastChild.classList.toggle("hidden", !buka);
  });
  if (K) {
    const kal = document.getElementById("up-gj-berikut"), titik = document.getElementById("up-gj-titik");
    if (kal) kal.textContent = K.kalimat;
    if (titik) titik.innerHTML = UP_LANGKAH.map(function (l) { const x = K[l[0]]; return '<i class="' + (x.rupa === "kini" && K.berikut !== l[0] ? "diam" : x.rupa) + '"></i>'; }).join("");
  }
  // Gajian gagal dimuat: komponen tetap dihitung (rutenya sendiri), dengan periode yang dipilih atau yang terbaru menurut server
  if (UP_KG_TUNGGU && (K || (UP_GJ_STATUS && UP_GJ_STATUS !== "memuat"))) { UP_KG_TUNGGU = false; upKgMuat(K ? UP_GJ.periode : UP_PERIODE); }
}
function upLkKlik(k) {
  UP_LK.buka[k] = !UP_LK.buka[k];
  if (UP_GJ && !UP_GJ_STATUS && !UP_GJ.bayar) { UP_LK.sela = UP_LK.sela || {}; UP_LK.sela[k] = UP_LK.buka[k]; }
  if (k === "komponen" && UP_LK.buka[k] && !UP_KG && !UP_KG_STATUS) { UP_KG_TUNGGU = true; upKgRender_(); }
  if (k === "periksa" && UP_LK.buka[k] && UP_GJ && !UP_GJ_STATUS) upPrPerlu_();
  upLkTampil_();
}
/** Langkah diminta dari luar (tautan #komponen, hasil Cari, tab lama): dibuka, dan komponen langsung dihitung begitu periodenya diketahui. */
function upLkMinta_(k) {
  UP_LK.buka[k] = true;
  if (k === "komponen" && !UP_KG && !UP_KG_STATUS) UP_KG_TUNGGU = true;
}
/** Judul kolom ditempel ke tiap sel, dibaca CSS sebagai label saat tabel berubah jadi kartu di HP (.up-hp). Dibaca dari kepala tabelnya
 *  sendiri supaya kolom baru tidak perlu menulis labelnya dua kali. */
function upLabelSel_(akar) {
  Array.prototype.forEach.call(akar ? akar.querySelectorAll("table.up-hp") : [], function (t) {
    const j = Array.prototype.map.call(t.querySelectorAll("thead th"), function (h) { return h.textContent.trim(); });
    Array.prototype.forEach.call(t.tBodies[0] ? t.tBodies[0].rows : [], function (r) {
      if (r.cells.length === j.length) Array.prototype.forEach.call(r.cells, function (c, i) { if (j[i]) c.setAttribute("data-l", j[i]); });
    });
  });
}
/** Angka ringkas: yang dipakai memutuskan jadi kotak, sisanya dilipat. Butir = [label, angka jadi HTML, kelas kotak, keterangan kecil]. */
function upAngka_(id, utama, sisa) {
  return '<div id="' + id + '"><div class="up-ringkas">' + utama.map(function (x) { return '<div class="up-kotak' + (x[2] ? ' ' + x[2] : '') + '"><span>' + x[0] + '</span><b>' + x[1] + '</b>' + (x[3] ? '<span>' + x[3] + '</span>' : '') + '</div>'; }).join("") + '</div>' +
    (sisa.length ? '<details class="up-sisa"><summary>Angka lain</summary><div class="up-slip-ringkas">' + sisa.map(function (x) { return '<span>' + x[0] + '<b>' + x[1] + '</b></span>'; }).join("") + '</div></details>' : '') + '</div>';
}

function upGjRender_() {
  if (!upLkKerangka_()) return;
  upPeriodeTampil_();
  const el = document.getElementById("up-gj-kepala"), tulis = function (k, h) { const w = document.getElementById("up-lk-isi-" + k); w.innerHTML = h; upLabelSel_(w); };
  const kosongkan = function () { ["impor", "bayar", "cetak"].forEach(function (k) { tulis(k, ""); }); upLkTampil_(); };   // keadaan sebelum tulisan tidak boleh tampil sesudah tulisan
  if (UP_GJ_STATUS) {
    const memuat = UP_GJ_STATUS === "memuat";
    el.innerHTML = '<div class="up-kartu up-gj-tunggu"><p class="' + (memuat ? 'up-info' : 'up-galat') + '" id="up-gj-status">' + upEsc_(memuat ? "Memuat gajian" + (UP_GJ_TUJU ? " " + upNamaPeriode_(UP_GJ_TUJU) : "") + "..." : UP_GJ_STATUS) + '</p>' +
      (memuat ? '' : '<button class="up-btn up-btn-kecil up-btn-putih" type="button" onclick="upGjMuat(UP_GJ_TUJU)">Coba lagi</button>') + '</div>';
    kosongkan(); return;
  }
  if (!UP_GJ) {
    el.innerHTML = '<div class="up-kartu up-gj-tunggu"><p class="up-info">Gaji dihitung di sheet HCM. Di sini: <b>Impor</b> jadi slip (Buku Gaji), <b>Bayar</b> per tanggal bayar HCM (Buku Kas per kategori + pengembalian kasbon), dan <b>Batal</b> per gajian.</p>' +
      '<button id="up-gj-buka" class="up-btn" type="button" onclick="upGjMuat(UP_PERIODE)">Buka gajian</button></div>';
    kosongkan(); return;
  }
  const im = UP_GJ.impor || {}, by = UP_GJ.bayar || {}, R = im.ringkas || {}, B = by.ringkas || {}, kunci = UP_GJ_SIBUK ? ' disabled' : '';
  const rp = function (v) { return upRp_(Number(v) || 0); };
  const pesan = '<div id="up-gj-pesan" class="up-slip-pesan' + (UP_GJ_PESAN ? (UP_GJ_PESAN.galat ? ' up-galat' : ' up-slip-ok') : '') + '">' + (UP_GJ_PESAN ? upEsc_(UP_GJ_PESAN.teks) : '') + '</div>';
  // v451: tombol Batalkan slip di baris yang bermasalah (impor: "berubah"; bayar: "ditolak") -- lihat upGjBatalSlip.
  const tombolBatalSlip = function (o) {
    return o.idSlip ? '<button class="up-btn up-btn-kecil up-btn-putih up-btn-bahaya up-gj-batal-slip" type="button" onclick="upGjBatalSlip(\'' + upGjJs_(o.idSlip) + '\', \'' + upGjJs_(o.nama) + '\'' + (o.kembar ? ', true' : '') + ')"' + kunci + '>Batalkan slip</button>' : '';
  };
  // ---- langkah 3: impor
  let awasImpor = "";
  if (!im.padananAda) awasImpor += '<div class="up-waspada" id="up-gj-padanan-awas"><b>Sheet SD Padanan Nama Gaji belum ada</b> -- impor ditolak server. Jalankan <b>siapkanPadananNamaGaji()</b> (berkas gaji-hcm.js) dari editor Apps Script; di sana subkon seperti Ratnawati dikecualikan.</div>';
  if ((im.padananGalat || []).length) awasImpor += '<div class="up-waspada" id="up-gj-padanan-galat"><b>Ejaan nama di Data Master bermasalah</b> -- impor ditolak: ' + upEsc_(im.padananGalat.join("; ")) + '</div>';
  // 31 Des 2026 (gs >= @593): satu baris HCM seharusnya satu slip. Bayar menolak semuanya sampai sisa satu; yang dibatalkan tetap pilihan orang.
  const kembar = im.kembar || [];
  if (kembar.length) awasImpor += '<div class="up-waspada" id="up-gj-kembar-awas"><b>' + kembar.length + ' orang punya lebih dari satu slip untuk gaji yang sama</b>. Bayar menolaknya supaya tidak terbayar dua kali. Batalkan di langkah 4 sampai sisa satu per orang:<ul>' +
    kembar.map(function (x) { const ada = (x.slip || []).filter(function (s) { return s.status === "Dibayar"; }).length; return '<li data-gaji="' + upEsc_(x.idGaji) + '">' + upEsc_(x.nama) + ' (' + upEsc_(x.idGaji) + '): ' + (x.slip || []).length + ' slip' + (ada ? ', ' + ada + ' sudah dibayar' : '') + '</li>'; }).join("") + '</ul></div>';
  if ((im.namaGanda || []).length) awasImpor += '<div class="up-waspada up-waspada-lembut" id="up-gj-ganda"><b>' + im.namaGanda.length + ' nama muncul dua kali</b> di periode ini (tidak ditolak -- periksa apakah memang dua orang): ' +
    im.namaGanda.map(function (g) { return upEsc_(g.kunci) + ' (' + upEsc_((g.baris || []).join(" | ")) + ')'; }).join("; ") + '</div>';
  // v450 (butuh gs >= @484): Buku Kasbon menandai potongan HCM yang melebihi sisa kasbon / beda dari usulan. Impor TIDAK ditolak
  // (Buku Gaji tetap lengkap); yang melebihi ditolak di Bayar, jadi tandanya ditaruh di SINI, sebelum tombol Impor -- di blok Bayar ia
  // baru terbaca sesudah slipnya terlanjur diimpor. Diam selama Buku Kasbon belum aktif (server mengirim aktif:false).
  const kb = im.kasbon || {};
  if (kb.aktif && (kb.baris || []).length) {
    const judulKb = [kb.melebihi ? kb.melebihi + ' orang potongannya MELEBIHI sisa kasbon' : '', kb.bedaUsulan ? kb.bedaUsulan + ' orang beda dari usulan' : ''].filter(String).join(', ');
    awasImpor += '<div class="up-waspada' + (kb.melebihi ? '' : ' up-waspada-lembut') + '" id="up-gj-kasbon-awas"><b>Buku Kasbon: ' + upEsc_(judulKb) + '</b>' +
      (kb.melebihi ? ' -- Bayar gajian akan menolak slipnya. Betulkan Potongan di sheet HCM (kalau slipnya sudah diimpor: batalkan slip, lalu impor ulang).' : ' -- tidak ditolak; periksa apakah memang disengaja.') +
      upGjKasbonTabelHtml_(kb.baris) + '</div>';
  }
  awasImpor += upGjKomponenHtml_(im.komponen, R, B);   // v458: komponen gaji yang DITETAPKAN vs isi HCM
  const masalah = function (nama, v) { return Number(v) ? [[nama, v, "up-kotak-cek"]] : []; }, lainnya = function (nama, v) { return Number(v) ? [] : [[nama, 0]]; };
  const ringImpor = upAngka_("up-gj-ringkas-impor", [["Baru", R.baru || 0], ["Sudah diimpor", R.sudah || 0]].concat(masalah("Berubah", R.berubah), masalah("Ditolak", R.ditolak), [["Netto", rp(R.netto), "up-kotak-utama"]]),
    [["Baris HCM", R.baris || 0]].concat(lainnya("Berubah", R.berubah), lainnya("Ditolak", R.ditolak), [["Dikecualikan", R.dikecualikan || 0], ["Nol", R.nol || 0], ["Bruto", rp(R.bruto)], ["Potongan kasbon", rp(R.potongan)]]));
  const tombolImpor = '<button id="up-gj-impor" class="up-btn up-btn-kecil" type="button" onclick="upGjImpor()"' + (UP_GJ_SIBUK || !R.baru || !im.padananAda || (im.padananGalat || []).length ? ' disabled' : '') + '>' +
    (UP_GJ_SIBUK ? 'Mengirim...' : 'Impor ' + (R.baru || 0) + ' slip baru') + '</button>';
  const masalahImpor = (im.baris || []).filter(function (o) { return o.status === "ditolak" || o.status === "berubah" || o.status === "dikecualikan"; });
  const tabelImpor = masalahImpor.length ? '<div class="up-tabelwrap"><table class="up-tabel up-gj-tabel up-hp" id="up-gj-tabel-impor"><thead><tr><th>ID Gaji</th><th>Nama</th><th>Divisi</th><th class="num">Total</th><th>Status</th><th>Sebab</th><th></th></tr></thead><tbody>' +
    masalahImpor.map(function (o) { return '<tr data-gaji="' + upEsc_(o.idGaji) + '"><td><span class="up-rek">' + upEsc_(o.idGaji || "-") + '</span></td><td>' + upEsc_(o.nama) + '</td><td>' + upEsc_(o.divisi) + '</td><td class="num">' + rp(o.total) + '</td><td>' + upEsc_(o.status) + '</td><td class="up-gj-sebab">' + upEsc_((o.sebab || []).join("; ")) + '</td>' +
      '<td class="up-slip-aksi">' + (o.status === "berubah" && o.statusSlip === "Draf" ? tombolBatalSlip(o) : '') + '</td></tr>'; }).join("") +
    '</tbody></table></div>' : '';
  const nSlip = (R.sudah || 0) + (R.berubah || 0);
  const lihatSlip = nSlip ? '<button id="up-gj-lihat-slip" class="up-btn up-btn-kecil up-btn-putih" type="button" onclick="upGjLihatSlip()">Lihat ' + nSlip + ' slip periode ini</button>' : '';
  const blokImpor = '<div class="up-gj-blok" id="up-gj-blok-impor">' + awasImpor + ringImpor + '<div class="up-slip-bilah">' + tombolImpor + lihatSlip + '</div>' + tabelImpor + '</div>';
  // ---- kepala
  const kepala = function () {
    el.innerHTML = '<div class="up-maju" id="up-gj-maju"><div class="up-maju-teks"><b>Gajian ' + upEsc_(upNamaPeriode_(UP_GJ.periode)) + '</b><span id="up-gj-berikut"></span></div><div class="up-maju-titik" id="up-gj-titik" aria-hidden="true"></div>' +
      '<button class="up-btn up-btn-kecil up-maju-muat" type="button" onclick="upGjMuat(\'' + upGjJs_(UP_GJ.periode) + '\')"' + kunci + '>Muat ulang</button></div>' + pesan;
  };
  if (!UP_GJ.bayar) {   // pratinjau bayar belum datang: tidak ada tombol Bayar, Batal gajian, atau Cetak dari keadaan sebelumnya
    const muat = '<p class="up-info up-gj-memuat">Memeriksa slip yang siap dibayar...</p>';
    kepala(); tulis("impor", blokImpor); tulis("bayar", muat); tulis("cetak", muat); upLkTampil_(); return;
  }
  // ---- langkah 4: bayar
  const akunPilih = upGjAkunAwal_(by), gajianLain = upGjAkunGajianLain_(by);
  const akunBeda = !!(akunPilih && gajianLain && gajianLain.akun !== akunPilih);
  const pilihAkun = '<label>Akun kas (uangnya keluar dari)<select id="up-gj-akun" onchange="upGjPilihAkun(this.value)"' + kunci + (akunPilih ? '' : ' class="up-gj-akun-kosong"') + '>' +
    (akunPilih ? '' : '<option value="" selected>-- pilih akun --</option>') +
    upGjAkunBank_(by).map(function (a) { return '<option value="' + upEsc_(a.kode) + '"' + (a.kode === akunPilih ? ' selected' : '') + '>' + upEsc_(a.kode + " - " + a.nama) + '</option>'; }).join("") + '</select></label>' +
    (akunBeda ? '<div class="up-waspada up-gj-akun-awas" id="up-gj-akun-beda"><b>Akun terpilih ' + upEsc_(akunPilih) + ', padahal gajian ' + upEsc_(upTglPendek_(gajianLain.tanggal)) + ' periode ini dibayar dari ' + upEsc_(gajianLain.akun) + '.</b> Lanjutkan hanya kalau memang dari akun berbeda.</div>'
      : (gajianLain ? '<div class="up-info up-gj-akun-ket" id="up-gj-akun-ket">Mengikuti gajian ' + upEsc_(upTglPendek_(gajianLain.tanggal)) + ' periode ini (' + upEsc_(gajianLain.akun) + ').</div>'
        : (akunPilih ? '' : '<div class="up-info up-gj-akun-ket" id="up-gj-akun-ket">Belum ada gajian periode ini -- pilih akun yang benar-benar membayar.</div>')));
  const rs = upGjRingkasSemua_(by, akunPilih);
  const ringBayar = upAngka_("up-gj-ringkas-bayar", [["Siap dibayar", B.siap || 0]].concat(masalah("Belum bertanggal bayar", B.belum), masalah("Ditolak", B.ditolak), masalah("Menunggu tambal", B.ditahan),
      rs.adaTunai ? [["Keluar tunai", rp(rs.tunai)]] : [], rs.adaBank ? [["Keluar dari bank", rp(rs.bank), "up-kotak-utama"]] : []),
    [["Slip Draf", B.draf || 0]].concat(lainnya("Belum bertanggal bayar", B.belum), lainnya("Ditolak", B.ditolak), lainnya("Menunggu tambal", B.ditahan)));
  const awasTahan = B.ditahan ? '<div class="up-waspada" id="up-gj-tahan-awas"><b>' + B.ditahan + ' slip menunggu tambal</b> -- kas gajiannya sudah tertulis tapi slipnya belum ditandai (pembayaran sebelumnya terputus). ' +
    '<button id="up-gj-pulihkan" class="up-btn up-btn-kecil" type="button" onclick="upGjPulihkan()"' + kunci + '>Tambal sekarang</button></div>' : '';
  const lain = by.kasGajiLain || {};
  const akunTunai = String(by.akunTunai || ""), tglDigambar = {};
  const barisGrup = (by.grup || []).map(function (g) {
    const tgl = String(g.tanggal || ""), tunai = g.cara === "tunai", tJs = upGjJs_(tgl);
    // peringatan "kas gaji tanpa slip" milik TANGGAL: digambar sekali, di baris pertama tanggal itu (kelompok bank & tunai berbagi tanggal)
    const dobel = tglDigambar[tgl] ? [] : (lain[tgl] || []); tglDigambar[tgl] = true;
    const kat = Object.keys(g.perKategori || {}).sort().map(function (k) { return upEsc_(k) + ' ' + rp(g.perKategori[k]); }).join("<br>");
    const peringatan = dobel.length ? '<div class="up-gj-dobel"><b>Tanggal ini sudah punya ' + dobel.length + ' baris kas gaji TANPA slip</b>: ' + dobel.map(function (t) { return upEsc_(t.id) + ' ' + upEsc_(t.kategori) + ' ' + rp(t.jumlah) + (t.keterangan ? ' (' + upEsc_(t.keterangan) + ')' : ''); }).join("; ") +
      '. Kalau itu gajian yang sama (dicatat global), batalkan barisnya di Buku Kas dulu.<label class="up-gj-konfirmasi-label"><input type="checkbox" class="up-gj-konfirmasi" data-tanggal="' + upEsc_(tgl) + '"> Sudah kuperiksa: itu BUKAN gajian ini, tetap bayar</label></div>' : '';
    if (tunai) {   // kelompok TUNAI: akunnya bukan pilihan -- kas tunai. Tombolnya tidak bergantung pada <select> akun bank.
      return '<tr data-tanggal="' + upEsc_(tgl) + '" data-cara="tunai" class="up-gj-baris-tunai"><td><b>' + upEsc_(tgl) + '</b> <span class="up-tag up-tag-tunai">tunai</span>' + peringatan + '</td><td class="num">' + g.jumlah + '</td><td class="num">' + kat + '</td><td class="num">' + rp(g.potongan) + '</td>' +
        '<td class="num up-gj-bank"><b>' + rp(g.release) + '</b><div class="up-sub up-gj-tabung">dari kas tunai' + (akunTunai ? ' ' + upEsc_(akunTunai) : '') + ', bukan bank</div></td>' +
        '<td class="num">' + rp(g.selisih) + '</td>' +
        '<td class="up-slip-aksi"><button class="up-btn up-btn-kecil up-gj-bayar up-gj-bayar-tunai" type="button" onclick="upGjBayar(\'' + tJs + '\', \'tunai\')"' + (UP_GJ_SIBUK || !akunTunai ? ' disabled' : '') + '>' +
          (UP_GJ_SIBUK ? 'Mengirim...' : (akunTunai ? '<span>Bayar tunai</span> <span class="up-gj-bayar-akun">dari ' + upEsc_(akunTunai) + '</span>' : 'Akun tunai?')) + '</button></td></tr>';
    }
    return '<tr data-tanggal="' + upEsc_(tgl) + '" data-cara="bank"><td><b>' + upEsc_(tgl) + '</b>' + peringatan + '</td><td class="num">' + g.jumlah + '</td><td class="num">' + kat + '</td><td class="num">' + rp(g.potongan) + '</td>' +
      // v452 (gs >= @485): Release yang DITABUNG tidak keluar dari bank -- angka tebalnya yang benar-benar keluar (g.bank), rinciannya di bawah
      '<td class="num up-gj-bank"><b>' + rp(g.titipan ? g.bank : g.release) + '</b>' + (g.titipan ? '<div class="up-sub up-gj-tabung">Release ' + rp(g.release) + ' &#8722; ditabung ' + rp(g.titipan) + ' (' + (g.orangTitipan || 0) + ' orang)</div>' : '') + '</td>' +
      '<td class="num">' + rp(g.selisih) + '</td>' +
      '<td class="up-slip-aksi"><button class="up-btn up-btn-kecil up-gj-bayar' + (akunBeda ? ' up-gj-bayar-beda' : '') + '" type="button" onclick="upGjBayar(\'' + tJs + '\')"' + (UP_GJ_SIBUK || !akunPilih ? ' disabled' : '') + '>' +
        (UP_GJ_SIBUK ? 'Mengirim...' : (akunPilih ? '<span>Bayar</span> <span class="up-gj-bayar-akun">dari ' + upEsc_(akunPilih) + '</span>' : 'Pilih akun dulu')) + '</button></td></tr>';
  }).join("");
  const tabelGrup = (by.grup || []).length
    ? '<div class="up-tabelwrap"><table class="up-tabel up-gj-tabel up-hp" id="up-gj-tabel-bayar"><thead><tr><th>Tanggal bayar HCM</th><th class="num">Slip</th><th class="num">Keluar per kategori</th><th class="num">Potongan kasbon</th><th class="num">Keluar (Release)</th><th class="num">Pembulatan</th><th></th></tr></thead><tbody>' + barisGrup + '</tbody></table></div>'
    : '<p class="up-info" id="up-gj-bayar-kosong">Tidak ada slip yang siap dibayar untuk periode ini' + (B.draf ? ' -- lihat sebabnya di bawah.' : (R.baru ? ' -- impor dulu.' : '.')) + '</p>';
  const tertinggal = (by.slip || []).filter(function (o) { return o.status !== "siap"; });
  // v451: slip yang DITOLAK bisa dibatalkan di baris ini juga (tombolBatalSlip) -- "belum" (HCM belum lengkap) tidak:
  // obatnya melengkapi HCM, bukan membatalkan slip.
  const tabelTinggal = tertinggal.length ? '<div class="up-gj-subket">Slip yang belum bisa dibayar:</div><div class="up-tabelwrap"><table class="up-tabel up-gj-tabel up-hp" id="up-gj-tabel-tinggal"><thead><tr><th>ID Gaji</th><th>Nama</th><th>Bagian</th><th class="num">Netto</th><th>Status</th><th>Sebab</th><th></th></tr></thead><tbody>' +
    tertinggal.map(function (o) { return '<tr data-gaji="' + upEsc_(o.idGaji) + '"><td><span class="up-rek">' + upEsc_(o.idGaji) + '</span></td><td>' + upEsc_(o.nama) + '</td><td>' + upEsc_(o.bagian) + '</td><td class="num">' + rp(o.netto) + '</td><td>' + upEsc_(o.status) + '</td><td class="up-gj-sebab">' + upEsc_((o.sebab || []).join("; ")) + '</td>' +
      '<td class="up-slip-aksi">' + (o.status === "ditolak" ? tombolBatalSlip(o) : '') + '</td></tr>'; }).join("") +
    '</tbody></table></div>' : '';
  // v452 (gs >= @485): gaji yang DITABUNG (Keterangan HCM persis "Ditabung") -- siapa & berapa disebut sebelum tombol Bayar; keterangan
  // yang hanya MIRIP diperlakukan ditransfer dan diperingatkan (server tidak menebak).
  const ditabung = (by.slip || []).filter(function (o) { return o.status === "siap" && o.titipan > 0; });
  const infoTabung = ditabung.length ? '<div class="up-waspada up-waspada-lembut" id="up-gj-tabung-info"><b>' + ditabung.length + ' slip DITABUNG</b> (Keterangan HCM "Ditabung") -- tidak keluar dari bank, masuk titipan gaji. Saldonya di <a href="/p/kas.html#kasbon">tab Kasbon halaman Kas</a>.' +
    upGjDaftarOrangHtml_(ditabung, "titipan", "up-gj-tabung-daftar") + '</div>' : '';
  const mirip = by.titipanMirip || [];
  const awasMirip = mirip.length ? '<div class="up-waspada" id="up-gj-mirip-awas"><b>' + mirip.length + ' baris HCM berketerangan MIRIP "Ditabung" tapi tidak persis</b> -- diperlakukan DITRANSFER (keluar dari bank): ' +
    mirip.map(function (m) { return upEsc_(m.nama) + ' (' + upEsc_(m.idGaji) + ') "' + upEsc_(m.keterangan) + '"'; }).join("; ") + '. Kalau maksudnya ditabung, tulis Keterangan persis <b>Ditabung</b> di HCM lalu Muat ulang.</div>' : '';
  // v454 (gs >= @486): slip TUNAI (Keterangan HCM persis Tunai/Cash) & keterangan yang hanya mirip
  const slipTunai = (by.slip || []).filter(function (o) { return o.status === "siap" && o.cara === "tunai"; });
  const infoTunai = slipTunai.length ? '<div class="up-waspada up-waspada-lembut" id="up-gj-tunai-info"><b>' + slipTunai.length + ' slip TUNAI</b> (Keterangan HCM "Tunai" / "Cash") -- keluar dari kas tunai' + (akunTunai ? ' <b>' + upEsc_(akunTunai) + '</b>' : '') + ', bukan dari bank.' +
    (akunTunai ? '' : ' <b>Akun kas tunai belum bisa ditentukan</b> (tidak ada, atau lebih dari satu rekening kas tunai di Data Master) -- kelompok tunai belum bisa dibayar.') +
    upGjDaftarOrangHtml_(slipTunai, "release", "up-gj-tunai-daftar") + '</div>' : '';
  const miripTunai = by.tunaiMirip || [];
  const awasMiripTunai = miripTunai.length ? '<div class="up-waspada" id="up-gj-mirip-tunai"><b>' + miripTunai.length + ' baris HCM berketerangan MIRIP "Tunai" tapi tidak persis</b> -- diperlakukan DITRANSFER (keluar dari bank): ' +
    miripTunai.map(function (m) { return upEsc_(m.nama) + ' (' + upEsc_(m.idGaji) + ') "' + upEsc_(m.keterangan) + '"'; }).join("; ") + '. Kalau maksudnya tunai, tulis Keterangan persis <b>Tunai</b> di HCM lalu Muat ulang.</div>' : '';
  // Bayar semua: hanya kalau server mengenalnya (mengirim akunTunai) dan ada lebih dari satu kelompok
  const bisaSemua = by.akunTunai !== undefined && rs.kelompok.length > 1;
  const semuaMati = UP_GJ_SIBUK || (rs.adaBank && !akunPilih) || (rs.adaTunai && !akunTunai);
  const tombolSemua = !bisaSemua ? '' : '<button id="up-gj-semua" class="up-btn up-gj-semua" type="button" onclick="upGjBayarSemua()"' + (semuaMati ? ' disabled' : '') + '>' +
    (UP_GJ_SIBUK ? 'Mengirim...' : 'Bayar semua (' + rs.kelompok.length + ' kelompok, ' + rs.slip + ' slip)') + '</button>' +
    '<span class="up-sub up-gj-semua-ket" id="up-gj-semua-ket">' + (rs.adaBank ? 'bank ' + rp(rs.bank) : '') + (rs.adaBank && rs.adaTunai ? ' &#183; ' : '') + (rs.adaTunai ? 'tunai ' + rp(rs.tunai) : '') + (rs.titipan ? ' &#183; ditabung ' + rp(rs.titipan) : '') + '</span>';
  const blokBayar = '<div class="up-gj-blok" id="up-gj-blok-bayar">' + (B.draf || B.siap || B.ditahan ? ringBayar : '') + awasTahan + awasMirip + awasMiripTunai + infoTabung + infoTunai + ((by.grup || []).length || B.ditahan ? '<div class="up-slip-bilah up-gj-bilah-bayar">' + pilihAkun + tombolSemua + '</div>' : '') + tabelGrup + tabelTinggal + '</div>';
  const gajian = by.gajian || [];
  const blokGajian = '<div class="up-gj-blok" id="up-gj-blok-gajian"><div class="up-gj-subjudul">Gajian periode ini</div>' + (gajian.length
    ? '<div class="up-tabelwrap"><table class="up-tabel up-gj-tabel up-hp" id="up-gj-tabel-gajian"><thead><tr><th>ID Gajian</th><th>Tanggal</th><th>Akun</th><th class="num">Slip</th><th class="num">Keluar dari bank</th><th class="num">Potongan kasbon</th><th>Status</th><th></th></tr></thead><tbody>' +
      gajian.map(function (x) {
        const batal = x.status !== "Dibayar";
        return '<tr data-gajian="' + upEsc_(x.idGajian) + '" class="' + (batal ? 'up-slip-batal' : 'up-slip-dibayar') + '"><td><span class="up-rek">' + upEsc_(x.idGajian) + '</span></td><td class="up-gj-tgl">' + upEsc_(x.tanggal) + '</td><td>' + upEsc_(x.akun) + '</td><td class="num">' + x.jumlah + '</td><td class="num up-gj-bank">' + rp(x.release - (x.titipan || 0)) + (x.titipan ? '<div class="up-sub up-gj-tabung">ditabung ' + rp(x.titipan) + '</div>' : '') + '</td><td class="num">' + rp(x.potongan) + '</td>' +
          '<td class="up-slip-st">' + upEsc_(x.status) + '</td><td class="up-slip-aksi">' + (batal ? '' : upGjTautSlip_(x.idGajian, "Cetak slip") + ' <button class="up-btn up-btn-kecil up-btn-putih up-btn-bahaya" type="button" onclick="upGjBatal(\'' + upGjJs_(x.idGajian) + '\')"' + kunci + '>Batal gajian</button>') + '</td></tr>';
      }).join("") + '</tbody></table></div>'
    : '<p class="up-info" id="up-gj-gajian-kosong">Belum ada gajian yang dibayar untuk periode ini.</p>') + '</div>';
  // ---- langkah 5: cetak
  const blokCetak = gajian.some(function (x) { return x.status === "Dibayar"; }) ? '<div class="up-slip-bilah up-gj-bilah-slip" id="up-gj-bilah-slip">' + upGjTautSlip_("", "Cetak semua slip periode ini") +
    '<span class="up-sub">Hanya slip yang sudah dibayar. Di halaman cetak, tiap slip bisa dicetak sendiri atau diunduh sebagai gambar. Slip satu gajian saja: tombol Cetak slip di langkah 4.</span></div>'
    : '<p class="up-info">Belum ada slip yang dibayar untuk periode ini.</p>';
  kepala(); tulis("impor", blokImpor); tulis("bayar", blokBayar + blokGajian); tulis("cetak", blokCetak);
  upPrPerlu_(); upLkTampil_();
}


/* ============================================================================
 * v456 (butuh gs >= @488) -- KOMPONEN GAJI (komponen-gaji.js); tab sendiri sampai v567, sejak 24 Des 2026 satu langkah di tab Gajian. Femri 30 Nov 2026: produktivitas, kehadiran, kedisiplinan,
 * skill, kontribusi masuk hitungan gaji; angka usulan disimulasikan lalu "ok, lanjutkan".
 * Gaji tetap DIHITUNG di HCM. Tab ini menghitung DUA angka per baris HCM dari absensi, laporan harian, hasil potong dan surat
 * jalan -- Penyesuaian (koreksi hari setengah, <= 0) dan Tambahan (premi tepat waktu + hadir penuh + skill + masa kerja + bonus tim)
 * -- lalu MENETAPKANNYA (beku, berjejak). Memasukkannya ke HCM dikerjakan orang; kolom "Di HCM" memperlihatkan baris mana yang
 * sudah cocok. Tidak ada yang berubah di gajian sampai angka itu ada di HCM.
 *   Muat     -- getKomponenGaji (nol tulis, +-45 detik: membaca arsip absensi & laporan harian). Dimuat saat tab PERTAMA dibuka.
 *   Tetapkan -- tetapkanKomponenGaji { periode, sidik }: server menolak kalau hitungannya sudah beda dari yang tampil (sidik), kalau
 *               ada galat data, periode belum selesai, atau ada hari kerja SEPI yang belum dinyatakan Libur / Kerja di SD Kalender
 *               Kerja. Sebabnya ditampilkan di bawah tombol, tombolnya mati -- tombol yang pasti ditolak tidak ditawarkan.
 *   Batal    -- batalkanKomponenGaji (alasan wajib); ditolak server kalau gajian periode itu sudah dibayar.
 * Sesudah ditetapkan angka yang tampil adalah yang DITETAPKAN; hitungan sekarang yang berbeda disebut di barisnya, tidak menggantinya.
 * Hanya lingkup PENUH (server: gjBoleh_). Jawaban yang disusul dibuang (UP_KG_URUT); periode yang DIMINTA diingat supaya "Coba lagi"
 * tidak memuat periode lama. Teks lewat upEsc_, nilai di handler lewat rjdAttrJs_ (upGjJs_).
 * ========================================================================== */
let UP_KG = null, UP_KG_URUT = 0, UP_KG_STATUS = "", UP_KG_PESAN = null, UP_KG_SIBUK = false, UP_KG_SARING = "semua", UP_KG_DIMINTA = "", UP_KG_ORANG = false;   // UP_KG_ORANG: lipatan rincian per orang, bertahan melewati gambar ulang
// v459 (gs >= @491) nominasi kontribusi. UP_KG_BASI = nominasi sudah berubah di server tetapi angka Tambahan di layar BELUM dihitung ulang
// (hitungan 45 detik tidak dijalankan tiap nominasi): selama basi, Tetapkan dikunci. Isian form nominasi ada di kartu melayang (15 Des 2026;
// dulu UP_KG_NOM menyimpannya lintas render): kartunya di luar wadah tab, jadi menggambar ulang tab tidak membuangnya.
let UP_KG_BASI = false;
const UP_KG_SARINGAN = [["semua", "Semua"], ["turun", "Turun"], ["belum", "Belum di HCM"], ["beda", "Beda di HCM"], ["khusus", "Ketentuan khusus"]];

function upKgWadah_() {
  if (!upPenuh_() || !upLkKerangka_()) return null;
  return document.getElementById("up-komponen");
}
function upKgPesanGagal_(e) {
  const m = String(e && e.message || e);
  return /Failed to fetch|NetworkError|jaringan/i.test(m) ? "Komponen gaji tidak sampai ke server -- sambungan terputus di tengah jalan. Coba lagi." : m;
}
function upKgMuat(periode) {
  const urut = ++UP_KG_URUT;
  UP_KG_DIMINTA = String(periode || ""); UP_KG_STATUS = "memuat"; UP_KG_BASI = false; upKgRender_();
  upSlipKirim_("getKomponenGaji", periode ? { periode: periode } : {})
    .then(function (d) { if (urut !== UP_KG_URUT) return; UP_KG = d; UP_KG_STATUS = ""; upKgRender_(); upMasuk_("komponen"); })
    .catch(function (e) { if (urut !== UP_KG_URUT) return; UP_KG_STATUS = upKgPesanGagal_(e); upKgRender_(); });
}
function upKgPesan_(teks, galat) {
  UP_KG_PESAN = teks ? { teks: teks, galat: !!galat } : null;
  const el = document.getElementById("up-kg-pesan");
  if (el) { el.textContent = teks || ""; el.className = "up-slip-pesan" + (galat ? " up-galat" : (teks ? " up-slip-ok" : "")); }
}
/** Satu jalur untuk aksi tulis tab ini: dikunci selama sibuk; sukses -> pesan + MUAT ULANG (keadaan sebelum tulisan tidak boleh tampil). */
function upKgAksi_(action, payload, sesudah, kunci) {
  if (UP_KG_SIBUK) return Promise.resolve(UP_MASIH_PROSES);
  UP_KG_SIBUK = true; upKgPesan_("Mengirim...", false); upKgRender_();
  return upSlipKirim_(action, payload)
    .then(function (d) { upKunciLepas_(kunci); UP_KG_SIBUK = false; UP_KG_PESAN = { teks: sesudah(d), galat: false }; upKgMuat(UP_KG && UP_KG.periode); if (UP_GJ) upGjMuat(UP_GJ.periode); return true; })   // tanda komponen di langkah Impor dibaca dari jawaban impor
    .catch(function (e) { upKunciLepas_(kunci, e); UP_KG_SIBUK = false; upKgPesan_(upKgPesanGagal_(e), true); upKgRender_(); return upKgPesanGagal_(e); });
}
function upKgTetapkan() {
  if (!UP_KG || !UP_KG.bisaDitetapkan || UP_KG_SIBUK || UP_KG_BASI) return;
  const q = UP_KG.ringkas || {}, nmT = UP_KG.nominasi || {};
  if (!window.confirm("Tetapkan komponen gaji periode " + UP_KG.periode + "?\n\n" + (q.orang || 0) + " orang -- Penyesuaian " + upRp_(q.penyesuaian) + ", Tambahan " + upRp_(q.tambahan) +
    ((nmT.daftar || []).length ? " (termasuk nominasi kontribusi " + upRp_(nmT.terpakai) + " untuk " + nmT.daftar.length + " orang)" : "") +
    ".\n\nSesudah ditetapkan angkanya beku: perubahan absensi sesudah ini tidak mengubahnya. Yang ditetapkan adalah angka yang sedang tampil." +
    "\n\nMenetapkan = MEMAKAI komponen ini untuk gajian periode " + UP_KG.periode + ": slip yang kolom Penyesuaian / Tambahan-nya di HCM masih kosong tidak bisa dibayar sampai angkanya dimasukkan. " +
    "Kalau hanya ingin melihat angkanya, jangan tetapkan.")) return;
  const isian = { periode: UP_KG.periode, sidik: UP_KG.sidik };
  isian.idPermintaan = upGjKunci_("up-kg-tetapkan", isian);
  upKgAksi_("tetapkanKomponenGaji", isian, function (d) {
    return d.sudahTercatat ? "Penetapan " + d.idPenetapan + " periode " + d.periode + " sudah tercatat." :
      "Ditetapkan " + d.idPenetapan + ": " + d.jumlah + " orang, Penyesuaian " + upRp_(d.totalPenyesuaian) + ", Tambahan " + upRp_(d.totalTambahan) + ". Masukkan angkanya ke HCM, lalu Muat ulang.";
  }, "up-kg-tetapkan");
}
function upKgBatal() {
  const pn = UP_KG && UP_KG.penetapan; if (!pn || UP_KG_SIBUK) return;
  rjdKartu_({ id: "up-kg-batal-form", judul: "Batalkan penetapan", siapa: '<b>' + upEsc_(pn.id) + '</b> &#183; periode ' + upEsc_(UP_KG.periode),
    ket: "Yang tampil sesudahnya hitungan sementara; tetapkan lagi bila sudah benar.",
    isian: [{ nama: "alasan", label: "Alasan", min: 5, hurufSaja: true, maks: 300, petunjuk: "mis. absensi belum lengkap" }], tombol: "Batalkan penetapan", bahaya: true,
    kirim: function (n) {
      return upKgAksi_("batalkanKomponenGaji", { idPenetapan: pn.id, alasan: n.alasan }, function (d) {
        return d.sudahTercatat ? "Penetapan " + d.idPenetapan + " memang sudah dibatalkan." : "Penetapan " + d.idPenetapan + " dibatalkan. Yang tampil sekarang hitungan sementara -- tetapkan lagi bila sudah benar.";
      });
    } });
}
/* ---- v459: NOMINASI KONTRIBUSI (butuh gs >= @491; server lama = bloknya tidak digambar) ----
 * Tambahan beralasan untuk satu orang pada satu periode, berplafon (server: persen x upah dasar periode). Dicatat SEBELUM Tetapkan dan
 * ikut dibekukan olehnya. Mencatat / membatalkan TIDAK menghitung ulang komponen (45 detik): server menjawab blok nominasi terbaru,
 * daftarnya langsung diperbarui, angka di tabel ditandai BASI dan Tetapkan dikunci sampai "Hitung ulang" ditekan. */
function upKgNomAngka_(v) { const t = String(v === null || v === undefined ? "" : v).replace(/[^0-9]/g, ""); return t === "" ? 0 : Number(t); }
function upKgNomAksi_(action, payload, sesudah, kunci) {
  if (UP_KG_SIBUK) return Promise.resolve(UP_MASIH_PROSES);
  UP_KG_SIBUK = true; upKgPesan_("Mengirim...", false); upKgRender_();
  return upSlipKirim_(action, payload)
    .then(function (d) {
      upKunciLepas_(kunci); UP_KG_SIBUK = false; UP_KG_PESAN = { teks: sesudah(d), galat: false };
      // tanpa blok terbaru (kiriman ulang yang sudah tercatat / server tidak bisa menyusunnya): muat ulang penuh -- keadaan lama tidak boleh tampil
      if (!d || !d.nominasi || !UP_KG) { upKgMuat(UP_KG && UP_KG.periode); return true; }
      UP_KG.nominasi = d.nominasi; UP_KG_BASI = true; upKgRender_(); return true;
    })
    .catch(function (e) { upKunciLepas_(kunci, e); UP_KG_SIBUK = false; upKgPesan_(upKgPesanGagal_(e), true); upKgRender_(); return upKgPesanGagal_(e); });
}
/** Tombol "Catat nominasi" membuka kartu melayang (15 Des 2026; dulu form sebaris di blok nominasi). Pemeriksaan dan urutan pesannya sama
 *  dengan form lama; pesannya sekarang tampil di kartu, isiannya utuh. Berhasil = kartu tertutup, pesannya di tab. */
function upKgNomCatat() {
  if (!UP_KG || !UP_KG.nominasi || UP_KG.penetapan || UP_KG_SIBUK) return;
  const periode = UP_KG.periode, sudah = {}; (UP_KG.nominasi.daftar || []).forEach(function (x) { sudah[x.idGaji] = true; });
  const sisa = function () { return Number(((UP_KG && UP_KG.nominasi) || {}).sisa) || 0; };
  const pilihan = (UP_KG.baris || []).filter(function (x) { return !sudah[x.idGaji]; }).map(function (x) { return [x.idGaji, x.nama + " -- " + x.divisi + " (" + x.idGaji + ")"]; });
  rjdKartu_({ id: "up-kg-nom-form", judul: "Catat nominasi kontribusi", siapa: 'Periode <b>' + upEsc_(periode) + '</b> &#183; sisa plafon ' + upRp_(Math.max(0, sisa())),
    ket: "Tambahan beralasan untuk satu orang. Sesudah dicatat, tekan <b>Hitung ulang</b> supaya masuk ke angka Tambahan.",
    isian: [{ nama: "idGaji", label: "Orang", jenis: "pilih", id: "up-kg-nom-orang", wajib: false, pilihan: [["", "-- pilih --"]].concat(pilihan) },
      { nama: "jumlah", label: "Jumlah (Rp)", jenis: "angka", id: "up-kg-nom-jumlah", wajib: false },
      { nama: "alasan", label: "Alasan", id: "up-kg-nom-alasan", maks: 200, wajib: false }],
    periksa: function (n) {
      // kartunya milik SATU periode: tab dimuat ulang ke periode lain / sudah ditetapkan selagi kartu terbuka = jangan kirim ke periode lama
      if (!UP_KG || UP_KG.periode !== periode || UP_KG.penetapan || !UP_KG.nominasi) return "Komponen gaji periode " + periode + " berubah sejak kartu ini dibuka. Tutup kartunya lalu buka lagi.";
      const jumlah = upKgNomAngka_(n.jumlah);
      if (!n.idGaji) return "Pilih orangnya dulu.";
      if (!(jumlah > 0)) return "Isi jumlah nominasi (rupiah utuh, lebih dari nol).";
      if (n.alasan.replace(/[^A-Za-z]/g, "").length < 5) return "Alasan nominasi wajib diisi (minimal 5 huruf).";
      if (jumlah > sisa()) return "Melebihi sisa plafon nominasi periode ini (" + upRp_(Math.max(0, sisa())) + ").";
      return "";
    },
    tombol: "Catat nominasi", utama: true, idTombol: "up-kg-nom-catat", fokus: false,
    kirim: function (n) {
      const isian = { periode: periode, idGaji: n.idGaji, jumlah: upKgNomAngka_(n.jumlah), alasan: n.alasan };
      isian.idPermintaan = upGjKunci_("up-kg-nom", isian);
      return upKgNomAksi_("catatNominasiGaji", isian, function (d) {
        return d.sudahTercatat ? "Nominasi " + d.idNominasi + " sudah tercatat sebelumnya." : "Nominasi " + d.idNominasi + " dicatat: " + (d.nama || d.idGaji) + " " + upRp_(d.jumlah) + ". Tekan Hitung ulang supaya masuk ke angka Tambahan.";
      }, "up-kg-nom");
    } });
}
function upKgNomBatal(id) {
  if (!UP_KG || UP_KG.penetapan || UP_KG_SIBUK) return;
  const x = ((UP_KG.nominasi && UP_KG.nominasi.daftar) || []).filter(function (y) { return y.id === id; })[0];
  rjdKartu_({ id: "up-kg-nom-batal-form", judul: "Batalkan nominasi", siapa: (x ? '<b>' + upEsc_(x.nama) + '</b> &#183; ' + upRp_(Number(x.jumlah) || 0) + ' &#183; ' : '') + upEsc_(id),
    ket: "Sesudah dibatalkan, tekan <b>Hitung ulang</b> supaya angka Tambahan ikut berubah.",
    isian: [{ nama: "alasan", label: "Alasan", min: 5, hurufSaja: true, maks: 300, petunjuk: "mis. salah orang" }], tombol: "Batalkan nominasi", bahaya: true,
    kirim: function (n) {
      return upKgNomAksi_("batalkanNominasiGaji", { idNominasi: id, alasan: n.alasan }, function (d) {
        return d.sudahTercatat ? "Nominasi " + d.idNominasi + " memang sudah dibatalkan." : "Nominasi " + d.idNominasi + " dibatalkan. Tekan Hitung ulang supaya angka Tambahan ikut berubah.";
      });
    } });
}
/** Blok nominasi di tab Komponen. "" bila server belum mengirim nominasi (gs < @491). */
function upKgNomHtml_(D, kunci) {
  const nm = D.nominasi; if (!nm) return "";
  const rp = function (v) { return upRp_(Number(v) || 0); }, pn = D.penetapan || null, daftar = nm.daftar || [], sudah = {}; daftar.forEach(function (x) { sudah[x.idGaji] = true; });
  const plafon = '<div class="up-slip-ringkas up-kg-rinci" id="up-kg-nom-plafon"><span>Plafon (' + (Number(nm.persen) || 0).toLocaleString("id-ID") + '% &#215; upah dasar ' + rp(nm.dasar) + ')<b>' + rp(nm.plafon) + '</b></span><span>Terpakai<b>' + rp(nm.terpakai) + '</b></span>' +
    '<span class="' + (Number(nm.sisa) < 0 ? 'up-kg-nom-lebih' : '') + '">Sisa<b>' + rp(nm.sisa) + '</b></span></div>';
  const isi = daftar.length ? '<div id="up-kg-nom-daftar">' + daftar.map(function (x) {
    return '<div class="up-kg-nom-baris" data-nominasi="' + upEsc_(x.id) + '" data-gaji="' + upEsc_(x.idGaji) + '"><div class="up-kg-nom-isi"><b>' + upEsc_(x.nama) + '</b> <span class="up-rek">' + upEsc_(x.idGaji) + '</span> <b class="up-kg-nom-jumlah">' + rp(x.jumlah) + '</b>' +
      '<div class="up-sub">' + upEsc_(x.alasan) + ' &#183; ' + upEsc_(x.oleh || "") + (x.waktu ? ', ' + upEsc_(x.waktu) : '') + ' &#183; <span class="up-rek">' + upEsc_(x.id) + '</span></div></div>' +
      (pn ? '' : '<button class="up-btn up-btn-kecil up-btn-putih up-btn-bahaya up-kg-nom-batal" type="button" onclick="upKgNomBatal(\'' + upGjJs_(x.id) + '\')"' + kunci + '>Batalkan</button>') + '</div>';
  }).join("") + '</div>' : '<p class="up-info" id="up-kg-nom-kosong">Belum ada nominasi untuk periode ini.</p>';
  let bawah;
  if (pn) bawah = '<p class="up-info" id="up-kg-nom-beku">Periode ini sudah ditetapkan: nominasinya <b>beku</b> dan sudah ada di dalam angka Tambahan. Mengubahnya = batalkan penetapan dulu.</p>';
  else if (!(Number(nm.plafon) > 0)) bawah = '<p class="up-info" id="up-kg-nom-mati">Plafon nominasi periode ini Rp 0 -- nominasi tidak bisa dicatat (<b>Batas nominasi</b> di <a href="/p/master.html">Data Master</a>, bagian Aturan gaji).</p>';
  else bawah = '<div class="up-slip-bilah" id="up-kg-nom-bilah"><button id="up-kg-nom-buka" class="up-btn up-btn-kecil" type="button" onclick="upKgNomCatat()"' + kunci + '>' +
    (UP_KG_SIBUK ? 'Mengirim...' : 'Catat nominasi') + '</button></div>';   // formnya kartu melayang (upKgNomCatat)
  const basi = UP_KG_BASI ? '<div class="up-waspada" id="up-kg-basi"><b>Nominasi berubah -- angka Tambahan di tabel BELUM memuatnya.</b> Tetapkan dikunci sampai dihitung ulang (bisa sampai satu menit; catat dulu semua nominasinya, baru hitung ulang sekali). ' +
    '<button id="up-kg-hitung-ulang" class="up-btn up-btn-kecil up-btn-putih" type="button" onclick="upKgMuat(\'' + upGjJs_(D.periode) + '\')"' + kunci + '>Hitung ulang</button></div>' : '';
  return '<div class="up-kg-nom" id="up-kg-nominasi"><div class="up-gj-subjudul">Nominasi kontribusi</div>' +
    '<p class="up-info up-kg-nom-ket">Tambahan beralasan untuk orang tertentu pada periode ini. Masuk ke kolom Tambahan dan ikut ditetapkan; sesudah ditetapkan tidak bisa diubah.</p>' + plafon + isi + bawah + basi + '</div>';
}
/**
 * Isian kehadiran yang perlu dibereskan sebelum ditetapkan ("" bila server belum mengirimnya, atau periodenya sudah ditetapkan): usulan yang menunggu menahan Tetapkan; hari staf harian yang
 * sebaiknya dilihat (periksa tiap baris) tidak menahan. Yang mengisi dan menyetujui tab Kehadiran di Laporan Harian, bukan halaman ini.
 */
const UP_KG_PERIKSA = [["malam", "Pulang malam, belum ditanya lembur atau bukan"], ["siang", "Terhitung setengah hari karena absen pertamanya sesudah pukul 12.00, mungkin lupa absen pagi"], ["pulang", "Lemburnya disetujui, tetapi jam pulangnya tidak ada, jadi belum terbayar"],
  ["libur", "Operator jahit masuk di hari libur, belum ditanya lembur atau bukan"]];   // 29 Des 2026: orang borongan ikut disebut sejak lemburnya berpremi (malam = yang masuk pagi saja)
function upKgIsianHtml_(D) {
  if (!D.isian || D.penetapan) return "";
  const T = D.isian.tunggu || [], buka = '<button type="button" class="up-btn up-btn-kecil up-btn-putih" onclick="upPrBuka(\'laporan-kehadiran\')">Buka Kehadiran</button>', P = {}; let n = 0;
  (D.baris || []).forEach(function (x) { (x.periksa || []).forEach(function (h) { const o = P[h[1]] = P[h[1]] || {}; (o[x.nama] = o[x.nama] || []).push(upTglPendek_(h[0])); n++; }); });
  const orang = function (o) { return Object.keys(o).map(function (nm) { return upEsc_(nm) + ' ' + (o[nm].length > 3 ? o[nm].length + ' hari' : o[nm].map(upEsc_).join(", ")); }).join("; "); };
  return (T.length ? '<div class="up-waspada" id="up-kg-usulan"><b>' + T.length + ' usulan kehadiran menunggu disetujui</b>. Tetapkan ditolak sampai semuanya diputuskan pemilik atau admin:<ul>' + T.map(function (x) { return '<li>' + upEsc_(x.nama) + ', ' + upEsc_(upTglPendek_(x.tanggal)) + ': ' + upEsc_(x.jenis) + '</li>'; }).join("") + '</ul>' + buka + '</div>' : '') +
    (n ? '<div class="up-waspada up-waspada-lembut" id="up-kg-periksa"><b>' + n + ' hari sebaiknya dilihat dulu</b> (tidak menahan penetapan):<ul>' + UP_KG_PERIKSA.filter(function (j) { return P[j[0]]; }).map(function (j) { return '<li data-jenis="' + j[0] + '">' + j[1] + ': <b>' + orang(P[j[0]]) + '</b></li>'; }).join("") + '</ul>' + (T.length ? '' : buka) + '</div>' : '');
}
/** Menit jadi jam satu desimal, sama dengan slip cetaknya (slip-gaji-cetak.js). */
function upKgJam_(menit) { return (Math.round((Number(menit) || 0) / 6) / 10).toLocaleString("id-ID") + ' jam'; }
/** Angka ACUAN satu baris: yang ditetapkan kalau periode itu sudah ditetapkan, kalau belum hitungan sekarang. null = baris ini tidak ikut ditetapkan. */
function upKgAcuan_(x) {
  if (!UP_KG || !UP_KG.penetapan) return { penyesuaian: Number(x.penyesuaian) || 0, tambahan: Number(x.tambahan) || 0 };
  return x.ditetapkan ? { penyesuaian: Number(x.ditetapkan.penyesuaian) || 0, tambahan: Number(x.ditetapkan.tambahan) || 0 } : null;
}
/** Daftar untuk diketik / ditempel ke HCM: hanya baris yang angkanya bukan nol, dipisah TAB (tempel ke sheet = empat kolom). */
function upKgTeksSalin_() {
  const baris = ((UP_KG && UP_KG.baris) || []).map(function (x) { return { x: x, a: upKgAcuan_(x) }; }).filter(function (o) { return o.a && (o.a.penyesuaian || o.a.tambahan); });
  return { jumlah: baris.length, teks: ["ID Gaji\tNama\tPenyesuaian\tTambahan"].concat(baris.map(function (o) { return [o.x.idGaji, o.x.nama, o.a.penyesuaian, o.a.tambahan].join("\t"); })).join("\n") };
}
function upKgSalin() {
  if (!UP_KG || !UP_KG.penetapan) return;
  const s = upKgTeksSalin_(), beres = function () { upKgPesan_("Disalin " + s.jumlah + " baris (ID Gaji, Nama, Penyesuaian, Tambahan) -- tempel ke sheet atau ketik ke HCM.", false); };
  const gagal = function () { upKgPesan_("Tidak bisa menyalin otomatis di peramban ini -- blok tabel di bawah lalu salin.", true); };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s.teks).then(beres, gagal);
    else gagal();
  } catch (e) { gagal(); }
}
function upKgSaring(k) { UP_KG_SARING = k; upKgRender_(); }
/** `saring` WAJIB disebut pemanggil: fungsi ini tidak boleh dioper langsung ke Array.filter (argumen keduanya indeks baris). */
function upKgSaringCocok_(x, saring) {
  if (saring === "turun") { const a = upKgAcuan_(x); return !!a && a.penyesuaian + a.tambahan < 0; }
  if (saring === "belum") return x.diHCM === "belum";
  if (saring === "beda") return x.diHCM === "beda";
  if (saring === "khusus") return !!x.ketentuan;
  return true;
}

function upKgRender_() {
  const el = upKgWadah_(); if (!el) return;
  upKgIsi_(el); upLabelSel_(el); upPeriodeTampil_(); upLkTampil_();
}
function upKgIsi_(el) {
  if (UP_KG_STATUS) {
    const memuat = UP_KG_STATUS === "memuat";
    el.innerHTML = '<div class="up-kartu"><p class="' + (memuat ? 'up-info' : 'up-galat') + '" id="up-kg-status">' +
      upEsc_(memuat ? "Menghitung komponen gaji dari absensi dan laporan harian -- bisa sampai satu menit..." : UP_KG_STATUS) + '</p>' +
      (memuat ? '' : '<button class="up-btn up-btn-kecil up-btn-putih" type="button" id="up-kg-coba" onclick="upKgMuat(' + (UP_KG_DIMINTA ? "'" + upGjJs_(UP_KG_DIMINTA) + "'" : '') + ')">Coba lagi</button>') + '</div>';
    return;
  }
  if (!UP_KG) {
    el.innerHTML = '<div class="up-kartu"><p class="up-info">Premi tepat waktu, hadir penuh, skill, masa kerja, bonus tim, bonus line, lembur, cuti dan koreksi hari setengah -- dihitung per orang dari absensi dan laporan harian, lalu ditetapkan untuk dimasukkan ke HCM.</p>' +
      (UP_KG_TUNGGU ? '<p class="up-info" id="up-kg-tunggu">Menunggu periode dari HCM, lalu dihitung.</p>'
        : '<button id="up-kg-buka" class="up-btn up-btn-kecil" type="button" onclick="upLkMinta_(\'komponen\'); upKgRender_()">Hitung komponen gaji</button> <span class="up-sub">sampai satu menit</span>') + '</div>';
    return;
  }
  const D = UP_KG, q = D.ringkas || {}, pn = D.penetapan || null, kunci = UP_KG_SIBUK ? ' disabled' : '', baris = D.baris || [];
  const rp = function (v) { return upRp_(Number(v) || 0); }, angka = function (v) { return (Number(v) || 0).toLocaleString("id-ID"); };
  const pesan = '<div id="up-kg-pesan" class="up-slip-pesan' + (UP_KG_PESAN ? (UP_KG_PESAN.galat ? ' up-galat' : ' up-slip-ok') : '') + '">' + (UP_KG_PESAN ? upEsc_(UP_KG_PESAN.teks) : '') + '</div>';
  // RENTANG PERIODE PER ORANG (Femri 2 Des 2026): Start / End Date baris HCM boleh berbeda antarorang. Server mengirim D.rentang
  // (daftar rentang, terbanyak dulu), mulai / sampai per baris dan per tim. SATU rentang (atau gs lama tanpa D.rentang) = tampilan lama.
  const banyakRentang = (D.rentang || []).length > 1, rentangUtama = banyakRentang ? D.rentang[0] : null;
  const tglRentang = function (a, b) { return upEsc_(upTglPendek_(a)) + ' &#8211; ' + upEsc_(upTglPendek_(b)); };
  const rentang = D.mulai && D.sampai ? '<span class="up-sub" id="up-kg-rentang">' + tglRentang(D.mulai, D.sampai) + ' &#183; ' + (banyakRentang ? D.rentang.length + ' rentang periode' : (D.hariKerja || 0) + ' hari kerja') + '</span>' : '';
  const daftarRentang = banyakRentang ? '<div class="up-kg-status up-kg-rentang-daftar" id="up-kg-rentang-daftar"><b>' + D.rentang.length + ' rentang periode</b> di periode ini -- absensi, hari kerja dan skill tiap orang dihitung dari rentangnya sendiri; ' +
    'baris yang rentangnya bukan yang terbanyak ditandai di bawah namanya.<ul>' + D.rentang.map(function (x) {
      return '<li data-rentang="' + upEsc_(x.mulai + '|' + x.sampai) + '"><b>' + tglRentang(x.mulai, x.sampai) + '</b> <span>' + angka(x.baris) + ' baris &#183; ' + angka(x.hariKerja) + ' hari kerja</span></li>'; }).join("") + '</ul></div>' : '';

  // ---- keadaan penetapan
  let status;
  if (pn) {
    status = '<div class="up-kg-status up-kg-tetap" id="up-kg-penetapan"><b>Ditetapkan</b> <span class="up-rek">' + upEsc_(pn.id) + '</span> oleh ' + upEsc_(pn.oleh) + (pn.waktu ? ', ' + upEsc_(pn.waktu) : '') +
      ' -- angka di bawah adalah yang <b>ditetapkan</b>.</div>' +
      (pn.jumlahBeda ? '<div class="up-waspada" id="up-kg-beda-hitung"><b>' + pn.jumlahBeda + ' baris hitungannya kini berbeda</b> dari yang ditetapkan (absensi, HCM atau parameter berubah sesudahnya). Angka yang ditetapkan TIDAK ikut berubah. ' +
        'Kalau hitungan baru yang benar: batalkan penetapan, lalu tetapkan lagi.</div>' : '');
  } else {
    status = '<div class="up-kg-status" id="up-kg-penetapan"><b>Belum ditetapkan</b> -- angka di bawah hitungan sementara, masih bisa berubah mengikuti absensi.</div>';
  }

  // ---- peringatan: galat, hari sepi, libur ramai, catatan
  let awas = "";
  if ((D.galat || []).length) awas += '<div class="up-waspada" id="up-kg-galat"><b>' + D.galat.length + ' galat data</b> -- Tetapkan ditolak sampai ini dibetulkan:<ul>' + D.galat.map(function (g) { return '<li>' + upEsc_(g) + '</li>'; }).join("") + '</ul></div>';
  if ((D.hariDiragukan || []).length) awas += '<div class="up-waspada" id="up-kg-diragukan"><b>' + D.hariDiragukan.length + ' hari kerja sepi</b> -- nyatakan tiap tanggal di <a href="/p/master.html">Data Master</a>, bagian <b>Kalender kerja</b>, sebagai <b>Libur</b> (tidak dihitung absen) atau <b>Hari kerja</b> (yang tidak datang dihitung absen), lalu Muat ulang:<ul>' +
    D.hariDiragukan.map(function (h) { return '<li data-tanggal="' + upEsc_(h.tanggal) + '"><b>' + upEsc_(h.tanggal) + '</b> <span>' + angka(h.hadir) + ' hadir, biasanya ' + angka(h.median) + '</span></li>'; }).join("") + '</ul></div>';
  if ((D.hariLiburRamai || []).length) awas += '<div class="up-waspada up-waspada-lembut" id="up-kg-libur-ramai"><b>' + D.hariLiburRamai.length + ' hari libur yang ramai</b> (tidak menahan penetapan): ' +
    D.hariLiburRamai.map(function (h) { return upEsc_(h.tanggal) + ' (' + angka(h.hadir) + ' hadir)'; }).join(", ") + '. Kalau itu hari kerja, nyatakan <b>Hari kerja</b> di <a href="/p/master.html">Data Master</a>, bagian Kalender kerja.</div>';
  awas += upKgIsianHtml_(D);
  (D.peringatan || []).forEach(function (t) { awas += '<div class="up-waspada up-waspada-lembut up-kg-peringatan">' + upEsc_(t) + '</div>'; });
  const catatan = [];
  if (D.tanpaAbsensi) catatan.push(D.tanpaAbsensi + ' baris tanpa absensi (hanya masa kerja & bonus tim yang bisa dihitung)');
  if ((D.dikecualikan || []).length) catatan.push('dikecualikan (bukan karyawan): ' + D.dikecualikan.map(upEsc_).join(", "));
  if (D.belumDihitung) catatan.push(D.belumDihitung + ' baris HCM periode ini masih kosong');
  if (D.berketentuan) catatan.push(D.berketentuan + ' baris memakai ketentuan khusus (Data Master, bagian Ketentuan per orang)');
  const infoCatatan = catatan.length ? '<p class="up-info" id="up-kg-catatan">' + catatan.join(' &#183; ') + '.</p>' : '';

  // ---- ringkas
  const acuanSemua = baris.map(upKgAcuan_).filter(Boolean);
  const totP = acuanSemua.reduce(function (s, a) { return s + a.penyesuaian; }, 0), totT = acuanSemua.reduce(function (s, a) { return s + a.tambahan; }, 0);
  const diHCM = {}; baris.forEach(function (x) { diHCM[x.diHCM] = (diHCM[x.diHCM] || 0) + 1; });
  const ringkas = '<div id="up-kg-ringkas"><div class="up-ringkas">' + [["Orang", q.orang || 0], ["Penyesuaian", rp(totP)], ["Tambahan", rp(totT)], ["Selisih", rp(totP + totT), " up-kotak-utama", q.dasar ? (Math.round((totP + totT) / q.dasar * 1000) / 10).toLocaleString("id-ID") + '% dari upah dasar' : ""]].map(function (x) {
      return '<div class="up-kotak' + (x[2] || '') + '"><span>' + x[0] + '</span><b>' + x[1] + '</b>' + (x[3] ? '<span>' + x[3] + '</span>' : '') + '</div>'; }).join("") + '</div></div>' +
    '<details class="up-sisa" id="up-kg-angka"><summary>Rincian angka</summary><div class="up-slip-ringkas"><span>Upah dasar<b>' + rp(q.dasar) + '</b></span><span>Naik<b>' + (q.naik || 0) + '</b></span><span>Turun<b>' + (q.turun || 0) + '</b></span><span>Tetap<b>' + (q.tetap || 0) + '</b></span></div>' +
    '<div class="up-slip-ringkas up-kg-rinci" id="up-kg-komponen"><span>Koreksi hari setengah<b>' + rp(q.koreksi) + '</b></span><span>Premi tepat waktu<b>' + rp(q.premi) + '</b></span><span>Hadir penuh<b>' + rp(q.hadirPenuh) + '</b></span><span>Skill<b>' + rp(q.skill) + '</b></span>' +
    '<span>Masa kerja<b>' + rp(q.masaKerja) + '</b></span><span>Bonus tim<b>' + rp(q.tim) + '</b></span>' + (D.bonusLine ? '<span>Bonus line<b>' + rp(q.bonusLine) + '</b></span>' : '') + (q.nominasi !== undefined ? '<span>Nominasi<b>' + rp(q.nominasi) + '</b></span>' : '') +
    (q.lembur !== undefined ? '<span>Hari lupa absen<b>' + rp(q.susulan) + '</b></span><span>Cuti dan sakit<b>' + rp(q.izin) + '</b></span><span>Lembur' + (q.menitLembur ? ' ' + upKgJam_(q.menitLembur) : '') + '<b>' + rp(q.lembur) + '</b></span>' : '') + '</div>' +
    ((D.tim || []).length ? '<p class="up-info" id="up-kg-tim">' + D.tim.map(function (t) { return 'Tim ' + upEsc_(t.nama) + (banyakRentang && t.mulai && t.sampai ? ' (' + tglRentang(t.mulai, t.sampai) + ')' : '') + ': ' + angka(t.pcs) + ' pcs &#215; ' + rp(t.tarif) + ' = ' + rp(t.pool) + ' untuk ' + (t.anggota || 0) + ' baris'; }).join(' &#183; ') + '.</p>' : '') + '</details>' +
    '<div class="up-slip-ringkas up-kg-rinci" id="up-kg-dihcm"><span>Di HCM: cocok<b>' + (diHCM.cocok || 0) + '</b></span><span>belum diisi<b>' + (diHCM.belum || 0) + '</b></span><span>beda<b>' + (diHCM.beda || 0) + '</b></span><span>tanpa angka<b>' + (diHCM.nol || 0) + '</b></span></div>' + upBonusLineHtml_(D.bonusLine, "up-kg-line", false);

  // ---- tombol
  let tombol;
  if (pn) {
    tombol = '<div class="up-slip-bilah" id="up-kg-bilah-aksi"><button id="up-kg-salin" class="up-btn up-btn-kecil up-btn-putih" type="button" onclick="upKgSalin()"' + kunci + '>Salin angka untuk HCM</button>' +
      '<button id="up-kg-batal" class="up-btn up-btn-kecil up-btn-putih up-btn-bahaya" type="button" onclick="upKgBatal()"' + kunci + '>' + (UP_KG_SIBUK ? 'Mengirim...' : 'Batalkan penetapan') + '</button></div>' +
      '<p class="up-info" id="up-kg-langkah">Langkah berikutnya: masukkan <b>Penyesuaian</b> dan <b>Tambahan</b> tiap orang ke baris HCM-nya, biarkan HCM menghitung ulang Total, lalu Muat ulang. Sebelum gajian dibayar kolom <b>Di HCM</b> harus <b>cocok</b> semua.</p>';
  } else {
    const sebab = D.sebab || [];
    tombol = '<div class="up-slip-bilah" id="up-kg-bilah-aksi"><button id="up-kg-tetapkan" class="up-btn" type="button" onclick="upKgTetapkan()"' + (UP_KG_SIBUK || !D.bisaDitetapkan || UP_KG_BASI ? ' disabled' : '') + '>' +
      (UP_KG_SIBUK ? 'Mengirim...' : 'Tetapkan ' + (q.orang || 0) + ' orang') + '</button></div>' +
      (sebab.length ? '<div class="up-waspada up-waspada-lembut" id="up-kg-sebab"><b>Belum bisa ditetapkan:</b><ul>' + sebab.map(function (s) { return '<li>' + upEsc_(s) + '</li>'; }).join("") + '</ul></div>' : '');
  }

  // ---- tabel per baris
  const hitung = function (k) { return baris.filter(function (x) { return upKgSaringCocok_(x, k); }).length; };
  const chip = '<div class="up-saring" id="up-kg-saring"><div class="up-chip-deret">' + UP_KG_SARINGAN.map(function (s) {
    return '<button type="button" class="up-chip' + (UP_KG_SARING === s[0] ? ' active' : '') + '" data-saring="' + s[0] + '" aria-pressed="' + (UP_KG_SARING === s[0]) + '" onclick="upKgSaring(\'' + s[0] + '\')">' + s[1] + ' <b>' + hitung(s[0]) + '</b></button>'; }).join("") + '</div></div>';
  const tampil = baris.filter(function (x) { return upKgSaringCocok_(x, UP_KG_SARING); });
  const tagHCM = function (x) {
    if (x.diHCM === "cocok") return '<span class="up-tag up-kg-cocok">cocok</span>';
    if (x.diHCM === "beda") return '<span class="up-tag up-tag-warn up-kg-bedahcm">BEDA</span><div class="up-sub">di HCM ' + rp(x.hcmPenyesuaian) + ' / ' + rp(x.hcmTambahan) + '</div>';
    if (x.diHCM === "belum") return '<span class="up-tag up-kg-belum">belum diisi</span>';
    if (x.diHCM === "nol") return '<span class="up-sub">tanpa angka</span>';
    return '<span class="up-tag up-tag-warn">' + upEsc_(x.diHCM) + '</span>';
  };
  const barisTabel = tampil.map(function (x) {
    const a = upKgAcuan_(x), lain = pn && a && (a.penyesuaian !== x.penyesuaian || a.tambahan !== x.tambahan), turun = a && a.penyesuaian + a.tambahan < 0;
    const rinci = [x.premi ? 'premi ' + rp(x.premi) : '', x.hadirPenuh ? 'hadir penuh ' + rp(x.hadirPenuh) : '', x.skill ? 'skill ' + rp(x.skill) : '', x.masaKerja ? 'masa kerja ' + rp(x.masaKerja) : '', x.tim ? 'tim ' + rp(x.tim) : '', x.bonusLine ? 'bonus line ' + rp(x.bonusLine) : '', x.nominasi ? 'nominasi ' + rp(x.nominasi) : '',
      x.susulan ? 'lupa absen ' + rp(x.susulan) : '', x.izin ? 'cuti dan sakit ' + rp(x.izin) : '', x.menitLembur ? 'lembur ' + upKgJam_(x.menitLembur) + ' ' + (x.lembur ? rp(x.lembur) : 'dicatat') : ''].filter(String).join(' &#183; ');
    return '<tr data-gaji="' + upEsc_(x.idGaji) + '" class="' + (turun ? 'up-kg-turun' : '') + (x.diHCM === "beda" ? ' up-kg-baris-beda' : '') + '">' +
      '<td><b>' + upEsc_(x.nama) + '</b><div class="up-sub"><span class="up-rek">' + upEsc_(x.idGaji) + '</span> &#183; ' + upEsc_(x.divisi) + (x.lokasi ? ' &#183; ' + upEsc_(x.lokasi) : '') + (x.ketentuan ? ' &#183; <span class="up-kg-khusus">ketentuan khusus</span>' : '') + '</div>' +
        (rentangUtama && x.mulai && x.sampai && (x.mulai !== rentangUtama.mulai || x.sampai !== rentangUtama.sampai) ? '<div class="up-sub up-kg-rentang-baris">rentang ' + tglRentang(x.mulai, x.sampai) + '</div>' : '') + '</td>' +
      '<td class="num">' + angka(x.hariHCM) + ' &#8594; <b>' + angka(x.hariSah) + '</b>' + (x.setengah || x.tanpaPulang || x.hariSusulan ? '<div class="up-sub">' + [x.hariSusulan ? angka(x.hariSusulan) + ' lupa absen' : '', x.setengah ? x.setengah + ' setengah' : '', x.tanpaPulang ? x.tanpaPulang + ' tanpa pulang' : ''].filter(String).join(', ') + '</div>' : '') + '</td>' +
      '<td class="num">' + (x.tanpaAbsensi ? '<span class="up-sub">tanpa absensi</span>' : angka(x.tepat) + '<div class="up-sub">absen ' + angka(x.absen) + ' / ' + angka(x.hariKerja) + (x.hariIzin ? ', cuti dan sakit ' + angka(x.hariIzin) : '') + '</div>') + '</td>' +
      '<td>' + upEsc_(x.grade) + (x.grade !== "-" || x.nProses ? '<div class="up-sub">' + angka(x.nProses) + ' proses</div>' : '') + '</td>' +
      '<td class="num">' + angka(x.bulan) + ' bln</td>' +
      '<td class="num up-kg-p">' + (a ? rp(a.penyesuaian) : '<span class="up-sub">-</span>') + '</td>' +
      '<td class="num up-kg-t"><b>' + (a ? rp(a.tambahan) : '-') + '</b>' +
        // rincian per komponen milik HITUNGAN SEKARANG: kalau angka yang ditetapkan berbeda, rinciannya ditaruh di baris "hitungan sekarang" (bukan di bawah angka yang bukan jumlahnya)
        (lain ? '<div class="up-sub up-kg-sekarang">hitungan sekarang ' + rp(x.penyesuaian) + ' / ' + rp(x.tambahan) + (rinci ? ': ' + rinci : '') + '</div>' : (rinci ? '<div class="up-sub">' + rinci + '</div>' : '')) +
        (pn && !a ? '<div class="up-sub up-kg-sekarang">tidak ikut ditetapkan; hitungan sekarang ' + rp(x.penyesuaian) + ' / ' + rp(x.tambahan) + '</div>' : '') + '</td>' +
      '<td>' + tagHCM(x) + '</td></tr>';
  }).join("");
  const tabel = baris.length ? '<details class="up-sisa up-kg-orang" id="up-kg-orang"' + (UP_KG_ORANG ? ' open' : '') + ' ontoggle="UP_KG_ORANG = this.open"><summary>Rincian per orang &#183; ' + baris.length + '</summary>' + chip + (tampil.length
    ? '<div class="up-tabelwrap"><table class="up-tabel up-kg-tabel up-hp" id="up-kg-tabel"><thead><tr><th>Nama</th><th class="num">Hari HCM &#8594; sah</th><th class="num">Tepat waktu</th><th>Grade</th><th class="num">Masa kerja</th><th class="num">Penyesuaian</th><th class="num">Tambahan</th><th>Di HCM</th></tr></thead><tbody>' + barisTabel + '</tbody></table></div>'
    : '<p class="up-info" id="up-kg-saring-kosong">Tidak ada baris pada saringan ini.</p>') + '</details>' : '';

  // ---- parameter
  const P = D.parameter || {}, S = D.sumberParameter || {};
  const param = Object.keys(P).length ? '<details class="up-kg-param" id="up-kg-param"><summary>Angka yang dipakai (' + (D.parameterDariSheet ? D.parameterDariSheet + ' diatur di Data Master' : 'semuanya bawaan') + ')</summary>' +
    '<div class="up-kg-param-isi">' + Object.keys(P).map(function (k) { return '<span><span class="up-rek">' + upEsc_(k) + '</span> <b>' + upEsc_(typeof P[k] === "number" ? angka(P[k]) : P[k]) + '</b>' + (S[k] && S[k] !== "bawaan" ? ' <span class="up-sub">' + upEsc_(S[k]) + '</span>' : '') + '</span>'; }).join("") + '</div>' +
    '<p class="up-info">Angka, hari libur, dan ketentuan satu orang diubah di <a href="/p/master.html">Data Master</a>, kelompok Gaji.</p></details>' : '';

  el.innerHTML = '<div class="up-kartu"><div class="up-slip-bilah up-kg-bilah"><button class="up-btn up-btn-kecil up-btn-putih" type="button" id="up-kg-muat-ulang" onclick="upKgMuat(\'' + upGjJs_(D.periode) + '\')"' + kunci + '>Muat ulang</button>' + rentang + '</div>' +
    pesan + status + daftarRentang + awas + ringkas + infoCatatan + upKgNomHtml_(D, kunci) + tombol + tabel + param + '</div>';
}


/* ============================================================================
 * SIMULASI GAJI v3 BETA -- tab "Simulasi v3" (SPEC-GAJI-V3-BETA; butuh gs >= @502). Pindahan dari Laporan SPT (v484 .. v567) atas keputusan
 * Femri 24 Des 2026: periodenya periode gaji, pembandingnya gajian.
 * PEMBANDING, bukan gajian: gajian resmi tidak disentuh, dan SETIAP tampilan di sini memuat label "SIMULASI v3 – bukan slip gaji" -- di
 * kepala panel DAN di judul tiap bagian, supaya potongan layar mana pun tetap membawanya. Itu makin perlu sejak ia bersebelahan dengan slip
 * sungguhan. Panelnya tidak ikut dicetak dan tidak punya ekspor: keluaran tanpa label tidak bisa lahir dari sini.
 * Datanya dari rute getGajiV3Beta (hasil TERSIMPAN per periode; halaman tidak pernah menghitung sendiri). Hitung hanya owner & finance dan
 * ditolak server sebelum gajian resmi periode itu diimpor. Per orang & Peta Tarif hanya terisi bila server mengirimnya.
 * Periodenya dari tombol periode di kartu tab; di tab ini yang ditawarkan hanya periode yang punya simulasi (D.daftarPeriode).
 * ========================================================================== */
function upGvAngka_(n, des) {
  const x = Number(n);
  if (n === null || n === undefined || !isFinite(x)) return "-";
  return x.toLocaleString("id-ID", { minimumFractionDigits: des || 0, maximumFractionDigits: des || 0 });
}
function upGvRp_(n) { return n === null || n === undefined || !isFinite(Number(n)) ? "-" : "Rp " + Math.round(Number(n)).toLocaleString("id-ID"); }
function upGvPersen_(p) { return p === null || p === undefined ? "-" : upGvAngka_(p, 1) + "%"; }
function upGvTgl_(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? Number(m[3]) + " " + UP_BULAN_PENDEK[Number(m[2]) - 1] + " " + m[1] : String(iso || "");
}
function upGvTabel_(id, kepala, baris, kaki, kelas) {
  if (!baris.length) return '<div class="up-gv-kosong" id="' + id + '-kosong">Tidak ada baris.</div>';
  return '<div class="up-tabelwrap"><table class="up-tabel up-gv-tabel' + (kelas ? " " + kelas : "") + '" id="' + id + '"><thead><tr>' + kepala.map(function (k) { return '<th' + (k[1] ? ' class="num"' : "") + (k[2] || "") + '>' + k[0] + '</th>'; }).join("") +
    '</tr></thead><tbody>' + baris.join("") + '</tbody>' + (kaki ? '<tfoot>' + kaki + '</tfoot>' : "") + '</table></div>';
}
function upGvSel_(v, angka) { return '<td' + (angka ? ' class="num"' : "") + '>' + v + '</td>'; }
/* ============================================================================
 * TABEL ORANG (31 Des 2026, Femri: "header tabel dibuat tetap terlihat ketika digulir kebawah, lalu datanya bisa diurutkan dan dikelompokkan berdasar lokasi
 * maupun divisi") -- milik tiga tabel: Perkiraan (t = "kira"), Simulasi v3 bagian Per orang (t = "v3"), dan Skema baru bagian Per orang (t = "skema").
 *  - Klik judul kolom = urutkan; klik lagi = arahnya dibalik. Urutannya DI DALAM kelompok; kelompoknya sendiri selalu urut abjad, jadi letaknya tidak meloncat.
 *  - Kelompok: divisi, lokasi, keduanya, atau tanpa. Tiap kelompok punya baris jumlahnya sendiri. Pilihannya bertahan selama halaman terbuka.
 *  - Kepala yang menempel = SALINAN judul kolom di luar pembungkus tabel (upLekat_), bukan position:sticky di <th>: pembungkusnya menggulir ke samping, dan kotak
 *    yang menggulir mengurung sticky di dalamnya. Judul aslinya tetap di tempat dan tetap yang dibaca pembaca layar dan papan ketik; salinannya hanya untuk mata dan mouse.
 * Tabel lain di Simulasi v3 sengaja tidak ikut: barisnya sedikit dan bukan per orang.
 * ============================================================================ */
const UP_TO = { kira: { k: "nama", a: 1, g: "divisi" }, v3: { k: "selisih", a: 1, g: "divisi" }, skema: { k: "selisih", a: 1, g: "divisi" } };   // k = kolom, a = 1 naik / -1 turun, g = kelompok
const UP_TO_KELOMPOK = [["divisi", "Divisi"], ["lokasi", "Lokasi"], ["dua", "Lokasi dan divisi"], ["", "Tanpa kelompok"]];
/** Nilai yang diurutkan per kolom; null = tidak punya angka, selalu di bawah ke arah mana pun. */
const UP_TO_NILAI = {
  kira: { nama: function (x) { return x.nama; }, hadir: function (x) { return x.hadir; }, hasil: function (x) { return x.upah[1]; }, hadirRp: function (x) { return upPgHadirRp_(x); }, fee: function (x) { return x.fee; },
    potongan: function (x) { return x.potongan; }, komponen: function (x) { return upPgKomponen_(x); }, total: function (x) { return x.total; }, hcm: function (x) { return x.hcm ? x.hcm[3] : null; }, selisih: function (x) { return x.beda ? x.beda[0] : null; } },
  v3: { nama: function (x) { return x.nama; }, masa: function (x) { return x.masaKerja; }, hari: function (x) { return x.hari; }, hasil: function (x) { return x.upahHasil; }, lain: function (x) { return upGvLain_(x); },
    v3: function (x) { return x.gajiV3; }, resmi: function (x) { return x.resmi; }, selisih: function (x) { return x.selisih; } },
  skema: { nama: function (x) { return x.nama; }, hadir: function (x) { return x.hadir; }, pokok: function (x) { return upSkPokok_(x); }, tambah: function (x) { return upSkTambah_(x); }, total: function (x) { return x.total; }, kini: function (x) { return x.kini; }, selisih: function (x) { return x.selisih; } }
};
/** Urutan yang berlaku untuk kolom yang tampil: kolom HCM dan Selisih tidak selalu ada, dan mengurutkan menurut kolom yang tidak terlihat hanya membingungkan. */
function upToAktif_(t, kolom) { const S = UP_TO[t]; return kolom.some(function (c) { return c[0] === S.k; }) ? { k: S.k, a: S.a } : { k: "nama", a: 1 }; }
/** kolom = [[kunci, judul, angka?]] menjadi kepala upGvTabel_: judulnya tombol, dan kolom yang sedang dipakai mengurutkan membawa aria-sort. */
function upToKepala_(t, kolom) {
  const A = upToAktif_(t, kolom);
  return kolom.map(function (c) {
    return ['<button type="button" class="up-to-urut" data-k="' + c[0] + '" onclick="upToUrutkan(&quot;' + t + '&quot;,&quot;' + c[0] + '&quot;)">' + c[1] + '</button>', c[2], ' aria-sort="' + (c[0] !== A.k ? "none" : A.a > 0 ? "ascending" : "descending") + '"'];
  });
}
function upToUrut_(daftar, ambil, a) {
  const kosong = function (v) { return v === null || v === undefined || v === ""; };
  return daftar.map(function (o, n) { return { o: o, n: n, v: ambil(o.x) }; }).sort(function (p, q) {
    if (kosong(p.v) || kosong(q.v)) return kosong(p.v) && kosong(q.v) ? p.n - q.n : kosong(p.v) ? 1 : -1;
    return (typeof p.v === "string" ? p.v.localeCompare(q.v, "id", { sensitivity: "base" }) : p.v - q.v) * a || p.n - q.n;   // seri: urutan dari server
  }).map(function (p) { return p.o; });
}
/** daftar = [{x, i}] menjadi [{judul, isi}]; yang lokasi atau divisinya kosong di paling atas, supaya kekurangannya terlihat. */
function upToKelompok_(daftar, g) {
  if (!g) return [{ judul: "", isi: daftar }];
  const peta = new Map();
  daftar.forEach(function (o) {
    const l = String(o.x.lokasi || ""), d = String(o.x.divisi || ""), kunci = (g === "divisi" ? [d] : g === "lokasi" ? [l] : [l, d]), id = kunci.join("|");
    if (!peta.has(id)) peta.set(id, { kunci: kunci, isi: [], judul: (g === "divisi" ? "" : l || "Lokasi belum diketahui") + (g === "dua" ? " · " : "") + (g === "lokasi" ? "" : d || "Divisi belum diketahui") });
    peta.get(id).isi.push(o);
  });
  return Array.from(peta.values()).sort(function (p, q) { return p.kunci[0].localeCompare(q.kunci[0], "id") || (p.kunci[1] || "").localeCompare(q.kunci[1] || "", "id"); });
}
/** Isi tabel: baris jumlah tiap kelompok, lalu orangnya. baris(o) dan jumlah(kelas, judul, daftar) milik tabelnya. */
function upToBaris_(t, kolom, daftar, baris, jumlah) {
  const S = UP_TO[t], A = upToAktif_(t, kolom), h = [];
  upToKelompok_(daftar, S.g).forEach(function (K) {
    if (S.g) h.push(jumlah("up-to-grup", upEsc_(K.judul) + ' <span>' + upGvAngka_(K.isi.length) + ' orang</span>', K.isi));
    upToUrut_(K.isi, UP_TO_NILAI[t][A.k], A.a).forEach(function (o) { h.push(baris(o)); });
  });
  return h;
}
function upToCocok_(daftar, cari) {
  const q = String(cari || "").trim().toLowerCase();
  return (daftar || []).map(function (x, i) { return { x: x, i: i }; }).filter(function (o) { return !q || (o.x.nama + " " + o.x.divisi + " " + o.x.lokasi).toLowerCase().indexOf(q) !== -1; });
}
/** Kotak cari dan pilihan kelompok di atas tabelnya. */
function upToBilah_(t, idCari, cari, aksi) {
  return '<div class="up-to-bilah"><label class="up-pg-cari">Cari nama, divisi, atau lokasi<input type="search" id="' + idCari + '" autocomplete="off" value="' + upEsc_(cari) + '" oninput="' + aksi + '(this.value)"></label>' +
    '<div class="up-to-kelompok" id="up-to-kelompok-' + t + '" role="group" aria-label="Kelompokkan menurut"><span>Kelompokkan menurut</span><div class="up-chip-deret">' + UP_TO_KELOMPOK.map(function (g) {
      const ya = UP_TO[t].g === g[0]; return '<button type="button" class="up-chip' + (ya ? " active" : "") + '" data-kelompok="' + g[0] + '" aria-pressed="' + ya + '" onclick="upToKelompokkan(&quot;' + t + '&quot;,&quot;' + g[0] + '&quot;)">' + g[1] + '</button>';
    }).join("") + '</div></div></div>';
}
function upToWadah_(t) { return document.getElementById(t === "kira" ? "up-pg-daftar" : t === "skema" ? "up-sk-daftar" : "up-gv-daftar"); }
function upToGambar_(t) { if (t === "kira") upPgDaftar_(); else if (t === "skema") upSkDaftar_(); else upGvDaftar_(); }
function upToUrutkan(t, k) {
  const S = UP_TO[t], el = upToWadah_(t), kol = el && el.querySelector('.up-tabelwrap thead [data-k="' + k + '"]'), arah = kol ? kol.parentNode.getAttribute("aria-sort") : "none";   // dari yang TAMPIL: S.k bisa kolom yang sedang tidak ada
  S.a = arah === "ascending" ? -1 : arah === "descending" ? 1 : k === "nama" ? 1 : -1; S.k = k;   // klik pertama: angka terbesar dulu, nama dari A
  const lekat = !!(el && el.querySelector(".up-lekat.lekat"));
  upToGambar_(t);
  if (lekat) upLekatKeAwal_(el);   // diurutkan dari tengah tabel: yang dicari ada di puncaknya
}
function upToKelompokkan(t, g) {
  UP_TO[t].g = g;
  document.querySelectorAll("#up-to-kelompok-" + t + " .up-chip").forEach(function (b) { const ya = b.dataset.kelompok === g; b.classList.toggle("active", ya); b.setAttribute("aria-pressed", String(ya)); });
  upToGambar_(t);
}
/** Mengganti isi daftar tanpa kehilangan tempat: geseran ke samping dan fokus papan ketik (judul kolom, nama orang) dikembalikan. */
function upToPasang_(el, html) {
  const w = el.querySelector(".up-tabelwrap"), geser = w ? w.scrollLeft : 0, f = document.activeElement, kunci = f && f.dataset && w && w.contains(f) ? f.dataset.k : "";
  el.innerHTML = html;
  const b = el.querySelector(".up-tabelwrap"); if (!b) return;
  upLekat_(b.querySelector("table"));
  if (geser) b.scrollLeft = geser;
  const tuju = kunci ? b.querySelector('[data-k="' + kunci + '"]') : null; if (tuju) tuju.focus({ preventScroll: true });
}
/** Judul kolom yang menempel di bawah kartu tab selama tabelnya digulir. Aman dipanggil dengan null; peramban tanpa ResizeObserver tetap memakai judul aslinya. */
function upLekat_(tabel) {
  if (!tabel || !tabel.tHead || typeof ResizeObserver !== "function") return;
  const w = tabel.parentNode, k = document.createElement("div"), d = document.createElement("div"), s = document.createElement("table");
  k.className = "up-lekat-wadah"; d.className = "up-lekat"; d.setAttribute("aria-hidden", "true"); s.className = "up-tabel up-to-tabel";
  s.appendChild(tabel.tHead.cloneNode(true)); s.querySelectorAll("button").forEach(function (b) { b.tabIndex = -1; });
  d.appendChild(s); w.parentNode.insertBefore(k, w); k.appendChild(d); k.appendChild(w);
  const asli = tabel.tHead.rows[0], tiru = s.tHead.rows[0];
  const ukur = function () {
    const lebar = tabel.getBoundingClientRect().width, tinggi = asli.getBoundingClientRect().height, bilah = document.getElementById("up-tabbilah");
    if (!lebar) return;   // tabnya sedang tertutup; ukurannya dibaca lagi waktu dibuka
    s.style.width = lebar + "px"; tiru.style.height = tinggi + "px"; d.style.height = tinggi + "px"; w.style.marginTop = -tinggi + "px";   // di pembungkusnya, bukan di salinannya: jarak negatif milik yang sticky membuatnya menggantung setinggi dirinya sesudah tabelnya habis
    Array.prototype.forEach.call(asli.cells, function (c, i) { tiru.cells[i].style.width = c.getBoundingClientRect().width + "px"; });
    if (bilah && bilah.offsetHeight) d.style.top = (parseFloat(getComputedStyle(bilah).top) || 0) + bilah.offsetHeight - 1 + "px";
    d.scrollLeft = w.scrollLeft; upLekatGulir_();
  };
  ukur();   // langsung, bukan menunggu pengamatnya: sebelum diukur salinannya masih makan tempat setinggi dirinya, dan upLekatKeAwal_ menggulir terlalu jauh
  const ro = new ResizeObserver(ukur); ro.observe(w); ro.observe(tabel); Array.prototype.forEach.call(asli.cells, function (c) { ro.observe(c); });   // selnya juga: huruf yang tiba belakangan menggeser kolom tanpa mengubah lebar tabel
  const ikut = function (dari, ke) { dari.addEventListener("scroll", function () { if (Math.abs(ke.scrollLeft - dari.scrollLeft) > 1) ke.scrollLeft = dari.scrollLeft; }, { passive: true }); };
  ikut(w, d); ikut(d, w);
  if (!UP_LEKAT_SIAP) { UP_LEKAT_SIAP = true; window.addEventListener("scroll", upLekatGulir_, { passive: true }); }
}
let UP_LEKAT_SIAP = false;
/** Kelas lekat = salinannya sedang menggantung di atas baris: sudutnya disiku dan berbayang. */
function upLekatGulir_() { document.querySelectorAll(".up-lekat").forEach(function (d) { d.classList.toggle("lekat", d.getBoundingClientRect().top > d.nextElementSibling.getBoundingClientRect().top + 1); }); }
function upLekatKeAwal_(el) {
  const d = el.querySelector(".up-lekat"); if (!d) return;
  window.scrollBy({ top: d.nextElementSibling.getBoundingClientRect().top - (parseFloat(getComputedStyle(d).top) || 0), behavior: "instant" });
}
function upGvWadah_() {
  let el = document.getElementById("up-v3");
  if (el) return el;
  const j = document.getElementById("up-hasil"); if (!j || !j.parentNode) return null;
  el = document.createElement("div"); el.id = "up-v3";
  j.parentNode.appendChild(el);
  return el;
}

const UP_GV_LABEL = "SIMULASI v3 – bukan slip gaji";
let UP_GV = { data: null, periode: "", ingin: "", sub: "ringkasan", memuat: false, hitung: false, minta: 0, galat: "", pesanHitung: "", cari: "" };

function upGvLabel_() { return (UP_GV.data && UP_GV.data.label) || UP_GV_LABEL; }
function upGvCap_() { return ' <span class="up-gv-cap">' + upEsc_(upGvLabel_()) + '</span>'; }
function upGvJudul_(teks) { return '<div class="up-gv-judul">' + teks + upGvCap_() + '</div>'; }
function upGvRpTanda_(n) {
  if (n === null || n === undefined || !isFinite(Number(n))) return "-";
  const x = Math.round(Number(n));
  return (x > 0 ? "+" : x < 0 ? "-" : "") + "Rp " + Math.abs(x).toLocaleString("id-ID");
}

/** Ambil hasil tersimpan satu periode ("" = periode terbaru yang sudah dihitung). Jawaban permintaan LAMA dibuang. */
function upGvMuat(periode, ingin) {
  if (!upGvWadah_()) return;
  const nomor = ++UP_GV.minta;
  UP_GV.memuat = true; UP_GV.galat = ""; UP_GV.pesanHitung = ""; UP_GV.periode = periode || ""; UP_GV.ingin = ingin === undefined ? UP_GV.periode : ingin;
  upGvRender_();
  return fetch(UP_API_URL, { method: "POST", body: JSON.stringify({ idToken: UP_ID_TOKEN, action: "getGajiV3Beta", payload: { periode: periode || "" } }) })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (nomor !== UP_GV.minta) return;
      UP_GV.memuat = false;
      if (!d || !d.success) { UP_GV.galat = (d && d.error) || "Gagal memuat simulasi gaji v3."; UP_GV.ingin = ""; }   // memilih periode yang sama lagi = mencoba lagi
      else { UP_GV.data = d; UP_GV.periode = d.periode || ""; }
    }, function () {
      if (nomor !== UP_GV.minta) return;
      UP_GV.memuat = false;
      UP_GV.galat = "Tidak bisa menghubungi server -- periksa sambungan lalu coba lagi."; UP_GV.ingin = "";
    })
    .then(function () { if (nomor === UP_GV.minta) { upGvRender_(); upMasuk_("v3"); } });
}
function upGvGantiSub(s) { UP_GV.sub = s; upGvRender_(); }
/** Isi tab saat dibuka atau periodenya diganti. UP_GV.ingin = periode bersama yang terakhir diikuti; periode bersama yang tidak punya
 *  simulasi tidak diminta lagi tiap tab dibuka: yang tampil tetap, dan bedanya disebut (#up-gv-lain). */
function upGvIsi_() {
  const D = UP_GV.data, p = UP_PERIODE;
  if (!UP_GV.hitung) {
    if (!D && ((!UP_GV.memuat && !UP_GV.galat) || UP_GV.ingin !== p)) { upGvMuat(p); return; }
    if (D && p && UP_GV.ingin !== p && (D.daftarPeriode || []).some(function (x) { return x.periode === p; })) { upGvMuat(p); return; }
  }
  upGvRender_();
}

/* Hitung satu periode (owner & finance). Nama aksinya berawalan 'hitung', jadi penjaga fetch global MENGULANGNYA bila sambungan
   putus. Aman di sini: hitungan menimpa hasil periode itu saja di sheet milik simulasi (idempoten), dan server menolak hitungan
   kedua selama yang pertama berjalan. Periode yang dihitung = periode yang sedang DITAMPILKAN, dikunci saat tombol ditekan. */
function upGvHitung() {
  if (UP_GV.hitung || !UP_GV.data) return;
  const periode = UP_GV.data.periode;
  UP_GV.hitung = true; UP_GV.pesanHitung = "";
  upGvRender_();
  return fetch(UP_API_URL, { method: "POST", body: JSON.stringify({ idToken: UP_ID_TOKEN, action: "hitungGajiV3Beta", payload: { periode: periode } }) })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      UP_GV.hitung = false;
      if (!d || !d.success) { UP_GV.pesanHitung = "Hitung simulasi " + upNamaPeriode_(periode) + " gagal: " + ((d && d.error) || "jawaban server tidak dikenal"); upGvRender_(); return; }
      UP_GV.pesanHitung = "";
      return upGvMuat(periode);
    }, function () {
      UP_GV.hitung = false;
      UP_GV.pesanHitung = "Hitung simulasi " + upNamaPeriode_(periode) + " tidak terkonfirmasi -- sambungan terputus. Hitungannya mungkin tetap berjalan di server (+-1 menit); muat ulang halaman sesudah itu.";
      upGvRender_();
    });
}

function upGvRender_() {
  const wadah = upGvWadah_();
  if (!wadah) return;
  let html;
  try { html = upGvHtml_(); }
  catch (e) { html = '<div class="up-gv-label" id="up-gv-label">' + upEsc_(UP_GV_LABEL) + '</div><div class="up-gv-kosong up-gv-awas" id="up-gv-cacat">Data sudah diterima tetapi gagal ditampilkan (' + upEsc_(String(e && e.message || e)) + '). Ini cacat tampilan, bukan gangguan jaringan.</div>'; }
  wadah.innerHTML = '<div class="up-kartu">' + html + '</div>';
  upLekat_(document.getElementById("up-gv-t-orang"));
  upPeriodeTampil_();
}

function upGvHtml_() {
  const D = UP_GV.data;
  let h = '<div class="up-gv-label" id="up-gv-label">' + upEsc_(upGvLabel_()) + '</div>';
  if (!D && UP_GV.memuat) return h + '<div class="rjd-muat" id="up-gv-memuat"><span class="rjd-muat-teks">Memuat simulasi gaji v3...</span><span class="rjd-muat-jahit"></span></div>';
  if (!D) return h + '<div class="up-gv-kosong up-gv-awas" id="up-gv-galat">' + upEsc_(UP_GV.galat || "Belum ada data.") + ' <button type="button" class="up-btn up-btn-kecil up-btn-putih" onclick="upGvMuat(UP_GV.periode)">Coba lagi</button></div>';
  h += '<div class="up-gv-ket" id="up-gv-pengantar">Pembanding skema gaji v3 di samping gajian resmi, untuk periode ' + upEsc_((D.periodeBeta || []).map(upNamaPeriode_).join(", ")) +
    (D.periodeUji ? ' (ditambah periode uji ' + upEsc_(upNamaPeriode_(D.periodeUji)) + ')' : '') + '. Slip, buku kas, dan buku kasbon tidak berubah oleh apa pun di tab ini.</div>';
  if (UP_PERIODE && D.periode !== UP_PERIODE && !UP_GV.memuat && !(D.daftarPeriode || []).some(function (x) { return x.periode === UP_PERIODE; }))
    h += '<div class="up-gv-ket up-gv-awas" id="up-gv-lain">Periode ' + upEsc_(upNamaPeriode_(UP_PERIODE)) + ' tidak punya simulasi. Yang tampil ' + upEsc_(upNamaPeriode_(D.periode)) + '.</div>';
  if (D.bolehHitung) h += '<div class="up-slip-bilah"><button type="button" class="up-btn up-btn-kecil up-btn-putih" id="up-gv-hitung" onclick="upGvHitung()"' + (UP_GV.hitung || UP_GV.memuat ? " disabled" : "") + '>' +
    (UP_GV.hitung ? "Menghitung simulasi (+-1 menit)" : (D.dihitung ? "Hitung ulang simulasi " : "Hitung simulasi ") + upEsc_(upNamaPeriode_(D.periode))) + '</button></div>';
  if (UP_GV.memuat) h += '<div class="up-gv-ket" id="up-gv-memuat">Memuat periode yang dipilih... angka di bawah masih milik ' + upEsc_(upNamaPeriode_(D.periode) || "periode sebelumnya") + '.</div>';
  if (UP_GV.pesanHitung) h += '<div class="up-gv-ket up-gv-awas" id="up-gv-pesan-hitung">' + upEsc_(UP_GV.pesanHitung) + '</div>';
  if (UP_GV.galat) h += '<div class="up-gv-ket up-gv-awas" id="up-gv-galat">' + upEsc_(UP_GV.galat) + '</div>';
  (D.catatan || []).filter(function (c) { return !/bukan periode beta/.test(c); }).forEach(function (c) { h += '<div class="up-gv-ket up-gv-awas">' + upEsc_(c) + '</div>'; });
  if ((D.parameterGalat || []).length) h += '<div class="up-gv-ket up-gv-awas" id="up-gv-parameter-galat">Sheet parameter bermasalah -- Hitung ditolak sampai dibetulkan: ' + D.parameterGalat.map(upEsc_).join("; ") + '.</div>';

  const SUB = [["ringkasan", "Ringkasan"], ["komponen", "Komponen v3"], ["sewing", "Sewing per lokasi"], ["orang", "Per orang"], ["peta", "Peta Tarif"], ["borongan", "Dua cara borongan"], ["tren", "Tren"], ["mutu", "Mutu data"]];
  if (!D.dihitung) {
    h += '<div class="up-gv-kosong" id="up-gv-belum">Periode ' + upEsc_(upNamaPeriode_(D.periode)) + ' BELUM dihitung. Simulasi dihitung sesudah gajian resmi periode itu diimpor ke Buku Gaji' +
      (D.bolehHitung ? ' -- lalu tekan Hitung simulasi.' : '; minta owner / finance menekan Hitung simulasi.') + '</div>';
    if ((D.tren || []).length) h += upGvTren_(D);
    return h;
  }
  const J = D.jendela || {}, P = D.parameter || {};
  h += '<div class="up-gv-ket" id="up-gv-jejak">Dihitung ' + upEsc_(D.waktu) + ' WIB' + (D.oleh ? ' oleh ' + upEsc_(D.oleh) : '') + ' &middot; jendela ' + upEsc_(upGvTgl_(J.dari)) + ' - ' + upEsc_(upGvTgl_(J.sampai)) +
    ' &middot; standar ' + upGvRp_(P.standarUpahHarian) + ' per hari, ' + upGvAngka_(P.jamEfektif, P.jamEfektif % 1 ? 1 : 0) + ' jam -> ' + (D.tarifPerMenit ? "Rp " + upGvAngka_(D.tarifPerMenit, 2) : "-") + ' per menit SMV</div>';
  h += '<div class="up-chip-deret" id="up-gv-sub">' + SUB.map(function (s) {
    const n = s[0] === "mutu" ? (D.mutu || []).length : 0, aktif = UP_GV.sub === s[0];
    return '<button type="button" class="up-chip' + (aktif ? ' active' : '') + '" data-sub="' + s[0] + '" aria-pressed="' + aktif + '" onclick="upGvGantiSub(&quot;' + s[0] + '&quot;)">' + s[1] + (n ? " <b>" + n + "</b>" : "") + '</button>';
  }).join("") + '</div>';
  h += '<div id="up-gv-isi" data-sub="' + upEsc_(UP_GV.sub) + '">' + ({ ringkasan: upGvRingkasan_, komponen: upGvKomponen_, sewing: upGvSewing_, orang: upGvOrang_, peta: upGvPeta_, borongan: upGvBorongan_, tren: upGvTren_, mutu: upGvMutu_ }[UP_GV.sub] || upGvRingkasan_)(D) + '</div>';
  return h;
}

/* 1. Ringkasan perusahaan: Internal | Subkon | Gabungan.
 * Bayaran subkon (pcs yang disetor x tarifnya, dikurangi koreksi di notanya: O.potong) ikut di beban dan persennya sejak 31 Des 2026, sama besar di upah resmi dan v3: omsetnya memang sudah di pembagi.
 * Kotak Gajian resmi dan v3 tetap gajinya saja, supaya sama dengan ringkasan gajian di atas tab. R.ongkosSubkon null = hasil yang dihitung sebelum itu. */
function upGvRumusSub_(O, rp) { return "pcs yang disetor x tarif" + (O.potong ? ", dikurangi koreksi nota" + (rp ? " " + upGvRp_(O.potong) : "") : ""); }
function upGvSubkon_(R) {
  const O = R.ongkosSubkon, L = O ? O.lokasi || [] : []; if (!L.length) return "";
  const baris = L.map(function (x) {
    return '<tr>' + upGvSel_(upEsc_(x.lokasi)) + upGvSel_(upGvRp_(x.omset), 1) + upGvSel_(upGvAngka_(x.pcs), 1) + upGvSel_(x.hcm ? 'lewat gaji HCM' : (x.rupiah || !x.belum ? upGvRp_(x.rupiah) : "") + (x.belum ? ' <span class="up-gv-tanda">' + upGvAngka_(x.belum) + ' tanpa tarif</span>' : "") + (x.potong ? ' <span class="up-gv-tanda">koreksi -' + upGvRp_(x.potong) + '</span>' : ""), 1) +
      upGvSel_(x.hcm || x.belum || !x.omset ? "-" : upGvPersen_(x.rupiah / x.omset * 100), 1) + '</tr>';
  });
  return '<div class="up-gv-ket" id="up-gv-subkon-judul"><b>Subkon satu per satu</b></div>' + upGvTabel_("up-gv-t-subkon", [["Tempat"], ["Omset", 1], ["Pcs", 1], ["Bayaran", 1], ["% omset", 1]], baris);
}
function upGvRingkasan_(D) {
  const R = D.ringkasan, K = [R.internal, R.subkon, R.gabungan], O = R.ongkosSubkon || null, GJ = R.gaji || { resmi: R.gabungan.bebanResmi, v3: R.gabungan.bebanV3 }, adaSub = !!O && (O.rupiah > 0 || O.belum > 0);
  const brs = function (id, nama, f) { return '<tr data-baris="' + id + '">' + upGvSel_(nama) + K.map(function (k) { return upGvSel_(f(k), 1); }).join("") + '</tr>'; };
  const baris = [
    brs("omset", "Omset terproduksi", function (k) { return upGvRp_(k.omset); }),
    brs("resmi", "Beban upah resmi (bruto)", function (k) { return upGvRp_(k.bebanResmi); }),
    brs("persen-resmi", "Beban resmi, % omset", function (k) { return upGvPersen_(k.persenResmi); }),
    brs("v3", "Beban upah v3 (simulasi)", function (k) { return upGvRp_(k.bebanV3); }),
    brs("persen-v3", "Beban v3, % omset", function (k) { return upGvPersen_(k.persenV3); }),
    brs("selisih", "Selisih v3 - resmi", function (k) { return upGvRpTanda_(k.selisih); }),
    brs("sisa-resmi", "Sisa setelah upah resmi", function (k) { return upGvRp_(k.sisaResmi); }),
    brs("sisa-v3", "Sisa setelah upah v3", function (k) { return upGvRp_(k.sisaV3); })
  ];
  const adaBiaya = R.biayaNonUpah !== null && R.biayaNonUpah !== undefined;
  if (adaBiaya) {
    baris.push(brs("laba-resmi", "Laba / rugi dengan upah resmi", function (k) { return k.labaResmi === null || k.labaResmi === undefined ? "-" : upGvRpTanda_(k.labaResmi); }));
    baris.push(brs("laba-v3", "Laba / rugi dengan upah v3", function (k) { return k.labaV3 === null || k.labaV3 === undefined ? "-" : upGvRpTanda_(k.labaV3); }));
  }
  let h = upGvJudul_("Ringkasan perusahaan " + upEsc_(upNamaPeriode_(D.periode)));
  const G = R.gabungan, bersama = adaSub ? "bersama subkon " : "", kotak = function (kelas, nama, angka, sub) { return '<div class="up-kotak' + kelas + '"><span>' + nama + '</span><b>' + angka + '</b><span>' + sub + '</span></div>'; };
  h += '<div class="up-ringkas" id="up-gv-banding">' + kotak("", "Gajian resmi", upGvRp_(GJ.resmi), "bruto, sebelum potongan kasbon; " + bersama + upGvPersen_(G.persenResmi) + " dari omset") + kotak("", "Kalau memakai v3", upGvRp_(GJ.v3), bersama + upGvPersen_(G.persenV3) + " dari omset") +
    (adaSub ? kotak("", "Bayaran subkon", upGvRp_(O.rupiah), upGvRumusSub_(O, true) + (O.belum ? "; " + upGvAngka_(O.belum) + " barang belum punya tarif" : "")) : "") +
    kotak(" up-kotak-utama", "Selisih v3 - resmi", upGvRpTanda_(G.selisih), upGvAngka_(R.naik) + " naik, " + upGvAngka_(R.turun) + " turun, " + upGvAngka_(R.tetap) + " tetap") + '</div>';
  h += upGvTabel_("up-gv-t-ringkasan", [[""], ["Internal", 1], ["Subkon", 1], ["Gabungan", 1]], baris);
  h += '<div class="up-gv-ket" id="up-gv-ringkasan-ket">' + upGvAngka_(R.orang) + ' orang: <b>' + upGvAngka_(R.naik) + '</b> naik, <b>' + upGvAngka_(R.turun) + '</b> turun, <b>' + upGvAngka_(R.tetap) + '</b> tetap (beda sampai Rp 1.000 dihitung tetap). ' +
    'Porsi upah sasaran ' + upGvPersen_(R.porsiTargetPersen) + ' omset (pembanding saja). ' +
    (adaBiaya ? 'Biaya non-upah ' + upGvRp_(R.biayaNonUpah) + ' per periode hanya dikurangkan di kolom Gabungan.' : '<span id="up-gv-tanpa-biaya">Biaya non-upah belum diisi di sheet parameter, jadi laba / rugi tidak ditampilkan -- yang tampil sisa setelah beban upah.</span>') + ' ' +
    '<span id="up-gv-subkon-ket">' + (!O ? 'Bayaran subkon belum ikut dihitung di periode ini.' : !adaSub ? 'Tidak ada bayaran subkon di luar gaji HCM di periode ini.' :
      'Bayaran subkon sama besar di upah resmi dan v3, dan ikut di kedua persennya.' + (O.belum ? ' <b>' + upGvAngka_(O.belum) + ' barang belum punya tarif, jadi persennya masih terlalu rendah.</b>' : '') +
      (O.kas === null || O.kas === undefined ? '' : ' Yang keluar dari Buku Kas untuk subkon di rentang tanggal ini ' + upGvRp_(O.kas) + '; bisa berbeda karena DP dan nota dibayar di tanggal lain.')) + '</span></div>';
  return h + upGvSubkon_(R);
}

/* 2. Komponen v3 */
function upGvKomponen_(D) {
  const baris = (D.komponen || []).map(function (k) { return '<tr>' + upGvSel_(upEsc_(k.nama)) + upGvSel_(upGvRp_(k.rupiah), 1) + upGvSel_(upGvPersen_(k.persenOmset), 1) + '</tr>'; });
  const T = D.komponenTotal || {};
  return upGvJudul_("Komponen gaji v3 " + upEsc_(upNamaPeriode_(D.periode))) +
    upGvTabel_("up-gv-t-komponen", [["Komponen"], ["Rupiah", 1], ["% omset gabungan", 1]], baris, '<tr class="up-gv-kaki">' + upGvSel_(upEsc_(T.nama || "Total v3")) + upGvSel_(upGvRp_(T.rupiah), 1) + upGvSel_(upGvPersen_(T.persenOmset), 1) + '</tr>') +
    '<div class="up-gv-ket">Upah Hasil = menit SMV x tarif per menit (operator & leader Sewing). Jaminan Belajar hanya untuk operator dengan masa kerja di bawah 3 periode gaji, ' +
    (D.masaKerja ? 'dihitung dari riwayat HCM Gaji Karyawan (periode pertama yang berabsensi atau berbruto). ' : 'dihitung dari Tanggal Masuk (aturan lama). ') +
    'Pool Cutting & Finishing = yang dibayarkan sesudah lantai. Admin = gaji resmi (termasuk divisi yang tidak diatur v3). ' +
    (D.ringkasan.ongkosSubkon ? 'Subkon = bayaran subkon (' + upGvRumusSub_(D.ringkasan.ongkosSubkon) + '), atau gaji resminya untuk yang masih digaji lewat HCM.' : 'Subkon = gaji resmi HCM orang subkon.') + '</div>';
}

/* 3. Sewing per lokasi */
function upGvSewing_(D) {
  const P = D.parameter || {};
  const baris = (D.sewing || []).map(function (s) {
    return '<tr>' + upGvSel_(upEsc_(s.lokasi || "(kosong)")) + upGvSel_(upGvAngka_(s.operator), 1) + upGvSel_(upGvAngka_(s.leader), 1) + upGvSel_(upGvPersen_(s.efisiensi === null || s.efisiensi === undefined ? null : s.efisiensi * 100), 1) +
      upGvSel_(upGvPersen_(s.bonusLine === null || s.bonusLine === undefined ? null : s.bonusLine * 100), 1) + upGvSel_(upGvRp_(s.omset), 1) + upGvSel_(upGvRp_(s.upahV3), 1) + upGvSel_(upGvPersen_(s.persenV3), 1) +
      upGvSel_(upGvRp_(s.upahResmi), 1) + upGvSel_(upGvPersen_(s.persenResmi), 1) + upGvSel_(upGvRp_(s.jaminan), 1) + upGvSel_(upGvAngka_(s.dihitung), 1) + upGvSel_(s.rataHariV3 === null ? "-" : upGvRp_(s.rataHariV3), 1) +
      upGvSel_(s.rataHariResmi === null ? "-" : upGvRp_(s.rataHariResmi), 1) + upGvSel_(upGvAngka_(s.rendahV3), 1) + upGvSel_(upGvAngka_(s.rendahResmi), 1) + '</tr>';
  });
  return upGvJudul_("Sewing per lokasi " + upEsc_(upNamaPeriode_(D.periode))) +
    upGvTabel_("up-gv-t-sewing", [["Lokasi"], ["Operator", 1], ["Leader", 1], ["Efisiensi line", 1], ["Bonus line", 1], ["Omset", 1], ["Upah v3", 1], ["% omset", 1], ["Upah resmi", 1], ["% omset", 1], ["Jaminan", 1],
      ["Operator dihitung", 1], ["Rata per hari v3", 1], ["Rata per hari resmi", 1], ["Rendah v3", 1], ["Rendah resmi", 1]], baris) +
    '<div class="up-gv-ket">Efisiensi line = menit SMV operator &divide; (hari x ' + upGvAngka_(P.jamEfektif, P.jamEfektif % 1 ? 1 : 0) + ' jam x 60); menit & hari Leader tidak ikut. Hari = yang lebih besar antara Absensi HCM dan jumlah hari melapor. ' +
    'Statistik per hari hanya menghitung operator dengan minimal ' + upGvAngka_(P.hariMinStatistik) + ' hari; "rendah" = di bawah ' + upGvRp_(P.batasUpahRendah) + ' per hari.</div>';
}

/* Sel masa kerja (periode gaji). Sejak gs 7 Des 2026 masa kerja DITURUNKAN dari riwayat HCM Gaji Karyawan (SPEC-GAJI-V3-BETA bagian 4):
   periode pertama yang berabsensi atau berbruto = 0. Hasil yang dihitung sebelum itu tidak membawa D.masaKerja -- angkanya masih aturan
   Tanggal Masuk (kosong = "tidak diketahui"), jadi digambar dengan aturan LAMA; server menambah catatan "Hitung ulang" untuknya.
   ">=" = periode pertamanya adalah periode TERTUA di HCM, jadi masa kerja sebenarnya bisa lebih lama. */
function upGvMasaKerja_(x, D) {
  const MK = D.masaKerja, kosong = x.masaKerja === null || x.masaKerja === undefined;
  if (!MK) return kosong ? '<span class="up-gv-samar">tidak diketahui</span>' : upGvAngka_(x.masaKerja) + " bln";
  if (kosong) return "-";
  if (!x.periodePertama) return upGvAngka_(x.masaKerja) + ' bln<span class="up-gv-mk" data-mk="belum"><span class="up-gv-samar">belum pernah aktif</span></span>';
  const awal = !!MK.mulai && x.periodePertama === MK.mulai;
  return (awal ? "&ge;" : "") + upGvAngka_(x.masaKerja) + ' bln<span class="up-gv-mk" data-mk="' + (awal ? "awal" : "sejak") + '">sejak ' + upEsc_(x.periodePertama) +
    (x.jeda > 2 ? ' &middot; <span class="up-gv-samar" data-mk-jeda="' + upEsc_(x.jeda) + '">jeda ' + upGvAngka_(x.jeda) + '</span>' : "") + '</span>';
}

/* 4. Per orang -- hanya bila server mengirimnya (owner & finance). 31 Des 2026: 17 kolom jadi 8, karena Gaji v3, Gaji resmi, dan Selisih terpotong di kanan di
   layar laptop. Lokasi, divisi, dan peran turun ke bawah nama; menit di bawah hari; per hari di bawah Gaji v3; status di bawah Selisih. Bonus line, jaminan, fee
   leader, dan bagian pool jadi satu kolom yang menyebut asalnya: tiap orang hampir selalu hanya punya satu di antaranya. */
const UP_GV_LAIN = [["bonus", "bonus line"], ["jaminan", "jaminan"], ["feeLeader", "fee leader"], ["pool", "bagian pool"]];
const UP_GV_KOLOM = [["nama", "Nama"], ["masa", "Masa kerja", 1], ["hari", "Hari", 1], ["hasil", "Upah hasil", 1], ["lain", "Komponen lain", 1], ["v3", "Gaji v3", 1], ["resmi", "Gaji resmi", 1], ["selisih", "Selisih", 1]];
function upGvLain_(x) { return UP_GV_LAIN.reduce(function (s, k) { return s + (Number(x[k[0]]) || 0); }, 0); }
function upGvOrang_(D) {
  const h = upGvJudul_("Per orang " + upEsc_(upNamaPeriode_(D.periode)));
  if (!D.bolehOrang || !D.perOrang) return h + '<div class="up-gv-kosong" id="up-gv-orang-tertutup">Rincian per orang hanya untuk owner dan finance.</div>';
  return h + upToBilah_("v3", "up-gv-cari", UP_GV.cari, "upGvCari") + '<div id="up-gv-daftar">' + upGvOrangTabel_(D) + '</div>' +
    '<div class="up-gv-ket" id="up-gv-orang-ket">Klik judul kolom untuk mengurutkan; mula-mula yang paling turun di atas. Angka ini SIMULASI: bukan slip, bukan dasar pembayaran. ' +
      'Komponen lain = bonus line, jaminan, fee leader, dan bagian pool. Bagian pool yang lebih kecil dari lantainya diganti lantai, jadi Gaji v3-nya bisa lebih besar. Admin dan subkon memakai gaji resmi. ' + (D.masaKerja ?
      'Masa kerja = jumlah periode gaji sejak periode pertama orang itu di HCM Gaji Karyawan yang berabsensi atau berbruto (periode pertama = 0; belum pernah aktif = 0). ' +
      '"&ge;" = periode pertamanya adalah periode tertua di HCM (' + upEsc_(D.masaKerja.mulai || "-") + '), jadi masa kerja sebenarnya bisa lebih lama. ' +
      '"jeda" = pernah tidak aktif lebih dari 2 periode; masa kerja tetap dihitung dari kemunculan pertama. Jaminan Belajar hanya untuk operator bermasa kerja 0-2.' :
      'Masa kerja "tidak diketahui" = Tanggal Masuk kosong di SD Master Operator, dan orang itu tidak mendapat Jaminan Belajar (aturan lama -- lihat catatan di atas).') + '</div>';
}
function upGvOrangTabel_(D) {
  const tampil = upToCocok_(D.perOrang, UP_GV.cari), sel = upGvSel_;
  if (!tampil.length) return '<div class="up-gv-kosong" id="up-gv-orang-tanpa">' + (UP_GV.cari.trim() ? "Tidak ada yang cocok dengan pencarian." : "Tidak ada orang di periode ini.") + '</div>';
  const nol = function (n) { return n ? upGvRp_(n) : "-"; }, anak = function (s) { return '<span class="up-pg-anak">' + s + '</span>'; };
  const lain = function (x) {   // satu asal: angkanya di atas, namanya di bawah; lebih dari satu: jumlahnya di atas, tiap asal dengan angkanya di bawah
    const ada = UP_GV_LAIN.filter(function (k) { return x[k[0]]; });
    return nol(upGvLain_(x)) + ada.map(function (k) { return anak(k[1] + (ada.length > 1 ? " " + upGvRp_(x[k[0]]) : "")); }).join("");
  };
  const hari = function (x) { return upGvAngka_(x.hari) + (x.menit ? anak(upGvAngka_(x.menit) + " mnt") : ""); };
  const jumlah = function (kelas, judul, daftar) {
    const J = {}; ["hari", "menit", "upahHasil", "bonus", "jaminan", "feeLeader", "pool", "gajiV3", "resmi", "selisih"].forEach(function (k) { J[k] = daftar.reduce(function (s, o) { return s + (Number(o.x[k]) || 0); }, 0); });
    return '<tr class="' + kelas + '">' + sel(judul) + sel("-", 1) + sel(hari(J), 1) + sel(nol(J.upahHasil), 1) + sel(lain(J), 1) + sel("<b>" + upGvRp_(J.gajiV3) + "</b>", 1) + sel(upGvRp_(J.resmi), 1) + sel(upGvRpTanda_(J.selisih), 1) + '</tr>';
  };
  const baris = function (o) {
    const x = o.x;
    return '<tr data-orang="' + o.i + '" data-status="' + upEsc_(x.status) + '">' + sel('<span class="up-to-nama">' + upEsc_(x.nama) + '</span><span class="up-pg-lok">' + [x.lokasi, x.divisi, x.peran].filter(Boolean).map(upEsc_).join(" &middot; ") + '</span>') +
      sel(upGvMasaKerja_(x, D), 1) + sel(hari(x), 1) + sel(nol(x.upahHasil), 1) + sel(lain(x), 1) +
      sel("<b>" + upGvRp_(x.gajiV3) + "</b>" + (x.perHariV3 === null || x.perHariV3 === undefined ? "" : anak(upGvRp_(x.perHariV3) + " per hari")), 1) + sel(upGvRp_(x.resmi), 1) +
      sel(upGvRpTanda_(x.selisih) + '<span class="up-pg-anak up-gv-status up-gv-' + upEsc_(x.status) + '">' + upEsc_(x.status) + '</span>', 1) + '</tr>';
  };
  return upGvTabel_("up-gv-t-orang", upToKepala_("v3", UP_GV_KOLOM), upToBaris_("v3", UP_GV_KOLOM, tampil, baris, jumlah), jumlah("up-to-total", UP_GV.cari.trim() ? "Jumlah yang tampil" : "Jumlah", tampil), "up-to-tabel");
}
/** Hanya daftar orangnya: kotak cari dan pilihan kelompoknya tidak digambar ulang. */
function upGvDaftar_() {
  const el = document.getElementById("up-gv-daftar"); if (!el || !UP_GV.data || !UP_GV.data.perOrang) return;
  let html;
  try { html = upGvOrangTabel_(UP_GV.data); }
  catch (e) { html = '<div class="up-gv-kosong up-gv-awas" id="up-gv-cacat">Daftarnya gagal ditampilkan (' + upEsc_(String(e && e.message || e)) + '). Ini cacat tampilan, bukan gangguan jaringan.</div>'; }
  upToPasang_(el, html);
}
function upGvCari(v) { UP_GV.cari = String(v || ""); upGvDaftar_(); }

/* 5. Peta Tarif -- hanya bila server mengirimnya (owner & finance) */
function upGvPeta_(D) {
  let h = upGvJudul_("Peta Tarif " + upEsc_(upNamaPeriode_(D.periode)));
  if (!D.bolehOrang || !D.peta) return h + '<div class="up-gv-kosong" id="up-gv-peta-tertutup">Peta Tarif hanya untuk owner dan finance.</div>';
  const P = D.parameter || {};
  const baris = D.peta.map(function (x) {
    const pakai = x.standar === P.standarUpahHarian;
    return '<tr' + (pakai ? ' class="up-gv-dipakai"' : "") + '>' + upGvSel_(upGvRp_(x.standar) + (pakai ? ' <span class="up-gv-tanda">dipakai</span>' : "")) + upGvSel_(upGvRp_(x.total), 1) + upGvSel_(upGvPersen_(x.persenOmset), 1) +
      upGvSel_(upGvRp_(x.sisa), 1) + upGvSel_(x.rataHari === null || x.rataHari === undefined ? "-" : upGvRp_(x.rataHari), 1) + upGvSel_(upGvAngka_(x.rendah), 1) + upGvSel_(upGvRp_(x.jaminan), 1) + '</tr>';
  });
  return h + upGvTabel_("up-gv-t-peta", [["Standar upah per hari"], ["Total upah v3", 1], ["% omset", 1], ["Sisa setelah upah", 1], ["Rata operator per hari", 1], ["Operator rendah", 1], ["Jaminan", 1]], baris) +
    '<div class="up-gv-ket">Seandainya standar upah harian diubah dan semua parameter lain tetap. Pool Cutting & Finishing, Admin dan Subkon tidak bergantung pada standar ini.' + (D.ringkasan.ongkosSubkon ? ' Totalnya memuat bayaran subkon.' : '') + '</div>';
}

/* 6. Dua cara hitung borongan */
function upGvBorongan_(D) {
  const B = D.borongan;
  let h = upGvJudul_("Dua cara hitung borongan " + upEsc_(upNamaPeriode_(D.periode)));
  if (!B) return h + '<div class="up-gv-kosong" id="up-gv-borongan-kosong">Perbandingan tidak tersedia untuk periode ini (lihat Mutu data).</div>';
  const baris = (B.baris || []).map(function (x) {
    return '<tr>' + upGvSel_(upEsc_(x.divisi || "(kosong)")) + upGvSel_(upGvAngka_(x.baris), 1) + upGvSel_(upGvAngka_(x.pcs), 1) + upGvSel_(upGvRp_(x.A), 1) + upGvSel_(upGvRp_(x.B), 1) + upGvSel_(upGvRpTanda_(x.A - x.B), 1) +
      upGvSel_(upGvAngka_(x.pcsTanpaTarif), 1) + upGvSel_(upGvRp_(x.nilaiTanpaTarif), 1) + upGvSel_(upGvAngka_(x.pcsTarifTanpaCT), 1) + upGvSel_(upGvRp_(x.nilaiTarifTanpaCT), 1) + '</tr>';
  });
  return h + upGvTabel_("up-gv-t-borongan", [["Divisi"], ["Baris laporan", 1], ["Pcs", 1], ["A: menit x tarif menit", 1], ["B: pcs x tarif pcs", 1], ["A - B", 1], ["Pcs tanpa tarif pcs", 1], ["Nilai A-nya", 1], ["Pcs bertarif tanpa CT", 1], ["Nilai B-nya", 1]], baris)
       +
    '<div class="up-gv-ket">Laporan harian ' + upEsc_(upGvTgl_(B.dari)) + ' - ' + upEsc_(upGvTgl_(B.sampai)) + ' (jendela umum periode), semua pelapor. Cara A = menit SMV x ' + (B.tarifPerMenit ? "Rp " + upGvAngka_(B.tarifPerMenit, 2) : "-") +
    ' per menit; cara B = Output x Tarif per Pcs di SD Tarif Borongan yang berlaku pada tanggal laporannya. Selisih A - B hanya berarti untuk baris yang punya KEDUANYA: dua kolom terakhir menyebut yang hanya punya salah satunya.</div>';
}

/* 7. Tren antar periode */
function upGvTren_(D) {
  const baris = (D.tren || []).map(function (t) {
    return '<tr>' + upGvSel_(upEsc_(upNamaPeriode_(t.periode)) + (t.uji ? ' <span class="up-gv-tanda">uji</span>' : "") + (t.tanpaSubkon ? ' <span class="up-gv-tanda">tanpa bayaran subkon</span>' : "")) + upGvSel_(upGvRp_(t.omset), 1) + upGvSel_(upGvPersen_(t.bebanV3Persen), 1) + upGvSel_(upGvPersen_(t.bebanResmiPersen), 1) +
      upGvSel_(t.rataHariV3 === null || t.rataHariV3 === undefined ? "-" : upGvRp_(t.rataHariV3), 1) + upGvSel_(t.rataHariResmi === null || t.rataHariResmi === undefined ? "-" : upGvRp_(t.rataHariResmi), 1) +
      upGvSel_((t.efisiensi || []).map(function (e) { return upEsc_(e.lokasi) + " " + upGvPersen_(e.efisiensi * 100); }).join(" &middot; ") || "-") + '</tr>';
  });
  return upGvJudul_("Tren antar periode") +
    upGvTabel_("up-gv-t-tren", [["Periode"], ["Omset gabungan", 1], ["Beban v3, % omset", 1], ["Beban resmi, % omset", 1], ["Rata operator per hari v3", 1], ["Rata operator per hari resmi", 1], ["Efisiensi line"]], baris) +
    '<div class="up-gv-ket">Hanya periode yang sudah dihitung. Periode uji ikut ditampilkan dan ditandai.' + ((D.tren || []).some(function (t) { return t.tanpaSubkon; }) ? ' Yang bertanda "tanpa bayaran subkon" dihitung sebelum bayaran subkon ikut, jadi persennya tidak bisa dibandingkan; hitung ulang periodenya.' : '') + '</div>';
}

/* Mutu data + parameter yang dipakai (asal tiap nilai) */
function upGvMutu_(D) {
  const baris = (D.mutu || []).map(function (m) {
    return '<tr>' + upGvSel_("<b>" + upEsc_(m.jenis) + "</b>") + upGvSel_(upGvAngka_(m.jumlah), 1) + upGvSel_(m.nilai === null || m.nilai === undefined ? "-" : upGvRp_(m.nilai), 1) + upGvSel_(upEsc_(m.catatan)) + '</tr>';
  });
  const P = D.parameter || {}, S = D.parameterSumber || {};
  const par = Object.keys(P).map(function (k) {
    return '<tr>' + upGvSel_(upEsc_(k)) + upGvSel_(P[k] === null || P[k] === undefined ? '<span class="up-gv-samar">kosong</span>' : upGvAngka_(P[k], Number(P[k]) % 1 ? 2 : 0), 1) + upGvSel_(upEsc_(S[k] || "bawaan")) + '</tr>';
  });
  return upGvJudul_("Mutu data " + upEsc_(upNamaPeriode_(D.periode))) +
    (baris.length ? upGvTabel_("up-gv-t-mutu", [["Hal"], ["Jumlah", 1], ["Nilai", 1], ["Catatan"]], baris) : '<div class="up-gv-kosong" id="up-gv-mutu-kosong">Tidak ada catatan mutu data untuk periode ini.</div>') +
    upGvJudul_("Parameter yang dipakai hitungan ini") +
    upGvTabel_("up-gv-t-parameter", [["Parameter"], ["Nilai", 1], ["Asal"]], par) +
    '<div class="up-gv-ket">Parameter diubah dengan MENAMBAH baris ber-Berlaku Sejak di sheet SD Parameter Gaji v3 Beta (mis. 2027 01), bukan menimpa baris lama; hasil periode yang sudah dihitung menyimpan parameter yang dipakainya.</div>';
}

/* ============================================================================
 * PERKIRAAN GAJI -- tab "Perkiraan" (butuh gs >= @588, perkiraan-gaji.js; Femri 29 Des 2026, "ya, bangun tab Perkiraan gaji").
 * Gaji satu periode dikira dari data SIMPRO sendiri, tanpa menunggu lembar gaji HCM diisi. HANYA MEMBACA: tidak ada tombol yang menulis,
 * tidak ada slip, dan tidak dicetak. Labelnya selalu tampil; angka di sini bukan dasar transfer.
 * Rute getPerkiraanGaji menjawab periode berjalan dan tiga sebelumnya. Periode bersama yang di luar itu tidak ditolak: server menjawab
 * periode terakhir yang selesai dan menandainya `luar`, lalu bedanya disebut di layar (#up-pg-lain) dan tombol periode menulis yang tampil.
 * Hitungannya bisa lebih dari semenit; server menyimpannya 30 menit, dan "Hitung ulang" (payload.segar) membuang simpanan itu.
 * ========================================================================== */
const UP_PG_LABEL = "PERKIRAAN – bukan slip gaji";
/**
 * BONUS LINE JAHIT (31 Des 2026, gs komponen-gaji.js kgBonusLine_): persen tiap line satu periode, tingkat yang tercapai, dan jaraknya ke tingkat berikutnya. Dipakai tab Komponen
 * gaji dan tab Perkiraan; BL = bonusLine di jawabannya (tidak ada = aturannya belum berlaku atau dimatikan: tidak digambar sama sekali). Persennya sama dengan pilihan Bulanan di
 * Laporan Harian, tab Produktivitas. berjalan = periodenya belum selesai, jadi "belum lengkap" bukan hal yang perlu ditunggu.
 */
function upBonusLineHtml_(BL, id, berjalan) {
  if (!BL || !BL.ada) return "";
  const T = BL.tingkat || [], tk = T.map(function (x) { return upGvAngka_(x[0]) + "% dapat " + upGvAngka_(x[1]) + "%"; }).join(", ");
  const baris = (BL.line || []).slice().sort(function (a, b) { return (b.persen === null ? -1 : b.persen) - (a.persen === null ? -1 : a.persen) || (a.nama < b.nama ? -1 : 1); }).map(function (l) {
    const naik = T.filter(function (x) { return l.persen !== null && x[0] > l.persen; })[0];
    const ket = l.sebab === "sedikit" ? "belum dinilai: hari masuknya baru " + upGvAngka_(l.hari) + ", paling sedikit " + upGvAngka_(BL.hariMin)
      : l.sebab === "tanpaAbsen" ? "tidak dinilai: lebih dari separuh hari masuknya tanpa absensi"
      : (l.bonus ? "bonus " + upGvAngka_(l.bonus) + "% dari upah hasil, " + upGvAngka_(l.baris) + " orang, " + upGvRp_(l.rupiah) : "belum dapat") + (naik ? " &#183; kurang " + upGvAngka_(Math.round((naik[0] - l.persen) * 10) / 10, 1) + " poin ke " + upGvAngka_(naik[1]) + "%" : "");
    return '<li data-line="' + upEsc_(l.nama) + '" class="' + (l.bonus ? "up-bl-dapat" : l.persen === null ? "up-bl-tanpa" : "") + '"><b class="up-bl-nama">' + upEsc_(l.nama) + '</b><span class="up-bl-persen">' + (l.persen === null ? "&#8211;" : upGvPersen_(l.persen)) + '</span><span class="up-bl-ket">' + ket + '</span></li>';
  }).join("");
  const smp = BL.sampai && BL.akhir && BL.sampai > BL.akhir ? BL.akhir : BL.sampai;   // hitungannya enam periode sekaligus: untuk periode lama, "sampai" sudah lewat ujung periodenya
  const sampai = smp ? "Persen line dihitung sampai " + upEsc_(upGvTgl_(smp)) + (BL.lengkap || berjalan ? "" : ", belum sampai " + upEsc_(upGvTgl_(BL.akhir))) : "Persen line belum bisa dihitung";
  return '<div class="up-bl' + (BL.lengkap || berjalan ? "" : " up-bl-belum") + '" id="' + id + '"><div class="up-bl-kepala"><b>Bonus line jahit</b><span>' + sampai + '</span></div>' +
    (baris ? '<ul class="up-bl-daftar">' + baris + '</ul>' : '<p class="up-bl-kosong">Belum ada line yang punya hari masuk di periode ini.</p>') +
    '<p class="up-bl-kaki">Persen line = menit jadi barang dari jam kerjanya, sama dengan Laporan Harian, tab Produktivitas, pilihan Bulanan. ' + (tk ? "Tingkatnya: " + tk + " dari upah hasil tiap operator jahitnya. " : "") + 'Angkanya diatur di <a href="/p/master.html">Data Master</a>, bagian Aturan gaji.</p></div>';
}
const UP_PG_RINCI = ["Koreksi kehadiran", "Premi tepat waktu", "Hadir penuh", "Skill", "Masa kerja", "Bonus tim", "Nominasi", "Hari masuk yang lupa absen", "Cuti dan sakit", "Lembur", "Bonus line"];
/* tanda per orang: [teks di baris, penjelasan di rincian]. Urutannya urutan tampil. */
const UP_PG_TANDA = [
  ["tanpaTarif", "tarif belum ada", "Belum punya tarif: belum pernah ada di lembar gaji HCM, atau ejaan namanya belum dipadankan di Data Master. Upah dasarnya Rp 0."],
  ["baru", "orang baru", "Orang jahit yang belum punya baris gaji: memakai tarif bawaan."],
  ["tarifLama", "tarif lama", "Tarifnya dari periode yang lebih lama daripada periode lalu."],
  ["tanpaWaktu", "laporan tanpa waktu", "Sebagian laporannya belum punya waktu proses, jadi upah hasilnya kurang dari yang seharusnya."],
  ["tanpaAbsen", "tanpa absen", "Bertarif per hari hadir tetapi tidak punya absen di rentang ini."],
  ["tanpaLapor", "tanpa laporan", "Masuk kerja dan bertarif hasil, tetapi tidak ada laporan harian atas namanya."],
  ["feeKira", "fee dikira", "Fee subkon dikira dari perbandingan fee terhadap upah hasil jahit lokasinya di periode terakhir yang dihitung HCM."],
  ["feeTidak", "fee tidak dikira", "Pernah mendapat fee subkon, tetapi perbandingannya tidak bisa dipakai. Fee ditulis Rp 0."],
  ["rentang", "rentang lain", "Rentang tanggalnya mengikuti baris gajinya di HCM, bukan 26 sampai 25."],
  ["barisGanda", "dua baris gaji", "Punya lebih dari satu baris gaji di HCM periode ini; perkiraan memakai baris utamanya."],
  ["nolHCM", "nol di HCM", "Barisnya ada di lembar gaji HCM periode ini, tetapi nilainya masih nol."],
  ["bukanHCM", "tanpa baris HCM", "HCM sudah menghitung periode ini, tetapi orang ini tidak punya baris di lembar gajinya."]
];
let UP_PG = { data: null, periode: "", ingin: "", memuat: false, minta: 0, galat: "", buka: {}, cari: "" };

function upPgWadah_() {
  let el = document.getElementById("up-kira");
  if (el) return el;
  const j = document.getElementById("up-hasil"); if (!j || !j.parentNode) return null;
  el = document.createElement("div"); el.id = "up-kira";
  j.parentNode.appendChild(el);
  return el;
}
/** Ambil perkiraan satu periode ("" = periode terakhir yang selesai). segar = server menghitung ulang. Jawaban permintaan LAMA dibuang. */
function upPgMuat(periode, ingin, segar) {
  if (!upPgWadah_()) return;
  const nomor = ++UP_PG.minta;
  UP_PG.memuat = true; UP_PG.galat = ""; UP_PG.periode = periode || ""; UP_PG.ingin = ingin === undefined ? UP_PG.periode : ingin;
  upPgRender_();
  return fetch(UP_API_URL, { method: "POST", body: JSON.stringify({ idToken: UP_ID_TOKEN, action: "getPerkiraanGaji", payload: { periode: periode || "", segar: segar ? 1 : 0 } }) })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (nomor !== UP_PG.minta) return;
      UP_PG.memuat = false;
      if (!d || !d.success) { UP_PG.galat = (d && d.error) || "Gagal memuat perkiraan gaji."; UP_PG.ingin = ""; }   // memilih periode yang sama lagi = mencoba lagi
      else { if (!UP_PG.data || UP_PG.data.periode !== d.periode) UP_PG.buka = {}; UP_PG.data = d; UP_PG.periode = d.periode || ""; }
    }, function () {
      if (nomor !== UP_PG.minta) return;
      UP_PG.memuat = false;
      UP_PG.galat = "Tidak bisa menghubungi server -- periksa sambungan lalu coba lagi."; UP_PG.ingin = "";
    })
    .then(function () { if (nomor === UP_PG.minta) { upPgRender_(); upMasuk_("kira"); } });
}
function upPgSegar() { if (UP_PG.memuat || !UP_PG.data) return; upRgMuat_(UP_PG.data.periode, true); upPgMuat(UP_PG.data.periode, UP_PG.ingin, true); }   // baris ringkas ikut dibaca lagi: keduanya membaca lembar gaji yang sama
/** Isi tab saat dibuka atau periodenya diganti. Periode bersama yang di luar jangkauan tidak diminta lagi tiap tab dibuka (lihat upGvIsi_). */
function upPgIsi_() {
  const D = UP_PG.data, p = UP_PERIODE;
  if (!D && ((!UP_PG.memuat && !UP_PG.galat) || UP_PG.ingin !== p)) { upPgMuat(p); return; }
  if (D && p && UP_PG.ingin !== p && (D.daftarPeriode || []).some(function (x) { return x.periode === p; })) { upPgMuat(p); return; }
  upPgRender_();
}
function upPgBuka(i) { UP_PG.buka[i] = !UP_PG.buka[i]; upPgDaftar_(); }
function upPgCari(v) { UP_PG.cari = String(v || ""); upPgDaftar_(); }
function upPgRender_() {
  const wadah = upPgWadah_();
  if (!wadah) return;
  let html;
  try { html = upPgHtml_(); }
  catch (e) { html = '<div class="up-gv-label" id="up-pg-label">' + upEsc_(UP_PG_LABEL) + '</div><div class="up-gv-kosong up-gv-awas" id="up-pg-cacat">Data sudah diterima tetapi gagal ditampilkan (' + upEsc_(String(e && e.message || e)) + '). Ini cacat tampilan, bukan gangguan jaringan.</div>'; }
  const cari = document.getElementById("up-pg-cari"), fokus = cari && document.activeElement === cari;
  wadah.innerHTML = '<div class="up-kartu">' + html + '</div>';
  upLekat_(document.getElementById("up-pg-tabel"));
  if (fokus) { const baru = document.getElementById("up-pg-cari"); if (baru) baru.focus({ preventScroll: true }); }
  upPeriodeTampil_();
}
/** Hanya daftar orangnya: dipanggil saat mengetik di kotak cari, mengurutkan, mengelompokkan, atau membuka rincian, supaya kotak carinya tidak digambar ulang. */
function upPgDaftar_() {
  const el = document.getElementById("up-pg-daftar"); if (!el || !UP_PG.data) return;
  let html;
  try { html = upPgTabel_(UP_PG.data); }
  catch (e) { html = '<div class="up-gv-kosong up-gv-awas" id="up-pg-cacat">Daftarnya gagal ditampilkan (' + upEsc_(String(e && e.message || e)) + '). Ini cacat tampilan, bukan gangguan jaringan.</div>'; }
  upToPasang_(el, html);
}
function upPgWaktu_(s) { const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2})/.exec(String(s || "")); return m ? upGvTgl_(m[1]) + " pukul " + m[2] + "." + m[3] : ""; }
function upPgJumlahTanda_(D) {
  const n = {}; (D.baris || []).forEach(function (x) { Object.keys(x.tanda || {}).forEach(function (t) { n[t] = n[t] || { orang: 0, isi: 0 }; n[t].orang++; n[t].isi += Number(x.tanda[t]) || 0; }); });
  return n;
}
/** Hal yang perlu diketahui sebelum angkanya dipercaya: [kunci, kalimat]. */
function upPgCatatan_(D) {
  const I = D.info || {}, T = upPgJumlahTanda_(D), c = [], org = function (t) { return T[t] ? T[t].orang : 0; }, A = upGvAngka_;
  if (D.berjalan) c.push(["berjalan", "Periode ini masih berjalan: dihitung sampai " + upGvTgl_(D.dihitungSampai) + ". Premi dan bonus dihitung seolah periodenya berakhir di tanggal itu."]);
  // selisih sehari saja bisa hari Minggu; dua hari atau lebih baru disebut
  if (I.absensiSampai && (Date.parse(D.dihitungSampai) - Date.parse(I.absensiSampai)) / 864e5 >= 2) c.push(["absensi", "Absensi terakhir yang tersalin bertanggal " + upGvTgl_(I.absensiSampai) + ". Kalau sesudahnya ada hari kerja, hari itu belum terhitung."]);
  if (I.laporanSampai && I.laporanSampai < D.dihitungSampai) c.push(["laporan", "Laporan harian baru terhitung sampai " + upGvTgl_(I.laporanSampai) + " (ringkasannya dihitung tiap pagi). Upah hasil sesudah tanggal itu belum masuk."]);
  if (org("tanpaTarif")) c.push(["tanpaTarif", A(org("tanpaTarif")) + " orang belum punya tarif, jadi upah dasarnya Rp 0. Mereka belum pernah ada di lembar gaji HCM, atau ejaan namanya belum dipadankan di Data Master."]);
  if (org("baru")) c.push(["baru", A(org("baru")) + " orang jahit baru memakai tarif bawaan " + upGvRp_(I.tarifJahit) + " per 7 jam hasil."]);
  if (org("tarifLama")) c.push(["tarifLama", A(org("tarifLama")) + " orang memakai tarif dari periode yang lebih lama daripada periode lalu."]);
  if (org("tanpaWaktu")) c.push(["tanpaWaktu", A(T.tanpaWaktu.isi) + " baris laporan milik " + A(org("tanpaWaktu")) + " orang belum punya waktu proses. Upah hasil mereka kurang dari yang seharusnya sampai waktunya diisi."]);
  if (org("tanpaAbsen")) c.push(["tanpaAbsen", A(org("tanpaAbsen")) + " orang bertarif per hari hadir tidak punya absen di rentang ini."]);
  if (org("tanpaLapor")) c.push(["tanpaLapor", A(org("tanpaLapor")) + " orang jahit masuk kerja tetapi tidak punya laporan harian."]);
  if (org("feeKira")) c.push(["feeKira", "Fee subkon " + A(org("feeKira")) + " orang dikira dari perbandingan periode terakhir, bukan dari rumus: rumus resminya belum ada di SIMPRO."]);
  if (org("feeTidak")) c.push(["feeTidak", "Fee subkon " + A(org("feeTidak")) + " orang tidak bisa dikira dan ditulis Rp 0."]);
  if (org("rentang")) c.push(["rentang", A(org("rentang")) + " orang memakai rentang tanggal sendiri, mengikuti baris gajinya di HCM."]);
  if (I.komponen && !I.komponen.ada) c.push(["komponen", "Penyesuaian dan Tambahan belum bisa dikira" + (I.komponen.sebab ? ": " + I.komponen.sebab : "") + "."]);
  if (I.komponen && I.komponen.tunggu) c.push(["tunggu", A(I.komponen.tunggu) + " usulan kehadiran masih menunggu disetujui di Laporan Harian, tab Kehadiran. Lembur dan cutinya belum ikut dihitung."]);
  if (I.kasbon && I.kasbon.galat) c.push(["kasbon", "Buku Kasbon tidak terbaca, jadi potongan belum dikira."]);
  else if (I.kasbon && !I.kasbon.aktif && !I.barisHCM) c.push(["kasbon", "Buku Kasbon belum dipakai, jadi potongan belum dikira."]);
  if (I.tidakAktif) c.push(["tidakAktif", A(I.tidakAktif) + " orang punya baris gaji sebelumnya tetapi tidak masuk dan tidak melapor di periode ini. Mereka tidak ditampilkan."]);
  if (I.pelaporLain && I.pelaporLain.orang) c.push(["pelaporLain", A(I.pelaporLain.orang) + " nama di laporan harian tidak punya absen dan tidak dikenal (" + A(I.pelaporLain.menit) + " menit hasil). Mereka tidak dihitung; kalau itu salah eja, padankan namanya di Data Master."]);
  if (I.dikecualikan) c.push(["dikecualikan", A(I.dikecualikan) + " baris gaji milik yang ditandai bukan karyawan tidak dihitung."]);
  c.push(["tarif", "Tarif tiap orang diambil dari baris gajinya yang terakhir di HCM. Kalau tarifnya diubah di sana untuk periode ini, angkanya ikut bergeser."]);
  if (!I.barisHCM) c.push(["rentang2625", "Selama HCM belum mengisi periode ini, rentangnya 26 sampai 25. HCM bisa memakai rentang lain untuk lokasi tertentu."]);
  return c;
}
function upPgHtml_() {
  const D = UP_PG.data;
  let h = '<div class="up-gv-label" id="up-pg-label">' + upEsc_(UP_PG_LABEL) + '</div>';
  if (!D && UP_PG.memuat) return h + '<div class="rjd-muat" id="up-pg-memuat"><span class="rjd-muat-teks">Menghitung perkiraan gaji. Bisa sampai dua menit...</span><span class="rjd-muat-jahit"></span></div>';
  if (!D) return h + '<div class="up-gv-kosong up-gv-awas" id="up-pg-galat">' + upEsc_(UP_PG.galat || "Belum ada data.") + ' <button type="button" class="up-btn up-btn-kecil up-btn-putih" onclick="upPgMuat(UP_PG.periode)">Coba lagi</button></div>';
  const I = D.info || {}, R = D.ringkas || {}, nama = upEsc_(upNamaPeriode_(D.periode));
  h += '<div class="up-gv-ket" id="up-pg-pengantar">Gaji ' + nama + ' (' + upEsc_(upRentangTeks_({ dari: D.mulai, sampai: D.sampai })) + ') dikira dari absensi, laporan harian, dan tarif di baris gaji terakhir tiap orang. ' +
    'Yang resmi tetap lembar gaji HCM. Slip, buku kas, dan buku kasbon tidak berubah oleh apa pun di tab ini.</div>';
  if (UP_PERIODE && D.periode !== UP_PERIODE && !UP_PG.memuat && !(D.daftarPeriode || []).some(function (x) { return x.periode === UP_PERIODE; }))
    h += '<div class="up-gv-ket up-gv-awas" id="up-pg-lain">' + upEsc_(upNamaPeriode_(UP_PERIODE)) + ' di luar jangkauan perkiraan (periode berjalan dan ' + upGvAngka_(D.jangkauan || 3) + ' periode sebelumnya). Yang tampil ' + nama + '.</div>';
  const data = [D.dihitung ? "Dihitung " + upPgWaktu_(D.dihitung) : "", I.absensiSampai ? "absensi sampai " + upGvTgl_(I.absensiSampai) : "", I.laporanSampai ? "laporan harian sampai " + upGvTgl_(I.laporanSampai) : ""].filter(Boolean).join(" · ");
  h += '<div class="up-slip-bilah" id="up-pg-bilah"><button type="button" class="up-btn up-btn-kecil up-btn-putih" id="up-pg-segar" onclick="upPgSegar()"' + (UP_PG.memuat ? " disabled" : "") + '>' + (UP_PG.memuat ? "Menghitung (bisa sampai dua menit)" : "Hitung ulang") + '</button>' +
    '<span class="up-pg-data" id="up-pg-data">' + upEsc_(data) + '</span></div>';
  if (UP_PG.memuat) h += '<div class="up-gv-ket" id="up-pg-memuat">Menghitung... angka di bawah masih milik ' + (nama || "periode sebelumnya") + ' dari hitungan terakhir.</div>';
  if (UP_PG.galat) h += '<div class="up-gv-ket up-gv-awas" id="up-pg-galat">' + upEsc_(UP_PG.galat) + '</div>';
  if (D.kosong) return h + '<div class="up-gv-kosong" id="up-pg-kosong">' + upEsc_(D.kosong) + '</div>';
  const kotak = function (id, kelas, judul, angka, sub) { return '<div class="up-kotak' + kelas + '" data-kotak="' + id + '"><span>' + judul + '</span><b>' + angka + '</b><span>' + sub + '</span></div>'; };
  // Dua jumlah berdampingan (31 Des 2026): komponen gaji yang belum ditetapkan tidak dibayar, jadi satu jumlah yang memuatnya terbaca seperti
  // HCM kurang membayar. Yang ditebalkan = yang berlaku: tanpa komponen, kecuali komponen periode itu sudah ditetapkan.
  const tetap = !!(I.komponen && I.komponen.ditetapkan), sub = upGvAngka_(R.orang) + " orang" + (D.berjalan ? ", sampai " + upEsc_(upGvTgl_(D.dihitungSampai)) : "");
  h += '<div class="up-ringkas" id="up-pg-ringkas">' + kotak("tanpa", tetap ? "" : " up-kotak-utama", tetap ? "Tanpa komponen" : "Cara sekarang (tanpa komponen)", upGvRp_(R.tanpaKomponen), sub) +
    kotak("total", tetap ? " up-kotak-utama" : "", tetap ? "Dengan komponen" : "Kalau komponen dipakai", upGvRp_(R.total), tetap ? "sudah ditetapkan" : "komponen belum ditetapkan") +
    kotak("hasil", "", "Upah hasil jahit", upGvRp_(R.produktivitas), "dari laporan harian") +
    kotak("hadir", "", "Upah kehadiran dan harian", upGvRp_((R.kehadiran || 0) + (R.harian || 0) + (R.tunjangan || 0)), upGvAngka_(R.hadir) + " hari hadir") +
    kotak("tambahan", "", "Komponen gaji", upGvRpTanda_((R.penyesuaian || 0) + (R.tambahan || 0)), "premi, lembur, cuti, bonus tim") +
    (R.fee ? kotak("fee", "", "Fee subkon", upGvRp_(R.fee), "dikira dari periode lalu") : "") +
    kotak("potongan", "", "Potongan", upGvRp_(R.potongan), I.barisHCM ? "dari HCM dan Buku Kasbon" : "usulan Buku Kasbon") + '</div>';
  h += upBonusLineHtml_(D.bonusLine, "up-pg-line", !!D.berjalan);
  const B = D.banding, Hc = I.hcm || {};
  if (B) h += '<div class="up-gv-ket" id="up-pg-banding">Lembar gaji HCM punya <b>' + upGvAngka_(Hc.baris) + '</b> baris untuk periode ini: <b>' + upGvAngka_(Hc.bernilai) + '</b> bernilai dan <b>' + upGvAngka_(Hc.nol) + '</b> nol' + (Hc.dikecualikan ? ', ' + upGvAngka_(Hc.dikecualikan) + ' bukan karyawan' : '') + ', sama dengan tab Gajian. ' +
    'Upah dasar <b>' + upGvAngka_(B.cocok) + '</b> orang cocok dengan HCM (beda sampai Rp 1.000) dan <b>' + upGvAngka_(B.orang - B.cocok) + '</b> berbeda; selisihnya <b>' + (B.dasar ? upGvRpTanda_(B.dasar) : "Rp 0") + '</b>. ' +
    (B.komponen ? 'Selisih komponen gaji <b>' + upGvRpTanda_(B.komponen) + '</b>' + (tetap ? '.' : ': komponen periode ini belum ditetapkan, jadi memang belum ada di HCM.') : 'Komponen gajinya sama dengan HCM.') +
    (B.tanpaBaris ? ' <b>' + upGvAngka_(B.tanpaBaris) + '</b> orang di sini tidak punya baris di HCM.' : '') + '</div>';
  h += '<ul class="up-pg-catatan" id="up-pg-catatan">' + upPgCatatan_(D).map(function (c) { return '<li data-catatan="' + c[0] + '">' + upEsc_(c[1]) + '</li>'; }).join("") + '</ul>';
  h += upToBilah_("kira", "up-pg-cari", UP_PG.cari, "upPgCari");
  return h + '<div id="up-pg-daftar">' + upPgTabel_(D) + '</div>';
}
function upPgHadirRp_(x) { return x.upah[0] + x.upah[2] + x.upah[3]; }
function upPgKomponen_(x) { return x.penyesuaian + x.tambahan; }
function upPgTabel_(D) {
  const B = !!D.banding, cari = UP_PG.cari.trim(), tampil = upToCocok_(D.baris, cari);
  if (!tampil.length) return '<div class="up-gv-kosong" id="up-pg-tanpa">' + (cari ? "Tidak ada yang cocok dengan pencarian." : "Tidak ada orang yang bisa dihitung di periode ini.") + '</div>';
  const kolom = [["nama", "Nama"], ["hadir", "Hadir", 1], ["hasil", "Upah hasil", 1], ["hadirRp", "Upah hadir", 1], ["fee", "Fee", 1], ["potongan", "Potongan", 1], ["komponen", "Komponen", 1], ["total", "Total", 1]].concat(B ? [["hcm", "HCM", 1], ["selisih", "Selisih", 1]] : []);
  const sel = upGvSel_, nol = function (n) { return n ? upGvRp_(n) : "-"; }, jumlah = function (daftar, f) { return daftar.reduce(function (s, o) { return s + (Number(f(o.x)) || 0); }, 0); };
  const hadirMenit = function (h, m) { return upGvAngka_(h) + (m ? '<span class="up-pg-anak">' + upGvAngka_(m) + ' mnt</span>' : ''); };
  // satu kolom, dua baris: yang besar selisih upah dasar (itu yang dinilai cocok atau tidak), yang kecil selisih komponen gaji
  const selisih = function (b, jumlah) { return '<span class="up-pg-dasar ' + (jumlah ? "" : Math.abs(b[0]) > 1000 ? "up-pg-beda" : "up-gv-tetap") + '">' + (b[0] ? upGvRpTanda_(b[0]) : "sama") + '</span>' + (b[1] ? '<span class="up-pg-anak">komponen ' + upGvRpTanda_(b[1]) + '</span>' : ''); };
  const kaki = function (kelas, judul, daftar) {
    const hcm = jumlah(daftar, function (x) { return x.hcm ? x.hcm[3] : 0; }), dasar = jumlah(daftar, function (x) { return x.beda ? x.beda[0] : 0; }), komp = jumlah(daftar, function (x) { return x.beda ? x.beda[1] : 0; });
    return '<tr class="' + kelas + '">' + sel(judul) + sel(hadirMenit(jumlah(daftar, function (x) { return x.hadir; }), jumlah(daftar, function (x) { return x.menit; })), 1) + sel(upGvRp_(jumlah(daftar, function (x) { return x.upah[1]; })), 1) +
      sel(upGvRp_(jumlah(daftar, upPgHadirRp_)), 1) + sel(nol(jumlah(daftar, function (x) { return x.fee; })), 1) + sel(nol(jumlah(daftar, function (x) { return x.potongan; })), 1) + sel(upGvRpTanda_(jumlah(daftar, upPgKomponen_)), 1) +
      sel("<b>" + upGvRp_(jumlah(daftar, function (x) { return x.total; })) + "</b>", 1) + (B ? sel(upGvRp_(hcm), 1) + sel(selisih([dasar, komp], true), 1) : "") + '</tr>';
  };
  const baris = function (o) {
    const x = o.x, T = x.tanda || {}, buka = !!UP_PG.buka[o.i], k = upPgKomponen_(x);
    const chip = UP_PG_TANDA.filter(function (t) { return T[t[0]]; }).map(function (t) { return '<span class="up-pg-chip" data-tanda="' + t[0] + '">' + upEsc_(t[0] === "tanpaWaktu" ? upGvAngka_(T.tanpaWaktu) + " " + t[1] : t[1]) + '</span>'; }).join("");
    const tempat = [x.lokasi || "lokasi belum diketahui", x.divisi || "divisi belum diketahui"].map(upEsc_).join(" &middot; ");   // selalu keduanya: di tengah kelompok yang panjang, judul kelompoknya sudah tergulung
    return '<tr data-orang="' + o.i + '"' + (buka ? ' class="up-pg-terbuka"' : "") + '>' +
      sel('<button type="button" class="up-pg-nama" data-k="orang-' + o.i + '" aria-expanded="' + buka + '" onclick="upPgBuka(' + o.i + ')">' + upEsc_(x.nama) + '</button><span class="up-pg-lok">' + tempat + '</span>' + chip) +
      sel(hadirMenit(x.hadir, x.menit), 1) + sel(nol(x.upah[1]), 1) + sel(nol(upPgHadirRp_(x)), 1) + sel(nol(x.fee), 1) + sel(nol(x.potongan), 1) + sel(k ? upGvRpTanda_(k) : "-", 1) + sel("<b>" + upGvRp_(x.total) + "</b>", 1) +
      (B ? sel(x.hcm ? upGvRp_(x.hcm[3]) : "-", 1) + sel(x.beda ? selisih(x.beda) : "-", 1) : "") + '</tr>' +
      (buka ? '<tr class="up-rinci up-pg-rinci" data-rinci="' + o.i + '"><td colspan="' + kolom.length + '">' + upPgRinci_(D, x) + '</td></tr>' : "");
  };
  return upGvTabel_("up-pg-tabel", upToKepala_("kira", kolom), upToBaris_("kira", kolom, tampil, baris, kaki), kaki("up-to-total", cari ? "Jumlah yang tampil" : "Jumlah", tampil), "up-to-tabel") +
    '<div class="up-gv-ket" id="up-pg-ket">Klik judul kolom untuk mengurutkan, klik nama untuk melihat tarif dan rinciannya. Upah hasil = menit hasil x 60 / 25.200 x tarif hasil; upah hadir = hari hadir x tarif kehadiran, harian, dan tunjangan.' + ' Komponen = Penyesuaian dan Tambahan (premi, lembur, cuti, bonus), sudah termasuk di Total.' + (B ? ' Kolom HCM = total orang itu di lembar gaji HCM. Selisih dipecah dua: upah dasar, lalu komponen yang belum ada di HCM.' : '') + '</div>';
}
function upPgRinci_(D, x) {
  const T = x.tanda || {}, b = [], dari = x.tarifDari === "bawaan" ? "bawaan orang jahit baru" : x.tarifDari ? "dari gajian " + upNamaPeriode_(x.tarifDari) : "belum ada";
  b.push(["Tarif", "(" + dari + ") hasil " + upGvRp_(x.tarif[1]) + " per 7 jam, kehadiran " + upGvRp_(x.tarif[0]) + ", harian " + upGvRp_(x.tarif[2]) + ", tunjangan " + upGvRp_(x.tarif[3]) + " per hari hadir"]);
  b.push(["Upah dasar", "hasil " + upGvRp_(x.upah[1]) + ", kehadiran " + upGvRp_(x.upah[0]) + ", harian " + upGvRp_(x.upah[2]) + ", tunjangan " + upGvRp_(x.upah[3])]);
  if (x.rentang) b.push(["Rentang", upRentangTeks_({ dari: x.rentang[0], sampai: x.rentang[1] })]);
  if (x.rinci) b.push(["Penyesuaian dan Tambahan", x.rinci.map(function (n, i) { return n ? (UP_PG_RINCI[i] || "Lainnya") + " " + upGvRpTanda_(n) : ""; }).filter(Boolean).join(", ")]);
  if (x.fee) b.push(["Fee subkon", upGvRp_(x.fee) + " = " + upGvAngka_(T.feeKira, 1) + "% dari upah hasil jahit lokasinya, perbandingan gajian " + upNamaPeriode_(x.feeDari)]);
  if (x.hcm) b.push(["Di HCM", "subtotal " + upGvRp_(x.hcm[0]) + ", fee " + upGvRp_(x.hcm[1]) + ", potongan " + upGvRp_(x.hcm[2]) + ", total " + upGvRp_(x.hcm[3]) + ", " + upGvAngka_(x.hcm[4]) + " hari hadir"]);
  UP_PG_TANDA.forEach(function (t) { if (T[t[0]]) b.push(["Catatan", t[2]]); });
  return '<dl class="up-pg-dl">' + b.map(function (r) { return '<div><dt>' + upEsc_(r[0]) + '</dt><dd>' + upEsc_(r[1]) + '</dd></div>'; }).join("") + '</dl>';
}

/* ============================================================================
 * SKEMA GAJI BARU -- tab "Skema baru" (butuh gs yang punya getGajiSkemaBaru, skema-baru.js; Femri 31 Des 2026, "buatkan simulasi baru ini di Simpro").
 * RANCANGAN-GAJI-BARU.md dihitung dengan data asli satu periode, disandingkan dengan yang dibayar sekarang. USULAN: slip, buku kas, komponen gaji, dan lembar gaji HCM tidak berubah oleh apa pun di
 * sini. Yang ditulis hanya daftar jabatan dan tangga (bagian Jabatan, simpanGolonganGaji), dan daftar itu hanya dipakai simulasi ini. Labelnya tampil di tiap keadaan, dan panelnya tidak ikut dicetak.
 * Lima bagian: ringkasan, orang, jabatan, absen, aturan. Semua angka dihitung server; angka aturan yang dicoba dikirim bersama permintaan dan tidak pernah disimpan. Selama ada yang dicoba, tiap bagian
 * menyebutkannya (#up-sk-dicoba), supaya hasil percobaan tidak terbaca sebagai rancangannya.
 * ========================================================================== */
const UP_SK_LABEL = "USULAN SKEMA BARU – bukan slip gaji";
const UP_SK_SUB = [["ringkasan", "Ringkasan"], ["orang", "Per orang"], ["jabatan", "Jabatan"], ["absen", "Absen"], ["aturan", "Aturan"]];
/** [kunci, nama, satuan, penjelasan]; satuan rp / persen / hari. Kelompoknya bagian yang memakainya. */
const UP_SK_ATURAN = [
  ["Operator jahit", [["tarifJahit", "Tarif jahit", "rp", "untuk tiap 7 jam hasil menurut SMV"], ["jaminan", "Jaminan paling sedikit", "rp", "per hari masuk"], ["hariMin", "Syarat jaminan", "hari", "masuk paling sedikit"]]],
  ["Kepala line", [["feeDasar", "Fee biasa", "persen", "dari seluruh upah jahit line-nya"], ["feeTinggi", "Fee tinggi", "persen", "kalau line-nya mencapai syarat"], ["ambangLine", "Syarat produktivitas line", "persen", "paling sedikit"], ["batasPermak", "Syarat permak", "persen", "di bawah angka ini; kosong = belum dipakai"]]],
  ["Cutting, Finishing, Helper", [["porsiHarian", "Bagian tetap", "persen", "dari upah hariannya"], ["bagianOmset", "Bagian omset", "persen", "dibagi menurut hari masuk"]]],
  ["Bonus bersama", [["batas", "Batas gaji dan subkon", "persen", "dari omset; separuh sisanya dibagi"], ["bonusMaks", "Bonus paling banyak", "persen", "dari gaji masing-masing"]]]
];
let UP_SK = { data: null, periode: "", ingin: "", sub: "ringkasan", memuat: false, minta: 0, galat: "", buka: {}, cari: "", ketik: {}, isi: {}, simpan: false, pesan: null };

function upSkWadah_() {
  let el = document.getElementById("up-skema");
  if (el) return el;
  const j = document.getElementById("up-hasil"); if (!j || !j.parentNode) return null;
  el = document.createElement("div"); el.id = "up-skema";
  j.parentNode.appendChild(el);
  return el;
}
/** Angka aturan yang sedang dicoba menurut jawaban server terakhir: { kunci: angka }. Dibawa ke permintaan berikutnya, jadi pindah periode tidak diam-diam kembali ke rancangan. */
function upSkCoba_() { const D = UP_SK.data, c = {}; ((D && D.dicoba) || []).forEach(function (k) { c[k] = D.aturan[k]; }); return c; }
/** Ambil simulasi satu periode ("" = periode terakhir yang selesai). aturan = angka yang dicoba; segar = server mengumpulkan datanya lagi. Jawaban permintaan LAMA dibuang. */
function upSkMuat(periode, ingin, segar, aturan) {
  if (!upSkWadah_()) return;
  const nomor = ++UP_SK.minta, coba = aturan || upSkCoba_(), lama = UP_SK.periode;
  UP_SK.memuat = true; UP_SK.galat = ""; UP_SK.periode = periode || ""; UP_SK.ingin = ingin === undefined ? UP_SK.periode : ingin;
  upSkRender_();
  const gagal = function (teks) { UP_SK.galat = teks; if (UP_SK.data) UP_SK.periode = UP_SK.data.periode; else UP_SK.periode = lama || UP_SK.periode; UP_SK.ingin = aturan ? UP_SK.ingin : ""; };   // memilih periode yang sama lagi = mencoba lagi
  return fetch(UP_API_URL, { method: "POST", body: JSON.stringify({ idToken: UP_ID_TOKEN, action: "getGajiSkemaBaru", payload: { periode: periode || "", segar: segar ? 1 : 0, aturan: coba } }) })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (nomor !== UP_SK.minta) return;
      UP_SK.memuat = false;
      if (!d || !d.success) { gagal((d && d.error) || "Gagal memuat simulasi skema baru."); return; }
      if (!UP_SK.data || UP_SK.data.periode !== d.periode) UP_SK.buka = {};
      UP_SK.data = d; UP_SK.periode = d.periode || ""; if (aturan) UP_SK.ketik = {};
    }, function () {
      if (nomor !== UP_SK.minta) return;
      UP_SK.memuat = false; gagal("Tidak bisa menghubungi server -- periksa sambungan lalu coba lagi.");
    })
    .then(function () { if (nomor === UP_SK.minta) { upSkRender_(); upMasuk_("skema"); } });
}
function upSkSegar() { if (!UP_SK.memuat && !UP_SK.simpan && UP_SK.data) upSkMuat(UP_SK.data.periode, UP_SK.ingin, true); }
/** Isi tab saat dibuka atau periodenya diganti; periode bersama yang di luar jangkauan tidak diminta lagi tiap tab dibuka (lihat upPgIsi_). */
function upSkIsi_() {
  const D = UP_SK.data, p = UP_PERIODE;
  if (!D && ((!UP_SK.memuat && !UP_SK.galat) || UP_SK.ingin !== p)) { upSkMuat(p); return; }
  if (D && p && UP_SK.ingin !== p && (D.daftarPeriode || []).some(function (x) { return x.periode === p; })) { upSkMuat(p); return; }
  upSkRender_();
}
function upSkGantiSub(s) { if (!UP_SK_SUB.some(function (x) { return x[0] === s; })) return; UP_SK.sub = s; UP_SK.pesan = null; if (UP_SK.data) upSkRender_(); }
function upSkBuka(i) { UP_SK.buka[i] = !UP_SK.buka[i]; upSkDaftar_(); }
function upSkCari(v) { UP_SK.cari = String(v || ""); upSkDaftar_(); }
function upSkCacat_(e) { return '<div class="up-gv-kosong up-gv-awas" id="up-sk-cacat">Data sudah diterima tetapi gagal ditampilkan (' + upEsc_(String(e && e.message || e)) + '). Ini cacat tampilan, bukan gangguan jaringan.</div>'; }
function upSkRender_() {
  const wadah = upSkWadah_(); if (!wadah) return;
  let html;
  try { html = upSkHtml_(); } catch (e) { html = '<div class="up-gv-label" id="up-sk-label">' + upEsc_(UP_SK_LABEL) + '</div>' + upSkCacat_(e); }
  const f = document.activeElement, id = f && wadah.contains(f) ? f.id : "";
  wadah.innerHTML = '<div class="up-kartu">' + html + '</div>';
  upLekat_(document.getElementById("up-sk-tabel"));
  if (id) { const baru = document.getElementById(id); if (baru) baru.focus({ preventScroll: true }); }
  upPeriodeTampil_();
}
/** Hanya daftar orangnya, supaya kotak carinya tidak digambar ulang selama diketik. */
function upSkDaftar_() {
  const el = document.getElementById("up-sk-daftar"); if (!el || !UP_SK.data) return;
  let html; try { html = upSkTabel_(UP_SK.data); } catch (e) { html = upSkCacat_(e); }
  upToPasang_(el, html);
}
/** Angka tanpa nol di belakang koma: 13,33 / 15 / 120.000. */
function upSkAngka_(n) { return n === null || n === undefined ? "" : Number(n).toLocaleString("id-ID", { maximumFractionDigits: 2 }); }
function upSkSatuan_(k, n) {
  const a = UP_SK_ATURAN.reduce(function (s, g) { return s.concat(g[1]); }, []).filter(function (x) { return x[0] === k; })[0];
  return n === null ? "tidak dipakai" : a && a[2] === "rp" ? upGvRp_(n) : upSkAngka_(n) + (a && a[2] === "hari" ? " hari" : "%");
}
function upSkNamaAturan_(k) { let n = k; UP_SK_ATURAN.forEach(function (g) { g[1].forEach(function (x) { if (x[0] === k) n = x[1]; }); }); return n; }
function upSkBagi_(n, omset) { return omset > 0 ? upGvPersen_(n / omset * 100) : "-"; }

function upSkHtml_() {
  const D = UP_SK.data; let h = '<div class="up-gv-label" id="up-sk-label">' + upEsc_(UP_SK_LABEL) + '</div>';
  if (!D && UP_SK.memuat) return h + '<div class="rjd-muat" id="up-sk-memuat"><span class="rjd-muat-teks">Menghitung skema baru dengan data asli. Bisa sampai dua menit...</span><span class="rjd-muat-jahit"></span></div>';
  if (!D) return h + '<div class="up-gv-kosong up-gv-awas" id="up-sk-galat">' + upEsc_(UP_SK.galat || "Belum ada data.") + ' <button type="button" class="up-btn up-btn-kecil up-btn-putih" onclick="upSkMuat(UP_SK.periode)">Coba lagi</button></div>';
  const I = D.info || {}, nama = upEsc_(upNamaPeriode_(D.periode)), sibuk = UP_SK.memuat || UP_SK.simpan;
  h += '<div class="up-gv-ket" id="up-sk-pengantar">Gaji ' + nama + ' (' + upEsc_(upRentangTeks_({ dari: D.mulai, sampai: D.sampai })) + ') dihitung lagi dengan rancangan skema baru, lalu dibandingkan dengan yang sekarang. Gaji yang berjalan, slip, dan buku kas tidak berubah oleh apa pun di tab ini.</div>';
  if (UP_PERIODE && D.periode !== UP_PERIODE && !UP_SK.memuat && !(D.daftarPeriode || []).some(function (x) { return x.periode === UP_PERIODE; }))
    h += '<div class="up-gv-ket up-gv-awas" id="up-sk-lain">' + upEsc_(upNamaPeriode_(UP_PERIODE)) + ' di luar jangkauan simulasi ini. Yang tampil ' + nama + '.</div>';
  const data = [D.dihitung ? "Data diambil " + upPgWaktu_(D.dihitung) : "", I.absensiSampai ? "absensi sampai " + upGvTgl_(I.absensiSampai) : "", I.laporanSampai ? "laporan harian sampai " + upGvTgl_(I.laporanSampai) : ""].filter(Boolean).join(" · ");
  h += '<div class="up-slip-bilah" id="up-sk-bilah"><button type="button" class="up-btn up-btn-kecil up-btn-putih" id="up-sk-segar" onclick="upSkSegar()"' + (sibuk ? " disabled" : "") + '>' + (UP_SK.memuat ? "Menghitung..." : "Ambil data terbaru") + '</button><span class="up-pg-data" id="up-sk-data">' + upEsc_(data) + '</span></div>';
  if (UP_SK.memuat) h += '<div class="up-gv-ket" id="up-sk-memuat">Menghitung... angka di bawah masih dari hitungan sebelumnya (' + nama + ').</div>';
  if (UP_SK.galat) h += '<div class="up-gv-ket up-gv-awas" id="up-sk-galat">' + upEsc_(UP_SK.galat) + '</div>';
  if ((D.dicoba || []).length) h += '<div class="up-sk-dicoba" id="up-sk-dicoba"><span><b>Memakai angka percobaan:</b> ' + D.dicoba.map(function (k) { return upEsc_(upSkNamaAturan_(k).toLowerCase() + " " + upSkSatuan_(k, D.aturan[k]) + " (rancangan " + upSkSatuan_(k, D.bawaan[k]) + ")"); }).join(", ") + '. Tidak disimpan.</span><button type="button" class="up-btn up-btn-kecil up-btn-putih" id="up-sk-kembali" onclick="upSkKembali()"' + (sibuk ? " disabled" : "") + '>Kembali ke rancangan</button></div>';
  if (D.kosong) return h + '<div class="up-gv-kosong" id="up-sk-kosong">' + upEsc_(D.kosong) + '</div>';
  const R = D.ringkas, lencana = { jabatan: R.tanpaGolongan, absen: R.hariPeriksa };
  h += '<div class="up-chip-deret" id="up-sk-sub" role="group" aria-label="Bagian simulasi">' + UP_SK_SUB.map(function (s) {
    const ya = UP_SK.sub === s[0]; return '<button type="button" class="up-chip' + (ya ? " active" : "") + '" id="up-sk-chip-' + s[0] + '" data-sub="' + s[0] + '" aria-pressed="' + ya + '" onclick="upSkGantiSub(&quot;' + s[0] + '&quot;)">' + s[1] + (lencana[s[0]] ? " <b>" + upGvAngka_(lencana[s[0]]) + "</b>" : "") + '</button>';
  }).join("") + '</div>';
  return h + '<div id="up-sk-isi" data-sub="' + UP_SK.sub + '">' + ({ ringkasan: upSkRingkasan_, orang: upSkOrang_, jabatan: upSkJabatan_, absen: upSkAbsen_, aturan: upSkAturan_ }[UP_SK.sub])(D) + '</div>';
}

/** Hal yang perlu diketahui sebelum angkanya dipercaya: [kunci, kalimat]. */
function upSkCatatan_(D) {
  const I = D.info || {}, R = D.ringkas, A = upGvAngka_, c = [];
  if (D.berjalan) c.push(["berjalan", "Periode ini masih berjalan: dihitung sampai " + upGvTgl_(D.dihitungSampai) + ". Jaminan dan bonus baru bisa dinilai sesudah periodenya selesai."]);
  c.push(["sumber", D.sumber === "hcm" ? "Sisi sekarang = lembar gaji HCM sebelum potongan kasbon." : "HCM belum menghitung periode ini, jadi sisi sekarang memakai perkiraan SIMPRO" + (I.komponen ? ", termasuk komponen gajinya." : ".")]);
  if (R.tanpaGolongan) c.push(["tanpaGolongan", A(R.tanpaGolongan) + " orang yang digaji harian belum diberi jabatan dan tangga. Upah hariannya dipakai apa adanya, jadi biaya skema barunya bisa lebih besar dari yang tampil."]);
  if (R.hariPeriksa) c.push(["periksa", A(R.hariPeriksa) + " hari absen jamnya belum bisa dipercaya (lihat bagian Absen). Selama belum dibetulkan, harinya dihitung penuh dan tidak dipotong."]);
  if (D.aturan.batasPermak === null) c.push(["permak", "Syarat permak untuk fee tinggi belum dipakai karena batasnya belum ditetapkan. Yang dinilai baru produktivitas line."]);
  if (I.lineSampai && I.lineSampai < D.dihitungSampai) c.push(["line", "Produktivitas line baru terhitung sampai " + upGvTgl_(I.lineSampai) + "."]);
  if (I.subkonBelum) c.push(["subkon", "Sebagian hasil subkon belum punya tarif atau laporan, jadi bayaran subkonnya bisa kurang dari yang sebenarnya."]);
  if (I.tanpaHCM) c.push(["tanpaHCM", A(I.tanpaHCM) + " orang punya absen atau laporan tetapi tidak dihitung di lembar gaji HCM. Mereka tidak ditampilkan."]);
  if (I.diSubkon) c.push(["diSubkon", A(I.diSubkon) + " orang yang tercatat di tempat subkon tidak ditampilkan; yang dihitung bayaran subkonnya."]);
  if (I.tunggu) c.push(["tunggu", A(I.tunggu) + " usulan kehadiran masih menunggu disetujui, jadi belum ikut dihitung."]);
  if (I.terpotong) c.push(["terpotong", "Ringkasan laporan harian tidak memuat seluruh periode ini, jadi omsetnya bisa kurang."]);
  c.push(["tidakIkut", "Lembur, premi, dan bonus line tidak dihitung di skema baru. Potongan kasbon tidak ikut di kedua sisi."]);
  (I.galat || []).forEach(function (g) { c.push(["galat", g]); });
  return c;
}
function upSkRingkasan_(D) {
  const R = D.ringkas, sel = upGvSel_, rp = upGvRp_, beda = R.baru - R.kini, kotak = function (id, kelas, judul, angka, sub) { return '<div class="up-kotak' + kelas + '" data-kotak="' + id + '"><span>' + judul + '</span><b>' + angka + '</b><span>' + sub + '</span></div>'; };
  const warna = function (n) { return '<span class="' + (n > 0 ? "up-gv-naik" : n < 0 ? "up-gv-turun" : "up-gv-tetap") + '">' + (n ? upGvRpTanda_(n) : "sama") + '</span>'; };
  let h = '<div class="up-ringkas" id="up-sk-ringkas">' + kotak("kini", "", "Gaji sekarang", rp(R.kini), upGvAngka_(R.orang) + " orang") + kotak("baru", " up-kotak-utama", "Gaji skema baru", rp(R.baru), (beda ? upGvRpTanda_(beda) : "sama") + " dari sekarang") +
    kotak("persen", "", "Gaji dan subkon, skema baru", upSkBagi_(R.baru + R.subkon, R.omset) + " omset", "sekarang " + upSkBagi_(R.kini + R.subkon, R.omset)) +
    kotak("bonus", "", "Bonus bersama", R.bonusPersen > 0 ? upSkAngka_(R.bonusPersen) + "%" : "tidak ada", R.bonus ? rp(R.bonus) + ", sama persennya untuk semua" : "gaji dan subkon di atas " + upSkAngka_(D.aturan.batas) + "% omset") + '</div>';
  h += '<div class="up-gv-ket" id="up-sk-arah"><b>' + upGvAngka_(R.naik) + '</b> orang naik, <b>' + upGvAngka_(R.turun) + '</b> turun, dan <b>' + upGvAngka_(R.sama) + '</b> tetap (beda sampai Rp 1.000 dianggap tetap).</div>';
  const hp = function (x) { return '<span class="up-pg-anak up-sk-hp">' + x + '</span>'; };   // di HP kolom Selisih disembunyikan; angkanya pindah ke bawah Skema baru
  const b2 = function (nama, a, b, tebal) { const t = function (x) { return tebal ? "<b>" + x + "</b>" : x; }; return '<tr>' + sel(t(nama)) + sel(t(rp(a)), 1) + sel(t(rp(b)) + hp(warna(b - a)), 1) + sel(warna(b - a), 1) + '</tr>'; };
  const poin = R.omset > 0 ? '<span class="up-gv-tetap">' + (beda < 0 ? "-" : "+") + upGvAngka_(Math.abs(beda) / R.omset * 100, 1) + ' poin</span>' : "-";
  h += '<div class="up-gv-judul">Terhadap omset</div>' + upGvTabel_("up-sk-t-omset", [["Hal"], ["Sekarang", 1], ["Skema baru", 1], ["Selisih", 1]], [b2("Omset", R.omset, R.omset), b2("Gaji orang RJD", R.kini, R.baru), b2("Bayaran subkon", R.subkon, R.subkon), b2("Sisa sesudah gaji dan subkon", R.omset - R.kini - R.subkon, R.omset - R.baru - R.subkon, true),
    '<tr>' + sel("Gaji dan subkon dari omset") + sel(upSkBagi_(R.kini + R.subkon, R.omset), 1) + sel(upSkBagi_(R.baru + R.subkon, R.omset) + hp(poin), 1) + sel(poin, 1) + '</tr>'], "", "up-sk-t") +
    '<div class="up-gv-ket">Sisanya masih harus menutup bahan, listrik, transport, sewa, dan biaya lain.</div>';
  const isi = [["Upah jahit menurut SMV", R.hasil, "operator dan kepala line"], ["Upah harian operator untuk tugas lain", R.lain, "operator dan kepala line"], ["Tambahan jaminan", R.jaminan, upGvAngka_(R.dijamin) + " orang"], ["Fee kepala line", R.fee, "kepala line"], ["Upah harian", R.harian, "Cutting, Finishing, Helper, Admin"], ["Potongan terlambat dan pulang cepat", -R.potong, upGvAngka_(R.dipotong) + " orang"], ["Bagian omset", R.bagian, "Cutting, Finishing, Helper"], ["Bonus bersama", R.bonus, "semua orang"]];
  h += '<div class="up-gv-judul">Isi gaji skema baru</div>' + upGvTabel_("up-sk-t-isi", [["Bagian"], ["Jumlah", 1], ["Untuk"]], isi.filter(function (x) { return x[1]; }).map(function (x) { return '<tr>' + sel(x[0]) + sel(x[1] < 0 ? upGvRpTanda_(x[1]) : rp(x[1]), 1) + sel(x[2]) + '</tr>'; }), '<tr>' + sel("Jumlah") + sel(rp(R.baru), 1) + sel("") + '</tr>', "up-sk-t");
  h += '<div class="up-gv-judul">Per kelompok</div>' + upGvTabel_("up-sk-t-kelompok", [["Kelompok"], ["Orang", 1], ["Sekarang", 1], ["Skema baru", 1], ["Selisih", 1]], (D.kelompok || []).map(function (k) { return '<tr data-kelompok="' + k.k + '">' + sel(upEsc_(k.nama) + hp(upGvAngka_(k.orang) + " orang")) + sel(upGvAngka_(k.orang), 1) + sel(rp(k.kini), 1) + sel(rp(k.baru) + hp(warna(k.baru - k.kini)), 1) + sel(warna(k.baru - k.kini), 1) + '</tr>'; }), "", "up-sk-t");
  const S = { sedikit: "hari masuknya masih sedikit", tanpaAbsen: "sebagian besar tanpa absensi", tidakAda: "belum ada hitungannya" };
  h += '<div class="up-gv-judul">Per line</div>' + upGvTabel_("up-sk-t-line", [["Line"], ["Produktivitas", 1], ["Permak", 1], ["Upah jahit", 1], ["Fee", 1], ["Jumlah fee", 1]], (D.line || []).map(function (l) {
    return '<tr data-line="' + upEsc_(l.nama) + '">' + sel(upEsc_(l.nama)) + sel(l.persen === null ? '&#8211;<span class="up-pg-anak">' + upEsc_(S[l.sebab] || "belum dinilai") + '</span>' : upGvPersen_(l.persen), 1) + sel(l.permak === null ? "belum diperiksa" : upGvPersen_(l.permak) + '<span class="up-pg-anak">' + upGvAngka_(l.cacat) + ' dari ' + upGvAngka_(l.periksa) + '</span>', 1) + sel(rp(l.upah), 1) +
      sel(l.kepala ? upSkAngka_(l.feePersen) + "%" + (l.tertahan ? '<span class="up-pg-anak up-gv-turun">' + (l.tertahan === "permak" ? "tertahan permak" : "permak belum diperiksa") + '</span>' : "") : "&#8211;", 1) + sel(l.kepala ? rp(l.fee) : 'tanpa kepala berfee', 1) + '</tr>';
  }), "", "up-sk-t");
  return h + '<ul class="up-pg-catatan" id="up-sk-catatan">' + upSkCatatan_(D).map(function (c) { return '<li data-catatan="' + c[0] + '">' + upEsc_(c[1]) + '</li>'; }).join("") + '</ul>';
}

// ---------------------------------------------------------------- per orang
function upSkPokok_(x) { return x.hasil + x.lain + x.harian - x.potong; }
function upSkTambah_(x) { return x.jaminan + x.fee + x.bagian + x.bonus; }
function upSkOrang_(D) { return upToBilah_("skema", "up-sk-cari", UP_SK.cari, "upSkCari") + '<div id="up-sk-daftar">' + upSkTabel_(D) + '</div>'; }
function upSkTabel_(D) {
  const cari = UP_SK.cari.trim(), tampil = upToCocok_(D.baris, cari); if (!tampil.length) return '<div class="up-gv-kosong" id="up-sk-tanpa">' + (cari ? "Tidak ada yang cocok dengan pencarian." : "Tidak ada orang yang bisa dihitung di periode ini.") + '</div>';
  const kolom = [["nama", "Nama"], ["hadir", "Hari", 1], ["pokok", "Upah", 1], ["tambah", "Tambahan", 1], ["total", "Skema baru", 1], ["kini", "Sekarang", 1], ["selisih", "Selisih", 1]], sel = upGvSel_, nol = function (n) { return n ? upGvRp_(n) : "-"; }, jml = function (d, f) { return d.reduce(function (s, o) { return s + f(o.x); }, 0); };
  const beda = function (n) { return '<span class="' + (n > 1000 ? "up-gv-naik" : n < -1000 ? "up-gv-turun" : "up-gv-tetap") + '">' + (n ? upGvRpTanda_(n) : "sama") + '</span>'; };
  const kaki = function (kelas, judul, d) { return '<tr class="' + kelas + '">' + sel(judul) + sel(upGvAngka_(jml(d, function (x) { return x.hadir; })), 1) + sel(nol(jml(d, upSkPokok_)), 1) + sel(nol(jml(d, upSkTambah_)), 1) + sel("<b>" + upGvRp_(jml(d, function (x) { return x.total; })) + "</b>", 1) + sel(upGvRp_(jml(d, function (x) { return x.kini; })), 1) + sel(beda(jml(d, function (x) { return x.selisih; })), 1) + '</tr>'; };
  const baris = function (o) {
    const x = o.x, buka = !!UP_SK.buka[o.i], chip = [x.jaminan ? "jaminan" : "", x.potong ? "potongan jam" : "", x.tarif !== undefined && !x.gol ? "belum ada jabatan" : "", x.periksa ? x.periksa.length + " absen diperiksa" : ""].filter(Boolean);
    return '<tr data-orang="' + o.i + '"' + (buka ? ' class="up-pg-terbuka"' : "") + '>' + sel('<button type="button" class="up-pg-nama" data-k="orang-' + o.i + '" aria-expanded="' + buka + '" onclick="upSkBuka(' + o.i + ')">' + upEsc_(x.nama) + '</button><span class="up-pg-lok">' + [x.lokasi || "lokasi belum diketahui", x.kel === "kl" ? "Kepala line" : x.gol ? x.gol[0] : x.divisi || "divisi belum diketahui"].map(upEsc_).join(" &middot; ") + '</span><span class="up-pg-lok up-sk-hp">skema baru <b>' + upGvRp_(x.total) + '</b>, ' + beda(x.selisih) + '</span>' + chip.map(function (c) { return '<span class="up-pg-chip">' + upEsc_(c) + '</span>'; }).join("")) +
      sel(upGvAngka_(x.hadir), 1) + sel(nol(upSkPokok_(x)), 1) + sel(nol(upSkTambah_(x)), 1) + sel("<b>" + upGvRp_(x.total) + "</b>", 1) + sel(upGvRp_(x.kini), 1) + sel(beda(x.selisih), 1) + '</tr>' + (buka ? '<tr class="up-rinci up-pg-rinci" data-rinci="' + o.i + '"><td colspan="7">' + upSkRinci_(D, x) + '</td></tr>' : "");
  };
  return upGvTabel_("up-sk-tabel", upToKepala_("skema", kolom), upToBaris_("skema", kolom, tampil, baris, kaki), kaki("up-to-total", cari ? "Jumlah yang tampil" : "Jumlah", tampil), "up-to-tabel") +
    '<div class="up-gv-ket" id="up-sk-ket">Klik nama untuk melihat hitungannya, klik judul kolom untuk mengurutkan. Upah = upah jahit atau upah harian, sesudah potongan jam. Tambahan = jaminan, fee, bagian omset, dan bonus bersama.</div>';
}
function upSkRinci_(D, x) {
  const A = D.aturan, b = [], rp = upGvRp_, n = upGvAngka_, m = function (v) { return n(v) + " menit"; };
  if (x.hasil || x.kel === "op" || x.kel === "kl") b.push(["Upah jahit", m(x.menit) + " menurut SMV x " + rp(A.tarifJahit) + " per 7 jam = " + rp(x.hasil)]);
  if (x.lain) b.push(["Upah harian tugas lain", rp(x.lain) + ", sama dengan yang sekarang"]);
  if (x.jaminan) b.push(["Tambahan jaminan", rp(A.jaminan) + " x " + n(x.hadir - (x.pendek || 0)) + " hari = " + rp(A.jaminan * (x.hadir - (x.pendek || 0))) + "; hasilnya kurang " + rp(x.jaminan)]);
  if (x.pendek) b.push(["Hari yang terlalu pendek", n(x.pendek) + " hari kerjanya di bawah 3,5 jam, tidak dihitung untuk jaminan"]);
  if (x.fee) b.push(["Fee kepala line", upSkAngka_(x.feePersen) + "% dari upah jahit seluruh line = " + rp(x.fee)]);
  if (x.harian || x.tarif !== undefined) b.push(["Upah harian", (x.gol ? x.gol[0] + ", tangga " + x.gol[1] + ": " + rp(x.gol[2]) : "jabatan belum diisi") + "; sekarang " + rp(x.tarif) + "; dipakai " + rp(x.upah) + (x.kel === "dk" ? " x " + upSkAngka_(A.porsiHarian) + "%" : "") + " x " + n(x.hadir) + " hari = " + rp(x.harian)]);
  if (x.potong) b.push(["Potongan jam", "terlambat " + m(x.jam[0]) + (x.jam[1] ? ", diganti sore " + m(x.jam[1]) : "") + (x.jam[2] ? ", pulang cepat " + m(x.jam[2]) : "") + "; dipotong " + m(x.menitKurang) + " di " + n(x.hariKurang) + " hari = " + rp(x.potong)]);
  if (x.bagian) b.push(["Bagian omset", upSkAngka_(A.bagianOmset) + "% omset, dibagi menurut hari masuk = " + rp(x.bagian)]);
  if (x.bonus) b.push(["Bonus bersama", upSkAngka_(D.ringkas.bonusPersen) + "% = " + rp(x.bonus)]);
  if (x.periksa) b.push(["Absen", n(x.periksa.length) + " hari perlu diperiksa, dihitung penuh dulu"]);
  UP_PG_TANDA.forEach(function (t) { if ((x.catatan || []).indexOf(t[0]) !== -1) b.push(["Catatan", t[2]]); });
  return '<dl class="up-pg-dl">' + b.map(function (r) { return '<div><dt>' + upEsc_(r[0]) + '</dt><dd>' + upEsc_(r[1]) + '</dd></div>'; }).join("") + '</dl>';
}

// ---------------------------------------------------------------- jabatan dan tangga
/** Isian baris ke-i: yang sedang diubah, atau yang berlaku. tangga "" = belum dipilih. */
function upSkPilihan_(x) { return UP_SK.isi[x.nama] || { jabatan: x.gol ? x.gol[0] : "", tangga: x.gol ? x.gol[1] : "" }; }
function upSkUpahGol_(D, p) { return p.jabatan && p.tangga ? D.golongan[D.jabatan[p.jabatan]][p.tangga - 1] : 0; }
function upSkJahit_(x) { return String(x.divisi || "").trim().toLowerCase() === "sewing"; }
function upSkSelTangga_(D, x, i) {
  const p = upSkPilihan_(x); if (!p.jabatan) return "&#8211;";
  return '<select id="up-sk-tg-' + i + '" aria-label="Tangga ' + upEsc_(x.nama) + '" onchange="upSkUbah(' + i + ',&quot;tangga&quot;,this.value)"' + (UP_SK.simpan ? " disabled" : "") + '><option value="">Pilih tangga</option>' + D.golongan[D.jabatan[p.jabatan]].map(function (u, n) { return '<option value="' + (n + 1) + '"' + (Number(p.tangga) === n + 1 ? " selected" : "") + '>Tangga ' + (n + 1) + ', ' + upGvRp_(u) + '</option>'; }).join("") + '</select>';
}
function upSkPakai_(D, x) { const u = upSkUpahGol_(D, upSkPilihan_(x)); return '<b>' + upGvRp_(Math.max(x.tarif || 0, u)) + '</b>' + (u ? '<span class="up-pg-anak">' + (u > x.tarif ? "naik " + upGvRp_(u - x.tarif) : u < x.tarif ? "tetap upahnya sekarang" : "sama") + '</span>' : ""); }
function upSkBar_() {
  const n = Object.keys(UP_SK.isi).length, P = UP_SK.pesan;
  return (P ? '<div class="up-slip-pesan ' + (P.galat ? "up-galat" : "up-slip-ok") + '" id="up-sk-pesan" role="status">' + upEsc_(P.teks) + '</div>' : "") + '<button type="button" class="up-btn up-btn-kecil" id="up-sk-simpan" onclick="upSkSimpan()"' + (n && !UP_SK.simpan && !UP_SK.memuat ? "" : " disabled") + '>' + (UP_SK.simpan ? "Menyimpan..." : n ? "Simpan " + n + " orang" : "Simpan") + '</button>' +
    (n && !UP_SK.simpan ? '<button type="button" class="up-btn up-btn-kecil up-btn-putih" id="up-sk-batal" onclick="upSkBatal()">Batal ubah</button>' : "");
}
function upSkJabatan_(D) {
  const orang = D.baris.map(function (x, i) { return { x: x, i: i }; }).filter(function (o) { return o.x.tarif !== undefined; }).sort(function (a, b) { return (a.x.gol ? 1 : 0) - (b.x.gol ? 1 : 0) || a.x.divisi.localeCompare(b.x.divisi, "id") || a.x.nama.localeCompare(b.x.nama, "id"); }), sel = upGvSel_;
  let h = '<div class="up-gv-ket" id="up-sk-jab-ket">Jabatan menentukan golongan, tangga menentukan upah hariannya. Upah yang sudah lebih tinggi tidak diturunkan. Daftar ini hanya dipakai simulasi: menyimpannya tidak mengubah gaji siapa pun.</div>';
  if (!orang.length) return h + '<div class="up-gv-kosong">Tidak ada orang yang digaji harian di periode ini.</div>';
  h += '<div class="up-slip-bilah" id="up-sk-bar">' + upSkBar_() + '</div>';
  h += upGvTabel_("up-sk-t-jabatan", [["Nama"], ["Upah harian sekarang", 1], ["Jabatan"], ["Tangga"], ["Dipakai simulasi", 1]], orang.map(function (o) {
    const x = o.x, p = upSkPilihan_(x), jahit = upSkJahit_(x), nama = jahit ? [D.kepalaHarian] : Object.keys(D.jabatan);
    return '<tr data-jabatan="' + o.i + '"' + (UP_SK.isi[x.nama] ? ' class="up-sk-ubah"' : "") + '>' + sel('<span class="up-to-nama">' + upEsc_(x.nama) + '</span><span class="up-pg-lok">' + upEsc_((x.lokasi || "lokasi belum diketahui") + " · " + (x.divisi || "divisi belum diketahui")) + '</span>') + sel(upGvRp_(x.tarif), 1) +
      sel('<select id="up-sk-jb-' + o.i + '" aria-label="Jabatan ' + upEsc_(x.nama) + '" onchange="upSkUbah(' + o.i + ',&quot;jabatan&quot;,this.value)"' + (UP_SK.simpan ? " disabled" : "") + '><option value="">' + (jahit ? "Operator jahit" : "Belum ditentukan") + '</option>' + nama.map(function (j) { return '<option value="' + upEsc_(j) + '"' + (j === p.jabatan ? " selected" : "") + '>' + upEsc_(j) + '</option>'; }).join("") + '</select>') +
      '<td data-sel="tangga">' + upSkSelTangga_(D, x, o.i) + '</td><td class="num" data-sel="pakai">' + upSkPakai_(D, x) + '</td></tr>';
  }), "", "up-sk-t");
  return h + '<div class="up-gv-ket"><b>Tangga 1</b> masih perlu diawasi, <b>tangga 2</b> bisa bekerja sendiri, <b>tangga 3</b> bisa mengajari orang lain. Orang jahit yang digaji harian hanya bisa dijadikan ' + upEsc_(String(D.kepalaHarian).toLowerCase()) + '.</div>';
}
/** Satu pilihan diubah: yang digambar ulang hanya barisnya dan bilah Simpan, supaya letak gulir dan fokusnya tetap. */
function upSkUbah(i, apa, v) {
  const D = UP_SK.data, x = D && D.baris[i]; if (!x || UP_SK.simpan) return;
  const p = Object.assign({}, upSkPilihan_(x)), g = x.gol || ["", ""]; UP_SK.pesan = null;
  if (apa === "jabatan") { if (v && !D.jabatan[v]) return; p.jabatan = v; if (!v) p.tangga = ""; } else p.tangga = v ? Number(v) : "";
  if (p.jabatan === g[0] && String(p.tangga) === String(g[1])) delete UP_SK.isi[x.nama]; else UP_SK.isi[x.nama] = p;
  const tr = document.querySelector('#up-sk-t-jabatan tr[data-jabatan="' + i + '"]'), bar = document.getElementById("up-sk-bar"); if (!tr || !bar) return;
  tr.classList.toggle("up-sk-ubah", !!UP_SK.isi[x.nama]); if (apa === "jabatan") tr.querySelector('[data-sel="tangga"]').innerHTML = upSkSelTangga_(D, x, i);
  tr.querySelector('[data-sel="pakai"]').innerHTML = upSkPakai_(D, x); bar.innerHTML = upSkBar_();
}
function upSkBatal() { if (UP_SK.simpan) return; UP_SK.isi = {}; UP_SK.pesan = null; upSkRender_(); }
function upSkSimpan() {
  const nama = Object.keys(UP_SK.isi); if (UP_SK.simpan || UP_SK.memuat || !nama.length || !UP_SK.data) return;
  const kurang = nama.filter(function (n) { return UP_SK.isi[n].jabatan && !UP_SK.isi[n].tangga; });
  if (kurang.length) { UP_SK.pesan = { galat: true, teks: "Tangganya belum dipilih: " + kurang.join(", ") + "." }; document.getElementById("up-sk-bar").innerHTML = upSkBar_(); return; }
  const isi = nama.map(function (n) { return { nama: n, jabatan: UP_SK.isi[n].jabatan, tangga: UP_SK.isi[n].tangga }; }), kunci = rjdKunciIsian_("upSkema", isi);
  UP_SK.simpan = true; UP_SK.pesan = null; upSkRender_();
  return upSlipKirim_("simpanGolonganGaji", { isi: isi, idPermintaan: kunci }).then(function () {
    upKunciLepas_("upSkema"); UP_SK.simpan = false; UP_SK.isi = {}; UP_SK.pesan = { teks: isi.length + " orang tersimpan. Gaji yang berjalan tidak berubah." };
    return upSkMuat(UP_SK.data.periode, UP_SK.ingin);
  }, function (e) {
    upKunciLepas_("upSkema", e); UP_SK.simpan = false; UP_SK.pesan = { galat: true, teks: e.server ? "Tidak tersimpan: " + e.message : "Belum pasti tersimpan (" + e.message + "). Tekan Simpan lagi; kiriman yang sama tidak tercatat dua kali." }; upSkRender_();
  });
}

// ---------------------------------------------------------------- absen yang perlu diperiksa
function upSkJamTeks_(m) { return m === null || m === undefined ? "belum ada" : ("0" + Math.floor(m / 60)).slice(-2) + "." + ("0" + m % 60).slice(-2); }
/** [tanggal, masuk, pulang, sebab] dari server -> kalimat pendeknya. */
function upSkSebab_(p) { const m = upSkJamTeks_(p[1]), k = p[2] === null ? ", belum absen pulang" : ", pulang " + upSkJamTeks_(p[2]); return (p[3] === "siang" ? "absen pertama baru " + m : "masuk " + m) + k + (p[3] === "singkat" ? ", jaraknya terlalu pendek" : ""); }
function upSkAbsen_(D) {
  const orang = D.baris.filter(function (x) { return x.periksa; }), sel = upGvSel_;
  let h = '<div class="up-gv-ket" id="up-sk-absen-ket">Jam di hari-hari ini belum bisa dipercaya, jadi terlambat dan pulang cepatnya tidak dinilai: harinya dihitung penuh dan tidak dipotong. Betulkan jamnya di <a href="/p/laporan-harian.html">Laporan Harian</a>, tab Kehadiran, lalu tekan Ambil data terbaru.</div>';
  if (!orang.length) return h + '<div class="up-gv-kosong" id="up-sk-absen-kosong">Semua jam absen di periode ini bisa dipakai.</div>';
  [["Digaji harian", function (x) { return x.kel !== "op"; }], ["Operator jahit (hanya untuk syarat jaminan)", function (x) { return x.kel === "op"; }]].forEach(function (g, n) {
    const d = orang.filter(g[1]).sort(function (a, b) { return b.periksa.length - a.periksa.length || a.nama.localeCompare(b.nama, "id"); }); if (!d.length) return;
    h += '<div class="up-gv-judul">' + g[0] + '</div>' + upGvTabel_("up-sk-t-absen" + n, [["Nama"], ["Hari", 1], ["Yang perlu diperiksa"]], d.map(function (x) {
      return '<tr>' + sel('<span class="up-to-nama">' + upEsc_(x.nama) + '</span><span class="up-pg-lok">' + upEsc_(x.lokasi || "lokasi belum diketahui") + '</span>') + sel(upGvAngka_(x.periksa.length), 1) + sel(x.periksa.map(function (p) { return '<span class="up-sk-hari"><b>' + upEsc_(upTglPendek_(p[0])) + '</b> ' + upSkSebab_(p) + '</span>'; }).join("")) + '</tr>';
    }), "", "up-sk-t");
  });
  return h;
}

// ---------------------------------------------------------------- aturan yang bisa dicoba
/** Teks kotak -> angka; "" = kosong, null = tidak terbaca. Rupiah: titik pemisah ribuan. Persen dan hari: titik dibaca sebagai koma ("13.5" bukan 135). */
function upSkBaca_(teks, satuan) {
  let t = String(teks || "").replace(/[\s%]|rp/gi, ""); if (!t) return "";
  t = satuan === "rp" ? t.replace(/\./g, "").replace(",", ".") : t.replace(",", "."); return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}
function upSkAturan_(D) {
  const sibuk = UP_SK.memuat || UP_SK.simpan, tengah = function (s) { return s === "rp" ? "Rp" : s === "hari" ? "hari" : "%"; };
  let h = '<div class="up-gv-ket" id="up-sk-aturan-ket">Ubah angkanya untuk melihat akibatnya. Angka percobaan tidak disimpan dan tidak mengubah rancangannya.</div><form id="up-sk-form" onsubmit="upSkHitung(); return false;"><div class="up-sk-aturan">' + UP_SK_ATURAN.map(function (g) {
    return '<fieldset><legend>' + g[0] + '</legend>' + g[1].map(function (a) {
      const k = a[0], isi = UP_SK.ketik[k] !== undefined ? UP_SK.ketik[k] : upSkAngka_(D.aturan[k]), beda = (D.dicoba || []).indexOf(k) !== -1;
      return '<label for="up-sk-a-' + k + '"' + (beda ? ' class="up-sk-beda"' : "") + '><span>' + a[1] + '</span><span class="up-sk-kotak">' + (a[2] === "rp" ? '<i>Rp</i>' : "") + '<input type="text" inputmode="decimal" autocomplete="off" id="up-sk-a-' + k + '" data-aturan="' + k + '" value="' + upEsc_(isi) + '" oninput="UP_SK.ketik[this.dataset.aturan] = this.value"' + (sibuk ? " disabled" : "") + '>' + (a[2] === "rp" ? "" : '<i>' + tengah(a[2]) + '</i>') + '</span><small>' + a[3] + (beda ? "; rancangan: " + upSkSatuan_(k, D.bawaan[k]) : "") + '</small></label>';
    }).join("") + '</fieldset>';
  }).join("") + '</div>' + (UP_SK.pesan ? '<div class="up-slip-pesan up-galat" id="up-sk-pesan" role="status">' + upEsc_(UP_SK.pesan.teks) + '</div>' : "") + '<div class="up-slip-bilah"><button type="submit" class="up-btn up-btn-kecil" id="up-sk-hitung"' + (sibuk ? " disabled" : "") + '>' + (UP_SK.memuat ? "Menghitung..." : "Hitung dengan angka ini") + '</button></div></form>';
  const per = {}; Object.keys(D.jabatan).forEach(function (j) { (per[D.jabatan[j]] = per[D.jabatan[j]] || []).push(j); });
  h += '<div class="up-gv-judul">Golongan dan tangga, upah per hari</div>' + upGvTabel_("up-sk-t-golongan", [["Golongan"], ["Tangga 1", 1], ["Tangga 2", 1], ["Tangga 3", 1]], Object.keys(D.golongan).map(function (g) { return '<tr>' + upGvSel_('<b>' + upEsc_(g) + '</b> <span class="up-pg-lok">' + upEsc_((per[g] || []).join("; ")) + '</span>') + D.golongan[g].map(function (u) { return upGvSel_(upGvRp_(u), 1); }).join("") + '</tr>'; }), "", "up-sk-t");
  return h + '<ul class="up-pg-catatan" id="up-sk-tetap"><li>Jam kerja yang digaji harian 08.00 sampai 16.00, istirahat pukul 12.00 sampai 13.00. Terlambat atau pulang cepat lebih dari 10 menit dipotong menurut menitnya.</li><li>Menit terlambat boleh diganti dengan bekerja sesudah pukul 16.00 di hari yang sama.</li><li>Operator dan kepala line tidak dipotong jam, karena dibayar menurut hasil. Hari kerja di bawah 3,5 jam tidak dihitung untuk jaminan.</li></ul>';
}
function upSkHitung() {
  const D = UP_SK.data; if (!D || UP_SK.memuat || UP_SK.simpan) return;
  const coba = upSkCoba_(), salah = []; UP_SK_ATURAN.forEach(function (g) { g[1].forEach(function (a) {
    const k = a[0], t = UP_SK.ketik[k]; if (t === undefined || t === upSkAngka_(D.aturan[k])) return;   // tidak disentuh: angka penuhnya (13,3333) tetap dipakai, bukan yang tertulis
    const v = upSkBaca_(t, a[2]); if (v === null || (v === "" && k !== "batasPermak")) { salah.push(a[1]); return; }
    if (t.trim() === upSkAngka_(D.bawaan[k])) delete coba[k]; else coba[k] = v === "" ? null : v;
  }); });
  UP_SK.pesan = salah.length ? { galat: true, teks: "Angkanya belum terbaca: " + salah.join(", ") + "." } : null; if (salah.length) { upSkRender_(); return; }
  return upSkMuat(D.periode, UP_SK.ingin, false, coba);
}
function upSkKembali() { if (!UP_SK.data || UP_SK.memuat || UP_SK.simpan) return; UP_SK.ketik = {}; UP_SK.pesan = null; return upSkMuat(UP_SK.data.periode, UP_SK.ingin, false, {}); }
