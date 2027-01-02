/**
 * ============================================================
 * SIMPRO -- simpro-upah  (halaman GAJI, upah.html)
 * ============================================================
 * SATU HALAMAN TANPA TAB (Femri 1 Jan 2027, "Satu halaman"; pratinjau/sistem-gaji, bentuk A): periksa datanya, buat slip, bayar. Tahapnya diturunkan dari jawaban server tiap kali digambar
 * (upTahap_), tidak ada yang disimpan di peramban, jadi dua orang yang membuka periode yang sama melihat tahap yang sama. Pengaturan (jabatan, tarif, rekening) membuka di tempat yang sama.
 * Gajinya dihitung SIMPRO dari absensi dan laporan harian. Lembar gaji HCM tidak dibaca lagi mulai periode 2027 01 (gaji-mandiri.js di server; butuh gs >= yang punya gmBerlaku_).
 *
 * KENAPA HALAMAN SENDIRI: gaji itu data ORANG. Gaji yang saling terlihat mengubah hubungan kerja, dan sekali terlihat tidak bisa ditarik kembali. Gerbangnya peran pemilik dan finance (area
 * "penggajian"), dijaga rjdJagaHalaman di sini dan lagi di server. Halaman ini tidak pernah menyaring hak: yang tiba di layar sudah hasil saringan server.
 *
 * NISAN, jangan dibangun lagi tanpa keputusan baru (semuanya dihapus 1 Jan 2027 bersama tabnya: Gajian, Slip gaji, Hitung gaji):
 *   impor dari lembar HCM, "catat sudah ditransfer menurut HCM", komponen gaji lama, nominasi, bonus line, dan perbandingan "cara lama" di tiap tabel (lembar pembandingnya masih ada di
 *   /p/cetak.html?jenis=contohgaji); slip manual (buat draf, ubah, bayar satu-satu): dari 346 slip yang pernah ada, tidak satu pun manual.
 * Nisan 31 Des 2026: tab Upah borongan, Perkiraan, dan Simulasi v3.
 *
 * DIMUAT DI : upah.html. URUTAN: simpro-global.js lebih dulu. Ini kode BROWSER, jangan diunggah ke Apps Script.
 */

const UP_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const UP_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";
const UP_SEJAK = "2026 12";   // periode pertama yang slipnya dari SIMPRO (GRS_ATURAN.sejak di gaji-resmi.js); sebelumnya halaman ini hanya membaca slipnya
const UP_AWAL = "2026 08";    // slip gaji tertua di SIMPRO
const UP_BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

let UP_ID_TOKEN = null;

// ---------------------------------------------------------------- teks dan angka
function upEsc_(s) {
  return typeof rjdEscapeHtml_ === "function" ? rjdEscapeHtml_(s) : String(s === null || s === undefined ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function upAngka_(n, des) { const x = Number(n); return n === null || n === undefined || !isFinite(x) ? "–" : x.toLocaleString("id-ID", { maximumFractionDigits: des || 0 }); }
function upRp_(n) { const x = Math.round(Number(n) || 0); return (x < 0 ? "-" : "") + "Rp " + Math.abs(x).toLocaleString("id-ID"); }
function upPersen_(n, des) { return n === null || n === undefined ? "–" : upAngka_(n, des === undefined ? 1 : des) + "%"; }
function upTgl_(iso, tahun) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")); if (!m) return String(iso || "");
  return Number(m[3]) + " " + UP_BULAN[Number(m[2]) - 1].slice(0, 3) + (tahun || m[1] !== String(new Date().getFullYear()) ? " " + m[1] : "");
}
function upPukul_(s) { const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2})/.exec(String(s || "")); return m ? upTgl_(m[1]) + " pukul " + m[2] + "." + m[3] : ""; }
/** Menit sejak 00.00 -> "07.30". */
function upJam_(m) { return m === null || m === undefined ? "belum ada" : ("0" + Math.floor(m / 60)).slice(-2) + "." + ("0" + m % 60).slice(-2); }
function upIso_(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
/** Salinan gkKunciNama_ di gaji-hcm.js: kunci orang yang sama di server dan di sini. Isinya hanya huruf kecil dan spasi, jadi aman di dalam onclick. */
/** Kunci satu orang dari server (k; ejaan lama ikut lewat Padanan nama). Jawaban tanpa k: dari namanya. */
function upK_(x) { return x.k || upKunciNama_(x.nama); }
function upKunciNama_(s) { return String(s || "").toLowerCase().replace(/[^a-z ]/g, " ").replace(/ +/g, " ").trim().replace(/^(bu|ibu|pak|bpk|bapak|mbak|mas) /, ""); }
/** "Ani, Budi, Cici, dan 5 lagi" */
function upNama_(a, batas) { const n = batas || 4; return a.slice(0, n).join(", ") + (a.length > n ? ", dan " + (a.length - n) + " lagi" : ""); }
function upJs_(s) { return typeof rjdAttrJs_ === "function" ? rjdAttrJs_(s) : upEsc_(s); }
function upTombol_(teks, aksi, kelas, id, mati) { return '<button type="button" class="up-btn' + (kelas ? " " + kelas : "") + '"' + (id ? ' id="' + id + '"' : "") + ' onclick="' + aksi + '"' + (mati ? " disabled" : "") + '>' + teks + '</button>'; }
function upTaut_(teks, alamat, kelas, id) { return '<a class="up-btn' + (kelas ? " " + kelas : "") + '"' + (id ? ' id="' + id + '"' : "") + ' target="_blank" rel="noopener" href="' + upEsc_(alamat) + '">' + teks + '</a>'; }
/** Slip dan rekapnya dicetak di /p/cetak.html. Nama orang di belakang tanda #, jadi tidak pernah terkirim ke server mana pun. */
function upAlamatSlip_(nama, idGajian) { return "/p/cetak.html?jenis=slipgaji&periode=" + encodeURIComponent(UP_H.per) + (idGajian ? "&gajian=" + encodeURIComponent(idGajian) : "") + (nama ? "#orang=" + encodeURIComponent(nama) : ""); }
function upAlamatRekap_() { return "/p/cetak.html?jenis=rekapgaji&periode=" + encodeURIComponent(UP_H.per) + (UP_TAMPIL.kelompok === "divisi" ? "&kelompok=divisi" : ""); }   // rekapnya dibuka dengan kelompok yang sedang tampil

// ---------------------------------------------------------------- masuk
function upShow(id) {
  ["up-login-box", "up-loading", "up-isi"].forEach(function (x) { const el = document.getElementById(x); if (el) el.classList.toggle("hidden", x !== id); });
}
function upBacaSesi_() {
  try { const d = JSON.parse(localStorage.getItem("db_session") || "null"); return d && d.exp && d.exp * 1000 > Date.now() ? d.token : null; } catch (e) { return null; }
}
function upSimpanSesi_(token) {
  try { const p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); localStorage.setItem("db_session", JSON.stringify({ token: token, exp: p.exp })); } catch (e) { /* mode pribadi */ }
}
function upHandleGoogleLogin(response) { UP_ID_TOKEN = response.credential; upSimpanSesi_(response.credential); upMulai(); }
function upLogout() {
  UP_ID_TOKEN = null; UP_H = upBaru_(""); upLembarTutup_();
  const hal = document.getElementById("up-hal"); if (hal) hal.remove();   // gaji orang tidak tertinggal di halaman sesudah keluar
  try { localStorage.removeItem("db_session"); } catch (e) { /* mode pribadi */ }
  if (typeof google !== "undefined" && google.accounts) google.accounts.id.disableAutoSelect();
  const b = document.getElementById("up-nav-logout"); if (b) b.classList.add("hidden");
  upShow("up-login-box");
}
function upMulai() {
  if (typeof rjdJagaHalaman !== "function") { upMulaiIsi_(); return; }
  upShow("up-loading");   // selama akses diperiksa
  rjdJagaHalaman(UP_ID_TOKEN, UP_API_URL, function () { if (UP_ID_TOKEN) upMulaiIsi_(); });   // tanpa token = keburu keluar selagi diperiksa
}
function upPenuh_() {
  // ingatan peran peramban berumur 60 menit; halaman yang dibiarkan terbuka lebih lama memakai penanda yang dipasang waktu halaman dimuat. Server tetap penegaknya.
  const p = typeof rjdPeranBaca_ === "function" ? rjdPeranBaca_() : null, peran = p ? p.peran : (document.body.getAttribute("data-peran") || "");
  return peran === "full" || peran === "finance";
}
function upMulaiIsi_() {
  const b = document.getElementById("up-nav-logout"), alat = document.querySelector("#up-isi > .up-alat"), h = document.getElementById("up-hasil"); if (b) b.classList.remove("hidden");
  if (alat) alat.remove();   // bilah tanggal halaman lama, masih ada di template
  upShow("up-isi"); if (!h) return;
  if (!upPenuh_()) { h.innerHTML = '<p class="up-galat">Halaman ini untuk pemilik dan bagian keuangan. Kalau seharusnya bisa dibuka, muat ulang halamannya.</p>'; return; }   // lapis kedua: penjaga halaman gagal dimuat atau terlewati
  upRangka_(h); UP_BUKA = "gaji"; upPilihPeriode(upPeriodeSelesai_());
}
window.addEventListener("load", function () {
  const h = document.querySelector("header.hero h1"), p = document.querySelector("header.hero .lead"), k = document.querySelector("#up-login-box > p");   // tulisan template halaman lama
  if (h) h.textContent = "Gaji"; if (p) p.textContent = "Periksa datanya, buat slip, lalu bayar."; if (k) k.textContent = "Halaman ini untuk pemilik dan bagian keuangan.";
  const sesi = upBacaSesi_(); if (sesi) { UP_ID_TOKEN = sesi; upMulai(); return; }
  if (typeof google !== "undefined" && google.accounts) {
    google.accounts.id.initialize({ client_id: UP_OAUTH_CLIENT_ID, callback: upHandleGoogleLogin });
    const t = document.getElementById("up-google-btn"); if (t) google.accounts.id.renderButton(t, { theme: "outline", size: "large", width: 260 });
  }
  upShow("up-login-box");
});

// ---------------------------------------------------------------- server
function upKirimServer_(action, payload) {
  return fetch(UP_API_URL, { method: "POST", body: JSON.stringify({ idToken: UP_ID_TOKEN, action: action, payload: payload || {} }) }).then(function (r) { return r.text(); }).then(function (teks) {
    let d; try { d = JSON.parse(teks); } catch (e) { throw new Error("jawaban server tidak terbaca: " + String(teks).replace(/<[^>]*>/g, " ").trim().slice(0, 80)); }
    // penolakan server DITANDAI (.server): hanya ini, bukan jaringan putus atau jawaban tak terbaca, yang boleh melepas kunci kiriman
    if (!d || !d.success) { const g = new Error((d && d.error) || "Permintaan ditolak server."); g.server = true; throw g; } return d;
  });
}
function upPesanGagal_(e) { const m = String(e && e.message || e); return e && e.server ? m : /Failed to fetch|NetworkError|Load failed|jaringan/i.test(m) ? "Tidak sampai ke server, sambungannya terputus." : m; }

/* ============================================================================
 * KEADAAN. Satu objek per periode yang dibuka: ganti periode = objek baru, jadi jawaban yang datang belakangan untuk periode lama jatuh ke objek yang sudah ditinggalkan.
 *   hitung  getGajiSkemaBaru   hitungan tiap orang, yang menghalangi slip, dan apa yang akan dibuat (paling lama: sampai dua menit sekali sehari)
 *   slip    getSlipGajiCetak   slip yang sudah ada, dibayar atau belum
 *   bayar   getBayarGajian     yang siap dibayar, cara bayar, rekening, akun, dan pembayaran periode ini
 * Ketiganya diminta bersamaan dan yang datang dulu ditampilkan dulu. Periode sebelum UP_SEJAK hanya meminta slipnya.
 * tulis = berapa kali slipnya sudah ditulis dari layar ini; baca[k] = sesudah tulisan ke berapa daftar k diminta. Yang belum sama berarti daftarnya masih dari sebelum tulisan terakhir.
 * slip dan bayar selalu dibaca berdua (UP_SLIP), juga sesudah cara bayar atau rekening disimpan: kalau layar lain sudah memperbarui atau mencatat slipnya, membaca satu saja menjumlahkan slip
 * lama dan penggantinya, atau menagih yang sudah dibayar. Jawaban yang hilang dianggap tertulis, sampai kedua daftarnya terbaca lagi.
 * jauh = periodenya di luar yang bisa dihitung server (beberapa bulan terakhir): server lalu menjawab hitungan periode LAIN, dan hitungan itu dibuang.
 * ========================================================================== */
const UP_MINTA = {
  hitung: ["getGajiSkemaBaru", function (H, segar) { return segar ? { periode: H.per, segar: 1 } : { periode: H.per }; }],
  slip: ["getSlipGajiCetak", function (H) { return { periode: H.per, belum: true }; }],
  bayar: ["getBayarGajian", function (H) { return { periode: H.per }; }]
};
const UP_SLIP = ["slip", "bayar"];
function upBaru_(per) { return { per: per, hitung: null, slip: null, bayar: null, muat: {}, galat: {}, nomor: {}, tulis: 0, baca: {}, lapor: null, sibuk: "", ulang: "", pesan: null, orang: [], jauh: false }; }
let UP_H = upBaru_(""), UP_BUKA = "gaji";
const UP_TAMPIL = { lok: "", cari: "", kelompok: "lokasi", k: "nama", a: 1 };   // kelompok = nama kolom orangnya (upSusunOrang_): lokasi, divisi, kerja, atau kosong; saringan dan urutan tabel orang; bertahan waktu periodenya diganti

function upResmi_() { return UP_H.per >= UP_SEJAK; }
/** Keadaan slip menurut hitungan server (grsLayar_); kosong selama hitungannya belum datang. */
function upR_() { return (UP_H.hitung && UP_H.hitung.resmi) || {}; }
/** Daftar slipnya belum ada, gagal dibaca lagi, atau masih dari sebelum tulisan terakhir: angka yang harus dibayar belum boleh disebut. */
function upSlipBasi_() { return upResmi_() && (!UP_H.slip || !!UP_H.galat.slip || UP_H.baca.slip !== UP_H.tulis); }
/** Kelompok yang siap dicatat dibayar. Kosong selama data pembayarannya gagal dibaca atau masih dari sebelum tulisan terakhir: jumlahnya bukan lagi yang akan ditulis server. */
function upGrup_() { const H = UP_H, B = H.bayar; return !B || H.galat.bayar || H.baca.bayar !== H.tulis || upSlipBasi_() ? [] : (B.grup || []).filter(function (g) { return g.skema && !g.lama; }); }
/** Selama ada yang dikirim, atau daftar bayarnya sedang dibaca lagi sesudah ditulis, tidak ada tombol tulis yang menerima ketukan. */
function upSibuk_() { return !!(UP_H.sibuk || UP_H.muat.bayar); }
function upMuat_(apa, segar) {
  const H = UP_H;
  apa.forEach(function (k) {
    const n = H.nomor[k] = (H.nomor[k] || 0) + 1, tulis = H.tulis, pas = function () { return UP_H === H && H.nomor[k] === n; }; H.muat[k] = true; H.galat[k] = "";
    upKirimServer_(UP_MINTA[k][0], UP_MINTA[k][1](H, segar)).then(function (d) {
      if (!pas()) return; const pertama = !H[k]; H.muat[k] = false; if (k === "hitung") { H.jauh = !!d.periode && d.periode !== H.per; if (H.jauh) d = null; if (UP_COBA.hasil) { UP_COBA.hasil = null; UP_COBA.pesan = UP_COBA_BASI; } } H[k] = d; H.baca[k] = tulis; upGambar_(); if (pertama) upMasuk_(); if (k === "hitung") upLaporMuat_();
    }, function (e) { if (!pas()) return; H.muat[k] = false; H.galat[k] = upPesanGagal_(e); upGambar_(); });
  });
  upGambar_();
}
function upMuatSemua_(segar) { upMuat_(upResmi_() ? ["slip", "bayar", "hitung"] : ["slip"], segar); }
function upHitungUlang() { if (upSibuk_() || UP_H.muat.hitung) return; UP_H.pesan = null; UP_H.lapor = null; upMuatSemua_(true); }
/**
 * Satu jalur untuk semua tulisan: dikunci selama dikirim, berhasil = pesannya tampil dan yang berubah dibaca lagi. Jawabannya untuk kartu melayang (rjdKartu_): true, atau sebab gagalnya.
 * kunci = nama kunci kiriman (rjdKunciIsian_): dilepas begitu server menjawab, ditahan kalau jawabannya tidak sampai, jadi menekan sekali lagi tidak mencatat dua kali.
 */
function upKirim_(action, isian, sukses, baca, kunci) {
  const H = UP_H, lagi = baca || UP_SLIP.concat("hitung"), lepas = function (e) { if (kunci && (!e || e.server) && typeof rjdKunciLepas_ === "function") rjdKunciLepas_(kunci); };
  if (H.sibuk || (H.muat.bayar && H.ulang !== action)) return Promise.resolve("Yang tadi masih diproses, tunggu sebentar.");   // yang jawabannya hilang boleh ditekan lagi dari kartunya, walau daftarnya sedang dibaca
  if (kunci && typeof rjdKunciIsian_ === "function") isian = Object.assign({}, isian, { idPermintaan: rjdKunciIsian_(kunci, isian) });
  H.sibuk = action; H.pesan = null; upGambar_();
  return upKirimServer_(action, isian).then(function (d) {
    lepas(); H.sibuk = H.ulang = ""; if (UP_H !== H) return true; if (!baca) H.tulis++; const p = sukses(d); H.pesan = typeof p === "string" ? { teks: p } : p; upMuat_(lagi); return true;
  }, function (e) {
    lepas(e); H.sibuk = ""; H.ulang = e.server ? "" : action; const t = e.server ? e.message : "Belum pasti tersimpan (" + upPesanGagal_(e).replace(/\.$/, "") + "). Tekan sekali lagi; kiriman yang sama tidak tercatat dua kali.";
    if (UP_H === H) { H.pesan = { teks: t, galat: true }; if (e.server) upGambar_(); else { if (!baca) H.tulis++; upMuat_(lagi); } } return t;   // jawabannya hilang: bisa jadi sudah tertulis
  });
}

// ---------------------------------------------------------------- periode: 26 bulan sebelumnya sampai tanggal 25
function upPeriodeBulan_(th, bl) { const d = new Date(th, bl - 1, 1); return d.getFullYear() + " " + String(d.getMonth() + 1).padStart(2, "0"); }
function upPeriodeGeser_(p, n) { return upPeriodeBulan_(Number(p.slice(0, 4)), Number(p.slice(5, 7)) + n); }
/** Periode terakhir yang SUDAH selesai, bukan yang berjalan: angka setengah jadi yang tampak final adalah cara termudah salah mentransfer. */
function upPeriodeSelesai_() { const h = new Date(); return upPeriodeBulan_(h.getFullYear(), h.getMonth() + (h.getDate() > 25 ? 1 : 0)); }
function upPeriodeNama_(p) { const m = /^(\d{4}) (\d{2})/.exec(String(p || "")); return m ? UP_BULAN[Number(m[2]) - 1] + " " + m[1] : String(p || ""); }
function upPeriodeRentang_(p) { const t = Number(p.slice(0, 4)), b = Number(p.slice(5, 7)); return { dari: upIso_(new Date(t, b - 2, 26)), sampai: upIso_(new Date(t, b - 1, 25)) }; }
function upPeriodeRentangTeks_(p) { const r = upPeriodeRentang_(p); return upTgl_(r.dari) + " – " + upTgl_(r.sampai); }
function upPeriodeDaftar_() { const a = [], awal = upPeriodeGeser_(upPeriodeSelesai_(), 1); for (let p = awal; p >= UP_AWAL && a.length < 24; p = upPeriodeGeser_(p, -1)) a.push(p); return a; }
function upPilihPeriode(p) {
  if (UP_H.sibuk || upPeriodeDaftar_().indexOf(p) === -1) return;
  const ganti = p !== UP_H.per; if (ganti) { UP_H = upBaru_(p); UP_COBA = upCobaBaru_(); UP_JB.isi = {}; UP_JB.pesan = null; upLembarTutup_(); }
  if (!upResmi_()) UP_BUKA = "gaji";   // periode lama tidak punya hitungan, jadi tidak ada yang bisa diatur dari sana
  upMuatSemua_();
}
function upPeriodeHtml_() {
  return '<button type="button" id="up-periode-tombol" aria-expanded="false" aria-controls="up-periode-kartu"' + (UP_H.sibuk ? " disabled" : "") + '><b>' + upEsc_(upPeriodeNama_(UP_H.per)) + '</b><small>' + upEsc_(upPeriodeRentangTeks_(UP_H.per)) + '</small></button>' +
    '<div class="hidden" id="up-periode-kartu" role="group" aria-label="Pilih periode gaji">' + upPeriodeDaftar_().map(function (p, i) {
      return '<button type="button" data-periode="' + p + '" aria-pressed="' + (p === UP_H.per) + '"><b>' + upEsc_(upPeriodeNama_(p)) + '</b><span>' + (i ? upEsc_(upPeriodeRentangTeks_(p)) : "masih berjalan") + '</span></button>';
    }).join("") + '</div>';
}
/** Kartu pilihannya melayang di bawah tombolnya; alasnya (.up-periode.buka::after) menangkap ketukan di luarnya. */
function upPeriodePasang_(w) {
  const buka = function (ya) {
    const t = w.querySelector("#up-periode-tombol"), k = w.querySelector("#up-periode-kartu"); if (!t || t.disabled) ya = false;
    w.classList.toggle("buka", ya); if (k) k.classList.toggle("hidden", !ya); if (t) t.setAttribute("aria-expanded", String(ya));
  };
  w.addEventListener("click", function (e) {
    const p = e.target.closest("[data-periode]");
    if (e.target.closest("#up-periode-tombol")) buka(!w.classList.contains("buka")); else if (p) { buka(false); upPilihPeriode(p.dataset.periode); const t = w.querySelector("#up-periode-tombol"); if (t) t.focus({ preventScroll: true }); } else if (e.target === w) buka(false);
  });
  w.addEventListener("focusout", function (e) { if (e.relatedTarget && !w.contains(e.relatedTarget)) buka(false); });
  w.addEventListener("keydown", function (e) { if (e.key === "Escape" && w.classList.contains("buka")) { buka(false); w.querySelector("#up-periode-tombol").focus({ preventScroll: true }); } });
}

/* ============================================================================
 * ORANG: hitungan dan slipnya jadi satu baris per orang, dicocokkan lewat kunci dari server (upK_), karena satu orang bisa tertulis dengan dua ejaan. Yang sudah punya slip memakai ANGKA SLIPNYA: itulah yang dibayar, walau hitungannya berubah
 * sesudah slipnya dibuat (o.beda). o.tahan = uangnya sudah tercatat keluar di Kas, tinggal tanda slipnya: tidak pernah dihitung "harus dibayar" atau "menunggu dibayar" (o.tunggu). Slip yang orangnya tidak ada di hitungan tetap dapat barisnya sendiri, supaya jumlah di layar tidak pernah kurang dari yang akan dibayar.
 * ========================================================================== */
