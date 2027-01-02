/**
 * simpro-laporan-harian.js -- halaman /p/laporan-harian.html: isi laporan harian karyawan, melihat saja (25 Des 2026, opsi A + tabel, pilihan Femri).
 * Butuh gs >= @549 (laporan-harian.js: getLaporanHarian, getLaporanPerOrder). Mengisi lewat AppSheet (tampil sesudah salinan malamnya), atau lewat
 * simpro-isi-laporan.js untuk lokasi yang sudah pindah ke SIMPRO (tampil seketika).
 *
 * Enam tab: Per hari (siapa melapor apa, siapa belum), Kehadiran (absensi AppSheet disandingkan dengan laporannya, butuh gs dengan kehadiran.js), Kurang lapor (yang sudah disetor line tapi proses
 * jahitnya belum semua dilaporkan, per periode gaji; butuh gs dengan kurang-lapor.js), Produktivitas (dari jam kerja tiap line, berapa yang
 * jadi barang; butuh gs dengan produktivitas.js; staf hanya sampai tingkat line, disaring server), Per order (kira-kira selesai kapan dan apa yang tersisa, per order atau per
 * line, butuh gs dengan sisa-kerja.js; di bawahnya tiap proses order berjalan dibanding potongan dan yang sudah dikirim), Tabel (kolom arsip apa
 * adanya, seperti daftar di AppSheet). Selain tab Tabel semuanya punya tombol "Lihat di tabel" yang membuka tab Tabel dengan saringannya sudah terisi.
 *
 * BARISNYA DISIMPAN PER TANGGAL (HARI_). Yang diminta ke server hanya tanggal yang belum pernah dimuat, jadi pindah hari dan pindah tab tidak menunggu lagi.
 * Tanggal yang sudah dimuat tetapi kosong juga dicatat: "tidak ada laporan" dan "belum dimuat" dua hal yang berbeda, dan yang kedua tidak pernah ditampilkan
 * sebagai yang pertama.
 *
 * "Belum lapor" = melapor dalam 7 hari sebelumnya, tapi tidak di hari itu; hanya orang yang aktif di SD Master Operator (siswa PKL tidak), dan tidak dihitung
 * di hari libur. Kalau masternya kosong, daftarnya tidak ditampilkan: lebih baik diam daripada menuduh. Sejak ada absensinya, daftar itu dipecah jadi "masuk, belum
 * lapor" dan "tidak masuk" (belumHari); yang lama tinggal cadangan kalau absensinya gagal dimuat.
 *
 * Kerangkanya disusun berkas ini seperti simpro-mesin.js, karena template tidak punya cabang untuk rute ini. Semua kelas berawalan lh- dan dikurung .lh-app.
 */
const LH_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const LH_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";
let LH_ID_TOKEN = null;

// ---------- kerangka ----------
function lhEl_(id) { return document.getElementById(id); }
function lhPasangKerangka_() {
  if (lhEl_("lh-wrap")) return;
  // Tautan Produksi menandai menu staf; yang tidak tertulis di sini dilengkapi rjdSusunMenu_ (simpro-global.js)
  const menu = [["/", "Beranda"], ["/p/dashboard.html", "Dashboard"], ["/p/order-list.html", "Orderan"], ["/p/produksi.html", "Produksi"], ["/p/pengiriman.html", "Pengiriman"], ["/p/mesin.html", "Mesin"],
    ["/p/laporan-harian.html", "Laporan Harian", true], ["/p/invoice.html", "Invoice"], ["/p/kas.html", "Buku Kas"], ["/p/tracking.html", "Portal Klien"]];
  const div = document.createElement("div");
  div.innerHTML =
    '<div class="bg-canvas"><div class="bg-gradient"></div><div class="float-shape s1"></div><div class="float-shape s2"></div></div>' +
    '<div class="db-header"><a class="logo" href="/"><span class="navy">RJD</span><span class="terra">APPAREL</span><span class="dot"></span><span class="rjd-nama-sistem">SIMPRO</span></a>' +
    '<div class="db-nav-actions"><button class="db-nav-cta hidden" id="lh-nav-logout" type="button">Keluar</button>' +
    '<details class="rjd-menu"><summary aria-label="Menu halaman" class="db-nav-icon-btn rjd-menu-btn" title="Menu halaman">' +
    '<svg fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M3 12h18"/><path d="M3 18h18"/></svg></summary>' +
    '<div class="rjd-menu-panel">' + menu.map(function (m) { return '<a href="' + m[0] + '"' + (m[2] ? ' class="rjd-active"' : "") + '>' + m[1] + '</a>'; }).join("") +
    '<hr class="rjd-menu-divider"/><button class="rjd-menu-logout" id="lh-menu-logout" type="button">Keluar</button></div></details></div></div>' +
    '<div class="lh-wrap" id="lh-wrap">' +
    '<div class="lh-kotak-login hidden" id="lh-login-box"><h2>Masuk dulu</h2><p>Halaman ini untuk staf produksi RJD Apparel. Cukup sekali: perangkat ini tetap masuk selama dipakai.</p>' +
    '<p class="lh-login-galat hidden" id="lh-login-pesan"></p><button class="il-pintu" id="lh-pintu-pin" type="button">Isi laporan dengan nama dan PIN</button><div id="lh-google-btn"></div></div>' +
    '<div class="lh-app hidden" id="lh-app"></div></div>';
  const frag = document.createDocumentFragment();
  while (div.firstChild) frag.appendChild(div.firstChild);
  document.body.insertBefore(frag, document.body.firstChild);
  const lapis = document.createElement("div"); lapis.id = "lh-lapis"; lapis.className = "lh-app"; document.body.appendChild(lapis);
  lhEl_("lh-nav-logout").addEventListener("click", lhLogout);
  lhEl_("lh-menu-logout").addEventListener("click", lhLogout);
  lhEl_("lh-pintu-pin").addEventListener("click", function () { ilMulai_(); });
}
function lhShow_(id) { ["lh-login-box", "lh-app"].forEach(function (x) { lhEl_(x).classList.toggle("hidden", x !== id); }); }

// ---------- sesi (pola Mesin; sesi perangkatnya diurus simpro-global.js) ----------
function lhBacaSesi_() {
  try { const raw = localStorage.getItem("db_session"); if (!raw) return null; const d = JSON.parse(raw); if (!d.exp || d.exp * 1000 <= Date.now()) return null; return d.token; } catch (e) { return null; }
}
function lhSimpanSesi_(token) {
  try { const p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); localStorage.setItem("db_session", JSON.stringify({ token: token, exp: p.exp })); } catch (e) { /* private mode */ }
}
function lhTampilLogin_(pesan) {
  lhShow_("lh-login-box");
  const p = lhEl_("lh-login-pesan"); p.textContent = pesan || ""; p.classList.toggle("hidden", !pesan);
  lhEl_("lh-nav-logout").classList.add("hidden");
  if (lhPasangTombolGoogle_() || lhEl_("lh-gsi")) return;
  const s = document.createElement("script");
  s.id = "lh-gsi"; s.src = "https://accounts.google.com/gsi/client"; s.async = true;
  s.onload = function () { if (!LH_ID_TOKEN) lhPasangTombolGoogle_(); };
  document.head.appendChild(s);
}
function lhHandleGoogleLogin(response) { LH_ID_TOKEN = response.credential; lhSimpanSesi_(response.credential); lhMulai(); }
function lhPasangTombolGoogle_() {
  if (typeof google === "undefined" || !google.accounts) return false;
  google.accounts.id.initialize({ client_id: LH_OAUTH_CLIENT_ID, callback: lhHandleGoogleLogin });
  const t = lhEl_("lh-google-btn"); if (t && !t.childNodes.length) google.accounts.id.renderButton(t, { theme: "outline", size: "large", width: 260 });
  return true;
}
function lhLogout() {
  LH_ID_TOKEN = null; try { localStorage.removeItem("db_session"); } catch (e) { /* private mode */ }
  if (typeof google !== "undefined" && google.accounts) google.accounts.id.disableAutoSelect();
  if (typeof lhKosongkan_ === "function") lhKosongkan_();
  if (typeof ilKosongkan_ === "function") ilKosongkan_();
  lhTampilLogin_("");
}
function lhMulai() { if (typeof rjdJagaHalaman === "function") rjdJagaHalaman(LH_ID_TOKEN, LH_API_URL, lhMulaiIsi_); else lhMulaiIsi_(); }
function lhMulaiIsi_() { lhEl_("lh-nav-logout").classList.remove("hidden"); lhShow_("lh-app"); lhBuka_(); }

// ---------- API ----------
function lhKirim_(action, payload) {
  return fetch(LH_API_URL, { method: "POST", body: JSON.stringify({ idToken: LH_ID_TOKEN, action: action, payload: payload || {} }) })
    .then(function (r) { return r.text(); }).then(null, function () { throw new Error("Sambungan ke server terputus."); })
    .then(function (teks) {
      let d; try { d = JSON.parse(teks); } catch (e) { throw new Error("Jawaban server tidak terbaca."); }
      if (!d || !d.success) throw new Error((d && d.error) || "Permintaan ditolak server.");
      return d;
    });
}

