/**
 * simpro-ukur-waktu.js -- tab Ukur waktu di /p/pecah-proses.html: proses mana yang perlu diukur, stopwatch untuk mengukurnya di line, dan hasilnya dipakai (31 Des 2026, SPEC-UKUR-WAKTU.md Tahap 2).
 * Butuh gs >= yang memuat ukur-waktu.js (getUkurWaktu, simpanUkurWaktu, batalUkurWaktu, pakaiUkurWaktu).
 *
 * Dimuat SEBELUM simpro-pecah-proses.js (urutannya di VERSI.json). Halaman itu memanggil uwPasang_(J) dengan alat dan isinya; yang dikembalikan dipakai menggambar tabnya. Berkas ini gagal dimuat =
 * tabnya tidak ada, dua tab yang lain tetap jalan. Tidak ada barang atau proses yang dimuat dua kali: semuanya dari D milik halaman itu.
 *
 * Tiga layar: daftar barang di order berjalan, proses satu barang, stopwatch.
 *
 * DRAF. Sinyal di area jahit bisa putus, jadi tiap ketukan langsung dicatat di HP (localStorage "uw_draf", per akun dan per proses), termasuk kapan pcs yang sedang berjalan dimulai: halaman yang
 * dimuat ulang meneruskan jamnya. Sesudah Simpan ditekan drafnya TERKUNCI (kirim = 1) sampai server menjawab. Sebabnya: kiriman ulang memakai idPermintaan yang sama, dan server menjawab dengan
 * ukuran yang sudah tercatat, jadi pcs yang ditambahkan di antaranya akan hilang tanpa kabar.
 *
 * PERKIRAAN hanya dipakai untuk mengurutkan dan membandingkan. Tidak pernah ditulis ke mana pun dari sini (tombol "Pakai perkiraan" = Tahap 1, belum dibangun).
 */
window.uwPasang_ = function (J) {
"use strict";
const { e, ik, A, N, tg, angka, ukur, bArt, pakai, kunciBaru, lebar, pasang } = J, KD = "uw_draf", el = id => document.getElementById(id);
const AWAL = () => ({ siap: false, muat: false, galat: "", basi: "", ukuran: [], hak: {}, aturan: null, lewati: [], sisa: null, sisaG: "", op: null, opG: "", k: "", id: "", buka: {}, simpan: true });
let U = AWAL(), DR = null, detak = 0, ulang = 0, PK = {}, kunciLayar = null;

/* ---------- draf di HP ----------  { id, o akun, k barang, p nama proses, s [detik], b [nomor yang dibuang], m waktu mulai pcs yang berjalan atau 0, op, rt, t, c, idp, kirim, g sebab ditolak, w } */
const siapa = () => N(typeof rjdEmailLogin_ === "function" ? rjdEmailLogin_() : ""), semuaD = () => { try { return JSON.parse(localStorage.getItem(KD) || "{}") || {}; } catch (x) { return {}; } };
function draf() { if (DR && DR.siapa === siapa()) return DR.d; const s = siapa(), a = semuaD(); DR = { siapa: s, d: {} }; Object.keys(a).forEach(k => { if (k.startsWith(s + "|") && Array.isArray(a[k].s)) DR.d[a[k].id] = Object.assign(a[k], { o: s }); }); return DR.d; }
/** Hanya draf ini yang ditulis: tab lain dan akun lain di HP yang sama tidak tersentuh. */
function catatD(d, hapus) {
  const m = draf(); d.w = Date.now(); if (d.o === siapa()) { if (hapus) delete m[d.id]; else m[d.id] = d; }   // d.o = akunnya: jawaban yang datang sesudah orangnya keluar tetap ditulis ke miliknya
  try { const a = semuaD(), k = d.o + "|" + d.id; if (hapus) delete a[k]; else a[k] = Object.assign({}, d, { sedang: undefined }); Object.keys(a).forEach(x => { if (!a[x].kirim && Date.now() - a[x].w > 30 * 864e5) delete a[x]; }); localStorage.setItem(KD, JSON.stringify(a)); U.simpan = true; } catch (x) { U.simpan = false; }
}
const tunda = () => Object.values(draf()).filter(d => d.kirim), berjalan = d => d.m && Date.now() - d.m < U.aturan.detik * 1000 ? d.m : 0;

/* ---------- perkiraan (SPEC-UKUR-WAKTU 5.1) ----------  nilai tengah paling banyak 7 waktu terbaru proses senama di keluarga barang yang sama; tidak ada = dari keluarga lain */
const KEL = [["kemeja", /kemeja|koko/], ["gamis", /gamis/], ["dress", /dress/], ["celana", /celana/], ["rok", /\brok\b/], ["tunik", /tunic|tunik/], ["blouse", /blouse|blus/], ["jaket", /jacket|jaket/]], kel = st => (KEL.find(x => x[1].test(N(st))) || ["lain"])[0];
const PADAN = { tindes: "tindas", bartek: "bartack", rit: "resleting", sambungan: "sambung" }, samakan = p => N(p).replace(/\([^)]*\)/g, " ").replace(/[&+]/g, " ").split(/\s+/).filter(x => x && x !== "dan").map(x => PADAN[x] || x).sort().join(" ");
let IX = null, IXa = null;
function indeks() { const a = J.D().a; if (IX && IXa === a) return IX; IX = {}; IXa = a; a.forEach(b => { const kl = kel(b.st); b.r.forEach(r => { if (N(r.d) !== "sewing" || !ukur(r.ct) || r.kira) return; const k = samakan(r.p); (IX[k] = IX[k] || []).push([kl, r.ct, b.k]); }); }); return IX; }   // D.a terbaru dulu
function kira(b, r) {
  const a = (indeks()[samakan(r.p)] || []).filter(x => x[2] !== b.k), kl = kel(b.st), s = a.filter(x => x[0] === kl), z = (s.length ? s : a).slice(0, 7).map(x => x[1]).sort((x, y) => x - y), m = z.length >> 1; if (!z.length) return null;
  return { ct: Math.round((z.length % 2 ? z[m] : (z[m - 1] + z[m]) / 2) * 10) / 10, kel: s.length > 0, kuat: s.length >= 3 && z[z.length - 1] <= 1.5 * z[0] };
}