function upSusunOrang_(H) {
  const peta = {}, out = [], D = H.hitung, B = H.bayar, sama = H.baca.slip === H.baca.bayar && !H.galat.slip && !H.galat.bayar, ambil = function (s) { const k = upK_(s); if (!peta[k]) { peta[k] = { k: k, nama: s.nama, x: null, slip: [], draf: null }; out.push(peta[k]); } return peta[k]; };
  ((D && D.baris) || []).forEach(function (x) { ambil(x).x = x; });
  ((H.slip && H.slip.slip) || []).forEach(function (s) { ambil(s).slip.push(s); });
  ((B && B.slip) || []).forEach(function (s) {
    if (s.lama) return;   // slip dari hitungan HCM: disebut di kotak "Bereskan dulu", tidak pernah dijumlah
    const k = upK_(s), ada = !!peta[k] && peta[k].slip.some(function (y) { return y.idSlip === s.idSlip; }); if (!ada && !sama) return;   // satu daftar dari sebelum tulisan terakhir, satu lagi sesudahnya: slip lama dan penggantinya jangan terjumlah dua-duanya
    const o = ambil(s); o.draf = s; if (!ada) o.slip.push({ idSlip: s.idSlip, nama: s.nama, bagian: s.bagian, bruto: s.bruto, potongan: s.potongan, netto: s.netto, belum: true, hadir: null });   // yang pembayarannya putus di tengah hanya ada di daftar ini
  });
  out.forEach(function (o) {
    const x = o.x, S = o.slip, jml = function (k) { return S.reduce(function (t, s) { return t + (Number(s[k]) || 0); }, 0); }, akhir = S[S.length - 1] || {}, isi = S.map(function (s) { return s.skema; }).filter(Boolean).pop();
    o.ada = S.length > 0; o.belum = S.some(function (s) { return s.belum; }); o.tahan = !!o.draf && o.draf.status === "ditahan"; o.tunggu = o.belum && !o.tahan; o.hitungan = isi ? isi.x : x; o.aturan = isi ? isi.aturan : D && D.aturan; o.bonusPersen = isi ? isi.bonusPersen : D && D.ringkas ? D.ringkas.bonusPersen : 0;
    o.gaji = o.ada ? jml("bruto") : x.total; o.kasbon = o.ada ? jml("potongan") : x.kasbon || 0; o.terima = o.ada ? jml("netto") : x.total - (x.kasbon || 0); o.sisa = S.reduce(function (t, s) { return t + (s.belum && !(o.tahan && s.idSlip === o.draf.idSlip) ? Number(s.netto) || 0 : 0); }, 0); o.dibayar = o.ada ? o.terima - o.sisa : 0;
    o.beda = !!x && o.ada && !upR_().jadi && D.sumber !== "kira" && Math.abs(x.total - o.gaji) > 1 ? (o.belum ? "ubah" : (upR_().pas || []).indexOf(x.k) !== -1 ? "pas" : x.total < o.gaji ? "lebih" : "kurang") : "";   // yang sudah dibayar tidak diperbarui: lebihnya tidak dipotong, kurangnya dibuatkan slip sendiri, dan yang kecil dianggap lunas ("pas", ditentukan server: grsBatas_)
    o.lokasi = String((o.hitungan && o.hitungan.lokasi) || (x && x.lokasi) || S.map(function (s) { return s.lokasi; }).filter(Boolean)[0] || ""); o.kerja = upKerja_(o.hitungan, akhir.bagian); o.divisi = upDivisi_(o.hitungan, akhir.bagian); o.capai = o.hitungan && o.hitungan.capai !== undefined ? o.hitungan.capai : null;
    o.hadir = o.hitungan ? o.hitungan.hadir : S.map(function (s) { return s.hadir; }).filter(function (v) { return v !== null && v !== undefined; }).pop();
  });
  return (upR_().jadi && H.slip ? out.filter(function (o) { return o.ada; }) : out).sort(function (a, b) { return a.nama.localeCompare(b.nama, "id", { sensitivity: "base" }); });
}
function upKerja_(x, bagian) { return !x ? String(bagian || "") : x.gol ? x.gol[0] : x.kel === "kl" ? "Kepala line" : x.kel === "op" ? "Operator jahit" : x.divisi || String(bagian || ""); }
/** Divisi tiap jabatan, urut seperti tampilnya. Salinan GM_DIVISI di server (gaji-mandiri.js), karena jawabannya tidak membawa daftar itu; rekap cetaknya punya salinan juga (CK_RKG_DIVISI). Ketiganya diubah bersama; jalan311 dan jalan312 membandingkannya. */
const UP_DIVISI = {
  "Sewing": ["Operator jahit", "Kepala line", "Kepala line harian", "Asisten kepala line"], "Cutting": ["Potong", "Gelar kain, loading", "Pola dan sampel", "Kepala cutting"],
  "Finishing": ["QC", "Steaming, lubang dan pasang kancing", "Trimming, lipat, packing", "Koordinator finishing"], "Helper": ["Helper"],
  "Admin & Manajemen": ["Admin produksi", "Finance", "PPIC", "Gudang", "Penjahit sampel", "Staf perencanaan", "Kepala produksi"]
};
/** Divisi dari jabatannya. Yang belum berjabatan, atau jabatannya tidak ada di daftar, memakai divisi di data gajinya. */
function upDivisi_(x, bagian) {
  const jabatan = !x ? "" : x.gol ? x.gol[0] : x.kel === "op" || x.kel === "kl" ? "Operator jahit" : "", tertulis = String((x && x.divisi) || bagian || "").trim(), D = Object.keys(UP_DIVISI);
  return D.filter(function (d) { return UP_DIVISI[d].indexOf(jabatan) !== -1; })[0] || D.filter(function (d) { return d.toLowerCase() === tertulis.toLowerCase(); })[0] || tertulis;
}
function upOrang_(k) { return UP_H.orang.filter(function (o) { return o.k === k; })[0]; }
/** Melapor hasil, tetapi tidak pernah absen dan belum pernah digaji: salah ketik, atau orang baru yang belum dipilihkan jabatannya. */
function upAsing_(x) { return !!x && !x.gol && !x.jab && (x.catatan || []).indexOf("asing") !== -1; }
/** Belum punya jabatan, jadi upah hariannya belum menurut tangga; atau namanya belum pernah dikenal. */
function upTanpaJabatan_(x) { return !!x && (x.kel === "op" || x.kel === "kl" ? upAsing_(x) : !x.gol); }
function upJumlah_(d, f) { return d.reduce(function (t, o) { return t + (Number(f(o)) || 0); }, 0); }

/**
 * Tahap periode ini: lampau (hanya dibaca), muat, periksa, bayar, sebagian, selesai. "Semuanya sudah dibayar" baru boleh tertulis kalau hitungannya sudah datang dan tidak menyisakan siapa pun;
 * selama itu belum pasti (masih dihitung, gagal dibaca), ada yang ditahan, ada yang pembayarannya terputus, ada orang yang masuk kerja tetapi tidak dihitung, atau ada kepala line yang belum
 * dikenal di gaji, tahapnya sebagian: yang sudah dibayar disebut jumlahnya, yang belum disebut namanya.
 */
function upBatal_() { const r = upR_(); return r.jadi ? r.batal || [] : []; }   // slipnya dibatalkan, tanpa pengganti, dan hitungannya tidak bisa diulang: orangnya tidak ada di tabel
function upLuar_() { const r = upR_(); return (r.luar || []).filter(function (x) { return x[3]; }); }
function upTahap_() {
  const H = UP_H, r = upR_(), ada = H.orang.some(function (o) { return o.ada; }), belum = H.orang.some(function (o) { return o.tunggu; });
  if (!upResmi_()) return H.slip ? "lampau" : "muat"; if (belum) return "bayar"; if (H.jauh) return H.slip ? "lampau" : "muat";
  if (ada && (!H.hitung || !H.bayar || ["hitung", "bayar"].some(function (k) { return H.muat[k] || H.galat[k]; }) || upSlipBasi_() || H.orang.some(function (o) { return o.tahan; }))) return "sebagian";   // slip yang penulisannya putus hanya ada di data pembayaran
  if (ada && !(r.buat || r.ganti)) return (r.tolak || []).length || (r.tanpaBaris || []).length || (r.kepalaAsing || []).length || upLuar_().length || upBatal_().length ? "sebagian" : "selesai"; return H.hitung && H.slip ? "periksa" : "muat";
}
/** Cara bayar dan rekening satu orang: { cara, kirim, rek: { bank, ujung, atasNama } | null, idSlip, baru, ulang, bisa }. kirim = jumlah yang ditransfer kalau caranya Transfer sebagian, selain itu 0; ulang = jumlah itu terbawa dari gaji terakhirnya. Sebelum slipnya ada dipakai yang terakhir; cara bayarnya baru bisa diganti sesudah slipnya jadi. */
const UP_SEBAGIAN = "Transfer sebagian";
function upCara_(o) {
  const a = ((UP_H.bayar && UP_H.bayar.orang) || {})[o.k], d = o.draf, rek = a && a[1] ? { bank: a[1], ujung: a[2], atasNama: a[3] } : d && d.rekening ? d.rekening : null, lunas = o.ada && !o.belum ? o.slip[o.slip.length - 1] : null, N = { bank: "Transfer", sebagian: UP_SEBAGIAN, tunai: "Tunai", ditabung: "Ditabung" };
  return { kirim: d ? Number(d.kirim) || 0 : lunas && lunas.cara === "sebagian" ? lunas.release - lunas.titipan : 0, ulang: !!d && d.caraDasar === "lalu" && d.caraBayar === UP_SEBAGIAN, cara: d ? d.caraBayar || "" : lunas ? N[lunas.cara] || "" : a ? a[0] || "Transfer" : "", rek: rek, idSlip: d ? d.idSlip : a ? a[4] : lunas ? lunas.idSlip : "", baru: !!d && d.caraDasar === "baru", bisa: !!d && !o.tahan, lunas: lunas };
}
function upLewatBank_(c) { return c.cara === "Transfer" || c.cara === UP_SEBAGIAN; }
function upRekTeks_(r) { return upEsc_(r.bank) + ' <i class="up-rek">•••• ' + upEsc_(r.ujung) + '</i>'; }
function upCaraHtml_(o) {
  const c = upCara_(o); if (c.lunas) return '<span class="up-lunas">Dibayar ' + upEsc_(upTgl_(c.lunas.tanggalBayar)) + '</span> ' + (c.kirim ? 'transfer ' + upRp_(c.kirim) + ', sisanya ditabung' : upEsc_(c.cara.toLowerCase()));
  if (o.draf && o.draf.status === "ditolak") return '<span class="up-kurang">belum bisa dibayar</span>'; if (o.tahan) return '<span class="up-kurang">pembayarannya terputus</span>';
  if (!c.cara) return o.draf ? '<span class="up-kurang">cara bayar belum dipilih</span>' : '<i class="up-nol">–</i>';
  return !upLewatBank_(c) ? upEsc_(c.cara) : (c.rek ? upRekTeks_(c.rek) : '<span class="up-kurang">rekening belum diisi</span>') + (c.kirim ? '<small class="up-sebagian">' + upRp_(c.kirim) + ', sisanya ditabung</small>' : "");
}

/* ============================================================================
 * LAYAR. Kerangkanya dibuat sekali; tiap bagian digambar lagi hanya kalau isinya berubah (upIsi_), jadi letak gulir, lipatan, dan isian orang tidak hilang waktu data lain datang.
 * ========================================================================== */
const UP_URUT = [["nama", "Nama"], ["hadir", "Masuk", 1], ["capai", "Hasil", 1], ["gaji", "Gaji", 1], ["kasbon", "Kasbon", 1], ["terima", "Diterima", 1]];
const UP_ATUR = { jabatan: "Jabatan dan tangga", aturan: "Tarif dan aturan", rekening: "Rekening" };
function upRangka_(h) {
  if (document.getElementById("up-hal")) return;
  h.innerHTML = '<div id="up-hal"><div class="up-atas"><h1>Gaji</h1><div class="up-kanan"><div class="up-periode" id="up-periode"></div><button type="button" class="up-btn" id="up-atur-tombol" onclick="upBuka(UP_BUKA === &quot;gaji&quot; ? &quot;jabatan&quot; : &quot;gaji&quot;)"></button></div></div>' +
    '<ol class="up-jalan" id="up-jalan" aria-label="Tahap gajian"></ol><div id="up-kabar" role="status"></div>' +
    '<div id="up-gaji"><div id="up-angka"></div><div id="up-data"></div><div id="up-perlu"></div>' +
    '<div class="up-bar hidden" id="up-bar"><div class="up-pil" id="up-pil" role="group" aria-label="Saring menurut lokasi"></div><div class="up-saring"><select id="up-kelompok" aria-label="Kelompok"><option value="lokasi">Per lokasi</option><option value="divisi">Per divisi</option><option value="kerja">Per pekerjaan</option><option value="">Tanpa kelompok</option></select>' +
    '<select id="up-urut" aria-label="Urutan">' + UP_URUT.map(function (u) { return '<option value="' + u[0] + '">Urut ' + u[1].toLowerCase() + '</option>'; }).join("") + '</select><input type="search" id="up-cari" placeholder="Cari nama" aria-label="Cari nama" autocomplete="off"></div></div>' +
    '<div id="up-tabel"></div><div id="up-bayaran"></div><div id="up-rincian"></div></div><div id="up-atur" class="hidden"></div><div class="up-aksi hidden" id="up-aksi" role="group" aria-label="Langkah berikutnya"></div></div>';
  upPeriodePasang_(document.getElementById("up-periode"));
  const el = function (id) { return document.getElementById(id); };
  el("up-cari").addEventListener("input", function () { UP_TAMPIL.cari = this.value; upGambarDaftar_(); });
  el("up-kelompok").addEventListener("change", function () { UP_TAMPIL.kelompok = this.value; upGambarDaftar_(); const r = el("up-rekap"); if (r) r.href = upAlamatRekap_(); });
  el("up-urut").addEventListener("change", function () { upUrut(this.value, true); });
  el("up-pil").addEventListener("click", function (e) { const t = e.target.closest("[data-lok]"); if (t) { UP_TAMPIL.lok = t.dataset.lok; upGambarDaftar_(); } });
  el("up-tabel").addEventListener("click", function (e) { const u = e.target.closest("[data-urut]"), r = e.target.closest("tr[data-k]"); if (u) upUrut(u.dataset.urut); else if (r && !e.target.closest("a")) upLihat(r.dataset.k); });
}
function upIsi_(id, html) {
  const el = document.getElementById(id); if (!el || el.__isi === html) return false;
  const a = document.activeElement, f = a && a.id && el.contains(a) ? a.id : "", letak = f && typeof a.selectionStart === "number" ? a.selectionStart : null;
  el.__isi = html; el.innerHTML = html;
  if (f) { const b = document.getElementById(f); if (b) { b.focus({ preventScroll: true }); if (letak !== null) try { b.setSelectionRange(letak, letak); } catch (e) { /* jenis isian tanpa letak kursor */ } } }
  return true;
}
function upGambar_() {
  const hal = document.getElementById("up-hal"); if (!hal) return; const el = function (id) { return document.getElementById(id); };
  try {
    UP_H.orang = upSusunOrang_(UP_H); const T = upTahap_(), atur = UP_BUKA !== "gaji", tombol = el("up-atur-tombol");
    hal.dataset.tahap = T; hal.dataset.buka = UP_BUKA; upIsi_("up-periode", upPeriodeHtml_()); el("up-periode").classList.toggle("buka", !el("up-periode-kartu").classList.contains("hidden"));
    tombol.textContent = atur ? "Kembali ke gaji" : "Pengaturan gaji"; tombol.classList.toggle("hidden", !upResmi_());
    upIsi_("up-jalan", upJalan_(T)); el("up-jalan").classList.toggle("hidden", atur || T === "lampau"); upIsi_("up-kabar", upKabar_());
    el("up-gaji").classList.toggle("hidden", atur); el("up-atur").classList.toggle("hidden", !atur);
    upIsi_("up-angka", upAngka2_(T)); upIsi_("up-data", upData_(T)); upIsi_("up-perlu", upPerluHtml_(T)); upGambarDaftar_(); upIsi_("up-bayaran", upBayaran_(T)); upRincianPasang_();
    upIsi_("up-atur", atur ? upAtur_() : ""); if (atur) upAturPasang_();
    const aksi = atur ? "" : upAksi_(T); upIsi_("up-aksi", aksi); el("up-aksi").classList.toggle("hidden", !aksi);
    upLembarSegar_();
  } catch (e) {   // cacat di kode layar, bukan gangguan jaringan: disebut apa adanya supaya tidak dikira servernya mati
    if (typeof console !== "undefined") console.error(e);
    upIsi_("up-kabar", '<div class="up-kabar up-galat" id="up-cacat">Datanya sudah datang, tetapi layarnya gagal digambar: ' + upEsc_(e && e.message || e) + '. Tidak ada yang berubah di data. Muat ulang halamannya.</div>');
  }
}
/** Masuk beranimasi, sekali per data yang baru pertama kali datang (rjdMasuk_ di simpro-global.js). */
function upMasuk_() { const g = document.getElementById("up-gaji"); if (g && UP_BUKA === "gaji" && typeof rjdMasuk_ === "function") rjdMasuk_(g, { kartu: ".up-angka > div", blok: ".up-perlu, .up-beres, .up-bayar-daftar", baris: ".up-orang tbody tr" }); }
function upBuka(apa) {
  if (UP_ATUR[apa] && (!upResmi_() || UP_H.jauh)) upPilihPeriode(upPeriodeSelesai_());   // dari kotak Cari selagi periode lama terbuka: di sana tidak ada yang bisa diatur
  const ganti = apa !== UP_BUKA; UP_BUKA = UP_ATUR[apa] ? apa : "gaji"; if (ganti) { UP_H.pesan = null; upRekBersih_(); }
  upGambar_(); if (ganti && typeof window.scrollTo === "function") window.scrollTo(0, 0);
}
/** Pindah ke halaman lain lewat daftar tujuan kotak Cari, jadi langkah pembukanya sama. */
function upKe(id) { const t = typeof rjdCariAmbil_ === "function" && rjdCariAmbil_(id); if (t) rjdCariKe_(t); }

// ---------------------------------------------------------------- tahap, kabar, angka
function upJalan_(T) {
  const r = upR_(), siap = !!r.sidik && !(r.halangan || []).length && !!(r.buat || r.ganti), i = T === "selesai" ? 3 : T === "bayar" || (T === "sebagian" && !(r.tolak || []).length) ? 2 : T === "periksa" && siap ? 1 : 0;
  return ["Periksa data", "Buat slip", "Bayar"].map(function (t, n) { return '<li class="' + (n < i ? "sudah" : n === i ? "kini" : "") + '"' + (n === i ? ' aria-current="step"' : "") + '>' + t + '</li>'; }).join("");
}
function upKabar_() {
  const P = UP_H.pesan, G = UP_H.galat, N = { hitung: "Hitungan gajinya belum terbaca", slip: "Daftar slipnya belum terbaca", bayar: "Data pembayarannya belum terbaca" }; let h = "";
  if (P) h += '<div class="up-kabar' + (P.galat ? " up-galat" : " up-ok") + '" id="up-pesan">' + upEsc_(P.teks) + '</div>';
  Object.keys(N).forEach(function (k) { if (G[k]) h += '<div class="up-kabar up-galat" data-galat="' + k + '"><span><b>' + N[k] + '.</b> ' + upEsc_(G[k]) + '</span>' + upTombol_("Coba lagi", k === "hitung" ? "upMuat_([&quot;hitung&quot;])" : "upMuat_(upResmi_() ? UP_SLIP : [&quot;slip&quot;])", "up-kecil") + '</div>'; });
  return h;
}
/** Orang yang mestinya digaji tetapi belum punya slip. Yang gajinya nol dan tidak ditahan memang tidak perlu slip. */
function upTanpaSlip_() { const t = {}; (upR_().tolak || []).forEach(function (x) { t[x[0]] = true; }); return UP_H.orang.filter(function (o) { return !o.ada && (o.gaji > 0 || t[o.nama]); }); }
/**
 * Tiga angka di atas. Yang paling besar selalu uang yang masih harus keluar, atau yang sudah keluar kalau tidak ada lagi yang bisa dibayar. Yang harus keluar sesudah sebagian dibayar = slip yang
 * belum dibayar, atau slip yang akan dibuat (kekurangan, orang yang menyusul); bukan seluruh gajinya. Selama daftar slipnya belum terbaca angkanya tidak ditulis: yang sudah ditransfer bisa
 * terbaca harus dibayar. Yang kasbonnya melebihi gajinya tidak mengurangi uang orang lain.
 */
function upAngka2_(T) {
  const O = UP_H.orang, D = UP_H.hitung, L = D && D.lalu && D.lalu.orang ? D.lalu : null; if (!O.length) return "";
  const basi = upSlipBasi_(), gaji = upJumlah_(O, function (o) { return o.gaji; }), kb = upJumlah_(O, function (o) { return o.kasbon; }), terima = upJumlah_(O, function (o) { return o.ada ? o.terima : Math.max(0, o.terima); }), dibayar = upJumlah_(O, function (o) { return o.dibayar; }), lunas = T === "selesai" || T === "lampau" || T === "sebagian", r = upR_(), sisa = lunas ? dibayar : T === "bayar" ? upJumlah_(O, function (o) { return o.sisa; }) : dibayar ? Number(r.netto) || 0 : terima, tanpa = (O.some(function (o) { return o.ada; }) ? upTanpaSlip_().length : 0) + upBatal_().length, berkasbon = O.filter(function (o) { return o.kasbon > 0; }).length;
  const kotak = function (id, judul, angka, sub) { return '<div' + (id === "inti" ? ' class="inti"' : "") + ' data-angka="' + id + '"><span>' + judul + '</span><b>' + (angka === null ? "–" : upRp_(angka)) + '</b><small>' + sub + '</small></div>'; }, lalu = L ? "bulan lalu " + upRp_(L.netto) : "";
  return '<div class="up-angka up-kotak">' + kotak("gaji", "Gaji", gaji, upAngka_(O.length) + " orang" + (tanpa ? ", " + upAngka_(tanpa) + " belum punya slip" : "")) + kotak("kasbon", "Potongan kasbon", kb, berkasbon ? upAngka_(berkasbon) + " orang" : "tidak ada") +
    kotak("inti", lunas ? "Sudah dibayar" : D && D.berjalan ? "Perkiraan sampai " + upTgl_(D.dihitungSampai) : "Yang harus dibayar", basi ? null : sisa, basi ? (UP_H.galat.slip ? "daftar slipnya belum terbaca" : "daftar slipnya sedang dibaca") : !lunas && dibayar > 1 ? "sudah dibayar " + upRp_(dibayar) : lalu) + '</div>';
}
/** Dari mana angkanya, dan tombol mengambilnya lagi. */
function upData_(T) {
  const H = UP_H, D = H.hitung, O = H.orang, teks = function (t, id) { return '<p class="up-data"' + (id ? ' id="' + id + '"' : "") + '>' + t + '</p>'; };
  const muat = function (t, id) { return '<div class="rjd-muat up-muat" id="' + id + '"><span class="rjd-muat-teks">' + t + '</span><span class="rjd-muat-jahit"></span></div>'; };
  if (!upResmi_()) return H.muat.slip ? muat("Mengambil slip...", "up-memuat") : H.slip ? (O.length ? teks("Periode ini dibayar menurut hitungan lama. Yang tampil slip yang sudah dibayar.") : '<div class="up-kosong up-kotak" id="up-kosong">Belum ada slip gaji yang dibayar untuk ' + upEsc_(upPeriodeNama_(H.per)) + '.</div>') : "";
  if (H.jauh) return O.length ? teks("Periode ini sudah terlalu lama untuk dihitung ulang. Yang tampil slipnya.", "up-jauh") : '<div class="up-kosong up-kotak" id="up-kosong">Belum ada slip gaji untuk ' + upEsc_(upPeriodeNama_(H.per)) + ', dan periodenya sudah terlalu lama untuk dihitung.</div>';
  if (H.muat.hitung) return O.length ? teks('<i class="up-spinner"></i>' + (D ? "Menghitung ulang. Angka di layar masih dari hitungan sebelumnya." : "Slipnya sudah tampil. Hitungannya sedang dicocokkan, bisa sampai dua menit."), "up-menghitung") : muat("Menghitung gaji dari absensi dan laporan harian. Bisa sampai dua menit.", "up-memuat");
  if (!D) return H.muat.slip && !O.length ? muat("Mengambil slip...", "up-memuat") : ""; if (D.kosong && !O.length) return '<div class="up-kosong up-kotak" id="up-kosong">' + upEsc_(D.kosong) + ' ' + upTombol_("Hitung ulang", "upHitungUlang()", "up-kecil", "up-ulang") + '</div>';
  const I = D.info || {}; return teks([D.dihitung ? "Diambil " + upPukul_(D.dihitung) : "", I.absensiSampai ? "absensi sampai " + upTgl_(I.absensiSampai) : "", I.laporanSampai ? "laporan harian sampai " + upTgl_(I.laporanSampai) : ""].filter(Boolean).map(upEsc_).join(", ") + '. ' + upTombol_("Hitung ulang", "upHitungUlang()", "up-taut", "up-ulang", upSibuk_()));
}

