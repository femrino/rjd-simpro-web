/**
 * simpro-isi-laporan.js -- mengisi laporan harian di /p/laporan-harian.html (25 Des 2026, tahap 2; bentuknya dari pratinjau yang disetujui Femri). Butuh gs >= isi-laporan.js.
 *
 * Dua pemakai, satu layar:
 *   operator   masuk dengan nama dan PIN (tanpa Google). Tandanya di localStorage "op_sesi"; hanya dikirim ke rute op*. Alamat untuk operator: /p/laporan-harian.html#isi
 *   staf       pemilik dan admin, dari tombol di halaman Laporan Harian: mengisikan siapa saja sampai 31 hari ke belakang, menyalin ke arsip tanpa
 *              menunggu malam, dan membuat PIN.
 *
 * Kiriman yang jawabannya hilang bisa saja sudah tersimpan. Karena itu isiannya DIKUNCI sampai dikirim ulang apa adanya dengan ID Permintaan yang sama: kalau
 * boleh diubah dulu, server menganggapnya kiriman ulang dan perubahannya hilang tanpa kabar.
 *
 * Dimuat SEBELUM simpro-laporan-harian.js, yang bertanya ilOperator_() sebelum menampilkan login Google. Semua kelas berawalan il- dan dikurung .il-app.
 */
(function () {
"use strict";
const e = s => String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";"), $ = s => document.querySelector(s), A = n => Number(n || 0).toLocaleString("id-ID"), N = s => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
const ikon = (d, u) => `<svg aria-hidden="true" width="${u}" height="${u}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`, KANAN = ikon("m9 6 6 6-6 6", 16), TUTUP = ikon("M6 6l12 12M18 6 6 18", 20), KEMBALI = ikon("m15 5-7 7 7 7", 20);
const NH = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"], BL = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"], tgl = t => t ? `${NH[new Date(t + "T00:00:00Z").getUTCDay()]}, ${+t.slice(8, 10)} ${BL[t.slice(5, 7) - 1]}` : "";
const wib = () => new Date(Date.now() + 25200000).toISOString().slice(0, 10), J = o => Object.values(o).reduce((a, b) => a + (+b || 0), 0), nPO = id => { const i = String(id).indexOf("/"); return i === -1 ? id : id.slice(i + 1) || id; }, idBaru = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : "isi-" + Date.now() + "-" + Math.random().toString(16).slice(2);

const AWAL = () => ({ staf: false, muat: "", galat: "", D: null, hari: "", md: null, f: null, q: "", kir: "", catat: {}, sibuk: false, pesan: "", nama: "", daftarNama: null, pin: null, pinHasil: null, orang: null });
let S = AWAL(), jejak = false, putaran = 0, jeda;

// ---------- server ----------
const sesi = { baca() { try { return localStorage.getItem("op_sesi") || ""; } catch (x) { return S.token || ""; } }, simpan(t) { S.token = t; try { t ? localStorage.setItem("op_sesi", t) : localStorage.removeItem("op_sesi"); } catch (x) { /* mode pribadi: hanya sampai halamannya ditutup */ } },
  nama(n) { try { if (n) localStorage.setItem("op_nama", n); return localStorage.getItem("op_nama") || ""; } catch (x) { return n || ""; } } };
/** galat.putus = jawabannya tidak pernah sampai (boleh jadi sudah tersimpan); selain itu servernya menjawab, dan menolak. */
function ilKirim(aksi, isi) {
  const b = S.staf ? { idToken: LH_ID_TOKEN, action: aksi, payload: isi || {} } : { action: aksi, tokenOperator: sesi.baca(), payload: isi || {} }, putus = () => { const g = new Error("Sambungan terputus."); g.putus = true; throw g; };
  return fetch(LH_API_URL, { method: "POST", body: JSON.stringify(b) }).then(r => r.text()).then(null, putus).then(t => {
    let d; try { d = JSON.parse(t); } catch (x) { putus(); }
    if (!d || !d.success) { const g = new Error((d && d.error) || "Permintaan ditolak server."); g.habis = !!(d && d.opHabis); throw g; } return d;
  });
}
function habis(g) { if (!g.habis) return false; const n = S.nama || sesi.nama(); sesi.simpan(""); S = AWAL(); S.nama = n; putaran++; layarMasuk(g.message); return true; }
/** Jawaban muat, simpan, dan batal bentuknya sama; daftar order hanya ikut waktu memuat. */
function ilTerima(d) { const lama = S.D || {}; S.D = Object.assign({}, lama, d); S.hari = S.staf ? d.tanggal : [d.hariIni, d.kemarin].indexOf(S.hari) === -1 ? d.hariIni : S.hari; S.waktu = Date.now(); if (d.saya && !S.staf) S.nama = sesi.nama(d.saya.n); }
function ilMuat(tanggal) {
  const p = ++putaran; S.muat = "Memuat"; S.galat = ""; ilGambar();
  return ilKirim(S.staf ? "getIsiLaporan" : "opBuka", S.staf ? { tanggal: tanggal || S.hari || "" } : {}).then(d => { if (p === putaran) { S.muat = ""; ilTerima(d); ilGambar(); } }, g => { if (p === putaran && !habis(g)) { S.muat = ""; S.galat = g.message; ilGambar(); } });
}
const kunciCatat = f => [f.po, f.ar, f.st, f.d, f.pr].join("|");
function muatCatat() {
  const f = S.f, k = f && kunciCatat(f), p = putaran; if (!f || !f.pr || S.catat[k]) return; S.catat[k] = "tunggu"; const isi = { po: f.po, ar: f.ar, st: f.st, d: f.d, pr: f.pr };
  ilKirim(S.staf ? "getIsiLaporan" : "opTercatat", S.staf ? { catat: isi } : isi).then(d => { if (p !== putaran) return; S.catat[k] = d.catat; if (S.md === "form" && S.f && kunciCatat(S.f) === k) segarkanAngka(); }, g => { if (p !== putaran || habis(g)) return; delete S.catat[k]; });   // tanpa angkanya form tetap bisa diisi
}

