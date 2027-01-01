/**
 * simpro-dokumen.js -- halaman /p/dokumen-aturan.html: struktur organisasi, job desk, aturan, dan pengumuman, dalam lima rak (1 Jan 2027, permintaan Femri).
 * Butuh gs >= @602 (dokumen.js: getDokumen, simpanDokumen, sahkanDokumen, cabutDokumen, isiDokumenAwal).
 *
 * ISI DOKUMEN TIDAK PERNAH DITULIS DI BERKAS INI: repo web publik. Isinya datang dari server, sudah disaring menurut siapa yang masuk.
 *
 * Karyawan hanya melihat yang berlaku. Pemilik dan admin juga melihat drafnya; mengubah dokumen yang berlaku membuat draf baru, dan yang dibaca karyawan tetap versi lama sampai pemilik
 * mengesahkan. Dokumen yang dibuka ada di alamatnya (#DK-...), jadi tautannya bisa dibagikan dan tombol Kembali di HP menutup dokumennya, bukan halamannya.
 *
 * Tulisannya teks biasa dengan tanda sederhana (dkGambar_): ## judul, - butir, 1. nomor, **tebal**, | tabel |, dan blok ```bagan yang menjorok dua spasi per tingkat.
 * Gayanya menumpang simpro-laporan-harian.css (kelas lh-); yang khusus halaman ini berawalan dk-.
 */
const DK_OAUTH_CLIENT_ID = "1004242498410-6g4palcfo8p4kifmpkhnu1b9eaq424nl.apps.googleusercontent.com";
const DK_API_URL = "https://script.google.com/macros/s/AKfycbwIe9qIookHaaYNEyQ0OdX5mtIVXXwQThMKnvKBOslSxlstZaPjvqmiTeC9pz_FMpfLig/exec";
let DK_ID_TOKEN = null;

// ---------- kerangka ----------
function dkEl_(id) { return document.getElementById(id); }
function dkPasangKerangka_() {
  if (dkEl_("dk-wrap")) return;
  // Tautan Produksi menandai menu staf; yang tidak tertulis di sini dilengkapi rjdSusunMenu_ (simpro-global.js)
  const menu = [["/", "Beranda"], ["/p/dashboard.html", "Dashboard"], ["/p/order-list.html", "Orderan"], ["/p/produksi.html", "Produksi"], ["/p/pengiriman.html", "Pengiriman"], ["/p/laporan-harian.html", "Laporan Harian"],
    ["/p/invoice.html", "Invoice"], ["/p/kas.html", "Buku Kas"], ["/p/dokumen-aturan.html", "Dokumen & Aturan", true], ["/p/sop.html", "SOP Produksi"], ["/p/tracking.html", "Portal Klien"]];
  const div = document.createElement("div");
  div.innerHTML =
    '<div class="bg-canvas"><div class="bg-gradient"></div><div class="float-shape s1"></div><div class="float-shape s2"></div></div>' +
    '<div class="db-header"><a class="logo" href="/"><span class="navy">RJD</span><span class="terra">APPAREL</span><span class="dot"></span><span class="rjd-nama-sistem">SIMPRO</span></a>' +
    '<div class="db-nav-actions"><button class="db-nav-cta hidden" id="dk-nav-logout" type="button">Keluar</button>' +
    '<details class="rjd-menu"><summary aria-label="Menu halaman" class="db-nav-icon-btn rjd-menu-btn" title="Menu halaman">' +
    '<svg fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M3 12h18"/><path d="M3 18h18"/></svg></summary>' +
    '<div class="rjd-menu-panel">' + menu.map(function (m) { return '<a href="' + m[0] + '"' + (m[2] ? ' class="rjd-active"' : "") + '>' + m[1].replace("&", "&amp;") + '</a>'; }).join("") +
    '<hr class="rjd-menu-divider"/><button class="rjd-menu-logout" id="dk-menu-logout" type="button">Keluar</button></div></details></div></div>' +
    '<div class="lh-wrap" id="dk-wrap">' +
    '<div class="lh-kotak-login hidden" id="dk-login-box"><h2>Masuk dulu</h2><p>Halaman ini untuk staf RJD Apparel. Cukup sekali: perangkat ini tetap masuk selama dipakai.</p>' +
    '<p class="lh-login-galat hidden" id="dk-login-pesan"></p><div id="dk-google-btn"></div></div>' +
    '<div class="lh-app hidden" id="dk-app"></div></div>';
  const frag = document.createDocumentFragment();
  while (div.firstChild) frag.appendChild(div.firstChild);
  document.body.insertBefore(frag, document.body.firstChild);
  dkEl_("dk-nav-logout").addEventListener("click", dkLogout);
  dkEl_("dk-menu-logout").addEventListener("click", dkLogout);
}
function dkShow_(id) { ["dk-login-box", "dk-app"].forEach(function (x) { dkEl_(x).classList.toggle("hidden", x !== id); }); }

