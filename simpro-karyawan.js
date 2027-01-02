/**
 * simpro-karyawan.js -- halaman /p/karyawan.html: daftar karyawan dan pendaftarannya (2 Jan 2027, langkah pertama rancangan yang disetujui Femri). Butuh gs yang punya karyawan.js
 * (getKaryawan, getKaryawanTerlihat, simpanKaryawan).
 *
 * SUSUNANNYA: yang absen atau melapor tetapi belum terdaftar di atas, lalu semua orang per lokasi. Pil memilih yang mana: aktif, tidak terlihat, belum ada tanggal masuk, keluar. Kotak cari
 * mencari di semua orang, juga yang sudah keluar. KARTU ORANG DIBACA DULU, lalu diubah lewat tombolnya (K.mode: baca, ubah, keluar, kembali, tambah, tanya).
 *
 * DUA PERMINTAAN: daftarnya cepat (S.data), siapa yang terlihat membaca absensi dan arsip laporan jadi belakangan (S.lihat). Yang belum tiba atau gagal disebut, bukan disamakan dengan
 * "tidak terlihat".
 *
 * Tanggal tidak pernah diisikan sendiri: orang yang baru muncul di absensi bisa saja sudah bertahun-tahun bekerja. Tanggal pertama terlihat hanya disebut sebagai petunjuk.
 * Tanggal masuk yang kosong diketik langsung di daftarnya (S.isi), disimpan sekaligus, dan bertahan selama berpindah pil.
 *
 * Pemilik dan admin mengubah, finance melihat (S.data.hak dari server, ditegakkan di sana). Nama tidak bisa diganti di sini (alasannya di karyawan.js).
 * GAYANYA MENUMPANG simpro-mesin.css (mn-) dan simpro-master.css (dm-), ditambah simpro-karyawan.css (ky-). Semua nama JS di sini berawalan ky.
 */
const KY_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const KY_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";
let KY_ID_TOKEN = null;

// ---------- kerangka ----------
function kyEl_(id) { return document.getElementById(id); }
function kyPasangKerangka_() {
  if (kyEl_("mn-wrap")) return;
  // Tautan Produksi menandai menu staf; yang tidak tertulis di sini dilengkapi rjdSusunMenu_ (simpro-global.js)
  const menu = [["/", "Beranda"], ["/p/dashboard.html", "Dashboard"], ["/p/order-list.html", "Orderan"], ["/p/produksi.html", "Produksi"], ["/p/cutting.html", "Cutting per roll"], ["/p/jadwal.html", "Jadwal Produksi"],
    ["/p/pengiriman.html", "Pengiriman"], ["/p/mesin.html", "Mesin"], ["/p/invoice.html", "Invoice"], ["/p/kas.html", "Buku Kas"], ["/p/laporan-omset.html", "Omset & HPP"], ["/p/master.html", "Data Master"], ["/p/karyawan.html", "Karyawan", true], ["/p/sop.html", "SOP Produksi"],
    ["/p/upah.html", "Gaji"], ["/p/kalkulator-harga.html", "Harga & Penawaran"], ["/p/order.html", "Form Order"], ["/p/tracking.html", "Portal Klien"], ["https://www.rjdapparel.id/", "Profil"]];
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
    '<div class="mn-kotak-login hidden" id="mn-login-box"><h2>Masuk dulu</h2><p>Halaman ini untuk owner, admin, dan finance RJD Apparel.</p>' +
    '<p class="mn-login-galat hidden" id="mn-login-pesan"></p><div id="mn-google-btn"></div></div>' +
    '<div class="mn-app hidden" id="mn-app"></div></div>';
  const frag = document.createDocumentFragment();
  while (div.firstChild) frag.appendChild(div.firstChild);
  document.body.insertBefore(frag, document.body.firstChild);
  [["ky-bar", ""], ["mn-lapis", ""], ["mn-pesan", "status"]].forEach(function (x) { const k = document.createElement("div"); k.id = x[0]; k.className = "mn-app"; if (x[1]) k.setAttribute("role", x[1]); document.body.appendChild(k); });
  kyEl_("mn-nav-logout").addEventListener("click", kyLogout);
  kyEl_("mn-menu-logout").addEventListener("click", kyLogout);
}
function kyShow_(id) { ["mn-login-box", "mn-app"].forEach(function (x) { kyEl_(x).classList.toggle("hidden", x !== id); }); }

// ---------- sesi (pola Data Master; sesi perangkatnya diurus simpro-global.js) ----------
function kyBacaSesi_() {
  try { const raw = localStorage.getItem("db_session"); if (!raw) return null; const d = JSON.parse(raw); if (!d.exp || d.exp * 1000 <= Date.now()) return null; return d.token; } catch (e) { return null; }
}
function kySimpanSesi_(token) {
  try { const p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); localStorage.setItem("db_session", JSON.stringify({ token: token, exp: p.exp })); } catch (e) { /* private mode */ }
}
function kyTampilLogin_(pesan) {
  kyShow_("mn-login-box");
  const p = kyEl_("mn-login-pesan"); p.textContent = pesan || ""; p.classList.toggle("hidden", !pesan);
  kyEl_("mn-nav-logout").classList.add("hidden");
  if (kyPasangTombolGoogle_() || kyEl_("ky-gsi")) return;
  const s = document.createElement("script");
  s.id = "ky-gsi"; s.src = "https://accounts.google.com/gsi/client"; s.async = true;
  s.onload = function () { if (!KY_ID_TOKEN) kyPasangTombolGoogle_(); };
  document.head.appendChild(s);
}
function kyHandleGoogleLogin(response) { KY_ID_TOKEN = response.credential; kySimpanSesi_(response.credential); kyMulai(); }
function kyPasangTombolGoogle_() {
  if (typeof google === "undefined" || !google.accounts) return false;
  google.accounts.id.initialize({ client_id: KY_OAUTH_CLIENT_ID, callback: kyHandleGoogleLogin });
  const t = kyEl_("mn-google-btn"); if (t && !t.childNodes.length) google.accounts.id.renderButton(t, { theme: "outline", size: "large", width: 260 });
  return true;
}
function kyLogout() {
  KY_ID_TOKEN = null; try { localStorage.removeItem("db_session"); } catch (e) { /* private mode */ }
  if (typeof google !== "undefined" && google.accounts) google.accounts.id.disableAutoSelect();
  if (typeof kyKosongkan_ === "function") kyKosongkan_();
  kyTampilLogin_("");
}
function kyMulai() {
  if (typeof rjdJagaHalaman === "function") rjdJagaHalaman(KY_ID_TOKEN, KY_API_URL, kyMulaiIsi_); else kyMulaiIsi_();
}
function kyMulaiIsi_() { kyEl_("mn-nav-logout").classList.remove("hidden"); kyShow_("mn-app"); kyBuka_(); }