// ---------- isi form ----------
const order = id => S.D.daftar.order.find(o => o.id === id), barang = f => f.po ? (order(f.po) || { item: [] }).item.find(x => x.ar === f.ar && x.st === f.st) : null, warna = f => { const b = barang(f), w = b && b.w.find(x => x[0] === f.w); return w ? w[1] : []; };
const sudah = (f, sz) => { const c = S.catat[kunciCatat(f)]; if (!c || c === "tunggu") return null; const l = f.asal; return ((c[N(f.w)] || {})[sz] || 0) - (l && kunciCatat(l) === kunciCatat(f) && N(l.w) === N(f.w) ? (l.isi.find(x => x[0] === sz) || [0, 0])[1] : 0); };   // yang sedang diperbaiki belum dibatalkan di server: angkanya dikeluarkan dulu
const ketUk = (f, sz, q) => { const s = sudah(f, sz); return s === null ? `dari ${A(q)}` : `tercatat ${A(s)} dari ${A(q)}`; };
const lebih = (f, sz, q) => { const s = sudah(f, sz), i = +f.isi[sz] || 0; return s !== null && i && s + i > q ? `Lebih ${A(s + i - q)} pcs dari potongan. Periksa lagi, kalau benar tetap bisa disimpan.` : ""; };
const kurang = f => !f.po ? "Pilih order dulu." : !f.pr ? "Pilih prosesnya." : !f.w ? "Pilih warnanya." : !J(f.isi) ? "Isi jumlah di salah satu ukuran." : !f.n ? "Pilih yang mengerjakan." : "";
const namaBarang = b => b.st && N(b.st) !== N(b.ar) ? b.st : "";
function segarkanAngka() { const f = S.f; warna(f).forEach(([s, q], i) => { const a = document.getElementById("il-t" + i), l = document.getElementById("il-l" + i); if (a) a.textContent = ketUk(f, s, q); if (l) l.textContent = lebih(f, s, q); }); }
const formBaru = x => { S.pesan = ""; return Object.assign({ n: S.staf ? "" : S.D.saya.n, t: S.hari, po: "", ar: "", st: "", d: "", pr: "", w: "", isi: {}, ct: "", ganti: "", asal: null, id: idBaru(), kunci: false }, x); };
const satuWarna = f => { const b = barang(f); f.w = b && b.w.length === 1 ? b.w[0][0] : ""; };

