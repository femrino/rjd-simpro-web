/**
 * simpro-mesin.js -- halaman /p/mesin.html: daftar mesin jahit, lokasinya, dan kondisinya (17 Des 2026, opsi A pilihan Femri).
 * Butuh gs >= @528 (mesin.js: getMesin, getRiwayatMesin, catatMesin, aturMesin).
 *
 * Semua staf produksi: melihat, mencari, melapor rusak, menyatakan sudah diperbaiki, cek fisik, menambah foto, mengurungkan catatannya sendiri.
 * Owner dan admin saja: memindah, menambah, mengubah data, mengeluarkan, menghapus foto. Batasnya ditegakkan server; di sini tombolnya disembunyikan.
 *
 * Server menjawab setiap tulisan dengan daftar terkini, jadi sesudah menyimpan yang tergambar selalu isi sheet, bukan tebakan layar.
 * Kunci kiriman terikat isian (rjdKunciIsian_): jawaban yang hilang di jalan lalu dikirim ulang tidak tercatat dua kali.
 * Nomor baru dihitung di sini DAN di server (msNomorBaru_): yang tertulis di layar harus sama dengan yang dicatat, kalau tidak server menolak.
 *
 * Kerangkanya (kepala, menu, kotak login) disusun berkas ini seperti simpro-cutting.js, karena template tidak punya cabang untuk rute ini.
 * Semua kelas berawalan mn- dan dikurung .mn-app (#mn-app layar, #mn-lapis kartu melayang, #mn-pesan kabar di bawah).
 */
const MN_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const MN_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";
let MN_ID_TOKEN = null;

// ---------- kerangka ----------
function mnEl_(id) { return document.getElementById(id); }
function mnPasangKerangka_() {
  if (mnEl_("mn-wrap")) return;
  // Tautan Produksi menandai menu staf; yang tidak tertulis di sini dilengkapi rjdSusunMenu_ (simpro-global.js)
  const menu = [["/", "Beranda"], ["/p/dashboard.html", "Dashboard"], ["/p/order-list.html", "Orderan"], ["/p/produksi.html", "Produksi"], ["/p/cutting.html", "Cutting per roll"], ["/p/jadwal.html", "Jadwal Produksi"],
    ["/p/pengiriman.html", "Pengiriman"], ["/p/mesin.html", "Mesin", true], ["/p/invoice.html", "Invoice"], ["/p/kas.html", "Buku Kas"], ["/p/laporan-omset.html", "Laporan SPT"], ["/p/sop.html", "SOP Produksi"],
    ["/p/upah.html", "Upah Borongan"], ["/p/kalkulator-harga.html", "Kalkulator Harga"], ["/p/order.html", "Form Order"], ["/p/tracking.html", "Portal Klien"], ["https://www.rjdapparel.id/", "Profil"]];
  const div = document.createElement("div");
  div.innerHTML =
    '<div class="bg-canvas"><div class="bg-gradient"></div><div class="float-shape s1"></div><div class="float-shape s2"></div></div>' +
    '<div class="db-header"><a class="logo" href="/"><span class="navy">RJD</span><span class="terra">APPAREL</span><span class="dot"></span><span class="rjd-nama-sistem">SIMPRO</span></a>' +
    '<div class="db-nav-actions"><button class="db-nav-cta hidden" id="mn-nav-logout" type="button">Keluar</button>' +
    '<details class="rjd-menu"><summary aria-label="Menu halaman" class="db-nav-icon-btn rjd-menu-btn" title="Menu halaman">' +
    '<svg fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M3 12h18"/><path d="M3 18h18"/></svg></summary>' +
    '<div class="rjd-menu-panel">' + menu.map(function (m) { return '<a href="' + m[0] + '"' + (m[2] ? ' class="rjd-active"' : "") + '>' + m[1] + '</a>'; }).join("") +
    '<hr class="rjd-menu-divider"/><button class="rjd-menu-logout" id="mn-menu-logout" type="button">Keluar</button></div></details></div></div>' +
    '<div class="mn-wrap" id="mn-wrap">' +
    '<div class="mn-kotak-login hidden" id="mn-login-box"><h2>Masuk dulu</h2><p>Halaman ini untuk staf produksi RJD Apparel. Cukup sekali: perangkat ini tetap masuk selama dipakai.</p>' +
    '<p class="mn-login-galat hidden" id="mn-login-pesan"></p><div id="mn-google-btn"></div></div>' +
    '<div class="mn-app hidden" id="mn-app"></div></div>';
  const frag = document.createDocumentFragment();
  while (div.firstChild) frag.appendChild(div.firstChild);
  document.body.insertBefore(frag, document.body.firstChild);
  [["mn-lapis", ""], ["mn-pesan", "status"]].forEach(function (x) { const k = document.createElement("div"); k.id = x[0]; k.className = "mn-app"; if (x[1]) k.setAttribute("role", x[1]); document.body.appendChild(k); });
  mnEl_("mn-nav-logout").addEventListener("click", mnLogout);
  mnEl_("mn-menu-logout").addEventListener("click", mnLogout);
}
function mnShow_(id) { ["mn-login-box", "mn-app"].forEach(function (x) { mnEl_(x).classList.toggle("hidden", x !== id); }); }

// ---------- sesi (pola kas/jadwal/cutting; sesi perangkatnya diurus simpro-global.js) ----------
function mnBacaSesi_() {
  try { const raw = localStorage.getItem("db_session"); if (!raw) return null; const d = JSON.parse(raw); if (!d.exp || d.exp * 1000 <= Date.now()) return null; return d.token; } catch (e) { return null; }
}
function mnSimpanSesi_(token) {
  try { const p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); localStorage.setItem("db_session", JSON.stringify({ token: token, exp: p.exp })); } catch (e) { /* private mode */ }
}
function mnTampilLogin_(pesan) {
  mnShow_("mn-login-box");
  const p = mnEl_("mn-login-pesan"); p.textContent = pesan || ""; p.classList.toggle("hidden", !pesan);
  mnEl_("mn-nav-logout").classList.add("hidden");
  if (mnPasangTombolGoogle_() || mnEl_("mn-gsi")) return;
  const s = document.createElement("script");
  s.id = "mn-gsi"; s.src = "https://accounts.google.com/gsi/client"; s.async = true;
  s.onload = function () { if (!MN_ID_TOKEN) mnPasangTombolGoogle_(); };
  document.head.appendChild(s);
}
function mnHandleGoogleLogin(response) { MN_ID_TOKEN = response.credential; mnSimpanSesi_(response.credential); mnMulai(); }
function mnPasangTombolGoogle_() {
  if (typeof google === "undefined" || !google.accounts) return false;
  google.accounts.id.initialize({ client_id: MN_OAUTH_CLIENT_ID, callback: mnHandleGoogleLogin });
  const t = mnEl_("mn-google-btn"); if (t && !t.childNodes.length) google.accounts.id.renderButton(t, { theme: "outline", size: "large", width: 260 });
  return true;
}
function mnLogout() {
  MN_ID_TOKEN = null; try { localStorage.removeItem("db_session"); } catch (e) { /* private mode */ }
  if (typeof google !== "undefined" && google.accounts) google.accounts.id.disableAutoSelect();
  if (typeof mnKosongkan_ === "function") mnKosongkan_();
  mnTampilLogin_("");
}
function mnMulai() {
  if (typeof rjdJagaHalaman === "function") rjdJagaHalaman(MN_ID_TOKEN, MN_API_URL, mnMulaiIsi_); else mnMulaiIsi_();
}
function mnMulaiIsi_() { mnEl_("mn-nav-logout").classList.remove("hidden"); mnShow_("mn-app"); mnBuka_(); }

// ---------- API ----------
/** Galat jaringan DIBEDAKAN dari penolakan server: hanya yang pertama yang boleh mempertahankan kunci kiriman. */
function mnKirim_(action, payload) {
  return fetch(MN_API_URL, { method: "POST", body: JSON.stringify({ idToken: MN_ID_TOKEN, action: action, payload: payload || {} }) })
    .then(function (r) { return r.text(); }).then(null, function () { const g = new Error("Jawaban server tidak sampai, sambungannya terputus."); g.jaringan = true; throw g; })
    .then(function (teks) {
      let d; try { d = JSON.parse(teks); } catch (e) { const g = new Error("Jawaban server tidak terbaca."); g.jaringan = true; throw g; }   // halaman galat Google: tidak diketahui tercatat atau belum
      if (!d || !d.success) throw new Error((d && d.error) || "Permintaan ditolak server.");
      return d;
    });
}