// ---------------------------------------------------------------- yang perlu dibereskan
/**
 * Tiap butir: [kunci, judul, keterangan, tombol]. Urutannya dari yang menghentikan pembayaran sampai yang hanya perlu diketahui. Yang hilang datanya tidak tampil, jadi kotaknya habis sendiri.
 * Sesudah semua dibayar yang tersisa hanya pembayaran yang putus di tengah: membetulkan absen saat itu tidak lagi mengubah apa pun. Orang yang masuk kerja tetapi tidak dihitung tetap disebut.
 */
function upPerlu_(T) {
  const H = UP_H, D = H.hitung, B = H.bayar, r = upR_(), O = H.orang, n = upAngka_, a = [], sibuk = upSibuk_(), nama = function (d) { return d.map(function (x) { return x.nama; }); }, tambah = function (k, judul, ket, tombol) { a.push([k, judul, ket, tombol || ""]); };
  const S = ((B && B.slip) || []).filter(function (s) { return !s.lama; }), putus = S.filter(function (s) { return s.status === "ditahan"; });
  if (putus.length) tambah("putus", "Pembayaran " + n(putus.length) + " orang terputus di tengah", "Uangnya sudah tercatat di Kas, tetapi slipnya belum bertanda dibayar: " + upNama_(nama(putus)), upTombol_("Tuntaskan", "upTuntaskan()", "up-kecil", "up-tuntaskan", sibuk));
  if (T === "selesai" || T === "lampau" || T === "muat") return a;
  const lunas = {}; O.forEach(function (o) { if (o.ada && !o.belum) lunas[o.k] = true; });   // sesudah sebagian dibayar, yang kurang dari orang yang sudah lunas tidak disebut lagi
  const buat = Number(r.buat) || 0, ganti = Number(r.ganti) || 0, baris = ((D && D.baris) || []).filter(function (x) { return T !== "sebagian" || !lunas[upK_(x)]; }), akan = T === "periksa" || buat || ganti, batal = upBatal_(), master = upTombol_("Buka Data Master", "upKe(&quot;hal-master&quot;)", "up-kecil"), jabatan = upTombol_("Pilih jabatan", "upBuka(&quot;jabatan&quot;)", "up-kecil");
  if (batal.length) tambah("batal", n(batal.length) + " orang belum dibayar, slipnya dibatalkan", upNama_(batal.map(function (x) { return x[0] + " " + upRp_(x[1]); }), 8) + ". Slip barunya belum bisa dibuat, karena baris periode ini tidak ada lagi di lembar gaji HCM", "");
  // sesudah slipnya jadi ini hanya keterangan: tidak mengunci pembayaran, tetapi yang membayar perlu tahu angkanya masih bisa berubah
  if (!r.jadi) (r.halangan || []).forEach(function (t) {
    if (D.berjalan && /belum selesai/.test(t)) return; const hadir = /Kehadiran/.test(t), kasbon = /Kasbon/.test(t), setoran = /etoran subkon/.test(t), terima = /belum diterima Finishing/.test(t), betul = /Style-nya kosong|datanya belum benar/.test(t), tarif = /^Tarif subkon/.test(t);   // periode berjalan disebut di bilah bawah
    tambah("halangan", hadir ? "Kehadiran belum beres" : kasbon ? "Potongan kasbon belum bisa dihitung" : setoran ? "Hasil subkon belum lengkap" : tarif ? "Tarif subkon belum lengkap" : akan ? "Slipnya belum bisa dibuat" : "Hitungannya belum bisa dicocokkan", t, hadir ? upTombol_("Buka Kehadiran", "upKe(&quot;laporan-kehadiran&quot;)", "up-kecil") : kasbon ? upTombol_("Buka Kasbon", "upKe(&quot;kas-kasbon-buku&quot;)", "up-kecil") : terima ? upTombol_("Buka Terima Setoran", "upKe(&quot;produksi-finishing-konfset&quot;)", "up-kecil") : betul ? upTombol_("Buka Setoran", "upKe(&quot;produksi-riw-setoran&quot;)", "up-kecil") : setoran && !/besok pagi/.test(t) ? upTombol_("Buka Laporan Harian", "upKe(&quot;hal-laporan-harian&quot;)", "up-kecil") : tarif ? upTombol_("Buka Nota Subkon", "upKe(&quot;hal-nota-subkon&quot;)", "up-kecil") : upTombol_("Hitung ulang", "upHitungUlang()", "up-kecil", "", sibuk));
  });
  if (!r.jadi) {
    const asing = baris.filter(upAsing_), tanpa = baris.filter(function (x) { return upTanpaJabatan_(x) && !upAsing_(x); }), dikenal = {}; asing.concat(tanpa).forEach(function (x) { dikenal[x.nama] = true; }); O.forEach(function (o) { if (o.tahan) dikenal[o.nama] = true; });   // yang terputus sudah disebut paling atas
    if (asing.length) tambah("asing", n(asing.length) + " nama belum dikenal", upNama_(nama(asing)) + ". Melapor hasil, tetapi tidak pernah absen. Orang baru: pilih jabatannya. Salah ketik: satukan namanya di Data Master", jabatan);
    if (tanpa.length) tambah("jabatan", n(tanpa.length) + " orang belum punya jabatan", upNama_(nama(tanpa)) + ". Upah hariannya ditentukan jabatan dan tangganya", jabatan);
    // periodenya masih berjalan: gaji beberapa hari pertama wajar lebih kecil dari cicilannya, dan yang belum tercatat bisa saja belum masuk. Keduanya baru berarti sesudah periodenya selesai
    const sebab = {}; (r.tolak || []).forEach(function (x) { if (!dikenal[x[0]] && !(D.berjalan && /melebihi yang akan dibayar/.test(x[1]))) (sebab[x[1]] = sebab[x[1]] || []).push(x[0]); });
    Object.keys(sebab).forEach(function (t) { tambah("tolak", upNama_(sebab[t]) + " belum bisa dibuatkan slip", t, ""); });
    const kepala = r.kepalaAsing || [], turun = baris.filter(function (x) { return x.bukanKepala; }), hilang = r.hilang || [], kosong = r.feeKosong || [];
    if (kepala.length) tambah("kepala", "Fee kepala line " + upNama_(kepala.map(function (x) { return x[0]; })) + " belum dihitung", "Kepala line-nya di Data Master " + upNama_(kepala.map(function (x) { return x[1]; })) + ", tetapi namanya belum pernah digaji. Orang baru: pilih jabatannya. Beda ejaan: samakan di Data Master", jabatan);
    if (kosong.length) tambah("feekosong", "Fee kepala line " + upNama_(kosong.map(function (x) { return x[0]; })) + " tidak dibayar ke siapa pun", kosong.map(function (x) { return x[3] ? x[1] + " ditunjuk memegang line itu sesudah gajinya dibayar sebagai operator. Kalau periode ini kepala line-nya orang lain, pilih jabatan Kepala line untuk orang itu" : x[2] ? x[1] + " memegang lebih dari satu line, dan fee-nya hanya dihitung dari " + x[2] : x[1] + " memegang line itu di Data Master, tetapi jabatannya Operator jahit"; }).join(". ") + ". Kalau keliru, ganti jabatannya atau kepala line-nya di Data Master", jabatan);
    if (turun.length) tambah("turun", upNama_(nama(turun)) + " tidak lagi dihitung sebagai kepala line", turun.map(function (x) { return "Line " + x.lokasi + " sekarang dipegang " + x.bukanKepala; }).join(", ") + ", jadi fee-nya ke sana. Kalau keliru, betulkan kepala line-nya di Data Master", master);
    if (hilang.length && T !== "sebagian" && !D.berjalan) tambah("hilang", n(hilang.length) + " orang digaji bulan lalu, tetapi bulan ini tidak tercatat", upNama_(hilang, 8) + ". Tidak ada absen maupun laporannya. Kalau masih bekerja, lengkapi absennya", upTombol_("Buka Kehadiran", "upKe(&quot;laporan-kehadiran&quot;)", "up-kecil"));
    const diluar = upLuar_(), lapor = baris.filter(function (x) { return x.laporSubkon; }), pimpin = baris.filter(function (x) { return x.laporDi; }), di = function (d, k) { return upNama_(d.map(function (x) { return x.nama + " (" + x[k] + ")"; })); };
    if ((r.tanpaBaris || []).length) tambah("tanpabaris", n(r.tanpaBaris.length) + " orang masuk kerja tetapi tidak ada di lembar gaji HCM", upNama_(r.tanpaBaris, 8) + ". Gajinya tidak dihitung. Kalau memang digaji, isi barisnya di HCM; kalau hanya beda ejaan, satukan di Data Master", master);
    if (diluar.length) tambah("luar", n(diluar.length) + " orang tidak dihitung karena tempatnya subkon", upNama_(diluar.map(function (x) { return x[0] + " (" + x[1] + ")"; }), 8) + ". Kalau orang RJD, betulkan lokasi absennya", "");
    if (lapor.length) tambah("subkon", upNama_(nama(lapor)) + " melapor di tempat subkon", di(lapor, "laporSubkon") + ". Hasilnya dibayar dari sini; pastikan tidak dibayar lagi di nota subkonnya", "");
    if (pimpin.length) tambah("pimpin", upNama_(nama(pimpin)) + " melapor di line lain", di(pimpin, "laporDi") + ". Fee-nya tetap dari line-nya sendiri. Kalau line-nya memang pindah, ganti kepala line-nya di Data Master", master);
    const absen = baris.filter(function (x) { return x.periksa; }), hari = absen.reduce(function (t, x) { return t + x.periksa.length; }, 0);
    if (hari) tambah("absen", n(hari) + " hari absen belum jelas", upNama_(nama(absen)) + ". Selama belum dibetulkan, harinya dihitung penuh", upTombol_("Lihat", "upLihat(&quot;#absen&quot;)", "up-kecil"));
    const lepas = (D && D.sesuai && D.sesuai.hilang) || []; if (lepas.length) tambah("sesuai", "Penyesuaian " + upNama_(lepas) + " tidak dipakai", "Orangnya tidak ada di gaji periode ini. Kalau ejaan namanya berganti, samakan dulu di Ejaan nama", master);
    // hasil periode sebelumnya yang berubah sesudah slipnya dibuat (gmBerubahLalu_): yang bertambah belum dibayar, yang berkurang mungkin dipindah ke periode ini dan dibayar dua kali. Semua namanya disebut
    const lalu = r.berubahLalu || [], jam = function (x) { const m = Math.round(Math.abs(x[1])); return x[0] + " " + (m < 60 ? n(m) + " menit" : n(m / 60, 1) + " jam"); }, susul = lalu.filter(function (x) { return x[1] > 0 && !x[2]; }), polos = lalu.filter(function (x) { return x[2]; }), kurang = lalu.filter(function (x) { return x[1] < 0; }), perLalu = ((D && D.lalu) || {}).periode || "", bulan = perLalu ? upPeriodeNama_(perLalu) : "bulan lalu";   // D kosong = periodenya terlalu lama untuk dihitung, slipnya tetap tampil dan bisa dibayar
    const bukaLalu = perLalu ? upTombol_("Buka " + upEsc_(bulan), "upPilihPeriode(&quot;" + upEsc_(perLalu) + "&quot;)", "up-kecil", "", sibuk) : "";
    if (susul.length) tambah("susul", "Hasil " + bulan + " bertambah sesudah slipnya dibuat", upNama_(susul.map(jam), susul.length) + ". Laporannya bertambah atau waktu prosesnya diganti, dan selisihnya belum dibayar. Buka " + bulan + ", lalu perbarui slipnya", bukaLalu);
    if (polos.length) tambah("tanpaslip", n(polos.length) + " orang melapor hasil di " + bulan + " tetapi belum digaji", upNama_(polos.map(jam), polos.length) + ". Buka " + bulan + ", lalu buat slipnya", bukaLalu);
    if (kurang.length) tambah("pindah", "Hasil " + bulan + " berkurang sesudah slipnya dibuat", upNama_(kurang.map(jam), kurang.length) + ". Kalau laporannya dipindah ke periode ini, hasil yang sama dibayar dua kali. Kalau hanya waktu prosesnya yang diganti, tidak apa-apa", upTombol_("Buka Laporan Harian", "upKe(&quot;laporan-daily&quot;)", "up-kecil"));
    const L = H.lapor && H.lapor.data ? upLapor_(H.lapor.data) : null;
    if (L && L.proses) tambah("lapor", n(L.proses) + " proses belum dilaporkan", L.line.map(function (l) { return l.nama; }).slice(0, 4).join(", ") + (L.rp ? ". Kira-kira " + upRp_(L.rp) + " upah jahit yang belum terhitung" : ""), upTombol_("Lihat", "upLihat(&quot;#lapor&quot;)", "up-kecil"));
    const waktu = baris.filter(function (x) { return x.tanpaWaktu; }); if (waktu.length) tambah("waktu", "Sebagian hasil belum punya waktu proses", upNama_(nama(waktu)) + ". Hasil itu belum menjadi upah", upTombol_("Buka Pecah Proses", "upKe(&quot;pecah-ukur&quot;)", "up-kecil"));
  }
  if (T === "bayar" && (buat || ganti) && !H.muat.hitung && !H.galat.hitung) {   // selama hitungannya belum datang, angkanya masih dari sebelum slipnya ditulis
    const kata = [r.berubah ? n(r.berubah) + " orang angkanya berubah sesudah slipnya dibuat" : "", r.aturan ? n(r.aturan) + " slip masih memakai aturan lama, jumlahnya sama" : "", r.catat ? n(r.catat) + " slip dibuat sebelum data terakhirnya masuk, jumlahnya sama" : "", r.baru ? n(r.baru) + " orang belum punya slip" : "", r.kurang ? n(r.kurang) + " orang yang sudah dibayar masih kurang" : "", (r.yatim || []).length ? upNama_(r.yatim) + " tidak ada lagi di hitungan" : "", (r.hcm || {}).draf ? n(r.hcm.draf) + " slip lama menurut hitungan HCM masih menggantung" : ""].filter(Boolean);
    tambah("perbarui", "Slipnya perlu diperbarui", (kata.join(", ") || n(ganti) + " slip akan diganti") + ". " + (H.bayar && H.bayar.bukuTutup ? "Bukunya sudah ditutup, jadi slipnya tidak bisa diperbarui lagi" : "Yang sudah dibayar tidak berubah"), H.bayar && H.bayar.bukuTutup ? "" : upTombol_("Perbarui slip", "upBuatSlip()", "up-kecil", "up-perbarui", sibuk || !r.sidik || !!(r.halangan || []).length));
  }
  if (!ganti || (B && B.bukuTutup)) S.filter(function (s) { return s.status === "ditolak"; }).forEach(function (s) { tambah("ditolak", s.nama + " belum bisa dibayar", upSebab_(s).slice(0, -1), upTombol_("Lihat", "upLihat(&quot;" + upEsc_(upK_(s)) + "&quot;)", "up-kecil")); });
  const tanpaRek = !H.slip ? [] : O.filter(function (o) { const c = upCara_(o); return !c.lunas && !o.tahan && upLewatBank_(c) && !c.rek; }), baru = T === "bayar" ? O.filter(function (o) { return upCara_(o).baru; }) : [], ulang = T === "bayar" ? O.filter(function (o) { return upCara_(o).ulang; }) : [];
  if (B && B.rekeningGalat) tambah("rekgalat", "Daftar rekening belum terbaca", B.rekeningGalat, "");
  else if (B && tanpaRek.length) tambah("rekening", n(tanpaRek.length) + " orang belum punya rekening", upNama_(nama(tanpaRek)) + ". Mereka tidak ikut di berkas payroll BCA", upTombol_("Isi rekening", "upBuka(&quot;rekening&quot;)", "up-kecil"));
  if (baru.length) tambah("cara", n(baru.length) + " orang baru pertama kali dibayar dari sini, dianggap transfer", upNama_(nama(baru), 8) + ". Yang tunai, ditabung, atau ditransfer sebagian: ketuk namanya, lalu ganti", upTombol_("Benar, semuanya transfer", "upCaraYakin(&quot;baru&quot;)", "up-kecil", "up-yakin", sibuk));
  if (ulang.length) tambah("ulang", n(ulang.length) + " orang ditransfer sebagian, sama seperti gaji terakhirnya", upNama_(ulang.map(function (o) { return o.nama + " " + upRp_(upCara_(o).kirim); }), 8) + ". Sisanya ditabung. Jumlahnya lain bulan ini: ketuk namanya, lalu ganti", upTombol_("Benar, jumlahnya sama", "upCaraYakin(&quot;ulang&quot;)", "up-kecil", "up-yakin-ulang", sibuk));
  return a;
}
function upPerluHtml_(T) {
  const a = upPerlu_(T), D = UP_H.hitung; if (!a.length) return D && !D.kosong && (T === "periksa" || T === "bayar") && !UP_H.muat.hitung && !UP_H.galat.hitung && !D.berjalan ? '<div class="up-beres" id="up-beres">Semua data periode ini sudah lengkap.</div>' : "";
  return '<section class="up-perlu up-kotak" aria-label="Yang perlu dibereskan"><h2>' + (T === "selesai" || T === "sebagian" || T === "lampau" ? "Ada yang belum tuntas" : "Bereskan dulu, supaya gajinya benar") + '</h2>' + a.map(function (x) { return '<div data-perlu="' + x[0] + '"><span><b>' + upEsc_(x[1]) + '</b><small>' + upEsc_(String(x[2]).replace(/\.$/, "")) + '.</small></span>' + x[3] + '</div>'; }).join("") + '</section>';
}
/** Setoran line yang belum masuk laporan harian (kurang-lapor.js). Diambil sekali per periode, sesudah hitungannya datang; gagal = tidak disebut, karena hanya pelengkap. */
function upLaporMuat_() {
  const H = UP_H; if (H.lapor || !upResmi_() || !H.hitung || upTahap_() === "selesai" || upR_().jadi) return; H.lapor = {};
  upKirimServer_("getKurangLapor", { periode: H.per }).then(function (d) { if (UP_H !== H) return; H.lapor = { data: d }; upGambar_(); }, function () { /* lihat kepala fungsinya */ });
}
function upLapor_(d) {
  const t = Number(d.tarif) || 0, j = { proses: 0, line: [], rp: 0 };
  (d.line || []).forEach(function (l) { const n = (l.barang || []).reduce(function (s, b) { return s + b.pr.length; }, 0); if (!n) return; const rp = Math.round((Number(l.detik) || 0) * t / 1000) * 1000; j.proses += n; j.rp += rp; j.line.push({ nama: l.n, proses: n, pcs: Number(l.kurang) || 0, rp: rp }); });
  return j;
}