// ---------- API ----------
/** Galat jaringan DIBEDAKAN dari penolakan server: hanya yang pertama yang boleh mempertahankan kunci kiriman. */
function kyKirim_(action, payload) {
  return fetch(KY_API_URL, { method: "POST", body: JSON.stringify({ idToken: KY_ID_TOKEN, action: action, payload: payload || {} }) })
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
const e = s => String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"), $ = s => document.querySelector(s), lebar = () => innerWidth >= 1000, N = s => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
const GBR = { cari: "M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14M20 20l-4-4", kanan: "M9 6l6 6l-6 6", tutup: "M6 6l12 12M18 6L6 18", tambah: "M12 5v14M5 12h14" };
const ik = (n, u = 18, w = 2) => `<svg aria-hidden="true" width="${u}" height="${u}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"><path d="${GBR[n]}"/></svg>`;
const BL = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"], tg = t => t ? `${+t.slice(8, 10)} ${BL[t.slice(5, 7) - 1]} ${t.slice(0, 4)}` : "", tp = t => t ? `${+t.slice(8, 10)} ${BL[t.slice(5, 7) - 1]}` : "";
const geser = (t, n) => new Date(Date.parse(t + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10), TANPA = "Belum ada lokasi";
/** 2019-03-04 sampai 2026-12-25 -> "7 tahun 9 bulan". */
function lama(a, b) { if (!a || a > b) return ""; let n = (b.slice(0, 4) - a.slice(0, 4)) * 12 + (b.slice(5, 7) - a.slice(5, 7)) - (b.slice(8) < a.slice(8) ? 1 : 0); const t = Math.floor(n / 12); n %= 12; return [t ? t + " tahun" : "", n ? n + " bulan" : ""].filter(Boolean).join(" ") || "kurang dari sebulan"; }

/* ---------- keadaan ----------
   S.kartu = { kunci, mode, id, f: isian, awal: sidik isian waktu dibuka, dari: baris "belum terdaftar" asalnya, mirip, psn, tanya, baru, y } */
const AWAL = () => ({ data: null, galat: "", lihat: null, galatL: "", muatL: false, pil: "aktif", cari: "", isi: {}, psnIsi: "", semua: false, semuaB: false, kartu: null, sibuk: "", waktu: 0, urut: 0 });
let S = AWAL(), jam = 0, turun = null, terkunci = false, jejak = false;
const orang = id => S.data.orang.find(x => x.id === id && !x.x), ubahkah = () => !!(S.data && S.data.hak.ubah), terakhir = x => { const t = S.lihat && S.lihat.lihat[x.id]; return t ? t[0] > t[1] ? t[0] : t[1] : ""; };
/** Siapa yang terlihat boleh dipercaya: sudah tiba, dan absensi maupun laporannya terbaca utuh. */
const lengkap = () => !!S.lihat && !S.lihat.galat.length, maksMasuk = () => geser(S.data.hariIni, S.data.depan), belumIsi = x => x.a && !x.m && !x.x;
const PIL = [["aktif", "Aktif", x => x.a], ["hilang", "Tidak terlihat", x => x.a && lengkap() && !terakhir(x)], ["tanpa", "Tanpa tanggal masuk", belumIsi], ["keluar", "Keluar", x => !x.a]];
/** Yang dibaca orang = bentuk yang tertulis di daftarnya (RJD-0204-3 sesudah diganti, gs nomor-karyawan.js). x.id tetap RJD.204 dan hanya kunci. */
const nmr = x => x.no || x.id;
const cocok = x => { const t = N([x.n, x.id, x.no, x.id.replace(/\D+0*/, ""), x.id.replace(/\D+/, "").padStart(4, "0"), (x.e || []).join(" "), x.l].join(" ")); return N(S.cari).split(" ").every(k => t.includes(k)); };
/** Peramban berbahasa Inggris menulis bulan dulu (03/08/2021), jadi yang diketik dibacakan lagi dengan nama bulannya. */
const bacaTgl = v => v && !salahTgl(v) ? tg(v) : "", bc = (k, v) => `<span class="ky-bc" data-bc="${e(k)}">${bacaTgl(v)}</span>`;
const terisi = () => Object.keys(S.isi).filter(id => S.isi[id]), salahTgl = v => v < "2000-01-01" || v > maksMasuk();

/* ---------- daftar ---------- */
function perLokasi(a) { const p = {}; a.forEach(x => { (p[x.l || TANPA] = p[x.l || TANPA] || []).push(x); }); return Object.keys(p).sort((u, v) => (u === TANPA) - (v === TANPA) || u.localeCompare(v, "id", { numeric: true })).map(l => [l, p[l]]); }
const rusak = x => x.x === "nomor" ? "Nomor RJD kosong" : x.x === "ganda" ? `Nomor ${nmr(x)} dipakai dua orang` : "", sisi = x => {
  if (!x.a) return x.k ? "Keluar " + tg(x.k) : "Keluar"; if (!lengkap()) return ""; const t = terakhir(x); return !t ? '<span class="mn-kun">Tidak terlihat</span>' : t < geser(S.data.hariIni, -7) ? `<span class="mn-kun">Terakhir ${tp(t)}</span>` : ""; };
const barisHp = x => `<${x.x ? "div" : 'button type="button"'} class="mn-r${x.a ? "" : " dm-redup"}"${x.x ? "" : ` data-ky="buka" data-v="${e(x.id)}"`}><span class="mn-n">${e(x.n)}</span>${x.x ? "" : ik("kanan")}<span class="mn-k">${x.x ? `<span class="mn-kun">${e(rusak(x))}</span>` : e([nmr(x), x.d, x.kl ? "kepala line" : ""].filter(Boolean).join(", "))}</span><span class="mn-s">${sisi(x)}</span></${x.x ? "div" : "button"}>`;
const isianTgl = x => `<input type="date" class="ky-tg${S.isi[x.id] ? salahTgl(S.isi[x.id]) ? " ky-slh" : " ky-ada" : ""}" data-h="${e(x.id)}" min="2000-01-01" max="${maksMasuk()}" value="${e(S.isi[x.id] || "")}" aria-label="Tanggal masuk ${e(x.n)}"${S.sibuk ? " disabled" : ""}>`;
const barisIsi = x => `<div class="ky-ir"><div><button type="button" class="dm-nm" data-ky="buka" data-v="${e(x.id)}">${e(x.n)}</button><small>${e([nmr(x), x.d].filter(Boolean).join(", "))}</small></div><div>${isianTgl(x)}${bc(x.id, S.isi[x.id])}</div></div>`;
function tabel(a, isi) {
  const klr = S.pil === "keluar" && !S.cari, sel = x => x.x ? `<td><b>${e(x.n)}</b><small class="mn-kun">${e(rusak(x))}</small></td>` : `<td><button type="button" class="dm-nm" data-ky="buka" data-v="${e(x.id)}">${e(x.n)}</button>${x.kl ? "<small>Kepala line</small>" : ""}</td>`;
  const akhir = x => klr ? tg(x.k) || '<span class="mn-lun">tidak tercatat</span>' : !x.a ? sisi(x) : x.x ? "" : !S.lihat ? S.galatL ? "" : '<span class="mn-lun">...</span>' : tg(terakhir(x)) || (lengkap() ? '<span class="mn-kun">Tidak terlihat</span>' : "");
  return `<table class="dm-tb ky-tb"><colgroup><col style="width:30%"><col style="width:12%"><col style="width:20%"><col style="width:20%"><col style="width:18%"></colgroup><thead><tr><th>Nama</th><th>Nomor</th><th>Bagian</th><th>Tanggal masuk</th><th>${klr ? "Tanggal keluar" : "Terakhir terlihat"}</th></tr></thead>${perLokasi(a).map(g => `<tbody><tr class="mn-gt"><td colspan="5"><b>${e(g[0])}</b> <span class="mn-lun">${g[1].length} orang</span></td></tr>${g[1].map(x => `<tr${x.a ? "" : ' class="dm-redup"'}>${sel(x)}<td>${x.x === "nomor" ? "" : e(nmr(x))}</td><td>${e(x.d)}</td><td>${isi ? isianTgl(x) + bc(x.id, S.isi[x.id]) : tg(x.m) || '<span class="mn-lun">belum ada</span>'}</td><td>${akhir(x)}</td></tr>`).join("")}</tbody>`).join("")}</table>`;
}
function kyDaftar_() {
  const a = S.cari ? S.data.orang.filter(cocok) : S.data.orang.filter(PIL.find(p => p[0] === S.pil)[2]), isi = !S.cari && S.pil === "tanpa" && ubahkah();
  if (!a.length) return `<div class="mn-ksg"><b>${S.cari ? "Tidak ada yang cocok" : "Tidak ada"}</b>${S.cari ? `"${e(S.cari)}" tidak ada di daftar, juga tidak di antara yang sudah keluar.` : { aktif: "Belum ada karyawan aktif.", hilang: "Semua yang aktif terlihat " + S.lihat.hari + " hari terakhir.", tanpa: "Semua yang aktif sudah punya tanggal masuk.", keluar: "Belum ada yang ditandai keluar." }[S.pil]}</div>`;
  const ket = S.cari ? "" : { hilang: `Aktif, tetapi tidak absen dan tidak melapor sejak ${tg(S.lihat && S.lihat.dari)}. Kalau memang sudah berhenti, buka namanya lalu tandai keluar.`, tanpa: isi ? "Isi yang sudah pasti. Yang belum diketahui biarkan kosong." : "" }[S.pil] || "";
  return (ket ? `<p class="ky-ket">${ket}</p>` : "") + (lebar() ? tabel(a, isi) : perLokasi(a).map(g => `<div class="mn-gr"><div class="mn-g"><b>${e(g[0])}</b><span>${g[1].length} orang</span></div>${g[1].map(isi ? barisIsi : barisHp).join("")}</div>`).join(""));
}
/** Absen yang nomor dan namanya menunjuk orang berbeda (S.lihat.beda, gs kgBacaAbsensi_). Jamnya dihitung dari nama sampai nomorMulai, sesudah itu dari nomornya. */
function beda(blok) {
  const a = S.lihat.beda || [], T = S.semuaB ? a : a.slice(0, 5), mulai = S.lihat.nomorMulai, sudah = S.data.hariIni >= mulai; if (!a.length) return "";
  const isi = x => { const o = x.o && orang(x.o), kiri = `<span class="mn-n">${x.a ? e(x.a) : "Tanpa nama"}</span>`, kanan = `<span class="mn-k">${o ? `${e(nmr(o))} milik ${e(o.n)}` : `${e(x.no)} bukan nomor siapa pun`}</span><span class="mn-s">${x.h} absen, terakhir ${tp(x.t)}</span>`; return o ? `<button type="button" class="mn-r" data-ky="buka" data-v="${e(x.o)}">${kiri}${ik("kanan")}${kanan}</button>` : `<div class="mn-r">${kiri}${kanan}</div>`; };
  return blok("ky-beda", "Nomor dan nama tidak cocok", `Periksa apakah kartunya tertukar atau nomornya salah. ${sudah ? "Jamnya dihitung untuk pemilik nomornya. Nomor yang bukan milik siapa pun dihitung dari nama." : `Sampai ${tg(geser(mulai, -1))} jamnya tetap dihitung dari nama.`}`, T.map(isi).join("") + (a.length > T.length ? `<button type="button" class="mn-lagi" data-ky="semuab">Tampilkan ${a.length - T.length} lagi</button>` : ""));
}
/** Yang absen atau melapor tetapi tidak ada di daftar, dan yang ditandai keluar tetapi masih terlihat. Tidak ada yang belum terdaftar = dikatakan, supaya tidak dikira belum diperiksa;
 *  tidak dikatakan kalau absensi atau laporannya terbaca sebagian. */
function terlihat() {
  if (S.cari) return ""; if (!S.lihat) return S.galatL ? `<div class="mn-kartu ky-nt"><p>Absensi dan laporan belum bisa diperiksa: ${e(S.galatL)}</p><button type="button" class="mn-btn mn-kc" data-ky="muatlihat">Coba lagi</button></div>` : '<p class="ky-tg2" role="status">Memeriksa siapa yang absen dan melapor...</p>';
  const a = S.lihat.belum.filter(x => !x.id), k = S.lihat.belum.filter(x => x.id && orang(x.id)), T = S.semua ? a : a.slice(0, 5), ket = x => [x.h ? `Absen ${x.h} hari` : "", x.p ? `melapor ${x.p} hari` : ""].filter(Boolean).join(", ").replace(/^m/, "M") + `, terakhir ${tp(x.t)}`;
  const galat = S.lihat.galat.length ? `<div class="mn-kartu ky-nt"><p>${S.lihat.galat.includes("absensi") ? "Absensinya tidak terbaca" : "Laporan hariannya tidak terbaca utuh"}, jadi yang belum terdaftar bisa lebih banyak dari ini.</p><button type="button" class="mn-btn mn-kc" data-ky="muatlihat">Coba lagi</button></div>` : "";
  const blok = (id, judul, sub, isi) => `<div class="mn-kartu" id="${id}" role="region" aria-label="${judul}"><div class="mn-kj dm-kj"><div><h2>${judul}</h2><p>${sub}</p></div></div>${isi}</div>`;
  return galat + beda(blok) + (a.length ? blok("ky-belum", "Belum terdaftar", `${a.length} nama ada di absensi atau laporan ${S.lihat.hari} hari terakhir, tetapi tidak ada di daftar karyawan.`, T.map(x => `<div class="ky-bl"><div><b>${e(x.n)}</b><small>${e([x.l, x.d].filter(Boolean).join(", "))}${x.l || x.d ? "<br>" : ""}${ket(x)}</small>${x.mirip && orang(x.mirip[0]) ? `<small class="mn-kun">Mirip ${e(orang(x.mirip[0]).n)}, ${e(nmr(orang(x.mirip[0])))}</small>` : ""}</div>${ubahkah() ? `<button type="button" class="mn-btn mn-kc" data-ky="daftarkan" data-v="${e(x.n)}">Daftarkan</button>` : ""}</div>`).join("") + (a.length > T.length ? `<button type="button" class="mn-lagi" data-ky="semua">Tampilkan ${a.length - T.length} lagi</button>` : "")) : lengkap() ? `<p class="ky-tg2" id="ky-lengkap">Semua yang absen dan melapor ${S.lihat.hari} hari terakhir sudah terdaftar.</p>` : "") +
    (k.length ? blok("ky-masih", "Ditandai keluar, masih terlihat", "Masih absen atau melapor sesudah tanggal keluarnya.", k.map(x => `<button type="button" class="mn-r" data-ky="buka" data-v="${e(x.id)}"><span class="mn-n">${e(x.n)}</span>${ik("kanan")}<span class="mn-k">${e(nmr(orang(x.id)))}, ${x.k ? "keluar " + tg(x.k) : "tanggal keluarnya tidak tercatat"}</span><span class="mn-s">Terakhir ${tp(x.t)}</span></button>`).join("")) : "");
}
const bar = () => { const a = S.pil === "tanpa" && !S.cari ? terisi() : []; return a.length ? `<div class="dm-bar">${S.psnIsi ? `<p role="alert">${e(S.psnIsi)}</p>` : ""}<span>${a.length} tanggal diisi</span><button type="button" class="mn-btn" data-ky="simpanbanyak"${S.sibuk ? " disabled" : ""}>${S.sibuk === "banyak" ? "Menyimpan..." : `Simpan ${a.length} tanggal`}</button></div>` : ""; };
const KERANGKA = () => `<div class="dm-atas ky-atas"><h1>Karyawan</h1><div class="ky-alat"><div class="mn-cari dm-cr">${ik("cari")}<input id="ky-cari" type="search" placeholder="Cari nama atau nomor" aria-label="Cari nama atau nomor" autocomplete="off"><button type="button" id="ky-hapus" data-ky="hapuscari" aria-label="Hapus pencarian" hidden>${ik("tutup", 17)}</button></div>${ubahkah() ? `<button type="button" class="mn-btn mn-ut" data-ky="tambah">${ik("tambah", 15)} Tambah karyawan</button>` : ""}</div></div><div id="ky-terlihat"></div><div id="ky-pils" class="dm-pils" role="group" aria-label="Pilih daftar"></div><div class="mn-kartu" id="ky-daftar"></div>`;
const pils = () => S.cari ? "" : PIL.map(p => { const n = S.data.orang.filter(p[2]).length, sb = p[0] === "hilang" && !lengkap(); return sb || (!n && p[0] !== "aktif" && S.pil !== p[0]) ? "" : `<button type="button" class="dm-pil" data-ky="pil" data-v="${p[0]}" aria-pressed="${S.pil === p[0]}">${p[1]} <span class="mn-lun">${n}</span></button>`; }).join("");

/* ---------- kartu ---------- */
const pilihan = (a, v, kosong) => (v && !a.some(x => N(x) === N(v)) ? [v].concat(a) : a).map(x => `<option${N(x) === N(v) ? " selected" : ""}>${e(x)}</option>`).join(""), sel = (k, label, a, v) => `<label class="mn-fl"><span>${label}</span><select data-i="${k}">${v ? "" : `<option value="">Pilih ${label.toLowerCase()}</option>`}${pilihan(a, v)}</select></label>`;
const tanggal = (k, label, v, min, maks, ket) => `<label class="mn-fl"><span>${label}</span><input type="date" data-i="${k}" value="${e(v)}" min="${min}" max="${maks}">${bc("i-" + k, v)}${ket ? `<small>${ket}</small>` : ""}</label>`, petunjuk = d => d ? d.f > geser(S.lihat.dari, 3) ? `Pertama terlihat ${tg(d.f)}. Yang diperiksa ${S.lihat.hari} hari terakhir.` : `Sudah terlihat sejak ${tg(S.lihat.dari)} atau sebelumnya.` : "";
const dua = (k, v, a) => `<div class="mn-plh dm-satu" role="group">${a.map(x => `<button type="button" class="dm-peran" data-ky="pilih" data-k="${k}" data-v="${x[0]}" aria-pressed="${v === x[0]}"><b>${x[1]}</b><small>${x[2]}</small></button>`).join("")}</div>`;
const isiKartu = {
  baca: (K, x) => {
    const t = S.lihat && S.lihat.lihat[x.id], R = S.data.riwayat[x.id] || [], dl = (a, b) => b ? `<div><dt>${a}</dt><dd>${b}</dd></div>` : "", masih = !x.a && S.lihat && S.lihat.belum.find(y => y.id === x.id);
    const kata = r => r[1] === "Didaftarkan" ? `Didaftarkan: ${e(r[3])}, masuk ${tg(r[4])}` : r[1] === "Keluar" ? `Ditandai keluar${r[4] ? " " + tg(r[4]) : ", tanggalnya tidak diketahui"}` : r[1] === "Batal keluar" ? "Tanda keluarnya dibatalkan" : r[1] === "Masuk lagi" ? `Masuk lagi ${tg(r[4])}` : r[1] === "Tanggal masuk" ? `Tanggal masuk ${r[2] ? tg(r[2]) + " menjadi " : ""}${tg(r[3])}` : r[1] === "Line" ? "Dilepas dari line lamanya" : `${e(r[1])} ${r[2] ? e(r[2]) + " menjadi " : ""}${e(r[3])}`;
    return (K.baru ? `<div class="ky-nx" role="status"><b>${e(x.n)} terdaftar dengan nomor ${e(nmr(x))}.</b><ul>${K.dari && K.dari.h ? "" : "<li>Supaya bisa absen, daftarkan juga namanya di AppSheet dengan ejaan yang sama.</li>"}<li>Jabatannya diisi di halaman Gaji oleh pemilik atau finance, sebelum gajinya dihitung.</li></ul></div>` : "") +
      (K.ejaan ? `<div class="dm-awas">Di absensi atau laporan namanya tertulis <b>${e(K.ejaan)}</b>. Supaya terbaca satu orang, pemilik atau finance menyatukannya di <a href="/p/master.html">Data Master</a>, bagian Ejaan nama.</div>` : "") + (masih ? `<div class="dm-awas">Ditandai keluar, tetapi masih ${masih.h ? "absen" : "melapor"} sampai ${tg(masih.t)}.</div>` : "") +
      `<dl class="dm-dl">${dl("Lokasi", e(x.l) || '<span class="mn-lun">belum ada</span>')}${dl("Bagian", e(x.d) + (x.kl ? ", kepala line" : ""))}${dl("Tanggal masuk", x.m ? `${tg(x.m)}${lama(x.m, x.a ? S.data.hariIni : x.k) ? ` <span class="mn-lun">(${lama(x.m, x.a ? S.data.hariIni : x.k)})</span>` : ""}` : '<span class="mn-lun">belum ada</span>')}${x.a ? "" : dl("Tanggal keluar", tg(x.k) || '<span class="mn-lun">tidak tercatat</span>')}` +
      dl("Terakhir terlihat", !S.lihat ? '<span class="mn-lun">sedang diperiksa</span>' : t ? [t[0] && "absen " + tg(t[0]), t[1] && "melapor " + tg(t[1])].filter(Boolean).join("<br>") : lengkap() ? `tidak ada ${S.lihat.hari} hari terakhir` : '<span class="mn-lun">tidak terbaca</span>') + dl("Ejaan lain", e((x.e || []).join(", "))) + "</dl>" +
      (R.length ? `<div class="dm-rw ky-rw"><b>Riwayat</b>${R.map(r => `<p><span>${tg(r[0].slice(0, 10))}</span><span class="ky-is">${kata(r)}${r[5] ? `<br>${e(r[5].replace(/\d{4}-\d\d-\d\d/g, tg))}` : ""}<small>${e(r[6])}</small></span></p>`).join("")}</div>` : "");
  },
  ubah: (K, x) => sel("lokasi", "Lokasi", S.data.lokasi, K.f.lokasi) + sel("bagian", "Bagian", S.data.bagian, K.f.bagian) + tanggal("masuk", "Tanggal masuk", K.f.masuk, "2000-01-01", maksMasuk()) + '<p class="mn-ktr">Namanya tidak bisa diganti di sini, karena absensi dan laporan mencarinya dari nama.</p>',
  tambah: K => `<label class="mn-fl"><span>Nama lengkap</span><input data-i="nama" maxlength="60" autocomplete="off" autocapitalize="words" value="${e(K.f.nama)}"${K.dari ? " disabled" : ""}><small>${K.dari ? "Mengikuti ejaan di absensi dan laporan, supaya terbaca satu orang." : "Tulis sama persis dengan yang dipakai di absensi."}</small></label>` + sel("lokasi", "Lokasi", S.data.lokasi, K.f.lokasi) + sel("bagian", "Bagian", S.data.bagian, K.f.bagian) + tanggal("masuk", "Tanggal masuk", K.f.masuk, "2000-01-01", maksMasuk(), petunjuk(K.dari)) + '<p class="mn-ktr">Nomor RJD dibuat otomatis.</p>',
  tanya: K => `<p>Sebelum didaftarkan, pastikan dulu <b>${e(K.mirip.nama)}</b> bukan orang ini:</p><div class="ky-mr">${K.mirip.mirip.map(m => `<div><div><b>${e(m.n)}</b><small>${e([nmr(m), m.l, m.d].filter(Boolean).join(", "))}${m.sub ? ", orang subkon" : m.a ? "" : m.k ? `, keluar ${tg(m.k)}` : ", sudah keluar"}</small></div>${m.sub || !orang(m.id) ? "" : `<button type="button" class="mn-btn mn-kc" data-ky="sama" data-v="${e(m.id)}">Ini orangnya</button>`}</div>`).join("")}</div>`,
  keluar: (K, x) => `<p class="mn-ktr">Namanya tidak lagi muncul di pengisian laporan dan kartu absen. Laporan dan slip gajinya yang lama tetap ada, dan ia bisa dimasukkan lagi kapan saja.</p>` + dua("tahu", K.f.tahu, [["ya", "Tanggalnya diketahui", "Hari terakhir bekerja"], ["tidak", "Tanggalnya tidak diketahui", "Ditandai keluar tanpa tanggal"]]) + (K.f.tahu === "ya" ? tanggal("tanggal", "Hari terakhir bekerja", K.f.tanggal, x.m || "2000-01-01", S.data.hariIni, terakhir(x) ? `Terakhir terlihat ${tg(terakhir(x))}.` : "") : "") +
    `<label class="mn-fl"><span>Alasan, boleh kosong</span><input data-i="alasan" maxlength="200" autocomplete="off" value="${e(K.f.alasan)}"></label>`,
  kembali: (K, x) => dua("cara", K.f.cara, [["salah", "Tanda keluarnya keliru", x.m ? `Tetap bekerja sejak ${tg(x.m)}` : "Tetap bekerja seperti biasa"], ["lagi", "Bekerja lagi", "Pernah berhenti, sekarang masuk lagi"]]) + (K.f.cara === "lagi" ? tanggal("masuk", "Masuk lagi mulai", K.f.masuk, x.k ? geser(x.k, 1) : "2000-01-01", maksMasuk()) : "")
};
const KARTU = { tambah: () => ["Tambah karyawan", ""], tanya: () => ["Orang yang sama?", ""], ubah: x => [x.n, nmr(x)], baca: x => [x.n, nmr(x) + (x.a ? "" : ", sudah keluar")], keluar: x => ["Tandai keluar", `${x.n}, ${nmr(x)}`], kembali: x => ["Masuk lagi", `${x.n}, ${nmr(x)}`] };
function kakiKartu(K, x) {
  const t = (a, teks, ut, mati) => `<button type="button" class="mn-btn${ut ? " mn-ut" : ""}" data-ky="${a}"${S.sibuk || mati ? " disabled" : ""}>${teks}</button>`, smp = (teks, mati) => t("simpan", S.sibuk ? "Menyimpan..." : teks, true, mati);
  if (K.mode === "baca") return !ubahkah() ? "" : x.a ? `<div class="mn-kaki ky-kaki"><button type="button" class="mn-tt dm-mt" data-ky="mode" data-v="keluar">Tandai keluar</button><button type="button" class="mn-btn" data-ky="mode" data-v="ubah">Ubah</button></div>` : `<div class="mn-kaki"><button type="button" class="mn-btn" data-ky="mode" data-v="kembali">Masuk lagi</button></div>`;
  return `<div class="mn-kaki">${K.mode === "tambah" ? t("tutup", "Batal") : t("mundur", K.mode === "tanya" ? "Kembali" : "Batal")}${K.mode === "tambah" ? smp("Daftarkan") : K.mode === "tanya" ? smp("Bukan, orang baru") : K.mode === "ubah" ? smp("Simpan") : K.mode === "keluar" ? smp("Tandai keluar", !K.f.tahu) : smp("Simpan", !K.f.cara)}</div>`;
}
function kyKartuHtml_() {
  const K = S.kartu, x = K.id && orang(K.id), j = KARTU[K.mode](x);
  if (K.tanya) return `<div class="mn-ov" data-ky="luar"><div class="mn-md dm-tanya" role="alertdialog" aria-modal="true" aria-label="Tutup tanpa menyimpan?"><header><div><h2>Tutup tanpa menyimpan?</h2></div></header><div class="mn-bd"><p>Yang sudah diisi akan hilang.</p></div><div class="mn-kaki"><button type="button" class="mn-btn mn-ttp" data-ky="bataltanya">Lanjut mengisi</button><button type="button" class="mn-btn mn-ut" data-ky="buang">Ya, tutup</button></div></div></div>`;
  return `<div class="mn-ov" data-ky="luar"><div class="mn-md mn-frm dm-frm" role="dialog" aria-modal="true" aria-label="${e(j[0])}"><header><div><h2>${e(j[0])}</h2>${j[1] ? `<p>${e(j[1])}</p>` : ""}</div><button type="button" class="mn-ttp" data-ky="tutup" aria-label="Tutup">${ik("tutup", 20, 1.8)}</button></header><div class="mn-bd">${isiKartu[K.mode](K, x)}</div>${K.psn ? `<p class="mn-psn" role="alert">${e(K.psn)}</p>` : ""}${kakiKartu(K, x)}</div></div>`;
}

/* ---------- menggambar ---------- */
/** Hanya kalau isinya berubah: menggambar ulang yang sama menutup papan ketik. */
function bacakan(k, v) { const z = [...document.querySelectorAll("[data-bc]")].find(x => x.dataset.bc === k); if (z) z.textContent = bacaTgl(v); }
function kyPasang_(el, html) { if (el && el.__ky !== html) { el.innerHTML = html; el.__ky = html; } }
function kyGambarLayar_() {
  const w = kyEl_("mn-app");
  if (!S.data) { kyPasang_(w, S.galat ? `<div class="mn-kartu mn-ksg"><b>Daftar karyawan belum bisa dimuat</b>${e(S.galat)}<div><button type="button" class="mn-btn mn-ut" data-ky="muat">Coba lagi</button></div></div>` : '<div class="mn-kartu mn-ksg" role="status">Memuat daftar karyawan...</div>'); return; }
  if (S.pil === "hilang" && !lengkap()) S.pil = "aktif"; kyPasang_(w, KERANGKA()); kyPasang_(kyEl_("ky-terlihat"), terlihat()); kyPasang_(kyEl_("ky-pils"), pils()); kyPasang_(kyEl_("ky-daftar"), kyDaftar_()); kyPasang_(kyEl_("ky-bar"), bar());
  const c = kyEl_("ky-cari"); if (c.value !== S.cari) c.value = S.cari; kyEl_("ky-hapus").hidden = !S.cari;
}
function kyGambarKartu_() {
  const w = kyEl_("mn-lapis"), K = S.kartu, kunci = K ? [K.mode, K.id || "", K.tanya ? 1 : 0].join("|") : "", sama = w.dataset.k === kunci, g = w.querySelector(".mn-bd"), y = g && sama ? g.scrollTop : 0;
  kyPasang_(w, K && S.data ? kyKartuHtml_() : ""); w.dataset.k = kunci; const b = w.querySelector(".mn-bd"); if (b && y && b.scrollTop !== y) b.scrollTop = y; if (!!K !== terkunci) { terkunci = !!K; document.body.style.overflow = terkunci ? "hidden" : ""; }
  if (K && !sama) { const t = (lebar() || K.mode === "tambah" && !K.f.nama) && !K.tanya && w.querySelector(".mn-bd :is(input, select):not(:disabled)") || w.querySelector(".mn-ttp"); if (t) t.focus({ preventScroll: true }); }
}
function kyGambar_() {
  kyGambarLayar_(); kyGambarKartu_();
  // satu entri riwayat peramban selama ada yang terbuka: tombol Kembali di HP menutup kartu atau pencarian, bukan meninggalkan halaman
  if (!jejak && (S.kartu || S.cari)) try { history.pushState({ kyKaryawan: 1 }, ""); jejak = true; } catch (x) { /* Kembali meninggalkan halaman */ }
}
function kyKabar_(t) { clearTimeout(jam); kyEl_("mn-pesan").innerHTML = t ? `<span>${e(t)}</span>` : ""; if (t) jam = setTimeout(() => kyKabar_(""), 5000); }

/* ---------- server ---------- */
function kyTerima_(d) { S.data = d; S.galat = ""; S.waktu = Date.now(); Object.keys(S.isi).forEach(id => { const x = orang(id); if (!x || !belumIsi(x)) delete S.isi[id]; }); if (S.kartu && S.kartu.id && !orang(S.kartu.id)) S.kartu = null; }
function kyMuat_(diam) {
  const s = S, n = ++S.urut; if (!diam) { S.galat = ""; kyGambar_(); }
  kyKirim_("getKaryawan").then(d => { if (s !== S || n !== S.urut || diam && (S.kartu || S.sibuk)) return; kyTerima_(d); kyGambar_(); }, g => { if (s !== S || n !== S.urut || diam) return; S.galat = g.message; kyGambar_(); });
  muatLihat();
}
function muatLihat() {
  const s = S; if (S.muatL) { S.muatL = "lagi"; return; } S.muatL = true; S.galatL = ""; const usai = () => { const lagi = s.muatL === "lagi"; s.muatL = false; if (s !== S) return true; if (lagi) { muatLihat(); return true; } };
  kyKirim_("getKaryawanTerlihat").then(d => { if (usai()) return; S.lihat = d; if (S.data) kyGambar_(); }, g => { if (usai()) return; S.galatL = g.message; if (S.data) kyGambar_(); });
}
/** Satu pintu semua tulisan. Jawaban yang hilang di jalan: kunci kirimannya dipertahankan, jadi menekan lagi tidak mendaftarkan dua orang. */
function kySimpan_(muatan, gagal, usai) {
  if (S.sibuk) return; const s = S, kunci = rjdKunciIsian_("karyawan", muatan); S.sibuk = muatan.aksi === "masukBanyak" ? "banyak" : "kartu"; gagal(""); kyKabar_(""); kyGambar_();
  kyKirim_("simpanKaryawan", Object.assign({ idPermintaan: kunci }, muatan)).then(d => { rjdKunciLepas_("karyawan"); if (s !== S) return; S.sibuk = ""; S.urut++; if (!d.tanya) kyTerima_(d); usai(d); kyGambar_(); if (!d.tanya) muatLihat(); },
    g => { if (!g.jaringan) rjdKunciLepas_("karyawan"); if (s !== S) return; S.sibuk = ""; gagal(g.jaringan ? g.message + " Tekan lagi; tidak akan tercatat dua kali." : g.message); kyGambar_(); });
}

/* ---------- pekerjaan ---------- */
const kartu = (mode, id, f, dari) => { S.kartu = { mode, id: id || "", f: f || {}, awal: JSON.stringify(f || {}), dari: dari || null, psn: "" }; }, berubah = K => !!K && K.mode !== "baca" && (K.mode === "tanya" || JSON.stringify(K.f) !== K.awal), ISIAN = { ubah: x => ({ lokasi: x.l, bagian: x.d, masuk: x.m }), keluar: () => ({ tahu: "", tanggal: "", alasan: "" }), kembali: () => ({ cara: "", masuk: "" }) };
function kyPeriksa_(K) {
  const f = K.f, t = (v, maks, sebut) => !v ? `${sebut} belum diisi.` : v < "2000-01-01" || v > maks ? `${sebut} keliru. Periksa tahunnya.` : "";
  if (K.mode === "tambah") return !f.nama.trim() ? "Namanya belum diisi." : !f.lokasi ? "Lokasinya belum dipilih." : !f.bagian ? "Bagiannya belum dipilih." : t(f.masuk, maksMasuk(), "Tanggal masuk");
  if (K.mode === "ubah") return !berubah(K) ? "Belum ada yang diubah." : f.masuk || orang(K.id).m ? t(f.masuk, maksMasuk(), "Tanggal masuk") : ""; if (K.mode === "keluar") return f.tahu === "ya" ? t(f.tanggal, S.data.hariIni, "Hari terakhir bekerja") : ""; if (K.mode === "kembali") return f.cara === "lagi" ? t(f.masuk, maksMasuk(), "Tanggal masuk") : ""; return "";
}
const AK = {
  muat: () => kyMuat_(), muatlihat: () => { S.lihat = null; muatLihat(); }, semua: () => { S.semua = true; }, semuab: () => { S.semuaB = true; }, hapuscari: () => { S.cari = ""; const c = kyEl_("ky-cari"); if (c) { c.value = ""; c.focus(); } }, pil: v => { S.pil = v; S.psnIsi = ""; },
  buka: v => { if (orang(v)) kartu("baca", v); }, tambah: () => kartu("tambah", "", { nama: "", lokasi: "", bagian: "", masuk: "" }),
  daftarkan: v => { const d = S.lihat.belum.find(x => !x.id && x.n === v), ada = (a, t) => a.find(x => N(x) === N(t)) || ""; kartu("tambah", "", { nama: d.n, lokasi: ada(S.data.lokasi, d.l), bagian: ada(S.data.bagian, d.d), masuk: "" }, d); },
  mode: v => { const x = orang(S.kartu.id); kartu(v, x.id, ISIAN[v](x)); }, pilih: (v, b) => { S.kartu.f[b.dataset.k] = v; },
  mundur: () => { const K = S.kartu; if (K.mode === "tanya") { K.mode = "tambah"; K.psn = ""; } else kartu("baca", K.id); },
  sama: v => { const K = S.kartu, lain = K.dari && N(K.dari.n) !== N(orang(v).n) ? K.dari.n : ""; kartu("baca", v); S.kartu.ejaan = lain; },
  tutup: () => { const K = S.kartu; if (S.sibuk) return false; if (K.tanya) { K.tanya = false; return; } if (berubah(K)) K.tanya = true; else S.kartu = null; }, luar: (v, b, ev) => ev.target !== b || turun !== b ? false : AK.tutup(), bataltanya: () => { S.kartu.tanya = false; }, buang: () => { S.kartu = null; },
  simpan: () => {
    const K = S.kartu, f = K.f, x = K.id && orang(K.id); K.psn = kyPeriksa_(K); if (K.psn) return;
    const muatan = K.mode === "tambah" || K.mode === "tanya" ? { aksi: "tambah", nama: f.nama.trim(), lokasi: f.lokasi, bagian: f.bagian, masuk: f.masuk, tetap: K.mode === "tanya" } : K.mode === "keluar" ? { aksi: "keluar", id: x.id, tanda: x.t, tanggal: f.tahu === "ya" ? f.tanggal : "", alasan: f.alasan.trim() } : K.mode === "kembali" ? { aksi: "kembali", id: x.id, tanda: x.t, masuk: f.cara === "lagi" ? f.masuk : "" } : { aksi: "ubah", id: x.id, tanda: x.t, isi: {} };
    if (K.mode === "ubah") { const a = JSON.parse(K.awal); Object.keys(f).forEach(k => { if (f[k] !== a[k]) muatan.isi[k] = f[k]; }); }
    kySimpan_(muatan, t => { K.psn = t; }, d => {
      if (S.kartu !== K) return; if (d.tanya) { K.mirip = d.tanya; K.mode = "tanya"; return; } const baru = muatan.aksi === "tambah", id = d.id || (S.data.orang.find(y => baru && N(y.n) === N(f.nama)) || {}).id || K.id, dari = K.dari;
      if (id && orang(id)) { kartu("baca", id); S.kartu.baru = baru; S.kartu.dari = dari; } else S.kartu = null; if (!baru) kyKabar_(d.pin === "gagal" ? "Tersimpan, tetapi PIN laporannya belum mati. Matikan di Laporan Harian." : muatan.aksi === "keluar" ? "Ditandai keluar." + (d.pin === "mati" ? " PIN laporannya ikut dimatikan." : "") : "Tersimpan."); });
  },
  simpanbanyak: () => { const a = terisi(), salah = a.find(id => salahTgl(S.isi[id])); if (salah) { S.psnIsi = `Tanggal masuk ${orang(salah).n} keliru. Periksa tahunnya.`; return; } kySimpan_({ aksi: "masukBanyak", isi: a.slice(0, 150).map(id => [id, S.isi[id]]) }, t => { S.psnIsi = t && t + (/Tekan lagi/.test(t) ? "" : " Belum ada yang tersimpan."); }, d => { kyKabar_(`${d.jumlah || a.length} tanggal masuk tersimpan.`); }); }
};

/* ---------- pendengar ---------- */
const diSini = t => !!(t && t.closest && t.closest(".mn-app"));
document.addEventListener("pointerdown", ev => { turun = ev.target; }, true);
document.addEventListener("click", ev => {
  if (!diSini(ev.target)) return; const t = ev.target.closest("[data-ky]"); if (!t || t.disabled || S.sibuk) return; if (S.kartu && t.dataset.ky !== "luar") S.kartu.psn = ""; const lama = S.kartu; if (AK[t.dataset.ky](t.dataset.v, t, ev) === false) return; kyGambar_();
  if (!document.contains(t) && lama === S.kartu) { const z = $(`[data-ky="${t.dataset.ky}"][data-v="${CSS.escape(t.dataset.v || "")}"]`); if (z) z.focus({ preventScroll: true }); }
});
document.addEventListener("input", ev => {
  const t = ev.target; if (!diSini(t)) return; if (t.id === "ky-cari") { S.cari = t.value.trim() ? t.value : ""; kyGambar_(); return; }
  if (t.dataset.h) { S.isi[t.dataset.h] = t.value; S.psnIsi = ""; t.classList.toggle("ky-ada", !!t.value && !salahTgl(t.value)); t.classList.remove("ky-slh"); bacakan(t.dataset.h, t.value); kyPasang_(kyEl_("ky-bar"), bar()); kyEl_("ky-daftar").__ky = kyDaftar_(); return; }   // kotaknya sudah menampilkan isinya: daftarnya dicatat saja, tidak digambar ulang selama diketik
  if (t.dataset.i && S.kartu) { S.kartu.f[t.dataset.i] = t.value; if (t.type === "date") bacakan("i-" + t.dataset.i, t.value); if (S.kartu.psn) { S.kartu.psn = ""; const z = $("#mn-lapis .mn-psn"); if (z) z.remove(); } }
});
document.addEventListener("focusout", ev => { const t = ev.target; if (diSini(t) && t.dataset.h && t.value) t.classList.toggle("ky-slh", salahTgl(t.value)); });
document.addEventListener("keydown", ev => {
  if (ev.key === "Escape" && S.kartu && !(window.RJD_CARI && window.RJD_CARI.buka)) { if (AK.tutup() !== false) kyGambar_(); return; } if (ev.key === "Escape" && S.cari && ev.target.id === "ky-cari") { ev.preventDefault(); AK.hapuscari(); kyGambar_(); return; }
  if (ev.key !== "Enter" || ev.isComposing || !S.kartu || S.kartu.tanya || ev.target.tagName !== "INPUT" || !diSini(ev.target)) return; const x = $('#mn-lapis [data-ky="simpan"]'); if (x) { ev.preventDefault(); x.click(); }
});
addEventListener("popstate", () => { if (!jejak) return; jejak = false; if (S.kartu) { AK.tutup(); kyGambar_(); } else if (S.cari) { S.cari = ""; kyGambar_(); } else history.back(); });
let lb = lebar(); addEventListener("resize", () => { if (lebar() !== lb) { lb = lebar(); if (S.data) kyGambar_(); } });
addEventListener("beforeunload", ev => { if (S.data && (terisi().length || berubah(S.kartu))) ev.preventDefault(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.data && KY_ID_TOKEN && Date.now() - S.waktu > 180000 && !S.kartu && !S.sibuk && !terisi().length) kyMuat_(true); });
const layarHp = window.visualViewport, ukur = () => { const w = kyEl_("mn-lapis"); if (w) { w.style.setProperty("--mn-t", Math.round(layarHp.height) + "px"); w.style.setProperty("--mn-y", Math.round(layarHp.offsetTop) + "px"); } }; if (layarHp) { layarHp.addEventListener("resize", ukur); layarHp.addEventListener("scroll", ukur); }

window.kyBuka_ = () => { if (layarHp) ukur(); if (!S.data) kyMuat_(); else kyGambar_(); };
/** Keluar: data orang sebelumnya tidak boleh tertinggal di layar maupun di ingatan halaman. */
window.kyKosongkan_ = () => { S = AWAL(); kyKabar_(""); kyGambarKartu_(); kyPasang_(kyEl_("ky-bar"), ""); kyEl_("mn-app").innerHTML = ""; kyEl_("mn-app").__ky = ""; };
})();

(function () {
  const mulai = function () { kyPasangKerangka_(); KY_ID_TOKEN = kyBacaSesi_(); if (KY_ID_TOKEN) kyMulai(); else kyTampilLogin_(""); };
  if (typeof rjdSaatDomSiap_ === "function") rjdSaatDomSiap_(mulai); else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mulai); else mulai();
})();
