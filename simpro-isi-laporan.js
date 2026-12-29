/**
 * simpro-isi-laporan.js -- mengisi laporan harian di /p/laporan-harian.html (25 Des 2026, tahap 2; bentuknya dari pratinjau yang disetujui Femri). Butuh gs >= isi-laporan.js.
 *
 * Dua pemakai, satu layar:
 *   operator   masuk dengan nama dan PIN (tanpa Google). Tandanya di localStorage "op_sesi"; hanya dikirim ke rute op*. Alamat untuk operator: /p/laporan-harian.html#isi
 *   staf       pemilik dan admin, dari tombol di halaman Laporan Harian: mengisikan siapa saja sampai 31 hari ke belakang, menyalin ke arsip tanpa
 *              menunggu malam, dan membuat PIN. Pilihan Setoran subkon (sk*) mencatat semua proses jahit dari setoran yang sudah diterima.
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

const AWAL = () => ({ staf: false, muat: "", galat: "", D: null, hari: "", md: null, f: null, q: "", kir: "", catat: {}, sibuk: false, pesan: "", nama: "", daftarNama: null, pin: null, pinHasil: null, orang: null, sub: false, sk: null });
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
  /** Yang dibatalkan sesudah tersalin ikut menunggu (tandanya yang belum sampai ke arsip), tapi jumlahnya tidak dihitung. */
  tunggu() {
    const T = S.D.tunggu, g = new Map(); T.forEach(x => { const k = (x.set ? "0" : "1") + x.n + "|" + x.l; if (!g.has(k)) g.set(k, []); g.get(k).push(x); });
    return kepala(`${A(T.length)} catatan belum tersalin`) + `<div class="il-bdn"><p class="il-ptj">Sudah tersimpan dan tampil di Per hari, tinggal disalin ke arsip.</p>${[...g.keys()].sort().map(k => { const a = g.get(k), o = a[0];
      return `<div class="il-g il-gk"><span>${e(N(o.n) === N(o.l) ? o.n : o.n + ", " + o.l)}</span><span>${A(a.reduce((n, x) => n + (x.btl ? 0 : jumlah(x)), 0))} pcs</span></div>` + a.map(x => `<div class="il-r il-ct il-tg ${x.btl ? "il-mati" : ""}"><b>${e(x.set ? skNama(x) : x.pr)}</b><i>${A(jumlah(x))}</i><small>${e(x.set ? `Setor ${tglP(x.t)}, ${ukuran(x.isi)}` : skNama(x))}</small><small>${e(x.btl ? "Dibatalkan, tandanya belum sampai ke arsip" : x.set ? x.np + " proses" : `${tglP(x.t)}, ${ukuran(x.isi)}`)}</small></div>`).join(""); }).join("")}</div>`;
  },
  /** Yang ditolak AppSheet (aturan isian kolom di sana): [aksi, tanggal, nama, barang, proses, ukuran, pcs, kalimat AppSheet]. */
  tolakAs() {
    const a = S.D.as || {}, T = a.tolak || [], n = a.tolakN || T.length, KATA = { Add: "Belum bisa masuk", Edit: "Belum bisa dibetulkan", Delete: "Belum bisa dihapus" };
    return kepala(`${A(n)} laporan ditolak AppSheet`) + `<div class="il-bdn"><p class="il-ptj">Laporannya aman di SIMPRO, tetapi belum ikut hitungan gaji. Betulkan sebabnya di AppSheet, atau batalkan lalu isi lagi di sini, kemudian tekan Kirim ke AppSheet sekarang.</p>${T.map(x => `<div class="il-r il-ct il-tg"><b>${e(x[4])}</b><i>${A(x[6])}</i><small>${e([x[1] ? tglP(x[1]) : "", x[2], x[3], x[5]].filter(Boolean).join(", "))}</small><small class="il-red">${e(KATA[x[0]] || "Ditolak")}: ${e(x[7])}</small></div>`).join("")}${n > T.length ? `<p class="il-ptj">Dan ${A(n - T.length)} lainnya.</p>` : ""}</div>`;
  },
  pin() { return kepala("PIN operator") + (S.orang ? cariKotak("Cari nama") + `<div class="il-bdn" id="il-dp">${DAFTAR.pin()}</div><div class="il-kaki"><button type="button" class="il-dua il-penuh" data-il="ke" data-v="pinBaru">Orang yang belum ada di daftar</button></div>` : `<div class="il-bdn">${S.pesan ? `<div class="il-ksg">${pesan()}<button type="button" class="il-dua" data-il="pinMuat">Coba lagi</button></div>` : kosong("Memuat daftar orang", "Sebentar, laporan 30 hari terakhir sedang dibaca.")}</div>`); },
  pinBaru() { return kepala("Orang baru", "pin") + `<div class="il-bdn"><div class="il-br"><label for="il-nb">Nama lengkap, sama dengan di gajian</label><input class="il-teks" id="il-nb" maxlength="60" autocomplete="off"></div></div><div class="il-kaki">${pesan()}<button type="button" class="il-utm" data-il="pinNama">Lanjut</button></div>`; },
  pinOrang() {
    const o = S.pin; return kepala(e(o.n), "pin") + `<p class="il-ptj">${o.pin ? `Punya PIN sejak ${tgl(o.pin)}. PIN lama tidak bisa dilihat lagi. Kalau diganti, HP yang sudah masuk diminta mengetik PIN baru.` : `Mengisi laporan untuk ${e(o.l)}. PIN-nya dibuatkan sistem dan hanya tampil sekali.`}</p><div class="il-kaki">${pesan()}
    <div class="${o.pin ? "il-bdu" : ""}">${o.pin ? `<button type="button" class="il-dua il-red" data-il="pinMati" ${S.sibuk ? "disabled" : ""}>Matikan PIN</button>` : ""}<button type="button" class="il-utm" data-il="pinBuat" ${S.sibuk ? "disabled" : ""}>${S.sibuk ? "Memproses" : o.pin ? "Ganti PIN" : "Buat PIN"}</button></div></div>`;
  },
  pinHasil() { const h = S.pinHasil; return kepala("PIN " + e(h.nama)) + `<div class="il-bdn"><p class="il-pin">${e(h.pin)}</p><p class="il-ptj">Catat atau kirim sekarang. Sesudah kartu ini ditutup, PIN-nya tidak bisa dilihat lagi.</p></div><div class="il-kaki"><button type="button" class="il-utm" data-il="salin">Salin pesan untuk operator</button></div>`; }
};
const ukuran = isi => isi.map(([s, q]) => `${s} ${A(q)}`).join(", "), jumlah = c => c.isi.reduce((a, x) => a + x[1], 0);