// ---------- kartu ----------
const kepala = (t, bk) => `<header class="${bk ? "il-bk" : ""}">${bk ? `<button type="button" class="il-ikn" data-il="ke" data-v="${bk}" aria-label="Kembali">${KEMBALI}</button>` : ""}<h2>${t}</h2><button type="button" class="il-ikn" data-il="tutup" aria-label="Tutup">${TUTUP}</button></header>`;
const pilih = (ke, isi, sub, ksg, mati) => `<button type="button" class="il-plh ${isi ? "" : "il-ksong"}" data-il="ke" data-v="${ke}" ${mati ? "disabled" : ""}><span>${isi ? e(isi) : ksg}${sub ? `<small>${e(sub)}</small>` : ""}</span>${KANAN}</button>`;
const baris = (aksi, v, b, s, mati) => `<button type="button" class="il-r ${s ? "" : "il-satu"}" data-il="${aksi}" data-v="${e(v)}" ${mati ? "disabled" : ""}><b>${e(b)}</b>${s ? `<small>${e(s)}</small>` : ""}</button>`;
const kosong = (b, t) => `<div class="il-ksg"><b>${b}</b>${t}</div>`, cariKotak = t => `<div class="il-br il-cari"><input class="il-teks" id="il-q" placeholder="${t}" aria-label="${t}" autocomplete="off" value="${e(S.q)}"></div>`, cocok = (...a) => a.join(" ").toLowerCase().includes(S.q.trim().toLowerCase());
const pesan = () => S.pesan ? `<p class="il-red" role="alert">${e(S.pesan)}</p>` : "";
function kaki() { const f = S.f, k = kurang(f); return `${pesan() || (k ? `<p>${k}</p>` : "")}<button type="button" class="il-utm" data-il="simpan" ${k || S.sibuk ? "disabled" : ""}>${S.sibuk ? "Menyimpan" : f.kunci ? "Kirim lagi" : k ? "Simpan" : `Simpan ${A(J(f.isi))} pcs`}</button>`; }
const DAFTAR = {
  order() {
    const a = []; S.D.daftar.order.forEach((o, i) => o.item.forEach((b, j) => { if (cocok(o.id, b.br, b.ar, b.st)) a.push(baris("order", i + "|" + j, nPO(o.id), b.pr.length ? [namaBarang(b) || b.ar, b.br].filter(Boolean).join(", ") : "Daftar prosesnya belum ada, beri tahu admin", !b.pr.length)); }));
    return a.join("") || (S.D.daftar.order.length ? kosong("Tidak ketemu", "Coba kata lain.") : kosong("Belum ada order berjalan", "Beri tahu admin."));
  },
  proses() {
    const b = barang(S.f), L = S.D.daftar, g = new Map(); b.pr.forEach(([d, p], i) => { if (cocok(L.p[p], L.d[d])) { if (!g.has(d)) g.set(d, []); g.get(d).push(baris("proses", i, L.p[p])); } });
    const milik = N(S.D.saya.d); return [...g].sort((x, y) => (N(L.d[y[0]]) === milik) - (N(L.d[x[0]]) === milik)).map(([d, r]) => `<div class="il-g">${e(L.d[d])}</div>${r.join("")}`).join("") || kosong("Tidak ketemu", "Coba kata lain.");
  },
  orang() { return S.D.orang.filter(n => cocok(n)).map(n => baris("orang", n, n, !S.staf && n === S.D.saya.n ? "Kamu sendiri" : "")).join("") || kosong(S.D.orang.length ? "Tidak ketemu" : "Belum ada yang punya PIN", S.D.orang.length ? "Coba kata lain." : "Buat dulu di PIN operator."); },
  nama() { if (!S.daftarNama) return kosong("Memuat daftar nama", "Sebentar."); const l = S.daftarNama, a = l.map(x => { const n = x.n.filter(y => cocok(y)); return n.length ? (l.length > 1 ? `<div class="il-g">${e(x.l)}</div>` : "") + n.map(y => baris("nama", y, y)).join("") : ""; }).join(""); return a || kosong("Tidak ketemu", "Namamu belum punya PIN? Minta ke admin."); },
  pin() { return S.orang.orang.filter(o => cocok(o.n)).map((o, i) => baris("pinOrang", o.n, o.n, `${o.l}, ${o.pin ? "punya PIN sejak " + tgl(o.pin) : "belum punya PIN"}`)).join("") || kosong("Tidak ketemu", "Coba kata lain, atau tambah orang baru."); }
};
const hariTombol = (aksi, v, mati) => `<div class="il-hr">${[[S.D.hariIni, "Hari ini"], [S.D.kemarin, "Kemarin"]].map(([t, n]) => `<button type="button" data-il="${aksi}" data-v="${t}" aria-pressed="${v === t}" ${mati ? "disabled" : ""}>${n}</button>`).join("")}</div>`;
const tglLain = (id, v, mati) => S.staf ? `<label class="il-tgl"><span>Tanggal lain</span><input type="date" id="${id}" value="${v}" min="${S.D.awal}" max="${S.D.hariIni}" ${mati ? "disabled" : ""}></label>` : "";
const KARTU = {
  form() {
    const f = S.f, b = barang(f), k = f.kunci, uk = warna(f); return kepala(f.ganti ? "Perbaiki laporan" : "Isi laporan") + `<div class="il-bdn">
    <div class="il-br"><b>Order</b>${pilih("order", f.po && nPO(f.po), b && [namaBarang(b) || b.ar, b.br].filter(Boolean).join(", "), "Pilih order", k)}</div>
    ${b ? `<div class="il-br"><b>Proses</b>${pilih("proses", f.pr, "", "Pilih proses", k)}</div>` : ""}
    ${b && f.pr ? `<div class="il-br"><b>Warna</b><div class="il-wrn">${b.w.map(w => `<button type="button" data-il="warna" data-v="${e(w[0])}" aria-pressed="${f.w === w[0]}" ${k ? "disabled" : ""}>${e(w[0] || "Tanpa warna")}</button>`).join("")}</div></div>` : ""}
    ${b && f.pr && uk.length ? `<div class="il-br"><b>Jumlah per ukuran (pcs)</b><div class="il-uk">${uk.map(([s, q], i) => `<div><label for="il-u${i}"><b>${e(s)}</b><small id="il-t${i}">${ketUk(f, s, q)}</small></label><input id="il-u${i}" data-u="${e(s)}" data-i="${i}" inputmode="numeric" autocomplete="off" maxlength="4" value="${e(f.isi[s] || "")}" ${k ? "disabled" : ""}><p class="il-kun" id="il-l${i}">${lebih(f, s, q)}</p></div>`).join("")}</div></div>
    <div class="il-br"><b>Yang mengerjakan</b>${pilih("orang", f.n, S.staf ? "" : f.n === S.D.saya.n ? "Kamu sendiri" : "Diisikan oleh " + S.D.saya.n, "Pilih orangnya", k)}</div>
    <div class="il-br"><b>Dikerjakan</b>${hariTombol("hariForm", f.t, k)}${tglLain("il-tform", f.t, k)}</div>
    <div class="il-br"><label for="il-ct">Catatan (boleh kosong)</label><input class="il-teks" id="il-ct" maxlength="120" autocomplete="off" value="${e(f.ct)}" ${k ? "disabled" : ""}></div>` : ""}</div><div class="il-kaki" id="il-kk">${kaki()}</div>`;
  },
  order() { return kepala("Pilih order", "form") + cariKotak("Cari order") + `<div class="il-bdn" id="il-dp">${DAFTAR.order()}</div>`; }, proses() { return kepala("Pilih proses", "form") + cariKotak("Cari proses") + `<div class="il-bdn" id="il-dp">${DAFTAR.proses()}</div>`; },
  orang() { return kepala("Siapa yang mengerjakan?", "form") + cariKotak("Cari nama") + `<div class="il-bdn" id="il-dp">${DAFTAR.orang()}</div>`; }, nama() { return kepala("Pilih namamu") + cariKotak("Cari nama") + `<div class="il-bdn" id="il-dp">${DAFTAR.nama()}</div>`; },
  buang() { return kepala("Isiannya belum disimpan") + `<p class="il-ptj">${S.f.kunci ? "Kiriman tadi terputus, jadi belum pasti tersimpan atau belum. Kalau ditutup, periksa dulu di daftar sebelum mengisi lagi." : "Kalau ditutup, jumlah yang sudah diketik hilang."}</p><div class="il-kaki il-bdu"><button type="button" class="il-dua" data-il="ke" data-v="form">Lanjut mengisi</button><button type="button" class="il-dua il-red" data-il="buang">Tutup saja</button></div>`; },
  rinci() {
    const c = S.D.kiriman.find(x => x.kir === S.kir), boleh = c.t >= (S.staf ? S.D.awal : S.D.kemarin); return kepala(e(c.pr)) + `<div class="il-bdn">${[["Yang mengerjakan", c.n], ["Dikerjakan", tgl(c.t)], ["Order", nPO(c.po)], ["Warna", c.w], ["Jumlah", ukuran(c.isi)], ["Diisi", `${tgl(c.wk.slice(0, 10))} pukul ${c.wk.slice(11, 16).replace(":", ".")}, oleh ${c.ol}`], ["Catatan", c.cat || "Tidak ada"]].map(x => `<div class="il-dt"><small>${x[0]}</small><span>${e(x[1])}</span></div>`).join("")}</div>
    <div class="il-kaki ${c.btl || !boleh ? "" : "il-bdu"}">${c.btl ? "<p>Sudah dibatalkan, tidak ikut dihitung.</p>" : boleh ? '<button type="button" class="il-dua il-red" data-il="ke" data-v="batal">Batalkan</button><button type="button" class="il-dua" data-il="ganti">Perbaiki</button>' : "<p>Hanya admin yang bisa mengubahnya.</p>"}</div>`;
  },
  batal() { const c = S.D.kiriman.find(x => x.kir === S.kir); return kepala("Batalkan catatan ini?") + `<p class="il-ptj">${e(c.pr)}, ${e(ukuran(c.isi))}. Catatannya tidak dihitung lagi, tapi jejaknya tetap tersimpan.</p><div class="il-kaki">${pesan()}<div class="il-bdu"><button type="button" class="il-dua" data-il="ke" data-v="rinci" ${S.sibuk ? "disabled" : ""}>Tidak jadi</button><button type="button" class="il-dua il-red" data-il="batal" ${S.sibuk ? "disabled" : ""}>${S.sibuk ? "Membatalkan" : "Ya, batalkan"}</button></div></div>`; },
  pin() { return kepala("PIN operator") + (S.orang ? cariKotak("Cari nama") + `<div class="il-bdn" id="il-dp">${DAFTAR.pin()}</div><div class="il-kaki"><button type="button" class="il-dua il-penuh" data-il="ke" data-v="pinBaru">Orang yang belum ada di daftar</button></div>` : `<div class="il-bdn">${S.pesan ? `<div class="il-ksg">${pesan()}<button type="button" class="il-dua" data-il="pinMuat">Coba lagi</button></div>` : kosong("Memuat daftar orang", "Sebentar, laporan 30 hari terakhir sedang dibaca.")}</div>`); },
  pinBaru() { return kepala("Orang baru", "pin") + `<div class="il-bdn"><div class="il-br"><label for="il-nb">Nama lengkap, sama dengan di gajian</label><input class="il-teks" id="il-nb" maxlength="60" autocomplete="off"></div></div><div class="il-kaki">${pesan()}<button type="button" class="il-utm" data-il="pinNama">Lanjut</button></div>`; },
  pinOrang() {
    const o = S.pin; return kepala(e(o.n), "pin") + `<p class="il-ptj">${o.pin ? `Punya PIN sejak ${tgl(o.pin)}. PIN lama tidak bisa dilihat lagi. Kalau diganti, HP yang sudah masuk diminta mengetik PIN baru.` : `Mengisi laporan untuk ${e(o.l)}. PIN-nya dibuatkan sistem dan hanya tampil sekali.`}</p><div class="il-kaki">${pesan()}
    <div class="${o.pin ? "il-bdu" : ""}">${o.pin ? `<button type="button" class="il-dua il-red" data-il="pinMati" ${S.sibuk ? "disabled" : ""}>Matikan PIN</button>` : ""}<button type="button" class="il-utm" data-il="pinBuat" ${S.sibuk ? "disabled" : ""}>${S.sibuk ? "Memproses" : o.pin ? "Ganti PIN" : "Buat PIN"}</button></div></div>`;
  },
  pinHasil() { const h = S.pinHasil; return kepala("PIN " + e(h.nama)) + `<div class="il-bdn"><p class="il-pin">${e(h.pin)}</p><p class="il-ptj">Catat atau kirim sekarang. Sesudah kartu ini ditutup, PIN-nya tidak bisa dilihat lagi.</p></div><div class="il-kaki"><button type="button" class="il-utm" data-il="salin">Salin pesan untuk operator</button></div>`; }
};
const ukuran = isi => isi.map(([s, q]) => `${s} ${A(q)}`).join(", "), jumlah = c => c.isi.reduce((a, x) => a + x[1], 0);