// ============================================================ layar
(function () {
"use strict";
const e = s => String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"), $ = s => document.querySelector(s), lebar = () => innerWidth >= 1000, A = n => Number(n || 0).toLocaleString("id-ID"), jml = r => r.reduce((a, x) => a + x.out, 0);
const G = { bawah: "m6 9 6 6 6-6", kiri: "m15 6-6 6 6 6", kanan: "m9 6 6 6-6 6", cari: "M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14M20 20l-4-4", tutup: "M6 6l12 12M18 6L6 18" };
const ik = (n, u = 16) => `<svg aria-hidden="true" width="${u}" height="${u}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${G[n]}"/></svg>`;

/* ---------- tanggal ---------- */
const NH = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"], NHP = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"], BL = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const BLP = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"], ISO = /^\d{4}-\d\d-\d\d$/, BLN = /^\d{4}-\d\d$/;
const ms = t => Date.parse(t + "T00:00:00Z"), geser = (t, n) => new Date(ms(t) + n * 864e5).toISOString().slice(0, 10), hariKe = t => new Date(ms(t)).getUTCDay(), deret = (a, b) => { const o = []; for (let t = a; t <= b; t = geser(t, 1)) o.push(t); return o; };
const thn = t => t.slice(0, 4) === S.hariIni.slice(0, 4) ? "" : " " + t.slice(0, 4), tg = t => `${+t.slice(8)} ${BL[t.slice(5, 7) - 1]}${thn(t)}`, hr = t => `${NH[hariKe(t)]} ${tg(t)}`, hrp = t => `${NHP[hariKe(t)]}, ${+t.slice(8)} ${BL[t.slice(5, 7) - 1]} ${t.slice(0, 4)}`;
const jam = b => b.m === null ? "" : ("0" + Math.floor((b.m % 1440 + 1440) % 1440 / 60)).slice(-2) + "." + ("0" + (b.m % 60 + 60) % 60).slice(-2);
/* diisi di hari lain: tanggalnya ikut disebut */
const kapan = b => { const j = jam(b), h = b.m === null ? 0 : Math.floor(b.m / 1440); return h ? `${j}, ${tg(geser(b.t, h))}` : j; };

/* ---------- keadaan ---------- */
/* ov = tampilan tab Per order (po, ln); oas = tampilan asal order yang dibuka dari Per line; oda = ordernya dipilihkan halaman, bukan orangnya; osm = semua proses tersisa; sk = jawaban getSisaKerja, skm, skg, skb = sedang diminta, sebab gagalnya, minta dihitung ulang. pv, pw, pt, pz = tampilan (hari, minggu, per), minggu (tanggal hari pertamanya), hari, dan periode ("2026-12") di tab Produktivitas; qm, qg, qs = seperti pm, pg, ps untuk yang bulanan; pl = line yang orangnya dibuka; pb, pn = daftar yang perlu dilihat; pm, pg, ps = sedang diminta, sebab gagalnya, minta dihitung ulang. hv, ht, hp, hu + ha = tampilan, hari, periode, dan urutan di tab Kehadiran; hb = daftar yang sedang dibuka; hm = permintaan absensi yang berjalan; hg = sebab gagalnya. tgl = hari di tab Per hari; pas = saringan persis dari tombol "Lihat di tabel" (Sri bukan Sri Rahayu), dilepas begitu kotak carinya diketik; basi = Perbarui gagal, yang tampil isi lama; rg = rentang di tab Tabel ("7", "14", "30", "90", "2026-11", atau satu tanggal); od = order terbuka; md = kartu; pop = pilihan melayang; n = baris tabel yang digambar */
const AWAL = () => ({ hariIni: "", akhir: "", isi: "", master: true, tab: "hari", tgl: "", rg: "", lok: "", dv: "", po: "", q: "", pas: null, grp: null, hap: 0, nm: "", pr: "", sz: "", rgb: 0, cs: "", dari: "hari", hidup: "", unduh: 0, rekon: "", uk: "t", ua: -1, buka: "", bl: 0, od: "", md: null, pop: null, n: 40, muat: 0, galat: "", basi: "", order: null, orderMuat: false, orderSegar: false, orderGalat: "", waktu: 0, sesi: 0, hv: "hari", ht: "", hp: "", hu: "n", ha: 1, hb: "", hk: "l", rk: "", mu: "m", ma: 1, hm: 0, hg: "", pv: "minggu", pw: "", pt: "", pz: "", pl: "", pk: "l", pu: "r", pa: 1, pb: "", pn: 0, pm: 0, pg: "", ps: 0, qm: 0, qg: "", qs: 0, ov: "po", oas: "", oda: 0, osm: 0, sk: null, skm: 0, skg: "", skb: 0, kp: "", kl: "", kb: null, km: 0, kg: "", ks: 0, snk: null });
let S = AWAL(), HARI_ = {}, AKTIF = {}, LIBUR = {}, KURANG = {}, jejak = false, terkunci = false;   // HARI_[tanggal] = barisnya ([] = sudah dimuat, kosong); KURANG = tanggal yang tidak terbaca semua
const BARIS = {}; let nomor = 0, versi = 0, terurut = { k: "", r: [] };   // versi naik tiap datanya berubah; terurut = isi rentang yang sudah diurutkan
const nPO = id => { const i = String(id).indexOf("/"); return !id ? "Tanpa order" : i === -1 ? id : id.slice(i + 1) || id; }, sama = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const kel = (r, f) => { const m = new Map(); r.forEach(x => { const k = f(x); m.has(k) ? m.get(k).push(x) : m.set(k, [x]); }); return [...m]; };

/* ---------- server ---------- */
function lhTerima(d) {
  versi++;
  S.hariIni = d.hariIni; if (d.akhir > S.akhir) S.akhir = d.akhir; if (d.isi > S.isi) S.isi = d.isi; if (d.aktif) d.aktif.forEach(i => { AKTIF[d.kamus.n[i]] = 1; }); else S.master = false;
  deret(d.dari, d.sampai).forEach(t => { (HARI_[t] || []).forEach(b => delete BARIS[b.id]); HARI_[t] = []; if (d.terpotong) KURANG[t] = 1; }); d.libur.forEach(t => { LIBUR[t] = 1; });
  S.hidup = d.hidup || ""; S.unduh = d.unduh || 0; S.rekon = d.rekon; lhBarisJawab(d, "Arsip").forEach(b => HARI_[b.t].push(b));
}
const daftarkan = b => { b.id = ++nomor; return BARIS[b.id] = b; };
/** Baris jawaban server jadi baris halaman. uid = nomor laporan AppSheet; sim = diisi di SIMPRO; ket = sudah tidak dihitung, dan sebabnya. */
function lhBarisJawab(d, src) {
  const k = d.kamus; return d.baris.map(x => { const b = { t: d.tanggal[x[0]], n: k.n[x[1]], l: k.l[x[2]], d: k.d[x[3]], po: k.po[x[4]], br: k.br[x[5]], ar: k.ar[x[6]], st: k.st[x[7]], pr: k.pr[x[8]], w: k.w[x[9]], sz: k.sz[x[10]], out: x[11], ol: k.ol[x[12]], m: x[13], cat: k.cat[x[14]], ref: x[15] || "", uid: x[16] || "", ket: x[17] || "", sim: typeof x[15] === "string" && !!x[15] }; b.src = b.sim ? "SIMPRO" : src;
    b.u = ms(b.t) / 6e4 + Math.max(0, Math.min(1439, b.m || 0)); b.rekon = b.n === S.rekon; b.cari = [b.n, b.po, b.pr, b.w, b.sz, b.l, b.d, b.st, b.ar, b.cat].join(" ").toLowerCase(); return daftarkan(b); });
}
/** Memuat tanggal yang belum ada di antara dari..sampai (paling panjang 93 hari sekali minta, batas server). Yang sedang diminta tidak diminta dua kali. */
const JALAN = {};
function butuh(dari, sampai) {
  if (sampai > S.hariIni) sampai = S.hariIni; const belum = deret(dari, sampai).filter(t => !HARI_[t]); if (!belum.length) return null;
  const a = belum[0], z = belum[belum.length - 1], k = a + z; if (JALAN[k]) return JALAN[k];
  const sesi = S.sesi; S.muat++; S.galat = "";
  return JALAN[k] = lhKirim_("getLaporanHarian", { dari: a, sampai: z }).then(d => { if (sesi === S.sesi) lhTerima(d); }, g => { if (sesi === S.sesi) S.galat = g.message; }).then(() => { delete JALAN[k]; if (sesi !== S.sesi) return; S.muat--; lhGambar(); });
}
const lengkap = (a, b) => deret(a, b > S.hariIni ? S.hariIni : b).every(t => HARI_[t]);
/** Pertama kali dan tombol Perbarui: semuanya dari awal, pilihan orangnya (tab, saringan, tanggal) dipertahankan. */
function muatAwal() {
  const sesi = ++S.sesi; Object.keys(LIHAT).forEach(k => { if (LIHAT[k].m) delete LIHAT[k]; }); S.muat = 1; S.galat = S.basi = S.hg = S.pg = S.qg = S.skg = S.kg = ""; S.hm = S.pm = S.qm = S.skm = S.km = 0; KR_ = S.tab === "kurang" && KR_[S.kp] ? { [S.kp]: KR_[S.kp] } : {}; S.ks = S.hariIni ? 1 : 0; HJ_ = {}; if (S.tab === "order") S.skb = 1; else S.sk = null; { const buka = S.tab === "prod", q = pdPer(); if (PQ_) { S.qs = 1; if (buka && q) muatProd(1); else PQ_ = null; } if (PD_) { S.ps = 1; if (buka && !q) muatProd(); else PD_ = null; } } S.orderMuat = false; if (S.order) { S.orderSegar = true; if (S.tab === "order") muatOrder(); else S.order = null; } lhGambar();
  lhKirim_("getLaporanHarian", {}).then(d => {
    if (sesi !== S.sesi) return; HARI_ = {}; HD_ = {}; AKTIF = {}; LIBUR = {}; KURANG = {}; [BARIS, LIHAT].forEach(o => Object.keys(o).forEach(k => delete o[k])); S.akhir = S.isi = ""; S.master = true; S.waktu = Date.now(); if (S.md && S.md[0] !== "proses") S.md = null; S.buka = ""; lhTerima(d);
    if (!S.tgl) S.tgl = S.akhir || S.hariIni; if (!S.rg) S.rg = "7";
  }, g => { if (sesi === S.sesi) S[S.hariIni ? "basi" : "galat"] = g.message; }).then(() => { if (sesi !== S.sesi) return; S.muat--; lhGambar(); });
}
/* ---------- Sinkron sekarang (31 Des 2026, sinkron-laporan.js di server) ---------- */
/* Laporan yang diketik di AppSheet disalin ke arsip saat itu juga. Hanya pemilik dan admin yang melihat tombolnya (body[data-peran]); yang menolak servernya. S.snk = null / { m: 1 } sedang jalan /
   { t: hasilnya } / { t: sebab gagalnya, g: 1 }. Hasilnya menetap di bawah judul sampai ditekan lagi: orangnya sering sudah menggulir ke bawah selama menunggu. */
function gambarSinkron() {
  const x = S.snk || {}, p = lhEl_("lh-snk"); if (!p) return; document.querySelectorAll('.lh-app [data-lh="sinkron"]').forEach(b => { const t = x.m ? "Menyinkronkan" : "Sinkron sekarang"; b.disabled = !!x.m; if (b.textContent !== t) b.textContent = t; });
  pasang(p, e(x.m ? "Mengambil laporan dari AppSheet, bisa sampai satu menit." : x.t || "")); p.classList.toggle("lh-red", !!x.g);
}
function kataSinkron(d) {
  const h = d.hasil, n = [[h.baru, "laporan baru"], [h.ubah, "diubah"], [h.hapus, "dihapus"], [h.pulih, "dikembalikan"]].filter(x => x[0]).map(x => A(x[0]) + " " + x[1]).join(", "), t = h.tunda || {};
  return `Sinkron pukul ${d.jam.replace(":", ".")}: ${n || "sudah sama dengan AppSheet, tidak ada yang baru"}.` + (t.ubah ? ` ${A(t.ubah)} laporan berubah sekaligus, dibiarkan untuk salinan malam.` : "") + (t.hapus ? ` ${A(t.hapus)} laporan tidak ditemukan di AppSheet, dibiarkan untuk salinan malam.` : "");
}
/** Sesudah berhasil isinya selalu dimuat ulang, juga kalau tidak ada yang baru: bisa jadi orang lain baru saja menekannya. Kartu yang sedang terbuka tidak ditutup, muat ulangnya menunggu. */
function sinkron(tombol) {
  const milik = S; if (S.snk && S.snk.m) return; S.snk = { m: 1 }; gambarSinkron();
  const bebas = () => !S.md && !kartuTanya() && !(window.ilTerbuka_ && ilTerbuka_()), muat = () => { if (S !== milik) return; if (bebas()) muatAwal(); else setTimeout(muat, 400); };
  lhKirim_("sinkronLaporan").then(d => ({ t: kataSinkron(d) }), g => ({ g: 1, t: "Belum tersinkron. " + g.message + (/terputus|tidak terbaca/.test(g.message) ? " Tekan lagi, laporannya tidak akan dobel." : "") }))
    .then(x => { if (S !== milik) return; S.snk = x; gambarSinkron(); if (document.activeElement === document.body && tombol.getClientRects().length) tombol.focus({ preventScroll: true }); if (!x.g) muat(); });
}
function muatOrder() {
  if (S.orderMuat) return; const sesi = S.sesi, segar = S.orderSegar; S.orderMuat = true; S.orderGalat = "";
  lhKirim_("getLaporanPerOrder", segar ? { segar: true } : {}).then(d => { if (sesi !== S.sesi) return; S.order = susunOrder(d); S.orderSegar = false; if (S.md && S.md[0] === "proses") S.md = null; }, g => { if (sesi === S.sesi) S[S.order ? "basi" : "orderGalat"] = g.message; })
    .then(() => { if (sesi !== S.sesi) return; S.orderMuat = false; lhGambar(); });
}
function susunOrder(d) {
  const K = d.kamus, a = d.order.map((o, io) => { const it = o.item.map((x, ix) => Object.assign({}, x, { pr: x.pr.map((p, ip) => ({ d: K.d[p[0]], pr: K.p[p[1]], n: p[2], jenis: p[3], kurang: p[4], sz: p[5], org: (d.orang[io][ix][ip] || []).map(q => ({ n: K.n[q[0]], l: K.l[q[1]], q: q[2], t: q[3] })) })) })), t = f => it.reduce((s, x) => s + f(x), 0);
    return Object.assign({}, o, { item: it, pt: t(x => x.pt), kirim: t(x => x.kirim), luar: t(x => x.luar), merah: t(x => x.pr.filter(p => p.kurang).length) }); });
  return { waktu: d.waktu, a: a.sort((x, y) => y.merah - x.merah || y.kirim - x.kirim || (x.tgl < y.tgl ? 1 : -1)) };
}

/* ---------- potongan kecil ---------- */
const pil = (a, isi, on) => `<button type="button" class="lh-pil${on ? " lh-on" : ""}" data-lh="pop" data-v="${a}" aria-haspopup="true"><span>${e(isi)}</span>${ik("bawah")}</button>`;
const kosong = (t, k = "Coba tanggal lain atau hapus saringannya.") => `<div class="lh-ksg"><b>${t}</b>${k}</div>`, tunggu = t => `<div class="lh-ksg lh-muat" role="status"><b>${t}</b><i></i></div>`;
const gagal = (t, a) => `<div class="lh-ksg" role="alert"><b>Datanya belum bisa dimuat</b>${e(t)}<button type="button" class="lh-btn" data-lh="${a}">Coba lagi</button></div>`;
const keTabel = isi => `<button type="button" class="lh-lagi" data-lh="ketabel" data-v="${e(JSON.stringify(isi))}">Lihat di tabel</button>`;
const oleh = b => !b.ol || sama(b.ol, b.n) ? "" : b.ol, setara = new Intl.Collator("id").compare;
const KOL = { pr: ["Proses", b => `<b>${e(b.pr)}</b>`, 24, "lh-lbg"], po: ["Order", b => e(nPO(b.po)), 20], w: ["Warna, ukuran", b => e([b.w, b.sz].filter(Boolean).join(", ")), 18], out: ["Output", b => A(b.out), 10, "lh-k"], ol: ["Diisi oleh", b => oleh(b) ? e(oleh(b)) : '<span class="lh-lun">sendiri</span>', 18], jam: ["Diisi", b => jam(b), 10, "lh-k"] };
const tabelKecil = (r, kol) => `<table><colgroup>${kol.map(k => `<col style="width:${k[2]}%">`).join("")}</colgroup><thead><tr>${kol.map(k => `<th scope="col" class="${k[3] || ""}">${k[0]}</th>`).join("")}</tr></thead><tbody>${r.map(b => `<tr data-lh="rinci" data-v="${b.id}" tabindex="0">${kol.map(k => `<td class="${k[3] || ""}">${k[1](b)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

/* ---------- tab Per hari ---------- */
/** null = belum bisa dijawab (seminggu sebelumnya belum dimuat, masternya kosong, hari libur). */
function belumLapor(t) {
  if (!S.master || LIBUR[t] || KURANG[t] || t > S.akhir || !lengkap(geser(t, -7), t)) return null;
  const ada = {}, akhir = {}; HARI_[t].forEach(b => { ada[b.n] = 1; }); deret(geser(t, -7), geser(t, -1)).forEach(h => HARI_[h].forEach(b => { if (AKTIF[b.n]) akhir[b.n] = b; }));
  return Object.keys(akhir).filter(n => !ada[n] && (!S.lok || akhir[n].l === S.lok)).sort(setara).map(n => ({ n: n, l: akhir[n].l, akhir: akhir[n].t }));
}
const barisR = b => `<button type="button" class="lh-r" data-lh="rinci" data-v="${b.id}"><b>${e(b.pr)}</b><i>${A(b.out)} pcs</i><small>${e([nPO(b.po), [b.w, b.sz].filter(Boolean).join(" ")].filter(Boolean).join(", "))}</small><small>${jam(b)}</small></button>`;
const blIsi = (b, t) => `<div class="lh-bel">${b.map(o => `<div><span>${e(o.n)} <span class="lh-lun">${e(o.l)}</span></span><span class="lh-lun">terakhir ${hr(o.akhir)}</span></div>`).join("")}<p>Melapor dalam 7 hari sebelumnya, tetapi tidak ada catatan untuk ${hr(t)}. Bisa juga karena tidak masuk.${t === S.akhir ? " Banyak yang mengisi keesokan harinya, dan itu baru tampil sesudah disalin nanti malam." : ""}</p></div>`;
/** Hari terdekat ke arah n yang ada laporannya atau hari kerja: Minggu dan libur tanpa laporan dilompati. "" = tidak ada lagi. */
function hariTetangga(t, n) { for (let x = geser(t, n), i = 0; x <= S.hariIni && i < 40; x = geser(x, n), i++) if (x > S.akhir ? (HARI_[x] || []).length : !HARI_[x] || HARI_[x].length || !LIBUR[x]) return x; return ""; }
function tabHari() {
  const T = S.tgl, L = lebar(), bisa = lengkap(T, T), semua = bisa ? HARI_[T] : [], r = semua.filter(b => !S.lok || b.l === S.lok), org = kel(r.filter(x => !x.rekon), x => x.n), lk = kel(r, x => x.l).sort((x, y) => setara(x[0], y[0])).map(([l, rl]) => [l, rl, kel(rl, x => x.n).sort((x, y) => setara(x[0], y[0]))]);
  if (L && !r.some(x => x.n === S.buka)) S.buka = lk.length ? lk[0][2][0][0] : "";
  const rows = lk.map(([l, rl, orang]) => `<div class="lh-g"><b>${e(l || "Tanpa lokasi")}</b><span>${orang.length} orang, ${rl.length} catatan</span></div>` + orang.map(([n, rn]) => { const on = S.buka === n; return `<button type="button" class="lh-r${L && on ? " lh-pilih" : ""}" data-lh="orang" data-v="${e(n)}" ${L ? `aria-pressed="${on}"` : `aria-expanded="${on}"`}><b>${e(n)}</b><i>${A(jml(rn))} pcs</i>${L ? "" : ik("bawah")}<small>${e([...new Set(rn.map(x => nPO(x.po)))].join(", "))}</small><small>${rn.length} catatan</small></button>${!L && on ? `<div class="lh-dlm">${rn.map(barisR).join("")}${keTabel({ q: n, pas: { n: n }, rg: T })}</div>` : ""}`; }).join("")).join("");
  const rn = r.filter(x => x.n === S.buka), kanan = L && rn.length ? `<div class="lh-kartu" id="lh-orang"><div class="lh-kj"><h2>${e(S.buka)}</h2><span>${e(rn[0].l)}, ${A(jml(rn))} pcs${new Set(rn.map(x => x.pr)).size > 1 ? " dari semua proses" : ""}</span></div>${tabelKecil(rn, [KOL.pr, KOL.po, KOL.w, KOL.out, KOL.ol, KOL.jam])}${keTabel({ q: S.buka, pas: { n: S.buka }, rg: T })}</div>` : "";
  const isi = !bisa ? S.galat ? gagal(S.galat, "ulang") : tunggu(`Memuat laporan ${hr(T)}`) : rows || kosong(LIBUR[T] ? "Hari libur, tidak ada laporan" : "Belum ada laporan", S.lok ? "Coba lokasi atau tanggal lain." : "Coba tanggal lain.");
  return `<div class="lh-alat"><div class="lh-tgl"><button type="button" data-lh="geser" data-v="-1" aria-label="Hari sebelumnya">${ik("kiri")}</button><button type="button" data-lh="pop" data-v="tgl" aria-haspopup="true">${L ? hrp(T) : hr(T)}</button><button type="button" data-lh="geser" data-v="1" aria-label="Hari berikutnya" ${hariTetangga(T, 1) ? "" : "disabled"}>${ik("kanan")}</button></div>${pil("lok", S.lok || "Lokasi", S.lok)}</div>
  <div class="lh-dk"><div class="lh-kiri">${belumHari(T, bisa)}<div class="lh-kartu" id="lh-melapor">${bisa ? `<div class="lh-kj"><h2>${org.length} orang melapor</h2><span>${r.length} catatan</span></div>` : ""}${isi}${bisa && r.length && T > S.akhir ? `<div class="lh-ket">${r.some(b => !b.sim) ? "Belum lengkap: yang ditulis sesudah sinkron terakhir belum tampil di sini." : "Baru yang mengisi lewat SIMPRO. Lokasi lain menyusul sesudah salinan malam."}</div>` : ""}${KURANG[T] ? ketKurang : ""}</div></div>${kanan}</div>`;
}
const ketKurang = '<div class="lh-ket lh-kun">Arsipnya terlalu panjang untuk dibaca sampai habis, jadi sebagian laporan di tanggal ini mungkin tidak tampil.</div>';

/* ---------- tab Kehadiran: absensi AppSheet disandingkan dengan laporan hariannya ---------- */
/* HD_[periode] = jawaban getKehadiran (kehadiran.js), sekali minta satu periode gaji; dipakai Harian, Rekap, kartu satu orang, dan kartu "belum lapor" di tab Per hari. Tiap orang tiap hari satu
   huruf: m masuk, M masuk di hari libur, b masuk belum lapor, t melapor tidak absen, x tidak masuk, l libur, - tidak dinilai, ? dan q absennya belum lengkap tersalin. Yang menilai server; di sini
   hanya dihitung dan digambar. d.telat hanya dikirim ke yang boleh melihat keterlambatan. */
const PERI = /^P\d{4}-\d\d$/, perDari = t => new Date(Date.UTC(+t.slice(0, 4), t.slice(5, 7) - (+t.slice(8) > 25 ? 0 : 1), 1)).toISOString().slice(0, 7), jendela = p => [geser(p + "-01", -1).slice(0, 7) + "-26", p + "-25"], namaPer = p => jendela(p).map(tg).join(" – ");
const jm = x => ("0" + Math.floor(x / 60)).slice(-2) + "." + ("0" + x % 60).slice(-2), lama = x => x < 60 ? x + " menit" : Math.floor(x / 60) + " jam" + (x % 60 ? " " + x % 60 + " menit" : "");
const HNAMA = { m: "masuk", b: "masuk, belum lapor", t: "melapor, tidak absen", x: "tidak masuk", l: "libur", o: "belum lengkap disalin" }, HKLS = { M: "m", "?": "o", q: "o", "-": "l" }, hkls = c => HKLS[c] || c, masuk = c => c === "m" || c === "M" || c === "b";
let HD_ = {}, HJ_ = {};
function muatHadir(p) {
  const k = p || "awal"; if (HJ_[k] || S.hg || (p && HD_[p])) return; const sesi = S.sesi; HJ_[k] = 1; S.hm++;
  lhKirim_("getKehadiran", p ? { periode: p } : {}).then(d => { if (sesi !== S.sesi) return; const li = {}; d.libur.forEach(i => { li[i] = 1; }); d.li = li; d.orang.forEach(o => { o.am = {}; o.a.forEach(x => { o.am[x[0]] = x; }); o.pm = {}; o.p.forEach(x => { o.pm[x[0]] = x; }); }); HD_[d.periode] = hiSusun(d); }, g => { if (sesi === S.sesi) S.hg = g.message; })
    .then(() => { if (sesi !== S.sesi) return; delete HJ_[k]; S.hm--; if (S.bl && !S.hb) S.hb = "b"; lhGambar(); });
}
/** Hari kerja lengkap terakhir yang ada orangnya; dibuka pertama kali di tiap periode. */
const hariBuka = d => { const ada = (i, c) => d.orang.some(o => c.includes(o.s[i])); for (const c of ["mb", "mbM"]) for (let i = d.hari.length - 1; i >= 0; i--) if (d.hari[i] <= d.utuh && ada(i, c)) return d.hari[i]; return d.hari[d.hari.length - 1] || ""; };
const hadirOrang = d => d.orang.filter(o => !S.lok || o.l === S.lok);
/** Hari sebelum atau sesudahnya yang ada absennya atau hari kerja; "" = tidak ada lagi. Yang jatuh di periode lain dibuka tanpa diperiksa dulu, kecuali Minggu. */
function hadirTetangga(n) { const d = HD_[S.hp]; if (!d || !S.ht) return ""; for (let t = geser(S.ht, n), i = 0; i < 40 && (t <= d.akhir || (t <= S.hariIni && hiAdaLembur(d, t))) && t >= "2025-04-26"; t = geser(t, n), i++) { const j = d.hari.indexOf(t); if (j === -1 ? hariKe(t) : !d.li[j] || d.orang.some(o => masuk(o.s[j]))) return t; } return ""; }
const absenAkhir = (d, o, i) => { for (let j = i - 1; j >= 0; j--) if (o.am[j]) return "terakhir " + hr(d.hari[j]); return o.u ? "terakhir " + hr(o.u) : ""; };

/** Daftar yang perlu ditindaklanjuti. hanya = tanda mana yang ditampilkan (tab Per hari memakai b, q, x); tetap = selalu terbuka (kolom kiri di laptop). */
function hadirPerlu(d, i, hanya, tetap) {
  const O = hadirOrang(d), k = d.periode + "|", susul = d.hari[i] === d.laporAkhir ? " Banyak yang mengisi keesokan harinya, dan itu baru tampil sesudah disalin nanti malam." : "";
  const G = [["b", "orang masuk, belum lapor", "lh-kun", o => "masuk " + jm(hiAm(d, o, i)[1]), "Sudah absen, tetapi belum ada laporan hariannya." + susul], ["t", "orang melapor, tidak absen", "lh-kun", o => o.pm[i][1] + " catatan", "Ada laporannya, jadi kemungkinan lupa absen."],
    ["q", "orang belum lapor", "lh-kun", o => absenAkhir(d, o, i), "Absensi tanggal ini belum selesai disalin, jadi belum ketahuan mereka masuk atau tidak." + susul], ["x", "orang tidak masuk", "", o => { const a = hiAlasan(d, o, i); return a ? hiKataAl(a).toLowerCase() : absenAkhir(d, o, i); }, "Biasanya absen, tetapi di tanggal ini tidak ada absen dan tidak ada laporan."]]
    .map(g => [O.filter(o => hiHuruf(d, o, i) === g[0]), ...g]).filter(g => g[0].length && hanya.includes(g[1]));
  return !G.length ? "" : `<div class="lh-kartu" id="lh-perlu">${G.map(([a, c, j, w, f, ket]) => { const on = tetap || S.hb === c, kpl = `<b class="${w}">${a.length} ${j}</b>`; return (tetap ? `<div class="lh-r">${kpl}</div>` : `<button type="button" class="lh-r" data-lh="hbuka" data-v="${c}" aria-expanded="${on}">${kpl}<i></i>${ik("bawah")}</button>`) + (on ? `<div class="lhk-org" data-c="${c}">${a.map(o => `<button type="button" data-lh="hmd" data-v="${k + d.orang.indexOf(o)}"><span>${e(o.n)} <span class="lh-lun">${e(o.l)}</span></span><span class="lh-lun">${f(o)}</span></button>`).join("")}<p>${ket}</p></div>` : ""); }).join("")}</div>`;
}
/** Kartu di atas daftar pelapor tab Per hari. Absensinya gagal dimuat = kembali ke daftar lama (blIsi), yang tidak tahu siapa yang masuk. */
function belumHari(T, bisa) {
  const d = HD_[perDari(T)], i = d ? d.hari.indexOf(T) : -1;
  if (d) return i === -1 || !bisa ? "" : hadirPerlu(d, i, "bqx", false);
  /* absensinya belum datang (terukur 20 sampai 26 detik) atau gagal dimuat: daftar lama yang tampil, supaya tidak ada yang hilang dari layar selama menunggu */
  const b = bisa ? belumLapor(T) || [] : [], t = !S.hg && bisa && !LIBUR[T] ? '<div class="lh-ket" role="status">Memuat kehadiran, bisa sampai setengah menit</div>' : "";
  return b.length || t ? `<div class="lh-kartu" id="lh-belum">${b.length ? `<button type="button" class="lh-r" data-lh="bl" aria-expanded="${!!S.bl}"><b class="lh-kun">${b.length} orang belum lapor</b><i></i>${ik("bawah")}</button>${S.bl ? blIsi(b, T) : ""}` : ""}${t}</div>` : "";
}

/* Pengurutan dan kelompok dua tabel Kehadiran (31 Des 2026). S.hk dan S.rk = kelompok Harian dan Rekap, isinya kunci KELOMPOK (orang di sini pun punya .l dan .d); S.mu + S.ma = urutan Harian.
   Orang tanpa nilai ("tidak ada laporan", belum absen pulang) selalu di bawah, ke arah mana pun diurutkan: menaruhnya di atas akan terbaca sebagai yang paling kecil. */
const HK = ["l", "d", "ld", ""], MURUT = { n: ["Nama", 1], m: ["Masuk", 1], p: ["Pulang", 1], k: ["Laporan", -1], c: ["Catatan", -1] };
const pilKel = (k, v, biasa) => pil(k, v ? "Kelompok: " + KELOMPOK[v][0].toLowerCase().replace(" dan ", ", ") : "Tanpa kelompok", v !== biasa), lokDi = (o, k) => k[0] === "l" ? "" : ` <span class="lh-lun">${e(o.l)}</span>`;
/** [[judul kelompok, orangnya]]; yang lokasi atau divisinya tidak diketahui paling bawah. */
const kelOrang = (a, k, org) => !k ? [["", a]] : kel(a, x => KELOMPOK[k][2](KELOMPOK[k][1](org(x)))).sort((x, y) => /^Tanpa /.test(x[0]) - /^Tanpa /.test(y[0]) || setara(x[0], y[0]));
const banding = (p, q, arah) => p === null || q === null ? (p === null) - (q === null) : beda(p, q) * arah;
const judulUrut = (aksi, k, nama, kl, kini, arah) => `<th scope="col" class="${kl}" aria-sort="${kini !== k ? "none" : arah > 0 ? "ascending" : "descending"}"><button type="button" data-lh="${aksi}" data-v="${k}">${nama}${ik("bawah")}</button></th>`;

function hadirHarian(d) {
  const T = S.ht, i = d.hari.indexOf(T), L = lebar(), O = hadirOrang(d), utuh = T <= d.utuh, isian = hiLayar(d), am = o => hiAm(d, o, i), M = O.filter(o => masuk(hiHuruf(d, o, i))), k = d.periode + "|", v = o => k + d.orang.indexOf(o);
  const lap = o => o.pm[i] ? `${o.pm[i][1]} catatan, ${A(o.pm[i][2])} pcs` : hiHuruf(d, o, i) === "b" ? '<span class="lh-kun">belum lapor</span>' : T > d.laporAkhir ? "" : `<span class="lh-lun">${o.v ? "tidak ada laporan" : "tidak mengisi laporan"}</span>`;
  const tanda = o => { const x = am(o), a = x[3] === 1 ? ["hanya " + lama(x[2] - x[1])] : x[3] === 2 ? ["masuk siang"] : x[3] === 3 ? ["jam pulangnya terbalik"] : []; if (x[2] === null && utuh) a.push("belum absen pulang"); return hiCatatan(d, o, i, a.length ? `<span class="lh-kun">${a.join(", ")}</span>` : "", x[4] ? "terlambat " + lama(x[4]) : ""); };
  const nilai = { n: o => o.n, m: o => am(o)[1], p: o => am(o)[2], k: o => o.pm[i] ? o.pm[i][2] : hiHuruf(d, o, i) === "b" ? 0 : null, c: o => tanda(o) ? 1 : 0 }[S.mu];
  const lk = kelOrang(M.sort((x, y) => banding(nilai(x), nilai(y), S.ma) || am(x)[1] - am(y)[1]), S.hk, o => o), th = (c, kl) => judulUrut("murut", c, MURUT[c][0], kl, S.mu, S.ma);
  /* garis waktu pukul 06 sampai 21 */
  const J = x => ((Math.min(Math.max(x, 360), 1260) - 360) / 9).toFixed(1), ruas = (a, b, kl) => `<u class="${kl}" style="left:${J(a)}%;width:${Math.max(0, J(b) - J(a)).toFixed(1)}%"></u>`;
  /* lembur yang dihitung biru tua, yang belum disetujui atau belum ditulis bergaris */
  const garis = o => { const x = am(o), m = hiMenit(d, o, i), l = hiLembur(d, o, i), sore = d.isi && d.isi.aturan.mulai, lib = !!d.isi && hiCara(d, o, i) === "libur", z = l ? Math.min(x[2], l.sp) : x[2]; return `<div class="lhk-w">${x[2] === null ? `<u class="lhk-o" style="left:${J(x[1])}%;width:9%"></u>` : lib && m ? ruas(x[1], z, "e") + ruas(z, x[2], "") : lib && (hiMalam(d, o, i) || (l && l.st === "tunggu")) ? ruas(x[1], x[2], "e n") : m ? ruas(x[1], sore, "p") + ruas(sore, sore + m, "e") : x[2] > sore && x[1] < sore && (hiMalam(d, o, i) || (l && l.st === "tunggu")) ? ruas(x[1], sore, "p") + ruas(sore, x[2], "e n") : ruas(x[1], x[2], "")}</div>`; };
  const isi = !M.length ? kosong(d.akhir && T > d.akhir ? "Absensinya belum disalin" : d.li[i] ? "Hari libur, tidak ada yang absen" : "Tidak ada yang absen", S.lok ? "Coba lokasi atau tanggal lain." : "Coba tanggal lain.") : !L ? lk.map(([l, a]) => (l ? `<div class="lh-g"><b>${e(l)}</b><span>${a.length} orang</span></div>` : "") + a.map(o => `<button type="button" class="lh-r" data-lh="hmd" data-v="${v(o)}"><b>${e(o.n)}${lokDi(o, S.hk)}</b><i>${jm(am(o)[1])}${am(o)[2] === null ? "" : "–" + jm(am(o)[2])}</i><small>${lap(o)}</small><small>${tanda(o)}</small></button>`).join("")).join("")
    : `<table class="lhk-tb"><thead><tr>${th("n", "")}${th("m", "lh-k")}${th("p", "lh-k")}<th scope="col" class="lhk-lt" style="width:${isian ? 26 : 34}%"><div class="lhk-jam">${["06", "09", "12", "15", "18", "21"].map(x => `<span>${x}</span>`).join("")}</div></th>${th("k", "")}${th("c", "")}</tr></thead><tbody>${lk.map(([l, a]) => (l ? `<tr class="lh-gt"><td colspan="6"><b>${e(l)}</b> ${a.length} orang</td></tr>` : "") + a.map(o => `<tr data-lh="hmd" data-v="${v(o)}" tabindex="0"><td class="lhk-nm"><b>${e(o.n)}</b>${lokDi(o, S.hk)}</td><td class="lh-k">${jm(am(o)[1])}</td><td class="lh-k">${am(o)[2] === null ? "" : jm(am(o)[2])}</td><td class="lhk-lt">${garis(o)}</td><td>${lap(o)}</td><td${isian ? ' class="ha-lebar"' : ""}>${tanda(o)}</td></tr>`).join("")).join("")}</tbody></table>`;
  const tutup = d.tutup.filter(x => x[0] === i && (!S.lok || x[1] === S.lok)).map(x => x[1]), dinilai = O.filter(o => "mbtx".includes(o.s[i])).length, kiri = isian ? hiKiri(d, i, T) : utuh ? hadirPerlu(d, i, "btx", L) : "";
  const ket = [!utuh && M.length ? `<div class="lh-ket lh-kun">Absensi tanggal ini belum lengkap${T === d.akhir ? `, baru sampai pukul ${jm(d.jam)}` : ""}. Jam pulang dan siapa yang tidak masuk baru ketahuan sesudah salinan berikutnya.</div>` : "", tutup.length ? `<div class="lh-ket">${tutup.map(e).join(" dan ")}: tidak seorang pun absen atau melapor, jadi dianggap libur.</div>` : "",
    `<div class="lh-ket">${isian ? `Lembur dihitung dari pukul ${jm(d.isi.aturan.mulai)} sampai jam pulang, paling lama sampai jam yang disetujui, paling sedikit satu jam. ${d.isi.aturan.premi === undefined ? "" : `Operator jahit: hanya kalau masuknya sebelum pukul ${jm(d.isi.aturan.siang)}; di hari libur dihitung sejak jam masuk, dipotong istirahat. `}` : ""}${d.telat ? `Terlambat dihitung dari pukul ${jm(d.telat.jam)}, lewat ${d.telat.toleransi} menit baru dianggap terlambat. Absen yang kurang dari 30 menit atau mulai sesudah pukul 12.00 tidak dihitung terlambat, tetapi ditandai untuk dicek. Keterlambatan hanya tampil untuk pemilik dan admin. ` : ""}Lokasi mengikuti tempat orang itu melapor.</div>`].join("");
  return `<div class="${kiri || !L ? "lh-dk" : ""}">${kiri ? `<div class="lh-kiri">${kiri}</div>` : ""}<div class="lh-kartu lh-kdf" id="lh-masuk"><div class="lh-kj"><h2>${M.length} orang masuk</h2><span>${d.li[i] ? "hari libur" : utuh ? `dari ${dinilai} orang` : "belum lengkap"}</span></div>${isi}${ket}${d.kurang && T < d.kurang ? ketKurang : ""}</div></div>`;
}

const HURUT = { n: ["Nama"], masuk: ["Masuk"], x: ["Tidak masuk"], b: ["Belum lapor"], t: ["Lupa absen"], pl: ["Lupa absen pulang"], tl: ["Terlambat"], lp: ["Lupa absen"], lb: ["Lembur"] };
/** Kolom Rekap, juga pilihan urutannya. Dengan isian: lupa absen jadi satu kolom, dan Lembur muncul begitu ada yang ditulis. */
const hadirKolom = d => ["n", "masuk", "x", "b"].concat(hiLayar(d) ? ["lp"].concat(d.isi.daftar.some(x => x.jn === "lembur") ? ["lb"] : []) : ["t", "pl"], d.telat ? ["tl"] : []);
/** Hitungan satu orang satu periode. kerja = hari kerja yang dinilai untuk orang itu (yang baru mulai atau sudah berhenti lebih sedikit). */
function hadirHitung(d, o) {
  const r = { o: o, n: o.n, masuk: 0, libur: 0, x: 0, b: 0, t: 0, pl: 0, tl: 0, mt: 0, cek: [] }; for (let i = 0; i < o.s.length; i++) { const c = hiHuruf(d, o, i); if (c === "m" || c === "b") r.masuk++; if (c === "M") r.libur++; if (c === "x" || c === "b" || c === "t") r[c]++; }
  o.a.forEach(([i, a, z, tanda, telat]) => { const t = d.hari[i]; if (telat) { r.tl++; r.mt += telat; } if (z === null && t <= d.utuh) { r.pl++; r.cek.push([i, "belum absen pulang"]); } if (tanda === 1 || tanda === 3) r.cek.push([i, `masuk ${jm(a)}, pulang ${jm(z)}`]); if (tanda === 2) r.cek.push([i, "masuk siang, " + jm(a)]); });
  [...o.s].forEach((c, i) => { if (c === "t") r.cek.push([i, "melapor, tidak absen"]); }); r.cek.sort((x, y) => y[0] - x[0]); r.kerja = r.masuk + r.x + r.t; return r;
}
const hadirStrip = (d, o, ket) => `<div class="lhk-strip" role="img" aria-label="${e(ket)}">${[...o.s].map((_, i) => `<u class="k-${hiKelas(d, o, i)}"></u>`).join("")}</div>`, hadirArti = d => `<div class="lhk-leg">${(hiLayar(d) ? ["m", "e", "b", "t", "x", "i", "l", "o"] : ["m", "b", "t", "x", "l", "o"]).filter(c => c !== "o" || d.orang.some(o => /[?q]/.test(o.s))).map(c => `<span><u class="k-${c}"></u>${HNAMA[c]}</span>`).join("")}</div>`;
function hadirRekap(d) {
  const L = lebar(), isian = hiLayar(d), uk = hadirKolom(d).includes(S.hu) ? S.hu : "n", r = hadirOrang(d).map(o => (isian ? hiHitung : hadirHitung)(d, o)).sort((x, y) => (uk === "n" ? setara(x.n, y.n) : x[uk] - y[uk]) * S.ha || setara(x.n, y.n)), n = d.hari.filter((t, i) => t <= d.utuh && !d.li[i]).length, k = d.periode + "|", v = x => k + d.orang.indexOf(x.o), nol = q => q || '<span class="lh-lun">0</span>', lk = kelOrang(r, S.rk, x => x.o);
  if (!r.length) return `<div class="lh-kartu">${kosong("Belum ada absensi di periode ini", S.lok ? "Coba lokasi atau periode lain." : "Coba periode lain.")}</div>`;
  const kata = x => [x.x && x.x + " tidak masuk", x.b && x.b + " belum lapor", x.t && x.t + " lupa absen", x.pl && x.pl + " lupa absen pulang", x.tl && x.tl + " kali terlambat", x.libur && x.libur + " kali masuk di hari libur"].filter(Boolean).join(", "), henti = x => x.o.z ? `terakhir absen ${tg(x.o.z)}` : "", ringkas = x => `masuk ${x.masuk} dari ${x.kerja} hari kerja${kata(x) ? ", " + kata(x) : ""}`, ktr = x => (isian ? hiKata : kata)(x) || "Lengkap", atas = isian ? hiAtasRekap(d, r) : "";
  const kepala = `<div class="lh-kj"><h2>${r.length} orang</h2><span>${n} hari kerja</span></div>${hadirArti(d)}`, kaki = `${d.tutup.length ? `<div class="lh-ket">Satu lokasi yang kosong sama sekali dianggap libur: ${d.tutup.filter(x => !S.lok || x[1] === S.lok).map(x => `${e(x[1])} ${tg(d.hari[x[0]])}`).join(", ") || "tidak ada di lokasi ini"}.</div>` : ""}${d.kurang ? ketKurang.replace("di tanggal ini", "di periode ini") : ""}`;
  if (!L) return `${atas}<div class="lh-kartu lh-kdf" id="lh-rekap">${kepala}${lk.map(([l, a]) => (l ? `<div class="lh-g"><b>${e(l)}</b><span>${a.length} orang</span></div>` : "") + a.map(x => `<button type="button" class="lh-r lhk-rk" data-lh="hmd" data-v="${v(x)}"><b>${e(x.n)}</b><i>${x.masuk} dari ${x.kerja}</i><small>${S.rk[0] === "l" ? "" : e(x.o.l)}</small><small class="${x.o.z ? "lhk-henti" : ""}">${henti(x)}</small>${hadirStrip(d, x.o, ringkas(x))}<small class="lhk-ket">${ktr(x)}</small></button>`).join("")).join("")}${kaki}</div>`;
  /* jumlah satu kelompok, di bawah kolomnya */
  const jumlah = (c, a) => { const n = a.reduce((s, x) => s + x[c], 0); return c === "masuk" ? n + " hari" : !n ? nol(0) : c === "lb" ? lama(n) : c === "tl" ? n + " kali" : n; };
  const kol = hadirKolom(d).flatMap(c => c === "n" ? [["n", ""], ["", ""]] : [[c, "lh-k"]]), SEL = { x: x => nol(x.x) + (isian && x.x ? `<small>${hiRinci(x)}</small>` : ""), b: x => nol(x.b), t: x => nol(x.t), pl: x => nol(x.pl), lp: x => nol(x.lp) + (x.lpb ? `<small class="lh-kun">${x.lpb} belum diisi</small>` : ""), lb: x => x.lb ? lama(x.lb) : nol(0), tl: x => x.tl ? `${x.tl} kali<small>${lama(x.mt)}</small>` : nol(0) };
  return `${atas}<div class="lh-kartu lh-kdf" id="lh-rekap">${kepala}<table class="lhk-tb"><thead><tr>${kol.map(([c, kl]) => c ? judulUrut("hurut", c, HURUT[c][0], kl, uk, S.ha) : `<th scope="col" style="width:${isian ? 26 : 30}%">${jendela(d.periode).map(tg).join(" sampai ")}</th>`).join("")}</tr></thead><tbody>${lk.map(([l, a]) => (l ? `<tr class="lh-gt"><td colspan="2"><b>${e(l)}</b> ${a.length} orang</td>${kol.slice(2).map(([c]) => `<td class="lh-k">${jumlah(c, a)}</td>`).join("")}</tr>` : "") + a.map(x => `<tr data-lh="hmd" data-v="${v(x)}" tabindex="0"><td class="lhk-nm"><b>${e(x.n)}</b>${lokDi(x.o, S.rk)}${x.o.z ? `<small>${henti(x)}</small>` : ""}</td><td>${hadirStrip(d, x.o, ringkas(x))}</td><td class="lh-k">${x.masuk} hari${x.libur ? `<small>+${x.libur} hari libur</small>` : ""}</td>${kol.filter(c => SEL[c[0]]).map(([c]) => `<td class="lh-k">${SEL[c](x)}</td>`).join("")}</tr>`).join("")).join("")}</tbody></table>${kaki}</div>`;
}

function tabHadir() {
  const d = HD_[S.hp], L = lebar(), hari = S.hv === "hari", T = S.ht, isi = Object.values(HD_).map(x => x.isi).filter(Boolean)[0];
  /* kepala line dengan satu lokasi: lokasinya dipilihkan sekali, selama ia belum memilih sendiri */
  if (d && isi && !S.hil) { S.hil = 1; if (!isi.atur && isi.lokasi.length === 1 && !S.lok) S.lok = (d.orang.find(o => hiN(o.l) === hiN(isi.lokasi[0])) || { l: "" }).l; }
  const kelHari = !hari || !T || !d ? "" : pilKel("hk", S.hk, "l") + (L ? "" : pil("mu", "Urut: " + MURUT[S.mu][0].toLowerCase(), S.mu !== "m"));
  const alat = `<div class="lh-alat"><div class="lhk-sg" role="group" aria-label="Tampilan">${[["hari", "Harian"], ["rekap", "Rekap"]].map(([k, t]) => `<button type="button" data-lh="hv" data-v="${k}" aria-pressed="${S.hv === k}">${t}</button>`).join("")}</div>${pil("lok", S.lok || "Lokasi", S.lok)}${!S.hp ? "" : !hari ? pil("hp", namaPer(S.hp), 1) + (L ? "" : pil("hu", "Urut: " + HURUT[!d || hadirKolom(d).includes(S.hu) ? S.hu : "n"][0].toLowerCase(), S.hu !== "n")) + pilKel("rk", S.rk, "") : !T ? "" : `<div class="lh-tgl lhk-tgl${isi ? " ha-tgl" : ""}"><button type="button" data-lh="hgeser" data-v="-1" aria-label="Hari sebelumnya" ${hadirTetangga(-1) ? "" : "disabled"}>${ik("kiri")}</button><button type="button" data-lh="pop" data-v="ht" aria-haspopup="true">${L ? hrp(T) : hr(T)}</button><button type="button" data-lh="hgeser" data-v="1" aria-label="Hari berikutnya" ${hadirTetangga(1) ? "" : "disabled"}>${ik("kanan")}</button></div>`}${L ? kelHari : ""}${hari && isi ? `<button type="button" class="ha-lembur" data-lh="hilembur" aria-label="${isi.atur ? "Catat" : "Usulkan"} lembur hari ini">${ik("tambah", 15)}${!L ? "Lembur" : isi.atur ? "Catat lembur hari ini" : "Usulkan lembur hari ini"}</button>` : ""}${L ? "" : kelHari}</div>`;
  return alat + (!d ? `<div class="lh-kartu">${S.hg ? gagal(S.hg, "ulanghadir") : tunggu("Memuat absensi" + (S.hp ? " " + namaPer(S.hp) : "") + ", bisa sampai setengah menit")}</div>` : !d.orang.length || !T ? (hiLayar(d) ? hiUsulan(d) + (T ? hiKartuLembur(d, T) : "") : "") + `<div class="lh-kartu">${kosong("Belum ada absensi di periode ini", "Coba periode lain lewat Rekap.")}</div>` : hari ? hadirHarian(d) : hadirRekap(d)) + (isi && isi.atur ? `<div class="lh-kartu-absen"><a class="lh-btn" href="/p/cetak.html?jenis=kartuabsen${S.lok ? "&amp;lokasi=" + encodeURIComponent(S.lok) : ""}" target="_blank" rel="noopener">Cetak kartu absen</a><span>Kartu ber-QR untuk tiap karyawan${S.lok ? " di " + e(S.lok) : ""}, sepuluh per lembar.</span></div>` : "");
}
/** Kartu satu orang: [judul, keterangan, isi]. */
function kartuHadir(v) {
  const [p, no] = v.split("|"), d = HD_[p], o = d && d.orang[no]; if (!o) return null; const isian = hiLayar(d) && hiMilik(d, o.l), r = (isian ? hiHitung : hadirHitung)(d, o), x = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`, nm = o.r || o.n;
  const sel = (t, i) => { const c = hiHuruf(d, o, i), k = hiKelas(d, o, i), a = hiAm(d, o, i), y = o.pm[i]; return `<div class="k-${k}" title="${e(hr(t) + ", " + (c === "M" ? "masuk di hari libur" : c === "-" ? "tidak dinilai" : HNAMA[k]) + (y ? `, ${y[1]} catatan` : ""))}"><b>${+t.slice(8)}</b>${a ? `${jm(a[1])}<br>${a[2] === null ? t <= d.utuh ? "?" : "" : jm(a[2])}` : k === "i" ? HI_AL[hiAlasan(d, o, i).al].toLowerCase() : k === "x" ? "tidak masuk" : k === "t" ? "tidak absen" : ""}</div>`; };
  return [o.n, [o.no, o.l, o.d, namaPer(p)].filter(Boolean).join(", "), `<dl class="lh-dl lhk-dl">${x("Masuk", `${r.masuk} dari ${r.kerja} hari kerja`)}${x("Tidak masuk", r.x ? r.x + " hari" : "Tidak pernah")}${o.v ? x("Masuk, belum lapor", r.b ? r.b + " hari" : "Tidak pernah") : ""}${isian ? x("Lembur dihitung", r.lb ? lama(r.lb) : "Tidak ada") + (d.telat ? "" : x("Lupa absen", r.lp ? r.lp + " kali" : "Tidak pernah")) : ""}${d.telat ? x("Terlambat", r.tl ? `${r.tl} kali, ${lama(r.mt)}` : "Tidak pernah") : ""}${r.libur ? x("Masuk di hari libur", r.libur + " hari") : ""}${o.z ? x("Terakhir absen", hr(o.z)) : ""}</dl><div class="lhk-kal">${["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map(h => `<b>${h}</b>`).join("")}${(hariKe(d.hari[0]) + 6) % 7 ? `<i style="grid-column:span ${(hariKe(d.hari[0]) + 6) % 7}"></i>` : ""}${d.hari.map(sel).join("")}</div>${hadirArti(d)}${isian ? hiKartuIsi(d, o, r) : r.cek.length ? `<div class="lh-g lhk-g"><b>Perlu dicek</b><span>${r.cek.length} hari</span></div><div class="lhk-cek">${r.cek.map(([i, t]) => `<div><span>${hr(d.hari[i])}</span><span class="lh-kun">${t}</span></div>`).join("")}</div>` : ""}${o.v ? keTabel({ q: nm, pas: { n: nm }, rg: "P" + p }) : ""}`];
}
const kabarHadir = () => { const d = HD_[S.hp]; return d && d.akhir ? `Absensi sampai ${hr(d.akhir)} pukul ${jm(d.jam)}, disalin dari AppSheet sekali sehari` : "Disalin dari AppSheet sekali sehari"; };

/* ---------- tab Kehadiran: isian yang tidak diketahui absensinya (28 Des 2026, butuh gs dengan isian-hadir.js; tampilannya dari pratinjau yang disetujui Femri) ---------- */
/* Alasan tidak masuk, jam yang lupa diabsen, dan lembur. d.isi hanya dikirim server ke pemilik, admin, dan kepala line (isinya hanya orang yang boleh dilihatnya); tanpa d.isi semua di atas ini
   tampil persis seperti sebelum ada isian. Absen aslinya (o.s, o.am) tidak pernah diubah di sini: yang memakai isian hiHuruf dan hiAm. S.hib = kelompok "perlu diisi" yang dibuka di HP ("x" bawaan),
   S.hik + S.hin = daftar isian yang kurang di Rekap dan berapa yang digambar, S.hit = usulan yang sedang dikirim putusannya, S.hil = lokasi kepala line sudah dipilihkan. Nama di sini berawalan hi, kelasnya ha-. */
G.tambah = "M12 5v14M5 12h14";
const HI_AL = { izin: "Izin", sakit: "Sakit", cuti: "Cuti", tanpa: "Tanpa kabar" }, HI_SEBAB = ["Lupa absen", "HP atau sinyal bermasalah", "Izin pulang lebih awal"], hiN = s => String(s || "").trim().toLowerCase().replace(/\s+/g, " "), depan = n => String(n || "").split(" ")[0];
const hiTempat = x => [x.n, x.t, x.jn === "bukan" ? "lembur" : x.jn].join("|"), hiSusun = d => { d.im = {}; if (d.isi) d.isi.daftar.forEach(x => { d.im[hiTempat(x)] = x; }); return d; };
const hiPunya = (d, o, i, jn) => d.im ? d.im[[o.n, d.hari[i], jn].join("|")] : undefined;
/* yang masih boleh diisi: periode yang berjalan dan yang sebelumnya, selama gajinya belum ditetapkan (d.isi.tetap). Dua-duanya juga dijaga server. */
const hiBisa = d => !!d.isi && !d.isi.tetap && d.periode >= perDari(geser(jendela(perDari(S.hariIni))[0], -1)), hiLayar = d => !!d && !!d.isi && (hiBisa(d) || d.isi.daftar.length > 0), hiMilik = (d, l) => !!d.isi && (d.isi.atur || d.isi.lokasi.some(x => hiN(x) === hiN(l))), hiBoleh = (d, o) => hiBisa(d) && hiMilik(d, o.l);
/** Absen yang berlaku, bentuknya sama dengan o.am[i]: jam yang diisi dan sudah disetujui menggantikan aslinya. x[5] = isiannya. */
function hiAm(d, o, i) { const f = hiPunya(d, o, i, "jam"), a = o.am[i]; return f && f.st === "ok" ? [i, f.m, f.p, 0, a && a[1] === f.m ? a[4] : 0, f] : a; }
/** Tanda satu hari sesudah isian jamnya dihitung. Tidak masuk yang ternyata masuk = masuk, dan "belum lapor" kalau biasanya melapor. */
function hiHuruf(d, o, i) { const c = o.s[i], f = hiPunya(d, o, i, "jam"); return f && f.st === "ok" && (c === "t" || c === "x") ? c === "x" && o.v ? "b" : "m" : c; }
const hiAlasan = (d, o, i) => { const a = hiPunya(d, o, i, "alasan"); return a && a.st !== "tolak" ? a : null; }, hiLembur = (d, o, i) => { const x = hiPunya(d, o, i, "lembur"); return x && x.jn === "lembur" && x.st !== "tolak" ? x : null; };
/** Menit lembur yang dihitung, paling sedikit satu jam. Kembarannya ihMenitLembur_ (isian-hadir.js): angka gajinya dari sana. R = d.isi.aturan, z = jam pulang atau jam yang disetujui, mana yang lebih dulu. Caranya (hiCara):
 *  ""      dari 17.00 (atau jam masuknya kalau lebih malam) sampai z
 *  "pagi"  operator jahit di hari kerja: sama, tetapi hanya kalau masuknya sebelum pukul 12.00 (kerja sore bukan lembur; keputusan Femri 29 Des 2026)
 *  "libur" operator jahit di hari libur: dari jam masuk, dipotong istirahat */
const hiHitungLembur = (R, cara, masuk, z) => { if (cara === "pagi" && masuk >= R.siang) return 0; const n = cara === "libur" ? z - masuk - Math.max(0, Math.min(z, R.rehatSampai) - Math.max(masuk, R.rehatDari)) : z - Math.max(R.mulai, masuk); return n >= R.minimal ? n : 0; };
function hiMenit(d, o, i) { const x = hiLembur(d, o, i), a = hiAm(d, o, i); if (!x || x.st !== "ok" || !a || a[2] === null || d.hari[i] > d.utuh) return 0; return hiHitungLembur(d.isi.aturan, hiCara(d, o, i), a[1], Math.min(a[2], x.sp)); }
/** Kenapa jamnya perlu diisi; "" = tidak perlu, atau sudah diisi dan disetujui. */
function hiLupa(d, o, i) { const a = o.am[i], f = hiPunya(d, o, i, "jam"); return d.hari[i] > d.utuh || (f && f.st === "ok") ? "" : o.s[i] === "t" ? "melapor, tidak absen" : !a ? "" : a[2] === null ? `masuk ${jm(a[1])}, belum absen pulang` : a[3] === 1 || a[3] === 3 ? `masuk ${jm(a[1])}, pulang ${jm(a[2])}` : ""; }
/** Pulang malam dan belum pernah ditanyakan: tidak ada lembur, tidak ada "bukan lembur", dan tidak ada lembur yang ditolak. Operator jahit: yang masuknya siang atau sore tidak ditanyakan,
 *  dan yang masuk di hari libur ditanyakan jam berapa pun pulangnya. */
const hiMalam = (d, o, i) => { if (!hiBoleh(d, o)) return false; const a = hiAm(d, o, i), R = d.isi.aturan, c = hiCara(d, o, i); return d.hari[i] <= d.utuh && !!a && a[2] !== null && (c === "libur" || (a[2] >= R.malam && !(c === "pagi" && a[1] >= R.siang))) && !hiPunya(d, o, i, "lembur"); };   // hiBoleh dulu: tanpa hak mengisi, d.isi tidak ada
/** Bukan hari kerja bagi orangnya: tandanya M (masuk di hari libur) atau l. Hari yang belum bertanda mengikuti kalender umum. */
const hiLibur = (d, o, i) => { const c = (o.s || "")[i] || ""; return c === "M" || c === "l" || (!!d.li[i] && (!c || !"mbtx".includes(c))); };
/** Cara lemburnya dihitung; kembarannya ihCaraLembur_. Server yang belum mengirim aturan.premi masih menghitung semuanya dengan cara lama, jadi layarnya ikut. */
const hiCara = (d, o, i) => d.isi.aturan.premi === undefined || !hiBorong(o.d) ? "" : hiLibur(d, o, i) ? "libur" : "pagi";
const hiPremi = d => d.isi.aturan.premi > 0 ? `premi Rp ${A(d.isi.aturan.premi)} per jam, di atas hasil jahitnya` : "jamnya dicatat, upahnya tetap dari hasil";
/** Kenapa lembur yang disetujui terhitung nol. */
const hiNol = (d, o, i, awal) => { const a = hiAm(d, o, i); return hiCara(d, o, i) === "pagi" && a && a[1] >= d.isi.aturan.siang ? "masuk siang, tidak dihitung lembur" : (awal || "") + "kurang dari 1 jam"; };
/** Paling banyak menit lembur satu usulan: sampai jam yang diusulkan, dari jam masuknya kalau absennya sudah ada. */
function hiPaling(d, x) { const R = d.isi.aturan, o = d.orang.find(y => y.n === x.n), i = d.hari.indexOf(x.t), c = o && i !== -1 ? hiCara(d, o, i) : "", a = c ? hiAm(d, o, i) : null; return c ? hiHitungLembur(R, c, a ? a[1] : 480, x.sp) : Math.max(0, x.sp - R.mulai); }
const hiBorong = b => /sewing/i.test(b || ""), hiKataAl = a => HI_AL[a.al] + (a.al === "sakit" ? a.sr ? ", ada surat" : ", tanpa surat" : ""), hiOleh = a => a.ad ? "admin" : e(depan(a.ol)), hiPengusul = a => a.ad ? "admin" : `${e(a.ol)}, kepala line`;
const hiKelas = (d, o, i) => { const c = hiHuruf(d, o, i); return c === "x" && hiAlasan(d, o, i) ? "i" : (c === "m" || c === "M") && hiMenit(d, o, i) ? "e" : hkls(c); };
HNAMA.i = "tidak masuk, ada alasannya"; HNAMA.e = "masuk dan lembur";

/** Bahan pertimbangan jam pulang: pulangnya teman satu lokasi dan jam terakhir orang itu mengisi laporan. */
function hiPetunjuk(d, o, i) {
  const p = d.orang.filter(x => x !== o && x.l === o.l && x.am[i] && x.am[i][2] > 900 && x.am[i][2] < d.isi.aturan.mulai).map(x => x.am[i][2]).sort((a, b) => a - b), l = (HARI_[d.hari[i]] || []).filter(b => b.n === (o.r || o.n) && b.m > 0 && b.m < 1440).map(b => b.m).sort((a, b) => b - a)[0];
  return [p.length ? `Teman satu lokasi pulang ${p[0] === p[p.length - 1] ? jm(p[0]) : `${jm(p[0])} sampai ${jm(p[p.length - 1])}`}.` : "", l ? `Laporannya diisi pukul ${jm(l)}.` : ""].filter(Boolean).join(" ");
}

/* ---------- barisnya ---------- */
const hiV = (d, o, i) => `${d.periode}|${d.orang.indexOf(o)}|${i}`, hiBuka = v => { const [p, n, i] = v.split("|"), d = HD_[p]; return [d, d && d.orang[n], +i]; };
const hiBaris = (d, o, i, kecil, kanan, tgl) => `<div class="ha-o"><div>${tgl === 2 ? `<b>${hr(d.hari[i])}</b>` : `<button type="button" class="ha-n" data-lh="hmd" data-v="${d.periode}|${d.orang.indexOf(o)}">${e(o.n)}</button> <span class="lh-lun">${e(o.l)}</span>`}<small>${tgl === 1 ? hr(d.hari[i]) + (kecil ? ", " : "") : ""}${kecil}</small></div>${kanan}</div>`;
const hiTmb = (a, d, o, i, t, k = "ha-t") => `<button type="button" class="${k}" data-lh="${a}" data-v="${hiV(d, o, i)}" aria-label="${e(t)}, ${e(o.n)} ${hr(d.hari[i])}">${t}</button>`, hiSt = t => `<div class="ha-st">${t}</div>`, hiTolakan = a => `<span class="lh-kun">ditolak: ${e(a.tk)}</span>`;
/* yang belum diputuskan boleh diubah pengisinya; admin boleh mengubah semuanya */
const hiUbah = (d, o, a) => hiBoleh(d, o) && (d.isi.atur || (a.mk && !a.dk));
function hiBarisAlasan(d, o, i, tgl) {
  const a = hiPunya(d, o, i, "alasan"); if (!a || a.st === "tolak") return hiBaris(d, o, i, a ? hiTolakan(a) : "belum ada alasannya", hiBoleh(d, o) ? hiTmb("hialasan", d, o, i, a ? "Isi ulang" : "Isi alasan") : hiSt(tgl ? "" : absenAkhir(d, o, i)), tgl);
  return hiBaris(d, o, i, `${a.kt ? e(a.kt) + ", " : ""}diisi ${hiOleh(a)}${a.st === "tunggu" ? ", menunggu disetujui" : ""}`, hiUbah(d, o, a) ? hiTmb("hialasan", d, o, i, hiKataAl(a), "ha-isi") : hiSt(`<b>${hiKataAl(a)}</b>`), tgl);
}
function hiBarisJam(d, o, i, tgl) {
  const f = hiPunya(d, o, i, "jam"); if (f && f.st === "tunggu") return hiBaris(d, o, i, `diusulkan ${o.am[i] && o.am[i][1] === f.m ? "" : "masuk " + jm(f.m) + ", "}pulang ${jm(f.p)}`, d.isi.atur && hiBoleh(d, o) ? hiTmb("hijam", d, o, i, "Periksa") : hiSt("menunggu disetujui"), tgl);
  if (f && f.st === "ok") return hiBaris(d, o, i, `${jm(f.m)}–${jm(f.p)}, ${e(f.sb.toLowerCase())}, diisi ${hiOleh(f)}`, hiUbah(d, o, f) ? hiTmb("hijam", d, o, i, "Ubah") : "", tgl);
  return hiBaris(d, o, i, f ? hiTolakan(f) : hiLupa(d, o, i), hiBoleh(d, o) ? hiTmb("hijam", d, o, i, f ? "Isi ulang" : "Isi jam") : "", tgl);
}
const hiBarisMalam = (d, o, i, tgl) => hiBaris(d, o, i, hiCara(d, o, i) === "libur" ? `hari libur, ${jm(hiAm(d, o, i)[1])} sampai ${jm(hiAm(d, o, i)[2])}` : `pulang ${jm(hiAm(d, o, i)[2])}`, hiTmb("himalam", d, o, i, "Periksa"), tgl), HI_BARIS = { x: hiBarisAlasan, j: hiBarisJam, y: hiBarisMalam };

/* ---------- kartunya ---------- */
/** Usulan yang menunggu di periode ini: satu kiriman satu kartu. Admin melihat semuanya, kepala line hanya usulannya sendiri. */
function hiUsulan(d) {
  const I = d.isi, u = kel(I.daftar.filter(x => x.st === "tunggu" && (I.atur ? !S.lok || x.l === S.lok : x.mk)), x => x.kr).map(([k, a]) => [k, a.sort((x, y) => x.t < y.t ? -1 : x.t > y.t ? 1 : setara(x.n, y.n))]).sort((x, y) => x[1][0].t < y[1][0].t ? 1 : -1), lain = Object.keys(I.lain || {}).sort();
  if (!u.length && !lain.length) return "";
  return `<div class="lh-kartu" id="lh-tunggu">${u.length ? `<div class="lh-kj"><h2>${u.length} usulan menunggu ${I.atur ? "Anda" : "admin"}</h2></div>` : ""}${u.map(([k, a]) => {
    const x = a[0], tg = a.map(y => hr(y.t)).join(", "), sibuk = S.hit === k ? "disabled" : ""; let j, p;
    if (x.jn === "lembur") { const n = a.reduce((s, y) => s + hiPaling(d, y), 0) / 60; j = `Lembur ${hr(x.t)} sampai ${jm(x.sp)}, ${a.length} orang`; p = `<em>${a.map(y => e(a.length > 1 ? depan(y.n) : y.n)).join(", ")}</em>${x.l ? " di " + e(x.l) : ""}${x.po ? ", untuk " + e(nPO(x.po)) : ""}${x.kt ? ". " + e(x.kt) : ""}. Paling banyak ${n.toLocaleString("id-ID", { maximumFractionDigits: 1 })} jam.`; }
    else { const o = d.orang.find(y => y.n === x.n), i = d.hari.indexOf(x.t);
      if (x.jn === "jam") { j = `${e(x.n)}, jam pulang ${jm(x.p)}`; p = `<em>${tg}${o && o.am[i] && o.am[i][1] === x.m ? "" : `, masuk ${jm(x.m)}`}</em>. ${e(x.sb)}. ${o ? hiPetunjuk(d, o, i) : ""}`; }
      else { j = `${e(x.n)}, ${hiKataAl(x).toLowerCase()}`; p = `<em>${tg}</em>${x.kt ? ". " + e(x.kt) : ""}. ${x.al !== "sakit" ? (a.length > 1 ? "Hari-hari" : "Hari") + " itu tetap dibayar kalau disetujui." : I.atur ? "Cek suratnya dulu sebelum disetujui." : "Tunjukkan suratnya ke admin."}`; } }
    return `<div class="ha-us" data-k="${k}"><div><b>${j}</b><p>${p}${I.atur ? ` Diusulkan ${hiPengusul(x)}.` : ""}</p></div><div class="ha-dua">${I.atur ? `<button type="button" class="ha-t u" data-lh="hisetuju" data-v="${k}" ${sibuk}>${sibuk ? "Menyimpan..." : "Setujui"}</button><button type="button" class="ha-t" data-lh="hitolak" data-v="${k}" ${sibuk}>Tolak</button>` : `<button type="button" class="ha-t" data-lh="hitarik" data-v="${k}" ${sibuk}>${sibuk ? "Menyimpan..." : "Tarik usulan"}</button>`}</div></div>`; }).join("")}${lain.map(p => `<button type="button" class="lh-r" data-lh="hilain" data-v="${p}"><b class="lh-kun">${I.lain[p]} usulan lagi di periode ${namaPer(p)}</b><i>Buka</i></button>`).join("")}</div>`;
}
/** Pengganti hadirPerlu untuk yang boleh mengisi: kelompoknya sama, tiap barisnya punya tombol. */
function hiPerlu(d, i) {
  const O = hadirOrang(d), tetap = lebar(), buka = S.hib === undefined ? "x" : S.hib, perlu = (jn, a) => a.filter(o => { const x = hiPunya(d, o, i, jn); return hiBoleh(d, o) && (!x || x.st === "tolak"); }).length;
  const Y = O.filter(o => hiMalam(d, o, i)), nL = Y.filter(o => hiCara(d, o, i) === "libur").length;
  const g = [["x", O.filter(o => hiHuruf(d, o, i) === "x"), "orang tidak masuk", a => perlu("alasan", a), hiBarisAlasan, "Alasannya hanya terlihat oleh kepala line dan admin."], ["j", O.filter(o => hiLupa(d, o, i)), "orang lupa absen", a => perlu("jam", a), hiBarisJam, "Absen aslinya tetap tersimpan; yang diisi di sini dicatat terpisah."],
    ["y", Y, !nL ? "orang pulang malam, belum ada lembur" : nL === Y.length ? "orang masuk di hari libur, belum ada lembur" : "orang pulang malam atau masuk di hari libur, belum ada lembur", a => a.length, hiBarisMalam, (nL < Y.length ? `Pulang pukul ${jm(d.isi.aturan.malam)} ke atas, tetapi tidak ada usulan lemburnya.` : "") + (nL ? `${nL < Y.length ? " " : ""}Operator jahit yang masuk di hari libur dihitung lembur sejak jam masuknya, kalau diusulkan dan disetujui.` : "")],
    ["b", O.filter(o => hiHuruf(d, o, i) === "b"), "orang masuk, belum lapor", null, (d, o, i) => hiBaris(d, o, i, `masuk ${jm(hiAm(d, o, i)[1])}`, ""), "Sudah absen, tetapi belum ada laporan hariannya." + (d.hari[i] === d.laporAkhir ? " Banyak yang mengisi keesokan harinya, dan itu baru tampil sesudah disalin nanti malam." : "")]].filter(x => x[1].length);
  if (!g.length) return d.li[i] ? "" : `<div class="lh-kartu" id="lh-perlu"><div class="lh-ksg"><b>Tidak ada yang perlu diisi</b>${S.lok ? "di " + e(S.lok) + ", " : ""}${hr(d.hari[i])}</div></div>`;
  return `<div class="lh-kartu" id="lh-perlu">${g.map(([c, a, j, f, b, ket]) => { const n = f ? f(a) : 0, on = tetap || buka === c, isi = `<b class="${n || c === "b" ? "lh-kun" : ""}">${a.length} ${j}</b><i class="${n ? "lh-kun" : "lh-lun"}">${!f || c === "y" ? "" : n ? n + " belum diisi" : a.some(o => hiBoleh(d, o)) ? "lengkap" : ""}</i>`;
    return (tetap ? `<div class="lh-r ha-j">${isi}</div>` : `<button type="button" class="lh-r" data-lh="hibuka" data-v="${c}" aria-expanded="${on}">${isi}${ik("bawah")}</button>`) + (on ? `<div class="ha-orang" data-c="${c}">${a.map(o => b(d, o, i)).join("")}</div><p class="ha-ket">${ket}</p>` : ""); }).join("")}</div>`;
}
/** Lembur satu tanggal, per kiriman. Tanggalnya boleh belum ada di absensi (hari ini). */
function hiKartuLembur(d, T) {
  const i = d.hari.indexOf(T), a = d.isi.daftar.filter(x => x.jn === "lembur" && x.t === T && (!S.lok || x.l === S.lok)), hidup = a.filter(x => x.st !== "tolak"), lewat = T <= d.utuh, org = x => d.orang.find(o => o.n === x.n); if (!a.length) return "";
  const men = x => { const o = org(x); return o ? hiMenit(d, o, i) : 0; };
  return `<div class="lh-kartu" id="lh-lembur"><div class="lh-kj"><h2>${hidup.length ? `Lembur ${hidup.length} orang` : "Lembur"}</h2><span>${!hidup.length ? "" : lewat ? lama(hidup.reduce((s, x) => s + men(x), 0)) + " dihitung" : "jamnya dihitung sesudah absennya disalin"}</span></div>${kel(a, x => x.kr + x.st).map(([k, r]) => { const y = r[0]; return `<div class="lh-g"><b>Sampai ${jm(y.sp)}${y.po ? ", " + e(nPO(y.po)) : y.kt ? ", " + e(y.kt) : ""}</b><span class="${y.st === "ok" ? "" : "lh-kun"}">${{ ok: "disetujui", tunggu: "menunggu disetujui", tolak: "ditolak" }[y.st]}</span></div><div class="ha-orang">${r.map(x => {
    const o = org(x), m = men(x), j = o && i !== -1 ? hiAm(d, o, i) : null, z = o || { n: x.n, l: x.l }; if (x.st === "tolak") return `<div class="ha-o"><div><b>${e(x.n)}</b><small class="lh-kun">${e(x.tk)}</small></div>${lewat && o && hiBoleh(d, o) && j && (hiCara(d, o, i) === "libur" ? j[2] !== null : j[2] >= d.isi.aturan.mulai + d.isi.aturan.minimal) ? hiTmb("himalam", d, o, i, "Isi ulang") : ""}</div>`;
    return `<div class="ha-o"><div><b>${e(z.n)}</b> <span class="lh-lun">${e(z.l)}</span><small>${[x.d && e(x.d), lewat && (j ? j[2] === null ? "belum absen pulang" : "pulang " + jm(j[2]) : "tidak ada absennya"), hiBorong(x.d) && (d.isi.aturan.premi > 0 ? `premi Rp ${A(d.isi.aturan.premi)} per jam` : "upahnya dari hasil")].filter(Boolean).join(", ")}</small></div>${hiSt(!lewat ? "" : x.st === "tunggu" ? "belum dihitung" : m ? `<b>${lama(m)}</b>` : j && j[2] !== null ? hiNol(d, o, i) : "belum dihitung")}</div>`; }).join("")}</div>`; }).join("")}</div>`;
}
const hiAdaLembur = (d, t) => !!d.isi && d.isi.daftar.some(x => x.jn === "lembur" && x.t === t);
/** Gajinya sudah ditetapkan (cara lama, sebelum periode 2026 12): yang tampil tetap lengkap, tombol isinya tidak ada. */
const hiTerkunci = d => d.isi.tetap ? `<div class="lh-kartu" id="lh-terkunci"><div class="lh-ksg"><b>Gaji periode ini sudah ditetapkan</b>Kehadirannya tidak bisa diubah lagi.</div></div>` : "";
const hiKiri = (d, i, T) => { const u = hiTerkunci(d) + hiUsulan(d), p = i !== -1 && T <= d.utuh ? hiPerlu(d, i) : ""; return (d.isi.atur ? u + p : p + u) + hiKartuLembur(d, T); };
/** Kolom Catatan satu orang di tampilan Harian. asli = tulisan dari tanda absensinya sendiri. */
function hiCatatan(d, o, i, asli, telat) {
  const f = hiPunya(d, o, i, "jam"), l = hiLembur(d, o, i), m = hiMenit(d, o, i), k = t => `<span class="lh-kun">${t}</span>`, lewat = d.hari[i] <= d.utuh;
  return [f && f.st === "tunggu" ? k("jam pulang menunggu disetujui") : f && f.st === "ok" ? "jamnya diisi " + hiOleh(f) : asli, l && (!lewat ? `lembur sampai ${jm(l.sp)}${l.st === "tunggu" ? ", menunggu" : ""}` : l.st === "tunggu" ? k("lembur menunggu disetujui") : m ? "lembur " + lama(m) : hiAm(d, o, i)[2] === null ? "" : hiNol(d, o, i, "lembur ")), hiMalam(d, o, i) && k("belum ada lembur"), telat].filter(Boolean).join(", ");
}

/* ---------- hitungannya, untuk Rekap dan kartu satu orang ---------- */
/** hadirHitung ditambah: j hari per alasan, xb tanpa alasan, lp lupa absen, lpb yang belum diisi, lb menit lembur, isi [[nomor hari, kelompok]] yang masih bisa diisi. */
function hiHitung(d, o) {
  const r = Object.assign(hadirHitung(d, o), { j: {}, xb: 0, lp: 0, lpb: 0, lb: 0, isi: [] }), ok = hiBoleh(d, o);
  d.hari.forEach((t, i) => {
    const a = hiAlasan(d, o, i), f = hiPunya(d, o, i, "jam"), w = hiLupa(d, o, i), ada = f && f.st !== "tolak";
    if (hiHuruf(d, o, i) === "x") { if (a) r.j[a.al] = (r.j[a.al] || 0) + 1; else { r.xb++; if (ok) r.isi.push([i, "x"]); } }
    if (w || ada) r.lp++; if (w && !ada) { r.lpb++; if (ok) r.isi.push([i, "j"]); } if (hiMalam(d, o, i)) r.isi.push([i, "y"]); r.lb += hiMenit(d, o, i);
  }); return r;
}
const hiRinci = x => [...Object.keys(HI_AL).filter(k => x.j[k]).map(k => `${x.j[k]} ${HI_AL[k].toLowerCase()}`), x.xb && `<span class="lh-kun">${x.xb} belum diisi</span>`].filter(Boolean).join(", ");
const hiKata = x => [x.x && `${x.x} tidak masuk (${hiRinci(x)})`, x.b && x.b + " belum lapor", x.lp && `${x.lp} lupa absen${x.lpb ? ` <span class="lh-kun">(${x.lpb} belum diisi)</span>` : ""}`, x.lb && "lembur " + lama(x.lb), x.tl && x.tl + " kali terlambat", x.libur && x.libur + " kali masuk di hari libur"].filter(Boolean).join(", ");
/** Di atas Rekap: usulan yang menunggu, lalu semua isian yang masih kurang di periode ini. */
function hiAtasRekap(d, r) {
  const u = hiTerkunci(d) + hiUsulan(d), a = r.flatMap(x => x.isi.map(([i, c]) => [x.o, i, c])).sort((x, y) => y[1] - x[1] || setara(x[0].n, y[0].n)), n = S.hin || 40; if (!hiBisa(d)) return u;
  const k = `<div class="lh-kartu" id="lh-kurangisi">${a.length ? `<button type="button" class="lh-r" data-lh="hisemua" aria-expanded="${!!S.hik}"><b class="lh-kun">${a.length} isian masih kurang di periode ini</b><i></i>${ik("bawah")}</button>${S.hik ? `<div class="ha-orang">${a.slice(0, n).map(([o, i, c]) => HI_BARIS[c](d, o, i, 1)).join("")}</div>${a.length > n ? `<button type="button" class="lh-lagi" data-lh="hilagi">Tampilkan ${Math.min(40, a.length - n)} lagi</button>` : ""}` : ""}<p class="ha-ket">${d.sampai >= S.hariIni ? "Dibereskan sebelum periode ditutup tanggal 25, supaya hitungan gajinya tidak menunggu." : "Periode ini masih bisa diisi sampai periode berikutnya selesai."}</p>` : `<div class="lh-ksg"><b>Semua isian periode ini lengkap</b>${S.lok ? "di " + e(S.lok) : "Tidak ada yang perlu diisi."}</div>`}</div>`;
  return d.isi.atur ? u + k : k + u;
}
/** Bagian bawah kartu satu orang. */
function hiKartuIsi(d, o, r) {
  const bagian = (j, ket, isi) => isi ? `<div class="lh-g lhk-g"><b>${j}</b><span>${ket}</span></div><div class="ha-orang">${isi}</div>` : "", hari = f => d.hari.map((t, i) => f(i) || "").join(""), siang = r.cek.filter(x => { const f = hiPunya(d, o, x[0], "jam"); return /siang/.test(x[1]) && (!f || f.st === "tolak"); }), beda = d.isi.atur && hiBoleh(d, o);
  return bagian("Perlu diisi", r.isi.length + " hari", r.isi.slice().sort((x, y) => y[0] - x[0]).map(([i, c]) => HI_BARIS[c](d, o, i, 2)).join("")) + bagian("Alasan tidak masuk", "", hari(i => hiHuruf(d, o, i) === "x" && hiAlasan(d, o, i) && hiBarisAlasan(d, o, i, 2))) + bagian("Jam yang diisi", "", hari(i => { const f = hiPunya(d, o, i, "jam"); return f && f.st !== "tolak" && hiBarisJam(d, o, i, 2); })) +
    bagian("Lembur", r.lb ? lama(r.lb) : "", hari(i => { const x = hiLembur(d, o, i), m = hiMenit(d, o, i); return x && hiBaris(d, o, i, `sampai ${jm(x.sp)}${x.po ? ", " + e(nPO(x.po)) : x.kt ? ", " + e(x.kt) : ""}, ${x.st === "tunggu" ? "menunggu disetujui" : d.hari[i] > d.utuh ? "dihitung sesudah absennya disalin" : m ? "dihitung " + lama(m) : hiNol(d, o, i)}`, beda && x.st === "ok" ? hiTmb("hibatal", d, o, i, "Batalkan") : "", 2); })) +
    bagian("Perlu dicek", siang.length + " hari", siang.map(([i, t]) => hiBaris(d, o, i, `<span class="lh-kun">${t}</span>`, hiBoleh(d, o) ? hiTmb("hijam", d, o, i, "Betulkan") : "", 2)).join(""));
}

/* ---------- mengirim ---------- */
/** Satu pintu tulisan. Jawabannya membawa isian terbaru satu periode; absensinya tidak dimuat ulang. Sambungan putus: kuncinya ditahan, jadi menekan lagi tidak mencatat dua kali. */
function hiKirim(rute, muatan, kata, urung) {
  const sesi = S.sesi, nama = "hadir-" + muatan.aksi, kunci = rjdKunciIsian_(nama, muatan); hiKabar("");
  return lhKirim_(rute, Object.assign({ idPermintaan: kunci }, muatan)).then(j => {
    rjdKunciLepas_(nama); if (sesi !== S.sesi) return true; const d = HD_[j.periode]; if (d && j.isi) { d.isi = j.isi; hiSusun(d); }
    const bd = $("#lh-lapis .lh-bd"), y = bd ? bd.scrollTop : 0; S.hit = ""; lhGambar(); const b2 = $("#lh-lapis .lh-bd"); if (b2) b2.scrollTop = y; hiKabar(kata, urung ? j.permintaan : ""); return true;
  }, g => { const putus = /terputus|tidak terbaca/.test(g.message); if (!putus) rjdKunciLepas_(nama); if (sesi === S.sesi) { S.hit = ""; lhGambar(); } throw new Error(putus ? g.message + " Tekan lagi; tidak akan tercatat dua kali." : g.message); });
}
let hiJeda = 0;
function hiKabar(t, permintaan) {
  let k = lhEl_("ha-kabar"); if (!k) { if (!t) return; k = document.createElement("div"); k.id = "ha-kabar"; k.className = "lh-app"; k.setAttribute("role", "status"); document.body.appendChild(k); }
  clearTimeout(hiJeda); k.innerHTML = t ? `<span>${e(t)}</span>${permintaan ? `<button type="button" data-lh="hiurung" data-v="${e(permintaan)}">Urungkan</button>` : ""}` : ""; if (t) hiJeda = setTimeout(() => hiKabar(""), permintaan ? 9000 : 6000);
}
/** Kartu isian di atas rjdKartu_: pil dan daftar centang tidak dikenalnya, jadi disisipkan di atas tombolnya. o.kirim(nilai) -> teks sebab ditolak, atau Promise. */
function hiKartu(o) {
  const asalnya = document.activeElement && document.activeElement.dataset.lh ? [document.activeElement.dataset.lh, document.activeElement.dataset.v] : null; let kerja = null;
  const el = rjdKartu_({ id: "ha-form", judul: o.judul, siapa: o.siapa, isian: [], fokus: false, utama: true, tombol: o.tombol, tidak: o.lain ? o.lain[0] : "Tidak jadi", periksa: () => { const h = o.kirim(); if (typeof h === "string") return h; kerja = h; return ""; }, kirim: () => kerja(), diLuar: t => hiKabar(t) }), aksi = el.querySelector(".rjd-ml-aksi");
  const w = document.createElement("div"); w.className = "ha-form"; w.innerHTML = o.isi; aksi.before(w); w.querySelectorAll("input, select").forEach(x => { x.dataset.awal = x.value; });
  /* rjdKartu_ mengenali isian yang berubah dari nilainya; pil dan centang nilainya tetap, jadi ditandai di sini */
  const ubah = () => { w.querySelectorAll("input:is([type=radio], [type=checkbox])").forEach(x => { x.dataset.awal = x.checked === x.defaultChecked ? x.value : "-"; }); if (o.berubah) o.berubah(); }; w.addEventListener("input", ubah); if (o.berubah) o.berubah();
  if (o.lain) { const b = aksi.lastElementChild; b.removeAttribute("data-ml-tutup"); b.addEventListener("click", () => { b.disabled = true; o.lain[1]().then(rjdMlTutup_, g => { b.disabled = false; if (!rjdMlPesan_(g.message, true)) hiKabar(g.message); }); }); }
  if (o.pasang) o.pasang(w); el.addEventListener("close", () => setTimeout(() => { if (asalnya && document.activeElement === document.body) fokus(asalnya); }, 60), { once: true });
}
const hiNilai = n => { const x = $("#ha-form") && $("#ha-form").elements[n]; return x ? String(x.value || "").trim() : ""; }, hiBanyak = n => [...document.querySelectorAll(`#ha-form [name="${n}"]:checked`)].map(x => x.value), hiRk = t => { $("#ha-rk").textContent = t; };
const hiPil = (n, l, p, kini, id) => `<fieldset ${id ? `id="${id}"` : ""}><legend>${l}</legend><div class="pg">${p.map(([v, t]) => `<label><input type="radio" name="${n}" value="${v}" ${String(v) === String(kini) ? "checked" : ""}><span>${t}</span></label>`).join("")}</div></fieldset>`;
const hiKotak = (n, l, a, x = "", b = "") => `<div class="km"><label class="lb" for="ha-${n}">${l}</label><input id="ha-${n}" name="${n}" autocomplete="off" value="${e(a || "")}" ${x}>${b}</div>`, hiSiapa = (d, o, i) => `<b>${e(o.n)}</b>, ${o.no ? o.no + ", " : ""}${e(o.l)}, ${hrp(d.hari[i])}`, HI_JAM = 'inputmode="decimal" placeholder="16.10" maxlength="5"';
const hiKeMenit = v => { const m = /^(\d{1,2})[.:,]?(\d\d)$/.exec(v); return m && +m[1] < 24 && +m[2] < 60 ? m[1] * 60 + +m[2] : null; }, hiAkhir = (d, uang) => d.isi.atur || !uang ? "Tersimpan." : "Terkirim ke admin.";

function hiIsiAlasan(v) {
  const [d, o, i] = hiBuka(v); if (!o) return; const a = hiPunya(d, o, i, "alasan") || {}, lain = d.hari.map((t, h) => h).filter(h => h !== i && hiHuruf(d, o, h) === "x" && !hiAlasan(d, o, h)), uang = () => hiNilai("j") === "cuti" || (hiNilai("j") === "sakit" && hiNilai("surat") === "1");
  hiKartu({ judul: "Kenapa tidak masuk?", siapa: hiSiapa(d, o, i), tombol: "Simpan alasan",
    isi: hiPil("j", "Alasan", Object.entries(HI_AL), a.al) + hiPil("surat", "Surat dokter", [[1, "Ada"], [0, "Tidak ada"]], a.al === "sakit" ? a.sr : "", "ha-surat") + (lain.length ? `<fieldset><legend>Alasan yang sama untuk hari lain</legend><div class="ck">${lain.map(h => `<label><input type="checkbox" name="lain" value="${h}"><span>${hrp(d.hari[h])}</span><small>belum diisi</small></label>`).join("")}</div></fieldset>` : "") + hiKotak("ket", "Keterangan <span>(boleh kosong)</span>", a.kt, 'maxlength="80"') + '<p class="rk" id="ha-rk"></p><button type="button" class="ha-pindah">Sebenarnya masuk, hanya lupa absen</button>',
    pasang: w => w.querySelector(".ha-pindah").addEventListener("click", () => hiIsiJam(v)),
    berubah: () => { const j = hiNilai("j"); $("#ha-surat").hidden = j !== "sakit"; hiRk(d.isi.atur ? "" : uang() ? "Harinya tetap dibayar, jadi menunggu disetujui admin." : j && (j !== "sakit" || hiNilai("surat")) ? "Langsung tersimpan, tidak perlu persetujuan." : ""); },
    kirim: () => { const j = hiNilai("j"), s = hiNilai("surat"); if (!j) return "Pilih alasannya dulu."; if (j === "sakit" && !s) return "Pilih dulu ada surat dokter atau tidak."; const hh = [i, ...hiBanyak("lain").map(Number)].sort((x, y) => x - y);
      return () => hiKirim("isiHadir", Object.assign({ aksi: "alasan", orang: o.n, tanggal: hh.map(h => d.hari[h]), alasan: j, keterangan: hiNilai("ket") }, j === "sakit" ? { surat: s === "1" } : {}), `${depan(o.n)}: ${hiKataAl({ al: j, sr: s === "1" }).toLowerCase()}${hh.length > 1 ? `, ${hh.length} hari` : ""}. ${hiAkhir(d, uang())}`, 1); } });
}
function hiIsiJam(v) {
  const [d, o, i] = hiBuka(v); if (!o) return; const a = o.am[i], f = hiPunya(d, o, i, "jam") || {}, siang = !!a && a[3] === 2, dua = !a || a[3] === 3 || siang, periksa = d.isi.atur && f.st === "tunggu", m0 = f.m || (a && !siang ? a[1] : null), p0 = f.p || (siang ? a[2] : null), pt = hiPetunjuk(d, o, i);
  hiKartu({ judul: periksa ? "Periksa jam pulang" : dua ? "Jam masuk dan pulang" : "Jam pulang yang benar", siapa: hiSiapa(d, o, i) + (!a ? "" : `, masuk ${jm(a[1])}${a[2] === null ? "" : `, absen pulangnya ${jm(a[2])}`}`), tombol: periksa ? "Setujui" : d.isi.atur ? "Simpan jam" : "Kirim usulan",
    isi: (dua ? `<div class="dua">${hiKotak("m", "Masuk", m0 ? jm(m0) : "", HI_JAM.replace("16.10", "07.55"))}${hiKotak("p", "Pulang", p0 ? jm(p0) : "", HI_JAM)}</div>` : hiKotak("p", "Pulang pukul", f.p ? jm(f.p) : "", HI_JAM)) + (pt ? `<p class="rjd-ml-ket">${pt}</p>` : "") + hiPil("seb", "Sebabnya", HI_SEBAB.map(x => [x, x]), f.sb),
    kirim: () => { const m = dua ? hiKeMenit(hiNilai("m")) : a[1], p = hiKeMenit(hiNilai("p")), sb = hiNilai("seb"), B = d.isi.aturan.batas; if (m === null || p === null) return "Tulis jamnya seperti 16.10."; if (siang && m > a[1]) return `Sudah absen masuk pukul ${jm(a[1])}, jadi jam masuknya sebelum itu.`; if (p <= m) return `Jam pulang harus sesudah jam masuk, ${jm(m)}.`; if (p > B) return `Jam pulang lewat ${jm(B)}. Periksa lagi angkanya.`; if (!sb) return "Pilih sebabnya dulu.";
      const sama = periksa && m === f.m && p === f.p && sb === f.sb, kata = `${depan(o.n)} ${siang ? `masuk ${jm(m)}, ` : ""}pulang ${jm(p)}. ${periksa ? "Disetujui." : hiAkhir(d, 1)}`; return () => sama ? hiKirim("putuskanHadir", { aksi: "setuju", id: f.id }, kata, 1) : hiKirim("isiHadir", { aksi: "jam", orang: o.n, tanggal: [d.hari[i]], masuk: m, pulang: p, sebab: sb }, kata, 1); } });
}
function hiIsiMalam(v) {
  const [d, o, i] = hiBuka(v), R = d && d.isi.aturan, j = o && hiAm(d, o, i); if (!j) return; const c = hiCara(d, o, i), lib = c === "libur", p = Math.min(j[2], R.batas), dari = lib ? j[1] : Math.max(R.mulai, j[1]), hit = x => hiHitungLembur(R, c, j[1], x);
  /* hari libur: tiga jam bulat terakhir sebelum pulangnya, dan jam pulangnya sendiri yang terpilih */
  const s = (lib ? Array.from({ length: 13 }, (_, k) => 540 + k * 60) : [1080, 1140, 1200]).filter(x => x < p - 9 && hit(x)).slice(-3).concat(p), ulang = !!hiPunya(d, o, i, "lembur");
  hiKartu({ judul: lib ? "Masuk di hari libur, lembur atau bukan?" : "Pulang malam, lembur atau bukan?", siapa: hiSiapa(d, o, i) + (lib ? `, masuk ${jm(j[1])}` : "") + `, pulang ${jm(j[2])}`, tombol: d.isi.atur ? "Catat lembur" : "Usulkan lembur", lain: ulang ? null : ["Bukan lembur", () => hiKirim("isiHadir", { aksi: "bukan", orang: o.n, tanggal: [d.hari[i]] }, `${depan(o.n)}: bukan lembur. Tersimpan.`, 1)],
    isi: hiPil("s", "Lembur sampai", s.map(x => [x, jm(x)]), lib ? p : undefined) + hiKotak("ket", "Mengerjakan apa", "", 'maxlength="80"') + '<p class="rk" id="ha-rk"></p>', berubah: () => { const x = +hiNilai("s"); hiRk(x ? `Dihitung ${lama(lib ? hit(x) : x - dari)}, dari pukul ${jm(dari)}${lib && x - dari > hit(x) && hit(x) ? ", dipotong istirahat" : ""}.${hiBorong(o.d) ? ` Borongan: ${hiPremi(d)}.` : ""}` : ""); },
    kirim: () => { const x = +hiNilai("s"), ket = hiNilai("ket"); if (!x) return "Pilih sampai pukul berapa."; if (!hit(x)) return "Kurang dari satu jam, jadi tidak dihitung lembur."; if (ket.length < 4) return "Tulis dulu yang dikerjakan."; return () => hiKirim("isiHadir", { aksi: "lembur", orang: [o.n], tanggal: [d.hari[i]], sampai: x, po: "", keterangan: ket }, `Lembur ${depan(o.n)} ${lama(hit(x))}. ${hiAkhir(d, 1)}`, 1); } });
}
/** Orang yang bisa ditulis lembur hari ini: dari periode yang sudah dimuat. Pagi hari pertama periode baru belum ada absennya, jadi periode sebelumnya ikut dilihat. */
function hiOrangLembur() {
  const kini = HD_[perDari(S.hariIni)], ada = {}, sudah = {}, i = kini ? kini.hari.indexOf(S.hariIni) : -1; if (kini && kini.isi) kini.isi.daftar.forEach(x => { if (x.t === S.hariIni && x.jn === "lembur" && x.st !== "tolak") sudah[x.n] = 1; });
  [kini].concat(Object.values(HD_).filter(d => d !== kini && hiBisa(d))).filter(d => d && d.isi).forEach(d => d.orang.forEach(o => { if (!ada[o.n] && !o.z && o.l && hiMilik(d, o.l)) ada[o.n] = { n: o.n, no: o.no, l: o.l, d: o.d, m: d === kini && o.am[i] ? o.am[i][1] : null }; }));
  return Object.values(ada).filter(o => !sudah[o.n]).sort((a, b) => setara(a.n, b.n));
}
function hiIsiLembur() {
  const T = S.hariIni, d = Object.values(HD_).find(x => x.isi), org = hiOrangLembur(), lok = [...new Set(org.map(o => o.l))].sort(setara); if (!d) return; if (!lok.length) { hiKabar("Semua orang di lokasi Anda sudah ditulis lembur hari ini."); return; }
  const hd = HD_[perDari(T)], da = hd && hd.isi ? hd : d, lib = da.isi.aturan.premi !== undefined && !!hd && !!hd.li && !!hd.li[hd.hari.indexOf(T)], bor = a => a.filter(n => hiBorong(org.find(o => o.n === n).d)).length;   // hari libur: operator jahit dihitung sejak jam masuk, jadi "sampai"-nya boleh sebelum 18.00
  const A = da.isi.aturan, l0 = lok.includes(S.lok) ? S.lok : lok[0], daftar = l =>   /* da = periode hari ini kalau sudah dimuat: aturan orang borongan berlaku per periode gaji */ org.filter(o => o.l === l).map(o => `<label><input type="checkbox" name="org" value="${e(o.n)}"><span>${e(o.n)}</span><small>${[o.no, e(o.d), o.m === null ? "" : "masuk " + jm(o.m)].filter(Boolean).join(", ")}</small></label>`).join(""), po = l => [...new Set(deret(geser(T, -14), T).reverse().flatMap(t => (HARI_[t] || []).filter(b => b.l === l && b.po).map(b => b.po)))].map(p => `<option value="${e(p)}">${e(nPO(p))}</option>`).join(""), isiPo = l => `<option value="">Pilih order</option>${po(l)}<option value="?">Order lain, tulis di keterangan</option><option value="-">Bukan untuk order</option>`; let kini = l0;
  hiKartu({ judul: d.isi.atur ? "Catat lembur" : "Usulkan lembur", siapa: `<b>${hrp(T)}</b>${lok.length > 1 ? "" : ", " + e(l0)}`, tombol: d.isi.atur ? "Simpan lembur" : "Kirim usulan",
    isi: (lok.length > 1 ? `<div class="km"><label class="lb" for="ha-lok">Lokasi</label><select id="ha-lok" name="lok">${lok.map(l => `<option value="${e(l)}" ${l === l0 ? "selected" : ""}>${e(l)}</option>`).join("")}</select></div>` : "") + `<fieldset><legend>Siapa saja</legend><div class="ck" id="ha-org">${daftar(l0)}</div></fieldset>` + hiPil("s", "Sampai pukul", (lib ? [720, 900, 1020] : []).concat([1080, 1140, 1200, 1260]).map(x => [x, jm(x)])) + `<div class="km"><label class="lb" for="ha-po">Untuk order</label><select id="ha-po" name="po">${isiPo(l0)}</select></div>` + hiKotak("ket", "Keterangan", "", 'maxlength="80" placeholder="Misalnya: kirim Sabtu pagi"') + '<p class="rk" id="ha-rk"></p>',
    berubah: () => { const l = hiNilai("lok"); if (l && l !== kini) { kini = l; $("#ha-org").innerHTML = daftar(l); $("#ha-po").innerHTML = isiPo(l); } const a = hiBanyak("org"), s = +hiNilai("s"), b = bor(a), batas = s >= A.mulai + A.minimal ? `paling lama ${lama(s - A.mulai)} per orang` : "", sebut = b === a.length ? "Semuanya" : b + " di antaranya";
      hiRk(!a.length || !s ? "" : !(lib && b) ? `${a.length} orang${batas ? ", " + batas : ""}.${b ? ` ${sebut} borongan: ${hiPremi(da)}.` : ""}` : `${a.length} orang. ${sebut} borongan: dihitung sejak jam masuknya, ${hiPremi(da)}.${b < a.length && batas ? ` Yang lain ${batas}.` : ""}`); },
    kirim: () => { const a = hiBanyak("org"), s = +hiNilai("s"), p = hiNilai("po"), ket = hiNilai("ket"); if (!a.length) return "Pilih orangnya dulu."; if (!s) return "Pilih sampai pukul berapa."; if (s < A.mulai + A.minimal && bor(a) < a.length) return `Sebelum pukul ${jm(A.mulai + A.minimal)} hanya untuk operator jahit di hari libur. Yang lain dihitung dari pukul ${jm(A.mulai)}.`; if (!p) return "Pilih ordernya, atau Bukan untuk order."; if (/^[?-]$/.test(p) && ket.length < 4) return p === "-" ? "Bukan untuk order: tulis yang dikerjakan di keterangan." : "Tulis nama ordernya di keterangan.";
      return () => { const ke = () => { S.hv = "hari"; S.hp = perDari(T); S.ht = T; if (S.lok && S.lok !== kini) S.lok = kini; }, sebelum = [S.hv, S.hp, S.ht, S.lok]; ke(); return hiKirim("isiHadir", { aksi: "lembur", orang: a, tanggal: T, sampai: s, po: /^[?-]$/.test(p) ? "" : p, keterangan: ket }, `Lembur ${a.length} orang sampai ${jm(s)}. ${hiAkhir(d, 1)}`, 1).catch(g => { [S.hv, S.hp, S.ht, S.lok] = sebelum; lhGambar(); throw g; }); }; } });
}
/** Menolak satu usulan, atau membatalkan satu lembur yang sudah disetujui. a = isiannya. */
function hiIsiTolak(d, id, a) {
  const x = a[0], batal = x.st === "ok"; hiKartu({ judul: batal ? "Batalkan lembur ini?" : "Tolak usulan ini?", siapa: `${a.length > 1 && x.jn === "lembur" ? `<b>Lembur ${a.length} orang</b>` : `<b>${e(x.n)}</b>`}, ${a.length > 1 && x.jn !== "lembur" ? a.map(y => hr(y.t)).join(", ") : hrp(x.t)}, dari ${hiPengusul(x)}`, tombol: batal ? "Batalkan lembur" : "Tolak usulan", isi: hiKotak("ket", batal ? "Alasan dibatalkan" : "Alasan ditolak", "", 'maxlength="80"', "<p>Terlihat oleh yang mengusulkan.</p>"),
    kirim: () => { const ket = hiNilai("ket"); if (ket.length < 4) return "Tulis alasannya, supaya yang mengusulkan tahu."; return () => hiKirim("putuskanHadir", { aksi: "tolak", id: id, alasan: ket }, batal ? "Lembur dibatalkan." : "Usulan ditolak.", 1); } });
}
const hiKrIsi = v => { const d = HD_[S.hp]; return d && d.isi ? d.isi.daftar.filter(x => x.kr === v && x.st === "tunggu") : []; };
/* Esc di kartu isian hanya menutup kartu isiannya, bukan kartu orang di bawahnya */
document.addEventListener("keydown", ev => { const m = lhEl_("rjd-ml"); if (ev.key === "Escape" && m && m.open) ev.stopPropagation(); }, true);

/* ---------- tab Produktivitas: dari jam kerja tiap line, berapa yang jadi barang ---------- */
/* PD_ = jawaban getProduktivitas (produktivitas.js), delapan minggu sekaligus. Yang menghitung server; di sini hanya dijumlahkan per hari atau per minggu dan digambar. Angka line dipakai untuk semua
   peran; PD_.orang hanya dikirim ke pemilik, admin, dan finance (PD_.rinciOrang), jadi staf produksi tidak punya apa pun untuk dibuka di tingkat orang. null di angka line = isinya kurang dari
   tiga orang, disembunyikan server dari staf. Warna: biru = jadi barang, kuning = belum dilaporkan, garis miring = ada proses yang belum diukur, krem = sisanya. */
let PD_ = null, PQ_ = null;   /* PQ_ = jawaban getProduktivitas { periode: 1 } (produktivitas-periode.js): bentuknya sama, mg[] = enam periode gaji. Diminta baru waktu Bulanan dibuka */
const pdPer = () => S.pv === "per", pdD = () => pdPer() ? PQ_ : PD_; const MGG = /^W\d{4}-\d\d-\d\d$/;
function muatProd(per) {
  const [m, g, s] = per ? ["qm", "qg", "qs"] : ["pm", "pg", "ps"]; if (S[m] || S[g]) return; const sesi = S.sesi; S[m] = 1;
  lhKirim_("getProduktivitas", Object.assign(per ? { periode: 1 } : {}, S[s] ? { segar: 1 } : {})).then(d => { if (per && !d.periode) throw new Error("Servernya belum bisa menghitung per bulan."); if (sesi !== S.sesi) return; if (per) PQ_ = susunProd(d); else PD_ = susunProd(d); S[s] = 0; if (S.md && /^pd/.test(S.md[0]) && !per === !pdPer()) S.md = null; })
    .catch(x => { if (sesi !== S.sesi) return; if (per ? PQ_ : PD_) { S.basi = x.message; S[s] = 0; } else S[g] = x.message; }).then(() => { if (sesi !== S.sesi) return; S[m] = 0; lhGambar(); });
}
function susunProd(d) {
  d.orang = d.orang || []; d.orang.forEach(o => { let n = 0; o.d = [...o.s].map(c => c === "m" || c === "u" ? o.m[n++] : null); });
  d.kerja = d.hari.map((t, i) => i).filter(i => d.line.some(l => l.h[i])); d.mg = d.minggu.map(([a, z]) => deret(d.hari[a], d.hari[z]).map((t, i) => a + i)); d.hm = {}; d.mg.forEach((m, w) => m.forEach(i => { d.hm[i] = w; }));
  d.urut = d.line.map((l, i) => i).sort((a, b) => setara(d.line[a].n, d.line[b].n)); d.nb = i => i < 0 || !d.barang[i] ? "" : d.barang[i][2] || d.barang[i][1]; return d;
}
const pdM = () => { const d = pdD(), w = S.pv === "hari" ? d.hm[d.hari.indexOf(S.pt)] : pdPer() ? d.periode.indexOf(S.pz) : d.mg.findIndex(m => d.hari[m[0]] === S.pw); return w < 0 || w === undefined ? d.mg.length - 1 : w; }, pdI = () => Math.max(0, pdD().hari.indexOf(S.pt)), pdHari = () => S.pv === "hari", pdKW = () => ({ hari: "pt", minggu: "pw", per: "pz" })[S.pv];
/** Minggu dan hari yang dibuka pertama kali: minggu terakhir yang sudah berisi tiga hari kerja. Senin pagi yang tampil masih minggu lalu, bukan persen dari satu hari. Bulanan: periode terakhir yang sudah berisi sepuluh hari kerja. */
function pdBuka() { const d = pdD(), ker = w => d.mg[w].filter(i => d.kerja.includes(i)); if (!d.kerja.length) return; if (pdPer()) { if (d.periode.includes(S.pz)) return; let w = d.mg.length - 1; while (w > 0 && ker(w).length < 10) w--; S.pz = d.periode[ker(w).length < 10 ? d.mg.length - 1 : w]; return; } if (!d.hari.includes(S.pt)) S.pt = d.hari[d.kerja[d.kerja.length - 1]]; if (d.mg.some(m => d.hari[m[0]] === S.pw)) return; let w = d.mg.length - 1; while (w > 0 && ker(w).length < 3) w--; S.pw = d.hari[d.mg[ker(w).length < 3 ? d.mg.length - 1 : w][0]]; }
const jamL = x => { x = Math.round(x); return x < 60 ? x + " menit" : Math.floor(x / 60) + " jam" + (x % 60 ? " " + x % 60 + " menit" : ""); }, ps = x => x === null || x === undefined ? "–" : Math.round(x * 100) + "%", rtg = (a, z) => a === z ? hr(a) : a.slice(0, 7) === z.slice(0, 7) ? `${+a.slice(8)} – ${tg(z)}` : `${tg(a)} – ${tg(z)}`, rwM = w => { const m = pdD().mg[w]; return rtg(pdD().hari[m[0]], pdD().hari[m[m.length - 1]]); }, blM = w => BLP[pdD().periode[w].slice(5) - 1];

/* satu bentuk untuk line, orang, dan semuanya: { hadir, mn menit jadi barang, b hari belum lapor, u sisa menit di hari yang ada proses belum diukur, x tidak masuk, o orang, r persen }.
   ta = orang yang melapor tanpa sekali pun absen di minggu atau periode itu: hari kerjanya hanya sebanyak tanggal laporannya, jadi persennya bisa melambung. tanpa = lebih dari separuh hari line itu
   seperti itu: tidak diberi persen dan tidak ikut di angka paling atas (Cangkringan Agustus 2026 terbaca 187,5%). Harian memakai keadaan minggunya. */
const pdJadi = s => { s.r = s.hadir && !s.tutup && !s.dikit && !s.tanpa ? s.mn / (s.hadir * pdD().jam) : null; return s; };
const pdL = (l, w) => { const x = pdD().line[l].w[w]; return pdJadi(!x ? { hadir: 0, mn: 0, b: 0, u: 0, o: 0, br: 0 } : { hadir: x[3], mn: x[4], b: x[5], u: x[6], o: x[0], br: x[1], tutup: x[4] === null, dikit: pdPer() && x[3] < 10, ta: x[7] || 0, tanpa: x[8] * 2 > x[3] && !(pdPer() && x[3] < 10) }); }, pdLH = (l, i) => { const x = pdD().line[l].h[i]; return pdJadi(!x ? { hadir: 0, mn: 0, b: 0, u: 0, o: 0 } : { hadir: x[0], mn: x[1], b: x[2], u: x[3], o: x[0], tutup: x[1] === null, tanpa: x[1] !== null && pdL(l, pdD().hm[i]).tanpa }); };
const pdTambah = a => pdJadi(a.filter(s => !s.tutup).reduce((t, s) => { (s.tanpa ? ["o"] : ["hadir", "mn", "b", "u", "o"]).forEach(k => { t[k] += s[k]; }); return t; }, { hadir: 0, mn: 0, b: 0, u: 0, o: 0 }));
const pdSemua = (w, i) => pdTambah(pdD().line.map((l, n) => i === undefined ? pdL(n, w) : pdLH(n, i)));
function pdO(o, T) { const s = { hadir: 0, mn: 0, b: 0, u: 0, x: 0, o: 1 }; T.forEach(i => { const c = o.s[i]; if (c === "x") s.x++; if (!"mub".includes(c)) return; s.hadir++; if (c === "b") s.b++; else { s.mn += o.d[i]; if (c === "u") s.u += Math.max(0, pdD().jam - o.d[i]); } }); return pdJadi(s); }
const pdTA = (o, w) => !!o.ta && o.ta.includes(w), pdTanpa = (l, w) => { const q = pdL(l, w); return `<span class="lh-kun">${q.ta >= q.o ? "tidak ada absensi" : `${q.ta} dari ${q.o} orang tanpa absensi`}, belum bisa dinilai</span>`; };
/** Nomor line orang itu pada satu hari. Mingguan: satu line seminggu. Bulanan: bisa pindah di tengah periode (o.t, produktivitas-periode.js). */
const pdDi = (o, i) => o.t ? o.t.filter(x => x[0] <= i).pop()[1] : o.l[pdD().hm[i]], pdSblm = w => pdD().mg.slice(Math.max(0, w - (pdPer() ? 1 : 4)), w).flat();
/** Biasanya = empat minggu sebelumnya, hanya hari yang dilaporkan dan semua prosesnya terukur: lupa lapor tidak terbaca melambat. n = berapa hari paling sedikit. */
const pdRata = (o, T, n) => { const a = T.filter(i => o.s[i] === "m"); return a.length < n ? null : a.reduce((s, i) => s + o.d[i], 0) / a.length / pdD().jam; };
const pdBaru = (o, w) => o.b !== -1 && (pdPer() ? w === o.b : w >= o.b), pdBrT = (o, w) => !pdBaru(o, w) ? "" : pdPer() ? "baru" : `baru ${w - o.b + 1} minggu`, pdLbl = (o, w) => pdBaru(o, w) ? `<span class="pd-br">${pdBrT(o, w)}</span>` : "";
/** Pembanding: mingguan dan bulanan = yang tepat sebelumnya, harian = rata-rata empat minggu sebelumnya. */
const pdLaluL = (l, w) => { if (!w) return null; if (!pdHari()) return pdL(l, w - 1).r; const s = pdTambah([1, 2, 3, 4].filter(n => w - n >= 0).map(n => pdL(l, w - n))); return s.r; };
const pdBanding = (r, l) => l === null || r === null ? "" : `<span class="${!pdHari() && l - r > .08 ? "lh-kun" : ""}"><span class="pd-kb">${pdHari() ? "biasanya" : pdPer() ? "periode lalu" : "minggu lalu"} </span>${ps(l)}</span>`;

/* ---------- satu hari kerja dibagi empat bagian ---------- */
const BAGPD = [["j", "jadi barang"], ["b", "belum dilaporkan"], ["u", "ada proses yang belum diukur"], ["s", "sisanya, sebabnya tidak tercatat"]];
function pdBagi(s) { const n = s.hadir || 1, J = pdD().jam, j = s.mn / n, b = s.b * J / n, u = s.u / n; return { j: j, b: b, u: u, s: Math.max(0, J - j - b - u) }; }
function pdBatang(s, lbr) {
  if (s.tutup || s.tanpa || !s.hadir) return ""; const g = pdBagi(s), t = BAGPD.filter(([k]) => g[k] >= 1), J = t.reduce((a, [k]) => a + g[k], 0);
  return `<div class="pd-jam${lbr ? " pd-t" : ""}" role="img" aria-label="${t.map(([k, n]) => jamL(g[k]) + " " + n).join(", ")}">${t.map(([k, n]) => `<u class="${k}" style="flex:${(g[k] / J).toFixed(4)} 1 0" data-tt="${jamL(g[k])} sehari\n${n}">${lbr && g[k] / J * lbr > 118 && k !== "u" ? `<span>${jamL(g[k])}</span>` : ""}</u>`).join("")}</div>`;
}
const PDLEG = `<div class="pd-leg">${BAGPD.map(([k, n]) => `<span><u class="${k}"></u>${n}</span>`).join("")}</div>`;
/** Kolom kecil: delapan minggu, atau dua belas hari kerja sampai hari yang dibuka. Penuh = 60%, supaya yang rendah pun terbaca. Bulanan: enam periode, penuh = 100%, nama bulannya di bawah tiap kolom. */
function pdKolom(l) {
  const d = pdD(), H = pdHari(), n = d.kerja.indexOf(pdI()), z = Math.max(n, Math.min(11, d.kerja.length - 1)), a = H ? d.kerja.slice(Math.max(0, z - 11), z + 1) : d.mg.map((m, w) => w), Q = pdPer(), nm = x => H ? hr(d.hari[x]) : rwM(x), kini = H ? pdI() : pdM(), v = x => H ? d.hari[x] : Q ? d.periode[x] : d.hari[d.mg[x][0]], r = a.map(x => H ? pdLH(l, x) : pdL(l, x)), isi = s => s.tutup ? "tidak ditampilkan" : !s.hadir ? "tidak ada yang masuk" : s.dikit ? PDDIKIT : s.tanpa ? "tidak ada absensi" : ps(s.r);
  if (r.every(s => s.r === null)) return "";   // seluruhnya disembunyikan server: jangan menggambar kolom kosong yang terbaca nol
  return `<div class="pd-kol">${a.map((x, i) => `<button type="button" data-lh="pke" data-v="${v(x)}" aria-pressed="${x === kini}" aria-label="${nm(x)}, ${isi(r[i])}" data-tt="${isi(r[i])}\n${nm(x)}"><u style="height:${Math.min(100, (r[i].r || 0) / (Q ? 1 : .6) * 100).toFixed(1)}%${r[i].r === null ? ";min-height:0" : ""}"></u></button>`).join("")}</div>${Q ? pdBulan(a) : `<div class="pd-sb"><span>${tg(v(a[0]))}</span><span>${tg(v(a[a.length - 1]))}</span></div>`}`;
}
const PDDIKIT = "terlalu sedikit untuk dinilai", pdBulan = a => `<div class="pd-sb pd-bl">${a.map(w => `<span>${blM(w).slice(0, 3)}</span>`).join("")}</div>`;

/* ---------- yang perlu dilihat ---------- */
const PDRAGU = ["mungkin terlalu lama", "mungkin terlalu singkat", "belum diukur"], pdDetik = x => x[3] > 0 ? A(x[3]) + " detik" : "";
/** Line yang turun terus: paling sedikit dua minggu berturut-turut, jatuhnya lebih dari 8 persen, dan juga turun kalau hari yang belum dilaporkan tidak ikut dihitung. Bulanan: dibanding periode sebelumnya saja, sesudah periodenya berisi sepuluh hari kerja. */
function pdTurun(w) {
  return pdD().urut.map(l => {
    const r = i => i < 0 ? null : pdL(l, i).r, lp = i => { const s = pdL(l, i); return s.hadir > s.b ? s.mn / ((s.hadir - s.b) * pdD().jam) : null; }; const naik = (a, z) => a === null || z === null ? 0 : a - z; let k = 0; while (r(w - k) !== null && r(w - k - 1) !== null && r(w - k) < r(w - k - 1) - .005 && !(k && pdPer())) k++;
    const g = [...Array(k)].map((_, i) => w - k + 1 + i).filter(i => pdD().line[l].w[i][2] !== pdD().line[l].w[i - 1][2]).pop(); return { l: l, k: k, g: g, d: r(w - k), s: r(w), lp: naik(lp(w - k), lp(w)) };
  }).filter(x => x.k >= (pdPer() ? 1 : 2) && x.d - x.s > .08 && x.lp > .08);
}
function pdPerlu(tetap) {
  const d = pdD(), Q = pdPer(), w = pdM(), T = d.mg[w], L = Q && T.filter(i => d.kerja.includes(i)).length < 10 ? [] : pdTurun(w), O = d.orang.map((o, n) => ({ o: o, n: n, b: pdRata(o, pdSblm(w), 6), s: pdRata(o, T, 3) })).filter(x => !pdBaru(x.o, w) && x.b !== null && x.s !== null && x.b - x.s > .12).sort((a, b) => (b.b - b.s) - (a.b - a.s));
  const R = d.ragu.map((x, n) => [x, n]).filter(x => x[0].q[w] > 0).sort((a, b) => b[0].q[w] - a[0].q[w]), P = S.pn ? R : R.slice(0, 6);
  const G = [["l", L.length, Q ? "line turun dari periode lalu" : "line turun terus", L.map(x => `<button type="button" data-lh="pline" data-v="${x.l}"><b>${e(d.line[x.l].n)}</b><span>${ps(x.d)} jadi ${ps(x.s)}</span><small>${Q ? x.g ? `ganti ke ${e(d.nb(d.line[x.l].w[x.g][2]))}` : "barangnya sama" : `${x.k} minggu berturut-turut${x.g ? `, ganti ke ${e(d.nb(d.line[x.l].w[x.g][2]))} ${tg(d.hari[d.mg[x.g][0]])}` : ""}`}</small></button>`).join(""), (Q ? "Tetap turun walau" : "Dibaca per minggu, dan tetap turun walau") + " hari yang belum dilaporkan tidak ikut dihitung."],
    ["o", O.length, Q ? "orang turun jauh dari periode lalu" : "orang turun jauh dari biasanya", O.map(x => `<button type="button" data-lh="pmd" data-v="${x.n}"><b>${e(x.o.n)}</b><span>${ps(x.b)} jadi ${ps(x.s)}</span><small>${e(x.o.l[w] < 0 ? "" : d.line[x.o.l[w]].n)}</small></button>`).join(""), (Q ? "Dibanding periode sebelumnya." : "Dibanding empat minggu sebelumnya.") + " Hari yang belum dilaporkan tidak ikut, dan orang baru tidak dinilai."],
    ["w", R.length, "waktu proses meragukan", P.map(([x, n]) => { const y = d.proses[x.p]; return `<button type="button" data-lh="pmp" data-v="${n}"><b>${e(y[2])}</b><span>${pdDetik(y)}</span><small>${e(d.nb(y[0]))}, ${PDRAGU[x.j]}</small></button>`; }).join("") + (P.length < R.length ? `<button type="button" class="pd-smua" data-lh="psemua">Tampilkan ${R.length - P.length} lagi</button>` : ""), `Yang dikerjakan ${rwM(w)}. Selama waktunya belum dibetulkan, persen ${d.rinciOrang ? "orang dan line" : "line"} yang mengerjakannya ikut salah.`]].filter(g => g[1]);
  return !G.length ? "" : `<div class="lh-kartu" id="pd-perlu">${G.map(([k, n, j, h, p]) => { const on = tetap || S.pb === k, kpl = `<b class="lh-kun">${n} ${j}</b>`; return `<div>${tetap ? `<div class="lh-r">${kpl}</div>` : `<button type="button" class="lh-r" data-lh="pbuka" data-v="${k}" aria-expanded="${on}">${kpl}<i></i>${ik("bawah")}</button>`}${on ? `<div class="pd-pl" data-c="${k}">${h}<p>${p}</p></div>` : ""}</div>`; }).join("")}</div>`;
}

/* Daftar orang: satu baris {o orangnya, n nomornya, s hitungannya, lalu pembandingnya}, bisa diurutkan (S.pu + S.pa), judul kolomnya menempel dan menyebut line yang sedang dibaca (31 Des 2026).
   S.pk = "" (Tanpa kelompok): semua orang dalam satu daftar, line-nya di samping nama. Staf produksi tidak menerima orangnya, jadi tidak punya pilihan ini. */
const PURUT = { n: ["Nama", y => y.o.n], z: ["", y => y.s.b || y.ta ? null : y.lalu], r: ["Persen", y => y.s.r] }, pdSemuaOrg = () => pdD().rinciOrang && !S.pk;
function pdOrang(a, di) {
  const w = pdM(), H = pdHari(), kini = H ? "Biasanya" : pdPer() ? "Periode lalu" : "Minggu lalu", f = PURUT[S.pu][1];
  a.forEach(y => { const o = y.o; y.lalu = H ? pdBaru(o, w) ? null : pdRata(o, pdSblm(w), 6) : w ? pdO(o, pdD().mg[w - 1]).r : null; y.ta = pdTA(o, w); });
  const tmb = k => `<button type="button" class="pd-j${k}${S.pu === k && S.pa > 0 ? " pd-naik" : ""}" data-lh="purut" data-v="${k}" aria-pressed="${S.pu === k}">${PURUT[k][0] || kini}${ik("bawah")}</button>`;
  return `<div class="pd-o"><div class="pd-kpl" role="group" aria-label="Urutkan"><span class="pd-jd">${tmb("n")}<span>${di ? "di " + e(di) : a.length + " orang"}</span></span>${tmb("z")}${tmb("r")}</div>${a.sort((x, y) => banding(f(x), f(y), S.pa) || setara(x.o.n, y.o.n)).map(({ o, n, s, lalu, ta, l }) => `<button type="button" class="lh-r" data-lh="pmd" data-v="${n}"><b>${e(o.n)} ${l ? `<span class="lh-lun">${e(l)}</span> ` : ""}${pdLbl(o, w)}</b><i>${H && s.b ? "–" : ps(s.r)}</i><small>${s.b ? `<span class="lh-kun">${H ? "" : s.b + " hari "}belum lapor</span>` : ta ? '<span class="lh-kun">tanpa absensi</span>' : pdBanding(s.r, lalu)}</small>${pdBatang(s)}</button>`).join("")}</div>`;
}

function tabProd() {
  const d = pdD(), L = lebar(), H = pdHari(), Q = pdPer(), sg = `<div class="lhk-sg pd-sg" role="group" aria-label="Tampilan">${[["hari", "Harian"], ["minggu", "Mingguan"], ["per", "Bulanan"]].map(([k, t]) => `<button type="button" data-lh="pv" data-v="${k}" aria-pressed="${S.pv === k}">${t}</button>`).join("")}</div>`, rg = Q ? "enam periode" : "delapan minggu", G = Q ? S.qg : S.pg;
  if (!d) return `${Q || PQ_ ? `<div class="lh-alat">${sg}</div>` : ""}<div class="lh-kartu">${G ? gagal(G, "ulangprod") : tunggu(`Menghitung ${rg} terakhir, bisa sampai satu menit`)}</div>`;
  if (!d.kerja.length) return `${Q ? `<div class="lh-alat">${sg}</div>` : ""}<div class="lh-kartu">${kosong("Belum ada yang bisa dihitung", `Laporan dan absensi ${rg} terakhir belum ada.`)}</div>`;
  const w = pdM(), i = pdI(), T = H ? [i] : d.mg[w], nm = H ? hr(d.hari[i]) : rwM(w), ke = n => H ? d.kerja[d.kerja.indexOf(i) + n] : d.mg[w + n], sisi = (n, t, k) => `<button type="button" data-lh="pgeser" data-v="${n}" aria-label="${H ? "Hari" : Q ? "Periode" : "Minggu"} ${t}" ${ke(n) === undefined ? "disabled" : ""}>${ik(k)}</button>`;
  const alat = `<div class="lh-alat">${sg}<div class="lh-tgl pd-nav">${sisi(-1, "sebelumnya", "kiri")}<button type="button" data-lh="pop" data-v="${pdKW()}" aria-haspopup="true">${H && L ? hrp(d.hari[i]) : Q && L ? `${blM(w)}, ${nm}` : nm}</button>${sisi(1, "berikutnya", "kanan")}</div>${d.rinciOrang ? pil("pk", S.pk ? "Kelompok: line" : "Tanpa kelompok", !S.pk) : ""}</div>`;
  const kiri = pdPerlu(L), M = H ? pdSemua(w, i) : pdSemua(w), dua = L && kiri, lbr = L ? (Math.min(innerWidth, 1400) - 78) * (dua ? .6 : 1) : innerWidth - 62;
  const isi = pdSemuaOrg() ? pdOrang(d.orang.map((o, n) => ({ o: o, n: n, s: pdO(o, T) })).filter(y => y.s.hadir).map(y => Object.assign(y, { l: gabung([...new Set(T.filter(i => "mub".includes(y.o.s[i])).map(i => pdDi(y.o, i)).filter(l => l >= 0).map(l => d.line[l].n))]) }))) : d.urut.map(l => {
    const s = H ? pdLH(l, i) : pdL(l, w); if (!s.hadir) return ""; const nl = d.line[l].n, on = d.rinciOrang && S.pl === nl, x = d.line[l].w[w], br = x ? x[1] : 0, org = !d.rinciOrang ? [] : d.orang.map((o, n) => ({ o: o, n: n, s: pdO(o, T.filter(i => pdDi(o, i) === l)) })).filter(y => y.s.hadir);
    return `<div class="pd-l" id="pd-l${l}"><h3>${e(nl)}</h3><b class="pd-besar">${ps(s.r)}</b><small>${[`${s.o} orang${!H && br ? `, ${br} baru` : ""}${s.ta && !s.tanpa && !s.dikit && !s.tutup ? `, ${s.ta} tanpa absensi` : ""}`, e(d.nb(x ? x[2] : -1))].filter(Boolean).join(", ")}</small><small${s.tanpa ? ' class="pd-tn"' : ""}>${s.tutup ? "tidak ditampilkan" : s.dikit ? PDDIKIT : s.tanpa ? pdTanpa(l, w) : pdBanding(s.r, pdLaluL(l, w))}</small>${pdKolom(l)}${pdBatang(s)}${d.rinciOrang ? `<button type="button" class="pd-tk" data-lh="pln" data-v="${e(nl)}" aria-expanded="${on}">${on ? "Tutup" : `Lihat ${org.length} orang`} ${ik("bawah")}</button>` : ""}</div>` +
      (on ? pdOrang(org, nl) : "");
  }).join("");
  const tutup = !d.rinciOrang && d.line.some(l => l.w[w] && l.w[w][4] === null), tp = d.urut.filter(l => (H ? pdLH(l, i) : pdL(l, w)).tanpa).map(l => e(d.line[l].n)), ket = `<div class="lh-ket">Persennya = pcs di laporan dikali waktu prosesnya di Pecah Proses, dibagi jam kerja. Satu hari masuk dihitung ${jamL(d.jam)}${d.rinciOrang ? ", sama seperti Simulasi gaji" : ""}. Waktu prosesnya belum memuat kelonggaran, jadi 100% bukan sasaran. Yang dihitung hanya operator jahit: kepala line, cutting, finishing, dan subkon tidak ikut.${Q ? " Periodenya tanggal 26 sampai 25, sama dengan periode gaji. Orang yang pindah line di tengah periode terhitung di kedua line, masing-masing untuk harinya di sana." : ""}${tutup ? " Persen line atau hari yang isinya kurang dari 3 orang tidak ditampilkan." : ""}${d.line.some(l => l.w[w] && l.w[w][7]) ? " Orang tanpa absensi dihitung masuk hanya di tanggal ia melapor, jadi persennya bisa terlalu tinggi." : ""}${tp.length ? ` ${tp.join(", ")} tidak diberi persen dan tidak ikut di angka paling atas, karena lebih dari separuh hari kerjanya seperti itu.` : ""}</div>${d.kurang ? `<div class="lh-ket lh-kun">Arsipnya terlalu panjang untuk dibaca sampai habis, jadi sebelum ${tg(d.kurang)} tidak dihitung.</div>` : ""}`;
  return alat + `<div class="${dua ? "lh-dk" : L ? "" : "lh-dk"}">${kiri ? `<div class="lh-kiri">${kiri}</div>` : ""}<div class="lh-kartu lh-kdf" id="pd-isi"><div class="lh-kj"><h2>${M.hadir ? `Dari ${jamL(d.jam)} kerja, ${jamL(M.mn / M.hadir)} jadi barang` : "Tidak ada yang bisa dihitung"}</h2><span>${Q ? d.jumlah[w] : M.o} orang, ${nm}</span></div><div class="pd-atas">${pdBatang(M, lbr)}${PDLEG}</div>${isi}${ket}</div></div>`;
}
const kabarProd = () => !pdD() ? "Dihitung dari laporan, absensi, dan Pecah Proses" : `Laporan dan absensi sampai ${pdD().sampai ? hr(pdD().sampai) : "belum ada"}, dihitung ${pdD().waktu.slice(0, 10) === S.hariIni ? "" : hr(pdD().waktu.slice(0, 10)) + " "}pukul ${pdD().waktu.slice(11).replace(":", ".")}`;

/** Kartu satu orang dan satu proses: [judul, keterangan, isi]. */
function kartuProd() {
  const d = pdD(), n = +S.md[1]; if (!d) return null; const x = (a, b) => `<div><dt>${a}</dt><dd>${b}</dd></div>`, w = pdM();
  if (S.md[0] === "pdp") {
    const r = d.ragu[n]; if (!r) return null; const p = d.proses[r.p], kos = r.j === 2, pr = document.body.dataset.peran, q = r.q.reduce((a, b) => a + b, 0), org = `${r.o} orang`;
    const kata = kos ? `${p[3] === -1 ? "Proses ini tidak ada di Pecah Proses barangnya" : "Waktunya belum diukur di Pecah Proses"}, jadi ${A(q)} pcs yang dikerjakan ${org} dalam ${pdPer() ? "enam periode" : "delapan minggu"} ini belum terhitung sama sekali.` : `Waktunya tercatat ${pdDetik(p)}. ${r.r === undefined ? `Dari ${r.n} laporan harian ${org} yang hari itu hanya mengerjakan proses ini, hasilnya jauh ${r.j ? "di bawah" : "di atas"} hari-hari mereka yang biasa.` : `Di hari mengerjakan proses ini saja, orang ${r.j ? "hanya " : ""}mencapai rata-rata ${ps(r.r)}, padahal biasanya ${ps(r.u)}.`} Waktu yang tercatat mungkin terlalu ${r.j ? "singkat" : "lama"}.`;
    return [p[2], d.nb(p[0]), `<div class="pd-bd"><p class="pd-ur">${kata}</p>${r.s ? `<table><thead><tr><th scope="col">${kos ? "Yang mengerjakan" : "Hari yang dipakai menilai"}</th><th scope="col" class="lh-k">Pcs</th>${kos ? "" : '<th scope="col" class="lh-k">Hasil</th>'}</tr></thead><tbody>${r.s.map(s => `<tr><td>${e(d.orang[s[0]].n)}<small>${hr(d.hari[s[1]])}</small></td><td class="lh-k">${A(s[2])}</td>${kos ? "" : `<td class="lh-k">${ps(s[3])}</td>`}</tr>`).join("")}</tbody></table>${r.n > r.s.length ? `<div class="lh-ket">${r.s.length} terbaru dari ${r.n} laporan harian, ${org}.</div>` : ""}` : ""}${pr === "full" || pr === "admin" || pr === "produksi" ? `<a class="lh-lagi pd-ke" href="/p/pecah-proses.html">${pr === "produksi" ? "Buka" : "Betulkan di"} Pecah Proses</a>` : ""}</div>`];
  }
  const o = d.orang[n]; if (!o) return null; const Q = pdPer(), T = d.mg[w], s = pdO(o, T), b = pdBaru(o, w) ? null : pdRata(o, pdSblm(w), 6), W = d.mg.slice(Math.max(0, w - 3), w + 1), mx = Math.max(.6, ...W.flat().map(i => (o.d[i] || 0) / d.jam)), nm = o.r || o.n, k = Q ? gabung([...new Set(T.filter(i => "mub".includes(o.s[i])).map(i => d.line[pdDi(o, i)].n))]) : o.l[w] < 0 ? "" : d.line[o.l[w]].n, kini = rwM(w), kj = []; for (let i = 0, r = d.rinci[n][w] || []; i < r.length; i += 2) kj.push([d.proses[r[i]], r[i + 1]]); const mnt = y => y[0][3] > 0 ? y[1] * y[0][3] / 60 : 0;
  const lalu = Q && w ? pdO(o, d.mg[w - 1]).r : null, sm = Q ? d.mg.map(m => pdO(o, m)) : [];
  const kol = Q ? sm.map((y, v) => `<i data-tt="${y.hadir ? ps(y.r) + ", masuk " + y.hadir + " hari" : "Tidak masuk"}\n${rwM(v)}"><u class="${v === w ? "k" : "r"}" style="height:${(Math.min(1, y.r || 0) * 100).toFixed(1)}%${y.r === null ? ";min-height:0" : ""}"></u></i>`).join("") : W.map((m, no) => m.filter(i => hariKe(d.hari[i]) || o.d[i] !== null).map((i, q) => { const c = o.s[i], kl = no && !q ? "w" : "", t = hr(d.hari[i]); return c === "m" || c === "u" ? `<i class="${kl}" data-tt="${ps(o.d[i] / d.jam)}, ${jamL(o.d[i])}\n${t}${c === "u" ? "\nAda proses yang belum diukur" : ""}"><u class="${m === T ? "k" : "r"}" style="height:${Math.min(100, o.d[i] / d.jam / mx * 100).toFixed(1)}%"></u></i>` : c === "b" || c === "x" ? `<i class="${kl}" data-tt="${c === "b" ? "Masuk, belum lapor" : "Tidak masuk"}\n${t}"><u class="${c}"></u></i>` : c === "g" ? `<i class="${kl}" data-tt="Masuk, laporannya tertulis di hari lain minggu itu\n${t}"></i>` : `<i class="${kl}"></i>`; }).join("")).join("");
  return [o.n, [k, pdBrT(o, w)].filter(Boolean).join(", "), `<div class="pd-bd"><dl class="lh-dl">${x(kini, s.hadir ? `<b>${ps(s.r)}</b>, ${jamL(s.mn / s.hadir)} sehari` : "Tidak masuk")}${Q ? x("Periode lalu", lalu === null ? "Belum ada" : ps(lalu)) : x("Biasanya", b === null ? "Belum cukup data" : `${ps(b)}, dari 4 minggu sebelumnya`)}${x("Masuk", s.hadir + " hari" + (s.x ? ", tidak masuk " + s.x : "") + (pdTA(o, w) ? '<br><span class="lh-kun">tidak ada absensi, dihitung dari tanggal laporannya</span>' : ""))}${x("Belum dilaporkan", s.b ? `<span class="lh-kun">${s.b} hari</span>` : "Tidak ada")}</dl><div class="pd-kol" role="img" aria-label="${Q ? "Persen tiap periode: " + sm.map((y, v) => blM(v) + " " + ps(y.r)).join(", ") : `Persen tiap hari, empat minggu sampai ${kini}`}">${kol}</div>${Q ? pdBulan(sm.map((y, v) => v)) : `<div class="pd-sb"><span>${tg(d.hari[W[0][0]])}</span><span>${tg(d.hari[T[T.length - 1]])}</span></div><div class="pd-leg"><span><u class="j"></u>${kini}</span><span><u class="r"></u>sebelumnya</span><span><u class="b"></u>belum lapor</span><span><u class="x"></u>tidak masuk</span></div>`}<table><thead><tr><th scope="col">Dikerjakan ${kini}</th><th scope="col" class="lh-k">Pcs</th><th scope="col" class="lh-k">Jadi barang</th></tr></thead><tbody>${kj.sort((a, c) => mnt(c) - mnt(a) || c[1] - a[1]).map(y => `<tr><td>${e(y[0][2])}<small>${e(d.nb(y[0][0]))}</small></td><td class="lh-k">${A(y[1])}</td><td class="lh-k">${y[0][3] > 0 ? jamL(mnt(y)) : '<span class="lh-kun">belum diukur</span>'}</td></tr>`).join("") || '<tr><td colspan="3">Belum ada laporan.</td></tr>'}</tbody></table>${keTabel({ q: nm, pas: { n: nm }, rg: Q ? "P" + d.periode[w] : "W" + d.hari[T[0]] })}</div>`];
}
/* keterangan kecil saat ditunjuk; di layar sentuh isinya sudah ada di kartunya */
function pdTip(el, x, y) { let t = lhEl_("pd-tt"); if (!el) { if (t) t.hidden = true; return; } if (!t) { t = document.createElement("div"); t.id = "pd-tt"; t.className = "pd-tt"; t.setAttribute("aria-hidden", "true"); document.body.appendChild(t); } t.textContent = el.dataset.tt; t.hidden = false; t.style.left = Math.max(8, Math.min(x - t.offsetWidth / 2, innerWidth - t.offsetWidth - 8)) + "px"; t.style.top = (y - t.offsetHeight - 14 < 8 ? y + 18 : y - t.offsetHeight - 14) + "px"; }
document.addEventListener("pointermove", ev => { if (ev.pointerType !== "touch") pdTip(ev.target.closest ? ev.target.closest(".lh-app [data-tt]") : null, ev.clientX, ev.clientY); });
document.addEventListener("focusin", ev => { const t = ev.target.closest && ev.target.closest(".lh-app [data-tt]"); if (t && t.matches(":focus-visible")) { const r = t.getBoundingClientRect(); pdTip(t, r.left + r.width / 2, r.top); } else pdTip(null); });

/* ---------- tab Per order ---------- */
const barisPO = (P, L) => `<button type="button" class="lh-r${L && S.od === P.id ? " lh-pilih" : ""}" data-lh="od" data-v="${e(P.id)}"><b>${e(nPO(P.id))}</b><i class="${P.merah ? "lh-red" : ""}">${P.merah ? P.merah + " proses kurang dicatat" : ""}</i><small>${e(P.kl)}</small><small>${P.kirim ? `terkirim ${A(P.kirim)} dari ${A(P.pt)}` : `${P.dasar === "order" ? "pesanan" : "potongan"} ${A(P.pt)}`}</small></button>`;
const barisPr = (x, p, v) => `<button type="button" class="lh-r" data-lh="pr" data-v="${v}"><b>${e(p.pr)}</b><i>${A(p.n)}</i><span class="lh-btg"><u class="${p.kurang ? "lh-m" : ""}" style="width:${x.pt ? Math.min(100, p.n / x.pt * 100).toFixed(1) : p.n ? 100 : 0}%"></u></span>${p.kurang ? `<small class="lh-red">Paling sedikit ${A(p.kurang)} pcs belum dicatat</small>` : x.pt && p.n > x.pt && !p.jenis ? `<small class="lh-kun">${A(p.n - x.pt)} pcs lebih dari ${x.dasar}</small>` : !p.n && p.d ? `<small>${e(p.d)}</small>` : ""}</button>`;
function kartuPO(P, bawah) {   // bawah = di bawah kartu sisa kerja, yang sudah menyebut nama ordernya
  const NOL = "Belum pernah dicatat", io = S.order.a.indexOf(P), banyak = P.item.length > 1, dasar = P.dasar === "order" ? "jumlah pesanan" : "potongan";
  /* yang tanpa catatan sama sekali dikumpulkan di bawah dan tidak pernah merah */
  const isi = P.item.map((x, ix) => kel(x.pr.map((p, ip) => [p, ip]).sort((a, b) => !a[0].n - !b[0].n), y => y[0].n ? y[0].d || "Tanpa divisi" : NOL).map(([d, l]) => `<div class="lh-g"><b>${e(d + (banyak ? ", " + x.nm : ""))}</b><span>${d === NOL ? l.length + " proses" : "tercatat"}</span></div>` + l.map(([p, ip]) => barisPr(Object.assign({ dasar: dasar }, x), p, [io, ix, ip].join())).join("")).join("")).join("");
  const ket = [P.dinilai ? "Merah berarti tercatat lebih sedikit daripada yang sudah dikirim, jadi pasti ada yang belum dilaporkan." + (P.item.some(x => x.pr.some(p => !p.n)) ? " Proses yang belum pernah dicatat tidak ikut dinilai." : "") : "Order ini belum bisa dinilai kurang atau tidaknya: " + (P.tgl ? "mulainya lebih lama daripada bagian arsip yang dibaca." : "tanggal pesanannya kosong."), `Garisnya dibandingkan dengan ${P.dasar === "order" ? "jumlah pesanan, karena hasil potongnya belum dicatat" : "jumlah potongan"}.`, P.luar ? `${A(P.luar)} pcs dijahit subkon. Yang belum ada laporannya sudah dikurangkan, jadi merah hanya untuk line sendiri.` : "", ...P.item.filter(x => x.lain).map(x => `Nama style di potongan ${e(x.lain)}, di laporan dan surat jalan ${e(x.nm)}. Di sini keduanya dihitung satu.`)].filter(Boolean).join(" ");
  return `<div class="lh-kartu" id="lh-po"><div class="lh-kj"><h2>${bawah ? "Catatan tiap proses" : e(nPO(P.id))}</h2><span>${P.dasar === "order" ? "pesanan" : "potongan"} ${A(P.pt)}${P.kirim ? ", terkirim " + A(P.kirim) : ""}</span></div>${isi || kosong("Belum ada proses", "Resep prosesnya belum dibuat dan belum ada laporannya.")}<div class="lh-ket">${ket}</div></div>`;
}
/* ---------- tab Per order: sisa kerja (27 Des 2026; A per order dan B per line, keputusan Femri: "keduanya dibutuhkan") ----------
   S.sk = jawaban getSisaKerja (sisa-kerja.js di gs; artinya tiap medan ada di kepala skHitung_). Dua tampilannya membaca jawaban yang sama dan halaman ini tidak
   pernah menghitung tanggal sendiri, jadi tanggal di A dan di B tidak mungkin berbeda. Nama klien dan barang datang dari getLaporanPerOrder.
   Server memerlukan hitungan tab Produktivitas, jadi tab itu ikut dimuat bersamaan dengan daftar ordernya: menunggunya sekali, bukan dua kali berurutan.
   Selama belum ada, atau kalau gagal, daftar order dan catatan tiap prosesnya tetap tampil seperti sebelum ada perkiraan ini. */
function muatSisa() {
  if (S.skm || S.skg || !S.order || S.orderMuat || !S.order.a.length || (S.sk && !S.skb)) return;
  if (!PD_ && !S.pg) { muatProd(); return; } if (S.pm) return;   // keduanya memanggil lhGambar begitu selesai, dan dari sana sampai ke sini lagi
  const sesi = S.sesi; S.skm = 1;
  lhKirim_("getSisaKerja", {}).then(d => { if (sesi !== S.sesi) return; S.sk = d; S.skb = 0; }, g => { if (sesi !== S.sesi) return; if (S.sk) { S.basi = g.message; S.skb = 0; } else S.skg = g.message; })
    .then(() => { if (sesi !== S.sesi) return; S.skm = 0; lhGambar(); });
}
/* tanggal di sini hampir semuanya ke depan: tahunnya baru disebut kalau jauh, supaya Januari tidak terus-menerus bertuliskan tahun */
const tgd = t => Math.abs(ms(t) - ms(S.hariIni)) < 300 * 864e5 ? `${+t.slice(8)} ${BL[t.slice(5, 7) - 1]}` : tg(t), hrd = t => `${NH[hariKe(t)]} ${tgd(t)}`;
const skO = id => (S.sk && S.sk.order[id]) || null, skL = n => S.sk.line.find(l => sama(l.n, n)), gabung = a => a.length > 1 ? a.slice(0, -1).join(", ") + " dan " + a[a.length - 1] : a[0] || "", bolehKe = id => { const t = typeof rjdCariAmbil_ === "function" && rjdCariAmbil_(id); return !!t && rjdCariBoleh_(t, rjdCariPeran_()); };
const pcsO = o => o.pt || o.ps, garis = r => `<span class="lh-btg"><u style="width:${(Math.max(0, Math.min(1, r || 0)) * 100).toFixed(1)}%"></u></span>`, jahitPs = o => o.j < 1 ? Math.min(99, Math.round(o.j * 100)) : 100, kiraan = o => (o.q.length ? "paling cepat " : "") + hrd(o.t);
/* pekerjaan satu line di satu order: sudah selesai, atau berhenti karena tidak ada dasarnya */
const lnSelesai = (o, x) => !x.t && !x.buta && (o.s === "jalan" || !(x.sub ? x.q : x.jam)), lnMacet = o => o.ln.filter(x => !x.t && !lnSelesai(o, x)).map(x => x.n), adaResep = P => P.item.some(x => x.pr.some(p => /^sewing$/i.test(p.d || "")));
/* sebab tidak diberi tanggal: pendek untuk daftar, lengkap untuk rinciannya */
const TANPA = {
  belum: ["Belum dibagi ke line", o => `${A(pcsO(o))} pcs, belum dibagi ke line`, o => o.pt ? "" : "Kainnya belum dipotong, jadi hitungannya memakai jumlah pesanan."],
  proses: ["Belum bisa dikira", (o, P) => `${A(pcsO(o))} pcs, ${adaResep(P) ? "waktu prosesnya belum diukur" : "prosesnya belum diisi"}`, (o, P) => adaResep(P) ? "Waktu proses jahitnya belum ada yang diukur, jadi sisa kerjanya belum bisa dihitung." : "Prosesnya belum diisi di Pecah Proses, jadi sisa kerjanya belum bisa dihitung."],
  kosong: ["Belum bisa dikira", () => "jumlah pesanannya belum ada", () => "Jumlah pesanan dan hasil potongnya belum ada, jadi belum ada yang bisa dihitung."],
  hasil: ["Belum bisa dikira", o => `${gabung(lnMacet(o))} belum punya hasil kerja`, o => `${e(gabung(lnMacet(o)))} belum punya hasil kerja empat minggu terakhir, jadi lamanya belum bisa dihitung.`],
  subkon: ["Belum bisa dikira", o => `${gabung(lnMacet(o))} belum pernah menyetor`, o => `${e(gabung(lnMacet(o)))} belum pernah menyetor, jadi kecepatannya belum diketahui.`],
  luar: ["Tidak dijahit di RJD", () => "tidak dijahit di RJD", () => "Lingkup jasa order ini tanpa jahit, jadi tidak masuk antrean line."],
  lama: ["Lebih dari setahun lagi", () => "lebih dari setahun lagi", () => "Dengan hasil line yang sekarang, order ini belum selesai dalam setahun. Periksa pembagian line atau waktu prosesnya."],
  tutup: ["Sudah terkirim, tinggal ditutup", o => `Terkirim ${A(o.kr)} dari ${A(skPokok(o))}`, o => `Terkirim ${A(o.kr)} dari ${A(skPokok(o))} pcs, tetapi statusnya masih Produksi. Selama belum ditutup, order ini ikut memenuhi daftar order berjalan.`]
};
const skPokok = o => Math.min(o.T || Infinity, o.ps || Infinity);
/** Order dalam urutan layarnya: [yang diberi tanggal menurut tanggalnya, yang tidak, yang tinggal ditutup]. */
function kelompokSisa() {
  const a = S.order.a, k = P => (skO(P.id) || {}).s; return [a.filter(P => k(P) === "jalan").sort((x, y) => { const p = skO(x.id), q = skO(y.id); return p.t < q.t ? -1 : p.t > q.t ? 1 : q.w - p.w; }), a.filter(P => k(P) !== "jalan" && k(P) !== "tutup"), a.filter(P => k(P) === "tutup")];
}
/* yang tanpa tanggal kirim tidak ditandai satu per satu (bisa hampir semuanya), melainkan dihitung sekali di bawah daftarnya */
const batasKirim = o => o.dl ? `<small>kirim ${tgd(o.dl)}</small>` : "", tanpaKirim = () => { const a = S.order.a.map(P => skO(P.id)).filter(o => o && o.s !== "tutup"), n = a.filter(o => !o.dl).length; return !n ? "" : `Tanggal kirim ${n === a.length ? "semua order ini" : `${n} dari ${a.length} order`} belum diisi, jadi lewat atau tidaknya belum bisa dikatakan.`; };
function barisSisa(P) {
  const o = skO(P.id), J = o && o.s === "jalan", kurang = P.merah ? `<small class="lh-kun">${P.merah} proses kurang dicatat</small>` : "";
  return `<button type="button" class="lh-r${lebar() && S.od === P.id ? " lh-pilih" : ""}" data-lh="od" data-v="${e(P.id)}"><b>${e(nPO(P.id))}</b><i>${J ? kiraan(o) : ""}</i>${o && o.ln.length && o.s !== "tutup" ? garis(o.j) : ""}<small>${!o ? "belum ikut dihitung, tekan Perbarui" : J ? `Jahit ${jahitPs(o)}%, ${e(gabung(o.ln.map(x => x.n)))}` : e(TANPA[o.s][1](o, P))}</small>${!o || o.s === "tutup" ? "" : batasKirim(o)}${o && o.w > 0 ? `<small class="lh-red">Lewat ${o.w} hari kerja dari tanggal kirim</small>` : ""}${kurang}</button>`;
}
function daftarSisa() {
  const [J, B, T] = kelompokSisa(), g = (j, k, l) => l.length ? `<div class="lh-g"><b>${j}</b><span>${k}</span></div>` + l.map(barisSisa).join("") : "";
  return `<div class="lh-kartu lhs-k" id="lh-daftar"><div class="lh-kj"><h2>${J.length ? J.length + " order sedang dikerjakan" : "Order berjalan"}</h2><span>${J.length ? "kira-kira selesai" : ""}</span></div>${J.map(barisSisa).join("")}${g("Belum bisa dikira", B.length + " order", B)}${g("Sudah terkirim", "tinggal ditutup", T)}${tanpaKirim() ? `<div class="lh-ket">${tanpaKirim()}</div>` : ""}</div>${kartuCalon()}`;
}
/* order yang belum mulai produksi (S.sk.calon): tidak ada di getLaporanPerOrder, jadi tanpa rincian; server menghitung tiap order seolah giliran berikutnya */
function kartuCalon() {
  const C = (S.sk.calon || []).slice().sort((x, y) => !x.t - !y.t || (x.t < y.t ? -1 : x.t > y.t ? 1 : x.id < y.id ? -1 : 1)); if (!C.length) return "";
  const sebab = { luar: "tidak dijahit di RJD", kosong: "jumlah pesanannya belum ada", proses: "waktu prosesnya belum ada", hasil: "belum ada line yang bisa dihitung" };
  const baris = c => `<div class="lh-r"><b>${e(nPO(c.id))}</b><i>${c.t ? "paling cepat " + hrd(c.t) : ""}</i><small>${[c.ps ? A(c.ps) + " pcs" : "", c.t ? `${c.hk} hari kerja di ${e(c.n)}` : sebab[c.s]].filter(Boolean).join(", ")}</small>${batasKirim(c)}${c.w > 0 ? `<small class="lh-red">Lewat ${c.w} hari kerja dari tanggal kirim</small>` : ""}${c.t && c.ks ? '<small class="lh-kun">Ada proses yang waktunya belum ada</small>' : ""}${c.t && c.bt.length ? `<small class="lh-kun">Antrean ${e(c.n)} belum termasuk ${e(gabung(c.bt.map(nPO)))}</small>` : ""}</div>`;
  return `<div class="lh-kartu lhs-k" id="lh-calon"><div class="lh-kj"><h2>Belum mulai produksi</h2><span>${C.length} order</span></div>${C.map(baris).join("")}<div class="lh-ket">${C.some(c => c.t) ? "Tiap order dihitung sendiri: dijahit satu line sesudah antreannya, di line yang paling cepat selesai. Order lain di daftar ini, waktu potong, dan kedatangan bahan belum termasuk." : "Tanggalnya bisa dikira sesudah waktu proses jahitnya diisi di Pecah Proses."}</div></div>`;
}
/* kalimat tanggal kirim di kepala rincian */
const kataKirim = o => o.s === "tutup" ? "" : o.w > 0 ? `<span class="lh-red">Lewat ${o.w} hari kerja dari tanggal kirim ${tgd(o.dl)}.</span>` : !o.dl ? '<span class="lh-kun">Tanggal kirimnya belum diisi.</span>' : o.t ? `Tanggal kirim ${tgd(o.dl)}, ${o.w ? `masih ada ${-o.w} hari kerja` : "pas di harinya"}.` : o.dl < S.hariIni ? `<span class="lh-red">Tanggal kirimnya ${tgd(o.dl)}, sudah lewat.</span>` : `Tanggal kirim ${tgd(o.dl)}.`;
function barisLn(o, x) {
  const l = x.sub ? null : skL(x.n), beres = lnSelesai(o, x), bagi = o.ln.length > 1 && !x.sub ? [A(x.p) + " pcs"] : [];
  const kata = beres ? [`${A(x.p)} pcs${x.sub ? ", semuanya sudah kembali" : ""}`] : x.sub ? [`${A(x.q)} dari ${A(x.p)} pcs belum disetor`, x.laju ? `biasanya ${A(x.laju)} pcs sehari` : "belum pernah menyetor"]
    : x.buta ? [A(x.p) + " pcs", "waktu prosesnya belum ada"] : bagi.concat(l && l.o ? [`${l.o} orang`].concat(l.p === null ? [] : ["hasil " + ps(l.p)]) : [], !x.t && o.s === "hasil" ? ["belum ada hasil kerja empat minggu terakhir"] : [], x.tunggu ? [`menunggu ${e(nPO(x.tunggu))} selesai`] : []);
  return `<div class="lh-r"><b>${e(x.n)}${x.sub ? ", subkon" : ""}</b><i>${x.t ? hrd(x.t) : beres ? "selesai" : ""}</i><small>${kata.join(", ")}</small>${x.hk ? `<small>${x.hk} hari kerja</small>` : ""}</div>`;
}
function rinciSisa(P, o) {
  const J = o.s === "jalan", barang = gabung([...new Set(P.item.map(x => x.nm).filter(Boolean))]), n = o.pt ? `${A(o.pt)} pcs dipotong` : o.ps ? `${A(o.ps)} pcs dipesan` : "", tahap = (t, a, b, r) => `<div><small>${t}</small>${garis(r)}<b>${a}</b><small>${b}</small></div>`, dituju = (id, h) => bolehKe(id) ? h : "";
  let isi = `<div class="lhs-tgl"><h2>${J ? `${o.q.length ? "Paling cepat selesai" : "Kira-kira selesai"} ${hrd(o.t)}` : TANPA[o.s][0]}</h2><p><b>${e(nPO(P.id))}</b>${P.kl ? ", " + e(P.kl) : ""}. ${[e(barang), n].filter(Boolean).join(", ")}. ${kataKirim(o)}</p></div>`;
  if (o.s !== "tutup" && o.s !== "kosong" && (o.ln.length || o.s === "luar")) isi += `<div class="lhs-th">${tahap("Potong", o.pt ? A(o.pt) + " pcs" : "belum", o.ps ? "pesanan " + A(o.ps) : "", o.ps ? o.pt / o.ps : 1)}${o.s === "luar" ? "" : tahap("Jahit", jahitPs(o) + "%", A(o.st) + " pcs disetor", o.j)}${tahap("Finishing", A(o.h) + " pcs", o.kr ? A(o.kr) + " terkirim" : "belum ada yang dikirim", o.T ? o.h / o.T : 0)}</div>`;
  if (o.s === "belum" && o.pl && o.pl.length) isi += `<div class="lh-g"><b>Kalau dikerjakan satu line saja</b><span>lama jahitnya</span></div>` + o.pl.map(([l, h, t]) => `<div class="lh-r"><b>${e(l)}</b><i>${h} hari kerja</i><small>${t ? "kosong sesudah " + hrd(t) : "tidak ada antrean"}</small><small>${(skL(l) || {}).o || 0} orang</small></div>`).join("");
  if (o.ln.length && o.s !== "tutup" && o.s !== "luar") isi += `<div class="lh-g"><b>Yang menjahit</b><span>jahitnya selesai</span></div>` + o.ln.map(x => barisLn(o, x)).join("") + (o.u ? `<div class="lh-r"><b>Belum dibagi ke line</b><i>${A(o.u)} pcs</i><small class="lh-kun">Belum ikut dihitung</small></div>` : "");
  if (o.pr.length && o.s !== "tutup" && o.s !== "luar") {
    /* yang paling lama di atas; yang waktunya belum diukur di bawah, karena lamanya memang tidak diketahui */
    const a = o.pr.map(p => ({ p: p[0], nm: p[1], sisa: p[2] - p[3], jadi: p[3], pcs: p[2], dt: p[4], st: p[5], mn: (p[2] - p[3]) * p[4] / 60 })).sort((x, y) => !x.dt - !y.dt || y.mn - x.mn), ada = a.filter(x => x.dt), tampil = S.osm ? a : ada.slice(0, 5).concat(a.filter(x => !x.dt).slice(0, 3)), io = S.order.a.indexOf(P);
    const ke = x => { const ix = P.item.findIndex(y => !x.nm || y.nm === x.nm), ip = ix < 0 ? -1 : P.item[ix].pr.findIndex(p => sama(p.pr, x.p) && /^sewing$/i.test(p.d || "")); return ip < 0 ? "" : [io, ix, ip].join(); };
    isi += `<div class="lh-g"><b>Proses jahit yang tersisa</b><span>${o.jam >= 1 ? A(Math.round(o.jam)) + " jam waktu proses" : ""}</span></div>` + tampil.map(x => { const v = ke(x), t = v ? "button" : "div"; return `<${t}${v ? ` type="button" data-lh="prs" data-v="${v}"` : ""} class="lh-r"><b>${e(x.p)}${x.nm ? ", " + e(x.nm) : ""}</b><i>${A(x.sisa)} pcs lagi</i>${garis(x.pcs ? x.jadi / x.pcs : 0)}<small>${A(x.jadi)} dari ${A(x.pcs)} pcs${x.st ? ", dihitung dari setoran" : ""}</small>${x.dt ? `<small>${x.mn >= 60 ? A(Math.round(x.mn / 60)) + " jam" : Math.max(1, Math.round(x.mn)) + " menit"}</small>` : '<small class="lh-kun">Waktunya belum diukur, jadi belum ikut dihitung</small>'}</${t}>`; }).join("");
    if (a.length > tampil.length || S.osm) isi += `<button type="button" class="lh-lagi" data-lh="osm">${S.osm ? "Yang paling lama saja" : `Tampilkan semua ${a.length} proses`}</button>`;
  }
  const cepat = o.q.map(q => ({ bagi: `${A(o.u)} pcs belum dibagi ke line`, ukur: "ada proses yang waktunya belum diukur", potong: o.pt ? `baru ${A(o.pt)} dari ${A(o.ps)} pcs yang dipotong` : "kainnya belum dipotong", finishing: "laju finishingnya belum diketahui" }[q])).filter(Boolean);
  const jahit = o.ln.map(x => x.t).sort().pop() || "";   // jaraknya jauh dari tanggal selesai = antre finishing; tanpa keterangan ini dua tanggal di kartu yang sama terbaca bertentangan
  const ket = [J ? "" : TANPA[o.s][2](o, P), J && cepat.length ? `Disebut paling cepat karena ${gabung(cepat)}.` : o.s === "belum" && o.q.includes("ukur") ? "Ada proses yang waktunya belum diukur, jadi jahitnya bisa lebih lama daripada ini." : "", o.tb ? "Pembagiannya belum dicatat di Bagi ke Line, jadi line-nya diambil dari laporan harian." : "",
    J && o.ln.length && o.ln.every(x => lnSelesai(o, x)) && !o.u ? "Jahitnya sudah selesai, tinggal finishing." : J && jahit && ms(o.t) - ms(jahit) > 4 * 864e5 ? `Jahitnya selesai ${tgd(jahit)}, sesudah itu antre finishing bersama order lain.` : "", J ? `Perkiraan ini memakai hasil tiap line empat minggu terakhir${S.sk.fin ? ` dan laju finishing ${A(S.sk.fin)} pcs sehari` : ""}. Hari yang waktu prosesnya belum diukur tidak ikut dinilai. Barang yang sudah disetor atau dikirim dihitung selesai, walaupun laporannya kurang. Minggu dan libur tidak dihitung. Line mengerjakan yang tanggal kirimnya paling dekat lebih dulu.` : ""].filter(Boolean).join(" ");
  if (ket) isi += `<div class="lh-ket">${ket}</div>`;
  if (o.s === "tutup") isi += dituju("hal-orderlist", `<button type="button" class="lhs-is" data-lh="oorder" data-v="${e(P.id)}">Buka ordernya</button>`);
  if (o.s === "proses") isi += dituju("hal-pecah-proses", '<a class="lhs-is" href="/p/pecah-proses.html">Isi Pecah Proses</a>');
  return `<div class="lh-kartu lhs-k" id="lh-sisa">${isi}</div>`;
}

/* ---------- tampilan Per line: antrean tiap line di garis hari kerja ---------- */
function barisLine(l, N) {
  const X = S.sk.sumbu, q = l.q.map(([id, a, z, t]) => ({ id: id, a: a, z: z, t: t, telat: (skO(id) || {}).w > 0 })), kosong = !q.length && !l.bt.length, kata = x => `${e(nPO(x.id))}${x.t ? `, jahit selesai ${hrd(x.t)}` : ""}`, dalam = x => x.a !== null && x.z !== null && x.a < N;
  const batang = q.filter(dalam).map(x => `<button type="button" class="${x.telat ? "lhs-t" : ""}" data-lh="oke" data-v="${e(x.id)}" style="left:${(x.a / N * 100).toFixed(2)}%;width:${((Math.min(N, x.z) - x.a) / N * 100).toFixed(2)}%" aria-label="${kata(x)}${x.telat ? ", lewat dari tanggal kirim" : ""}" title="${kata(x)}"><span>${e(nPO(x.id))}</span></button>`).join("");
  return `<div class="lhs-l"><h3>${e(l.n)}</h3><b class="${kosong || (l.t && l.hk && l.hk < 6 && !l.bt.length) ? "lh-kun" : ""}">${l.t ? hrd(l.t) : kosong ? "kosong" : ""}</b><small>${[l.o ? `${l.o} orang` : "belum ada hasil kerja empat minggu terakhir", l.o && l.p !== null ? "hasil " + ps(l.p) : ""].filter(Boolean).join(", ")}</small><small>${l.t && l.hk ? l.hk + " hari kerja" : kosong ? "tidak ada antrean" : !l.t && q.length ? "belum bisa dihitung" : ""}</small>`
    + (batang ? `<div class="lhs-gr" style="--n:${N}">${batang}</div><div class="lhs-hr">${[0, 1, 2].map(i => `<span>${X[i * N / 3] ? tgd(X[i * N / 3]) : ""}</span>`).join("")}</div>` : "")
    /* nama yang tidak muat di batangnya (muatNama) dan order yang gilirannya di luar garis ditulis di bawahnya */
    + (q.length ? `<div class="lhs-nm">${q.map(x => `<button type="button" class="${x.telat ? "lh-red" : ""}${dalam(x) ? "" : " lhs-lr"}" data-lh="oke" data-v="${e(x.id)}">${kata(x)}</button>`).join("")}</div>` : "")
    + (l.bt.length ? `<small class="lh-kun">${e(gabung(l.bt.map(nPO)))} belum ikut dihitung, waktu prosesnya belum ada</small>` : "") + "</div>";
}
function tabLine() {
  const L = S.sk.line, isi = L.filter(l => l.o), bebas = isi.filter(l => !l.q.length && !l.bt.length), awal = isi.filter(l => l.t && !l.bt.length)[0], N = Math.max(6, Math.min(18, Math.ceil(S.sk.sumbu.length / 3) * 3)), semua = S.order.a.map(P => [P, skO(P.id)]).filter(x => x[1]);
  const judul = bebas.length ? `${e(gabung(bebas.map(l => l.n)))} tidak punya antrean` : awal ? `${e(awal.n)} paling cepat kehabisan kerjaan` : "Antrean tiap line", telat = L.some(l => l.q.some(x => (skO(x[0]) || {}).w > 0));
  const utama = `<div class="lh-kartu" id="lh-line"><div class="lh-kj"><h2>${judul}</h2><span>cukup sampai</span></div>${L.length ? L.map(l => barisLine(l, N)).join("") : kosong("Belum ada line yang bisa dihitung", "Hasil kerja line empat minggu terakhir belum ada.")}<div class="lh-ket">${telat ? "Merah: ordernya diperkirakan lewat dari tanggal kirim. " : ""}Panjangnya dihitung dari sisa proses jahit dan hasil line empat minggu terakhir. Yang tanggal kirimnya paling dekat dikerjakan dulu, yang tanpa tanggal sesudahnya. Ketuk satu order untuk melihat rinciannya.</div></div>`;
  const bagi = semua.filter(([, o]) => o.s !== "tutup" && o.s !== "luar" && o.s !== "kosong" && o.u > 0), sub = semua.flatMap(([P, o]) => o.s === "tutup" || o.s === "luar" ? [] : o.ln.filter(x => x.sub && !lnSelesai(o, x)).map(x => [P, o, x]));
  const samping = `<div class="lh-kartu" id="lh-bagi"><div class="lh-kj"><h2>Belum dibagi ke line</h2><span>${bagi.length ? bagi.length + " order" : ""}</span></div>${bagi.length ? bagi.map(([P, o]) => `<button type="button" class="lh-r" data-lh="oke" data-v="${e(P.id)}"><b>${e(nPO(P.id))}</b><i>${A(o.u)} pcs</i><small>${o.s === "proses" ? e(TANPA.proses[1](o, P).split(", ")[1]) : o.ln.length ? `dari ${A(o.T)} pcs` : o.pt ? "sudah dipotong" : "belum dipotong"}</small>${batasKirim(o)}</button>`).join("") : '<div class="lh-ket">Semua order yang dijahit sudah dibagi.</div>'}</div>`
    + (sub.length ? `<div class="lh-kartu" id="lh-subkon"><div class="lh-kj"><h2>Di subkon</h2><span>jahitnya selesai</span></div>${sub.map(([P, , x]) => `<button type="button" class="lh-r" data-lh="oke" data-v="${e(P.id)}"><b>${e(x.n)}</b><i>${x.t ? hrd(x.t) : ""}</i><small>${e(nPO(P.id))}, ${A(x.q)} dari ${A(x.p)} pcs belum disetor</small>${x.laju ? "" : '<small class="lh-kun">Belum pernah menyetor, jadi belum bisa dikira</small>'}</button>`).join("")}</div>` : "");
  return lebar() ? `<div class="lh-dk"><div class="lh-kiri">${samping}</div>${utama}</div>` : utama + samping;
}
/* nama order yang tidak muat di batangnya dipindah ke bawah garis: tidak ada yang terpotong, dan tetap ada yang cukup besar untuk diketuk */
function muatNama() {
  document.querySelectorAll(".lh-app .lhs-l").forEach(l => {
    const nm = l.querySelector(".lhs-nm"); if (!nm) return;
    l.querySelectorAll(".lhs-gr button").forEach(b => { b.classList.remove("lhs-smp"); const t = b.firstElementChild, sempit = t.scrollWidth > t.clientWidth; b.classList.toggle("lhs-smp", sempit); [...nm.children].forEach(k => { if (k.dataset.v === b.dataset.v) k.hidden = !sempit; }); });
    nm.hidden = ![...nm.children].some(k => !k.hidden);
  });
}

/* ---------- tab Per order: kerangkanya ---------- */
function tabOrder() {
  if (!S.order) return `<div class="lh-kartu">${S.orderGalat ? gagal(S.orderGalat, "ulangorder") : tunggu("Menghitung semua order berjalan")}</div>`;
  const L = lebar(), a = S.order.a, siap = !!S.sk; if (!a.length) return `<div class="lh-kartu">${kosong("Tidak ada order berjalan", "Yang tampil di sini order berstatus Produksi.")}</div>`;
  if (L && (S.oda || !a.some(P => P.id === S.od))) { S.od = (siap ? kelompokSisa().flat() : a)[0].id; S.oda = 1; }   // yang dipilihkan ikut berpindah begitu urutannya berubah; yang dipilih orangnya tidak
  const P = S.ov === "po" ? a.find(x => x.id === S.od) : null, o = P && skO(P.id), rinci = P ? (o ? rinciSisa(P, o) : "") + kartuPO(P, !!o) : "";
  if (P && !L) return `<button type="button" class="lh-bal" data-lh="od" data-v="">${ik("kiri")} ${S.oas ? "Per line" : "Semua order"}</button>${rinci}`;
  const atas = `<div class="lh-alat"><div class="lhk-sg" role="group" aria-label="Tampilan">${[["po", "Per order"], ["ln", "Per line"]].map(([k, t]) => `<button type="button" data-lh="ov" data-v="${k}" aria-pressed="${S.ov === k}">${t}</button>`).join("")}</div></div>`;
  if (S.ov === "ln") return atas + (siap ? tabLine() : `<div class="lh-kartu">${S.skg ? gagal(S.skg, "ulangsisa") : tunggu("Menghitung antrean tiap line")}</div>`);
  const kabar = siap ? "" : S.skg ? `<div class="lh-ket" role="alert"><span class="lh-red">Perkiraan selesainya belum bisa dihitung.</span> ${e(S.skg)} <button type="button" class="lh-tt" data-lh="ulangsisa">Coba lagi</button></div>` : '<div class="lh-ket" role="status">Menghitung perkiraan selesai</div>';
  const daftar = siap ? daftarSisa() : `<div class="lh-kartu" id="lh-daftar"><div class="lh-kj"><h2>Order berjalan</h2><span>${a.length} order</span></div>${kabar}${a.map(x => barisPO(x, L)).join("")}</div>`;
  return atas + (L ? `<div class="lh-dk"><div class="lh-kiri">${daftar}</div><div class="lh-kiri">${rinci}</div></div>` : daftar);
}
/** Menutup order di HP: kembali ke tampilan tempat order itu dibuka. */
function tutupOrder() { S.od = ""; if (S.oas) S.ov = S.oas; S.oas = ""; }
/** Dari kotak Cari: true = terbuka, false = datanya belum tiba (dicoba lagi), teks = sebab tidak bisa. */
function lhBukaOrder_(id) {
  if (!S.hariIni || S.tab !== "order") return false; if (!S.order) return S.orderGalat ? "Daftar order belum bisa dimuat. " + S.orderGalat : false;
  const P = S.order.a.find(x => String(x.id) === String(id)); if (!P) return "Order " + nPO(id) + " tidak ada di daftar order berjalan.";
  S.md = null; S.ov = "po"; S.oas = ""; S.oda = S.osm = 0; S.od = P.id; lhGambar(); scrollTo(0, 0); return true;
}
window.lhBukaOrder_ = lhBukaOrder_;

/* ---------- tab Kurang lapor (28 Des 2026, Femri: "Ya, bangun A lalu B"): yang sudah disetor tiap line dibandingkan dengan laporan jahitnya ----------
   KR_[periode] = jawaban getKurangLapor (kurang-lapor.js di gs; artinya tiap medan ada di kepala krgHitung_). Yang menilai server, di sini hanya digambar. Tanpa rupiah: tab ini dibuka semua staf.
   S.kp periode gajinya ("2026-12"), S.kl line yang dibuka, S.kb barang yang dibuka (null = belum dipilih orangnya), S.km sedang diminta, S.kg sebab gagalnya, S.ks minta dihitung ulang
   (bilangan: naik lagi selagi ada permintaan di jalan = jawabannya sudah basi, minta sekali lagi). */
let KR_ = {};
function muatKurang() {
  if (S.km || S.kg || (S.kp && KR_[S.kp] && !S.ks)) return; const sesi = S.sesi, p = S.kp, ks = S.ks; S.km = 1;
  lhKirim_("getKurangLapor", Object.assign(p ? { periode: p.replace("-", " ") } : {}, S.ks ? { segar: true } : {})).then(d => { if (sesi !== S.sesi) return; const k = d.periode.replace(" ", "-"); KR_[k] = d; if (!p) S.kp = k; if (S.kp === k && S.ks === ks) S.ks = 0; }, g => { if (sesi !== S.sesi) return; if (KR_[p]) { S.basi = g.message; S.ks = 0; } else S.kg = g.message; })
    .then(() => { if (sesi !== S.sesi) return; S.km = 0; lhGambar(); });
}
const krPs = l => l.kurang ? Math.max(0, Math.min(99, Math.floor((1 - l.kurang / l.perlu) * 100))) : 100, krJam = dt => { const m = Math.max(1, Math.round(dt / 60)); return m < 60 ? m + " menit" : (m < 600 ? Number((m / 60).toFixed(1)).toLocaleString("id-ID") : A(Math.round(m / 60))) + " jam"; }, krPr = l => l.barang.reduce((n, b) => n + b.pr.length, 0), krKunci = b => b.po + "|" + b.nm;
/* catatan siswa PKL satu line (lapor-pkl.js di gs); line yang sudah lengkap berkat catatan itu tetap bisa dibuka, karena di sanalah catatannya dibatalkan */
const krPkl = (d, l) => (d.pkl || []).filter(x => x.n === l.n), krIsi = d => l => l.barang.length || krPkl(d, l).length, krPcs = a => a.reduce((n, x) => n + x.q, 0), krPukul = w => w.slice(11, 16).replace(":", ".");
/** Catatan siswa PKL dikelompokkan menurut kirimannya (km dari server: dicatat bersama, sekali kirim), urutannya tetap. */
const krKiriman = pk => { const u = [], g = {}; pk.forEach(x => { const k = x.km || x.kir; if (!g[k]) u.push(g[k] = []); g[k].push(x); }); return u; }, krBersama = (d, c) => krKiriman(krPkl(d, { n: c.n })).find(a => a.some(x => x.kir === c.kir)) || [c];
const krLine = () => { const d = KR_[S.kp]; return !d ? null : d.line.find(l => l.n === S.kl && krIsi(d)(l)) || (lebar() && (d.line.find(l => l.barang.length) || d.line.find(krIsi(d)))) || null; }, krBuka = l => S.kb !== null ? S.kb : !l.barang.length ? "pkl" : lebar() || l.barang.length === 1 ? krKunci(l.barang[0]) : "";
/** Siapa yang biasa mengerjakannya; minus = belum pernah di order ini, pernahnya di order lain. */
function krSiapa(d, q) { const o = q[4].slice(0, 2).map(x => d.kamus.n[x[0]]), nol = !q[3]; return !o.length ? nol ? "Belum pernah dilaporkan" : "" : nol ? `Belum pernah dilaporkan, biasanya ${gabung(o)}` : `Biasanya ${gabung(o)}`; }
function barisKurang(d, l, pilih) {
  const isi = `<b>${e(l.n)}</b><i>${!l.setor ? "" : l.kurang ? krPs(l) + "% lengkap" : "Lengkap"}</i>${l.setor ? garis(1 - l.kurang / l.perlu) : ""}`, nanti = l.nanti ? `<small>${A(l.nanti)} pcs belum bisa diperiksa</small>` : "";
  const setor = `<small>disetor ${A(l.setor)} pcs</small>`; if (!krIsi(d)(l)) return `<div class="lh-r">${isi}${setor}${nanti}</div>`;
  if (!l.barang.length) return `<button type="button" class="lh-r${pilih ? " lh-pilih" : ""}" data-lh="kline" data-v="${e(l.n)}">${isi}${setor}${nanti || `<small>${A(krPcs(krPkl(d, l)))} pcs oleh siswa PKL</small>`}</button>`;
  return `<button type="button" class="lh-r${pilih ? " lh-pilih" : ""}" data-lh="kline" data-v="${e(l.n)}"><b>${e(l.n)}</b><i>${krPs(l)}% lengkap</i>${garis(1 - l.kurang / l.perlu)}<small>${A(krPr(l))} proses kurang ${A(l.kurang)} pcs</small><small>${l.detik ? krJam(l.detik) : ""}</small></button>`;
}
function rinciKurang(d, l) {
  const buka = krBuka(l), pk = krPkl(d, l), th = (a, b, c) => `<div><small>${a}</small><b>${b}</b><small>${c}</small></div>`;
  return `<div class="lh-kartu" id="lh-kurang-line"><div class="lhs-tgl"><h2>${e(l.n)}</h2><p>${d.ulang && S.km ? "Menghitung ulang sesudah catatannya dibatalkan" : krPs(l) + "% laporannya lengkap"}${l.kepala ? `, kepala line <b>${e(l.kepala)}</b>` : ""}</p></div><div class="lhs-th">${th("Disetor", A(l.setor) + " pcs", "di periode ini")}${th("Kurang", A(l.kurang) + " pcs", A(krPr(l)) + " proses")}${th("Setara", l.detik ? krJam(l.detik) : l.kurang ? "belum diukur" : "0 jam", "waktu kerja")}</div>`
    + l.barang.map((b, i) => { const k = krKunci(b), on = k === buka; return `<button type="button" class="lh-r" data-lh="kbrg" data-v="${e(k)}" aria-expanded="${on}"><b>${e(b.nm)}</b><i>${b.pr.length} dari ${b.np} proses</i>${ik("bawah")}<small>${e([nPO(b.po), b.kl].filter(Boolean).join(", "))}</small><small>${b.detik ? krJam(b.detik) : ""}</small></button>`
      + (on ? `<div class="lh-dlm"><div class="lh-g"><b>Disetor ${A(b.total)} pcs</b><span>belum dilaporkan</span></div>${d.bolehPkl ? `<div class="lh-pkb"><span>Ada yang dikerjakan siswa PKL?</span><button type="button" class="lh-btn" data-lh="kpkb" data-v="${e([l.n, i].join("|"))}">Pilih proses</button></div>` : ""}${b.pr.map((q, j) => `<button type="button" class="lh-r" data-lh="kpr" data-v="${e([l.n, i, j].join("|"))}"><b>${e(q[0])}</b><i>${A(q[1])} pcs</i>${krSiapa(d, q) ? `<small>${e(krSiapa(d, q))}</small>` : ""}</button>`).join("")}</div>` : ""); }).join("")
    + (pk.length ? `<button type="button" class="lh-r" data-lh="kbrg" data-v="pkl" aria-expanded="${buka === "pkl"}"><b>Dikerjakan siswa PKL</b><i>${A(krPcs(pk))} pcs</i>${ik("bawah")}<small>${pk.length} catatan, tidak diupah</small></button>${buka === "pkl" ? `<div class="lh-dlm">${krKiriman(pk).map(a => `<div class="lh-g"><b>${e(a[0].nm + (pk.some(x => x.nm === a[0].nm && x.po !== a[0].po) ? ", " + nPO(a[0].po) : ""))}</b><span>${a.length} proses${a[0].wk ? ", dicatat " + (a[0].wk.slice(0, 10) === S.hariIni ? krPukul(a[0].wk) : tg(a[0].wk.slice(0, 10))) : ""}</span></div>${a.map(x => `<button type="button" class="lh-r" data-lh="kcat" data-v="${e(x.kir)}"><b>${e(x.pr)}</b><i>${A(x.q)} pcs</i></button>`).join("")}`).join("")}</div>` : ""}` : "")
    + `<div class="lh-ket">${l.simpro ? "Yang lupa diisi dilaporkan lewat Isi laporan, dan langsung terhitung di sini." : "Yang lupa diisi dilaporkan lewat AppSheet, dan terhitung di sini sesudah salinan malamnya."}${l.lama ? ` ${A(l.lama)} pcs lagi sudah kurang sejak sebelum ${tg(d.dari)}, jadi tidak dihitung di periode ini.` : ""}</div></div>`;
}
function tabKurang() {
  const d = KR_[S.kp], L = lebar(), kini = perDari(S.hariIni), nav = !S.kp ? "" : `<div class="lh-alat"><div class="lh-tgl"><button type="button" data-lh="kgeser" data-v="-1" aria-label="Periode sebelumnya" ${S.kp > "2025-05" ? "" : "disabled"}>${ik("kiri")}</button><button type="button" data-lh="pop" data-v="kp" aria-haspopup="true">${namaPer(S.kp)}</button><button type="button" data-lh="kgeser" data-v="1" aria-label="Periode berikutnya" ${S.kp < kini ? "" : "disabled"}>${ik("kanan")}</button></div></div>`;
  if (!d) return nav + `<div class="lh-kartu">${S.kg ? gagal(S.kg, "ulangkurang") : tunggu("Mencocokkan setoran dengan laporannya, bisa sampai setengah menit")}</div>`;
  const l = krLine(), rinci = l ? rinciKurang(d, l) : ""; if (rinci && !L) return `<button type="button" class="lh-bal" data-lh="kline" data-v="">${ik("kiri")} Semua line</button>${rinci}`;
  const n = d.line.reduce((s, x) => s + krPr(x), 0), dt = d.line.reduce((s, x) => s + x.detik, 0), nanti = d.line.reduce((s, x) => s + x.nanti, 0), tak = d.takDinilai, ada = d.line.some(x => x.setor);
  if (!d.line.length && !tak.length) return nav + `<div class="lh-kartu">${kosong("Belum ada setoran di periode ini", "Coba periode lain.")}</div>`;
  const ket = [nanti ? `${A(nanti)} pcs disetor sesudah laporan terakhir masuk (${hr(d.akhir)}), jadi belum bisa diperiksa.` : "", ada ? "Yang disetor dikurangi yang dilaporkan, tiap proses, warna, dan ukuran. Selisih sampai 1% tidak didaftar. Proses yang memang tidak dikerjakan, atau dikerjakan orang harian, ikut tampil." + (d.bolehPkl ? " Yang dikerjakan siswa PKL: buka barangnya, lalu tekan Pilih proses." : "") : ""].filter(Boolean);
  const daftar = `<div class="lh-kartu lhs-k" id="lh-kurang"><div class="lh-kj"><h2>${n ? A(n) + " proses belum lengkap" : ada ? "Semua setoran lengkap laporannya" : "Belum ada yang bisa diperiksa"}</h2><span>${dt ? krJam(dt) + " kerja" : ""}</span></div>${d.line.map(x => barisKurang(d, x, L && x === l)).join("")}${tak.length ? `<div class="lh-g"><b>Belum bisa diperiksa</b><span>${tak.length} barang</span></div>${tak.map(x => `<div class="lh-r"><b>${e(x.nm)}</b><i>${A(x.q)} pcs</i><small>${e(x.n + ", " + nPO(x.po))}</small><small class="lh-kun">${x.s === "resep" ? "Pecah prosesnya belum diisi" : "Laporannya sudah terlalu lama untuk dibaca"}</small></div>`).join("")}` : ""}${ket.length ? `<div class="lh-ket">${ket.join(" ")}</div>` : ""}</div>`;
  return nav + (L && rinci ? `<div class="lh-dk"><div class="lh-kiri">${daftar}</div>${rinci}</div>` : daftar);
}
const krProses = v => { const [ln, i, j] = v.split("|"), d = KR_[S.kp], l = d && d.line.find(x => x.n === ln), b = l && l.barang[i], q = b && b.pr[j]; return q ? { d, l, b, q } : null; };
/** Kartu satu proses: [judul, keterangan, isi]. */
function kartuKurang(v) {
  const o = krProses(v); if (!o) return null; const { d, l, b, q } = o; const x = (a, c) => `<div><dt>${a}</dt><dd>${c}</dd></div>`, m = Math.floor(q[2] / 60), dtk = Math.round(q[2] % 60);
  return [q[0], `${b.nm}, ${nPO(b.po)}, ${l.n}`, `<dl class="lh-dl">${x("Disetor", A(b.total) + " pcs")}${x("Sudah dilaporkan", q[3] > 0 ? A(q[3]) + " pcs" : "Belum pernah")}${x("Belum dilaporkan", A(q[1]) + " pcs")}${x("Waktu per pcs", q[2] ? [m && m + " menit", dtk && dtk + " detik"].filter(Boolean).join(" ") : "Belum diukur")}</dl>`
    + (d.bolehPkl ? `<div class="lh-aksi"><button type="button" class="lh-btn" data-lh="kpkl" data-v="${e(v)}">Dikerjakan PKL</button></div>` : "")
    + `<div class="lh-g"><b>Warna dan ukuran</b><span>belum dilaporkan</span></div>${q[5].map(z => `<div class="lh-r"><b>${e([d.kamus.w[z[0]], d.kamus.z[z[1]]].filter(Boolean).join(", "))}</b><i>${A(z[2])} pcs</i></div>`).join("")}`
    + (q[4].length ? `<div class="lh-g"><b>Yang biasa mengerjakan</b><span>${q[4][0][1] > 0 ? "sudah dilaporkan" : "di order lain"}</span></div>${q[4].map(o => `<div class="lh-r"><b>${e(d.kamus.n[o[0]])}</b><i>${A(Math.abs(o[1]))} pcs</i></div>`).join("")}` : "")
    + (b.total - q[3] > q[1] ? `<div class="lh-ket">Selisih selebihnya sudah kurang sejak sebelum ${tg(d.dari)}, atau dilaporkan line lain.</div>` : "") + (q[3] > 0 ? keTabel({ po: b.po, q: q[0], pas: { pr: q[0], nm: b.nm }, lok: l.n, rg: "90", grp: "n" }) : "")];
}
/* ---------- hasil siswa PKL (28 Des 2026, Femri: "Ya"; lapor-pkl.js di gs): sisa satu proses dicatat atas nama Siswa PKL line-nya, tidak diupah ----------
   Banyak proses satu barang sekali kirim (31 Des 2026, Femri: "Pilihan A"): tombol Pilih proses, seluruh sisanya. Mengurangi jumlah per warna dan ukuran tetap lewat kartu satu prosesnya.
   Tombolnya hanya dikirim ke pemilik dan admin (bolehPkl), dan servernya memeriksa lagi. Jawaban catatPkl sudah berisi angka barunya; sesudah dibatalkan angkanya diminta ulang. */
/** Kartu satu catatan siswa PKL. */
function kartuCatat(kir) {
  const d = KR_[S.kp], c = d && (d.pkl || []).find(x => x.kir === kir); if (!c) return null; const n = krBersama(d, c).length, x = (a, b, l) => `<div${l ? ' class="lh-lbr"' : ""}><dt>${a}</dt><dd>${b}</dd></div>`;
  return [c.pr, `${c.nm}, ${nPO(c.po)}`, `<dl class="lh-dl">${x("Dikerjakan", e("Siswa PKL " + c.n))}${x("Jumlah", A(c.q) + " pcs")}${x("Dicatat oleh", e(c.ol))}${x("Waktu mencatat", c.wk ? `${hr(c.wk.slice(0, 10))}, ${krPukul(c.wk)}` : "Tidak tercatat")}${x("Masuk laporan tanggal", hr(c.t))}${x("Upah", "Tidak diupah")}${n > 1 ? x("Dicatat bersama", n - 1 + " proses lain") : ""}</dl>`
    + `<div class="lh-g"><b>Warna dan ukuran</b><span>dikerjakan</span></div>${c.d.map(z => `<div class="lh-r"><b>${e([z[0], z[1]].filter(Boolean).join(", "))}</b><i>${A(z[2])} pcs</i></div>`).join("")}`
    + (d.bolehPkl ? `<div class="lh-ket">Jumlahnya salah? Batalkan dulu, lalu catat lagi dari prosesnya.</div><div class="lh-aksi${n > 1 ? " lh-dua" : ""}"><button type="button" class="lh-btn lh-bhy" data-lh="kbtl" data-v="${e(c.kir)}">${n > 1 ? "Batalkan proses ini" : "Batalkan catatan"}</button>${n > 1 ? `<button type="button" class="lh-btn lh-bhy" data-lh="kbts" data-v="${e(c.kir)}">Batalkan semuanya</button>` : ""}</div>` : "")];
}
/* satu nomor untuk satu isian: kiriman ulang sesudah sambungan putus tidak tercatat dua kali, isian yang diubah dapat nomor baru */
let krNomor = ["", ""]; const krId = isi => { const k = JSON.stringify(isi); if (krNomor[0] !== k) krNomor = [k, crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2)]; return krNomor[1]; };
function krKirim(aksi, isi, pakai) {
  const sesi = S.sesi, k = S.kp; return lhKirim_(aksi, Object.assign({ idPermintaan: krId([aksi, isi]) }, isi)).then(d => { krNomor = ["", ""]; if (sesi === S.sesi) { pakai(k, d); S.md = null; lhGambar(); } return true; }, g => g.message);
}
function tanyaPkl(v) {
  const o = krProses(v); if (!o) return; const { d, l, b, q } = o, nz = z => [d.kamus.w[z[0]], d.kamus.z[z[1]]], sebut = z => nz(z).filter(Boolean).join(", "), biasa = q[4].slice(0, 2).map(x => d.kamus.n[x[0]]);
  rjdKartu_({ id: "lh-pkl", judul: "Dikerjakan PKL", siapa: `<b>${e(q[0])}</b>, ${e(b.nm)}, ${e(l.n)}`, tombol: "Catat", utama: true, tidak: "Tidak jadi", fokus: false,
    ket: `Tercatat atas nama <b>Siswa PKL ${e(l.n)}</b> dan tidak diupah. Kurangi angkanya kalau sebagian dikerjakan operator.${biasa.length ? ` Biasanya proses ini dikerjakan ${e(gabung(biasa))}, jadi pastikan dulu ke kepala line.` : ""}`,
    isian: q[5].map((z, i) => ({ nama: "z" + i, label: `${sebut(z)}, kurang ${A(z[2])}`, jenis: "angka", awal: z[2], maks: 4, separuh: true, wajib: false })),
    periksa: n => { const a = q[5].map((z, i) => n["z" + i] || "0"), i = a.findIndex((x, y) => !/^\d+$/.test(x) || +x > q[5][y][2]); return i !== -1 ? `${sebut(q[5][i])}: isi angka bulat, paling banyak ${A(q[5][i][2])}.` : a.some(x => +x) ? "" : "Isi jumlahnya dulu."; },
    kirim: n => krKirim("catatPkl", { periode: d.periode, line: l.n, po: b.po, ar: b.ar, nm: b.nm, pr: q[0], isi: q[5].map((z, i) => nz(z).concat(+n["z" + i] || 0)).filter(x => x[2]) }, (k, h) => { KR_[k] = h; if (S.km) S.ks++; }),
    diLuar: t => alert("Hasil siswa PKL belum tercatat. " + t) });
}
/** Banyak proses satu barang (v = "line|nomor barang"). Yang belum pernah dilaporkan tercentang dari awal; yang sudah dilaporkan sebagian tidak, karena sisanya bisa milik operator dan yang dicatat di sini tidak dibayar. */
function tanyaBarang(v) {
  const [ln, i] = v.split("|"), d = KR_[S.kp], l = d && d.line.find(x => x.n === ln), b = l && l.barang[i]; if (!b) return; const nol = b.pr.filter(q => !(q[3] > 0)), ada = b.pr.filter(q => q[3] > 0);
  const baris = (q, on) => { const o = gabung(q[4].slice(0, 2).map(x => d.kamus.n[x[0]])), t = on ? o && `Biasanya ${o}, di order lain` : `Sudah dilaporkan ${A(q[3])} pcs${o ? ", biasanya " + o : ""}`; return `<label class="lh-pkr"><input type="checkbox" value="${b.pr.indexOf(q)}"${on ? " checked" : ""}><span><b>${e(q[0])}</b>${t ? `<small>${e(t)}</small>` : ""}</span><i>${A(q[1])} pcs</i></label>`; };
  const kotak = document.createElement("div"), pilih = () => [...kotak.querySelectorAll("input:checked")].map(x => b.pr[x.value]);
  const el = rjdKartu_({ id: "lh-pkl-b", judul: "Dikerjakan siswa PKL", siapa: `<b>${e(b.nm)}</b>, ${e(nPO(b.po))}, ${e(l.n)}`, tombol: "Catat", utama: true, tidak: "Tidak jadi", fokus: false, isian: [],
    ket: `Yang dicentang dicatat seluruh sisanya atas nama <b>Siswa PKL ${e(l.n)}</b> dan <b>tidak diupah</b>. Hanya sebagian? Buka prosesnya satu per satu.`, periksa: () => pilih().length ? "" : "Centang prosesnya dulu.",
    kirim: () => krKirim("catatPkl", { periode: d.periode, line: l.n, po: b.po, ar: b.ar, nm: b.nm, proses: pilih().map(q => ({ pr: q[0], isi: q[5].map(z => [d.kamus.w[z[0]], d.kamus.z[z[1]], z[2]]) })) }, (k, h) => { KR_[k] = h; if (S.km) S.ks++; const y = S.kp === k && krLine(); if (y && y.n === l.n) S.kb = "pkl"; }),
    diLuar: t => alert("Hasil siswa PKL belum tercatat. " + t) });
  kotak.className = "lh-pkd"; kotak.tabIndex = -1;
  kotak.innerHTML = (nol.length ? `<div class="lh-pkg"><b>Belum pernah dilaporkan</b><span>${nol.length} proses</span></div>${nol.map(q => baris(q, true)).join("")}` : "")
    + (ada.length ? `<div class="lh-pkg"><b>Sudah dilaporkan sebagian</b><span>${ada.length} proses</span></div><p class="lh-pkc">Sisanya bisa milik operator yang lupa melapor. Yang dicatat di sini tidak dibayar, jadi centang hanya yang dikerjakan siswa PKL.</p>${ada.map(q => baris(q, false)).join("")}` : "");
  el.querySelector(".rjd-ml-aksi").before(kotak); const catat = el.querySelector(".rjd-ml-aksi [type=submit]"), hitung = () => { const n = pilih().length; catat.textContent = n ? `Catat ${n} proses` : "Catat"; };
  /* centang yang diubah dihitung isian (rjdMlTerisi_ membandingkan data-awal dengan value), jadi ketukan di luar kartu tidak membuangnya; selama dikirim centangnya diam */
  kotak.addEventListener("change", ev => { const x = ev.target; x.dataset.awal = x.checked === x.defaultChecked ? x.value : ""; hitung(); }); kotak.addEventListener("click", ev => { if (catat.disabled) ev.preventDefault(); }); hitung();
}
function tanyaBatal(kir, semua) {
  const d = KR_[S.kp], c = (d.pkl || []).find(x => x.kir === kir); if (!c) return; const a = semua ? krBersama(d, c) : [c], n = a.length;
  rjdKartu_({ id: "lh-pkl-batal", judul: n > 1 ? `Batalkan ${n} proses ini?` : "Batalkan catatan ini?", siapa: `<b>${e(n > 1 ? c.nm : c.pr)}</b>, ${A(krPcs(a))} pcs, Siswa PKL ${e(c.n)}`, ket: n > 1 ? `${e(gabung(a.map(x => x.pr)))} kembali tampil sebagai kurang lapor.` : "Prosesnya kembali tampil sebagai kurang lapor.", isian: [], tombol: n > 1 ? "Batalkan semua" : "Batalkan catatan", bahaya: true, tidak: "Tidak jadi",
    kirim: () => krKirim("batalPkl", { kir: n > 1 ? a.map(x => x.kir) : kir }, (k, h) => { KR_[k].pkl = h.pkl; KR_[k].ulang = 1; S.ks++; }), diLuar: t => alert("Catatannya belum dibatalkan. " + t) });
}
const kartuTanya = () => document.querySelector("#rjd-ml[open]");
const kabarKurang = () => { const d = KR_[S.kp]; return !d ? "Setoran line dibandingkan dengan laporan jahitnya" : `${d.akhir ? `Laporan AppSheet masuk sampai ${hr(d.akhir)}` : "Belum ada laporan AppSheet di periode ini"}, dihitung ${d.waktu.slice(0, 10) === S.hariIni ? "" : hr(d.waktu.slice(0, 10)) + " "}pukul ${d.waktu.slice(11).replace(":", ".")}`; };

/* ---------- tab Tabel: kolom arsip apa adanya, seperti daftar di AppSheet ---------- */
const UKR = ["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL", "All Size"], letakUkr = s => { const i = UKR.indexOf(s); return i === -1 ? 100 + (parseInt(s, 10) || 0) : i; }, urutUkuran = a => a.slice().sort((p, q) => letakUkr(p) - letakUkr(q));
/* kunci: judul, isi sel, nilai untuk mengurutkan, perbandingan lebar, kelas. Tabelnya hanya di laptop; di HP tiap catatan satu kartu (kartuHp) */
const KT = {
  t: ["Tanggal", b => hr(b.t), b => b.u, 108], n: ["Nama", b => `<b>${e(b.n)}</b>`, b => b.n, 138, "lh-lbg"], l: ["Lokasi", b => e(b.l), b => b.l, 88], d: ["Divisi", b => e(b.d), b => b.d, 78],
  po: ["Order", b => e(nPO(b.po)), b => nPO(b.po), 132, "lh-lbg"], st: ["Style", b => e(b.st || b.ar), b => b.st || b.ar, 144, "lh-lbg"], pr: ["Proses", b => `<b>${e(b.pr)}</b>`, b => b.pr, 146, "lh-lbg"], w: ["Warna", b => e(b.w), b => b.w, 82, "lh-lbg"],
  sz: ["Ukuran", b => e(b.sz), b => letakUkr(b.sz), 84], out: ["Output", b => A(b.out), b => b.out, 82, "lh-k"], ol: ["Diisi oleh", b => oleh(b) ? e(oleh(b)) : '<span class="lh-lun">sendiri</span>', oleh, 102, "lh-lbg"], jam: ["Jam", b => jam(b), b => b.m === null ? -1 : b.m, 66, "lh-k"], cat: ["Catatan", b => b.ket ? `<span class="lh-red">${e(b.ket)}</span>` : e(b.cat), b => b.cat, 92, "lh-ptg"]
};
const KOLOM_LT = ["t", "n", "l", "d", "po", "st", "pr", "w", "sz", "out", "ol", "jam", "cat"];
/* kelompok: nama di tombol, kunci, judul barisnya, kolom yang tidak perlu diulang di dalamnya */
const KELOMPOK = { t: ["Tanggal", b => b.t, t => `${NHP[hariKe(t)]} ${tg(t)}`, ["t"]], n: ["Orang", b => b.n, k => k, ["n"]], po: ["Order", b => b.po, nPO, ["po"]], pr: ["Proses", b => nPO(b.po) + ", " + b.pr, k => k, ["po", "pr"]], l: ["Lokasi", b => b.l, k => k || "Tanpa lokasi", ["l"]], d: ["Divisi", b => b.d, k => k || "Tanpa divisi", ["d"]],
  ld: ["Lokasi dan divisi", b => (b.l || "Tanpa lokasi") + " · " + (b.d || "Tanpa divisi"), k => k, ["l", "d"]], "": ["Tanpa kelompok"] };
/* belum dipilih orangnya: per tanggal. Mengurutkan TIDAK melepas kelompoknya (31 Des 2026): dulu tanggalnya jadi kolom pertama begitu satu judul ditekan, semua kolom bergeser, dan tekanan kedua
   di tempat yang sama mengurutkan kolom lain. Mengurutkan lintas tanggal = pilih Tanpa kelompok */
const grpKini = () => S.grp === null ? "t" : S.grp;
const beda = (a, b) => typeof a === "number" ? a - b : setara(String(a), String(b));
const RTG = /^R(\d{4}-\d\d-\d\d)_(\d{4}-\d\d-\d\d)$/, RG = { 1: "Hari ini", 7: "7 hari terakhir", 14: "2 minggu terakhir", 30: "30 hari terakhir", 90: "3 bulan terakhir" }, namaBulan = v => BLP[v.slice(5) - 1] + " " + v.slice(0, 4), namaRg = () => RG[S.rg] || (BLN.test(S.rg) ? namaBulan(S.rg) : PERI.test(S.rg) ? namaPer(S.rg.slice(1)) : MGG.test(S.rg) || RTG.test(S.rg) ? rtg(...rentang()) : S.rg === "semua" ? "Semua tanggal" : hr(S.rg));
const rentang = () => RG[S.rg] ? [geser(S.hariIni, 1 - S.rg), S.hariIni] : BLN.test(S.rg) ? [S.rg + "-01", geser(new Date(Date.UTC(+S.rg.slice(0, 4), +S.rg.slice(5), 1)).toISOString().slice(0, 10), -1)] : PERI.test(S.rg) ? jendela(S.rg.slice(1)) : MGG.test(S.rg) ? [S.rg.slice(1), geser(S.rg.slice(1), 6)] : RTG.test(S.rg) ? RTG.exec(S.rg).slice(1) : S.rg === "semua" ? [S.hariIni, S.hariIni] : [S.rg, S.rg];
const dalamRentang = () => isiTabel().r;
const saring = r => { const k = S.q.toLowerCase().split(/\s+/).filter(Boolean); return r.filter(b => (!S.lok || b.l === S.lok) && (!S.dv || b.d === S.dv) && (!S.po || b.po === S.po) && (!S.nm || b.n === S.nm) && (!S.pr || b.pr === S.pr) && (!S.sz || b.sz === S.sz) && (!S.pas || Object.keys(S.pas).every(x => sama(x === "nm" ? b.st || b.ar : b[x], S.pas[x]))) && k.every(x => b.cari.includes(x))); };
/* ---------- tab Tabel: langsung dari AppSheet, semua tanggal satu order, yang dihapus (lihat-laporan.js di gs) ---------- */
/* LIHAT[kunci] = satu bacaan: { m: 1 } sedang diminta, { g } gagal, selain itu jawabannya dengan barisnya di `r`. Terpisah dari HARI_, jadi tab lain dan jumlahnya tidak pernah ikut memuat
   yang belum tersalin atau yang dihapus. Kuncinya: "app|dari|sampai", "app|order", "satu|order", "hapus|dari|sampai", "daftar". */
const LIHAT = {}; let susun = { k: "" };
function minta(k, aksi, isi) {
  if (LIHAT[k]) return LIHAT[k]; const sesi = S.sesi, x = LIHAT[k] = { m: 1, a: isi.dari || "", z: isi.sampai || "" };
  lhKirim_(aksi, isi).then(d => { if (sesi !== S.sesi) return; delete x.m; Object.assign(x, d); if (d.baris) x.r = lhBarisJawab(d, k.slice(0, 3) === "app" ? "AppSheet" : "Arsip"); delete x.baris; delete x.kamus; }, g => { if (sesi !== S.sesi) return; delete x.m; x.g = g.message; })
    .then(() => { if (sesi !== S.sesi) return; versi++; lhGambar(); });
  return x;
}
const jendelaTabel = () => { const [a, z] = rentang(); return [a, z > S.hariIni ? S.hariIni : z]; };
/** Bacaan AppSheet yang memuat seluruh a..z; yang sudah dijawab didahulukan, jadi mempersempit rentang tidak menunggu lagi. */
const langsungAda = (a, z) => { const c = Object.keys(LIHAT).filter(k => /^app\|\d{4}-\d\d-\d\d\|/.test(k)).map(k => LIHAT[k]).filter(x => x.a <= a && x.z >= z); return c.find(x => x.r) || c.find(x => x.m) || c[0] || null; };
function mintaTabel() {
  if (S.rg === "semua" && !S.po) S.rg = "7"; const h = S.hidup;
  if (S.rg === "semua") { minta("satu|" + S.po, "getLaporanSatuOrder", { po: S.po }); if (h) minta("app|" + S.po, "getLaporanLangsung", { po: S.po, dari: h, sampai: S.hariIni }); return; }
  const [a, z] = jendelaTabel(), b = a < h ? h : a; butuh(a, z);
  if (h && z >= h && !langsungAda(b, z)) minta(`app|${b}|${z}`, "getLaporanLangsung", { dari: b, sampai: z });
  if (S.hap) minta(`hapus|${a}|${z}`, "getLaporanDihapus", { dari: a, sampai: z });
}
const isiSama = b => [b.t, b.n, b.po, b.pr, b.w, b.sz, b.out].join("|");
/**
 * Isi tabel untuk rentang yang dipilih -> { r: yang dihitung, mati: yang sudah dihapus, hilang: banyaknya yang ada di arsip tapi tidak lagi di AppSheet, L: bacaan AppSheet-nya }.
 * Sejak L.dari isinya MILIK AppSheet: arsip di rentang itu diganti seluruhnya. Baris arsipnya hanya dicari (nomor laporan; kalau di arsip sudah rusak, isinya) untuk menunjuk
 * baris yang bisa diperbaiki. `baru` = belum ada di arsip, `beda` = sudah diubah di AppSheet sejak salinan malam: dua-duanya baru bisa diperbaiki dari sini besok.
 */
function isiTabel() {
  const satu = S.rg === "semua", k = [versi, S.rg, S.hariIni, satu ? S.po : ""].join("|"); if (susun.k === k) return susun;
  let a = "", z = S.hariIni, dasar, mati, L = null;
  if (satu) { const x = LIHAT["satu|" + S.po], r = x && x.r || []; dasar = r.filter(b => !b.ket); mati = r.filter(b => b.ket); L = LIHAT["app|" + S.po] || null; }
  else { [a, z] = jendelaTabel(); dasar = deret(a, z).flatMap(t => HARI_[t] || []); const x = LIHAT[`hapus|${a}|${z}`]; mati = x && x.r || []; if (S.hidup && z >= S.hidup) L = langsungAda(a < S.hidup ? S.hidup : a, z); }
  const o = { k: k, r: dasar, mati: mati, hilang: 0, L: L, tua: false }; if (!L || !L.r) return susun = o;
  const ada = new Set(), kenal = {}, rusak = {}; L.r.forEach(b => { if (b.uid) ada.add(b.uid); });
  (satu ? dasar : Object.values(HARI_).flat()).forEach(b => { if (b.sim) return; if (b.uid) kenal[b.uid] = b; else (rusak[isiSama(b)] = rusak[isiSama(b)] || []).push(b); });
  L.r.forEach(b => {
    if (b.sim) return; const y = kenal[b.uid] || (rusak[isiSama(b)] || []).shift(); b.baru = !y; b.ref = y ? y.ref : ""; b.cek = y ? [y.t, y.out, y.pr] : null; b.beda = !!y && (isiSama(b) !== isiSama(y) || b.cat !== y.cat);
  });
  const lama = dasar.filter(b => b.t < L.dari && !ada.has(b.uid)), hilang = dasar.filter(b => b.t >= L.dari && !b.sim && b.uid && !ada.has(b.uid)).map(b => daftarkan(Object.assign({}, b, { ket: "Tidak ada lagi di AppSheet" })));
  o.r = lama.concat(L.r.filter(b => b.t >= a && b.t <= z)); o.mati = mati.filter(b => !ada.has(b.uid)).concat(hilang); o.hilang = hilang.length; o.tua = lama.length > 0; return susun = o;
}
/** Keterangan di atas barisnya: hanya yang perlu diketahui. Dari mana isinya ada di baris bawah judul halaman (kabar). */
function ketTabel(o) {
  const a = [], L = o.L, h = LIHAT[`hapus|${jendelaTabel().join("|")}`], ulang = ' <button type="button" class="lh-tt" data-lh="ulanglihat" data-v="">Coba lagi</button>', x = S.rg === "semua" && LIHAT["satu|" + S.po];
  if (L && L.m) a.push('<span role="status">Yang tampil isi salinan malam. Yang terbaru sedang diambil dari AppSheet.</span>'); else if (L && L.g) a.push(`<span role="alert">Yang tampil isi salinan malam, karena yang terbaru belum bisa diambil. ${e(L.g)}</span>${ulang}`);
  if (o.hilang) a.push(`${A(o.hilang)} baris di salinan malam tidak ada lagi di AppSheet pada rentang ini: dihapus atau diganti tanggalnya.${S.hap ? "" : ' <button type="button" class="lh-tt" data-lh="hap" data-v="">Tampilkan</button>'}`);
  if (S.hap && S.rg !== "semua" && h) a.push(h.m ? '<span role="status">Yang dihapus sedang diambil.</span>' : h.g ? `<span role="alert">Yang dihapus belum bisa dimuat. ${e(h.g)}</span>${ulang}` : ""); if (S.hap && !(h && (h.m || h.g)) && !o.mati.length) a.push("Tidak ada yang dihapus di rentang ini.");
  if (x && x.salah) a.push(`${A(x.salah)} baris order ini tanggalnya salah ketik, jadi tidak ditampilkan.`);
  return a.filter(Boolean).map(t => `<div class="lh-ket">${t}</div>`).join("");
}
const kabarTabel = () => { const o = isiTabel(), L = o.L; return L && L.r ? `Langsung dari AppSheet, ${L.jam.replace(":", ".")}${o.tua ? `. Sebelum ${tg(L.dari)} dari arsip` : ""}` : S.hidup && S.rg !== "semua" && jendelaTabel()[1] < S.hidup ? "Dari arsip, karena sudah tidak ada di AppSheet" : ""; };
/**
 * Yang diunduh = yang tersaring di layar, juga yang belum digambar. Isi yang diawali = + - @ diberi kutip satu supaya tidak dijalankan sebagai rumus; nomor laporan dan ukuran ditulis
 * sebagai teks (="..."), karena pembuka spreadsheet mengubah 12e45678 jadi bilangan dan 5-6 jadi tanggal.
 */
function unduhCsv() {
  const r = saring(urutan()); if (!S.unduh || !r.length) return;
  const T = v => { v = String(v === null || v === undefined ? "" : v); return /^[=+\-@\t\r]/.test(v) ? "'" + v : v; }, P = v => /^[\w .\/-]+$/.test(v) ? `="${v}"` : T(v), q = v => /[",;\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  const isi = [["Tanggal", "Nama", "Lokasi", "Divisi", "Order", "Brand", "Artikel", "Style", "Proses", "Warna", "Ukuran", "Output", "Diisi oleh", "Waktu diisi", "Catatan", "UniqueID", "Sumber", "Keadaan"]].concat(r.map(b => [b.t].concat([b.n, b.l, b.d, b.po, b.br, b.ar, b.st, b.pr, b.w].map(T),
    [P(b.sz), String(b.out), T(b.ol || b.n), b.m === null ? "" : geser(b.t, Math.floor(b.m / 1440)) + " " + jam(b).replace(".", ":"), T(b.cat), P(b.sim ? b.ref : b.uid), b.src, T(b.ket || "")])));
  const [a, z] = S.rg === "semua" ? ["", ""] : jendelaTabel(), u = URL.createObjectURL(new Blob(["\uFEFF" + isi.map(x => x.map(q).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8;" })), l = document.createElement("a");
  l.href = u; l.download = "laporan-harian-" + (a ? a + (a === z ? "" : "-sd-" + z) : nPO(S.po).toLowerCase().replace(/[^a-z0-9]+/g, "-")) + ".csv"; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
}

/* 3 bulan = belasan ribu catatan: diurutkan sekali, lalu mengetik di kotak cari hanya menyaring (dulu 0,5 detik per huruf di HP) */
function urutan() {
  const o = isiTabel(), k = [o.k, S.hap, S.uk, S.ua].join("|"), f = KT[S.uk][2]; if (terurut.k !== k) terurut = { k: k, r: (S.hap ? o.r.concat(o.mati) : o.r).map(b => [f(b), b]).sort((x, y) => beda(x[0], y[0]) * S.ua || y[1].u - x[1].u || x[1].id - y[1].id).map(x => x[1]) }; return terurut.r;
}
/* Chip rentang; selain yang empat ini (bulan lama, periode gaji, minggu, dari "Lihat di tabel") tampil sebagai Rentang dengan dua kotak tanggalnya */
const CHIP = () => [["1", "Hari ini"], [geser(S.hariIni, -1), "Kemarin"], ["7", "7 hari"], [S.hariIni.slice(0, 7), "Bulan ini"]], chipKini = () => S.rgb ? "rtg" : S.rg === "semua" ? "semua" : CHIP().some(x => x[0] === S.rg) ? S.rg : "rtg";
const SARINGAN = { po: ["PO", "Semua PO"], nm: ["Nama", "Semua orang"], pr: ["Proses", "Semua proses"], sz: ["Size", "Semua size"], lok: ["Lokasi"], dv: ["Divisi"] }, terpasang = () => Object.keys(SARINGAN).filter(k => S[k]);
function alatTabel() {
  const k = chipKini(), lepas = (v, t) => `<button type="button" class="lh-lps" data-lh="lepas" data-v="${v}" aria-label="Lepas saringan ${e(t)}"><span>${e(t)}</span>${ik("tutup", 13)}</button>`, pas = S.pas ? Object.keys(S.pas).map(x => S.pas[x]).filter(v => v && v !== S.q).join(", ") : "";
  return `<div class="lh-cps" role="group" aria-label="Rentang tanggal">${CHIP().concat(S.po ? [["semua", "Semua tanggal"]] : [], [["rtg", "Rentang"]]).map(([v, t]) => `<button type="button" class="lh-cp" data-lh="chip" data-v="${v}" aria-pressed="${k === v}">${t}</button>`).join("")}</div>`
    + (terpasang().length || pas || S.hap ? `<div class="lh-lpr">${terpasang().map(x => lepas(x, x === "po" ? nPO(S.po) : S[x])).join("")}${pas ? lepas("pas", pas) : ""}${S.hap ? lepas("hap", "Dengan yang dihapus") : ""}</div>` : "");
}
/** Dari dan Sampai. Kotaknya tidak digambar ulang selama sedang diisi: penggantian di tengah mengetik tahun menghapus ketikannya. */
function kotakRentang() {
  const w = lhEl_("lh-rtg"), ada = chipKini() === "rtg"; w.hidden = !ada; if (!ada) { w.innerHTML = ""; return; } if (w.contains(document.activeElement)) return;
  const [a, z] = jendelaTabel(), kot = (id, t, v) => `<label><b>${t}</b><input type="date" id="${id}" min="2025-01-01" max="${S.hariIni}" value="${v}"></label>`; w.innerHTML = `${kot("lh-dari", "Dari", a)}${kot("lh-sampai", "Sampai", z)}<small class="lh-red" id="lh-rtg-g" role="alert"></small>`;
}
function pakaiRentang() {
  const a = lhEl_("lh-dari").value, z = lhEl_("lh-sampai").value, g = !ISO.test(a) || !ISO.test(z) || a < "2025-01-01" || z < "2025-01-01" ? "Isi kedua tanggalnya." : a > z ? "Tanggal Dari harus sebelum Sampai." : z > S.hariIni ? "Belum ada laporan sesudah hari ini." : geser(a, 92) < z ? "Paling panjang 93 hari. Untuk lebih lama, saring satu PO lalu pilih Semua tanggal." : "";
  lhEl_("lh-rtg-g").textContent = g; if (g) return; S.rg = a === z ? a : `R${a}_${z}`; S.rgb = 1; S.n = 40; S.galat = ""; lhGambar();
}
/** Di HP: satu baris laporan satu kotak. Yang sudah disebut judul kelompoknya (g) tidak diulang. */
function kartuHp(b, g) {
  const j = jam(b), brg = [g === "po" || g === "pr" ? "" : b.po, [b.st || b.ar, b.w, b.sz].filter(Boolean).join(" ")].filter(Boolean).join(", "), lain = [oleh(b) && "Diinput " + oleh(b), b.cat].filter(Boolean).join(". ");
  return `<button type="button" class="lh-r lh-ktk${b.ket ? " lh-mati" : ""}" data-lh="rinci" data-v="${b.id}"><b>${e(g === "pr" ? b.n : b.pr || "Tanpa nama proses")}</b><i>${A(b.out)}</i><small>${e([g === "n" || g === "pr" ? "" : b.n, g === "l" || g === "ld" ? "" : b.l].filter(Boolean).join(", "))}</small><small>${g === "t" ? j : tg(b.t) + (j ? ", " + j : "")}</small><small class="lh-ktd">${e(brg)}</small>${lain ? `<small class="lh-ktd">${e(lain)}</small>` : ""}${b.ket ? `<small class="lh-red">${e(b.ket)}</small>` : ""}</button>`;
}
function tabTabel() {
  const [a, z] = jendelaTabel(), x = S.rg === "semua" ? LIHAT["satu|" + S.po] : null;
  if (S.rg === "semua" ? !x || !x.r : !lengkap(a, z)) return `<div class="lh-kartu">${x && x.g ? gagal(x.g, "ulanglihat") : S.galat ? gagal(S.galat, "ulang") : tunggu(`Memuat ${S.rg === "semua" ? "semua tanggal " + e(nPO(S.po)) : "laporan " + (RG[S.rg] || namaRg()).replace(/^H/, "h")}`)}</div>`;
  const O = isiTabel(), L = lebar(), gk = grpKini(), g = KELOMPOK[gk], kol = KOLOM_LT.filter(k => !gk || !g[3].includes(k)), r = saring(urutan()), h = r.filter(b => !b.ket);   /* h = yang dihitung: yang dihapus tampil tercoret, tapi tidak masuk jumlah mana pun */
  const lb = kol.reduce((s, k) => s + KT[k][3], 0), sel = L ? b => `<tr${b.ket ? ' class="lh-mati"' : ""} data-lh="rinci" data-v="${b.id}" tabindex="0">${kol.map(k => `<td class="${KT[k][4] || ""}">${KT[k][1](b)}</td>`).join("")}</tr>` : b => kartuHp(b, gk);
  const io = kol.indexOf("out"), judul = (k, rg) => { const y = rg.filter(b => !b.ket), t = `${A(y.length)} baris`; return L ? `<tr class="lh-gt"><td colspan="${io}"><span><b>${e(g[2](k))}</b> <i>${t}</i></span></td><td class="lh-k">${A(jml(y))}</td><td colspan="${kol.length - io - 1}"></td></tr>` : `<div class="lh-g"><b>${e(g[2](k))}</b><span>${t}, ${A(jml(y))}</span></div>`; };
  let isi = "", n = 0; if (!gk) { isi = r.slice(0, S.n).map(sel).join(""); n = Math.min(S.n, r.length); }
  else for (const [k, rg] of kel(r, g[1]).sort((p, q) => (gk === "t" ? (S.uk === "t" ? S.ua : -1) : 1) * setara(p[0], q[0]))) { if (n >= S.n) break; const pot = rg.slice(0, S.n - n); n += pot.length; isi += judul(k, rg) + pot.map(sel).join(""); }
  const kepala = kol.map(k => `<th scope="col" class="${KT[k][4] || ""}" aria-sort="${S.uk !== k ? "none" : S.ua > 0 ? "ascending" : "descending"}"><button type="button" data-lh="urut" data-v="${k}">${KT[k][0]}${ik("bawah")}</button></th>`).join("");
  const angka = (v, t) => `<div><b>${A(v)}</b><span>${t}</span></div>`, org = new Set(h.filter(b => !b.rekon).map(b => b.n.toLowerCase())).size;
  const daftar = !r.length ? (O.L && O.L.m ? tunggu("Mengambil yang terbaru dari AppSheet") : kosong("Tidak ada yang cocok", (S.po && S.rg !== "semua" ? "Coba rentang lain, atau tekan Semua tanggal." : "Coba tanggal lain atau hapus saringannya.") + (terpasang().length || S.q || S.pas ? '<button type="button" class="lh-btn" data-lh="bersih">Hapus saringan</button>' : "")))
    : L ? `<div class="lh-lkt"><div class="lh-lekat" aria-hidden="true"></div><div class="lh-gsr"><table class="lh-tb" style="min-width:${Math.round(lb * .93)}px"><colgroup>${kol.map(k => `<col style="width:${(KT[k][3] / lb * 100).toFixed(2)}%">`).join("")}</colgroup><thead><tr>${kepala}</tr></thead><tbody>${isi}</tbody></table></div></div>` : `<div id="lh-kartu-hp">${isi}</div>`;
  return `<div class="lh-kartu lh-ang"><div class="lh-ak">${angka(h.length, "baris")}${angka(org, "orang")}${angka(jml(h), "proses-pcs")}</div><p>${kabar()}</p>${ketTabel(O)}</div>
  <div class="lh-klp"><span>Kelompokkan</span><button type="button" class="lh-sel" data-lh="pop" data-v="grp" aria-haspopup="true" aria-label="Kelompokkan menurut ${g[0]}"><span>${g[0]}</span>${ik("bawah")}</button>${S.unduh ? `<button type="button" class="lh-btn lh-csv" data-lh="unduh" data-v="" ${r.length ? "" : "disabled"}>Unduh CSV</button>` : ""}</div>
  <div class="lh-kartu lh-kdf">${daftar}${n < r.length ? `<button type="button" class="lh-lagi" data-lh="lagi">Tampilkan ${Math.min(40, r.length - n)} lagi</button>` : ""}${S.rg !== "semua" && deret(a, z).some(t => KURANG[t]) ? ketKurang.replace("di tanggal ini", "di rentang ini") : ""}</div>`;
}
/* tepi kanan memudar selama masih ada kolom di sebelahnya; garis gulirnya memang disembunyikan */
function tepi() { const g = $(".lh-gsr"); if (g) g.classList.toggle("lh-ada", g.scrollLeft + g.clientWidth < g.scrollWidth - 2); lekat(); }
/**
 * Judul kolom yang tetap terlihat waktu digulir, dengan judul kelompok yang sedang dibaca di bawahnya (31 Des 2026). Yang tampil SALINANNYA, di luar .lh-gsr: yang asli tidak bisa
 * menempel ke layar karena .lh-gsr menggulir ke samping. Lebar kolomnya sama karena tabelnya sama (colgroup, min-width) dan wadahnya selebar .lh-gsr. Salinannya setinggi nol di alirannya
 * dan baru dibuat begitu judul aslinya tergulung; didorong naik di ujung bawah tabel supaya tidak menggantung di atas tombol "Tampilkan lagi". Di HP kartunya tanpa judul kolom: yang menempel
 * judul kelompoknya, cukup dari CSS. Halaman Gaji memakai judul tabel yang menempel dari CSS saja (.up-orang th).
 */
function lekat() {
  const d = $(".lh-lekat"); if (!d) return; const w = d.nextElementSibling, t = w.firstElementChild, a = d.getBoundingClientRect().top, r = t.getBoundingClientRect(), on = a > r.top && a < r.bottom; d.classList.toggle("lh-nempel", on); if (!on) return;
  if (!d.firstChild) { const s = t.cloneNode(false); s.append(t.querySelector("colgroup").cloneNode(true), t.tHead.cloneNode(true), document.createElement("tbody")); s.querySelectorAll("button").forEach(b => { b.tabIndex = -1; }); d.innerHTML = "<div></div>"; d.firstChild.append(s); }
  const j = d.firstChild, s = j.firstChild, b = a + s.tHead.offsetHeight; let g = null; for (const x of t.querySelectorAll(".lh-gt")) { if (x.getBoundingClientRect().top > b) break; g = x; }
  if (d.lhG !== g) { d.lhG = g; s.tBodies[0].replaceChildren(...(g ? [g.cloneNode(true)] : [])); }
  j.scrollLeft = w.scrollLeft; j.style.transform = `translateY(${Math.min(0, r.bottom - a - j.offsetHeight)}px)`;
}
/** Diurutkan dari tengah tabel: yang pertama ada di atas, jadi layarnya kembali ke sana. 68 = tinggi kepala halaman, sama dengan top di CSS-nya. */
const keAwal = s => setTimeout(() => { const w = $(s), y = w ? w.getBoundingClientRect().top - 68 : 0; if (y < 0) scrollBy({ top: y, behavior: "instant" }); }, 0);

/* ---------- riwayat, perbaiki, dan batalkan satu catatan ---------- */
/* b.rc = jawaban getRincianLaporan untuk satu baris ({ m: 1 } = sedang diminta, { g } = gagal); hilang sendiri tiap datanya dimuat ulang. Yang boleh mengubah diputuskan server
   (atur, boleh, sebab), dan rute tulisnya memeriksanya lagi. Catatan yang diisi di SIMPRO diubah lewat kartu Isi laporan (ilUbah_); selain itu di AppSheet lalu arsipnya (ubahLaporan). */
const cekB = b => b.cek || [b.t, b.out, b.pr];   // yang tertulis di arsipnya: isi yang langsung dari AppSheet bisa sudah berbeda
function muatRinci(v) {
  const b = BARIS[v]; if (!b || !b.ref || (b.rc && !b.rc.g)) return; const sesi = S.sesi; b.rc = { m: 1 };
  lhKirim_("getRincianLaporan", { ref: b.ref, cek: cekB(b) }).then(d => { b.rc = d; }, g => { b.rc = { g: g.message }; }).then(() => { if (sesi === S.sesi) gambarRinci(v); });
}
/** Kartunya diganti isinya; fokus yang tadi di dalamnya tidak boleh terlempar ke halaman di bawahnya. */
function gambarRinci(v) { if (!S.md || S.md[0] !== "baris" || S.md[1] !== v) return; const f = document.activeElement, di = f && f.closest(".lh-md"); gambarLapis(); if (di && !document.contains(f)) { const t = $("#lh-lapis .lh-ttp"); if (t) t.focus({ preventScroll: true }); } }
function riwayatBaris(b) {
  if (b.baru) return '<div class="lh-ket">Belum ada di salinan malam, atau tanggalnya baru diganti. Hari ini diedit di AppSheet; dari sini bisa mulai besok.</div>';
  const r = b.rc; if (!r) return ""; if (r.m) return '<div class="lh-rwj"><b>Riwayat perubahan</b><p role="status">Memuat</p></div>';
  if (r.g) return `<div class="lh-ket" role="alert">Riwayatnya belum bisa dimuat. ${e(r.g)} <button type="button" class="lh-tt" data-lh="rinci" data-v="${b.id}">Coba lagi</button></div>`;
  const a = ilRiwayat_(r.riwayat); return `<div class="lh-rwj"><b>Riwayat perubahan</b>${a.length > 1 ? "" : "<p>Belum pernah diubah.</p>"}</div>` + (a.length > 1 ? a.map(x => `<div class="lh-rw"><b>${e(x.j)}</b><small>${e(x.w)}</small>${x.u.map(y => `<p>${e(y)}</p>`).join("")}${x.al ? `<p>Alasan: ${e(x.al)}</p>` : ""}</div>`).join("") : "")
    + (!r.atur || b.ket ? "" : b.beda ? '<div class="lh-ket">Sudah diubah di AppSheet sejak salinan malam. Dari sini bisa diedit lagi mulai besok.</div>' : !r.boleh && r.sebab ? `<div class="lh-ket">${e(r.sebab)}</div>` : "");
}
/** Hapus dan Edit. Selama riwayatnya diambil tombolnya sudah ada tapi mati, supaya kartunya tidak berubah tinggi waktu mau diketuk. */
function kakiBaris(b) {
  const r = b.rc, tunggu = S.unduh && r && r.m; if (b.ket || b.baru || b.beda || !(tunggu || (r && r.atur && r.boleh))) return ""; const T = (l, t, k) => `<button type="button" class="lh-btn ${k}" data-lh="${l}" data-v="${b.id}" ${tunggu || r.siap ? "disabled" : ""}>${t}</button>`;
  return `<div class="lh-aksi lh-dua">${T("cbatal", "Hapus", "lh-bhy")}${T("cubah", r.siap ? "Memuat" : "Edit", "lh-utm")}</div>`;
}
/* satu nomor untuk satu isian, seperti krId: kiriman ulang yang isinya sama melanjutkan yang tadi, isian yang diubah dapat nomor baru. Yang ditolak AppSheet sudah selesai
   di server, jadi mencobanya lagi (misalnya sesudah aturan kolomnya dibetulkan) juga butuh nomor baru. */
let ubNomor = ["", ""]; const hurufN = t => (String(t || "").match(/[A-Za-z]/g) || []).length;
function ubKirim(b, isi, teks) {
  const m = Object.assign({ ref: b.ref, cek: cekB(b) }, isi), k = JSON.stringify(m), sesi = S.sesi; if (ubNomor[0] !== k) ubNomor = [k, crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2)];
  return lhKirim_("ubahLaporan", Object.assign({ idPermintaan: ubNomor[1] }, m)).then(() => { ubNomor = ["", ""]; if (sesi === S.sesi) { S.md = null; lhGambar(); hiKabar(teks); muatAwal(); } return true; }, g => { if (/^AppSheet menolaknya|sudah ditolak/.test(g.message)) ubNomor = ["", ""]; return g.message + (/terputus|tidak terbaca/.test(g.message) ? " Ketuk lagi, tidak akan dobel." : ""); });
}
const ubTetap = r => r.tetap ? `Gaji periode ${BLP[r.tetap.slice(5) - 1]} ${r.tetap.slice(0, 4)} sudah ${r.dibayar ? "dibayar" : "ditetapkan"}. Slipnya tidak berubah.` : "", ubSiapa = b => `<span class="lh-ktb"><span><b>${e(b.pr || "Tanpa nama proses")}</b><small>${e(b.n)}, ${tg(b.t)}</small><small>${e([nPO(b.po), [b.st || b.ar, b.w, b.sz].filter(Boolean).join(" ")].filter(Boolean).join(", "))}</small></span><i>${A(b.out)}</i></span>`;
const ubAlasan = (label, wajib) => ({ nama: "al", label: label, jenis: "teks", maks: 200, wajib: false, petunjuk: wajib ? "Paling sedikit 4 huruf" : "" });
function tanyaUbah(b) {
  const r = b.rc, uk = r.ukuran || [], lim = z => (uk.find(u => u[0] === z) || [z, null, 0]);
  rjdKartu_({ id: "lh-ubah", judul: "Edit Daily Report", tidak: "Batal", siapa: ubSiapa(b), ket: ubTetap(r), tombol: "Simpan", utama: true, fokus: false,
    isian: [{ nama: "q", label: "Output", jenis: "angka", awal: b.out, maks: 4, separuh: true, wajib: false }].concat(uk.length > 1 ? [{ nama: "sz", label: "Size", jenis: "pilih", awal: b.sz, separuh: true, pilihan: uk.map(u => [u[0], u[0] || "Tanpa ukuran"]) }] : [],
      [{ nama: "t", label: "Tanggal", jenis: "tanggal", awal: b.t }, { nama: "cat", label: "Catatan (boleh kosong)", jenis: "teks", awal: b.cat, maks: 200, wajib: false }, ubAlasan(r.tetap ? "Alasan mengedit" : "Alasan mengedit (boleh kosong)", r.tetap)]),
    periksa: n => {
      const q = +n.q, z = n.sz === undefined ? b.sz : n.sz, l = lim(z); if (!/^\d+$/.test(n.q) || !q) return "Jumlahnya harus angka bulat, paling sedikit 1. Kalau seharusnya tidak ada, hapus barisnya.";
      if (l[1] !== null && q > l[1] && (z !== b.sz || q > b.out)) return `Sisa proses ini tinggal ${A(Math.max(0, l[1]))} pcs. Kalau potongannya memang lebih, minta leader cek ${l[2] ? "serah potongan" : "hasil cutting"}.`;
      if (q === b.out && z === b.sz && n.t === b.t && (n.cat || "").trim() === b.cat) return "Belum ada yang diubah."; return r.tetap && hurufN(n.al) < 4 ? "Tulis alasannya, paling sedikit 4 huruf." : "";
    },
    kirim: n => ubKirim(b, { aksi: "perbaiki", isi: { q: +n.q, sz: n.sz === undefined ? b.sz : n.sz, t: n.t, cat: (n.cat || "").trim() }, alasan: (n.al || "").trim() }, "Perubahan tersimpan."), diLuar: t => hiKabar("Perubahan belum tersimpan. " + t) });
}
function tanyaBatalLaporan(b) {
  const r = b.rc; rjdKartu_({ id: "lh-batal", judul: "Hapus baris ini?", tidak: "Batal", siapa: ubSiapa(b), ket: `${ubTetap(r)} Tidak dihitung lagi, di sini maupun di AppSheet. Isinya tetap tersimpan di riwayat.`.trim(), tombol: "Hapus", bahaya: true, isian: [Object.assign(ubAlasan("Alasan", 1), { petunjuk: "Misalnya: input dobel" })],
    periksa: n => hurufN(n.al) < 4 ? "Tulis alasannya, paling sedikit 4 huruf." : "", kirim: n => ubKirim(b, { aksi: "batal", alasan: n.al.trim() }, "Baris dihapus."), diLuar: t => hiKabar("Baris belum dihapus. " + t) });
}
/** v = nomor baris. Catatan SIMPRO dibuka di kartu Isi laporan; ukuran dan sisanya untuk baris arsip baru diminta waktu Perbaiki ditekan (membaca potongan ordernya bisa beberapa detik). */
function ubahBaris(v, batal) {
  const b = BARIS[v], r = b && b.rc; if (!r || !r.boleh || r.siap || b.ket || b.baru || b.beda) return;
  if (r.asal === "simpro") { S.md = null; lhGambar(); ilUbah_(r.kir, r.t, batal ? "batal" : "perbaiki", r); return; }
  if (batal) return tanyaBatalLaporan(b); if (r.ukuran) return tanyaUbah(b); const sesi = S.sesi; r.siap = 1; gambarRinci(v);
  lhKirim_("getRincianLaporan", { ref: b.ref, cek: cekB(b), ubah: 1 }).then(d => { b.rc = d; }, g => { r.siap = 0; hiKabar(g.message); }).then(() => { if (sesi !== S.sesi) return; gambarRinci(v); if (b.rc.ukuran && S.md && S.md[0] === "baris" && S.md[1] === v) tanyaUbah(b); });
}

/* ---------- kartu melayang ---------- */
function kartuMd() {
  if (!S.md) return ""; if (S.md[0] === "saring") return kartuSaring(); let j, k, isi, kaki = "";
  if (S.md[0] === "hadir") { const x = kartuHadir(S.md[1]); if (!x) return ""; [j, k, isi] = x; }
  else if (S.md[0] === "kurang" || S.md[0] === "kcat") { const x = (S.md[0] === "kcat" ? kartuCatat : kartuKurang)(S.md[1]); if (!x) return ""; [j, k, isi] = x; }
  else if (/^pd/.test(S.md[0])) { const x = kartuProd(); if (!x) return ""; [j, k, isi] = x; }
  else if (S.md[0] === "baris") {
    const b = BARIS[S.md[1]]; if (!b) return ""; const d = (t, v) => v ? `<div><dt>${t}</dt><dd>${e(v)}</dd></div>` : ""; j = `${NHP[hariKe(b.t)]} ${+b.t.slice(8)} ${BL[b.t.slice(5, 7) - 1]} ${b.t.slice(0, 4)}`; k = ""; kaki = kakiBaris(b);
    isi = `<div class="lh-ktb${b.ket ? " lh-mati" : ""}"><span><b>${e(b.pr || "Tanpa nama proses")}</b><small>${e([b.n, b.l].filter(Boolean).join(", "))}</small></span><i>${A(b.out)}</i></div>${b.ket ? `<p class="lh-red lh-ktm">${e(b.ket)}. Tidak dihitung.</p>` : ""}<dl class="lh-dk2">${d("PO", b.po || "Tanpa order")}${d("Brand, artikel", [b.br, b.ar].filter(Boolean).join(", "))}${d("Style", b.st)}${d("Warna, size", [b.w, b.sz].filter(Boolean).join(", "))}${d("Divisi", b.d)}${d("Catatan", b.cat || "Tidak ada")}${d("Diinput oleh", oleh(b) || b.n)}${d("Jam input", kapan(b) || "Tidak tercatat")}${d("UniqueID", b.sim ? b.ref : b.uid || "Tidak terbaca di arsip")}${d("Sumber", b.src)}</dl>${riwayatBaris(b)}`;
  } else {
    const [io, ix, ip] = S.md[1].split(",").map(Number), P = S.order.a[io], x = P.item[ix], p = x.pr[ip], d = P.dasar === "order" ? "pesanan" : "potongan", dari = n => n ? ` dari ${A(n)}` : ""; j = p.pr; k = `${nPO(P.id)}${P.item.length > 1 ? ", " + x.nm : ""}, tercatat ${A(p.n)}${x.pt ? dari(x.pt) + " " + d : ""}`;
    isi = `<div class="lh-g"><b>Per ukuran</b><span>tercatat${x.pt ? " dari " + d : ""}</span></div>${x.sz.map(([s, q], i) => `<div class="lh-r"><b>${e(s || "Tanpa ukuran")}</b><i>${A(p.sz[i])}${dari(q)}</i></div>`).join("")}<div class="lh-g"><b>Yang mengerjakan</b><span>jumlah, terakhir</span></div>${p.org.length ? p.org.map(o => `<div class="lh-r"><b>${e(o.n)}</b><i>${A(o.q)} pcs</i><small>${e(o.l)}</small><small>${o.t ? hr(o.t) : "tanggalnya salah ketik"}</small></div>`).join("") : '<div class="lh-ket">Belum pernah dicatat.</div>'}${p.n ? keTabel({ po: P.id, q: p.pr, pas: Object.assign({ pr: p.pr, d: p.d }, P.item.length > 1 ? { nm: x.nm } : {}), rg: P.tgl >= geser(S.hariIni, -29) ? "30" : "90", grp: "n" }) : ""}`;
  }
  return `<div class="lh-ov" data-lh="luar"><section class="lh-md" role="dialog" aria-modal="true" aria-label="${e(j)}"><header><div><h2>${e(j)}</h2>${k ? `<p>${e(k)}</p>` : ""}</div><button type="button" class="lh-ttp" data-lh="tutup" aria-label="Tutup">${ik("tutup", 18)}</button></header><div class="lh-bd">${isi}</div>${kaki}</section></div>`;
}
/* Kartu Saring: S.md = ["saring", ""] isinya, ["saring", "po"] daftar yang sedang dipilih; S.cs = yang diketik untuk mencari di daftar itu */
function kartuSaring() {
  const k = S.md[1], kpl = (t, bk) => `<header>${bk ? `<button type="button" class="lh-bk" data-lh="saring" data-v="" aria-label="Kembali">${ik("kiri", 18)}</button>` : ""}<div><h2>${t}</h2></div><button type="button" class="lh-ttp" data-lh="tutup" aria-label="Tutup">${ik("tutup", 18)}</button></header>`, bks = (t, x) => `<div class="lh-ov" data-lh="luar"><section class="lh-md lh-srg" role="dialog" aria-modal="true" aria-label="${t}">${x}</section></div>`;
  if (k) return bks("Pilih " + SARINGAN[k][0], kpl("Pilih " + SARINGAN[k][0], 1) + `<div class="lh-csk"><input type="search" id="lh-cs" autocomplete="off" value="${e(S.cs)}" placeholder="Cari" aria-label="Cari ${SARINGAN[k][0]}"></div><div class="lh-bd" id="lh-cs-isi">${isiSaring(k)}</div>`);
  const kot = x => `<div class="lh-br"><b>${SARINGAN[x][0]}</b><button type="button" class="lh-sel" data-lh="saring" data-v="${x}" aria-label="${SARINGAN[x][0]}: ${e(S[x] || SARINGAN[x][1])}"><span>${e(S[x] || SARINGAN[x][1])}</span>${ik("bawah")}</button></div>`, chip = (x, f) => pilihUnik(f, S[x]).map(v => `<button type="button" class="lh-cp" data-lh="srchip" data-v="${x}|${e(v)}" aria-pressed="${S[x] === v}">${e(v)}</button>`).join("");
  const O = isiTabel(), siap = S.rg === "semua" ? LIHAT["satu|" + S.po] && LIHAT["satu|" + S.po].r : lengkap(...jendelaTabel()), n = siap ? saring(O.r).length : 0;
  return bks("Saring", kpl("Saring") + `<div class="lh-bd lh-srb">${["po", "nm", "pr", "sz"].map(kot).join("")}<div class="lh-br"><b>Lokasi dan divisi</b><div class="lh-cpk">${chip("lok", b => b.l)}${chip("dv", b => b.d)}</div></div><label class="lh-cek"><input type="checkbox" id="lh-hap" ${S.hap ? "checked" : ""}><span>Tampilkan yang dihapus</span></label></div><div class="lh-aksi lh-dua"><button type="button" class="lh-btn" data-lh="bersih" data-v="">Bersihkan</button><button type="button" class="lh-btn lh-utm" data-lh="tutup" data-v="">${siap ? `Lihat ${A(n)} baris` : "Lihat hasilnya"}</button></div>`);
}
/** Nilai yang ada di rentangnya, tanpa mengingat saringan lain; yang sedang dipilih selalu ada di daftarnya. */
const pilihUnik = (f, v) => { const a = [...new Set(isiTabel().r.map(f).filter(Boolean))].sort(setara); return v && !a.includes(v) ? [v].concat(a) : a; };
function isiSaring(k) {
  const q = S.cs.toLowerCase().trim(), a = k === "po" ? pilihanOrder(pilihUnik(b => b.po, S.po).reverse()) : [["", SARINGAN[k][1]]].concat((k === "sz" ? urutUkuran(pilihUnik(b => b.sz, S.sz)) : pilihUnik(b => b[k === "nm" ? "n" : "pr"], S[k])).map(v => [v, v])).filter(x => !q || (x[0] && x[0].toLowerCase().includes(q)));
  return a.map(([v, t, x]) => v === null ? `<small class="lh-psn">${e(t)}</small>` : `<button type="button" class="lh-pl" data-lh="srpilih" data-v="${e(v)}" aria-pressed="${S[k] === v}"><span>${e(t)}</span>${x ? `<span class="lh-lun">${e(x)}</span>` : ""}</button>`).join("") || '<small class="lh-psn">Tidak ketemu. Coba kata lain.</small>';
}
function pilihan(k) {
  const hari = Object.keys(HARI_).sort().reverse().filter(t => HARI_[t].length || (!LIBUR[t] && t <= S.akhir)), unik = f => [...new Set((S.tab === "hari" ? HARI_[S.tgl] || [] : dalamRentang()).map(f).filter(Boolean))].sort(setara);
  const pakai = (a, v) => v && !a.includes(v) ? [v].concat(a) : a;   // yang sedang dipilih selalu ada di daftarnya
  return { tgl: () => hari.slice(0, 31).map(t => [t, hr(t), HARI_[t].length ? HARI_[t].length + " catatan" : "kosong"]), grp: () => Object.keys(KELOMPOK).map(v => [v, KELOMPOK[v][0]]),
    ht: () => { const d = HD_[S.hp]; return d.hari.map((t, i) => [t, hr(t), d.orang.filter(o => masuk(o.s[i])).length, i]).filter(x => x[2] || !d.li[x[3]]).reverse().map(x => [x[0], x[1], x[2] ? x[2] + " masuk" : x[0] > d.akhir ? "belum disalin" : "kosong"]); },
    hp: () => { const kini = perDari(S.hariIni); return [...Array(12)].map((_, i) => new Date(Date.UTC(+kini.slice(0, 4), kini.slice(5) - 1 - i, 1)).toISOString().slice(0, 7)).filter(p => p >= "2025-05").map(p => [p, namaPer(p), p === kini ? "berjalan" : ""]); }, kp: () => pilihan("hp"),
    pz: () => PQ_.mg.map((m, w) => [PQ_.periode[w], rwM(w), ps(pdSemua(w).r)]).reverse(), pw: () => PD_.mg.map((m, w) => [PD_.hari[m[0]], rwM(w), ps(pdSemua(w).r)]).reverse(), pt: () => PD_.kerja.slice().reverse().map(i => [PD_.hari[i], hr(PD_.hari[i]), ps(pdSemua(0, i).r)]),
    hu: () => hadirKolom(HD_[S.hp]).map(k => [k, HURUT[k][0]]), mu: () => Object.keys(MURUT).map(k => [k, MURUT[k][0]]), hk: () => HK.map(k => [k, KELOMPOK[k][0]]), rk: () => HK.map(k => [k, KELOMPOK[k][0]]), pk: () => [["l", "Line"], ["", "Tanpa kelompok"]],
    lok: () => { if (S.tab !== "hadir") return [["", "Semua lokasi"]].concat(pakai(unik(b => b.l), S.lok).map(v => [v, v])); const a = (HD_[S.hp] || { orang: [] }).orang; return [["", "Semua lokasi"]].concat(pakai([...new Set(a.map(o => o.l).filter(Boolean))].sort(setara), S.lok).map(v => [v, v, a.filter(o => o.l === v).length + " orang"])); } }[k]();
}
/** Order di rentangnya dulu; begitu mengetik, order lain yang pernah ada di arsip ikut dicari. null = tulisan, bukan pilihan. */
function pilihanOrder(sini) {
  const q = S.cs.toLowerCase().trim(), D = LIHAT.daftar || {}, cocok = v => v.toLowerCase().includes(q), b = v => [v, nPO(v), v.includes("/") ? v.split("/")[0] : ""], ada = sini.filter(cocok).map(b); if (!q) return [["", "Semua PO"]].concat(ada, D.g ? [] : [[null, "Ketik untuk mencari PO di luar rentang ini"]]);
  const lain = (D.order || []).filter(v => !sini.includes(v) && cocok(v)); return ada.concat(lain.length ? [[null, "Di luar rentang ini"]] : [], lain.slice(0, 40).map(b), D.m ? [[null, "PO lain sedang dimuat"]] : D.g ? [[null, "PO lain belum bisa dimuat"]] : !ada.length && !lain.length ? [[null, "Tidak ada PO yang cocok"]] : []);
}
const isiPop = k => { const kini = k === "grp" ? grpKini() : S[k]; return pilihan(k).map(([v, t, x]) => `<button type="button" data-lh="set" data-v="${e(v)}" aria-pressed="${kini === v}"><span>${e(t)}</span>${x ? `<span class="lh-lun">${e(x)}</span>` : ""}</button>`).join(""); };
function kartuPop() {
  if (!S.pop) return ""; const k = S.pop.k, tglLain = k === "tgl" || k === "ht";
  return `<div class="lh-pop" style="left:${S.pop.x}px;top:${S.pop.y}px">${tglLain ? `<label class="lh-lain"><span>Tanggal lain</span><input type="date" id="lh-tgl-lain" max="${S.hariIni}" min="2025-01-01" value="${ISO.test(S[k]) ? S[k] : ""}"></label>` : ""}${isiPop(k)}</div>`;
}

/* ---------- menggambar ---------- */
/** Baris menu yang ditandai "sedang dibuka": Laporan Harian dan Daily Report satu halaman, yang membedakan alamatnya. */
const tandaiMenu = () => { if (typeof rjdMenuTandai_ === "function") rjdMenuTandai_(); };
const pasang = (el, h) => { if (el && el.__lh !== h) { el.innerHTML = h; el.__lh = h; } };
const kotakCari = () => `<label class="lh-cari">${ik("cari")}<input id="lh-q" type="search" enterkeyhint="search" autocomplete="off" value="${e(S.q)}" placeholder="Cari nama, proses, catatan" aria-label="Cari nama, proses, order, atau catatan"></label><button type="button" class="lh-btn lh-srt" id="lh-srt" data-lh="saring" data-v="">Saring</button>`;
const kabar = () => !S.hariIni ? "" : (S.tab === "tabel" && kabarTabel() ? kabarTabel() : S.tab === "hadir" ? kabarHadir() : S.tab === "prod" ? kabarProd() : S.tab === "kurang" ? kabarKurang() : S.isi ? `Isian sampai ${hr(S.isi.slice(0, 10))} pukul ${S.isi.slice(11).replace(":", ".")}, disalin dari AppSheet ${S.isi.slice(0, 10) === S.hariIni ? "hari ini" : "tiap malam"}${S.tab === "order" && S.order ? ", dihitung pukul " + S.order.waktu.slice(11).replace(":", ".") : ""}` : "Disalin dari AppSheet tiap malam") + ` <button type="button" class="lh-tt" data-lh="perbarui" ${S.muat || S.orderMuat || S.hm || S.pm || S.qm || S.skm || S.km ? "disabled" : ""}>${S.muat || S.orderMuat || S.hm || S.pm || S.qm || S.skm || S.km ? "Memuat..." : "Perbarui"}</button>` + (S.basi ? `<span class="lh-red" role="alert">Belum bisa diperbarui, yang tampil isi sebelumnya. ${e(S.basi)}</span>` : "");
function lhGambar() {
  const app = lhEl_("lh-app"); if (!app) return; const gs = $(".lh-gsr"), gx = gs ? gs.scrollLeft : 0;
  // kerangka yang tetap: kotak carinya tidak pernah digambar ulang selama diketik, jadi papan ketik HP tidak menutup
  if (!lhEl_("lh-isi")) app.innerHTML = '<div class="lh-jdl"><button type="button" class="lh-balik" id="lh-balik" data-lh="tab"></button><h1></h1><button type="button" class="lh-btn lh-snk" data-lh="sinkron">Sinkron sekarang</button><button type="button" class="lh-btn lh-utm lh-tbh" data-il="tambahAtas">+ Tambah</button><p id="lh-kabar"></p><div class="il-staf"><button type="button" class="il-pil" data-il="bukaStaf">Isi laporan</button><button type="button" class="il-pil" data-il="bukaPin">PIN operator</button><button type="button" class="il-pil" data-lh="sinkron">Sinkron sekarang</button></div><p id="lh-snk" role="status"></p></div><div id="lh-tabs"></div><div class="lh-alat" id="lh-alat"><div id="lh-cari-t"></div><div id="lh-pil"></div><div class="lh-rtg" id="lh-rtg" hidden></div></div><div id="lh-isi" class="lh-isi"></div>';
  // yang belum ada diminta dulu, baru digambar: tulisannya langsung "Memuat". Per hari butuh seminggu sebelumnya (belum lapor); sekali minta tiga minggu, supaya mundur sehari-sehari tidak menunggu tiap kali
  if (S.hariIni && !S.galat) { if (S.tab === "hari" && !lengkap(geser(S.tgl, -7), S.tgl)) butuh(geser(S.tgl, -20), S.tgl); else if (S.tab === "tabel") mintaTabel(); }
  if (S.hariIni && S.tab === "order") { if (!S.order && !S.orderMuat && !S.orderGalat) muatOrder(); if (!PD_ && !S.orderGalat) muatProd(); muatSisa(); }
  if (S.hariIni && S.tab === "hari" && lengkap(S.tgl, S.tgl) && !LIBUR[S.tgl]) muatHadir(perDari(S.tgl));
  if (S.hariIni && S.tab === "hadir") {
    const ada = Object.values(HD_)[0]; if (!S.hp) ada ? S.hp = ada.awal ? perDari(ada.awal) : ada.periode : muatHadir("");
    if (S.hp && !HD_[S.hp]) muatHadir(S.hp); else if (S.hp && (!S.ht || perDari(S.ht) !== S.hp)) S.ht = hariBuka(HD_[S.hp]);
  }
  if (S.hariIni && S.tab === "prod") { if (pdD()) pdBuka(); else muatProd(pdPer()); }
  if (S.hariIni && S.tab === "kurang") muatKurang();
  /* Daily Report tampil seperti halaman sendiri: judulnya sendiri, tanpa deretan tab, dan alamatnya #daily (menu dan muat ulang membukanya lagi) */
  const dr = S.tab === "tabel", tj = dr ? "Daily Report" : "Laporan Harian"; app.classList.toggle("lh-dr", dr); if ($("#lh-app h1").textContent !== tj) $("#lh-app h1").textContent = tj; const bl = lhEl_("lh-balik"); bl.dataset.v = dr ? S.dari || "hari" : ""; pasang(bl, ik("kiri", 14) + "Laporan Harian");
  if (dr !== (location.hash === "#daily")) try { history.replaceState(history.state, "", location.pathname + location.search + (dr ? "#daily" : "")); tandaiMenu(); } catch (x) { /* alamatnya saja yang tidak ikut berganti */ }
  pdTip(null); pasang(lhEl_("lh-kabar"), dr ? "" : kabar()); gambarSinkron();
  if (!S.hariIni) { pasang(lhEl_("lh-tabs"), ""); lhEl_("lh-alat").hidden = true; pasang(lhEl_("lh-isi"), `<div class="lh-kartu">${S.galat ? gagal(S.galat, "perbarui") : tunggu("Memuat laporan dua minggu terakhir")}</div>`); pasang(lhEl_("lh-lapis"), ""); return; }
  pasang(lhEl_("lh-tabs"), `<div class="lh-tbs" role="tablist">${[["hari", "Per hari"], ["hadir", "Kehadiran"], ["kurang", "Kurang lapor"], ["prod", "Produktivitas"], ["order", "Per order"], ["tabel", "Daily Report"]].map(([k, t]) => `<button type="button" role="tab" data-lh="tab" data-v="${k}" aria-selected="${S.tab === k}">${t}</button>`).join("")}</div>`);
  lhEl_("lh-tabs").hidden = dr; lhEl_("lh-alat").hidden = !dr; if (dr) { if (!lhEl_("lh-q")) lhEl_("lh-cari-t").innerHTML = kotakCari(); const q = lhEl_("lh-q"); if (q.value.trim() !== S.q) q.value = S.q; const n = terpasang().length + (S.hap ? 1 : 0); lhEl_("lh-srt").textContent = n ? `Saring (${n})` : "Saring"; const cx = $(".lh-cps"), px = cx && cx.scrollLeft; pasang(lhEl_("lh-pil"), alatTabel()); const c2 = $(".lh-cps"); if (px && c2 !== cx) c2.scrollLeft = px; kotakRentang(); }
  pasang(lhEl_("lh-isi"), { hari: tabHari, hadir: tabHadir, kurang: tabKurang, prod: tabProd, order: tabOrder, tabel: tabTabel }[S.tab]());
  const g2 = $(".lh-gsr"); if (g2) { if (g2.scrollLeft !== gx) g2.scrollLeft = gx; tepi(); }
  muatNama();
  gambarLapis();
  // satu entri riwayat peramban selama ada yang terbuka: tombol Kembali di HP menutup kartu atau ordernya, bukan meninggalkan halaman
  if (!jejak && adaTerbuka()) try { history.pushState({ lhLaporan: 1 }, ""); jejak = true; } catch (x) { /* Kembali meninggalkan halaman */ }
}
const adaTerbuka = () => !!S.md || (!lebar() && (S.tab === "order" ? S.ov === "po" && !!S.od : S.tab === "kurang" && !!krLine()));
function gambarLapis() {
  const w = lhEl_("lh-lapis"), ada = $("#lh-lapis .lh-md"), h = kartuMd(), ketik = document.activeElement && document.activeElement.id === "lh-cs"; if (S.md && !h) S.md = null; pasang(w, h + kartuPop()); const p = $(".lh-pop"), kp = ketik && lhEl_("lh-cs"); if (kp && kp !== document.activeElement) { kp.focus({ preventScroll: true }); kp.setSelectionRange(kp.value.length, kp.value.length); }
  if (p) { p.style.left = Math.max(12, Math.min(S.pop.x, innerWidth - p.offsetWidth - 12)) + "px"; const muat = innerHeight - S.pop.y - 12; p.style.maxHeight = Math.max(160, Math.min(340, muat)) + "px"; if (muat < 160) p.style.top = Math.max(12, innerHeight - 172) + "px"; }
  if (!!S.md !== terkunci) { terkunci = !!S.md; document.body.style.overflow = terkunci ? "hidden" : ""; } if (S.md && !ada) $("#lh-lapis .lh-ttp").focus({ preventScroll: true });
}

/* ---------- tombol ---------- */
const fokus = x => { const z = x && $(`.lh-app [data-lh="${x[0]}"][data-v="${CSS.escape(x[1] || "")}"]:not(.lh-lekat *)`); if (z) z.focus({ preventScroll: true }); };
let asal = null;   // yang ditekan sebelum kartunya terbuka: fokus kembali ke sana sesudah ditutup
const SARING = { q: "", pas: null, lok: "", po: "", dv: "", nm: "", pr: "", sz: "", n: 40 };
const AK = {
  hv: v => { S.hv = v; S.hb = ""; }, hgeser: v => { const t = hadirTetangga(+v); if (!t) return; S.ht = t; S.hp = perDari(t); S.hb = S.hg = ""; }, hbuka: v => { S.hb = S.hb === v ? "" : v; }, hmd: v => { S.md = ["hadir", v]; }, hurut: v => { S.ha = S.hu === v ? -S.ha : v === "n" ? 1 : -1; S.hu = v; keAwal("#lh-rekap .lhk-tb"); }, murut: v => { S.ma = S.mu === v ? -S.ma : MURUT[v][1]; S.mu = v; keAwal("#lh-masuk .lhk-tb"); }, ulanghadir: () => { S.hg = ""; },
  /* pindah tampilan tetap di waktu yang sama: harian membuka hari kerja terakhir minggunya, mingguan membuka minggu harinya. Bulanan mengingat periodenya sendiri */
  pv: v => { if (v === S.pv) return; S.pn = 0; if (v === "per" || pdPer() || !PD_) { S.pv = v; return; } const w = pdM(); if (v === "hari") { const a = PD_.mg[w].filter(i => PD_.kerja.includes(i)); if (a.length) S.pt = PD_.hari[a[a.length - 1]]; } else S.pw = PD_.hari[PD_.mg[w][0]]; S.pv = v; }, pke: v => { S[pdKW()] = v; S.pn = 0; },
  pgeser: v => { if (pdPer()) { S.pz = PQ_.periode[pdM() + +v] || S.pz; S.pn = 0; return; } const i = pdHari() ? PD_.kerja[PD_.kerja.indexOf(pdI()) + +v] : (PD_.mg[pdM() + +v] || [])[0]; if (i === undefined) return; S[pdHari() ? "pt" : "pw"] = PD_.hari[i]; S.pn = 0; }, pbuka: v => { S.pb = S.pb === v ? "" : v; }, psemua: () => { S.pn = 1; }, pln: v => { S.pl = S.pl === v ? "" : v; }, purut: v => { S.pa = S.pu === v ? -S.pa : 1; S.pu = v; keAwal(".pd-o"); },
  pline: v => { if (pdD().rinciOrang) { S.pl = pdD().line[v].n; S.pk = "l"; } setTimeout(() => { const l = lhEl_("pd-l" + v); if (l) l.scrollIntoView({ block: "start" }); }, 0); }, pmd: v => { S.md = ["pdo", v]; }, pmp: v => { S.md = ["pdp", v]; }, ulangprod: () => { S.pg = S.qg = ""; },
  tab: v => { if (v === "tabel" && S.tab !== "tabel") S.dari = S.tab; S.tab = v; S.n = 40; S.galat = S.hg = S.pg = S.qg = S.skg = S.kg = S.hb = ""; S.pop = null; }, perbarui: () => { muatAwal(); return false; }, sinkron: (v, t) => { sinkron(t); return false; }, ulang: () => { S.galat = ""; }, ulangorder: () => { S.orderGalat = ""; },
  geser: v => { const t = hariTetangga(S.tgl, +v); if (!t) return; S.tgl = t; S.galat = S.hg = S.hb = ""; S.bl = 0; if (!lebar()) S.buka = ""; }, orang: v => { S.buka = !lebar() && S.buka === v ? "" : v; }, bl: () => { S.bl = !S.bl; },
  kline: v => { S.kl = v; S.kb = null; if (!lebar()) scrollTo(0, 0); }, kbrg: v => { S.kb = krBuka(krLine()) === v ? "" : v; }, kpr: v => { S.md = ["kurang", v]; }, kcat: v => { S.md = ["kcat", v]; }, kpkl: v => { tanyaPkl(v); return false; }, kbtl: v => { tanyaBatal(v); return false; }, kpkb: v => { tanyaBarang(v); return false; }, kbts: v => { tanyaBatal(v, 1); return false; }, ulangkurang: () => { S.kg = ""; },
  kgeser: v => { const t = new Date(Date.UTC(+S.kp.slice(0, 4), S.kp.slice(5) - 1 + +v, 1)).toISOString().slice(0, 7); if (t > perDari(S.hariIni)) return; S.kp = t; S.kg = ""; S.kb = null; },
  od: v => { if (v) { S.od = v; S.oas = ""; } else tutupOrder(); S.oda = S.osm = 0; if (!lebar()) scrollTo(0, 0); }, ov: v => { S.ov = v; S.oas = ""; S.osm = 0; if (!lebar()) S.od = ""; }, oke: v => { S.oas = lebar() ? "" : "ln"; S.ov = "po"; S.od = v; S.oda = S.osm = 0; scrollTo(0, 0); },
  osm: () => { S.osm = S.osm ? 0 : 1; }, prs: v => { S.md = ["proses", v]; }, ulangsisa: () => { S.skg = S.pg = ""; }, oorder: v => { const t = rjdCariDataTujuan_({ d: "po", x: "orderan", n: v, m: "" }); if (t) rjdCariKe_(t); return false; }, rinci: v => { S.md = ["baris", v]; muatRinci(v); }, cubah: v => { ubahBaris(v); return false; }, cbatal: v => { ubahBaris(v, 1); return false; }, pr: v => { S.md = ["proses", v]; }, tutup: () => { S.md = null; }, luar: (v, t, ev) => { if (ev.target !== t) return false; S.md = null; },
  urut: v => { S.ua = S.uk === v ? -S.ua : v === "out" || v === "t" ? -1 : 1; S.uk = v; S.n = 40; keAwal(".lh-lkt"); }, bersih: () => { Object.assign(S, SARING, { hap: 0 }); }, lagi: () => { S.n += 40; },
  hap: () => { S.hap = S.hap ? 0 : 1; }, unduh: () => { unduhCsv(); return false; }, ulanglihat: () => { Object.keys(LIHAT).forEach(k => { if (LIHAT[k].g) delete LIHAT[k]; }); versi++; },
  chip: v => { S.n = 40; S.galat = ""; S.rgb = v === "rtg" ? 1 : 0; if (v !== "rtg") S.rg = v; }, lepas: v => { S.n = 40; if (v === "pas") { S.pas = null; S.q = ""; } else S[v] = v === "hap" ? 0 : ""; },
  saring: v => { S.md = ["saring", v]; S.cs = ""; if (v === "po") { if (LIHAT.daftar && LIHAT.daftar.g) delete LIHAT.daftar; minta("daftar", "getLaporanSatuOrder", { daftar: 1 }); } }, srchip: v => { const i = v.indexOf("|"), k = v.slice(0, i), n = v.slice(i + 1); S[k] = S[k] === n ? "" : n; S.n = 40; },
  /* order yang tidak punya laporan di rentang ini: yang dimaksud pasti seluruh laporannya, bukan daftar kosong */
  srpilih: v => { const k = S.md[1]; if (k === "po" && v && S.rg !== "semua" && !isiTabel().r.some(b => b.po === v)) { S.rg = "semua"; S.rgb = 0; } S[k] = v; S.n = 40; S.galat = ""; S.md = ["saring", ""]; },
  ketabel: v => { Object.assign(S, SARING, { uk: "t", ua: -1, grp: null, hap: 0, rgb: 0, md: null, dari: S.tab, tab: "tabel", galat: "" }, JSON.parse(v)); scrollTo(0, 0); },
  pop: (v, t) => { const r = t.getBoundingClientRect(); S.pop = { k: v, x: r.left, y: r.bottom + 6, s: scrollY }; }, set: v => { const k = S.pop.k; S[k] = v; if (k === "hu") S.ha = v === "n" ? 1 : -1; if (k === "mu") S.ma = MURUT[v][1]; if (k === "ht") S.hp = perDari(v); S.n = 40; S.pn = 0; S.kb = null; S.galat = S.hg = S.kg = S.hb = ""; if (S.tab === "hari") { S.bl = 0; if (!lebar()) S.buka = ""; } S.pop = null; }
};
/* isian kehadiran: yang membuka kartu isian menjawab false, layarnya digambar ulang sesudah server menjawab */
Object.assign(AK, {
  hibuka: v => { S.hib = (S.hib === undefined ? "x" : S.hib) === v ? "" : v; }, hisemua: () => { S.hik = !S.hik; S.hin = 0; }, hilagi: () => { S.hin = (S.hin || 40) + 40; }, hilain: v => { S.hv = "rekap"; S.hp = v; S.ht = ""; S.hg = ""; }, hialasan: v => { hiIsiAlasan(v); return false; }, hijam: v => { hiIsiJam(v); return false; }, himalam: v => { hiIsiMalam(v); return false; }, hilembur: () => { hiIsiLembur(); return false; },
  hisetuju: v => { const a = hiKrIsi(v); if (!a.length || S.hit) return false; S.hit = v; hiKirim("putuskanHadir", { aksi: "setuju", id: v }, a[0].jn === "lembur" ? `Lembur ${a.length} orang disetujui.` : `${depan(a[0].n)}: ${a[0].jn === "jam" ? "jam pulang " + jm(a[0].p) : hiKataAl(a[0]).toLowerCase()}. Disetujui.`, 1).catch(g => hiKabar(g.message)); },
  hitolak: v => { const a = hiKrIsi(v); if (a.length) hiIsiTolak(HD_[S.hp], v, a); return false; }, hibatal: v => { const [d, o, i] = hiBuka(v), x = o && hiLembur(d, o, i); if (x) hiIsiTolak(d, x.id, [x]); return false; },
  hitarik: v => { if (S.hit) return false; S.hit = v; hiKirim("isiHadir", { aksi: "tarik", id: v }, "Usulan ditarik.").catch(g => hiKabar(g.message)); }, hiurung: v => { hiKirim("isiHadir", { aksi: "urung", permintaan: v }, "Dikembalikan.").catch(g => hiKabar(g.message)); return false; }
});
const diAlat = t => !!t.closest("#lh-alat"), diSini = t => !!(t && t.closest && t.closest(".lh-app"));
document.addEventListener("click", ev => {
  const t = ev.target.closest ? ev.target.closest("[data-lh]") : null, di = diSini(ev.target), pop = S.pop; if (ev.target.closest && ev.target.closest(".lh-lain")) return;
  if (!t || !di || t.disabled) { if (pop) { S.pop = null; gambarLapis(); } return; }
  const a = t.dataset.lh, v = t.dataset.v; if (a !== "set") S.pop = null; if (a === "pop" && pop && pop.k === v) { gambarLapis(); return; }
  if (a === "rinci" || a === "pr" || a === "prs" || a === "hmd" || a === "pmd" || a === "pmp" || a === "kpr" || a === "kcat") asal = [a, v]; if (AK[a](v, t, ev) === false) { if (pop) gambarLapis(); return; }
  if (a === "saring" && !v && !S.pop && diAlat(t)) asal = [a, v];
  lhGambar(); if (S.md && S.md[0] === "saring" && !document.contains(t)) { const f = lebar() && lhEl_("lh-cs") || $("#lh-lapis .lh-ttp"); if (f) f.focus({ preventScroll: true }); }
  if (!document.contains(t) && !S.md) fokus((a === "tutup" || a === "luar") && asal ? asal : [a, v]);
});
document.addEventListener("input", ev => { if (ev.target.id === "lh-cs" && S.md) { S.cs = ev.target.value; const p = lhEl_("lh-cs-isi"); p.innerHTML = isiSaring(S.md[1]); p.scrollTop = 0; return; } if (ev.target.id !== "lh-q") return; S.q = ev.target.value.trim(); S.pas = null; S.n = 40; pasang(lhEl_("lh-pil"), alatTabel()); pasang(lhEl_("lh-isi"), tabTabel()); tepi(); });
/* tanggal diketik: peramban mengirim "change" per angka tahun, jadi yang belum masuk akal dibiarkan */
document.addEventListener("change", ev => { const t = ev.target; if (t.id === "lh-dari" || t.id === "lh-sampai") return pakaiRentang(); if (t.id === "lh-hap") { S.hap = t.checked ? 1 : 0; S.n = 40; lhGambar(); return; } if (t.id !== "lh-tgl-lain" || !S.pop || !ISO.test(t.value) || t.value > S.hariIni || t.value < "2025-01-01") return; AK.set(t.value); lhGambar(); });
/* Kembali dan Esc dari daftar pilihan kembali ke kartu Saring dulu */
const tutupMd = () => { S.md = S.md[0] === "saring" && S.md[1] ? ["saring", ""] : null; };
document.addEventListener("keydown", ev => {
  if (ev.key === "Escape" && (S.md || S.pop) && !kartuTanya() && !(window.RJD_CARI && window.RJD_CARI.buka)) { const kartu = !S.pop; if (S.pop) S.pop = null; else tutupMd(); lhGambar(); if (kartu && !S.md) fokus(asal); return; }
  if ((ev.key === "Enter" || ev.key === " ") && ev.target.tagName === "TR" && diSini(ev.target)) { ev.preventDefault(); ev.target.click(); }
});
addEventListener("popstate", () => { if (!jejak) return; jejak = false; if (kartuTanya()) { rjdMlTutup_(); lhGambar(); } else if (S.md) { tutupMd(); lhGambar(); } else if (adaTerbuka()) { if (S.tab === "kurang") S.kl = ""; else tutupOrder(); lhGambar(); } else if (!window.ilTerbuka_ || !ilTerbuka_()) history.back(); });   // kartu Isi laporan yang masih terbuka punya entri riwayatnya sendiri
addEventListener("scroll", ev => { if (ev.target && ev.target.classList && ev.target.classList.contains("lh-gsr")) tepi(); else lekat(); if (S.pop && Math.abs(scrollY - S.pop.s) > 40) { S.pop = null; gambarLapis(); } }, { passive: true, capture: true });
let lb = lebar(); addEventListener("resize", () => { tepi(); muatNama(); if (lebar() !== lb) { lb = lebar(); S.pop = null; if (S.hariIni) lhGambar(); } });
/* dibuka lagi sesudah berjam-jam (mis. besok paginya): isinya dimuat ulang, karena salinan malamnya sudah masuk */
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.hariIni && LH_ID_TOKEN && !S.muat && !S.md && Date.now() - S.waktu > 36e5) muatAwal(); });