// ---------------------------------------------------------------- daftar orang
function upUrut(k, pilih) { if (!pilih && UP_TAMPIL.k === k) UP_TAMPIL.a = -UP_TAMPIL.a; else { UP_TAMPIL.k = k; UP_TAMPIL.a = k === "nama" ? 1 : -1; } upGambarDaftar_(); }   // angka: yang terbesar dulu
function upGambarDaftar_() {
  const O = UP_H.orang, t = UP_TAMPIL, L = {}; O.forEach(function (o) { const l = o.lokasi || "Belum diketahui"; L[l] = (L[l] || 0) + 1; }); if (t.lok && !L[t.lok]) t.lok = "";
  document.getElementById("up-bar").classList.toggle("hidden", !O.length); document.getElementById("up-kelompok").value = t.kelompok; document.getElementById("up-urut").value = t.k; if (document.getElementById("up-cari").value !== t.cari) document.getElementById("up-cari").value = t.cari;
  const daftar = Object.keys(L).sort(function (a, b) { return a.localeCompare(b, "id"); });
  upIsi_("up-pil", daftar.length < 2 ? "" : [["", "Semua", O.length]].concat(daftar.map(function (l) { return [l, l, L[l]]; })).map(function (x) { return '<button type="button" data-lok="' + upEsc_(x[0]) + '" aria-pressed="' + (t.lok === x[0]) + '">' + upEsc_(x[1]) + ' <span>' + upAngka_(x[2]) + '</span></button>'; }).join(""));
  upIsi_("up-tabel", O.length ? upTabel_() : "");
}
function upSesuaiTeks_(o) { const n = ((o.hitungan && o.hitungan.sesuai) || []).reduce(function (t, s) { return t + s[1]; }, 0); return n ? (n > 0 ? "ditambah " : "dikurangi ") + upRp_(Math.abs(n)) : ""; }
function upTabel_() {
  const t = UP_TAMPIL, cari = t.cari.trim().toLowerCase(), nilai = function (o) { const v = t.k === "nama" ? null : o[t.k]; return v === null || v === undefined ? -1 : Number(v); };
  const d = UP_H.orang.filter(function (o) { return (!t.lok || (o.lokasi || "Belum diketahui") === t.lok) && (!cari || o.nama.toLowerCase().indexOf(cari) !== -1); }).sort(function (a, b) { const n = a.nama.localeCompare(b.nama, "id", { sensitivity: "base" }); return t.k === "nama" ? n * t.a : (nilai(a) - nilai(b)) * t.a || n; });
  if (!d.length) return '<div class="up-kosong up-kotak" id="up-tanpa">Tidak ada nama yang cocok.</div>';
  const grup = {}; d.forEach(function (o) { const g = t.kelompok ? o[t.kelompok] || "Belum diketahui" : ""; (grup[g] = grup[g] || []).push(o); });
  const urut = t.kelompok === "divisi" ? Object.keys(UP_DIVISI) : [], letak = function (g) { const i = urut.indexOf(g); return i === -1 ? urut.length : i; };
  const jml = function (a, k) { return upJumlah_(a, function (o) { return o[k]; }); }, sel = function (k, isi) { return '<td class="num" data-sel="' + k + '">' + isi + '</td>'; }, kosong = '<i class="up-nol">–</i>';
  const jumlah = function (kelas, judul, a) { const kb = jml(a, "kasbon"); return '<tr class="' + kelas + '"><td colspan="3">' + upEsc_(judul) + ' <span>' + upAngka_(a.length) + ' orang</span></td>' + sel("gaji", upRp_(jml(a, "gaji"))) + sel("kasbon", kb ? "-" + upRp_(kb) : kosong) + sel("terima", upRp_(jml(a, "terima"))) + '<td></td></tr>'; };
  const baris = function (o) {
    const x = o.x, tanda = [x && upTanpaJabatan_(x) && !upR_().jadi ? "belum ada jabatan" : "", x && x.periksa && (!o.ada || o.belum) && !upR_().jadi ? upAngka_(x.periksa.length) + " absen belum jelas" : "", { ubah: "slip perlu diperbarui", lebih: "sudah menerima lebih", kurang: "masih ada kekurangan" }[o.beda]].filter(Boolean);
    return '<tr data-k="' + upEsc_(o.k) + '"' + (o.ada && !o.belum ? ' class="lunas"' : "") + '><td data-sel="nama"><button type="button" class="up-nama">' + upEsc_(o.nama) + '</button><small>' + upEsc_([o.kerja, t.kelompok === "lokasi" ? "" : o.lokasi, upSesuaiTeks_(o)].filter(Boolean).join(", ")) + '</small>' + tanda.map(function (c) { return '<em>' + c + '</em>'; }).join("") + '</td>' +
      sel("hadir", o.hadir === undefined ? kosong : upBawa_(o) ? "Bawa pulang" : upAngka_(o.hadir) + " hari") + sel("capai", o.capai === null ? kosong : upPersen_(o.capai, 0)) + sel("gaji", upRp_(o.gaji)) + sel("kasbon", o.kasbon ? "-" + upRp_(o.kasbon) : kosong) + sel("terima", '<b>' + upRp_(o.terima) + '</b>') + '<td data-sel="lewat">' + (upResmi_() && (!UP_H.bayar || !UP_H.slip) && !(o.ada && !o.belum) ? "" : upCaraHtml_(o)) + '</td></tr>';
  };
  return '<div class="up-kotak up-orang"><table><thead><tr>' + UP_URUT.map(function (u) { const ya = t.k === u[0]; return '<th' + (u[2] ? ' class="num"' : "") + ' aria-sort="' + (ya ? (t.a > 0 ? "ascending" : "descending") : "none") + '"><button type="button" data-urut="' + u[0] + '">' + u[1] + '</button></th>'; }).join("") + '<th>Dibayar lewat</th></tr></thead><tbody>' +
    Object.keys(grup).sort(function (a, b) { return letak(a) - letak(b) || a.localeCompare(b, "id"); }).map(function (g) { return (t.kelompok ? jumlah("kel", g, grup[g]) : "") + grup[g].map(baris).join(""); }).join("") + '</tbody><tfoot>' + jumlah("total", t.lok || cari ? "Jumlah yang tampil" : "Jumlah", d) + '</tfoot></table></div>';
}

// ---------------------------------------------------------------- pembayaran periode ini
function upBayaran_(T) {
  const B = UP_H.bayar, d = ((B && B.gajian) || []).filter(function (g) { return g.dibayar; }), sibuk = upSibuk_(), r = upR_(), draf = T === "bayar" && UP_H.orang.some(function (o) { return o.draf && !o.tahan; }); let h = "";
  const akun = function (k) { const a = ((B && B.akun) || []).filter(function (x) { return x.kode === k; })[0]; return a ? a.nama || k : k; };
  if (d.length) h = '<section class="up-bayar-daftar up-kotak" aria-label="Pembayaran periode ini"><h2>Pembayaran periode ini</h2>' + d.map(function (g) {
    const id = upJs_(g.idGajian); return '<div data-gajian="' + upEsc_(g.idGajian) + '"><span><b>' + upEsc_(upTgl_(g.tanggal, true)) + '</b><small>' + upAngka_(g.dibayar) + ' orang dari ' + upEsc_(akun(g.akun)) + (g.titipan ? ', termasuk ' + upRp_(g.titipan) + ' yang ditabung' : '') + '</small></span><span class="num">' + upRp_(g.release - g.titipan) + '</span><span class="up-tombol">' + upTaut_("Cetak slip", upAlamatSlip_("", g.idGajian), "up-kecil") + (g.skema ? upTombol_("Batalkan", "upBatalBayar('" + id + "')", "up-kecil up-bahaya", "", sibuk) : "") + '</span></div>';
  }).join("") + '</section>';
  if (draf && r.ada && r.ada.draf) h += '<p class="up-data">Slip yang belum dibayar bisa dibatalkan dan dibuat lagi kapan saja. ' + upTombol_("Batalkan slip yang belum dibayar", "upBatalSlip()", "up-taut up-bahaya", "up-batal-slip", sibuk) + '</p>';
  return h;
}

// ---------------------------------------------------------------- rincian periode: gaji terhadap omset, per line, tepat waktu
function upRincianPasang_() {
  const el = document.getElementById("up-rincian"), lama = el.querySelector("details"), buka = lama && lama.open; if (upIsi_("up-rincian", upRincian_()) && buka) { const d = el.querySelector("details"); if (d) d.open = true; }
}
function upTabelKecil_(id, judul, kepala, baris, kaki) {
  if (!baris.length) return ""; return '<section class="up-tk"><h3>' + judul + '</h3><div class="up-gulir"><table class="up-kecil-tabel" id="' + id + '"><thead><tr>' + kepala.map(function (k, i) { return '<th' + (i ? ' class="num"' : "") + '>' + k + '</th>'; }).join("") + '</tr></thead><tbody>' + baris.map(function (b) { return '<tr>' + b.map(function (s, i) { return '<td' + (i ? ' class="num"' : "") + '>' + s + '</td>'; }).join("") + '</tr>'; }).join("") + '</tbody>' +
    (kaki ? '<tfoot><tr>' + kaki.map(function (s, i) { return '<td' + (i ? ' class="num"' : "") + '>' + s + '</td>'; }).join("") + '</tr></tfoot>' : "") + '</table></div></section>';
}
function upRincian_() {
  const D = UP_H.hitung, r = upR_(); if (!D || D.kosong || !D.ringkas || r.jadi) return ""; const R = D.ringkas, n = upAngka_, rp = upRp_, A = D.aturan, om = function (v) { return R.omset > 0 ? upPersen_(v / R.omset * 100) : "–"; }, orang = function (v, k) { return v ? rp(v) + '<small>' + n(k) + ' orang</small>' : ""; };
  const isi = [["Upah jahit", rp(R.hasil)], ["Upah harian", rp(R.harian + R.lain)], ["Fee kepala line", rp(R.fee)], ["Jaminan", orang(R.jaminan, R.dijamin)], ["Tambahan sampai upah dasar", orang(R.lantai, R.dilantai)], ["Tunjangan penyesuaian", orang(R.jaga, R.dijaga)], ["Potongan terlambat dan pulang cepat", R.potong ? "-" + orang(R.potong, R.dipotong) : ""], ["Bagian omset", R.bagian ? rp(R.bagian) : ""], ["Uang tepat waktu", orang(R.tepat, R.tepatOrang)], ["Lembur", R.lembur ? rp(R.lembur) : ""], ["Cuti", R.cuti ? rp(R.cuti) : ""], ["Bonus bersama", R.bonus ? rp(R.bonus) + '<small>' + upPersen_(R.bonusPersen, 2) + ' untuk semua</small>' : ""], ["Penyesuaian per orang", orang(R.sesuai, R.disesuaikan)]].filter(function (x) { return x[1] && x[1] !== "Rp 0"; });
  const sebab = { sedikit: "hari masuknya masih sedikit", tanpaAbsen: "sebagian besar tanpa absensi", tidakAda: "belum ada hitungannya" }, kata = [];
  const daftar = function (judul, a) { if (a.length) kata.push(judul + ": " + a.join(", ") + "."); }; daftar("Sudah menerima lebih dari gajinya, tidak dipotong", (r.lebih || []).map(function (x) { return x[0] + " " + rp(x[1]); })); daftar("Di tempat subkon, tidak digaji dari sini", (r.luar || []).map(function (x) { return x[0] + " (" + x[1] + ")"; })); daftar("Masuk kerja tetapi tidak ada di lembar gaji HCM", r.tanpaBaris || []);
  daftar("Dihitung tanpa upah harian, karena slip terakhirnya masih dari lembar HCM", (D.baris || []).filter(function (x) { return (x.catatan || []).indexOf("slipLama") !== -1; }).map(function (x) { return x.nama; }));
  daftar("Tunjangan penyesuaiannya tidak bisa dihitung, karena upah harian lamanya tidak ada di slip terakhirnya", (D.baris || []).filter(function (x) { return (x.catatan || []).indexOf("tanpaTarif") !== -1; }).map(function (x) { return x.nama; })); daftar("Digaji bulan lalu, bulan ini tidak tercatat", r.hilang || []);
  if (!R.bonus) kata.push("Bonus bersama tidak ada karena gaji dan subkon di atas " + upPersen_(A.batas) + " omset."); if (A.potongJam === 0) kata.push("Terlambat dan pulang cepat belum dipotong di periode ini" + (r.potongJamSejak ? ", mulai " + upPeriodeNama_(r.potongJamSejak) : "") + "."); if (D.info && D.info.subkonBelum) kata.push("Sebagian hasil subkon belum punya tarif, jadi bayaran subkonnya bisa kurang dari yang sebenarnya."); if (D.info && D.info.subkonTanpaLaporan) kata.push("Sebagian setoran subkon tidak ada di laporan harian, jadi omsetnya belum ikut terhitung.");
  const susulan = (D.baris || []).filter(function (x) { return x.menitSusul; }); if (susulan.length) kata.push("Hasilnya menurut laporan harian, karena laporannya bertambah atau waktu prosesnya diganti sesudah dihitung di HCM: " + susulan.map(function (x) { return x.nama; }).join(", ") + ".");
  return '<details class="up-kotak up-lipat" id="up-lipat"><summary>Rincian periode ini <span>gaji dan subkon ' + om(R.baru + R.subkon) + ' omset</span></summary><div>' +
    upTabelKecil_("up-t-omset", "Terhadap omset", ["Hal", "Jumlah", "Dari omset"], [["Omset", rp(R.omset), ""]].concat(R.omsetPkl > 0 ? [["Omset hasil siswa PKL, tidak ikut dihitung", rp(R.omsetPkl), ""]] : [], [["Gaji", rp(R.baru), om(R.baru)], ["Bayaran subkon", rp(R.subkon), om(R.subkon)]]), ["Sisa sesudah gaji dan subkon", rp(R.omset - R.baru - R.subkon), om(R.omset - R.baru - R.subkon)]) +
    upTabelKecil_("up-t-isi", "Isi gajinya", ["Bagian", "Jumlah"], isi, ["Jumlah", rp(R.baru)]) +
    upTabelKecil_("up-t-line", "Per line", ["Line", "Hasil", "Permak", "Fee kepala line"], (D.line || []).map(function (l) { return [upEsc_(l.nama), l.persen === null ? '–<small>' + (sebab[l.sebab] || "belum dinilai") + '</small>' : upPersen_(l.persen), l.permak === null ? "–" : upPersen_(l.permak), l.kepala ? rp(l.fee) + '<small>' + upPersen_(l.feePersen) + (l.tertahan ? ", tertahan permak" : "") + '</small>' : "–"]; })) +
    (A.tepat ? upTabelKecil_("up-t-tepat", "Tepat waktu, absen paling lambat " + upJam_(A.jamHadir + A.tepatLonggar), ["Tempat", "Hari tepat waktu", "Biasanya masuk", "Uang"], (D.tempat || []).map(function (t) { return [upEsc_(t.nama || "Belum diketahui"), n(t.tepat) + " dari " + n(t.hari), upJam_(t.tengah), rp(t.rupiah)]; })) : "") +
    (kata.length ? '<ul class="up-catatan">' + kata.map(function (k) { return '<li>' + upEsc_(k) + '</li>'; }).join("") + '</ul>' : "") + '</div></details>';
}

// ---------------------------------------------------------------- bilah bawah: satu langkah berikutnya
function upAksi_(T) {
  const H = UP_H, r = upR_(), D = H.hitung, B = H.bayar, n = upAngka_, sibuk = upSibuk_() || H.muat.hitung, bilah = function (teks, tombol) { return '<p>' + teks + '</p>' + (tombol ? '<div class="up-tombol">' + tombol + '</div>' : ""); }, rekap = upTaut_("Rekap dan berkas BCA", upAlamatRekap_(), "", "up-rekap"), cetak = function (k) { return upTaut_("Cetak slip", upAlamatSlip_(""), k, "up-cetak"); };
  if (T === "periksa") {
    if (D.kosong) return ""; if (B && B.bukuTutup) return bilah("Buku " + upEsc_(upPeriodeNama_(H.per)) + " sudah ditutup, jadi slipnya tidak bisa dibuat lagi di SIMPRO."); if (D.berjalan) return bilah("Periode ini belum selesai. Slipnya bisa dibuat mulai " + upTgl_(upPeriodeRentang_(upPeriodeGeser_(H.per, 1)).dari) + ".");
    const s = upPerlu_(T).length, buat = Number(r.buat) || 0, bisa = !!r.sidik && !(r.halangan || []).length && buat; if (!buat && !s) return bilah("Belum ada slip yang bisa dibuat.");
    return bilah(s ? n(s) + " hal belum beres." + (bisa ? " Slip tetap bisa dibuat, tetapi perlu diperbarui kalau datanya berubah." : "") : "Datanya lengkap, slip bisa dibuat.", upTombol_(H.sibuk === "buatSlipSkema" ? "Membuat slip..." : buat ? "Buat " + n(buat) + " slip" : "Buat slip", "upBuatSlip()", "up-utama", "up-buat", !bisa || sibuk));
  }
  if (T === "bayar") {
    const G = upGrup_(), jml = function (c) { return upJumlah_(G.filter(function (g) { return g.cara === c; }), function (g) { return g.bank; }); }, tab = upJumlah_(G, function (g) { return g.titipan; }), a = [jml("bank") ? "Transfer " + upRp_(jml("bank")) : "", jml("tunai") ? "tunai " + upRp_(jml("tunai")) : "", tab ? "ditabung " + upRp_(tab) : ""].filter(Boolean), slip = H.orang.filter(function (o) { return o.tunggu; }).length; if (upSlipBasi_()) return bilah(H.galat.slip ? "Daftar slipnya belum terbaca, jadi belum pasti siapa yang belum dibayar." : "Membaca lagi slipnya...", rekap + cetak(""));
    return bilah(n(slip) + " orang menunggu dibayar. " + (a.length ? a.join(", ").replace(/^./, function (c) { return c.toUpperCase(); }) + "." : ""), rekap + cetak("") + upTombol_(H.sibuk === "bayarGajian" ? "Mencatat..." : "Catat sudah dibayar", "upBayar()", "up-utama", "up-bayar", !G.length || upSibuk_()));
  }
  if (T === "sebagian") {
    const ya = H.orang.filter(function (o) { return o.ada && !o.belum; }).length, putus = H.orang.filter(function (o) { return o.tahan; }).length, belum = upTanpaSlip_().length + upBatal_().length, t = (r.tolak || []).length, lain = upLuar_().length + (r.tanpaBaris || []).length, asing = (r.kepalaAsing || []).map(function (x) { return upEsc_(x[0]); }), apa = ["slip", "bayar", "hitung"].map(function (k) { return [H.galat[k], H.muat[k], { slip: "Daftar slipnya", bayar: "Data pembayarannya", hitung: "Hitungannya" }[k]]; }), rusak = apa.filter(function (x) { return x[0]; })[0], muat = apa.filter(function (x) { return x[1]; }).pop();
    return bilah((ya || !putus ? n(ya) + " orang sudah dibayar. " : "") + (putus ? n(putus) + " orang lagi uangnya sudah tercatat di Kas, tekan Tuntaskan." : rusak ? rusak[2] + " belum terbaca, jadi belum pasti semuanya." : muat || !D || !B ? (muat ? muat[2] : "Hitungannya") + " sedang dicocokkan." : upBatal_().length && !upTanpaSlip_().length ? n(belum) + " orang belum dibayar." : lain && !belum && !t ? n(lain) + " orang lain masuk kerja tetapi tidak dihitung." : asing.length && !belum && !t ? "Fee kepala line " + upNama_(asing) + " belum dihitung." : belum ? n(belum) + " orang belum bisa dibuatkan slip." : n(t) + " orang masih ditahan."), rekap + cetak(""));
  }
  if (T === "selesai") { const t = H.orang.map(function (o) { const s = o.slip[o.slip.length - 1]; return s ? s.tanggalBayar : ""; }).filter(Boolean).sort().pop(); return bilah("Semuanya sudah dibayar" + (t ? ", terakhir " + upTgl_(t, true) : "") + ". Tercatat di Kas.", rekap + cetak("up-utama")); }
  return T === "lampau" && H.orang.length ? bilah(n(H.orang.length) + " orang sudah dibayar.", cetak("")) : "";
}

/* ============================================================================
 * KARTU: hitungan satu orang, daftar absen yang belum jelas, dan laporan yang kurang. Satu <dialog>; isinya digambar lagi waktu datanya berubah, dan kartu isian (rjdKartu_) terbuka di atasnya.
 * ========================================================================== */
let UP_LIHAT = "";   // kunci orang, "#absen", atau "#lapor"; "" = tertutup
function upLembar_() {
  let el = document.getElementById("up-lembar"); if (el) return el;
  el = document.createElement("dialog"); el.id = "up-lembar"; el.setAttribute("aria-labelledby", "up-lembar-judul"); el.innerHTML = '<div id="up-lembar-isi"></div><button type="button" id="up-lembar-x" aria-label="Tutup" onclick="upLembarTutup_()">&#215;</button>'; document.body.appendChild(el);   // kejadian close datang belakangan: kalau kartunya sudah dibuka lagi, isinya jangan ikut dihapus
  el.addEventListener("click", function (e) { if (e.target === el) el.close(); }); el.addEventListener("close", function () { if (el.open) return; UP_LIHAT = ""; upIsi_("up-lembar-isi", ""); }); return el;
}
function upLembarTutup_() { const el = document.getElementById("up-lembar"); if (el && el.open) el.close(); }
function upLihat(k) { UP_LIHAT = k; const el = upLembar_(); upLembarSegar_(); if (UP_LIHAT && !el.open) { el.showModal(); document.getElementById("up-lembar-isi").scrollTop = 0; } }
function upLembarSegar_() {
  if (!UP_LIHAT) return; const h = UP_LIHAT === "#absen" ? upLihatAbsen_() : UP_LIHAT === "#lapor" ? upLihatLapor_() : upLihatOrang_(upOrang_(UP_LIHAT)); if (!h) { upLembarTutup_(); UP_LIHAT = ""; return; } upIsi_("up-lembar-isi", h);
}
function upLembarHtml_(judul, sub, isi, tombol) { return '<header><h2 id="up-lembar-judul">' + upEsc_(judul) + '</h2><small>' + upEsc_(sub) + '</small></header>' + isi + (tombol ? '<div class="up-tombol">' + tombol + '</div>' : ""); }