/* ---------- isi satu barang ----------  X = satu proses jahit: { r baris pecah proses, u ukuran terakhirnya, j keadaan, k perkiraan, sisa, lapor, v detik terbaik yang ada }
   j: tunggu = ada hasil ukur yang belum dipakai; kosong; kira = masih perkiraan; ada = sudah ada waktunya */
function sisaB(b) {
  const kn = N(b.ar) + "|" + N(b.st), a = (U.sisa || []).filter(x => x[1].includes(kn) && b.po.some(p => p[0] === x[0])); if (!a.length) return null;
  const tahu = a.filter(x => x[4] !== null); return { hari: Math.max(...a.map(x => x[3])), pcs: tahu.length ? tahu.reduce((s, x) => s + x[4], 0) : null, sub: a.every(x => x[5]), proses: p => { let n = 0, l = 0; a.forEach(x => { const y = x[6].find(z => N(z[0]) === N(p)); n += y ? y[1] : x[4] || 0; if (y && y[2]) l = 1; }); return [n, l]; } };
}
function isiB(b, akhir) {
  const R = b.r.filter(r => N(r.d) === "sewing" && !U.lewati.some(x => N(r.p).includes(x))); if (!R.length) return null; const s = sisaB(b);
  const X = R.map(r => { const u = akhir[r.id], k = kira(b, r), [n, l] = s ? s.proses(r.p) : [0, 0]; return { r, u, k, j: u && !u.pakai ? "tunggu" : !ukur(r.ct) ? "kosong" : r.kira ? "kira" : "ada", sisa: n, lapor: l, v: ukur(r.ct) ? r.ct : k ? k.ct : 0 }; });
  // Urutannya: yang tidak bisa dikira, lalu yang sudah dilaporkan (jahitannya habis lebih dulu, dan pcs yang sudah dilaporkan menunggu waktunya), lalu pekerjaan yang tersisa paling banyak
  const lama = X.slice().sort((x, y) => y.v - x.v).slice(0, U.aturan.terlama), pl = X.filter(x => x.j === "kosong" || x.j === "kira"), lewat = pl.filter(x => x.k && x.k.kel && !lama.includes(x)), urut = (x, y) => !!x.v - !!y.v || y.lapor - x.lapor || y.v * y.sisa - x.v * x.sisa || y.v - x.v;
  const perlu = pl.filter(x => !lewat.includes(x)).sort(urut); return { b, s, X, perlu, lewat: lewat.sort(urut), tunggu: X.filter(x => x.j === "tunggu"), ada: X.filter(x => x.j === "ada"), menit: perlu.reduce((t, x) => t + x.v * x.sisa, 0), buta: pl.filter(x => x.lapor).length };
}
const akhirU = () => { const m = {}; U.ukuran.forEach(x => { m[x.pp] = x; }); return m; }, cariP = id => { for (const b of J.D().a) for (const r of b.r) if (r.id === id) return { b, r }; return null; }, det = n => angka(n) + " detik";
const kerja = s => !s ? "" : s.sub ? "Seluruhnya dijahit subkon" : (s.hari ? `Sudah ${s.hari} hari dijahit` : "Belum mulai dijahit") + (s.pcs === null ? "" : s.pcs > 0 ? `, sisa ${A(s.pcs)} pcs` : ", semuanya sudah disetor");