// ---------- layar ----------
const jamSalin = t => `${tgl(t.slice(0, 10))} pukul ${t.slice(11, 16).replace(":", ".")}`;
const salinKartu = () => { const D = S.D, n = D.belum; return `<div class="il-kartu il-salin"><p>${D.salin ? "Terakhir disalin ke arsip " + jamSalin(D.salin) : "Belum pernah disalin ke arsip"}. ${n ? A(n) + " catatan belum tersalin." : "Semua sudah tersalin."}</p>${S.salinGalat ? `<p class="il-red" role="alert">${e(S.salinGalat)}</p>` : ""}<button type="button" class="il-dua il-penuh" data-il="salinArsip" ${!n || S.menyalin ? "disabled" : ""}>${S.menyalin ? "Menyalin" : "Salin ke arsip"}</button></div>`; };
function kartu() {
  let w = $("#il-lapis"); if (!w) { w = document.createElement("div"); w.id = "il-lapis"; w.className = "il-app"; document.body.appendChild(w); }
  const ada = !!w.firstChild; w.innerHTML = S.md ? `<section class="il-md" role="dialog" aria-modal="true">${KARTU[S.md]()}</section>` : "";
  if (!!S.md !== ada) document.body.style.overflow = S.md ? "hidden" : "";
  if (S.md && !jejak) { jejak = true; history.pushState({ il: 1 }, ""); }
}
/** Yang tampil hanya satu: layar ini, atau layar Laporan Harian milik staf. */
function tempat() {
  let w = $("#il-app"); if (!w) { w = document.createElement("div"); w.id = "il-app"; w.className = "il-app"; $("#lh-wrap").appendChild(w); }
  $("#lh-login-box").classList.add("hidden"); $("#lh-app").classList.add("hidden"); w.hidden = false; document.body.classList.toggle("il-operator", !S.staf); return w;
}
function ilGambar() {
  const w = tempat(), D = S.D, atas = S.staf ? '<button type="button" class="il-pil" data-il="keluarStaf">Kembali ke laporan</button>' : '<button type="button" class="il-pil" data-il="gantiOrang">Ganti orang</button>';
  const jdl = `<div class="il-jdl"><div><h1>${S.staf ? "Isi laporan" : "Laporan Harian"}</h1><p>${D ? S.staf ? "Lokasi yang mengisi lewat SIMPRO" : e(D.saya.n + ", " + D.saya.l) : ""}</p></div>${atas}</div>`;
  if (!D) { w.innerHTML = jdl + `<div class="il-kartu">${S.galat ? `<div class="il-ksg"><b>Belum bisa dimuat</b>${e(S.galat)}<button type="button" class="il-dua" data-il="muat">Coba lagi</button></div>` : kosong("Memuat laporanmu", "Sebentar.")}</div>`; return kartu(); }
  const c = D.kiriman.filter(x => x.t === S.hari), hid = c.filter(x => !x.btl), jm = f => hid.filter(f).reduce((a, x) => a + jumlah(x), 0), saya = x => S.staf || N(x.n) === N(D.saya.n), sy = jm(saya), tm = jm(x => !saya(x)), lj = S.staf ? [] : D.lanjut.filter(x => { const b = barang(x), L = D.daftar; return b && b.w.some(w2 => w2[0] === x.w) && b.pr.some(p => L.d[p[0]] === x.d && L.p[p[1]] === x.pr); });
  w.innerHTML = jdl + (S.galat ? `<p class="il-pita" role="alert">${e(S.galat)} Yang tampil isi sebelumnya. <button type="button" data-il="muat">Coba lagi</button></p>` : "") + (S.staf && D.telat ? '<p class="il-pita" role="alert">Ada isian yang belum tersalin ke arsip lebih dari sehari, jadi belum masuk hitungan upah. Tekan Salin ke arsip di bawah.</p>' : "") + hariTombol("hari", S.hari) + tglLain("il-thari", S.hari) +
    `<div class="il-kartu"><div class="il-jml"><b>${A(sy)}</b><span>pcs${S.staf ? "" : " kamu"}, ${tgl(S.hari)}${tm ? `<br>${A(tm)} pcs diisikan untuk teman` : ""}</span></div>${S.muat ? kosong("Memuat", "Sebentar.") : c.map(x => `<button type="button" class="il-r il-ct ${x.btl ? "il-mati" : ""}" data-il="rinci" data-v="${e(x.kir)}"><b>${e(x.pr)}</b><i>${A(jumlah(x))}</i><small>${e(nPO(x.po))}, ${e(x.w)}${S.staf ? ", " + e(x.n) : saya(x) ? "" : ", untuk " + e(x.n)}</small><small>${x.btl ? "dibatalkan" : e(ukuran(x.isi))}</small></button>`).join("") || kosong("Belum ada laporan", "Ketuk Isi laporan untuk mulai.")}</div>
    <button type="button" class="il-utm" data-il="baru">Isi laporan</button>` + (S.staf ? salinKartu() : "") + (lj.length ? `<div class="il-kartu"><h2>Lanjutkan yang terakhir</h2>${lj.map(x => baris("lanjut", D.lanjut.indexOf(x), x.pr, nPO(x.po) + ", " + x.w)).join("")}</div>` : "");
  kartu();
}
function layarMasuk(p) {
  S.pesan = p || S.pesan || ""; if (!S.nama) S.nama = sesi.nama(); const w = tempat(), staf = !!(typeof lhBacaSesi_ === "function" && lhBacaSesi_());
  w.innerHTML = `<form class="il-kartu il-masuk" id="il-masuk"><h1>Laporan Harian</h1><p>Masuk dengan nama dan PIN dari admin.</p><div class="il-br"><b>Nama</b>${pilih("nama", S.nama, "", "Pilih namamu")}</div><div class="il-br"><label for="il-pin">PIN 6 angka</label><input class="il-teks il-rahasia" id="il-pin" inputmode="numeric" autocomplete="off" maxlength="6" value=""></div>
    <div class="il-br">${pesan()}<button type="submit" class="il-utm" id="il-btn" ${S.sibuk ? "disabled" : ""}>${S.sibuk ? "Memeriksa" : "Masuk"}</button><button type="button" class="il-tautan" data-il="kestaf">${staf ? "Kembali ke halaman staf" : "Saya staf, masuk dengan Google"}</button></div></form>`; kartu();
}
function bukaNama() { const p = putaran; S.q = ""; S.md = "nama"; if (!S.daftarNama) ilKirim("opDaftar").then(d => { if (p !== putaran) return; S.daftarNama = d.lokasi; if (S.md === "nama") kartu(); }, g => { if (p !== putaran) return; S.md = null; layarMasuk(g.message); }); }
function masuk() {
  const pin = $("#il-pin").value; if (S.sibuk) return; if (!S.nama) return layarMasuk("Pilih namamu dulu."); if (!/^\d{6}$/.test(pin)) return layarMasuk("PIN terdiri dari 6 angka.");
  const p = ++putaran; S.sibuk = true; S.pesan = ""; layarMasuk(); ilKirim("opMasuk", { nama: S.nama, pin: pin }).then(d => { if (p !== putaran) return; const t = d.token; delete d.token; S.sibuk = false; S.pesan = ""; sesi.simpan(t); ilTerima(d); ilGambar(); }, g => { if (p !== putaran) return; S.sibuk = false; layarMasuk(g.message); });
}
function ilKabar(t) { let k = $("#il-kbr"); if (!k) { k = document.createElement("div"); k.id = "il-kbr"; k.setAttribute("role", "status"); document.body.appendChild(k); } k.textContent = t; clearTimeout(jeda); jeda = setTimeout(() => { k.textContent = ""; }, 3500); }