// ============================================================ layar
(function () {
"use strict";
const e = s => String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"), $ = s => document.querySelector(s), lebar = () => innerWidth >= 1000;
const P = { cari: ["M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14", "M20 20l-4-4"], kanan: ["M9 6l6 6l-6 6"], kiri: ["M15 6l-6 6l6 6"], tutup: ["M6 6l12 12", "M18 6L6 18"], tambah: ["M12 5v14", "M5 12h14"], kurang: ["M6 12h12"], saring: ["M4 7h16", "M7 12h10", "M10 17h4"],
  kamera: ["M4.5 8H8l1.5-2.5h5L16 8h3.5A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-8A1.5 1.5 0 0 1 4.5 8", "M12 10.2a3 3 0 1 0 0 6a3 3 0 0 0 0-6"], pensil: ["M4 20l.9-4L15.6 5.3a1.6 1.6 0 0 1 2.3 0l.8.8a1.6 1.6 0 0 1 0 2.3L8 19.1z", "M13.8 7.2l3 3"] };
const ik = (n, u = 18, w = 2) => `<svg aria-hidden="true" width="${u}" height="${u}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${P[n].map(d => `<path d="${d}"/>`).join("")}</svg>`;

/* ---------- keadaan ---------- */
/* md = kartu yang terbuka, mis. ["mesin", id]; f = isian form; sibuk = aksi yang sedang dikirim; rw = riwayat per mesin; unggah = foto yang belum sampai */
const AWAL = () => ({ data: null, galat: "", lok: "", cari: "", jn: "", kd: "", pilih: null, foto: false, md: null, f: null, sibuk: "", rw: {}, unggah: null, waktu: 0, urut: 0, y: 0 });
let S = AWAL(), KEL = [], UTAMA = [], JN = [], jejak = false, terkunci = false, turun = null, jam = 0;
const LOKAL = {}, GAGAL = {};   // ID berkas -> foto yang baru dikirim dari perangkat ini; ID berkas yang gagal dimuat

/* ---------- data ---------- */
const M = () => S.data.mesin, cari1 = id => M().find(m => m.id === id), ada = m => m.kd !== "keluar", atur = () => !!S.data.bolehAtur, di = l => M().filter(m => ada(m) && m.lok === l);
const letak = j => { const i = JN.indexOf(j); return i === -1 ? 999 : i; }, urut = (a, b) => letak(a.jn) - letak(b.jn) || a.no.localeCompare(b.no, "id", { numeric: true });
const lokasi = () => S.data.lokasi.map(x => x[0]).filter(l => di(l).length), kelompokLok = () => ["Line RJD", "Di subkon", "Lokasi lain"].map(k => [k, S.data.lokasi.filter(x => x[1] === k).map(x => x[0])]);
const perlu = m => ada(m) && (m.kd !== "aktif" || m.ty), rupa = m => [m.mr, m.tp].filter(Boolean).join(" ") || m.jn, daftarNo = a => a.length > 2 ? `${a[0]} sampai ${a[a.length - 1]}` : a.join(" dan ");
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const tg = v => { const c = /^(\d{4})-(\d\d)-(\d\d)/.exec(v); return c ? `${+c[3]} ${BULAN[c[2] - 1]}${c[1] === S.data.hariIni.slice(0, 4) ? "" : " " + c[1]}` : v; }, tgTeks = t => String(t).replace(/\d{4}-\d\d-\d\d/g, tg);
/**
 * Kelompok jenis untuk saringan dan ringkasan lokasi. Jenis-jenis yang awalan nomornya sama DAN kata pertamanya sama jadi satu (Obras B4, B5, B6 -> Obras).
 * Dihitung dari daftarnya, bukan ditulis di sini: namanya bisa dibetulkan dan jenisnya bisa bertambah dari halaman ini.
 */
function susunKelompok() {
  const per = {}; S.data.jenis.forEach(([n, a]) => { (per[a] = per[a] || []).push(n); }); KEL = [];
  S.data.jenis.forEach(([n, a]) => { const s = per[a], w = s[0].split(" ")[0], satu = s.length > 1 && s.every(x => x.startsWith(w + " ")); if (!satu) KEL.push({ k: n, j: [n] }); else if (s[0] === n) KEL.push({ k: w, j: s }); });
  M().forEach(m => { if (!KEL.some(x => x.j.includes(m.jn))) KEL.push({ k: m.jn || "Jenis belum diisi", j: [m.jn] }); });
  const n = x => M().filter(m => ada(m) && x.j.includes(m.jn)).length; JN = KEL.flatMap(x => x.j); UTAMA = KEL.slice().sort((a, b) => n(b) - n(a)).slice(0, 4); if (S.jn && !KEL.some(x => x.k === S.jn)) S.jn = "";
}
function terima(d) {
  S.data = { hariIni: d.hariIni, bolehAtur: d.bolehAtur, jenis: d.jenis || [], lokasi: d.lokasi || [], alasanKeluar: d.alasanKeluar || [], peringatan: d.peringatan || [], mesin: d.mesin || [] };
  S.galat = ""; S.waktu = Date.now(); S.urut++; S.rw = {}; susunKelompok();
  if (S.md && ["mesin", "foto", "lihat"].includes(S.md[0]) && !cari1(S.md[1])) S.md = null;
  if (S.pilih) S.pilih = S.pilih.filter(id => cari1(id) && ada(cari1(id)));
  for (let f = S.f; f; f = f.fLama) if (![].concat(f.id || []).every(cari1)) { S.f = S.md = null; break; }   // mesinnya hilang dari daftar (penambahannya diurungkan orang lain)
}
const awalan = j => (S.data.jenis.find(x => x[0] === j) || ["", ""])[1];
/** Sama dengan msNomorBaru_ di server: sesudah nomor terbesar yang pernah dipakai, termasuk yang sudah dikeluarkan dan nomor lama. */
function nomorBaru(j, n) {
  const a = awalan(j), z = Math.max(0, ...M().flatMap(m => [m.no, ...m.lm]).map(x => { const c = /^([A-Z]+)-?(\d+)$/.exec(x); return c && c[1] === a ? +c[2] : 0; }));
  return [...Array(n)].map((_, i) => a + "-" + ("0" + (z + 1 + i)).slice(z + 1 + i > 99 ? -3 : -2));
}
/* yang nomornya tidak lagi cocok dengan jenis barunya, mis. HS-51 yang ternyata obras */
const beda = f => f.jn ? f.id.map(cari1).filter(m => m.no.split("-")[0] !== awalan(f.jn)) : [];

/* Gambar contoh per jenis mesin: dipakai selama mesinnya belum difoto. Bidang 200 x 150, cahaya dari kiri atas. */
const GBR = (() => {
  const G = '#EFE9DC', MJ = '#CDBFA3', MJ2 = '#B7A785', BD = '#FBFBF8', BY = '#D5DAE3', BY2 = '#B9C1CF', NV = '#172134', MR = '#BD4335', BS = '#8C95A6';
  const k = (x, y, w, h, f, r = 3) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}"/>`, p = (d, f) => `<path d="${d}" fill="${f}"/>`, g = (d, s, w = 2) => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round"/>`;
  const meja = k(-60, 112, 320, 9, MJ, 0) + k(-60, 121, 320, 5, MJ2, 0) + k(22, 126, 9, 24, BS, 0) + k(169, 126, 9, 24, BS, 0), cones = (x, n, y = 34) => [...Array(n)].map((_, i) => { const a = x + i * 17, c = [MR, '#E9B97A', '#A9BEEE', '#F9F7F2'][i % 4]; return g(`M${a} ${y}V${y - 20}`, BS, 2) + p(`M${a - 4} ${y - 18}h8l4 20h-16z`, c) + k(a - 8, y + 1, 16, 3, BS, 1); }).join('');
  /* kepala jarum satu: alas, tiang kanan, lengan, kepala kiri */
  const kepala = (x = 0) => p('M44 112v-11q0-4 4-4h114q5 0 5 5v10z', BY) + p('M44 112v-11q0-4 4-4h114q5 0 5 5v2H44z', BD) + p('M136 98V52h29v46z', BD) + p('M153 98V52h12v46z', BY) + p('M54 80V50q0-12 12-12h91q10 0 10 10v15H90q-6 0-6 6v11q0 4-4 4H58q-4 0-4-4z', BD) + p('M84 69q0-6 6-6h77v-5H88q-9 0-9 9v13q0 4-3 4h4q4 0 4-4z', BY)
    + k(167, 45, 6, 22, BY2, 2) + k(172, 41, 8, 30, NV, 4) + k(66, 84, 4, 9, BS, 1) + g('M68 92v8', NV, 1.6) + p('M60 100h15l3 4H57z', NV) + '<circle cx="66" cy="56" r="4.5" fill="' + BY2 + '"/><circle cx="66" cy="56" r="1.8" fill="' + NV + '"/>' + k(104, 45, 30, 6, MR, 1.5) + x;
  const panel = k(116, 20, 40, 18, NV, 3) + k(120, 24, 20, 10, '#A9D6C4', 1.5) + '<circle cx="147" cy="26.5" r="2" fill="#fff"/><circle cx="147" cy="32" r="2" fill="' + MR + '"/>';
  const J = {
    satu: meja + cones(148, 1, 36) + kepala(), auto: meja + cones(100, 1, 36) + kepala() + panel,
    pola: meja + cones(100, 1, 36) + kepala() + panel + '<path d="M18 104h120l-12 9H4z" fill="#A9BEEE" fill-opacity=".72"/>' + g('M34 110q26-9 52 0', NV, 1.6) + k(96, 101, 12, 5, MR, 1),
    obras: meja + g('M62 30h84', BS, 3) + g('M104 60V28', BS, 3) + cones(70, 4, 28) + p('M58 112V66q0-10 10-10h70q12 0 12 12v44z', BD) + p('M128 112V56h10q12 0 12 12v44z', BY) + p('M58 92h70v20H58z', BY2) + k(64, 96, 46, 12, BD, 2) + [72, 86, 100, 114].map(x => `<circle cx="${x}" cy="66" r="4.4" fill="${BS}"/><circle cx="${x}" cy="66" r="1.7" fill="${NV}"/>`).join('') + k(150, 70, 9, 28, NV, 4) + p('M44 84h24v5H44z', NV) + g('M50 70v14', BS, 3) + k(74, 77, 38, 6, MR, 1.5),
    overdeck: meja + g('M78 26h66', BS, 3) + g('M112 44V24', BS, 3) + cones(86, 3, 24) + p('M136 112V54h28v58z', BD) + p('M152 112V54h12v58z', BY) + p('M56 76V54q0-12 12-12h84q12 0 12 12v12H88v10q0 4-4 4H60q-4 0-4-4z', BD) + p('M88 66h76v-5H84v15q0 4-2 4h2q4 0 4-4z', BY) + k(48, 90, 90, 13, BD, 6) + k(48, 98, 90, 5, BY2, 2.5) + [62, 68, 74].map(x => g(`M${x} 80v9`, NV, 1.6)).join('') + k(57, 87, 22, 3, NV, 1) + k(164, 48, 8, 28, NV, 4) + k(100, 47, 30, 6, MR, 1.5),
    kancing: meja + cones(150, 1, 30) + p('M122 112V36q0-8 8-8h26q12 0 12 12v72z', BD) + p('M152 112V28h4q12 0 12 12v72z', BY) + p('M64 66V44q0-16 16-16h76v28H98q-4 0-4 4v6q0 5-5 5H69q-5 0-5-5z', BD) + p('M94 60q0-4 4-4h58v-5H92q-5 0-5 5v10q0 5-3 5h5q5 0 5-5z', BY) + k(52, 98, 72, 14, BY2, 3) + k(52, 98, 72, 5, BD, 2) + g('M79 72v20', NV, 1.8) + k(68, 91, 22, 6, NV, 1.5) + k(168, 42, 8, 30, NV, 4) + k(106, 34, 34, 7, MR, 1.5) + k(132, 66, 18, 24, NV, 2) + k(135, 69, 12, 8, '#A9D6C4', 1),
  };
  /* menurut awalan nomornya, karena nama jenis bisa dibetulkan dan jenis baru bisa ditambahkan dari halaman ini; yang tidak dikenal = mesin jarum satu */
  const bentuk = j => { const a = (S.data.jenis.find(x => x[0] === j) || ["", ""])[1]; return a === "OB" ? "obras" : a === "OV" ? "overdeck" : a === "BT" || a === "PK" ? "kancing" : a !== "HS" ? "satu" : /template|pola/i.test(j) ? "pola" : /auto|otomatis/i.test(j) ? "auto" : "satu"; };
  /* lebar = bidang melebar untuk kartu mesin di HP, supaya bagian atasnya tidak terpotong */
  return (j, lebar) => `<svg viewBox="${lebar ? '-46 0 292 150' : '0 0 200 150'}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect x="-60" width="320" height="150" fill="${G}"/>${J[bentuk(j)]}</svg>`;
})();

/* ---------- potongan kecil ---------- */
const btn = (t, a, v = "", k = "", x = "") => `<button type="button" class="mn-btn ${k}" data-mn="${a}" data-v="${e(v)}" ${x}>${t}</button>`;
const kirimBtn = (t, a, v = "", k = "", mati = false) => btn(S.sibuk === a ? "Menyimpan..." : t, a, v, k, S.sibuk || mati ? "disabled" : "");
const tek = (t, a, v, on) => `<button type="button" aria-pressed="${!!on}" data-mn="${a}" data-v="${e(v)}">${t}</button>`, taut = (t, a, v = "") => `<button type="button" class="mn-tt" data-mn="${a}" data-v="${e(v)}">${t}</button>`;
const unggahBtn = (t, ke, k = "") => `<label class="mn-btn ${k}${S.sibuk ? " mn-mati" : ""}">${ik("kamera", 17)}${t}<input type="file" accept="image/*" data-u="${e(ke)}"${S.sibuk ? " disabled" : ""}></label>`;
const url = (f, w) => LOKAL[f] || `https://drive.google.com/thumbnail?id=${encodeURIComponent(f)}&sz=w${w}`;
const img = (f, w, alt, jn, lbr) => GAGAL[f] ? GBR(jn, lbr) : `<img src="${e(url(f, w))}" alt="${e(alt)}" data-f="${e(f)}" data-j="${e(jn)}" data-l="${lbr ? 1 : ""}" loading="lazy" referrerpolicy="no-referrer">`;
const gbr = (m, w, lbr) => m.ft.length ? img(m.ft[0].f, w, "Foto " + m.no, m.jn, lbr) : GBR(m.jn, lbr);
const kecilAwal = t => t.charAt(0).toLowerCase() + t.slice(1), sebab = m => m.kd === "rusak" ? ["Rusak", tgTeks(m.ket)] : m.kd === "dicari" ? ["Tidak ditemukan", tgTeks(m.ket)] : [m.ty, ""];
const cekLok = l => { const a = di(l), b = a.filter(m => !m.ck).length; return !b ? "sudah dicek" : b === a.length ? "belum dicek" : b + " belum dicek"; };

/* ---------- pengecekan yang belum disimpan, per lokasi, hari itu saja ---------- */
function drafBaca() { try { const o = JSON.parse(localStorage.getItem("mn_cek") || "{}"); return o.tgl === S.data.hariIni && o.isi || {}; } catch (x) { return {}; } }
function drafTulis(lok, v) { const o = drafBaca(); if (v && (Object.keys(v.h).length || v.plus.length)) o[lok] = v; else delete o[lok]; try { localStorage.setItem("mn_cek", JSON.stringify({ tgl: S.data.hariIni, isi: o })); } catch (x) { /* private mode */ } }

/* ---------- ubin nomor, dengan atau tanpa gambar ---------- */
const ubin = m => { const on = S.pilih && S.pilih.includes(m.id); return `<button type="button" class="mn-u ${m.kd === "rusak" || m.kd === "dicari" ? "mn-rk" : m.kd === "keluar" ? "mn-dj" : m.ty ? "mn-ty" : ""}${S.foto ? " mn-uf" : ""}${S.foto && !m.ft.length ? " mn-cth" : ""}" ${S.pilih ? `aria-pressed="${on}"` : ""} data-mn="${S.pilih ? "pl" : "buka"}" data-v="${e(m.id)}">${S.foto ? gbr(m, 400) : ""}<b>${e(m.no)}</b><span>${m.kd === "rusak" ? "Rusak" : m.kd === "dicari" ? "Tidak ada" : m.kd === "keluar" ? e(m.ket) : m.ty ? "Perlu dicek" : e(m.tp || m.mr)}</span></button>`; };
const kel = (j, n, a) => `<div class="mn-kel${a.length < 5 ? " mn-kcl" : ""}" style="--n:${a.length}"><h3>${e(j)}<span>${n}</span></h3><div class="mn-ub">${a.map(ubin).join("")}</div></div>`;
const perJenis = a => `<div class="mn-kls">${JN.map(j => [j, a.filter(m => m.jn === j).sort(urut)]).filter(x => x[1].length).map(([j, b]) => kel(j || "Jenis belum diisi", b.length, b)).join("")}</div>`;

/* ---------- potongan layar ---------- */
const judul = () => `<div class="mn-jdl"><div><h1>Mesin</h1><p>${M().filter(ada).length} mesin di ${lokasi().length} lokasi</p></div>${atur() ? btn(ik("tambah", 16) + "Tambah", "tambah", "", "mn-ut") : ""}</div>`;
function perluDilihat() {
  const a = M().filter(perlu).sort(urut), n = 4; if (!a.length) return "";
  return `<div class="mn-kartu mn-pl"><div class="mn-g"><b>Perlu dilihat</b><span>${a.length} mesin</span></div><div>${a.slice(0, n).map(m => { const [t, k] = sebab(m); return `<button type="button" class="mn-r mn-awal" data-mn="buka" data-v="${e(m.id)}"><span class="mn-n">${e(m.no)}</span><span class="${m.kd === "aktif" ? "mn-kun" : "mn-red"}">${e(t)}<small>${e(m.lok)}${k ? ", " + e(kecilAwal(k)) : ""}</small></span>${ik("kanan")}</button>`; }).join("")}${a.length > n ? `<button type="button" class="mn-lagi" data-mn="skd" data-v="perlu">Lihat semua ${a.length} mesin</button>` : ""}</div></div>`;
}
const alat = () => `<div class="mn-alat"><div class="mn-cari">${ik("cari", 16)}<input id="mn-cari" type="search" aria-label="Cari mesin" placeholder="Cari nomor atau merek" autocomplete="off" spellcheck="false"></div><button type="button" class="mn-pil${S.jn || S.kd ? " mn-on" : ""}" data-mn="saring">${ik("saring", 16)}Saring</button></div>`;

/* ---------- daftar lokasi ---------- */
function susunan(l) {
  const a = di(l), kt = k => /[A-Z]{2}/.test(k) ? k : k.toLowerCase(), b = KEL.filter(x => UTAMA.includes(x)).map(x => [x.k, a.filter(m => x.j.includes(m.jn)).length]).filter(x => x[1]), sisa = a.length - b.reduce((s, x) => s + x[1], 0);
  return b.map(([k, n]) => `${n} ${e(kt(k))}`).concat(sisa ? [sisa + (b.length ? " lainnya" : " mesin")] : []).join(", ");
}
function barisLok(l, kini) {
  const a = di(l), r = a.filter(m => m.kd !== "aktif").length;
  return `<button type="button" class="mn-r" data-mn="lok" data-v="${e(l)}" ${lebar() ? `aria-pressed="${kini === l}"` : ""}><span class="mn-n">${e(l)}</span><span class="mn-p">${a.length}</span>${ik("kanan")}<span class="mn-k">${susunan(l)}</span><span class="mn-s ${r ? "mn-red" : ""}">${r ? r + (a.some(m => m.kd === "dicari") ? " bermasalah" : " rusak") : cekLok(l)}</span></button>`;
}
const daftarLok = kini => `<div class="mn-kartu">${kelompokLok().map(([j, a]) => [j, a.filter(l => di(l).length)]).filter(x => x[1].length).map(([j, a]) => `<div class="mn-gr"><div class="mn-g"><b>${j}</b><span>${a.reduce((s, l) => s + di(l).length, 0)} mesin</span></div>${a.map(l => barisLok(l, kini)).join("")}</div>`).join("")}</div>`;

/* ---------- satu lokasi, hasil cari ---------- */
const sakelar = () => `<div class="mn-tgl" role="group" aria-label="Tampilan daftar">${tek("Nomor", "rupa", "0", !S.foto)}${tek("Foto", "rupa", "1", S.foto)}</div>`;
function vLok(l) {
  const a = di(l), n = (S.pilih || []).length, t = cekLok(l), d = drafBaca()[l], semua = a.length && a.every(m => m.ck === S.data.hariIni);
  return `<div class="mn-kartu mn-lokk"><div class="mn-lks"><div><h2>${e(l)}</h2><p>${a.length} mesin, ${semua ? "semua dicek hari ini" : t}</p></div>${sakelar()}<div class="mn-aks">${S.pilih ? btn("Batal memilih", "batalpilih") : btn(d ? `Lanjutkan cek fisik (${Object.keys(d.h).length + d.plus.length})` : "Cek fisik", "cek", l, "mn-ut") + (atur() ? btn("Pilih beberapa", "mulaipilih") : "")}</div></div>${a.length ? perJenis(a) : '<div class="mn-ksg"><b>Tidak ada mesin di sini</b></div>'}${S.pilih ? `<div class="mn-plhb"><b>${n ? n + " dipilih" : "Ketuk mesinnya"}</b>${btn("Ubah data", "datapilih", "", "", n ? "" : "disabled")}${btn("Pindahkan", "pindahpilih", "", "mn-ut", n ? "" : "disabled")}</div>` : ""}</div>`;
}
const KD = { perlu: ["Perlu dilihat", perlu], rusak: ["Rusak atau tidak ditemukan", m => ada(m) && m.kd !== "aktif"], belum: ["Belum pernah dicek", m => ada(m) && !m.ck], foto: ["Belum ada foto", m => ada(m) && !m.ft.length], type: ["Type belum diisi", m => ada(m) && !m.tp], keluar: ["Sudah dikeluarkan", m => !ada(m)] };
const tanpaStrip = t => t.replace(/-/g, "");
function cocok(m) {
  if (!(S.kd ? KD[S.kd][1](m) : ada(m)) || S.jn && !KEL.find(x => x.k === S.jn).j.includes(m.jn)) return false;
  const q = S.cari.trim().toLowerCase().split(/\s+/), nomor = [m.no, ...m.lm], isi = [...nomor, ...nomor.map(tanpaStrip), m.mr, m.tp, m.jn, m.lok, m.ct, m.sr].join(" ").toLowerCase(); return q.every(x => isi.includes(x));
}
function hasil() {
  const a = M().filter(cocok), g = S.data.lokasi.map(x => x[0]).map(l => [l, a.filter(m => m.lok === l).sort(urut)]).filter(x => x[1].length);
  return `<div class="mn-kartu"><div class="mn-kj mn-hsl"><div><h2>${a.length} mesin</h2>${S.jn || S.kd ? `<p class="mn-lun">${[S.jn, S.kd && KD[S.kd][0]].filter(Boolean).map(e).join(", ")}</p>` : ""}</div>${sakelar()}${btn(S.jn || S.kd ? "Hapus saringan" : "Hapus pencarian", "bersih", "", "mn-kc")}</div>${g.map(([l, b]) => kel(l, b.length, b)).join("") || '<div class="mn-ksg"><b>Tidak ada yang cocok</b>Coba nomor atau merek lain.</div>'}</div>`;
}
const bawah = () => atur() ? `<div class="mn-bwh">${taut("Atur jenis mesin", "jenis")}${S.data.peringatan.length ? `<p><b>Perlu dibetulkan di Google Sheet:</b><br>${S.data.peringatan.map(e).join("<br>")}</p>` : ""}</div>` : "";
const menyaring = () => !!(S.cari.trim() || S.jn || S.kd), lokTerbuka = () => !lebar() && S.lok && !menyaring();
function isiLayar() {
  if (menyaring()) return hasil();
  if (lokTerbuka()) return vLok(S.lok);
  if (!M().length) return `<div class="mn-kartu mn-ksg"><b>Belum ada mesin yang tercatat</b>${atur() ? "Tambahkan satu per satu, atau isi sekaligus dari sheet inventaris." : "Daftarnya diisi admin."}</div>` + bawah();
  const kini = lokasi().includes(S.lok) ? S.lok : lokasi()[0] || "";
  return perluDilihat() + (lebar() ? `<div class="mn-dk mn-msn">${daftarLok(kini)}${vLok(kini)}</div>` : daftarLok("")) + bawah();
}

/* ---------- kartu melayang ---------- */
const md = (j, sub, isi, { kaki = "", k = "" } = {}) => `<div class="mn-ov" data-mn="luar"><div class="mn-md ${k}" role="dialog" aria-modal="true" aria-label="${e(j)}"><header><div><h2>${e(j)}</h2>${sub ? `<p>${sub}</p>` : ""}</div><div class="mn-kn"><button type="button" class="mn-ttp" aria-label="Tutup" data-mn="tutup">${ik("tutup")}</button></div></header><div class="mn-bd">${isi}</div>${S.f && S.f.psn ? `<div class="mn-psn" role="alert">${e(S.f.psn)}</div>` : ""}${kaki ? `<div class="mn-kaki">${kaki}</div>` : ""}</div></div>`;
const ctt = (t, ph = "") => `<label class="mn-fl"><span>${t}</span><textarea data-i="ct" maxlength="240" placeholder="${ph}">${e(S.f.ct)}</textarea></label>`;
const fotoForm = t => S.f.ft ? `<div class="mn-ftf"><img src="${S.f.ft}" alt="Foto yang dipilih"><span>Foto terpasang</span>${btn("Hapus", "ftfbuang", "", "mn-kc")}</div>` : `<div>${unggahBtn(t, "form", "mn-pnh")}</div>`;
const tDicek = m => { const sdh = m.ck === S.data.hariIni && m.kd !== "dicari" && !m.ty, r = m.kd === "rusak"; return kirimBtn(sdh ? "Sudah dicek hari ini" : r ? "Masih ada di sini" : `Dicek, ada di ${e(m.lok)}`, "dicek", m.id, r ? "" : "mn-ut", sdh); };
function kotakFoto(m) {
  const u = S.unggah && S.unggah.id === m.id ? S.unggah : null, n = m.ft.length, d = n && m.ft[0].d !== m.id ? cari1(m.ft[0].d) : null;
  if (u) return `<div class="mn-fto"><img src="${u.url}" alt="Foto yang baru diambil"><span class="mn-kt${u.galat ? " mn-red" : ""}">${u.galat ? "Belum tersimpan. " + e(u.galat) : "Menyimpan foto..."}</span>${u.galat ? `<div class="mn-ulg">${btn("Buang", "fotobuang")}${btn("Coba lagi", "fotoulang", "", "mn-ut")}</div>` : ""}</div>`;
  return `<div class="mn-fto${n ? "" : " mn-cth"}">${n ? `<button type="button" data-mn="foto" data-v="${e(m.id)}.0" aria-label="Buka foto ${e(m.no)}">${gbr(m, 1000)}</button>` : GBR(m.jn, 1)}<span class="mn-kt">${!n ? "Gambar contoh, belum difoto" : GAGAL[m.ft[0].f] ? "Fotonya belum bisa dimuat" : m.ft[0].d !== m.id ? `Foto ${d ? e(d.no) : "mesin lain"}, type yang sama` : n > 1 ? n + " foto" : "Foto " + tg(m.ft[0].t)}</span>${ada(m) ? unggahBtn(n && m.ft[0].d === m.id ? "Tambah" : "Foto", m.id) : ""}</div>`;
}
function mMesin() {
  const m = cari1(S.md[1]), [t, k] = sebab(m), klr = !ada(m), temu = (/^Ditemukan di (.+)$/.exec(m.ty) || [])[1];
  const dl = [["Jenis", m.jn || "Belum diisi"], ["Merek", m.mr || "Belum diisi"], ["Type", m.tp || "Belum diisi"], ["No. seri", m.sr || "Belum diisi"], ["Dibeli", m.bl ? tg(m.bl) : "Belum diisi"], ["Terakhir dicek", m.ck === "lama" ? "Sudah, tanpa tanggal" : m.ck ? tg(m.ck) : "Belum pernah"]]; if (m.lm.length) dl.push(["Nomor lama", m.lm.join(", ")]); if (m.ct) dl.push(["Catatan", m.ct]);
  return md(m.no, `${e(rupa(m))}, di ${e(m.lok)}`, `<div class="mn-mk2">${kotakFoto(m)}<div>${perlu(m) ? `<div class="mn-sts ${m.kd === "aktif" ? "mn-awas" : "mn-telat"}"><div><b>${e(t)}</b>${k ? `<br>${e(k)}` : ""}</div>${temu && atur() ? btn("Pindahkan ke sana", "pindahtemu", m.id) : ""}</div>` : klr ? `<div class="mn-sts mn-rcn"><b>Sudah dikeluarkan: ${e(m.ket.toLowerCase())}</b></div>` : ""}<div class="mn-dta"><h3>Data mesin</h3>${atur() && !klr ? btn(ik("pensil", 15) + "Ubah data", "data", m.id, "mn-kc") : ""}<dl class="mn-dl">${dl.map(([a, b]) => `<div><dt>${a}</dt><dd${/^Belum/.test(b) ? ' class="mn-lun"' : ""}>${e(b)}</dd></div>`).join("")}</dl></div></div></div>`
    + (klr && !atur() ? "" : `<div class="mn-aksi">${klr ? kirimBtn("Kembalikan ke daftar", "balik", m.id, "mn-ut") : (atur() ? btn("Pindah", "pindah", m.id) : "") + (m.kd === "rusak" ? tDicek(m) + btn("Sudah diperbaiki", "baik", m.id, "mn-ut") : btn("Lapor rusak", "rusak", m.id) + tDicek(m))}</div>`)
    + `<div class="mn-rw"><h3>Riwayat</h3><div id="mn-rw"></div>${klr || !atur() ? "" : taut("Keluarkan dari daftar", "keluar", m.id)}</div>`, { k: "mn-rnc" + (atur() ? "" : " mn-staf") });
}
function riwayatHtml(id) {
  const r = S.rw[id]; if (!r || r.memuat) return '<p class="mn-lun">Memuat riwayat...</p>'; if (r.galat) return `<p class="mn-lun">Riwayatnya belum bisa dimuat. ${taut("Coba lagi", "rwulang", id)}</p>`;
  return r.isi.map(x => `<div class="mn-rb"><span>${tg(x.w)}</span><div><p>${e(tgTeks(x.r || x.k))}${x.o && x.o !== "isiAwalMesin" ? ` <small>${e(x.o)}</small>` : ""}</p>${x.f && x.k === "Rusak" ? `<button type="button" class="mn-tb" data-mn="lihat" data-v="${e(id)}.${e(x.f)}" aria-label="Buka foto kejadian ini">${img(x.f, 200, "", "")}</button>` : ""}</div></div>`).join("") + (r.jumlah > r.isi.length ? `<p class="mn-lun">${r.jumlah - r.isi.length} catatan yang lebih lama ada di Google Sheet.</p>` : "") || '<p class="mn-lun">Belum ada catatan.</p>';
}
/* foto besar; foto sendiri bisa dipakai bersama mesin lain yang merek dan type-nya sama dan belum berfoto */
const kembar = m => m.tp ? M().filter(x => ada(x) && x !== m && x.mr === m.mr && x.tp === m.tp && !x.ft.length) : [];
const besar = (f, alt) => `<div class="mn-bsr">${GAGAL[f] ? "<p>Fotonya belum bisa dimuat. Coba buka lagi sebentar lagi.</p>" : `<img src="${e(url(f, 1600))}" alt="${e(alt)}" data-f="${e(f)}" data-b="1" referrerpolicy="no-referrer">`}</div>`;
function mFoto() {
  const m = cari1(S.md[1]), i = Math.min(+S.md[2], m.ft.length - 1), x = m.ft[i], bersama = x.d !== m.id, asal = bersama && cari1(x.d), kb = bersama || !ada(m) ? [] : kembar(m), v = `${m.id}.${i}`;
  const kaki = (atur() ? kirimBtn(i ? "Hapus" : "Hapus foto", "buangfoto", v) : "") + (i ? kirimBtn("Jadikan utama", "utama", v) : "") + (ada(m) ? unggahBtn(bersama ? "Foto sendiri" : i ? "Tambah" : "Tambah foto", m.id, "mn-ut") : "");
  return md(`Foto ${m.no}`, bersama ? `Diambil dari ${asal ? e(asal.no) : "mesin lain"}, type yang sama` : `${e(rupa(m))}, ${tg(x.t)}`, `${besar(x.f, "Foto " + m.no)}${m.ft.length > 1 ? `<div class="mn-tbs">${m.ft.map((z, j) => `<button type="button" class="mn-tb" aria-pressed="${j === i}" data-mn="foto" data-v="${e(m.id)}.${j}" aria-label="Foto ke-${j + 1}">${img(z.f, 200, "", m.jn)}</button>`).join("")}</div>` : ""}${kb.length ? `<div class="mn-pki"><div><b>Pakai juga untuk ${kb.length} mesin lain?</b>${e(rupa(m))} yang belum difoto</div>${kirimBtn("Pakai", "bersama", v)}</div>` : ""}`, { k: "mn-ftb", kaki });
}
const mLihat = () => { const m = cari1(S.md[1]), r = ((S.rw[m.id] || {}).isi || []).find(x => x.f === S.md[2]); return md(`Foto kerusakan ${m.no}`, r ? e(tg(r.w) + ", " + kecilAwal(r.r)) : "", besar(S.md[2], "Foto kerusakan"), { k: "mn-ftb" }); };
const nomor2 = a => `<div class="mn-nms">${a.map(n => `<b>${e(n)}</b>`).join("")}</div>`;
function mPindah() {
  const f = S.f, a = f.id.map(cari1), asal = [...new Set(a.map(m => m.lok))], satu = a.length === 1;
  const grup = kelompokLok().map(([k, b]) => `<span class="mn-lbl">${k === "Di subkon" ? "Subkon" : k}</span><div class="mn-plh mn-l2">${b.filter(l => !(asal.length === 1 && asal[0] === l)).map(l => tek(`${e(l)}<span>${di(l).length || ""}</span>`, "ke", l, f.ke === l)).join("")}${k === "Lokasi lain" ? tek("Lokasi baru...", "ke", "+", f.ke === "+") : ""}</div>`).join("");
  return md(satu ? `Pindahkan ${a[0].no}` : `Pindahkan ${a.length} mesin`, "Sekarang di " + e(asal.join(", ")), `${satu ? "" : nomor2(a.map(m => m.no))}${grup}${f.ke === "+" ? isian("lb", "Nama lokasi barunya", 'maxlength="40"') : ""}${ctt("Catatan (boleh kosong)")}`, { k: "mn-frm", kaki: kirimBtn(f.ke === "+" ? "Pindahkan ke lokasi baru" : f.ke ? `Pindahkan ke ${e(f.ke)}` : "Pilih lokasi tujuan", "simpanpindah", "", "mn-ut", !f.ke) });
}
const RUSAK = ["Mati total", "Jahitan loncat", "Benang sering putus", "Bocor oli", "Bunyi kasar", "Suku cadang hilang"];
const mRusak = () => { const m = cari1(S.f.id); return md(`${m.no} rusak`, `${e(rupa(m))}, di ${e(m.lok)}`, `<span class="mn-lbl">Apa yang rusak?</span><div class="mn-plh mn-l2">${RUSAK.map(r => tek(r, "rs", r, S.f.rs.includes(r))).join("")}</div>${ctt("Keterangan lain")}${fotoForm("Foto kerusakannya (boleh kosong)")}`, { k: "mn-frm", kaki: kirimBtn("Catat rusak", "simpanrusak", "", "mn-ut") }); };
const mBaik = () => { const m = cari1(S.f.id); return md(`${m.no} sudah diperbaiki`, e(tgTeks(m.ket)), ctt("Apa yang diperbaiki atau diganti? (boleh kosong)"), { k: "mn-frm", kaki: kirimBtn("Simpan, mesin aktif lagi", "simpanbaik", "", "mn-ut") }); };
const mKeluar = () => { const m = cari1(S.f.id); return md(`Keluarkan ${m.no}?`, e(rupa(m)), `<span class="mn-lbl">Alasannya</span><div class="mn-plh">${S.data.alasanKeluar.map(r => tek(e(r), "al", r, S.f.al === r)).join("")}</div><p class="mn-ktr">Tidak dihitung lagi di lokasi mana pun. Riwayatnya tetap ada, nomornya tidak dipakai ulang, dan bisa dikembalikan.</p>`, { k: "mn-frm", kaki: btn("Batal", "tutup") + kirimBtn("Keluarkan", "simpankeluar", "", "mn-ut", !S.f.al) }); };
const isian = (i, t, x = "") => `<label class="mn-fl"><span>${t}</span><input data-i="${i}" value="${e(S.f[i])}" autocomplete="off" ${x}></label>`, pilihan = (i, t, a) => `<label class="mn-fl"><span>${t}</span><select data-i="${i}">${a.map(x => `<option value="${e(x)}"${S.f[i] === x ? " selected" : ""}>${e(x || "Tidak diubah")}</option>`).join("")}</select></label>`;
const jenisNama = () => S.data.jenis.map(x => x[0]), pilihJenis = a => `<div>${pilihan("jn", "Jenis", a)}${taut("Jenis baru atau salah nama?", "jenis")}</div>`;
const merekAda = () => `<datalist id="mn-merek">${[...new Set(M().map(m => m.mr).filter(Boolean))].sort().map(x => `<option value="${e(x)}">`).join("")}</datalist>`;
function mData() {
  const f = S.f, satu = f.id.length === 1, a = f.id.map(cari1), b = beda(f).map(m => m.no), br = b.length ? nomorBaru(f.jn, b.length) : [], ph = satu ? "" : 'placeholder="tidak diubah"', J = jenisNama(); if (satu && !J.includes(f.jn)) J.unshift(f.jn);
  return md(satu ? `Ubah data ${a[0].no}` : `Ubah data ${a.length} mesin`, satu ? "Lokasi diubah lewat tombol Pindah" : "Yang dikosongkan tidak berubah", `${satu ? "" : nomor2(a.map(m => m.no))}${pilihJenis(satu ? J : ["", ...J])}${b.length ? `<div class="mn-gno"><p><b>${e(daftarNo(b))} memakai awalan ${e(b[0].split("-")[0])}, sedangkan ${e(f.jn)} memakai ${e(awalan(f.jn))}.</b> Nomornya mau bagaimana?</p><div class="mn-plh">${tek(`Ganti jadi ${e(daftarNo(br))}<span>tempelannya diganti</span>`, "gn", "ganti", f.gn === "ganti")}${tek(`Tetap ${e(daftarNo(b))}`, "gn", "tetap", f.gn === "tetap")}</div></div>` : ""}<div class="mn-dua">${isian("mr", "Merek", 'list="mn-merek" maxlength="40" ' + ph)}${isian("tp", "Type", 'maxlength="60" ' + ph)}</div>${satu ? isian("sr", "No. seri", 'maxlength="60" placeholder="lihat pelat di badan mesin"') : ""}${isian("bl", "Kapan dibeli", 'maxlength="30" ' + (satu ? 'placeholder="misalnya Nov 2026"' : ph))}${satu ? ctt("Catatan") : ""}${merekAda()}`, { k: "mn-frm", kaki: kirimBtn("Simpan", "simpandata", "", "mn-ut") });
}
function mTambah() {
  const f = S.f, n = nomorBaru(f.jn, f.n);
  return md("Tambah mesin", "Nomornya dilanjutkan otomatis", `${pilihJenis(jenisNama())}<div class="mn-dua">${isian("mr", "Merek", 'list="mn-merek" maxlength="40"')}${isian("tp", "Type (boleh kosong)", 'maxlength="60"')}</div>${pilihan("lok", "Lokasi", S.data.lokasi.map(x => x[0]))}<div><span class="mn-lbl mn-lj">Jumlah</span><div class="mn-stp"><button type="button" data-mn="jml" data-v="-1" aria-label="Kurangi">${ik("kurang")}</button><b>${f.n}</b><button type="button" data-mn="jml" data-v="1" aria-label="Tambah satu">${ik("tambah")}</button></div></div>${nomor2(n)}${fotoForm("Foto mesin (boleh nanti)")}${merekAda()}`, { k: "mn-frm", kaki: kirimBtn(f.n > 1 ? `Tambah ${f.n} mesin` : `Tambah ${e(n[0])}`, "simpantambah", "", "mn-ut") });
}
/* daftar jenis: tambah, betulkan nama, hapus yang belum dipakai (permintaan Femri 17 Des 2026) */
function mJenis() {
  const f = S.f, pakai = j => M().filter(m => m.jn === j).length, sama = /^[A-Z]{2,3}$/.test(f.jaw.trim().toUpperCase()) ? S.data.jenis.filter(x => x[1] === f.jaw.trim().toUpperCase()).map(x => x[0]) : [];
  const baris = S.data.jenis.map(([j, a]) => { const n = pakai(j); return f.ubah === j ? `<div class="mn-jr mn-buka">${isian("jke", "Nama yang benar", 'maxlength="30"')}<div class="mn-jb">${btn("Batal", "jenisubah", "")}${kirimBtn("Simpan", "jenissimpan", j, "mn-ut")}</div><p class="mn-ktr">${n ? `${n} mesin berjenis ini ikut berubah. Nomornya tetap.` : "Belum dipakai mesin mana pun."}</p></div>` : `<div class="mn-jr"><div><b>${e(j)}</b><span>Awalan ${e(a)}, ${n ? n + " mesin" : "belum dipakai"}</span></div>${n ? "" : kirimBtn("Hapus", "jenishapus", j, "mn-kc")}${btn("Ubah nama", "jenisubah", j, "mn-kc", S.sibuk ? "disabled" : "")}</div>`; }).join("");
  return md("Jenis mesin", `${S.data.jenis.length} jenis`, `${baris}<div class="mn-jn"><h3>Jenis baru</h3><div class="mn-dua">${isian("jnm", "Nama jenis", 'maxlength="30" placeholder="misalnya Kansai"')}${isian("jaw", "Awalan nomor", 'maxlength="3" autocapitalize="characters" placeholder="misalnya KS"')}</div><p class="mn-ktr" id="mn-jsama">${awalanSama(sama)}</p>${kirimBtn("Tambah jenis", "jenistambah", "", "mn-ut")}</div>`, { k: "mn-jns" });
}
const awalanSama = a => a.length ? `Awalan ini juga dipakai ${e(a.join(", "))}, jadi nomornya satu urutan.` : "Dua atau tiga huruf, jadi bagian depan nomor mesinnya.";
function mCek() {
  const f = S.f, a = di(f.lok).sort(urut), s3 = m => `<div class="mn-s3" role="group" aria-label="${e(m.no)}">${[["ada", "Ada", ""], ["rusak", "Rusak", "mn-m"], ["hilang", "Tidak ada", "mn-m"]].map(([v, t, k]) => `<button type="button" class="${k}" aria-pressed="${f.h[m.id] === v}" data-mn="ck" data-v="${e(m.id)}.${v}">${t}</button>`).join("")}</div>`;
  const ket = m => m.kd === "rusak" ? '<span class="mn-red">Tercatat rusak</span>' : m.kd === "dicari" ? '<span class="mn-red">Terakhir tidak ditemukan</span>' : `<span>${e(m.mr)} <i>${e(m.tp)}</i></span>`, tanda = a.filter(m => f.h[m.id]).length, n = tanda + f.plus.length;
  const isi = JN.map(j => [j, a.filter(m => m.jn === j)]).filter(x => x[1].length).map(([j, b]) => `<h3>${e(j || "Jenis belum diisi")}</h3>${b.map(m => `<div class="mn-cb"><div><b>${e(m.no)}</b>${ket(m)}</div>${s3(m)}</div>`).join("")}`).join("");
  const plus = f.plus.length ? `<h3>Ternyata ada di sini</h3>${f.plus.map(cari1).filter(Boolean).map(m => `<div class="mn-cb mn-pd"><div><b>${e(m.no)}</b><span>Tercatat di ${e(m.lok)}, ${atur() ? "akan dipindah ke " + e(f.lok) : "akan ditandai supaya admin memindahkannya"}</span></div>${btn("Hapus", "cbuang", m.id, "mn-kc")}</div>`).join("")}` : "";
  return md(`Cek fisik ${f.lok}`, `${tanda} dari ${a.length} sudah ditandai`, `${isi}${plus}<div class="mn-pls"><label for="mn-cplus">Ada mesin lain di sini yang tidak ada di daftar?</label><input id="mn-cplus" data-i="pn" value="${e(f.pn)}" placeholder="Contoh: HS-51" autocomplete="off" autocapitalize="characters">${btn("Tambahkan", "cplus")}</div>`, { k: "mn-ckf", kaki: kirimBtn(n ? `Simpan ${n} mesin` : "Tandai mesinnya dulu", "simpancek", "", "mn-ut", !n) });
}
const mSaring = () => md("Saring", "Daftar langsung berubah", `<span class="mn-lbl">Kondisi</span><div class="mn-plh">${tek(`Semua<span>${M().filter(ada).length}</span>`, "skd", "", !S.kd)}${Object.entries(KD).map(([v, [t, uji]]) => tek(`${t}<span>${M().filter(uji).length}</span>`, "skd", v, S.kd === v)).join("")}</div><span class="mn-lbl mn-jrk">Jenis</span><div class="mn-plh mn-l2">${["", ...KEL.filter(x => M().some(m => ada(m) && x.j.includes(m.jn))).map(x => x.k)].map(j => tek(e(j || "Semua jenis"), "sjn", j, S.jn === j)).join("")}</div>`, { k: "mn-frm", kaki: btn(`Lihat ${M().filter(cocok).length} mesin`, "tutup", "", "mn-ut") });

/* ---------- rakit ---------- */
const MD = { mesin: mMesin, foto: mFoto, lihat: mLihat, pindah: mPindah, rusak: mRusak, baik: mBaik, keluar: mKeluar, data: mData, tambah: mTambah, jenis: mJenis, cek: mCek, saring: mSaring };
/** Menulis isi hanya kalau memang berubah: foto tidak dimuat ulang dan isian yang sedang diketik tidak tergusur oleh gambar ulang. */
function mnPasang(el, html) { if (el && el.__mn !== html) { el.innerHTML = html; el.__mn = html; } }
function mnGambarLayar() {
  const w = mnEl_("mn-app");
  if (!S.data) { mnPasang(w, S.galat ? `<div class="mn-kartu mn-ksg"><b>Daftar mesin belum bisa dimuat</b>${e(S.galat)}<div>${btn("Coba lagi", "muat", "", "mn-ut")}</div></div>` : '<div class="mn-kartu mn-ksg" role="status">Memuat daftar mesin...</div>'); return; }
  mnPasang(w, (lokTerbuka() ? `<button type="button" class="mn-bal" data-mn="kembali">${ik("kiri")}Semua lokasi</button>` : judul() + alat()) + '<div id="mn-isi"></div>');
  const c = mnEl_("mn-cari"); if (c && c.value !== S.cari) c.value = S.cari; mnPasang(mnEl_("mn-isi"), isiLayar());
}
function mnGambarKartu() {
  const w = mnEl_("mn-lapis"), kunci = S.md ? S.md[0] + "|" + (S.md[1] || "") : "", sama = w.dataset.k === kunci, g = w.querySelector(".mn-bd"), y = sama && g ? g.scrollTop : 0;
  mnPasang(w, S.md && S.data ? MD[S.md[0]]() : ""); w.dataset.k = kunci; const b = w.querySelector(".mn-bd"); if (b && sama && b.scrollTop !== y) b.scrollTop = y;
  if (S.md && S.md[0] === "mesin") { if (!S.rw[S.md[1]]) muatRiwayat(S.md[1]); mnPasang(mnEl_("mn-rw"), riwayatHtml(S.md[1])); }
  if (!!S.md !== terkunci) { terkunci = !!S.md; document.body.style.overflow = terkunci ? "hidden" : ""; }
  if (S.md && !sama) w.querySelector(".mn-ttp").focus({ preventScroll: true });
}
function mnGambar() {
  mnGambarLayar(); mnGambarKartu();
  // satu entri riwayat peramban selama ada yang terbuka: tombol Kembali di HP menutup kartu atau lokasinya, bukan meninggalkan halaman
  if (!jejak && (S.md || lokTerbuka())) try { history.pushState({ mnMesin: 1 }, ""); jejak = true; } catch (x) { /* Kembali meninggalkan halaman */ }
}
function pesan(t, permintaan) {
  clearTimeout(jam); mnEl_("mn-pesan").innerHTML = t ? `<span>${e(t)}</span>` + (permintaan ? `<button type="button" data-mn="urung" data-v="${e(permintaan)}">Urungkan</button>` : "") : "";
  if (t) jam = setTimeout(() => pesan(""), permintaan ? 9000 : 6000);
}

/* ---------- server ---------- */
function muat(diam) {
  const s = S, n = s.urut; if (!diam) { s.galat = ""; mnGambar(); }
  mnKirim_("getMesin").then(d => { if (s !== S || S.urut !== n || diam && (S.md || S.sibuk)) return; const awal = !S.data; terima(d); mnGambar(); if (awal && typeof rjdMasuk_ === "function") rjdMasuk_([...document.querySelectorAll("#mn-app > :not(#mn-isi), #mn-isi > *")], { akar: "blok" }); },
    g => { if (s !== S || diam) return; S.galat = g.message; mnGambar(); });
}
function muatRiwayat(id) {
  const s = S, n = s.urut; s.rw[id] = { memuat: true };
  mnKirim_("getRiwayatMesin", { id }).then(d => ({ isi: d.riwayat || [], jumlah: d.jumlah || 0 }), () => ({ galat: true })).then(r => { if (s !== S || S.urut !== n) return; S.rw[id] = r; if (S.md && S.md[0] === "mesin" && S.md[1] === id) mnPasang(mnEl_("mn-rw"), riwayatHtml(id)); });
}
/** Satu pintu semua tulisan. tanda = nama aksi di tombolnya; usai(d) berjalan sesudah daftar terbaru dari server terpasang. */
function mnKirimAksi(rute, tanda, muatan, usai, gagal) {
  if (S.sibuk) return; const s = S, nama = "mesin-" + muatan.aksi, kunci = rjdKunciIsian_(nama, muatan); S.sibuk = tanda; if (S.f) S.f.psn = ""; pesan(""); mnGambar();
  mnKirim_(rute, Object.assign({ idPermintaan: kunci }, muatan)).then(d => { rjdKunciLepas_(nama); if (s !== S) return; S.sibuk = ""; terima(d); usai(d); mnGambar(); },
    g => { if (!g.jaringan) rjdKunciLepas_(nama); if (s !== S) return; S.sibuk = ""; const t = g.jaringan ? g.message + " Tekan lagi; tidak akan tercatat dua kali." : g.message; if (gagal) gagal(t); else if (S.f) S.f.psn = t; else pesan(t); mnGambar(); });
}
const form = (j, f) => { pesan(""); S.f = Object.assign({ ct: "", psn: "", ft: "", dari: S.md, fLama: S.f }, f); S.md = [j]; }, usai = (t, permintaan) => { S.md = S.f ? S.f.dari : S.md; S.f = null; pesan(t, permintaan); };
const tutup = () => { if (S.sibuk && S.f) return false; if (S.f) { const f = S.f; S.md = f.dari; S.f = f.fLama; } else S.md = S.md && (S.md[0] === "foto" || S.md[0] === "lihat") ? ["mesin", S.md[1]] : null; };
/* langsung, tidak meluncur: template Blogger-nya html { scroll-behavior: smooth } */
const gulirKe = y => setTimeout(() => scrollTo({ top: y, behavior: "instant" }), 0);
/* ketuk di luar dan Esc hanya menutup kartu yang tidak sedang diisi; pengecekan fisik boleh, karena drafnya disimpan */
const lepas = () => !S.f || S.md[0] === "cek" || S.md[0] === "jenis" && !(S.f.ubah || S.f.jnm || S.f.jaw);
const pisah = v => { const i = v.lastIndexOf("."); return [v.slice(0, i), v.slice(i + 1)]; }, berkas = d => ({ base64: d, mimeType: "image/jpeg" });

/** Foto dikecilkan di perangkat sebelum dikirim, seperti bukti di Kas. */
async function kecilkan(b) {
  const g = new Image(); g.src = await new Promise((ya, gagal) => { const r = new FileReader(); r.onload = () => ya(r.result); r.onerror = gagal; r.readAsDataURL(b); }); await g.decode();
  const s = Math.min(1, 1280 / Math.max(g.naturalWidth, g.naturalHeight)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(g.naturalWidth * s)); c.height = Math.max(1, Math.round(g.naturalHeight * s)); c.getContext("2d").drawImage(g, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", .78);
}
function kirimFoto() {
  const u = S.unggah, lama = cari1(u.id).ft.map(x => x.f); u.galat = "";
  // jawabannya bisa tiba sesudah orangnya pindah ke kartu lain: layarnya tidak ikut ditarik
  mnKirimAksi("catatMesin", "fototambah", { aksi: "fotoTambah", id: u.id, foto: berkas(u.url) }, d => {
    S.unggah = null; const m = cari1(u.id), i = m ? m.ft.findIndex(x => !lama.includes(x.f)) : -1; if (i !== -1) LOKAL[m.ft[i].f] = u.url; if (S.md && S.md[0] === "mesin" && S.md[1] === u.id && i !== -1) S.md = ["foto", u.id, i]; if (m) pesan(`Foto ${m.no} tersimpan.`, d.permintaan);
  }, t => { if (S.unggah) S.unggah.galat = t; });
}
async function pasangFoto(b, ke) {
  const s = S; let d = ""; try { d = await kecilkan(b); } catch (x) { /* bukan gambar, atau bentuk yang tidak dikenal peramban ini */ } if (s !== S) return;
  if (!d) { if (S.f) S.f.psn = "Berkas itu bukan foto yang bisa dibuka."; else pesan("Berkas itu bukan foto yang bisa dibuka."); mnGambar(); return; }
  if (ke === "form") { if (S.f) { S.f.ft = d; S.f.psn = ""; } mnGambar(); return; }
  if (S.sibuk) { pesan("Tunggu sebentar, yang tadi masih disimpan."); return; } S.unggah = { id: ke, url: d, galat: "" }; S.md = ["mesin", ke]; kirimFoto();
}

/* ---------- tombol: yang mengembalikan false tidak menggambar ulang ---------- */
const AK = {
  muat: () => { muat(); return false; }, lok: v => { S.y = scrollY; S.lok = v; S.pilih = null; if (!lebar()) gulirKe(0); }, kembali: () => { const y = S.y; S.lok = ""; S.pilih = null; gulirKe(y); }, rupa: v => { S.foto = v === "1"; },
  buka: v => { pesan(""); S.md = ["mesin", v]; }, tutup: () => tutup(), luar: (v, t, ev) => ev.target !== t || turun !== t || !lepas() ? false : tutup(), rwulang: v => { delete S.rw[v]; },
  saring: () => { S.md = ["saring"]; }, sjn: v => { S.jn = v; S.pilih = null; }, skd: v => { S.kd = v; S.pilih = null; }, bersih: () => { S.cari = S.jn = S.kd = ""; S.pilih = null; },
  mulaipilih: () => { if (lebar() && !lokasi().includes(S.lok)) S.lok = lokasi()[0]; S.pilih = []; }, batalpilih: () => { S.pilih = null; }, pl: v => { S.pilih = S.pilih.includes(v) ? S.pilih.filter(x => x !== v) : [...S.pilih, v]; },
  pindahpilih: () => form("pindah", { id: S.pilih.slice(), ke: "", lb: "" }), pindah: v => form("pindah", { id: [v], ke: "", lb: "" }), pindahtemu: v => form("pindah", { id: [v], ke: /^Ditemukan di (.+)$/.exec(cari1(v).ty)[1], lb: "" }), ke: v => { S.f.ke = v; },
  simpanpindah: () => {
    const f = S.f, ke = f.ke === "+" ? f.lb.trim() : f.ke; if (!ke) { f.psn = "Nama lokasi barunya belum diisi."; return; }
    mnKirimAksi("aturMesin", "simpanpindah", { aksi: "pindah", id: f.id, ke, catatan: f.ct.trim() }, d => { S.pilih = null; usai(`${f.id.length > 1 ? f.id.length + " mesin" : cari1(f.id[0]).no} dipindah ke ${d.ke || ke}.`, d.permintaan); }); return false;
  },
  rusak: v => form("rusak", { id: v, rs: [] }), rs: v => { const r = S.f.rs; S.f.rs = r.includes(v) ? r.filter(x => x !== v) : [...r, v]; },
  simpanrusak: () => { const f = S.f, isi = { aksi: "rusak", id: f.id, rusak: f.rs, keterangan: f.ct.trim() }; if (!f.rs.length && !isi.keterangan) { f.psn = "Pilih atau tulis dulu apa yang rusak."; return; } if (f.ft) isi.foto = berkas(f.ft); mnKirimAksi("catatMesin", "simpanrusak", isi, d => usai(cari1(f.id).no + " dicatat rusak.", d.permintaan)); return false; },
  baik: v => form("baik", { id: v }), simpanbaik: () => { const f = S.f; mnKirimAksi("catatMesin", "simpanbaik", { aksi: "baik", id: f.id, catatan: f.ct.trim() }, d => usai(cari1(f.id).no + " aktif lagi.", d.permintaan)); return false; },
  dicek: v => { mnKirimAksi("catatMesin", "dicek", { aksi: "dicek", id: v }, d => pesan(cari1(v).no + " sudah dicek.", d.permintaan)); return false; },
  keluar: v => form("keluar", { id: v, al: "" }), al: v => { S.f.al = v; }, simpankeluar: () => { const f = S.f; mnKirimAksi("aturMesin", "simpankeluar", { aksi: "keluar", id: f.id, alasan: f.al }, d => usai(cari1(f.id).no + " dikeluarkan dari daftar.", d.permintaan)); return false; },
  balik: v => { mnKirimAksi("aturMesin", "balik", { aksi: "balik", id: v }, d => { const m = cari1(v); pesan(`${m.no} kembali di ${m.lok}.`, d.permintaan); }); return false; },
  data: v => { const m = cari1(v); form("data", { id: [v], jn: m.jn, mr: m.mr, tp: m.tp, sr: m.sr, bl: m.bl, ct: m.ct, gn: "" }); }, datapilih: () => form("data", { id: S.pilih.map(cari1).sort(urut).map(m => m.id), jn: "", mr: "", tp: "", bl: "", gn: "" }), gn: v => { S.f.gn = v; },
  simpandata: () => {
    const f = S.f, satu = f.id.length === 1, m = cari1(f.id[0]), b = beda(f), isi = {}, rapi = t => t.replace(/\s+/g, " ").trim();
    (satu ? ["jn", "mr", "tp", "sr", "bl", "ct"] : ["jn", "mr", "tp", "bl"]).forEach(k => { const v = k === "mr" ? rapi(f[k]).toUpperCase() : rapi(f[k]); if (satu ? v !== m[k] : v) isi[k] = v; });
    if (satu && isi.mr === "") { f.psn = "Merek belum diisi."; return; } if (b.length && isi.jn && !f.gn) { f.psn = "Pilih dulu: nomornya diganti atau tetap."; return; } if (!Object.keys(isi).length) { f.psn = "Belum ada yang diubah."; return; }
    const ganti = b.length && isi.jn && f.gn === "ganti", lama = m.no;
    mnKirimAksi("aturMesin", "simpandata", Object.assign({ aksi: "data", id: f.id, isi }, isi.jn && b.length ? { nomor: f.gn } : {}, ganti ? { nomorBaru: nomorBaru(f.jn, b.length) } : {}), d => {
      S.pilih = null; const kini = cari1(f.id[0]).no, br = d.nomor || []; usai(satu ? (kini !== lama ? `${lama} sekarang ${kini}.` : `Data ${kini} tersimpan.`) : `Data ${f.id.length} mesin tersimpan${br.length ? ", nomornya jadi " + daftarNo(br) : ""}.`, d.permintaan);
    }); return false;
  },
  tambah: () => { if (!S.data.jenis.length) { pesan("Belum ada jenis mesin. Tambahkan dulu lewat Atur jenis mesin."); return; } const n = j => M().filter(m => m.jn === j).length; form("tambah", { jn: jenisNama().slice().sort((a, b) => n(b) - n(a))[0], mr: "", tp: "", lok: S.lok || lokasi()[0] || (S.data.lokasi[0] || [""])[0], n: 1 }); }, jml: v => { S.f.n = Math.min(30, Math.max(1, S.f.n + +v)); }, ftfbuang: () => { S.f.ft = ""; },
  simpantambah: () => {
    const f = S.f, no = nomorBaru(f.jn, f.n); if (!f.mr.trim()) { f.psn = "Merek belum diisi."; return; } const isi = { aksi: "tambah", jenis: f.jn, merek: f.mr.trim(), type: f.tp.trim(), lokasi: f.lok, jumlah: f.n, nomorBaru: no }; if (f.ft) isi.foto = berkas(f.ft);
    mnKirimAksi("aturMesin", "simpantambah", isi, d => { const m = M().find(x => x.no === no[0]); if (f.ft && m && m.ft[0]) LOKAL[m.ft[0].f] = f.ft; S.cari = S.jn = S.kd = ""; S.lok = f.lok; usai(`${daftarNo(no)} ditambahkan di ${f.lok}.`, d.permintaan); }); return false;
  },
  jenis: () => form("jenis", { ubah: "", jke: "", jnm: "", jaw: "" }), jenisubah: v => { S.f.ubah = v; S.f.jke = v; S.f.psn = ""; if (v) setTimeout(() => { const x = $('#mn-lapis [data-i="jke"]'); if (x) { x.focus(); x.select(); } }, 0); },
  jenissimpan: v => {
    const f = S.f, ke = f.jke.replace(/\s+/g, " ").trim(); if (ke.length < 2) { f.psn = "Nama jenisnya belum diisi."; return; } if (ke === v) { f.ubah = ""; return; }
    mnKirimAksi("aturMesin", "jenissimpan", { aksi: "jenisNama", dari: v, ke }, d => { const n = d.jenisKini || ke; f.ubah = ""; if (f.fLama && f.fLama.jn === v) f.fLama.jn = n; pesan(`${v} sekarang ${n}.`); }); return false;
  },
  jenistambah: () => {
    const f = S.f, n = f.jnm.replace(/\s+/g, " ").trim(), a = f.jaw.trim().toUpperCase(); if (n.length < 2) { f.psn = "Nama jenisnya belum diisi."; return; } if (!/^[A-Z]{2,3}$/.test(a)) { f.psn = "Awalan nomornya dua atau tiga huruf, misalnya KS."; return; }
    mnKirimAksi("aturMesin", "jenistambah", { aksi: "jenisTambah", nama: n, awalan: a }, d => { const k = d.jenisKini || n; f.jnm = f.jaw = ""; if (f.fLama) { f.fLama.jn = k; f.fLama.gn = ""; S.md = f.dari; S.f = f.fLama; } pesan(`Jenis ${k} ditambahkan.`); }); return false;
  },
  jenishapus: v => { mnKirimAksi("aturMesin", "jenishapus", { aksi: "jenisHapus", nama: v }, () => { if (S.f.fLama && S.f.fLama.jn === v) S.f.fLama.jn = S.f.fLama.id ? "" : jenisNama()[0]; pesan(`Jenis ${v} dihapus.`); }); return false; },
  foto: v => { const [n, i] = pisah(v); S.md = ["foto", n, i]; }, lihat: v => { const [n, f] = pisah(v); S.md = ["lihat", n, f]; }, fotoulang: () => { kirimFoto(); return false; }, fotobuang: () => { S.unggah = null; },
  bersama: v => { const [n, i] = pisah(v), m = cari1(n), k = kembar(m).length; mnKirimAksi("catatMesin", "bersama", { aksi: "fotoBersama", id: n, file: m.ft[+i].f }, d => pesan(`Foto ${m.no} dipakai juga untuk ${d.jumlah || k} mesin lain.`, d.permintaan)); return false; },
  utama: v => { const [n, i] = pisah(v), m = cari1(n); mnKirimAksi("catatMesin", "utama", { aksi: "fotoUtama", id: n, file: m.ft[+i].f }, d => { if (S.md) S.md = ["foto", n, 0]; pesan(`Foto utama ${m.no} diganti.`, d.permintaan); }); return false; },
  buangfoto: v => { const [n, i] = pisah(v), m = cari1(n); mnKirimAksi("catatMesin", "buangfoto", { aksi: "fotoHapus", id: n, file: m.ft[+i].f }, d => { if (S.md) S.md = cari1(n).ft.length ? ["foto", n, 0] : ["mesin", n]; pesan("Foto dihapus.", d.permintaan); }); return false; },
  cek: v => { const d = drafBaca()[v] || { h: {}, plus: [] }, h = {}; di(v).forEach(m => { if (d.h[m.id]) h[m.id] = d.h[m.id]; }); form("cek", { lok: v, h, plus: d.plus.filter(id => cari1(id) && ada(cari1(id)) && cari1(id).lok !== v), pn: "" }); },
  ck: v => { const [n, h] = pisah(v), f = S.f; if (f.h[n] === h) delete f.h[n]; else f.h[n] = h; drafTulis(f.lok, { h: f.h, plus: f.plus }); }, cbuang: v => { const f = S.f; f.plus = f.plus.filter(x => x !== v); drafTulis(f.lok, { h: f.h, plus: f.plus }); },
  cplus: () => {
    const f = S.f, z = /^\s*([A-Z]{2,3})[\s-]*(\d{1,3})\s*$/.exec(f.pn.toUpperCase()), no = z ? `${z[1]}-${z[2].padStart(2, "0")}` : f.pn.trim().toUpperCase(), m = M().find(x => x.no === no) || M().find(x => no && x.lm.includes(no));
    if (!m) { f.psn = no ? `${no} tidak ada di daftar.${atur() ? " Kalau mesinnya baru, pakai tombol Tambah." : " Beri tahu admin kalau mesinnya baru."}` : "Tulis dulu nomor mesinnya."; return; } if (!ada(m)) { f.psn = `${m.no} sudah dikeluarkan dari daftar (${m.ket.toLowerCase()}).`; return; }
    if (m.lok === f.lok || f.plus.includes(m.id)) { f.psn = `${m.no} sudah ada di daftar ini.`; return; } f.plus.push(m.id); f.pn = ""; drafTulis(f.lok, { h: f.h, plus: f.plus });
  },
  simpancek: () => {
    const f = S.f, hasilCek = {}; di(f.lok).forEach(m => { if (f.h[m.id]) hasilCek[m.id] = f.h[m.id]; }); const n = Object.keys(hasilCek).length + f.plus.length, hit = h => Object.values(hasilCek).filter(x => x === h).length;
    mnKirimAksi("catatMesin", "simpancek", { aksi: "cek", lokasi: f.lok, hasil: hasilCek, plus: f.plus }, d => {
      drafTulis(f.lok, null); const lewat = d.dilewati || [], r = hit("rusak"), h = hit("hilang"), kt = [`${n - lewat.length} mesin dicek di ${f.lok}`]; if (r) kt.push(r + " rusak"); if (h) kt.push(h + " tidak ada"); if (d.pindah) kt.push(d.pindah + " dipindah ke sini"); if (d.ditandai) kt.push(d.ditandai + " ditandai untuk admin");
      usai(kt.join(", ") + "." + (lewat.length ? ` ${lewat.join(", ")} dilewati karena sudah dipindah orang lain.` : ""), d.permintaan);
    }); return false;
  },
  urung: v => { mnKirimAksi("catatMesin", "urung", { aksi: "urung", permintaan: v }, () => { S.md = S.f ? S.md : S.md && S.md[0] === "foto" ? ["mesin", S.md[1]] : S.md; pesan("Sudah dikembalikan seperti semula."); }, t => pesan(t)); return false; }
};

/* ---------- pendengar ---------- */
const diSini = t => !!(t && t.closest && t.closest(".mn-app"));
document.addEventListener("pointerdown", ev => { turun = ev.target; }, true);
document.addEventListener("click", ev => {
  if (!diSini(ev.target) || ev.target.closest("label.mn-btn")) return; const t = ev.target.closest("[data-mn]"); if (!t || t.disabled) return;
  if (S.f && t.dataset.mn !== "luar") S.f.psn = ""; if (!AK[t.dataset.mn] || AK[t.dataset.mn](t.dataset.v, t, ev) === false) return;
  const sel = `${S.md ? "#mn-lapis" : "#mn-app"} [data-mn="${t.dataset.mn}"][data-v="${CSS.escape(t.dataset.v || "")}"]`, kartu = S.md && S.md.join(); mnGambar(); if (!document.contains(t) && kartu === (S.md && S.md.join()) && t.dataset.mn !== "jenisubah") { const z = $(sel); if (z) z.focus({ preventScroll: true }); }
});
document.addEventListener("input", ev => {
  const t = ev.target; if (!diSini(t)) return;
  if (t.dataset.i && S.f) { S.f[t.dataset.i] = t.value; if (t.dataset.i === "jaw") { const a = t.value.trim().toUpperCase(); mnPasang(mnEl_("mn-jsama"), awalanSama(/^[A-Z]{2,3}$/.test(a) ? S.data.jenis.filter(x => x[1] === a).map(x => x[0]) : [])); } return; }
  if (t.id !== "mn-cari") return; S.cari = t.value; S.pilih = null; mnPasang(mnEl_("mn-isi"), isiLayar());   // kotaknya sendiri tidak digambar ulang: papan ketik HP tetap terbuka
});
document.addEventListener("change", ev => {
  const t = ev.target; if (!diSini(t)) return; if (t.type === "file") { const b = t.files[0], ke = t.dataset.u; if (b) pasangFoto(b, ke); t.value = ""; return; }
  if (t.tagName === "SELECT" && S.f) { S.f[t.dataset.i] = t.value; S.f.psn = ""; if (t.dataset.i === "jn") S.f.gn = ""; mnGambar(); }
});
document.addEventListener("keydown", ev => {
  if (ev.key === "Escape" && S.md && !(window.RJD_CARI && window.RJD_CARI.buka)) { if (lepas() && tutup() !== false) mnGambar(); return; }
  if (ev.key !== "Enter" || ev.isComposing || !S.f || !diSini(ev.target) || ev.target.tagName !== "INPUT") return; const b = { pn: "cplus", jke: "jenissimpan", jnm: "jenistambah", jaw: "jenistambah" }[ev.target.dataset.i], x = b && $(`#mn-lapis [data-mn="${b}"]`);
  if (x) { ev.preventDefault(); x.click(); if (b === "cplus") { const z = mnEl_("mn-cplus"); if (z) z.focus(); } }
});
// foto yang gagal dimuat diganti gambar contoh, bukan ikon gambar rusak
document.addEventListener("error", ev => {
  const t = ev.target; if (!t || t.tagName !== "IMG" || !t.dataset.f || !diSini(t) || LOKAL[t.dataset.f]) return; GAGAL[t.dataset.f] = 1; const k = t.closest(".mn-fto"); if (k) k.querySelector(".mn-kt").textContent = "Fotonya belum bisa dimuat";
  if (t.dataset.b) t.outerHTML = "<p>Fotonya belum bisa dimuat. Coba buka lagi sebentar lagi.</p>"; else t.outerHTML = GBR(t.dataset.j, t.dataset.l);
}, true);
addEventListener("popstate", () => { if (!jejak) return; jejak = false; if (S.md) { tutup(); mnGambar(); } else if (lokTerbuka()) { AK.kembali(); mnGambar(); } else history.back(); });
let lb = lebar(); addEventListener("resize", () => { if (lebar() !== lb) { lb = lebar(); if (S.data) mnGambar(); } });
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.data && MN_ID_TOKEN && Date.now() - S.waktu > 180000 && !S.md && !S.pilih && !S.sibuk) muat(true); });
const layarHp = window.visualViewport, ukur = () => { const w = mnEl_("mn-lapis"); if (w) { w.style.setProperty("--mn-t", Math.round(layarHp.height) + "px"); w.style.setProperty("--mn-y", Math.round(layarHp.offsetTop) + "px"); } }; if (layarHp) { layarHp.addEventListener("resize", ukur); layarHp.addEventListener("scroll", ukur); }

window.mnBuka_ = () => { if (layarHp) ukur(); if (!S.data) muat(); else mnGambar(); };
/** Keluar: data orang sebelumnya tidak boleh tertinggal di layar maupun di ingatan halaman. */
window.mnKosongkan_ = () => { S = AWAL(); pesan(""); mnGambarKartu(); mnEl_("mn-app").innerHTML = ""; mnEl_("mn-app").__mn = ""; };
})();

(function () {
  const mulai = function () { mnPasangKerangka_(); MN_ID_TOKEN = mnBacaSesi_(); if (MN_ID_TOKEN) mnMulai(); else mnTampilLogin_(""); };
  if (typeof rjdSaatDomSiap_ === "function") rjdSaatDomSiap_(mulai); else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mulai); else mulai();
})();