// ---------- sesi (pola Mesin; sesi perangkatnya diurus simpro-global.js) ----------
function dkBacaSesi_() {
  try { const raw = localStorage.getItem("db_session"); if (!raw) return null; const d = JSON.parse(raw); if (!d.exp || d.exp * 1000 <= Date.now()) return null; return d.token; } catch (e) { return null; }
}
function dkSimpanSesi_(token) {
  try { const p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); localStorage.setItem("db_session", JSON.stringify({ token: token, exp: p.exp })); } catch (e) { /* private mode */ }
}
function dkTampilLogin_(pesan) {
  dkShow_("dk-login-box");
  const p = dkEl_("dk-login-pesan"); p.textContent = pesan || ""; p.classList.toggle("hidden", !pesan);
  dkEl_("dk-nav-logout").classList.add("hidden");
  if (dkPasangTombolGoogle_() || dkEl_("dk-gsi")) return;
  const s = document.createElement("script");
  s.id = "dk-gsi"; s.src = "https://accounts.google.com/gsi/client"; s.async = true;
  s.onload = function () { if (!DK_ID_TOKEN) dkPasangTombolGoogle_(); };
  document.head.appendChild(s);
}
function dkHandleGoogleLogin(response) { DK_ID_TOKEN = response.credential; dkSimpanSesi_(response.credential); dkMulai(); }
function dkPasangTombolGoogle_() {
  if (typeof google === "undefined" || !google.accounts) return false;
  google.accounts.id.initialize({ client_id: DK_OAUTH_CLIENT_ID, callback: dkHandleGoogleLogin });
  const t = dkEl_("dk-google-btn"); if (t && !t.childNodes.length) google.accounts.id.renderButton(t, { theme: "outline", size: "large", width: 260 });
  return true;
}
function dkLogout() {
  DK_ID_TOKEN = null; try { localStorage.removeItem("db_session"); } catch (e) { /* private mode */ }
  if (typeof google !== "undefined" && google.accounts) google.accounts.id.disableAutoSelect();
  if (typeof dkKosongkan_ === "function") dkKosongkan_();
  dkTampilLogin_("");
}
function dkMulai() { if (typeof rjdJagaHalaman === "function") rjdJagaHalaman(DK_ID_TOKEN, DK_API_URL, dkMulaiIsi_); else dkMulaiIsi_(); }
function dkMulaiIsi_() { dkEl_("dk-nav-logout").classList.remove("hidden"); dkShow_("dk-app"); dkBuka_(); }

