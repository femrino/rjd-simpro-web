/**
 * simpro-pecah-proses.js -- halaman /p/pecah-proses.html: melihat dan mengisi pecah proses (26 Des 2026, pilihan A Femri).
 * Butuh gs >= @563 (pecah-proses.js: getPecahProses, getRiwayatPecahProses, simpanPecahProses, terapkanPecahProses). Yang tersimpan langsung masuk Archive_PecahProses,
 * lalu dikirim ke AppSheet database (kirimPecahAppSheet, pecah-appsheet.js): form laporan harian di AppSheet mengambil pilihan prosesnya dari sana.
 *
 * Tiga tab: Per barang (daftar, rinciannya, dan barang di order berjalan yang belum punya), Tabel (semua baris seperti di AppSheet), dan Ukur waktu (simpro-ukur-waktu.js, dimuat lebih dulu). Staf produksi melihat saja;
 * tombol Buat, Ubah, dan Salin hanya untuk pemilik dan admin, dan servernya memeriksa lagi.
 *
 * Semua isinya dimuat sekali, jadi mencari dan pindah barang tidak menunggu. Sesudah menyimpan, barang itu digambar dari yang dibaca server di arsipnya, bukan dari isian.
 * Kirimannya menyertakan isi yang tampil saat form dibuka: kalau arsipnya sudah lain, server menolak dan isian orangnya tetap utuh di layar.
 *
 * Gayanya menumpang simpro-laporan-harian.css (kelas lh-); yang khusus halaman ini berawalan pp-.
 */
const PP_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const PP_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";
let PP_ID_TOKEN = null;

// ---------- kerangka ----------
function ppEl_(id) { return document.getElementById(id); }
function ppPasangKerangka_() {
  if (ppEl_("pp-wrap")) return;
  // Tautan Produksi menandai menu staf; yang tidak tertulis di sini dilengkapi rjdSusunMenu_ (simpro-global.js)
  const menu = [["/", "Beranda"], ["/p/dashboard.html", "Dashboard"], ["/p/order-list.html", "Orderan"], ["/p/produksi.html", "Produksi"], ["/p/pengiriman.html", "Pengiriman"], ["/p/mesin.html", "Mesin"],
    ["/p/laporan-harian.html", "Laporan Harian"], ["/p/pecah-proses.html", "Pecah Proses", true], ["/p/invoice.html", "Invoice"], ["/p/kas.html", "Buku Kas"], ["/p/tracking.html", "Portal Klien"]];
  const div = document.createElement("div");
  div.innerHTML =
    '<div class="bg-canvas"><div class="bg-gradient"></div><div class="float-shape s1"></div><div class="float-shape s2"></div></div>' +
    '<div class="db-header"><a class="logo" href="/"><span class="navy">RJD</span><span class="terra">APPAREL</span><span class="dot"></span><span class="rjd-nama-sistem">SIMPRO</span></a>' +
    '<div class="db-nav-actions"><button class="db-nav-cta hidden" id="pp-nav-logout" type="button">Keluar</button>' +
    '<details class="rjd-menu"><summary aria-label="Menu halaman" class="db-nav-icon-btn rjd-menu-btn" title="Menu halaman">' +
    '<svg fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M3 12h18"/><path d="M3 18h18"/></svg></summary>' +
    '<div class="rjd-menu-panel">' + menu.map(function (m) { return '<a href="' + m[0] + '"' + (m[2] ? ' class="rjd-active"' : "") + '>' + m[1] + '</a>'; }).join("") +
    '<hr class="rjd-menu-divider"/><button class="rjd-menu-logout" id="pp-menu-logout" type="button">Keluar</button></div></details></div></div>' +
    '<div class="lh-wrap" id="pp-wrap">' +
    '<div class="lh-kotak-login hidden" id="pp-login-box"><h2>Masuk dulu</h2><p>Halaman ini untuk staf produksi RJD Apparel. Cukup sekali: perangkat ini tetap masuk selama dipakai.</p>' +
    '<p class="lh-login-galat hidden" id="pp-login-pesan"></p><div id="pp-google-btn"></div></div>' +
    '<div class="lh-app hidden" id="pp-app"></div></div>';
  const frag = document.createDocumentFragment();
  while (div.firstChild) frag.appendChild(div.firstChild);
  document.body.insertBefore(frag, document.body.firstChild);
  const lapis = document.createElement("div"); lapis.id = "pp-lapis"; lapis.className = "lh-app"; document.body.appendChild(lapis);
  ppEl_("pp-nav-logout").addEventListener("click", ppLogout);
  ppEl_("pp-menu-logout").addEventListener("click", ppLogout);
}
function ppShow_(id) { ["pp-login-box", "pp-app"].forEach(function (x) { ppEl_(x).classList.toggle("hidden", x !== id); }); }

// ---------- sesi (pola Mesin; sesi perangkatnya diurus simpro-global.js) ----------
function ppBacaSesi_() {
  try { const raw = localStorage.getItem("db_session"); if (!raw) return null; const d = JSON.parse(raw); if (!d.exp || d.exp * 1000 <= Date.now()) return null; return d.token; } catch (e) { return null; }
}
function ppSimpanSesi_(token) {
  try { const p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); localStorage.setItem("db_session", JSON.stringify({ token: token, exp: p.exp })); } catch (e) { /* private mode */ }
}
function ppTampilLogin_(pesan) {
  ppShow_("pp-login-box");
  const p = ppEl_("pp-login-pesan"); p.textContent = pesan || ""; p.classList.toggle("hidden", !pesan);
  ppEl_("pp-nav-logout").classList.add("hidden");
  if (ppPasangTombolGoogle_() || ppEl_("pp-gsi")) return;
  const s = document.createElement("script");
  s.id = "pp-gsi"; s.src = "https://accounts.google.com/gsi/client"; s.async = true;
  s.onload = function () { if (!PP_ID_TOKEN) ppPasangTombolGoogle_(); };
  document.head.appendChild(s);
}
function ppHandleGoogleLogin(response) { PP_ID_TOKEN = response.credential; ppSimpanSesi_(response.credential); ppMulai(); }
function ppPasangTombolGoogle_() {
  if (typeof google === "undefined" || !google.accounts) return false;
  google.accounts.id.initialize({ client_id: PP_OAUTH_CLIENT_ID, callback: ppHandleGoogleLogin });
  const t = ppEl_("pp-google-btn"); if (t && !t.childNodes.length) google.accounts.id.renderButton(t, { theme: "outline", size: "large", width: 260 });
  return true;
}
function ppLogout() {
  PP_ID_TOKEN = null; try { localStorage.removeItem("db_session"); } catch (e) { /* private mode */ }
  if (typeof google !== "undefined" && google.accounts) google.accounts.id.disableAutoSelect();
  if (typeof ppKosongkan_ === "function") ppKosongkan_();
  ppTampilLogin_("");
}
function ppMulai() { if (typeof rjdJagaHalaman === "function") rjdJagaHalaman(PP_ID_TOKEN, PP_API_URL, ppMulaiIsi_); else ppMulaiIsi_(); }
function ppMulaiIsi_() { ppEl_("pp-nav-logout").classList.remove("hidden"); ppShow_("pp-app"); ppBuka_(); }