// ---------- setoran subkon ----------
const tglP = t => t ? `${+t.slice(8, 10)} ${BL[t.slice(5, 7) - 1]}` : "tanpa tanggal", skCari = id => S.sk.D.setoran.find(x => x.id === id), skPcs = isi => isi.reduce((a, x) => a + x[1], 0);
const skLepas = x => S.sk.lepas[x.k] || x.lepas, skPr = x => x.s === "belum" || x.s === "appsheet" ? x.pr.filter(p => !skLepas(x).includes(p)) : x.pr;
const skSiap = () => S.sk.D.setoran.filter(x => x.s === "belum" && skPr(x).length).slice(0, S.sk.D.sekali);
const skPilih = () => `<div class="il-hr sk-tab">${[["", "Catatan operator"], ["1", "Setoran subkon"]].map(([v, n]) => `<button type="button" data-il="skSub" data-v="${v}" aria-pressed="${!!v === S.sub}">${n}</button>`).join("")}</div>`;
const skTeks = x => ({ belum: `${skPr(x).length} proses`, appsheet: `Sudah diketik di AppSheet, ${A(x.app)} pcs`, resep: "Belum ada resep prosesnya", berubah: x.lama && skPcs(x.lama) !== x.q ? `Setoran dikoreksi, tercatat ${A(skPcs(x.lama))} pcs` : "Setoran dikoreksi sesudah dicatat", sudah: x.lewat ? "Memakai catatan AppSheet" : `${x.pr.length} proses tercatat` })[x.s] || x.sebab;
const skNama = x => [x.st, x.w].filter(Boolean).join(", ");
function skBaris(x) {
  const t = { belum: "Catat", berubah: "Perbarui" }[x.s], jalan = S.sibuk && S.sk.jalan === x.id;
  return `<div class="sk-r"><button type="button" class="il-r il-ct" data-il="skBuka" data-v="${e(x.id)}"><b>${e(skNama(x))}</b><i>${A(x.q)}</i><small>Setor ${tglP(x.t)}${x.isi.length ? ", " + e(ukuran(x.isi)) : ""}</small><small class="${x.s === "belum" || x.s === "sudah" ? "" : "il-kun"}">${e(skTeks(x))}</small></button>${t && skPr(x).length ? `<button type="button" class="il-dua sk-a" data-il="skCatat" data-v="${e(x.id)}" aria-label="${t} ${e(skNama(x))}, ${A(x.q)} pcs" ${S.sibuk ? "disabled" : ""}>${jalan ? "Mencatat" : t}</button>` : ""}</div>`;
}
function skLayar() {
  const K = S.sk, D = K.D, ulangi = '<button type="button" class="il-dua" data-il="skMuat">Coba lagi</button>'; if (!D) return `<div class="il-kartu">${K.galat ? `<div class="il-ksg"><b>Belum bisa dimuat</b>${e(K.galat)}${ulangi}</div>` : kosong("Memuat setoran subkon", "Sebentar.")}</div>`;
  const belum = D.setoran.filter(x => x.s !== "sudah"), sudah = D.setoran.filter(x => x.s === "sudah").reverse(), a = K.tab ? sudah : belum, n = K.tab ? [] : skSiap(), line = [...new Set(a.map(x => x.l))].sort();
  return (K.galat && !S.md ? `<p class="il-pita" role="alert">${e(K.galat)} <button type="button" data-il="skMuat">Muat ulang</button></p>` : "") + `<div class="sk-atas"><div class="il-wrn">${[["", `Belum dicatat, ${A(belum.length)}`], ["1", "Sudah dicatat"]].map(([v, t]) => `<button type="button" data-il="skTab" data-v="${v}" aria-pressed="${!!v === K.tab}">${t}</button>`).join("")}</div>
    ${n.length ? `<button type="button" class="il-utm" data-il="skSemua" ${S.sibuk ? "disabled" : ""}>Catat ${A(n.length)} setoran, ${A(n.reduce((s, x) => s + x.q, 0))} pcs</button>` : ""}</div>` +
    (line.length ? `<div class="sk-kisi">${line.map(l => `<div class="il-kartu"><h2>${e(l)}</h2>${a.filter(x => x.l === l).map(skBaris).join("")}</div>`).join("")}</div>`
      : `<div class="il-kartu">${K.tab ? kosong("Belum ada yang dicatat", "Tiga bulan terakhir tampil di sini.") : D.setoran.length ? kosong("Semua setoran sudah dicatat", "") : kosong("Belum ada setoran subkon", `Mulai dari setoran ${tglP(D.mulai)} ${D.mulai.slice(0, 4)}. Yang sebelumnya tetap diketik di AppSheet.`)}</div>`) +
    (D.menunggu && !K.tab ? `<p class="sk-ket">${A(D.menunggu)} setoran belum diterima, jadi belum tampil di sini.</p>` : "");
}
const skGalat = () => S.sk.galat ? `<p class="il-red" role="alert">${e(S.sk.galat)}</p>` : "", skTombol = (aksi, x, t, kelas) => `<button type="button" class="${kelas || "il-utm"}" data-il="${aksi}" data-v="${e(x.id)}" ${S.sibuk ? "disabled" : ""}>${S.sibuk && S.sk.cara === aksi ? "Menyimpan" : t}</button>`;
function skKaki(x) {
  const n = skPr(x).length, catat = `Catat ${n} proses, ${A(x.q)} pcs`, batal = skTombol("skBatal", x, "Batalkan catatan", "il-dua il-penuh");
  return skGalat() + ({
    belum: () => n ? skTombol("skCatat", x, catat) : "<p>Pilih paling sedikit satu proses.</p>",
    appsheet: () => `<p>Sudah ada ${A(x.app)} pcs di AppSheet untuk subkon, style, warna, dan ukuran ini.</p><div class="il-bdu">${n ? skTombol("skTetap", x, "Tetap catat", "il-dua") : "<span></span>"}${skTombol("skLewati", x, "Jangan catat lagi")}</div>`,
    berubah: () => `<p>Tercatat ${e(ukuran(x.lama))}, ${tglP(x.lamaT)}. Setorannya sekarang ${e(ukuran(x.isi))}, ${tglP(x.t)}.</p>${skTombol("skCatat", x, `Perbarui jadi ${A(x.q)} pcs`)}`,
    resep: () => "<p>Buat <a href='/p/pecah-proses.html'>pecah prosesnya</a> dulu. Sesudah itu setoran ini bisa dicatat.</p>",
    sudah: () => (x.lewat ? "<p>Memakai catatan dari AppSheet.</p>" : "") + batal
  }[x.s] || (() => `<p>${e(x.sebab)}.</p>${x.lama ? batal : ""}`))();
}
Object.assign(KARTU, {
  sk() {
    const x = skCari(S.sk.id), edit = (x.s === "belum" || x.s === "appsheet") && !S.sibuk, off = edit || S.sibuk ? skLepas(x) : [];
    return kepala(e(skNama(x))) + `<div class="il-bdn">${[["Dicatat atas nama", `${x.n}, ${x.l}`], ["Tanggal setor", tgl(x.t) || "Tidak terbaca"], ["Order", nPO(x.po)], ["Jumlah", ukuran(x.isi) || "0"]].map(y => `<div class="il-dt"><small>${y[0]}</small><span>${e(y[1])}</span></div>`).join("")}
    ${x.pr.length ? `<div class="il-g" id="sk-n">${skHitung(x)}</div>${x.pr.map((p, i) => `<label class="sk-p"><input type="checkbox" data-sk="${i}" ${off.includes(p) ? "" : "checked"} ${edit ? "" : "disabled"}><span>${e(p)}</span></label>`).join("")}` : ""}</div><div class="il-kaki" id="sk-kk">${skKaki(x)}</div>`;
  },
  skSemua() { const n = skSiap(); return kepala(`Catat ${A(n.length)} setoran?`) + `<div class="il-bdn">${n.map(x => `<div class="il-dt"><small>${e(x.l)}<br>${tglP(x.t)}</small><span>${e(skNama(x))}<br>${e(ukuran(x.isi))}<br><small>${skPr(x).length} proses</small></span></div>`).join("")}</div><div class="il-kaki">${skGalat()}<button type="button" class="il-utm" data-il="skCatatSemua" ${S.sibuk ? "disabled" : ""}>${S.sibuk ? "Mencatat" : "Catat semua proses"}</button></div>`; }
});
const skHitung = x => `Proses jahit, ${skPr(x).length} dari ${x.pr.length}`;
/** Centang yang dilepas berlaku untuk semua setoran line dan style yang sama; server mengingatnya sesudah dicatat. */
function skCentang(t) { const x = skCari(S.sk.id), p = x.pr[+t.dataset.sk]; S.sk.lepas[x.k] = t.checked ? skLepas(x).filter(q => q !== p) : skLepas(x).concat(p); $("#sk-n").textContent = skHitung(x); $("#sk-kk").innerHTML = skKaki(x); }
function skMuat() {
  const p = ++putaran, K = S.sk = Object.assign({ D: null, tab: false, lepas: {}, id: "" }, S.sk, { galat: "" }); S.waktu = Date.now(); if (!S.md) ilGambar();
  return ilKirim("getSetoranSubkon").then(d => { if (p !== putaran) return; K.D = d; if (S.md === "sk" && !skCari(K.id)) S.md = null; ilGambar(); }, g => { if (p !== putaran) return; K.galat = g.message; ilGambar(); });
}
/** Yang dilihat di layar ikut dikirim: setoran yang berubah sejak dibuka ditolak server, bukan dicatat diam-diam. Kiriman ulang memakai ID yang sama, jadi tidak dobel. */
function skTulis(cara, a, teks, aksi, tetap) {
  if (S.sibuk || !a.length) return "sudah"; const K = S.sk, p = putaran, isi = { cara: cara, setoran: a.map(x => cara === "batal" ? { id: x.id } : { id: x.id, isi: x.isi, lepas: skLepas(x), tetap: !!tetap }) }, k = JSON.stringify(isi);
  if (!K.kirim || K.kirim[0] !== k) K.kirim = [k, idBaru()]; S.sibuk = true; K.galat = ""; K.cara = aksi; K.jalan = a.length === 1 ? a[0].id : ""; ilGambar();
  ilKirim("catatSetoranSubkon", Object.assign({ idPermintaan: K.kirim[1] }, isi)).then(d => { if (p !== putaran) return; S.sibuk = false; K.kirim = null; K.D = d; K.lepas = {}; S.md = null; S.waktu = Date.now(); ilKabar(teks); ilGambar(); },
    g => { if (p !== putaran) return; S.sibuk = false; K.galat = g.message + (g.putus ? " Ketuk lagi, tidak akan dobel." : ""); ilGambar(); });
  return "sudah";
}