/* ---------- server ---------- */
function uwMuat() {
  const u = U, sejak = Date.now(); u.muat = true; u.galat = u.basi = u.sisaG = ""; kirimSemua();
  ppKirim_("getUkurWaktu", {}).then(d => { u.ukuran = d.ukuran.concat(u.ukuran.filter(x => x.di > sejak && !d.ukuran.some(y => y.id === x.id))); /* yang tersimpan selagi daftar ini dibaca */ u.hak = d.hak; u.aturan = d.aturan; u.lewati = d.lewati; u.siap = true; }, g => { u[u.siap ? "basi" : "galat"] = g.message; }).then(() => { u.muat = false; if (u === U) J.gambar(); });
  ppKirim_("getUkurWaktu", { bagian: "sisa" }).then(d => { u.sisa = d.sisa; }, g => { u.sisaG = g.message; }).then(() => { if (u === U) J.gambar(); });
}
function muatOp() { const u = U; if (u.op) return; u.opG = ""; ppKirim_("getUkurWaktu", { bagian: "operator" }).then(d => { u.op = d.operator; }, g => { u.opG = g.message; }).then(() => { if (u === U && U.id) segar(); }); }
/** Draf yang sudah ditekan Simpan. Putus = tetap di HP dan dikirim lagi; ditolak = kembali bisa diubah, sebabnya ditulis. */
function kirimD(d) {
  if (d.sedang) return; d.sedang = true; d.kirim = 1; d.g = ""; d.m = 0; catatD(d); const u = U;
  ppKirim_("simpanUkurWaktu", { idPermintaan: d.idp, id: d.id, siklus: d.s, buang: d.b, rating: d.rt, tempat: d.t, operator: d.op, catatan: d.c }).then(j => {
    d.sedang = false; catatD(d, true); if (u !== U) return; if (!j.batal && !u.ukuran.some(x => x.id === j.ukuran.id)) u.ukuran.push(Object.assign(j.ukuran, { di: Date.now() })); J.kabar(`${d.p} tersimpan: ${det(j.ukuran.h)}.`); if (u.id === d.id) { u.id = ""; scrollTo(0, 0); } J.gambar();
  }, g => { d.sedang = false; if (/terputus|tidak terbaca/.test(g.message)) { clearTimeout(ulang); ulang = setTimeout(kirimSemua, 6e4); } else { d.kirim = 0; d.g = g.message; } catatD(d); if (u === U) J.gambar(); });
}
function kirimSemua() { if (PP_ID_TOKEN) tunda().forEach(kirimD); }
function kirimPakai(b, X, alasan) {
  const uk = X.map(x => [x.u.id, x.r.ct]), k = JSON.stringify(uk), idp = PK[k] = PK[k] || kunciBaru(), u = U;
  return ppKirim_("pakaiUkurWaktu", { idPermintaan: idp, barang: [b.br, b.ar, b.st], ukur: uk, alasan: alasan || "" }).then(d => {
    delete PK[k]; if (u !== U) return true; const m = {}; d.ukuran.forEach(x => { m[x.id] = x; }); u.ukuran = u.ukuran.map(x => m[x.id] || x); setTimeout(() => { J.terima(d, true); J.kabar(X.length > 1 ? `${X.length} waktu proses ${b.st || b.ar} sudah memakai hasil ukur.` : `Waktu ${X[0].r.p} sekarang ${det(X[0].u.h)}.`); J.kirimAs(); }, 0); return true;
  }, g => { if (/terputus|tidak terbaca/.test(g.message)) return g.message + " Tekan sekali lagi."; delete PK[k]; return g.message; });
}