// ---------- API ----------
function ppKirim_(action, payload) {
  return fetch(PP_API_URL, { method: "POST", body: JSON.stringify({ idToken: PP_ID_TOKEN, action: action, payload: payload || {} }) })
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
const e = s => String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"), $ = s => document.querySelector(s), lebar = () => innerWidth >= 1000, A = n => Number(n || 0).toLocaleString("id-ID"), N = s => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
const G = { bawah: "m6 9 6 6 6-6", kiri: "m15 6-6 6 6 6", kanan: "m9 6 6 6-6 6", cari: "M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14M20 20l-4-4", tutup: "M6 6l12 12M18 6L6 18", geser: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" };
const ik = (n, u = 16) => `<svg aria-hidden="true" width="${u}" height="${u}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${n === "geser" ? 3 : 2}" stroke-linecap="round" stroke-linejoin="round"><path d="${G[n]}"/></svg>`;
const BL = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"], tg = t => t ? `${+t.slice(8, 10)} ${BL[t.slice(5, 7) - 1]} ${t.slice(0, 4)}` : "", setara = new Intl.Collator("id", { numeric: true }).compare;
const ukur = ct => ct !== "" && ct > 1, menit = r => (r.reduce((a, x) => a + (ukur(x.ct) ? x.ct : 0), 0) / 60).toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " menit", angka = ct => String(ct).replace(".", ","), detik = ct => ukur(ct) ? angka(ct) + " detik" : "belum diukur";
const kunci = (b, a, s) => [b, a, s].map(N).join("|"), kunciBaru = () => "pp-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10), besar = d => String(d).charAt(0).toUpperCase() + String(d).slice(1);

/* ---------- keadaan ----------
   D = isi server: D.b[kunci] = { k, br, ar, st, r: barisnya, t: tanggal terakhir, po: order berjalan yang memakainya }.  S.buka = barang yang dibuka; S.f = isian yang sedang diubah; S.md = kartu; S.pop = pilihan melayang; S.as = kiriman ke AppSheet: "", kirim, sampai, gagal, mati; S.asT = proses lama yang ditolak AppSheet, dibetulkan orang di sana */
const AWAL = () => ({ siap: false, muat: 0, galat: "", basi: "", tab: "barang", q: "", buka: "", rinci: {}, n: 40, nt: 60, fb: "", fd: "", fw: "", f: null, md: null, pop: null, kabar: "", kabarG: false, as: "", asG: "", asT: [], asN: 0, waktu: 0, sesi: 0 });
let S = AWAL(), D = { b: {}, a: [], perlu: [], divisi: [] }, NAMA = null, jejak = false, terkunci = false, uid = 0;

/* ---------- server ---------- */
function ppTerima_(d, hanya) {
  const K = d.kamus, B = {}; d.barang.forEach(x => { const k = kunci(...x); B[k] = { k, br: x[0], ar: x[1], st: x[2], r: [], t: "", urut: 0, po: [] }; });
  d.baris.forEach((x, i) => { const y = d.barang[x[0]], b = B[kunci(...y)], r = { id: x[1], d: K.d[x[2]], n: x[3], p: K.p[x[4]], ct: x[5], ol: K.o[x[6]], t: x[7], kira: x[8] === 1, b }; b.r.push(r); if (r.t >= b.t) { b.t = r.t; b.ol = r.ol; } b.urut = i; });
  Object.values(B).forEach(b => ppSusun_(b)); NAMA = null;
  if (hanya) { Object.keys(B).forEach(k => { B[k].po = (D.b[k] || {}).po || (D.perlu.find(x => x.k === k) || {}).po || []; B[k].urut = 1e9 + ++uid; D.b[k] = B[k]; }); D.perlu = D.perlu.filter(x => !D.b[x.k]); }
  else { D = { b: B, a: [], perlu: [], divisi: d.divisi, ubah: d.ubah, tarif: new Set(d.tarif || []), khusus: d.tarifKhusus || [] }; d.order.forEach(o => { const k = kunci(o.br, o.ar, o.st); if (B[k]) B[k].po = o.po; else D.perlu.push(Object.assign({ k }, o)); }); }
  D.a = Object.values(D.b).sort((x, y) => x.t < y.t ? 1 : x.t > y.t ? -1 : y.urut - x.urut);
}
const urutD = d => { const i = D.divisi.findIndex(x => N(x) === N(d)); return i === -1 ? 9 : i; };
function ppSusun_(b) { b.r.sort((x, y) => urutD2(x.d) - urutD2(y.d) || setara(N(x.d), N(y.d)) || (x.n || 0) - (y.n || 0)); b.belum = b.r.filter(x => !ukur(x.ct)).length; b.cari = N([b.br, b.ar, b.st].join(" ")); }
const urutD2 = d => { const i = ["sewing", "finishing", "cutting", "interlining"].indexOf(N(d)); return i === -1 ? 9 : i; };
const kelD = r => { const m = new Map(); r.forEach(x => { const k = N(x.d); m.has(k) ? m.get(k).push(x) : m.set(k, [x]); }); return [...m.values()]; };
function ppMuatAwal_() {
  const sesi = ++S.sesi; S.muat = 1; S.galat = S.basi = ""; ppGambar_();
  return ppKirim_("getPecahProses", {}).then(d => { if (sesi !== S.sesi) return; ppTerima_(d); if (S.as !== "kirim") { const a = d.appsheet || {}; S.as = a.antre ? "gagal" : ""; S.asG = a.g || ""; S.asT = a.tangan || []; S.asN = a.tanganN || 0; } S.siap = true; S.waktu = Date.now(); if (S.buka && !D.b[S.buka]) S.buka = ""; if (UW) UW[S.tab === "ukur" ? "muat" : "kirimSemua"](); }, g => { if (sesi === S.sesi) S[S.siap ? "basi" : "galat"] = g.message; }).then(() => { if (sesi !== S.sesi) return; S.muat = 0; ppGambar_(); });
}

/* ---------- potongan kecil ---------- */
const pil = (a, isi, on) => `<button type="button" class="lh-pil${on ? " lh-on" : ""}" data-pp="pop" data-v="${a}" aria-haspopup="true"><span>${e(isi)}</span>${ik("bawah")}</button>`, kosong = (t, k) => `<div class="lh-ksg"><b>${t}</b>${k || ""}</div>`;
const bArt = b => [b.br, b.ar].filter(Boolean).join(", "), nPO = id => { const i = String(id).indexOf("/"); return i === -1 ? id : id.slice(i + 1) || id; }, pakai = b => b.po.map(p => `${nPO(p[0])}, ${A(p[1])} pcs`).join("; ");
const saring = () => { const q = N(S.q).split(" ").filter(Boolean); return D.a.filter(b => q.every(x => b.cari.includes(x))); };

/* ---------- tab Per barang ---------- */
const barisB = b => `<button type="button" class="lh-r${lebar() && S.buka === b.k ? " lh-pilih" : ""}" data-pp="buka" data-v="${e(b.k)}"><b>${e(b.st || b.ar)}</b><i>${b.r.length} proses</i>${ik("kanan")}<small>${e(bArt(b))}</small><small${b.belum ? ' class="pp-kun"' : ""}>${b.belum ? b.belum + " belum diukur" : menit(b.r)}</small></button>`;
function daftar() {
  const a = saring(), perlu = S.q ? D.perlu.filter(x => N(S.q).split(" ").every(q => N([x.br, x.ar, x.st].join(" ")).includes(q))) : D.perlu;
  return (perlu.length ? `<div class="lh-kartu" id="pp-perlu"><div class="lh-kj"><h2 class="lh-kun">${perlu.length} barang belum punya pecah proses</h2><span>order berjalan</span></div>${perlu.map(x => `<div class="pp-perlu"><div><b>${e(x.st || x.ar)}</b><small>${e(bArt(x))}<br>${e(pakai(x))}</small></div>${D.ubah ? `<button type="button" class="lh-btn" data-pp="buat" data-v="${e(x.k)}">Buat</button>` : ""}</div>`).join("")}</div>` : "") +
    `<div class="lh-kartu" id="pp-daftar"><div class="lh-kj"><h2>${A(a.length)} barang</h2><span>terbaru dulu</span></div>${a.length ? a.slice(0, S.n).map(barisB).join("") : kosong(S.q ? "Tidak ada yang cocok" : "Belum ada pecah proses", S.q ? "Coba kata lain." : "")}${a.length > S.n ? `<button type="button" class="lh-lagi" data-pp="lagi">Tampilkan ${Math.min(40, a.length - S.n)} barang lagi</button>` : ""}</div>`;
}
function rincian(b) {
  const L = lebar(), POT = 12;
  return `<div class="lh-kartu" id="pp-rinci"><div class="lh-kj"><h2>${e(b.st || b.ar)}</h2><span>${b.belum === b.r.length ? "" : menit(b.r) + " per pcs"}</span></div><p class="pp-kcl">${e(bArt(b))}. ${b.po.length ? `Dipakai ${b.po.length} order berjalan: ${e(pakai(b))}.` : "Tidak sedang dipakai order berjalan."}${b.belum ? ` <span class="lh-kun">${b.belum} proses belum diukur waktunya.</span>` : ""}</p>` +
    kelD(b.r).map(r => { const d = N(r[0].d), semua = L || S.rinci[d] || r.length <= POT + 2; return `<div class="lh-g"><b>${e(besar(r[0].d || "Tanpa divisi"))}</b><span>${r.length} proses${r.some(x => ukur(x.ct)) ? ", " + menit(r) : ""}</span></div><ol class="pp-dua">${(semua ? r : r.slice(0, POT)).map((x, i) => `<li class="pp-pr"><span>${i + 1}</span><span>${e(x.p)}</span><i${ukur(x.ct) ? "" : ' class="lh-kun"'}>${detik(x.ct)}</i></li>`).join("")}</ol>${semua ? "" : `<button type="button" class="lh-lagi" data-pp="semua" data-v="${e(d)}">Tampilkan ${r.length - POT} proses lagi</button>`}`; }).join("") +
    `<div class="pp-kaki">${D.ubah ? `<button type="button" class="lh-btn pp-ut" data-pp="ubah" data-v="${e(b.k)}">Ubah</button><button type="button" class="lh-btn" data-pp="salinke" data-v="${e(b.k)}">Salin ke barang lain</button>` : ""}<button type="button" class="lh-tt" data-pp="riwayat" data-v="${e(b.k)}">Riwayat</button></div><p class="lh-ket">Diisi ${e(b.ol || "-")}${b.t ? ", " + tg(b.t) : ""}.</p></div>`;
}
function tabBarang() {
  const b = D.b[S.buka], L = lebar(); if (!L) return b ? `<button type="button" class="lh-bal" data-pp="tutupb">${ik("kiri")} Semua barang</button>${rincian(b)}` : daftar();
  return `<div class="lh-dk"><div class="lh-kiri">${daftar()}</div>${b ? rincian(b) : D.a.length ? '<div class="lh-kartu">' + kosong("Pilih barangnya", "Daftar prosesnya tampil di sini.") + "</div>" : ""}</div>`;
}

/* ---------- tab Tabel ---------- */
const FW = { "": "Waktu: semua", ada: "Sudah diukur", belum: "Belum diukur" };
function barisT() { const q = N(S.q).split(" ").filter(Boolean), o = []; D.a.forEach(b => { if (S.fb && b.br !== S.fb) return; b.r.forEach(x => { if (S.fd && N(x.d) !== S.fd) return; if (S.fw && (S.fw === "ada") !== ukur(x.ct)) return; if (q.length) { const c = b.cari + " " + N(x.p) + " " + N(x.d); if (!q.every(y => c.includes(y))) return; } o.push(x); }); }); return o; }
function ppTabTabel_() {
  const r = barisT(), L = lebar(), K = L ? [["Brand", 11], ["Artikel", 11], ["Style", 19], ["Divisi", 10], ["No", 5, 1], ["Proses", 25], ["Detik", 8, 1], ["Diisi", 11]] : [["Proses", 190], ["Detik", 62, 1], ["No", 46, 1], ["Divisi", 88], ["Style", 190], ["Artikel", 130], ["Brand", 120], ["Diisi", 110]];
  const sel = x => ({ Brand: e(x.b.br), Artikel: e(x.b.ar), Style: e(x.b.st), Divisi: e(besar(x.d)), No: e(x.n), Proses: e(x.p), Detik: ukur(x.ct) ? angka(x.ct) : '<span class="lh-kun">belum</span>', Diisi: tg(x.t) });
  return `<div class="lh-kartu"><div class="lh-kj"><h2>${A(r.length)} proses</h2><span>${A(new Set(r.map(x => x.b)).size)} barang</span></div>${!r.length ? kosong("Tidak ada yang cocok", "Coba kata lain atau lepas saringannya.") : `<div class="lh-gsr"><table class="pp-tb"${L ? "" : ` style="width:${K.reduce((a, k) => a + k[1], 0)}px"`}><colgroup>${K.map(k => `<col style="width:${k[1]}${L ? "%" : "px"}">`).join("")}</colgroup><thead><tr>${K.map(k => `<th scope="col" class="${k[2] ? "lh-k" : ""}">${k[0]}</th>`).join("")}</tr></thead><tbody>${r.slice(0, S.nt).map(x => { const s = sel(x); return `<tr data-pp="daritabel" data-v="${e(x.b.k)}" tabindex="0">${K.map(k => `<td class="${k[2] ? "lh-k" : ""}${k[0] === "Proses" ? " lh-lbg" : ""}">${s[k[0]]}</td>`).join("")}</tr>`; }).join("")}</tbody></table></div>${r.length > S.nt ? `<button type="button" class="lh-lagi" data-pp="lagit">Tampilkan ${Math.min(100, r.length - S.nt)} baris lagi</button>` : ""}`}</div>`;
}
const pilihan = k => ({ fb: () => [["", "Semua brand"]].concat([...new Set(D.a.map(b => b.br))].filter(Boolean).sort(setara).map(v => [v, v])), fd: () => [["", "Semua divisi"]].concat([...new Set(D.a.flatMap(b => b.r.map(x => N(x.d))))].filter(Boolean).sort((x, y) => urutD(x) - urutD(y)).map(v => [v, besar(v)])), fw: () => Object.keys(FW).map(v => [v, FW[v]]) })[k]();

/* ---------- mengisi ----------
   S.f = { k, br, ar, st, baru, dari: yang ada di layar saat dibuka, isi: [{ u, id, d, p, ct (tulisan di kotaknya), as: baris aslinya }], d: divisi yang tampil, gantung: kiriman yang belum jelas sampai atau tidak }
   Kotak isiannya tidak pernah digambar ulang selama diketik; yang berubah hanya saran dan keterangan tarifnya. */
const tulisCt = ct => ukur(ct) ? angka(ct) : "", isiBaru = (d, p, ct) => ({ u: ++uid, id: "", d, p: p || "", ct: ct || "", as: null });
function bukaForm(b, isi) {
  const ada = D.b[b.k] || D.b[kunci(b.br, b.ar, b.st)], r = ada ? ada.r : [];
  S.f = { k: ada ? ada.k : kunci(b.br, b.ar, b.st), br: (ada || b).br, ar: (ada || b).ar, st: (ada || b).st, baru: !ada, po: (ada || b).po || [], dari: r.map(x => [x.id, x.d, x.n, x.p, x.ct]), isi: r.map(x => ({ u: ++uid, id: x.id, d: x.d, p: x.p, ct: tulisCt(x.ct), as: x })).concat(isi || []), d: "sewing", idp: kunciBaru(), kirim: false, galat: "", gantung: null };
  if (!S.f.isi.some(x => N(x.d) === "sewing") && S.f.isi.length) S.f.d = N(S.f.isi[0].d); if (!S.f.isi.length) S.f.isi.push(isiBaru("Sewing")); S.f.awal = sidik(); if (isi && isi.length) S.f.awal = ""; S.md = null; S.kabar = ""; ppGambar_(); scrollTo(0, 0);
}
const terisi = () => S.f.isi.filter(x => x.p.trim() || x.ct.trim()), rapiCt = t => { const v = Number(t.trim().replace(",", ".")); return !t.trim() || isNaN(v) ? t.trim() : angka(v); }, sidik = () => JSON.stringify(terisi().map(x => [x.id, N(x.d), x.p.trim(), rapiCt(x.ct)])), berubah = () => !!S.f && (S.f.awal !== sidik() || !!S.f.gantung);
const divF = () => { const a = D.divisi.map(N); S.f.isi.forEach(x => { if (!a.includes(N(x.d))) a.push(N(x.d)); }); return a; }, namaD = d => D.divisi.find(x => N(x) === d) || (S.f.isi.find(x => N(x.d) === d) || {}).d || d;
/** Nama proses yang pernah dipakai: NAMA[divisi][nama] = { p: ejaan terbanyak, n: berapa barang } */
function kamusNama() {
  if (NAMA) return NAMA; NAMA = {}; D.a.forEach(b => b.r.forEach(x => { const d = NAMA[N(x.d)] = NAMA[N(x.d)] || {}, k = N(x.p), y = d[k] = d[k] || { e: {}, b: new Set() }; y.e[x.p] = (y.e[x.p] || 0) + 1; y.b.add(b.k); }));
  Object.values(NAMA).forEach(d => Object.keys(d).forEach(k => { const y = d[k]; d[k] = { k, p: Object.keys(y.e).sort((a, b) => y.e[b] - y.e[a])[0], n: y.b.size }; })); return NAMA;
}
function saran(d, q) { const t = N(q), w = t.split(" ").filter(Boolean); if (t.length < 2) return []; return Object.values(kamusNama()[d] || {}).filter(x => w.every(y => x.k.includes(y))).sort((a, b) => (b.k === t) - (a.k === t) || b.k.startsWith(t) - a.k.startsWith(t) || b.n - a.n).slice(0, 5); }
const adaTarif = (d, p) => { const k = N(d) + "|" + N(p), f = S.f; return D.tarif.has(k) || D.khusus.some(t => t[0] === k && (!t[1] || t[1] === N(f.br)) && (!t[2] || t[2] === N(f.ar)) && (!t[3] || t[3] === N(f.st))); };
const tarifT = x => !x.p.trim() ? "" : adaTarif(x.d, x.p) ? "sudah ada tarif" : "belum ada tarif";
const barisF = (x, i) => `<div class="pp-ub" data-u="${x.u}"><button type="button" class="pp-gr" aria-label="Geser proses ${i + 1}, atau tekan panah atas dan bawah">${ik("geser")}</button><span class="pp-no">${i + 1}</span><input class="pp-is" data-m="p" value="${e(x.p)}" maxlength="150" placeholder="Nama proses" aria-label="Nama proses ${i + 1}" autocomplete="off" autocapitalize="sentences" enterkeyhint="next"><input class="pp-is pp-dt" data-m="ct" value="${e(x.ct)}" maxlength="7" inputmode="decimal" placeholder="detik" aria-label="Waktu proses ${i + 1} dalam detik" autocomplete="off" enterkeyhint="next"><span class="pp-tf${tarifT(x)[0] === "b" ? " lh-kun" : ""}">${tarifT(x)}</span><button type="button" class="pp-hp" data-pp="buang" data-v="${x.u}" aria-label="Buang proses ${i + 1}">${ik("tutup")}</button></div>`;
const isiD = () => S.f.isi.filter(x => N(x.d) === S.f.d);
const tabsF = () => `<div class="lh-tbs pp-td" role="tablist">${divF().map(d => { const n = terisi().filter(x => N(x.d) === d).length; return `<button type="button" role="tab" data-pp="div" data-v="${e(d)}" aria-selected="${S.f.d === d}">${e(besar(namaD(d)))}${n ? ` <small>${n}</small>` : ""}</button>`; }).join("")}</div>`;
const kakiF = () => { const f = S.f, a = terisi(), t = a.filter(x => x.p.trim() && !adaTarif(x.d, x.p)).length; return `${f.galat ? `<p class="lh-red" role="alert">${e(f.galat)}</p>` : ""}<div class="pp-kaki"><span class="pp-kcl">${a.length} proses. Waktu boleh diisi nanti.${t ? ` <span class="lh-kun">${t} belum ada tarif borongan.</span>` : ""}</span><button type="button" class="lh-btn pp-ut" data-pp="simpan" ${f.kirim ? "disabled" : ""}>${f.kirim ? "Menyimpan..." : "Simpan"}</button></div>`; };
function form() {
  const f = S.f; return `<button type="button" class="lh-bal" data-pp="batal">${ik("kiri")} Batal</button><div class="lh-kartu pp-form" id="pp-form"><div class="lh-kj"><h2>${e(f.st || f.ar)}</h2><span>${f.baru ? "pecah proses baru" : "mengubah"}</span></div><p class="pp-kcl">${e(bArt(f))}.${f.po.length ? " " + e(pakai(f)) + "." : ""}</p><div class="pp-kaki pp-alat"><button type="button" class="lh-pil" data-pp="salindari">Salin dari barang lain</button><button type="button" class="lh-pil" data-pp="tempel">Tempel dari Excel</button></div>` +
    `<div id="pp-ftabs">${tabsF()}</div><div class="pp-kpl"><span></span><span></span><span>Nama proses</span><span>Waktu (detik)</span><span>Tarif borongan</span><span></span></div><div id="pp-fisi">${isiD().map(barisF).join("")}</div><button type="button" class="lh-lagi" data-pp="tambah">+ Tambah proses</button><div id="pp-fkaki">${kakiF()}</div></div>`;
}
function segarF(semua) { if (!S.f) return; pasang(ppEl_("pp-ftabs"), tabsF()); if (semua) { tutupSaran(); const w = ppEl_("pp-fisi"); w.innerHTML = isiD().map(barisF).join(""); } pasang(ppEl_("pp-fkaki"), kakiF()); }
const barisU = u => $(`#pp-fisi [data-u="${u}"]`), fokusU = (u, m) => { const b = barisU(u), x = b && b.querySelector(`[data-m=${m || "p"}]`); if (x) { x.focus(); x.select(); } };
function tambah(sesudah) { const f = S.f, x = isiBaru(namaD(f.d)); if (sesudah) f.isi.splice(f.isi.indexOf(sesudah) + 1, 0, x); else f.isi.push(x); segarF(true); fokusU(x.u); }
/** Tulisan dari Excel: satu baris satu proses. Kolom angka terakhir sesudah namanya = detik; nomor urut di depan dilewati. */
function baca(teks) {
  return String(teks).replace(/\r/g, "").split("\n").map(b => { const k = b.split("\t").map(x => x.trim()), i = k.findIndex(x => /[a-z]/i.test(x)); if (i === -1) return null; const a = k.slice(i + 1).filter(x => /^\d+([.,]\d+)?$/.test(x)), ct = a.length ? a[a.length - 1] : "", v = Number(ct.replace(",", ".")); return { p: k[i].replace(/^\d+[.)]\s*/, "").slice(0, 150), ct: v > 1 && v <= 7200 ? ct.replace(".", ",") : "" }; }).filter(Boolean);
}
/** Menambahkan daftar; yang namanya sudah ada di divisi itu dilewati. sesudah = baris tempat menempel. waktu = true: proses yang sudah ada dan waktunya
    masih kosong diisi waktu dari daftar; yang sudah terisi tidak pernah ditimpa. -> [masuk, dilewati, waktu yang diisikan] */
function ppMasukkan_(a, sesudah, waktu) {
  const f = S.f; let i = sesudah ? f.isi.indexOf(sesudah) + 1 : f.isi.length, n = 0, l = 0, w = 0; f.isi.filter(x => !x.p.trim() && !x.ct.trim()).forEach(x => { if (x === sesudah) return; const j = f.isi.indexOf(x); f.isi.splice(j, 1); if (j < i) i--; });
  a.forEach(x => { const d = x.d || namaD(f.d); const ada = f.isi.find(y => N(y.d) === N(d) && N(y.p) === N(x.p)); if (ada) { if (waktu && x.ct && !ada.ct.trim()) { ada.ct = x.ct; w++; } else l++; return; } if (sesudah && !sesudah.p.trim() && !n) { sesudah.p = x.p; sesudah.ct = x.ct; n++; return; } f.isi.splice(i++, 0, isiBaru(d, x.p, x.ct)); n++; });
  if (!f.isi.length) f.isi.push(isiBaru(namaD(f.d))); if (!isiD().length) f.d = N(f.isi[0].d); f.galat = ""; return [n, l, w];
}
let SR = null;   // saran yang terbuka: { u, a: daftarnya, i: yang disorot }
function tutupSaran() { const x = $(".pp-srn"); if (x) x.remove(); SR = null; }
function gambarSaran(x) {
  tutupSaran(); const a = saran(N(x.d), x.p), b = barisU(x.u); if (!b || !x.p.trim() || x.p.trim().length < 2 || (a.length === 1 && a[0].k === N(x.p))) return; SR = { u: x.u, a, i: -1 };
  const baru = !a.some(y => y.k === N(x.p)); b.insertAdjacentHTML("beforeend", `<div class="pp-srn" role="listbox">${a.map((y, i) => `<div role="option" data-s="${i}"><em>${e(y.p)}</em><span>${y.n} barang${adaTarif(x.d, y.p) ? "" : ", belum ada tarif"}</span></div>`).join("")}${baru ? `<p>Nama baru: \u201C${e(x.p.trim())}\u201D${adaTarif(x.d, x.p) ? "" : ", belum ada tarif"}</p>` : ""}</div>`);
}
function pilihSaran(i) { const x = S.f.isi.find(y => y.u === SR.u), y = SR.a[i]; if (!x || !y) return; x.p = y.p; const b = barisU(x.u); b.querySelector("[data-m=p]").value = y.p; tutupSaran(); tarifB(x); segarF(); fokusU(x.u, "ct"); }
function tarifB(x) { const t = barisU(x.u).querySelector(".pp-tf"), s = tarifT(x); t.textContent = s; t.classList.toggle("lh-kun", s[0] === "b"); }
function pindah(x, n) { const a = isiD(), i = a.indexOf(x), j = Math.max(0, Math.min(a.length - 1, n)); if (i === j) return; const f = S.f.isi, t = a[j]; f.splice(f.indexOf(x), 1); f.splice(f.indexOf(t) + (j > i ? 1 : 0), 0, x); }

function salahF() {
  const lihat = {}; for (const x of terisi()) {
    const v = x.ct.trim() === "" ? null : Number(x.ct.trim().replace(",", ".")), sebab = !x.p.trim() ? "Ada waktu yang belum ada nama prosesnya." : v !== null && isNaN(v) ? `Waktu ${x.p.trim()} harus angka, dalam detik.` : v !== null && (v <= 1 || v > 7200) ? `Waktu ${x.p.trim()} antara 2 dan 7.200 detik. Belum diukur? Kosongkan saja.` : "", k = N(x.d) + "|" + N(x.p), lama = x.as && N(x.as.p) === N(x.p);
    if (sebab) return [x, sebab]; if (k in lihat && !(lama && lihat[k])) return [x, `${x.p.trim()} tertulis dua kali di ${namaD(N(x.d))}.`]; lihat[k] = lama && lihat[k] !== false;
  }
  return terisi().length ? null : [S.f.isi[0], "Isi paling sedikit satu proses."];
}
function ppSimpan_(yakin) {
  const f = S.f; if (f.kirim) return; const s = salahF(); if (s) { f.galat = s[1]; if (N(s[0].d) !== f.d) { f.d = N(s[0].d); segarF(true); } else segarF(); fokusU(s[0].u, /^Waktu/.test(s[1]) ? "ct" : "p"); return; }
  const a = terisi(), hapus = f.dari.filter(r => !a.some(x => x.id === r[0])).length, ganti = a.filter(x => x.as && N(x.as.p) !== N(x.p)).length;
  if (!yakin && !f.gantung && f.po.length && (hapus || ganti)) {
    rjdKartu_({ judul: "Order ini sedang berjalan", siapa: e(f.st || f.ar) + ", " + e(pakai(f)), ket: [hapus && hapus + " proses dibuang", ganti && ganti + " proses diganti namanya"].filter(Boolean).join(" dan ") + ". Laporan harian yang sudah dicatat dengan nama lamanya tidak ikut berubah, jadi tidak lagi terhitung di proses yang baru.", tombol: "Tetap simpan", utama: true, kirim: () => { setTimeout(() => ppSimpan_(true), 0); return Promise.resolve(true); } }); return;
  }
  // kiriman yang putus dikirim ulang persis sama dulu; kalau isiannya sudah diubah lagi, sisanya disimpan sesudahnya
  const k = f.gantung || { b: { idPermintaan: f.idp, barang: [f.br, f.ar, f.st], dari: f.dari, isi: a.map(x => [x.id, x.d, x.p.trim(), x.as && x.ct.trim() === tulisCt(x.as.ct) ? x.as.ct : x.ct.trim()]) }, u: a.map(x => x.u) }, sesi = S.sesi; f.gantung = k; f.kirim = true; f.galat = ""; segarF();
  ppKirim_("simpanPecahProses", k.b).then(d => {
    if (sesi !== S.sesi && !S.siap) return; ppTerima_(d, true); f.kirim = false; f.gantung = null; const b = D.b[f.k]; if (S.f !== f) { ppGambar_(); return; }
    k.b.isi.forEach((r, i) => { const x = f.isi.find(y => y.u === k.u[i]), y = b.r.find(z => (r[0] ? z.id === r[0] : N(z.d) === N(r[1]) && N(z.p) === N(r[2]))); if (x && y) { x.id = y.id; x.as = y; } });
    f.dari = b.r.map(x => [x.id, x.d, x.n, x.p, x.ct]); f.idp = kunciBaru(); f.awal = JSON.stringify(k.b.isi.map((r, i) => { const x = f.isi.find(y => y.u === k.u[i]); return [x ? x.id : "", N(r[1]), r[2], tulisCt(ppAngkaKe_(r[3]))]; }));
    if (f.awal !== sidik()) { f.baru = false; ppSimpan_(true); return; }
    S.f = null; S.buka = b.k; S.tab = "barang"; S.rinci = {}; const lama = d.tetap && !k.putus; S.kabarG = false; S.kabar = lama ? "Tidak ada yang berubah." : "Tersimpan."; ppGambar_(); scrollTo(0, 0); if (!lama) { ppKirimAs_(); if (b.po.length) ppTerapkan_(); }
  }, g => { f.kirim = false; const putus = /terputus|tidak terbaca/.test(g.message); if (putus) k.putus = true; else f.gantung = null; f.galat = putus ? g.message + " Isiannya masih utuh. Tekan Simpan sekali lagi." : g.message; if (S.f === f) segarF(); }).then(null, x => { f.kirim = false; f.galat = "Sudah terkirim, tetapi layarnya gagal digambar. Muat ulang halamannya."; if (S.f === f) segarF(); throw x; });
}
const ppAngkaKe_ = v => v === "" ? "" : Number(String(v).replace(",", "."));
function ppTerapkan_() {
  const dasar = S.kabar; S.kabar = dasar + " Pilihan proses di form laporan SIMPRO sedang diperbarui."; ppGambar_();
  ppKirim_("terapkanPecahProses", {}).then(() => { S.kabar = "Tersimpan. Pilihan proses di form laporan SIMPRO sudah diperbarui."; }, () => { S.kabarG = true; S.kabar = "Tersimpan, tetapi pilihan proses di form laporan SIMPRO belum bisa diperbarui sekarang. Menyusul sendiri besok pukul 06.00."; }).then(() => { if (S.siap) ppGambar_(); });
}
/** Ke AppSheet database. Gagal tidak membatalkan simpanannya: server mengulang tiap jam, dan tandanya tampil terus di halaman sampai terkirim. */
let asKe = 0;
function ppKirimAs_() {
  const ke = ++asKe, s = S; s.as = "kirim"; s.asG = ""; s.asT = []; s.asN = 0; ppGambar_();
  ppKirim_("kirimPecahAppSheet", {}).then(d => [!d.pasang ? "mati" : d.sampai ? "sampai" : "gagal", d.sebab, d], g => ["gagal", g.message, {}]).then(([a, g, d]) => { if (ke !== asKe || S !== s) return; s.as = a; s.asG = g || ""; s.asT = d.tangan || []; s.asN = d.tanganN || 0; if (s.siap) ppGambar_(); });
}
/** Proses lama tidak bisa diubah AppSheet dari luar (pecah-appsheet.js, ppaKirim_), jadi disebut satu per satu lengkap dengan ID-nya untuk dibetulkan di databasenya. */
const nilaiAs = (k, v) => k === "Cycle Time" ? angka(+v) + " detik" : v, tanganAs = () => !S.asT.length ? "" : `<div class="pp-tangan"><p>Betulkan langsung di AppSheet: Data, DB Pecah Proses, View data source. Cocokkan ID-nya dulu.</p><ul>${S.asT.map(([j, st, dv, p, id, u]) =>
  `<li><b>${e(p)}</b><small>${e(st)}, ${e(besar(dv))}, ID ${e(id)}</small>${j === "hapus" ? "Hapus barisnya" : u.map(([k, a, b]) => `${e(k)} ${e(nilaiAs(k, a))} jadi <b>${e(nilaiAs(k, b))}</b>`).join(", ")}</li>`).join("")}</ul>${S.asN > S.asT.length ? `<p>Masih ada ${S.asN - S.asT.length} lagi. Muncul sesudah yang ini dibetulkan.</p>` : ""}</div>`;
const isiAs = () => ({ kirim: "Sedang dikirim ke AppSheet.", sampai: "Sudah sampai di AppSheet. Di HP operator muncul sesudah aplikasinya sync.", mati: "Belum dikirim ke AppSheet: sambungannya belum dipasang.", gagal: `Ada perubahan yang belum sampai ke AppSheet.${S.asG ? " " + e(S.asG) : ""} ${S.asT.length ? "Sesudah dibetulkan, tekan Kirim sekarang." : "Dikirim ulang sendiri tiap jam."} <button type="button" class="lh-tt" data-pp="kirimas">Kirim sekarang</button>${tanganAs()}` })[S.as] || "";

/* ---------- kartu ---------- */
const kepalaMd = (j, k) => `<header><div><h2>${e(j)}</h2>${k ? `<p>${e(k)}</p>` : ""}</div><button type="button" class="lh-ttp" data-pp="tutup" aria-label="Tutup">${ik("tutup", 18)}</button></header>`, bungkus = (j, k, isi) => `<div class="lh-ov" data-pp="luar"><section class="lh-md" role="dialog" aria-modal="true" aria-label="${e(j)}">${kepalaMd(j, k)}${isi}</section></div>`;
const kotakMd = p => `<div class="pp-pd"><label class="lh-cari">${ik("cari")}<input id="pp-qm" type="search" autocomplete="off" placeholder="${p}" aria-label="${p}" value="${e(S.md.q || "")}"></label></div>`;
function isiPilih() {
  const m = S.md, q = N(m.q).split(" ").filter(Boolean), a = D.a.filter(b => b.k !== S.f.k && q.every(x => b.cari.includes(x))), mirip = b => { const t = N(S.f.st).split(" "); return t.filter(x => x.length > 2 && N(b.st).split(" ").includes(x)).length; }; if (!q.length) a.sort((x, y) => mirip(y) - mirip(x));
  return a.slice(0, 40).map(b => `<button type="button" class="lh-r${m.v === b.k ? " lh-pilih" : ""}" data-pp="pilihb" data-v="${e(b.k)}" aria-pressed="${m.v === b.k}"><b>${e(b.st || b.ar)}</b><i>${b.r.length} proses</i><small>${e(bArt(b))}</small><small>${kelD(b.r).map(r => besar(r[0].d) + " " + r.length).join(", ")}</small></button>`).join("") || kosong("Tidak ada yang cocok", "Coba kata lain.");
}
const isiTujuan = () => { const q = N(S.md.q); return D.perlu.filter(x => N([x.br, x.ar, x.st].join(" ")).includes(q)).map(x => `<button type="button" class="lh-r" data-pp="tujuan" data-v="${e(x.k)}"><b>${e(x.st || x.ar)}</b><i></i>${ik("kanan")}<small>${e(bArt(x))}</small><small>${e(pakai(x))}</small></button>`).join(""); };
const RJ = { Tambah: "ditambah", Ubah: "diubah", Hapus: "dibuang" };
function isiRiwayat(m) {
  if (m.galat) return `<div class="lh-ksg" role="alert"><b>Riwayatnya belum bisa dimuat</b>${e(m.galat)}</div>`; if (!m.d) return '<div class="lh-ksg lh-muat" role="status"><b>Memuat riwayat</b><i></i></div>'; if (!m.d.riwayat.length) return kosong("Belum pernah diubah lewat SIMPRO", "Yang tercatat di sini hanya perubahan sejak halaman ini dipakai.");
  const satu = x => { const [j, d, n, p, ct, dl, nl, pl, cl] = x; if (j === "Tambah") return `<b>${e(p)}</b> ditambah${ukur(ct) ? ", " + detik(ct) : ""}`; if (j === "Hapus") return `<b>${e(pl)}</b> dibuang${ukur(cl) ? ", waktunya " + detik(cl) : ""}`; const u = []; if (N(d) !== N(dl)) u.push(`dari ${e(dl)} ke ${e(d)}`); if (p !== pl) u.push(`dulu bernama ${e(pl)}`); if (ct !== cl) u.push(`${detik(cl)} jadi ${detik(ct)}`); if (n !== nl && !u.length) return ""; if (!u.length) u.push("waktunya sekarang dari hasil ukur"); return `<b>${e(p)}</b> ${u.join(", ")}`; };
  return m.d.riwayat.map(s => { const a = s.dari ? [`${s.isi.length} proses disalin dari ${e(s.dari)} saat namanya diganti di Edit PO`] : s.isi.map(satu).filter(Boolean), g = s.isi.filter(x => x[0] === "Ubah" && !satu(x)).length; return `<div class="lh-g"><b>${e(s.o)}</b><span>${tg(s.w)} ${e(s.w.slice(11, 16).replace(":", "."))}</span></div><ul class="pp-rw">${a.map(x => `<li>${x}</li>`).join("")}${g ? `<li>Urutan ${g} proses digeser</li>` : ""}</ul>`; }).join("");
}
/** Centang waktu, sama untuk kedua arah menyalin. Sampai 31 Des 2026 hanya ada di "Salin dari barang lain"; arah sebaliknya diam-diam membuang waktunya. */
const centangWaktu = (m, b) => { const n = b ? b.r.filter(x => ukur(x.ct)).length : 0; return `<label class="pp-ck"><input type="checkbox" id="pp-ikut" ${m.ikut ? "checked" : ""}><span>Salin waktunya juga<small>${b ? `${n} dari ${b.r.length} proses sudah ada waktunya. ` : ""}Tidak dicentang: hanya nama dan urutannya, waktunya diukur lagi.</small></span></label>`; };
function ppKartu_() {
  const m = S.md; if (!m) return "";
  if (m.j === "riwayat") { const b = D.b[m.k]; return b ? bungkus("Riwayat perubahan", [b.st, bArt(b)].join(", "), `<div class="lh-bd">${isiRiwayat(m)}</div>`) : ""; }
  if (m.j === "salin") return bungkus("Salin dari barang lain", "untuk " + (S.f.st || S.f.ar), kotakMd("Cari barang") + `<div class="lh-bd" id="pp-pilih">${isiPilih()}</div><div class="pp-pd pp-ats">${centangWaktu(m, D.b[m.v])}</div><div class="pp-kaki"><button type="button" class="lh-btn" data-pp="tutup">Batal</button><button type="button" class="lh-btn pp-ut" data-pp="salinya" ${m.v ? "" : "disabled"}>${m.v ? `Salin ${D.b[m.v].r.length} proses` : "Pilih barangnya"}</button></div>`);
  if (m.j === "tempel") return bungkus("Tempel dari Excel", "masuk ke " + besar(namaD(S.f.d)), `<div class="pp-pd"><p class="pp-kcl0">Satu baris satu proses. Kolom pertama namanya, kolom berikutnya waktunya dalam detik (boleh tidak ada).</p><textarea id="pp-tempel" rows="9" aria-label="Tempel di sini" placeholder="Jahit bahu&#9;55&#10;Pasang kerah&#9;164">${e(m.t || "")}</textarea><p class="pp-kcl0" id="pp-tket"></p></div><div class="pp-kaki"><button type="button" class="lh-btn" data-pp="tutup">Batal</button><button type="button" class="lh-btn pp-ut" data-pp="tempelya">Masukkan</button></div>`);
  /* barang tujuan: buat baru, atau salinan dari barang lain */
  const dl = (k, f) => `<datalist id="pp-dl-${k}">${[...new Set(D.a.map(f))].filter(Boolean).sort(setara).map(v => `<option value="${e(v)}">`).join("")}</datalist>`, t = isiTujuan(), as = m.dari && D.b[m.dari];
  return bungkus(as ? "Salin ke barang lain" : "Pecah proses baru", as ? `${as.r.length} proses dari ${as.st || as.ar}` : "Untuk barang yang mana?", `${as ? `<div class="pp-pd pp-atas">${centangWaktu(m, as)}</div>` : ""}<div class="lh-bd">${t ? `<div class="lh-g"><b>Order berjalan yang belum punya</b><span></span></div>${t}` : ""}<div class="lh-g"><b>${t ? "Atau tulis barangnya" : "Tulis barangnya"}</b><span></span></div><div class="pp-pd"><label class="pp-lb">Brand<input class="pp-is" id="pp-br" list="pp-dl-br" autocomplete="off" maxlength="120" value="${e(m.br || (as ? as.br : ""))}"></label><label class="pp-lb">Artikel<input class="pp-is" id="pp-ar" autocomplete="off" maxlength="120" value="${e(m.ar || "")}"></label><label class="pp-lb">Style<input class="pp-is" id="pp-st" autocomplete="off" maxlength="120" value="${e(m.st || "")}"></label>${dl("br", b => b.br)}<p class="pp-kcl0">Tulis persis seperti di ordernya nanti, supaya tersambung sendiri.</p><p class="lh-red" role="alert" id="pp-tg"></p></div></div><div class="pp-kaki"><button type="button" class="lh-btn" data-pp="tutup">Batal</button><button type="button" class="lh-btn pp-ut" data-pp="tulis">Lanjut</button></div>`);
}
const kartuPop = () => !S.pop ? "" : `<div class="lh-pop" style="left:${S.pop.x}px;top:${S.pop.y}px">${pilihan(S.pop.k).map(([v, t]) => `<button type="button" data-pp="set" data-v="${e(v)}" aria-pressed="${S[S.pop.k] === v}"><span>${e(t)}</span></button>`).join("")}</div>`;
const salinan = (b, ikut) => b.r.map(x => ({ d: x.d, p: x.p, ct: ikut ? tulisCt(x.ct) : "" }));

/* ---------- menggambar ---------- */
const pasang = (el, h) => { if (el && el.__pp !== h) { el.innerHTML = h; el.__pp = h; } };
function ppGambar_() {
  const app = ppEl_("pp-app"); if (!app) return;
  if (!ppEl_("pp-isi")) app.innerHTML = '<div class="pp-jd" id="pp-jd"><div class="lh-jdl"><h1>Pecah Proses</h1><p id="pp-kabar"></p></div><div id="pp-buat"></div></div><div id="pp-tabs"></div><p id="pp-pesan" role="status" hidden></p><div id="pp-as" role="status" hidden></div><div class="lh-alat" id="pp-alat"><label class="lh-cari">' + ik("cari") + '<input id="pp-q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Cari brand, artikel, atau style"></label><div id="pp-pil"></div></div><div id="pp-isi"></div>';
  const F = !!S.f, T = S.tab === "tabel", X = S.tab === "ukur" && !!UW, jam = X && !F && UW.jam(), rin = X ? UW.terbuka() : !T && !lebar() && !!D.b[S.buka];
  ppEl_("pp-jd").hidden = F || jam; ppEl_("pp-tabs").hidden = F || rin || !S.siap; ppEl_("pp-alat").hidden = F || rin || X || !S.siap;
  pasang(ppEl_("pp-kabar"), `Daftar proses dan waktunya untuk tiap barang <button type="button" class="lh-tt" data-pp="perbarui" ${S.muat ? "disabled" : ""}>${S.muat ? "Memuat..." : "Perbarui"}</button>${S.basi ? `<span class="lh-red" role="alert">Belum bisa diperbarui, yang tampil isi sebelumnya. ${e(S.basi)}</span>` : ""}`);
  pasang(ppEl_("pp-buat"), S.siap && D.ubah && !X ? '<button type="button" class="lh-btn pp-ut" data-pp="baru">Buat baru</button>' : "");
  const ps = ppEl_("pp-pesan"); ps.textContent = S.kabar; ps.hidden = !S.kabar || F; ps.className = "pp-pesan" + (S.kabarG ? " lh-kun" : "");
  const pa = ppEl_("pp-as"), ia = isiAs(); pasang(pa, ia); pa.hidden = !ia || F; pa.className = "pp-pesan" + (S.as === "gagal" || S.as === "mati" ? " lh-kun" : "");
  if (!S.siap) { pasang(ppEl_("pp-isi"), `<div class="lh-kartu">${S.galat ? `<div class="lh-ksg" role="alert"><b>Datanya belum bisa dimuat</b>${e(S.galat)}<button type="button" class="lh-btn" data-pp="perbarui">Coba lagi</button></div>` : '<div class="lh-ksg lh-muat" role="status"><b>Memuat pecah proses</b><i></i></div>'}</div>`); lapis(); return; }
  pasang(ppEl_("pp-tabs"), `<div class="lh-tbs" role="tablist">${[["barang", "Per barang"], ["tabel", "Tabel"]].concat(UW ? [["ukur", "Ukur waktu"]] : []).map(([k, t]) => `<button type="button" role="tab" data-pp="tab" data-v="${k}" aria-selected="${S.tab === k}">${t}</button>`).join("")}</div>`);
  const q = ppEl_("pp-q"); if (q.value.trim() !== S.q) q.value = S.q; q.placeholder = T ? "Cari barang atau nama proses" : "Cari brand, artikel, atau style"; q.setAttribute("aria-label", q.placeholder);
  pasang(ppEl_("pp-pil"), T ? pil("fb", S.fb || "Brand", S.fb) + pil("fd", S.fd ? besar(S.fd) : "Divisi", S.fd) + pil("fw", FW[S.fw], S.fw) : "");
  const w = ppEl_("pp-isi"); if (F) { if (!ppEl_("pp-form") || w.__f !== S.f) { w.innerHTML = form(); w.__pp = null; w.__f = S.f; } } else if (X) { w.__f = null; UW.gambar(w); } else { w.__f = null; const g = $("#pp-isi .lh-gsr"), gx = g ? g.scrollLeft : 0; pasang(w, T ? ppTabTabel_() : tabBarang()); const g2 = $("#pp-isi .lh-gsr"); if (g2 && g2.scrollLeft !== gx) g2.scrollLeft = gx; }
  lapis(); if (!jejak && terbuka()) try { history.pushState({ ppPecah: 1 }, ""); jejak = true; } catch (x) { /* Kembali meninggalkan halaman */ }
}
const terbuka = () => !!S.md || !!S.f || (S.tab === "barang" && !!S.buka && !lebar()) || (S.tab === "ukur" && !!UW && UW.terbuka());
function lapis() {
  const w = ppEl_("pp-lapis"), ada = $("#pp-lapis .lh-md"); pasang(w, ppKartu_() + kartuPop()); const p = $("#pp-lapis .lh-pop"); if (p) p.style.left = Math.max(12, Math.min(S.pop.x, innerWidth - p.offsetWidth - 12)) + "px";
  if (!!S.md !== terkunci) { terkunci = !!S.md; document.body.style.overflow = terkunci ? "hidden" : ""; } if (S.md && !ada) { const f = lebar() && $("#pp-lapis .lh-md :is(input[type=search], textarea)") || $("#pp-lapis .lh-ttp"); f.focus({ preventScroll: true }); }
}
const tinggal = lanjut => { if (!berubah()) { lanjut(); return; } rjdKartu_({ judul: "Buang isiannya?", ket: "Perubahan pecah proses ini belum disimpan.", tombol: "Buang", bahaya: true, tidak: "Lanjut mengisi", kirim: () => { setTimeout(lanjut, 0); return Promise.resolve(true); } }); };
const tutupForm = () => { S.f = null; ppGambar_(); scrollTo(0, 0); };

/* ---------- tombol ---------- */
let asal = null;
const AK = {
  tab: v => { S.tab = v; S.n = 40; S.nt = 60; S.kabar = ""; if (v === "ukur" && UW && S.siap && !UW.siap()) UW.muat(); }, perbarui: () => { ppMuatAwal_(); return false; }, buka: v => { S.buka = v; S.rinci = {}; S.kabar = ""; if (!lebar()) scrollTo(0, 0); }, tutupb: () => { S.buka = ""; S.kabar = ""; }, semua: v => { S.rinci[v] = 1; }, lagi: () => { S.n += 40; }, lagit: () => { S.nt += 100; },
  daritabel: v => { S.tab = "barang"; S.buka = v; S.q = D.b[v].ar || D.b[v].st; S.rinci = {}; scrollTo(0, 0); },
  kirimas: () => { ppKirimAs_(); return false; },
  baru: () => { S.md = { j: "tujuan" }; }, buat: v => { bukaForm(D.perlu.find(x => x.k === v)); return false; }, ubah: v => { bukaForm(D.b[v]); return false; }, salinke: v => { S.md = { j: "tujuan", dari: v }; },
  tujuan: v => { const m = S.md, x = D.perlu.find(y => y.k === v); bukaForm(x, m.dari ? salinan(D.b[m.dari], m.ikut).map(y => isiBaru(y.d, y.p, y.ct)) : null); return false; },
  tulis: () => { const m = S.md, t = i => ppEl_(i).value.trim().replace(/\s+/g, " "); m.br = t("pp-br"); m.ar = t("pp-ar"); m.st = t("pp-st"); const g = ppEl_("pp-tg"); if (!m.br || !m.ar || !m.st) { g.textContent = "Isi brand, artikel, dan style."; return false; } const k = kunci(m.br, m.ar, m.st); if (D.b[k]) { if (m.dari) { g.textContent = "Barang itu sudah punya pecah proses. Buka barangnya, tekan Ubah, lalu Salin dari barang lain."; return false; } bukaForm(D.b[k]); S.f.galat = "Barang ini sudah punya pecah proses, jadi yang dibuka yang sudah ada."; segarF(); return false; }
    bukaForm(D.perlu.find(x => x.k === k) || { k, br: m.br, ar: m.ar, st: m.st, po: [] }, m.dari ? salinan(D.b[m.dari], m.ikut).map(y => isiBaru(y.d, y.p, y.ct)) : null); return false; },
  riwayat: v => { const m = S.md = { j: "riwayat", k: v }, b = D.b[v]; ppKirim_("getRiwayatPecahProses", { barang: [b.br, b.ar, b.st] }).then(d => { m.d = d; }, g => { m.galat = g.message; }).then(() => { if (S.md === m) lapis(); }); },
  batal: () => { tinggal(tutupForm); return false; }, div: v => { S.f.d = v; if (!isiD().length) S.f.isi.push(isiBaru(namaD(v))); segarF(true); return false; }, tambah: () => { tambah(); return false; },
  buang: v => { const x = S.f.isi.find(y => y.u === +v), a = isiD(), i = a.indexOf(x); S.f.isi.splice(S.f.isi.indexOf(x), 1); if (a.length === 1) S.f.isi.push(isiBaru(namaD(S.f.d))); S.f.galat = ""; segarF(true); const b = isiD()[Math.min(i, isiD().length - 1)], t = b && barisU(b.u).querySelector(".pp-hp"); if (t) t.focus({ preventScroll: true }); return false; },
  simpan: () => { ppSimpan_(); return false; }, salindari: () => { S.md = { j: "salin", q: "", v: "", ikut: false }; }, tempel: () => { S.md = { j: "tempel" }; },
  pilihb: v => { S.md.v = v; const s = $("#pp-pilih").scrollTop; lapis(); $("#pp-pilih").scrollTop = s; return false; }, salinya: () => { const m = S.md, b = D.b[m.v], [n, l, w] = ppMasukkan_(salinan(b, m.ikut), null, m.ikut); S.md = null; if (l || w) S.f.galat = `${n} proses disalin, ${w ? `${w} waktu diisikan ke proses yang sudah ada, ` : ""}${l} dilewati karena namanya sudah ada.`; ppGambar_(); segarF(true); return false; },
  tempelya: () => { const a = baca(ppEl_("pp-tempel").value); if (!a.length) { ppEl_("pp-tket").textContent = "Belum ada nama proses yang terbaca."; return false; } const [n, l] = ppMasukkan_(a); S.md = null; if (l) S.f.galat = `${n} proses masuk, ${l} dilewati karena namanya sudah ada.`; ppGambar_(); segarF(true); return false; },
  tutup: () => { S.md = null; }, luar: (v, t, ev) => { if (ev.target !== t || (S.md.j !== "riwayat" && S.md.j !== "salin")) return false; S.md = null; },
  pop: (v, t) => { const r = t.getBoundingClientRect(); S.pop = { k: v, x: r.left, y: r.bottom + 6, s: scrollY }; }, set: v => { S[S.pop.k] = v; S.nt = 60; S.pop = null; }
};
/* Tab Ukur waktu: alat dan isi halaman ini dipinjamkan, jadi barang dan prosesnya tidak dimuat dua kali. Berkasnya gagal dimuat = tabnya tidak ada. */
const UW = typeof uwPasang_ === "function" ? uwPasang_({ e, ik, A, N, tg, angka, ukur, bArt, pakai, kunciBaru, lebar, pasang, D: () => D, gambar: ppGambar_, terima: ppTerima_, kirimAs: ppKirimAs_, kabar: (t, g) => { S.kabar = t; S.kabarG = !!g; } }) : null;
if (UW) Object.assign(AK, UW.aksi);
const diSini = t => !!(t && t.closest && t.closest("#pp-app, #pp-lapis"));
document.addEventListener("click", ev => {
  const t = ev.target.closest ? ev.target.closest("[data-pp]") : null, pop = S.pop; if (!t || !diSini(t) || t.disabled) { if (pop) { S.pop = null; lapis(); } return; } if (S.f && S.f.kirim) return;
  const a = t.dataset.pp, v = t.dataset.v; if (a !== "set") S.pop = null; if (S.as === "sampai" && ["tab", "buka", "tutupb", "daritabel"].includes(a)) S.as = ""; if (a === "pop" && pop && pop.k === v) { lapis(); return; } if (["riwayat", "baru", "salinke", "salindari", "tempel"].includes(a)) asal = [a, v];
  if (AK[a](v, t, ev) === false) { if (pop) lapis(); return; } ppGambar_(); if (!document.contains(t) && !S.md) fokus(a === "tutup" || a === "luar" ? asal : [a, v]);
});
const fokus = x => { const z = x && $(`#pp-app [data-pp="${x[0]}"]${x[1] ? `[data-v="${CSS.escape(x[1])}"]` : ""}`); if (z) z.focus({ preventScroll: true }); };
const barisDari = t => { const b = t.closest && t.closest("#pp-fisi [data-u]"); return b && S.f ? S.f.isi.find(x => x.u === +b.dataset.u) : null; };
document.addEventListener("input", ev => {
  const t = ev.target; if (!t.closest || !diSini(t)) return;
  if (t.id === "pp-q") { S.q = t.value.trim(); S.n = 40; S.nt = 60; pasang(ppEl_("pp-isi"), S.tab === "tabel" ? ppTabTabel_() : tabBarang()); return; }
  if (t.id === "pp-qm") { S.md.q = t.value; ppEl_("pp-pilih").innerHTML = isiPilih(); return; } if (t.id === "pp-ikut") { S.md.ikut = t.checked; return; } if (t.id === "pp-tempel") { S.md.t = t.value; const n = baca(t.value); ppEl_("pp-tket").textContent = n.length ? `${n.length} proses terbaca, ${n.filter(x => x.ct).length} ada waktunya.` : ""; return; }
  const x = barisDari(t); if (!x) return; x[t.dataset.m] = t.value; S.f.galat = ""; if (t.dataset.m === "p") { gambarSaran(x); tarifB(x); } segarF();
});
document.addEventListener("paste", ev => { const x = barisDari(ev.target), t = x && ev.clipboardData && ev.clipboardData.getData("text"); if (!t || !/[\n\t]/.test(t.trim())) return; const a = baca(t); if (!a.length) return; ev.preventDefault(); const [n, l] = ppMasukkan_(a, x); if (l) S.f.galat = `${n} proses masuk, ${l} dilewati karena namanya sudah ada.`; segarF(true); });
document.addEventListener("focusout", ev => { if (SR && ev.target.dataset && ev.target.dataset.m === "p") tutupSaran(); });
document.addEventListener("pointerdown", ev => {
  const s = ev.target.closest && ev.target.closest(".pp-srn"); if (s) { ev.preventDefault(); return; }   // kotaknya tidak kehilangan fokus, jadi sarannya tidak menutup sebelum terpilih
  const g = ev.target.closest && ev.target.closest(".pp-gr"), x = g && barisDari(g); if (!x || S.f.kirim) return; tutupSaran(); const b = barisU(x.u), w = ppEl_("pp-fisi"); b.classList.add("pp-seret"); try { g.setPointerCapture(ev.pointerId); } catch (y) { /* tetap bisa digeser */ }
  const gerak = m => { m.preventDefault(); if (m.clientY < 90) scrollBy(0, -12); else if (m.clientY > innerHeight - 70) scrollBy(0, 12); const a = [...w.children].filter(y => y !== b), k = a.find(y => { const r = y.getBoundingClientRect(); return m.clientY < r.top + r.height / 2; }) || null; /* yang dipindah tetangganya, bukan baris yang diseret: baris yang dilepas lalu dipasang lagi kehilangan jarinya dan seretannya berhenti di tengah */
    while (b.nextElementSibling && b.nextElementSibling !== k && (!k || b.compareDocumentPosition(k) & 4)) w.insertBefore(b.nextElementSibling, b); while (k && b.compareDocumentPosition(k) & 2) w.insertBefore(b.previousElementSibling, b.nextElementSibling); };
  const lepas = () => { g.removeEventListener("pointermove", gerak); g.removeEventListener("pointerup", lepas); g.removeEventListener("pointercancel", lepas); if (!S.f) return; pindah(x, [...w.children].indexOf(b)); segarF(true); const z = barisU(x.u); if (z) z.querySelector(".pp-gr").focus({ preventScroll: true }); };
  g.addEventListener("pointermove", gerak); g.addEventListener("pointerup", lepas); g.addEventListener("pointercancel", lepas);
});
document.addEventListener("mousedown", ev => { if (ev.target.closest && ev.target.closest(".pp-srn")) ev.preventDefault(); });
document.addEventListener("click", ev => { const s = ev.target.closest && ev.target.closest(".pp-srn [data-s]"); if (s && SR) pilihSaran(+s.dataset.s); });
document.addEventListener("keydown", ev => {
  const t = ev.target, x = barisDari(t), kartuTanya = $("#rjd-ml[open]"); if (kartuTanya) return;
  if (ev.key === "Escape" && !(window.RJD_CARI && window.RJD_CARI.buka)) { if (SR) { tutupSaran(); return; } if (S.pop) { S.pop = null; lapis(); return; } if (S.md) { S.md = null; ppGambar_(); fokus(asal); } return; }
  if (ev.key === "Enter" && t.closest && t.closest("#pp-lapis .pp-pd") && t.classList.contains("pp-is")) { ev.preventDefault(); AK.tulis(); return; }
  if ((ev.key === "Enter" || ev.key === " ") && t.tagName === "TR" && diSini(t)) { ev.preventDefault(); t.click(); return; } if (!x) return;
  if (t.classList.contains("pp-gr") && (ev.key === "ArrowUp" || ev.key === "ArrowDown")) { ev.preventDefault(); pindah(x, isiD().indexOf(x) + (ev.key === "ArrowUp" ? -1 : 1)); segarF(true); barisU(x.u).querySelector(".pp-gr").focus(); return; }
  if (SR && SR.a.length && (ev.key === "ArrowDown" || ev.key === "ArrowUp")) { ev.preventDefault(); SR.i = (SR.i + (ev.key === "ArrowDown" ? 1 : -1) + SR.a.length) % SR.a.length; document.querySelectorAll(".pp-srn [data-s]").forEach((y, i) => y.classList.toggle("pp-sor", i === SR.i)); return; }
  if (ev.key !== "Enter" || !t.dataset.m) return; ev.preventDefault(); if (SR && SR.i > -1) { pilihSaran(SR.i); return; } if (t.dataset.m === "p") { fokusU(x.u, "ct"); return; } const a = isiD(), b = a[a.indexOf(x) + 1]; b ? fokusU(b.u) : tambah(x);
});
addEventListener("popstate", () => { if (!jejak) return; jejak = false; if (S.md) { S.md = null; ppGambar_(); } else if (S.f) { if (S.f.kirim) { ppGambar_(); return; } ppGambar_(); tinggal(tutupForm); } else if (terbuka()) { if (S.tab === "ukur") UW.kembali(); else { S.buka = ""; S.kabar = ""; } ppGambar_(); } else history.back(); });
addEventListener("beforeunload", ev => { if (berubah()) { ev.preventDefault(); ev.returnValue = ""; } });
addEventListener("scroll", () => { if (S.pop && Math.abs(scrollY - S.pop.s) > 40) { S.pop = null; lapis(); } }, { passive: true });
let lb = lebar(); addEventListener("resize", () => { if (lebar() !== lb) { lb = lebar(); S.pop = null; if (S.siap && !S.f) ppGambar_(); } });
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.siap && PP_ID_TOKEN && !S.muat && !S.md && !S.f && !(UW && UW.jam()) && Date.now() - S.waktu > 36e5) ppMuatAwal_(); });

window.ppBuka_ = () => { if (!S.siap) ppMuatAwal_(); else ppGambar_(); };
/* dipanggil kotak Cari */
function ppBukaTab(v) { const buka = () => { S.f = S.md = null; AK.tab(v); ppGambar_(); scrollTo(0, 0); }; if (S.f) tinggal(buka); else buka(); }
window.ppBukaTab = ppBukaTab; window.ppTabKini_ = () => S.tab;
window.ppKosongkan_ = () => { if (UW) UW.kosongkan(); const s = S.sesi + 1; S = AWAL(); S.sesi = s; D = { b: {}, a: [], perlu: [], divisi: [] }; NAMA = null; SR = null; document.body.style.overflow = ""; terkunci = false; const w = ppEl_("pp-lapis"); w.innerHTML = w.__pp = ""; ppEl_("pp-app").innerHTML = ""; };
})();

(function () {
  const mulai = function () { ppPasangKerangka_(); PP_ID_TOKEN = ppBacaSesi_(); if (PP_ID_TOKEN) ppMulai(); else ppTampilLogin_(""); };
  if (typeof rjdSaatDomSiap_ === "function") rjdSaatDomSiap_(mulai); else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mulai); else mulai();
})();