/** Hitungan satu orang: [nama, keterangan, rupiah]. Jumlahnya sama dengan gajinya. x = isi hitungannya (dari slipnya kalau sudah ada), A = aturan yang dipakai waktu itu. */
function upHitungan_(x, A, bonus) {
  const b = [], rp = upRp_, n = upAngka_, hari = x.hadir - (x.pendek || 0) - (x.hariCuti || 0), porsi = x.kel === "dk" ? " x " + upPersen_(A.porsiHarian, 2) : "", ada = function (v) { return Math.abs(Number(v) || 0) >= 1; };
  if (ada(x.hasil) || x.kel === "op") b.push(["Hasil jahit", (x.capai !== undefined ? upPersen_(x.capai) + " target, " : "") + n(x.menit) + " menit x " + rp(A.tarifJahit) + " per 7 jam", x.hasil || 0]);
  if (ada(x.lain)) b.push(["Upah harian tugas lain", "", x.lain]);
  if (ada(x.jaminan)) b.push(["Tambahan jaminan", rp(A.jaminan) + " x " + n(hari) + " hari, dikurangi hasilnya", x.jaminan]);
  if (ada(x.lantai)) b.push(["Tambahan sampai upah dasar", rp(x.dasarOp[1]) + " x " + n(hari) + " hari (tangga " + x.dasarOp[0] + "), dikurangi hasilnya", x.lantai]);
  if (ada(x.fee)) b.push(["Fee kepala line", upPersen_(x.feePersen) + " dari upah jahit seluruh line", x.fee]);
  if (ada(x.harian)) b.push(["Upah harian", rp(x.upah) + porsi + " x " + n(x.hadir) + " hari" + (x.gol ? ", " + x.gol[0] + " tangga " + x.gol[1] : ""), x.harian]);
  if (ada(x.jaga)) b.push(["Tunjangan penyesuaian", "upah lamanya " + rp(x.tarif) + " per hari", x.jaga]);
  if (ada(x.potong)) b.push(["Terlambat dan pulang cepat", n(x.menitKurang) + " menit di " + n(x.hariKurang) + " hari", -x.potong]);
  if (ada(x.bagian)) b.push(["Bagian omset", upPersen_(A.bagianOmset) + " omset, dibagi menurut hari masuk", x.bagian]);
  if (ada(x.tepat)) b.push(["Uang tepat waktu", (x.pagi ? n(x.pagi[0]) + " hari x " : "") + rp(A.tepat), x.tepat]);
  if (ada(x.lembur)) b.push(["Lembur", x.menitLembur ? n(x.menitLembur) + " menit yang disetujui" : "", x.lembur]);
  if (ada(x.cuti)) b.push(["Cuti", x.hariCuti ? n(x.hariCuti) + " hari, dari rata-rata hasilnya" : "", x.cuti]);
  if (ada(x.bonus)) b.push(["Bonus bersama", upPersen_(bonus, 2) + " untuk semua orang", x.bonus]);
  (x.sesuai || []).forEach(function (s) { b.push(["Penyesuaian", s[2], s[1]]); });   // penyesuaian-gaji.js: [id, rupiah bertanda, alasan]
  return b;
}
/** Slip lama yang dihitung HCM: rinciannya dari lembar itu, kalau masih bisa dibaca. */
function upHitunganLama_(s) {
  const r = s.rinci; if (!r) return []; return [["Upah kehadiran", "", r.upahKehadiran], ["Upah hasil", "", r.upahProduktivitas], ["Upah harian", "", r.upahHarian], ["Tunjangan", "", r.upahTunjangan], ["Penyesuaian", "", r.penyesuaian], ["Tambahan", "", r.tambahan], ["Fee kepala line", "", r.feeSubkon]].filter(function (x) { return Number(x[2]); });
}
function upKalimat_(a) { return (a || []).join(" -- ").split(" -- ").filter(Boolean).map(function (t) { t = t.trim().replace(/\.$/, ""); return t.charAt(0).toUpperCase() + t.slice(1) + "."; }).join(" "); }
/** Sebab satu slip belum bisa dibayar. Bulan yang bukunya sudah ditutup: slipnya tidak bisa diperbarui lagi, jadi jalan keluarnya lain. */
function upSebab_(s) { const t = upKalimat_(s.sebab); return UP_H.bayar && UP_H.bayar.bukuTutup ? t.replace(/Perbarui slipnya[^.]*\./, "Bukunya sudah ditutup, jadi slipnya tidak bisa diperbarui: kembalikan dulu yang diganti itu, bayar slipnya, lalu ganti lagi.") : t; }
function upLihatOrang_(o) {
  if (!o) return ""; const x = o.hitungan, D = UP_H.hitung, rp = upRp_, n = upAngka_, c = upCara_(o), sibuk = upSibuk_(), lunas = o.ada && !o.belum; let isi = "";
  const b = x && o.aturan ? upHitungan_(x, o.aturan, o.bonusPersen) : o.slip.length === 1 ? upHitunganLama_(o.slip[0]) : [], jumlah = b.reduce(function (t, r) { return t + Number(r[2]); }, 0), dulu = o.slip.reduce(function (t, s) { return t + ((s.skema && s.skema.dulu) || 0); }, 0);
  const baris = b.map(function (r) { return '<div><dt>' + upEsc_(r[0]) + (r[1] ? '<small>' + upEsc_(r[1]) + '</small>' : "") + '</dt><dd>' + rp(r[2]) + '</dd></div>'; });
  if (b.length && Math.abs(jumlah - o.gaji) > 1) baris.push(Math.abs(jumlah - dulu - o.gaji) <= 1 && dulu ? '<div><dt>Sudah dibayar sebelumnya</dt><dd>' + rp(-dulu) + '</dd></div>' : '<div><dt>Pembulatan dan lainnya</dt><dd>' + rp(o.gaji - jumlah) + '</dd></div>');
  if (o.beda) isi += '<p class="up-catat">' + (o.beda === "ubah" ? 'Angka slipnya ' + rp(o.gaji) + ', hitungan sekarang ' + rp(o.x.total) + (UP_H.bayar && UP_H.bayar.bukuTutup ? '. Bukunya sudah ditutup, jadi slipnya tidak bisa diperbarui lagi.' : '. Slipnya perlu diperbarui.') : 'Gaji yang sudah dibayar ' + rp(o.gaji) + ', hitungan sekarang ' + rp(o.x.total) + (o.beda === "pas" ? '. Bedanya di bawah ' + rp(upR_().batas) + ', jadi dianggap lunas.' : o.beda === "lebih" ? '. Lebihnya tidak dipotong.' : '. Kekurangannya dibayar dengan slip tersendiri.')) + '</p>';
  isi += '<dl id="up-hitungan">' + baris.join("") + (o.kasbon ? '<div class="sub"><dt>Gaji</dt><dd>' + rp(o.gaji) + '</dd></div><div><dt>Potongan kasbon</dt><dd>-' + rp(o.kasbon) + '</dd></div>' : "") + '<div class="jumlah"><dt>' + (lunas ? "Sudah diterima" : "Diterima") + '</dt><dd>' + rp(o.terima) + '</dd></div></dl>';
  const L = o.x && o.x.lalu !== undefined ? o.x.lalu : null; if (L !== null) isi += '<p class="up-redup" id="up-lalu">Gaji bulan lalu ' + rp(L) + (Math.abs(o.gaji - L) < 1000 ? ", sama." : ", " + (o.gaji > L ? "naik " : "turun ") + rp(Math.abs(o.gaji - L)) + ".") + '</p>';
  if (x) {
    const ket = []; if (x.dasarOp && !x.lantai) ket.push(x.dasarOp[2] ? "Hasilnya sudah di atas upah dasar " + rp(x.dasarOp[1]) + " per hari." : "Hasilnya belum mencapai " + upPersen_(o.aturan.dasarMin) + " target, syarat upah dasar."); if (x.menitKurang && !x.potong) ket.push("Terlambat dan pulang cepat " + n(x.menitKurang) + " menit, tidak dipotong."); if (x.pendek) ket.push(n(x.pendek) + " hari kerjanya di bawah 3,5 jam, tidak dihitung untuk jaminan dan upah dasar.");
    if (o.x && o.x.tanpaWaktu) ket.push("Sebagian hasilnya belum punya waktu proses, jadi belum menjadi upah."); if (o.x && o.x.pindah) ket.push("Bulan ini bekerja di " + o.lokasi + ", sebelumnya di " + o.x.pindah + "."); if (o.x && o.x.kepalaBaru) ket.push("Bulan ini mulai dihitung sebagai kepala line " + o.lokasi + "."); if (o.x && o.x.bukanKepala) ket.push("Line " + o.lokasi + " sekarang dipegang " + o.x.bukanKepala + ", jadi fee kepala line-nya ke sana."); if (o.x && o.x.laporDi) ket.push("Laporannya bulan ini di " + o.x.laporDi + ", fee-nya tetap dari line " + o.lokasi + "."); if (o.x && o.x.laporSubkon) ket.push("Laporannya bulan ini di tempat subkon " + o.x.laporSubkon + "."); if (ket.length) isi += '<ul class="up-catatan">' + ket.map(function (t) { return '<li>' + upEsc_(t) + '</li>'; }).join("") + '</ul>';
  }
  isi += upSesuai_(o);
  const P = x && x.pagi, bawa = upBawa_(o); isi += bawa ? '<h3>Hari masuk <span>jahitannya dibawa pulang</span></h3><p class="up-redup" id="up-bawa">Tidak ada absen di periode ini. Gajinya dari hasil di laporan harian saja, jadi cocokkan laporannya dengan barang yang disetor.</p>' : '<h3>Hari masuk <span>' + (o.hadir === undefined ? "tidak tercatat" : n(o.hadir) + " hari" + (P ? ", tepat waktu " + n(P[0]) + ", biasanya masuk " + upJam_(P[2]) : "")) + '</span></h3>' + upKisi_(o.x);
  if (o.x && o.x.periksa && !lunas) isi += '<ul class="up-catatan" id="up-periksa">' + o.x.periksa.map(function (p) { return '<li><b>' + upEsc_(upTgl_(p[0])) + '</b> ' + upSebabAbsen_(p) + '</li>'; }).join("") + '</ul>' + upTombol_("Buka Kehadiran", "upKe(&quot;laporan-kehadiran&quot;)", "up-kecil");
  if (upResmi_()) {
    const id = upJs_(c.idSlip), r = c.rek; isi += '<h3>Dibayar lewat</h3><div class="up-lewat" id="up-lewat"><span>' + upCaraHtml_(o) + (r && r.atasNama && upKunciNama_(r.atasNama) !== upKunciNama_(o.nama) ? '<small>a.n. ' + upEsc_(r.atasNama) + '</small>' : "") + '</span><span class="up-tombol">' + (c.bisa ? upTombol_("Ganti cara", "upGantiCara('" + upJs_(o.k) + "')", "up-kecil", "up-ganti-cara", sibuk) : "") +
      (!lunas && (upLewatBank_(c) || r) && id ? upTombol_(r ? "Ubah rekening" : "Isi rekening", "upIsiRek('" + upJs_(o.k) + "')", "up-kecil", "up-isi-rek", sibuk) : "") + '</span></div>';
    if (!c.cara && !o.draf && D && !lunas) isi += '<p class="up-redup">Cara bayar dan rekeningnya diisi sesudah slip pertamanya dibuat.</p>';
  }
  const S = o.draf && o.draf.status === "ditolak" ? '<p class="up-catat">' + upEsc_(upSebab_(o.draf)) + '</p>' : "", kurangJab = o.x && upTanpaJabatan_(o.x) && !upR_().jadi;
  return upLembarHtml_(o.nama, [o.kerja, o.lokasi].filter(Boolean).join(", "), S + isi, (kurangJab ? upTombol_("Pilih jabatan", "upLembarTutup_(); upBuka(&quot;jabatan&quot;)", "up-utama") : "") + (o.ada && !o.tahan ? upTaut_("Cetak slipnya", upAlamatSlip_(o.slip[o.slip.length - 1].nama || o.nama), kurangJab ? "" : "up-utama", "up-cetak-satu") : "") + (o.draf && !o.tahan ? upTombol_("Batalkan slipnya", "upBatalSatu('" + upJs_(o.k) + "')", "up-bahaya", "up-batal-satu", sibuk) : ""));
}
/**
 * Penyesuaian gaji satu orang: yang berlaku di periode ini (walau slipnya belum diperbarui), dan tombolnya untuk pemilik. Baris dari server: [id, rupiah bertanda, alasan, mulai, sampai, waktu, periode
 * berhentinya kalau dihentikan dari sini]; yang terakhir kosong = sudah tidak bisa. Server lama belum mengirim bagian ini: tidak ada yang tampil.
 */
function upSesuai_(o) {
  const D = UP_H.hitung, Z = D && D.sesuai; if (!Z || !o.x || !upResmi_()) return ""; const d = (Z.orang || {})[o.k] || [], boleh = Z.boleh && !o.tahan, sibuk = upSibuk_() || UP_H.muat.hitung; if (!d.length && !boleh) return "";
  return '<h3>Penyesuaian</h3>' + (d.length ? '<ul class="up-sesuai" id="up-sesuai">' + d.map(function (s) {
    const sekali = s[3] === s[4]; return '<li><span><b>' + (s[1] > 0 ? "+" : "") + upRp_(s[1]) + '</b> ' + upEsc_(s[2]) + '<small>' + upEsc_(sekali ? upPeriodeNama_(s[3]) + " saja" : "Tiap periode sejak " + upPeriodeNama_(s[3]) + (s[4] ? " sampai " + upPeriodeNama_(s[4]) : "")) + (s[6] ? "" : ", sudah dibayar") + '</small></span>' +
      (boleh && s[6] ? upTombol_(sekali || s[6] === s[3] ? "Batalkan" : "Hentikan", "upHentiSesuai('" + upJs_(o.k) + "','" + upJs_(s[0]) + "')", "up-kecil up-bahaya", "", sibuk) : "") + '</li>'; }).join("") + '</ul>' : "") +
    (boleh ? upTombol_(o.ada && !o.belum ? "Tambah gajinya" : "Tambah atau kurangi gajinya", "upSesuaikan('" + upJs_(o.k) + "')", "up-kecil", "up-sesuaikan", sibuk) : "");
}
/** Operator jahit yang melapor hasil tanpa sekali pun absen: jahitannya dibawa pulang (Femri 2 Jan 2027), bukan lupa absen. Kepala line juga nol hari, tetapi ia memang tidak absen. */
function upBawa_(o) { const x = o.hitungan; return o.hadir === 0 && !!x && x.kel === "op" && Number(x.hasil) > 0; }
/** Satu kotak per tanggal: masuk, tidak masuk, libur, atau jam absennya belum jelas. Nomor hari dihitung dari D.awal. */
function upKisi_(x) {
  const D = UP_H.hitung; if (!x || !x.hari || !D || !D.awal) return ""; const t0 = Date.parse(D.awal + "T00:00:00Z"), ada = {}, libur = {}, periksa = {}, iso = function (n) { return new Date(t0 + n * 864e5).toISOString().slice(0, 10); }, h = [];
  x.hari.forEach(function (n) { ada[iso(n)] = true; }); (D.libur || []).forEach(function (t) { libur[t] = true; }); (x.periksa || []).forEach(function (p) { periksa[p[0]] = true; });
  for (let n = 0, t = iso(0); t <= D.sampai && n < 45; n++, t = iso(n + 0)) { if (t < D.mulai && !ada[t]) continue; const k = periksa[t] ? "p" : ada[t] ? "m" : t > D.dihitungSampai ? "n" : libur[t] ? "l" : "x"; h.push('<i class="' + k + '" title="' + upEsc_(upTgl_(t) + ", " + { p: "absennya belum jelas", m: "masuk", n: "belum tiba", l: "libur", x: "tidak masuk" }[k]) + '">' + Number(t.slice(8)) + '</i>'); }
  return '<div class="up-kisi" id="up-kisi">' + h.join("") + '</div>';
}
/** [tanggal, masuk, pulang, sebab] dari server -> kalimat pendeknya. */
function upSebabAbsen_(p) { return (p[3] === "siang" ? "absen pertama baru " : "masuk ") + upJam_(p[1]) + (p[2] === null ? ", belum absen pulang" : ", pulang " + upJam_(p[2])) + (p[3] === "singkat" ? ", jaraknya terlalu pendek" : ""); }
function upLihatAbsen_() {
  const d = ((UP_H.hitung && UP_H.hitung.baris) || []).filter(function (x) { return x.periksa; }).sort(function (a, b) { return b.periksa.length - a.periksa.length || a.nama.localeCompare(b.nama, "id"); }); if (!d.length) return "";
  return upLembarHtml_("Absen yang belum jelas", "Selama belum dibetulkan, harinya dihitung penuh dan tidak dipotong", '<div class="up-daftar">' + d.map(function (x) { return '<div><b>' + upEsc_(x.nama) + '</b><small>' + upEsc_(x.lokasi || "") + '</small><ul>' + x.periksa.map(function (p) { return '<li><b>' + upEsc_(upTgl_(p[0])) + '</b> ' + upSebabAbsen_(p) + '</li>'; }).join("") + '</ul></div>'; }).join("") + '</div>', upTombol_("Buka Kehadiran", "upKe(&quot;laporan-kehadiran&quot;)", "up-utama"));
}
function upLihatLapor_() {
  const d = UP_H.lapor && UP_H.lapor.data, j = d ? upLapor_(d) : null; if (!j || !j.proses) return "";
  return upLembarHtml_("Laporan yang masih kurang", "Setoran " + upTgl_(d.dari) + " sampai " + upTgl_(d.sampai) + " dicocokkan dengan laporan harian", '<div class="up-daftar">' + j.line.map(function (l) { return '<div><b>' + upEsc_(l.nama) + '</b><small>' + upAngka_(l.proses) + ' proses, ' + upAngka_(l.pcs) + ' pcs' + (l.rp ? ', kira-kira ' + upRp_(l.rp) : "") + '</small></div>'; }).join("") + '</div><p class="up-redup">Proses yang memang tidak dikerjakan, atau dikerjakan orang harian, ikut tampil.</p>', upTombol_("Lihat yang kurang", "upKe(&quot;laporan-kurang&quot;)", "up-utama"));
}

/* ============================================================================
 * SLIP DAN PEMBAYARAN. Semuanya lewat kartu rjdKartu_ dan upKirim_. Penjaganya di fungsi-fungsi ini, bukan di tombolnya: tombol yang terlanjur tampil tetap tidak bisa menulis yang salah.
 * Mencatat bayar tidak memindahkan uang; yang mentransfer tetap orang, lewat bank.
 * ========================================================================== */
function upSiapa_(teks) { return '<b>' + upEsc_(upPeriodeNama_(UP_H.per)) + '</b>' + (teks ? ', ' + teks : ""); }
function upBuatSlip() {
  const r = upR_(), n = upAngka_, D = UP_H.hitung; if (!D || !r.sidik || (r.halangan || []).length || !(r.buat || r.ganti) || upSibuk_() || UP_H.muat.hitung) return; const isian = { periode: UP_H.per, sidik: r.sidik }; if (r.ganti) isian.ganti = true;
  rjdKartu_({ id: "up-k-buat", judul: r.ganti ? "Perbarui slip gaji" : "Buat " + n(r.buat) + " slip gaji", siapa: upSiapa_(r.buat ? "diterima " + upRp_(r.netto) + (r.potongan ? " sesudah kasbon " + upRp_(r.potongan) : "") : ""), ket: "Belum ada uang yang keluar. Pembayarannya dicatat sesudah ini." + (r.ganti ? " " + n(r.ganti) + " slip yang belum dibayar dibatalkan" + (r.buat ? " dan diganti " + n(r.buat) + " slip baru." : ".") : "") + (r.susulan ? " " + n(r.susulan) + " slip hanya berisi kekurangannya." : ""), isian: [], tombol: r.ganti ? "Perbarui slip" : "Buat slip", utama: true,
    kirim: function () { return upKirim_("buatSlipSkema", isian, function (d) { return d.sudahTercatat ? "Slipnya sudah dibuat sebelumnya." : (d.dibuat ? n(d.dibuat) + " slip dibuat, diterima " + upRp_(d.netto) + "." : "") + (d.diganti ? " " + n(d.diganti) + " slip lama dibatalkan." : ""); }, null, "up-slip"); } });
}
function upBatalSlip() {
  const a = upR_().ada; if (!a || !a.draf || upSibuk_()) return;
  rjdKartu_({ id: "up-k-batal-slip", judul: "Batalkan slip yang belum dibayar", siapa: upSiapa_(upAngka_(a.draf) + " slip, " + upRp_(a.nettoDraf)), ket: "Slipnya bisa dibuat lagi kapan saja. Yang sudah dibayar tidak ikut.", isian: [{ nama: "alasan", label: "Alasan", min: 5, maks: 300 }], tombol: "Batalkan slip", bahaya: true,
    kirim: function (v) { return upKirim_("batalkanSlipSkema", { periode: UP_H.per, alasan: v.alasan }, function (d) { return d.dibatalkan ? upAngka_(d.dibatalkan) + " slip dibatalkan." : "Tidak ada slip yang perlu dibatalkan."; }); } });
}
function upBatalSatu(k) {
  const o = upOrang_(k); if (!o || !o.draf || o.tahan || upSibuk_()) return;
  rjdKartu_({ id: "up-k-batal-slip", judul: "Batalkan slipnya", siapa: '<b>' + upEsc_(o.nama) + '</b>, ' + upRp_(o.draf.netto), ket: "Orangnya tidak ikut dibayar sampai slipnya dibuat lagi.", isian: [{ nama: "alasan", label: "Alasan", min: 5, maks: 300 }], tombol: "Batalkan slip", bahaya: true,
    kirim: function (v) { return upKirim_("batalkanSlip", { idSlip: o.draf.idSlip, alasan: v.alasan }, function () { return "Slip " + o.nama + " dibatalkan."; }); } });
}
/**
 * Yang ikut ditandai ditransfer tetapi tidak ada di berkas payroll BCA (getPayrollGaji_), dengan jumlahnya: semua namanya, tidak pernah "dan 40 lagi". Yang namanya tidak terlihat bisa tercatat
 * dibayar tanpa pernah dikirimi uangnya, dan sesudah tercatat tidak ada yang menagihnya lagi.
 */