/* ---------- daftar barang ---------- */
function barisBrg(i) {
  const n = i.perlu.length, t = [kerja(i.s), `${i.ada.length} dari ${i.X.length} proses jahit sudah ada waktunya`].filter(Boolean).join(". ");
  return `<button type="button" class="lh-r${lebar() && U.k === i.b.k ? " lh-pilih" : ""}" data-pp="uwbuka" data-v="${e(i.b.k)}"><b>${e(i.b.st || i.b.ar)}</b><i>${n ? n + " perlu diukur" : i.tunggu.length ? "Siap dipakai" : "Lengkap"}</i>${ik("kanan")}<small>${e(bArt(i.b))}</small><small></small><small class="uw-lb">${t}.</small>${i.tunggu.length ? `<small class="uw-lb uw-bg">${i.tunggu.length} hasil ukur menunggu dipakai</small>` : ""}${i.buta ? `<small class="lh-kun">${i.buta} proses sudah dilaporkan tanpa waktu</small>` : ""}</button>`;
}
function uwDaftar(I) {
  const jalan = i => i.s && i.s.hari ? 1 : 0, sub = i => i.s && i.s.sub ? 1 : 0, a = I.filter(i => i.perlu.length || i.tunggu.length).sort((x, y) => sub(x) - sub(y) || jalan(y) - jalan(x) || y.menit - x.menit || y.perlu.length - x.perlu.length), l = I.filter(i => !a.includes(i)), p = J.D().perlu.length;
  return `<div class="lh-kartu" id="uw-daftar"><div class="lh-kj"><h2>${a.length ? `${a.length} barang perlu diukur` : "Tidak ada yang perlu diukur"}</h2><span>order berjalan</span></div>` +
    (U.sisaG ? `<p class="pp-kcl lh-red" role="alert">Sisa jahitannya belum bisa dihitung, jadi urutannya belum menurut pekerjaan terbanyak. ${e(U.sisaG)} <button type="button" class="lh-tt" data-pp="perbarui">Coba lagi</button></p>` : !U.sisa ? '<p class="pp-kcl" role="status">Menghitung sisa jahitannya. Urutannya menyusul.</p>' : "") +
    (a.map(barisBrg).join("") || '<div class="lh-ksg">Semua proses yang penting di order berjalan sudah ada waktunya.</div>') + (l.length ? `<button type="button" class="lh-lagi" data-pp="uwlipat" data-v="lengkap" aria-expanded="${!!U.buka.lengkap}">${U.buka.lengkap ? "Sembunyikan" : "Tampilkan"} ${l.length} barang yang sudah lengkap</button>${U.buka.lengkap ? l.map(barisBrg).join("") : ""}` : "") +
    (p ? `<p class="lh-ket">${p} barang di order berjalan belum punya pecah proses, jadi belum bisa diukur. <button type="button" class="lh-tt" data-pp="tab" data-v="barang">Lihat barangnya</button></p>` : "") + "</div>";
}

/* ---------- proses satu barang ---------- */
const dasar = x => ukur(x.r.ct) && !x.r.kira ? ["sekarang", x.r.ct] : x.r.kira ? ["perkiraan", x.r.ct] : x.k ? ["perkiraan", x.k.ct] : null, jauh = x => { const d = dasar(x); return d ? Math.round(Math.abs(x.u.h - d[1]) / d[1] * 100) : 0; };
function barisP(x) {
  const d = draf()[x.r.id], k = x.j === "ada" ? det(x.r.ct) : x.k ? `kira-kira ${det(x.r.kira ? x.r.ct : x.k.ct)}` : "belum ada perkiraan", t = U.hak.ukur ? "button" : "div";
  const s = d && d.kirim ? '<small class="uw-lb lh-kun">Belum terkirim</small>' : d && d.g ? `<small class="uw-lb lh-red">Belum tersimpan: ${e(d.g)}</small>` : d && d.s.length ? `<small class="uw-lb uw-bg">${d.s.length} pcs sudah diukur, belum disimpan</small>` : "";
  return `<${t}${t === "button" ? ` type="button" data-pp="uwukur" data-v="${e(x.r.id)}"` : ""} class="lh-r"><b>${e(x.r.p)}</b><i class="${x.j === "ada" ? "" : "uw-kr"}">${k}</i>${t === "button" ? ik("kanan") : ""}<small>${!U.sisa || x.j === "ada" && !x.sisa ? "" : x.sisa > 0 ? `sisa ${A(x.sisa)} pcs` : x.lapor ? "sudah habis dijahit" : ""}</small><small class="${x.lapor && x.j !== "ada" ? "pp-kun" : ""}">${x.lapor && x.j !== "ada" ? "sudah dilaporkan" : x.j === "ada" && x.u && x.u.h === x.r.ct ? "hasil ukur" : ""}</small>${s}</${t}>`;
}
function barisS(x) {
  const u = x.u, d = dasar(x), j = jauh(x), t = [`${u.n} pcs`, u.rt !== 100 && `rating ${u.rt}`, u.t === "Sampel" && "di sampel", u.op].filter(Boolean).join(", ");
  return `<div class="uw-sp"><div><b>${e(x.r.p)}</b><small>${d ? `${d[0]} ${det(d[1])}` : "belum pernah ada waktunya"}</small></div><i>${det(u.h)}</i><small class="uw-lb">${e(t)}. ${e(u.o)}, ${tg(u.w)} ${e(u.w.slice(11, 16).replace(":", "."))}${u.c ? `. ${e(u.c)}` : ""}</small>${j > 50 ? `<small class="uw-lb lh-kun">Beda ${j}% dari ${d[0] === "sekarang" ? "waktu sekarang" : "perkiraannya"}. Periksa dulu.</small>` : ""}<div class="uw-tm">${U.hak.pakai ? `<button type="button" class="lh-tt" data-pp="uwpakai" data-v="${e(x.r.id)}">Pakai</button>` : ""}${U.hak.ukur ? `<button type="button" class="lh-tt" data-pp="uwukur" data-v="${e(x.r.id)}">Ukur lagi</button>` : ""}${u.milik ? `<button type="button" class="lh-tt" data-pp="uwbatal" data-v="${e(u.id)}">Batalkan</button>` : ""}</div></div>`;
}
function proses(i) {
  const b = i.b, lipat = (k, a, buka, tutup) => !a.length ? "" : `<button type="button" class="lh-lagi" data-pp="uwlipat" data-v="${k}" aria-expanded="${!!U.buka[k]}">${U.buka[k] ? tutup : buka}</button>${U.buka[k] ? a.map(barisP).join("") : ""}`, n = i.tunggu.length;
  return `<div class="uw-dua"><div class="lh-kartu" id="uw-proses"><div class="lh-kj"><h2>${e(b.st || b.ar)}</h2><span>${i.ada.length} dari ${i.X.length} sudah ada waktunya</span></div><p class="pp-kcl">${e(bArt(b))}. ${i.s ? kerja(i.s) + ". " : ""}Dipakai ${e(pakai(b))}.</p>` +
    (n ? `<div id="uw-siap"><div class="lh-g"><b>${n} hasil ukur ${U.hak.pakai ? "siap dipakai" : "menunggu dipakai admin"}</b><span></span></div>${i.tunggu.map(barisS).join("")}${U.hak.pakai && n > 1 ? `<div class="pp-kaki"><span class="pp-kcl">Waktu prosesnya berganti sesudah dipakai.</span><button type="button" class="lh-btn pp-ut" data-pp="uwpakai" data-v="">Pakai semua</button></div>` : ""}</div>` : "") +
    (i.perlu.length ? `<div class="lh-g"><b>${i.perlu.length} proses perlu diukur</b><span>paling perlu dulu</span></div>${i.perlu.map(barisP).join("")}` : n ? "" : '<div class="lh-ksg"><b>Tidak ada yang perlu diukur</b></div>') +
    lipat("lewat", i.lewat, `Tampilkan ${i.lewat.length} proses yang boleh dilewati`, `Sembunyikan yang boleh dilewati`) + (U.buka.lewat && i.lewat.length ? '<p class="lh-ket">Prosesnya singkat, dan waktunya sudah bisa dikira dari barang sejenis.</p>' : "") + lipat("ada", i.ada, `Tampilkan ${i.ada.length} proses yang sudah ada waktunya`, "Sembunyikan yang sudah ada waktunya") +
    (U.hak.ukur ? "" : '<p class="lh-ket">Mengukur waktu proses dilakukan tim sampel dan admin.</p>') + "</div></div>";
}