// ---------- layar ----------
const jamSalin = t => `${tgl(t.slice(0, 10))} pukul ${t.slice(11, 16).replace(":", ".")}`;
const salinKartu = () => { const D = S.D, n = D.belum; return `<div class="il-kartu il-salin"><p>${D.salin ? "Terakhir disalin ke arsip " + jamSalin(D.salin) : "Belum pernah disalin ke arsip"}.${n ? "" : " Semua sudah tersalin."}</p>${n ? pilih("tunggu", A(n) + " catatan belum tersalin") : ""}${S.salinGalat ? `<p class="il-red" role="alert">${e(S.salinGalat)}</p>` : ""}<button type="button" class="il-dua il-penuh" data-il="salinArsip" ${!n || S.menyalin ? "disabled" : ""}>${S.menyalin ? "Menyalin" : "Salin ke arsip"}</button></div>`; };
/* Laporan line dikirim juga ke tabel Daily Report AppSheet (laporan-appsheet.js), karena gaji HCM menghitung dari sana. Kotak ini hanya ada kalau pengirimannya
   sudah dipasang (D.as.pasang): tanpa itu tidak ada yang perlu diketahui orang. Keadaannya ikut tiap jawaban staf; yang menghubungi AppSheet hanya tombolnya. */
const asKartu = () => {
  const a = S.D.as; if (!a || !a.pasang) return ""; const t = a.tolakN || 0, g = S.asGalat || (a.ok ? "" : a.g);
  return `<div class="il-kartu il-salin il-as"><p>${a.antre ? "Ada laporan line yang belum sampai ke AppSheet. Dikirim otomatis tiap jam." : t ? "Selain yang ditolak, laporan line sudah sampai ke AppSheet." : "Laporan line sudah sampai ke AppSheet" + (a.w ? ", dicek " + jamSalin(a.w) : "") + "."}</p>${t ? pilih("tolakAs", A(t) + " laporan ditolak AppSheet") : ""}${a.kembar ? `<p class="il-red" role="alert">${A(a.kembar)} nomor laporan kembar di AppSheet. Hapus salah satunya di sana.</p>` : ""}${g ? `<p class="il-red" role="alert">${e(g)}</p>` : ""}<button type="button" class="il-dua il-penuh" data-il="kirimAs" ${S.mengirim ? "disabled" : ""}>${S.mengirim ? "Mengirim" : "Kirim ke AppSheet sekarang"}</button></div>`;
};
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
  const jdl = `<div class="il-jdl"><div><h1>${S.staf ? "Isi laporan" : "Laporan Harian"}</h1><p>${D ? S.staf ? S.sub ? "Dari setoran yang sudah diterima" : "Lokasi yang mengisi lewat SIMPRO" : e(D.saya.n + ", " + D.saya.l) : ""}</p></div>${atas}</div>`;
  if (!D) { w.innerHTML = jdl + `<div class="il-kartu">${S.galat ? `<div class="il-ksg"><b>Belum bisa dimuat</b>${e(S.galat)}<button type="button" class="il-dua" data-il="muat">Coba lagi</button></div>` : kosong("Memuat laporanmu", "Sebentar.")}</div>`; return kartu(); }
  w.classList.toggle("il-lebar", S.sub); if (S.sub) { w.innerHTML = jdl + skPilih() + skLayar(); return kartu(); }
  const c = D.kiriman.filter(x => x.t === S.hari), hid = c.filter(x => !x.btl), jm = f => hid.filter(f).reduce((a, x) => a + jumlah(x), 0), saya = x => S.staf || N(x.n) === N(D.saya.n), sy = jm(saya), tm = jm(x => !saya(x)), lj = S.staf ? [] : D.lanjut.filter(x => { const b = barang(x), L = D.daftar; return b && b.w.some(w2 => w2[0] === x.w) && b.pr.some(p => L.d[p[0]] === x.d && L.p[p[1]] === x.pr); });
  w.innerHTML = jdl + (S.galat ? `<p class="il-pita" role="alert">${e(S.galat)} Yang tampil isi sebelumnya. <button type="button" data-il="muat">Coba lagi</button></p>` : "") + (S.staf && D.telat ? '<p class="il-pita" role="alert">Ada isian yang belum tersalin ke arsip lebih dari sehari, jadi belum masuk hitungan upah. Tekan Salin ke arsip di bawah.</p>' : "") + (S.staf ? skPilih() : "") + hariTombol("hari", S.hari) + tglLain("il-thari", S.hari) +
    `<div class="il-kartu"><div class="il-jml"><b>${A(sy)}</b><span>pcs${S.staf ? "" : " kamu"}, ${tgl(S.hari)}${tm ? `<br>${A(tm)} pcs diisikan untuk teman` : ""}</span></div>${S.muat ? kosong("Memuat", "Sebentar.") : c.map(x => `<button type="button" class="il-r il-ct ${x.btl ? "il-mati" : ""}" data-il="rinci" data-v="${e(x.kir)}"><b>${e(x.pr)}</b><i>${A(jumlah(x))}</i><small>${e(nPO(x.po))}, ${e(x.w)}${S.staf ? ", " + e(x.n) : saya(x) ? "" : ", untuk " + e(x.n)}</small><small>${x.btl ? "dibatalkan" : e(ukuran(x.isi))}</small></button>`).join("") || kosong("Belum ada laporan", "Ketuk Isi laporan untuk mulai.")}</div>
    <button type="button" class="il-utm" data-il="baru">Isi laporan</button>` + (S.staf ? salinKartu() + asKartu() : "") + (lj.length ? `<div class="il-kartu"><h2>Lanjutkan yang terakhir</h2>${lj.map(x => baris("lanjut", D.lanjut.indexOf(x), x.pr, nPO(x.po) + ", " + x.w)).join("")}</div>` : "");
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
    ilKirim("salinKeArsip", { tanggal: S.hari }).then(d => { if (S !== milik) return; const h = d.hasil; S.menyalin = false; if (p === putaran) ilTerima(d); else if (S.D) Object.assign(S.D, { salin: d.salin, belum: d.belum, tunggu: d.tunggu, telat: d.telat }); ilKabar([h.baru + h.pulih ? A(h.baru + h.pulih) + " baris disalin" : "", h.batal ? A(h.batal) + " baris ditandai batal" : ""].filter(Boolean).join(", ") || "Tidak ada yang perlu disalin"); gbr(); },
      g => { if (S !== milik) return; S.menyalin = false; S.salinGalat = g.message + (g.putus ? " Tekan lagi, tidak akan dobel." : ""); gbr(); });
  },
  kirimAs: () => {
    if (S.mengirim) return; const milik = S, gbr = () => { if (!S.md || S.md === "tolakAs") ilGambar(); }; S.mengirim = true; S.asGalat = "";   // form yang sedang diketik tidak digambar ulang
    ilKirim("kirimLaporanAppSheet", {}).then(d => {
      if (S !== milik) return; S.mengirim = false; if (S.D) S.D.as = d.as; const k = d.kirim, t = d.as.tolakN || 0, n = Math.max(0, k.jumlah[0] + k.jumlah[1] + k.jumlah[2] - t); S.asGalat = k.sampai ? "" : k.sebab || "Belum terkirim.";
      if (S.md === "tolakAs" && !t) S.md = null; ilKabar(!k.sampai ? "Belum terkirim ke AppSheet" : [n ? A(n) + " baris terkirim" : "", t ? A(t) + " ditolak AppSheet" : ""].filter(Boolean).join(", ") || "Semua sudah sampai"); gbr();
    }, g => { if (S !== milik) return; S.mengirim = false; S.asGalat = g.message + (g.putus ? " Tekan lagi, tidak akan dobel." : ""); gbr(); });
  },
  skSub: v => { if (S.sibuk || !!v === S.sub) return "sudah"; S.sub = !!v; if (S.sub) { skMuat(); return "sudah"; } ilMuat(S.hari); return "sudah"; }, skMuat: () => { skMuat(); return "sudah"; }, skTab: v => { S.sk.tab = !!v; },
  skBuka: v => { if (S.sibuk) return; S.sk.id = v; S.sk.galat = ""; S.md = "sk"; }, skSemua: () => { S.sk.galat = ""; S.md = "skSemua"; },
  skCatat: v => { const x = skCari(v); return skTulis("catat", [x], x.s === "berubah" ? `Diperbarui jadi ${A(x.q)} pcs` : `${skPr(x).length} proses tercatat, masing-masing ${A(x.q)} pcs`, "skCatat"); },
  skTetap: v => { const x = skCari(v); return skTulis("catat", [x], `${skPr(x).length} proses tercatat, masing-masing ${A(x.q)} pcs`, "skTetap", true); },
  skLewati: v => skTulis("lewati", [skCari(v)], "Ditandai sudah ada di AppSheet", "skLewati"), skBatal: v => skTulis("batal", [skCari(v)], "Catatan dibatalkan", "skBatal"),
  skCatatSemua: () => { const n = skSiap(); return skTulis("catat", n, `${A(n.length)} setoran tercatat`, "skCatatSemua"); },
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
document.addEventListener("change", ev => { const t = ev.target; if (t.dataset.sk !== undefined) return skCentang(t); if (t.id !== "il-tform" && t.id !== "il-thari") return; if (!t.value || t.value < S.D.awal || t.value > S.D.hariIni) { ilKabar("Paling lama 31 hari ke belakang."); ilGambar(); return; } if (t.id === "il-tform") { S.f.t = t.value; kartu(); } else { S.hari = t.value; ilMuat(t.value); } });
document.addEventListener("keydown", ev => { if (ev.key !== "Escape" || !S.md) return; if (["order", "proses", "orang"].includes(S.md)) S.md = "form"; else tutupKartu(); ulang(); });
addEventListener("popstate", () => { if (!jejak) return; jejak = false; if (!S.md) { history.back(); return; } if (["order", "proses", "orang"].includes(S.md)) S.md = "form"; else tutupKartu(); ulang(); });
document.addEventListener("visibilitychange", () => { const w = $("#il-app"); if (!document.hidden && w && !w.hidden && S.D && !S.md && !S.muat && (S.D.hariIni !== wib() || Date.now() - S.waktu > 18e5)) { if (S.D.hariIni !== wib()) S.hari = ""; S.sub ? skMuat() : ilMuat(); } });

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