function upLuarBCA_() {
  const d = UP_H.orang.filter(function (o) { const c = upCara_(o); return o.tunggu && o.draf && o.draf.status !== "ditolak" && Number(o.draf.netto) > 0 && c.cara !== "Tunai" && c.cara !== "Ditabung" && !(c.rek && c.rek.ujung && c.rek.bank === "BCA"); }), kirim = function (o) { return upCara_(o).kirim || o.draf.netto; }, jml = function (a) { return upRp_(upJumlah_(a, kirim)); };   // yang ditransfer sebagian: hanya yang ditransfer
  const daftar = function (judul, a) { return !a.length ? "" : '<span class="up-luar"><b>' + judul + ' (' + upAngka_(a.length) + ')</b>' + a.map(function (o) { const r = upCara_(o).rek; return '<span><span>' + upEsc_(o.nama) + (r ? ', ' + upEsc_(r.bank) : '') + '</span><i>' + upRp_(kirim(o)) + '</i></span>'; }).join("") + '</span>'; };
  return !d.length ? "" : "Di antara yang ditransfer, <b>" + upAngka_(d.length) + " orang (" + jml(d) + ") tidak ada di berkas payroll BCA</b>. Cek satu per satu: uangnya harus sudah dikirim terpisah." +
    daftar("Belum ada rekening", d.filter(function (o) { const r = upCara_(o).rek; return !r || !r.ujung; })) + daftar("Rekeningnya bukan BCA", d.filter(function (o) { const r = upCara_(o).rek; return !!r && !!r.ujung; }));
}
/** Mencatat bahwa gajinya sudah dibayar. Akun tidak pernah dipilihkan diam-diam, kecuali memang hanya ada satu. */
function upBayar() {
  const B = UP_H.bayar, G = upGrup_(); if (!G.length || upSibuk_()) return;
  const rp = upRp_, grup = function (c) { return G.filter(function (g) { return g.cara === c; })[0]; }, bank = grup("bank"), tunai = grup("tunai"), akun = function (t) { return (B.akun || []).filter(function (a) { return (a.jenis === "Tunai") === t; }); }, pilih = function (d) { return (d.length === 1 ? [] : [["", "Pilih dulu"]]).concat(d.map(function (a) { return [a.kode, a.nama || a.kode]; })); }, aB = akun(false), aT = akun(true), isian = [], punya = { bank: !!bank, tunai: !!tunai };
  isian.push({ nama: "tanggal", label: "Tanggal uangnya keluar", jenis: "tanggal", awal: B.hariIni });
  if (bank && tunai) isian.push({ nama: "yang", label: "Yang dicatat", jenis: "pilih", pilihan: [["semua", "Semuanya, " + rp(bank.bank + tunai.bank)], ["bank", "Hanya yang ditransfer, " + rp(bank.bank)], ["tunai", "Hanya yang tunai, " + rp(tunai.bank)]] });
  if (bank) isian.push({ nama: "akun", label: "Ditransfer dari", jenis: "pilih", wajib: false, pilihan: pilih(aB) }); if (tunai) isian.push({ nama: "akunTunai", label: "Tunai diambil dari", jenis: "pilih", wajib: false, awal: B.akunTunai || "", pilihan: pilih(aT) });
  const kena = function (v, c) { return punya[c] && (!v.yang || v.yang === "semua" || v.yang === c); }, orang = UP_H.orang.filter(function (o) { return o.tunggu; }).length, siap = upJumlah_(G, function (g) { return g.jumlah; }), titip = upJumlah_(G, function (g) { return g.titipan; });
  const luar = bank ? upLuarBCA_() : "";
  const kirim = function (v, yakin) {
    const satu = v.yang === "bank" || v.yang === "tunai", isi = { periode: UP_H.per }; if (satu) { isi.tanggal = v.tanggal; isi.cara = v.yang; } else { isi.semua = true; isi.tanggalSkema = v.tanggal; } if (kena(v, "bank")) isi.akun = v.akun; if (kena(v, "tunai")) isi.akunTunai = v.akunTunai; if (yakin) isi.konfirmasiBarisGajiLain = true;
    const ikut = G.filter(function (g) { return kena(v, g.cara); }); isi.harap = { orang: upJumlah_(ikut, function (g) { return g.jumlah; }), rupiah: upJumlah_(ikut, function (g) { return g.release; }), tunai: upJumlah_(ikut, function (g) { return g.cara === "tunai" ? g.release : 0; }), titipan: upJumlah_(ikut, function (g) { return g.titipan; }) };   // yang tampil di kartu ini: server menolak kalau slip atau cara bayarnya sudah berubah dari layar lain
    return upKirim_("bayarGajian", isi, upBayarPesan_, null, "up-bayar").then(function (h) {
      if (typeof h === "string" && /di kartu ini|yang siap dibayar/.test(h)) upMuatSemua_();   // juga kalau layar lain sudah mencatat semuanya: halaman ini jangan terus menagihnya
      if (yakin || typeof h !== "string" || !/TANPA slip/.test(h)) return h;   // tanggal itu sudah punya baris kas gaji tanpa slip: ditanyakan dulu, karena bisa jadi gaji yang sama. Belum ada yang ditulis
      setTimeout(function () { upBayarKas_(h, function () { return kirim(v, true); }); }, 0); return true;
    });
  };
  rjdKartu_({ id: "up-k-bayar", judul: "Catat sudah dibayar", siapa: upSiapa_(upAngka_(siap) + " orang, " + rp(upJumlah_(G, function (g) { return g.bank; })) + (titip ? " keluar, " + rp(titip) + " ditabung" : "")), ket: "Dicatat sesudah uangnya benar-benar ditransfer atau diserahkan. SIMPRO hanya mencatatnya di Kas dan menandai slipnya." + (orang > siap ? " " + upAngka_(orang - siap) + " orang yang slipnya belum bisa dibayar tidak ikut." : "") + (luar ? " " + luar : ""), isian: isian, fokus: !luar, /* fokus ke isian pertama menggulir kartunya melewati daftar nama itu */ tombol: "Catat", utama: true,
    periksa: function (v) { return v.tanggal > B.hariIni ? "Tanggalnya belum tiba." : kena(v, "bank") && !v.akun ? "Pilih rekening yang dipakai mentransfer." : kena(v, "tunai") && !v.akunTunai ? "Pilih kas yang dipakai membayar tunai." : ""; }, kirim: function (v) { return kirim(v, false); } });
}
function upBayarKas_(sebab, kirim) {
  const m = /\(([^()]*KAS[^()]*)\)/.exec(sebab); UP_H.pesan = null; upGambar_();
  rjdKartu_({ id: "up-k-kas", judul: "Kas tanggal itu sudah punya baris gaji", siapa: m ? upEsc_(m[1]) : "", ket: "Kalau itu gaji yang sama dan dulu dicatat tangan, batalkan dulu barisnya di Buku Kas supaya tidak tercatat dua kali. Kalau gaji yang lain, lanjutkan.", isian: [], tombol: "Gaji yang lain, lanjutkan", bahaya: true, kirim: kirim });
}
function upBayarPesan_(d) {
  const n = upAngka_, rp = upRp_; if (d.dipulihkan) return n(d.jumlahSlip) + " slip yang pembayarannya terputus sudah dituntaskan. Yang lain belum dicatat; tekan Catat sudah dibayar sekali lagi."; if (d.sudahTercatat) return "Pembayarannya sudah tercatat sebelumnya, " + n(d.jumlahSlip) + " orang.";
  const t = n(d.jumlahSlip) + " orang dicatat sudah dibayar: " + (d.semua ? [d.bank ? "transfer " + rp(d.bank) : "", d.tunai ? "tunai " + rp(d.tunai) : ""].filter(Boolean).join(", ") : rp(d.bank)) + (d.titipan ? ", ditabung " + rp(d.titipan) : "") + "."; return d.gagal ? { teks: t + " Sisanya berhenti: " + d.gagal.error, galat: true } : t;
}
/** Kasnya sudah tertulis tetapi slipnya belum bertanda dibayar: server hanya menambal tandanya, kas tidak ditulis lagi. */
function upTuntaskan() {
  const B = UP_H.bayar, s = ((B && B.slip) || []).filter(function (x) { return x.status === "ditahan"; }); if (!s.length || upSibuk_()) return;
  return upKirim_("bayarGajian", { periode: UP_H.per, tanggal: B.hariIni, akun: (B.akun || []).map(function (a) { return a.kode; })[0] || "", pulihkan: true }, function (d) { return d.dipulihkan ? upAngka_(d.jumlahSlip) + " slip sudah bertanda dibayar. Kasnya tidak dicatat dua kali." : "Tidak ada yang perlu dituntaskan."; }, null, "up-tuntas");
}
function upBatalBayar(id) {
  const g = ((UP_H.bayar && UP_H.bayar.gajian) || []).filter(function (x) { return x.idGajian === id; })[0]; if (!g || !g.dibayar || upSibuk_()) return;
  rjdKartu_({ id: "up-k-batal-bayar", judul: "Batalkan pembayaran", siapa: '<b>' + upEsc_(upTgl_(g.tanggal, true)) + '</b>, ' + upAngka_(g.dibayar) + ' orang, ' + upRp_(g.release - g.titipan), ket: "Di Kas ditulis baris pembaliknya, dan slipnya dibatalkan. Uang yang sudah ditransfer tidak ikut kembali. " + (UP_H.bayar.bukuTutup ? "<b>Buku " + upEsc_(upPeriodeNama_(UP_H.per)) + " sudah ditutup, jadi slipnya tidak bisa dibuat lagi di SIMPRO.</b>" : "Slip barunya bisa dibuat sesudah ini, selama buku " + upEsc_(upPeriodeNama_(UP_H.per)) + " belum ditutup."), isian: [{ nama: "alasan", label: "Alasan", min: 5, maks: 300 }], tombol: "Batalkan pembayaran", bahaya: true,
    kirim: function (v) { return upKirim_("batalkanGajian", { idGajian: id, alasan: v.alasan }, function (d) { return d.sudahTercatat ? "Pembayaran itu sudah dibatalkan sebelumnya." : "Pembayaran " + upAngka_(d.jumlahSlip) + " orang dibatalkan."; }); } });
}

// ---------------------------------------------------------------- cara bayar dan rekening satu orang
/** "1.000.000", "1000000", atau "Rp 1.000.000,00" -> angkanya; yang lain NaN. Huruf ditolak: "1 juta" tidak boleh terbaca satu rupiah. */
function upBacaRp_(t) { const a = String(t || "").replace(/^\s*rp\.?\s*/i, "").replace(/,0{1,2}\s*$/, "").trim(); return /^(\d+|\d{1,3}([. ]\d{3})+)$/.test(a) ? Number(a.replace(/\D/g, "")) : NaN; }
function upGantiCara(k) {
  const o = upOrang_(k), c = o && upCara_(o); if (!c || !c.bisa || upSibuk_()) return; const netto = Number(o.draf.netto) || 0;
  const el = rjdKartu_({ id: "up-k-cara", judul: "Cara bayar", siapa: '<b>' + upEsc_(o.nama) + '</b>, ' + upRp_(netto), ket: "Dipakai untuk gaji ini, dan menjadi pilihan awal bulan berikutnya. Yang ditabung tetap di RJD atas nama orangnya, dan saldonya ada di Kas, tab Kasbon.",
    isian: [{ nama: "cara", label: "Cara bayar", jenis: "pilih", awal: c.cara, pilihan: (c.cara ? [] : [["", "Pilih dulu"]]).concat([["Transfer", "Transfer"], [UP_SEBAGIAN, "Transfer sebagian, sisanya ditabung"], ["Tunai", "Tunai"], ["Ditabung", "Ditabung semuanya"]]) },
      { nama: "kirim", label: "Jumlah yang ditransfer", jenis: "angka", maks: 16, wajib: false, awal: c.kirim ? c.kirim.toLocaleString("id-ID") : "", petunjuk: "Misalnya 1.000.000" }], tombol: "Simpan", utama: true,
    periksa: function (v) { if (v.cara !== UP_SEBAGIAN) return ""; const n = upBacaRp_(v.kirim); return !v.kirim ? "Isi jumlah yang ditransfer." : !(n > 0) ? "Tulis jumlahnya dengan angka saja, misalnya 1.000.000." : n >= netto ? "Harus kurang dari " + upRp_(netto) + ". Kalau seluruhnya, pilih Transfer." : ""; },
    kirim: function (v) {
      const n = v.cara === UP_SEBAGIAN ? upBacaRp_(v.kirim) : 0, isi = { idSlip: o.draf.idSlip, cara: v.cara }; if (n) isi.kirim = n;
      return upKirim_("simpanCaraBayarGaji", { periode: UP_H.per, pilihan: [isi] }, function () { return n ? o.nama + " ditransfer " + upRp_(n) + ", ditabung " + upRp_(netto - n) + "." : o.nama + " dibayar " + (v.cara === "Ditabung" ? "dengan ditabung" : v.cara === "Tunai" ? "tunai" : "lewat transfer") + "."; }, UP_SLIP);
    } });
  // kotak jumlahnya hanya tampil kalau dipilih, dan sisanya disebut selagi diketik: di sanalah angka yang salah ketik terlihat
  const cara = el.querySelector("#rjd-ml-cara"), jumlah = el.querySelector("#rjd-ml-kirim"), kotak = jumlah.closest(".rjd-beli-field"), sisa = document.createElement("p"); sisa.id = "up-cara-sisa"; sisa.className = "up-cara-sisa"; sisa.setAttribute("aria-live", "polite"); kotak.appendChild(sisa);
  const ikut = function () { const ya = cara.value === UP_SEBAGIAN, n = upBacaRp_(jumlah.value); kotak.hidden = !ya; sisa.textContent = ya && n > 0 && n < netto ? "Ditransfer " + upRp_(n) + ", ditabung " + upRp_(netto - n) + "." : ""; };
  cara.addEventListener("change", function () { ikut(); if (!kotak.hidden) jumlah.focus(); }); jumlah.addEventListener("input", ikut); ikut();
}
/** "1.500.000", "Rp 1500000" -> angka; selain rupiah bulat -> NaN: "1,5" atau "1.5jt" tidak ditebak. */
function upRupiahKetik_(v) { const t = String(v || "").replace(/^rp\.?\s*/i, "").trim(); return /^\d{1,3}(\.\d{3})+$|^\d+$/.test(t) ? Number(t.replace(/\./g, "")) : NaN; }
/** Tambah atau kurangi gaji satu orang. Arahnya sengaja kosong: salah pilih berarti gaji yang salah. Yang sudah dibayar hanya bisa ditambah. */
function upSesuaikan(k) {
  const o = upOrang_(k), D = UP_H.hitung, Z = D && D.sesuai; if (!o || !o.x || !Z || !Z.boleh || o.tahan || !upResmi_() || UP_H.muat.hitung || upSibuk_()) return;
  const lunas = o.ada && !o.belum, per = upPeriodeNama_(UP_H.per), arah = function (v) { return lunas ? "Tambah" : v.jenis; };
  rjdKartu_({ id: "up-k-sesuai", judul: lunas ? "Tambah gaji" : "Tambah atau kurangi gaji", siapa: '<b>' + upEsc_(o.nama) + '</b>, ' + upEsc_(per) + ', diterima ' + upRp_(o.terima),
    ket: "Gaji orang lain tidak berubah. " + (lunas ? "Gajinya sudah dibayar, jadi tambahannya dibuatkan slip kekurangan, untuk periode ini saja. Pengurangan dan yang tiap periode baru bisa di gaji periode berikutnya." : "Jumlah dan alasannya tampil sebagai baris sendiri di slipnya."),
    isian: (lunas ? [] : [{ nama: "jenis", label: "Ditambah atau dikurangi", jenis: "pilih", pilihan: [["", "Pilih dulu"], ["Tambah", "Ditambah"], ["Kurang", "Dikurangi"]] }]).concat([
      { nama: "jumlah", label: "Jumlah (Rp)", jenis: "angka", maks: 14, petunjuk: "100.000" }]).concat(lunas ? [] : [{ nama: "masa", label: "Berlaku", jenis: "pilih", awal: "sekali", pilihan: [["sekali", per + " saja"], ["terus", "Tiap periode, sampai dihentikan"]] }]).concat([{ nama: "alasan", label: "Alasan", maks: Z.alasanMaks, min: 4, petunjuk: "Tercetak di slip gajinya" }]),
    periksa: function (v) { const n = upRupiahKetik_(v.jumlah); return !(n > 0) ? "Jumlahnya ditulis dengan angka saja, misalnya 100.000." : n < Z.min || n > Z.maks ? "Jumlahnya paling sedikit " + upRp_(Z.min) + " dan paling banyak " + upRp_(Z.maks) + "." : ""; },
    tombol: "Simpan", utama: true,
    kirim: function (v) { const n = upRupiahKetik_(v.jumlah); return upKirim_("sesuaikanGaji", { periode: UP_H.per, orang: o.x.k, jenis: arah(v), jumlah: n, masa: lunas ? "sekali" : v.masa, alasan: v.alasan }, function (d) {
      return "Gaji " + o.nama + " " + (arah(v) === "Kurang" ? "dikurangi " : "ditambah ") + upRp_(n) + (v.masa === "terus" ? " tiap periode mulai " + per : " di " + per) + "." + (d.slip ? " Slipnya perlu diperbarui di halaman depan." : d.kurang ? " Tambahannya dibuatkan slip kekurangan di halaman depan." : ""); }, null, "up-sesuai"); } });
}
function upHentiSesuai(k, id) {
  const o = upOrang_(k), D = UP_H.hitung, Z = D && D.sesuai, s = ((Z && (Z.orang || {})[k]) || []).filter(function (x) { return x[0] === id; })[0]; if (!o || !s || !s[6] || !Z.boleh || UP_H.muat.hitung || upSibuk_()) return;
  const sekali = s[3] === s[4], batal = sekali || s[6] === s[3], lunas = o.ada && !o.belum, kata = s[1] > 0 ? "Tambahan " : "Pengurangan ";
  rjdKartu_({ id: "up-k-henti", judul: batal ? "Batalkan penyesuaian" : "Hentikan penyesuaian", siapa: '<b>' + upEsc_(o.nama) + '</b>, ' + (s[1] > 0 ? "+" : "") + upRp_(s[1]) + ', ' + upEsc_(s[2]),
    ket: batal ? "Dianggap tidak pernah dipakai." + (lunas && s[1] < 0 ? " Yang sudah terpotong dikembalikan lewat slip kekurangan, dan tidak bisa dipotong lagi di periode ini." : "") : "Mulai " + upEsc_(upPeriodeNama_(s[6])) + " tidak dipakai lagi. Gaji sebelumnya tidak berubah.", isian: [], tombol: batal ? "Batalkan penyesuaian" : "Hentikan", bahaya: true, tidak: "Biarkan",
    kirim: function () { return upKirim_("sesuaikanGaji", { periode: UP_H.per, jenis: "Henti", id: id }, function (d) { return kata + o.nama + (batal ? " dibatalkan." : " berhenti mulai " + upPeriodeNama_(d.mulai) + ".") + (d.slip ? " Slipnya perlu diperbarui di halaman depan." : d.kurang && s[1] < 0 ? " Kekurangannya dibuatkan slip di halaman depan." : ""); }, null, "up-henti"); } });
}
/** Yang masih anggapan dinyatakan benar: apa = "baru" (pertama kali dibayar, ditulis Transfer) atau "ulang" (ditransfer sebagian seperti gaji terakhirnya, ditulis dengan jumlahnya). */
function upCaraYakin(apa) {
  const pilihan = UP_H.orang.map(upCara_).filter(function (c) { return c[apa] === true && c.bisa; }).map(function (c) { const x = { idSlip: c.idSlip, cara: c.cara }; if (c.kirim) x.kirim = c.kirim; return x; }); if (!pilihan.length || upSibuk_()) return;
  return upKirim_("simpanCaraBayarGaji", { periode: UP_H.per, pilihan: pilihan }, function (d) { return "Cara bayar " + upAngka_(d.diubah) + " orang tersimpan."; }, UP_SLIP);
}
/** Nomor lengkapnya hanya lewat sekali di kotak isian; yang kembali dari server empat angka terakhirnya. */
function upIsiRek(k) {
  const o = upOrang_(k), c = o && upCara_(o), r = c && c.rek; if (!c || !c.idSlip || upSibuk_()) return;
  rjdKartu_({ id: "up-k-rek", judul: r ? "Ubah rekening" : "Isi rekening", siapa: '<b>' + upEsc_(o.nama) + '</b>' + (r ? ', sekarang ' + upRekTeks_(r) : ""), ket: "Nama di rekening ditulis seperti di buku tabungannya. Boleh rekening orang lain.", isian: [{ nama: "no", label: "Nomor rekening", jenis: "angka", maks: 30, petunjuk: "BCA: 10 angka" }, { nama: "atasNama", label: "Nama di rekening", maks: 80, awal: r && r.atasNama ? r.atasNama : o.nama }, { nama: "bank", label: "Bank", maks: 20, awal: r ? r.bank : "BCA" }], tombol: "Simpan rekening", utama: true,
    kirim: function (v) { return upKirim_("simpanRekeningGaji", { idSlip: c.idSlip, no: v.no, atasNama: v.atasNama, bank: v.bank }, function () { return "Rekening " + o.nama + " tersimpan."; }, UP_SLIP); } });
}
function upHapusRek(k) {
  const o = upOrang_(k), c = o && upCara_(o); if (!c || !c.rek || !c.idSlip || upSibuk_()) return;
  rjdKartu_({ id: "up-k-rek", judul: "Hapus rekening", siapa: '<b>' + upEsc_(o.nama) + '</b>, ' + upRekTeks_(c.rek), ket: "Orangnya tidak ikut berkas payroll sampai rekeningnya diisi lagi.", isian: [], tombol: "Hapus rekening", bahaya: true, kirim: function () { return upKirim_("simpanRekeningGaji", { idSlip: c.idSlip, hapus: true }, function () { return "Rekening " + o.nama + " dihapus."; }, UP_SLIP); } });
}

/* ============================================================================
 * PENGATURAN: jabatan dan tangga, tarif dan aturan, rekening. Menggantikan isi halaman selama dibuka; yang belum disimpan tetap ada sampai periodenya diganti, kecuali tempelan rekening.
 * ========================================================================== */
function upCobaBaru_() { return { ketik: {}, hasil: null, memuat: false, pesan: "" }; }
const UP_COBA_BASI = "Gajinya baru dihitung ulang. Tekan Coba angka ini sekali lagi.";
let UP_COBA = upCobaBaru_();                    // angka aturan yang sedang dicoba; hasilnya kotak tersendiri, tabel gaji di halaman depan tidak pernah ikut berubah
const UP_JB = { isi: {}, pesan: null };         // pilihan jabatan yang belum disimpan: { kunci: [jabatan, tangga] }
let UP_REK = { belum: false, tempel: false, teks: "", hasil: null, sibuk: false };
let UP_ATUR_CARI = "";
/** Nomor rekening yang ditempel tidak ditinggal di halaman sesudah Pengaturan ditutup. */
function upRekBersih_() { UP_REK = { belum: false, tempel: false, teks: "", hasil: null, sibuk: false }; UP_ATUR_CARI = ""; }
function upAtur_() {
  const H = UP_H; let isi;
  if (UP_BUKA === "rekening") isi = upAturRek_();
  else if (!H.hitung || !H.hitung.aturan) isi = H.muat.hitung ? '<div class="rjd-muat up-muat"><span class="rjd-muat-teks">Mengambil jabatan dan aturannya. Bisa sampai dua menit.</span><span class="rjd-muat-jahit"></span></div>' : '<div class="up-kosong up-kotak">' + upEsc_((H.hitung && H.hitung.kosong) || "Datanya belum terbaca.") + ' ' + upTombol_("Coba lagi", "upHitungUlang()", "up-kecil") + '</div>';
  else isi = UP_BUKA === "aturan" ? upAturAturan_(H.hitung) : upAturJabatan_(H.hitung);
  return '<div class="up-pil" id="up-atur-pil" role="group" aria-label="Pengaturan gaji">' + Object.keys(UP_ATUR).map(function (k) { return '<button type="button" id="up-atur-' + k + '" aria-pressed="' + (UP_BUKA === k) + '" onclick="upBuka(&quot;' + k + '&quot;)">' + UP_ATUR[k] + '</button>'; }).join("") + '</div>' + isi;
}
/** Kotak carinya menyembunyikan baris di tempat, tidak menggambar ulang: di iPhone papan ketik menutup kalau kotaknya diganti. */
function upCariHtml_(id) { return '<input type="search" id="' + id + '" class="up-cari2" placeholder="Cari nama" aria-label="Cari nama" autocomplete="off" oninput="UP_ATUR_CARI = this.value; upAturPasang_()">'; }
function upAturPasang_() {
  const w = document.getElementById("up-atur"), c = w && w.querySelector(".up-cari2"), q = UP_ATUR_CARI.trim().toLowerCase(); if (!c) return; if (c.value !== UP_ATUR_CARI) c.value = UP_ATUR_CARI; let n = 0;
  w.querySelectorAll("[data-nama]").forEach(function (b) { const ya = !q || b.dataset.nama.indexOf(q) !== -1; b.classList.toggle("hidden", !ya); if (ya) n++; });
  w.querySelectorAll("[data-grup]").forEach(function (g) { g.classList.toggle("hidden", !g.querySelector("[data-nama]:not(.hidden)")); });
  const k = w.querySelector(".up-tanpa-cari"); if (k) k.classList.toggle("hidden", n > 0);
}

// ---------------------------------------------------------------- jabatan dan tangga
/** Jabatan yang tersimpan satu orang: [jabatan, tangga]; "" = belum pernah dipilih (operator dan kepala line lalu dikenali dari bagian dan fee-nya). */
function upJbKini_(x) { return x.gol ? [x.gol[0], x.gol[1]] : [x.jab || "", 1]; }
function upJbTangga_(D, j) { return !!j && (D.jahitPcs || []).indexOf(j) === -1; }   // operator dan kepala line per pcs tidak bertangga: upahnya menurut hasil
/** Yang bisa dipilihkan jabatannya: semua yang dihitung, ditambah kepala line di Data Master yang namanya belum dikenal di gaji (belum punya baris hitungan; yang memegang dua line tetap satu baris). */
function upJbOrang_(D) {
  const asing = {}; ((D.resmi || {}).kepalaAsing || []).forEach(function (x) { if (asing[x[2]]) asing[x[2]].lokasi += " dan " + x[0]; else asing[x[2]] = { nama: x[1], k: x[2], lokasi: x[0], divisi: "Kepala line", kel: "kl", catatan: ["asing"] }; });
  return D.baris.concat(Object.keys(asing).map(function (k) { return asing[k]; }));
}
function upJbJahit_(D, x) { return x.kel === "op" || x.kel === "kl" || (!!x.gol && (D.jahitHarian || []).indexOf(x.gol[0]) !== -1); }
function upJbUbah_(D) {
  return upJbOrang_(D).map(function (x) { const k = upK_(x), v = UP_JB.isi[k], a = upJbKini_(x); return v && (v[0] !== a[0] || (upJbTangga_(D, v[0]) && v[1] !== a[1])) ? { k: k, nama: x.nama, x: x, jahit: !D.mandiri && upJbJahit_(D, x), dari: a, jabatan: v[0], tangga: upJbTangga_(D, v[0]) ? v[1] : 1 } : null; }).filter(Boolean);
}
/**
 * Jabatan yang sudah disimpan untuk periode SESUDAH yang sedang dibuka: tanpa ini yang baru saja disimpan mulai Januari tampak tidak tersimpan di layar Desember. Bisa dibatalkan di sini, karena orangnya bisa
 * belum ada di layar periode itu. Tidak ditawarkan kalau gaji periode itu sudah dibayar, dan di layar periode ber-HCM kalau jabatan jahitnya tidak terlihat (yang tampil kosong belum tentu kosong).
 */