/* ---------- stopwatch ----------  Kerangkanya digambar sekali; sesudah itu hanya bagiannya yang berganti, supaya catatan yang sedang diketik dan tombol yang sedang ditekan tidak hilang. */
function uwHasil(d) { const a = d.s.filter((x, i) => !d.b.includes(i + 1)), n = a.length, r = n ? a.reduce((x, y) => x + y, 0) / n : 0; return { n, rata: Math.round(r * 10) / 10, h: Math.round(r * d.rt / 10) / 10, min: Math.min(...a), max: Math.max(...a), beda: n > 1 ? (Math.max(...a) - Math.min(...a)) / r : 0 }; }
function uwSaran(d) { const T = U.aturan, h = uwHasil(d); if (!d.s.length) return `Tekan Mulai saat operator mengambil potongannya, lalu Selesai 1 pcs tiap satu pcs jadi. Ukur ${T.pcs} pcs berturut-turut.`; if (!h.n) return "Semua pcs-nya dibuang. Ukur lagi, atau kembalikan salah satu."; if (h.n < T.pcs) return `Ukur ${T.pcs - h.n} pcs lagi.`; if (h.beda > T.beda && h.n < T.lanjut) return `Selisihnya masih besar, ${angka(h.min)} sampai ${angka(h.max)} detik. Teruskan sampai ${T.lanjut} pcs, atau buang yang terganggu.`; return "Sudah cukup."; }
function layar() {
  const p = cariP(U.id), d = draf()[U.id], k = kira(p.b, p.r), pil = (nama, a, v) => `<div class="uw-seg" role="radiogroup" aria-label="${nama}">${a.map(x => `<button type="button" role="radio" data-pp="uwset" data-v="${nama}|${x}" aria-checked="${v === x}">${x === "Line" ? "Di line" : x}</button>`).join("")}</div>`;
  return `<button type="button" class="lh-bal" data-pp="uwtutup">${ik("kiri")} Semua proses</button><div class="lh-kartu" id="uw-ukur"><div class="lh-kj"><h2>${e(p.r.p)}</h2><span>${ukur(p.r.ct) && !p.r.kira ? `sekarang ${det(p.r.ct)}` : k ? `kira-kira ${det(k.ct)}` : ""}</span></div><p class="pp-kcl">${e([p.b.st, bArt(p.b)].filter(Boolean).join(", "))}</p>` +
    `<div id="uw-kirim" role="status" hidden></div><div id="uw-alat"><div class="uw-jam"><b id="uw-detik">0,0</b><span id="uw-ke"></span></div><div class="uw-tb"><button type="button" class="uw-ut" id="uw-ut" data-pp="uwtekan"></button><button type="button" class="lh-btn" id="uw-stop" data-pp="uwstop">Berhenti</button></div><div id="uw-daftar-pcs"></div><p class="pp-kcl" id="uw-saran" role="status"></p>` +
    `<div class="uw-isi"><label class="pp-lb">Operator<select class="pp-is" id="uw-op" data-uw="op"></select></label><div class="pp-lb"><span>Kecepatan kerjanya</span>${pil("rt", U.aturan.rating, d.rt)}<small>100 = kecepatan biasa. Ragu? Biarkan 100.</small></div><div class="pp-lb"><span>Tempat mengukur</span>${pil("t", U.aturan.tempat, d.t)}</div><label class="pp-lb">Catatan<input class="pp-is" data-uw="c" maxlength="${U.aturan.catatan}" autocomplete="off" placeholder="Boleh kosong" value="${e(d.c)}"></label></div></div><div id="uw-kaki"></div></div>`;
}
function isiOp(d) {
  const s = el("uw-op"); if (!s || s.__op === U.op) return; s.__op = U.op; const g = {}; (U.op || []).forEach(x => { (g[x[1]] = g[x[1]] || []).push(x[0]); }); const ada = !d.op || (U.op || []).some(x => x[0] === d.op);
  s.innerHTML = `<option value="">${U.op ? "Belum dipilih" : "Memuat nama..."}</option>${ada ? "" : `<option>${e(d.op)}</option>`}${Object.keys(g).sort().map(l => `<optgroup label="${e(l)}">${g[l].map(n => `<option>${e(n)}</option>`).join("")}</optgroup>`).join("")}`; s.value = d.op;
}
function segar() {
  const d = draf()[U.id]; if (!d || !el("uw-ukur")) return; const h = uwHasil(d), jalan = berjalan(d), penuh = d.s.length >= U.aturan.siklus; if (d.m && !jalan) { d.m = 0; catatD(d); }
  const kr = el("uw-kirim"); kr.hidden = !d.kirim; el("uw-alat").hidden = !!d.kirim; pasang(kr, !d.kirim ? "" : `<div class="lh-ksg"><b>${d.sedang ? "Menyimpan..." : "Belum terkirim"}</b>${uwHasil(d).n} pcs, hasilnya ${det(h.h)}.${d.sedang ? "" : ` Sudah tersimpan di HP ini dan dikirim sendiri begitu ada sinyal.<button type="button" class="lh-btn" data-pp="uwkirim">Kirim sekarang</button>`}</div>`);
  const t = el("uw-ut"); t.textContent = jalan ? "Selesai 1 pcs" : d.s.length ? "Lanjut mengukur" : "Mulai"; t.classList.toggle("uw-jln", !!jalan); t.disabled = penuh && !jalan; el("uw-stop").hidden = !jalan; el("uw-ke").textContent = jalan ? `pcs ke-${d.s.length + 1}` : penuh ? `sudah ${d.s.length} pcs` : "detik"; if (!jalan) el("uw-detik").textContent = "0,0";
  pasang(el("uw-daftar-pcs"), d.s.length ? `<div class="uw-pcs">${d.s.map((x, i) => { const b = d.b.includes(i + 1); return `<button type="button" data-pp="uwbuang" data-v="${i + 1}" aria-pressed="${b}" aria-label="Pcs ${i + 1}, ${det(x)}${b ? ", dibuang" : ""}"><small>${i + 1}</small>${x.toFixed(1).replace(".", ",")}</button>`; }).join("")}</div><p class="pp-kcl uw-ck">Ketuk angkanya untuk membuang pcs yang terganggu.</p>` : "");
  pasang(el("uw-saran"), uwSaran(d)); isiOp(d); if (U.opG && !U.op) el("uw-op").options[0].textContent = "Namanya belum bisa dimuat, boleh dikosongkan";
  pasang(el("uw-kaki"), d.kirim ? "" : `${d.g ? `<p class="pp-kcl lh-red" role="alert">Belum tersimpan: ${e(d.g)}</p>` : ""}${U.simpan ? "" : '<p class="pp-kcl lh-kun">HP ini tidak mengizinkan menyimpan sementara. Jangan menutup halaman sebelum disimpan.</p>'}<div class="pp-kaki"><span class="pp-kcl">${h.n ? `Hasilnya <b>${det(h.h)}</b> dari ${h.n} pcs${d.rt !== 100 ? `, rata-rata ${angka(h.rata)} x ${d.rt}%` : ""}` : "Belum ada pcs yang diukur"}</span><button type="button" class="lh-btn pp-ut" data-pp="uwsimpan" ${h.n ? "" : "disabled"}>Simpan</button></div>`);
  clearInterval(detak); if (jalan) { const tik = () => { const x = el("uw-detik"); if (!x || !d.m || U.id !== d.id) { clearInterval(detak); return; } x.textContent = ((Date.now() - d.m) / 1000).toFixed(1).replace(".", ","); }; tik(); detak = setInterval(tik, 100); } layarNyala(!!jalan);
}
/** Layar HP tidak padam selama jamnya berjalan. Peramban yang tidak punya: dibiarkan. */
function layarNyala(ya) { try { if (ya && !kunciLayar && navigator.wakeLock) { kunciLayar = 1; navigator.wakeLock.request("screen").then(k => { if (kunciLayar === 1) kunciLayar = k; else k.release(); k.addEventListener("release", () => { if (kunciLayar === k) kunciLayar = null; }); }, () => { kunciLayar = null; }); } else if (!ya && kunciLayar) { const k = kunciLayar; kunciLayar = null; if (k !== 1) k.release(); } } catch (x) { kunciLayar = null; } }
const ubahD = fn => { const d = draf()[U.id]; if (!d || d.kirim) return false; fn(d); d.g = ""; catatD(d); segar(); return false; };
/** Meninggalkan stopwatch: pcs yang sedang berjalan tidak dihitung, yang sudah selesai tetap di HP. */
function uwTutup() { const d = draf()[U.id]; if (d && !d.kirim) { d.m = 0; catatD(d, !d.s.length && !d.c); } U.id = ""; clearInterval(detak); layarNyala(false); }