window.lhSegarkan_ = () => muatAwal();   // kembali dari layar isi laporan
/** Dari kotak Cari: boleh dipanggil sebelum datanya datang, tabnya dibuka begitu tiba. */
function lhBukaTab(v) { S.md = null; AK.tab(v); if (S.hariIni) lhGambar(); scrollTo(0, 0); }
window.lhBukaTab = lhBukaTab; window.lhTabKini_ = () => S.tab;
/* menu Daily Report ditekan selagi halaman ini terbuka: alamatnya saja yang berganti, halamannya tidak dimuat ulang */
/* dari baris menu, atau tombol Kembali sesudahnya: alamatnya sudah berganti sebelum digambar, jadi tanda di menunya diperbarui di sini */
addEventListener("hashchange", () => { const h = location.hash; if (S.hariIni && h === "#daily" && S.tab !== "tabel") lhBukaTab("tabel"); else if (S.hariIni && !h && S.tab === "tabel" && !adaTerbuka()) lhBukaTab(S.dari || "hari"); tandaiMenu(); });
window.lhBuka_ = () => { if (location.hash === "#daily") S.tab = "tabel"; if (!S.hariIni) muatAwal(); else lhGambar(); };
/** Keluar: data orang sebelumnya tidak boleh tertinggal di layar maupun di ingatan halaman, dan jawaban yang masih di jalan tidak dipakai. */
window.lhKosongkan_ = () => { const s = S.sesi + 1; S = AWAL(); S.sesi = s; HARI_ = {}; HD_ = {}; HJ_ = {}; PD_ = PQ_ = null; KR_ = {}; pdTip(null); AKTIF = {}; LIBUR = {}; KURANG = {}; terurut = { k: "", r: [] }; susun = { k: "" }; [BARIS, LIHAT].forEach(o => Object.keys(o).forEach(k => delete o[k])); document.body.style.overflow = ""; terkunci = false; const w = lhEl_("lh-lapis"); w.innerHTML = w.__lh = ""; lhEl_("lh-app").innerHTML = ""; };
const kosongkanSemua = window.lhKosongkan_; window.lhKosongkan_ = () => { kosongkanSemua(); hiKabar(""); if ($("#ha-form")) rjdMlTutup_(); };   // kabar dan kartu isian memuat nama orang
})();

(function () {
  const mulai = function () { lhPasangKerangka_(); LH_ID_TOKEN = lhBacaSesi_(); if (typeof ilOperator_ === "function" && ilOperator_()) ilMulai_(); else if (LH_ID_TOKEN) lhMulai(); else lhTampilLogin_(""); };
  if (typeof rjdSaatDomSiap_ === "function") rjdSaatDomSiap_(mulai); else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mulai); else mulai();
})();