function upJbNantiBatal_(D, x) {
  const M = D.mulaiJabatan || {}, n = upJbJadwal_(D, upK_(x))[0], pcs = D.jahitPcs || []; return !!n && (M.pilihan || []).indexOf(n[0]) !== -1 && ((M.orang || {})[upK_(x)] || []).indexOf(n[0]) === -1 && (!!D.mandiri || ((!upJbJahit_(D, x) || !!x.gol) && pcs.indexOf(n[1]) === -1));
}
function upJbJadwal_(D, k) { return ((D.mulaiJabatan || {}).nanti || {})[k] || []; }   // semua ganti jabatan sesudah periode yang dibuka: [[periode, jabatan, tangga]]
/** Selama gajinya dihitung lagi, atau hitungannya gagal dibaca, jadwal yang tampil berasal dari sebelum simpanan terakhir: tidak ditampilkan dan tidak bisa dibatalkan, supaya yang terhapus bukan yang baru saja disimpan. */
function upJbLama_() { return !!(UP_H.muat.hitung || UP_H.galat.hitung); }
/** Yang tertulis di pilihan kosongnya. Bagian jahit tanpa jabatan bukan belum berjabatan: ia digaji menurut hasil. */
function upJbKosong_(D, x) {
  const jahit = upJbJahit_(D, x), awal = upJbKini_(x)[0];
  return jahit && !x.gol && !x.jab && !upAsing_(x) ? (x.kel === "kl" ? "Kepala line" : "Operator jahit") + ", menurut hasil" : awal && !(!D.mandiri && jahit) ? "Kosongkan jabatannya" : jahit && !D.mandiri ? "Operator jahit, menurut hasil" : "Pilih jabatan";
}
function upJbTeks_(D, j, t, x) { const k = !j && x ? upJbKosong_(D, x) : ""; return j ? upEsc_(j) + (upJbTangga_(D, j) ? " tangga " + t : "") : /menurut hasil/.test(k) ? k : "tanpa jabatan"; }
function upJbSlipTeks_(d) { return d.slip ? " Slip yang belum dibayar perlu diperbarui di halaman depan, periode " + (d.di || []).map(upPeriodeNama_).join(" dan ") + "." : ""; }
function upJbBatalNanti(k) {
  const D = UP_H.hitung, x = D && D.baris && upJbOrang_(D).filter(function (b) { return upK_(b) === k; })[0]; if (!x || upSibuk_() || upJbLama_() || !upJbNantiBatal_(D, x)) return;
  const J = upJbJadwal_(D, k), n = J[0], a = upJbKini_(x), P = upPeriodeNama_(n[0]), tetap = upJbTeks_(D, a[0], a[1], x), batas = upJbMulai_(D, [{ k: k, nama: x.nama, jabatan: a[0] }]).batas[n[0]] || "", henti = (D.mulaiJabatan.orang[k] || []).filter(function (q) { return q > n[0]; })[0];
  rjdKartu_({ id: "up-k-jadwal", judul: "Batalkan ganti jabatan", siapa: "<b>" + upEsc_(x.nama) + "</b>", ket: "Mulai " + upEsc_(P) + (batas ? ": " : " dan seterusnya: ") + tetap + ". Yang dibatalkan: " + J.filter(function (q) { return !henti || q[0] < henti; }).map(function (q) { return upJbTeks_(D, q[1], q[2], x) + " mulai " + upEsc_(upPeriodeNama_(q[0])); }).join(", ") + "." + (batas ? " " + upEsc_(batas) : ""), tombol: "Batalkan gantinya", utama: true,
    kirim: function () { return upKirim_("simpanGolonganGaji", { isi: [{ nama: x.nama, jabatan: a[0], tangga: a[1] }], mulai: n[0] }, function (d) { return "Ganti jabatan " + x.nama + " mulai " + P + " dibatalkan." + (batas ? " " + batas : "") + " Gajinya sedang dihitung lagi." + upJbSlipTeks_(d); }, ["hitung"], "upSkema"); } });
}
function upJbNanti_(D, x) { const k = upK_(x), J = upJbLama_() ? [] : upJbJadwal_(D, k); return J.length ? '<small class="up-jb-nanti">' + J.map(function (n) { return 'Mulai ' + upEsc_(upPeriodeNama_(n[0])) + ': ' + upJbTeks_(D, n[1], n[2], x); }).join(". ") + (upJbNantiBatal_(D, x) ? ' ' + upTombol_("Batalkan", "upJbBatalNanti(&quot;" + k + "&quot;)", "up-taut up-bahaya", "up-jb-urung-" + k.replace(/ /g, "-"), upSibuk_()) : "") + '</small>' : ""; }
function upAturJabatan_(D) {
  const G = { a: [], b: [], c: [] }, mati = UP_H.sibuk ? " disabled" : "", jahit = function (x) { return upJbJahit_(D, x); };
  upJbOrang_(D).sort(function (a, b) { return a.nama.localeCompare(b.nama, "id", { sensitivity: "base" }); }).forEach(function (x) { G[upTanpaJabatan_(x) ? "a" : jahit(x) ? "c" : "b"].push(x); });
  const pilih = function (d, v) { return d.map(function (p) { return '<option value="' + upEsc_(p[0]) + '"' + (String(p[0]) === String(v) ? " selected" : "") + '>' + upEsc_(p[1]) + '</option>'; }).join(""); };
  const baris = function (x) {
    const k = upK_(x), v = UP_JB.isi[k] || upJbKini_(x), awal = upJbKini_(x), ubah = v[0] !== awal[0] || (upJbTangga_(D, v[0]) && v[1] !== awal[1]), boleh = D.mandiri ? (D.jahitPcs || []).concat(Object.keys(D.jabatan)) : jahit(x) ? D.jahitHarian : Object.keys(D.jabatan), gol = D.jabatan[v[0]], upah = gol && upJbTangga_(D, v[0]) ? D.golongan[gol][v[1] - 1] : 0;
    const kosong = upJbKosong_(D, x);
    return '<div data-nama="' + upEsc_(x.nama.toLowerCase()) + '" data-k="' + k + '"' + (ubah ? ' class="ubah"' : "") + '><span><b>' + upEsc_(x.nama) + '</b><small>' + upEsc_([x.divisi, x.lokasi].filter(Boolean).join(", ")) + (x.tarif !== undefined && x.tarif ? ", upah lama " + upRp_(x.tarif) + " per hari" : "") + '</small>' + upJbNanti_(D, x) + '</span>' +
      '<select id="up-jb-' + k.replace(/ /g, "-") + '" aria-label="Jabatan ' + upEsc_(x.nama) + '" onchange="upJbPilih(\'' + k + '\', 0, this.value)"' + mati + '>' + pilih([["", kosong]].concat(boleh.map(function (j) { return [j, j]; })), v[0]) + '</select>' +
      (upJbTangga_(D, v[0]) ? '<select id="up-jt-' + k.replace(/ /g, "-") + '" aria-label="Tangga ' + upEsc_(x.nama) + '" onchange="upJbPilih(\'' + k + '\', 1, this.value)"' + mati + '>' + pilih([[1, "Tangga 1"], [2, "Tangga 2"], [3, "Tangga 3"]], v[1]) + '</select><small class="up-jb-upah">' + (upah ? upRp_(upah) + " per hari" : "") + '</small>' : '<small class="up-jb-upah kosong">' + (v[0] ? "menurut hasil" : "") + '</small>') + '</div>';
  };
  const kelompok = function (id, judul, ket, d) { return d.length ? '<section class="up-kotak up-jb" data-grup="' + id + '"><h2>' + judul + ' <span>' + upAngka_(d.length) + ' orang</span></h2>' + (ket ? '<p class="up-redup">' + ket + '</p>' : "") + d.map(baris).join("") + '</section>' : ""; }, n = upJbUbah_(D).length;
  return '<div class="up-bar"><p class="up-redup">Yang tampil jabatan di ' + upEsc_(upPeriodeNama_(D.periode)) + '. Waktu disimpan, kamu memilih mulai periode berapa gantinya berlaku. Gaji yang sudah dibayar tidak berubah. ' + upTombol_("Syarat tiap tangga", "upBuka(&quot;aturan&quot;); upKeSyarat()", "up-taut", "up-ke-syarat") + '</p><div class="up-saring">' + upCariHtml_("up-jb-cari") + '</div></div>' +
    kelompok("a", "Belum punya jabatan", D.mandiri ? "Selama belum dipilih, slip orang ini belum bisa dibuat." : "Selama belum dipilih, upahnya masih memakai upah lamanya.", G.a) + kelompok("b", "Digaji harian", "", G.b) + kelompok("c", "Bagian jahit", "", G.c) + '<div class="up-kosong up-kotak up-tanpa-cari hidden">Tidak ada nama yang cocok.</div>' +
    (n || UP_JB.pesan ? '<div class="up-simpan" id="up-jb-simpan">' + (UP_JB.pesan ? '<p class="up-galat" role="status">' + upEsc_(UP_JB.pesan) + '</p>' : '<p>' + upAngka_(n) + ' orang diubah, belum disimpan.</p>') + '<div class="up-tombol">' + upTombol_("Batal", "upJbBatal()", "", "up-jb-batal", UP_H.sibuk) + upTombol_(UP_H.sibuk === "simpanGolonganGaji" ? "Menyimpan..." : "Simpan", "upJbSimpan()", "up-utama", "up-jb-tombol", !n || upSibuk_()) + '</div></div>' : "");
}
function upJbPilih(k, bagian, v) {
  const D = UP_H.hitung, x = D && upJbOrang_(D).filter(function (b) { return upK_(b) === k; })[0]; if (!x || UP_H.sibuk) return; const a = (UP_JB.isi[k] || upJbKini_(x)).slice(); a[bagian] = bagian ? Number(v) : v; UP_JB.isi[k] = a; UP_JB.pesan = null; upGambar_();
}
function upJbBatal() { if (UP_H.sibuk) return; UP_JB.isi = {}; UP_JB.pesan = null; upGambar_(); }
/**
 * Periode yang bisa jadi mulainya untuk SEMUA yang diubah. Yang tidak: gaji salah satunya di periode itu sudah dibayar (D.mulaiJabatan.orang), atau jabatannya baru dikenal sejak periode tertentu (jahit).
 * Servernya menjaganya lagi; di sini supaya yang pasti ditolak tidak ditawarkan. -> { pilihan: [periode], tahan: [kalimat], batas: { periode: kalimat } gantinya berhenti di gaji berikutnya yang sudah dibayar }
 */
function upJbMulai_(D, ubah) {
  const M = D.mulaiJabatan || {}, N = upPeriodeNama_, bayar = function (x) { return (M.orang || {})[x.k] || []; }, sebut = function (a) { return a[0].nama + (a.length > 1 ? " dan " + upAngka_(a.length - 1) + " orang lagi" : ""); }, tahan = [], batas = {};
  const bisa = (M.pilihan || []).filter(function (p) {
    const a = ubah.filter(function (x) { return bayar(x).indexOf(p) !== -1; }), b = ubah.filter(function (x) { return x.jabatan && p < (M.jahit || "") && ((D.jahitPcs || []).indexOf(x.jabatan) !== -1 || (x.jahit && (D.jahitHarian || []).indexOf(x.jabatan) === -1)); }), t = a.length ? N(p) + " tidak bisa dipilih, karena gaji " + sebut(a) + " sudah dibayar." : b.length ? "Jabatan " + b[0].jabatan + ((D.jahitPcs || []).indexOf(b[0].jabatan) === -1 ? " untuk bagian jahit (" + b[0].nama + ")" : "") + " baru dipakai mulai " + N(M.jahit) + "." : "";
    if (t && tahan.indexOf(t) === -1) tahan.push(t); return !t;
  });
  bisa.forEach(function (p) {
    const a = {}; ubah.forEach(function (x) { const q = bayar(x).filter(function (r) { return r > p; })[0]; if (q) (a[q] = a[q] || []).push(x); });
    Object.keys(a).sort().forEach(function (q) { batas[p] = (batas[p] ? batas[p] + " " : "") + "Untuk " + sebut(a[q]) + " hanya sampai " + N(upPeriodeGeser_(q, -1)) + ", karena gaji " + N(q) + " sudah dibayar."; });
  });
  return { pilihan: bisa, tahan: tahan, batas: batas };
}
/** Mulai periodenya sengaja kosong: salah pilih berarti gaji yang salah. */
function upJbSimpan() {
  const H = UP_H, D = H.hitung, ubah = D && D.baris ? upJbUbah_(D) : []; if (!ubah.length || upSibuk_()) return; UP_JB.pesan = null;
  const M = upJbMulai_(D, ubah), teks = function (j, t, x) { return upJbTeks_(D, j, t, x); };
  if (!M.pilihan.length) { UP_JB.pesan = (M.tahan.length ? M.tahan.join(" ") + " Jabatannya bisa diganti lagi sesudah periode berikutnya mulai." : "Belum ada periode yang jabatannya bisa diganti.") + " Yang tersimpan belum berubah."; upGambar_(); return; }
  const lunas = (D.mulaiJabatan || {}).orang || {}, jadwal = ubah.map(function (x) { return [x, upJbJadwal_(D, x.k).filter(function (n) { return M.pilihan.some(function (p) { return p <= n[0] && !(lunas[x.k] || []).some(function (q) { return q > p && q <= n[0]; }); }); })]; }).filter(function (j) { return j[1].length; }), sebutJadwal = jadwal.slice(0, 3).map(function (j) { return upEsc_(j[0].nama) + " " + j[1].map(function (n) { return "mulai " + upPeriodeNama_(n[0]) + " menjadi " + teks(n[1], n[2], j[0].x); }).join(" lalu "); });
  rjdKartu_({ id: "up-k-jabatan", judul: "Simpan jabatan " + upAngka_(ubah.length) + " orang", siapa: ubah.slice(0, 8).map(function (x) { return '<b>' + upEsc_(x.nama) + '</b>: ' + teks(x.dari[0], x.dari[1], x.x) + ' menjadi ' + teks(x.jabatan, x.tangga, x.x); }).join("<br>") + (ubah.length > 8 ? "<br>dan " + upAngka_(ubah.length - 8) + " orang lagi" : ""),
    ket: "Berlaku mulai periode yang dipilih dan seterusnya. Gaji yang sudah dibayar tidak berubah." + upEsc_(M.tahan.concat(M.pilihan.filter(function (p) { return M.batas[p]; }).map(function (p) { return "Kalau mulai " + upPeriodeNama_(p) + ": " + M.batas[p].charAt(0).toLowerCase() + M.batas[p].slice(1); })).map(function (t) { return " " + t; }).join("")) + (upJbLama_() ? (UP_H.muat.hitung ? " Gajinya sedang dihitung lagi" : " Hitungan gajinya belum terbaca") + ", jadi ganti jabatan yang sudah dijadwalkan belum bisa disebut di sini; yang mulainya sama atau sesudahnya ikut terganti." : jadwal.length ? " Yang sudah dijadwalkan mulai periode itu atau sesudahnya ikut terganti semua: " + sebutJadwal.join(", ") + (jadwal.length > 3 ? ", dan " + upAngka_(jadwal.length - 3) + " orang lagi" : "") + "." : ""),
    isian: [{ nama: "mulai", label: "Mulai periode", jenis: "pilih", pilihan: [["", "Pilih dulu"]].concat(M.pilihan.map(function (p) { return [p, upPeriodeNama_(p)]; })) }], tombol: "Simpan", utama: true,
    kirim: function (v) {
      return upKirim_("simpanGolonganGaji", { isi: ubah.map(function (x) { return { nama: x.nama, jabatan: x.jabatan, tangga: x.tangga }; }), mulai: v.mulai }, function (d) {
        if (UP_H === H) UP_JB.isi = {}; if (!d.sudahTercatat && !d.disimpan) return "Jabatannya memang sudah begitu mulai " + upPeriodeNama_(v.mulai) + ", jadi tidak ada yang disimpan.";
        return "Jabatan " + upAngka_(d.disimpan) + " orang tersimpan, berlaku mulai " + upPeriodeNama_(v.mulai) + "." + (M.batas[v.mulai] ? " " + M.batas[v.mulai] : "") + " Gajinya sedang dihitung lagi." + upJbSlipTeks_(d);
      }, ["hitung"], "upSkema");
    } });
}

// ---------------------------------------------------------------- tarif dan aturan
/** [kunci, nama, satuan, penjelasan]; satuan rp / persen / hari / jam / menit; jam disimpan sebagai menit sejak 00.00. Kelompoknya bagian yang memakainya. */
const UP_SK_ATURAN = [
  ["Operator jahit", [["tarifJahit", "Tarif jahit", "rp", "untuk tiap 7 jam hasil menurut SMV"], ["jaminan", "Jaminan paling sedikit", "rp", "per hari masuk"], ["hariMin", "Syarat jaminan", "hari", "masuk paling sedikit"],
    ["dasar1", "Upah dasar tangga 1", "rp", "per hari masuk; hasil di bawah 40% target; 0 = tidak dipakai"], ["dasar2", "Upah dasar tangga 2", "rp", "hasil 40 sampai 60% target"], ["dasar3", "Upah dasar tangga 3", "rp", "hasil 60% ke atas"], ["dasarMin", "Syarat upah dasar", "persen", "hasil paling sedikit dari target"]]],
  ["Kepala line", [["feeDasar", "Fee biasa", "persen", "dari seluruh upah jahit line-nya"], ["feeTinggi", "Fee tinggi", "persen", "kalau line-nya mencapai syarat"], ["ambangLine", "Syarat produktivitas line", "persen", "paling sedikit"], ["batasPermak", "Syarat permak", "persen", "di bawah angka ini; kosong = belum dipakai"]]],
  ["Cutting, Finishing, Helper", [["porsiHarian", "Bagian tetap", "persen", "dari upah hariannya"], ["bagianOmset", "Bagian omset", "persen", "dibagi menurut hari masuk"]]],
  ["Tepat waktu", [["tepat", "Uang tepat waktu", "rp", "per hari, untuk semua bagian; 0 = tidak dipakai"], ["jamHadir", "Jam hadir", "jam", "bukan jam mulai kerja; upah tetap dihitung dari 08.00"], ["tepatLonggar", "Kelonggaran", "menit", "sesudah jam hadir masih dihitung tepat waktu"]]],
  ["Bonus bersama", [["batas", "Batas gaji dan subkon", "persen", "dari omset; separuh sisanya dibagi"], ["bonusMaks", "Bonus paling banyak", "persen", "dari gaji masing-masing"]]]
];
/** Syarat tangga 1, 2, 3 tiap jabatan (usulan 1 Jan 2027, RANCANGAN-GAJI-BARU.md "Syarat tiap tangga menurut jabatan"). Kuncinya sama persis dengan GSB_JABATAN di server; jabatan baru di sana = satu baris di sini. */
const UP_SK_SYARAT = {
  "Helper": ["Masih ditunjukkan apa yang harus dikerjakan", "Tahu urutan kerjanya sendiri; potongan dan aksesoris tidak tertukar", "Bisa juga trimming, lipat, atau packing; atau mengajari helper baru"],
  "Trimming, lipat, packing": ["Hasilnya masih diperiksa ulang", "Rapi dan jumlahnya benar tanpa diperiksa ulang", "Bisa ketiganya; atau mengajari orang baru"],
  "Steaming, lubang dan pasang kancing": ["Memakai alat sambil didampingi", "Memakai alatnya sendiri; tidak ada bekas setrika atau kancing yang bergeser", "Bisa steaming dan mesin kancing; atau mengajari orang baru"],
  "Gelar kain, loading": ["Menggelar sambil didampingi", "Gelaran rata, jumlah lapis dan catatan per roll benar", "Bisa menggelar dan loading; atau mengajari orang baru"],
  "Gudang": ["Mencatat sambil didampingi", "Barang masuk dan keluar tercatat hari itu juga, dan cocok waktu dihitung", "Memberi tahu sebelum bahan kurang; atau mengajari orang baru"],
  "QC": ["Keputusannya masih diperiksa", "Memutuskan lolos atau permak sendiri, dan semuanya tercatat", "Bisa memeriksa potong, jahit, dan finishing; atau mengajari QC baru"],
  "Admin produksi": ["Isiannya masih dibetulkan orang lain", "Data hari itu lengkap dan benar tanpa ditagih", "Menemukan sendiri data yang janggal; atau bisa menggantikan admin lain"],
  "Potong": ["Memotong pola yang mudah sambil diawasi", "Memotong semua pola sendiri dengan ukuran tepat", "Bisa juga mengatur gelaran supaya hemat kain; atau mengajari orang baru"],
  "Finance": ["Catatannya diperiksa sebelum dipakai", "Kas, tagihan, dan gaji tercatat benar sendiri; saldo cocok dengan bank", "Bisa menutup bulan dan menyiapkan laporannya"],
  "Penjahit sampel": ["Menjahit model yang mudah dengan arahan", "Menyelesaikan sampel sendiri sesuai ukuran", "Bisa semua model; atau mengajari operator cara menjahitnya"],
  "Staf perencanaan": ["Menghitung dengan contoh", "Menyusun kebutuhan dan jadwal sendiri", "Bisa menggantikan PPIC"],
  "Asisten kepala line": ["Membantu sesuai perintah", "Menggantikan kepala line sehari penuh: membagi kerja, menghitung terima dan setor", "Siap memegang satu line sendiri; atau mengajari operator baru"],
  "Pola dan sampel": ["Mengubah pola yang sudah ada dengan arahan", "Membuat pola baru dan ukurannya sendiri", "Bisa membuat marker yang hemat kain; atau mengajari orang lain"],
  "Kepala cutting": ["Jadwal dan pembagian kerjanya masih dibantu", "Mengatur orang, jadwal potong, dan catatan kainnya sendiri", "Punya wakil yang siap menggantikan; atau bisa memimpin bagian lain"],
  "Koordinator finishing": ["Pembagian kerjanya masih dibantu", "Membagi kerja finishing sendiri dan mengikuti jadwal produksi", "Punya wakil yang siap menggantikan; atau bisa memimpin bagian lain"],
  "Kepala line harian": ["Pembagian kerjanya masih dibantu", "Membagi kerja dan mengejar target harian line sendiri", "Punya wakil yang siap menggantikan; atau bisa memimpin line lain"],
  "PPIC": ["Jadwalnya masih diperiksa", "Membagi order ke line sendiri, dan tahu lebih dulu order yang akan terlambat", "Punya pengganti; atau bisa mengatur ulang jadwal tanpa mengorbankan order lain"],
  "Kepala produksi": ["Keputusan hariannya masih dibantu pemilik", "Semua line dan bagian berjalan tanpa pemilik turun tangan", "Punya pengganti; atau berhasil menurunkan biaya atau permak"]
};
function upAturanSatu_(k) { let a = null; UP_SK_ATURAN.forEach(function (g) { g[1].forEach(function (x) { if (x[0] === k) a = x; }); }); return a; }
/** Angka satu aturan seperti yang tertulis di kotaknya, dan dengan satuannya. */
function upAturanTulis_(k, n) { const a = upAturanSatu_(k); return n === null || n === undefined ? "" : a && a[2] === "jam" ? upJam_(n) : Number(n).toLocaleString("id-ID", { maximumFractionDigits: 2 }); }
function upAturanTeks_(k, n) { const a = upAturanSatu_(k), s = a ? a[2] : ""; return n === null || n === undefined ? "tidak dipakai" : s === "rp" ? upRp_(n) : s === "jam" ? "pukul " + upJam_(n) : upAturanTulis_(k, n) + (s === "hari" || s === "menit" ? " " + s : "%"); }
/** Teks kotak -> angka; "" = kosong, null = tidak terbaca. Rupiah: titik pemisah ribuan. Persen, hari, dan menit: titik dibaca sebagai koma ("13.5" bukan 135). Jam: "7.30" dan "07:30" = 450. */
function upAturanBaca_(teks, satuan) {
  let t = String(teks || "").replace(/[\s%]|rp/gi, ""); if (!t) return "";
  if (satuan === "jam") { const m = /^(\d{1,2})(?:[.:,](\d{2}))?$/.exec(t); return m && Number(m[1]) < 24 && Number(m[2] || 0) < 60 ? Number(m[1]) * 60 + Number(m[2] || 0) : null; }
  t = satuan === "rp" ? t.replace(/\./g, "").replace(",", ".") : t.replace(",", "."); return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}