const aksi = {
  uwbuka: v => { U.k = v; U.buka = { lengkap: U.buka.lengkap }; J.kabar(""); if (!lebar()) scrollTo(0, 0); }, uwtutupb: () => { U.k = ""; J.kabar(""); }, uwlipat: v => { U.buka[v] = !U.buka[v]; }, uwtutup: () => { uwTutup(); scrollTo(0, 0); },
  uwukur: v => { const p = cariP(v); if (!p || !U.hak.ukur) return; if (!draf()[v]) draf()[v] = { id: v, o: siapa(), k: p.b.k, p: p.r.p, s: [], b: [], m: 0, op: "", rt: 100, t: U.aturan.tempat[0], c: "", idp: kunciBaru(), kirim: 0, g: "", w: Date.now() }; U.id = v; J.kabar(""); muatOp(); scrollTo(0, 0); },
  uwtekan: () => ubahD(d => { const m = berjalan(d), t = Date.now(); if (!m) { if (d.s.length < U.aturan.siklus) d.m = t; return; } if (t - m < 1000) return; /* ketukan kembar */ d.s.push(Math.round((t - m) / 100) / 10); d.m = d.s.length < U.aturan.siklus ? t : 0; }),
  uwstop: () => ubahD(d => { d.m = 0; }), uwbuang: v => { ubahD(d => { const i = d.b.indexOf(+v); if (i === -1) d.b.push(+v); else d.b.splice(i, 1); d.b.sort((x, y) => x - y); }); const t = document.querySelector(`#uw-ukur [data-pp=uwbuang][data-v="${v}"]`); if (t) t.focus({ preventScroll: true }); return false; },
  uwset: v => { const [k, x] = v.split("|"); ubahD(d => { d[k] = k === "rt" ? +x : x; }); document.querySelectorAll(`#uw-ukur [data-pp=uwset][data-v^="${k}|"]`).forEach(b => b.setAttribute("aria-checked", b.dataset.v === v)); return false; },
  uwsimpan: () => { const d = draf()[U.id]; if (d && !d.kirim && uwHasil(d).n) { kirimD(d); segar(); scrollTo(0, 0); } return false; }, uwkirim: () => { kirimSemua(); J.gambar(); return false; },
  uwbatal: v => { const u = U, x = u.ukuran.find(y => y.id === v), idp = kunciBaru(); if (!x) return false; rjdKartu_({ judul: "Batalkan ukuran ini?", siapa: `${e(x.p)}, ${det(x.h)}`, ket: "Prosesnya kembali ke daftar yang perlu diukur.", tombol: "Batalkan", bahaya: true, tidak: "Biarkan", kirim: () => ppKirim_("batalUkurWaktu", { idPermintaan: idp, idUkur: v }).then(() => { u.ukuran = u.ukuran.filter(y => y.id !== v); if (u === U) setTimeout(() => { J.kabar(`Ukuran ${x.p} dibatalkan.`); J.gambar(); }, 0); return true; }, g => g.message) }); return false; },
  uwpakai: v => {
    const b = J.D().b[U.k], i = b && isiB(b, akhirU()), X = i ? i.tunggu.filter(x => !v || x.r.id === v) : []; if (!X.length || !U.hak.pakai) return false; const lama = {}; U.ukuran.forEach(x => { if (x.pakai) lama[x.pp] = x.h; }); const g = X.filter(x => lama[x.r.id] === x.r.ct && x.u.h !== x.r.ct), jh = X.filter(x => jauh(x) > 50);
    rjdKartu_({ judul: X.length > 1 ? `Pakai ${X.length} hasil ukur?` : "Pakai hasil ukur ini?", siapa: e(X.length > 1 ? [b.st, bArt(b)].filter(Boolean).join(", ") : `${X[0].r.p}, ${det(X[0].u.h)}`), ket: `Waktu prosesnya berganti di SIMPRO dan AppSheet. Laporan harian yang sudah ada ikut dihitung dengan waktu yang baru di Produktivitas.${jh.length ? ` <b>${jh.map(x => e(x.r.p)).join(", ")}</b> bedanya lebih dari separuh.` : ""}`,
      isian: g.length ? [{ nama: "alasan", label: `Kenapa ${g[0].r.p} diganti`, jenis: "teks", min: 5, maks: U.aturan.catatan, petunjuk: "Waktunya sudah dari hasil ukur" }] : [], tombol: "Pakai", utama: true, kirim: n => kirimPakai(b, X, n && n.alasan), diLuar: t => { J.kabar(t, true); J.gambar(); } }); return false;
  }
};
document.addEventListener("input", ev => { const t = ev.target, k = t.dataset && t.dataset.uw; if (!k || !t.closest("#uw-ukur")) return; const d = draf()[U.id]; if (!d || d.kirim) return; d[k] = t.value; catatD(d); });
addEventListener("online", kirimSemua); document.addEventListener("visibilitychange", () => { if (document.hidden) return; kirimSemua(); const d = U.id && draf()[U.id]; if (d && berjalan(d)) { kunciLayar = null; layarNyala(true); } });