// ---------- aksi ----------
/** HP yang halamannya dibiarkan terbuka semalaman: "Hari ini" di layar masih kemarin, jadi dimuat ulang dulu. */
const mulaiIsi = lanjut => { if (S.D.hariIni === wib()) { lanjut(); return; } S.hari = ""; ilMuat().then(() => { if (S.D && S.D.hariIni === wib() && !S.galat) { lanjut(); ilGambar(); } }); };
function selesai(d, teks) { S.sibuk = false; S.catat = {}; ilTerima(d); S.md = null; S.f = null; S.pesan = ""; ilKabar(teks); }
function kirimTulis(aksiOp, aksiStaf, isi, saatJadi, saatPutus) {
  const p = putaran; S.sibuk = true; S.pesan = ""; kartu();
  ilKirim(S.staf ? aksiStaf : aksiOp, isi).then(d => { if (p !== putaran) return; saatJadi(d); ilGambar(); }, g => { if (p !== putaran || habis(g)) return; S.sibuk = false; S.pesan = g.message; if (g.putus) saatPutus(); kartu(); });
}
function pinKirim(matikan) {
  const o = S.pin, p = putaran, id = o.id || (o.id = idBaru()); if (o.mati !== undefined && o.mati !== matikan) o.id = idBaru(); o.mati = matikan; S.sibuk = true; S.pesan = ""; kartu();
  ilKirim("simpanPinOperator", { idPermintaan: o.id || id, nama: o.n, lokasi: o.l, divisi: o.d, matikan: matikan }).then(d => { if (p !== putaran) return; S.sibuk = false; S.orang = null; if (S.D) S.D.orang = matikan ? S.D.orang.filter(n => N(n) !== N(d.nama)) : S.D.orang.some(n => N(n) === N(d.nama)) ? S.D.orang : S.D.orang.concat([d.nama]).sort(); if (matikan) { S.md = null; ilKabar("PIN " + d.nama + " dimatikan"); } else { S.pinHasil = d; S.md = "pinHasil"; } kartu(); }, g => { if (p !== putaran) return; S.sibuk = false; S.pesan = g.message + (g.putus ? " Ketuk lagi, tidak akan dobel." : ""); kartu(); });
}
function pinMuat() { const p = putaran; S.orang = null; S.pesan = ""; S.md = "pin"; S.q = ""; ilKirim("getPinOperator").then(d => { if (p !== putaran) return; S.orang = d; if (S.md === "pin") kartu(); }, g => { if (p !== putaran) return; S.pesan = g.message; if (S.md === "pin") kartu(); }); }
function tutupKartu() { if (S.sibuk) return; S.md = S.md === "form" && S.f && (J(S.f.isi) || S.f.kunci) ? "buang" : S.md === "buang" ? "form" : null; }
const AKSI = {
  muat: () => { ilMuat(); }, hari: v => { S.hari = v; if (S.staf) ilMuat(v); }, baru: () => mulaiIsi(() => { S.f = formBaru(); S.md = "form"; }),
  lanjut: v => { const x = S.D.lanjut[+v]; mulaiIsi(() => { S.f = formBaru({ po: x.po, ar: x.ar, st: x.st, d: x.d, pr: x.pr, w: x.w }); S.md = "form"; muatCatat(); }); },
  ke: v => { S.q = ""; S.pesan = ""; if (v === "nama") return bukaNama(); if (v === "pin" && !S.orang) return pinMuat(); S.md = v; }, tutup: tutupKartu, buang: () => { const k = S.f.kunci; S.md = null; S.f = null; if (k) { S.catat = {}; ilMuat(S.hari); } },
  order: v => { const [i, j] = v.split("|"), o = S.D.daftar.order[i], b = o.item[j], f = S.f; if (f.po !== o.id || f.ar !== b.ar || f.st !== b.st) { Object.assign(f, { po: o.id, ar: b.ar, st: b.st, d: "", pr: "", isi: {} }); satuWarna(f); } S.md = "form"; },
  proses: v => { const p = barang(S.f).pr[+v]; S.f.d = S.D.daftar.d[p[0]]; S.f.pr = S.D.daftar.p[p[1]]; S.md = "form"; muatCatat(); }, warna: v => { if (S.f.w !== v) { S.f.w = v; S.f.isi = {}; } }, orang: v => { S.f.n = v; S.md = "form"; }, hariForm: v => { S.f.t = v; },
  simpan: () => {
    const f = S.f; if (kurang(f) || S.sibuk) return; const n = J(f.isi);
    kirimTulis("opSimpan", "simpanIsiLaporan", { idPermintaan: f.id, tanggal: f.t, nama: f.n, po: f.po, ar: f.ar, st: f.st, d: f.d, pr: f.pr, w: f.w, isi: f.isi, catatan: f.ct.trim(), ganti: f.ganti }, d => { S.hari = f.t; selesai(d, A(n) + " pcs tersimpan"); }, () => { f.kunci = true; S.pesan = "Sambungan terputus. Ketuk Kirim lagi, tidak akan dobel."; });
  },
  rinci: v => { S.kir = v; S.md = "rinci"; }, batal: () => { S.idBatal = S.idBatal && S.idBatal[0] === S.kir ? S.idBatal : [S.kir, idBaru()]; kirimTulis("opBatal", "batalIsiLaporan", { idPermintaan: S.idBatal[1], kir: S.kir, tanggal: S.hari }, d => selesai(d, "Catatan dibatalkan"), () => { S.pesan = "Sambungan terputus. Ketuk lagi, tidak akan dobel."; }); },
  ganti: () => { const c = S.D.kiriman.find(x => x.kir === S.kir), isi = {}; c.isi.forEach(x => { isi[x[0]] = String(x[1]); }); S.f = formBaru({ n: c.n, t: c.t, po: c.po, ar: c.ar, st: c.st, d: c.d, pr: c.pr, w: c.w, isi: isi, ct: c.cat, ganti: c.kir, asal: c }); if (!barang(S.f)) { S.f = null; S.md = null; ilKabar("Ordernya sudah tidak berjalan. Batalkan saja kalau salah."); return; } S.md = "form"; muatCatat(); },
  nama: v => { S.nama = v; S.md = null; S.pesan = ""; layarMasuk(); const i = $("#il-pin"); if (i) i.focus(); return "sudah"; }, gantiOrang: () => { sesi.simpan(""); const l = S.daftarNama; S = AWAL(); S.daftarNama = l; S.nama = ""; try { localStorage.removeItem("op_nama"); } catch (x) { /* mode pribadi */ } putaran++; layarMasuk(); return "sudah"; },
  kestaf: () => { putaran++; S = AWAL(); $("#il-app").hidden = true; document.body.classList.remove("il-operator"); if (location.hash === "#isi") history.replaceState(null, "", location.pathname + location.search); LH_ID_TOKEN = lhBacaSesi_(); if (LH_ID_TOKEN) lhMulai(); else lhTampilLogin_(""); return "sudah"; },
  salinArsip: () => {
    if (S.menyalin) return; const milik = S, p = putaran, gbr = () => { if (!S.md) ilGambar(); }; S.menyalin = true; S.salinGalat = "";   // form yang sedang diketik tidak digambar ulang
    ilKirim("salinKeArsip", { tanggal: S.hari }).then(d => { if (S !== milik) return; const h = d.hasil; S.menyalin = false; if (p === putaran) ilTerima(d); else if (S.D) Object.assign(S.D, { salin: d.salin, belum: d.belum, telat: d.telat }); ilKabar([h.baru + h.pulih ? A(h.baru + h.pulih) + " baris disalin" : "", h.batal ? A(h.batal) + " baris ditandai batal" : ""].filter(Boolean).join(", ") || "Tidak ada yang perlu disalin"); gbr(); },
      g => { if (S !== milik) return; S.menyalin = false; S.salinGalat = g.message + (g.putus ? " Tekan lagi, tidak akan dobel." : ""); gbr(); });
  },
  keluarStaf: () => { putaran++; S = AWAL(); $("#il-app").hidden = true; lhShow_("lh-app"); lhSegarkan_(); return "sudah"; },
  bukaStaf: () => { window.ilStaf_(); return "sudah"; }, bukaPin: () => { window.ilPin_(); return "sudah"; }, pinMuat: pinMuat, pinOrang: v => { S.pin = Object.assign({}, S.orang.orang.find(o => o.n === v)); S.pesan = ""; S.md = "pinOrang"; }, pinNama: () => { const n = $("#il-nb").value.trim().replace(/\s+/g, " "); if (n.length < 3) { S.pesan = "Tulis nama lengkapnya."; return; } S.pesan = ""; S.pin = Object.assign({}, S.orang.orang.find(o => N(o.n) === N(n)) || { n: n, l: S.orang.lokasi[0], d: "" }); S.md = "pinOrang"; },
  pinBuat: () => { pinKirim(false); return "sudah"; }, pinMati: () => { pinKirim(true); return "sudah"; },
  salin: () => { const h = S.pinHasil, t = `Laporan harian sekarang diisi di SIMPRO.\n${location.origin}/p/laporan-harian.html#isi\nNama: ${h.nama}\nPIN: ${h.pin}`; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => ilKabar("Pesan disalin"), () => ilKabar("Tidak bisa menyalin. Catat PIN-nya.")); return "sudah"; }
};
/** Yang digambar ulang sesudah satu aksi: layar masuk, layar isi, atau (panel PIN di atas halaman Laporan Harian) kartunya saja. */
const ulang = () => { const w = $("#il-app"); if (!w || w.hidden) kartu(); else if (S.D || S.staf) ilGambar(); else kartu(); };
document.addEventListener("click", ev => {
  const t = ev.target.closest && ev.target.closest("[data-il]"); if (!t || t.disabled) return; const g = $(".il-md .il-bdn"), y = g ? g.scrollTop : 0, m = S.md; if (AKSI[t.dataset.il](t.dataset.v) === "sudah") return; ulang();
  const b = $(".il-md .il-bdn"); if (b && S.md === m) b.scrollTop = y; else if (S.md === "form" && $(".il-uk")) $(".il-uk").scrollIntoView({ block: "nearest" });
});
document.addEventListener("submit", ev => { if (ev.target.id === "il-masuk") { ev.preventDefault(); masuk(); } });
document.addEventListener("input", ev => {
  const t = ev.target; if (t.id === "il-q") { S.q = t.value; $("#il-dp").innerHTML = DAFTAR[S.md](); } else if (t.id === "il-ct") S.f.ct = t.value; else if (t.id === "il-pin") t.value = t.value.replace(/\D/g, "");
  else if (t.dataset && t.dataset.i !== undefined && t.closest(".il-uk")) { t.value = t.value.replace(/\D/g, ""); S.f.isi[t.dataset.u] = t.value; S.pesan = ""; segarkanAngka(); $("#il-kk").innerHTML = kaki(); const l = document.getElementById("il-l" + t.dataset.i); if (l.textContent) l.scrollIntoView({ block: "nearest" }); }
});
document.addEventListener("change", ev => { const t = ev.target; if (t.id !== "il-tform" && t.id !== "il-thari") return; if (!t.value || t.value < S.D.awal || t.value > S.D.hariIni) { ilKabar("Paling lama 31 hari ke belakang."); ilGambar(); return; } if (t.id === "il-tform") { S.f.t = t.value; kartu(); } else { S.hari = t.value; ilMuat(t.value); } });
document.addEventListener("keydown", ev => { if (ev.key !== "Escape" || !S.md) return; if (["order", "proses", "orang"].includes(S.md)) S.md = "form"; else tutupKartu(); ulang(); });
addEventListener("popstate", () => { if (!jejak) return; jejak = false; if (!S.md) { history.back(); return; } if (["order", "proses", "orang"].includes(S.md)) S.md = "form"; else tutupKartu(); ulang(); });
document.addEventListener("visibilitychange", () => { const w = $("#il-app"); if (!document.hidden && w && !w.hidden && S.D && !S.md && !S.muat && (S.D.hariIni !== wib() || Date.now() - S.waktu > 18e5)) { if (S.D.hariIni !== wib()) S.hari = ""; ilMuat(); } });

// ---------- pintu dari simpro-laporan-harian.js ----------
/** Halaman ini dibuka operator? Alamat #isi selalu ya; selain itu hanya kalau HP-nya pernah masuk dengan PIN dan tidak ada sesi staf. */
window.ilOperator_ = () => location.hash === "#isi" || (!!sesi.baca() && !lhBacaSesi_());
window.ilMulai_ = () => { S = AWAL(); putaran++; if (sesi.baca()) { S.nama = sesi.nama(); ilMuat(); } else layarMasuk(); };
window.ilStaf_ = () => { S = AWAL(); S.staf = true; ilMuat(); };
window.ilPin_ = () => { S = AWAL(); S.staf = true; pinMuat(); kartu(); };
/** Staf keluar: isinya tidak boleh tertinggal. */
window.ilKosongkan_ = () => { putaran++; S = AWAL(); const w = $("#il-app"); if (w) { w.hidden = true; w.innerHTML = ""; } if ($("#il-lapis")) kartu(); };
addEventListener("hashchange", () => { if (location.hash === "#isi" && $("#lh-wrap")) window.ilMulai_(); });
})();