/** Kotak yang isinya berbeda dari aturan yang berlaku -> { coba: { kunci: angka }, salah: [nama] }. */
function upAturanCoba_(D) {
  const coba = {}, salah = []; Object.keys(UP_COBA.ketik).forEach(function (k) { const a = upAturanSatu_(k), t = UP_COBA.ketik[k]; if (!a || t.trim() === upAturanTulis_(k, D.aturan[k])) return; const v = upAturanBaca_(t, a[2]); if (v === null || (v === "" && k !== "batasPermak")) salah.push(a[1]); else coba[k] = v === "" ? null : v; });
  return { coba: coba, salah: salah };
}
function upAturAturan_(D) {
  const sibuk = UP_COBA.memuat, depan = { rp: "Rp", jam: "pukul" }, belakang = { persen: "%", hari: "hari", menit: "menit" }, per = {}; Object.keys(D.jabatan).forEach(function (j) { (per[D.jabatan[j]] = per[D.jabatan[j]] || []).push(j); });
  const kotak = function (a) { const k = a[0], isi = UP_COBA.ketik[k] !== undefined ? UP_COBA.ketik[k] : upAturanTulis_(k, D.aturan[k]); return '<label for="up-a-' + k + '"><span>' + a[1] + '</span><span class="up-isian">' + (depan[a[2]] ? '<i>' + depan[a[2]] + '</i>' : "") + '<input type="text" inputmode="decimal" autocomplete="off" id="up-a-' + k + '" data-aturan="' + k + '" value="' + upEsc_(isi) + '" oninput="UP_COBA.ketik[this.dataset.aturan] = this.value"' + (sibuk ? " disabled" : "") + '>' + (belakang[a[2]] ? '<i>' + belakang[a[2]] + '</i>' : "") + '</span><small>' + a[3] + '</small></label>'; };
  const syarat = ["Tangga 1 masih perlu diawasi, tangga 2 bisa bekerja sendiri, tangga 3 bisa mengajari orang lain atau menguasai satu tugas lain di bagiannya. Untuk tangga 3, salah satu syaratnya cukup.", "Dinilai dua kali setahun, Januari dan Juli. Naik kalau syaratnya terpenuhi terus selama tiga bulan sebelumnya. Lama bekerja saja tidak menaikkan tangga.", "Orang baru mulai di tangga 1, kecuali sudah terbukti bisa bekerja sendiri. Golongan naik hanya kalau jabatannya berubah."];
  const butir = function (id, a) { return '<ul class="up-catatan" id="' + id + '">' + a.map(function (t) { return '<li>' + upEsc_(t) + '</li>'; }).join("") + '</ul>'; }, gol = Object.keys(D.golongan);
  return '<form class="up-kotak up-aturan" id="up-aturan" onsubmit="upCoba(); return false;"><h2>Aturan yang berlaku</h2><p class="up-redup">Ganti angkanya untuk melihat akibatnya pada ' + upEsc_(upPeriodeNama_(UP_H.per)) + '. Mencoba tidak mengubah apa pun' + (D.berlakukan ? D.berlakukan.boleh ? '; angkanya baru dipakai sesudah kamu menekan Berlakukan.' : '. Yang memberlakukannya hanya pemilik.' : '.') + '</p><div class="up-aturan-isi">' +
    UP_SK_ATURAN.map(function (g) { return '<fieldset><legend>' + g[0] + '</legend>' + g[1].map(kotak).join("") + '</fieldset>'; }).join("") + '</div>' + (UP_COBA.pesan ? '<p class="up-galat" id="up-coba-pesan" role="status">' + upEsc_(UP_COBA.pesan) + '</p>' : "") + '<div class="up-tombol">' + (Object.keys(UP_COBA.ketik).length || UP_COBA.hasil ? upTombol_("Kembalikan angkanya", "upCobaBatal()", "", "up-coba-batal", sibuk) : "") + '<button type="submit" class="up-btn up-utama" id="up-coba"' + (sibuk ? " disabled" : "") + '>' + (sibuk ? "Menghitung..." : "Coba angka ini") + '</button></div></form>' + upCobaHasil_(D) + upRiwayatAturan_(D) +
    '<section class="up-kotak up-blok"><h2>Upah harian menurut golongan dan tangga</h2>' + upTabelKecil_("up-t-golongan", "", ["Golongan", "Tangga 1", "Tangga 2", "Tangga 3"], gol.map(function (g) { return ['<b>' + upEsc_(g) + '</b><small>' + upEsc_((per[g] || []).join("; ")) + '</small>'].concat(D.golongan[g].map(upRp_)); })) + '<p class="up-redup">Cutting, Finishing, dan Helper menerima ' + upPersen_(D.aturan.porsiHarian) + ' dari angka ini, ditambah bagian omset.</p></section>' +
    '<section class="up-kotak up-blok" id="up-syarat" tabindex="-1"><h2>Kapan tangga 1, 2, dan 3</h2>' + butir("up-syarat-cara", syarat) + '<div class="up-syarat-isi">' + gol.map(function (g) { return (per[g] || []).map(function (j) { const s = UP_SK_SYARAT[j]; return '<details data-jabatan="' + upEsc_(j) + '"><summary>' + upEsc_(j) + ' <span>golongan ' + upEsc_(g) + '</span></summary>' + (s ? '<ol>' + s.map(function (t) { return '<li>' + upEsc_(t) + '</li>'; }).join("") + '</ol>' : '<p class="up-redup">Syaratnya belum ditulis.</p>') + '</details>'; }).join(""); }).join("") + '</div></section>' +
    '<section class="up-kotak up-blok"><h2>Jam kerja</h2>' + butir("up-jam", ["Yang digaji harian bekerja 08.00 sampai 16.00, istirahat pukul 12.00 sampai 13.00. Terlambat atau pulang cepat lebih dari 10 menit dipotong menurut menitnya" + (D.aturan.potongJam === 0 ? ", tetapi belum di periode ini." : "."), "Menit terlambat boleh diganti dengan bekerja sesudah pukul 16.00 di hari yang sama.", "Operator dan kepala line tidak dipotong jam, karena dibayar menurut hasil. Hari kerja di bawah 3,5 jam tidak dihitung untuk jaminan."]) + '</section>';
}
function upKeSyarat() { const e = document.getElementById("up-syarat"); if (e) { e.scrollIntoView({ block: "start" }); e.focus({ preventScroll: true }); } }
function upCobaBatal() { if (UP_COBA.memuat) return; UP_COBA = upCobaBaru_(); upGambar_(); }
function upCoba() {
  const H = UP_H, D = H.hitung, C = UP_COBA; if (!D || C.memuat) return; const c = upAturanCoba_(D); C.pesan = c.salah.length ? "Angkanya belum terbaca: " + c.salah.join(", ") + "." : !Object.keys(c.coba).length ? "Belum ada angka yang diganti." : ""; if (C.pesan) { upGambar_(); return; }
  C.memuat = true; upGambar_(); const masih = function () { C.memuat = false; return UP_COBA === C && UP_H === H; };
  return upKirimServer_("getGajiSkemaBaru", { periode: H.per, aturan: c.coba }).then(function (d) { if (!masih()) return; if (H.hitung !== D) { C.pesan = UP_COBA_BASI; upGambar_(); return; } C.hasil = d; upGambar_(); const e = document.getElementById("up-coba-hasil"); if (e && e.scrollIntoView) e.scrollIntoView({ block: "nearest" }); }, function (e) { if (!masih()) return; C.hasil = null; C.pesan = upPesanGagal_(e); upGambar_(); });
}
/** Akibat angka yang dicoba: jumlahnya di samping yang berlaku, lalu orang yang gajinya paling banyak berubah. */
function upCobaHasil_(D) {
  const C = UP_COBA.hasil; if (!C || !C.ringkas || !D.ringkas) return ""; const a = D.ringkas, b = C.ringkas, om = function (r) { return r.omset > 0 ? r.baru / r.omset * 100 : null; }, beda = function (x, y) { const s = y - x; return Math.abs(s) < 1 ? "sama" : (s > 0 ? "+" : "") + upRp_(s); }, rp = function (t, k) { return [t, upRp_(a[k]), upRp_(b[k]), beda(a[k], b[k])]; };
  const lama = {}; D.baris.forEach(function (x) { lama[upK_(x)] = x.total; }); const ubah = C.baris.map(function (x) { return [x.nama, lama[upK_(x)], x.total]; }).filter(function (x) { return x[1] !== undefined && Math.abs(x[2] - x[1]) >= 1; }).sort(function (x, y) { return Math.abs(y[2] - y[1]) - Math.abs(x[2] - x[1]) || x[0].localeCompare(y[0], "id"); }), naik = ubah.filter(function (x) { return x[2] > x[1]; }).length, kepala = ["", "Berlaku", "Dicoba", "Selisih"];
  const baris = [rp("Jumlah gaji", "baru"), ["Dari omset", upPersen_(om(a)), upPersen_(om(b)), ""], rp("Upah jahit", "hasil"), rp("Jaminan", "jaminan"), rp("Tambahan sampai upah dasar", "lantai"), rp("Fee kepala line", "fee"), rp("Upah harian", "harian"), rp("Bagian omset", "bagian"), rp("Uang tepat waktu", "tepat"), rp("Bonus bersama", "bonus")].filter(function (x, i) { return i < 2 || x[3] !== "sama"; });
  return '<section class="up-kotak up-blok up-coba" id="up-coba-hasil"><h2>Kalau angkanya diganti</h2><p class="up-redup">' + (C.dicoba || []).map(function (k) { return upEsc_((upAturanSatu_(k) || [k, k])[1]) + " " + upAturanTeks_(k, C.aturan[k]) + " (berlaku " + upAturanTeks_(k, D.aturan[k]) + ")"; }).join("; ") + '. ' + (ubah.length ? upAngka_(naik) + " orang naik, " + upAngka_(ubah.length - naik) + " orang turun." : "Gaji semua orang tetap sama.") + '</p>' + upTabelKecil_("up-t-coba", "", kepala, baris) + upTabelKecil_("up-t-coba-orang", ubah.length > 12 ? "12 orang yang paling banyak berubah" : "Yang berubah", ["Nama", "Berlaku", "Dicoba", "Selisih"], ubah.slice(0, 12).map(function (x) { return [upEsc_(x[0]), upRp_(x[1]), upRp_(x[2]), beda(x[1], x[2])]; })) + (D.berlakukan && D.berlakukan.boleh ? '<div class="up-tombol">' + upTombol_("Berlakukan", "upBerlakukan()", "up-utama", "up-berlakukan", upSibuk_() || UP_COBA.memuat || UP_H.muat.hitung || UP_H.galat.hitung || !(C.dicoba || []).length) + '</div>' : "") + '</section>';
}
/** Angka yang pernah diganti dari layar, terbaru dulu: [mulai, kunci, angka, angka sebelumnya, waktu]. */
function upRiwayatAturan_(D) {
  const a = (D.berlakukan && D.berlakukan.riwayat) || []; if (!a.length) return "";
  return '<section class="up-kotak up-blok" id="up-riwayat-aturan"><h2>Yang pernah diganti</h2>' + upTabelKecil_("up-t-riwayat", "", ["Aturan", "Dari", "Menjadi", "Mulai"], a.map(function (x) { return [upEsc_((upAturanSatu_(x[1]) || [x[1], x[1]])[1]) + '<small>' + upEsc_(upTgl_(String(x[4]).slice(0, 10))) + '</small>', upAturanTeks_(x[1], x[3]), upAturanTeks_(x[1], x[2]), upEsc_(upPeriodeNama_(x[0]))]; })) + '</section>';
}
/** Yang dikirim angka yang SUDAH dicoba (hasilnya tampil di layar), bukan yang sedang diketik. Mulai periodenya sengaja kosong: salah pilih berarti gaji yang salah. */
function upBerlakukan() {
  const H = UP_H, D = H.hitung, X = UP_COBA, C = X.hasil, B = D && D.berlakukan; if (!C || !B || !B.boleh || !(C.dicoba || []).length || X.memuat || upSibuk_() || H.muat.hitung || H.galat.hitung) return;
  if (!(B.pilihan || []).length) { X.pesan = "Belum ada periode yang aturannya bisa diganti."; upGambar_(); return; }
  const isi = {}, beda = C.ringkas.baru - D.ringkas.baru; C.dicoba.forEach(function (k) { isi[k] = C.aturan[k]; });
  rjdKartu_({ id: "up-k-aturan", judul: "Berlakukan aturan ini", siapa: C.dicoba.map(function (k) { return '<b>' + upEsc_((upAturanSatu_(k) || [k, k])[1]) + '</b>: ' + upAturanTeks_(k, D.aturan[k]) + ' menjadi ' + upAturanTeks_(k, C.aturan[k]); }).join("<br>"),
    ket: "Dengan data " + upPeriodeNama_(H.per) + ", jumlah gajinya " + (Math.abs(beda) < 1 ? "tetap " + upRp_(D.ringkas.baru) : (beda < 0 ? "turun " : "naik ") + upRp_(Math.abs(beda)) + ", dari " + upRp_(D.ringkas.baru) + " menjadi " + upRp_(C.ringkas.baru)) + ". Yang berubah hanya gaji mulai periode yang dipilih dan seterusnya; yang sudah dibayar tidak berubah. Kalau angka ini tertulis di Dokumen & Aturan, betulkan juga di sana.",
    isian: [{ nama: "mulai", label: "Mulai periode", jenis: "pilih", pilihan: [["", "Pilih dulu"]].concat(B.pilihan.map(function (p) { return [p[0], upPeriodeNama_(p[0]) + (p[1] ? " (" + upAngka_(p[1]) + " slip belum dibayar)" : "")]; })) }], tombol: "Berlakukan", utama: true,
    kirim: function (v) { return upKirim_("berlakukanAturanGaji", { aturan: isi, mulai: v.mulai }, function (d) { if (UP_COBA === X) UP_COBA = upCobaBaru_(); return d.sudahTercatat || d.disimpan ? "Aturannya berlaku mulai " + upPeriodeNama_(d.mulai) + "." + (d.slip ? " " + upAngka_(d.slip) + " slip yang belum dibayar perlu diperbarui di halaman depan" + (d.mulai === UP_H.per ? "" : ", periode " + upPeriodeNama_(d.mulai)) + "." : "") : "Angkanya sudah berlaku, jadi tidak ada yang diubah."; }, null, "up-aturan"); } });
}

// ---------------------------------------------------------------- rekening
function upAturRek_() {
  const H = UP_H, B = H.bayar, R = UP_REK, sibuk = upSibuk_() || R.sibuk, O = H.orang; if (!B && !H.galat.bayar) return '<div class="rjd-muat up-muat"><span class="rjd-muat-teks">Mengambil rekening...</span><span class="rjd-muat-jahit"></span></div>'; if (!B) return "";
  const ada = O.filter(function (o) { return upCara_(o).rek; }).length, tampil = O.filter(function (o) { return !R.belum || !upCara_(o).rek; });
  let h = '<div class="up-bar"><p class="up-redup">' + (B.rekeningGalat ? upEsc_(B.rekeningGalat) : upAngka_(ada) + ' dari ' + upAngka_(O.length) + ' orang sudah punya rekening. Yang tampil hanya empat angka terakhirnya; nomor lengkapnya dipakai membuat berkas payroll BCA.') + '</p><div class="up-saring">' + upCariHtml_("up-rek-cari") + '</div></div>' +
    '<section class="up-kotak up-blok up-tempel"><h2>Tempel banyak sekaligus</h2>' + (R.tempel ? '<label class="up-redup" for="up-rek-teks">Satu orang satu baris: nama, nomor rekening, nama di rekening, bank. Dua yang terakhir boleh kosong kalau namanya sama dan banknya BCA.</label><textarea id="up-rek-teks" rows="6" spellcheck="false" autocomplete="off" oninput="upRekTeks(this.value)"' + (sibuk ? " disabled" : "") + '>' + upEsc_(R.teks) + '</textarea><div id="up-rek-hasil">' + upRekHasil_() + '</div>' : '<p class="up-redup">Dari Excel atau WhatsApp, diperiksa dulu sebelum disimpan. ' + upTombol_("Tempel daftar", "upRekTempel()", "up-kecil", "up-rek-tempel", sibuk) + '</p>') + '</section>';
  if (!O.length) return h + '<div class="up-kosong up-kotak">Belum ada orang di periode ini.</div>';
  return h + '<section class="up-kotak up-jb up-rekening" data-grup="r"><h2>' + upEsc_(upPeriodeNama_(H.per)) + ' <label><input type="checkbox" id="up-rek-belum" onchange="UP_REK.belum = this.checked; upGambar_()"' + (R.belum ? " checked" : "") + '> hanya yang belum ada</label></h2>' + tampil.map(function (o) {
    const c = upCara_(o), r = c.rek; return '<div data-nama="' + upEsc_(o.nama.toLowerCase()) + '" data-k="' + upEsc_(o.k) + '"><span><b>' + upEsc_(o.nama) + '</b><small>' + (r ? upRekTeks_(r) + (r.atasNama && upKunciNama_(r.atasNama) !== upKunciNama_(o.nama) ? ", a.n. " + upEsc_(r.atasNama) : "") : c.cara && !upLewatBank_(c) ? "dibayar " + upEsc_(c.cara.toLowerCase()) : '<span class="up-kurang">belum diisi</span>') + '</small></span>' +
      (c.idSlip ? '<span class="up-tombol">' + upTombol_(r ? "Ubah" : "Isi", "upIsiRek('" + upJs_(o.k) + "')", "up-kecil", "", sibuk) + (r ? upTombol_("Hapus", "upHapusRek('" + upJs_(o.k) + "')", "up-kecil up-bahaya", "", sibuk) : "") + '</span>' : '<small>bisa diisi sesudah slip pertamanya dibuat</small>') + '</div>';
  }).join("") + (tampil.length ? "" : '<p class="up-redup">Semuanya sudah punya rekening.</p>') + '</section><div class="up-kosong up-kotak up-tanpa-cari hidden">Tidak ada nama yang cocok.</div>';
}
function upRekHasil_() {
  const R = UP_REK, H = R.hasil, sibuk = upSibuk_() || R.sibuk, tulis = H && !H.galat ? H.baru.length + H.ganti.length : 0; let h = "";
  if (H && H.galat) h = '<p class="up-galat" id="up-rek-galat" role="status">' + upEsc_(H.galat) + '</p>';
  else if (H) h = '<ul class="up-rek-daftar" id="up-rek-periksa" role="status">' + [[H.baru.length, "rekening baru: " + H.baru.join(", ")], [H.ganti.length, "diganti nomornya atau namanya: " + H.ganti.join(", ")], [H.sama, "sudah sama, tidak ditulis lagi"], [H.takDikenal.length, "namanya tidak ada di daftar slip, jadi dilewati: " + H.takDikenal.join(", "), 1], [H.ditolak.length, "ditolak: " + H.ditolak.map(function (x) { return x[0] + " (" + x[1] + ")"; }).join("; "), 1],
    [H.takTerbaca.length, "baris tidak terbaca: " + H.takTerbaca.join("; "), 1]].filter(function (x) { return x[0]; }).map(function (x) { return '<li' + (x[2] ? ' class="awas"' : "") + '><b>' + x[0] + '</b> ' + upEsc_(x[1]) + '</li>'; }).join("") + '</ul>';
  return h + '<div class="up-tombol">' + upTombol_("Tutup", "upRekTempel()", "", "up-rek-tutup", sibuk) + upTombol_(R.sibuk ? "Memeriksa..." : "Periksa dulu", "upRekPeriksa()", tulis ? "" : "up-utama", "up-rek-cek", sibuk || !R.teks.trim()) + (tulis ? upTombol_("Simpan " + upAngka_(tulis) + " rekening", "upRekSimpan()", "up-utama", "up-rek-simpan", sibuk) : "") + '</div>';
}
function upRekTempel() { const R = UP_REK; if (upSibuk_() || R.sibuk) return; R.tempel = !R.tempel; R.teks = ""; R.hasil = null; upGambar_(); const t = document.getElementById("up-rek-teks"); if (t) t.focus(); }
/** Isinya berubah = hasil periksa yang lama tidak berlaku, jadi tombol Simpannya hilang. Hanya bagian hasilnya yang digambar lagi; kotak yang sedang diketik tidak disentuh. */
function upRekTeks(v) { const R = UP_REK, kosong = !R.teks.trim(); R.teks = v; if (R.hasil || kosong !== !v.trim()) { R.hasil = null; upIsi_("up-rek-hasil", upRekHasil_()); } }
function upRekPeriksa() {
  const R = UP_REK, teks = R.teks; if (R.sibuk || upSibuk_() || !teks.trim()) return; const usai = function (h) { R.sibuk = false; if (UP_REK !== R) return; if (R.teks === teks) R.hasil = h; upGambar_(); }; R.sibuk = true; R.hasil = null; upGambar_();
  return upKirimServer_("simpanRekeningGaji", { teks: teks, periksa: true }).then(usai, function (e) { usai({ galat: upPesanGagal_(e) }); });
}
function upRekSimpan() {
  const R = UP_REK, H = R.hasil; if (!H || H.galat || R.sibuk || upSibuk_() || !(H.baru.length + H.ganti.length)) return;
  return upKirim_("simpanRekeningGaji", { teks: R.teks }, function (d) { const lewat = d.takDikenal.length + d.ditolak.length + d.takTerbaca.length; R.hasil = null; if (!lewat) { R.teks = ""; R.tempel = false; } return upAngka_(d.ditulis) + " rekening tersimpan." + (lewat ? " " + upAngka_(lewat) + " baris dilewati; betulkan di tempelannya, lalu periksa lagi." : ""); }, UP_SLIP);
}