return {
  aksi, muat: uwMuat, kirimSemua, siap: () => U.siap || U.muat,
  gambar(w) {
    if (U.id && (!U.siap || !cariP(U.id) || !draf()[U.id])) U.id = ""; if (U.id) { if (!el("uw-ukur") || w.__uw !== U.id) { w.innerHTML = layar(); w.__pp = null; w.__uw = U.id; } segar(); return; } w.__uw = null; clearInterval(detak);
    if (!U.siap) { pasang(w, `<div class="lh-kartu">${U.galat ? `<div class="lh-ksg" role="alert"><b>Hasil ukurnya belum bisa dimuat</b>${e(U.galat)}<button type="button" class="lh-btn" data-pp="perbarui">Coba lagi</button></div>` : '<div class="lh-ksg lh-muat" role="status"><b>Memuat hasil ukur</b><i></i></div>'}</div>`); return; }
    const a = akhirU(), I = J.D().a.filter(b => b.po.length).map(b => isiB(b, a)).filter(Boolean), i = I.find(x => x.b.k === U.k), t = tunda().filter(d => !d.sedang).length; if (!i) U.k = "";
    const atas = (t ? `<p class="pp-pesan lh-kun" id="uw-tunda" role="status">${t} ukuran belum terkirim. Sudah tersimpan di HP ini. <button type="button" class="lh-tt" data-pp="uwkirim">Kirim sekarang</button></p>` : "") + (U.basi ? `<p class="pp-pesan lh-red" role="alert">Hasil ukurnya belum bisa diperbarui, yang tampil isi sebelumnya. ${e(U.basi)}</p>` : "");
    pasang(w, atas + (!lebar() ? i ? `<button type="button" class="lh-bal" data-pp="uwtutupb">${ik("kiri")} Semua barang</button>${proses(i)}` : uwDaftar(I) : `<div class="lh-dk"><div class="lh-kiri">${uwDaftar(I)}</div>${i ? proses(i) : I.length ? '<div class="lh-kartu"><div class="lh-ksg"><b>Pilih barangnya</b>Proses yang perlu diukur tampil di sini.</div></div>' : ""}</div>`));
  },
  jam: () => !!U.id, terbuka: () => !!U.id || (!!U.k && !lebar()), kembali() { if (U.id) uwTutup(); else U.k = ""; J.kabar(""); },
  kosongkan() { clearInterval(detak); clearTimeout(ulang); layarNyala(false); U = AWAL(); DR = null; PK = {}; IX = null; }
};
};