// ---------- API ----------
function dkKirim_(action, payload) {
  return fetch(DK_API_URL, { method: "POST", body: JSON.stringify({ idToken: DK_ID_TOKEN, action: action, payload: payload || {} }) })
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
const e = s => String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"), $ = s => document.querySelector(s), lebar = () => innerWidth >= 1000, N = s => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
const G = { kiri: "m15 6-6 6 6 6", kanan: "m9 6 6 6-6 6", cari: "M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14M20 20l-4-4", tambah: "M12 5v14M5 12h14" };
const ik = (n, u = 16) => `<svg aria-hidden="true" width="${u}" height="${u}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${G[n]}"/></svg>`;
const BL = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"], tg = t => t ? `${+t.slice(8, 10)} ${BL[t.slice(5, 7) - 1]} ${t.slice(0, 4)}` : "", hariIni = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
const kunciBaru = () => "dk-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
const UNTUK = [["staf", "Staf produksi"], ["admin", "Admin"], ["finance", "Finance"]], siapaBaca = u => { const a = UNTUK.filter(x => u.includes(x[0])).map(x => x[1].toLowerCase()); return a.length === UNTUK.length ? "Semua staf" : a.length ? "Pemilik, " + a.join(", ") : "Hanya pemilik"; };
const BATAS = { judul: 90, ringkas: 160, isi: 45000 };

/* ============================================================ tulisan -> HTML. Semuanya di-escape dulu; tag di dalam dokumen tampil sebagai tulisan */
const baris1 = t => e(t).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>"), selT = b => b.trim().replace(/^\||\|$/g, "").split("|").map(x => x.trim());
function dkTabel_(b) {
  const K = selT(b[0]), R = b.slice(2).map(selT), polos = t => t.replace(/\*\*/g, ""), P = K.map((k, i) => Math.max(...R.map(r => polos(r[i] || "").length), 1)), angka = K.map((k, i) => R.some(r => r[i]) && R.every(r => !r[i] || /^(Rp )?[\d.,%]+$/.test(polos(r[i]))));
  const pendek = P.reduce((a, x) => a + x, 0) <= 34;   // muat di 360 px; selebihnya jadi kartu per baris (CSS .dk-tp)
  return `<div class="dk-tb${pendek ? "" : " dk-tp"}"><table><thead><tr>${K.map((k, i) => `<th${angka[i] && i ? ' class="lh-k"' : ""}>${baris1(k)}</th>`).join("")}</tr></thead><tbody>${R.map(r => {
    if (r[0] && K.length > 1 && r.slice(1).every(x => !x)) return `<tr class="dk-kel"><td colspan="${K.length}">${baris1(r[0])}</td></tr>`;
    return `<tr${r[0] ? "" : ' class="dk-lnj"'}>${K.map((k, i) => `<td data-k="${e(polos(k))}"${angka[i] && i ? ' class="lh-k"' : ""}${r[i] ? "" : " data-kosong"}>${!i && angka[0] && k ? `<span class="dk-kk">${e(k)} </span>` : ""}${baris1(r[i] || "")}</td>`).join("")}</tr>`; }).join("")}</tbody></table></div>`;
}
/** Dua spasi (atau satu tab) = satu tingkat di bawahnya. "Jabatan | keterangan"; keterangan "belum ada", "sementara", atau "calon" digambar bergaris putus. */
function dkBagan_(b) {
  const akar = { a: [], t: -1 }, tumpuk = [akar];
  b.filter(x => x.trim()).forEach(x => { const t = Math.floor(x.replace(/\t/g, "  ").match(/^ */)[0].length / 2), s = x.trim().split(/\s*\|\s*/), n = { j: s[0], k: s.slice(1).join(", "), a: [] }; while (tumpuk.length > 1 && tumpuk[tumpuk.length - 1].t >= t) tumpuk.pop(); n.t = t; tumpuk[tumpuk.length - 1].a.push(n); tumpuk.push(n); });
  const daun = n => n.t >= 2 || !n.a.length ? 1 : n.a.reduce((s, x) => s + daun(x), 0);
  const g = a => `<ul>${a.map(n => `<li style="--n:${daun(n)}"><div class="dk-kt${/belum ada|sementara|calon/i.test(n.k) ? " dk-ksg" : ""}"><b>${baris1(n.j)}</b>${n.k ? `<small>${baris1(n.k)}</small>` : ""}</div>${n.a.length ? g(n.a) : ""}</li>`).join("")}</ul>`;
  return akar.a.length ? `<div class="dk-bg">${g(akar.a)}</div>` : "";
}
function dkGambar_(isi) {
  const b = String(isi || "").replace(/\r\n?/g, "\n").split("\n"), o = []; let i = 0;
  const ambil = f => { const a = []; while (i < b.length && f(b[i])) a.push(b[i++]); return a; }, butir = x => /^\s*[-*] /.test(x), nomor = x => /^\s*\d+[.)] /.test(x), tabel = x => /^\s*\|/.test(x);
  while (i < b.length) {
    const x = b[i];
    if (!x.trim()) { i++; continue; }
    if (/^```/.test(x)) { const jenis = N(x.slice(3)); i++; const a = ambil(y => !/^```/.test(y)); i++; o.push(jenis === "bagan" ? dkBagan_(a) : `<pre>${e(a.join("\n"))}</pre>`); continue; }
    const h = x.match(/^(#{1,4})\s+(.*)$/); if (h) { i++; const t = h[1].length > 2 ? "h4" : "h3"; o.push(`<${t}>${baris1(h[2])}</${t}>`); continue; }
    if (/^\s*(---+|\*\*\*+)\s*$/.test(x)) { i++; o.push("<hr>"); continue; }
    if (tabel(x)) { const a = ambil(tabel); o.push(a.length > 2 && /^\s*\|[\s:|-]+\|?\s*$/.test(a[1]) ? dkTabel_(a) : `<p>${a.map(baris1).join("<br>")}</p>`); continue; }
    if (butir(x)) { o.push(`<ul>${ambil(butir).map(y => `<li>${baris1(y.replace(/^\s*[-*] /, ""))}</li>`).join("")}</ul>`); continue; }
    if (nomor(x)) { o.push(`<ol start="${parseInt(x.trim(), 10)}">${ambil(nomor).map(y => `<li>${baris1(y.replace(/^\s*\d+[.)] /, ""))}</li>`).join("")}</ol>`); continue; }
    o.push(`<p>${ambil(y => y.trim() && !/^(```|#{1,4}\s)/.test(y) && !butir(y) && !nomor(y) && !tabel(y)).map(baris1).join("<br>")}</p>`);
  }
  return o.join("");
}

/* ---------- keadaan ----------
   D = isi server. S.buka = dokumen yang dibuka; S.draf = yang dibaca drafnya, padahal ada yang berlaku; S.f = isian yang sedang ditulis: { id, dari, v: versi yang diubah, awal: sidik isiannya waktu dibuka, kirim, gantung: kiriman yang belum jelas sampai atau tidak } */
const AWAL = () => ({ siap: false, muat: 0, galat: "", basi: "", q: "", buka: "", draf: false, f: null, kabar: "", kabarG: false, waktu: 0, sesi: 0, sibuk: false });
let S = AWAL(), D = { dok: [], rak: [], hak: {}, cabut: [], awal: 0 };
const dok = id => D.dok.find(x => x.id === id), kini = d => d.b && !(S.draf && d.f) ? d.b : d.f, namaRak = k => (D.rak.find(x => x[0] === k) || [])[1] || "";
function dkTerima(d) { D = { dok: d.dok, rak: d.rak, hak: d.hak || {}, cabut: d.cabut || [], awal: d.awal || 0 }; S.siap = true; S.waktu = Date.now(); S.galat = S.basi = ""; if (S.buka && !dok(S.buka)) S.buka = ""; }
function dkMuat() {
  const sesi = ++S.sesi; S.muat = 1; S.galat = S.basi = ""; dkLayar();
  return dkKirim_("getDokumen", {}).then(d => { if (sesi !== S.sesi) return; dkTerima(d); if (!S.f) dariAlamat(); }, g => { if (sesi === S.sesi) S[S.siap ? "basi" : "galat"] = g.message; }).then(() => { if (sesi !== S.sesi) return; S.muat = 0; if (!S.f) dkLayar(); });
}

/* ---------- alamat: #DK-... = dokumen yang dibuka ---------- */
function dariAlamat() { const h = decodeURIComponent(location.hash.slice(1)), d = dok(h); S.buka = d ? h : ""; S.draf = false; if (!d && lebar() && D.dok.length && !S.q) S.buka = D.dok.find(x => x.b) ? D.dok.find(x => x.b).id : urut()[0].id; }
const urut = () => D.rak.flatMap(r => D.dok.filter(d => d.rak === r[0]));
function keDok(id) { S.buka = id; S.draf = false; S.kabar = ""; const a = location.pathname + location.search + (id ? "#" + id : ""); try { history[lebar() || !id ? "replaceState" : "pushState"](null, "", a); } catch (x) { /* alamatnya saja yang tidak ikut */ } dkLayar(); if (!lebar()) scrollTo({ top: 0, behavior: "instant" }); }

/* ---------- daftar ---------- */
const cocok = d => { const q = N(S.q).split(" ").filter(Boolean), v = [d.b, d.f].filter(Boolean); if (!q.length) return true; const t = N(v.map(x => [x.j, x.r, x.i]).join(" ") + " " + namaRak(d.rak)); return q.every(x => t.includes(x)); };
const tanda = d => !d.b ? '<i class="dk-td">Draf</i>' : d.f ? '<i class="dk-td">Ada draf baru</i>' : d.b.m > hariIni() ? `<i class="dk-td">Mulai ${tg(d.b.m)}</i>` : "<i></i>";
function barisD(d) { const v = d.b || d.f; return `<button type="button" class="lh-r${lebar() && S.buka === d.id && !S.f ? " lh-pilih" : ""}" data-dk="buka" data-v="${e(d.id)}"><b>${e(v.j)}</b>${tanda(d)}${ik("kanan")}<small>${e(v.r)}</small><small></small></button>`; }
function dkDaftar() {
  const sopBoleh = typeof rjdAksesHalaman_ !== "function" || (() => { const p = rjdCariPeran_(); return !p.peran || rjdAksesHalaman_("/p/sop.html", p.area, p.lihat) === "penuh"; })(), cocokSop = !S.q || N(S.q).split(" ").every(x => "sop produksi tujuh tahap standar mutu".includes(x));
  const rak = D.rak.map(r => {
    const a = D.dok.filter(d => d.rak === r[0] && cocok(d)), sop = r[0] === "produksi" && sopBoleh && cocokSop ? '<a class="lh-r" href="/p/sop.html"><b>SOP Produksi</b><i></i>' + ik("kanan") + "<small>Alur kerja tujuh tahap, halaman tersendiri</small><small></small></a>" : "";
    if (!a.length && !sop && (S.q || !D.hak.tulis)) return "";
    return `<div class="lh-kartu dk-rak"><div class="lh-kj"><h2>${e(r[1])}</h2><span>${e(r[2])}</span></div>${a.map(barisD).join("")}${sop}${!a.length && !sop ? '<p class="dk-kcl">Belum ada dokumen.</p>' : ""}</div>`;
  }).join("");
  return (D.awal ? `<div class="lh-kartu dk-awal"><div class="lh-kj"><h2>${D.awal} dokumen siap dimasukkan</h2></div><p class="dk-kcl">Disusun dari rancangan job desk dan gaji. Semuanya masuk sebagai draf: hanya pemilik dan admin yang melihatnya, sampai kamu sahkan satu per satu.</p><div class="dk-kaki"><button type="button" class="lh-btn dk-ut" data-dk="awal">Masukkan</button></div></div>` : "") +
    (rak || `<div class="lh-kartu"><div class="lh-ksg"><b>${S.q ? "Tidak ada yang cocok" : "Belum ada dokumen yang berlaku"}</b>${S.q ? "Coba kata lain." : "Dokumennya tampil di sini sesudah disahkan pemilik."}</div></div>`) +
    (D.cabut.length && !S.q ? `<details class="lh-kartu dk-cb"><summary>${D.cabut.length} dokumen sudah dicabut</summary>${D.cabut.map(x => `<div class="lh-rw"><b>${e(x.j)}</b><small>${tg(x.w)}, ${e(x.o)}</small></div>`).join("")}</details>` : "");
}

/* ---------- membaca ---------- */
function bacaan(d) {
  const v = kini(d), draf = v === d.f, H = D.hak, mulai = v.m && v.m > hariIni();
  const ket = draf ? `<p class="dk-st dk-df"><b>Draf, belum berlaku.</b> ${v.w ? `Ditulis ${e(v.o)}, ${tg(v.w)}. ` : ""}Nanti dibaca: ${e(siapaBaca(v.u).toLowerCase())}.</p>` : `<p class="dk-st"><b>${mulai ? "Mulai berlaku" : "Berlaku sejak"} ${tg(v.m)}.</b> Disahkan ${e(v.so)}, ${tg(v.sw)}.${v.u ? ` Dibaca: ${e(siapaBaca(v.u).toLowerCase())}.` : ""}</p>`;
  const lain = d.b && d.f ? `<div class="dk-ln"><span>${draf ? "Yang dibaca staf masih versi yang berlaku." : "Ada draf baru yang belum disahkan."}</span><button type="button" class="lh-tt" data-dk="tukar">${draf ? "Lihat yang berlaku" : "Lihat drafnya"}</button></div>` : "";
  return `<article class="lh-kartu dk-baca" id="dk-baca"><header><p class="dk-rk">${e(namaRak(d.rak))}</p><h2>${e(v.j)}</h2>${v.r ? `<p class="dk-rg">${e(v.r)}</p>` : ""}${ket}</header>${lain}<div class="dk-isi">${dkGambar_(v.i)}</div><div class="dk-kaki">` +
    (H.sahkan && draf ? '<button type="button" class="lh-btn dk-ut" data-dk="sahkan">Sahkan</button>' : "") + (H.tulis && (draf || !d.f) ? '<button type="button" class="lh-btn" data-dk="ubah">Ubah</button>' : "") + '<button type="button" class="lh-btn" data-dk="cetak">Cetak</button>' +
    (H.tulis && draf ? '<button type="button" class="lh-tt dk-bh" data-dk="buang">Buang draf</button>' : H.sahkan && !draf ? '<button type="button" class="lh-tt dk-bh" data-dk="buang">Cabut</button>' : "") + "</div></article>";
}

/* ---------- menulis ---------- */
const SISIP = [["judul", "Judul", "## Judul bagian\n"], ["butir", "Butir", "- Butir pertama\n- Butir kedua\n"], ["nomor", "Nomor", "1. Langkah pertama\n2. Langkah kedua\n"], ["tabel", "Tabel", "| Kolom 1 | Kolom 2 |\n|---|---|\n| Isi | Isi |\n| Isi | Isi |\n"], ["bagan", "Bagan", "```bagan\nPemilik\n  Kepala bagian\n    Anggota\n```\n"]];
const isian = () => ({ judul: $("#dk-j").value, ringkas: $("#dk-r").value, rak: $("#dk-k").value, isi: $("#dk-i").value, untuk: [...document.querySelectorAll("#dk-form [name=dk-u]:checked")].map(x => x.value) }), sidik = x => JSON.stringify([x.judul.trim(), x.ringkas.trim(), x.rak, x.isi.trim(), x.untuk]), berubah = () => !!S.f && !!$("#dk-form") && (S.f.dikirim || S.f.awal !== sidik(isian()));
function dkBukaForm(d) {
  const v = d ? d.f || d.b : { c: "", j: "", r: "", i: "", u: ["admin", "staf", "finance"] }, rak = d ? d.rak : "organisasi"; S.kabar = "";
  S.f = { id: d ? d.id : "", dari: v.c, v, rak, baru: !d, berlaku: !!(d && d.b) }; dkLayar(); S.f.awal = sidik(isian()); hitung(); try { history.pushState({ dkForm: 1 }, "", location.href); S.f.jejak = true; } catch (x) { /* Kembali meninggalkan halaman; beforeunload yang menjaga */ }
  scrollTo({ top: 0, behavior: "instant" }); if (S.f.baru) $("#dk-j").focus();
}
function dkIsian() {
  const f = S.f, v = f.v;
  return `<div class="lh-kartu dk-form" id="dk-form"><div class="lh-kj"><h2>${f.baru ? "Dokumen baru" : "Ubah dokumen"}</h2></div><p class="dk-kcl">${f.berlaku ? "Disimpan sebagai draf. Yang dibaca staf tetap versi sekarang sampai pemilik mengesahkan." : "Disimpan sebagai draf, belum dibaca staf sampai pemilik mengesahkan."}</p>` +
    `<div class="dk-is"><label for="dk-j">Judul</label><input class="dk-in" id="dk-j" maxlength="${BATAS.judul}" autocomplete="off" value="${e(v.j)}"></div><div class="dk-is dk-sp"><label for="dk-r">Ringkasan satu baris</label><input class="dk-in" id="dk-r" maxlength="${BATAS.ringkas}" autocomplete="off" value="${e(v.r)}"></div>` +
    `<div class="dk-is dk-sp"><label for="dk-k">Rak</label><select class="dk-in" id="dk-k">${D.rak.map(r => `<option value="${e(r[0])}"${r[0] === f.rak ? " selected" : ""}>${e(r[1])}</option>`).join("")}</select></div>` +
    `<fieldset class="dk-is dk-un"><legend>Yang boleh membaca sesudah disahkan</legend>${UNTUK.map(u => `<label class="lh-pil"><input type="checkbox" name="dk-u" value="${u[0]}"${v.u.includes(u[0]) ? " checked" : ""}> ${u[1]}</label>`).join("")}<small>Pemilik selalu bisa.</small></fieldset>` +
    `<div class="dk-is dk-tl"><div class="dk-al"><label for="dk-i">Isi</label><div class="dk-ss" role="group" aria-label="Sisipkan">${SISIP.map(x => `<button type="button" class="lh-pil" data-dk="sisip" data-v="${x[0]}">${x[1]}</button>`).join("")}</div></div><textarea class="dk-in" id="dk-i" spellcheck="false" rows="18">${"\n" + e(v.i)}</textarea><small id="dk-hit"></small></div>` +
    `<div class="dk-is dk-pr"><span class="dk-lb">Hasilnya</span><div class="dk-isi" id="dk-hasil" aria-live="off"></div></div>` +
    `<p class="lh-red dk-gl" id="dk-galat" role="alert" hidden></p><div class="dk-kaki dk-lk"><button type="button" class="lh-btn dk-ut" data-dk="simpan">Simpan draf</button><button type="button" class="lh-btn" data-dk="batal">Tidak jadi</button></div></div>`;
}
function hitung() { const t = $("#dk-i"); if (!t) return; $("#dk-hasil").innerHTML = dkGambar_(t.value) || '<p class="dk-kcl">Belum ada isinya.</p>'; const n = t.value.length, h = $("#dk-hit"); h.textContent = n > BATAS.isi * .8 ? `${n.toLocaleString("id-ID")} dari ${BATAS.isi.toLocaleString("id-ID")} huruf` : "**tebal** untuk tulisan tebal. Baris kosong memisahkan alinea."; h.classList.toggle("lh-red", n > BATAS.isi); }
function galatF(t) { const g = $("#dk-galat"); if (g) { g.textContent = t || ""; g.hidden = !t; } }
/** history.back() selesai belakangan: popstate-nya (lewat) hanya menyamakan alamat dengan dokumen yang sudah tampil, tidak menggambar ulang. */
let lewat = false;
function tutupForm(kembali) { const j = S.f && S.f.jejak; S.f = null; if (j && !kembali) try { lewat = true; history.back(); } catch (x) { lewat = false; } dkLayar(); scrollTo({ top: 0, behavior: "instant" }); }
function tinggal(fn) { if (!berubah()) { fn(); return; } rjdKartu_({ judul: "Buang perubahannya?", ket: "Yang baru kamu tulis belum disimpan.", tombol: "Buang", bahaya: true, tidak: "Lanjut menulis", kirim: () => { S.f.dikirim = false; fn(); return true; } }); }

/* ---------- kiriman ke server ---------- */
function dkTulis(aksi, p, kabar) { return dkKirim_(aksi, p).then(d => { dkTerima(d); if (d.id && dok(d.id)) S.buka = d.id; S.kabar = kabar; S.kabarG = false; return d; }); }
const AK = {
  buka: v => keDok(v), daftar: () => keDok(""), tukar: () => { S.draf = !S.draf; dkLayar(); }, segar: () => dkMuat(), baru: () => dkBukaForm(null), ubah: () => dkBukaForm(dok(S.buka)), cetak: () => print(),
  sisip: v => { const t = $("#dk-i"), s = SISIP.find(x => x[0] === v)[2], a = t.selectionStart, dp = t.value.slice(0, a), awal = !dp || dp.endsWith("\n\n") ? "" : dp.endsWith("\n") ? "\n" : "\n\n"; t.focus(); t.setRangeText(awal + s, a, t.selectionEnd, "end"); hitung(); },
  batal: () => tinggal(() => tutupForm()),
  simpan: b => {
    const f = S.f, x = isian(); if (!f || f.kirim) return; if (!x.judul.trim()) { galatF("Judulnya belum diisi."); $("#dk-j").focus(); return; } if (!x.isi.trim()) { galatF("Isinya masih kosong."); $("#dk-i").focus(); return; } if (!f.dikirim && !f.baru && f.awal === sidik(x)) { galatF("Belum ada yang berubah."); return; }
    f.kirim = f.dikirim = true; galatF(""); b.disabled = true; b.textContent = "Menyimpan...";
    // Jawaban yang hilang di jalan: kiriman lamanya diulang persis dengan kunci yang sama dulu (tidak tersimpan dua kali), baru perubahan sesudahnya menyusul dari versi itu.
    const t = sidik(x), P = () => Object.assign({ idPermintaan: kunciBaru(), id: f.id, dari: f.dari }, x), satu = p => { f.gantung = { p, t }; return dkKirim_("simpanDokumen", p).then(d => { f.gantung = null; f.id = d.id; f.dari = (d.dok.find(y => y.id === d.id) || { f: {} }).f.c; return d; }, g => { if (!/terputus|tidak terbaca/.test(g.message)) f.gantung = null; throw g; }); };
    const lama = f.gantung; (lama ? satu(lama.p).then(d => lama.t === t ? d : satu(P())) : satu(P())).then(d => { dkTerima(d); if (S.f !== f) return; S.buka = d.id; S.draf = true; S.kabar = "Draf tersimpan."; S.kabarG = false; tutupForm(); },
      g => { f.kirim = false; if (S.f !== f) return; b.disabled = false; b.textContent = "Simpan draf"; galatF(g.message + (f.gantung ? " Tekan Simpan draf sekali lagi." : "")); });
  },
  sahkan: () => {
    const d = dok(S.buka), v = d && d.f; if (!v) return; const idp = kunciBaru();
    rjdKartu_({ judul: "Sahkan dokumen ini?", siapa: e(v.j), ket: `Sesudah disahkan, yang bisa membaca: <b>${e(siapaBaca(v.u).toLowerCase())}</b>.${d.b ? " Versi yang berlaku sekarang digantikan." : ""} Siapa yang membaca diubah lewat tombol Ubah.`, isian: [{ nama: "mulai", label: "Mulai berlaku", jenis: "tanggal", awal: hariIni() }], tombol: "Sahkan", utama: true,
      kirim: n => dkTulis("sahkanDokumen", { idPermintaan: idp, id: d.id, versi: v.c, untuk: v.u, mulai: n.mulai }, "Sudah disahkan.").then(() => { S.draf = false; dkLayar(); return true; }), diLuar: t => { S.kabar = t; S.kabarG = true; dkLayar(); } });
  },
  buang: () => {
    const d = dok(S.buka), v = d && kini(d); if (!v) return; const draf = v === d.f, idp = kunciBaru();
    rjdKartu_({ judul: draf ? "Buang draf ini?" : "Cabut dokumen ini?", siapa: e(v.j), ket: draf ? (d.b ? "Yang berlaku tetap ada dan tetap dibaca staf." : "Dokumennya hilang dari halaman ini.") : "Dokumennya langsung hilang dari semua orang" + (d.f ? ", termasuk draf barunya." : "."), tombol: draf ? "Buang" : "Cabut", bahaya: true,
      kirim: () => dkTulis("cabutDokumen", { idPermintaan: idp, id: d.id, versi: v.c }, draf ? "Drafnya dibuang." : "Dokumennya dicabut.").then(() => { S.draf = false; if (!dok(d.id)) { S.buka = ""; keAlamat(); } dkLayar(); return true; }), diLuar: t => { S.kabar = t; S.kabarG = true; dkLayar(); } });
  },
  awal: b => { if (S.sibuk) return; S.sibuk = true; b.disabled = true; b.textContent = "Memasukkan..."; S.idpAwal = S.idpAwal || kunciBaru(); dkTulis("isiDokumenAwal", { idPermintaan: S.idpAwal }, "").then(d => { S.kabar = `${d.ditulis || D.dok.length} dokumen masuk sebagai draf.`; S.idpAwal = ""; }, g => { S.kabar = g.message; S.kabarG = true; }).then(() => { S.sibuk = false; if (!lebar()) S.buka = ""; dkLayar(); }); }
};
function keAlamat() { try { history.replaceState(null, "", location.pathname + location.search + (S.buka ? "#" + S.buka : "")); } catch (x) { /* alamatnya saja yang tidak ikut */ } }

/* ---------- menggambar ---------- */
function dkLayar() {
  const w = dkEl_("dk-app"); if (!w) return; const d = dok(S.buka), L = lebar(), hp = !L && !!d, nD = D.dok.filter(x => x.f).length;
  if (S.f) { w.innerHTML = dkIsian(); hitung(); return; }
  if (!S.siap) { w.innerHTML = kepala("") + `<div class="lh-kartu"><div class="lh-ksg${S.galat ? "" : " lh-muat"}"${S.galat ? ' role="alert"' : ""}><b>${S.galat ? "Dokumennya tidak terbuka" : "Membuka dokumen"}</b>${S.galat ? e(S.galat) + '<button type="button" class="lh-btn" data-dk="segar">Coba lagi</button>' : "<i></i>"}</div></div>`; return; }
  const kabar = S.kabar || S.basi ? `<p class="dk-ps${S.kabarG || S.basi ? " lh-red" : ""}" role="status">${e(S.kabar || "Belum diperbarui: " + S.basi)}</p>` : "";
  if (hp) { w.innerHTML = `<button type="button" class="lh-bal" data-dk="daftar">${ik("kiri")} Semua dokumen</button>${kabar}${bacaan(d)}`; return; }
  const cari = $("#dk-q"), fk = cari && document.activeElement === cari ? cari.selectionStart : -1;
  w.innerHTML = kepala(D.dok.length ? `${D.dok.length} dokumen${D.hak.tulis && nD ? `, ${nD} belum disahkan` : ""}` : "") + `<div class="lh-alat"><div class="lh-cari">${ik("cari")}<input id="dk-q" type="search" placeholder="Cari di semua dokumen" aria-label="Cari di semua dokumen" autocomplete="off" value="${e(S.q)}"></div></div>${kabar}` +
    (L ? `<div class="dk-dua"><div class="dk-kiri" id="dk-daftar">${dkDaftar()}</div>${d ? bacaan(d) : '<div class="lh-kartu"><div class="lh-ksg"><b>Pilih dokumennya</b>Isinya tampil di sini.</div></div>'}</div>` : `<div id="dk-daftar">${dkDaftar()}</div>`);
  if (fk > -1) { const c = $("#dk-q"); c.focus(); c.setSelectionRange(fk, fk); }
}
const kepala = t => `<div class="dk-jd"><div class="lh-jdl"><h1>Dokumen &amp; Aturan</h1><p>${t || "Struktur, job desk, aturan, dan pengumuman RJD"}</p></div>${D.hak.tulis ? `<button type="button" class="lh-btn dk-ut dk-br" data-dk="baru">${ik("tambah", 15)} Dokumen baru</button>` : ""}</div>`;

document.addEventListener("click", ev => { const t = ev.target.closest && ev.target.closest("#dk-app [data-dk]"); if (t && !t.disabled && AK[t.dataset.dk]) AK[t.dataset.dk](t.dataset.dk === "simpan" || t.dataset.dk === "awal" ? t : t.dataset.v); });
let jeda = 0; document.addEventListener("input", ev => {
  if (ev.target.id === "dk-q") { S.q = ev.target.value; const k = dkEl_("dk-daftar"); if (k) k.innerHTML = dkDaftar(); }   // daftarnya saja: kotaknya tidak digambar ulang selama diketik
  else if (ev.target.id === "dk-i") { clearTimeout(jeda); jeda = setTimeout(hitung, 120); } if (S.f) galatF("");
});
addEventListener("popstate", () => { if (lewat) { lewat = false; const h = location.hash.slice(1); if (h !== S.buka) try { history[S.buka && !h && !lebar() ? "pushState" : "replaceState"](null, "", location.pathname + location.search + (S.buka ? "#" + S.buka : "")); } catch (x) { /* alamatnya saja */ } return; } if (S.f) { if (S.f.kirim || berubah()) { try { history.pushState({ dkForm: 1 }, "", location.href); } catch (x) { /* sudah pindah */ } if (!S.f.kirim) tinggal(() => tutupForm()); return; } tutupForm(true); return; } if (S.siap) { dariAlamat(); dkLayar(); } });
addEventListener("beforeunload", ev => { if (berubah()) { ev.preventDefault(); ev.returnValue = ""; } });
let lb = lebar(); addEventListener("resize", () => { if (lebar() !== lb) { lb = lebar(); if (S.siap && !S.f) dkLayar(); } });
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.siap && DK_ID_TOKEN && !S.muat && !S.f && !$("#rjd-ml[open]") && Date.now() - S.waktu > 36e5) dkMuat(); });

window.dkBuka_ = () => { if (!S.siap) dkMuat(); else dkLayar(); };
window.dkKosongkan_ = () => { const s = S.sesi + 1; S = AWAL(); S.sesi = s; D = { dok: [], rak: [], hak: {}, cabut: [], awal: 0 }; const w = dkEl_("dk-app"); if (w) w.innerHTML = ""; };
window.dkGambar_ = dkGambar_;
})();

(function () {
  const mulai = function () { dkPasangKerangka_(); DK_ID_TOKEN = dkBacaSesi_(); if (DK_ID_TOKEN) dkMulai(); else dkTampilLogin_(""); };
  if (typeof rjdSaatDomSiap_ === "function") rjdSaatDomSiap_(mulai); else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mulai); else mulai();
})();
